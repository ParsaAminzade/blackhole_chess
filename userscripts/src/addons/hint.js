// افزونه‌ی سرنخ: بهترین حرکت را خودِ بازی حساب می‌کند؛ اینجا فقط شکلِ نشان دادنش روی مهره‌های شماست
BH.addon({
  id: 'hint',
  name: 'کم‌رنگ شدن مهره‌ی سرنخ',
  css: `
    .pc.own .shade { transition: opacity 5s ease; }        /* سرعتِ کم‌رنگ شدن */
    .sq.hint-from .pc.own .shade { opacity: .4; }          /* مقدارِ کم‌رنگ شدن */
  `,
});
