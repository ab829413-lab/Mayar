// كاتب ملفات Word صغير (docx) بلا مكتبات: نص من اليمين لليسار، جداول، صور، روابط، وترقيم صفحات.

export interface Run { t: string; b?: boolean; i?: boolean; size?: number; color?: string; url?: string; to?: string }
export type Text = string | Run | Run[];
type Style = 'Title' | 'Subtitle' | 'Heading1' | 'Heading2' | 'Heading3' | 'Caption' | 'Small' | 'Poster';
export interface Para { p: Text; style?: Style; align?: 'center'; id?: string; keep?: boolean; before?: number; after?: number; line?: boolean }
export interface Cell { c: Text | Para[]; fill?: string; span?: number; center?: boolean }
export interface Table { table: (Text | Cell)[][]; cols: number[]; head?: boolean; rowHeight?: number; split?: boolean }
export interface Picture { jpeg: ArrayBuffer; w: number; h: number; alt: string; maxH?: number }
export type Block = Para | Table | Picture | 'page';

export interface DocOptions { title: string; author: string; header?: string; landscape?: boolean; pageNumbers?: boolean }

const esc = (s: string): string =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const GREEN = '0E5A52';
// الأرقام واللاتيني في قطعة مستقلة حتى لا ينقلب ترتيبها داخل السطر العربي.
const WORD = "[A-Za-z0-9]+(?:[.,:/@%+&_'’-]+[A-Za-z0-9]+)*%?";
const LATIN = new RegExp(`(${WORD}(?: +${WORD})*)`);

function runXml(r: Run): string {
  const props = (rtl: boolean) =>
    `<w:rPr>${r.url || r.to ? '<w:rStyle w:val="Hyperlink"/>' : ''}${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}${r.color ? `<w:color w:val="${r.color}"/>` : ''}${r.size ? `<w:sz w:val="${r.size}"/><w:szCs w:val="${r.size}"/>` : ''}${rtl ? '<w:rtl/>' : ''}</w:rPr>`;
  return r.t.split(LATIN).map((s, i) => (s ? `<w:r>${props(i % 2 === 0)}<w:t xml:space="preserve">${esc(s)}</w:t></w:r>` : '')).join('');
}

const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array): number => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files: [string, Uint8Array][], now = new Date()): Blob {
  const enc = new TextEncoder(), parts: BlobPart[] = [], dir: Uint8Array[] = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let at = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, s]) => (s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    parts.push(h.buffer, n, data as BlobPart);
    const c = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, n.length, 2], [42, at, 4]].forEach(([o, v, s]) => (s === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true)));
    const e = new Uint8Array(46 + n.length); e.set(new Uint8Array(c.buffer)); e.set(n, 46); dir.push(e);
    at += 30 + n.length + data.length;
  }
  const size = dir.reduce((s, d) => s + d.length, 0), end = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, at, 4]].forEach(([o, v, s]) => (s === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
  return new Blob([...parts, ...(dir as BlobPart[]), end.buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export function buildDocx(blocks: Block[], opt: DocOptions): Blob {
  const rels: string[] = [], media: [string, Uint8Array][] = [], marks = new Map<string, number>();
  let ids = 0;
  const width = opt.landscape ? 14570 : 9638;
  const addRel = (type: string, target: string, external = false): string => {
    const id = `rId${rels.length + 10}`;
    rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${esc(target)}"${external ? ' TargetMode="External"' : ''}/>`);
    return id;
  };
  const text = (t: Text): string =>
    (Array.isArray(t) ? t : [typeof t === 'string' ? { t } : t]).map((r) => {
      if (r.url) { let ok = ''; try { ok = new URL(r.url).href; } catch { /* ليس رابطًا */ } if (/^https?:/.test(ok)) return `<w:hyperlink r:id="${addRel('hyperlink', ok, true)}" w:history="1">${runXml(r)}</w:hyperlink>`; return runXml({ ...r, url: undefined }); }
      if (r.to) return `<w:hyperlink w:anchor="${r.to}" w:history="1">${runXml(r)}</w:hyperlink>`;
      return runXml(r);
    }).join('');
  const para = (b: Para, center = false): string => {
    const spacing = b.before !== undefined || b.after !== undefined ? `<w:spacing${b.before !== undefined ? ` w:before="${b.before}"` : ''}${b.after !== undefined ? ` w:after="${b.after}"` : ''}/>` : '';
    let inner = text(b.p);
    if (b.id) { const n = marks.size + 1; marks.set(b.id, n); inner = `<w:bookmarkStart w:id="${n}" w:name="${b.id}"/>${inner}<w:bookmarkEnd w:id="${n}"/>`; }
    return `<w:p><w:pPr>${b.style ? `<w:pStyle w:val="${b.style}"/>` : ''}${b.keep ? '<w:keepNext/>' : ''}${b.line ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="6" w:color="9DB0A8"/></w:pBdr>' : ''}<w:bidi/>${spacing}${b.align === 'center' || center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${inner}</w:p>`;
  };
  const table = (t: Table): string => {
    const total = t.cols.reduce((a, b) => a + b, 0), cols = t.cols.map((c) => Math.round((c / total) * width));
    cols[cols.length - 1] += width - cols.reduce((a, b) => a + b, 0);
    const rows = t.table.map((row, ri) => {
      let ci = 0;
      const cells = row.map((raw) => {
        const c: Cell = typeof raw === 'object' && !Array.isArray(raw) && 'c' in raw ? raw : { c: raw as Text };
        const span = c.span ?? 1, w = cols.slice(ci, ci + span).reduce((a, b) => a + b, 0);
        ci += span;
        const head = t.head && ri === 0;
        const body = Array.isArray(c.c) && c.c.length && 'p' in (c.c[0] as object) ? (c.c as Para[]) : [{ p: c.c as Text }];
        const xml = body.map((p) => para({ after: 0, ...p, p: head && typeof p.p === 'string' ? { t: p.p, b: true } : p.p }, c.center)).join('');
        return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${c.fill || head ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill ?? 'E3ECE7'}"/>` : ''}<w:vAlign w:val="${t.rowHeight && !head ? 'top' : 'center'}"/></w:tcPr>${xml}</w:tc>`;
      }).join('');
      const tr = `${t.split ? '' : '<w:cantSplit/>'}${t.rowHeight && !(t.head && ri === 0) ? `<w:trHeight w:val="${t.rowHeight}" w:hRule="atLeast"/>` : ''}${t.head && ri === 0 ? '<w:tblHeader/>' : ''}`;
      return `<w:tr>${tr ? `<w:trPr>${tr}</w:trPr>` : ''}${cells}</w:tr>`;
    }).join('');
    return `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:bidiVisual/><w:tblW w:w="${width}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${cols.map((c) => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>${para({ p: '', after: 60 })}`;
  };
  const picture = (b: Picture): string => {
    const n = ++ids, name = `image${n}.jpeg`, maxW = width * 635, maxH = (b.maxH ?? 21) * 360000;
    const k = Math.min(maxW / b.w, maxH / b.h), cx = Math.round(b.w * k), cy = Math.round(b.h * k);
    media.push([`word/media/${name}`, new Uint8Array(b.jpeg)]);
    const rel = addRel('image', `media/${name}`);
    return `<w:p><w:pPr><w:bidi/><w:spacing w:before="0" w:after="160"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${esc(b.alt)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="9DB0A8"/></a:solidFill></a:ln></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  const body = blocks.map((b) => (b === 'page' ? '<w:p><w:pPr><w:bidi/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>' : 'table' in b ? table(b) : 'jpeg' in b ? picture(b) : para(b))).join('');

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const field = (f: string) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${f} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const numbers = opt.pageNumbers !== false;
  const size = opt.landscape ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' : '<w:pgSz w:w="11906" w:h="16838"/>';
  const doc = `${X}<w:document ${NS}><w:body>${body}<w:sectPr>${opt.header ? '<w:headerReference w:type="default" r:id="rId3"/>' : ''}${numbers ? '<w:footerReference w:type="default" r:id="rId4"/>' : ''}${size}<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${opt.header ? '<w:titlePg/>' : ''}<w:bidi/></w:sectPr></w:body></w:document>`;

  const st = (id: string, name: string, ppr: string, rpr: string, next = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="${next}"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const sz = (n: number, color = '', bold = true) => `${bold ? '<w:b/><w:bCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
  const styles = `${X}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-JO"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="324" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:bidi/></w:pPr></w:style>'
    + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>'
    + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
    + st('Title', 'Title', '<w:spacing w:before="0" w:after="80" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/>', sz(52, GREEN))
    + st('Subtitle', 'Subtitle', '<w:spacing w:before="0" w:after="480"/><w:jc w:val="center"/>', sz(30, '4E655F', false))
    + st('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="360" w:after="160"/><w:outlineLvl w:val="0"/>', sz(34, GREEN))
    + st('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/>', sz(28, '16302B'))
    + st('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="220" w:after="60"/><w:outlineLvl w:val="2"/>', sz(24, GREEN))
    + st('Caption', 'caption', '<w:keepNext/><w:spacing w:before="200" w:after="100"/>', sz(22, '16302B'))
    + st('Small', 'Small Note', '<w:spacing w:after="80"/>', sz(20, '4E655F', false), 'Small')
    + st('Poster', 'Poster Line', '<w:spacing w:before="260" w:after="260"/>', sz(54, '16302B'), 'Poster')
    + st('Header', 'header', '<w:spacing w:after="0"/>', sz(18, '4E655F', false), 'Header') + st('Footer', 'footer', '<w:spacing w:after="0"/><w:jc w:val="center"/>', sz(18, '4E655F', false), 'Footer')
    + `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${GREEN}"/><w:u w:val="single"/></w:rPr></w:style>`
    + `<w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="9DB0A8"/>`).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const settings = `${X}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="en-US" w:bidi="ar-JO"/></w:settings>`;
  const now = new Date().toISOString().slice(0, 19) + 'Z';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
  const part = (n: string, t: string) => `<Override PartName="${n}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`;
  const files: [string, string][] = [
    ['[Content_Types].xml', `${X}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/>${part('/word/document.xml', 'document.main')}${part('/word/styles.xml', 'styles')}${part('/word/settings.xml', 'settings')}${opt.header ? part('/word/header1.xml', 'header') : ''}${numbers ? part('/word/footer1.xml', 'footer') : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PKG}/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`],
    ['docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="${PKG}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(opt.title)}</dc:title><dc:creator>${esc(opt.author)}</dc:creator><cp:lastModifiedBy>${esc(opt.author)}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', `${X}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application></Properties>`],
    ['word/document.xml', doc], ['word/styles.xml', styles], ['word/settings.xml', settings],
  ];
  if (opt.header) files.push(['word/header1.xml', `${X}<w:hdr ${NS}><w:p><w:pPr><w:pStyle w:val="Header"/><w:bidi/></w:pPr>${runXml({ t: opt.header })}</w:p></w:hdr>`]);
  if (numbers) files.push(['word/footer1.xml', `${X}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:bidi/></w:pPr>${field('PAGE')}</w:p></w:ftr>`]);
  files.push(['word/_rels/document.xml.rels', `${X}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/settings" Target="settings.xml"/>${opt.header ? `<Relationship Id="rId3" Type="${REL}/header" Target="header1.xml"/>` : ''}${numbers ? `<Relationship Id="rId4" Type="${REL}/footer" Target="footer1.xml"/>` : ''}${rels.join('')}</Relationships>`]);
  const enc = new TextEncoder();
  return zip([...files.map(([n, s]): [string, Uint8Array] => [n, enc.encode(s)]), ...media]);
}
