import { useEffect, useState } from 'react';
import { useApp } from '../app-context';
import { insideApp } from '../lib/env';
import { isValidActivationCodeFormat } from '../lib/licensing';
import { KeyTrouble, PRICE, PRICE_NOTE, SUPPORT, buyLink, codeForKey } from '../lib/shop';
import { Head, go, toast } from '../ui';
import { LeaveApp } from './Start';

const WRONG: Record<string, string> = {
  invalid_format: 'المفتاح غير مكتمل. انسخه كما هو من رسالة الشراء.',
  not_found: 'لم نجد هذا الكود. راجع أحرفه.',
  already_used: 'هذا المفتاح فعّل حسابًا آخر من قبل. كل مفتاح يعمل لحساب واحد. ادخل بالحساب الذي فعّلته به.',
  already_licensed: 'حسابك مفعّل من قبل.',
  unverified: 'لم يقبل الخادم هذا الحساب. جرّب حساب Google آخر.',
  network: 'تعذر الاتصال. تأكد من الإنترنت وحاول مرة ثانية.',
};
const KEY_WRONG: Record<KeyTrouble, string> = {
  format: WRONG.invalid_format,
  unknown: 'لم يعرف Payhip هذا المفتاح. انسخه كما هو من رسالة الشراء.',
  empty: 'مفتاحك صحيح، والتفعيل متوقف الآن. احتفظ بالمفتاح، وراسلنا لنفعّل حسابك.',
  closed: 'التفعيل متوقف الآن. احتفظ بالمفتاح، وراسلنا لنفعّل حسابك.',
  down: 'لم نستطع التأكد من المفتاح الآن. مفتاحك محفوظ عندك، فحاول بعد قليل.',
};

export function Activate() {
  const { box, user, active, admin, busy, signIn, canStart } = useApp(), inside = box.who.track === 'in_service', [code, setCode] = useState(''), [bad, setBad] = useState(''), [wait, setWait] = useState(false), [link, setLink] = useState<string | null>(null), app = insideApp();
  useEffect(() => { let live = true; void buyLink().then((l) => { if (live) setLink(l); }); return () => { live = false; }; }, []);
  const redeem = async () => {
    if (!user) return;
    setWait(true); setBad('');
    try {
      let mine = code;
      if (!isValidActivationCodeFormat(code)) { const got = await codeForKey(code); if ('error' in got) { setBad(KEY_WRONG[got.error]); return; } mine = got.code; }
      const r = await (await import('../lib/firebase')).redeemActivationCode(user.uid, mine);
      if (r.ok === true) { toast('فُعّلت النسخة الكاملة. كل شيء مفتوح لك.'); go('', true); } else setBad(WRONG[r.reason]);
    } finally { setWait(false); }
  };
  if (active || admin) return <main className="page"><Head title="النسخة الكاملة" onBack={() => go('')} /><section className="sheet"><p>{active ? 'النسخة الكاملة مفعّلة على حسابك.' : 'أنت صاحب المنصة، فكل شيء مفتوح لك.'}</p><a className="btn main gap" href="#/">{inside ? 'ارجع إلى الأدلة' : 'ارجع إلى الأوراق'}</a></section></main>;
  return (
    <main className="page">
      <Head title="النسخة الكاملة" onBack={() => go('')} />
      <h1 className="ask">{inside ? (canStart ? 'أدلة بلا عدد محدود' : 'أضفت أدلتك المجانية الثلاثة') : canStart ? 'افتح الأوراق الـ15 كلها' : 'أنهيت أوراقك المجانية الثلاث'}</h1>
      <section className="sheet gap">
        {inside ? <ul className="todo"><li>أدلة بلا عدد محدود، للخبرتين الأولى والثانية</li><li>نموذجك معبّأ بالأسماء والروابط ومستواك</li><li>مسودة للجلسة الإرشادية بعد كل خبرة</li><li>حفظ على حسابك في الهاتف والحاسوب</li></ul> : <ul className="todo"><li>الأوراق الـ15 ونماذجها الجاهزة</li><li>نص مكتوب لكل مؤشر من الـ38</li><li>ملف Word كامل مع الصور والبيان الختامي</li><li>حفظ على حسابك في الهاتف والحاسوب</li></ul>}
        <p className="price gap">{PRICE}</p>
        <p className="soft gap">{PRICE_NOTE}</p>
      </section>
      {app ? <div className="gap"><LeaveApp app={app} /></div> : (
        <ol className="three gap-2">
          <li><b className="num">1</b><div style={{ flex: 1 }}>{user ? <p>دخلت بحساب <span className="ltr">{user.email}</span></p> : <><p>ادخل بحسابك حتى يرتبط به التفعيل.</p><button type="button" className="btn line gap" disabled={busy} onClick={() => void signIn()}>{busy ? 'لحظة' : 'ادخل بحساب Google'}</button></>}</div></li>
          <li><b className="num">2</b><div style={{ flex: 1 }}><p>اشترِ، ويصلك مفتاح التفعيل مع رسالة الشراء.</p>{link === '' ? <p className="note gap">الشراء غير متاح في هذه اللحظة. حاول بعد قليل.</p> : <a className="btn main gap" href={link ?? undefined} aria-disabled={!link} target="_blank" rel="noreferrer">ادفع {PRICE}</a>}</div></li>
          <li><b className="num">3</b><div style={{ flex: 1 }}>
            <label htmlFor="code">ألصق المفتاح هنا.</label>
            <input id="code" className="in codebox gap" value={code} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={60} disabled={!user} onChange={(e) => { setBad(''); setCode(e.target.value.toUpperCase()); }} />
            {bad ? <p className="warn gap" role="alert">{bad}</p> : null}
            <button type="button" className={`btn ${code.trim() ? 'main' : 'line'} gap`} disabled={!user || wait || !code.trim()} onClick={() => void redeem()}>{wait ? 'لحظة' : 'فعّل'}</button>
          </div></li>
        </ol>
      )}
      <p className="foot-note"><a href={SUPPORT} target="_blank" rel="noreferrer">مشكلة في الشراء أو المفتاح؟ راسلنا</a></p>
    </main>
  );
}
