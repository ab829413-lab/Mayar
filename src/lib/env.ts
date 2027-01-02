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

/** عنوان منسوخ من شريط المتصفح داخل OneDrive، لا من زر «نسخ الرابط»: home صفحة الملفات، bar ملف أو مجلد قد لا يفتح إلا عند صاحبه. */
function onedrivePage(u: URL): 'home' | 'bar' | '' {
  const h = u.hostname.replace(/^www\./, ''), has = ['id', 'resid', 'redeem', 'authkey', 'share'].some((k) => u.searchParams.has(k));
  if (h === 'onedrive.live.com') return has || /\/(?:redir|embed|download|:\w:)/.test(u.pathname) ? '' : 'home';
  if (/^(?:office\.com|microsoft365\.com|m365\.cloud\.microsoft|onedrive\.cloud\.microsoft|portal\.office\.com)$/.test(h)) return u.pathname.includes('/:') ? '' : 'home';
  if (!/\.sharepoint\.com$/.test(h)) return '';
  if (/\/_layouts\/15\/onedrive\.aspx$/i.test(u.pathname)) return has ? 'bar' : 'home';
  return /^\/:\w:\/r\//.test(u.pathname) ? 'bar' : u.pathname === '/' ? 'home' : '';
}
export const isOneDrive = (raw: string): boolean => { try { return /(?:^|\.)(?:1drv\.ms|onedrive\.live\.com|sharepoint\.com)$/.test(new URL(raw.trim()).hostname); } catch { return false; } };
/** رابط قد لا يفتح عند المدرّس، لأنه لم يُنسخ من زر المشاركة. */
export const fromAddressBar = (raw: string): boolean => { try { return onedrivePage(new URL(raw.trim())) === 'bar'; } catch { return false; } };

/** ملاحظة قصيرة عن رابط الشاهد، أو فراغ إذا كان سليمًا. */
export function linkProblem(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^[a-z]:[\\/]|^file:|^\/(storage|users|home)\//i.test(s)) return 'هذا ملف على جهازك ولن يفتح عند المشرف. ارفعه إلى OneDrive أو Drive، ثم انسخ رابط المشاركة.';
  let u: URL;
  try { u = new URL(s); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || /\s/.test(s)) throw new Error(); } catch { return 'هذا ليس رابطًا كاملًا. انسخه كما هو، ويبدأ بـ https.'; }
  const at = `${u.hostname.replace(/^www\./, '')}${u.pathname}`;
  if (/^drive\.google\.com\/?(?:drive\/?)?(?:u\/\d+\/?)?(?:my-drive|home|recent|starred|shared-with-me|search|trash)?\/?$/.test(at) && !u.searchParams.has('id')) return 'هذا رابط صفحة Drive نفسها، لا رابط الملف. اضغط النقاط الثلاث بجانب الملف، ثم «نسخ الرابط».';
  if (onedrivePage(u) === 'home') return 'هذا رابط صفحة OneDrive نفسها، لا رابط الملف. اضغط النقاط الثلاث بجانب الملف، ثم «نسخ الرابط».';
  if (/^photos\.google\.com\/(?!share\/)/.test(at)) return 'هذا الرابط لا يفتح إلا عندك. من صور Google اضغط «مشاركة»، ثم «إنشاء رابط».';
  if (/^(?:mail\.google\.com|outlook\.(?:live|office|office365)\.com|web\.whatsapp\.com)\//.test(at)) return 'هذا رابط من رسائلك ولا يفتح عند غيرك. احفظ الملف في OneDrive أو Drive، ثم انسخ رابطه.';
  return '';
}
export const needsSharing = (raw: string): boolean => /onedrive|1drv|sharepoint|drive\.google|docs\.google/i.test(raw);
