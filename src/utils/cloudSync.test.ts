import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CLOUD_LIMITS,
  CloudValidationError,
  buildPortfolioStateFromCloud,
  checklistMapToDoneArray,
  doneArrayToChecklistMap,
  getLocalDateString,
  indicatorCodeToKey,
  isLocalPortfolioNonEmpty,
  isValidCalendarDate,
  isValidFirestoreId,
  parseValidDateOrNull,
  sanitizeEvidencePayload,
  sanitizeMastery,
  sanitizeProfilePayload,
} from './cloudSync';
import {
  EvidenceType,
  MasteryLevel,
  PortfolioState,
  Track,
} from '../types';

describe('cloudSync utilities', () => {
  it('converts indicator codes to valid Firestore document IDs', () => {
    assert.equal(indicatorCodeToKey('2.4.2'), '2_4_2');
    assert.equal(indicatorCodeToKey('1.1.1'), '1_1_1');
    assert.equal(isValidFirestoreId(indicatorCodeToKey('2.4.2')), true);
    assert.equal(isValidFirestoreId('ev-1735000000000'), true);
    assert.equal(isValidFirestoreId('bad/path'), false);
    assert.equal(isValidFirestoreId(''), false);
    assert.equal(isValidFirestoreId('a'.repeat(129)), false);
  });

  it('validates real Gregorian calendar dates and formats local dates', () => {
    assert.equal(isValidCalendarDate('2026-12-24'), true);
    assert.equal(isValidCalendarDate('2024-02-29'), true); // leap year
    assert.equal(isValidCalendarDate('2025-02-29'), false); // non-leap year
    assert.equal(isValidCalendarDate('2026-02-31'), false);
    assert.equal(isValidCalendarDate('2026-99-99'), false);
    assert.equal(isValidCalendarDate('2026/12/24'), false);
    assert.equal(parseValidDateOrNull('2026-02-31'), null);
    assert.equal(parseValidDateOrNull('2026-10-15'), '2026-10-15');

    const localStr = getLocalDateString(new Date(2026, 0, 5)); // Jan 5, 2026 local
    assert.equal(localStr, '2026-01-05');
  });

  it('rejects over-limit profile payloads instead of silently truncating', () => {
    assert.throws(
      () =>
        sanitizeProfilePayload(
          'uid-123',
          {
            name: 'أ'.repeat(CLOUD_LIMITS.NAME_MAX + 1),
            track: Track.IN_SERVICE,
            specialty: 'الرياضيات',
            institution: 'أكاديمية الملكة رانيا لتدريب المعلمين',
            cohort: '2026/2027',
            onboarded: true,
          },
          {}
        ),
      CloudValidationError
    );

    const payload = sanitizeProfilePayload(
      'uid-123',
      {
        name: '  سارة  ',
        track: Track.IN_SERVICE,
        specialty: '  الرياضيات  ',
        institution: 'أكاديمية الملكة رانيا لتدريب المعلمين',
        cohort: '2026/2027',
        onboarded: true,
      },
      { 'od-1': true, 'od-4': true, 'od-999': true, 'od-2': false }
    );
    assert.equal(payload.name, 'سارة');
    assert.equal(payload.specialty, 'الرياضيات');
    assert.deepEqual(payload.checklistDone, ['od-1', 'od-4']);
    assert.equal('email' in payload, false);
    assert.equal('phone' in payload, false);
  });

  it('round-trips checklist map <-> done array cleanly', () => {
    const map = doneArrayToChecklistMap(['od-2', 'od-6', 'invalid-item']);
    assert.deepEqual(map, { 'od-2': true, 'od-6': true });
    assert.deepEqual(checklistMapToDoneArray(map), ['od-2', 'od-6']);
  });

  it('rejects over-limit evidence text and impossible calendar dates strictly', () => {
    assert.throws(
      () =>
        sanitizeEvidencePayload('uid-1', {
          id: 'ev-1',
          indicatorCode: '2.4.2',
          title: 'خ'.repeat(CLOUD_LIMITS.TITLE_MAX + 1),
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-10-10',
          link: '',
          artifactCode: '2.4.2_دليل_خ1',
          reflection: 'تأمل',
        }),
      CloudValidationError
    );

    assert.throws(
      () =>
        sanitizeEvidencePayload('uid-1', {
          id: 'ev-1',
          indicatorCode: '2.4.2',
          title: 'عنوان صحيح',
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-02-31',
          link: '',
          artifactCode: '2.4.2_دليل_خ1',
          reflection: 'تأمل',
        }),
      CloudValidationError
    );

    const valid = sanitizeEvidencePayload('uid-1', {
      id: 'ev-1',
      indicatorCode: '2.4.2',
      title: 'خطة درس',
      type: EvidenceType.LESSON_PLAN,
      experience: 2,
      date: '2026-11-05',
      link: 'https://onedrive.live.com/test',
      artifactCode: '2.4.2_خطة-درس_خ2',
      reflection: 'شرح واضح ومختصر',
      mentorFeedback: 'ملاحظة الموجه',
    });
    assert.equal(valid.date, '2026-11-05');
    assert.equal(valid.experience, 2);
  });

  it('builds sorted PortfolioState from cloud snapshots and respects tombstones', () => {
    const rebuilt = buildPortfolioStateFromCloud(
      {
        name: 'سلمى',
        track: Track.PRE_SERVICE,
        specialty: 'العلوم',
        institution: 'الجامعة الهاشمية',
        cohort: '2026/2027',
        onboarded: true,
        checklistDone: ['od-1', 'od-3'],
      },
      [
        { indicatorCode: '2.4.2', mastery: MasteryLevel.EXCEEDING, updatedAtMs: 5000 },
        { indicatorCode: 'bad', mastery: MasteryLevel.EXCEEDING },
      ],
      [
        {
          id: 'ev-b',
          indicatorCode: '2.4.2',
          title: 'دليل 2',
          type: EvidenceType.ASSESSMENT_TOOL,
          experience: 2,
          date: '2026-12-10',
          link: '',
          artifactCode: '2.4.2_تقييم_خ2',
          reflection: 'تأمل 2',
          updatedAtMs: 2000,
        },
        {
          id: 'ev-a',
          indicatorCode: '2.4.2',
          title: 'دليل 1',
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-11-05',
          link: 'https://onedrive.live.com/a',
          artifactCode: '2.4.2_تخطيط_خ1',
          reflection: 'تأمل 1',
          mentorFeedback: 'ممتاز',
          updatedAtMs: 3000,
        },
        {
          id: 'ev-deleted',
          indicatorCode: '2.4.2',
          title: 'محذوف',
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-10-01',
          link: '',
          artifactCode: '2.4.2_محذوف_خ1',
          reflection: '—',
          updatedAtMs: 1000,
        },
      ],
      [{ id: 'ev-deleted', indicatorCode: '2.4.2', deletedAt: 4000 }]
    );

    assert.equal(rebuilt.profile.specialty, 'العلوم');
    assert.equal(rebuilt.profile.onboarded, true);
    assert.deepEqual(rebuilt.checklist, { 'od-1': true, 'od-3': true });
    assert.equal(rebuilt.records['2.4.2'].mastery, MasteryLevel.EXCEEDING);
    assert.deepEqual(
      rebuilt.records['2.4.2'].evidences.map((e) => e.id),
      ['ev-a', 'ev-b']
    );
    assert.equal(rebuilt.records['bad'], undefined);
  });

  it('sanitizes unknown mastery levels to NONE and detects non-empty local state', () => {
    assert.equal(sanitizeMastery('exceeding'), MasteryLevel.EXCEEDING);
    assert.equal(sanitizeMastery('bogus'), MasteryLevel.NONE);

    const empty: PortfolioState = {
      profile: {
        name: '',
        track: Track.PRE_SERVICE,
        specialty: 'الرياضيات',
        institution: 'الجامعة الأردنية',
        cohort: '2026/2027',
        onboarded: false,
      },
      records: {},
      checklist: {},
    };
    assert.equal(isLocalPortfolioNonEmpty(empty), false);
    assert.equal(
      isLocalPortfolioNonEmpty({
        ...empty,
        profile: { ...empty.profile, onboarded: true },
      }),
      true
    );
  });
});
