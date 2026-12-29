// node offline/build.mjs  →  کلِ بازی با موتور، صداها، افکت‌ها و مهره‌ها در یک فایل: public/blackhole-offline.html
// اول userscripts/build.mjs را اجرا کنید، چون اسکریپت هم داخلِ همین فایل می‌رود.
import fs from "fs";
import { build } from "esbuild";
const root = new URL("../", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), "utf8").replace(/\r\n/g, "\n");
const bundle = async (f) => (await build({
  entryPoints: [f], absWorkingDir: (await import("url")).fileURLToPath(root), bundle: true, minify: true, format: "iife", charset: "utf8", write: false, logLevel: "error",
  define: { "import.meta.url": "document.baseURI" },
})).outputFiles[0].text;
const swap = (text, from, to) => { if (!text.includes(from)) throw new Error("پیدا نشد: " + from); return text.replaceAll(from, () => to); };
const safe = (code) => code.replace(/<\/(script)/gi, "<\\/$1");
const cut = (text, a, b) => { const i = text.indexOf(a), j = text.indexOf(b, i); if (i < 0 || j < 0) throw new Error("پیدا نشد: " + a); return text.slice(0, i) + text.slice(j); };

const font = fs.readFileSync(new URL("public/fonts/AbarFaNum-VF.woff2", root)).toString("base64");
const css = swap(read("public/style.css"), "./fonts/AbarFaNum-VF.woff2", "data:font/woff2;base64," + font) +
  "\nhtml.offline :is(#who, #conn, .offline-hide) { display: none !important; }\n";

let script = read("userscripts/blackhole-fx.user.js");
script = script.slice(script.indexOf("// ==/UserScript==") + 18);
script = swap(script, "auto: 'خودکار', strong: 'قوی (Stockfish)', fast: 'سریع (Stockfish)', ", "");   // Stockfish در این فایل نیست

let html = read("public/index.html");
html = cut(html, '<link rel="preload" href="./fonts/', '<link rel="stylesheet"');
html = swap(html, '<link rel="stylesheet" href="./style.css">',
  `<style>${css}</style>\n<script>(() => {\n${safe(read("offline/shim.js"))}\n${safe(script)}\n})();</script>`);
html = swap(html, '"./#', '"#');
html = swap(html, '<a class="btn ghost small" href="./analysis/">صفحه‌ی تحلیل</a>', '<button type="button" class="btn ghost small" id="addons-open">افزونه‌ها، سرنخ و صداها</button>');
html = cut(html, '<a class="btn ghost small" href="./blackhole-offline.html"', "</div>");
for (const icon of ["i-online", "i-local"]) {
  const from = `<section class="card glass mode">\n        <i class="mode-icon ${icon}"`;
  html = swap(html, from, from.replace("mode\"", "mode offline-hide\""));
}
html = swap(html, "با ۲۰ ربات با سبک‌های مختلف بازی کنید یا دوستتان را به بازی آنلاین دعوت کنید. همه‌ی حرکت‌ها ذخیره می‌شود.", "با ۲۰ ربات با سبک‌های مختلف بازی کنید. این نسخه به اینترنت نیاز ندارد.");
html = swap(html, '<script src="./app.js" type="module"></script>',
  `<script type="text/plain" id="code-bot-worker">${safe(await bundle("public/bot-worker.js"))}</script>\n<script>${safe(await bundle("public/app.js"))}</script>`);
fs.writeFileSync(new URL("public/blackhole-offline.html", root), html);
console.log("blackhole-offline.html", Math.round(html.length / 1024) + " KB");
