// เปลี่ยน Class ของ Level หนึ่งใน Character Builder: ตัวเลือกย้ายตาม Class Level และไม่มีอะไรค้าง / node tests/relevel.mjs [จำนวน]
import fs from 'node:fs'; import assert from 'node:assert/strict';
const { loadAll } = await import('../js/rules/data.js'), R = await import('../js/rules/rules.js'), { addLevel } = await import('../js/levelup.js'), { makeSim } = await import('../tests/sim.mjs');
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url)))); let ran = 0, moved = 0, dropped = 0; const bad = new Map();
for (let seed = 1; seed <= +process.argv[2]; seed++) { const S = makeSim(db, seed), { rnd, pick } = S; const names = db.campaign.classes.map(c => c.name), main = pick(names), other = rnd(3) ? main : pick(names);
 try { let st = S.blank(); const n = 2 + rnd(9); for (let i = 0; i < n; i++) { const d = R.derive(db, st), nx = addLevel(st, i > 1 && rnd(2) ? other : main); S.go({ ...S.stub, level: i }, st, d, nx, {}); st = nx; } delete st.lockedLevels; delete st.swap;
  const same0 = structuredClone(st); R.pruneLevels(db, st); const base = JSON.stringify(st.levels); void same0;
  const i = rnd(n), was = st.levels[i].cls, to = pick(names), before = structuredClone(st); R.changeLevelClass(db, st, i, to); ran++;
  const once = JSON.stringify(st); R.pruneLevels(db, st); assert.equal(JSON.stringify(st), once, 'ตัดซ้ำแล้วยังเปลี่ยน');
  const d = R.derive(db, st); for (const row of d.levelRows) { const ch = R.levelChoices(db, st, d, row); assert(!row.lv.asi || ch.some(c => c.type === 'asi'), 'ASI ค้าง'); assert(!row.lv.subclass || ch.some(c => c.type === 'subclass'), 'Subclass ค้าง'); assert(!(row.lv.skills || []).length || ch.some(c => c.type === 'skills'), 'Skill ค้าง'); }
  for (const id of Object.keys(st.grants || {})) { const m = /^feat:(L|FS)(\d+)\|/.exec(id); if (m) assert(m[1] === 'L' ? st.levels[m[2] - 1].asi?.feat : st.levels[m[2] - 1].fightingStyle, 'grants ค้าง ' + id); }
  if (to === was) assert.equal(JSON.stringify(st.levels), JSON.stringify(before.levels), 'เลือก Class เดิมต้องไม่เปลี่ยน'); moved++; void base; void dropped;
 } catch (e) { bad.set(e.message.split('\n')[0].slice(0, 120), [...(bad.get(e.message.split('\n')[0].slice(0, 120)) || []), seed]); } }
console.log('ลอง', ran, 'ผ่าน', moved); for (const [k, v] of bad) console.log('✕', k, v.length, v.slice(0, 5));
