// سایتِ ما را از روی ساختارش می‌شناسد، نه از روی آدرس: <div id="board" data-chess-game>
// اگر این نشانه در صفحه نباشد، اسکریپت هیچ کاری نمی‌کند.
const whenOurs = (run) => {
  const ours = () => document.getElementById('board')?.hasAttribute('data-chess-game');
  const go = () => {
    // نسخه‌ی آفلاین همین اسکریپت را داخلِ خودش دارد؛ دو بار اجرا نشود
    if (typeof BUILT_IN === 'undefined' && document.documentElement.classList.contains('offline')) return;
    run();
  };
  if (ours()) return go();
  if (document.readyState !== 'loading') return;
  const watch = new MutationObserver(() => { if (ours()) { watch.disconnect(); go(); } });
  watch.observe(document, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => watch.disconnect(), { once: true });
};
