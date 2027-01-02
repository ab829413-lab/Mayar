// أكواد التفعيل. لم تتغير صيغة الأكواد ولا مكان حفظها عن النسخة السابقة.

/** عدد الأوراق المجانية قبل التفعيل. */
export const FREE_PAPERS = 3;
export const LICENSE_PLAN_LIFETIME = 'lifetime_v1' as const;
export const ADMIN_EMAIL = 'bilalahmadedeh85@gmail.com';
export const ACTIVATION_CODE_REGEX = /^MYR-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

// Ambiguity-free alphabet (excludes 0, O, 1, I, L) for effortless typing
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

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
