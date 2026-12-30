// ตัวละครจำลองสำหรับเทสต์: สุ่มสร้าง ตอบคำถามอัปเวล และเทียบผล ใช้ทั้งใน Node (levels.mjs) และในเบราว์เซอร์กับ Google Sheets จริง (live.mjs)
import { norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { build21Payload } from '../js/rules/sheet21.js';
import { computeEquipment } from '../js/rules/equip.js';
import { spellLayout } from '../js/rules/sheet.js';
import { featureGroups } from '../js/rules/sheetv4.js';
import { parseSheet, givenBy } from '../js/sheet21.js';
import { setCell, grid } from '../js/sample.js';
import { stateOf } from '../js/levelup.js';
import { asksOf } from '../js/levelasks.js';
export const assert = (ok, m) => { if (!ok) throw new Error(m || 'ไม่ผ่าน'); };
assert.fail = m => { throw new Error(m); };
assert.equal = (a, b, m) => { if (a !== b) throw new Error(`${m || 'ไม่เท่ากัน'}: ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`); };
assert.deepEqual = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
export function randomizer(seed) { let x = +seed * 7919 + 1; const rnd = n => { x = Math.imul(x ^ x >>> 15, 2246822519) + 0x9e3779b9 | 0; return ((x >>> 8) & 0xffffff) % n; }; return { rnd, pick: a => a[rnd(a.length)] }; }

export function makeSim(db, seed) {
const { rnd, pick } = randomizer(seed);
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'], SCORE = { str: ['C15', 'C13'], dex: ['C20', 'C18'], con: ['C25', 'C23'], int: ['C30', 'C28'], wis: ['C35', 'C33'], cha: ['C40', 'C38'] };

/** Sheet จำลอง: ช่องที่เป็นสูตรคิดใหม่จาก st */
function calc(T, d) { const p = (a, v) => setCell(T.tabs, 'v2.1!' + a, v); p('AR59', '▽ web: x'); p('AL6', d.level); p('U16', d.hp.total); for (const k of AB) { p(SCORE[k][0], d.ab[k].total); p(SCORE[k][1], d.ab[k].mod); } R.SKILLS.forEach((s, i) => p('J' + (25 + i), s.name)); p('R45', 'Common'); p('H14', d.pb); }
const read = T => { const s = parseSheet(T.tabs, T.grey); s.notes = T.notes; return s; };
function write(T, changes) { const seen = new Set(); for (const c of changes) { assert(!seen.has(c.cell), 'ช่องซ้ำ ' + c.cell); seen.add(c.cell); const [, tab, a] = /^(.+)!(.+)$/.exec(c.cell); if (c.from !== null) { const m = /^([A-Z]+)(\d+)$/.exec(a), col = [...m[1]].reduce((n, q) => n * 26 + q.charCodeAt(0) - 64, 0); assert.equal(String(T.tabs[tab]?.[m[2] - 1]?.[col - 1] ?? '').trim(), String(c.from ?? '').trim(), 'ค่าเดิมไม่ตรง ' + c.cell); } setCell(T.tabs, c.cell, c.to); if (c.fill) T.grey[c.fill === 'grey' ? 'add' : 'delete'](c.cell); if (c.note !== undefined) { if (givenBy(c.note)) T.notes[c.cell] = c.note; else delete T.notes[c.cell]; } if (c.note !== undefined && tab === 'v2.1') { if (c.note) T.notes[a] = c.note; else delete T.notes[a]; } } }
function fresh(st, gear = false) {
  const d = R.derive(db, st), P = build21Payload(db, st, d, gear ? computeEquipment(db, st, d) : null), T = { tabs: { 'v2.1': [], Additional: [], Inventory: grid({ D12: 500 }) }, grey: new Set(), notes: {} };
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
    // AUDIT=1: เปิดคำอธิบายของทุกตัวเลือกที่ผู้เล่นมีสิทธิ์เห็น ไม่ใช่แค่ตัวที่สุ่มได้
    if (makeSim.audit) for (const a of asks) if (a.detail) for (const q of a.items) { const id = a.key.replace(/[\d|:.].*$/, '') + '|' + q.id; if (makeSim.audit.has(id)) continue; let h = ''; try { h = a.detail(q) || ''; } catch (e) { h = 'ล้ม ' + e.message; } const plain = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); makeSim.audit.set(id, /undefined|\[object|NaN|\{[@#=]|^ล้ม/.test(h) ? 'เพี้ยน: ' + plain.slice(0, 160) : plain.length < q.label.length + 40 ? 'สั้น: ' + plain : ''); }
    for (const a of asks) if (!a.soft && !(a.key === 'prepared' && asks.some(q => /book/i.test(q.key) && q.picked.length < q.count)) && !['asiAb', 'expertise'].includes(a.key)) { const n = a.items.length; assert(n >= (a.min || a.count), `มีให้เลือก ${n} จาก ${a.count}: ${a.key} ${a.title}`); } // เคยปล่อยผ่านจน Invocation, Metamagic และ Maneuver ว่างบนเว็บจริง
    const done = answer.done, a = asks.find(q => !done.has(q.key) && (q.soft ? rnd(4) === 0 : true) || (!q.soft && q.picked.length < q.count && !done.has(q.key + '!'))); if (!a) { return asks; }
    done.add(done.has(a.key) ? a.key + '!' : a.key); for (const q of asks) if (q.soft) done.add(q.key);
    let ok = a.items.filter(q => !q.off && !q.warn && !a.picked.includes(q.id)); if (!ok.length) ok = a.items.filter(q => !q.off && !a.picked.includes(q.id)); if (!ok.length) continue;
    const one = pick(ok); if (a.detail) { const h = a.detail(one); assert(h && !/undefined|\[object|\{[@#]/.test(h), 'คำอธิบายเพี้ยน ' + a.key + ' ' + one.id); }
    if (a.key === 'species') { const q = a.items.find(q => q.data.version === answer.sp.version && q.data.option === answer.sp.option); if (q) { a.set([q.id]); continue; } }
    if (want[a.key]) { a.set([want[a.key]]); continue; }
    if (a.key === 'feat' && /Epic Boon/.test(a.title) && rnd(2)) { const q = ok.filter(x => /^Boon of/.test(x.label)); if (q.length) { a.set([pick(q).id]); continue; } }
    const keep = a.prep || a.key === 'wild' ? a.picked.slice(0, a.count) : a.picked, more = []; while (keep.length + more.length < a.count && ok.length) more.push(ok.splice(rnd(ok.length), 1)[0].id); a.set([...keep, ...more]); if (a.count > 1 && !a.min && a.count <= 2) done.add(a.key);
  }
  assert.fail('ถามไม่จบ');
}
const go = (s, st0, d0, st, want) => { answer.done = new Set(); return answer(s, st0, d0, st, want); };
const same = (a, b, what, was = []) => { const A = [...new Set(a.map(norm))].sort(), B = [...new Set(b.map(norm))].sort(), l = A.filter(q => !B.includes(q)), r = B.filter(q => !A.includes(q) && !was.map(norm).includes(q)); assert(!l.length && !r.length, `${what}: ขาด ${l.join(',') || '-'} / เกิน ${r.join(',') || '-'}`); };
/** ตัวละคร Level 0 สุ่ม Species และ Background */
function blank(name = 'T') {
  const st = R.newCharacter(); st.name = name; st.species.sheet = pick(db.campaign.species).sheet; const sp = db.campaign.species.find(q => q.sheet === st.species.sheet); if (sp.chooseVersion) st.species.version = pick(R.speciesVersions(db, sp))?._versionName || ''; if (sp.options?.length) st.species.option = pick(sp.options).option; st.background.sheet = pick(db.campaign.backgrounds).sheet;
  answer.sp = { version: st.species.version, option: st.species.option }; for (const k of AB) st.base[k] = [14, 14, 16, 18, 20][rnd(5)]; st.languages = ['Dwarvish', 'Elvish']; return st;
}
/** หลังอัปเวล: Sheet (s2) ต้องตรงกับที่ engine คิด (D) และสิ่งที่ไม่ได้แก้ต้องอยู่ครบ */
function check(s, s2, st, D, p, d0) {
  const was = t => !p.diff.some(q => q.del && norm(q.del) === norm(t)), back = stateOf(db, s2), E = back.d;
  const nn = s2.spells.map(q => norm(q.name)); assert.deepEqual(s2.spells.filter((q, i) => nn.indexOf(norm(q.name)) !== i).map(q => q.name), [], 'Spell ซ้ำใน Sheet');
  assert.equal(p.sum.hp, D.hp.total - d0.hp.total + s.hp, 'HP ที่บอกผู้เล่น'); same(featureGroups(db, st, D).flatMap(g => g.items), s2.lines.map(l => l.text), 'Feature ใน Sheet', s.lines.map(l => l.text).filter(was));
  const lay = spellLayout(db, D).placed; same(lay.map(q => q.name), s2.spells.map(q => q.name), 'Spell ใน Sheet', s.spells.map(q => q.name).filter(was)); same(lay.filter(q => q.level && q.bubble).map(q => q.name), s2.spells.filter(q => q.lv && q.on).map(q => q.name), 'Spell ที่เตรียม', s.spells.filter(q => q.on).map(q => q.name).filter(was)); same(lay.filter(q => q.style).map(q => q.name), s2.spells.filter(q => q.always).map(q => q.name), 'Spell พื้นเทา', s.spells.filter(q => q.always).map(q => q.name));
  for (const k of AB) assert.equal(E.ab[k].total, D.ab[k].total, 'Ability ' + k); assert.equal(E.hp.total, D.hp.total, 'HP อ่านกลับ');
  same(D.feats.map(f => f.name), E.feats.map(f => f.name), 'Feat อ่านกลับ'); same(D.optionals.flatMap(o => o.chosen), E.optionals.flatMap(o => o.chosen), 'ตัวเลือกอ่านกลับ'); same(Object.keys(D.skills), Object.keys(E.skills), 'Skill'); same(Object.keys(D.skills).filter(k => D.skills[k].exp), Object.keys(E.skills).filter(k => E.skills[k].exp), 'Expertise'); assert.deepEqual(D.subclasses && Object.keys(D.subclasses).sort(), Object.keys(E.subclasses).sort(), 'Subclass อ่านกลับ');
}
return { rnd, pick, blank, go, stub, fresh, read, write, calc, check, same };
}
