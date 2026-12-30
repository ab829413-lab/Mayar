import {
  EVIDENCE_TYPE_LABELS,
  EXPERIENCE_META,
  EvidenceItem,
  Indicator,
  IndicatorRecord,
  LinkValidationResult,
  MASTERY_META,
  MasteryLevel,
  PrivacyWarning,
  StandardGroup,
  TRACK_META,
  Track,
  UserProfile,
} from '../types';

export interface StandardStat {
  id: number;
  title: string;
  shortTitle: string;
  total: number;
  covered: number;
  evidencesCount: number;
  exceeding: number;
  workingAt: number;
  workingTowards: number;
}

export interface ProgressStats {
  totalIndicators: number;
  coveredIndicators: number;
  missingIndicators: number;
  percentCovered: number;
  totalEvidences: number;
  masteryCounts: Record<MasteryLevel, number>;
  experienceCounts: Record<1 | 2 | 3, number>;
  linkIssuesCount: number;
  privacyWarningsCount: number;
  byStandard: StandardStat[];
}

export interface FinalStatementRow {
  indicatorCode: string;
  indicatorText: string;
  standardId: number;
  standardTitle: string;
  subStandardCode: string;
  subStandardTitle: string;
  mastery: MasteryLevel;
  masteryLabel: string;
  evidenceCount: number;
  artifactCodes: string;
  evidences: EvidenceItem[];
  reflectionSummary: string;
}

export type StatusFilter = 'all' | 'missing' | 'covered' | MasteryLevel;

export function getAllowedExperiences(
  track: Track,
  institutionConfig?: UserProfile['institutionConfig']
): Array<1 | 2 | 3> {
  if (institutionConfig && (institutionConfig.experienceCount === 1 || institutionConfig.experienceCount === 2 || institutionConfig.experienceCount === 3)) {
    const nums: Array<1 | 2 | 3> = [];
    for (let i = 1; i <= institutionConfig.experienceCount; i += 1) {
      nums.push(i as 1 | 2 | 3);
    }
    return nums;
  }
  return track === Track.IN_SERVICE ? [1, 2] : [1, 2, 3];
}

export function getExperienceOptionLabel(
  num: 1 | 2 | 3,
  track: Track,
  institutionConfig?: UserProfile['institutionConfig']
): string {
  const custom = institutionConfig?.experiences?.find((e) => e.number === num);
  if (custom && custom.label.trim()) {
    const dur = custom.duration.trim();
    return dur ? `${custom.label.trim()} (${dur})` : custom.label.trim();
  }
  const meta = EXPERIENCE_META[num];
  const colorWord = meta.weeksHint.split(' ')[0];
  if (track === Track.IN_SERVICE) {
    return num === 1
      ? `الخبرة الأولى (${colorWord})`
      : num === 2
        ? `الخبرة الثانية (${colorWord})`
        : meta.label;
  }
  return `${meta.shortLabel} (${colorWord})`;
}

export function getMasteryDisplay(
  level: MasteryLevel,
  track: Track = Track.PRE_SERVICE
): { label: string; shortLabel: string; textClass: string; bgClass: string } {
  const base = MASTERY_META[level];
  if (track === Track.IN_SERVICE) {
    switch (level) {
      case MasteryLevel.NONE:
        return { ...base, label: 'لم يُقيَّم بعد', shortLabel: 'لم يُقيَّم بعد' };
      case MasteryLevel.WORKING_TOWARDS:
        return { ...base, label: 'مبتدئ', shortLabel: 'مبتدئ' };
      case MasteryLevel.WORKING_AT:
        return { ...base, label: 'متمكن', shortLabel: 'متمكن' };
      case MasteryLevel.EXCEEDING:
        return { ...base, label: 'خبير', shortLabel: 'خبير' };
    }
  }
  return base;
}

export function buildArtifactCode(
  indicatorCode: string,
  experience: 1 | 2 | 3,
  title: string
): string {
  const cleaned = title
    .trim()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 26)
    .replace(/-+$/, '');
  const slug = cleaned || 'دليل';
  return `${indicatorCode}_${slug}_خ${experience}`;
}

function matchesHost(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function validateEvidenceLink(rawUrl: string): LinkValidationResult {
  const url = rawUrl.trim();
  if (!url) {
    return {
      status: 'empty',
      provider: 'none',
      message: 'لم يُضَف رابط بعد (اختياري الآن، ضروري عند التسليم).',
      actionTip: 'ارفع الملف على OneDrive أو Google Drive ثم الصق رابط المشاركة هنا.',
    };
  }

  // Detect local filesystem paths mistakenly pasted by students
  if (/^[a-zA-Z]:\\/.test(url) || url.startsWith('file://') || url.startsWith('/Users/')) {
    return {
      status: 'invalid',
      provider: 'local',
      message: 'هذا مسار ملف على جهازك الشخصي ولن يفتح للمشرف.',
      actionTip: 'ارفع الملف إلى مجلد OneDrive أولًا، ثم انسخ رابط المشاركة السحابي.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return {
      status: 'invalid',
      provider: 'other',
      message: 'صيغة الرابط غير صحيحة.',
      actionTip: 'تأكد أن الرابط يبدأ بـ https:// وأنه منسوخ بالكامل.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      status: 'invalid',
      provider: 'other',
      message: 'يجب أن يكون الرابط من نوع ويب (https://).',
      actionTip: 'انسخ رابط المشاركة المباشر من المتصفح.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const full = `${parsed.pathname}${parsed.search}`.toLowerCase();

  if (matchesHost(host, 'sharepoint.com')) {
    const looksShared =
      full.includes('/:f:/') ||
      full.includes('/:w:/') ||
      full.includes('/:b:/') ||
      full.includes('/:p:/') ||
      full.includes('guestaccess') ||
      full.includes('share=');
    return {
      status: 'warning',
      provider: 'sharepoint',
      message: looksShared
        ? 'صيغة رابط SharePoint / OneDrive صحيحة — صلاحية المشاركة غير مؤكدة تلقائياً.'
        : 'صيغة رابط SharePoint صحيحة لكنه قد يكون داخلياً غير مشارك خارجياً.',
      actionTip: looksShared
        ? 'افتح الرابط من نافذة متخفية (Incognito) للتأكد أنه يفتح دون تسجيل دخول أو كلمة مرور.'
        : 'من OneDrive اضغط «مشاركة» ← غيّر الإعداد إلى «أي شخص لديه الرابط» أو بريد المشرف، ثم اختبره في نافذة متخفية.',
    };
  }

  if (matchesHost(host, 'onedrive.live.com') || matchesHost(host, '1drv.ms')) {
    const isShortShared =
      matchesHost(host, '1drv.ms') || full.includes('resid=') || full.includes('authkey=');
    return {
      status: isShortShared ? 'ok' : 'warning',
      provider: 'onedrive',
      message: isShortShared
        ? 'صيغة رابط OneDrive صحيحة (صلاحية المشاركة غير مؤكدة تلقائياً).'
        : 'صيغة رابط OneDrive صحيحة لكنه قد يكون خاصاً بحسابك فقط.',
      actionTip: isShortShared
        ? 'افتح الرابط من نافذة متخفية (Incognito) للتأكد أن الملف داخل مجلد المعيار بصلاحية «عرض».'
        : 'استخدم زر «مشاركة ← نسخ الرابط» بدل عنوان المتصفح، ثم اختبره من نافذة متخفية.',
    };
  }

  if (matchesHost(host, 'drive.google.com') || matchesHost(host, 'docs.google.com')) {
    const isPublic = full.includes('usp=sharing') || full.includes('usp=drive_link');
    return {
      status: isPublic ? 'ok' : 'warning',
      provider: 'google_drive',
      message: isPublic
        ? 'صيغة رابط Google Drive صحيحة (صلاحية المشاركة غير مؤكدة تلقائياً).'
        : 'صيغة رابط Google Drive صحيحة — تحقق من صلاحيات العرض.',
      actionTip:
        'اضغط «مشاركة» واختر: أي شخص لديه الرابط (عارض)، ثم افتح الرابط في نافذة متخفية (Incognito) للتأكد.',
    };
  }

  if (matchesHost(host, 'sway.office.com') || matchesHost(host, 'sway.cloud.microsoft')) {
    return {
      status: 'warning',
      provider: 'sway',
      message: 'صيغة رابط Microsoft Sway صحيحة — صلاحية المشاركة غير مؤكدة تلقائياً.',
      actionTip:
        'اضبط مشاركة Sway على «أي شخص لديه الرابط · للعرض فقط (View)» وليس Edit، واختبره في نافذة متخفية (Incognito) مع الروابط داخله.',
    };
  }

  if (matchesHost(host, 'youtube.com') || matchesHost(host, 'youtu.be')) {
    return {
      status: 'ok',
      provider: 'youtube',
      message: 'صيغة رابط YouTube صحيحة (صلاحية الفتح غير مؤكدة تلقائياً).',
      actionTip:
        'اجعل الفيديو «غير مدرج / Unlisted» لحماية خصوصية الصف، واختبر فتحه في نافذة متخفية (Incognito).',
    };
  }

  return {
    status: 'ok',
    provider: 'other',
    message: 'صيغة رابط ويب صحيحة (صلاحية الفتح غير مؤكدة تلقائياً).',
    actionTip: 'افتح الرابط من نافذة متخفية (Incognito) للتأكد أنه يفتح للمشرف دون تسجيل دخول.',
  };
}

export function checkPrivacyWarning(text: string): PrivacyWarning[] {
  const warnings: PrivacyWarning[] = [];
  if (!text || !text.trim()) return warnings;

  const seen = new Set<string>();
  const pushUnique = (warning: PrivacyWarning) => {
    const key = `${warning.reason}::${warning.match}`;
    if (seen.has(key)) return;
    seen.add(key);
    warnings.push(warning);
  };

  // Jordanian mobile number patterns: 077 / 078 / 079 + 7 digits
  const phoneRegex = /\b07[789][\s-]?\d{3}[\s-]?\d{4}\b|\b07[789]\d{7}\b/g;
  for (const m of text.matchAll(phoneRegex)) {
    pushUnique({
      severity: 'warning',
      reason: 'يحتوي النص على رقم هاتف قد يكون شخصياً.',
      match: m[0],
    });
  }

  // 10-digit national ID pattern
  const idRegex = /\b[129]\d{9}\b/g;
  for (const m of text.matchAll(idRegex)) {
    pushUnique({
      severity: 'warning',
      reason: 'يحتوي النص على رقم مكوّن من 10 خانات يشبه الرقم الوطني.',
      match: m[0],
    });
  }

  // Possible student full name mentions after "الطالب/الطالبة"
  const ignoredFirstWords = new Set(['في', 'على', 'من', 'داخل', 'بشكل', 'الذين', 'الذي', 'مع']);
  const studentNameRegex =
    /(?:الطالب|الطالبة|التلميذ|التلميذة)\s+([\u0600-\u06FF]{2,}\s+[\u0600-\u06FF]{2,})/g;
  for (const m of text.matchAll(studentNameRegex)) {
    const candidate = m[1];
    const firstWord = candidate.split(/\s+/)[0];
    if (!ignoredFirstWords.has(firstWord)) {
      pushUnique({
        severity: 'warning',
        reason: 'انتبه: يبدو أن النص يذكر اسم طالب. استبدله برمز مثل «طالب أ» لحماية الخصوصية.',
        match: m[0],
      });
    }
  }

  return warnings;
}

export function calculateProgressStats(
  standards: StandardGroup[],
  records: Record<string, IndicatorRecord>
): ProgressStats {
  const masteryCounts: Record<MasteryLevel, number> = {
    [MasteryLevel.NONE]: 0,
    [MasteryLevel.WORKING_TOWARDS]: 0,
    [MasteryLevel.WORKING_AT]: 0,
    [MasteryLevel.EXCEEDING]: 0,
  };
  const experienceCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };

  let totalIndicators = 0;
  let coveredIndicators = 0;
  let totalEvidences = 0;
  let linkIssuesCount = 0;
  let privacyWarningsCount = 0;

  const byStandard: StandardStat[] = standards.map((std) => {
    let total = 0;
    let covered = 0;
    let evidencesCount = 0;
    let exceeding = 0;
    let workingAt = 0;
    let workingTowards = 0;

    for (const sub of std.subStandards) {
      for (const ind of sub.indicators) {
        total += 1;
        totalIndicators += 1;

        const rec = records[ind.code];
        const evidences = rec?.evidences ?? [];
        const mastery = rec?.mastery ?? MasteryLevel.NONE;

        if (evidences.length > 0) {
          covered += 1;
          coveredIndicators += 1;
          evidencesCount += evidences.length;
          totalEvidences += evidences.length;
        }

        // Keep mastery strictly separate from evidence presence:
        // having evidence never promotes an unrated indicator out of NONE.
        masteryCounts[mastery] += 1;
        if (mastery === MasteryLevel.EXCEEDING) exceeding += 1;
        else if (mastery === MasteryLevel.WORKING_AT) workingAt += 1;
        else if (mastery === MasteryLevel.WORKING_TOWARDS) workingTowards += 1;

        for (const ev of evidences) {
          experienceCounts[ev.experience] += 1;
          const linkCheck = validateEvidenceLink(ev.link);
          if (linkCheck.status === 'invalid' || linkCheck.status === 'empty') {
            linkIssuesCount += 1;
          }
          const priv = checkPrivacyWarning(
            `${ev.title} ${ev.link} ${ev.reflection} ${ev.mentorFeedback ?? ''}`
          );
          if (priv.length > 0) {
            privacyWarningsCount += 1;
          }
        }
      }
    }

    return {
      id: std.id,
      title: std.title,
      shortTitle: std.shortTitle,
      total,
      covered,
      evidencesCount,
      exceeding,
      workingAt,
      workingTowards,
    };
  });

  const missingIndicators = totalIndicators - coveredIndicators;
  const percentCovered =
    totalIndicators === 0 ? 0 : Math.round((coveredIndicators / totalIndicators) * 100);

  return {
    totalIndicators,
    coveredIndicators,
    missingIndicators,
    percentCovered,
    totalEvidences,
    masteryCounts,
    experienceCounts,
    linkIssuesCount,
    privacyWarningsCount,
    byStandard,
  };
}

export function filterIndicators(
  allIndicators: Indicator[],
  records: Record<string, IndicatorRecord>,
  query: string,
  standardFilter: number | 'all',
  statusFilter: StatusFilter
): Indicator[] {
  const q = query.trim().toLowerCase();

  return allIndicators.filter((ind) => {
    if (standardFilter !== 'all' && ind.standardId !== standardFilter) {
      return false;
    }

    const rec = records[ind.code];
    const evidences = rec?.evidences ?? [];
    const mastery = rec?.mastery ?? MasteryLevel.NONE;
    const isCovered = evidences.length > 0;

    if (statusFilter === 'missing' && isCovered) return false;
    if (statusFilter === 'covered' && !isCovered) return false;
    if (
      statusFilter !== 'all' &&
      statusFilter !== 'missing' &&
      statusFilter !== 'covered'
    ) {
      if (mastery !== statusFilter) return false;
    }

    if (q) {
      const hay = [
        ind.code,
        ind.text,
        ind.subStandardTitle,
        ind.standardTitle,
        ind.whatAssessorLooksFor,
        ...evidences.map((e) => `${e.title} ${e.reflection}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function buildFinalStatementRows(
  allIndicators: Indicator[],
  records: Record<string, IndicatorRecord>,
  track: Track = Track.PRE_SERVICE
): FinalStatementRow[] {
  return allIndicators.map((ind) => {
    const rec = records[ind.code];
    const evidences = rec?.evidences ?? [];
    // Keep mastery strictly separate from evidence existence.
    const mastery = rec?.mastery ?? MasteryLevel.NONE;

    const artifactCodes = evidences.map((e) => e.artifactCode).join(' ، ');
    const reflectionSummary = evidences
      .map((e) => e.reflection.trim())
      .filter(Boolean)
      .join(' | ');

    return {
      indicatorCode: ind.code,
      indicatorText: ind.text,
      standardId: ind.standardId,
      standardTitle: ind.standardTitle,
      subStandardCode: ind.subStandardCode,
      subStandardTitle: ind.subStandardTitle,
      mastery,
      masteryLabel: getMasteryDisplay(mastery, track).shortLabel,
      evidenceCount: evidences.length,
      artifactCodes,
      evidences,
      reflectionSummary,
    };
  });
}

export function generateOneDriveTreeText(
  standards: StandardGroup[],
  records: Record<string, IndicatorRecord>,
  profile: UserProfile,
  defaultExt = ''
): string {
  const cleanExt = defaultExt.trim().replace(/^\.+/, '');
  const rootName = `ملف_الإنجاز_${(profile.name || 'المعلم').trim().replace(/\s+/g, '_')}_${(profile.specialty || 'تخصص').trim().replace(/\s+/g, '_')}`;
  const lines: string[] = [
    `${rootName}/`,
    `├── 00_الغلاف_والبيان_الختامي/`,
    `│   ├── الغلاف_والفهرس.docx`,
    `│   ├── أداة_التقييم_الذاتي.xlsx`,
    `│   ├── البيان_الختامي_المقترح.doc`,
    `│   └── فلسفة_التعليم_والسيرة_المهنية.docx`,
  ];

  standards.forEach((std, stdIdx) => {
    const isLastStd = stdIdx === standards.length - 1;
    const prefixStd = isLastStd ? '└──' : '├──';
    const childIndent = isLastStd ? '    ' : '│   ';
    const folderStd = `0${std.id}_${std.shortTitle.replace(/\s+/g, '_')}`;
    lines.push(`${prefixStd} ${folderStd}/`);

    std.subStandards.forEach((sub, subIdx) => {
      const isLastSub = subIdx === std.subStandards.length - 1;
      const prefixSub = isLastSub ? '└──' : '├──';
      const fileIndent = `${childIndent}${isLastSub ? '    ' : '│   '}`;
      const folderSub = `${sub.code}_${sub.title.replace(/\s+/g, '_')}`;
      lines.push(`${childIndent}${prefixSub} ${folderSub}/`);

      const subEvidences = sub.indicators.flatMap((ind) => records[ind.code]?.evidences ?? []);
      subEvidences.forEach((ev, evIdx) => {
        const isLastEv = evIdx === subEvidences.length - 1;
        const prefixEv = isLastEv ? '└──' : '├──';
        const suffix =
          ev.type === 'video_link' ? ' (رابط فيديو)' : cleanExt ? `.${cleanExt}` : '';
        lines.push(`${fileIndent}${prefixEv} ${ev.artifactCode}${suffix}`);
      });
    });
  });

  return lines.join('\n');
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeWebUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateWordHtmlReport(
  profile: UserProfile,
  rows: FinalStatementRow[],
  stats: ProgressStats
): string {
  const trackLabel = TRACK_META[profile.track].label;
  const dateStr = new Date().toLocaleDateString('ar-JO');

  const expBadgeStyle = (exp: 1 | 2 | 3): string => {
    if (exp === 1) {
      return 'background-color:#FEF3C7;color:#92400E;padding:1px 6px;border-radius:3px;font-weight:bold;';
    }
    if (exp === 2) {
      return 'background-color:#DBEAFE;color:#1E40AF;padding:1px 6px;border-radius:3px;font-weight:bold;';
    }
    return 'background-color:#E6F4F1;color:#0E5A52;padding:1px 6px;border-radius:3px;font-weight:bold;';
  };

  const tableRowsHtml = rows
    .map((r) => {
      const evDetail = r.evidences.length
        ? r.evidences
            .map((ev) => {
              const href = ev.link ? safeWebUrl(ev.link) : null;
              const linkHtml = href
                ? `<br/><a href="${escapeHtml(href)}" target="_blank" style="color:#0E5A52;font-weight:bold;text-decoration:underline;">فتح الدليل ↗</a> <span dir="ltr" style="font-size:8pt;color:#64748B;">(${escapeHtml(href)})</span>`
                : ev.link
                  ? `<br/><span dir="ltr" style="font-size:9pt;color:#b45309;">رابط غير مكتمل: ${escapeHtml(ev.link)}</span>`
                  : '';
              return `<div><strong>${escapeHtml(ev.artifactCode)}</strong> — ${escapeHtml(ev.title)} (${escapeHtml(EVIDENCE_TYPE_LABELS[ev.type])} · <span style="${expBadgeStyle(ev.experience)}">${escapeHtml(EXPERIENCE_META[ev.experience].shortLabel)}</span>)${linkHtml}</div>`;
            })
            .join('<hr style="border:0;border-top:1px solid #e2e8f0;margin:4px 0;"/>')
        : '<span style="color:#64748B;">لم يُضَف دليل بعد</span>';

      return `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:bold;white-space:nowrap;">${escapeHtml(r.indicatorCode)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.indicatorText)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:center;white-space:nowrap;">${escapeHtml(r.masteryLabel)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${evDetail}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(r.reflectionSummary || '—')}</td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>بيان تنظيمي مقترح لمعايير المعلمين — ${escapeHtml(profile.name || 'المعلم')}</title>
  <style>
    body { font-family: Arial, "Segoe UI", Tahoma, sans-serif; direction: rtl; color: #0F172A; line-height: 1.6; }
    h1 { color: #0E5A52; font-size: 18pt; margin-bottom: 4pt; }
    p.meta { color: #475569; font-size: 10pt; margin-top: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 12pt; font-size: 9.5pt; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th { background-color: #0E5A52; color: #FFFFFF; border: 1px solid #0E5A52; padding: 7px 8px; text-align: right; }
    td { vertical-align: top; }
    a { color: #0E5A52; }
  </style>
</head>
<body>
  <h1>بيان تنظيمي مقترح لتحقق معايير المعلمين</h1>
  <p class="meta">
    الاسم: ${escapeHtml(profile.name || '—')} | المسار: ${escapeHtml(trackLabel)} | التخصص: ${escapeHtml(profile.specialty || '—')} | الجهة: ${escapeHtml(profile.institution || '—')} | التاريخ: ${escapeHtml(dateStr)}
  </p>
  <p class="meta">
    ملخص التوثيق: <strong>${stats.coveredIndicators}</strong> من <strong>${stats.totalIndicators}</strong> مؤشرًا (${stats.percentCovered}%) — إجمالي الشواهد الموثّقة: <strong>${stats.totalEvidences}</strong> (نسبة التوثيق لا تعني جودة الأداء أو قبول المشرف)
  </p>
  <p style="font-size:9pt;margin:4pt 0 0;">
    دليل تلوين الخبرات المدرسية:
    <span style="${expBadgeStyle(1)}">الخبرة 1 (أصفر)</span> &nbsp;
    <span style="${expBadgeStyle(2)}">الخبرة 2 (أزرق)</span>${profile.track === Track.PRE_SERVICE ? ` &nbsp; <span style="${expBadgeStyle(3)}">الخبرة 3 (أخضر هادئ)</span>` : ''}
  </p>
  <table>
    <thead>
      <tr>
        <th>الرمز</th>
        <th>المؤشر</th>
        <th>المستوى</th>
        <th>الأدلة ورموز الملفات والروابط التشعبية</th>
        <th>التعليق التأملي القصير</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
  </table>
  <p style="font-size:8.5pt;color:#64748B;margin-top:14pt;">
    تنبيه مهم قبل التسليم: هذا بيان تنظيمي مقترح بصيغة Word (.doc) مبني من بياناتك فقط، وليس نموذجاً رسمياً معتمداً لجميع الجامعات — راجع قالب جامعتك أو أكاديميتك قبل الإرسال. تأكد من فتح كل رابط في نافذة تصفح خفي (Incognito) للتأكد من صلاحية العرض، ومن خلو الصور والنصوص والروابط من أسماء الطلبة أو وجوههم. (هيكل 3 مجالات و38 مؤشراً).
  </p>
</body>
</html>`;
}

function csvCell(val: string | number): string {
  const raw = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function generateCsvReport(rows: FinalStatementRow[]): string {
  const header = ['الرمز', 'المعيار الرئيسي', 'المعيار الفرعي', 'المؤشر الرسمي', 'مستوى الإتقان', 'عدد الأدلة', 'رموز الملفات', 'الروابط', 'التعليق التأملي'];
  const lines = [
    header.map(csvCell).join(','),
    ...rows.map((r) =>
      [
        r.indicatorCode,
        r.standardTitle,
        r.subStandardTitle,
        r.indicatorText,
        r.masteryLabel,
        r.evidenceCount,
        r.artifactCodes,
        r.evidences.map((e) => e.link).filter(Boolean).join(' | '),
        r.reflectionSummary,
      ]
        .map(csvCell)
        .join(',')
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}
