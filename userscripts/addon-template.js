// نمونه‌ی افزونه: موقع قلعه، نوشته‌ای روی شاه نشان می‌دهد و صدایی را که در پنل انتخاب کرده‌اید پخش می‌کند.
// این فایل را کپی کنید، عوضش کنید و از منوی تمپرمانکی → «افزونه‌ها» → «بارگذاری فایل افزونه» اضافه‌اش کنید.
// فقط فایلی را بارگذاری کنید که خودتان یا کسی که به او اعتماد دارید نوشته است.

BH.addon({
  id: 'castle',             // نامِ یکتا، انگلیسی. فایلِ تازه با همین id جای قبلی را می‌گیرد
  name: 'افکت قلعه',        // نامی که در پنل دیده می‌شود

  // فایل‌هایی که از پنل بارگذاری می‌شوند (اختیاری)
  files: {
    sound: { name: 'صدای قلعه' },
  },

  // گزینه‌هایی که در پنل انتخاب می‌شوند (اختیاری)؛ با option('size') خوانده می‌شود
  // options: { size: { name: 'اندازه', default: 'big', values: { big: 'بزرگ', small: 'کوچک' } } },

  // ظاهر (اختیاری)
  css: `
    .castle-text { display: grid; place-items: center; font: 900 26px/1 Abar, Tahoma, sans-serif; color: #fff; -webkit-text-stroke: 1px #2f5d14;
      animation: castle-text 1.2s ease-out both; }
    @keyframes castle-text { from { transform: scale(.4); opacity: 0; } 30% { transform: scale(1.2); opacity: 1; } to { transform: translateY(-80%); opacity: 0; } }
  `,

  // کارِ افزونه
  // رویدادها: move, capture, captured, castle, promote, check, checked, win, lose, draw, touch, reset
  // ابزارها: on, mark(خانه, کلاس, میلی‌ثانیه, متن), play(نامِ فایل), pieceAt(خانه), eachPiece, getPosition, getMyColor
  start({ on, mark, play }) {
    on('castle', (m) => {
      mark(m.square, 'castle-text', 1200, 'قلعه');
      play('sound');
    });
  },
});
