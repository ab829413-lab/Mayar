import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EvidenceItem,
  EvidenceType,
  MasteryLevel,
  PortfolioState,
  Track,
} from '../types';
import {
  applyConflictResolutions,
  chunkOperations,
  comparePortfolios,
  computeCloudSyncDiff,
  flattenEvidencesMap,
  mergePortfolios,
  paginateFetch,
} from './syncEngine';

function makeProfile(overrides: Partial<PortfolioState['profile']> = {}): PortfolioState['profile'] {
  return {
    name: 'سارة أحمد',
    track: Track.PRE_SERVICE,
    specialty: 'الرياضيات',
    institution: 'الجامعة الأردنية',
    cohort: '2026/2027',
    onboarded: true,
    ...overrides,
  };
}

function makeEvidence(id: string, indicatorCode = '2.4.2', overrides: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    id,
    indicatorCode,
    title: `دليل رقم ${id}`,
    type: EvidenceType.LESSON_PLAN,
    experience: 1,
    date: '2026-10-15',
    link: 'https://1drv.ms/b/s!example',
    artifactCode: `${indicatorCode}_${id}_خ1`,
    reflection: 'تأمل واضح يثبت تحقق المؤشر.',
    updatedAt: 1000,
    ...overrides,
  };
}

function makeStateWithCount(count: number, prefix = 'ev', updatedAt = 1000): PortfolioState {
  const records: PortfolioState['records'] = {};
  for (let i = 1; i <= count; i++) {
    const code = i % 2 === 0 ? '2.4.2' : '1.1.1';
    if (!records[code]) records[code] = { mastery: MasteryLevel.WORKING_AT, evidences: [] };
    records[code].evidences.push(makeEvidence(`${prefix}-${i}`, code, { updatedAt }));
  }
  return {
    schemaVersion: 2,
    profile: makeProfile(),
    records,
    checklist: {},
    deletedEvidences: {},
  };
}

test('chunkOperations splits 205, 500, and 600 items safely under Firestore 500-op limit', () => {
  for (const total of [205, 500, 600]) {
    const arr = Array.from({ length: total }, (_, i) => i);
    const chunks = chunkOperations(arr, 400);
    for (const chunk of chunks) {
      assert.ok(chunk.length > 0 && chunk.length < 500);
    }
    const flattened = chunks.flat();
    assert.equal(flattened.length, total);
    assert.equal(new Set(flattened).size, total);
  }
});

test('paginateFetch retrieves all 205, 500, and 600 evidences without losing any ID', async () => {
  for (const total of [205, 500, 600]) {
    const dataset = Array.from({ length: total }, (_, i) => `ev-${i + 1}`);
    const result = await paginateFetch<string, number>(
      async (cursor, pageSize) => {
        const start = cursor ?? 0;
        const slice = dataset.slice(start, start + pageSize);
        const next = start + slice.length;
        return {
          items: slice,
          nextCursor: next < dataset.length ? next : null,
          hasMore: next < dataset.length,
        };
      },
      150
    );

    assert.equal(result.complete, true);
    assert.equal(result.items.length, total);
    assert.equal(new Set(result.items).size, total);
    assert.ok(result.pagesFetched >= Math.ceil(total / 150));
  }
});

test('comparePortfolios detects conflict when both local and cloud have different evidences', () => {
  const local = makeStateWithCount(2, 'loc');
  const cloud = makeStateWithCount(3, 'cld');
  const result = comparePortfolios(local, cloud);
  assert.equal(result.status, 'conflict');
  assert.equal(result.localEvidenceCount, 2);
  assert.equal(result.cloudEvidenceCount, 3);
  assert.equal(result.evidenceConflicts.length, 0);
});

test('mergePortfolios combines distinct local and cloud portfolios with zero duplicates or lost IDs', () => {
  const local = makeStateWithCount(2, 'loc', 1000);
  const cloud = makeStateWithCount(3, 'cld', 1000);
  local.records['1.4.1'] = {
    mastery: MasteryLevel.WORKING_AT,
    evidences: [makeEvidence('shared-1', '1.4.1', { updatedAt: 2000 })],
  };
  cloud.records['1.4.1'] = {
    mastery: MasteryLevel.EXCEEDING,
    evidences: [makeEvidence('shared-1', '1.4.1', { updatedAt: 1500 })],
  };

  const merged = mergePortfolios(local, cloud);
  const map = flattenEvidencesMap(merged.state);
  assert.equal(map.size, 6); // 2 local + 3 cloud + 1 shared
  assert.equal(merged.conflicts.length, 0);
  assert.equal(merged.state.records['1.4.1'].mastery, MasteryLevel.EXCEEDING);
});

test('mergePortfolios preserves both versions on same-ID edit conflict until resolved', () => {
  const local: PortfolioState = {
    schemaVersion: 2,
    profile: makeProfile(),
    records: {
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [makeEvidence('ev-1', '2.4.2', { title: 'تعديل الهاتف', updatedAt: 5000 })],
      },
    },
    checklist: {},
  };
  const cloud: PortfolioState = {
    schemaVersion: 2,
    profile: makeProfile(),
    records: {
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [makeEvidence('ev-1', '2.4.2', { title: 'تعديل اللابتوب', updatedAt: 6000 })],
      },
    },
    checklist: {},
  };

  const merged = mergePortfolios(local, cloud);
  assert.equal(merged.conflicts.length, 1);
  assert.equal(merged.conflicts[0].local.title, 'تعديل الهاتف');
  assert.equal(merged.conflicts[0].cloud.title, 'تعديل اللابتوب');

  const keptBoth = applyConflictResolutions(merged.state, merged.conflicts, { 'ev-1': 'keep_both' }, 9000);
  assert.equal(flattenEvidencesMap(keptBoth).size, 2);

  const keptLocal = applyConflictResolutions(merged.state, merged.conflicts, { 'ev-1': 'local' }, 9000);
  assert.equal(flattenEvidencesMap(keptLocal).get('ev-1')?.title, 'تعديل الهاتف');
});

test('tombstones propagate deletion across devices and prevent resurrection on restore/merge', () => {
  const deviceA: PortfolioState = {
    schemaVersion: 2,
    profile: makeProfile(),
    records: {
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [makeEvidence('ev-keep', '2.4.2', { updatedAt: 1000 })],
      },
    },
    checklist: {},
    deletedEvidences: {
      'ev-del': { id: 'ev-del', indicatorCode: '2.4.2', deletedAt: 5000 },
    },
  };

  // Older backup / second device still contains ev-del (updatedAt: 2000 < deletedAt: 5000)
  const deviceBOldBackup: PortfolioState = {
    schemaVersion: 2,
    profile: makeProfile(),
    records: {
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          makeEvidence('ev-keep', '2.4.2', { updatedAt: 1000 }),
          makeEvidence('ev-del', '2.4.2', { updatedAt: 2000 }),
        ],
      },
    },
    checklist: {},
    deletedEvidences: {},
  };

  const merged = mergePortfolios(deviceA, deviceBOldBackup);
  const map = flattenEvidencesMap(merged.state);
  assert.equal(map.has('ev-keep'), true);
  assert.equal(map.has('ev-del'), false);
  assert.equal(merged.removedByTombstone, 1);
  assert.ok(merged.state.deletedEvidences?.['ev-del']);
});

test('computeCloudSyncDiff refuses to emit deletes when cloud read is incomplete', () => {
  const target: PortfolioState = {
    schemaVersion: 2,
    profile: makeProfile(),
    records: {},
    checklist: {},
    deletedEvidences: {
      'ev-1': { id: 'ev-1', indicatorCode: '2.4.2', deletedAt: 5000 },
    },
  };
  const existingIndIds = new Set(['2_4_2']);
  const existingEvIds = new Set(['ev-1', 'ev-2']);
  const existingTombstones = new Set<string>();

  const incomplete = computeCloudSyncDiff(
    target,
    existingIndIds,
    existingEvIds,
    existingTombstones,
    false,
    (c) => c.replace(/\./g, '_')
  );
  assert.deepEqual(incomplete.evidencesToDelete, []);

  const complete = computeCloudSyncDiff(
    target,
    existingIndIds,
    existingEvIds,
    existingTombstones,
    true,
    (c) => c.replace(/\./g, '_')
  );
  // Only ev-1 has an explicit tombstone; ev-2 is untouched!
  assert.deepEqual(complete.evidencesToDelete, ['ev-1']);
});

test('computeCloudSyncDiff handles 600 evidences accurately without treating existing docs as new', () => {
  const state = makeStateWithCount(600, 'ev', 3000);
  const existingEvIds = new Set(Array.from({ length: 550 }, (_, i) => `ev-${i + 1}`));
  const existingIndIds = new Set(['1_1_1', '2_4_2']);
  const diff = computeCloudSyncDiff(
    state,
    existingIndIds,
    existingEvIds,
    new Set(),
    true,
    (c) => c.replace(/\./g, '_')
  );

  assert.equal(diff.indicatorsToCreate.length, 0);
  assert.equal(diff.indicatorsToUpdate.length, 2);
  assert.equal(diff.evidencesToUpdate.length, 550);
  assert.equal(diff.evidencesToCreate.length, 50);
  assert.equal(diff.evidencesToDelete.length, 0);
});
