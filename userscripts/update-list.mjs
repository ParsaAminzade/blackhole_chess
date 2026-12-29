// فهرستِ سایت‌های غیرمجاز را باز می‌کند؛ بعد از بستنش، اسکریپت را می‌سازد و روی گیت‌هاب می‌گذارد.
// با دوبار کلیک روی update-list.cmd اجرا می‌شود.
import fs from "fs";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const root = here("../");
const quiet = process.argv.includes("--quiet");   // بدونِ پنجره، برای تست
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error((r.stderr || r.error?.message || r.stdout).trim());
  return r.stdout.trimEnd();
};
const tell = (text, icon = "Information") => {
  if (quiet) return console.log(`[${icon}] ${text}`);
  const code = `Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show('${text.replaceAll("'", "''")}', 'Blackhole Chess', 'OK', '${icon}', 'Button1', 'RtlReading, RightAlign')`;
  spawnSync("powershell", ["-NoProfile", "-STA", "-EncodedCommand", Buffer.from(code, "utf16le").toString("base64")]);
};
const build = () => {
  const r = spawnSync(process.execPath, [here("build.mjs")], { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error(/^Error: (.*)$/m.exec(r.stderr)?.[1] ?? r.stderr);
};
const HEADER = here("src/header.txt"), SCRIPT = here("blackhole-fx.user.js");
const marks = () => /const BLOCKED = .*/.exec(fs.readFileSync(SCRIPT, "utf8"))?.[0];
const version = () => /@version\s+(\S+)/.exec(fs.readFileSync(HEADER, "utf8"))[1];

try {
  if (run("git", ["branch", "--show-current"]) !== "main") throw new Error("پروژه روی شاخهٔ main نیست.");
  if (run("git", ["diff", "HEAD", "--stat", "--", "userscripts", "public/sounds"])) throw new Error("در پوشهٔ اسکریپت تغییر منتشرنشده‌ای هست. اول باید تکلیف آن روشن شود.");
  if (!quiet) spawnSync("notepad.exe", [here("blocked-sites.txt")]);   // تا بستنِ پنجره صبر می‌کند
  const before = marks();
  build();
  const changed = marks() !== before;
  if (changed) {
    const next = version().replace(/\d+$/, (n) => +n + 1);
    fs.writeFileSync(HEADER, fs.readFileSync(HEADER, "utf8").replace(/(@version\s+)\S+/, (_, a) => a + next));
    build();
    run("git", ["-c", "user.name=ParsaAminzade", "-c", "user.email=ParsaAminzade@users.noreply.github.com", "commit", "-q", "-m", `Userscript ${next}: site list updated`, "--", "userscripts/src/header.txt", "userscripts/blackhole-fx.user.js"]);
  }
  const waiting = run("git", ["rev-list", "--count", "origin/main..main"]) !== "0";   // دفعهٔ قبل شاید اینترنت نبوده
  if (!waiting) tell("فهرست تغییری نکرده بود؛ کاری لازم نیست.");
  else {
    try { run("git", ["push", "-q", "origin", "main"]); }
    catch (err) { throw new Error("نسخهٔ تازه ساخته شد ولی به گیت‌هاب نرسید. اینترنت را بررسی کنید و دوباره همین برنامه را باز کنید.\n\n" + err.message); }
    tell(`نسخهٔ ${version()} منتشر شد.\nتمپرمانکی خودش آن را می‌گیرد.`);
  }
} catch (err) {
  tell(err.message, "Error");
  process.exitCode = 1;
}
