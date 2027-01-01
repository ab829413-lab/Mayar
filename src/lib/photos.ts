import { newId } from './model';

export interface Photo { id: string; data: ArrayBuffer; w: number; h: number; at: number }
const STORE = 'photos';
let opening: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('mayar', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => { r.result.onclose = () => { opening = null; }; ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  });
  return opening;
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, no) => {
    const tx = d.transaction(STORE, mode);
    const r = fn(tx.objectStore(STORE));
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => no(tx.error ?? r.error);
  });
}

const MAX = 1700;
/** يصغّر الصورة ويعدل دورانها، ويحوّلها إلى JPEG. */
export async function shrink(file: Blob): Promise<{ data: ArrayBuffer; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    return { ...(await encode(c)), w, h };
  } finally { URL.revokeObjectURL(url); }
}
export async function encode(c: HTMLCanvasElement): Promise<{ data: ArrayBuffer }> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new Error('encode');
  return { data: await blob.arrayBuffer() };
}

export async function addPhoto(p: { data: ArrayBuffer; w: number; h: number }, id = newId('f')): Promise<string> {
  await run('readwrite', (s) => s.put({ id, ...p, at: Date.now() }));
  void navigator.storage?.persist?.().catch(() => false);
  return id;
}
export const getPhoto = (id: string): Promise<Photo | undefined> => run('readonly', (s) => s.get(id) as IDBRequest<Photo | undefined>);

/** يحذف الصور التي لم تعد أي ورقة تشير إليها منذ أكثر من شهر. */
export async function tidyPhotos(used: Set<string>): Promise<void> {
  const all = await run('readonly', (s) => s.getAll() as IDBRequest<Photo[]>);
  for (const p of all) if (!used.has(p.id) && Date.now() - p.at > 30 * 864e5) await run('readwrite', (s) => s.delete(p.id));
}
