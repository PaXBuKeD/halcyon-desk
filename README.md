# Halcyon Desk

เว็บจัดการตัวละครระหว่างเล่นของ The Halcyon Chronicles แยกจาก Character Builder ทั้งหมด

ช่วง Beta: ใช้หรือไม่ใช้ก็ได้ ตัวละครที่ใช้ Sheet รุ่นเก่าเล่นต่อด้วย Sheet เดิมได้ตามปกติ

ตอนนี้ครบทั้ง 5 ขั้นแล้ว: อ่าน Sheet และ Rest, ร้านค้า, อัปเวล, Rebuild และอัปเดต Sheet เก่าเป็น GSheet 2.1

**ใครบันทึกลง Sheet ของตัวละครจริงได้** ตั้งที่ `LIVE` ใน `wrangler.toml`: `"on"` (ตอนนี้) = เจ้าของทุกคนและ DM / `"dm"` = คนที่มี role DM กับตัวละครของตัวเอง / `"off"` = ไม่มีใคร ส่วนไฟล์ที่ชื่อมีคำว่า `TEST` DM เปิดลองได้เสมอจากหน้า "ตรวจระบบ" ในเว็บ DM

- เปิด `?demo` ท้ายลิงก์เพื่อดูด้วยตัวละครสมมติ ไม่ต้องล็อกอิน
- ลิงก์ตรงของตัวละคร: `https://paxbuked.github.io/halcyon-desk/#/c/<ID ของ thread>`

**ห้ามใส่รหัสลับลงในไฟล์ใด ๆ ของ repo นี้**

---

## ส่วน A: สร้างบัญชีบอทของ Google (ทำครั้งเดียว ประมาณ 10 นาที)

ใช้ Google account ของคุณเอง ไม่ต้องผูกบัตรเครดิต ชื่อปุ่มบนหน้าจริงอาจเปลี่ยนไปบ้าง

1. เปิด https://console.cloud.google.com/projectcreate ตั้งชื่อ `halcyon-desk` แล้วกด **Create** ดูแถบบนสุดให้แน่ใจว่าเลือกโปรเจกต์นี้อยู่
2. เปิดใช้ 2 อย่าง กดลิงก์แล้วกด **Enable**
   - https://console.cloud.google.com/apis/library/sheets.googleapis.com
   - https://console.cloud.google.com/apis/library/drive.googleapis.com
3. เปิด https://console.cloud.google.com/iam-admin/serviceaccounts กด **Create service account** ตั้งชื่อ `tally` แล้วกด **Create and continue** ขั้นที่ถามเรื่อง Role ให้**ข้ามไป ไม่ต้องเลือก** แล้วกด **Done**
4. กดที่อีเมลของบัญชีที่เพิ่งสร้าง (ลงท้ายด้วย `.iam.gserviceaccount.com`) → แท็บ **Keys** → **Add key** → **Create new key** → **JSON** → **Create** เครื่องจะดาวน์โหลดไฟล์ .json มา 1 ไฟล์
5. ไฟล์นี้คือกุญแจ ใครได้ไปจะแก้ Sheet ทุกไฟล์ที่แชร์ให้บอทได้ **ห้ามส่งในแชท Discord หรือ GitHub**

ถ้าข้อ 4 ขึ้นว่า *Service account key creation is disabled* ให้หยุดแล้วแจ้งข้อความนั้น ยังมีทางอื่น

## ส่วน B: Worker (Cloudflare)

1. Workers & Pages → Create → เลือก repo `halcyon-desk` ช่อง Build command **เว้นว่าง** แล้ว Deploy (ถ้าไม่เห็น repo ต้องเพิ่มสิทธิ์ให้แอป Cloudflare ใน GitHub ก่อน) ค่าที่ไม่ลับอยู่ใน `wrangler.toml` แล้ว
2. หน้า Worker → Settings → Variables and Secrets เพิ่มค่าในตาราง ชนิด **Secret**

| ชื่อ | ค่า |
|---|---|
| `DISCORD_CLIENT_SECRET` | ค่าเดียวกับของ Worker `halcyon-bastion` (Cloudflare ไม่แสดงค่าเดิมให้ดู ถ้าไม่ได้จดไว้ ดูข้อควรระวังด้านล่าง) |
| `SESSION_SECRET` | ข้อความสุ่มใหม่ 40 ตัวอักษรขึ้นไป ไม่ต้องใช้ซ้ำกับเว็บอื่น |
| `NOTION_TOKEN` | ค่าเดียวกับ `NOTION_TOKEN` ใน Script properties ของ Tally |
| `GOOGLE_KEY` | เปิดไฟล์ .json จากส่วน A ด้วย Notepad คัดลอก**ทั้งหมด**มาวาง |
| `DISCORD_WEBHOOK` | ลิงก์ Webhook ของ Tally ใน forum ตัวละคร (ตัวเดียวกับที่ Worker "tally" ใช้) ไม่ใส่ = ซื้อขายได้แต่ต้องคัดลอกข้อความไปโพสต์เอง |
| `BOT_TOKEN` | Token ของบอท **Tally** ใช้แก้ Tag ของโพสต์ตัวละคร (ดูหัวข้อ Tag ด้านล่าง) |

**ข้อควรระวัง:** ถ้ากด Reset Secret ใน Discord ค่าเก่าจะใช้ไม่ได้ทันที ต้องนำค่าใหม่ไปใส่ใน Worker `halcyon-bastion` ด้วย ไม่อย่างนั้นเว็บ Bastion จะล็อกอินไม่ได้

3. วาง `GOOGLE_KEY` เสร็จแล้ว ลบไฟล์ .json ออกจากเครื่องได้ ถ้าต้องใช้อีกให้สร้างกุญแจใหม่

## ส่วน C: เชื่อมให้ครบ

1. Discord Developer Portal → แอป Tally → OAuth2 → Redirects → เพิ่ม `https://<ลิงก์ Worker>/auth/callback` ของเดิมห้ามลบ
2. GitHub → Settings → Pages → Deploy from a branch → `main` / `(root)`
3. ใส่ลิงก์ Worker ใน `js/config.js` ช่อง `WORKER` (ไม่มี `/` ท้าย)

## ส่วน D: ตรวจว่าใช้ได้

1. เข้าเว็บ ล็อกอินด้วยบัญชีที่มี role Halcyon DM เปิด **ตรวจระบบ** ในเว็บ DM (https://paxbuked.github.io/halcyon-dmtools/system/) ต้องขึ้น ✓ ครบ 4 ข้อ
2. ทำสำเนา Sheet 2.1 สักไฟล์ ตั้งชื่อให้มีคำว่า `TEST` แชร์ให้อีเมลของบอทเป็น Editor
3. วางลิงก์ในช่อง **ทดสอบเขียน** ถ้าขึ้น ✓ แปลว่าบอทเขียน Sheet ได้จริง

---

## สำหรับแก้โค้ด
- ตำแหน่งช่องใน Sheet: `js/sheet21.js` ที่เดียว / แยกรุ่นด้วยข้อความในช่อง `v2.1!AR59` แก้หรือลบข้อความนั้นในต้นฉบับไม่ได้
- `writeCells` ใน `worker/google.js` อ่านค่าปัจจุบันก่อนเขียนทุกครั้ง ถ้าค่าไม่ตรงกับที่หน้าเว็บเห็น หรือช่องนั้นเป็นสูตร จะไม่เขียนเลยสักช่อง
- กฎ Rest: `js/rest.js` หน้าจอ: `js/restview.js` ช่องที่ Rest แตะได้อยู่ที่ `REST` ใน `worker/worker.js`
- อัปเวล: `js/levelup.js` อ่าน Sheet กลับเป็นข้อมูลตัวละครแล้วคิดช่องที่ต่าง / `js/levelasks.js` สิ่งที่ต้องเลือก / `js/levelview.js` หน้าจอ / `js/leveltext.js` โพสต์ของ Tally / ช่องที่เขียนได้อยู่ที่ `LEVEL` ใน `worker/worker.js`
- จำที่เลือกค้างไว้: `js/draft.js` เก็บใน localStorage 14 วัน ใช้ได้เมื่อ Sheet ยังเหมือนเดิม (อัปเวล, Rest, ร้านค้า)
- ประวัติและย้อนกลับ: `worker/history.js` (ตาราง `desk_log` ใน D1) `js/historyview.js` จดทุกการบันทึกผ่านเว็บ ย้อนได้เฉพาะครั้งล่าสุดและเมื่อทุกช่องยังไม่ถูกแก้ต่อ
- สรุปปาร์ตี้ของ DM: `#/party` `js/partyview.js` อ่านตัวละ 1 คำขอผ่าน `/party?ids=`
- ล็อกอิน: DM อยู่ได้ 1 วัน (`DM_DAYS` ใน `worker/auth.js`) ผู้เล่น 7 วัน มีผลกับทุกเว็บที่ใช้ Worker นี้
- แท็บ Avrae: `js/counters.js` หาความสามารถที่ใช้ได้จำกัดครั้งจากข้อความในหนังสือ (ข้อที่อ่านไม่ได้อยู่ใน `TABLE`, `POOL`, `FIX`) / `js/ccview.js` หน้าจอ เห็นเฉพาะเจ้าของตัวละครและ DM (`seesCC` ใน `js/app.js`) / `avrae/hcc.txt` โค้ดของคำสั่ง `!hcc` แก้แล้วต้องวางใหม่ใน Avrae เอง / เทสต์ `node tests/counters.mjs`
- ร้านค้า: `js/trade.js` คิดราคา เงิน และช่องที่เขียน ใช้ร่วมกันทั้งเว็บและ Worker / `js/shopview.js` หน้าจอ / `worker/discord.js` โพสต์
- Feat Crafter ลด 20% (`priced` ใน `js/trade.js`) กติกาเดียวกับ Character Builder และไม่ลดของที่ร้านรับซื้อคืนเต็มราคา (Trade Good, อัญมณี) กันซื้อแล้วขายคืนได้กำไร
- ราคา: `js/prices.js` สร้างด้วย `node scripts/prices.mjs` รันใหม่เมื่อ R04 หรือรายชื่อ Spell ของแคมเปญเปลี่ยน
- stat block ของ companion (Primal Companion, Vestige Companion, Primal Spirit): `js/statblock.js` ดึงจากไฟล์ bestiary เพราะไม่มีในข้อความของ Subclass
- หน้าต่างเลือก: `js/picker.js` (หน้าจอ) และ `js/items.js` (ตัวกรองกับคำอธิบายของแต่ละชนิด)
- เพิ่มไฟล์ใหม่ใน `js/` ต้องเพิ่มใน importmap ของ `index.html` ด้วย และรัน `node scripts/version.mjs` ทุกครั้งก่อนอัป
- `js/rules/` คัดลอกมาจาก Character Builder ห้ามแก้ด้วยมือ (ยกเว้น `config.js`) แก้กฎหรือ `campaign.json` ฝั่ง Builder แล้วรัน `node scripts/sync_rules.mjs <โฟลเดอร์ Builder>`
- Spell ที่ได้จาก Feature และเตรียมไว้ตลอดดูจากพื้นเทา #d9d9d9 ที่ Character Builder ลงไว้ ถ้าผู้เล่นเปลี่ยนสีช่องเอง เว็บจะนับเป็น Spell ที่เตรียมเอง
- ทดสอบกฎกับข้อมูลหนังสือจริง: `node tests/rules.mjs` (ต้องต่ออินเทอร์เน็ต)
- ทดสอบอัปเดต Sheet เก่า: `node tests/oldsheets.mjs [รอบ] [เลขสุ่ม]` ตัวละครสุ่มในรูปของรุ่น 3 แท็บ เขียนลงแท็บใหม่แล้วอ่านกลับต้องได้ตัวเดิม
- ทดสอบอัปเวล: `node tests/levels.mjs [รอบ] [เลขสุ่ม] [Class]` สุ่มตัวละครทุก Subclass ไล่ Level 1–20 รันทุกครั้งที่ซิงก์กฎจาก Builder
- ทดสอบกับ Google Sheets จริง: ล็อกอินบนเว็บด้วยบัญชี DM แล้วพิมพ์ใน Console `(await import('./tests/live.mjs')).run('ID ของไฟล์ TEST', { list: { per: 2, multi: 4, seed: 1 } })` ระบบจะเขียนตัวละครสุ่มลงไฟล์ TEST แล้วลองอัปเวล Rest และซื้อขายจริง เทียบกับกฎและสูตรใน Sheet ผลอยู่ใน `out` ของไฟล์เดียวกัน **ข้อมูลเดิมในไฟล์ TEST จะถูกแทนที่**
- เปิดคำอธิบายของทุกตัวเลือกว่าครบไหม: `AUDIT=1 node tests/levels.mjs 1 3 Wizard`
- ทดสอบระบบหลังบ้าน: `node tests/run.mjs` (Node 22 ขึ้นไป) / เปิดดูในเครื่อง: `python3 -m http.server` แล้วเข้า `http://localhost:8000`

## สูตรใน Sheet ของผู้เล่น
- ทุกครั้งที่บันทึก (Rest, ร้านค้า, อัปเวล) Worker เทียบเลขรุ่นสูตรที่จดไว้ในไฟล์ Sheet ก่อน ตรงกัน = ข้าม ไม่ตรง = อัปเดตช่องที่ยังเป็นสูตรรุ่นเก่าที่รู้จัก ช่องที่ผู้เล่นแก้เองไม่แตะ
- **แก้สูตรในต้นฉบับ GSheet 2.1 แล้วต้องรัน** `node scripts/formulas.mjs ไฟล์.json` แล้ว push (ไฟล์ = spreadsheets.get ของต้นฉบับ พร้อม userEnteredValue ทุกแท็บ) ไม่รัน = Sheet ผู้เล่นยังไม่ได้สูตรใหม่

## ลิงก์บนการ์ดหัวโพสต์
Worker ใส่ลิงก์เว็บนี้ในการ์ดของตัวละครทุกใบ ไม่ว่า Sheet รุ่นไหน ตรวจทุก 10 นาที (`CARD_LINKS = "on"` ใน wrangler.toml) การ์ดที่ผู้เล่นกดอัปเดตจะได้ลิงก์กลับมาในรอบถัดไป ปิดได้ด้วย "off"

## เว็บ DM (repo halcyon-dmtools)
คิว Rebuild, หน้าตรวจ และหน้าตรวจระบบ ย้ายไปที่ https://paxbuked.github.io/halcyon-dmtools/ แล้ว ลิงก์เดิม `#/rebuilds` และ `#/setup` พาไปเอง
เว็บ DM โหลดโมดูลจาก repo นี้ตรง ๆ ห้ามเปลี่ยนชื่อไฟล์หรือ export เหล่านี้โดยไม่แก้ฝั่งนั้น: `api.js` (call, MSG), `sheet21.js` (sheetId), `restview.js` (rules), `rebuildview.js` (queueView, rebuildView), `cardview.js` (cardLook), `trade.js` (plain), `rebuildtext.js` (rebuildText), `postbox.js` (postBox) และ importmap ใน `index.html`

## Rebuild 2 ทาง
- **แบบ manual (ทางหลัก):** ผู้เล่นเปิด Ticket DM ตรวจแล้วกดบันทึกที่ `rebuild/#/new` ในเว็บ DM → `POST /rebuilds` (`manualRebuild` ใน worker/worker.js) จดแถวสถานะ "ผ่าน" ในฐานข้อมูลคำขอ Rebuild แก้การ์ดกับทะเบียน และให้ Tally โพสต์ ไม่เขียน Sheet
- **ในเว็บ (Beta):** แท็บ Rebuild ของ Desk ส่งคำขอ DM กดผ่านแล้ว Tally เขียนลง Sheet
- ทั้งสองทางนับสิทธิ์เดือนละ 1 ครั้งรวมกัน

## การ์ดบนหัวโพสต์ของตัวละคร
- ชื่อลิงก์บนหัวโพสต์อยู่ที่ `editLine` ใน worker/discord.js แก้แล้วการ์ดเดิมทุกใบเปลี่ยนตามเองในรอบตรวจทุก 10 นาที
- แก้ไขหัวโพสต์และลิงก์ Sheet (เดิมชื่อ "อัปเดตการ์ด"): `#/c/<thread>/card` เจ้าของหรือ DM เท่านั้น / เปิดโพสต์ให้ตัวละครใหม่: เว็บ DM หน้า `post/` เฉพาะ role DM ทั้งสองงานอยู่ใน `worker/card.js` ไม่ผ่าน Apps Script แล้ว
- **ห้ามลบหรือเปลี่ยน webhook ของ forum ตัวละคร** Discord ให้แก้การ์ดได้เฉพาะ webhook ตัวที่โพสต์การ์ดนั้น เปลี่ยนแล้วการ์ดเดิมทุกใบจะแก้ไม่ได้
- กันบันทึกพร้อมกัน: `locked` ใน `worker/history.js` (ตาราง desk_lock) ทำทีละคนต่อ Sheet / เรียก Google และ Notion ผ่าน `worker/net.js` มีเวลาจำกัดและลองใหม่เมื่อสะดุด / เขียนแล้ว Google ตอบ 5xx อ่านกลับก่อนบอกว่าไม่สำเร็จ
- วาดหน้าใหม่ด้วย `swap` ใน `js/redraw.js` แก้เฉพาะส่วนที่ต่าง โฟกัสและคลิกไม่หลุด ใช้กับกล่องที่ดักเหตุการณ์ที่ตัวกล่องเท่านั้น / `call` ใน `js/api.js` เลิกรอเมื่ออ่านเกิน 60 วินาทีหรือบันทึกเกิน 150 วินาที และแจ้งแท็บอื่นด้วย localStorage `hd_saved`

## Tag ของโพสต์ในฟอรัมตัวละคร
- ทุก 10 นาที `worker/tags.js` เทียบ Class และ Level ในทะเบียน Notion กับ Tag ของทุกโพสต์ แล้วให้บอท Tally (`worker/tagbot.js`) แก้ให้ตรง เพราะ webhook แก้ Tag ของโพสต์เดิมไม่ได้
- ต้องมี Secret `BOT_TOKEN` = Token ของแอป **Tally** (Token ของบอทตัวอื่นระบบไม่รับ) และบอทต้องมีสิทธิ์ View Channel, Read Message History, Manage Threads ในฟอรัมตัวละคร
- ชั่วคราว: ถ้า Tally ยังไม่พร้อม น้อง Dude (Worker `session-signup` ช่อง `ForumTags` ผ่าน binding `DUDE`) ทำแทน ห้ามลบช่องนั้นก่อนเอา binding ออก ไม่อย่างนั้น Worker นี้ deploy ไม่ผ่าน
- ใครแก้รอบล่าสุด: `GET /tags` ของ Worker ส่วนหน้าตรวจระบบในเว็บ DM บอกว่า Tally พร้อมหรือยัง
- แตะแค่ Tag Tier กับ Class ไม่ใส่ Retire ให้ เกิน 5 Tag ตัด Class ที่ Level น้อยสุดออก แก้ไม่เกิน 8 โพสต์ต่อรอบ Tag เดิมจดไว้ในตาราง `desk_tags` ของ D1 `halcyon-bastion` (ก่อนย้ายมา Tally อยู่ใน `tag_log` ของ D1 `session-signup`)
- ปิดหรือดูอย่างเดียว: `FORUM_TAGS` ใน wrangler.toml / ทดสอบ: `node tests/tags.mjs`
