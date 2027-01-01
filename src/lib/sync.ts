import { mergeCloud, pendingOf } from './merge';
import type { Cloud } from './firebase';
import { Box, hasContent, papersOf } from './model';
import { store } from './store';

export type Phase = 'off' | 'busy' | 'ok' | 'offline' | 'full' | 'refused';
export interface SyncState { phase: Phase; full: number }

const PULL_EVERY = 5 * 60 * 1000;
const RETRY = [15000, 60000, 5 * 60000];
const signature = (b: Box): string => { const p = pendingOf(b); return JSON.stringify([p.put.map((x) => [x.id, x.at]), p.drop, p.who ? b.who.at : 0]); };

class Sync {
  private uid: string | null = null;
  private unlimited = false;
  private cloud: Cloud | null = null;
  private pulledAt = 0;
  private running = false;
  private again = false;
  private tries = 0;
  private timer = 0;
  private stuck = '';
  private subs = new Set<() => void>();
  private state: SyncState = { phase: 'off', full: 0 };

  constructor() {
    store.subscribe(() => {
      if (!this.uid || !this.isMine() || this.clean()) return;
      // ما دام هناك شيء لم يصل فلا نقول «محفوظ على حسابك»، ولا للحظة
      if (this.state.phase === 'ok') this.set({ phase: navigator.onLine === false ? 'offline' : 'busy', full: 0 });
      if (!this.running && signature(store.box) !== this.stuck) this.later(1200);
    });
    if (typeof window === 'undefined') return;
    window.addEventListener('online', () => { this.tries = 0; this.pulledAt = 0; this.later(300); });
    window.addEventListener('offline', () => { if (this.uid) this.set({ phase: 'offline', full: this.state.full }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.uid && Date.now() - this.pulledAt > PULL_EVERY) this.later(200); });
  }

  subscribe = (cb: () => void): (() => void) => { this.subs.add(cb); return () => this.subs.delete(cb); };
  getSnapshot = (): SyncState => this.state;
  private set(s: SyncState): void { if (s.phase === this.state.phase && s.full === this.state.full) return; this.state = s; this.subs.forEach((f) => f()); }
  private isMine(): boolean { return store.owner === `u:${this.uid}`; }
  private clean(): boolean { const p = pendingOf(store.box); return !p.put.length && !p.drop.length && !p.who; }

  start(uid: string, unlimited: boolean): void {
    const changed = uid !== this.uid;
    if (!changed && unlimited === this.unlimited) return;
    this.uid = uid; this.unlimited = unlimited; this.stuck = '';
    if (changed) { this.cloud = null; this.pulledAt = 0; this.tries = 0; }
    this.later(50);
  }
  stop(): void { this.uid = null; this.cloud = null; clearTimeout(this.timer); this.set({ phase: 'off', full: 0 }); }
  now(): void { this.tries = 0; this.pulledAt = 0; this.stuck = ''; this.later(0); }
  private later(ms: number): void { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.run(), ms); }

  private async run(): Promise<void> {
    const uid = this.uid;
    if (!uid || !this.isMine()) return;
    if (this.running) { this.again = true; return; }
    if (navigator.onLine === false) { this.set({ phase: 'offline', full: this.state.full }); return; }
    this.running = true;
    this.set({ phase: 'busy', full: this.state.full });
    try {
      const work = () => this.cycle(uid);
      if (navigator.locks) await navigator.locks.request('mayar-sync', work); else await work();
      this.tries = 0;
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      this.cloud = null; this.pulledAt = 0;
      this.set({ phase: code === 'permission-denied' ? 'refused' : 'offline', full: this.state.full });
      this.later(RETRY[Math.min(this.tries++, RETRY.length - 1)]);
    } finally {
      this.running = false;
      if (this.again) { this.again = false; this.later(600); }
    }
  }

  private async cycle(uid: string): Promise<void> {
    const fb = await import('./firebase');
    const mine = () => this.uid === uid && this.isMine();
    if (!mine()) return;
    store.flush();
    let fresh = false;
    if (!this.cloud || Date.now() - this.pulledAt > PULL_EVERY) {
      const cloud = await fb.pull(uid);
      if (!mine()) return;
      this.cloud = cloud; this.pulledAt = Date.now(); fresh = true;
      const next = mergeCloud(store.box, cloud, true);
      const replaced = papersOf(store.box).some((p) => hasContent(p) && next.papers[p.id]?.at !== p.at);
      if (replaced) store.backup('cloud');
      store.commit((b) => mergeCloud(b, cloud, true));
    }
    let full = 0, refused = 0;
    for (let round = 0; round < 4 && mine(); round++) {
      let plan = pendingOf(store.box);
      if (!plan.put.length && !plan.drop.length && !plan.who) break;
      if (!fresh) {
        const ids = [...plan.put.filter((p) => this.cloud!.ids.has(p.id)).map((p) => p.id), ...plan.drop];
        if (ids.length) {
          const seen = await fb.peek(uid, this.cloud!, ids);
          if (!mine()) return;
          this.cloud = { ...this.cloud!, ids: seen.ids };
          store.commit((b) => mergeCloud(b, seen, false));
          plan = pendingOf(store.box);
        }
      }
      fresh = false;
      const box = store.box, before = signature(box);
      const res = await fb.push(uid, box, plan, this.cloud!, this.unlimited);
      if (!mine()) return;
      store.commit((b) => {
        const synced = { ...b.synced, ...res.put };
        for (const id of res.dropped) delete synced[id];
        return { ...b, synced, syncedWho: res.who ? Math.max(b.syncedWho, box.who.at) : b.syncedWho };
      });
      full = res.full; refused = res.refused;
      if (signature(store.box) === before) break; // لا تقدم: حساب ممتلئ أو رفض
    }
    if (!mine()) return;
    const done = this.clean();
    this.stuck = done ? '' : signature(store.box);
    this.set({ phase: done ? 'ok' : refused ? 'refused' : full ? 'full' : 'busy', full });
    if (!done && !refused && !full) this.later(1500);
    if (refused) this.later(RETRY[RETRY.length - 1]);
  }
}

export const sync = new Sync();
