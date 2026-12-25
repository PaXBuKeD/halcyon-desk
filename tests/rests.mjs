// ทดสอบ Rest กับข้อมูลหนังสือจริง: สุ่มตัวละครทุก Subclass เปลี่ยนทุกอย่างที่เปลี่ยนตอน Rest ได้ เขียนลง Sheet จำลอง แล้วอ่านกลับมาเทียบ
// ใช้: node tests/rests.mjs [จำนวนรอบ] [เลขสุ่ม] [ชื่อ Class] (ต้องต่ออินเทอร์เน็ต)
import fs from 'node:fs';
import { loadAll, norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { loadCompanions } from '../js/statblock.js';
import { stateOf, addLevel, markAlways } from '../js/levelup.js';
import { restModel, startPick, restPlan } from '../js/rest.js';
import { choiceHtml, spellHtml, weaponHtml, beastHtml, optionHtml, spellItem, weaponItem, beastItem, optionItem } from '../js/items.js';
import { buildFor } from './simchar.mjs';
import { makeSim, assert } from './sim.mjs';
const db = await loadAll(JSON.parse(fs.readFileSync(new URL('../js/rules/campaign.json', import.meta.url)))); await loadCompanions(db);
const [ROUNDS = 1, SEED = 7, ONLY = ''] = process.argv.slice(2), sim = makeSim(db, SEED), { rnd, pick, read, write } = sim;
const subs = db.campaign.classes.flatMap(c => R.campSubclasses(db, c.name).map(q => [c.name, q.sheet])).filter(([c]) => !ONLY || c === ONLY), fails = new Map(), seen = {}; let ran = 0;
const words = l => [...l].map(norm).sort().join(), clean = h => assert(h && !/undefined|\[object|NaN|\{[@#]/.test(h), 'คำอธิบายเพี้ยน ' + String(h).slice(0, 80));
const load = T => { const r = read(T), q = stateOf(db, r), s = markAlways(r, q.always); return { s, m: restModel(db, s, q.d, q.st.speciesAsk) }; };

for (let round = 0; round < +ROUNDS; round++) for (const [cls, sub] of subs) {
  const lv = [3, 5, 8, 11, 14, 18, 20][rnd(7)], other = rnd(3) === 0 && lv > 4 ? pick(db.campaign.classes).name : '';
  try {
    const T = buildFor(db, sim, cls, sub, lv, other);
    for (let k = 0; k < 3; k++) {
      const { s, m } = load(T), p = startPick(m), z = restPlan(db, s, m, p); assert(m.known, 'อ่าน Class ไม่ออก'); assert.deepEqual([z.changes, z.diff, z.stop], [[], [], []], 'ไม่ได้เปลี่ยนอะไรต้องไม่มีอะไรให้เขียน');
      for (const w of z.warn) assert(/Fair and Foul/.test(w), 'เตือนทั้งที่ยังไม่เปลี่ยน: ' + w);
      for (const x of m.manual) assert(x, 'ชื่อว่าง');
      if (m.spells) { const S = m.spells, free = S.rows.filter(r => !r.locked), on = free.filter(r => p.on.has(norm(r.name))), out = on[rnd(on.length || 1)], inn = [...free.filter(r => !p.on.has(norm(r.name))).map(r => r.name), ...S.pick.filter(x => !s.spells.some(y => norm(y.name) === norm(x.name))).map(x => x.name)]; if (out && inn.length) { p.on.delete(norm(out.name)); const w = pick(inn); p.on.add(norm(w)); clean(spellHtml(db, db.spellByName.get(norm(w)))); spellItem(db, db.spellByName.get(norm(w))); seen.spell = (seen.spell || 0) + 1; } }
      const one = (rows, list, get, html, item) => { const have = new Set(rows.map(norm)), i = rnd(rows.length), c = list.filter(x => !have.has(norm(get(x)))); if (!c.length) return; const x = pick(c); clean(html(x)); assert(item(x).label); rows[i] = get(x); };
      if (m.cantrips) { const all = new Set(s.spells.filter(x => x.lv === 0).map(x => norm(x.name))); one(p.cantrips, m.cantrips.pick.filter(x => !all.has(norm(x.name))), x => x.name, x => spellHtml(db, x), x => spellItem(db, x)); seen.cantrip = (seen.cantrip || 0) + 1; }
      if (m.mastery) { one(p.mastery, m.mastery.pick, x => x.name, x => weaponHtml(db, x), x => weaponItem(db, x)); seen.mastery = (seen.mastery || 0) + 1; }
      if (m.forms) { one(p.forms, m.forms.pick, x => x.name, x => beastHtml(x), x => beastItem(db, x)); seen.forms = (seen.forms || 0) + 1; }
      m.choices.forEach((c, i) => { seen[c.id + ':' + c.label] = (seen[c.id + ':' + c.label] || 0) + 1; if (c.pool) one(p.choice[i], c.pool, x => x, x => optionHtml(db, x), x => optionItem(db, x)); else { const v = pick(c.options); clean(choiceHtml(db, c, v, s)); p.choice[i] = v; } });
      m.gifts.forEach((g, i) => { const all = new Set([...s.spells.map(x => x.name), ...p.cantrips, ...p.on, ...p.gifts].map(norm)), list = g.pick.filter(x => !all.has(norm(x.name))); if (!list.length) return; const x = pick(list); clean(spellHtml(db, x)); p.gifts[i] = x.name; seen['Spell ที่ให้เลือก: ' + g.label] = (seen['Spell ที่ให้เลือก: ' + g.label] || 0) + 1; });
      if (k === 0) assert.equal(m.lacking.length, 0, 'Sheet ใหม่ขาด Spell ' + m.lacking.map(x => x.name)); else if (m.lacking.length && rnd(2)) { const x = pick(m.lacking); p.fill.add(norm(x.name)); seen['เติม Spell ที่ขาด'] = (seen['เติม Spell ที่ขาด'] || 0) + 1; }
      const q = restPlan(db, s, m, p); if (q.stop.length) { if (q.stop.every(x => /เตรียมไว้ตลอด|เต็ม|ช่องว่าง|เลือกซ้ำ|ได้จากตัวเลือกใหม่|ถูกเพิ่มซ้ำ/.test(x))) { seen['หยุด: ' + q.stop[0].replace(/^.*? (?=เตรียม|เลือก)/, '')] = 1; continue; } assert.fail(q.stop[0]); }
      for (const t of [...q.warn, ...q.diff.map(d => `${d.kind} ${d.add || ''} ${d.del || ''}`)]) assert(!/undefined|NaN|\[object/.test(t), 'ข้อความเพี้ยน ' + t);
      write(T, q.changes); ran++; const n = load(T), P = startPick(n.m);
      const extra = new Set(n.s.spells.filter(x => x.always).map(x => norm(x.name)));
      assert.equal(words([...P.on].filter(x => !extra.has(x))), words([...p.on].filter(x => !extra.has(x))), 'Spell ที่เตรียม'); assert.equal(words(P.cantrips), words(p.cantrips.filter(x => !extra.has(norm(x)))), 'Cantrip'); assert.equal(words(P.mastery), words(p.mastery), 'Weapon Mastery'); assert.equal(words(P.forms), words(p.forms), 'Wild Shape');
      p.choice.forEach((c, i) => assert.equal(words([].concat(P.choice[i] ?? 'หาย')), words([].concat(c)), 'ตัวเลือก ' + m.choices[i].label));
      assert.equal(words(P.gifts), words(p.gifts), 'Spell จากเผ่าหรือ Feature');
      for (const k of p.fill) assert(n.s.spells.some(x => norm(x.name) === k && (x.always || !x.lv)), 'เติม Spell ที่ขาดแล้วไม่อยู่ใน Sheet ' + k);
      if (k < 2 && rnd(2)) { const c = n.m.choices.find(c => !c.pool && c.pre && c.now && !['landType', 'harvestAspect', 'daemonSide', 'deadThree'].includes(c.id)); if (c) { write(T, [{ cell: `v2.1!${c.cell}`, from: c.text, to: c.pre.replace(/: $/, '') }]); seen['ลบตัวเลือกออกจากบรรทัด'] = (seen['ลบตัวเลือกออกจากบรรทัด'] || 0) + 1; } }
      if (k < 2 && !rnd(3)) { const g = n.s.spells.filter(x => x.always); if (g.length) { const x = pick(g); write(T, [{ cell: `${x.tab}!${x.cell}`, from: x.name, to: '', fill: 'none', note: '' }, { cell: `${x.tab}!${x.box}`, from: x.raw, to: x.lv ? 0 : 'c', fill: 'none' }]); } }
      const gone = s.lines.length - n.s.lines.length; assert.equal(gone, 0, 'จำนวนบรรทัด Feature'); assert.equal(new Set(n.s.spells.map(x => norm(x.name))).size, n.s.spells.length, 'Spell ซ้ำ');
      const e = stateOf(db, read(T)); for (const w of e.warn) assert.fail('อัปเวลหลัง Rest: ' + w);
    }
  } catch (e) { fails.set(`${sub} ${cls} ${lv}${other ? ' + ' + other : ''}`, e.message.split('\n')[0].slice(0, 240)); if (process.env.TRACE) console.log(e.stack); }
}
console.log(`Rest ${ran} ครั้ง จาก ${subs.length} Subclass`, process.env.SEEN ? seen : ''); for (const [k, v] of fails) console.log('✕', k, v); if (fails.size) process.exit(1); console.log('ผ่าน');
