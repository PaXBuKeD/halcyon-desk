/**
 * Halcyon Desk — ระบบหลังบ้าน (Cloudflare Worker) วิธีติดตั้งอยู่ใน README.md
 * Secret : DISCORD_CLIENT_SECRET, SESSION_SECRET, NOTION_TOKEN, GOOGLE_KEY, DISCORD_WEBHOOK (webhook ของ forum ตัวละคร ไม่ใส่ = ไม่โพสต์)
 * ตัวแปร : SITE_URL, GUILD_ID, DISCORD_CLIENT_ID, DM_ROLE_ID, REGISTRY_DB, CHARACTER_FORUM (อยู่ใน wrangler.toml)
 * LIVE = ใครบันทึกลง Sheet ของตัวละครในทะเบียนได้: "on" = เจ้าของทุกคนและ DM, "dm" = คนที่มี role DM กับตัวละครของตัวเอง, "off" = ไม่มีใคร (ไฟล์ TEST ของ DM ใช้ได้เสมอ)
 */
import { Err, bad } from './err.js';
import { login, callback, verify, sign } from './auth.js';
import { registry, forget } from './registry.js';
import { readTabs, readGrey, fileInfo, writeCells, checkChanges, readCell, keyOf } from './google.js';
import { post, hasHook, hookInfo } from './discord.js';
import { tradePlan, tradeText, stamp } from '../js/trade.js';
import { parseSheet, sheetId, SPELLS, spellSlots } from '../js/sheet21.js';

/** ส่งออกไปหน้าเว็บโดยไม่มี Discord ID */
const pub = (r, user, rows) => {
  // Sheet เดียวกันอยู่ในแถวของคนอื่นด้วย = ยังบอกไม่ได้ว่าใครเป็นเจ้าของ ห้ามเขียน
  const clash = !!r.sheet && rows.some(o => o !== r && o.sheet === r.sheet && o.uid !== r.uid), mine = !!r.uid && r.uid === user.uid;
  return { thread: r.thread, name: r.name, player: r.player, cls: r.cls, type: r.type, status: r.status, link: r.sheet ? r.link : '', threadUrl: r.threadUrl, img: /^https:/.test(r.img) ? r.img : '', mine, clash, can: (mine || !!user.dm) && !clash };
};

/** อ่าน Sheet 1 ไฟล์ → { sheet, editor, problem } */
async function open(env, id) {
  const out = { sheet: null, editor: false, problem: '' };
  try {
    const [tabs, grey] = await Promise.all([readTabs(env, id), readGrey(env, id)]);
    out.sheet = parseSheet(tabs, grey); if (!out.sheet) out.problem = 'not_21'; else out.editor = (await fileInfo(env, id)).editor;
  } catch (e) {
    if (!(e instanceof Err) || !['sheet_private', 'sheet_gone', 'not_21'].includes(e.code)) throw e;
    if (!out.sheet) out.problem = e.code; // อ่านได้แต่ดูสิทธิ์ไม่ได้ = ยังไม่ได้แชร์ให้บอท
  }
  return out;
}
const isTest = name => /\bTEST\b/.test(name);
/** ไฟล์ทดสอบของ DM ไม่ต้องอยู่ในทะเบียน */
async function testFile(env, user, id) { if (!user.dm) bad('forbidden', 403); const f = await fileInfo(env, id); if (!isTest(f.name)) bad('not_test', 409); return f; }
async function testSheet(env, user, id) {
  const f = await testFile(env, user, id), link = `https://docs.google.com/spreadsheets/d/${id}/edit`;
  return { char: { thread: '', test: id, name: f.name, player: 'ไฟล์ทดสอบ', cls: '', type: 'GSheet 2.1', status: '', link, threadUrl: '', img: '', mine: true, clash: false, can: true }, bot: keyOf(env).client_email, live: true, ...await open(env, id) };
}

// ช่องที่การ Rest แตะได้: ช่องเตรียมและชื่อ Spell, รายการ Feature, Weapon Mastery
const REST = new Set([...Object.keys(SPELLS).flatMap(lv => spellSlots(lv).flatMap(s => [`${s.tab}!${s.box}`, `${s.tab}!${s.cell}`])), ...['C', 'P', 'AC'].flatMap(c => Array.from({ length: 26 }, (_, i) => `v2.1!${c}${59 + i}`)), ...[37, 38, 39, 40, 41, 42].map(r => 'v2.1!R' + r)]);
/** ซื้อขาย: คิดราคา เงิน และช่องที่เขียนเองจาก Sheet ตอนนี้ หน้าเว็บส่งแค่รายการกับ Note ของของใหม่ */
async function trade(env, id, body, thread) {
  const s = parseSheet(await readTabs(env, id)) || bad('not_21', 409);
  if (!Array.isArray(body.log) || !body.log.length) bad('no_change');
  if (body.stamp !== stamp(s)) bad('changed', 409);
  const p = tradePlan(s, body.log, body.notes); if (p.stop) bad(p.stop, 409);
  if (p.changes.length) await writeCells(env, id, p.changes);
  const text = tradeText(s.name, p), out = { text, ok: false, code: '', retry: '' };
  if (!thread) out.code = 'test_file';
  else if (!hasHook(env)) out.code = 'no_webhook';
  else try { out.ok = await post(env, thread, text); } catch (e) { out.code = e.code || 'post_failed'; }
  // ส่งซ้ำได้เฉพาะข้อความที่ระบบเขียนเอง (เซ็นไว้) ภายใน 1 วัน
  if (thread && !out.ok) out.retry = await sign({ use: 'post', thread, text, exp: Date.now() + 864e5 }, env.SESSION_SECRET);
  let now; try { now = await open(env, id); } catch { now = { reload: true }; } // เขียนไปแล้ว ห้ามตอบว่าไม่สำเร็จ
  return { ...now, post: out };
}
async function repost(env, token) { const t = await verify(token, env.SESSION_SECRET, 'post') || bad('post_expired', 410); await post(env, t.thread, t.text); return { ok: true }; }
async function save(env, id, body, thread) {
  if (body.kind === 'trade') return trade(env, id, body, thread);
  if (body.kind !== 'rest') bad('bad_kind');
  checkChanges(body.changes); if (!body.changes.length) bad('no_change'); if (!body.changes.every(c => REST.has(c.cell))) bad('bad_cells');
  if (!parseSheet(await readTabs(env, id))) bad('not_21', 409);
  await writeCells(env, id, body.changes);
  return open(env, id);
}
async function saveChar(env, user, thread, body) {
  const rows = await registry(env, true), row = rows.find(r => r.thread === thread) || bad('no_char', 404), char = pub(row, user, rows);
  if (!char.can) bad(char.clash ? 'clash' : 'forbidden', 403);
  if (!isLive(env, user, char)) bad('beta_lock', 403);
  if (!row.sheet) bad('sheet_gone', 404);
  return save(env, row.sheet, body, thread);
}

const isLive = (env, user, char) => env.LIVE === 'on' || (env.LIVE === 'dm' && !!user.dm && char.mine);

async function character(env, user, thread, fresh) {
  const rows = await registry(env, fresh), row = rows.find(r => r.thread === thread);
  if (!row) bad('no_char', 404);
  const char = pub(row, user, rows), out = { char, bot: keyOf(env).client_email, live: isLive(env, user, char), sheet: null, editor: false, problem: '' };
  if (row.type === 'D&D Beyond') return { ...out, problem: 'beyond' };
  if (!row.sheet) return { ...out, problem: 'no_link' };
  return { ...out, ...await open(env, row.sheet) };
}

/** DM ตรวจว่าต่อครบทุกระบบ */
async function setup(env) {
  const one = async f => { try { return { ok: true, note: await f() }; } catch (e) { return { ok: false, code: e.code || 'server' }; } };
  const TEMPLATE = '1BovEnx3LzxSikurexhgv2w6vnf82ww7dCgHxR1YVC6s';
  return {
    notion: await one(async () => { const r = await registry(env, true); return `${r.length} แถว เป็น GSheet 2.1 ${r.filter(x => x.type === 'GSheet 2.1').length} แถว`; }),
    key: await one(async () => keyOf(env).client_email),
    sheets: await one(async () => (parseSheet(await readTabs(env, TEMPLATE)) ? 'อ่าน Sheet ต้นฉบับได้' : bad('not_21'))),
    tally: await one(() => hookInfo(env)),
    drive: await one(async () => (await fileInfo(env, TEMPLATE)).name),
  };
}
/** ทดสอบเขียนกับไฟล์สำเนา: DT +1 อ่านกลับ แล้วคืนค่าเดิม */
async function testWrite(env, user, link) {
  if (!user.dm) bad('forbidden', 403);
  const id = sheetId(link) || bad('bad_link'), f = await fileInfo(env, id);
  if (!isTest(f.name)) bad('not_test', 409);
  if (!f.editor) bad('not_editor', 409);
  if (!parseSheet(await readTabs(env, id))) bad('not_21', 409);
  const cell = 'v2.1!AE7', was = await readCell(env, id, cell), next = (Number(was) || 0) + 1;
  await writeCells(env, id, [{ cell, from: was, to: next }]);
  const got = await readCell(env, id, cell);
  await writeCells(env, id, [{ cell, from: got, to: was }]);
  if (Number(got) !== next || String(await readCell(env, id, cell)) !== String(was)) bad('test_failed', 502);
  return { ok: true, name: f.name, was, next };
}

async function route(req, env, u, user) {
  const p = u.pathname.split('/').filter(Boolean);
  if (p[0] === 'me') return { user: user ? { name: user.name, avatar: user.avatar, dm: !!user.dm } : null };
  if (!user) bad('login', 401);
  if (req.method === 'GET' && p[0] === 'chars' && !p[1]) { const rows = await registry(env); return { list: rows.filter(r => r.thread).map(r => pub(r, user, rows)) }; }
  if (req.method === 'GET' && p[0] === 'chars' && /^\d{15,22}$/.test(p[1]) && !p[2]) return character(env, user, p[1], u.searchParams.has('fresh'));
  if (req.method === 'GET' && p[0] === 'setup') return user.dm ? setup(env) : bad('forbidden', 403);
  const file = /^[\w-]{20,80}$/.test(p[1] || '');
  if (req.method === 'GET' && p[0] === 'sheets' && file && !p[2]) return testSheet(env, user, p[1]);
  if (req.method === 'POST') {
    const t = await req.text(); let b = {}; if (t.length > 1e6) bad('too_big', 413);
    try { b = JSON.parse(t) || {}; } catch { bad('bad_json'); }
    if (p[0] === 'test-write') return testWrite(env, user, b.link);
    if (p[0] === 'chars' && /^\d{15,22}$/.test(p[1]) && p[2] === 'save') return saveChar(env, user, p[1], b);
    if (p[0] === 'sheets' && file && p[2] === 'save') { await testFile(env, user, p[1]); return save(env, p[1], b, ''); }
    if (p[0] === 'post') return repost(env, b.token);
  }
  return bad('not_found', 404);
}

async function handle(req, env) {
  const u = new URL(req.url), cors = { 'Access-Control-Allow-Origin': new URL(env.SITE_URL).origin, Vary: 'Origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
  if (u.pathname === '/auth/login') return login(env, u);
  if (u.pathname === '/auth/callback') return callback(req, env, u);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  try {
    const a = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || '');
    return json(await route(req, env, u, a ? await verify(a[1], env.SESSION_SECRET, 'session') : null));
  } catch (e) {
    if (e instanceof Err) return json({ error: e.code, ...(e.more || {}) }, e.status);
    console.error(e && e.stack); return json({ error: 'server' }, 500);
  }
}
export default { fetch: handle, _sign: sign, _forget: forget };
