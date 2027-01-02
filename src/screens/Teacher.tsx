import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app-context';
import { EV, EV_GROUPS, EvType, ITEM, ITEMS } from '../data/items';
import { EXPS, LEVEL_NAMES } from '../data/self';
import { INDICATOR_MAP, STANDARDS } from '../data/standards';
import { paperName } from '../lib/compose';
import { fromAddressBar, insideApp, isIOS, isOneDrive, linkProblem, needsSharing, saveFile } from '../lib/env';
import { fileNameOf, photosOf } from '../lib/folders';
import { byItem, evidencesOf, expsFor, itemIdsOf, linkFlaw, movedTo, newEvidence, renamed, typeOf } from '../lib/items';
import { driveId, opensForAll } from '../lib/linkcheck';
import { removePaper, revive } from '../lib/merge';
import { Box, NOTE_LIMIT, Paper, expOf, hasContent, newId, papersOf, tick } from '../lib/model';
import { imagesPdf } from '../lib/pdf';
import { getPhoto } from '../lib/photos';
import { Exp, Level, keyOf, levelOf, markOf } from '../lib/self';
import { selfCloud } from '../lib/selfcloud';
import { store } from '../lib/store';
import { roomForNote } from '../lib/wire';
import { Field, Head, Icon, Tick, go, itemsWord, proofsWord, toast } from '../ui';
import { useForm } from './Form';
import { SaveState } from './Home';
import { Shots, usePhotos } from './Paper';
import { LeaveApp } from './Start';

// أثناء الخدمة: أدلة على بنود النموذج، لكل خبرة على حدة.

const EXP_KEY = 'mayar3:exp';
const savedExp = (): Exp => { try { const v = Number(localStorage.getItem(EXP_KEY)); return v === 2 || v === 3 ? v : 1; } catch { return 1; } };
export const keepExp = (e: Exp): void => { try { localStorage.setItem(EXP_KEY, String(e)); } catch { /* لا يضر */ } };
export const expNow = (box: Box): Exp => { const e = savedExp(); return expsFor(box).includes(e) ? e : 1; };
const edit = (id: string, fn: (p: Paper) => Paper, soft = false): void => store.commit((b) => { const p = b.papers[id]; if (!p) return b; const n = fn(p); return n === p ? b : { ...b, papers: { ...b.papers, [id]: { ...n, at: tick(p.at) } } }; }, soft);
let justAdded = '';

export function TeacherTabs({ on }: { on: 'home' | 'form' }) {
  return (
    <nav className="bar" aria-label="التنقل"><div className="tabs">
      <a href="#/" aria-current={on === 'home' ? 'page' : undefined}><Icon n="list" />الأدلة</a>
      <a href="#/form" aria-current={on === 'form' ? 'page' : undefined}><Icon n="file" />نموذجي</a>
    </div></nav>
  );
}

export function ExpSwitch({ value, onChange, exps }: { value: Exp; onChange: (e: Exp) => void; exps: Exp[] }) {
  return <div className="seg" role="group" aria-label="الخبرة">{exps.map((e) => <button type="button" key={e} aria-pressed={e === value} onClick={() => onChange(e)}>{EXPS[e - 1].name}</button>)}</div>;
}

export function TeacherHome() {
  const { box, canStart } = useApp(), exps = expsFor(box), [exp, setExp] = useState<Exp>(() => expNow(box)), app = insideApp();
  const list = useMemo(() => byItem(box, exp), [box, exp]), all = evidencesOf(box, exp), loose = all.filter((p) => !itemIdsOf(p).length);
  const done = ITEMS.filter((x) => list[x.id]).length, next = ITEMS.find((x) => !list[x.id]), any = papersOf(box).some(hasContent), fresh = justAdded;
  useEffect(() => { justAdded = ''; store.commit((b) => { const empty = papersOf(b).filter((p) => !hasContent(p)); if (!empty.length) return b; const papers = { ...b.papers }; for (const p of empty) delete papers[p.id]; return { ...b, papers }; }); }, []);
  const add = (item = '') => go(canStart ? `add/${exp}${item ? `/${item}` : ''}` : 'activate');
  const full = 'فعّل النسخة الكاملة لتكمل';
  return (
    <main className="page nav">
      <header className="top">
        <a className="sticker" href="#/me" style={{ textDecoration: 'none', color: 'inherit' }}><b>{box.who.name || 'ملفي'}</b><span>الدبلوم المهني أثناء الخدمة</span></a>
        <SaveState />
      </header>
      {app ? <div style={{ marginBottom: 16 }}><LeaveApp app={app} /></div> : null}
      <ExpSwitch value={exp} exps={exps} onChange={(e) => { keepExp(e); setExp(e); }} />
      <div className="count" style={{ marginTop: 18 }}><h1>{done === ITEMS.length ? 'كل البنود لها دليل' : done ? <>غطّيت <span className="num">{done}</span> من <span className="num">{ITEMS.length}</span> بندًا</> : any ? 'لا أدلة لهذه الخبرة بعد' : 'نموذجك فيه 26 بندًا، ونملؤه معك'}</h1></div>
      <div className="cells many" aria-hidden="true">{ITEMS.map((x) => <i key={x.id} className={list[x.id] ? 'on' : x === next ? 'next' : ''} />)}</div>

      {loose.length ? <button type="button" className="warn loose" onClick={() => go(`e/${loose[0].id}`)}><b>{loose.length === 1 ? `«${paperName(loose[0], true)}»` : `${proofsWord(loose.length)} عندك`}</b> لم تحدد ماذا {loose.length === 1 ? 'يثبت' : 'تثبت'}. اضغط لتكمل.</button> : null}

      <section className="now" aria-label="ما عليك الآن">
        {!any ? (
          <>
            <h2><span className="mark">ابدأ بدليل واحد عندك</span></h2>
            <ol className="three" style={{ marginBottom: 14 }}>
              <li><b className="num">1</b><span>اكتب اسم الدليل وألصق رابطه.</span></li>
              <li><b className="num">2</b><span>اضغط على ما يثبته.</span></li>
              <li><b className="num">3</b><span>ارفع نموذجك الفارغ، وخذه معبّأً.</span></li>
            </ol>
            <button type="button" className="btn main" onClick={() => add()}>أضف دليلًا</button>
          </>
        ) : next ? (
          <>
            <p className="soft" style={{ margin: 0 }}>{done ? 'التالي' : 'ابدأ بهذا'}</p>
            <h2><span className={`mark${fresh ? ' go' : ''}`}>{next.name}</span></h2>
            <p>مثلًا: {next.ideas[0][1]}.</p>
            <button type="button" className="btn main" onClick={() => add(next.id)}>{canStart ? 'أضف دليلًا عليه' : full}</button>
            {canStart ? <button type="button" className="btn line" onClick={() => add()}>أضف دليلًا آخر عندك</button> : null}
          </>
        ) : (
          <>
            <h2><span className="mark">املأ نموذجك</span></h2>
            <p>ارفع النموذج الفارغ، ويعود إليك وفيه كل أدلتك وروابطها.</p>
            <a className="btn main" href="#/form">افتح نموذجي</a>
          </>
        )}
      </section>

      <div className="list">
        {STANDARDS.map((s) => (
          <section key={s.id}>
            <h2>{s.shortTitle}</h2>
            <div className="rows">
              {ITEMS.filter((x) => x.id[0] === String(s.id)).map((x) => {
                const mine = list[x.id] ?? [], now = mine.some((p) => p.id === fresh);
                return (
                  <button type="button" key={x.id} className="row" data-item={x.id} data-state={mine.length ? 'done' : 'new'} onClick={() => go(`i/${exp}/${x.id}`)}>
                    <Tick on={mine.length > 0} now={now} />
                    <span><b>{x.name}</b>{mine.length ? <small>{mine.map((p) => paperName(p, true)).join('، ')}</small> : null}</span>
                    <span className="chev"><Icon n="chev" size={20} /></span><span className="sr">{mine.length ? 'له دليل' : 'بلا دليل'}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <TeacherTabs on="home" />
    </main>
  );
}

const isExp = (v: string): v is '1' | '2' | '3' => v === '1' || v === '2' || v === '3';

/** ماذا عندك؟ يختار نوع الدليل، فيأخذ اسمًا جاهزًا وبنودًا مقترحة. */
export function AddEvidence({ exp: raw, item }: { exp: string; item: string }) {
  const { box, canStart } = useApp(), exp = (isExp(raw) ? Number(raw) : 1) as Exp, it = ITEM[item];
  useEffect(() => { if (!canStart) go('activate', true); window.scrollTo(0, 0); }, []);
  const start = (t: EvType) => { const p = newEvidence(t, store.box, exp, item); store.commit((b) => ({ ...b, papers: { ...b.papers, [p.id]: p } })); keepExp(exp); go(`e/${p.id}`); };
  return (
    <main className="page">
      <Head title={EXPS[exp - 1].name} onBack={() => go(it ? `i/${exp}/${it.id}` : '')} />
      <h1 className="ask"><span className="mark">ماذا عندك؟</span></h1>
      {it ? <p className="soft">دليل على: {it.name}</p> : null}
      {it ? <div className="opts">{it.ideas.map(([t, text]) => <button type="button" className="opt" key={text} onClick={() => start(EV[t])}><span className="ico"><Icon n="plus" size={24} /></span><span>{text}</span></button>)}</div> : null}
      {EV_GROUPS.map((g) => (
        <section key={g.name} className="gap-2">
          <h2 className="soft" style={{ fontWeight: 600 }}>{g.name}</h2>
          <div className="grid2">{g.types.map((t) => <button type="button" key={t.id} data-type={t.id} onClick={() => start(t)}>{t.label}</button>)}</div>
        </section>
      ))}
      {box.who.track === 'in_service' ? null : <p className="foot-note">هذه الشاشة للدبلوم المهني أثناء الخدمة.</p>}
    </main>
  );
}

/** الرابط: يُلصق بضغطة، ونتأكد أنه يفتح عند غير صاحبه. */
function LinkBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null), problem = linkProblem(value), [open, setOpen] = useState<'' | 'wait' | 'yes' | 'unsure'>('');
  useEffect(() => {
    if (!value.trim() || problem || !driveId(value)) { setOpen(''); return; }
    let live = true; setOpen('wait');
    const t = window.setTimeout(() => void opensForAll(value).then((ok) => { if (live) setOpen(ok ? 'yes' : 'unsure'); }), 500);
    return () => { live = false; clearTimeout(t); };
  }, [value]);
  const paste = async () => {
    const t = await navigator.clipboard?.readText?.().catch(() => null);
    if (t === null || t === undefined) { input.current?.focus(); toast('اضغط مطوّلًا داخل الخانة، ثم اختر «لصق».'); return; }
    const url = /https?:\/\/\S+/.exec(t)?.[0] ?? t.trim();
    if (url) onChange(url); else toast('لم تنسخ رابطًا بعد.');
  };
  return (
    <div className="gap-2">
      <div className="field"><label htmlFor="link">رابطه</label><div className="pair"><input id="link" ref={input} className="in ltr" type="url" inputMode="url" value={value} placeholder="https://" maxLength={1000} autoComplete="off" onChange={(e) => onChange(e.target.value)} /><button type="button" className="btn line" onClick={() => void paste()}>ألصق</button></div></div>
      {problem ? <p className="warn gap" role="alert">{problem}</p> : open === 'yes' ? <p className="yes gap" role="status">الرابط يفتح لكل من وصله.</p>
        : open === 'unsure' ? <p className="note gap">لم نتأكد أنه يفتح عند غيرك. اضبطه في Drive على «أي شخص لديه الرابط»، ثم جرّبه من هاتف آخر.</p>
          : open === 'wait' ? <p className="soft gap">نتأكد أنه يفتح عند غيرك.</p>
            : fromAddressBar(value) ? <p className="note gap">يبدو أنك نسخت عنوان الصفحة من المتصفح، وقد لا يفتح عند المدرّس. من النقاط الثلاث بجانب الملف اختر «نسخ الرابط»، ثم ألصقه هنا.</p>
            : isOneDrive(value) ? <p className="note gap">لا نستطيع فحص روابط OneDrive. تأكد من إعدادات الرابط أنه للعرض فقط، ولأي شخص لديه الرابط. وإن لم يظهر لك هذا الخيار، فاختر الأشخاص في مؤسستك.</p>
            : needsSharing(value) ? <p className="note gap">تأكد أن الرابط مضبوط على «أي شخص لديه الرابط»، حتى يفتح عند المدرّس.</p> : null}
      {!value.trim() ? (
        <details className="gap"><summary>كيف أحصل على رابط؟ <span className="chev"><Icon n="chev" size={20} /></span></summary>
          <ol className="three">
            <li><b className="num">1</b><span>ارفع الملف إلى OneDrive من حسابك على منصة الدبلوم.</span></li>
            <li><b className="num">2</b><span>اضغط النقاط الثلاث بجانبه، ثم «نسخ الرابط». واجعله للعرض فقط، لأي شخص لديه الرابط.</span></li>
            <li><b className="num">3</b><span>ارجع إلى هنا، واضغط «ألصق».</span></li>
          </ol>
          <p className="soft gap">إن كان مدرّسك يقبل Google Drive، فالخطوات نفسها، ونفحص لك رابطه.</p>
        </details>
      ) : null}
    </div>
  );
}

const copyText = (t: string, said: string): void => void navigator.clipboard.writeText(t).then(() => toast(said), () => toast('تعذر النسخ. حدّد النص بإصبعك وانسخه.'));
const WHERE: Partial<Record<EvType['id'], string>> = {
  video: 'في الدقيقة الثانية يتوقع الطلبة النتيجة قبل التجربة', photos: 'في الصورة الثانية يقيس الطلبة أطوال المقاعد', works: 'في المطوية الأولى رسم الطلبة ما تعلموه', rules: 'القانون الثالث وضعه الطلبة بأنفسهم',
  digital: 'السؤال الخامس من حياة الطلبة', test: 'الأسئلة 4 إلى 6 تقيس الفهم، والتحليل في الصفحة الثانية', log: 'العمود الأخير فيه ما فعلته مع كل مستوى',
};
const MAX_SHOTS = 8;

/** صور على الهاتف تصبح ملف PDF واحدًا باسم مرتب، جاهزًا للرفع. */
function PhotosPdf({ p }: { p: Paper }) {
  const ph = usePhotos(p.id, MAX_SHOTS), [busy, setBusy] = useState(false), [done, setDone] = useState(false), n = p.photos.length, app = insideApp();
  const set = (fn: (ids: string[]) => string[]) => { setDone(false); edit(p.id, (q) => ({ ...q, photos: fn(q.photos) })); };
  const make = async () => {
    setBusy(true);
    try { const q = store.box.papers[p.id], pics = await photosOf(q, getPhoto); if (!pics.length) throw new Error('none'); saveFile(imagesPdf(pics, paperName(q, true)), `${fileNameOf(q)}.pdf`); setDone(true); } catch { toast('تعذر صنع الملف. أضف الصور من جديد.'); } finally { setBusy(false); }
  };
  return (
    <div className="gap" data-testid="photos">
      {ph.inputs}
      <p className="soft">نجمعها في ملف PDF واحد باسم مرتب. تبقى الصور على هاتفك، ولا تصل إلينا.</p>
      <Shots ids={p.photos} onRemove={(x) => set((l) => l.filter((i) => i !== x))} onReplace={(a, b) => set((l) => l.map((i) => (i === a ? b : i)))} />
      {p.away && !n ? <p className="note gap">صور هذا الدليل على الجهاز الذي أضفتها منه.</p> : null}
      {ph.bad ? <p className="warn gap" role="alert">{ph.bad}</p> : null}
      {n < MAX_SHOTS ? <div className="pair gap"><button type="button" className="btn line" disabled={ph.busy} onClick={ph.gallery}><Icon n="image" size={22} />{ph.busy ? 'تُحفظ' : 'من الهاتف'}</button><button type="button" className="btn line" disabled={ph.busy} onClick={ph.camera}><Icon n="camera" size={22} />صوّر الآن</button></div> : null}
      {n ? <p className="soft gap">إن ظهر وجه طالب أو اسمه، فاضغط «غطِّ اسمًا» ومرّر إصبعك فوقه.</p> : null}
      {n ? <button type="button" className="btn line gap" disabled={busy || ph.busy || !!app} onClick={() => void make()}><Icon n="down" />{busy ? 'نجهّز الملف' : 'نزّلها ملف PDF'}</button> : null}
      {n && !itemIdsOf(p).length ? <p className="soft gap">اختر ماذا يثبت أولًا، حتى يحمل اسم الملف رقم البند.</p> : null}
      {done ? <p className="yes gap" role="status">{isIOS() ? 'نزل في تطبيق «الملفات».' : 'نزل في مجلد التنزيلات.'} ارفعه إلى OneDrive، ثم ألصق رابطه هنا.</p> : null}
    </div>
  );
}

export function EvidenceScreen({ id }: { id: string }) {
  const { box } = useApp(), p = box.papers[id], ok = !!p, fresh = useRef(!p?.done).current;
  const t = ok ? typeOf(p) : undefined, first = useRef<string[]>([]);
  if (ok && !first.current.length) first.current = [...new Set([...itemIdsOf(p), ...(t?.items ?? [])])];
  const [name, setName] = useState(() => (ok ? (hasContent(p) || p.done ? paperName(p, true) : `${paperName(p, true)}: `) : '')), [need, setNeed] = useState(''), [more, setMore] = useState(false), [sure, setSure] = useState(false), [pics, setPics] = useState(!!p?.photos.length);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!ok) go('', true); window.scrollTo(0, 0); }, [ok]);
  useEffect(() => { const el = input.current; if (fresh && el && !insideApp()) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); } }, []);
  if (!ok) return null;
  const exp = expOf(p), rows = itemIdsOf(p), covered = byItem(box, exp), others = ITEMS.filter((x) => !first.current.includes(x.id));
  const toggle = (x: string) => { setNeed(''); edit(id, (q) => { const now = itemIdsOf(q); return { ...q, rows: now.includes(x) ? now.filter((y) => y !== x) : [...now, x] }; }); };
  const save = () => {
    if (!name.replace(/[:\s]+$/, '').trim()) { setNeed('name'); input.current?.focus(); return; }
    if (!rows.length) { setNeed('rows'); return; }
    if (!p.done) { edit(id, (q) => ({ ...q, done: true })); justAdded = id; }
    keepExp(exp);
    const left = ITEMS.length - Object.keys(byItem(store.box, exp)).length;
    toast(fresh ? `أُضيف إلى ${rows.length === 1 ? 'بند واحد' : rows.length === 2 ? 'بندين' : `${rows.length} بنود`}. ${left ? `بقي ${itemsWord(left)} بلا دليل.` : 'كل البنود لها دليل.'}` : 'حُفظ التعديل.');
    go('');
  };
  const remove = () => { const copy = store.box.papers[id]; store.commit((b) => removePaper(b, id)); go('', true); toast('حُذف الدليل.', () => store.commit((b) => revive(b, copy, newId()))); };
  const option = (x: (typeof ITEMS)[number]) => {
    const on = rows.includes(x.id), has = (covered[x.id] ?? []).some((q) => q.id !== id);
    return <button type="button" role="checkbox" aria-checked={on} className="opt" key={x.id} data-item={x.id} onClick={() => toggle(x.id)}><Tick on={on} now={on} /><span>{x.name}{has ? <small className="soft">له دليل آخر</small> : null}</span></button>;
  };
  return (
    <main className="page act">
      <Head title={EXPS[exp - 1].name} onBack={() => (fresh && !hasContent(p) ? history.back() : go(''))} />
      <h1 className="ask"><span className="mark">{fresh ? 'سمِّه وألصق رابطه' : 'عدّل الدليل'}</span></h1>
      <section className="sheet gap">
        <Field label="اسم الدليل"><input ref={input} className="in" value={name} maxLength={180} autoComplete="off" placeholder={t ? `${t.head}: ${t.eg}` : ''} onChange={(e) => { setNeed(''); setName(e.target.value); edit(id, (q) => renamed(q, e.target.value.replace(/[:\s]+$/, '')), true); }} /></Field>
        {fresh && t ? <p className="soft" style={{ marginTop: 6 }}>مثال: {t.head}: {t.eg}</p> : null}
        {need === 'name' ? <p className="warn gap" role="alert">اكتب اسمًا قصيرًا يعرفه المدرّس.</p> : null}
        <LinkBox value={p.link} onChange={(v) => edit(id, (q) => ({ ...q, link: v }), true)} />
        {pics ? <PhotosPdf p={p} /> : <button type="button" className="linkish gap" onClick={() => setPics(true)}>دليلي صور، اجمعها في ملف واحد</button>}
      </section>
      <h2 className="gap-2" style={{ fontSize: '1.25rem' }}>ماذا يثبت؟</h2>
      <p className="soft">اضغط كل بند يظهر في هذا الدليل فعلًا.</p>
      <div className="opts" role="group" aria-label="ماذا يثبت؟" style={{ marginTop: 10 }}>{first.current.map((x) => option(ITEM[x]))}</div>
      {more ? STANDARDS.map((s) => { const list = others.filter((x) => x.id[0] === String(s.id)); return list.length ? <section key={s.id} className="gap-2"><h3 className="soft" style={{ fontWeight: 600, marginBottom: 8 }}>{s.shortTitle}</h3>{list.map(option)}</section> : null; })
        : <button type="button" className="linkish gap" onClick={() => setMore(true)}>أظهر بقية البنود</button>}
      {need === 'rows' ? <p className="warn gap" role="alert">اختر بندًا واحدًا على الأقل، حتى نعرف أين نضعه في نموذجك.</p> : null}
      {roomForNote(p) ? (
        <section className="sheet gap-2">
          <Field label="أين يظهر ذلك في الدليل؟" hint="(اختياري)"><textarea className="in" rows={2} maxLength={NOTE_LIMIT} data-testid="note" value={p.note ?? ''} placeholder={`مثال: ${(t && WHERE[t.id]) ?? 'في الصفحة الأولى، يبدأ الدرس بموقف من السوق'}`} onChange={(e) => edit(id, (q) => ({ ...q, note: e.target.value || undefined }), true)} /></Field>
          <p className="soft" style={{ marginTop: 6 }}>سطر واحد يكفي. نكتبه تحت الدليل في نموذجك، ليصل المدرّس إليه مباشرة.</p>
        </section>
      ) : null}
      <section className="sheet gap-2">
        <p style={{ fontWeight: 600, marginBottom: 8 }}>لأي خبرة؟</p>
        <ExpSwitch value={exp} exps={expsFor(box)} onChange={(e) => edit(id, (q) => movedTo(q, e))} />
      </section>
      {p.old?.text.trim() && p.old.text.trim() !== '-' ? <section className="sheet"><details><summary>نصه من النسخة السابقة <span className="chev"><Icon n="chev" size={20} /></span></summary><p className="doc gap">{p.old.text}</p></details></section> : null}
      {!fresh ? sure ? <div className="warn gap-2"><p>يُحذف من أدلتك. يمكنك إرجاعه من «حسابي».</p><div className="pair gap"><button type="button" className="btn red" onClick={remove}>احذفه</button><button type="button" className="btn line" onClick={() => setSure(false)}>أبقه</button></div></div>
        : <button type="button" className="btn plain gap" style={{ color: 'var(--red)' }} onClick={() => setSure(true)}>احذف هذا الدليل</button> : null}
      {rows.length && name.trim() && !p.photos.length ? <p className="gap-2"><span className="soft">سمِّ ملفه في OneDrive: </span><b style={{ fontWeight: 600 }}>{fileNameOf(p)}</b> <button type="button" className="linkish" onClick={() => copyText(fileNameOf(p), 'نُسخ الاسم.')}>انسخه</button></p> : null}
      <p className="note gap-2">لا تضع في الاسم أو الملف أسماء الطلبة أو وجوههم.</p>
      <div className="bar"><div><button type="button" className="btn main" onClick={save}>{fresh ? 'أضفه' : 'تم'}</button></div></div>
    </main>
  );
}

export function ItemScreen({ exp: raw, id }: { exp: string; id: string }) {
  const { box, user, canStart } = useApp(), exp = (isExp(raw) ? Number(raw) : 1) as Exp, x = ITEM[id], { says } = useForm();
  const list = useMemo(() => byItem(box, exp), [box, exp]), [pick, setPick] = useState(false);
  useEffect(() => { if (!x) go('', true); window.scrollTo(0, 0); }, [x]);
  if (!x) return null;
  const mine = list[x.id] ?? [], rest = evidencesOf(box, exp).filter((p) => !mine.includes(p)), std = STANDARDS.find((s) => String(s.id) === x.id[0])!;
  const level = levelOf(box.self, exp, x.id), own = markOf(box.self, exp, x.id), text = says?.[x.codes[0]];
  const choose = (v: Level) => { const key = keyOf(exp, x.id); store.commit((b) => ({ ...b, self: { ...b.self, [key]: { v, at: tick(b.self[key]?.at) } } })); selfCloud.queue(user?.uid); };
  const attach = (p: Paper) => { edit(p.id, (q) => ({ ...q, rows: [...itemIdsOf(q), x.id] })); setPick(false); toast(`صار «${paperName(p, true)}» دليلًا هنا أيضًا.`); };
  const detach = (p: Paper) => { edit(p.id, (q) => ({ ...q, rows: itemIdsOf(q).filter((y) => y !== x.id) })); toast('أُزيل من هذا البند، وبقي في أدلتك.', () => edit(p.id, (q) => ({ ...q, rows: [...itemIdsOf(q), x.id] }))); };
  return (
    <main className="page">
      <Head title={`${std.shortTitle}، ${EXPS[exp - 1].name}`} onBack={() => go('')} />
      <h1 className="ask"><span className="mark">{x.name}</span></h1>
      {[...x.codes].sort().map((c) => <p className="soft" key={c}><span className="num">{c}</span> {INDICATOR_MAP[c].text}</p>)}
      {mine.length ? (
        <section className="sheet gap">
          {mine.map((p) => {
            const flaw = linkFlaw(p);
            return (
              <article className="item" key={p.id}>
                <b style={{ fontWeight: 600 }}>{paperName(p, true)}</b>
                {p.note?.trim() ? <p className="soft">{p.note.trim()}</p> : null}
                {flaw ? <p className="soft" style={{ color: 'var(--red)' }}>{flaw === 'none' ? 'بلا رابط بعد' : linkProblem(p.link)}</p> : null}
                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 22 }}>
                  <button type="button" className="linkish" onClick={() => go(`e/${p.id}`)}>{flaw === 'none' ? 'أضف الرابط' : 'عدّله'}</button>
                  {!flaw ? <a className="linkish" href={p.link.trim()} target="_blank" rel="noreferrer">افتح الرابط</a> : null}
                  {p.note?.trim() ? <button type="button" className="linkish" onClick={() => copyText(`${paperName(p, true)}. ${p.note!.trim()}`, 'نُسخ الوصف.')}>انسخ الوصف</button> : null}
                  <button type="button" className="linkish" onClick={() => detach(p)}>لا يخص هذا البند</button>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
      <h2 className="gap-2" style={{ fontSize: '1.15rem' }}>{mine.length ? 'أفكار لدليل آخر' : 'أي هذه عندك؟'}</h2>
      <div className="opts" style={{ marginTop: 10 }}>
        {x.ideas.map(([t, idea]) => <button type="button" className="opt" key={idea} onClick={() => { if (!canStart) { go('activate'); return; } const p = newEvidence(EV[t], store.box, exp, x.id); store.commit((b) => ({ ...b, papers: { ...b.papers, [p.id]: p } })); keepExp(exp); go(`e/${p.id}`); }}><span className="ico"><Icon n="plus" size={24} /></span><span>{idea}</span></button>)}
        <button type="button" className="opt" onClick={() => go(canStart ? `add/${exp}/${x.id}` : 'activate')}><span className="ico"><Icon n="list" size={24} /></span><span>عندي شيء آخر</span></button>
        {rest.length ? <button type="button" className="opt" aria-expanded={pick} onClick={() => setPick(!pick)}><span className="ico"><Icon n="link" size={24} /></span><span>دليل أضفته لبند آخر</span></button> : null}
      </div>
      {pick ? <div className="sheet gap">{rest.map((p) => <button type="button" className="linkish" style={{ display: 'flex', textAlign: 'start' }} key={p.id} onClick={() => attach(p)}>{paperName(p, true)}</button>)}</div> : null}

      <h2 className="gap-2" style={{ fontSize: '1.15rem' }}>مستواك في هذا البند</h2>
      <p className="soft">{own ? 'اخترته لهذا البند.' : level ? 'من إجابتك عن معياره. غيّره إن اختلف هنا.' : 'لم تختره بعد.'}{text ? ' الوصف من نموذجك أنت.' : ''}</p>
      {text ? <div className="opts" style={{ marginTop: 10 }}>{text.map((d, i) => <button type="button" className="opt" key={i} aria-pressed={level === i + 1} onClick={() => choose((i + 1) as Level)}><Tick on={level === i + 1} now={own === i + 1} /><span><b>{LEVEL_NAMES.b[i]}</b><small className="soft" style={{ display: 'block' }}>{d}</small></span></button>)}</div>
        : <div className="seg gap" role="group" aria-label="مستواك في هذا البند">{LEVEL_NAMES.b.map((n, i) => <button type="button" key={n} aria-pressed={level === i + 1} onClick={() => choose((i + 1) as Level)}>{n}</button>)}</div>}
    </main>
  );
}
