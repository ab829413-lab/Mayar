import { EV, EV_TYPES, EvId, EvType, Item, ITEM, ITEMS, ITEM_OF } from '../data/items';
import { ALL_INDICATORS, INDICATOR_MAP, STANDARDS } from '../data/standards';
import { paperName, withName } from './compose';
import { linkProblem } from './env';
import type { Known, Wanted } from './formfill';
import { Box, Paper, codesOf, expOf, hasContent, newPaper, papersOf } from './model';
import { Exp, SelfMarks, levelOf, markOf } from './self';

// أثناء الخدمة: الدليل اسم ورابط وخبرة وبنود يثبتها. يُحفظ بالطريقة نفسها التي تُحفظ بها الأوراق، فله الحماية نفسها من الضياع.

/** البنود التي يثبتها الدليل. */
export const itemIdsOf = (p: Paper): string[] => (p.rows ? p.rows : [...new Set(codesOf(p).flatMap((c) => ITEM_OF[c] ?? []))]);
export const evidencesOf = (box: Box, exp: Exp): Paper[] => papersOf(box).filter((p) => hasContent(p) && expOf(p) === exp);
export function byItem(box: Box, exp: Exp): Record<string, Paper[]> {
  const out: Record<string, Paper[]> = {};
  for (const p of evidencesOf(box, exp)) for (const id of itemIdsOf(p)) (out[id] ??= []).push(p);
  return out;
}
/** الخبرات الظاهرة: اثنتان، وثالثة إن كان عنده أدلة عليها من قبل. */
export const expsFor = (box: Box): Exp[] => (papersOf(box).some((p) => hasContent(p) && expOf(p) === 3) ? [1, 2, 3] : [1, 2]);

const OLD_TYPE: Record<string, EvId> = { lesson_plan: 'plan', student_work: 'works', observation: 'visit', assessment_tool: 'test', video_link: 'video', stakeholder: 'parents', reflection: 'critique' };
/** نوع الدليل من بداية اسمه، وإلا فمن الورقة الأقرب إليه. */
export function typeOf(p: Paper): EvType | undefined {
  const n = paperName(p, true), named = EV_TYPES.filter((t) => n === t.head || n.startsWith(`${t.head}:`));
  return named.sort((a, b) => b.head.length - a.head.length)[0] ?? (p.kind === 'old' ? EV[OLD_TYPE[p.old?.type ?? '']] : EV_TYPES.find((t) => t.kind === p.kind));
}
export const renamed = (p: Paper, name: string): Paper => (p.kind === 'old' ? { ...p, old: { ...p.old!, title: name.trim() } } : withName(p, name));
export const movedTo = (p: Paper, exp: Exp): Paper => (p.kind === 'old' ? { ...p, old: { ...p.old!, exp } } : { ...p, exp: exp > 1 ? exp : undefined });
export const newEvidence = (t: EvType, box: Box, exp: Exp, item = ''): Paper =>
  withName({ ...newPaper(t.kind, { ...box.who, grade: '' }), rows: ITEM[item] ? [item] : [], ...(exp > 1 ? { exp } : {}) }, t.head);

export type Flaw = 'none' | 'bad' | '';
/** ما ينقص رابط الدليل قبل التسليم. */
export const linkFlaw = (p: Paper): Flaw => (!p.link.trim() ? 'none' : linkProblem(p.link) ? 'bad' : '');

/** كل المؤشرات كما تظهر في النماذج، مفردة ومدموجة. */
export const KNOWN: Known[] = [
  ...ALL_INDICATORS.map((i) => ({ codes: [i.code], text: i.text })),
  ...ITEMS.filter((x) => x.codes.length > 1).map((x) => ({ codes: [...x.codes].sort(), text: [...x.codes].sort().map((c) => INDICATOR_MAP[c].text).join(' ') })),
];

/** ما يُكتب في بند من النموذج: أدلته، ومستواه. */
export function wanted(box: Box): (codes: string[], exp: Exp) => Wanted {
  const lists = new Map<Exp, Record<string, Paper[]>>(), marks: SelfMarks = box.self;
  return (codes, exp) => {
    if (!lists.has(exp)) lists.set(exp, byItem(box, exp));
    const ids = [...new Set(codes.flatMap((c) => ITEM_OF[c] ?? []))];
    const papers = ids.length ? ids.flatMap((i) => lists.get(exp)![i] ?? []) : evidencesOf(box, exp).filter((p) => codesOf(p).some((c) => codes.includes(c)));
    return { items: [...new Set(papers)].map((p) => ({ name: paperName(p, true), link: linkProblem(p.link) ? '' : p.link.trim(), ...(p.note?.trim() ? { note: p.note.trim() } : {}) })), level: ids.length ? levelOf(marks, exp, ids[0]) : markOf(marks, exp, codes[0].slice(0, 3)) };
  };
}

/** مسودة الجلسة الإرشادية: لكل معيار نقاط قوة من أدلة المعلم، وجوانب تطور، وهدف أو هدفان من بنوده الناقصة. لا جملة فيها لا يسندها ما أدخله. */
export function sessionText(box: Box, exp: Exp): { title: string; text: string }[] {
  const list = byItem(box, exp), end = exp === 1 ? 'في الخبرة الثانية' : 'في الفترة القادمة';
  return STANDARDS.map((s) => {
    const mine = ITEMS.filter((x) => x.id[0] === String(s.id)), yes = mine.filter((x) => list[x.id]), no = mine.filter((x) => !list[x.id]), weak = yes.filter((x) => levelOf(box.self, exp, x.id) === 1);
    const code = (x: Item) => [...x.codes].sort().join(' و'), name = (x: Item) => x.name.replace('حصتك', 'حصصي'), tidy = (t: string) => t.trim().replace(/[.،؛\s]+$/, '');
    const proof = (p: Paper) => `«${paperName(p, true)}»${p.note?.trim() ? `، ${tidy(p.note)}` : ''}`, few = no.slice(0, 4).map(name).join('، ') + (no.length > 4 ? '، وغيرها' : '');
    const grow = [...(weak.length ? [`- ما زلت في المستوى الأول في: ${weak.map(name).join('، ')}.`] : []), ...(no.length ? [`- لم أوثّق بعد: ${few}.`] : [])];
    const goals = [...no.map((x) => `- أن أعمل ${end} على «${name(x)}» (${code(x)})، وأوثّقه بدليل من حصصي أو مدرستي.`), ...weak.map((x) => `- أن أرفع مستواي ${end} في «${name(x)}» (${code(x)}).`)].slice(0, 2);
    return {
      title: s.shortTitle,
      text: [
        `نقاط القوة:\n${yes.length ? yes.map((x) => `- ${name(x)} (${code(x)}): يظهر في ${list[x.id].map(proof).join('، وفي ')}.`).join('\n') : '- لم أضف دليلًا على هذا المعيار بعد.'}`,
        ...(grow.length ? [`جوانب التطور:\n${grow.join('\n')}`] : []), ...(goals.length ? [`${goals.length > 1 ? 'هدفان' : 'هدف'} للتطور:\n${goals.join('\n')}`] : []),
      ].join('\n\n'),
    };
  });
}
