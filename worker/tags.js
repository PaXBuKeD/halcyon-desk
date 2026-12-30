// Tag Tier และ Class ของโพสต์ในฟอรัมตัวละครตามทะเบียน / webhook แก้ Tag ของโพสต์เดิมไม่ได้ จึงส่งให้บอทน้อง Dude (Worker session-signup) แก้ผ่าน service binding DUDE
import { registry } from './registry.js';
import { FORUM_TAGS, levelTags } from '../js/cardembed.js';
const MANAGE = [...FORUM_TAGS.tier, ...Object.values(FORUM_TAGS.cls)]; // แตะแค่ Tag เหล่านี้ Tag อื่นบนโพสต์คงเดิม
/** ทุกโพสต์ในทะเบียน ไม่ว่า Sheet รุ่นไหน / FORUM_TAGS = "dry" ดูว่าจะเปลี่ยนอะไรโดยไม่แก้ */
export async function followTags(env) {
  if (!env.DUDE || !['on', 'dry'].includes(env.FORUM_TAGS)) return null;
  const rows = (await registry(env)).filter(r => r.thread).map(r => ({ thread: r.thread, want: levelTags(r.cls) })), posts = rows.filter(r => r.want.length);
  for (const r of rows) if (!r.want.length) console.log('tags ' + r.thread + ' unreadable');
  const r = await env.DUDE.fetch('https://dude/tags', { method: 'POST', body: JSON.stringify({ guild: env.GUILD_ID, forum: env.CHARACTER_FORUM, manage: MANAGE, posts, dry: env.FORUM_TAGS === 'dry' }) });
  const j = await r.json(); if (!r.ok) throw new Error('tags ' + r.status + ' ' + (j.error || ''));
  for (const x of j.list) if (x.res !== 'same') console.log('tags ' + x.thread + ' ' + x.res); return j;
}
