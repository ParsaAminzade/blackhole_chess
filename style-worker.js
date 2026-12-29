// سرنخ با موتورِ «سبکِ خودتان»، در یک رشته‌ی جدا تا صفحه گیر نکند.
// بهترین حرکت‌های نزدیک به هم را پیدا می‌کند و از بینشان آنی را برمی‌دارد که به سبکِ شما می‌خورد.
// خطای عمدی، شوخی و مکثِ ربات اینجا نیست، چون سرنخ باید حرکتِ درست باشد.
import { createEngine, START, chooseMove, observe, readOpponent, openingMove, sqName, mFrom, mTo, mPromo } from "./style-engine.js";

const FULL = { maxDepth: 30, timeMs: 1500, noise: 0, trapMs: 1500 };
const LITE = { maxDepth: 30, timeMs: 700, noise: 0, trapMs: 700 };
const steady = () => 0.5;   // بدونِ شانس: برای یک وضعیت همیشه یک جواب

let next = null;
const seen = new Map();     // حرکت‌های بازی تا اینجا → لغزشِ حریف در آخرین حرکتش

self.onmessage = ({ data }) => {
  if (next) self.postMessage({ id: next.id, move: null });   // فقط آخرین درخواست مهم است
  next = data;
  setTimeout(run);
};

function run() {
  const job = next;
  next = null;
  if (!job) return;
  try { answer(job); } catch (err) { self.postMessage({ id: job.id, error: String(err) }); }
}

// وقتی برد روشن است چند حرکت امتیازِ برابر دارند و موتور ممکن است کار را عقب بیندازد (مثلاً وزیر کردنِ سرباز).
// پس آنی را برمی‌داریم که زودتر سود می‌دهد، به شرطی که با نگاهِ عمیق‌تر هم خوب بماند.
function finish(e, { best, score }) {
  if (score > 29800) return best;   // مات
  e.forget();   // وگرنه جوابِ جست‌وجوی عمیق را یادش می‌ماند
  const soon = e.candidates({ timeMs: 200, maxDepth: 4 }).lines[0].move;
  if (soon === best) return best;
  const value = e.timed(400, () => {
    e.make(soon);
    const v = -e.search(7, -32000, 32000, 1, false);
    e.unmake();
    return v;
  });
  return value !== undefined && value >= score - 50 ? soon : best;
}

function answer({ id, fen, uci, lite }) {
  const e = createEngine(fen || START);
  const moves = uci.map((text) => {
    const m = e.legalMoves().find((x) => sqName(mFrom(x)) + sqName(mTo(x)) + (mPromo(x) ? " nbrq"[mPromo(x) - 1] : "") === text);
    if (!m) throw new Error("unknown move " + text);
    e.make(m);
    return m;
  });
  if (!e.legalMoves().length) return void self.postMessage({ id, move: null });

  const keyAt = (n) => (fen || "") + "|" + uci.slice(0, n).join(" ");
  const slips = [];
  for (let n = moves.length - 2; n > 0; n -= 2) if (seen.get(keyAt(n))) slips.push(seen.get(keyAt(n)));

  let m = e.full <= 6 && openingMove(e, steady);
  if (!m) {
    const pick = chooseMove(e, { level: 7, limits: lite ? LITE : FULL, lastMove: moves.at(-2) || 0, reading: readOpponent(slips), random: steady });
    m = pick.score > 400 ? finish(e, pick) : pick.move;
  }
  self.postMessage({ id, move: { from: sqName(mFrom(m)), to: sqName(mTo(m)), promotion: mPromo(m) ? " nbrq"[mPromo(m) - 1] : undefined } });

  // بعد از جواب دادن، آخرین حرکتِ حریف را می‌سنجد تا سرنخ‌های بعدی به ضعفِ او بخورد
  if (moves.length <= 6 || seen.has(keyAt(moves.length))) return;
  e.unmake();
  seen.set(keyAt(moves.length), observe(e, moves.at(-1)));
}
