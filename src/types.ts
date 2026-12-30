export enum Track {
  PRE_SERVICE = 'pre_service',
  IN_SERVICE = 'in_service',
}

export enum MasteryLevel {
  NONE = 'none',
  WORKING_TOWARDS = 'working_towards',
  WORKING_AT = 'working_at',
  EXCEEDING = 'exceeding',
}

export enum EvidenceType {
  LESSON_PLAN = 'lesson_plan',
  STUDENT_WORK = 'student_work',
  OBSERVATION = 'observation',
  ASSESSMENT_TOOL = 'assessment_tool',
  VIDEO_LINK = 'video_link',
  DOCUMENT = 'document',
  REFLECTION = 'reflection',
  STAKEHOLDER = 'stakeholder',
}

export enum ActiveTab {
  HOME = 'home',
  STANDARDS = 'standards',
  EVIDENCES = 'evidences',
  BANK = 'bank',
  PROFILE = 'profile',
  STATEMENT = 'statement',
  ONEDRIVE = 'onedrive',
}

export type ExperienceNumber = 1 | 2 | 3;

export interface CustomExperienceConfig {
  number: ExperienceNumber;
  label: string;
  duration: string;
}

export interface InstitutionConfig {
  program: string;
  confirmed: boolean;
  experienceCount: 1 | 2 | 3;
  experiences: CustomExperienceConfig[];
}

export interface UserProfile {
  name: string;
  track: Track;
  specialty: string;
  institution: string;
  cohort: string;
  onboarded: boolean;
  /** Optional local/backup institutional configuration (excluded from strict cloud profile doc to preserve deployed Firestore rules). */
  institutionConfig?: InstitutionConfig;
}

export interface EvidenceTombstone {
  id: string;
  indicatorCode: string;
  deletedAt: number;
}

export interface EvidenceItem {
  id: string;
  indicatorCode: string;
  title: string;
  type: EvidenceType;
  experience: ExperienceNumber;
  date: string;
  link: string;
  artifactCode: string;
  reflection: string;
  mentorFeedback?: string;
  createdAtMs?: number;
  updatedAt?: number;
}

export interface IndicatorRecord {
  mastery: MasteryLevel;
  evidences: EvidenceItem[];
  updatedAt?: number;
}

export interface Indicator {
  code: string;
  text: string;
  subStandardCode: string;
  standardId: number;
  subStandardTitle: string;
  standardTitle: string;
  whatAssessorLooksFor: string;
}

export interface SubStandard {
  code: string;
  title: string;
  indicators: Array<{
    code: string;
    text: string;
    whatAssessorLooksFor: string;
  }>;
}

export interface StandardGroup {
  id: number;
  title: string;
  shortTitle: string;
  description: string;
  subStandards: SubStandard[];
}

export interface BankEvidenceIdea {
  id: string;
  indicatorCode: string;
  title: string;
  description: string;
  type: EvidenceType;
  specialties: string[]; // 'all' or specific specialty names
  tracks: Track[];
  recommendedExperience: ExperienceNumber;
  privacyTip: string;
}

export interface LinkValidationResult {
  status: 'empty' | 'ok' | 'warning' | 'invalid';
  provider: 'onedrive' | 'google_drive' | 'youtube' | 'sharepoint' | 'sway' | 'local' | 'other' | 'none';
  message: string;
  actionTip: string;
}

export interface PrivacyWarning {
  severity: 'warning';
  reason: string;
  match: string;
}

export interface PortfolioState {
  schemaVersion?: number;
  lastSyncedAt?: number;
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  checklist: Record<string, boolean>;
  deletedEvidences?: Record<string, EvidenceTombstone>;
}

export const TRACK_META: Record<Track, { label: string; shortLabel: string; maxExperiences: number; institutionHint: string; subtitle: string }> = {
  [Track.PRE_SERVICE]: {
    label: 'قبل الخدمة (الدبلوم العالي)',
    shortLabel: 'قبل الخدمة',
    maxExperiences: 3,
    institutionHint: 'تختلف عدد الخبرات ومددها حسب الجامعة (قابل للتعديل)',
    subtitle: 'تدريب ميداني متدرج — اضبط عدد الخبرات وأسماءها ومددها وفق برنامج جامعتك',
  },
  [Track.IN_SERVICE]: {
    label: 'أثناء الخدمة (الدبلوم المهني)',
    shortLabel: 'أثناء الخدمة',
    maxExperiences: 2,
    institutionHint: 'تُضبط تفاصيل الخبرات وفق الجهة أو البرنامج (قابل للتعديل)',
    subtitle: 'تطبيق مباشر داخل صفوفك الحالية — تأكد من متطلبات جهتك أو برنامجك',
  },
};

export const MASTERY_META: Record<MasteryLevel, { label: string; shortLabel: string; rank: number; textClass: string; bgClass: string }> = {
  [MasteryLevel.NONE]: {
    label: 'لم يُقيَّم بعد',
    shortLabel: 'لم يُقيَّم بعد',
    rank: 0,
    textClass: 'text-ink-muted',
    bgClass: 'bg-subtle',
  },
  [MasteryLevel.WORKING_TOWARDS]: {
    label: 'العمل نحو المعيار',
    shortLabel: 'العمل نحو',
    rank: 1,
    textClass: 'text-exp-1',
    bgClass: 'bg-exp-1-soft',
  },
  [MasteryLevel.WORKING_AT]: {
    label: 'العمل على المعيار',
    shortLabel: 'العمل على',
    rank: 2,
    textClass: 'text-exp-2',
    bgClass: 'bg-exp-2-soft',
  },
  [MasteryLevel.EXCEEDING]: {
    label: 'تخطّي المعيار',
    shortLabel: 'تخطّي',
    rank: 3,
    textClass: 'text-exp-3',
    bgClass: 'bg-exp-3-soft',
  },
};

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  [EvidenceType.LESSON_PLAN]: 'خطة درس',
  [EvidenceType.STUDENT_WORK]: 'عمل طالب مجهول',
  [EvidenceType.OBSERVATION]: 'نموذج ملاحظة صفية',
  [EvidenceType.ASSESSMENT_TOOL]: 'أداة تقويم وتحليل بيانات',
  [EvidenceType.VIDEO_LINK]: 'رابط فيديو / تدريس مصغر',
  [EvidenceType.DOCUMENT]: 'وثيقة رسمية / ملف',
  [EvidenceType.REFLECTION]: 'تأمل مكتوب',
  [EvidenceType.STAKEHOLDER]: 'توثيق تواصل / مجتمع',
};

export const EXPERIENCE_META: Record<ExperienceNumber, { label: string; shortLabel: string; colorClass: string; softBgClass: string; weeksHint: string }> = {
  1: {
    label: 'الخبرة المدرسية الأولى',
    shortLabel: 'الخبرة ١',
    colorClass: 'text-exp-1',
    softBgClass: 'bg-exp-1-soft',
    weeksHint: 'الأصفر في أداة التقييم الذاتي',
  },
  2: {
    label: 'الخبرة المدرسية الثانية',
    shortLabel: 'الخبرة ٢',
    colorClass: 'text-exp-2',
    softBgClass: 'bg-exp-2-soft',
    weeksHint: 'الأزرق في أداة التقييم الذاتي',
  },
  3: {
    label: 'الخبرة المدرسية الثالثة',
    shortLabel: 'الخبرة ٣',
    colorClass: 'text-exp-3',
    softBgClass: 'bg-exp-3-soft',
    weeksHint: 'الأخضر في أداة التقييم الذاتي',
  },
};

export const SPECIALTIES = [
  'الرياضيات',
  'العلوم',
  'اللغة العربية',
  'اللغة الإنجليزية',
  'معلم الصف',
  'الدراسات الاجتماعية',
  'التربية الإسلامية',
  'التربية المهنية',
  'التربية الرياضية',
  'التربية الفنية',
  'التربية الخاصة والإرشاد',
  'الحاسوب والتكنولوجيا',
];

export const INSTITUTIONS = [
  'الجامعة الأردنية',
  'الجامعة الأردنية — العقبة',
  'جامعة اليرموك',
  'الجامعة الهاشمية',
  'جامعة مؤتة',
  'أكاديمية الملكة رانيا لتدريب المعلمين',
];

export interface InstitutionPresetInfo {
  name: string;
  verified: boolean;
  defaultProgram: string;
  suggestedExperienceCount: 1 | 2 | 3;
  sourceNote: string;
  durationNote: string;
}

export const INSTITUTION_PRESETS: Record<string, InstitutionPresetInfo> = {
  'الجامعة الأردنية': {
    name: 'الجامعة الأردنية',
    verified: true,
    defaultProgram: 'الدبلوم العالي لإعداد المعلمين (قبل الخدمة)',
    suggestedExperienceCount: 3,
    sourceNote: 'تتوفر في المنصة أمثلة صور ووثائق خاصة بدليل الجامعة الأردنية فقط.',
    durationNote: 'المدد الزمنية لكل خبرة غير موثّقة آلياً هنا — يُرجى تأكيدها مع البرنامج.',
  },
  'أكاديمية الملكة رانيا لتدريب المعلمين': {
    name: 'أكاديمية الملكة رانيا لتدريب المعلمين',
    verified: true,
    defaultProgram: 'الدبلوم المهني لإعداد وتأهيل المعلمين (أثناء الخدمة)',
    suggestedExperienceCount: 2,
    sourceNote: 'يتوفر في المنصة سلّم التقييم الملخّص من أداة QRTA (V1.0).',
    durationNote: 'المدد الزمنية لكل خبرة غير موثّقة آلياً هنا — يُرجى تأكيدها مع الأكاديمية.',
  },
  'الجامعة الأردنية — العقبة': {
    name: 'الجامعة الأردنية — العقبة',
    verified: false,
    defaultProgram: 'الدبلوم العالي لإعداد المعلمين',
    suggestedExperienceCount: 3,
    sourceNote: 'لا تتوفر بيانات موثقة منفصلة لهذا الفرع داخل المنصة — لا تُنسب له متطلبات جامعة أخرى تلقائياً.',
    durationNote: 'إعداد يحتاج إلى تأكيد: أدخل عدد الخبرات وأسماءها ومددها حسب دليل برنامجك.',
  },
  'جامعة اليرموك': {
    name: 'جامعة اليرموك',
    verified: false,
    defaultProgram: 'الدبلوم العالي لإعداد المعلمين',
    suggestedExperienceCount: 3,
    sourceNote: 'لا تتوفر بيانات موثقة خاصة بجامعة اليرموك داخل المنصة — لا تُنسب لها متطلبات الجامعة الأردنية أو QRTA.',
    durationNote: 'إعداد يحتاج إلى تأكيد: أدخل عدد الخبرات وأسماءها ومددها حسب دليل برنامجك.',
  },
  'الجامعة الهاشمية': {
    name: 'الجامعة الهاشمية',
    verified: false,
    defaultProgram: 'الدبلوم العالي لإعداد المعلمين',
    suggestedExperienceCount: 3,
    sourceNote: 'لا تتوفر بيانات موثقة خاصة بالجامعة الهاشمية داخل المنصة — لا تُنسب لها متطلبات الجامعة الأردنية أو QRTA.',
    durationNote: 'إعداد يحتاج إلى تأكيد: أدخل عدد الخبرات وأسماءها ومددها حسب دليل برنامجك.',
  },
  'جامعة مؤتة': {
    name: 'جامعة مؤتة',
    verified: false,
    defaultProgram: 'الدبلوم العالي لإعداد المعلمين',
    suggestedExperienceCount: 3,
    sourceNote: 'لا تتوفر بيانات موثقة خاصة بجامعة مؤتة داخل المنصة — لا تُنسب لها متطلبات الجامعة الأردنية أو QRTA.',
    durationNote: 'إعداد يحتاج إلى تأكيد: أدخل عدد الخبرات وأسماءها ومددها حسب دليل برنامجك.',
  },
};

export function getInstitutionPreset(institutionName: string): InstitutionPresetInfo {
  const key = (institutionName || '').trim();
  return (
    INSTITUTION_PRESETS[key] ?? {
      name: key || 'جهة تعليمية أخرى',
      verified: false,
      defaultProgram: '',
      suggestedExperienceCount: 3,
      sourceNote: 'لا تتوفر بيانات موثقة لهذه الجامعة/الجهة داخل المنصة — تأكد من متطلبات برنامجك مباشرة.',
      durationNote: 'إعداد يحتاج إلى تأكيد: أدخل عدد الخبرات وأسماءها ومددها حسب برنامجك.',
    }
  );
}
