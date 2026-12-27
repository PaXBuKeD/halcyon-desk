// โพสต์ Rebuild ของ Tally ชื่อทุกอย่างผ่าน plain()
const HEAD = '📜 **บันทึกสมาชิก · The Halcyon Society**';
export function rebuildText({ kind, name, rows, gone, note, dm, url }, plain) {
  const who = `**${plain(name) || 'สมาชิก'}**`;
  if (kind === 'send') return `${HEAD}\nคุณ ${who} ยื่นคำขอ Rebuild แล้ว รอ DM ตรวจ\nระหว่างนี้ใช้ stat เดิมไปก่อน\n<${url}>`;
  if (kind === 'return') return `${HEAD}\nคำขอ Rebuild ของคุณ ${who} ถูกส่งกลับให้แก้ อ่านข้อความจาก DM และส่งใหม่ได้ในเว็บ\n<${url}>`;
  const L = [HEAD, `คุณ ${who} ได้ปรับทะเบียนใหม่ (Rebuild) เรียบร้อยแล้ว`, ''], cut = v => plain(v, 300);
  for (const r of (Array.isArray(rows) ? rows : []).slice(0, 14)) if (Array.isArray(r)) L.push(`• ${plain(r[0], 40)}: ${cut(r[1]) || 'ไม่มี'} → **${cut(r[2]) || 'ไม่มี'}**`);
  for (const x of String(note || '').split('\n').map(x => plain(x.replace(/^\s*[-•*]\s*/, ''), 300)).filter(Boolean)) L.push('• ' + x); // แบบ manual: DM พิมพ์เอง บรรทัดละเรื่อง
  if (Array.isArray(gone) && gone.length) L.push('', `ของที่คืนไป: ${gone.slice(0, 30).map(x => plain(x)).join(', ')}`);
  if (dm) L.push('', `ตรวจโดย ${plain(dm)}`);
  const end = '\n\n_Tally บันทึกลงทะเบียนสมาชิกเรียบร้อยแล้ว_'; let t = L.join('\n');
  if (t.length + end.length > 1900) t = t.slice(0, 1840 - end.length).replace(/\n[^\n]*$/, '') + '\n… ดูรายละเอียดที่เหลือใน Sheet';
  return t + end;
}
