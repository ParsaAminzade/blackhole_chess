// سایت‌های غیرمجاز: اسکریپت آنجا اصلاً روشن نمی‌شود.
// اسمشان اینجا نیست، فقط اثرِ یک‌طرفه‌شان. build.mjs فهرست را از فایلِ خصوصیِ blocked-sites.txt می‌سازد.
const BLOCKED = [];
const siteMark = (name) => {
  let a = 0x9e3779b9, b = 0x243f6a88;
  for (let round = 0; round < 3000; round++) {   // تکرار، حدس زدنِ انبوه را کند می‌کند
    for (let i = 0; i < name.length; i++) {
      const c = name.charCodeAt(i) + round;
      a = Math.imul(a ^ c, 0x85ebca6b); a ^= a >>> 13;
      b = Math.imul(b ^ c ^ a, 0xc2b2ae35); b ^= b >>> 16;
    }
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
const siteBlocked = (host) => {   // زیردامنه‌ها هم حساب‌اند: www.example.com ← example.com
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  return parts.some((_, i) => i < parts.length - 1 && BLOCKED.includes(siteMark(parts.slice(i).join('.'))));
};
