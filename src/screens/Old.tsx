import { useState } from 'react';
import { useApp } from '../app-context';
import { INDICATOR_MAP } from '../data/standards';
import { removePaper, revive } from '../lib/merge';
import { Paper, newId, papersOf, tick } from '../lib/model';
import { store } from '../lib/store';
import { Field, Head, evidencesWord, go, toast } from '../ui';
import { LinkField, Shots, usePhotos } from './Paper';

const edit = (id: string, fn: (p: Paper) => Paper, soft = false): void => store.commit((b) => { const p = b.papers[id]; return p ? { ...b, papers: { ...b.papers, [id]: { ...fn(p), at: tick(p.at) } } } : b; }, soft);

function One({ p }: { p: Paper }) {
  const [open, setOpen] = useState(false), [sure, setSure] = useState(false), ph = usePhotos(p.id), o = p.old!;
  const remove = () => { const copy = p; store.commit((b) => removePaper(b, p.id)); toast('حُذف الشاهد.', () => store.commit((b) => revive(b, copy, newId('e')))); };
  return (
    <article className="item">
      <p className="soft"><span className="code num">{o.code}</span> {INDICATOR_MAP[o.code]?.text ?? ''}</p>
      {open ? (
        <div className="gap">
          <Field label="اسم الشاهد"><input className="in" value={o.title} maxLength={200} onChange={(e) => edit(p.id, (x) => ({ ...x, old: { ...x.old!, title: e.target.value } }), true)} /></Field>
          <Field label="النص"><textarea className="in doc" rows={6} maxLength={2000} value={o.text} onChange={(e) => edit(p.id, (x) => ({ ...x, old: { ...x.old!, text: e.target.value } }), true)} /></Field>
          <LinkField value={p.link} onChange={(v) => edit(p.id, (x) => ({ ...x, link: v }), true)} />
          <button type="button" className="btn main gap" onClick={() => setOpen(false)}>تم</button>
        </div>
      ) : <><b style={{ fontWeight: 600 }}>{o.title}</b><p className="doc">{o.text}</p></>}
      {ph.inputs}
      <Shots ids={p.photos} onRemove={(x) => edit(p.id, (q) => ({ ...q, photos: q.photos.filter((i) => i !== x) }))} onReplace={(a, b) => edit(p.id, (q) => ({ ...q, photos: q.photos.map((i) => (i === a ? b : i)) }))} />
      {ph.bad ? <p className="warn gap">{ph.bad}</p> : null}
      {!open ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 22 }}>
          <button type="button" className="linkish" onClick={() => setOpen(true)}>عدّل</button>
          <button type="button" className="linkish" disabled={ph.busy} onClick={ph.gallery}>أضف صورة</button>
          {sure ? <><button type="button" className="linkish" style={{ color: 'var(--red)' }} onClick={remove}>نعم، احذفه</button><button type="button" className="linkish" onClick={() => setSure(false)}>أبقه</button></> : <button type="button" className="linkish" style={{ color: 'var(--red)' }} onClick={() => setSure(true)}>احذف</button>}
        </div>
      ) : null}
    </article>
  );
}

export function Old() {
  const { box } = useApp(), list = papersOf(box).filter((p) => p.kind === 'old').sort((a, b) => (a.old!.code < b.old!.code ? -1 : 1));
  return (
    <main className="page">
      <Head title="شواهدك السابقة" main onBack={() => go('')} />
      {list.length ? <p className="soft">{evidencesWord(list.length)} من النسخة السابقة كما كتبتها. تدخل ملف Word وحدها.</p> : <p>لا توجد شواهد سابقة.</p>}
      {list.length ? <section className="sheet gap">{list.map((p) => <One key={p.id} p={p} />)}</section> : null}
    </main>
  );
}
