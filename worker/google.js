// บัญชีบอทของ Google (service account) อ่านและเขียนเฉพาะ Sheet ที่เจ้าของแชร์ให้ / secret: GOOGLE_KEY = ข้อความทั้งไฟล์ .json
import { Err, bad } from './err.js';
import { ask } from './net.js';
import { hash } from './fhash.js';
import { VERSION, LATEST } from './formulas.js';
import { RANGES, COLOR_RANGES, FEATS, SIGN, greyCells, notesOf, givenNotes, colNum } from '../js/sheet21.js';

/** ป้ายในไฟล์ที่จดว่ากำลังอัปเดตจาก Sheet เก่าหรืออัปเดตแล้ว (worker/upgrade.js) */
export const UPKEY = 'halcyonUpgrade';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.metadata.readonly';
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = s => new TextEncoder().encode(s);

export function keyOf(env) {
  let k; try { k = JSON.parse(env.GOOGLE_KEY); } catch { bad('google_key', 503); }
  return k && k.client_email && k.private_key ? k : bad('google_key', 503);
}
let cache = null;
async function token(env) {
  const k = keyOf(env), now = Math.floor(Date.now() / 1000);
  if (cache && cache.id === k.private_key_id && cache.exp > now + 120) return cache.token;
  let sig; const head = b64(enc(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))) + '.' + b64(enc(JSON.stringify({ iss: k.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now - 10, exp: now + 3500 })));
  try {
    const der = Uint8Array.from(atob(k.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    sig = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc(head)));
  } catch { bad('google_key', 503); }
  const r = await ask('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + sig }) }, { read: true });
  if (!r.ok) { console.error('google token ' + r.status); if (r.status === 429 || r.status >= 500) bad('google', 502); bad('google_key', 503); } // Google สะดุด ไม่ใช่กุญแจเสีย
  const j = await r.json(); cache = { id: k.private_key_id, token: j.access_token, exp: now + (j.expires_in || 3600) };
  return cache.token;
}
export async function g(env, url, init = {}, again = [2000, 5000, 10000]) {
  const read = !init.method || init.method === 'GET', r = await ask(url, { ...init, headers: { Authorization: 'Bearer ' + await token(env), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } }, { read, again: [] });
  if (r.ok) return r.json();
  // โควตาเต็ม = Google ยังไม่ได้ทำคำขอนี้ รอแล้วส่งใหม่ได้ ไม่เขียนซ้ำ
  // Google สะดุดชั่วคราว (5xx): อ่านซ้ำได้ ส่วนการเขียนไม่ส่งซ้ำ เพราะอาจเขียนไปแล้ว
  if ((r.status === 429 || (read && r.status >= 500)) && again.length) { await new Promise(f => setTimeout(f, again[0])); return g(env, url, init, again.slice(1)); }
  const t = await r.text(); console.error('google ' + r.status + ' ' + t.slice(0, 300));
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(t)) bad('google_api', 503);
  if (r.status === 429) bad('google_busy', 503);
  if (r.status === 404) bad('sheet_gone', 404);
  if (r.status === 403) bad('sheet_private', 403);
  if (r.status === 400) bad('not_21', 409); // ไม่มีแท็บที่ขอ
  return bad('google', 502);
}
export const S = id => `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
export const q = a => a.map(r => 'ranges=' + encodeURIComponent(r)).join('&');

export async function readTabs(env, id) {
  const j = await g(env, `${S(id)}/values:batchGet?${q(RANGES)}&valueRenderOption=UNFORMATTED_VALUE`);
  return Object.fromEntries(RANGES.map((r, i) => [r.split('!')[0], j.valueRanges[i].values || []]));
}
/** ช่องพื้นเทา = Spell ที่เตรียมไว้ตลอด และ Note ของรายการ Feature */
export async function readGrey(env, id) {
  const j = await g(env, `${S(id)}?${q([...COLOR_RANGES, FEATS.range])}&fields=${encodeURIComponent('developerMetadata(metadataKey,metadataValue),sheets(properties.title,data(startRow,startColumn,rowData.values(note,userEnteredFormat.backgroundColor)))')}`);
  const all = notesOf(j.sheets), notes = givenNotes(j.sheets), up = (j.developerMetadata || []).find(m => m.metadataKey === UPKEY)?.metadataValue || ''; for (const [k, v] of Object.entries(all)) { const [, c, r] = /^([A-Z]+)(\d+)$/.exec(k); if (FEATS.cols.includes(c) && r >= FEATS.rows[0] && r <= FEATS.rows[1]) notes[k] = v; }
  return { grey: greyCells(j.sheets), notes, up: /"state":"busy"/.test(up) ? 'busy' : up ? 'done' : '' };
}
/** บัญชีบอทเป็น Editor ของไฟล์นี้หรือยัง (ดูอย่างเดียว ไม่เขียนอะไร) */
export async function fileInfo(env, id) {
  const j = await g(env, `https://www.googleapis.com/drive/v3/files/${id}?fields=name,capabilities(canEdit)&supportsAllDrives=true`);
  return { name: j.name || '', editor: !!(j.capabilities && j.capabilities.canEdit) };
}
const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
/**
 * เขียนเฉพาะช่องที่เปลี่ยน: changes = [{ cell: 'Inventory!D12', from, to, note?, fill? }]
 * ช่องที่มีสูตรไม่แตะ / ค่าปัจจุบันไม่ตรงกับ from = มีคนแก้ไปก่อน ไม่เขียนเลยสักช่อง (from เป็น null = ไม่เทียบค่าเดิม)
 * head: true = หัวหมวดของรายการ Feature (ตัวหนา สีเทาเข้ม), false = บรรทัดปกติ
 * note: ข้อความใน Note ของช่อง ('' = ลบ) / fill: 'grey' = พื้นเทาของ Spell ที่เตรียมไว้ตลอด, 'none' = เอาสีออก
 */
const SUM = /^=[\d\s.,()+*/-]+$/;
const CELL = /^(v2\.1|Additional|Inventory)!([A-Z]{1,2})(\d{1,3})$/;
export function checkChanges(changes) {
  const ok = c => c && CELL.test(c.cell) && ['string', 'number'].includes(typeof c.to) && (c.from === null || ['string', 'number', 'boolean'].includes(typeof c.from))
    && (typeof c.to === 'number' ? Number.isFinite(c.to) : c.to.length <= 20000) && (c.note === undefined || (typeof c.note === 'string' && c.note.length <= 20000)) && [undefined, 'grey', 'none'].includes(c.fill) && [undefined, true, false].includes(c.head);
  if (!Array.isArray(changes) || changes.length > 600 || !changes.every(ok) || new Set(changes.map(c => c.cell)).size !== changes.length) bad('bad_cells');
}
// เลขแท็บของไฟล์ไม่เปลี่ยน จำไว้ได้ เขียนไม่ผ่านเมื่อไรค่อยถามใหม่
const IDS = new Map();
async function tabIds(env, id) {
  if (!IDS.has(id)) { const j = await g(env, `${S(id)}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`); if (IDS.size > 500) IDS.clear(); IDS.set(id, Object.fromEntries(j.sheets.map(s => [s.properties.title, s.properties.sheetId]))); }
  return IDS.get(id);
}
/** Google ตอบผิดปกติตอนเขียน แต่อาจเขียนไปแล้ว: อ่านกลับ ถ้าทุกช่องเป็นค่าใหม่แล้ว = สำเร็จ (คำขอเดียวเขียนครบทุกช่องหรือไม่เขียนเลย) */
async function landed(env, id, changes) {
  const list = changes.filter(c => c.from === null || !same(c.from, c.to)); if (!list.some(c => c.from !== null)) return false; // ไม่มีช่องที่พิสูจน์ได้ว่าเปลี่ยน
  try { for (let i = 0; i < list.length; i += 250) { const part = list.slice(i, i + 250), j = await g(env, `${S(id)}/values:batchGet?${q(part.map(c => c.cell))}&valueRenderOption=FORMULA`); if (!part.every((c, n) => j.valueRanges?.[n] && same(j.valueRanges[n].values?.[0]?.[0], c.to))) return false; } return true; } catch { return false; }
}
/** own: ใส่ตัวละครใหม่จาก Character Builder = ข้ามช่องที่เป็นสูตร และจดว่าใครให้กรอก ช่องไหน ค่าเดิมคืออะไร เพื่อกรอกใหม่ได้ */
export async function writeCells(env, id, changes, own) {
  checkChanges(changes); if (!changes.length) return { n: 0 };
  // อ่านทีละ 250 ช่อง ลิงก์จะได้ไม่ยาวเกิน (Google ให้บัญชีบอทอ่านได้ 60 ครั้งต่อนาที รวมทุกคน จึงอ่านให้น้อยครั้ง) / values:batchGet คืนผลตามลำดับที่ขอ
  const got = new Map();
  for (let i = 0; i < changes.length; i += 250) {
    const part = changes.slice(i, i + 250), j = await g(env, `${S(id)}/values:batchGet?${q(part.map(c => c.cell))}&valueRenderOption=FORMULA`);
    part.forEach((c, n) => { if (j.valueRanges?.[n]) got.set(c.cell, j.valueRanges[n].values?.[0]?.[0] ?? ''); });
  }
  if (own) changes = changes.filter(c => { const v = got.get(c.cell); return !(typeof v === 'string' && v.startsWith('=') && !SUM.test(v)); });
  const clash = [];
  for (const c of changes) {
    if (!got.has(c.cell)) bad('google', 502);
    const v = got.get(c.cell);
    if (typeof v === 'string' && SUM.test(v)) continue; // พิมพ์บวกลบเลขไว้ เช่น =465-50 เขียนทับได้
    if (typeof v === 'string' && v.startsWith('=')) throw new Err(409, 'formula', { cells: [c.cell] });
    if (c.from !== null && !same(v, c.from)) clash.push({ cell: c.cell, from: c.from, now: v });
  }
  if (clash.length) throw new Err(409, 'changed', { cells: clash });
  const gid = await tabIds(env, id);
  // คำขอเดียว สำเร็จหรือล้มเหลวพร้อมกันทุกช่อง / stringValue ที่ขึ้นต้นด้วย = ไม่กลายเป็นสูตร
  const requests = changes.map(c => {
    const [, tab, col, row] = CELL.exec(c.cell), cell = { userEnteredValue: typeof c.to === 'number' ? { numberValue: c.to } : c.to === '' ? {} : { stringValue: c.to } }, fields = ['userEnteredValue'];
    if (gid[tab] === undefined) bad('not_21', 409);
    if (c.note !== undefined) { cell.note = c.note; fields.push('note'); }
    if (c.fill) { fields.push('userEnteredFormat.backgroundColor', 'userEnteredFormat.backgroundColorStyle'); if (c.fill === 'grey') { const grey = { red: 217 / 255, green: 217 / 255, blue: 217 / 255 }; cell.userEnteredFormat = { backgroundColor: grey, backgroundColorStyle: { rgbColor: grey } }; } }
    if (c.head !== undefined) { fields.push('userEnteredFormat.textFormat.bold', 'userEnteredFormat.textFormat.foregroundColor', 'userEnteredFormat.textFormat.foregroundColorStyle'); if (c.head) { const ink = { red: 67 / 255, green: 67 / 255, blue: 67 / 255 }; cell.userEnteredFormat = { ...cell.userEnteredFormat, textFormat: { bold: true, foregroundColor: ink, foregroundColorStyle: { rgbColor: ink } } }; } }
    return { updateCells: { rows: [{ values: [cell] }], fields: fields.join(','), start: { sheetId: gid[tab], rowIndex: +row - 1, columnIndex: colNum(col) - 1 } } };
  });
  if (own) {
    requests.push({ updateSpreadsheetProperties: { properties: { title: own.title }, fields: 'title' } });
    const was = own.tag?.cells || {}, cells = Object.fromEntries(changes.filter(c => !c.undo).map(c => [c.cell, was[c.cell] ?? got.get(c.cell)])), metadataValue = JSON.stringify({ uid: own.uid, cells });
    requests.push(own.tag ? { updateDeveloperMetadata: { dataFilters: [{ developerMetadataLookup: { metadataId: own.tag.id } }], developerMetadata: { metadataValue }, fields: 'metadataValue' } } : { createDeveloperMetadata: { developerMetadata: { metadataKey: MAKER, metadataValue, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } });
  }
  try { await g(env, `${S(id)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) }); } catch (e) { IDS.delete(id); if (e.code !== 'google' || !await landed(env, id, changes)) throw e; }
  return { n: changes.length };
}
const LOOK = 'note,userEnteredValue,userEnteredFormat(backgroundColor,backgroundColorStyle,textFormat(bold,foregroundColor,foregroundColorStyle))', letter = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
/** ค่า Note และสีของช่องตอนนี้ ไว้ย้อนกลับ อ่านแท็บละกรอบเดียวที่คลุมทุกช่อง จึงเป็น 1 คำขอเสมอ → Map ช่อง: { v, note, fmt } */
export async function snapshot(env, id, cells) {
  const box = {}; for (const c of cells) { const [, tab, col, row] = CELL.exec(c) || bad('bad_cells'), k = colNum(col), b = (box[tab] ||= [k, +row, k, +row]); box[tab] = [Math.min(b[0], k), Math.min(b[1], +row), Math.max(b[2], k), Math.max(b[3], +row)]; }
  const j = await g(env, `${S(id)}?${q(Object.entries(box).map(([t, b]) => `${t}!${letter(b[0])}${b[1]}:${letter(b[2])}${b[3]}`))}&fields=${encodeURIComponent(`sheets(properties.title,data(startRow,startColumn,rowData.values(${LOOK})))`)}`), want = new Set(cells), out = new Map(cells.map(c => [c, {}]));
  for (const s of j.sheets || []) for (const d of s.data || []) (d.rowData || []).forEach((r, y) => (r.values || []).forEach((v, x) => { const c = `${s.properties.title}!${letter((d.startColumn || 0) + x + 1)}${(d.startRow || 0) + y + 1}`; if (want.has(c)) out.set(c, { v: v.userEnteredValue, note: v.note, fmt: v.userEnteredFormat }); }));
  return out;
}
/** สิ่งที่ต้องจำเพื่อย้อนกลับ: ค่าก่อนเขียน กับค่าที่เขียนไป (ไว้ตรวจว่ายังไม่มีใครแก้ต่อ) */
export const undoCells = (snap, changes) => changes.map(c => ({ cell: c.cell, to: c.to, ...(c.note !== undefined ? { note: c.note } : {}), ...(c.fill ? { fill: 1 } : {}), ...(c.head !== undefined ? { head: 1 } : {}), was: snap.get(c.cell) }));
/** คืนค่าก่อนเขียนทุกช่องในคำขอเดียว มีช่องไหนถูกแก้ต่อแล้ว = ไม่แตะเลยสักช่อง */
export async function restore(env, id, list) {
  const now = await snapshot(env, id, list.map(c => c.cell)), val = v => (v ? v.formulaValue ?? v.stringValue ?? v.numberValue ?? v.boolValue ?? '' : ''), flat = t => String(t ?? '').replace(/\r/g, '').trim();
  const moved = list.filter(c => { const n = now.get(c.cell); return !same(val(n.v), c.to) || (c.note !== undefined && flat(n.note) !== flat(c.note)); }); if (moved.length) throw new Err(409, 'undo_changed', { cells: moved.map(c => ({ cell: c.cell })) });
  const gid = await tabIds(env, id), requests = list.map(c => {
    const [, tab, col, row] = CELL.exec(c.cell), w = c.was || {}, f = w.fmt || {}, cell = { userEnteredValue: w.v || {} }, fields = ['userEnteredValue'], fmt = {}; if (gid[tab] === undefined) bad('not_21', 409);
    if (c.note !== undefined) { cell.note = w.note || ''; fields.push('note'); }
    if (c.fill) { fields.push('userEnteredFormat.backgroundColor', 'userEnteredFormat.backgroundColorStyle'); if (f.backgroundColor) fmt.backgroundColor = f.backgroundColor; if (f.backgroundColorStyle) fmt.backgroundColorStyle = f.backgroundColorStyle; }
    if (c.head) { fields.push('userEnteredFormat.textFormat.bold', 'userEnteredFormat.textFormat.foregroundColor', 'userEnteredFormat.textFormat.foregroundColorStyle'); if (f.textFormat) fmt.textFormat = f.textFormat; }
    if (Object.keys(fmt).length) cell.userEnteredFormat = fmt;
    return { updateCells: { rows: [{ values: [cell] }], fields: fields.join(','), start: { sheetId: gid[tab], rowIndex: +row - 1, columnIndex: colNum(col) - 1 } } };
  });
  try { await g(env, `${S(id)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) }); } catch (e) { IDS.delete(id); if (e.code !== 'google' || !await landed(env, id, list.map(c => ({ cell: c.cell, from: c.to, to: val(c.was?.v) })))) throw e; }
}
/** ชื่อแท็บของไฟล์เปลี่ยน (อัปเดต Sheet เก่า) ต้องถามเลขแท็บใหม่ */
export const forgetTabs = id => IDS.delete(id);
const MAKER = 'halcyonMaker';
/** ใครเป็นคนให้ Tally กรอก Sheet นี้จาก Character Builder → { id, uid, cells: { ช่อง: ค่าก่อนกรอก } } หรือ null */
export async function maker(env, id) {
  const j = await g(env, `${S(id)}?fields=${encodeURIComponent('developerMetadata(metadataId,metadataKey,metadataValue)')}`), m = (j.developerMetadata || []).find(x => x.metadataKey === MAKER); if (!m) return null;
  try { return { id: m.metadataId, ...JSON.parse(m.metadataValue) }; } catch { return null; }
}
/** เปิดให้ทุกคนที่มีลิงก์ดูได้หรือยัง (Avrae กับ DM ต้องเปิดได้) null = ดูไม่ได้ */
export async function isOpen(env, id) { try { const j = await g(env, `https://www.googleapis.com/drive/v3/files/${id}?fields=permissions(type)&supportsAllDrives=true`); return Array.isArray(j.permissions) ? j.permissions.some(p => p.type === 'anyone') : null; } catch { return null; } }
export const META = 'halcyonFormulas', MAIN = ['v2.1', 'Additional', 'Inventory'], TOGETHER = { 'v2.1!AX26': 'ability check', 'v2.1!AY26': 'ability check' };
/**
 * อัปเดตสูตรให้เท่าต้นฉบับล่าสุด (worker/formulas.js) ไฟล์จดเลขรุ่นไว้ในตัวเอง ตรงกันแล้ว = จบใน 1 คำขอ ไม่อ่านและไม่เขียนสูตร
 * เปลี่ยนเฉพาะช่องที่ยังเป็นสูตรรุ่นเก่าที่รู้จัก ช่องที่เจ้าของแก้เองไม่แตะ / แท็บข้อมูลเปลี่ยนทีละแถวพร้อมกัน กันได้ข้อมูลปนสองรุ่น
 * โควตา Google เต็ม = ไม่รอ ข้ามไปก่อน บันทึกครั้งหน้าค่อยทำ
 * คืน { n: จำนวนช่องที่อัปเดต, left: ช่องที่เจ้าของแก้เอง } / null = ทำไม่สำเร็จ ไม่กระทบการบันทึก
 */
export async function syncFormulas(env, id) {
  try {
    const j = await g(env, `${S(id)}?fields=${encodeURIComponent('developerMetadata(metadataId,metadataKey,metadataValue),sheets.properties(sheetId,title)')}`, {}, []);
    const gid = Object.fromEntries(j.sheets.map(s => [s.properties.title, s.properties.sheetId])), tag = (j.developerMetadata || []).find(m => m.metadataKey === META);
    if (IDS.size > 500) IDS.clear(); IDS.set(id, gid);
    if (tag?.metadataValue === VERSION) return { n: 0, left: [] };
    if (gid['v2.1'] === undefined || !String((await g(env, `${S(id)}/values/${encodeURIComponent('v2.1!' + SIGN.cell)}`, {}, [])).values?.[0]?.[0] ?? '').startsWith(SIGN.starts)) return null; // ไม่ใช่ 2.1
    const runs = [], all = []; // ช่องที่ติดกันในคอลัมน์เดียวอ่านเป็นช่วงเดียว
    for (const [tab, cells] of Object.entries(LATEST)) if (gid[tab] !== undefined) for (const [a, [to, old]] of Object.entries(cells)) {
      const [, col, r] = /^([A-Z]+)(\d+)$/.exec(a), last = runs[runs.length - 1], c = { cell: `${tab}!${a}`, tab, col, row: +r, to, old: old.split(' ') };
      if (last && last.tab === tab && last.col === col && last.b === +r - 1) { last.b = +r; last.list.push(c); } else runs.push({ tab, col, a: +r, b: +r, list: [c] }); all.push(c);
    }
    for (let i = 0; i < runs.length; i += 200) {
      const part = runs.slice(i, i + 200), k = await g(env, `${S(id)}/values:batchGet?${q(part.map(x => `'${x.tab}'!${x.col}${x.a}:${x.col}${x.b}`))}&valueRenderOption=FORMULA`, {}, []);
      part.forEach((x, n) => { if (!k.valueRanges?.[n]) bad('google', 502); x.list.forEach((c, m) => { c.now = hash(k.valueRanges[n].values?.[m]?.[0]); }); });
    }
    const group = c => (MAIN.includes(c.tab) ? TOGETHER[c.cell] || c.cell : c.tab + c.row), latest = c => c.now === hash(c.to), own = new Set(all.filter(c => !latest(c) && !c.old.includes(c.now)).map(group));
    const todo = all.filter(c => !latest(c) && !own.has(group(c)));
    const requests = todo.map(c => ({ updateCells: { rows: [{ values: [{ userEnteredValue: typeof c.to === 'number' ? { numberValue: c.to } : c.to === '' ? {} : c.to.startsWith('=') ? { formulaValue: c.to } : { stringValue: c.to } }] }], fields: 'userEnteredValue', start: { sheetId: gid[c.tab], rowIndex: c.row - 1, columnIndex: colNum(c.col) - 1 } } }));
    requests.push(tag ? { updateDeveloperMetadata: { dataFilters: [{ developerMetadataLookup: { metadataId: tag.metadataId } }], developerMetadata: { metadataValue: VERSION }, fields: 'metadataValue' } } : { createDeveloperMetadata: { developerMetadata: { metadataKey: META, metadataValue: VERSION, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } });
    await g(env, `${S(id)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) }, []);
    return { n: todo.length, left: all.filter(c => own.has(group(c)) && MAIN.includes(c.tab)).map(c => c.cell) };
  } catch (e) { console.error('formulas ' + (e.code || e.message)); return null; }
}
export async function readCell(env, id, cell) { const j = await g(env, `${S(id)}/values/${encodeURIComponent(cell)}?valueRenderOption=FORMULA`); return j.values?.[0]?.[0] ?? ''; }
