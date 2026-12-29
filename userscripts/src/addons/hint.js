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
