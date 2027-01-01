import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SELF } from '../data/self';
import { CHANGES, PAPERS } from '../data/papers';
import { formOf } from '../data/forms';
import { ALL_INDICATORS } from '../data/standards';
import { autoText, togglePick } from './compose';
import { newPaper, emptyWho, Paper } from './model';
import { SUBS } from './self';

const paper = (kind: Paper['kind'], change: string[] = []): Paper => ({ ...newPaper(kind as never, emptyWho()), change });

test('15 ورقة تغطي المؤشرات الـ38، وكل مؤشر له سؤال واحد', () => {
  const codes = PAPERS.flatMap((p) => p.questions.map((q) => q.code));
  assert.equal(PAPERS.length, 15);
  assert.equal(codes.length, 38);
  assert.deepEqual([...codes].sort(), ALL_INDICATORS.map((i) => i.code).sort());
});

test('كل تركيبة إجابات تعطي نصًا سليمًا', () => {
  for (const k of PAPERS) for (const q of k.questions) {
    const keys = q.options.map((o) => o.k);
    assert.equal(new Set(keys).size, keys.length, `${q.code} حروف مكررة`);
    for (let m = 1; m < 1 << keys.length; m++) {
      const picks = keys.filter((_, i) => (m >> i) & 1), t = autoText(paper(k.id, k.change ? ['a', 'b'] : []), q, { p: picks });
      assert.match(t, /\.$/, `${q.code} ${picks}`);
      assert.doesNotMatch(t, /\s{2,}|،\s*،|\.\.|، و\s|undefined|\s[.،]/, `${q.code} ${picks}: ${t}`);
    }
  }
});

test('لا يُكتب شيء لم يقله الطالب', () => {
  const k = PAPERS[0], q = k.questions[0];
  assert.equal(autoText(paper(k.id), q, undefined), '');
  assert.equal(autoText(paper(k.id), q, { p: [], no: true }), '');
  assert.doesNotMatch(autoText(paper(k.id), q, { p: ['a'] }), /لاحظتُ/);
  assert.match(autoText(paper(k.id, ['z']), q, { p: ['a'] }), /ما زلتُ أتابع/);
});

test('الإجابات المتناقضة لا تجتمع', () => {
  const q = PAPERS.find((p) => p.id === 'attendance')!.questions[0];
  assert.deepEqual(togglePick(q.options, ['a', 'c'], 'b'), ['c', 'b']);
  assert.deepEqual(togglePick(CHANGES.learning, ['a', 'b'], 'z'), ['z']);
  assert.deepEqual(togglePick(CHANGES.learning, ['z'], 'a'), ['a']);
});

test('لكل ورقة نموذج جاهز باسم صالح', () => {
  for (const k of PAPERS) { const f = formOf(k.id, { name: 'س', subject: 'العلوم', grade: 'الرابع', topic: 'درس', uni: '', school: '' }); assert.ok(f.blocks.length > 0); assert.doesNotMatch(f.file, /[\\/:*?"<>|]/); }
});

test('أداة التقييم الذاتي: ثلاث جمل مختلفة لكل معيار فرعي، بصيغة المتكلم وقصيرة', () => {
  assert.deepEqual(SUBS.map((x) => x.code), Object.keys(SELF));
  assert.equal(SUBS.length, 10);
  assert.equal(SUBS.flatMap((x) => x.codes).length, 38);
  const all = Object.values(SELF).flat();
  assert.equal(new Set(all).size, 30);
  for (const t of all) { assert.ok(/^(أ|صفي)/.test(t) && t.endsWith('.') && !/\s{2}/.test(t), t); assert.ok([...t].length <= 75, t); }
});
