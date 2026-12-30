// กฎของ Rest: อะไรเปลี่ยนได้บ้าง และแปลงสิ่งที่เลือกเป็นช่องที่ต้องเขียน (ไม่แตะหน้าเว็บ เทสต์ใน Node ได้)
import { norm } from './rules/data.js';
import { campSubclasses, getClass, getSubclass, casterInfo, maxSpellLevel, extraPrepared, maverickOver, progAt, masteryWeapons } from './rules/rules.js';
import { FEATURE_CHOICES, optionSpells, daemonSpells } from './rules/featurechoices.js';
import { wildShapeRules, formProblem, beastText } from './rules/wildshape.js';
import { spellNote } from './rules/spellnote.js';
import { companionOf, statText } from './statblock.js';
import { entriesToText as noteText } from './rules/render.js';
import { spellSlots } from './sheet21.js';
import { offSide, widened } from './levelup.js';

/** "Scribes Wizard 4 Champion Fighter 2" → [{ cls, level, sub }] / ชื่อ Subclass อยู่หน้าหรือหลัง Class ก็ได้ */
export function parseClasses(db, text, total) {
  const names = db.campaign.classes.map(c => c.name), re = new RegExp(`\\b(${names.join('|')})\\b`, 'gi'), hits = [...String(text).matchAll(re)];
  // ชื่อ Subclass บางชื่อมีชื่อ Class อยู่ข้างใน จึงใช้ตัวที่มีเลขตามก่อน
  const num = h => /^\s*(\d{1,2})\b/.exec(text.slice(h.index + h[0].length)), good = hits.filter(num), use = good.length ? good : hits.slice(-1);
  let from = 0;
  return use.map((h, i) => {
    const cls = names.find(n => n.toLowerCase() === h[0].toLowerCase()), m = num(h), end = h.index + h[0].length + (m ? m[0].length : 0);
    const around = text.slice(from, h.index) + ' ' + (i === use.length - 1 ? text.slice(end) : ''); from = end;
    const sub = campSubclasses(db, cls).filter(s => [s.sheet, s.name, s.shortName].some(n => n && norm(around).includes(norm(n)))).sort((a, b) => b.sheet.length - a.sheet.length)[0];
    return { cls, level: m ? +m[1] : use.length === 1 ? total || 0 : 0, sub: sub?.sheet || '' };
  }).filter(c => c.cls && c.level > 0);
}

// จำนวนที่เปลี่ยนได้ต่อ Long Rest ตามข้อความใน Class Feature "Spellcasting" (ปี 2024)
const SPELL_SWAP = { Cleric: Infinity, Druid: Infinity, Artificer: Infinity, Wizard: Infinity, Paladin: 1, Ranger: 1 };
const CANTRIP_SWAP = ['Wizard', 'Artificer'];
const MASTERY_SWAP = { Barbarian: 1, Fighter: 1, Paladin: Infinity, Ranger: Infinity, Rogue: Infinity };
const LINE_CHOICES = { landType: 'long', aspectWilds: 'long', huntersPrey: 'short', defensiveTactics: 'short', primalCompanion: 'long', deadThree: 'long', vestigeType: 'long', primalSpirit: 'long', wrathEmotion: 'long', harvestAspect: 'short', daemonSide: 'long', streetSavvy: 'long', fiendishRes: 'short', weaveElements: 'long', northlands: 'long', occultPresence: 'long', bestialSoul: 'short' }, SPELL_LISTS = ['landType', 'harvestAspect'];
const DEAD3 = { Bane: 'Minor Illusion', Bhaal: 'Blade Ward', Myrkul: 'Chill Touch' };
// ตัวเลือกที่แลกได้ 1 อย่างต่อ Long Rest: ชนิดใน campaign.otherOptions
const POOLS = [['Bard', 'Adventurers', 14, 'Adventurer Talent'], ['Fighter', 'Blood Hound', 10, 'Blood Strike'], ['Fighter', 'Living Crucible', 18, 'Compound Option'], ['Rogue', 'Misfortune Bringer', 3, 'Misfortune']];
// เปลี่ยนตอน Rest ได้ แต่ Sheet ไม่มีช่องที่เว็บรู้จัก: แสดงเตือนอย่างเดียว
const MANUAL = { 'Bard|Skald|3': 'Weapon Mastery ของ Skald', 'Cleric|Dragon|3': 'ชนิดความเสียหายของ Dragon Domain', 'Druid|Entropy|3': 'Weapon Mastery ของ Circle of Entropy', 'Fighter|Banneret|3': 'ภาษาของ Banneret', 'Rogue|Phantom|3': 'Proficiency ของ Phantom', 'Warlock|Parasite|3': 'ตัวเลือกของ Parasite Patron', 'Wizard||18': 'Spell Mastery', 'Wizard|Materializer|3': "Artisan's Tools ของ Materializer", 'Artificer|Armorer|3': 'รุ่นของ Arcane Armor', 'Artificer||2': 'Magic Item จาก Replicate Magic Item', 'Artificer|Maverick|9': 'Work in Progress' };
const MANUAL_NAMES = { 'Weapon Master': 'Weapon Mastery จาก Weapon Master', 'Echoing Soul': 'ตัวเลือกของ Echoing Soul', 'Boon of Energy Resistance': 'Boon of Energy Resistance', 'Zhentarim Tactics': 'Expertise จาก Zhentarim Tactics' };
const MANUAL_SPECIES = [[/khoravar/i, 'Proficiency ของ Khoravar'], [/eladrin|sea elf|shadar-kai|astral elf|githyanki|kalashtar|gnarlborn/i, 'Proficiency ที่ได้ตอน Long Rest'], [/duskling/i, 'ตัวเลือกของ Duskling']];

const sameSub = (a, b) => norm(a) === norm(b) || (a && b && norm(a).includes(norm(b)));
export const abbr = db => db.campaign.sourceAbbr || {};

/** อ่าน Sheet แล้วบอกว่าเปลี่ยนอะไรได้บ้าง (d = ผลจาก stateOf ใช้ดู Spell ที่ Subclass เพิ่มเข้ารายชื่อของ Class) */
export function restModel(db, sheet, d = null, unsure = false) {
  const classes = parseClasses(db, sheet.cls, sheet.level), info = [];
  for (const c of classes) {
    const cl = getClass(db, c.cls), sc = c.sub ? getSubclass(db, c.cls, c.sub) : null, i = casterInfo(db, cl, sc);
    c.cl = cl; c.sc = sc;
    if (i) info.push({ ...c, info: i, max: maxSpellLevel(i.prog, c.level), prepared: progAt(i.prepared, c.level) + extraPrepared(c.cls, sc, classes.reduce((n, x) => n + x.level, 0)), cantrips: progAt(i.cantrips, c.level), swap: i.fromSubclass ? 0 : SPELL_SWAP[c.cls] || 0 });
  }
  const rest = info.filter(c => c.swap), wiz = rest.find(c => c.cls === 'Wizard'), listers = rest.filter(c => c !== wiz), wide = Object.fromEntries(info.map(c => [c.cls, new Set(widened(db, d, c.cls).map(norm))])), inList = (c, s) => s._classes.has(c.info.listClass) || wide[c.cls].has(norm(s.name));
  const m = { classes, multi: info.length > 1, casters: info, manual: [], known: classes.length > 0 };

  // ---- Spell
  if (rest.length) {
    const rows = sheet.spells.filter(s => s.lv > 0 && !s.always).map(s => ({ ...s, data: db.spellByName.get(norm(s.name)) }));
    // หลาย Class: Spell ที่ไม่อยู่ในรายชื่อของ Class ที่เปลี่ยนตอน Rest ได้ ถูกล็อกไว้
    const owned = r => info.length === 1 || (r.data && rest.some(c => inList(c, r.data) && r.lv <= c.max));
    const pick = !listers.length ? [] : db.spells.filter(s => s.level > 0 && listers.some(c => inList(c, s) && s.level <= c.max));
    m.spells = { rows: rows.map(r => ({ ...r, locked: !owned(r) })), always: sheet.spells.filter(s => s.always && s.lv > 0), limit: info.reduce((n, c) => n + c.prepared, 0), pick,
      book: !!wiz, lister: listers.length > 0, one: rest.every(c => c.swap === 1), short: !!wiz && wiz.level >= 5, names: rest.map(c => c.cls),
      keepOff: r => !!wiz && (!listers.length || !r.data || inList(wiz, r.data)) };
  }
  const cant = rest.filter(c => CANTRIP_SWAP.includes(c.cls));
  if (cant.length) {
    const rows = sheet.spells.filter(s => s.lv === 0 && !s.always && (info.length === 1 || cant.some(c => { const d = db.spellByName.get(norm(s.name)); return d && inList(c, d); })));
    if (rows.length) m.cantrips = { rows, pick: db.spells.filter(s => s.level === 0 && cant.some(c => inList(c, s))), max: cant.length, names: cant.map(c => c.cls) };
  }

  // ---- Weapon Mastery
  const mast = classes.filter(c => c.cl?.itemMasteriesProgression), lines = sheet.masteryCells.filter(x => /^Weapon Mastery:/i.test(x.text));
  if (mast.length && lines.length) {
    const ok = w => mast.some(c => c.cls === 'Barbarian' ? w.category === 'simple' || !w.ranged : c.cls === 'Rogue' ? w.category === 'simple' || w.props.includes('F') || w.props.includes('L') : true);
    m.mastery = { rows: lines.map(x => ({ cell: x.cell, name: x.text.replace(/^Weapon Mastery:\s*/i, '').replace(/\s*\([^)]*\)\s*$/, ''), text: x.text })), pick: masteryWeapons(db).filter(ok), max: Math.max(...mast.map(c => MASTERY_SWAP[c.cls] || 1)) };
  }

  // ---- Wild Shape
  const druid = classes.find(c => c.cls === 'Druid'), forms = sheet.lines.filter(l => /^Wild Shape:\s*\S/i.test(l.text));
  if (druid && forms.length) {
    const r = wildShapeRules(db, { levelRows: Array(druid.level).fill({ clsName: 'Druid' }), subclasses: { Druid: druid.sc } });
    if (r) m.forms = { rows: forms.map(l => ({ cell: l.cell, name: l.text.replace(/^Wild Shape:\s*/i, ''), text: l.text })), pick: db.beasts.filter(b => !formProblem(b, r)), max: 1 };
  }

  // ---- ตัวเลือกของ Subclass ที่อยู่ในรายการ Feature
  m.choices = [];
  for (const d of FEATURE_CHOICES.filter(x => LINE_CHOICES[x.id])) {
    const c = classes.find(x => x.cls === d.cls && x.level >= d.level && sameSub(x.sub, d.sub)); if (!c) continue;
    const hit = sheet.lines.map(l => { const o = d.options.find(v => norm(l.text) === norm(v) || norm(l.text) === norm(`${d.line || d.feature}: ${v}`)); return o && { ...l, now: o, pre: norm(l.text) === norm(o) ? '' : `${d.line || d.feature}: ` }; }).filter(Boolean);
    if (hit.length === 1) m.choices.push({ id: d.id, label: d.feature, when: LINE_CHOICES[d.id], options: d.options, ...hit[0], c }); 
    else { // Sheet มีชื่อ Feature แต่ไม่ได้จดว่าเลือกอะไร: เลือกครั้งแรกได้ (ยกเว้นตัวเลือกที่ให้ Spell เพราะต้องรู้ของเดิม)
      const bare = hit.length || [...SPELL_LISTS, 'daemonSide', 'deadThree'].includes(d.id) ? [] : sheet.lines.filter(l => norm(l.text) === norm(d.line || d.feature)); if (bare.length === 1) m.choices.push({ id: d.id, label: d.feature, when: LINE_CHOICES[d.id], options: d.options, ...bare[0], now: '', pre: `${d.line || d.feature}: `, c }); else m.manual.push(d.feature);
    }
  }
  for (const [cls, sub, lv, type] of POOLS) {
    if (!classes.some(x => x.cls === cls && x.level >= lv && sameSub(x.sub, sub))) continue;
    const pool = db.campaign.otherOptions.filter(o => o.type === type).map(o => o.name), rows = sheet.lines.filter(l => pool.some(n => norm(n) === norm(l.text.replace(/^[^:]+:\s*/, ''))));
    if (rows.length) m.choices.push({ id: 'pool', label: type, when: 'long', pool, rows, max: 1 }); else m.manual.push(type);
  }
  // Spell ที่ Feature หรือเผ่าให้เลือก และเปลี่ยนได้ทุก Long Rest (Cantrip ของ High Elf, Blood Elf และ Khoravar, สองบทของ Occultist)
  m.gifts = []; const raceSwap = /Long Rest[^.]*replace that cantrip/i.test(JSON.stringify(d?.race?.entries || '')), occult = d?.subclasses?.Wizard?._camp.sheet === 'Occultist';
  for (const g of d?.grants || []) { if (g.fixed || g.toBook || g.kind === 'expanded' || !((raceSwap && g.owner === 'Species') || (occult && g.id.startsWith('sub:Wizard|')))) continue; const row = g.picked?.length === 1 && sheet.spells.find(s => norm(s.name) === norm(g.picked[0]) && (s.always || !s.lv)), label = `${row?.lv === 0 || /level=0\b/.test(g.choose || '') ? 'Cantrip' : 'Spell'} จาก ${g.label}`; if (row) m.gifts.push({ label, row, pick: g.options }); else m.manual.push(label); }
  // Spell ที่ Feature หรือเผ่าให้ใช้ได้ตลอด แต่ Sheet ไม่ได้จดไว้ (unsure = ยังไม่รู้ว่าเผ่าแบบไหน)
  const listed = new Set(sheet.spells.map(s => norm(s.name))); m.lacking = [...new Map((d?.grants || []).filter(g => g.fixed && g.kind !== 'expanded' && !g.toBook && !(unsure && g.owner === 'Species')).flatMap(g => g.fixed.map(n => [norm(n), { name: n, label: g.label, data: db.spellByName.get(norm(n)) }]))).entries()].filter(([k, x]) => x.data && !listed.has(k)).map(([, x]) => x);
  for (const [k, v] of Object.entries(MANUAL)) { const [cls, sub, lv] = k.split('|'); if (classes.some(c => c.cls === cls && c.level >= +lv && (!sub || sameSub(c.sub, sub)))) m.manual.push(v); }
  for (const [k, v] of Object.entries(MANUAL_NAMES)) if (sheet.lines.some(l => norm(l.text) === norm(k))) m.manual.push(v);
  for (const [re, v] of MANUAL_SPECIES) if (re.test(sheet.species)) m.manual.push(v);
  return m;
}

/** สิ่งที่ผู้เล่นเลือก เริ่มจากค่าใน Sheet */
export const startPick = m => ({ rest: 'long', on: new Set((m.spells?.rows || []).filter(r => r.on).map(r => norm(r.name))), cantrips: (m.cantrips?.rows || []).map(r => r.name), mastery: (m.mastery?.rows || []).map(r => r.name), forms: (m.forms?.rows || []).map(r => r.name), gifts: (m.gifts || []).map(g => g.row.name), fill: new Set(), choice: m.choices.map(c => (c.pool ? c.rows.map(r => r.text.replace(/^[^:]+:\s*/, '')) : c.now)) });

const TH = { Infinity: 'ทั้งหมด' };
/** → { changes: ช่องที่ต้องเขียน, diff: สรุปให้คนอ่าน, warn: เกินกฎ (ทำต่อได้), stop: ทำต่อไม่ได้ } */
export function restPlan(db, sheet, m, p) {
  const changes = [], diff = [], warn = [], stop = [], short = p.rest === 'short', spell = n => db.spellByName.get(norm(n));
  const put = (tab, cell, from, to, more = {}) => { if (String(from) !== String(to) || more.note !== undefined || more.fill) changes.push({ cell: `${tab}!${cell}`, from, to, ...more }); };
  const used = new Set(sheet.spells.map(s => `${s.tab}!${s.cell}`)), taken = new Set();
  const free = lv => { const f = spellSlots(lv).find(s => !used.has(`${s.tab}!${s.cell}`) && !taken.has(`${s.tab}!${s.cell}`)); if (f) taken.add(`${f.tab}!${f.cell}`); return f; };
  const late = (label, n) => { if (short && n) warn.push(`${label}เปลี่ยนได้ตอน Long Rest เท่านั้น`); };
  // จัดกลุ่มเป็นรายช่องก่อน เพราะช่องเดียวอาจถูกล้างแล้วเติมใหม่
  const out = [], add = [];

  // Spell ที่ตัวเลือกใหม่จะให้มา: ถ้าเตรียมเองอยู่แล้วให้ช่องเดิมกลายเป็นช่องเตรียมไว้ตลอด ไม่ลงซ้ำอีกช่อง
  const gets = new Set(m.choices.flatMap((c, i) => { const v = p.choice[i]; if (c.pool || v === c.now) return []; return SPELL_LISTS.includes(c.id) ? optionSpells(db, c.c.sc, c, v, c.c.level) : c.id === 'daemonSide' ? daemonSpells(db, c.c.sc, v, c.c.level).cantrips : c.id === 'deadThree' ? [DEAD3[v]] : []; }).map(norm));
  if (m.spells) {
    const S = m.spells, rows = S.rows, had = new Map(rows.map(r => [norm(r.name), r]));
    let n = rows.filter(r => r.locked && r.on).length;
    for (const r of rows) { if (r.locked || gets.has(norm(r.name))) continue; const want = p.on.has(norm(r.name)); if (want) n++; if (want === r.on) continue; if (want) { put(r.tab, r.box, r.raw, 1); diff.push({ kind: 'Spell', add: r.name }); } else if (S.keepOff(r)) { put(r.tab, r.box, r.raw, 0); diff.push({ kind: 'Spell', del: r.name }); } else { out.push(r); diff.push({ kind: 'Spell', del: r.name }); } }
    for (const k of p.on) if (!had.has(k) && !gets.has(k)) { const s = db.spellByName.get(k); if (!s || !S.pick.includes(s)) { stop.push(`${s?.name || k} ไม่อยู่ในรายชื่อ Spell ที่แคมเปญอนุญาตสำหรับ Level นี้`); continue; } if (sheet.spells.some(x => x.always && norm(x.name) === k)) { stop.push(`${s.name} เตรียมไว้ตลอดจาก Feature อยู่แล้ว`); continue; } n++; add.push(s); diff.push({ kind: 'Spell', add: s.name }); }
    const swaps = diff.filter(d => d.add).length;
    if (n > S.limit) warn.push(`เตรียม Spell ${n} บท เกินจำนวนที่เตรียมได้ ${S.limit} บท`);
    const mav = m.classes.length === 1 && m.classes[0].cls === 'Artificer' ? maverickOver(db, m.classes[0].sc, [...p.on], m.classes[0].level) : ''; if (mav && diff.length) warn.push(mav);
    if (short && diff.length) { if (!S.short) late('Spell ', 1); else if (swaps > 1) warn.push('Memorize Spell เปลี่ยนได้ 1 บทต่อ Short Rest'); } else if (S.one && swaps > 1) warn.push(`${S.names.join(' และ ')} เปลี่ยน Spell ได้ 1 บทต่อ Long Rest (เปลี่ยนไป ${swaps} บท)`);
  }

  // Spell ที่เตรียมไว้ตลอดเปลี่ยนตามตัวเลือก (Circle of the Land, Dread Allegiance)
  const always = [];
  m.choices.forEach((c, i) => {
    const now = p.choice[i];
    if (c.pool) {
      const k = c.rows.filter((r, j) => { const old = r.text.replace(/^[^:]+:\s*/, ''); if (norm(old) === norm(now[j])) return false; const head = r.text.slice(0, r.text.length - old.length); put('v2.1', r.cell, r.text, head + now[j], { note: optionNote(db, now[j]) }); diff.push({ kind: c.label, del: old, add: now[j] }); return true; }).length;
      if (new Set(now.map(norm)).size < now.length) stop.push(`${c.label} เลือกซ้ำกัน`);
      if (k > c.max) warn.push(`${c.label} แลกได้ ${c.max} อย่างต่อ Long Rest`); late(c.label + ' ', k); return;
    }
    if (now === c.now) return;
    if (c.when === 'long') late(c.label + ' ', 1);
    put('v2.1', c.cell, c.text, c.pre + now, { note: choiceNote(db, c, now) }); diff.push({ kind: c.label, del: c.now, add: now });
    if (SPELL_LISTS.includes(c.id)) always.push([c.now, now].map(v => optionSpells(db, c.c.sc, c, v, c.c.level).map(name => ({ name }))));
    if (c.id === 'daemonSide') { always.push([c.now, now].map(v => daemonSpells(db, c.c.sc, v, c.c.level).cantrips.map(name => ({ name })))); if (c.c.level >= 6) warn.push('Resistance ของ Borrowed Tongues and Hides เปลี่ยนตามฝ่าย ต้องแก้ใน Sheet เอง'); }
    if (c.id === 'deadThree') { always.push([[{ name: DEAD3[c.now] }], [{ name: DEAD3[now] }]]); warn.push('Resistance ของ Dread Allegiance ต้องแก้ใน Sheet เอง'); }
  });
  for (const [olds, news] of always) {
    const gone = olds.map(o => sheet.spells.find(s => s.always && norm(s.name) === norm(o.name))).filter(Boolean);
    if (gone.length < olds.length) warn.push('Spell จากตัวเลือกเดิมบางบทไม่มีในช่องพื้นเทาของ Sheet ตรวจรายการ Spell หลังบันทึก');
    for (const g of gone) { out.push(g); diff.push({ kind: 'Spell จาก Feature', del: g.name }); }
    for (const w of news) { const s = spell(w.name); if (!s) { warn.push(`ไม่พบ ${w.name} ในข้อมูล ต้องเพิ่มใน Sheet เอง`); continue; } diff.push({ kind: 'Spell จาก Feature', add: s.name }); if (sheet.spells.some(x => (x.always || !x.lv) && norm(x.name) === norm(s.name) && !gone.includes(x))) continue; const own = sheet.spells.find(x => x.lv && !x.always && norm(x.name) === norm(s.name)); if (own) { put(own.tab, own.cell, own.name, own.name, { fill: 'grey' }); put(own.tab, own.box, own.raw, 1, { fill: 'grey' }); continue; } add.push(Object.assign(Object.create(s), { always: true })); }
  }

  for (const x of m.lacking || []) if (p.fill?.has(norm(x.name))) { diff.push({ kind: `Spell จาก ${x.label}`, add: x.name }); if (gets.has(norm(x.name)) || [...add.map(s => s.name), ...p.cantrips, ...(p.gifts || [])].some(n => norm(n) === norm(x.name))) { stop.push(`${x.name} ถูกเพิ่มซ้ำ เอาออกจากที่ใดที่หนึ่งก่อน`); continue; } add.push(Object.assign(Object.create(x.data), { always: true })); }

  const di = m.choices.findIndex(c => c.id === 'daemonSide'), side = di >= 0 && daemonSpells(db, m.choices[di].c.sc, p.choice[di], m.choices[di].c.level), off = side ? side.off.filter(n => p.on.has(norm(n))) : []; if (off.length) warn.push(offSide(off, side));

  // เติม Spell ใหม่ลงช่องที่เพิ่งว่างก่อน แล้วค่อยใช้ช่องว่างอื่น
  const rest = [...out];
  for (const s of add) {
    let i = rest.findIndex(r => r.lv === s.level && !!r.always === !!s.always); if (i < 0) i = rest.findIndex(r => r.lv === s.level);
    const r = i >= 0 ? rest.splice(i, 1)[0] : null, to = r || free(s.level);
    if (!to) { stop.push(`ช่อง Spell Level ${s.level} ใน Sheet เต็ม ใส่ ${s.name} ไม่ได้`); continue; }
    const fill = !!s.always === !!(r && r.always && !r.late) ? {} : { fill: s.always ? 'grey' : 'none' };
    put(to.tab, to.cell, r ? r.name : '', s.name, { note: spellNote(s), ...fill });
    put(to.tab, to.box, r ? r.raw : null, s.level ? 1 : 'c', fill);
  }
  for (const r of rest) { const fill = r.always ? { fill: 'none' } : {}; put(r.tab, r.cell, r.name, '', { note: '', ...fill }); put(r.tab, r.box, r.raw, r.lv ? 0 : 'c', fill); }

  if (m.cantrips) {
    const C = m.cantrips; let k = 0;
    C.rows.forEach((r, i) => { const n = p.cantrips[i]; if (norm(n) === norm(r.name)) return; const s = spell(n); if (!s || !C.pick.includes(s)) { stop.push(`${n} ไม่อยู่ในรายชื่อ Cantrip ที่แคมเปญอนุญาต`); return; } k++; put(r.tab, r.cell, r.name, s.name, { note: spellNote(s) }); diff.push({ kind: 'Cantrip', del: r.name, add: s.name }); });
    const all = [...p.cantrips, ...sheet.spells.filter(s => s.lv === 0 && !C.rows.some(r => r.cell === s.cell && r.tab === s.tab)).map(s => s.name)].map(norm); for (const n of p.cantrips) if (gets.has(norm(n)) && !C.rows.some(r => norm(r.name) === norm(n))) stop.push(`${n} ได้จากตัวเลือกใหม่อยู่แล้ว เลือก Cantrip อื่น`);
    if (k && new Set(all).size < all.length) stop.push('Cantrip ซ้ำกัน');
    if (k > C.max) warn.push(`Cantrip เปลี่ยนได้ ${C.max} บทต่อ Long Rest (เปลี่ยนไป ${k} บท)`); late('Cantrip ', k);
  }
  (m.gifts || []).forEach((g, i) => { const n = p.gifts?.[i] ?? g.row.name; if (norm(n) === norm(g.row.name)) return; const s = spell(n); if (!s || !g.pick.includes(s)) { stop.push(`${n} ไม่อยู่ในรายชื่อที่ ${g.label} เลือกได้`); return; }
    if (p.on.has(norm(n)) || p.cantrips.some(c => norm(c) === norm(n)) || p.gifts.some((x, j) => j !== i && norm(x) === norm(n)) || gets.has(norm(n)) || sheet.spells.some(x => (x.always || !x.lv) && x !== g.row && norm(x.name) === norm(n) && !(m.cantrips?.rows || []).includes(x))) { stop.push(`${s.name} มีอยู่แล้ว เลือกบทอื่นให้ ${g.label}`); return; }
    const own = sheet.spells.find(x => x.lv && !x.always && x !== g.row && norm(x.name) === norm(n)), note = `${spellNote(s)}\n\n${g.label}`; let to = g.row; // บรรทัดท้ายบอกที่มา ครั้งหน้าอ่านด้วย givenBy
    if (s.level !== g.row.lv) { to = free(s.level); if (!to) { stop.push(`ช่อง Spell Level ${s.level} ใน Sheet เต็ม ใส่ ${s.name} ไม่ได้`); return; } put(g.row.tab, g.row.cell, g.row.name, '', { note: '', fill: 'none' }); put(g.row.tab, g.row.box, g.row.raw, 0, { fill: 'none' }); put(to.tab, to.cell, '', s.name, { note, fill: 'grey' }); put(to.tab, to.box, null, 1, { fill: 'grey' }); } else put(to.tab, to.cell, g.row.name, s.name, { note });
    if (own) warn.push(`${s.name} มีอีกช่องใน Sheet อยู่แล้ว`); diff.push({ kind: g.label, del: g.row.name, add: s.name }); late(g.label + ' ', 1); });
  if (m.mastery) {
    const M = m.mastery; let k = 0;
    M.rows.forEach((r, i) => { const n = p.mastery[i]; if (norm(n) === norm(r.name)) return; const w = M.pick.find(x => norm(x.name) === norm(n)); if (!w) { stop.push(`${n} เลือกเป็น Weapon Mastery ไม่ได้`); return; } k++; put('v2.1', r.cell, r.text, `Weapon Mastery: ${w.name} (${w.mastery})`); diff.push({ kind: 'Weapon Mastery', del: r.name, add: w.name }); });
    if (k && new Set(p.mastery.map(norm)).size < p.mastery.length) stop.push('Weapon Mastery เลือกอาวุธซ้ำกัน');
    if (k > M.max) warn.push(`Weapon Mastery เปลี่ยนได้ ${TH[M.max] || M.max} อย่างต่อ Long Rest (เปลี่ยนไป ${k} อย่าง)`); late('Weapon Mastery ', k);
  }
  if (m.forms) {
    const F = m.forms; let k = 0;
    F.rows.forEach((r, i) => { const n = p.forms[i]; if (norm(n) === norm(r.name)) return; const b = F.pick.find(x => norm(x.name) === norm(n)); if (!b) { stop.push(`${n} เลือกเป็นร่าง Wild Shape ไม่ได้`); return; } k++; put('v2.1', r.cell, r.text, `Wild Shape: ${b.name}`, { note: beastText(b) }); diff.push({ kind: 'Wild Shape', del: r.name, add: b.name }); });
    if (k && new Set(p.forms.map(norm)).size < p.forms.length) stop.push('Wild Shape เลือกร่างซ้ำกัน');
    if (k > 1) warn.push(`Wild Shape เปลี่ยนได้ 1 ร่างต่อ Long Rest (เปลี่ยนไป ${k} ร่าง)`); late('Wild Shape ', k);
  }
  return { changes, diff, warn: [...new Set(warn)], stop: [...new Set(stop)] };
}
export function optionData(db, name) { const o = db.campaign.otherOptions.find(x => norm(x.name) === norm(name)); return o && db.optionalfeatures.find(x => x.name === o.name && x.source === o.source); }
function optionNote(db, name) { const f = optionData(db, name); return f ? noteText(f.entries) : ''; }
/** คำอธิบายของตัวเลือกจากข้อความใน Subclass Feature (null = ไม่มีหัวข้อชื่อนี้) */
export function choiceEntries(db, c, v) {
  const find = e => { if (Array.isArray(e)) { for (const x of e) { const r = find(x); if (r) return r; } return null; } if (e && typeof e === 'object') { if (e.name && norm(e.name) === norm(v)) return e.entries || (e.entry ? [e.entry] : null); return find(e.entries || e.items || []); } return null; };
  for (const f of db.subclassFeature.values()) if (c.c.sc && f.subclassShortName === c.c.sc.shortName && f.className === c.c.cls && f.source === c.c.sc.source) { const t = find(f.entries); if (t) return t; }
  return null;
}
/** แถวของ v ในตารางของ Feature (Dread Allegiance: เทพ → Resistance, Cantrip) → [[หัวคอลัมน์, ค่า]] */
export function choiceRow(db, c, v) {
  const find = e => { if (Array.isArray(e)) { for (const x of e) { const r = find(x); if (r) return r; } return null; } if (!e || typeof e !== 'object') return null; if (e.type === 'table') { const r = (e.rows || []).map(x => x.row || x).find(x => norm(noteText([x[0]])) === norm(v)); return r ? r.slice(1).map((x, i) => [noteText([e.colLabels?.[i + 1] || '']), noteText([x])]) : null; } return find(e.entries || []); };
  for (const f of db.subclassFeature.values()) if (c.c.sc && f.subclassShortName === c.c.sc.shortName && f.className === c.c.cls && f.source === c.c.sc.source) { const r = find(f.entries); if (r) return r; } return [];
}
/** Spell ที่เปลี่ยนตามตัวเลือก */
export const choiceSpells = (db, c, v) => ([...SPELL_LISTS, 'daemonSide'].includes(c.id) ? optionSpells(db, c.c.sc, c, v, c.c.level) : c.id === 'deadThree' ? [DEAD3[v]] : []);
const choiceNote = (db, c, v) => { const m = companionOf(db, c.id, v); if (m) return `${c.label}\n\n${statText(m)}`; const t = choiceEntries(db, c, v); return c.label + (t ? '\n\n' + noteText(t) : ''); };
