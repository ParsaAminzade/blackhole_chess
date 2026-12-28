// ==UserScript==
// @name         Blackhole Chess FX
// @namespace    blackhole-chess
// @version      2.1.0
// @description  صدا و افکت‌های بازی شطرنج سیاه‌چاله را روی گوشی خودتان اجرا می‌کند. سایت را از منوی تمپرمانکی اضافه کنید.
// @match        *://*/*
// @run-at       document-start
// @noframes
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
  // منوی تمپرمانکی → «تنظیم لینک سایت» پنلی باز می‌کند که لینک را در آن وارد می‌کنید.
  const hostOf = (link) => {
    link = link.trim();
    try { return new URL(/^https?:\/\//i.test(link) ? link : 'https://' + link).hostname || null; } catch { return null; }
  };
  const DEFAULT_HOSTS = [...MY_SITES.map(hostOf).filter(Boolean), 'localhost', '127.0.0.1'];
  // { 'site.com': { board: '#board', piece: '.piece' } }؛ انتخابگرِ خالی یعنی ساختارِ بازیِ خودمان
  const sites = () => ({ ...Object.fromEntries(GM_getValue('hosts', []).map((h) => [h, {}])), ...GM_getValue('sites', {}) });
  const saveSites = (all) => { GM_setValue('sites', all); GM_setValue('hosts', []); };

  function openPanel() {
    document.getElementById('bhfx-panel')?.remove();
    const host = document.createElement('div');
    host.id = 'bhfx-panel';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host { all: initial; }
      .back { position: fixed; inset: 0; z-index: 2147483600; background: rgba(0,0,0,.6); display: grid; place-items: center; padding: 12px; }
      form { direction: rtl; box-sizing: border-box; width: min(420px, 100%); max-height: 92vh; overflow: auto; background: #262421; color: #fff;
        border-radius: 8px; padding: 16px; font: 15px/1.6 Vazirmatn, Tahoma, sans-serif; }
      h2 { margin: 0 0 10px; font-size: 18px; }
      label { display: block; margin: 10px 0 4px; }
      input { box-sizing: border-box; width: 100%; height: 44px; padding: 0 10px; direction: ltr; text-align: left; font: 16px monospace;
        background: #312e2b; color: #fff; border: 1px solid #5a5754; border-radius: 6px; }
      button { height: 44px; padding: 0 16px; border: 0; border-radius: 6px; background: #3c3a37; color: #fff; font: inherit; font-weight: 700; }
      .ok { background: #81b64c; color: #17210c; }
      .row { display: flex; gap: 8px; margin-top: 14px; }
      .err { color: #fa9a90; min-height: 1.6em; margin: 6px 0 0; }
      details { margin-top: 10px; } summary { min-height: 32px; }
      li { display: flex; justify-content: space-between; align-items: center; gap: 8px; direction: ltr; margin: 6px 0; }
      li span { overflow-wrap: anywhere; } ul { list-style: none; margin: 10px 0 0; padding: 0; }
    </style>
    <div class="back"><form novalidate>
      <h2>لینک سایت</h2>
      <label for="link">لینک یا دامنه‌ی سایت</label>
      <input id="link" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false">
      <details><summary>صفحه‌ی شطرنج ساختار دیگری دارد</summary>
        <label for="board">انتخابگر CSS صفحه</label><input id="board" placeholder="#board" autocapitalize="off">
        <label for="piece">انتخابگر CSS مهره</label><input id="piece" placeholder=".piece" autocapitalize="off">
      </details>
      <p class="err" role="alert"></p>
      <div class="row"><button class="ok">ذخیره</button><button type="button" class="close">بستن</button></div>
      <ul></ul>
    </form></div>`;
    const $ = (q) => root.querySelector(q);
    $('#link').value = /^https?:$/.test(location.protocol) ? location.origin : '';
    const fill = (h) => { const p = sites()[h]; if (!p) return; $('#board').value = p.board || ''; $('#piece').value = p.piece || ''; $('details').open = !!(p.board || p.piece); };
    fill(location.hostname);
    const list = () => {
      $('ul').textContent = '';
      for (const h of Object.keys(sites())) {
        const li = document.createElement('li'), name = document.createElement('span'), del = document.createElement('button');
        name.textContent = h; del.type = 'button'; del.textContent = 'حذف';
        del.onclick = () => { const all = sites(); delete all[h]; saveSites(all); if (h === location.hostname) location.reload(); else list(); };
        li.append(name, del); $('ul').append(li);
      }
    };
    list();
    $('.close').onclick = () => host.remove();
    $('form').onsubmit = (e) => {
      e.preventDefault();
      const h = hostOf($('#link').value), b = $('#board').value.trim(), p = $('#piece').value.trim();
      if (!h) { $('.err').textContent = 'این لینک درست نیست.'; return; }
      try { for (const q of [b, p]) if (q) document.querySelector(q); }
      catch { $('.err').textContent = 'انتخابگر CSS درست نیست.'; return; }
      saveSites({ ...sites(), [h]: { board: b, piece: p } });
      if (h === location.hostname) location.reload(); else { $('.err').textContent = ''; list(); }
    };
    document.documentElement.appendChild(host);
    $('#link').focus();
  }
  GM_registerMenuCommand('تنظیم لینک سایت', openPanel);
  const site = sites()[location.hostname];
  if (!site && !DEFAULT_HOSTS.includes(location.hostname)) return;
  const custom = !!(site && (site.board || site.piece));   // ساختارش با بازیِ ما فرق دارد

  // ظاهرِ بازی، پیش از آنکه بازی بالا بیاید
  const theme = GM_getValue('theme', THEME);
  if (theme && !custom) try { localStorage.setItem('eh.theme', theme); } catch {}
  for (const [name, t] of [['ظاهر: کلاسیک کامل', 'cc'], ['ظاهر: سبز کلاسیک', 'green'], ['ظاهر: بهانه‌گیر', 'plain'], ['ظاهر: فضایی', 'space'], ['ظاهر: انتخابِ خودِ بازی', '']]) {
    GM_registerMenuCommand(name, () => { GM_setValue('theme', t); if (t) localStorage.setItem('eh.theme', t); location.reload(); });
  }

  // به بازی می‌گوید صدا و افکت‌ها را خودش نسازد
  document.documentElement.classList.add('fx-ext');

  // ───── PROFILES: تنها بخشی که به سایت بستگی دارد ─────
  const OUR_BOARD = {
    board: '#board',
    piece: '.piece',
    kind: (el) => el.dataset.piece || null,
    isFlipped: (board) => board.classList.contains('flipped'),
  };
  // نوعِ مهره از روی هر نشانه‌ای که صفحه می‌دهد: data، کلاس، alt یا نامِ فایلِ عکس
  const NAMES = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  const swapped = new WeakMap();   // عکسی که خودمان گذاشته‌ایم → نوعِ مهره
  const guessKind = (el) => {
    const mine = swapped.get(el);
    if (mine && mine.src === el.src) return mine.kind;
    const src = el.tagName === 'IMG' && !el.src.startsWith('data:') ? el.src.split('/').pop() : '';
    const text = [el.dataset.piece, el.dataset.color, el.dataset.type, el.getAttribute('class'), el.getAttribute('alt'), src].filter(Boolean).join(' ').toLowerCase();
    const color = text.match(/white|black/)?.[0], name = text.match(/pawn|knight|bishop|rook|queen|king/)?.[0];
    if (color && name) return color[0] === 'w' ? 'w' + NAMES[name] : 'b' + NAMES[name];
    const short = text.match(/(?:^|[^a-z])([wb][pnbrqk])(?![a-z])/);
    return short ? short[1] : null;
  };
  const profile = custom ? {
    board: site.board || OUR_BOARD.board,
    piece: site.piece || OUR_BOARD.piece,
    kind: guessKind,
    isFlipped: (b) => /flipped|orientation-black/.test(b.className) || b.dataset.orientation === 'black',
  } : OUR_BOARD;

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
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'src', 'data-piece'] });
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
        { transform: 'translateY(-16%) scale(1.14)' },
        { transform: 'translateY(0) scale(1)' },
      ], { composite: 'add', duration: 280, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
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

  // ───── PIECES: مهره‌های خودتان جای مهره‌های صفحه می‌نشینند ─────
  const PIECES = {"wp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#d2cfc8\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","wn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#d2cfc8\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#ffffff\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#4f4c48\"/><clipPath id=\"wn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#d2cfc8\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#ffffff\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wr":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wr0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#d2cfc8\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#d2cfc8\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#ffffff\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#d2cfc8\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#ffffff\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#d2cfc8\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#ffffff\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"wk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#454340\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","bn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#454340\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#7f7a77\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#24221f\"/><clipPath id=\"bn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#454340\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#7f7a77\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","br":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"br0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#454340\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#454340\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#7f7a77\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#454340\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#7f7a77\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#454340\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#7f7a77\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"bk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>"};
  const pieceCss = document.createElement('style');
  pieceCss.textContent = `
  .pc.own { filter: none !important; }
  .bhfx-custom .pc.own { display: block; width: 100%; height: 100%; }
  .pc.own .shade { transform-box: fill-box; transform-origin: 77% 77%; transition: opacity 5s ease; }
  /* سرنخِ خودِ صفحه: سایه‌ی داخلِ مهره آرام کم‌رنگ می‌شود (حرف و عدد را خودِ صفحه کم‌رنگ می‌کند) */
  .sq.hint-from .pc.own .shade { opacity: .4; }
  .sq.hint-from .pc.own { filter: none !important; }`;
  (document.head || document.documentElement).appendChild(pieceCss);
  if (custom) document.documentElement.classList.add('bhfx-custom');
  const asImage = (k) => 'data:image/svg+xml,' + encodeURIComponent(PIECES[k].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" '));
  const swapPieces = () => {
    if (!board) return;
    for (const el of board.querySelectorAll(profile.piece)) {
      const k = profile.kind(el);
      if (!k || !PIECES[k]) continue;
      if (el.tagName === 'IMG') {                       // مهره عکس است
        if (swapped.get(el)?.src === el.src) continue;
        el.removeAttribute('srcset');
        el.src = asImage(k);
        swapped.set(el, { kind: k, src: el.src });
      } else if (custom && !el.firstElementChild) {     // مهره عکسِ پس‌زمینه است
        if (el.dataset.bhOwn === k && el.style.backgroundImage.includes('data:image/svg')) continue;
        el.dataset.bhOwn = k;
        el.style.setProperty('background', 'url("' + asImage(k) + '") center / contain no-repeat', 'important');
      } else {                                          // مهره SVG داخلِ یک عنصر است
        if (el.dataset.bhOwn === k && el.querySelector('.own')) continue;
        el.dataset.bhOwn = k;
        el.innerHTML = PIECES[k];
      }
    }
  };
  let pieceWatch = null;
  api.on('board', ({ element }) => {
    pieceWatch?.disconnect();
    if (!element) return;
    swapPieces();
    pieceWatch = new MutationObserver(swapPieces);
    pieceWatch.observe(element, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'src', 'alt', 'data-piece'] });
  });

  const start = () => { tick(); setInterval(tick, 1000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
