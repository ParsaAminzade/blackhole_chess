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
