// Halcyon Atlas: สถานที่บนแผนที่อยู่ในฐานข้อมูล "เมืองและสถานที่" ของ Notion (ATLAS_DB ใช้ NOTION_TOKEN เดียวกับทะเบียน)
// โน้ตลับของ DM และประวัติการแก้อยู่ใน D1 (binding ATLAS_NOTES) ไม่ลง Notion เพราะผู้เล่นเปิดอ่าน Notion ได้
import { Err, bad } from './err.js';

export const KINDS = { C: 'เมืองหลวง', M: 'เมืองเอก', T: 'เมือง', R: 'ถิ่นฐาน Ruunkai', S: 'สถานที่สำคัญ' };
const LANDS = ['Hesperia', 'Orientia', 'Calidora', 'Primordia', 'Novia'];
const kindOf = v => Object.keys(KINDS).find(k => KINDS[k] === v) || 'S';
const text = p => (p?.title || p?.rich_text || []).map(t => t.plain_text).join('').trim();
const bare = id => String(id || '').replace(/-/g, '').toLowerCase();
const isId = v => /^[0-9a-f]{32}$/.test(v);
/** พิกัดเก็บเป็น "x, y" / ว่าง = null (เว็บใช้ตำแหน่งเดิม) / "-" = false (เอาหมุดออก) */
export const readAt = s => { if (s === '-') return false; const m = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };
const writeAt = v => (v === false ? '-' : v ? v.join(', ') : '');
const hash = o => { let h = 5381; for (const c of JSON.stringify(o)) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

async function n(env, method, path, body) {
  const r = await fetch('https://api.notion.com/v1/' + path, { method, headers: { Authorization: 'Bearer ' + String(env.NOTION_TOKEN || '').trim(), 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (r.ok) return r.json();
  const t = (await r.text()).slice(0, 300); console.error('atlas notion ' + r.status + ' ' + t);
  if (r.status === 429) bad('busy', 503); if (r.status === 400) bad('refused', 502);
  return bad(r.status === 404 || r.status === 403 || r.status === 401 ? 'atlas_access' : 'atlas_db', 503);
}
export function rowOf(p) {
  const q = p.properties, m = /^(.+?)(?:\s*\((.+)\))?$/.exec(text(q['ชื่อ'])) || [];
  const v = { n: m[1] || '', th: m[2] || '', t: kindOf(q['ประเภท']?.select?.name), reg: bare(q['ดินแดน']?.relation?.[0]?.id), c: q['ทวีป']?.select?.name || '', d: text(q['ลักษณะ']), img: q['ลิงก์ภาพ']?.url || '', w: readAt(text(q['แผนที่โลก'])), m: readAt(text(q['แผนที่ภูมิภาค'])) };
  return { id: bare(p.id), o: q['ลำดับ']?.number ?? 99999, ...v, rev: hash(v) };
}
let cache = null;
export async function places(env, fresh) {
  if (!fresh && cache && cache.until > Date.now()) return cache.list;
  try {
    const list = []; let cursor;
    do { const j = await n(env, 'POST', `databases/${env.ATLAS_DB}/query`, { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }); list.push(...j.results.map(rowOf).filter(x => x.n)); cursor = j.has_more ? j.next_cursor : null; } while (cursor);
    cache = { list, until: Date.now() + 60e3 };
  } catch (e) { if (fresh || !cache) throw e; cache.until = Date.now() + 15e3; } // Notion ล่มชั่วคราว: ใช้ข้อมูลเดิมไปก่อน
  return cache.list;
}
export const forgetPlaces = () => { cache = null; ready = false; };

/* ---------- D1: โน้ตลับและประวัติ ---------- */
let ready = false;
async function db(env) {
  if (!env.ATLAS_NOTES) bad('atlas_notes', 503);
  if (!ready) { await env.ATLAS_NOTES.batch([
    env.ATLAS_NOTES.prepare('CREATE TABLE IF NOT EXISTS atlas_notes (key TEXT PRIMARY KEY, note TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL)'),
    env.ATLAS_NOTES.prepare('CREATE TABLE IF NOT EXISTS atlas_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, uid TEXT NOT NULL, who TEXT NOT NULL, act TEXT NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, was TEXT)'),
    env.ATLAS_NOTES.prepare('CREATE INDEX IF NOT EXISTS atlas_log_key ON atlas_log (key, id)')]); ready = true; }
  return env.ATLAS_NOTES;
}
const guard = async f => { try { return await f(); } catch (e) { if (e instanceof Err) throw e; console.error('atlas d1 ' + (e && e.message)); return bad('atlas_notes', 503); } };
const log = async (env, user, act, key, name, was) => { try { await (await db(env)).prepare('INSERT INTO atlas_log (at, uid, who, act, key, name, was) VALUES (?,?,?,?,?,?,?)').bind(Date.now(), user.uid, user.name, act, key, name, was ? JSON.stringify(was) : null).run(); } catch (e) { console.error('atlas log ' + (e && e.message)); } };
const okKey = k => isId(k) || /^s:[a-z0-9-]{2,90}$/.test(k); // s: = หมุดที่มีแค่ในไฟล์แผนที่ ยังไม่มีแถวใน Notion
export const dmInfo = (env, user, key) => guard(async () => {
  if (!okKey(key)) bad('bad_place');
  const d = await db(env), x = await d.prepare('SELECT note, who, at FROM atlas_notes WHERE key=?').bind(key).first();
  const { results } = await d.prepare('SELECT at, who, uid, act FROM atlas_log WHERE key=? ORDER BY id DESC LIMIT 30').bind(key).all();
  return { note: x?.note || '', noteAt: x?.at || 0, log: results.slice(0, 5).map(({ at, who, act }) => ({ at, who, act })), mine: results.some(r => r.act === 'add' && r.uid === user.uid) };
});
const saveNote = (env, user, key, note, seen) => guard(async () => {
  const d = await db(env), at = Math.max(Date.now(), (seen || 0) + 1);
  const r = seen ? await d.prepare('UPDATE atlas_notes SET note=?, who=?, at=? WHERE key=? AND at=?').bind(note, user.name, at, key, seen).run()
    : await d.prepare('INSERT INTO atlas_notes (key, note, who, at) VALUES (?,?,?,?) ON CONFLICT(key) DO NOTHING').bind(key, note, user.name, at).run();
  if (!r.meta?.changes) bad('changed', 409);
});

/* ---------- ตรวจและบันทึก ---------- */
const str = (v, max, code) => { const s = String(v ?? '').replace(/\r\n?/g, '\n').trim(); if (s.length > max) bad(code, 413); return s; };
const point = v => (v === null || v === undefined ? null : v === false ? false : Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && v[0] >= 0 && v[0] <= 1600 && v[1] >= 0 && v[1] <= 900 ? v.map(x => Math.round(x * 10) / 10) : bad('bad_point'));
export const eng = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
export function clean(b) {
  const v = { n: str(b.n, 80, 'too_long').replace(/\s+/g, ' '), th: str(b.th, 80, 'too_long').replace(/\s+/g, ' '), t: b.t, reg: bare(b.reg), c: b.c, d: str(b.d, 1900, 'too_long'), img: str(b.img, 1000, 'too_long'), w: point(b.w), m: point(b.m) };
  if (eng(v.n).length < 2 || /[()]/.test(v.n + v.th)) bad('bad_name'); if (!Object.hasOwn(KINDS, v.t)) bad('bad_place'); if (!LANDS.includes(v.c) || (v.reg && !isId(v.reg))) bad('bad_land');
  if (v.img) { let u; try { u = new URL(v.img); } catch { bad('bad_img'); } if (u.protocol !== 'https:') bad('bad_img'); if (/(^|\.)discordapp\.(com|net)$/.test(u.hostname)) bad('img_discord'); }
  return v;
}
const rich = s => ({ rich_text: s ? [{ text: { content: s } }] : [] });
/** เขียนเฉพาะช่องที่เปลี่ยน ข้อความที่จัดรูปแบบไว้ใน Notion จะได้ไม่หายถ้าไม่ได้แก้ช่องนั้น */
const props = (v, was, o) => {
  const p = {}, ch = (...k) => !was || k.some(x => JSON.stringify(v[x]) !== JSON.stringify(was[x]));
  if (ch('n', 'th')) p['ชื่อ'] = { title: [{ text: { content: v.th ? `${v.n} (${v.th})` : v.n } }] };
  if (ch('t')) p['ประเภท'] = { select: { name: KINDS[v.t] } };
  if (ch('reg')) p['ดินแดน'] = { relation: v.reg ? [{ id: v.reg }] : [] };
  if (ch('c')) p['ทวีป'] = { select: { name: v.c } };
  if (ch('d')) p['ลักษณะ'] = rich(v.d);
  if (ch('img')) p['ลิงก์ภาพ'] = { url: v.img || null };
  if (ch('w')) p['แผนที่โลก'] = rich(writeAt(v.w));
  if (ch('m')) p['แผนที่ภูมิภาค'] = rich(writeAt(v.m));
  if (ch('reg', 'c')) p['ลำดับ'] = { number: o };
  return p;
};
/** ลำดับต่อท้ายแถวสุดท้ายของดินแดนเดียวกัน ถ้าดินแดนนั้นยังไม่มีแถวให้ต่อท้ายทวีป */
const order = (list, v) => { const s = list.filter(x => (v.reg ? x.reg === v.reg : !x.reg && x.c === v.c)), a = (s.length ? s : list.filter(x => x.c === v.c)).map(x => x.o).filter(x => x < 99999); return a.length ? Math.max(...a) + 1 : 9001; };
export async function savePlace(env, user, b) {
  const old = str(b.key, 100, 'bad_place'), note = b.note === undefined ? null : str(b.note, 4000, 'too_long'); let key = old, place = null;
  if (old && !okKey(old)) bad('bad_place');
  if (b.place) {
    const v = clean(b.place), list = await places(env, true), was = isId(old) ? list.find(x => x.id === old) : null;
    if (isId(old) && !was) bad('gone', 404);
    if (was && was.rev !== b.rev) bad('changed', 409);
    if ((!was || eng(was.n) !== eng(v.n)) && list.some(x => x !== was && eng(x.n) === eng(v.n))) bad('dup', 409);
    const p = props(v, was, order(list.filter(x => x !== was), v));
    if (!was || Object.keys(p).length) {
      const page = was ? await n(env, 'PATCH', 'pages/' + was.id, { properties: p }) : await n(env, 'POST', 'pages', { parent: { database_id: env.ATLAS_DB }, properties: p });
      place = rowOf(page); key = place.id;
      cache = { list: [...list.filter(x => x !== was), place], until: Date.now() + 60e3 };
      if (old.startsWith('s:')) await guard(async () => (await db(env)).prepare('UPDATE atlas_notes SET key=? WHERE key=?').bind(key, old).run()).catch(() => {});
      const { id, rev, ...fields } = was || {}; await log(env, user, was ? 'edit' : 'add', key, v.n, was && fields);
    } else place = was;
  }
  let noteError = ''; // แถวใน Notion บันทึกไปแล้ว ถ้าโน้ตพลาดต้องบอกแยก ไม่ให้กดบันทึกซ้ำจนได้สองแถว
  if (note !== null) { if (!key) bad('bad_place'); try { await saveNote(env, user, key, note, +b.noteAt || 0); } catch (e) { if (!place || !(e instanceof Err)) throw e; noteError = e.code; } }
  return { place, key, noteError };
}
/** ลบได้เฉพาะแถวที่ตัวเองเพิ่มผ่านเว็บ แถวไปอยู่ในถังขยะของ Notion กู้คืนได้ */
export async function dropPlace(env, user, b) {
  const list = await places(env, true), was = list.find(x => x.id === b.key) || bad('gone', 404);
  if (was.rev !== b.rev) bad('changed', 409);
  if (!(await dmInfo(env, user, was.id)).mine) bad('not_mine', 403);
  await n(env, 'PATCH', 'pages/' + was.id, { archived: true }); cache = { list: list.filter(x => x !== was), until: Date.now() + 60e3 };
  const { id, rev, ...fields } = was; await log(env, user, 'drop', was.id, was.n, fields); return { ok: true };
}
