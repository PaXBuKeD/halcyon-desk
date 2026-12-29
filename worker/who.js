// NPC และองค์กรที่เขียนอยู่ในเนื้อหน้า Notion (ไม่มีฐานข้อมูลของตัวเอง) สำหรับสมุดบันทึก DM / อ่านอย่างเดียว ข้อความมาจาก Notion ทั้งหมด ในไฟล์นี้มีแค่ชื่อ
// 1) ดินแดน: รายการในหัวข้อ "กลุ่มอำนาจ" ขึ้นเองทุกชื่อ เพิ่มใน Notion แล้วขึ้นตาม  2) หน้าอื่นเขียนไม่เป็นรูปแบบเดียวกัน จึงระบุชื่อไว้ใน LIST
export const PAGES = { W02_1: '429924cae7f881e0bac7d1553071d9f7', W02_2: '429924cae7f881cc83a0cfb0ea2beb7b', W02_4: '429924cae7f88154ab7efdef51d266a2', W04: '429924cae7f8814ca13bd2264615de6e', W05: '654924cae7f88272ac4081c37bff4474', W07: '429924cae7f881ea8de3e90992eafeb7' };
export const REV = 'r2 '; // เพิ่มเลขเมื่อแก้ LIST หรือวิธีตัดข้อความ ไม่อย่างนั้นเว็บยังใช้รายการที่ประกอบไว้เดิม
const L = s => '42a924cae7f8' + s, AUTO = L('8133831ff4605e948d32'), { W02_1, W02_2, W02_4, W04, W05, W07 } = PAGES;
const VAL = L('8163a1c3c75e2db04387'), PEL = L('81d8928fd83ed2b9fb3a'), SKA = L('810185e3cc8e6a32fd94'), ZHO = L('81cc8c20cd1619cd4232'), HAN = L('81d7ad52d5c8e81153c9'), MED = L('81389c12cbf3a0761a51'), KHE = L('815eabfcc52e00a4a92a'), ALZ = L('81d29af1ebbd22288e7e'), XIU = L('814c9729fa4c50371dcf'), NOV = L('81b9bdb1daa6227e7ca8');
const N = 'NPC', F = 'Faction', O = 'Organization';
// [รหัสใน ref ห้ามเปลี่ยน, ชื่อ, คำอ่าน, Tag, หน้าที่อ่าน (หน้าหลักก่อน), ดินแดนที่เชื่อม, คำที่ใช้หาในหน้า]
const LIST = [
  ['andrei-kald', 'Andrei Kald', 'อันเดรย์ คาลด์', N, [W07], AUTO], ['ingrid-askeldottir', 'Ingrid Askeldottir', 'อิงกริด อัสเคลด็อตตีร์', N, [W07], AUTO], ['tally', 'Tally', 'แทลลี', N, [W07], AUTO], ['praline', 'Praline', 'พราลีน', N, [W07], AUTO],
  ['ivy-vyner', 'Ivy Vyner', 'ไอวี่ ไวเนอร์', N, [W07], AUTO], ['ice-rose', 'Ice Rose', 'ไอซ์ โรส', N, [W07], AUTO], ['aramoth', 'Aramoth', 'อาราโมธ', N, [W07], ''],
  ['louis-alexander-sterling', 'Louis Alexander Sterling', 'หลุยส์ อเล็กซานเดอร์ สเตอร์ลิง', N, [W04, W05], NOV], ['lucasia-burn', 'Lucasia Burn', 'ลูคาเซีย เบิร์น', N, [W05, W07], AUTO], ['jonathan-vyner', 'Jonathan Vyner', 'โจนาธาน ไวเนอร์', N, [W05, W07], AUTO],
  ['the-harbinger', 'The Harbinger', 'เดอะ ฮาร์บิงเจอร์', N, [W04, W02_4, W07], NOV], ['acraelya', 'Acraelya', 'อาเครเลีย', N, [W04, W05, W02_4, W07], NOV], ['queen-titania', 'Queen Titania', 'ควีน ไททาเนีย', N, [W02_4], ''], ['king-oberon', 'King Oberon', 'คิง โอเบรอน', N, [W02_4], ''],
  ['the-halcyon-society', 'The Halcyon Society', 'เดอะ ฮาลซีออน โซไซตี้', O, [W07, W05], AUTO, ['ข้อมูลสมาคมโดยย่อ', 'The Halcyon Society']], ['the-directorate', 'The Directorate', 'คณะผู้บริหารสมาคม', O, [W07], AUTO, ['คณะผู้บริหารและผู้ลงทุน', 'The Directorate']],
  ['burn', 'Burn', 'เบิร์น', O, [W05, W07], AUTO, ['Burn (เบิร์น)', 'บริษัท Burn']], ['vyner-industry', 'Vyner Industry', 'ไวเนอร์ อินดัสทรี', O, [W05, W07], AUTO], ['meridian-rail', 'Meridian Rail', 'เมอริเดียน เรล', O, [W05, W07], AUTO], ['the-sunroad-consortium', 'The Sunroad Consortium', 'เดอะ ซันโรด คอนซอร์เทียม', O, [W05, W07], AUTO],
  ['deck-wardens', 'Deck Wardens', 'ตำรวจป้อม', O, [W05], AUTO, ['Deck Wardens', 'ตำรวจป้อม']], ['collegium-of-artifice', 'Collegium of Artifice', 'วิทยาลัยช่างกลเวท', O, [W05], AUTO], ['furnace-workers-union', 'สหภาพคนงานเตาหลอม', '', O, [W05], AUTO, ['สหภาพคนงาน', 'ที่ทำการสหภาพ']],
  ['federal-government', 'รัฐบาลกลาง', '', F, [W05, W07], AUTO], ['trade-bloc', 'กลุ่มการค้าและบริษัทใหญ่', '', F, [W05], AUTO], ['underworld', 'องค์กรใต้ดิน', '', F, [W05], AUTO], ['religious-bloc', 'กลุ่มศาสนา', '', F, [W05], AUTO],
  ['council-of-governors', 'The Council of Governors', 'สภาผู้ว่าการ', O, [W04, W05], NOV, ['Council of Governors', 'สภาผู้ว่าการ']], ['peoples-assembly', "The People's Assembly", 'สภาราษฎร', O, [W04, W05], NOV, ["People's Assembly", 'สภาราษฎร']], ['the-high-bench', 'The High Bench', 'ศาลสูง', O, [W04, W05], NOV, ['High Bench', 'ศาลสูง']],
  ['cult-of-yig', 'ลัทธิอสรพิษแห่ง Yig', '', F, [W02_4], ''], ['mist-worshippers', 'ผู้บูชาม่านหมอก', '', F, [W02_4], ''], ['black-iron-pact', 'ผู้ถือสัญญาเหล็กดำ', '', F, [W02_4], ''], ['sky-scar-listeners', 'ผู้ฟังรอยแผลบนฟ้า', '', F, [W02_4], ''],
  ['the-radiant-church', 'The Radiant Church', 'ศาสนจักรสุริยประภัสสร', O, [W02_1, VAL, W05], VAL, ['ศาสนจักรสุริยประภัสสร', 'Radiant Church', 'Radiant Clergy']], ['the-hesperian-concord', 'The Hesperian Concord', '', O, [W02_1, W05], PEL], ['the-unbound-lotus', 'The Unbound Lotus', 'บัวไร้พันธนาการ', O, [W02_2, W05], L('818995e2fb1ebcf14d66')],
  ['high-peers-council', 'The High Peers Council', '', O, [VAL], VAL, ['High Peers']], ['academy-of-aethelgard', 'The Grand Academy of Aethelgard', '', O, [VAL], VAL, ['Academy of Aethelgard']], ['high-maritime-senate', 'The High Maritime Senate', '', O, [PEL], PEL, ['Maritime Senate']], ['the-great-lyceum', 'The Great Lyceum', '', O, [PEL], PEL, ['Great Lyceum']],
  ['all-fjord-assembly', 'The All-Fjord Assembly', '', O, [SKA], SKA, ['All-Fjord Assembly']], ['jianghu', 'Jianghu', '', F, [ZHO], ZHO], ['hall-of-worthies', 'Hall of Worthies', '', O, [HAN], HAN], ['royal-priest-council', 'สภาปุโรหิตหลวง', '', O, [MED], MED],
  ['embalmer-priests', 'Embalmer-Priests', '', O, [KHE], KHE, ['Embalmer-Priests']], ['the-grand-diwan', 'The Grand Diwan', '', O, [ALZ], ALZ, ['Grand Diwan']], ['house-of-golden-wisdom', 'House of Golden Wisdom', '', O, [ALZ], ALZ], ['triple-alliance', 'The Triple Alliance', '', F, [XIU], XIU, ['Triple Alliance', 'พันธมิตรสามนคร']], ['jaguar-eagle-orders', 'Jaguar & Eagle Orders', '', O, [XIU], XIU, ['Jaguar', 'Eagle']], ['calendar-priests', 'Calendar Priests', '', O, [XIU], XIU, ['Calendar Priests']],
].map(([key, title, th, tag, from, land, find]) => ({ key, title, th, tag, from, land, find: find || [title] }));

/* ---------- หน้า Notion -> บรรทัดเรียงตามลำดับ [ชนิด, ข้อความ, รหัสบล็อกของภาพ] ---------- */
// h = หัวข้อ, li = รายการ, p = ย่อหน้า, i = ภาพ / ตัวหนาเก็บเป็น **…** ให้หน้าเว็บแสดงเหมือนเดิม
const rich = l => { let s = '', on = false; for (const t of l || []) { const b = !!t.annotations?.bold && !!t.plain_text.trim(), x = t.plain_text; if (b !== on && (b || x.trim())) { s = b ? s + '**' : s.replace(/(\s*)$/, '**$1'); on = b; } s += x; } return (on ? s.replace(/(\s*)$/, '**$1') : s).replace(/\s*\n\s*/g, ' ').trim(); };
const plain = s => s.replace(/\*\*/g, '');
export async function readPage(get, id) {
  const out = []; let left = 40;
  const kids = async b => { const l = []; let c = ''; do { if (left-- <= 0) { console.error('who: หน้าใหญ่เกินโควตา ' + id); break; } const j = await get(`blocks/${b}/children?page_size=100${c ? '&start_cursor=' + c : ''}`); l.push(...j.results); c = j.has_more ? j.next_cursor : ''; } while (c); return l; };
  const walk = async l => { for (const b of l) {
    const v = b[b.type] || {}, t = rich(v.rich_text);
    if (/^heading_/.test(b.type)) { out.push(['h', plain(t)]); continue; } // หัวข้อแบบพับไม่เปิดอ่าน (เมนูและตารางราคา)
    if (b.type === 'image') { out.push(['i', '', b.id.replace(/-/g, '')]); continue; }
    if (b.type === 'table') { const [head, ...rows] = (await kids(b.id)).map(r => (r.table_row?.cells || []).map(rich)); if (head) for (const r of v.has_column_header ? rows : [head, ...rows]) out.push(['li', `**${plain(r[0] || '')}**` + r.slice(1).map((c, i) => (c ? ` · ${v.has_column_header ? plain(head[i + 1]) + ': ' : ''}${c}` : '')).join('')]); continue; }
    if (['column_list', 'column', 'synced_block'].includes(b.type)) { await walk(await kids(b.id)); continue; }
    if (!['paragraph', 'bulleted_list_item', 'numbered_list_item', 'callout', 'quote'].includes(b.type)) continue;
    if (t && !(t.includes('◀') && t.includes('หน้าแรก'))) out.push([/list_item/.test(b.type) ? 'li' : 'p', t]);
    if (b.has_children) await walk(await kids(b.id));
  } };
  await walk(await kids(id)); return out;
}

/* ---------- บรรทัด -> รายการ ---------- */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), hits = find => new RegExp(find.map(f => (/^[A-Za-z]/.test(f) ? '(?<![A-Za-z])' : '') + esc(f) + (/[A-Za-z]$/.test(f) ? '(?![A-Za-z])' : '')).join('|'));
const lead = s => /^\*\*(.+?)\*\*/.exec(s)?.[1] || '', head = s => lead(s).split(/:/)[0];
/** ข้อความที่พูดถึงชื่อนี้: ทั้งหัวข้อที่ตั้งตามชื่อ, บรรทัดที่ขึ้นต้นด้วยชื่อ และอีกไม่เกิน more บรรทัดที่เอ่ยถึง */
function cut(lines, find, more) {
  const re = hits(find), own = lines.map(() => false); let on = false, img = '';
  lines.forEach(([k, t, b], i) => { if (k === 'h') on = re.test(t); else if (on && k === 'i') img = img || b; else if (k !== 'i' && (on || re.test(head(t)))) own[i] = true; });
  if (own.some(Boolean)) more = Math.min(more, 2);
  const out = lines.filter(([k, t], i) => own[i] || (k !== 'h' && k !== 'i' && re.test(t) && more-- > 0)), main = x => own[lines.indexOf(x)] || re.exec(plain(x[1]))?.index === 0;
  out.sort((a, b) => main(b) - main(a)); // หัวข้อของตัวเองและบรรทัดที่ขึ้นต้นด้วยชื่อมาก่อนบรรทัดที่แค่เอ่ยถึง
  return { img, text: out.map(([k, t]) => (k === 'li' ? '- ' : '\n') + t + (k === 'li' ? '' : '\n')).join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}
const NAME = /^(?:(ผู้ว่าการ|นายพล|หัวหน้า|แก๊ง)\s*)?([A-Z][A-Za-z'’&. -]*[A-Za-z])\s*(?:\((.+)\))?$/;
export const slug = n => n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** ชื่อในหัวข้อ "กลุ่มอำนาจ" ของหน้าดินแดน บรรทัดเดียวมีสองชื่อได้ ("A (ก) และ B (ข)") */
export function powers(lines) {
  let on = false; const out = [];
  for (const [k, t] of lines) { if (k === 'h') on = t.includes('กลุ่มอำนาจ'); else if (on && k === 'li') { const l = head(t).split(/\s+และ\s+/).map(s => NAME.exec(s.trim())); if (l.every(Boolean)) for (const m of l) out.push({ key: slug(m[2]), title: m[2], th: m[3] || '', tag: /^แก๊ง/.test(m[1] || m[3] || '') ? F : m[1] ? N : O }); } }
  return out;
}
/** pages = Map(รหัสหน้า -> { title, land, lines, ver }) land = เป็นหน้าดินแดน */
export function people(pages) {
  const all = LIST.map(x => ({ ...x })), have = new Set(all.map(x => x.key)), lands = [...pages].filter(([, p]) => p.land).map(([id]) => id);
  for (const id of lands) for (const x of powers(pages.get(id).lines)) if (x.key && !have.has(x.key)) { have.add(x.key); all.push({ ...x, land: id, from: [id, ...lands.filter(y => y !== id)], find: [x.title.replace(/^The /, '')], auto: true }); }
  return all.map(x => {
    const got = x.from.filter(id => pages.has(id)).map((id, i) => ({ id, p: pages.get(id), ...cut(pages.get(id).lines, x.find, x.auto ? (i ? 1 : 2) : 3) })).filter(g => g.text || g.img); if (!got.length) return null;
    const pic = got.find(g => g.img), links = [...new Set([x.land, ...(x.auto ? got.map(g => g.id) : [])])].filter(id => id && (pages.get(id)?.land ?? true)), body = got.map((g, i) => (i ? `## ${g.p.title}\n` : '') + g.text).join('\n\n');
    return { ref: 'e:' + x.key, id: got[0].id, title: x.title, th: x.th, tag: x.tag, sub: pages.get(x.land)?.title || '', body: body.length > 9000 ? body.slice(0, body.lastIndexOf('\n', 9000)) + '\n…' : body, facts: [], links: links.map(id => 'n:' + id), ...(pic ? { pic: { page: pic.id, block: pic.img, ver: pic.p.ver } } : {}) };
  }).filter(Boolean);
}
