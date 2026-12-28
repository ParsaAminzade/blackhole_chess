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
const line = "═".repeat(60);
const toc = parts.map(([name, f], i) => `//  ${i + 1}. ${name}  (src/${f})`).join("\n");
const body = parts.map(([name, f], i) => `// ${line}\n//  ${i + 1}. ${name}\n// ${line}\n${read(f)}`).join("\n\n");
fs.writeFileSync(new URL("./blackhole-fx.user.js", import.meta.url),
  `${read("header.txt")}\n\n// این فایل با build.mjs ساخته می‌شود. بخش‌ها:\n${toc}\n\n(() => {\n'use strict';\nif (window.chessEvents) return;\n\n${body}\n})();\n`);
