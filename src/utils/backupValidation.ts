import {
  EvidenceItem,
  EvidenceTombstone,
  MasteryLevel,
  PortfolioState,
  Track,
} from '../types';
import {
  isValidIndicatorCode,
  validateEvidenceStrict,
  validateProfileStrict,
} from './cloudSync';
import { FREE_EVIDENCE_LIMIT, validatePortfolioLicenseCount } from './licensing';
import { CURRENT_SCHEMA_VERSION, DEFAULT_PROFILE } from './storage';

export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface BackupValidationStats {
  schemaVersion: number;
  indicatorCount: number;
  coveredIndicators: number;
  evidenceCount: number;
  tombstoneCount: number;
}

export interface BackupValidationResult {
  ok: boolean;
  state: PortfolioState | null;
  stats: BackupValidationStats;
  errors: string[];
  warnings: string[];
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const VALID_MASTERY_VALUES = new Set<string>(Object.values(MasteryLevel));

export function validateBackupJson(
  rawText: string,
  options: {
    isActivated: boolean;
    allowedIndicatorCodes?: ReadonlySet<string>;
    maxBytes?: number;
  }
): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const maxBytes = options.maxBytes ?? MAX_BACKUP_FILE_BYTES;
  const emptyStats: BackupValidationStats = {
    schemaVersion: 0,
    indicatorCount: 0,
    coveredIndicators: 0,
    evidenceCount: 0,
    tombstoneCount: 0,
  };

  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, state: null, stats: emptyStats, errors: ['الملف فارغ.'], warnings };
  }

  const byteSize = new TextEncoder().encode(rawText).byteLength;
  if (byteSize > maxBytes) {
    return {
      ok: false,
      state: null,
      stats: emptyStats,
      errors: [`حجم الملف (${(byteSize / (1024 * 1024)).toFixed(2)} ميجابايت) يتجاوز الحد المسموح (${Math.round(maxBytes / (1024 * 1024))} ميجابايت).`],
      warnings,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      state: null,
      stats: emptyStats,
      errors: ['الملف ليس بتنسيق JSON صالح. تأكد من اختيار ملف نسخة احتياطية صدّرته من «معيار».'],
      warnings,
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      state: null,
      stats: emptyStats,
      errors: ['بنية النسخة الاحتياطية غير صحيحة (يجب أن تكون كائن JSON رئيسياً).'],
      warnings,
    };
  }

  // Validate profile
  if (!isPlainObject(parsed.profile)) {
    return {
      ok: false,
      state: null,
      stats: emptyStats,
      errors: ['قسم بيانات الملف الشخصي (profile) مفقود أو غير صالح.'],
      warnings,
    };
  }

  const rawProfile = parsed.profile;
  let validatedInstConfig: PortfolioState['profile']['institutionConfig'] | undefined;
  if (rawProfile.institutionConfig !== undefined) {
    if (!isPlainObject(rawProfile.institutionConfig)) {
      errors.push('إعدادات المؤسسة والخبرات (profile.institutionConfig) غير صالحة.');
    } else {
      const ic = rawProfile.institutionConfig;
      const count = ic.experienceCount;
      if (count !== 1 && count !== 2 && count !== 3) {
        errors.push('عدد الخبرات في الإعداد المؤسسي يجب أن يكون 1 أو 2 أو 3.');
      } else {
        const rawExps = Array.isArray(ic.experiences) ? ic.experiences : [];
        const experiences = rawExps
          .filter((e): e is Record<string, unknown> => isPlainObject(e))
          .filter((e) => e.number === 1 || e.number === 2 || e.number === 3)
          .map((e) => ({
            number: e.number as 1 | 2 | 3,
            label: typeof e.label === 'string' ? e.label.trim().slice(0, 60) : '',
            duration: typeof e.duration === 'string' ? e.duration.trim().slice(0, 60) : '',
          }));
        validatedInstConfig = {
          program: typeof ic.program === 'string' ? ic.program.trim().slice(0, 120) : '',
          confirmed: Boolean(ic.confirmed),
          experienceCount: count,
          experiences,
        };
      }
    }
  }

  const profile: PortfolioState['profile'] = {
    name: typeof rawProfile.name === 'string' ? rawProfile.name : DEFAULT_PROFILE.name,
    track: rawProfile.track === Track.IN_SERVICE || rawProfile.track === Track.PRE_SERVICE
      ? rawProfile.track
      : (rawProfile.track as Track),
    specialty: typeof rawProfile.specialty === 'string' ? rawProfile.specialty : '',
    institution: typeof rawProfile.institution === 'string' ? rawProfile.institution : '',
    cohort: typeof rawProfile.cohort === 'string' ? rawProfile.cohort : DEFAULT_PROFILE.cohort,
    onboarded: Boolean(rawProfile.onboarded),
    ...(validatedInstConfig ? { institutionConfig: validatedInstConfig } : {}),
  };

  if (typeof rawProfile.track !== 'string') {
    errors.push('حقل المسار التدريبي (profile.track) مفقود أو غير صالح.');
  }
  const profileCheck = validateProfileStrict(profile);
  if (!profileCheck.ok) {
    errors.push(...profileCheck.errors);
  }

  // Validate records (must be plain object, NOT null or array)
  if (!isPlainObject(parsed.records)) {
    errors.push('قسم المؤشرات والأدلة (records) مفقود أو ليس كائناً صحيحاً.');
  }

  // Validate checklist (must be plain object if present, NOT null or array)
  if (parsed.checklist !== undefined && !isPlainObject(parsed.checklist)) {
    errors.push('قسم قائمة التحقق (checklist) ليس كائناً صحيحاً.');
  }

  const rawVersion = typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1;
  if (rawVersion < CURRENT_SCHEMA_VERSION) {
    warnings.push(`نسخة احتياطية قديمة (الإصدار ${rawVersion}) — ستُرقّى تلقائياً إلى الإصدار ${CURRENT_SCHEMA_VERSION} مع حفظ جميع البيانات.`);
  }

  const cleanRecords: PortfolioState['records'] = {};
  const seenIds = new Set<string>();
  let evidenceCount = 0;
  let coveredIndicators = 0;
  let indicatorCount = 0;

  if (isPlainObject(parsed.records)) {
    for (const [code, rec] of Object.entries(parsed.records)) {
      if (!isValidIndicatorCode(code)) {
        errors.push(`رمز مؤشر غير صالح داخل records: ${code}`);
        continue;
      }
      if (options.allowedIndicatorCodes && !options.allowedIndicatorCodes.has(code)) {
        errors.push(`المؤشر غير معروف في دليل المعايير المعتمد: ${code}`);
        continue;
      }
      if (!isPlainObject(rec)) {
        errors.push(`بيانات المؤشر ${code} غير صالحة.`);
        continue;
      }
      const masteryRaw = rec.mastery === undefined ? MasteryLevel.NONE : String(rec.mastery);
      if (!VALID_MASTERY_VALUES.has(masteryRaw)) {
        errors.push(`مستوى الإتقان للمؤشر ${code} غير صالح (${masteryRaw}).`);
        continue;
      }
      if (!Array.isArray(rec.evidences)) {
        errors.push(`قائمة الأدلة للمؤشر ${code} (evidences) يجب أن تكون مصفوفة سليمة.`);
        continue;
      }

      indicatorCount += 1;
      const cleanEvidences: EvidenceItem[] = [];
      for (let i = 0; i < rec.evidences.length; i++) {
        const rawEv = rec.evidences[i];
        if (!isPlainObject(rawEv)) {
          errors.push(`الدليل رقم ${i + 1} في المؤشر ${code} ليس كائناً صالحاً.`);
          continue;
        }
        const ev: EvidenceItem = {
          id: typeof rawEv.id === 'string' ? rawEv.id : '',
          indicatorCode:
            typeof rawEv.indicatorCode === 'string' && rawEv.indicatorCode.trim()
              ? rawEv.indicatorCode
              : code,
          title: typeof rawEv.title === 'string' ? rawEv.title : '',
          type: rawEv.type as EvidenceItem['type'],
          experience: rawEv.experience as EvidenceItem['experience'],
          date: typeof rawEv.date === 'string' ? rawEv.date : '',
          link: typeof rawEv.link === 'string' ? rawEv.link : '',
          artifactCode: typeof rawEv.artifactCode === 'string' ? rawEv.artifactCode : '',
          reflection: typeof rawEv.reflection === 'string' ? rawEv.reflection : '',
          mentorFeedback:
            typeof rawEv.mentorFeedback === 'string' && rawEv.mentorFeedback.trim()
              ? rawEv.mentorFeedback
              : undefined,
          ...(typeof rawEv.createdAtMs === 'number' && rawEv.createdAtMs > 0
            ? { createdAtMs: rawEv.createdAtMs }
            : {}),
          ...(typeof rawEv.updatedAt === 'number' && rawEv.updatedAt > 0
            ? { updatedAt: rawEv.updatedAt }
            : {}),
        };

        if (ev.indicatorCode !== code) {
          errors.push(`الدليل (${ev.id || i + 1}) يحمل رمز مؤشر ${ev.indicatorCode} لكنه محفوظ تحت ${code}.`);
          continue;
        }
        if (seenIds.has(ev.id)) {
          errors.push(`معرّف دليل مكرر في الملف: ${ev.id}`);
          continue;
        }
        const evCheck = validateEvidenceStrict(ev);
        if (!evCheck.ok) {
          errors.push(`المؤشر ${code} — دليل (${ev.title || ev.id || i + 1}): ${evCheck.errors.join(' ')}`);
          continue;
        }

        seenIds.add(ev.id);
        cleanEvidences.push(ev);
        evidenceCount += 1;
      }

      if (cleanEvidences.length > 0 || masteryRaw !== MasteryLevel.NONE) {
        coveredIndicators += 1;
      }

      cleanRecords[code] = {
        mastery: masteryRaw as MasteryLevel,
        evidences: cleanEvidences,
        ...(typeof rec.updatedAt === 'number' && rec.updatedAt > 0 ? { updatedAt: rec.updatedAt } : {}),
      };
    }
  }

  // Validate checklist
  const cleanChecklist: Record<string, boolean> = {};
  if (isPlainObject(parsed.checklist)) {
    for (const [k, v] of Object.entries(parsed.checklist)) {
      if (typeof v !== 'boolean') {
        warnings.push(`تجاهل قيمة غير منطقية في checklist للمفتاح ${k}.`);
        continue;
      }
      if (v) cleanChecklist[k] = true;
    }
  }

  // Validate optional tombstones
  const cleanDeleted: Record<string, EvidenceTombstone> = {};
  if (parsed.deletedEvidences !== undefined) {
    if (!isPlainObject(parsed.deletedEvidences)) {
      errors.push('سجل المحذوفات (deletedEvidences) غير صالح.');
    } else {
      for (const [id, tomb] of Object.entries(parsed.deletedEvidences)) {
        if (
          isPlainObject(tomb) &&
          typeof tomb.id === 'string' &&
          typeof tomb.indicatorCode === 'string' &&
          typeof tomb.deletedAt === 'number' &&
          Number.isFinite(tomb.deletedAt)
        ) {
          cleanDeleted[id] = {
            id: tomb.id,
            indicatorCode: tomb.indicatorCode,
            deletedAt: tomb.deletedAt,
          };
        } else {
          errors.push(`سجل حذف غير صالح للمعرّف ${id}.`);
        }
      }
    }
  }

  // Enforce free/paid evidence limit on backup imports!
  const licenseCheck = validatePortfolioLicenseCount(evidenceCount, options.isActivated);
  if (!licenseCheck.ok) {
    errors.push(
      `لا يمكن استيراد ${evidenceCount} أدلة على حساب غير مفعّل (الحد المجاني ${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة أولاً أو استورد نسخة ضمن الحد المجاني.`
    );
  }

  const stats: BackupValidationStats = {
    schemaVersion: rawVersion,
    indicatorCount,
    coveredIndicators,
    evidenceCount,
    tombstoneCount: Object.keys(cleanDeleted).length,
  };

  if (errors.length > 0) {
    return { ok: false, state: null, stats, errors, warnings };
  }

  const state: PortfolioState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile,
    records: cleanRecords,
    checklist: cleanChecklist,
    deletedEvidences: cleanDeleted,
  };

  return { ok: true, state, stats, errors: [], warnings };
}
