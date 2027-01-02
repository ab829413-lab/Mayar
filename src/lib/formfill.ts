// يملأ نموذج Word الذي يرفعه صاحبه: يعرف البنود من نصها، ويضع الأدلة وروابطها، ويظلل المستوى بلون الخبرة.
// لا يمسح شيئًا كتبه صاحب النموذج أو مدرّسه، ولا يكرر دليلًا موجودًا فيه.
import { LATIN, esc } from './docx';
import { Doc, El } from './xml';

export type Exp = 1 | 2 | 3;
export type Level = 1 | 2 | 3;
export interface Evidence { name: string; link: string; /** سطر يصف أين يظهر البند في الدليل. */ note?: string }
export interface Wanted { items: Evidence[]; level: Level | 0 }
/** نص مؤشر معروف. المؤشرات المدموجة في بند واحد لها رمزان. */
export interface Known { codes: string[]; text: string }

interface Cell { el: El; from: number; to: number }
interface Found { label: string; codes: string[]; ev: El[]; levels: El[][] }
export interface Scan { rows: Found[]; /** بنود في النموذج لم نعرفها. */ unknown: string[]; /** أكبر رقم خبرة مكتوب في النموذج. */ exps: number }

export const WORD_NS = /xmlns:(\w+)="(?:http:\/\/schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main|http:\/\/purl\.oclc\.org\/ooxml\/wordprocessingml\/main)"/;
export const COLOR: Record<Exp, string> = { 1: 'FFF0A3', 2: 'CFE3FA', 3: 'CDEED6' };
const NAMES: Record<Exp, string> = { 1: 'الأولى', 2: 'الثانية', 3: 'الثالثة' };

/** يحذف التشكيل والتطويل ويوحّد الألف والياء والتاء، لأن النماذج تكتبها بأشكال مختلفة. */
export const plain = (s: string): string => s.normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ٱ/g, 'ا').replace(/\s+/g, ' ').trim();
const stems = (s: string): Set<string> => new Set((plain(s).match(/[\u0621-\u064a]{3,}/g) ?? []).map((w) => w.replace(/^(?:وال|بال|لل|ال|و|ب|ل)(?=.{3})/, '').slice(0, 5)));
const alike = (a: Set<string>, b: Set<string>): number => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.sqrt(Math.max(1, a.size) * Math.max(1, b.size)); };

const EVID = /(?:^|\s)(?:ال)?(?:دليل|ادله|شواهد|شاهد)/, LABEL = /^(?:ال)?(?:معيار|مؤشر|موشر|معايير|مؤشرات|موشرات|بند|بنود)/;
const LEVELS: RegExp[][] = [[/^مبتدي/, /^متمكن/, /^خبير/], [/نحو/, /^(?:ال|ي)?عمل (?:علي|ضمن)|ضمن المستوي/, /تخط|تجاوز|يفوق|تفوق/]];
/** عنوان الخبرة في أول السطر. */
const EXP_MARK = /^[^\u0621-\u064a]*الخبره(?: المدرسيه| الميدانيه| العمليه| التدريسيه)?\s*[:(]?\s*(?:رقم )?(ال?اول|ال?ثاني|ال?ثالث|[123١٢٣])/;
const markOf = (t: string): Exp | 0 => { const m = EXP_MARK.exec(plain(t)); return !m ? 0 : /اول|[1١]/.test(m[1]) ? 1 : /ثاني|[2٢]/.test(m[1]) ? 2 : 3; };

function gridOf(d: Doc, tr: El): Cell[] {
  let at = Number(d.val(d.kid(d.kid(tr, 'trPr'), 'gridBefore'))) || 0;
  return d.kids(tr, 'tc').map((el) => { const from = at; at += Number(d.val(d.kid(d.kid(el, 'tcPr'), 'gridSpan'))) || 1; return { el, from, to: at }; });
}
/** خلية هي تتمة لخلية فوقها. */
const goesOn = (d: Doc, tc: El): boolean => { const v = d.kid(d.kid(tc, 'tcPr'), 'vMerge'); return !!v && d.val(v) !== 'restart'; };
const under = (row: Cell[], col: Cell): Cell | undefined => row.find((c) => c.from <= col.from && col.from < c.to);

/** رموز مكتوبة في البند، مثل 1.1.2. تنقلب أرقامها أحيانًا في النماذج العربية، فنقرؤها من الجهتين. */
function codeIn(label: string, known: Set<string>): string {
  const m = plain(label).match(/(\d)\s*[.\-]\s*(\d)\s*[.\-]\s*(\d)/);
  if (!m) return '';
  const a = `${m[1]}.${m[2]}.${m[3]}`, b = `${m[3]}.${m[2]}.${m[1]}`;
  return a === b || !known.has(b) ? (known.has(a) ? a : '') : known.has(a) ? '' : b;
}

/** يوزّع المؤشرات على البنود: الأشبه أولًا، وكل مؤشر لبند واحد فقط. */
function match(labels: string[], known: Known[]): { codes: string[][]; score: number } {
  const all = known.map((k) => stems(k.text)), singles = new Set(known.filter((k) => k.codes.length === 1).map((k) => k.codes[0]));
  const pairs = labels.flatMap((l, row) => { const s = stems(l); return all.map((t, i) => ({ row, i, v: alike(s, t) })); }).filter((p) => p.v >= 0.34).sort((a, b) => b.v - a.v);
  const codes: string[][] = labels.map(() => []), used = new Set<string>();
  let score = 0;
  for (const { row, i, v } of pairs) if (!codes[row].length && !known[i].codes.some((c) => used.has(c))) { codes[row] = known[i].codes; known[i].codes.forEach((c) => used.add(c)); score += v; }
  labels.forEach((l, row) => { if (codes[row].length) return; const c = codeIn(l, singles); if (c && !used.has(c)) { codes[row] = [c]; used.add(c); } });
  return { codes, score };
}

function readTable(d: Doc, tbl: El): { label: string; ev: El[]; levels: El[][] }[][] {
  const grid = d.kids(tbl, 'tr').map((tr) => gridOf(d, tr)), words = grid.map((row) => row.map((c) => plain(d.text(c.el))));
  const head = words.findIndex((row) => row.some((t) => t.length <= 45 && EVID.test(t)) && row.some((t) => t.length <= 40 && LABEL.test(t) && !EVID.test(t)));
  if (head < 0) return [];
  const evAt = grid[head][words[head].findIndex((t) => t.length <= 45 && EVID.test(t))];
  let lv: (Cell | undefined)[] = [];
  for (const r of [head, head - 1, head + 1]) for (const set of LEVELS) if (!lv.length && words[r]) { const at = set.map((x) => grid[r][words[r].findIndex((t) => t.length <= 40 && x.test(t))]); if (at.every(Boolean) && new Set(at).size === 3) lv = at; }
  // إن كان في النموذج عمودان، للمعيار وللمؤشر، نقرؤهما ويبقى الأنسب
  return grid[head].filter((c, i) => c !== evAt && words[head][i].length <= 40 && LABEL.test(words[head][i])).map((labAt) => {
    const out: { label: string; ev: El[]; levels: El[][] }[] = [];
    for (let r = head + 1; r < grid.length; r++) {
      const lab = under(grid[r], labAt), ev = under(grid[r], evAt);
      if (!lab || !ev || lab === ev) continue;
      const say = (c: Cell) => d.text(c.el).replace(/\s+/g, ' ').trim(), cells = lv.map((c) => (c ? under(grid[r], c) : undefined)), coded = /\d\s*\.\s*\d\s*\.\s*\d/;
      let label = goesOn(d, lab.el) ? '' : say(lab);
      // الرمز في عمود ونصه في عمود آخر: نقرؤهما معًا
      if (coded.test(label) && stems(label).size < 2) label = `${label} ${grid[r].filter((c) => c !== lab && c !== ev && !cells.includes(c)).map(say).sort((a, b) => b.length - a.length)[0] ?? ''}`.trim();
      if (label && (stems(label).size >= 2 || coded.test(label))) out.push({ label, ev: [], levels: [[], [], []] });
      const last = out[out.length - 1];
      if (!last) continue;
      if (!goesOn(d, ev.el)) last.ev.push(ev.el);
      cells.forEach((c, i) => { if (c) last.levels[i].push(c.el); });
    }
    return out;
  });
}

export function scanForm(d: Doc, known: Known[]): Scan {
  const rows: Found[] = [], unknown: string[] = [], taken = new Set<string>();
  let exps = 0;
  for (const tbl of d.all(d.root, 'tbl')) {
    const best = readTable(d, tbl).map((list) => ({ list, m: match(list.map((x) => x.label), known.filter((k) => !k.codes.some((c) => taken.has(c)))) })).sort((a, b) => b.m.score - a.m.score)[0];
    if (!best || best.m.codes.every((c) => !c.length)) continue;
    best.list.forEach((x, i) => {
      const codes = best.m.codes[i];
      if (!codes.length) { unknown.push(x.label); return; }
      codes.forEach((c) => taken.add(c));
      for (const c of x.ev) for (const p of d.kids(c, 'p')) exps = Math.max(exps, markOf(d.text(p)));
      rows.push({ ...x, codes });
    });
  }
  return { rows, unknown, exps };
}

// ───── الكتابة ─────

/** عائلة اللون: أصفر للأولى، وأزرق للثانية، وأخضر للثالثة. الأبيض والرمادي ليسا علامة. */
export function hueOf(c: string): Exp | 0 {
  const named: Record<string, Exp> = { yellow: 1, darkYellow: 1, cyan: 2, blue: 2, darkCyan: 2, darkBlue: 2, green: 3, darkGreen: 3 };
  if (named[c]) return named[c];
  const m = /^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if (!m) return 0;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16)), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  if (hi - lo < 18) return 0;
  const h = hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4;
  return h >= 0.55 && h < 1.2 ? 1 : h >= 2.7 && h < 4.4 ? 2 : h >= 1.2 && h < 2.7 ? 3 : 0;
}

export interface Filled { xml: string; rels: string; /** أدلة كُتبت الآن. */ added: number; /** أدلة كانت في النموذج من قبل. */ had: number; levels: number; /** بنود بقيت بلا أي دليل لهذه الخبرة. */ rows: number }

export function fillForm(d: Doc, rels: string, scan: Scan, want: (codes: string[], exp: Exp) => Wanted, who: Record<'name' | 'number' | 'guide', string>, exps: Exp[]): Filled {
  const w = d.p, top = d.x.slice(0, d.root.k[0]?.o ?? 0), strict = /purl\.oclc\.org\/ooxml\/wordprocessingml/.test(top);
  const relNs = strict ? 'http://purl.oclc.org/ooxml/officeDocument/relationships' : 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', local = top.includes(`xmlns:r="${relNs}"`) ? '' : ` xmlns:r="${relNs}"`;
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => { const a = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(m[0])?.[1] ?? ''; return [a('Id'), a('Target').replace(/&amp;/g, '&')] as const; }));
  const links: string[] = [], out = { added: 0, had: 0, levels: 0, rows: 0 };
  let n = 0;
  const ours = new Set<string>(Object.values(COLOR)), fillOf = (c: El): string => (d.attr(d.kid(d.kid(c, 'tcPr'), 'shd'), `${w}:fill`) ?? '').toUpperCase();
  /** لون يملأ العمود كله في النموذج الأصلي تصميم وليس علامة. */
  const design = [0, 1, 2].map((i) => { const list = scan.rows.map((r) => (r.levels[i]?.[0] ? fillOf(r.levels[i][0]) : '')); return list.find((f) => hueOf(f) && !ours.has(f) && list.filter((x) => x === f).length >= list.length * 0.8) ?? ''; });
  const addLink = (url: string): string => { let id = ''; do id = `rIdMyr${++n}`; while (targets.has(id)); links.push(`<Relationship Id="${id}" Type="${relNs}/hyperlink" Target="${esc(url)}" TargetMode="External"/>`); return id; };
  const pick = (from: string, tag: string): string => new RegExp(`<${w}:${tag}(?:\\s[^>]*)?/>`).exec(from)?.[0] ?? '';

  /** نسخة من شكل فقرة العنوان: الخط والحجم والاتجاه، دون الترقيم. */
  const looksOf = (p: El | undefined) => {
    const run = p && d.all(p, 'r').find((r) => d.text(r).trim()), ppr = p && d.kid(p, 'pPr');
    const rpr = run && d.kid(run, 'rPr') ? d.raw(d.kid(run, 'rPr')!) : ppr && d.kid(ppr, 'rPr') ? d.raw(d.kid(ppr, 'rPr')!) : '';
    // خانة الدليل ضيقة: نلغي إزاحة السطر حتى لا تنكسر الكلمات
    const keep = ppr ? ppr.k.filter((k) => !['numPr', 'rPr', 'sectPr', 'pageBreakBefore', 'framePr', 'pPrChange', 'keepNext', 'outlineLvl', 'ind'].some((t) => d.is(k, t))) : [];
    const late = keep.findIndex((k) => ['contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'divId', 'cnfStyle'].some((t) => d.is(k, t))), cut = late < 0 ? keep.length : late;
    const indent = ppr && (d.kid(ppr, 'ind') || d.kid(ppr, 'pStyle')) ? `<${w}:ind ${w}:left="0" ${w}:right="0" ${w}:firstLine="0"/>` : '';
    const inner = ppr ? [...keep.slice(0, cut).map((k) => d.raw(k)), indent, ...keep.slice(cut).map((k) => d.raw(k))].join('') : `<${w}:bidi/>`;
    return { ppr: inner ? `<${w}:pPr>${inner}</${w}:pPr>` : '', font: pick(rpr, 'rFonts'), size: pick(rpr, 'sz') + pick(rpr, 'szCs') };
  };
  const runs = (t: string, look: { font: string; size: string }, link = false): string => t.split(LATIN).map((s, i) => (s ? `<${w}:r><${w}:rPr>${look.font}${link ? `<${w}:color ${w}:val="0563C1"/>` : ''}${look.size}${link ? `<${w}:u ${w}:val="single"/>` : ''}${i % 2 ? '' : `<${w}:rtl/>`}</${w}:rPr><${w}:t xml:space="preserve">${esc(s)}</${w}:t></${w}:r>` : '')).join('');
  const line = (e: Evidence, look: ReturnType<typeof looksOf>): string => {
    let url = '';
    try { const u = new URL(e.link.trim()); if (/^https?:$/.test(u.protocol)) url = u.href; } catch { /* ليس رابطًا: يُكتب الاسم وحده */ }
    return `<${w}:p>${look.ppr}${url ? `<${w}:hyperlink${local} r:id="${addLink(url)}" ${w}:history="1">${runs(e.name, look, true)}</${w}:hyperlink>` : runs(e.name, look)}</${w}:p>${e.note?.trim() ? `<${w}:p>${look.ppr}${runs(e.note.trim(), look)}</${w}:p>` : ''}`;
  };
  const empty = (p: El): boolean => !d.text(p).trim() && !/<\w+:(?:drawing|pict|object|fldChar|fldSimple|sectPr|br|bookmarkStart|hyperlink|sdt)\b/.test(d.raw(p));
  const sameUrl = (a: string, b: string): boolean => { const f = (u: string) => { try { return new URL(u.trim()).href.replace(/[/?&]+$/, ''); } catch { return u.trim(); } }; return !!a.trim() && f(a) === f(b); };

  for (const row of scan.rows) {
    const near = row.levels.flat().flatMap((c) => d.kids(c, 'p')).find((p) => d.text(p).trim()), size = near ? looksOf(near) : undefined; // خانة فارغة تمامًا: نأخذ حجم الخط من جارتها
    const here = row.ev.flatMap((c) => d.kids(c, 'p').map((p, i, all) => ({ c, p, i, all, m: markOf(d.text(p)) })));
    const gone = new Set<El>(), labelled = here.some((x) => x.m);
    /** يكتب بعد آخر سطر مكتوب، ويأخذ مكان السطور الفارغة التي تليه. */
    const write = (list: { p: El }[], lines: string[]) => {
      let k = list.length - 1;
      while (k > 0 && empty(list[k].p)) k--;
      let at = list[k].p.e, left = lines.length;
      if (k === 0 && empty(list[0].p) && !gone.has(list[0].p)) { const p = list[0].p; d.put(p.s, lines.join(''), p.e - p.s); gone.add(p); left--; } else { for (; k + 1 < list.length && gone.has(list[k + 1].p); k++) at = list[k + 1].p.e; d.put(at, lines.join('')); }
      for (k++; k < list.length && left > 0 && list[k].p.s === at && !gone.has(list[k].p); k++, left--) { const p = list[k].p; d.put(p.s, '', p.e - p.s); gone.add(p); at = p.e; }
    };
    for (const exp of exps) {
      const w1 = want(row.codes, exp), at = here.findIndex((x) => x.m === exp);
      const stop = at < 0 ? -1 : here.findIndex((x, i) => i > at && (x.m !== 0 || x.c !== here[at].c)), part = at < 0 ? here : here.slice(at, stop < 0 ? undefined : stop);
      const said = plain(part.map((x) => d.text(x.p)).join(' \n ')), urls = part.flatMap((x) => d.all(x.p, 'hyperlink')).map((h) => targets.get(d.attr(h, 'r:id') ?? '') ?? '').filter(Boolean);
      const fresh = w1.items.filter((e) => !urls.some((u) => sameUrl(u, e.link)) && !(plain(e.name).length > 5 && said.includes(plain(e.name))));
      out.had += w1.items.length - fresh.length;
      if (!w1.items.length) out.rows += 1;
      if (!fresh.length || !row.ev.length) continue;
      const own = looksOf((at >= 0 ? here[at] : here.find((x) => x.m) ?? here.find((x) => d.text(x.p).trim()) ?? here[0])?.p), look = own.size || own.font || !size ? own : { ...own, font: size.font, size: size.size }, lines = fresh.map((e) => line(e, look));
      out.added += fresh.length;
      if (at >= 0) write(part, lines);
      else if (!labelled && row.ev.length >= Math.max(2, exps.length)) write(here.filter((x) => x.c === row.ev[exp - 1]), lines); // لكل خبرة خلية بلا عنوان
      else write(here.filter((x) => x.c === row.ev[row.ev.length - 1]), [`<${w}:p>${look.ppr}${runs(`الخبرة ${NAMES[exp]}:`, look)}</${w}:p>`, ...lines]);
    }

    // المستوى: خلية مظللة بلون الخبرة. ما ظلله صاحب النموذج بيده يبقى كما هو.
    const marked = new Set(row.levels.flatMap((list, i) => list.flatMap((c) => [...d.all(c, 'highlight').map((h) => hueOf(d.val(h) ?? '')), ...d.all(c, 'shd').map((s) => (d.attr(s, `${w}:fill`) ?? '').toUpperCase()).filter((f) => f !== design[i]).map(hueOf)])));
    const byCell = new Map<number, Exp[]>();
    for (const exp of exps) { const v = want(row.codes, exp).level; if (v && row.levels[v - 1]?.length && !marked.has(exp)) { byCell.set(v - 1, [...(byCell.get(v - 1) ?? []), exp]); out.levels += 1; } }
    for (const [i, list] of byCell) {
      for (const c of row.levels[i]) shadeCell(d, c, COLOR[list[0]]);
      const texts = row.levels[i].flatMap((c) => d.all(c, 'r')).filter((r) => d.text(r).trim()), rest = list.slice(1);
      texts.forEach((r, k) => { const exp = rest[Math.min(rest.length - 1, Math.floor((k * rest.length) / texts.length))]; if (exp) shadeRun(d, r, COLOR[exp]); });
    }
  }
  fillWho(d, who, looksOf, runs);
  const xml = d.done();
  return { xml, rels: links.length ? rels.replace(/<\/Relationships>\s*$/, `${links.join('')}</Relationships>`) : rels, ...out };
}

const before = (d: Doc, el: El, names: string[]): number => { let at = el.o; for (const k of el.k) if (names.some((n) => d.is(k, n))) at = k.e; return at; };

function shadeCell(d: Doc, tc: El, fill: string): void {
  const w = d.p, shd = `<${w}:shd ${w}:val="clear" ${w}:color="auto" ${w}:fill="${fill}"/>`, pr = d.kid(tc, 'tcPr');
  if (!pr) { d.put(tc.o, `<${w}:tcPr>${shd}</${w}:tcPr>`); return; }
  if (pr.o === pr.e) { d.put(pr.s, `<${w}:tcPr>${shd}</${w}:tcPr>`, pr.e - pr.s); return; }
  const old = d.kid(pr, 'shd');
  if (old) d.put(old.s, shd, old.e - old.s); else d.put(before(d, pr, ['cnfStyle', 'tcW', 'gridSpan', 'hMerge', 'vMerge', 'tcBorders']), shd);
}
function shadeRun(d: Doc, r: El, fill: string): void {
  const w = d.p, shd = `<${w}:shd ${w}:val="clear" ${w}:color="auto" ${w}:fill="${fill}"/>`, pr = d.kid(r, 'rPr');
  if (!pr) { d.put(r.o, `<${w}:rPr>${shd}</${w}:rPr>`); return; }
  if (pr.o === pr.e) { d.put(pr.s, `<${w}:rPr>${shd}</${w}:rPr>`, pr.e - pr.s); return; }
  const old = d.kid(pr, 'shd');
  if (old) { d.put(old.s, shd, old.e - old.s); return; }
  const late = pr.k.find((k) => ['fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath', 'rPrChange'].some((n) => d.is(k, n)));
  d.put(late ? late.s : pr.c, shd);
}

/** خانات أول النموذج: الاسم والرقم واسم المدرّس، إن كانت فارغة بعد النقطتين. */
function fillWho(d: Doc, who: Record<'name' | 'number' | 'guide', string>, looksOf: (p: El) => { font: string; size: string }, runs: (t: string, look: { font: string; size: string }) => string): void {
  const spots: [RegExp, string][] = [
    [/^(?:اسم )?(?:ال)?(?:معلم|طالب)(?:\s?\/?\s?ه)?(?: (?:ال)?(?:طالب|معلم)(?:\s?\/?\s?ه)?)?\s*[:：]\s*[.…_]*$/, who.name],
    [/^(?:الرقم|رقم) (?:الاكاديمي|الجامعي|الطالب)\s*[:：]\s*[.…_]*$/, who.number],
    [/^(?:اسم )?(?:مدرس|مدرب|المشرف|مشرف)(?:\s?\/?\s?ه)?(?: (?:المعلمين|الاكاديمي|الجامعي))?\s*[:：]\s*[.…_]*$/, who.guide],
  ];
  const used = new Set<number>();
  for (const p of d.all(d.root, 'p')) {
    const t = plain(d.text(p));
    if (!t || t.length > 60) continue;
    const i = spots.findIndex(([x, v], k) => !used.has(k) && v.trim() && x.test(t));
    if (i < 0) continue;
    used.add(i);
    d.put(p.c, runs(` ${spots[i][1].trim()}`, looksOf(p)));
  }
}
