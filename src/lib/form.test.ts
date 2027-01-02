import assert from 'node:assert/strict';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { EV_TYPES, ITEMS, ITEM_OF } from '../data/items';
import { INDICATOR_MAP, STANDARDS } from '../data/standards';
import { buildDocx } from './docx';
import { linkProblem } from './env';
import { evidenceBlocks } from './evidencedoc';
import { COLOR, Exp, Wanted, fillForm, hueOf, scanForm } from './formfill';
import { fillFile, openForm } from './formfile';
import { KNOWN, byItem, itemIdsOf, movedTo, newEvidence, renamed, sessionText, wanted } from './items';
import { driveId } from './linkcheck';
import { Box, Paper, emptyBox, hasContent, newPaper } from './model';
import { fromRow, toRow } from './wire';
import { Doc } from './xml';
import { Part, packedPart, plainPart, readZip, unpack, writeZip } from './zip';

// نموذج تجريبي نكتبه هنا بأشكال مختلفة. نصوص البنود من قائمة المعايير الموجودة في معيار.
interface Shape { rows: string[][]; layout: 'two-rows' | 'one-cell' | 'bare-cell' | 'bare-rows'; exps?: number; p?: string; levels?: string[]; who?: boolean; spare?: number; mark?: Record<number, [number, string]> }
const LEVEL_TEXT = ['بداية', 'وسط', 'نهاية'];
function form({ rows, layout, exps = 2, p = 'w', levels = ['مبتدئ', 'متمكن', 'خبير'], who = true, spare = 0, mark = {} }: Shape): string {
  const P = (t = '', ppr = '') => `<${p}:p>${ppr}${t ? `<${p}:r><${p}:rPr><${p}:rFonts ${p}:cs="Arial"/><${p}:sz ${p}:val="18"/><${p}:rtl/></${p}:rPr><${p}:t>${t}</${p}:t></${p}:r>` : ''}</${p}:p>`;
  const C = (inner: string, pr = '') => `<${p}:tc><${p}:tcPr><${p}:tcW ${p}:w="900" ${p}:type="dxa"/>${pr}</${p}:tcPr>${inner}</${p}:tc>`;
  const R = (...cells: string[]) => `<${p}:tr>${cells.join('')}</${p}:tr>`, start = `<${p}:vMerge ${p}:val="restart"/>`, cont = `<${p}:vMerge/>`, ORD = ['الأولى', 'الثانية', 'الثالثة'], ind = `<${p}:pPr><${p}:pStyle ${p}:val="ListParagraph"/><${p}:numPr><${p}:numId ${p}:val="3"/></${p}:numPr><${p}:bidi/><${p}:ind ${p}:left="720"/><${p}:jc ${p}:val="center"/></${p}:pPr>`;
  const label = (codes: string[], i: number) => P(`${[...codes[0]].reverse().join('')} ${codes.map((c) => INDICATOR_MAP[c].text).join(' و')}`.replace('المعلم', 'المُعلِّم') + (i % 5 ? '' : 'ـ'));
  const lv = (i: number) => levels.map((_, k) => C(P(`${LEVEL_TEXT[k]} ${i}`) + P('سطر ثانٍ'), mark[i]?.[0] === k ? `<${p}:shd ${p}:val="clear" ${p}:fill="${mark[i][1]}"/>` : ''));
  const body = rows.flatMap((codes, i) => {
    const note = C(P('ملاحظة المدرّس باقية'));
    if (layout === 'one-cell') return [R(C(label(codes, i)), ...lv(i), C(Array.from({ length: exps }, (_, e) => P(`الخبرة ${ORD[e]}:`, ind) + P().repeat(spare)).join('')), note)];
    if (layout === 'bare-cell') return [R(C(label(codes, i)), ...lv(i), C((i % 3 ? '' : P('انظر الملحق')) + P().repeat(1 + spare)), note)];
    return Array.from({ length: exps }, (_, e) => R(
      e ? C(P(), cont) : C(label(codes, i), start), ...lv(i).map((c) => (e ? C(P(), cont) : c.replace(`</${p}:tcPr>`, `${start}</${p}:tcPr>`).replace(/(<\w+:shd[^>]*\/>)(<\w+:vMerge[^>]*\/>)/, '$2$1'))),
      C((layout === 'two-rows' ? P(`الخبرة ${ORD[e]}:`, ind) : P()) + P().repeat(spare)), e ? C(P(), cont) : note));
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<${p}:document xmlns:${p}="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><${p}:body>${P('مقدمة النموذج: أصفر للخبرة الأولى')}${who ? `<${p}:tbl>${R(C(P('المعلم الطالب:')), C(P('مدرّس المعلمين: موجود')))}${R(C(P('الرقم الأكاديمي:')), C(P('التاريخ:')))}</${p}:tbl>` : ''}<${p}:tbl>${R(C(P('مستوى الأداء')))}${R(C(P('المعيار')), ...levels.map((t) => C(P(t))), C(P('دليل على التنفيذ')), C(P('ملاحظات')))}${body.join('')}</${p}:tbl><${p}:sectPr/></${p}:body></${p}:document>`;
}
const RELS = '<?xml version="1.0"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
const WHO = { name: 'سارة', number: '123', guide: 'د. ليلى' };
const IN = ITEMS.map((x) => x.codes.slice().sort());
const two = (codes: string[], exp: Exp): Wanted => ({ items: [{ name: `خطة ${codes[0]} & <${exp}>`, link: `https://x.co/${codes[0]}?e=${exp}&a="1"` }, { name: `صور ${codes[0]} للخبرة ${exp}`, link: 'ليس رابطًا' }], level: exp });
const fill = (xml: string, want = two, exps: Exp[] = [1, 2], rels = RELS) => { const p = /<(\w+):document/.exec(xml)![1], d = new Doc(xml, p), s = scanForm(d, KNOWN); return { s, ...fillForm(d, rels, s, want, WHO, exps) }; };
const words = (xml: string) => { const p = /<(\w+):document/.exec(xml)![1], d = new Doc(xml, p); return d.all(d.root, 't').map((t) => d.text({ ...t, k: [t] })).filter((t) => t.trim()); };
/** نص خانات الدليل لكل بند، بالترتيب. */
const cells = (xml: string) => { const p = /<(\w+):document/.exec(xml)![1], d = new Doc(xml, p), s = scanForm(d, KNOWN); return Object.fromEntries(s.rows.map((r) => [r.codes[0], r.ev.map((c) => d.kids(c, 'p').map((x) => d.text(x)).join('|'))])); };

test('فك الضغط يطابق المعروف، والملف يُكتب ويُقرأ سليمًا', async () => {
  const enc = new TextEncoder(), long = enc.encode('سطر يتكرر كثيرًا. '.repeat(4000) + Array.from({ length: 3000 }, (_, i) => (i * 7919) % 9973).join(',')), noise = new Uint8Array(70000).map((_, i) => (i * i * 31 + (i >> 3)) & 255);
  for (const data of [long, noise, enc.encode('أ'), new Uint8Array(0)]) for (const level of [0, 1, 6, 9]) for (const strategy of [zlib.constants.Z_DEFAULT_STRATEGY, zlib.constants.Z_FIXED, zlib.constants.Z_HUFFMAN_ONLY]) {
    const raw = new Uint8Array(zlib.deflateRawSync(data, { level, strategy }));
    assert.deepEqual(unpack({ ...plainPart('x', data), method: 8, raw }), data);
  }
  const parts: Part[] = [plainPart('a/ملف.xml', long), await packedPart('b.bin', long)];
  assert.equal(parts[1].method, 8);
  const back = readZip(new Uint8Array(await writeZip(parts, 'x').arrayBuffer()));
  assert.deepEqual(back.map((p) => p.name), ['a/ملف.xml', 'b.bin']);
  for (const p of back) assert.deepEqual(unpack(p), long);
  assert.throws(() => readZip(enc.encode('ليس ملفًا مضغوطًا')));
  assert.throws(() => unpack({ ...parts[1], raw: parts[1].raw.subarray(0, 40) }));
});

test('يعرف البنود الـ26 كلها في أشكال مختلفة من النموذج', () => {
  for (const layout of ['two-rows', 'one-cell', 'bare-cell', 'bare-rows'] as const) for (const p of ['w', 'ns0']) {
    const s = scanForm(new Doc(form({ rows: IN, layout, p }), p), KNOWN);
    assert.deepEqual(s.rows.map((r) => r.codes), IN, layout);
    assert.deepEqual(s.unknown, []);
    assert.equal(s.exps, layout.startsWith('bare') ? 0 : 2);
  }
});

test('يعرف نموذجًا فيه المؤشرات الـ38 مفصولة، وثلاث خبرات، وأسماء مستويات أخرى', () => {
  const rows = STANDARDS.flatMap((s) => s.subStandards.flatMap((b) => b.indicators.map((i) => [i.code])));
  const xml = form({ rows, layout: 'two-rows', exps: 3, levels: ['العمل نحو المستوى', 'العمل على المستوى', 'تخطي المستوى'] }), r = fill(xml, two, [1, 2, 3]);
  assert.deepEqual(r.s.rows.map((x) => x.codes), rows);
  assert.equal(r.s.exps, 3);
  assert.equal(r.added, 38 * 3 * 2);
  assert.equal(r.levels, 38 * 3);
});

test('بندان متقاربان لا يأخذان المؤشر نفسه، وما لا نعرفه نقوله', () => {
  const t = (s: string) => `<w:p><w:r><w:t>${s}</w:t></w:r></w:p>`, c = (s: string) => `<w:tc>${t(s)}</w:tc>`, r = (...x: string[]) => `<w:tr>${x.map(c).join('')}</w:tr>`;
  const d = new Doc(`<w:document><w:tbl>${r('المعيار', 'الدليل')}${r('التواصل بوضوح ودقة مع المتعلمين وأصحاب العلاقة', '')}${r('التواصل مع أصحاب العلاقة', '')}${r('بند لا علاقة له بأي شيء معروف عندنا', '')}${r('3.1.1', '')}</w:tbl></w:document>`), s = scanForm(d, KNOWN);
  assert.deepEqual(s.rows.map((x) => x.codes), [['2.2.1'], ['3.1.6']]);
  assert.equal(s.unknown.length, 2);
});

test('نموذج فيه الرمز في عمود والنص في عمود آخر، بلا مستويات', () => {
  const c = (s: string) => `<w:tc><w:p><w:r><w:t>${s}</w:t></w:r></w:p></w:tc>`, r = (...x: string[]) => `<w:tr>${x.map(c).join('')}</w:tr>`, all = Object.keys(INDICATOR_MAP);
  const s = scanForm(new Doc(`<w:document><w:tbl>${r('رمز', 'المؤشر', 'نصه', 'الشاهد')}${all.map((x) => r('', x, INDICATOR_MAP[x].text, '')).join('')}</w:tbl></w:document>`), KNOWN);
  assert.deepEqual(s.rows.map((x) => x.codes[0]), all);
});

test('كل دليل في خانته وخبرته، ولا يضيع حرف من النموذج', () => {
  for (const layout of ['two-rows', 'one-cell', 'bare-cell', 'bare-rows'] as const) for (const spare of [0, 1, 4]) {
    const xml = form({ rows: IN, layout, spare }), r = fill(xml), before = words(xml), after = words(r.xml);
    let i = 0;
    for (const t of after) if (t === before[i]) i++;
    assert.equal(i, before.length, `${layout} ${spare}: ضاع نص`);
    assert.equal(r.added, 26 * 4);
    for (const [code, list] of Object.entries(cells(r.xml))) {
      const all = list.join('#'), one = all.indexOf(`خطة ${code} & <1>`), other = all.indexOf(`خطة ${code} & <2>`);
      assert.ok(one >= 0 && other > one && all.indexOf(`صور ${code} للخبرة 1`) > one && all.indexOf(`صور ${code} للخبرة 1`) < other, `${layout} ${spare} ${code}: ${all}`);
      if (layout !== 'bare-rows') assert.ok(all.indexOf('الخبرة الأولى') < one && all.indexOf('الخبرة الثانية') > one && all.indexOf('الخبرة الثانية') < other, all);
      if (layout === 'two-rows' || layout === 'bare-rows') assert.ok(list[0].includes('<1>') && !list[0].includes('<2>') && list[1].includes('<2>'));
    }
    assert.equal((r.rels.match(/hyperlink"/g) ?? []).length, 52);
    assert.match(r.rels, /Target="https:\/\/x\.co\/1\.1\.1\?e=1&amp;a=%221%22" TargetMode="External"\/>/);
    assert.ok(r.rels.startsWith(RELS.replace('</Relationships>', '')) && r.rels.endsWith('</Relationships>'));
    assert.ok(!/numId[^>]*>(?:(?!<\/w:p>).)*خطة 1\.1\.1/.test(r.xml), 'لا ترقيم على سطر الدليل');
  }
});

test('ملء النموذج مرة ثانية لا يكرر شيئًا، ويضيف الجديد فقط', () => {
  for (const layout of ['two-rows', 'one-cell', 'bare-cell'] as const) {
    const a = fill(form({ rows: IN, layout }), two, [1]), b = fill(a.xml, two, [1], a.rels);
    assert.deepEqual([b.added, b.had, b.levels, b.xml === a.xml, b.rels === a.rels], [0, 52, 0, true, true], layout);
    const c = fill(a.xml, two, [1, 2], a.rels);
    assert.deepEqual([c.added, c.had, c.levels], [52, 52, 26], layout);
    for (const [code, list] of Object.entries(cells(c.xml))) assert.equal(list.join('').split(`خطة ${code} & <1>`).length, 2);
  }
});

test('المستوى يُظلل بلون الخبرة، وما ظلله صاحب النموذج بيده يبقى', () => {
  const mark = { 0: [2, 'FFFF00'] as [number, string] }, xml = form({ rows: IN, layout: 'two-rows', mark }), r = fill(xml, (c) => ({ items: [], level: c[0] === '1.1.3' ? 2 : 1 }), [1, 2]);
  const d = new Doc(r.xml), s = scanForm(d, KNOWN), fills = (i: number, k: number) => d.attr(d.kid(d.kid(s.rows[i].levels[k][0], 'tcPr'), 'shd'), 'w:fill');
  assert.deepEqual([fills(0, 0), fills(0, 2)], [COLOR[2], 'FFFF00'], 'الأصفر بيده في خانة أخرى: لا نضيف أصفر ثانيًا');
  assert.deepEqual([fills(1, 0), fills(2, 1), fills(2, 0)], [COLOR[1], COLOR[1], undefined]);
  assert.ok(d.raw(s.rows[1].levels[0][0]).includes(`w:fill="${COLOR[2]}"`), 'المستوى نفسه في الخبرتين: يظهر اللونان');
  assert.equal(r.levels, 26 * 2 - 1);
  assert.deepEqual([hueOf('FFFFFF'), hueOf('D9D9D9'), hueOf('auto'), hueOf('yellow'), hueOf('00FFFF'), hueOf('FFF2CC'), hueOf('DDEBF7'), hueOf('E2EFDA')], [0, 0, 0, 1, 2, 1, 2, 3]);
});

test('بيانات أول النموذج تُكتب في الخانة الفارغة فقط', () => {
  const t = words(fill(form({ rows: IN, layout: 'two-rows' })).xml).join('|');
  assert.match(t, /المعلم الطالب:\| سارة/);
  assert.match(t, /الرقم الأكاديمي:\| ?\|?123/);
  assert.match(t, /مدرّس المعلمين: موجود\|/);
  assert.ok(!t.includes('ليلى'));
});

const evidence = (type: string, name: string, more: Partial<Paper> = {}, exp: Exp = 1): Paper => ({ ...renamed(newEvidence(EV_TYPES.find((t) => t.id === type)!, emptyBox(), exp), name), done: true, ...more });
const boxOf = (...list: Paper[]): Box => ({ ...emptyBox(), started: true, papers: Object.fromEntries(list.map((p, i) => [p.id, { ...p, made: i + 1 }])) });

test('البنود الـ26: لكل مؤشر بند واحد، ولكل بند أفكار وأنواع تناسبه', () => {
  assert.equal(ITEMS.length, 26);
  assert.equal(Object.keys(ITEM_OF).length, 28);
  for (const x of ITEMS) {
    assert.ok(x.codes.every((c) => INDICATOR_MAP[c]) && x.ideas.length === 3 && new Set(x.ideas.map((i) => i[1])).size === 3, x.id);
    assert.ok(EV_TYPES.some((t) => t.items.includes(x.id)), `${x.id} لا يقترحه أي نوع`);
    for (const [, t] of x.ideas) assert.ok([...t].length <= 75 && !/[.]$|\s{2}/.test(t), t);
  }
  for (const t of EV_TYPES) assert.ok(t.items.every((i) => ITEMS.some((x) => x.id === i)) && new Set(t.items).size === t.items.length, t.id);
  assert.equal(new Set(EV_TYPES.map((t) => t.head)).size, EV_TYPES.length);
});

test('الدليل يرجع من قاعدة البيانات كما ذهب: اسمه ورابطه وخبرته وبنوده', () => {
  for (const t of EV_TYPES) for (const [exp, rows] of [[1, []], [2, ['1.1.1']], [3, ITEMS.map((x) => x.id)]] as [Exp, string[]][]) for (const name of [`${t.head}: جمع الكسور | Kahoot`, 'اسم مختلف تمامًا', t.head]) {
    const p = evidence(t.id, name, { rows, link: 'https://drive.google.com/file/d/x/view' }, exp), row = toRow(p);
    assert.ok(row.artifactCode.length <= 120 && row.title.length >= 1 && /^\d\.\d\.\d$/.test(row.indicatorCode) && row.experience === exp, row.artifactCode);
    const q = fromRow(p.id, row, 1, 1);
    assert.deepEqual([q.name, q.topic, q.exp, q.rows, q.link, q.kind, q.done, q.at], [p.name, p.topic, p.exp, p.rows, p.link, p.kind, true, p.at]);
  }
  // أطول رمز ممكن: كل الإجابات وكل البنود معًا
  const full = newPaper('lesson', { ...emptyBox().who, grade: 'الثاني عشر' });
  for (const c of ['2.1.1', '1.4.1', '1.1.2', '1.2.1', '1.1.4']) full.a[c] = { p: ['a', 'b', 'c', 'd', 'e'], text: 'نص' };
  assert.ok(toRow({ ...full, change: ['a', 'b', 'c', 'd'], rows: ITEMS.map((x) => x.id), photos: ['f1', 'f2', 'f3', 'f4'] }).artifactCode.length <= 120);
});

test('شاهد النسخة السابقة يُربط ببنود أخرى دون أن يتغير نصه', () => {
  const old: Paper = { ...newPaper('lesson', emptyBox().who), kind: 'old', done: true, old: { code: '2.1.1', title: 'خطة قديمة', type: 'lesson_plan', exp: 2, art: 'رمز قديم', text: 'نص طويل كتبته', feedback: 'ملاحظة' } };
  assert.deepEqual(itemIdsOf(old), []);
  const p = movedTo({ ...renamed(old, 'خطة درس: الكسور'), rows: ['1.1.1', '2.2.2'] }, 1), q = fromRow(p.id, toRow(p), 1, 1);
  assert.deepEqual(q.old, { code: '2.1.1', title: 'خطة درس: الكسور', type: 'lesson_plan', exp: 1, art: 'رمز قديم', text: 'نص طويل كتبته', feedback: 'ملاحظة' });
  assert.deepEqual(itemIdsOf(q), ['1.1.1', '2.2.2']);
  assert.deepEqual(fromRow(old.id, toRow(old), 1, 1).old, old.old);
  assert.equal(fromRow(old.id, toRow(old), 1, 1).rows, undefined);
});

test('ما لم يكتب فيه المعلم شيئًا ليس دليلًا، وما ضغط «أضفه» عليه دليل', () => {
  const t = EV_TYPES.find((x) => x.id === 'rules')!, p = newEvidence(t, emptyBox(), 1, '2.3.2');
  assert.deepEqual([hasContent(p), p.rows], [false, ['2.3.2']]);
  assert.ok(hasContent({ ...p, link: 'https://x.co' }) && hasContent({ ...p, done: true }) && hasContent(renamed(p, 'قوانين الصف: الثالث')));
});

test('من الأدلة إلى ملف Word كامل يُفتح ويُقرأ', async () => {
  const box = boxOf(evidence('plan', 'خطة درس: جمع الكسور', { rows: ['1.1.1', '1.1.2'], link: 'https://drive.google.com/file/d/A/view' }), evidence('video', 'فيديو حصة: دورة الماء', { rows: ['2.2.1'], link: 'https://drive.google.com/drive/my-drive' }, 2));
  box.self = { '1/1.1': { v: 2, at: 1 }, '1/1.1.2': { v: 3, at: 1 } };
  box.who = { ...box.who, name: 'سارة' };
  assert.deepEqual(Object.keys(byItem(box, 1)), ['1.1.1', '1.1.2']);
  assert.deepEqual(wanted(box)(['2.2.1'], 2), { items: [{ name: 'فيديو حصة: دورة الماء', link: '' }], level: 0 }, 'رابط لا يفتح لا يُكتب');
  const enc = new TextEncoder(), blob = writeZip([plainPart('_rels/.rels', enc.encode('<Relationships xmlns="x"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="/word/document2.xml"/></Relationships>')), await packedPart('word/document2.xml', enc.encode(form({ rows: IN, layout: 'two-rows' }))), plainPart('word/media/صورة.png', new Uint8Array([1, 2, 3]))], 'x');
  const o = openForm({ owner: 'guest', name: 'x.docx', data: await blob.arrayBuffer(), at: 1 }), r = await fillFile(o, box), parts = readZip(new Uint8Array(await r.blob.arrayBuffer()));
  assert.equal(o.says['1.1.1'][0], 'بداية 0 سطر ثانٍ');
  assert.deepEqual([r.info.added, r.info.levels], [3, 3], 'درجة المعيار 1.1 على بنوده الثلاثة');
  assert.deepEqual(parts.map((p) => p.name), ['_rels/.rels', 'word/document2.xml', 'word/media/صورة.png', 'word/_rels/document2.xml.rels']);
  assert.deepEqual(unpack(parts[2]), new Uint8Array([1, 2, 3]));
  const xml = new TextDecoder().decode(unpack(parts[1]));
  assert.ok(cells(xml)['1.1.1'][0].includes('خطة درس: جمع الكسور') && cells(xml)['2.2.1'][1].includes('فيديو حصة: دورة الماء'));
  assert.throws(() => openForm({ owner: 'g', name: 'x', data: enc.encode('%PDF-1.7').buffer as ArrayBuffer, at: 1 }), /pdf/);
  assert.throws(() => openForm({ owner: 'g', name: 'x', data: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]).buffer, at: 1 }), /old/);
  assert.throws(() => openForm({ owner: 'g', name: 'x', data: enc.encode('صورة').buffer as ArrayBuffer, at: 1 }), /other/);
  const other = new Uint8Array(await buildDocx([{ p: 'نموذج آخر' }], { title: 'x', author: 'y' }).arrayBuffer());
  assert.throws(() => openForm({ owner: 'g', name: 'x', data: other.buffer, at: 1 }), /rows/);
  assert.ok((await buildDocx(evidenceBlocks(box), { title: 'x', author: 'y', landscape: true }).arrayBuffer()).byteLength > 5000);
  assert.match(sessionText(box, 1)[0].text, /^نقاط القوة:\n- إتقان محتوى المبحث \(1\.1\.1\): يظهر في «خطة درس: جمع الكسور»\.\n/);
});

test('روابط لا تفتح عند المدرّس تُكتشف', () => {
  for (const bad of ['C:\\ملف.docx', 'file:///x', 'content://x', 'درسي', 'https://drive.google.com/drive/my-drive', 'https://drive.google.com/drive/u/0/home', 'https://drive.google.com', 'https://photos.google.com/photo/AF1', 'https://mail.google.com/mail/u/0/#inbox', 'https://web.whatsapp.com/', 'https://x.co/a b']) assert.ok(linkProblem(bad), bad);
  for (const ok of ['', 'https://drive.google.com/file/d/1RkJXfe8soaj2AVSmvJFE1VGPxnPdixAr/view?usp=drivesdk', 'https://drive.google.com/drive/folders/1RkJXfe8soaj2AVSmvJFE1VGPxnPdixAr', 'https://drive.google.com/open?id=1RkJXfe8soaj2AVSmvJFE1VGPxnPdixAr', 'https://photos.app.goo.gl/abc', 'https://photos.google.com/share/AF1', 'https://docs.google.com/document/d/1RkJXfe8soaj2AVSmvJFE1VGPxnPdixAr/edit', 'https://1drv.ms/w/s!x', 'https://youtu.be/x']) assert.equal(linkProblem(ok), '', ok);
  const id = '1RkJXfe8soaj2AVSmvJFE1VGPxnPdixAr';
  assert.deepEqual([`https://drive.google.com/file/d/${id}/view`, `https://drive.google.com/open?id=${id}&x=1`, `https://docs.google.com/presentation/d/${id}/edit#slide=1`, `https://drive.google.com/drive/folders/${id}`, 'https://youtu.be/x', 'x'].map(driveId), [id, id, id, '', '', '']);
});
