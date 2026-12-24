// Rebuild กับข้อมูลหนังสือจริง: ตัวละครสุ่ม A บน Sheet จำลอง เปลี่ยนเป็น B แล้วอ่านกลับต้องได้ B พร้อมของที่เก็บไว้ / node tests/rebuild.mjs [รอบ] [เลขสุ่ม]
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { stateOf, addLevel } from '../js/levelup.js';
import { prefill, choices, startKeep, rebuildPlan } from '../js/rebuild.js';
import { featureGroups } from '../js/rules/sheetv4.js';
import { spellLayout } from '../js/rules/sheet.js';
import { setCell } from '../js/sample.js';
import { makeSim, assert } from './sim.mjs';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url))));
const [N = 40, SEED = 5] = process.argv.slice(2), S = makeSim(db, SEED), { rnd, pick, same } = S, fails = [], seen = {}; let ran = 0;
function hero(level) {
  const c1 = pick(db.campaign.classes).name, c2 = rnd(3) ? c1 : pick(db.campaign.classes).name; let st = S.blank('H'), T = null;
  for (let i = 0; i < level; i++) { const s = T ? S.read(T) : S.stub, d = R.derive(db, st), n = addLevel(st, i > 2 && rnd(2) ? c2 : c1); S.go(s, st, d, n, {}); st = n; T = S.fresh(st); }
  delete st.lockedLevels; return { st, T };
}
for (let i = 0; i < +N; i++) {
  const lv = 1 + rnd(i % 4 ? 9 : 20); let id = '#' + i;
  try {
    const A = hero(lv), B = hero(lv), T = A.T; id += ` L${lv} ${A.st.levels.map(l => l.cls[0] + l.cls[1]).join('')}→${B.st.levels.map(l => l.cls[0] + l.cls[1]).join('')}`;
    setCell(T.tabs, 'v2.1!AC83', 'Blessing of the Tide'); T.notes.AC83 = 'จาก DM'; for (const [a, v] of Object.entries({ I70: 1, J70: 'Spellbook', R70: 50, U70: 3, I71: 2, J71: 'Rope', R71: 1, U71: 5 })) setCell(T.tabs, 'Inventory!' + a, v); setCell(T.tabs, 'v2.1!R56', 'Ruun');
    const s = S.read(T), p0 = prefill(db, s); assert(p0 && p0.levels.length === lv, 'prefill'); const dp = R.derive(db, p0); for (const c of dp.spellcasting) assert(c.chosen.cantrips.length <= c.cantripsMax && (!c.bookMax || c.chosen.book.length <= c.bookMax), 'prefill เกินจำนวน'); JSON.parse(JSON.stringify(p0));
    const c = choices(db, s, B.st), k = startKeep(c); assert(c.lines.some(l => l.name === 'Blessing of the Tide'), 'ไม่เห็นบรรทัดที่จดเอง'); const odd = c.lines.filter(l => l.name !== 'Blessing of the Tide'); odd.forEach(l => { seen[l.name] = (seen[l.name] || 0) + 1; });
    const wizA = A.st.levels.some(l => l.cls === 'Wizard'), wizB = B.st.levels.some(l => l.cls === 'Wizard'); assert.equal(k.drop.some(x => /Spellbook/.test(x)), wizA && !wizB, 'Spellbook');
    k.langs = c.langs.filter(l => l.name === 'Ruun').map(l => l.id); k.lines = ['Blessing of the Tide']; k.spells = [];
    const p = rebuildPlan(db, s, JSON.parse(JSON.stringify(B.st)), k); assert(!p.stop.length, p.stop[0]); assert(p.changes.length <= 600, 'ช่องเกิน ' + p.changes.length); S.write(T, p.changes); S.calc(T, p.d); const s2 = S.read(T), full = p.warn.some(w => /ไม่พอ/.test(w)); ran++;
    if (!full) { same([...featureGroups(db, p.st, p.d).flatMap(g => g.items), 'Blessing of the Tide'], s2.lines.map(l => l.text), 'Feature'); assert.equal(s2.notes[s2.lines.find(l => l.text === 'Blessing of the Tide').cell], 'จาก DM', 'Note');
      const lay = spellLayout(db, p.d).placed; same(lay.map(x => x.name), s2.spells.map(x => x.name), 'Spell'); same(lay.filter(x => x.level && x.bubble).map(x => x.name), s2.spells.filter(x => x.lv && x.on).map(x => x.name), 'เตรียม'); same(lay.filter(x => x.style).map(x => x.name), s2.spells.filter(x => x.always).map(x => x.name), 'พื้นเทา'); }
    const E = stateOf(db, s2); for (const a of R.ABIL) assert.equal(E.d.ab[a].total, p.d.ab[a].total, 'Ability ' + a); same(Object.keys(p.d.skills), s2.skills.filter(x => ['1', 'e'].includes(x.prof)).map(x => x.name), 'Skill'); assert.equal(s2.species, B.st.species.sheet); assert.equal(s2.background, B.st.background.sheet);
    assert(s2.langs.includes('Ruun') || full, 'ภาษา'); assert(s2.items.some(x => x.name === 'Rope' && x.qty === 2)); assert.equal(s2.items.some(x => x.name === 'Spellbook'), !(wizA && !wizB)); if (!full) assert.equal(E.d.hp.total, p.d.hp.total, 'HP');
    const again = rebuildPlan(db, s2, JSON.parse(JSON.stringify(B.st)), { ...k, drop: [] }); assert(!again.changes.length, 'รันซ้ำแล้วยังมีช่องเปลี่ยน ' + again.changes.slice(0, 3).map(x => `${x.cell}:${x.from}→${x.to}|${x.note ? 'note' : ''}${x.fill || ''}${x.head ?? ''}`).join(' '));
  } catch (e) { fails.push(id + ' ' + e.message.slice(0, 300)); if (process.env.TRACE) console.log(e.stack); }
}
console.log(`Rebuild ${ran} ครั้ง`, fails.length ? '' : 'ผ่าน'); fails.forEach(f => console.log('✕', f)); console.log('บรรทัดที่เข้าใจว่าจดเองทั้งที่มาจากกฎ', seen); if (fails.length) process.exit(1);
