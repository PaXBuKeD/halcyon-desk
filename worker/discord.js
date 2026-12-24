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
