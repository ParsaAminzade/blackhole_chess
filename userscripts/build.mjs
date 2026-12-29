// node userscripts/build.mjs  →  همه‌ی فایل‌های src را در یک فایلِ قابل نصب می‌گذارد
import fs from "fs";
const dir = new URL("./src/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, dir), "utf8").replace(/\r\n/g, "\n").trim();
const parts = [
  ["قوانین شطرنج", "1-rules.js"], ["هسته", "2-core.js"],
  ["افزونه: ظاهر", "addons/theme.js"], ["افزونه: مهره‌ها", "addons/pieces.js"], ["افزونه: سرنخ", "addons/hint.js"],
  ["افزونه: افکت‌ها", "addons/effects.js"], ["افزونه: صداها", "addons/sounds.js"],
  ["پنل افزونه‌ها", "3-panel.js"], ["شروع", "4-start.js"],
];
// موتور و صداها داخلِ خودِ اسکریپت می‌روند تا چیزی از سایت گرفته نشود
const plain = (f) => read(f).replace(/^import .*$/gm, "").replace(/^export .*$/gm, "");
const engine = "'use strict';\n" + plain("engine/style-engine.js") + "\n" + plain("engine/style-worker.js");
const sound = (name) => "data:audio/ogg;base64," + fs.readFileSync(new URL(`../public/sounds/${name}.ogg`, import.meta.url)).toString("base64");
const data = `const STYLE_ENGINE = ${JSON.stringify(engine)};\nconst SOUNDS = ${JSON.stringify(Object.fromEntries(["capture", "check", "mate"].map((n) => [n, sound(n)])))};`;
// فایلِ chess-events همان‌طور که هست می‌آید؛ window.chessEvents آن فقط داخلِ همین اسکریپت است.
// تنها تغییر: چون تمپرمانکی اینجا جدا از صفحه اجرا می‌شود، board.game باید از خودِ صفحه خوانده شود.
const events = read("chess-events.js").replace(/^\/\/ ==UserScript==[\s\S]*?==\/UserScript==\n+/, "").replace(/\bboard\.game\b/g, "(board.wrappedJSObject ?? board).game");
if (!events.includes("window.chessEvents =")) throw new Error("chess-events.js ناشناخته است");
// سایت‌های غیرمجاز: از فایلِ خصوصی خوانده می‌شود و فقط هشِ اسم‌ها در اسکریپت می‌آید
const list = new URL("./blocked-sites.txt", import.meta.url);
if (!fs.existsSync(list)) throw new Error("userscripts/blocked-sites.txt نیست؛ بدونِ آن اسکریپت ساخته نمی‌شود.");
const sites = fs.readFileSync(list, "utf8").split(/\r?\n/).map((s) => s.trim().toLowerCase()).filter((s) => s && !s.startsWith("#"))
  .map((s) => s.replace(/^https?:\/\//, "").replace(/[/:?#].*$/, "").replace(/^www\./, ""));
for (const s of sites) if (!/^[^\s.]+(\.[^\s.]+)+$/.test(s)) throw new Error("این خط اسمِ سایت نیست: " + s);
const siteMark = new Function(read("0-block.js") + "\nreturn siteMark;")();
const block = read("0-block.js").replace("const BLOCKED = [];", `const BLOCKED = ${JSON.stringify(sites.map(siteMark).sort())};`);
console.log("سایت‌های غیرمجاز:", sites.length);
const line = "═".repeat(60);
const toc = parts.map(([name, f], i) => `//  ${i + 1}. ${name}  (src/${f})`).join("\n");
const body = parts.map(([name, f], i) => `// ${line}\n//  ${i + 1}. ${name}\n// ${line}\n${read(f)}`).join("\n\n");
fs.writeFileSync(new URL("./blackhole-fx.user.js", import.meta.url),
  `${read("header.txt")}\n\n// این فایل با build.mjs ساخته می‌شود. بخش‌ها:\n${toc}\n\n(() => {\n'use strict';\n${block}\n\n${read("0-find.js")}\n\nwhenBoard((OURS) => {\n// ${line}\n//  موتورِ سرنخ و صداها (از src/engine و public/sounds)\n// ${line}\n${data}\n\n// ${line}\n//  معماری chess-events (src/chess-events.js)، برای تخته‌های دیگر\n// ${line}\nconst startChessEvents = (window) => {\n${events}\n};\n\n${body}\n});\n})();\n`);
