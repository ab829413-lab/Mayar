import { Box, OLDER_LIMIT, Paper, Who, hasContent, papersOf, tick } from './model';
import { mergeSelf } from './self';

/** ما يراه الطالب من الورقة؛ الصور خارج المقارنة لأنها لا تنتقل بين الأجهزة. */
const face = (p: Paper): string =>
  JSON.stringify([p.kind, p.topic, p.grade, p.date, p.link, p.change.slice().sort(), p.done, p.old ?? null, p.name ?? '', p.exp ?? 1, p.rows ? p.rows.slice().sort() : null, p.note?.trim() ?? '',
    Object.entries(p.a).filter(([, x]) => x.no || x.p.length || x.own || x.text).sort(([x], [y]) => (x < y ? -1 : 1)).map(([c, x]) => [c, x.p.slice().sort(), x.own ?? '', !!x.no, x.text ?? ''])]);
export const sameFace = (x: Paper, y: Paper): boolean => face(x) === face(y);

const union = (x: string[], y: string[]): string[] => [...new Set([...x, ...y])];

export function addOlder(older: Paper[], ...items: Paper[]): Paper[] {
  const seen = new Set<string>();
  return [...items.filter(hasContent), ...older]
    .filter((p) => { const k = `${p.id}@${p.at}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, OLDER_LIMIT);
}

/** يجمع نسختين من ملف الشخص نفسه (تبويبان مفتوحان، أو نسخة محفوظة). لا يُسقط ورقة إلا إذا حذفها صاحبها بعد آخر تعديل. */
export function mergeBoxes(a: Box, b: Box): Box {
  const gone: Record<string, number> = { ...a.gone };
  for (const [id, t] of Object.entries(b.gone)) gone[id] = Math.max(gone[id] ?? 0, t);
  const papers: Record<string, Paper> = {};
  for (const id of union(Object.keys(a.papers), Object.keys(b.papers))) {
    const x = a.papers[id], y = b.papers[id];
    const win = !x ? y : !y ? x : y.at > x.at ? y : x;
    if ((gone[id] ?? 0) >= win.at) continue;
    papers[id] = x && y ? { ...win, photos: win.photos.length ? win.photos : union(x.photos, y.photos) } : win;
    delete gone[id];
  }
  const forms = { ...a.forms, ...b.forms };
  const synced: Record<string, number> = { ...a.synced };
  for (const [id, t] of Object.entries(b.synced)) synced[id] = Math.max(synced[id] ?? 0, t);
  return {
    v: 3, started: a.started || b.started, who: b.who.at > a.who.at ? b.who : a.who, papers, gone, synced, forms, self: mergeSelf(a.self, b.self),
    older: addOlder([...a.older, ...b.older].sort((x, y) => y.at - x.at)), syncedWho: Math.max(a.syncedWho, b.syncedWho),
  };
}

export interface CloudSide {
  papers: Record<string, Paper>;
  gone: Record<string, number>;
  who: Partial<Who> | null;
}

/** يدخل ما في الحساب إلى ما على الجهاز. كل ما يُستبدل تبقى نسخته في box.older. */
export function mergeCloud(box: Box, cloud: CloudSide, complete: boolean): Box {
  const papers = { ...box.papers }, gone = { ...box.gone }, synced = { ...box.synced };
  let older = box.older;
  for (const [id, c] of Object.entries(cloud.papers)) {
    const l = papers[id];
    if (gone[id] !== undefined) {
      if (gone[id] >= c.at) { synced[id] = c.at; continue; } // حُذفت هنا بعد آخر تعديل: سيُرسل الحذف
      delete gone[id]; // عُدّلت على جهاز آخر بعد حذفها هنا: تعود
    }
    if (!l) { papers[id] = c; synced[id] = c.at; continue; }
    if (c.at === l.at || sameFace(l, c)) {
      papers[id] = { ...l, at: c.at, away: Math.max(0, (c.away ?? 0) - l.photos.length) || undefined };
      synced[id] = c.at;
    } else if (c.at > l.at) {
      if (l.at !== synced[id]) older = addOlder(older, l); // هنا تعديل لم يُرسل: نحفظ نسخته
      papers[id] = { ...c, photos: l.photos, away: Math.max(0, (c.away ?? 0) - l.photos.length) || undefined };
      synced[id] = c.at;
    } else if (c.at !== synced[id]) {
      older = addOlder(older, c); // في الحساب تعديل لم يره هذا الجهاز: نحفظ نسخته قبل أن تُستبدل
      synced[id] = c.at;
    }
  }
  for (const [id, t] of Object.entries(cloud.gone)) {
    if (cloud.papers[id]) continue;
    const l = papers[id];
    if (l && l.at <= t) { older = addOlder(older, l); delete papers[id]; delete synced[id]; gone[id] = Math.max(gone[id] ?? 0, t); }
    else if (l) delete synced[id]; // عُدّلت هنا بعد حذفها هناك: تبقى وتُرسل من جديد
  }
  // ورقة كانت في الحساب واختفت دون سجل حذف: لا نحذفها، نعيد رفعها.
  if (complete) for (const id of Object.keys(synced)) if (!cloud.papers[id]) delete synced[id];

  let who = box.who, syncedWho = box.syncedWho;
  if (cloud.who) {
    const mineWins = box.who.at > box.syncedWho;
    who = { ...box.who };
    for (const [k, v] of Object.entries(cloud.who)) {
      if (k === 'at' || typeof v !== 'string' || !v.trim()) continue;
      const cur = (box.who as unknown as Record<string, unknown>)[k];
      if (!mineWins || !String(cur ?? '').trim()) (who as unknown as Record<string, unknown>)[k] = v;
    }
    if (!mineWins) syncedWho = who.at;
  }
  return { ...box, papers, gone, synced, older, who, syncedWho, started: box.started || Object.values(papers).some((p) => p.kind !== 'old') };
}

export interface Plan { put: Paper[]; drop: string[]; who: boolean }

/** ما الذي ينتظر الإرسال إلى الحساب؟ */
export function pendingOf(box: Box): Plan {
  return {
    put: papersOf(box).filter((p) => hasContent(p) && box.synced[p.id] !== p.at),
    drop: Object.keys(box.gone).filter((id) => box.synced[id] !== undefined),
    who: box.who.at > box.syncedWho,
  };
}

export const removePaper = (box: Box, id: string): Box => {
  const p = box.papers[id];
  if (!p) return box;
  const papers = { ...box.papers };
  delete papers[id];
  return { ...box, papers, gone: { ...box.gone, [id]: tick(p.at) }, older: addOlder(box.older, p) };
};

/** يعيد ورقة من السلة كورقة جديدة، حتى لا يحذفها سجل حذف قديم. */
export const revive = (box: Box, old: Paper, id: string): Box => {
  const now = Date.now();
  return { ...box, papers: { ...box.papers, [id]: { ...old, id, at: now } }, older: box.older.filter((p) => !(p.id === old.id && p.at === old.at)) };
};

/** يرجع نسخة محفوظة في ملف: يضيف ما نقص، ولا يمسح شيئًا موجودًا. */
export function restoreBox(cur: Box, file: Box): { box: Box; added: number } {
  const papers = { ...cur.papers }, gone = { ...cur.gone };
  let older = cur.older, added = 0;
  for (const p of papersOf(file)) {
    const here = papers[p.id];
    if (!here) {
      papers[p.id] = gone[p.id] !== undefined ? { ...p, at: tick(gone[p.id]) } : p;
      delete gone[p.id]; added += 1;
    } else if (sameFace(here, p)) { if (p.photos.length && !here.photos.length) papers[p.id] = { ...here, photos: p.photos }; } else if (p.at > here.at) { older = addOlder(older, here); papers[p.id] = p; added += 1; } else older = addOlder(older, p);
  }
  return { added, box: { ...cur, started: true, papers, gone, older, who: cur.who.name || cur.who.at > file.who.at ? cur.who : { ...file.who, at: tick(cur.who.at) }, forms: { ...file.forms, ...cur.forms }, self: mergeSelf(cur.self, file.self) } };
}
