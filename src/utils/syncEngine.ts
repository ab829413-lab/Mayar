import {
  EvidenceItem,
  EvidenceTombstone,
  IndicatorRecord,
  MasteryLevel,
  PortfolioState,
  UserProfile,
} from '../types';

export const SAFE_BATCH_SIZE = 400; // Safely under Firestore's 500-op batch limit
export const DEFAULT_PAGE_SIZE = 150;

export interface EvidenceConflict {
  id: string;
  indicatorCode: string;
  local: EvidenceItem;
  cloud: EvidenceItem;
}

export type SyncCompareStatus =
  | 'empty'
  | 'identical'
  | 'local_only'
  | 'cloud_only'
  | 'conflict';

export interface SyncComparisonResult {
  status: SyncCompareStatus;
  localEvidenceCount: number;
  cloudEvidenceCount: number;
  localCoveredIndicators: number;
  cloudCoveredIndicators: number;
  evidenceConflicts: EvidenceConflict[];
  profileDiffers: boolean;
  checklistDiffers: boolean;
  masteryDiffers: boolean;
}

export type ConflictResolutionChoice = 'local' | 'cloud' | 'keep_both';

export interface MergeResult {
  state: PortfolioState;
  conflicts: EvidenceConflict[];
  addedFromCloud: number;
  addedFromLocal: number;
  removedByTombstone: number;
}

export interface PaginatedFetchResult<T> {
  items: T[];
  pagesFetched: number;
  complete: boolean;
}

export interface CloudSyncDiff {
  indicatorsToCreate: Array<{ code: string; mastery: MasteryLevel; updatedAt?: number }>;
  indicatorsToUpdate: Array<{ code: string; mastery: MasteryLevel; updatedAt?: number }>;
  evidencesToCreate: EvidenceItem[];
  evidencesToUpdate: EvidenceItem[];
  evidencesToDelete: string[];
  tombstonesToCreate: EvidenceTombstone[];
}

export function chunkOperations<T>(
  items: readonly T[],
  maxSize: number = SAFE_BATCH_SIZE
): T[][] {
  if (!Number.isFinite(maxSize) || maxSize <= 0) {
    throw new Error('maxSize must be a positive number');
  }
  const safeMax = Math.min(Math.floor(maxSize), 499);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeMax) {
    chunks.push(items.slice(i, i + safeMax));
  }
  return chunks;
}

export async function paginateFetch<T, C>(
  fetchPage: (cursor: C | null, pageSize: number) => Promise<{
    items: T[];
    nextCursor: C | null;
    hasMore: boolean;
  }>,
  pageSize: number = DEFAULT_PAGE_SIZE,
  maxPages: number = 100
): Promise<PaginatedFetchResult<T>> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const items: T[] = [];
  let cursor: C | null = null;
  let pagesFetched = 0;
  let seenLastCursor: C | null = null;

  while (pagesFetched < maxPages) {
    const page = await fetchPage(cursor, safePageSize);
    pagesFetched += 1;
    items.push(...page.items);

    if (!page.hasMore || page.nextCursor === null || page.items.length === 0) {
      return { items, pagesFetched, complete: true };
    }

    if (seenLastCursor !== null && page.nextCursor === seenLastCursor) {
      throw new Error('Pagination cursor stalled without advancing');
    }
    seenLastCursor = page.nextCursor;
    cursor = page.nextCursor;
  }

  // Hit safety cap — explicitly report incomplete!
  return { items, pagesFetched, complete: false };
}

export function getEvidenceTimestamp(ev: EvidenceItem): number {
  const updated = typeof ev.updatedAt === 'number' && Number.isFinite(ev.updatedAt) ? ev.updatedAt : 0;
  if (updated > 0) return updated;
  const created = typeof ev.createdAtMs === 'number' && Number.isFinite(ev.createdAtMs) ? ev.createdAtMs : 0;
  return created;
}

export function flattenEvidencesMap(state: PortfolioState): Map<string, EvidenceItem> {
  const map = new Map<string, EvidenceItem>();
  for (const [indCode, rec] of Object.entries(state.records)) {
    for (const ev of rec.evidences) {
      const normalized = ev.indicatorCode ? ev : { ...ev, indicatorCode: indCode };
      map.set(normalized.id, normalized);
    }
  }
  return map;
}

export function isSameEvidenceContent(a: EvidenceItem, b: EvidenceItem): boolean {
  return (
    a.indicatorCode === b.indicatorCode &&
    a.title.trim() === b.title.trim() &&
    a.type === b.type &&
    a.experience === b.experience &&
    a.date.trim() === b.date.trim() &&
    (a.link ?? '').trim() === (b.link ?? '').trim() &&
    a.artifactCode.trim() === b.artifactCode.trim() &&
    a.reflection.trim() === b.reflection.trim() &&
    (a.mentorFeedback ?? '').trim() === (b.mentorFeedback ?? '').trim()
  );
}

function isSameProfile(a: UserProfile, b: UserProfile): boolean {
  return (
    a.name.trim() === b.name.trim() &&
    a.track === b.track &&
    a.specialty.trim() === b.specialty.trim() &&
    a.institution.trim() === b.institution.trim() &&
    a.cohort.trim() === b.cohort.trim() &&
    Boolean(a.onboarded) === Boolean(b.onboarded)
  );
}

function isSameChecklist(
  a: Record<string, boolean>,
  b: Record<string, boolean>
): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (Boolean(a[k]) !== Boolean(b[k])) return false;
  }
  return true;
}

function hasMeaningfulData(state: PortfolioState): boolean {
  const evCount = flattenEvidencesMap(state).size;
  if (evCount > 0) return true;
  if (Object.values(state.records).some((r) => r.mastery !== MasteryLevel.NONE)) return true;
  if (Object.values(state.checklist).some(Boolean)) return true;
  if (state.deletedEvidences && Object.keys(state.deletedEvidences).length > 0) return true;
  return Boolean(state.profile.onboarded);
}

function countCoveredIndicators(state: PortfolioState): number {
  let count = 0;
  for (const rec of Object.values(state.records)) {
    if (rec.evidences.length > 0 || rec.mastery !== MasteryLevel.NONE) {
      count += 1;
    }
  }
  return count;
}

function masteryRank(level: MasteryLevel): number {
  switch (level) {
    case MasteryLevel.EXCEEDING:
      return 3;
    case MasteryLevel.WORKING_AT:
      return 2;
    case MasteryLevel.WORKING_TOWARDS:
      return 1;
    default:
      return 0;
  }
}

export function mergeTombstones(
  a?: Record<string, EvidenceTombstone>,
  b?: Record<string, EvidenceTombstone>
): Record<string, EvidenceTombstone> {
  const merged: Record<string, EvidenceTombstone> = {};
  for (const source of [a, b]) {
    if (!source) continue;
    for (const [id, tomb] of Object.entries(source)) {
      if (!tomb || !tomb.id) continue;
      const existing = merged[id];
      if (!existing || tomb.deletedAt > existing.deletedAt) {
        merged[id] = {
          id: tomb.id,
          indicatorCode: tomb.indicatorCode,
          deletedAt: tomb.deletedAt,
        };
      }
    }
  }
  return merged;
}

export function comparePortfolios(
  local: PortfolioState,
  cloud: PortfolioState
): SyncComparisonResult {
  const localEvMap = flattenEvidencesMap(local);
  const cloudEvMap = flattenEvidencesMap(cloud);
  const localHasData = hasMeaningfulData(local);
  const cloudHasData = hasMeaningfulData(cloud);

  const localEvidenceCount = localEvMap.size;
  const cloudEvidenceCount = cloudEvMap.size;
  const localCoveredIndicators = countCoveredIndicators(local);
  const cloudCoveredIndicators = countCoveredIndicators(cloud);

  if (!localHasData && !cloudHasData) {
    return {
      status: 'empty',
      localEvidenceCount,
      cloudEvidenceCount,
      localCoveredIndicators,
      cloudCoveredIndicators,
      evidenceConflicts: [],
      profileDiffers: false,
      checklistDiffers: false,
      masteryDiffers: false,
    };
  }
  if (localHasData && !cloudHasData) {
    return {
      status: 'local_only',
      localEvidenceCount,
      cloudEvidenceCount,
      localCoveredIndicators,
      cloudCoveredIndicators,
      evidenceConflicts: [],
      profileDiffers: true,
      checklistDiffers: true,
      masteryDiffers: true,
    };
  }
  if (!localHasData && cloudHasData) {
    return {
      status: 'cloud_only',
      localEvidenceCount,
      cloudEvidenceCount,
      localCoveredIndicators,
      cloudCoveredIndicators,
      evidenceConflicts: [],
      profileDiffers: true,
      checklistDiffers: true,
      masteryDiffers: true,
    };
  }

  const evidenceConflicts: EvidenceConflict[] = [];
  const allEvIds = new Set([...localEvMap.keys(), ...cloudEvMap.keys()]);
  let evidencesDiffer = false;

  for (const id of allEvIds) {
    const l = localEvMap.get(id);
    const c = cloudEvMap.get(id);
    if (!l || !c) {
      evidencesDiffer = true;
      continue;
    }
    if (!isSameEvidenceContent(l, c)) {
      evidencesDiffer = true;
      evidenceConflicts.push({
        id,
        indicatorCode: l.indicatorCode,
        local: l,
        cloud: c,
      });
    }
  }

  const allIndCodes = new Set([...Object.keys(local.records), ...Object.keys(cloud.records)]);
  let masteryDiffers = false;
  for (const code of allIndCodes) {
    const lm = local.records[code]?.mastery ?? MasteryLevel.NONE;
    const cm = cloud.records[code]?.mastery ?? MasteryLevel.NONE;
    if (lm !== cm) {
      masteryDiffers = true;
      break;
    }
  }

  const profileDiffers = !isSameProfile(local.profile, cloud.profile);
  const checklistDiffers = !isSameChecklist(local.checklist, cloud.checklist);

  // Also check if tombstones differ (e.g., deletion happened on one device)
  const localTombs = local.deletedEvidences ?? {};
  const cloudTombs = cloud.deletedEvidences ?? {};
  const tombIds = new Set([...Object.keys(localTombs), ...Object.keys(cloudTombs)]);
  let tombstonesDiffer = false;
  for (const id of tombIds) {
    if (!localTombs[id] || !cloudTombs[id]) {
      tombstonesDiffer = true;
      break;
    }
  }

  const anyDiff =
    evidencesDiffer || masteryDiffers || profileDiffers || checklistDiffers || tombstonesDiffer;

  return {
    status: anyDiff ? 'conflict' : 'identical',
    localEvidenceCount,
    cloudEvidenceCount,
    localCoveredIndicators,
    cloudCoveredIndicators,
    evidenceConflicts,
    profileDiffers,
    checklistDiffers,
    masteryDiffers,
  };
}

export function mergePortfolios(
  local: PortfolioState,
  cloud: PortfolioState,
  preferProfile: 'local' | 'cloud' = 'local'
): MergeResult {
  const deletedEvidences = mergeTombstones(local.deletedEvidences, cloud.deletedEvidences);
  const localEvMap = flattenEvidencesMap(local);
  const cloudEvMap = flattenEvidencesMap(cloud);

  const records: Record<string, IndicatorRecord> = {};
  const conflicts: EvidenceConflict[] = [];
  let addedFromCloud = 0;
  let addedFromLocal = 0;
  let removedByTombstone = 0;

  const ensureRecord = (code: string): IndicatorRecord => {
    if (!records[code]) {
      records[code] = { mastery: MasteryLevel.NONE, evidences: [] };
    }
    return records[code];
  };

  // Merge indicator mastery levels safely (never downgrade silently)
  const allIndCodes = new Set([...Object.keys(local.records), ...Object.keys(cloud.records)]);
  for (const code of allIndCodes) {
    const lr = local.records[code];
    const cr = cloud.records[code];
    const lTime = lr?.updatedAt ?? 0;
    const cTime = cr?.updatedAt ?? 0;
    const lMastery = lr?.mastery ?? MasteryLevel.NONE;
    const cMastery = cr?.mastery ?? MasteryLevel.NONE;

    let chosenMastery = lMastery;
    let chosenTime = lTime;

    if (lMastery !== cMastery) {
      if (lTime > 0 && cTime > 0 && lTime !== cTime) {
        chosenMastery = cTime > lTime ? cMastery : lMastery;
        chosenTime = Math.max(lTime, cTime);
      } else {
        chosenMastery = masteryRank(cMastery) > masteryRank(lMastery) ? cMastery : lMastery;
        chosenTime = Math.max(lTime, cTime);
      }
    }

    if (chosenMastery !== MasteryLevel.NONE) {
      const rec = ensureRecord(code);
      rec.mastery = chosenMastery;
      if (chosenTime > 0) rec.updatedAt = chosenTime;
    }
  }

  // Merge evidences with anti-resurrection tombstone check and conflict preservation
  const allEvIds = new Set([...localEvMap.keys(), ...cloudEvMap.keys()]);
  for (const id of allEvIds) {
    const l = localEvMap.get(id);
    const c = cloudEvMap.get(id);
    const tomb = deletedEvidences[id];

    const lTime = l ? getEvidenceTimestamp(l) : 0;
    const cTime = c ? getEvidenceTimestamp(c) : 0;

    if (tomb) {
      // Deletion wins unless an edit occurred strictly AFTER the tombstone timestamp
      const maxEditTime = Math.max(lTime, cTime);
      if (maxEditTime <= tomb.deletedAt) {
        removedByTombstone += 1;
        continue;
      }
    }

    if (l && !c) {
      ensureRecord(l.indicatorCode).evidences.push(l);
      addedFromLocal += 1;
      continue;
    }
    if (!l && c) {
      ensureRecord(c.indicatorCode).evidences.push(c);
      addedFromCloud += 1;
      continue;
    }
    if (l && c) {
      if (isSameEvidenceContent(l, c)) {
        const winner = cTime > lTime ? c : l;
        ensureRecord(winner.indicatorCode).evidences.push(winner);
      } else {
        // Content diverged on both devices! Do NOT silently overwrite either:
        // record the conflict so the user can choose local / cloud / keep_both.
        conflicts.push({
          id,
          indicatorCode: l.indicatorCode,
          local: l,
          cloud: c,
        });
        // Hold newer version temporarily until user resolves
        const provisional = cTime > lTime ? c : l;
        ensureRecord(provisional.indicatorCode).evidences.push(provisional);
      }
    }
  }

  // Stable sort inside every indicator
  for (const rec of Object.values(records)) {
    rec.evidences.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  // Union checklist items
  const checklist: Record<string, boolean> = {};
  const checkKeys = new Set([...Object.keys(local.checklist), ...Object.keys(cloud.checklist)]);
  for (const key of checkKeys) {
    if (local.checklist[key] || cloud.checklist[key]) {
      checklist[key] = true;
    }
  }

  const baseProfile = preferProfile === 'cloud' ? cloud.profile : local.profile;
  const fallbackProfile = preferProfile === 'cloud' ? local.profile : cloud.profile;

  const profile: UserProfile = {
    name: baseProfile.name || fallbackProfile.name,
    track: baseProfile.onboarded ? baseProfile.track : fallbackProfile.track,
    specialty: baseProfile.specialty || fallbackProfile.specialty,
    institution: baseProfile.institution || fallbackProfile.institution,
    cohort: baseProfile.cohort || fallbackProfile.cohort,
    onboarded: Boolean(local.profile.onboarded || cloud.profile.onboarded),
  };

  return {
    state: {
      schemaVersion: Math.max(local.schemaVersion ?? 1, cloud.schemaVersion ?? 1, 2),
      lastSyncedAt: Math.max(local.lastSyncedAt ?? 0, cloud.lastSyncedAt ?? 0) || undefined,
      profile,
      records,
      checklist,
      deletedEvidences,
    },
    conflicts,
    addedFromCloud,
    addedFromLocal,
    removedByTombstone,
  };
}

export function applyConflictResolutions(
  mergedState: PortfolioState,
  conflicts: EvidenceConflict[],
  choices: Record<string, ConflictResolutionChoice>,
  nowMs: number = Date.now()
): PortfolioState {
  const nextRecords: Record<string, IndicatorRecord> = {};
  for (const [code, rec] of Object.entries(mergedState.records)) {
    nextRecords[code] = {
      ...rec,
      evidences: [...rec.evidences],
    };
  }

  const ensureRec = (code: string): IndicatorRecord => {
    if (!nextRecords[code]) {
      nextRecords[code] = { mastery: MasteryLevel.NONE, evidences: [] };
    }
    return nextRecords[code];
  };

  for (const conflict of conflicts) {
    const choice = choices[conflict.id] ?? 'local';

    // Remove provisional entry matching conflict.id from all indicators
    for (const rec of Object.values(nextRecords)) {
      rec.evidences = rec.evidences.filter((e) => e.id !== conflict.id);
    }

    if (choice === 'local') {
      ensureRec(conflict.local.indicatorCode).evidences.push({
        ...conflict.local,
        updatedAt: nowMs,
      });
    } else if (choice === 'cloud') {
      ensureRec(conflict.cloud.indicatorCode).evidences.push({
        ...conflict.cloud,
        updatedAt: Math.max(getEvidenceTimestamp(conflict.cloud), nowMs),
      });
    } else {
      // keep_both: preserve local with original ID and save cloud copy with a unique copy ID
      ensureRec(conflict.local.indicatorCode).evidences.push({
        ...conflict.local,
        updatedAt: nowMs,
      });
      const copyId = `${conflict.cloud.id}-copy-${nowMs.toString(36).slice(-4)}`;
      ensureRec(conflict.cloud.indicatorCode).evidences.push({
        ...conflict.cloud,
        id: copyId,
        title: `${conflict.cloud.title} (نسخة سحابية)`,
        updatedAt: nowMs,
      });
    }
  }

  for (const rec of Object.values(nextRecords)) {
    rec.evidences.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  return {
    ...mergedState,
    records: nextRecords,
  };
}

export function computeCloudSyncDiff(
  target: PortfolioState,
  existingIndIds: ReadonlySet<string>,
  existingEvIds: ReadonlySet<string>,
  existingTombstoneIds: ReadonlySet<string>,
  cloudReadComplete: boolean,
  indicatorCodeToKeyFn: (code: string) => string
): CloudSyncDiff {
  const indicatorsToCreate: CloudSyncDiff['indicatorsToCreate'] = [];
  const indicatorsToUpdate: CloudSyncDiff['indicatorsToUpdate'] = [];
  const evidencesToCreate: EvidenceItem[] = [];
  const evidencesToUpdate: EvidenceItem[] = [];
  const evidencesToDelete: string[] = [];
  const tombstonesToCreate: EvidenceTombstone[] = [];

  const targetEvIds = new Set<string>();
  const tombstones = target.deletedEvidences ?? {};

  for (const [code, rec] of Object.entries(target.records)) {
    const hasData = rec.evidences.length > 0 || rec.mastery !== MasteryLevel.NONE;
    if (!hasData) continue;

    const indKey = indicatorCodeToKeyFn(code);
    if (existingIndIds.has(indKey)) {
      indicatorsToUpdate.push({ code, mastery: rec.mastery, updatedAt: rec.updatedAt });
    } else if (cloudReadComplete) {
      // Only mark as create when we actually read ALL cloud indicator pages
      indicatorsToCreate.push({ code, mastery: rec.mastery, updatedAt: rec.updatedAt });
    } else {
      indicatorsToUpdate.push({ code, mastery: rec.mastery, updatedAt: rec.updatedAt });
    }

    for (const ev of rec.evidences) {
      targetEvIds.add(ev.id);
      if (existingEvIds.has(ev.id)) {
        evidencesToUpdate.push(ev);
      } else {
        evidencesToCreate.push(ev);
      }
    }
  }

  for (const tomb of Object.values(tombstones)) {
    if (!existingTombstoneIds.has(tomb.id)) {
      tombstonesToCreate.push(tomb);
    }
  }

  // CRITICAL: Never delete cloud evidences unless ALL pages were fetched and verified!
  if (cloudReadComplete) {
    for (const existingId of existingEvIds) {
      if (!targetEvIds.has(existingId) && tombstones[existingId]) {
        evidencesToDelete.push(existingId);
      }
    }
  }

  return {
    indicatorsToCreate,
    indicatorsToUpdate,
    evidencesToCreate,
    evidencesToUpdate,
    evidencesToDelete,
    tombstonesToCreate,
  };
}
