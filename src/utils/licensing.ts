import { IndicatorRecord } from '../types';

export const FREE_EVIDENCE_LIMIT = 3;
export const LICENSE_PLAN_LIFETIME = 'lifetime_v1' as const;
export const ADMIN_EMAIL = 'bilalahmadedeh85@gmail.com';
export const ACTIVATION_CODE_REGEX = /^MYR-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

// Ambiguity-free alphabet (excludes 0, O, 1, I, L) for effortless typing
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface PaymentConfig {
  priceText: string;
  cliqAlias: string;
  whatsappNumber: string;
  note: string;
}

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  priceText: 'دفعة واحدة (بدون اشتراك شهري)',
  cliqAlias: '',
  whatsappNumber: '962780821419',
  note: 'بعد التحويل عبر CliQ أو زين كاش، يصلك كود تفعيل خاص بحسابك يُستخدم مرة واحدة ويفتح النسخة الكاملة للأبد.',
};

export interface LicenseStatus {
  active: boolean;
  activationCode?: string;
  activatedAtMs?: number;
}

const LICENSE_CACHE_KEY = 'miyar_license_cache_v1';

interface CachedLicenseRecord {
  uid: string;
  active: boolean;
  codeSuffix: string;
  updatedAt: number;
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function normalizeActivationCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[\s_–—]+/g, '')
    .replace(/-/g, '');

  if (cleaned.length === 11 && cleaned.startsWith('MYR')) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 7)}-${cleaned.slice(7, 11)}`;
  }

  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[–—_]/g, '-');
}

export function isValidActivationCodeFormat(code: string): boolean {
  return ACTIVATION_CODE_REGEX.test(normalizeActivationCode(code));
}

function getCryptoRandomIndex(max: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

export function generateActivationCode(
  randomIndexFn: (max: number) => number = getCryptoRandomIndex
): string {
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += CODE_ALPHABET[randomIndexFn(CODE_ALPHABET.length)];
    part2 += CODE_ALPHABET[randomIndexFn(CODE_ALPHABET.length)];
  }
  return `MYR-${part1}-${part2}`;
}

export function generateActivationCodeBatch(
  count: number,
  randomIndexFn: (max: number) => number = getCryptoRandomIndex
): string[] {
  const safeCount = Math.max(1, Math.min(50, Math.floor(count)));
  const unique = new Set<string>();
  let guard = 0;
  while (unique.size < safeCount && guard < safeCount * 10) {
    unique.add(generateActivationCode(randomIndexFn));
    guard++;
  }
  return Array.from(unique);
}

export function countTotalEvidences(records: Record<string, IndicatorRecord>): number {
  let total = 0;
  for (const rec of Object.values(records)) {
    total += rec.evidences.length;
  }
  return total;
}

export const FREE_SLOT_IDS = ['slot_1', 'slot_2', 'slot_3'] as const;
export type FreeSlotId = (typeof FREE_SLOT_IDS)[number];

export function canAddMoreEvidences(totalEvidences: number, isActivated: boolean): boolean {
  if (isActivated) return true;
  return totalEvidences < FREE_EVIDENCE_LIMIT;
}

export function assertCanAddEvidence(
  totalEvidences: number,
  isActivated: boolean
): { ok: true } | { ok: false; reason: 'free_limit_reached'; message: string } {
  if (isActivated || totalEvidences < FREE_EVIDENCE_LIMIT) {
    return { ok: true };
  }
  return {
    ok: false,
    reason: 'free_limit_reached',
    message: `وصلتَ للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة بكود التفعيل لإضافة المزيد.`,
  };
}

export function validatePortfolioLicenseCount(
  totalEvidences: number,
  isActivated: boolean
): { ok: true } | { ok: false; reason: 'free_limit_exceeded'; message: string } {
  if (isActivated || totalEvidences <= FREE_EVIDENCE_LIMIT) {
    return { ok: true };
  }
  return {
    ok: false,
    reason: 'free_limit_exceeded',
    message: `يحتوي الملف على ${totalEvidences} أدلة، بينما التجربة المجانية تسمح بحد أقصى ${FREE_EVIDENCE_LIMIT} أدلة. فعّل النسخة الكاملة لاستيراد كامل الملف أو رفعه للسحابة.`,
  };
}

export function sanitizePaymentConfig(raw?: Partial<PaymentConfig> | null): PaymentConfig {
  const priceText = String(raw?.priceText ?? DEFAULT_PAYMENT_CONFIG.priceText)
    .trim()
    .slice(0, 60);
  const cliqAlias = String(raw?.cliqAlias ?? '').trim().slice(0, 80);
  const whatsappNumber = String(raw?.whatsappNumber ?? '')
    .replace(/[^\d]/g, '')
    .replace(/^00+/, '')
    .slice(0, 20);
  const note = String(raw?.note ?? DEFAULT_PAYMENT_CONFIG.note)
    .trim()
    .slice(0, 240);

  return {
    priceText: priceText || DEFAULT_PAYMENT_CONFIG.priceText,
    cliqAlias,
    whatsappNumber,
    note,
  };
}

export function buildWhatsAppPaymentUrl(
  whatsappNumber: string,
  message: string
): string | null {
  const digits = whatsappNumber.replace(/[^\d]/g, '').replace(/^00+/, '');
  if (digits.length < 8 || digits.length > 20) return null;
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function saveOfflineLicenseCache(
  uid: string,
  active: boolean,
  activationCode?: string
): void {
  try {
    if (!active) {
      localStorage.removeItem(LICENSE_CACHE_KEY);
      return;
    }
    const payload: CachedLicenseRecord = {
      uid,
      active: true,
      codeSuffix: activationCode ? activationCode.slice(-4) : '',
      updatedAt: Date.now(),
    };
    localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineLicenseCache(uid: string | null): boolean {
  if (!uid) return false;
  try {
    const raw = localStorage.getItem(LICENSE_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<CachedLicenseRecord>;
    return parsed.uid === uid && parsed.active === true;
  } catch {
    return false;
  }
}
