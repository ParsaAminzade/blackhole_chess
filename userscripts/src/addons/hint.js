// افزونه‌ی سرنخ: سایت بدونِ این افزونه سرنخ ندارد. موتورِ «سبک خودتان» داخلِ همین اسکریپت است (src/engine)؛ متنش را به صفحه می‌دهیم تا در یک رشته‌ی جدا اجرا شود.
// در بازیِ آنلاین با آدمِ دیگر، سایت سرنخ نمی‌دهد.
BH.addon({
  id: 'hint',
  onlyOurs: true,   // روی سایت‌های دیگر حریف آدم است؛ آنجا حرکت پیشنهاد نمی‌شود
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
    const code = document.createElement('script');
    code.type = 'text/plain';   // خودش اجرا نمی‌شود
    code.id = 'code-style-worker';
    code.textContent = STYLE_ENGINE;
    document.documentElement.append(code);
    document.documentElement.dataset.hintModel = option('model');
    document.documentElement.classList.add('fx-hint');
  },
  start() { window.dispatchEvent(new Event('fx-hint')); },   // اگر صفحه زودتر از اسکریپت بالا آمده باشد
});
