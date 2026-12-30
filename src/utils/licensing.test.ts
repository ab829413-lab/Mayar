import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FREE_EVIDENCE_LIMIT,
  FREE_SLOT_IDS,
  assertCanAddEvidence,
  buildWhatsAppPaymentUrl,
  canAddMoreEvidences,
  countTotalEvidences,
  generateActivationCode,
  generateActivationCodeBatch,
  isAdminEmail,
  isValidActivationCodeFormat,
  normalizeActivationCode,
  sanitizePaymentConfig,
  validatePortfolioLicenseCount,
} from './licensing';
import { EvidenceType, MasteryLevel } from '../types';

test('FREE_EVIDENCE_LIMIT is set to 3', () => {
  assert.equal(FREE_EVIDENCE_LIMIT, 3);
});

test('normalizeActivationCode formats compact and spaced codes cleanly', () => {
  assert.equal(normalizeActivationCode('  myr7k4p9qx2 '), 'MYR-7K4P-9QX2');
  assert.equal(normalizeActivationCode('myr-7k4p-9qx2'), 'MYR-7K4P-9QX2');
  assert.equal(normalizeActivationCode('MYR_7K4P_9QX2'), 'MYR-7K4P-9QX2');
  assert.equal(isValidActivationCodeFormat('myr7k4p9qx2'), true);
  assert.equal(isValidActivationCodeFormat('MYR-0O1I-AAAA'), false); // ambiguous chars excluded
  assert.equal(isValidActivationCodeFormat('BAD-1234-5678'), false);
});

test('generateActivationCode and batch produce valid unique codes', () => {
  const single = generateActivationCode();
  assert.equal(isValidActivationCodeFormat(single), true);
  const batch = generateActivationCodeBatch(10);
  assert.equal(batch.length, 10);
  assert.equal(new Set(batch).size, 10);
  batch.forEach((c) => assert.equal(isValidActivationCodeFormat(c), true));
});

test('canAddMoreEvidences enforces 3-evidence trial for unactivated users', () => {
  assert.equal(canAddMoreEvidences(0, false), true);
  assert.equal(canAddMoreEvidences(2, false), true);
  assert.equal(canAddMoreEvidences(3, false), false);
  assert.equal(canAddMoreEvidences(6, false), false);
  assert.equal(canAddMoreEvidences(3, true), true);
  assert.equal(canAddMoreEvidences(50, true), true);
});

test('countTotalEvidences counts all logged artifacts across indicators', () => {
  const total = countTotalEvidences({
    '1.1.1': {
      mastery: MasteryLevel.WORKING_AT,
      evidences: [
        {
          id: 'e1',
          indicatorCode: '1.1.1',
          title: 't1',
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-10-01',
          link: '',
          artifactCode: '1.1.1_t1_x1',
          reflection: 'r1',
        },
        {
          id: 'e2',
          indicatorCode: '1.1.1',
          title: 't2',
          type: EvidenceType.DOCUMENT,
          experience: 1,
          date: '2026-10-02',
          link: '',
          artifactCode: '1.1.1_t2_x1',
          reflection: 'r2',
        },
      ],
    },
    '2.4.2': {
      mastery: MasteryLevel.WORKING_TOWARDS,
      evidences: [
        {
          id: 'e3',
          indicatorCode: '2.4.2',
          title: 't3',
          type: EvidenceType.LESSON_PLAN,
          experience: 1,
          date: '2026-10-03',
          link: '',
          artifactCode: '2.4.2_t3_x1',
          reflection: 'r3',
        },
      ],
    },
  });
  assert.equal(total, 3);
});

test('sanitizePaymentConfig and buildWhatsAppPaymentUrl enforce safe formats', () => {
  const cfg = sanitizePaymentConfig({
    priceText: '  10 دنانير — دفعة واحدة  ',
    cliqAlias: ' MIYARJO ',
    whatsappNumber: '+962 79-123-4567',
    note: 'أرسل صورة التحويل',
  });
  assert.equal(cfg.priceText, '10 دنانير — دفعة واحدة');
  assert.equal(cfg.cliqAlias, 'MIYARJO');
  assert.equal(cfg.whatsappNumber, '962791234567');

  const url = buildWhatsAppPaymentUrl('00962780821419', 'أريد كود تفعيل');
  assert.ok(url?.startsWith('https://wa.me/962780821419?text='));
  assert.equal(sanitizePaymentConfig({ whatsappNumber: '00962780821419' }).whatsappNumber, '962780821419');
  assert.equal(buildWhatsAppPaymentUrl('123', 'hi'), null);
});

test('isAdminEmail matches configured owner case-insensitively', () => {
  assert.equal(isAdminEmail('BilalAhmadEdeh85@gmail.com'), true);
  assert.equal(isAdminEmail('someone@example.com'), false);
  assert.equal(isAdminEmail(null), false);
});

test('assertCanAddEvidence and validatePortfolioLicenseCount enforce non-UI free quota', () => {
  assert.deepEqual(FREE_SLOT_IDS, ['slot_1', 'slot_2', 'slot_3']);
  assert.equal(assertCanAddEvidence(0, false).ok, true);
  assert.equal(assertCanAddEvidence(2, false).ok, true);
  const blocked3 = assertCanAddEvidence(3, false);
  assert.equal(blocked3.ok, false);
  if (!blocked3.ok) {
    assert.equal(blocked3.reason, 'free_limit_reached');
  }
  assert.equal(assertCanAddEvidence(4, false).ok, false);
  assert.equal(assertCanAddEvidence(3, true).ok, true);
  assert.equal(assertCanAddEvidence(50, true).ok, true);

  assert.equal(validatePortfolioLicenseCount(3, false).ok, true);
  const importBlocked = validatePortfolioLicenseCount(4, false);
  assert.equal(importBlocked.ok, false);
  if (!importBlocked.ok) {
    assert.equal(importBlocked.reason, 'free_limit_exceeded');
  }
  assert.equal(validatePortfolioLicenseCount(25, true).ok, true);
});

