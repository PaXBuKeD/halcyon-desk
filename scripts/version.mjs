// เพิ่มเลขรุ่นของทุกไฟล์พร้อมกัน: node scripts/version.mjs
import fs from 'node:fs';
const root = new URL('../', import.meta.url), n = +/\?v=(\d+)/.exec(fs.readFileSync(new URL('index.html', root), 'utf8'))[1] + 1;
for (const f of ['index.html', 'js/restview.js']) { const u = new URL(f, root); fs.writeFileSync(u, fs.readFileSync(u, 'utf8').replace(/\?v=\d+/g, '?v=' + n)); }
console.log('รุ่น ' + n);
