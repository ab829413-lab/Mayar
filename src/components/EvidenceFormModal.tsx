import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Info,
  Lightbulb,
  X,
} from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import { ALL_INDICATORS } from '../data/standards';
import {
  EVIDENCE_TYPE_LABELS,
  EXPERIENCE_META,
  EvidenceItem,
  EvidenceType,
  ExperienceNumber,
  MasteryLevel,
  Track,
} from '../types';
import {
  CLOUD_LIMITS,
  getLocalDateString,
  isValidCalendarDate,
  validateEvidenceStrict,
} from '../utils/cloudSync';
import {
  buildArtifactCode,
  checkPrivacyWarning,
  getAllowedExperiences,
  getExperienceOptionLabel,
  getMasteryDisplay,
  validateEvidenceLink,
} from '../utils/portfolio';

export const REFLECTION_IMPACT_MARKER = '\n\nأثرها على الطلبة:\n';

export function splitReflectionParts(full: string): { practice: string; impact: string } {
  if (!full) return { practice: '', impact: '' };
  const idx = full.indexOf(REFLECTION_IMPACT_MARKER);
  if (idx === -1) return { practice: full, impact: '' };
  return {
    practice: full.slice(0, idx),
    impact: full.slice(idx + REFLECTION_IMPACT_MARKER.length),
  };
}

export function joinReflectionParts(practice: string, impact: string): string {
  const p = practice.trim();
  const i = impact.trim();
  if (!i) return p;
  if (!p) return i;
  return `${p}${REFLECTION_IMPACT_MARKER}${i}`;
}

export interface EvidenceDraftInitial {
  indicatorCode?: string;
  title?: string;
  type?: EvidenceType;
  experience?: ExperienceNumber;
  link?: string;
  reflection?: string;
  mentorFeedback?: string;
  mastery?: MasteryLevel;
  editingId?: string;
  date?: string;
  isSuggestion?: boolean;
}

interface EvidenceFormModalProps {
  isOpen: boolean;
  track: Track;
  institutionConfig?: import('../types').InstitutionConfig;
  initial: EvidenceDraftInitial | null;
  currentMasteryByIndicator: Record<string, MasteryLevel>;
  onClose: () => void;
  onSave: (item: EvidenceItem, mastery: MasteryLevel) => void;
}

export const EvidenceFormModal: React.FC<EvidenceFormModalProps> = ({
  isOpen,
  track,
  institutionConfig,
  initial,
  currentMasteryByIndicator,
  onClose,
  onSave,
}) => {
  const allowedExperiences = getAllowedExperiences(track, institutionConfig);
  const [step, setStep] = useState<1 | 2>(1);
  const [indicatorCode, setIndicatorCode] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [type, setType] = useState<EvidenceType | ''>('');
  const [experience, setExperience] = useState<ExperienceNumber | ''>('');
  const [date, setDate] = useState<string>(getLocalDateString());
  const [link, setLink] = useState<string>('');
  const [practiceText, setPracticeText] = useState<string>('');
  const [impactText, setImpactText] = useState<string>('');
  const [mentorFeedback, setMentorFeedback] = useState<string>('');
  const [mastery, setMastery] = useState<MasteryLevel>(MasteryLevel.NONE);
  const [showTips, setShowTips] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [error, setError] = useState<string>('');

  const isEditing = Boolean(initial?.editingId);
  const isSuggestion = Boolean(initial?.isSuggestion && !isEditing);

  useEffect(() => {
    if (!isOpen) return;
    const code = initial?.indicatorCode || '';
    const parts = splitReflectionParts(initial?.reflection || '');
    setStep(1);
    setIndicatorCode(code);
    setTitle(initial?.title || '');
    setType(initial?.type || '');
    setExperience(initial?.experience || '');
    setDate(initial?.date || getLocalDateString());
    setLink(initial?.link || '');
    setPracticeText(parts.practice);
    setImpactText(parts.impact);
    setMentorFeedback(initial?.mentorFeedback || '');
    const existingMastery = code ? currentMasteryByIndicator[code] : undefined;
    setMastery(
      initial?.mastery !== undefined
        ? initial.mastery
        : existingMastery ?? MasteryLevel.NONE
    );
    setShowTips(false);
    setConfirmExit(false);
    setError('');
  }, [isOpen, initial, track]);

  // Prevent background scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const displayedExperiences = useMemo(() => {
    const list: ExperienceNumber[] = [...allowedExperiences];
    if (experience && !list.includes(experience)) {
      list.push(experience);
      list.sort((a, b) => a - b);
    }
    return list;
  }, [allowedExperiences, experience]);

  const combinedReflection = useMemo(
    () => joinReflectionParts(practiceText, impactText),
    [practiceText, impactText]
  );

  const artifactCode = useMemo(
    () => (indicatorCode ? buildArtifactCode(indicatorCode, experience || 1, title) : ''),
    [indicatorCode, experience, title]
  );

  const linkCheck = useMemo(() => validateEvidenceLink(link), [link]);
  const privacyWarnings = useMemo(
    () => checkPrivacyWarning(`${title} ${link} ${combinedReflection} ${mentorFeedback}`),
    [title, link, combinedReflection, mentorFeedback]
  );

  const titleLen = title.trim().length;
  const linkLen = link.trim().length;
  const reflectionLen = combinedReflection.length;
  const feedbackLen = mentorFeedback.trim().length;

  const isOverLimit =
    titleLen > CLOUD_LIMITS.TITLE_MAX ||
    linkLen > CLOUD_LIMITS.LINK_MAX ||
    reflectionLen > CLOUD_LIMITS.REFLECTION_MAX ||
    feedbackLen > CLOUD_LIMITS.MENTOR_FEEDBACK_MAX;

  const isDirty = useMemo(() => {
    if (!isOpen) return false;
    const initParts = splitReflectionParts(initial?.reflection || '');
    return (
      indicatorCode !== (initial?.indicatorCode || '') ||
      title !== (initial?.title || '') ||
      link !== (initial?.link || '') ||
      practiceText !== initParts.practice ||
      impactText !== initParts.impact ||
      mentorFeedback !== (initial?.mentorFeedback || '') ||
      (experience || '') !== (initial?.experience || '') ||
      (type || '') !== (initial?.type || '')
    );
  }, [isOpen, initial, indicatorCode, title, link, practiceText, impactText, mentorFeedback, experience, type]);

  if (!isOpen) return null;

  const handleRequestClose = () => {
    if (isDirty && !confirmExit) {
      setConfirmExit(true);
      return;
    }
    setConfirmExit(false);
    onClose();
  };

  const handleNextStep = () => {
    if (!indicatorCode) {
      setError('يرجى اختيار المؤشر المرتبط بهذا الشاهد قبل المتابعة.');
      return;
    }
    if (!title.trim()) {
      setError('اكتب عنواناً واضحاً للشاهد قبل المتابعة.');
      return;
    }
    if (titleLen > CLOUD_LIMITS.TITLE_MAX) {
      setError(`العنوان أطول من الحد المسموح (${CLOUD_LIMITS.TITLE_MAX} حرفاً).`);
      return;
    }
    if (linkLen > CLOUD_LIMITS.LINK_MAX) {
      setError(`الرابط أطول من الحد المسموح (${CLOUD_LIMITS.LINK_MAX} حرفاً).`);
      return;
    }
    setError('');
    setStep(2);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }
    if (!indicatorCode) {
      setStep(1);
      setError('يرجى اختيار المؤشر المرتبط بهذا الشاهد.');
      return;
    }
    if (!title.trim()) {
      setStep(1);
      setError('اكتب عنواناً واضحاً للشاهد.');
      return;
    }
    if (!experience) {
      setError('يرجى اختيار الخبرة المدرسية.');
      return;
    }
    if (!type) {
      setError('يرجى اختيار نوع الدليل.');
      return;
    }
    if (!isValidCalendarDate(date)) {
      setError('تاريخ التنفيذ غير صالح تقويمياً. اختر تاريخاً بصيغة YYYY-MM-DD.');
      return;
    }
    if (!combinedReflection.trim()) {
      setError('اكتب وصفاً مختصراً للممارسة التي قمت بها مع الطلبة.');
      return;
    }

    const item: EvidenceItem = {
      id: initial?.editingId || `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      indicatorCode,
      title: title.trim(),
      type,
      experience,
      date: date.trim(),
      link: link.trim(),
      artifactCode,
      reflection: combinedReflection,
      mentorFeedback: mentorFeedback.trim() || undefined,
    };

    const strictCheck = validateEvidenceStrict(item);
    if (!strictCheck.ok) {
      setError(strictCheck.errors.join(' '));
      return;
    }

    setError('');
    onSave(item, mastery);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-canvas sm:items-center sm:justify-center sm:bg-ink/45 sm:p-4 sm:backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleRequestClose();
      }}
    >
      <div className="flex h-full w-full flex-col bg-surface sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-xl sm:border sm:border-border-hairline sm:overflow-hidden">
        {/* Sticky Top Header */}
        <div className="shrink-0 border-b border-border-hairline bg-surface px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-accent tabular-nums">
                الخطوة {step} من 2
              </div>
              <h2
                id="evidence-modal-title"
                className="mt-0.5 text-base font-bold text-ink sm:text-lg"
              >
                {isEditing
                  ? 'تعديل الشاهد'
                  : step === 1
                    ? 'ما الشاهد الذي تريد توثيقه؟'
                    : 'كيف يثبت هذا الشاهد تحقق المؤشر؟'}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="إغلاق نافذة إضافة الشاهد"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 2-Step Progress Bar */}
          <div className="mt-3 grid grid-cols-2 gap-2" aria-hidden="true">
            <div className="h-1.5 rounded-full bg-accent" />
            <div
              className={`h-1.5 rounded-full transition-colors ${
                step === 2 ? 'bg-accent' : 'bg-subtle'
              }`}
            />
          </div>
        </div>

        {/* Unsaved Changes Inline Confirmation */}
        {confirmExit ? (
          <div
            role="alert"
            className="shrink-0 border-b border-warn/30 bg-warn-soft px-4 py-3 text-xs sm:px-6"
          >
            <p className="font-bold text-warn">
              لديك تعديلات غير محفوظة. هل تريد الخروج دون حفظها؟
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="min-h-[40px] flex-1 rounded-lg bg-accent px-4 py-1.5 font-semibold text-white sm:flex-none cursor-pointer"
              >
                متابعة الكتابة
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  onClose();
                }}
                className="min-h-[40px] flex-1 rounded-lg border border-warn/40 bg-surface px-4 py-1.5 font-semibold text-warn sm:flex-none cursor-pointer"
              >
                خروج بدون حفظ
              </button>
            </div>
          </div>
        ) : null}

        {/* Scrollable Body */}
        <form
          id="evidence-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-4 py-5 space-y-5 sm:px-6"
        >
          {/* Idea Disclaimer Banner (when opened from Ideas Bank) */}
          {isSuggestion ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-accent/25 bg-accent-soft p-3.5 text-sm leading-relaxed text-ink">
              <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <p className="font-semibold">
                هذه فكرة إرشادية، أضف تفاصيل ممارستك الفعلية
              </p>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-5">
              <div>
                <label htmlFor="ev-indicator" className="block text-sm font-bold text-ink">
                  المؤشر المرتبط *
                </label>
                <select
                  id="ev-indicator"
                  value={indicatorCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setIndicatorCode(nextCode);
                    if (!isEditing) {
                      const existingMastery = nextCode ? currentMasteryByIndicator[nextCode] : undefined;
                      setMastery(existingMastery ?? MasteryLevel.NONE);
                    }
                  }}
                  disabled={isEditing}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink disabled:bg-subtle disabled:text-ink-muted"
                >
                  <option value="">— اختر المؤشر المناسب بنفسك —</option>
                  {ALL_INDICATORS.map((ind) => (
                    <option key={ind.code} value={ind.code}>
                      {ind.code} — {ind.text}
                    </option>
                  ))}
                </select>
                {!indicatorCode ? (
                  <p className="mt-1 text-xs text-ink-muted">
                    لا يُختار مؤشر تلقائياً — اختر المؤشر الذي يرتبط بشاهدك فعلاً.
                  </p>
                ) : null}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ev-title" className="block text-sm font-bold text-ink">
                    عنوان الشاهد *
                  </label>
                  <span
                    className={`text-xs tabular-nums ${
                      titleLen > CLOUD_LIMITS.TITLE_MAX
                        ? 'font-bold text-danger'
                        : 'text-ink-muted'
                    }`}
                  >
                    {titleLen} / {CLOUD_LIMITS.TITLE_MAX}
                  </span>
                </div>
                <input
                  id="ev-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="اكتب عنواناً يصف عملك الفعلي"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-sm placeholder:text-ink-muted focus:border-accent"
                />
                <p className="mt-1.5 text-xs text-ink-muted">
                  مثال: ورقة عمل متدرجة لدرس الكسور
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="ev-link" className="block text-sm font-bold text-ink">
                    رابط الملف (اختياري الآن)
                  </label>
                  <span
                    className={`shrink-0 whitespace-nowrap text-xs tabular-nums ${
                      linkLen > CLOUD_LIMITS.LINK_MAX
                        ? 'font-bold text-danger'
                        : 'text-ink-muted'
                    }`}
                  >
                    {linkLen} / {CLOUD_LIMITS.LINK_MAX}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  من Google Drive أو OneDrive أو Sway أو YouTube. يفحص التطبيق صيغة الرابط فقط؛ تأكد من صلاحية العرض يدوياً.
                </p>
                <input
                  id="ev-link"
                  type="text"
                  dir="ltr"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
                {link.trim() ? (
                  <div
                    className={`mt-2 flex items-start gap-2 rounded-lg p-3 text-xs leading-relaxed ${
                      linkCheck.status === 'ok'
                        ? 'bg-ok-soft text-ok'
                        : linkCheck.status === 'warning'
                          ? 'bg-warn-soft text-warn'
                          : linkCheck.status === 'invalid'
                            ? 'bg-danger-soft text-danger'
                            : 'bg-subtle text-ink-secondary'
                    }`}
                  >
                    {linkCheck.status === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : linkCheck.status === 'warning' || linkCheck.status === 'invalid' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-semibold">{linkCheck.message}</p>
                      <p className="mt-0.5 opacity-90">{linkCheck.actionTip}</p>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Guided 2-Part Reflection (stored cleanly in item.reflection) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink">
                    اشرح شاهدك باختصار *
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTips((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-hairline bg-canvas px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent-soft cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{showTips ? 'إخفاء المساعدة' : 'أحتاج مساعدة'}</span>
                  </button>
                </div>

                {showTips ? (
                  <ul className="rounded-xl border border-accent/20 bg-accent-soft/50 p-3 space-y-1 text-xs text-ink-secondary">
                    <li>• ماذا نفذت؟ (صف الخطوة أو النشاط بجملة واضحة)</li>
                    <li>• كيف استفاد الطلبة؟ (ماذا لاحظت في فهمهم أو تفاعلهم؟)</li>
                    <li>• ما الذي تعلمته من التجربة؟ (أو ماذا ستطوّر المرة القادمة؟)</li>
                  </ul>
                ) : null}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="ev-practice" className="block text-sm font-semibold text-ink">
                      وصف الممارسة أو ما قمت به *
                    </label>
                    <span
                      className={`text-xs tabular-nums ${
                        reflectionLen > CLOUD_LIMITS.REFLECTION_MAX
                          ? 'font-bold text-danger'
                          : 'text-ink-muted'
                      }`}
                    >
                      {reflectionLen} / {CLOUD_LIMITS.REFLECTION_MAX}
                    </span>
                  </div>
                  <textarea
                    id="ev-practice"
                    rows={3}
                    value={practiceText}
                    onChange={(e) => setPracticeText(e.target.value)}
                    placeholder="مثال: وزّعت ثلاث أوراق عمل متدرجة حسب مستوى إتقان الطلبة في درس الكسور..."
                    className="mt-1.5 w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-base leading-relaxed text-ink placeholder:text-sm placeholder:text-ink-muted focus:border-accent"
                  />
                </div>

                <div>
                  <label htmlFor="ev-impact" className="block text-sm font-semibold text-ink">
                    أثرها على الطلبة (اختياري)
                  </label>
                  <textarea
                    id="ev-impact"
                    rows={2}
                    value={impactText}
                    onChange={(e) => setImpactText(e.target.value)}
                    placeholder="مثال: زادت مشاركة الطلبة وتمكن معظمهم من حل المسائل الأساسية بمفردهم..."
                    className="mt-1.5 w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-base leading-relaxed text-ink placeholder:text-sm placeholder:text-ink-muted focus:border-accent"
                  />
                </div>
              </div>

              {/* Visible Required Fields: Experience, Type, Date */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border-hairline bg-canvas p-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ev-exp" className="block text-sm font-bold text-ink">
                    الخبرة المدرسية *
                  </label>
                  <select
                    id="ev-exp"
                    value={experience}
                    onChange={(e) =>
                      setExperience(
                        e.target.value ? (Number(e.target.value) as ExperienceNumber) : ''
                      )
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
                  >
                    <option value="">— اختر الخبرة —</option>
                    {displayedExperiences.map((num) => (
                      <option key={num} value={num}>
                        {getExperienceOptionLabel(num, track, institutionConfig)}
                        {!allowedExperiences.includes(num) ? ' (محفوظ من إعداد سابق)' : ''}
                      </option>
                    ))}
                  </select>
                  {experience && !allowedExperiences.includes(experience) ? (
                    <p className="mt-1 text-xs text-warn">
                      هذا الدليل محفوظ ضمن {EXPERIENCE_META[experience].label} ولن تتغير خبرته تلقائياً.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="ev-type" className="block text-sm font-bold text-ink">
                    نوع الدليل *
                  </label>
                  <select
                    id="ev-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as EvidenceType | '')}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
                  >
                    <option value="">— اختر النوع —</option>
                    {Object.entries(EVIDENCE_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="ev-date" className="block text-sm font-bold text-ink">
                    التاريخ
                  </label>
                  <input
                    id="ev-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-sm tabular-nums text-ink sm:max-w-xs"
                  />
                </div>
              </div>

              {/* Optional Collapsible Details */}
              <details
                open={Boolean(mentorFeedback)}
                className="group rounded-xl border border-border-hairline bg-surface p-4"
              >
                <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-ink">
                  <span>خيارات إضافية (التقييم الذاتي، ملاحظات الموجه)</span>
                  <span className="shrink-0 text-xs font-semibold text-accent group-open:hidden">
                    فتح
                  </span>
                  <span className="hidden shrink-0 text-xs font-medium text-ink-muted group-open:inline">
                    إخفاء
                  </span>
                </summary>

                <div className="mt-4 space-y-4">
                  <div>
                    <span className="block text-sm font-semibold text-ink">
                      تقييمك الذاتي لهذا المؤشر (اختياري — منفصل عن إضافة الشاهد)
                    </span>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      إضافة شاهد لا تعني تحقق مستوى الإتقان تلقائياً؛ يمكنك تركه «لم يُقيَّم بعد» حتى تناقش المشرف.
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        MasteryLevel.NONE,
                        MasteryLevel.WORKING_TOWARDS,
                        MasteryLevel.WORKING_AT,
                        MasteryLevel.EXCEEDING,
                      ].map((lv) => {
                        const selected = mastery === lv;
                        return (
                          <button
                            key={lv}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setMastery(lv)}
                            className={`min-h-[44px] rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-border-hairline bg-surface text-ink-secondary hover:border-border-strong'
                            }`}
                          >
                            {getMasteryDisplay(lv, track).shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="ev-feedback" className="block text-sm font-semibold text-ink">
                        ملاحظات الموجه / الصديق الناقد
                      </label>
                      <span
                        className={`text-xs tabular-nums ${
                          feedbackLen > CLOUD_LIMITS.MENTOR_FEEDBACK_MAX
                            ? 'font-bold text-danger'
                            : 'text-ink-muted'
                        }`}
                      >
                        {feedbackLen} / {CLOUD_LIMITS.MENTOR_FEEDBACK_MAX}
                      </span>
                    </div>
                    <input
                      id="ev-feedback"
                      type="text"
                      value={mentorFeedback}
                      onChange={(e) => setMentorFeedback(e.target.value)}
                      placeholder="اختياري: أي ملاحظة أو توصية تلقيتها"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                    />
                  </div>

                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                    <span>رمز الملف المقترح للحفظ:</span>
                    <ArtifactCode code={artifactCode} className="font-semibold text-accent" />
                  </p>
                </div>
              </details>
            </div>
          )}

          {/* Privacy Scan Notice */}
          {privacyWarnings.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-warn/30 bg-warn-soft p-3.5 text-xs leading-relaxed text-warn"
            >
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>تنبيه خصوصية: راجع الأسماء أو الأرقام المكتوبة</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 ps-5">
                {privacyWarnings.map((w, idx) => (
                  <li key={idx}>
                    {w.reason} (<bdi dir="auto" className="font-semibold">{w.match}</bdi>)
                  </li>
                ))}
              </ul>
              <p className="mt-2 opacity-90">
                هذا الفحص الآلي يفحص النص المكتوب فقط ولا يفحص الصور أو الملفات الخارجية — تأكد يدوياً من طمس وجوه وأسماء الطلبة قبل الرفع.
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
              تذكير: تأكد دائماً من عدم ظهور أسماء أو وجوه الطلبة أو أرقام الهواتف في صورك وملفاتك قبل مشاركة الرابط.
            </p>
          )}

          {isOverLimit ? (
            <p role="alert" className="text-sm font-semibold text-danger">
              أحد الحقول يتجاوز الحد المسموح للأحرف. اختصر النص قبل الحفظ.
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-lg bg-danger-soft px-3.5 py-2.5 text-sm font-semibold text-danger">
              {error}
            </p>
          ) : null}
        </form>

        {/* Sticky Bottom Footer */}
        <div className="pb-safe shrink-0 border-t border-border-hairline bg-surface px-4 py-3 sm:px-6">
          {step === 1 ? (
            <div key="footer-step-1" className="flex items-center gap-2.5">
              <button
                key="btn-cancel"
                type="button"
                onClick={handleRequestClose}
                className="min-h-[48px] rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                إلغاء
              </button>
              <button
                key="btn-next"
                type="button"
                onClick={handleNextStep}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-accent-hover cursor-pointer"
              >
                <span>التالي</span>
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div key="footer-step-2" className="flex items-center gap-2.5">
              <button
                key="btn-back"
                type="button"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>رجوع</span>
              </button>
              <button
                key="btn-submit"
                type="submit"
                form="evidence-form"
                disabled={isOverLimit}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
              >
                {isEditing ? 'حفظ التعديلات' : 'حفظ الشاهد'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
