// การ์ดบนหัวโพสต์ของตัวละคร: อัปเดตจาก Sheet (เจ้าของหรือ DM) และเปิดโพสต์ใหม่ (DM) สิทธิ์ตรวจจากล็อกอิน Discord กับทะเบียน
import { bad, Err } from './err.js';
import { g, S, q, maker } from './google.js';
import { registry, saveRow, addRow } from './registry.js';
import { starter, createPost, cardText, cardFile, twice } from './discord.js';
import { headerEmbed, forumTags } from '../js/cardembed.js';
import { sheetId, SIGN } from '../js/sheet21.js';
const KEYS = ['AL6', 'C6', 'T5', 'T7', 'AJ11', 'C148', 'C150', 'AE5', 'F148', 'I148', 'L148', 'F150', 'I150', 'L150', 'C176', 'I176'];
const LINK = id => `https://docs.google.com/spreadsheets/d/${id}/edit`, https = v => (/^https:\/\/[^\s"<>]{4,1000}$/.test(String(v || '').trim()) ? String(v).trim() : '');
/** Sheet เก่าหลายไฟล์เขียนแต่ชื่อ Class ส่วน Level อยู่ช่อง LEVEL จึงต่อเลขให้ */
export const clsOf = (cls, level) => { const c = String(cls || '').replace(/\s+/g, ' ').trim(); return c && !/\d/.test(c) && /^([1-9]|1\d|20)$/.test(level) ? `${c} ${level}` : c; };
/** อ่านช่องที่การ์ดใช้ Sheet ต้องเปิดให้คนมีลิงก์ดูได้หรือแชร์ให้บอท / Sheet เก่าบางไฟล์ไม่มีแท็บ v2.1 ใช้แท็บแรก */
async function cells(env, id) {
  const read = async tab => { const t = tab.replace(/'/g, "''"), j = await g(env, `${S(id)}/values:batchGet?${q([...KEYS, SIGN.cell].map(k => `'${t}'!${k}:${k}`))}&valueRenderOption=FORMATTED_VALUE`); const v = Object.fromEntries([...KEYS, SIGN.cell].map((k, i) => [k, String(j.valueRanges?.[i]?.values?.[0]?.[0] ?? '').trim()])); v.is21 = v[SIGN.cell].startsWith(SIGN.starts); return v; };
  let v; try { v = await read('v2.1'); } catch (e) { if (!(e instanceof Err) || e.code !== 'not_21') throw e; const j = await g(env, `${S(id)}?fields=${encodeURIComponent('sheets.properties(title,hidden)')}`); v = await read((j.sheets.find(s => !s.properties.hidden) || j.sheets[0]).properties.title); }
  if (!v.C6) bad('card_empty', 409); v.T5 = clsOf(v.T5, v.AL6); return v;
}
/** ดาวน์โหลดภาพมาแนบ ภาพจะได้ไม่หายตอนลิงก์เดิมหมดอายุ โหลดไม่ได้ = ใส่ลิงก์ตรง */
async function picture(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) }), type = /^image\/(png|jpe?g|gif|webp)/.exec(r.headers.get('Content-Type') || ''); if (!r.ok || !type || +(r.headers.get('Content-Length') || 0) > 8e6) return null;
    const b = await r.arrayBuffer(); return b.byteLength && b.byteLength <= 8e6 ? { name: 'card.' + type[1].replace('jpeg', 'jpg'), blob: new Blob([b], { type: type[0] }) } : null;
  } catch { return null; }
}
/** ภาพของการ์ด: ลิงก์ที่กรอก > ภาพใน Sheet > ภาพเดิมบนการ์ด */
async function dress(embed, v, img, old, look, keep) {
  const url = https(img) || (keep && old?.embeds?.[0]?.image?.url ? '' : https(v.C176)); delete embed.image; if (!https(v.I176)) delete embed.thumbnail;
  if (url) { const file = look ? null : await picture(url); embed.image = { url: file ? 'attachment://' + file.name : url }; return { url, file, attachments: file ? [{ id: 0, filename: file.name }] : [] }; }
  const was = old?.embeds?.[0]?.image?.url || '', own = cardFile(old);
  if (was) embed.image = { url: own && !look ? 'attachment://' + own : was }; return { url: '', file: null, kept: own && !look ? was : '' };
}
/** แก้การ์ด ถ้าภาพเดิมหายหรือขึ้นสองครั้งหลังแก้ ให้แนบไฟล์เดิมใหม่แทน */
async function put(env, thread, content, embed, pic) {
  const send = (file, attachments) => starter(env, thread, { method: 'PATCH', file, body: { content, embeds: [embed], allowed_mentions: { parse: [] }, ...(attachments ? { attachments } : {}) } });
  const n = await send(pic.file, pic.attachments); if (!pic.kept || (cardFile(n) && !twice(n))) return;
  const file = await picture(pic.kept); console.error(`card ${thread} image ${file ? 'reattached' : 'check'}`); if (!file) return;
  embed.image = { url: 'attachment://' + file.name }; await send(file, [{ id: 0, filename: file.name }]);
}
const usedBy = (rows, id, uid, thread) => rows.find(r => r.sheet === id && r.thread !== thread && (!uid || r.uid !== uid));

/** อัปเดตการ์ดของตัวละครในทะเบียน b = { link?, img?, look? } look = ดูตัวอย่าง ไม่แก้อะไร */
export async function updateCard(env, user, thread, b) {
  const rows = await registry(env, true), row = rows.find(r => r.thread === thread) || bad('no_char', 404);
  if (!user.dm && !(row.uid && row.uid === user.uid)) bad('forbidden', 403);
  const id = b.link ? sheetId(b.link) || bad('bad_link') : row.sheet || bad('bad_link'); if (b.img && !https(b.img)) bad('bad_img');
  if (id !== row.sheet && usedBy(rows, id, row.uid, thread)) bad('in_use', 409);
  const v = await cells(env, id), m = await starter(env, thread), embed = headerEmbed(v, id), pic = await dress(embed, v, b.img, m, b.look);
  if (b.look) return { embed, name: v.C6, cls: v.T5, link: LINK(id), moved: id !== row.sheet };
  const type = v.is21 ? 'GSheet 2.1' : id === row.sheet && row.type ? row.type : 'Sheet เก่า', content = cardText(env, thread, m.content, type); if (content.length > 2000) bad('card_long', 409);
  await put(env, thread, content, embed, pic);
  let saved = true; try { await saveRow(env, row.page, { link: LINK(id), cls: v.T5, type, img: https(b.img) || undefined }); } catch { saved = false; }
  return { ok: true, saved, name: v.C6 };
}

/** ให้การ์ดและทะเบียนตรงกับ Sheet โดยไม่ต้องมีคนกด ภาพบนการ์ดคงเดิม / การ์ดแก้ไม่ได้ถาวร (4xx) ก็ยังแก้ทะเบียน สะดุดชั่วคราว = โยนออกไป รอบหน้าลองใหม่ */
async function matchRow(env, row, v) {
  const type = v.is21 ? 'GSheet 2.1' : row.type || 'Sheet เก่า'; let card = true;
  try {
    const m = await starter(env, row.thread), embed = headerEmbed(v, row.sheet), pic = await dress(embed, v, '', m, false, true), content = cardText(env, row.thread, m.content, type); if (content.length > 2000) bad('card_long', 409);
    await put(env, row.thread, content, embed, pic);
  } catch (e) { if (e.code !== 'card_long' && !(e.more?.http >= 400 && e.more.http < 500 && e.more.http !== 429)) throw e; card = false; }
  await saveRow(env, row.page, { link: row.link, cls: v.T5, type, card }); return card ? 'changed' : 'row_only';
}
const usable = r => r.thread && r.sheet && r.name && r.type !== 'D&D Beyond' && !/^retired$/i.test(r.status);
/** หลังอัปเวล Rebuild ย้อนกลับ หรืออัปเดต Sheet ในเว็บ: พลาดก็ไม่ทำให้การบันทึกล้ม รอบตรวจจะตามแก้ให้ */
export async function followSheet(env, thread) {
  try { const row = (await registry(env, true)).find(r => r.thread === thread); if (!row || !usable(row)) return 'skip'; return await matchRow(env, row, await cells(env, row.sheet)); } catch (e) { console.error('follow ' + (e.code || e.message)); return e.code || 'server'; }
}
/** รอบตรวจ: คนที่แก้ Level ใน Sheet เอง อ่านรอบละ 15 ตัว แก้ไม่เกิน 4 ตัว (Cloudflare ให้เรียกออกนอก 50 ครั้งต่อรอบ) */
const LOOK = 15, FIX = 4;
export async function followAll(env, part = 0) {
  const rows = (await registry(env, true)).filter(usable), parts = Math.max(1, Math.ceil(rows.length / LOOK)), at = part % parts, list = []; let n = 0;
  for (const row of rows.slice(at * LOOK, at * LOOK + LOOK)) {
    let res; try { const v = await cells(env, row.sheet); res = !v.T5 || v.T5 === row.cls.replace(/\s+/g, ' ') ? 'same' : n >= FIX ? 'later' : (n++, await matchRow(env, row, v)); } catch (e) { res = e.code || 'server'; }
    if (res !== 'same') console.log('follow ' + row.thread + ' ' + res); list.push({ thread: row.thread, res });
  }
  return { list, parts };
}

/** เปิดโพสต์ให้ตัวละครใหม่ที่ผ่านการตรวจ (DM) b = { link, uid, player, img?, look?, thread? } thread = โพสต์เปิดไปแล้วแต่ลงทะเบียนไม่สำเร็จ ทำต่อจากเดิม */
export async function newPost(env, b) {
  const id = sheetId(b.link) || bad('bad_link'), rows = await registry(env, true); if (b.img && !https(b.img)) bad('bad_img');
  if (rows.some(r => r.sheet === id)) bad('has_post', 409);
  const v = await cells(env, id), embed = headerEmbed(v, id), pic = await dress(embed, v, b.img, null, b.look || b.thread);
  if (b.look) { let uid = ''; try { uid = (await maker(env, id))?.uid || ''; } catch { /* ไม่รู้ว่าใครสร้าง ให้ DM กรอก */ } const known = rows.find(r => r.uid && r.uid === uid); return { embed, name: v.C6, uid, player: known?.player || '', is21: v.is21, players: [...new Map(rows.filter(r => r.uid).map(r => [r.uid, r.player])).entries()].map(([uid, player]) => ({ uid, player })) }; }
  const uid = String(b.uid || '').trim(), type = v.is21 ? 'GSheet 2.1' : 'Sheet เก่า'; if (!/^\d{15,21}$/.test(uid)) bad('bad_uid');
  const player = '@' + (String(b.player || '').trim().replace(/^@/, '').slice(0, 60) || bad('no_player')), first = `**Player:** <@${uid}>`; let thread = String(b.thread || '');
  if (thread) { if (!/^\d{15,22}$/.test(thread) || rows.some(r => r.thread === thread)) bad('no_char', 404); if (!(await starter(env, thread)).content.includes(uid)) bad('no_char', 404); }
  else thread = await createPost(env, { thread_name: v.C6.slice(0, 100).replace(/[\ud800-\udbff]$/, ''), applied_tags: forumTags(v), content: first, embeds: [embed], allowed_mentions: { users: [uid] }, ...(pic.attachments ? { attachments: pic.attachments } : {}) }, pic.file);
  const url = `https://discord.com/channels/${env.GUILD_ID}/${thread}`, out = { ok: true, thread, url, name: v.C6, links: true, saved: true }; // ตั้งแต่ตรงนี้โพสต์อยู่ใน Discord แล้ว ห้ามตอบว่าไม่สำเร็จ
  try { await starter(env, thread, { method: 'PATCH', body: { content: cardText(env, thread, first, type), allowed_mentions: { parse: [] } } }); } catch { out.links = false; }
  try { await addRow(env, { name: v.C6, player, uid, cls: v.T5, type, link: LINK(id), thread: url, img: https(b.img) || https(v.C176), own: https(b.img) }); } catch { out.saved = false; }
  return out;
}
