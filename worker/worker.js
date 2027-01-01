/**
 * Halcyon Desk — ระบบหลังบ้าน (Cloudflare Worker) วิธีติดตั้งอยู่ใน README.md
 * Secret : DISCORD_CLIENT_SECRET, SESSION_SECRET, NOTION_TOKEN, GOOGLE_KEY, DISCORD_WEBHOOK (webhook ของ forum ตัวละคร ไม่ใส่ = ไม่โพสต์)
 * ตัวแปร : SITE_URL, GUILD_ID, DISCORD_CLIENT_ID, DM_ROLE_ID, REGISTRY_DB, CHARACTER_FORUM (อยู่ใน wrangler.toml)
 * LIVE = ใครบันทึกลง Sheet ของตัวละครในทะเบียนได้: "on" = เจ้าของทุกคนและ DM, "dm" = คนที่มี role DM กับตัวละครของตัวเอง, "off" = ไม่มีใคร (ไฟล์ TEST ของ DM ใช้ได้เสมอ)
 */
import { Err, bad } from './err.js';
import { login, callback, DM_DAYS, backWith, verify, sign } from './auth.js';
import { registry, forget, setType } from './registry.js';
import { readTabs, readGrey, fileInfo, writeCells, snapshot, undoCells, restore, syncFormulas, checkChanges, readCell, keyOf, maker, isOpen } from './google.js';
import { post, hasHook, hookInfo, linkCard } from './discord.js';
import * as HI from './history.js';
import * as RB from './rebuild.js';
import * as UP from './upgrade.js';
import * as AT from './atlas.js';
import * as CAL from './calendar.js';
import * as CX from './codex.js';
import { updateCard, newPost, followSheet, followAll } from './card.js';
import { followTags, lastTags } from './tags.js';
import { ready as tagsReady } from './tagbot.js';
import { rebuildText } from '../js/rebuildtext.js';
import { tradePlan, tradeText, coinText, stamp, plain } from '../js/trade.js';
import { levelText, undoText } from '../js/leveltext.js';
import { parseSheet, sheetId, SPELLS, spellSlots, BAGS } from '../js/sheet21.js';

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
    const [tabs, look] = await Promise.all([readTabs(env, id), readGrey(env, id)]);
    out.sheet = parseSheet(tabs, look.grey); if (out.sheet) out.sheet.notes = look.notes; if (look.up === 'busy') { out.sheet = null; out.problem = 'upgrade_busy'; } else if (!out.sheet) out.problem = 'not_21'; else out.upgraded = look.up === 'done'; if (out.sheet) out.editor = (await fileInfo(env, id)).editor;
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
/** เขียนลง Sheet แล้วจดประวัติพร้อมค่าก่อนเขียนไว้ย้อนกลับ ดูค่าเดิมหรือจดไม่ได้ก็ยังบันทึกตามปกติ แค่ย้อนกลับไม่ได้ */
async function writeNoted(env, id, changes, by, what) {
  let snap = null; if (by && changes.length) try { snap = await snapshot(env, id, changes.map(c => c.cell)); } catch (e) { console.error('snapshot ' + (e.code || e.message)); }
  if (changes.length) await writeCells(env, id, changes); if (by) await HI.note(env, { ...by, sheet: id, ...what, cells: snap && undoCells(snap, changes) });
}
/** ซื้อขาย: คิดราคา เงิน และช่องที่เขียนเองจาก Sheet ตอนนี้ หน้าเว็บส่งแค่รายการกับ Note ของของใหม่ */
async function trade(env, id, body, thread, by) {
  const s = parseSheet(await readTabs(env, id)) || bad('not_21', 409);
  if (!Array.isArray(body.log) || !body.log.length) bad('no_change');
  if (body.stamp !== stamp(s)) bad('changed', 409);
  const p = tradePlan(s, body.log, body.notes); if (p.stop) bad(p.stop, 409);
  await writeNoted(env, id, p.changes, by, { kind: 'trade', title: 'ซื้อขาย', rows: [...p.lines.map(l => `${{ buy: 'ซื้อ', sell: 'ขาย', hire: 'จ้าง' }[l.act]} ${l.name}${l.qty > 1 ? ` ×${l.qty}` : ''} ${l.cp < 0 ? '−' : '+'}${coinText(Math.abs(l.cp))}${l.custom ? ' (พิมพ์เอง)' : ''}${l.off ? ' (ลด 20% จาก Crafter)' : ''}`), `เงินเหลือ ${coinText(p.after)}`] });
  return { ...await tell(env, thread, tradeText(s.name, p)), ...await reopen(env, id) };
}
const reopen = async (env, id) => { try { return await open(env, id); } catch { return { reload: true }; } }; // เขียนไปแล้ว ห้ามตอบว่าไม่สำเร็จ
/** ให้ Tally โพสต์ ไม่สำเร็จก็บอกเหตุผลและให้ส่งซ้ำได้ */
async function tell(env, thread, text) {
  const out = { text, ok: false, code: '', retry: '' };
  if (!thread) out.code = 'test_file';
  else if (!hasHook(env)) out.code = 'no_webhook';
  else try { out.ok = await post(env, thread, text); } catch (e) { out.code = e.code || 'post_failed'; }
  // ส่งซ้ำได้เฉพาะข้อความที่ระบบเขียนเอง (เซ็นไว้) ภายใน 1 วัน
  if (thread && !out.ok) out.retry = await sign({ use: 'post', thread, text, exp: Date.now() + 864e5 }, env.SESSION_SECRET);
  return { post: out };
}
// ช่องที่อัปเวลเขียนได้ เพิ่มจากช่องของ Rest
const LEVEL = new Set([...['T5', 'R17', 'C91', 'I51', 'I52', 'I53', 'AR60', 'AR61', 'AR62', 'AS57', 'C16', 'C21', 'C26', 'C31', 'C36', 'C41'], ...Array.from({ length: 18 }, (_, i) => 'H' + (25 + i)), ...Array.from({ length: 11 }, (_, i) => 'R' + (46 + i)), ...Array.from({ length: 12 }, (_, i) => 'AC' + (45 + i)), ...Array.from({ length: 5 }, (_, i) => 'R' + (32 + i))].map(c => 'v2.1!' + c).concat('Additional!AR80', BAGS.flatMap(b => b.flatMap(c => Array.from({ length: 74 }, (_, i) => `Inventory!${c}${3 + i}`)))));
const levelOf = t => Math.min(20, (String(t).match(/\d+/g) || []).reduce((n, x) => n + +x, 0)), DT = 10;
/** อัปทีละ 1 Level: ช่องมาจากกฎในหน้าเว็บ Worker ตรวจว่าเพิ่ม 1 Level จริง หัก DT เอง และเขียนข้อความของ Tally เอง */
async function levelUp(env, id, body, thread, by) {
  checkChanges(body.changes); if (!body.changes.every(c => REST.has(c.cell) || LEVEL.has(c.cell))) bad('bad_cells');
  const s = parseSheet(await readTabs(env, id)) || bad('not_21', 409), t = body.changes.find(c => c.cell === 'v2.1!T5'); if (body.from !== s.cls) bad('changed', 409);
  if (!t || levelOf(t.to) !== (s.level || 0) + 1 || (s.level || 0) >= 20) bad('bad_level', 409);
  const changes = [...body.changes]; if (body.dt) { if (!Number.isInteger(s.dt) || s.dt < DT) bad('no_dt', 409); changes.push({ cell: 'v2.1!AE7', from: s.cells.AE7, to: s.dt - DT }); }
  await writeNoted(env, id, changes, by, { kind: 'level', title: `อัปเป็น Level ${(s.level || 0) + 1}`, rows: [`${s.cls} → ${t.to}`, ...(Array.isArray(body.picks) ? body.picks : []).filter(p => Array.isArray(p) && Array.isArray(p[1])).slice(0, 24).map(([k, v]) => `${plain(k, 60)}: ${v.slice(0, 40).map(x => plain(x)).filter(Boolean).join(', ')}`), body.dt ? `ใช้ ${DT} DT เหลือ ${s.dt - DT} DT` : ''] });
  const now = await reopen(env, id), n = now.sheet || {}; return { ...await tell(env, thread, levelText({ name: s.name, from: s.cls, to: t.to, level: (s.level || 0) + 1, hpWas: s.hp, hp: n.hp, dt: body.dt ? [s.dt, s.dt - DT] : null, picks: body.picks }, plain)), ...(thread ? { card: await followSheet(env, thread) } : {}), ...now };
}
async function repost(env, token) { const t = await verify(token, env.SESSION_SECRET, 'post') || bad('post_expired', 410); await post(env, t.thread, t.text); return { ok: true }; }
/** ก่อนบันทึกทุกครั้ง ถ้าสูตรใน Sheet เป็นรุ่นเก่า อัปเดตให้ก่อน แล้วค่อยอ่านค่าไปคิดต่อ */
async function save(env, id, body, thread, user) {
  if (!['trade', 'level', 'rest'].includes(body.kind)) bad('bad_kind');
  return HI.locked(env, id, async () => { const f = await syncFormulas(env, id), out = await write(env, id, body, thread, { key: thread || id, user }); return f?.n ? { ...out, formulas: f } : out; });
}
async function write(env, id, body, thread, by) {
  if (body.kind === 'trade') return trade(env, id, body, thread, by);
  if (body.kind === 'level') return levelUp(env, id, body, thread, by);
  if (body.kind !== 'rest') bad('bad_kind');
  checkChanges(body.changes); if (!body.changes.length) bad('no_change'); if (!body.changes.every(c => REST.has(c.cell))) bad('bad_cells');
  const s = parseSheet(await readTabs(env, id)) || bad('not_21', 409);
  await writeNoted(env, id, body.changes, by, { kind: 'rest', title: 'Rest', rows: HI.restRows(s, body.changes) });
  return reopen(env, id);
}
/** ตัวละครหรือไฟล์ TEST ที่ดูประวัติและย้อนกลับได้: เจ้าของหรือ DM */
async function historyTarget(env, user, kind, id, fresh) {
  if (kind === 'sheets') { await testFile(env, user, id); return { key: id, sheet: id, thread: '', can: true }; }
  const rows = await registry(env, fresh), r = rows.find(x => x.thread === id) || bad('no_char', 404), c = pub(r, user, rows); if (!c.mine && !user.dm) bad('forbidden', 403);
  return { key: id, sheet: r.sheet, thread: id, can: c.can && isLive(env, user, c) };
}
const historyOf = async (env, user, kind, id) => { const t = await historyTarget(env, user, kind, id); return HI.list(env, t.key, t.sheet, t.can); };
/** ย้อนกลับการบันทึกล่าสุด ซื้อขายกับอัปเวลเคยโพสต์ลง thread ไว้ จึงโพสต์บอกว่ายกเลิกแล้วด้วย */
async function undoLast(env, user, kind, id, b) {
  const t = await historyTarget(env, user, kind, id, true); if (!t.can) bad('forbidden', 403); if (!t.sheet) bad('sheet_gone', 404);
  const r = await HI.locked(env, t.sheet, async () => {
    const x = await HI.take(env, t.key, t.sheet, b.id); try { await restore(env, t.sheet, x.cells); } catch (e) { await HI.giveBack(env, x); throw e; }
    await HI.note(env, { key: t.key, sheet: t.sheet, user, kind: 'undo', title: `ย้อนกลับ: ${x.title}`, rows: JSON.parse(x.rows) }); return x;
  });
  const now = await reopen(env, t.sheet); return { ...(r.kind === 'rest' ? {} : await tell(env, t.thread, undoText(now.sheet?.name, r, plain))), ...(r.kind === 'level' && t.thread ? { card: await followSheet(env, t.thread) } : {}), ...now };
}
/** หน้าสรุปปาร์ตี้ของ DM: อ่านตัวละ 1 คำขอ (โควตา Google 60 ครั้งต่อนาทีรวมทุกคน) */
const PARTY = 8;
async function party(env, user, ids) {
  if (!user.dm) bad('forbidden', 403); const want = [...new Set(ids.split(',').filter(x => /^\d{15,22}$/.test(x)))]; if (!want.length || want.length > PARTY) bad('party_size'); const rows = await registry(env);
  return { list: await Promise.all(want.map(async id => {
    const r = rows.find(x => x.thread === id); if (!r) return { thread: id, name: '', problem: 'no_char' }; const c = pub(r, user, rows), out = { thread: id, name: c.name, player: c.player, cls: c.cls, img: c.img, problem: '' };
    if (r.type === 'D&D Beyond') return { ...out, problem: 'beyond' }; if (!r.sheet) return { ...out, problem: 'no_link' };
    try { const s = parseSheet(await readTabs(env, r.sheet)); if (!s) return { ...out, problem: 'not_21' }; const k = n => s.skills.find(x => x.name === n)?.v ?? null;
      return { ...out, name: s.name || c.name, cls: s.cls || c.cls, img: s.img || c.img, species: s.species, level: s.level, ac: s.ac, hp: s.hp, hpNow: s.hpNow, hpTemp: s.hpTemp, init: s.init, speed: s.speed, passive: s.passive, dc: s.casting?.dc ?? null, saves: s.abilities.map(a => [a.k, a.save, a.prof]), langs: s.langs, tools: s.prof.tool, resist: s.defense.resist, immune: s.defense.immune, insight: k('Insight'), investigation: k('Investigation'), stealth: k('Stealth') };
    } catch (e) { if (!(e instanceof Err)) throw e; return { ...out, problem: e.code }; }
  })) };
}
/** ใส่ตัวละครจาก Character Builder ทั้งชุด ใช้ได้กับไฟล์ TEST เท่านั้น (ทดสอบระบบกับสูตรจริงของ Sheet) */
async function fill(env, id, body) {
  checkChanges(body.changes); if (!parseSheet(await readTabs(env, id))) bad('not_21', 409);
  await writeCells(env, id, body.changes); return reopen(env, id);
}
async function saveChar(env, user, thread, body) {
  const rows = await registry(env, true), row = rows.find(r => r.thread === thread) || bad('no_char', 404), char = pub(row, user, rows);
  if (!char.can) bad(char.clash ? 'clash' : 'forbidden', 403);
  if (!isLive(env, user, char)) bad('beta_lock', 403);
  if (!row.sheet) bad('sheet_gone', 404);
  return save(env, row.sheet, body, thread, user);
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

// ---- Rebuild (R03): ผู้เล่นส่งคำขอ → DM ตรวจ → เขียนลง Sheet เดิม / Sheet ไม่เปลี่ยนจนกว่า DM กดผ่าน
const REMAKE = new Set(['C6', 'T7', 'AJ11', 'D16', 'D21', 'D26', 'D31', 'D36', 'D41'].map(c => 'v2.1!' + c));
/** t = { thread, uid, name, player, sheet, can } ของตัวละครหรือไฟล์ TEST */
async function rebuildTarget(env, user, kind, id) {
  if (kind === 'sheets') { const f = await testFile(env, user, id); return { key: id, thread: '', uid: user.uid, name: f.name, player: 'ไฟล์ทดสอบ', sheet: id, can: true, url: `${env.SITE_URL}#/t/${id}/rebuild` }; }
  const rows = await registry(env, true), r = rows.find(x => x.thread === id) || bad('no_char', 404), c = pub(r, user, rows); if (c.clash) bad('clash', 403);
  return { key: id, thread: id, uid: r.uid, name: r.name, player: r.player, sheet: r.sheet, can: c.can, url: `${env.SITE_URL}#/c/${id}/rebuild` };
}
async function rebuildInfo(env, user, kind, id) {
  const t = await rebuildTarget(env, user, kind, id), list = await RB.history(env, t.key), last = list.find(r => r.status !== 'ยกเลิก'), show = last && ['รอตรวจ', 'ส่งกลับ'].includes(last.status) && t.can;
  return { req: last ? { ...last, uid: undefined, thread: undefined } : null, data: show ? await RB.data(env, last.id) : null, used: RB.used(list), can: t.can };
}
async function rebuildAct(env, user, kind, id, b) {
  const t = await rebuildTarget(env, user, kind, id); if (!t.can) bad('forbidden', 403); if (kind === 'chars' && env.LIVE !== 'on' && !(env.LIVE === 'dm' && user.dm)) bad('beta_lock', 403);
  if (!t.sheet) bad('sheet_gone', 404);
  const list = await RB.history(env, t.key), wait = list.find(r => r.status === 'รอตรวจ');
  if (b.act === 'send') {
    if (wait) bad('rebuild_wait', 409); if (RB.used(list) && !b.waive) bad('rebuild_used', 409); if (RB.used(list) && !String(b.why || '').trim()) bad('rebuild_why', 409);
    const s = parseSheet(await readTabs(env, t.sheet)) || bad('not_21', 409); if (!(await fileInfo(env, t.sheet)).editor) bad('not_editor', 409);
    if (!b.data?.st || !Array.isArray(b.data.st.levels) || b.data.st.levels.length !== s.level) bad('rebuild_level', 409);
    await RB.create(env, { ...t, thread: t.key, name: s.name || t.name, from: s.cls, to: b.to, why: String(b.why || '').trim(), waive: !!b.waive && !!RB.used(list) }, { st: b.data.st, keep: b.data.keep || {} });
    return { ...await rebuildInfo(env, user, kind, id), ...await tell(env, t.thread, rebuildText({ kind: 'send', name: s.name, url: t.url }, plain)) };
  }
  if (!wait || (b.id && b.id !== wait.id)) bad('rebuild_gone', 409);
  if (b.act === 'cancel') { await RB.decide(env, wait.id, 'ยกเลิก', user.name); return rebuildInfo(env, user, kind, id); }
  if (!user.dm) bad('forbidden', 403);
  if (b.act === 'return') {
    const msg = String(b.msg || '').trim() || bad('rebuild_msg'); await RB.decide(env, wait.id, 'ส่งกลับ', user.name, msg);
    return { ...await rebuildInfo(env, user, kind, id), ...await tell(env, t.thread, rebuildText({ kind: 'return', name: wait.name, url: t.url }, plain)) };
  }
  if (b.act !== 'approve') bad('bad_kind');
  checkChanges(b.changes); if (!b.changes.every(c => REST.has(c.cell) || LEVEL.has(c.cell) || REMAKE.has(c.cell))) bad('bad_cells');
  const { f, s } = await HI.locked(env, t.sheet, async () => {
  const f = await syncFormulas(env, t.sheet), s = parseSheet(await readTabs(env, t.sheet)) || bad('not_21', 409), cls = b.changes.find(c => c.cell === 'v2.1!T5')?.to ?? s.cls;
  if (b.stamp !== stamp(s) || b.from !== s.cls) bad('changed', 409); if (levelOf(cls) !== s.level) bad('rebuild_level', 409);
  await writeCells(env, t.sheet, b.changes);
  await HI.note(env, { key: t.key, sheet: t.sheet, user, kind: 'rebuild', title: 'Rebuild', rows: (Array.isArray(b.rows) ? b.rows : []).filter(Array.isArray).map(r => `${plain(r[0], 60)}: ${plain(r[1], 250) || '–'} → ${plain(r[2], 250) || '–'}`) }); return { f, s };
  });
  let marked = true; try { await RB.decide(env, wait.id, 'ผ่าน', user.name, String(b.msg || '')); } catch { try { await RB.decide(env, wait.id, 'ผ่าน', user.name, String(b.msg || '')); } catch { marked = false; } }
  const now = await reopen(env, t.sheet), rows = (Array.isArray(b.rows) ? b.rows : []).filter(Array.isArray); if (now.sheet?.hp && now.sheet.hp !== s.hp) rows.push(['HP สูงสุด', String(s.hp ?? '–'), String(now.sheet.hp)]);
  return { marked, ...(f?.n ? { formulas: f } : {}), ...await tell(env, t.thread, rebuildText({ name: now.sheet?.name || s.name, rows, gone: b.gone, dm: user.name }, plain)), ...(t.thread ? { card: await followSheet(env, t.thread) } : {}), ...now };
}
/** อัปเดต Sheet เก่าเป็น GSheet 2.1 ในไฟล์เดิม (worker/upgrade.js) เจ้าของหรือ DM เท่านั้น */
async function upgradeTarget(env, user, kind, id) {
  if (kind === 'sheets') { const f = await testFile(env, user, id); return { sheet: id, name: f.name, test: true }; }
  const rows = await registry(env, true), r = rows.find(x => x.thread === id) || bad('no_char', 404), c = pub(r, user, rows); if (!c.can) bad(c.clash ? 'clash' : 'forbidden', 403); if (!isLive(env, user, c)) bad('beta_lock', 403);
  if (r.type === 'D&D Beyond' || !r.sheet) bad('sheet_gone', 404); return { sheet: r.sheet, name: r.name };
}
async function upgrade(env, user, kind, id, b) {
  const t = await upgradeTarget(env, user, kind, id); if (!b) return UP.look(env, t.sheet, TEMPLATE);
  if (b.act === 'step' || b.act === 'fill') try { return await HI.locked(env, t.sheet, () => (b.act === 'step' ? UP.step(env, t.sheet, b.n, TEMPLATE) : UP.fill(env, t.sheet, b))); } catch (e) { throw e.code === 'not_21' ? new Err(409, 'upgrade_google', { step: b.act === 'step' ? b.n : 'fill' }) : e; }
  if (b.act === 'finish') { const r = await HI.locked(env, t.sheet, () => UP.finish(env, t.sheet)); await HI.note(env, { key: id, sheet: t.sheet, user, kind: 'upgrade', title: 'อัปเดต Sheet เป็น GSheet 2.1' }); let type = true; if (!t.test) try { await setType(env, t.sheet, 'GSheet 2.1'); } catch { type = false; } if (!t.test) await followSheet(env, id); return { ...r, type, ...await reopen(env, t.sheet) }; }
  if (b.act === 'undo') { const r = await HI.locked(env, t.sheet, () => UP.undo(env, t.sheet)); await HI.note(env, { key: id, sheet: t.sheet, user, kind: 'upgrade', title: 'ย้อนกลับไปใช้ Sheet เก่า' }); if (!t.test) try { await setType(env, t.sheet, 'Sheet เก่า'); } catch { /* เปลี่ยนใน Notion เองได้ */ } return r; }
  return bad('bad_kind');
}
/**
 * Rebuild แบบ manual (ทางหลัก): DM ตรวจใน Ticket แล้วมาบันทึก ไม่เขียน Sheet เลย
 * b = { thread, link?, from, to, note, waive?, why?, look? } link = Sheet ที่ใช้หลัง Rebuild ว่าง = Sheet เดิมในทะเบียน / look = ดูข้อมูลก่อนบันทึก
 * บันทึกก่อนเสมอ (นับสิทธิ์เดือนนี้และกันกดซ้ำ) แล้วค่อยแก้การ์ดกับทะเบียนและโพสต์ สองอย่างหลังพลาดได้โดยไม่ต้องบันทึกใหม่
 */
async function manualRebuild(env, user, b) {
  if (!user.dm) bad('forbidden', 403);
  const id = String(b.thread || ''), t = await rebuildTarget(env, user, 'chars', id), r = (await registry(env)).find(x => x.thread === id), list = await RB.history(env, id), used = RB.used(list), wait = list.some(x => x.status === 'รอตรวจ');
  let problem = '';
  const link = String(b.link || '').trim(), card = !!link || !!t.sheet;
  let seen = null; if (card && (b.look || link)) try { seen = await updateCard(env, user, id, { link, look: true }); } catch (e) { if (link || !(e instanceof Err)) throw e; problem = e.code; } // Sheet เดิมอ่านไม่ได้ ให้ DM พิมพ์ Class เอง
  if (b.look) return { from: r.cls, to: seen?.cls || '', name: seen?.name || r.name, moved: !!seen?.moved, card, problem, used, wait };
  const s = (k, n) => String(b[k] || '').trim().slice(0, n), from = s('from', 200), to = s('to', 200), note = s('note', 1500), why = s('why', 1500);
  if (wait) bad('rebuild_wait_dm', 409); if (used && !b.waive) bad('rebuild_used_dm', 409); if (used && !why) bad('rebuild_why', 409);
  if (!from || !to || !note) bad('manual_blank');
  await RB.create(env, { ...t, thread: id, from, to, why, waive: !!used, dm: user.name, msg: note }, { manual: true, note, link: seen?.link || r.link });
  await HI.note(env, { key: id, sheet: t.sheet || '', user, kind: 'rebuild', title: 'Rebuild (DM ตรวจใน Ticket)', rows: [from === to ? '' : `${from} → ${to}`, note] });
  let done = null; if (card) try { done = await updateCard(env, user, id, { link }); } catch (e) { done = { ok: false, code: e.code || 'server' }; }
  return { ok: true, card: done, ...await tell(env, id, rebuildText({ name: done?.name || seen?.name || r.name, rows: from === to ? [] : [['Class', from, to]], note, dm: user.name }, plain)) };
}
async function rebuildQueue(env, user) {
  if (!user.dm) bad('forbidden', 403); const [list, rows] = await Promise.all([RB.pending(env), registry(env)]);
  return { list: list.map(r => ({ ...r, uid: undefined, test: !rows.some(x => x.thread === r.thread) })) };
}

/**
 * ใส่ลิงก์เว็บบนการ์ดของตัวละครทุกตัวในทะเบียน ไม่ว่า Sheet รุ่นไหน (การ์ดที่ผู้เล่นอัปเดตเองข้อความจะถูกเขียนใหม่ จึงตรวจซ้ำตามเวลาใน wrangler.toml)
 * Cloudflare ให้เรียกออกนอกได้ 50 ครั้งต่อรอบ และการ์ดหนึ่งใช้ 1-2 ครั้ง จึงทำรอบละ 20 ใบ part = รอบที่เท่าไร
 */
const CARDS = 20;
async function linkCards(env, { thread, dry, part = 0 } = {}) {
  const seen = new Set(), rows = (await registry(env, true)).filter(r => r.thread && r.name && (!thread || r.thread === thread)).sort((a, b) => (b.type === 'GSheet 2.1') - (a.type === 'GSheet 2.1')).filter(r => !seen.has(r.thread) && seen.add(r.thread)), parts = Math.max(1, Math.ceil(rows.length / CARDS)), at = part % parts, list = [];
  for (const r of rows.slice(at * CARDS, at * CARDS + CARDS)) { let res; try { res = await linkCard(env, r.thread, dry, r.type); } catch (e) { res = e.code || 'server'; } list.push({ name: r.name, thread: r.thread, res }); }
  return { list, parts };
}

const TEMPLATE = '1BovEnx3LzxSikurexhgv2w6vnf82ww7dCgHxR1YVC6s';
/**
 * Character Builder: กรอกตัวละครใหม่ลงสำเนา GSheet 2.1 ที่ผู้เล่นแชร์ให้บอท
 * ลงได้เฉพาะ Sheet ว่าง หรือ Sheet ที่คนเดียวกันเคยให้กรอกและยังไม่อยู่ในทะเบียน (แก้ตามที่ DM ขอ)
 */
async function newSheet(env, user, b) {
  const id = sheetId(b.link) || bad('bad_link'); if (id === TEMPLATE) bad('is_template', 409);
  checkChanges(b.changes); if (!b.changes.some(c => c.cell === 'v2.1!C6' && String(c.to).trim())) bad('no_name');
  if ((await registry(env, true)).some(r => r.sheet === id)) bad('in_use', 409);
  let f; try { f = await fileInfo(env, id); } catch (e) { if (['sheet_gone', 'sheet_private'].includes(e.code)) bad('not_editor', 409); throw e; }
  if (!f.editor) bad('not_editor', 409);
  const s = parseSheet(await readTabs(env, id)) || bad('not_21', 409), tag = await maker(env, id), mine = tag?.uid === user.uid;
  if (!mine && (s.name || s.cls || s.species || s.spells.length || s.items.length)) bad('not_blank', 409);
  if (mine && !b.again) bad('ask_again', 409);
  await syncFormulas(env, id); // สำเนาที่ทำไว้ก่อนต้นฉบับเปลี่ยน ให้ได้สูตรและแถวใหม่ก่อนกรอก
  const next = new Set(b.changes.map(c => c.cell)), clean = !mine ? [] : Object.entries(tag.cells || {}).filter(([c]) => !next.has(c)).map(([cell, was]) => ({ cell, from: null, to: ['string', 'number'].includes(typeof was) ? was : '', undo: true, note: '', ...(/^(v2\.1!(C|P|AC)(59|6\d|7\d|8[0-4]))$/.test(cell) ? { head: false } : {}), ...(REST.has(cell) && !/!(C|P|AC)(59|6\d|7\d|8[0-4])$|!R/.test(cell) ? { fill: 'none' } : {}) }));
  const list = b.changes.map(c => ({ cell: c.cell, from: null, to: c.to, note: c.note ?? (mine ? '' : undefined), fill: c.fill ?? (mine && tag.cells?.[c.cell] !== undefined && REST.has(c.cell) && !/!(C|P|AC)(59|6\d|7\d|8[0-4])$|!R/.test(c.cell) ? 'none' : undefined), head: c.head }));
  await writeCells(env, id, [...list, ...clean], { uid: user.uid, tag: mine ? tag : null, title: `${String(b.changes.find(c => c.cell === 'v2.1!C6').to).trim().slice(0, 100)} - Halcyon Chronicle` });
  let hp = null; try { const n = parseSheet(await readTabs(env, id)); hp = n && { name: n.name, cls: n.cls, hp: n.hp, ac: n.ac }; } catch { /* กรอกไปแล้ว */ }
  return { ok: true, link: `https://docs.google.com/spreadsheets/d/${id}/edit`, open: await isOpen(env, id), sheet: hp };
}

/** DM ตรวจว่าต่อครบทุกระบบ */
async function setup(env) {
  const one = async f => { try { return { ok: true, note: await f() }; } catch (e) { return { ok: false, code: e.code || 'server' }; } };
  return {
    notion: await one(async () => { const r = await registry(env, true); return `${r.length} แถว เป็น GSheet 2.1 ${r.filter(x => x.type === 'GSheet 2.1').length} แถว`; }),
    key: await one(async () => keyOf(env).client_email),
    sheets: await one(async () => (parseSheet(await readTabs(env, TEMPLATE)) ? 'อ่าน Sheet ต้นฉบับได้' : bad('not_21'))),
    tally: await one(() => hookInfo(env)),
    tags: await one(async () => `แก้ Tag ในชื่อ ${await tagsReady(env)}`),
    rebuild: await one(async () => `รอตรวจ ${(await RB.pending(env)).length} คำขอ`),
    drive: await one(async () => (await fileInfo(env, TEMPLATE)).name),
    atlas: await one(async () => `${(await AT.places(env, true)).length} แห่ง`),
    atlasNotes: await one(async () => { await AT.dmInfo(env, { uid: '' }, 's:check'); return 'ใช้ได้'; }),
    calendar: await one(() => CAL.check(env)),
    history: await one(async () => { await HI.list(env, 'check', '', false); return 'ใช้ได้'; }),
    codex: await one(async () => { const { missing } = await CX.setting(env); if (missing.length) bad('codex_access'); return `${(await CX.board(env, { uid: '' })).posts.length} โพสต์`; }),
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
  if (p[0] === 'me') return { user: user ? { name: user.name, avatar: user.avatar, dm: !!user.dm } : null, bot: user ? keyOf(env).client_email : '' };
  if (req.method === 'GET' && p[0] === 'atlas' && !p[1]) return { list: await AT.places(env) }; // แผนที่เปิดดูได้โดยไม่ล็อกอิน
  if (req.method === 'GET' && p[0] === 'calendar' && !p[1]) return CAL.calendar(env, u.searchParams.get('week') || '', user?.dm ? user : null); // ผู้เล่นดูปฏิทินได้โดยไม่ล็อกอิน
  if (req.method === 'GET' && p[0] === 'tags' && !p[1]) return { last: await lastTags(env) }; // ผลรอบล่าสุดของ Tag โพสต์ตัวละคร มีแค่จำนวน
  if (!user) bad('login', 401);
  if (p[0] === 'calendar' && !user.dm) bad('forbidden', 403);
  if (p[0] === 'atlas' && !user.dm) bad('forbidden', 403);
  if (req.method === 'GET' && p[0] === 'atlas' && p[1] === 'dm') { const key = u.searchParams.get('key') || '', x = await AT.dmInfo(env, user, key); let book; try { book = await CX.linked(env, key); } catch { book = { posts: [], adds: [], bookError: true }; } return { ...x, ...book }; } // โน้ตของ DM บนแผนที่มาจากสมุดบันทึก DM
  if (p[0] === 'codex' && !user.dm) bad('forbidden', 403); // สมุดบันทึก DM: ผู้เล่นอ่านไม่ได้ทุกส่วน รวมรูป
  if (req.method === 'GET' && p[0] === 'codex') return !p[1] ? CX.board(env, user) : p[1] === 'setting' ? CX.setting(env) : p[1] === 'who' ? CX.who(env) : p[1] === 'image' ? CX.picture(env, p[2] || '', u.searchParams.has('small')) : p[1] === 'world' ? (p[3] === 'source' ? CX.worldSource(env, p[2] || '') : CX.worldPicture(env, p[2] || '', u.searchParams.has('small'))) : bad('not_found', 404);
  if (req.method === 'GET' && p[0] === 'chars' && !p[1]) { const rows = await registry(env); return { list: rows.filter(r => r.thread).map(r => pub(r, user, rows)) }; }
  if (req.method === 'GET' && p[0] === 'chars' && /^\d{15,22}$/.test(p[1]) && !p[2]) return character(env, user, p[1], u.searchParams.has('fresh'));
  if (req.method === 'GET' && p[0] === 'setup') return user.dm ? setup(env) : bad('forbidden', 403);
  if (req.method === 'GET' && p[0] === 'party' && !p[1]) return party(env, user, u.searchParams.get('ids') || '');
  const file = /^[\w-]{20,80}$/.test(p[1] || ''), one = p[2] === 'rebuild' && !p[3] && ((p[0] === 'chars' && /^\d{15,22}$/.test(p[1])) || (p[0] === 'sheets' && file));
  const up = p[2] === 'upgrade' && !p[3] && ((p[0] === 'chars' && /^\d{15,22}$/.test(p[1])) || (p[0] === 'sheets' && file));
  const log = p[2] === 'history' && !p[3] && ((p[0] === 'chars' && /^\d{15,22}$/.test(p[1])) || (p[0] === 'sheets' && file)); if (req.method === 'GET' && log) return historyOf(env, user, p[0], p[1]);
  if (req.method === 'GET' && up) return upgrade(env, user, p[0], p[1]);
  if (req.method === 'GET' && p[0] === 'rebuilds') return rebuildQueue(env, user);
  if (req.method === 'GET' && one) return rebuildInfo(env, user, p[0], p[1]);
  if (req.method === 'GET' && p[0] === 'sheets' && file && !p[2]) return testSheet(env, user, p[1]);
  if (req.method === 'POST') {
    const t = await req.text(); let b = {}; if (t.length > 1e6) bad('too_big', 413);
    try { b = JSON.parse(t) || {}; } catch { bad('bad_json'); }
    if (p[0] === 'atlas') return p[1] === 'save' ? AT.savePlace(env, user, b) : p[1] === 'drop' ? AT.dropPlace(env, user, b) : bad('not_found', 404);
    if (p[0] === 'calendar' && !p[1]) return CAL.change(env, user, b);
    if (p[0] === 'codex') return p[1] === 'post' ? CX.savePost(env, user, b) : p[1] === 'add' ? CX.saveAdd(env, user, b) : p[1] === 'drop' ? CX.drop(env, user, b) : p[1] === 'image' ? CX.upload(env, user, b) : p[1] === 'world' ? CX.saveWorld(env, b) : p[1] === 'who' ? CX.whoRead(env, b) : bad('not_found', 404);
    if (log) return undoLast(env, user, p[0], p[1], b);
    if (up) return upgrade(env, user, p[0], p[1], b);
    if (one) return HI.locked(env, 'rebuild:' + p[1], () => rebuildAct(env, user, p[0], p[1], b));
    if (p[0] === 'test-write') return testWrite(env, user, b.link);
    if (p[0] === 'chars' && /^\d{15,22}$/.test(p[1]) && p[2] === 'save') return saveChar(env, user, p[1], b);
    if (p[0] === 'sheets' && file && p[2] === 'save') { await testFile(env, user, p[1]); return b.kind === 'fill' ? fill(env, p[1], b) : save(env, p[1], b, '', user); }
    if (p[0] === 'new') return HI.locked(env, sheetId(b.link) || 'new', () => newSheet(env, user, b));
    if (p[0] === 'cards') return user.dm ? linkCards(env, { thread: b.thread, dry: b.dry !== false, part: Number.isInteger(b.part) && b.part > 0 ? b.part : 0 }) : bad('forbidden', 403);
    if (p[0] === 'chars' && /^\d{15,22}$/.test(p[1]) && p[2] === 'card' && !p[3]) return updateCard(env, user, p[1], b);
    if (p[0] === 'rebuilds' && !p[1]) return b.look ? manualRebuild(env, user, b) : HI.locked(env, 'rebuild:' + b.thread, () => manualRebuild(env, user, b));
    if (p[0] === 'posts' && !p[1]) { if (!user.dm) bad('forbidden', 403); return b.look ? newPost(env, b) : HI.locked(env, 'post:' + (sheetId(b.link) || ''), () => newPost(env, b)); } // กดซ้ำ = คนหลังรอแล้วเจอว่ามีโพสต์แล้ว
    if (p[0] === 'post') return repost(env, b.token);
  }
  return bad('not_found', 404);
}

/** สิทธิ์ DM ฝังอยู่ใน token จึงให้อยู่ได้ไม่เกิน 1 วัน คนที่ถูกถอด role จะได้ไม่ใช้ต่อ (token 7 วันที่ออกไปก่อนหน้านี้ต้องล็อกอินใหม่) */
const session = o => (o?.dm && o.exp - Date.now() > DM_DAYS * 864e5 + 6e4 ? null : o);
async function handle(req, env) {
  const u = new URL(req.url), cors = { 'Access-Control-Allow-Origin': new URL(env.SITE_URL).origin, Vary: 'Origin' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
  if (u.pathname === '/auth/login') return login(env, u);
  if (u.pathname === '/auth/callback') return callback(req, env, u).catch(async e => { console.error('login ' + (e && e.message)); return backWith(env, { err: 'discord' }, (await verify(u.searchParams.get('state'), env.SESSION_SECRET, 'state').catch(() => null))?.to); }); // Discord ไม่ตอบ: พากลับเว็บพร้อมข้อความ ไม่ใช่หน้า error ของ Cloudflare
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  try {
    const a = /^Bearer (.+)$/.exec(req.headers.get('Authorization') || '');
    const o = await route(req, env, u, a ? session(await verify(a[1], env.SESSION_SECRET, 'session')) : null);
    if (!(o instanceof Response)) return json(o);
    const h = new Headers(o.headers); for (const [k, v] of Object.entries({ ...cors, 'Cache-Control': 'no-store' })) h.set(k, v); return new Response(o.body, { status: o.status, headers: h }); // ไฟล์รูปของสมุดบันทึก DM
  } catch (e) {
    if (e instanceof Err) return json({ error: e.code, ...(e.more || {}) }, e.status);
    console.error(e && e.stack); return json({ error: 'server' }, 500);
  }
}
const FOLLOW = '5-59/10 * * * *', TAGS = '8-59/10 * * * *'; // ตรงกับ wrangler.toml
/** Tag แยกรอบของตัวเอง เพราะ Cloudflare จำกัดจำนวนคำขอออกนอกต่อรอบ */
const jobs = {
  [FOLLOW]: (e, env) => followAll(env, Math.floor((e.scheduledTime || 0) / 6e5)),
  [TAGS]: (e, env) => followTags(env).catch(x => console.error('tags ' + (x.more?.why || x.code || x.message))),
};
const links = (e, env) => (env.CARD_LINKS === 'on' ? linkCards(env, { part: Math.floor((e.scheduledTime || 0) / 6e5) }).catch(x => console.error('links ' + (x.code || x.message))) : null);
export default { fetch: handle, scheduled: (e, env, ctx) => ctx.waitUntil(Promise.resolve((jobs[e.cron] || links)(e, env))), _sign: sign, _forget: forget };
