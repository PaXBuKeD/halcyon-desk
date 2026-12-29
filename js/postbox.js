// ผลการโพสต์ของ Tally ใช้ร่วมกันในหน้าร้านค้าและหน้าอัปเวล
import { call, MSG } from './api.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** ตัวอย่างโพสต์แบบที่เห็นใน Discord */
const look = t => `<div class="post">${esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^_(.+)_$/gm, '<i>$1</i>')}</div>`;
export function postBox(last, char) {
  const p = last.post, ok = p.ok || last.sent;
  return `<p>${ok ? '✓ Tally โพสต์ลง thread แล้ว' : p.code === 'test_file' ? 'ไฟล์ทดสอบไม่โพสต์ลง Discord ถ้าเป็นตัวละครจริง Tally จะโพสต์แบบนี้' : `Tally ยังไม่ได้โพสต์: ${esc(MSG[p.code] || MSG.post_failed)}`}${char.threadUrl && ok ? ` <a href="${esc(char.threadUrl)}" target="_blank" rel="noopener">เปิด thread</a>` : ''}</p>
  ${ok ? '' : `${look(p.text)}${p.code === 'test_file' ? '' : `<p class="two">${p.retry && p.code !== 'no_webhook' ? '<button class="main" data-p="again">ให้ Tally โพสต์อีกครั้ง</button>' : ''}<button data-p="copy">คัดลอกไปโพสต์เอง</button></p><p class="err" id="pe" role="alert"></p>`}`}`;
}
postBox.look = look;
/** จัดการปุ่มในกล่อง คืน true เมื่อต้องวาดหน้าใหม่ */
postBox.click = async (e, last, box) => {
  const b = e.target.closest('[data-p]'); if (!b || !last) return false;
  if (b.dataset.p === 'copy') { try { await navigator.clipboard.writeText(last.post.text); b.textContent = 'คัดลอกแล้ว'; } catch { b.textContent = 'คัดลอกไม่ได้ ลากเลือกข้อความเอง'; } return false; }
  b.disabled = true; try { await call('POST', '/post', { token: last.post.retry }); last.sent = true; return true; } catch (x) { box.querySelector('#pe').textContent = x.message + (x.code === 'network' ? ' ดูใน thread ก่อนกดซ้ำ เพราะอาจโพสต์ไปแล้ว' : ''); b.disabled = x.code === 'post_expired'; return false; }
};
