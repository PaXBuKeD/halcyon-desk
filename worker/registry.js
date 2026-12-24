// ทะเบียนตัวละครใน Notion (อ่านอย่างเดียว) / secret: NOTION_TOKEN
import { bad } from './err.js';
import { sheetId } from '../js/sheet21.js';

const plain = p => (p?.title || p?.rich_text || []).map(t => t.plain_text).join('').trim();
export const threadId = v => (/^https:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/\d+\/(\d{15,22})/.exec(v || '') || [])[1] || '';
export const rowOf = p => ({
  name: plain(p['ชื่อตัวละคร']), player: plain(p['ผู้เล่น']), uid: plain(p['Discord ID']), cls: plain(p['Class / Level']),
  type: p['ประเภท Sheet']?.select?.name || '', status: p['สถานะ']?.select?.name || '', link: p['ลิงก์ Sheet']?.url || '',
  sheet: sheetId(p['ลิงก์ Sheet']?.url), thread: threadId(p['Thread']?.url), threadUrl: p['Thread']?.url || '', img: p['ภาพการ์ด']?.url || '',
});
let cache = null;
export async function registry(env, fresh) {
  if (!fresh && cache && cache.until > Date.now()) return cache.rows;
  const rows = []; let cursor;
  do {
    const r = await fetch(`https://api.notion.com/v1/databases/${env.REGISTRY_DB}/query`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + String(env.NOTION_TOKEN || '').trim(), 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
    });
    if (!r.ok) { console.error('notion ' + r.status + ' ' + (await r.text()).slice(0, 200)); bad('notion', 503); }
    const j = await r.json(); rows.push(...j.results.map(x => ({ ...rowOf(x.properties), page: x.id }))); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  cache = { rows, until: Date.now() + 30e3 };
  return rows;
}
/** เปลี่ยนช่อง "ประเภท Sheet" ของแถวที่ใช้ไฟล์นี้ หลังอัปเดต Sheet เก่าหรือย้อนกลับ */
export async function setType(env, sheet, type) {
  for (const r of (await registry(env, true)).filter(x => x.sheet === sheet && x.type !== type)) { const a = await fetch('https://api.notion.com/v1/pages/' + r.page, { method: 'PATCH', headers: { Authorization: 'Bearer ' + String(env.NOTION_TOKEN || '').trim(), 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: JSON.stringify({ properties: { 'ประเภท Sheet': { select: { name: type } } } }) }); if (!a.ok) { console.error('notion type ' + a.status + ' ' + (await a.text()).slice(0, 200)); bad('notion', 503); } }
  cache = null;
}
export const forget = () => { cache = null; };
/** ตัวละครที่ยังเล่นอยู่ของ Discord ID นี้ (ให้เว็บ Bastion) / level 0 = ทะเบียนไม่ได้บอก */
export const charsOf = (rows, uid) => rows.filter(r => uid && r.uid === uid && r.thread && r.name && (!r.status || /^active$/i.test(r.status)))
  .map(r => ({ id: r.thread, name: r.name, cls: r.cls, level: Math.min(20, (r.cls.match(/\d+/g) || []).reduce((n, x) => n + +x, 0)) }));
