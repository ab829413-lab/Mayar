import { ITEM } from '../data/items';
import { Box, Paper, emptyBox, emptyWho, papersOf } from './model';
import { mergeBoxes } from './merge';
import { OLD_KEYS, importOld } from './oldversion';
import { cleanSelf } from './self';

export type Owner = 'guest' | `u:${string}`;
const PRE = 'mayar3:';
const keyOf = (o: Owner): string => PRE + o;
const BACKUPS = 5;

interface Backup { at: number; why: string; box: Box }

const ls = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string): boolean { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k: string): void { try { localStorage.removeItem(k); } catch { /* التخزين مغلق */ } },
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** يقبل أي نسخة محفوظة ويكمل الناقص فيها بدل أن يرفضها. */
export function readBox(raw: unknown): Box | null {
  if (!isObj(raw) || raw.v !== 3 || !isObj(raw.papers)) return null;
  const clean = (p: unknown): Paper | null => {
    if (!isObj(p) || !text(p.id) || !text(p.kind)) return null;
    const a: Paper['a'] = {};
    if (isObj(p.a)) for (const [c, x] of Object.entries(p.a)) if (isObj(x)) a[c] = { ...(x as object), p: Array.isArray(x.p) ? x.p.filter((k): k is string => typeof k === 'string') : [] };
    const rows = Array.isArray(p.rows) ? p.rows.filter((x): x is string => typeof x === 'string' && !!ITEM[x]) : undefined;
    return {
      ...(p as unknown as Paper), name: text(p.name) || undefined, note: text(p.note) || undefined, exp: p.exp === 2 || p.exp === 3 ? p.exp : undefined, rows, topic: text(p.topic), grade: text(p.grade), date: text(p.date), link: text(p.link), a,
      photos: Array.isArray(p.photos) ? p.photos.filter((x): x is string => typeof x === 'string') : [], change: Array.isArray(p.change) ? p.change.filter((x): x is string => typeof x === 'string') : [],
      done: p.done === true, made: Number(p.made) || 1, at: Number(p.at) || 1,
    };
  };
  const box = emptyBox();
  for (const [id, p] of Object.entries(raw.papers)) { const c = clean(p); if (c) box.papers[id] = c; }
  const nums = (v: unknown): Record<string, number> => (isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number')) : {});
  return {
    ...box, started: raw.started === true, who: { ...emptyWho(), ...(isObj(raw.who) ? raw.who : {}) }, gone: nums(raw.gone), synced: nums(raw.synced),
    older: Array.isArray(raw.older) ? raw.older.map(clean).filter((p): p is Paper => !!p) : [], syncedWho: Number(raw.syncedWho) || 0, forms: nums(raw.forms), self: cleanSelf(raw.self),
  };
}
const parseBox = (raw: string | null): Box | null => { try { return readBox(JSON.parse(raw ?? '')); } catch { return null; } };

const readBackups = (o: Owner): Backup[] => {
  try { const v: unknown = JSON.parse(ls.get(`${PRE}bk:${o}`) ?? '[]'); return Array.isArray(v) ? v.flatMap((b) => { const box = isObj(b) ? readBox(b.box) : null; return box ? [{ at: Number(b.at) || 0, why: text(b.why), box }] : []; }) : []; } catch { return []; }
};

class Store {
  owner: Owner = 'guest';
  box: Box = emptyBox();
  /** false: المتصفح رفض الحفظ، ويجب أن يعرف الطالب ذلك. */
  saved = true;
  /** وُجد الملف تالفًا: restored عاد من نسخة احتياطية، lost لم نجد له نسخة. */
  damage: '' | 'restored' | 'lost' = '';
  private opened = false;
  private wrote: string | null = null;
  private timer = 0;
  private subs = new Set<() => void>();
  private snap = { owner: this.owner, box: this.box, saved: true, damage: '' as '' | 'restored' | 'lost' };

  subscribe = (cb: () => void): (() => void) => { this.subs.add(cb); return () => this.subs.delete(cb); };
  getSnapshot = (): typeof this.snap => this.snap;
  private emit(): void { this.snap = { owner: this.owner, box: this.box, saved: this.saved, damage: this.damage }; this.subs.forEach((f) => f()); }

  open(owner: Owner): void {
    this.flush();
    this.opened = true;
    this.owner = owner;
    const raw = ls.get(keyOf(owner));
    let box = parseBox(raw);
    this.damage = '';
    this.wrote = raw;
    if (raw && !box) {
      ls.set(`${keyOf(owner)}:bad`, raw); // لا نمسح الملف التالف
      box = readBackups(owner).sort((x, y) => y.at - x.at)[0]?.box ?? null;
      this.damage = box ? 'restored' : 'lost';
      if (box) { const fixed = JSON.stringify(box); if (ls.set(keyOf(owner), fixed)) this.wrote = fixed; }
    }
    this.box = box ?? emptyBox();
    ls.set(`${PRE}last`, owner);
    this.emit();
  }

  /** soft: الكتابة في خانة نص؛ تُحفظ بعد لحظة أو عند مغادرة الصفحة. */
  commit(fn: (b: Box) => Box, soft = false): void {
    const next = fn(this.box);
    if (next === this.box) return;
    this.box = next;
    clearTimeout(this.timer);
    if (soft) { this.timer = window.setTimeout(() => this.flush(), 250); this.emit(); } else { this.flush(); this.emit(); }
  }

  flush(): void {
    clearTimeout(this.timer);
    if (!this.opened) return;
    const key = keyOf(this.owner);
    const disk = ls.get(key);
    if (disk !== null && disk !== this.wrote) {
      const other = parseBox(disk); // تبويب آخر حفظ شيئًا: نجمع ولا نستبدل
      if (other) this.box = mergeBoxes(this.box, other);
    }
    const raw = JSON.stringify(this.box);
    if (raw === this.wrote) return;
    if (disk) this.dailyBackup(disk);
    let ok = ls.set(key, raw);
    if (!ok) { ls.del(`${PRE}bk:${this.owner}`); ok = ls.set(key, raw); }
    this.wrote = ok ? raw : this.wrote;
    if (this.saved !== ok) { this.saved = ok; this.emit(); }
  }

  /** تبويب آخر من المتصفح نفسه غيّر الملف. */
  onStorage = (e: StorageEvent): void => {
    if (e.key !== keyOf(this.owner) || e.newValue === null || e.newValue === this.wrote) return;
    const other = parseBox(e.newValue);
    if (!other) return;
    const before = JSON.stringify(this.box);
    this.box = mergeBoxes(this.box, other);
    this.wrote = e.newValue;
    if (JSON.stringify(this.box) !== before) this.emit();
  };

  private dailyBackup(disk: string): void {
    const list = readBackups(this.owner);
    const newest = list.reduce((m, b) => Math.max(m, b.at), 0);
    if (new Date(newest).toDateString() === new Date().toDateString()) return;
    const box = parseBox(disk);
    if (box && papersOf(box).length) this.writeBackup(list, 'day', box);
  }
  backup(why: string): void { if (papersOf(this.box).length) this.writeBackup(readBackups(this.owner), why, this.box); }
  private writeBackup(list: Backup[], why: string, box: Box): void {
    const next = [{ at: Date.now(), why, box }, ...list.sort((x, y) => y.at - x.at)];
    for (let n = BACKUPS; n > 0; n--) if (ls.set(`${PRE}bk:${this.owner}`, JSON.stringify(next.slice(0, n)))) return;
  }

  /** ملف الضيف على هذا الجهاز (قبل تسجيل الدخول). */
  guest(): Box | null { return parseBox(ls.get(keyOf('guest'))); }
  /** نقل أوراق الضيف إلى الحساب بعد أن أكد صاحبها أنها له. */
  claimGuest(): void {
    const g = this.guest();
    if (!g || this.owner === 'guest') return;
    this.backup('claim');
    this.commit((b) => mergeBoxes({ ...b, who: b.who.at ? b.who : g.who }, { ...g, synced: {}, syncedWho: 0 }));
    if (this.saved) { ls.set(`${PRE}guest:moved`, ls.get(keyOf('guest')) ?? ''); ls.del(keyOf('guest')); }
  }
  lastOwner(): Owner | null { return ls.get(`${PRE}last`) as Owner | null; }
  hasAccountsHere(): boolean { try { return Object.keys(localStorage).some((k) => k.startsWith(`${PRE}u:`)); } catch { return false; } }

  /** شواهد النسخة السابقة تدخل ملف من كان يستخدمها. تُعاد فقط إذا تغيّرت، كأن بقيت النسخة القديمة مفتوحة في تبويب آخر. */
  bringOld(): number {
    const raw = ls.get(OLD_KEYS.main) ?? '', mark = `${raw.length}:${[...raw].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)}`;
    if (ls.get(`${PRE}old`) === mark) return 0;
    const old = importOld((k) => ls.get(k));
    if (old) this.commit((b) => mergeBoxes(b.who.at ? b : { ...b, who: old.who }, old));
    if (this.saved) ls.set(`${PRE}old`, mark);
    return old ? papersOf(old).length : 0;
  }

  photoIds(): Set<string> {
    const ids = new Set<string>();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(PRE)) for (const m of (ls.get(k) ?? '').matchAll(/"(f[0-9a-z]{8,})"/g)) ids.add(m[1]);
    } catch { /* التخزين مغلق */ }
    return ids;
  }
}

export const store = new Store();
