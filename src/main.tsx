import { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { saveBackup } from './lib/backup';
import { whatsapp } from './lib/env';
import { store } from './lib/store';

class Guard extends Component<{ children: ReactNode }, { bad: string }> {
  state = { bad: '' };
  static getDerivedStateFromError(e: Error) { return { bad: String(e?.message ?? e) }; }
  componentDidCatch(e: Error, info: ErrorInfo) { console.error(e, info.componentStack); }
  render() {
    if (!this.state.bad) return this.props.children;
    return (
      <main className="page">
        <h1 className="ask gap-2">توقفت هذه الشاشة</h1>
        <p className="gap">أوراقك محفوظة على هاتفك. أعد فتح الصفحة، وإن تكرر ذلك فأخبرنا.</p>
        <button type="button" className="btn main gap-2" onClick={() => { location.hash = '/'; location.reload(); }}>أعد فتح الصفحة</button>
        <button type="button" className="btn line" onClick={() => void saveBackup(store.box)}>نزّل نسخة من أوراقي</button>
        <a className="btn plain" href={whatsapp('', `توقف معيار عندي. الرسالة: ${this.state.bad.slice(0, 200)}`)}>أخبرنا على واتساب</a>
      </main>
    );
  }
}

// الصفحة تأتي من الشبكة أولًا (public/sw.js)، فكل زيارة تفتح آخر نسخة. ولا نقطع طالبًا وهو يصوّر أو يكتب.
const busy = (): boolean => /^#\/(p|self|e|add)\//.test(location.hash);
const sw = navigator.serviceWorker;
if (sw) {
  const first = !sw.controller, begin = () => void sw.register('/sw.js').then(() => sw.ready).then((r) => { if (first) r.active?.postMessage({ mayar: 'keep' }); }).catch(() => undefined);
  sw.addEventListener('message', (e: MessageEvent<{ mayar?: string } | null>) => { if (e.data?.mayar === 'hello') e.ports[0]?.postMessage('ok'); });
  sw.startMessages?.();
  if (document.readyState === 'complete') begin(); else window.addEventListener('load', begin);
}
/** صفحة بقيت مفتوحة وقتًا طويلًا: هل نُشرت بعدها نسخة أحدث؟ */
async function outdated(): Promise<boolean> {
  const me = document.querySelector('script[type="module"][src]')?.getAttribute('src'), r = me ? await fetch('/', { cache: 'no-store' }) : null, html = r?.ok ? await r.text() : '';
  return !!me && html.includes('id="root"') && !html.includes(me);
}
let looked = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || Date.now() - looked < 30 * 60000 || busy()) return;
  looked = Date.now();
  void outdated().then((old) => { if (old && !busy()) { store.flush(); location.reload(); } }).catch(() => undefined);
});
try { sessionStorage.removeItem('mayar3:again'); } catch { /* لا يضر */ }

store.open(store.lastOwner() ?? 'guest');
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
