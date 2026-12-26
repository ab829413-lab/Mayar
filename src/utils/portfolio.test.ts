import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_INDICATORS, INDICATOR_MAP, STANDARDS, TOTAL_INDICATORS_COUNT } from '../data/standards';
import { EVIDENCE_BANK } from '../data/evidenceBank';
import { JU_EVIDENCE_SELECTION_RULES, JU_PHOTO_EXAMPLES } from '../data/juPhotoExamples';
import {
  ASSESSMENT_RUBRIC,
  GENERAL_RUBRIC_LEVELS,
  NO_STANDALONE_ROW_CODES,
  OFFICIAL_UNIQUE_RUBRIC_ROWS_COUNT,
  RUBRIC_REFLECTION_QUESTIONS,
} from '../data/assessmentRubric';
import { EvidenceType, MasteryLevel, SPECIALTIES, Track } from '../types';
import {
  buildArtifactCode,
  buildFinalStatementRows,
  calculateProgressStats,
  checkPrivacyWarning,
  filterIndicators,
  generateCsvReport,
  generateOneDriveTreeText,
  generateWordHtmlReport,
  getAllowedExperiences,
  getExperienceOptionLabel,
  getMasteryDisplay,
  validateEvidenceLink,
} from './portfolio';

test('standards count matches exact official indicator breakdown (14 + 14 + 10 = 38)', () => {
  assert.equal(STANDARDS.length, 3);
  assert.equal(TOTAL_INDICATORS_COUNT, 38);
});

test('getAllowedExperiences returns 3 for pre-service and 2 for in-service', () => {
  assert.deepEqual(getAllowedExperiences(Track.PRE_SERVICE), [1, 2, 3]);
  assert.deepEqual(getAllowedExperiences(Track.IN_SERVICE), [1, 2]);
});

test('getExperienceOptionLabel shows official yellow/blue shading for both tracks', () => {
  assert.equal(getExperienceOptionLabel(1, Track.PRE_SERVICE), 'الخبرة ١ (الأصفر)');
  assert.equal(getExperienceOptionLabel(2, Track.PRE_SERVICE), 'الخبرة ٢ (الأزرق)');
  assert.equal(getExperienceOptionLabel(1, Track.IN_SERVICE), 'الخبرة الأولى (الأصفر)');
  assert.equal(getExperienceOptionLabel(2, Track.IN_SERVICE), 'الخبرة الثانية (الأزرق)');
});

test('official QRTA rubric accounts for all 38 indicators (26 rows + 2 merged + 10 without row)', () => {
  const rubricKeys = Object.keys(ASSESSMENT_RUBRIC);
  assert.equal(rubricKeys.length, OFFICIAL_UNIQUE_RUBRIC_ROWS_COUNT + 2);
  assert.equal(NO_STANDALONE_ROW_CODES.length, 10);
  assert.equal(GENERAL_RUBRIC_LEVELS.length, 3);
  assert.equal(RUBRIC_REFLECTION_QUESTIONS.length, 2);

  for (const ind of ALL_INDICATORS) {
    const inRubric = Boolean(ASSESSMENT_RUBRIC[ind.code]);
    const inMissing = NO_STANDALONE_ROW_CODES.includes(ind.code);
    assert.ok(inRubric !== inMissing, `Indicator ${ind.code} must be in exactly one of rubric or missing list`);
    if (inRubric) {
      const r = ASSESSMENT_RUBRIC[ind.code];
      assert.ok(r.beginner.length > 5 && r.proficient.length > 5 && r.expert.length > 5);
    }
  }
});

test('getMasteryDisplay returns QRTA labels for in-service and pre-service labels otherwise', () => {
  assert.equal(getMasteryDisplay(MasteryLevel.NONE, Track.IN_SERVICE).label, 'لم يتحقق بعد');
  assert.equal(getMasteryDisplay(MasteryLevel.WORKING_TOWARDS, Track.IN_SERVICE).shortLabel, 'مبتدئ');
  assert.equal(getMasteryDisplay(MasteryLevel.WORKING_AT, Track.IN_SERVICE).shortLabel, 'متمكن');
  assert.equal(getMasteryDisplay(MasteryLevel.EXCEEDING, Track.IN_SERVICE).shortLabel, 'خبير');
  assert.equal(getMasteryDisplay(MasteryLevel.WORKING_AT, Track.PRE_SERVICE).shortLabel, 'العمل على');

  const rows = buildFinalStatementRows(ALL_INDICATORS, {
    '1.1.1': { mastery: MasteryLevel.EXCEEDING, evidences: [] },
  }, Track.IN_SERVICE);
  const row = rows.find((r) => r.indicatorCode === '1.1.1');
  assert.equal(row?.masteryLabel, 'خبير');
});

test('evidence bank covers all 38 indicators for both tracks and has 5 specialized ideas per specialty', () => {
  for (const item of EVIDENCE_BANK) {
    assert.ok(INDICATOR_MAP[item.indicatorCode], `Unknown indicator code: ${item.indicatorCode}`);
  }
  for (const ind of ALL_INDICATORS) {
    for (const track of [Track.PRE_SERVICE, Track.IN_SERVICE]) {
      const hasGeneral = EVIDENCE_BANK.some(
        (e) => e.indicatorCode === ind.code && e.specialties.includes('all') && e.tracks.includes(track)
      );
      assert.ok(hasGeneral, `Missing general evidence for ${ind.code} (${track})`);
    }
  }
  for (const sp of SPECIALTIES) {
    const specificCount = EVIDENCE_BANK.filter(
      (e) => !e.specialties.includes('all') && e.specialties.includes(sp)
    ).length;
    assert.ok(specificCount >= 5, `Expected >= 5 specialized items for ${sp}, got ${specificCount}`);
  }
});

test('JU photo examples cover all 38 official indicators with selection rules', () => {
  assert.equal(Object.keys(JU_PHOTO_EXAMPLES).length, 38);
  for (const ind of ALL_INDICATORS) {
    const list = JU_PHOTO_EXAMPLES[ind.code];
    assert.ok(Array.isArray(list) && list.length >= 5, `Expected >= 5 photo examples for ${ind.code}`);
  }
  assert.equal(JU_EVIDENCE_SELECTION_RULES.length, 6);
});

test('buildArtifactCode generates standardized safe OneDrive filename code', () => {
  const code = buildArtifactCode('2.4.2', 2, 'أوراق عمل: التمايز!');
  assert.equal(code, '2.4.2_أوراق-عمل-التمايز_خ2');
});

test('validateEvidenceLink detects local paths, OneDrive, SharePoint, Google Drive, and YouTube', () => {
  assert.equal(validateEvidenceLink('').status, 'empty');
  assert.equal(validateEvidenceLink('C:\\Users\\salma\\lesson.docx').status, 'invalid');
  assert.equal(validateEvidenceLink('not-a-url').status, 'invalid');
  assert.equal(validateEvidenceLink('https://1drv.ms/b/s!abc123').status, 'ok');
  assert.equal(validateEvidenceLink('https://ju.sharepoint.com/:f:/s/folder').status, 'warning');
  assert.equal(validateEvidenceLink('https://drive.google.com/file/d/xyz/view?usp=sharing').status, 'ok');
  assert.equal(validateEvidenceLink('https://sway.cloud.microsoft/abc123').provider, 'sway');
  assert.equal(validateEvidenceLink('https://sway.office.com/abc123').status, 'warning');
  assert.equal(validateEvidenceLink('https://youtu.be/dQw4w9WgXcQ').provider, 'youtube');
});

test('checkPrivacyWarning flags Jordanian phone numbers, national IDs, and student names', () => {
  assert.equal(checkPrivacyWarning('خطة درس متمايزة لصف السادس دون أسماء').length, 0);
  assert.equal(checkPrivacyWarning('رقم ولي الأمر 0791234567 للتواصل').length, 1);
  assert.equal(checkPrivacyWarning('الرقم الوطني 9951234567').length, 1);
  assert.equal(checkPrivacyWarning('الطالب أحمد خالد تحسنت درجاته').length, 1);
  assert.equal(checkPrivacyWarning('الطالب في الصف تفاعل مع النشاط').length, 0);
});

test('calculateProgressStats computes coverage, mastery, and link issues accurately', () => {
  const stats = calculateProgressStats(STANDARDS, {
    '2.4.2': {
      mastery: MasteryLevel.EXCEEDING,
      evidences: [
        {
          id: 'e1',
          indicatorCode: '2.4.2',
          title: 'اوراق تمايز',
          type: EvidenceType.STUDENT_WORK,
          experience: 2,
          date: '2026-11-01',
          link: 'C:\\local\\bad.pdf',
          artifactCode: '2.4.2_اوراق-تمايز_خ2',
          reflection: 'تحسن التفاعل',
        },
      ],
    },
  });

  assert.equal(stats.totalIndicators, 38);
  assert.equal(stats.coveredIndicators, 1);
  assert.equal(stats.missingIndicators, 37);
  assert.equal(stats.totalEvidences, 1);
  assert.equal(stats.linkIssuesCount, 1);
  assert.equal(stats.masteryCounts[MasteryLevel.EXCEEDING], 1);
  assert.equal(stats.experienceCounts[2], 1);
});

test('filterIndicators supports search, standard filter, and coverage status', () => {
  const records = {
    '2.3.1': {
      mastery: MasteryLevel.WORKING_AT,
      evidences: [
        {
          id: 'e2',
          indicatorCode: '2.3.1',
          title: 'ميثاق الصف الآمن',
          type: EvidenceType.DOCUMENT,
          experience: 1 as const,
          date: '2026-10-12',
          link: '',
          artifactCode: '2.3.1_ميثاق_خ1',
          reflection: 'قواعد احترام متبادل',
        },
      ],
    },
  };

  assert.equal(filterIndicators(ALL_INDICATORS, records, '', 'all', 'covered').length, 1);
  assert.equal(filterIndicators(ALL_INDICATORS, records, '', 'all', 'missing').length, 37);
  assert.equal(filterIndicators(ALL_INDICATORS, records, 'ميثاق', 2, 'all').length, 1);
  assert.equal(filterIndicators(ALL_INDICATORS, records, 'كلمة غير موجودة إطلاقا', 'all', 'all').length, 0);
});

test('exports generate valid OneDrive tree, Word HTML, and BOM CSV', () => {
  const profile = {
    name: 'سلمى',
    track: Track.PRE_SERVICE,
    specialty: 'الرياضيات',
    institution: 'الجامعة الأردنية',
    cohort: '2026/2027',
    onboarded: true,
  };
  const records = {
    '1.1.1': {
      mastery: MasteryLevel.WORKING_AT,
      evidences: [
        {
          id: 'e3',
          indicatorCode: '1.1.1',
          title: 'مراجعة الكسور',
          type: EvidenceType.DOCUMENT,
          experience: 1 as const,
          date: '2026-10-14',
          link: 'https://1drv.ms/b/s!ok',
          artifactCode: '1.1.1_مراجعة-الكسور_خ1',
          reflection: 'مراجعة دقيقة للمحتوى',
        },
      ],
    },
  };
  const stats = calculateProgressStats(STANDARDS, records);
  const rows = buildFinalStatementRows(ALL_INDICATORS, records);

  const tree = generateOneDriveTreeText(STANDARDS, records, profile);
  assert.match(tree, /1\.1\.1_مراجعة-الكسور_خ1\.pdf/);

  const html = generateWordHtmlReport(profile, rows, stats);
  assert.match(html, /dir="rtl"/);
  assert.match(html, /1\.1\.1_مراجعة-الكسور_خ1/);
  assert.match(html, /<a href="https:\/\/1drv\.ms\/b\/s!ok"/);
  assert.match(html, /فتح الدليل/);
  assert.match(html, /#FEF3C7/);
  assert.match(html, /#DBEAFE/);
  assert.match(html, /دليل تلوين الخبرات المدرسية/);

  const unsafeRows = buildFinalStatementRows(ALL_INDICATORS, {
    '1.1.1': {
      mastery: MasteryLevel.WORKING_AT,
      evidences: [
        {
          id: 'e-unsafe',
          indicatorCode: '1.1.1',
          title: 'اختبار رابط',
          type: EvidenceType.DOCUMENT,
          experience: 1 as const,
          date: '2026-10-14',
          link: 'javascript:alert(1)',
          artifactCode: '1.1.1_اختبار_خ1',
          reflection: '',
        },
      ],
    },
  });
  const unsafeHtml = generateWordHtmlReport(profile, unsafeRows, stats);
  assert.doesNotMatch(unsafeHtml, /<a href="javascript:/i);

  const csv = generateCsvReport(rows);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /"1\.1\.1"/);
});
