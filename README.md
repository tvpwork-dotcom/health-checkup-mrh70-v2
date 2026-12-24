# Dashboard กำกับติดตาม HEALTH CHECKUP 2570 อำเภอแม่สะเรียง Version2

พัฒนาโดย กลุ่มงานประกันสุขภาพและยุทธศาสตร์ โรงพยาบาลแม่สะเรียง

ทำใหม่เฉพาะหน้าเว็บ ใช้ Google Sheets, หลังบ้าน และ `public-summary.json` ชุดเดียวกับ Dashboard จังหวัด

| โฟลเดอร์ | คืออะไร |
| --- | --- |
| `docs/` | หน้าเว็บ (GitHub Pages) และ `data/target.json` (ยอดรวมประชากรเป้าหมาย) |
| `shared/` | สูตรคำนวณ `core.js` (สำเนาจาก repo จังหวัด) และ `calc.js` |
| `tools/` | คัดลอกสูตร สร้างไฟล์เป้าหมาย และสร้างไฟล์ดูตัวอย่าง |
| `tests/` | ชุดทดสอบ |
| `docs-th/` | คู่มือ |

คู่มือ: [วิธีคิดและการอัปเดตเป้าหมาย](docs-th/01-วิธีคิดและเป้าหมาย.md) · [การเผยแพร่และโดเมน](docs-th/02-เผยแพร่และโดเมน.md)

เว็บ: https://health-checkup-mrh70-v2.datamindsets.net

```
npm install
npm test
npm run test:ui
```
