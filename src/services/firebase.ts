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
  DocumentSnapshot,
  QueryDocumentSnapshot,
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { EvidenceItem, EvidenceTombstone, MasteryLevel, PortfolioState, UserProfile } from '../types';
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
  FREE_EVIDENCE_LIMIT,
  FREE_SLOT_IDS,
  LICENSE_PLAN_LIFETIME,
  LicenseStatus,
  PaymentConfig,
  isValidActivationCodeFormat,
  normalizeActivationCode,
  sanitizePaymentConfig,
  validatePortfolioLicenseCount,
} from '../utils/licensing';
import {
  DEFAULT_PAGE_SIZE,
  SAFE_BATCH_SIZE,
  chunkOperations,
  computeCloudSyncDiff,
  paginateFetch,
} from '../utils/syncEngine';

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

function timestampToMs(val: unknown): number | undefined {
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

function mapCloudIndicatorDoc(d: QueryDocumentSnapshot): CloudIndicatorData {
  const data = d.data() as {
    indicatorCode: string;
    mastery: string;
    clientUpdatedAt?: number;
    updatedAt?: unknown;
  };
  return {
    indicatorCode: data.indicatorCode,
    mastery: data.mastery,
    updatedAtMs:
      typeof data.clientUpdatedAt === 'number' && data.clientUpdatedAt > 0
        ? data.clientUpdatedAt
        : timestampToMs(data.updatedAt),
  };
}

function mapCloudEvidenceDoc(d: QueryDocumentSnapshot): CloudEvidenceData {
  const data = d.data() as Omit<CloudEvidenceData, 'id' | 'createdAtMs' | 'updatedAtMs'> & {
    clientUpdatedAt?: number;
    createdAt?: unknown;
    updatedAt?: unknown;
  };
  return {
    id: d.id,
    indicatorCode: data.indicatorCode,
    title: data.title,
    type: data.type,
    experience: data.experience,
    date: data.date,
    link: data.link,
    artifactCode: data.artifactCode,
    reflection: data.reflection,
    mentorFeedback: data.mentorFeedback,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs:
      typeof data.clientUpdatedAt === 'number' && data.clientUpdatedAt > 0
        ? data.clientUpdatedAt
        : timestampToMs(data.updatedAt),
  };
}

function mapCloudTombstoneDoc(d: QueryDocumentSnapshot): EvidenceTombstone {
  const data = d.data() as {
    evidenceId?: string;
    indicatorCode?: string;
    deletedAtMs?: number;
  };
  return {
    id: data.evidenceId || d.id,
    indicatorCode: data.indicatorCode || '',
    deletedAt: typeof data.deletedAtMs === 'number' ? data.deletedAtMs : 0,
  };
}

async function fetchAllDocsPaginated(
  uid: string,
  subcollection: 'indicators' | 'evidences' | 'deletedEvidences',
  pageSize: number = DEFAULT_PAGE_SIZE
): Promise<{ docs: QueryDocumentSnapshot[]; complete: boolean; pagesFetched: number }> {
  const colRef = collection(db, 'users', uid, subcollection);
  const res = await paginateFetch<QueryDocumentSnapshot, DocumentSnapshot>(
    async (cursor, size) => {
      const q = cursor
        ? query(
            colRef,
            where('ownerId', '==', uid),
            orderBy(documentId()),
            startAfter(cursor),
            limit(size)
          )
        : query(colRef, where('ownerId', '==', uid), orderBy(documentId()), limit(size));
      const snap = await getDocs(q);
      const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      return {
        items: snap.docs,
        nextCursor: lastDoc,
        hasMore: snap.docs.length >= size,
      };
    },
    pageSize
  );
  return { docs: res.items, complete: res.complete, pagesFetched: res.pagesFetched };
}

export interface FullCloudPortfolioResult {
  exists: boolean;
  complete: boolean;
  profile: CloudProfileData | null;
  indicators: CloudIndicatorData[];
  evidences: CloudEvidenceData[];
  tombstones: EvidenceTombstone[];
  existingIndIds: Set<string>;
  existingEvIds: Set<string>;
  existingTombstoneIds: Set<string>;
}

/**
 * Loads the ENTIRE cloud portfolio across all pages using cursor-based pagination.
 * Never truncates at 200 evidences or 50 indicators.
 */
export async function fetchAllCloudPortfolio(uid: string): Promise<FullCloudPortfolioResult> {
  const path = `users/${uid}`;
  try {
    const [profileSnap, indRes, evRes, tombRes] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      fetchAllDocsPaginated(uid, 'indicators', DEFAULT_PAGE_SIZE),
      fetchAllDocsPaginated(uid, 'evidences', DEFAULT_PAGE_SIZE),
      fetchAllDocsPaginated(uid, 'deletedEvidences', DEFAULT_PAGE_SIZE),
    ]);

    const profileDoc = profileSnap.exists() ? (profileSnap.data() as CloudProfileData) : null;
    const indicators = indRes.docs.map(mapCloudIndicatorDoc);
    const evidences = evRes.docs.map(mapCloudEvidenceDoc);
    const tombstones = tombRes.docs.map(mapCloudTombstoneDoc);
    const complete = indRes.complete && evRes.complete && tombRes.complete;

    return {
      exists:
        profileDoc !== null ||
        indicators.length > 0 ||
        evidences.length > 0 ||
        tombstones.length > 0,
      complete,
      profile: profileDoc,
      indicators,
      evidences,
      tombstones,
      existingIndIds: new Set(indRes.docs.map((d) => d.id)),
      existingEvIds: new Set(evRes.docs.map((d) => d.id)),
      existingTombstoneIds: new Set(tombRes.docs.map((d) => d.id)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function readFreeSlots(uid: string): Promise<Map<string, string>> {
  const map = new Map<string, string>(); // slotId -> evidenceId
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'freeSlots'), where('ownerId', '==', uid))
  );
  for (const d of snap.docs) {
    const data = d.data() as { evidenceId?: string };
    if (data.evidenceId) {
      map.set(d.id, data.evidenceId);
    }
  }
  return map;
}

export async function saveCloudMastery(
  uid: string,
  indicatorCode: string,
  mastery: MasteryLevel,
  fallbackProfile: UserProfile,
  fallbackChecklist: Record<string, boolean>,
  clientUpdatedAtMs: number = Date.now()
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
        clientUpdatedAt: Math.max(0, Math.floor(clientUpdatedAtMs)),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        ownerId: uid,
        indicatorCode,
        mastery,
        clientUpdatedAt: Math.max(0, Math.floor(clientUpdatedAtMs)),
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
  fallbackChecklist: Record<string, boolean>,
  isActivated: boolean = false
): Promise<void> {
  const evPath = `users/${uid}/evidences/${item.id}`;
  const evRef = doc(db, 'users', uid, 'evidences', item.id);
  const indKey = indicatorCodeToKey(item.indicatorCode);
  const indRef = doc(db, 'users', uid, 'indicators', indKey);
  const profileRef = doc(db, 'users', uid);
  const evPayload = sanitizeEvidencePayload(uid, item);
  const clientUpdatedAt = Math.max(0, Math.floor(item.updatedAt ?? Date.now()));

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
        clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(indRef, {
        ownerId: uid,
        indicatorCode: evPayload.indicatorCode,
        mastery,
        clientUpdatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (evSnap.exists()) {
      // Preserve createdAt strictly on updates!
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
        clientUpdatedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      // Enforce free-tier 3-slot quota atomically when user is not licensed
      if (!isActivated) {
        const [slots, allExistingEvs] = await Promise.all([
          readFreeSlots(uid),
          fetchAllDocsPaginated(uid, 'evidences', DEFAULT_PAGE_SIZE),
        ]);
        const liveEvIds = new Set(allExistingEvs.docs.map((d) => d.id));
        if (liveEvIds.size >= FREE_EVIDENCE_LIMIT) {
          throw new Error(`FREE_LIMIT_REACHED:${FREE_EVIDENCE_LIMIT}`);
        }
        // Backfill any unslotted legacy evidences and find a free slot for item.id
        const occupiedEvIds = new Set<string>();
        const freeSlotIds: string[] = [];
        for (const slotId of FREE_SLOT_IDS) {
          const boundEvId = slots.get(slotId);
          if (boundEvId && liveEvIds.has(boundEvId)) {
            occupiedEvIds.add(boundEvId);
          } else {
            freeSlotIds.push(slotId);
          }
        }
        for (const oldEvId of liveEvIds) {
          if (!occupiedEvIds.has(oldEvId) && freeSlotIds.length > 0) {
            const slotId = freeSlotIds.shift()!;
            batch.set(doc(db, 'users', uid, 'freeSlots', slotId), {
              ownerId: uid,
              evidenceId: oldEvId,
              updatedAt: serverTimestamp(),
            });
          }
        }
        const targetSlotId = freeSlotIds.shift();
        if (!targetSlotId) {
          throw new Error(`FREE_LIMIT_REACHED:${FREE_EVIDENCE_LIMIT}`);
        }
        batch.set(doc(db, 'users', uid, 'freeSlots', targetSlotId), {
          ownerId: uid,
          evidenceId: item.id,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(evRef, {
        ...evPayload,
        clientUpdatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('FREE_LIMIT_REACHED:')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, evPath);
  }
}

export async function deleteCloudEvidence(
  uid: string,
  indicatorCode: string,
  evidenceId: string,
  nextMastery: MasteryLevel,
  deletedAtMs: number = Date.now()
): Promise<void> {
  const evPath = `users/${uid}/evidences/${evidenceId}`;
  const evRef = doc(db, 'users', uid, 'evidences', evidenceId);
  const indKey = indicatorCodeToKey(indicatorCode);
  const indRef = doc(db, 'users', uid, 'indicators', indKey);
  const tombRef = doc(db, 'users', uid, 'deletedEvidences', evidenceId);
  const safeDeletedAt = Math.max(0, Math.floor(deletedAtMs));

  try {
    const [profileSnap, indSnap, tombSnap, slots] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(indRef),
      getDoc(tombRef),
      readFreeSlots(uid),
    ]);
    const batch = writeBatch(db);
    batch.delete(evRef);

    // Free any slot pointing to this deleted evidence atomically
    for (const [slotId, boundEvId] of slots.entries()) {
      if (boundEvId === evidenceId) {
        batch.delete(doc(db, 'users', uid, 'freeSlots', slotId));
      }
    }

    if (profileSnap.exists()) {
      if (tombSnap.exists()) {
        const prevMs = (tombSnap.data() as { deletedAtMs?: number }).deletedAtMs ?? 0;
        batch.update(tombRef, {
          deletedAtMs: Math.max(prevMs, safeDeletedAt),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(tombRef, {
          ownerId: uid,
          evidenceId,
          indicatorCode,
          deletedAtMs: safeDeletedAt,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (indSnap.exists()) {
      batch.update(indRef, {
        mastery: nextMastery,
        clientUpdatedAt: safeDeletedAt,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, evPath);
  }
}

type BatchedWriteOp = (batch: ReturnType<typeof writeBatch>) => void;

export interface FullUploadResult {
  uploadedEvidences: number;
  updatedEvidences: number;
  deletedEvidences: number;
  tombstonesSynced: number;
  batchesCommitted: number;
}

export async function uploadFullPortfolioToCloud(
  uid: string,
  state: PortfolioState,
  options: { isActivated?: boolean } = {}
): Promise<FullUploadResult> {
  const rootPath = `users/${uid}`;
  const isActivated = Boolean(options.isActivated);

  try {
    // 1. Always fetch ALL pages before computing creates/updates/deletes
    const remote = await fetchAllCloudPortfolio(uid);
    if (!remote.complete) {
      throw new Error('CLOUD_READ_INCOMPLETE');
    }

    // 2. Enforce license quota for non-activated accounts before touching Firestore
    const totalTargetEvidences = Object.values(state.records).reduce(
      (sum, rec) => sum + rec.evidences.length,
      0
    );
    const licenseCheck = validatePortfolioLicenseCount(totalTargetEvidences, isActivated);
    if (!licenseCheck.ok) {
      throw new Error(`FREE_LIMIT_REACHED:${FREE_EVIDENCE_LIMIT}`);
    }

    const diff = computeCloudSyncDiff(
      state,
      remote.existingIndIds,
      remote.existingEvIds,
      remote.existingTombstoneIds,
      remote.complete,
      indicatorCodeToKey
    );

    const ops: BatchedWriteOp[] = [];

    // 3. Profile MUST be written first (so hasParentProfileAfter succeeds in the first batch)
    const profileRef = doc(db, 'users', uid);
    const profilePayload = sanitizeProfilePayload(uid, state.profile, state.checklist);
    const profileExists = remote.profile !== null;
    if (profileExists) {
      ops.push((batch) =>
        batch.update(profileRef, {
          name: profilePayload.name,
          track: profilePayload.track,
          specialty: profilePayload.specialty,
          institution: profilePayload.institution,
          cohort: profilePayload.cohort,
          onboarded: profilePayload.onboarded,
          checklistDone: profilePayload.checklistDone,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      ops.push((batch) =>
        batch.set(profileRef, {
          ...profilePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    // 4. Commit profile first if creating fresh so subsequent batches always see parent profile
    let batchesCommitted = 0;
    if (!profileExists) {
      const firstBatch = writeBatch(db);
      ops.shift()!(firstBatch);
      await firstBatch.commit();
      batchesCommitted += 1;
    }

    // 5. Indicators (create vs update preserving createdAt)
    for (const ind of diff.indicatorsToCreate) {
      const indRef = doc(db, 'users', uid, 'indicators', indicatorCodeToKey(ind.code));
      ops.push((batch) =>
        batch.set(indRef, {
          ownerId: uid,
          indicatorCode: ind.code,
          mastery: ind.mastery,
          clientUpdatedAt: Math.max(0, Math.floor(ind.updatedAt ?? Date.now())),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const ind of diff.indicatorsToUpdate) {
      const indRef = doc(db, 'users', uid, 'indicators', indicatorCodeToKey(ind.code));
      ops.push((batch) =>
        batch.update(indRef, {
          mastery: ind.mastery,
          clientUpdatedAt: Math.max(0, Math.floor(ind.updatedAt ?? Date.now())),
          updatedAt: serverTimestamp(),
        })
      );
    }

    // 6. Free slots assignment for unactivated accounts creating new evidences
    const freeSlotOps: BatchedWriteOp[] = [];
    const slotBindingByEvId = new Map<string, string>();
    let slotsToDelete: string[] = [];

    if (!isActivated) {
      const existingSlots = await readFreeSlots(uid);
      const deletedSet = new Set(diff.evidencesToDelete);
      const occupiedIds = new Set<string>();
      const availableSlots: string[] = [];

      for (const slotId of FREE_SLOT_IDS) {
        const boundEvId = existingSlots.get(slotId);
        if (boundEvId && remote.existingEvIds.has(boundEvId) && !deletedSet.has(boundEvId)) {
          occupiedIds.add(boundEvId);
        } else {
          if (boundEvId && (!remote.existingEvIds.has(boundEvId) || deletedSet.has(boundEvId))) {
            slotsToDelete.push(slotId);
          }
          availableSlots.push(slotId);
        }
      }

      // Reuse slots freed by deletes first; allocate for new evidences
      for (const ev of diff.evidencesToCreate) {
        if (!occupiedIds.has(ev.id)) {
          const slotId = availableSlots.shift();
          if (!slotId) {
            throw new Error(`FREE_LIMIT_REACHED:${FREE_EVIDENCE_LIMIT}`);
          }
          slotBindingByEvId.set(ev.id, slotId);
          freeSlotOps.push((batch) =>
            batch.set(doc(db, 'users', uid, 'freeSlots', slotId), {
              ownerId: uid,
              evidenceId: ev.id,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
      slotsToDelete = slotsToDelete.filter((s) => !Array.from(slotBindingByEvId.values()).includes(s));
    }

    // 7. Tombstones (write before/with deletes so other devices see deletions reliably)
    for (const tomb of diff.tombstonesToCreate) {
      const tombRef = doc(db, 'users', uid, 'deletedEvidences', tomb.id);
      ops.push((batch) =>
        batch.set(tombRef, {
          ownerId: uid,
          evidenceId: tomb.id,
          indicatorCode: tomb.indicatorCode,
          deletedAtMs: Math.max(0, Math.floor(tomb.deletedAt)),
          updatedAt: serverTimestamp(),
        })
      );
    }

    // 8. Deletes (only emitted when remote.complete === true AND tombstoned!)
    for (const delId of diff.evidencesToDelete) {
      const evRef = doc(db, 'users', uid, 'evidences', delId);
      ops.push((batch) => batch.delete(evRef));
    }
    for (const slotId of slotsToDelete) {
      ops.push((batch) => batch.delete(doc(db, 'users', uid, 'freeSlots', slotId)));
    }

    // 9. Evidence updates (preserve createdAt!)
    for (const ev of diff.evidencesToUpdate) {
      const evPayload = sanitizeEvidencePayload(uid, ev);
      const evRef = doc(db, 'users', uid, 'evidences', ev.id);
      ops.push((batch) =>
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
          clientUpdatedAt: Math.max(0, Math.floor(ev.updatedAt ?? Date.now())),
          updatedAt: serverTimestamp(),
        })
      );
    }

    // 10. Evidence creates (keep each create atomic with its freeSlot binding!)
    if (!isActivated && diff.evidencesToCreate.length > 0) {
      const atomicCreateBatch = writeBatch(db);
      for (const ev of diff.evidencesToCreate) {
        const evPayload = sanitizeEvidencePayload(uid, ev);
        atomicCreateBatch.set(doc(db, 'users', uid, 'evidences', ev.id), {
          ...evPayload,
          clientUpdatedAt: Math.max(0, Math.floor(ev.updatedAt ?? Date.now())),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const slotOp of freeSlotOps) {
        slotOp(atomicCreateBatch);
      }
      // First flush any deletes so freed slots are available before atomic creates
      const priorChunks = chunkOperations(ops, SAFE_BATCH_SIZE);
      for (const chunk of priorChunks) {
        const b = writeBatch(db);
        for (const op of chunk) op(b);
        await b.commit();
        batchesCommitted += 1;
      }
      await atomicCreateBatch.commit();
      batchesCommitted += 1;
    } else {
      for (const ev of diff.evidencesToCreate) {
        const evPayload = sanitizeEvidencePayload(uid, ev);
        const evRef = doc(db, 'users', uid, 'evidences', ev.id);
        ops.push((batch) =>
          batch.set(evRef, {
            ...evPayload,
            clientUpdatedAt: Math.max(0, Math.floor(ev.updatedAt ?? Date.now())),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      const chunks = chunkOperations(ops, SAFE_BATCH_SIZE);
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        for (const op of chunk) op(batch);
        await batch.commit();
        batchesCommitted += 1;
      }
    }

    return {
      uploadedEvidences: diff.evidencesToCreate.length,
      updatedEvidences: diff.evidencesToUpdate.length,
      deletedEvidences: diff.evidencesToDelete.length,
      tombstonesSynced: diff.tombstonesToCreate.length,
      batchesCommitted,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('FREE_LIMIT_REACHED:') || error.message === 'CLOUD_READ_INCOMPLETE')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, rootPath);
  }
}

export interface CloudSnapshotBundle {
  exists: boolean;
  complete: boolean;
  profile: CloudProfileData | null;
  indicators: CloudIndicatorData[];
  evidences: CloudEvidenceData[];
  tombstones: EvidenceTombstone[];
}

export function subscribeToCloudPortfolio(
  uid: string,
  onChange: (bundle: CloudSnapshotBundle) => void,
  onError: (err: Error) => void
): () => void {
  let profileDoc: CloudProfileData | null = null;
  let indicators: CloudIndicatorData[] = [];
  let evidences: CloudEvidenceData[] = [];
  let tombstones: EvidenceTombstone[] = [];
  let profileReady = false;
  let indReady = false;
  let evReady = false;
  let tombReady = false;

  const emitIfReady = () => {
    if (!profileReady || !indReady || !evReady || !tombReady) return;
    onChange({
      exists:
        profileDoc !== null ||
        indicators.length > 0 ||
        evidences.length > 0 ||
        tombstones.length > 0,
      complete: true,
      profile: profileDoc,
      indicators,
      evidences,
      tombstones,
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

  // No artificial limit(50) / limit(200) cap so portfolios with 205, 500, 600+ evidences load completely
  const indQuery = query(
    collection(db, 'users', uid, 'indicators'),
    where('ownerId', '==', uid)
  );
  const unsubIndicators = onSnapshot(
    indQuery,
    (snap) => {
      indicators = snap.docs.map(mapCloudIndicatorDoc);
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
    where('ownerId', '==', uid)
  );
  const unsubEvidences = onSnapshot(
    evQuery,
    (snap) => {
      evidences = snap.docs.map(mapCloudEvidenceDoc);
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

  const tombQuery = query(
    collection(db, 'users', uid, 'deletedEvidences'),
    where('ownerId', '==', uid)
  );
  const unsubTombstones = onSnapshot(
    tombQuery,
    (snap) => {
      tombstones = snap.docs.map(mapCloudTombstoneDoc);
      tombReady = true;
      emitIfReady();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/deletedEvidences`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubProfile();
    unsubIndicators();
    unsubEvidences();
    unsubTombstones();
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

