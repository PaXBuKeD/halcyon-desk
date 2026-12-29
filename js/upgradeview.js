// หน้าอัปเดต Sheet เก่าเป็น GSheet 2.1: อ่านของเดิม → ให้ผู้เล่นดูก่อน → Tally ทำทีละขั้นในไฟล์เดิม → เทียบค่าหลังอัปเดต (ย้อนกลับได้)
import { call } from './api.js';
import { LINKS } from './config.js';
import { readOld, upgradePlan, valueDiff } from './upgrade.js';
import { swap, land } from './redraw.js';
import { compare } from './rebuildview.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), wait = ms => new Promise(f => setTimeout(f, ms));
let working = false; export const unsaved = () => working;
const NAMES = { 1.4: 'GSheet v1.4 ของ Avrae', 2.1: 'GSheet v2.1 ของ Avrae', Config: 'GSheet 2.1 ที่มีแท็บ Config', Engine: 'GSheet 2.1 ที่มีแท็บ Engine', '3 แท็บ': 'GSheet 2.1 ที่เหลือ 3 แท็บ' };

export async function upgradeView(box, r, path, db, share) {
  const api = path + '/upgrade', link = r.char.link, id = (/\/d\/([\w-]+)/.exec(link) || [])[1] || '', copy = `https://docs.google.com/spreadsheets/d/${id}/copy`, fix = { sub: {} }, skip = new Set();
  let info = await call('GET', api), err = '', out = false, pct = -1, done = null, plan = null, s = null, at = 0;
  const list = (a, t = 'li') => a.map(x => `<${t}>${esc(x)}</${t}>`).join(''), errBox = () => (err ? `<p class="err" role="alert">${esc(err)}${out ? ' <button class="main sm" data-do="login">เข้าสู่ระบบด้วย Discord</button>' : ''}</p>` : '');
  const bar = () => `<section class="link"><h2>Tally กำลังอัปเดต Sheet</h2><p><progress max="100" value="${pct}"></progress> ${pct}%</p><p class="mut">ใช้เวลาประมาณ 1 นาที เปิดหน้านี้ทิ้งไว้จนเสร็จ ถ้าหน้าปิดไปก่อน กลับมาหน้าเดิมแล้วกดทำต่อได้</p></section>`;
  /** ขั้นละ 1 คำขอ ส่งซ้ำได้ ไม่ทำซ้อน */
  const send = async body => { for (const ms of [3000, 12000, 30000, 0]) { try { return await call('POST', api, body); } catch (e) { if (!ms || !['network', 'server', 'google', 'google_busy'].includes(e.code)) throw e; await wait(ms); } } };
  async function run() {
    working = true; err = ''; out = false; pct = 0; draw(); const total = info.steps + 3; let k = 0; const tick = () => { pct = Math.min(99, Math.round(++k / total * 100)); const e = box.querySelector('progress'); if (e) { e.value = pct; e.parentElement.lastChild.textContent = ` ${pct}%`; } };
    try {
      for (let n = 0; n !== 'fill';) { n = (await send({ act: 'step', n })).next; k = n === 'fill' ? info.steps : Math.max(k, n - 1); tick(); }
      const c = plan.changes; for (let i = 0; i < Math.max(1, c.length); i += 450) { await send({ act: 'fill', changes: c.slice(i, i + 450), ...(i ? {} : { attack: plan.attack, gear: plan.gear, own: plan.own }) }); tick(); }
      const f = await send({ act: 'finish' }); pct = -1; let n = f; for (const ms of [2000, 8000, 20000]) { if (n.sheet) break; await wait(ms); n = await call('GET', path).catch(() => n); }
      done = { sheet: n.sheet, type: f.type, diff: n.sheet ? valueDiff(s, n.sheet) : null }; info = { ...info, state: 'new', undo: true };
    } catch (e) { if (!e.code) console.error(e); pct = -1; out = e.code === 'login'; err = (out ? 'เข้าสู่ระบบหมดอายุแล้ว ล็อกอินแล้วกลับมากดทำต่อได้' : e.message) + (e.cells?.[0]?.cell ? ` (ช่อง ${e.cells[0].cell})` : ''); at = 1; try { info = { ...info, state: (await call('GET', api)).state }; } catch { /* อ่านไม่ได้ ใช้ของเดิม */ } }
    working = false; draw(); scrollTo(0, 0); if (!err) land(box.querySelector('h2'));
  }
  async function undo() {
    if (!confirm('ลบแท็บใหม่ทั้งหมดแล้วกลับไปใช้แท็บเก่า สิ่งที่แก้หลังอัปเดตจะหายไป ทำต่อไหม?')) return; working = true; err = ''; out = false; const b = box.querySelector('[data-u=undo]'); if (b) { b.disabled = true; b.textContent = 'กำลังย้อนกลับ…'; }
    try { await send({ act: 'undo' }); info = await call('GET', api); done = null; at = 0; err = ''; } catch (e) { err = e.message; out = e.code === 'login'; } working = false; draw();
  }
  const undoBox = () => (info.undo ? `<section class="link"><h2>ย้อนกลับไปใช้ Sheet เก่า</h2><p>แท็บเก่ายังอยู่ครบในไฟล์ ชื่อขึ้นต้นด้วย "เก่า" และซ่อนไว้ (ดูได้ที่ปุ่ม ☰ มุมซ้ายล่างของ Google Sheets) ย้อนกลับได้จนกว่าจะลบแท็บเหล่านั้น สิ่งที่แก้หลังอัปเดตจะไม่ตามกลับไป</p>${info.state === 'new' ? errBox() : ''}<p><button data-u="undo">ย้อนกลับ</button></p></section>` : '');
  function finished() {
    const d = done?.diff; return `${done ? `<section class="link okbox"><h2>✓ อัปเดตเป็น GSheet 2.1 แล้ว</h2><p>ลิงก์ Sheet ไม่เปลี่ยน พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่ จากนี้ใช้ Rest, ร้านค้า, Level Up และ Rebuild ในเว็บนี้ได้</p><p class="mut">ถ้ารูปตกแต่งใน Sheet ไม่ขึ้น ให้เปิด Sheet ในคอมพิวเตอร์แล้วกด <b>Allow access</b> ที่แถบด้านบน 1 ครั้ง</p>${done.type === false ? '<p class="wrn">⚠ เปลี่ยน "ประเภท Sheet" ในทะเบียนไม่สำเร็จ แจ้ง DM</p>' : ''}<p><a href="${location.hash.replace(/\/upgrade$/, '')}">เปิดตัวละคร</a> <a href="${esc(link)}" target="_blank" rel="noopener">เปิด Sheet</a></p></section>${d ? (d.length ? `<section class="rb"><h2>ค่าที่เปลี่ยนไปหลังอัปเดต</h2>${compare(d)}<p class="mut">Sheet ใหม่คิดค่าด้วยสูตรตามกฎ ค่าที่เปลี่ยนมักมาจากช่องที่เคยพิมพ์ตัวเลขทับไว้ โบนัสที่ตั้งเอง หรือ Feat ที่ไม่ได้จดไว้ ถ้าไม่ตรงกับที่ควรเป็นให้แก้ใน Sheet หรือแจ้ง DM</p></section>` : '<p class="good">✓ AC, HP, Initiative, Speed, Skill, Saving Throw และ Spell DC เท่าเดิมทุกค่า</p>') : ''}${plan?.warn.length ? `<section class="link warn"><h2>ต้องตรวจเอง</h2><ul>${list(plan.warn)}</ul></section>` : ''}` : '<section class="link okbox"><h2>Sheet นี้เป็น GSheet 2.1 แล้ว</h2></section>'}${undoBox()}`;
  }
  function form() {
    s = readOld(db, info.kind, info.raw, info.notes, fix); s.skip = skip; plan = upgradePlan(db, s, info.names); const all = upgradePlan(db, { ...s, skip: null }, info.names).mine, busy = info.state === 'busy';
    const ask = s.ask.filter(a => a.options), stop = [...plan.stop, ...ask.filter(a => !a.pick && !a.id.startsWith('sub:')).map(a => `เลือก ${a.title} ก่อน`)];
    return `${busy ? '<section class="link warn"><h2>อัปเดตค้างอยู่</h2><p>ครั้งก่อนหยุดกลางทาง แท็บเก่ายังอยู่ครบ กดทำต่อด้านล่าง หรือย้อนกลับไปใช้ Sheet เก่าได้</p></section>' : ''}
    <section class="link"><h2>อัปเดต Sheet เป็น GSheet 2.1</h2><p>ไฟล์นี้คือ ${esc(NAMES[info.kind] || info.kind)}</p><p>Tally จะเพิ่มแท็บของ GSheet 2.1 ในไฟล์เดิม แล้วย้ายข้อมูลตัวละครให้ ลิงก์ Sheet ไม่เปลี่ยน ใช้ <code>!update</code> ต่อได้ แท็บเก่าทุกแท็บยังอยู่ในไฟล์แต่ซ่อนไว้ และย้อนกลับได้</p></section>
    <section class="rb"><h2>ข้อมูลที่จะย้าย</h2>${compare(plan.rows.filter(x => x[1] || x[2]))}</section>
    ${ask.length ? `<section class="link"><h2>ข้อมูลที่ต้องเลือก</h2>${ask.map(a => `<label>${esc(a.title)} <small>ใน Sheet เก่า: ${esc(a.now)}</small><select data-f="${esc(a.id)}"><option value="">${a.id.startsWith('sub:') ? 'ยังไม่มีหรือไม่แน่ใจ' : 'เลือก'}</option>${a.options.map(o => `<option${o === a.pick ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`).join('')}</section>` : ''}
    ${all.length ? `<section><h2>บรรทัดที่จดเองในรายการ Feature</h2><p class="mut">Feature จาก Class, Species และ Feat ลงให้ใหม่ครบแล้ว บรรทัดที่ติ๊กจะต่อไว้ท้ายรายการ</p>${all.map(l => `<label class="tick"><input type="checkbox" data-l="${esc(l.text)}"${skip.has(l.text) ? '' : ' checked'}><span>${esc(l.text)}</span></label>`).join('')}</section>` : ''}
    ${plan.warn.length ? `<section class="link warn"><h2>ต้องตรวจเองหลังอัปเดต</h2><ul>${list(plan.warn)}</ul></section>` : ''}
    <section class="link warn"><h2>⚠ แนะนำให้สำรอง Sheet เก่าไว้ก่อน</h2><p>ฟีเจอร์นี้ยังเป็น Beta สำรองไว้ 1 ชุดจะปลอดภัยที่สุด ไม่บังคับ</p><p><a href="${esc(copy)}" target="_blank" rel="noopener">ทำสำเนา Sheet เก่าไว้ใน Google Drive</a></p></section>
    ${stop.length ? `<p class="wrn">${stop.map(esc).join('<br>')}</p>` : ''}${errBox()}${err && at ? '<p>Sheet เก่ายังไม่หายไปไหน กดทำต่อได้เลย หรือย้อนกลับด้านล่าง</p>' : ''}
    <p class="go"><button class="main" data-u="run"${stop.length || !info.editor ? ' disabled' : ''}>${busy ? 'ทำต่อ' : 'ให้ Tally อัปเดต Sheet นี้'}</button></p>${info.editor ? '' : share}${busy ? undoBox() : ''}`;
  }
  function draw() {
    if (pct >= 0) { swap(box, bar()); return; }
    if (info.state === 'unknown') box.innerHTML = `<section class="link warn"><h2>ไม่รู้จักรูปแบบของ Sheet นี้</h2><p>อัปเดตให้อัตโนมัติได้เฉพาะ GSheet ของ Avrae รุ่น v1.4 และ v2.1 กับ GSheet 2.1 รุ่นก่อน ๆ ของแคมเปญ ถ้าอยากใช้ GSheet 2.1 ให้สร้าง Sheet ใหม่ใน <a href="${LINKS.builder}">Character Builder</a> หรือถาม DM</p></section>`;
    else if (info.state === 'new') swap(box, finished()); else { info.undo = info.undo || info.state === 'busy'; swap(box, form()); }
  }
  box.onchange = e => { const f = e.target.dataset.f, l = e.target.dataset.l; if (f) { if (f.startsWith('sub:')) fix.sub[f.slice(4)] = e.target.value; else fix[f] = e.target.value; const y = scrollY; draw(); scrollTo(0, y); } if (l !== undefined) { skip[e.target.checked ? 'delete' : 'add'](l); } };
  box.onclick = e => { const u = e.target.closest('[data-u]')?.dataset.u; if (u === 'run') { s.skip = skip; plan = upgradePlan(db, s, info.names); run(); } if (u === 'undo') undo(); };
  draw();
}
