// ปฏิทินวันว่าง DM (เว็บ halcyon-dmtools/calendar/) เก็บใน Google Sheet ที่แชร์ให้บัญชีบอทเป็น Editor / ทุกคนดูได้ แก้ได้เฉพาะ role DM (ตรวจใน worker.js)
// แท็บ DMs: id | name | order | discord_id (บัญชีที่เป็น DM คนนี้ เว็บเขียนเองตอน DM เลือกชื่อครั้งแรก)   แท็บ Slots: week | dm_id | dm_name | date | เช้า | บ่าย | ค่ำ
// ไม่ลบแถวเลย ใช้แก้ในแถวเดิม ล้างค่า หรือต่อท้าย เลขแถวจึงไม่เลื่อน DM สองคนบันทึกพร้อมกันก็ไม่ทับแถวของอีกคน
import { Err, bad } from './err.js';
import { g, S, q } from './google.js';
const KEYS = ['m', 'a', 'e'], DAY = /^\d{4}-\d{2}-\d{2}$/, TTL = 30000;
const api = async (env, url, init) => { try { return await g(env, url, init); } catch (e) { throw e instanceof Err && ['not_21', 'sheet_private', 'sheet_gone'].includes(e.code) ? new Err(503, 'calendar_access') : e; } };
const day = v => (typeof v === 'number' ? new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10) : String(v ?? '').trim());
let memo = null;
export const _forget = () => { memo = null; };
async function rows(env, fresh) {
  if (!env.CALENDAR_SHEET) bad('calendar_access', 503);
  if (!fresh && memo && Date.now() - memo.at < TTL) return memo;
  const j = await api(env, `${S(env.CALENDAR_SHEET)}/values:batchGet?${q(['DMs!A2:D', 'Slots!A2:G'])}&valueRenderOption=UNFORMATTED_VALUE`), v = n => j.valueRanges?.[n]?.values || [];
  const dms = v(0).map((r, i) => ({ row: i + 1, id: String(r[0] ?? ''), name: String(r[1] ?? ''), order: Number(r[2]) || 0, uid: String(r[3] ?? '') })).filter(d => d.id).sort((a, b) => a.order - b.order);
  const slots = v(1).map((r, i) => ({ row: i + 1, week: day(r[0]), dm: String(r[1] ?? ''), date: day(r[3]), on: KEYS.filter((k, n) => r[4 + n] === true || r[4 + n] === 'TRUE') })).filter(s => s.dm);
  return (memo = { at: Date.now(), dms, slots });
}
/** user = DM ที่ล็อกอิน (null = คนทั่วไป) / me = ชื่อที่ผูกกับบัญชีนี้ / ไม่ส่งรหัสบัญชีของใครออกไป บอกแค่ว่ามีเจ้าของแล้ว
 *  DM อ่านใหม่เสมอ คนทั่วไปใช้ค่าที่จำไว้ไม่เกิน 30 วินาที */
export async function calendar(env, week, user) {
  if (!DAY.test(week)) bad('bad_week');
  const r = await rows(env, !!user), slots = {};
  for (const s of r.slots) if (s.week === week && s.on.length) (slots[s.dm] = slots[s.dm] || {})[s.date] = s.on;
  return { ok: true, week, dms: r.dms.map(({ id, name, order, uid }) => ({ id, name, order, linked: !!uid })), slots, me: (user && r.dms.find(d => d.uid && d.uid === String(user.uid))?.id) || '' };
}
const text = v => ({ userEnteredValue: { stringValue: v } }), num = v => ({ userEnteredValue: { numberValue: v } }), box = v => ({ userEnteredValue: { boolValue: v }, dataValidation: { condition: { type: 'BOOLEAN' } } });
let tabs = null;
async function write(env, make) {
  if (!tabs || tabs.id !== env.CALENDAR_SHEET) { const j = await api(env, `${S(env.CALENDAR_SHEET)}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`); tabs = { id: env.CALENDAR_SHEET, of: Object.fromEntries(j.sheets.map(s => [s.properties.title, s.properties.sheetId])) }; }
  const requests = make(tabs.of); if (requests.length) await api(env, `${S(env.CALENDAR_SHEET)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) });
}
const put = (sheetId, rowIndex, columnIndex, values, fields = 'userEnteredValue') => ({ updateCells: { rows: [{ values }], fields, start: { sheetId, rowIndex, columnIndex } } });
const nameOf = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || bad('empty_name');
export async function change(env, user, b) {
  const week = String(b.week || ''); if (!DAY.test(week)) bad('bad_week');
  const now = await rows(env, true), dm = now.dms.find(d => d.id === b.id), uid = String(user.uid);
  if (b.act === 'add') { const name = nameOf(b.name), at = Date.now(); await write(env, t => [{ appendCells: { sheetId: t.DMs, rows: [{ values: [text('dm' + at.toString(36) + Math.random().toString(36).slice(2, 5)), text(name), num(at)] }], fields: 'userEnteredValue' } }]); }
  else if (!dm) bad('no_dm', 404);
  else if (b.act === 'rename') { const name = nameOf(b.name); await write(env, t => [put(t.DMs, dm.row, 1, [text(name)])]); }
  else if (b.act === 'drop') await write(env, t => [put(t.DMs, dm.row, 0, [{}, {}, {}, {}])]);
  else if (b.act === 'me') { // ผูกชื่อกับบัญชี Discord บัญชีละ 1 ชื่อ เปลี่ยนชื่อ = ปล่อยชื่อเดิม
    if (dm.uid && dm.uid !== uid) bad('dm_taken', 409);
    await write(env, t => [put(t.DMs, 0, 3, [text('discord_id')]), ...now.dms.filter(d => d.uid === uid && d !== dm).map(d => put(t.DMs, d.row, 3, [{}])), put(t.DMs, dm.row, 3, [text(uid)])]);
  }
  else if (b.act === 'slots') {
    if (dm.uid && dm.uid !== uid) bad('dm_taken', 409); // กันลงวันผิดคน
    const end = new Date(Date.parse(week) + 6 * 864e5).toISOString().slice(0, 10), want = {};
    for (const [d, s] of Object.entries(b.s && typeof b.s === 'object' ? b.s : {})) { if (!DAY.test(d) || d < week || d > end || !Array.isArray(s)) bad('bad_week'); want[d] = KEYS.map(k => s.includes(k)); }
    const mine = now.slots.filter(s => s.week === week && s.dm === dm.id), had = new Set(mine.map(s => s.date)), none = [false, false, false];
    await write(env, t => {
      const out = mine.filter(s => String(want[s.date] || none) !== String(KEYS.map(k => s.on.includes(k)))).map(s => put(t.Slots, s.row, 4, (want[s.date] || none).map(box), 'userEnteredValue,dataValidation'));
      const add = Object.keys(want).sort().filter(d => !had.has(d) && want[d].some(Boolean)); if (add.length) out.push({ appendCells: { sheetId: t.Slots, rows: add.map(d => ({ values: [text(week), text(dm.id), text(dm.name), text(d), ...want[d].map(box)] })), fields: 'userEnteredValue,dataValidation' } });
      return out;
    });
  } else bad('bad_kind');
  return calendar(env, week, user);
}
/** หน้าตรวจระบบ */
export async function check(env) { const j = await api(env, `https://www.googleapis.com/drive/v3/files/${env.CALENDAR_SHEET}?fields=capabilities(canEdit)&supportsAllDrives=true`); if (!j.capabilities?.canEdit) bad('calendar_access', 503); return `${(await rows(env, true)).dms.length} DM`; }
