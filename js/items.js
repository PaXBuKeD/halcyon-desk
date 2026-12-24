// แปลง Spell อาวุธ สัตว์ และตัวเลือกเป็นรายการในหน้าต่างเลือก พร้อมตัวกรองและคำอธิบาย
import { norm } from './rules/data.js';
import { renderEntries } from './rules/render.js';
import { crNum, crText } from './rules/wildshape.js';
import { companionOf, statHtml } from './statblock.js';
import { spellNote } from './rules/spellnote.js';
import { optionData, choiceEntries, choiceSpells, choiceRow } from './rest.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SCHOOL = { A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation' }, TIME = { action: 'Action', bonus: 'Bonus Action', reaction: 'Reaction' };
const DMG = { S: 'Slashing', P: 'Piercing', B: 'Bludgeoning', O: 'Force', N: 'Necrotic', R: 'Radiant' }, PROP = { F: 'Finesse', L: 'Light', H: 'Heavy', R: 'Reach', T: 'Thrown', V: 'Versatile', '2H': 'Two-Handed', A: 'Ammunition', LD: 'Loading', AF: 'Ammunition', RLD: 'Reload' }, SIZE = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
const R08 = 'https://app.notion.com/p/42a924cae7f881c7a183d5042e846409', cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
const book = (db, s) => db.campaign.sourceAbbr[s] || s || '', tuned = (db, n) => db.campaign.r08.some(x => norm(x) === norm(n)), star = (db, n) => (tuned(db, n) ? '*' : '');
const r08 = (db, n) => (tuned(db, n) ? `<p class="wrn">* แคมเปญนี้ปรับกฎ <a href="${R08}" target="_blank" rel="noopener">อ่านที่ R08</a></p>` : '');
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
  return `<h3>${esc(v)}</h3><p class="mut">${esc(c.label)}</p>${row.length ? `<ul class="facts">${row.map(([k, x]) => `<li><b>${esc(k)}</b> ${esc(x)}</li>`).join('')}</ul>` : ''}${s.length ? `<ul class="facts"><li><b>Spell ที่ได้</b> ${esc(s.join(', '))}</li></ul>` : ''}<div class="ent">${e ? renderEntries(e) : s.length || row.length ? '' : none}</div>`;
}
