// ทดสอบกฎ Rest กับข้อมูลหนังสือจริง (ต้องต่ออินเทอร์เน็ต): node tests/rules.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import { restModel, startPick, restPlan, parseClasses } from '../js/rest.js';
import { getSubclass, campSubclasses } from '../js/rules/rules.js';
import { landSpells } from '../js/rules/featurechoices.js';
import { parseSheet, spellSlots, SPELLS } from '../js/sheet21.js';
import { loadCompanions, companionOf, statHtml, statText } from '../js/statblock.js';
import { choiceHtml, optionHtml, beastHtml, spellHtml, weaponHtml } from '../js/items.js';
import { masteryWeapons, newCharacter, derive, getFeat, featPickerItems, expandedSpells } from '../js/rules/rules.js';
import { tagsToText, renderTags, entriesToText } from '../js/rules/render.js';
import { goodsItem, goodsHtml, ownHtml } from '../js/items.js';
import { goods } from '../js/trade.js';
import { catalog, itemNote } from '../js/rules/shop.js';
import { HALF, FULL, GEM } from '../js/prices.js';
import { findItem } from '../js/rules/equip.js';
import { build } from '../scripts/prices.mjs';
import { TABS, GREY_DEMO, setCell, grid } from '../js/sample.js';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url))));
await loadCompanions(db);
let n = 0; const t = (name, f) => { f(); n++; console.log('✓', name); };
/** ชีทสมมติ: spells = { ชื่อ: 1 เตรียม | 0 ไม่เตรียม | 'a' เตรียมไว้ตลอด } */
function make(cls, level, spells = {}, cells = {}) {
  const tabs = TABS(), grey = new Set(); for (const lv in SPELLS) for (const s of spellSlots(lv)) { setCell(tabs, `${s.tab}!${s.cell}`, ''); setCell(tabs, `${s.tab}!${s.box}`, +lv ? 0 : 'c'); }
  for (const c of ['C', 'P', 'AC']) for (let r = 59; r < 85; r++) setCell(tabs, `v2.1!${c}${r}`, '');
  const at = {}; for (const [k, v] of Object.entries(spells)) { const d = db.spellByName.get(norm(k)); assert(d, k); const s = spellSlots(d.level)[at[d.level] = (at[d.level] ?? -1) + 1]; setCell(tabs, `${s.tab}!${s.cell}`, k); if (d.level) setCell(tabs, `${s.tab}!${s.box}`, v ? 1 : 0); if (v === 'a') grey.add(`${s.tab}!${s.cell}`); }
  for (const [k, v] of Object.entries({ T5: cls, AL6: level, ...cells })) setCell(tabs, 'v2.1!' + k, v);
  const st = { tabs, grey, sheet: parseSheet(tabs, grey) }; st.m = restModel(db, st.sheet); st.p = startPick(st.m); st.plan = () => restPlan(db, st.sheet, st.m, st.p);
  st.save = () => { const x = st.plan(); assert.deepEqual(x.stop, []); for (const c of x.changes) { if (c.from !== null) { const [tab, a] = c.cell.split('!'); const now = (() => { const [, L, r] = /([A-Z]+)(\d+)/.exec(a); const i = [...L].reduce((q, ch) => q * 26 + ch.charCodeAt(0) - 64, 0); return tabs[tab]?.[r - 1]?.[i - 1] ?? ''; })(); assert.equal(String(now), String(c.from), c.cell); } setCell(tabs, c.cell, c.to); if (c.fill) grey[c.fill === 'grey' ? 'add' : 'delete'](c.cell); } return parseSheet(tabs, grey); };
  return st;
}
const names = (s, f = () => true) => s.spells.filter(x => x.lv && x.on && f(x)).map(x => x.name).sort();

t('อ่าน Class จากช่องเดียว รวมทุก Subclass ของแคมเปญและแบบหลาย Class', () => {
  assert.deepEqual(parseClasses(db, 'Apocalypse Sorcerer 4 Life Cleric 3'), [{ cls: 'Sorcerer', level: 4, sub: 'Apocalypse' }, { cls: 'Cleric', level: 3, sub: 'Life' }]);
  assert.deepEqual(parseClasses(db, 'Fighter 5 / Wizard 2').map(c => c.cls + c.level), ['Fighter5', 'Wizard2']); assert.deepEqual(parseClasses(db, 'Rogue', 1), [{ cls: 'Rogue', level: 1, sub: '' }]); assert.deepEqual(parseClasses(db, '', 1), []);
  const wrong = []; for (const c of db.campaign.classes) for (const s of campSubclasses(db, c.name)) { const r = parseClasses(db, `${s.sheet} ${c.name} 5`); if (r.length !== 1 || r[0].sub !== s.sheet || r[0].cls !== c.name) wrong.push(`${s.sheet} ${c.name} → ${JSON.stringify(r)}`); } assert.deepEqual(wrong, []);
});
t('Cleric: ตัวอย่างนับ 9/9 และ Domain Spell ไม่นับ', () => { const s = parseSheet(TABS(), new Set(GREY_DEMO)), m = restModel(db, s); assert.deepEqual([startPick(m).on.size, m.spells.limit, m.spells.always.length], [9, 9, 6]); assert(!m.spells.pick.some(x => x.level > 3)); });
t('Cleric: เปลี่ยน Spell ข้าม Level ช่องเก่าว่าง ช่องใหม่ได้ Note', () => { const c = make('Life Cleric 5', 5, { Bless: 'a', Sanctuary: 1, Command: 1, 'Dispel Magic': 1 }); c.p.on.delete(norm('Sanctuary')); c.p.on.add(norm('Bane')); c.p.on.delete(norm('Command')); c.p.on.add(norm('Silence')); const x = c.plan(); assert.deepEqual(x.warn, []); assert.match(x.changes.find(y => y.to === 'Silence').note, /^Level 2 Illusion/); const s = c.save(); assert.deepEqual(names(s), ['Bane', 'Bless', 'Dispel Magic', 'Silence']); assert.equal(s.spells.length, 4); assert(s.spells.find(y => y.name === 'Bless').always); });
t('Wizard: เตรียมจาก Spellbook เปลี่ยนแค่ช่องติ๊ก ตำราไม่หาย', () => { const c = make('Scribes Wizard 5', 5, { Shield: 1, 'Magic Missile': 1, 'Feather Fall': 0, Fireball: 0 }); c.p.on.delete(norm('Shield')); c.p.on.add(norm('Fireball')); const x = c.plan(); assert.deepEqual(x.changes.map(y => y.to).sort(), [0, 1]); const s = c.save(); assert.equal(s.spells.length, 4); assert.deepEqual(names(s), ['Fireball', 'Magic Missile']); c.p.rest = 'short'; assert.deepEqual(c.plan().warn, []); c.p.on.add(norm('Feather Fall')); assert.match(c.plan().warn.join(), /Memorize Spell/); });
t('Wizard เลือก Spell นอกตำราไม่ได้ / เกินจำนวนเตือนแต่ไม่หยุด', () => { const c = make('Wizard 1', 1, { Shield: 1, Sleep: 1, 'Mage Armor': 1, Jump: 1, 'Feather Fall': 0 }); c.p.on.add(norm('Feather Fall')); let x = c.plan(); assert.match(x.warn[0], /เกินจำนวน/); assert.deepEqual(x.stop, []); c.p.on.add(norm('Fireball')); assert.equal(c.plan().stop.length, 1); });
t('Paladin และ Ranger เปลี่ยนเกิน 1 บทแล้วเตือน', () => { for (const k of ['Paladin', 'Ranger']) { const c = make(k + ' 5', 5, { 'Cure Wounds': 1, 'Detect Magic': 1 }); const [a, b] = c.m.spells.pick.filter(x => x.level === 1 && !/Cure|Detect/.test(x.name)); c.p.on.delete('curewounds'); c.p.on.add(norm(a.name)); assert.deepEqual(c.plan().warn, []); c.p.on.delete('detectmagic'); c.p.on.add(norm(b.name)); assert.match(c.plan().warn[0], /1 บทต่อ Long Rest/); } });
t('Bard, Sorcerer, Warlock, Eldritch Knight ไม่มีหน้าเตรียม Spell ตอน Rest', () => { for (const k of ['Bard 5', 'Sorcerer 5', 'Fiend Warlock 5', 'Eldritch Knight Fighter 5']) assert.equal(make(k, 5, { 'Magic Missile': 1 }).m.spells, undefined, k); });
t('หลาย Class: Spell ของ Sorcerer ถูกล็อก จำนวนรวมสอง Class', () => { const c = make('Sorcerer 4 Life Cleric 3', 7, { Shield: 1, Sanctuary: 1 }); assert.equal(c.m.spells.rows.find(r => r.name === 'Shield').locked, true); assert.equal(c.m.spells.rows.find(r => r.name === 'Sanctuary').locked, false); assert.equal(c.m.spells.limit, 13); assert(!c.m.spells.pick.some(s => s.level > 2)); });
t('Wizard/Cleric: เอา Spell ของ Cleric ออกแล้วล้างช่อง ของ Wizard ยังอยู่ในตำรา', () => { const c = make('Wizard 3 Life Cleric 3', 6, { Shield: 1, Sanctuary: 1 }); c.p.on.clear(); const s = c.save(); assert.deepEqual(s.spells.map(x => [x.name, x.on]), [['Shield', false]]); });
t('Cantrip: Wizard เปลี่ยนได้ 1 บท ซ้ำแล้วหยุด Cleric ไม่มี', () => { const c = make('Wizard 4', 4, { Light: 1, 'Mage Hand': 1, 'Fire Bolt': 1 }); c.p.cantrips[0] = 'Ray of Frost'; assert.deepEqual(c.plan().warn, []); assert.equal(c.save().spells.find(x => x.lv === 0).name, 'Ray of Frost'); c.p.cantrips[1] = 'Fire Bolt'; assert.match(c.plan().stop[0], /ซ้ำ/); assert.equal(make('Cleric 4', 4, { Light: 1 }).m.cantrips, undefined); });
t('Weapon Mastery: Fighter 1 อย่าง Paladin ทั้งหมด Rogue จำกัดอาวุธ', () => { const W = { R37: 'Weapon Mastery: Longsword (Sap)', R38: 'Weapon Mastery: Dagger (Nick)' }; let c = make('Fighter 5', 5, {}, W); c.p.mastery[0] = 'Greataxe'; let x = c.plan(); assert.deepEqual([x.changes[0].cell, x.changes[0].to, x.warn.length], ['v2.1!R37', 'Weapon Mastery: Greataxe (Cleave)', 0]); c.p.mastery[1] = 'Handaxe'; assert.equal(c.plan().warn.length, 1); c = make('Paladin 5', 5, {}, W); c.p.mastery = ['Greataxe', 'Handaxe']; assert.equal(c.plan().warn.length, 0); c.p.mastery = ['Handaxe', 'Handaxe']; assert.equal(c.plan().stop.length, 1); c = make('Rogue 1', 1, {}, W); assert(!c.m.mastery.pick.some(w => w.name === 'Greataxe')); assert(c.m.mastery.pick.some(w => w.name === 'Rapier')); });
t('Wild Shape: ร่างใหม่ต้องผ่าน CR และการบิน', () => { const c = make('Druid 4', 4, {}, { C60: 'Wild Shape: Rat', C61: 'Wild Shape: Cat' }); assert(!c.m.forms.pick.some(b => b.speed.fly)); c.p.forms[0] = 'Black Bear'; const x = c.plan(); assert.equal(x.changes[0].to, 'Wild Shape: Black Bear'); assert.match(x.changes[0].note, /CR 1\/2/); assert.deepEqual(x.warn, []); c.p.forms[1] = 'Wolf'; assert.equal(c.plan().warn.length, 1); });
t('Circle of the Land: เปลี่ยนดินแดนแล้ว Circle Spell พื้นเทาเปลี่ยนครบ', () => { const sc = getSubclass(db, 'Druid', 'Land'), L = k => landSpells(db, sc, k, 5).map(s => s.name), c = make('Land Druid 5', 5, { ...Object.fromEntries(L('Arid').map(k => [k, 'a'])), Entangle: 1 }, { C60: 'Land: Arid' }); assert.equal(c.m.choices.length, 1); c.p.choice[0] = 'Tropical'; const s = c.save(); assert.deepEqual(s.spells.filter(x => x.always).map(x => x.name).sort(), L('Tropical').sort()); assert(s.spells.find(x => x.name === 'Entangle' && !x.always)); assert.equal(s.lines[0].text, 'Land: Tropical'); });
t("Hunter's Prey เปลี่ยนตอน Short Rest ได้ อ่านได้ทั้งแบบมีและไม่มีหัวข้อ", () => { for (const v of ["Hunter's Prey: Colossus Slayer", 'Colossus Slayer']) { const c = make('Hunter Ranger 5', 5, {}, { C60: v }), i = c.m.choices.findIndex(x => x.id === 'huntersPrey'); c.p.rest = 'short'; c.p.choice[i] = 'Horde Breaker'; const x = c.plan(); assert.equal(x.changes[0].to, v.replace('Colossus Slayer', 'Horde Breaker')); assert.deepEqual(x.warn, []); } });
t('Short Rest: สิ่งที่ต้องรอ Long Rest ขึ้นเตือน', () => { const c = make('Life Cleric 5', 5, { Bane: 1 }); c.p.rest = 'short'; c.p.on.add('command'); assert.match(c.plan().warn[0], /Long Rest เท่านั้น/); });
t('ช่อง Spell เต็มแล้วหยุด ไม่เขียนทับ', () => { const L1 = db.spells.filter(s => s.level === 1), full = spellSlots(1).length, c = make('Life Cleric 5', 5, Object.fromEntries(L1.filter(s => s._classes.has('Wizard') && s.name !== 'Bane').slice(0, full).map(s => [s.name, 1]))); c.p.on.add('bane'); assert.match(c.plan().stop[0], /เต็ม/); });
t('ไม่เปลี่ยนอะไร = ไม่มีช่องที่ต้องเขียน ทุก Class ที่ Level 1–20', () => { for (const k of db.campaign.classes) for (let l = 1; l <= 20; l++) { const c = make(`${k.name} ${l}`, l, { Light: 1, 'Cure Wounds': 1, Shield: 0 }), x = c.plan(); assert.deepEqual([x.changes.length, x.stop.length], [0, 0], k.name + l); } });
t('ทุกตัวเลือกในหน้าต่างเลือกมีคำอธิบาย ไม่มีแท็กดิบหลุดออกมา', () => {
  const none = [], raw = [], see = (k, h) => { if (/ไม่มีคำอธิบาย/.test(h)) none.push(k); if (/\{[@#{]|undefined|\[object|NaN/.test(h)) raw.push(k + ': ' + h.match(/.{0,30}(\{[@#{]|undefined|\[object|NaN).{0,40}/)[0]); };
  for (const [cls, line] of [['Land Druid 20', 'Land: Arid'], ['Wild Heart Barbarian 20', 'Owl'], ['Hunter Ranger 20', 'Horde Breaker'], ['Hunter Ranger 20', 'Escape the Horde'], ['Beast Master Ranger 20', 'Primal Companion: Beast of the Sky'], ['Scion of the Three Rogue 20', 'Dead Three: Bane'], ['Vestige Warlock 20', 'Vestige Companion: Fiend'], ['Primal Spirit Barbarian 20', 'Primal Spirit: Primal Striker'], ['Wrathful Dead Barbarian 20', 'Catharsis: Hate']]) { const c = make(cls, 20, {}, { C60: line }); assert.equal(c.m.choices.length, 1, cls); for (const v of c.m.choices[0].options) see(cls + v, choiceHtml(db, c.m.choices[0], v, c.sheet)); }
  for (const o of db.campaign.otherOptions.filter(x => ['Adventurer Talent', 'Blood Strike', 'Compound Option', 'Misfortune'].includes(x.type))) see(o.name, optionHtml(db, o.name));
  for (const b of db.beasts) see(b.name, beastHtml(b)); for (const s of db.spells) see(s.name, spellHtml(db, s)); for (const w of masteryWeapons(db)) see(w.name, weaponHtml(db, w)); assert.deepEqual([none, raw.slice(0, 5)], [[], []]);
});
t('Primal Companion: คิด AC, HP, Attack จาก Sheet และ Note เก็บสูตร', () => {
  const c = make('Beast Master Ranger 5', 5, {}, { C60: 'Primal Companion: Beast of the Land', C91: 'Ranger', AI91: 7 }), h = choiceHtml(db, c.m.choices[0], 'Beast of the Land', c.sheet); assert.match(h, /<b>AC<\/b> 17 /); assert.match(h, /<b>HP<\/b> 30 /); assert.match(h, /\+7 \(Spell attack\)/);
  c.p.choice[0] = 'Beast of the Sea'; const x = c.plan(); assert.equal(x.changes[0].to, 'Primal Companion: Beast of the Sea'); assert.match(x.changes[0].note, /13 plus your Wisdom modifier/); assert.doesNotMatch(x.changes[0].note, /\{@/); assert.match(statText(companionOf(db, 'vestigeType', 'Undead')), /Cursed Invocation/); assert.doesNotMatch(statText(companionOf(db, 'vestigeType', 'Undead')), /Healing Touch/);
});
const fresh = await build(db);
t('js/prices.js ตรงกับข้อมูลหนังสือและ R04 ตอนนี้ (ไม่ตรงให้รัน scripts/prices.mjs)', () => assert.equal(fresh, fs.readFileSync(new URL('../js/prices.js', import.meta.url), 'utf8')));
t('ของทุกชิ้นในร้านมีคำอธิบายหรือข้อมูลจากหนังสือ ไม่มีแท็กดิบ', () => {
  const thin = [], raw = [], spells = new Set(db.spells.map(x => norm(x.name)));
  for (const e of goods()) { const h = goodsHtml(db, e), x = goodsItem(db, e); assert(x.rank >= 0 && x.sub, e.name); if (/\{[@#{]|undefined|\[object|NaN/.test(h + x.sub + JSON.stringify(x.f))) raw.push(e.name); if (h.replace(/<[^>]+>/g, '').length < e.name.length + 70) thin.push(e.name); const m = /^Spell Scroll \((.+)\)$/.exec(e.name); if (m) assert(spells.has(norm(m[1])), e.name); const n = itemNote(db, e.name) || ''; if (/\{[@#{]|\[object|undefined/.test(n)) raw.push('note ' + e.name); }
  assert.deepEqual(raw, []); console.log('  มีแต่ราคาและน้ำหนัก:', thin.join(', '));
});
t('Item มาจากหนังสือที่แคมเปญใช้เท่านั้น: ของในร้านและราคารับซื้อจากเล่ม 2024 และค้นชื่อได้ฉบับ 2024 เสมอ', () => {
  const core = ['XPHB', 'XDMG'], first = k => db.itemsByName.get(k)?.[0];
  for (const e of goods()) if (!['Spell Scroll', 'Spellcasting Service'].includes(e.cat)) assert(core.includes(first(norm(e.name))?.source), e.name);
  for (const k of [...Object.keys(HALF), ...Object.keys(FULL), ...GEM.split('|')]) assert(core.includes(first(k)?.source), k);
  for (const l of db.itemsByName.values()) if (l.some(i => core.includes(i.source))) assert(core.includes(findItem(db, l[0].name).source), l[0].name);
  assert.deepEqual([findItem(db, 'Bag of Holding').weight, findItem(db, 'revolver|valdagunslinger').source, findItem(db, 'bullet|valdagunslinger').name], [5, 'XDMG', 'Firearm Bullet']);
});
// บั๊กที่พบตอนทดสอบกับ Google Sheets จริง
import { stateOf, addLevel, levelPlan, markAlways } from '../js/levelup.js';
import { makeSim } from './sim.mjs';
import { asksOf } from '../js/levelasks.js';
import * as R from '../js/rules/rules.js';
import { featureNotes } from '../js/rules/sheet.js';
import { build21Payload } from '../js/rules/sheet21.js';
const over = t => t.split('~').filter(x => /score changes/.test(x)).join('~');
const hero = (cls, lv, base, edit) => { const st = R.newCharacter(); Object.assign(st, { name: 'T', base: { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14, ...base } }); st.species.sheet = db.campaign.species[0].sheet; st.background.sheet = 'Sage'; for (let i = 0; i < lv; i++) st.levels.push({ cls }); edit?.(st); return st; };
t('Level 20: Barbarian ได้ STR CON +4 Monk ได้ DEX WIS +4 ไม่เกิน 25 และค่าเกิน 20 ลงช่องที่สูตรของ Sheet อ่าน', () => {
  const S = makeSim(db, 1), up = (cls, base) => { const T = S.fresh(hero(cls, 19, base)), s = S.read(T), a = stateOf(db, s), st = addLevel(a.st, cls), p = levelPlan(db, s, a.st, a.d, st); S.write(T, p.changes); S.calc(T, p.d); const s2 = S.read(T), b = stateOf(db, s2); return { d: p.d, s2, b: b.d, hp: p.sum.hp - s.hp, ab: p.diff.filter(x => x.kind === 'Ability').map(x => x.add) }; };
  let r = up('Barbarian', { str: 20, con: 16 }); assert.deepEqual([r.d.ab.str.total, r.d.ab.con.total, r.s2.abilities[0].base, over(r.s2.resist), r.b.ab.str.total, r.b.ab.con.total], [24, 20, 20, '', 24, 20]); assert.deepEqual(r.ab, ['STR 20 → 24', 'CON 16 → 20']); assert.equal(r.hp, 7 + 5 + 19 * 2);
  r = up('Monk', { dex: 20, wis: 15 }); assert.deepEqual([r.d.ab.dex.total, r.d.ab.wis.total, over(r.s2.resist), r.b.ab.dex.total, r.b.ab.wis.total], [24, 19, 'dexterity score changes to 24', 24, 19]);
});
t('Epic Boon เกิน 20 แล้วอัปต่อ: ข้อความเดิมในช่องซ่อนถูกแทน ไม่ซ้อนกัน และ Resistance เดิมอยู่ครบ', () => {
  const S = makeSim(db, 1), T = S.fresh(hero('Monk', 19, { dex: 20 })); setCell(T.tabs, 'Additional!AR80', 'resistance to fire damage~dexterity score changes to 21'); setCell(T.tabs, 'v2.1!C21', 21);
  const s = S.read(T), a = stateOf(db, s); assert.equal(a.d.ab.dex.total, 21); const p = levelPlan(db, s, a.st, a.d, addLevel(a.st, 'Monk')); assert.equal(p.changes.find(c => c.cell === 'Additional!AR80').to, 'resistance to fire damage~dexterity score changes to 25'); assert(!p.diff.some(x => x.kind === 'Resistance'));
});
t('Prone Defense ไม่ลงช่องที่สูตรหาคำว่า defense และ Feature ที่ซ้อนใน Feature มี Note', () => {
  const st = hero('Ranger', 2, {}, x => { x.levels[1].fightingStyle = { ...R.featPickerItems(db, ['fightingStyles']).find(f => /Prone Defense/.test(f.label)).feat }; }), d = R.derive(db, st), v = build21Payload(db, st, d, null).cells['v2.1']; assert.equal(v.AR62, ''); assert(Object.values(v).includes('Prone Defense') || Object.values(v).some(x => /Prone Defense$/.test(x)));
  const T = makeSim(db, 1).fresh(st), back = stateOf(db, makeSim(db, 1).read(T)); assert(back.d.feats.some(f => f.name === 'Prone Defense'));
  const z = hero('Sorcerer', 3, {}, x => { x.levels[2].subclass = 'Spellfire'; }), n = featureNotes(db, z, R.derive(db, z)); assert(n.bolsteringflames && n.radiantfire);
});
t('HP ปัจจุบันเพิ่มเท่ากับ HP สูงสุดที่เพิ่ม ช่องว่างไม่ถูกเติม', () => {
  const S = makeSim(db, 1), go = v => { const T = S.fresh(hero('Fighter', 1)); if (v !== '') setCell(T.tabs, 'v2.1!R17', v); const s = S.read(T), a = stateOf(db, s); return levelPlan(db, s, a.st, a.d, addLevel(a.st, 'Fighter')).changes.find(c => c.cell === 'v2.1!R17')?.to; }; assert.equal(go(5), 13); assert.equal(go(''), undefined);
});
t('Sheet ที่กรอกเอง: Spell เตรียมไว้ตลอดที่ไม่ได้ลงสีไม่ถูกนับ อ่าน "Feat: ชื่อ" ได้ อัปเวลไม่ขยับบรรทัดเดิม และไม่ติ๊ก Skill ที่ผู้เล่นไม่ได้ติ๊ก', () => {
  const T = { 'v2.1': [], Additional: [], Inventory: grid({ D12: 700 }) }, V = { AR59: '▽ web: x', C6: 'Hand', T5: 'Reanimator Artificer 5', T7: 'Hexblood', AJ11: 'Noble', AL6: 5, U16: 38, R17: 38, H14: 3, C16: 10, C21: 10, C26: 14, C31: 18, C36: 10, C41: 10, C91: 'Artificer', C59: 'Class', C60: 'Spellcasting', C61: "Tinker's Magic", C81: 'Epic Boon', P59: 'Origin', P60: 'Feat: Skilled', P66: 'Feat: Fey-Touched', P76: 'Reanimator', P77: 'Reanimator Spells', P79: 'Reanimated Companion', P80: 'Strange Modifications', AC59: 'Race', AC60: 'Darkvision',
    D100: 'False Life', C100: 1, D101: 'Witch Bolt', C101: 1, D102: 'Silvery Barbs', C102: 1, D103: 'Cure Wounds', C103: 1, N106: 'Blindness/Deafness', M106: 1, N107: 'Enhance Ability', M107: 1, N108: 'Misty Step', M108: 1 };
  for (const [k, v] of Object.entries(V)) setCell(T, 'v2.1!' + k, v); R.SKILLS.forEach((k, i) => setCell(T, 'v2.1!J' + (25 + i), k.name));
  const raw = { ...parseSheet(T, new Set()), notes: {} }, b = stateOf(db, raw), s = markAlways(raw, b.always), m = restModel(db, s); assert.deepEqual([[...startPick(m).on], m.spells.limit, m.spells.always.length], [['curewounds'], 6, 6]); assert.deepEqual(b.st.prepared, { Artificer: ['Cure Wounds'] });
  const q = levelPlan(db, raw, b.st, b.d, addLevel(b.st, 'Artificer')), feat = q.changes.filter(c => /^v2.1!(C|P|AC)(59|[678]\d)$/.test(c.cell)); assert.deepEqual(q.stop, []); assert.deepEqual(feat.map(c => [c.cell, c.from]), [['v2.1!P81', '']]); assert(!q.diff.some(x => x.kind === 'Skill')); assert.equal(q.changes.filter(c => c.fill === 'grey').length, 12);
});
t('รายชื่อ Spell ตามตัวเลือก: Vestige ได้ Spell ตาม Domain, Harvest เปลี่ยน aspect ตอน Rest ได้, Cantrip แบบ "อย่างใดอย่างหนึ่ง" ให้เลือก 1 บท', () => {
  const names = st => R.derive(db, st).grants.flatMap(g => g.fixed || []).map(norm), at3 = (cls, sub, lv, fc) => hero(cls, lv, {}, x => { x.levels[2].subclass = sub; if (fc) x.levels[2].fc = fc; });
  assert(names(at3('Warlock', 'Vestige', 5, { vestigeSpells: ['War Domain'] })).includes('spiritguardians')); assert(!names(at3('Warlock', 'Vestige', 5)).includes('spiritguardians'));
  for (const [cls, sub, n] of [['Barbarian', 'Giant', 2], ['Fighter', 'Arcane Archer', 2]]) { const g = R.derive(db, at3(cls, sub, 3)).grants.filter(x => x.owner === cls); assert.deepEqual([g.length, g[0].options.length, g[0].count], [1, n, 1]); }
  const e = hero('Fighter', 1); e.species.sheet = db.campaign.species.find(x => /Astral Elf/.test(x.sheet)).sheet; assert.deepEqual(R.derive(db, e).grants.filter(g => g.id.startsWith('species')).map(g => g.options?.length), [3]);
  const S = makeSim(db, 1), T = S.fresh(at3('Cleric', 'Harvest', 5, { harvestAspect: ['Sowing'] })), s = S.read(T), m = restModel(db, s), p = startPick(m), k = m.choices.findIndex(c => c.id === 'harvestAspect'); assert.equal(p.choice[k], 'Sowing'); p.choice[k] = 'Reaping'; p.rest = 'short'; const x = restPlan(db, s, m, p); assert.deepEqual([x.stop, x.warn], [[], []]); S.write(T, x.changes); const s2 = S.read(T), has = n => s2.spells.find(q => q.name === n);
  assert(has('Hold Person').always && has('Culling Sickle').always && has('Chill Touch') && !has('Goodberry') && !has('Druidcraft')); assert(s2.lines.some(l => l.text === 'Harvest Aspect: Reaping'));
});
t('Sheet ที่ไม่ได้จดตัวเลือกไว้: เดาจาก Spell ที่มี ไม่พอเดาก็ถาม แล้วเพิ่ม Spell ให้ครบ', () => {
  const S = makeSim(db, 1), st = hero('Warlock', 5, {}, x => { x.levels[2].subclass = 'Vestige'; x.levels[2].fc = { vestigeSpells: ['War Domain'] }; }), T = S.fresh(st), at = S.read(T).lines.find(l => /^Vestige Spells: /.test(l.text)); setCell(T.tabs, 'v2.1!' + at.cell, '');
  assert.deepEqual(stateOf(db, S.read(T)).st.levels[2].fc.vestigeSpells, ['War Domain']);
  const T2 = S.fresh(hero('Warlock', 5, {}, x => { x.levels[2].subclass = 'Vestige'; })), s = S.read(T2), b = stateOf(db, s), up = addLevel(b.st, 'Warlock'), q = asksOf(db, s, b.st, b.d, up).asks.find(a => a.key === 'old.vestigeSpells'); assert(q.soft && q.items.length === 4 && q.items.every(i => i.sub)); q.set(['Light Domain']); const p = levelPlan(db, s, b.st, b.d, up); assert.deepEqual(p.stop, []); assert.equal(p.diff.filter(d => d.kind === 'Spell จาก Feature').length, 6);
});
t('Pact Magic: Level 11 ได้ 3 slot Level 17 ได้ 4 slot', () => assert.deepEqual([2, 10, 11, 17].map(n => R.derive(db, hero('Warlock', n)).pact), [{ count: 2, level: 1 }, { count: 2, level: 5 }, { count: 3, level: 5 }, { count: 4, level: 5 }]));
t('Spell ที่มีแต่ในข้อความของ Feature: Skald, Occultist, Adventurer Talent', () => {
  const got = st => R.derive(db, st).grants.flatMap(g => g.fixed || []); assert(got(hero('Bard', 3, {}, x => { x.levels[2].subclass = 'Skald'; })).includes('Vicious Mockery')); const o = R.derive(db, hero('Wizard', 14, {}, x => { x.levels[2].subclass = 'Occultist'; })).grants.find(g => g.fixed?.includes('Scrying')); assert(o && !o.toBook);
});
t('ช่องบวก Ability ข้างค่าหลัก (คอลัมน์ D) ถูกนับ และตอนได้ ASI เขียนเฉพาะช่องหลัก', () => {
  const S = makeSim(db, 1), T = S.fresh(hero('Artificer', 7, { int: 15 })); setCell(T.tabs, 'v2.1!D31', 3); const s = S.read(T), a = stateOf(db, s); assert.equal(a.d.ab.int.total, 18);
  const st = addLevel(a.st, 'Artificer'); asksOf(db, s, a.st, a.d, st); st.levels[7].asi = { mode: 'asi', ab: { int: 2 } }; const p = levelPlan(db, s, a.st, a.d, st); assert.deepEqual(p.changes.filter(c => /C31|D31/.test(c.cell)).map(c => [c.cell, c.from, c.to]), [['v2.1!C31', 15, 17]]); assert(p.diff.some(d => d.add === 'INT 18 → 20'));
});
t('ข้อความจากหนังสือ: ป้ายทุกชนิดแสดงเป็นคำที่อ่านได้ ไม่ใช่รหัสหนังสือหรือเลขหน้า', () => {
  for (const [x, y] of [['{@classFeature Rage|Barbarian|XPHB|1}', 'Rage'], ['{@classFeature Rage|Barbarian|XPHB|1|XPHB|rage}', 'rage'], ['{@quickref Cover||3||half cover}', 'half cover'], ['{@quickref difficult terrain||3}', 'difficult terrain'], ['{@book chapter 5|PHB|4}', 'chapter 5'], ['{@chance 10}', '10 percent'], ['{@subclass Alchemist|Artificer|EFA|EFA}', 'Alchemist'], ['{@language Primordial||Aquan}', 'Aquan'], ['{@hit 8}', '+8']]) { assert.equal(tagsToText(x), y); assert.equal(renderTags(x).replace(/<[^>]*>/g, ''), y); }
  for (const f of [...db.classFeature.values(), ...db.subclassFeature.values(), ...db.feats, ...db.spells]) { const m = /\{@[^}]{0,40}|\bX(PHB|DMG|MM|GE)\b|undefined/.exec(entriesToText(f.entries)); assert(!m, `${f.name}: ${m?.[0]}`); }
});
t('Spell และ Saving Throw ที่หนังสือให้ไว้ในตารางหรือในข้อความมาถึง Sheet', () => {
  const at = (cls, sub, n) => { const st = newCharacter(); st.species.sheet = 'Human'; st.levels = Array.from({ length: n }, (_, i) => ({ cls, ...(i === 2 ? { subclass: sub } : {}) })); return derive(db, st); }, gives = (d, n) => d.grants.some(g => (g.fixed || []).includes(n));
  for (const [c, q, l, n] of [['Paladin', 'Valhalla', 3, 'Heroism'], ['Cleric', 'Nornbound', 5, 'Counterspell'], ['Druid', 'Fenris', 3, "Hunter's Mark"], ['Druid', 'Symbiosis', 3, 'Shillelagh'], ['Sorcerer', 'Spirit Caller', 3, 'Bless'], ['Warlock', 'Trickster', 5, 'Slow'], ['Bard', 'Choreography', 6, 'Charm Person']]) { assert(gives(at(c, q, l), n), q); assert(!gives(at(c, q, l - 1 || 1), n) || l === 3, q); }
  for (const [c, q, l, a] of [['Fighter', 'Samurai', 7, 'wis'], ['Ranger', 'Gloom Stalker', 7, 'wis'], ['Ranger', 'Vermin Lord', 7, 'con'], ['Cleric', 'Knowledge', 6, 'int']]) { assert(at(c, q, l).saves.has(a), q); assert(!at(c, q, l - 1).saves.has(a), q); }
  const chr = at('Wizard', 'Chronurgy', 5), dun = chr.grants.filter(g => g.kind === 'expanded').flatMap(g => expandedSpells(db, g)); assert(dun.length && dun.every(s => s.source === 'EGW'), 'Dunamancy'); assert.equal(at('Artificer', 'Maverick', 5).spellcasting[0].preparedMax - at('Artificer', 'Alchemist', 5).spellcasting[0].preparedMax, 3);
});
t('Daemonologist (R08): Spell สองฝ่ายลง Spellbook, Cantrip ของฝ่ายที่เลือกเตรียมไว้ตลอดนอก Spellbook, เปลี่ยนฝ่ายตอน Long Rest และเตือนเมื่อเตรียม Spell ฝ่ายตรงข้าม', () => {
  const S = makeSim(db, 1), mk = (lv, side) => hero('Wizard', lv, {}, x => { x.levels[2].subclass = 'Daemonologist'; if (side) x.levels[2].fc = { daemonSide: [side] }; x.levels[0].spells = { cantrips: ['Fire Bolt', 'Light', 'Mage Hand'], book: ['Magic Missile', 'Shield'] }; x.prepared = { Wizard: ['Magic Missile', 'Bane'] }; });
  const d = R.derive(db, mk(5, 'Arch Daemon')), by = t => d.grants.filter(g => g.id.startsWith('daemon:') && !!g.toBook === t).flatMap(g => g.picked); assert.deepEqual([by(true).sort(), by(false)], [['Aid', 'Bane', 'Bless', 'Fear', 'Revivify'], ['Toll the Dead']]); assert.equal(R.derive(db, mk(5)).grants.filter(g => g.id.startsWith('daemon:cantrip')).length, 0);
  // Level 2 → 3 เลือก Subclass แล้วเลือกฝ่าย: Cantrip ลงช่องพื้นเทา Spell ลง Spellbook แบบไม่เตรียม
  const T0 = S.fresh(hero('Wizard', 2)), s0 = S.read(T0), a0 = stateOf(db, s0), up = addLevel(a0.st, 'Wizard'); up.levels[2].subclass = 'Daemonologist'; const q = asksOf(db, s0, a0.st, a0.d, up).asks.find(x => x.key === 'fc.daemonSide'); assert.deepEqual(q.items.map(x => x.id), ['Arch Daemon', 'Arch Seraph']); q.set(['Arch Seraph']);
  const lv = levelPlan(db, s0, a0.st, a0.d, up); assert.deepEqual(lv.stop, []); S.write(T0, lv.changes); const n0 = S.read(T0), f = n => n0.spells.find(x => x.name === n); assert.deepEqual([f('Word of Radiance').always, f('Bane').always, f('Bane').on, f('Bless').on, !!f('Toll the Dead')], [true, false, false, false, false]);
  // Rest: เปลี่ยนฝ่าย
  const T = S.fresh(mk(6, 'Arch Daemon')), s = S.read(T), m = restModel(db, s), p = startPick(m), k = m.choices.findIndex(c => c.id === 'daemonSide'); assert.equal(p.choice[k], 'Arch Daemon'); assert(!restPlan(db, s, m, p).warn.length); p.choice[k] = 'Arch Seraph'; let x = restPlan(db, s, m, p); assert.deepEqual(x.stop, []); assert(x.warn.some(w => /Bane เป็น Spell ฝ่าย Arch Daemon/.test(w)));
  p.on.delete('bane'); p.on.add('bless'); x = restPlan(db, s, m, p); assert(!x.warn.some(w => /ฝ่าย Arch Daemon เตรียม/.test(w))); S.write(T, x.changes); const s2 = S.read(T), g = n => s2.spells.find(z => z.name === n); assert.deepEqual([g('Word of Radiance').always, !!g('Toll the Dead'), g('Bane').on, g('Bless').on, !!g('Fire Bolt')], [true, false, false, true, true]); assert.equal(stateOf(db, s2).st.levels[2].fc.daemonSide[0], 'Arch Seraph');
  p.rest = 'short'; assert(restPlan(db, s, m, p).warn.some(w => /Long Rest/.test(w)));
});
console.log(`ผ่านครบ ${n} ข้อ`);
