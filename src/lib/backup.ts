import { restoreBox } from './merge';
import { Box, papersOf, today } from './model';
import { OLD_KEYS, importOld } from './oldversion';
import { addPhoto, getPhoto } from './photos';
import { readBox, store } from './store';
import { saveFile } from './env';

const toB64 = (b: ArrayBuffer): string => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const fromB64 = (s: string): ArrayBuffer => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; };

/** ملف واحد فيه كل شيء: النصوص والصور. */
export async function saveBackup(box: Box): Promise<void> {
  const photos: Record<string, { w: number; h: number; d: string }> = {};
  for (const id of new Set(papersOf(box).flatMap((p) => p.photos))) { const f = await getPhoto(id).catch(() => undefined); if (f) photos[id] = { w: f.w, h: f.h, d: toB64(f.data) }; }
  saveFile(new Blob([JSON.stringify({ app: 'mayar', v: 3, at: Date.now(), box: { ...box, synced: {}, syncedWho: 0 }, photos })], { type: 'application/json' }), `معيار نسخة ${today()}.json`);
}

/** يعيد عدد الأوراق التي أُضيفت، أو ‎-1 إذا لم يكن الملف نسخة من معيار. */
export async function loadBackup(file: File): Promise<number> {
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(await file.text()) as Record<string, unknown>; } catch { return -1; }
  const state = (raw.state ?? raw.portfolio ?? raw) as Record<string, unknown>;
  const box = readBox(raw.box) ?? (state?.records ? importOld((k) => (k === OLD_KEYS.main ? JSON.stringify(state) : null)) : null); // نسخ الإصدار السابق تُقبل أيضًا
  if (!box) return -1;
  const photos = (raw.photos ?? {}) as Record<string, { w: number; h: number; d: string }>;
  for (const [id, p] of Object.entries(photos)) if (/^f[0-9a-z]+$/.test(id) && !(await getPhoto(id).catch(() => undefined))) await addPhoto({ data: fromB64(p.d), w: p.w, h: p.h }, id).catch(() => id);
  store.backup('restore');
  let added = 0;
  store.commit((b) => { const r = restoreBox(b, box); added = r.added; return r.box; });
  return added;
}
