// موتورِ «سبکِ خودتان»: قوانین، جست‌وجو، تله و خواندنِ حریف. متنِ اصلیِ ربات بدونِ تغییر است؛ فقط خطِ آخر (export) اضافه شده.
// Chess rules + search. No dependencies; runs in Node, a page or a worker.
// Board is 0x88: square = rank * 16 + file, a1 = 0. Pieces: 1..6 = P N B R Q K, +8 for black.
// Move = from | to << 7 | promotion << 14 | flag << 17 (flag: 1 en passant, 2 castling, 3 double push).
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const MATE = 30000;
const INF = 32000;
const VALUE = [0, 100, 320, 330, 500, 900, 0];
const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];
const DIAG = [17, 15, -17, -15];
const LINE = [16, 1, -16, -1];
const ALL = [...DIAG, ...LINE];
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const mFrom = (m) => m & 127;
const mTo = (m) => (m >> 7) & 127;
const mPromo = (m) => (m >> 14) & 7;
const mFlag = (m) => (m >> 17) & 3;
const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const sqFrom = (n) => (Number(n[1]) - 1) * 16 + n.charCodeAt(0) - 97;

// Piece-square tables, seen from white, first row = rank 8.
const PST = [null,
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
];
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const PASSED = [0, 5, 10, 20, 40, 70, 120, 0];

function createEngine(fen = START) {
  const board = new Uint8Array(128);
  const kings = [0, 0];
  let side = 0, castling = 0, ep = -1, half = 0, full = 1, lo = 0, hi = 0;
  const stack = [];

  // ── hashing ──
  let seed = 20261229;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const zLo = new Int32Array(16 * 128), zHi = new Int32Array(16 * 128);
  for (let i = 0; i < zLo.length; i++) { zLo[i] = rnd(); zHi[i] = rnd(); }
  const zcLo = Int32Array.from({ length: 16 }, rnd), zcHi = Int32Array.from({ length: 16 }, rnd);
  const zeLo = Int32Array.from({ length: 128 }, rnd), zeHi = Int32Array.from({ length: 128 }, rnd);
  const zsLo = rnd(), zsHi = rnd();
  const flip = (p, s) => { lo ^= zLo[p * 128 + s]; hi ^= zHi[p * 128 + s]; };
  const put = (p, s) => { board[s] = p; flip(p, s); };
  const lift = (s) => { flip(board[s], s); board[s] = 0; };
  const flipState = () => { lo ^= zcLo[castling]; hi ^= zcHi[castling]; if (ep >= 0) { lo ^= zeLo[ep]; hi ^= zeHi[ep]; } };

  function load(text) {
    const [rows, turn, rights, epName, h, f] = text.trim().split(/\s+/);
    board.fill(0); stack.length = 0; lo = 0; hi = 0;
    rows.split('/').forEach((row, i) => {
      let s = (7 - i) * 16;
      for (const c of row) {
        if (c >= '1' && c <= '8') { s += Number(c); continue; }
        const type = 'pnbrqk'.indexOf(c.toLowerCase()) + 1;
        const p = type + (c === c.toLowerCase() ? 8 : 0);
        put(p, s);
        if (type === K) kings[p >> 3] = s;
        s++;
      }
    });
    side = turn === 'b' ? 1 : 0;
    castling = 0;
    if (rights) for (const c of rights) castling |= { K: 1, Q: 2, k: 4, q: 8 }[c] || 0;
    ep = epName && epName !== '-' ? sqFrom(epName) : -1;
    half = Number(h) || 0; full = Number(f) || 1;
    flipState();
    if (side) { lo ^= zsLo; hi ^= zsHi; }
  }

  function toFen() {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', gap = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[r * 16 + f];
        if (!p) { gap++; continue; }
        if (gap) { row += gap; gap = 0; }
        const c = 'pnbrqk'[(p & 7) - 1];
        row += p > 8 ? c : c.toUpperCase();
      }
      rows.push(row + (gap || ''));
    }
    const rights = ['K', 'Q', 'k', 'q'].filter((_, i) => castling & (1 << i)).join('') || '-';
    return `${rows.join('/')} ${side ? 'b' : 'w'} ${rights} ${ep >= 0 ? sqName(ep) : '-'} ${half} ${full}`;
  }

  // ── rules ──
  function attacked(s, by) {
    const c = by * 8;
    const d = by ? 16 : -16;
    for (const x of [s + d - 1, s + d + 1]) if (!(x & 0x88) && board[x] === P + c) return true;
    for (const o of KNIGHT) { const x = s + o; if (!(x & 0x88) && board[x] === N + c) return true; }
    for (let i = 0; i < 8; i++) {
      const o = ALL[i];
      let x = s + o;
      if (!(x & 0x88) && board[x] === K + c) return true;
      while (!(x & 0x88)) {
        const p = board[x];
        if (p) {
          if (p === Q + c || p === (i < 4 ? B : R) + c) return true;
          break;
        }
        x += o;
      }
    }
    return false;
  }
  const inCheck = () => attacked(kings[side], side ^ 1);

  function generate(capturesOnly) {
    const out = [];
    const c = side * 8;
    const pawnMoves = (from, to, flag) => {
      const r = to >> 4;
      if (r === 0 || r === 7) for (const pr of [Q, N, R, B]) out.push(from | to << 7 | pr << 14);
      else out.push(from | to << 7 | flag << 17);
    };
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = board[s];
      if (!p || p >> 3 !== side) continue;
      const t = p & 7;
      if (t === P) {
        const d = side ? -16 : 16;
        const one = s + d;
        const last = one >> 4 === 0 || one >> 4 === 7;
        if (!board[one] && (!capturesOnly || last)) {
          pawnMoves(s, one, 0);
          if (s >> 4 === (side ? 6 : 1) && !board[one + d]) pawnMoves(s, one + d, 3);
        }
        for (const x of [one - 1, one + 1]) {
          if (x & 0x88) continue;
          if (board[x] && board[x] >> 3 !== side) pawnMoves(s, x, 0);
          else if (x === ep) pawnMoves(s, x, 1);
        }
        continue;
      }
      const steps = t === N ? KNIGHT : t === B ? DIAG : t === R ? LINE : ALL;
      for (const o of steps) {
        let x = s + o;
        while (!(x & 0x88)) {
          const target = board[x];
          if (target) {
            if (target >> 3 !== side) out.push(s | x << 7);
            break;
          }
          if (!capturesOnly) out.push(s | x << 7);
          if (t === N || t === K) break;
          x += o;
        }
      }
      if (t === K && !capturesOnly) {
        const home = side * 112 + 4;
        if (s !== home || attacked(home, side ^ 1)) continue;
        const rights = castling >> (side * 2);
        if (rights & 1 && board[home + 3] === R + c && !board[home + 1] && !board[home + 2] && !attacked(home + 1, side ^ 1)) out.push(s | (home + 2) << 7 | 2 << 17);
        if (rights & 2 && board[home - 4] === R + c && !board[home - 1] && !board[home - 2] && !board[home - 3] && !attacked(home - 1, side ^ 1)) out.push(s | (home - 2) << 7 | 2 << 17);
      }
    }
    return out;
  }

  const lostRights = (s) => (s === 0 ? 2 : s === 4 ? 3 : s === 7 ? 1 : s === 112 ? 8 : s === 116 ? 12 : s === 119 ? 4 : 0);

  // Plays a pseudo-legal move. Returns false (and undoes it) if it leaves the king in check.
  function make(m) {
    const from = mFrom(m), to = mTo(m), flag = mFlag(m), promo = mPromo(m);
    const piece = board[from];
    const capSq = flag === 1 ? to + (side ? 16 : -16) : to;
    const captured = board[capSq];
    stack.push({ m, captured, castling, ep, half, lo, hi });
    flipState();
    if (captured) lift(capSq);
    lift(from);
    put(promo ? promo + side * 8 : piece, to);
    if ((piece & 7) === K) kings[side] = to;
    if (flag === 2) {
      const [a, b] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
      const rook = board[a];
      lift(a); put(rook, b);
    }
    castling &= ~(lostRights(from) | lostRights(to));
    ep = flag === 3 ? (from + to) >> 1 : -1;
    half = captured || (piece & 7) === P ? 0 : half + 1;
    full += side;
    flipState();
    side ^= 1; lo ^= zsLo; hi ^= zsHi;
    if (attacked(kings[side ^ 1], side)) { unmake(); return false; }
    return true;
  }
  function unmake() {
    const u = stack.pop();
    side ^= 1;
    if (u.m === 0) { ({ ep, half, lo, hi } = u); return; }
    const from = mFrom(u.m), to = mTo(u.m), flag = mFlag(u.m);
    const piece = mPromo(u.m) ? P + side * 8 : board[to];
    board[to] = 0;
    board[from] = piece;
    if (u.captured) board[flag === 1 ? to + (side ? 16 : -16) : to] = u.captured;
    if ((piece & 7) === K) kings[side] = from;
    if (flag === 2) {
      const [a, b] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
      board[a] = board[b]; board[b] = 0;
    }
    full -= side;
    ({ castling, ep, half, lo, hi } = u);
  }
  function makeNull() {
    stack.push({ m: 0, captured: 0, castling, ep, half, lo, hi });
    if (ep >= 0) { lo ^= zeLo[ep]; hi ^= zeHi[ep]; }
    ep = -1; half++;
    side ^= 1; lo ^= zsLo; hi ^= zsHi;
  }

  const legalMoves = () => generate(false).filter((m) => make(m) && (unmake(), true));

  function repetitions() {
    let n = 1;
    for (let i = stack.length - 2; i >= 0 && i >= stack.length - half; i -= 2) if (stack[i].lo === lo && stack[i].hi === hi) n++;
    return n;
  }
  function bareDraw() {
    let minor = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = board[s] & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N || t === B) minor++;
    }
    return minor < 2;
  }
  // null while the game goes on; otherwise { winner: 0 | 1 | null, reason }
  function result() {
    if (!legalMoves().length) return inCheck() ? { winner: side ^ 1, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
    if (half >= 100) return { winner: null, reason: 'fifty' };
    if (repetitions() >= 3) return { winner: null, reason: 'repetition' };
    if (bareDraw()) return { winner: null, reason: 'material' };
    return null;
  }

  // ── evaluation (side to move) ──
  const wp = new Int8Array(10), wl = new Int8Array(10), bp = new Int8Array(10), bl = new Int8Array(10);
  function evaluate() {
    let score = 0, phase = 0, wb = 0, bb = 0;
    wp.fill(0); bp.fill(0); wl.fill(8); bl.fill(-1); // pawn counts; rearmost white / rearmost black pawn per file
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = board[s];
      if (!p) continue;
      const t = p & 7, black = p >> 3, f = (s & 7) + 1, r = s >> 4;
      if (t !== K) {
        const v = VALUE[t] + PST[t][black ? r * 8 + f - 1 : (7 - r) * 8 + f - 1];
        score += black ? -v : v;
      }
      if (t === P) { if (black) { bp[f]++; if (r > bl[f]) bl[f] = r; } else { wp[f]++; if (r < wl[f]) wl[f] = r; } }
      else if (t === N) phase += 1;
      else if (t === B) { phase += 1; if (black) bb++; else wb++; }
      else if (t === R) phase += 2;
      else if (t === Q) phase += 4;
    }
    if (phase > 24) phase = 24;
    if (wb > 1) score += 30;
    if (bb > 1) score -= 30;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = board[s];
      if (!p) continue;
      const t = p & 7, f = (s & 7) + 1, r = s >> 4;
      if (p === P) {
        if (bl[f - 1] <= r && bl[f] <= r && bl[f + 1] <= r) score += PASSED[r];
        if (wp[f] > 1) score -= 8;
        if (!wp[f - 1] && !wp[f + 1]) score -= 12;
      } else if (p === P + 8) {
        if (wl[f - 1] >= r && wl[f] >= r && wl[f + 1] >= r) score -= PASSED[7 - r];
        if (bp[f] > 1) score += 8;
        if (!bp[f - 1] && !bp[f + 1]) score += 12;
      } else if (t === B || t === R) {
        let mob = 0;
        for (const o of t === B ? DIAG : LINE) for (let x = s + o; !(x & 0x88); x += o) { mob++; if (board[x]) break; }
        const v = (mob - 6) * (t === B ? 4 : 2) + (t === R && !(p > 8 ? bp : wp)[f] ? 12 : 0);
        score += p > 8 ? -v : v;
      } else if (t === K) {
        const black = p > 8;
        const i = black ? r * 8 + f - 1 : (7 - r) * 8 + f - 1;
        let v = (PST[K][i] * phase + KING_END[i] * (24 - phase)) / 24;
        const d = black ? -16 : 16;
        let shield = 0;
        for (const x of [s + d - 1, s + d, s + d + 1]) if (!(x & 0x88) && board[x] === P + (black ? 8 : 0)) shield++;
        v += shield * 10 * phase / 24;
        score += black ? -v : v;
      }
    }
    score = Math.round(score) + (side ? -10 : 10);
    return side ? -score : score;
  }

  // ── search ──
  const TT = 1 << 19;
  const ttLo = new Int32Array(TT), ttHi = new Int32Array(TT), ttMove = new Int32Array(TT), ttScore = new Int16Array(TT), ttInfo = new Int8Array(TT), ttFlag = new Int8Array(TT);
  const history = new Int32Array(16 * 128);
  const killers = new Int32Array(256);
  let nodes = 0, deadline = 0;
  const STOP = { stop: true };
  const tick = () => { if ((++nodes & 1023) === 0 && deadline && Date.now() > deadline) throw STOP; };

  function order(moves, first, ply) {
    const keys = moves.map((m) => {
      if (m === first) return 1e9;
      const victim = mFlag(m) === 1 ? P : board[mTo(m)] & 7;
      if (victim || mPromo(m)) return 1e8 + (victim ? VALUE[victim] * 10 : 0) + VALUE[mPromo(m)] * 10 - (board[mFrom(m)] & 7);
      if (m === killers[ply * 2]) return 9e7;
      if (m === killers[ply * 2 + 1]) return 8e7;
      return history[board[mFrom(m)] * 128 + mTo(m)];
    });
    return moves.map((m, i) => [keys[i], m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }

  function quiesce(alpha, beta, ply) {
    tick();
    const checked = inCheck();
    let best = -INF;
    if (!checked) {
      best = evaluate();
      if (best >= beta || ply > 60) return best;
      if (best > alpha) alpha = best;
    } else if (ply > 60) return evaluate();
    const stand = best;
    let legal = 0;
    for (const m of order(generate(!checked), 0, ply)) {
      if (!checked && !mPromo(m) && stand + VALUE[board[mTo(m)] & 7 || P] + 200 < alpha) continue;
      if (!make(m)) continue;
      legal++;
      const v = -quiesce(-beta, -alpha, ply + 1);
      unmake();
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return checked && !legal ? -MATE + ply : best;
  }

  function search(depth, alpha, beta, ply, nullOk) {
    if (half >= 100 || repetitions() > 1) return 0;
    const checked = inCheck();
    if (checked) depth++;
    if (depth <= 0 || ply > 60) return quiesce(alpha, beta, ply);
    tick();
    const slot = lo & (TT - 1);
    let first = 0;
    if (ttLo[slot] === lo && ttHi[slot] === hi && ttInfo[slot]) {
      first = ttMove[slot];
      if (ttInfo[slot] >= depth) {
        let v = ttScore[slot];
        if (v > MATE - 200) v -= ply; else if (v < -MATE + 200) v += ply;
        const f = ttFlag[slot];
        if (f === 0 || (f === 1 && v >= beta) || (f === 2 && v <= alpha)) return v;
      }
    }
    const near = Math.abs(beta) < MATE - 200 && Math.abs(alpha) < MATE - 200;
    const stand = checked ? 0 : evaluate();
    if (!checked && near && nullOk && depth <= 4 && stand - 90 * depth >= beta) return stand;
    if (nullOk && !checked && depth >= 3 && beta < MATE - 200) {
      let heavy = false;
      for (let s = 0; s < 120 && !heavy; s++) { if (s & 0x88) { s += 7; continue; } const p = board[s]; heavy = p && p >> 3 === side && (p & 7) !== P && (p & 7) !== K; }
      if (heavy && stand >= beta) {
        makeNull();
        const v = -search(depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false);
        unmake();
        if (v >= beta) return v > MATE - 200 ? beta : v;
      }
    }
    const alpha0 = alpha;
    let best = -INF, bestMove = 0, n = 0;
    for (const m of order(generate(false), first, ply)) {
      const quiet = !board[mTo(m)] && !mPromo(m) && mFlag(m) !== 1;
      const who = board[mFrom(m)] * 128 + mTo(m);
      if (!make(m)) continue;
      n++;
      if (n > 1 && quiet && !checked && near && depth <= 4 && best > -MATE + 200 && (n > 4 + depth * depth * 2 || stand + 110 * depth <= alpha) && !inCheck()) { unmake(); continue; }
      let v;
      if (n === 1) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        const cut = quiet && !checked && depth >= 3 && n > 3 ? Math.min(depth - 2, Math.round(Math.log(depth) * Math.log(n) / 2)) : 0;
        v = -search(depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
        if (v > alpha && (cut || v < beta)) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      unmake();
      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (quiet) {
          if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
          history[who] = Math.min(history[who] + depth * depth, 7e7);
        }
        break;
      }
    }
    if (!n) return checked ? -MATE + ply : 0;
    ttLo[slot] = lo; ttHi[slot] = hi; ttMove[slot] = bestMove; ttInfo[slot] = Math.min(depth, 100);
    ttScore[slot] = best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best;
    ttFlag[slot] = best <= alpha0 ? 2 : best >= beta ? 1 : 0;
    return best;
  }

  // Runs fn with a time limit; on timeout restores the position and returns undefined.
  function timed(ms, fn) {
    const mark = stack.length, outer = deadline;
    deadline = Date.now() + ms;
    try { return fn(); } catch (e) {
      if (e !== STOP) throw e;
      while (stack.length > mark) unmake();
      return undefined;
    } finally { deadline = outer; }
  }

  // Every root move whose true score is within `margin` of the best one, best first.
  function candidates({ timeMs = 1000, maxDepth = 30, margin = 40 } = {}) {
    nodes = 0; history.fill(0); killers.fill(0);
    let lines = legalMoves().map((move) => ({ move, score: 0 }));
    let depthDone = 0;
    if (!lines.length) return { lines, depth: 0, nodes };
    const until = Date.now() + timeMs;
    for (let d = 1; d <= maxDepth; d++) {
      const iteration = () => {
        let best = -INF;
        const next = [];
        for (const { move } of lines) {
          const floor = best === -INF ? -INF : best - margin - 1;
          make(move);
          const score = -search(d - 1, -INF, -floor, 1, true);
          unmake();
          next.push({ move, score, inside: score > floor });
          if (score > best) best = score;
        }
        return next.sort((a, b) => b.score - a.score);
      };
      const done = d === 1 ? iteration() : timed(until - Date.now(), iteration);
      if (!done) break;
      lines = done; depthDone = d;
      if (Math.abs(lines[0].score) > MATE - 200 || Date.now() - until > -timeMs * 0.4) break;
    }
    const top = lines[0].score;
    return { lines: lines.filter((l) => l.inside && l.score >= top - margin), depth: depthDone, nodes };
  }

  function san(m) {
    const from = mFrom(m), to = mTo(m), t = board[from] & 7;
    let text;
    if (mFlag(m) === 2) text = to > from ? 'O-O' : 'O-O-O';
    else {
      const takes = board[to] || mFlag(m) === 1;
      if (t === P) text = (takes ? sqName(from)[0] + 'x' : '') + sqName(to) + (mPromo(m) ? '=' + ' PNBRQK'[mPromo(m)] : '');
      else {
        const twins = legalMoves().filter((x) => x !== m && mTo(x) === to && board[mFrom(x)] === board[from]).map(mFrom);
        let tag = '';
        if (twins.length) tag = twins.every((s) => (s & 7) !== (from & 7)) ? sqName(from)[0] : twins.every((s) => s >> 4 !== from >> 4) ? sqName(from)[1] : sqName(from);
        text = ' PNBRQK'[t] + tag + (takes ? 'x' : '') + sqName(to);
      }
    }
    make(m);
    if (inCheck()) text += legalMoves().length ? '+' : '#';
    unmake();
    return text;
  }

  function perft(d) {
    if (!d) return 1;
    let n = 0;
    for (const m of generate(false)) if (make(m)) { n += perft(d - 1); unmake(); }
    return n;
  }

  load(fen);
  return {
    load, toFen, make, unmake, makeNull, legalMoves, inCheck, result, evaluate, search, candidates, san, perft, timed,
    forget: () => ttInfo.fill(0), // clears what the search remembers
    captures: () => generate(true).filter((m) => make(m) && (unmake(), true)),
    at: (s) => board[s], get side() { return side; }, get ply() { return stack.length; }, get full() { return full; },
  };
}



// Reads the opponent from their moves and bends the style towards where they go wrong.
// One observation per opponent move:
//   slip   0..1, how much the move gave away (0 = nothing, 1 = three pawns or more)
//   tense  they had several captures to think about
//   ending the queens were gone
//   bait   true / false when a trap was on the board, otherwise missing
const TENSE = 3;
const USUAL = { slip: 0.06, tense: 1.3, ending: 1.1, bait: 0.2 }; // an ordinary opponent (measured on evenly noisy bots): everyone slips a bit more when it is tense
const DOUBT = 10; // how many ordinary moves an opponent is assumed to have made before we have seen any

// `engine` stands before the move.
function observe(engine, move, depth = 6) {
  const queens = Array.from({ length: 120 }, (_, s) => (s & 0x88 ? 0 : engine.at(s) & 7)).filter((t) => t === 5).length;
  const seen = { tense: engine.captures().length >= TENSE, ending: queens === 0, slip: 0 };
  if (engine.legalMoves().length < 2) return null;
  const loss = engine.timed(1500, () => {
    const best = engine.search(depth, -INF, INF, 1, false);
    engine.make(move);
    const got = -engine.search(depth - 1, -INF, INF, 2, true);
    engine.unmake();
    return Math.abs(best) > 600 && Math.abs(got) > 600 ? null : best - got; // already decided: says little
  });
  if (loss === undefined || loss === null) return null;
  seen.slip = loss < 30 ? 0 : Math.min(1, loss / 300);
  return seen;
}

function readOpponent(seen) {
  const rate = (list, base) => (list.reduce((s, o) => s + o.slip, 0) + base * DOUBT) / (list.length + DOUBT);
  const all = rate(seen, USUAL.slip);
  // -1 = goes wrong when it is not so, +1 = goes wrong when it is so, 0 = no proof either way.
  // The difference has to stand out from luck before it counts.
  const lean = (key) => {
    const stats = (list, scale) => {
      const mean = list.reduce((s, o) => s + o.slip, 0) / list.length;
      const spread = Math.max(0.03, list.reduce((s, o) => s + (o.slip - mean) ** 2, 0) / list.length);
      return { mean: mean / scale, error: spread / list.length / scale ** 2 };
    };
    const yes = seen.filter((o) => o[key]), no = seen.filter((o) => !o[key]);
    if (yes.length < 6 || no.length < 6) return 0;
    const a = stats(yes, USUAL[key]), b = stats(no, 1);
    const z = (a.mean - b.mean) / Math.sqrt(a.error + b.error);
    return Math.sign(z) * Math.max(0, Math.min(1, (Math.abs(z) - 0.8) / 1.2));
  };
  const offered = seen.filter((o) => o.bait !== undefined), taken = offered.filter((o) => o.bait);
  const bait = (taken.length + USUAL.bait * DOUBT) / (offered.length + DOUBT) / USUAL.bait;
  const r = { n: seen.length, tense: lean('tense'), ending: lean('ending'), bait: Math.max(0.6, Math.min(1.8, bait)), slip: all, weak: seen.length >= 6 && all >= 0.1 };
  r.plan = r.tense > 0.35 ? 'mess' : r.tense < -0.35 ? 'calm' : r.ending > 0.35 ? 'ending' : r.bait > 1.3 ? 'bait' : 'own';
  return r;
}

const bend = (w, r) => ({
  ...w,
  tension: w.tension + 12 * r.tense,
  trade: w.trade - 45 * r.tense + 45 * Math.max(0, r.ending),
  give: w.give + (r.plan === 'own' ? 0 : 10),
});

// Behaviour rather than strength: what a person fails to see, when they show off, how long they take.

// ── limited attention ──
// People don't blunder at random: they look where the action was and miss a piece somewhere else,
// most often a bishop far away. Returns the squares of the enemy pieces that go unnoticed this turn.
const EASY_TO_MISS = [0, 0.4, 1.1, 1.5, 1, 0.8, 0];
function overlook(engine, { miss = 0, lastMove, opponentLast, ahead, shaken, random }) {
  const unseen = new Set();
  if (!miss || engine.inCheck()) return unseen;
  const focus = [lastMove, opponentLast].filter(Boolean).map(mTo);
  if (!focus.length) return unseen;
  const far = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = engine.at(s);
    if (!p || p >> 3 === engine.side) continue;
    const distance = Math.min(...focus.map((f) => far(f, s)));
    let chance = miss * EASY_TO_MISS[p & 7] * (0.4 + distance / 4);
    if (opponentLast && s === mTo(opponentLast)) chance *= 0.1; // the piece that just moved is hard to miss
    if (ahead) chance *= 1.6;  // relaxes when winning
    if (shaken) chance *= 1.5; // rattled by a nasty surprise
    if (random() < Math.min(0.6, chance)) unseen.add(s);
  }
  return unseen;
}

// Even a distracted player sees a guard standing close to the square they are moving to, or staring down a short file.
const obvious = (reply, target) => {
  if (mTo(reply) !== target) return false;
  const df = Math.abs((mFrom(reply) & 7) - (target & 7)), dr = Math.abs((mFrom(reply) >> 4) - (target >> 4));
  return Math.max(df, dr) <= 2 || ((!df || !dr) && df + dr <= 4);
};
// The position as it looks without the unseen pieces' replies. Best-looking moves first.
function glimpse(engine, unseen, depth) {
  const look = (m, d) => {
    engine.make(m);
    const replies = engine.legalMoves();
    let v = replies.length ? engine.evaluate() : engine.inCheck() ? -MATE : 0;
    for (const r of replies) {
      if (unseen.has(mFrom(r)) && !obvious(r, mTo(m))) continue;
      engine.make(r);
      v = Math.max(v, -engine.search(d, -INF, INF, 2, true));
      engine.unmake();
    }
    engine.unmake();
    return -v;
  };
  const rank = (moves, d) => moves.map((move) => ({ move, score: look(move, d) })).sort((a, b) => b.score - a.score);
  const first = rank(engine.legalMoves().filter((m) => !unseen.has(mTo(m))), 0);
  return depth > 0 ? rank(first.slice(0, 6).map((l) => l.move), depth) : first;
}

// Swaps a sound choice for one that only looks better because something was missed.
function slipUp(engine, choice, level, ctx) {
  const L = LEVELS[level];
  const unseen = overlook(engine, { ...ctx, miss: L.miss, ahead: choice.score > AHEAD, shaken: ctx.lastScore - choice.score > 150 });
  if (!unseen.size || choice.why === 'mate') return choice;
  const depth = Math.max(0, Math.min(2, L.maxDepth - 2));
  const seen = engine.timed(1500, () => glimpse(engine, unseen, depth));
  if (!seen?.length || seen[0].move === choice.move) return choice;
  const same = seen.find((l) => l.move === choice.move);
  if (same && seen[0].score - same.score < 40) return choice; // no real temptation
  const { move, score } = seen[0];
  engine.make(move);
  const real = engine.timed(1200, () => -engine.search(5, -INF, INF, 1, false)) ?? score;
  // Which unseen piece was it? The one whose reply does the damage.
  let culprit = null, worst = INF;
  for (const r of engine.legalMoves()) {
    if (!unseen.has(mFrom(r)) || obvious(r, mTo(move))) continue;
    engine.make(r);
    const v = engine.search(1, -INF, INF, 2, true);
    if (v < worst) { worst = v; culprit = mFrom(r); }
    engine.unmake();
  }
  engine.unmake();
  const cost = choice.score - real;
  return { ...choice, move, score, why: 'glimpse', trap: null, missed: cost >= 100 && culprit !== null && worst <= choice.score - 80 ? { square: culprit, piece: engine.at(culprit) & 7, cost } : null };
}

// ── openings ── a person has a handful they like, and does not play the same one every time
const OPENINGS = `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6
e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 O-O
e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5
e4 c6 d4 d5 e5 Bf5 Nf3 e6
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O
d4 d5 Bf4 Nf6 e3 c5 c3 Nc6
c4 e5 Nc3 Nf6 Nf3 Nc6
Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7`.split('\n').map((l) => l.split(' '));
let openingMap = null;
function openingMove(engine, random) {
  if (!openingMap) {
    openingMap = new Map();
    const e = createEngine();
    for (const line of OPENINGS) {
      e.load(START);
      for (const text of line) {
        const m = e.legalMoves().find((x) => e.san(x) === text);
        if (!m) throw new Error('opening: ' + line.join(' '));
        const key = e.toFen().split(' ').slice(0, 3).join(' ');
        openingMap.set(key, [...(openingMap.get(key) || []), m]);
        e.make(m);
      }
    }
  }
  const known = openingMap.get(engine.toFen().split(' ').slice(0, 3).join(' '));
  return known ? known[Math.floor(random() * known.length)] : 0;
}

// ── showing off ── a playful move for a weak opponent in a game that is already won. It may cost a little, never the win.
const SHOW = { from: 250, keep: 180, cost: 90, chance: 0.3 };
function showOff(engine, { reading, lastScore = 0, lastShow = false, random }) {
  if (!reading?.weak || lastShow || lastScore < SHOW.from || lastScore > MATE - 200 || random() > SHOW.chance) return null;
  const { lines, depth } = engine.candidates({ timeMs: 500, maxDepth: 5, margin: SHOW.cost });
  const top = lines[0].score;
  if (top < SHOW.from || top > MATE - 200 || lines.length < 2) return null;
  const fun = lines.slice(0, 8).map((l) => {
    const f = traits(engine, l.move, 0);
    return { ...l, fun: f.trap * 60 + f.hiddenThreat * 50 + random() * 50 - f.trade * 60 };
  }).sort((a, b) => b.fun - a.fun);
  for (const l of fun.slice(0, 3)) {
    if (l.move === lines[0].move) continue;
    engine.make(l.move);
    const real = engine.timed(700, () => -engine.search(6, -INF, INF, 1, false));
    engine.unmake();
    if (real !== undefined && real >= SHOW.keep && real >= top - SHOW.cost - 30) return { move: l.move, score: real, best: lines[0].move, depth, mood: 'ahead', why: 'show', trap: null };
  }
  return null;
}

// ── tempo ── how long the move should seem to take, in ms.
// act: 'stall' = pretending to struggle, 'rush' = pretending not to care. peek = a piece touched first, then left alone.
function pace(engine, choice, { reading, opponentLast, lastScore = 0, random }) {
  // Skewed like real thinking times: mostly short, now and then long.
  const about = (ms) => Math.round(ms * Math.exp((random() + random() + random() - 1.5) * 0.9));
  const out = (ms, act = null) => ({ ms: Math.min(12000, Math.max(250, ms)), act });
  if (choice.why === 'show') return out(about(400), 'rush');
  if (choice.why === 'book') return out(about(900));
  if (choice.trap) return random() < 0.35 ? out(about(600), 'rush') : out(about(5000), 'stall');
  if (opponentLast && mTo(choice.move) === mTo(opponentLast) && engine.at(mTo(choice.move))) return out(about(800)); // taking back
  if (choice.why === 'only' || choice.why === 'mate') return reading?.weak && random() < 0.2 ? out(about(5500), 'stall') : out(about(1000));
  if (lastScore - choice.score > 150) return out(about(5500)); // "wait, what?"
  if (choice.why === 'best' || choice.why === 'glimpse') return random() < 0.08 ? out(about(6500)) : out(about(1900));
  return out(about(3200));
}
function peek(engine, choice, ms, random) {
  if (ms < 2500 || random() > 0.25) return -1;
  const others = [...new Set(engine.legalMoves().map(mFrom))].filter((s) => s !== mFrom(choice.move));
  return others.length ? others[Math.floor(random() * others.length)] : -1;
}

// The "you" layer. The engine lists the good moves; this picks between the near-equal ones.
// Each number is in centipawns: how much a trait is worth when two moves are almost the same.
// They come from interview answers, not from games: a guess to be corrected with real games.
// Second interview: plans everything himself (plan up), tricks only when they are sure (give down),
// can't stand losing to someone weaker (swap down and finish when ahead).
const STYLE = {
  behind:  { trap: 45, tension: 5, hiddenThreat: 25, trade: -45, plan: 20, give: 50 }, // prediction 1: worse → make a mess
  level:   { trap: 25, tension: 2, hiddenThreat: 25, trade: -12, plan: 30, give: 30 }, // predictions 2 and 3
  ahead:   { trap: 8,  tension: 0, hiddenThreat: 12, trade: 18,  plan: 18, give: 15 },
};
const BEHIND = -80, AHEAD = 150;

// The levels are a growth path: each step sees more of the board and thinks deeper.
// maxDepth and timeMs = strength; miss = how easily a piece goes unnoticed; noise = small honest misjudgements.
const LEVELS = [
  { maxDepth: 1, timeMs: 200, noise: 45, miss: 0.22 }, { maxDepth: 2, timeMs: 300, noise: 35, miss: 0.14 },
  { maxDepth: 3, timeMs: 400, noise: 25, miss: 0.08 }, { maxDepth: 4, timeMs: 600, noise: 15, miss: 0.03 },
  { maxDepth: 5, timeMs: 900, noise: 8, miss: 0.012 }, { maxDepth: 6, timeMs: 1500, noise: 4, miss: 0.004 },
  { maxDepth: 8, timeMs: 3000, noise: 4, trapMs: 4000 }, { maxDepth: 30, timeMs: 6000, noise: 4, trapMs: 6000 },
];

// What a move does to the position, measured rather than felt.
function traits(engine, move, lastMove) {
  const mover = engine.at(mFrom(move)) & 7;
  const victim = engine.at(mTo(move)) & 7;
  const f = { trap: 0, tension: 0, hiddenThreat: 0, trade: 0, plan: 0 };
  if (victim && Math.abs(VALUE[victim] - VALUE[mover]) <= 60 && victim !== 1) f.trade = 1;
  if (lastMove) {
    const near = Math.abs((mTo(move) & 7) - (mTo(lastMove) & 7)) <= 2;
    f.plan = (mFrom(move) === mTo(lastMove) ? 0.4 : 0) + (near ? 0.6 : 0);
  }
  engine.make(move);
  const replies = engine.legalMoves();
  if (replies.length) {
    f.tension = Math.min(engine.captures().length, 8);
    // Trap: the reply that looks best at a glance is bad when you look deeper.
    let glance = null, glanceScore = -INF, best = -INF, glanceDeep = 0;
    for (const r of replies) {
      engine.make(r);
      const quick = -engine.search(0, -INF, INF, 1, false);
      engine.unmake();
      if (quick > glanceScore) { glanceScore = quick; glance = r; }
    }
    best = engine.search(3, -INF, INF, 1, true);
    engine.make(glance);
    glanceDeep = -engine.search(2, -INF, INF, 2, true);
    engine.unmake();
    f.trap = Math.max(0, Math.min(1, (best - glanceDeep) / 200));
    // Hidden threat: a quiet move that wins something if the other side does nothing.
    if (!victim && !engine.inCheck()) {
      const now = -engine.evaluate();
      engine.makeNull();
      const then = engine.search(1, -INF, INF, 1, false);
      engine.unmake();
      f.hiddenThreat = Math.max(0, Math.min(1, (then - now - 60) / 250));
    }
  }
  engine.unmake();
  return f;
}

// A deep trap: the reply a strong player would settle on after looking 2 to 4 half-moves ahead
// turns out to lose something a few half-moves later. Call it with the trapping move already made.
const SMART = [0, 0.1, 0.2, 0.3, 0.4]; // weight of fooling a player who looks this many half-moves ahead
function deepTrap(engine, deep) {
  let replies = engine.legalMoves();
  engine.forget(); // otherwise the shallow look would already know the deep answer
  const favourites = [];
  if (replies.length > 1) for (let d = 1; d < SMART.length && d <= deep - 2; d++) {
    let best = -INF, fav = 0;
    for (const r of replies) {
      engine.make(r);
      const v = -engine.search(d - 1, -INF, -best, 1, true);
      engine.unmake();
      if (v > best) { best = v; fav = r; }
    }
    favourites[d] = fav;
    replies = [fav, ...replies.filter((r) => r !== fav)];
  }
  let best = engine.search(deep, -INF, INF, 1, false);
  const value = new Map();
  for (const m of new Set(favourites.filter(Boolean))) {
    engine.make(m);
    value.set(m, -engine.search(deep - 1, -INF, INF, 2, true));
    engine.unmake();
    best = Math.max(best, value.get(m));
  }
  const out = { score: -best, value: 0, bait: 0, loss: 0, ahead: 0 };
  if (best < -600) return out; // already winning: no need for tricks
  for (let d = 1; d < favourites.length; d++) {
    const loss = best - value.get(favourites[d]);
    if (loss < 60) continue;
    out.value += SMART[d] * Math.min(1, loss / 250);
    if (d > 1) Object.assign(out, { bait: favourites[d], loss, ahead: d });
  }
  return out;
}
const TRAP_WORTH = 250, TRAP_FROM = 3; // centipawns for a perfect trap; first level that sets them

// opts: reading = what readOpponent said, level 0..7, style on/off, lastMove = my previous move, afterLoss = I lost the previous game
function chooseMove(engine, { level = 4, style = true, lastMove = 0, afterLoss = false, random = Math.random, limits, traps = level >= TRAP_FROM, trapWorth = TRAP_WORTH, reading = null, lastScore = 0, lastShow = false } = {}) {
  const show = showOff(engine, { reading, lastScore, lastShow, random });
  if (show) return show;
  const L = limits || LEVELS[level];
  const { lines, depth } = engine.candidates({ timeMs: L.timeMs, maxDepth: L.maxDepth, margin: Math.max(70, L.noise * 2) });
  const top = lines[0].score;
  const mood = top < BEHIND ? 'behind' : top > AHEAD ? 'ahead' : 'level';
  const plain = (l, why) => ({ move: l.move, score: l.score, best: lines[0].move, depth, mood, why });
  if (lines.length === 1) return plain(lines[0], 'only');
  if (Math.abs(top) > MATE - 200) return plain(lines[0], 'mate');
  const judged = lines.map((l) => ({ ...l, seen: l.score + (random() - 0.5) * 2 * L.noise })).sort((a, b) => b.seen - a.seen);
  if (!style) return plain(judged[0], 'best');
  const w = reading ? bend(STYLE[mood], reading) : STYLE[mood];
  if (reading) trapWorth *= reading.bait;
  const calm = afterLoss && engine.full <= 12 ? 0.4 : 1; // prediction 5, first half: careful start after a loss
  const pool = judged.filter((l) => l.seen >= judged[0].seen - w.give * calm).slice(0, 6);
  if (pool.length === 1) return plain(pool[0], 'best');
  const scored = [];
  engine.timed(L.trapMs || 2500, () => pool.forEach((l) => {
    const f = traits(engine, l.move, lastMove);
    let trap = null;
    if (traps) {
      engine.make(l.move);
      trap = deepTrap(engine, Math.max(5, Math.min(L.maxDepth + 1, 8)));
      engine.unmake();
      l = { ...l, seen: trap.score + l.seen - l.score }; // the deeper look replaces the first opinion
      f.trap = 0; f.deepTrap = trap.value;
    }
    const parts = Object.keys(f).map((k) => [k, k === 'deepTrap' ? f[k] * trapWorth : f[k] * w[k] * calm]);
    scored.push({ ...l, trap, parts, total: l.seen + parts.reduce((s, p) => s + p[1], 0) });
  }));
  if (!scored.length) return plain(pool[0], 'best');
  scored.sort((a, b) => b.total - a.total);
  // A trap must cost little even if the other side sees through it.
  const honest = Math.max(...scored.map((s) => s.seen));
  const pick = scored.find((s) => s.seen >= honest - w.give);
  const trap = pick.trap?.bait ? { bait: pick.trap.bait, loss: pick.trap.loss, ahead: pick.trap.ahead } : null;
  if (pick.move === pool[0].move) return { ...plain(pick, trap ? 'deepTrap' : 'best'), trap };
  // The reason is the trait that separates this move from the one it beat.
  const rival = scored.find((s) => s.move === pool[0].move);
  const gain = pick.parts.map(([k, v], i) => [k, v - rival.parts[i][1]]).sort((a, b) => b[1] - a[1])[0];
  return { ...plain(pick, trap ? 'deepTrap' : gain[0]), trap };
}



// One turn, start to finish: what happened → what do I make of you → what do I play → how do I play it.
// moves = the whole game so far. seen = earlier observations of this opponent. bait = the trap set last turn, if any.
function respond({ moves, seen = [], bait = 0, level = 3, lastScore = 0, lastShow = false, afterLoss = false }, random = Math.random) {
  const e = createEngine();
  const opponentLast = moves.at(-1) || 0, lastMove = moves.at(-2) || 0;
  const reads = level >= TRAP_FROM;
  for (const m of moves.slice(0, -1)) e.make(m);
  let fresh = null;
  if (reads && moves.length > 6) { fresh = observe(e, opponentLast); if (fresh && bait) fresh.bait = opponentLast === bait; }
  if (moves.length) e.make(opponentLast);
  const reading = reads ? readOpponent(fresh ? [...seen, fresh] : seen) : null;
  const book = moves.length < 4 + level ? openingMove(e, random) : 0;
  const choice = book ? { move: book, score: 0, best: book, depth: 0, mood: 'level', why: 'book', trap: null }
    : slipUp(e, chooseMove(e, { level, lastMove, afterLoss, reading, lastScore, lastShow, random }), level, { lastMove, opponentLast, lastScore, random });
  const tempo = pace(e, choice, { reading, opponentLast, lastScore, random });
  return { missed: null, ...choice, seen: fresh, reading, pace: tempo, peek: peek(e, choice, tempo.ms, random) };
}

// What the bot says about the opponent and about itself when the game ends.
const PIECE_FA = ['', 'سرباز', 'اسب', 'فیل', 'رخ', 'وزیر', 'شاه'];
const PLANS = {
  mess: 'پس صفحه رو شلوغ نگه می‌داره.', calm: 'پس مهره عوض می‌کنه و صفحه رو خلوت می‌کنه.', ending: 'پس وزیرها رو برمی‌داره و می‌کشونتت آخر بازی.',
  bait: 'تو تله زیاد میفتی، پس بیشتر می‌ذاره.', own: 'هنوز ضعف مشخصی ازت ندیده، پس سبک خودش رو می‌ره.',
};
function readingText(all, acts) {
  const fa = (n) => n.toLocaleString('fa'), slips = (list) => `${fa(list.filter((o) => o.slip >= 0.27).length)} لغزش از ${fa(list.length)} حرکت`;
  const r = readOpponent(all);
  return [
    `جاهای شلوغ: ${slips(all.filter((o) => o.tense))}`, `جاهای آروم: ${slips(all.filter((o) => !o.tense))}`, `بعد از رفتن وزیرها: ${slips(all.filter((o) => o.ending))}`,
    PLANS[r.plan] + (r.weak ? ' به نظرش فعلاً ازش ضعیف‌تری، پس جلو که باشه شوخی هم می‌کنه.' : ''),
    acts.stall + acts.rush + acts.show ? `این بازی ${fa(acts.stall)} بار الکی طولش داد، ${fa(acts.rush)} بار الکی تند زد، ${fa(acts.show)} بار برای خنده بازی کرد.` : '',
  ].filter(Boolean).join('\n');
}
const STAGES = [
  ['شروع', 'فقط جلوی پاش رو می‌بینه.'],
  ['نقشه‌کش', 'نقشه داره، ولی گاهی یادش می‌ره حریف هم نقشه داره.'],
  ['حواس‌جمع', 'جواب حریف رو چک می‌کنه. مهره‌ی دور هنوز از چشمش میفته.'],
  ['تموم‌کن', 'کم‌تر چیزی رو نمی‌بینه. از اینجا تله می‌ذاره و تو رو می‌خونه.'],
  ['تله‌گذار', 'تله‌هاش عمیق‌تر می‌شه.'],
  ['خونسرد', 'خیلی کم حواسش پرت می‌شه.'],
  ['استخون‌دار', 'حواسش پرت نمی‌شه، با فکر خیلی بیشتر.'],
  ['نسخه‌ی نهایی', 'همه‌ی زور و همه‌ی حقه‌ها. از سطح جهانی هنوز دوره.'],
];

export { createEngine, START, chooseMove, observe, readOpponent, openingMove, sqName, sqFrom, mFrom, mTo, mPromo };
