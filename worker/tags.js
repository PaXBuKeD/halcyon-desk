// Tag Tier และ Class ของโพสต์ในฟอรัมตัวละครตามทะเบียน / webhook แก้ Tag ของโพสต์เดิมไม่ได้ จึงใช้บอท Tally (worker/tagbot.js)
// ช่วงเปลี่ยนผ่าน: Tally ยังไม่มี BOT_TOKEN หรือยังไม่มีสิทธิ์ = ให้บอทน้อง Dude (service binding DUDE) ทำแทนไปก่อน
import { registry } from './registry.js';
import { FORUM_TAGS, levelTags } from '../js/cardembed.js';
import { ready, syncTags, tables } from './tagbot.js';
const MANAGE = [...FORUM_TAGS.tier, ...Object.values(FORUM_TAGS.cls)]; // แตะแค่ Tag เหล่านี้ Tag อื่นบนโพสต์คงเดิม
async function viaDude(env, o) {
  const r = await env.DUDE.fetch('https://dude/tags', { method: 'POST', body: JSON.stringify({ guild: env.GUILD_ID, forum: env.CHARACTER_FORUM, ...o }) });
  const j = await r.json(); if (!r.ok) throw new Error('tags ' + r.status + ' ' + (j.error || '')); return j;
}
/** ทุกโพสต์ในทะเบียน ไม่ว่า Sheet รุ่นไหน / FORUM_TAGS = "dry" ดูว่าจะเปลี่ยนอะไรโดยไม่แก้ */
export async function followTags(env) {
  if (!['on', 'dry'].includes(env.FORUM_TAGS)) return null;
  let by = 'tally', why = ''; try { await ready(env); } catch (e) { if (!env.DUDE || !['tags_token', 'tags_perm'].includes(e.code)) throw e; by = 'dude'; why = e.code; }
  const rows = (await registry(env)).filter(r => r.thread).map(r => ({ thread: r.thread, want: levelTags(r.cls) })), posts = rows.filter(r => r.want.length);
  for (const r of rows) if (!r.want.length) console.log('tags ' + r.thread + ' unreadable');
  const o = { manage: MANAGE, posts, dry: env.FORUM_TAGS === 'dry' }, j = await (by === 'tally' ? syncTags(env, o) : viaDude(env, o));
  for (const x of j.list) if (x.res !== 'same') console.log('tags ' + x.thread + ' ' + x.res);
  let dude = ''; if (by === 'tally' && env.DUDE) dude = await viaDude(env, { ...o, dry: true }).then(() => 'ok', e => String(e.message).slice(0, 80)); // ชั่วคราว: Token ของน้อง Dude ยังใช้ได้ไหม (ดูอย่างเดียว)
  const sum = {}; for (const x of j.list) { const k = x.res.split(' ')[0]; sum[k] = (sum[k] || 0) + 1; }
  if (env.ATLAS_NOTES) await (await tables(env)).prepare("INSERT OR REPLACE INTO desk_state (k, v) VALUES ('tags', ?)").bind(JSON.stringify({ by, why, dude, at: Date.now(), sum })).run().catch(e => console.error('tags state ' + e.message));
  return { by, ...j };
}
/** รอบล่าสุดใครแก้ Tag และได้ผลอย่างไร (จำนวนเท่านั้น ไม่มีชื่อ) */
export const lastTags = async env => JSON.parse((await (await tables(env)).prepare("SELECT v FROM desk_state WHERE k = 'tags'").first())?.v || 'null');
