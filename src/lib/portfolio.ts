import { CHANGES, KIND } from '../data/papers';
import { STANDARDS } from '../data/standards';
import { joinOptions, paperName, textFor } from './compose';
import type { Block, Run } from './docx';
import { Box, Paper, Who, codesOf, hasContent, isAnswered, papersOf } from './model';

export interface Entry { paper: Paper; text: string; annex: number }
export interface Portfolio {
  who: Who;
  /** الأوراق التي لها صور، بترتيب الملاحق. */
  annexes: { no: number; paper: Paper }[];
  entries: Record<string, Entry[]>;
  covered: number;
  papers: Paper[];
}

/** has: الصور الموجودة فعلًا على هذا الجهاز. */
export function collect(box: Box, has?: Set<string>): Portfolio {
  const papers = papersOf(box).filter((p) => hasContent(p) && codesOf(p).length > 0);
  const order = (p: Paper) => (p.kind === 'old' ? 100 : Object.keys(KIND).indexOf(p.kind));
  papers.sort((a, b) => order(a) - order(b) || a.made - b.made);
  const annexes = papers.filter((p) => p.photos.some((id) => !has || has.has(id))).map((paper, i) => ({ no: i + 1, paper }));
  const entries: Record<string, Entry[]> = {};
  for (const paper of papers) for (const c of codesOf(paper)) (entries[c] ??= []).push({ paper, text: textFor(paper, c), annex: annexes.find((a) => a.paper === paper)?.no ?? 0 });
  return { who: box.who, annexes, entries, covered: Object.keys(entries).length, papers };
}

const forGrade = (g: string): string => (!g ? '' : g === 'رياض الأطفال' ? 'لرياض الأطفال' : `للصف ${g}`);
const where = (p: Paper, w: Who): string => (p.kind === 'old' ? '' : forGrade(p.grade || w.grade));

const PICKS: Record<number, string[]> = {
  1: ['1.4.2', '1.1.2', '1.2.1', '1.3.3', '1.2.3', '1.1.1'],
  2: ['2.1.1', '2.4.2', '2.4.3', '2.2.6', '2.3.1', '2.2.4'],
  3: ['3.1.1', '3.1.6', '3.2.4', '3.2.1', '3.2.2', '3.1.2'],
};
/** أول جملة اختارها الطالب لمؤشر، بلا نقطة، لتدخل في البيان الختامي. */
function firstClaim(p: Paper, code: string): string {
  if (p.kind === 'old') return '';
  const q = KIND[p.kind].questions.find((x) => x.code === code), a = p.a[code];
  if (!q || !isAnswered(a) || a.text?.trim() || !a.p.length) return '';
  const opt = q.options.find((o) => a.p.includes(o.k));
  return opt ? joinOptions([opt], [opt.k]) : '';
}

/** البيان الختامي: فقرات قصيرة من إجابات الطالب نفسها. */
export function statement(pf: Portfolio): string[] {
  const { who, papers } = pf, mine = papers.filter((p) => p.kind !== 'old');
  const taught = who.subject && who.subject !== 'معلم الصف' ? ` في تدريس ${who.subject}${who.grade ? ` ${forGrade(who.grade)}` : ''}` : who.grade ? ` في ${who.grade === 'رياض الأطفال' ? who.grade : `الصف ${who.grade}`}` : '';
  const out = [`يجمع هذا الملف شواهد من عملي${taught}، وهي مرتبة على ${pf.covered} من مؤشرات معايير المعلمين الـ38.`];
  const intro: Record<number, string> = { 1: 'في المعرفة المهنية', 2: 'وفي الممارسة المهنية', 3: 'وفي أخلاقيات المهنة' };
  for (const s of [1, 2, 3]) {
    const claims = PICKS[s].flatMap((c) => { const t = mine.map((p) => firstClaim(p, c)).find(Boolean); return t ? [t] : []; }).slice(0, 3);
    if (claims.length) out.push(`${intro[s]}، ${claims.join('، و')}.`);
  }
  const seen = new Set<string>();
  for (const p of mine) if (p.kind !== 'old') { const k = KIND[p.kind].change; if (k) for (const c of CHANGES[k]) if (c.k !== 'z' && p.change.includes(c.k)) seen.add(c.text); }
  if (seen.size) out.push(`ومن أوضح ما لاحظتُه على الطلبة أن ${[...seen].slice(0, 3).join('، وأن ')}.`);
  return out.map((t, i) => (i === 1 ? t.replace(/^و/, '') : t));
}

/** محتوى ملف Word كاملًا. الصور تُقرأ من الجهاز عند التنزيل. */
export async function portfolioBlocks(pf: Portfolio, photo: (id: string) => Promise<{ data: ArrayBuffer; w: number; h: number } | undefined>): Promise<Block[]> {
  const w = pf.who, out: Block[] = [];
  const cover: [string, string][] = [
    ['الاسم', w.name], ['الرقم الجامعي', w.number], ['الجامعة', w.uni], ['البرنامج', w.track === 'in_service' ? 'الدبلوم المهني (أثناء الخدمة)' : w.track ? 'الدبلوم العالي (قبل الخدمة)' : ''],
    ['التخصص', w.subject], ['المدرسة', w.school], ['المشرف', w.supervisor], ['العام الدراسي', w.year],
  ];
  out.push({ p: 'ملف الأدلة والشواهد', style: 'Title', before: 2600 }, { p: 'على تحقيق معايير المعلمين', style: 'Subtitle' });
  const filled = cover.filter(([, v]) => v.trim());
  if (filled.length) out.push({ cols: [30, 70], table: filled.map(([k, v]) => [{ c: { t: k, b: true }, fill: 'EEF3F0' }, v]) });
  out.push('page');

  out.push({ p: 'جدول ربط المؤشرات بالشواهد', style: 'Heading1', before: 0 });
  const rows = STANDARDS.flatMap((s) => s.subStandards.flatMap((b) => b.indicators)).filter((i) => pf.entries[i.code]);
  out.push({
    cols: [13, 43, 32, 12], head: true,
    table: [['المؤشر', 'نصه', 'الشاهد', 'الملحق'], ...rows.map((i) => [
      { c: { t: i.code, to: `i_${i.code.replace(/\./g, '_')}` } }, i.text, pf.entries[i.code].map((e) => paperName(e.paper, true)).join('؛ '), pf.entries[i.code].map((e) => e.annex).filter(Boolean).join('، '),
    ])],
  });

  for (const s of STANDARDS) {
    const subs = s.subStandards.filter((b) => b.indicators.some((i) => pf.entries[i.code]));
    if (!subs.length) continue;
    out.push({ p: s.title, style: 'Heading1' });
    for (const b of subs) {
      out.push({ p: `${b.code} ${b.title}`, style: 'Heading2' });
      for (const i of b.indicators) {
        const list = pf.entries[i.code];
        if (!list) continue;
        out.push({ p: `${i.code} ${i.text}`, style: 'Heading3', id: `i_${i.code.replace(/\./g, '_')}` });
        for (const e of list) {
          for (const line of e.text.split(/\n+/).filter((x) => x.trim())) out.push({ p: line });
          if (e.paper.kind === 'old' && e.paper.old?.feedback.trim()) out.push({ p: [{ t: 'ملاحظة المشرف: ', b: true }, { t: e.paper.old.feedback.trim() }] });
          const runs: Run[] = [{ t: 'الشاهد: ', b: true }, { t: [paperName(e.paper, true), where(e.paper, w)].filter(Boolean).join('، ') }];
          if (e.annex) runs.push({ t: '، ' }, { t: `ملحق ${e.annex}`, to: `m_${e.annex}` });
          if (e.paper.link.trim()) runs.push({ t: '، ' }, { t: 'افتح الرابط', url: e.paper.link.trim() });
          out.push({ p: runs, after: 200 });
        }
      }
    }
  }

  out.push({ p: 'البيان الختامي', style: 'Heading1' }, ...statement(pf).map((p): Block => ({ p })));

  if (pf.annexes.length) {
    out.push('page', { p: 'الملاحق', style: 'Heading1', before: 0 });
    let room = 0, first = true;
    for (const a of pf.annexes) {
      const pics = (await Promise.all(a.paper.photos.map((id) => photo(id).catch(() => undefined)))).filter((x) => !!x);
      pics.forEach((pic, n) => {
        const tall = pic.h > pic.w * 1.05, need = tall ? 2 : 1;
        if (!first && room < need) { out.push('page'); room = 2; } else if (first) room = 2;
        out.push({ p: `ملحق ${a.no}: ${paperName(a.paper, true)}${pics.length > 1 ? ` (${n + 1} من ${pics.length})` : ''}`, style: 'Caption', ...(n === 0 ? { id: `m_${a.no}` } : {}) });
        out.push({ jpeg: pic.data, w: pic.w, h: pic.h, alt: paperName(a.paper, true), maxH: first ? (tall ? 19 : 9.5) : tall ? 21 : 10 });
        room -= need; first = false;
      });
    }
  }
  return out;
}

