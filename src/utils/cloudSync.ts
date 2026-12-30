import {
  EvidenceItem,
  EvidenceTombstone,
  EvidenceType,
  ExperienceNumber,
  IndicatorRecord,
  MasteryLevel,
  PortfolioState,
  Track,
  UserProfile,
} from '../types';

// Single source of truth for validation constraints across form, import, storage, and Firestore rules.
export const CLOUD_LIMITS = {
  NAME_MAX: 120,
  SPECIALTY_MAX: 80,
  INSTITUTION_MAX: 120,
  COHORT_MAX: 40,
  TITLE_MAX: 200,
  LINK_MAX: 1000,
  ARTIFACT_CODE_MAX: 120,
  REFLECTION_MAX: 2000,
  MENTOR_FEEDBACK_MAX: 1000,
  CHECKLIST_ALLOWED: ['od-1', 'od-2', 'od-3', 'od-4', 'od-5', 'od-6'] as const,
};

const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const INDICATOR_CODE_PATTERN = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const VALID_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export class CloudValidationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join(' '));
    this.name = 'CloudValidationError';
    this.issues = issues;
  }
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

export function indicatorCodeToKey(code: string): string {
  return code.replace(/\./g, '_');
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_PATTERN.test(id);
}

export function isValidIndicatorCode(code: string): boolean {
  return typeof code === 'string' && code.length >= 5 && code.length <= 12 && INDICATOR_CODE_PATTERN.test(code);
}

/**
 * Returns local calendar date in YYYY-MM-DD format (avoids UTC day-shift bugs).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Strictly validates that rawDate matches YYYY-MM-DD AND is a real Gregorian calendar date.
 * Rejects impossible dates like 2026-02-31, 2025-02-29, or 2026-99-99.
 */
export function isValidCalendarDate(rawDate: string): boolean {
  const s = String(rawDate ?? '').trim();
  if (!DATE_PATTERN.test(s)) return false;
  const [yStr, mStr, dStr] = s.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1990 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Strict date validator: returns normalized YYYY-MM-DD string or null if invalid.
 * Never substitutes today's date silently.
 */
export function parseValidDateOrNull(rawDate: string): string | null {
  const s = String(rawDate ?? '').trim();
  return isValidCalendarDate(s) ? s : null;
}

export function validateProfileStrict(profile: UserProfile): ValidationResult {
  const errors: string[] = [];
  const name = String(profile.name ?? '').trim();
  const specialty = String(profile.specialty ?? '').trim();
  const institution = String(profile.institution ?? '').trim();
  const cohort = String(profile.cohort ?? '').trim();

  if (name.length > CLOUD_LIMITS.NAME_MAX) {
    errors.push(`الاسم يتجاوز الحد المسموح (${CLOUD_LIMITS.NAME_MAX} حرفاً).`);
  }
  if (profile.track !== Track.PRE_SERVICE && profile.track !== Track.IN_SERVICE) {
    errors.push('المسار التدريبي غير صالح.');
  }
  if (specialty.length < 1 || specialty.length > CLOUD_LIMITS.SPECIALTY_MAX) {
    errors.push(`التخصص يجب أن يكون بين 1 و${CLOUD_LIMITS.SPECIALTY_MAX} حرفاً.`);
  }
  if (institution.length < 1 || institution.length > CLOUD_LIMITS.INSTITUTION_MAX) {
    errors.push(`الجامعة أو المؤسسة يجب أن تكون بين 1 و${CLOUD_LIMITS.INSTITUTION_MAX} حرفاً.`);
  }
  if (cohort.length > CLOUD_LIMITS.COHORT_MAX) {
    errors.push(`الدفعة / العام الدراسي يتجاوز الحد المسموح (${CLOUD_LIMITS.COHORT_MAX} حرفاً).`);
  }
  return { ok: errors.length === 0, errors };
}

export function validateEvidenceStrict(item: EvidenceItem): ValidationResult {
  const errors: string[] = [];
  if (!isValidFirestoreId(item.id)) {
    errors.push(`معرّف الدليل غير صالح: ${String(item.id)}`);
  }
  if (!isValidIndicatorCode(item.indicatorCode)) {
    errors.push(`رمز المؤشر غير صالح: ${String(item.indicatorCode)}`);
  }
  const title = String(item.title ?? '').trim();
  if (title.length === 0) {
    errors.push('عنوان الدليل مطلوب.');
  } else if (title.length > CLOUD_LIMITS.TITLE_MAX) {
    errors.push(`عنوان الدليل (${title.length}) يتجاوز الحد المسموح (${CLOUD_LIMITS.TITLE_MAX} حرفاً).`);
  }
  const validTypes = Object.values(EvidenceType) as string[];
  if (!validTypes.includes(item.type)) {
    errors.push(`نوع الدليل غير صالح: ${String(item.type)}`);
  }
  const expNum = Number(item.experience);
  if (!Number.isInteger(expNum) || (expNum !== 1 && expNum !== 2 && expNum !== 3)) {
    errors.push(`رقم الخبرة المدرسية غير صالح (${String(item.experience)}). يجب أن يكون 1 أو 2 أو 3.`);
  }
  if (!isValidCalendarDate(item.date)) {
    errors.push(`تاريخ التنفيذ غير صحيح تقويمياً (${String(item.date)}). استخدم صيغة YYYY-MM-DD لتاريخ حقيقي.`);
  }
  const link = String(item.link ?? '').trim();
  if (link.length > CLOUD_LIMITS.LINK_MAX) {
    errors.push(`الرابط (${link.length}) يتجاوز الحد المسموح (${CLOUD_LIMITS.LINK_MAX} حرفاً).`);
  }
  const artifactCode = String(item.artifactCode ?? '').trim();
  if (artifactCode.length === 0) {
    errors.push('رمز الملف مطلوب.');
  } else if (artifactCode.length > CLOUD_LIMITS.ARTIFACT_CODE_MAX) {
    errors.push(`رمز الملف (${artifactCode.length}) يتجاوز الحد المسموح (${CLOUD_LIMITS.ARTIFACT_CODE_MAX} حرفاً).`);
  }
  const reflection = String(item.reflection ?? '').trim();
  if (reflection.length === 0) {
    errors.push('التأمل / شرح تحقق المؤشر مطلوب.');
  } else if (reflection.length > CLOUD_LIMITS.REFLECTION_MAX) {
    errors.push(`التأمل (${reflection.length}) يتجاوز الحد المسموح (${CLOUD_LIMITS.REFLECTION_MAX} حرفاً).`);
  }
  const mentorFeedback = String(item.mentorFeedback ?? '').trim();
  if (mentorFeedback.length > CLOUD_LIMITS.MENTOR_FEEDBACK_MAX) {
    errors.push(`ملاحظات الموجه (${mentorFeedback.length}) تتجاوز الحد المسموح (${CLOUD_LIMITS.MENTOR_FEEDBACK_MAX} حرفاً).`);
  }

  return { ok: errors.length === 0, errors };
}

export function checklistMapToDoneArray(checklist: Record<string, boolean>): string[] {
  return CLOUD_LIMITS.CHECKLIST_ALLOWED.filter((id) => Boolean(checklist[id]));
}

export function doneArrayToChecklistMap(done: string[] | undefined): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  if (!Array.isArray(done)) return map;
  for (const id of CLOUD_LIMITS.CHECKLIST_ALLOWED) {
    if (done.includes(id)) map[id] = true;
  }
  return map;
}

/**
 * Validates and builds Firestore profile payload WITHOUT silent truncation.
 * Throws CloudValidationError if any field violates CLOUD_LIMITS.
 */
export function sanitizeProfilePayload(
  ownerId: string,
  profile: UserProfile,
  checklist: Record<string, boolean>
) {
  const check = validateProfileStrict(profile);
  if (!check.ok) {
    throw new CloudValidationError(check.errors);
  }
  return {
    ownerId,
    name: String(profile.name ?? '').trim(),
    track: profile.track,
    specialty: String(profile.specialty ?? '').trim(),
    institution: String(profile.institution ?? '').trim(),
    cohort: String(profile.cohort ?? '').trim(),
    onboarded: Boolean(profile.onboarded),
    checklistDone: checklistMapToDoneArray(checklist),
  };
}

/**
 * Validates and builds Firestore evidence payload WITHOUT silent truncation or date substitution.
 * Throws CloudValidationError if any field violates CLOUD_LIMITS or calendar date rules.
 */
export function sanitizeEvidencePayload(ownerId: string, item: EvidenceItem) {
  const check = validateEvidenceStrict(item);
  if (!check.ok) {
    throw new CloudValidationError(check.errors);
  }
  return {
    ownerId,
    indicatorCode: item.indicatorCode,
    title: item.title.trim(),
    type: item.type,
    experience: item.experience as ExperienceNumber,
    date: item.date.trim(),
    link: String(item.link ?? '').trim(),
    artifactCode: item.artifactCode.trim(),
    reflection: item.reflection.trim(),
    mentorFeedback: String(item.mentorFeedback ?? '').trim(),
  };
}

export function sanitizeMastery(raw: string | undefined): MasteryLevel {
  if (
    raw === MasteryLevel.WORKING_TOWARDS ||
    raw === MasteryLevel.WORKING_AT ||
    raw === MasteryLevel.EXCEEDING
  ) {
    return raw;
  }
  return MasteryLevel.NONE;
}

export interface CloudProfileData {
  ownerId?: string;
  name?: string;
  track?: string;
  specialty?: string;
  institution?: string;
  cohort?: string;
  onboarded?: boolean;
  checklistDone?: string[];
}

export interface CloudIndicatorData {
  indicatorCode: string;
  mastery: string;
  updatedAtMs?: number;
}

export interface CloudEvidenceData {
  id: string;
  indicatorCode: string;
  title: string;
  type: string;
  experience: number;
  date: string;
  link: string;
  artifactCode: string;
  reflection: string;
  mentorFeedback?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export function buildPortfolioStateFromCloud(
  profileDoc: CloudProfileData | null,
  indicators: CloudIndicatorData[],
  evidences: CloudEvidenceData[],
  tombstones: EvidenceTombstone[] = []
): PortfolioState {
  const records: Record<string, IndicatorRecord> = {};
  const deletedEvidences: Record<string, EvidenceTombstone> = {};

  for (const tomb of tombstones) {
    if (!tomb || !tomb.id) continue;
    const prev = deletedEvidences[tomb.id];
    if (!prev || tomb.deletedAt > prev.deletedAt) {
      deletedEvidences[tomb.id] = {
        id: tomb.id,
        indicatorCode: tomb.indicatorCode,
        deletedAt: tomb.deletedAt,
      };
    }
  }

  for (const ind of indicators) {
    if (!isValidIndicatorCode(ind.indicatorCode)) continue;
    records[ind.indicatorCode] = {
      mastery: sanitizeMastery(ind.mastery),
      evidences: [],
      ...(typeof ind.updatedAtMs === 'number' && ind.updatedAtMs > 0
        ? { updatedAt: ind.updatedAtMs }
        : {}),
    };
  }

  for (const ev of evidences) {
    if (!isValidIndicatorCode(ev.indicatorCode)) continue;
    const evTime =
      typeof ev.updatedAtMs === 'number' && ev.updatedAtMs > 0
        ? ev.updatedAtMs
        : typeof ev.createdAtMs === 'number' && ev.createdAtMs > 0
          ? ev.createdAtMs
          : 0;

    // Respect tombstones so deleted evidences do not resurrect on load
    const tomb = deletedEvidences[ev.id];
    if (tomb && evTime <= tomb.deletedAt) continue;

    if (!records[ev.indicatorCode]) {
      records[ev.indicatorCode] = {
        mastery: MasteryLevel.NONE,
        evidences: [],
      };
    }
    const expNum = Number(ev.experience);
    const experience: ExperienceNumber =
      expNum === 1 || expNum === 2 || expNum === 3 ? expNum : 1;

    records[ev.indicatorCode].evidences.push({
      id: ev.id,
      indicatorCode: ev.indicatorCode,
      title: ev.title,
      type: ev.type as EvidenceType,
      experience,
      date: ev.date,
      link: ev.link || '',
      artifactCode: ev.artifactCode,
      reflection: ev.reflection,
      mentorFeedback: ev.mentorFeedback || undefined,
      ...(typeof ev.createdAtMs === 'number' && ev.createdAtMs > 0
        ? { createdAtMs: ev.createdAtMs }
        : {}),
      ...(typeof ev.updatedAtMs === 'number' && ev.updatedAtMs > 0
        ? { updatedAt: ev.updatedAtMs }
        : {}),
    });
  }

  // Sort evidences within each indicator stably by date then id
  for (const rec of Object.values(records)) {
    rec.evidences.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  return {
    schemaVersion: 2,
    profile: {
      name: profileDoc?.name ?? '',
      track: profileDoc?.track === Track.IN_SERVICE ? Track.IN_SERVICE : Track.PRE_SERVICE,
      specialty: profileDoc?.specialty || 'الرياضيات',
      institution: profileDoc?.institution || 'الجامعة الأردنية',
      cohort: profileDoc?.cohort || '2026/2027',
      onboarded: Boolean(profileDoc?.onboarded),
    },
    records,
    checklist: doneArrayToChecklistMap(profileDoc?.checklistDone),
    deletedEvidences,
  };
}

export function countLocalEvidences(state: PortfolioState): number {
  return Object.values(state.records).reduce((sum, rec) => sum + rec.evidences.length, 0);
}

export function isLocalPortfolioNonEmpty(state: PortfolioState): boolean {
  if (countLocalEvidences(state) > 0) return true;
  if (Object.values(state.records).some((r) => r.mastery !== MasteryLevel.NONE)) return true;
  if (Object.values(state.checklist).some(Boolean)) return true;
  if (state.deletedEvidences && Object.keys(state.deletedEvidences).length > 0) return true;
  return state.profile.onboarded;
}
