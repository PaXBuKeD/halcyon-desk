// สมุดบันทึก DM (เว็บ halcyon-dmtools/notes/): โพสต์ ส่วนที่ DM คนอื่นเพิ่ม และรูป อยู่ใน D1 ทั้งหมด (binding ATLAS_NOTES)
// ห้ามเขียนลง Notion เพราะผู้เล่นเปิดอ่านได้ / ทุกคำสั่งตรวจ role DM ใน worker.js ก่อนมาถึงไฟล์นี้
// ข้อมูลโลกจาก Notion (เทพ ดินแดน สถานที่) อ่านอย่างเดียว / ref = "p:<รหัสโพสต์>", "n:<รหัสหน้า Notion>" "s:<ชื่อในลิงก์ของ Atlas>" (หมุดที่ยังไม่มีแถวใน Notion) หรือ "e:<ชื่อ>" (NPC และองค์กรในเนื้อหน้า Notion ดู who.js)
import { Err, bad } from './err.js';
import { places, KINDS } from './atlas.js';
import { PAGES, REV, readPage, people } from './who.js';

const MAIN = ['NPC', 'Faction', 'Organization', 'Location', 'Item', 'Creature', 'Event', 'Lore', 'Session'];
const DAY = 864e5, ID = /^[a-z0-9]{16}$/, REF = /^(p:[a-z0-9]{16}|n:[0-9a-f]{32}|[se]:[a-z0-9-]{2,90})$/, TAG = /^[A-Za-z0-9][A-Za-z0-9 '&-]{0,29}$/, PIC = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/;
const slug = n => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // ต้องตรงกับ slug ใน js/app.js ของ Atlas
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => (b % 36).toString(36)).join('');

/* ---------- D1 ---------- */
let ready = false;
export const forgetCodex = () => { ready = false; memo = {}; };
async function db(env) {
  if (!env.ATLAS_NOTES) bad('codex_db', 503);
  if (!ready) { await env.ATLAS_NOTES.batch([
    'CREATE TABLE IF NOT EXISTS codex_posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, th TEXT NOT NULL, tags TEXT NOT NULL, body TEXT NOT NULL, imgs TEXT NOT NULL, links TEXT NOT NULL, uid TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, edited INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS codex_adds (id TEXT PRIMARY KEY, ref TEXT NOT NULL, body TEXT NOT NULL, imgs TEXT NOT NULL, uid TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, edited INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS codex_imgs (id TEXT PRIMARY KEY, big TEXT NOT NULL, small TEXT NOT NULL, uid TEXT NOT NULL, at INTEGER NOT NULL, owner TEXT NOT NULL)', // owner = โพสต์หรือส่วนเพิ่มที่ใช้รูปนี้ ว่าง = ยังไม่ได้ใช้
    'CREATE TABLE IF NOT EXISTS codex_world (id TEXT PRIMARY KEY, ver TEXT NOT NULL, src TEXT NOT NULL, big TEXT NOT NULL, small TEXT NOT NULL)', // ภาพย่อของหน้าใน Notion ver = เวลาแก้หน้าล่าสุดตอนที่ตรวจ, src ว่าง = หน้านั้นไม่มีภาพ
    'CREATE TABLE IF NOT EXISTS codex_pages (id TEXT PRIMARY KEY, ver TEXT NOT NULL, title TEXT NOT NULL, lines TEXT NOT NULL)', // เนื้อหน้า Notion ที่มี NPC และองค์กร (who.js) ver = เวลาแก้หน้าล่าสุดตอนที่อ่าน
    'CREATE INDEX IF NOT EXISTS codex_imgs_free ON codex_imgs (owner, at)'].map(s => env.ATLAS_NOTES.prepare(s))); ready = true; }
  return env.ATLAS_NOTES;
}
const guard = async f => { try { return await f(); } catch (e) { if (e instanceof Err) throw e; console.error('codex d1 ' + (e && e.message)); return bad('codex_db', 503); } };
const postOut = (user, x) => ({ id: x.id, title: x.title, th: x.th, tags: JSON.parse(x.tags), body: x.body, imgs: JSON.parse(x.imgs), links: JSON.parse(x.links), who: x.who, at: x.at, edited: x.edited, mine: x.uid === user.uid });
const addOut = (user, x) => ({ id: x.id, ref: x.ref, body: x.body, imgs: JSON.parse(x.imgs), who: x.who, at: x.at, edited: x.edited, mine: x.uid === user.uid });

export const board = (env, user) => guard(async () => {
  const d = await db(env), [p, a] = await Promise.all([d.prepare('SELECT * FROM codex_posts WHERE gone=0 ORDER BY edited DESC').all(), d.prepare('SELECT * FROM codex_adds WHERE gone=0 ORDER BY at').all()]);
  return { posts: p.results.map(x => postOut(user, x)), adds: a.results.map(x => addOut(user, x)) };
});
/** โพสต์ที่เชื่อมกับสถานที่นี้ และส่วนที่ DM เขียนต่อท้ายสถานที่นี้ ให้ Halcyon Atlas แสดงเป็นโน้ตของ DM / key = รหัสหน้า Notion หรือ "s:…" */
export const linked = (env, key) => guard(async () => {
  const refs = [key.startsWith('s:') ? key : 'n:' + key]; if (!REF.test(refs[0])) return { posts: [], adds: [] };
  if (!key.startsWith('s:')) { const x = (await places(env).catch(() => [])).find(y => y.id === key), s = x && 's:' + slug(x.n); if (s && REF.test(s)) refs.push(s); } // เขียนไว้ตั้งแต่ยังเป็นหมุดที่ไม่มีแถว
  const d = await db(env), two = [refs[0], refs[1] || refs[0]];
  const [p, a] = await Promise.all([d.prepare('SELECT * FROM codex_posts WHERE gone=0 AND (instr(links, ?) > 0 OR instr(links, ?) > 0) ORDER BY title').bind(...two.map(x => `"${x}"`)).all(), d.prepare('SELECT * FROM codex_adds WHERE gone=0 AND ref IN (?,?) ORDER BY at').bind(...two).all()]);
  const pics = x => JSON.parse(x.imgs).length;
  return { posts: p.results.map(x => ({ id: x.id, title: x.title, th: x.th, tags: JSON.parse(x.tags), body: x.body, pics: pics(x), who: x.who, edited: x.edited })), adds: a.results.map(x => ({ id: x.id, body: x.body, pics: pics(x), who: x.who, at: x.at, edited: x.edited })) };
});

/* ---------- ตรวจข้อมูล ---------- */
const str = (v, max) => { const s = String(v ?? '').replace(/\r\n?/g, '\n').trim(); if (s.length > max) bad('too_long', 413); return s; };
const line = (v, max) => str(v, max).replace(/\s+/g, ' ');
const list = (v, max, code) => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? [...new Set(v.map(String))] : bad(code));
export function cleanTags(v) {
  const t = list(v, 12, 'bad_tag').map(s => { const x = s.trim().replace(/\s+/g, ' '); return MAIN.find(m => m.toLowerCase() === x.toLowerCase()) || x; });
  const out = t.filter((x, i) => t.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i);
  if (!out.every(x => TAG.test(x))) bad('bad_tag'); if (!out.some(x => MAIN.includes(x))) bad('no_tag');
  return out;
}
function image(v) {
  if (/^i:[a-z0-9]{16}$/.test(v)) return v;
  let u; try { u = new URL(v); } catch { bad('bad_img'); }
  if (u.protocol !== 'https:' || v.length > 1000) bad('bad_img'); if (/(^|\.)discordapp\.(com|net)$/.test(u.hostname)) bad('img_discord');
  return u.href;
}
/** รูปที่อัปโหลดใช้ได้เฉพาะที่ตัวเองอัปและยังไม่มีใครใช้ หรือที่อยู่ในรายการนี้อยู่แล้ว */
async function checkImages(d, user, owner, imgs) {
  for (const i of imgs.filter(x => x.startsWith('i:'))) { const x = await d.prepare('SELECT uid, owner FROM codex_imgs WHERE id=?').bind(i.slice(2)).first(); if (!x || !(x.owner === owner || (!x.owner && x.uid === user.uid))) bad('img_gone', 409); }
}
/** รูปที่เลิกใช้ถูกลบจริงหลัง 1 วัน (ตอนมีคนอัปรูปครั้งถัดไป) */
const claim = (d, owner, imgs, now) => [d.prepare("UPDATE codex_imgs SET owner='', at=? WHERE owner=?").bind(now, owner), ...imgs.filter(x => x.startsWith('i:')).map(i => d.prepare('UPDATE codex_imgs SET owner=? WHERE id=?').bind(owner, i.slice(2)))];

/* ---------- บันทึก ---------- */
/** โพสต์ใหม่ หรือแก้โพสต์ของตัวเอง seen = เวลาแก้ล่าสุดที่หน้าเว็บเห็น */
export const savePost = (env, user, b) => guard(async () => {
  const v = { title: line(b.title, 100), th: line(b.th, 100), tags: cleanTags(b.tags), body: str(b.body, 12000), imgs: list(b.imgs, 6, 'many_img').map(image), links: list(b.links, 30, 'many_link') };
  if (!v.title) bad('no_title'); if (!v.links.every(x => REF.test(x))) bad('bad_link_ref');
  const d = await db(env), id = b.id ? (ID.test(b.id) ? b.id : bad('gone', 404)) : newId(), was = b.id ? await d.prepare('SELECT * FROM codex_posts WHERE id=? AND gone=0').bind(id).first() : null;
  if (b.id && !was) bad('gone', 404); if (was && was.uid !== user.uid) bad('not_owner', 403); if (was && was.edited !== b.seen) bad('changed', 409);
  v.links = v.links.filter(x => x !== 'p:' + id); await checkImages(d, user, id, v.imgs);
  const now = Math.max(Date.now(), (was?.edited || 0) + 1), vals = [v.title, v.th, JSON.stringify(v.tags), v.body, JSON.stringify(v.imgs), JSON.stringify(v.links), user.name, now];
  if (was) { const r = await d.prepare('UPDATE codex_posts SET title=?, th=?, tags=?, body=?, imgs=?, links=?, who=?, edited=? WHERE id=? AND edited=? AND gone=0').bind(...vals, id, was.edited).run(); if (!r.meta?.changes) bad('changed', 409); }
  else await d.prepare('INSERT INTO codex_posts (title, th, tags, body, imgs, links, who, edited, id, uid, at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(...vals, id, user.uid, now).run();
  await d.batch(claim(d, id, v.imgs, now));
  return { post: postOut(user, await d.prepare('SELECT * FROM codex_posts WHERE id=?').bind(id).first()) };
});
/** ส่วนที่เพิ่มต่อท้ายโพสต์ของใครก็ได้ หรือข้อมูลจาก Notion แก้ได้เฉพาะคนเขียน */
export const saveAdd = (env, user, b) => guard(async () => {
  const body = str(b.body, 6000), imgs = list(b.imgs, 6, 'many_img').map(image); if (!body && !imgs.length) bad('no_body');
  const d = await db(env), id = b.id ? (ID.test(b.id) ? b.id : bad('gone', 404)) : newId(), was = b.id ? await d.prepare('SELECT * FROM codex_adds WHERE id=? AND gone=0').bind(id).first() : null;
  if (b.id && !was) bad('gone', 404); if (was && was.uid !== user.uid) bad('not_owner', 403); if (was && was.edited !== b.seen) bad('changed', 409);
  const ref = was ? was.ref : REF.test(b.ref) ? b.ref : bad('gone', 404);
  if (ref.startsWith('p:') && !await d.prepare('SELECT id FROM codex_posts WHERE id=? AND gone=0').bind(ref.slice(2)).first()) bad('gone', 404);
  await checkImages(d, user, id, imgs); const now = Math.max(Date.now(), (was?.edited || 0) + 1);
  if (was) { const r = await d.prepare('UPDATE codex_adds SET body=?, imgs=?, who=?, edited=? WHERE id=? AND edited=? AND gone=0').bind(body, JSON.stringify(imgs), user.name, now, id, was.edited).run(); if (!r.meta?.changes) bad('changed', 409); }
  else await d.prepare('INSERT INTO codex_adds (id, ref, body, imgs, uid, who, at, edited) VALUES (?,?,?,?,?,?,?,?)').bind(id, ref, body, JSON.stringify(imgs), user.uid, user.name, now, now).run();
  await d.batch(claim(d, id, imgs, now));
  return { add: addOut(user, await d.prepare('SELECT * FROM codex_adds WHERE id=?').bind(id).first()) };
});
/** ลบและเลิกลบของตัวเอง ข้อมูลยังอยู่ใน D1 (gone=1) */
export const drop = (env, user, b) => guard(async () => {
  const table = b.kind === 'post' ? 'codex_posts' : b.kind === 'add' ? 'codex_adds' : bad('bad_kind'), d = await db(env), x = await d.prepare(`SELECT uid FROM ${table} WHERE id=?`).bind(String(b.id || '')).first();
  if (!x) bad('gone', 404); if (x.uid !== user.uid) bad('not_owner', 403);
  await d.prepare(`UPDATE ${table} SET gone=? WHERE id=?`).bind(b.undo ? 0 : 1, b.id).run(); return { ok: true };
});
/** รูปย่อมาจากหน้าเว็บแล้ว: big ไม่เกินราว 450 KB, small สำหรับการ์ด */
export const upload = (env, user, b) => guard(async () => {
  const big = String(b.big || ''), small = String(b.small || ''); if (big.length > 640000 || small.length > 120000) bad('img_big', 413); if (!PIC.test(big) || !PIC.test(small)) bad('bad_img');
  const d = await db(env), id = newId(), now = Date.now();
  await d.batch([d.prepare("DELETE FROM codex_imgs WHERE owner='' AND at<?").bind(now - DAY), d.prepare("INSERT INTO codex_imgs (id, big, small, uid, at, owner) VALUES (?,?,?,?,?,'')").bind(id, big, small, user.uid, now)]);
  return { img: 'i:' + id };
});
export const picture = (env, id, small) => guard(async () => { const x = ID.test(id) ? await (await db(env)).prepare(`SELECT ${small ? 'small' : 'big'} AS data FROM codex_imgs WHERE id=?`).bind(id).first() : null; return x || bad('gone', 404); });

/* ---------- ข้อมูลโลกจาก Notion ---------- */
const text = p => (p?.title || p?.rich_text || []).map(t => t.plain_text).join('').trim(), pick = p => p?.select?.name || '', bare = id => String(id || '').replace(/-/g, '').toLowerCase();
const named = s => { const m = /^(.+?)(?:\s*\((.+)\))?$/.exec(s) || []; return { title: m[1] || '', th: m[2] || '' }; };
const facts = l => l.filter(([, v]) => v);
export const godRow = p => { const q = p.properties; return { id: bare(p.id), ver: p.last_edited_time || '', ...named(text(q['ชื่อ'])), tag: 'Deity', sub: pick(q['ระดับ']), body: text(q['ดูแลเรื่อง']), facts: facts([['ประเภท', pick(q['ประเภท'])], ['ผู้ศรัทธา', text(q['ศาสนาหรือผู้ศรัทธา'])], ['สัญลักษณ์', text(q['สัญลักษณ์'])], ['Domain', (q['Domain ที่เข้ากัน']?.multi_select || []).map(x => x.name).join(', ')]]) }; };
export const landRow = p => { const q = p.properties; return { id: bare(p.id), ver: p.last_edited_time || '', ...named(text(q['ชื่อ'])), tag: 'Land', sub: pick(q['ทวีป']), body: text(q['การปกครอง']), facts: facts([['ประเภท', pick(q['ประเภท'])], ['ผู้นำ', text(q['ผู้นำ'])], ['เมืองหลวง', text(q['เมืองหลวง'])], ['ความเชื่อหลัก', text(q['ความเชื่อหลัก'])], ['เศรษฐกิจ', text(q['เศรษฐกิจ'])]]) }; };
const placeRow = p => ({ id: p.id, title: p.n, th: p.th, tag: 'Location', sub: [KINDS[p.t], p.c].filter(Boolean).join(' · '), body: p.d, facts: [], land: p.reg, w: p.w, img: p.img });
let memo = {};
const notion = env => ({ Authorization: 'Bearer ' + String(env.NOTION_TOKEN || '').trim(), 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' });
async function rows(env, id, make) {
  if (memo[id]?.until > Date.now()) return memo[id].list;
  if (!id) bad('codex_access', 503);
  const out = []; let cursor;
  do {
    const r = await fetch(`https://api.notion.com/v1/databases/${id}/query`, { method: 'POST', headers: notion(env), body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }) });
    if (!r.ok) { console.error('codex notion ' + r.status + ' ' + (await r.text()).slice(0, 300)); if (memo[id]) return memo[id].list; bad([401, 403, 404].includes(r.status) ? 'codex_access' : 'busy', 503); }
    const j = await r.json(); out.push(...j.results.map(make).filter(x => x.title)); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  memo[id] = { list: out, until: Date.now() + 6e5 }; return out;
}
/** แต่ละฐานพลาดแยกกัน หน้าเว็บบอกได้ว่าขาดอะไร / เทพและดินแดน: img = "w:<รหัสหน้า>", old = ภาพที่เก็บไว้ต้องตรวจกับ Notion ใหม่ */
export async function setting(env) {
  const src = [['Deity', () => rows(env, env.GOD_DB, godRow)], ['Land', () => rows(env, env.LAND_DB, landRow)], ['Location', async () => (await places(env)).map(placeRow)]];
  const [kept, ...got] = await Promise.allSettled([guard(async () => (await (await db(env)).prepare("SELECT id, ver, src<>'' AS has FROM codex_world").all()).results), ...src.map(([, f]) => f())]);
  const have = new Map(kept.status === 'fulfilled' ? kept.value.map(x => [x.id, x]) : []);
  const art = ({ ver, ...x }) => { const h = have.get(x.id), old = h?.ver !== ver; return kept.status === 'fulfilled' && (h?.has || old) ? { ...x, img: 'w:' + x.id, ...(old ? { old } : {}) } : x; };
  return { list: got.flatMap((x, i) => (x.status !== 'fulfilled' ? [] : i < 2 ? x.value.map(art) : x.value)), missing: src.map(([k]) => k).filter((_, i) => got[i].status === 'rejected') };
}

/* ---------- ภาพในหน้าเทพและดินแดน ----------
   ลิงก์รูปของ Notion หมดอายุใน 1 ชั่วโมงและไฟล์ใหญ่ หน้าเว็บจึงย่อแล้วเก็บสำเนาไว้ใน codex_world ครั้งเดียว ใช้ร่วมกันทุกคน
   เมื่อหน้าใน Notion ถูกแก้ หน้าเว็บตรวจใหม่เอง */
const worldRow = async (env, id) => (id.startsWith('e-') ? await whoPic(env, id) : (await Promise.all([rows(env, env.GOD_DB, godRow), rows(env, env.LAND_DB, landRow)])).flat().find(x => x.id === id)) || bad('gone', 404);
/** ภาพแรกในเนื้อหน้า src คงเดิมตราบที่ยังเป็นไฟล์เดิม (ตัดส่วนที่หมดอายุออก) */
async function firstImage(env, id) {
  const r = await fetch(`https://api.notion.com/v1/blocks/${id}/children?page_size=50`, { headers: notion(env) });
  if (!r.ok) { console.error('codex notion blocks ' + r.status); bad('busy', 503); }
  return imageUrl((await r.json()).results.find(b => b.type === 'image')?.image);
}
function imageUrl(m) {
  const url = m?.file?.url || m?.external?.url || '';
  return url.startsWith('https://') ? { url, src: m.file ? url.split('?')[0] : url } : null;
}
export const worldPicture = (env, id, small) => guard(async () => (await (await db(env)).prepare(`SELECT ${small ? 'small' : 'big'} AS data FROM codex_world WHERE id=? AND src<>''`).bind(id).first()) || bad('gone', 404));
/** ตรวจว่าภาพเปลี่ยนไหม ถ้าเปลี่ยนส่งไฟล์จริงให้หน้าเว็บย่อ ถ้าไม่เปลี่ยนตอบ { same } */
export const worldSource = (env, id) => guard(async () => {
  const { ver, block } = await worldRow(env, id), m = await (block ? oneImage(env, block) : firstImage(env, id)), d = await db(env), was = await d.prepare('SELECT src FROM codex_world WHERE id=?').bind(id).first();
  if (!m) { await d.prepare("INSERT OR REPLACE INTO codex_world (id, ver, src, big, small) VALUES (?,?,'','','')").bind(id, ver).run(); return { same: true, none: true }; }
  if (was?.src === m.src) { await d.prepare('UPDATE codex_world SET ver=? WHERE id=?').bind(ver, id).run(); return { same: true }; }
  const f = await fetch(m.url); if (!f.ok || !/^image\//.test(f.headers.get('Content-Type') || 'image/')) bad('busy', 503);
  return new Response(f.body, { headers: { 'Content-Type': f.headers.get('Content-Type') || 'image/png', 'X-Content-Type-Options': 'nosniff' } });
});
export const saveWorld = (env, b) => guard(async () => {
  const id = String(b.id || ''), big = String(b.big || ''), small = String(b.small || ''); if (big.length > 640000 || small.length > 120000) bad('img_big', 413); if (!PIC.test(big) || !PIC.test(small)) bad('bad_img');
  const { ver, block } = await worldRow(env, id), m = await (block ? oneImage(env, block) : firstImage(env, id)) || bad('gone', 404);
  await (await db(env)).prepare('INSERT OR REPLACE INTO codex_world (id, ver, src, big, small) VALUES (?,?,?,?,?)').bind(id, ver, m.src, big, small).run(); return { ok: true };
});

/* ---------- NPC และองค์กรในเนื้อหน้า Notion ----------
   อ่านหน้าละครั้งแล้วเก็บใน codex_pages หน้าเว็บสั่งอ่านใหม่ทีละหน้าเมื่อหน้านั้นถูกแก้ (หนึ่งหน้าใช้หลายคำขอ รวมทุกหน้าในคำขอเดียวเกินโควตาของ Worker) */
const get = async (env, path) => { const r = await fetch('https://api.notion.com/v1/' + path, { headers: notion(env) }); if (!r.ok) { console.error('codex notion ' + r.status + ' ' + path); bad([401, 403, 404].includes(r.status) ? 'codex_access' : 'busy', 503); } return r.json(); };
const oneImage = async (env, block) => imageUrl((await get(env, 'blocks/' + block)).image);
/** หน้าที่ต้องอ่านและเวลาแก้ล่าสุด: ดินแดนทุกแห่ง และหน้าใน PAGES */
async function whoPages(env) {
  if (memo.who?.until > Date.now()) return memo.who;
  const [lands, ...w] = await Promise.allSettled([rows(env, env.LAND_DB, landRow), ...Object.values(PAGES).map(id => get(env, 'pages/' + id))]), list = [], missing = [];
  if (lands.status === 'fulfilled') list.push(...lands.value.map(x => ({ id: x.id, ver: x.ver, title: x.title, land: true }))); else missing.push('Land');
  Object.entries(PAGES).forEach(([k, id], i) => { if (w[i].status === 'rejected') return missing.push('หน้า ' + k.replace('_', '.')); const p = w[i].value; list.push({ id, ver: p.last_edited_time || '', title: text(Object.values(p.properties || {}).find(x => x.type === 'title' || x.title)).replace(/^\[.+?\]\s*/, '') || k }); });
  return (memo.who = { list, missing, until: Date.now() + (missing.length ? 3e4 : 6e5) });
}
/** รายการที่ประกอบแล้วเก็บไว้ในแถว "people" ประกอบใหม่เฉพาะเมื่อมีหน้าที่เพิ่งอ่าน (ข้อความรวมหลายแสนตัวอักษร) / เนื้อเก่าใช้ต่อได้จนกว่าจะอ่านใหม่เสร็จ */
async function whoList(env) {
  const { list, missing } = await whoPages(env), d = await db(env), kept = new Map((await d.prepare('SELECT id, ver FROM codex_pages').all()).results.map(x => [x.id, x.ver]));
  const use = list.filter(p => kept.has(p.id)), sig = REV + use.map(p => p.id.slice(-8) + kept.get(p.id) + p.title).join(), stale = list.filter(p => kept.get(p.id) !== p.ver).map(p => p.id);
  if (kept.get('people') === sig) return { people: JSON.parse((await d.prepare("SELECT lines FROM codex_pages WHERE id='people'").first()).lines), missing, stale };
  const lines = new Map((await d.prepare('SELECT id, lines FROM codex_pages').all()).results.map(x => [x.id, x.lines])), l = people(new Map(use.map(p => [p.id, { title: p.title, land: p.land, ver: kept.get(p.id), lines: JSON.parse(lines.get(p.id)) }])));
  if (!stale.length) await d.prepare("INSERT OR REPLACE INTO codex_pages (id, ver, title, lines) VALUES ('people',?,'',?)").bind(sig, JSON.stringify(l)).run(); return { people: l, missing, stale };
}
export const who = env => guard(async () => {
  const { people: l, missing, stale } = await whoList(env), have = new Map((await (await db(env)).prepare("SELECT id, ver, src<>'' AS has FROM codex_world WHERE id LIKE 'e-%'").all()).results.map(x => [x.id, x]));
  return { list: l.map(({ pic, ...x }) => { const id = x.ref.replace(':', '-'), h = have.get(id); return pic ? { ...x, img: 'w:' + id, ...(h?.ver !== pic.ver || !h.has ? { old: true } : {}) } : x; }), missing, stale };
});
export const whoRead = (env, b) => guard(async () => {
  const p = (await whoPages(env)).list.find(x => x.id === b.id) || bad('gone', 404), lines = await readPage(path => get(env, path), p.id);
  await (await db(env)).prepare('INSERT OR REPLACE INTO codex_pages (id, ver, title, lines) VALUES (?,?,?,?)').bind(p.id, p.ver, p.title, JSON.stringify(lines)).run(); return { ok: true };
});
const whoPic = async (env, id) => (await whoList(env)).people.find(x => x.ref.replace(':', '-') === id)?.pic;
