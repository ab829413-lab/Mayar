import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  Lightbulb,
  Pencil,
  Plus,
  Search,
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

type SimpleFilter = 'all' | 's1' | 's2' | 's3' | 'covered' | 'missing';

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
  onSelectCode,
  onSetMastery,
  onAddEvidenceForCode,
  onEditEvidence,
  onDeleteEvidence,
}) => {
  const [query, setQuery] = useState('');
  const [simpleFilter, setSimpleFilter] = useState<SimpleFilter>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Lock body scroll when full-screen mobile detail drawer is open
  useEffect(() => {
    if (!mobileDetailOpen) return;
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileDetailOpen]);

  const standardFilter: number | 'all' =
    simpleFilter === 's1'
      ? 1
      : simpleFilter === 's2'
        ? 2
        : simpleFilter === 's3'
          ? 3
          : 'all';

  const statusFilter: StatusFilter =
    simpleFilter === 'covered'
      ? 'covered'
      : simpleFilter === 'missing'
        ? 'missing'
        : 'all';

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
    return exact.sort((a, b) => {
      const aMatch = a.specialties.includes(profile.specialty) ? 1 : 0;
      const bMatch = b.specialties.includes(profile.specialty) ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [activeIndicator.code, profile.specialty, profile.track]);

  const openDetailsFor = (code: string) => {
    onSelectCode(code);
    setConfirmDeleteId(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setSimpleFilter('all');
  };

  const handleCopyIndicatorCard = async () => {
    const masteryLabel = getMasteryDisplay(activeRecord.mastery, profile.track).label;
    const lines: string[] = [
      `المعيار (${activeIndicator.code}): ${activeIndicator.text}`,
      `المجال: ${activeIndicator.standardTitle} · ${activeIndicator.subStandardTitle}`,
      `كيف يمكن إثبات تحقق المؤشر؟ ${activeIndicator.whatAssessorLooksFor}`,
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

  const filterOptions: Array<{ id: SimpleFilter; label: string }> = [
    { id: 'all', label: 'كل المؤشرات' },
    { id: 's1', label: 'م1' },
    { id: 's2', label: 'م2' },
    { id: 's3', label: 'م3' },
    { id: 'covered', label: 'لدي شواهد' },
    { id: 'missing', label: 'لم أوثق بعد' },
  ];

  const renderDetailContent = (isMobileModal: boolean) => {
    const rubric = ASSESSMENT_RUBRIC[activeIndicator.code];
    const juExamples = JU_PHOTO_EXAMPLES[activeIndicator.code] || [];

    return (
      <div className="space-y-5">
        {/* Top Meta & Copy */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="min-w-0">
            <bdi dir="ltr" className="font-mono text-sm font-bold text-accent tabular-nums">
              {activeIndicator.code}
            </bdi>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{activeIndicator.standardTitle}</span>
          </div>

          <button
            type="button"
            onClick={handleCopyIndicatorCard}
            title="ينسخ رقم المؤشر + نصه الرسمي + شرح الأدلة والروابط"
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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

        {/* Section 1: Official Text */}
        <section className="rounded-xl border border-border-hairline bg-surface p-4">
          <div className="text-xs font-bold text-accent">النص الرسمي للمؤشر</div>
          <h2 className="mt-1.5 text-base font-bold leading-relaxed text-ink sm:text-lg">
            {activeIndicator.text}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">{activeIndicator.subStandardTitle}</p>
        </section>

        {/* Section 2: Guidance */}
        <section className="rounded-xl border border-border-hairline bg-canvas p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-ink">الشرح الإرشادي</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {profile.track === Track.PRE_SERVICE
                ? 'هذا المؤشر جزء من إطار التقييم الذاتي للتطور المهني. اختر شاهداً حقيقياً من ممارستك الصفية يوضّح تحقق الفكرة، ولا تشعر بالحاجة لتوثيق كل المؤشرات دفعة واحدة في الخبرة الأولى.'
                : 'يستخدم هذا المؤشر لتوثيق تطور ممارستك الصفية الحالية والتأمل فيها مع مدرس المعلمين أو الصديق الناقد، وليس لوضع علامات.'}
            </p>
          </div>
          <div className="border-t border-border-hairline pt-3">
            <h3 className="text-xs font-bold text-ink">كيف يمكن إثبات تحقق المؤشر؟</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              {activeIndicator.whatAssessorLooksFor}
            </p>
          </div>
        </section>

        {/* Primary Add CTA right inside details */}
        {!isMobileModal ? (
          <button
            type="button"
            onClick={() => onAddEvidenceForCode(activeIndicator.code)}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-accent-hover cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>أضف شاهداً لهذا المؤشر</span>
          </button>
        ) : null}

        {/* Section 3: Logged Evidences */}
        <section className="rounded-xl border border-border-hairline bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-ink">
              أدلتك المسجلة ({activeRecord.evidences.length})
            </h3>
          </div>

          {activeRecord.evidences.length === 0 ? (
            <p className="mt-2.5 rounded-lg bg-canvas p-3.5 text-sm leading-relaxed text-ink-secondary">
              لم توثّق شاهداً لهذا المؤشر بعد. يمكنك إضافة شاهدك الخاص أو اختيار فكرة مقترحة بالأسفل لتخصيصها.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-border-hairline border-t border-border-hairline">
              {activeRecord.evidences.map((ev) => {
                const linkCheck = validateEvidenceLink(ev.link);
                const privWarnings = checkPrivacyWarning(
                  `${ev.title} ${ev.link} ${ev.reflection} ${ev.mentorFeedback ?? ''}`
                );
                const confirming = confirmDeleteId === ev.id;
                return (
                  <article key={ev.id} className="py-3.5 first:pt-3 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className={`font-semibold ${EXPERIENCE_META[ev.experience].colorClass}`}>
                        {EXPERIENCE_META[ev.experience].shortLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{EVIDENCE_TYPE_LABELS[ev.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{ev.date}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-ink">{ev.title}</h4>
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
                      {ev.reflection}
                    </p>
                    <div className="mt-1.5 text-ink-muted">
                      <ArtifactCode code={ev.artifactCode} />
                    </div>
                    {ev.mentorFeedback ? (
                      <p className="mt-1.5 text-xs text-ink-muted">
                        <span className="font-semibold text-ink-secondary">ملاحظات الموجه: </span>
                        {ev.mentorFeedback}
                      </p>
                    ) : null}

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                      {ev.link ? (
                        <a
                          href={ev.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 font-semibold hover:underline ${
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
                              ? 'فتح الرابط — اختبر الصلاحية يدوياً'
                              : linkCheck.status === 'warning'
                                ? 'صيغة تحتاج مراجعة — اختبر الفتح يدوياً'
                                : 'صيغة رابط غير صالحة'}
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

                    {confirming ? (
                      <div className="mt-3 rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs">
                        <p className="font-bold text-danger">هل تريد حذف هذا الشاهد؟</p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEvidence(ev.indicatorCode, ev.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] flex-1 rounded-lg bg-danger px-3 py-1.5 font-semibold text-white cursor-pointer"
                          >
                            نعم، حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] flex-1 rounded-lg border border-border-strong bg-surface px-3 py-1.5 font-medium text-ink cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => onEditEvidence(ev)}
                          aria-label={`تعديل الشاهد ${ev.title}`}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg border border-border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-ink hover:border-border-strong cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ev.id)}
                          aria-label={`حذف الشاهد ${ev.title}`}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-soft cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>حذف</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 4: Suggested Evidence Ideas */}
        <section className="rounded-xl border border-border-hairline bg-surface p-4">
          <div className="flex items-start gap-2">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-ink">
                أفكار شواهد مقترحة ({profile.specialty})
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                ليست متطلباً رسمياً مغلقاً — يمكنك استخدام أي فكرة وتخصيصها بممارستك الفعلية.
              </p>
            </div>
          </div>

          <ul className="mt-3 space-y-2.5">
            {suggestedIdeas.map((idea) => (
              <li
                key={idea.id}
                className="rounded-lg border border-border-hairline bg-canvas p-3"
              >
                <div className="text-xs text-ink-muted">
                  <span>{EVIDENCE_TYPE_LABELS[idea.type]}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>
                    {idea.specialties.includes(profile.specialty)
                      ? `مخصص لـ ${profile.specialty}`
                      : 'مناسب لكل التخصصات'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-ink">{idea.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {idea.description}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  الخصوصية: {idea.privacyTip}
                </p>
                <button
                  type="button"
                  onClick={() => onAddEvidenceForCode(activeIndicator.code, idea)}
                  className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-accent bg-surface px-3 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft cursor-pointer"
                >
                  استخدم الفكرة في إضافة شاهد
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Section 5: Reflection Questions */}
        <section className="rounded-xl border border-accent/20 bg-accent-soft/50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <HelpCircle className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
            <span>سؤالا تأمل قبل الحفظ</span>
          </div>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-ink-secondary">
            {RUBRIC_REFLECTION_QUESTIONS.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>

        {/* Mastery Switcher (Secondary / Self-Assessment) */}
        <section className="rounded-xl border border-border-hairline bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">
              تقييمك الذاتي لهذا المؤشر (منفصل عن وجود شاهد)
            </span>
            <span
              className={`text-xs font-semibold ${getMasteryDisplay(activeRecord.mastery, profile.track).textClass}`}
            >
              {getMasteryDisplay(activeRecord.mastery, profile.track).label}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                  className={`min-h-[44px] rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong'
                  }`}
                >
                  {display.shortLabel}
                </button>
              );
            })}
          </div>
        </section>

        {/* Collapsible QRTA Rubric */}
        <details className="group rounded-xl border border-border-hairline bg-surface p-4">
          <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-ink">
            <span>
              سلّم التقييم الملخّص من أداة QRTA (قد يختلف حسب الجامعة)
              {rubric ? '' : ' — بدون بند مستقل'}
            </span>
            <span className="shrink-0 text-xs font-semibold text-accent group-open:hidden">
              عرض
            </span>
            <span className="hidden shrink-0 text-xs font-medium text-ink-muted group-open:inline">
              إخفاء
            </span>
          </summary>

          {rubric ? (
            <div className="mt-3 space-y-2 text-xs leading-relaxed">
              <div className="rounded-lg border border-border-hairline bg-canvas px-3 py-2">
                <span className="font-bold text-exp-1">مبتدئ: </span>
                <span className="text-ink-secondary">{rubric.beginner}</span>
              </div>
              <div className="rounded-lg border border-border-hairline bg-canvas px-3 py-2">
                <span className="font-bold text-exp-2">متمكن: </span>
                <span className="text-ink-secondary">{rubric.proficient}</span>
              </div>
              <div className="rounded-lg border border-border-hairline bg-canvas px-3 py-2">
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
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-ink-secondary">
              <p>
                لا يتضمن ملف أداة تقييم التطور المهني بنداً مستقلاً لهذا المؤشر. قيّم دليلك وفق نص المؤشر الرسمي أعلاه ومستويات الأداة العامة:
              </p>
              <ul className="space-y-1.5 text-[11px]">
                {GENERAL_RUBRIC_LEVELS.map((lv) => (
                  <li
                    key={lv.key}
                    className="rounded-lg border border-border-hairline bg-canvas px-3 py-2"
                  >
                    <span className="font-bold text-ink">{lv.label}: </span>
                    <span>{lv.summary}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </details>

        {/* Collapsible JU Photo Examples */}
        {juExamples.length > 0 ? (
          <details className="group rounded-xl border border-border-hairline bg-surface p-4">
            <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold text-ink">
              <span className="inline-flex items-center gap-1.5">
                <Camera className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>أمثلة صور ووثائق خاصة بالجامعة الأردنية ({juExamples.length})</span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-accent group-open:hidden">
                عرض
              </span>
              <span className="hidden shrink-0 text-xs font-medium text-ink-muted group-open:inline">
                إخفاء
              </span>
            </summary>
            <ul className="mt-3 space-y-2">
              {juExamples.map((example, idx) => (
                <li
                  key={`${activeIndicator.code}-ju-${idx}`}
                  className="rounded-lg bg-canvas p-3 text-xs leading-relaxed text-ink-secondary"
                >
                  <p>{example}</p>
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
                    className="mt-2 inline-flex min-h-[36px] items-center font-semibold text-accent hover:underline cursor-pointer"
                  >
                    استخدم هذا المثال
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 rounded-lg border border-border-hairline bg-canvas p-3">
              <p className="text-[11px] font-bold text-ink">ملاحظات مهمة عند اختيار الصور والأدلة:</p>
              <ul className="mt-1.5 list-disc space-y-1 ps-4 text-[11px] leading-relaxed text-ink-muted">
                {JU_EVIDENCE_SELECTION_RULES.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </details>
        ) : null}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            خريطة المعايير
          </h1>
          <span className="text-xs font-semibold tabular-nums text-accent">
            وثّقت شواهد لـ {stats.coveredIndicators} من {stats.totalIndicators}
          </span>
        </div>
        <p className="text-sm text-ink-secondary">
          اختر المؤشر الذي تريد توثيق شاهد له
        </p>
      </div>

      {/* Large Search Box & Simple 6-Item Filter Strip */}
      <div className="mt-4 space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="ابحث في المؤشرات"
            placeholder="ابحث بالرقم أو الكلمة (مثال: 2.4.2 أو التمايز أو التقويم)..."
            className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface py-3 pr-11 pl-4 text-base text-ink placeholder:text-sm placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-2 pb-1"
          role="group"
          aria-label="تصفية المؤشرات"
        >
          {filterOptions.map((opt) => {
            const active = simpleFilter === opt.id;
            const stdObj =
              opt.id === 's1'
                ? STANDARDS[0]
                : opt.id === 's2'
                  ? STANDARDS[1]
                  : opt.id === 's3'
                    ? STANDARDS[2]
                    : null;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                title={stdObj?.title}
                onClick={() => setSimpleFilter(opt.id)}
                className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer sm:px-3.5 sm:text-sm ${
                  active
                    ? 'border-accent bg-accent text-white'
                    : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Layout: Clean Cards + Desktop Sticky Detail */}
      <div className="mt-5 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        {/* Indicators Cards */}
        <section aria-label="قائمة المؤشرات الرسمية" className="min-w-0">
          {filteredIndicators.length === 0 ? (
            <div className="rounded-xl border border-border-hairline bg-surface px-6 py-12 text-center">
              <p className="text-base font-bold text-ink">لا توجد مؤشرات مطابقة لبحثك</p>
              <p className="mt-1 text-sm text-ink-secondary">
                جرّب كلمة بحث أخرى أو اعرض جميع المؤشرات.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                عرض كل المؤشرات
              </button>
            </div>
          ) : (
            <ul className="space-y-3" data-testid="indicators-list">
              {filteredIndicators.map((ind) => {
                const rec = records[ind.code];
                const count = rec?.evidences.length ?? 0;
                const isSelected = activeIndicator.code === ind.code;

                return (
                  <li
                    key={ind.code}
                    className={`rounded-xl border bg-surface p-4 transition-colors ${
                      isSelected
                        ? 'border-accent bg-accent-soft/25'
                        : 'border-border-hairline'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-ink-muted min-w-0">
                        <bdi dir="ltr" className="font-mono text-sm font-bold text-accent tabular-nums">
                          {ind.code}
                        </bdi>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{ind.subStandardTitle}</span>
                      </div>

                      <span
                        className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${
                          count > 0 ? 'text-ok' : 'text-ink-muted'
                        }`}
                      >
                        {count === 0
                          ? 'بلا شواهد بعد'
                          : `${count} ${count === 1 ? 'شاهد' : 'شواهد'} موثّق`}
                        {' · '}
                        <span className={getMasteryDisplay(rec?.mastery ?? MasteryLevel.NONE, profile.track).textClass}>
                          {getMasteryDisplay(rec?.mastery ?? MasteryLevel.NONE, profile.track).shortLabel}
                        </span>
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-medium leading-relaxed text-ink sm:text-[15px]">
                      {ind.text}
                    </p>

                    <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => openDetailsFor(ind.code)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
                      >
                        عرض التفاصيل
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCode(ind.code);
                          onAddEvidenceForCode(ind.code);
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
                      >
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>أضف شاهداً لهذا المؤشر</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Desktop Sticky Detail Panel */}
        <aside
          aria-label={`تفاصيل المؤشر ${activeIndicator.code}`}
          className="hidden lg:block lg:sticky lg:top-20"
        >
          {renderDetailContent(false)}
        </aside>
      </div>

      {/* Mobile Full-Screen Indicator Detail Overlay */}
      {mobileDetailOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`تفاصيل المؤشر ${activeIndicator.code}`}
          className="fixed inset-0 z-50 flex flex-col bg-canvas lg:hidden"
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-hairline bg-surface px-4">
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-accent cursor-pointer"
            >
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
              <span>العودة للمعايير</span>
            </button>
            <bdi dir="ltr" className="font-mono text-sm font-bold text-ink tabular-nums">
              {activeIndicator.code}
            </bdi>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            {renderDetailContent(true)}
          </div>

          <div className="pb-safe shrink-0 border-t border-border-hairline bg-surface px-4 py-3">
            <button
              type="button"
              onClick={() => onAddEvidenceForCode(activeIndicator.code)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-base font-bold text-white cursor-pointer"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>أضف شاهداً لهذا المؤشر</span>
            </button>
          </div>
        </div>
      ) : null}

      <p className="mt-8 text-center text-xs leading-relaxed text-ink-muted">
        تطابق نصوص المعايير والمؤشرات الـ38 الوثيقة الرسمية الصادرة عن {STANDARDS_SOURCE_INFO.issuer}{' '}
        <span dir="ltr" className="font-mono text-[11px] break-all">{STANDARDS_SOURCE_INFO.code}</span>
        {' '}وواصفات المستويات وفق{' '}
        <span dir="ltr" className="font-mono text-[11px] break-all">{RUBRIC_SOURCE_INFO.code}</span>.
      </p>
    </div>
  );
};
