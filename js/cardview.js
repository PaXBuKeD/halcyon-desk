// หน้าแก้ไขหัวโพสต์และลิงก์ Sheet: ดูตัวอย่างจาก Sheet แล้วให้ Tally แก้ (ย้ายมาจาก card.html ของ Character Builder)
import { call } from './api.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safe = u => (/^https:\/\//.test(u || '') ? esc(u) : '');
/** ตัวอย่างการ์ด ใช้ร่วมกับหน้าเปิดโพสต์ของเว็บ DM */
export const cardLook = e => `<div class="post"><b>${esc(e.title)}</b>\n${e.fields.filter(f => f.name !== 'Character Sheet').map(f => `${esc(f.name)}: ${esc(f.value)}`).join('\n')}${e.image && safe(e.image.url) ? `\n<img src="${safe(e.image.url)}" alt="ภาพบนการ์ด" referrerpolicy="no-referrer" style="display:block;max-width:100%;max-height:300px;margin-top:10px;border-radius:6px">` : '\nไม่มีภาพ'}</div>`;
export function cardView(box, r, path) {
  const c = r.char; let look = null, busy = false, turn = 0;
  box.innerHTML = `<section class="link"><h2>แก้ไขหัวโพสต์และลิงก์ Sheet</h2><p>หัวโพสต์คือการ์ดข้อมูลตัวละครที่อยู่บนสุดของโพสต์ใน Discord ใช้หน้านี้เมื่อ</p><ul><li>Level, Class, รูปลักษณ์ หรือภาพใน Sheet เปลี่ยน แล้วอยากให้หัวโพสต์ตรงกัน</li><li>ย้ายไปใช้ Sheet ใหม่ ต้องเปลี่ยนลิงก์ที่นี่</li></ul><p class="mut">Tally แก้เฉพาะหัวโพสต์ ไม่โพสต์ข้อความใหม่ และไม่แก้ Sheet</p>
  <label>ลิงก์ Google Sheet<input id="cl" type="url" value="${esc(c.link)}" placeholder="https://docs.google.com/spreadsheets/d/..."></label><p class="mut">ย้ายไปใช้ Sheet ใหม่ให้วางลิงก์ใหม่แทน และแชร์แบบ Anyone with the link</p>
  <label>ลิงก์ภาพตัวละคร (ไม่บังคับ)<input id="ci" type="url" placeholder="https://i.imgur.com/....png"></label><p class="mut">เว้นว่างไว้ = ใช้ภาพใน Sheet ถ้าไม่มีใช้ภาพเดิมบนหัวโพสต์</p>
  <p class="two"><button id="cv">ดูตัวอย่าง</button><button class="main" id="cs" disabled>ให้ Tally แก้หัวโพสต์</button></p><p id="cm" role="status"></p><div id="cp"></div></section>`;
  const $ = i => box.querySelector('#' + i), say = (t, bad) => { $('cm').textContent = t; $('cm').className = bad ? 'err' : ''; }, body = () => ({ link: $('cl').value.trim(), img: $('ci').value.trim() });
  const run = async (f, wait) => { if (busy) return; busy = true; $('cv').disabled = $('cs').disabled = true; say(wait); try { await f(); } catch (e) { if (!e.code) console.error(e); say(e.message, true); if (e.code === 'login') { const b = document.createElement('button'); b.className = 'main sm'; b.dataset.do = 'login'; b.textContent = 'เข้าสู่ระบบด้วย Discord'; $('cm').append(' ', b); } } busy = false; $('cv').disabled = false; $('cs').disabled = !look; };
  const view = () => run(async () => { const n = ++turn, x = await call('POST', path + '/card', { ...body(), look: true }); if (n !== turn) return; look = x; $('cp').innerHTML = cardLook(x.embed); say(x.moved ? '⚠ ลิงก์ Sheet ต่างจากในทะเบียน กดแล้วหัวโพสต์และทะเบียนจะเปลี่ยนเป็น Sheet นี้' : 'ตรวจตัวอย่างให้ถูกต้อง แล้วกดให้ Tally แก้หัวโพสต์'); }, 'กำลังอ่าน Sheet…');
  $('cl').oninput = $('ci').oninput = () => { turn++; look = null; $('cs').disabled = true; $('cp').innerHTML = ''; say(''); };
  $('cv').onclick = view;
  $('cs').onclick = () => look && run(async () => { const x = await call('POST', path + '/card', body()); look = null; say(x.saved ? '✓ แก้หัวโพสต์และทะเบียนแล้ว' : '✓ แก้หัวโพสต์แล้ว แต่แก้ทะเบียนใน Notion ไม่ได้ กดดูตัวอย่างแล้วลองอีกครั้ง'); if (c.threadUrl) { const a = document.createElement('a'); a.href = c.threadUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ' เปิด thread'; $('cm').append(a); } }, 'กำลังแก้หัวโพสต์…');
  if (c.link) view();
}
