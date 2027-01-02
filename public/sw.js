/* معيار: الصفحة من الشبكة أولًا، فلا يعلق أحد على نسخة قديمة. وبلا إنترنت تُفتح آخر نسخة كاملة حُفظت على الجهاز. */
const COPY = 'mayar-copy-', FONTS = 'mayar-fonts', WAIT = 5000;
const NAMES = /(?:\.\/|\/?assets\/)([\w-]+-[\w-]{6,}\.(?:js|css|woff2?|svg|png))/g;
const names = (text) => [...new Set([...text.matchAll(NAMES)].map((m) => `/assets/${m[1]}`))];
const isPage = (html) => html.includes('id="root"');

/** آخر نسخة اكتملت: الصفحة تُكتب فيها بعد كل ملفاتها، فوجودها دليل اكتمالها. */
async function saved() {
  for (const k of (await caches.keys()).filter((x) => x.startsWith(COPY)).sort().reverse()) { const r = await (await caches.open(k)).match('/'); if (r) return { name: k, page: r, html: await r.clone().text() }; }
  return null;
}
async function save(html) {
  const last = await saved();
  if (!isPage(html) || (last && last.html === html)) return;
  const name = COPY + Date.now(), box = await caches.open(name), seen = new Set(), must = names(html), todo = [...must];
  try {
    while (todo.length) {
      const url = todo.pop();
      if (seen.has(url)) continue;
      seen.add(url);
      const res = (await caches.match(url)) || (await fetch(url).catch(() => null));
      // ملف غير موجود يعود من الخادم صفحةً بدل أن يعود خطأ
      if (!res || !res.ok || /html/.test(res.headers.get('content-type') || '')) { if (must.includes(url)) throw new Error(url); continue; }
      const text = /\.js$/.test(url) ? await res.clone().text() : '';
      await box.put(url, res);
      if (text) todo.push(...names(text));
    }
    await box.put('/', new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  } catch (e) { await caches.delete(name); return; }
  // تبقى النسخة السابقة أيضًا، لأن صفحة مفتوحة منها قد تطلب ملفًا بعد قليل
  const old = (await caches.keys()).filter((k) => k.startsWith(COPY)).sort().reverse().slice(2);
  await Promise.all(old.map((k) => caches.delete(k)));
}
let saving = Promise.resolve();
const remember = (html) => (saving = saving.then(() => save(html)).catch(() => undefined));
const refresh = () => fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then(remember).catch(() => undefined);

async function page(e) {
  const net = fetch(e.request), later = (r) => (r && r.ok ? r.clone().text().then(remember) : undefined);
  const quick = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, WAIT, null))]);
  if (quick && (quick.ok || quick.type === 'opaqueredirect')) { e.waitUntil(later(quick)); return quick; }
  const last = await saved();
  if (!last) return quick || net;
  if (!quick) e.waitUntil(net.then(later).catch(() => undefined));
  return last.page;
}
async function asset(e) {
  const hit = await caches.match(e.request, { ignoreVary: true });
  return hit || fetch(e.request);
}
async function font(e) {
  const box = await caches.open(FONTS), hit = await box.match(e.request.url), net = fetch(e.request.url, { mode: 'cors', credentials: 'omit' }).then((r) => { if (r.ok) e.waitUntil(box.put(e.request.url, r.clone())); return r; });
  if (!hit) return net.catch(() => fetch(e.request));
  if (/googleapis/.test(e.request.url)) e.waitUntil(net.catch(() => undefined)); else net.catch(() => undefined);
  return hit;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter((k) => /^workbox-|^google-fonts-cache$|^gstatic-fonts-cache$/.test(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
  // صفحة مفتوحة من نسخة قديمة لا تعرف هذه التحية، فنفتحها من جديد. لا ننتظرها هنا لأنها تنتظرنا.
  void self.clients.matchAll({ type: 'window' }).then((list) => list.forEach(async (c) => {
    const knows = await new Promise((ok) => { const ch = new MessageChannel(); ch.port1.onmessage = () => ok(true); setTimeout(ok, 1500, false); c.postMessage({ mayar: 'hello' }, [ch.port2]); });
    if (!knows) c.navigate(c.url).catch(() => undefined);
  }));
});
self.addEventListener('message', (e) => { if (e.data && e.data.mayar === 'keep') e.waitUntil(refresh()); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate' && u.origin === self.location.origin) e.respondWith(page(e));
  else if (u.origin === self.location.origin && u.pathname.startsWith('/assets/')) e.respondWith(asset(e));
  else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(font(e));
});
