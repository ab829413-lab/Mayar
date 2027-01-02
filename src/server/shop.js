// ربط البيع بـ Payhip. يعمل على خادم Cloudflare وحده: مفتاح المنتج السري لا يصل إلى المتصفح أبدًا.
// المشتري يكتب مفتاحه، فنسأل Payhip عنه، ونعطيه كود تفعيل من المخزون. المفتاح الواحد يأخذ كودًا واحدًا دائمًا.

export const KEY_SHAPE = /^[A-Z0-9]{4,8}(?:-[A-Z0-9]{4,8}){2,5}$/;
const CODE_SHAPE = /^MYR-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const LINK_SHAPE = /^https:\/\/payhip\.com\/b\/([A-Za-z0-9]{3,12})$/;
const ISSUER = 'https://securetoken.google.com/', KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const read = async (db, k) => (await db.prepare('SELECT v FROM settings WHERE k = ?').bind(k).first())?.v ?? '';
const write = (db, k, v) => db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').bind(k, v);
export const cleanLink = (raw) => { const m = LINK_SHAPE.exec(String(raw ?? '').trim().replace(/[?#].*$/, '').replace(/\/$/, '')); return m ? `https://payhip.com/b/${m[1]}` : ''; };
const linkCode = (link) => link.split('/').pop();

/** يسأل Payhip عن مفتاح. ok: صالح. no: غير معروف أو ملغى. down: لم نصل إليه. secret: المفتاح السري غير صحيح. */
export async function askPayhip(key, secret, link, get = fetch) {
  let r;
  try { r = await get(`https://payhip.com/api/v2/license/verify?license_key=${encodeURIComponent(key)}`, { headers: { 'product-secret-key': secret, accept: 'application/json' } }); } catch { return 'down'; }
  if (r.status === 401 || r.status === 403) return 'secret';
  if (r.status === 429 || r.status >= 500) return 'down';
  const d = (await r.json().catch(() => null))?.data;
  if (!r.ok || !d || d.license_key !== key) return 'no';
  // المفتاح السري يخص منتجًا واحدًا، ونتأكد من المنتج أيضًا
  return d.enabled === true && (!d.product_link || String(d.product_link).split('/').pop() === linkCode(link)) ? 'ok' : 'no';
}

const taken = async (db, key) => (await db.prepare('SELECT code FROM stock WHERE lic = ?').bind(key).first())?.code ?? '';
/** كود هذا المفتاح: القديم إن أخذه من قبل، وإلا فكود جديد. طلبان في اللحظة نفسها لا يأخذان كودين. */
export async function codeFor(db, key, now = Date.now()) {
  const had = await taken(db, key);
  if (had) return had;
  try { const r = await db.prepare('UPDATE stock SET lic = ?, at = ? WHERE code = (SELECT code FROM stock WHERE lic IS NULL ORDER BY rowid LIMIT 1) AND lic IS NULL RETURNING code').bind(key, now).first(); if (r?.code) return r.code; } catch { /* سبقنا طلب آخر بالمفتاح نفسه */ }
  return taken(db, key);
}

export async function unlock(req, env, get = fetch) {
  const body = await req.json().catch(() => null), key = String(body?.key ?? '').trim().toUpperCase().replace(/[\s_–—]+/g, '-').replace(/-+/g, '-');
  if (!KEY_SHAPE.test(key)) return json({ error: 'format' }, 400);
  if (!env.SHOP) return json({ error: 'closed' }, 503);
  const secret = await read(env.SHOP, 'secret'), link = await read(env.SHOP, 'link');
  if (!secret || !link) return json({ error: 'closed' }, 503);
  const said = await askPayhip(key, secret, link, get);
  if (said === 'no') return json({ error: 'unknown' }, 404);
  if (said !== 'ok') { console.error('payhip', said); return json({ error: 'down' }, 502); }
  const code = await codeFor(env.SHOP, key);
  if (!code) { console.error('stock is empty'); return json({ error: 'empty' }, 503); }
  return json({ code });
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));
/** هوية موقعة من Google لصاحب المنصة وحده. */
export async function isOwner(token, owner, project, get = fetch, now = Date.now()) {
  try {
    const [h, p, s] = String(token).split('.'), head = part(h), who = part(p), sec = now / 1000;
    if (head.alg !== 'RS256' || who.aud !== project || who.iss !== ISSUER + project || !(who.exp > sec) || !(who.iat <= sec + 300) || !who.sub) return false;
    if (who.email_verified !== true || String(who.email).toLowerCase() !== owner) return false;
    const jwk = (await (await get(KEYS)).json()).keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(s), new TextEncoder().encode(`${h}.${p}`));
  } catch { return false; }
}

export async function shopInfo(env) { return json({ link: env.SHOP ? ((await read(env.SHOP, 'secret')) ? await read(env.SHOP, 'link') : '') : '' }); }

/** شاشة صاحب المنصة: رابط المنتج، والمفتاح السري (يُكتب ولا يُقرأ)، والمخزون. */
export async function manage(req, env, owner, project, get = fetch) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!(await isOwner(token, owner, project, get))) return json({ error: 'denied' }, 403);
  if (!env.SHOP) return json({ error: 'closed' }, 503);
  const db = env.SHOP, b = (await req.json().catch(() => null)) ?? {}, todo = [];
  if (b.link !== undefined) { const link = cleanLink(b.link); if (!link) return json({ error: 'link' }, 400); todo.push(write(db, 'link', link)); }
  if (b.secret) { const secret = String(b.secret).trim(); if (!/^[\w-]{10,200}$/.test(secret)) return json({ error: 'secret' }, 400); todo.push(write(db, 'secret', secret)); }
  for (const c of Array.isArray(b.codes) ? b.codes.slice(0, 200) : []) if (CODE_SHAPE.test(c)) todo.push(db.prepare('INSERT OR IGNORE INTO stock (code) VALUES (?)').bind(c));
  if (todo.length) await db.batch(todo);
  const n = await db.prepare('SELECT COUNT(*) AS n, COUNT(lic) AS sold FROM stock').first();
  return json({ link: await read(db, 'link'), secret: !!(await read(db, 'secret')), ready: n.n - n.sold, sold: n.sold });
}
