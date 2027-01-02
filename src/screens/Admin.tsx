import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../app-context';
import type { ActivationCodeRecord } from '../lib/firebase';
import { generateActivationCodeBatch } from '../lib/licensing';
import { PRICE, ShopState, manageShop } from '../lib/shop';
import { Field, Head, Tick, go, toast } from '../ui';

const copy = (t: string, msg: string): void => void navigator.clipboard.writeText(t).then(() => toast(msg), () => toast('تعذر النسخ.'));
/** أكواد محجوزة للمشترين من Payhip. لا تُعطى باليد، حتى لا يأخذها اثنان. */
const SHOP_NOTE = 'Payhip', FILL = 50, LOW = 20;
const WHY: Record<string, string> = { denied: 'لم يتأكد الخادم أنك صاحب المنصة. اخرج وادخل من جديد.', link: 'الرابط غير صحيح. شكله: https://payhip.com/b/XXXXX', secret: 'المفتاح السري غير مكتمل. انسخه كاملًا من صفحة المنتج.', closed: 'مخزون الأكواد غير موصول بعد.' };

/** شاشة صاحب المنصة: ربط Payhip، وأكواد التفعيل. لا تُفتح إلا بحسابه. */
export function Admin() {
  const { user, admin, busy, signIn, signOut } = useApp();
  const [codes, setCodes] = useState<ActivationCodeRecord[] | null>(null), [active, setActive] = useState(0), [count, setCount] = useState('1'), [note, setNote] = useState(''), [wait, setWait] = useState(false);
  const [shop, setShop] = useState<ShopState | null>(null), [link, setLink] = useState(''), [secret, setSecret] = useState(''), [bad, setBad] = useState('');
  const load = useCallback(async () => { const fb = await import('../lib/firebase'); try { const [l, n] = await Promise.all([fb.listActivationCodes(), fb.getActivatedLicensesCount()]); setCodes(l); setActive(n); return l; } catch { toast('تعذر تحميل الأكواد. تأكد من الاتصال.'); setCodes([]); return null; } }, []);
  const trouble = (e: unknown) => setBad(WHY[e instanceof Error ? e.message : ''] ?? 'تعذر الوصول إلى خادم البيع. حاول بعد قليل.');
  /** يكمل المخزون: أكواد تُنشأ في الحساب، ثم تُرسل إلى خادم البيع. إرسالها مرتين لا يضر. */
  const fill = useCallback(async (s: ShopState, list: ActivationCodeRecord[], uid: string): Promise<ShopState> => {
    const fb = await import('../lib/firebase'), mine = list.filter((c) => c.status === 'available' && c.note === SHOP_NOTE).map((c) => c.code);
    let now = mine.length > s.ready ? await manageShop(await fb.ownerToken(), { codes: mine }) : s;
    if (now.ready < LOW) { const have = new Set(list.map((c) => c.code)), fresh = generateActivationCodeBatch(FILL).filter((c) => !have.has(c)); await fb.createActivationCodesBatch(uid, fresh, SHOP_NOTE); now = await manageShop(await fb.ownerToken(), { codes: fresh }); }
    return now;
  }, []);
  useEffect(() => {
    if (!admin || !user) return;
    void (async () => { const l = await load(); try { const s = await manageShop(await (await import('../lib/firebase')).ownerToken()); setShop(s); setLink(s.link); if (l && s.link && s.secret) setShop(await fill(s, l, user.uid)); } catch (e) { trouble(e); } })();
  }, [admin, load]);
  if (!user) return <main className="page"><Head title="صفحة الإدارة" main onBack={() => go('')} /><section className="sheet"><p>هذه الصفحة لصاحب المنصة فقط.</p><button type="button" className="btn main gap" disabled={busy} onClick={() => void signIn()}>ادخل بحساب Google</button></section></main>;
  if (!admin) return <main className="page"><Head title="صفحة الإدارة" main onBack={() => go('')} /><section className="sheet"><p>حساب <span className="ltr">{user.email}</span> ليس حساب الإدارة.</p><button type="button" className="btn line gap" onClick={() => void signOut()}>اخرج وادخل بحساب آخر</button></section></main>;
  const mine = (codes ?? []).filter((c) => c.note !== SHOP_NOTE), free = mine.filter((c) => c.status === 'available'), open = !!shop?.link && shop.secret && shop.ready > 0;
  const make = async () => {
    setWait(true);
    try { const fb = await import('../lib/firebase'), have = new Set((codes ?? []).map((c) => c.code)), list = generateActivationCodeBatch(Number(count)).filter((c) => !have.has(c)); await fb.createActivationCodesBatch(user.uid, list, note.trim() === SHOP_NOTE ? '' : note); setNote(''); toast('جُهّزت الأكواد.'); await load(); } catch { toast('تعذر إنشاء الأكواد.'); } finally { setWait(false); }
  };
  const connect = async () => {
    setWait(true); setBad('');
    try { let s = await manageShop(await (await import('../lib/firebase')).ownerToken(), { link, ...(secret.trim() ? { secret: secret.trim() } : {}) }); setSecret(''); setShop(s); if (s.secret) { const l = await load(); if (!l) throw new Error(''); s = await fill(s, l, user.uid); setShop(s); toast('البيع مفتوح. جرّبه بشراء واحد.'); void load(); } else toast('حُفظ الرابط. بقي المفتاح السري.'); } catch (e) { trouble(e); } finally { setWait(false); }
  };
  return (
    <main className="page">
      <Head title="البيع وأكواد التفعيل" main onBack={() => go('')} />
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
        <p style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 600 }}><Tick on={open} />{open ? 'البيع مفتوح عبر Payhip' : shop || bad ? 'البيع مغلق حتى تكمل الربط' : 'نقرأ حالة البيع'}</p>
        {shop ? <p className="soft gap">أكواد جاهزة للمشترين: <b className="num">{shop.ready}</b>، سُلّمت: <b className="num">{shop.sold}</b>، حسابات مفعّلة: <b className="num">{active}</b></p> : null}
        <div className="gap"><Field label="رابط المنتج في Payhip"><input className="in ltr" type="url" value={link} placeholder="https://payhip.com/b/XXXXX" autoComplete="off" onChange={(e) => { setBad(''); setLink(e.target.value); }} /></Field></div>
        <div className="gap"><Field label="المفتاح السري للمنتج" hint={shop?.secret ? '(محفوظ، اتركه فارغًا)' : '(Product Secret Key)'}><input className="in ltr" type="password" value={secret} autoComplete="off" onChange={(e) => { setBad(''); setSecret(e.target.value); }} /></Field></div>
        <p className="soft gap">تجده في صفحة تعديل المنتج، تحت License keys. يبقى على الخادم ولا يراه أحد. واجعل سعر المنتج {PRICE}.</p>
        {bad ? <p className="warn gap" role="alert">{bad}</p> : null}
        <button type="submit" className="btn main gap" disabled={wait || !link.trim()}>{wait ? 'لحظة' : 'احفظ وافتح البيع'}</button>
      </form>
      <section className="sheet">
        <h2 style={{ fontSize: '1.15rem', marginBottom: 10 }}>أكواد تعطيها بيدك</h2>
        <div className="pair gap"><select className="in" style={{ flex: 1 }} value={count} onChange={(e) => setCount(e.target.value)} aria-label="العدد">{['1', '5', '10', '25'].map((n) => <option key={n} value={n}>{n === '1' ? 'كود واحد' : n === '25' ? '25 كودًا' : `${n} أكواد`}</option>)}</select><button type="button" className="btn line" disabled={wait} onClick={() => void make()}>أنشئ أكوادًا</button></div>
        <div className="gap"><Field label="ملاحظة للدفعة" hint="(اختياري)"><input className="in" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} /></Field></div>
        {free.length ? <button type="button" className="linkish" onClick={() => copy(free.map((c) => c.code).join('\n'), 'نُسخت الأكواد الجاهزة.')}>انسخ الأكواد الجاهزة كلها</button> : null}
        <ul className="todo">{mine.map((c) => (
          <li key={c.code} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 }}>
            <span><b className="ltr num">{c.code}</b> <span className="soft">{c.status === 'available' ? 'جاهز' : 'مستخدم'}{c.note ? `، ${c.note}` : ''}</span></span>
            {c.status === 'available' ? <span style={{ display: 'flex', gap: 18 }}><button type="button" className="linkish" onClick={() => copy(c.code, 'نُسخ الكود.')}>انسخ</button><button type="button" className="linkish" style={{ color: 'var(--red)' }} onClick={() => void import('../lib/firebase').then((fb) => fb.deleteUnusedActivationCode(c.code)).then(load, () => toast('تعذر الحذف.'))}>احذف</button></span> : null}
          </li>
        ))}</ul>
      </section>
    </main>
  );
}
