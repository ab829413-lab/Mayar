import { useCallback, useEffect, useRef, useState } from 'react';
import { Ctx, Person } from './app-context';
import { KindId } from './data/papers';
import { insideApp, isTrial, whatsapp } from './lib/env';
import { paperName } from './lib/compose';
import { DEFAULT_PAYMENT_CONFIG, FREE_PAPERS, isAdminEmail, loadOfflineLicenseCache, saveOfflineLicenseCache } from './lib/licensing';
import { countedPapers, hasContent, papersOf } from './lib/model';
import { OLD_KEYS } from './lib/oldversion';
import { tidyPhotos } from './lib/photos';
import { store } from './lib/store';
import { sync } from './lib/sync';
import { Activate } from './screens/Activate';
import { Admin } from './screens/Admin';
import { FileScreen } from './screens/File';
import { FormScreen } from './screens/Form';
import { Home } from './screens/Home';
import { Me } from './screens/Me';
import { Old } from './screens/Old';
import { NewPaper, PaperScreen } from './screens/Paper';
import { SelfScreen } from './screens/Self';
import { Start } from './screens/Start';
import { AddEvidence, EvidenceScreen, ItemScreen, TeacherHome } from './screens/Teacher';
import { Toast, papersWord, proofsWord, toast, useRoute, useStore } from './ui';

type Fb = typeof import('./lib/firebase');
const SIGN_IN: [RegExp, string][] = [
  [/popup-closed|cancelled-popup/, 'أُغلقت نافذة الدخول قبل أن تكتمل.'], [/popup-blocked/, 'المتصفح منع نافذة الدخول. اسمح بالنوافذ المنبثقة لهذا الموقع، ثم حاول.'],
  [/unauthorized-domain/, 'الدخول غير مفعّل على هذا الرابط بعد. أخبرنا على واتساب.'], [/network/, 'تعذر الاتصال. تأكد من الإنترنت وحاول مرة ثانية.'],
];
const saidNo = (): string => { try { return sessionStorage.getItem('mayar3:no') ?? ''; } catch { return ''; } };
const hasOld = (): boolean => { try { return !localStorage.getItem('mayar3:old') && !!localStorage.getItem(OLD_KEYS.main); } catch { return false; } };

export default function App() {
  const { box, owner, damage } = useStore(), route = useRoute();
  const [user, setUser] = useState<Person | null>(null), [known, setKnown] = useState(false), [active, setActive] = useState(false), [pay, setPay] = useState(DEFAULT_PAYMENT_CONFIG), [busy, setBusy] = useState(false), [claim, setClaim] = useState(false);
  const fb = useRef<Fb | null>(null), admin = isAdminEmail(user?.email);

  useEffect(() => {
    const flush = () => store.flush(), hide = () => { if (document.visibilityState === 'hidden') store.flush(); };
    window.addEventListener('storage', store.onStorage); window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
    let offUser = () => {}, offLicense = () => {}, live = true;
    const enter = (u: Person | null) => {
      if (!live) return;
      offLicense(); offLicense = () => {};
      const own = u ? (`u:${u.uid}` as const) : 'guest';
      if (store.owner !== own) store.open(own);
      store.bringOld();
      setUser(u);
      if (u && fb.current) {
        const guest = store.guest(), full = !!guest && papersOf(guest).some(hasContent);
        setClaim(full && saidNo() !== u.uid);
        // اختار مبحثه وصفه قبل الدخول: لا نسأله مرة ثانية
        if (guest?.started && !full && !store.box.started) store.commit((b) => ({ ...b, started: true, who: b.who.at ? b.who : guest.who }));
        setActive(loadOfflineLicenseCache(u.uid));
        offLicense = fb.current.subscribeToLicense(u.uid, (s) => { setActive(s.active); saveOfflineLicenseCache(u.uid, s.active, s.activationCode); }, () => {});
      } else { setActive(false); setClaim(false); sync.stop(); }
      setKnown(true);
    };
    // إذا تأخرت مكتبة الدخول (إنترنت ضعيف) لا ننتظرها: الأوراق على الجهاز أصلًا
    const slow = window.setTimeout(() => { if (store.owner === 'guest') store.bringOld(); setKnown(true); }, 4000);
    void import('./lib/firebase').then((m) => {
      if (!live) return;
      fb.current = m;
      offUser = m.watchUser((u) => { clearTimeout(slow); enter(u && { uid: u.uid, email: u.email, displayName: u.displayName }); });
      void m.getPaymentConfig().then((p) => { if (live) setPay(p); });
    }).catch(() => undefined);
    const tidy = window.setTimeout(() => void tidyPhotos(store.photoIds()).catch(() => undefined), 15000);
    return () => { live = false; clearTimeout(slow); clearTimeout(tidy); offUser(); offLicense(); window.removeEventListener('storage', store.onStorage); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); };
  }, []);

  useEffect(() => { if (user && owner === `u:${user.uid}`) sync.start(user.uid, active || admin); }, [user, owner, active, admin]);
  useEffect(() => { if (damage) toast(damage === 'restored' ? 'وجدنا ملفك تالفًا، فأرجعنا آخر نسخة محفوظة منه.' : 'وجدنا ملفك تالفًا. أخبرنا على واتساب قبل أن تبدأ من جديد.'); }, [damage]);

  const signIn = useCallback(async () => {
    if (insideApp() || !fb.current) { toast(fb.current ? 'افتح معيار في متصفح الهاتف أولًا.' : 'تعذر الاتصال. تأكد من الإنترنت وحاول مرة ثانية.'); return false; }
    setBusy(true);
    try { await fb.current.signIn(); return true; } catch (e) {
      const raw = `${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? ''}`;
      toast(SIGN_IN.find(([r]) => r.test(raw))?.[1] ?? 'لم يكتمل الدخول. حاول مرة ثانية.');
      return false;
    } finally { setBusy(false); }
  }, []);
  const signOut = useCallback(async () => { store.flush(); await fb.current?.signOutUser(); }, []);

  const canStart = active || admin || countedPapers(box).length < FREE_PAPERS, [name = '', a = '', b = ''] = route;
  if (!known && !box.started && hasOld()) return <main className="page"><p className="gap-2">ننقل شواهدك السابقة. لحظة.</p></main>;
  const inside = box.who.track === 'in_service';
  const screen = claim ? <Claim onDone={() => setClaim(false)} uid={user!.uid} />
    : name === 'admin' ? <Admin /> : name === 'me' ? <Me /> : name === 'activate' ? <Activate />
      : !box.started ? <Start /> : inside && !['old', 'self', 'form', 'file', 'add', 'e', 'i'].includes(name) ? <TeacherHome /> : name === 'form' || (inside && name === 'file') ? <FormScreen />
      : name === 'add' ? <AddEvidence key={`${a}/${b}`} exp={a} item={b} /> : name === 'e' ? <EvidenceScreen key={a} id={a} /> : name === 'i' ? <ItemScreen key={`${a}/${b}`} exp={a} id={b} /> : name === 'file' ? <FileScreen /> : name === 'old' ? <Old /> : name === 'self' ? <SelfScreen exp={a} step={b} />
        : name === 'new' ? <NewPaper key={a} kind={a as KindId} /> : name === 'p' ? <PaperScreen key={a} id={a} step={b || 'next'} /> : <Home />;
  return (
    <Ctx.Provider value={{ box, user, active, admin, pay, setPay, busy, signIn, signOut, canStart }}>
      {isTrial() ? <p className="trial">نسخة تجربة من معيار الجديد. <a href={whatsapp(pay.whatsappNumber, 'جربت معيار الجديد، وهذه ملاحظتي: ')} target="_blank" rel="noreferrer">أخبرنا أين علقت</a></p> : null}
      {screen}
      <Toast />
    </Ctx.Provider>
  );
}

/** بعد الدخول: على الجهاز أوراق كُتبت قبل الدخول. لا نضمها إلى الحساب إلا إذا قال صاحبه إنها له. */
function Claim({ onDone, uid }: { onDone: () => void; uid: string }) {
  const guest = store.guest() ?? store.box, list = papersOf(guest).filter(hasContent), inside = guest.who.track === 'in_service', count = inside ? proofsWord : papersWord;
  return (
    <main className="page">
      <h1 className="ask gap-2"><span className="mark">{inside ? 'هل هذه الأدلة لك؟' : 'هل هذه الأوراق لك؟'}</span></h1>
      <p className="gap">وجدنا على هذا الهاتف {count(list.length)} كُتبت قبل الدخول:</p>
      <section className="sheet gap"><ul className="todo">{list.slice(0, 8).map((p) => <li key={p.id}>{paperName(p, inside)}</li>)}{list.length > 8 ? <li className="soft">و{count(list.length - 8)} غيرها</li> : null}</ul></section>
      <div className="gap-2">
        <button type="button" className="btn main" onClick={() => { store.claimGuest(); onDone(); toast('ضُمّت إلى حسابك.'); }}>نعم، ضمّها إلى حسابي</button>
        <button type="button" className="btn line" onClick={() => { try { sessionStorage.setItem('mayar3:no', uid); } catch { /* لا يضر */ } onDone(); }}>لا، هي لشخص آخر</button>
      </div>
    </main>
  );
}
