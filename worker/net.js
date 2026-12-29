// เรียกบริการนอก (Google, Notion) แบบมีเวลาจำกัด และลองใหม่เมื่อสะดุดชั่วคราว
const wait = ms => new Promise(f => setTimeout(f, ms));
/** read = อ่านอย่างเดียว ลองใหม่ได้ทุกกรณี / ไม่ใช่ read = ลองใหม่เฉพาะ 429 (ยังไม่ได้ทำคำขอ) เพราะกรณีอื่นอาจเขียนไปแล้ว
 *  ไม่ตอบหรือเกินเวลา = คืน Response 504 ให้คนเรียกจัดการทางเดียวกับ 5xx */
export async function ask(url, init = {}, { read = false, again = [500, 1500], ms = read ? 25e3 : 60e3 } = {}) {
  for (let n = 0; ; n++) {
    let r; try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) }); } catch (e) { r = new Response(String(e && e.message), { status: 504 }); }
    if (r.ok || n >= again.length || !(r.status === 429 || (read && r.status >= 500))) return r;
    const s = +(r.headers.get('Retry-After') || 0); await wait(s > 0 && s <= 10 ? s * 1000 : again[n]);
  }
}
