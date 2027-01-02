import { ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { store } from './lib/store';
import { sync } from './lib/sync';

export const useStore = () => useSyncExternalStore(store.subscribe, store.getSnapshot);
export const useSync = () => useSyncExternalStore(sync.subscribe, sync.getSnapshot);

// العنوان بعد # هو الشاشة المفتوحة. يُقرأ هنا وحده، فلا تضيع نقلة تحدث قبل اكتمال الصفحة.
const parse = (): string[] => (!location.hash && /^\/admin\/?$/.test(location.pathname) ? ['admin'] : location.hash.replace(/^#\/?/, '').split('/').filter(Boolean));
let route = parse(), moved = 0;
const watchers = new Set<() => void>();
const changed = (): void => { route = parse(); watchers.forEach((f) => f()); };
window.addEventListener('hashchange', () => { moved += 1; changed(); });
window.addEventListener('popstate', changed);
const watch = (f: () => void): (() => void) => { watchers.add(f); return () => watchers.delete(f); };
export const useRoute = (): string[] => useSyncExternalStore(watch, () => route);

export const go = (to: string, replace = false): void => {
  const inside = !/^\/admin\/?$/.test(location.pathname), url = `${inside ? location.pathname : '/'}${location.search}#/${to}`;
  if (inside && !replace) { location.hash = `/${to}`; return; }
  if (replace) history.replaceState(null, '', url); else { history.pushState(null, '', url); moved += 1; }
  changed();
};
/** رجوع إلى الشاشة السابقة داخل معيار، أو إلى البداية إذا فُتحت هذه الشاشة مباشرة. */
export const back = (fallback = ''): void => { if (moved > 0) history.back(); else go(fallback, true); };

const P: Record<string, ReactNode> = {
  camera: <><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.6" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m4 17 5-5 4 4 3-3 4 4" /><circle cx="9" cy="9" r="1.4" /></>,
  link: <><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.700l-1.5 1.5" /><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.700l1.5-1.5" /></>,
  file: <><path d="M6 3h8l5 5v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  later: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.200l3.3 2" /></>,
  list: <><path d="M10 6h10M10 12h10M10 18h10" /><path d="m3.5 6 1.2 1.200L7 4.800M3.5 12l1.2 1.200L7 10.800M3.5 18l1.2 1.200L7 16.8" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  down: <path d="M12 4v11m0 0 4.5-4.500M12 15l-4.5-4.500M5 20h14" />,
  chev: <path d="m14.5 6-6 6 6 6" />,
  back: <path d="M5 12h14m0 0-6-6m6 6-6 6" />,
  cloud: <><path d="M7 18h10a4 4 0 0 0 .7-7.900A6 6 0 0 0 6.2 11 3.6 3.6 0 0 0 7 18z" /><path d="m9.5 13.3 1.9 1.9 3.3-3.5" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
  alert: <><path d="M12 4 3 20h18z" /><path d="M12 10v4.500M12 17.300v.2" /></>,
  user: <><circle cx="12" cy="8.5" r="3.7" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
};
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
);
export const Tick = ({ on, part, now }: { on?: boolean; part?: boolean; now?: boolean }) => (
  <span className={`tick${part ? ' part' : ''}${now ? ' now' : ''}`} aria-hidden="true">{on ? <svg viewBox="0 0 34 34"><path d="M6 18.500c2.6 1.8 4.7 4.3 6.2 7.300C15.8 17.4 21.7 10 30 4.5" /></svg> : null}</span>
);

let show: ((t: { text: string; undo?: () => void } | null) => void) | null = null;
export const toast = (text: string, undo?: () => void): void => show?.({ text, undo });
export function Toast() {
  const [t, set] = useState<{ text: string; undo?: () => void } | null>(null);
  const timer = useRef(0);
  useEffect(() => { show = (x) => { set(x); clearTimeout(timer.current); if (x) timer.current = window.setTimeout(() => set(null), x.undo ? 8000 : 3000); }; return () => { show = null; }; }, []);
  return <div role="status" aria-live="polite">{t ? <div className="toast"><span>{t.text}</span>{t.undo ? <button type="button" onClick={() => { t.undo!(); set(null); }}>تراجع</button> : null}</div> : null}</div>;
}

export const Head = ({ title, to, onBack, main }: { title: string; to?: string; onBack?: () => void; /** عنوان الصفحة نفسه. */ main?: boolean }) => (
  <header className="head"><button type="button" className="back" aria-label="رجوع" onClick={onBack ?? (() => back(to))}><Icon n="back" /></button>{main ? <h1>{title}</h1> : <b>{title}</b>}</header>
);

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="field"><span>{label}{hint ? <small> {hint}</small> : null}</span>{children}</label>
);
export const Pick = ({ value, onChange, options, empty, id }: { value: string; onChange: (v: string) => void; options: string[]; empty: string; id?: string }) => (
  <select id={id} className="in" value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{empty}</option>
    {value && !options.includes(value) ? <option value={value}>{value}</option> : null}
    {options.map((o) => <option key={o} value={o}>{o}</option>)}
  </select>
);
/** الصيغة الصحيحة للمعدود: ورقة، ورقتان، 3 أوراق، 11 ورقة. */
export const papersWord = (n: number): string => (n === 1 ? 'ورقة واحدة' : n === 2 ? 'ورقتان' : n <= 10 ? `${n} أوراق` : `${n} ورقة`);
export const indicatorsWord = (n: number): string => (n === 1 ? 'مؤشر واحد' : n === 2 ? 'مؤشران' : n <= 10 ? `${n} مؤشرات` : `${n} مؤشرًا`);
export const proofsWord = (n: number): string => (n === 1 ? 'دليل واحد' : n === 2 ? 'دليلان' : n <= 10 ? `${n} أدلة` : `${n} دليلًا`);
export const itemsWord = (n: number): string => (n === 1 ? 'بند واحد' : n === 2 ? 'بندان' : n <= 10 ? `${n} بنود` : `${n} بندًا`);
export const evidencesWord = (n: number): string => (n === 1 ? 'شاهد واحد' : n === 2 ? 'شاهدان' : n <= 10 ? `${n} شواهد` : `${n} شاهدًا`);
