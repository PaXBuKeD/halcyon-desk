// Tag Tier และ Class ของโพสต์ในฟอรัมตัวละครตามทะเบียน / webhook แก้ Tag ของโพสต์เดิมไม่ได้ จึงใช้บอท Tally (worker/tagbot.js)
import { registry } from './registry.js';
import { FORUM_TAGS, levelTags } from '../js/cardembed.js';
import { ready, syncTags, tables } from './tagbot.js';
const MANAGE = [...FORUM_TAGS.tier, ...Object.values(FORUM_TAGS.cls)]; // แตะแค่ Tag เหล่านี้ Tag อื่นบนโพสต์คงเดิม
const keep = async (env, v) => env.ATLAS_NOTES && (await tables(env)).prepare("INSERT OR REPLACE INTO desk_state (k, v) VALUES ('tags', ?)").bind(JSON.stringify({ ...v, at: Date.now() })).run().catch(e => console.error('tags state ' + e.message));
/** ทุกโพสต์ในทะเบียน ไม่ว่า Sheet รุ่นไหน / FORUM_TAGS = "dry" ดูว่าจะเปลี่ยนอะไรโดยไม่แก้ */
export async function followTags(env) {
  if (!['on', 'dry'].includes(env.FORUM_TAGS)) return null;
  try { await ready(env); } catch (e) { await keep(env, { ok: false, why: e.code || 'server' }); throw e; }
  const rows = (await registry(env)).filter(r => r.thread).map(r => ({ thread: r.thread, want: levelTags(r.cls) })), posts = rows.filter(r => r.want.length);
  for (const r of rows) if (!r.want.length) console.log('tags ' + r.thread + ' unreadable');
  const j = await syncTags(env, { manage: MANAGE, posts, dry: env.FORUM_TAGS === 'dry' });
  for (const x of j.list) if (x.res !== 'same') console.log('tags ' + x.thread + ' ' + x.res);
  const sum = {}; for (const x of j.list) { const k = x.res.split(' ')[0]; sum[k] = (sum[k] || 0) + 1; }
  await keep(env, { ok: true, sum }); return j;
}
/** ผลรอบล่าสุด ไม่สำเร็จบอกเหตุใน why (จำนวนเท่านั้น ไม่มีชื่อ) */
export const lastTags = async env => JSON.parse((await (await tables(env)).prepare("SELECT v FROM desk_state WHERE k = 'tags'").first())?.v || 'null');
