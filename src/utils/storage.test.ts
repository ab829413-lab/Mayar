import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRENT_SCHEMA_VERSION,
  LAST_GOOD_STORAGE_KEY,
  STORAGE_KEY,
  StorageLike,
  createInitialState,
  createRecoverySnapshot,
  loadPortfolioStateWithStatus,
  loadRecoverySnapshot,
  restoreLastGoodSnapshot,
  savePortfolioState,
} from './storage';
import { EvidenceType, MasteryLevel, Track } from '../types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

test('loadPortfolioStateWithStatus migrates legacy v1 backups without losing data', () => {
  const legacyV1 = {
    profile: {
      name: 'أمل',
      track: Track.PRE_SERVICE,
      specialty: 'العلوم',
      institution: 'الجامعة الأردنية',
      cohort: '2025/2026',
      onboarded: true,
    },
    records: {
      '1.1.1': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'old-1',
            indicatorCode: '1.1.1',
            title: 'خطة قديمة',
            type: EvidenceType.LESSON_PLAN,
            experience: 1,
            date: '2025-11-10',
            link: '',
            artifactCode: '1.1.1_خطة-قديمة_خ1',
            reflection: 'تأمل محفوظ من النسخة القديمة',
          },
        ],
      },
    },
    checklist: { 'od-1': true },
  };
  const mem = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(legacyV1) });
  const loaded = loadPortfolioStateWithStatus(mem);

  assert.equal(loaded.status, 'migrated');
  assert.equal(loaded.state.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(loaded.state.profile.name, 'أمل');
  assert.equal(loaded.state.records['1.1.1'].evidences.length, 1);
  assert.equal(loaded.state.records['1.1.1'].evidences[0].id, 'old-1');
  assert.deepEqual(loaded.state.deletedEvidences, {});
});

test('corrupted JSON is reported and NEVER silently overwritten with an empty state', () => {
  const goodState = createInitialState();
  goodState.profile.name = 'نسخة سليمة';
  goodState.profile.onboarded = true;
  const mem = createMemoryStorage({
    [STORAGE_KEY]: '{broken json!!!',
    [LAST_GOOD_STORAGE_KEY]: JSON.stringify(goodState),
  });

  const loaded = loadPortfolioStateWithStatus(mem);
  assert.equal(loaded.status, 'corrupted');
  assert.equal(loaded.rawCorrupted, '{broken json!!!');
  assert.equal(loaded.lastGoodAvailable, true);
  // Original corrupted string must stay untouched!
  assert.equal(mem.store.get(STORAGE_KEY), '{broken json!!!');

  const recovered = restoreLastGoodSnapshot(mem);
  assert.ok(recovered);
  assert.equal(recovered?.profile.name, 'نسخة سليمة');
});

test('savePortfolioState surfaces QuotaExceededError instead of swallowing it', () => {
  const quotaStorage: StorageLike = {
    getItem: () => null,
    setItem: () => {
      const err = new Error('QuotaExceededError: storage is full');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem: () => {},
  };

  const result = savePortfolioState(createInitialState(), quotaStorage);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error, 'quota_exceeded');
    assert.match(result.message, /امتلأت/);
  }
});

test('createRecoverySnapshot and loadRecoverySnapshot preserve full state before replacement', () => {
  const mem = createMemoryStorage();
  const state = createInitialState();
  state.profile.name = 'قبل الاستبدال';
  state.profile.onboarded = true;
  const saveRes = createRecoverySnapshot(state, 'قبل دمج السحابة', mem);
  assert.equal(saveRes.ok, true);

  const snap = loadRecoverySnapshot(mem);
  assert.ok(snap);
  assert.equal(snap?.reason, 'قبل دمج السحابة');
  assert.equal(snap?.state.profile.name, 'قبل الاستبدال');
});

test('loadPortfolioStateWithStatus preserves valid institutionConfig without breaking legacy profiles', () => {
  const stateWithInst = createInitialState();
  stateWithInst.profile.institution = 'جامعة اليرموك';
  stateWithInst.profile.institutionConfig = {
    program: 'برنامج مخصص',
    experienceCount: 2,
    experiences: [
      { number: 1, label: 'المرحلة الأولى', duration: '4 أسابيع' },
      { number: 2, label: 'المرحلة الثانية', duration: '6 أسابيع' },
    ],
    confirmed: false,
  };
  const mem = createMemoryStorage({ [STORAGE_KEY]: JSON.stringify(stateWithInst) });
  const loaded = loadPortfolioStateWithStatus(mem);
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.state.profile.institutionConfig?.experienceCount, 2);
  assert.equal(loaded.state.profile.institutionConfig?.experiences[1].duration, '6 أسابيع');
  assert.equal(loaded.state.profile.institutionConfig?.confirmed, false);
});

