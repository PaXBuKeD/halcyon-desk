// หน้า Rebuild: เริ่มคำขอ → แก้ใน Character Builder → เลือกของที่เก็บไว้แล้วส่ง → DM ตรวจ (หน้าเดียวกัน มีปุ่มผ่านและส่งกลับ)
import { call, MSG } from './api.js';
import { LINKS } from './config.js';
import { prefill, choices, startKeep, rebuildPlan } from './rebuild.js';
import { stamp, plain } from './trade.js';
import { rebuildText } from './rebuildtext.js';
import { postBox } from './postbox.js';
import { swap } from './redraw.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const R03 = 'https://app.notion.com/p/429924cae7f88163b733d71805b5cce0', day = t => new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
const mem = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* */ } } };
const words = (a, b) => { const l = String(a || '').split(', ').filter(Boolean), r = String(b || '').split(', ').filter(Boolean); return [l.map(x => (r.includes(x) ? esc(x) : `<del>${esc(x)}</del>`)).join(', ') || '–', r.map(x => (l.includes(x) ? esc(x) : `<ins>${esc(x)}</ins>`)).join(', ') || '–']; };
export const compare = rows => `<div class="scroll"><table class="cmp"><thead><tr><th></th><th>เดิม</th><th>ใหม่</th></tr></thead><tbody>${rows.map(r => { const [a, b] = words(r[1], r[2]); return `<tr><th scope="row">${esc(r[0])}</th><td>${a}</td><td>${b}</td></tr>`; }).join('') || '<tr><td colspan="3">ไม่มีอะไรเปลี่ยน</td></tr>'}</tbody></table></div>`;

/** desk = ลิงก์หน้าตรวจในเว็บ DM: ใส่เมื่อเปิดจาก Halcyon Desk (DM เห็นลิงก์แทนปุ่มตรวจ) ไม่ใส่ = เว็บ DM ใช้ปุ่มตรวจในหน้านี้ */
export async function rebuildView(box, r, path, db, id, me, desk = '') {
  const s = r.sheet, api = path + '/rebuild', KEY = 'halcyon-rebuild-' + id, KEEP = KEY + '-keep', dlg = document.querySelector('#dlg');
  const MSGK = KEY + '-msg'; let info = await call('GET', api), busy = false, err = '', out = false, last = null, saved = mem.get(KEEP) || {};
  const build = () => { location.href = `${LINKS.builder}?rebuild=${encodeURIComponent(id)}`; };
  const act = async (body, ok) => { if (busy) return; busy = true; err = ''; out = false; draw(); try { ok(await call('POST', api, body)); } catch (e) { if (!e.code) console.error(e); out = e.code === 'login'; err = out ? 'เข้าสู่ระบบหมดอายุแล้ว ที่กรอกไว้ยังอยู่ ล็อกอินแล้วกลับมาทำต่อได้' : e.message + (e.cells?.[0]?.cell ? ` (ช่อง ${e.cells[0].cell})` : '') + (e.code === 'network' ? ' โหลดหน้าใหม่เพื่อดูว่าส่งไปแล้วหรือยัง' : ''); } busy = false; draw(); };
  const problems = p => `${p.issues.length ? `<section class="link warn"><h2>ยังเลือกไม่ครบหรือไม่ตรงกฎ ${p.issues.length} ข้อ</h2><ul>${p.issues.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}${p.warn.length || p.check.length ? `<section class="link warn"><h2>ให้ DM ตรวจ</h2><ul>${[...p.warn, ...p.check].map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}`;
  const errBox = () => (err ? `<p class="err" role="alert">${esc(err)}${out ? ' <button class="main sm" data-do="login">เข้าสู่ระบบด้วย Discord</button>' : ''}</p>` : '');
  const sent = q => `<p class="mut">ส่งเมื่อ ${day(q.at)}${q.waive ? ' / <b class="wrn">ขอยกเว้นกฎเดือนละ 1 ครั้ง</b>' : ''}</p>${q.why ? `<p>เหตุผล: ${esc(q.why)}</p>` : ''}`;
  const KIND = { items: ['ของที่ต้องคืน', 'ของที่ผูกกับ Class หรือ Feature เดิมจะหายไปตาม R03 เว็บติ๊กให้เท่าที่รู้ ตรวจอีกรอบแล้วแก้ได้ ของที่ไม่ได้ติ๊ก เงิน และ DT อยู่ครบ'], lines: ['บรรทัดที่จดเองในรายการ Feature', 'ติ๊กบรรทัดที่จะเก็บไว้ เช่น Blessing หรือพรที่ DM ให้'], feats: ['Feat เดิมที่ไม่มีในตัวใหม่', 'ติ๊กเฉพาะที่ DM ให้ระหว่างเล่น เช่น Dark Gift'], langs: ['ภาษาเดิมที่ไม่มีในตัวใหม่', 'ติ๊กเฉพาะที่ฝึกด้วย DT หรือได้ระหว่างเล่น'], tools: ['Tool และ Proficiency เดิมที่ไม่มีในตัวใหม่', 'ติ๊กเฉพาะที่ฝึกด้วย DT หรือได้ระหว่างเล่น'], spells: ['Spell ใน Spellbook เดิมที่ไม่มีในตัวใหม่', 'ติ๊กเฉพาะที่คัดลอกเพิ่มระหว่างเล่น'] };
  const DROP = i => i.id + '|' + i.name;

  function intro() {
    const b = info.req?.status === 'ส่งกลับ' && info.data;
    return `${b ? `<section class="link warn"><h2>DM ส่งกลับให้แก้</h2><p>${esc(info.req.msg)}</p><p class="mut">${esc(info.req.dm)}</p><p><button class="main" data-r="resume">แก้คำขอเดิม</button></p></section>` : ''}
    <section class="link"><h2>Rebuild ผ่าน Ticket (วิธีหลัก)</h2><ol><li>ทำสำเนา Sheet เดิมเก็บไว้ก่อน</li><li>แก้ Sheet เอง หรือสร้าง Sheet ใหม่ใน <a href="${LINKS.builder}" target="_blank" rel="noopener">Character Builder</a>${s.level > 5 ? ' (สร้างได้ถึง Level 5 ที่เหลือแก้ต่อใน Sheet เอง)' : ''} ให้ Level และของที่ได้จากการเล่นอยู่ครบ</li><li>เปิด Ticket แนบลิงก์ Sheet ที่แก้แล้วกับสำเนา Sheet เดิม และบอกว่าเปลี่ยนอะไร</li></ol><p class="mut">ระหว่างรอ DM ตรวจ ใช้ stat เดิม</p></section>
    <section class="link"><h2>Rebuild ในเว็บ (Beta)</h2><p>เปลี่ยนได้ทุกส่วน เช่น Class, Species, Background, Feat หรือ Ability Score โดย Level และของที่ได้จากการเล่นยังอยู่ครบ ทำได้เดือนละ 1 ครั้ง <a href="${R03}" target="_blank" rel="noopener">กฎที่ R03</a></p>
    <ol><li>แก้ตัวละครใน Character Builder จนถึง Level ${s.level} ระบบใส่ Class, Species, Background, ภาษา และ Spell เดิมไว้ให้ ส่วน Ability Score, Feat, Skill และตัวเลือกอื่นเลือกใหม่</li><li>กลับมาหน้านี้ เลือกของที่ต้องคืน แล้วส่งให้ DM</li><li>DM กดผ่านแล้ว Tally จะเขียนลง Sheet เดิมให้ ระหว่างรอใช้ stat เดิม</li></ol>
    <p>${info.used ? `<span class="wrn">⚠ เดือนนี้ Rebuild ไปแล้วเมื่อ ${day(info.used)} ถ้าจะทำอีกต้องขอให้ DM ยกเว้น</span>` : 'เดือนนี้ยังไม่ได้ Rebuild'}</p>${errBox()}
    ${r.editor ? `<p><button class="${b ? '' : 'main'}" data-r="start">เริ่ม Rebuild${b ? ' ใหม่ทั้งหมด' : ''}</button></p>` : '<p class="wrn">แชร์ Sheet ให้ Tally ในแท็บภาพรวมก่อน</p>'}</section>${info.req?.status === 'ผ่าน' ? `<p class="mut">Rebuild ครั้งล่าสุด: ${esc(info.req.from)} → ${esc(info.req.to)} ผ่านเมื่อ ${day(info.req.done || info.req.at)} โดย ${esc(info.req.dm)}</p>` : ''}`;
  }
  function draft(st) {
    const c = choices(db, s, st), k = startKeep(c); for (const n of Object.keys(KIND)) for (const i of c[n]) { const v = saved[n + '|' + i.id + '|' + i.name]; if (v === undefined) continue; const key = n === 'items' ? 'drop' : n, val = n === 'items' ? DROP(i) : i.id; k[key] = k[key].filter(x => x !== val); if (v) k[key].push(val); }
    draft.keep = k; const p = rebuildPlan(db, s, st, k); draft.plan = p;
    const group = n => (c[n].length ? `<section><h2>${KIND[n][0]}</h2><p class="mut">${KIND[n][1]}${n === 'spells' && c.over ? ` (เดิมมีเกินจำนวนที่ได้ตาม Level อยู่ ${c.over} บท จึงติ๊กไว้ให้)` : ''}</p>${c[n].map(i => { const on = n === 'items' ? k.drop.includes(DROP(i)) : k[n].includes(i.id); return `<label class="tick"><input type="checkbox" data-k="${esc(n + '|' + i.id + '|' + i.name)}"${on ? ' checked' : ''}><span>${esc(i.name)}${i.qty > 1 ? ' ×' + i.qty : ''}${i.why ? `<small>${esc(i.why)}</small>` : ''}</span></label>`; }).join('')}</section>` : '');
    return `<section class="rb"><h2>ก่อนและหลัง Rebuild</h2>${compare(p.rows)}<p><button data-r="edit">แก้ใน Character Builder</button> <button data-r="drop">ทิ้งที่ทำไว้</button></p></section>${p.stop.length ? `<section class="link warn"><ul>${p.stop.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}${problems(p)}
    <div class="cols"><div>${group('items')}</div><div>${['lines', 'feats', 'langs', 'tools', 'spells'].map(group).join('')}</div></div>
    <section class="link"><h2>ส่งให้ DM ตรวจ</h2>${info.used ? `<label class="tick"><input type="checkbox" id="waive"${saved.waive ? ' checked' : ''}><span>ขอยกเว้นกฎเดือนละ 1 ครั้ง<small>เดือนนี้ Rebuild ไปแล้วเมื่อ ${day(info.used)}</small></span></label>` : ''}<label>เหตุผลหรือข้อความถึง DM${info.used ? '' : ' (ไม่บังคับ)'}<textarea id="why" rows="3" maxlength="1500">${esc(saved.why || '')}</textarea></label>${errBox()}
    <p><button class="main" data-r="send"${busy || p.stop.length || !info.can || !r.editor || !p.rows.length ? ' disabled' : ''}>${busy ? 'กำลังส่ง…' : 'ส่งคำขอ Rebuild'}</button></p><p class="mut">Sheet ยังไม่เปลี่ยนจนกว่า DM จะกดผ่าน${r.char.thread ? ' Tally จะแจ้งใน thread ของตัวละคร' : ''}</p></section>`;
  }
  function wait() {
    const q = info.req; if (!info.data) return `<section class="link"><h2>รอ DM ตรวจ Rebuild</h2>${sent(q)}</section>`;
    const p = rebuildPlan(db, s, info.data.st, info.data.keep); wait.plan = p;
    return `<section class="link"><h2>รอ DM ตรวจ</h2>${sent(q)}<p>ระหว่างรอใช้ stat เดิม</p>${errBox()}<p><button data-r="cancel"${busy ? ' disabled' : ''}>ยกเลิกคำขอ</button></p></section><section class="rb"><h2>ก่อนและหลัง Rebuild</h2>${compare(p.rows)}<p>HP สูงสุดตามกฎ ${s.hp ?? '–'} → ${p.hp}</p>${p.gone.length ? `<h3>ของที่คืน</h3><p>${p.gone.map(esc).join(', ')}</p>` : ''}${kept(info.data.keep)}</section>${p.stop.length ? `<section class="link warn"><ul>${p.stop.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}${problems(p)}
    ${me?.dm && desk ? `<p><a class="btnlink main" href="${esc(desk)}">ตรวจคำขอนี้ในเว็บ DM</a></p>` : me?.dm ? `<section class="link"><h2>ผลการตรวจ (DM)</h2><label>ข้อความถึงผู้เล่น (ต้องเขียนถ้าส่งกลับ)<textarea id="msg" rows="3" maxlength="1500">${esc(wait.msg || '')}</textarea></label><p class="two"><button class="main" data-r="approve"${busy || p.stop.length || !r.editor ? ' disabled' : ''}>${busy ? 'กำลังทำ…' : 'ผ่าน แล้วเขียนลง Sheet'}</button><button data-r="return"${busy ? ' disabled' : ''}>ส่งกลับให้แก้</button></p>${q.waive ? '<p class="wrn">กดผ่าน = ยกเว้นกฎเดือนละ 1 ครั้งให้ครั้งนี้</p>' : ''}</section>` : ''}`;
  }
  const kept = k => { const a = ['lines', 'feats', 'langs', 'tools', 'spells'].filter(n => k?.[n]?.length).map(n => `<li>${KIND[n][0].replace(/ที่ไม่มีในตัวใหม่|เดิม/g, '').trim()}: ${k[n].map(x => esc(n === 'tools' ? x.split('|')[1] : x)).join(', ')}</li>`); return a.length ? `<h3>เก็บไว้จากการเล่น</h3><ul>${a.join('')}</ul>` : ''; };
  /** ข้อมูลที่ทำค้างไว้หรือคำขอเสีย: ยังทิ้งหรือยกเลิกได้ ไม่ใช่เปิดหน้าไม่ได้เลย */
  const tried = (f, way) => { try { return f(); } catch (e) { console.error(e); return `<section class="link warn"><h2>อ่านข้อมูล Rebuild ที่ทำไว้ไม่ได้</h2><p>Sheet เดิมไม่เปลี่ยน ถ้าโหลดหน้าใหม่แล้วยังไม่ได้ ให้เริ่มใหม่</p>${errBox()}${way}</section>`; } };
  function draw() {
    const y = scrollY, st = mem.get(KEY); let h = '';
    if (last) h += `<section class="link okbox"><h2>${esc(last.title)}</h2>${last.text || ''}${last.post ? postBox(last, r.char) : ''}</section>`;
    if (last?.end) { swap(box, h); return; }
    if (info.req?.status === 'รอตรวจ') h += tried(wait, `<p><button data-r="cancel"${busy ? ' disabled' : ''}>ยกเลิกคำขอ</button></p>`); else if (!info.can) h += '<section class="empty"><h2>Rebuild ได้เฉพาะเจ้าของตัวละคร</h2></section>'; else if (st?.rebuild && Array.isArray(st.levels)) h += tried(() => draft(st), '<p><button data-r="drop">ทิ้งที่ทำไว้แล้วเริ่มใหม่</button></p>'); else h += intro();
    swap(box, h); scrollTo(0, y);
  }
  const begin = st => { out = false; if (!st) { err = 'อ่าน Class จาก Sheet ไม่ออก แก้ช่อง Class & Level ใน Sheet ก่อน เช่น Life Cleric 5'; return draw(); } st.rebuild = { level: s.level, name: s.name, back: location.href }; if (!mem.set(KEY, st)) { err = 'เบราว์เซอร์นี้ไม่ให้เก็บข้อมูล เปิดในหน้าต่างปกติแล้วลองใหม่'; return draw(); } mem.del(KEEP); build(); };
  /** เอาตัวเลือก เหตุผล และการขอยกเว้นของคำขอที่ส่งไปแล้วกลับมาเป็นร่าง */
  const recall = (data, q) => { const keep = data.keep || {}, c = choices(db, s, data.st); saved = { why: q.why, waive: q.waive }; for (const n of Object.keys(KIND)) for (const i of c[n]) saved[n + '|' + i.id + '|' + i.name] = n === 'items' ? (keep.drop || []).includes(DROP(i)) : (keep[n] || []).includes(i.id); mem.set(KEEP, saved); };
  const done = () => { mem.del(KEY); mem.del(KEEP); saved = {}; };
  box.oninput = e => { const t = e.target; if (t.id === 'why') { saved.why = t.value; mem.set(KEEP, saved); } if (t.id === 'msg') { wait.msg = t.value; mem.set(MSGK, { id: info.req.id, msg: t.value }); } };
  box.onchange = e => { const t = e.target; if (t.dataset.k) { saved[t.dataset.k] = t.checked; mem.set(KEEP, saved); draw(); } if (t.id === 'waive') { saved.waive = t.checked; mem.set(KEEP, saved); } };
  box.onclick = async e => {
    if (await postBox.click(e, last, box)) return draw(); const k = e.target.closest('[data-r]')?.dataset.r; if (!k || busy) return;
    if (k === 'start') begin(prefill(db, s)); if (k === 'edit') build();
    if (k === 'resume') { begin(info.data.st); recall(info.data, info.req); }
    if (k === 'drop' && confirm('ทิ้งตัวละครใหม่ที่ทำไว้? Sheet เดิมไม่เปลี่ยน')) { done(); err = ''; draw(); }
    if (k === 'send') { const p = draft.plan; if (p.issues.length && !confirm(`ยังมี ${p.issues.length} ข้อที่เลือกไม่ครบหรือไม่ตรงกฎ DM อาจส่งกลับให้แก้ ส่งเลยไหม?`)) return; act({ act: 'send', data: { st: mem.get(KEY), keep: draft.keep }, to: p.rows.find(x => x[0] === 'Class')?.[2] || s.cls, why: saved.why || '', waive: !!saved.waive }, n => { info = n; done(); last = { title: '✓ ส่งคำขอแล้ว รอ DM ตรวจ', post: n.post }; scrollTo(0, 0); }); }
    if (k === 'cancel' && confirm('ยกเลิกคำขอ Rebuild นี้?')) { const d = info.data, q = info.req; act({ act: 'cancel', id: info.req.id }, n => { info = n; last = null; if (d && !mem.get(KEY)) { mem.set(KEY, { ...d.st, rebuild: { level: s.level, name: s.name, back: location.href } }); recall(d, q); } }); }
    if (k === 'return') { if (!(wait.msg || '').trim()) { out = false; err = MSG.rebuild_msg; return draw(); } act({ act: 'return', id: info.req.id, msg: wait.msg }, n => { mem.del(MSGK); info = n; last = { title: 'ส่งกลับให้ผู้เล่นแล้ว', post: n.post, end: true }; }); }
    if (k === 'approve') confirmPass();
  };
  function confirmPass() {
    const p = wait.plan, t = rebuildText({ name: p.st.name, rows: p.rows, gone: p.gone, dm: me.name }, plain);
    dlg.innerHTML = `<h2>ผ่านและเขียนลง Sheet</h2><p>จะเขียน ${p.changes.length} ช่องลง Sheet เดิม ถ้าต้องการย้อนกลับ ใช้ File → Version history ใน Sheet</p>${p.issues.length ? `<p class="wrn">⚠ ยังมี ${p.issues.length} ข้อที่เลือกไม่ครบหรือไม่ตรงกฎ</p>` : ''}${postBox.look(t)}<p class="end"><button data-close>กลับ</button><button class="main" id="ok">ผ่าน</button></p>`; dlg.showModal(); dlg.scrollTop = 0;
    dlg.querySelector('#ok').onclick = () => { dlg.close(); act({ act: 'approve', id: info.req.id, changes: p.changes, stamp: stamp(s), from: s.cls, rows: p.rows, gone: p.gone, msg: wait.msg || '' }, n => { mem.del(MSGK); last = { end: true, title: '✓ Rebuild เขียนลง Sheet แล้ว', post: n.post, text: `${n.sheet && n.sheet.hp !== p.hp ? `<p class="wrn">⚠ HP สูงสุดตามกฎคือ ${p.hp} แต่ Sheet ได้ ${n.sheet.hp ?? '–'} ช่วยตรวจใน Sheet</p>` : ''}${n.marked ? '' : '<p class="wrn">⚠ Sheet เปลี่ยนแล้ว แต่เปลี่ยนสถานะคำขอใน Notion ไม่ได้ เปลี่ยนเป็น "ผ่าน" ในฐานข้อมูลคำขอ Rebuild ด้วย</p>'}<p>ให้ผู้เล่นตรวจช่องที่สวมและ Attack ใน Sheet แล้วพิมพ์ <code>!update</code></p><p><a href="#/rebuilds">คำขอที่เหลือ</a></p>` }; scrollTo(0, 0); }); };
  }
  { const m = mem.get(MSGK); if (m && m.id === info.req?.id) wait.msg = m.msg; }
  draw();
}
export async function queueView(box, still) {
  const { list } = await call('GET', '/rebuilds'); if (!still()) return;
  box.innerHTML = `<h1>คำขอ Rebuild</h1>${list.length ? `<div class="cards">${list.slice().reverse().map(q => `<a class="card" href="#/${q.test ? 't' : 'c'}/${esc(q.thread)}/rebuild"><h2>${esc(q.name)}</h2><p>${esc(q.from)} → ${esc(q.to)}</p><p class="foot"><span>${esc(q.player)}</span><span>${day(q.at)}${q.waive ? ' / ขอยกเว้น' : ''}</span></p></a>`).join('')}</div>` : '<p class="mut">ไม่มีคำขอที่รอตรวจ</p>'}`;
}
