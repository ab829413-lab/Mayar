import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  History,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { ALL_INDICATORS } from '../data/standards';
import {
  CustomExperienceConfig,
  ExperienceNumber,
  INSTITUTIONS,
  PortfolioState,
  SPECIALTIES,
  TRACK_META,
  Track,
  UserProfile,
  getInstitutionPreset,
} from '../types';
import {
  BackupValidationResult,
  MAX_BACKUP_FILE_BYTES,
  validateBackupJson,
} from '../utils/backupValidation';
import {
  CLOUD_LIMITS,
  getLocalDateString,
  validateProfileStrict,
} from '../utils/cloudSync';
import {
  FontSizePreference,
  createRecoverySnapshot,
  loadRecoverySnapshot,
  triggerFileDownload,
} from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';
import { getFriendlySyncInfo } from '../utils/syncStatus';

export type CloudSyncStatus =
  | 'idle'
  | 'loading'
  | 'syncing'
  | 'synced'
  | 'conflict'
  | 'partial'
  | 'needs_upload'
  | 'error';

export interface CloudAuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
}

const ALLOWED_INDICATOR_CODES = new Set(ALL_INDICATORS.map((i) => i.code));

interface SettingsModalProps {
  isOpen: boolean;
  initialSection?: 'profile' | 'backup';
  state: PortfolioState;
  fontSize?: FontSizePreference;
  onChangeFontSize?: (size: FontSizePreference) => void;
  isActivated?: boolean;
  isAdminUser?: boolean;
  totalEvidences?: number;
  onOpenActivation?: () => void;
  onOpenAdminCodes?: () => void;
  authUser?: CloudAuthUser | null;
  authReady?: boolean;
  cloudStatus?: CloudSyncStatus;
  cloudError?: string | null;
  lastSyncedAt?: number;
  onSignInGoogle?: () => Promise<void>;
  onSignOutGoogle?: () => Promise<void>;
  onUploadLocalToCloud?: () => Promise<void>;
  onOpenConflictModal?: () => void;
  onClose: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onLoadDemo: () => void;
  onImportState: (nextState: PortfolioState, options: { uploadToCloud: boolean }) => void;
  onResetAll: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialSection = 'profile',
  state,
  fontSize = 'normal',
  onChangeFontSize,
  isActivated = false,
  isAdminUser = false,
  totalEvidences = 0,
  onOpenActivation,
  onOpenAdminCodes,
  authUser = null,
  authReady = true,
  cloudStatus = 'idle',
  cloudError = null,
  lastSyncedAt,
  onSignInGoogle,
  onSignOutGoogle,
  onUploadLocalToCloud,
  onOpenConflictModal,
  onClose,
  onUpdateProfile,
  onLoadDemo,
  onImportState,
  onResetAll,
  onNotify,
}) => {
  const [name, setName] = useState(state.profile.name);
  const [track, setTrack] = useState<Track>(state.profile.track);
  const [specialty, setSpecialty] = useState(state.profile.specialty);
  const [institution, setInstitution] = useState(state.profile.institution);
  const [customInstitution, setCustomInstitution] = useState(
    state.profile.institution && !INSTITUTIONS.includes(state.profile.institution)
      ? state.profile.institution
      : ''
  );
  const [cohort, setCohort] = useState(state.profile.cohort);
  const [program, setProgram] = useState(state.profile.institutionConfig?.program || '');
  const [expCount, setExpCount] = useState<1 | 2 | 3>(
    state.profile.institutionConfig?.experienceCount ?? (state.profile.track === Track.IN_SERVICE ? 2 : 3)
  );
  const [experiences, setExperiences] = useState<CustomExperienceConfig[]>(() => {
    const existing = state.profile.institutionConfig?.experiences ?? [];
    return ([1, 2, 3] as ExperienceNumber[]).map((num) => {
      const found = existing.find((e) => e.number === num);
      return found ?? { number: num, label: '', duration: '' };
    });
  });
  const [instConfirmed, setInstConfirmed] = useState(Boolean(state.profile.institutionConfig?.confirmed));
  const [profileError, setProfileError] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [importPreview, setImportPreview] = useState<BackupValidationResult | null>(null);
  const [uploadImportedToCloud, setUploadImportedToCloud] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const backupSectionRef = useRef<HTMLDivElement>(null);

  const recoverySnap = useMemo(
    () => (isOpen ? loadRecoverySnapshot() : null),
    [isOpen]
  );

  useEffect(() => {
    if (!isOpen) return;
    setName(state.profile.name);
    setTrack(state.profile.track);
    setSpecialty(state.profile.specialty);
    setInstitution(
      INSTITUTIONS.includes(state.profile.institution) ? state.profile.institution : '__other__'
    );
    setCustomInstitution(
      state.profile.institution && !INSTITUTIONS.includes(state.profile.institution)
        ? state.profile.institution
        : ''
    );
    setCohort(state.profile.cohort);
    setProgram(state.profile.institutionConfig?.program || '');
    setExpCount(
      state.profile.institutionConfig?.experienceCount ??
        (state.profile.track === Track.IN_SERVICE ? 2 : 3)
    );
    const existingExps = state.profile.institutionConfig?.experiences ?? [];
    setExperiences(
      ([1, 2, 3] as ExperienceNumber[]).map((num) => {
        const found = existingExps.find((e) => e.number === num);
        return found ?? { number: num, label: '', duration: '' };
      })
    );
    setInstConfirmed(Boolean(state.profile.institutionConfig?.confirmed));
    setProfileError('');
    setConfirmReset(false);
    setImportPreview(null);
    setUploadImportedToCloud(false);
    if (initialSection === 'backup') {
      window.requestAnimationFrame(() => {
        backupSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [isOpen, state.profile, initialSection]);

  if (!isOpen) return null;

  const effectiveInstitution =
    institution === '__other__' ? customInstitution.trim() : institution;
  const instPreset = getInstitutionPreset(effectiveInstitution);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveInstitution) {
      setProfileError('يرجى اختيار الجامعة أو كتابة اسمها.');
      return;
    }
    const nextProfile: UserProfile = {
      ...state.profile,
      name: name.trim(),
      track,
      specialty,
      institution: effectiveInstitution,
      cohort: cohort.trim(),
      onboarded: true,
      institutionConfig: {
        program: program.trim(),
        confirmed: instConfirmed,
        experienceCount: expCount,
        experiences: experiences
          .filter((ex) => ex.number <= expCount)
          .map((ex) => ({
            number: ex.number,
            label: ex.label.trim().slice(0, 60),
            duration: ex.duration.trim().slice(0, 60),
          })),
      },
    };
    const check = validateProfileStrict(nextProfile);
    if (!check.ok) {
      setProfileError(check.errors.join(' '));
      return;
    }
    setProfileError('');
    onUpdateProfile(nextProfile);
    onNotify('تم حفظ بياناتك والإعداد المؤسسي.');
    onClose();
  };

  const handleExportBackup = () => {
    const json = JSON.stringify(state, null, 2);
    triggerFileDownload(
      `miyar-backup-${getLocalDateString()}.json`,
      json,
      'application/json;charset=utf-8'
    );
    onNotify('تم تنزيل نسخة احتياطية JSON من ملفك.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setImportPreview({
        ok: false,
        state: null,
        stats: {
          schemaVersion: 0,
          indicatorCount: 0,
          coveredIndicators: 0,
          evidenceCount: 0,
          tombstoneCount: 0,
        },
        errors: [
          `حجم الملف (${(file.size / (1024 * 1024)).toFixed(2)} ميجابايت) يتجاوز الحد الأقصى المسموح (5 ميجابايت).`,
        ],
        warnings: [],
      });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = validateBackupJson(String(reader.result ?? ''), {
        isActivated,
        allowedIndicatorCodes: ALLOWED_INDICATOR_CODES,
      });
      setImportPreview(result);
      setUploadImportedToCloud(false);
    };
    reader.onerror = () => {
      onNotify('تعذّرت قراءة ملف النسخة الاحتياطية.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (!importPreview?.ok || !importPreview.state) return;
    const backupRes = createRecoverySnapshot(state, 'قبل استيراد نسخة احتياطية JSON');
    if (!backupRes.ok) {
      onNotify(backupRes.message);
    }
    onImportState(importPreview.state, {
      uploadToCloud: Boolean(authUser && uploadImportedToCloud),
    });
    setImportPreview(null);
    onNotify(
      authUser && uploadImportedToCloud
        ? 'تم استرجاع النسخة الاحتياطية محلياً وبدء رفعها للسحابة.'
        : 'تم استرجاع النسخة الاحتياطية محلياً (مع حفظ نسخة استرجاع تلقائية من حالتك السابقة).'
    );
    onClose();
  };

  const handleRestoreRecoverySnapshot = () => {
    if (!recoverySnap) return;
    createRecoverySnapshot(state, 'قبل استرجاع النسخة السابقة');
    onImportState(recoverySnap.state, { uploadToCloud: false });
    onNotify('تم استرجاع نسخة الأمان المحلية بنجاح.');
    onClose();
  };

  const handleGoogleSignIn = async () => {
    if (!onSignInGoogle) return;
    setAuthBusy(true);
    try {
      await onSignInGoogle();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    if (!onSignOutGoogle) return;
    setAuthBusy(true);
    try {
      await onSignOutGoogle();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUploadNow = async () => {
    if (!onUploadLocalToCloud) return;
    setAuthBusy(true);
    try {
      await onUploadLocalToCloud();
    } finally {
      setAuthBusy(false);
    }
  };

  const friendlySync = getFriendlySyncInfo(Boolean(authUser), cloudStatus, lastSyncedAt);
  const statusText = authUser && cloudStatus === 'error' && cloudError
    ? cloudError
    : `${friendlySync.label} — ${friendlySync.detail}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
          <div>
            <h2 id="settings-modal-title" className="text-lg font-bold text-ink">
              إعدادات المسار والمزامنة السحابية
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              تُحفظ بياناتك محلياً في متصفحك دائماً، مع خيار مزامنتها عبر Google عند الحاجة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {onChangeFontSize ? (
          <section
            aria-label="حجم الخط للقراءة المريحة"
            className="mt-4 rounded-xl border border-border-hairline bg-canvas p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">حجم الخط</h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  اختر خطاً أكبر لقراءة أوضح على الهاتف أو الحاسوب.
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg border border-border-hairline bg-surface p-1">
                {(
                  [
                    ['normal', 'عادي'],
                    ['large', 'كبير ومريح'],
                  ] as Array<[FontSizePreference, string]>
                ).map(([size, label]) => {
                  const active = fontSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeFontSize(size)}
                      className={`shrink-0 whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent text-white'
                          : 'text-ink-secondary hover:bg-subtle hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* License / One-Time Activation Status */}
        {onOpenActivation ? (
          <section
            aria-label="حالة تفعيل النسخة الكاملة"
            className={`mt-4 rounded-xl border p-3.5 ${
              isActivated ? 'border-ok/30 bg-ok-soft' : 'border-accent/25 bg-accent-soft'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                {isActivated ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                ) : (
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                )}
                <div>
                  <h3 className={`text-sm font-bold ${isActivated ? 'text-ok' : 'text-accent'}`}>
                    {isAdminUser
                      ? 'حساب الإدارة — وصول كامل'
                      : isActivated
                        ? 'النسخة الكاملة مفعّلة (دفعة واحدة)'
                        : `التجربة المجانية (${totalEvidences} من 3 أدلة)`}
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {isActivated
                      ? 'كل الميزات والتصدير غير محدود متاح لك.'
                      : 'فعّل النسخة الكاملة دفعة واحدة لإضافة أدلة غير محدودة والتصدير.'}
                  </p>
                </div>
              </div>
              {!isActivated ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenActivation();
                  }}
                  className="shrink-0 whitespace-nowrap rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-hover cursor-pointer"
                >
                  تفعيل بكود
                </button>
              ) : null}
            </div>
            {isAdminUser && onOpenAdminCodes ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminCodes();
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>إدارة أكواد التفعيل وبيانات الدفع</span>
              </button>
            ) : null}
          </section>
        ) : null}

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="set-name" className="block text-sm font-semibold text-ink">
                الاسم (اختياري للتقارير)
              </label>
              <span className="text-[11px] tabular-nums text-ink-muted">
                {name.trim().length} / {CLOUD_LIMITS.NAME_MAX}
              </span>
            </div>
            <input
              id="set-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-ink">المسار</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {[Track.PRE_SERVICE, Track.IN_SERVICE].map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={track === t}
                  onClick={() => setTrack(t)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    track === t
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border-hairline text-ink-secondary hover:border-border-strong'
                  }`}
                >
                  {TRACK_META[t].shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="set-spec" className="block text-sm font-semibold text-ink">
                التخصص
              </label>
              <select
                id="set-spec"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="set-inst" className="block text-sm font-semibold text-ink">
                الجامعة / الجهة
              </label>
              <select
                id="set-inst"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              >
                {INSTITUTIONS.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
                <option value="__other__">جامعة أو جهة أخرى</option>
              </select>
            </div>
          </div>

          {institution === '__other__' ? (
            <div>
              <label htmlFor="set-custom-inst" className="block text-sm font-semibold text-ink">
                اسم الجامعة أو المؤسسة
              </label>
              <input
                id="set-custom-inst"
                type="text"
                value={customInstitution}
                onChange={(e) => setCustomInstitution(e.target.value)}
                placeholder="اكتب اسم الجامعة أو المؤسسة"
                className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="set-cohort" className="block text-sm font-semibold text-ink">
                الدفعة / العام الدراسي
              </label>
              <span className="text-[11px] tabular-nums text-ink-muted">
                {cohort.trim().length} / {CLOUD_LIMITS.COHORT_MAX}
              </span>
            </div>
            <input
              id="set-cohort"
              type="text"
              value={cohort}
              onChange={(e) => setCohort(e.target.value)}
              placeholder="مثال: 2026/2027"
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>

          {/* Institutional Compatibility Config */}
          <fieldset className="rounded-xl border border-border-hairline bg-canvas p-3.5 space-y-3">
            <legend className="px-1 text-xs font-bold text-ink">
              الإعداد المؤسسي وتفاصيل الخبرات المدرسية
            </legend>
            <p
              className={`rounded-lg px-2.5 py-2 text-[11px] leading-relaxed ${
                instPreset.verified ? 'bg-surface text-ink-secondary' : 'bg-warn-soft text-warn'
              }`}
            >
              {instPreset.sourceNote} {instPreset.durationNote}
            </p>
            <p className="text-[11px] text-ink-muted">
              تُحفظ تفاصيل البرنامج وأسماء الخبرات ومددها محلياً على جهازك وضمن النسخ الاحتياطية JSON (لتوافق قواعد المزامنة السحابية الحالية دون تعديلها).
            </p>

            <div>
              <label htmlFor="set-program" className="block text-xs font-semibold text-ink">
                اسم البرنامج (اختياري)
              </label>
              <input
                id="set-program"
                type="text"
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                placeholder={instPreset.defaultProgram || 'مثال: الدبلوم العالي لإعداد المعلمين'}
                className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-ink">عدد الخبرات المدرسية في برنامجك</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {([1, 2, 3] as Array<1 | 2 | 3>).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    aria-pressed={expCount === cnt}
                    onClick={() => setExpCount(cnt)}
                    className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                      expCount === cnt
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong'
                    }`}
                  >
                    {cnt === 1 ? 'خبرة واحدة' : cnt === 2 ? 'خبرتان' : '3 خبرات'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {experiences
                .filter((ex) => ex.number <= expCount)
                .map((ex) => (
                  <div key={ex.number} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={ex.label}
                      onChange={(e) =>
                        setExperiences((prev) =>
                          prev.map((item) =>
                            item.number === ex.number ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      aria-label={`اسم الخبرة ${ex.number}`}
                      placeholder={`اسم الخبرة ${ex.number} (اختياري)`}
                      className="rounded-lg border border-border-strong bg-surface px-2.5 py-2 text-xs text-ink"
                    />
                    <input
                      type="text"
                      value={ex.duration}
                      onChange={(e) =>
                        setExperiences((prev) =>
                          prev.map((item) =>
                            item.number === ex.number ? { ...item, duration: e.target.value } : item
                          )
                        )
                      }
                      aria-label={`مدة الخبرة ${ex.number}`}
                      placeholder={`المدة (مثال: 6 أسابيع — غير مؤكد)`}
                      className="rounded-lg border border-border-strong bg-surface px-2.5 py-2 text-xs text-ink"
                    />
                  </div>
                ))}
            </div>

            <label className="flex items-start gap-2 text-xs text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={instConfirmed}
                onChange={(e) => setInstConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-accent"
              />
              <span>أؤكد أن عدد الخبرات وأسماءها ومددها تطابق دليل برنامجي أو جامعتي.</span>
            </label>
          </fieldset>

          {profileError ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {profileError}
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover cursor-pointer"
          >
            حفظ الإعدادات
          </button>
        </form>

        {/* Optional Cloud Sync Section */}
        <section
          aria-label="المزامنة السحابية الاختيارية"
          className="mt-6 space-y-3 border-t border-border-hairline pt-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              {authUser ? (
                <Cloud className="h-4 w-4 text-accent" aria-hidden="true" />
              ) : (
                <CloudOff className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              )}
              <span>المزامنة السحابية والخصوصية</span>
            </h3>
            {authUser && cloudStatus === 'synced' ? (
              <span className="text-[11px] font-semibold text-ok">متزامنة</span>
            ) : (
              <span className="text-[11px] font-medium text-ink-muted">اختياري</span>
            )}
          </div>

          {/* Transparent Local vs Cloud Privacy Explanation */}
          <div className="rounded-lg border border-border-hairline bg-canvas p-3 text-[11px] leading-relaxed text-ink-secondary">
            <p className="font-semibold text-ink">ماذا يبقى على جهازك وماذا يُرسل للسحابة؟</p>
            <ul className="mt-1 list-disc space-y-0.5 ps-4">
              <li>بدون تسجيل دخول: تبقى كل بياناتك محلياً داخل متصفحك فقط.</li>
              <li>مع تسجيل الدخول بـ Google: تُزامن المؤشرات والأدلة والتأملات والروابط، والاسم الذي تكتبه اختيارياً في الإعدادات.</li>
              <li>لا يُخزَّن بريدك الإلكتروني أو رقم هاتفك داخل ملفات الإنجاز في قاعدة البيانات (يُستخدم Google Auth للتحقق من ملكية حسابك فقط).</li>
              <li>صورك وملفاتك تبقى في OneDrive أو Google Drive الخاص بك؛ معيار يحفظ الروابط فقط.</li>
            </ul>
          </div>

          {!authUser ? (
            <div className="rounded-lg border border-border-hairline bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
              {cloudError ? (
                <p role="alert" className="mb-2 flex items-start gap-1.5 font-medium text-danger">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cloudError}</span>
                </p>
              ) : null}
              <button
                type="button"
                disabled={!authReady || authBusy || !onSignInGoogle}
                onClick={handleGoogleSignIn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle disabled:opacity-60 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>
                  {authBusy ? 'جارٍ فتح نافذة Google...' : 'تسجيل الدخول عبر Google للمزامنة'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-lg border border-border-hairline bg-canvas p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">
                    {authUser.displayName || 'حساب Google متصل'}
                  </p>
                  {authUser.email ? (
                    <p dir="ltr" className="mt-0.5 truncate text-right text-[11px] text-ink-muted">
                      {authUser.email}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={authBusy || !onSignOutGoogle}
                  onClick={handleGoogleSignOut}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-border-strong hover:text-ink disabled:opacity-60 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>

              <div
                className={`flex items-start gap-1.5 font-medium ${
                  cloudStatus === 'error'
                    ? 'text-danger'
                    : cloudStatus === 'needs_upload' ||
                        cloudStatus === 'conflict' ||
                        cloudStatus === 'partial'
                      ? 'text-warn'
                      : cloudStatus === 'synced'
                        ? 'text-ok'
                        : 'text-ink-secondary'
                }`}
              >
                {cloudStatus === 'error' ||
                cloudStatus === 'needs_upload' ||
                cloudStatus === 'conflict' ||
                cloudStatus === 'partial' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <RefreshCw
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      cloudStatus === 'syncing' || cloudStatus === 'loading' ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{statusText}</span>
              </div>

              {cloudStatus === 'conflict' && onOpenConflictModal ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenConflictModal();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-warn px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>حسم تعارض النسختين الآن</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    authBusy ||
                    cloudStatus === 'syncing' ||
                    cloudStatus === 'loading' ||
                    !onUploadLocalToCloud
                  }
                  onClick={handleUploadNow}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                    cloudStatus === 'needs_upload'
                      ? 'bg-accent text-white hover:bg-accent-hover'
                      : 'border border-border-strong bg-surface text-ink hover:bg-subtle'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {cloudStatus === 'needs_upload'
                      ? 'رفع بياناتي الحالية للسحابة'
                      : 'مزامنة / رفع البيانات المحلية الآن'}
                  </span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* App Install Section (PWA) */}
        <section
          aria-label="تثبيت التطبيق على الجهاز"
          className="mt-6 space-y-2.5 border-t border-border-hairline pt-5"
        >
          <h3 className="text-sm font-bold text-ink">تثبيت التطبيق (يعمل بدون إنترنت)</h3>
          <PWAInstallButton variant="card" />
        </section>

        {/* Backup & Demo Section */}
        <div
          ref={backupSectionRef}
          className="mt-6 scroll-mt-4 space-y-3 border-t border-border-hairline pt-5"
        >
          <h3 className="text-sm font-bold text-ink">النسخ الاحتياطي والاسترجاع</h3>
          <p className="rounded-lg bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-secondary">
            نزّل نسخة احتياطية من ملفك بين فترة وأخرى. عند استيراد نسخة سابقة، سنفحص الملف أولاً ونحتفظ بنسخة أمان تلقائية من بياناتك الحالية قبل أي استبدال.
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2.5 text-xs font-semibold text-white hover:bg-accent-hover cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>تنزيل نسخة احتياطية</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>استيراد نسخة</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          {/* Import Validation Preview */}
          {importPreview ? (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                importPreview.ok
                  ? 'border-ok/30 bg-ok-soft text-ink'
                  : 'border-danger/30 bg-danger-soft text-danger'
              }`}
            >
              {importPreview.ok ? (
                <div className="space-y-2.5">
                  <p className="font-bold text-ok">تم فحص الملف بنجاح — معاينة قبل الاستيراد:</p>
                  <p className="text-ink-secondary">
                    الأدلة: <strong className="tabular-nums text-ink">{importPreview.stats.evidenceCount}</strong> ·
                    المؤشرات المسجّلة:{' '}
                    <strong className="tabular-nums text-ink">{importPreview.stats.coveredIndicators}</strong> ·
                    إصدار النسخة:{' '}
                    <strong className="tabular-nums text-ink">v{importPreview.stats.schemaVersion}</strong>
                  </p>
                  {importPreview.warnings.length > 0 ? (
                    <ul className="list-disc space-y-0.5 ps-4 text-warn">
                      {importPreview.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  ) : null}
                  {authUser ? (
                    <label className="flex items-start gap-2 rounded-lg bg-surface p-2.5 text-[11px] text-ink-secondary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={uploadImportedToCloud}
                        onChange={(e) => setUploadImportedToCloud(e.target.checked)}
                        className="mt-0.5 accent-accent"
                      />
                      <span>رفع هذه النسخة إلى حسابي السحابي في Google بعد الاستيراد (افتراضياً: استيراد محلي فقط).</span>
                    </label>
                  ) : null}
                  <p className="text-[11px] text-ink-muted">
                    ستُحفظ نسخة استرجاع تلقائية من بياناتك الحالية قبل الاستبدال.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      className="rounded-lg bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-hover cursor-pointer"
                    >
                      تأكيد الاستيراد
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportPreview(null)}
                      className="rounded-lg border border-border-strong bg-surface px-4 py-2 font-medium text-ink hover:bg-subtle cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-bold">رُفض استيراد الملف للأسباب التالية:</p>
                  <ul className="list-disc space-y-1 ps-4">
                    {importPreview.errors.slice(0, 8).map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                    {importPreview.errors.length > 8 ? (
                      <li>... و{importPreview.errors.length - 8} أخطاء إضافية.</li>
                    ) : null}
                  </ul>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="rounded-lg border border-danger/40 bg-surface px-3 py-1.5 font-medium text-danger cursor-pointer"
                  >
                    إغلاق الرسالة
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {recoverySnap ? (
            <button
              type="button"
              onClick={handleRestoreRecoverySnapshot}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink-secondary hover:border-border-strong hover:text-ink cursor-pointer"
            >
              <History className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                آخر نسخة أمان محفوظة ({recoverySnap.reason})
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onLoadDemo();
              onClose();
            }}
            className="w-full rounded-lg border border-border-hairline bg-canvas px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            تعبئة نموذج تجريبي (6 أدلة · رياضيات)
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-danger hover:bg-danger-soft cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مسح البيانات المحلية على هذا الجهاز</span>
            </button>
          ) : (
            <div className="rounded-lg bg-danger-soft p-3 text-xs text-danger">
              <p className="font-semibold">هل أنت متأكد من مسح كل الأدلة المحفوظة محلياً؟</p>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="rounded-md bg-danger px-3 py-1.5 font-semibold text-white cursor-pointer"
                >
                  نعم، امسح الكل
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-border-strong bg-surface px-3 py-1.5 font-medium text-ink cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
