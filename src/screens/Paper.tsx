import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { CHANGES, GRADES, KIND, KindId, Option, PaperKind, Question, topicExample } from '../data/papers';
import { formOf } from '../data/forms';
import { autoText, textFor, togglePick } from '../lib/compose';
import { buildDocx } from '../lib/docx';
import { linkProblem, needsSharing, saveFile, whatsapp } from '../lib/env';
import { removePaper, revive } from '../lib/merge';
import { Answer, Paper, hasContent, isAnswered, newId, newPaper, tick } from '../lib/model';
import { addPhoto, getPhoto, shrink } from '../lib/photos';
import { store } from '../lib/store';
import { TEXT_LIMIT } from '../lib/wire';
import { Field, Head, Icon, Pick, Tick, back, go, toast } from '../ui';
import { markJustDone } from './Home';
import { Hide } from './Hide';

type Step = { t: 'paper' } | { t: 'topic' } | { t: 'q'; q: Question } | { t: 'change' } | { t: 'end' };
const stepsOf = (k: PaperKind): Step[] => [
  { t: 'paper' }, ...(k.topicAsk ? [{ t: 'topic' } as Step] : []), ...k.questions.map((q): Step => ({ t: 'q', q })), ...(k.change ? [{ t: 'change' } as Step] : []), { t: 'end' },
];
const MAX_PHOTOS = 4;

const edit = (id: string, fn: (p: Paper) => Paper, soft = false): void =>
  store.commit((b) => { const p = b.papers[id]; if (!p) return b; const n = fn(p); return n === p ? b : { ...b, papers: { ...b.papers, [id]: { ...n, at: tick(p.at) } } }; }, soft);
const answer = (id: string, code: string, fn: (a: Answer) => Answer, soft = false): void => edit(id, (p) => ({ ...p, a: { ...p.a, [code]: fn(p.a[code] ?? { p: [] }) } }), soft);

export function NewPaper({ kind }: { kind: KindId }) {
  const { canStart } = useApp();
  useEffect(() => {
    if (!KIND[kind]) { go('', true); return; }
    if (!canStart) { go('activate', true); return; }
    const p = newPaper(kind, store.box.who);
    store.commit((b) => ({ ...b, papers: { ...b.papers, [p.id]: p } }));
    go(`p/${p.id}/0`, true);
  }, [kind]);
  return null;
}

export async function giveForm(kind: KindId, topic = '', grade = ''): Promise<void> {
  const w = store.box.who, f = formOf(kind, { name: w.name, subject: w.subject, grade: grade || w.grade, topic, uni: w.uni, school: w.school });
  saveFile(buildDocx(f.blocks, { title: f.title, author: w.name || 'معيار', landscape: f.landscape, pageNumbers: false }), f.file);
  store.commit((b) => ({ ...b, forms: { ...b.forms, [kind]: Date.now() } }));
}

export function PaperScreen({ id, step }: { id: string; step: string }) {
  const { box } = useApp(), p = box.papers[id], kind = p && p.kind !== 'old' ? KIND[p.kind] : undefined;
  const steps = useMemo(() => (kind ? stepsOf(kind) : []), [kind]);
  const resume = (): number => { if (!p || !kind) return 0; const i = steps.findIndex((s) => s.t === 'q' && !p.a[s.q.code]); return i >= 0 ? i : steps.length - 1; };
  const n = step === 'end' ? steps.length - 1 : step === 'next' ? resume() : Math.min(Math.max(0, Number(step) || 0), steps.length - 1);
  useEffect(() => { if (!kind) go('', true); else if (step === 'next' || step === 'end') go(`p/${id}/${n}`, true); }, [kind, step]);
  useEffect(() => { window.scrollTo(0, 0); }, [n]);
  if (!p || !kind) return null;
  const s = steps[n], last = steps.length - 1, next = () => go(`p/${id}/${n + 1}`);
  const title = s.t === 'end' ? kind.name : `${kind.name}`;
  return (
    <main className="page act">
      <Head title={title} onBack={n === 0 || s.t === 'end' ? () => go('') : () => back()} />
      {s.t !== 'end' ? <div className="steps" role="img" aria-label={`الخطوة ${n + 1} من ${last}`}>{steps.slice(0, last).map((_, i) => <i key={i} className={i <= n ? 'on' : ''} />)}</div> : null}
      {s.t === 'paper' ? <PaperStep p={p} kind={kind} next={next} /> : null}
      {s.t === 'topic' ? <TopicStep p={p} kind={kind} next={next} /> : null}
      {s.t === 'q' ? <QuestionStep key={s.q.code} p={p} q={s.q} kind={kind} next={next} /> : null}
      {s.t === 'change' ? <ChangeStep p={p} kind={kind} next={next} /> : null}
      {s.t === 'end' ? <EndStep p={p} kind={kind} steps={steps} /> : null}
    </main>
  );
}

const Stuck = ({ where }: { where: string }) => {
  const { pay } = useApp();
  return <p className="foot-note"><a href={whatsapp(pay.whatsappNumber, `مرحبًا، علقت في معيار عند: ${where}`)} target="_blank" rel="noreferrer">غير واضح؟ اسألنا على واتساب</a></p>;
};

export function Shots({ ids, onRemove, onReplace }: { ids: string[]; onRemove: (id: string) => void; onReplace: (old: string, now: string) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({}), [hide, setHide] = useState('');
  useEffect(() => {
    let live = true; const made: string[] = [];
    void Promise.all(ids.map(async (id) => { const f = await getPhoto(id).catch(() => undefined); if (!f) return [id, ''] as const; const u = URL.createObjectURL(new Blob([f.data], { type: 'image/jpeg' })); made.push(u); return [id, u] as const; }))
      .then((list) => { if (live) setUrls(Object.fromEntries(list)); });
    return () => { live = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [ids.join()]);
  if (!ids.length) return null;
  return (
    <div className="shots gap">
      {ids.map((id, i) => (
        <figure className="shot" key={id}>
          {urls[id] === '' ? <p className="soft" style={{ padding: 12 }}>هذه الصورة لم تعد على هذا الهاتف. أضفها من جديد.</p> : <img src={urls[id]} alt={`صورة الورقة ${i + 1}`} />}
          <div className="do">
            {urls[id] ? <button type="button" onClick={() => setHide(id)}>غطِّ اسمًا</button> : null}
            <button type="button" onClick={() => onRemove(id)}>أزلها</button>
          </div>
        </figure>
      ))}
      {hide ? <Hide id={hide} onDone={(now) => { if (now) onReplace(hide, now); setHide(''); }} /> : null}
    </div>
  );
}

export function usePhotos(id: string) {
  const cam = useRef<HTMLInputElement>(null), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const take = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setBad('');
    const room = MAX_PHOTOS - (store.box.papers[id]?.photos.length ?? 0), list = [...files].slice(0, Math.max(0, room));
    for (const f of list) {
      const small = await shrink(f).catch(() => null);
      if (!small) { setBad('لم نستطع فتح هذه الصورة. صوّر الورقة من الكاميرا، أو اختر صورة أخرى.'); continue; }
      const ref = await addPhoto(small).catch(() => '');
      if (ref) edit(id, (p) => ({ ...p, photos: [...p.photos, ref] })); else setBad('المتصفح لم يسمح بحفظ الصورة. اخرج من التصفح الخفي، أو فرّغ مساحة على الهاتف.');
    }
    if (files.length > list.length) setBad(`يكفي ${MAX_PHOTOS} صور لكل ورقة.`);
    if (cam.current) cam.current.value = ''; if (pick.current) pick.current.value = '';
    setBusy(false);
  };
  const inputs = (
    <>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void take(e.target.files)} data-testid="camera" />
      <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => void take(e.target.files)} data-testid="gallery" />
    </>
  );
  return { inputs, busy, bad, camera: () => cam.current?.click(), gallery: () => pick.current?.click() };
}

export function LinkField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const problem = linkProblem(value);
  return (
    <div className="gap">
      <Field label="رابط الورقة"><input className="in ltr" type="url" inputMode="url" value={value} placeholder="https://" maxLength={1000} onChange={(e) => onChange(e.target.value)} /></Field>
      {problem ? <p className="warn gap">{problem}</p> : needsSharing(value) ? <p className="note gap">تأكد أن الرابط مضبوط على «أي شخص لديه الرابط»، حتى يفتح عند المشرف.</p> : null}
    </div>
  );
}

function PaperStep({ p, kind, next }: { p: Paper; kind: PaperKind; next: () => void }) {
  const ph = usePhotos(p.id), [link, setLink] = useState(!!p.link), [form, setForm] = useState(false);
  const has = p.photos.length > 0 || (!!p.link.trim() && !linkProblem(p.link));
  return (
    <>
      <h1 className="ask"><span className="mark">{p.photos.length ? 'هذه ورقتك' : 'هل معك هذه الورقة؟'}</span></h1>
      <p className="gap">{kind.what}</p>
      {ph.inputs}
      <Shots ids={p.photos} onRemove={(x) => edit(p.id, (q) => ({ ...q, photos: q.photos.filter((i) => i !== x) }))} onReplace={(a, b) => edit(p.id, (q) => ({ ...q, photos: q.photos.map((i) => (i === a ? b : i)) }))} />
      {p.away && !p.photos.length ? <p className="note gap">{p.away === 1 ? 'صورتها' : 'صورها'} على الجهاز الذي صوّرتها منه.</p> : null}
      {ph.bad ? <p className="warn gap" role="alert">{ph.bad}</p> : null}
      {form ? (
        <div className="yes gap">
          <p><b>نزل النموذج على هاتفك.</b> املأه واستخدمه في صفك، ثم ارجع إلى هنا وصوّره.</p>
          <button type="button" className="btn main gap" onClick={() => go('')}>ارجع إلى الأوراق</button>
        </div>
      ) : null}
      <div className="opts">
        {p.photos.length < MAX_PHOTOS ? (
          <>
            <button type="button" className="opt" disabled={ph.busy} onClick={ph.camera}><span className="ico"><Icon n="camera" size={26} /></span>{ph.busy ? 'تُحفظ الصورة' : p.photos.length ? 'صوّر صفحة ثانية' : 'نعم، أصوّرها الآن'}</button>
            <button type="button" className="opt" disabled={ph.busy} onClick={ph.gallery}><span className="ico"><Icon n="image" size={26} /></span>{p.photos.length ? 'أضف صورة من الهاتف' : 'صورتها موجودة في هاتفي'}</button>
          </>
        ) : null}
        {!link ? <button type="button" className="opt" onClick={() => setLink(true)}><span className="ico"><Icon n="link" size={26} /></span>عندي رابط لها</button> : null}
        {!has && !form ? <button type="button" className="opt" onClick={() => { void giveForm(kind.id, p.topic, p.grade); setForm(true); }}><span className="ico"><Icon n="down" size={26} /></span>ليست عندي، أعطني نموذجًا جاهزًا</button> : null}
      </div>
      {link ? <LinkField value={p.link} onChange={(v) => edit(p.id, (q) => ({ ...q, link: v }), true)} /> : null}
      <p className="note gap-2">صوّر دون أسماء الطلاب أو وجوههم. وإن ظهر اسم فغطِّه بإصبعك من زر «غطِّ اسمًا».</p>
      <Stuck where={`${kind.name}، خطوة التصوير`} />
      <div className="bar"><div>{has ? <button type="button" className="btn main" onClick={next}>التالي</button> : <button type="button" className="btn line" onClick={next}>سأضيفها لاحقًا، أكمل</button>}</div></div>
    </>
  );
}

function TopicStep({ p, kind, next }: { p: Paper; kind: PaperKind; next: () => void }) {
  const { box } = useApp();
  return (
    <form onSubmit={(e) => { e.preventDefault(); next(); }}>
      <h1 className="ask"><label htmlFor="topic"><span className="mark">{kind.topicAsk}</span></label></h1>
      <div className="gap"><input id="topic" className="in" value={p.topic} maxLength={120} placeholder={`مثال: ${topicExample(kind.id, box.who.subject)}`} autoComplete="off" enterKeyHint="next" onChange={(e) => edit(p.id, (q) => ({ ...q, topic: e.target.value }), true)} /></div>
      {kind.group === 'prep' || kind.group === 'class' ? <div className="gap-2"><Field label="لأي صف؟"><Pick value={p.grade} onChange={(v) => edit(p.id, (q) => ({ ...q, grade: v }))} options={GRADES} empty="اختر" /></Field></div> : null}
      <Stuck where={`${kind.name}، ${kind.topicAsk}`} />
      <div className="bar"><div><button type="submit" className="btn main">التالي</button></div></div>
    </form>
  );
}

const Options = ({ label, options, picks, onToggle }: { label: string; options: Option[]; picks: string[]; onToggle: (k: string) => void }) => (
  <div className="opts" role="group" aria-label={label}>
    {options.map((o) => <button type="button" role="checkbox" aria-checked={picks.includes(o.k)} key={o.k} className="opt" onClick={() => onToggle(o.k)}><Tick on={picks.includes(o.k)} now={picks.includes(o.k)} />{o.label}</button>)}
  </div>
);

function QuestionStep({ p, q, kind, next }: { p: Paper; q: Question; kind: PaperKind; next: () => void }) {
  const a = p.a[q.code] ?? { p: [] }, [own, setOwn] = useState(!!a.own), [need, setNeed] = useState(false);
  return (
    <>
      <h1 className="ask"><span className="mark">{q.ask}</span></h1>
      <p className="soft">يمكنك اختيار أكثر من إجابة.</p>
      <Options label={q.ask} options={q.options} picks={a.p} onToggle={(k) => { setNeed(false); answer(p.id, q.code, (x) => ({ ...x, p: togglePick(q.options, x.p, k), no: undefined, text: undefined })); }} />
      {own ? <div className="gap"><Field label="بكلماتك" hint="(سطر واحد يكفي)"><textarea className="in" rows={2} maxLength={200} value={a.own ?? ''} onChange={(e) => { setNeed(false); answer(p.id, q.code, (x) => ({ ...x, own: e.target.value, no: undefined, text: undefined }), true); }} /></Field></div>
        : <button type="button" className="linkish gap" onClick={() => setOwn(true)}>أضف شيئًا بكلماتك</button>}
      {need ? <p className="warn gap" role="alert">اختر إجابة، أو اضغط «لا شيء من هذا».</p> : null}
      <Stuck where={`${kind.name}، سؤال: ${q.ask}`} />
      <div className="bar"><div>
        <button type="button" className="btn main" onClick={() => (isAnswered(a) ? next() : setNeed(true))}>التالي</button>
        {!isAnswered(a) ? <button type="button" className="btn plain" style={{ marginTop: 2 }} onClick={() => { answer(p.id, q.code, () => ({ p: [], no: true })); next(); }}>لا شيء من هذا</button> : null}
      </div></div>
    </>
  );
}

function ChangeStep({ p, kind, next }: { p: Paper; kind: PaperKind; next: () => void }) {
  const list = CHANGES[kind.change!];
  return (
    <>
      <h1 className="ask"><span className="mark">ماذا لاحظت على طلابك بعدها؟</span></h1>
      <p className="soft">اختر ما رأيته فعلًا فقط.</p>
      <Options label="ماذا لاحظت على طلابك بعدها؟" options={list} picks={p.change} onToggle={(k) => edit(p.id, (x) => ({ ...x, change: togglePick(list, x.change, k) }))} />
      <div className="bar"><div><button type="button" className="btn main" onClick={next}>{p.change.length ? 'التالي' : 'تخطَّ هذا السؤال'}</button></div></div>
    </>
  );
}

export function EditText({ value, max, onSave, onCancel }: { value: string; max: number; onSave: (v: string) => void; onCancel: () => void }) {
  const [v, set] = useState(value), left = max - [...v].length;
  return (
    <div className="gap">
      <textarea className="in doc" rows={5} value={v} autoFocus onChange={(e) => set(e.target.value)} aria-label="عدّل النص" />
      {left < 60 ? <p className={left < 0 ? 'warn gap' : 'soft'}>{left < 0 ? `النص أطول من المسموح بـ${-left} حرفًا. اختصره هنا، ويمكنك أن تزيد عليه في Word.` : `بقي ${left} حرفًا`}</p> : null}
      <div className="pair gap"><button type="button" className="btn main" disabled={left < 0} onClick={() => onSave(v.trim())}>احفظ التعديل</button><button type="button" className="btn line" onClick={onCancel}>إلغاء</button></div>
    </div>
  );
}

function EndStep({ p, kind, steps }: { p: Paper; kind: PaperKind; steps: Step[] }) {
  const { canStart } = useApp(), [editing, setEditing] = useState(''), [sure, setSure] = useState(false);
  const yes = kind.questions.filter((q) => isAnswered(p.a[q.code])), no = kind.questions.filter((q) => !isAnswered(p.a[q.code]));
  const stepOf = (code: string) => steps.findIndex((s) => s.t === 'q' && s.q.code === code);
  const lacksPaper = !p.photos.length && !p.link.trim() && !p.away;
  const finish = () => {
    if (!p.done) { edit(p.id, (x) => ({ ...x, done: true })); markJustDone(p.id); }
    toast(p.done ? 'محفوظة.' : `حُفظت: ${kind.name}.`); go('');
  };
  const remove = () => {
    const copy = store.box.papers[p.id];
    store.commit((b) => removePaper(b, p.id)); go('', true);
    toast('حُذفت الورقة.', () => store.commit((b) => revive(b, copy, newId())));
  };
  return (
    <>
      <h1 className="ask"><span className="mark">{yes.length ? 'هذا ما كتبناه لك' : 'لم تكتمل هذه الورقة'}</span></h1>
      <p className="soft">{yes.length ? 'من إجاباتك أنت. اقرأه وعدّل ما تريد.' : 'أجب عن سؤال واحد على الأقل حتى تدخل ملفك.'}</p>
      {yes.length ? (
        <section className="sheet gap">
          {yes.map((q) => (
            <article className="item" key={q.code}>
              <p className="soft"><span className="code num">{q.code}</span> {q.ask}</p>
              {editing === q.code ? <EditText value={textFor(p, q.code)} max={TEXT_LIMIT} onCancel={() => setEditing('')} onSave={(v) => { answer(p.id, q.code, (x) => ({ ...x, text: v && v !== autoText(p, q, x) ? v : undefined })); setEditing(''); }} />
                : <><p className="doc">{textFor(p, q.code)}</p><button type="button" className="linkish" onClick={() => setEditing(q.code)}>عدّل النص</button>{' '}<button type="button" className="linkish" style={{ marginInlineStart: 16 }} onClick={() => go(`p/${p.id}/${stepOf(q.code)}`)}>غيّر الإجابة</button></>}
            </article>
          ))}
        </section>
      ) : null}
      {lacksPaper ? <p className="warn gap">تنقصها صورة أو رابط. <button type="button" className="linkish" style={{ minHeight: 0, color: 'inherit' }} onClick={() => go(`p/${p.id}/0`)}>أضفها الآن</button></p> : null}
      {!lacksPaper && p.photos.length ? <Shots ids={p.photos} onRemove={(x) => edit(p.id, (q) => ({ ...q, photos: q.photos.filter((i) => i !== x) }))} onReplace={(a, b) => edit(p.id, (q) => ({ ...q, photos: q.photos.map((i) => (i === a ? b : i)) }))} /> : null}
      {no.length ? (
        <section className="sheet gap">
          <h2 style={{ fontSize: '1rem' }}>لإكمالها لاحقًا</h2>
          <ul className="todo">{no.map((q) => <li key={q.code}><p>{q.tip}</p><button type="button" className="linkish" onClick={() => go(`p/${p.id}/${stepOf(q.code)}`)}>فعلته، أجب الآن</button></li>)}</ul>
        </section>
      ) : null}
      <div className="gap-2">
        {p.done ? <button type="button" className="btn plain" onClick={() => go(canStart ? `new/${kind.id}` : 'activate')}>أضف ورقة ثانية من هذا النوع</button> : null}
        {hasContent(p) ? sure ? <div className="warn gap"><p>تُحذف من ملفك. يمكنك إرجاعها من «حسابي».</p><div className="pair gap"><button type="button" className="btn red" onClick={remove}>احذفها</button><button type="button" className="btn line" onClick={() => setSure(false)}>أبقها</button></div></div>
          : <button type="button" className="btn plain" style={{ color: 'var(--red)' }} onClick={() => setSure(true)}>احذف هذه الورقة</button> : null}
      </div>
      <div className="bar"><div>{yes.length ? <button type="button" className="btn main" onClick={finish}>{p.done ? 'تم' : 'احفظ الورقة'}</button> : <button type="button" className="btn main" onClick={() => go(`p/${p.id}/${stepOf(no[0].code)}`)}>أجب عن الأسئلة</button>}</div></div>
    </>
  );
}
