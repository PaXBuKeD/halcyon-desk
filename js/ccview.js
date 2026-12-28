// แท็บ Avrae: ข้อความสำหรับคำสั่ง !hcc (สร้าง CC ของทุกความสามารถที่ใช้ได้จำกัดครั้ง) อ่านอย่างเดียว ไม่เขียน Sheet
import { stateOf } from './levelup.js';
import { countersOf, commandsOf, valueOf } from './counters.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mem = { get(k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* เบราว์เซอร์ไม่ให้เก็บ */ } } };
const back = c => (c.note?.startsWith('คืนเมื่อ') ? c.note : c.reset === 'none' ? 'ตั้งเอง' : c.reset === 'short' ? 'Short หรือ Long Rest' : `Long Rest${c.by ? ` คืน ${c.by}` : c.to ? ` กลับเป็น ${c.to}` : ''}${c.plus1 ? ' / Short Rest คืน 1' : ''}`);

export function ccView(box, r, db, id, dm) {
  const s = r.sheet, { st, d, warn } = stateOf(db, s);
  if (!d) { box.innerHTML = '<section class="link warn"><h2>อ่าน Class และ Level ไม่ออก</h2><p>ตรวจช่อง Class ใน Sheet แล้วเปิดหน้านี้ใหม่</p></section>'; return; }
  const list = countersOf(db, s, st, d), KEY = 'halcyon-cc-' + id, off = new Set(mem.get(KEY));
  const draw = () => {
    const use = list.filter(c => !off.has(c.name)), parts = commandsOf(use, s);
    box.innerHTML = `<section class="link"><h2>สร้าง CC ใน Avrae</h2><p>CC (Custom Counter) คือตัวนับใน Avrae ว่าความสามารถที่ใช้ได้จำกัดครั้งเหลืออีกกี่ครั้ง เช่น Rage หรือ Channel Divinity</p><ol><li>ให้ ${esc(s.name)} เป็นตัวละครที่ active ใน Avrae (สลับด้วย <code>!char ชื่อ</code>) แล้วพิมพ์ <code>!update</code></li><li>คัดลอกข้อความด้านล่างไปวางในห้องที่ใช้ Avrae</li></ol><p class="mut">วางซ้ำได้เมื่อขึ้น Level หรือได้ของใหม่ จำนวนที่ใช้ไปแล้วไม่ถูกล้าง ถ้า Avrae ไม่ตอบ แจ้ง DM</p>
    ${parts.map((p, i) => `<pre class="cc" tabindex="0">${esc(p)}</pre><p><button class="main" data-copy="${esc(p)}">คัดลอก${parts.length > 1 ? `ส่วนที่ ${i + 1} จาก ${parts.length}` : 'ข้อความ'}</button></p>`).join('')}
    ${dm ? `<details><summary>สำหรับ DM: ติดตั้งหรืออัปเดตคำสั่ง !hcc ของเซิร์ฟเวอร์</summary><p>ต้องมี role ชื่อ Dragonspeaker หรือ Server Aliaser</p><ol><li><a href="avrae/hcc.txt" download>ดาวน์โหลด hcc.txt</a></li><li>แนบไฟล์นั้นในห้องที่ใช้ Avrae แล้วพิมพ์ในข้อความเดียวกัน<div class="copy"><code>!servalias hcc</code><button class="sm" data-copy="!servalias hcc">คัดลอก</button></div></li></ol></details>` : ''}</section>
    ${warn.length ? `<section class="link warn"><h2>อ่าน Sheet ได้ไม่ครบ</h2><ul>${warn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    <section class="ccl"><h2>CC ที่จะสร้าง <span class="count">${use.length}</span></h2><p class="mut">เอาติ๊กออกถ้าไม่อยากได้ ถ้าเคยสร้างไว้แล้ว คำสั่งจะลบออกให้ตอนวางครั้งถัดไป</p>
    <div class="scroll"><table><thead><tr><th>CC</th><th class="n">จำนวน</th><th>คืนเมื่อ</th><th>มาจาก</th></tr></thead><tbody>${list.map((c, i) => `<tr><td><label><input type="checkbox" data-i="${i}"${off.has(c.name) ? '' : ' checked'}> ${esc(c.name)}</label></td><td class="n">${valueOf(c.max, d)}</td><td>${esc(back(c))}</td><td>${esc(c.from)}</td></tr>`).join('')}${s.dt != null ? `<tr><td>DT</td><td class="n">${esc(s.dt)}</td><td>ตามยอดใน Sheet ตอนวาง</td><td>Sheet</td></tr>` : ''}</tbody></table></div></section>`;
  };
  box.onchange = e => { const c = list[e.target.dataset?.i]; if (!c) return; const i = e.target.dataset.i; off[e.target.checked ? 'delete' : 'add'](c.name); mem.set(KEY, [...off]); draw(); box.querySelector(`[data-i="${i}"]`)?.focus(); };
  draw();
}
