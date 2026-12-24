// บัญชีบอทของ Google (service account) อ่านและเขียนเฉพาะ Sheet ที่เจ้าของแชร์ให้ / secret: GOOGLE_KEY = ข้อความทั้งไฟล์ .json
import { Err, bad } from './err.js';
import { RANGES, COLOR_RANGES, FEATS, greyCells, notesOf, colNum } from '../js/sheet21.js';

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
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + sig }) });
  if (!r.ok) { console.error('google token ' + r.status); bad('google_key', 503); }
  const j = await r.json(); cache = { id: k.private_key_id, token: j.access_token, exp: now + (j.expires_in || 3600) };
  return cache.token;
}
async function g(env, url, init = {}, again = [2000, 5000, 10000]) {
  const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + await token(env), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.ok) return r.json();
  // โควตาเต็ม = Google ยังไม่ได้ทำคำขอนี้ รอแล้วส่งใหม่ได้ ไม่เขียนซ้ำ
  if (r.status === 429 && again.length) { await new Promise(f => setTimeout(f, again[0])); return g(env, url, init, again.slice(1)); }
  const t = await r.text(); console.error('google ' + r.status + ' ' + t.slice(0, 300));
  if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(t)) bad('google_api', 503);
  if (r.status === 429) bad('google_busy', 503);
  if (r.status === 404) bad('sheet_gone', 404);
  if (r.status === 403) bad('sheet_private', 403);
  if (r.status === 400) bad('not_21', 409); // ไม่มีแท็บที่ขอ
  return bad('google', 502);
}
const S = id => `https://sheets.googleapis.com/v4/spreadsheets/${id}`;
const q = a => a.map(r => 'ranges=' + encodeURIComponent(r)).join('&');

export async function readTabs(env, id) {
  const j = await g(env, `${S(id)}/values:batchGet?${q(RANGES)}&valueRenderOption=UNFORMATTED_VALUE`);
  return Object.fromEntries(RANGES.map((r, i) => [r.split('!')[0], j.valueRanges[i].values || []]));
}
/** ช่องพื้นเทา = Spell ที่เตรียมไว้ตลอด และ Note ของรายการ Feature */
export async function readGrey(env, id) {
  const j = await g(env, `${S(id)}?${q([...COLOR_RANGES, FEATS.range])}&fields=${encodeURIComponent('sheets(properties.title,data(startRow,startColumn,rowData.values(note,userEnteredFormat.backgroundColor)))')}`);
  const all = notesOf(j.sheets), notes = {}; for (const [k, v] of Object.entries(all)) { const [, c, r] = /^([A-Z]+)(\d+)$/.exec(k); if (FEATS.cols.includes(c) && r >= FEATS.rows[0] && r <= FEATS.rows[1]) notes[k] = v; }
  return { grey: greyCells(j.sheets), notes };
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
    && (typeof c.to === 'number' ? Number.isFinite(c.to) : c.to.length <= 500) && (c.note === undefined || (typeof c.note === 'string' && c.note.length <= 20000)) && [undefined, 'grey', 'none'].includes(c.fill) && [undefined, true, false].includes(c.head);
  if (!Array.isArray(changes) || changes.length > 600 || !changes.every(ok) || new Set(changes.map(c => c.cell)).size !== changes.length) bad('bad_cells');
}
// เลขแท็บของไฟล์ไม่เปลี่ยน จำไว้ได้ เขียนไม่ผ่านเมื่อไรค่อยถามใหม่
const IDS = new Map();
async function tabIds(env, id) {
  if (!IDS.has(id)) { const j = await g(env, `${S(id)}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`); if (IDS.size > 500) IDS.clear(); IDS.set(id, Object.fromEntries(j.sheets.map(s => [s.properties.title, s.properties.sheetId]))); }
  return IDS.get(id);
}
export async function writeCells(env, id, changes) {
  checkChanges(changes); if (!changes.length) return { n: 0 };
  // อ่านทีละ 250 ช่อง ลิงก์จะได้ไม่ยาวเกิน (Google ให้บัญชีบอทอ่านได้ 60 ครั้งต่อนาที รวมทุกคน จึงอ่านให้น้อยครั้ง) / values:batchGet คืนผลตามลำดับที่ขอ
  const got = new Map();
  for (let i = 0; i < changes.length; i += 250) {
    const part = changes.slice(i, i + 250), j = await g(env, `${S(id)}/values:batchGet?${q(part.map(c => c.cell))}&valueRenderOption=FORMULA`);
    part.forEach((c, n) => { if (j.valueRanges?.[n]) got.set(c.cell, j.valueRanges[n].values?.[0]?.[0] ?? ''); });
  }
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
  try { await g(env, `${S(id)}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests }) }); } catch (e) { IDS.delete(id); throw e; }
  return { n: changes.length };
}
export async function readCell(env, id, cell) { const j = await g(env, `${S(id)}/values/${encodeURIComponent(cell)}?valueRenderOption=FORMULA`); return j.values?.[0]?.[0] ?? ''; }
