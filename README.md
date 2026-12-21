# Yam7 v4.1.0-pwa (สัตตเลขลักษณากาล) — คู่มือติดตั้ง PWA ล้วน

## 1. ติดตั้งใหม่แบบ PWA เต็มรูปแบบ (`Yam7_v4.1.0-pwa_Full.zip`)
1. แตกไฟล์ทั้งหมด (`index.html`, `host.js`, `yam7.js`, `sw.js`, `version.json`, `manifest.webmanifest`, และไอคอน `.png` 4 ไฟล์) วางไว้ในโฟลเดอร์โฮสต์ (เช่น GitHub Pages / Vercel / Cloudflare Pages) แยกโฟลเดอร์จาก Satta7 (เช่น `/yam7/`)
2. เปิดลิงก์ผ่าน Safari (iOS) หรือ Chrome (Android/Desktop) แล้วกด **Add to Home Screen / Install App**
3. ทำงานออฟไลน์ได้ 100% แยกคลังข้อมูล (`yam7_vault_v1`) และแคช (`yam7-4.1.0-pwa`) ขาดจาก Satta7

## 2. อัปเดตชุด 4 ไฟล์ (`Yam7_v4.1.0-pwa_Update_4Files.zip`)
วางทับเฉพาะ 4 ไฟล์หลัก (`yam7.js`, `host.js`, `sw.js`, `version.json`) เมื่อเปิดแอปจะมีแถบแจ้งเตือน **"มีรุ่นใหม่ของ Yam7 · อัปเดต"** ขึ้นให้อัตโนมัติ โดยข้อมูลตั้งค่า คีย์ AI วันเกิด และสมุดบันทึกผลจับยามใน `yam7_vault_v1` จะถูกสำรองและกู้คืนให้ครบถ้วน
