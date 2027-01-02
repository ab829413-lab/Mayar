import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useApp } from '../app-context';
import { ITEM_OF } from '../data/items';
import { EXPS, LEVEL_NAMES, NameSet, SELF } from '../data/self';
import { paperName } from '../lib/compose';
import { buildDocx } from '../lib/docx';
import { insideApp, isIOS, saveFile } from '../lib/env';
import { byItem, expsFor } from '../lib/items';
import { Box, Paper, tick } from '../lib/model';
import { Portfolio, collect } from '../lib/portfolio';
import { tipFor } from '../lib/progress';
import { Exp, Level, SUBS, countOf, isComplete, keyOf, markOf } from '../lib/self';
import { selfCloud } from '../lib/selfcloud';
import { selfBlocks } from '../lib/selfdoc';
import { store } from '../lib/store';
import { Field, Head, Icon, Tick, back, go, toast } from '../ui';
import { setWho, usePhotosHere } from './File';
import { LeaveApp } from './Start';

const TITLE = 'أداة التقييم الذاتي', NAMES = 'mayar3:levels';
const savedNames = (): string => { try { return localStorage.getItem(NAMES) ?? ''; } catch { return ''; } };

/** أوراق الطالب التي تثبت هذا المعيار الفرعي. في الدبلوم المهني لكل خبرة أدلتها. */
const papersFor = (pf: Portfolio, box: Box, exp: Exp, codes: string[]): Paper[] => {
  if (box.who.track !== 'in_service') return [...new Set(codes.flatMap((c) => pf.entries[c] ?? []).map((e) => e.paper))];
  const list = byItem(box, exp);
  return [...new Set(codes.flatMap((c) => list[ITEM_OF[c]] ?? []))];
};

export function SelfScreen({ exp, step }: { exp: string; step: string }) {
  const { box, user } = useApp(), { have } = usePhotosHere(box), pf = useMemo(() => collect(box, have), [box, have]);
  const e = EXPS.find((x) => String(x.n) === exp)?.n, first = e ? SUBS.findIndex((s) => !markOf(box.self, e, s.code)) : -1;
  const at = Number(step), n = e && step !== 'end' && at >= 1 && at <= SUBS.length ? at : first >= 0 ? first + 1 : 0;
  useEffect(() => { selfCloud.queue(user?.uid, 200); }, [user]);
  useEffect(() => { window.scrollTo(0, 0); }, [exp, n]);
  if (!e) return <Choose />;
  return n ? <Ask key={`${e}/${n}`} exp={e} n={n} pf={pf} /> : <End exp={e} pf={pf} />;
}

function Choose() {
  const { box } = useApp(), exps = box.who.track === 'in_service' ? EXPS.filter((x) => expsFor(box).includes(x.n)) : EXPS;
  return (
    <main className="page">
      <Head title={TITLE} onBack={() => go('file')} />
      <h1 className="ask"><span className="mark">أي خبرة أنهيت؟</span></h1>
      <div className="opts">
        {exps.map((x) => {
          const k = countOf(box.self, x.n);
          return <button type="button" className="opt" key={x.n} onClick={() => go(`self/${x.n}`)}><Tick on={k === SUBS.length} part={k > 0 && k < SUBS.length} /><span>{x.name}{k ? <small className="soft" style={{ display: 'block' }}>{k === SUBS.length ? 'جاهزة' : 'بدأتها ولم تكمل'}</small> : null}</span></button>;
        })}
      </div>
      <p className="note gap-2">لكل خبرة لون في الملف: {exps.map((x) => `${x.short} ${x.color}`).join('، ')}. وما اخترته في خبرة سابقة يبقى ظاهرًا بجانبها.</p>
    </main>
  );
}

function Ask({ exp, n, pf }: { exp: Exp; n: number; pf: Portfolio }) {
  const { box, user } = useApp(), sub = SUBS[n - 1], now = markOf(box.self, exp, sub.code), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const before = [exp - 1, exp - 2, 0].filter((x, i, a) => x >= 0 && a.indexOf(x) === i).map((x) => ({ x, v: markOf(box.self, x, sub.code) })).find((m) => m.v);
  const choose = (v: Level) => {
    const key = keyOf(exp, sub.code);
    store.commit((b) => ({ ...b, self: { ...b.self, [key]: { v, at: tick(b.self[key]?.at) } } }));
    selfCloud.queue(user?.uid);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => go(isComplete(store.box.self, exp) ? `self/${exp}/end` : `self/${exp}/${n < SUBS.length ? n + 1 : SUBS.findIndex((s) => !markOf(store.box.self, exp, s.code)) + 1}`), 260);
  };
  const inside = box.who.track === 'in_service', list = papersFor(pf, box, exp, sub.codes), tip = inside ? undefined : tipFor(sub.codes[0]);
  return (
    <main className="page">
      <Head title={EXPS[exp - 1].name} onBack={n === 1 ? () => go(inside ? 'form' : 'self') : () => back(`self/${exp}/${n - 1}`)} />
      <div className="steps" role="img" aria-label={`السؤال ${n} من ${SUBS.length}`}>{SUBS.map((s, i) => <i key={s.code} className={i < n ? 'on' : ''} />)}</div>
      <h1 className="ask"><span className="mark">{sub.title}</span></h1>
      <p className="soft">أي جملة تشبهك الآن؟</p>
      <div className="opts" role="group" aria-label={`${sub.title}: أي جملة تشبهك الآن؟`}>
        {SELF[sub.code].map((t, i) => (
          <button type="button" className="opt" key={t} aria-pressed={now === i + 1} onClick={() => choose((i + 1) as Level)}>
            <Tick on={now === i + 1} now={now === i + 1} />
            <span>{t}{before?.v === i + 1 ? <small className="soft" style={{ display: 'block' }}>اخترتها في {before.x ? EXPS[before.x - 1].name : 'النسخة السابقة'}</small> : null}</span>
          </button>
        ))}
      </div>
      <p className="note gap-2">{list.length ? <>دليلك عليها: {list.slice(0, 3).map((p) => paperName(p, inside)).join('، ')}{list.length > 3 ? ` و${list.length - 3} غيرها` : ''}.</> : <>{inside ? 'لا دليل عليها في هذه الخبرة بعد.' : 'لا دليل عليها في أوراقك بعد.'}{tip ? ` تغطيها ورقة «${tip.kind.name}».` : ''} يمكنك أن تكمل الآن.</>}</p>
    </main>
  );
}

function End({ exp, pf }: { exp: Exp; pf: Portfolio }) {
  const { box, user } = useApp(), w = box.who, place = useSyncExternalStore(selfCloud.subscribe, selfCloud.getSnapshot), app = insideApp();
  const [ask] = useState(!w.name.trim()), [need, setNeed] = useState(false), [done, setDone] = useState(false), input = useRef<HTMLInputElement>(null);
  const [set, setSet] = useState<NameSet>(() => (savedNames() === 'a' || savedNames() === 'b' ? (savedNames() as NameSet) : w.track === 'in_service' ? 'b' : 'a')), names = LEVEL_NAMES[set];
  const inside = w.track === 'in_service', bare = SUBS.filter((s) => !papersFor(pf, box, exp, s.codes).length).length;
  const swap = () => { const next: NameSet = set === 'a' ? 'b' : 'a'; setSet(next); setDone(false); try { localStorage.setItem(NAMES, next); } catch { /* لا يضر */ } };
  const download = () => {
    const name = w.name.trim();
    if (!name) { setNeed(true); input.current?.focus(); input.current?.scrollIntoView({ block: 'center' }); return; }
    try { saveFile(buildDocx(selfBlocks(pf, box.self, exp, names), { title: TITLE, author: name, header: `${TITLE}، ${name}`, landscape: true }), `${TITLE} - ${EXPS[exp - 1].name} - ${name}.docx`); setDone(true); } catch { toast('تعذر تجهيز الملف. أغلق الصفحات الأخرى وحاول مرة ثانية.'); }
  };
  return (
    <main className="page act">
      <Head title={TITLE} onBack={() => go('file')} />
      <h1 className="ask"><span className="mark">تقييمك جاهز</span></h1>
      <p className="soft">{EXPS[exp - 1].name}، محفوظ على {user && place === 'account' ? 'حسابك' : 'هذا الهاتف'}. اضغط أي سطر لتغيّره.</p>
      {app ? <div className="gap"><LeaveApp app={app} /></div> : null}
      <div className="list gap"><div className="rows">
        {SUBS.map((s, i) => (
          <button type="button" className="row" key={s.code} data-sub={s.code} onClick={() => go(`self/${exp}/${i + 1}`)}>
            <Tick on /><span><b>{s.title}</b><small>{names[markOf(box.self, exp, s.code) - 1]}{papersFor(pf, box, exp, s.codes).length ? '' : '، بلا دليل بعد'}</small></span><span className="chev"><Icon n="chev" size={20} /></span>
          </button>
        ))}
      </div></div>
      {inside ? <p className="note gap">يُظلَّل مستواك في كل بند من نموذجك بهذا الاختيار. وإن اختلف بند عن غيره، فغيّره من صفحة البند نفسه.</p> : bare ? <p className="note gap">ما كُتب عنده «بلا دليل بعد» تبقى خانته فارغة في الملف. أكمل <a href="#/">أوراقك</a> لتمتلئ وحدها، أو اكتب الدليل بيدك.</p> : null}
      {inside ? null : <p className="soft gap">أسماء المستويات: {names.join('، ')}. <button type="button" className="linkish" onClick={swap}>في نموذجي أسماء أخرى</button></p>}
      {ask && !inside ? <section className="sheet gap"><Field label="اسمك على الأداة"><input ref={input} className="in" value={w.name} maxLength={120} autoComplete="name" onChange={(e) => { setNeed(false); setWho({ name: e.target.value }, true); }} /></Field>{need ? <p className="warn gap" role="alert">اكتب اسمك أولًا، لأنه يظهر في الملف.</p> : null}</section> : null}
      {done ? <p className="yes gap" role="status">{isIOS() ? 'نزل الملف في تطبيق «الملفات».' : 'نزل الملف في مجلد التنزيلات.'} راجعه مع مشرفك. وإن أعطتك الجامعة نموذجها الخاص، فانقل إليه الأدلة بالترتيب نفسه.</p> : null}
      <div className="bar"><div>{inside ? <button type="button" className="btn main" onClick={() => go('form')}>ضعه في نموذجي</button> : <button type="button" className="btn main" onClick={download}><Icon n="down" />نزّلها ملف Word</button>}</div></div>
    </main>
  );
}
