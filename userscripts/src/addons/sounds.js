// افزونه‌ی صداها: از هر حرکت فقط مهم‌ترین صدا پخش می‌شود
BH.addon({
  id: 'sounds',
  name: 'صداها',
  files: {   // هر کدام را می‌شود از پنل با فایلِ خودتان عوض کرد
    capture: { name: 'صدای زدن مهره', default: () => GM_getResourceURL('capture') },
    check: { name: 'صدای کیش', default: () => GM_getResourceURL('check') },
    mate: { name: 'صدای مات', default: () => GM_getResourceURL('mate') },
  },
  start({ on, play, preload }) {
    const RANK = { capture: 1, check: 2, mate: 3 };
    let want = null;
    const sound = (name) => () => {
      if (!want) queueMicrotask(() => { play(want); want = null; });
      if (!want || RANK[name] > RANK[want]) want = name;
    };
    on(['capture', 'captured'], sound('capture'));
    on(['check', 'checked'], sound('check'));
    on(['win', 'lose'], sound('mate'));
    preload();   // تا اولین صدا دیر نرسد
  },
});
