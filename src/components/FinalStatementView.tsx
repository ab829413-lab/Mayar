import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import { ALL_INDICATORS } from '../data/standards';
import { PORTFOLIO_COMMON_PITFALLS } from '../data/assessmentRubric';
import {
  EVIDENCE_TYPE_LABELS,
  EXPERIENCE_META,
  IndicatorRecord,
  MASTERY_META,
  TRACK_META,
  UserProfile,
} from '../types';
import {
  ProgressStats,
  buildFinalStatementRows,
  generateCsvReport,
  generateWordHtmlReport,
} from '../utils/portfolio';
import { triggerFileDownload } from '../utils/storage';

type StatementTab = 'preview' | 'review' | 'export';

interface FinalStatementViewProps {
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  stats: ProgressStats;
  isActivated?: boolean;
  onRequireActivation?: (reason: string) => void;
  onJumpToIndicator: (code: string) => void;
  onNotify: (msg: string) => void;
  onBackToProfile?: () => void;
}

export const FinalStatementView: React.FC<FinalStatementViewProps> = ({
  profile,
  records,
  stats,
  isActivated = true,
  onRequireActivation,
  onJumpToIndicator,
  onNotify,
  onBackToProfile,
}) => {
  const [onlyCovered, setOnlyCovered] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<StatementTab>('preview');

  const ensureActivated = (): boolean => {
    if (isActivated || !onRequireActivation) return true;
    onRequireActivation(
      'تصدير وطباعة البيان الختامي الكامل متاح في النسخة المفعّلة (دفعة واحدة بدون اشتراك).'
    );
    return false;
  };

  const allRows = useMemo(
    () => buildFinalStatementRows(ALL_INDICATORS, records, profile.track),
    [records, profile.track]
  );

  const rows = useMemo(
    () => (onlyCovered ? allRows.filter((r) => r.evidenceCount > 0) : allRows),
    [allRows, onlyCovered]
  );

  const experiencesUsed = useMemo(() => {
    const used = new Set<number>();
    for (const rec of Object.values(records)) {
      for (const ev of rec.evidences) {
        used.add(ev.experience);
      }
    }
    return used.size;
  }, [records]);

  const reviewWarnings = stats.linkIssuesCount + stats.privacyWarningsCount;

  const handleExportWord = () => {
    if (!ensureActivated()) return;
    const html = generateWordHtmlReport(profile, allRows, stats);
    const filename = `البيان-الختامي-${(profile.name || 'المعلم').replace(/\s+/g, '-')}.doc`;
    triggerFileDownload(filename, html, 'application/msword;charset=utf-8');
    onNotify('تم تنزيل البيان الختامي بصيغة Word (.doc).');
  };

  const handleExportCsv = () => {
    if (!ensureActivated()) return;
    const csv = generateCsvReport(allRows);
    const filename = `جدول-معايير-المعلمين-${(profile.name || 'المعلم').replace(/\s+/g, '-')}.csv`;
    triggerFileDownload(filename, csv, 'text/csv;charset=utf-8');
    onNotify('تم تنزيل الجدول بصيغة CSV متوافقة مع Excel العربي.');
  };

  const handleCopyText = async () => {
    if (!ensureActivated()) return;
    const text = allRows
      .filter((r) => r.evidenceCount > 0)
      .map(
        (r) =>
          `${r.indicatorCode} | ${r.masteryLabel} | ${r.artifactCodes} | ${r.reflectionSummary || '—'}`
      )
      .join('\n');

    if (!text) {
      onNotify('أضف دليلاً واحداً على الأقل قبل نسخ الجدول.');
      return;
    }

    const header = 'الرمز | المستوى | رموز الأدلة | التعليق التأملي\n';
    try {
      await navigator.clipboard.writeText(header + text);
      onNotify('تم نسخ ملخص البيان الختامي إلى الحافظة.');
    } catch {
      onNotify('تعذر النسخ التلقائي؛ يمكنك التصدير كملف Word أو CSV.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
      {onBackToProfile ? (
        <button
          type="button"
          onClick={onBackToProfile}
          className="no-print mb-3 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-bold text-accent md:hidden cursor-pointer"
        >
          <span>← العودة إلى ملفي</span>
        </button>
      ) : null}

      {/* Header */}
      <div className="no-print border-b border-border-hairline pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
          البيان الختامي
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
          بيان تنظيمي مقترح يربط كل مؤشر بشواهدك وروابطك وتأملك جاهزاً للتصدير أو الطباعة.
        </p>

        {/* Summary Card before Export */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <div className="text-xs text-ink-muted">الشواهد</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-ink">
              {stats.totalEvidences}
            </div>
          </div>
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <div className="text-xs text-ink-muted">مؤشرات وُثّقت لها شواهد</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-accent">
              {stats.coveredIndicators} من {stats.totalIndicators}
            </div>
          </div>
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <div className="text-xs text-ink-muted">الخبرات المستخدمة</div>
            <div className="mt-0.5 text-xl font-bold tabular-nums text-ink">
              {experiencesUsed}
            </div>
          </div>
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <div className="text-xs text-ink-muted">ملاحظات للمراجعة</div>
            <div
              className={`mt-0.5 text-xl font-bold tabular-nums ${
                reviewWarnings > 0 ? 'text-warn' : 'text-ok'
              }`}
            >
              {reviewWarnings}
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          نسبة التوثيق تعكس وجود شواهد مسجّلة فقط ولا تعني تحقق الإتقان أو جودة الأداء أو قبول المشرف؛ يُحفظ مستوى الإتقان كتقييم ذاتي مستقل تختاره بنفسك.
        </p>
      </div>

      {/* 3 Clean Tabs */}
      <div
        role="tablist"
        aria-label="أقسام البيان الختامي"
        className="no-print mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-border-hairline bg-subtle p-1"
      >
        {(
          [
            ['preview', 'معاينة البيان'],
            ['review', 'مراجعة البيانات'],
            ['export', 'تصدير أو طباعة'],
          ] as Array<[StatementTab, string]>
        ).map(([id, label]) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveSubTab(id)}
              className={`min-h-[44px] rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm cursor-pointer ${
                active
                  ? 'border border-border-hairline bg-surface font-bold text-accent shadow-xs'
                  : 'border border-transparent text-ink-secondary hover:text-ink'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Immediate Export Panel when Export Tab is Active */}
      {activeSubTab === 'export' ? (
        <section
          aria-label="خيارات تصدير وطباعة البيان الختامي"
          className="no-print mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            onClick={handleExportWord}
            className="flex min-h-[72px] w-full flex-col items-start justify-center rounded-xl bg-accent px-5 py-3.5 text-right text-white transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold">
              <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>تصدير Word (.doc)</span>
            </span>
            <span className="mt-1 text-xs opacity-90">
              مناسب للتعديل والطباعة والإرفاق في مجلد البيان الختامي.
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex min-h-[72px] w-full flex-col items-start justify-center rounded-xl border border-border-strong bg-surface px-5 py-3.5 text-right text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold">
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span>تصدير Excel (CSV)</span>
            </span>
            <span className="mt-1 text-xs text-ink-secondary">
              جدول منظم متوافق مع Microsoft Excel العربي.
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!ensureActivated()) return;
              window.print();
            }}
            className="flex min-h-[72px] w-full flex-col items-start justify-center rounded-xl border border-border-strong bg-surface px-5 py-3.5 text-right text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold">
              <Printer className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span>طباعة / حفظ PDF</span>
            </span>
            <span className="mt-1 text-xs text-ink-secondary">
              يطبع البيان مباشرة أو يحفظه كملف PDF من متصفحك.
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyText}
            className="flex min-h-[72px] w-full flex-col items-start justify-center rounded-xl border border-border-strong bg-surface px-5 py-3.5 text-right text-ink transition-colors hover:bg-canvas cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold">
              <Copy className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span>نسخ الملخص كنص</span>
            </span>
            <span className="mt-1 text-xs text-ink-secondary">
              ينسخ قائمة الشواهد المغطّاة للصق السريع في Word أو Sway.
            </span>
          </button>
        </section>
      ) : null}

      {/* Print-only Cover Info */}
      <div className="hidden print-only mb-4 border-b border-border-strong pb-3">
        <h1 className="text-xl font-bold text-ink">بيان تنظيمي مقترح بتحقق معايير المعلمين</h1>
        <p className="mt-1 text-xs text-ink-secondary">
          الاسم: {profile.name || '—'} · المسار: {TRACK_META[profile.track].label} · التخصص:{' '}
          {profile.specialty} · الجهة: {profile.institution}
        </p>
        <p className="mt-1 text-xs text-ink-secondary">
          المؤشرات التي وُثّقت لها شواهد: {stats.coveredIndicators} من {stats.totalIndicators} مؤشرًا ({stats.percentCovered}%) · إجمالي الأدلة: {stats.totalEvidences}
        </p>
      </div>

      {/* Filter & Summary Row (Preview tab or print) */}
      <div
        className={`${
          activeSubTab === 'preview' ? 'flex' : 'hidden print-only'
        } no-print mt-5 flex-wrap items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-1 rounded-lg bg-subtle p-1">
          <button
            type="button"
            onClick={() => setOnlyCovered(false)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              !onlyCovered
                ? 'bg-surface text-ink font-bold shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            كل المؤشرات ({stats.totalIndicators})
          </button>
          <button
            type="button"
            onClick={() => setOnlyCovered(true)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              onlyCovered
                ? 'bg-surface text-accent font-bold shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            المغطّاة فقط ({stats.coveredIndicators})
          </button>
        </div>

        <p className="text-xs text-ink-muted tabular-nums">
          {profile.name || 'المعلم'} · {profile.specialty} · التغطية {stats.percentCovered}%
        </p>
      </div>

      {/* Official Table (Preview tab & Print) */}
      <div
        className={`print-table-wrap mt-4 overflow-x-auto rounded-xl border border-border-hairline bg-surface ${
          activeSubTab === 'preview' ? 'block' : 'hidden print-only'
        }`}
      >
        {rows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">لا توجد مؤشرات مغطّاة بأدلة بعد</p>
            <p className="mt-1 text-xs text-ink-secondary">
              انتقل إلى «خريطة المعايير» أو «بنك الأفكار» وأضف أول شاهد من صفك.
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[780px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-border-hairline bg-canvas text-xs font-semibold text-ink-secondary">
                <th className="w-20 px-4 py-3 whitespace-nowrap">الرمز</th>
                <th className="w-64 px-4 py-3">المؤشر الرسمي</th>
                <th className="w-28 px-4 py-3 whitespace-nowrap">المستوى</th>
                <th className="w-72 px-4 py-3">الأدلة ورموز ملفات OneDrive</th>
                <th className="px-4 py-3">التعليق التأملي القصير</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.map((row) => (
                <tr
                  key={row.indicatorCode}
                  className="align-top transition-colors hover:bg-canvas/60"
                >
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onJumpToIndicator(row.indicatorCode)}
                      className="font-mono text-xs font-semibold text-accent hover:underline cursor-pointer tabular-nums"
                    >
                      {row.indicatorCode}
                    </button>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="text-xs font-medium text-ink leading-relaxed">
                      {row.indicatorText}
                    </div>
                    <div className="mt-1 text-[11px] text-ink-muted">
                      {row.subStandardTitle}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${MASTERY_META[row.mastery].textClass}`}
                    >
                      {row.masteryLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    {row.evidences.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onJumpToIndicator(row.indicatorCode)}
                        className="no-print text-xs font-medium text-ink-muted hover:text-accent hover:underline cursor-pointer"
                      >
                        + أضف دليلاً من خريطة المعايير
                      </button>
                    ) : (
                      <div className="space-y-2.5">
                        {row.evidences.map((ev) => (
                          <div key={ev.id} className="text-xs">
                            <div className="font-semibold text-ink">{ev.title}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                              <ArtifactCode code={ev.artifactCode} className="text-[11px]" />
                              <span aria-hidden="true">·</span>
                              <span>{EVIDENCE_TYPE_LABELS[ev.type]}</span>
                              <span aria-hidden="true">·</span>
                              <span className={EXPERIENCE_META[ev.experience].colorClass}>
                                {EXPERIENCE_META[ev.experience].shortLabel}
                              </span>
                            </div>
                            {ev.link ? (
                              <a
                                href={ev.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="no-print mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                              >
                                <span>فتح الرابط</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-ink-secondary">
                    {row.reflectionSummary || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Bottom tip (Export tab) */}
      {activeSubTab === 'export' ? (
        <div className="no-print mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-hairline bg-surface p-4 text-xs text-ink-secondary">
          <p className="max-w-3xl leading-relaxed">
            نصيحة قبل التسليم: ملف Word المُصدَّر يحتوي على <span className="font-semibold text-ink">روابط تشعبية قابلة للنقر مباشرة</span> نحو أدلتك على OneDrive / Drive؛ أرفقه في مجلد <span className="font-semibold text-ink">00_الغلاف_والبيان_الختامي</span> وتأكد من اختبار الروابط من نافذة تصفح خفي قبل الإرسال.
          </p>
          <button
            type="button"
            onClick={handleExportWord}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 font-semibold text-accent hover:underline cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تنزيل نسخة Word الآن</span>
          </button>
        </div>
      ) : null}

      {/* Compact pre-submission quality check (Review tab) */}
      {activeSubTab === 'review' ? (
        <>
          <section
            aria-label="فحص جاهزية الأدلة قبل التسليم"
            className="no-print mt-4 rounded-xl border border-border-hairline bg-surface p-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">فحص سريع قبل تسليم ملف الإنجاز</h2>
              <span className={stats.linkIssuesCount > 0 ? 'font-semibold text-warn' : 'font-semibold text-ok'}>
                {stats.linkIssuesCount > 0
                  ? `يوجد ${stats.linkIssuesCount} دليل بدون صيغة رابط سحابي مكتملة`
                  : 'كل الروابط المضافة بصيغة صحيحة (اختبرها في نافذة متخفية للتأكد من صلاحية الفتح)'}
              </span>
            </div>
            <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3 text-ink-secondary">
              {stats.byStandard.map((st) => (
                <li key={st.id} className="rounded-lg bg-canvas px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{st.shortTitle}</span>
                  <span className="tabular-nums text-ink-muted">
                    {st.covered} من {st.total} لها شواهد
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 border-t border-border-hairline pt-2.5">
              <p className="text-[11px] font-semibold text-ink-secondary">أخطاء شائعة تجنّبها عند تعبئة الأداة:</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-4 text-[11px] leading-relaxed text-ink-muted">
                {PORTFOLIO_COMMON_PITFALLS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Suggested narrative structure & official exit form notes */}
          <section
            aria-label="دليل البيان النهائي وجلسة الإرشاد الختامية"
            className="no-print mt-4 rounded-xl border border-border-hairline bg-surface p-5 text-xs"
          >
            <h2 className="text-sm font-bold text-ink">
              مطلوب منك بيان نهائي سردي؟ (تأكد من عدد الكلمات المطلوب مع مدرس المعلمين أو مشرفك)
            </h2>
        <p className="mt-1 leading-relaxed text-ink-secondary">
          في نموذج الجلسة الإرشادية الختامي (<bdi dir="ltr" className="font-mono text-[11px] break-all">12-8-2021_Final_Evaluation_School_Experience_AR_V1.0_Final</bdi>) لا يوجد روبرك رسمي منشور أو عدد كلمات ثابت للبيان النهائي، بل يُقيَّم بحالة عامة من ثلاث:
          {' '}
          <span className="font-semibold text-ink">كامل وبمستوى مرضٍ</span> ·{' '}
          <span className="font-semibold text-ink">غير مرضٍ</span> ·{' '}
          <span className="font-semibold text-ink">لم يُقدَّم</span>،
          {' '}وإلى جانبه تقييم التقدم لكل معيار (<span className="font-semibold text-ink">أحمر: بطيء</span> · <span className="font-semibold text-ink">برتقالي: ثابت</span> · <span className="font-semibold text-ink">أخضر: جيد / متميز</span>) مع جملتين على الأقل لنقاط القوة، وجوانب التطور، وهدف أو هدفين.
        </p>

        <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-ink-secondary">
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">1. مدخل وسياق المدرسة:</span> من أنا وما سياق مدرستي وكيف بدأت الرحلة؟
          </li>
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">2. فلسفتي في التعليم:</span> رؤيتي للتعلم ودور المعلم وربطها بمواقف صفية.
          </li>
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">3. الربط بالمعايير الثلاثة:</span> أبرز ما تعلمته في المعرفة والممارسة والأخلاقيات بدليل لكل منها.
          </li>
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">4. موقف غيّر ممارستي:</span> قرار صفي مبني على دليل وتأمل في أثره على الطلبة.
          </li>
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">5. التعليم الدامج والأدوات:</span> كيف دعمت تنوع الطلبة ووظّفت التكنولوجيا بفعالية؟
          </li>
          <li className="rounded-lg bg-canvas px-3 py-2.5">
            <span className="font-semibold text-ink">6. خطتي القادمة:</span> هدفان محددان للتطوير بموعد ومؤشر نجاح واضح.
          </li>
        </ol>

        <details className="mt-3 rounded-lg border border-border-hairline bg-canvas p-3 group">
          <summary className="flex items-center justify-between gap-2 text-xs font-bold text-ink cursor-pointer list-none">
            <span>قائمة مراجعة ذاتية مقترحة + أسئلة للتأكد من مدرس المعلمين (ليست روبرك رسمياً)</span>
            <span className="text-[11px] font-medium text-accent group-open:hidden">عرض</span>
            <span className="hidden text-[11px] font-medium text-ink-muted group-open:inline">إخفاء</span>
          </summary>

          <div className="mt-2.5 space-y-3 text-ink-secondary">
            <div>
              <p className="font-semibold text-ink">3 أسئلة مهمة تأكد منها قبل الكتابة والتسليم:</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-4 leading-relaxed">
                <li>ما التعليمات الرسمية للبيان النهائي (المطلوب، عدد الكلمات، والموعد النهائي)؟</li>
                <li>هل يوجد روبرك تقييم معتمد أو تعريف رسمي لمعنى «مستوى مرضٍ»؟</li>
                <li>هل يُسلَّم كوثيقة مستقلة أم كجزء داخل ملف الإنجاز الإلكتروني؟</li>
              </ul>
            </div>

            <div className="border-t border-border-hairline pt-2.5">
              <p className="font-semibold text-ink">محاور مراجعة ذاتية اختيارية (اجتهاد تنظيمي فقط — لا يُعتمد كعلامة):</p>
              <ul className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">الفلسفة التربوية:</span> رؤية واضحة مرتبطة بمواقف حقيقية من الصف.
                </li>
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">الربط بالمعايير:</span> تغطية المعرفة والممارسة والأخلاقيات بأمثلة محددة.
                </li>
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">الأدلة وأثرها:</span> ربط كل ادعاء رئيس بدليل يبيّن أثره على تعلم الطلبة.
                </li>
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">التأمل والتحليل:</span> تجاوز الوصف إلى تفسير ما تغيّر في ممارستك ولماذا.
                </li>
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">الأهداف المستقبلية:</span> هدفان بإجراءات عملية وموعد ومؤشر نجاح.
                </li>
                <li className="rounded-md bg-surface px-2.5 py-1.5 border border-border-hairline">
                  <span className="font-semibold text-ink">اللغة والتنظيم:</span> صياغة عربية سليمة ومرتبة بأسلوبك الشخصي مع توثيق مصادرك.
                </li>
              </ul>
            </div>
          </div>
        </details>
      </section>
        </>
      ) : null}
    </div>
  );
};
