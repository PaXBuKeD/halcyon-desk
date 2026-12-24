// บัญชีบอทของ Google (service account) อ่านและเขียนเฉพาะ Sheet ที่เจ้าของแชร์ให้ / secret: GOOGLE_KEY = ข้อความทั้งไฟล์ .json
import { Err, bad } from './err.js';
import { RANGES } from '../js/sheet21.js';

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
async function g(env, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + await token(env), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (r.ok) return r.json();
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
/** บัญชีบอทเป็น Editor ของไฟล์นี้หรือยัง (ดูอย่างเดียว ไม่เขียนอะไร) */
export async function fileInfo(env, id) {
  const j = await g(env, `https://www.googleapis.com/drive/v3/files/${id}?fields=name,capabilities(canEdit)&supportsAllDrives=true`);
  return { name: j.name || '', editor: !!(j.capabilities && j.capabilities.canEdit) };
}
const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
/**
 * เขียนเฉพาะช่องที่เปลี่ยน: changes = [{ cell: 'Inventory!D12', from, to }]
 * ช่องที่มีสูตรไม่แตะ / ค่าปัจจุบันไม่ตรงกับ from = มีคนแก้ไปก่อน ไม่เขียนเลยสักช่อง
 */
export async function writeCells(env, id, changes) {
  if (!changes.length) return { n: 0 };
  if (changes.length > 600 || new Set(changes.map(c => c.cell)).size !== changes.length || changes.some(c => !/^(v2\.1|Additional|Inventory)![A-Z]{1,2}\d{1,3}$/.test(c.cell) || !['string', 'number'].includes(typeof c.to))) bad('bad_cells');
  // อ่านทีละ 100 ช่อง ลิงก์จะได้ไม่ยาวเกิน / values:batchGet คืนผลตามลำดับที่ขอ
  const got = new Map();
  for (let i = 0; i < changes.length; i += 100) {
    const part = changes.slice(i, i + 100), j = await g(env, `${S(id)}/values:batchGet?${q(part.map(c => c.cell))}&valueRenderOption=FORMULA`);
    part.forEach((c, n) => { if (j.valueRanges?.[n]) got.set(c.cell, j.valueRanges[n].values?.[0]?.[0] ?? ''); });
  }
  const clash = [];
  for (const c of changes) {
    if (!got.has(c.cell)) bad('google', 502);
    const v = got.get(c.cell);
    if (typeof v === 'string' && v.startsWith('=')) throw new Err(409, 'formula', { cells: [c.cell] });
    if (!same(v, c.from)) clash.push({ cell: c.cell, from: c.from, now: v });
  }
  if (clash.length) throw new Err(409, 'changed', { cells: clash });
  // RAW: ข้อความที่ขึ้นต้นด้วย = หรือ + ไม่กลายเป็นสูตร
  const w = await g(env, `${S(id)}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: changes.map(c => ({ range: c.cell, values: [[c.to]] })) }) });
  return { n: w.totalUpdatedCells || 0 };
}
export async function readCell(env, id, cell) { const j = await g(env, `${S(id)}/values/${encodeURIComponent(cell)}?valueRenderOption=FORMULA`); return j.values?.[0]?.[0] ?? ''; }
