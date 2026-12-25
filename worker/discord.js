// Tally โพสต์ลง thread ของตัวละครผ่าน webhook ของ forum ตัวละคร (secret: DISCORD_WEBHOOK)
import { bad } from './err.js';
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
  const lines = String(content || '').split('\n'), i = lines.findIndex(l => l.includes(PAGE(env)));
  if (i >= 0) lines.splice(i, /^-# Beta /.test(lines[i + 1] || '') ? 2 : 1, cardLine(env, thread, type)); else lines.push(cardLine(env, thread, type));
  return lines.join('\n').trim();
}
async function starter(env, thread, init) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${url(env)}/messages/${thread}?thread_id=${thread}`, { ...init, headers: { 'User-Agent': UA, ...(init ? { 'Content-Type': 'application/json' } : {}) }, signal: AbortSignal.timeout(9000) }); if (r.ok) return r.json();
    const j = await r.json().catch(() => ({})); if (r.status === 429 && i < 3) { await new Promise(f => setTimeout(f, Math.min(5000, (Number(j.retry_after) || 1) * 1000 + 100))); continue; }
    console.error(`card ${thread} ${r.status} ${j.code || ''}`); return bad(r.status === 404 ? 'card_not_ours' : 'post_failed', 502);
  }
}
/** ใส่ลิงก์ในการ์ด: มีอยู่แล้ว = ไม่แก้ / dry = ดูอย่างเดียว */
export async function linkCard(env, thread, dry, type) {
  const m = await starter(env, thread), content = withLink(env, thread, m.content, type); if (content === (m.content || '').trim()) return 'same';
  if (content.length > 2000) bad('card_long', 409); if (dry) return { from: m.content, to: content, embeds: (m.embeds || []).length, files: (m.attachments || []).length };
  const n = await starter(env, thread, { method: 'PATCH', body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) }); return (n.attachments || []).length === (m.attachments || []).length && (n.embeds || []).length === (m.embeds || []).length ? 'added' : 'check';
}
