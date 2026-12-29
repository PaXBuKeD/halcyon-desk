// โพสต์อัปเวลของ Tally (รูปแบบเดียวกับที่ Character Builder เคยใช้) ชื่อทุกอย่างผ่าน plain() กันแท็กและลิงก์
export function levelText({ name, from, to, level, hpWas, hp, dt, picks }, plain) {
  const L = ['📜 **บันทึกสมาชิก · The Halcyon Society**', `คุณ **${plain(name) || 'สมาชิก'}** ได้เลื่อนขั้นเป็น **Level ${level}**`, `${plain(from)} → **${plain(to)}**`];
  if (Number.isFinite(hp)) L.push(`HP สูงสุด: ${Number.isFinite(hpWas) ? hpWas + ' → ' : ''}**${hp}**`);
  const rows = (Array.isArray(picks) ? picks : []).slice(0, 24).filter(p => Array.isArray(p) && Array.isArray(p[1])).map(([k, v]) => `• ${plain(k, 60)}: ${v.slice(0, 40).map(x => plain(x)).filter(Boolean).join(', ')}`);
  if (rows.length) L.push('', ...rows);
  if (dt) L.push('', `ไล่ Level ให้ทัน (Catching Up): ใช้ ${dt[0] - dt[1]} DT เหลือ **${dt[1]} DT**`);
  const end = '\n\n_Tally บันทึกลงทะเบียนสมาชิกเรียบร้อยแล้ว ขอให้โชคดีในภารกิจครั้งหน้า_'; let t = L.join('\n');
  if (t.length + end.length > 1900) t = t.slice(0, 1840 - end.length).replace(/\n[^\n]*$/, '') + '\n… ดูรายละเอียดที่เหลือใน Sheet';
  return t + end;
}
/** ย้อนกลับการซื้อขายหรืออัปเวล r = แถวใน desk_log */
export function undoText(name, r, plain) {
  const L = JSON.parse(r.rows).slice(0, 12).map(x => `• ${plain(x, 200)}`), top = `↩️ **บันทึกการแก้ไข · The Halcyon Society**\nคุณ **${plain(name) || 'สมาชิก'}** ได้ยกเลิกรายการ **${plain(r.title)}**`;
  const end = '\n\n_Tally คืนค่าในทะเบียนสมาชิกเรียบร้อยแล้ว_'; while (L.length && [top, ...L].join('\n').length + end.length > 1900) L.pop(); return [top, ...L].join('\n') + end;
}
