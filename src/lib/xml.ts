// قارئ XML صغير يعرف مكان كل عنصر في النص الأصلي، فنعدّل سطرًا واحدًا دون أن نعيد كتابة الملف كله.

export interface El { /** الاسم كما هو مكتوب، مثل w:tbl */ n: string; /** بداية العنصر، ونهاية وسم الفتح، وبداية وسم الإغلاق، ونهاية العنصر. */ s: number; o: number; c: number; e: number; k: El[] }

export function parseXml(x: string): El {
  const root: El = { n: '', s: 0, o: 0, c: x.length, e: x.length, k: [] }, stack = [root], bad = () => new Error('xml');
  const skip = (from: number, end: string): number => { const j = x.indexOf(end, from); if (j < 0) throw bad(); return j + end.length; };
  for (let i = x.indexOf('<'); i >= 0; i = x.indexOf('<', i)) {
    const ch = x[i + 1];
    if (ch === '?') { i = skip(i, '?>'); continue; }
    if (ch === '!') { i = x.startsWith('<!--', i) ? skip(i, '-->') : x.startsWith('<![CDATA[', i) ? skip(i, ']]>') : skip(i, '>'); continue; }
    if (ch === '/') {
      const el = stack.pop()!, j = skip(i, '>');
      if (el === root || x.slice(i + 2, j - 1).trim() !== el.n) throw bad();
      el.c = i; el.e = j; i = j;
      continue;
    }
    let j = i + 1;
    for (; x[j] !== '>'; j++) { if (j >= x.length) throw bad(); if (x[j] === '"' || x[j] === "'") { j = x.indexOf(x[j], j + 1); if (j < 0) throw bad(); } }
    const closed = x[j - 1] === '/', el: El = { n: /^[^\s/>]+/.exec(x.slice(i + 1, Math.min(j, i + 80)))?.[0] ?? '', s: i, o: j + 1, c: j + 1, e: j + 1, k: [] };
    stack[stack.length - 1].k.push(el);
    if (!closed) stack.push(el);
    i = j + 1;
  }
  if (stack.length !== 1) throw bad();
  return root;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unesc = (s: string): string => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, c: string) => (c[0] === '#' ? String.fromCodePoint(Number(/^#x/i.test(c) ? `0x${c.slice(2)}` : c.slice(1)) || 32) : NAMED[c] ?? m));

/** عناصر تلفّ غيرها في ملفات Word ولا تغيّر معناه. */
const SEE_THROUGH = new Set(['sdt', 'sdtContent', 'customXml', 'smartTag', 'ins', 'moveTo']);

/** مستند مع التعديلات المطلوبة عليه. المواضع كلها تشير إلى النص الأصلي. */
export class Doc {
  readonly root: El;
  private edits: { at: number; del: number; put: string }[] = [];
  /** p: البادئة المستعملة لأسماء Word، وهي w غالبًا. */
  constructor(readonly x: string, readonly p = 'w') { this.root = parseXml(x); }

  is(el: El, name: string): boolean { return el.n === `${this.p}:${name}`; }
  /** الأبناء المباشرون بهذا الاسم، حتى لو كانوا داخل عنصر تحكم. */
  kids(el: El, name: string): El[] { return el.k.flatMap((k) => (this.is(k, name) ? [k] : SEE_THROUGH.has(k.n.slice(k.n.indexOf(':') + 1)) ? this.kids(k, name) : [])); }
  kid(el: El | undefined, name: string): El | undefined { return el?.k.find((k) => this.is(k, name)); }
  all(el: El, name: string, out: El[] = []): El[] { for (const k of el.k) { if (this.is(k, name)) out.push(k); this.all(k, name, out); } return out; }
  attr(el: El | undefined, name: string): string | undefined { if (!el) return undefined; const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(this.x.slice(el.s, el.o)); return m ? unesc(m[2] ?? m[3]) : undefined; }
  val(el: El | undefined): string | undefined { return this.attr(el, `${this.p}:val`); }
  raw(el: El): string { return this.x.slice(el.s, el.e); }
  text(el: El): string {
    let t = '';
    for (const k of el.k) {
      const n = k.n.slice(k.n.indexOf(':') + 1);
      if (n === 't') t += unesc(this.x.slice(k.o, k.c)); else if (n === 'tab' || n === 'br' || n === 'cr') t += ' '; else if (n === 'del' || n === 'moveFrom' || n === 'instrText' || n === 'pPr' || n === 'rPr') continue; else { const inner = this.text(k); t += n === 'p' && t && inner ? ` ${inner}` : inner; }
    }
    return t;
  }

  put(at: number, put: string, del = 0): void { this.edits.push({ at, del, put }); }
  /** التعديلات في الموضع نفسه تبقى بالترتيب الذي طُلبت به. */
  done(): string {
    let out = '', from = 0;
    for (const e of this.edits.map((x, i) => ({ ...x, i })).sort((a, b) => a.at - b.at || a.i - b.i)) { if (e.at < from) throw new Error('overlap'); out += this.x.slice(from, e.at) + e.put; from = e.at + e.del; }
    return out + this.x.slice(from);
  }
}
