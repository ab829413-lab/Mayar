import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { askPayhip, cleanLink, codeFor, isOwner, manage, shopInfo, unlock } from '../server/shop.js';

/** قاعدة مثل D1، فوق SQLite نفسها. */
function d1() {
  const s = new DatabaseSync(':memory:');
  s.exec('CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL); CREATE TABLE stock (code TEXT PRIMARY KEY, lic TEXT UNIQUE, at INTEGER);');
  const stmt = (q: string, a: unknown[] = []) => ({ bind: (...x: unknown[]) => stmt(q, x), first: async () => s.prepare(q).get(...(a as string[])) ?? null, run: async () => s.prepare(q).run(...(a as string[])) });
  return { prepare: (q: string) => stmt(q), batch: async (l: { run: () => Promise<unknown> }[]) => { for (const x of l) await x.run(); } };
}
const KEY = 'WTKP4-66NL5-HMKQW-GFSCZ', KEY2 = 'AAAA1-66NL5-HMKQW-GFSCZ', LINK = 'https://payhip.com/b/mVT0', SECRET = 'prod_sk_secret_1234567890';
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const payhip = (ok: string[], extra = {}) => async (url: string, init: { headers: Record<string, string> }) => {
  const k = new URL(url).searchParams.get('license_key')!;
  if (init.headers['product-secret-key'] !== SECRET) return reply({ error: 'x' }, 401);
  return ok.includes(k) ? reply({ data: { enabled: true, product_link: 'mVT0', license_key: k, buyer_email: 'a@b.c', uses: 0, ...extra } }) : reply({ data: null });
};
const post = (b: unknown, token = '') => new Request('https://x/api', { method: 'POST', body: JSON.stringify(b), headers: { authorization: `Bearer ${token}` } });
async function ready(codes: string[]) { const db = d1(); await db.prepare('INSERT INTO settings VALUES (?, ?)').bind('secret', SECRET).run(); await db.prepare('INSERT INTO settings VALUES (?, ?)').bind('link', LINK).run(); for (const c of codes) await db.prepare('INSERT INTO stock (code) VALUES (?)').bind(c).run(); return { SHOP: db }; }
const ask = async (env: object, key: string, get: unknown) => { const r = await unlock(post({ key }), env, get as typeof fetch); return [r.status, await r.json()]; };

test('مفتاح صحيح يأخذ كودًا واحدًا دائمًا، ومفتاح آخر يأخذ غيره', async () => {
  const env = await ready(['MYR-AAAA-2222', 'MYR-BBBB-3333']), get = payhip([KEY, KEY2]);
  assert.deepEqual(await ask(env, KEY, get), [200, { code: 'MYR-AAAA-2222' }]);
  assert.deepEqual(await ask(env, ' wtkp4 66nl5–hmkqw-gfscz ', get), [200, { code: 'MYR-AAAA-2222' }]);
  assert.deepEqual(await ask(env, KEY2, get), [200, { code: 'MYR-BBBB-3333' }]);
  assert.deepEqual(await ask(env, 'CCCC1-66NL5-HMKQW-GFSCZ', payhip(['CCCC1-66NL5-HMKQW-GFSCZ'])), [503, { error: 'empty' }]);
});
test('طلبان معًا بالمفتاح نفسه لا يستهلكان كودين', async () => {
  const env = await ready(['MYR-AAAA-2222', 'MYR-BBBB-3333']), out = await Promise.all([1, 2, 3, 4].map(() => codeFor(env.SHOP, KEY)));
  assert.equal(new Set(out).size, 1); assert.equal(await codeFor(env.SHOP, KEY2) === out[0], false);
});
test('مفتاح مجهول أو ملغى أو لمنتج آخر لا يفتح شيئًا، والعطل يُقال عطلًا', async () => {
  const env = await ready(['MYR-AAAA-2222']);
  assert.deepEqual(await ask(env, KEY2, payhip([KEY])), [404, { error: 'unknown' }]);
  assert.deepEqual(await ask(env, KEY, payhip([KEY], { enabled: false })), [404, { error: 'unknown' }]);
  assert.deepEqual(await ask(env, KEY, payhip([KEY], { product_link: 'other' })), [404, { error: 'unknown' }]);
  assert.deepEqual(await ask(env, KEY, async () => { throw new Error('net'); }), [502, { error: 'down' }]);
  assert.deepEqual(await ask(env, KEY, async () => new Response('<html>', { status: 503 })), [502, { error: 'down' }]);
  for (const k of ['', 'abc', 'MYR-AAAA-2222?x=1', "' OR 1=1 --"]) assert.equal((await ask(env, k, payhip([KEY])))[0], 400, k);
  assert.deepEqual(await ask({ SHOP: d1() }, KEY, payhip([KEY])), [503, { error: 'closed' }]);
  assert.equal(await askPayhip(KEY, 'wrong', LINK, payhip([KEY]) as unknown as typeof fetch), 'secret');
  assert.deepEqual(await ask(env, KEY, payhip([KEY])), [200, { code: 'MYR-AAAA-2222' }]);
});

const P = 'proj', OWNER = 'me@x.co', b64 = (x: Uint8Array | string) => Buffer.from(x as string).toString('base64url');
async function signer() {
  const k = (await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair, jwk = { ...(await crypto.subtle.exportKey('jwk', k.publicKey)), kid: 'k1' };
  const sign = async (over = {}, head = {}) => { const now = Math.floor(Date.now() / 1000), t = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head }))}.${b64(JSON.stringify({ iss: `https://securetoken.google.com/${P}`, aud: P, sub: 'u', iat: now - 5, exp: now + 3000, email: OWNER, email_verified: true, ...over }))}`; return `${t}.${b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k.privateKey, new TextEncoder().encode(t))))}`; };
  return { sign, get: (async () => reply({ keys: [jwk] })) as unknown as typeof fetch };
}
test('لا يفتح شاشة البيع إلا هوية صاحب المنصة موقعة من Google', async () => {
  const { sign, get } = await signer(), other = await signer(), can = (t: string) => isOwner(t, OWNER, P, get), good = await sign();
  assert.equal(await can(good), true);
  for (const o of [{ email: 'you@x.co' }, { email_verified: false }, { aud: 'z' }, { iss: 'https://evil' }, { exp: 1 }, { sub: '' }]) assert.equal(await can(await sign(o)), false, JSON.stringify(o));
  const [h, , s] = good.split('.'), forged = b64(JSON.stringify({ ...JSON.parse(Buffer.from(good.split('.')[1], 'base64url').toString()), sub: 'z' }));
  for (const t of ['', 'a.b.c', `${h}.${forged}.${s}`, await sign({}, { alg: 'none' }), await sign({}, { kid: 'zz' }), await other.sign()]) assert.equal(await can(t), false);
});
test('الربط: الرابط والمفتاح السري يُحفظان، والمفتاح لا يعود أبدًا، والأكواد لا تتكرر', async () => {
  const { sign, get } = await signer(), t = await sign(), env = { SHOP: d1() }, go = async (b: unknown, token = t) => { const r = await manage(post(b, token), env, OWNER, P, get); return [r.status, await r.json()]; };
  assert.deepEqual(await go({}, 'x'), [403, { error: 'denied' }]);
  assert.deepEqual(await go({ link: 'https://evil.com/b/abc' }), [400, { error: 'link' }]);
  assert.deepEqual(await go({ link: `${LINK}?fp=1` }), [200, { link: LINK, secret: false, ready: 0, sold: 0 }]);
  assert.deepEqual(await (await shopInfo(env)).json(), { link: '' });
  assert.deepEqual(await go({ secret: 'short' }), [400, { error: 'secret' }]);
  const r = await go({ link: LINK, secret: SECRET, codes: ['MYR-AAAA-2222', 'MYR-AAAA-2222', 'bad', 'MYR-BBBB-3333'] });
  assert.deepEqual(r, [200, { link: LINK, secret: true, ready: 2, sold: 0 }]); assert.ok(!JSON.stringify(r).includes(SECRET));
  await codeFor(env.SHOP, KEY); assert.deepEqual((await go({ codes: ['MYR-AAAA-2222'] }))[1], { link: LINK, secret: true, ready: 1, sold: 1 });
  assert.deepEqual(await (await shopInfo(env)).json(), { link: LINK });
  assert.deepEqual(await (await shopInfo({})).json(), { link: '' });
  assert.equal(cleanLink('http://payhip.com/b/x'), ''); assert.equal(cleanLink(' https://payhip.com/b/dCNG3/ '), 'https://payhip.com/b/dCNG3');
});
