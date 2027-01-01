import { API_URL } from './config.js';
export const DEMO = !API_URL;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* เบราว์เซอร์ไม่ให้เก็บ */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* */ } } };
export const MSG = {
  login: 'เข้าสู่ระบบก่อน', forbidden: 'ส่วนนี้ใช้ได้เฉพาะ DM', no_char: 'ไม่พบตัวละครนี้ในทะเบียน ถ้าเพิ่งเปิด thread ให้แจ้ง DM', notion: 'อ่านทะเบียนตัวละครไม่ได้ (NOTION_TOKEN หรือการเชื่อมกับฐานข้อมูล)',
  google_key: 'กุญแจของบัญชีบอทใช้ไม่ได้ (GOOGLE_KEY)', google_api: 'ยังไม่ได้เปิด Google Sheets API หรือ Google Drive API', google_busy: 'มีคนใช้พร้อมกันเยอะ รอ 1 นาทีแล้วลองใหม่', google: 'Google ตอบกลับผิดปกติ ลองใหม่อีกครั้ง',
  sheet_private: 'บัญชีบอทเปิด Sheet นี้ไม่ได้', sheet_gone: 'ไม่พบไฟล์ Sheet', not_21: 'ไฟล์นี้ไม่ใช่ GSheet 2.1 ของแคมเปญ', bad_link: 'ลิงก์ Google Sheets ไม่ถูกต้อง',
  beta_lock: 'ช่วง Beta ยังไม่เปิดให้ผู้เล่นบันทึกลง Sheet', clash: 'Sheet นี้ผูกกับผู้เล่นมากกว่า 1 คนในทะเบียน ให้ DM แก้ทะเบียนก่อน', bad_cells: 'มีช่องที่เว็บเขียนไม่ได้ ยังไม่ได้บันทึกอะไร', no_change: 'ยังไม่ได้เปลี่ยนอะไร',
  bad_item: 'มีรายการที่ราคาหรือจำนวนใช้ไม่ได้ ยังไม่ได้บันทึกอะไร ลองโหลดหน้าใหม่', no_money: 'เงินไม่พอ ยังไม่ได้บันทึกอะไร', bag_full: 'Inventory ใน Sheet ไม่มีแถวว่างพอ ยังไม่ได้บันทึกอะไร', bad_money: 'ช่องเงินใน Sheet มีค่าที่ไม่ใช่ตัวเลข แก้ใน Sheet ก่อน',
  bad_level: 'อัปได้ทีละ 1 Level และไม่เกิน Level 20 ยังไม่ได้บันทึกอะไร', no_dt: 'DT ไม่พอ ใช้ 10 DT ต่อ 1 Level ยังไม่ได้บันทึกอะไร',
  tags_token: 'ยังไม่ได้ใส่ BOT_TOKEN ของ Tally ใน Cloudflare หรือใส่ Token ของบอทตัวอื่น', tags_perm: 'บอท Tally ยังไม่มีสิทธิ์ Manage Threads ใน forum ตัวละคร', tags_discord: 'Discord ไม่ตอบ ลองตรวจใหม่อีกครั้ง',
  no_webhook: 'ยังไม่ได้ใส่ DISCORD_WEBHOOK ใน Cloudflare', hook_dead: 'Webhook ใช้ไม่ได้แล้ว สร้างใหม่ใน Discord แล้วใส่ใน Cloudflare', hook_channel: 'Webhook นี้ไม่ได้อยู่ที่ forum ตัวละคร', post_failed: 'Discord ไม่รับโพสต์นี้', post_unsure: 'Discord ไม่ตอบ อาจโพสต์ไปแล้ว ดูใน thread ก่อนส่งซ้ำ', post_expired: 'เกิน 1 วันแล้ว ให้คัดลอกข้อความไปโพสต์เอง', test_file: 'ไฟล์ทดสอบ ไม่โพสต์ลง Discord',
  atlas_access: 'Tally ยังเข้าฐานข้อมูลเมืองและสถานที่ใน Notion ไม่ได้ ต้องเพิ่ม connection ที่ฐานข้อมูลนั้น', atlas_db: 'อ่านฐานข้อมูลเมืองและสถานที่ไม่ได้ ลองใหม่อีกครั้ง', atlas_notes: 'ต่อกับ D1 ไม่ได้',
  card_empty: 'Sheet นี้ยังไม่มีชื่อตัวละคร', card_not_ours: 'แก้การ์ดนี้ไม่ได้ เพราะ Tally ไม่ได้เป็นคนเปิดโพสต์นี้ หรือโพสต์ถูกลบไปแล้ว', card_long: 'ข้อความบนหัวโพสต์ยาวเกินไป แจ้ง DM', bad_img: 'ลิงก์ภาพต้องขึ้นต้นด้วย https://', in_use: 'Sheet นี้เป็นของตัวละครอื่นในทะเบียน', has_post: 'Sheet นี้มีโพสต์และอยู่ในทะเบียนแล้ว', bad_uid: 'User ID ต้องเป็นตัวเลขจาก Copy User ID ใน Discord', no_player: 'ใส่ชื่อผู้ใช้ Discord ของผู้เล่นก่อน',
  codex_access: 'Tally ยังเข้าฐานข้อมูลทะเบียนเทพ หรือดินแดนและอารยธรรม ใน Notion ไม่ได้ ต้องเพิ่ม connection ที่ฐานข้อมูลนั้น',
  codex_db: 'ต่อกับที่เก็บสมุดบันทึก DM ใน D1 ไม่ได้',
  calendar_access: 'บัญชีบอทเปิด Sheet ปฏิทิน DM ไม่ได้ แชร์ Sheet ให้บัญชีบอทเป็น Editor',
  rebuild_wait_dm: 'ตัวละครนี้มีคำขอจากเว็บรอตรวจอยู่ ตัดสินคำขอนั้นก่อน', rebuild_used_dm: 'เดือนนี้ Rebuild ไปแล้ว ติ๊กยกเว้นก่อนถ้าจะให้ทำอีก', manual_blank: 'กรอก Class เดิม Class ใหม่ และสิ่งที่เปลี่ยนให้ครบ',
  rebuild_db: 'ต่อกับฐานข้อมูลคำขอ Rebuild ใน Notion ไม่ได้ แจ้ง DM', rebuild_wait: 'มีคำขอที่รอตรวจอยู่แล้ว', rebuild_used: 'เดือนนี้ Rebuild ไปแล้ว ติ๊กขอยกเว้นถ้าต้องการให้ DM พิจารณา', rebuild_why: 'บอกเหตุผลที่ขอยกเว้นก่อน', rebuild_level: 'Level ในคำขอไม่ตรงกับ Level ใน Sheet ตอนนี้ ให้แก้คำขอใน Character Builder', rebuild_gone: 'คำขอนี้ถูกตัดสินหรือยกเลิกไปแล้ว โหลดหน้าใหม่', rebuild_msg: 'เขียนบอกผู้เล่นว่าต้องแก้อะไรก่อนส่งกลับ', too_big: 'ข้อมูลใหญ่เกินไป แจ้ง DM',
  upgrade_google: 'Google ไม่รับคำสั่งของขั้นนี้ ลองกดทำต่ออีกครั้ง ถ้ายังไม่ผ่านให้ย้อนกลับแล้วแจ้ง DM', already_21: 'Sheet นี้เป็น GSheet 2.1 แล้ว โหลดหน้าใหม่', not_old: 'ไม่รู้จักรูปแบบของ Sheet นี้ อัปเดตให้อัตโนมัติไม่ได้', upgrade_order: 'การอัปเดตไม่ต่อเนื่อง โหลดหน้าใหม่แล้วกดทำต่อ', no_undo: 'ย้อนกลับไม่ได้ เพราะแท็บเก่าถูกลบไปแล้ว',
  saving: 'มีคนกำลังบันทึก Sheet นี้อยู่ รอสักครู่แล้วกดใหม่ ยังไม่ได้บันทึกอะไร',
  history_db: 'อ่านประวัติการบันทึกไม่ได้ ลองใหม่อีกครั้ง', undo_gone: 'ย้อนกลับไม่ได้แล้ว เพราะมีการบันทึกใหม่กว่านี้หรือย้อนกลับไปแล้ว โหลดหน้าใหม่', undo_changed: 'ย้อนกลับไม่ได้ เพราะมีช่องที่ถูกแก้ต่อหลังบันทึก ยังไม่ได้เปลี่ยนอะไร ให้แก้ใน Sheet เอง', party_size: 'เลือกได้ 1 ถึง 8 ตัว',
  not_test: 'ชื่อไฟล์ต้องมีคำว่า TEST กันเขียนโดนชีทจริง', not_editor: 'ยังไม่ได้แชร์ไฟล์ให้บัญชีบอทเป็น Editor', formula: 'ช่องที่จะเขียนมีสูตรอยู่ จึงไม่เขียนทับ ยังไม่ได้บันทึกอะไร', changed: 'Sheet ถูกแก้หลังจากเปิดหน้านี้ ยังไม่ได้บันทึกอะไร โหลดใหม่แล้วเลือกอีกครั้ง', test_failed: 'เขียนแล้วอ่านกลับไม่ตรง ตรวจช่อง DOWNTIME ของไฟล์ทดสอบ',
};
export class ApiError extends Error { constructor(code, cells, step) { super((MSG[code] || 'เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง') + (step === undefined ? '' : ` (ขั้น ${step})`)); this.code = code; this.cells = cells; } }
let mem = null; // โหมดทดลอง: แก้ได้ แต่หายเมื่อโหลดหน้าใหม่
async function demoCall(path, body) {
  const [{ DEMO: D, TABS, setCell, GREY_DEMO }, { parseSheet }] = await Promise.all([import('./sample.js'), import('./sheet21.js')]), t = path.split(/[/?]/)[2];
  if (path === '/me') return { user: { name: 'ผู้เล่น A', avatar: '', dm: false } };
  if (path === '/chars') return D;
  const char = D.list.find(c => c.thread === t); if (!char) throw new ApiError('no_char');
  if (char.type !== 'GSheet 2.1') return { char, bot: 'tally@example.iam.gserviceaccount.com', sheet: null, editor: false, problem: 'not_21' };
  mem = mem || { tabs: TABS(), grey: new Set(GREY_DEMO) };
  let post;
  if (body?.kind === 'trade') { const { tradePlan, tradeText, stamp } = await import('./trade.js'), s = parseSheet(mem.tabs, mem.grey); if (body.stamp !== stamp(s)) throw new ApiError('changed'); const p = tradePlan(s, body.log, body.notes); if (p.stop) throw new ApiError(p.stop); body = p; post = { ok: false, code: 'test_file', text: tradeText(s.name, p), retry: '' }; }
  if (body?.kind === 'level') { const [{ levelText }, { plain }] = await Promise.all([import('./leveltext.js'), import('./trade.js')]), s = parseSheet(mem.tabs, mem.grey), hp = s.hp + (body.hpUp || 0); setCell(mem.tabs, 'v2.1!U16', hp); setCell(mem.tabs, 'v2.1!AL6', s.level + 1); if (body.dt) setCell(mem.tabs, 'v2.1!AE7', s.dt - 10); post = { ok: false, code: 'test_file', retry: '', text: levelText({ name: s.name, from: s.cls, to: body.changes.find(c => c.cell === 'v2.1!T5').to, level: s.level + 1, hpWas: s.hp, hp, dt: body.dt ? [s.dt, s.dt - 10] : null, picks: body.picks }, plain) }; }
  if (body) for (const c of body.changes) { setCell(mem.tabs, c.cell, c.to); if (c.fill) mem.grey[c.fill === 'grey' ? 'add' : 'delete'](c.cell); }
  const sheet = parseSheet(mem.tabs, mem.grey); if (t !== D.list[0].thread) Object.assign(sheet, { name: char.name, cls: char.cls });
  return { char, bot: 'tally@example.iam.gserviceaccount.com', live: true, ...(post ? { post } : {}), sheet, editor: t === D.list[0].thread, problem: '' };
}
export async function call(method, path, body) {
  const says = body && !body.look && typeof dispatchEvent === 'function', wrote = () => { if (says) dispatchEvent(new Event('wrote')); }; wrote(); if (says) flying++;
  try { const n = await request(method, path, body), m = says && /^(\/(?:chars|sheets)\/[\w-]+)\/(?:save|history|rebuild|upgrade)$/.exec(path); if (m) ls.set('hd_saved', m[1] + '|' + Date.now()); return n; } finally { if (says) flying--; wrote(); }
}
let flying = 0;
/** กำลังส่งข้อมูลไปบันทึกอยู่ไหม */
export const sending = () => flying > 0;
/** ไม่ตอบเกินเวลา = ถือว่าเน็ตหลุด หน้าเว็บจะได้ไม่ค้าง การอ่านลองซ้ำให้เอง 1 ครั้ง ส่วนการบันทึกไม่ลองซ้ำเพราะอาจบันทึกไปแล้ว */
async function request(method, path, body, again = true) {
  if (DEMO) return demoCall(path, body);
  const h = {}, t = ls.get('hd_token'); if (t) h.Authorization = 'Bearer ' + t; if (body) h['Content-Type'] = 'application/json';
  let r, j; const at = Date.now(), stop = new AbortController(), tm = setTimeout(() => stop.abort(), body ? 150e3 : 60e3);
  try { r = await fetch(API_URL + path, { method, headers: h, body: body && JSON.stringify(body), signal: stop.signal }); j = await r.json(); } catch {
    if (!body && again && Date.now() - at < 10e3) { await new Promise(f => setTimeout(f, 1200)); return request(method, path, body, false); }
    const e = new ApiError('network'); if (globalThis.navigator?.onLine === false) e.message = 'ไม่มีอินเทอร์เน็ต ต่อเน็ตแล้วลองใหม่อีกครั้ง'; throw e;
  } finally { clearTimeout(tm); }
  if (!r.ok) { if (j.error === 'login' && ls.get('hd_token') === t) ls.del('hd_token'); /* อีกแท็บเพิ่งล็อกอินใหม่ = อย่าลบของใหม่ */ throw new ApiError(j.error, j.cells, j.step); }
  return j;
}
/** บันทึก ถ้าเขียนแล้วแต่อ่าน Sheet กลับมาไม่ทัน (โควตา Google เต็ม) รอแล้วอ่านใหม่ให้เอง คืนค่าไม่มี sheet = อ่านไม่ได้จริง ๆ แต่บันทึกไปแล้ว */
export async function save(path, body) {
  const n = await call('POST', path + '/save', body), f = n.formulas;
  if (f && typeof dispatchEvent === 'function') dispatchEvent(new CustomEvent('formulas', { detail: `อัปเดตสูตรใน Sheet เป็นรุ่นล่าสุดแล้ว ${f.n} ช่อง${f.left.length ? ` ไม่ได้แตะ ${f.left.length} ช่องที่เจ้าของแก้เอง` : ''}` }));
  for (const ms of [1000, 8000, 20000]) { if (n.sheet) break; await new Promise(f => setTimeout(f, ms)); const again = await call('GET', path).catch(() => null); if (again?.sheet) Object.assign(n, { sheet: again.sheet, editor: again.editor }); }
  return n;
}
export const SAVED = '<section class="link"><h2>บันทึกลง Sheet แล้ว</h2><p>ยังอ่าน Sheet กลับมาไม่ได้ โหลดหน้าใหม่เพื่อดูผล ไม่ต้องบันทึกซ้ำ</p><p><button data-do="fresh">โหลดหน้าใหม่</button></p></section>';
export function login() {
  const n = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  try { sessionStorage.setItem('hd_n', n); sessionStorage.setItem('hd_back', location.hash); } catch { /* */ }
  location.href = `${API_URL}/auth/login?n=${n}`;
}
export function logout() { ls.del('hd_token'); location.hash = '#/'; location.reload(); }
/** รับผลล็อกอินที่กลับมาหลัง # แล้วพากลับไปหน้าตัวละครที่กดมาจากการ์ด */
export function takeLogin() {
  const q = new URLSearchParams(location.hash.slice(1)), err = q.get('err'), token = q.get('token'); if (!err && !token) return '';
  let n = '', back = ''; try { n = sessionStorage.getItem('hd_n'); back = sessionStorage.getItem('hd_back') || ''; sessionStorage.removeItem('hd_n'); } catch { /* */ }
  history.replaceState(null, '', location.pathname + (back.startsWith('#/') ? back : '#/'));
  if (token && n && q.get('n') === n) { ls.set('hd_token', token); return ''; }
  return { not_member: 'บัญชี Discord นี้ยังไม่ได้อยู่ในเซิร์ฟเวอร์ Halcyon', cancel: 'ยกเลิกการเข้าสู่ระบบแล้ว' }[err] || 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง';
}
