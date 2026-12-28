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
