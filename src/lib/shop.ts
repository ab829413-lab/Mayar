// البيع عبر Payhip: رابط الشراء، وتبديل مفتاح الشراء بكود التفعيل.
export const PRICE = '5 دولارات';
export const PRICE_NOTE = 'تدفع مرة واحدة بالبطاقة، عبر Payhip.';
/** نموذج مراسلة المتجر. */
export const SUPPORT = 'https://payhip.com/sellsafe/contact';

let known: Promise<string> | null = null;
/** رابط المنتج، أو فراغ إذا لم يُفتح البيع أو لم نصل إلى الخادم. */
export const buyLink = (): Promise<string> => (known ??= fetch('/api/shop').then((r) => r.json()).then((d: { link?: string }) => (/^https:\/\/payhip\.com\/b\/\w+$/.test(d.link ?? '') ? d.link! : '')).catch(() => '').then((l) => { if (!l) known = null; return l; }));

export type KeyTrouble = 'format' | 'unknown' | 'empty' | 'closed' | 'down';
export async function codeForKey(key: string): Promise<{ code: string } | { error: KeyTrouble }> {
  try {
    const r = await fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }) }), d = (await r.json()) as { code?: string; error?: KeyTrouble };
    return d.code ? { code: d.code } : { error: d.error ?? 'down' };
  } catch { return { error: 'down' }; }
}

export interface ShopState { link: string; secret: boolean; ready: number; sold: number }
export async function manageShop(token: string, change: { link?: string; secret?: string; codes?: string[] } = {}): Promise<ShopState> {
  const r = await fetch('/api/shop', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(change) }), d = (await r.json()) as ShopState & { error?: string };
  if (d.error) throw new Error(d.error);
  known = null;
  return d;
}
