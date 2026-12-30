// Tally โพสต์ลง thread ของตัวละครผ่าน webhook ของ forum ตัวละคร (secret: DISCORD_WEBHOOK)
import { bad, Err } from './err.js';
const UA = 'DiscordBot (https://github.com/PaXBuKeD/halcyon-desk, 1.0)', HOOK = /^https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;
const url = env => { const u = String(env.DISCORD_WEBHOOK || '').trim().replace(/\/$/, ''); return HOOK.test(u) ? u : bad('no_webhook', 503); };
export const hasHook = env => HOOK.test(String(env.DISCORD_WEBHOOK || '').trim().replace(/\/$/, ''));
export async function post(env, thread, content) {
  const u = `${url(env)}?wait=true&thread_id=${thread}`;
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(u, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(9000) }); } catch { bad('post_unsure', 504); }
    if (r.ok) return true;
    const j = await r.json().catch(() => ({})); console.error(`discord ${r.status} ${j.code || ''} ${j.message || ''}`);
    if (r.status === 429 && i < 2) { await new Promise(f => setTimeout(f, Math.min(4000, (Number(j.retry_after) || 1) * 1000 + 100))); continue; }
    if (r.status >= 500) bad('post_unsure', 504);
    bad('post_failed', 502);
  }
}
/** ตรวจว่า webhook เป็นของ forum ตัวละคร (อ่านอย่างเดียว ไม่โพสต์) */
export async function hookInfo(env) {
  const r = await fetch(url(env), { headers: { 'User-Agent': UA } }); if (!r.ok) bad('hook_dead', 502);
  const j = await r.json(); if (String(j.channel_id) !== env.CHARACTER_FORUM) bad('hook_channel', 409);
  return `โพสต์ในชื่อ ${j.name || 'Webhook'}`;
}

/** การ์ดหัวโพสต์ = ข้อความแรกของ thread (ID เดียวกับ thread) แก้ได้เฉพาะโพสต์ที่ webhook ตัวนี้เป็นคนโพสต์ */
const PAGE = env => env.SITE_URL + '#/c/', MARK = '🛠️ ';
const USE = 'อัปเวล Rest และซื้อขายของในเว็บ', WHAT = type => (type === 'GSheet 2.1' ? USE : /beyond/i.test(type) ? 'ใช้ได้กับ GSheet 2.1 สร้าง Sheet ใหม่ได้ใน Character Builder' : `ให้ Tally อัปเดต Sheet เป็น GSheet 2.1 แล้ว${USE}ได้`);
export const cardLine = (env, thread, type = 'GSheet 2.1') => `${MARK}[**Halcyon Desk (Beta)**](<${PAGE(env)}${thread}>) ${WHAT(type)}\n-# Beta ใช้ได้แต่อาจมี Bug ถ้าพบ Bug รายงานได้เสมอที่ <#${env.BUG_CHANNEL}>`;
export function withLink(env, thread, content, type) {
  const lines = String(content || '').split('\n'), i = lines.findIndex(l => l.includes(`${PAGE(env)}${thread}>`));
  if (i >= 0) lines.splice(i, /^-# Beta /.test(lines[i + 1] || '') ? 2 : 1, cardLine(env, thread, type)); else lines.push(cardLine(env, thread, type));
  return lines.join('\n').trim();
}
/** แนบไฟล์ = multipart ไม่แนบ = JSON */
const pack = (body, file) => { if (!file) return { headers: { 'User-Agent': UA, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; const f = new FormData(); f.set('payload_json', JSON.stringify(body)); f.set('files[0]', file.blob, file.name); return { headers: { 'User-Agent': UA }, body: f }; };
/** อ่านหรือแก้การ์ด init = { method: 'PATCH', body, file? } */
export async function starter(env, thread, init) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${url(env)}/messages/${thread}?thread_id=${thread}`, { headers: { 'User-Agent': UA }, ...(init ? { method: init.method, ...pack(init.body, init.file) } : {}), signal: AbortSignal.timeout(init?.file ? 20000 : 9000) }); if (r.ok) return r.json();
    const j = await r.json().catch(() => ({})); if (r.status === 429 && i < 3) { await new Promise(f => setTimeout(f, Math.min(5000, (Number(j.retry_after) || 1) * 1000 + 100))); continue; }
    console.error(`card ${thread} ${r.status} ${j.code || ''}`); throw new Err(502, r.status === 404 ? 'card_not_ours' : 'post_failed', { http: r.status });
  }
}
/** ไฟล์แนบที่การ์ดใช้เป็นภาพ คืนชื่อไฟล์ / Discord ไม่บอกไฟล์นี้ใน attachments ตราบใดที่ embed ใช้อยู่ จึงต้องอ่านชื่อจากลิงก์ภาพ (ไฟล์ของห้องอื่นไม่นับ) */
export const cardFile = m => { const f = /^https:\/\/(?:cdn|media)\.discordapp\.(?:com|net)\/attachments\/(\d+)\/\d+\/([^/?#]+)/.exec(m?.embeds?.[0]?.image?.url || ''); try { return f && (!m.channel_id || f[1] === m.channel_id) ? decodeURIComponent(f[2]) : ''; } catch { return ''; } };
/** ภาพขึ้นสองครั้ง: embed ชี้ไฟล์แนบด้วยลิงก์ตรง Discord จึงโชว์ไฟล์นั้นแยกอีกใบ แก้ด้วยการชี้เป็น attachment:// */
const bare = u => String(u || '').split('?')[0].replace('media.discordapp.net', 'cdn.discordapp.com');
export const twice = m => !!cardFile(m) && (m.attachments || []).some(a => bare(a.url) === bare(m.embeds[0].image.url));
const FIRST = '1580565796587839508'; // ลองกับการ์ดเดียวก่อน (Lysenne ของ Pax) ผ่านแล้วเอาออก
/** ใส่ลิงก์ในการ์ด และเก็บภาพที่ขึ้นสองครั้งให้เหลือใบเดียว: ไม่มีอะไรต้องแก้ = ไม่แตะ / dry = ดูอย่างเดียว */
export async function linkCard(env, thread, dry, type) {
  const m = await starter(env, thread), content = withLink(env, thread, relabel(env, thread, m.content), type), dup = twice(m) && thread === FIRST; if (content === (m.content || '').trim() && !dup) return 'same';
  if (content.length > 2000) bad('card_long', 409); if (dry) return { from: m.content, to: content, embeds: (m.embeds || []).length, files: (m.attachments || []).length, twice: dup };
  const embeds = dup && m.embeds.map((e, i) => (i ? e : { ...e, image: { url: 'attachment://' + cardFile(m) } }));
  const n = await starter(env, thread, { method: 'PATCH', body: { content, ...(dup ? { embeds } : {}), allowed_mentions: { parse: [] } } });
  if ((n.embeds || []).length !== (m.embeds || []).length) return 'check'; if (dup) return cardFile(n) && !twice(n) ? 'untwinned' : 'check';
  return (n.attachments || []).length === (m.attachments || []).length ? 'added' : 'check';
}
/** บรรทัดลิงก์แก้หัวโพสต์ ชื่อเดิม "อัปเดตการ์ดจาก Sheet" ผู้เล่นงงว่ามีไว้ทำอะไร จึงบอกด้วยว่าใช้ตอนไหน */
export const editLine = (env, thread) => `✏️ [**แก้ไขหัวโพสต์และลิงก์ Sheet**](<${PAGE(env)}${thread}/card>) ใช้เมื่อ Level หรือภาพเปลี่ยน หรือย้ายไป Sheet ใหม่`;
/** เปลี่ยนบรรทัดเดิม (รวมลิงก์หน้าเก่า card.html) เป็นชื่อปัจจุบัน ไม่มีบรรทัดนี้อยู่ = ไม่เพิ่ม ถ้ามีข้อความอื่นปนในบรรทัด แก้เฉพาะลิงก์ */
export function relabel(env, thread, content) {
  const link = new RegExp(String.raw`(\S+ )?\[[^\]\n]*\]\(<(?:https:\/\/[^\s<>()]*\/card\.html\?[^\s<>()]*|${PAGE(env).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${thread}\/card)>\)( ใช้เมื่อ Level [^\n]*)?`, 'g');
  return String(content || '').replace(link, () => editLine(env, thread));
}
/** ข้อความเหนือการ์ด: ลิงก์แก้หัวโพสต์ และลิงก์ Halcyon Desk บรรทัดอื่นคงเดิม */
export function cardText(env, thread, content, type) {
  let t = relabel(env, thread, content); if (!t.includes(editLine(env, thread))) t = t.trim() + '\n' + editLine(env, thread);
  return withLink(env, thread, t, type);
}
/** เปิดโพสต์ใหม่ใน forum ตัวละคร คืน ID ของ thread / ไม่ได้คำตอบ = อาจเปิดไปแล้ว ห้ามส่งซ้ำเอง */
export async function createPost(env, body, file) {
  await hookInfo(env);
  for (let i = 0; ; i++) {
    let r; try { r = await fetch(`${url(env)}?wait=true`, { method: 'POST', ...pack(body, file), signal: AbortSignal.timeout(20000) }); } catch { bad('post_unsure', 504); }
    const j = await r.json().catch(() => ({})); if (r.ok) return /^\d+$/.test(j.channel_id || '') ? j.channel_id : bad('post_unsure', 504);
    console.error(`newpost ${r.status} ${j.code || ''} ${j.message || ''}`); if (r.status === 429 && i < 2) { await new Promise(f => setTimeout(f, Math.min(4000, (Number(j.retry_after) || 1) * 1000 + 100))); continue; }
    bad(r.status >= 500 ? 'post_unsure' : 'post_failed', r.status >= 500 ? 504 : 502);
  }
}
