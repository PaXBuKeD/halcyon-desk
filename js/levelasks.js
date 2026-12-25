// สิ่งที่ต้องเลือกตอนอัปเวล: แปลงกฎของ Builder เป็นรายการคำถาม ทุกข้อใช้หน้าต่างเลือกแบบเดียวกัน
import { norm, spellFilter, findSpell } from './rules/data.js';
import * as R from './rules/rules.js';
import { choicesAt, optionSpells, choiceOptions, featChoiceDefs, featExpertiseCount } from './rules/featurechoices.js';
import { renderEntries } from './rules/render.js';
import { formProblem } from './rules/wildshape.js';
import { LEVEL5_ITEMS, PLUS1_WEAPONS } from './rules/magicitems.js';
import { r08, spellItem, spellHtml, weaponItem, weaponHtml, beastItem, beastHtml, ownText } from './items.js';
import { companionOf, statHtml } from './statblock.js';
import { choiceEntries } from './rest.js';
import { listChoice, lastRow, optionPool, optionBook, bare, spellOf } from './levelup.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), cap = s => String(s)[0].toUpperCase() + String(s).slice(1);
const none = '<p class="mut">ไม่มีคำอธิบายในข้อมูลของเว็บ ดูในหนังสือ</p>', body = e => `<div class="ent">${(e && renderEntries(e)) || none}</div>`;
const plain = (v, more = {}) => ({ id: v, label: String(v), ...more }), FT = { G: 'General', O: 'Origin', EB: 'Epic Boon', DG: 'Dark Gift', FS: 'Fighting Style', 'FS:P': 'Fighting Style', 'FS:R': 'Fighting Style' };
// แลกของเดิมได้ 1 อย่างเมื่อได้ Level ของ Class นี้ (ข้อความใน Class ปี 2024) ชนิดอื่นขึ้นกับข้อความของ Feature
const SWAP = { 'Eldritch Invocations': 1, Metamagic: 1, 'Metamagic Options': 1, 'Plans (Replicate Magic Item)': 1 };
const CANTRIP = ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Warlock', 'Fighter', 'Rogue'], REST = ['Cleric', 'Druid', 'Artificer', 'Wizard', 'Paladin', 'Ranger'];

const findNamed = (e, v) => { if (Array.isArray(e)) { for (const x of e) { const r = findNamed(x, v); if (r) return r; } return null; } if (e && typeof e === 'object') { if (e.name && norm(e.name) === norm(v) && (e.entries || e.entry)) return e.entries || [e.entry]; return findNamed(e.entries || e.items || [], v); } return null; };
/** ข้อความของตัวเลือก v ใน Feature ของ Level นี้ */
const spellList = n => (n.length ? `<ul class="facts"><li><b>Spell ที่ได้</b> ${esc(n.join(', '))}</li></ul>` : '');
function optionText(db, row, sc, v) { for (const f of [...R.classFeaturesAt(db, row.cls, row.classLevel), ...R.subclassFeaturesAt(db, sc, row.classLevel)]) { const t = findNamed(f.data?.entries, v); if (t) return t; } for (const f of db.classFeature.values()) if (f.className === row.clsName && norm(f.name) === norm(v)) return f.entries; return null; }
const preText = p => (p?.text ? `<p class="${p.ok ? 'mut' : 'wrn'}">เงื่อนไข: ${esc(p.text)} ${p.ok ? '✓' : '✕'}</p>` : '') + (p?.unknown?.length ? `<p class="wrn">DM ตรวจ: ${esc(p.unknown.join(', '))}</p>` : '');

/** เตือนได้แต่เลือกได้ (warn) เลือกไม่ได้ (off) */
function featItems(db, st, d, lists, slot, cls) {
  const lvl = R.slotLevel(slot, d), taken = new Map(d.feats.filter(f => f.slot !== slot).map(f => [R.featKey(f), f]));
  return R.featPickerItems(db, lists).map(it => {
    const f = it.feat, fd = R.getFeat(db, f), pre = fd?.prerequisite ? R.checkPrereq(db, st, d, fd.prerequisite, { charLevel: lvl, slot }) : null, dup = taken.get(R.featKey(f)), fs = cls ? R.fsAllowed(fd, cls) : { ok: true };
    const bad = dup && (!fd?.repeatable || (f.variant && R.featListKey(dup) === R.featListKey(f))), ab = (fd?.ability || []).flatMap(x => (x.choose ? x.choose.from : Object.keys(x).filter(k => R.ABIL.includes(k)))).map(a => R.ABIL_SHORT[a]), bk = db.campaign.sourceAbbr[f.source] || f.source;
    return { id: it.id, label: it.label, group: it.group, data: { f, fd, pre }, sub: [bk, ab.length && '+1 ' + [...new Set(ab)].join('/'), pre?.text].filter(Boolean).join(' / '), ...(bad ? { off: 'มีแล้ว' } : !fs.ok ? { off: fs.why } : {}), ...(pre && !pre.ok ? { warn: 'ไม่ผ่านเงื่อนไข: ' + pre.why } : pre?.unknown.length ? { note: 'DM ตรวจ: ' + pre.unknown.join(', ') } : {}),
      f: { ผ่านเงื่อนไข: !pre || pre.ok ? 'ใช่' : 'ไม่ใช่', 'เพิ่ม Ability': ab.length ? [...new Set(ab)] : 'ไม่เพิ่ม', 'มี Spell': fd?.additionalSpells ? 'ใช่' : 'ไม่ใช่', หนังสือ: bk } };
  });
}
export const featHtml = i => `<h3>${esc(i.label)}</h3>${preText(i.data.pre)}${body(i.data.fd?.entries)}`;

/** คำถามย่อยของ Feat ที่เพิ่งเลือก ch() = ที่เก็บคำตอบ */
function featAsks(db, st, d, f, slot, ch, out) {
  const fd = R.getFeat(db, f); if (!fd) return; const c = ch(), T = `${fd.name}: `, one = (key, title, items, get, set, more = {}) => out.push({ key: `${slot}.${key}`, title: T + title, count: 1, items, picked: get ? [get] : [], set: ([v]) => set(v), ...more });
  const ab = fd.ability?.find(x => x.choose)?.choose; if (ab) one('ability', `เพิ่ม Ability +${ab.amount || 1}`, ab.from.map(a => plain(a, { label: R.ABIL_FULL[a], sub: 'ตอนนี้ ' + d.ab[a].total })), c.ability, v => { ch().ability = v; });
  const stl = fd.skillToolLanguageProficiencies?.[0]?.choose?.[0] || fd.skillProficiencies?.find(s => s.choose || s.any);
  if (stl) { let n = stl.count || stl.choose?.count || stl.any || 1; const from = stl.choose?.from?.map(R.skillName) || (stl.from && !stl.from.includes('anySkill') ? stl.from.map(R.skillName) : null), sh = stl.from?.includes('anyTool') && d.toolChoices.find(x => x.id === `feat:${slot}|stl`); if (sh) n = Math.max(0, n - sh.picked.length); if (n) out.push({ key: slot + '.skills', title: T + 'Skill', count: n, soft: !!sh, hint: sh ? 'เลือก Tool แทนได้' : '', items: skillItems(d, from, c.skills), picked: c.skills || [], set: v => { ch().skills = v; } }); }
  const ne = featExpertiseCount(fd); if (ne) out.push({ key: slot + '.exp', title: T + 'Expertise', count: ne, items: expItems(d, null, c.expertise), picked: c.expertise || [], set: v => { ch().expertise = v; } });
  for (const x of featChoiceDefs(fd, db)) out.push({ key: `${slot}.x.${x.id}`, title: T + x.label, count: x.count, items: x.options.map(o => { const op = db.campaign.otherOptions.find(y => y.sheet === o); return plain(o, { label: bare(o), data: op }); }), detail: i => `<h3>${esc(i.label)}</h3>${body(i.data ? optionBook(db, i.data)?.entries : findNamed(fd.entries, i.label))}`, picked: (c.x?.[x.id] || []).filter(Boolean), set: v => { const t = ch(); t.x = { ...t.x, [x.id]: v }; } });
  const named = (fd.additionalSpells || []).filter(o => o.name); if (named.length > 1 && !f.variant) one('list', 'รายชื่อ Spell', named.map(o => plain(o.name)), c.spellOption, v => { ch().spellOption = v; });
  const sa = R.featSpellAbilityChoices({ data: fd, choices: c, variant: f.variant }); if (sa) one('sa', 'Ability ที่ใช้ร่าย Spell', sa.map(a => plain(a, { label: R.ABIL_FULL[a], sub: 'Modifier ' + R.fmt(d.ab[a].mod) })), c.spellAbility, v => { ch().spellAbility = v; });
}
const skillItems = (d, from, mine = []) => (from || R.SKILLS.map(s => s.name)).map(R.skillName).map(n => plain(n, { sub: R.ABIL_FULL[R.SKILLS.find(s => s.name === n)?.ab] || '', ...(d.skills[n]?.prof && !(mine || []).includes(n) ? { off: 'มี Proficiency แล้ว' } : {}) }));
const expItems = (d, from, mine = []) => Object.keys(d.skills).filter(n => d.skills[n].prof && (!from || from.includes(n))).sort().map(n => plain(n, d.skills[n].exp && !(mine || []).includes(n) ? { off: 'มี Expertise แล้ว' } : {}));
const tagSpell = (db, s, more) => { const i = spellItem(db, s, more); return { ...i, id: s.name }; };

/** รายการคำถามทั้งหมดของ Level ใหม่ { key, title, count, items, detail, picked, set(ids), soft: ไม่เลือกก็ได้, swap } */
export function asksOf(db, s, st0, d0, st) {
  const d = R.derive(db, st), row = lastRow(d), lv = row.lv, out = [], sc = lv.subclass ? R.getSubclass(db, row.clsName, lv.subclass) : d.subclasses[row.clsName], slot = 'L' + row.charLevel, cls = row.clsName, sw = st.swap = st.swap || {};
  const push = a => out.push({ count: 1, picked: [], ...a }), arr = (key, title, count, items, more = {}) => push({ key, title, count, items, picked: lv[key] || [], set: v => { lv[key] = v; }, ...more });

  if (st0.speciesAsk) {
    const set = c => R.grantsFrom(R.getRace(db, { species: { ...st.species, ...c } })?.additionalSpells, d.level, 'x', R.getRace(db, { species: { ...st.species, ...c } })?._versionName || c.version || c.option).grants.map(g => (g.fixed || [g.choose]).join()).sort().join('|');
    if (new Set(st0.speciesAsk.map(set)).size > 1) push({ key: 'species', title: `สายของ ${st.species.sheet}`, hint: 'Sheet ไม่ได้บอกสายไว้ Spell ของเผ่าขึ้นกับสายที่เลือก', items: st0.speciesAsk.map((c, i) => plain(String(i), { label: [c.version, c.option].filter(Boolean).join(' / ') || st.species.sheet, data: c })), detail: i => `<h3>${esc(i.label)}</h3>${body(R.getRace(db, { species: { ...st.species, ...i.data } })?.entries)}`, picked: st.speciesPicked ? [st.speciesPicked] : [], set: ([v]) => { st.speciesPicked = v; Object.assign(st.species, st0.speciesAsk[v]); } });
  }
  // Simic Hybrid: การเปลี่ยนแปลงอย่างที่สองได้ตอน Level 5
  const sp = db.campaign.species.find(x => x.sheet === st.species.sheet), enh = R.speciesPicks(sp, d.level, st.species.option);
  if (enh.second && !st0.species.choices?.option2) push({ key: 'species.option2', soft: d.level > 5, title: `${R.optionTrait(sp.sheet)} อย่างที่สอง`, hint: d.level > 5 ? 'Sheet ไม่ได้จดไว้ เลือกแล้วเว็บจะจดให้' : 'ได้ตอน Level 5', items: enh.second.map(o => plain(o)), detail: i => `<h3>${esc(i.label)}</h3>${body(R.getRace(db, st)?.entries?.filter(e => e?.name === R.optionTrait(sp.sheet)))}`, picked: [st.species.choices?.option2].filter(Boolean), set: ([v]) => { st.species.choices = { ...st.species.choices, option2: v || '' }; } });
  for (const { index, id } of st0.choiceAsk || []) {
    const r = d.levelRows[index], q = r && d.subclasses[r.clsName], def = q && choicesAt(r, q).find(x => x.id === id); if (!def) continue; const n = d.classLevels[r.clsName];
    push({ key: 'old.' + id, soft: true, title: def.feature, hint: 'Sheet ไม่ได้จดไว้ เลือกแล้วเว็บจะเพิ่ม Spell ที่ควรได้ให้ครบ', items: def.options.map(o => plain(o, { sub: optionSpells(db, q, def, o, n).join(', ') })), detail: i => `<h3>${esc(i.label)}</h3><p class="mut">${esc(def.feature)}</p>${spellList(optionSpells(db, q, def, i.id, n))}${body(optionText(db, r, q, def.feature))}`, picked: r.lv.fc?.[id] || [], set: v => { r.lv.fc = { ...r.lv.fc, [id]: v }; st.levels[index].fc = r.lv.fc; } });
  }
  const choices = R.levelChoices(db, st, d, row), order = ['subclass', 'order', 'asi', 'fightingStyle']; choices.sort((a, b) => (order.indexOf(a.type) + 1 || 9) - (order.indexOf(b.type) + 1 || 9));
  for (const c of choices) {
    if (c.type === 'subclass') push({ key: 'subclass', title: 'Subclass', items: R.campSubclasses(db, cls).map(x => { const q = R.getSubclass(db, cls, x.sheet); return { id: x.sheet, label: x.name, data: { x, q }, sub: [x.book, q?.casterProgression ? 'ร่าย Spell' : q?.additionalSpells && 'ได้ Spell เพิ่ม'].filter(Boolean).join(' / '), ...(x.warn ? { note: 'DM ตรวจละเอียดเป็นพิเศษ' } : {}), f: { หนังสือ: x.book, Spell: q?.casterProgression ? 'ร่าย Spell' : q?.additionalSpells ? 'ได้ Spell เพิ่ม' : 'ไม่มี' } }; }),
      detail: i => `<h3>${esc(i.label)}</h3><p class="mut">${esc(i.data.x.book)}</p>${(i.data.q?.subclassFeatures || []).map(r => db.getSubclassFeature(r)).filter(Boolean).map(f => `<div class="ent"><h4>Level ${f.level}: ${esc(f.name)}</h4>${renderEntries(f.entries)}</div>`).join('')}`,
      picked: lv.subclass ? [lv.subclass] : [], set: ([v]) => { if (v === lv.subclass) return; for (const k of ['fc', 'subSkills', 'subExpertise', 'subDupSkills', 'options']) delete lv[k]; for (const o of [st.grants, st.tools, st.langs]) for (const k of Object.keys(o || {})) if (k.startsWith(`sub:${cls}`)) delete o[k]; lv.subclass = v; } });
    if (c.type === 'order') push({ key: 'order', title: c.name, items: c.options.map(o => plain(o, { sub: o === c.cantripBonus ? 'ได้ Cantrip เพิ่ม 1 บท' : '' })), detail: i => `<h3>${esc(i.id)}</h3>${body(optionText(db, row, sc, i.id))}`, picked: lv.order ? [lv.order] : [], set: ([v]) => { lv.order = v; if (lv.spells) lv.spells.cantrips = []; } });
    if (c.type === 'skills') arr('skills', `Skill ของ ${cls}`, c.count, skillItems(d, c.from, lv.skills));
    if (c.type === 'bonusSkills') arr('bonusSkills', `${c.feature}: Skill`, c.count, skillItems(d, c.from, lv.bonusSkills));
    if (c.type === 'subSkills' && c.count) arr('subSkills', `Skill จาก ${c.sub}`, c.count, skillItems(d, c.from, lv.subSkills), { soft: c.orLanguage, hint: [c.expertise && 'ได้ Expertise ด้วย', c.orLanguage && 'เลือกภาษาแทนได้'].filter(Boolean).join(' / ') });
    if (c.type === 'subDupSkills') arr('subDupSkills', `Skill แทนตัวที่มีแล้ว (${c.sub})`, c.count, skillItems(d, c.from, lv.subDupSkills));
    if (c.type === 'expertise') arr('expertise', 'Expertise', c.count, expItems(d, c.from, lv.expertise));
    if (c.type === 'subExpertise') arr('subExpertise', `Expertise จาก ${c.sub}`, c.count, expItems(d, c.from, lv.subExpertise));
    if (c.type === 'asi') {
      const a = lv.asi = lv.asi || (c.boon ? { mode: 'feat' } : {});
      if (!c.boon) push({ key: 'asi', title: 'Ability Score Improvement', items: [plain('asi', { label: 'เพิ่ม Ability Score', sub: '+2 ให้ค่าเดียว หรือ +1 สองค่า' }), plain('feat', { label: 'รับ Feat' })], detail: i => `<h3>${esc(i.label)}</h3>${body(optionText(db, row, sc, 'Ability Score Improvement') || R.classFeaturesAt(db, row.cls, row.classLevel).find(f => /Ability Score/.test(f.ref))?.data?.entries)}`, picked: a.mode ? [a.mode] : [], set: ([v]) => { if (v !== a.mode) { R.clearFeatSlot(st, slot); lv.asi = { mode: v }; } } });
      if (a.mode === 'asi') push({ key: 'asiAb', title: 'เพิ่ม Ability Score', hint: 'เลือกค่าเดียวได้ +2 เลือกสองค่าได้ +1 ทั้งคู่', count: 2, min: 1, items: R.ABIL.map(k => plain(k, { label: R.ABIL_FULL[k], sub: 'ตอนนี้ ' + d0.ab[k].total, ...(d0.ab[k].total >= 20 ? { off: 'ถึง 20 แล้ว' } : {}) })), picked: Object.keys(a.ab || {}), set: v => { a.ab = v.length === 1 ? { [v[0]]: 2 } : Object.fromEntries(v.slice(0, 2).map(k => [k, 1])); } });
      if (a.mode === 'feat') {
        const items = featItems(db, st, d, c.boon ? ['epicBoons', 'generalFeats', 'originFeats', 'darkGifts'] : ['generalFeats', 'originFeats', 'darkGifts', 'feats2014'], slot), now = a.feat && items.find(i => i.data.f.name === a.feat.name && i.data.f.source === a.feat.source && i.data.f.sheet === a.feat.sheet);
        push({ key: 'feat', title: c.boon ? 'Epic Boon หรือ Feat' : 'Feat', items, detail: featHtml, picked: now ? [now.id] : [], set: ([v]) => { const i = items.find(x => x.id === v); if (!i || v === now?.id) return; a.feat = { ...i.data.f }; a.featChoices = {}; R.clearFeatSlot(st, slot); } });
        if (a.feat) featAsks(db, st, d, a.feat, slot, () => (a.featChoices = a.featChoices || {}), out);
      }
    }
    if (c.type === 'fightingStyle') styleAsk();
    if (c.type === 'featureChoice') {
      const def = c.def, cur = lv.fc?.[def.id] || [], stem = def.id.replace(/\d+$/, ''), before = def.line ? d.levelRows.filter(r => r.index < row.index && r.clsName === cls).flatMap(r => Object.entries(r.lv.fc || {}).filter(([k]) => k !== def.id && k.replace(/\d+$/, '') === stem).flatMap(([, v]) => v || [])) : [], lists = choiceOptions(def, d, db).map(l => [...new Set(l)]), cc = { id: def.id, label: def.feature, c: { cls, sub: sc?._camp?.sheet, sc, level: row.classLevel } };
      const itemOf = o => { const w = def.weapons && R.masteryWeapons(db).find(x => x.name === o), sp = def.book && spellOf(db, o), off = before.includes(o) ? { off: 'เลือกไปแล้ว' } : {}; return w ? { ...weaponItem(db, w), id: o, ...off } : sp ? tagSpell(db, sp, off) : plain(o, listChoice(def) ? { sub: optionSpells(db, sc, def, o, row.classLevel).join(', '), ...off } : off); };
      const detail = i => { const m = companionOf(db, def.id, i.id); if (i.data?.mastery) return weaponHtml(db, i.data); if (i.data?.level !== undefined) return spellHtml(db, i.data); return m ? statHtml(m, { sheet: s, cls, level: row.classLevel }, def.feature) : `<h3>${esc(i.label)}</h3><p class="mut">${esc(def.feature)}</p>${r08(db, def.feature)}${listChoice(def) ? spellList(optionSpells(db, sc, def, i.id, row.classLevel)) : ''}${body(choiceEntries(db, cc, i.id) || optionText(db, row, sc, i.id) || (def.replaces && optionText(db, row, sc, def.replaces)) || (listChoice(def) && optionText(db, row, sc, def.feature)))}`; };
      if (def.book) lists.forEach((l, k) => push({ key: `fc.${def.id}.${k}`, title: `${def.feature} ${def.labels?.[k] || ''}`, items: l.map(itemOf), detail, picked: cur[k] ? [cur[k]] : [], set: ([v]) => { const n = [...(lv.fc?.[def.id] || [])]; n[k] = v; lv.fc = { ...lv.fc, [def.id]: n }; } }));
      else push({ key: 'fc.' + def.id, title: def.feature, soft: def.optional, hint: def.optional ? `ไม่เลือก = ใช้ ${def.replaces} ตามปกติ` : /Long Rest|Short/.test(def.note || '') ? 'เปลี่ยนได้ตอน Rest' : '', count: def.count || 1, items: (lists[0] || []).map(itemOf), detail, picked: cur.filter(Boolean), set: v => { lv.fc = { ...lv.fc, [def.id]: v }; } });
    }
    if (c.type === 'optional') optionAsk(c, c.count);
    if (c.type === 'mastery') push({ key: 'mastery', title: 'Weapon Mastery', count: c.count, items: d.mastery.options.map(w => ({ ...weaponItem(db, w), id: w.name, ...(d.mastery.chosen.includes(w.name) && !(lv.mastery || []).includes(w.name) ? { off: 'มีแล้ว' } : {}) })), detail: i => weaponHtml(db, i.data), picked: lv.mastery || [], set: v => { lv.mastery = v; } });
  }

  // ---- แลกตัวเลือกเดิม 1 อย่าง
  function optionAsk(c, n) {
    const old = d.optionals.filter(o => o.name === c.name).flatMap(o => o.chosen), mine = lv.options?.[c.name] || [], ctx = { charLevel: d.level, cls, classLevel: row.classLevel };
    const items = optionPool(db, c).map(o => { const b = optionBook(db, o), pre = b?.prerequisite ? R.checkPrereq(db, st, d, b.prerequisite, ctx) : null, bk = db.campaign.sourceAbbr[o.source] || o.source || ''; return { id: o.sheet, label: o.name, data: { b, pre }, sub: [bk, pre?.text].filter(Boolean).join(' / '), ...(old.includes(o.sheet) && !mine.includes(o.sheet) ? { off: 'มีแล้ว' } : {}), ...(pre && !pre.ok ? { warn: 'ไม่ผ่านเงื่อนไข: ' + pre.why } : {}), f: { ผ่านเงื่อนไข: !pre || pre.ok ? 'ใช่' : 'ไม่ใช่', หนังสือ: bk } }; });
    push({ key: 'opt.' + c.name, title: c.name, count: n + (sw[c.name] ? 1 : 0), hint: sw[c.name] ? `รวมตัวที่แลกแทน ${bare(sw[c.name])}` : '', items, detail: i => `<h3>${esc(i.label)}</h3>${preText(i.data.pre)}${body(i.data.b?.entries)}`, picked: mine, set: v => { lv.options = { ...lv.options, [c.name]: v }; } });
    for (const o of d.optFeatSlots.filter(x => x.row === row.index && mine.includes(x.sheet))) { const cur = st.optFeats[o.sheet]?.feat, list = featItems(db, st, d, o.lists, o.slot), now = cur && list.find(i => i.data.f.name === cur.name && i.data.f.source === cur.source && i.data.f.sheet === cur.sheet); push({ key: o.slot, title: `Feat จาก ${o.name}`, items: list, detail: featHtml, picked: now ? [now.id] : [], set: ([v]) => { st.optFeats[o.sheet] = { feat: { ...list.find(x => x.id === v).data.f }, featChoices: {} }; } }); if (cur) featAsks(db, st, d, cur, o.slot, () => (st.optFeats[o.sheet].featChoices = st.optFeats[o.sheet].featChoices || {}), out); }
  }
  function styleAsk() { const sl = 'FS' + row.charLevel, items = featItems(db, st, d, ['fightingStyles'], sl, cls), cur = lv.fightingStyle, now = cur && items.find(i => i.data.f.name === cur.name && i.data.f.source === cur.source); push({ key: 'fs', title: 'Fighting Style', items, detail: featHtml, picked: now ? [now.id] : [], set: ([v]) => { const i = items.find(x => x.id === v); if (i && v !== now?.id) { lv.fightingStyle = { ...i.data.f }; lv.fsChoices = {}; } } }); if (cur) featAsks(db, st, d, cur, sl, () => (lv.fsChoices = lv.fsChoices || {}), out); }
  const swapAsk = (key, title, old, apply, hint, detail) => { if (old.length) push({ key: 'swap.' + key, swap: true, soft: true, title: `แลก ${title} เดิม`, hint, items: old.map(o => plain(o, { label: bare(o) })), detail, picked: sw[key] ? [sw[key]] : [], set: ([v]) => { const back = sw[key]; if (back) { delete sw[key]; apply(null, back); } if (v) { sw[key] = v; apply(v); } } }); };
  for (const o of d0.optionals.filter(x => x.cls === cls)) {
    const old = o.chosen; swapAsk(o.name, o.name, old, (v, back) => { const r = st.levels.find(l => l.options?.[o.name]?.includes(v)); if (v && r) r.options[o.name] = r.options[o.name].filter(x => x !== v); if (back) { const f = st.levels.find(l => l.cls === cls); f.options = { ...f.options, [o.name]: [...(f.options?.[o.name] || []), back] }; if (lv.options?.[o.name]) lv.options[o.name] = lv.options[o.name].filter(x => x !== back).slice(0, choices.find(c => c.type === 'optional' && c.name === o.name)?.count || 0); } }, SWAP[o.name] ? 'แลกได้ 1 อย่างเมื่อได้ Level นี้' : 'แลกได้เฉพาะเมื่อข้อความของ Feature อนุญาต', i => { const x = optionPool(db, o).find(y => y.sheet === i.id); return `<h3>${esc(i.label)}</h3>${body(x && optionBook(db, x)?.entries)}`; });
    if (sw[o.name] && !choices.some(c => c.type === 'optional' && c.name === o.name)) optionAsk(o, 0);
  }
  if (cls === 'Fighter') {
    const at = st0.levels.findIndex(l => l.cls === 'Fighter' && l.fightingStyle), old = at >= 0 && st0.levels[at].fightingStyle;
    if (old) { swapAsk('fs', 'Fighting Style', [old.name], v => { if (v) delete st.levels[at].fightingStyle; else { st.levels[at].fightingStyle = { ...old }; if (!choices.some(c => c.type === 'fightingStyle')) delete lv.fightingStyle; } }, 'Fighter แลกได้ทุกครั้งที่ได้ Level Fighter'); if (sw.fs && !choices.some(c => c.type === 'fightingStyle')) styleAsk(); }
  }

  // ---- Spell ของ Class
  const ci = d.spellcasting.find(x => x.cls === cls);
  if (ci) {
    const c = choices.find(x => x.type === 'spells') || {}, more = d.grants.filter(g => g.owner === cls && g.kind === 'expanded').flatMap(g => R.expandedSpells(db, g)), pool = [...new Set([...spellFilter(db, `class=${ci.listClass}`), ...more])], sp = lv.spells = lv.spells || { cantrips: [], book: [] }, given = new Map(d.grants.flatMap(g => (g.picked || []).map(n => [n, g.label]))), inSheet = new Set(s.spells.map(x => norm(x.name)));
    const old = d0.spellcasting.find(x => x.cls === cls), have = k => new Set(ci.chosen[k].filter(n => !(sp[k] || []).includes(n)));
    const spells = (key, k, title, count, list, hint) => { const own = have(k); push({ key, title, count, hint, items: list.map(x => tagSpell(db, x, own.has(x.name) || (inSheet.has(norm(x.name)) && norm(sw.cantrip || '') !== norm(x.name)) ? { off: 'มีแล้ว' } : given.has(x.name) ? { off: 'ได้จาก ' + given.get(x.name) } : {})).sort((a, b) => a.group.localeCompare(b.group, undefined, { numeric: true }) || a.label.localeCompare(b.label)), detail: i => spellHtml(db, i.data), picked: sp[k], set: v => { sp[k] = v; } }); };
    if (old && CANTRIP.includes(cls)) swapAsk('cantrip', 'Cantrip', old.chosen.cantrips, (v, back) => { const r = st.levels.find(l => l !== lv && l.spells?.cantrips.includes(v)); if (v && r) r.spells = { ...r.spells, cantrips: r.spells.cantrips.filter(x => x !== v) }; if (back) { const f = st.levels.find(l => l.cls === cls && l !== lv); f.spells = { ...f.spells, cantrips: [...(f.spells?.cantrips || []), back] }; sp.cantrips = sp.cantrips.slice(0, c.cantrips || 0); } }, `แลกได้ 1 บทเมื่อได้ Level ${cls}`, i => spellHtml(db, spellOf(db, i.id)));
    const nc = (c.cantrips || 0) + (sw.cantrip ? 1 : 0); if (nc) spells('cantrips', 'cantrips', `Cantrip ของ ${cls}`, nc, pool.filter(x => x.level === 0), sw.cantrip ? `รวมบทที่แลกแทน ${sw.cantrip}` : '');
    if (c.book) spells('book', 'book', 'Spell ลง Spellbook', c.book, pool.filter(x => x.level > 0 && x.level <= ci.maxLevel), `ถึง Spell Level ${ci.maxLevel}`);
    if (ci.preparedMax) {
      const alw = R.alwaysPrepared(db, d, cls).same, list = ci.bookMax ? [...ci.chosen.book, ...d.grants.filter(g => g.owner === cls && g.toBook).flatMap(g => g.picked || [])].map(n => findSpell(db, n)).filter(x => x && x.level <= ci.maxLevel) : pool.filter(x => x.level > 0 && x.level <= ci.maxLevel), was = st0.prepared[cls] || [], now = (st.prepared[cls] || []).filter(n => !alw.has(n)), lost = was.filter(n => !now.includes(n) && !alw.has(n)).length;
      const all = [...new Map([...list, ...was.map(n => spellOf(db, n)).filter(Boolean)].map(x => [x.name, x])).values()];
      push({ key: 'prepared', prep: true, title: `Spell ที่เตรียมของ ${cls}`, count: ci.preparedMax, hint: [`ถึง Spell Level ${ci.maxLevel}`, ci.bookMax ? 'จาก Spellbook รวมบทใหม่ข้างบน' : REST.includes(cls) ? 'เปลี่ยนตอน Long Rest ได้ด้วย' : 'แลกบทเดิมได้ 1 บทเมื่อได้ Level นี้'].join(' / '), warn: !REST.includes(cls) && lost > 1 ? `${cls} แลก Spell ได้ 1 บทต่อ Level (เอาออก ${lost} บท)` : '', items: all.map(x => tagSpell(db, x, alw.has(x.name) || s.spells.some(y => y.always && norm(y.name) === norm(x.name)) ? { star: 1, off: 'เตรียมไว้ตลอดจาก Feature' } : {})).sort((a, b) => b.data.level - a.data.level || a.label.localeCompare(b.label)), detail: i => spellHtml(db, i.data), picked: now, set: v => { st.prepared = { ...st.prepared, [cls]: v }; } });
    }
  }

  // ---- Spell, Tool และภาษาที่ Feature ใหม่ให้เลือก
  const own = new Set([...s.spells.map(x => x.name), ...(lv.spells?.book || []), ...(lv.spells?.cantrips || [])].map(norm)), seen = new Map(d0.grants.map(g => [g.id, g]));
  for (const g of d.grants) if (!g.fixed && g.kind !== 'expanded' && !seen.has(g.id)) { const t = R.grantTaken(db, d, g); for (const n of g.picked) t.delete(n); push({ key: 'g.' + g.id, title: `Spell จาก ${g.label}`, hint: g.toBook ? 'ลง Spellbook' : 'ใช้ได้ตลอด ไม่นับจำนวนที่เตรียม', count: g.count, items: g.options.map(x => tagSpell(db, x, t.has(x.name) ? { off: 'มีแล้ว: ' + t.get(x.name) } : own.has(norm(x.name)) ? { off: 'มีใน Sheet แล้ว' } : {})), detail: i => spellHtml(db, i.data), picked: g.picked, set: v => { st.grants = { ...st.grants, [g.id]: v }; } }); }
  const know = new Set([...String(s.cells.I52 || '').split(','), ...s.langs].map(norm).filter(Boolean));
  for (const [k, list, old, taken, w] of [['tools', d.toolChoices, d0.toolChoices, R.toolTaken, 'Tool'], ['langs', d.langChoices, d0.langChoices, (x, id) => R.langTaken(st, x, id), 'ภาษา']]) for (const c of list) { if (old.some(x => x.id === c.id) || (!c.count && !c.picked.length)) continue; const t = taken(d, c.id); push({ key: `${k}.${c.id}`, title: `${w}จาก ${c.label}`.replace('Toolจาก', 'Tool จาก'), hint: c.what, soft: !!c.shared, count: c.count, items: c.options.map(n => plain(n, { ...(ownText(db, n) ? { data: n } : {}), ...(!c.picked.includes(n) && (t.has(n) || know.has(norm(n))) ? { off: 'มีแล้ว' } : {}) })), detail: i => `<h3>${esc(i.label)}</h3><div class="ent">${i.data ? ownText(db, i.data) : ''}</div>`, picked: c.picked, set: v => { st[k] = { ...st[k], [c.id]: v }; } }); }

  if (d.wildShape && cls === 'Druid' && (d.wildShape.count > (d0.wildShape?.count || 0) || d.wildShape.maxCR > (d0.wildShape?.maxCR || 0))) push({ key: 'wild', title: 'ร่าง Wild Shape', hint: `CR ไม่เกิน ${d.wildShape.maxCR === 0.25 ? '1/4' : d.wildShape.maxCR === 0.5 ? '1/2' : d.wildShape.maxCR}`, count: d.wildShape.count, items: db.beasts.filter(b => !formProblem(b, d.wildShape)).map(b => ({ ...beastItem(db, b), id: b.name })), detail: i => beastHtml(i.data), picked: d.wildShape.chosen, set: v => { st.wildShape = v; } });
  if (d.level === 5) {
    const m = st.magicItem = st.magicItem || {}; push({ key: 'mi', title: 'Magic Item ของ Level 5', hint: 'ตามกฎ R01 Character ที่เริ่มจาก Level 1 ได้ 1 ชิ้น', soft: true, items: LEVEL5_ITEMS.map(i => plain(i.name, { sub: i.suits, data: i })), detail: i => `<h3>${esc(i.label)}</h3><p class="mut">เหมาะกับ ${esc(i.data.suits)}</p><div class="ent">${ownText(db, i.data.data || i.data.name) || '<p>+1 ให้ Attack roll และ Damage roll (อาวุธ) หรือ AC (โล่)</p>'}</div>`, picked: m.name ? [m.name] : [], set: ([v]) => { st.magicItem = { name: v }; } });
    if (m.name === 'Weapon, +1') push({ key: 'miw', title: 'อาวุธที่เป็น +1', items: PLUS1_WEAPONS.map(n => { const w = R.masteryWeapons(db).find(x => x.name === n); return w ? { ...weaponItem(db, w), id: n } : plain(n); }), detail: i => (i.data ? weaponHtml(db, i.data) : `<h3>${esc(i.label)}</h3>${none}`), picked: m.weapon ? [m.weapon] : [], set: ([v]) => { m.weapon = v; } });
  }
  return { asks: out, d };
}
/** ข้อที่ยังไม่ครบ และข้อที่เลือกเกินกฎ */
export function checkAsks(asks) {
  const need = asks.filter(a => !a.soft && a.picked.length < Math.min(a.min || a.count, a.items.filter(i => !i.off || a.picked.includes(i.id)).length || (a.min || a.count))), warn = [];
  for (const a of asks) { if (a.picked.length > a.count && !a.prep) warn.push(`${a.title} เลือกเกิน ${a.count} อย่าง`); if (a.warn) warn.push(a.warn); for (const id of a.picked) { const i = a.items.find(x => x.id === id); if (i?.warn) warn.push(`${i.label} ${i.warn}`); if (i?.note) warn.push(`${i.label}: ${i.note}`); } }
  return { need, warn };
}
