/**
 * อัปเดต Sheet เก่าเป็น GSheet 2.1 ในไฟล์เดิม ลิงก์จึงไม่เปลี่ยน
 * แท็บเก่าทุกแท็บเปลี่ยนชื่อเป็น "เก่า ..." แล้วซ่อนไว้ คัดลอกแท็บจากต้นฉบับมาแทน แล้วใส่ข้อมูลที่หน้าเว็บอ่านจากแท็บเก่า
 * ทำทีละขั้น (step) หน้าเว็บเป็นคนเรียกต่อกัน หลุดกลางทางเปิดหน้าเดิมแล้วทำต่อได้ และย้อนกลับได้ตลอดที่แท็บเก่ายังอยู่
 */
import { bad } from './err.js';
import { g, S, q, fileInfo, writeCells, syncFormulas, forgetTabs, checkChanges, UPKEY } from './google.js';
import { SIGN, colNum } from '../js/sheet21.js';
import { kindOf, oldRanges, oldNotes, ATK, GEAR } from '../js/oldkinds.js';

export const TABS = ['Attack Info', 'Gear Info', 'Race Info', 'Class Info', '?', 'Inventory', 'Additional', 'v2.1']; // ลำดับที่คัดลอก
const ORDER = ['v2.1', 'Additional', 'Inventory', '?', 'Attack Info', 'Gear Info', 'Race Info', 'Class Info'], OLD = 'เก่า ', NAME = 'old_', KEY = UPKEY;
/** เลขของชื่อช่วงในต้นฉบับรุ่นก่อน ที่ต้นฉบับปัจจุบันสร้างใหม่ไปแล้ว */
const LOST = ['185190312'];
/** สูตรที่ต้องลงใหม่ แบ่งเป็นก้อนละไม่เกินไม่กี่ร้อยสูตร */
const PARTS = [['v2.1', 1, 31], ['v2.1', 32, 44], ['v2.1', 45, 200], ['Additional', 1, 14], ['Additional', 15, 81], ['Inventory', 1, 78], ['Attack Info', 1, 201], ['Class Info', 1, 332], ['Gear Info', 1, 201]];
export const STEPS = 1 + TABS.length + 1 + PARTS.length;

const batch = (env, id, requests) => (requests.length ? g(env, `${S(id)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) }) : null);
const letter = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
async function meta(env, id, more = '') {
  const j = await g(env, `${S(id)}?fields=${encodeURIComponent(`properties.title,sheets(properties(sheetId,title,index,hidden,gridProperties(rowCount,columnCount)),protectedRanges(protectedRangeId${more})),namedRanges,developerMetadata(metadataId,metadataKey,metadataValue)`)}`), tag = (j.developerMetadata || []).find(m => m.metadataKey === KEY);
  let job = null; if (tag) try { job = { id: tag.metadataId, ...JSON.parse(tag.metadataValue) }; } catch { /* ใช้ไม่ได้ = ไม่มี */ }
  return { title: j.properties.title, tabs: j.sheets.map(s => ({ ...s.properties, locks: s.protectedRanges || [] })), names: j.namedRanges || [], job };
}
/** old = ยังเป็นรุ่นเก่า, busy = ทำค้างอยู่, new = เป็น 2.1 ของแคมเปญแล้ว (undo = ย้อนได้) */
async function state(env, id, m) {
  if (m.job?.state === 'busy') return 'busy'; if (m.job?.state === 'done') return 'new'; const titles = m.tabs.map(t => t.title); if (!kindOf(titles)) return 'unknown'; if (titles.includes('v1.4')) return 'old';
  const v = (await g(env, `${S(id)}/values/${encodeURIComponent('v2.1!' + SIGN.cell)}`)).values?.[0]?.[0] ?? ''; return String(v).startsWith(SIGN.starts) ? 'new' : 'old';
}
let NAMES = null;
/** ชื่ออาวุธและของที่สวมที่ต้นฉบับมี */
async function names(env, template) {
  if (NAMES && NAMES.until > Date.now()) return NAMES.v; const j = await g(env, `${S(template)}/values:batchGet?${q(["'Attack Info'!B7:AN201", "'Gear Info'!B7:B201"])}&valueRenderOption=FORMULA`), rows = j.valueRanges.map(r => (r.values || []).filter(x => String(x[0] ?? '').trim()));
  NAMES = { v: { attack: rows[0].map(r => ATK.map(c => r[colNum(c) - 2] ?? '')), gear: rows[1].map(x => String(x[0]).trim()) }, until: Date.now() + 36e5 }; return NAMES.v;
}

export async function look(env, id, template) {
  const m = await meta(env, id), st = await state(env, id, m), oldTabs = m.tabs.map(t => t.title).filter(t => t.startsWith(OLD)), out = { state: st, title: m.title, undo: !!m.job?.old && oldTabs.length > 0, steps: STEPS, editor: (await fileInfo(env, id)).editor };
  if (st !== 'old' && st !== 'busy') return out;
  const pre = st === 'busy' && m.job.renamed ? OLD : '', titles = m.tabs.map(t => t.title).filter(t => t.startsWith(pre)).map(t => t.slice(pre.length)), kind = st === 'busy' ? m.job.kind : kindOf(titles), ref = r => { const i = r.indexOf('!'); return `'${pre}${r.slice(0, i)}'!${r.slice(i + 1)}`; };
  const R = oldRanges(kind).filter(r => titles.includes(r.split('!')[0])), NR = oldNotes(kind), v = await g(env, `${S(id)}/values:batchGet?${q(R.map(ref))}&valueRenderOption=UNFORMATTED_VALUE`), n = await g(env, `${S(id)}?${q(NR.map(ref))}&fields=${encodeURIComponent('sheets(properties.title,data(startRow,startColumn,rowData.values.note))')}`), notes = {};
  for (const s of n.sheets || []) for (const d of s.data || []) (d.rowData || []).forEach((row, i) => (row.values || []).forEach((c, k) => { if (c.note) notes[`${s.properties.title.slice(pre.length)}!${letter((d.startColumn || 0) + k + 1)}${(d.startRow || 0) + i + 1}`] = c.note; }));
  return { ...out, kind, notes, raw: Object.fromEntries(R.map((r, i) => [r.split('!')[0], v.valueRanges[i].values || []])), names: await names(env, template) };
}
const saveJob = (job, id) => { const metadataValue = JSON.stringify({ ...job, id: undefined }); return id ? { updateDeveloperMetadata: { dataFilters: [{ developerMetadataLookup: { metadataId: id } }], developerMetadata: { metadataValue }, fields: 'metadataValue' } } : { createDeveloperMetadata: { developerMetadata: { metadataKey: KEY, metadataValue, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } }; };
const rename = (sheetId, title, more = {}) => ({ updateSheetProperties: { properties: { sheetId, title, ...more }, fields: ['title', ...Object.keys(more)].join(',') } });

/** ทำขั้นที่ n (0 = เริ่ม) → { next } ทำซ้ำขั้นเดิมได้ ไม่ทำซ้อน */
export async function step(env, id, n, template) {
  if (!Number.isInteger(n) || n < 0 || n >= STEPS) bad('bad_kind'); const m = await meta(env, id), st = await state(env, id, m); if (st === 'new' || st === 'unknown') bad(st === 'new' ? 'already_21' : 'not_old', 409);
  if (n === 0) {
    if (st === 'busy') return { next: 1 }; if (!(await fileInfo(env, id)).editor) bad('not_editor', 409);
    const kind = kindOf(m.tabs.map(t => t.title)), job = { state: 'busy', renamed: true, kind, at: new Date().toISOString(), old: m.tabs.map(t => [t.sheetId, t.title, t.hidden ? 1 : 0]) };
    await batch(env, id, [...m.tabs.map(t => rename(t.sheetId, (OLD + t.title).slice(0, 99))), ...m.names.filter(x => !x.name.includes('!')).map(x => ({ updateNamedRange: { namedRange: { namedRangeId: x.namedRangeId, name: NAME + x.name }, fields: 'name' } })), saveJob(job, m.job?.id)]);
    forgetTabs(id); return { next: 1 };
  }
  if (st !== 'busy') bad('upgrade_order', 409); const mine = new Set(m.job.old.map(x => x[0])), fresh = m.tabs.filter(t => !mine.has(t.sheetId));
  if (n <= TABS.length) {
    const tab = TABS[n - 1]; if (fresh.some(t => t.title === tab)) return { next: n + 1 };
    for (const t of fresh.filter(t => !TABS.includes(t.title) && TABS.some(x => t.title.endsWith(' ' + x)))) await batch(env, id, [{ deleteSheet: { sheetId: t.sheetId } }]); // เศษจากครั้งก่อนที่หลุดกลางทาง
    const src = (await templateMeta(env, template)).tabs.find(t => t.title === tab), c = await g(env, `${S(template)}/sheets/${src.sheetId}:copyTo`, { method: 'POST', body: JSON.stringify({ destinationSpreadsheetId: id }) });
    await batch(env, id, [rename(c.sheetId, tab)]); forgetTabs(id); return { next: n + 1 };
  }
  const gid = Object.fromEntries(fresh.map(t => [t.title, t.sheetId])); if (TABS.some(t => gid[t] === undefined)) bad('upgrade_order', 409);
  if (n === TABS.length + 1) {
    // การเตือนเมื่อแก้ช่องสูตรไม่ตามมาตอนคัดลอก ใส่ให้ใหม่ / ชื่อช่วง (Named range) ที่ติดมากับแท็บเป็นชื่อเฉพาะแท็บ ทำใหม่ให้เหมือนต้นฉบับ แล้วเรียงแท็บและซ่อนแท็บเก่า
    const t = await templateMeta(env, template), at = Object.fromEntries(t.tabs.map(x => [x.sheetId, x.title])), ours = new Set(Object.values(gid)), move = (r, sheetId) => ({ ...r, sheetId });
    const work = [...m.tabs.filter(x => ours.has(x.sheetId)).flatMap(x => x.locks.map(p => ({ deleteProtectedRange: { protectedRangeId: p.protectedRangeId } }))), ...t.tabs.filter(x => gid[x.title] !== undefined).flatMap(x => x.locks.filter(p => p.warningOnly).map(p => ({ addProtectedRange: { protectedRange: { range: move(p.range, gid[x.title]), description: p.description || '', warningOnly: true, ...(p.unprotectedRanges ? { unprotectedRanges: p.unprotectedRanges.map(r => move(r, gid[x.title])) } : {}) } } }))),
      ...m.names.filter(x => ours.has(x.range.sheetId)).map(x => ({ deleteNamedRange: { namedRangeId: x.namedRangeId } })), ...t.names.filter(x => gid[at[x.range.sheetId]] !== undefined).map(x => ({ addNamedRange: { namedRange: { name: x.name, range: { ...x.range, sheetId: gid[at[x.range.sheetId]] } } } })),
      ...ORDER.map((x, i) => ({ updateSheetProperties: { properties: { sheetId: gid[x], index: i, hidden: false }, fields: 'index,hidden' } })), ...m.job.old.filter(([x]) => m.tabs.some(q => q.sheetId === x)).map(([sheetId]) => ({ updateSheetProperties: { properties: { sheetId, hidden: true }, fields: 'hidden' } }))];
    try { await batch(env, id, work); } catch (e) {
      // แท็บที่เคยลบทิ้งทิ้งชื่อช่วงไว้ (#REF!) Google ไม่บอกในรายชื่อแต่ไม่ให้ใช้ชื่อซ้ำ ลบด้วยเลขเดิมของชื่อนั้นซึ่งติดมาจากต้นฉบับของ Avrae
      if (e.code !== 'not_21') throw e; const seen = new Set(m.names.map(x => x.namedRangeId)), dead = [...new Set([...t.names.map(x => x.namedRangeId), ...LOST])].filter(x => /^\d+$/.test(x) && !seen.has(x)); let k = 0;
      for (const namedRangeId of dead.slice(0, 30)) try { await batch(env, id, [{ deleteNamedRange: { namedRangeId } }]); k++; } catch (x) { if (x.code !== 'not_21') throw x; } if (!k) throw e; await batch(env, id, work);
    }
    return { next: n + 1 };
  }
  // สูตรที่อ้างชื่อช่วงหรือแท็บอื่น ลงใหม่ตามต้นฉบับทุกตัวอักษร (ตอนคัดลอกข้ามไฟล์ Google เปลี่ยนชื่อในสูตร)
  const [tab, a, b] = PARTS[n - TABS.length - 2], T = await templateMeta(env, template), last = letter(T.tabs.find(x => x.title === tab).gridProperties.columnCount), rows = (await g(env, `${S(template)}/values/${encodeURIComponent(`'${tab}'!A${a}:${last}${b}`)}?valueRenderOption=FORMULA`)).values || [], word = new RegExp(`!|\\b(${T.names.map(x => x.name).join('|')})\\b`, 'i'), out = [];
  rows.forEach((r, i) => { for (let k = 0; k < r.length; k++) { if (typeof r[k] !== 'string' || !r[k].startsWith('=') || !word.test(r[k])) continue; const from = k, values = []; while (k < r.length && typeof r[k] === 'string' && r[k].startsWith('=')) values.push({ userEnteredValue: { formulaValue: r[k++] } }); out.push({ updateCells: { rows: [{ values }], fields: 'userEnteredValue', start: { sheetId: gid[tab], rowIndex: a - 1 + i, columnIndex: from } } }); } });
  await batch(env, id, out); return { next: n + 1 < STEPS ? n + 1 : 'fill', n: out.length };
}
let TM = null;
async function templateMeta(env, template) { if (!TM || TM.until < Date.now()) TM = { ...await meta(env, template, ',range,description,warningOnly,unprotectedRanges'), until: Date.now() + 6e5 }; return TM; }

/** ใส่ข้อมูลตัวละคร (own = ค่าที่เจ้าของแก้ไว้ในแถวอาวุธที่ต้นฉบับมีอยู่แล้ว) ส่งมาเป็นชุดละไม่เกิน 500 ช่อง */
export async function fill(env, id, b) {
  const m = await meta(env, id); if (m.job?.state !== 'busy') bad('upgrade_order', 409); const mine = new Set(m.job.old.map(x => x[0])), gid = Object.fromEntries(m.tabs.filter(t => !mine.has(t.sheetId)).map(t => [t.title, t.sheetId])); if (TABS.some(t => gid[t] === undefined)) bad('upgrade_order', 409);
  const rows = [['Attack Info', ATK, b.attack], ['Gear Info', GEAR, b.gear]].filter(x => Array.isArray(x[2]) && x[2].length);
  for (const [, cols, list] of rows) if (list.length > 40 || !list.every(r => Array.isArray(r) && r.length === cols.length && r.every(v => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 1500)))) bad('bad_cells');
  const own = Array.isArray(b.own) ? b.own : []; if (own.length > 40 || !own.every(x => Array.isArray(x) && typeof x[0] === 'string' && ['G', 'V', 'Y', 'AA', 'AD', 'AN'].includes(x[1]) && (typeof x[2] === 'number' ? Number.isFinite(x[2]) : typeof x[2] === 'string' && x[2].length <= 60))) bad('bad_cells');
  if (rows.length) {
    const j = await g(env, `${S(id)}/values:batchGet?${q(rows.map(([t]) => `'${t}'!B7:B201`))}`), req = [];
    rows.forEach(([t, cols, list], i) => { const now = Array.from({ length: 195 }, (_, r) => String(j.valueRanges[i].values?.[r]?.[0] ?? '').trim()), free = now.map((v, r) => (v ? 0 : r + 7)).filter(Boolean), low = new Set(now.map(v => v.toLowerCase())); for (const r of list) { if (low.has(String(r[0]).trim().toLowerCase())) continue; const row = free.shift(); if (!row) break; cols.forEach((c, k) => req.push({ updateCells: { rows: [{ values: [{ userEnteredValue: typeof r[k] === 'number' ? { numberValue: r[k] } : { stringValue: k ? r[k] : r[k].trim() } }] }], fields: 'userEnteredValue', start: { sheetId: gid[t], rowIndex: row - 1, columnIndex: colNum(c) - 1 } } })); } });
    await batch(env, id, req);
  }
  if (own.length) {
    const now = ((await g(env, `${S(id)}/values/${encodeURIComponent("'Attack Info'!B7:B201")}`)).values || []).map(r => String(r[0] ?? '').trim().toLowerCase());
    await batch(env, id, own.map(([name, c, v]) => [now.indexOf(name.trim().toLowerCase()), c, v]).filter(([i]) => i >= 0).map(([i, c, v]) => ({ updateCells: { rows: [{ values: [{ userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: v } }] }], fields: 'userEnteredValue', start: { sheetId: gid['Attack Info'], rowIndex: i + 6, columnIndex: colNum(c) - 1 } } })));
  }
  if (b.changes?.length) { checkChanges(b.changes); await writeCells(env, id, b.changes); } return { ok: true };
}
export async function finish(env, id) {
  const m = await meta(env, id); if (m.job?.state !== 'busy') bad('upgrade_order', 409); const f = await syncFormulas(env, id);
  await batch(env, id, [saveJob({ ...m.job, state: 'done', done: new Date().toISOString() }, m.job.id)]); return { formulas: f };
}
/** ย้อนกลับ: ลบแท็บใหม่ คืนชื่อและการซ่อนของแท็บเก่า */
export async function undo(env, id) {
  const m = await meta(env, id), old = m.job?.old || bad('no_undo', 409), here = old.filter(([x]) => m.tabs.some(t => t.sheetId === x)); if (!here.length || !here.some(([, t]) => t === 'v2.1' || t === 'v1.4')) bad('no_undo', 409);
  const mine = new Set(here.map(x => x[0])), fresh = m.tabs.filter(t => TABS.includes(t.title) && !mine.has(t.sheetId)), gone = new Set(fresh.map(t => t.sheetId));
  await batch(env, id, [...here.map(([sheetId, , h]) => ({ updateSheetProperties: { properties: { sheetId, hidden: false }, fields: 'hidden' } })), ...m.names.filter(x => gone.has(x.range.sheetId)).map(x => ({ deleteNamedRange: { namedRangeId: x.namedRangeId } })), ...fresh.map(t => ({ deleteSheet: { sheetId: t.sheetId } })),
    ...here.map(([sheetId, title, h], i) => rename(sheetId, title, { index: i, ...(h ? { hidden: true } : {}) })), ...m.names.filter(x => !gone.has(x.range.sheetId) && x.name.startsWith(NAME)).map(x => ({ updateNamedRange: { namedRange: { namedRangeId: x.namedRangeId, name: x.name.slice(NAME.length) }, fields: 'name' } })), { deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId: m.job.id } } } }]);
  forgetTabs(id); return { ok: true };
}
