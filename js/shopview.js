// หน้าร้านค้า: เลือกของที่ซื้อและขาย แล้วเขียนลง Inventory ทีเดียว Tally โพสต์ลง thread
import { call, MSG } from './api.js';
import { openPicker } from './picker.js';
import { goodsItem, goodsHtml, ownItem, ownHtml } from './items.js';
import { itemNote } from './rules/shop.js';
import { goods, good, tradePlan, tradeText, sellInfo, stamp, total, coinText, cellOf, MAX_QTY, MAX_LINES } from './trade.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const R04 = 'https://app.notion.com/p/429924cae7f881eca351c33bd3dc83ef';
/** ตัวอย่างโพสต์แบบที่เห็นใน Discord */
const look = t => `<div class="post">${esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^_(.+)_$/gm, '<i>$1</i>')}</div>`;
let dirty = false; export const unsaved = () => dirty;
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

const name = (a, b) => a.label.localeCompare(b.label), sortsBy = cp => [{ label: 'ราคาน้อยไปมาก', by: (a, b) => cp(a) - cp(b) || name(a, b) }, { label: 'ราคามากไปน้อย', by: (a, b) => cp(b) - cp(a) || name(a, b) }, { label: 'ชื่อ A–Z', by: name }], keepBuy = {}, keepSell = {};

export function shopView(box, r, path, db) {
  let s = r.sheet, cart = [], busy = false, last = null; dirty = false; // cart = [{ act, id, qty }]
  const dlg = document.querySelector('#dlg'), canSave = r.char.can && r.editor && r.live;
  const own = id => s.items.find(i => cellOf(i) === id), of = act => cart.filter(l => l.act === act), nameOf = l => (l.act === 'buy' ? good(l.id).name : own(l.id).name), maxOf = l => (l.act === 'buy' ? MAX_QTY : Math.min(MAX_QTY, own(l.id).qty));
  const plan = notes => tradePlan(s, cart, notes), lineCp = l => tradePlan({ ...s, coins: {}, money: {} }, [l]).lines[0]?.cp || 0;
  const row = l => { const n = esc(nameOf(l)), unit = l.act === 'buy' ? good(l.id).cp : sellInfo(own(l.id)).cp, at = `data-act="${l.act}" data-id="${esc(l.id)}"`, max = maxOf(l);
    return `<li><div><button class="nm" data-c="info" ${at}>${n}</button><small>${l.act === 'buy' ? good(l.id).cat + ' / ' : ''}ชิ้นละ ${coinText(unit)}${l.act === 'sell' ? ` / มี ${own(l.id).qty}` : ''}</small></div>
    <div class="qty"><button data-c="less" ${at} aria-label="ลด ${n}"${l.qty < 2 ? ' disabled' : ''}>−</button><input type="number" inputmode="numeric" min="1" max="${max}" value="${l.qty}" ${at} aria-label="จำนวน ${n}"><button data-c="more" ${at} aria-label="เพิ่ม ${n}"${l.qty >= max ? ' disabled' : ''}>+</button></div>
    <span class="sum">${l.act === 'buy' ? '−' : '+'}${coinText(Math.abs(lineCp(l)))}</span><button class="x" data-c="drop" ${at} aria-label="เอา ${n} ออก">✕</button></li>`; };

  function result() {
    if (!last) return '';
    const p = last.post, ok = p.ok || last.sent;
    return `<section class="link ${ok || p.code === 'test_file' ? 'okbox' : 'warn'}"><h2>✓ บันทึกลง Sheet แล้ว เงินเหลือ ${coinText(last.after)}</h2>
    <p>${ok ? '✓ Tally โพสต์ลง thread แล้ว' : p.code === 'test_file' ? 'ไฟล์ทดสอบไม่โพสต์ลง Discord ถ้าเป็นตัวละครจริง Tally จะโพสต์แบบนี้' : `Tally ยังไม่ได้โพสต์: ${esc(MSG[p.code] || MSG.post_failed)}`}${r.char.threadUrl && ok ? ` <a href="${esc(r.char.threadUrl)}" target="_blank" rel="noopener">เปิด thread</a>` : ''}</p>
    ${ok ? '' : `${look(p.text)}${p.code === 'test_file' ? '' : `<p class="two">${p.retry && p.code !== 'no_webhook' ? '<button class="main" data-c="again">ให้ Tally โพสต์อีกครั้ง</button>' : ''}<button data-c="copy">คัดลอกไปโพสต์เอง</button></p><p class="err" id="pe" role="alert"></p>`}`}
    ${last.worn.length ? `<p class="wrn">ขาย ${esc(last.worn.join(', '))} หมดแล้ว แต่ยังอยู่ในช่องที่สวมหรือ Attack ใน Sheet เอาออกเองด้วย</p>` : ''}${last.gear ? '<p>อาวุธหรือเกราะใหม่อยู่ใน Inventory แล้ว ถ้าจะใช้ ให้เลือกในช่องที่สวมหรือ Attack ใน Sheet</p>' : ''}<p>พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่</p></section>`;
  }
  function draw() {
    const y = scrollY, p = plan(), buy = of('buy'), sell = of('sell'), sum = a => p.lines.filter(l => (l.act === 'sell') === a).reduce((n, l) => n + l.cp, 0); dirty = cart.length > 0;
    const why = p.stop && MSG[p.stop].replace(' ยังไม่ได้บันทึกอะไร', '');
    box.innerHTML = `${result()}${canSave ? '' : `<section class="link"><h2>ลองเลือกได้ แต่ยังบันทึกไม่ได้</h2><p>${!r.char.can ? 'ตัวละครนี้เป็นของคนอื่น' : !r.live ? 'ช่วง Beta ยังไม่เปิดให้ผู้เล่นบันทึกลง Sheet' : 'แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน'}</p></section>`}
    <div class="cols"><div><section><h2>ซื้อและขาย</h2><p class="mut">ซื้อขายได้ตอนอยู่ในเมือง ไม่ใช้ DT ร้านใน Automarath มีครบ เมืองเล็กอาจมีไม่ครบ ให้ถาม DM <a href="${R04}" target="_blank" rel="noopener">อ่านกฎที่ R04</a></p>
    <p class="two"><button class="main" data-c="buy">เลือกของที่จะซื้อ</button><button data-c="sell"${s.items.length ? '' : ' disabled'}>เลือกของที่จะขาย</button></p></section>
    ${buy.length ? `<section><h2>ซื้อ</h2><ul class="cart">${buy.map(row).join('')}</ul></section>` : ''}${sell.length ? `<section><h2>ขาย</h2><ul class="cart">${sell.map(row).join('')}</ul></section>` : ''}
    ${cart.length ? '' : '<p class="mut empty">ยังไม่ได้เลือกอะไร</p>'}</div>
    <div><section><h2>เงิน</h2><dl class="bill"><dt>มีอยู่</dt><dd>${coinText(total(s))}</dd>${buy.length ? `<dt>ซื้อ</dt><dd>${coinText(sum(false))}</dd>` : ''}${sell.length ? `<dt>ขาย</dt><dd>+${coinText(sum(true))}</dd>` : ''}<dt class="tot">คงเหลือ</dt><dd class="tot${p.after < 0 ? ' neg' : ''}">${coinText(cart.length ? p.after : total(s))}</dd></dl></section></div></div>
    ${cart.length ? `<div class="rbar"><div><b>${cart.length} รายการ</b>${why ? `<p class="err">${esc(why)}</p>` : ''}</div><button data-c="clear">ล้างรายการ</button><button class="main" data-c="review"${why ? ' disabled' : ''}>ตรวจและบันทึก</button></div>` : ''}`;
    scrollTo(0, y);
  }
  /** จำนวนที่ใส่ไว้แล้วคงเดิม ของที่ติ๊กเพิ่มเริ่มที่ 1 */
  const set = (act, ids) => { const old = of(act); cart = [...cart.filter(l => l.act !== act), ...ids.map(id => old.find(l => l.id === id) || { act, id, qty: 1 })]; last = null; draw(); };
  function choose(act) {
    const qty = id => of(act).find(l => l.id === id)?.qty || 1, sum = ids => coinText(ids.reduce((n, id) => n + Math.abs(lineCp({ act, id, qty: qty(id) })), 0));
    if (act === 'sell') return openPicker({ title: 'ขายของ', items: s.items.map(i => ownItem(db, i)), multi: true, selected: of(act).map(l => l.id), pickText: 'ขายชิ้นนี้', foot: ids => 'รวม ' + sum(ids), detail: i => ownHtml(db, i.data), sorts: [{ label: 'ตามลำดับใน Sheet' }, ...sortsBy(i => sellInfo(i.data).cp || 0)], keep: keepSell, done: ids => set(act, ids) });
    const have = total(s) + of('sell').reduce((n, l) => n + lineCp(l), 0), items = goods().map(e => { const i = goodsItem(db, e); return { ...i, f: { เงินพอซื้อ: e.cp <= have ? 'ใช่' : 'ไม่ใช่', ...i.f } }; }).sort((a, b) => a.rank - b.rank || a.lv - b.lv || a.label.localeCompare(b.label));
    openPicker({ title: `ซื้อของ มีเงิน ${coinText(have)}`, items, multi: true, selected: of(act).map(l => l.id), pickText: 'เพิ่มลงรายการ', foot: ids => 'รวม ' + sum(ids), detail: i => goodsHtml(db, i.data), sorts: [{ label: 'ตามหมวด' }, ...sortsBy(i => i.data.cp)], range: { label: 'ราคา (GP)', of: i => i.data.cp / 100 }, keep: keepBuy, done: ids => set(act, ids) });
  }
  function review() {
    const notes = Object.fromEntries(plan().fresh.map(n => [n, itemNote(db, n) || ''])), p = plan(notes), log = cart.map(l => ({ ...l })), post = !!r.char.thread, over = cart.length > MAX_LINES; if (p.stop || over) return;
    dlg.innerHTML = `<h2>ตรวจก่อนบันทึก</h2><p class="mut">${post ? 'Tally จะโพสต์ข้อความนี้ลง thread ของตัวละคร' : 'ไฟล์ทดสอบ เขียนลง Sheet แต่ไม่โพสต์ลง Discord'}</p>${look(tradeText(s.name, p))}<p class="err" id="se" role="alert"></p><p class="end"><button data-close>กลับไปแก้</button><button class="main" id="sv"${canSave ? '' : ' disabled'}>${post ? 'บันทึกและโพสต์' : 'บันทึกลง Sheet'}</button></p>`;
    dlg.showModal();
    dlg.querySelector('#sv').onclick = async ev => {
      if (busy) return; busy = true; const b = ev.target; b.disabled = true; b.textContent = 'กำลังบันทึก…';
      try {
        const n = await call('POST', path + '/save', { kind: 'trade', log, stamp: stamp(s), notes }), worn = [...s.gear, ...s.attacks.map(a => a.name)].map(x => x.toLowerCase());
        last = { post: n.post, after: p.after, worn: p.gone.filter(g => worn.includes(g.toLowerCase())), gear: log.some(l => l.act === 'buy' && /^(อาวุธ|ปืน|เกราะ)/.test(l.id)) }; cart = []; dirty = false; dlg.close();
        if (!n.sheet) { const again = await call('GET', path).catch(() => null); if (!again?.sheet) { box.innerHTML = result() + '<p><button data-do="fresh">โหลดหน้าใหม่</button></p>'; return; } n.sheet = again.sheet; }
        r = { ...r, sheet: n.sheet }; s = n.sheet; draw(); scrollTo(0, 0);
      } catch (e) {
        if (!e.code) console.error(e); dlg.querySelector('#se').textContent = e.message + (e.code === 'network' ? ' ตรวจใน Sheet และ thread ก่อนกดซ้ำ เพราะอาจบันทึกไปแล้ว' : ''); b.disabled = e.code === 'changed'; b.textContent = post ? 'บันทึกและโพสต์' : 'บันทึกลง Sheet';
      } finally { busy = false; }
    };
  }
  const line = e => cart.find(l => l.act === e.dataset.act && l.id === e.dataset.id);
  box.onclick = async e => {
    const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c, l = line(b);
    if (c === 'buy' || c === 'sell') choose(c); if (c === 'review') review(); if (c === 'clear') { cart = []; draw(); }
    if (c === 'drop') { cart = cart.filter(x => x !== l); draw(); }
    if (c === 'less' || c === 'more') { l.qty = Math.max(1, Math.min(maxOf(l), l.qty + (c === 'more' ? 1 : -1))); draw(); [...box.querySelectorAll(`[data-c=${c}]`)].find(x => x.dataset.id === l.id && x.dataset.act === l.act)?.focus({ preventScroll: true }); }
    if (c === 'info') { dlg.innerHTML = `${l.act === 'buy' ? goodsHtml(db, good(l.id)) : ownHtml(db, own(l.id))}<p class="end"><button data-close>ปิด</button></p>`; dlg.showModal(); dlg.scrollTop = 0; }
    if (c === 'copy') { try { await navigator.clipboard.writeText(last.post.text); b.textContent = 'คัดลอกแล้ว'; } catch { b.textContent = 'คัดลอกไม่ได้ ลากเลือกข้อความเอง'; } }
    if (c === 'again') { b.disabled = true; try { await call('POST', '/post', { token: last.post.retry }); last.sent = true; draw(); } catch (x) { box.querySelector('#pe').textContent = x.message; b.disabled = x.code === 'post_expired'; } }
  };
  box.onchange = e => { const l = e.target.dataset.id && line(e.target); if (!l) return; l.qty = Math.max(1, Math.min(maxOf(l), Math.floor(Number(e.target.value)) || 1)); draw(); };
  draw();
}
