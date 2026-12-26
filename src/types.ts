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
  STANDARDS = 'standards',
  BANK = 'bank',
  STATEMENT = 'statement',
  ONEDRIVE = 'onedrive',
}

export type ExperienceNumber = 1 | 2 | 3;

export interface UserProfile {
  name: string;
  track: Track;
  specialty: string;
  institution: string;
  cohort: string;
  onboarded: boolean;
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
}

export interface IndicatorRecord {
  mastery: MasteryLevel;
  evidences: EvidenceItem[];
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
  profile: UserProfile;
  records: Record<string, IndicatorRecord>;
  checklist: Record<string, boolean>;
}

export const TRACK_META: Record<Track, { label: string; shortLabel: string; maxExperiences: number; institutionHint: string; subtitle: string }> = {
  [Track.PRE_SERVICE]: {
    label: 'قبل الخدمة (الدبلوم العالي)',
    shortLabel: 'قبل الخدمة',
    maxExperiences: 3,
    institutionHint: 'الجامعات الرسمية (27 ساعة · 3 خبرات مدرسية)',
    subtitle: 'تدريب ميداني متدرج في المدارس الشريكة (4 + 6 + 10 أسابيع)',
  },
  [Track.IN_SERVICE]: {
    label: 'أثناء الخدمة (الدبلوم المهني)',
    shortLabel: 'أثناء الخدمة',
    maxExperiences: 2,
    institutionHint: 'أكاديمية الملكة رانيا (24 ساعة · خبرتان مدرسيتان)',
    subtitle: 'تطبيق مباشر داخل صفوفك الحالية بدعم الصديق الناقد والمدرب',
  },
};

export const MASTERY_META: Record<MasteryLevel, { label: string; shortLabel: string; rank: number; textClass: string; bgClass: string }> = {
  [MasteryLevel.NONE]: {
    label: 'لم يُقيَّم بعد',
    shortLabel: 'بانتظار الدليل',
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
