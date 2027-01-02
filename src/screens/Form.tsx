import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { ITEMS } from '../data/items';
import { EXPS } from '../data/self';
import { paperName } from '../lib/compose';
import { buildDocx } from '../lib/docx';
import { insideApp, isIOS, isOneDrive, saveFile, whatsapp } from '../lib/env';
import { evidenceBlocks } from '../lib/evidencedoc';
import { foldersZip } from '../lib/folders';
import { Filled, plain } from '../lib/formfill';
import { FormError, Opened, Refusal, fillFile, keepForm, openForm, storedForm } from '../lib/formfile';
import { byItem, evidencesOf, expsFor, linkFlaw, sessionText } from '../lib/items';
import { driveId, opensForAll } from '../lib/linkcheck';
import { Paper, hasContent, papersOf } from '../lib/model';
import { getPhoto } from '../lib/photos';
import { Exp, levelOf } from '../lib/self';
import { store } from '../lib/store';
import { Field, Icon, Tick, go, itemsWord, proofsWord, toast, useStore } from '../ui';
import { setWho } from './File';
import { LeaveApp } from './Start';
import { ExpSwitch, TeacherTabs, expNow, keepExp } from './Teacher';

const inItems = (n: number): string => (n === 2 ? 'بندين' : itemsWord(n));
let cache: Opened | null = null;
/** النموذج الذي رفعه صاحبه من قبل، إن وُجد على هذا الجهاز. */
export function useForm(): { form: Opened | null; says: Opened['says'] | undefined; ready: boolean; put: (o: Opened) => void } {
  const { owner } = useStore(), mine = cache?.file.owner === owner ? cache : null, [form, set] = useState<Opened | null>(mine), [ready, setReady] = useState(!!mine);
  useEffect(() => {
    if (cache?.file.owner === owner) { set(cache); setReady(true); return; }
    let live = true;
    void storedForm(owner).then((f) => { if (!live) return; try { cache = f ? openForm(f) : null; } catch { cache = null; } set(cache); }).catch(() => undefined).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [owner]);
  return { form, says: form?.says, ready, put: (o) => { cache = o; set(o); } };
}

const WHY: Record<Refusal, string> = {
  pdf: 'هذا ملف PDF، ولا يمكن الكتابة داخله. اطلب من المدرّس النموذج بصيغة Word.',
  old: 'هذا ملف بصيغة قديمة أو عليه كلمة مرور. افتحه في Word، واختر «حفظ باسم» بصيغة docx، ثم ارفعه.',
  other: 'لم نستطع قراءة هذا الملف. تأكد أنه ملف Word، ثم حاول مرة ثانية.',
  rows: 'لم نجد في هذا الملف جدول البنود والأدلة. تأكد أنه نموذج التقييم نفسه، وليس نموذجًا آخر.',
};

export function FormScreen() {
  const { box, active, admin, pay, user, canStart } = useApp(), { form, ready, put } = useForm(), w = box.who, exps = expsFor(box), app = insideApp();
  const pick = useRef<HTMLInputElement>(null), name = useRef<HTMLInputElement>(null), [bad, setBad] = useState<Refusal | ''>(''), [busy, setBusy] = useState(false), [done, setDone] = useState<Filled | null>(null), [need, setNeed] = useState(false), [ask] = useState(!w.name.trim());
  const any = papersOf(box).some(hasContent), used = exps.filter((e) => evidencesOf(box, e).length), lists = useMemo(() => Object.fromEntries(exps.map((e) => [e, byItem(box, e)])), [box]);

  const choose = async (f?: File) => {
    if (!f) return;
    setBad(''); setDone(null); setBusy(true);
    try { const file = { owner: store.owner, name: f.name, data: await f.arrayBuffer(), at: Date.now() }; put(openForm(file)); await keepForm(file).catch(() => undefined); } catch (e) { setBad(e instanceof FormError ? e.why : 'other'); } finally { setBusy(false); if (pick.current) pick.current.value = ''; }
  };
  const named = (): boolean => { if (w.name.trim()) return true; setNeed(true); name.current?.focus(); name.current?.scrollIntoView({ block: 'center' }); return false; };
  const fill = async () => {
    if (!form || !named()) return;
    setBusy(true);
    try { const { blob, info } = await fillFile(form, store.box); saveFile(blob, `${form.file.name.replace(/\.docx$/i, '')} - معبّأ.docx`); setDone(info); } catch { toast('تعذر ملء الملف. ارفع النموذج من جديد، أو أرسله لنا على واتساب.'); } finally { setBusy(false); }
  };
  const table = () => { if (named()) saveFile(buildDocx(evidenceBlocks(store.box), { title: 'جدول الأدلة', author: w.name.trim(), header: `جدول الأدلة، ${w.name.trim()}`, landscape: true }), `جدول الأدلة - ${w.name.trim()}.docx`); };
  const nameField = <div className="gap"><Field label="اسمك"><input ref={name} className="in" value={w.name} maxLength={120} autoComplete="name" onChange={(e) => { setNeed(false); setWho({ name: e.target.value }, true); }} /></Field>{need ? <p className="warn gap" role="alert">اكتب اسمك أولًا، لأنه يظهر في الملف.</p> : null}</div>;
  const found = form ? form.scan.rows.length : 0, missed = form?.scan.unknown ?? [];
  /** جدول المجالات في آخر النموذج، ويُعبّأ بعد الخبرة الثالثة. لا نكتب فيه، ونقول ذلك. */
  const tail = useMemo(() => !!form && plain(form.xml.replace(/<[^>]+>/g, '')).includes('دليل الانجاز'), [form]);

  return (
    <main className="page nav">
      <h1 className="hero" style={{ fontSize: '1.6rem' }}>نموذجي</h1>
      <input ref={pick} type="file" hidden data-testid="form" accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword" onChange={(e) => void choose(e.target.files?.[0])} />
      {app ? <div className="gap"><LeaveApp app={app} /></div> : null}
      {!any ? <section className="sheet gap"><p>أضف دليلًا واحدًا على الأقل، ثم ارفع نموذجك الفارغ ليعود إليك معبّأً.</p><button type="button" className="btn main gap" onClick={() => go(`add/${expNow(box)}`)}>أضف دليلًا</button></section> : null}

      {ready && !form ? (
        <section className="sheet gap">
          <h2 style={{ fontSize: '1.25rem' }}><span className="mark">ارفع النموذج الفارغ</span></h2>
          <p className="gap">ملف Word الذي أعطاك إياه المدرّس، وفيه جدول المعايير وأمام كل معيار خانة للدليل.</p>
          <button type="button" className={`btn ${any ? 'main' : 'line'} gap`} disabled={busy} onClick={() => pick.current?.click()}><Icon n="file" />{busy ? 'نقرأ الملف' : 'اختر الملف'}</button>
          <p className="soft gap">يبقى الملف على هاتفك، ولا يصل إلينا.</p>
        </section>
      ) : null}
      {bad ? (
        <section className="warn gap" role="alert">
          <p>{WHY[bad]}</p>
          {bad === 'rows' ? <><a className="btn line gap" href={whatsapp(pay.whatsappNumber, 'السلام عليكم، لم يتعرف معيار على نموذجي. سأرفق النموذج الفارغ.')} target="_blank" rel="noreferrer">أرسل لنا نموذجك الفارغ لنضيفه</a>{any ? <button type="button" className="btn line" style={{ marginTop: 10 }} onClick={table}>نزّل أدلتك في جدول</button> : null}</> : null}
        </section>
      ) : null}

      {form ? (
        <section className="sheet gap">
          <p style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 600 }}><Tick on />{missed.length ? `عرفنا ${itemsWord(found)} من ${found + missed.length} في نموذجك` : `عرفنا بنود نموذجك كلها، وعددها ${found}`}</p>
          {missed.length ? <details className="gap"><summary>بنود تكملها بيدك <span className="chev"><Icon n="chev" size={20} /></span></summary><ul className="todo">{missed.map((t) => <li key={t}>{t}</li>)}</ul></details> : null}
          <ul className="todo gap">
            {(used.length ? used : [1 as Exp]).map((e) => {
              const k = Object.keys(lists[e]).length, n = evidencesOf(box, e).length, lv = ITEMS.filter((x) => levelOf(box.self, e, x.id)).length;
              return (
                <li key={e}><b style={{ fontWeight: 600 }}>{EXPS[e - 1].name}</b>
                  <p>{n ? `${proofsWord(n)} في ${inItems(k)}` : 'لا أدلة بعد'}</p>
                  <p className="soft">{lv === ITEMS.length ? 'اخترت مستواك في كل البنود.' : lv ? `اخترت مستواك في ${inItems(lv)}.` : 'لم تختر مستواك بعد.'} <a href={`#/self/${e}`}>{lv ? 'غيّره' : 'اختره في 10 أسئلة'}</a></p>
                </li>
              );
            })}
          </ul>
          {ask ? nameField : null}
          <details className="gap"><summary>بياناتك في أول النموذج <span className="chev"><Icon n="chev" size={20} /></span></summary>
            {!ask ? <Field label="اسمك"><input className="in" value={w.name} maxLength={120} autoComplete="name" onChange={(e) => setWho({ name: e.target.value }, true)} /></Field> : null}
            <Field label="رقمك الأكاديمي"><input className="in" value={w.number} maxLength={30} inputMode="numeric" onChange={(e) => setWho({ number: e.target.value }, true)} /></Field>
            <Field label="اسم مدرّس المعلمين"><input className="in" value={w.supervisor} maxLength={80} onChange={(e) => setWho({ supervisor: e.target.value }, true)} /></Field>
          </details>
          <button type="button" className="btn main gap-2" disabled={busy || !any} onClick={() => void fill()}><Icon n="down" />{busy ? 'نملأ نموذجك' : 'نزّل نموذجي معبّأً'}</button>
          {done ? <p className="yes gap" role="status">{isIOS() ? 'نزل في تطبيق «الملفات».' : 'نزل في مجلد التنزيلات.'} {done.had ? 'ما كان مكتوبًا في النموذج بقي كما هو. ' : ''}افتحه وراجع كل بند قبل أن ترسله.{!user ? <> وحتى لا تضيع أدلتك <a href="#/me">احفظها على حسابك</a>.</> : null}</p> : null}
          {tail ? <p className="note gap">آخر جدول في نموذجك عنوانه «بعد نهاية الخبرة الثالثة»، ونتركه فارغًا. اسأل مدرّسك إن كان مطلوبًا منك الآن.</p> : null}
          <button type="button" className="linkish gap" disabled={busy} onClick={() => pick.current?.click()}>ارفع نموذجًا آخر</button>
          <p className="soft">إن كتب المدرّس ملاحظاته على نموذجك، فارفع نسخته. نضيف إليها الجديد فقط، ولا نمس ما فيها.</p>
        </section>
      ) : null}

      {any && !app ? <Folders /> : null}
      {any ? <Before lists={lists} used={used} /> : null}
      {any ? <Session /> : null}
      {any ? <section className="sheet"><details><summary>أدلتك في جدول مستقل <span className="chev"><Icon n="chev" size={20} /></span></summary><p className="gap">ملف Word فيه كل بند وأدلته وروابطها، لمن يريد نقلها إلى مكان آخر.</p>{ask && !form ? nameField : null}<button type="button" className="btn line gap" onClick={table}>نزّل الجدول</button></details></section> : null}
      {any && !active && !admin ? (
        <section className="sheet">
          <p>{canStart ? 'أول 3 أدلة مجانية.' : 'استخدمت أدلتك المجانية الثلاثة.'} النسخة الكاملة بلا عدد محدود، للخبرتين، وتدفع ثمنها مرة واحدة.</p>
          <p className="price gap">{pay.priceText}</p>
          <a className="btn line gap" href="#/activate">فعّل النسخة الكاملة</a>
        </section>
      ) : null}
      <TeacherTabs on="form" />
    </main>
  );
}

/** المجلدات التي يطلبها التسليم على OneDrive، جاهزة للسحب مرة واحدة. */
function Folders() {
  const [busy, setBusy] = useState(false), [files, setFiles] = useState(-1);
  const make = async () => {
    setBusy(true);
    try { const r = await foldersZip(store.box, getPhoto); saveFile(r.blob, 'أداة التقييم.zip'); setFiles(r.files); } catch { toast('تعذر تجهيز المجلدات. حاول مرة ثانية.'); } finally { setBusy(false); }
  };
  return (
    <section className="sheet"><details>
      <summary>مجلداتك مرتبة لـ OneDrive <span className="chev"><Icon n="chev" size={20} /></span></summary>
      <p className="gap">مجلد لكل بند برقمه واسمه، وفيه ملفات الصور التي أضفتها، ومعها فهرس بأدلتك وروابطها.</p>
      <ol className="three">
        <li><b className="num">1</b><span>نزّل الملف المضغوط، وافتحه على حاسوب.</span></li>
        <li><b className="num">2</b><span>اسحب مجلد «أداة التقييم» إلى OneDrive.</span></li>
        <li><b className="num">3</b><span>ضع بقية ملفاتك في مجلداتها، وانسخ رابط كل ملف إلى دليله هنا.</span></li>
      </ol>
      <button type="button" className="btn line gap" disabled={busy} onClick={() => void make()}><Icon n="down" />{busy ? 'نرتّب المجلدات' : 'نزّل المجلدات'}</button>
      {files >= 0 ? <p className="yes gap" role="status">{isIOS() ? 'نزلت في تطبيق «الملفات».' : 'نزلت في مجلد التنزيلات.'}{files ? '' : ' المجلدات فارغة، لأنك لم تضف صورًا إلى أدلتك هنا.'}</p> : null}
    </details></section>
  );
}

/** ما يسأل عنه المقيّم عادةً: بنود بلا دليل، وروابط لا تفتح. */
function Before({ lists, used }: { lists: Record<string, Record<string, Paper[]>>; used: Exp[] }) {
  const { box } = useApp(), all = used.flatMap((e) => evidencesOf(box, e)).filter((p) => linkFlaw(p) !== 'bad'), noLink = all.filter((p) => linkFlaw(p) === 'none'), broken = used.flatMap((e) => evidencesOf(box, e)).filter((p) => linkFlaw(p) === 'bad');
  const drive = all.filter((p) => driveId(p.link)), one = all.filter((p) => isOneDrive(p.link)), [state, setState] = useState<'' | 'wait' | 'done'>(''), [unsure, setUnsure] = useState<string[]>([]);
  const check = async () => {
    setState('wait');
    const out: string[] = [], queue = [...drive];
    await Promise.all(Array.from({ length: 5 }, async () => { for (let p = queue.shift(); p; p = queue.shift()) if (!(await opensForAll(p.link))) out.push(p.id); }));
    setUnsure(out); setState('done');
  };
  const open = (p: Paper) => <button type="button" className="linkish" style={{ display: 'flex', textAlign: 'start' }} key={p.id} onClick={() => go(`e/${p.id}`)}>{paperName(p, true)}</button>;
  return (
    <section className="sheet">
      <h2 style={{ fontSize: '1.15rem' }}>قبل أن تسلّم</h2>
      <ul className="todo">
        {used.map((e) => { const no = ITEMS.filter((x) => !lists[e][x.id]); return <li key={e}>{no.length ? <><p>{EXPS[e - 1].name}: {itemsWord(no.length)} بلا دليل.</p><button type="button" className="linkish" onClick={() => { keepExp(e); go(`i/${e}/${no[0].id}`); }}>أكمل «{no[0].name}»</button></> : <p>{EXPS[e - 1].name}: لكل بند دليل.</p>}</li>; })}
        {noLink.length ? <li><p>{proofsWord(noLink.length)} بلا رابط:</p>{noLink.map(open)}</li> : null}
        {broken.length ? <li><p>روابط لن تفتح عند المدرّس:</p>{broken.map(open)}</li> : null}
        {one.length ? <li><p>روابط OneDrive لا نستطيع فحصها. اطلب من زميل أن يفتح واحدًا منها قبل التسليم.</p></li> : null}
        {drive.length ? <li>{state === 'done' ? unsure.length ? <><p>هذه لم نتأكد أنها تفتح عند غيرك. جرّبها من هاتف آخر:</p>{all.filter((p) => unsure.includes(p.id)).map(open)}</> : <p>روابط Drive كلها تفتح لمن وصلته.</p> : <><p>هل تفتح روابط Drive عند المدرّس؟</p><button type="button" className="linkish" disabled={state === 'wait'} onClick={() => void check()}>{state === 'wait' ? 'نفحصها الآن' : 'افحصها كلها'}</button></>}</li> : null}
      </ul>
    </section>
  );
}

function Session() {
  const { box } = useApp(), exps = expsFor(box), [exp, setExp] = useState<Exp>(() => expNow(box)), parts = sessionText(box, exp), has = evidencesOf(box, exp).length > 0;
  const copy = () => void navigator.clipboard.writeText(parts.map((p) => `${p.title}\n${p.text}`).join('\n\n')).then(() => toast('نُسخ النص. الصقه في نموذج الجلسة.'), () => toast('تعذر النسخ. حدّد النص بإصبعك وانسخه.'));
  return (
    <section className="sheet"><details>
      <summary>مسودة لجلستك الإرشادية <span className="chev"><Icon n="chev" size={20} /></span></summary>
      <p className="gap">مسودة من أدلتك ومستوياتك: نقاط قوة، وجوانب تطور، وأهداف لكل معيار. اقرأها وعدّلها بكلماتك قبل الجلسة.</p>
      <div className="gap"><ExpSwitch value={exp} exps={exps} onChange={setExp} /></div>
      {has ? <>{parts.map((p) => <div className="gap" key={p.title}><h3 style={{ fontSize: '1rem' }}>{p.title}</h3><p className="doc">{p.text}</p></div>)}<button type="button" className="btn line gap" onClick={copy}>انسخ النص</button></> : <p className="soft gap">لا أدلة لهذه الخبرة بعد.</p>}
    </details></section>
  );
}
