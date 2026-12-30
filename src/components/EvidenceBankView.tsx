import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { EVIDENCE_BANK } from '../data/evidenceBank';
import { INDICATOR_MAP, STANDARDS } from '../data/standards';
import {
  BankEvidenceIdea,
  EVIDENCE_TYPE_LABELS,
  EvidenceType,
  SPECIALTIES,
  UserProfile,
} from '../types';

interface EvidenceBankViewProps {
  profile: UserProfile;
  embedded?: boolean;
  onUseIdea: (idea: BankEvidenceIdea) => void;
}

export const EvidenceBankView: React.FC<EvidenceBankViewProps> = ({
  profile,
  embedded = false,
  onUseIdea,
}) => {
  const [query, setQuery] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>(profile.specialty);
  const [typeFilter, setTypeFilter] = useState<EvidenceType | 'all'>('all');
  const [standardFilter, setStandardFilter] = useState<number | 'all'>('all');
  const [onlySpecialized, setOnlySpecialized] = useState(false);

  const filteredIdeas = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = EVIDENCE_BANK.filter((idea) => {
      if (!idea.tracks.includes(profile.track)) return false;

      const isSpecialized = !idea.specialties.includes('all');
      if (onlySpecialized && !isSpecialized) return false;

      if (specialtyFilter !== 'all') {
        const matchesSp =
          idea.specialties.includes('all') || idea.specialties.includes(specialtyFilter);
        if (!matchesSp) return false;
      }

      if (typeFilter !== 'all' && idea.type !== typeFilter) return false;

      const ind = INDICATOR_MAP[idea.indicatorCode];
      if (standardFilter !== 'all' && ind?.standardId !== standardFilter) return false;

      if (q) {
        const hay = [
          idea.indicatorCode,
          idea.title,
          idea.description,
          ind?.text ?? '',
          ind?.subStandardTitle ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      const aSpec = !a.specialties.includes('all') ? 1 : 0;
      const bSpec = !b.specialties.includes('all') ? 1 : 0;
      if (aSpec !== bSpec) return bSpec - aSpec;
      return a.indicatorCode.localeCompare(b.indicatorCode);
    });
  }, [query, specialtyFilter, typeFilter, standardFilter, onlySpecialized, profile.track]);

  const specializedCount = useMemo(
    () => filteredIdeas.filter((i) => !i.specialties.includes('all')).length,
    [filteredIdeas]
  );

  const resetFilters = () => {
    setQuery('');
    setSpecialtyFilter('all');
    setTypeFilter('all');
    setStandardFilter('all');
    setOnlySpecialized(false);
  };

  return (
    <div className={embedded ? '' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8'}>
      {!embedded ? (
        <div className="border-b border-border-hairline pb-5">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
            بنك أفكار الشواهد
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            أفكار إرشادية تساعدك على اختيار شاهد مناسب من صفك — وليست قائمة مغلقة أو متطلباً رسمياً.
          </p>
        </div>
      ) : null}

      <div className={`${embedded ? '' : 'mt-4'} rounded-xl border border-accent/20 bg-accent-soft/60 px-4 py-3 text-xs leading-relaxed text-ink`}>
        <strong className="font-bold text-accent">ملاحظة مهمة حول التغطية: </strong>
        يحتوي البنك على <strong>45 فكرة عامة</strong> لجميع التخصصات، و<strong>5 أمثلة متخصصة فقط</strong> لكل تخصص من التخصصات الـ12 (وليست تغطية تخصصية كاملة لجميع المؤشرات الـ38). جميع العناصر أفكار مقترحة فقط ولا تُحفظ تلقائياً كشواهد؛ عند اختيارها ستُفتح نافذة النموذج لتكتب تفاصيل ممارستك الفعلية.
      </div>

      {/* Filters */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-border-hairline bg-surface p-4 md:grid-cols-4">
        <div className="relative md:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="ابحث في بنك أفكار الشواهد"
            placeholder="ابحث عن فكرة أو مؤشر (مثال: بطاقات خروج، تمايز، 1.2.1)..."
            className="min-h-[44px] w-full rounded-lg border border-border-strong bg-canvas py-2.5 pr-9 pl-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface"
          />
        </div>

        <div>
          <label htmlFor="bank-specialty" className="sr-only">تصفية حسب التخصص</label>
          <select
            id="bank-specialty"
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
          >
            <option value="all">جميع التخصصات</option>
            {SPECIALTIES.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="bank-type" className="sr-only">تصفية حسب نوع الدليل</label>
          <select
            id="bank-type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as EvidenceType | 'all')}
            className="min-h-[44px] w-full rounded-lg border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink"
          >
            <option value="all">جميع أنواع الشواهد</option>
            {Object.entries(EVIDENCE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Standard Filter Strip */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStandardFilter('all')}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              standardFilter === 'all'
                ? 'border-accent bg-accent text-white'
                : 'border-border-hairline bg-surface text-ink-secondary hover:text-ink'
            }`}
          >
            كل المعايير
          </button>
          {STANDARDS.map((std) => (
            <button
              key={std.id}
              type="button"
              onClick={() => setStandardFilter(std.id)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                standardFilter === std.id
                  ? 'border-accent bg-accent text-white'
                  : 'border-border-hairline bg-surface text-ink-secondary hover:text-ink'
              }`}
            >
              {std.shortTitle}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-[36px] items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlySpecialized}
              onChange={(e) => setOnlySpecialized(e.target.checked)}
              className="h-4 w-4 rounded accent-accent cursor-pointer"
            />
            <span>مقترحات مخصصة للتخصص فقط</span>
          </label>
          <p className="text-xs text-ink-muted tabular-nums">
            عرض {filteredIdeas.length} فكرة ({specializedCount} مخصصة)
          </p>
        </div>
      </div>

      {/* Results Grid */}
      {filteredIdeas.length === 0 ? (
        <div className="mt-5 rounded-xl border border-border-hairline bg-surface px-6 py-12 text-center">
          <p className="text-base font-bold text-ink">لا توجد أفكار تطابق خيارات التصفية</p>
          <p className="mt-1 text-sm text-ink-secondary">
            عدّل البحث أو اختر «جميع التخصصات» لإظهار كامل البنك.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer"
          >
            إعادة ضبط التصفية
          </button>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredIdeas.map((idea) => {
            const ind = INDICATOR_MAP[idea.indicatorCode];
            const isSpecialized = !idea.specialties.includes('all');
            return (
              <article
                key={idea.id}
                className="flex flex-col justify-between rounded-xl border border-border-hairline bg-surface p-4 sm:p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    <bdi dir="ltr" className="font-mono font-bold text-accent tabular-nums">
                      {idea.indicatorCode}
                    </bdi>
                    <span aria-hidden="true">·</span>
                    <span>{EVIDENCE_TYPE_LABELS[idea.type]}</span>
                    {isSpecialized ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-accent">
                          {idea.specialties[0]}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-base font-bold leading-snug text-ink">
                    {idea.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                    {idea.description}
                  </p>
                  {ind ? (
                    <div className="mt-3 rounded-lg bg-canvas p-2.5 text-xs leading-relaxed text-ink-secondary">
                      <p className="font-bold text-ink">سبب ارتباطه بالمؤشر {idea.indicatorCode}:</p>
                      <p className="mt-0.5">{ind.whatAssessorLooksFor}</p>
                    </div>
                  ) : null}
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    <span className="font-semibold text-ink-secondary">تنبيه الخصوصية: </span>
                    {idea.privacyTip}
                  </p>
                </div>

                <div className="mt-4 pt-1">
                  <button
                    type="button"
                    onClick={() => onUseIdea(idea)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-accent bg-surface px-3 py-2 text-xs font-bold text-accent transition-colors hover:bg-accent-soft sm:text-sm cursor-pointer"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>استخدم الفكرة في إضافة شاهد</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
