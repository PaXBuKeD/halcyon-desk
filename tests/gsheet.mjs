// ตัวคำนวณสูตร Google Sheets เท่าที่ GSheet 2.1 ใช้ ไว้ทดสอบสูตรของต้นฉบับกับตัวละครจำนวนมากโดยไม่ต้องต่อเน็ต
// โหลดจากไฟล์ spreadsheets.get (userEnteredValue ทุกแท็บ + namedRanges) ต้นฉบับไม่ได้เก็บใน repo
const colN = s => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), colS = n => { let t = ''; while (n > 0) { n--; t = String.fromCharCode(65 + n % 26) + t; n = Math.floor(n / 26); } return t; };
class Err { constructor(e, m) { this.e = e; this.m = m; } } const E = (e, m) => new Err(e, m);
class Arr { constructor(a) { this.a = a; } get h() { return this.a.length; } get w() { return this.a[0]?.length || 0; } }
const isE = v => v instanceof Err, isA = v => v instanceof Arr, one = v => (isA(v) ? v.a[0]?.[0] ?? null : v), flat = v => (isA(v) ? v.a.flat() : [v]);

// ---------- ตัวแยกสูตร ----------
const TOK = /\s*(?:("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}(?:\$?\d+)?)?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3})(?![\w(.])|(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_][\w.]*)|(<>|<=|>=|[-+*\/^&=<>(){},;%]))/y;
function lex(s) { const out = []; TOK.lastIndex = 0; let i = 0; while (i < s.length) { if (/^\s*$/.test(s.slice(i))) break; TOK.lastIndex = i; const m = TOK.exec(s); if (!m) throw new Error('อ่านสูตรไม่ออก: ' + s.slice(i, i + 40)); i = TOK.lastIndex; if (m[1]) out.push({ t: 'str', v: m[1].slice(1, -1).replace(/""/g, '"') }); else if (m[3]) out.push({ t: 'ref', tab: m[2] ? m[2].slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : '', v: m[3].replace(/\$/g, '') }); else if (m[4]) out.push({ t: 'num', v: +m[4] }); else if (m[5]) out.push({ t: 'id', v: m[5] }); else out.push({ t: m[6] }); } return out; }
function parse(src) {
  const T = lex(src); let p = 0; const pk = () => T[p]?.t, eat = t => { if (pk() !== t) throw new Error(`คาดว่า ${t} ได้ ${pk()} ใน ${src.slice(0, 80)}`); return T[p++]; };
  const bin = (next, ops) => () => { let l = next(); while (ops.includes(pk())) { const o = T[p++].t; l = { k: 'op', o, l, r: next() }; } return l; };
  const atom = () => {
    const t = T[p++]; if (!t) throw new Error('สูตรจบกลางทาง');
    if (t.t === 'str' || t.t === 'num') return { k: 'lit', v: t.v }; if (t.t === '-' || t.t === '+') return { k: 'neg', s: t.t, x: pct() }; if (t.t === '(') { const x = expr(); eat(')'); return x; }
    if (t.t === '{') { const rows = [[expr()]]; while (pk() === ',' || pk() === ';') { if (T[p++].t === ',') rows.at(-1).push(expr()); else rows.push([expr()]); } eat('}'); return { k: 'arr', rows }; }
    if (t.t === 'ref') { const m = /^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/i.exec(t.v); return { k: 'ref', tab: t.tab, c1: colN(m[1]), r1: +m[2] || 1, c2: colN(m[3] || m[1]), r2: m[3] ? (m[4] ? +m[4] : 0) : +m[2], cell: !m[3] }; }
    if (t.t === 'id') { if (pk() === '(') { p++; const a = []; if (pk() !== ')') for (;;) { a.push(pk() === ',' || pk() === ')' ? { k: 'lit', v: null } : expr()); if (pk() !== ',') break; p++; } eat(')'); return { k: 'fn', f: t.v.toLowerCase(), a }; } const l = t.v.toLowerCase(); return l === 'true' || l === 'false' ? { k: 'lit', v: l === 'true' } : { k: 'name', v: l }; }
    throw new Error(`ไม่รู้จัก ${t.t} ใน ${src.slice(0, 80)}`);
  };
  const pct = () => { let x = atom(); while (pk() === '%') { p++; x = { k: 'op', o: '/', l: x, r: { k: 'lit', v: 100 } }; } return x; };
  const pow = bin(pct, ['^']), mul = bin(pow, ['*', '/']), add = bin(mul, ['+', '-']), cat = bin(add, ['&']), expr = bin(cat, ['=', '<>', '<', '>', '<=', '>=']);
  const x = expr(); if (p < T.length) throw new Error('เหลือท้ายสูตร: ' + src.slice(0, 80)); return x;
}
// ---------- ค่าพื้นฐาน ----------
const num = v => { if (isE(v)) return v; if (v === null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return +v; const s = String(v).trim().replace(/,(?=\d{3})/g, ''); return s !== '' && Number.isFinite(+s) ? +s : E('#VALUE!', v); };
const str = v => (isE(v) ? v : v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : typeof v === 'number' ? String(+v.toPrecision(15)) : String(v));
const bool = v => { if (isE(v)) return v; if (v === null || v === '') return false; if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0; const s = v.toUpperCase(); return s === 'TRUE' ? true : s === 'FALSE' ? false : E('#VALUE!', v); };
const rank = v => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
function cmp(a, b) { if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0; if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0; const x = rank(a), y = rank(b); if (x !== y) return x - y; if (x === 1) { a = a.toLowerCase(); b = b.toLowerCase(); } return a < b ? -1 : a > b ? 1 : 0; }
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b ? a / b : E('#DIV/0!')), '^': (a, b) => a ** b };
const op1 = (o, a, b) => { if (isE(a)) return a; if (isE(b)) return b; if (o === '&') return [a, b].some(x => typeof x === 'string' && x.startsWith('[image ')) ? E('#VALUE!', 'ต่อข้อความกับรูปไม่ได้') : str(a) + str(b); if (OPS[o]) { const x = num(a), y = num(b); return isE(x) ? x : isE(y) ? y : OPS[o](x, y); } const c = cmp(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[o]; };
/** ทำทีละช่องเมื่อมีตัวไหนเป็นช่วง */
function map(f, ...xs) { if (!xs.some(isA)) return f(...xs); const h = Math.max(...xs.map(x => (isA(x) ? x.h : 1))), w = Math.max(...xs.map(x => (isA(x) ? x.w : 1))); return new Arr(Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => f(...xs.map(x => { if (!isA(x)) return x; const r = x.h === 1 ? 0 : i, c = x.w === 1 ? 0 : j; return r < x.h && c < x.w ? x.a[r][c] : E('#N/A'); }))))); }
const RX = new Map(), rx = (s, g = '') => { const k = g + s; if (!RX.has(k)) RX.set(k, new RegExp(s, g)); return RX.get(k); };
const wild = s => new RegExp('^' + s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^]*').replace(/\?/g, '[^]') + '$', 'i');
const crit = c => { if (isE(c)) return () => false; const m = /^(<>|<=|>=|=|<|>)?([^]*)$/.exec(str(c)), o = m[1] || '=', n = m[2] !== '' && Number.isFinite(+m[2]) ? +m[2] : null; if (n !== null) return v => { const same = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v)); if (o === '<>') return !(same && +v === n); return same && typeof v === 'number' ? op1(o, v, n) : same && o === '=' ? +v === n : false; }; if (m[2] === '' && m[1]) return v => (o === '=' ? v === null : v !== null); const w = wild(m[2]); return v => { const hit = typeof v === 'string' ? w.test(v) : v === null && m[2] === ''; return o === '<>' ? !hit : o === '=' ? hit : !isE(v) && typeof v === 'string' && op1(o, v, m[2]); }; };
const nums = (xs, all = true) => { const out = []; for (const x of xs) { if (isA(x)) { for (const v of flat(x)) { if (isE(v)) return v; if (typeof v === 'number') out.push(v); } } else { if (isE(x)) return x; if (x === null) { if (all) out.push(0); continue; } const n = num(x); if (isE(n)) return n; out.push(n); } } return out; };
const agg = f => (...xs) => { const n = nums(xs); return isE(n) ? n : f(n); };
const el = f => (...xs) => map(f, ...xs), E1 = f => el((...v) => v.find(isE) || f(...v)), S1 = f => E1((v, ...r) => f(str(v), ...r)), N1 = f => E1((...v) => { const q = v.map(num); return q.find(isE) || f(...q); });
const rowsEq = (a, b) => a.every((v, i) => cmp(isE(v) ? v.e : v, isE(b[i]) ? b[i].e : b[i]) === 0);
const toArr = v => (isA(v) ? v : new Arr([[v]]));
const auto = s => (s.trim() !== '' && /^-?(\d+\.?\d*|\.\d+)$/.test(s.trim()) ? +s : s);
const FN = {
  sum: agg(n => n.reduce((a, b) => a + b, 0)), max: agg(n => (n.length ? Math.max(...n) : 0)), min: agg(n => (n.length ? Math.min(...n) : 0)),
  int: N1(Math.floor), floor: N1((a, f = 1) => (f ? Math.floor(+(a / f).toFixed(9)) * f : 0)), ceiling: N1((a, f = 1) => (f ? Math.ceil(+(a / f).toFixed(9)) * f : 0)), value: E1(v => (v === '' ? 0 : num(v))), n: E1(v => (typeof v === 'number' ? v : v === true ? 1 : 0)),
  lower: S1(s => s.toLowerCase()), proper: S1(s => s.toLowerCase().replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())), trim: S1(s => s.trim().replace(/ +/g, ' ')), len: S1(s => s.length),
  left: S1((s, n = 1) => { n = num(n); return isE(n) || n < 0 ? E('#VALUE!') : s.slice(0, n); }), right: S1((s, n = 1) => { n = num(n); return isE(n) || n < 0 ? E('#VALUE!') : n ? s.slice(-n) : ''; }), mid: S1((s, a, n) => { a = num(a); n = num(n); return isE(a) || isE(n) || a < 1 || n < 0 ? E('#VALUE!') : s.slice(a - 1, a - 1 + n); }),
  find: E1((q, s, a = 1) => { const i = str(s).indexOf(str(q), num(a) - 1); return i < 0 ? E('#VALUE!') : i + 1; }), substitute: S1((s, a, b) => (str(a) === '' ? s : s.split(str(a)).join(str(b)))), text: E1((v, f) => (typeof v === 'number' ? (str(f) === '0' ? String(Math.round(v)) : str(v)) : str(v))),
  regexmatch: E1((s, r) => (typeof s === 'number' ? E('#VALUE!') : rx(str(r)).test(str(s)))), regexreplace: E1((s, r, b) => str(s).replace(rx(str(r), 'g'), str(b))),
  regexextract: E1((s, r) => { if (typeof s === 'number') return E('#VALUE!'); const m = rx(str(r)).exec(str(s)); return !m ? E('#N/A') : m.length > 1 ? m[1] ?? '' : m[0]; }),
  isnumber: el(v => typeof v === 'number'), iserror: el(v => isE(v)), isna: el(v => isE(v) && v.e === '#N/A'), not: E1(v => { const b = bool(v); return isE(b) ? b : !b; }),
  concatenate: (...xs) => { let t = ''; for (const v of xs.flatMap(flat)) { if (isE(v)) return v; t += str(v); } return t; }, image: s => (isE(one(s)) ? one(s) : `[image ${str(one(s))}]`),
  textjoin: (d, skip, ...xs) => { const o = []; for (const v of xs.flatMap(flat)) { if (isE(v)) return v; const s = str(v); if (s !== '' || !bool(one(skip))) o.push(s); } return o.join(str(one(d))); },
  countifs: (...z) => { const P = []; for (let i = 0; i + 1 < z.length; i += 2) P.push([flat(z[i]), crit(one(z[i + 1]))]); return P[0][0].filter((_, k) => P.every(([l, f]) => f(l[k]))).length; },
  counta: (...xs) => xs.flatMap(flat).filter(v => v !== null).length, countblank: x => flat(x).filter(v => v === null || v === '').length, countif: (x, c) => { const f = crit(one(c)); return flat(x).filter(f).length; }, sumif: (x, c, s = x) => map(k => { const f = crit(k), S = flat(s); return flat(x).reduce((n, v, i) => n + (f(v) && typeof S[i] === 'number' ? S[i] : 0), 0); }, c),
  transpose: x => { x = toArr(x); return new Arr(Array.from({ length: x.w }, (_, j) => x.a.map(r => r[j]))); }, unique: x => new Arr(toArr(x).a.filter((r, i, all) => all.findIndex(q => rowsEq(q, r)) === i)),
  array_constrain: (x, r, c) => new Arr(toArr(x).a.slice(0, num(one(r))).map(q => q.slice(0, num(one(c))))),
  sort: (x, by, asc = true) => { x = toArr(x); if (x.a.flat().find(isE) && x.a.length === 1) return x; const keys = isA(by) ? flat(by) : by === undefined ? x.a.map(r => r[0]) : x.h === 1 && typeof by === 'number' && by > x.w ? [by] : x.a.map(r => r[num(by) - 1]), up = bool(one(asc)); return new Arr(x.a.map((r, i) => [r, keys[i], i]).sort((a, b) => { const p = a[1] === null || a[1] === '', q = b[1] === null || b[1] === ''; if (p !== q) return p ? 1 : -1; return (isE(a[1]) || isE(b[1]) ? 0 : cmp(a[1], b[1])) * (up ? 1 : -1) || a[2] - b[2]; }).map(q => q[0])); },
  split: E1((s, d, each = true, cut = true) => { s = str(s); if (s === '') return E('#VALUE!'); const parts = bool(each) ? s.split(new RegExp('[' + str(d).replace(/[\]\\^-]/g, '\\$&') + ']')) : s.split(str(d)); return { split: (bool(cut) ? parts.filter(q => q !== '') : parts).map(auto) }; }),
  filter: (x, ...cs) => { if (isE(x)) return x; x = toArr(x); let bad = null; const C = cs.map(c => { if (isE(c)) { bad = c; return []; } return toArr(c); }); if (bad) return bad; const byCol = C.length && C[0].h === 1 && x.h !== 1 ? true : C[0].h === 1 && C[0].w === x.w && x.w > 1, L = byCol ? x.w : x.h, F = C.map(flat); if (F.some(f => f.length !== L)) return E('#N/A', 'ขนาดไม่เท่ากัน'); const keep = Array.from({ length: L }, (_, i) => F.every(f => { const b = bool(f[i]); return b === true; })); if (!keep.some(Boolean)) return E('#N/A', 'filter ว่าง'); return new Arr(byCol ? x.a.map(r => r.filter((_, j) => keep[j])) : x.a.filter((_, i) => keep[i])); },
  vlookup: (k, x, c, near = true) => map((q, j) => { if (isE(q)) return q; if (q === null) return E('#N/A'); const w = typeof q === 'string' && /[*?]/.test(q) ? wild(q) : null, r = toArr(x).a.find(r => !isE(r[0]) && r[0] !== null && (w ? typeof r[0] === 'string' && w.test(r[0]) : rank(r[0]) === rank(q) && cmp(r[0], q) === 0)); if (bool(near)) return E('#N/A', 'ไม่รองรับการค้นแบบใกล้เคียง'); return r ? (j > r.length ? E('#REF!') : r[j - 1]) : E('#N/A'); }, k, c),
};
/** ผลของ split เป็นหลายช่อง: ต่อเป็นแถว */
const spread = v => { const has = q => q && typeof q === 'object' && q.split; if (has(v)) return new Arr([v.split]); if (isA(v) && v.a.flat().some(has)) { const rows = v.a.map(r => r.flatMap(q => (has(q) ? q.split : [q]))), w = Math.max(...rows.map(r => r.length)); return new Arr(rows.map(r => [...r, ...Array(w - r.length).fill('')])); } return v; };

export class Book {
  constructor(json) {
    const j = json.content || json, ids = {}; this.tabs = {}; this.names = {}; this.eff = {};
    for (const s of j.sheets) { const t = s.properties.title; ids[s.properties.sheetId] = t; const g = s.properties.gridProperties, T = this.tabs[t] = { rows: g.rowCount, cols: g.columnCount, v: new Map(), f: new Map() }; for (const d of s.data || []) (d.rowData || []).forEach((row, i) => (row.values || []).forEach((v, k) => { const a = colS((d.startColumn || 0) + k + 1) + ((d.startRow || 0) + i + 1), u = v.userEnteredValue; if (v.effectiveValue) this.eff[t + '!' + a] = v.effectiveValue.errorValue ? '#' : Object.values(v.effectiveValue)[0]; if (!u) return; if ('formulaValue' in u) T.f.set(a, u.formulaValue); else T.v.set(a, Object.values(u)[0]); })); }
    for (const n of j.namedRanges || []) { const r = n.range; this.names[n.name.toLowerCase()] = { k: 'ref', tab: ids[r.sheetId || 0], c1: (r.startColumnIndex || 0) + 1, r1: (r.startRowIndex || 0) + 1, c2: r.endColumnIndex, r2: r.endRowIndex, cell: r.endColumnIndex - (r.startColumnIndex || 0) === 1 && r.endRowIndex - (r.startRowIndex || 0) === 1 }; }
    this.ast = new Map(); this.base = this.tabs; this.anchors = {}; this.reset(); this.findAnchors();
  }
  reset() { this.memo = new Map(); this.busy = new Map(); this.low = Infinity; this.rng = new Map(); this.circ = 0; }
  /** ใส่ค่าในช่อง (null = ล้าง) ช่องที่มีสูตรไม่ทับ ยกเว้น force */
  set(cell, v, force) { const i = cell.indexOf('!'), T = this.tabs[cell.slice(0, i)], a = cell.slice(i + 1); if (T.f.has(a) && !force) return false; if (force && typeof v === 'string' && v.startsWith('=')) { T.f.set(a, v); T.v.delete(a); } else { if (force) T.f.delete(a); if (v === null || v === '') T.v.delete(a); else T.v.set(a, v); } this.reset(); return true; }
  clone() { const b = Object.create(Book.prototype); Object.assign(b, this); b.tabs = Object.fromEntries(Object.entries(this.tabs).map(([t, T]) => [t, { ...T, v: new Map(T.v), f: new Map(T.f) }])); b.reset(); return b; }
  /** ช่องที่ผลของสูตรล้นไปช่องข้าง ๆ: ดูจากหน้าตาสูตร */
  findAnchors() { for (const [t, T] of Object.entries(this.tabs)) this.anchors[t] = [...T.f].filter(([, f]) => /^=\s*(array_?|arrayformula|filter|transpose|unique|sort|iferror\((array_constrain|transpose|filter|split)|if\(.{0,40}(array_constrain))/i.test(f)).map(([a]) => { const m = /^([A-Z]+)(\d+)$/.exec(a); const c = colN(m[1]), r = +m[2], full = (c, r) => { const k = colS(c) + r; return T.f.has(k) || T.v.has(k); }; let h = 1, w = 1; while (h < 230 && r + h <= T.rows && !full(c, r + h)) h++; while (w < 45 && c + w <= T.cols && !full(c + w, r)) w++; return { a, c, r, h, w }; }); }
  raw(t, c, r) { const T = this.tabs[t]; if (!T) return E('#REF!'); const a = colS(c) + r, k = t + '!' + a; if (T.v.has(a) || T.f.has(a)) { const v = T.v.has(a) ? T.v.get(a) : one(this.full(t, a)); return t === 'Attack Info' && (c === 20 || c === 40) && r > 6 && (v === 1 || v === 0) ? (v ? '◉' : '〇') : v; } /* สองคอลัมน์นี้แสดงเป็นวงกลม */ if (this.memo.has(k)) return this.memo.get(k);
    let out = null; const n0 = this.circ; for (const q of this.anchors[t] || []) if (q.r <= r && q.c <= c && (q.r < r || q.c < c) && r - q.r < q.h && c - q.c < q.w) { if (this.busy.has(t + '!' + q.a)) { this.circ++; this.low = Math.min(this.low, this.busy.get(t + '!' + q.a)); continue; } const v = this.full(t, q.a); if (isA(v) && r - q.r < v.h && c - q.c < v.w) { out = v.a[r - q.r][c - q.c]; break; } } if (this.circ === n0) this.memo.set(k, out); return out; }
  full(t, a) { const k = t + '!' + a; if (this.memo.has(k)) return this.memo.get(k); if (this.busy.has(k)) { this.circ++; this.low = Math.min(this.low, this.busy.get(k)); return E('#CIRC', k); } /* ช่วงใหญ่ที่คลุมช่องซึ่งกำลังคิดอยู่ */ const d = this.busy.size, was = this.low; this.low = Infinity; this.busy.set(k, d); let v, taint = false; try { const f = this.tabs[t].f.get(a); if (!this.ast.has(f)) this.ast.set(f, parse(f.slice(1))); v = this.ev(this.ast.get(f), t, {}); } finally { this.busy.delete(k); taint = this.low < d; this.low = Math.min(was, taint ? this.low : Infinity); } if (!taint) this.memo.set(k, v); return v; } // ค่าที่คิดระหว่างวนอยู่ไม่จำไว้
  ref(x, t) { t = x.tab || t; if (x.cell) return this.raw(t, x.c1, x.r1); const T = this.tabs[t], r2 = x.r2 || T?.rows, k = `${t}|${x.c1}|${x.r1}|${x.c2}|${r2}`; if (this.rng.has(k)) return this.rng.get(k); const n0 = this.circ, v = new Arr(Array.from({ length: r2 - x.r1 + 1 }, (_, i) => Array.from({ length: x.c2 - x.c1 + 1 }, (_, j) => this.raw(t, x.c1 + j, x.r1 + i)))); if (this.circ === n0) this.rng.set(k, v); return v; }
  ev(x, t, env) {
    switch (x.k) {
      case 'lit': return x.v; case 'ref': return this.ref(x, t); case 'neg': return map(v => { const n = num(v); return isE(n) ? n : x.s === '-' ? -n : v; }, this.ev(x.x, t, env)); case 'op': return map((a, b) => op1(x.o, a, b), this.ev(x.l, t, env), this.ev(x.r, t, env));
      case 'name': if (x.v in env) return env[x.v]; if (this.names[x.v]) return this.ref(this.names[x.v], t); return E('#NAME?', x.v);
      case 'arr': { const out = []; for (const row of x.rows) { const parts = row.map(q => toArr(this.ev(q, t, env))), h = Math.max(...parts.map(q => q.h)); for (let i = 0; i < h; i++) out.push(parts.flatMap(q => q.a[i] || Array(q.w).fill(E('#N/A')))); } return new Arr(out); }
      case 'fn': return this.call(x, t, env);
    }
  }
  call(x, t, env) {
    const v = q => this.ev(q, t, env), { f, a } = x;
    if (f === 'if') { const c = v(a[0]); if (!isA(c)) { const b = bool(c); return isE(b) ? b : b ? v(a[1]) : a[2] ? v(a[2]) : false; } return map((q, y, z) => { const b = bool(q); return isE(b) ? b : b ? y : z; }, c, v(a[1]), a[2] ? v(a[2]) : false); }
    if (f === 'iferror') { const c = v(a[0]); if (!isA(c)) return isE(c) ? (a[1] ? v(a[1]) : null) : c; const alt = a[1] ? v(a[1]) : null; return map((q, y) => (isE(q) ? y : q), c, isA(alt) && alt.h === 1 && alt.w === 1 ? one(alt) : alt); }
    if (f === 'and' || f === 'or') { let hit = f === 'and'; for (const q of a.map(v)) for (const z of flat(q)) { if (isA(q) && (z === null || z === '')) continue; const b = bool(z); if (isE(b)) return b; if (f === 'and') hit = hit && b; else hit = hit || b; } return hit; }
    if (f === 'choose') { const i = num(one(v(a[0]))); return isE(i) ? i : i < 1 || i >= a.length ? E('#NUM!') : v(a[i]); }
    if (f === 'let') { const e = { ...env }; for (let i = 0; i + 1 < a.length; i += 2) e[a[i].v] = this.ev(a[i + 1], t, e); return this.ev(a.at(-1), t, e); }
    if (f === 'arrayformula') return v(a[0]);
    if (f === 'indirect') return map(q => { if (isE(q)) return q; const n = this.names[str(q).toLowerCase()]; return n ? this.ref(n, t) : E('#REF!', q); }, v(a[0]));
    if (f === 'vlookup' && a[1].k === 'ref' && !a[1].cell) { const c = num(one(v(a[2]))), r = a[1], col = i => ({ ...r, c1: r.c1 + i - 1, c2: r.c1 + i - 1 }); if (isE(c)) return c; const K = this.ref(col(1), t); return FN.vlookup(v(a[0]), new Arr(c === 1 ? K.a : K.a.map((q, i) => [q[0], this.ref(col(c), t).a[i][0]])), c === 1 ? 1 : 2, a[3] ? v(a[3]) : true); }
    if (!FN[f]) throw new Error('ยังไม่มีฟังก์ชัน ' + f); return spread(FN[f](...a.map(v)));
  }
  /** ค่าที่แสดง: ตัวเลข ข้อความ หรือ '#...' ถ้า error */
  get(cell) { const i = cell.indexOf('!'), m = /^([A-Z]+)(\d+)$/.exec(cell.slice(i + 1)), v = this.raw(cell.slice(0, i), colN(m[1]), +m[2]); return isE(v) ? '#' : v; }
  /** แถวแบบเดียวกับ values.get ของ Google ใช้กับ parseSheet ได้ */
  grid(t, cols, rows) { return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => { const v = this.raw(t, c + 1, r + 1); return isE(v) ? v.e : v ?? ''; })); }
}
export const isError = isE;
