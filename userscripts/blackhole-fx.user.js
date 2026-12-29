// ==UserScript==
// @name         Blackhole Chess FX
// @namespace    blackhole-chess
// @version      4.3.0
// @description  صدا، افکت و مهره‌های بازی شطرنج سیاه‌چاله، سبک برای گوشی. فقط روی سایت خودمان اجرا می‌شود.
// @match        https://event-horizon-chess.p128parsa.workers.dev/*
// @match        https://parsaaminzade.github.io/blackhole_chess/*
// @run-at       document-start
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_getResourceURL
// @resource     check   https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/check.ogg
// @resource     mate    https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/mate.ogg
// @resource     capture https://raw.githubusercontent.com/ParsaAminzade/blackhole_chess/main/public/sounds/capture.ogg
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
if (window.chessEvents) return;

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
const myColor = () => (board.classList.contains('flipped') ? 'b' : 'w');
const cell = (square) => board?.querySelector('[data-sq="' + square + '"]');
const pieceAt = (square) => cell(square)?.querySelector(PIECE);
const eachPiece = (fn) => { for (const el of board.querySelectorAll(PIECE)) fn(el, el.dataset.piece, el.parentElement.dataset.sq); };
const readPosition = () => { const found = {}; eachPiece((el, kind, square) => { found[square] = kind; }); return found; };
const getSquareRect = (square) => {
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
    getPosition: () => ({ ...position }),
    getMyColor: () => (board ? myColor() : null),
    play: (name) => { const a = load(name); if (a) { a.currentTime = 0; a.play().catch(() => {}); } },
    preload: () => (window.requestIdleCallback ?? setTimeout)(() => Object.keys(addon.files ?? {}).forEach(load)),
  };
};

// ── فهرستِ افزونه‌ها ──
const addons = new Map();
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
  start({ on, eachPiece }) {
    const PIECES = {"wp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#d2cfc8\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","wn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#d2cfc8\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#ffffff\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#4f4c48\"/><clipPath id=\"wn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#d2cfc8\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#ffffff\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wr":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wr0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#d2cfc8\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#d2cfc8\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#ffffff\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wr2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wr2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#d2cfc8\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#ffffff\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"wq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","wk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"wk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#d2cfc8\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#ffffff\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"wk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#f6f5f1\" fill-rule=\"evenodd\"/><g clip-path=\"url(#wk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#ffffff\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#4f4c48\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bp":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bp0\"><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bp0)\"><g class=\"shade\"><path d=\"M262 340C286 392 350 432 408 444L420 340ZM366 290L395 306L386 338H362C370 322 372 306 366 290ZM353.7 164.3A76 76 0 0 1 297.3 294.0A112 112 0 0 0 353.7 164.3Z\" fill=\"#454340\"/><path d=\"M233.4 235.9A69 69 0 0 1 306.0 149.3A94 94 0 0 0 233.4 235.9ZM250 284L262 290C240 300 228 308 226 326L212 316ZM158 505C162 474 186 458 216 440C234 428 246 414 252 396C250 432 226 450 204 466C182 480 170 488 158 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M150 535C150 480 165 462 195 442C240 415 255 385 257 336H217C213 325 208 315 209 307L249 275A76 76 0 1 1 351 275L391 307C392 315 387 325 383 336H343C345 385 360 415 405 442C435 462 450 480 450 535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/></svg>","bn":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bn0\"><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn0)\"><g class=\"shade\"><path d=\"M372 120C432 200 432 285 392 355C372 390 358 412 350 440H490V120ZM322 212C314 244 300 254 284 268L296 310C320 285 328 250 322 212ZM190 288C198 304 214 308 236 304L222 324L186 340C196 322 196 306 190 288Z\" fill=\"#454340\"/><path d=\"M224 72L244 78C236 104 234 122 220 138C200 150 192 168 184 192C168 238 142 262 124 288C114 302 108 312 100 322L88 312C96 280 150 240 165 185C180 145 214 130 224 72Z\" fill=\"#7f7a77\"/></g></g><path d=\"M198 440C215 380 260 355 285 325C305 300 308 285 295 268C285 290 260 315 225 316C205 315 195 330 185 345Q175 357 160 353C130 348 100 335 97 312C95 295 105 285 115 272C140 240 155 225 170 185C180 155 195 140 210 128C218 115 218 95 224 80Q235 60 252 75L287 110C400 120 470 210 470 320C470 370 458 405 448 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><path d=\"M214 200C218 180 232 165 250 168C262 172 263 185 256 195C245 200 228 197 214 200Z\" fill=\"#24221f\"/><clipPath id=\"bn1\"><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bn1)\"><g class=\"shade\"><path d=\"M156 505V430H480V505C472 472 458 467 433 465Q318 458 203 465C178 467 164 472 156 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M151 535V500C151 463 173 444 208 441Q318 434 428 441C463 444 485 463 485 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bb":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bb0\"><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb0)\"><g class=\"shade\"><path d=\"M372 165C416 250 424 330 382 382C358 412 330 426 296 440H440V165ZM330 72C326 104 306 118 292 138C262 182 254 240 256 311H280L340 120Z\" fill=\"#454340\"/><path d=\"M266 134C226 180 196 222 186 278C181 310 176 336 167 358L150 300C160 230 205 172 262 130ZM255.3 108.8A38 38 0 0 1 295.3 61.1A60 60 0 0 0 255.3 108.8Z\" fill=\"#7f7a77\"/></g></g><path d=\"M200 440C160 395 158 340 158 310C158 240 205 175 262 135C245 115 243 90 258 73C275 52 310 52 328 75C342 95 335 108 320 122C290 160 273 225 273 311H320C320 250 330 190 355 155C400 200 435 250 435 315C435 365 415 405 390 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bb1\"><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bb1)\"><g class=\"shade\"><path d=\"M134 505V430H458V505C450 472 436 467 411 465Q296 458 181 465C156 467 142 472 134 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M129 535V500C129 463 151 444 186 441Q296 434 406 441C441 444 463 463 463 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","br":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"br0\"><path d=\"M201 240L181 440H420L401 240Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M201 240L181 440H420L401 240Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br0)\"><g class=\"shade\"><path d=\"M273 240C340 262 374 330 376 440H430V240Z\" fill=\"#454340\"/></g></g><path d=\"M201 240L181 440H420L401 240Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br1\"><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br1)\"><g class=\"shade\"><path d=\"M416 108C414 170 408 212 376 246H450V108Z\" fill=\"#454340\"/><path d=\"M150 122L185 120C178 150 176 190 168 222L150 210ZM270 112H296L272 124ZM386 118H410L389 130Z\" fill=\"#7f7a77\"/></g></g><path d=\"M157 128Q186 114 220 113L230 168H260L263 108Q301 102 338 108L344 168H372L381 113Q414 114 443 128L437 200C433 230 415 243 403 245Q300 236 198 245C182 241 165 228 163 200Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"br2\"><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#br2)\"><g class=\"shade\"><path d=\"M138 505V430H462V505C454 472 440 467 415 465Q300 458 185 465C160 467 146 472 138 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M133 535V500C133 463 155 444 190 441Q300 434 410 441C445 444 467 463 467 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bq":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bq0\"><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq0)\"><g class=\"shade\"><path d=\"M462 268C420 350 380 402 312 440H430L500 262ZM146.6 174.8A46 46 0 0 1 121.0 255.8A70 70 0 0 0 146.6 174.8ZM262.6 81.8A46 46 0 0 1 237.0 162.8A70 70 0 0 0 262.6 81.8ZM399.6 81.8A46 46 0 0 1 374.0 162.8A70 70 0 0 0 399.6 81.8ZM514.6 174.8A46 46 0 0 1 489.0 255.8A70 70 0 0 0 514.6 174.8Z\" fill=\"#454340\"/><path d=\"M79.3 220.1A39 39 0 0 1 123.8 171.6A56 56 0 0 0 79.3 220.1ZM195.3 127.1A39 39 0 0 1 239.8 78.6A56 56 0 0 0 195.3 127.1ZM332.3 127.1A39 39 0 0 1 376.8 78.6A56 56 0 0 0 332.3 127.1ZM447.3 220.1A39 39 0 0 1 491.8 171.6A56 56 0 0 0 447.3 220.1Z\" fill=\"#7f7a77\"/></g></g><path d=\"M188 440L112 256A46 46 0 1 1 155 236L209 293L214 159A46 46 0 1 1 263 152L301 272L340 152A46 46 0 1 1 389 159L394 293L447 236A46 46 0 1 1 490 256L418 440Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"round\"/><clipPath id=\"bq1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bq1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>","bk":"<svg class=\"pc own\" viewBox=\"0 0 600 600\" aria-hidden=\"true\"><clipPath id=\"bk0\"><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk0)\"><g class=\"shade\"><path d=\"M462 178C520 240 508 318 446 366C416 392 394 414 372 440H540V178Z\" fill=\"#454340\"/><path d=\"M190 180C140 188 104 224 100 280C98 300 92 316 82 326L70 290C84 214 130 176 190 180ZM236 100H250V148H236ZM275 59H288V98H275Z\" fill=\"#7f7a77\"/></g></g><path d=\"M183 440C173 425 158 410 138 392C108 365 75 340 75 285C75 225 117 176 182 176C212 176 242 182 262 194L269 153H232V95H271V55H330V95H370V153H332L339 194C360 182 390 176 420 176C485 176 528 225 528 285C528 340 495 365 465 392C445 410 430 425 418 440ZM254 272C240 258 215 257 200 262C180 268 170 285 178 303C185 320 210 340 228 366H254ZM348 272C362 258 387 257 402 262C422 268 432 285 424 303C417 320 392 340 374 366H348Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/><clipPath id=\"bk1\"><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" clip-rule=\"evenodd\"/></clipPath><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"#5a5856\" fill-rule=\"evenodd\"/><g clip-path=\"url(#bk1)\"><g class=\"shade\"><path d=\"M140 505V430H464V505C456 472 442 467 417 465Q302 458 187 465C162 467 148 472 140 505Z\" fill=\"#7f7a77\"/></g></g><path d=\"M135 535V500C135 463 157 444 192 441Q302 434 412 441C447 444 469 463 469 500V535Z\" fill=\"none\" stroke=\"#2b2926\" stroke-width=\"14\" stroke-linejoin=\"miter\"/></svg>"};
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
// افزونه‌ی سرنخ: سایت بدونِ این افزونه سرنخ ندارد. حساب کردنِ حرکت در خودِ بازی است؛ اینجا روشنش می‌کنیم و شکلش را می‌سازیم.
// در بازیِ آنلاین با آدمِ دیگر، سایت سرنخ نمی‌دهد.
BH.addon({
  id: 'hint',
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
    capture: { name: 'صدای زدن مهره', default: () => GM_getResourceURL('capture') },
    check: { name: 'صدای کیش', default: () => GM_getResourceURL('check') },
    mate: { name: 'صدای مات', default: () => GM_getResourceURL('mate') },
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
    for (const a of addons.values()) {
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
document.documentElement.classList.add('fx-ext');   // صفحه صدا و افکتِ خودش را نمی‌سازد
addCss(`.bhfx { position: fixed; pointer-events: none; z-index: 2147483000; will-change: transform, opacity; }
  @media (prefers-reduced-motion: reduce) { .bhfx { animation-duration: .01s !important; } }`);
const disabled = GM_getValue('off', []);
const active = [...addons.values()].filter((a) => !disabled.includes(a.id)).map((a) => ({ a, tools: toolsFor(a) }));
const run = (step) => {
  for (const { a, tools } of active) {
    try { a[step]?.(tools); } catch (err) { loadProblems.push(a.id + ': ' + err.message); console.error('[blackhole]', a.id, err); }
  }
};
for (const { a } of active) if (a.css) addCss(a.css);
run('early');
window.chessEvents = { on, off, getBoard: () => board, getPosition: () => ({ ...position }), getMyColor: () => (board ? myColor() : null), getSquareRect };
const start = () => {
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
})();
