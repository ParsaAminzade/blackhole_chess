// نسخه‌ی آفلاین تمپرمانکی ندارد؛ این‌ها جای ابزارهای آن را می‌گیرد و تنظیم‌ها را در مرورگر نگه می‌دارد.
document.documentElement.classList.add('offline');
const BUILT_IN = true;
const mem = {};
const box = {
  get: (k) => { try { return localStorage.getItem(k) ?? undefined; } catch { return mem[k]; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
};
if (box.get('eh.known') !== '1') box.set('eh.known', '1');   // ورود لازم نیست
const GM_getValue = (k, d) => {
  if (k === 'theme') return box.get('eh.theme') ?? d;          // ظاهر از تنظیماتِ خودِ بازی انتخاب می‌شود
  const v = box.get('bh.' + k);
  return v === undefined ? d : JSON.parse(v);
};
const GM_setValue = (k, v) => box.set(k === 'theme' ? 'eh.theme' : 'bh.' + k, k === 'theme' ? v : JSON.stringify(v));
const GM_registerMenuCommand = (name, fn) => {
  if (name === 'افزونه‌ها') document.addEventListener('click', (e) => { if (e.target.closest('#addons-open')) fn(); });
};
window.fetch = () => Promise.reject(new TypeError('offline'));   // این نسخه با هیچ سروری کار ندارد
