// ทดสอบปฏิทินวันว่าง DM: node tests/calendar.mjs (จำลอง Google Sheet) / ใส่ --serve = เปิดเป็นเซิร์ฟเวอร์ไว้ลองหน้าเว็บ
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';
import { _forget } from '../worker/calendar.js';
const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await crypto.subtle.exportKey('pkcs8', kp.privateKey)).toString('base64') + '\n-----END PRIVATE KEY-----\n';
const env = { SITE_URL: 'https://paxbuked.github.io/halcyon-desk/', SESSION_SECRET: 'x'.repeat(40), DM_ROLE_ID: 'dm', CALENDAR_SHEET: 'cal', GOOGLE_KEY: JSON.stringify({ client_email: 'bot@p.iam', private_key: pem, private_key_id: 'k' }) };
const W = '2026-12-21', DB = { DMs: [['id', 'name', 'order'], ['d1', 'DM โต้', 1], ['d2', 'DM ไปป์', 2]], Slots: [['week', 'dm_id', 'dm_name', 'date', 'เช้า', 'บ่าย', 'ค่ำ'], [W, 'd1', 'โต้', '2026-12-26', false, false, true], [W, 'd2', 'DM ไปป์', 46379, false, false, true], ['2026-12-28', 'd1', 'โต้', '2026-12-30', true, false, false]] };
let shared = true, reads = 0; const val = c => { const v = c?.userEnteredValue; return v ? v.stringValue ?? v.numberValue ?? v.boolValue : ''; };
globalThis.fetch = async (url, init = {}) => {
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status }); url = decodeURIComponent(String(url));
  if (url.includes('oauth2')) return J({ access_token: 't', expires_in: 3600 });
  if (!shared) return J({}, 403); if (url.includes('/drive/')) return J({ capabilities: { canEdit: true } });
  if (url.includes('values:batchGet')) { reads++; return J({ valueRanges: [{ values: DB.DMs.slice(1) }, { values: DB.Slots.slice(1) }] }); }
  if (url.includes('?fields=')) return J({ sheets: [{ properties: { sheetId: 0, title: 'DMs' } }, { properties: { sheetId: 1, title: 'Slots' } }] });
  assert(url.endsWith('cal:batchUpdate'), url);
  for (const q of JSON.parse(init.body).requests) { const tab = i => [DB.DMs, DB.Slots][i];
    if (q.appendCells) for (const r of q.appendCells.rows) tab(q.appendCells.sheetId).push(r.values.map(val));
    else { const { start, rows } = q.updateCells; rows[0].values.forEach((c, i) => { tab(start.sheetId)[start.rowIndex][start.columnIndex + i] = val(c); }); } }
  return J({});
};
const tok = (dm, uid = 'u') => worker._sign({ use: 'session', uid, name: 'Pax', avatar: '', dm, exp: Date.now() + 1e6 }, env.SESSION_SECRET);
if (process.argv.includes('--serve')) {
  const http = await import('node:http'); console.log(await tok(true)); console.log(await tok(false));
  http.createServer(async (q, s) => { let b = ''; for await (const x of q) b += x; const r = await worker.fetch(new Request('http://w' + q.url, { method: q.method, headers: q.headers, body: b || undefined }), env); s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(await r.text()); }).listen(8799);
} else {
  let n = 0; const t = async (name, f) => { _forget(); await f(); n++; console.log('✓', name); };
  const req = async (path, dm, body, uid) => { const r = await worker.fetch(new Request('https://w.test' + path, { method: body ? 'POST' : 'GET', headers: dm === undefined ? {} : { Authorization: 'Bearer ' + await tok(dm, uid) }, body: body && JSON.stringify(body) }), env); return { s: r.status, ...await r.json() }; };
  const G = '/calendar?week=' + W, set = (id, s, week = W) => req('/calendar', true, { act: 'slots', id, week, s });
  await t('ดูได้โดยไม่ล็อกอิน อ่านวันที่ที่ชีตแปลงเป็นตัวเลขได้ และจำค่าไว้ 30 วินาที', async () => { const r = await req(G); assert.equal(r.s, 200); assert.deepEqual(r.slots, { d1: { '2026-12-26': ['e'] }, d2: { '2026-12-23': ['e'] } }); assert.equal(r.dms.length, 2); const k = reads; await req(G); assert.equal(reads, k); await req(G, true); assert.equal(reads, k + 1); assert.equal((await req('/calendar?week=x')).error, 'bad_week'); });
  await t('แก้ได้เฉพาะ role DM', async () => { const b = { act: 'add', name: 'X', week: W }, was = JSON.stringify(DB); assert.equal((await req('/calendar', undefined, b)).error, 'login'); assert.equal((await req('/calendar', false, b)).error, 'forbidden'); assert.equal((await req('/calendar', false, { ...b, pass: 'x' })).s, 403); assert.equal(JSON.stringify(DB), was); });
  await t('ลงวันว่าง: แก้แถวเดิม ต่อท้ายวันใหม่ เอาออกได้ ไม่แตะ DM อื่นหรือสัปดาห์อื่น', async () => {
    const other = JSON.stringify([DB.Slots[2], DB.Slots[3]]); let r = await set('d1', { '2026-12-26': ['m', 'e'], '2026-12-27': ['a'] }); assert.deepEqual(r.slots.d1, { '2026-12-26': ['m', 'e'], '2026-12-27': ['a'] }); assert.equal(DB.Slots.length, 5);
    r = await set('d1', { '2026-12-27': ['a'] }); assert.deepEqual(r.slots.d1, { '2026-12-27': ['a'] }); r = await set('d1', { '2026-12-26': ['e'], '2026-12-27': ['a'] }); assert.equal(DB.Slots.length, 5); assert.deepEqual(r.slots.d1['2026-12-26'], ['e']); assert.equal(JSON.stringify([DB.Slots[2], DB.Slots[3]]), other);
    assert.equal((await set('d1', { '2026-12-28': ['m'] })).error, 'bad_week'); assert.equal((await set('zz', {})).error, 'no_dm');
  });
  await t('DM สองคนบันทึกพร้อมกัน ข้อมูลครบทั้งคู่', async () => { await Promise.all([set('d1', { '2026-12-25': ['m'] }), set('d2', { '2026-12-24': ['a'] })]); const r = await req(G, true); assert.deepEqual(r.slots, { d1: { '2026-12-25': ['m'] }, d2: { '2026-12-24': ['a'] } }); });
  await t('เพิ่ม เปลี่ยนชื่อ และลบ DM / ชื่อขึ้นต้นด้วย = เป็นข้อความ', async () => { let r = await req('/calendar', true, { act: 'add', name: ' =A1  x ', week: W }); const d = r.dms.at(-1); assert.equal(d.name, '=A1 x'); assert.equal((await req('/calendar', true, { act: 'add', name: ' ', week: W })).error, 'empty_name'); r = await req('/calendar', true, { act: 'rename', id: d.id, name: 'DM ใหม่', week: W }); assert.equal(r.dms.at(-1).name, 'DM ใหม่'); r = await req('/calendar', true, { act: 'drop', id: d.id, week: W }); assert.deepEqual(r.dms.map(x => x.id), ['d1', 'd2']); });
  await t('ชื่อผูกกับบัญชี Discord: จำได้ คนอื่นแย่งหรือลงแทนไม่ได้ เปลี่ยนชื่อแล้วปล่อยชื่อเดิม', async () => {
    const me = (id, uid) => req('/calendar', true, { act: 'me', id, week: W }, uid), A = '111111111111111111', C = '222222222222222222'; assert.equal((await req(G, true, null, A)).me, '');
    let r = await me('d1', A); assert.equal(r.me, 'd1'); assert.deepEqual(r.dms.map(d => d.linked), [true, false]); assert(!JSON.stringify(r).includes(A)); assert.equal(DB.DMs[1][3], A); assert.equal(DB.DMs[0][3], 'discord_id'); assert.equal((await req(G)).me, '');
    assert.equal((await me('d1', C)).error, 'dm_taken'); const was = JSON.stringify(DB.Slots); assert.equal((await req('/calendar', true, { act: 'slots', id: 'd1', week: W, s: {} }, C)).error, 'dm_taken'); assert.equal(JSON.stringify(DB.Slots), was); assert.equal((await req('/calendar', true, { act: 'slots', id: 'd1', week: W, s: { '2026-12-25': ['m'] } }, A)).s, 200);
    r = await me('d2', A); assert.equal(r.me, 'd2'); assert.equal(DB.DMs[1][3], ''); assert.equal((await me('d1', C)).me, 'd1'); assert.equal((await req('/calendar', false, { act: 'me', id: 'd1', week: W }, A)).error, 'forbidden');
  });
  await t('ยังไม่ได้แชร์ Sheet ให้บอท: บอกให้แชร์', async () => { shared = false; assert.equal((await req(G)).error, 'calendar_access'); shared = true; });
  console.log(`ผ่านครบ ${n} ข้อ`);
}
