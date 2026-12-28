import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Cloud,
  Copy,
  ExternalLink,
  HelpCircle,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import { ALL_INDICATORS, INDICATOR_MAP, STANDARDS, STANDARDS_SOURCE_INFO } from '../data/standards';
import { EVIDENCE_BANK } from '../data/evidenceBank';
import { JU_EVIDENCE_SELECTION_RULES, JU_PHOTO_EXAMPLES } from '../data/juPhotoExamples';
import {
  ASSESSMENT_RUBRIC,
  GENERAL_RUBRIC_LEVELS,
  RUBRIC_REFLECTION_QUESTIONS,
  RUBRIC_SOURCE_INFO,
} from '../data/assessmentRubric';
import {
  BankEvidenceIdea,
  EVIDENCE_TYPE_LABELS,
  EXPERIENCE_META,
  EvidenceItem,
  EvidenceType,
  IndicatorRecord,
  MasteryLevel,
  TRACK_META,
  Track,
  UserProfile,
} from '../types';
import {
  ProgressStats,
  StatusFilter,
  checkPrivacyWarning,
  filterIndicators,
  getMasteryDisplay,
  validateEvidenceLink,
} from '../utils/portfolio';
import { loadGuideDismissed, saveGuideDismissed } from '../utils/storage';

interface StandardsViewProps {
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  stats: ProgressStats;
  selectedCode: string;
  cloudSynced?: boolean;
  onSelectCode: (code: string) => void;
  onSetMastery: (code: string, mastery: MasteryLevel) => void;
  onAddEvidenceForCode: (code: string, suggestion?: BankEvidenceIdea) => void;
  onEditEvidence: (item: EvidenceItem) => void;
  onDeleteEvidence: (indicatorCode: string, evidenceId: string) => void;
  onOpenSettings: () => void;
}

export const StandardsView: React.FC<StandardsViewProps> = ({
  profile,
  records,
  stats,
  selectedCode,
  cloudSynced = false,
  onSelectCode,
  onSetMastery,
  onAddEvidenceForCode,
  onEditEvidence,
  onDeleteEvidence,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [standardFilter, setStandardFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => loadGuideDismissed());
  const copyTimerRef = useRef<number | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);

  const handleToggleGuide = (dismiss: boolean) => {
    setGuideDismissed(dismiss);
    saveGuideDismissed(dismiss);
  };

  const handleSelectIndicator = (code: string) => {
    onSelectCode(code);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleBackToList = () => {
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const filteredIndicators = useMemo(
    () => filterIndicators(ALL_INDICATORS, records, query, standardFilter, statusFilter),
    [records, query, standardFilter, statusFilter]
  );

  const activeIndicator = INDICATOR_MAP[selectedCode] || filteredIndicators[0] || ALL_INDICATORS[0];
  const activeRecord = records[activeIndicator.code] || {
    mastery: MasteryLevel.NONE,
    evidences: [],
  };

  const suggestedIdeas = useMemo(() => {
    const exact = EVIDENCE_BANK.filter(
      (idea) =>
        idea.indicatorCode === activeIndicator.code &&
        idea.tracks.includes(profile.track) &&
        (idea.specialties.includes('all') || idea.specialties.includes(profile.specialty))
    );
    // Prioritize specialty matches first
    return exact.sort((a, b) => {
      const aMatch = a.specialties.includes(profile.specialty) ? 1 : 0;
      const bMatch = b.specialties.includes(profile.specialty) ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [activeIndicator.code, profile.specialty, profile.track]);

  const trackMeta = TRACK_META[profile.track];
  const alertsTotal = stats.linkIssuesCount + stats.privacyWarningsCount;

  const resetFilters = () => {
    setQuery('');
    setStandardFilter('all');
    setStatusFilter('all');
  };

  const handleCopyIndicatorCard = async () => {
    const masteryLabel = getMasteryDisplay(activeRecord.mastery, profile.track).label;
    const lines: string[] = [
      `المعيار (${activeIndicator.code}): ${activeIndicator.text}`,
      `المجال: ${activeIndicator.standardTitle} · ${activeIndicator.subStandardTitle}`,
      `المقصود من المعيار: ${activeIndicator.whatAssessorLooksFor}`,
    ];

    if (activeRecord.mastery !== MasteryLevel.NONE) {
      lines.push(`التقييم الذاتي: ${masteryLabel}`);
    }

    if (activeRecord.evidences.length === 0) {
      lines.push(
        '',
        'الأدلة والشرح: (أرفق رابط الدليل هنا واكتب كيف يعكس هذا الدليل تحقيق المؤشر بممارسة تربوية حقيقية).'
      );
    } else {
      lines.push('', `الأدلة الموثّقة (${activeRecord.evidences.length}):`);
      activeRecord.evidences.forEach((ev, idx) => {
        const expLabel = EXPERIENCE_META[ev.experience].shortLabel;
        lines.push(`${idx + 1}. ${ev.title} (${expLabel} · ${EVIDENCE_TYPE_LABELS[ev.type]})`);
        lines.push(`   كيف يعكس الدليل المعيار: ${ev.reflection}`);
        lines.push(
          `   رابط الدليل: ${ev.link ? ev.link : '(أضف رابط Google Drive / OneDrive / Sway بصلاحية مشاهد)'}`
        );
      });
    }

    const textToCopy = lines.join('\n');
    let copied = false;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedCode(activeIndicator.code);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedCode(null);
      }, 2200);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Workspace context strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-hairline pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            خريطة معايير المعلمين وأدلتها
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            <span>{trackMeta.label}</span>
            <span className="mx-2 text-border-strong" aria-hidden="true">·</span>
            <span>{profile.specialty}</span>
            <span className="mx-2 text-border-strong" aria-hidden="true">·</span>
            <span>{profile.institution}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {guideDismissed ? (
            <button
              type="button"
              onClick={() => handleToggleGuide(false)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-hairline bg-surface px-3.5 py-2 text-xs font-medium text-accent transition-colors hover:border-border-strong cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>كيف أستخدم المنصة؟</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-hairline bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink cursor-pointer"
          >
            {cloudSynced ? (
              <Cloud className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            ) : (
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{cloudSynced ? 'تعديل المسار · متزامن' : 'تعديل المسار والبيانات'}</span>
          </button>
        </div>
      </div>

      {/* First-time 3-step quick guide */}
      {!guideDismissed ? (
        <section
          aria-label="دليل سريع في 3 خطوات"
          className="mt-5 rounded-xl border border-accent/25 bg-accent-soft/70 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink sm:text-base">
              ابدأ من هنا: طريقة الاستخدام في 3 خطوات بسيطة
            </h2>
            <button
              type="button"
              onClick={() => handleToggleGuide(true)}
              className="shrink-0 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
            >
              فهمت، إخفاء الشرح
            </button>
          </div>
          <ol className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs leading-relaxed">
            <li className="rounded-lg bg-surface p-3 border border-border-hairline">
              <strong className="block text-accent">1. اختر مؤشراً من القائمة</strong>
              <span className="mt-0.5 block text-ink-secondary">
                اضغط أي مؤشر (مثل <bdi dir="ltr" className="font-mono">2.4.2</bdi>) لتشاهد معناه وفكرة دليل جاهزة لتخصصك.
              </span>
            </li>
            <li className="rounded-lg bg-surface p-3 border border-border-hairline">
              <strong className="block text-accent">2. اضغط «+ إضافة دليل»</strong>
              <span className="mt-0.5 block text-ink-secondary">
                اكتب عنوان عملك وضع رابط Google Drive أو OneDrive وسطراً يوضح أثره على الطلبة.
              </span>
            </li>
            <li className="rounded-lg bg-surface p-3 border border-border-hairline">
              <strong className="block text-accent">3. انسخ أو صدّر جاهزاً</strong>
              <span className="mt-0.5 block text-ink-secondary">
                اضغط «نسخ البطاقة» للصق في Word أو Sway، أو افتح «البيان الختامي» لتنزيل ملف Word ملوّن.
              </span>
            </li>
          </ol>
        </section>
      ) : null}

      {/* Clean full-width single-elevation progress summary */}
      <section
        aria-label="ملخص تغطية المعايير"
        className="mt-5 grid grid-cols-2 rounded-xl border border-border-hairline bg-surface lg:grid-cols-4"
      >
        <div className="border-l border-border-hairline p-4 sm:p-5">
          <div className="text-xs font-medium text-ink-muted">المؤشرات المغطّاة</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-ink tabular-nums">
              {stats.coveredIndicators}
            </span>
            <span className="text-sm text-ink-muted tabular-nums">
              من {stats.totalIndicators} ({stats.percentCovered}%)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full bg-accent transition-transform duration-300"
              style={{ width: `${stats.percentCovered}%` }}
            />
          </div>
        </div>

        <div className="border-border-hairline p-4 sm:p-5 lg:border-l">
          <div className="text-xs font-medium text-ink-muted">مؤشرات ينقصها دليل</div>
          <div className="mt-1 text-2xl font-bold text-ink tabular-nums">
            {stats.missingIndicators}
          </div>
          <p className="mt-2 text-xs text-ink-secondary">
            {stats.missingIndicators === 0
              ? 'ممتاز: غطّيت كل المؤشرات.'
              : 'اضغط «ناقص فقط» للتركيز عليها.'}
          </p>
        </div>

        <div className="border-t border-l border-border-hairline p-4 sm:p-5 lg:border-t-0">
          <div className="text-xs font-medium text-ink-muted">إجمالي الأدلة الموثّقة</div>
          <div className="mt-1 text-2xl font-bold text-ink tabular-nums">
            {stats.totalEvidences}
          </div>
          <p className="mt-2 text-xs text-ink-secondary tabular-nums">
            {getMasteryDisplay(MasteryLevel.EXCEEDING, profile.track).shortLabel}{' '}
            {stats.masteryCounts[MasteryLevel.EXCEEDING]} ·{' '}
            {getMasteryDisplay(MasteryLevel.WORKING_AT, profile.track).shortLabel}{' '}
            {stats.masteryCounts[MasteryLevel.WORKING_AT]} ·{' '}
            {getMasteryDisplay(MasteryLevel.WORKING_TOWARDS, profile.track).shortLabel}{' '}
            {stats.masteryCounts[MasteryLevel.WORKING_TOWARDS]}
          </p>
        </div>

        <div className="border-t border-border-hairline p-4 sm:p-5 lg:border-t-0">
          <div className="text-xs font-medium text-ink-muted">مراجعة الروابط والخصوصية</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                alertsTotal > 0 ? 'text-warn' : 'text-ok'
              }`}
            >
              {alertsTotal}
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              {alertsTotal === 0 ? 'جاهز وسليم' : 'ملاحظات للمراجعة'}
            </span>
          </div>
          <p className="mt-2 text-xs text-ink-secondary tabular-nums">
            روابط ناقصة/خاطئة {stats.linkIssuesCount} · خصوصية {stats.privacyWarningsCount}
          </p>
        </div>
      </section>

      <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
        {profile.track === Track.PRE_SERVICE ? (
          <>
            وفق الدليل الإرشادي لأداة التقييم الذاتي (الجامعات الرسمية 2026/2027): الأداة للتعلم والتوثيق والتأمل وليست لوضع العلامات — تُظهر نسبة إنجازك فقط (38 مؤشراً للتخصصات التدريسية، و37 مؤشراً لتخصص الإرشاد). في الخبرة الأولى (الأصفر / مبتدئ) يطلب عدد من المشرفين البدء بتظليل وتوثيق قرابة 12 مؤشراً فقط ثم التوسع تدريجياً في الخبرات التالية.
          </>
        ) : (
          <>
            وفق دليل الدبلوم المهني في أكاديمية الملكة رانيا لتدريب المعلمين (QRTA): الأداة للتوثيق والتأمل والتطور المهني وليست لوضع العلامات. يُظلَّل الإنجاز بالأصفر للخبرة الأولى والأزرق للخبرة الثانية، مع خانة لملاحظات مدرس المعلمين وأخرى للصديق الناقد.
          </>
        )}
      </p>

      {/* Main Two-Zone Workspace */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
        {/* Start Zone: Searchable Indicators List */}
        <section
          ref={listRef}
          aria-label="قائمة المؤشرات الرسمية"
          className="min-w-0 scroll-mt-28"
        >
          {/* Filters Toolbar */}
          <div className="space-y-3 rounded-xl border border-border-hairline bg-surface p-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="ابحث في المؤشرات والأدلة"
                placeholder="ابحث بالرقم أو الكلمة (مثال: 2.4.2 أو التمايز أو المنهاج)..."
                className="w-full rounded-lg border border-border-strong bg-canvas py-2.5 pr-9 pl-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Standard Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-subtle p-1">
                <button
                  type="button"
                  onClick={() => setStandardFilter('all')}
                  className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    standardFilter === 'all'
                      ? 'bg-surface text-ink font-semibold shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  الكل ({stats.totalIndicators})
                </button>
                {STANDARDS.map((std) => {
                  const st = stats.byStandard.find((s) => s.id === std.id);
                  const active = standardFilter === std.id;
                  return (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => setStandardFilter(std.id)}
                      className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-surface text-accent font-semibold shadow-xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      م{std.id} ({st?.covered ?? 0}/{st?.total ?? 0})
                    </button>
                  );
                })}
              </div>

              {/* Coverage filter */}
              <div className="flex items-center gap-1 rounded-lg bg-subtle p-1">
                {(
                  [
                    ['all', 'الكل'],
                    ['missing', 'ناقص فقط'],
                    ['covered', 'مغطّى'],
                  ] as Array<[StatusFilter, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      statusFilter === val
                        ? 'bg-surface text-ink font-semibold shadow-xs'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-3 px-1 text-xs font-medium text-ink-secondary lg:hidden">
            اضغط أي مؤشر لفتح معناه وأمثلة أدلة جاهزة وإضافة دليلك مباشرة:
          </p>

          {/* Indicators List */}
          <div className="mt-2 overflow-hidden rounded-xl border border-border-hairline bg-surface lg:mt-4">
            {filteredIndicators.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-semibold text-ink">لا توجد مؤشرات مطابقة لبحثك</p>
                <p className="mt-1 text-xs text-ink-secondary">
                  جرّب كلمة بحث أخرى أو أعد ضبط الفلاتر لعرض جميع المؤشرات.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-lg border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
                >
                  عرض جميع المؤشرات
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-border-hairline" data-testid="indicators-list">
                {filteredIndicators.map((ind) => {
                  const rec = records[ind.code];
                  const count = rec?.evidences.length ?? 0;
                  const mastery = rec?.mastery ?? MasteryLevel.NONE;
                  const effectiveMastery =
                    count > 0 && mastery === MasteryLevel.NONE
                      ? MasteryLevel.WORKING_TOWARDS
                      : mastery;
                  const isSelected = activeIndicator.code === ind.code;

                  const latestExp = rec?.evidences[rec.evidences.length - 1]?.experience;

                  return (
                    <li key={ind.code}>
                      <button
                        type="button"
                        onClick={() => handleSelectIndicator(ind.code)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full px-4 py-3.5 text-right transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-accent-soft/75'
                            : 'bg-surface hover:bg-canvas'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                              <span
                                className={`font-mono font-semibold tabular-nums ${
                                  isSelected ? 'text-accent' : 'text-ink'
                                }`}
                              >
                                {ind.code}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{ind.subStandardTitle}</span>
                              {latestExp ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className={`font-medium ${EXPERIENCE_META[latestExp].colorClass}`}>
                                    {EXPERIENCE_META[latestExp].shortLabel}
                                  </span>
                                </>
                              ) : null}
                            </div>
                            <p className="mt-1 text-sm font-medium leading-relaxed text-ink">
                              {ind.text}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 text-left text-xs">
                            <div>
                              <div
                                className={`font-semibold whitespace-nowrap ${getMasteryDisplay(effectiveMastery, profile.track).textClass}`}
                              >
                                {count > 0
                                  ? getMasteryDisplay(effectiveMastery, profile.track).shortLabel
                                  : 'ناقص'}
                              </div>
                              <div className="mt-0.5 whitespace-nowrap text-ink-muted tabular-nums">
                                {count === 0 ? 'بلا أدلة' : `${count} ${count === 1 ? 'دليل' : 'أدلة'}`}
                              </div>
                            </div>
                            <ChevronLeft className="h-4 w-4 shrink-0 text-ink-muted lg:hidden" aria-hidden="true" />
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* End Zone: Sticky Active Indicator Detail Panel */}
        <aside
          ref={detailRef}
          aria-label={`تفاصيل المؤشر ${activeIndicator.code}`}
          className="scroll-mt-28 lg:sticky lg:top-20 rounded-xl border border-border-hairline bg-surface p-5"
        >
          <button
            type="button"
            onClick={handleBackToList}
            className="mb-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-accent transition-colors hover:bg-subtle lg:hidden cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>العودة لقائمة المؤشرات</span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <div className="min-w-0">
              <span className="font-mono font-semibold text-accent tabular-nums">
                {activeIndicator.code}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{activeIndicator.standardTitle}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{activeIndicator.subStandardTitle}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyIndicatorCard}
              title="ينسخ رقم المعيار + نصه الرسمي + شرح الأدلة والروابط جاهزاً للصق في Word أو Sway أو Google Sites"
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                copiedCode === activeIndicator.code
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
              }`}
            >
              {copiedCode === activeIndicator.code ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>نسخ البطاقة</span>
                </>
              )}
            </button>
          </div>

          <h2 className="mt-2.5 text-lg font-bold leading-snug text-ink">
            {activeIndicator.text}
          </h2>

          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink">ماذا يبحث عنه المقيّم؟ </span>
            {activeIndicator.whatAssessorLooksFor}
          </p>

          {/* Official 3-level rubric (QRTA Professional Assessment Tool) */}
          {(() => {
            const rubric = ASSESSMENT_RUBRIC[activeIndicator.code];
            return (
              <details className="mt-4 rounded-lg border border-border-hairline bg-canvas p-3 group">
                <summary className="flex items-center justify-between gap-2 text-xs font-bold text-ink cursor-pointer list-none">
                  <span>
                    سلّم التقييم الرسمي (مبتدئ / متمكن / خبير)
                    {rubric ? '' : ' — بدون بند مستقل'}
                  </span>
                  <span className="text-[11px] font-medium text-accent group-open:hidden">عرض</span>
                  <span className="hidden text-[11px] font-medium text-ink-muted group-open:inline">إخفاء</span>
                </summary>

                {rubric ? (
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed">
                    <div className="rounded-md bg-surface px-2.5 py-2 border border-border-hairline">
                      <span className="font-bold text-exp-1">مبتدئ: </span>
                      <span className="text-ink-secondary">{rubric.beginner}</span>
                    </div>
                    <div className="rounded-md bg-surface px-2.5 py-2 border border-border-hairline">
                      <span className="font-bold text-exp-2">متمكن: </span>
                      <span className="text-ink-secondary">{rubric.proficient}</span>
                    </div>
                    <div className="rounded-md bg-surface px-2.5 py-2 border border-border-hairline">
                      <span className="font-bold text-exp-3">خبير: </span>
                      <span className="text-ink-secondary">{rubric.expert}</span>
                    </div>
                    {rubric.mergedWith || rubric.originalToolCode ? (
                      <p className="text-[11px] text-ink-muted">
                        {rubric.mergedWith
                          ? `ملاحظة: يرد هذا المؤشر مدمجاً مع المؤشر ${rubric.mergedWith} في الأداة الرسمية.`
                          : null}
                        {rubric.mergedWith && rubric.originalToolCode ? ' · ' : null}
                        {rubric.originalToolCode
                          ? `يُعرض بالترقيم الرسمي V2.0 (قد يظهر في ملف Word الأصلي معكوساً كـ ${rubric.originalToolCode}).`
                          : null}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-secondary">
                    <p>
                      لا يتضمن ملف أداة تقييم التطور المهني بنداً مستقلاً لهذا المؤشر (أحد 10 مؤشرات غير مفردة في الأداة). قيّم دليلك وفق نص المؤشر الرسمي أعلاه ومستويات الأداة العامة:
                    </p>
                    <ul className="space-y-1 text-[11px]">
                      {GENERAL_RUBRIC_LEVELS.map((lv) => (
                        <li key={lv.key} className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                          <span className="font-bold text-ink">{lv.label}: </span>
                          <span>{lv.summary}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-2.5 border-t border-border-hairline pt-2 text-[11px] text-ink-muted">
                  <span className="font-semibold text-ink-secondary">سؤالا التأمل قبل التسليم: </span>
                  {RUBRIC_REFLECTION_QUESTIONS.join(' — ')}
                </div>
              </details>
            );
          })()}

          {/* Self-assessment Mastery Switcher */}
          <div className="mt-5 border-t border-border-hairline pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                مستوى الإتقان في أداة التقييم الذاتي
              </span>
              <span className={`text-xs font-semibold ${getMasteryDisplay(activeRecord.mastery, profile.track).textClass}`}>
                {getMasteryDisplay(activeRecord.mastery, profile.track).label}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                MasteryLevel.NONE,
                MasteryLevel.WORKING_TOWARDS,
                MasteryLevel.WORKING_AT,
                MasteryLevel.EXCEEDING,
              ].map((lv) => {
                const active = activeRecord.mastery === lv;
                const display = getMasteryDisplay(lv, profile.track);
                return (
                  <button
                    key={lv}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetMastery(activeIndicator.code, lv)}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-accent bg-accent-soft text-accent font-semibold'
                        : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong'
                    }`}
                  >
                    {display.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* User Logged Evidences */}
          <div className="mt-5 border-t border-border-hairline pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-ink">
                أدلتك الموثّقة لهذا المؤشر ({activeRecord.evidences.length})
              </h3>
              <button
                type="button"
                onClick={() => onAddEvidenceForCode(activeIndicator.code)}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeRecord.evidences.length === 0
                    ? 'bg-accent text-white hover:bg-accent-hover'
                    : 'border border-accent text-accent hover:bg-accent-soft'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إضافة دليل</span>
              </button>
            </div>

            {activeRecord.evidences.length === 0 ? (
              <div className="mt-3 rounded-lg bg-canvas p-4 text-sm text-ink-secondary">
                لم توثّق دليلاً لهذا المؤشر بعد. يمكنك اختيار أحد المقترحات العملية أدناه لتعبئة النموذج فوراً وتخصيصه بتجربتك الصفية.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-border-hairline border-y border-border-hairline">
                {activeRecord.evidences.map((ev) => {
                  const linkCheck = validateEvidenceLink(ev.link);
                  const privWarnings = checkPrivacyWarning(
                    `${ev.title} ${ev.reflection} ${ev.mentorFeedback ?? ''}`
                  );
                  return (
                    <article key={ev.id} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            <span className={`font-semibold ${EXPERIENCE_META[ev.experience].colorClass}`}>
                              {EXPERIENCE_META[ev.experience].shortLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{EVIDENCE_TYPE_LABELS[ev.type]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{ev.date}</span>
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-ink">{ev.title}</h4>
                          <div className="mt-0.5 text-ink-muted">
                            <ArtifactCode code={ev.artifactCode} />
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditEvidence(ev)}
                            aria-label={`تعديل الدليل ${ev.title}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvidence(ev.indicatorCode, ev.id)}
                            aria-label={`حذف الدليل ${ev.title}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-danger transition-colors hover:bg-danger-soft cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {ev.reflection}
                      </p>

                      {ev.mentorFeedback ? (
                        <p className="mt-1.5 text-xs text-ink-muted">
                          <span className="font-semibold text-ink-secondary">ملاحظات الموجه / الصديق الناقد: </span>
                          {ev.mentorFeedback}
                        </p>
                      ) : null}

                      {/* Link status & Privacy status (text + icon, never color alone) */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        {ev.link ? (
                          <a
                            href={ev.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 font-medium hover:underline ${
                              linkCheck.status === 'ok'
                                ? 'text-ok'
                                : linkCheck.status === 'warning'
                                  ? 'text-warn'
                                  : 'text-danger'
                            }`}
                          >
                            {linkCheck.status === 'ok' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {linkCheck.status === 'ok'
                                ? 'رابط سحابي صالح'
                                : linkCheck.status === 'warning'
                                  ? 'تحقق من صلاحية الفتح'
                                  : 'رابط غير صالح'}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-warn">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>لم يُضَف رابط الملف بعد</span>
                          </span>
                        )}

                        {privWarnings.length > 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-warn">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>تنبيه خصوصية: راجع الأسماء أو الأرقام</span>
                          </span>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Suggested Jordanian classroom evidence ideas */}
          <div className="mt-5 border-t border-border-hairline pt-4">
            <h3 className="text-sm font-bold text-ink">
              أمثلة أدلة عملية مقترحة ({profile.specialty})
            </h3>
            <ul className="mt-3 divide-y divide-border-hairline">
              {suggestedIdeas.map((idea) => (
                <li key={idea.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs text-ink-muted">
                        <span>{EVIDENCE_TYPE_LABELS[idea.type]}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>
                          {idea.specialties.includes(profile.specialty)
                            ? `مخصص لـ ${profile.specialty}`
                            : 'مناسب لكل التخصصات'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-ink">{idea.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                        {idea.description}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        الخصوصية: {idea.privacyTip}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddEvidenceForCode(activeIndicator.code, idea)}
                      className="shrink-0 whitespace-nowrap rounded-lg border border-accent px-2.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft cursor-pointer"
                    >
                      استخدم
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* JU Self-Assessment Photo & Document Examples (per indicator) */}
          {(JU_PHOTO_EXAMPLES[activeIndicator.code]?.length ?? 0) > 0 ? (
            <details className="mt-5 border-t border-border-hairline pt-4 group">
              <summary className="flex items-center justify-between gap-2 text-sm font-bold text-ink cursor-pointer list-none">
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>
                    أمثلة صور ووثائق ({JU_PHOTO_EXAMPLES[activeIndicator.code].length}) · دليل الجامعة الأردنية
                  </span>
                </span>
                <span className="text-[11px] font-medium text-accent group-open:hidden">عرض</span>
                <span className="hidden text-[11px] font-medium text-ink-muted group-open:inline">إخفاء</span>
              </summary>
              <ul className="mt-3 space-y-2">
                {JU_PHOTO_EXAMPLES[activeIndicator.code].map((example, idx) => (
                  <li
                    key={`${activeIndicator.code}-ju-${idx}`}
                    className="flex items-start justify-between gap-2.5 rounded-lg bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-secondary"
                  >
                    <span>{example}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onAddEvidenceForCode(activeIndicator.code, {
                          id: `ju-${activeIndicator.code}-${idx}`,
                          indicatorCode: activeIndicator.code,
                          title: example
                            .replace(/^صورة\s+لل/, 'ال')
                            .replace(/^صورة\s+ل/, '')
                            .replace(/\.$/, '')
                            .slice(0, 90),
                          description: example,
                          type: EvidenceType.DOCUMENT,
                          specialties: ['all'],
                          tracks: [profile.track],
                          recommendedExperience: 1,
                          privacyTip: 'أخفِ وجوه الطلبة وأسماءهم قبل الرفع.',
                        })
                      }
                      className="shrink-0 whitespace-nowrap font-semibold text-accent hover:underline cursor-pointer"
                    >
                      استخدم
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 rounded-lg border border-border-hairline bg-surface p-3">
                <p className="text-[11px] font-bold text-ink">ملاحظات مهمة عند اختيار الصور والأدلة:</p>
                <ul className="mt-1.5 list-disc space-y-1 ps-4 text-[11px] leading-relaxed text-ink-muted">
                  {JU_EVIDENCE_SELECTION_RULES.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            </details>
          ) : null}
        </aside>
      </div>

      <p className="mt-6 text-center text-xs leading-relaxed text-ink-muted">
        تطابق نصوص المعايير والمؤشرات الـ38 الوثيقة الرسمية الصادرة عن {STANDARDS_SOURCE_INFO.issuer}{' '}
        <span dir="ltr" className="font-mono text-[11px]">{STANDARDS_SOURCE_INFO.code}</span>
        {' '}وواصفات المستويات (26 بنداً رسمياً) وفق{' '}
        <span dir="ltr" className="font-mono text-[11px]">{RUBRIC_SOURCE_INFO.code}</span>.
        {' '}قد تختلف قوالب التسليم اختلافاً طفيفاً بين الجامعات الرسمية والأكاديمية، لذا راجع نموذج بوابة مساقك قبل التسليم النهائي.
      </p>
    </div>
  );
};
