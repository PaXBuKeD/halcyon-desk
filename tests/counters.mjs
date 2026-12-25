// CC ของ Avrae: ทุก Subclass ได้จำนวนที่คิดได้จริง และรายการหลักตรงกับหนังสือ: node tests/counters.mjs [Level,...] [เลขสุ่ม]
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { loadCompanions } from '../js/statblock.js';
import { stateOf } from '../js/levelup.js';
import { countersOf, commandsOf, valueOf, limitOf, itemCounter, LIMIT } from '../js/counters.js';
import { makeSim, assert } from './sim.mjs';
import { buildFor } from './simchar.mjs';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url)))); await loadCompanions(db);
const sim = makeSim(db, +process.argv[3] || 7), get = (cls, sub, lv) => { const s = sim.read(buildFor(db, sim, cls, sub, lv)), { st, d } = stateOf(db, s), L = countersOf(db, s, st, d); return { s, d, L, of: n => { const c = L.find(x => x.name === n); return c && [valueOf(c.max, d), c.reset + (c.plus1 ? '+1' : '')]; } }; };
const eq = (c, n, ...v) => assert.deepEqual(c.of(n), v, `${c.s.cls}: ${n}`);
let c = get('Wizard', 'Diviner', 5); eq(c, 'Arcane Recovery', 1, 'long'); eq(c, 'Hit Dice (d6)', 5, 'long'); eq(c, 'Portent', 2, 'long');
c = get('Barbarian', 'Zealot', 17); eq(c, 'Rage', 6, 'long+1'); eq(c, 'Warrior of the Gods (d12)', 7, 'long'); eq(c, 'Rage of the Gods', 1, 'long'); eq(c, 'Persistent Rage', 1, 'long');
c = get('Bard', 'Glamour', 4); assert.equal(c.of('Bardic Inspiration')[1], 'long'); c = get('Bard', 'Glamour', 5); assert.equal(c.of('Bardic Inspiration')[1], 'short');
c = get('Cleric', 'Light', 5); assert.equal(c.of('Warding Flare')[1], 'long'); c = get('Cleric', 'Light', 6); assert.equal(c.of('Warding Flare')[1], 'short'); eq(c, 'Channel Divinity', 3, 'long+1');
c = get('Fighter', 'Battle Master', 15); eq(c, 'Superiority Dice (d10)', 6, 'short'); eq(c, 'Indomitable', 2, 'long'); eq(c, 'Action Surge', 1, 'short'); eq(c, 'Second Wind', 4, 'long+1');
c = get('Rogue', 'Soulknife', 17); eq(c, 'Psionic Energy Dice (d12)', 12, 'long+1'); eq(c, 'Rend Mind', 1, 'long');
c = get('Rogue', 'Misfortune Bringer', 17); eq(c, 'Steal Luck', 3, 'long'); assert(!c.of('Improved Steal Luck')); c = get('Paladin', 'Glory', 9); eq(c, 'Lay on Hands', 45, 'long');
c = get('Warlock', 'Celestial', 13); eq(c, 'Healing Light (d6)', 14, 'long'); eq(c, 'Mystic Arcanum (Level 7)', 1, 'long'); assert(!c.of('Mystic Arcanum (Level 8)'));
c = get('Artificer', 'Battle Smith', 14); assert.equal(c.of('Flash of Genius')[1], 'long+1'); c = get('Druid', 'Moon', 6); eq(c, 'Wild Shape', 3, 'long+1');
assert.equal(limitOf('Once per turn, you can deal an extra 1d6 damage.'), null); assert.equal(limitOf("The ward lasts until you finish a Long Rest."), null);
const wand = itemCounter(db, 'Wand of Fireballs'); assert.deepEqual([wand.max, wand.reset, wand.by], [7, 'long', '1d6+1']); assert.equal(itemCounter(db, 'Longsword'), null); assert.equal(itemCounter(db, 'Potion of Healing'), null); assert.deepEqual([itemCounter(db, 'Pearl of Power').max], [1]);
let n = 0, top = 0; for (const lv of (process.argv[2] || '5,20').split(',').map(Number)) for (const k of db.campaign.classes) for (const q of R.campSubclasses(db, k.name)) { const x = get(k.name, q.sheet, lv), m = commandsOf(x.L, x.s); n++; for (const e of x.L) { const v = valueOf(e.max, x.d); assert(Number.isInteger(v) && v > 0 && v <= 200, `${x.s.cls} ${e.name} = ${v}`); } assert.equal(new Set(x.L.map(e => norm(e.name))).size, x.L.length); for (const p of m) { top = Math.max(top, p.length); assert(p.length < LIMIT + 60); } }
console.log(`ผ่าน ${n} ตัวละคร ข้อความยาวสุด ${top} ตัวอักษร`);
