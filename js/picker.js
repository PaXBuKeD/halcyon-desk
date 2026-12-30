// หน้าต่างเลือกแบบเดียวกับ Character Builder: ค้นหา ตัวกรอง (กด 1 = เอา, 2 = ไม่เอา, 3 = ยกเลิก) และคำอธิบายเต็ม
import { norm } from './rules/data.js';
import { swap } from './redraw.js';
import { passes, nextState, activeCount } from './rules/filters.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const byNum = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const box = () => { let e = document.querySelector('#pk'); if (!e) { e = document.createElement('dialog'); e.id = 'pk'; document.body.append(e); } return e; };

/**
 * items: [{ id, label, sub, group, f: { ชื่อตัวกรอง: ค่า | [ค่า] }, off: เหตุผลที่เลือกไม่ได้, warn/note: เตือนแต่เลือกได้ }]
 * multi: เลือกหลายอย่าง limit = จำนวนตามกฎ (เกินได้แต่ขึ้นสีเตือน) / detail(item) → HTML / done([id]) / sorts: [{ label, by(a, b) }] ตัวแรกคือค่าเริ่มต้น / range: { label, of(item) } กรองตัวเลขต่ำสุดและสูงสุด / keep: จำการเรียงไว้เปิดครั้งหน้า / foot(ids) = ข้อความต่อท้ายจำนวนที่เลือก
 */
export function openPicker({ title, items, multi, limit, selected = [], detail, done, focus, pickText = 'เลือกบทนี้', foot, sorts = [], range, keep = {} }) {
  const m = box(), $ = s => m.querySelector(s), byId = new Map(items.map(i => [i.id, i])), sel = {};
  let on = [...selected], q = '', grp = '', cur = focus || (multi || innerWidth <= 760 ? null : selected[0]) || null, open = false, lo = null, hi = null;
  const vals = (i, n) => [].concat(i.f?.[n] ?? []), names = [...new Set(items.flatMap(i => Object.keys(i.f || {})))];
  const opts = Object.fromEntries(names.map(n => [n, [...new Set(items.flatMap(i => vals(i, n)).filter(x => x !== '' && x != null).map(String))].sort(byNum)]).filter(([, v]) => v.length > 1));
  const facets = Object.keys(opts), mode = Object.fromEntries(facets.map(n => [n, items.some(i => vals(i, n).length > 1) ? 'and' : 'or']));
  const rank = new Map(items.filter(i => i.group).map(i => [i.group, i.rank ?? 0])), groups = [...rank.keys()].sort((a, b) => rank.get(a) - rank.get(b) || byNum(a, b));
  m.setAttribute('aria-label', title); m.innerHTML = `<div class="ph"><h2>${esc(title)}</h2><button class="ghost sm" data-m="close" aria-label="ปิดโดยไม่เปลี่ยน">✕</button></div>
  <div class="pt"><div class="prow"><input type="search" id="mq" placeholder="ค้นหาชื่อ" aria-label="ค้นหา">${sorts.length > 1 ? `<select id="ms" aria-label="เรียงลำดับ">${sorts.map((s, n) => `<option value="${n}"${n === (keep.sort || 0) ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}</select>` : ''}${facets.length || range ? '<button data-m="open" id="fb"></button>' : ''}</div>
  ${groups.length > 1 ? `<div class="gs"><button data-g="" class="on" aria-pressed="true">ทั้งหมด</button>${groups.map(g => `<button data-g="${esc(g)}" aria-pressed="false">${esc(g)}</button>`).join('')}</div>` : ''}
  <div class="fp" hidden><p class="mut">กด 1 ครั้ง <b class="pill in">เอา</b> 2 ครั้ง <b class="pill out">ไม่เอา</b> 3 ครั้งยกเลิก <button class="lk" data-m="clear">ล้างทั้งหมด</button></p>${range ? `<div class="fs"><p><b>${esc(range.label)}</b></p><div class="rg"><input type="number" inputmode="decimal" min="0" step="any" id="lo" placeholder="ต่ำสุด" aria-label="${esc(range.label)} ต่ำสุด"><span>ถึง</span><input type="number" inputmode="decimal" min="0" step="any" id="hi" placeholder="สูงสุด" aria-label="${esc(range.label)} สูงสุด"></div></div>` : ''}${facets.map(n => `<div class="fs"><p><b>${esc(n)}</b><button class="lk" data-m="mode" data-f="${esc(n)}"></button></p><div>${opts[n].map(v => `<button class="pill" data-f="${esc(n)}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div></div>`).join('')}</div></div>
  <div class="pb"><div class="pl"></div><div class="pd"><button class="sm back" data-m="back">◀ กลับไปที่รายการ</button><div class="pdt"></div></div></div>
  <div class="pf"><p id="pc" role="status"></p><button data-m="close">ยกเลิก</button><button class="main" data-m="ok">ตกลง</button></div>`;
  const filters = () => {
    m.querySelectorAll('.pill[data-v]').forEach(p => { const v = sel[p.dataset.f]?.[p.dataset.v] || 0; p.classList.toggle('in', v === 1); p.classList.toggle('out', v === -1); p.setAttribute('aria-pressed', v === 1 ? 'true' : v === -1 ? 'mixed' : 'false'); });
    m.querySelectorAll('[data-m=mode]').forEach(b => { b.textContent = mode[b.dataset.f] === 'and' ? 'ต้องมีทุกอัน' : 'มีอันใดก็ได้'; b.hidden = Object.values(sel[b.dataset.f] || {}).filter(v => v === 1).length < 2; });
    const n = activeCount(sel) + (lo != null || hi != null ? 1 : 0), b = $('#fb'); if (b) { b.textContent = `ตัวกรอง${n ? ` (${n})` : ''} ${open ? '▴' : '▾'}`; b.classList.toggle('act', n > 0); b.setAttribute('aria-expanded', open); } $('.fp').hidden = !open;
  };
  const list = () => {
    const e = $('.pl'), y = e.scrollTop, hit = items.filter(i => (!q.trim() || (norm(q) ? norm(i.label).includes(norm(q)) : i.label.toLowerCase().includes(q.trim().toLowerCase()))) /* ค้นด้วยภาษาไทย: norm ตัดอักษรไทยทิ้งหมด จึงเทียบข้อความตรง ๆ */ && (!grp || i.group === grp) && passes(n => vals(i, n), sel, mode) && (lo == null || range.of(i) >= lo) && (hi == null || range.of(i) <= hi));
    const by = sorts[keep.sort || 0]?.by, last = i => (i.warn || (i.off && !i.star) ? 1 : 0); hit.sort(by || ((a, b) => last(a) - last(b))); // ตัวที่ติดเงื่อนไขหรือมีแล้วไปอยู่ท้ายรายการ
    const h = `<p class="mut pn" role="status">${hit.length} รายการ</p>` + (hit.map(i => { const a = on.includes(i.id); return `<div class="pi${a ? ' on' : ''}${cur === i.id ? ' cur' : ''}">${multi ? `<label class="ck"><input type="checkbox" data-id="${esc(i.id)}"${a || i.star ? ' checked' : ''}${i.off ? ' disabled' : ''} aria-label="${esc(i.label)}"></label>` : ''}<button data-see="${esc(i.id)}"><span>${i.star ? '★ ' : ''}${esc(i.label)}</span><small>${esc([i.sub, i.off].filter(Boolean).join(' / '))}</small>${i.warn || i.note ? `<small class="wrn">⚠ ${esc(i.warn || i.note)}</small>` : ''}</button></div>`; }).join('') || '<p class="mut">ไม่พบรายการที่ตรงกับที่ค้นหา</p>'); if (e.contains(document.activeElement)) swap(e, h); else e.innerHTML = h; e.scrollTop = y;
  };
  /** ติ๊กหรือเปิดอ่าน: รายการเดิมอยู่ครบ แก้แค่สถานะของแถว ไม่ต้องวาดใหม่ทั้งพันแถว (มือถือเครื่องช้ารอเป็นวินาที) */
  const mark = () => { for (const r of $('.pl').children) { const id = r.querySelector('[data-see]')?.dataset.see; if (id === undefined) continue; const a = on.includes(id), c = r.querySelector('[data-id]'); r.classList.toggle('on', a); r.classList.toggle('cur', cur === id); if (c) c.checked = a || !!byId.get(id)?.star; } };
  const right = () => {
    const i = byId.get(cur); m.classList.toggle('see', !!i);
    swap($('.pdt'), i ? `${i.warn || i.note ? `<p class="wrn">⚠ ${esc(i.warn || i.note)}</p>` : ''}${detail(i)}${multi && !i.off ? `<p><button class="${on.includes(i.id) ? '' : 'main'}" data-m="tog">${on.includes(i.id) ? 'เอาออก' : pickText}</button></p>` : i.off ? `<p class="wrn">${esc(i.off)}</p>` : ''}` : '<p class="mut">กดที่ชื่อเพื่ออ่านคำอธิบาย</p>');
    const c = $('#pc'); c.textContent = multi ? `เลือกแล้ว ${on.length}${limit ? ' / ' + limit : ''}${foot ? ' / ' + foot(on) : ''}` : on.length ? byId.get(on[0])?.label || on[0] : 'ยังไม่ได้เลือก'; c.className = multi && limit && on.length > limit ? 'err' : ''; $('[data-m=ok]').disabled = !multi && !on.length;
  };
  const tog = id => { if (byId.get(id)?.off) return; on = on.includes(id) ? on.filter(x => x !== id) : [...on, id]; mark(); right(); };
  m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { m: a, g, v, f, see } = b.dataset;
    if (a === 'close') m.close(); if (a === 'open') { open = !open; filters(); } if (a === 'back') { const was = cur; cur = null; mark(); right(); [...m.querySelectorAll('[data-see]')].find(x => x.dataset.see === was)?.focus({ preventScroll: true }); } if (a === 'tog') tog(cur);
    if (a === 'mode') { mode[f] = mode[f] === 'and' ? 'or' : 'and'; filters(); list(); } if (a === 'clear') { for (const k in sel) delete sel[k]; lo = hi = null; m.querySelectorAll('.rg input').forEach(x => { x.value = ''; }); filters(); list(); }
    if (g !== undefined) { grp = g; m.querySelectorAll('.gs button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); list(); $('.pl').scrollTop = 0; }
    if (v !== undefined) { const o = sel[f] = sel[f] || {}, n = nextState(o[v] || 0); if (n) o[v] = n; else delete o[v]; filters(); list(); }
    if (see !== undefined) { cur = see; if (!multi && !byId.get(see).off) on = [see]; mark(); right(); $('.pd').scrollTop = 0; const c = m.querySelector('.pi.cur [data-see]'); (c?.offsetParent ? c : m.querySelector('.back'))?.focus({ preventScroll: true }); }
    if (a === 'ok') { m.close(); done(on); }
  };
  m.onchange = e => { if (e.target.id === 'ms') { keep.sort = +e.target.value; list(); $('.pl').scrollTop = 0; } if (e.target.dataset.id) { cur = innerWidth > 760 ? e.target.dataset.id : null; tog(e.target.dataset.id); } };
  m.querySelectorAll('.rg input').forEach(x => { x.oninput = () => { const v = x.value === '' ? null : Number(x.value); if (x.id === 'lo') lo = v; else hi = v; filters(); list(); }; });
  $('#mq').oninput = e => { q = e.target.value; list(); };
  filters(); list(); right(); m.showModal(); if (!multi) m.querySelector('.pi.on')?.scrollIntoView({ block: 'center' }); if (innerWidth > 760) $('#mq').focus();
}
