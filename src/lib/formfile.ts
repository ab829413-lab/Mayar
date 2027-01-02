// نموذج المعلم نفسه: يبقى على جهازه وحده، ويُملأ من نسخته الأصلية في كل مرة.
import { DOCX_TYPE } from './docx';
import { Filled, Scan, WORD_NS, fillForm, scanForm } from './formfill';
import { KNOWN, expsFor, wanted } from './items';
import type { Box } from './model';
import { Doc } from './xml';
import { Part, packedPart, readZip, unpack, writeZip } from './zip';

export interface FormFile { owner: string; name: string; data: ArrayBuffer; at: number }
const STORE = 'files';
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => { const r = indexedDB.open('mayar-form', 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'owner' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try { return await new Promise<T>((ok, no) => { const tx = d.transaction(STORE, mode), r = fn(tx.objectStore(STORE)); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error ?? r.error); }); } finally { d.close(); }
}
export const keepForm = (f: FormFile): Promise<unknown> => run('readwrite', (s) => s.put(f));
export const storedForm = (owner: string): Promise<FormFile | undefined> => run('readonly', (s) => s.get(owner) as IDBRequest<FormFile | undefined>);

/** لماذا لم نستطع استخدام الملف. */
export type Refusal = 'pdf' | 'old' | 'other' | 'rows';
export class FormError extends Error { constructor(readonly why: Refusal) { super(why); } }
export interface Opened { file: FormFile; parts: Part[]; main: string; xml: string; p: string; scan: Scan; /** وصف كل مستوى كما هو مكتوب في نموذج المعلم. */ says: Record<string, string[]> }

const text = (parts: Part[], name: string): string => { const p = parts.find((x) => x.name === name); return p ? new TextDecoder().decode(unpack(p)) : ''; };
const relsOf = (main: string): string => main.replace(/([^/]+)$/, '_rels/$1.rels');

export function openForm(file: FormFile): Opened {
  const b = new Uint8Array(file.data), sign = String.fromCharCode(...b.subarray(0, 4));
  if (sign === '%PDF') throw new FormError('pdf');
  if (sign === '\u00d0\u00cf\u0011\u00e0') throw new FormError('old'); // صيغة doc القديمة، أو ملف بكلمة مرور
  try {
    const parts = readZip(b), target = /<Relationship\b(?=[^>]*\/officeDocument")[^>]*\sTarget="\/?([^"]+)"/.exec(text(parts, '_rels/.rels'))?.[1] ?? 'word/document.xml', xml = text(parts, target), p = WORD_NS.exec(xml)?.[1];
    if (!p) throw new FormError('other');
    const d = new Doc(xml, p), scan = scanForm(d, KNOWN);
    if (scan.rows.length < 5) throw new FormError('rows');
    const says = Object.fromEntries(scan.rows.flatMap((r) => { const t = r.levels.map((l) => l.map((c) => d.text(c)).join(' ').replace(/\s+/g, ' ').trim()); return t.every(Boolean) ? r.codes.map((c) => [c, t] as const) : []; }));
    return { file, parts, main: target, xml, p, scan, says };
  } catch (e) { throw e instanceof FormError ? e : new FormError('other'); }
}

export async function fillFile(o: Opened, box: Box): Promise<{ blob: Blob; info: Filled }> {
  const d = new Doc(o.xml, o.p), rels = relsOf(o.main), old = text(o.parts, rels) || '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>', w = box.who;
  const info = fillForm(d, old.replace(/<Relationships([^>]*)\/>/, '<Relationships$1></Relationships>'), scanForm(d, KNOWN), wanted(box), { name: w.name, number: w.number, guide: w.supervisor }, expsFor(box));
  const enc = new TextEncoder(), fresh = new Map([[o.main, info.xml], [rels, info.rels]]), parts = o.parts.some((p) => p.name === rels) ? o.parts : [...o.parts, { name: rels } as Part];
  return { blob: writeZip(await Promise.all(parts.map((p) => (fresh.has(p.name) ? packedPart(p.name, enc.encode(fresh.get(p.name)!)) : p))), DOCX_TYPE), info };
}
