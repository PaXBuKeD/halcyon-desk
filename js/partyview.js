// หน้าสรุปปาร์ตี้ของ DM (#/party) จำตัวที่เลือกไว้ในเครื่อง ลิงก์มีรายชื่ออยู่ด้วย ส่งให้ DM คนอื่นเปิดได้
import { call, MSG } from './api.js';
import { swap } from './redraw.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sg = n => (n == null || n === '' ? '–' : Number(n) >= 0 ? '+' + Number(n) : String(n).replace('-', '−')), MAX = 8, KEY = 'hd_party';
const WHY = { beyond: 'ใช้ D&D Beyond เว็บนี้อ่านไม่ได้', no_link: 'ยังไม่มีลิงก์ Sheet ในทะเบียน', not_21: 'Sheet รุ่นเก่า เว็บนี้อ่านไม่ได้', no_char: 'ไม่พบในทะเบียน' };
export async function partyView(app, still, ids) {
  let on = ids, got = new Map(), find = '', busy = false, msg = ''; if (!on.length) try { on = JSON.parse(localStorage.getItem(KEY)); } catch { /* */ } if (!Array.isArray(on)) on = [];
  const { list } = await call('GET', '/chars'); if (!still()) return; const by = new Map(list.map(c => [c.thread, c])); on = [...new Set(on)].filter(x => by.has(x)).slice(0, MAX);
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(on)); } catch { /* */ } history.replaceState(null, '', '#/party' + (on.length ? '/' + on.join(',') : '')); };
  const read = async all => {
    const want = on.filter(x => all || !got.has(x)); if (!want.length) return; busy = true; msg = ''; draw();
    try { for (const c of (await call('GET', '/party?ids=' + want.join(','))).list) got.set(c.thread, c); } catch (e) { msg = e.message; } busy = false; if (!still()) return; draw(); if (!msg && on.some(x => !got.has(x) && !want.includes(x))) return read(); // เลือกเพิ่มระหว่างที่กำลังอ่าน
  };
  const cell = (k, v) => `<div><dt>${k}</dt><dd>${v == null || v === '' ? '–' : esc(v)}</dd></div>`;
  const one = id => { const c = got.get(id) || by.get(id), ok = got.has(id) && !c.problem;
    return `<article class="pc"><header><div><h2><a href="#/c/${id}">${esc(c.name || by.get(id).name)}</a></h2><p class="mut">${esc(c.cls || '')}${c.species ? ' / ' + esc(c.species) : ''}</p><p class="mut">${esc(c.player)}</p></div><button class="x" data-off="${id}" aria-label="เอา ${esc(c.name)} ออก">✕</button></header>
    ${ok ? `<dl class="stats">${cell('Level', c.level)}${cell('AC', c.ac)}${cell('HP', `${c.hpNow != null && c.hpNow !== c.hp ? c.hpNow + ' / ' : ''}${c.hp ?? '–'}${c.hpTemp ? ` +${c.hpTemp}` : ''}`)}${cell('Spell DC', c.dc)}${cell('Initiative', sg(c.init))}${cell('Speed', c.speed)}${cell('Passive Perception', c.passive)}</dl>
    <p><b>Save</b> ${c.saves.map(([k, v, p]) => `${k} ${sg(v)}${p ? '●' : ''}`).join(', ')}</p><p><b>Skill</b> Insight ${sg(c.insight)}, Investigation ${sg(c.investigation)}, Stealth ${sg(c.stealth)}</p><p><b>ภาษา</b> ${c.langs.map(esc).join(', ') || '–'}</p>${c.tools ? `<p><b>Tool</b> ${esc(c.tools)}</p>` : ''}${c.resist.length ? `<p><b>Resistance</b> ${c.resist.map(esc).join(', ')}</p>` : ''}${c.immune.length ? `<p><b>Immunity</b> ${c.immune.map(esc).join(', ')}</p>` : ''}` : `<p class="${got.has(id) ? 'wrn' : 'mut'}">${got.has(id) ? esc(WHY[c.problem] || MSG[c.problem] || 'อ่านไม่ได้') : busy ? 'กำลังอ่าน Sheet…' : 'ยังไม่ได้อ่าน'}</p>`}</article>`; };
  function sum() {
    const L = on.map(x => got.get(x)).filter(c => c && !c.problem); if (!L.length) return ''; const lv = L.map(c => c.level).filter(Number.isFinite), pp = L.filter(c => c.passive != null).sort((a, b) => b.passive - a.passive), langs = new Map(); for (const c of L) for (const l of new Set(c.langs)) langs.set(l, [...(langs.get(l) || []), c.name]);
    return `<section class="link"><h2>ทั้งปาร์ตี้</h2><p>${L.length} คน${lv.length ? ` / Level เฉลี่ย ${Math.round(lv.reduce((a, b) => a + b, 0) / lv.length * 10) / 10}` : ''}${pp.length ? ` / Passive Perception สูงสุด ${pp[0].passive} (${esc(pp[0].name)})` : ''}</p><h3>ภาษาที่มีคนพูดได้</h3><ul class="langs">${[...langs].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([l, w]) => `<li><b>${esc(l)}</b> <small>${w.length === L.length ? 'ทุกคน' : w.map(esc).join(', ')}</small></li>`).join('')}</ul></section>`;
  }
  const rows = () => { const q = find.toLowerCase(), r = list.filter(c => !on.includes(c.thread) && c.status !== 'Retired' && (!q || (c.name + c.player + c.cls).toLowerCase().includes(q))); return r.slice(0, 24).map(c => `<li><button class="nm" data-on="${c.thread}"${on.length >= MAX ? ' disabled' : ''}>+ ${esc(c.name)} <small>${esc(c.cls || '')} ${esc(c.player)}</small></button></li>`).join('') + (r.length > 24 ? `<li><span class="nm">และอีก ${r.length - 24} ตัว พิมพ์ชื่อเพื่อค้นหา</span></li>` : '') || '<li><span class="nm">ไม่พบตัวละครที่ค้นหา</span></li>'; };
  function draw() {
    swap(app, `<p class="back"><a href="#/">◀ ตัวละครทั้งหมด</a></p><h1>สรุปปาร์ตี้</h1><p class="mut">เลือกได้ไม่เกิน ${MAX} ตัว เว็บจำที่เลือกไว้ให้ ค่ามาจาก Sheet ตอนที่กดอ่าน ถ้าผู้เล่นแก้ Sheet แล้วให้กดอ่านใหม่</p>
    ${msg ? `<p class="err" role="alert">${esc(msg)}</p>` : ''}${on.length ? `<p class="two"><button data-read${busy ? ' disabled' : ''}>${busy ? 'กำลังอ่าน…' : 'อ่าน Sheet ใหม่'}</button><button data-none>เอาออกทั้งหมด</button></p>` : ''}${sum()}<div class="party">${on.map(one).join('')}</div>
    <div class="sec"><h2>เพิ่มตัวละคร <small>${on.length} / ${MAX}</small></h2><input id="pf" type="search" placeholder="ค้นหาชื่อ ผู้เล่น หรือ Class" aria-label="ค้นหาตัวละคร" value="${esc(find)}"></div><ul class="chips" id="pl">${rows()}</ul>`);
    app.querySelector('#pf').oninput = e => { find = e.target.value; app.querySelector('#pl').innerHTML = rows(); };
  }
  app.onclick = e => {
    if (!still()) { app.onclick = null; return; } const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.on && on.length < MAX) { on.push(d.on); keep(); draw(); if (!busy) read(); } if (d.off) { on = on.filter(x => x !== d.off); keep(); draw(); } if ('none' in d) { on = []; keep(); draw(); } if ('read' in d) read(true);
  };
  keep(); draw(); await read();
}
