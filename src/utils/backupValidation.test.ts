import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupJson } from './backupValidation';
import { ALL_INDICATORS } from '../data/standards';
import { EvidenceType, MasteryLevel, Track } from '../types';
import { CLOUD_LIMITS } from './cloudSync';

const ALLOWED_CODES = new Set(ALL_INDICATORS.map((i) => i.code));

function makeValidBackup(evCount = 2) {
  const evidences = Array.from({ length: evCount }, (_, i) => ({
    id: `ev-${i + 1}`,
    indicatorCode: '2.4.2',
    title: `دليل رقم ${i + 1}`,
    type: EvidenceType.LESSON_PLAN,
    experience: 1,
    date: '2026-10-15',
    link: 'https://1drv.ms/b/s!ok',
    artifactCode: `2.4.2_دليل-${i + 1}_خ1`,
    reflection: 'تأمل واضح ومفيد.',
  }));
  return {
    schemaVersion: 2,
    profile: {
      name: 'نور',
      track: Track.PRE_SERVICE,
      specialty: 'الرياضيات',
      institution: 'الجامعة الأردنية',
      cohort: '2026/2027',
      onboarded: true,
    },
    records: {
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences,
      },
    },
    checklist: { 'od-1': true },
  };
}

test('rejects invalid JSON, null/array records, and null/array checklist', () => {
  assert.equal(
    validateBackupJson('{not json', { isActivated: true }).ok,
    false
  );
  assert.equal(
    validateBackupJson(JSON.stringify({ ...makeValidBackup(), records: null }), { isActivated: true }).ok,
    false
  );
  assert.equal(
    validateBackupJson(JSON.stringify({ ...makeValidBackup(), records: [] }), { isActivated: true }).ok,
    false
  );
  assert.equal(
    validateBackupJson(JSON.stringify({ ...makeValidBackup(), checklist: [] }), { isActivated: true }).ok,
    false
  );
  assert.equal(
    validateBackupJson(JSON.stringify({ ...makeValidBackup(), checklist: null }), { isActivated: true }).ok,
    false
  );
});

test('rejects impossible calendar dates and over-limit text fields', () => {
  const badDate = makeValidBackup(1);
  badDate.records['2.4.2'].evidences[0].date = '2026-02-31';
  const r1 = validateBackupJson(JSON.stringify(badDate), {
    isActivated: true,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(r1.ok, false);

  const tooLong = makeValidBackup(1);
  tooLong.records['2.4.2'].evidences[0].reflection = 'أ'.repeat(CLOUD_LIMITS.REFLECTION_MAX + 5);
  const r2 = validateBackupJson(JSON.stringify(tooLong), {
    isActivated: true,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(r2.ok, false);
});

test('enforces FREE_EVIDENCE_LIMIT on backup imports for unactivated accounts', () => {
  const fourEvs = JSON.stringify(makeValidBackup(4));
  const freeResult = validateBackupJson(fourEvs, {
    isActivated: false,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(freeResult.ok, false);
  assert.ok(freeResult.errors.some((e) => e.includes('3')));

  const paidResult = validateBackupJson(fourEvs, {
    isActivated: true,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(paidResult.ok, true);
  assert.equal(paidResult.stats.evidenceCount, 4);
  assert.equal(paidResult.stats.coveredIndicators, 1);
});

test('migrates legacy v1 backup JSON cleanly with warning', () => {
  const legacy = makeValidBackup(2);
  delete (legacy as { schemaVersion?: number }).schemaVersion;
  const res = validateBackupJson(JSON.stringify(legacy), {
    isActivated: false,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(res.ok, true);
  assert.equal(res.state?.schemaVersion, 2);
  assert.equal(res.warnings.length, 1);
});

test('rejects oversized backup files cleanly', () => {
  const huge = ' '.repeat(1000) + JSON.stringify(makeValidBackup(1));
  const res = validateBackupJson(huge, { isActivated: true, maxBytes: 500 });
  assert.equal(res.ok, false);
});

test('preserves valid institutionConfig and safely sanitizes invalid experienceCount on backup import', () => {
  const withConfig = makeValidBackup(1);
  (withConfig.profile as Record<string, unknown>).institutionConfig = {
    program: 'الدبلوم المهني',
    experienceCount: 2,
    experiences: [
      { number: 1, label: 'خبرة ميدانية 1', duration: '5 أسابيع' },
      { number: 2, label: 'خبرة ميدانية 2', duration: '7 أسابيع' },
    ],
    confirmed: true,
  };
  const okRes = validateBackupJson(JSON.stringify(withConfig), {
    isActivated: true,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.state?.profile.institutionConfig?.experienceCount, 2);
  assert.equal(okRes.state?.profile.institutionConfig?.experiences[0].label, 'خبرة ميدانية 1');
  assert.equal(okRes.state?.profile.institutionConfig?.confirmed, true);

  const badConfig = makeValidBackup(1);
  (badConfig.profile as Record<string, unknown>).institutionConfig = {
    experienceCount: 99,
    experiences: 'not-an-array',
    confirmed: 'yes',
  };
  const badRes = validateBackupJson(JSON.stringify(badConfig), {
    isActivated: true,
    allowedIndicatorCodes: ALLOWED_CODES,
  });
  assert.equal(badRes.ok, false);
  assert.ok(badRes.errors.some((e) => e.includes('1 أو 2 أو 3')));
});

