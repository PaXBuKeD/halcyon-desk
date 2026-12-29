// จำสิ่งที่เลือกค้างไว้ในเครื่องนี้ (หน้าอัปเวล, Rest และร้านค้า) ปิดหน้าหรือต้องล็อกอินใหม่แล้วกลับมาทำต่อได้
// ใช้ได้เมื่อ Sheet ยังเหมือนตอนที่เลือก (sig) ถ้าเปลี่ยนไปแล้วทิ้ง เพราะตัวเลือกอาจไม่ถูกต้องอีก
const DAYS = 14, PRE = 'hd_draft_', at = (kind, path) => PRE + kind + path;
let kept = true;
/** จำไว้ได้ไหม (เบราว์เซอร์อาจไม่ให้เก็บ) จำได้ = ไม่ต้องเตือนตอนออกจากหน้า */
export const safe = () => kept;
export function keep(kind, path, sig, data) { try { localStorage.setItem(at(kind, path), JSON.stringify({ at: Date.now(), sig, data })); kept = true; } catch { kept = false; } }
export function drop(kind, path) { try { localStorage.removeItem(at(kind, path)); } catch { /* */ } }
/** → { data, at } | { stale: true } | null */
export function load(kind, path, sig) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PRE)) { let old = 0; try { old = JSON.parse(localStorage.getItem(k)).at; } catch { /* ใช้ไม่ได้ = ลบ */ } if (!(Date.now() - old < DAYS * 864e5)) localStorage.removeItem(k); }
    const x = JSON.parse(localStorage.getItem(at(kind, path))); if (!x) return null; if (x.sig === sig) return x; drop(kind, path); return { stale: true };
  } catch { return null; }
}
/** ลายนิ้วมือของสิ่งที่มีผลกับตัวเลือกใน Sheet */
export const sigOf = s => { const t = JSON.stringify([s.cls, s.level, s.species, s.background, s.spells.map(x => [x.tab, x.cell, x.name, x.on, x.always]), s.lines.map(l => l.text), s.abilities.map(a => a.score), s.skills.map(k => k.prof), s.masteryCells, s.langs, s.cells.I51, s.cells.I52, s.cells.I53]); let a = 5381, b = 52711; for (let n = 0; n < t.length; n++) { const c = t.charCodeAt(n); a = a * 33 ^ c; b = b * 31 + c | 0; } return `${t.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };
/** แถบบอกว่าเปิดของเดิมให้แล้ว x = ผลจาก load */
export const bar = x => (!x ? '' : x.stale ? '<section class="link"><p>ตัวเลือกที่ค้างไว้ใช้ต่อไม่ได้ เพราะ Sheet เปลี่ยนไปแล้ว เลือกใหม่อีกครั้ง</p></section>' : `<section class="link"><p>เปิดตัวเลือกที่ค้างไว้เมื่อ ${new Date(x.at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} น. ให้แล้ว ยังไม่ได้บันทึกลง Sheet</p></section>`);
/** บันทึกไม่ได้เพราะล็อกอินหมดอายุ: ปุ่มล็อกอินต่อท้ายข้อความ (data-do=login จัดการใน app.js) */
export const relog = (e, el) => { if (e.code !== 'login') return; el.textContent = `เข้าสู่ระบบหมดอายุแล้ว ${kept ? 'ที่เลือกไว้ยังอยู่ ล็อกอินแล้วกลับมาบันทึกต่อได้' : 'ล็อกอินแล้วเลือกใหม่อีกครั้ง'} `; const b = document.createElement('button'); b.className = 'main sm'; b.dataset.do = 'login'; b.textContent = 'เข้าสู่ระบบด้วย Discord'; el.append(b); };
