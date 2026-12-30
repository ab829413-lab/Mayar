import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileText,
  Folder,
  FolderTree,
  Info,
  Link2,
} from 'lucide-react';
import { ArtifactCode } from './ArtifactCode';
import {
  HIGHER_DIPLOMA_PORTFOLIO_COMPONENTS,
  ONEDRIVE_CHECKLIST,
  QRTA_CORE_DOCUMENTS,
  QRTA_OFFICIAL_TEMPLATES,
  SWAY_BLUEPRINT_CARDS,
} from '../data/evidenceBank';
import { ALL_INDICATORS, STANDARDS } from '../data/standards';
import { ExperienceNumber, IndicatorRecord, Track, UserProfile } from '../types';
import {
  buildArtifactCode,
  generateOneDriveTreeText,
  getAllowedExperiences,
  getExperienceOptionLabel,
  validateEvidenceLink,
} from '../utils/portfolio';

interface OneDrivePlannerViewProps {
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  checklist: Record<string, boolean>;
  onToggleChecklist: (id: string) => void;
  onNotify: (msg: string) => void;
  onBackToProfile?: () => void;
}

export const OneDrivePlannerView: React.FC<OneDrivePlannerViewProps> = ({
  profile,
  records,
  checklist,
  onToggleChecklist,
  onNotify,
  onBackToProfile,
}) => {
  const [testUrl, setTestUrl] = useState('');
  const [namingCode, setNamingCode] = useState(ALL_INDICATORS[0].code);
  const [namingExp, setNamingExp] = useState<ExperienceNumber>(1);
  const [namingTitle, setNamingTitle] = useState('أوراق عمل تمايز');
  const [namingExt, setNamingExt] = useState<string>('');

  const allowedExperiences = getAllowedExperiences(profile.track, profile.institutionConfig);

  const treeText = useMemo(
    () => generateOneDriveTreeText(STANDARDS, records, profile, namingExt),
    [records, profile, namingExt]
  );

  const linkCheck = useMemo(() => validateEvidenceLink(testUrl), [testUrl]);

  const generatedBaseCode = useMemo(
    () => buildArtifactCode(namingCode, allowedExperiences.includes(namingExp) ? namingExp : 1, namingTitle),
    [namingCode, namingExp, namingTitle, allowedExperiences]
  );

  const generatedName = namingExt ? `${generatedBaseCode}.${namingExt}` : generatedBaseCode;

  const completedCount = ONEDRIVE_CHECKLIST.filter((c) => checklist[c.id]).length;

  const copyText = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(successMessage);
    } catch {
      onNotify('تعذر النسخ التلقائي؛ حدد النص وانسخه يدوياً.');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:py-8">
      {onBackToProfile ? (
        <button
          type="button"
          onClick={onBackToProfile}
          className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-bold text-accent md:hidden cursor-pointer"
        >
          <span>← العودة إلى ملفي</span>
        </button>
      ) : null}

      <div className="border-b border-border-hairline pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">
              منظم الملفات
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
              يساعدك على ترتيب مجلدات Google Drive أو OneDrive وفحص صيغة الروابط قبل التسليم (لا يتحقق تلقائياً من صلاحيات الفتح).
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(treeText, 'تم نسخ مخطط المجلدات بنجاح.')}
            className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-hover sm:w-auto cursor-pointer"
          >
            <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>نسخ المخطط</span>
          </button>
        </div>

        {/* Concise 3-item framing */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs leading-relaxed">
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <strong className="block text-accent">1. ما الذي سينظمه؟</strong>
            <span className="mt-0.5 block text-ink-secondary">
              مجلدات ملف الإنجاز حسب المعايير الثلاثة والغلاف والبيان الختامي.
            </span>
          </div>
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <strong className="block text-accent">2. كيف ينظم الأدلة؟</strong>
            <span className="mt-0.5 block text-ink-secondary">
              يعطي كل شاهد رمز ملف موحّداً ليسهل على المشرف فتحه بسرعة.
            </span>
          </div>
          <div className="rounded-xl border border-border-hairline bg-surface p-3.5">
            <strong className="block text-accent">3. ماذا تفعل الآن؟</strong>
            <span className="mt-0.5 block text-ink-secondary">
              اضغط «نسخ المخطط» ثم أنشئ المجلدات يدوياً على حسابك في السحابة.
            </span>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* Start Column: Link Tester + Filename Generator + Checklist */}
        <div className="space-y-6">
          {/* Quick OneDrive/Drive Link Tester */}
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 className="text-base font-bold text-ink">فاحص رابط المشاركة قبل التسليم</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              الصق رابط ملفك من OneDrive أو SharePoint أو Google Drive أو Microsoft Sway أو YouTube لنتحقق من صيغته فقط ونذكّرك بمراجعة صلاحية الفتح يدوياً.
            </p>
            <div className="mt-3">
              <label htmlFor="quick-link-test" className="sr-only">رابط الملف للفحص</label>
              <input
                id="quick-link-test"
                type="text"
                dir="ltr"
                value={testUrl}
                onChange={(e) => setTestUrl(e.target.value)}
                placeholder="https://onedrive.live.com/..."
                className="w-full rounded-lg border border-border-strong bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface sm:text-sm"
              />
            </div>

            <div
              className={`mt-3 flex items-start gap-2.5 rounded-lg p-3 text-xs leading-relaxed ${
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
            <p className="mt-2.5 text-[11px] leading-relaxed text-ink-muted">
              ملاحظة تقنية: يفحص المتصفح صيغة الرابط فقط ولا يمكنه التأكد تلقائياً من إعدادات المشاركة الفعلية داخل OneDrive أو Drive؛ لذا اختبر كل رابط في نافذة تصفح خفي قبل التسليم.
            </p>

            <details className="mt-3 border-t border-border-hairline pt-3 group">
              <summary className="flex items-center justify-between gap-2 text-xs font-semibold text-accent cursor-pointer list-none">
                <span>كيف أنشئ رابط دليل يفتح للمشرف (OneDrive / Google Drive / Microsoft Sway)؟</span>
                <span className="text-[11px] font-medium group-open:hidden">عرض الخطوات</span>
                <span className="hidden text-[11px] font-medium text-ink-muted group-open:inline">إخفاء</span>
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 text-[11px] leading-relaxed text-ink-secondary">
                <div className="rounded-lg bg-canvas p-3">
                  <p className="font-bold text-ink">OneDrive</p>
                  <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                    <li>اجمع الملفات في مجلد واحد منظّم ثم ارفع <strong>المجلد كاملاً</strong> إلى OneDrive بدل الرفع العشوائي.</li>
                    <li>افتح إعدادات مشاركة المجلد أو الملف (⋮ ← <strong>مشاركة Share</strong>).</li>
                    <li>اختر <strong>أي شخص لديه الرابط يمكنه العرض (View)</strong> — أو بريد المشرف إذا اشترطت الجامعة ذلك.</li>
                    <li>اضغط <strong>نسخ الرابط</strong>، وللربط داخل Word حدّد اسم المهمة ثم اضغط <bdi dir="ltr" className="font-mono">Ctrl + K</bdi> (إدراج ← ارتباط تشعبي).</li>
                  </ol>
                </div>
                <div className="rounded-lg bg-canvas p-3">
                  <p className="font-bold text-ink">Google Drive</p>
                  <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                    <li>ارفع الملف إلى مجلد الخبرة داخل Google Drive.</li>
                    <li>اضغط ⋮ ثم <strong>مشاركة (Share)</strong> ← <strong>الوصول العام</strong>.</li>
                    <li>غيّر الإعداد من «مقيد» إلى <strong>أي شخص لديه الرابط · مُشاهد (Viewer)</strong>.</li>
                    <li>اضغط <strong>نسخ الرابط</strong> ثم اختبره من حساب آخر أو نافذة تصفح خفي.</li>
                  </ol>
                </div>
                <div className="rounded-lg bg-canvas p-3 sm:col-span-2">
                  <p className="font-bold text-ink">Microsoft Sway (ملف الإنجاز التفاعلي)</p>
                  <ol className="mt-1.5 list-decimal space-y-1 ps-4">
                    <li>ادخل إلى <bdi dir="ltr" className="font-mono">office.com</bdi> بحسابك الجامعي ← قائمة التطبيقات ← <strong>Sway</strong> ← <strong>Create New</strong>، وقسّم الملف بمحاور واضحة (Heading / Text / Media / Stack للصور).</li>
                    <li>إذا تغيّر تنسيق شهادة أو جدول Word/PDF عند رفعه، حوّل الصفحات إلى صور JPG واضحة، واكتب اسم الدليل في الروابط بدل «اضغط هنا».</li>
                    <li>لإدراج فيديو YouTube استخدم <strong>Share ← Embed</strong> ثم الصقه في <strong>Media ← Embed</strong>؛ ولا تنسَ طمس أسماء وصور الطلبة.</li>
                    <li>اضغط <strong>Play</strong> للمعاينة، ثم <strong>Share ← Anyone with the link · View</strong> (وليس Edit)، وتأكد أن كل رابط Drive أو OneDrive داخلي مفتوح أيضاً.</li>
                  </ol>
                </div>
              </div>
            </details>
          </section>

          {/* Standardized Filename Generator */}
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-bold text-ink">مولّد أسماء الملفات الموحدة</h2>
            <p className="mt-1 text-xs text-ink-secondary">
              تسمية الملفات بهذا التنسيق تساعد المشرف على إيجاد أي شاهد في ثوانٍ.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="name-ind" className="block text-xs font-semibold text-ink">
                  المؤشر
                </label>
                <select
                  id="name-ind"
                  value={namingCode}
                  onChange={(e) => setNamingCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-2.5 py-2 font-mono text-xs text-ink"
                >
                  {ALL_INDICATORS.map((ind) => (
                    <option key={ind.code} value={ind.code}>
                      {ind.code}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="name-exp" className="block text-xs font-semibold text-ink">
                  الخبرة
                </label>
                <select
                  id="name-exp"
                  value={allowedExperiences.includes(namingExp) ? namingExp : allowedExperiences[0]}
                  onChange={(e) => setNamingExp(Number(e.target.value) as ExperienceNumber)}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-2.5 py-2 text-xs text-ink"
                >
                  {allowedExperiences.map((n) => (
                    <option key={n} value={n}>
                      {getExperienceOptionLabel(n, profile.track, profile.institutionConfig)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="name-title" className="block text-xs font-semibold text-ink">
                  وصف قصير
                </label>
                <input
                  id="name-title"
                  type="text"
                  value={namingTitle}
                  onChange={(e) => setNamingTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-2.5 py-2 text-xs text-ink"
                />
              </div>

              <div>
                <label htmlFor="name-ext" className="block text-xs font-semibold text-ink">
                  الامتداد (اختياري)
                </label>
                <select
                  id="name-ext"
                  value={namingExt}
                  onChange={(e) => setNamingExt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-2.5 py-2 font-mono text-xs text-ink"
                >
                  <option value="">بدون امتداد</option>
                  <option value="pdf">.pdf</option>
                  <option value="docx">.docx</option>
                  <option value="pptx">.pptx</option>
                  <option value="xlsx">.xlsx</option>
                  <option value="jpg">.jpg</option>
                  <option value="mp4">.mp4</option>
                </select>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-canvas px-3.5 py-2.5">
              <div className="min-w-0 truncate">
                <ArtifactCode
                  code={generatedBaseCode}
                  extension={namingExt || undefined}
                  className="font-semibold text-accent"
                />
              </div>
              <button
                type="button"
                onClick={() => copyText(generatedName, 'تم نسخ اسم الملف الموحد.')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>نسخ</span>
              </button>
            </div>
          </section>

          {/* Pre-submission Sharing & Privacy Checklist */}
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">قائمة التحقق قبل التسليم النهائي</h2>
              <span className="text-xs font-semibold text-accent tabular-nums">
                {completedCount} من {ONEDRIVE_CHECKLIST.length}
              </span>
            </div>

            <ul className="mt-4 divide-y divide-border-hairline">
              {ONEDRIVE_CHECKLIST.map((item) => {
                const checked = Boolean(checklist[item.id]);
                return (
                  <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleChecklist(item.id)}
                        className="mt-1 h-4 w-4 shrink-0 rounded accent-accent cursor-pointer"
                      />
                      <div>
                        <span
                          className={`block text-sm font-semibold ${
                            checked ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-ink-secondary">
                          {item.detail}
                        </span>
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Copyable Microsoft Sway E-Portfolio Blueprint */}
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-ink">
                  هيكل بطاقات Microsoft Sway (جاهز للنسخ)
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  رتّب ملف الإنجاز الإلكتروني التفاعلي بهذه البطاقات السبع، والصق بطاقات المعايير من تبويب «خريطة المعايير».
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const text = SWAY_BLUEPRINT_CARDS.map(
                    (c, i) => `${i + 1}. ${c.heading} [${c.cardType}]\n   ${c.details}`
                  ).join('\n\n');
                  void copyText(text, 'تم نسخ هيكل بطاقات Microsoft Sway كاملاً.');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>نسخ هيكل Sway</span>
              </button>
            </div>
            <ol className="mt-4 space-y-2">
              {SWAY_BLUEPRINT_CARDS.map((card, idx) => (
                <li
                  key={card.heading}
                  className="rounded-lg border border-border-hairline bg-canvas px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      {idx + 1}. {card.heading}
                    </span>
                    <span dir="ltr" className="font-mono text-xs text-accent">
                      {card.cardType}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-ink-secondary">{card.details}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Real Portfolio Core Forms Reference */}
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <h2 className="text-base font-bold text-ink">مكونات ملف الإنجاز الأساسية والنماذج المتكررة</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              أمثلة شائعة مبنية على نماذج متداولة في الجامعة الأردنية وأكاديمية الملكة رانيا؛ راجع متطلبات جامعتك أو أكاديميتك للتأكد مما ينطبق على دفعتك.
            </p>
            <div className="mt-4 space-y-4">
              {profile.track === Track.PRE_SERVICE ? (
                <div className="rounded-lg bg-canvas p-3.5">
                  <h3 className="text-xs font-bold text-accent">
                    مثال متداول: المكونات الأساسية في الدبلوم العالي (الجامعة الأردنية)
                  </h3>
                  <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2 list-disc ps-5 text-xs leading-relaxed text-ink-secondary">
                    {HIGHER_DIPLOMA_PORTFOLIO_COMPONENTS.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {QRTA_CORE_DOCUMENTS.map((group) => (
                <div key={group.group}>
                  <h3 className="text-xs font-bold text-accent">
                    {group.group} (مثال شائع — يُراجع مع المشرف)
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 ps-5 text-xs leading-relaxed text-ink-secondary">
                    {group.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}

              {profile.track === Track.IN_SERVICE ? (
                <div className="rounded-lg bg-canvas p-3.5">
                  <h3 className="text-xs font-bold text-ink">
                    مثال متداول من الدبلوم العالي — للمقارنة فقط
                  </h3>
                  <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2 list-disc ps-5 text-xs leading-relaxed text-ink-secondary">
                    {HIGHER_DIPLOMA_PORTFOLIO_COMPONENTS.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <details className="rounded-lg border border-border-hairline bg-canvas p-3 group">
                <summary className="flex items-center justify-between gap-2 text-xs font-bold text-ink cursor-pointer list-none">
                  <span>هيكل القوالب الرسمية (الملاحظة الصفية · الجلسة الإرشادية · دراسة الحالة)</span>
                  <span className="text-[11px] font-medium text-accent group-open:hidden">عرض</span>
                  <span className="hidden text-[11px] font-medium text-ink-muted group-open:inline">إخفاء</span>
                </summary>
                <div className="mt-3 space-y-3 text-xs leading-relaxed text-ink-secondary">
                  {QRTA_OFFICIAL_TEMPLATES.map((tpl) => (
                    <div key={tpl.title} className="rounded-md border border-border-hairline bg-surface p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold text-ink">{tpl.title}</h4>
                        <span dir="ltr" className="font-mono text-[10px] text-ink-muted">{tpl.code}</span>
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 ps-4 text-[11px]">
                        {tpl.sections.map((sec) => (
                          <li key={sec}>{sec}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          </section>
        </div>

        {/* End Column: Live Recommended OneDrive Folder Tree */}
        <section className="lg:sticky lg:top-20 rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
            <div className="flex items-center gap-2">
              <FolderTree className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 className="text-base font-bold text-ink">هيكل مجلدات OneDrive الموصى به</h2>
            </div>
            <button
              type="button"
              onClick={() => copyText(treeText, 'تم نسخ هيكل المجلدات.')}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>نسخ الهيكل</span>
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
            هذا <strong className="text-ink">مخطط نصي للنسخ فقط</strong> ولا ينشئ مجلدات تلقائياً داخل حسابك في OneDrive أو Google Drive. أنشئ المجلدات نفسها يدوياً على السحابة ثم شارك المجلد الرئيسي بصلاحية العرض.
            {' '}(وإذا فضّل مشرفك ترتيباً حسب نوع الملف، يمكنك تقسيم مجلد العام الدراسي إلى: <span className="font-medium text-ink">الخطط · الصور · الفيديوهات · الشهادات والأنشطة</span>.)
          </p>

          <div className="mt-4 max-h-[560px] overflow-auto rounded-lg border border-border-hairline bg-canvas p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-ink">
              <Folder className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                ملف الإنجاز — {profile.name || 'المعلم'} ({profile.specialty})
              </span>
            </div>

            <ul className="mt-3 space-y-3 border-r border-border-strong pr-3.5 mr-2">
              <li>
                <div className="flex items-center gap-1.5 font-semibold text-ink">
                  <Folder className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                  <span>00_الغلاف_والبيان_الختامي</span>
                </div>
                <ul className="mt-1.5 space-y-1 pr-5 text-ink-secondary">
                  {['الغلاف_والفهرس.docx', 'أداة_التقييم_الذاتي.xlsx', 'البيان_الختامي_المقترح.doc', 'فلسفة_التعليم_والسيرة_المهنية.docx'].map((f) => (
                    <li key={f} className="flex items-center gap-1.5">
                      <FileText className="h-3 w-3 shrink-0 text-ink-muted" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </li>

              {STANDARDS.map((std) => (
                <li key={std.id}>
                  <div className="flex items-center gap-1.5 font-semibold text-ink">
                    <Folder className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span>0{std.id}_{std.shortTitle.replace(/\s+/g, '_')}</span>
                  </div>
                  <ul className="mt-2 space-y-2 border-r border-border-hairline pr-3 mr-1.5">
                    {std.subStandards.map((sub) => {
                      const subEvs = sub.indicators.flatMap((ind) => records[ind.code]?.evidences ?? []);
                      return (
                        <li key={sub.code}>
                          <div className="flex items-center justify-between gap-2 text-ink-secondary">
                            <div className="flex items-center gap-1.5 font-medium">
                              <Folder className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                              <bdi dir="ltr" className="font-mono text-[11px] font-semibold text-ink">
                                {sub.code}
                              </bdi>
                              <span>{sub.title}</span>
                            </div>
                            <span className="text-[11px] text-ink-muted tabular-nums">
                              {subEvs.length === 0 ? 'فارغ' : `${subEvs.length} ${subEvs.length === 1 ? 'ملف' : 'ملفات'}`}
                            </span>
                          </div>
                          {subEvs.length > 0 ? (
                            <ul className="mt-1 space-y-1 pr-5">
                              {subEvs.map((ev) => (
                                <li key={ev.id} className="flex items-center gap-1.5 text-ink">
                                  <FileText className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
                                  <ArtifactCode
                                    code={ev.artifactCode}
                                    extension={ev.type === 'video_link' ? undefined : namingExt || undefined}
                                    className="text-[11px]"
                                  />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
