// CC ของ Avrae: ดูจาก Sheet ว่าตัวละครมีความสามารถอะไรที่ใช้ได้จำกัดครั้ง แล้วสร้างข้อความให้คำสั่ง !hcc (avrae/hcc.txt) ไปวางใน Discord
// จำนวนครั้งและการคืนอ่านจากข้อความในหนังสือ ข้อที่ข้อความบอกไม่ครบหรือเป็นตารางอยู่ใน FIX, TABLE และ POOL
import { norm } from './rules/data.js';
import * as R from './rules/rules.js';
import { tagsToText } from './rules/render.js';
import { findItem } from './rules/equip.js';
import { replacedFeatures } from './rules/featurechoices.js';
import { getClass, getSubclass } from './rules/rules.js';

const AB = { strength: 'STR', dexterity: 'DEX', constitution: 'CON', intelligence: 'INT', wisdom: 'WIS', charisma: 'CHA' }, WORD = { once: 1, one: 1, twice: 2, two: 2, three: 3, four: 4, five: 5, six: 6 };
const bare = t => String(t).replace(/^[^:]+:\s*/, '');
const one = x => `max(1,${x})`;
/** ค่าของสูตร (มีแค่ตัวเลข + - * / max() floor() และชื่อย่อ) */
export function valueOf(expr, d) {
  const v = { PB: d.pb, ...Object.fromEntries(Object.entries(AB).map(([k, s]) => [s, d.ab[k.slice(0, 3)].mod])) };
  let t = String(expr).replace(/[A-Z]{2,3}/g, k => (k in v ? `(${v[k]})` : 'x')); if (!/^(?:[\d+\-*/(), ]|max|floor)+$/.test(t)) return NaN;
  t = t.replace(/max|floor/g, k => 'Math.' + k); return Math.floor(Function(`return (${t})`)());
}

/** "your Charisma modifier plus your Proficiency Bonus" → สูตร / อ่านไม่ออก = '' */
function amount(text, cast) {
  const t = text.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(), M = /(twice|half|three times)?\s*(\d+)?\s*(?:your|the) (?:(strength|dexterity|constitution|intelligence|wisdom|charisma|spellcasting ability|spellcasting) modifier|(proficiency bonus)|(?:\w+ )?(level))/ig;
  const parts = [...t.matchAll(M)]; if (!parts.length) return ''; let mod = false;
  const out = parts.map(m => { const x = m[3] ? (mod = true, AB[m[3].toLowerCase()] || cast) : m[4] ? 'PB' : 'LV', k = (m[1] || '').toLowerCase(); return k === 'twice' ? '2*' + x : k === 'three times' ? '3*' + x : k === 'half' ? `floor(${x}/2)` : x; });
  if (out.some(x => /undefined/.test(x))) return ''; const plus = /^\s*(\d+)\s*(?:\+|plus)/.exec(t); if (plus) out.unshift(plus[1]);
  return mod ? one(out.join('+')) : out.join('+');
}
const REST = String.raw`(?:finish|complete|completed|finished|taken?|take)[^.;]{0,30}?\b(?:(\d*d?\d+) )?(Short or Long|Long or Short|Long Rest or Short|Short Rest or Long|Long|Short|short or long|long|short) Rests?`;
const restOf = t => { const m = new RegExp(REST, 'i').exec(t); return !m ? null : { reset: /short/i.test(m[2]) ? 'short' : 'long', many: m[1] && m[1] !== '1' ? m[1] : '' }; };
const CANT = /\byou (?:can't|cannot|can’t)[^.]*?\buntil (?:after )?(?:you |the )?(?:either )?(?:[^.]{0,90}?)(?:finish|complet|taken?)\w*[^.]*?\brests?/i;
/** ข้อความของความสามารถหนึ่งหัวข้อ → { max, reset, plus1, many, each } หรือ null */
export function limitOf(text, cast = '') {
  const t = text.replace(/’/g, "'").replace(/\s+/g, ' '); let m;
  const after = i => restOf(t.slice(i)) || restOf(t), done = (max, i, more = {}) => { const r = after(i); return r && max ? { max, reset: r.reset, many: r.many, ...(/regain (?:one|1)(?: of (?:its|your|the))? expended \w+[^.]*?when you finish a Short Rest/i.test(t) ? { reset: 'long', plus1: true } : {}), ...more } : null; };
  if ((m = /\b(?:number|total number) of times (?:per day )?equal to ([^.;:]+)/i.exec(t)) && !/^[^.]*hit points equal/i.test(m[0])) { const x = amount(m[1].split(/,? (?:and|but|or until|without|regaining|expending)\b(?! your| the )/i)[0], cast); const r = done(x, m.index); if (r) return r; }
  if ((m = /\b(?:have|possess|with) (?:a )?(?:number|pool) of ([A-Z][\w' ]*?(?:Points|Dice|Charges)) equal to ([^.;:]+)/.exec(t)) && !/Hit Points$/.test(m[1])) { const r = done(amount(m[2].split(/ and /)[0], cast), m.index, { pool: m[1] }); if (r) return r; }
  if ((m = /\b(?:use|do|take|cast|deal|invoke|perform)\b[^.]{0,80}?\b(once|twice|(?:two|three|four|five|six) times)\b(?! (?:per|on each|on your|before)[^.]*turn)[^.]*(?:\.[^.]*){0,3}?\bregain[^.]*?\b(?:uses?|ability|it)\b[^.]*?\bRest/i.exec(t)) && !/per turn/i.test(m[0].slice(0, 90))) { const r = done(WORD[m[1].split(' ')[0].toLowerCase()], m.index); if (r) return r; }
  if ((m = /\bonce per (?:(Short or Long|Long|Short) Rest|day)\b/i.exec(t))) return { max: 1, reset: /short/i.test(m[1] || '') ? 'short' : 'long' };
  if ((m = CANT.exec(t)) && !/(?:benefit from (?:it|more|this)|have more than|exceed)/i.test(m[0])) { const each = /(?:cast|use) (?:that|the same) spell|that spell can't|can't use that ["“]?Spell/i.test(m[0]); return done(1, m.index, each ? { each } : {}); }
  if ((m = /\b(?:regain|recover) the ability to (?:do so|cast|use)[^.]*?\bRest/i.exec(t))) return done(1, m.index);
  return null;
}

/** ข้อความของหัวข้อเอง ไม่รวมหัวข้อย่อยที่มีชื่อ และรายการหัวข้อย่อย */
export function sections(name, entries, out = []) {
  const own = [], sub = [], spells = new Set();
  const walk = e => {
    if (typeof e === 'string') { for (const m of e.matchAll(/\{@spell ([^|}]+)/g)) spells.add(m[1]); own.push(tagsToText(e)); return; }
    if (Array.isArray(e)) return e.forEach(walk); if (!e || typeof e !== 'object') return;
    if (e.name && e.entries && e.type !== 'item') { sub.push(e); return; }
    if (e.type === 'item' && e.name) { const x = sections(e.name, e.entries || e.entry || [])[0]; if (limitOf(x.text, 'INT')) { sub.push({ name: e.name.replace(/[.:]$/, ''), entries: e.entries || [e.entry] }); return; } }
    if (e.type === 'table') return (e.rows || []).forEach(r => walk(r.row || r));
    walk(e.entries || e.items || e.entry || []); };
  walk(entries); out.push({ name: tagsToText(name), text: own.join(' '), spells: [...spells] }); sub.forEach(e => sections(e.name, e.entries, out)); return out;
}

// ---------- ค่าที่อ่านจากข้อความตรง ๆ ไม่ได้ ----------
const step = (lv, ...rows) => rows.reduce((v, [from, n]) => (lv >= from ? n : v), 0);
/** ตารางของ Class: [ชื่อ CC, หัวตารางหรือฟังก์ชัน, คืนเมื่อ, ได้ 1 ตอน Short Rest] */
const TABLE = {
  Barbarian: [['Rage', 'Rages', 'long', 1]], Bard: [['Bardic Inspiration', l => l && one('CHA'), l => (l >= 5 ? 'short' : 'long')]],
  Cleric: [['Channel Divinity', 'Channel Divinity', 'long', 1]], Druid: [['Wild Shape', 'Wild Shape', 'long', 1]], Paladin: [['Lay on Hands', l => l * 5, 'long'], ['Channel Divinity', 'Channel Divinity', 'long', 1]],
  Fighter: [['Second Wind', 'Second Wind', 'long', 1], ['Action Surge', l => step(l, [2, 1], [17, 2]), 'short'], ['Indomitable', l => step(l, [9, 1], [13, 2], [17, 3]), 'long']],
  Monk: [['Focus Points', 'Focus Points', 'short']], Ranger: [['Favored Enemy', 'Favored Enemy', 'long']], Sorcerer: [['Sorcery Points', 'Sorcery Points', 'long']],
  Warlock: [[11, 6], [13, 7], [15, 8], [17, 9]].map(([at, s]) => [`Mystic Arcanum (Level ${s})`, l => (l >= at ? 1 : 0), 'long']),
  Wizard: [['Arcane Recovery', l => (l ? 1 : 0), 'long']],
};
const CHARGES = [0, 0, 1, 1, 3, 3, 3, 3, 5, 5, 5, 5, 7, 7, 9, 9, 11, 11, 11, 13], TORTURE = ['Combing', 'Enucleation', 'Hamstringing', 'Nerve Scraping', 'Throat Chop', 'Tympanic Rupture'];
const PSI = l => step(l, [3, 4], [5, 6], [9, 8], [13, 10], [17, 12]), PSID = l => step(l, [3, 6], [5, 8], [11, 10], [17, 12]);
/** กองเต๋าหรือแต้มของ Subclass: 'Class|ชื่อใน Sheet' → [ชื่อ CC, จำนวนตาม Level, คืนเมื่อ, ได้ 1 ตอน Short Rest] */
const POOL = {
  'Barbarian|Zealot': [['Warrior of the Gods (d12)', l => step(l, [3, 4], [6, 5], [12, 6], [17, 7]), 'long']],
  'Fighter|Battle Master': [[l => `Superiority Dice (d${step(l, [3, 8], [10, 10], [18, 12])})`, l => step(l, [3, 4], [7, 5], [15, 6]), 'short']],
  'Fighter|Psi Warrior': [[l => `Psionic Energy Dice (d${PSID(l)})`, PSI, 'long', 1]], 'Rogue|Soulknife': [[l => `Psionic Energy Dice (d${PSID(l)})`, PSI, 'long', 1]],
  'Fighter|Barrow Guard': [[l => `Draugr Dice (d${PSID(l)})`, PSI, 'long', 1]],
  'Fighter|Couatl Herald': [[l => `Mercy Dice (d${step(l, [3, 6], [10, 8], [18, 10])})`, l => step(l, [3, 3], [7, 4], [15, 5]), 'short']],
  'Fighter|Sorrow Knight': [[l => `Despairing Strike Dice (d${step(l, [3, 8], [10, 10], [15, 12])})`, l => step(l, [3, 3], [10, 4], [15, 5]), 'short']],
  'Rogue|Blade of Radiance': [['Divine Points', () => one('1+WIS'), 'short']], 'Rogue|Misfortune Bringer': [['Jinx Points', l => step(l, [3, 4], [13, 6]), 'short']],
  'Warlock|Celestial': [['Healing Light (d6)', l => l + 1, 'long']], 'Druid|Dreams': [['Balm of the Summer Court (d6)', l => l, 'long']],
  'Wizard|Sangromancer': [['Sangromancy Dice (d12)', l => l + 1, 'long', 1]], 'Cleric|Nornbound': [['Skeins', () => 2, 'long']],
  'Wizard|Diviner': [['Portent', l => step(l, [3, 2], [14, 3]), 'long']],
  'Wizard|Abjurer': [['Arcane Ward HP', l => `${2 * l}+INT`, 'none']],
  'Rogue|Runetagger': [['Rune Points', () => 4, 'short']], 'Rogue|Sanguine Thief': [['Sangromancy Dice (d8)', l => Math.ceil(l / 2), 'long']],
  'Rogue|Phantom': [['Soul Trinkets', l => step(l, [9, 2], [13, 3], [17, 4]), 'long', 0, 2]], 'Sorcerer|Crimson': [['Blood Well', () => 1, 'long']],
  'Fighter|Living Crucible': [['Compounds', l => one(`${step(l, [3, 1], [7, 3], [18, 5])}+CON`), 'long'], ['Toxin Transmutation', l => step(l, [15, 1]), 'long']],
  'Wizard|Philosopher': [['Quintessence', () => 'max(2,2*INT)', 'none']], 'Wizard|Materializer': [['Cube Detonation', () => one('INT'), 'long']],
  'Wizard|War Magic': [['Power Surge', l => l >= 6 && one('INT'), 'long', 0, 1]], 'Artificer|Maverick': [['Arcane Charges', l => CHARGES[l - 1], 'long']],
  'Warlock|Coven': [["Hag's Eye: Bestow Curse", l => step(l, [10, 1]), 'long']], 'Bard|Spirits': [['Spiritual Manifestation: Modify', l => step(l, [6, 1]), 'short']],
  'Monk|Celestial': ['Dream', 'Scrying'].map(n => [`Celestial Emissary: ${n}`, l => step(l, [11, 1]), 'long']),
};
/** แก้ผลของหัวข้อเดียว: null = ไม่ต้องทำ CC / ฟังก์ชันรับ (Level ของ Class) */
const FIX = {
  [norm('Greater Divine Intervention')]: null, [norm('Improved Steal Luck')]: null, [norm('Master of Runes')]: null, // เปลี่ยน CC ที่มีอยู่แล้ว
  [norm('Steal Luck')]: l => (l >= 17 ? { max: 3, reset: 'long' } : {}), [norm('Threatening Presence')]: l => ({ max: l >= 15 ? 3 : 2 }), [norm('Envenomed Attack')]: l => (l >= 11 ? { reset: 'short' } : {}),
  [norm('Unstoppable Assault')]: () => ({ max: 1 }), [norm('Hand of Ultimate Mercy')]: () => ({ max: 1 }), [norm('Spell-Storing Item')]: () => ({ max: 'max(2,2*INT)', reset: 'none' }), [norm('Open Market')]: () => ({ reset: 'short' }),
  [norm('Signature Spells')]: (l, d) => { const q = d.levelRows.flatMap(r => r.lv.fc?.signatureSpells || []).filter(Boolean); return q.length === 2 ? { each: true, spells: q } : { max: 2 }; }, [norm('"Spells"')]: () => ({ each: true, spells: ['Burning Hands', 'Magic Missile', 'Shield'] }),
  [norm('Serpentine Spellcasting')]: l => ({ each: true, spells: l >= 3 ? ['Suggestion'] : [] }), [norm('Torturer Techniques')]: () => ({ each: true, spells: TORTURE }), [norm('Lunar Phenomenon')]: () => ({ each: true, spells: ['Full Moon', 'New Moon', 'Crescent Moon'] }), [norm('Waxing and Waning')]: () => ({ each: true, spells: ['Full Moon', 'New Moon', 'Crescent Moon'] }),
  [norm('Recover Vitality')]: () => ({ max: 10, reset: 'long', pool: 'Boon of Recovery (d10)' }), [norm('Sanguine Potency')]: () => ({ max: 2, reset: 'long', pool: 'Sanguine Potency (d12)' }), [norm('Metamagic Adept')]: () => ({ max: 2, reset: 'long' }),
  [norm('Shrouding Spells')]: (l, d, f) => { const a = f?.choices?.ability || f?.data?.ability?.map(x => Object.keys(x)[0]).find(k => k in d.ab); return { max: d.ab[a] ? one(a.toUpperCase()) : 1, reset: 'long' }; },
};
/** หัวข้อที่ชื่อบอกไม่ได้ว่าเป็นของ Feature ไหน */
const NAME = { [norm('Temporary Hit Points')]: 'Tireless' };

const CAST = { Bard: 'CHA', Cleric: 'WIS', Druid: 'WIS', Paladin: 'CHA', Ranger: 'WIS', Sorcerer: 'CHA', Warlock: 'CHA', Wizard: 'INT', Artificer: 'INT' };
const tableAt = (cls, label, l) => { for (const g of cls.classTableGroups || []) { const i = (g.colLabels || []).indexOf(label); if (i < 0) continue; const v = g.rows[l - 1][i], n = +(v?.value ?? v); return Number.isFinite(n) ? n : 0; } return 0; };
const clean = s => String(s).replace(/[.$|;\n\\{}<>"“”„‟«»‹›「」『』《》〈〉]/g, '').replace(/(^|\s)['‘’]/g, '$1').replace(/’/g, "'").replace(/\s+/g, ' ').trim();

/** ข้อมูลตัวละคร (stateOf) + Sheet → [{ name, max, reset, plus1, by, to, note, from }] */
export function countersOf(db, s, st, d) {
  const list = [], by = new Map(), add = c => { c.name = clean(c.name); const k = norm(c.name); if (!c.max || by.has(k) || !(valueOf(c.max, d) > 0)) return; by.set(k, c); list.push(c); };
  const lvOf = n => db.spellByName.get(norm(n))?.level || 0, spellName = n => db.spellByName.get(norm(n))?.name || n;
  const hd = {}; for (const r of d.levelRows) { const f = r.cls.hd?.faces || 8; hd[f] = (hd[f] || 0) + 1; }
  for (const f of Object.keys(hd).sort((x, y) => y - x)) add({ name: `Hit Dice (d${f})`, max: String(hd[f]), reset: 'long', from: 'Hit Dice' });
  const replaced = replacedFeatures(st), seen = [], CD = d.classOrder.filter(c => ['Cleric', 'Paladin'].includes(c)).length > 1;
  /** head = คำนำหน้าชื่อของหัวข้อย่อยใน Feat / free = Spell ที่ Species หรือ Feat ให้ตาม Level ตอนนี้ */
  const take = (name, entries, from, { lv = d.level, cast = '', head = '', free = null, feat = null } = {}) => { for (const x of sections(name, entries)) {
    seen.push(x); const k = norm(x.name), fix = FIX[k], base = limitOf(x.text, cast); if (fix === null || (!fix && !base)) continue;
    const got = { ...base, ...fix?.(lv, d, feat) }; if (!got.max) continue; const max = String(got.max).replace(/LV/g, lv);
    const from5 = /^[^.]*?\b(?:character level (\d+)|(\d+)(?:st|nd|rd|th) level)/i.exec(x.text), at = +(from5?.[1] || from5?.[2] || 0);
    if (from === 'Species' && !free?.length && /^(?:when|once|starting|beginning|at|you gain)/i.test(x.text) && at > d.level) continue;
    const label = NAME[k] || x.name, title = got.pool || (head && norm(label) !== norm(head) ? `${head}: ${label}` : label), c = { max, reset: got.many ? 'none' : got.reset, plus1: !!got.plus1, from, ...(got.many ? { note: `คืนเมื่อจบ Long Rest ${got.many} ครั้ง` } : {}) };
    let each = got.spells || null; const casts = max === '1' && /\bcast\b/i.test(x.text);
    if (!each && free && casts) { const told = new Set(x.spells.map(norm)), mine = free.filter(n => told.has(norm(n))), rest = free.filter(n => !told.has(norm(n))); each = got.each ? free : mine.length ? mine : from === 'Species' ? (free.declared && x.spells.some(lvOf) ? [] : null) : x.spells.some(lvOf) ? null : rest.length === 1 ? null : rest; if (each?.length === 1 && !got.each) each = null; }
    else if (!each && got.each) each = x.spells.filter(lvOf);
    if (each && !each.length && (got.spells || free?.declared)) continue;
    if (!each?.length) add({ name: title, ...c }); else for (const n of new Set(each)) add({ name: `${title}: ${spellName(n)}`, ...c });
  } };
  for (const cn of d.classOrder) {
    const rows = d.levelRows.filter(r => r.clsName === cn), l = rows.length, cls = getClass(db, cn), sc = d.subclasses[cn], sub = sc?._camp?.sheet, base = new Set([...(TABLE[cn] || []).map(t => norm(t[0])), 'mysticarcanum', 'monksfocus', 'fontofmagic', 'spellcasting']), pools = POOL[`${cn}|${sub}`] || [];
    for (const [n, get, reset, plus1, to] of [...(TABLE[cn] || []), ...pools]) add({ name: (typeof n === 'function' ? n(l) : n) + (CD && n === 'Channel Divinity' ? ` (${cn})` : ''), max: String((typeof get === 'string' ? tableAt(cls, get, l) : get(l)) || 0), reset: typeof reset === 'function' ? reset(l) : reset, plus1: !!plus1, ...(to ? { to } : {}), from: pools.some(q => q[0] === n) ? `${sub} ${cn}` : cn, ...(n === 'Arcane Recovery' ? { note: `คืน Spell slot รวมไม่เกิน Level ${Math.ceil(l / 2)}` } : {}) });
    for (const r of rows) {
      for (const f of R.classFeaturesAt(db, cls, r.classLevel)) if (f.data && !replaced.has(`${cn}|${f.data.name}`)) { if (base.has(norm(f.data.name))) seen.push(...sections(f.data.name, f.data.entries)); else take(f.data.name, f.data.entries, cn, { lv: l, cast: CAST[cn] }); }
      const q = r.lv.subclass ? getSubclass(db, cn, r.lv.subclass) : sc; if (q) for (const f of R.subclassFeaturesAt(db, q, r.classLevel)) if (f.data) take(f.data.name, f.data.entries, `${sub} ${cn}`, { lv: l, cast: CAST[cn] || 'INT' });
    }
  }
  const given = (test, more) => Object.assign(d.grants.filter(g => test(g) && g.kind !== 'expanded').flatMap(g => [...(g.fixed || []), ...(g.picked || [])]).filter(lvOf), more);
  if (d.race) { const free = given(g => /^species/.test(g.id), { declared: !!d.race.additionalSpells?.length }); for (const e of d.race.entries || []) if (e?.name && e.entries) take(e.name, e.entries, 'Species', { free }); }
  for (const f of d.feats) if (f.data) { const list = f.variant && norm(f.variant) !== norm(f.data.name) ? ` (${bare(f.variant).replace(/^./, x => x.toUpperCase())})` : ''; take(f.data.name, f.data.entries, 'Feat', { head: f.data.name + list, feat: f, free: given(g => g.id.split('|').includes(f.slot) || g.id.startsWith(f.slot), {}) }); }
  for (const o of d.optionals) for (const n of o.chosen) { const q = db.campaign.otherOptions.find(x => x.sheet === n), f = q && db.optionalfeatures.find(x => x.name === q.name && x.source === q.source); if (f) take(f.name, f.entries, o.name, { lv: d.classLevels[o.cls] || d.level, cast: CAST[o.cls], head: /talent/i.test(o.name) ? o.name : '' }); }
  if (d.classLevels.Fighter >= 15) for (const c of list) if (/ Rune$/.test(c.name) && d.subclasses.Fighter?._camp?.sheet === 'Rune Knight') c.max = '2';
  // Feature ที่เปลี่ยนการคืนของ CC อื่น (Font of Inspiration, Improved Warding Flare, Refreshed Genius)
  for (const x of seen) for (const c of list) {
    const n = c.name.replace(/ \(.*\)$/, ''), t = x.text; if (norm(x.name) === norm(c.name) || !t.toLowerCase().includes(n.toLowerCase())) continue; const q = n.replace(/[^\w ]/g, '.');
    const back = k => new RegExp(`regain ${k} (?:of )?(?:your )?expended uses? of (?:your |the )?${q}\\b[^.]*?when you finish a Short`, 'i').test(t) || new RegExp(`finish a Short Rest, you regain ${k} expended uses? of (?:your |the )?${q}\\b`, 'i').test(t);
    if (back('all')) { c.reset = 'short'; c.plus1 = false; } else if (c.reset === 'long' && back('one')) c.plus1 = true;
  }
  if (d.feats.some(f => norm(f.name) === 'superiorshifting')) for (const c of list) if (/^Shifting \(/.test(c.name)) Object.assign(c, { max: `${c.max}+1`, plus1: true });
  for (const i of s.items) { const c = itemCounter(db, i.name); if (c) add(c); }
  return list;
}

const fold = c => [c.name, c.max, { short: 's', long: 'l', none: 'n' }[c.reset] + (c.plus1 ? '+' : '') + (c.by ? c.by : '') + (c.to ? '=' + c.to : '')].join('|');
export const LIMIT = 1900; // Discord ให้ 2,000 ตัวอักษรต่อข้อความถ้าไม่มี Nitro
/** → ข้อความที่คัดลอกไปวางใน Discord ปกติข้อความเดียว ยาวเกินแบ่งเป็น 1/2, 2/2 / บรรทัด: ชื่อ|จำนวน|คืนเมื่อ (s l n, + = ได้ 1 ตอน Short Rest, เต๋า = คืนเท่านั้น, =N = ตั้งเป็น N) */
export function commandsOf(list, s, prefix = '!') {
  const lines = list.map(fold); if (s.dt != null) lines.push(`DT|${Math.floor(s.dt)}`); const parts = [[]]; let n = 40 + s.name.length;
  for (const x of lines) { if (n + x.length + 1 > LIMIT) { parts.push([]); n = 40 + s.name.length; } parts[parts.length - 1].push(x); n += x.length + 1; }
  return parts.map((p, i) => [`${prefix}hcc set ${i + 1}/${parts.length} ${clean(s.name)}`, ...p].join('\n'));
}

/** Magic Item ที่มี charge หรือใช้ได้วันละครั้ง (รุ่งสางของหนังสือ = Long Rest ใน Avrae) */
export function itemCounter(db, name) {
  const it = findItem(db, name); if (!it || !it.rarity || ['none', 'unknown', 'unknown (magic)'].includes(it.rarity)) return null; const text = sections(it.name, it.entries || []).map(x => x.text).join(' '), dawn = /\b(?:next dawn|at dawn|next dusk|at dusk)\b/i, more = { name: clean(name), from: 'Magic Item' };
  if (+it.charges) { const back = it.recharge || dawn.test(text) || /Long Rest/.test(text), by = (/\{@dice ([^}|]+)/.exec(it.rechargeAmount) || [])[1] || (it.rechargeAmount && +it.rechargeAmount < +it.charges ? String(it.rechargeAmount) : ''); return { ...more, max: +it.charges, reset: back ? 'long' : 'none', by: by.replace(/\s/g, '') }; }
  if (/can't [^.]*?(?:until|before) (?:the|its) next dawn/i.test(text)) return { ...more, max: 1, reset: 'long' };
  const l = limitOf(text); return l && Number.isFinite(+l.max) ? { ...more, max: l.max, reset: l.reset } : null;
}
