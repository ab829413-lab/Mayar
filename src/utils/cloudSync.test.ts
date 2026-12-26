import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CLOUD_LIMITS,
  buildPortfolioStateFromCloud,
  checklistMapToDoneArray,
  doneArrayToChecklistMap,
  indicatorCodeToKey,
  isLocalPortfolioNonEmpty,
  isValidFirestoreId,
  sanitizeDateString,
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

  it('sanitizes profile payloads and enforces allowlisted checklist items without PII', () => {
    const payload = sanitizeProfilePayload(
      'uid-123',
      {
        name: 'أ'.repeat(200),
        track: Track.IN_SERVICE,
        specialty: '  الرياضيات  ',
        institution: '',
        cohort: '2026/2027-EXTRA'.repeat(5),
        onboarded: true,
      },
      {
        'od-1': true,
        'od-4': true,
        'od-999': true,
        'od-2': false,
      }
    );

    assert.equal(payload.ownerId, 'uid-123');
    assert.equal(payload.name.length, CLOUD_LIMITS.NAME_MAX);
    assert.equal(payload.track, Track.IN_SERVICE);
    assert.equal(payload.specialty, 'الرياضيات');
    assert.equal(payload.institution, 'الجامعة الأردنية');
    assert.equal(payload.cohort.length, CLOUD_LIMITS.COHORT_MAX);
    assert.deepEqual(payload.checklistDone, ['od-1', 'od-4']);
    assert.equal('email' in payload, false);
    assert.equal('phone' in payload, false);
  });

  it('round-trips checklist map <-> done array cleanly', () => {
    const map = doneArrayToChecklistMap(['od-2', 'od-6', 'invalid-item']);
    assert.deepEqual(map, { 'od-2': true, 'od-6': true });
    assert.deepEqual(checklistMapToDoneArray(map), ['od-2', 'od-6']);
  });

  it('sanitizes evidence payloads, dates, experiences, and field length bounds', () => {
    assert.equal(sanitizeDateString('2026-12-24'), '2026-12-24');
    assert.match(sanitizeDateString('not-a-date'), /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);

    const sanitized = sanitizeEvidencePayload('uid-1', {
      id: 'ev-1',
      indicatorCode: 'invalid',
      title: 'خ'.repeat(250),
      type: 'unknown' as EvidenceType,
      experience: 9 as unknown as 1,
      date: '2026/99/99',
      link: 'https://onedrive.live.com/test',
      artifactCode: '',
      reflection: '',
      mentorFeedback: 'ملاحظة'.repeat(250),
    });

    assert.equal(sanitized.indicatorCode, '2.4.2');
    assert.equal(sanitized.title.length, CLOUD_LIMITS.TITLE_MAX);
    assert.equal(sanitized.type, EvidenceType.DOCUMENT);
    assert.equal(sanitized.experience, 1);
    assert.match(sanitized.date, /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
    assert.equal(sanitized.artifactCode, '2.4.2_دليل_خ1');
    assert.equal(sanitized.reflection, '—');
    assert.equal(sanitized.mentorFeedback.length, CLOUD_LIMITS.MENTOR_FEEDBACK_MAX);
  });

  it('builds sorted PortfolioState from cloud snapshots cleanly', () => {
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
        { indicatorCode: '2.4.2', mastery: MasteryLevel.EXCEEDING },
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
        },
      ]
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
