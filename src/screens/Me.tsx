import { useRef, useState } from 'react';
import { useApp } from '../app-context';
import { GRADES, SUBJECTS } from '../data/papers';
import { loadBackup, saveBackup } from '../lib/backup';
import { paperName } from '../lib/compose';
import { insideApp, whatsapp } from '../lib/env';
import { revive } from '../lib/merge';
import { countedPapers, newId, papersOf } from '../lib/model';
import { store } from '../lib/store';
import { sync } from '../lib/sync';
import { Field, Head, Pick, go, papersWord, toast, useStore, useSync } from '../ui';
import { setWho } from './File';
import { LeaveApp } from './Start';

export function Me() {
  const { box, user, active, admin, pay, busy, signIn, signOut } = useApp(), { saved } = useStore(), { phase, full } = useSync();
  const file = useRef<HTMLInputElement>(null), [out, setOut] = useState(false), app = insideApp(), n = papersOf(box).length;
  const restore = async (f?: File) => { if (!f) return; const k = await loadBackup(f); toast(k < 0 ? 'هذا الملف ليس نسخة من معيار.' : k === 0 ? 'كل ما في النسخة موجود عندك.' : `رجعت ${papersWord(k)}.`); if (file.current) file.current.value = ''; };
  return (
    <main className="page">
      <Head title="حسابي" main onBack={() => go('')} />
      {!saved ? <p className="warn" role="alert" style={{ marginBottom: 14 }}>هذا المتصفح لا يسمح بالحفظ. ربما الذاكرة ممتلئة أو أنك في وضع التصفح الخفي. نزّل نسخة من شغلك الآن من الأسفل.</p> : null}

      <section className="sheet">
        {user ? (
          <>
            <h2 style={{ fontSize: '1.15rem' }}>{phase === 'ok' ? 'أوراقك محفوظة على حسابك' : phase === 'busy' ? 'تُحفظ أوراقك الآن' : phase === 'offline' ? 'تُحفظ عندما يعود الإنترنت' : phase === 'full' ? 'بعض أوراقك على هذا الهاتف فقط' : 'الحفظ على حسابك متوقف'}</h2>
            <p className="soft"><span className="ltr">{user.email}</span></p>
            {phase === 'offline' ? <p className="gap">أوراقك سليمة على هذا الهاتف، وسنرفعها وحدها.</p> : null}
            {phase === 'full' ? <p className="gap">الحساب المجاني يتسع لثلاث أوراق. بقي على الهاتف {papersWord(full)}. فعّل النسخة الكاملة لتُحفظ كلها، أو نزّل نسخة من الأسفل.</p> : null}
            {phase === 'refused' ? <p className="warn gap">أوراقك سليمة على هذا الهاتف، لكنها لا تصل إلى حسابك. نزّل نسخة من الأسفل، وأخبرنا على واتساب.</p> : null}
            {phase === 'offline' || phase === 'refused' ? <button type="button" className="btn line gap" onClick={() => sync.now()}>حاول الآن</button> : null}
            <p className="note gap">الصور تبقى على الهاتف الذي صوّرتها منه، وتدخل في ملف Word وفي النسخة التي تنزّلها.</p>
            {out ? <div className="yes gap"><p>تختفي أوراقك من هذه الشاشة، وترجع عندما تدخل بالحساب نفسه.{phase !== 'ok' ? ' ما لم يُرفع بعد يبقى محفوظًا على هذا الهاتف.' : ''}</p><div className="pair gap"><button type="button" className="btn main" onClick={() => void signOut()}>اخرج</button><button type="button" className="btn line" onClick={() => setOut(false)}>ابقَ</button></div></div>
              : <button type="button" className="btn plain" onClick={() => setOut(true)}>اخرج من الحساب</button>}
          </>
        ) : app ? <LeaveApp app={app} /> : (
          <>
            <h2 style={{ fontSize: '1.15rem' }}>احفظ أوراقك على حسابك</h2>
            <p className="gap">أوراقك الآن على هذا الهاتف فقط. إذا ضاع الهاتف أو مُسحت بيانات المتصفح ضاعت معه.</p>
            <button type="button" className="btn main gap" disabled={busy} onClick={() => void signIn()}>{busy ? 'لحظة' : 'ادخل بحساب Google'}</button>
          </>
        )}
      </section>

      <section className="sheet">
        <h2 style={{ fontSize: '1.15rem' }}>{active ? 'النسخة الكاملة مفعّلة' : 'النسخة الكاملة'}</h2>
        {active ? <p className="soft">على هذا الحساب، في أي هاتف أو حاسوب.</p> : admin ? <p className="soft">أنت صاحب المنصة، فكل الأوراق مفتوحة لك.</p> : <><p className="gap">استخدمت {countedPapers(box).length} من 3 أوراق مجانية.</p><a className="btn line gap" href="#/activate">فعّل النسخة الكاملة</a></>}
      </section>

      <section className="sheet">
        <Field label="ماذا تدرّس؟"><Pick value={box.who.subject} onChange={(subject) => setWho({ subject })} options={SUBJECTS} empty="اختر" /></Field>
        <Field label="أي صف؟"><Pick value={box.who.grade} onChange={(grade) => setWho({ grade })} options={GRADES} empty="اختر" /></Field>
      </section>

      <section className="sheet">
        <h2 style={{ fontSize: '1.15rem' }}>نسخة على جهازك</h2>
        <p className="gap">ملف واحد فيه أوراقك وصورك. احفظه في مكان آمن، أو انقله إلى جهاز آخر.</p>
        <div className="pair gap"><button type="button" className="btn line" disabled={!n} onClick={() => void saveBackup(box).then(() => toast('نزلت النسخة في مجلد التنزيلات.'))}>نزّل نسخة</button><button type="button" className="btn line" onClick={() => file.current?.click()}>أرجع نسخة</button></div>
        <input ref={file} type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => void restore(e.target.files?.[0])} data-testid="restore" />
      </section>

      {box.older.length ? (
        <section className="sheet"><details>
          <summary>أوراق محذوفة أو نسخ أقدم ({box.older.length})</summary>
          <ul className="todo">{box.older.map((p) => <li key={`${p.id}@${p.at}`}><b style={{ fontWeight: 600 }}>{paperName(p)}</b><p className="soft num">{p.at > 1e12 ? new Date(p.at).toLocaleDateString('ar-JO-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</p><button type="button" className="linkish" onClick={() => { store.commit((b) => revive(b, p, newId(p.kind === 'old' ? 'e' : 'p'))); toast('رجعت إلى أوراقك.'); }}>أرجعها</button></li>)}</ul>
        </details></section>
      ) : null}

      <a className="btn plain gap" href={whatsapp(pay.whatsappNumber, 'السلام عليكم، عندي سؤال عن معيار.')} target="_blank" rel="noreferrer">اسألنا على واتساب</a>
      {admin ? <a className="btn plain" href="#/admin">أكواد التفعيل والسعر</a> : null}
      <p className="foot-note">معيار أداة مستقلة، وليس موقعًا رسميًا لأي جامعة.<br />أوراقك لا تظهر لأي مستخدم آخر، ولا نطلب رقم هاتفك ولا كلمة مرورك.<br />الإصدار 3.1</p>
    </main>
  );
}
