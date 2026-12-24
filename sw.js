// Yam7 service worker (V5.6.2-r26 Pure PWA): ใช้งานออฟไลน์ได้ 100% · ดึงไฟล์แอปจากเน็ตก่อนถ้ามีเน็ต ถ้าไม่มีใช้ของที่เก็บไว้
// แยกแคชขาดจาก Satta7: ลบเฉพาะแคชที่ขึ้นต้นด้วย "yam7-"
const CACHE = "yam7-5.6.2-r26";
const FILES = [
  "./", "index.html", "host.js", "yam7.js", "version.json", "manifest.webmanifest",
  "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.indexOf("yam7-") === 0 && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      // ไม่เก็บคำขอที่มี ?t= / ?u= (เช็กรุ่น/รีโหลด) กันแคชโตไม่หยุด
      if (res && res.ok && !new URL(r.url).search) {
        const cp = res.clone();
        caches.open(CACHE).then(c => c.put(r, cp));
      }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("index.html")))
  );
});
