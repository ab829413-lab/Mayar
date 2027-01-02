import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, User, getAuth, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  QueryDocumentSnapshot, collection, deleteDoc, doc, documentId, getCountFromServer, getDoc, getDocFromServer, getDocs, getDocsFromServer,
  initializeFirestore, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, where, writeBatch,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { KIND } from '../data/papers';
import { CloudSide, Plan } from './merge';
import { Box, Paper, Who, codesOf } from './model';
import {
  DEFAULT_PAYMENT_CONFIG, LICENSE_PLAN_LIFETIME, LicenseStatus, PaymentConfig, isValidActivationCodeFormat, normalizeActivationCode, sanitizePaymentConfig,
} from './licensing';
import { Level, MASTERY, SelfMarks, keyOf, oldMarks } from './self';
import { Row, fromRow, toRow } from './wire';

const env = import.meta.env;
const firebaseConfig = {
  projectId: env.VITE_FIREBASE_PROJECT_ID || defaultFirebaseConfig.projectId,
  appId: env.VITE_FIREBASE_APP_ID || defaultFirebaseConfig.appId,
  apiKey: env.VITE_FIREBASE_API_KEY || defaultFirebaseConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || defaultFirebaseConfig.authDomain,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || defaultFirebaseConfig.storageBucket,
  messagingSenderId:
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultFirebaseConfig.messagingSenderId,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || defaultFirebaseConfig.measurementId,
};
const firestoreDatabaseId =
  env.VITE_FIREBASE_DATABASE_ID || defaultFirebaseConfig.firestoreDatabaseId;

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    experimentalAutoDetectLongPolling: true,
  },
  firestoreDatabaseId
);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });


export type { User };
const codeOf = (e: unknown): string => (e as { code?: string } | null)?.code ?? '';
const fail = (e: unknown): Error => Object.assign(new Error(codeOf(e) || String((e as Error)?.message ?? e)), { code: codeOf(e) });

export const watchUser = (cb: (user: User | null) => void): (() => void) => onAuthStateChanged(auth, cb);
export const signIn = async (): Promise<User> => (await signInWithPopup(auth, googleProvider)).user;
export const signOutUser = (): Promise<void> => signOut(auth);

// ───── أوراق الطالب في حسابه ─────

const SLOTS = ['slot_1', 'slot_2', 'slot_3'];
const FREE_DOCS = SLOTS.length;

export interface Cloud extends CloudSide {
  /** الوثائق الموجودة الآن في الحساب. */
  ids: Set<string>;
  tombs: Set<string>;
  slots: Record<string, string>;
  profile: Record<string, unknown> | null;
}

const millis = (t: unknown): number => { const f = (t as { toMillis?: () => number } | null)?.toMillis; return typeof f === 'function' ? f.call(t) : 0; };
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

async function listAll(uid: string, name: string): Promise<QueryDocumentSnapshot[]> {
  const ref = collection(db, 'users', uid, name), size = 150, out: QueryDocumentSnapshot[] = [];
  for (;;) {
    const last = out[out.length - 1];
    const page = [where('ownerId', '==', uid), orderBy(documentId())];
    const snap = await getDocsFromServer(last ? query(ref, ...page, startAfter(last), limit(size)) : query(ref, ...page, limit(size)));
    out.push(...snap.docs);
    if (snap.docs.length < size) return out;
  }
}

const readRow = (id: string, d: Record<string, unknown>): Paper =>
  fromRow(id, {
    indicatorCode: str(d.indicatorCode), title: str(d.title), type: str(d.type), experience: Number(d.experience) || 1, date: str(d.date), link: str(d.link),
    artifactCode: str(d.artifactCode), reflection: str(d.reflection), mentorFeedback: str(d.mentorFeedback),
  }, millis(d.updatedAt), millis(d.createdAt), typeof d.clientUpdatedAt === 'number' ? d.clientUpdatedAt : undefined);

const UNKNOWN = 'غير محدد';
const readWho = (d: Record<string, unknown> | null): Partial<Who> | null =>
  d && { name: str(d.name), subject: str(d.specialty) === UNKNOWN ? '' : str(d.specialty), uni: str(d.institution) === UNKNOWN ? '' : str(d.institution), year: str(d.cohort), track: d.track === 'in_service' ? 'in_service' : 'pre_service' };

/** يقرأ كل ما في الحساب من الخادم نفسه، لا من ذاكرة المتصفح. */
export async function pull(uid: string): Promise<Cloud> {
  const [me, docs, tombs, slots] = await Promise.all([
    getDocFromServer(doc(db, 'users', uid)), listAll(uid, 'evidences'),
    listAll(uid, 'deletedEvidences').catch((e) => { if (codeOf(e) === 'permission-denied') return []; throw e; }),
    listAll(uid, 'freeSlots').catch((e) => { if (codeOf(e) === 'permission-denied') return []; throw e; }),
  ]).catch((e) => { throw fail(e); });
  const profile = me.exists() ? (me.data() as Record<string, unknown>) : null;
  return {
    papers: Object.fromEntries(docs.map((d) => [d.id, readRow(d.id, d.data())])), gone: Object.fromEntries(tombs.map((d) => [d.id, Number(d.data().deletedAtMs) || 0])),
    who: readWho(profile), profile, ids: new Set(docs.map((d) => d.id)), tombs: new Set(tombs.map((d) => d.id)),
    slots: Object.fromEntries(slots.map((d) => [d.id, str(d.data().evidenceId)])),
  };
}

/** يقرأ أوراقًا محددة فقط قبل تعديلها، حتى لا يُستبدل تعديل جاء من جهاز آخر. */
export async function peek(uid: string, cloud: Cloud, ids: string[]): Promise<Cloud> {
  const papers: Record<string, Paper> = {}, known = new Set(cloud.ids);
  await Promise.all(ids.map(async (id) => {
    const s = await getDocFromServer(doc(db, 'users', uid, 'evidences', id));
    if (s.exists()) { papers[id] = readRow(id, s.data() as Record<string, unknown>); known.add(id); } else known.delete(id);
  })).catch((e) => { throw fail(e); });
  return { ...cloud, ids: known, papers, gone: {}, who: null };
}

export interface PushResult {
  /** ما أكد الخادم وصوله: رقم الورقة ووقت نسختها. */
  put: Record<string, number>;
  dropped: string[];
  who: boolean;
  /** أوراق لا يتسع لها الحساب المجاني. */
  full: number;
  /** أوراق رفضها الخادم. */
  refused: number;
}

/** يكتب دفعة واحدة، ولا ينتظر إلى الأبد إذا انقطع الإنترنت. */
const commit = (b: { commit(): Promise<void> }): Promise<void> =>
  Promise.race([b.commit(), new Promise<void>((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'unavailable' })), 20000))]);

export async function push(uid: string, box: Box, plan: Plan, cloud: Cloud, unlimited: boolean): Promise<PushResult> {
  const out: PushResult = { put: {}, dropped: [], who: false, full: 0, refused: 0 };
  const at = serverTimestamp(), ref = (c: string, id: string) => doc(db, 'users', uid, c, id);
  const denied = (e: unknown) => codeOf(e) === 'permission-denied';

  if (plan.who || !cloud.profile) {
    const w = box.who, old = cloud.profile;
    const data = {
      ownerId: uid, name: w.name.trim().slice(0, 120), track: w.track || (old?.track === 'in_service' ? 'in_service' : 'pre_service'), specialty: w.subject.trim().slice(0, 80) || str(old?.specialty) || UNKNOWN,
      institution: w.uni.trim().slice(0, 120) || str(old?.institution) || UNKNOWN, cohort: w.year.trim().slice(0, 40), onboarded: true, checklistDone: Array.isArray(old?.checklistDone) ? old.checklistDone : [],
    };
    const b = writeBatch(db);
    if (old) { const { ownerId: _skip, ...change } = data; b.update(doc(db, 'users', uid), { ...change, updatedAt: at }); } else b.set(doc(db, 'users', uid), { ...data, createdAt: at, updatedAt: at });
    await commit(b).catch((e) => { throw fail(e); });
    cloud.profile = { ...data };
    out.who = true;
  }

  for (const id of plan.drop) {
    if (cloud.ids.has(id)) {
      const mine = Object.keys(cloud.slots).filter((s) => cloud.slots[s] === id);
      const erase = (slots: string[]): Promise<void> => { const b = writeBatch(db); b.delete(ref('evidences', id)); for (const s of slots) b.delete(ref('freeSlots', s)); return commit(b); };
      await erase(mine).catch((e) => { if (mine.length && denied(e)) return erase([]); throw e; }).catch((e) => { throw fail(e); });
      for (const s of mine) delete cloud.slots[s];
      cloud.ids.delete(id);
    }
    const old = box.older.find((p) => p.id === id);
    const code = old ? (codesOf(old)[0] ?? (old.kind === 'old' ? old.old?.code : KIND[old.kind]?.questions[0].code)) : undefined;
    const t = writeBatch(db);
    t.set(ref('deletedEvidences', id), { ownerId: uid, evidenceId: id, indicatorCode: code ?? '1.1.1', deletedAtMs: Math.floor(box.gone[id] ?? Date.now()), updatedAt: at });
    await commit(t).then(() => cloud.tombs.add(id)).catch((e) => { if (!denied(e)) throw fail(e); });
    out.dropped.push(id);
  }

  const sendOne = async (p: Paper): Promise<void> => {
    const exists = cloud.ids.has(p.id), row: Row = toRow(p), me = ref('evidences', p.id);
    let slot = '';
    if (!exists && !unlimited) {
      slot = cloud.ids.size < FREE_DOCS ? SLOTS.find((s) => !cloud.slots[s] || !cloud.ids.has(cloud.slots[s])) ?? '' : '';
      if (!slot) { out.full += 1; return; }
    }
    const write = (full: boolean): Promise<void> => {
      const b = writeBatch(db), stamp = full ? { clientUpdatedAt: Math.floor(p.at) } : {};
      if (exists) b.update(me, { ...row, ...stamp, updatedAt: at }); else b.set(me, { ownerId: uid, ...row, ...stamp, createdAt: at, updatedAt: at });
      if (full && slot) b.set(ref('freeSlots', slot), { ownerId: uid, evidenceId: p.id, updatedAt: at });
      if (full && cloud.tombs.has(p.id)) b.delete(ref('deletedEvidences', p.id));
      return commit(b);
    };
    let modern = true;
    try { await write(true); } catch (e) {
      if (!denied(e)) throw fail(e);
      modern = false;
      // قواعد أقدم في قاعدة البيانات لا تعرف الحقول الجديدة: نجرب الصيغة الأولى
      try { await write(false); } catch (e2) { if (!denied(e2)) throw fail(e2); out.refused += 1; return; }
    }
    cloud.ids.add(p.id); cloud.tombs.delete(p.id);
    if (slot && modern) cloud.slots[slot] = p.id;
    out.put[p.id] = p.at;
  };
  if (unlimited) for (let i = 0; i < plan.put.length; i += 5) await Promise.all(plan.put.slice(i, i + 5).map(sendOne));
  else for (const p of plan.put) await sendOne(p);
  return out;
}

// ───── أداة التقييم الذاتي ─────
// مكانها في الحساب منفصل عن الأوراق، فلا يمس أي شيء هنا شاهدًا.

export async function pullSelf(uid: string): Promise<SelfMarks> {
  const docs = await listAll(uid, 'indicators').catch((e) => { throw fail(e); }), out: SelfMarks = {}, old: Record<string, string> = {};
  for (const d of docs) {
    const x = d.data(), v = MASTERY.indexOf(str(x.mastery)), m = d.id.match(/^self([1-3])_(\d)_(\d)(?:_(\d))?$/);
    if (v <= 0) continue;
    if (m) out[keyOf(Number(m[1]), m.slice(2).filter(Boolean).join('.'))] = { v: v as Level, at: Number(x.clientUpdatedAt) || millis(x.updatedAt) || 1 }; else old[str(x.indicatorCode)] = str(x.mastery);
  }
  return { ...oldMarks(old), ...out };
}

/** known: ما هو موجود في الحساب أصلًا فيُعدَّل، وغيره يُضاف. */
export async function pushSelf(uid: string, marks: SelfMarks, known: SelfMarks): Promise<void> {
  const write = (stamped: boolean): Promise<void> => {
    const b = writeBatch(db), at = serverTimestamp();
    for (const [key, m] of Object.entries(marks)) {
      const [exp, sub] = key.split('/'), ref = doc(db, 'users', uid, 'indicators', `self${exp}_${sub.replace(/\./g, '_')}`);
      const change = { mastery: MASTERY[m.v], updatedAt: at, ...(stamped ? { clientUpdatedAt: Math.floor(m.at) } : {}) };
      if (known[key]) b.update(ref, change); else b.set(ref, { ownerId: uid, indicatorCode: sub.length > 3 ? sub : `${sub}.1`, ...change, createdAt: at });
    }
    return commit(b);
  };
  // قواعد أقدم في قاعدة البيانات لا تعرف وقت الجهاز: نجرب الصيغة الأولى
  await write(true).catch((e) => { if (codeOf(e) === 'permission-denied') return write(false); throw e; }).catch((e) => { throw fail(e); });
}

// ───── التفعيل والأكواد والدفع (كما في النسخة السابقة) ─────

export interface ActivationCodeRecord {
  code: string;
  status: 'available' | 'redeemed';
  plan: typeof LICENSE_PLAN_LIFETIME;
  note: string;
  createdBy: string;
  redeemedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export function subscribeToLicense(
  uid: string,
  onChange: (status: LicenseStatus) => void,
  onError: (err: Error) => void
): () => void {
  const ref = doc(db, 'licenses', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        // بلا إنترنت يعود الجواب فارغًا من ذاكرة المتصفح: هذا ليس دليلًا على عدم التفعيل
        if (!snap.metadata.fromCache) onChange({ active: false });
        return;
      }
      const data = snap.data() as {
        status?: string;
        activationCode?: string;
        activatedAt?: { toMillis?: () => number };
      };
      onChange({
        active: data.status === 'active',
        activationCode: data.activationCode,
        activatedAtMs:
          typeof data.activatedAt?.toMillis === 'function' ? data.activatedAt.toMillis() : undefined,
      });
    },
    (error) => {
      onError(fail(error));
    }
  );
}

export type RedeemResult =
  | { ok: true; code: string }
  | { ok: false; reason: 'invalid_format' | 'not_found' | 'already_used' | 'already_licensed' | 'unverified' | 'network' };

export async function redeemActivationCode(
  uid: string,
  rawCode: string
): Promise<RedeemResult> {
  const code = normalizeActivationCode(rawCode);
  if (!isValidActivationCodeFormat(code)) {
    return { ok: false, reason: 'invalid_format' };
  }

  const codeRef = doc(db, 'activationCodes', code);
  const licenseRef = doc(db, 'licenses', uid);

  try {
    const [existingLicense, codeSnap] = await Promise.all([
      getDoc(licenseRef),
      getDoc(codeRef),
    ]);

    if (existingLicense.exists()) {
      return { ok: false, reason: 'already_licensed' };
    }
    if (!codeSnap.exists()) {
      return { ok: false, reason: 'not_found' };
    }

    const codeData = codeSnap.data() as {
      code: string;
      status: string;
      plan: string;
      note: string;
      createdBy: string;
    };
    if (codeData.status !== 'available') {
      return { ok: false, reason: 'already_used' };
    }

    const batch = writeBatch(db);
    batch.update(codeRef, {
      status: 'redeemed',
      redeemedBy: uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(licenseRef, {
      ownerId: uid,
      activationCode: code,
      plan: LICENSE_PLAN_LIFETIME,
      status: 'active',
      activatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return { ok: true, code };
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error ?? '');
    if (raw.includes('permission-denied')) {
      return { ok: false, reason: 'unverified' };
    }
    return { ok: false, reason: 'network' };
  }
}

export async function getPaymentConfig(): Promise<PaymentConfig> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'payment'));
    if (!snap.exists()) return DEFAULT_PAYMENT_CONFIG;
    return sanitizePaymentConfig(snap.data() as Partial<PaymentConfig>);
  } catch {
    return DEFAULT_PAYMENT_CONFIG;
  }
}

export async function savePaymentConfig(config: PaymentConfig): Promise<PaymentConfig> {
  const clean = sanitizePaymentConfig(config);
  try {
    await setDoc(doc(db, 'appConfig', 'payment'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    throw fail(error);
  }
}

export async function createActivationCodesBatch(
  adminUid: string,
  codes: string[],
  note: string
): Promise<void> {
  const safeNote = note.trim().slice(0, 120);
  try {
    const batch = writeBatch(db);
    for (const rawCode of codes.slice(0, 50)) {
      const code = normalizeActivationCode(rawCode);
      if (!isValidActivationCodeFormat(code)) continue;
      batch.set(doc(db, 'activationCodes', code), {
        code,
        status: 'available',
        plan: LICENSE_PLAN_LIFETIME,
        note: safeNote,
        createdBy: adminUid,
        redeemedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    throw fail(error);
  }
}

export async function listActivationCodes(): Promise<ActivationCodeRecord[]> {
  try {
    const q = query(
      collection(db, 'activationCodes'),
      where('plan', '==', LICENSE_PLAN_LIFETIME),
      limit(200)
    );
    const snap = await getDocs(q);
    const items: ActivationCodeRecord[] = snap.docs.map((d) => {
      const data = d.data() as {
        code: string;
        status: 'available' | 'redeemed';
        plan: typeof LICENSE_PLAN_LIFETIME;
        note: string;
        createdBy: string;
        redeemedBy: string;
        createdAt?: { toMillis?: () => number };
        updatedAt?: { toMillis?: () => number };
      };
      return {
        code: data.code || d.id,
        status: data.status === 'redeemed' ? 'redeemed' : 'available',
        plan: LICENSE_PLAN_LIFETIME,
        note: data.note || '',
        createdBy: data.createdBy || '',
        redeemedBy: data.redeemedBy || '',
        createdAtMs:
          typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0,
        updatedAtMs:
          typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : 0,
      };
    });
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    throw fail(error);
  }
}

export async function deleteUnusedActivationCode(code: string): Promise<void> {
  const safeCode = normalizeActivationCode(code);
  try {
    await deleteDoc(doc(db, 'activationCodes', safeCode));
  } catch (error) {
    throw fail(error);
  }
}

export async function getActivatedLicensesCount(): Promise<number> {
  try {
    const q = query(collection(db, 'licenses'), where('plan', '==', LICENSE_PLAN_LIFETIME));
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch {
    return 0;
  }
}

