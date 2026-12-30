import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Cloud, FileSpreadsheet, FolderGit2, ShieldCheck } from 'lucide-react';
import {
  INSTITUTIONS,
  SPECIALTIES,
  TRACK_META,
  Track,
  UserProfile,
  getInstitutionPreset,
} from '../types';
import { TOTAL_INDICATORS_COUNT } from '../data/standards';
import { PWAInstallButton } from './PWAInstallButton';

interface OnboardingViewProps {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile, loadDemo: boolean) => void;
  onSignInGoogle?: () => Promise<void>;
  onOpenAdmin?: () => void;
  authBusy?: boolean;
  cloudMessage?: string | null;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  initialProfile,
  onComplete,
  onSignInGoogle,
  onOpenAdmin,
  authBusy = false,
  cloudMessage = null,
}) => {
  const [track, setTrack] = useState<Track>(initialProfile.track);
  const [specialty, setSpecialty] = useState<string>(initialProfile.specialty || SPECIALTIES[0]);
  const [institution, setInstitution] = useState<string>(initialProfile.institution || INSTITUTIONS[0]);
  const [customInstitution, setCustomInstitution] = useState<string>(
    initialProfile.institution && !INSTITUTIONS.includes(initialProfile.institution)
      ? initialProfile.institution
      : ''
  );
  const [name, setName] = useState<string>(initialProfile.name);
  const [error, setError] = useState<string>('');

  const effectiveInstitution =
    institution === '__other__' ? customInstitution.trim() : institution;
  const preset = getInstitutionPreset(effectiveInstitution);

  const handleTrackChange = (nextTrack: Track) => {
    setTrack(nextTrack);
    // Do NOT force-assign a specific university's name automatically unless user chooses it.
  };

  const handleSubmit = (e: React.FormEvent, loadDemo = false) => {
    e.preventDefault();
    if (!specialty.trim()) {
      setError('يرجى اختيار التخصص أو كتابته للمتابعة.');
      return;
    }
    if (!effectiveInstitution) {
      setError('يرجى اختيار الجامعة أو كتابة اسمها.');
      return;
    }
    setError('');
    const presetInfo = getInstitutionPreset(effectiveInstitution);
    onComplete(
      {
        name: name.trim(),
        track,
        specialty: specialty.trim(),
        institution: effectiveInstitution,
        cohort: initialProfile.cohort || '2026/2027',
        onboarded: true,
        institutionConfig: initialProfile.institutionConfig ?? {
          program: presetInfo.defaultProgram || TRACK_META[track].label,
          confirmed: false,
          experienceCount: track === Track.IN_SERVICE ? 2 : presetInfo.suggestedExperienceCount,
          experiences: [],
        },
      },
      loadDemo
    );
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:py-16">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
          {/* Editorial Value Proposition Column */}
          <div className="flex flex-col justify-between gap-7 py-1 sm:gap-10 sm:py-2">
            <div>
              <p className="text-sm font-semibold text-accent">معيار · الدبلوم المهني والعالي في الأردن</p>
              <h1 className="mt-2.5 text-[28px] font-bold leading-snug tracking-tight text-ink sm:mt-3 sm:text-4xl">
                اعرف الدليل المناسب لكل معيار، وسلّم ملف إنجازك بثقة.
              </h1>
              <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-ink-secondary sm:mt-4 sm:text-base">
                أداة عربية سهلة تساعدك على <strong>تنظيم ملف إنجازك بنفسك</strong> خطوة بخطوة: ربط أدلتك الصفية بالمؤشرات الرسمية الـ<span className="tabular-nums font-semibold">{TOTAL_INDICATORS_COUNT}</span>، التأكد من عمل الروابط، وتجهيز جدول البيان الختامي. <strong className="text-ink">تجربة مجانية لأول 3 أدلة وتصفح كامل للمعايير</strong>، ثم تفعيل دائم دفعة واحدة بدون اشتراك شهري.
              </p>

              {/* Mobile-first above-the-fold quick action */}
              <div className="mt-5 flex flex-col gap-2.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('onboarding-setup')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
                >
                  <span>ابدأ الآن — تجربة مجانية لـ 3 أدلة</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={(e) => handleSubmit(e, true)}
                  className="w-full rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
                >
                  جرّب مثالاً جاهزاً أولاً (بدون كتابة)
                </button>
              </div>

              <dl className="mt-7 divide-y divide-border-hairline border-y border-border-hairline sm:mt-10">
                <div className="flex items-start gap-4 py-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-ink">بنك أفكار إرشادية للشواهد</dt>
                    <dd className="mt-1 text-sm text-ink-secondary">
                      45 فكرة عامة لجميع التخصصات، إضافة إلى 5 أمثلة متخصصة لكل تخصص من التخصصات الـ12 لمساعدتك على اختيار شاهد مناسب من صفك.
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-4 py-4">
                  <FolderGit2 className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-ink">مخطط مجلدات وفاحص لصيغة الروابط</dt>
                    <dd className="mt-1 text-sm text-ink-secondary">
                      تسمية موحدة للملفات وفحص لصيغة الرابط مع تذكير بمراجعة صلاحيات المشاركة يدوياً (لا يفحص صلاحية الفتح تلقائياً).
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-4 py-4">
                  <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-semibold text-ink">بيان تنظيمي مقترح للتصدير إلى Word (.doc) وCSV</dt>
                    <dd className="mt-1 text-sm text-ink-secondary">
                      يُبنى جدولك من مدخلاتك الخاصة فقط — لا تفحص المنصة الأصالة أو الاستلال، ولا تغني عن مراجعة متطلبات جامعتك.
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            <div className="flex items-start gap-3 text-xs leading-relaxed text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <p>
                تُحفظ بياناتك محلياً على جهازك كخيار افتراضي، مع خيار المزامنة السحابية عبر Google بين الجوال والحاسوب. قد يُحفظ الاسم الاختياري الذي تدخله ضمن مستند ملفك، بينما لا نُخزّن بريدك الإلكتروني أو رقم هاتفك داخل مستندات الملف.
              </p>
            </div>
          </div>

          {/* Setup Form Surface */}
          <div className="flex items-center">
            <form
              id="onboarding-setup"
              onSubmit={(e) => handleSubmit(e, false)}
              className="w-full scroll-mt-4 rounded-xl border border-border-hairline bg-surface p-6 sm:p-8"
            >
              <h2 className="text-xl font-bold text-ink">إعداد مساحتك في دقيقة واحدة</h2>
              <p className="mt-1 text-sm text-ink-secondary">
                اختر مسارك وتخصصك لتظهر لك الخبرات المدرسية والأدلة الأنسب لك.
              </p>

              {/* Track Selection */}
              <fieldset className="mt-6">
                <legend className="text-sm font-semibold text-ink">المسار الدراسي</legend>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[Track.PRE_SERVICE, Track.IN_SERVICE].map((t) => {
                    const meta = TRACK_META[t];
                    const selected = track === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleTrackChange(t)}
                        className={`rounded-lg border p-3.5 text-right transition-colors cursor-pointer ${
                          selected
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-border-hairline bg-surface text-ink hover:border-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{meta.shortLabel}</span>
                          {selected ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-xs leading-relaxed text-ink-secondary">
                          {meta.institutionHint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Specialty */}
              <div className="mt-5">
                <label htmlFor="onb-specialty" className="block text-sm font-semibold text-ink">
                  التخصص / المبحث
                </label>
                <select
                  id="onb-specialty"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                >
                  {SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>

              {/* Institution */}
              <div className="mt-4">
                <label htmlFor="onb-institution" className="block text-sm font-semibold text-ink">
                  الجامعة أو الجهة
                </label>
                <select
                  id="onb-institution"
                  value={INSTITUTIONS.includes(institution) ? institution : '__other__'}
                  onChange={(e) => setInstitution(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent"
                >
                  {INSTITUTIONS.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                  <option value="__other__">جامعة أو جهة أخرى (اكتب الاسم)</option>
                </select>
                {institution === '__other__' ? (
                  <input
                    type="text"
                    value={customInstitution}
                    onChange={(e) => setCustomInstitution(e.target.value)}
                    placeholder="اكتب اسم الجامعة أو المؤسسة"
                    aria-label="اسم الجامعة أو المؤسسة"
                    className="mt-2 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                  />
                ) : null}
                <p
                  className={`mt-1.5 rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    preset.verified ? 'bg-canvas text-ink-secondary' : 'bg-warn-soft text-warn'
                  }`}
                >
                  {preset.sourceNote} يمكنك تعديل عدد الخبرات وأسماءها ومددها لاحقاً من «الإعدادات».
                </p>
              </div>

              {/* Optional Name */}
              <div className="mt-4">
                <label htmlFor="onb-name" className="block text-sm font-semibold text-ink">
                  اسمك (اختياري — يظهر في غلاف البيان الختامي)
                </label>
                <input
                  id="onb-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="اكتب اسمك كما تحب أن يظهر في الغلاف"
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>

              {error ? (
                <p role="alert" className="mt-3 text-sm font-medium text-danger">
                  {error}
                </p>
              ) : null}

              <div className="mt-7 flex flex-col gap-3">
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
                >
                  <span>بدء تنظيم ملفي</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={(e) => handleSubmit(e, true)}
                  className="w-full rounded-lg border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
                >
                  استعراض نموذج تجريبي جاهز (رياضيات · 6 أدلة)
                </button>
                {onSignInGoogle ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onSignInGoogle()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-accent disabled:opacity-60 cursor-pointer"
                  >
                    <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {authBusy
                        ? 'جارٍ فتح نافذة Google...'
                        : 'لدي ملف مزامن مسبقاً — الدخول عبر Google'}
                    </span>
                  </button>
                ) : null}
                {cloudMessage ? (
                  <p role="status" className="text-center text-xs text-ink-secondary">
                    {cloudMessage}
                  </p>
                ) : null}
                <PWAInstallButton variant="subtle" />
                {onOpenAdmin ? (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="mx-auto mt-1 text-xs font-medium text-ink-muted hover:text-accent hover:underline cursor-pointer"
                  >
                    لوحة الإدارة
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
