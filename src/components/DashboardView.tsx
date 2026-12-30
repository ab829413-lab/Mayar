import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileText,
  FolderOpen,
  FolderTree,
  KeyRound,
  Lightbulb,
  ListChecks,
  Plus,
  RefreshCw,
  Settings2,
  AlertTriangle,
} from 'lucide-react';
import { INDICATOR_MAP } from '../data/standards';
import {
  ActiveTab,
  IndicatorRecord,
  TRACK_META,
  UserProfile,
} from '../types';
import { ProgressStats } from '../utils/portfolio';
import { FREE_EVIDENCE_LIMIT } from '../utils/licensing';
import { FriendlySyncInfo } from '../utils/syncStatus';

interface DashboardViewProps {
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  stats: ProgressStats;
  syncInfo: FriendlySyncInfo;
  isActivated: boolean;
  totalEvidences: number;
  lastActiveCode: string;
  onAddEvidence: (code?: string) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onJumpToIndicator: (code: string) => void;
  onOpenSettings: () => void;
  onOpenActivation: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  records,
  stats,
  syncInfo,
  isActivated,
  totalEvidences,
  lastActiveCode,
  onAddEvidence,
  onNavigateTab,
  onJumpToIndicator,
  onOpenSettings,
  onOpenActivation,
}) => {
  const trackMeta = TRACK_META[profile.track];
  const continueIndicator = lastActiveCode ? INDICATOR_MAP[lastActiveCode] : undefined;
  const continueCount = continueIndicator
    ? (records[continueIndicator.code]?.evidences.length ?? 0)
    : 0;
  const isNewUser = stats.totalEvidences === 0 && !continueIndicator;
  const firstName = (profile.name || '').trim().split(/\s+/)[0];

  const syncToneStyles: Record<
    FriendlySyncInfo['tone'],
    { wrap: string; icon: React.ReactNode }
  > = {
    synced: {
      wrap: 'bg-ok-soft text-ok border-ok/20',
      icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
    pending: {
      wrap: 'bg-accent-soft text-accent border-accent/20',
      icon: <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
    error: {
      wrap: 'bg-warn-soft text-warn border-warn/25',
      icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
    local: {
      wrap: 'bg-subtle text-ink-secondary border-border-hairline',
      icon: <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
    },
  };

  const badge = syncToneStyles[syncInfo.tone];

  const shortcuts: Array<{
    tab: ActiveTab;
    title: string;
    subtitle: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }> = [
    {
      tab: ActiveTab.STANDARDS,
      title: 'خريطة المعايير',
      subtitle: `${stats.coveredIndicators} من ${stats.totalIndicators} لها شواهد`,
      Icon: ListChecks,
    },
    {
      tab: ActiveTab.EVIDENCES,
      title: 'شواهدي المسجلة',
      subtitle:
        stats.totalEvidences === 0
          ? 'ابدأ بإضافة أول شاهد'
          : `${stats.totalEvidences} ${stats.totalEvidences === 1 ? 'شاهد محفوظ' : 'شواهد محفوظة'}`,
      Icon: FolderOpen,
    },
    {
      tab: ActiveTab.BANK,
      title: 'بنك أفكار الشواهد',
      subtitle: `45 فكرة عامة + 5 أمثلة لـ ${profile.specialty}`,
      Icon: Lightbulb,
    },
    {
      tab: ActiveTab.STATEMENT,
      title: 'البيان الختامي',
      subtitle: 'مراجعة وتصدير Word وCSV',
      Icon: FileText,
    },
    {
      tab: ActiveTab.ONEDRIVE,
      title: 'منظم الملفات',
      subtitle: 'فحص صيغة الروابط وهيكل المجلدات',
      Icon: FolderTree,
    },
  ];

  const progressMessage =
    stats.totalEvidences === 0
      ? 'ابدأ بخطوة واحدة: اختر مؤشراً من خريطة المعايير أو أضف أول شاهد من صفك.'
      : `وثّقت شواهد لـ ${stats.coveredIndicators} من ${stats.totalIndicators} مؤشراً — راجع روابطك وتأملاتك وتقييمك الذاتي مع مشرفك.`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:py-8 space-y-5">
      {/* Greeting Header */}
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            {firstName ? `أهلاً ${firstName}` : 'أهلاً بك في معيار'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            <span>{trackMeta.shortLabel}</span>
            <span className="mx-1.5 text-border-strong" aria-hidden="true">·</span>
            <span>{profile.specialty}</span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${badge.wrap}`}
            >
              {syncInfo.tone === 'synced' ? (
                <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                badge.icon
              )}
              <span>{syncInfo.label}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="hidden md:inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-hairline bg-surface px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink cursor-pointer"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          <span>الإعدادات</span>
        </button>
      </section>

      {/* Main Progress Card + Primary CTA */}
      <section
        aria-label="ملخص تقدمك وإضافة شاهد"
        className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-ink sm:text-xl">
            المؤشرات التي وثّقت لها شواهد:{' '}
            <span className="tabular-nums text-accent">{stats.coveredIndicators}</span>{' '}
            من{' '}
            <span className="tabular-nums">{stats.totalIndicators}</span>
          </h2>
          <span className="text-sm font-bold tabular-nums text-accent">
            {stats.percentCovered}%
          </span>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-subtle">
          <div
            className="h-full rounded-full bg-accent transition-all duration-300"
            style={{ width: `${stats.percentCovered}%` }}
          />
        </div>

        <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
          {progressMessage}
        </p>
        <p className="mt-2 rounded-lg bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-muted">
          تنويه: نسبة التوثيق تعكس وجود شواهد مسجّلة فقط، ولا تعني تحقق مستوى الإتقان أو جودة الأداء أو قبول المشرف.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border-hairline pt-4">
          <div className="rounded-lg bg-canvas px-3.5 py-2.5">
            <div className="text-xs text-ink-muted">الشواهد المحفوظة</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-ink">
              {stats.totalEvidences}
            </div>
          </div>
          <div className="rounded-lg bg-canvas px-3.5 py-2.5">
            <div className="text-xs text-ink-muted">مؤشرات لم تُوثَّق بعد</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-ink">
              {stats.missingIndicators}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAddEvidence()}
          className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-base font-bold text-white transition-colors hover:bg-accent-hover cursor-pointer"
        >
          <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>أضف شاهداً جديداً</span>
        </button>
      </section>

      {/* New user start card vs Continue where you left off */}
      {isNewUser ? (
        <section
          aria-label="ابدأ خطوتك الأولى"
          className="rounded-xl border border-accent/25 bg-accent-soft/50 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-ink">ابدأ خطوتك الأولى</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                لم توثّق أي شاهد بعد. تصفّح خريطة المعايير واختر مؤشراً واحداً من ممارساتك الصفية لتوثّق أول شاهد له.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => onNavigateTab(ActiveTab.STANDARDS)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover sm:flex-none cursor-pointer"
              >
                <span>تصفح المعايير</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab(ActiveTab.BANK)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle sm:flex-none cursor-pointer"
              >
                بنك الأفكار
              </button>
            </div>
          </div>
        </section>
      ) : continueIndicator ? (
        <section
          aria-label="تابع من حيث توقفت"
          className="rounded-xl border border-border-hairline bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-accent">
                تابع من حيث توقفت
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <bdi dir="ltr" className="font-mono font-bold text-ink tabular-nums">
                  {continueIndicator.code}
                </bdi>
                <span aria-hidden="true">·</span>
                <span>{continueIndicator.subStandardTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {continueCount === 0
                    ? 'بلا شواهد بعد'
                    : `${continueCount} ${continueCount === 1 ? 'شاهد' : 'شواهد'}`}
                </span>
              </div>
              <p className="mt-1 text-sm font-medium leading-relaxed text-ink">
                {continueIndicator.text}
              </p>
            </div>
            <div className="flex w-full shrink-0 gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => onJumpToIndicator(continueIndicator.code)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle sm:flex-none cursor-pointer"
              >
                <span>فتح المؤشر</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Simple 3-step guide (helps first-time users without needing external PDF) */}
      <details className="group rounded-xl border border-border-hairline bg-surface p-4">
        <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-ink">
          <span>كيف أستخدم المنصة في 3 خطوات بسيطة؟</span>
          <span className="shrink-0 text-xs font-semibold text-accent group-open:hidden">
            عرض
          </span>
          <span className="hidden shrink-0 text-xs font-medium text-ink-muted group-open:inline">
            إخفاء
          </span>
        </summary>
        <ol className="mt-3 grid grid-cols-1 gap-2.5 text-sm leading-relaxed sm:grid-cols-3">
          <li className="rounded-lg border border-border-hairline bg-canvas p-3">
            <strong className="block text-accent">1. اختر مؤشراً</strong>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              من «المعايير» اضغط المؤشر الذي تريد توثيق شاهد له أو ابحث بالرقم والكلمة.
            </span>
          </li>
          <li className="rounded-lg border border-border-hairline bg-canvas p-3">
            <strong className="block text-accent">2. أضف شاهدك</strong>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              اكتب عنوان عملك الفعلي، اختر الخبرة ونوع الدليل، وأضف رابط الملف وتأملاً قصيراً.
            </span>
          </li>
          <li className="rounded-lg border border-border-hairline bg-canvas p-3">
            <strong className="block text-accent">3. راجع وصدّر</strong>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              من «ملفي» افتح «البيان الختامي» لتنزيل ملف Word أو Excel جاهز للإرفاق.
            </span>
          </li>
        </ol>
      </details>

      {/* 5 Task Shortcuts */}
      <section aria-label="اختصارات سريعة">
        <h2 className="mb-3 text-base font-bold text-ink">أين تريد أن تذهب؟</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map(({ tab, title, subtitle, Icon }) => (
            <button
              key={tab}
              type="button"
              onClick={() => onNavigateTab(tab)}
              className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl border border-border-hairline bg-surface p-4 text-right transition-colors hover:border-border-strong hover:bg-canvas cursor-pointer"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <Icon className="h-5 w-5" aria-hidden={true} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{title}</span>
                <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                  {subtitle}
                </span>
              </span>
              <ArrowLeft className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      {/* Clear Free Trial vs One-Time Activation Notice (non-sticky, honest & transparent) */}
      {!isActivated ? (
        <section
          aria-label="حالة التجربة المجانية والتفعيل"
          className="rounded-xl border border-accent/25 bg-accent-soft/75 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-ink">
                <p className="text-sm font-bold text-ink">
                  {totalEvidences > FREE_EVIDENCE_LIMIT ? (
                    <>
                      الحد المجاني{' '}
                      <span className="tabular-nums text-accent">{FREE_EVIDENCE_LIMIT}</span> شواهد{' '}
                      (يوجد حالياً <span className="tabular-nums">{totalEvidences}</span> شواهد)
                    </>
                  ) : (
                    <>
                      تجربة مجانية: أضفت{' '}
                      <span className="tabular-nums text-accent">{totalEvidences}</span> من{' '}
                      <span className="tabular-nums">{FREE_EVIDENCE_LIMIT}</span> شواهد
                    </>
                  )}
                </p>
                <p className="mt-0.5 text-ink-secondary">
                  تصفح المعايير، بنك أفكار الشواهد، وفحص صيغة الروابط مجاني. عند الحاجة لتوثيق أكثر من {FREE_EVIDENCE_LIMIT} شواهد وتصدير البيان الختامي يمكنك التفعيل بكود لمرة واحدة فقط (بدون اشتراك شهري).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenActivation}
              className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover sm:w-auto cursor-pointer"
            >
              تفعيل النسخة الكاملة
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
};
