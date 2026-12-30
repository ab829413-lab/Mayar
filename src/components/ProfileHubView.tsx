import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileText,
  FolderTree,
  HardDriveDownload,
  KeyRound,
  MessageCircle,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import {
  ActiveTab,
  TRACK_META,
  UserProfile,
} from '../types';
import { ProgressStats } from '../utils/portfolio';
import { FREE_EVIDENCE_LIMIT } from '../utils/licensing';
import { FriendlySyncInfo } from '../utils/syncStatus';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileHubViewProps {
  profile: UserProfile;
  stats: ProgressStats;
  syncInfo: FriendlySyncInfo;
  isActivated: boolean;
  isAdminUser: boolean;
  totalEvidences: number;
  whatsappUrl: string | null;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenSettings: (section?: 'profile' | 'backup') => void;
  onOpenActivation: () => void;
  onOpenAdmin: () => void;
  onQuickBackupDownload: () => void;
}

export const ProfileHubView: React.FC<ProfileHubViewProps> = ({
  profile,
  stats,
  syncInfo,
  isActivated,
  isAdminUser,
  totalEvidences,
  whatsappUrl,
  onNavigateTab,
  onOpenSettings,
  onOpenActivation,
  onOpenAdmin,
  onQuickBackupDownload,
}) => {
  const trackMeta = TRACK_META[profile.track];

  const syncToneStyles: Record<
    FriendlySyncInfo['tone'],
    { wrap: string; icon: React.ReactNode }
  > = {
    synced: {
      wrap: 'bg-ok-soft text-ok border-ok/20',
      icon: <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    pending: {
      wrap: 'bg-accent-soft text-accent border-accent/20',
      icon: <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    error: {
      wrap: 'bg-warn-soft text-warn border-warn/25',
      icon: <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    local: {
      wrap: 'bg-subtle text-ink-secondary border-border-hairline',
      icon: <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  };

  const badge = syncToneStyles[syncInfo.tone];

  return (
    <div className="mx-auto max-w-4xl px-4 py-5 sm:px-6 lg:py-8 space-y-5">
      {/* Header Summary Card */}
      <section className="rounded-xl border border-border-hairline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-ink">
              {profile.name || 'ملفي الشخصي'}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              {trackMeta.label} · {profile.specialty}
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {profile.institution}
              {profile.cohort ? ` · الدفعة ${profile.cohort}` : ''}
              {profile.institutionConfig?.program ? ` · ${profile.institutionConfig.program}` : ''}
            </p>
            {profile.institutionConfig && !profile.institutionConfig.confirmed ? (
              <p className="mt-1 text-xs font-semibold text-warn">
                إعدادات الخبرات الجامعية تحتاج إلى تأكيد من الإعدادات
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onOpenSettings('profile')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            <span>تعديل البيانات</span>
          </button>
        </div>

        {/* Friendly 3-state sync status */}
        <div
          className={`mt-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${badge.wrap}`}
        >
          <span className="mt-0.5">{badge.icon}</span>
          <div>
            <p className="font-bold">{syncInfo.label}</p>
            <p className="mt-0.5 opacity-90">{syncInfo.detail}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border-hairline pt-4">
          <div className="rounded-lg bg-canvas px-3.5 py-2.5">
            <div className="text-xs text-ink-muted">الشواهد المحفوظة</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-ink">
              {stats.totalEvidences}
            </div>
          </div>
          <div className="rounded-lg bg-canvas px-3.5 py-2.5">
            <div className="text-xs text-ink-muted">مؤشرات وُثّقت لها شواهد</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-accent">
              {stats.coveredIndicators} من {stats.totalIndicators}
            </div>
          </div>
        </div>
      </section>

      {/* Main Hub Navigation Cards */}
      <section aria-label="أدوات ملفي" className="space-y-3">
        <h2 className="text-base font-bold text-ink">التقارير والأدوات</h2>

        <button
          type="button"
          onClick={() => onNavigateTab(ActiveTab.STATEMENT)}
          className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl border border-border-hairline bg-surface p-4 text-right transition-colors hover:border-border-strong hover:bg-canvas cursor-pointer"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">البيان الختامي</span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              معاينة شواهدك وتنزيل ملف Word أو Excel جاهز
            </span>
          </span>
          <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab(ActiveTab.ONEDRIVE)}
          className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl border border-border-hairline bg-surface p-4 text-right transition-colors hover:border-border-strong hover:bg-canvas cursor-pointer"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <FolderTree className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">منظم الملفات والروابط</span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              مخطط مجلدات Google Drive / OneDrive وفحص الروابط
            </span>
          </span>
          <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings('backup')}
          className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl border border-border-hairline bg-surface p-4 text-right transition-colors hover:border-border-strong hover:bg-canvas cursor-pointer"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <HardDriveDownload className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">النسخ الاحتياطي والاسترجاع</span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              تنزيل نسخة أمان أو استيراد نسخة سابقة بأمان
            </span>
          </span>
          <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings('profile')}
          className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl border border-border-hairline bg-surface p-4 text-right transition-colors hover:border-border-strong hover:bg-canvas cursor-pointer"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink-secondary">
            <Settings2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">الإعدادات والمزامنة السحابية</span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              المسار، حجم الخط، وتسجيل الدخول لحفظ ملفك على أكثر من جهاز
            </span>
          </span>
          <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onQuickBackupDownload}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
        >
          <Download className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>تنزيل نسخة احتياطية سريعة الآن (JSON)</span>
        </button>
      </section>

      {/* Activation / License Clarity Card */}
      <section
        aria-label="حالة النسخة والتفعيل"
        className={`rounded-xl border p-4 ${
          isActivated
            ? 'border-ok/30 bg-ok-soft'
            : 'border-accent/25 bg-accent-soft/80'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {isActivated ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok" aria-hidden="true" />
            ) : (
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            )}
            <div className="text-xs leading-relaxed">
              <p className={`text-sm font-bold ${isActivated ? 'text-ok' : 'text-ink'}`}>
                {isAdminUser
                  ? 'حساب الإدارة — وصول كامل'
                  : isActivated
                    ? 'النسخة الكاملة مفعّلة'
                    : totalEvidences > FREE_EVIDENCE_LIMIT
                      ? `الحد المجاني ${FREE_EVIDENCE_LIMIT} شواهد (الحالي: ${totalEvidences})`
                      : `التجربة المجانية (${totalEvidences} من ${FREE_EVIDENCE_LIMIT} شواهد)`}
              </p>
              <p className="mt-0.5 text-ink-secondary">
                {isActivated
                  ? 'يمكنك إضافة شواهد غير محدودة وتصدير البيان الختامي متى شئت.'
                  : 'التصفح وبنك الأفكار وفحص صيغة الروابط مجاني. فعّل بكود لمرة واحدة لتوثيق أكثر من 3 شواهد وتصدير البيان الختامي.'}
              </p>
            </div>
          </div>

          {!isActivated ? (
            <button
              type="button"
              onClick={onOpenActivation}
              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover sm:w-auto cursor-pointer"
            >
              تفعيل بكود
            </button>
          ) : null}
        </div>

        {isAdminUser ? (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>فتح لوحة الإدارة</span>
          </button>
        ) : null}
      </section>

      {/* Install & Support */}
      <section className="space-y-3">
        <PWAInstallButton variant="card" />
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border-hairline bg-surface px-4 py-3 text-sm font-semibold text-accent transition-colors hover:border-border-strong hover:bg-canvas"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>تواصل معنا عبر واتساب للمساعدة</span>
          </a>
        ) : null}
      </section>
    </div>
  );
};
