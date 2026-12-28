// صفحه‌ی تحلیلِ جدا: صفحه‌ی سبز، نوارِ بازیکن‌ها، پنلِ تحلیل.
// بُرد را طوری می‌سازد که اسکریپتِ تمپرمانکی بخواندش: #board، .piece[data-piece]، .flipped
import { Chess } from "../vendor/chess.js";

const $ = (s) => document.querySelector(s);
const FILES = "abcdefgh";
const START = new Chess().fen();
const BASE = '<rect x="26" y="80" width="48" height="8" rx="2"/>';
const SHAPES = {
  p: `<path d="M36 80C38 62 44 54 46 46h8c2 8 8 16 10 34z"/><circle cx="50" cy="34" r="13"/>${BASE}`,
  r: `<path d="M37 40h26l3 40H34z"/><path d="M32 20h9v8h5v-8h8v8h5v-8h9v20H32z"/>${BASE}`,
  n: `<path d="M34 80C34 62 46 56 46 44L33 50l-5-8 18-22 4-6 4 8c14 6 18 28 14 58z"/><circle class="dot" cx="47" cy="31" r="2.6"/>${BASE}`,
  b: `<path d="M42 58h16l6 22H36z"/><path d="M50 14c14 16 16 32 6 44H44C34 46 36 30 50 14z"/><path class="dt" d="M44 30l11 11"/>${BASE}`,
  q: `<path d="M24 34l13 24 3-32 10 30 10-30 3 32 13-24-8 46H32z"/><circle cx="24" cy="30" r="4.5"/><circle cx="40" cy="22" r="4.5"/><circle cx="60" cy="22" r="4.5"/><circle cx="76" cy="30" r="4.5"/>${BASE}`,
  k: `<path d="M30 80C22 54 36 38 50 38s28 16 20 42z"/><path d="M46 8h8v8h8v8h-8v12h-8V24h-8v-8h8z"/>${BASE}`,
};
const svg = (c, t) => `<svg class="pc pc-${c}" viewBox="0 0 100 100">${SHAPES[t]}</svg>`;

// ───── state ─────
let startFen = START;
let line = [];          // {from, to, promotion, san}
let ply = 0;
let game = new Chess();
let flipped = false;
let sel = null;
let names = { w: "White", b: "Black" };
let editing = null;     // { pos: {sq: "wp"}, pick: "wp", turn: "w" }
let hintOn = localStorage.getItem("an.hint") === "1";
let hintFrom = null;

const rebuild = () => {
  game = new Chess(startFen);
  for (let i = 0; i < ply; i++) game.move(line[i]);
};

// ───── board ─────
const cells = new Map();
function build() {
  const board = $("#board");
  board.textContent = "";
  cells.clear();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const fi = flipped ? 7 - c : c;
    const rank = flipped ? r + 1 : 8 - r;
    const sq = FILES[fi] + rank;
    const el = document.createElement("div");
    el.dataset.sq = sq;
    el.className = "sq" + ((fi + rank) % 2 === 1 ? " d" : "");
    if (c === 0) el.insertAdjacentHTML("beforeend", `<span class="coord rank">${rank}</span>`);
    if (r === 7) el.insertAdjacentHTML("beforeend", `<span class="coord file">${FILES[fi]}</span>`);
    board.appendChild(el);
    cells.set(sq, { el, base: el.className, key: "", piece: null });
  }
  board.classList.toggle("flipped", flipped);
}

function position() {
  if (editing) return editing.pos;
  const pos = {};
  for (const row of game.board()) for (const p of row) if (p) pos[p.square] = p.color + p.type;
  return pos;
}

function render(slideFrom) {
  const pos = position();
  const last = !editing && ply ? line[ply - 1] : null;
  const targets = new Map();
  if (sel && !editing) for (const m of game.moves({ square: sel, verbose: true })) targets.set(m.to, !!m.captured);
  for (const [sq, cell] of cells) {
    let cls = cell.base;
    if (last && (sq === last.from || sq === last.to)) cls += " last";
    if (sq === sel) cls += " sel";
    if (targets.has(sq)) cls += targets.get(sq) ? " ring" : " dot";
    if (hintOn && hintFrom === sq && !editing) cls += " hint-from";
    if (cell.el.className !== cls) cell.el.className = cls;
    const key = pos[sq] || "";
    if (key !== cell.key) {
      cell.key = key;
      cell.piece?.remove();
      cell.piece = null;
      if (key) {
        const p = document.createElement("span");
        p.className = "piece";
        p.dataset.piece = key;
        p.innerHTML = svg(key[0], key[1]);
        cell.el.appendChild(p);
        cell.piece = p;
      }
    }
  }
  if (slideFrom) slide(slideFrom.from, slideFrom.to);
  renderBars();
  renderMoves();
}

const colOf = (s) => (flipped ? 7 - FILES.indexOf(s[0]) : FILES.indexOf(s[0]));
const rowOf = (s) => (flipped ? +s[1] - 1 : 8 - +s[1]);
function slide(from, to) {
  const p = cells.get(to)?.piece;
  if (!p?.animate) return;
  const dx = (colOf(from) - colOf(to)) * 100, dy = (rowOf(from) - rowOf(to)) * 100;
  p.animate([{ transform: `translate(${dx}%, ${dy}%)` }, { transform: "none" }], { duration: 120, easing: "ease-out" });
}

function renderBars() {
  const top = flipped ? "w" : "b", bottom = flipped ? "b" : "w";
  for (const [id, c] of [["#top-bar", top], ["#bottom-bar", bottom]]) {
    $(id + " .pname").textContent = names[c];
    $(id + " .ava").className = "ava " + c;
  }
}

function renderMoves() {
  $("#moves").hidden = !line.length;
  const list = $("#move-list");
  list.textContent = "";
  const firstBlack = new Chess(startFen).turn() === "b";
  const startNo = +startFen.split(" ")[5] || 1;
  let li = null;
  line.forEach((m, i) => {
    const black = (i + (firstBlack ? 1 : 0)) % 2 === 1;
    if (!black || !li) {
      li = document.createElement("li");
      li.innerHTML = `<i>${startNo + Math.floor((i + (firstBlack ? 1 : 0)) / 2)}.</i>`;
      if (black) li.insertAdjacentHTML("beforeend", "<span>…</span>");
      list.appendChild(li);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = m.san;
    b.className = i + 1 === ply ? "cur" : "";
    b.onclick = () => goTo(i + 1);
    li.appendChild(b);
  });
  list.querySelector(".cur")?.scrollIntoView({ block: "nearest" });
}

// ───── moves ─────
function tryMove(from, to, animate) {
  const mv = game.moves({ square: from, verbose: true }).find((m) => m.to === to);
  if (!mv) return false;
  const done = game.move({ from, to, promotion: mv.promotion ? "q" : undefined });
  line = line.slice(0, ply);
  line.push({ from, to, promotion: done.promotion, san: done.san });
  ply++;
  sel = null;
  changed(animate ? { from, to } : null);
  return true;
}
function goTo(n) {
  n = Math.max(0, Math.min(line.length, n));
  if (n === ply) return;
  const step = n === ply + 1 ? line[ply] : null;
  ply = n;
  sel = null;
  rebuild();
  changed(step);
}
function changed(slideFrom) {
  hintFrom = null;
  render(slideFrom);
  askHint();
}

// ───── pointer: tap or drag ─────
const boardEl = () => $("#board");
function squareAt(x, y) {
  const r = boardEl().getBoundingClientRect();
  const c = Math.floor(((x - r.left) / r.width) * 8), w = Math.floor(((y - r.top) / r.height) * 8);
  if (c < 0 || c > 7 || w < 0 || w > 7) return null;
  return flipped ? FILES[7 - c] + (w + 1) : FILES[c] + (8 - w);
}
let drag = null;
function down(e) {
  const sq = squareAt(e.clientX, e.clientY);
  if (!sq) return;
  if (editing) {
    const cur = editing.pos[sq];
    if (cur === editing.pick || editing.pick === "x") delete editing.pos[sq];
    else editing.pos[sq] = editing.pick;
    return render();
  }
  const p = game.get(sq);
  if (sel && sel !== sq && tryMove(sel, sq, true)) return;
  if (p && p.color === game.turn()) {
    const wasSel = sel === sq;
    sel = sq;
    render();
    const piece = cells.get(sq).piece;
    drag = { sq, piece, x: e.clientX, y: e.clientY, moved: false, wasSel };
    boardEl().setPointerCapture?.(e.pointerId);
  } else if (sel) {
    sel = null;
    render();
  }
}
let hoverSq = null;
function move(e) {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  drag.piece.classList.add("drag");
  drag.piece.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;
  const sq = squareAt(e.clientX, e.clientY);
  if (sq !== hoverSq) {
    cells.get(hoverSq)?.el.classList.remove("hover");
    hoverSq = sq;
    cells.get(sq)?.el.classList.add("hover");
  }
}
function up(e) {
  if (!drag) return;
  const d = drag;
  drag = null;
  cells.get(hoverSq)?.el.classList.remove("hover");
  hoverSq = null;
  d.piece.classList.remove("drag");
  d.piece.style.transform = "";
  if (d.moved) {
    const to = squareAt(e.clientX, e.clientY);
    if (to && to !== d.sq) tryMove(d.sq, to, false);
  } else if (d.wasSel) {
    sel = null;
    render();
  }
}

// ───── engine hint (Stockfish) ─────
let sf = null, sfFen = null, sfDead = false;
function askHint() {
  if (!hintOn || editing || sfDead || game.isGameOver()) return;
  if (!sf) {
    try { sf = new Worker("../vendor/stockfish/stockfish-19-lite-single.js"); }
    catch { sfDead = true; return; }
    sf.onerror = () => { sfDead = true; };
    sf.onmessage = (e) => {
      const msg = String(e.data);
      if (!msg.startsWith("bestmove")) return;
      const asked = sfFen;
      sfFen = null;
      if (asked === game.fen()) {
        const m = msg.split(" ")[1] || "";
        if (/^[a-h][1-8]/.test(m)) {
          hintFrom = m.slice(0, 2);
          render();
          for (const id of ["cwh-a", "cbh-a"]) document.getElementById(id)?.beginElement?.();
        }
      } else askHint();
    };
    sf.postMessage("uci");
  }
  if (sfFen) { sf.postMessage("stop"); return; }   // the answer to the old position comes back first, then we ask again
  sfFen = game.fen();
  sf.postMessage("position fen " + sfFen);
  sf.postMessage("go movetime 1200");
}

// ───── load PGN / FEN ─────
function load(text) {
  text = text.trim();
  if (!text) return;
  try {
    if (/^[rnbqkpRNBQKP1-8]+(\/[rnbqkpRNBQKP1-8]+){7}(\s|$)/.test(text)) {
      startFen = new Chess(text).fen();
      line = [];
      names = { w: "White", b: "Black" };
    } else {
      const c = new Chess();
      c.loadPgn(text);
      const h = c.history({ verbose: true });
      const head = c.getHeaders?.() || {};
      startFen = h.length ? h[0].before : c.fen();
      line = h.map((m) => ({ from: m.from, to: m.to, promotion: m.promotion, san: m.san }));
      names = { w: head.White && head.White !== "?" ? head.White : "White", b: head.Black && head.Black !== "?" ? head.Black : "Black" };
    }
  } catch {
    showErr("This isn't a PGN or FEN we can read.");
    return;
  }
  ply = line.length;
  sel = null;
  rebuild();
  showErr("");
  $("#paste").value = "";
  $("#load").disabled = true;
  changed(null);
}
function showErr(t) { $("#err").hidden = !t; $("#err").textContent = t; }

function pgn() {
  const c = new Chess(startFen);
  c.setHeader?.("White", names.w);
  c.setHeader?.("Black", names.b);
  for (const m of line) c.move(m);
  return c.pgn();
}
function copy(text, what) {
  navigator.clipboard?.writeText(text).then(() => toast(what + " copied"), () => prompt(what, text));
}
let toastT = 0;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.hidden = true), 1600);
}

// ───── set up position ─────
function fenOf(pos, turn) {
  let s = "";
  for (let r = 8; r >= 1; r--) {
    let gap = 0;
    for (const f of FILES) {
      const k = pos[f + r];
      if (!k) { gap++; continue; }
      if (gap) { s += gap; gap = 0; }
      s += k[0] === "w" ? k[1].toUpperCase() : k[1];
    }
    if (gap) s += gap;
    if (r > 1) s += "/";
  }
  const castle = (pos.e1 === "wk" && pos.h1 === "wr" ? "K" : "") + (pos.e1 === "wk" && pos.a1 === "wr" ? "Q" : "")
    + (pos.e8 === "bk" && pos.h8 === "br" ? "k" : "") + (pos.e8 === "bk" && pos.a8 === "br" ? "q" : "");
  return `${s} ${turn} ${castle || "-"} - 0 1`;
}
function startSetup() {
  sel = null;
  editing = { pos: position(), pick: "wp", turn: game.turn() };
  $("#home").hidden = true;
  $("#setup").hidden = false;
  $("#setup-err").hidden = true;
  paintSetup();
  render();
}
function paintSetup() {
  for (const b of $("#palette").children) b.classList.toggle("on", b.dataset.pick === editing.pick);
  for (const b of document.querySelectorAll("[data-turn]")) b.classList.toggle("on", b.dataset.turn === editing.turn);
}
function endSetup(save) {
  if (save) {
    const fen = fenOf(editing.pos, editing.turn);
    try { new Chess(fen); }
    catch (err) {
      $("#setup-err").textContent = String(err.message || err).replace(/^Invalid FEN: /, "") + ".";
      $("#setup-err").hidden = false;
      return;
    }
    startFen = fen;
    line = [];
    ply = 0;
  }
  editing = null;
  $("#home").hidden = false;
  $("#setup").hidden = true;
  rebuild();
  changed(null);
}

// ───── wire up ─────
function act(a) {
  $("#menu").hidden = true;
  if (a === "flip") { flipped = !flipped; build(); render(); }
  else if (a === "new") { startFen = START; line = []; ply = 0; names = { w: "White", b: "Black" }; sel = null; rebuild(); changed(null); }
  else if (a === "setup") startSetup();
  else if (a === "fen") copy(editing ? fenOf(editing.pos, editing.turn) : game.fen(), "FEN");
  else if (a === "pgn") copy(pgn(), "PGN");
  else if (a === "hint") {
    hintOn = !hintOn;
    localStorage.setItem("an.hint", hintOn ? "1" : "0");
    paintHint();
    hintFrom = null;
    render();
    askHint();
  }
}
const paintHint = () => { $("#hint-toggle").textContent = "Best move hint: " + (hintOn ? "On" : "Off"); };

function init() {
  // ?fen=… or #fen=… opens that position
  const q = new URLSearchParams(location.search + "&" + location.hash.slice(1));
  if (q.get("fen")) { try { startFen = new Chess(q.get("fen")).fen(); } catch {} }
  if (q.get("flip") === "1") flipped = true;
  rebuild();
  build();
  render();
  paintHint();
  askHint();

  const b = boardEl();
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointermove", move);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("contextmenu", (e) => e.preventDefault());

  for (const el of document.querySelectorAll("[data-act]")) el.addEventListener("click", () => act(el.dataset.act));
  $("#gear").addEventListener("click", (e) => { e.stopPropagation(); $("#menu").hidden = !$("#menu").hidden; });
  document.addEventListener("click", (e) => { if (!e.target.closest("#menu")) $("#menu").hidden = true; });
  for (const el of document.querySelectorAll("[data-nav]")) {
    el.addEventListener("click", () => goTo({ first: 0, prev: ply - 1, next: ply + 1, last: line.length }[el.dataset.nav]));
  }
  addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || editing) return;
    if (e.key === "ArrowLeft") goTo(ply - 1);
    else if (e.key === "ArrowRight") goTo(ply + 1);
    else if (e.key === "ArrowUp") goTo(0);
    else if (e.key === "ArrowDown") goTo(line.length);
  });

  const input = $("#paste");
  input.addEventListener("input", () => { $("#load").disabled = !input.value.trim(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") load(input.value); });
  $("#load").addEventListener("click", () => load(input.value));
  $("#paste-btn").addEventListener("click", async () => {
    try { input.value = await navigator.clipboard.readText(); } catch {}
    input.focus();
    $("#load").disabled = !input.value.trim();
  });

  const pal = $("#palette");
  for (const c of "wb") for (const t of "kqrbnp") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.pick = c + t;
    btn.innerHTML = svg(c, t);
    btn.onclick = () => { editing.pick = c + t; paintSetup(); };
    pal.appendChild(btn);
  }
  for (const el of document.querySelectorAll("[data-turn]")) el.onclick = () => { editing.turn = el.dataset.turn; paintSetup(); };
  for (const el of document.querySelectorAll("[data-edit]")) {
    el.onclick = () => {
      if (el.dataset.edit === "clear") editing.pos = {};
      else { const c = new Chess(); editing.pos = {}; for (const row of c.board()) for (const p of row) if (p) editing.pos[p.square] = p.color + p.type; }
      render();
    };
  }
  $("#setup-done").onclick = () => endSetup(true);
  $("#setup-cancel").onclick = () => endSetup(false);
}
init();
