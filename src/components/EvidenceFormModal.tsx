import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import { ALL_INDICATORS } from '../data/standards';
import {
  EVIDENCE_TYPE_LABELS,
  EvidenceItem,
  EvidenceType,
  ExperienceNumber,
  MasteryLevel,
  Track,
} from '../types';
import {
  buildArtifactCode,
  checkPrivacyWarning,
  getAllowedExperiences,
  getExperienceOptionLabel,
  getMasteryDisplay,
  validateEvidenceLink,
} from '../utils/portfolio';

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
}

interface EvidenceFormModalProps {
  isOpen: boolean;
  track: Track;
  initial: EvidenceDraftInitial | null;
  currentMasteryByIndicator: Record<string, MasteryLevel>;
  onClose: () => void;
  onSave: (item: EvidenceItem, mastery: MasteryLevel) => void;
}

export const EvidenceFormModal: React.FC<EvidenceFormModalProps> = ({
  isOpen,
  track,
  initial,
  currentMasteryByIndicator,
  onClose,
  onSave,
}) => {
  const allowedExperiences = getAllowedExperiences(track);
  const [indicatorCode, setIndicatorCode] = useState<string>('2.4.2');
  const [title, setTitle] = useState<string>('');
  const [type, setType] = useState<EvidenceType>(EvidenceType.LESSON_PLAN);
  const [experience, setExperience] = useState<ExperienceNumber>(1);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [link, setLink] = useState<string>('');
  const [reflection, setReflection] = useState<string>('');
  const [mentorFeedback, setMentorFeedback] = useState<string>('');
  const [mastery, setMastery] = useState<MasteryLevel>(MasteryLevel.WORKING_AT);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const code = initial?.indicatorCode || '2.4.2';
    setIndicatorCode(code);
    setTitle(initial?.title || '');
    setType(initial?.type || EvidenceType.LESSON_PLAN);
    const defaultExp = initial?.experience && allowedExperiences.includes(initial.experience)
      ? initial.experience
      : 1;
    setExperience(defaultExp);
    setDate(initial?.date || new Date().toISOString().slice(0, 10));
    setLink(initial?.link || '');
    setReflection(initial?.reflection || '');
    setMentorFeedback(initial?.mentorFeedback || '');
    const existingMastery = currentMasteryByIndicator[code];
    setMastery(
      initial?.mastery && initial.mastery !== MasteryLevel.NONE
        ? initial.mastery
        : existingMastery && existingMastery !== MasteryLevel.NONE
          ? existingMastery
          : MasteryLevel.WORKING_AT
    );
    setError('');
  }, [isOpen, initial, track]);

  const artifactCode = useMemo(
    () => buildArtifactCode(indicatorCode, experience, title),
    [indicatorCode, experience, title]
  );

  const linkCheck = useMemo(() => validateEvidenceLink(link), [link]);
  const privacyWarnings = useMemo(
    () => checkPrivacyWarning(`${title} ${reflection} ${mentorFeedback}`),
    [title, reflection, mentorFeedback]
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('يرجى كتابة عنوان مختصر للدليل الحقيقي الذي نفذته.');
      return;
    }
    if (!reflection.trim()) {
      setError('يرجى كتابة سطر أو سطرين يشرحان كيف يثبت هذا الدليل المؤشر.');
      return;
    }
    setError('');

    const item: EvidenceItem = {
      id: initial?.editingId || `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      indicatorCode,
      title: title.trim(),
      type,
      experience,
      date,
      link: link.trim(),
      artifactCode,
      reflection: reflection.trim(),
      mentorFeedback: mentorFeedback.trim() || undefined,
    };

    onSave(item, mastery);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border-hairline bg-surface p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
          <div>
            <h2 id="evidence-modal-title" className="text-lg font-bold text-ink">
              {initial?.editingId ? 'تعديل الدليل الموثّق' : 'إضافة دليل جديد لملف الإنجاز'}
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              يوثق عملك الفعلي داخل الصف ويرتبط مباشرة بالبيان الختامي.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة إضافة الدليل"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Step 1: Indicator + Title */}
          <div className="space-y-4">
            <div>
              <label htmlFor="ev-indicator" className="block text-sm font-bold text-ink">
                1. المؤشر الرسمي المرتبط
              </label>
              <select
                id="ev-indicator"
                value={indicatorCode}
                onChange={(e) => setIndicatorCode(e.target.value)}
                disabled={Boolean(initial?.editingId)}
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink disabled:bg-subtle disabled:text-ink-muted"
              >
                {ALL_INDICATORS.map((ind) => (
                  <option key={ind.code} value={ind.code}>
                    {ind.code} — {ind.text}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-ink-muted">
                تأكد أن الدليل يرتبط بالمؤشر فعلاً ويعكس ما نفذته في الصف.
              </p>
            </div>

            <div>
              <label htmlFor="ev-title" className="block text-sm font-bold text-ink">
                عنوان الدليل
              </label>
              <input
                id="ev-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: ثلاث أوراق عمل متدرجة لدرس المعادلات"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>
          </div>

          {/* Step 2: Link with live validator */}
          <div>
            <label htmlFor="ev-link" className="block text-sm font-bold text-ink">
              2. رابط الملف (اختياري الآن — يمكنك إضافته لاحقاً)
            </label>
            <p className="mt-0.5 text-xs text-ink-muted">
              الصق رابط Google Drive أو OneDrive أو Sway أو YouTube بصلاحية «أي شخص لديه الرابط — مشاهد».
            </p>
            <input
              id="ev-link"
              type="text"
              dir="ltr"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://1drv.ms/... أو https://drive.google.com/..."
              className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent sm:text-sm"
            />
            {link.trim() ? (
              <div
                className={`mt-2 flex items-start gap-2 rounded-lg p-2.5 text-xs leading-relaxed ${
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

          {/* Step 3: Reflection */}
          <div>
            <label htmlFor="ev-reflection" className="block text-sm font-bold text-ink">
              3. كيف يثبت هذا الدليل المؤشر؟
            </label>
            <p className="mt-0.5 text-xs text-ink-muted">
              اكتب سطراً أو سطرين بأسلوبك الشخصي باستخدام هذه الأسئلة السريعة:
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-canvas px-3 py-2 text-xs text-ink-secondary">
              <li>• ماذا طبّقت مع الطلبة؟</li>
              <li>• ما أثر ذلك على تعلمهم؟</li>
              <li>• ماذا سأطوّر المرة القادمة؟</li>
            </ul>
            <textarea
              id="ev-reflection"
              rows={3}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="مثال: تظهر في الصفحة 2 من خطة الدرس أوراق عمل متدرجة لتناسب مستويات الصف، دون كتابة أسماء الطلبة..."
              className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-accent"
            />
          </div>

          {/* Collapsible Optional Details */}
          <details
            open={Boolean(initial?.editingId)}
            className="rounded-xl border border-border-hairline bg-canvas p-4 group"
          >
            <summary className="flex items-center justify-between gap-2 text-sm font-bold text-ink cursor-pointer list-none">
              <span>تفاصيل إضافية (اختيارية): النوع، الخبرة، التقييم، ملاحظات الموجه</span>
              <span className="shrink-0 text-xs font-semibold text-accent group-open:hidden">فتح</span>
              <span className="hidden shrink-0 text-xs font-medium text-ink-muted group-open:inline">إخفاء</span>
            </summary>

            <div className="mt-4 space-y-4">
              {/* Type, Experience, Date */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="ev-type" className="block text-sm font-semibold text-ink">
                    نوع الدليل
                  </label>
                  <select
                    id="ev-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as EvidenceType)}
                    className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
                  >
                    {Object.entries(EVIDENCE_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-exp" className="block text-sm font-semibold text-ink">
                    الخبرة المدرسية
                  </label>
                  <select
                    id="ev-exp"
                    value={experience}
                    onChange={(e) => setExperience(Number(e.target.value) as ExperienceNumber)}
                    className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
                  >
                    {allowedExperiences.map((num) => (
                      <option key={num} value={num}>
                        {getExperienceOptionLabel(num, track)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-date" className="block text-sm font-semibold text-ink">
                    تاريخ التنفيذ
                  </label>
                  <input
                    id="ev-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink tabular-nums"
                  />
                </div>
              </div>

              {/* Mastery level */}
              <div>
                <span className="block text-sm font-semibold text-ink">
                  تقييمك الذاتي لهذا المؤشر بعد هذا الدليل
                </span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[MasteryLevel.WORKING_TOWARDS, MasteryLevel.WORKING_AT, MasteryLevel.EXCEEDING].map((lv) => {
                    const selected = mastery === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setMastery(lv)}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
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

              {/* Mentor / Teacher Educator / Critical Friend Feedback */}
              <div>
                <label htmlFor="ev-feedback" className="block text-sm font-semibold text-ink">
                  ملاحظات المعلم الموجه / مدرس المعلمين / الصديق الناقد
                </label>
                <input
                  id="ev-feedback"
                  type="text"
                  value={mentorFeedback}
                  onChange={(e) => setMentorFeedback(e.target.value)}
                  placeholder="مثال: أوصى الصديق الناقد بإضافة سؤال إثرائي في نهاية النشاط"
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                <span>اسم الملف المقترح للحفظ:</span>
                <ArtifactCode code={artifactCode} className="font-medium text-accent" />
              </p>
            </div>
          </details>

          {/* Live Privacy Scanner Alert */}
          {privacyWarnings.length > 0 ? (
            <div
              role="alert"
              className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-xs leading-relaxed text-warn"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>تنبيه حماية خصوصية الطلبة قبل الحفظ</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 ps-5">
                {privacyWarnings.map((w, idx) => (
                  <li key={idx}>
                    {w.reason} (<bdi dir="auto" className="font-semibold">{w.match}</bdi>)
                  </li>
                ))}
              </ul>
              <p className="mt-2 opacity-90">
                تأكد يدوياً أيضاً من خلو الصور والملفات من أسماء أو وجوه الطلبة.
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-hairline pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-lg bg-accent px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
            >
              {initial?.editingId ? 'حفظ التعديلات' : 'حفظ الدليل في ملفي'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
