// ทดสอบกับ Google Sheets จริงผ่านเว็บจริง (DM เท่านั้น ไฟล์ต้องมีคำว่า TEST ในชื่อ)
// เปิดเว็บ ล็อกอิน แล้วพิมพ์ใน Console: (await import('./tests/live.mjs')).run('ID ของไฟล์ TEST', { list: [['Druid', 'Land', 5]], seed: 1 })
import { call, save } from '../js/api.js';
import { rules } from '../js/restview.js';
import { norm } from '../js/rules/data.js';
import * as R from '../js/rules/rules.js';
import { stateOf, addLevel, levelPlan } from '../js/levelup.js';
import { restModel, startPick, restPlan } from '../js/rest.js';
import { tradePlan, stamp, goods, sellInfo, cellOf, total, coinText } from '../js/trade.js';
import { BAGS } from '../js/sheet21.js';
import { findItem } from '../js/rules/equip.js';
import { makeSim, assert, randomizer } from './sim.mjs';

const wait = ms => new Promise(r => setTimeout(r, ms)), CALC = /^v2\.1!(AR59|AL6|U16|H14|C(1[358]|2[0358]|3[0358]|40)|J(2[5-9]|3\d|4[0-2]))$/;
/** รายชื่อสุ่ม: per ตัวต่อ Class (คนละ Subclass คนละ Level) และตัวหลาย Class */
export function sample(db, { per = 3, multi = 6, seed = 1, levels = [1, 2, 3, 4, 6, 7, 10, 13, 16, 19] } = {}) {
  const { pick, rnd } = randomizer(seed), list = [], subs = c => R.campSubclasses(db, c).map(q => q.sheet);
  for (const { name } of db.campaign.classes) { const left = subs(name); for (let i = 0; i < per; i++) list.push([name, left.splice(rnd(left.length), 1)[0], pick(levels)]); }
  for (let i = 0; i < multi; i++) { const a = pick(db.campaign.classes).name, b = pick(db.campaign.classes.filter(c => c.name !== a)).name; list.push([a, pick(subs(a)), 5 + rnd(9), b]); } return list;
}
/** Google ให้อ่านได้ 60 ครั้งต่อนาที เต็มแล้วรอ */
async function api(method, path, body) { for (let i = 0; ; i++) try { return await (/\/save$/.test(path) ? save(path.replace(/\/save$/, ''), body) : call(method, path, body)); } catch (e) { if (e.code !== 'google_busy' || i > 5) throw e; out.busy++; await wait(15000); } }
export const out = { log: [], bugs: [], ran: {}, busy: 0, done: false, now: '' };
const bug = (who, what) => { out.bugs.push(`${who} | ${what}`); };
const count = k => { out.ran[k] = (out.ran[k] || 0) + 1; };

/** ช่องทั้งหมดของตัวละครจำลอง → คำสั่งเขียน และล้างช่องของตัวก่อนหน้า */
function toChanges(T, s0) {
  const m = new Map(), L = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
  const old = (cell, to, more = {}) => m.set(cell, { cell, from: null, to, ...more });
  if (s0) {
    for (const [a, v] of Object.entries(s0.cells)) if (String(v).trim() !== '' && a !== 'R45') old('v2.1!' + a, '', /^(C|P|AC)(59|6\d|7\d|8[0-4])$/.test(a) ? { note: '', head: false } : {});
    for (const x of s0.spells) { old(`${x.tab}!${x.cell}`, '', { note: '', fill: 'none' }); old(`${x.tab}!${x.box}`, x.lv ? 0 : 'c', { fill: 'none' }); }
    for (const i of s0.items) { const [q, n, c, w] = BAGS[i.bag]; old(`Inventory!${q}${i.row}`, ''); old(`Inventory!${n}${i.row}`, '', { note: '' }); old(`Inventory!${c}${i.row}`, ''); old(`Inventory!${w}${i.row}`, 0); }
    old('Additional!AR80', '');
  }
  for (const [tab, rows] of Object.entries(T.tabs)) rows.forEach((r, i) => (r || []).forEach((v, j) => { const a = L(j + 1) + (i + 1), cell = `${tab}!${a}`; if (v == null || v === '' || CALC.test(cell) || cell === 'v2.1!AQ4') return;
    const feat = tab === 'v2.1' && /^(C|P|AC)(59|6\d|7\d|8[0-4])$/.test(a), head = feat && /[A-Z]{3}/.test(v) && v === String(v).toUpperCase(); m.set(cell, { ...m.get(cell), cell, from: null, to: v, ...(feat ? { note: T.notes[a] || '', head } : {}), ...(T.grey.has(cell) ? { fill: 'grey' } : {}) }); }));
  return [...m.values()];
}
async function fill(path, T, s0) { const c = toChanges(T, s0); let r; for (let i = 0; i < c.length; i += 500) r = await api('POST', path + '/save', { kind: 'fill', changes: c.slice(i, i + 500) }); return r.sheet; }

const loose = c => ({ ...c, from: null });
/** สิ่งที่เว็บอ่านจาก Sheet จริง (b) ต้องตรงกับสิ่งที่ใส่ลงไป (a) ครบทุกหมวด */
function sameSheet(who, a, b) {
  const eq = (k, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) bug(who, `${k}: ใส่ ${JSON.stringify(x)} อ่านได้ ${JSON.stringify(y)}`); };
  for (const k of ['name', 'cls', 'species', 'background', 'dt', 'resist']) eq(k, a[k] || '', b[k] || '');
  eq('Ability', a.abilities.map(x => x.base), b.abilities.map(x => x.base)); eq('Skill', a.skills.map(x => x.name + x.prof), b.skills.map(x => x.name + x.prof));
  eq('ภาษา', a.langs, b.langs); eq('ของที่สวม', a.gear, b.gear); eq('อาวุธ', a.attacks.map(x => x.name), b.attacks.map(x => x.name)); eq('Mastery', a.mastery, b.mastery);
  const sp = x => `${x.tab}!${x.cell} ${x.name} ${x.on ? 1 : 0}${x.always ? '★' : ''}`; eq('Spell', a.spells.map(sp), b.spells.map(sp));
  eq('Feature', a.lines.map(x => `${x.cell} ${x.head} ${x.text}`), b.lines.map(x => `${x.cell} ${x.head} ${x.text}`)); eq('Note', Object.keys(a.notes || {}).filter(k => a.lines.some(l => l.cell === k) && a.notes[k]).sort(), Object.keys(b.notes || {}).filter(k => b.lines.some(l => l.cell === k)).sort());
  eq('ของ', a.items.map(x => [cellOf(x), x.name, x.qty, String(x.cost), x.weight || 0]), b.items.map(x => [cellOf(x), x.name, x.qty, String(x.cost), x.weight || 0])); eq('เงิน', a.money, b.money);
  for (const k of ['AR60', 'AR61', 'AR62', 'AS57', 'I51', 'I52', 'I53', 'C91', 'R17']) eq(k, String(a.cells[k] ?? ''), String(b.cells[k] ?? ''));
}
/** ค่าที่ Sheet คิดจากสูตรเอง เทียบกับ engine ของ Character Builder */
function formulas(db, who, s, d) {
  const eq = (k, x, y) => { if (String(x) !== String(y)) bug(who, `สูตร ${k}: กฎ ${x} Sheet ${y}`); };
  eq('Level', d.level, s.level); eq('PB', d.pb, s.pb); eq('HP', d.hp.total, s.hp); eq('Speed', parseInt(d.speed, 10), parseInt(s.speed, 10));
  s.abilities.forEach(a => { const k = a.k.toLowerCase(); eq(a.k, d.ab[k].total, a.score); eq(a.k + ' mod', d.ab[k].mod, a.mod); });
  const save = new Set(d.saves); s.abilities.forEach(a => { const k = a.k.toLowerCase(), all = d.levelRows.some(r => r.clsName === 'Monk' && r.classLevel >= 14); eq('Save ' + a.k, save.has(k) || all, a.prof); });
  const AB = { Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis', Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex', Stealth: 'dex', Survival: 'wis' };
  for (const k of s.skills) { const x = d.skills[k.name], v = d.ab[AB[k.name]].mod + (x ? (x.exp ? 2 : 1) * d.pb : (d.classLevels.Bard || 0) >= 2 ? Math.floor(d.pb / 2) : 0); /* Jack of All Trades */ const more = R.skillExtra(d, k.name); if (v + more !== k.v) bug(who, `สูตร Skill ${k.name}: กฎ ${v + more} Sheet ${k.v}`); }
  const slot = {}; (d.slots || []).forEach((n, i) => { if (n) slot[i + 1] = n; }); if (d.pact) slot[d.pact.level] = (slot[d.pact.level] || 0) + d.pact.count; eq('Slots', Object.entries(slot).map(x => x.join('×')), s.slots.map(x => x.lv + '×' + x.n));
  const c = d.spellcasting.find(x => norm(x.cls) === norm(s.casting?.cls)); if (c) { const m = d.ab[c.ability]?.mod; if (m !== undefined) { eq('Spell DC', 8 + d.pb + m, s.casting.dc); eq('Spell Attack', d.pb + m, s.casting.atk); } }
  // AC: เกราะและโล่ในช่อง EQUIPPED ITEMS
  const worn = s.gear.map(n => findItem(db, n + ' Armor') || findItem(db, n)).filter(Boolean), type = i => String(i.type || '').split('|')[0], armor = worn.find(i => ['LA', 'MA', 'HA'].includes(type(i))), dex = d.ab.dex.mod, free = d.acOptions.filter(o => !o.note);
  const ac = (armor ? armor.ac + (type(armor) === 'LA' ? dex : type(armor) === 'MA' ? Math.min(2, dex) : 0) + (d.feats.some(f => norm(f.name) === 'defense') ? 1 : 0) : Math.max(...free.map(o => o.ac))) + (armor ? d.acOptions.filter(o => o.note).reduce((n, o) => n + +(/\(\+(\d+)/.exec(o.label) || [0, 0])[1], 0) : 0) + (worn.some(i => type(i) === 'S') ? 2 : 0);
  if (ac !== s.ac) bug(who, `สูตร AC: กฎ ${ac} Sheet ${s.ac} (${s.species} / ${s.gear.join(', ')} / ${d.acOptions.map(o => o.label + ' ' + o.ac).join(', ')})`);
  if (d.spellcasting.length && !c) bug(who, 'ช่อง Spellcasting Class ว่างหรือไม่ตรง: ' + (s.casting?.cls || 'ว่าง'));
  for (const a of s.attacks) if (!/^[+-]?\d+/.test(a.hit) || !/\d/.test(a.dmg)) bug(who, `อาวุธ ${a.name} Sheet คิดค่าไม่ได้: ${a.hit} ${a.dmg.slice(0, 40)}`);
  if (/#REF|#N\/A|#VALUE|#NAME|#DIV|#ERROR/.test(JSON.stringify(s))) bug(who, 'มีสูตรที่ error: ' + (JSON.stringify(s).match(/.{40}#(REF|N\/A|VALUE|NAME|DIV|ERROR).{10}/) || [''])[0]);
}

export async function run(id, { list = [], seed = 1, steps = ['level', 'rest', 'trade'], rounds = 1, from = 0 } = {}) {
  Object.assign(out, { log: [], bugs: [], ran: {}, busy: 0, done: false, stop: false }); const path = '/sheets/' + id;
  try {
    const db = await rules(); if (!Array.isArray(list)) list = sample(db, list); let S = null, prev = (await api('GET', path)).sheet;
    for (const [n, [cls, sub, lv, multi]] of list.entries()) { if (n < from) continue; if (out.stop) break; out.n = n;
      const who = `${sub} ${cls}${multi ? ' / ' + multi : ''} ${lv}`; out.now = who; S = makeSim(db, seed * 100 + n); const { rnd, pick } = S;
      try {
        // สร้างถึง Level ที่ต้องการใน Sheet จำลองก่อน แล้วใส่ลง Sheet จริงทีเดียว
        const st00 = S.blank(`${sub} ${cls} TEST`), st1 = addLevel(st00, cls); S.go(S.stub, st00, R.derive(db, st00), st1); const T = S.fresh(st1, true), got = { [cls]: 1 }; let d = R.derive(db, st1);
        const up = async (live, s) => {
          const { st: st0, d: d0, warn } = stateOf(db, s); if (warn.length) bug(who, warn[0]); const c = multi && d0.level >= 3 && (d0.level % 2 || got[cls] < 3) ? multi : cls, st = addLevel(st0, c); got[c] = (got[c] || 0) + 1;
          S.go(s, st0, d0, st, c === cls && got[c] === R.subclassLevel(R.getClass(db, cls)) ? { subclass: sub } : {}); return { st0, d0, st, p: levelPlan(db, s, st0, d0, st) };
        };
        for (let l = 2; l <= lv; l++) { const x = await up(false, S.read(T)); if (x.p.stop.length) throw new Error('จำลองไม่ผ่าน: ' + x.p.stop[0]); S.write(T, x.p.changes); S.calc(T, x.p.d); d = x.p.d; }
        S.write(T, [{ cell: 'v2.1!AE7', from: null, to: 15 }, { cell: 'v2.1!R17', from: null, to: d.hp.total - 1 }]);
        let s = await fill(path, T, prev); prev = s; count('ใส่ตัวละคร'); sameSheet(who + ' [อ่าน]', S.read(T), s); formulas(db, who, s, d);

        for (let k = 0; k < rounds; k++) for (const step of steps) {
          const at0 = `${who} [${step}]`;
          if (step === 'level') {
            if ((s.level || 0) >= 20) continue; const x = await up(true, s), body = { kind: 'level', from: s.cls, changes: x.p.changes, dt: s.dt >= 10, picks: [] }; if (x.p.stop.length) { bug(at0, 'อัปไม่ได้: ' + x.p.stop[0]); continue; }
            const r = await api('POST', path + '/save', body), was = s; S.write(T, x.p.changes.map(loose)); if (body.dt) S.write(T, [{ cell: 'v2.1!AE7', from: null, to: was.dt - 10 }]); S.calc(T, x.p.d); s = prev = r.sheet || (await api('GET', path)).sheet; count('อัปเวล');
            sameSheet(at0, S.read(T), s); formulas(db, at0, s, x.p.d); S.check(was, s, x.st, x.p.d, x.p, x.d0); if (s.hp !== x.p.sum.hp) bug(at0, `HP ที่บอก ${x.p.sum.hp} Sheet ${s.hp}`); if (r.post.code !== 'test_file') bug(at0, 'โพสต์: ' + r.post.code); if (/undefined|NaN|null|\[object/.test(r.post.text)) bug(at0, 'ข้อความเพี้ยน'); out.log.push(r.post.text.split('\n').slice(0, 4).join(' / ')); d = x.p.d;
            // กดซ้ำด้วยข้อมูลเดิมต้องไม่เขียนอีก
            if (n % 4 === 0) try { await api('POST', path + '/save', body); bug(at0, 'กดซ้ำแล้วเขียนได้อีก'); } catch (e) { if (e.code !== 'changed') bug(at0, 'กดซ้ำได้ ' + e.code); }
          }
          if (step === 'rest') {
            const m = restModel(db, s), p = startPick(m); if (!m.known) { bug(at0, 'อ่าน Class ไม่ออก'); continue; } const free = (pool, has) => pool.filter(q => !has.some(h => norm(h) === norm(q.name || q)));
            if (m.spells) { const on = m.spells.rows.filter(q => q.on && !q.locked), add = m.spells.pick.filter(q => !p.on.has(norm(q.name)) && !m.spells.always.some(z => norm(z.name) === norm(q.name))); if (on.length && add.length) { p.on.delete(norm(pick(on).name)); p.on.add(norm(pick(add).name)); } if (m.spells.always.length !== s.spells.filter(q => q.always && q.lv).length) bug(at0, 'จำนวน Spell เตรียมตลอดไม่ตรง'); }
            if (m.cantrips) { const i = rnd(p.cantrips.length); p.cantrips[i] = pick(free(m.cantrips.pick, s.spells.filter(q => !q.lv).map(q => q.name))).name; }
            if (m.mastery) { const i = rnd(p.mastery.length); p.mastery[i] = pick(free(m.mastery.pick, p.mastery)).name; }
            if (m.forms) { const i = rnd(p.forms.length); p.forms[i] = pick(free(m.forms.pick, p.forms)).name; }
            m.choices.forEach((c, i) => { if (c.pool) { const f = free(c.pool, p.choice[i]); if (f.length) p.choice[i][rnd(p.choice[i].length)] = pick(f); } else p.choice[i] = pick(c.options.filter(o => o !== c.now)); });
            const x = restPlan(db, s, m, p); if (x.stop.length) { bug(at0, x.stop[0]); continue; } if (!x.changes.length) { count('Rest (ไม่มีอะไรให้เปลี่ยน)'); continue; }
            const r = await api('POST', path + '/save', { kind: 'rest', changes: x.changes }); S.write(T, x.changes.map(loose)); s = prev = r.sheet; count('Rest'); sameSheet(at0, S.read(T), s); out.log.push(at0 + ' ' + x.diff.map(q => `${q.kind}: ${q.del || ''}→${q.add || ''}`).join(', '));
            const m2 = restModel(db, s), y = restPlan(db, s, m2, startPick(m2)); if (y.changes.length) bug(at0, 'เปิดใหม่แล้วมีรายการค้าง ' + y.diff.length);
          }
          if (step === 'trade') {
            const G = goods(), sells = s.items.filter(i => sellInfo(i).cp), log = []; for (let i = 0; i < 2 && sells.length; i++) { const it = sells.splice(rnd(sells.length), 1)[0]; log.push({ act: 'sell', id: cellOf(it), qty: 1 + rnd(it.qty) }); }
            const cheap = G.filter(g => g.cp <= 5000); for (let i = 0; i < 3; i++) { const g = pick(cheap); if (!log.some(l => l.id === g.id)) log.push({ act: 'buy', id: g.id, qty: 1 + rnd(3) }); }
            const pk = G.find(g => g.rows.length > 1 && !log.some(l => l.id === g.id)); if (pk) log.push({ act: 'buy', id: pk.id, qty: 1 });
            let p = tradePlan(s, log, {}); while (p.stop === 'no_money' && log.some(l => l.act === 'buy')) { const e = { kind: 'trade', log: [...log], stamp: stamp(s), notes: {} }; if (!out.poor) { out.poor = 1; try { await api('POST', path + '/save', e); bug(at0, 'เงินไม่พอแต่ซื้อได้'); } catch (q) { if (q.code !== 'no_money') bug(at0, 'เงินไม่พอได้ ' + q.code); } } log.splice(log.findIndex(l => l.act === 'buy'), 1); p = tradePlan(s, log, {}); }
            if (p.stop) { bug(at0, p.stop); continue; } if (!log.length) { count('ร้านค้า (ไม่มีของขาย)'); continue; }
            const body = { kind: 'trade', log, stamp: stamp(s), notes: {} }, was = s, r = await api('POST', path + '/save', body); S.write(T, p.changes.map(loose)); s = prev = r.sheet; count('ร้านค้า'); sameSheet(at0, S.read(T), s);
            const want = log.reduce((q, l) => q + (l.act === 'buy' ? -Math.ceil(G.find(g => g.id === l.id).cp * l.qty - 1e-6) : Math.floor(sellInfo(was.items.find(i => cellOf(i) === l.id)).cp * l.qty + 1e-6)), total(was)); if (total(s) !== want) bug(at0, `เงินเหลือ ${coinText(total(s))} ควรเป็น ${coinText(want)}`); out.log.push(r.post.text.split('\n').slice(1, -1).join(' / '));
            if (n % 4 === 1) try { await api('POST', path + '/save', body); bug(at0, 'กดซ้ำแล้วซื้อได้อีก'); } catch (e) { if (e.code !== 'changed') bug(at0, 'กดซ้ำได้ ' + e.code); }
          }
        }
      } catch (e) { console.error(e); bug(who, `ล้ม: ${e.message} ${e.code || ''} ${JSON.stringify(e.cells || '').slice(0, 200)}`); prev = (await api('GET', path)).sheet; }
    }
  } catch (e) { console.error(e); bug('ทั้งหมด', e.message); }
  out.done = true; return out;
}
