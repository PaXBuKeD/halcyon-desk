// หน้า Rest: เตรียม Spell และเปลี่ยนตัวเลือก แล้วเขียนลง Sheet
import { save, SAVED } from './api.js';
import { restModel, startPick, restPlan } from './rest.js';
import { stateOf, markAlways } from './levelup.js';
import { loadAll, norm } from './rules/data.js';
import { crNum, crText } from './rules/wildshape.js';
import { loadCompanions } from './statblock.js';
import { openPicker } from './picker.js';
import * as draft from './draft.js';
import { swap, away } from './redraw.js';
import { spellItem, spellHtml, weaponItem, weaponHtml, beastItem, beastHtml, optionItem, optionHtml, choiceHtml } from './items.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let db = null, loading = null;
/** เน็ตค้าง: ไม่มีอะไรคืบหน้าเกิน 45 วินาที = เลิกรอ ให้กดลองใหม่ได้ */
const stalled = f => new Promise((yes, no) => { let t; const tick = () => { clearTimeout(t); t = setTimeout(() => no(new Error('stalled')), 45e3); }; tick(); f(tick).then(yes, no).finally(() => clearTimeout(t)); });
/** โหลดข้อมูลกฎครั้งแรก (เก็บในเบราว์เซอร์ 7 วัน) */
export function rules(onStep) {
  if (db) return Promise.resolve(db);
  loading = loading || stalled(tick => fetch(new URL('./rules/campaign.json?v=82', import.meta.url)).then(r => r.json()).then(c => loadAll(c, (n, all) => { tick(); onStep?.(Math.min(99, Math.round(n / all * 100))); })).then(loadCompanions)).then(d => (db = d));
  loading.catch(() => { loading = null; }); return loading;
}

let dirty = false; export const unsaved = () => dirty && !draft.safe(); // จำไว้ในเครื่องได้ = ออกจากหน้าได้โดยไม่ต้องเตือน
addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault(); });

export function restView(box, r, path, done) {
  dirty = false;
  const now = stateOf(db, r.sheet); let s = markAlways(r.sheet, now.always), m = restModel(db, s, now.d, now.st.speciesAsk), p = startPick(m), busy = false, sig = draft.sigOf(r.sheet), old = draft.load('rest', path, sig);
  const pack = () => ({ ...p, on: [...p.on], fill: [...p.fill] }), first = JSON.stringify({ ...pack(), rest: '' });
  if (old?.data) try { p = { ...p, ...old.data, on: new Set(old.data.on), fill: new Set(old.data.fill) }; restPlan(db, s, m, p); } catch (e) { console.error(e); draft.drop('rest', path); old = null; p = startPick(m); }
  const canSave = r.char.can && r.editor && r.live;
  const same = (a, b) => norm(a) === norm(b), bare = t => t.replace(/^[^:]+:\s*/, '');
  const pickRow = (k, i, label, now, was, sub) => `<div class="pick${same(now, was) ? '' : ' ch'}"><span>${esc(label)}</span><button data-pick="${k}" data-i="${i}"><b>${esc(now || 'ยังไม่ได้เลือก')}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<em>เปลี่ยน</em></button></div>`;
  const chip = (x, on, more) => `<li class="${on ? 'on' : ''}${more.cls || ''}">${more.lock ? `<span class="nm">${esc(x)}</span>` : `<button class="nm" data-tog="${esc(norm(x))}" aria-pressed="${on}">${esc(x)}</button>`}<button class="inf" data-inf="${esc(x)}" aria-label="อ่านคำอธิบาย ${esc(x)}">?</button></li>`;

  function spells() {
    const S = m.spells; if (!S) return '';
    const had = new Map(S.rows.map(x => [norm(x.name), x])), added = [...p.on].filter(k => !had.has(k)).map(k => db.spellByName.get(k)).filter(Boolean);
    const n = p.on.size, lvls = [...new Set([...S.rows, ...S.always].map(x => x.lv).concat(added.map(x => x.level)))].sort((a, b) => a - b);
    return `<section><h2>Spell ที่เตรียม <span class="count${n > S.limit ? ' over' : ''}">${n} / ${S.limit}</span></h2><p class="mut">${S.book && !S.lister ? 'เลือกจาก Spellbook ใน Sheet' : S.one ? 'เปลี่ยนได้ 1 บทต่อ Long Rest' : 'กดชื่อเพื่อเอาออก หรือเปิดหน้าต่างเลือกเพื่อค้นหาและอ่านคำอธิบาย'}${S.always.length ? ' ชื่อที่มี ★ ได้จาก Feature เตรียมไว้ตลอดและไม่นับจำนวน' : ''}</p><button class="main" data-pick="spells">ค้นหาและเลือก Spell</button>
    ${lvls.map(l => `<h3>Level ${l}</h3><ul class="chips">${S.always.filter(x => x.lv === l).map(x => chip(x.name, true, { lock: 1, cls: ' star' })).join('')}${S.rows.filter(x => x.lv === l).map(x => { const on = p.on.has(norm(x.name)); return chip(x.name, on, { lock: x.locked, cls: on !== x.on && !x.locked ? ' ch' : '' }); }).join('')}${added.filter(x => x.level === l).map(x => chip(x.name, true, { cls: ' ch' })).join('')}</ul>`).join('')}</section>`;
  }
  function others() {
    let h = '';
    if (m.cantrips) h += `<section><h2>Cantrip</h2><p class="mut">${m.cantrips.names.join(' และ ')} เปลี่ยนได้ ${m.cantrips.max} บทต่อ Long Rest</p>${m.cantrips.rows.map((x, i) => pickRow('cantrips', i, `บทที่ ${i + 1}`, p.cantrips[i], x.name)).join('')}</section>`;
    if (m.mastery) h += `<section><h2>Weapon Mastery</h2><p class="mut">${m.mastery.max === Infinity ? 'เปลี่ยนได้ทั้งหมดต่อ Long Rest' : `เปลี่ยนได้ ${m.mastery.max} อย่างต่อ Long Rest`}</p>${m.mastery.rows.map((x, i) => pickRow('mastery', i, `อย่างที่ ${i + 1}`, p.mastery[i], x.name, m.mastery.pick.find(w => same(w.name, p.mastery[i]))?.mastery)).join('')}</section>`;
    if (m.forms) h += `<section><h2>Wild Shape</h2><p class="mut">เปลี่ยนได้ 1 ร่างต่อ Long Rest</p>${m.forms.rows.map((x, i) => { const b = m.forms.pick.find(y => same(y.name, p.forms[i])); return pickRow('forms', i, `ร่างที่ ${i + 1}`, p.forms[i], x.name, b && 'CR ' + crText(crNum(b.cr))); }).join('')}</section>`;
    if (m.lacking.length) h += `<section><h2>Spell ที่ Sheet ยังไม่มี</h2><p class="mut">เผ่าหรือ Feature ให้ใช้ได้ตลอด แต่ยังไม่ได้จดไว้ใน Sheet กดชื่อเพื่อเพิ่ม ไม่นับจำนวนที่เตรียม</p><ul class="chips">${m.lacking.map(x => { const on = p.fill.has(norm(x.name)); return `<li class="${on ? 'on ch' : ''}"><button class="nm" data-fill="${esc(norm(x.name))}" aria-pressed="${on}">${on ? '' : '+ '}${esc(x.name)}</button><button class="inf" data-inf="${esc(x.name)}" aria-label="อ่านคำอธิบาย ${esc(x.name)}">?</button></li>`; }).join('')}</ul></section>`;
    if (m.gifts.length) h += `<section><h2>Spell จากเผ่าและ Feature</h2><p class="mut">เปลี่ยนได้ทุก Long Rest</p>${m.gifts.map((x, i) => pickRow('gifts', i, x.label, p.gifts[i], x.row.name)).join('')}</section>`;
    m.choices.forEach((c, i) => { h += `<section><h2>${esc(c.label)}</h2><p class="mut">${c.pool ? 'แลกได้ 1 อย่างต่อ Long Rest' : c.when === 'short' ? 'เปลี่ยนได้ทุก Short หรือ Long Rest' : 'เปลี่ยนได้ทุก Long Rest'}</p>${c.pool ? c.rows.map((x, j) => pickRow('choice', `${i}.${j}`, `อย่างที่ ${j + 1}`, p.choice[i][j], bare(x.text))).join('') : pickRow('choice', i, 'ตัวเลือก', p.choice[i], c.now)}</section>`; });
    if (m.manual.length) h += `<section><h2>แก้ใน Sheet เอง</h2><p>เปลี่ยนตอน Rest ได้เหมือนกัน แต่เว็บยังแก้ให้ไม่ได้</p><ul>${[...new Set(m.manual)].map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`;
    return h;
  }
  const line = d => `<li><small>${esc(d.kind)}</small> ${d.del && !d.add ? 'เอาออก ' : d.add && !d.del ? 'เพิ่ม ' : ''}${d.del ? `<s>${esc(d.del)}</s>` : ''}${d.del && d.add ? ' → ' : ''}${d.add ? `<b>${esc(d.add)}</b>` : ''}</li>`;
  const plan = () => restPlan(db, s, m, p);
  function bar() {
    const x = plan(), e = box.querySelector('#rb'); dirty = x.changes.length > 0; if (JSON.stringify({ ...pack(), rest: '' }) !== first) draft.keep('rest', path, sig, pack()); else draft.drop('rest', path);
    swap(e, x.diff.length ? `<div role="status"><b>เปลี่ยน ${x.diff.length} รายการ</b>${x.stop.length ? `<p class="err">${esc(x.stop[0])}</p>` : x.warn.length ? `<p class="wrn">⚠ ${esc(x.warn[0])}${x.warn.length > 1 ? ` และอีก ${x.warn.length - 1} ข้อ` : ''}</p>` : ''}</div><button data-r="reset">คืนค่าเดิม</button><button class="main" data-r="review"${x.stop.length ? ' disabled' : ''}>ตรวจและบันทึก</button>` : '');
    e.hidden = !x.diff.length;
  }
  function draw() {
    const y = scrollY, none = !m.spells && !m.cantrips && !m.mastery && !m.forms && !m.gifts.length && !m.lacking.length && !m.choices.length;
    swap(box, `${draft.bar(old)}${canSave ? '' : `<section class="link"><h2>ลองเลือกได้ แต่ยังบันทึกไม่ได้</h2><p>${!r.char.can ? 'ตัวละครนี้เป็นของคนอื่น' : !r.live ? 'ช่วง Beta ยังไม่เปิดให้ผู้เล่นบันทึกลง Sheet' : 'แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน'}</p></section>`}
    ${!m.known ? '<section class="link warn"><h2>อ่าน Class ไม่ออก</h2><p>ช่อง Class & Level ใน Sheet ต้องมีชื่อ Class และเลข Level เช่น Life Cleric 5</p></section>' : none && !m.manual.length ? `<section class="empty"><h2>ไม่มีอะไรให้เปลี่ยนตอน Rest</h2><p>${m.casters.length ? 'Class นี้เปลี่ยน Spell ได้ตอนขึ้น Level เท่านั้น' : 'Class และ Subclass นี้ไม่มีตัวเลือกที่เปลี่ยนตอน Rest'}</p></section>` : `<div class="seg" role="group" aria-label="ชนิดของ Rest"><button data-r="long" aria-pressed="${p.rest === 'long'}">Long Rest</button><button data-r="short" aria-pressed="${p.rest === 'short'}">Short Rest</button></div>
    ${m.multi ? '<p class="mut">ตัวละครหลาย Class: จำนวน Spell รวมทุก Class ส่วน Spell ของ Class ที่เปลี่ยนตอนขึ้น Level เท่านั้นถูกล็อกไว้</p>' : ''}<div class="cols"><div>${spells()}</div><div>${others()}</div></div>`}<div id="rb" class="rbar" hidden></div>`);
    bar(); scrollTo(0, y);
  }
  const dlg = document.querySelector('#dlg');
  const info = html => { dlg.innerHTML = `${html}<p class="end"><button data-close>ปิด</button></p>`; dlg.showModal(); dlg.scrollTop = 0; };
  /** เปิดหน้าต่างเลือก k = ชนิด, at = ลำดับ */
  function choose(k, at) {
    const back = () => box.querySelector(`[data-pick="${k}"]${at === undefined ? '' : `[data-i="${at}"]`}`)?.focus({ preventScroll: true });
    if (k === 'spells') {
      const S = m.spells, all = new Map();
      for (const x of S.always) { const d = db.spellByName.get(norm(x.name)); if (d) all.set(norm(x.name), spellItem(db, d, { star: 1, off: 'เตรียมไว้ตลอดจาก Feature' })); }
      for (const x of S.rows) { const id = norm(x.name), d = x.data; if (all.has(id)) continue; const lock = x.locked ? { off: 'ของ Class ที่เปลี่ยนได้ตอนขึ้น Level เท่านั้น' } : {}; all.set(id, d ? spellItem(db, d, lock) : { id, label: x.name, group: 'Level ' + x.lv, sub: 'ไม่อยู่ในรายการของแคมเปญ', ...lock }); }
      for (const d of S.pick) if (!all.has(norm(d.name))) all.set(norm(d.name), spellItem(db, d));
      const items = [...all.values()].map(i => ({ ...i, f: { เตรียมอยู่: i.star || p.on.has(i.id) ? 'ใช่' : 'ไม่ใช่', ...i.f } })).sort((a, b) => a.group.localeCompare(b.group, undefined, { numeric: true }) || a.label.localeCompare(b.label));
      return openPicker({ title: S.book && !S.lister ? 'เตรียม Spell จาก Spellbook' : 'เตรียม Spell', items, multi: true, limit: S.limit, selected: [...p.on], detail: i => (i.data ? spellHtml(db, i.data) : `<h3>${esc(i.label)}</h3><p class="mut">Spell นี้อยู่ใน Sheet แต่ไม่อยู่ในรายการของแคมเปญ</p>`), done: ids => { p.on = new Set(ids); draw(); back(); } });
    }
    const [a, b] = String(at).split('.').map(Number), one = (title, items, now, detail, set) => openPicker({ title, items: items.map(i => (i.off && i.id === norm(now) ? { ...i, off: '' } : i)), selected: [norm(now)], detail, done: ([id]) => { const i = items.find(x => x.id === id); if (i) { set(i); draw(); } back(); } });
    const taken = (list, i, why) => x => (list.some((n, j) => j !== i && same(n, x)) ? { off: why } : {});
    if (k === 'cantrips') { const own = taken([...p.cantrips, ...s.spells.filter(x => x.lv === 0 && !m.cantrips.rows.includes(x)).map(x => x.name)], a, 'มีอยู่แล้ว'); return one('เลือก Cantrip', m.cantrips.pick.map(d => spellItem(db, d, { group: '', ...own(d.name) })), p.cantrips[a], i => spellHtml(db, i.data), i => { p.cantrips[a] = i.data.name; }); }
    if (k === 'gifts') { const G = m.gifts[a], own = taken([...p.gifts, ...s.spells.filter(x => x !== G.row).map(x => x.name)], a, 'มีอยู่แล้ว'); return one(G.label, G.pick.map(d => spellItem(db, d, { ...(G.pick.every(x => !x.level) ? { group: '' } : {}), ...own(d.name) })), p.gifts[a], i => spellHtml(db, i.data), i => { p.gifts[a] = i.data.name; }); }
    if (k === 'mastery') { const own = taken(p.mastery, a, 'เลือกไว้แล้ว'); return one('เลือก Weapon Mastery', m.mastery.pick.map(w => weaponItem(db, w, own(w.name))), p.mastery[a], i => weaponHtml(db, i.data), i => { p.mastery[a] = i.data.name; }); }
    if (k === 'forms') { const own = taken(p.forms, a, 'เลือกไว้แล้ว'); return one('เลือกร่าง Wild Shape', m.forms.pick.map(w => beastItem(db, w, own(w.name))), p.forms[a], i => beastHtml(i.data), i => { p.forms[a] = i.data.name; }); }
    const c = m.choices[a];
    if (c.pool) { const own = taken(p.choice[a], b, 'เลือกไว้แล้ว'); return one(c.label, c.pool.map(n => optionItem(db, n, own(n))), p.choice[a][b], i => optionHtml(db, i.data), i => { p.choice[a][b] = i.data; }); }
    return one(c.label, c.options.map(v => ({ id: norm(v), label: v, data: v })), p.choice[a], i => choiceHtml(db, c, i.data, s), i => { p.choice[a] = i.data; });
  }
  function review() {
    const x = plan(); if (!x.changes.length || x.stop.length) return;
    dlg.innerHTML = `<h2>ตรวจก่อนบันทึก</h2><ul class="diff">${x.diff.map(line).join('')}</ul>${x.warn.length ? `<div class="wbox"><b>เกินกฎ</b><ul>${x.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p>บันทึกต่อได้ถ้าพักมาหลายครั้งหรือ DM อนุญาตแล้ว</p></div>` : ''}<p class="err" id="se" role="alert"></p><p class="end"><button data-close>กลับไปแก้</button><button class="main" id="sv"${canSave ? '' : ' disabled'}>บันทึกลง Sheet</button></p>`;
    dlg.showModal();
    dlg.querySelector('#sv').onclick = async ev => {
      if (busy) return; busy = true; ev.target.disabled = true; ev.target.dataset.busy = ''; ev.target.textContent = 'กำลังบันทึก…';
      try { const n = await save(path, { kind: 'rest', changes: x.changes }); dirty = false; draft.drop('rest', path); if (away(box, '✓ บันทึกลง Sheet แล้ว')) return; dlg.close(); if (!n.sheet) { box.innerHTML = SAVED; return; } done({ ...r, ...n }, x.diff); } catch (e) {
        if (!e.code) console.error(e); delete ev.target.dataset.busy; if (away(box, 'บันทึกไม่สำเร็จ: ' + e.message)) { busy = false; return; } dlg.querySelector('#se').textContent = e.message + (e.code === 'network' ? ' ตรวจใน Sheet ก่อนกดซ้ำ เพราะอาจบันทึกไปแล้ว' : ''); draft.relog(e, dlg.querySelector('#se')); ev.target.disabled = e.code === 'changed'; ev.target.textContent = 'บันทึกลง Sheet';
      } busy = false;
    };
  }
  box.onclick = e => {
    const g = e.target.closest('[data-tog]')?.dataset.tog, i = e.target.closest('[data-inf]')?.dataset.inf, k = e.target.closest('[data-pick]'), a = e.target.closest('[data-r]')?.dataset.r;
    if (g) { p.on.has(g) ? p.on.delete(g) : p.on.add(g); draw(); box.querySelector(`[data-tog="${g}"]`)?.focus({ preventScroll: true }); }
    const f = e.target.closest('[data-fill]')?.dataset.fill; if (f) { p.fill.has(f) ? p.fill.delete(f) : p.fill.add(f); draw(); box.querySelector(`[data-fill="${f}"]`)?.focus({ preventScroll: true }); }
    if (i) info(spellHtml(db, db.spellByName.get(norm(i)))); if (k) choose(k.dataset.pick, k.dataset.i);
    if (a === 'long' || a === 'short') { p.rest = a; draw(); } if (a === 'reset') { p = { ...startPick(m), rest: p.rest }; old = null; draw(); } if (a === 'review') review();
  };
  draw();
}
