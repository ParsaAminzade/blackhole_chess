// کشِ ساده برای اینکه بازی با ربات بدونِ اینترنت هم باز شود.
// همیشه اول از شبکه می‌گیرد (تا نسخه‌ی تازه بیاید) و فقط وقتی شبکه نیست از کش می‌خواند.

const CACHE = "eh-v39";
const ENGINE = "eh-engine-1";   // Stockfish؛ با نسخه‌های تازه‌ی بازی پاک نمی‌شود
const FILES = [
  "./", "./style.css", "./app.js", "./bots.js", "./bot-engine.js", "./bot-worker.js",
  "./export-format.js", "./vendor/chess.js", "./hint-engine.js", "./worker.js",
  "./analysis/", "./analysis/analysis.css", "./analysis/analysis.js", "./analysis/pieces.js", "./fonts/AbarFaNum-VF.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));   // منتظر می‌ماند تا کاربر دکمه‌ی به‌روزرسانی را بزند
});

self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ENGINE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.includes("/blackhole-offline")) return;   // فایلِ دانلودی است، نه صفحه‌ی بازی
  if (url.pathname.includes("/vendor/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(url.pathname.includes("/stockfish/") ? ENGINE : CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // هر صفحه یک نسخه در کش دارد، بدونِ توجه به ?… آخرِ آدرس
  const page = e.request.mode !== "navigate" ? null : url.pathname.includes("/analysis") ? "./analysis/" : "./";
  e.respondWith(
    fetch(e.request, { cache: "no-store" })   // همیشه از سرور بپرس که نسخه‌ی تازه‌ای هست یا نه
      .then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(page || e.request, copy));
        }
        return res;
      })
      .catch(async () => {
        if (page && url.pathname.endsWith("/analysis")) return Response.redirect(url.pathname + "/" + url.search);
        return (await caches.match(page || e.request)) || Response.error();
      })
  );
});
