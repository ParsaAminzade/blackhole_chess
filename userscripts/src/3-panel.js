// پنلِ افزونه‌ها: روشن و خاموش، بارگذاریِ فایل، حذف
const loadProblems = [];
const readFile = (file, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('فایل خوانده نشد.')); r[how](file); });
function openPanel() {
  document.getElementById('bh-panel')?.remove();
  const host = document.createElement('div');
  host.id = 'bh-panel';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host { all: initial; }
    .back { position: fixed; inset: 0; z-index: 2147483600; background: rgba(0,0,0,.6); display: grid; place-items: center; padding: 12px; }
    section { direction: rtl; box-sizing: border-box; width: min(440px, 100%); max-height: 92vh; overflow: auto; background: #262421; color: #fff;
      border-radius: 8px; padding: 16px; font: 15px/1.6 Abar, Vazirmatn, Tahoma, sans-serif; }
    h2 { margin: 0 0 8px; font-size: 19px; }
    .card { background: #312e2b; border-radius: 6px; padding: 8px 12px; margin: 8px 0; }
    .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px; }
    .row > span, .row > label { flex: 1; } .row > label { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 700; }
    input[type=checkbox] { width: 22px; height: 22px; accent-color: #81b64c; }
    select { min-height: 40px; max-width: 65%; padding: 0 10px; border: 1px solid #5a5754; border-radius: 6px; background: #4a4744; color: #fff; font: inherit; }
    input[type=file] { display: none; }
    button, .up { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 14px; border: 0; border-radius: 6px;
      background: #4a4744; color: #fff; font: inherit; font-weight: 700; cursor: pointer; flex: none !important; }
    .main { background: #81b64c; color: #17210c; }
    .msg { min-height: 1.6em; margin: 6px 0; color: #fa9a90; white-space: pre-line; }
  </style><div class="back"><section role="dialog" aria-label="افزونه‌ها"><h2>افزونه‌ها</h2><div class="list"></div>
    <p class="msg" role="alert"></p><div class="row"><label class="up main">بارگذاری فایل افزونه<input type="file" class="new"></label><button class="done">ذخیره و بستن</button></div></section></div>`;
  const $ = (q) => root.querySelector(q);
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const say = (t) => { $('.msg').textContent = t; };
  let dirty = false;
  const draw = () => {
    $('.list').textContent = '';
    const offList = GM_getValue('off', []), saved = GM_getValue('addons', {});
    for (const a of [...addons.values()].filter(fits)) {
      const card = make('div', '', 'card'), row = make('div', '', 'row'), label = make('label'), box = make('input');
      box.type = 'checkbox'; box.checked = !offList.includes(a.id);
      box.onchange = () => { dirty = true; GM_setValue('off', box.checked ? GM_getValue('off', []).filter((x) => x !== a.id) : [...GM_getValue('off', []), a.id]); };
      label.append(box, a.name || a.id); row.append(label);
      if (saved[a.id]) {
        const del = make('button', 'حذف');
        del.onclick = () => { const all = GM_getValue('addons', {}); delete all[a.id]; GM_setValue('addons', all); for (const n of Object.keys(a.files ?? {})) GM_setValue(fileKey(a.id, n), ''); location.reload(); };
        row.append(del);
      }
      card.append(row);
      for (const [name, o] of Object.entries(a.options ?? {})) {
        const line = make('label', '', 'row pick'), list = make('select');
        for (const [v, text] of Object.entries(o.values)) { const op = make('option', text); op.value = v; list.append(op); }
        list.value = optionOf(a, name);
        list.onchange = () => { GM_setValue(optionKey(a.id, name), list.value); dirty = true; };
        line.append(make('span', o.name || name), list); card.append(line);
      }
      for (const [name, f] of Object.entries(a.files ?? {})) {
        const line = make('div', '', 'row'), own = !!GM_getValue(fileKey(a.id, name), '');
        line.append(make('span', (f.name || name) + (own ? ' (فایل شما)' : '')));
        const up = make('label', 'عوض کردن', 'up'), pick = make('input');
        pick.type = 'file';
        pick.onchange = async () => {
          try {
            const file = pick.files[0];
            if (!file) return;
            if (file.size > 2e6) throw new Error('حجم فایل باید کمتر از ۲ مگابایت باشد.');
            GM_setValue(fileKey(a.id, name), await readFile(file, 'readAsDataURL'));
            dirty = true; say(''); draw();
          } catch (err) { say(err.message); }
        };
        up.append(pick); line.append(up);
        if (own) { const back = make('button', 'برگرداندن'); back.onclick = () => { GM_setValue(fileKey(a.id, name), ''); dirty = true; draw(); }; line.append(back); }
        card.append(line);
      }
      $('.list').append(card);
    }
  };
  $('.new').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const code = await readFile(file, 'readAsText');
      const a = readAddonFile(code);
      register(a, true);
      GM_setValue('addons', { ...GM_getValue('addons', {}), [a.id]: code });
      dirty = true; say(''); draw();
    } catch (err) { say('این فایل اضافه نشد: ' + err.message); }
  };
  $('.done').onclick = () => { host.remove(); if (dirty) location.reload(); };
  draw();
  say(loadProblems.join('\n'));
  document.documentElement.appendChild(host);
}
