import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  INSTITUTIONS,
  PortfolioState,
  SPECIALTIES,
  TRACK_META,
  Track,
  UserProfile,
} from '../types';
import { FontSizePreference, triggerFileDownload } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'needs_upload' | 'error';

export interface CloudAuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
}

interface SettingsModalProps {
  isOpen: boolean;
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
  onSignInGoogle?: () => Promise<void>;
  onSignOutGoogle?: () => Promise<void>;
  onUploadLocalToCloud?: () => Promise<void>;
  onClose: () => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onLoadDemo: () => void;
  onImportState: (nextState: PortfolioState) => void;
  onResetAll: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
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
  onSignInGoogle,
  onSignOutGoogle,
  onUploadLocalToCloud,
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
  const [confirmReset, setConfirmReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(state.profile.name);
    setTrack(state.profile.track);
    setSpecialty(state.profile.specialty);
    setInstitution(state.profile.institution);
    setConfirmReset(false);
  }, [isOpen, state.profile]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      ...state.profile,
      name: name.trim(),
      track,
      specialty,
      institution,
      onboarded: true,
    });
    onNotify('تم حفظ بياناتك وإعدادات المسار.');
    onClose();
  };

  const handleExportBackup = () => {
    const json = JSON.stringify(state, null, 2);
    triggerFileDownload(
      `miyar-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json;charset=utf-8'
    );
    onNotify('تم تنزيل نسخة احتياطية JSON من ملفك.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PortfolioState;
        if (!parsed || !parsed.profile || typeof parsed.records !== 'object') {
          throw new Error('invalid');
        }
        onImportState(parsed);
        onNotify('تم استرجاع النسخة الاحتياطية بنجاح.');
        onClose();
      } catch {
        onNotify('ملف النسخة الاحتياطية غير صالح.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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

  const statusText = (() => {
    if (!authUser) return 'محلي على هذا الجهاز فقط';
    switch (cloudStatus) {
      case 'syncing':
        return 'جارٍ المزامنة السحابية...';
      case 'synced':
        return 'متزامن سحابياً بنجاح';
      case 'needs_upload':
        return 'مساحتك السحابية فارغة — ارفع بياناتك المحلية لتبدأ المزامنة';
      case 'error':
        return cloudError || 'تعذّرت المزامنة مؤقتاً؛ بياناتك المحلية محفوظة';
      default:
        return 'متصل بحسابك — جاهز للمزامنة';
    }
  })();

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
              <div className="flex items-center gap-1.5 rounded-lg bg-surface p-1 border border-border-hairline">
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
              isActivated
                ? 'border-ok/30 bg-ok-soft'
                : 'border-accent/25 bg-accent-soft'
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
            <label htmlFor="set-name" className="block text-sm font-semibold text-ink">
              الاسم
            </label>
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
                  onClick={() => {
                    setTrack(t);
                    if (t === Track.IN_SERVICE) {
                      setInstitution('أكاديمية الملكة رانيا لتدريب المعلمين');
                    }
                  }}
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
              </select>
            </div>
          </div>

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
              <span>المزامنة السحابية الاختيارية</span>
            </h3>
            {authUser && cloudStatus === 'synced' ? (
              <span className="text-[11px] font-semibold text-ok">مفعّلة</span>
            ) : (
              <span className="text-[11px] font-medium text-ink-muted">اختياري</span>
            )}
          </div>

          {!authUser ? (
            <div className="rounded-lg border border-border-hairline bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
              <p>
                يمكنك الاستمرار بدون حساب (الحفظ المحلي يعمل بالكامل)، أو تسجيل الدخول عبر Google لمزامنة ملفك بين الجوال والحاسوب. لا يُخزَّن بريدك الإلكتروني أو رقم هاتفك داخل قاعدة البيانات — يُستخدم الدخول للتحقق من ملكية ملفك فقط.
              </p>
              {cloudError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 font-medium text-danger"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{cloudError}</span>
                </p>
              ) : null}
              <button
                type="button"
                disabled={!authReady || authBusy || !onSignInGoogle}
                onClick={handleGoogleSignIn}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle disabled:opacity-60 cursor-pointer"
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
                  <p className="font-semibold text-ink truncate">
                    {authUser.displayName || 'حساب Google متصل'}
                  </p>
                  {authUser.email ? (
                    <p dir="ltr" className="mt-0.5 text-[11px] text-ink-muted truncate text-right">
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
                    : cloudStatus === 'needs_upload'
                      ? 'text-warn'
                      : cloudStatus === 'synced'
                        ? 'text-ok'
                        : 'text-ink-secondary'
                }`}
              >
                {cloudStatus === 'error' || cloudStatus === 'needs_upload' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <RefreshCw
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      cloudStatus === 'syncing' ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{statusText}</span>
              </div>

              <button
                type="button"
                disabled={authBusy || cloudStatus === 'syncing' || !onUploadLocalToCloud}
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
        <div className="mt-6 space-y-3 border-t border-border-hairline pt-5">
          <h3 className="text-sm font-bold text-ink">النسخة الاحتياطية والبيانات التجريبية</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>حفظ نسخة احتياطية</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>استرجاع نسخة محفوظة</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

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
