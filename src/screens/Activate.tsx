import { useState } from 'react';
import { useApp } from '../app-context';
import { insideApp, whatsapp } from '../lib/env';
import { isValidActivationCodeFormat } from '../lib/licensing';
import { Head, go, toast } from '../ui';
import { LeaveApp } from './Start';

const WRONG: Record<string, string> = {
  invalid_format: 'الكود غير مكتمل. شكله هكذا: MYR-XXXX-XXXX',
  not_found: 'لم نجد هذا الكود. راجع أحرفه، أو أرسله لنا على واتساب.',
  already_used: 'هذا الكود استُخدم من قبل. كل كود يعمل لحساب واحد.',
  already_licensed: 'حسابك مفعّل من قبل.',
  unverified: 'لم يقبل الخادم هذا الحساب. جرّب حساب Google آخر، أو أخبرنا على واتساب.',
  network: 'تعذر الاتصال. تأكد من الإنترنت وحاول مرة ثانية.',
};

export function Activate() {
  const { box, user, active, admin, pay, busy, signIn, canStart } = useApp(), inside = box.who.track === 'in_service', [code, setCode] = useState(''), [bad, setBad] = useState(''), [wait, setWait] = useState(false), app = insideApp();
  const redeem = async () => {
    if (!user) return;
    if (!isValidActivationCodeFormat(code)) { setBad(WRONG.invalid_format); return; }
    setWait(true); setBad('');
    const r = await (await import('../lib/firebase')).redeemActivationCode(user.uid, code);
    setWait(false);
    if (r.ok === true) { toast('فُعّلت النسخة الكاملة. كل شيء مفتوح لك.'); go('', true); } else setBad(WRONG[r.reason]);
  };
  if (active || admin) return <main className="page"><Head title="النسخة الكاملة" onBack={() => go('')} /><section className="sheet"><p>{active ? 'النسخة الكاملة مفعّلة على حسابك.' : 'أنت صاحب المنصة، فكل شيء مفتوح لك.'}</p><a className="btn main gap" href="#/">{inside ? 'ارجع إلى الأدلة' : 'ارجع إلى الأوراق'}</a></section></main>;
  return (
    <main className="page">
      <Head title="النسخة الكاملة" onBack={() => go('')} />
      <h1 className="ask">{inside ? (canStart ? 'أدلة بلا عدد محدود' : 'أضفت أدلتك المجانية الثلاثة') : canStart ? 'افتح الأوراق الـ15 كلها' : 'أنهيت أوراقك المجانية الثلاث'}</h1>
      <section className="sheet gap">
        {inside ? <ul className="todo"><li>أدلة بلا عدد محدود، للخبرتين الأولى والثانية</li><li>نموذجك معبّأ بالأسماء والروابط ومستواك</li><li>نص للجلسة الإرشادية بعد كل خبرة</li><li>حفظ على حسابك في الهاتف والحاسوب</li></ul> : <ul className="todo"><li>الأوراق الـ15 ونماذجها الجاهزة</li><li>نص مكتوب لكل مؤشر من الـ38</li><li>ملف Word كامل مع الصور والبيان الختامي</li><li>حفظ على حسابك في الهاتف والحاسوب</li></ul>}
        <p className="price gap">{pay.priceText}</p>
        {pay.cliqAlias ? <p className="soft">CliQ: <b className="ltr">{pay.cliqAlias}</b></p> : null}
        <p className="soft gap">{pay.note}</p>
      </section>
      {app ? <div className="gap"><LeaveApp app={app} /></div> : (
        <ol className="three gap-2">
          <li><b className="num">1</b><div style={{ flex: 1 }}><p>اطلب الكود.</p><a className="btn line gap" href={whatsapp(pay.whatsappNumber, 'السلام عليكم، أريد كود تفعيل النسخة الكاملة من معيار.')} target="_blank" rel="noreferrer">اطلبه على واتساب</a></div></li>
          <li><b className="num">2</b><div style={{ flex: 1 }}>{user ? <p>دخلت بحساب <span className="ltr">{user.email}</span></p> : <><p>ادخل بحسابك حتى يرتبط به التفعيل.</p><button type="button" className="btn line gap" disabled={busy} onClick={() => void signIn()}>{busy ? 'لحظة' : 'ادخل بحساب Google'}</button></>}</div></li>
          <li><b className="num">3</b><div style={{ flex: 1 }}>
            <label htmlFor="code">اكتب الكود هنا.</label>
            <input id="code" className="in codebox gap" value={code} placeholder="MYR-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} disabled={!user} onChange={(e) => { setBad(''); setCode(e.target.value.toUpperCase()); }} />
            {bad ? <p className="warn gap" role="alert">{bad}</p> : null}
            <button type="button" className="btn main gap" disabled={!user || wait || !code.trim()} onClick={() => void redeem()}>{wait ? 'لحظة' : 'فعّل'}</button>
          </div></li>
        </ol>
      )}
    </main>
  );
}
