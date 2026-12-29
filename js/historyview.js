// ประวัติการบันทึกในหน้าภาพรวมของตัวละคร และปุ่มย้อนกลับครั้งล่าสุด เห็นเฉพาะเจ้าของและ DM
import { call } from './api.js';
import { postBox } from './postbox.js';
import { swap, away } from './redraw.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = t => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
/** done(n) = ย้อนกลับแล้ว n = ผลจาก Worker */
export async function historyView(box, char, path, editor, still, done) {
  const dlg = document.querySelector('#dlg'); let list, all = false;
  try { ({ list } = await call('GET', path + '/history')); } catch (e) { if (still()) box.innerHTML = `<h2>ประวัติการบันทึก</h2><p class="mut">${esc(e.message)}</p>`; return; } if (!still()) return;
  const row = r => `<li><details><summary><b>${esc(r.title)}</b> <small>${when(r.at)} โดย ${esc(r.who)}</small></summary>${r.rows.length ? `<ul>${r.rows.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="mut">ไม่มีรายละเอียด</p>'}</details>${r.undo && editor ? `<button class="sm" data-undo="${r.id}">ย้อนกลับ</button>` : ''}</li>`;
  const draw = () => { swap(box, `<h2>ประวัติการบันทึก</h2>${list.length ? `<ul class="hist">${(all ? list : list.slice(0, 5)).map(row).join('')}</ul>${!all && list.length > 5 ? `<p><button class="sm" data-all>ดูทั้งหมด ${list.length} รายการ</button></p>` : ''}` : '<p class="mut">ยังไม่มีรายการ เว็บเริ่มจดตั้งแต่ 29 ธ.ค. 2026 การแก้ใน Sheet โดยตรงไม่ถูกจด</p>'}`); };
  box.onclick = e => {
    if (e.target.closest('[data-all]')) { all = true; draw(); } const id = Number(e.target.closest('[data-undo]')?.dataset.undo), r = list.find(x => x.id === id); if (!r) return; const post = char.thread && r.kind !== 'rest';
    dlg.innerHTML = `<h2>ย้อนกลับ: ${esc(r.title)}</h2><p class="mut">บันทึกเมื่อ ${when(r.at)} โดย ${esc(r.who)}</p><ul>${r.rows.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p>ทุกช่องที่เปลี่ยนในครั้งนี้จะกลับเป็นค่าก่อนบันทึก${post ? ' และ Tally จะโพสต์ลง thread ว่ายกเลิกรายการนี้แล้ว' : ''}</p><p class="err" id="ue" role="alert"></p><p class="end"><button data-close>ยกเลิก</button><button class="main" id="ug">ย้อนกลับ</button></p>`; dlg.showModal(); dlg.scrollTop = 0;
    dlg.querySelector('#ug').onclick = async ev => {
      const b = ev.target; b.disabled = true; b.dataset.busy = ''; b.textContent = 'กำลังย้อนกลับ…';
      try { const n = await call('POST', path + '/history', { id }); if (away(box, '✓ ย้อนกลับแล้ว')) return; dlg.close(); done(n, r); } catch (x) { if (!x.code) console.error(x); delete b.dataset.busy; if (away(box, 'ย้อนกลับไม่สำเร็จ: ' + x.message)) return; const c = (x.cells || []).slice(0, 5).map(c => c.cell).join(', '); dlg.querySelector('#ue').textContent = x.message + (c ? ` (ช่อง ${c}${x.cells.length > 5 ? ' ฯลฯ' : ''})` : '') + (x.code === 'network' ? ' ตรวจใน Sheet ก่อนกดซ้ำ เพราะอาจย้อนกลับไปแล้ว' : ''); b.textContent = 'ย้อนกลับ'; b.disabled = ['undo_changed', 'undo_gone'].includes(x.code); }
    };
  };
  draw();
}
/** กล่องผลหลังย้อนกลับ */
export function undoneBox(last, char) { return `<section class="link okbox"><h2>✓ ย้อนกลับแล้ว: ${esc(last.title)}</h2>${last.post ? postBox(last, char) : ''}<p>พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่</p></section>`; }
