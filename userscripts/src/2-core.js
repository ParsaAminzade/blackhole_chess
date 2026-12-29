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
