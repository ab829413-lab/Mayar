/** اسم التطبيق إذا فُتح الموقع داخل متصفح فيسبوك أو غيره. فيه لا يعمل دخول Google ولا تنزيل الملفات. */
export function insideApp(ua = navigator.userAgent): string {
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return /Messenger|Orca/i.test(ua) ? 'ماسنجر' : 'فيسبوك';
  if (/Instagram/i.test(ua)) return 'إنستغرام';
  if (/BytedanceWebview|musical_ly|TikTok|trill/i.test(ua)) return 'تيك توك';
  if (/Snapchat/i.test(ua)) return 'سناب شات';
  return '';
}
export const isIOS = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const browserName = (): string => (isIOS() ? 'Safari' : 'Chrome');
/** رابط يفتح الصفحة نفسها في متصفح الهاتف. */
export function outsideUrl(): string {
  const bare = `${location.host}${location.pathname}`;
  return isIOS() ? `x-safari-https://${bare}` : `intent://${bare}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${bare}`)};end`;
}

export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const HOME_HOST = 'mayar-25v.pages.dev';
/** رابط التجربة المنفصل عن الموقع الأصلي. */
export const isTrial = (): boolean => location.hostname.endsWith(`.${HOME_HOST}`);

export const whatsapp = (number: string, text: string): string => `https://wa.me/${number.replace(/\D/g, '') || '962780821419'}?text=${encodeURIComponent(text)}`;

/** ملاحظة قصيرة عن رابط الشاهد، أو فراغ إذا كان سليمًا. */
export function linkProblem(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^[a-z]:[\\/]|^file:|^\/(storage|users|home)\//i.test(s)) return 'هذا ملف على جهازك ولن يفتح عند المشرف. ارفعه إلى OneDrive أو Drive، ثم انسخ رابط المشاركة.';
  try { const u = new URL(s); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error(); } catch { return 'هذا ليس رابطًا كاملًا. انسخه كما هو، ويبدأ بـ https.'; }
  return '';
}
export const needsSharing = (raw: string): boolean => /onedrive|1drv|sharepoint|drive\.google|docs\.google/i.test(raw);
