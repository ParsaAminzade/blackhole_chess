// افزونه‌ی افکت‌ها: «سیییگ»، حلقه، تپشِ کیش و مات، فرودِ مهره
BH.addon({
  id: 'effects',
  name: 'افکت‌های تصویری',
  css: `
    .bhfx-zing { display: grid; place-items: center; white-space: nowrap;
      font: 900 clamp(20px, 5.4vw, 38px)/1 Abar, Vazirmatn, Tahoma, sans-serif; color: #fff3d9;
      -webkit-text-stroke: 1.5px #7a2c08; text-shadow: 0 3px 0 #c85a18; animation: bhfx-zing .95s cubic-bezier(.2,.9,.2,1) both; }
    @keyframes bhfx-zing {
      0%   { transform: scale(.2) rotate(-14deg) skewX(-18deg); opacity: 0; }
      18%  { transform: translateY(-12%) scale(1.25) rotate(-8deg) skewX(-10deg); opacity: 1; }
      42%  { transform: translate(3%, -14%) scale(1.14) rotate(-6deg) skewX(-10deg); }
      70%  { transform: translateY(-28%) scale(1.08) rotate(-8deg) skewX(-10deg); opacity: 1; }
      100% { transform: translateY(-70%) scale(.9) rotate(-8deg) skewX(-10deg); opacity: 0; } }
    .bhfx-ring { border-radius: 50%; border: 4px solid rgba(255,160,80,.9); animation: bhfx-ring .5s ease-out both; }
    @keyframes bhfx-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
    .bhfx-check { background: radial-gradient(circle, rgba(255,60,60,.75), rgba(255,60,60,0) 70%); animation: bhfx-pulse .45s ease-in-out 3 alternate both; }
    .bhfx-mate { background: radial-gradient(circle, rgba(255,40,40,.95), rgba(120,0,0,0) 70%); animation: bhfx-pulse .6s ease-in-out 6 alternate both; }
    @keyframes bhfx-pulse { from { transform: scale(.8); opacity: .3; } to { transform: scale(1.35); opacity: 1; } }
    .bhfx-touch { border-radius: 18%; box-shadow: inset 0 0 0 3px rgba(150,200,255,.85); animation: bhfx-fade .35s ease-out both; }
    @keyframes bhfx-fade { from { opacity: 1; } to { opacity: 0; } }
  `,
  start({ on, mark, pieceAt }) {
    const land = (square) => pieceAt(square)?.animate(
      [{ transform: 'translateY(-16%) scale(1.14)' }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.25)' });
    on('move', (m) => land(m.to));
    on('castle', (m) => land((m.square[0] === 'g' ? 'f' : 'd') + m.square[1]));   // رخِ قلعه
    on(['capture', 'captured'], (m) => { mark(m.square, 'bhfx-ring', 520); mark(m.square, 'bhfx-zing', 1000, 'سیییگ'); });
    on(['check', 'checked'], (m) => mark(m.square, 'bhfx-check', 1400));
    on(['win', 'lose'], (m) => mark(m.king, 'bhfx-mate', 3700));
    on('touch', (m) => mark(m.square, 'bhfx-touch', 360));
  },
});
