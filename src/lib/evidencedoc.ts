import { ITEMS } from '../data/items';
import { EXPS, LEVEL_NAMES } from '../data/self';
import { STANDARDS } from '../data/standards';
import { paperName } from './compose';
import type { Block, Para, Run } from './docx';
import { linkProblem } from './env';
import { byItem, expsFor } from './items';
import type { Box, Paper } from './model';
import { levelOf } from './self';

const SIZE = 21;
const line = (p: Paper): Para[] => { const t: Run = { t: paperName(p, true), size: SIZE }, url = linkProblem(p.link) ? '' : p.link.trim(); return [{ p: url ? { ...t, url } : t, after: p.note?.trim() ? 0 : 60 }, ...(p.note?.trim() ? [{ p: { t: p.note.trim(), size: 19, color: '5B7069' }, after: 60 } as Para] : [])]; };

/** جدول بالأدلة وروابطها، لمن لم نتعرف على نموذجه أو لا نموذج عنده. */
export function evidenceBlocks(box: Box): Block[] {
  const exps = expsFor(box), lists = exps.map((e) => byItem(box, e)), w = box.who;
  const out: Block[] = [{ p: 'جدول الأدلة', style: 'Heading1', before: 0 }];
  const who = [w.name, w.number, w.supervisor && `المدرّس: ${w.supervisor}`].filter((x) => x.trim()).join('، ');
  if (who) out.push({ p: who, after: 200 });
  for (const s of STANDARDS) {
    out.push({ p: s.shortTitle, style: 'Heading2' });
    out.push({
      cols: [24, ...exps.map(() => 76 / exps.length)], head: true, split: true,
      table: [['البند', ...exps.map((e) => EXPS[e - 1].name)], ...ITEMS.filter((x) => x.id[0] === String(s.id)).map((x) => [
        { c: [{ p: { t: x.name, size: SIZE, b: true }, after: 0 }, { p: { t: [...x.codes].sort().join('، '), size: 18, color: '5B7069' }, after: 0 }] },
        ...exps.map((e, i) => { const v = levelOf(box.self, e, x.id), list = (lists[i][x.id] ?? []).flatMap(line); return { c: [...list, ...(v ? [{ p: { t: `المستوى: ${LEVEL_NAMES.b[v - 1]}`, size: 18, color: '5B7069' }, after: 0 } as Para] : []), ...(list.length || v ? [] : [{ p: '' } as Para])] }; }),
      ])],
    });
  }
  return out;
}
