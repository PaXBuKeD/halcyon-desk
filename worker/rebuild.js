// คำขอ Rebuild เก็บใน Notion (ฐานข้อมูล "คำขอ Rebuild") ใช้ NOTION_TOKEN เดียวกับทะเบียน / ข้อมูลตัวละครใหม่อยู่ในบล็อก code ของหน้าคำขอ
import { bad } from './err.js';
import { ask } from './net.js';
const text = p => (p?.title || p?.rich_text || []).map(t => t.plain_text).join('');
const rich = (v, max = 1900) => ({ rich_text: v ? [{ text: { content: String(v).slice(0, max) } }] : [] });
async function n(env, method, path, body) {
  const r = await ask('https://api.notion.com/v1/' + path, { method, headers: { Authorization: 'Bearer ' + String(env.NOTION_TOKEN || '').trim(), 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }, { read: method === 'GET' || path.endsWith('/query') });
  if (!r.ok) { console.error('rebuild notion ' + r.status + ' ' + (await r.text()).slice(0, 300)); bad('rebuild_db', 503); }
  return r.json();
}
const row = p => { const q = p.properties; return { id: p.id, name: text(q['ตัวละคร']), status: q['สถานะ']?.select?.name || '', thread: text(q.Thread), uid: text(q['Discord ID']), player: text(q['ผู้เล่น']), from: text(q['เดิม']), to: text(q['ใหม่']), why: text(q['เหตุผลของผู้เล่น']), msg: text(q['ข้อความจาก DM']), dm: text(q.DM), waive: !!q['ขอยกเว้นเดือนละครั้ง']?.checkbox, at: p.created_time, done: q['ตัดสินเมื่อ']?.date?.start || '' }; };
export const month = t => new Date(new Date(t).getTime() + 7 * 36e5).toISOString().slice(0, 7); // เดือนจริงตามเวลาไทย
const query = async (env, filter) => (await n(env, 'POST', `databases/${env.REBUILD_DB}/query`, { filter, sorts: [{ timestamp: 'created_time', direction: 'descending' }], page_size: 100 })).results.map(row);
export const pending = env => query(env, { property: 'สถานะ', select: { equals: 'รอตรวจ' } });
export const history = (env, thread) => query(env, { property: 'Thread', rich_text: { equals: thread } });
export const used = list => { const now = month(Date.now()); return list.find(r => r.status === 'ผ่าน' && r.done && month(r.done) === now)?.done || ''; };
export async function data(env, id) {
  const j = await n(env, 'GET', `blocks/${id}/children?page_size=50`), b = j.results.find(x => x.type === 'code'); if (!b) bad('rebuild_db', 503);
  try { return JSON.parse(b.code.rich_text.map(t => t.plain_text).join('')); } catch { return bad('rebuild_db', 503); }
}
/** r.dm = DM ตรวจนอกเว็บมาแล้ว (แบบ manual) บันทึกเป็น "ผ่าน" เลย */
export async function create(env, r, body) {
  // ตัวอักษรนอก BMP เขียนแบบ \u กันถูกตัดครึ่งตัวตอนแบ่งก้อน
  const s = JSON.stringify(body).replace(/[\ud800-\udfff]/g, c => '\\u' + c.charCodeAt(0).toString(16)); if (s.length > 180000) bad('too_big', 413);
  const p = await n(env, 'POST', 'pages', { parent: { database_id: env.REBUILD_DB }, properties: { ตัวละคร: { title: [{ text: { content: r.name.slice(0, 200) } }] }, สถานะ: { select: { name: r.dm ? 'ผ่าน' : 'รอตรวจ' } }, Thread: rich(r.thread), 'Discord ID': rich(r.uid), ผู้เล่น: rich(r.player), เดิม: rich(r.from), ใหม่: rich(r.to), เหตุผลของผู้เล่น: rich(r.why), ขอยกเว้นเดือนละครั้ง: { checkbox: !!r.waive }, ...(r.dm ? { DM: rich(r.dm), 'ข้อความจาก DM': rich(r.msg), ตัดสินเมื่อ: { date: { start: new Date().toISOString() } } } : {}) },
    children: [{ type: 'code', code: { language: 'json', rich_text: s.match(/[^]{1,1900}/g).map(content => ({ type: 'text', text: { content } })) } }] });
  return row(p);
}
export const decide = (env, id, status, dm = '', msg = '') => n(env, 'PATCH', 'pages/' + id, { properties: { สถานะ: { select: { name: status } }, DM: rich(dm), 'ข้อความจาก DM': rich(msg), ตัดสินเมื่อ: { date: { start: new Date().toISOString() } } } });
