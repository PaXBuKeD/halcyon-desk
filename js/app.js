import { call, login, logout, takeLogin, sending, DEMO } from './api.js';
import { LINKS } from './config.js';
import { postBox } from './postbox.js';
import { land } from './redraw.js';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sg = n => (n == null || n === '' ? '–' : Number(n) >= 0 ? '+' + Number(n) : String(n).replace('-', '−'));
const href = u => (/^https:\/\//.test(u) ? esc(u) : '#/');
const toast = (t, ms = 3500) => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => { e.className = ''; }, ms); };
addEventListener('formulas', e => toast(e.detail, 9000));
addEventListener('away', e => { memo = null; toast(e.detail, 9000); if (/^#\/[ct]\/[\w-]+$/.test(location.hash) && e.detail[0] === '✓') go(true); });
addEventListener('beforeunload', e => { if (sending()) e.preventDefault(); }); // กำลังบันทึกอยู่
let me = null, note = takeLogin(), find = '', turn = 0, guard = () => false, last = location.hash, down = null, byTab = false;

function top() {
  $('#top').innerHTML = `<a class="hub" href="https://paxbuked.github.io/halcyon/">← เว็บทั้งหมด</a><a class="mark" href="#/">Halcyon <b>Desk</b></a><span class="beta">Beta</span>${me?.dm ? `<nav><a href="#/party">สรุปปาร์ตี้</a><a href="${LINKS.dm}rebuild/">เว็บ DM<span id="rq"></span></a></nav>` : ''}<div class="who">${me ? `${me.avatar ? `<img src="${href(me.avatar)}" alt="">` : ''}<span>${esc(me.name)}${me.dm ? ' <em>DM</em>' : ''}</span>${DEMO ? '' : '<button class="ghost sm" data-do="logout">ออกจากระบบ</button>'}` : '<button class="main sm" data-do="login">เข้าสู่ระบบด้วย Discord</button>'}</div><p class="betabar">Beta ใช้ได้แต่อาจมี Bug ถ้าพบ Bug <a href="${LINKS.bugs}" target="_blank" rel="noopener">รายงานได้เสมอใน Discord</a></p>${DEMO ? '<p class="demo">โหมดทดลอง: ตัวละครในหน้านี้เป็นตัวสมมติ</p>' : ''}`;
}
const err = e => `<section class="empty" role="alert"><h2>${esc(e.code ? e.message : 'โหลดหน้านี้ไม่สำเร็จ')}</h2><p><button data-do="${e.code ? 'again' : 'reload'}">${e.code ? 'ลองใหม่' : 'โหลดหน้าใหม่'}</button> <a href="#/">ตัวละครทั้งหมด</a></p></section>`;

function card(c) {
  const ok = c.type === 'GSheet 2.1';
  return `<a class="card${ok ? '' : ' off'}" href="#/c/${esc(c.thread)}"><h2>${esc(c.name)}</h2><p>${esc(c.cls || 'ยังไม่มีข้อมูล Class')}</p><p class="foot"><span>${esc(c.player)}</span><span>${ok ? '' : esc(c.type || 'ไม่ระบุ Sheet')}${!ok && c.mine && c.type !== 'D&D Beyond' && c.link ? ' (อัปเดตเป็น 2.1 ได้)' : ''}${c.status === 'Retired' ? ' Retired' : ''}</span></p></a>`;
}
async function home(n) {
  const { list } = await call('GET', '/chars'); if (n !== turn) return;
  const mine = list.filter(c => c.mine), rest = list.filter(c => !c.mine);
  const draw = () => { const q = find.toLowerCase(), r = rest.filter(c => !q || (c.name + c.player + c.cls).toLowerCase().includes(q)); $('#rest').innerHTML = r.map(card).join('') || '<p class="mut">ไม่พบตัวละครที่ค้นหา</p>'; };
  $('#app').innerHTML = `<h1>ตัวละครของคุณ</h1>${mine.length ? `<div class="cards">${mine.map(card).join('')}</div>` : '<p class="mut">ยังไม่มีตัวละครในทะเบียนที่ผูกกับบัญชี Discord นี้</p>'}
  ${rest.length ? `<div class="sec"><h2>ตัวละครของคนอื่น</h2><input id="find" type="search" placeholder="ค้นหาชื่อ ผู้เล่น หรือ Class" aria-label="ค้นหาตัวละคร" value="${esc(find)}"></div><div class="cards" id="rest"></div>` : ''}`;
  if (rest.length) { draw(); $('#find').oninput = e => { find = e.target.value; draw(); }; }
}

const WHY = {
  beyond: ['ตัวละครนี้ใช้ D&D Beyond', 'เว็บนี้แก้ได้เฉพาะ GSheet 2.1 ของแคมเปญ ถ้าอยากย้ายมา สร้าง Sheet ใหม่ (สร้างได้ถึง Level 5 แล้วอัปต่อในเว็บนี้โดยไม่ใช้ DT แจ้ง DM ให้ตรวจ) ใน <a href="https://paxbuked.github.io/Halcyon-Chronicle-Character-Builder/" target="_blank" rel="noopener">Character Builder</a> แล้วกด "แก้ไขหัวโพสต์และลิงก์ Sheet" ด้านบนเพื่อเปลี่ยนลิงก์ Sheet'],
  no_link: ['ยังไม่มีลิงก์ Sheet ในทะเบียน', 'กด "แก้ไขหัวโพสต์และลิงก์ Sheet" ด้านบน แล้วใส่ลิงก์ Sheet'],
  not_21: ['Sheet นี้เป็นรุ่นเก่า', 'เว็บนี้อ่านและแก้ได้เฉพาะ GSheet 2.1 ของแคมเปญ เล่นต่อด้วย Sheet เดิมได้ตามปกติ หรือให้ Tally อัปเดตเป็น GSheet 2.1 ในไฟล์เดิมให้ ข้อมูลตัวละครย้ายไปด้วยและย้อนกลับได้'],
  upgrade_busy: ['Sheet นี้อัปเดตเป็น GSheet 2.1 ค้างอยู่', 'แท็บเก่ายังอยู่ครบ เปิดหน้าอัปเดตเพื่อทำต่อหรือย้อนกลับ'],
  sheet_private: ['เปิด Sheet ไม่ได้', 'แชร์ Sheet ให้บัญชีบอทตามขั้นตอนด้านล่าง แล้วกดตรวจอีกครั้ง'],
  sheet_gone: ['ไม่พบไฟล์ Sheet', 'ไฟล์อาจถูกลบหรือลิงก์ในทะเบียนผิด'],
};
const share = (r) => `<section class="link"><h2>ให้ Tally แก้ Sheet นี้ได้</h2><p>ทำครั้งเดียวต่อ 1 Sheet บัญชีบอทจะเห็นเฉพาะไฟล์ที่แชร์ให้ ไม่เห็นไฟล์อื่นใน Google Drive และเลิกแชร์ได้ทุกเมื่อ</p>
<ol><li>คัดลอกอีเมลของบอท<div class="copy"><code>${esc(r.bot)}</code><button class="sm" data-copy="${esc(r.bot)}">คัดลอก</button></div></li><li><a href="${href(r.char.link)}" target="_blank" rel="noopener">เปิด Sheet</a> แล้วกด <b>Share</b> มุมขวาบน</li><li>วางอีเมล เลือก <b>Editor</b> เอาติ๊ก <b>Notify people</b> ออก แล้วกด <b>Share</b></li></ol><button class="main" data-do="fresh">ตรวจอีกครั้ง</button></section>`;

const facts = rows => { const r = rows.filter(([, v]) => v !== '' && v != null && v !== 0); return r.length ? `<dl class="kv">${r.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''; };
function about(s) {
  const a = s.about, l = s.looks, f = facts([['Alignment', s.alignment], ['อายุ', l.age], ['ส่วนสูง', l.height], ['น้ำหนัก', l.weight], ['ขนาด', l.size], ['เพศ', l.gender], ['ตา', l.eyes], ['ผม', l.hair], ['ผิว', l.skin]]);
  const t = [['Personality Traits', a.personality], ['Ideals', a.ideals], ['Bonds', a.bonds], ['Flaws', a.flaws], ['Allies & Organizations', a.allies], ['ประวัติ', a.story]].filter(x => x[1]).map(([k, v]) => `<h3>${k}</h3><p>${esc(v)}</p>`).join('');
  return f || t ? `<section><h2>ตัวตนและประวัติ</h2>${f}${t}</section>` : '';
}
function sheetView(s) {
  const lv = [...new Set(s.spells.map(x => x.lv))].sort((a, b) => a - b), lead = s.casting;
  const stat = (k, v) => `<div><dt>${k}</dt><dd>${esc(v ?? '–')}</dd></div>`;
  return `<dl class="stats">${stat('AC', s.ac)}${stat('HP', s.hpNow != null && s.hpNow !== s.hp ? `${s.hpNow} / ${s.hp ?? '–'}` : s.hp)}${stat('Initiative', sg(s.init))}${stat('Speed', s.speed)}${stat('Proficiency', sg(s.pb))}${stat('GP', s.money.gp.toLocaleString('en-US'))}${stat('DT', s.dt ?? s.dtRaw)}</dl>
  <dl class="abil">${s.abilities.map(a => `<div><dt>${a.k}</dt><dd>${sg(a.mod)}</dd><small>${a.score ?? '–'} / Save ${sg(a.save)}${a.prof ? '&nbsp;●' : ''}</small></div>`).join('')}</dl><p class="mut">● มี Proficiency ใน Saving Throw</p>
  <div class="cols"><div>
  ${s.spells.length ? `<section><h2>Spell${lead ? ` <small>${esc(lead.cls)} / DC ${lead.dc ?? '–'} / Attack ${sg(lead.atk)}</small>` : ''}</h2>${lv.map(l => { const slot = s.slots.find(x => x.lv === l); return `<h3>${l ? 'Level ' + l : 'Cantrip'}${slot ? ` <small>${slot.n} slot${slot.left != null && slot.left !== slot.n ? ` (ช่อง Slots จดไว้ ${slot.left})` : ''}</small>` : ''}</h3><ul class="tags">${s.spells.filter(x => x.lv === l).map(x => `<li class="${x.on ? 'on' : ''}">${esc(x.name)}${x.on ? '' : '<span class="sr"> (ยังไม่ได้เตรียม)</span>'}</li>`).join('')}</ul>`; }).join('')}<p class="mut">กรอบทึบคือเตรียมไว้แล้ว กรอบประคือยังไม่ได้เตรียม</p></section>` : ''}
  <section><h2>Feature</h2>${s.features.map(g => `${g.head ? `<h3>${esc(g.head)}</h3>` : ''}<p>${g.items.map(esc).join(', ')}</p>`).join('') || '<p class="mut">ช่อง Feature ใน Sheet ว่าง</p>'}</section>
  </div><div>
  <section><h2>ของในตัว</h2>${s.items.length ? `<table><thead><tr><th>ของ</th><th class="n">จำนวน</th><th class="n">ราคา</th></tr></thead><tbody>${s.items.map(i => `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${esc(typeof i.cost === 'number' ? i.cost + ' GP' : String(i.cost).toUpperCase())}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Inventory ว่าง</p>'}<p class="mut">${['pp', 'gp', 'ep', 'sp', 'cp'].filter(k => s.money[k]).map(k => s.money[k].toLocaleString('en-US') + ' ' + k.toUpperCase()).join(' / ') || 'ไม่มีเงิน'}</p></section>
  <section><h2>อาวุธและของที่สวม</h2>${[...s.attacks, ...s.attacksMore].map(a => `<p><b>${esc(a.name)}</b> ${sg(a.hit)} <span class="mut">${esc(a.dmg.split('|')[0])}</span></p>`).join('')}<p>${s.gear.map(esc).join(', ')}</p>${s.mastery.map(m => `<p>${esc(m)}</p>`).join('')}</section>
  <section><h2>Skill ที่มี Proficiency</h2><p>${s.skills.filter(k => k.prof === '1' || k.prof === 'e').map(k => `${esc(k.name)} ${sg(k.v)}${k.prof === 'e' ? ' (Expertise)' : ''}`).join(', ') || '–'}</p><h3>ภาษา</h3><p>${s.langs.map(esc).join(', ')}</p>${facts([['เกราะ', s.prof.armor], ['อาวุธ', s.prof.weapon], ['Tool', s.prof.tool], ['Vehicle', s.prof.vehicle], ['อื่น ๆ', s.prof.other], ['Resistance', s.defense.resist.join(', ')], ['Immunity', s.defense.immune.join(', ')], ['Vulnerability', s.defense.vuln.join(', ')], ['Speed อื่น', s.prof.speeds], ['Passive Perception', s.passive], ['Hit Dice', s.hitDice], ['Temporary HP', s.hpTemp], ['Condition', s.condition], ['Inspiration', s.inspiration && 'มี']])}</section>
  ${about(s)}</div></div>`;
}
/** แท็บ Avrae ยังทดลองอยู่ เห็นเฉพาะ DM (เปิดให้ทุกคน = คืน true) */
const seesCC = c => DEMO || !!(me?.dm || c?.mine); // แท็บ Avrae: เจ้าของตัวละครและ DM
const head = (r, tab, url) => { const { char: c, sheet: s } = r, img = s?.img || c.img;
  return `<p class="back"><a href="#/">◀ ตัวละครทั้งหมด</a></p><header class="hero">${img ? `<img src="${href(img)}" alt="ภาพของ ${esc(c.name)}" referrerpolicy="no-referrer">` : ''}<div><h1>${esc(s?.name || c.name)}</h1><p>${s ? [s.cls, s.species, s.background].filter(Boolean).map(esc).join(' / ') : esc(c.cls)}</p><p class="mut">${esc(c.player)}${s ? ` / Level ${s.level ?? '–'}` : ''}${c.test ? ` / ${esc(c.name)}` : ''}</p><p class="out">${c.link ? `<a href="${href(c.link)}" target="_blank" rel="noopener">เปิด Sheet</a>` : ''}${c.threadUrl ? `<a href="${href(c.threadUrl)}" target="_blank" rel="noopener">เปิด thread</a>` : ''}${(c.mine || me?.dm) && c.thread && tab !== 'card' && !DEMO ? `<a href="${url}/card">แก้ไขหัวโพสต์และลิงก์ Sheet</a>` : ''}</p></div></header>${s ? `<nav class="tabs" aria-label="ส่วนของตัวละคร"><a href="${url}"${tab ? '' : ' aria-current="page"'}>ภาพรวม</a><a href="${url}/rest"${tab === 'rest' ? ' aria-current="page"' : ''}>Rest</a><a href="${url}/shop"${tab === 'shop' ? ' aria-current="page"' : ''}>ร้านค้า</a><a href="${url}/level"${tab === 'level' ? ' aria-current="page"' : ''}>อัปเวล</a><a href="${url}/rebuild"${tab === 'rebuild' ? ' aria-current="page"' : ''}>Rebuild <small>Beta</small></a>${seesCC(c) ? `<a href="${url}/avrae"${tab === 'avrae' ? ' aria-current="page"' : ''}>Avrae</a>` : ''}</nav>` : ''}`; };
/** สลับแท็บภายใน 1 นาทีไม่ต้องอ่าน Sheet ใหม่ / บันทึก สลับไปหน้าต่างอื่นแล้วกลับมา หรือกดลองใหม่ = อ่านใหม่เสมอ (ตอนบันทึก Worker เทียบกับ Sheet จริงอยู่แล้ว) */
let undone = null, memo = null; for (const [t, k] of [[window, 'wrote'], [document, 'visibilitychange']]) t.addEventListener(k, () => { memo = null; });
async function readChar(path, fresh) {
  if (!fresh && memo?.path === path && Date.now() - memo.at < 60000) return memo.r;
  const r = await call('GET', path + (fresh ? '?fresh' : '')); memo = { path, r, at: Date.now() }; return r;
}
/** เปิดหน้าตัวละครแล้ว โหลดข้อมูลจากหนังสือไว้ก่อน กด Rest, ร้านค้า หรือ Level Up จะได้ขึ้นทันที */
const warm = () => { if (navigator.connection?.saveData) return; (window.requestIdleCallback || (f => setTimeout(f, 600)))(() => import('./restview.js').then(v => v.rules()).catch(() => { /* กดแท็บแล้วค่อยลองใหม่ */ })); };
async function char(n, id, tab, test, fresh) {
  const path = (test ? '/sheets/' : '/chars/') + id, url = `#/${test ? 't' : 'c'}/${id}`, r = await readChar(path, fresh); if (n !== turn) return; const { char: c, sheet: s, problem } = r, why = WHY[problem];
  const title = () => { const im = $('.hero img'); if (im) im.onerror = () => im.remove(); document.title = (s?.name || c.name) + ' · Halcyon Desk'; };
  if (tab === 'card' && c.thread && (c.mine || me?.dm) && !DEMO) { $('#app').innerHTML = head(r, tab, url) + '<div id="rest-box"></div>'; title(); return (await import('./cardview.js')).cardView($('#rest-box'), r, path); }
  if (tab === 'upgrade' && c.can && !['beyond', 'no_link', 'sheet_private', 'sheet_gone'].includes(problem)) {
    $('#app').innerHTML = head(r, tab, url) + '<div id="rest-box"><p class="load">กำลังอ่าน Sheet เก่าและข้อมูลจากหนังสือ… <span id="pc"></span></p></div>'; title();
    const [v, w] = await Promise.all([import('./restview.js'), import('./upgradeview.js')]), db = await v.rules(k => { const e = $('#pc'); if (e && n === turn) e.textContent = k + '%'; }).catch(e => { console.error(e); throw Object.assign(new Error('โหลดข้อมูลจากหนังสือไม่สำเร็จ ลองใหม่อีกครั้ง'), { code: 'data' }); }); if (n !== turn) return;
    guard = w.unsaved; return w.upgradeView($('#rest-box'), r, path, db, share(r));
  }
  if (tab && s) {
    $('#app').innerHTML = head(r, tab, url) + '<div id="rest-box"><p class="load">กำลังโหลดข้อมูลจากหนังสือ… <span id="pc"></span></p></div>'; title();
    const v = await import('./restview.js');
    try { await v.rules(k => { const e = $('#pc'); if (e && n === turn) e.textContent = k + '%'; }); } catch (e) { console.error(e); throw Object.assign(new Error('โหลดข้อมูลจากหนังสือไม่สำเร็จ ลองใหม่อีกครั้ง'), { code: 'data' }); }
    if (n !== turn) return;
    if (tab === 'shop') { const w = await import('./shopview.js'), db = await v.rules(); if (n !== turn) return; guard = w.unsaved; return w.shopView($('#rest-box'), r, path, db); }
    if (tab === 'level') { const w = await import('./levelview.js'), db = await v.rules(); if (n !== turn) return; guard = w.unsaved; return w.levelView($('#rest-box'), r, path, db); }
    if (tab === 'rebuild') { const w = await import('./rebuildview.js'), db = await v.rules(); if (n !== turn) return; return w.rebuildView($('#rest-box'), r, path, db, id, me, `${LINKS.dm}rebuild/${url}`); }
    if (tab === 'avrae') { if (!seesCC(r.char)) { location.hash = url; return; } const w = await import('./ccview.js'), db = await v.rules(); if (n !== turn) return; return w.ccView($('#rest-box'), r, db, id, !!me?.dm); }
    guard = v.unsaved;
    const show = (now, diff) => { v.restView($('#rest-box'), now, path, show); if (diff) { const d = document.createElement('section'); d.className = 'link okbox'; d.innerHTML = `<h2>✓ บันทึกลง Sheet แล้ว ${diff.length} รายการ</h2><p>พิมพ์ <code>!update</code> ให้ Avrae เพื่อดึงข้อมูลใหม่</p>`; $('#rest-box').prepend(d); scrollTo(0, 0); } };
    return show(r);
  }
  $('#app').innerHTML = `${head(r, '', url)}
  ${c.clash ? '<section class="link warn"><h2>Sheet นี้ผูกกับผู้เล่นมากกว่า 1 คนในทะเบียน</h2><p>ดูได้อย่างเดียวจนกว่า DM จะแก้ทะเบียน</p></section>' : ''}
  ${why ? `<section class="link warn"><h2>${why[0]}</h2><p>${why[1]}</p>${['not_21', 'upgrade_busy'].includes(problem) && c.can && !DEMO ? `<p><a class="btnlink main" href="${url}/upgrade">${problem === 'not_21' ? 'อัปเดตเป็น GSheet 2.1' : 'ทำต่อหรือย้อนกลับ'}</a></p>` : ''}</section>` : ''}
  ${c.can && (problem === 'sheet_private' || (s && !r.editor)) ? share(r) : ''}${s && r.editor && c.can ? '<p class="good">✓ Sheet เชื่อมกับ Tally แล้ว</p>' : ''}${s ? sheetView(s) : ''}${s && r.upgraded && c.can ? `<p class="mut">Sheet นี้อัปเดตมาจากรุ่นเก่า <a href="${url}/upgrade">ย้อนกลับไปใช้ Sheet เก่า</a></p>` : ''}${s && (c.mine || me?.dm) && !DEMO ? '<section id="hist"></section>' : ''}`; title();
  if ($('#hist')) import('./historyview.js').then(w => w.historyView($('#hist'), c, path, r.editor, () => n === turn, (x, was) => { memo = null; undone = { url, title: was.title, post: x.post || null, w }; go(); })).catch(e => console.error(e));
  if (undone) { const x = undone; undone = null; if (x.url === url) { const d = document.createElement('div'), show = () => { d.innerHTML = x.w.undoneBox(x, c); }; show(); d.onclick = async e => { if (await postBox.click(e, x, d)) show(); }; $('#app .hero').after(d); scrollTo(0, 0); } } if (s && c.can) warm();
}
async function go(fresh) {
  const n = ++turn, h = location.hash, at = /^#\/(c\/(\d{15,22})|t\/([\w-]{20,80}))(?:\/(rest|shop|level|rebuild|upgrade|avrae|card))?$/.exec(h); guard = () => false; document.title = 'Halcyon Desk';
  if (h === '#/rebuilds' || h === '#/setup') return location.replace(LINKS.dm + (h === '#/setup' ? 'system/' : 'rebuild/')); // ย้ายไปเว็บ DM แล้ว
  if (note) { toast(note); note = ''; }
  if (!me && down) { $('#app').innerHTML = err(down); return; }
  if (!me) { $('#app').innerHTML = `<section class="hello"><h1>จัดการตัวละครของคุณในที่เดียว</h1><p>เข้าสู่ระบบด้วย Discord เพื่อเปิดตัวละครจากทะเบียนของ The Halcyon Chronicles</p><button class="main" data-do="login">เข้าสู่ระบบด้วย Discord</button></section>`; return; }
  $('#app').innerHTML = '<p class="load">กำลังอ่านข้อมูล…</p>'; $('#app').onclick = null;
  try { const p = /^#\/party(?:\/([\d,]*))?$/.exec(h); if (p && me.dm) { document.title = 'สรุปปาร์ตี้ · Halcyon Desk'; await (await import('./partyview.js')).partyView($('#app'), () => n === turn, (p[1] || '').split(',').filter(Boolean)); return; } await (at ? char(n, at[2] || at[3], at[4], !!at[3], fresh) : home(n)); } catch (e) { if (n !== turn) return; if (e.code === 'login') { me = null; top(); return go(); } if (!e.code) console.error(e); $('#app').innerHTML = err(e); }
}
document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copy]'), d = e.target.closest('[data-do]')?.dataset.do;
  byTab = !!e.target.closest('.tabs'); if (e.target.closest('[data-close]') && !$('#dlg [data-busy]')) $('#dlg').close();
  if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('คัดลอกแล้ว'); } catch { toast('คัดลอกไม่ได้ ลากเลือกอีเมลแล้วคัดลอกเอง'); } }
  if (d === 'login') login(); if (d === 'logout') logout(); if (d === 'again') { memo = null; if (down) boot(); else go(); } if (d === 'reload') location.reload(); if (d === 'fresh') go(true);
});
addEventListener('hashchange', () => {
  if (location.hash === last) return; if (guard() && !confirm('ยังไม่ได้บันทึกสิ่งที่เปลี่ยน ออกจากหน้านี้ไหม?')) { history.replaceState(null, '', last); return; }
  last = location.hash; for (const m of document.querySelectorAll('dialog[open]')) m.close(); // กดย้อนกลับในเบราว์เซอร์ขณะเปิดหน้าต่างอยู่
  const tab = byTab, n = turn + 1; byTab = false; go().then(() => { if (n === turn && (document.activeElement || document.body) === document.body) land((tab && $('.tabs [aria-current]')) || $('#app h1') || $('#app h2')); }); scrollTo(0, 0);
});
/** ต่อเน็ตไม่ได้ตอนเปิดเว็บ = บอกและให้ลองใหม่ ไม่ใช่ให้ล็อกอินใหม่ */
async function boot() { down = null; if (!me) $('#app').innerHTML = '<p class="load">กำลังเปิด…</p>'; try { me = (await call('GET', '/me')).user; } catch (e) { if (e.code === 'login') note = note || e.message; else down = e; } top(); go(); count(); }
addEventListener('online', () => { if (down) boot(); });
/** อีกแท็บบันทึกตัวละครนี้ ล็อกอิน หรือออกจากระบบ */
addEventListener('storage', async e => {
  if (e.key === 'hd_saved' && e.newValue) { memo = null; const at = /^#\/([ct])\/([\w-]+)(\/.+)?$/.exec(location.hash), p = at && `/${at[1] === 't' ? 'sheets' : 'chars'}/${at[2]}`; if (!p || !e.newValue.startsWith(p + '|') || sending()) return; if (at[3]) toast('ตัวละครนี้เพิ่งถูกบันทึกในอีกแท็บ โหลดหน้านี้ใหม่ก่อนทำต่อ', 9000); else go(true); }
  if (e.key !== 'hd_token' || DEMO) return; if (!e.newValue) { me = null; top(); return; } // หน้าที่เปิดอยู่ยังอยู่ เผื่อมีของที่กรอกค้างไว้
  const was = me; try { me = (await call('GET', '/me')).user; } catch { return; } if (was && was.name !== me?.name) return location.reload(); top(); count(); if ($('#app .hello')) go();
});
{ const d = $('#dlg'); d.addEventListener('cancel', e => { if (d.querySelector('[data-busy]')) e.preventDefault(); }); new MutationObserver(() => { if (d.open) d.setAttribute('aria-label', d.querySelector('h2,h3')?.textContent || ''); }).observe(d, { attributes: true, attributeFilter: ['open'] }); }
const count = async () => { if (!me?.dm || DEMO) return; try { const k = (await call('GET', '/rebuilds')).list.length, e = $('#rq'); if (e) e.textContent = k ? ` (รอตรวจ ${k})` : ''; } catch { /* ไม่ใช่ส่วนสำคัญ */ } };
await boot(); addEventListener('hashchange', count);
try { indexedDB.deleteDatabase('halcyon-desk-cache'); } catch { /* แคชเก่าของเว็บนี้ ตอนนี้ใช้ร่วมกับ Character Builder แล้ว */ }
