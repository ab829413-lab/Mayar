// صور الدليل في ملف PDF واحد، صفحة لكل صورة. يُصنع على الهاتف، ولا تصل الصور إلى أي خادم.

export interface Jpeg { data: ArrayBuffer; w: number; h: number }
const A4 = [595.28, 841.89], MARGIN = 24;
const hex = (s: string): string => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

export function imagesPdf(pics: Jpeg[], title: string): Blob {
  const enc = new TextEncoder(), out: BlobPart[] = [], offsets: number[] = [];
  let at = 0;
  const put = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; out.push(b as BlobPart); at += b.length; };
  const obj = (n: number, body: string, stream?: Uint8Array) => { offsets[n] = at; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
  obj(2, `<< /Type /Pages /Count ${pics.length} /Kids [${pics.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title ${hex(title)} >>`);
  pics.forEach((p, i) => {
    const n = 4 + i * 3, [W, H] = p.w > p.h ? [A4[1], A4[0]] : A4, k = Math.min((W - MARGIN * 2) / p.w, (H - MARGIN * 2) / p.h), w = p.w * k, h = p.h * k;
    const draw = enc.encode(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W - w) / 2).toFixed(2)} ${((H - h) / 2).toFixed(2)} cm /I Do Q`), img = new Uint8Array(p.data);
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj(n + 1, `<< /Length ${draw.length} >>`, draw);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>`, img);
  });
  const from = at, count = offsets.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${from}\n%%EOF\n`);
  return new Blob(out, { type: 'application/pdf' });
}
