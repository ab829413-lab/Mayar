import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EV, ITEMS } from '../data/items';
import { PAPERS } from '../data/papers';
import { fromAddressBar, isOneDrive, linkProblem } from './env';
import { fileNameOf, folderOf, foldersZip, safeName } from './folders';
import { newEvidence, sessionText, wanted } from './items';
import { sameFace } from './merge';
import { NOTE_LIMIT, Paper, emptyBox, newPaper } from './model';
import { imagesPdf } from './pdf';
import { readBox } from './store';
import { TEXT_LIMIT, fromRow, roomForNote, toRow } from './wire';

import { readZip, unpack } from './zip';

const box = () => { const b = emptyBox(); b.who.name = 'سارة'; b.who.track = 'in_service'; return b; };
const put = (b: ReturnType<typeof box>, ...list: Paper[]) => { for (const p of list) b.papers[p.id] = p; return b; };
const make = (name: string, rows: string[], more: Partial<Paper> = {}): Paper => ({ ...newEvidence(EV.plan, box(), 1), name, rows, done: true, ...more });
const back = (p: Paper) => fromRow(p.id, toRow(p), 1, p.made, p.at);

test('وصف الدليل يُحفظ في الحساب ويعود كما كُتب', () => {
  for (const note of ['في الصفحة 2، السؤال الثالث', '[1.1.1] نص يشبه رمزًا', '#n: غريب | رمز', 'ن'.repeat(NOTE_LIMIT)]) {
    const p = make('خطة: الكسور', ['1.1.1'], { note }), r = toRow(p), q = back(p);
    assert.equal(q.note, note);
    assert.ok(sameFace(p, q));
    assert.ok(r.reflection.length >= 1 && r.reflection.length <= 2000 && r.mentorFeedback.length <= 1000 && r.artifactCode.length <= 120);
  }
  assert.equal(back(make('بلا وصف', ['1.1.1'])).note, undefined);
  assert.equal(back(make('سطران', ['1.1.1'], { note: 'أول\n ثانٍ ' })).note, 'أول ثانٍ');
});

test('الوصف لا يقطع نصًا كتبه صاحبه في أي نوع ورقة', () => {
  for (const k of PAPERS) {
    const p: Paper = { ...newPaper(k.id, box().who), topic: 'عنوان', done: true, rows: ['1.1.1'], note: 'و'.repeat(NOTE_LIMIT) };
    for (const q of k.questions) p.a[q.code] = { p: [q.options[0].k], text: 'ك'.repeat(TEXT_LIMIT) };
    const q = back(p);
    for (const x of k.questions) assert.equal(q.a[x.code].text, p.a[x.code].text, `${k.id} ${x.code}`);
    assert.equal(q.note, roomForNote(p) ? p.note : undefined);
  }
});

test('الوصف على شاهد من النسخة السابقة لا يمس نصه', () => {
  const old = (text: string, note?: string): Paper => ({ ...newPaper('lesson', box().who), id: 'e1', kind: 'old', note, old: { code: '1.1.1', title: 'قديم', type: 'document', exp: 1, art: 'x', text, feedback: 'رأي' } });
  const a = back(old('نص أول\nسطر ثانٍ', 'الصفحة 3'));
  assert.deepEqual([a.old!.text, a.old!.feedback, a.note], ['نص أول\nسطر ثانٍ', 'رأي', 'الصفحة 3']);
  const long = old('ط'.repeat(1990), 'لا مكان');
  assert.equal(roomForNote(long), false);
  assert.equal(back(long).old!.text, 'ط'.repeat(1990));
});

test('الوصف يبقى في نسخة الجهاز، ويدخل النموذج والجلسة', () => {
  const b = put(box(), make('خطة: الكسور', ['1.1.1'], { note: 'في الصفحة 2.' }));
  assert.equal(Object.values(readBox(JSON.parse(JSON.stringify(b)))!.papers)[0].note, 'في الصفحة 2.');
  assert.equal(wanted(b)(['1.1.1'], 1).items[0].note, 'في الصفحة 2.');
  assert.match(sessionText(b, 1)[0].text, /«خطة: الكسور»، في الصفحة 2\.\n/);
});

test('روابط OneDrive: المشاركة تُقبل، وصفحة الملفات تُرفض، وعنوان المتصفح يُنبّه عليه', () => {
  const S = 'https://uni-my.sharepoint.com';
  for (const ok of [`${S}/:b:/g/personal/x_uni/EabcD?e=4aB`, `${S}/:f:/p/x/Eabc`, `${S}/:w:/s/team/Eabc`, 'https://1drv.ms/b/s!Abc', 'https://1drv.ms/f/c/9a/Ab?e=1', 'https://onedrive.live.com/?redeem=abc&cid=1', 'https://onedrive.live.com/embed?resid=1', 'https://onedrive.live.com/redir?resid=1']) { assert.equal(linkProblem(ok), '', ok); assert.equal(fromAddressBar(ok), false, ok); assert.ok(isOneDrive(ok), ok); }
  for (const bar of [`${S}/personal/x_uni/_layouts/15/onedrive.aspx?id=%2Fpersonal%2Fx%2Ffile%2Epdf`, `${S}/:b:/r/personal/x/Documents/a.pdf?csf=1`]) { assert.equal(linkProblem(bar), '', bar); assert.ok(fromAddressBar(bar), bar); }
  for (const home of [`${S}/personal/x_uni/_layouts/15/onedrive.aspx`, `${S}/`, 'https://onedrive.live.com/', 'https://onedrive.live.com/about/ar/signin', 'https://www.office.com/launch/onedrive', 'https://m365.cloud.microsoft/onedrive']) assert.match(linkProblem(home), /OneDrive نفسها/, home);
  assert.equal(isOneDrive('https://notsharepoint.com/a'), false); assert.equal(isOneDrive('ليس رابطًا'), false);
});

test('أسماء الملفات والمجلدات مقبولة في ويندوز وOneDrive، وتحمل رقم البند', () => {
  assert.equal(fileNameOf(make('خطة درس: جمع <الكسور>/الطرح؟ 50% #1.', ['2.2.2', '1.1.1'])), '1.1.1 خطة درس جمع الكسور الطرح؟ 50 1');
  assert.equal(safeName('  ..~a\\b:c*?"|. '), 'a b c');
  const names = ITEMS.map(folderOf);
  assert.equal(new Set(names).size, 26);
  for (const n of names) assert.ok(/^\d\.\d\.\d/.test(n) && !/[\\/:*?"<>|#%]|[. ]$/.test(n) && n.length <= 80, n);
});

test('المجلدات المضغوطة: كل البنود، والصور PDF في مكانها، بلا كتابة فوق ملف', async () => {
  const jpg = new Uint8Array([255, 216, 255, 217]).buffer, pic = { data: jpg, w: 800, h: 600 };
  const b = put(box(), make('صور: أ', ['1.1.1', '2.2.2'], { photos: ['f1', 'f2'], made: 1 }), make('صور: أ', ['1.1.1'], { photos: ['f1'], made: 2 }), make('ضائعة', ['1.1.2'], { photos: ['gone'] }), make('بلا بند', [], { photos: ['f1'] }), make('ثانية', ['3.2.2'], { photos: ['f1'], exp: 2 }));
  const r = await foldersZip(b, async (id) => (id === 'gone' ? undefined : pic)), parts = readZip(new Uint8Array(await r.blob.arrayBuffer())), names = parts.map((p) => p.name);
  assert.deepEqual([r.files, r.folders], [4, 52]);
  const at = `أداة التقييم/الخبرة الأولى/${folderOf(ITEMS[0])}`;
  assert.ok(names.includes(`${at}/1.1.1 صور أ.pdf`) && names.includes(`${at}/1.1.1 صور أ 2.pdf`) && names.includes('أداة التقييم/الخبرة الأولى/بلا بند.pdf') && names.includes('أداة التقييم/فهرس الأدلة.docx'), names.join('\n'));
  assert.ok(names.some((n) => n.startsWith('أداة التقييم/الخبرة الثانية/3.2.2') && n.endsWith('.pdf')));
  const pdf = new TextDecoder('latin1').decode(unpack(parts.find((p) => p.name.endsWith('صور أ.pdf'))!));
  assert.ok(pdf.startsWith('%PDF-1.4') && /\/Count 2 /.test(pdf) && pdf.endsWith('%%EOF\n'));
});

test('ملف PDF: كل موضع في الفهرس يشير إلى جزئه', async () => {
  const pic = (w: number, h: number) => ({ data: new Uint8Array([255, 216, 13, 10, 255, 217]).buffer, w, h });
  const s = new TextDecoder('latin1').decode(await imagesPdf([pic(600, 800), pic(1700, 900)], 'خطة').arrayBuffer());
  const from = Number(/startxref\n(\d+)/.exec(s)![1]), rows = [...s.slice(from).matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.ok(s.slice(from).startsWith('xref\n0 10\n')); assert.equal(rows.length, 9);
  rows.forEach((m, i) => assert.ok(s.slice(Number(m[1])).startsWith(`${i + 1} 0 obj\n`)));
  assert.equal([...s.matchAll(/MediaBox \[0 0 841\.89 595\.28\]/g)].length, 1);
});

test('مسودة الجلسة: من أدلته ومستوياته وحدها، وهدفان على الأكثر', () => {
  const b = put(box(), make('خطة: الكسور', ['1.1.1', '1.2.2'])); b.self['1/1.1.1'] = { v: 1, at: 1 };
  const [one, two] = sessionText(b, 1).map((x) => x.text);
  assert.match(one, /نقاط القوة:[^]*جوانب التطور:[^]*هدفان للتطور:/); assert.ok(!/حصتك/.test(one));
  assert.equal(one.match(/^- أن /gm)!.length, 2); assert.match(one, /الخبرة الثانية/); assert.match(one, /ما زلت في المستوى الأول في: إتقان محتوى المبحث/); assert.match(two, /لم أضف دليلًا على هذا المعيار بعد/);
  const all = put(box(), make('كل شيء', ITEMS.map((x) => x.id), { exp: 2 }));
  for (const x of sessionText(all, 2)) assert.ok(!/جوانب التطور|للتطور:/.test(x.text) && !/undefined/.test(x.text));
});
