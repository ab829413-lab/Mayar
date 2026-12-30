import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import { EvidenceBankView } from './EvidenceBankView';
import { INDICATOR_MAP } from '../data/standards';
import {
  BankEvidenceIdea,
  EVIDENCE_TYPE_LABELS,
  EXPERIENCE_META,
  EvidenceItem,
  EvidenceType,
  ExperienceNumber,
  IndicatorRecord,
  UserProfile,
} from '../types';
import {
  checkPrivacyWarning,
  getAllowedExperiences,
  getExperienceOptionLabel,
  validateEvidenceLink,
} from '../utils/portfolio';

export type MyEvidencesSection = 'list' | 'bank';

interface MyEvidencesViewProps {
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  activeSection: MyEvidencesSection;
  onChangeSection: (section: MyEvidencesSection) => void;
  onAddEvidence: () => void;
  onEditEvidence: (item: EvidenceItem) => void;
  onDeleteEvidence: (indicatorCode: string, evidenceId: string) => void;
  onJumpToIndicator: (code: string) => void;
  onUseIdea: (idea: BankEvidenceIdea) => void;
}

export const MyEvidencesView: React.FC<MyEvidencesViewProps> = ({
  profile,
  records,
  activeSection,
  onChangeSection,
  onAddEvidence,
  onEditEvidence,
  onDeleteEvidence,
  onJumpToIndicator,
  onUseIdea,
}) => {
  const [query, setQuery] = useState('');
  const [expFilter, setExpFilter] = useState<ExperienceNumber | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<EvidenceType | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const allowedExperiences = getAllowedExperiences(profile.track, profile.institutionConfig);

  const allEvidences = useMemo(() => {
    const list: EvidenceItem[] = [];
    for (const rec of Object.values(records)) {
      for (const ev of rec.evidences) {
        list.push(ev);
      }
    }
    return list.sort((a, b) => {
      const timeDiff = (b.updatedAt ?? b.createdAtMs ?? 0) - (a.updatedAt ?? a.createdAtMs ?? 0);
      if (timeDiff !== 0) return timeDiff;
      return a.indicatorCode.localeCompare(b.indicatorCode);
    });
  }, [records]);

  const filteredEvidences = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEvidences.filter((ev) => {
      if (expFilter !== 'all' && ev.experience !== expFilter) return false;
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
      if (q) {
        const ind = INDICATOR_MAP[ev.indicatorCode];
        const hay = [
          ev.title,
          ev.indicatorCode,
          ev.reflection,
          ev.artifactCode,
          ind?.text ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEvidences, query, expFilter, typeFilter]);

  const resetFilters = () => {
    setQuery('');
    setExpFilter('all');
    setTypeFilter('all');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            شواهدي وأفكار التوثيق
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            راجع شواهدك المحفوظة أو استلهم فكرة جديدة من بنك الأفكار المقترحة.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddEvidence}
          className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover sm:w-auto cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>أضف شاهداً جديداً</span>
        </button>
      </div>

      {/* 2 Clean Sub-Tabs */}
      <div
        role="tablist"
        aria-label="أقسام شواهدي"
        className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl border border-border-hairline bg-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'list'}
          onClick={() => onChangeSection('list')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer ${
            activeSection === 'list'
              ? 'bg-surface font-bold text-accent shadow-xs'
              : 'font-medium text-ink-secondary hover:text-ink'
          }`}
        >
          <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            شواهدي المسجلة ({allEvidences.length})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'bank'}
          onClick={() => onChangeSection('bank')}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer ${
            activeSection === 'bank'
              ? 'bg-surface font-bold text-accent shadow-xs'
              : 'font-medium text-ink-secondary hover:text-ink'
          }`}
        >
          <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">بنك أفكار الشواهد</span>
        </button>
      </div>

      {activeSection === 'bank' ? (
        <div className="mt-5">
          <EvidenceBankView
            profile={profile}
            embedded
            onUseIdea={onUseIdea}
          />
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {/* Search & Simple Filters */}
          {allEvidences.length > 0 ? (
            <div className="rounded-xl border border-border-hairline bg-surface p-4 space-y-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="ابحث في شواهدك المسجلة"
                  placeholder="ابحث بالعنوان أو رقم المؤشر (مثال: 2.4.2 أو ورقة عمل)..."
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-canvas py-2.5 pr-9 pl-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  aria-label="تصفية حسب الخبرة المدرسية"
                  value={expFilter}
                  onChange={(e) =>
                    setExpFilter(
                      e.target.value === 'all'
                        ? 'all'
                        : (Number(e.target.value) as ExperienceNumber)
                    )
                  }
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="all">كل الخبرات المدرسية</option>
                  {allowedExperiences.map((n) => (
                    <option key={n} value={n}>
                      {getExperienceOptionLabel(n, profile.track, profile.institutionConfig)}
                    </option>
                  ))}
                  {!allowedExperiences.includes(3) &&
                  allEvidences.some((ev) => ev.experience === 3) ? (
                    <option value={3}>
                      {EXPERIENCE_META[3].label} (محفوظ من مسار سابق)
                    </option>
                  ) : null}
                </select>

                <select
                  aria-label="تصفية حسب نوع الدليل"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as EvidenceType | 'all')
                  }
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                >
                  <option value="all">كل أنواع الشواهد</option>
                  {Object.entries(EVIDENCE_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}

          {/* Empty States */}
          {allEvidences.length === 0 ? (
            <div className="rounded-xl border border-border-hairline bg-surface px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <FolderOpen className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-ink">
                لم تسجّل أي شاهد بعد
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
                يمكنك إضافة أول شاهد من صفك مباشرة، أو تصفح «بنك أفكار الشواهد» للحصول على فكرة عملية مناسبة لتخصصك.
              </p>
              <div className="mt-5 flex flex-col justify-center gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={onAddEvidence}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>أضف أول شاهد</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSection('bank')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-accent px-5 py-2.5 text-sm font-semibold text-accent hover:bg-accent-soft cursor-pointer"
                >
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                  <span>تصفح بنك الأفكار</span>
                </button>
              </div>
            </div>
          ) : filteredEvidences.length === 0 ? (
            <div className="rounded-xl border border-border-hairline bg-surface px-5 py-10 text-center">
              <p className="text-base font-bold text-ink">
                لا توجد شواهد مطابقة لخيارات البحث
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                عرض كل شواهدي
              </button>
            </div>
          ) : (
            <div className="space-y-3" data-testid="my-evidences-list">
              {filteredEvidences.map((ev) => {
                const ind = INDICATOR_MAP[ev.indicatorCode];
                const linkCheck = validateEvidenceLink(ev.link);
                const privWarnings = checkPrivacyWarning(
                  `${ev.title} ${ev.link} ${ev.reflection} ${ev.mentorFeedback ?? ''}`
                );
                const isConfirmingDelete = confirmDeleteId === ev.id;

                return (
                  <article
                    key={ev.id}
                    className="rounded-xl border border-border-hairline bg-surface p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <button
                        type="button"
                        onClick={() => onJumpToIndicator(ev.indicatorCode)}
                        className="font-mono font-bold text-accent hover:underline tabular-nums cursor-pointer"
                      >
                        {ev.indicatorCode}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${EXPERIENCE_META[ev.experience].colorClass}`}>
                        {EXPERIENCE_META[ev.experience].shortLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{EVIDENCE_TYPE_LABELS[ev.type]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{ev.date}</span>
                    </div>

                    <h2 className="mt-1.5 text-base font-bold leading-snug text-ink">
                      {ev.title}
                    </h2>

                    {ind ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                        {ind.text}
                      </p>
                    ) : null}

                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
                      {ev.reflection}
                    </p>

                    <div className="mt-2 text-ink-muted">
                      <ArtifactCode code={ev.artifactCode} />
                    </div>

                    {/* Link & Privacy status */}
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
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
                                : 'رابط بصيغة غير صالحة'}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-warn">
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

                    {/* Inline Delete Confirmation or Standard Actions */}
                    {isConfirmingDelete ? (
                      <div className="mt-4 rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs">
                        <p className="font-bold text-danger">
                          هل تريد حذف هذا الشاهد من ملفك؟
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEvidence(ev.indicatorCode, ev.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[44px] flex-1 rounded-lg bg-danger px-4 py-2 font-semibold text-white sm:flex-none cursor-pointer"
                          >
                            نعم، حذف الشاهد
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] flex-1 rounded-lg border border-border-strong bg-surface px-4 py-2 font-medium text-ink sm:flex-none cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-hairline pt-3">
                        <button
                          type="button"
                          onClick={() => onJumpToIndicator(ev.indicatorCode)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:border-border-strong sm:flex-none cursor-pointer"
                        >
                          عرض المؤشر
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditEvidence(ev)}
                          aria-label={`تعديل الشاهد ${ev.title}`}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs font-semibold text-ink-secondary hover:border-border-strong hover:text-ink sm:flex-none cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ev.id)}
                          aria-label={`حذف الشاهد ${ev.title}`}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs font-semibold text-danger hover:bg-danger-soft cursor-pointer"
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
        </div>
      )}
    </div>
  );
};
