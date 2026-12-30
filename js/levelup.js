// อัปเวล: อ่าน Sheet กลับเป็นข้อมูลตัวละครของ Character Builder เพิ่ม 1 Level แล้วเขียนเฉพาะส่วนที่ต่างลง Sheet (ไม่แตะหน้าเว็บ เทสต์ใน Node ได้)
import { norm, spellFilter } from './rules/data.js';
import * as R from './rules/rules.js';
import { choicesAt, choiceOptions, lineOf, optionSpells, daemonSpells, featChoiceDefs } from './rules/featurechoices.js';
import { featureGroups, layoutFeatures } from './rules/sheetv4.js';
import { build21Payload } from './rules/sheet21.js';
import { featureNotes, classString } from './rules/sheet.js';
import { LEVEL5_ITEMS, magicItemOf } from './rules/magicitems.js';
import { itemNote } from './rules/shop.js';
import { inventoryRows } from './rules/inventory.js';
import { spellNote } from './rules/spellnote.js';
import { parseClasses } from './rest.js';
import { spellSlots, FEATS, BAGS, givenBy } from './sheet21.js';

const OVER = /^(strength|dexterity|constitution|intelligence|wisdom|charisma) score changes to (\d+)$/i;
export const bare = t => String(t).replace(/^[^:]+:\s*/, '');
const cont = t => String(t).replace(/\s*\(cont\.\)\s*$/i, ''), low = t => String(t || '').toLowerCase();
const isHead = t => { const h = cont(t); return /[A-Z]{3}/.test(h) && h === h.toUpperCase(); };
export const ALL_FEATS = ['originFeats', 'generalFeats', 'darkGifts', 'pactFeats', 'blessings', 'feats2014', 'epicBoons'];
const tokens = (text, head) => String(text || '').split(new RegExp(`(?=\\b${head}: )`, 'i')).map(t => t.trim()).filter(Boolean);
const listOf = (t, sep) => String(t || '').split(sep).map(x => x.trim()).filter(Boolean);
export const spellOf = (db, n) => db.spellByName.get(norm(n));

/** ตัวเลือกของ Feature แบบสะสม (Invocation, Maneuver, Metamagic, Plan ...) ชุดเดียวกับ Builder */
export function optionPool(db, o) {
  const fts = o.featureType || [], plan = o.planType || (o.type === 'optional' ? '' : o.type); // type ของคำถามไม่ใช่ชนิดของตัวเลือก
  const list = db.campaign.otherOptions.filter(x => (plan ? x.type === plan : (x.featureType || []).some(f => fts.some(y => f === y || f.startsWith(y.split(':')[0]))) || (!x.featureType && fts.includes('EI') && x.type === 'Invocation')));
  return list.length || plan ? list : db.optionalfeatures.filter(x => (x.featureType || []).some(f => fts.includes(f))).map(x => ({ sheet: `${o.name}: ${x.name}`, name: x.name, source: x.source, type: o.name }));
}
export const optionBook = (db, o) => db.optionalfeatures.find(x => x.name === o.name && x.source === o.source);

export const listChoice = def => !!def.spellOption || ['landType', 'daemonSide'].includes(def.id);
/** Sheet → ข้อมูลตัวละคร (st) ที่ engine ของ Builder ใช้ สิ่งที่ Sheet ไม่ได้จดไว้ปล่อยว่าง เพราะใช้แค่เทียบก่อนกับหลังอัป */
export function stateOf(db, s) {
  const st = R.newCharacter(), warn = [], cls = parseClasses(db, s.cls, s.level), lines = s.lines, has = new Set(lines.map(l => norm(l.text)));
  Object.assign(st, { name: s.name, mode: 'levelup', abilityMethod: 'sheet', grants: {}, extraFeats: [], optFeats: {}, wildShape: lines.filter(l => /^Wild Shape:\s*\S/i.test(l.text)).map(l => bare(l.text)) });
  const sp = db.campaign.species.find(x => norm(x.sheet) === norm(s.species)), bg = db.campaign.backgrounds.find(x => norm(x.sheet) === norm(s.background));
  if (sp) st.species.sheet = sp.sheet; if (bg) st.background.sheet = bg.sheet;
  st.languages = s.langs.filter(l => norm(l) !== 'common');
  st.species.choices = { skills: s.skills.filter(k => ['1', 'e'].includes(k.prof)).map(k => k.name) };
  for (const c of cls) { const at = R.subclassLevel(R.getClass(db, c.cls)); for (let i = 1; i <= c.level; i++) st.levels.push({ cls: c.cls, old: true, ...(i === at && c.sub ? { subclass: c.sub } : {}) }); if (c.level >= at && !c.sub) warn.push(`อ่าน Subclass ของ ${c.cls} จากช่อง Class & Level ไม่ออก Feature และ Spell ของ Subclass จะไม่เพิ่มให้`); }
  if (!st.levels.length) return { st, d: null, warn };
  st.levels[0].expertise = s.skills.filter(k => k.prof === 'e').map(k => k.name);
  if (sp) speciesOf(db, s, st, sp);

  // ---- Feat: จากช่องซ่อน AR60 และหมวด ORIGIN กับ FEATS ในรายการ
  const feats = R.featPickerItems(db, ALL_FEATS), named = [...tokens(s.cells.AR60, 'feat').map(t => t.replace(/^feat:\s*/i, '')), ...lines.filter(l => /^(FEATS|ORIGIN)/i.test(l.head) || /^Feat:\s*\S/i.test(l.text)).map(l => l.text.replace(/^Feat:\s*/i, ''))], got = [];
  for (const raw of named.sort((a, b) => /\(/.test(b) - /\(/.test(a))) {
    const abil = (/\((strength|dexterity|constitution|intelligence|wisdom|charisma)\)\s*$/i.exec(raw) || [])[1], told = !abil && !feats.some(f => norm(f.label) === norm(raw)) && /^(.+?)\s*\((.+)\)\s*$/.exec(raw), n = abil ? raw.replace(/\s*\([^)]*\)\s*$/, '') : told ? told[1] : raw;
    const hit = feats.find(f => norm(f.label) === norm(n)) || feats.find(f => norm(f.feat.name) === norm(n)); if (!hit) continue;
    const bareName = norm(n) === norm(hit.feat.name);
    if (got.some(g => g.name === hit.feat.name && (bareName || g.variant === hit.feat.variant))) continue;
    got.push({ ...hit.feat, ...(bareName && hit.feat.variant && norm(hit.label) !== norm(n) ? { variant: null, sheet: null } : {}), choices: abil ? { ability: low(abil).slice(0, 3) } : told ? { x: toldPicks(db, hit.feat, told[2]) } : {} });
  }
  let d = R.derive(db, st); const fromBg = d.feats.find(f => f.slot === 'bg');
  st.extraFeats = got.filter(g => !(fromBg && g.name === fromBg.name && (!g.variant || !fromBg.variant || norm(g.variant) === norm(fromBg.variant))));

  // ---- Fighting Style
  const fs = R.featPickerItems(db, ['fightingStyles']), styles = tokens(s.cells.AR62, 'fighting style').map(t => fs.find(f => norm(bare(f.label)) === norm(bare(t)))).filter(Boolean);
  for (const l of lines) { const f = fs.find(x => norm(bare(x.label)) === norm(bare(l.text)) && /^(FEATS|Fighting)/i.test(l.head)); if (f && !styles.includes(f)) styles.push(f); }

  // ---- ตัวเลือกของ Class ตามบรรทัดในรายการ Feature
  const used = new Set(); d = R.derive(db, st);
  // Fighting Style ของ College of Swords เป็นตัวเลือกของ Subclass อยู่แล้ว ไม่ใช่ของ Class อื่นที่ปนมา
  if (/swords/i.test(d.subclasses.Bard?._camp?.sheet || '')) { const i = styles.findIndex(f => has.has(norm('Fighting Style: ' + bare(f.label)))); if (i >= 0) styles.splice(i, 1); }
  for (const row of d.levelRows) {
    for (const c of R.levelChoices(db, st, d, row)) {
      if (c.type === 'order') row.lv.order = c.options.find(o => has.has(norm(o)));
      if (c.type === 'fightingStyle' && styles.length) row.lv.fightingStyle = { ...styles.shift().feat };
    }
  }
  for (const f of styles) if (!has.has(norm('Fighting Style: ' + bare(f.label)))) st.extraFeats.push({ ...f.feat, choices: {} });
  for (const o of d.optionals) {
    const pool = optionPool(db, o), home = lines.filter(l => norm(cont(l.head)) === norm(o.name)), src = home.length ? home : lines, row = d.levelRows.find(r => r.clsName === o.cls);
    const list = [...new Set(src.map(l => pool.find(x => norm(x.name) === norm(bare(l.text)))?.sheet).filter(x => x && !used.has(x)))]; list.forEach(x => used.add(x));
    if (list.length) row.lv.options = { ...row.lv.options, [o.name]: [...(row.lv.options?.[o.name] || []), ...list] };
  }

  // Enchanter: Skill ที่บวก INT จดไว้ท้ายชื่อ Feature
  for (const l of lines) { const m = /^Enchanting Conversationalist\s*\((.+)\)$/i.exec(l.text), row = m && d.levelRows.find(r => r.clsName === 'Wizard' && r.classLevel === 3); if (row) row.lv.saidSkill = m[1].trim(); }
  // ---- ตัวเลือกที่กำหนดรายชื่อ Spell ของ Subclass (Land, Divine Affinity, Genie Kind, Vestige Spells, Harvest Aspect, Fair and Foul)
  // อ่านจากบรรทัดในรายการ Feature ก่อน ไม่มีก็ดูว่า Spell ใน Sheet ตรงกับรายชื่อไหน ยังไม่รู้ = หน้าอัปเวลถาม
  for (const row of d.levelRows) { const sc = d.subclasses[row.clsName]; for (const def of choicesAt(row, sc)) if (listChoice(def)) {
    const fit = l => v => norm(l.text) === norm(lineOf(def, v)) || (norm(l.text).includes(norm(def.feature)) && norm(l.text).includes(norm(v))), daemon = def.id === 'daemonSide', mine = new Set(s.spells.filter(x => !daemon || x.always).map(x => norm(x.name)));
    // Daemonologist: Spellbook มี Spell ของทั้งสองฝ่าย ดูได้แค่ Cantrip ที่เป็นพื้นเทา
    const rate = def.options.map(v => { const n = daemon ? daemonSpells(db, sc, v, d.classLevels.Wizard).cantrips : optionSpells(db, sc, def, v, d.classLevels[row.clsName]); return { v, r: n.length ? n.filter(x => mine.has(norm(x))).length / n.length : 0 }; }).sort((a, b) => b.r - a.r);
    const v = lines.map(l => def.options.find(fit(l))).find(Boolean) || (rate[0].r >= 0.5 && rate[0].r > rate[1].r ? rate[0].v : ''); if (v) row.lv.fc = { ...row.lv.fc, [def.id]: [v] }; else (st.choiceAsk = st.choiceAsk || []).push({ index: row.index, id: def.id });
  } }

  // Feat ที่ให้เลือกรายชื่อ Spell (เช่น Light Bringer) Sheet ไม่ได้จดว่าเลือกอันไหน ดูจาก Spell ที่มีครบทุกบทของรายชื่อเดียว
  { const mine = new Set(s.spells.map(x => norm(x.name))); for (const f of st.extraFeats) {
    const named = f.variant || f.choices?.spellOption ? [] : (db.feats.find(y => y.name === f.name && y.source === f.source)?.additionalSpells || []).filter(o => o.name); if (named.length < 2) continue;
    const fit = named.filter(o => { const l = R.grantsFrom([o], s.level || 1, 'x', o.name).grants.flatMap(g => g.fixed || []); return l.length && l.every(n => mine.has(norm(n))); }); if (fit.length === 1) f.choices = { ...f.choices, spellOption: fit[0].name };
  } }
  // ---- Spell
  d = R.derive(db, st); const home = Object.fromEntries(d.classOrder.map(c => [c, st.levels.find(l => l.cls === c)])), cas = d.spellcasting;
  const wide = Object.fromEntries(cas.map(c => [c.cls, new Set([...spellFilter(db, `class=${c.listClass}`).map(x => x.name), ...widened(db, d, c.cls)].map(norm))])), inList = (c, n) => wide[c.cls].has(norm(n));
  const own = freeSpells(db, s, d, st.speciesAsk), always = [...s.spells.filter(x => x.always).map(x => x.name), ...own.values()];
  const book0 = new Set(d.grants.filter(g => g.toBook).flatMap(g => (g.fixed || []).map(norm))); // Cantrip ที่ Subclass ของ Wizard ให้ (เช่น Mending) ไม่นับเป็นของที่ Class อื่นเลือก ไม่อย่างนั้นสลับออกได้
  const mineToo = s.spells.filter(x => !x.always && !own.has(norm(x.name)) && (x.lv || !book0.has(norm(x.name)))), belongs = cas.length > 1 ? splitSpells(mineToo.map(x => ({ x, n: spellOf(db, x.name)?.name || x.name })), cas, inList) : null;
  for (const x of mineToo) {
    const n = spellOf(db, x.name)?.name || x.name, c = belongs ? belongs.get(x) : cas[0];
    if (!c) continue; const lv = home[c.cls]; lv.spells = lv.spells || { cantrips: [], book: [] };
    if (!x.lv) lv.spells.cantrips.push(n); else { if (c.bookMax) lv.spells.book.push(n); if (x.on) (st.prepared[c.cls] = st.prepared[c.cls] || []).push(n); }
  }
  for (const row of d.levelRows) for (const def of choicesAt(row, row.lv.subclass ? R.getSubclass(db, row.clsName, row.lv.subclass) : d.subclasses[row.clsName])) {
    if (listChoice(def)) continue; const pre = `${def.line || def.feature}: `, all = [...new Set([...choiceOptions(def, R.derive(db, st), db).flat(), ...(def.book ? lines.filter(l => low(l.text).startsWith(low(pre))).map(l => l.text.slice(pre.length)) : [])])], own = all.filter(v => !used.has(def.feature + v) && (has.has(norm(lineOf(def, v))) || (!def.line && has.has(norm(v))))).slice(0, def.count || 1);
    if (own.length) { own.forEach(v => used.add(def.feature + v)); row.lv.fc = { ...row.lv.fc, [def.id]: own }; }
  }
  // Spell ที่ Feat, Species หรือ Subclass ให้เลือก: หาจากช่องพื้นเทา
  d = R.derive(db, st); const fixed = new Set(d.grants.flatMap(g => (g.fixed || []).map(norm))), grey = always.filter(n => !fixed.has(norm(n)));
  // แหล่งที่ให้ Cantrip ด้วยแต่ใน Sheet ไม่มี Cantrip ของมันเลย (เช่น Magic Initiate ที่ยังไม่ได้ลง Spell) ให้เลือกทีหลัง ไม่อย่างนั้นจะแย่ง Spell ของแหล่งอื่น
  const src = g => g.id.split('|').slice(0, 2).join('|'), has0 = new Set(s.spells.filter(x => x.lv === 0 && !fixed.has(norm(x.name))).map(x => norm(x.name))), empty = new Set(d.grants.filter(g => !g.fixed && /level=0\b/.test(g.choose || '') && !(g.options || []).some(x => has0.has(norm(x.name)))).map(src));
  // Rest จดที่มาไว้ในโน้ต: แหล่งนั้นได้ไปก่อน แหล่งอื่นไม่แย่ง
  const from = new Map(s.spells.map(x => [norm(x.name), givenBy(s.notes?.[`${x.tab}!${x.cell}`])]).filter(([n, l]) => l && d.grants.some(g => g.label === l && !g.fixed && !g.toBook && g.options?.some(o => norm(o.name) === n)))), told = {};
  for (const g of d.grants) if (!g.fixed && !g.toBook && g.options?.length) for (const [n, l] of from) { const i = grey.findIndex(x => norm(x) === n), o = l === g.label && i >= 0 && (told[g.id] || []).length < g.count && g.options.find(x => norm(x.name) === n); if (o) { (told[g.id] = told[g.id] || []).push(o.name); grey.splice(i, 1); } }
  for (const g of [...d.grants].sort((a, b) => empty.has(src(a)) - empty.has(src(b)))) if (!g.fixed && !g.toBook && g.options?.length) { const list = told[g.id] || []; for (let i = 0; i < grey.length && list.length < g.count;) { const o = g.options.find(x => norm(x.name) === norm(grey[i])); if (o) { list.push(o.name); grey.splice(i, 1); } else i++; } if (list.length) st.grants[g.id] = list; }

  const mast = s.masteryCells.filter(x => /^Weapon Mastery:/i.test(x.text)).map(x => bare(x.text).replace(/\s*\([^)]*\)\s*$/, '')), first = Object.keys(d.mastery.perRow)[0];
  if (mast.length && first !== undefined) st.levels[first].mastery = mast;
  // ค่า Ability ใน Sheet รวมทุกอย่างแล้ว ถอยค่าที่ engine จะบวกซ้ำออก
  // STR/CON ของ Barbarian 20 สูตรใน Sheet บวก 4 ให้เอง / ค่าที่เกิน 20 จดเป็นข้อความในช่องซ่อน (ดู build21Payload)
  const top = cls.some(c => c.cls === 'Barbarian' && c.level >= 20), want = Object.fromEntries(s.abilities.map(a => { const k = low(a.k), b = a.base ? a.base + a.bonus : a.score || 10, t = listOf(s.resist, '~').map(x => OVER.exec(x)).find(m => m && low(m[1]).startsWith(k)); return [k, t ? +t[2] : top && ['str', 'con'].includes(k) ? Math.max(b, Math.min(25, b + 4)) : b]; }));
  for (const k of R.ABIL) st.base[k] = want[k];
  for (let i = 0; i < 12; i++) { const ab = R.derive(db, st).ab; if (R.ABIL.every(k => ab[k].total === want[k])) break; for (const k of R.ABIL) st.base[k] += want[k] - ab[k].total; }
  return { st, d: R.derive(db, st), warn, always: new Set(always.map(norm)) };
}
/** ชื่อ Spell ที่ Subclass เพิ่มเข้ารายชื่อของ Class (Magical Secrets, Dunamancy, Patron ปี 2014) หรือเขียนลง Spellbook ให้ */
export const widened = (db, d, cls) => (d?.grants || []).filter(g => g.owner === cls && (g.kind === 'expanded' || g.toBook)).flatMap(g => (g.kind === 'expanded' ? R.expandedSpells(db, g).map(x => x.name) : g.fixed || g.picked || []));
/** หลาย Class: Sheet ไม่ได้บอกว่า Spell ไหนของ Class ไหน แบ่งให้แต่ละ Class ไม่เกินจำนวนที่มีได้ บทที่อยู่ในรายชื่อ Class เดียวได้ที่ก่อน → Map */
function splitSpells(list, cas, inList) {
  const out = new Map(), used = new Map(cas.map(c => [c, { cantrip: 0, on: 0 }])), kind = x => (x.lv ? 'on' : 'cantrip'), max = (c, x) => (x.lv ? c.preparedMax : c.cantripsMax) || 0;
  const rows = list.map(({ x, n }) => { const all = cas.filter(c => inList(c, n)), fit = all.filter(c => !x.lv || x.lv <= c.maxLevel); return { x, can: fit.length ? fit : all.length ? all : [cas[0]] }; });
  for (const { x, can } of [...rows].sort((a, b) => a.can.length - b.can.length)) {
    const count = !x.lv || x.on, book = x.lv && !x.on && can.find(c => c.bookMax), c = book || (count && can.find(c => used.get(c)[kind(x)] < max(c, x))) || can[0];
    if (count) used.get(c)[kind(x)]++; out.set(x, c);
  }
  return out;
}
/**
 * Spell ที่เตรียมไว้ตลอดแต่ช่องไม่ได้เป็นพื้นเทา (Sheet ที่กรอกเอง หรือนำเข้าก่อนมีการลงสี) → Map ชื่อแบบเทียบ: ชื่อ
 * 1) Subclass, Feat หรือ Species ให้มาแบบระบุชื่อ 2) ให้เลือกเอง และเป็น Spell ที่ Class ของตัวละครเรียนไม่ได้
 */
function freeSpells(db, s, d, unsure) {
  const out = new Map(), left = s.spells.filter(x => !x.always), give = d.grants.filter(g => g.kind !== 'expanded' && !g.toBook && !(unsure && /^species/.test(g.id))), fixed = new Set(give.flatMap(g => (g.fixed || []).map(norm)));
  for (const x of left) if (fixed.has(norm(x.name))) out.set(norm(x.name), x.name);
  const grey = s.spells.filter(x => x.always).map(x => norm(x.name)), extra = new Set([...d.grants.filter(g => g.kind === 'expanded').flatMap(g => R.expandedSpells(db, g).map(q => norm(q.name))), ...d.grants.filter(g => g.toBook).flatMap(g => (g.fixed || []).map(norm))]), learn = n => { const q = spellOf(db, n); return !q || extra.has(norm(n)) || d.spellcasting.some(c => q.level <= (c.maxLevel || 9) && spellFilter(db, `class=${c.listClass}`).includes(q)); };
  for (const g of give) if (!g.fixed && g.options?.length) { let n = g.count - grey.filter(k => g.options.some(o => norm(o.name) === k)).length; for (const x of left) { if (n <= 0) break; const k = norm(x.name); if (out.has(k) || learn(x.name) || !g.options.some(o => norm(o.name) === k)) continue; out.set(k, x.name); n--; } }
  return out;
}
/** ชีทที่รู้แล้วว่า Spell ไหนเตรียมไว้ตลอด (late = ช่องยังไม่เป็นพื้นเทา อัปเวลครั้งถัดไปจะลงสีให้) */
export const markAlways = (s, always) => (s.spells.some(x => !x.always && always.has(norm(x.name))) ? { ...s, spells: s.spells.map(x => (!x.always && always.has(norm(x.name)) ? { ...x, always: true, late: true } : x)) } : s);
/** สายและตัวเลือกของ Species: เลือกอันที่ Spell กับ Trait ใน Sheet ตรงที่สุด ถ้ามีหลายอันเท่ากันและมีผลตอนอัปเวล หน้าเว็บจะถาม */
// หลักฐานคือ Spell พื้นเทากับ Trait เท่านั้น Spell ใน Spellbook หรือที่เตรียมเองไม่บอกว่าเป็นสายไหน
/** ตัวเลือกของ Feat ที่จดไว้ในวงเล็บ เช่น Altered (Natural Armor), Martial Adept (Riposte, Trip Attack) */
function toldPicks(db, f, text) { const fd = db.feats.find(y => y.name === f.name && y.source === f.source), said = text.split(',').map(norm), x = {}; for (const c of featChoiceDefs(fd, db)) { const hit = c.options.filter(o => said.includes(norm(bare(o)))).slice(0, c.count || 1); if (hit.length) x[c.id] = hit; } return x; }
function speciesOf(db, s, st, sp) {
  const vers = sp.chooseVersion ? R.speciesVersions(db, sp).map(v => v._versionName) : [''], opts = sp.options?.length ? sp.options : [''], have = new Set([...s.spells.filter(x => x.always), ...s.lines.map(l => ({ name: l.text }))].map(x => norm(x.name)));
  const told = R.readTraitOptions(sp, s.lines.map(l => l.text)); if (told.length) { Object.assign(st.species, { option: told[0], version: sp.chooseVersion ? R.versionFor(db, sp, told[0]) : '' }); if (told[1]) st.species.choices.option2 = told[1]; return; }
  const all = sp.chooseVersion && sp.options?.length ? opts.map(o => ({ version: R.versionFor(db, sp, o.option), option: o.option })) : vers.flatMap(version => opts.map(option => ({ version, option: option.option || '' }))); if (all.length < 2) return;
  const trait = new Set(s.lines.map(l => norm(l.text))), said = o => String(sp.options?.find(x => x.option === o)?.traits || '').split(',').filter(t => trait.has(norm(t))).length; // Trait ที่จดไว้บอกสายได้แน่กว่า Spell ซึ่งอาจมาจาก Subclass
  const rate = c => { const race = R.getRace(db, { species: { ...st.species, ...c } }), g = R.grantsFrom(race?.additionalSpells, st.levels.length, 'x', race?._versionName || c.version || c.option).grants.flatMap(x => x.fixed || []); return g.filter(n => have.has(norm(n))).length * 10 - g.filter(n => !have.has(norm(n))).length * 3 + (race?.entries || []).filter(e => e?.name && have.has(norm(e.name))).length * 4 + said(c.option) * 40; };
  const r = all.map(c => ({ ...c, n: rate(c) })).sort((a, b) => b.n - a.n);
  Object.assign(st.species, { version: r[0].version, option: r[0].option }); if (r[0].n === r[1].n) st.speciesAsk = all;
}

/** Class ที่อัปได้: Class เดิมก่อน แล้ว Class ใหม่ (Multiclass) พร้อมเหตุผลถ้าค่า Ability ไม่ถึง */
export function classChoices(db, d) {
  const own = d.classOrder, ok = c => R.meetsPrimary(R.getClass(db, c), d.ab), need = c => `${c} ต้องมี ${R.primaryText(R.getClass(db, c))} 13`;
  return db.campaign.classes.map(c => c.name).sort((a, b) => own.includes(b) - own.includes(a)).map(cls => { const now = d.classLevels[cls] || 0, bad = now ? [] : [...own, cls].filter(c => !ok(c)); return { cls, now, multi: !now, warn: bad.length ? `เงื่อนไข Multiclass ไม่ครบ: ${bad.map(need).join(', ')}` : '' }; });
}
export function addLevel(st0, cls) { const st = structuredClone(st0); delete st.swap; st.lockedLevels = st0.levels.length; st.levels.push({ cls }); return st; }
export const lastRow = d => d.levelRows[d.levelRows.length - 1];

const setDiff = (a, b) => { const s = new Set(b.map(norm)); return a.filter(x => !s.has(norm(x))); };

/** จัดรายการ Feature ใหม่โดยเก็บบรรทัดและ Note เดิมไว้ → { cells: { C59: { text, note, head } }, left: บรรทัดที่ไม่มีที่ลง } */
export function mergeFeatures(db, s, st0, d0, st, d) {
  const old = [], notes = s.notes || {}, heads = s.features.map(g => g.head);
  for (const c of FEATS.cols) for (let r = FEATS.rows[0]; r <= FEATS.rows[1]; r++) { const cell = c + r, text = String(s.cells[cell] ?? '').trim(); if (!text) continue; const head = isHead(text);
    if (head) { const same = old.find(g => norm(g.head) === norm(cont(text))); if (!(same && cont(text) !== text)) old.push({ head: cont(text), items: [] }); } else { if (!old.length) old.push({ head: '', items: [] }); old[old.length - 1].items.push({ text, note: notes[cell] || '' }); } }
  const g0 = featureGroups(db, st0, d0), g1 = featureGroups(db, st, d), fn = featureNotes(db, st, d), k = t => low(t).replace(/[^a-z0-9]/g, ''), noteOf = t => fn[k(t)] || fn[k(t.replace(/\s*\([^)]*\)$/, ''))] || '';
  const flat = g => g.flatMap(x => x.items), gone = new Set(setDiff(flat(g0), flat(g1)).map(norm)), fresh = setDiff(flat(g1), flat(g0)), added = [], removed = [], have = new Set(old.flatMap(g => g.items.map(i => norm(i.text))));
  for (const g of old) g.items = g.items.filter(i => { if (!gone.has(norm(i.text))) return true; removed.push(i.text); return false; });
  const clsRe = c => new RegExp(`^${c.toUpperCase()} \\d+\\b`); let prev = null;
  for (const g of g1) {
    const cls = d.classOrder.find(c => clsRe(c).test(g.head)); let to = old.find(x => (cls ? clsRe(cls).test(x.head) : norm(x.head) === norm(g.head))) || (/^ORIGIN/.test(g.head) ? old.find(x => /^ORIGIN/.test(x.head)) : null);
    const items = g.items.filter(t => fresh.includes(t) && !have.has(norm(t)));
    if (!to && items.length) { to = { head: g.head, items: [] }; const at = prev ? old.indexOf(prev) + 1 : old.length; old.splice(at, 0, to); }
    if (!to) continue; if (cls) to.head = g.head; prev = to;
    for (const t of items) { to.items.push({ text: t, note: noteOf(t) }); added.push(t); }
  }
  // ชีทที่จัดหัวข้อเอง (ไม่มีหัวแบบ "CLERIC 5 · LIFE" ของ Character Builder): ไม่ขยับบรรทัดเดิม ใส่ของใหม่ในช่องว่างใต้ Feature ของ Class
  if (heads.length && !heads.some(h => d0.classOrder.some(c => clsRe(c).test(h)))) {
    const cells = {}, column = c => Array.from({ length: FEATS.rows[1] - FEATS.rows[0] + 1 }, (_, i) => c + (FEATS.rows[0] + i)), filled = a => String(s.cells[a] ?? '').trim(), mine = new Set(flat(g0).map(norm)), gone2 = new Set(removed.map(norm));
    for (const c of FEATS.cols) for (const a of column(c)) if (filled(a) && !gone2.has(norm(filled(a)))) cells[a] = { text: filled(a), note: notes[a] || '', head: isHead(filled(a)) };
    const home = FEATS.cols.map(c => [c, column(c).filter(a => cells[a] && mine.has(norm(cells[a].text)))]).sort((x, y) => y[1].length - x[1].length)[0], first = column(home[0]), from = first.indexOf(home[1][home[1].length - 1]) + 1;
    const room = [...first.slice(from), ...FEATS.cols.filter(c => c !== home[0]).flatMap(column), ...first.slice(0, from)].filter(a => !cells[a]), left = [];
    for (const t of added) { const a = room.shift(); if (a) cells[a] = { text: t, note: noteOf(t), head: false }; else left.push(t); }
    return { cells, left, added, removed, lines: Object.keys(cells).length, heads };
  }
  const groups = old.filter(g => g.items.length || g.head).map(g => ({ head: g.head, items: g.items })), all = groups.reduce((n, g) => n + g.items.length + 1, 0);
  // จัดแบบเดียวกับ Builder ก่อน ถ้าไม่พอค่อยเรียงชิดกัน
  const key = new Map(); groups.forEach((g, i) => g.items.forEach((it, j) => key.set(`\u0001${i}.${j}`, it)));
  const lay = layoutFeatures(groups.map((g, i) => ({ head: g.head || ' ', items: g.items.map((_, j) => `\u0001${i}.${j}`) }))), cells = {}, left = [];
  if (!lay.overflow.length) for (const [a, t] of Object.entries(lay.cells)) { const it = key.get(t); if (it) cells[a] = { ...it, head: false }; else if (t.trim()) cells[a] = { text: t.trim(), note: '', head: true }; }
  else { const room = FEATS.cols.flatMap(c => Array.from({ length: FEATS.rows[1] - FEATS.rows[0] + 1 }, (_, i) => c + (FEATS.rows[0] + i))), seq = groups.flatMap(g => [...(g.head ? [{ text: g.head, note: '', head: true }] : []), ...g.items.map(i => ({ ...i, head: false }))]); seq.forEach((x, i) => { if (room[i]) cells[room[i]] = x; else left.push(x.text); }); }
  return { cells, left, added, removed, lines: all, heads };
}

/** วาง Spell: เติมช่องที่เพิ่งว่างก่อน แล้วช่องว่างอื่นของ Level นั้น */
function placeSpells(db, s, ops, put, stop) {
  const used = new Set(s.spells.map(x => `${x.tab}!${x.cell}`)), rest = [...ops.out];
  for (const a of ops.add) {
    const sp = spellOf(db, a.name); if (!sp) { stop.push(`ไม่พบ ${a.name} ในข้อมูล`); continue; }
    let i = rest.findIndex(r => r.lv === sp.level); const r = i >= 0 ? rest.splice(i, 1)[0] : null, to = r || spellSlots(sp.level).find(x => !used.has(`${x.tab}!${x.cell}`));
    if (!to) { stop.push(`ช่อง Spell Level ${sp.level} ใน Sheet เต็ม ใส่ ${sp.name} ไม่ได้`); continue; } used.add(`${to.tab}!${to.cell}`);
    const fill = { fill: a.always ? 'grey' : 'none' }; put(to.tab, to.cell, r ? r.name : '', sp.name, { note: spellNote(sp), ...fill }); put(to.tab, to.box, r ? r.raw : null, sp.level ? (a.on ? 1 : 0) : 'c', fill);
  }
  for (const r of rest) { put(r.tab, r.cell, r.name, '', { note: '' }); put(r.tab, r.box, r.raw, r.lv ? 0 : 'c'); }
  for (const r of ops.grey) { put(r.tab, r.cell, r.name, r.name, { fill: 'grey' }); put(r.tab, r.box, r.raw, r.lv ? 1 : 'c', { fill: 'grey' }); }
  for (const r of ops.flip) put(r.tab, r.box, r.raw, r.on ? 0 : 1);
}

export const offSide = (names, x) => `Fair and Foul: ${names.join(', ')} เป็น Spell ฝ่าย ${x.other} เตรียมไม่ได้ตอนเลือกฝ่าย ${x.side}`;
const slotText = d => [...(d.slots || []).map((n, i) => n && `Level ${i + 1} ×${n}`), d.pact && `Pact Level ${d.pact.level} ×${d.pact.count}`].filter(Boolean).join(', ');
/** → { changes, diff, warn, stop, sum } สิ่งที่ต้องเขียนลง Sheet เมื่ออัปจาก st0 เป็น st */
export function levelPlan(db, s, st0, d0, st) {
  s = markAlways(s, new Set(freeSpells(db, s, d0, st0.speciesAsk).keys()));
  const d = R.derive(db, st), row = lastRow(d), changes = [], diff = [], warn = [], stop = [], C = s.cells, text = v => String(v ?? '').trim();
  const put = (tab, cell, from, to, more = {}) => { if (text(from) !== text(to) || more.note !== undefined || more.fill || more.head !== undefined) changes.push({ cell: `${tab}!${cell}`, from, to, ...more }); }, main = (cell, to, more) => put('v2.1', cell, C[cell] ?? '', to, more);
  main('T5', classString(db, st, d));
  const P0 = build21Payload(db, st0, d0, null), P1 = build21Payload(db, st, d, null), a0 = P0.cells['v2.1'], a1 = P1.cells['v2.1'];

  // ---- Ability, Skill
  s.abilities.forEach(a => { const k = low(a.k), was = d0.ab[k].total, now = d.ab[k].total; if (was === now) return; put('v2.1', a.cell, a.base ?? '', a1[a.cell] - (a.bonus || 0)); diff.push({ kind: 'Ability', add: `${a.k} ${was} → ${now}` }); });
  const rank = x => (!x ? 0 : x.exp ? 'e' : 1); // เฉพาะที่ Level นี้ให้ ช่องที่ผู้เล่นไม่ได้ติ๊กไว้ก่อนแล้วไม่ไปติ๊กให้
  for (const k of s.skills) { const to = rank(d.skills[k.name]); if (to === rank(d0.skills[k.name])) continue; const was = k.prof === 'e' ? 'e' : k.prof === '1' ? 1 : 0; if (!to || to === was || was === 'e') continue; put('v2.1', k.cell, k.raw, to); diff.push({ kind: to === 'e' ? 'Expertise' : 'Skill', add: k.name }); }

  // ---- ภาษา Tool และ Proficiency
  const know = setDiff(d.extraLanguages.map(x => x.name), [...d0.extraLanguages.map(x => x.name), ...s.langs, 'Common']), blanks = r => r.filter(c => !text(C[c])), langRoom = blanks(Array.from({ length: 11 }, (_, i) => 'R' + (46 + i))); let more53 = [];
  [...new Set(know)].forEach((n, i) => { if (langRoom[i]) main(langRoom[i], n); else more53.push(`ภาษาเพิ่ม: ${n}`); diff.push({ kind: 'ภาษา', add: n }); }); if (know.length && Number(C.AS57) > 0) main('AS57', Number(C.AS57) + [...new Set(know)].length);
  for (const [cell, kind] of [['I51', 'Vehicle'], ['I52', 'Tool']]) { const n = setDiff(listOf(a1[cell], ', '), [...listOf(a0[cell], ', '), ...listOf(C[cell], ', ')]); if (!n.length) continue; main(cell, [...listOf(C[cell], ', '), ...n].join(', ')); n.forEach(x => diff.push({ kind, add: x })); }
  const mast0 = s.masteryCells.map(x => x.text), mast = setDiff((d.mastery?.chosen || []).map(n => `Weapon Mastery: ${n} (${R.masteryWeapons(db).find(w => w.name === n)?.mastery || '?'})`), mast0).filter(t => !mast0.some(m => norm(bare(m).replace(/\(.*/, '')) === norm(bare(t).replace(/\(.*/, '')))), mRoom = blanks([37, 38, 39, 40, 41, 42].map(r => 'R' + r));
  mast.forEach((t, i) => { if (mRoom[i]) main(mRoom[i], t); else more53.push(t); diff.push({ kind: 'Weapon Mastery', add: bare(t) }); });
  more53 = [...more53, ...setDiff(listOf(a1.I53, '; '), listOf(a0.I53, '; ')).filter(t => !/^(Weapon Mastery|ภาษาเพิ่ม)/.test(t))].filter(t => !norm(C.I53).includes(norm(t)) || !norm(t)); if (more53.length) { main('I53', [...listOf(C.I53, '; '), ...more53].join('; ')); more53.filter(t => !/^(Weapon Mastery|ภาษาเพิ่ม)/.test(t)).forEach(t => diff.push({ kind: 'Proficiency', add: t })); }

  // ---- ช่องซ่อนที่สูตรของ Sheet อ่าน (Feat, Invocation, Fighting Style, Resistance)
  for (const [cell, head] of [['AR60', 'feat'], ['AR61', 'invocation'], ['AR62', 'fighting style']]) { const was = tokens(a0[cell], head), now = tokens(a1[cell], head), cur = tokens(C[cell], head), drop = new Set(setDiff(was, now).map(norm)), next = [...cur.filter(t => !drop.has(norm(t)) && !/^fighting style: .+ defense$/i.test(t)), ...setDiff(now, [...was, ...cur])].join(' '); if (next !== cur.join(' ')) main(cell, next); }
  const old80 = listOf(s.resist, '~'), new80 = listOf(P1.cells.Additional.AR80, '~'), over = t => OVER.test(t), res = setDiff(new80.filter(t => !over(t)), [...listOf(P0.cells.Additional.AR80, '~'), ...old80]), next80 = [...old80.filter(t => !over(t)), ...res, ...new80.filter(over)].join('~');
  if (next80 !== old80.join('~')) put('Additional', 'AR80', s.resist, next80); res.forEach(r => diff.push({ kind: 'Resistance', add: r.replace(/^resistance to | damage$/g, '') }));
  if (!text(C.C91) && d.spellcasting.length) main('C91', d.spellcasting[0].cls);

  // ---- Spell
  const ops = { add: [], out: [], grey: [], flip: [] }, find = (n, f = () => true) => s.spells.find(x => norm(x.name) === norm(n) && f(x)), ids = new Set(d0.grants.filter(g => g.picked?.length || g.fixed).map(g => g.id + '|' + (g.picked || []).join()));
  const given = d.grants.filter(g => g.kind !== 'expanded' && !ids.has(g.id + '|' + (g.picked || []).join())), always = [], toBook = [];
  for (const g of given) for (const n of g.picked || []) if (!(d0.grants.find(x => x.id === g.id)?.picked || []).includes(n)) (g.toBook ? toBook : always).push(n);
  for (const n of new Set(always)) { const x = find(n); diff.push({ kind: spellOf(db, n)?.level === 0 ? 'Cantrip จาก Feature' : 'Spell จาก Feature', add: n }); if (!x) ops.add.push({ name: n, always: true, on: true }); else if (!x.always) ops.grey.push(x); }
  const auto = new Set(always.map(norm)), chosen = (x, k) => x.levelRows.flatMap(r => r.lv.spells?.[k] || []);
  const can0 = chosen(d0, 'cantrips'), can1 = chosen(d, 'cantrips'), dropC = setDiff(can0, can1); for (const n of dropC) { const x = find(n, y => !y.always); if (x && !auto.has(norm(n))) ops.out.push(x); /* สลับออกเพราะ Feature ของ Level นี้ให้บทเดียวกัน = ลงพื้นเทาที่ช่องเดิม */ diff.push({ kind: 'Cantrip', del: n }); } for (const n of setDiff(can1, can0)) { if (find(n) || auto.has(norm(n))) { stop.push(`Cantrip ${n} มีอยู่แล้ว`); continue; } ops.add.push({ name: n, on: true }); diff.push({ kind: 'Cantrip', add: n }); }
  for (const c of d.spellcasting) {
    const p0 = st0.prepared[c.cls] || [], p1 = (st.prepared[c.cls] || []).filter(n => !auto.has(norm(n))), on = new Set(p1.map(norm)), book0 = d0.spellcasting.find(x => x.cls === c.cls)?.chosen.book || [], book = c.bookMax ? [...new Set([...setDiff(c.chosen.book, book0), ...(toBook.length && c.bookMax ? toBook : [])])] : [];
    for (const n of book) { if (find(n)) { if (!toBook.includes(n)) stop.push(`${n} อยู่ใน Sheet แล้ว`); continue; } if (auto.has(norm(n))) { if (!toBook.includes(n)) stop.push(`${n} ได้จาก Feature ของ Level นี้แล้ว เลือก Spell อื่นลง Spellbook`); continue; } ops.add.push({ name: n, on: on.has(norm(n)) }); diff.push({ kind: 'Spellbook', add: n + (on.has(norm(n)) ? ' (เตรียมไว้)' : '') }); }
    for (const n of setDiff(p0, p1)) { if (auto.has(norm(n))) continue; const x = find(n, y => !y.always); if (!x) continue; if (c.bookMax) ops.flip.push(x); else ops.out.push(x); diff.push({ kind: 'Spell ที่เตรียม', del: n }); }
    for (const n of setDiff(p1, p0)) { const x = find(n); if (!x && book.some(b => norm(b) === norm(n))) continue; if (x?.always) { stop.push(`${n} เตรียมไว้ตลอดจาก Feature อยู่แล้ว`); continue; } if (x) { if (!x.on) ops.flip.push(x); } else ops.add.push({ name: n, on: true }); diff.push({ kind: 'Spell ที่เตรียม', add: n }); }
    const mav = R.maverickOver(db, d.subclasses[c.cls], p1, d.level); if (mav) warn.push(mav);
    if (c.preparedMax && p1.length > c.preparedMax) warn.push(`${c.cls} เตรียม Spell ${p1.length} บท เกินจำนวนที่เตรียมได้ ${c.preparedMax} บท`);
  }
  const late = s.spells.filter(x => x.late); for (const x of late) if (!ops.grey.includes(x) && !ops.out.includes(x)) ops.grey.push(x); if (late.length) diff.push({ kind: 'เตรียมไว้ตลอดอยู่แล้ว ลงพื้นเทาในช่องให้', add: late.map(x => x.name).join(', '), quiet: true });
  const off = (d.daemon?.off || []).filter(n => (st.prepared.Wizard || []).some(q => norm(q) === norm(n))); if (off.length) warn.push(offSide(off, d.daemon));
  placeSpells(db, s, ops, put, stop);

  // ---- รายการ Feature
  const f = mergeFeatures(db, s, st0, d0, st, d), notes = s.notes || {};
  for (const c of FEATS.cols) for (let r = FEATS.rows[0]; r <= FEATS.rows[1]; r++) {
    const a = c + r, was = text(C[a]), now = f.cells[a] || { text: '', note: '', head: false }; if (was === now.text && (notes[a] || '') === (now.note || '')) continue;
    main(a, now.text, { ...((notes[a] || '') !== (now.note || '') ? { note: now.note } : {}), ...(isHead(was) !== now.head ? { head: now.head } : {}) });
  }
  f.removed.forEach(t => diff.push({ kind: 'Feature', del: t })); f.added.forEach(t => diff.push({ kind: 'Feature', add: t }));
  if (f.left.length) warn.push(`ช่อง Feature ใน Sheet ไม่พอ ต้องจดเอง: ${f.left.join(', ')}`);

  // ---- ของ: Tool ที่ Subclass ให้ และ Magic Item ของ Level 5
  const room = [...s.free], bag = (name, note) => { const e = s.items.find(i => norm(i.name) === norm(name)); diff.push({ kind: 'ของ', add: name }); if (e && Number.isInteger(e.qty)) { put('Inventory', BAGS[e.bag][0] + e.row, e.raw[0], e.qty + 1); return; } const f = room.shift(); if (!f) { warn.push(`Inventory เต็ม ต้องเพิ่ม ${name} เอง`); return; } const r = inventoryRows(db, [{ name, qty: 1 }])[0] || {}, [q, n, c, w] = BAGS[f.bag].map(x => x + f.row); put('Inventory', q, '', 1); put('Inventory', n, '', name, { note: note || itemNote(db, name) || '' }); if (r.cost) put('Inventory', c, '', r.cost); if (r.weight) put('Inventory', w, f.w, r.weight); };
  for (const g of d.grantedItems) bag(g.name);
  const mi = d.level === 5 && st.magicItem?.name ? magicItemOf(st) : null;
  if (mi && (!mi.weapon || st.magicItem.weapon)) {
    const note = `Magic Item (Level 5)\n\n${itemNote(db, mi.data || mi.name) || (mi.weapon ? '+1 bonus to attack and damage rolls made with this magic weapon.' : mi.replaces === 'Shield' ? '+1 bonus to AC on top of the normal Shield bonus (+3 total).' : '')}`; bag(mi.display, note);
    if (mi.gear) { const rows = Array.from({ length: 12 }, (_, i) => 'AC' + (45 + i)), at = (mi.replaces && rows.find(c => norm(C[c]) === norm(mi.replaces))) || blanks(rows)[0]; if (at) main(at, mi.gear, { note }); else warn.push(`ช่องที่สวมเต็ม ต้องใส่ ${mi.gear} เอง`); }
    if (mi.attack) { const at = blanks([32, 33, 34, 35, 36].map(r => 'R' + r))[0]; if (at) main(at, mi.attack, { note }); else warn.push(`ช่อง Attack เต็ม ต้องใส่ ${mi.attack} เอง`); }
  }

  const hp = s.hp == null ? null : s.hp + d.hp.total - d0.hp.total;
  // HP สูงสุดเพิ่มเท่าไร HP ปัจจุบันเพิ่มเท่านั้น (ช่องว่าง = ผู้เล่นไม่ได้ใช้ช่องนี้)
  if (Number.isFinite(s.hpNow) && text(C.R17) && hp !== s.hp) main('R17', s.hpNow + hp - s.hp);
  const dup = changes.map(c => c.cell).filter((c, i, a) => a.indexOf(c) !== i); if (dup.length) { console.error('duplicate cells', dup); stop.push('ระบบคิดช่องที่จะเขียนซ้ำกัน แจ้ง DM'); }
  return { d, changes, diff, warn: [...new Set(warn)], stop: [...new Set(stop)], sum: { cls: row.clsName, clsLevel: row.classLevel, level: d.level, from: classString(db, st0, d0), to: classString(db, st, d), hp, hpWas: s.hp, pb: d.pb !== d0.pb ? d.pb : 0, slots: slotText(d) !== slotText(d0) ? [slotText(d0) || 'ไม่มี', slotText(d)] : null, features: f.added } };
}
export { LEVEL5_ITEMS };
