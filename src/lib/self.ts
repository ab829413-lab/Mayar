import { ITEMS } from '../data/items';
import { STANDARDS } from '../data/standards';

export type Level = 1 | 2 | 3;
export type Exp = 1 | 2 | 3;
/** المفتاح «الخبرة/المعيار الفرعي» مثل 1/2.1، أو «الخبرة/البند» مثل 1/2.1.2. الخبرة 0 اختيار قديم من النسخة السابقة، يظهر للتذكير فقط. */
export type SelfMarks = Record<string, { v: Level; at: number }>;

/** المعايير الفرعية العشرة. */
export const SUBS = STANDARDS.flatMap((s) => s.subStandards.map((b) => ({ code: b.code, title: b.title, standard: s.title, codes: b.indicators.map((i) => i.code) })));
/** الأسماء المقبولة في قاعدة البيانات منذ النسخة الأولى. */
export const MASTERY = ['none', 'working_towards', 'working_at', 'exceeding'];

export const keyOf = (exp: number, sub: string): string => `${exp}/${sub}`;
export const markOf = (m: SelfMarks, exp: number, sub: string): Level | 0 => m[keyOf(exp, sub)]?.v ?? 0;
/** مستوى بند في النموذج: ما اختاره له وحده، وإلا فمستوى معياره الفرعي. */
export const levelOf = (m: SelfMarks, exp: number, item: string): Level | 0 => markOf(m, exp, item) || markOf(m, exp, item.slice(0, 3));
export const countOf = (m: SelfMarks, exp: number): number => SUBS.filter((s) => markOf(m, exp, s.code)).length;
export const isComplete = (m: SelfMarks, exp: number): boolean => countOf(m, exp) === SUBS.length;

const KEYS = new Set([...[0, 1, 2, 3].flatMap((e) => SUBS.map((s) => keyOf(e, s.code))), ...[1, 2, 3].flatMap((e) => ITEMS.map((x) => keyOf(e, x.id)))]);
const isLevel = (v: unknown): v is Level => v === 1 || v === 2 || v === 3;

export function cleanSelf(raw: unknown): SelfMarks {
  const out: SelfMarks = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [k, x] of Object.entries(raw as Record<string, { v?: unknown; at?: unknown } | null>)) if (KEYS.has(k) && x && isLevel(x.v)) out[k] = { v: x.v, at: Number(x.at) || 1 };
  return out;
}

/** الأحدث من كل اختيار يبقى. */
export function mergeSelf(a: SelfMarks, b: SelfMarks): SelfMarks {
  const out = { ...a };
  for (const [k, x] of Object.entries(b)) if (!out[k] || x.at > out[k].at) out[k] = x;
  return out;
}

/** ما اختاره الطالب لكل مؤشر في النسخة السابقة يصير تذكيرًا واحدًا لكل معيار فرعي. */
export function oldMarks(mastery: Record<string, string>): SelfMarks {
  const out: SelfMarks = {};
  for (const s of SUBS) {
    const list = s.codes.map((c) => MASTERY.indexOf(mastery[c] ?? 'none')).filter((v) => v > 0).sort();
    if (list.length) out[keyOf(0, s.code)] = { v: list[Math.floor((list.length - 1) / 2)] as Level, at: 1 };
  }
  return out;
}
