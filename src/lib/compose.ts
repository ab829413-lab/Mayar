import { CHANGES, KIND, Option, Question } from '../data/papers';
import { Answer, Paper, isAnswered } from './model';

const stop = (s: string): string => {
  const t = s.trim().replace(/\s+/g, ' ');
  return !t ? '' : /[.!؟?…]$/.test(t) ? t : `${t}.`;
};

/** يصل جمل الخيارات بحرف الواو، ولا يكرر الفعل نفسه. */
export function joinOptions(options: Option[], picks: string[]): string {
  let family = false;
  return options
    .filter((o) => picks.includes(o.k) && o.text)
    .map((o, i) => {
      const t = i > 0 && family && o.more ? o.more : o.text;
      if (o.more) family = true;
      return t;
    })
    .join('، و');
}

export function changeSentence(p: Paper): string {
  const kind = p.kind === 'old' ? undefined : KIND[p.kind];
  if (!kind?.change || !p.change.length) return '';
  const seen = CHANGES[kind.change].filter((o) => o.k !== 'z' && p.change.includes(o.k)).map((o) => o.text);
  if (seen.length) return `ولاحظتُ أن ${seen.join('، وأن ')}.`;
  return 'وما زلتُ أتابع أثر ذلك على الطلبة.';
}

/** النص الذي يُكتب آليًا لمؤشر واحد من إجابات الطالب فقط. */
export function autoText(p: Paper, q: Question, a: Answer | undefined): string {
  if (!isAnswered(a)) return '';
  const parts = [stop(joinOptions(q.options, a!.p)), stop(a!.own ?? '')];
  const first = p.kind !== 'old' && KIND[p.kind].questions[0].code === q.code;
  if (first) parts.push(changeSentence(p));
  return parts.filter(Boolean).join(' ');
}

/** النص النهائي: ما عدّله الطالب بيده، وإلا فالمكتوب آليًا. */
export function textFor(p: Paper, code: string): string {
  if (p.kind === 'old') return p.old?.code === code ? p.old.text : '';
  const q = KIND[p.kind].questions.find((x) => x.code === code);
  if (!q) return '';
  const a = p.a[code];
  if (!isAnswered(a)) return '';
  return a!.text?.trim() ? a!.text.trim() : autoText(p, q, a);
}

/** اسم الورقة كما يظهر في ملف Word وفي القوائم. */
export function paperName(p: Paper, formal = false): string {
  if (p.kind === 'old') return p.old?.title || 'شاهد سابق';
  if (p.name?.trim()) return p.name.trim();
  const base = formal ? KIND[p.kind].doc : KIND[p.kind].name;
  const t = p.topic.trim();
  return t ? `${base}: ${t}` : base;
}

/** يحفظ الاسم كما كتبه صاحبه. إن كان «نوع الورقة: عنوان» فالعنوان وحده يكفي. */
export function withName(p: Paper, full: string): Paper {
  if (p.kind === 'old') return p;
  const doc = KIND[p.kind].doc, t = full.trim(), head = `${doc}: `;
  if (t === doc || t.startsWith(head)) return { ...p, topic: t.slice(head.length).trim(), name: undefined };
  return { ...p, topic: '', name: t || undefined };
}

/** يضيف خيارًا أو يزيله، ويزيل ما يتعارض معه. */
export function togglePick(options: Option[], picks: string[], k: string): string[] {
  if (picks.includes(k)) return picks.filter((x) => x !== k);
  const me = options.find((o) => o.k === k);
  const clash = (x: string) => !!me?.not?.includes(x) || !!options.find((o) => o.k === x)?.not?.includes(k);
  return [...picks.filter((x) => !clash(x)), k];
}
