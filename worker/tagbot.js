// บอท Tally แก้ Tag ของโพสต์ในฟอรัมตัวละคร (secret: BOT_TOKEN ของแอป Tally ตัวเดียวกับที่ล็อกอินใช้ ต้องมีสิทธิ์ View Channel, Read Message History และ Manage Threads ในฟอรัม)
import { bad, Err } from './err.js';
const UA = 'DiscordBot (https://github.com/PaXBuKeD/halcyon-desk, 1.0)', FIX = 8; // แก้ไม่เกินนี้ต่อรอบ (Cloudflare จำกัดจำนวนคำขอ) ที่เหลือรอบหน้า
const NEED = (1n << 10n) | (1n << 16n) | (1n << 34n), ADMIN = 8n;
async function dc(env, method, path, body) {
  for (let i = 0; ; i++) {
    const r = await fetch('https://discord.com/api/v10' + path, { method, headers: { 'User-Agent': UA, Authorization: 'Bot ' + String(env.BOT_TOKEN).trim(), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(9000) });
    const j = await r.json().catch(() => ({})); if (r.ok) return j;
    if (r.status === 429 && i < 2 && Number(j.retry_after) <= 5) { await new Promise(f => setTimeout(f, Number(j.retry_after) * 1000 + 100)); continue; }
    throw new Err(502, 'tags_discord', { http: r.status, why: `${r.status} ${j.code || ''} ${j.message || ''}`.slice(0, 120) });
  }
}
/** บอทพร้อมแก้ Tag ไหม (อ่านอย่างเดียว) ไม่พร้อม = tags_token / tags_perm, Discord ไม่ตอบ = tags_discord */
export async function ready(env) {
  if (!env.BOT_TOKEN) bad('tags_token', 503);
  const get = p => dc(env, 'GET', p).catch(e => { if (e.more?.http === 401) bad('tags_token', 503); if ([403, 404].includes(e.more?.http)) bad('tags_perm', 503); throw e; });
  const me = await get('/users/@me'); if (me.id !== env.DISCORD_CLIENT_ID) bad('tags_token', 503); // กันใส่ Token ของบอทตัวอื่น เช่น น้อง Dude
  const [roles, member, forum] = [await get(`/guilds/${env.GUILD_ID}/roles`), await get(`/guilds/${env.GUILD_ID}/members/${me.id}`), await get('/channels/' + env.CHARACTER_FORUM)];
  const mine = new Set([env.GUILD_ID, ...member.roles]); let p = roles.filter(r => mine.has(r.id)).reduce((s, r) => s | BigInt(r.permissions), 0n);
  if (p & ADMIN) return me.username;
  const ow = forum.permission_overwrites || [], on = l => { p = (p & ~l.reduce((s, o) => s | BigInt(o.deny), 0n)) | l.reduce((s, o) => s | BigInt(o.allow), 0n); };
  on(ow.filter(o => o.id === env.GUILD_ID)); on(ow.filter(o => o.id !== env.GUILD_ID && mine.has(o.id))); on(ow.filter(o => o.id === me.id));
  return (p & NEED) === NEED ? me.username : bad('tags_perm', 503);
}
let made = false;
export async function tables(env) {
  if (!made) { await env.ATLAS_NOTES.batch(['CREATE TABLE IF NOT EXISTS desk_tags (id INTEGER PRIMARY KEY AUTOINCREMENT, thread TEXT NOT NULL, name TEXT, old TEXT NOT NULL, new TEXT NOT NULL, at INTEGER NOT NULL)', 'CREATE TABLE IF NOT EXISTS desk_state (k TEXT PRIMARY KEY, v TEXT NOT NULL)'].map(s => env.ATLAS_NOTES.prepare(s))); made = true; }
  return env.ATLAS_NOTES;
}
/** posts = [{ thread, want }] want เรียงจากสำคัญมากไปน้อย ที่เกิน 5 ถูกตัดจากท้าย / manage = Tag ที่แตะได้ / dry = ดูอย่างเดียว */
export async function syncTags(env, { manage, posts, dry }) {
  const d = await tables(env), seen = new Map(), add = l => { for (const t of l) if (t.parent_id === env.CHARACTER_FORUM) seen.set(t.id, t); };
  add((await dc(env, 'GET', `/guilds/${env.GUILD_ID}/threads/active`)).threads);
  for (let i = 0, before = ''; i < 3 && posts.some(p => !seen.has(p.thread)); i++) {
    const j = await dc(env, 'GET', `/channels/${env.CHARACTER_FORUM}/threads/archived/public?limit=100${before}`); add(j.threads);
    if (!j.has_more || !j.threads.length) break; before = '&before=' + encodeURIComponent(j.threads.at(-1).thread_metadata.archive_timestamp);
  }
  const list = []; let n = 0;
  for (const p of posts) {
    const t = seen.get(p.thread); if (!t) { list.push({ thread: p.thread, res: 'missing' }); continue; }
    const old = t.applied_tags || [], next = [...new Set([...old.filter(x => !manage.includes(x)), ...p.want])].slice(0, 5), shut = !!t.thread_metadata?.archived, row = { thread: p.thread, old, next };
    if (old.length === next.length && next.every(x => old.includes(x))) row.res = 'same';
    else if (dry) row.res = 'would';
    else if (n >= FIX) row.res = 'later';
    else {
      n++; const log = await d.prepare('INSERT INTO desk_tags (thread, name, old, new, at) VALUES (?,?,?,?,?) RETURNING id').bind(t.id, t.name, JSON.stringify(old), JSON.stringify(next), Date.now()).first();
      try { await dc(env, 'PATCH', '/channels/' + t.id, { applied_tags: next, ...(shut ? { archived: false } : {}) }); row.res = 'changed'; } // โพสต์ที่เก็บแล้วต้องเปิดก่อนถึงแก้ได้
      catch (e) { row.res = 'failed ' + (e.more?.why || e.message); await d.prepare('DELETE FROM desk_tags WHERE id = ?').bind(log.id).run(); }
      if (shut && row.res === 'changed') await dc(env, 'PATCH', '/channels/' + t.id, { archived: true }).catch(e => console.error('archive ' + t.id + ' ' + (e.more?.why || e.message)));
    }
    list.push(row);
  }
  return { list };
}
