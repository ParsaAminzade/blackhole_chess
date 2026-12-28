// صفحه‌ی تحلیلِ جدا: صفحه‌ی سبز، نوارِ بازیکن‌ها، پنلِ تحلیل.
// بُرد را طوری می‌سازد که اسکریپتِ تمپرمانکی بخواندش: #board، .piece[data-piece]، .flipped
import { Chess } from "../vendor/chess.js";
import { PIECES } from "./pieces.js";

const $ = (s) => document.querySelector(s);
const FILES = "abcdefgh";
const START = new Chess().fen();
// مهره‌های کلاسیک: بدنه‌ی پهن، خطِ دورِ ضخیم، پایه‌ی گرد
const BASE = '<path d="M24 89h52a4 4 0 0 0 4-4v-1a7 7 0 0 0-7-7H27a7 7 0 0 0-7 7v1a4 4 0 0 0 4 4z"/>';
const COLLAR = (y, w) => `<path d="M${50 - w} ${y}h${w * 2}a3.5 3.5 0 0 1 0 7H${50 - w}a3.5 3.5 0 0 1 0-7z"/>`;
const SHAPES = {
  p: `<path d="M41 56c0 9-5 15-11 21h40c-6-6-11-12-11-21z"/>${COLLAR(49, 13)}<circle cx="50" cy="33" r="13"/>${BASE}`,
  r: `<path d="M36 40h28l3 32H33z"/><path d="M27 13h11v8h6v-8h12v8h6v-8h11v20l-6 7H33l-6-7z"/>${COLLAR(70, 19)}<path class="ln" d="M34 33h32"/>${BASE}`,
  n: `<path d="M35 77c-3-13 2-21 11-29-7 3-13 6-18 4-5-2-5-9-1-13l15-15c2-7 6-11 11-12l2 7c13 5 21 18 21 36 0 8-2 15-4 22z"/>${COLLAR(72, 18)}<circle class="eye" cx="46" cy="29" r="3"/><path class="ln" d="M54 22c6 6 10 14 11 24"/>${BASE}`,
  b: `<path d="M41 64c0 6-4 10-9 13h36c-5-3-9-7-9-13z"/>${COLLAR(57, 14)}<path d="M50 20c13 10 18 21 14 31-2 5-7 7-14 7s-12-2-14-7c-4-10 1-21 14-31z"/><circle cx="50" cy="14" r="5.5"/><path class="ln" d="M54 30l-9 10"/>${BASE}`,
  q: `<path d="M24 33l10 31 4-34 9 31 3-35 3 35 9-31 4 34 10-31-6 39H30z"/><circle cx="24" cy="29" r="5"/><circle cx="37" cy="24" r="5"/><circle cx="50" cy="20" r="5"/><circle cx="63" cy="24" r="5"/><circle cx="76" cy="29" r="5"/>${COLLAR(70, 21)}${BASE}`,
  k: `<path d="M50 31c-15 0-27 8-25 22 2 10 8 17 10 21h30c2-4 8-11 10-21 2-14-10-22-25-22z"/><path d="M46 5h8v7h7v8h-7v9h-8v-9h-7v-8h7z"/><path class="ln" d="M33 58c11 4 23 4 34 0"/>${COLLAR(70, 19)}${BASE}`,
};
const svg = (c, t) => PIECES[c + t];

// ───── state ─────
let startFen = START;
let line = [];          // {from, to, promotion, san}
let ply = 0;
let game = new Chess();
let flipped = false;
let sel = null;
let names = { w: "White", b: "Black" };
let editing = null;     // { pos: {sq: "wp"}, pick: "wp", turn: "w" }
let hintOn = localStorage.getItem("an.hint") !== "0";
const hintAllowed = () => document.documentElement.classList.contains("fx-hint");   // سرنخ فقط با افزونه‌ی سرنخِ اسکریپت
let hintFrom = null, hintTo = null;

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
    cells.set(sq, { el, base: el.className, key: "", piece: null, rankEl: el.querySelector(".rank"), fileEl: el.querySelector(".file"), rank: String(rank), file: FILES[fi] });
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
  // سرنخِ حرف و عدد: اول ردیف و ستونِ مهره کم‌رنگ می‌شود؛ وقتی همان مهره را برداشتید، ردیف و ستونِ مقصد
  const tip = hintOn && hintFrom && !editing;
  const markSq = tip ? (sel === hintFrom ? hintTo : hintFrom) : null;
  const markCls = tip && sel === hintFrom ? " dim2" : " dim";
  for (const [sq, cell] of cells) {
    if (cell.rankEl) { const k = "coord rank" + (markSq && markSq[1] === cell.rank ? markCls : ""); if (cell.rankEl.className !== k) cell.rankEl.className = k; }
    if (cell.fileEl) { const k = "coord file" + (markSq && markSq[0] === cell.file ? markCls : ""); if (cell.fileEl.className !== k) cell.fileEl.className = k; }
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
  p.animate([{ transform: `translate(${dx}%, ${dy}%)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2, .9, .3, 1.25)" });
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

// ───── sound and effects: «سیییگ»، کیش، مات ─────
// اگر اسکریپتِ تمپرمانکی روشن باشد (html.fx-ext)، این‌ها را آن می‌سازد و اینجا تکرار نمی‌شود
const VOICES = {};
function voice(k) {
  const a = (VOICES[k] ||= new Audio("../sounds/" + k + ".ogg"));
  a.currentTime = 0;
  a.play().catch(() => {});
}
function mark(sq, cls, ms, text) {
  const host = cells.get(sq)?.el;
  if (!host) return;
  const el = document.createElement("span");
  el.className = "fx " + cls;
  if (text) el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
function effects(m) {
  if (!m || document.documentElement.classList.contains("fx-ext")) return;
  const san = m.san || "";
  const mate = san.endsWith("#"), check = san.endsWith("+"), hit = san.includes("x");
  if (hit) {
    const victim = m.flags?.includes("e") ? m.to[0] + m.from[1] : m.to;
    mark(victim, "fx-ring", 520);
    mark(victim, "fx-zing", 1000, "سیییگ");
  }
  if (check || mate) {
    const king = Object.entries(position()).find(([, k]) => k === game.turn() + "k")?.[0];
    if (king) mark(king, mate ? "fx-mate" : "fx-check", mate ? 3700 : 1400);
  }
  if (mate) voice("mate");
  else if (check) voice("check");
  else if (hit) voice("capture");
}

// ───── moves ─────
function tryMove(from, to, animate) {
  const mv = game.moves({ square: from, verbose: true }).find((m) => m.to === to);
  if (!mv) return false;
  const done = game.move({ from, to, promotion: mv.promotion ? "q" : undefined });
  line = line.slice(0, ply);
  line.push({ from, to, promotion: done.promotion, san: done.san, flags: done.flags });
  ply++;
  sel = null;
  changed(animate ? { from, to } : null);
  effects(line[ply - 1]);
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
  if (step) effects(step);
}
function changed(slideFrom) {
  hintFrom = hintTo = null;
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
  if (!hintAllowed() || !hintOn || editing || sfDead || game.isGameOver()) return;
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
          hintTo = m.slice(2, 4);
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
const paintHint = () => { $("#hint-toggle").hidden = !hintAllowed(); $("#hint-toggle").textContent = "Best move hint: " + (hintOn ? "On" : "Off"); };

window.addEventListener("fx-hint", () => { paintHint(); if (!hintFrom) askHint(); });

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
