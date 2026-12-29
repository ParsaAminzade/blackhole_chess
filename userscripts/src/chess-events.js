// ==UserScript==
// @name         Chess Events
// @namespace    chess-events
// @version      1.1.0
// @description  Reads the chess board on a page and reports what happens as events.
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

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
      result: (board) => (board.game?.isGameOver?.() ? board.game.getResult() : null),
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
