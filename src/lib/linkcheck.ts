// هل يفتح رابط Drive عند غير صاحبه؟ نطلب صورة الملف المصغرة دون هوية الزائر: إن ظهرت فالملف متاح لكل من لديه الرابط.

/** رقم الملف داخل رابط Drive أو Docs، أو فراغ لغيرها وللمجلدات. */
export function driveId(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return ''; }
  if (!/^(?:drive|docs)\.google\.com$/.test(u.hostname) || /\/folders\//.test(u.pathname)) return '';
  return /\/d\/(?:e\/)?([\w-]{15,})/.exec(u.pathname)?.[1] ?? /^[\w-]{15,}$/.exec(u.searchParams.get('id') ?? '')?.[0] ?? '';
}

const seen = new Map<string, Promise<boolean>>();
/** true: رأيناه يفتح بلا حساب. false: لم نستطع التأكد، وليس دليلًا على أنه مغلق. */
export function opensForAll(raw: string): Promise<boolean> {
  const id = driveId(raw);
  if (!id) return Promise.resolve(false);
  const had = seen.get(id);
  if (had) return had;
  const ask = new Promise<boolean>((ok) => {
    const img = new Image(), end = (v: boolean) => { clearTimeout(timer); img.onload = img.onerror = null; if (!v) seen.delete(id); ok(v); }, timer = window.setTimeout(() => end(false), 7000);
    img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer';
    img.onload = () => end(img.naturalWidth > 1); img.onerror = () => end(false);
    img.src = `https://lh3.googleusercontent.com/d/${id}=w64`;
  });
  seen.set(id, ask);
  return ask;
}
