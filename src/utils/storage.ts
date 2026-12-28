import {
  EvidenceType,
  MasteryLevel,
  PortfolioState,
  Track,
  UserProfile,
} from '../types';

const STORAGE_KEY = 'miyar_portfolio_v1';
const FONT_SIZE_KEY = 'miyar_font_size_v1';

export type FontSizePreference = 'normal' | 'large';

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  track: Track.PRE_SERVICE,
  specialty: 'الرياضيات',
  institution: 'الجامعة الأردنية',
  cohort: '2026/2027',
  onboarded: false,
};

export function createInitialState(): PortfolioState {
  return {
    profile: { ...DEFAULT_PROFILE },
    records: {},
    checklist: {},
  };
}

export function createDemoState(overrides?: Partial<UserProfile>): PortfolioState {
  const track = overrides?.track ?? Track.PRE_SERVICE;
  return {
    profile: {
      name: overrides?.name || 'نموذج تجريبي',
      track,
      specialty: overrides?.specialty || 'الرياضيات',
      institution: overrides?.institution || (track === Track.IN_SERVICE ? 'أكاديمية الملكة رانيا لتدريب المعلمين' : 'الجامعة الأردنية'),
      cohort: '2026/2027',
      onboarded: true,
    },
    records: {
      '1.1.1': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-1',
            indicatorCode: '1.1.1',
            title: 'مراجعة المعرفة بوحدة الكسور للصف السادس',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-14',
            link: 'https://onedrive.live.com/?resid=demo111&authkey=!demo',
            artifactCode: '1.1.1_مراجعة-الكسور_خ1',
            reflection: 'حدّدتُ الأخطاء المفاهيمية الشائعة في جمع الكسور غير متشابهة المقامات قبل تنفيذ الحصة، وصحّحتُ خطتي لاستخدام النماذج البصرية.',
            mentorFeedback: 'تنظيم واضح للمادة العلمية وتحضير مسبق ممتاز.',
          },
        ],
      },
      '1.4.1': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-2',
            indicatorCode: '1.4.1',
            title: 'خطة درس النسبة والتناسب وفق المنهاج الأردني',
            type: EvidenceType.LESSON_PLAN,
            experience: 1,
            date: '2026-10-20',
            link: 'https://drive.google.com/file/d/demo141/view?usp=sharing',
            artifactCode: '1.4.1_خطة-النسبة_خ1',
            reflection: 'ربطتُ النتاجات الخاصة بدليل المعلم الأردني مباشرة بأنشطة الكتاب المدرسي وببطاقة تقويم ختامي.',
          },
        ],
      },
      '2.3.1': {
        mastery: MasteryLevel.EXCEEDING,
        evidences: [
          {
            id: 'demo-3',
            indicatorCode: '2.3.1',
            title: 'ميثاق الصف واتفاقية الاحترام المتبادل',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-18',
            link: 'https://1drv.ms/b/s!demo231',
            artifactCode: '2.3.1_ميثاق-الصف_خ1',
            reflection: 'أشركتُ الطلبة في صياغة قواعد النقاش الآمن؛ لاحظتُ انخفاض المقاطعات وازدياد مشاركة الطلبة المترددين.',
          },
        ],
      },
      '2.4.2': {
        mastery: MasteryLevel.WORKING_AT,
        evidences: [
          {
            id: 'demo-4',
            indicatorCode: '2.4.2',
            title: 'ثلاث أوراق عمل متدرجة لدرس المعادلات الخطية',
            type: EvidenceType.STUDENT_WORK,
            experience: 2,
            date: '2026-11-09',
            link: 'https://ju.sharepoint.com/:f:/s/demo242',
            artifactCode: '2.4.2_اوراق-تمايز_خ2',
            reflection: 'صممتُ نسخة دعم برسومات تمثيلية، ونسخة أساسية، ونسخة تحدٍّ لمسألة حياتية. رمّزتُ العينات بحروف دون أي أسماء.',
            mentorFeedback: 'تمايز فعلي يخدم الفروق الفردية؛ يُنصح بإضافة تعليق الطالب على اختيار مستواه.',
          },
        ],
      },
      '2.2.4': {
        mastery: MasteryLevel.WORKING_TOWARDS,
        evidences: [
          {
            id: 'demo-5',
            indicatorCode: '2.2.4',
            title: 'بطاقات خروج وتعديل تمهيد الحصة التالية',
            type: EvidenceType.ASSESSMENT_TOOL,
            experience: 2,
            date: '2026-11-12',
            link: '',
            artifactCode: '2.2.4_بطاقات-خروج_خ2',
            reflection: 'أظهرت بطاقات الخروج تعثر 6 طلاب في التمييز بين المحيط والمساحة، فأضفتُ نشاط مقارنة بصري مدته 5 دقائق بداية الحصة التالية.',
          },
        ],
      },
      '3.1.2': {
        mastery: MasteryLevel.EXCEEDING,
        evidences: [
          {
            id: 'demo-6',
            indicatorCode: '3.1.2',
            title: 'سجل الحضور والالتزام الأسبوعي الموقّع',
            type: EvidenceType.DOCUMENT,
            experience: 1,
            date: '2026-10-30',
            link: 'https://1drv.ms/b/s!demo312',
            artifactCode: '3.1.2_سجل-الحضور_خ1',
            reflection: 'التزمتُ بجميع أيام الخبرة المدرسية الأولى ومواعيد تسليم النماذج الأسبوعية.',
          },
        ],
      },
    },
    checklist: {
      'od-1': true,
      'od-2': true,
      'od-6': true,
    },
  };
}

export function loadPortfolioState(): PortfolioState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PortfolioState>;
    if (!parsed || !parsed.profile) return createInitialState();
    return {
      profile: { ...DEFAULT_PROFILE, ...parsed.profile },
      records: parsed.records ?? {},
      checklist: parsed.checklist ?? {},
    };
  } catch {
    return createInitialState();
  }
}

export function savePortfolioState(state: PortfolioState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadFontSizePreference(): FontSizePreference {
  try {
    const val = localStorage.getItem(FONT_SIZE_KEY);
    return val === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveFontSizePreference(size: FontSizePreference): void {
  try {
    localStorage.setItem(FONT_SIZE_KEY, size);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

const GUIDE_DISMISSED_KEY = 'miyar_guide_dismissed_v1';

export function loadGuideDismissed(): boolean {
  try {
    return localStorage.getItem(GUIDE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveGuideDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } else {
      localStorage.removeItem(GUIDE_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
