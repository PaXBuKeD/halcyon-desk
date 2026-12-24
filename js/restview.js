// หน้า Rest: เตรียม Spell และเปลี่ยนตัวเลือก แล้วเขียนลง Sheet
import { call } from './api.js';
import { restModel, startPick, restPlan, abbr } from './rest.js';
import { loadAll, norm } from './rules/data.js';
import { spellNote } from './rules/spellnote.js';
import { beastText, crNum, crText } from './rules/wildshape.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let db = null, loading = null;
/** โหลดข้อมูลกฎครั้งแรก (เก็บในเบราว์เซอร์ 7 วัน) */
export function rules(onStep) {
  if (db) return Promise.resolve(db);
  loading = loading || fetch('js/rules/campaign.json?v=3').then(r => r.json()).then(c => loadAll(c, (n, all) => onStep?.(Math.min(99, Math.round(n / all * 100))))).then(d => (db = d));
  loading.catch(() => { loading = null; }); return loading;
}

let dirty = false; export const unsaved = () => dirty;
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

export function restView(box, r, path, done) {
  dirty = false;
  let s = r.sheet, m = restModel(db, s), p = startPick(m), find = '', lvl = '', busy = false;
  const src = x => abbr(db)[x.source] || x.source, canSave = r.char.can && r.editor && r.live;
  const opts = (list, now) => (list.some(x => norm(x) === norm(now)) ? '' : `<option selected>${esc(now)}</option>`) + list.map(x => `<option${norm(x) === norm(now) ? ' selected' : ''}>${esc(x)}</option>`).join('');
  const pickRow = (k, i, label, list, now, was) => `<label class="pick${norm(now) === norm(was) ? '' : ' ch'}"><span>${esc(label)}</span><select data-k="${k}" data-i="${i}">${opts(list, now)}</select></label>`;
  const chip = (x, on, more) => `<li class="${on ? 'on' : ''}${more.cls || ''}">${more.lock ? `<span class="nm">${esc(x)}</span>` : `<button class="nm" data-tog="${esc(norm(x))}" aria-pressed="${on}">${esc(x)}</button>`}<button class="inf" data-inf="${esc(x)}" aria-label="รายละเอียด ${esc(x)}">?</button></li>`;

  function spells() {
    const S = m.spells; if (!S) return '';
    const had = new Map(S.rows.map(x => [norm(x.name), x])), added = [...p.on].filter(k => !had.has(k)).map(k => db.spellByName.get(k)).filter(Boolean);
    const n = p.on.size, lvls = [...new Set([...S.rows, ...S.always].map(x => x.lv).concat(added.map(x => x.level)))].sort((a, b) => a - b);
    return `<section><h2>Spell ที่เตรียม <span class="count${n > S.limit ? ' over' : ''}">${n} / ${S.limit}</span></h2><p class="mut">${S.book && !S.lister ? 'เลือกจาก Spellbook ใน Sheet' : S.one ? 'เปลี่ยนได้ 1 บทต่อ Long Rest' : 'กดชื่อเพื่อเอาออก แล้วค้นหาบทใหม่ด้านล่าง'}${S.always.length ? ' ชื่อที่มี ★ ได้จาก Feature เตรียมไว้ตลอดและไม่นับจำนวน' : ''}</p>
    ${lvls.map(l => `<h3>Level ${l}</h3><ul class="chips">${S.always.filter(x => x.lv === l).map(x => chip(x.name, true, { lock: 1, cls: ' star' })).join('')}${S.rows.filter(x => x.lv === l).map(x => { const on = p.on.has(norm(x.name)); return chip(x.name, on, { lock: x.locked, cls: on !== x.on && !x.locked ? ' ch' : '' }); }).join('')}${added.filter(x => x.level === l).map(x => chip(x.name, true, { cls: ' ch' })).join('')}</ul>`).join('')}
    ${S.lister ? `<div class="srch"><input type="search" id="q" placeholder="ค้นหา Spell ที่จะเตรียมเพิ่ม" aria-label="ค้นหา Spell" value="${esc(find)}"><select id="ql" aria-label="Level ของ Spell"><option value="">ทุก Level</option>${[...new Set(S.pick.map(x => x.level))].map(l => `<option value="${l}"${String(l) === lvl ? ' selected' : ''}>Level ${l}</option>`).join('')}</select></div><div id="res"></div>` : ''}</section>`;
  }
  function results() {
    const e = box.querySelector('#res'); if (!e) return; const q = norm(find), on = new Set([...m.spells.rows, ...m.spells.always].map(x => norm(x.name)));
    const hit = m.spells.pick.filter(x => !on.has(norm(x.name)) && !p.on.has(norm(x.name)) && (!q || norm(x.name).includes(q)) && (!lvl || x.level === +lvl)), cut = hit.slice(0, q || lvl ? 60 : 24);
    e.innerHTML = `<ul class="found">${cut.map(x => `<li><button class="nm" data-tog="${esc(norm(x.name))}">+ ${esc(x.name)}</button><small>Level ${x.level} / ${esc(src(x))}${x.meta?.ritual ? ' / Ritual' : ''}</small><button class="inf" data-inf="${esc(x.name)}" aria-label="รายละเอียด ${esc(x.name)}">?</button></li>`).join('')}</ul>${hit.length ? (hit.length > cut.length ? `<p class="mut">แสดง ${cut.length} จาก ${hit.length} บท พิมพ์ชื่อเพื่อหาให้แคบลง</p>` : '') : '<p class="mut">ไม่พบ Spell ที่ค้นหา</p>'}`;
  }
  function others() {
    let h = '';
    if (m.cantrips) h += `<section><h2>Cantrip</h2><p class="mut">${m.cantrips.names.join(' และ ')} เปลี่ยนได้ ${m.cantrips.max} บทต่อ Long Rest</p>${m.cantrips.rows.map((x, i) => pickRow('cantrips', i, `บทที่ ${i + 1}`, m.cantrips.pick.map(y => y.name), p.cantrips[i], x.name)).join('')}</section>`;
    if (m.mastery) h += `<section><h2>Weapon Mastery</h2><p class="mut">${m.mastery.max === Infinity ? 'เปลี่ยนได้ทั้งหมดต่อ Long Rest' : `เปลี่ยนได้ ${m.mastery.max} อย่างต่อ Long Rest`}</p>${m.mastery.rows.map((x, i) => pickRow('mastery', i, m.mastery.pick.find(w => norm(w.name) === norm(p.mastery[i]))?.mastery || `อย่างที่ ${i + 1}`, m.mastery.pick.map(w => w.name), p.mastery[i], x.name)).join('')}</section>`;
    if (m.forms) h += `<section><h2>Wild Shape</h2><p class="mut">เปลี่ยนได้ 1 ร่างต่อ Long Rest</p>${m.forms.rows.map((x, i) => { const b = m.forms.pick.find(y => norm(y.name) === norm(p.forms[i])); return `<div class="withinf">${pickRow('forms', i, b ? 'CR ' + crText(crNum(b.cr)) : 'ร่าง', m.forms.pick.map(y => y.name), p.forms[i], x.name)}<button class="inf" data-beast="${esc(p.forms[i])}" aria-label="รายละเอียด ${esc(p.forms[i])}">?</button></div>`; }).join('')}</section>`;
    m.choices.forEach((c, i) => { h += `<section><h2>${esc(c.label)}</h2><p class="mut">${c.pool ? 'แลกได้ 1 อย่างต่อ Long Rest' : c.when === 'short' ? 'เปลี่ยนได้ทุก Short หรือ Long Rest' : 'เปลี่ยนได้ทุก Long Rest'}</p>${c.pool ? c.rows.map((x, j) => pickRow('choice', `${i}.${j}`, `อย่างที่ ${j + 1}`, c.pool, p.choice[i][j], x.text.replace(/^[^:]+:\s*/, ''))).join('') : pickRow('choice', i, 'ตัวเลือก', c.options, p.choice[i], c.now)}</section>`; });
    if (m.manual.length) h += `<section><h2>แก้ใน Sheet เอง</h2><p>เปลี่ยนตอน Rest ได้เหมือนกัน แต่เว็บยังแก้ให้ไม่ได้</p><ul>${[...new Set(m.manual)].map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
    return h;
  }
  const line = d => `<li><small>${esc(d.kind)}</small> ${d.del && !d.add ? 'เอาออก ' : d.add && !d.del ? 'เพิ่ม ' : ''}${d.del ? `<s>${esc(d.del)}</s>` : ''}${d.del && d.add ? ' → ' : ''}${d.add ? `<b>${esc(d.add)}</b>` : ''}</li>`;
  const plan = () => restPlan(db, s, m, p);
  function bar() {
    const x = plan(), e = box.querySelector('#rb'); dirty = x.changes.length > 0;
    e.innerHTML = x.diff.length ? `<div><b>เปลี่ยน ${x.diff.length} รายการ</b>${x.stop.length ? `<p class="err">${esc(x.stop[0])}</p>` : x.warn.length ? `<p class="wrn">⚠ ${esc(x.warn[0])}${x.warn.length > 1 ? ` และอีก ${x.warn.length - 1} ข้อ` : ''}</p>` : ''}</div><button data-r="reset">คืนค่าเดิม</button><button class="main" data-r="review"${x.stop.length ? ' disabled' : ''}>ตรวจและบันทึก</button>` : '';
    e.hidden = !x.diff.length;
  }
  function draw() {
    const y = scrollY, none = !m.spells && !m.cantrips && !m.mastery && !m.forms && !m.choices.length;
    box.innerHTML = `${canSave ? '' : `<section class="link"><h2>ลองเลือกได้ แต่ยังบันทึกไม่ได้</h2><p>${!r.char.can ? 'ตัวละครนี้เป็นของคนอื่น' : !r.live ? 'ช่วง Beta ยังไม่เปิดให้แก้ Sheet ของตัวละครจริง' : 'แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน'}</p></section>`}
    ${!m.known ? '<section class="link warn"><h2>อ่าน Class ไม่ออก</h2><p>ช่อง Class & Level ใน Sheet ต้องมีชื่อ Class และเลข Level เช่น Life Cleric 5</p></section>' : none && !m.manual.length ? `<section class="empty"><h2>ไม่มีอะไรให้เปลี่ยนตอน Rest</h2><p>${m.casters.length ? 'Class นี้เปลี่ยน Spell ได้ตอนขึ้น Level เท่านั้น' : 'Class และ Subclass นี้ไม่มีตัวเลือกที่เปลี่ยนตอน Rest'}</p></section>` : `<div class="seg" role="group" aria-label="ชนิดของ Rest"><button data-r="long" aria-pressed="${p.rest === 'long'}">Long Rest</button><button data-r="short" aria-pressed="${p.rest === 'short'}">Short Rest</button></div>
    ${m.multi ? '<p class="mut">ตัวละครหลาย Class: จำนวน Spell รวมทุก Class ส่วน Spell ของ Class ที่เปลี่ยนตอนขึ้น Level เท่านั้นถูกล็อกไว้</p>' : ''}<div class="cols"><div>${spells()}</div><div>${others()}</div></div>`}<div id="rb" class="rbar" hidden></div>`;
    results(); bar(); scrollTo(0, y);
  }
  const dlg = document.querySelector('#dlg');
  const info = (t, body) => { dlg.innerHTML = `<h2>${esc(t)}</h2><pre>${esc(body)}</pre><p class="end"><button data-close>ปิด</button></p>`; dlg.showModal(); };
  function review() {
    const x = plan(); if (!x.changes.length || x.stop.length) return;
    dlg.innerHTML = `<h2>ตรวจก่อนบันทึก</h2><ul class="diff">${x.diff.map(line).join('')}</ul>${x.warn.length ? `<div class="wbox"><b>เกินกฎ</b><ul>${x.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p>บันทึกต่อได้ถ้าพักมาหลายครั้งหรือ DM อนุญาตแล้ว</p></div>` : ''}<p class="err" id="se" role="alert"></p><p class="end"><button data-close>กลับไปแก้</button><button class="main" id="sv"${canSave ? '' : ' disabled'}>บันทึกลง Sheet</button></p>`;
    dlg.showModal();
    dlg.querySelector('#sv').onclick = async ev => {
      if (busy) return; busy = true; ev.target.disabled = true; ev.target.textContent = 'กำลังบันทึก…';
      try { const n = await call('POST', path + '/save', { kind: 'rest', changes: x.changes }); dirty = false; dlg.close(); done({ ...r, ...n }, x.diff); } catch (e) {
        dlg.querySelector('#se').textContent = e.message + (e.code === 'network' ? ' ตรวจใน Sheet ก่อนกดซ้ำ เพราะอาจบันทึกไปแล้ว' : ''); ev.target.disabled = e.code === 'changed'; ev.target.textContent = 'บันทึกลง Sheet';
      } busy = false;
    };
  }
  box.onclick = e => {
    const t = e.target.closest('[data-tog]')?.dataset.tog, i = e.target.closest('[data-inf]')?.dataset.inf, b = e.target.closest('[data-beast]')?.dataset.beast, a = e.target.closest('[data-r]')?.dataset.r;
    if (t) { p.on.has(t) ? p.on.delete(t) : p.on.add(t); const q = document.activeElement?.id; draw(); if (q) box.querySelector('#' + q)?.focus(); else box.querySelector(`[data-tog="${t}"]`)?.focus({ preventScroll: true }); }
    if (i) { const x = db.spellByName.get(norm(i)); info(i, x ? spellNote(x) : 'ไม่พบ Spell นี้ในรายการของแคมเปญ'); }
    if (b) { const x = db.beasts.find(y => norm(y.name) === norm(b)); info(b, x ? beastText(x) : 'ไม่พบร่างนี้ในข้อมูล'); }
    if (a === 'long' || a === 'short') { p.rest = a; draw(); } if (a === 'reset') { p = { ...startPick(m), rest: p.rest }; draw(); } if (a === 'review') review();
  };
  box.oninput = e => { if (e.target.id === 'q') { find = e.target.value; results(); } };
  box.onchange = e => { const { k, i } = e.target.dataset; if (e.target.id === 'ql') { lvl = e.target.value; results(); } if (!k) return; if (k === 'choice' && i.includes('.')) { const [a, b] = i.split('.'); p.choice[a][b] = e.target.value; } else p[k][i] = e.target.value; draw(); box.querySelector(`[data-k="${k}"][data-i="${i}"]`)?.focus({ preventScroll: true }); };
  draw();
}
