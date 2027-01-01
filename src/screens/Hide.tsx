import { useEffect, useRef, useState } from 'react';
import { addPhoto, encode, getPhoto } from '../lib/photos';

/** تغطية اسم أو وجه بالإصبع قبل أن تدخل الصورة الملف. التغطية تصبح جزءًا من الصورة ولا يمكن إزالتها. */
export function Hide({ id, onDone }: { id: string; onDone: (now?: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), base = useRef<HTMLImageElement | null>(null), lines = useRef<[number, number][][]>([]), [n, setN] = useState(0), [busy, setBusy] = useState(false);
  const draw = () => {
    const c = ref.current, img = base.current; if (!c || !img) return;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height);
    g.strokeStyle = '#14302a'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(c.width, c.height) / 26;
    for (const l of lines.current) { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (l.length === 1) g.lineTo(l[0][0] + 0.1, l[0][1]); g.stroke(); }
  };
  useEffect(() => {
    let url = '';
    void getPhoto(id).then(async (f) => {
      if (!f) { onDone(); return; }
      url = URL.createObjectURL(new Blob([f.data], { type: 'image/jpeg' }));
      const img = new Image(); img.src = url; await img.decode();
      base.current = img; const c = ref.current; if (!c) return; c.width = f.w; c.height = f.h; draw();
    });
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  const at = (e: React.PointerEvent): [number, number] => { const c = ref.current!, r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height]; };
  const save = async () => { if (!lines.current.length) { onDone(); return; } setBusy(true); const c = ref.current!; onDone(await addPhoto({ ...(await encode(c)), w: c.width, h: c.height })); };
  return (
    <div className="cover" role="dialog" aria-modal="true" aria-label="تغطية الأسماء">
      <p style={{ padding: '14px 16px 0' }}>مرّر إصبعك فوق الاسم أو الوجه لتغطيه.</p>
      <div className="stage"><canvas ref={ref}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); lines.current.push([at(e)]); setN((x) => x + 1); draw(); }}
        onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; lines.current[lines.current.length - 1]?.push(at(e)); draw(); }} /></div>
      <div className="foot"><div className="pair"><button type="button" className="btn main" disabled={busy} onClick={() => void save()}>{n ? 'احفظ التغطية' : 'ارجع'}</button>{n ? <button type="button" className="btn line" onClick={() => { lines.current.pop(); setN(lines.current.length); draw(); }}>تراجع</button> : null}</div></div>
    </div>
  );
}
