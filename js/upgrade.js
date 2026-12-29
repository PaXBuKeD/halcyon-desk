// Sheet เก่า → GSheet 2.1: อ่านทุกรุ่นที่ผู้เล่นใช้อยู่ แล้วคิดว่าต้องเขียนอะไรลงแท็บใหม่ (ไม่แตะหน้าเว็บ เทสต์ใน Node ได้)
// รุ่นที่รู้จัก: v1.4 ของ Avrae / v2.1 ของ Avrae / 2.1 ที่มีแท็บ Config / 2.1 ที่มีแท็บ Engine / 2.1 ที่เหลือ 3 แท็บ ทุกรุ่นยกเว้น v1.4 ใช้ตำแหน่งช่องเดียวกัน
import { norm } from './rules/data.js';
import * as R from './rules/rules.js';
import { build21Payload } from './rules/sheet21.js';
import { classString, gearSheetName } from './rules/sheet.js';
import { featureGroups, layoutFeatures } from './rules/sheetv4.js';
import { spellNote } from './rules/spellnote.js';
import { stateOf, spellOf, bare } from './levelup.js';
import { ownLines } from './rebuild.js';
import { parseClasses } from './rest.js';
import { ATK, GEAR } from './oldkinds.js';
export { kindOf } from './oldkinds.js';
import { parseSheet, at, colNum, SIGN, SPELLS, spellSlots, BAGS, MONEY, FEATS } from './sheet21.js';

const text = v => String(v ?? '').trim(), range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), uniq = a => [...new Map(a.filter(Boolean).map(x => [norm(x), x])).values()], num = v => (text(v) !== '' && Number.isFinite(+text(v).replace(/,/g, '')) ? +text(v).replace(/,/g, '') : null);
const put = (rows, a, v) => { const m = /^([A-Z]+)(\d+)$/.exec(a), r = m[2] - 1; while (rows.length <= r) rows.push([]); rows[r] = rows[r] || []; rows[r][colNum(m[1]) - 1] = v; };
/** v1.4 เก็บเกือบทุกอย่างไว้คนละช่อง ย้ายมาตำแหน่งของ 2.1 ก่อน แล้วที่เหลือใช้ทางเดียวกัน */
function from14(tabs) {
  const old = tabs['v1.4'], m = old.map(r => [...(r || [])]), inv = [], g = a => at(old, a), notes = {};
  for (const c of FEATS.cols) for (const r of range(...FEATS.rows)) put(m, c + r, '');
  for (const r of [15, 20, 25, 30, 35, 40]) put(m, 'C' + (r + 1), g('C' + r));
  put(m, 'AJ11', g('Z5')); put(m, 'AJ28', g('Z7'));
  [...range(45, 56).map(r => g('Z' + r)), ...range(45, 56).map(r => g('AH' + r)), ...range(53, 55).map(r => g('C' + r))].filter(x => text(x)).forEach((x, i) => put(m, ['C', 'P'][Math.floor(i / 26)] + (59 + i % 26), x));
  // แถว 49–52: "Proficient in Tools: ..." เป็นข้อความเดียว
  const after = r => text(g('C' + r)).replace(/^[^:]*:\s*/, ''); for (const [r, to] of [[51, 'I51'], [52, 'I52']]) put(m, to, after(r));
  for (const r of range(45, 56)) put(m, 'AC' + r, ''); range(32, 42).map(r => g('AI' + r)).filter(x => text(x)).slice(0, 12).forEach((x, i) => put(m, 'AC' + (45 + i), x));
  range(37, 42).forEach(r => put(m, 'R' + r, ''));
  for (const r of range(60, 83)) for (const cols of BAGS) for (const c of cols) { put(inv, c + (r - 57), g(c + r)); }
  for (const [k, r] of [['cp', 60], ['sp', 63], ['ep', 66], ['gp', 69], ['pp', 72]]) put(inv, MONEY[k], g('D' + r));
  return { ...tabs, 'v2.1': m, Inventory: inv };
}
/** บรรทัดในรายการ Feature ของรุ่นเก่า → ชื่อเปล่า พร้อมหมวดที่ stateOf ใช้ */
const WORD = /^(class|subclass|origin|race|species|racial|general|other|epic boon|feats?|fighting styles?|totems?|ability score improvement|asi|notes?|-|\+ \d+ more)\s*$/i;
function cleanLine(db, t, head, own) {
  const names = db.campaign.classes.map(c => c.name).join('|'), out = []; let x = text(t).replace(/^[\^•*-]+\s*/, '').replace(/\s+/g, ' '); if (!x || WORD.test(x) || /^(ORIGIN|CLASS):/.test(x) || new RegExp(`^(class|subclass|race|species)\\s*[:-]`, 'i').test(x) || own.has(norm(x))) return out; // ชื่อ Class ของตัวเอง = หัวข้อ / Class อื่น = ตัวเลือกของ Feature เช่น Talented Adventurer
  let m = /^(racial|species)\s*-\s*/i.exec(x); if (m) return out; m = /^(dark gift feat|origin feat|feat)\s*[-:]\s*(.+)$/i.exec(x); if (m) return [{ text: featName(db, m[2]), head: 'FEATS' }];
  x = x.replace(new RegExp(`^(${names}) \\d+ · `, 'i'), '').replace(/^level \d+\s*[:-]\s*/i, ''); if (!x || WORD.test(x)) return out;
  if (/^feat\s*[:-]\s*/i.test(x)) return [{ text: featName(db, x.replace(/^feat\s*[:-]\s*/i, '')), head: 'FEATS' }]; if (new RegExp(`^(${names}) subclass\\s*:`, 'i').test(x) || new RegExp(`^(${names}) subclass$`, 'i').test(x)) return out;
  m = /^(?:primal|divine) order\s*[:(-]\s*(\w+)\)?$/i.exec(x); if (m) return [{ text: m[1], head: 'CLASS' }];
  if (/^fighting style:\s*\S/i.test(x)) return [{ text: bare(x), head: 'FEATS' }];
  m = /^(metamagic|maneuvers?|eldritch invocations?|invocations?)( options)?:\s*(.+,.+)$/i.exec(x); if (m) return m[3].split(',').map(n => ({ text: n.trim(), head: '' }));
  if (R.featPickerItems(db, ['fightingStyles']).some(f => norm(bare(f.label)) === norm(x))) return [{ text: x, head: 'FEATS' }]; // จดแค่ชื่อ เช่น Archery ไม่มีหัวข้อบอกว่าเป็น Fighting Style
  return [{ text: x, head }];
}
const featName = (db, t) => { const x = text(t).replace(/\s*:\s*(strength|dexterity|constitution|intelligence|wisdom|charisma)\s*\+\d.*$/i, ''); return x; };

const inBrackets = s => (/\(([^)]*)\)\s*$/.exec(s) || [])[1] || '';
/** ชื่อเผ่าใน Sheet เก่า → ชื่อในทะเบียน Species ของแคมเปญ */
export function findSpecies(db, name) {
  const L = db.campaign.species, n = norm(name), base = norm(text(name).replace(/\s*\([^)]*\)\s*$/, '')), more = inBrackets(text(name)); if (!n) return {};
  const hit = L.find(x => norm(x.sheet) === n) || L.find(x => norm(x.display) === n) || L.find(x => norm(x.display) === base) || (l => (l.length === 1 ? l[0] : null))(L.filter(x => [x.race, inBrackets(x.sheet), inBrackets(x.sheet).split(', ').reverse().join(' ')].some(y => y && norm(y) === n || norm(y || '') === base)));
  if (!hit) return {}; const v = more && hit.chooseVersion ? R.speciesVersions(db, hit).map(x => x._versionName).filter(x => norm(x).includes(norm(more))) : []; return { sheet: hit.sheet, version: v.length === 1 ? v[0] : '' }; // ตรงหลายสาย เช่น Alraune (Mandrake) ให้ดูจาก Trait แทน
}
export function findBackground(db, name) { const L = db.campaign.backgrounds, n = norm(name), b = norm(text(name).replace(/\s*\([^)]*\)\s*$/, '')); return n ? (L.find(x => norm(x.sheet) === n) || L.find(x => norm(x.display) === n || norm(x.name) === n) || L.find(x => norm(x.display) === b || norm(x.name) === b || norm(inBrackets(x.sheet)) === n))?.sheet || '' : ''; }
/** "Path of the Primal Spirit Barbarian", "Paladin Slaughter" → [{cls, sub, level}] */
export function findClasses(db, cls, level) {
  const list = parseClasses(db, text(cls), level); if (list.length) return list; const names = db.campaign.classes.map(c => c.name), c = names.find(n => norm(cls).includes(norm(n))); return c ? [{ cls: c, level: level || 1, sub: '' }] : [];
}

/** → ข้อมูลแบบเดียวกับ parseSheet แต่ชื่อเป็นของแคมเปญแล้ว พร้อมสิ่งที่ยังต้องถาม */
export function readOld(db, kind, raw, notes = {}, fix = {}) {
  const tabs = kind === '1.4' ? from14(raw) : raw, main = tabs['v2.1'].map(r => [...(r || [])]); put(main, SIGN.cell, SIGN.starts); const s = parseSheet({ ...tabs, 'v2.1': main }), cfg = raw.Config || raw.Engine || [], ask = [], info = [];
  s.raw = tabs; s.kind = kind; s.oldLines = s.lines.map(l => l.text);
  const cls = findClasses(db, s.cls, s.level).map(c => ({ ...c })), level = cls.reduce((n, c) => n + c.level, 0); if (fix.sub) for (const c of cls) if (fix.sub[c.cls]) c.sub = fix.sub[c.cls];
  if (!cls.length) ask.push({ id: 'cls', title: 'อ่าน Class ไม่ออก', now: s.cls }); else for (const c of cls) if (!c.sub && c.level >= R.subclassLevel(R.getClass(db, c.cls)) || fix.sub?.[c.cls]) ask.push({ id: 'sub:' + c.cls, title: `Subclass ของ ${c.cls}`, now: s.cls, options: R.campSubclasses(db, c.cls).map(x => x.sheet), pick: c.sub || '' });
  s.clsOld = s.cls; s.level = level || s.level; s.cls = cls.map(c => `${c.sub ? c.sub + ' ' : ''}${c.cls} ${c.level}`).join(' / ') || s.cls;
  const sp = fix.species ? { sheet: fix.species } : findSpecies(db, s.species), bg = fix.background || findBackground(db, s.background); s.speciesOld = s.species; s.backgroundOld = s.background;
  if (!sp.sheet || fix.species) ask.push({ id: 'species', title: 'Species ในแคมเปญ', now: s.species || 'ว่าง', options: db.campaign.species.map(x => x.sheet), pick: sp.sheet || '' }); if (sp.sheet) s.species = sp.sheet; s.speciesVersion = sp.version || '';
  if (!bg || fix.background) ask.push({ id: 'background', title: 'Background ในแคมเปญ', now: s.background || 'ว่าง', options: db.campaign.backgrounds.map(x => x.sheet), pick: bg || '' }); if (bg) s.background = bg;
  // รายการ Feature
  let head = ''; const lines = []; for (const l of s.lines) { const h = /^(ORIGIN|CLASS)\b/.exec(l.text); if (h) head = h[1]; for (const q of cleanLine(db, l.text, head, new Set(cls.map(c => norm(c.cls))))) lines.push({ cell: l.cell, ...q }); }
  for (const [c, a] of [['Cleric', 'C24'], ['Druid', 'C25']]) { const v = text(at(cfg, a)); if (v && cls.some(x => x.cls === c)) lines.push({ cell: a, text: v, head: 'CLASS' }); }
  for (const a of ['C11', 'C16']) { const v = text(at(cfg, a)); if (v) lines.push({ cell: a, text: v, head: 'FEATS' }); }
  s.lines = lines.filter((l, i) => lines.findIndex(q => norm(q.text) === norm(l.text)) === i);
  // Fighting Style ของ College of Swords มาจาก Subclass ไม่ใช่ Feat ที่ได้เพิ่ม stateOf แยกจากชื่อเต็ม
  if (cls.some(c => c.cls === 'Bard' && /swords/i.test(c.sub || '') && c.level >= 3)) { const l = s.lines.find(l => /^(dueling|two-weapon fighting)$/i.test(l.text)); if (l) l.text = 'Fighting Style: ' + l.text; }
  const plus = [['AC', 'C18'], ['Initiative', 'C19'], ['Speed', 'C20'], ['Max HP', 'C21']].map(([k, a]) => [k, num(at(cfg, a))]).filter(x => x[1]); if (plus.length) info.push(`โบนัสพิเศษที่ตั้งไว้ในแท็บ ${kind} ไม่ตามมา: ${plus.map(([k, n]) => `${k} ${n > 0 ? '+' : ''}${n}`).join(', ')}`);
  // ภาษากับ Tool ปนกันในรุ่น v1.4
  const LANG = new Set(db.campaign.languages.map(l => norm(l.name || l.sheet || l))), TOOL = /(tools?|supplies|kit|set|cards|utensils|instrument|vehicles?|gaming|lute|flute|drum|horn|lyre|viol|shawm|bagpipes|dulcimer|pan flute|dice)\b/i;
  const langs = s.langs.filter(l => norm(l) !== 'common'), stray = langs.filter(l => !LANG.has(norm(l)) && TOOL.test(l)); s.langs = ['Common', ...uniq(langs.filter(l => !stray.includes(l)))];
  const split = v => text(v).split(/,\s*/).map(x => x.trim()).filter(Boolean), v51 = split(s.cells.I51), veh = v51.filter(x => !TOOL.test(x) || /vehicle/i.test(x)); s.prof51 = veh.join(', '); s.prof52 = uniq([...split(s.cells.I52), ...v51.filter(x => !veh.includes(x)), ...stray]).join(', '); s.prof53 = text(s.cells.I53);
  // Ability: ใช้คะแนนสุดท้ายที่ Sheet เก่าคิดได้
  s.abilities = s.abilities.map(a => ({ ...a, base: a.score ?? a.base, bonus: 0 }));
  s.skills = s.skills.map(k => ({ ...k, prof: k.prof === 'e' ? 'e' : ['', '0', 'false', '〇'].includes(k.prof) ? '0' : '1' }));
  s.cells = { ...s.cells, T5: s.cls }; s.resist = ''; s.notes = {}; s.oldNotes = notes; s.ask = ask; s.info = info; return s;
}

/** แถวที่ผู้เล่นเพิ่มเองใน Attack Info / Gear Info ของ Sheet เก่า */
const infoRows = (rows, cols) => (rows || []).map(r => cols.map(c => r?.[colNum(c) - 1] ?? '')).filter(r => text(r[0]));
/** ช่องโจมตีที่ไม่มีตาราง Attack Info ให้ลอก: ถอดจากค่าที่ Sheet เก่าแสดง เช่น +5 / 1d8+3[slashing] */
function guessAttack(a, s, d) {
  const hit = num(text(a.hit).replace(/^\+/, '')), m = /^(\d*d\d+|\d+)\s*(?:([+-])\s*(\d+))?\s*(?:\[?\s*([a-z ]+?)\s*\]?)?\s*(?:\||$)/i.exec(text(a.dmg)); if (!m || hit === null) return null; const plus = (m[2] === '-' ? -1 : 1) * (+m[3] || 0), tail = text(a.dmg).split('|')[1] || '';
  const order = ['str', 'dex', 'cha', 'wis', 'int', 'con'], ok = (ench, prof) => order.find(k => d.ab[k].mod + ench === plus && d.ab[k].mod + ench + (prof ? d.pb : 0) === hit); let ab, e = 0, prof = true; for (const [q, p] of [[0, true], [1, true], [2, true], [3, true], [0, false]]) { ab = ok(q, p); if (ab) { e = q; prof = p; break; } }
  let mod = 1; if (!ab && plus === 0) { ab = order.find(k => d.ab[k].mod + d.pb === hit); mod = 0; } if (!ab) return null; // มือรองหรือโจมตีที่ไม่บวกค่า Ability ใน Damage
  return [a.name, m[1].replace(/^d/, '1d'), (m[4] || '-').toLowerCase(), prof ? 'Natural' : 'Improvised', /range|ammunition/i.test(tail) ? 'Ranged' : 'Melee', 0, e || '-', '-', '-', ab, tail.replace(/\*+/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) || '-', mod];
}

/**
 * db + s (จาก readOld) + โครงของต้นฉบับ (names: ชื่อที่มีใน Attack Info และ Gear Info ใหม่) → สิ่งที่จะเขียน
 * → { changes: ช่องใน v2.1/Additional/Inventory, attack: แถวใหม่, gear: แถวใหม่, rows: ตารางก่อน/หลัง, warn, st, d }
 */
export function upgradePlan(db, s, names = { attack: db.campaign.attacks, gear: db.campaign.gear }) {
  const warn = [...s.info], base = stateOf(db, s), st = base.st, d = base.d, changes = [], set = (cell, to, more = {}) => { if (to === null || to === undefined || (text(to) === '' && !more.force)) return; const v = typeof to === 'number' ? to : String(to).slice(0, 20000); const { force, ...rest } = more; changes.push({ cell, from: null, to: v, ...rest }); }, M = (a, to, more) => set('v2.1!' + a, to, more), old = a => at(s.raw['v2.1'], a);
  if (!d) return { stop: ['อ่าน Class ของตัวละครไม่ออก'], changes: [], rows: [], warn, attack: [], gear: [], own: [], st, d };
  if (s.speciesVersion) st.species.version = s.speciesVersion; const D = R.derive(db, st), P = build21Payload(db, st, D, null), V = P.cells['v2.1'], N = P.notes['v2.1'] || {}, on = s.oldNotes || {};
  M('C6', s.name); M('AE5', s.player); M('T5', classString(db, st, D) || s.cls); M('T7', s.species); M('AJ11', s.background); M('AJ28', s.alignment); M('AE7', s.dt ?? 0); if (['1', 'true', '◉'].includes(text(s.inspiration).toLowerCase())) M('H11', 1);
  for (const a of s.abilities) if (a.base !== null) M(a.cell, Math.min(20, a.base)); const over = s.abilities.filter(a => a.base > 20).map(a => `${{ STR: 'strength', DEX: 'dexterity', CON: 'constitution', INT: 'intelligence', WIS: 'wisdom', CHA: 'charisma' }[a.k]} score changes to ${a.base}`), re = text(P.cells.Additional.AR80).split('~').filter(x => x && !/score changes to/.test(x)); set('Additional!AR80', [...re, ...over].join('~'));
  for (const k of s.skills) M(k.cell, k.prof === 'e' ? 'e' : +k.prof);
  for (const r of [...range(16, 23), ...range(24, 42)]) { const v = text(old('P' + r)).toLowerCase(); if (['adv', 'dis'].includes(v)) M('P' + r, v); }
  if (s.hpNow !== null) M('R17', s.hpNow); if (s.hpTemp) M('R21', s.hpTemp); M('U20', s.condition);
  // ---- ภาษา Tool Proficiency
  s.langs.slice(1, 12).forEach((l, i) => M('R' + (46 + i), l)); if (s.langs.length > 12) warn.push(`ช่องภาษาเต็ม ต้องจดเอง: ${s.langs.slice(12).join(', ')}`); M('AS57', Math.min(12, s.langs.length)); M('I51', s.prof51); M('I52', s.prof52); M('I53', s.prof53);
  for (const [c, a, b] of [['AE', 12, 14], ['AE', 16, 18], ['AE', 20, 22], ['AE', 24, 26], ['R', 147, 162], ['R', 164, 177]]) for (const r of range(a, b)) M(c + r, old(c + r)); // นิสัย พันธมิตร ประวัติ
  for (const a of ['C148', 'F148', 'I148', 'L148', 'C150', 'F150', 'I150', 'L150', 'C176', 'I176', 'I174', 'AF149']) M(a, old(a)); if (['Dragon', 'Undead', 'Magic', 'Airship', 'Artificer', 'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard', 'Verbose', 'Iconic', 'Blank'].includes(text(old('C174')))) M('C174', old('C174'));
  // ---- อาวุธและของที่สวม: ชื่อที่ต้นฉบับใหม่ไม่มี ลอกแถวจากแท็บเก่า หรือถอดจากค่าที่แสดง
  const attack = [], gear = [], own = [], T = new Map([...names.attack].map(r => (Array.isArray(r) ? r : [r])).map(r => [norm(r[0]), r])), has = new Map([...T.values()].map(r => [norm(r[0]), r[0]])), myAtk = new Map(infoRows(s.raw['Attack Info'], ATK).map(r => [norm(r[0]), r])), lost = [];
  // แถวที่ต้นฉบับมีอยู่แล้วแต่เจ้าของแก้ เช่น ใส่ +1 หรือเปลี่ยน Ability ที่ใช้โจมตี เอาค่าที่แก้มาด้วย
  const low = v => { const x = text(v).toLowerCase(); return x === '' ? '-' : x; }, edited = n => { const a = myAtk.get(n), b = T.get(n); if (!a || !b || b.length < 2 || own.some(x => norm(x[0]) === n)) return; for (const c of ['G', 'V', 'Y', 'AA', 'AD', 'AN']) { const i = ATK.indexOf(c), v = a[i] === '◉' || a[i] === true ? 1 : a[i] === '〇' || a[i] === false ? 0 : a[i]; if (!text(b[i]).startsWith('=') && !text(v).startsWith('=') && low(v) !== low(b[i])) own.push([b[0], c, v === '' ? '-' : v]); } };
  const weapon = (a, cell) => { const n = norm(a.name); if (!has.has(n)) { const row = myAtk.get(n) || guessAttack(a, s, D); if (row) { attack.push(row.map((v, i) => (i && v === '' ? '-' : v))); has.set(n, a.name); } else lost.push(a.name); } else edited(n); set(cell, has.get(n) || a.name, on[cell] ? { note: on[cell] } : {}); };
  range(32, 36).forEach(r => { const n = text(old('R' + r)); if (n) weapon({ name: n, hit: old('Y' + r), dmg: old('AC' + r) }, 'v2.1!R' + r); }); for (const [a, b, c] of [['B', 'I', 'M'], ['W', 'AD', 'AH']]) for (const r of range(3, 13)) { const x = s.raw.Additional, n = text(at(x, a + r)); if (n && s.kind !== '1.4' || n && !/[฀-๿]/.test(n) && text(at(x, b + r))) weapon({ name: n, hit: at(x, b + r), dmg: at(x, c + r) }, `Additional!${a}${r}`); }
  if (lost.length) warn.push(`อาวุธที่ไม่มีในตาราง ต้องเพิ่มในแท็บ Attack Info เอง: ${uniq(lost).join(', ')}`);
  const key = t => norm(text(t).replace(/^attunement\s*-\s*/i, '').replace(/\s*,?\s*\+\s*(\d)/, ' +$1')), wear = new Map([...names.gear].map(n => [key(n), n])), myGear = new Map(infoRows(s.raw['Gear Info'], GEAR).map(r => [norm(r[0]), r])), odd = []; let slot = 45;
  for (const g of s.gear) { const n = key(g); let to = wear.get(n) || wear.get(norm(gearSheetName(db, g) || '')) || wear.get(norm(g.replace(/ armor$/i, ''))); if (!to && myGear.has(norm(g))) { gear.push(myGear.get(norm(g)).map((v, i) => (i && v === '' ? '-' : v))); wear.set(n, g); to = g; } if (!to) { if (['1.4', '3 แท็บ'].includes(s.kind) && has.has(norm(g))) continue; to = g.replace(/^attunement\s*-\s*/i, ''); odd.push(to); } if (slot <= 56) M('AC' + slot++, to, on['v2.1!AC' + (slot - 1)] ? { note: on['v2.1!AC' + (slot - 1)] } : {}); }
  if (odd.length) warn.push(`ของที่สวมซึ่งไม่มีในแท็บ Gear Info จึงไม่มีผลกับ AC: ${odd.join(', ')}`);
  const mast = range(37, 42).map(r => text(old('R' + r))).filter(Boolean); (mast.length ? mast : range(37, 42).map(r => V['R' + r]).filter(Boolean)).slice(0, 6).forEach((m, i) => M('R' + (37 + i), m));
  // ---- Spell อยู่ช่องเดิม ลงพื้นเทาให้ Spell ที่เตรียมไว้ตลอด
  for (const x of s.spells) { const sp = spellOf(db, x.name), always = base.always.has(norm(x.name)), k = `${x.tab}!${x.cell}`; set(k, x.name, { note: on[k.replace('v2.1', s.kind === '1.4' ? 'v1.4' : 'v2.1')] || (sp ? spellNote(sp) : undefined), ...(always ? { fill: 'grey' } : {}) }); if (x.lv) set(`${x.tab}!${x.box}`, x.on || always ? 1 : 0, always ? { fill: 'grey' } : {}); }
  for (const x of s.slots) if (x.left !== null) { const c = { 1: 'AG101', 2: 'I107', 3: 'AG113', 4: 'I119', 5: 'AG124', 6: 'I129', 7: 'AG134', 8: 'I138', 9: 'AG142' }[x.lv]; if (D.slots?.[x.lv - 1] || D.pact?.level === x.lv) M(c, x.left); }
  const caster = D.spellcasting[0]?.cls || (s.casting && db.campaign.classes.find(c => norm(c.name) === norm(s.casting.cls))?.name) || ''; M('C91', caster);
  // ---- รายการ Feature: จากกฎตาม Class, Species, Feat แล้วต่อด้วยบรรทัดที่จดเอง
  const inName = new Set(inBrackets(s.species).split(', ').map(norm)), mine = ownLines(db, s.lines.filter(l => !/^C\d\d$/.test(l.cell) || +l.cell.slice(1) >= 59), st, D).filter(l => !inName.has(norm(l.text)) && !s.skip?.has(l.text)), lay = layoutFeatures([...featureGroups(db, st, D), ...(mine.length ? [{ head: 'NOTES', items: mine.map(l => l.text) }] : [])]), byText = new Map(Object.entries(V).filter(([a]) => /^(C|P|AC)(59|[67]\d|8[0-4])$/.test(a)).map(([a, t]) => [t, N[a] || '']));
  for (const [a, t] of Object.entries(lay.cells)) { const h = lay.headers.includes(a), n = h ? '' : byText.get(t) || ''; M(a, t, { head: h, ...(n ? { note: n } : {}) }); } if (lay.overflow.length) warn.push(`ช่อง Feature ไม่พอ ต้องจดเอง: ${lay.overflow.join(', ')}`);
  for (const a of ['AR60', 'AR61', 'AR62']) M(a, V[a]);
  // ---- ของและเงิน แถวเดิม
  for (const i of s.items) { const [q, n, c, w] = BAGS[i.bag].map(x => 'Inventory!' + x + i.row), r = s.kind === '1.4' ? `v1.4!${BAGS[i.bag][1]}${i.row + 57}` : n; set(q, i.raw[0]); set(n, i.name, on[r] ? { note: on[r] } : {}); set(c, i.raw[1]); if (typeof i.raw[2] === 'number' || num(i.raw[2]) !== null) set(w, num(i.raw[2])); else if (text(i.raw[2])) set(w, i.raw[2]); }
  for (const [k, c] of Object.entries(MONEY)) set('Inventory!' + c, s.money[k] || 0);
  // ---- ก่อนและหลัง
  // Feat ที่ Sheet เก่าจดไว้ใต้หัวข้ออื่น หรือจดแค่ชื่อ ให้ใช้ชื่อเดียวกับฝั่งใหม่ ตารางจะได้ไม่บอกว่าเพิ่งได้มา
  const same = (l, f) => [f.sheet, f.name].some(n => n && [l.text, l.text.replace(/\s*\([^)]*\)\s*$/, '')].some(t => norm(bare(n)) === norm(bare(t)))), hadFeats = [...D.feats.filter(f => s.lines.some(l => same(l, f))).map(f => f.sheet || f.name), ...s.lines.filter(l => l.head === 'FEATS' && !D.feats.some(f => same(l, f))).map(l => l.text)];
  const J = a => uniq(a).join(', '), rows = [['Class', s.clsOld, classString(db, st, D)], ['Species', s.speciesOld, s.species], ['Background', s.backgroundOld, s.background], ['Level', String(s.level), String(D.level)], ['HP สูงสุด', String(s.hp ?? '–'), String(D.hp.total)], ['Feat', J(hadFeats), J(D.feats.map(f => f.sheet || f.name))], ['ภาษา', J(s.langs), J(s.langs)], ['Tool และ Proficiency', J([s.cells.I51, s.cells.I52, s.cells.I53].map(text)), J([s.prof51, s.prof52, s.prof53])], ['Spell', String(s.spells.length), String(changes.filter(c => s.spells.some(x => `${x.tab}!${x.cell}` === c.cell)).length)], ['ของ', String(s.items.length), String(s.items.length)]];
  const unknown = s.spells.filter(x => !spellOf(db, x.name)).map(x => x.name); if (unknown.length) warn.push(`Spell ที่ไม่มีในรายชื่อของแคมเปญหรือสะกดไม่ตรง ลงให้ตามเดิม: ${unknown.join(', ')}`);
  if (s.hp !== null && s.hp !== D.hp.total) warn.push(`HP สูงสุดในช่องเดิมคือ ${s.hp} แต่คิดตามกฎได้ ${D.hp.total} ช่วยตรวจ Feat และ CON`);
  for (const x of D.issues) if (/Divine Order|Primal Order/.test(x)) warn.push(`Sheet เก่าไม่ได้จด${/Divine/.test(x) ? ' Divine Order' : ' Primal Order'} ไว้ จดเพิ่มในรายการ Feature เอง`);
  const seen = new Map(); for (const c of changes) seen.set(c.cell, { ...seen.get(c.cell), ...c }); return { changes: [...seen.values()], attack, gear, own, rows, warn, mine, st, d: D, stop: [] };
}

/** ค่าที่ Sheet คิดได้ก่อนและหลังอัปเดต เฉพาะที่ต่างกัน → [[ชื่อ, เดิม, ใหม่]] / ช่องเดิมว่างหรือเป็นข้อความ = ไม่เทียบ */
export function valueDiff(a, b) {
  const sg = n => (n >= 0 ? '+' + n : String(n)), out = [], one = (k, x, y, f = String) => { const p = num(text(x).replace(/^\+/, '')), q = num(text(y).replace(/^\+/, '')); if (p !== null && p !== q) out.push([k, f(p), q === null ? text(y) || 'ว่าง' : f(q)]); };
  one('AC', a.ac, b.ac); one('HP สูงสุด', a.hp, b.hp); one('Initiative', a.init, b.init, sg); one('Speed', parseInt(a.speed, 10), parseInt(b.speed, 10)); one('Proficiency Bonus', a.pb, b.pb, sg);
  a.abilities.forEach((x, i) => { one(x.k, x.score, b.abilities[i]?.score); one(`Save ${x.k}`, x.save, b.abilities[i]?.save, sg); }); const S2 = new Map(b.skills.map(k => [norm(k.name), k.v])); for (const k of a.skills) one(k.name, k.v, S2.get(norm(k.name)), sg);
  if (a.casting && b.casting) { one('Spell DC', a.casting.dc, b.casting.dc); one('Spell Attack', a.casting.atk, b.casting.atk, sg); }
  const A2 = new Map([...b.attacks, ...b.attacksMore].map(x => [norm(x.name), x])); for (const x of [...a.attacks, ...a.attacksMore]) { const y = A2.get(norm(x.name)); if (y) { one(`โจมตีด้วย ${x.name}`, x.hit, y.hit, sg); } } return out;
}
