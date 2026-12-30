import {
  EvidenceType,
  MasteryLevel,
  PortfolioState,
  Track,
  UserProfile,
} from '../types';

export const STORAGE_KEY = 'miyar_portfolio_v1';
export const LAST_GOOD_STORAGE_KEY = 'miyar_portfolio_last_good_v1';
export const RECOVERY_SNAPSHOT_KEY = 'miyar_portfolio_recovery_v1';
const FONT_SIZE_KEY = 'miyar_font_size_v1';
const GUIDE_DISMISSED_KEY = 'miyar_guide_dismissed_v1';

export const CURRENT_SCHEMA_VERSION = 2;

export type FontSizePreference = 'normal' | 'large';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SaveStatusResult =
  | { ok: true; savedAt: number }
  | { ok: false; error: 'quota_exceeded' | 'unavailable'; message: string };

export interface LoadPortfolioResult {
  state: PortfolioState;
  status: 'empty' | 'ok' | 'migrated' | 'corrupted';
  rawCorrupted?: string;
  lastGoodAvailable: boolean;
  error?: string;
}

export interface RecoverySnapshot {
  createdAt: number;
  reason: string;
  state: PortfolioState;
}

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  track: Track.PRE_SERVICE,
  specialty: 'الرياضيات',
  institution: 'الجامعة الأردنية',
  cohort: '2026/2027',
  onboarded: false,
};

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // ignore
  }
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createInitialState(): PortfolioState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: { ...DEFAULT_PROFILE },
    records: {},
    checklist: {},
    deletedEvidences: {},
  };
}

export function createDemoState(overrides?: Partial<UserProfile>): PortfolioState {
  const track = overrides?.track ?? Track.PRE_SERVICE;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: {
      name: overrides?.name || 'نموذج تجريبي',
      track,
      specialty: overrides?.specialty || 'الرياضيات',
      institution:
        overrides?.institution ||
        (track === Track.IN_SERVICE ? 'أكاديمية الملكة رانيا لتدريب المعلمين' : 'الجامعة الأردنية'),
      cohort: overrides?.cohort || '2026/2027',
      onboarded: true,
    },
    records: {
      '1.1.1': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-1',
            indicatorCode: '1.1.1',
            title: 'مراجعة المعرفة بوحدة الكسور للصف السادس',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-14',
            link: 'https://onedrive.live.com/?resid=demo111&authkey=!demo',
            artifactCode: '1.1.1_مراجعة-الكسور_خ1',
            reflection:
              'حدّدتُ الأخطاء المفاهيمية الشائعة في جمع الكسور غير متشابهة المقامات قبل تنفيذ الحصة، وصحّحتُ خطتي لاستخدام النماذج البصرية.',
            mentorFeedback: 'تنظيم واضح للمادة العلمية وتحضير مسبق ممتاز.',
          },
        ],
      },
      '1.4.1': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-2',
            indicatorCode: '1.4.1',
            title: 'خطة درس النسبة والتناسب وفق المنهاج الأردني',
            type: EvidenceType.LESSON_PLAN,
            experience: 1,
            date: '2026-10-20',
            link: 'https://drive.google.com/file/d/demo141/view?usp=sharing',
            artifactCode: '1.4.1_خطة-النسبة_خ1',
            reflection:
              'ربطتُ النتاجات الخاصة بدليل المعلم الأردني مباشرة بأنشطة الكتاب المدرسي وببطاقة تقويم ختامي.',
          },
        ],
      },
      '2.3.1': {
        mastery: MasteryLevel.EXCEEDING,
        evidences: [
          {
            id: 'demo-3',
            indicatorCode: '2.3.1',
            title: 'ميثاق الصف واتفاقية الاحترام المتبادل',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-18',
            link: 'https://1drv.ms/b/s!demo231',
            artifactCode: '2.3.1_ميثاق-الصف_خ1',
            reflection:
              'أشركتُ الطلبة في صياغة قواعد النقاش الآمن؛ لاحظتُ انخفاض المقاطعات وازدياد مشاركة الطلبة المترددين.',
          },
        ],
      },
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-4',
            indicatorCode: '2.4.2',
            title: 'ثلاث أوراق عمل متدرجة لدرس المعادلات الخطية',
            type: EvidenceType.STUDENT_WORK,
            experience: 2,
            date: '2026-11-09',
            link: 'https://ju.sharepoint.com/:f:/s/demo242',
            artifactCode: '2.4.2_اوراق-تمايز_خ2',
            reflection:
              'صممتُ نسخة دعم برسومات تمثيلية، ونسخة أساسية، ونسخة تحدٍّ لمسألة حياتية. رمّزتُ العينات بحروف دون أي أسماء.',
            mentorFeedback: 'تمايز فعلي يخدم الفروق الفردية؛ يُنصح بإضافة تعليق الطالب على اختيار مستواه.',
          },
        ],
      },
      '2.2.4': {
        mastery: MasteryLevel.WORKING_TOWARDS,
        evidences: [
          {
            id: 'demo-5',
            indicatorCode: '2.2.4',
            title: 'بطاقات خروج وتعديل تمهيد الحصة التالية',
            type: EvidenceType.ASSESSMENT_TOOL,
            experience: 2,
            date: '2026-11-12',
            link: '',
            artifactCode: '2.2.4_بطاقات-خروج_خ2',
            reflection:
              'أظهرت بطاقات الخروج تعثر 6 طلاب في التمييز بين المحيط والمساحة، فأضفتُ نشاط مقارنة بصري مدته 5 دقائق بداية الحصة التالية.',
          },
        ],
      },
      '3.1.2': {
        mastery: MasteryLevel.EXCEEDING,
        evidences: [
          {
            id: 'demo-6',
            indicatorCode: '3.1.2',
            title: 'سجل الحضور والالتزام الأسبوعي الموقّع',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-30',
            link: 'https://1drv.ms/b/s!demo312',
            artifactCode: '3.1.2_سجل-الحضور_خ1',
            reflection: 'التزمتُ بجميع أيام الخبرة المدرسية الأولى ومواعيد تسليم النماذج الأسبوعية.',
          },
        ],
      },
    },
    checklist: {
      'od-1': true,
      'od-2': true,
      'od-6': true,
    },
    deletedEvidences: {},
  };
}

/**
 * Migrates v1 (unversioned) or v2 stored JSON objects into the current schema version
 * without losing any user records, evidences, or legacy profile fields.
 */
export function migratePortfolioState(raw: unknown): {
  state: PortfolioState;
  migrated: boolean;
} | null {
  if (!isPlainObject(raw)) return null;
  if (!isPlainObject(raw.profile)) return null;

  const rawRecords = raw.records === undefined ? {} : raw.records;
  const rawChecklist = raw.checklist === undefined ? {} : raw.checklist;
  if (!isPlainObject(rawRecords) || !isPlainObject(rawChecklist)) return null;

  const sourceVersion = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
  const migrated = sourceVersion < CURRENT_SCHEMA_VERSION;

  const cleanRecords: PortfolioState['records'] = {};
  for (const [code, rec] of Object.entries(rawRecords)) {
    if (!isPlainObject(rec)) continue;
    if (!Array.isArray(rec.evidences)) return null;
    cleanRecords[code] = {
      mastery: (rec.mastery as MasteryLevel) ?? MasteryLevel.NONE,
      evidences: rec.evidences.map((ev) => ({ ...ev })),
      ...(typeof rec.updatedAt === 'number' && rec.updatedAt > 0 ? { updatedAt: rec.updatedAt } : {}),
    };
  }

  const cleanChecklist: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rawChecklist)) {
    if (Boolean(v)) cleanChecklist[k] = true;
  }

  const cleanDeleted: NonNullable<PortfolioState['deletedEvidences']> = {};
  if (isPlainObject(raw.deletedEvidences)) {
    for (const [id, tomb] of Object.entries(raw.deletedEvidences)) {
      if (
        isPlainObject(tomb) &&
        typeof tomb.id === 'string' &&
        typeof tomb.indicatorCode === 'string' &&
        typeof tomb.deletedAt === 'number'
      ) {
        cleanDeleted[id] = {
          id: tomb.id,
          indicatorCode: tomb.indicatorCode,
          deletedAt: tomb.deletedAt,
        };
      }
    }
  }

  const p = raw.profile as Partial<UserProfile>;
  let cleanInstConfig: UserProfile['institutionConfig'] | undefined;
  if (isPlainObject(p.institutionConfig)) {
    const ic = p.institutionConfig;
    const count = ic.experienceCount === 1 || ic.experienceCount === 2 || ic.experienceCount === 3
      ? ic.experienceCount
      : 3;
    const rawExps: unknown[] = Array.isArray(ic.experiences) ? ic.experiences : [];
    const experiences = rawExps
      .filter((e): e is Record<string, unknown> => isPlainObject(e))
      .filter((e) => e.number === 1 || e.number === 2 || e.number === 3)
      .map((e) => ({
        number: e.number as 1 | 2 | 3,
        label: typeof e.label === 'string' ? e.label.slice(0, 60) : '',
        duration: typeof e.duration === 'string' ? e.duration.slice(0, 60) : '',
      }));
    cleanInstConfig = {
      program: typeof ic.program === 'string' ? ic.program.slice(0, 120) : '',
      confirmed: Boolean(ic.confirmed),
      experienceCount: count,
      experiences,
    };
  }

  const state: PortfolioState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ...(typeof raw.lastSyncedAt === 'number' && raw.lastSyncedAt > 0
      ? { lastSyncedAt: raw.lastSyncedAt }
      : {}),
    profile: {
      name: typeof p.name === 'string' ? p.name : DEFAULT_PROFILE.name,
      track: p.track === Track.IN_SERVICE ? Track.IN_SERVICE : Track.PRE_SERVICE,
      specialty: typeof p.specialty === 'string' && p.specialty.trim() ? p.specialty : DEFAULT_PROFILE.specialty,
      institution:
        typeof p.institution === 'string' && p.institution.trim()
          ? p.institution
          : DEFAULT_PROFILE.institution,
      cohort: typeof p.cohort === 'string' ? p.cohort : DEFAULT_PROFILE.cohort,
      onboarded: Boolean(p.onboarded),
      ...(cleanInstConfig ? { institutionConfig: cleanInstConfig } : {}),
    },
    records: cleanRecords,
    checklist: cleanChecklist,
    deletedEvidences: cleanDeleted,
  };

  return { state, migrated };
}

function hasLastGoodBackup(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(LAST_GOOD_STORAGE_KEY));
  } catch {
    return false;
  }
}

/**
 * Loads portfolio state and reports corruption clearly instead of wiping stored data.
 */
export function loadPortfolioStateWithStatus(
  storage: StorageLike | null = getDefaultStorage()
): LoadPortfolioResult {
  if (!storage) {
    return {
      state: createInitialState(),
      status: 'empty',
      lastGoodAvailable: false,
    };
  }

  const lastGoodAvailable = hasLastGoodBackup(storage);
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch (err) {
    return {
      state: createInitialState(),
      status: 'corrupted',
      lastGoodAvailable,
      error: err instanceof Error ? err.message : 'تعذرت قراءة التخزين المحلي للمتصفح.',
    };
  }

  if (!raw) {
    return {
      state: createInitialState(),
      status: 'empty',
      lastGoodAvailable,
    };
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const result = migratePortfolioState(parsed);
    if (!result) {
      return {
        state: createInitialState(),
        status: 'corrupted',
        rawCorrupted: raw,
        lastGoodAvailable,
        error: 'بنية الملف المحلي غير سليمة أو تالفة. لم يُمسح الملف تلقائياً لحماية بياناتك.',
      };
    }
    return {
      state: result.state,
      status: result.migrated ? 'migrated' : 'ok',
      lastGoodAvailable,
    };
  } catch {
    return {
      state: createInitialState(),
      status: 'corrupted',
      rawCorrupted: raw,
      lastGoodAvailable,
      error: 'تعذّر تحليل بيانات الملف المحلي (JSON تالف). لم يُمسح الملف تلقائياً لحماية بياناتك.',
    };
  }
}

export function loadPortfolioState(
  storage: StorageLike | null = getDefaultStorage()
): PortfolioState {
  return loadPortfolioStateWithStatus(storage).state;
}

/**
 * Saves portfolio state honestly, reporting QuotaExceededError / unavailability instead of swallowing it.
 * Also refreshes the last-known-good local backup copy on every clean save.
 */
export function savePortfolioState(
  state: PortfolioState,
  storage: StorageLike | null = getDefaultStorage()
): SaveStatusResult {
  if (!storage) {
    return {
      ok: false,
      error: 'unavailable',
      message: 'التخزين المحلي غير متاح في هذا المتصفح (قد تكون في نافذة تصفح خفي مقيدة).',
    };
  }

  const versionedState: PortfolioState = {
    ...state,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  let serialized = '';
  try {
    serialized = JSON.stringify(versionedState);
    storage.setItem(STORAGE_KEY, serialized);
  } catch (err) {
    const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
    const isQuota =
      msg.includes('QuotaExceeded') ||
      msg.includes('quota') ||
      msg.includes('NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota ? 'quota_exceeded' : 'unavailable',
      message: isQuota
        ? 'امتلأت مساحة التخزين المحلي في المتصفح! حمّل نسخة احتياطية JSON فوراً ثم احذف بيانات المواقع القديمة غير اللازمة.'
        : 'تعذر حفظ التعديلات محلياً في هذا المتصفح. حمّل نسخة احتياطية JSON لحماية عملك.',
    };
  }

  // Best-effort refresh of last-known-good copy
  try {
    storage.setItem(LAST_GOOD_STORAGE_KEY, serialized);
  } catch {
    // Primary save already succeeded; keep older backup intact rather than failing main save
  }

  return { ok: true, savedAt: Date.now() };
}

export function createRecoverySnapshot(
  state: PortfolioState,
  reason: string,
  storage: StorageLike | null = getDefaultStorage()
): SaveStatusResult {
  if (!storage) {
    return {
      ok: false,
      error: 'unavailable',
      message: 'تعذّر إنشاء نسخة استرجاع محلية لأن التخزين غير متاح.',
    };
  }
  const snapshot: RecoverySnapshot = {
    createdAt: Date.now(),
    reason,
    state: {
      ...state,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    },
  };
  try {
    storage.setItem(RECOVERY_SNAPSHOT_KEY, JSON.stringify(snapshot));
    return { ok: true, savedAt: snapshot.createdAt };
  } catch {
    return {
      ok: false,
      error: 'quota_exceeded',
      message: 'امتلأت مساحة المتصفح وتعذر حفظ نسخة استرجاع إضافية.',
    };
  }
}

export function loadRecoverySnapshot(
  storage: StorageLike | null = getDefaultStorage()
): RecoverySnapshot | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(RECOVERY_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecoverySnapshot>;
    if (!parsed || typeof parsed.createdAt !== 'number' || !parsed.state) return null;
    const migrated = migratePortfolioState(parsed.state);
    if (!migrated) return null;
    return {
      createdAt: parsed.createdAt,
      reason: typeof parsed.reason === 'string' ? parsed.reason : 'نسخة استرجاع تلقائية',
      state: migrated.state,
    };
  } catch {
    return null;
  }
}

export function restoreLastGoodSnapshot(
  storage: StorageLike | null = getDefaultStorage()
): PortfolioState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAST_GOOD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const migrated = migratePortfolioState(parsed);
    return migrated ? migrated.state : null;
  } catch {
    return null;
  }
}

export function loadFontSizePreference(): FontSizePreference {
  try {
    const val = localStorage.getItem(FONT_SIZE_KEY);
    return val === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveFontSizePreference(size: FontSizePreference): void {
  try {
    localStorage.setItem(FONT_SIZE_KEY, size);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadGuideDismissed(): boolean {
  try {
    return localStorage.getItem(GUIDE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveGuideDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } else {
      localStorage.removeItem(GUIDE_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
