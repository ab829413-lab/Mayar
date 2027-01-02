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

// نسخة جديدة نُشرت: تظهر من أول زيارة، لا من الثانية. ولا نقطع طالبًا وهو يصوّر أو يكتب.
if (navigator.serviceWorker?.controller) {
  const opened = Date.now(), refresh = () => { store.flush(); location.reload(); };
  const busy = () => /^#\/(p|self|e|add)\//.test(location.hash);
  let waiting = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (Date.now() - opened < 10000 && !busy()) refresh(); else waiting = true; });
  document.addEventListener('visibilitychange', () => { if (waiting && document.visibilityState === 'visible' && !busy()) refresh(); });
}

store.open(store.lastOwner() ?? 'guest');
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>);
