// کدی که در یک رشته‌ی جدا اجرا می‌شود. اگر متنش داخلِ خودِ صفحه باشد (اسکریپتِ تمپرمانکی یا نسخه‌ی آفلاین)
// از همان خوانده می‌شود، وگرنه از فایلِ کنارِ همین فایل.
const inline = (name) => document.getElementById("code-" + name)?.textContent;
export const hasInline = (name) => !!inline(name);
export function openWorker(name) {
  const code = inline(name);
  return code
    ? new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })))
    : new Worker(new URL(`./${name}.js`, import.meta.url), { type: "module" });
}
