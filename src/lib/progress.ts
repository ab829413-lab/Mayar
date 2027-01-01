import { KIND, PAPERS, PaperKind } from '../data/papers';
import { Box, Paper, codesOf, hasContent, papersOf } from './model';

export type RowState = 'done' | 'covered' | 'open' | 'new';
export interface Row {
  kind: PaperKind;
  state: RowState;
  papers: Paper[];
  /** المؤشرات الناقصة من هذه الورقة. */
  missing: string[];
  needsPhoto: boolean;
}

export function rowsOf(b: Box): Row[] {
  const all = papersOf(b);
  const old = new Set(all.filter((p) => p.kind === 'old').flatMap(codesOf));
  return PAPERS.map((kind) => {
    const papers = all.filter((p) => p.kind === kind.id && hasContent(p));
    const mine = new Set(papers.flatMap(codesOf));
    const missing = kind.questions.map((q) => q.code).filter((c) => !mine.has(c) && !old.has(c));
    const finished = papers.filter((p) => p.done);
    const state: RowState = finished.length ? 'done' : papers.length ? 'open' : missing.length === 0 ? 'covered' : 'new';
    return { kind, state, papers, missing, needsPhoto: finished.some((p) => !p.photos.length && !p.link && !p.away) };
  });
}

/** الورقة التالية: أولًا ما بدأه ولم يكمله، ثم أول ورقة جديدة، وما نزّل نموذجه يأتي أخيرًا لأنه يحتاج وقتًا في الصف. */
export function nextRow(rows: Row[], forms: Record<string, number> = {}): Row | undefined {
  const fresh = rows.filter((r) => r.state === 'new');
  return rows.find((r) => r.state === 'open') ?? fresh.find((r) => !forms[r.kind.id]) ?? fresh[0];
}

export const isDone = (r: Row): boolean => r.state === 'done' || r.state === 'covered';

export const tipFor = (code: string): { kind: PaperKind; tip: string } | undefined => {
  for (const kind of Object.values(KIND)) {
    const q = kind.questions.find((x) => x.code === code);
    if (q) return { kind, tip: q.tip };
  }
  return undefined;
};
