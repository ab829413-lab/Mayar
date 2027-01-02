// مجلدات الأدلة كما ستظهر في OneDrive: خبرة، ثم بند برقمه واسمه، وفيه ملفاته.
import { ITEM, ITEMS, Item } from '../data/items';
import { EXPS } from '../data/self';
import { paperName } from './compose';
import { buildDocx } from './docx';
import { evidenceBlocks } from './evidencedoc';
import { evidencesOf, expsFor, itemIdsOf } from './items';
import { Box, Paper } from './model';
import { Jpeg, imagesPdf } from './pdf';
import { Part, plainPart, writeZip } from './zip';

/** اسم يقبله ويندوز وOneDrive: بلا رموز ممنوعة، ولا نقطة أو مسافة في آخره. */
export const safeName = (s: string, max = 80): string => [...s.replace(/\s*[:：]\s*/g, ' ').replace(/[\\/*?"<>|#%\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').replace(/[.\s]+$/, '').replace(/^[.\s~]+/, '');
const codeOf = (x: Item): string => [...x.codes].sort().join(' و');
export const folderOf = (x: Item): string => safeName(`${codeOf(x)} ${x.name}`);
/** اسم ملف الدليل: رقم أول بند يثبته، ثم اسمه. */
export const fileNameOf = (p: Paper): string => { const ids = itemIdsOf(p), x = ITEMS.find((i) => ids.includes(i.id)); return safeName(`${x ? `${[...x.codes].sort()[0]} ` : ''}${paperName(p, true)}`) || 'دليل'; };

const ROOT = 'أداة التقييم';
export type GetPhoto = (id: string) => Promise<Jpeg | undefined>;
export const photosOf = async (p: Paper, photo: GetPhoto): Promise<Jpeg[]> => (await Promise.all(p.photos.map((id) => photo(id).catch(() => undefined)))).filter((x): x is Jpeg => !!x);

/** كل المجلدات جاهزة، وملفات الصور في أماكنها، وفهرس بالأدلة وروابطها. */
export async function foldersZip(box: Box, photo: GetPhoto): Promise<{ blob: Blob; files: number; folders: number }> {
  const parts: Part[] = [], used = new Set<string>(), none = new Uint8Array(0), dir = (name: string) => parts.push(plainPart(`${name}/`, none));
  let files = 0, folders = 0;
  dir(ROOT);
  for (const exp of expsFor(box)) {
    const top = `${ROOT}/${EXPS[exp - 1].name}`, list = evidencesOf(box, exp);
    dir(top);
    for (const x of [...ITEMS].sort((a, b) => (codeOf(a) < codeOf(b) ? -1 : 1))) { dir(`${top}/${folderOf(x)}`); folders += 1; }
    for (const p of list) {
      const pics = await photosOf(p, photo);
      if (!pics.length) continue;
      const first = ITEMS.find((i) => itemIdsOf(p).includes(i.id)), at = first ? `${top}/${folderOf(ITEM[first.id])}` : top, base = fileNameOf(p);
      let name = `${at}/${base}.pdf`;
      for (let n = 2; used.has(name); n++) name = `${at}/${base} ${n}.pdf`;
      used.add(name); files += 1;
      parts.push(plainPart(name, new Uint8Array(await imagesPdf(pics, paperName(p, true)).arrayBuffer())));
    }
  }
  const who = box.who.name.trim(), index = buildDocx(evidenceBlocks(box), { title: 'فهرس الأدلة', author: who, header: who ? `فهرس الأدلة، ${who}` : 'فهرس الأدلة', landscape: true });
  parts.push(plainPart(`${ROOT}/فهرس الأدلة.docx`, new Uint8Array(await index.arrayBuffer())));
  return { blob: writeZip(parts, 'application/zip'), files, folders };
}
