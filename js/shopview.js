// หน้าร้านค้า: เลือกของที่ซื้อและขาย แล้วเขียนลง Inventory ทีเดียว Tally โพสต์ลง thread
import { save, SAVED, MSG } from './api.js';
import { openPicker } from './picker.js';
import { postBox } from './postbox.js';
import * as draft from './draft.js';
import { swap, land, away } from './redraw.js';
import { goodsItem, goodsHtml, ownItem, ownHtml } from './items.js';
import { itemNote } from './rules/shop.js';
import { norm } from './rules/data.js';
import { goods, good as goodAt, priced, isCrafter, customGood, listed, isMagic, MAX_CP, tradePlan, tradeText, sellInfo, stamp, total, coinText, cellOf, MAX_QTY, MAX_LINES } from './trade.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const R04 = 'https://app.notion.com/p/429924cae7f881eca351c33bd3dc83ef';
let dirty = false; export const unsaved = () => dirty && !draft.safe(); // จำไว้ในเครื่องได้ = ออกจากหน้าได้โดยไม่ต้องเตือน
addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault(); });

const name = (a, b) => a.label.localeCompare(b.label), sortsBy = cp => [{ label: 'ราคาน้อยไปมาก', by: (a, b) => cp(a) - cp(b) || name(a, b) }, { label: 'ราคามากไปน้อย', by: (a, b) => cp(b) - cp(a) || name(a, b) }, { label: 'ชื่อ A–Z', by: name }], keepBuy = {}, keepSell = {};

export function shopView(box, r, path, db) {
  const good = id => priced(goodAt(id), isCrafter(s));
  let s = r.sheet, cart = [], busy = false, last = null, sig = stamp(s), old = draft.load('shop', path, sig); dirty = false; // cart = [{ act, id, qty }]
  if (old && !old.stale && !Array.isArray(old.data)) old = null; if (old?.data) { cart = old.data.filter(l => Number.isInteger(l?.qty) && (l.act === 'buy' ? good(l.id) : s.items.some(i => cellOf(i) === l.id))); if (!cart.length) old = null; }
  const dlg = document.querySelector('#dlg'), canSave = r.char.can && r.editor && r.live;
  const own = id => s.items.find(i => cellOf(i) === id), of = act => cart.filter(l => l.act === act), nameOf = l => (l.act === 'buy' ? good(l.id).name : own(l.id).name), maxOf = l => (l.act === 'buy' ? MAX_QTY : Math.min(MAX_QTY, own(l.id).qty));
  const plan = notes => tradePlan(s, cart, notes), lineCp = l => tradePlan({ ...s, coins: {}, money: {} }, [l]).lines[0]?.cp || 0;
  const row = l => { const n = esc(nameOf(l)), unit = l.act === 'buy' ? good(l.id).cp : sellInfo(own(l.id)).cp, at = `data-act="${l.act}" data-id="${esc(l.id)}"`, max = maxOf(l);
    return `<li><div><button class="nm" data-c="info" ${at}>${n}</button><small>${l.act === 'buy' ? good(l.id).cat + ' / ' : ''}ชิ้นละ ${coinText(unit)}${l.act === 'buy' && good(l.id).full ? ` <s>${coinText(good(l.id).full)}</s>` : ''}${l.act === 'sell' ? ` / มี ${own(l.id).qty}` : ''}</small></div>
    <div class="qty"><button data-c="less" ${at} aria-label="ลด ${n}"${l.qty < 2 ? ' disabled' : ''}>−</button><input type="number" inputmode="numeric" min="1" max="${max}" value="${l.qty}" ${at} aria-label="จำนวน ${n}"><button data-c="more" ${at} aria-label="เพิ่ม ${n}"${l.qty >= max ? ' disabled' : ''}>+</button></div>
    <span class="sum">${l.act === 'buy' ? '−' : '+'}${coinText(Math.abs(lineCp(l)))}</span><button class="x" data-c="drop" ${at} aria-label="เอา ${n} ออก">✕</button></li>`; };

  function result() {
    if (!last) return '';
    const p = last.post, ok = p.ok || last.sent;
    return `<section class="link ${ok || p.code === 'test_file' ? 'okbox' : 'warn'}"><h2>✓ บันทึกลง Sheet แล้ว เงินเหลือ ${coinText(last.after)}</h2>
    ${postBox(last, r.char)}
    ${last.worn.length ? `<p class="wrn">ขาย ${esc(last.worn.join(', '))} หมดแล้ว แต่ยังอยู่ในช่องที่สวมหรือ Attack ใน Sheet เอาออกเองด้วย</p>` : ''}${last.gear ? '<p>อาวุธหรือเกราะใหม่อยู่ใน Inventory แล้ว ถ้าจะใช้ ให้เลือกในช่องที่สวมหรือ Attack ใน Sheet</p>' : ''}<p>พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่</p></section>`;
  }
  function draw() {
    const y = scrollY, p = plan(), buy = of('buy'), sell = of('sell'), sum = a => p.lines.filter(l => (l.act === 'sell') === a).reduce((n, l) => n + l.cp, 0); dirty = cart.length > 0; if (dirty) draft.keep('shop', path, sig, cart); else draft.drop('shop', path);
    const why = p.stop && MSG[p.stop].replace(' ยังไม่ได้บันทึกอะไร', '');
    swap(box, `${result()}${draft.bar(old)}${canSave ? '' : `<section class="link"><h2>ลองเลือกได้ แต่ยังบันทึกไม่ได้</h2><p>${!r.char.can ? 'ตัวละครนี้เป็นของคนอื่น' : !r.live ? 'ช่วง Beta ยังไม่เปิดให้ผู้เล่นบันทึกลง Sheet' : 'แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน'}</p></section>`}
    <div class="cols"><div><section><h2>ซื้อและขาย</h2><p class="mut">ซื้อขายได้ตอนอยู่ในเมือง ไม่ใช้ DT ร้านใน Automarath มีครบ เมืองเล็กอาจมีไม่ครบ ให้ถาม DM <a href="${R04}" target="_blank" rel="noopener">อ่านกฎที่ R04</a></p>
    <p class="two"><button class="main" data-c="buy">เลือกของที่จะซื้อ</button><button data-c="custom">พิมพ์ของเอง</button><button data-c="sell"${s.items.length ? '' : ' disabled'}>เลือกของที่จะขาย</button></p><p class="mut">ของที่ร้านไม่มีในรายการ เช่น Diamond 300 GP สำหรับร่าย Spell กด "พิมพ์ของเอง" แล้วใส่ชื่อกับราคา</p>${isCrafter(s) ? '<p class="good">Feat Crafter ลดราคาซื้อให้ 20% แล้ว</p><p class="mut">ไม่ลด Magic Item, Potion, Spell Scroll, บริการร่าย Spell และของที่ร้านรับซื้อคืนเต็มราคา เช่น อัญมณีกับ Trade Good ช่องพิมพ์ของเองให้ใส่ราคาเต็ม</p>' : ''}</section>
    ${buy.length ? `<section><h2>ซื้อ</h2><ul class="cart">${buy.map(row).join('')}</ul></section>` : ''}${sell.length ? `<section><h2>ขาย</h2><ul class="cart">${sell.map(row).join('')}</ul></section>` : ''}
    ${cart.length ? '' : '<p class="mut empty">ยังไม่ได้เลือกอะไร</p>'}</div>
    <div><section><h2>เงิน</h2><dl class="bill"><dt>มีอยู่</dt><dd>${coinText(total(s))}</dd>${buy.length ? `<dt>ซื้อ</dt><dd>${coinText(sum(false))}</dd>` : ''}${sell.length ? `<dt>ขาย</dt><dd>+${coinText(sum(true))}</dd>` : ''}<dt class="tot">คงเหลือ</dt><dd class="tot${p.after < 0 ? ' neg' : ''}">${coinText(cart.length ? p.after : total(s))}</dd></dl></section></div></div>
    ${cart.length ? `<div class="rbar"><div role="status"><b>${cart.length} รายการ</b>${why ? `<p class="err">${esc(why)}</p>` : ''}</div><button data-c="clear">ล้างรายการ</button><button class="main" data-c="review"${why ? ' disabled' : ''}>ตรวจและบันทึก</button></div>` : ''}`);
    scrollTo(0, y);
  }
  /** จำนวนที่ใส่ไว้แล้วคงเดิม ของที่ติ๊กเพิ่มเริ่มที่ 1 */
  const own_ = l => l.act === 'buy' && good(l.id)?.custom, set = (act, ids) => { const old = of(act); cart = [...cart.filter(l => l.act !== act || own_(l)), ...ids.map(id => old.find(l => l.id === id) || { act, id, qty: 1 })]; last = null; draw(); };
  function choose(act) {
    const qty = id => of(act).find(l => l.id === id)?.qty || 1, sum = ids => coinText(ids.reduce((n, id) => n + Math.abs(lineCp({ act, id, qty: qty(id) })), 0));
    if (act === 'sell') return openPicker({ title: 'ขายของ', items: s.items.map(i => ownItem(db, i)), multi: true, selected: of(act).map(l => l.id), pickText: 'ขายชิ้นนี้', foot: ids => 'รวม ' + sum(ids), detail: i => ownHtml(db, i.data), sorts: [{ label: 'ตามลำดับใน Sheet' }, ...sortsBy(i => sellInfo(i.data).cp || 0)], keep: keepSell, done: ids => set(act, ids) });
    const have = total(s) + cart.filter(l => l.act === 'sell' || own_(l)).reduce((n, l) => n + lineCp(l), 0), items = goods().map(x => { const e = priced(x, isCrafter(s)), i = goodsItem(db, e); return { ...i, f: { เงินพอซื้อ: e.cp <= have ? 'ใช่' : 'ไม่ใช่', ...i.f } }; }).sort((a, b) => a.rank - b.rank || a.lv - b.lv || a.label.localeCompare(b.label));
    openPicker({ title: `ซื้อของ มีเงิน ${coinText(have)}`, items, multi: true, selected: of(act).filter(l => !own_(l)).map(l => l.id), pickText: 'เพิ่มลงรายการ', foot: ids => 'รวม ' + sum(ids), detail: i => goodsHtml(db, i.data), sorts: [{ label: 'ตามหมวด' }, ...sortsBy(i => i.data.cp)], range: { label: 'ราคา (GP)', of: i => i.data.cp / 100 }, keep: keepBuy, done: ids => set(act, ids) });
  }
  /** Material ที่มีราคาของ Spell ใน Sheet: กดแล้วเติมชื่อกับราคาให้ */
  function materials() {
    const out = new Map();
    for (const x of s.spells) {
      const sp = db.spellByName.get(norm(x.name)), m = sp?.components?.m; if (!(m?.cost >= 1000)) continue; const t = String(m.text || ''), one = (t.match(/worth/gi) || []).length === 1 ? t.split(/,?\s+worth/i)[0].replace(/^(an?|the|some)\s+/i, '').trim() : '';
      const n = one && one.length <= 40 && !/,| or /.test(one) ? one[0].toUpperCase() + one.slice(1) : `Material ของ ${sp.name}`, k = n + m.cost; if (out.has(k)) out.get(k).for.push(sp.name); else out.set(k, { name: n, cp: m.cost, for: [sp.name] });
    }
    return [...out.values()].sort((a, b) => a.cp - b.cp || a.name.localeCompare(b.name));
  }
  function custom() {
    const M = materials(), $ = q => dlg.querySelector(q);
    dlg.innerHTML = `<h2>พิมพ์ของเอง</h2><p class="mut">สำหรับของที่ร้านไม่มีในรายการ เช่น Material ของ Spell หรือของที่ตกลงกับ DM ไว้ ใช้ราคาตามหนังสือหรือราคาที่ DM บอก Tally จะบอกในโพสต์ว่าพิมพ์เอง</p>
    ${M.length ? `<h4>Material ของ Spell ใน Sheet</h4><ul class="chips">${M.map((m, i) => `<li><button type="button" class="nm" data-mat="${i}"><b>${esc(m.name)} ${coinText(m.cp)}</b><small>${esc(m.for.slice(0, 2).join(', '))}${m.for.length > 2 ? ' ฯลฯ' : ''}</small></button></li>`).join('')}</ul>` : ''}
    <form class="own" novalidate><label class="w">ชื่อของ<input id="on" maxlength="60" autocomplete="off" placeholder="เช่น Diamond"></label><label>ราคาต่อชิ้น<input id="op" type="number" inputmode="decimal" min="0" step="any" placeholder="300"></label><label>หน่วย<select id="ou"><option value="100">GP</option><option value="10">SP</option><option value="1">CP</option><option value="1000">PP</option></select></label><label>จำนวน<input id="oq" type="number" inputmode="numeric" min="1" max="${MAX_QTY}" value="1"></label><label>น้ำหนัก (lb.)<input id="ow" type="number" inputmode="decimal" min="0" step="any" placeholder="ไม่ใส่ก็ได้"></label></form>
    <p class="wrn" id="om" hidden>ชื่อนี้เป็น Magic Item ซึ่งร้านค้าไม่ขายตาม R04 ซื้อได้เฉพาะที่ DM อนุญาต</p><p class="err" id="oe" role="alert"></p><p class="end"><button type="button" data-close>ยกเลิก</button><button type="button" class="main" id="oa">เพิ่มลงรายการ</button></p>`;
    dlg.showModal(); $('#on').focus();
    const warn = () => { $('#om').hidden = !isMagic($('#on').value.trim()); };
    const add = () => {
      const cp = Math.round(Number($('#op').value) * Number($('#ou').value)), q = Math.floor(Number($('#oq').value)), g = customGood($('#on').value, cp, $('#ow').value), say = t => { $('#oe').textContent = t; };
      if (!$('#on').value.trim()) return say('ใส่ชื่อของก่อน'); if (!(cp >= 1)) return say('ใส่ราคาต่อชิ้นก่อน'); if (cp > MAX_CP) return say('ราคาสูงเกินไป'); if (!g) return say('ใช้ชื่อหรือน้ำหนักนี้ไม่ได้'); if (g.cp < listed(g.name)) return say(`${g.name} มีราคาในหนังสืออยู่แล้ว ${coinText(listed(g.name))} เลือกจากรายการของร้าน หรือใส่ราคาตั้งแต่ราคานี้ขึ้นไป`); if (!(q >= 1 && q <= MAX_QTY)) return say(`จำนวนต้องอยู่ระหว่าง 1 ถึง ${MAX_QTY}`);
      const l = cart.find(x => x.act === 'buy' && x.id === g.id); if (l) l.qty = Math.min(MAX_QTY, l.qty + q); else cart.push({ act: 'buy', id: g.id, qty: q }); last = null; dlg.close(); draw();
    };
    dlg.querySelectorAll('[data-mat]').forEach(b => { b.onclick = () => { const m = M[b.dataset.mat]; $('#on').value = m.name; $('#op').value = m.cp / 100; $('#ou').value = '100'; $('#oe').textContent = ''; warn(); $('#oq').focus(); }; });
    $('form.own').oninput = () => { $('#oe').textContent = ''; }; $('#on').oninput = warn; $('#oa').onclick = add; $('form.own').onsubmit = e => { e.preventDefault(); add(); }; $('form.own').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  }
  function review() {
    const notes = Object.fromEntries(plan().fresh.map(n => [n, itemNote(db, n) || ''])), p = plan(notes), log = cart.map(l => ({ ...l })), post = !!r.char.thread, over = cart.length > MAX_LINES; if (p.stop || over) return;
    dlg.innerHTML = `<h2>ตรวจก่อนบันทึก</h2><p class="mut">${post ? 'Tally จะโพสต์ข้อความนี้ลง thread ของตัวละคร' : 'ไฟล์ทดสอบ เขียนลง Sheet แต่ไม่โพสต์ลง Discord'}</p>${postBox.look(tradeText(s.name, p))}<p class="err" id="se" role="alert"></p><p class="end"><button data-close>กลับไปแก้</button><button class="main" id="sv"${canSave ? '' : ' disabled'}>${post ? 'บันทึกและโพสต์' : 'บันทึกลง Sheet'}</button></p>`;
    dlg.showModal();
    dlg.querySelector('#sv').onclick = async ev => {
      if (busy) return; busy = true; const b = ev.target; b.disabled = true; b.dataset.busy = ''; b.textContent = 'กำลังบันทึก…';
      try {
        const n = await save(path, { kind: 'trade', log, stamp: stamp(s), notes }), worn = [...s.gear, ...s.attacks.map(a => a.name)].map(x => x.toLowerCase());
        last = { post: n.post, after: p.after, worn: p.gone.filter(g => worn.includes(g.toLowerCase())), gear: log.some(l => l.act === 'buy' && /^(อาวุธ|ปืน|เกราะ)/.test(l.id)) }; cart = []; dirty = false; draft.drop('shop', path); old = null; if (away(box, '✓ บันทึกลง Sheet แล้ว')) return; dlg.close();
        if (!n.sheet) { box.innerHTML = result() + SAVED; return; }
        r = { ...r, sheet: n.sheet }; s = n.sheet; sig = stamp(s); draw(); scrollTo(0, 0); land(box.querySelector('h2'));
      } catch (e) {
        if (!e.code) console.error(e); delete b.dataset.busy; if (away(box, 'บันทึกไม่สำเร็จ: ' + e.message)) return; dlg.querySelector('#se').textContent = e.message + (e.code === 'network' ? ' ตรวจใน Sheet และ thread ก่อนกดซ้ำ เพราะอาจบันทึกไปแล้ว' : ''); draft.relog(e, dlg.querySelector('#se')); b.disabled = e.code === 'changed'; b.textContent = post ? 'บันทึกและโพสต์' : 'บันทึกลง Sheet';
      } finally { busy = false; }
    };
  }
  const line = e => cart.find(l => l.act === e.dataset.act && l.id === e.dataset.id);
  box.onclick = async e => {
    if (await postBox.click(e, last, box)) { draw(); return; }
    const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c, l = line(b);
    if (c === 'custom') custom(); if (c === 'buy' || c === 'sell') choose(c); if (c === 'review') review(); if (c === 'clear') { cart = []; old = null; draw(); }
    if (c === 'drop') { cart = cart.filter(x => x !== l); draw(); }
    if (c === 'less' || c === 'more') { l.qty = Math.max(1, Math.min(maxOf(l), l.qty + (c === 'more' ? 1 : -1))); draw(); [...box.querySelectorAll(`[data-c=${c}]`)].find(x => x.dataset.id === l.id && x.dataset.act === l.act)?.focus({ preventScroll: true }); }
    if (c === 'info') { dlg.innerHTML = `${l.act === 'buy' ? goodsHtml(db, good(l.id)) : ownHtml(db, own(l.id))}<p class="end"><button data-close>ปิด</button></p>`; dlg.showModal(); dlg.scrollTop = 0; }
  };
  box.onchange = e => { const l = e.target.dataset.id && line(e.target); if (!l) return; l.qty = Math.max(1, Math.min(maxOf(l), Math.floor(Number(e.target.value)) || 1)); draw(); };
  draw();
}
