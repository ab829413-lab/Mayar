import { useEffect, useMemo } from 'react';
import { useApp } from '../app-context';
import { GROUPS, GroupId } from '../data/papers';
import { Row, isDone, nextRow, rowsOf } from '../lib/progress';
import { codesOf, hasContent, papersOf } from '../lib/model';
import { store } from '../lib/store';
import { Icon, Tick, evidencesWord, go, papersWord, useStore, useSync } from '../ui';
import { LeaveApp } from './Start';
import { insideApp } from '../lib/env';

/** الورقة التي انتهت للتو: تُرسم عليها إشارة الصح أمام الطالب مرة واحدة. */
let justDone = '';
export const markJustDone = (id: string): void => { justDone = id; };

export function SaveState() {
  const { user } = useApp(), { saved } = useStore(), { phase } = useSync();
  const [icon, text, bad] = !saved ? ['alert', 'الهاتف لا يحفظ', true]
    : !user ? ['phone', 'محفوظ على هذا الهاتف', false]
      : phase === 'ok' ? ['cloud', 'محفوظ على حسابك', false]
        : phase === 'refused' ? ['alert', 'الحفظ على حسابك متوقف', true]
          : phase === 'offline' ? ['phone', 'بلا إنترنت، محفوظ على الهاتف', false]
            : phase === 'full' ? ['phone', 'بعضها على الهاتف فقط', false] : ['cloud', 'يُحفظ الآن', false];
  return <a href="#/me" className={`state${bad ? ' bad' : ''}`} style={{ textDecoration: 'none' }} data-state={!saved ? 'unsaved' : user ? phase : 'guest'}><Icon n={icon as string} size={20} /><span>{text}</span></a>;
}

export const openRow = (r: Row, canStart: boolean): void => {
  const p = r.papers[r.papers.length - 1];
  if (p) go(`p/${p.id}/${p.done ? 'end' : 'next'}`);
  else if (r.state === 'covered') go('old');
  else go(canStart ? `new/${r.kind.id}` : 'activate');
};

export function Tabs({ on }: { on: 'home' | 'file' }) {
  return (
    <nav className="bar" aria-label="التنقل"><div className="tabs">
      <a href="#/" aria-current={on === 'home' ? 'page' : undefined}><Icon n="list" />الأوراق</a>
      <a href="#/file" aria-current={on === 'file' ? 'page' : undefined}><Icon n="file" />ملف Word</a>
    </div></nav>
  );
}

export function Home() {
  const { box, canStart } = useApp();
  const rows = useMemo(() => rowsOf(box), [box]), next = nextRow(rows, box.forms), done = rows.filter(isDone).length;
  const old = papersOf(box).filter((p) => p.kind === 'old');
  const fresh = justDone;
  useEffect(() => { justDone = ''; store.commit((b) => { const empty = papersOf(b).filter((p) => !hasContent(p)); if (!empty.length) return b; const papers = { ...b.papers }; for (const p of empty) delete papers[p.id]; return { ...b, papers }; }); }, []);
  const who = box.who, app = insideApp();
  const left = next?.state === 'open' ? next.missing.length : 0;

  return (
    <main className="page nav">
      <header className="top">
        <a className="sticker" href="#/me" style={{ textDecoration: 'none', color: 'inherit' }}>
          <b>{who.name || 'ملفي'}</b><span>{[who.subject, who.grade && (who.grade === 'رياض الأطفال' ? who.grade : `الصف ${who.grade}`)].filter(Boolean).join('، ') || 'حسابي'}</span>
        </a>
        <SaveState />
      </header>
      {app ? <div style={{ marginBottom: 16 }}><LeaveApp app={app} /></div> : null}
      <div className="count"><h1>{done === 15 ? 'أنهيت الأوراق كلها' : done ? <>أنهيت <span className="num">{done}</span> من <span className="num">15</span></> : '15 ورقة وملفك جاهز'}</h1></div>
      <div className="cells" aria-hidden="true">{rows.map((r) => <i key={r.kind.id} className={isDone(r) ? 'on' : r === next ? 'next' : ''} />)}</div>

      <section className="now" aria-label="ما عليك الآن">
        {next ? (
          <>
            <p className="soft" style={{ margin: 0 }}>{next.state === 'open' ? 'أكمل ما بدأته' : done ? 'التالي' : 'ابدأ بهذه'}</p>
            <h2><span className={`mark${fresh ? ' go' : ''}`}>{next.kind.name}</span></h2>
            <p>{next.state === 'open' ? (left ? `بقي ${left === 1 ? 'سؤال واحد' : left === 2 ? 'سؤالان' : `${left} أسئلة`}.` : 'بقي أن تحفظها.') : box.forms[next.kind.id] ? 'نزّلت نموذجها. إذا استخدمته في صفك، فصوّره وأكمل.' : next.kind.what}</p>
            <button type="button" className="btn main" onClick={() => openRow(next, canStart)}>{next.state === 'open' ? 'أكمل' : canStart ? 'ابدأ' : 'فعّل النسخة الكاملة لتكمل'}</button>
          </>
        ) : (
          <>
            <h2><span className="mark">نزّل ملف Word</span></h2>
            <p>كل أوراقك جاهزة ومرتبة على المؤشرات.</p>
            <a className="btn main" href="#/file">افتح الملف</a>
          </>
        )}
      </section>

      <div className="list">
        {(Object.keys(GROUPS) as GroupId[]).map((g) => (
          <section key={g}>
            <h2>{GROUPS[g]}</h2>
            <div className="rows">
              {rows.filter((r) => r.kind.group === g).map((r) => {
                const p = r.papers[r.papers.length - 1], locked = r.state === 'new' && !canStart;
                const small = r.state === 'covered' ? 'تغطيها شواهدك السابقة' : r.state === 'open' ? 'بدأتها ولم تكمل'
                  : r.state === 'done' ? [r.papers.length > 1 ? papersWord(r.papers.length) : p.topic, r.needsPhoto ? 'تنقصها صورة أو رابط' : '', r.missing.length ? `ينقصها ${r.missing.length === 1 ? 'سؤال' : `${r.missing.length === 2 ? 'سؤالان' : `${r.missing.length} أسئلة`}`}` : ''].filter(Boolean).join('، ')
                    : box.forms[r.kind.id] ? 'نزّلت نموذجها' : '';
                return (
                  <button type="button" key={r.kind.id} className="row" data-kind={r.kind.id} data-state={r.state} onClick={() => openRow(r, canStart)}>
                    <Tick on={isDone(r)} part={r.state === 'open'} now={!!p && p.id === fresh} />
                    <span><b>{r.kind.name}</b>{small ? <small>{small}</small> : null}</span>
                    {locked ? <span className="lock">النسخة الكاملة</span> : null}
                    <span className="chev"><Icon n="chev" size={20} /></span>
                    <span className="sr">{isDone(r) ? 'مكتملة' : r.state === 'open' ? 'لم تكتمل' : 'لم تبدأ'}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {old.length ? (
          <section>
            <h2>من النسخة السابقة</h2>
            <div className="rows"><button type="button" className="row" onClick={() => go('old')}><Tick on /><span><b>شواهدك السابقة</b><small>{evidencesWord(old.length)}، {new Set(old.flatMap(codesOf)).size} من المؤشرات</small></span><span className="chev"><Icon n="chev" size={20} /></span></button></div>
          </section>
        ) : null}
      </div>
      <Tabs on="home" />
    </main>
  );
}
