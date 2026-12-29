// หน้าอัปเวล: เลือก Class ตอบคำถามของ Level ใหม่ ดูสิ่งที่เปลี่ยน แล้วเขียนลง Sheet ทีเดียว
import { save, SAVED } from './api.js';
import { openPicker } from './picker.js';
import { renderEntries } from './rules/render.js';
import { featureNotes } from './rules/sheet.js';
import * as R from './rules/rules.js';
import { stateOf, markAlways, classChoices, addLevel, levelPlan, bare } from './levelup.js';
import { asksOf, checkAsks } from './levelasks.js';
import { levelText } from './leveltext.js';
import { plain } from './trade.js';
import { postBox } from './postbox.js';
import * as draft from './draft.js';
import { swap, land, away } from './redraw.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const R05 = 'https://app.notion.com/p/429924cae7f8812d94a1d243510e7821';
let dirty = false; export const unsaved = () => dirty && !draft.safe(); // จำไว้ในเครื่องได้ = ออกจากหน้าได้โดยไม่ต้องเตือน
addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault(); });

export function levelView(box, r, path, db) {
  let s = r.sheet, base, st = null, cls = '', dt = false, busy = false, last = null, asks = [], plan = null, old = null, sig = ''; dirty = false;
  const dlg = document.querySelector('#dlg'), canSave = r.char.can && r.editor && r.live;
  const start = () => { base = stateOf(db, s); s = markAlways(s, base.always); st = null; cls = ''; asks = []; plan = null; dt = false; };
  /** เปิดของที่เลือกค้างไว้ อ่านไม่ได้ก็เริ่มใหม่ */
  const resume = () => { sig = draft.sigOf(r.sheet); old = draft.load('level', path, sig); if (!old?.data) return; try { st = old.data.st; cls = old.data.cls; dt = !!old.data.dt && Number(s.dt) >= 10; prune(); checkAsks(asks); } catch (e) { console.error(e); draft.drop('level', path); old = null; start(); } };
  const keep = () => { if (st) draft.keep('level', path, sig, { st, cls, dt }); };
  /** คำถามบางข้อขึ้นกับคำตอบข้ออื่น จึงคิดใหม่ทุกครั้ง */
  const work = () => { asks = asksOf(db, s, base.st, base.d, st).asks; plan = levelPlan(db, s, base.st, base.d, st); };
  const setClass = c => { cls = c; st = addLevel(base.st, c); work(); draw(); };
  const nameOf = (a, id) => a.items.find(i => i.id === id)?.label || bare(id);
  const row = (a, i) => { const n = a.picked.length, full = n >= (a.min || a.count); return `<div class="ask${full ? ' ok' : a.soft ? '' : ' need'}"><div><b>${esc(a.title)}</b>${a.count > 1 ? ` <span class="count${n > a.count ? ' over' : ''}">${n} / ${a.count}</span>` : ''}${a.hint ? `<small>${esc(a.hint)}</small>` : ''}<p>${n ? a.picked.map(p => esc(nameOf(a, p))).join(', ') : `<span class="mut">${!a.items.length ? (a.prep ? 'เลือก Spell ลง Spellbook ก่อน' : 'ไม่มีรายการให้เลือก แจ้ง DM') : a.soft ? 'ไม่ได้เลือก' : 'ยังไม่ได้เลือก'}</span>`}</p></div><div class="btns">${a.soft && n ? `<button class="x" data-l="clear" data-i="${i}" aria-label="ไม่เลือก ${esc(a.title)}">✕</button>` : ''}<button data-l="ask" data-i="${i}"${a.items.length ? '' : ' disabled'}>${n ? 'เปลี่ยน' : 'เลือก'}</button></div></div>`; };

  function result() {
    if (!last) return ''; const ok = last.post.ok || last.sent;
    return `<section class="link ${ok || last.post.code === 'test_file' ? 'okbox' : 'warn'}"><h2>✓ ${esc(s.name)} เป็น Level ${s.level} แล้ว</h2><p>HP สูงสุด ${last.was ?? '–'} → ${s.hp ?? '–'}</p>${last.should != null && s.hp != null && last.should !== s.hp ? `<p class="wrn">⚠ ตามกฎ HP สูงสุดควรเป็น ${last.should} แต่สูตรใน Sheet ได้ ${s.hp} ส่วนใหญ่เป็นเพราะ Sheet ทำสำเนาไว้ก่อนอัปเดตสูตร หรือได้ HP จากสิ่งที่สูตรไม่ได้นับ เช่น Boon of Fortitude แจ้ง DM ให้ช่วยตรวจ</p>` : ''}${postBox(last, r.char)}<p>พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่ แล้วเปิด Sheet ดูอีกครั้งว่าครบ</p></section>`;
  }
  function draw() {
    const y = scrollY, d = base.d, lvl = s.level || 0; dirty = !!st; keep();
    const head = `${result()}${draft.bar(old)}${canSave ? '' : `<section class="link"><h2>ลองเลือกได้ แต่ยังบันทึกไม่ได้</h2><p>${!r.char.can ? 'ตัวละครนี้เป็นของคนอื่น' : !r.live ? 'ช่วง Beta ยังไม่เปิดให้ผู้เล่นบันทึกลง Sheet' : 'แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน'}</p></section>`}`;
    if (!d || d.level !== lvl) { swap(box, head + '<section class="link warn"><h2>อ่าน Class ไม่ออก</h2><p>ช่อง Class & Level ใน Sheet ต้องมีชื่อ Class และเลข Level ครบทุก Class เช่น Life Cleric 5</p></section>'); return; }
    if (lvl >= 20) { swap(box, head + '<section class="empty"><h2>Level 20 แล้ว</h2><p>อัปต่อไม่ได้</p></section>'); return; }
    const own = classChoices(db, d).filter(c => c.now), must = asks.filter(a => !a.soft), free = asks.filter(a => a.soft), idx = a => asks.indexOf(a), S = plan?.sum, chk = st ? checkAsks(asks) : null, stop = plan?.stop[0], enough = Number(s.dt) >= 10;
    swap(box, `${head}${base.warn.map(w => `<section class="link warn"><p>${esc(w)}</p></section>`).join('')}
    <section class="lv"><h2>Level ${lvl} → ${lvl + 1}</h2><p class="mut">เลือก Class ที่จะได้ Level นี้</p><p class="two">${own.map(c => `<button data-l="cls" data-c="${esc(c.cls)}" class="${cls === c.cls ? 'main' : ''}" aria-pressed="${cls === c.cls}">${esc(c.cls)} ${c.now} → ${c.now + 1}</button>`).join('')}<button data-l="multi" class="${cls && !own.some(c => c.cls === cls) ? 'main' : ''}">${cls && !own.some(c => c.cls === cls) ? esc(cls) + ' 1 (Multiclass)' : 'Multiclass…'}</button></p></section>
    ${!st ? '' : `<div class="cols"><div>
      ${must.length ? `<section><h2>ต้องเลือก</h2>${must.map(a => row(a, idx(a))).join('')}</section>` : '<section><h2>ต้องเลือก</h2><p class="mut">Level นี้ไม่มีอะไรต้องเลือก</p></section>'}
      ${free.length ? `<section><h2>เลือกได้ถ้าต้องการ</h2>${free.map(a => row(a, idx(a))).join('')}</section>` : ''}
    </div><div><section><h2>สิ่งที่ได้</h2><dl class="bill"><dt>HP สูงสุด</dt><dd>${S.hpWas ?? '–'} → ${S.hp ?? '–'}</dd>${S.pb ? `<dt>Proficiency Bonus</dt><dd>+${S.pb}</dd>` : ''}</dl>${S.slots ? `<h3>Spell slot</h3><p>${esc(S.slots[1])}</p>` : ''}
      ${S.features.length ? `<h3>Feature</h3><ul class="chips">${S.features.map(f => `<li class="on"><button class="nm" data-l="info" data-t="${esc(f)}">${esc(f)}</button></li>`).join('')}</ul>` : ''}${given().length ? `<h3>Spell ที่ได้จาก Feature</h3><p>${given().map(esc).join(', ')}</p>` : ''}</section>
      <section><h2>ไล่ Level ให้ทัน</h2><label class="tick"><input type="checkbox" id="dt"${dt ? ' checked' : ''}${enough ? '' : ' disabled'}><span>ใช้ 10 DT กับ Level นี้ (Catching Up)<small>${enough ? `มี ${s.dt} DT เหลือ ${s.dt - 10}` : `มี ${s.dt ?? 0} DT ไม่พอ`} <a href="${R05}" target="_blank" rel="noopener">กฎที่ R05</a></small></span></label></section></div></div>
    <div class="rbar"><div role="status"><b>${chk.need.length ? `เหลือ ${chk.need.length} ข้อ` : 'เลือกครบแล้ว'}</b>${stop ? `<p class="err">${esc(stop)}</p>` : warns(chk).length ? `<p class="wrn">⚠ ${esc(warns(chk)[0])}${warns(chk).length > 1 ? ` และอีก ${warns(chk).length - 1} ข้อ` : ''}</p>` : ''}</div><button data-l="reset">เริ่มใหม่</button><button class="main" data-l="review"${stop ? ' disabled' : ''}>ตรวจและบันทึก</button></div>`}`);
    scrollTo(0, y);
  }
  const given = () => plan.diff.filter(d => /จาก Feature$/.test(d.kind)).map(d => d.add);
  const multiWarn = () => classChoices(db, base.d).find(c => c.cls === cls)?.warn;
  const warns = chk => [...new Set([...(multiWarn() ? [multiWarn()] : []), ...plan.warn, ...chk.warn])];
  const info = html => { dlg.innerHTML = `${html}<p class="end"><button data-close>ปิด</button></p>`; dlg.showModal(); dlg.scrollTop = 0; };
  const clsHtml = c => { const cl = R.getClass(db, c), f = [1, 2, 3].flatMap(l => R.classFeaturesAt(db, cl, l).filter(x => x.data)); return `<h3>${esc(c)}</h3><p class="mut">Hit Die d${cl.hd?.faces || 8} / Ability หลัก ${esc(R.primaryText(cl))}</p>${f.map(x => `<div class="ent"><h4>Level ${x.data.level}: ${esc(x.data.name)}</h4>${renderEntries(x.data.entries)}</div>`).join('')}`; };
  function multi() { openPicker({ title: 'Multiclass: เลือก Class ใหม่', items: classChoices(db, base.d).filter(c => !c.now).map(c => ({ id: c.cls, label: c.cls, sub: 'Ability หลัก ' + R.primaryText(R.getClass(db, c.cls)), ...(c.warn ? { warn: c.warn } : {}), f: { ผ่านเงื่อนไข: c.warn ? 'ไม่ใช่' : 'ใช่' } })), selected: [], detail: i => clsHtml(i.id), done: ([c]) => c && setClass(c) }); }
  function ask(i) {
    const a = asks[i], many = a.count > 1; openPicker({ title: a.title, items: a.items, multi: many, limit: a.count, selected: a.picked, pickText: 'เลือก', detail: a.detail || (x => `<h3>${esc(x.label)}</h3>${x.sub ? `<p class="mut">${esc(x.sub)}</p>` : ''}`), done: ids => { a.set(ids); prune(); draw(); box.querySelector(`[data-l=ask][data-i="${i}"]`)?.focus({ preventScroll: true }); } });
  }
  /** คำตอบที่ใช้ไม่ได้แล้วหลังเปลี่ยนข้ออื่น เอาออก (เช่น Spell ที่ลบจาก Spellbook ยังถูกเตรียมไว้) */
  function prune() { for (let n = 0; n < 4; n++) { work(); const a = asks.find(x => x.picked.some(p => !x.items.some(i => i.id === p && (!i.off || i.star)))); if (!a) return; a.set(a.picked.filter(p => a.items.some(i => i.id === p && !i.off))); } work(); }
  /** สรุปเป็นหัวข้อสำหรับโพสต์ */
  const picks = () => { const m = new Map(); for (const d of plan.diff) { const k = (d.kind === 'Feature' && d.add ? 'Feature ใหม่' : d.kind) + (d.del ? ' ที่เอาออก' : ''); if ((d.kind === 'Feature' && d.del) || d.quiet) continue; m.set(k, [...(m.get(k) || []), d.add || d.del]); } const sub = st.levels[st.levels.length - 1].subclass; return [...(sub ? [['Subclass', [sub]]] : []), ...m]; };
  function review() {
    const chk = checkAsks(asks), w = warns(chk), post = !!r.char.thread, P = picks(), text = levelText({ name: s.name, from: s.cls, to: plan.sum.to, level: plan.sum.level, hpWas: s.hp, hp: plan.sum.hp, dt: dt ? [s.dt, s.dt - 10] : null, picks: P }, plain);
    dlg.innerHTML = `<h2>ตรวจก่อนบันทึก</h2>${chk.need.length || w.length ? `<div class="wbox">${chk.need.length ? `<b>ยังเลือกไม่ครบ</b><ul>${chk.need.map(a => `<li>${esc(a.title)}</li>`).join('')}</ul>` : ''}${w.length ? `<b>ตรวจอีกครั้ง</b><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${chk.need.length ? '<p>บันทึกต่อได้ แต่ส่วนที่ขาดต้องแก้ใน Sheet เอง</p>' : ''}</div>` : ''}<p class="mut">${post ? 'Tally จะโพสต์ข้อความนี้ลง thread ของตัวละคร' : 'ไฟล์ทดสอบ เขียนลง Sheet แต่ไม่โพสต์ลง Discord'}</p>${postBox.look(text)}<p class="err" id="se" role="alert"></p><p class="end"><button data-close>กลับไปแก้</button><button class="main" id="sv"${canSave ? '' : ' disabled'}>${post ? 'บันทึกและโพสต์' : 'บันทึกลง Sheet'}</button></p>`;
    dlg.showModal(); dlg.scrollTop = 0;
    dlg.querySelector('#sv').onclick = async ev => {
      if (busy) return; busy = true; const b = ev.target, label = b.textContent; b.disabled = true; b.dataset.busy = ''; b.textContent = 'กำลังบันทึก…';
      try {
        const was = s.hp, should = plan.sum.hp, n = await save(path, { kind: 'level', from: s.cls, changes: plan.changes, dt, picks: P, hpUp: plan.sum.hp - s.hp }); dirty = false; draft.drop('level', path); old = null; if (away(box, '✓ บันทึก Level ใหม่ลง Sheet แล้ว')) return; dlg.close();
        if (!n.sheet) { box.innerHTML = SAVED; return; }
        r = { ...r, sheet: n.sheet }; s = n.sheet; last = { post: n.post, was, should }; start(); sig = draft.sigOf(r.sheet); draw(); scrollTo(0, 0); land(box.querySelector('h2'));
      } catch (e) { if (!e.code) console.error(e); delete b.dataset.busy; if (away(box, 'บันทึกไม่สำเร็จ: ' + e.message)) return; dlg.querySelector('#se').textContent = e.message + (e.cells?.[0]?.cell ? ` (ช่อง ${e.cells[0].cell})` : '') + (e.code === 'network' ? ' ตรวจใน Sheet และ thread ก่อนกดซ้ำ เพราะอาจบันทึกไปแล้ว' : ''); draft.relog(e, dlg.querySelector('#se')); b.disabled = e.code === 'changed'; b.textContent = label; } finally { busy = false; }
    };
  }
  box.onclick = async e => {
    if (await postBox.click(e, last, box)) { draw(); return; }
    const b = e.target.closest('[data-l]'); if (!b) return; const k = b.dataset.l;
    if (k === 'cls') { if (b.dataset.c !== cls) setClass(b.dataset.c); } if (k === 'multi') multi(); if (k === 'ask') ask(+b.dataset.i); if (k === 'clear') { asks[b.dataset.i].set([]); prune(); draw(); }
    if (k === 'reset') { start(); draft.drop('level', path); old = null; draw(); } if (k === 'review') review();
    if (k === 'info') { const t = b.dataset.t, n = featureNotes(db, st, plan.d), key = x => x.toLowerCase().replace(/[^a-z0-9]/g, ''); info(`<h3>${esc(t)}</h3><pre>${esc(n[key(t)] || n[key(t.replace(/\s*\([^)]*\)$/, ''))] || 'ไม่มีคำอธิบายในข้อมูลของเว็บ ดูในหนังสือ')}</pre>`); }
  };
  box.onchange = e => { if (e.target.id === 'dt') { dt = e.target.checked; keep(); } };
  start(); resume(); draw();
}
