import { EV_TYPES } from '../data/items';
import { KIND, KindId } from '../data/papers';
import type { Exp, SelfMarks } from './self';

/** إجابة الطالب عن سؤال مؤشر واحد. */
export interface Answer {
  /** حروف الخيارات التي اختارها. */
  p: string[];
  /** كلمات أضافها بنفسه. */
  own?: string;
  /** قال: لم أفعل هذا. */
  no?: boolean;
  /** نص عدّله بيده؛ يحل محل النص المكتوب آليًا. */
  text?: string;
}

/** شاهد من النسخة السابقة من معيار، محفوظ كما كتبه صاحبه. */
export interface OldEvidence {
  code: string;
  title: string;
  type: string;
  exp: number;
  art: string;
  text: string;
  feedback: string;
}

export interface Paper {
  id: string;
  kind: KindId | 'old';
  topic: string;
  grade: string;
  date: string;
  link: string;
  photos: string[];
  /** عدد الصور الموجودة على جهاز آخر (الصور لا تنتقل مع الحساب). */
  away?: number;
  a: Record<string, Answer>;
  change: string[];
  done: boolean;
  made: number;
  at: number;
  old?: OldEvidence;
  /** أثناء الخدمة: اسم الدليل كما كتبه المعلم، إذا لم يكن «نوع الورقة: عنوانها». */
  name?: string;
  /** الخبرة التي ينتمي إليها الدليل. غيابها يعني الأولى. */
  exp?: Exp;
  /** أثناء الخدمة: سطر يحدد أين يظهر البند داخل الدليل. يُكتب تحت الدليل في النموذج. */
  note?: string;
  /** أثناء الخدمة: البنود التي قال المعلم إن الدليل يثبتها. غيابها يعني ما تدل عليه إجاباته. */
  rows?: string[];
}

export interface Who {
  name: string;
  subject: string;
  grade: string;
  uni: string;
  number: string;
  school: string;
  supervisor: string;
  year: string;
  /** فارغ يعني أنه لم يختر بعد. */
  track: '' | 'pre_service' | 'in_service';
  at: number;
}

export interface Box {
  v: 3;
  started: boolean;
  who: Who;
  papers: Record<string, Paper>;
  /** أوراق حذفها الطالب، مع وقت الحذف. */
  gone: Record<string, number>;
  /** نسخ أقدم حلّت محلها نسخ أحدث، أو أوراق محذوفة. يمكن إرجاعها. */
  older: Paper[];
  /** آخر نسخة من كل ورقة أكّد الخادم أنها وصلته. */
  synced: Record<string, number>;
  syncedWho: number;
  /** نماذج نزّلها الطالب ليستخدمها ثم يعود. */
  forms: Record<string, number>;
  /** اختيارات أداة التقييم الذاتي. */
  self: SelfMarks;
}

export const OLDER_LIMIT = 40;
export const NOTE_LIMIT = 240;

export const emptyWho = (): Who => ({
  name: '', subject: '', grade: '', uni: '', number: '', school: '', supervisor: '', year: '', track: '', at: 0,
});

export const emptyBox = (): Box => ({
  v: 3, started: false, who: emptyWho(), papers: {}, gone: {}, older: [], synced: {}, syncedWho: 0, forms: {}, self: {},
});

export const today = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const newId = (prefix = 'p'): string => {
  const r = new Uint32Array(2);
  crypto.getRandomValues(r);
  return `${prefix}${Date.now().toString(36)}${r[0].toString(36)}${r[1].toString(36).slice(0, 3)}`;
};

/** وقت جديد أكبر دائمًا من وقت النسخة التي بُني عليها، حتى لو كانت ساعة الهاتف متأخرة. */
export const tick = (prev = 0): number => Math.max(Date.now(), prev + 1);

export function newPaper(kind: KindId, who: Who): Paper {
  const now = Date.now();
  return { id: newId(), kind, topic: '', grade: who.grade, date: today(), link: '', photos: [], a: {}, change: [], done: false, made: now, at: now };
}

export const isAnswered = (a?: Answer): boolean => !!a && !a.no && (a.p.length > 0 || !!a.own?.trim() || !!a.text?.trim());

const HEADS = new Set(EV_TYPES.map((t) => t.head));
/** هل في الورقة شيء يستحق الحفظ؟ اسم النوع وحده لا يكفي حتى يضغط صاحبه «أضفه». */
export const hasContent = (p: Paper): boolean =>
  p.kind === 'old' || (!!p.name?.trim() && (p.done || !HEADS.has(p.name.trim()))) || (!!p.rows?.length && p.done) || !!p.topic.trim() || !!p.note?.trim() || !!p.link.trim() || p.photos.length > 0 || Object.values(p.a).some((x) => x.no || isAnswered(x));

export const expOf = (p: Paper): Exp => (p.kind === 'old' ? ((p.old && p.old.exp >= 1 && p.old.exp <= 3 ? p.old.exp : 1) as Exp) : p.exp ?? 1);

/** المؤشرات التي تثبتها الورقة فعلًا. */
export function codesOf(p: Paper): string[] {
  if (p.kind === 'old') return p.old ? [p.old.code] : [];
  return (KIND[p.kind]?.questions ?? []).filter((q) => isAnswered(p.a[q.code])).map((q) => q.code);
}

export const papersOf = (b: Box): Paper[] => Object.values(b.papers).sort((x, y) => x.made - y.made || (x.id < y.id ? -1 : 1));

/** الأوراق التي تُحسب من الحد المجاني (شواهد النسخة السابقة لا تُحسب). */
export const countedPapers = (b: Box): Paper[] => papersOf(b).filter((p) => p.kind !== 'old' && hasContent(p));

export function coveredCodes(b: Box): Set<string> {
  const s = new Set<string>();
  for (const p of papersOf(b)) for (const c of codesOf(p)) s.add(c);
  return s;
}
