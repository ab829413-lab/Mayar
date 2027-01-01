import { Box, OldEvidence, Paper, Who, emptyBox } from './model';
import { addOlder } from './merge';
import { oldMarks } from './self';

// مفاتيح النسخة السابقة. نقرؤها فقط ولا نغيّرها ولا نحذفها أبدًا.
export const OLD_KEYS = { main: 'miyar_portfolio_v1', last: 'miyar_portfolio_last_good_v1', recovery: 'miyar_portfolio_recovery_v1' } as const;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const parse = (raw: string | null): Obj | null => { try { const v: unknown = JSON.parse(raw ?? ''); return isObj(v) ? v : null; } catch { return null; } };

function evidencesOf(state: Obj | null): Paper[] {
  if (!state || !isObj(state.records)) return [];
  const dead = isObj(state.deletedEvidences) ? state.deletedEvidences : {};
  const out: Paper[] = [];
  for (const [code, rec] of Object.entries(state.records)) {
    if (!isObj(rec) || !Array.isArray(rec.evidences)) continue;
    for (const e of rec.evidences) {
      if (!isObj(e) || !str(e.id) || /^demo-\d+$/.test(str(e.id))) continue; // بيانات «النموذج التجريبي» ليست شواهد
      const at = num(e.updatedAt) || num(e.createdAtMs) || Date.parse(str(e.date)) || 1;
      const tomb = dead[str(e.id)];
      if (isObj(tomb) && num(tomb.deletedAt) >= at) continue;
      const old: OldEvidence = {
        code: str(e.indicatorCode) || code, title: str(e.title), type: str(e.type), exp: num(e.experience) || 1, art: str(e.artifactCode), text: str(e.reflection), feedback: str(e.mentorFeedback),
      };
      out.push({ id: str(e.id), kind: 'old', topic: '', grade: '', date: str(e.date), link: str(e.link), photos: [], a: {}, change: [], done: true, made: num(e.createdAtMs) || at, at, old });
    }
  }
  return out;
}

/** ينقل شواهد النسخة السابقة كما هي. ما بقي في نسخة الأمان القديمة فقط يُوضع في السلة ليعيده صاحبه إن أراد. */
export function importOld(get: (key: string) => string | null): Box | null {
  const main = parse(get(OLD_KEYS.main)) ?? parse(get(OLD_KEYS.last));
  const recovery = parse(get(OLD_KEYS.recovery));
  const papers = evidencesOf(main);
  const have = new Set(papers.map((p) => p.id));
  const spare = evidencesOf(recovery && isObj(recovery.state) ? recovery.state : null).filter((p) => !have.has(p.id));
  const profile = main && isObj(main.profile) ? main.profile : {};
  const onboarded = profile.onboarded === true;
  if (!papers.length && !spare.length && !onboarded) return null;
  const box = emptyBox();
  const who: Who = {
    ...box.who, name: str(profile.name).trim(), subject: str(profile.specialty).trim(), uni: str(profile.institution).trim(), year: str(profile.cohort).trim(),
    track: profile.track === 'in_service' ? 'in_service' : 'pre_service', at: 1,
  };
  const levels = Object.fromEntries(Object.entries(main && isObj(main.records) ? main.records : {}).flatMap(([c, r]) => (isObj(r) ? [[c, str(r.mastery)]] : [])));
  return { ...box, who, papers: Object.fromEntries(papers.map((p) => [p.id, p])), older: addOlder([], ...spare), self: oldMarks(levels) };
}
