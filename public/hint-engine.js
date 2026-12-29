// موتورهای سرنخ. همه روی دستگاهِ خودِ کاربر حساب می‌کنند و بدونِ اینترنت هم کار می‌کنند.
//   auto    Stockfish؛ اگر آماده نبود، موتورِ ساده
//   strong  Stockfish با فکرِ بیشتر
//   fast    Stockfish با فکرِ کمتر
//   style   «سبکِ خودتان»؛ موتورش داخلِ خودِ اسکریپت است، نه روی سایت
//   simple  موتورِ ساده‌ی خودمان؛ دانلودِ جدا ندارد
// اگر مدلِ انتخابی جواب ندهد، موتورِ ساده جواب می‌دهد.
import { openWorker, hasInline } from "./worker.js";
const at = (path) => new URL(path, import.meta.url);
const SF_JS = "./vendor/stockfish/stockfish-19-lite-single.js";
const SF_WASM = "./vendor/stockfish/stockfish-19-lite-single.wasm";
const TIME = { auto: 1500, strong: 4000, fast: 300 };
const OWN = { style: "style-worker", simple: "bot-worker" };   // موتورهای خودمان
const WAIT = 4000;   // اگر Stockfish تا این زمان بالا نیامد، این بار موتورِ ساده جواب می‌دهد

export const hintModel = () => {
  const m = document.documentElement.dataset.hintModel;
  if (m === "style" && !hasInline(OWN.style)) return "auto";
  return OWN[m] || TIME[m] ? m : "auto";
};

/* ── Stockfish ── */
let sf = null, sfReady = null, sfJob = null, sfSkip = 0;
function bootStockfish() {
  if (sfReady) return sfReady;
  sfReady = new Promise((ready, fail) => {
    const w = sf = new Worker(at(SF_JS));
    const dead = () => {
      clearTimeout(boot);
      w.terminate();
      sf = null;
      sfSkip = 0;
      const err = new Error("no stockfish");
      fail(err);
      sfJob?.reject(err);
      sfJob = null;
    };
    const boot = setTimeout(dead, 20000);
    w.onerror = dead;
    w.onmessage = (e) => {
      const line = String(e.data);
      if (line === "uciok") w.postMessage("isready");
      else if (line === "readyok") { clearTimeout(boot); ready(); }
      else if (line.startsWith("bestmove")) {
        if (sfSkip > 0) return void sfSkip--;
        const m = line.split(" ")[1] || "";
        const job = sfJob;
        sfJob = null;
        job?.resolve(/^[a-h][1-8][a-h][1-8]/.test(m) ? { from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] || undefined } : null);
      }
    };
    w.postMessage("uci");
  });
  sfReady.catch(() => {});
  return sfReady;
}
addEventListener("online", () => { if (!sf) sfReady = null; });   // با برگشتنِ اینترنت دوباره امتحان شود

async function askStockfish({ fen, uci }, time) {
  await Promise.race([bootStockfish(), new Promise((_, no) => setTimeout(() => no(new Error("slow")), WAIT))]);
  return new Promise((resolve, reject) => {
    if (sfJob) { sf.postMessage("stop"); sfSkip++; sfJob.reject(new Error("superseded")); }   // سرنخِ قبلی دیگر لازم نیست
    sfJob = { resolve, reject };
    sf.postMessage((fen ? "position fen " + fen : "position startpos") + (uci.length ? " moves " + uci.join(" ") : ""));
    sf.postMessage("go movetime " + time);
  });
}

/* ── موتورهای خودمان ── */
const running = {};
let seq = 0;
function askOwn(name, { fen, uci, sans }, lite) {
  const own = running[name] ??= { worker: openWorker(OWN[name]), waiting: new Map() };
  const { worker, waiting } = own;
  worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.move || null); waiting.delete(data.id); };
  worker.onerror = () => { delete running[name]; for (const f of waiting.values()) f(null); waiting.clear(); };
  return new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, resolve);
    worker.postMessage({ id, botId: "hint", uci, sans, lite, fen: fen || null });
  });
}

// pos: { fen: وضعیتِ شروع یا null, uci: ["e2e4", …], sans: ["e4", …] } → { from, to, promotion } یا null
let turn = 0;
export async function bestMove(pos, lite = false) {
  const mine = ++turn, model = hintModel();
  if (model === "style") {
    const move = await askOwn("style", pos, lite);
    if (move || mine !== turn) return move;
  } else if (model !== "simple") {
    try { return await askStockfish(pos, model === "auto" && lite ? 700 : TIME[model]); }
    catch { if (mine !== turn) return null; }
  }
  return askOwn("simple", pos, lite);
}

// فایل‌های Stockfish را از قبل در حافظه‌ی مرورگر می‌گذارد تا بی‌اینترنت هم باشد (حدود ۱٫۹ مگابایت، یک بار)
export function prepareOffline() {
  if (OWN[hintModel()] || !navigator.onLine || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then(() => { for (const f of [SF_JS, SF_WASM]) fetch(at(f)).catch(() => {}); });
}
