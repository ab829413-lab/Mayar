import { mergeSelf, SelfMarks } from './self';
import { store } from './store';

// يحمل اختيارات التقييم الذاتي من الهاتف إلى الحساب وبالعكس. مستقل تمامًا عن مزامنة الأوراق: إذا تعطل هذا فالأوراق لا تتأثر.

export type Place = 'phone' | 'account';
const AT_ONCE = 8;
let uid = '', known: SelfMarks | null = null, place: Place = 'phone', timer = 0, running = false;
const subs = new Set<() => void>();
const set = (p: Place): void => { if (p === place) return; place = p; subs.forEach((f) => f()); };
/** ما اختاره هنا ولم يصل إلى الحساب بعد. */
const waiting = (): [string, SelfMarks[string]][] => Object.entries(store.box.self).filter(([k, x]) => !k.startsWith('0/') && x.at > (known?.[k]?.at ?? 0));

async function run(who: string): Promise<void> {
  const mine = () => store.owner === `u:${who}`, fb = await import('./firebase');
  if (!mine()) return;
  if (uid !== who || !known) {
    const cloud = await fb.pullSelf(who);
    if (!mine()) return;
    uid = who; known = cloud;
    store.commit((b) => ({ ...b, self: mergeSelf(b.self, cloud) }));
  }
  for (let list = waiting(); list.length; list = waiting()) {
    const part = Object.fromEntries(list.slice(0, AT_ONCE));
    await fb.pushSelf(who, part, known!);
    if (!mine()) return;
    known = { ...known!, ...part };
  }
  set('account');
}

export const selfCloud = {
  subscribe: (f: () => void): (() => void) => { subs.add(f); return () => subs.delete(f); },
  getSnapshot: (): Place => place,
  /** يُستدعى عند فتح الأداة وبعد كل اختيار. */
  queue(who: string | undefined, ms = 500): void {
    clearTimeout(timer);
    if (!who) { uid = ''; known = null; set('phone'); return; }
    if (uid !== who || waiting().length) set('phone');
    timer = window.setTimeout(() => {
      if (running) { selfCloud.queue(who, 600); return; }
      running = true;
      void run(who).catch(() => set('phone')).finally(() => { running = false; });
    }, ms);
  },
};
