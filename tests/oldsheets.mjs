// อัปเดต Sheet เก่ากับข้อมูลหนังสือจริง: ตัวละครสุ่มในรูปของรุ่น 3 แท็บ → upgradePlan → เขียนลงแท็บเปล่า → อ่านกลับต้องได้ตัวเดิม / node tests/oldsheets.mjs [รอบ] [เลขสุ่ม]
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { stateOf, addLevel } from '../js/levelup.js';
import { readOld, upgradePlan } from '../js/upgrade.js';
import { checkChanges } from '../worker/google.js';
import { setCell } from '../js/sample.js';
import { makeSim, assert } from './sim.mjs';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url))));
const [N = 40, SEED = 5] = process.argv.slice(2), S = makeSim(db, SEED), { rnd, pick, same } = S, fails = [], warns = {};
function hero(level) {
  const c1 = pick(db.campaign.classes).name, c2 = rnd(3) ? c1 : pick(db.campaign.classes).name; let st = S.blank('H'), T = null;
  for (let i = 0; i < level; i++) { const s = T ? S.read(T) : S.stub, d = R.derive(db, st), n = addLevel(st, i > 2 && rnd(2) ? c2 : c1); S.go(s, st, d, n, {}); st = n; T = S.fresh(st); }
  delete st.lockedLevels; return { st, T };
}
for (let i = 0; i < +N; i++) {
  const lv = 1 + rnd(i % 4 ? 9 : 20); let id = `#${i} L${lv}`;
  try {
    const { st, T } = hero(lv); id += ' ' + st.levels.map(l => l.cls.slice(0, 2) + (l.subclass ? '*' : '')).join('') + ' ' + st.species.sheet;
    for (const [a, v] of Object.entries({ I70: 1, J70: 'Spellbook', R70: 50, U70: 3, I71: 2, J71: 'Rope', R71: 1, U71: 5 })) setCell(T.tabs, 'Inventory!' + a, v); setCell(T.tabs, 'v2.1!AC83', 'Blessing of the Tide'); setCell(T.tabs, 'v2.1!R17', 7);
    const was = S.read(T), old = readOld(db, '3 แท็บ', structuredClone(T.tabs), {}, {}), miss = old.ask.filter(a => !a.pick); assert(!miss.length, 'ถามทั้งที่ชื่อถูกแล้ว ' + miss.map(a => a.id + '=' + a.now));
    const p = upgradePlan(db, old); assert(!p.stop.length, p.stop[0]); for (const c of p.changes) { assert(typeof c.to === 'number' ? Number.isFinite(c.to) : typeof c.to === 'string' && !/undefined|NaN|\[object/.test(c.to), 'ค่าเพี้ยน ' + c.cell + ' ' + c.to); }
    for (let k = 0; k < p.changes.length; k += 400) checkChanges(p.changes.slice(k, k + 400)); for (const w of p.warn) { const k = w.split(':')[0].replace(/\d+/g, 'n'); (warns[k] ||= []).push(id + ' ' + w); }
    const B = { tabs: { 'v2.1': [], Additional: [], Inventory: [] }, grey: new Set(), notes: {} }; S.write(B, p.changes); S.calc(B, p.d); const now = S.read(B);
    same(was.spells.map(x => x.name), now.spells.map(x => x.name), 'Spell'); { const pool = R.derive(db, st).grants.filter(g => g.options && !g.fixed).flatMap(g => g.picked || []).map(norm), of = q => q.spells.filter(x => x.always).map(x => x.name).filter(n => !pool.includes(norm(n)) || arcane.includes(norm(n))), arcane = R.derive(db, st).grants.filter(g => g.id.startsWith('arcanum')).flatMap(g => g.picked || []).map(norm); same(of(was), of(now), 'พื้นเทา'); } same(was.langs, now.langs, 'ภาษา'); same(was.items.map(x => x.name + x.qty), now.items.map(x => x.name + x.qty), 'ของ'); assert.deepEqual(was.money, now.money, 'เงิน');
    assert.equal(now.cls, was.cls, 'Class'); assert.equal(now.species, was.species); assert.equal(now.background, was.background); assert.equal(now.hpNow, 7);
    if (!p.warn.some(w => /ไม่พอ/.test(w))) same(was.lines.map(l => l.text), now.lines.map(l => l.text), 'Feature');
    const a = stateOf(db, was).d, b = stateOf(db, now).d; for (const k of R.ABIL) assert.equal(b.ab[k].total, a.ab[k].total, 'Ability ' + k); same(Object.keys(a.skills), Object.keys(b.skills), 'Skill'); assert.equal(b.hp.total, a.hp.total, 'HP');
  } catch (e) { fails.push(id + ': ' + e.message); if (process.env.TRACE) console.log(e.stack); }
}
console.log(`อัปเดต ${N} ตัว ไม่ผ่าน ${fails.length}`); fails.slice(0, 25).forEach(f => console.log('✕', f.slice(0, 400))); for (const [k, v] of Object.entries(warns)) console.log('เตือน', v.length, v[0].slice(0, 260)); process.exit(fails.length ? 1 : 0);
