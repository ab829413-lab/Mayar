import { EXPS, SELF } from '../data/self';
import { STANDARDS } from '../data/standards';
import { paperName } from './compose';
import type { Block, Cell, Para, Run } from './docx';
import type { Paper } from './model';
import type { Portfolio } from './portfolio';
import { Exp, Level, SelfMarks, markOf } from './self';

const SIZE = 22, FAINT = '5B7069';

/** الأدلة على معيار فرعي، مجموعة حسب الورقة: رموز المؤشرات، ثم اسم الورقة، ثم رقم ملحقها في ملف الشواهد. */
function proof(pf: Portfolio, codes: string[]): Para[] {
  const by = new Map<Paper, { codes: string[]; annex: number }>();
  for (const c of codes) for (const e of pf.entries[c] ?? []) { const x = by.get(e.paper) ?? { codes: [], annex: e.annex }; x.codes.push(c); by.set(e.paper, x); }
  const out = [...by].map(([p, x]): Para => {
    const runs: Run[] = [{ t: x.codes.join('، '), size: 20, b: true, color: FAINT }, { t: ` ${paperName(p, true)}`, size: SIZE }], link = p.link.trim();
    if (x.annex) runs.push({ t: `، ملحق ${x.annex}`, size: SIZE });
    if (link) runs.push({ t: '، ', size: SIZE }, { t: 'افتح الرابط', url: link, size: SIZE });
    return { p: runs, after: 80 };
  });
  return out.length ? out : [{ p: '' }];
}

/** ملف أداة التقييم الذاتي. يضم الخبرات السابقة أيضًا، كل واحدة بلونها. */
export function selfBlocks(pf: Portfolio, marks: SelfMarks, exp: Exp, names: readonly string[]): Block[] {
  const w = pf.who, shown = EXPS.filter((e) => e.n <= exp);
  const level = (sub: string, v: Level): Cell => {
    const on = shown.filter((e) => markOf(marks, e.n, sub) === v), text = SELF[sub][v - 1];
    if (!on.length) return { c: { t: text, size: SIZE, color: FAINT } };
    return { fill: on[on.length - 1].fill, c: [{ p: { t: on.length === 3 ? 'الخبرات الثلاث' : `الخبرة ${on.map((e) => e.short).join(' و')}`, b: true, size: 20 }, after: 40 }, { p: { t: text, b: true, size: SIZE } }] };
  };
  const facts = ([['الاسم', w.name], ['الرقم الجامعي', w.number], ['الجامعة', w.uni], ['التخصص', w.subject], ['المدرسة', w.school], ['المشرف', w.supervisor]] as [string, string][]).filter(([, v]) => v.trim());
  const pairs = Array.from({ length: Math.ceil(facts.length / 2) }, (_, i) => facts.slice(i * 2, i * 2 + 2));
  const label = (t: string): Cell => ({ c: { t, b: true }, fill: 'EEF3F0' });
  const out: Block[] = [{ p: 'أداة التقييم الذاتي', style: 'Title' }, { p: `معايير المعلمين، ${EXPS[exp - 1].name}`, style: 'Subtitle', after: 200 }];
  if (pairs.length) out.push({ cols: [14, 36, 14, 36], table: pairs.map(([a, b]) => [label(a[0]), a[1], label(b?.[0] ?? ''), b?.[1] ?? '']) });
  out.push({ p: 'ظللتُ في كل صف المستوى الذي أرى أن أدائي وصل إليه، وذكرتُ الدليل عليه.', after: 60 });
  for (const s of STANDARDS) {
    out.push({ p: s.title, style: 'Heading1', before: 240 }, {
      cols: [15, 19, 19, 20, 27], head: true,
      table: [['المعيار', names[0], names[1], names[2], 'الدليل'], ...s.subStandards.map((b) => [
        { c: { t: `${b.code} ${b.title}`, b: true, size: SIZE } }, level(b.code, 1), level(b.code, 2), level(b.code, 3), { c: proof(pf, b.indicators.map((i) => i.code)) },
      ])],
    });
  }
  if (pf.annexes.length) out.push({ p: 'أرقام الملاحق هي نفسها في ملف الأدلة والشواهد.', style: 'Small' });
  return out;
}
