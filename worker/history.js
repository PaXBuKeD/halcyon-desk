// ประวัติการบันทึกของตัวละคร และย้อนกลับครั้งล่าสุด (ตาราง desk_log ใน D1 เดียวกับโน้ตของ Atlas)
// ย้อนกลับได้เฉพาะรายการบนสุดที่เป็นการซื้อขาย อัปเวล หรือ Rest และทุกช่องยังเป็นค่าที่เว็บเขียนไว้ ค่าก่อนเขียนเก็บไว้กับรายการล่าสุดรายการเดียว
import { bad } from './err.js';
const KEEP = 200;
let ready = false, locks = false;
async function db(env) {
  if (!env.ATLAS_NOTES) bad('history_db', 503);
  if (!ready) { await env.ATLAS_NOTES.batch(['CREATE TABLE IF NOT EXISTS desk_log (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, sheet TEXT NOT NULL, at INTEGER NOT NULL, uid TEXT NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, rows TEXT NOT NULL, cells TEXT)', 'CREATE INDEX IF NOT EXISTS desk_log_key ON desk_log (key, id)'].map(s => env.ATLAS_NOTES.prepare(s))); ready = true; }
  return env.ATLAS_NOTES;
}
const guard = async f => { try { return await f(); } catch (e) { if (e.code && e.status) throw e; console.error('history ' + (e && e.message)); return bad('history_db', 503); } };
/** จดหลังบันทึกสำเร็จแล้ว จดไม่ได้ก็ไม่ทำให้การบันทึกล้ม */
export async function note(env, { key, sheet, user, kind, title, rows = [], cells = null }) {
  if (!env.ATLAS_NOTES) return;
  try {
    const d = await db(env), r = rows.map(x => String(x).slice(0, 600)).filter(Boolean).slice(0, 80);
    let js = cells ? JSON.stringify(cells) : null; if (js && new TextEncoder().encode(js).length > 18e5) js = null; // D1 รับแถวละไม่เกิน 2 MB ใหญ่กว่านั้นยังจดประวัติ แค่ย้อนกลับไม่ได้
    await d.batch([d.prepare('UPDATE desk_log SET cells=NULL WHERE key=? AND cells IS NOT NULL').bind(key),
      d.prepare('INSERT INTO desk_log (key, sheet, at, uid, who, kind, title, rows, cells) VALUES (?,?,?,?,?,?,?,?,?)').bind(key, sheet, Date.now(), user.uid, user.name || '', kind, String(title).slice(0, 200), JSON.stringify(r), js),
      d.prepare('DELETE FROM desk_log WHERE key=? AND id NOT IN (SELECT id FROM desk_log WHERE key=? ORDER BY id DESC LIMIT ?)').bind(key, key, KEEP)]);
  } catch (e) { console.error('history ' + (e && e.message)); }
}
/** can = คนที่ดูอยู่กดย้อนกลับได้ */
export const list = (env, key, sheet, can) => guard(async () => {
  const { results } = await (await db(env)).prepare('SELECT id, sheet, at, who, kind, title, rows, cells IS NOT NULL AS has FROM desk_log WHERE key=? ORDER BY id DESC LIMIT 50').bind(key).all();
  return { list: results.map((r, i) => ({ id: r.id, at: r.at, who: r.who, kind: r.kind, title: r.title, rows: JSON.parse(r.rows), undo: !i && !!r.has && can && r.sheet === sheet })) };
});
/** จองรายการล่าสุดไว้ย้อนกลับ กดซ้อนกันได้คนเดียว */
export const take = (env, key, sheet, id) => guard(async () => {
  const d = await db(env), r = await d.prepare('SELECT * FROM desk_log WHERE key=? ORDER BY id DESC LIMIT 1').bind(key).first();
  if (!r || r.id !== id || !r.cells || r.sheet !== sheet) bad('undo_gone', 409);
  const x = await d.prepare('UPDATE desk_log SET cells=NULL WHERE id=? AND cells IS NOT NULL').bind(id).run(); if (!x.meta?.changes) bad('undo_gone', 409);
  return { ...r, cells: JSON.parse(r.cells) };
});
/** ย้อนกลับไม่สำเร็จ คืนให้กดใหม่ได้ */
export const giveBack = async (env, r) => { try { await (await db(env)).prepare('UPDATE desk_log SET cells=? WHERE id=?').bind(JSON.stringify(r.cells), r.id).run(); } catch (e) { console.error('history ' + (e && e.message)); } };

const text = v => (typeof v === 'string' ? v.trim() : '');
/** Rest ส่งมาแค่ช่องที่เปลี่ยน สรุปเป็นข้อความเองจากค่าจริงใน Sheet ก่อนเขียน (before = parseSheet, cells = จาก snapshot) */
export function restRows(before, changes) {
  const box = new Map(before.spells.map(x => [`${x.tab}!${x.box}`, x])), cell = new Map(before.spells.map(x => [`${x.tab}!${x.cell}`, x.name])), moved = new Set(changes.map(c => c.cell)), out = new Set(), add = new Set(), on = [], off = [];
  for (const c of changes) {
    const b = box.get(c.cell); if (b && b.lv && !moved.has(`${b.tab}!${b.cell}`)) { const now = !['', '0'].includes(String(c.to).trim()); if (now !== b.on) (now ? on : off).push(b.name); continue; }
    const was = cell.get(c.cell) ?? text(before.cells[c.cell.replace('v2.1!', '')]), to = text(c.to); if (was === to) continue; if (was) out.add(was); if (to) add.add(to);
  }
  const both = [...out].filter(x => add.has(x)); for (const x of both) { out.delete(x); add.delete(x); }
  return [['เตรียม', on], ['เลิกเตรียม', off], ['เพิ่ม', [...add]], ['เอาออก', [...out]]].filter(x => x[1].length).map(([k, v]) => `${k}: ${v.join(', ')}`);
}

/** ทำทีละคนต่อ Sheet (หรือต่อคำขอ Rebuild) กดพร้อมกัน = คนหลังรอ แล้วอ่านค่าใหม่ก่อนตรวจ / D1 ใช้ไม่ได้ = ทำต่อโดยไม่กัน */
export async function locked(env, key, f) {
  const me = crypto.randomUUID(); let d = null, got = false;
  try {
    d = env.ATLAS_NOTES || null; if (d && !locks) { await d.prepare('CREATE TABLE IF NOT EXISTS desk_lock (key TEXT PRIMARY KEY, who TEXT NOT NULL, until INTEGER NOT NULL)').run(); locks = true; }
    for (let n = 0; d && !got; n++) {
      const now = Date.now(), x = await d.prepare('INSERT INTO desk_lock (key, who, until) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET who=excluded.who, until=excluded.until WHERE desk_lock.until < ?').bind(key, me, now + 12e4, now).run(); got = !!x.meta?.changes;
      if (!got) { if (n >= 12) bad('saving', 409); await new Promise(r => setTimeout(r, 1000)); }
    }
  } catch (e) { if (e.code === 'saving') throw e; console.error('lock ' + (e && e.message)); }
  try { return await f(); } finally { if (got) try { await d.prepare('DELETE FROM desk_lock WHERE key=? AND who=?').bind(key, me).run(); } catch (e) { console.error('lock ' + (e && e.message)); } }
}
