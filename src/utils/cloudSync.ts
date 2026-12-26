import {
  EvidenceItem,
  EvidenceType,
  ExperienceNumber,
  IndicatorRecord,
  MasteryLevel,
  PortfolioState,
  Track,
  UserProfile,
} from '../types';

// Validation constraints synchronized with firebase-blueprint.json & firestore.rules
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

export function indicatorCodeToKey(code: string): string {
  return code.replace(/\./g, '_');
}

export function isValidFirestoreId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && VALID_ID_PATTERN.test(id);
}

function clampString(val: string, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function sanitizeDateString(rawDate: string): string {
  const s = String(rawDate ?? '').trim();
  if (DATE_PATTERN.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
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

export function sanitizeProfilePayload(ownerId: string, profile: UserProfile, checklist: Record<string, boolean>) {
  return {
    ownerId,
    name: clampString(profile.name, CLOUD_LIMITS.NAME_MAX),
    track: profile.track === Track.IN_SERVICE ? Track.IN_SERVICE : Track.PRE_SERVICE,
    specialty: clampString(profile.specialty, CLOUD_LIMITS.SPECIALTY_MAX) || 'الرياضيات',
    institution: clampString(profile.institution, CLOUD_LIMITS.INSTITUTION_MAX) || 'الجامعة الأردنية',
    cohort: clampString(profile.cohort, CLOUD_LIMITS.COHORT_MAX),
    onboarded: Boolean(profile.onboarded),
    checklistDone: checklistMapToDoneArray(checklist),
  };
}

export function sanitizeEvidencePayload(ownerId: string, item: EvidenceItem) {
  const indicatorCode = INDICATOR_CODE_PATTERN.test(item.indicatorCode) ? item.indicatorCode : '2.4.2';
  const expNum = Number(item.experience);
  const experience: ExperienceNumber =
    expNum === 1 || expNum === 2 || expNum === 3 ? expNum : 1;

  const validTypes = Object.values(EvidenceType) as string[];
  const type = validTypes.includes(item.type) ? item.type : EvidenceType.DOCUMENT;

  const title = clampString(item.title, CLOUD_LIMITS.TITLE_MAX) || 'دليل صفي';
  const artifactCode = clampString(item.artifactCode, CLOUD_LIMITS.ARTIFACT_CODE_MAX) || `${indicatorCode}_دليل_خ${experience}`;
  const reflection = clampString(item.reflection, CLOUD_LIMITS.REFLECTION_MAX) || '—';

  return {
    ownerId,
    indicatorCode,
    title,
    type,
    experience,
    date: sanitizeDateString(item.date),
    link: clampString(item.link, CLOUD_LIMITS.LINK_MAX),
    artifactCode,
    reflection,
    mentorFeedback: clampString(item.mentorFeedback ?? '', CLOUD_LIMITS.MENTOR_FEEDBACK_MAX),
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
}

export function buildPortfolioStateFromCloud(
  profileDoc: CloudProfileData,
  indicators: CloudIndicatorData[],
  evidences: CloudEvidenceData[]
): PortfolioState {
  const records: Record<string, IndicatorRecord> = {};

  for (const ind of indicators) {
    if (!INDICATOR_CODE_PATTERN.test(ind.indicatorCode)) continue;
    records[ind.indicatorCode] = {
      mastery: sanitizeMastery(ind.mastery),
      evidences: [],
    };
  }

  for (const ev of evidences) {
    if (!INDICATOR_CODE_PATTERN.test(ev.indicatorCode)) continue;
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
    });
  }

  // Sort evidences within each indicator stably by date then id
  for (const rec of Object.values(records)) {
    rec.evidences.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  return {
    profile: {
      name: profileDoc.name ?? '',
      track: profileDoc.track === Track.IN_SERVICE ? Track.IN_SERVICE : Track.PRE_SERVICE,
      specialty: profileDoc.specialty || 'الرياضيات',
      institution: profileDoc.institution || 'الجامعة الأردنية',
      cohort: profileDoc.cohort || '2026/2027',
      onboarded: Boolean(profileDoc.onboarded),
    },
    records,
    checklist: doneArrayToChecklistMap(profileDoc.checklistDone),
  };
}

export function countLocalEvidences(state: PortfolioState): number {
  return Object.values(state.records).reduce((sum, rec) => sum + rec.evidences.length, 0);
}

export function isLocalPortfolioNonEmpty(state: PortfolioState): boolean {
  if (countLocalEvidences(state) > 0) return true;
  if (Object.values(state.records).some((r) => r.mastery !== MasteryLevel.NONE)) return true;
  return state.profile.onboarded;
}
