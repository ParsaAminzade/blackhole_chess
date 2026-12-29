// تخته را از روی ساختارش می‌شناسد، نه از روی آدرس. اگر تخته‌ای نباشد هیچ کاری نمی‌کند.
//   run(true)   سایتِ خودمان: <div id="board" data-chess-game>
//   run(false)  هر تخته‌ای که در PROFILES فایلِ chess-events.js آمده
const BOARDS = 'wc-chess-board, cg-board, .board-b72b1, #board, .chess-board';   // فقط برای بیدار شدن؛ تشخیصِ اصلی با chess-events.js است
const whenBoard = (run) => {
  let started = false;
  const go = (ours) => {
    if (started) return;
    started = true;
    if (siteBlocked(location.hostname)) return;
    // نسخه‌ی آفلاین همین اسکریپت را داخلِ خودش دارد؛ دو بار اجرا نشود
    if (typeof BUILT_IN === 'undefined' && document.documentElement.classList.contains('offline')) return;
    run(ours);
  };
  const ours = () => document.getElementById('board')?.hasAttribute('data-chess-game');
  const look = () => {
    if (document.querySelector(BOARDS)) go(false);
    else setTimeout(look, 1500);   // بعضی سایت‌ها تخته را دیرتر می‌سازند
  };
  if (ours()) return go(true);
  if (document.readyState !== 'loading') return look();
  const watch = new MutationObserver(() => { if (ours()) { watch.disconnect(); go(true); } });
  watch.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => { watch.disconnect(); if (!started) look(); }, { once: true });
};
