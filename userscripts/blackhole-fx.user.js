// ==UserScript==
// @name         Blackhole Chess FX
// @namespace    blackhole-chess
// @version      1.1.0
// @description  صدا و افکت‌های بازی شطرنج سیاه‌چاله را روی گوشی خودتان اجرا می‌کند. سایت را از منوی تمپرمانکی اضافه کنید.
// @match        *://*/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_getResourceURL
// @resource     check   https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/check.ogg
// @resource     mate    https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/mate.ogg
// @resource     capture https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/capture.ogg
// ==/UserScript==

// ═════════════ تنظیمات: فقط همین دو خط را عوض کنید ═════════════
// لینکِ سایت‌هایتان را اینجا بنویسید (هر چند تا که بخواهید):
const MY_SITES = [
  'https://event-horizon-chess.p128parsa.workers.dev',
  'https://parsaaminzade.github.io/blackhole_chess/',
];
// ظاهرِ بازی: 'cc' = کلاسیک کامل، 'green' = سبز کلاسیک، 'plain' = بهانه‌گیر، 'space' = فضایی، '' = همان که در بازی انتخاب کرده‌اید
const THEME = 'cc';
// ═══════════════════════════════════════════════════════════════

(() => {
  'use strict';
  if (window.chessEvents) return;

  // ───── سایت‌هایی که اسکریپت روی آن‌ها اجرا می‌شود ─────
  // از منوی تمپرمانکی «افزودن سایت با لینک» هم می‌شود سایت اضافه کرد.
  const hostOf = (link) => { try { return new URL(link.includes('://') ? link : 'https://' + link).hostname; } catch { return null; } };
  const DEFAULT_HOSTS = [...MY_SITES.map(hostOf).filter(Boolean), 'localhost', '127.0.0.1'];
  const hosts = () => [...new Set([...DEFAULT_HOSTS, ...GM_getValue('hosts', [])])];
  const addHost = (h) => { GM_setValue('hosts', [...new Set([...GM_getValue('hosts', []), h])]); location.reload(); };
  GM_registerMenuCommand('افزودن سایت با لینک', () => {
    const link = prompt('لینکِ سایتی که بازی روی آن است:', location.href);
    if (!link) return;
    const h = hostOf(link);
    if (h) addHost(h); else alert('این لینک درست نیست.');
  });
  GM_registerMenuCommand('روشن کردن روی همین سایت', () => addHost(location.hostname));
  GM_registerMenuCommand('پاک کردن سایت‌های اضافه‌شده', () => { GM_setValue('hosts', []); location.reload(); });
  if (!hosts().includes(location.hostname)) return;

  // ظاهرِ بازی، پیش از آنکه بازی بالا بیاید
  const theme = GM_getValue('theme', THEME);
  if (theme) try { localStorage.setItem('eh.theme', theme); } catch {}
  for (const [name, t] of [['ظاهر: کلاسیک کامل', 'cc'], ['ظاهر: سبز کلاسیک', 'green'], ['ظاهر: بهانه‌گیر', 'plain'], ['ظاهر: فضایی', 'space'], ['ظاهر: انتخابِ خودِ بازی', '']]) {
    GM_registerMenuCommand(name, () => { GM_setValue('theme', t); if (t) localStorage.setItem('eh.theme', t); location.reload(); });
  }

  // به بازی می‌گوید صدا و افکت‌ها را خودش نسازد
  document.documentElement.classList.add('fx-ext');

  // ───── PROFILE: بردِ بازیِ ما ─────
  const profile = {
    board: '#board',
    piece: '.piece',
    kind: (el) => el.dataset.piece || null,
    isFlipped: (board) => board.classList.contains('flipped'),
  };

  // ───── READER: page → position ─────
  const FILES = 'abcdefgh';

  function pointToSquare(rect, x, y, flipped) {
    const col = Math.floor(((x - rect.left) / rect.width) * 8);
    const row = Math.floor(((y - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return flipped ? FILES[7 - col] + (row + 1) : FILES[col] + (8 - row);
  }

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

  // ───── EVENTS ─────
  const listeners = {};
  const emit = (name, detail) => {
    for (const fn of listeners[name] ?? []) {
      try { fn(detail); } catch (err) { console.error('[chess-events]', name, err); }
    }
  };

  let board = null;
  let position = {};
  let lastColor = null;
  let ended = false;
  let checking = 0;
  let stopWatching = () => {};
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
    const WATCH_MS = 1000;
    const GIVE_UP_MS = 500;
    let pointerDown = false;
    let watchUntil = 0;
    let previous = null;
    let stableSince = 0;
    position = readPosition(el, profile) ?? {};

    const check = () => {
      checking = 0;
      const next = pointerDown ? null : readPosition(el, profile);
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

  const tick = () => {
    const el = document.querySelector(profile.board);
    if (el !== board) {
      stopWatching();
      board = el;
      stopWatching = el ? watch(el) : () => {};
      ended = !!(el && profile.result?.(el));
      emit('board', { element: el });
    }
  };

  // ───── PUBLIC API ─────
  const api = window.chessEvents = {
    on: (name, fn) => { (listeners[name] ??= new Set()).add(fn); },
    off: (name, fn) => { listeners[name]?.delete(fn); },
    getBoard: () => board,
    getPosition: () => ({ ...position }),
    getMyColor: () => (board ? myColor() : null),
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

  // ───── FX: صدا و افکت‌ها ─────
  const css = `
  .bhfx { position: fixed; pointer-events: none; z-index: 2147483000; }
  .bhfx-zing { display: grid; place-items: center; white-space: nowrap;
    font: 900 clamp(20px, 5.4vw, 38px)/1 Abar, Vazirmatn, Tahoma, sans-serif; color: #fff3d9;
    -webkit-text-stroke: 1.5px #7a2c08;
    text-shadow: 0 0 14px rgba(255,150,70,.95), 0 3px 0 #c85a18, 0 6px 10px rgba(0,0,0,.7);
    animation: bhfx-zing .95s cubic-bezier(.2,.9,.2,1) both; }
  @keyframes bhfx-zing {
    0%   { transform: scale(.2) rotate(-14deg) skewX(-18deg); opacity: 0; letter-spacing: -.2em; }
    18%  { transform: translateY(-12%) scale(1.25) rotate(-8deg) skewX(-10deg); opacity: 1; letter-spacing: .02em; }
    42%  { transform: translate(3%, -14%) scale(1.14) rotate(-6deg) skewX(-10deg); }
    70%  { transform: translateY(-28%) scale(1.08) rotate(-8deg) skewX(-10deg); opacity: 1; letter-spacing: .1em; }
    100% { transform: translateY(-70%) scale(.9) rotate(-8deg) skewX(-10deg); opacity: 0; letter-spacing: .22em; } }
  .bhfx-ring { border-radius: 50%; border: 3px solid rgba(255,160,80,.9);
    box-shadow: 0 0 18px rgba(255,140,60,.8), inset 0 0 12px rgba(255,140,60,.6);
    animation: bhfx-ring .5s ease-out both; }
  @keyframes bhfx-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
  .bhfx-check { border-radius: 50%; background: radial-gradient(circle, rgba(255,60,60,.75), rgba(255,60,60,0) 70%);
    animation: bhfx-pulse .45s ease-in-out 3 alternate both; }
  .bhfx-mate { border-radius: 50%; background: radial-gradient(circle, rgba(255,40,40,.95), rgba(120,0,0,0) 70%);
    animation: bhfx-pulse .6s ease-in-out 6 alternate both; }
  @keyframes bhfx-pulse { from { transform: scale(.8); opacity: .3; } to { transform: scale(1.35); opacity: 1; } }
  .bhfx-touch { border-radius: 18%; box-shadow: inset 0 0 0 3px rgba(150,200,255,.85), 0 0 14px rgba(150,200,255,.6);
    animation: bhfx-fade .35s ease-out both; }
  @keyframes bhfx-fade { from { opacity: 1; } to { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .bhfx { animation-duration: .01s !important; } }`;
  const style = document.createElement('style');
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  const fx = (square, cls, ms, text) => {
    const r = api.getSquareRect(square);
    if (!r) return;
    const d = document.createElement('div');
    d.className = 'bhfx ' + cls;
    Object.assign(d.style, { left: r.left + 'px', top: r.top + 'px', width: r.size + 'px', height: r.size + 'px' });
    if (text) d.textContent = text;
    document.documentElement.appendChild(d);
    setTimeout(() => d.remove(), ms);
  };

  // مهره‌ای که روی خانه نشسته، با کمی پرش فرود می‌آید
  const land = (square) => {
    if (!board) return;
    const rect = board.getBoundingClientRect();
    for (const el of board.querySelectorAll(profile.piece)) {
      if (!profile.kind(el)) continue;
      const r = el.getBoundingClientRect();
      if (pointToSquare(rect, r.left + r.width / 2, r.top + r.height / 2, profile.isFlipped(board)) !== square) continue;
      el.animate?.([
        { transform: 'translateY(-16%) scale(1.14)', filter: 'drop-shadow(0 10px 6px rgba(0,0,0,.5))' },
        { transform: 'none', filter: 'none' },
      ], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
      return;
    }
  };

  // صدا: فقط مهم‌ترینِ هر حرکت پخش می‌شود (مات > کیش > زدن)
  const RANK = { capture: 1, check: 2, mate: 3 };
  const audio = {};
  let want = null;
  const sound = (k) => {
    if (want && RANK[want] >= RANK[k]) return;
    want = k;
    setTimeout(() => {
      const key = want;
      want = null;
      if (!key) return;
      try {
        const a = audio[key] ||= new Audio(GM_getResourceURL(key));
        a.currentTime = 0;
        a.play().catch(() => {});
      } catch (err) { console.error('[blackhole-fx]', err); }
    }, 0);
  };

  api.on('move', (m) => {
    land(m.to);
    if (m.castle) land(m.to[0] === 'g' ? 'f' + m.to[1] : 'd' + m.to[1]);
  });
  const hit = (c) => { fx(c.square, 'bhfx-ring', 520); fx(c.square, 'bhfx-zing', 1000, 'سیییگ'); sound('capture'); };
  api.on('capture', hit);
  api.on('captured', hit);
  const checked = (c) => { fx(c.square, 'bhfx-check', 1400); sound('check'); };
  api.on('check', checked);
  api.on('checked', checked);
  const mated = () => {
    const pos = api.getPosition();
    const loser = lastColor ? other(lastColor) : null;
    const king = loser && kingSquare(pos, loser);
    if (king) fx(king, 'bhfx-mate', 3700);
    sound('mate');
  };
  api.on('win', mated);
  api.on('lose', mated);
  api.on('touch', (t) => fx(t.square, 'bhfx-touch', 360));

  const start = () => { tick(); setInterval(tick, 1000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
