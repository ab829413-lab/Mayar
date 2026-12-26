import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { EvidenceItem, MasteryLevel, PortfolioState, UserProfile } from '../types';
import {
  CloudEvidenceData,
  CloudIndicatorData,
  CloudProfileData,
  indicatorCodeToKey,
  sanitizeEvidencePayload,
  sanitizeProfilePayload,
} from '../utils/cloudSync';
import {
  DEFAULT_PAYMENT_CONFIG,
  LICENSE_PLAN_LIFETIME,
  LicenseStatus,
  PaymentConfig,
  isValidActivationCodeFormat,
  normalizeActivationCode,
  sanitizePaymentConfig,
} from '../utils/licensing';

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

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

async function testConnection(): Promise<void> {
  if (connectionTested) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      connectionTested = false;
      console.warn('Cloud Firestore is currently unreachable; operating in local offline mode.');
    }
  }
}

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      void testConnection();
    }
    cb(user);
  });
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export async function saveCloudProfile(
  uid: string,
  profile: UserProfile,
  checklist: Record<string, boolean>
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload = sanitizeProfilePayload(uid, profile, checklist);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: payload.name,
        track: payload.track,
        specialty: payload.specialty,
        institution: payload.institution,
        cohort: payload.cohort,
        onboarded: payload.onboarded,
        checklistDone: payload.checklistDone,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudMastery(
  uid: string,
  indicatorCode: string,
  mastery: MasteryLevel,
  fallbackProfile: UserProfile,
  fallbackChecklist: Record<string, boolean>
): Promise<void> {
  const key = indicatorCodeToKey(indicatorCode);
  const path = `users/${uid}/indicators/${key}`;
  const ref = doc(db, 'users', uid, 'indicators', key);
  const profileRef = doc(db, 'users', uid);

  try {
    const [profileSnap, indSnap] = await Promise.all([getDoc(profileRef), getDoc(ref)]);
    const batch = writeBatch(db);
    if (!profileSnap.exists()) {
      batch.set(profileRef, {
        ...sanitizeProfilePayload(uid, fallbackProfile, fallbackChecklist),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (indSnap.exists()) {
      batch.update(ref, {
        mastery,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        ownerId: uid,
        indicatorCode,
        mastery,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudEvidence(
  uid: string,
  item: EvidenceItem,
  mastery: MasteryLevel,
  fallbackProfile: UserProfile,
  fallbackChecklist: Record<string, boolean>
): Promise<void> {
  const evPath = `users/${uid}/evidences/${item.id}`;
  const evRef = doc(db, 'users', uid, 'evidences', item.id);
  const indKey = indicatorCodeToKey(item.indicatorCode);
  const indRef = doc(db, 'users', uid, 'indicators', indKey);
  const profileRef = doc(db, 'users', uid);
  const evPayload = sanitizeEvidencePayload(uid, item);

  try {
    const [profileSnap, indSnap, evSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(indRef),
      getDoc(evRef),
    ]);
    const batch = writeBatch(db);

    if (!profileSnap.exists()) {
      batch.set(profileRef, {
        ...sanitizeProfilePayload(uid, fallbackProfile, fallbackChecklist),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (indSnap.exists()) {
      batch.update(indRef, {
        mastery,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(indRef, {
        ownerId: uid,
        indicatorCode: evPayload.indicatorCode,
        mastery,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (evSnap.exists()) {
      batch.update(evRef, {
        indicatorCode: evPayload.indicatorCode,
        title: evPayload.title,
        type: evPayload.type,
        experience: evPayload.experience,
        date: evPayload.date,
        link: evPayload.link,
        artifactCode: evPayload.artifactCode,
        reflection: evPayload.reflection,
        mentorFeedback: evPayload.mentorFeedback,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(evRef, {
        ...evPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, evPath);
  }
}

export async function deleteCloudEvidence(
  uid: string,
  indicatorCode: string,
  evidenceId: string,
  nextMastery: MasteryLevel
): Promise<void> {
  const evPath = `users/${uid}/evidences/${evidenceId}`;
  const evRef = doc(db, 'users', uid, 'evidences', evidenceId);
  const indKey = indicatorCodeToKey(indicatorCode);
  const indRef = doc(db, 'users', uid, 'indicators', indKey);

  try {
    const batch = writeBatch(db);
    batch.delete(evRef);
    const indSnap = await getDoc(indRef);
    if (indSnap.exists()) {
      batch.update(indRef, {
        mastery: nextMastery,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, evPath);
  }
}

export async function uploadFullPortfolioToCloud(
  uid: string,
  state: PortfolioState
): Promise<void> {
  const rootPath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const profileRef = doc(db, 'users', uid);
    const existingProfile = await getDoc(profileRef);
    const profilePayload = sanitizeProfilePayload(uid, state.profile, state.checklist);

    if (existingProfile.exists()) {
      batch.update(profileRef, {
        name: profilePayload.name,
        track: profilePayload.track,
        specialty: profilePayload.specialty,
        institution: profilePayload.institution,
        cohort: profilePayload.cohort,
        onboarded: profilePayload.onboarded,
        checklistDone: profilePayload.checklistDone,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        ...profilePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Read existing indicator/evidence docs so we cleanly update vs create without clobbering createdAt
    const [existingIndsSnap, existingEvsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'indicators'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'evidences'), where('ownerId', '==', uid), limit(200))),
    ]);

    const existingIndIds = new Set(existingIndsSnap.docs.map((d) => d.id));
    const existingEvIds = new Set(existingEvsSnap.docs.map((d) => d.id));

    for (const [code, rec] of Object.entries(state.records)) {
      const hasData = rec.evidences.length > 0 || rec.mastery !== MasteryLevel.NONE;
      if (!hasData) continue;

      const indKey = indicatorCodeToKey(code);
      const indRef = doc(db, 'users', uid, 'indicators', indKey);
      if (existingIndIds.has(indKey)) {
        batch.update(indRef, {
          mastery: rec.mastery,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(indRef, {
          ownerId: uid,
          indicatorCode: code,
          mastery: rec.mastery,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const ev of rec.evidences) {
        const evRef = doc(db, 'users', uid, 'evidences', ev.id);
        const evPayload = sanitizeEvidencePayload(uid, ev);
        if (existingEvIds.has(ev.id)) {
          batch.update(evRef, {
            indicatorCode: evPayload.indicatorCode,
            title: evPayload.title,
            type: evPayload.type,
            experience: evPayload.experience,
            date: evPayload.date,
            link: evPayload.link,
            artifactCode: evPayload.artifactCode,
            reflection: evPayload.reflection,
            mentorFeedback: evPayload.mentorFeedback,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(evRef, {
            ...evPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, rootPath);
  }
}

export interface CloudSnapshotBundle {
  exists: boolean;
  profile: CloudProfileData | null;
  indicators: CloudIndicatorData[];
  evidences: CloudEvidenceData[];
}

export function subscribeToCloudPortfolio(
  uid: string,
  onChange: (bundle: CloudSnapshotBundle) => void,
  onError: (err: Error) => void
): () => void {
  let profileDoc: CloudProfileData | null = null;
  let indicators: CloudIndicatorData[] = [];
  let evidences: CloudEvidenceData[] = [];
  let profileReady = false;
  let indReady = false;
  let evReady = false;

  const emitIfReady = () => {
    if (!profileReady || !indReady || !evReady) return;
    onChange({
      exists: profileDoc !== null || indicators.length > 0 || evidences.length > 0,
      profile: profileDoc,
      indicators,
      evidences,
    });
  };

  const unsubProfile = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      profileDoc = snap.exists() ? (snap.data() as CloudProfileData) : null;
      profileReady = true;
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const indQuery = query(
    collection(db, 'users', uid, 'indicators'),
    where('ownerId', '==', uid),
    limit(50)
  );
  const unsubIndicators = onSnapshot(
    indQuery,
    (snap) => {
      indicators = snap.docs.map((d) => d.data() as CloudIndicatorData);
      indReady = true;
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/indicators`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const evQuery = query(
    collection(db, 'users', uid, 'evidences'),
    where('ownerId', '==', uid),
    limit(200)
  );
  const unsubEvidences = onSnapshot(
    evQuery,
    (snap) => {
      evidences = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudEvidenceData, 'id'>),
      }));
      evReady = true;
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/evidences`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubProfile();
    unsubIndicators();
    unsubEvidences();
  };
}

// =============================================================================
// Licensing & One-Time Activation Codes
// =============================================================================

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
        onChange({ active: false });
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
      try {
        handleFirestoreError(error, OperationType.GET, `licenses/${uid}`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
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
  const path = 'appConfig/payment';
  const clean = sanitizePaymentConfig(config);
  try {
    await setDoc(doc(db, 'appConfig', 'payment'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return clean;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createActivationCodesBatch(
  adminUid: string,
  codes: string[],
  note: string
): Promise<void> {
  const path = 'activationCodes';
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
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listActivationCodes(): Promise<ActivationCodeRecord[]> {
  const path = 'activationCodes';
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
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteUnusedActivationCode(code: string): Promise<void> {
  const safeCode = normalizeActivationCode(code);
  const path = `activationCodes/${safeCode}`;
  try {
    await deleteDoc(doc(db, 'activationCodes', safeCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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

