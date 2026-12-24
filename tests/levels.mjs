// ทดสอบอัปเวลกับข้อมูลหนังสือจริง: สุ่มตัวละครทุก Subclass ไล่อัปทีละ Level ลง Sheet จำลอง แล้วอ่านกลับมาเทียบทุกครั้ง
// ใช้: node tests/levels.mjs [จำนวนรอบ] [เลขสุ่ม] [ชื่อ Class] (ต้องต่ออินเทอร์เน็ต)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { build21Payload } from '../js/rules/sheet21.js';
import { spellLayout } from '../js/rules/sheet.js';
import { featureGroups } from '../js/rules/sheetv4.js';
import { loadCompanions } from '../js/statblock.js';
import { parseSheet, FEATS } from '../js/sheet21.js';
import { setCell, grid } from '../js/sample.js';
import { stateOf, addLevel, levelPlan, lastRow, bare } from '../js/levelup.js';
import { asksOf, checkAsks } from '../js/levelasks.js';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url)))); await loadCompanions(db);
const [ROUNDS = 1, SEED = 7, ONLY = ''] = process.argv.slice(2); let x = +SEED * 7919 + 1; const rnd = n => { x = Math.imul(x ^ x >>> 15, 2246822519) + 0x9e3779b9 | 0; return ((x >>> 8) & 0xffffff) % n; }, pick = a => a[rnd(a.length)];
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'], SCORE = { str: ['C15', 'C13'], dex: ['C20', 'C18'], con: ['C25', 'C23'], int: ['C30', 'C28'], wis: ['C35', 'C33'], cha: ['C40', 'C38'] };

/** Sheet จำลอง: ช่องที่เป็นสูตรคิดใหม่จาก st */
function calc(T, d) { const p = (a, v) => setCell(T.tabs, 'v2.1!' + a, v); p('AR59', '▽ web: x'); p('AL6', d.level); p('U16', d.hp.total); for (const k of AB) { p(SCORE[k][0], d.ab[k].total); p(SCORE[k][1], d.ab[k].mod); } R.SKILLS.forEach((s, i) => p('J' + (25 + i), s.name)); p('R45', 'Common'); p('H14', d.pb); }
const read = T => { const s = parseSheet(T.tabs, T.grey); s.notes = T.notes; return s; };
function write(T, changes) { const seen = new Set(); for (const c of changes) { assert(!seen.has(c.cell), 'ช่องซ้ำ ' + c.cell); seen.add(c.cell); const [, tab, a] = /^(.+)!(.+)$/.exec(c.cell); if (c.from !== null) { const m = /^([A-Z]+)(\d+)$/.exec(a), col = [...m[1]].reduce((n, q) => n * 26 + q.charCodeAt(0) - 64, 0); assert.equal(String(T.tabs[tab]?.[m[2] - 1]?.[col - 1] ?? '').trim(), String(c.from ?? '').trim(), 'ค่าเดิมไม่ตรง ' + c.cell); } setCell(T.tabs, c.cell, c.to); if (c.fill) T.grey[c.fill === 'grey' ? 'add' : 'delete'](c.cell); if (c.note !== undefined && tab === 'v2.1') { if (c.note) T.notes[a] = c.note; else delete T.notes[a]; } } }
function fresh(st) {
  const d = R.derive(db, st), P = build21Payload(db, st, d, null), T = { tabs: { 'v2.1': [], Additional: [], Inventory: grid({ D12: 500 }) }, grey: new Set(), notes: {} };
  for (const [tab, cells] of Object.entries(P.cells)) for (const [a, v] of Object.entries(cells || {})) if (T.tabs[tab]) setCell(T.tabs, `${tab}!${a}`, v);
  for (const [tab, z] of Object.entries(P.styles)) for (const [a, v] of Object.entries(z || {})) if (v === 'always') T.grey.add(`${tab}!${a}`);
  for (const [a, n] of Object.entries(P.notes['v2.1'])) if (/^(C|P|AC)\d+$/.test(a)) T.notes[a] = n; calc(T, d); return T;
}
const stub = { spells: [], langs: [], cells: {}, items: [], lines: [], features: [], skills: [], abilities: [], masteryCells: [], free: [], cls: '', species: '' };
/** ตอบทุกข้อแบบสุ่ม */
function answer(s, st0, d0, st, want = {}) {
  for (let i = 0; i < 90; i++) {
    const { asks } = asksOf(db, s, st0, d0, st), key = a => a.key, bad = asks.filter(a => new Set(a.items.map(q => q.id)).size < a.items.length); assert(!bad.length, 'รายการซ้ำใน ' + bad.map(key));
    for (const a of asks) if (/undefined|\[object|NaN/.test(a.title + (a.hint || '') + a.items.slice(0, 40).map(q => q.label + (q.sub || '')).join())) assert.fail('ข้อความเพี้ยน ' + a.key);
    const done = answer.done, a = asks.find(q => !done.has(q.key) && (q.soft ? rnd(4) === 0 : true) || (!q.soft && q.picked.length < q.count && !done.has(q.key + '!'))); if (!a) { return asks; }
    done.add(done.has(a.key) ? a.key + '!' : a.key); for (const q of asks) if (q.soft) done.add(q.key);
    let ok = a.items.filter(q => !q.off && !q.warn && !a.picked.includes(q.id)); if (!ok.length) ok = a.items.filter(q => !q.off && !a.picked.includes(q.id)); if (!ok.length) continue;
    const one = pick(ok); if (a.detail) { const h = a.detail(one); assert(h && !/undefined|\[object|\{[@#]/.test(h), 'คำอธิบายเพี้ยน ' + a.key + ' ' + one.id); }
    if (a.key === 'species') { const q = a.items.find(q => q.data.version === answer.sp.version && q.data.option === answer.sp.option); if (q) { a.set([q.id]); continue; } }
    if (want[a.key]) { a.set([want[a.key]]); continue; }
    const keep = a.prep || a.key === 'wild' ? a.picked.slice(0, a.count) : a.picked, more = []; while (keep.length + more.length < a.count && ok.length) more.push(ok.splice(rnd(ok.length), 1)[0].id); a.set([...keep, ...more]); if (a.count > 1 && !a.min && a.count <= 2) done.add(a.key);
  }
  assert.fail('ถามไม่จบ');
}
const go = (s, st0, d0, st, want) => { answer.done = new Set(); return answer(s, st0, d0, st, want); };
const same = (a, b, what, was = []) => { const A = [...new Set(a.map(norm))].sort(), B = [...new Set(b.map(norm))].sort(), l = A.filter(q => !B.includes(q)), r = B.filter(q => !A.includes(q) && !was.map(norm).includes(q)); assert(!l.length && !r.length, `${what}: ขาด ${l.join(',') || '-'} / เกิน ${r.join(',') || '-'}`); };
let ran = 0; const fails = new Map(), skip = new Map();
const subs = db.campaign.classes.flatMap(c => R.campSubclasses(db, c.name).map(q => [c.name, q.sheet])).filter(([c]) => !ONLY || c === ONLY);
const t0 = Date.now();
for (let round = 0; round < +ROUNDS; round++) for (const [cls, sub] of subs) {
  const id = `${sub} ${cls}`; let where = 1; try {
    const st00 = R.newCharacter(); st00.name = 'T'; st00.species.sheet = pick(db.campaign.species).sheet; const sp = db.campaign.species.find(q => q.sheet === st00.species.sheet); if (sp.chooseVersion) st00.species.version = pick(R.speciesVersions(db, sp))?._versionName || ''; if (sp.options?.length) st00.species.option = pick(sp.options).option; st00.background.sheet = pick(db.campaign.backgrounds).sheet;
    answer.sp = { version: st00.species.version, option: st00.species.option }; for (const k of AB) st00.base[k] = 14; st00.languages = ['Dwarvish', 'Elvish']; const z = R.derive(db, st00), st1 = addLevel(st00, cls); go(stub, st00, z, st1); let T = fresh(st1), multi = round % 2 ? pick(db.campaign.classes).name : cls, cl = { [cls]: 1 };
    for (let lv = 2; lv <= 20; lv++) {
      where = lv; const s = read(T), { st: st0, d: d0, warn } = stateOf(db, s); assert.equal(d0.level, lv - 1); if (warn.length) assert.fail(warn[0]);
      const c = lv > 3 && rnd(3) === 0 ? multi : cls, st = addLevel(st0, c); cl[c] = (cl[c] || 0) + 1; go(s, st0, d0, st, c === cls && cl[c] === R.subclassLevel(R.getClass(db, cls)) ? { subclass: sub } : {});
      const p = levelPlan(db, s, st0, d0, st); if (p.stop.length) { const m = p.stop[0]; if (/เต็ม/.test(m)) { skip.set(id, lv); break; } assert.fail(m); }
      write(T, p.changes); calc(T, p.d); const s2 = read(T), back = stateOf(db, s2), D = p.d, E = back.d; ran++;
      if (p.warn.some(w => /ไม่พอ/.test(w))) { skip.set(id, lv); break; }
      assert.equal(p.sum.hp, D.hp.total - d0.hp.total + s.hp); same(featureGroups(db, st, D).flatMap(g => g.items), s2.lines.map(l => l.text), 'Feature ใน Sheet', s.lines.map(l => l.text).filter(t => !p.diff.some(q => q.del && norm(q.del) === norm(t))));
      const lay = spellLayout(db, D).placed; same(lay.map(q => q.name), s2.spells.map(q => q.name), 'Spell ใน Sheet', s.spells.map(q => q.name).filter(t => !p.diff.some(q => q.del && norm(q.del) === norm(t)))); same(lay.filter(q => q.level && q.bubble).map(q => q.name), s2.spells.filter(q => q.lv && q.on).map(q => q.name), 'Spell ที่เตรียม', s.spells.filter(q => q.on).map(q => q.name).filter(t => !p.diff.some(q => q.del && norm(q.del) === norm(t)))); same(lay.filter(q => q.style).map(q => q.name), s2.spells.filter(q => q.always).map(q => q.name), 'Spell พื้นเทา', s.spells.filter(q => q.always).map(q => q.name));
      for (const k of AB) assert.equal(E.ab[k].total, D.ab[k].total, 'Ability ' + k); assert.equal(E.hp.total - D.hp.total, 0, `HP อ่านกลับ ${E.hp.total} ควรเป็น ${D.hp.total}`);
      same(D.feats.map(f => f.name), E.feats.map(f => f.name), 'Feat อ่านกลับ'); same(D.optionals.flatMap(o => o.chosen), E.optionals.flatMap(o => o.chosen), 'ตัวเลือกอ่านกลับ'); same(Object.keys(D.skills), Object.keys(E.skills), 'Skill'); same(Object.keys(D.skills).filter(k => D.skills[k].exp), Object.keys(E.skills).filter(k => E.skills[k].exp), 'Expertise'); assert.deepEqual(D.subclasses && Object.keys(D.subclasses).sort(), Object.keys(E.subclasses).sort());
      for (const l of s2.lines) if (!T.notes[l.cell] && R.classFeaturesAt) (globalThis.noNote ||= new Map()).set(l.text, id);
    }
  } catch (e) { fails.set(`${id} L${where}`, e.message.split('\n')[0].slice(0, 260)); if (process.env.TRACE) console.log(e.stack); }
}
console.log(`อัป ${ran} ครั้ง จาก ${subs.length} Subclass ใน ${Math.round((Date.now() - t0) / 1000)} วินาที / หยุดเพราะช่องใน Sheet เต็ม ${skip.size}`);
for (const [k, v] of fails) console.log('✕', k, v); if (process.env.NOTES) console.log('ไม่มี Note', [...(globalThis.noNote || [])].slice(0, 60)); if (fails.size) process.exit(1); console.log('ผ่าน');
