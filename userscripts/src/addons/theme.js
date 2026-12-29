// افزونه‌ی ظاهر: تم بازی را پیش از بالا آمدنِ صفحه انتخاب می‌کند
BH.addon({
  id: 'theme',
  onlyOurs: true,
  name: 'ظاهر بازی',
  early() {
    const DEFAULT = 'cc';   // cc کلاسیک کامل · green سبز کلاسیک · plain بهانه‌گیر · space فضایی · '' انتخابِ خودِ بازی
    const theme = GM_getValue('theme', DEFAULT);
    if (theme) try { localStorage.setItem('eh.theme', theme); } catch {}
    const names = { cc: 'کلاسیک کامل', green: 'سبز کلاسیک', plain: 'بهانه‌گیر', space: 'فضایی', '': 'انتخابِ خودِ بازی' };
    for (const [id, name] of Object.entries(names)) {
      GM_registerMenuCommand('ظاهر: ' + name, () => { GM_setValue('theme', id); location.reload(); });
    }
  },
});
