import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../app-context';
import type { ActivationCodeRecord } from '../lib/firebase';
import { generateActivationCodeBatch, sanitizePaymentConfig } from '../lib/licensing';
import { Field, Head, go, toast } from '../ui';

const copy = (t: string, msg: string): void => void navigator.clipboard.writeText(t).then(() => toast(msg), () => toast('تعذر النسخ.'));

/** شاشة صاحب المنصة: أكواد التفعيل والسعر. لا تُفتح إلا بحسابه. */
export function Admin() {
  const { user, admin, busy, signIn, signOut, pay, setPay } = useApp();
  const [codes, setCodes] = useState<ActivationCodeRecord[] | null>(null), [active, setActive] = useState(0), [count, setCount] = useState('5'), [note, setNote] = useState(''), [form, setForm] = useState(pay), [wait, setWait] = useState(false);
  useEffect(() => setForm(pay), [pay]);
  const load = useCallback(async () => { const fb = await import('../lib/firebase'); try { const [l, n] = await Promise.all([fb.listActivationCodes(), fb.getActivatedLicensesCount()]); setCodes(l); setActive(n); } catch { toast('تعذر تحميل الأكواد. تأكد من الاتصال.'); setCodes([]); } }, []);
  useEffect(() => { if (admin) void load(); }, [admin, load]);
  if (!user) return <main className="page"><Head title="صفحة الإدارة" main onBack={() => go('')} /><section className="sheet"><p>هذه الصفحة لصاحب المنصة فقط.</p><button type="button" className="btn main gap" disabled={busy} onClick={() => void signIn()}>ادخل بحساب Google</button></section></main>;
  if (!admin) return <main className="page"><Head title="صفحة الإدارة" main onBack={() => go('')} /><section className="sheet"><p>حساب <span className="ltr">{user.email}</span> ليس حساب الإدارة.</p><button type="button" className="btn line gap" onClick={() => void signOut()}>اخرج وادخل بحساب آخر</button></section></main>;
  const free = (codes ?? []).filter((c) => c.status === 'available'), used = (codes ?? []).filter((c) => c.status === 'redeemed');
  const make = async () => {
    setWait(true);
    try { const fb = await import('../lib/firebase'), have = new Set((codes ?? []).map((c) => c.code)), list = generateActivationCodeBatch(Number(count)).filter((c) => !have.has(c)); await fb.createActivationCodesBatch(user.uid, list, note); setNote(''); toast('جُهّزت الأكواد.'); await load(); } catch { toast('تعذر إنشاء الأكواد.'); } finally { setWait(false); }
  };
  const save = async () => { setWait(true); try { setPay(await (await import('../lib/firebase')).savePaymentConfig(sanitizePaymentConfig(form))); toast('حُفظ. هذا ما يراه المشتري الآن.'); } catch { toast('تعذر الحفظ.'); } finally { setWait(false); } };
  return (
    <main className="page">
      <Head title="أكواد التفعيل والسعر" main onBack={() => go('')} />
      <section className="sheet">
        <p>{codes ? <>جاهز للبيع: <b className="num">{free.length}</b>، مستخدم: <b className="num">{used.length}</b>، حسابات مفعّلة: <b className="num">{active}</b></> : 'تُحمَّل الأكواد'}</p>
        <div className="pair gap"><select className="in" style={{ flex: 1 }} value={count} onChange={(e) => setCount(e.target.value)} aria-label="العدد">{['1', '5', '10', '25'].map((n) => <option key={n} value={n}>{n === '1' ? 'كود واحد' : n === '25' ? '25 كودًا' : `${n} أكواد`}</option>)}</select><button type="button" className="btn main" disabled={wait} onClick={() => void make()}>أنشئ أكوادًا</button></div>
        <div className="gap"><Field label="ملاحظة للدفعة" hint="(اختياري)"><input className="in" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} /></Field></div>
        {free.length ? <button type="button" className="linkish" onClick={() => copy(free.map((c) => c.code).join('\n'), 'نُسخت الأكواد الجاهزة.')}>انسخ الأكواد الجاهزة كلها</button> : null}
        <ul className="todo">{(codes ?? []).map((c) => (
          <li key={c.code} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 }}>
            <span><b className="ltr num">{c.code}</b> <span className="soft">{c.status === 'available' ? 'جاهز' : 'مستخدم'}{c.note ? `، ${c.note}` : ''}</span></span>
            {c.status === 'available' ? <span style={{ display: 'flex', gap: 18 }}><button type="button" className="linkish" onClick={() => copy(c.code, 'نُسخ الكود.')}>انسخ</button><button type="button" className="linkish" style={{ color: 'var(--red)' }} onClick={() => void import('../lib/firebase').then((fb) => fb.deleteUnusedActivationCode(c.code)).then(load, () => toast('تعذر الحذف.'))}>احذف</button></span> : null}
          </li>
        ))}</ul>
      </section>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h2 style={{ fontSize: '1.15rem', marginBottom: 10 }}>ما يراه المشتري</h2>
        <Field label="السعر"><input className="in" value={form.priceText} maxLength={60} placeholder="مثال: 7 دنانير، دفعة واحدة" onChange={(e) => setForm({ ...form, priceText: e.target.value })} /></Field>
        <Field label="اسم CliQ أو زين كاش"><input className="in ltr" value={form.cliqAlias} maxLength={80} onChange={(e) => setForm({ ...form, cliqAlias: e.target.value })} /></Field>
        <Field label="رقم واتساب" hint="(مع 962 ودون +)"><input className="in ltr" inputMode="numeric" value={form.whatsappNumber} maxLength={20} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} /></Field>
        <Field label="ملاحظة قصيرة"><textarea className="in" rows={3} value={form.note} maxLength={240} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <button type="submit" className="btn main gap-2" disabled={wait}>احفظ</button>
      </form>
    </main>
  );
}
