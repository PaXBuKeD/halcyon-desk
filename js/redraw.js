// วาดกล่องใหม่โดยแก้เฉพาะส่วนที่ต่างจากเดิม: ปุ่มที่กำลังกดหรือโฟกัสอยู่ไม่หาย (ใช้คีย์บอร์ดต่อได้ และคลิกหลังแก้ตัวเลขไม่หลุด)
// ใช้กับกล่องที่ดักเหตุการณ์ที่ตัวกล่อง (box.onclick) เท่านั้น เพราะปุ่มเดิมอาจถูกใช้ต่อเป็นปุ่มใหม่
const data = e => (e.dataset && Object.keys(e.dataset).length ? JSON.stringify(e.dataset) : '');
/** ลายเซ็นสำหรับจับคู่ของเดิมกับของใหม่ section ดูจากหัวข้อ li ดูจากปุ่มแรกที่มี data- */
const sig = n => (n.nodeType !== 1 ? '#' + n.nodeType : [n.nodeName, n.id, data(n), n.nodeName === 'SECTION' ? n.querySelector('h2')?.firstChild?.textContent || '' : n.nodeName === 'LI' || n.classList.contains('pi') ? data(n.querySelector('[data-id],[data-tog],[data-fill],[data-see]') || n) : ''].join('|'));
function attrs(a, b) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'tabindex' && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') { if (/^(checkbox|radio)$/.test(a.type)) a.checked = b.hasAttribute('checked'); else if (b.hasAttribute('value') && a.value !== b.getAttribute('value')) a.value = b.getAttribute('value'); }
}
function kids(a, b) {
  const old = new Map(), fresh = [...b.childNodes]; for (const n of a.childNodes) { const k = sig(n); old.set(k, [...(old.get(k) || []), n]); }
  const pair = fresh.map(n => old.get(sig(n))?.shift()); for (const l of old.values()) for (const n of l) n.remove();
  let at = a.firstChild;
  fresh.forEach((n, i) => {
    const m = pair[i]; if (!m) { a.insertBefore(n, at); return; }
    if (m === at) at = at.nextSibling; else a.insertBefore(m, at);
    if (m.nodeType !== 1) { if (m.data !== n.data) m.data = n.data; return; }
    attrs(m, n); if (m.nodeName === 'TEXTAREA') { if (m.value !== n.value) m.value = n.value; return; }
    kids(m, n); if (m.nodeName === 'SELECT') m.value = n.value;
  });
}
const CAN = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]';
const who = e => [e.nodeName, e.id, data(e) || e.textContent].join('|');
export function swap(box, html) {
  const a = document.activeElement, mine = a && a !== box && box.contains(a), name = mine && who(a), was = mine ? [...box.querySelectorAll(CAN)] : [], n = was.indexOf(a);
  const t = document.createElement('template'); t.innerHTML = html; kids(box, t.content); if (!mine) return;
  if (box.contains(a) && !a.disabled && (n < 0 || who(a) === name)) { if (document.activeElement !== a) a.focus({ preventScroll: true }); return; }
  // ปุ่มเดิมหายไปแล้ว ไปตัวถัดไปที่ยังอยู่ ไม่มีก็ตัวก่อนหน้า
  const live = e => box.contains(e) && !e.disabled; ([...box.querySelectorAll(CAN)].find(e => who(e) === name) || was.slice(n + 1).find(live) || was.slice(0, Math.max(n, 0)).reverse().find(live) || box.querySelector(CAN))?.focus({ preventScroll: true });
}
/** พาโฟกัสไปที่หัวข้อ ให้ screen reader อ่านผลและกด Tab ต่อจากตรงนั้นได้ */
export function land(e) { if (!e) return; if (!e.hasAttribute('tabindex')) e.tabIndex = -1; e.focus({ preventScroll: true }); }
/** บันทึกเสร็จแต่ผู้ใช้ออกจากหน้านั้นไปแล้ว: บอกผลด้วยข้อความลอยแทน (app.js) */
export function away(box, text) { if (box.isConnected) return false; dispatchEvent(new CustomEvent('away', { detail: text })); return true; }
