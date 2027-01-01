import { useState } from 'react';
import { useApp } from '../app-context';
import { GRADES, SUBJECTS } from '../data/papers';
import { browserName, insideApp, isIOS, outsideUrl } from '../lib/env';
import { papersOf, tick } from '../lib/model';
import { store } from '../lib/store';
import { Field, Pick, evidencesWord, go, toast } from '../ui';

export function LeaveApp({ app }: { app: string }) {
  const b = browserName();
  return (
    <section className="sheet" aria-label="افتح معيار في متصفح الهاتف">
      <p><b>أنت الآن داخل {app}.</b> هنا لا يعمل تنزيل ملف Word، وقد يضيع شغلك. افتح معيار في {b} ثم ابدأ.</p>
      <a className="btn main gap" href={outsideUrl()}>افتح في {b}</a>
      <p className="soft gap">لم يفتح؟ اضغط {isIOS() ? 'على النقاط الثلاث أو علامة المشاركة' : 'على النقاط الثلاث في أعلى الشاشة'}، ثم اختر «فتح في المتصفح».</p>
      <button type="button" className="linkish" onClick={() => { void navigator.clipboard?.writeText(`https://${location.host}/`).then(() => toast('نُسخ الرابط. الصقه في المتصفح.')); }}>انسخ الرابط</button>
    </section>
  );
}

export function Start() {
  const { box } = useApp();
  const [subject, setSubject] = useState(box.who.subject), [grade, setGrade] = useState(box.who.grade), [need, setNeed] = useState('');
  const old = papersOf(box).filter((p) => p.kind === 'old').length, app = insideApp();
  const begin = () => {
    if (!subject || !grade) { setNeed(!subject ? 'اختر ماذا تدرّس.' : 'اختر الصف.'); return; }
    store.commit((b) => ({ ...b, started: true, who: { ...b.who, subject, grade, at: tick(b.who.at) } }));
    go('', true);
  };
  return (
    <main className="page">
      <p style={{ fontWeight: 700, color: 'var(--pen)', marginBottom: 18 }}>معيار</p>
      <h1 className="hero">ملف معايير المعلمين، نكتبه معك ورقة ورقة</h1>
      <p className="gap">الـ38 مؤشرًا جمعناها لك في 15 ورقة، وكثير منها عندك أصلًا.</p>
      {app ? <div className="gap-2"><LeaveApp app={app} /></div> : null}
      {old > 0 ? <p className="yes gap-2">معيار صار أسهل. انتقل معك {evidencesWord(old)} من النسخة السابقة كما {old === 1 ? 'هو' : 'هي'}.</p> : null}
      <ol className="three gap-2">
        <li><b className="num">1</b><span>صوّر الورقة التي عندك، أو نزّل نموذجًا جاهزًا.</span></li>
        <li><b className="num">2</b><span>اضغط على ما فعلته في صفك.</span></li>
        <li><b className="num">3</b><span>نكتب لك النص، ونرتبه في ملف Word.</span></li>
      </ol>
      <section className="sheet gap-2">
        <Field label="ماذا تدرّس؟"><Pick id="subject" value={subject} onChange={(v) => { setSubject(v); setNeed(''); }} options={SUBJECTS} empty="اختر" /></Field>
        <Field label="أي صف؟" hint="(إن كانت صفوفك كثيرة فاختر واحدًا)"><Pick id="grade" value={grade} onChange={(v) => { setGrade(v); setNeed(''); }} options={GRADES} empty="اختر" /></Field>
        {need ? <p className="warn gap" role="alert">{need}</p> : null}
        <button type="button" className={`btn ${app ? 'line' : 'main'} gap-2`} onClick={begin}>{app ? 'أكمل هنا رغم ذلك' : 'ابدأ بأول ورقة'}</button>
      </section>
      {app ? null : <p className="gap-2" style={{ textAlign: 'center' }}><a href="#/me">عندك أوراق محفوظة؟ ادخل بحسابك</a></p>}
      <p className="foot-note">أول 3 أوراق مجانية، ودون تسجيل.<br />معيار أداة مستقلة، وليس موقعًا رسميًا لأي جامعة.</p>
    </main>
  );
}
