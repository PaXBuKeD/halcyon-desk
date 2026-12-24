// สร้างตัวละครสุ่มตาม Subclass และ Level ที่ต้องการลง Sheet จำลอง (ใช้ในเทสต์ Rest)
import * as R from '../js/rules/rules.js';
import { stateOf, addLevel, levelPlan } from '../js/levelup.js';
/** ไล่อัปทีละ Level เหมือนผู้เล่นใช้เว็บจริง cls เป็น Class หลัก other เป็น Class ที่ปนมาตั้งแต่ Level 4 / ช่องใน Sheet เต็มก่อน = คืนตัวละครเท่าที่อัปได้ */
export function buildFor(db, sim, cls, sub, level, other = '') {
  const { rnd, blank, go, stub, fresh, read, write, calc } = sim, st0 = blank(), z = R.derive(db, st0), st1 = addLevel(st0, cls); go(stub, st0, z, st1); const T = fresh(st1), n = { [cls]: 1 };
  for (let lv = 2; lv <= level; lv++) {
    const c = other && other !== cls && lv > 3 && rnd(3) === 0 ? other : cls, s = read(T), { st: was, d: d0 } = stateOf(db, s), st = addLevel(was, c); n[c] = (n[c] || 0) + 1;
    go(s, was, d0, st, c === cls && n[c] === R.subclassLevel(R.getClass(db, cls)) ? { subclass: sub } : {}); const p = levelPlan(db, s, was, d0, st); if (p.stop.length) break; write(T, p.changes); calc(T, p.d);
  }
  return T;
}
