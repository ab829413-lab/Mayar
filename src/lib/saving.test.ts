import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAPERS } from '../data/papers';
import { textFor } from './compose';
import { mergeBoxes, mergeCloud, pendingOf, removePaper, restoreBox } from './merge';
import { Box, Paper, emptyBox, emptyWho, newPaper } from './model';
import { importOld, OLD_KEYS } from './oldversion';
import { SelfMarks, cleanSelf, isComplete, oldMarks, SUBS } from './self';
import { fromRow, toRow } from './wire';

const mk = (id: string, at: number, topic = id, more: Partial<Paper> = {}): Paper => ({ ...newPaper('lesson', { ...emptyWho(), grade: 'الرابع' }), id, at, made: 1, topic, a: { '2.1.1': { p: ['a'] } }, ...more });
const box = (papers: Paper[], more: Partial<Box> = {}): Box => ({ ...emptyBox(), started: true, papers: Object.fromEntries(papers.map((p) => [p.id, p])), ...more });
const cloud = (papers: Paper[], gone: Record<string, number> = {}) => ({ papers: Object.fromEntries(papers.map((p) => [p.id, p])), gone, who: null });
const topics = (b: Box) => Object.values(b.papers).map((p) => p.topic).sort();

test('تبويبان: لا تضيع إضافة أي منهما', () => {
  const m = mergeBoxes(box([mk('a', 5), mk('b', 6)]), box([mk('a', 9, 'a2'), mk('c', 7)]));
  assert.deepEqual(topics(m), ['a2', 'b', 'c']);
});

test('ما لم يصل إلى الحساب لا يُحذف أبدًا', () => {
  assert.deepEqual(topics(mergeCloud(box([mk('a', 5)]), cloud([]), true)), ['a']);
  const wiped = mergeCloud(box([mk('a', 5)], { synced: { a: 5 } }), cloud([]), true); // اختفت من الحساب دون سجل حذف
  assert.deepEqual(topics(wiped), ['a']);
  assert.equal(pendingOf(wiped).put.length, 1);
});

test('تعديلان على هاتفين: الأحدث يبقى والأقدم في السلة', () => {
  const m = mergeCloud(box([mk('a', 20, 'هنا')], { synced: { a: 10 } }), cloud([mk('a', 30, 'هناك')]), true);
  assert.deepEqual(topics(m), ['هناك']);
  assert.deepEqual(m.older.map((p) => p.topic), ['هنا']);
  const n = mergeCloud(box([mk('a', 40, 'هنا')], { synced: { a: 10 } }), cloud([mk('a', 30, 'هناك')]), true);
  assert.deepEqual(topics(n), ['هنا']);
  assert.deepEqual(n.older.map((p) => p.topic), ['هناك']);
  assert.equal(pendingOf(n).put.length, 1);
});

test('الحذف ينتقل، إلا إذا عُدلت الورقة بعده', () => {
  const gone = mergeCloud(box([mk('a', 5)], { synced: { a: 5 } }), cloud([], { a: 9 }), true);
  assert.deepEqual(topics(gone), []);
  assert.equal(gone.older.length, 1);
  const kept = mergeCloud(box([mk('a', 12)], { synced: { a: 5 } }), cloud([], { a: 9 }), true);
  assert.deepEqual(topics(kept), ['a']);
  assert.equal(pendingOf(kept).put.length, 1);
});

test('ورقة عادت من نسخة محفوظة لا يحذفها سجل حذف قديم', () => {
  const full = box([mk('a', 5)], { synced: { a: 5 } }), deleted = removePaper(full, 'a');
  assert.deepEqual(pendingOf(deleted).drop, ['a']);
  const r = restoreBox(deleted, full);
  assert.equal(r.added, 1);
  assert.deepEqual(topics(mergeCloud(r.box, cloud([], { a: deleted.gone.a }), true)), ['a']);
});

test('نسخة محفوظة قديمة لا تمسح ما هو أحدث منها', () => {
  const r = restoreBox(box([mk('a', 50, 'جديد'), mk('b', 9)]), box([mk('a', 5, 'قديم'), mk('c', 5)]));
  assert.deepEqual(topics(r.box), ['b', 'c', 'جديد']);
  assert.deepEqual(r.box.older.map((p) => p.topic), ['قديم']);
});

test('كل ورقة ترجع من قاعدة البيانات كما ذهبت', () => {
  for (const k of PAPERS) {
    const p: Paper = { ...newPaper(k.id, { ...emptyWho(), grade: 'السابع' }), topic: 'عنوان: فيه نقطتان | وخط', link: 'https://x.co/a', done: true, change: k.change ? ['a', 'c'] : [], photos: ['f1', 'f2'] };
    k.questions.forEach((q, i) => { p.a[q.code] = i === 1 ? { p: [], no: true } : i === 2 ? { p: ['a'], text: 'نص كتبته بيدي.' } : { p: [q.options[0].k, q.options[1].k], ...(i === 3 ? { own: 'كلمات من عندي' } : {}) }; });
    const row = toRow(p);
    assert.ok(row.title.length <= 200 && row.artifactCode.length <= 120 && [...row.reflection].length >= 1 && [...row.reflection].length <= 2000 && [...row.mentorFeedback].length <= 1000);
    const q = fromRow(p.id, row, 1, 1);
    assert.deepEqual([q.kind, q.topic, q.grade, q.link, q.done, q.at, q.made, q.away, q.change], [p.kind, p.topic, p.grade, p.link, true, p.at, p.made, 2, p.change]);
    for (const x of k.questions) { assert.equal(textFor(q, x.code), textFor(p, x.code)); assert.equal(!!q.a[x.code]?.no, !!p.a[x.code]?.no); }
  }
});

test('أطول نص مسموح يبقى ضمن حدود قاعدة البيانات', () => {
  const k = PAPERS[0], p = { ...newPaper(k.id, emptyWho()), topic: 'ط'.repeat(300) };
  for (const q of k.questions) p.a[q.code] = { p: q.options.map((o) => o.k), text: 'ن'.repeat(480) };
  const row = toRow(p), back = fromRow('x', row, 1, 1);
  assert.ok([...row.title].length <= 200 && [...row.reflection].length <= 2000 && [...row.mentorFeedback].length <= 1000);
  for (const q of k.questions) assert.equal(textFor(back, q.code), 'ن'.repeat(480));
});

test('شواهد النسخة السابقة تنتقل كما هي، وبلا بيانات النموذج التجريبي', () => {
  const ev = (id: string, code: string, at = 7) => ({ id, indicatorCode: code, title: `ع${id}`, type: 'document', experience: 2, date: '2026-12-01', link: 'https://x.co', artifactCode: 'c', reflection: `نص ${id}`, mentorFeedback: 'م', createdAtMs: 3, updatedAt: at });
  const main = { schemaVersion: 2, profile: { name: 'سارة', track: 'in_service', specialty: 'العلوم', institution: 'جامعة مؤتة', cohort: '2026', onboarded: true }, records: { '1.1.1': { mastery: 'none', evidences: [ev('e1', '1.1.1'), ev('demo-1', '1.1.1')] }, '2.1.1': { mastery: 'none', evidences: [ev('e2', '2.1.1', 7)] } }, deletedEvidences: { e2: { id: 'e2', indicatorCode: '2.1.1', deletedAt: 9 } } };
  const spare = { state: { profile: {}, records: { '3.1.1': { evidences: [ev('e7', '3.1.1')] }, '1.1.1': { evidences: [ev('e1', '1.1.1')] } } } };
  const b = importOld((k) => (k === OLD_KEYS.main ? JSON.stringify(main) : k === OLD_KEYS.recovery ? JSON.stringify(spare) : null))!;
  assert.deepEqual(Object.keys(b.papers), ['e1']);
  assert.deepEqual(b.papers.e1.old, { code: '1.1.1', title: 'عe1', type: 'document', exp: 2, art: 'c', text: 'نص e1', feedback: 'م' });
  assert.deepEqual(b.older.map((p) => p.id), ['e7']);
  assert.deepEqual([b.who.name, b.who.subject, b.who.uni, b.who.track], ['سارة', 'العلوم', 'جامعة مؤتة', 'in_service']);
  const row = toRow(b.papers.e1);
  assert.deepEqual([row.indicatorCode, row.title, row.reflection, row.mentorFeedback, row.experience, row.artifactCode, row.date], ['1.1.1', 'عe1', 'نص e1', 'م', 2, 'c', '2026-12-01']);
  assert.equal(importOld(() => null), null);
  assert.equal(importOld(() => '{تالف'), null);
});

test('التقييم الذاتي: الأحدث يبقى، ولا يضيع عند الجمع أو إرجاع نسخة', () => {
  const a: SelfMarks = { '1/2.1': { v: 1, at: 5 }, '1/2.2': { v: 2, at: 9 } }, b: SelfMarks = { '1/2.1': { v: 3, at: 8 }, '2/2.1': { v: 2, at: 3 } };
  const want = { '1/2.1': { v: 3, at: 8 }, '1/2.2': { v: 2, at: 9 }, '2/2.1': { v: 2, at: 3 } };
  assert.deepEqual(mergeBoxes(box([], { self: a }), box([], { self: b })).self, want);
  assert.deepEqual(restoreBox(box([], { self: a }), box([], { self: b })).box.self, want);
  assert.deepEqual(mergeCloud(box([mk('a', 5)], { self: a }), cloud([]), true).self, a);
  assert.deepEqual(removePaper(box([mk('a', 5)], { self: a }), 'a').self, a);
});

test('التقييم الذاتي: لا يُقرأ إلا الصحيح، واختيارات النسخة السابقة تصير تذكيرًا', () => {
  assert.deepEqual(cleanSelf({ '1/2.1': { v: 2, at: 4 }, '1/9.9': { v: 2, at: 4 }, '4/2.1': { v: 2, at: 4 }, '2/2.1': { v: 7, at: 4 }, '3/2.1': null }), { '1/2.1': { v: 2, at: 4 } });
  assert.deepEqual(cleanSelf(undefined), {});
  assert.equal(isComplete(Object.fromEntries(SUBS.map((s) => [`2/${s.code}`, { v: 1 as const, at: 1 }])), 2), true);
  assert.deepEqual(oldMarks({ '2.1.1': 'working_at', '2.1.2': 'working_towards', '2.1.3': 'exceeding', '1.4.1': 'none' }), { '0/2.1': { v: 2, at: 1 } });
  const raw = JSON.stringify({ profile: { onboarded: true, name: 'سارة' }, records: { '2.1.1': { mastery: 'exceeding', evidences: [] } } });
  assert.deepEqual(importOld((k) => (k === OLD_KEYS.main ? raw : null))!.self, { '0/2.1': { v: 3, at: 1 } });
});
