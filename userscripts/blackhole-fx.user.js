// ==UserScript==
// @name         Blackhole Chess FX
// @namespace    blackhole-chess
// @version      6.1.0
// @description  صدا، افکت و مهره‌های خودمان روی هر تخته‌ای که chess-events می‌شناسد. سرنخ فقط در بازی خودمان.
// @match        *://*/*
// @run-at       document-start
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @updateURL    https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/userscripts/blackhole-fx.user.js
// @downloadURL  https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/userscripts/blackhole-fx.user.js
// ==/UserScript==

// این فایل با build.mjs ساخته می‌شود. بخش‌ها:
//  1. قوانین شطرنج  (src/1-rules.js)
//  2. هسته  (src/2-core.js)
//  3. افزونه: ظاهر  (src/addons/theme.js)
//  4. افزونه: مهره‌ها  (src/addons/pieces.js)
//  5. افزونه: سرنخ  (src/addons/hint.js)
//  6. افزونه: افکت‌ها  (src/addons/effects.js)
//  7. افزونه: صداها  (src/addons/sounds.js)
//  8. پنل افزونه‌ها  (src/3-panel.js)
//  9. شروع  (src/4-start.js)

(() => {
'use strict';
// سایت‌های غیرمجاز: اسکریپت آنجا اصلاً روشن نمی‌شود.
// اسمشان اینجا نیست، فقط اثرِ یک‌طرفه‌شان. build.mjs فهرست را از فایلِ خصوصیِ blocked-sites.txt می‌سازد.
const BLOCKED = ["14on0mz1xeziep","15mea8yzohul0","187qliy1c7dngg","1a6gb1bw0z3qe","1ehg4qq6f9mk3","1kgmq45mxu0iz","1nfd4c8156i685","1nvqzcctkwapt","1oykf7r1reyan3","1r21v6t1pr5t2p","1ulxea21dopx4v","6z549qyma3he","nlt6wehml1my","qlfd0116nzcci"];
const siteMark = (name) => {
  let a = 0x9e3779b9, b = 0x243f6a88;
  for (let round = 0; round < 3000; round++) {   // تکرار، حدس زدنِ انبوه را کند می‌کند
    for (let i = 0; i < name.length; i++) {
      const c = name.charCodeAt(i) + round;
      a = Math.imul(a ^ c, 0x85ebca6b); a ^= a >>> 13;
      b = Math.imul(b ^ c ^ a, 0xc2b2ae35); b ^= b >>> 16;
    }
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
const siteBlocked = (host) => {   // زیردامنه‌ها هم حساب‌اند: www.example.com ← example.com
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  return parts.some((_, i) => i < parts.length - 1 && BLOCKED.includes(siteMark(parts.slice(i).join('.'))));
};

// تخته را از روی ساختارش می‌شناسد، نه از روی آدرس. اگر تخته‌ای نباشد هیچ کاری نمی‌کند.
//   run(true)   سایتِ خودمان: <div id="board" data-chess-game>
//   run(false)  هر تخته‌ای که در PROFILES فایلِ chess-events.js آمده
const BOARDS = 'wc-chess-board, cg-board, .board-b72b1, #board, .chess-board';   // فقط برای بیدار شدن؛ تشخیصِ اصلی با chess-events.js است
const whenBoard = (run) => {
  let started = false;
  const go = (ours) => {
    if (started) return;
    started = true;
    if (siteBlocked(location.hostname)) return;
    // نسخه‌ی آفلاین همین اسکریپت را داخلِ خودش دارد؛ دو بار اجرا نشود
    if (typeof BUILT_IN === 'undefined' && document.documentElement.classList.contains('offline')) return;
    run(ours);
  };
  const ours = () => document.getElementById('board')?.hasAttribute('data-chess-game');
  const look = () => {
    if (document.querySelector(BOARDS)) go(false);
    else setTimeout(look, 1500);   // بعضی سایت‌ها تخته را دیرتر می‌سازند
  };
  if (ours()) return go(true);
  if (document.readyState !== 'loading') return look();
  const watch = new MutationObserver(() => { if (ours()) { watch.disconnect(); go(true); } });
  watch.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => { watch.disconnect(); if (!started) look(); }, { once: true });
};

whenBoard((OURS) => {
// ════════════════════════════════════════════════════════════
//  موتورِ سرنخ و صداها (از src/engine و public/sounds)
// ════════════════════════════════════════════════════════════
const STYLE_ENGINE = "'use strict';\n// موتورِ «سبکِ خودتان»: قوانین، جست‌وجو، تله و خواندنِ حریف. متنِ اصلیِ ربات بدونِ تغییر است؛ فقط خطِ آخر (export) اضافه شده.\n// Chess rules + search. No dependencies; runs in Node, a page or a worker.\n// Board is 0x88: square = rank * 16 + file, a1 = 0. Pieces: 1..6 = P N B R Q K, +8 for black.\n// Move = from | to << 7 | promotion << 14 | flag << 17 (flag: 1 en passant, 2 castling, 3 double push).\nconst P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;\nconst MATE = 30000;\nconst INF = 32000;\nconst VALUE = [0, 100, 320, 330, 500, 900, 0];\nconst KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];\nconst DIAG = [17, 15, -17, -15];\nconst LINE = [16, 1, -16, -1];\nconst ALL = [...DIAG, ...LINE];\nconst START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';\n\nconst mFrom = (m) => m & 127;\nconst mTo = (m) => (m >> 7) & 127;\nconst mPromo = (m) => (m >> 14) & 7;\nconst mFlag = (m) => (m >> 17) & 3;\nconst sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);\nconst sqFrom = (n) => (Number(n[1]) - 1) * 16 + n.charCodeAt(0) - 97;\n\n// Piece-square tables, seen from white, first row = rank 8.\nconst PST = [null,\n  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],\n  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],\n  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],\n  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],\n  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],\n  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],\n];\nconst KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];\nconst PASSED = [0, 5, 10, 20, 40, 70, 120, 0];\n\nfunction createEngine(fen = START) {\n  const board = new Uint8Array(128);\n  const kings = [0, 0];\n  let side = 0, castling = 0, ep = -1, half = 0, full = 1, lo = 0, hi = 0;\n  const stack = [];\n\n  // ── hashing ──\n  let seed = 20261229;\n  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };\n  const zLo = new Int32Array(16 * 128), zHi = new Int32Array(16 * 128);\n  for (let i = 0; i < zLo.length; i++) { zLo[i] = rnd(); zHi[i] = rnd(); }\n  const zcLo = Int32Array.from({ length: 16 }, rnd), zcHi = Int32Array.from({ length: 16 }, rnd);\n  const zeLo = Int32Array.from({ length: 128 }, rnd), zeHi = Int32Array.from({ length: 128 }, rnd);\n  const zsLo = rnd(), zsHi = rnd();\n  const flip = (p, s) => { lo ^= zLo[p * 128 + s]; hi ^= zHi[p * 128 + s]; };\n  const put = (p, s) => { board[s] = p; flip(p, s); };\n  const lift = (s) => { flip(board[s], s); board[s] = 0; };\n  const flipState = () => { lo ^= zcLo[castling]; hi ^= zcHi[castling]; if (ep >= 0) { lo ^= zeLo[ep]; hi ^= zeHi[ep]; } };\n\n  function load(text) {\n    const [rows, turn, rights, epName, h, f] = text.trim().split(/\\s+/);\n    board.fill(0); stack.length = 0; lo = 0; hi = 0;\n    rows.split('/').forEach((row, i) => {\n      let s = (7 - i) * 16;\n      for (const c of row) {\n        if (c >= '1' && c <= '8') { s += Number(c); continue; }\n        const type = 'pnbrqk'.indexOf(c.toLowerCase()) + 1;\n        const p = type + (c === c.toLowerCase() ? 8 : 0);\n        put(p, s);\n        if (type === K) kings[p >> 3] = s;\n        s++;\n      }\n    });\n    side = turn === 'b' ? 1 : 0;\n    castling = 0;\n    if (rights) for (const c of rights) castling |= { K: 1, Q: 2, k: 4, q: 8 }[c] || 0;\n    ep = epName && epName !== '-' ? sqFrom(epName) : -1;\n    half = Number(h) || 0; full = Number(f) || 1;\n    flipState();\n    if (side) { lo ^= zsLo; hi ^= zsHi; }\n  }\n\n  function toFen() {\n    const rows = [];\n    for (let r = 7; r >= 0; r--) {\n      let row = '', gap = 0;\n      for (let f = 0; f < 8; f++) {\n        const p = board[r * 16 + f];\n        if (!p) { gap++; continue; }\n        if (gap) { row += gap; gap = 0; }\n        const c = 'pnbrqk'[(p & 7) - 1];\n        row += p > 8 ? c : c.toUpperCase();\n      }\n      rows.push(row + (gap || ''));\n    }\n    const rights = ['K', 'Q', 'k', 'q'].filter((_, i) => castling & (1 << i)).join('') || '-';\n    return `${rows.join('/')} ${side ? 'b' : 'w'} ${rights} ${ep >= 0 ? sqName(ep) : '-'} ${half} ${full}`;\n  }\n\n  // ── rules ──\n  function attacked(s, by) {\n    const c = by * 8;\n    const d = by ? 16 : -16;\n    for (const x of [s + d - 1, s + d + 1]) if (!(x & 0x88) && board[x] === P + c) return true;\n    for (const o of KNIGHT) { const x = s + o; if (!(x & 0x88) && board[x] === N + c) return true; }\n    for (let i = 0; i < 8; i++) {\n      const o = ALL[i];\n      let x = s + o;\n      if (!(x & 0x88) && board[x] === K + c) return true;\n      while (!(x & 0x88)) {\n        const p = board[x];\n        if (p) {\n          if (p === Q + c || p === (i < 4 ? B : R) + c) return true;\n          break;\n        }\n        x += o;\n      }\n    }\n    return false;\n  }\n  const inCheck = () => attacked(kings[side], side ^ 1);\n\n  function generate(capturesOnly) {\n    const out = [];\n    const c = side * 8;\n    const pawnMoves = (from, to, flag) => {\n      const r = to >> 4;\n      if (r === 0 || r === 7) for (const pr of [Q, N, R, B]) out.push(from | to << 7 | pr << 14);\n      else out.push(from | to << 7 | flag << 17);\n    };\n    for (let s = 0; s < 120; s++) {\n      if (s & 0x88) { s += 7; continue; }\n      const p = board[s];\n      if (!p || p >> 3 !== side) continue;\n      const t = p & 7;\n      if (t === P) {\n        const d = side ? -16 : 16;\n        const one = s + d;\n        const last = one >> 4 === 0 || one >> 4 === 7;\n        if (!board[one] && (!capturesOnly || last)) {\n          pawnMoves(s, one, 0);\n          if (s >> 4 === (side ? 6 : 1) && !board[one + d]) pawnMoves(s, one + d, 3);\n        }\n        for (const x of [one - 1, one + 1]) {\n          if (x & 0x88) continue;\n          if (board[x] && board[x] >> 3 !== side) pawnMoves(s, x, 0);\n          else if (x === ep) pawnMoves(s, x, 1);\n        }\n        continue;\n      }\n      const steps = t === N ? KNIGHT : t === B ? DIAG : t === R ? LINE : ALL;\n      for (const o of steps) {\n        let x = s + o;\n        while (!(x & 0x88)) {\n          const target = board[x];\n          if (target) {\n            if (target >> 3 !== side) out.push(s | x << 7);\n            break;\n          }\n          if (!capturesOnly) out.push(s | x << 7);\n          if (t === N || t === K) break;\n          x += o;\n        }\n      }\n      if (t === K && !capturesOnly) {\n        const home = side * 112 + 4;\n        if (s !== home || attacked(home, side ^ 1)) continue;\n        const rights = castling >> (side * 2);\n        if (rights & 1 && board[home + 3] === R + c && !board[home + 1] && !board[home + 2] && !attacked(home + 1, side ^ 1)) out.push(s | (home + 2) << 7 | 2 << 17);\n        if (rights & 2 && board[home - 4] === R + c && !board[home - 1] && !board[home - 2] && !board[home - 3] && !attacked(home - 1, side ^ 1)) out.push(s | (home - 2) << 7 | 2 << 17);\n      }\n    }\n    return out;\n  }\n\n  const lostRights = (s) => (s === 0 ? 2 : s === 4 ? 3 : s === 7 ? 1 : s === 112 ? 8 : s === 116 ? 12 : s === 119 ? 4 : 0);\n\n  // Plays a pseudo-legal move. Returns false (and undoes it) if it leaves the king in check.\n  function make(m) {\n    const from = mFrom(m), to = mTo(m), flag = mFlag(m), promo = mPromo(m);\n    const piece = board[from];\n    const capSq = flag === 1 ? to + (side ? 16 : -16) : to;\n    const captured = board[capSq];\n    stack.push({ m, captured, castling, ep, half, lo, hi });\n    flipState();\n    if (captured) lift(capSq);\n    lift(from);\n    put(promo ? promo + side * 8 : piece, to);\n    if ((piece & 7) === K) kings[side] = to;\n    if (flag === 2) {\n      const [a, b] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];\n      const rook = board[a];\n      lift(a); put(rook, b);\n    }\n    castling &= ~(lostRights(from) | lostRights(to));\n    ep = flag === 3 ? (from + to) >> 1 : -1;\n    half = captured || (piece & 7) === P ? 0 : half + 1;\n    full += side;\n    flipState();\n    side ^= 1; lo ^= zsLo; hi ^= zsHi;\n    if (attacked(kings[side ^ 1], side)) { unmake(); return false; }\n    return true;\n  }\n  function unmake() {\n    const u = stack.pop();\n    side ^= 1;\n    if (u.m === 0) { ({ ep, half, lo, hi } = u); return; }\n    const from = mFrom(u.m), to = mTo(u.m), flag = mFlag(u.m);\n    const piece = mPromo(u.m) ? P + side * 8 : board[to];\n    board[to] = 0;\n    board[from] = piece;\n    if (u.captured) board[flag === 1 ? to + (side ? 16 : -16) : to] = u.captured;\n    if ((piece & 7) === K) kings[side] = from;\n    if (flag === 2) {\n      const [a, b] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];\n      board[a] = board[b]; board[b] = 0;\n    }\n    full -= side;\n    ({ castling, ep, half, lo, hi } = u);\n  }\n  function makeNull() {\n    stack.push({ m: 0, captured: 0, castling, ep, half, lo, hi });\n    if (ep >= 0) { lo ^= zeLo[ep]; hi ^= zeHi[ep]; }\n    ep = -1; half++;\n    side ^= 1; lo ^= zsLo; hi ^= zsHi;\n  }\n\n  const legalMoves = () => generate(false).filter((m) => make(m) && (unmake(), true));\n\n  function repetitions() {\n    let n = 1;\n    for (let i = stack.length - 2; i >= 0 && i >= stack.length - half; i -= 2) if (stack[i].lo === lo && stack[i].hi === hi) n++;\n    return n;\n  }\n  function bareDraw() {\n    let minor = 0;\n    for (let s = 0; s < 120; s++) {\n      if (s & 0x88) { s += 7; continue; }\n      const t = board[s] & 7;\n      if (t === P || t === R || t === Q) return false;\n      if (t === N || t === B) minor++;\n    }\n    return minor < 2;\n  }\n  // null while the game goes on; otherwise { winner: 0 | 1 | null, reason }\n  function result() {\n    if (!legalMoves().length) return inCheck() ? { winner: side ^ 1, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };\n    if (half >= 100) return { winner: null, reason: 'fifty' };\n    if (repetitions() >= 3) return { winner: null, reason: 'repetition' };\n    if (bareDraw()) return { winner: null, reason: 'material' };\n    return null;\n  }\n\n  // ── evaluation (side to move) ──\n  const wp = new Int8Array(10), wl = new Int8Array(10), bp = new Int8Array(10), bl = new Int8Array(10);\n  function evaluate() {\n    let score = 0, phase = 0, wb = 0, bb = 0;\n    wp.fill(0); bp.fill(0); wl.fill(8); bl.fill(-1); // pawn counts; rearmost white / rearmost black pawn per file\n    for (let s = 0; s < 120; s++) {\n      if (s & 0x88) { s += 7; continue; }\n      const p = board[s];\n      if (!p) continue;\n      const t = p & 7, black = p >> 3, f = (s & 7) + 1, r = s >> 4;\n      if (t !== K) {\n        const v = VALUE[t] + PST[t][black ? r * 8 + f - 1 : (7 - r) * 8 + f - 1];\n        score += black ? -v : v;\n      }\n      if (t === P) { if (black) { bp[f]++; if (r > bl[f]) bl[f] = r; } else { wp[f]++; if (r < wl[f]) wl[f] = r; } }\n      else if (t === N) phase += 1;\n      else if (t === B) { phase += 1; if (black) bb++; else wb++; }\n      else if (t === R) phase += 2;\n      else if (t === Q) phase += 4;\n    }\n    if (phase > 24) phase = 24;\n    if (wb > 1) score += 30;\n    if (bb > 1) score -= 30;\n    for (let s = 0; s < 120; s++) {\n      if (s & 0x88) { s += 7; continue; }\n      const p = board[s];\n      if (!p) continue;\n      const t = p & 7, f = (s & 7) + 1, r = s >> 4;\n      if (p === P) {\n        if (bl[f - 1] <= r && bl[f] <= r && bl[f + 1] <= r) score += PASSED[r];\n        if (wp[f] > 1) score -= 8;\n        if (!wp[f - 1] && !wp[f + 1]) score -= 12;\n      } else if (p === P + 8) {\n        if (wl[f - 1] >= r && wl[f] >= r && wl[f + 1] >= r) score -= PASSED[7 - r];\n        if (bp[f] > 1) score += 8;\n        if (!bp[f - 1] && !bp[f + 1]) score += 12;\n      } else if (t === B || t === R) {\n        let mob = 0;\n        for (const o of t === B ? DIAG : LINE) for (let x = s + o; !(x & 0x88); x += o) { mob++; if (board[x]) break; }\n        const v = (mob - 6) * (t === B ? 4 : 2) + (t === R && !(p > 8 ? bp : wp)[f] ? 12 : 0);\n        score += p > 8 ? -v : v;\n      } else if (t === K) {\n        const black = p > 8;\n        const i = black ? r * 8 + f - 1 : (7 - r) * 8 + f - 1;\n        let v = (PST[K][i] * phase + KING_END[i] * (24 - phase)) / 24;\n        const d = black ? -16 : 16;\n        let shield = 0;\n        for (const x of [s + d - 1, s + d, s + d + 1]) if (!(x & 0x88) && board[x] === P + (black ? 8 : 0)) shield++;\n        v += shield * 10 * phase / 24;\n        score += black ? -v : v;\n      }\n    }\n    score = Math.round(score) + (side ? -10 : 10);\n    return side ? -score : score;\n  }\n\n  // ── search ──\n  const TT = 1 << 19;\n  const ttLo = new Int32Array(TT), ttHi = new Int32Array(TT), ttMove = new Int32Array(TT), ttScore = new Int16Array(TT), ttInfo = new Int8Array(TT), ttFlag = new Int8Array(TT);\n  const history = new Int32Array(16 * 128);\n  const killers = new Int32Array(256);\n  let nodes = 0, deadline = 0;\n  const STOP = { stop: true };\n  const tick = () => { if ((++nodes & 1023) === 0 && deadline && Date.now() > deadline) throw STOP; };\n\n  function order(moves, first, ply) {\n    const keys = moves.map((m) => {\n      if (m === first) return 1e9;\n      const victim = mFlag(m) === 1 ? P : board[mTo(m)] & 7;\n      if (victim || mPromo(m)) return 1e8 + (victim ? VALUE[victim] * 10 : 0) + VALUE[mPromo(m)] * 10 - (board[mFrom(m)] & 7);\n      if (m === killers[ply * 2]) return 9e7;\n      if (m === killers[ply * 2 + 1]) return 8e7;\n      return history[board[mFrom(m)] * 128 + mTo(m)];\n    });\n    return moves.map((m, i) => [keys[i], m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);\n  }\n\n  function quiesce(alpha, beta, ply) {\n    tick();\n    const checked = inCheck();\n    let best = -INF;\n    if (!checked) {\n      best = evaluate();\n      if (best >= beta || ply > 60) return best;\n      if (best > alpha) alpha = best;\n    } else if (ply > 60) return evaluate();\n    const stand = best;\n    let legal = 0;\n    for (const m of order(generate(!checked), 0, ply)) {\n      if (!checked && !mPromo(m) && stand + VALUE[board[mTo(m)] & 7 || P] + 200 < alpha) continue;\n      if (!make(m)) continue;\n      legal++;\n      const v = -quiesce(-beta, -alpha, ply + 1);\n      unmake();\n      if (v > best) best = v;\n      if (v > alpha) alpha = v;\n      if (alpha >= beta) break;\n    }\n    return checked && !legal ? -MATE + ply : best;\n  }\n\n  function search(depth, alpha, beta, ply, nullOk) {\n    if (half >= 100 || repetitions() > 1) return 0;\n    const checked = inCheck();\n    if (checked) depth++;\n    if (depth <= 0 || ply > 60) return quiesce(alpha, beta, ply);\n    tick();\n    const slot = lo & (TT - 1);\n    let first = 0;\n    if (ttLo[slot] === lo && ttHi[slot] === hi && ttInfo[slot]) {\n      first = ttMove[slot];\n      if (ttInfo[slot] >= depth) {\n        let v = ttScore[slot];\n        if (v > MATE - 200) v -= ply; else if (v < -MATE + 200) v += ply;\n        const f = ttFlag[slot];\n        if (f === 0 || (f === 1 && v >= beta) || (f === 2 && v <= alpha)) return v;\n      }\n    }\n    const near = Math.abs(beta) < MATE - 200 && Math.abs(alpha) < MATE - 200;\n    const stand = checked ? 0 : evaluate();\n    if (!checked && near && nullOk && depth <= 4 && stand - 90 * depth >= beta) return stand;\n    if (nullOk && !checked && depth >= 3 && beta < MATE - 200) {\n      let heavy = false;\n      for (let s = 0; s < 120 && !heavy; s++) { if (s & 0x88) { s += 7; continue; } const p = board[s]; heavy = p && p >> 3 === side && (p & 7) !== P && (p & 7) !== K; }\n      if (heavy && stand >= beta) {\n        makeNull();\n        const v = -search(depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false);\n        unmake();\n        if (v >= beta) return v > MATE - 200 ? beta : v;\n      }\n    }\n    const alpha0 = alpha;\n    let best = -INF, bestMove = 0, n = 0;\n    for (const m of order(generate(false), first, ply)) {\n      const quiet = !board[mTo(m)] && !mPromo(m) && mFlag(m) !== 1;\n      const who = board[mFrom(m)] * 128 + mTo(m);\n      if (!make(m)) continue;\n      n++;\n      if (n > 1 && quiet && !checked && near && depth <= 4 && best > -MATE + 200 && (n > 4 + depth * depth * 2 || stand + 110 * depth <= alpha) && !inCheck()) { unmake(); continue; }\n      let v;\n      if (n === 1) v = -search(depth - 1, -beta, -alpha, ply + 1, true);\n      else {\n        const cut = quiet && !checked && depth >= 3 && n > 3 ? Math.min(depth - 2, Math.round(Math.log(depth) * Math.log(n) / 2)) : 0;\n        v = -search(depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);\n        if (v > alpha && (cut || v < beta)) v = -search(depth - 1, -beta, -alpha, ply + 1, true);\n      }\n      unmake();\n      if (v > best) { best = v; bestMove = m; }\n      if (v > alpha) alpha = v;\n      if (alpha >= beta) {\n        if (quiet) {\n          if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }\n          history[who] = Math.min(history[who] + depth * depth, 7e7);\n        }\n        break;\n      }\n    }\n    if (!n) return checked ? -MATE + ply : 0;\n    ttLo[slot] = lo; ttHi[slot] = hi; ttMove[slot] = bestMove; ttInfo[slot] = Math.min(depth, 100);\n    ttScore[slot] = best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best;\n    ttFlag[slot] = best <= alpha0 ? 2 : best >= beta ? 1 : 0;\n    return best;\n  }\n\n  // Runs fn with a time limit; on timeout restores the position and returns undefined.\n  function timed(ms, fn) {\n    const mark = stack.length, outer = deadline;\n    deadline = Date.now() + ms;\n    try { return fn(); } catch (e) {\n      if (e !== STOP) throw e;\n      while (stack.length > mark) unmake();\n      return undefined;\n    } finally { deadline = outer; }\n  }\n\n  // Every root move whose true score is within `margin` of the best one, best first.\n  function candidates({ timeMs = 1000, maxDepth = 30, margin = 40 } = {}) {\n    nodes = 0; history.fill(0); killers.fill(0);\n    let lines = legalMoves().map((move) => ({ move, score: 0 }));\n    let depthDone = 0;\n    if (!lines.length) return { lines, depth: 0, nodes };\n    const until = Date.now() + timeMs;\n    for (let d = 1; d <= maxDepth; d++) {\n      const iteration = () => {\n        let best = -INF;\n        const next = [];\n        for (const { move } of lines) {\n          const floor = best === -INF ? -INF : best - margin - 1;\n          make(move);\n          const score = -search(d - 1, -INF, -floor, 1, true);\n          unmake();\n          next.push({ move, score, inside: score > floor });\n          if (score > best) best = score;\n        }\n        return next.sort((a, b) => b.score - a.score);\n      };\n      const done = d === 1 ? iteration() : timed(until - Date.now(), iteration);\n      if (!done) break;\n      lines = done; depthDone = d;\n      if (Math.abs(lines[0].score) > MATE - 200 || Date.now() - until > -timeMs * 0.4) break;\n    }\n    const top = lines[0].score;\n    return { lines: lines.filter((l) => l.inside && l.score >= top - margin), depth: depthDone, nodes };\n  }\n\n  function san(m) {\n    const from = mFrom(m), to = mTo(m), t = board[from] & 7;\n    let text;\n    if (mFlag(m) === 2) text = to > from ? 'O-O' : 'O-O-O';\n    else {\n      const takes = board[to] || mFlag(m) === 1;\n      if (t === P) text = (takes ? sqName(from)[0] + 'x' : '') + sqName(to) + (mPromo(m) ? '=' + ' PNBRQK'[mPromo(m)] : '');\n      else {\n        const twins = legalMoves().filter((x) => x !== m && mTo(x) === to && board[mFrom(x)] === board[from]).map(mFrom);\n        let tag = '';\n        if (twins.length) tag = twins.every((s) => (s & 7) !== (from & 7)) ? sqName(from)[0] : twins.every((s) => s >> 4 !== from >> 4) ? sqName(from)[1] : sqName(from);\n        text = ' PNBRQK'[t] + tag + (takes ? 'x' : '') + sqName(to);\n      }\n    }\n    make(m);\n    if (inCheck()) text += legalMoves().length ? '+' : '#';\n    unmake();\n    return text;\n  }\n\n  function perft(d) {\n    if (!d) return 1;\n    let n = 0;\n    for (const m of generate(false)) if (make(m)) { n += perft(d - 1); unmake(); }\n    return n;\n  }\n\n  load(fen);\n  return {\n    load, toFen, make, unmake, makeNull, legalMoves, inCheck, result, evaluate, search, candidates, san, perft, timed,\n    forget: () => ttInfo.fill(0), // clears what the search remembers\n    captures: () => generate(true).filter((m) => make(m) && (unmake(), true)),\n    at: (s) => board[s], get side() { return side; }, get ply() { return stack.length; }, get full() { return full; },\n  };\n}\n\n\n\n// Reads the opponent from their moves and bends the style towards where they go wrong.\n// One observation per opponent move:\n//   slip   0..1, how much the move gave away (0 = nothing, 1 = three pawns or more)\n//   tense  they had several captures to think about\n//   ending the queens were gone\n//   bait   true / false when a trap was on the board, otherwise missing\nconst TENSE = 3;\nconst USUAL = { slip: 0.06, tense: 1.3, ending: 1.1, bait: 0.2 }; // an ordinary opponent (measured on evenly noisy bots): everyone slips a bit more when it is tense\nconst DOUBT = 10; // how many ordinary moves an opponent is assumed to have made before we have seen any\n\n// `engine` stands before the move.\nfunction observe(engine, move, depth = 6) {\n  const queens = Array.from({ length: 120 }, (_, s) => (s & 0x88 ? 0 : engine.at(s) & 7)).filter((t) => t === 5).length;\n  const seen = { tense: engine.captures().length >= TENSE, ending: queens === 0, slip: 0 };\n  if (engine.legalMoves().length < 2) return null;\n  const loss = engine.timed(1500, () => {\n    const best = engine.search(depth, -INF, INF, 1, false);\n    engine.make(move);\n    const got = -engine.search(depth - 1, -INF, INF, 2, true);\n    engine.unmake();\n    return Math.abs(best) > 600 && Math.abs(got) > 600 ? null : best - got; // already decided: says little\n  });\n  if (loss === undefined || loss === null) return null;\n  seen.slip = loss < 30 ? 0 : Math.min(1, loss / 300);\n  return seen;\n}\n\nfunction readOpponent(seen) {\n  const rate = (list, base) => (list.reduce((s, o) => s + o.slip, 0) + base * DOUBT) / (list.length + DOUBT);\n  const all = rate(seen, USUAL.slip);\n  // -1 = goes wrong when it is not so, +1 = goes wrong when it is so, 0 = no proof either way.\n  // The difference has to stand out from luck before it counts.\n  const lean = (key) => {\n    const stats = (list, scale) => {\n      const mean = list.reduce((s, o) => s + o.slip, 0) / list.length;\n      const spread = Math.max(0.03, list.reduce((s, o) => s + (o.slip - mean) ** 2, 0) / list.length);\n      return { mean: mean / scale, error: spread / list.length / scale ** 2 };\n    };\n    const yes = seen.filter((o) => o[key]), no = seen.filter((o) => !o[key]);\n    if (yes.length < 6 || no.length < 6) return 0;\n    const a = stats(yes, USUAL[key]), b = stats(no, 1);\n    const z = (a.mean - b.mean) / Math.sqrt(a.error + b.error);\n    return Math.sign(z) * Math.max(0, Math.min(1, (Math.abs(z) - 0.8) / 1.2));\n  };\n  const offered = seen.filter((o) => o.bait !== undefined), taken = offered.filter((o) => o.bait);\n  const bait = (taken.length + USUAL.bait * DOUBT) / (offered.length + DOUBT) / USUAL.bait;\n  const r = { n: seen.length, tense: lean('tense'), ending: lean('ending'), bait: Math.max(0.6, Math.min(1.8, bait)), slip: all, weak: seen.length >= 6 && all >= 0.1 };\n  r.plan = r.tense > 0.35 ? 'mess' : r.tense < -0.35 ? 'calm' : r.ending > 0.35 ? 'ending' : r.bait > 1.3 ? 'bait' : 'own';\n  return r;\n}\n\nconst bend = (w, r) => ({\n  ...w,\n  tension: w.tension + 12 * r.tense,\n  trade: w.trade - 45 * r.tense + 45 * Math.max(0, r.ending),\n  give: w.give + (r.plan === 'own' ? 0 : 10),\n});\n\n// Behaviour rather than strength: what a person fails to see, when they show off, how long they take.\n\n// ── limited attention ──\n// People don't blunder at random: they look where the action was and miss a piece somewhere else,\n// most often a bishop far away. Returns the squares of the enemy pieces that go unnoticed this turn.\nconst EASY_TO_MISS = [0, 0.4, 1.1, 1.5, 1, 0.8, 0];\nfunction overlook(engine, { miss = 0, lastMove, opponentLast, ahead, shaken, random }) {\n  const unseen = new Set();\n  if (!miss || engine.inCheck()) return unseen;\n  const focus = [lastMove, opponentLast].filter(Boolean).map(mTo);\n  if (!focus.length) return unseen;\n  const far = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));\n  for (let s = 0; s < 120; s++) {\n    if (s & 0x88) { s += 7; continue; }\n    const p = engine.at(s);\n    if (!p || p >> 3 === engine.side) continue;\n    const distance = Math.min(...focus.map((f) => far(f, s)));\n    let chance = miss * EASY_TO_MISS[p & 7] * (0.4 + distance / 4);\n    if (opponentLast && s === mTo(opponentLast)) chance *= 0.1; // the piece that just moved is hard to miss\n    if (ahead) chance *= 1.6;  // relaxes when winning\n    if (shaken) chance *= 1.5; // rattled by a nasty surprise\n    if (random() < Math.min(0.6, chance)) unseen.add(s);\n  }\n  return unseen;\n}\n\n// Even a distracted player sees a guard standing close to the square they are moving to, or staring down a short file.\nconst obvious = (reply, target) => {\n  if (mTo(reply) !== target) return false;\n  const df = Math.abs((mFrom(reply) & 7) - (target & 7)), dr = Math.abs((mFrom(reply) >> 4) - (target >> 4));\n  return Math.max(df, dr) <= 2 || ((!df || !dr) && df + dr <= 4);\n};\n// The position as it looks without the unseen pieces' replies. Best-looking moves first.\nfunction glimpse(engine, unseen, depth) {\n  const look = (m, d) => {\n    engine.make(m);\n    const replies = engine.legalMoves();\n    let v = replies.length ? engine.evaluate() : engine.inCheck() ? -MATE : 0;\n    for (const r of replies) {\n      if (unseen.has(mFrom(r)) && !obvious(r, mTo(m))) continue;\n      engine.make(r);\n      v = Math.max(v, -engine.search(d, -INF, INF, 2, true));\n      engine.unmake();\n    }\n    engine.unmake();\n    return -v;\n  };\n  const rank = (moves, d) => moves.map((move) => ({ move, score: look(move, d) })).sort((a, b) => b.score - a.score);\n  const first = rank(engine.legalMoves().filter((m) => !unseen.has(mTo(m))), 0);\n  return depth > 0 ? rank(first.slice(0, 6).map((l) => l.move), depth) : first;\n}\n\n// Swaps a sound choice for one that only looks better because something was missed.\nfunction slipUp(engine, choice, level, ctx) {\n  const L = LEVELS[level];\n  const unseen = overlook(engine, { ...ctx, miss: L.miss, ahead: choice.score > AHEAD, shaken: ctx.lastScore - choice.score > 150 });\n  if (!unseen.size || choice.why === 'mate') return choice;\n  const depth = Math.max(0, Math.min(2, L.maxDepth - 2));\n  const seen = engine.timed(1500, () => glimpse(engine, unseen, depth));\n  if (!seen?.length || seen[0].move === choice.move) return choice;\n  const same = seen.find((l) => l.move === choice.move);\n  if (same && seen[0].score - same.score < 40) return choice; // no real temptation\n  const { move, score } = seen[0];\n  engine.make(move);\n  const real = engine.timed(1200, () => -engine.search(5, -INF, INF, 1, false)) ?? score;\n  // Which unseen piece was it? The one whose reply does the damage.\n  let culprit = null, worst = INF;\n  for (const r of engine.legalMoves()) {\n    if (!unseen.has(mFrom(r)) || obvious(r, mTo(move))) continue;\n    engine.make(r);\n    const v = engine.search(1, -INF, INF, 2, true);\n    if (v < worst) { worst = v; culprit = mFrom(r); }\n    engine.unmake();\n  }\n  engine.unmake();\n  const cost = choice.score - real;\n  return { ...choice, move, score, why: 'glimpse', trap: null, missed: cost >= 100 && culprit !== null && worst <= choice.score - 80 ? { square: culprit, piece: engine.at(culprit) & 7, cost } : null };\n}\n\n// ── openings ── a person has a handful they like, and does not play the same one every time\nconst OPENINGS = `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6\ne4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 O-O\ne4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4\ne4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5\ne4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6\ne4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5\ne4 c6 d4 d5 e5 Bf5 Nf3 e6\ne4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6\ne4 e6 d4 d5 Nc3 Nf6 Bg5 Be7\ne4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6\nd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7\nd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4\nd4 Nf6 c4 g6 Nc3 Bg7 e4 d6\nd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O\nd4 d5 Bf4 Nf6 e3 c5 c3 Nc6\nc4 e5 Nc3 Nf6 Nf3 Nc6\nNf3 d5 g3 Nf6 Bg2 e6 O-O Be7`.split('\\n').map((l) => l.split(' '));\nlet openingMap = null;\nfunction openingMove(engine, random) {\n  if (!openingMap) {\n    openingMap = new Map();\n    const e = createEngine();\n    for (const line of OPENINGS) {\n      e.load(START);\n      for (const text of line) {\n        const m = e.legalMoves().find((x) => e.san(x) === text);\n        if (!m) throw new Error('opening: ' + line.join(' '));\n        const key = e.toFen().split(' ').slice(0, 3).join(' ');\n        openingMap.set(key, [...(openingMap.get(key) || []), m]);\n        e.make(m);\n      }\n    }\n  }\n  const known = openingMap.get(engine.toFen().split(' ').slice(0, 3).join(' '));\n  return known ? known[Math.floor(random() * known.length)] : 0;\n}\n\n// ── showing off ── a playful move for a weak opponent in a game that is already won. It may cost a little, never the win.\nconst SHOW = { from: 250, keep: 180, cost: 90, chance: 0.3 };\nfunction showOff(engine, { reading, lastScore = 0, lastShow = false, random }) {\n  if (!reading?.weak || lastShow || lastScore < SHOW.from || lastScore > MATE - 200 || random() > SHOW.chance) return null;\n  const { lines, depth } = engine.candidates({ timeMs: 500, maxDepth: 5, margin: SHOW.cost });\n  const top = lines[0].score;\n  if (top < SHOW.from || top > MATE - 200 || lines.length < 2) return null;\n  const fun = lines.slice(0, 8).map((l) => {\n    const f = traits(engine, l.move, 0);\n    return { ...l, fun: f.trap * 60 + f.hiddenThreat * 50 + random() * 50 - f.trade * 60 };\n  }).sort((a, b) => b.fun - a.fun);\n  for (const l of fun.slice(0, 3)) {\n    if (l.move === lines[0].move) continue;\n    engine.make(l.move);\n    const real = engine.timed(700, () => -engine.search(6, -INF, INF, 1, false));\n    engine.unmake();\n    if (real !== undefined && real >= SHOW.keep && real >= top - SHOW.cost - 30) return { move: l.move, score: real, best: lines[0].move, depth, mood: 'ahead', why: 'show', trap: null };\n  }\n  return null;\n}\n\n// ── tempo ── how long the move should seem to take, in ms.\n// act: 'stall' = pretending to struggle, 'rush' = pretending not to care. peek = a piece touched first, then left alone.\nfunction pace(engine, choice, { reading, opponentLast, lastScore = 0, random }) {\n  // Skewed like real thinking times: mostly short, now and then long.\n  const about = (ms) => Math.round(ms * Math.exp((random() + random() + random() - 1.5) * 0.9));\n  const out = (ms, act = null) => ({ ms: Math.min(12000, Math.max(250, ms)), act });\n  if (choice.why === 'show') return out(about(400), 'rush');\n  if (choice.why === 'book') return out(about(900));\n  if (choice.trap) return random() < 0.35 ? out(about(600), 'rush') : out(about(5000), 'stall');\n  if (opponentLast && mTo(choice.move) === mTo(opponentLast) && engine.at(mTo(choice.move))) return out(about(800)); // taking back\n  if (choice.why === 'only' || choice.why === 'mate') return reading?.weak && random() < 0.2 ? out(about(5500), 'stall') : out(about(1000));\n  if (lastScore - choice.score > 150) return out(about(5500)); // \"wait, what?\"\n  if (choice.why === 'best' || choice.why === 'glimpse') return random() < 0.08 ? out(about(6500)) : out(about(1900));\n  return out(about(3200));\n}\nfunction peek(engine, choice, ms, random) {\n  if (ms < 2500 || random() > 0.25) return -1;\n  const others = [...new Set(engine.legalMoves().map(mFrom))].filter((s) => s !== mFrom(choice.move));\n  return others.length ? others[Math.floor(random() * others.length)] : -1;\n}\n\n// The \"you\" layer. The engine lists the good moves; this picks between the near-equal ones.\n// Each number is in centipawns: how much a trait is worth when two moves are almost the same.\n// They come from interview answers, not from games: a guess to be corrected with real games.\n// Second interview: plans everything himself (plan up), tricks only when they are sure (give down),\n// can't stand losing to someone weaker (swap down and finish when ahead).\nconst STYLE = {\n  behind:  { trap: 45, tension: 5, hiddenThreat: 25, trade: -45, plan: 20, give: 50 }, // prediction 1: worse → make a mess\n  level:   { trap: 25, tension: 2, hiddenThreat: 25, trade: -12, plan: 30, give: 30 }, // predictions 2 and 3\n  ahead:   { trap: 8,  tension: 0, hiddenThreat: 12, trade: 18,  plan: 18, give: 15 },\n};\nconst BEHIND = -80, AHEAD = 150;\n\n// The levels are a growth path: each step sees more of the board and thinks deeper.\n// maxDepth and timeMs = strength; miss = how easily a piece goes unnoticed; noise = small honest misjudgements.\nconst LEVELS = [\n  { maxDepth: 1, timeMs: 200, noise: 45, miss: 0.22 }, { maxDepth: 2, timeMs: 300, noise: 35, miss: 0.14 },\n  { maxDepth: 3, timeMs: 400, noise: 25, miss: 0.08 }, { maxDepth: 4, timeMs: 600, noise: 15, miss: 0.03 },\n  { maxDepth: 5, timeMs: 900, noise: 8, miss: 0.012 }, { maxDepth: 6, timeMs: 1500, noise: 4, miss: 0.004 },\n  { maxDepth: 8, timeMs: 3000, noise: 4, trapMs: 4000 }, { maxDepth: 30, timeMs: 6000, noise: 4, trapMs: 6000 },\n];\n\n// What a move does to the position, measured rather than felt.\nfunction traits(engine, move, lastMove) {\n  const mover = engine.at(mFrom(move)) & 7;\n  const victim = engine.at(mTo(move)) & 7;\n  const f = { trap: 0, tension: 0, hiddenThreat: 0, trade: 0, plan: 0 };\n  if (victim && Math.abs(VALUE[victim] - VALUE[mover]) <= 60 && victim !== 1) f.trade = 1;\n  if (lastMove) {\n    const near = Math.abs((mTo(move) & 7) - (mTo(lastMove) & 7)) <= 2;\n    f.plan = (mFrom(move) === mTo(lastMove) ? 0.4 : 0) + (near ? 0.6 : 0);\n  }\n  engine.make(move);\n  const replies = engine.legalMoves();\n  if (replies.length) {\n    f.tension = Math.min(engine.captures().length, 8);\n    // Trap: the reply that looks best at a glance is bad when you look deeper.\n    let glance = null, glanceScore = -INF, best = -INF, glanceDeep = 0;\n    for (const r of replies) {\n      engine.make(r);\n      const quick = -engine.search(0, -INF, INF, 1, false);\n      engine.unmake();\n      if (quick > glanceScore) { glanceScore = quick; glance = r; }\n    }\n    best = engine.search(3, -INF, INF, 1, true);\n    engine.make(glance);\n    glanceDeep = -engine.search(2, -INF, INF, 2, true);\n    engine.unmake();\n    f.trap = Math.max(0, Math.min(1, (best - glanceDeep) / 200));\n    // Hidden threat: a quiet move that wins something if the other side does nothing.\n    if (!victim && !engine.inCheck()) {\n      const now = -engine.evaluate();\n      engine.makeNull();\n      const then = engine.search(1, -INF, INF, 1, false);\n      engine.unmake();\n      f.hiddenThreat = Math.max(0, Math.min(1, (then - now - 60) / 250));\n    }\n  }\n  engine.unmake();\n  return f;\n}\n\n// A deep trap: the reply a strong player would settle on after looking 2 to 4 half-moves ahead\n// turns out to lose something a few half-moves later. Call it with the trapping move already made.\nconst SMART = [0, 0.1, 0.2, 0.3, 0.4]; // weight of fooling a player who looks this many half-moves ahead\nfunction deepTrap(engine, deep) {\n  let replies = engine.legalMoves();\n  engine.forget(); // otherwise the shallow look would already know the deep answer\n  const favourites = [];\n  if (replies.length > 1) for (let d = 1; d < SMART.length && d <= deep - 2; d++) {\n    let best = -INF, fav = 0;\n    for (const r of replies) {\n      engine.make(r);\n      const v = -engine.search(d - 1, -INF, -best, 1, true);\n      engine.unmake();\n      if (v > best) { best = v; fav = r; }\n    }\n    favourites[d] = fav;\n    replies = [fav, ...replies.filter((r) => r !== fav)];\n  }\n  let best = engine.search(deep, -INF, INF, 1, false);\n  const value = new Map();\n  for (const m of new Set(favourites.filter(Boolean))) {\n    engine.make(m);\n    value.set(m, -engine.search(deep - 1, -INF, INF, 2, true));\n    engine.unmake();\n    best = Math.max(best, value.get(m));\n  }\n  const out = { score: -best, value: 0, bait: 0, loss: 0, ahead: 0 };\n  if (best < -600) return out; // already winning: no need for tricks\n  for (let d = 1; d < favourites.length; d++) {\n    const loss = best - value.get(favourites[d]);\n    if (loss < 60) continue;\n    out.value += SMART[d] * Math.min(1, loss / 250);\n    if (d > 1) Object.assign(out, { bait: favourites[d], loss, ahead: d });\n  }\n  return out;\n}\nconst TRAP_WORTH = 250, TRAP_FROM = 3; // centipawns for a perfect trap; first level that sets them\n\n// opts: reading = what readOpponent said, level 0..7, style on/off, lastMove = my previous move, afterLoss = I lost the previous game\nfunction chooseMove(engine, { level = 4, style = true, lastMove = 0, afterLoss = false, random = Math.random, limits, traps = level >= TRAP_FROM, trapWorth = TRAP_WORTH, reading = null, lastScore = 0, lastShow = false } = {}) {\n  const show = showOff(engine, { reading, lastScore, lastShow, random });\n  if (show) return show;\n  const L = limits || LEVELS[level];\n  const { lines, depth } = engine.candidates({ timeMs: L.timeMs, maxDepth: L.maxDepth, margin: Math.max(70, L.noise * 2) });\n  const top = lines[0].score;\n  const mood = top < BEHIND ? 'behind' : top > AHEAD ? 'ahead' : 'level';\n  const plain = (l, why) => ({ move: l.move, score: l.score, best: lines[0].move, depth, mood, why });\n  if (lines.length === 1) return plain(lines[0], 'only');\n  if (Math.abs(top) > MATE - 200) return plain(lines[0], 'mate');\n  const judged = lines.map((l) => ({ ...l, seen: l.score + (random() - 0.5) * 2 * L.noise })).sort((a, b) => b.seen - a.seen);\n  if (!style) return plain(judged[0], 'best');\n  const w = reading ? bend(STYLE[mood], reading) : STYLE[mood];\n  if (reading) trapWorth *= reading.bait;\n  const calm = afterLoss && engine.full <= 12 ? 0.4 : 1; // prediction 5, first half: careful start after a loss\n  const pool = judged.filter((l) => l.seen >= judged[0].seen - w.give * calm).slice(0, 6);\n  if (pool.length === 1) return plain(pool[0], 'best');\n  const scored = [];\n  engine.timed(L.trapMs || 2500, () => pool.forEach((l) => {\n    const f = traits(engine, l.move, lastMove);\n    let trap = null;\n    if (traps) {\n      engine.make(l.move);\n      trap = deepTrap(engine, Math.max(5, Math.min(L.maxDepth + 1, 8)));\n      engine.unmake();\n      l = { ...l, seen: trap.score + l.seen - l.score }; // the deeper look replaces the first opinion\n      f.trap = 0; f.deepTrap = trap.value;\n    }\n    const parts = Object.keys(f).map((k) => [k, k === 'deepTrap' ? f[k] * trapWorth : f[k] * w[k] * calm]);\n    scored.push({ ...l, trap, parts, total: l.seen + parts.reduce((s, p) => s + p[1], 0) });\n  }));\n  if (!scored.length) return plain(pool[0], 'best');\n  scored.sort((a, b) => b.total - a.total);\n  // A trap must cost little even if the other side sees through it.\n  const honest = Math.max(...scored.map((s) => s.seen));\n  const pick = scored.find((s) => s.seen >= honest - w.give);\n  const trap = pick.trap?.bait ? { bait: pick.trap.bait, loss: pick.trap.loss, ahead: pick.trap.ahead } : null;\n  if (pick.move === pool[0].move) return { ...plain(pick, trap ? 'deepTrap' : 'best'), trap };\n  // The reason is the trait that separates this move from the one it beat.\n  const rival = scored.find((s) => s.move === pool[0].move);\n  const gain = pick.parts.map(([k, v], i) => [k, v - rival.parts[i][1]]).sort((a, b) => b[1] - a[1])[0];\n  return { ...plain(pick, trap ? 'deepTrap' : gain[0]), trap };\n}\n\n\n\n// One turn, start to finish: what happened → what do I make of you → what do I play → how do I play it.\n// moves = the whole game so far. seen = earlier observations of this opponent. bait = the trap set last turn, if any.\nfunction respond({ moves, seen = [], bait = 0, level = 3, lastScore = 0, lastShow = false, afterLoss = false }, random = Math.random) {\n  const e = createEngine();\n  const opponentLast = moves.at(-1) || 0, lastMove = moves.at(-2) || 0;\n  const reads = level >= TRAP_FROM;\n  for (const m of moves.slice(0, -1)) e.make(m);\n  let fresh = null;\n  if (reads && moves.length > 6) { fresh = observe(e, opponentLast); if (fresh && bait) fresh.bait = opponentLast === bait; }\n  if (moves.length) e.make(opponentLast);\n  const reading = reads ? readOpponent(fresh ? [...seen, fresh] : seen) : null;\n  const book = moves.length < 4 + level ? openingMove(e, random) : 0;\n  const choice = book ? { move: book, score: 0, best: book, depth: 0, mood: 'level', why: 'book', trap: null }\n    : slipUp(e, chooseMove(e, { level, lastMove, afterLoss, reading, lastScore, lastShow, random }), level, { lastMove, opponentLast, lastScore, random });\n  const tempo = pace(e, choice, { reading, opponentLast, lastScore, random });\n  return { missed: null, ...choice, seen: fresh, reading, pace: tempo, peek: peek(e, choice, tempo.ms, random) };\n}\n\n// What the bot says about the opponent and about itself when the game ends.\nconst PIECE_FA = ['', 'سرباز', 'اسب', 'فیل', 'رخ', 'وزیر', 'شاه'];\nconst PLANS = {\n  mess: 'پس صفحه رو شلوغ نگه می‌داره.', calm: 'پس مهره عوض می‌کنه و صفحه رو خلوت می‌کنه.', ending: 'پس وزیرها رو برمی‌داره و می‌کشونتت آخر بازی.',\n  bait: 'تو تله زیاد میفتی، پس بیشتر می‌ذاره.', own: 'هنوز ضعف مشخصی ازت ندیده، پس سبک خودش رو می‌ره.',\n};\nfunction readingText(all, acts) {\n  const fa = (n) => n.toLocaleString('fa'), slips = (list) => `${fa(list.filter((o) => o.slip >= 0.27).length)} لغزش از ${fa(list.length)} حرکت`;\n  const r = readOpponent(all);\n  return [\n    `جاهای شلوغ: ${slips(all.filter((o) => o.tense))}`, `جاهای آروم: ${slips(all.filter((o) => !o.tense))}`, `بعد از رفتن وزیرها: ${slips(all.filter((o) => o.ending))}`,\n    PLANS[r.plan] + (r.weak ? ' به نظرش فعلاً ازش ضعیف‌تری، پس جلو که باشه شوخی هم می‌کنه.' : ''),\n    acts.stall + acts.rush + acts.show ? `این بازی ${fa(acts.stall)} بار الکی طولش داد، ${fa(acts.rush)} بار الکی تند زد، ${fa(acts.show)} بار برای خنده بازی کرد.` : '',\n  ].filter(Boolean).join('\\n');\n}\nconst STAGES = [\n  ['شروع', 'فقط جلوی پاش رو می‌بینه.'],\n  ['نقشه‌کش', 'نقشه داره، ولی گاهی یادش می‌ره حریف هم نقشه داره.'],\n  ['حواس‌جمع', 'جواب حریف رو چک می‌کنه. مهره‌ی دور هنوز از چشمش میفته.'],\n  ['تموم‌کن', 'کم‌تر چیزی رو نمی‌بینه. از اینجا تله می‌ذاره و تو رو می‌خونه.'],\n  ['تله‌گذار', 'تله‌هاش عمیق‌تر می‌شه.'],\n  ['خونسرد', 'خیلی کم حواسش پرت می‌شه.'],\n  ['استخون‌دار', 'حواسش پرت نمی‌شه، با فکر خیلی بیشتر.'],\n  ['نسخه‌ی نهایی', 'همه‌ی زور و همه‌ی حقه‌ها. از سطح جهانی هنوز دوره.'],\n];\n\n\n// سرنخ با موتورِ «سبکِ خودتان»، در یک رشته‌ی جدا تا صفحه گیر نکند.\n// بهترین حرکت‌های نزدیک به هم را پیدا می‌کند و از بینشان آنی را برمی‌دارد که به سبکِ شما می‌خورد.\n// خطای عمدی، شوخی و مکثِ ربات اینجا نیست، چون سرنخ باید حرکتِ درست باشد.\n\n\nconst FULL = { maxDepth: 30, timeMs: 1500, noise: 0, trapMs: 1500 };\nconst LITE = { maxDepth: 30, timeMs: 700, noise: 0, trapMs: 700 };\nconst steady = () => 0.5;   // بدونِ شانس: برای یک وضعیت همیشه یک جواب\n\nlet next = null;\nconst seen = new Map();     // حرکت‌های بازی تا اینجا → لغزشِ حریف در آخرین حرکتش\n\nself.onmessage = ({ data }) => {\n  if (next) self.postMessage({ id: next.id, move: null });   // فقط آخرین درخواست مهم است\n  next = data;\n  setTimeout(run);\n};\n\nfunction run() {\n  const job = next;\n  next = null;\n  if (!job) return;\n  try { answer(job); } catch (err) { self.postMessage({ id: job.id, error: String(err) }); }\n}\n\n// وقتی برد روشن است چند حرکت امتیازِ برابر دارند و موتور ممکن است کار را عقب بیندازد (مثلاً وزیر کردنِ سرباز).\n// پس آنی را برمی‌داریم که زودتر سود می‌دهد، به شرطی که با نگاهِ عمیق‌تر هم خوب بماند.\nfunction finish(e, { best, score }) {\n  if (score > 29800) return best;   // مات\n  e.forget();   // وگرنه جوابِ جست‌وجوی عمیق را یادش می‌ماند\n  const soon = e.candidates({ timeMs: 200, maxDepth: 4 }).lines[0].move;\n  if (soon === best) return best;\n  const value = e.timed(400, () => {\n    e.make(soon);\n    const v = -e.search(7, -32000, 32000, 1, false);\n    e.unmake();\n    return v;\n  });\n  return value !== undefined && value >= score - 50 ? soon : best;\n}\n\nfunction answer({ id, fen, uci, lite }) {\n  const e = createEngine(fen || START);\n  const moves = uci.map((text) => {\n    const m = e.legalMoves().find((x) => sqName(mFrom(x)) + sqName(mTo(x)) + (mPromo(x) ? \" nbrq\"[mPromo(x) - 1] : \"\") === text);\n    if (!m) throw new Error(\"unknown move \" + text);\n    e.make(m);\n    return m;\n  });\n  if (!e.legalMoves().length) return void self.postMessage({ id, move: null });\n\n  const keyAt = (n) => (fen || \"\") + \"|\" + uci.slice(0, n).join(\" \");\n  const slips = [];\n  for (let n = moves.length - 2; n > 0; n -= 2) if (seen.get(keyAt(n))) slips.push(seen.get(keyAt(n)));\n\n  let m = e.full <= 6 && openingMove(e, steady);\n  if (!m) {\n    const pick = chooseMove(e, { level: 7, limits: lite ? LITE : FULL, lastMove: moves.at(-2) || 0, reading: readOpponent(slips), random: steady });\n    m = pick.score > 400 ? finish(e, pick) : pick.move;\n  }\n  self.postMessage({ id, move: { from: sqName(mFrom(m)), to: sqName(mTo(m)), promotion: mPromo(m) ? \" nbrq\"[mPromo(m) - 1] : undefined } });\n\n  // بعد از جواب دادن، آخرین حرکتِ حریف را می‌سنجد تا سرنخ‌های بعدی به ضعفِ او بخورد\n  if (moves.length <= 6 || seen.has(keyAt(moves.length))) return;\n  e.unmake();\n  seen.set(keyAt(moves.length), observe(e, moves.at(-1)));\n}";
const SOUNDS = {"capture":"data:audio/ogg;base64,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","check":"data:audio/ogg;base64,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","mate":"data:audio/ogg;base64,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"};

// ════════════════════════════════════════════════════════════
//  معماری chess-events (src/chess-events.js)، برای تخته‌های دیگر
// ════════════════════════════════════════════════════════════
const startChessEvents = (window) => {
(() => {
  'use strict';
  if (window.chessEvents) return;

  // ───── PROFILES: the board types it recognises, on any site ─────
  // board:     CSS selector of the 8×8 board element
  // piece:     CSS selector of a piece inside it
  // kind:      (element) => 'wp', 'bk', ... or null to ignore the element
  // isFlipped: (boardElement) => true when black is at the bottom
  // result:    optional, (boardElement) => '1-0' | '0-1' | '1/2-1/2' | null
  const byCode = (text) => /\b([wb][pnbrqk])\b/i.exec(text ?? '')?.[1].toLowerCase() ?? null;
  // For boards that mark squares with data-square: flipped when a1 is in the top half.
  const a1OnTop = (board) => {
    const a1 = board.querySelector('[data-square="a1"]');
    if (!a1) return board.classList.contains('flipped');
    const r = board.getBoundingClientRect();
    return a1.getBoundingClientRect().top < r.top + r.height / 2;
  };
  const PROFILES = [
    {
      board: 'wc-chess-board',
      piece: '.piece',
      kind: (el) => byCode(el.getAttribute('class')),
      isFlipped: (board) => board.classList.contains('flipped'),
      result: (board) => ((board.wrappedJSObject ?? board).game?.isGameOver?.() ? (board.wrappedJSObject ?? board).game.getResult() : null),
    },
    { // chessground
      board: 'cg-board',
      piece: 'piece',
      kind: (el) => {
        if (/ghost|fading/.test(el.className)) return null;
        const m = /\b(white|black) (pawn|knight|bishop|rook|queen|king)\b/.exec(el.className);
        return m && m[1][0] + (m[2] === 'knight' ? 'n' : m[2][0]);
      },
      isFlipped: (board) => !!board.closest('.orientation-black'),
    },
    { // chessboard.js
      board: '.board-b72b1',
      piece: 'img[data-piece]',
      kind: (el) => byCode(el.dataset.piece),
      isFlipped: a1OnTop,
    },
    { // generic: give your own board id="board" or class="chess-board", and pieces data-piece="wp"
      board: '#board, .chess-board',
      piece: '[data-piece]',
      kind: (el) => byCode(el.dataset.piece),
      isFlipped: a1OnTop,
    },
  ];

  // The first board type that has a visible, square board with pieces on it.
  const findBoard = () => {
    for (const profile of PROFILES) {
      for (const el of document.querySelectorAll(profile.board)) {
        const r = el.getBoundingClientRect();
        if (r.width >= 160 && Math.abs(r.width - r.height) < r.width * 0.05 && el.querySelector(profile.piece)) return { el, profile };
      }
    }
    return null;
  };

  // ───── READER: page → position ─────
  // A square is worked out from where a piece is drawn, not from the page's own naming.
  const FILES = 'abcdefgh';

  function pointToSquare(rect, x, y, flipped) {
    const col = Math.floor(((x - rect.left) / rect.width) * 8);
    const row = Math.floor(((y - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return flipped ? FILES[7 - col] + (row + 1) : FILES[col] + (8 - row);
  }

  // → { e2: 'wp', e7: 'bp', ... }
  // Returns null while a piece is between squares or a captured piece is still fading out under another.
  function readPosition(board, profile) {
    const rect = board.getBoundingClientRect();
    const cell = rect.width / 8;
    const flipped = profile.isFlipped(board);
    const position = {};
    const isCentred = (offset) => Math.abs((offset / cell) % 1 - 0.5) < 0.2;
    for (const el of board.querySelectorAll(profile.piece)) {
      const kind = profile.kind(el);
      if (!kind) continue;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const square = pointToSquare(rect, x, y, flipped);
      if (!square || position[square] || !isCentred(x - rect.left) || !isCentred(y - rect.top)) return null;
      position[square] = kind;
    }
    return position;
  }

  const isSame = (a, b) => {
    const squares = Object.keys(a);
    return squares.length === Object.keys(b).length && squares.every((s) => a[s] === b[s]);
  };

  // ───── MOVES: two positions → the move between them ─────
  // Returns null when the change wasn't one single move.
  function findMove(before, after) {
    const squares = new Set([...Object.keys(before), ...Object.keys(after)]);
    const arrived = [...squares].filter((s) => after[s] && after[s] !== before[s]);
    const left = [...squares].filter((s) => before[s] && !after[s]);

    if (arrived.length === 2 && left.length === 2) {
      const to = arrived.find((s) => after[s][1] === 'k');
      const from = left.find((s) => before[s][1] === 'k');
      const isCastle = to && from && from[0] === 'e' && 'cg'.includes(to[0]) && from[1] === to[1];
      return isCastle ? { color: after[to][0], piece: 'k', from, to, captured: null, victim: null, promotion: null, castle: true } : null;
    }
    if (arrived.length !== 1) return null;

    const to = arrived[0];
    const color = after[to][0];
    const from = left.find((s) => before[s][0] === color);
    if (!from || left.length > 2) return null;
    const piece = before[from][1];
    const promotion = after[to][1] !== piece ? after[to][1] : null;
    if (promotion && (piece !== 'p' || !'18'.includes(to[1]))) return null;

    // Usually the victim stood on the target square; en passant is the exception.
    const other = left.find((s) => s !== from);
    if (other && (piece !== 'p' || before[to] || other !== to[0] + from[1])) return null;
    const victim = before[to] ? to : other || null;
    return { color, piece, from, to, captured: victim ? before[victim][1] : null, victim, promotion, castle: false };
  }

  // ───── RULES: check, checkmate, stalemate ─────
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const STEPS = { n: KNIGHT, b: DIAGONAL, r: STRAIGHT, q: [...DIAGONAL, ...STRAIGHT], k: [...DIAGONAL, ...STRAIGHT] };
  const other = (color) => (color === 'w' ? 'b' : 'w');
  const shift = (square, df, dr) => {
    const file = FILES[FILES.indexOf(square[0]) + df];
    const rank = Number(square[1]) + dr;
    return file && rank >= 1 && rank <= 8 ? file + rank : null;
  };

  // Squares a piece attacks, including the first occupied one in each direction.
  function attacks(position, from) {
    const [color, piece] = position[from];
    if (piece === 'p') return [-1, 1].map((df) => shift(from, df, color === 'w' ? 1 : -1)).filter(Boolean);
    const found = [];
    for (const [df, dr] of STEPS[piece]) {
      let square = shift(from, df, dr);
      while (square) {
        found.push(square);
        if (position[square] || piece === 'n' || piece === 'k') break;
        square = shift(square, df, dr);
      }
    }
    return found;
  }

  const kingSquare = (position, color) => Object.keys(position).find((s) => position[s] === color + 'k');
  const inCheck = (position, color) => {
    const king = kingSquare(position, color);
    return !!king && Object.keys(position).some((s) => position[s][0] !== color && attacks(position, s).includes(king));
  };

  // Squares a piece can go to, ignoring whether its own king would be left in check.
  // passed: the square a pawn just jumped over, for en passant.
  function destinations(position, from, passed) {
    const [color, piece] = position[from];
    const reach = attacks(position, from).filter((to) => position[to]?.[0] !== color);
    if (piece !== 'p') return reach;
    const forward = color === 'w' ? 1 : -1;
    const one = shift(from, 0, forward);
    const two = from[1] === (color === 'w' ? '2' : '7') ? shift(from, 0, 2 * forward) : null;
    const found = reach.filter((to) => position[to] || to === passed);
    if (one && !position[one]) {
      found.push(one);
      if (two && !position[two]) found.push(two);
    }
    return found;
  }

  // lastMove is needed only for en passant.
  function hasLegalMove(position, color, lastMove) {
    const jumped = lastMove?.piece === 'p' && Math.abs(lastMove.to[1] - lastMove.from[1]) === 2;
    const passed = jumped ? shift(lastMove.to, 0, color === 'w' ? 1 : -1) : null;
    return Object.keys(position).filter((s) => position[s][0] === color).some((from) =>
      destinations(position, from, passed).some((to) => {
        const next = { ...position, [to]: position[from] };
        delete next[from];
        if (to === passed && position[from][1] === 'p') delete next[lastMove.to];
        return !inCheck(next, color);
      }));
  }

  // Like findMove, but also separates two quick moves that were seen as one change (premoves, blitz).
  function findMoves(before, after, lastColor) {
    const single = findMove(before, after);
    if (single) return [single];
    for (const from of Object.keys(before).filter((s) => !after[s] && before[s][0] !== lastColor)) {
      for (const to of destinations(before, from)) {
        const middle = { ...before, [to]: before[from] };
        delete middle[from];
        const first = findMove(before, middle);
        const second = first && findMove(middle, after);
        if (second && second.color !== first.color && (second.castle || destinations(middle, second.from, null).includes(second.to))) {
          return [{ ...first, position: middle }, second];
        }
      }
    }
    return [];
  }

  // ───── EVENTS ─────
  const listeners = {};
  const emit = (name, detail) => {
    for (const fn of listeners[name] ?? []) {
      try { fn(detail); } catch (err) { console.error('[chess-events]', name, err); }
    }
  };

  let board = null;
  let position = {};
  let lastColor = null; // who moved last, when known
  let ended = false;
  let checking = 0; // timer id while the board is changing
  let stopWatching = () => {};
  let profile = null;
  const myColor = () => (profile.isFlipped(board) ? 'b' : 'w');

  const finish = (result) => {
    if (ended) return;
    ended = true;
    if (result === '1-0' || result === '0-1') emit((result === '1-0' ? 'w' : 'b') === myColor() ? 'win' : 'lose', { result });
    else emit('draw', { result });
  };

  const onMove = (move) => {
    lastColor = move.color;
    const mine = move.color === myColor();
    emit('move', { ...move, mine });
    if (move.captured) emit(mine ? 'capture' : 'captured', { square: move.victim, piece: move.captured, by: move.piece });
    if (move.castle) emit('castle', { square: move.to, mine });
    if (move.promotion) emit('promote', { square: move.to, piece: move.promotion, mine });

    const rival = other(move.color);
    const check = inCheck(position, rival);
    if (hasLegalMove(position, rival, move)) {
      ended = false;
      if (check) emit(mine ? 'check' : 'checked', { square: kingSquare(position, rival) });
    } else {
      finish(!check ? '1/2-1/2' : move.color === 'w' ? '1-0' : '0-1');
    }
  };

  function watch(el) {
    const CHECK_MS = 50;
    const WATCH_MS = 1000; // keep checking this long after the last change; longer than a move animation
    const GIVE_UP_MS = 500; // a change that isn't a move is accepted after this long (new game, jump in history)
    let pointerDown = false;
    let watchUntil = 0;
    let previous = null;
    let stableSince = 0;
    position = readPosition(el, profile) ?? {};

    // A position counts once two reads in a row agree, so a piece sliding past a square is not mistaken for a move.
    const check = () => {
      checking = 0;
      const next = pointerDown ? null : readPosition(el, profile); // a dragged piece isn't on a square yet
      if (!next || !previous || !isSame(next, previous)) {
        stableSince = performance.now();
      } else if (!isSame(next, position)) {
        const moves = findMoves(position, next, lastColor);
        for (const { position: between, ...move } of moves) {
          position = between ?? next;
          onMove(move);
        }
        if (!moves.length && performance.now() - stableSince > GIVE_UP_MS) {
          position = next;
          lastColor = null;
        }
      }
      previous = next;
      if (performance.now() < watchUntil) checking = setTimeout(check, CHECK_MS);
    };
    const schedule = () => {
      watchUntil = performance.now() + WATCH_MS;
      if (!checking) checking = setTimeout(check, CHECK_MS);
    };
    const down = (e) => {
      pointerDown = true;
      const square = pointToSquare(el.getBoundingClientRect(), e.clientX, e.clientY, profile.isFlipped(el));
      const kind = square && position[square];
      if (kind) emit('touch', { square, piece: kind[1], mine: kind[0] === myColor() });
    };
    const up = () => { pointerDown = false; schedule(); };

    const observer = new MutationObserver(schedule);
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    el.addEventListener('pointerdown', down, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', up, true);
    return () => {
      clearTimeout(checking);
      checking = 0;
      observer.disconnect();
      el.removeEventListener('pointerdown', down, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', up, true);
    };
  }

  // Sites swap boards and start new games without a page load.
  const tick = () => {
    const found = board?.isConnected && board.querySelector(profile.piece) ? { el: board, profile } : findBoard();
    const el = found?.el ?? null;
    if (el !== board) {
      stopWatching();
      profile = found?.profile ?? null;
      board = el;
      stopWatching = el ? watch(el) : () => {};
      ended = !!(el && profile.result?.(el));
      emit('board', { element: el });
    }
    if (!el || !profile.result || checking) return; // report the last move before the result
    const result = profile.result(el);
    if (result) finish(result);
    else ended = false;
  };

  // ───── PUBLIC API ─────
  window.chessEvents = {
    on: (name, fn) => { (listeners[name] ??= new Set()).add(fn); },
    off: (name, fn) => { listeners[name]?.delete(fn); },
    getBoard: () => board,
    getPosition: () => ({ ...position }),
    getMyColor: () => (board ? myColor() : null),
    // Where a square is on the screen, in viewport pixels
    getSquareRect: (square) => {
      if (!board) return null;
      const r = board.getBoundingClientRect();
      const size = r.width / 8;
      const flipped = profile.isFlipped(board);
      const file = FILES.indexOf(square[0]);
      const rank = Number(square[1]);
      return { left: r.left + (flipped ? 7 - file : file) * size, top: r.top + (flipped ? rank - 1 : 8 - rank) * size, size };
    },
  };

  tick();
  setInterval(tick, 1000);
})();
};

// ════════════════════════════════════════════════════════════
//  1. قوانین شطرنج
// ════════════════════════════════════════════════════════════
// قوانین شطرنج: از دو وضعیتِ پشتِ هم، حرکت و کیش و مات را پیدا می‌کند
const FILES = 'abcdefgh';
const isSame = (a, b) => {
  const squares = Object.keys(a);
  return squares.length === Object.keys(b).length && squares.every((s) => a[s] === b[s]);
};

// ───── MOVES ─────
function findMove(before, after) {
  const squares = new Set([...Object.keys(before), ...Object.keys(after)]);
  const arrived = [...squares].filter((s) => after[s] && after[s] !== before[s]);
  const left = [...squares].filter((s) => before[s] && !after[s]);

  if (arrived.length === 2 && left.length === 2) {
    const to = arrived.find((s) => after[s][1] === 'k');
    const from = left.find((s) => before[s][1] === 'k');
    const isCastle = to && from && from[0] === 'e' && 'cg'.includes(to[0]) && from[1] === to[1];
    return isCastle ? { color: after[to][0], piece: 'k', from, to, captured: null, victim: null, promotion: null, castle: true } : null;
  }
  if (arrived.length !== 1) return null;

  const to = arrived[0];
  const color = after[to][0];
  const from = left.find((s) => before[s][0] === color);
  if (!from || left.length > 2) return null;
  const piece = before[from][1];
  const promotion = after[to][1] !== piece ? after[to][1] : null;
  if (promotion && (piece !== 'p' || !'18'.includes(to[1]))) return null;

  const other = left.find((s) => s !== from);
  if (other && (piece !== 'p' || before[to] || other !== to[0] + from[1])) return null;
  const victim = before[to] ? to : other || null;
  return { color, piece, from, to, captured: victim ? before[victim][1] : null, victim, promotion, castle: false };
}

// ───── RULES ─────
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const STEPS = { n: KNIGHT, b: DIAGONAL, r: STRAIGHT, q: [...DIAGONAL, ...STRAIGHT], k: [...DIAGONAL, ...STRAIGHT] };
const other = (color) => (color === 'w' ? 'b' : 'w');
const shift = (square, df, dr) => {
  const file = FILES[FILES.indexOf(square[0]) + df];
  const rank = Number(square[1]) + dr;
  return file && rank >= 1 && rank <= 8 ? file + rank : null;
};

function attacks(position, from) {
  const [color, piece] = position[from];
  if (piece === 'p') return [-1, 1].map((df) => shift(from, df, color === 'w' ? 1 : -1)).filter(Boolean);
  const found = [];
  for (const [df, dr] of STEPS[piece]) {
    let square = shift(from, df, dr);
    while (square) {
      found.push(square);
      if (position[square] || piece === 'n' || piece === 'k') break;
      square = shift(square, df, dr);
    }
  }
  return found;
}

const kingSquare = (position, color) => Object.keys(position).find((s) => position[s] === color + 'k');
const inCheck = (position, color) => {
  const king = kingSquare(position, color);
  return !!king && Object.keys(position).some((s) => position[s][0] !== color && attacks(position, s).includes(king));
};

function destinations(position, from, passed) {
  const [color, piece] = position[from];
  const reach = attacks(position, from).filter((to) => position[to]?.[0] !== color);
  if (piece !== 'p') return reach;
  const forward = color === 'w' ? 1 : -1;
  const one = shift(from, 0, forward);
  const two = from[1] === (color === 'w' ? '2' : '7') ? shift(from, 0, 2 * forward) : null;
  const found = reach.filter((to) => position[to] || to === passed);
  if (one && !position[one]) {
    found.push(one);
    if (two && !position[two]) found.push(two);
  }
  return found;
}

function hasLegalMove(position, color, lastMove) {
  const jumped = lastMove?.piece === 'p' && Math.abs(lastMove.to[1] - lastMove.from[1]) === 2;
  const passed = jumped ? shift(lastMove.to, 0, color === 'w' ? 1 : -1) : null;
  return Object.keys(position).filter((s) => position[s][0] === color).some((from) =>
    destinations(position, from, passed).some((to) => {
      const next = { ...position, [to]: position[from] };
      delete next[from];
      if (to === passed && position[from][1] === 'p') delete next[lastMove.to];
      return !inCheck(next, color);
    }));
}

function findMoves(before, after, lastColor) {
  const single = findMove(before, after);
  if (single) return [single];
  for (const from of Object.keys(before).filter((s) => !after[s] && before[s][0] !== lastColor)) {
    for (const to of destinations(before, from)) {
      const middle = { ...before, [to]: before[from] };
      delete middle[from];
      const first = findMove(before, middle);
      const second = first && findMove(middle, after);
      if (second && second.color !== first.color && (second.castle || destinations(middle, second.from, null).includes(second.to))) {
        return [{ ...first, position: middle }, second];
      }
    }
  }
  return [];
}

// ════════════════════════════════════════════════════════════
//  2. هسته
// ════════════════════════════════════════════════════════════
// هسته: صفحه را می‌خواند، رویدادها را خبر می‌دهد و افزونه‌ها را اجرا می‌کند
const listeners = {};
const emit = (name, detail) => {
  for (const fn of listeners[name] ?? []) {
    try { fn(detail); } catch (err) { console.error('[blackhole]', name, err); }
  }
};
const on = (names, fn) => { for (const n of [names].flat()) (listeners[n] ??= new Set()).add(fn); };
const off = (name, fn) => { listeners[name]?.delete(fn); };

// ── خواندنِ صفحه ──
const PIECE = '.piece[data-piece]';
let board = null;
let position = {};
let lastColor = null;
let ended = false;
const scope = {};   // روی تخته‌های دیگر، chess-events خودش را اینجا می‌گذارد
const myColor = () => (scope.chessEvents ? scope.chessEvents.getMyColor() : board.classList.contains('flipped') ? 'b' : 'w');
const positionNow = () => (scope.chessEvents ? scope.chessEvents.getPosition() : { ...position });
const cell = (square) => board?.querySelector('[data-sq="' + square + '"]');
const pieceAt = (square) => cell(square)?.querySelector(PIECE);
const eachPiece = (fn) => { for (const el of board.querySelectorAll(PIECE)) fn(el, el.dataset.piece, el.parentElement.dataset.sq); };
const readPosition = () => { const found = {}; eachPiece((el, kind, square) => { found[square] = kind; }); return found; };
const getSquareRect = (square) => {
  if (scope.chessEvents) return scope.chessEvents.getSquareRect(square);
  const r = cell(square)?.getBoundingClientRect();
  return r ? { left: r.left, top: r.top, size: r.width } : null;
};

const onMove = (move) => {
  lastColor = move.color;
  const mine = move.color === myColor();
  emit('move', { ...move, mine });
  if (move.captured) emit(mine ? 'capture' : 'captured', { square: move.victim, piece: move.captured, by: move.piece });
  if (move.castle) emit('castle', { square: move.to, mine });
  if (move.promotion) emit('promote', { square: move.to, piece: move.promotion, mine });
  const rival = other(move.color);
  const king = kingSquare(position, rival);
  const check = inCheck(position, rival);
  if (hasLegalMove(position, rival, move)) {
    ended = false;
    if (check) emit(mine ? 'check' : 'checked', { square: king });
  } else if (!ended) {
    ended = true;
    if (check) emit(mine ? 'win' : 'lose', { result: move.color === 'w' ? '1-0' : '0-1', king });
    else emit('draw', { result: '1/2-1/2' });
  }
};
const observer = new MutationObserver(() => {
  emit('render');
  observer.takeRecords();   // تغییری که افزونه‌ها دادند
  const next = readPosition();
  if (isSame(next, position)) return;
  const moves = findMoves(position, next, lastColor);
  if (!moves.length) { position = next; lastColor = null; ended = false; emit('reset'); return; }   // بازیِ تازه یا پرش
  for (const { position: between, ...move } of moves) { position = between ?? next; onMove(move); }
});

// روی تخته‌های دیگر خواندنِ صفحه و رویدادها کارِ chess-events است؛ اینجا فقط به افزونه‌ها می‌رسد
const useChessEvents = () => {
  startChessEvents(scope);
  const events = scope.chessEvents;
  board = events.getBoard();
  events.on('board', ({ element }) => { board = element; emit('board', { element }); });
  for (const name of ['touch', 'move', 'capture', 'captured', 'castle', 'promote', 'check', 'checked', 'draw']) events.on(name, (d) => emit(name, d));
  for (const name of ['win', 'lose']) {
    events.on(name, (d) => emit(name, { ...d, king: kingSquare(positionNow(), d.result === '1-0' ? 'b' : 'w') }));
  }
};

// ── صدا ──
let audioContext = null;
const decoded = {};
const playDecoded = async (url) => {   // بعضی سایت‌ها پخشِ فایلِ داخلی را می‌بندند؛ این راه به آن بستگی ندارد
  audioContext ??= new AudioContext();
  if (!decoded[url]) decoded[url] = await audioContext.decodeAudioData(Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)).buffer);
  const source = audioContext.createBufferSource();
  source.buffer = decoded[url];
  source.connect(audioContext.destination);
  source.start();
};

// ── ابزارِ افزونه‌ها ──
const addCss = (text) => { const s = document.createElement('style'); s.textContent = text; document.documentElement.appendChild(s); };
const mark = (square, cls, ms, text) => {   // یک عنصرِ موقت روی یک خانه
  const r = getSquareRect(square);
  if (!r) return;
  const d = document.createElement('div');
  d.className = 'bhfx ' + cls;
  d.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.size}px;height:${r.size}px`;
  if (text) d.textContent = text;
  document.documentElement.appendChild(d);
  setTimeout(() => d.remove(), ms);
};
const fileKey = (id, name) => 'file:' + id + ':' + name;
const optionKey = (id, name) => 'opt:' + id + ':' + name;
const optionOf = (addon, name) => {
  const o = addon.options[name], v = GM_getValue(optionKey(addon.id, name), o.default);
  return v in o.values ? v : o.default;
};
const toolsFor = (addon) => {
  const audio = {};
  const file = (name) => GM_getValue(fileKey(addon.id, name), '') || addon.files?.[name]?.default?.() || '';
  const load = (name) => { const url = audio[name] ? '' : file(name); if (url) audio[name] = new Audio(url); return audio[name]; };
  return {
    on, mark, pieceAt, eachPiece, getSquareRect, file, option: (name) => optionOf(addon, name),
    getPosition: positionNow,
    getMyColor: () => (board ? myColor() : null),
    play: (name) => { const a = load(name); if (a) { a.currentTime = 0; a.play().catch((err) => { if (err.name === 'NotSupportedError') playDecoded(a.src).catch(() => {}); }); } },
    preload: () => setTimeout(() => Object.keys(addon.files ?? {}).forEach(load), 300),
  };
};

// ── فهرستِ افزونه‌ها ──
const addons = new Map();
const fits = (addon) => OURS || !addon.onlyOurs;   // onlyOurs: فقط در بازیِ خودمان
const register = (addon, mine) => {
  if (!addon || !/^[\w-]+$/.test(addon.id ?? '')) throw new Error('id افزونه باید فقط حرف انگلیسی، عدد، - یا _ باشد.');
  addons.set(addon.id, { ...addon, mine });
};
const BH = { addon: (a) => register(a, false) };
const readAddonFile = (code) => {   // کدِ یک فایلِ افزونه → خودِ افزونه
  let found = null;
  new Function('BH', code)({ addon: (a) => { found = a; } });
  if (!found) throw new Error('این فایل افزونه نیست: BH.addon در آن پیدا نشد.');
  return found;
};

// ════════════════════════════════════════════════════════════
//  3. افزونه: ظاهر
// ════════════════════════════════════════════════════════════
// افزونه‌ی ظاهر: تم بازی را پیش از بالا آمدنِ صفحه انتخاب می‌کند
BH.addon({
  id: 'theme',
  onlyOurs: true,
  name: 'ظاهر بازی',
  early() {
    const DEFAULT = 'cc';   // cc کلاسیک کامل · green سبز کلاسیک · plain بهانه‌گیر · space فضایی · '' انتخابِ خودِ بازی
    const theme = GM_getValue('theme', DEFAULT);
    if (theme) try { localStorage.setItem('eh.theme', theme); } catch {}
    const names = { cc: 'کلاسیک کامل', green: 'سبز کلاسیک', plain: 'بهانه‌گیر', space: 'فضایی', '': 'انتخابِ خودِ بازی' };
    for (const [id, name] of Object.entries(names)) {
      GM_registerMenuCommand('ظاهر: ' + name, () => { GM_setValue('theme', id); location.reload(); });
    }
  },
});

// ════════════════════════════════════════════════════════════
//  4. افزونه: مهره‌ها
// ════════════════════════════════════════════════════════════
// افزونه‌ی مهره‌ها: مهره‌هایی که خودتان کشیده‌اید
const PIECES = {"wp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#d2cfc8\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","wn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#d2cfc8\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#ffffff\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#4f4c48\"/><clipPath id=\"wn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#d2cfc8\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#ffffff\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wr":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wr0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#d2cfc8\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#d2cfc8\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#ffffff\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#d2cfc8\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#ffffff\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#d2cfc8\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#ffffff\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"wk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#454340\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","bn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#454340\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#7f7a77\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#24221f\"/><clipPath id=\"bn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#454340\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#7f7a77\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","br":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"br0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#454340\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#454340\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#7f7a77\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#454340\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#7f7a77\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#454340\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#7f7a77\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"bk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>"};
BH.addon({
  id: 'pieces',
  name: 'مهره‌های من',
  css: `
    .pc.own { filter: none !important; }
    /* اندازه‌ها از خودِ صفحه‌ی شطرنج حساب می‌شوند تا روی گوشی و ویندوز متناسب بمانند */
    #board { container-type: inline-size; }
    html.fx-ext .piece svg.own { inset: 0; width: 100%; height: 100%; }
    html.fx-ext .sq .coord { font-size: max(9px, 2.4cqw); }
    html.fx-ext .sq .coord.rank { top: 4%; left: 4%; }
    html.fx-ext .sq .coord.file { bottom: 3%; right: 5%; }
  `,
  // تخته‌های دیگر: جای مهره‌ها دستِ خودِ سایت است؛ فقط تصویرشان عوض می‌شود
  otherCss() {
    const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
    const kinds = Object.keys(PIECES);
    const url = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}")`;
    const each = (rule) => kinds.map((k) => rule(k, `var(--bh-${k})`)).join('\n');
    const own = ':is(#board, .chess-board)';
    return `:root { ${kinds.map((k) => `--bh-${k}: ${url(PIECES[k])};`).join(' ')} }
      ${each((k, v) => `wc-chess-board .piece.${k}, cg-board piece.${k[0] === 'w' ? 'white' : 'black'}.${NAMES[k[1]]} { background-image: ${v} !important; }`)}
      ${each((k, v) => `:is(.board-b72b1, #board, .chess-board) img[data-piece="${k}" i] { content: ${v}; }`)}
      ${each((k, v) => `${own} [data-piece="${k}" i]:not(img) { background: ${v} center / contain no-repeat !important; }`)}
      ${own} [data-piece]:not(img) { color: transparent !important; text-shadow: none !important; }
      ${own} [data-piece]:not(img) > * { visibility: hidden !important; }`;
  },
  start({ on, eachPiece }) {
    if (!OURS) return;
    const ready = {};
    const make = (kind) => {   // هر مهره یک بار ساخته و بعد کپی می‌شود
      if (!ready[kind]) { ready[kind] = document.createElement('template'); ready[kind].innerHTML = PIECES[kind]; }
      return ready[kind].content.cloneNode(true);
    };
    on('render', () => eachPiece((el, kind) => { if (!el.querySelector('.own')) el.replaceChildren(make(kind)); }));
  },
});

// ════════════════════════════════════════════════════════════
//  5. افزونه: سرنخ
// ════════════════════════════════════════════════════════════
// افزونه‌ی سرنخ: سایت بدونِ این افزونه سرنخ ندارد. موتورِ «سبک خودتان» داخلِ همین اسکریپت است (src/engine)؛ متنش را به صفحه می‌دهیم تا در یک رشته‌ی جدا اجرا شود.
// در بازیِ آنلاین با آدمِ دیگر، سایت سرنخ نمی‌دهد.
BH.addon({
  id: 'hint',
  onlyOurs: true,   // روی سایت‌های دیگر حریف آدم است؛ آنجا حرکت پیشنهاد نمی‌شود
  name: 'سرنخ',
  options: {
    model: { name: 'مدل', default: 'style', values: {   // همه بدونِ اینترنت هم کار می‌کنند
      style: 'سبک خودتان', auto: 'خودکار', strong: 'قوی (Stockfish)', fast: 'سریع (Stockfish)', simple: 'ساده و سبک',
    } },
  },
  css: `
    .pc.own .shade { transition: opacity 5s ease; }        /* سرعتِ کم‌رنگ شدن */
    .sq.hint-from .pc.own .shade { opacity: .4; }          /* مقدارِ کم‌رنگ شدن */
  `,
  early({ option }) {
    const code = document.createElement('script');
    code.type = 'text/plain';   // خودش اجرا نمی‌شود
    code.id = 'code-style-worker';
    code.textContent = STYLE_ENGINE;
    document.documentElement.append(code);
    document.documentElement.dataset.hintModel = option('model');
    document.documentElement.classList.add('fx-hint');
  },
  start() { window.dispatchEvent(new Event('fx-hint')); },   // اگر صفحه زودتر از اسکریپت بالا آمده باشد
});

// ════════════════════════════════════════════════════════════
//  6. افزونه: افکت‌ها
// ════════════════════════════════════════════════════════════
// افزونه‌ی افکت‌ها: «سیییگ»، حلقه، تپشِ کیش و مات، فرودِ مهره
BH.addon({
  id: 'effects',
  name: 'افکت‌های تصویری',
  css: `
    .bhfx-zing { display: grid; place-items: center; white-space: nowrap;
      font: 900 clamp(20px, 5.4vw, 38px)/1 Abar, Vazirmatn, Tahoma, sans-serif; color: #fff3d9;
      -webkit-text-stroke: 1.5px #7a2c08; text-shadow: 0 3px 0 #c85a18; animation: bhfx-zing .95s cubic-bezier(.2,.9,.2,1) both; }
    @keyframes bhfx-zing {
      0%   { transform: scale(.2) rotate(-14deg) skewX(-18deg); opacity: 0; }
      18%  { transform: translateY(-12%) scale(1.25) rotate(-8deg) skewX(-10deg); opacity: 1; }
      42%  { transform: translate(3%, -14%) scale(1.14) rotate(-6deg) skewX(-10deg); }
      70%  { transform: translateY(-28%) scale(1.08) rotate(-8deg) skewX(-10deg); opacity: 1; }
      100% { transform: translateY(-70%) scale(.9) rotate(-8deg) skewX(-10deg); opacity: 0; } }
    .bhfx-ring { border-radius: 50%; border: 4px solid rgba(255,160,80,.9); animation: bhfx-ring .5s ease-out both; }
    @keyframes bhfx-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
    .bhfx-check { background: radial-gradient(circle, rgba(255,60,60,.75), rgba(255,60,60,0) 70%); animation: bhfx-pulse .45s ease-in-out 3 alternate both; }
    .bhfx-mate { background: radial-gradient(circle, rgba(255,40,40,.95), rgba(120,0,0,0) 70%); animation: bhfx-pulse .6s ease-in-out 6 alternate both; }
    @keyframes bhfx-pulse { from { transform: scale(.8); opacity: .3; } to { transform: scale(1.35); opacity: 1; } }
    .bhfx-touch { border-radius: 18%; box-shadow: inset 0 0 0 3px rgba(150,200,255,.85); animation: bhfx-fade .35s ease-out both; }
    @keyframes bhfx-fade { from { opacity: 1; } to { opacity: 0; } }
  `,
  start({ on, mark, pieceAt }) {
    const land = (square) => pieceAt(square)?.animate(
      [{ transform: 'translateY(-16%) scale(1.14)' }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
    on('move', (m) => land(m.to));
    on('castle', (m) => land((m.square[0] === 'g' ? 'f' : 'd') + m.square[1]));   // رخِ قلعه
    on(['capture', 'captured'], (m) => { mark(m.square, 'bhfx-ring', 520); mark(m.square, 'bhfx-zing', 1000, 'سیییگ'); });
    on(['check', 'checked'], (m) => mark(m.square, 'bhfx-check', 1400));
    on(['win', 'lose'], (m) => mark(m.king, 'bhfx-mate', 3700));
    on('touch', (m) => mark(m.square, 'bhfx-touch', 360));
  },
});

// ════════════════════════════════════════════════════════════
//  7. افزونه: صداها
// ════════════════════════════════════════════════════════════
// افزونه‌ی صداها: از هر حرکت فقط مهم‌ترین صدا پخش می‌شود
BH.addon({
  id: 'sounds',
  name: 'صداها',
  files: {   // هر کدام را می‌شود از پنل با فایلِ خودتان عوض کرد
    capture: { name: 'صدای زدن مهره', default: () => SOUNDS.capture },
    check: { name: 'صدای کیش', default: () => SOUNDS.check },
    mate: { name: 'صدای مات', default: () => SOUNDS.mate },
  },
  start({ on, play, preload }) {
    const RANK = { capture: 1, check: 2, mate: 3 };
    let want = null;
    const sound = (name) => () => {
      if (!want) queueMicrotask(() => { play(want); want = null; });
      if (!want || RANK[name] > RANK[want]) want = name;
    };
    on(['capture', 'captured'], sound('capture'));
    on(['check', 'checked'], sound('check'));
    on(['win', 'lose'], sound('mate'));
    preload();   // تا اولین صدا دیر نرسد
  },
});

// ════════════════════════════════════════════════════════════
//  8. پنل افزونه‌ها
// ════════════════════════════════════════════════════════════
// پنلِ افزونه‌ها: روشن و خاموش، بارگذاریِ فایل، حذف
const loadProblems = [];
const readFile = (file, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('فایل خوانده نشد.')); r[how](file); });
function openPanel() {
  document.getElementById('bh-panel')?.remove();
  const host = document.createElement('div');
  host.id = 'bh-panel';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host { all: initial; }
    .back { position: fixed; inset: 0; z-index: 2147483600; background: rgba(0,0,0,.6); display: grid; place-items: center; padding: 12px; }
    section { direction: rtl; box-sizing: border-box; width: min(440px, 100%); max-height: 92vh; overflow: auto; background: #262421; color: #fff;
      border-radius: 8px; padding: 16px; font: 15px/1.6 Abar, Vazirmatn, Tahoma, sans-serif; }
    h2 { margin: 0 0 8px; font-size: 19px; }
    .card { background: #312e2b; border-radius: 6px; padding: 8px 12px; margin: 8px 0; }
    .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px; }
    .row > span, .row > label { flex: 1; } .row > label { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 700; }
    input[type=checkbox] { width: 22px; height: 22px; accent-color: #81b64c; }
    select { min-height: 40px; max-width: 65%; padding: 0 10px; border: 1px solid #5a5754; border-radius: 6px; background: #4a4744; color: #fff; font: inherit; }
    input[type=file] { display: none; }
    button, .up { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 14px; border: 0; border-radius: 6px;
      background: #4a4744; color: #fff; font: inherit; font-weight: 700; cursor: pointer; flex: none !important; }
    .main { background: #81b64c; color: #17210c; }
    .msg { min-height: 1.6em; margin: 6px 0; color: #fa9a90; white-space: pre-line; }
  </style><div class="back"><section role="dialog" aria-label="افزونه‌ها"><h2>افزونه‌ها</h2><div class="list"></div>
    <p class="msg" role="alert"></p><div class="row"><label class="up main">بارگذاری فایل افزونه<input type="file" class="new"></label><button class="done">ذخیره و بستن</button></div></section></div>`;
  const $ = (q) => root.querySelector(q);
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const say = (t) => { $('.msg').textContent = t; };
  let dirty = false;
  const draw = () => {
    $('.list').textContent = '';
    const offList = GM_getValue('off', []), saved = GM_getValue('addons', {});
    for (const a of [...addons.values()].filter(fits)) {
      const card = make('div', '', 'card'), row = make('div', '', 'row'), label = make('label'), box = make('input');
      box.type = 'checkbox'; box.checked = !offList.includes(a.id);
      box.onchange = () => { dirty = true; GM_setValue('off', box.checked ? GM_getValue('off', []).filter((x) => x !== a.id) : [...GM_getValue('off', []), a.id]); };
      label.append(box, a.name || a.id); row.append(label);
      if (saved[a.id]) {
        const del = make('button', 'حذف');
        del.onclick = () => { const all = GM_getValue('addons', {}); delete all[a.id]; GM_setValue('addons', all); for (const n of Object.keys(a.files ?? {})) GM_setValue(fileKey(a.id, n), ''); location.reload(); };
        row.append(del);
      }
      card.append(row);
      for (const [name, o] of Object.entries(a.options ?? {})) {
        const line = make('label', '', 'row pick'), list = make('select');
        for (const [v, text] of Object.entries(o.values)) { const op = make('option', text); op.value = v; list.append(op); }
        list.value = optionOf(a, name);
        list.onchange = () => { GM_setValue(optionKey(a.id, name), list.value); dirty = true; };
        line.append(make('span', o.name || name), list); card.append(line);
      }
      for (const [name, f] of Object.entries(a.files ?? {})) {
        const line = make('div', '', 'row'), own = !!GM_getValue(fileKey(a.id, name), '');
        line.append(make('span', (f.name || name) + (own ? ' (فایل شما)' : '')));
        const up = make('label', 'عوض کردن', 'up'), pick = make('input');
        pick.type = 'file';
        pick.onchange = async () => {
          try {
            const file = pick.files[0];
            if (!file) return;
            if (file.size > 2e6) throw new Error('حجم فایل باید کمتر از ۲ مگابایت باشد.');
            GM_setValue(fileKey(a.id, name), await readFile(file, 'readAsDataURL'));
            dirty = true; say(''); draw();
          } catch (err) { say(err.message); }
        };
        up.append(pick); line.append(up);
        if (own) { const back = make('button', 'برگرداندن'); back.onclick = () => { GM_setValue(fileKey(a.id, name), ''); dirty = true; draw(); }; line.append(back); }
        card.append(line);
      }
      $('.list').append(card);
    }
  };
  $('.new').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const code = await readFile(file, 'readAsText');
      const a = readAddonFile(code);
      register(a, true);
      GM_setValue('addons', { ...GM_getValue('addons', {}), [a.id]: code });
      dirty = true; say(''); draw();
    } catch (err) { say('این فایل اضافه نشد: ' + err.message); }
  };
  $('.done').onclick = () => { host.remove(); if (dirty) location.reload(); };
  draw();
  say(loadProblems.join('\n'));
  document.documentElement.appendChild(host);
}

// ════════════════════════════════════════════════════════════
//  9. شروع
// ════════════════════════════════════════════════════════════
// شروع: افزونه‌های روشن را اجرا می‌کند
for (const [id, code] of Object.entries(GM_getValue('addons', {}))) {   // فایل‌هایی که خودتان بارگذاری کرده‌اید
  try { register(readAddonFile(code), true); } catch (err) { loadProblems.push(id + ': ' + err.message); }
}
GM_registerMenuCommand('افزونه‌ها', openPanel);
if (OURS) document.documentElement.classList.add('fx-ext');   // صفحه صدا و افکتِ خودش را نمی‌سازد
addCss(`.bhfx { position: fixed; pointer-events: none; z-index: 2147483000; will-change: transform, opacity; }
  @media (prefers-reduced-motion: reduce) { .bhfx { animation-duration: .01s !important; } }`);
const disabled = GM_getValue('off', []);
const active = [...addons.values()].filter(fits).filter((a) => !disabled.includes(a.id)).map((a) => ({ a, tools: toolsFor(a) }));
const run = (step) => {
  for (const { a, tools } of active) {
    try { a[step]?.(tools); } catch (err) { loadProblems.push(a.id + ': ' + err.message); console.error('[blackhole]', a.id, err); }
  }
};
for (const { a } of active) {
  const css = OURS ? a.css : a.otherCss?.() ?? (a.ownSiteCss ? '' : a.css);
  if (css) addCss(css);
}
run('early');
if (OURS) window.chessEvents = { on, off, getBoard: () => board, getPosition: positionNow, getMyColor: () => (board ? myColor() : null), getSquareRect };
const start = () => {
  if (!OURS) { run('start'); useChessEvents(); return; }
  board = document.querySelector('#board');
  if (!board) return;
  run('start');
  emit('render');
  position = readPosition();
  observer.observe(board, { childList: true, subtree: true });
  board.addEventListener('pointerdown', (e) => {
    const square = e.target.closest('[data-sq]')?.dataset.sq;
    const kind = square && position[square];
    if (kind) emit('touch', { square, piece: kind[1], mine: kind[0] === myColor() });
  }, { capture: true, passive: true });
  emit('board', { element: board });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
});
})();
