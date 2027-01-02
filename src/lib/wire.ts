import { ITEMS, ITEM_OF } from '../data/items';
import { CHANGES, GRADES, KIND } from '../data/papers';
import { autoText, paperName, textFor } from './compose';
import { Answer, NOTE_LIMIT, Paper, codesOf, expOf, today } from './model';
import type { Exp } from './self';

/** شكل الوثيقة المقبول في قاعدة البيانات الحالية (لم يتغير عن النسخة السابقة). */
export interface Row {
  indicatorCode: string;
  title: string;
  type: string;
  experience: number;
  date: string;
  link: string;
  artifactCode: string;
  reflection: string;
  mentorFeedback: string;
}

const MARK = 'm3';
export const TEXT_LIMIT = 480;
const OLD_TYPES = ['lesson_plan', 'student_work', 'observation', 'assessment_tool', 'video_link', 'document', 'reflection', 'stakeholder'];
const cut = (s: string, n: number): string => [...s].slice(0, n).join('');
/** البنود الـ26 حرفًا حرفًا، لأن خانة الوثيقة قصيرة. الشرطة: اختار صاحبه ألا يثبت شيئًا. */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const packRows = (rows?: string[]): string => (!rows ? '' : rows.length ? ITEMS.flatMap((x, i) => (rows.includes(x.id) ? [LETTERS[i]] : [])).join('') : '-');
/** شاهد من النسخة السابقة رُبط ببنود النموذج: تُكتب البنود بعد رمزه القديم، ولا يتغير شيء آخر فيه. */
const OLD_ROWS = ' #r:';
const openRows = (s: string | undefined): string[] | undefined => (!s ? undefined : s === '-' ? [] : [...s].flatMap((c) => { const x = ITEMS[LETTERS.indexOf(c)]; return x ? [x.id] : []; }));
/** وصف الدليل: سطر أول في نص الورقة، أو سطر أخير بعد نص الشاهد القديم كما هو. */
const OLD_NOTE = '\n#n: ';
const noteOf = (p: Paper): string => cut((p.note ?? '').replace(/\s+/g, ' ').trim(), NOTE_LIMIT);
const texts = (p: Paper): string => codesOf(p).map((c) => `[${c}] ${cut(textFor(p, c).replace(/\s*\n+\s*/g, ' '), TEXT_LIMIT)}`).join('\n');
/** هل يتسع الحساب لوصف بجانب ما في الورقة؟ إن لم يتسع لا نعرض الخانة، فلا يُقطع نص. */
export const roomForNote = (p: Paper): boolean => (p.kind === 'old' ? [...(p.old?.text.trim() || '-')].length + NOTE_LIMIT + OLD_NOTE.length <= 2000 : [...texts(p)].length + NOTE_LIMIT + 5 <= 3000);
const dateOf = (p: Paper): string => (/^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : today(new Date(p.made)));

export function toRow(p: Paper): Row {
  if (p.kind === 'old') {
    const o = p.old!;
    return {
      indicatorCode: o.code, title: cut(o.title.trim() || 'شاهد', 200), type: OLD_TYPES.includes(o.type) ? o.type : 'document',
      experience: o.exp >= 1 && o.exp <= 3 ? o.exp : 1, date: dateOf(p), link: cut(p.link.trim(), 1000),
      artifactCode: p.rows ? `${cut(o.art.trim() || o.code, 88)}${OLD_ROWS}${packRows(p.rows)}` : cut(o.art.trim() || o.code, 120), reflection: cut(o.text.trim() || '-', 2000) + (noteOf(p) && roomForNote(p) ? OLD_NOTE + noteOf(p) : ''), mentorFeedback: cut(o.feedback.trim(), 1000),
    };
  }
  const kind = KIND[p.kind];
  const picks = kind.questions.map((q) => {
    const a = p.a[q.code];
    if (!a) return '';
    if (a.no) return '-';
    const custom = (a.text?.trim() && a.text.trim() !== autoText(p, q, a)) || a.own?.trim();
    return a.p.slice().sort().join('') + (custom ? '*' : '');
  });
  const art = [MARK, p.kind, GRADES.indexOf(p.grade), p.done ? 1 : 0, p.at.toString(36), p.made.toString(36), picks.join('.'), p.change.slice().sort().join(''), p.photos.length + (p.away ?? 0), ...(p.rows ? [packRows(p.rows)] : [])].join('|');
  const note = noteOf(p), body = [...([note && roomForNote(p) ? `[n] ${note}` : '', texts(p)].filter(Boolean).join('\n') || '-')];
  return {
    indicatorCode: codesOf(p)[0] ?? p.rows?.find((r) => ITEM_OF[r]) ?? kind.questions[0].code, title: cut(paperName(p, true), 200), type: kind.type, experience: expOf(p),
    date: dateOf(p), link: cut(p.link.trim(), 1000), artifactCode: art,
    reflection: body.slice(0, 2000).join(''), mentorFeedback: body.slice(2000, 3000).join(''),
  };
}

export function fromRow(id: string, r: Row, serverAt: number, createdAt: number, clientAt?: number): Paper {
  const parts = r.artifactCode.split('|');
  const kind = parts[0] === MARK ? KIND[parts[1]] : undefined;
  const at = Math.max(1, clientAt || serverAt || 1);
  if (!kind || parts.length < 9) {
    const m = / #r:([a-z]+|-)$/.exec(r.artifactCode), cutAt = r.reflection.lastIndexOf(OLD_NOTE), note = cutAt < 0 ? '' : r.reflection.slice(cutAt + OLD_NOTE.length).trim();
    return {
      id, kind: 'old', topic: '', grade: '', date: r.date, link: r.link, photos: [], a: {}, change: [], done: true, made: createdAt || at, at, ...(m ? { rows: openRows(m[1]) } : {}), ...(note ? { note } : {}),
      old: { code: r.indicatorCode, title: r.title, type: r.type, exp: r.experience, art: m ? r.artifactCode.slice(0, m.index) : r.artifactCode, text: note ? r.reflection.slice(0, cutAt) : r.reflection, feedback: r.mentorFeedback },
    };
  }
  const head = `${kind.doc}: `, rows = openRows(parts[9]);
  const p: Paper = {
    id, kind: kind.id, topic: r.title.startsWith(head) ? r.title.slice(head.length) : '', ...(r.title.startsWith(head) || r.title === kind.doc ? {} : { name: r.title }),
    ...(r.experience === 2 || r.experience === 3 ? { exp: r.experience as Exp } : {}), ...(rows ? { rows } : {}), grade: GRADES[Number(parts[2])] ?? '', date: r.date, link: r.link,
    photos: [], away: Number(parts[8]) || undefined, a: {}, change: [...parts[7]].filter((c) => kind.change && CHANGES[kind.change].some((o) => o.k === c)),
    done: parts[3] === '1', made: parseInt(parts[5], 36) || createdAt || at, at: Math.max(parseInt(parts[4], 36) || 0, clientAt ?? 0) || at,
  };
  const said: Record<string, string> = {};
  for (const line of (r.reflection + r.mentorFeedback).split('\n')) {
    const m = line.match(/^\[(\d+\.\d+\.\d+)\] (.*)$/);
    if (m) said[m[1]] = m[2]; else if (line.startsWith('[n] ') && !p.note) p.note = line.slice(4);
  }
  const picks = parts[6].split('.');
  kind.questions.forEach((q, i) => {
    const raw = picks[i] ?? '';
    if (!raw) return;
    if (raw === '-') { p.a[q.code] = { p: [], no: true }; return; }
    const a: Answer = { p: [...raw.replace('*', '')].filter((k) => q.options.some((o) => o.k === k)) };
    p.a[q.code] = a;
    const t = said[q.code];
    if (t && (raw.endsWith('*') || t !== autoText(p, q, a))) a.text = t;
  });
  return p;
}
