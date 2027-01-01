import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { UNIVERSITIES } from '../data/papers';
import { EXPS } from '../data/self';
import { STANDARDS } from '../data/standards';
import { paperName } from '../lib/compose';
import { buildDocx } from '../lib/docx';
import { insideApp, isIOS, saveFile } from '../lib/env';
import { Box, Who, papersOf, tick } from '../lib/model';
import { getPhoto } from '../lib/photos';
import { collect, portfolioBlocks, statement } from '../lib/portfolio';
import { isDone, rowsOf, tipFor } from '../lib/progress';
import { countOf } from '../lib/self';
import { store } from '../lib/store';
import { Field, Icon, Pick, go, indicatorsWord, papersWord, toast } from '../ui';
import { Tabs, openRow } from './Home';
import { LeaveApp } from './Start';

export const setWho = (part: Partial<Who>, soft = false): void => store.commit((b) => ({ ...b, who: { ...b.who, ...part, at: tick(b.who.at) } }), soft);
const TRACKS = { 'قبل الخدمة (الدبلوم العالي)': 'pre_service', 'أثناء الخدمة (الدبلوم المهني)': 'in_service' } as const;

/** الصور الموجودة فعلًا على هذا الجهاز، لأن أرقام الملاحق تُبنى عليها. */
export function usePhotosHere(box: Box): { have: Set<string> | undefined; ids: string } {
  const [have, setHave] = useState<Set<string>>(), ids = papersOf(box).flatMap((p) => p.photos).join();
  useEffect(() => { let live = true; void Promise.all(ids ? ids.split(',').map(async (id) => ((await getPhoto(id).catch(() => undefined)) ? id : '')) : []).then((l) => { if (live) setHave(new Set(l.filter(Boolean))); }); return () => { live = false; }; }, [ids]);
  return { have, ids };
}

export function FileScreen() {
  const { box, active, admin, pay, user, canStart } = useApp(), w = box.who;
  const [busy, setBusy] = useState(false), [need, setNeed] = useState(false), [done, setDone] = useState(false), name = useRef<HTMLInputElement>(null);
  const { have, ids } = usePhotosHere(box);
  const pf = useMemo(() => collect(box, have), [box, have]), rows = useMemo(() => rowsOf(box), [box]);
  const lacking = rows.filter((r) => !isDone(r) || r.missing.length || r.needsPhoto), lost = have ? ids.split(',').filter((i) => i && !have.has(i)).length : 0;
  const app = insideApp(), other = w.uni && !UNIVERSITIES.includes(w.uni);
  const [free, setFree] = useState(!!other);

  const download = async () => {
    if (!w.name.trim()) { setNeed(true); name.current?.focus(); name.current?.scrollIntoView({ block: 'center' }); return; }
    setBusy(true);
    try {
      const title = 'ملف الأدلة والشواهد', blocks = await portfolioBlocks(pf, getPhoto);
      saveFile(buildDocx(blocks, { title, author: w.name.trim(), header: `${title}، ${w.name.trim()}` }), `ملف المعايير - ${w.name.trim()}.docx`);
      setDone(true);
    } catch { toast('تعذر تجهيز الملف. أغلق الصفحات الأخرى وحاول مرة ثانية.'); } finally { setBusy(false); }
  };

  return (
    <main className="page nav">
      <h1 className="hero" style={{ fontSize: '1.6rem' }}>ملف Word</h1>
      {pf.covered === 0 ? (
        <section className="sheet gap">
          <p>ملفك فارغ الآن. أكمل ورقة واحدة وستجد نصها هنا جاهزًا.</p>
          <a className="btn main gap" href="#/">ابدأ بورقة</a>
        </section>
      ) : (
        <>
          <p className="gap">فيه الآن {indicatorsWord(pf.covered)} من 38، من {papersWord(pf.papers.length)}.</p>
          {app ? <div className="gap"><LeaveApp app={app} /></div> : null}
          <section className="sheet gap">
            <Field label="اسمك على الغلاف"><input ref={name} className="in" value={w.name} maxLength={120} autoComplete="name" onChange={(e) => { setNeed(false); setWho({ name: e.target.value }, true); }} /></Field>
            {need ? <p className="warn gap" role="alert">اكتب اسمك أولًا، لأنه يظهر على الغلاف.</p> : null}
            <details className="gap">
              <summary>بقية بيانات الغلاف <span className="chev"><Icon n="chev" size={20} /></span></summary>
              <Field label="الجامعة">{free ? <input className="in" value={w.uni} maxLength={120} onChange={(e) => setWho({ uni: e.target.value }, true)} placeholder="اكتب اسمها" />
                : <Pick value={w.uni} onChange={(v) => { if (v === 'غيرها') { setFree(true); setWho({ uni: '' }); } else setWho({ uni: v }); }} options={[...UNIVERSITIES, 'غيرها']} empty="اختر" />}</Field>
              <Field label="البرنامج"><Pick value={Object.entries(TRACKS).find(([, v]) => v === w.track)?.[0] ?? ''} onChange={(v) => setWho({ track: TRACKS[v as keyof typeof TRACKS] ?? '' })} options={Object.keys(TRACKS)} empty="اختر" /></Field>
              <Field label="رقمك الجامعي"><input className="in" value={w.number} maxLength={30} inputMode="numeric" onChange={(e) => setWho({ number: e.target.value }, true)} /></Field>
              <Field label="اسم المشرف"><input className="in" value={w.supervisor} maxLength={80} onChange={(e) => setWho({ supervisor: e.target.value }, true)} /></Field>
              <Field label="المدرسة التي تتدرب فيها"><input className="in" value={w.school} maxLength={100} onChange={(e) => setWho({ school: e.target.value }, true)} /></Field>
              <Field label="العام الدراسي"><input className="in" value={w.year} maxLength={40} placeholder="2026/2027" onChange={(e) => setWho({ year: e.target.value }, true)} /></Field>
            </details>
            {lost ? <p className="warn gap">{lost === 1 ? 'صورة واحدة لم تعد' : `${lost} صور لم تعد`} على هذا الهاتف ولن تدخل الملف. أضفها من جديد من ورقتها.</p> : null}
            <button type="button" className="btn main gap-2" disabled={busy} onClick={() => void download()}><Icon n="down" />{busy ? 'يُجهَّز الملف' : 'نزّل ملف Word'}</button>
            {done ? <p className="yes gap">{isIOS() ? 'نزل الملف في تطبيق «الملفات».' : 'نزل الملف في مجلد التنزيلات.'} اقرأه كاملًا وراجعه مع مشرفك قبل التسليم.{!user ? <> وحتى لا تضيع أوراقك <a href="#/me">احفظها على حسابك</a>.</> : null}</p> : null}
          </section>
          <section className="sheet">
            <h2 style={{ fontSize: '1.15rem' }}>أداة التقييم الذاتي</h2>
            <p className="gap">تطلبها الجامعة عادةً في نهاية كل خبرة مدرسية. تختار 10 جمل تشبهك، ونضع نحن الأدلة من أوراقك.</p>
            <a className="btn line gap" href="#/self">{EXPS.some((e) => countOf(box.self, e.n)) ? 'افتحها' : 'ابدأها'}</a>
          </section>
          {!active && !admin ? (
            <section className="sheet">
              <p>{canStart ? 'أول 3 أوراق مجانية.' : 'استخدمت أوراقك المجانية الثلاث.'} النسخة الكاملة تفتح الأوراق الـ15 كلها، وتدفع ثمنها مرة واحدة.</p>
              <p className="price gap">{pay.priceText}</p>
              <a className="btn line gap" href="#/activate">فعّل النسخة الكاملة</a>
            </section>
          ) : null}
          {lacking.length ? (
            <section className="sheet"><details>
              <summary>ما ينقصك <span className="chev"><Icon n="chev" size={20} /></span></summary>
              <ul className="todo">
                {lacking.map((r) => (
                  <li key={r.kind.id}>
                    <b style={{ fontWeight: 600 }}>{r.kind.name}</b>
                    {r.state === 'new' ? <p className="soft">لم تبدأ بها بعد.</p> : r.missing.map((c) => <p className="soft" key={c}>{tipFor(c)?.tip}</p>)}
                    {r.needsPhoto ? <p className="soft">أضف لها صورة أو رابطًا.</p> : null}
                    <button type="button" className="linkish" onClick={() => openRow(r, canStart)}>افتحها</button>
                  </li>
                ))}
              </ul>
            </details></section>
          ) : null}
          <section className="sheet"><details>
            <summary>اقرأ ما سيُكتب في الملف <span className="chev"><Icon n="chev" size={20} /></span></summary>
            {STANDARDS.map((s) => {
              const list = s.subStandards.flatMap((b) => b.indicators).filter((i) => pf.entries[i.code]);
              return list.length ? (
                <div key={s.id} className="gap"><h2 style={{ fontSize: '1.05rem' }}>{s.shortTitle}</h2>
                  {list.map((i) => <article className="item gap" key={i.code}><p className="soft"><span className="code num">{i.code}</span> {i.text}</p>{pf.entries[i.code].map((e) => <div key={e.paper.id}><p className="doc">{e.text}</p><p className="soft">الشاهد: {paperName(e.paper, true)}{e.annex ? `، ملحق ${e.annex}` : ''}</p></div>)}</article>)}
                </div>
              ) : null;
            })}
            <div className="gap-2"><h2 style={{ fontSize: '1.05rem' }}>البيان الختامي</h2>{statement(pf).map((t) => <p className="doc gap" key={t}>{t}</p>)}</div>
          </details></section>
        </>
      )}
      <Tabs on="file" />
    </main>
  );
}
export { go };
