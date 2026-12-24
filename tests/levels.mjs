// ทดสอบอัปเวลกับข้อมูลหนังสือจริง: สุ่มตัวละครทุก Subclass ไล่อัปทีละ Level ลง Sheet จำลอง แล้วอ่านกลับมาเทียบทุกครั้ง
// ใช้: node tests/levels.mjs [จำนวนรอบ] [เลขสุ่ม] [ชื่อ Class] (ต้องต่ออินเทอร์เน็ต)
import fs from 'node:fs';
import { loadAll } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { loadCompanions } from '../js/statblock.js';
import { stateOf, addLevel, levelPlan } from '../js/levelup.js';
import { makeSim, assert } from './sim.mjs';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url)))); await loadCompanions(db);
const [ROUNDS = 1, SEED = 7, ONLY = ''] = process.argv.slice(2), { rnd, pick, blank, go, stub, fresh, read, write, calc, check } = makeSim(db, SEED);
if (process.env.AUDIT) makeSim.audit = new Map();
let ran = 0; const fails = new Map(), skip = new Map();
const subs = db.campaign.classes.flatMap(c => R.campSubclasses(db, c.name).map(q => [c.name, q.sheet])).filter(([c]) => !ONLY || c === ONLY);
const t0 = Date.now();
for (let round = 0; round < +ROUNDS; round++) for (const [cls, sub] of subs) {
  const id = `${sub} ${cls}`; let where = 1; try {
const st00 = blank(), z = R.derive(db, st00), st1 = addLevel(st00, cls); go(stub, st00, z, st1); let T = fresh(st1), multi = round % 2 ? pick(db.campaign.classes).name : cls, cl = { [cls]: 1 };
    for (let lv = 2; lv <= 20; lv++) {
      where = lv; const s = read(T), { st: st0, d: d0, warn } = stateOf(db, s); assert.equal(d0.level, lv - 1); if (warn.length) assert.fail(warn[0]);
      const c = lv > 3 && rnd(3) === 0 ? multi : cls, st = addLevel(st0, c); cl[c] = (cl[c] || 0) + 1; go(s, st0, d0, st, c === cls && cl[c] === R.subclassLevel(R.getClass(db, cls)) ? { subclass: sub } : {});
      const p = levelPlan(db, s, st0, d0, st); if (p.stop.length) { const m = p.stop[0]; if (/เต็ม/.test(m)) { skip.set(id, lv); break; } assert.fail(m); }
      write(T, p.changes); calc(T, p.d); const s2 = read(T); ran++;
      if (p.warn.some(w => /ไม่พอ/.test(w))) { skip.set(id, lv); break; }
      check(s, s2, st, p.d, p, d0);
      for (const l of s2.lines) if (!T.notes[l.cell] && R.classFeaturesAt) (globalThis.noNote ||= new Map()).set(l.text, id);
    }
  } catch (e) { fails.set(`${id} L${where}`, e.message.split('\n')[0].slice(0, 260)); if (process.env.TRACE) console.log(e.stack); }
}
console.log(`อัป ${ran} ครั้ง จาก ${subs.length} Subclass ใน ${Math.round((Date.now() - t0) / 1000)} วินาที / หยุดเพราะช่องใน Sheet เต็ม ${skip.size}`);
for (const [k, v] of fails) console.log('✕', k, v); if (process.env.NOTES) console.log('ไม่มี Note', [...(globalThis.noNote || [])].slice(0, 60)); if (makeSim.audit) { const b = [...makeSim.audit].filter(x => x[1]); console.log(`เปิดคำอธิบาย ${makeSim.audit.size} ตัวเลือก ไม่ครบ ${b.length}`); b.forEach(x => console.log('  ', x[0], '→', x[1])); } if (fails.size) process.exit(1); console.log('ผ่าน');
