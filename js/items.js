// แปลง Spell อาวุธ สัตว์ และตัวเลือกเป็นรายการในหน้าต่างเลือก พร้อมตัวกรองและคำอธิบาย
import { norm, ITEM_BOOKS } from './rules/data.js';
import { renderEntries } from './rules/render.js';
import { crNum, crText } from './rules/wildshape.js';
import { companionOf, statHtml } from './statblock.js';
import { spellNote } from './rules/spellnote.js';
import { itemNote, NOVIA_GUNS } from './rules/shop.js';
import { findItem } from './rules/equip.js';
import { coinText, sellInfo, cellOf } from './trade.js';
import { optionData, choiceEntries, choiceSpells, choiceRow } from './rest.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SCHOOL = { A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation' }, TIME = { action: 'Action', bonus: 'Bonus Action', reaction: 'Reaction' };
const DMG = { S: 'Slashing', P: 'Piercing', B: 'Bludgeoning', O: 'Force', N: 'Necrotic', R: 'Radiant' }, PROP = { F: 'Finesse', L: 'Light', H: 'Heavy', R: 'Reach', T: 'Thrown', V: 'Versatile', '2H': 'Two-Handed', A: 'Ammunition', LD: 'Loading', AF: 'Ammunition', RLD: 'Reload' }, SIZE = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
const R08 = 'https://app.notion.com/p/42a924cae7f881c7a183d5042e846409', cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
const book = (db, s) => db.campaign.sourceAbbr[s] || s || '', tuned = (db, n) => db.campaign.r08.some(x => norm(x) === norm(n)), star = (db, n) => (tuned(db, n) ? '*' : '');
export const r08 = (db, n) => (tuned(db, n) ? `<p class="wrn">* แคมเปญนี้ปรับกฎ <a href="${R08}" target="_blank" rel="noopener">อ่านที่ R08</a></p>` : '');
const none = '<p class="mut">ไม่มีคำอธิบายในข้อมูลของเว็บ ดูในหนังสือ</p>';

export const spellItem = (db, s, more = {}) => ({ id: norm(s.name), label: s.name + star(db, s.name), group: s.level ? 'Level ' + s.level : 'Cantrip', data: s,
  sub: [SCHOOL[s.school], book(db, s.source), s.duration?.some(x => x.concentration) && 'Concentration', s.meta?.ritual && 'Ritual'].filter(Boolean).join(' / '),
  f: { School: SCHOOL[s.school] || s.school, 'Casting Time': (s.time || []).map(t => TIME[t.unit] || 'นานกว่า 1 Action'), Concentration: s.duration?.some(x => x.concentration) ? 'ใช่' : 'ไม่ใช่', Ritual: s.meta?.ritual ? 'ใช่' : 'ไม่ใช่', ความเสียหาย: (s.damageInflict || []).map(cap), 'Saving Throw': (s.savingThrow || []).map(cap), หนังสือ: book(db, s.source) }, ...more });
export function spellHtml(db, s) {
  if (!s) return none; const L = spellNote({ ...s, entries: [], entriesHigherLevel: null }).split('\n').filter(Boolean);
  return `<h3>${esc(s.name)}${star(db, s.name)}</h3><p class="mut">${esc(L[0])} / ${esc(book(db, s.source))}</p>${r08(db, s.name)}<ul class="facts">${L.slice(1).map(x => { const i = x.indexOf(':'); return `<li><b>${esc(x.slice(0, i))}</b> ${esc(x.slice(i + 1))}</li>`; }).join('')}</ul><div class="ent">${renderEntries(s.entries)}${s.entriesHigherLevel ? renderEntries(s.entriesHigherLevel) : ''}</div>`;
}

const rawItem = (db, w) => (db.itemsByName.get(norm(w.name)) || []).find(i => i.mastery && i.weaponCategory) || {};
export const weaponItem = (db, w, more = {}) => { const i = rawItem(db, w); return { id: norm(w.name), label: w.name, data: w, group: cap(w.category), sub: [w.mastery, i.dmg1 && `${i.dmg1} ${DMG[i.dmgType] || ''}`, w.ranged ? 'Ranged' : 'Melee'].filter(Boolean).join(' / '),
  f: { Mastery: w.mastery.split('/'), ชนิด: w.ranged ? 'Ranged' : 'Melee', Property: w.props.map(p => PROP[p]).filter(Boolean), ความเสียหาย: DMG[i.dmgType] || '' }, ...more }; };
export function weaponHtml(db, w) {
  if (!w) return none; const i = rawItem(db, w), text = w.mastery.split('/').map(n => (db.raw.itemMastery || []).find(x => x.name === n)).filter(Boolean);
  const rng = i.range ? `Range ${i.range} ft.` : '', p = w.props.map(x => (x === 'V' && i.dmg2 ? `Versatile (${i.dmg2})` : PROP[x])).filter(Boolean);
  return `<h3>${esc(w.name)}</h3><p class="mut">${cap(w.category)} ${w.ranged ? 'Ranged' : 'Melee'} Weapon</p><ul class="facts"><li><b>Damage</b> ${esc(i.dmg1 || '–')} ${esc(DMG[i.dmgType] || '')}</li>${p.length || rng ? `<li><b>Properties</b> ${esc([...p, rng].filter(Boolean).join(', '))}</li>` : ''}</ul><div class="ent">${text.map(t => `<h4>Mastery: ${esc(t.name)}</h4>${renderEntries(t.entries)}`).join('') || none}</div>`;
}

const moves = b => Object.keys(b.speed || {}).filter(k => ['fly', 'swim', 'climb', 'burrow'].includes(k)).map(k => ({ fly: 'บิน', swim: 'ว่ายน้ำ', climb: 'ปีน', burrow: 'ขุดดิน' })[k]);
export const beastItem = (db, b, more = {}) => ({ id: norm(b.name), label: b.name, data: b, group: 'CR ' + crText(crNum(b.cr)), rank: crNum(b.cr), sub: [(b.size || []).map(s => SIZE[s]).join('/'), 'HP ' + (b.hp?.average ?? '–'), ...moves(b)].join(' / '),
  f: { ขนาด: (b.size || []).map(s => SIZE[s]), การเคลื่อนที่: moves(b).length ? moves(b) : ['เดินอย่างเดียว'], Sense: (b.senses || []).map(s => cap(String(s).split(' ')[0])), Trait: (b.trait || []).map(t => t.name) }, ...more });
export const beastHtml = b => (b ? statHtml(b) : none);

export const optionItem = (db, name, more = {}) => { const o = optionData(db, name); return { id: norm(name), label: name + star(db, name), data: name, sub: book(db, o?.source), f: { หนังสือ: book(db, o?.source) }, ...more }; };
export const optionHtml = (db, name) => { const o = optionData(db, name); return `<h3>${esc(name)}${star(db, name)}</h3>${r08(db, name)}<div class="ent">${(o && renderEntries(o.entries)) || none}</div>`; };
export function choiceHtml(db, c, v, sheet) {
  const m = companionOf(db, c.id, v); if (m) return statHtml(m, { sheet, cls: c.c.cls, level: c.c.level }, c.label);
  const e = choiceEntries(db, c, v), row = c.id === 'landType' ? [] : choiceRow(db, c, v), s = row.length ? [] : choiceSpells(db, c, v);
  return `<h3>${esc(v)}</h3><p class="mut">${esc(c.label)}${star(db, c.label)}</p>${r08(db, c.label)}${row.length ? `<ul class="facts">${row.map(([k, x]) => `<li><b>${esc(k)}</b> ${esc(x)}</li>`).join('')}</ul>` : ''}${s.length ? `<ul class="facts"><li><b>Spell ที่ได้</b> ${esc(s.join(', '))}</li></ul>` : ''}<div class="ent">${e ? renderEntries(e) : s.length || row.length ? '' : none}</div>`;
}

// ---------- ร้านค้า ----------
const CATS = ['อาวุธ', 'ปืน (Novia)', 'กระสุน', 'เกราะ', 'Tool', 'อุปกรณ์', 'สัตว์พาหนะ', 'Potion', 'Spell Scroll', 'Trade Good / Bar', 'Spellcasting Service'];
const code = x => String(x?.uid || x || '').split('|')[0], ARMOR = { LA: 'Light Armor', MA: 'Medium Armor', HA: 'Heavy Armor', S: 'Shield' }, TOOL = { AT: "Artisan's Tools", INS: 'Musical Instrument', GS: 'Gaming Set', T: 'อื่น ๆ' };
const spellOf = (db, e) => (e.service ? db.spellByName.get(norm(e.name)) : db.spellByName.get(norm((/^Spell Scroll \((.+)\)$/.exec(e.name) || [])[1])));
/** ข้อมูลของของชิ้นนั้นจากหนังสือที่แคมเปญใช้ (C01) เท่านั้น เล่มอื่น = ไม่มีข้อมูล */
const bookItem = (db, name) => { const gun = NOVIA_GUNS.find(g => g.name === name); if (gun) return findItem(db, `${gun.name}|${gun.source}`); const i = (db.itemsByName.get(norm(name)) || [])[0]; return i && ITEM_BOOKS.includes(i.source) ? i : null; };
export function goodsItem(db, e, more = {}) {
  const sp = ['Spell Scroll', 'Spellcasting Service'].includes(e.cat) ? spellOf(db, e) : null, i = sp ? null : bookItem(db, e.name), t = code(i?.type), gun = e.cat.startsWith('ปืน') && NOVIA_GUNS.find(g => g.name === e.name);
  const f = {}, sub = [];
  if (sp) { Object.assign(f, { 'Spell Level': sp.level ? 'Level ' + sp.level : 'Cantrip', School: SCHOOL[sp.school], 'หนังสือของ Spell': book(db, sp.source) }); sub.push(f['Spell Level'], f.School); }
  else if (i) {
    if (i.weaponCategory) { const p = (i.property || []).map(x => PROP[code(x)]).filter(Boolean); Object.assign(f, { ประเภทอาวุธ: cap(i.weaponCategory), ระยะ: t === 'R' ? 'Ranged' : 'Melee', Mastery: (i.mastery || []).map(code), Property: p, ความเสียหาย: DMG[i.dmgType] || '' }); sub.push(`${i.dmg1 || ''} ${DMG[i.dmgType] || ''}`.trim(), code(i.mastery?.[0])); }
    if (ARMOR[t]) { f.ชนิดเกราะ = ARMOR[t]; sub.push(ARMOR[t], 'AC ' + (t === 'S' ? '+' + (i.ac || 2) : i.ac)); }
    if (e.cat === 'Tool') { f['ชนิดของ Tool'] = TOOL[t]; sub.push(TOOL[t]); } if (e.cat === 'Potion') { f.Rarity = cap(i.rarity); sub.push(f.Rarity); }
  }
  if (gun) sub.push(gun.telluria);
  return { id: e.id, label: e.name + (sp ? star(db, sp.name) : star(db, e.name)), group: e.cat, rank: CATS.indexOf(e.cat), data: e, sub: [coinText(e.cp) + (e.full ? ` (ลดจาก ${coinText(e.full)})` : ''), ...sub].filter(Boolean).join(' / '), f, lv: sp?.level ?? 0, ...more };
}
const price = (t, more) => `<p class="price"><b>${esc(t)}</b>${more ? ` <span class="mut">${esc(more)}</span>` : ''}</p>`;
/** คำอธิบายของในร้านหรือในตัว */
function thing(db, name) {
  const i = bookItem(db, name); if (!i) return '';
  if (/^(Camel|Elephant|Mastiff|Mule|Pony|Warhorse|Draft Horse|Riding Horse)$/.test(name)) { const b = db.beasts.find(x => x.name === name); if (b) return statHtml(b).replace(/^<h3>.*?<\/h3>/, ''); }
  const note = i.weaponCategory || ARMOR[code(i.type)] ? itemNote(db, name) : '';
  if (note) return note.split('\n\n').slice(1).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `${i.rarity && i.rarity !== 'none' ? `<p class="mut">${esc(cap(i.rarity))}</p>` : ''}${i.entries?.length ? renderEntries(i.entries) : ''}`;
}
export const ownText = (db, name) => thing(db, name);
const cut = e => (e.full ? `Crafter ลดจาก ${coinText(e.full)}` : '');
export function goodsHtml(db, e) {
  if (e.custom) return `<h3>${esc(e.name)}</h3><p class="mut">พิมพ์เอง</p>${price(coinText(e.cp), [cut(e), e.w ? `${e.w} lb.` : 'ต่อชิ้น'].filter(Boolean).join(' / '))}<div class="ent">${thing(db, e.name)}</div>`;
  if (['Spell Scroll', 'Spellcasting Service'].includes(e.cat)) {
    const sp = spellOf(db, e), mat = sp?.components?.m?.cost && e.cat === 'Spell Scroll' ? `รวมค่า Material ${coinText(sp.components.m.cost)}` : '';
    return price(coinText(e.cp), e.service ? 'ต่อครั้ง ไม่เพิ่มของใน Inventory' : 'ต่อม้วน ' + mat) + spellHtml(db, sp);
  }
  const rows = e.rows.length > 1 || (e.rows[0] && (e.rows[0][1] > 1 || e.rows[0][0] !== e.name)) ? `<h4>ลงใน Inventory เป็น</h4><p>${e.rows.map(([n, q]) => esc(n) + (q > 1 ? ' ×' + q : '')).join(', ')}</p>` : '', gun = NOVIA_GUNS.find(g => g.name === e.name && e.cat.startsWith('ปืน')), w = e.rows.length === 1 && e.rows[0][3] * e.rows[0][1];
  return `<h3>${esc(e.name)}${star(db, e.name)}</h3><p class="mut">${esc(gun ? gun.telluria : e.cat)}</p>${price(coinText(e.cp), [cut(e), w ? `${Math.round(w * 100) / 100} lb.` : ''].filter(Boolean).join(' / '))}${r08(db, e.name)}<div class="ent">${thing(db, e.name) || (rows ? '' : '<p class="mut">หนังสือมีแค่ราคาและน้ำหนัก</p>')}${rows}</div>`;
}
export function ownItem(db, i, more = {}) { const p = sellInfo(i); return { id: cellOf(i), label: i.name, data: i, sub: `มี ${i.qty}${p.cp ? ` / ขายชิ้นละ ${coinText(p.cp)}` : ''}`, f: { ขายได้: p.cp ? 'ใช่' : 'ไม่ใช่' }, ...(p.off ? { off: p.off } : {}), ...more }; }
export function ownHtml(db, i) { const p = sellInfo(i); return `<h3>${esc(i.name)}</h3><p class="mut">มีอยู่ ${i.qty} ชิ้น</p>${p.cp ? price('ขายชิ้นละ ' + coinText(p.cp), p.how) : ''}<div class="ent">${thing(db, i.name) || '<p class="mut">ไม่มีคำอธิบาย เพราะไม่ใช่ Item จากหนังสือที่แคมเปญใช้ หรือพิมพ์ชื่อเอง</p>'}</div>`; }
