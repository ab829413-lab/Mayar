import { CloudSyncStatus } from '../components/SettingsModal';

export type FriendlySyncTone = 'local' | 'synced' | 'pending' | 'error';

export interface FriendlySyncInfo {
  tone: FriendlySyncTone;
  label: string;
  detail: string;
}

/**
 * Translates internal sync state into 3 clear Arabic student-facing statuses
 * without exposing technical terms like Firebase or Firestore.
 */
export function getFriendlySyncInfo(
  isSignedIn: boolean,
  status: CloudSyncStatus,
  lastSyncedAt?: number
): FriendlySyncInfo {
  if (!isSignedIn) {
    return {
      tone: 'local',
      label: 'محفوظ محلياً',
      detail: 'بياناتك محفوظة على هذا الجهاز.',
    };
  }

  const timeStr = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('ar-JO', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  switch (status) {
    case 'synced':
      return {
        tone: 'synced',
        label: 'تمت المزامنة',
        detail: timeStr ? `آخر مزامنة ناجحة: ${timeStr}` : 'ملفك متطابق مع حسابك السحابي.',
      };
    case 'syncing':
    case 'loading':
      return {
        tone: 'pending',
        label: 'المزامنة قيد الانتظار',
        detail: 'جارٍ حفظ أحدث التغييرات على حسابك.',
      };
    case 'error':
      return {
        tone: 'error',
        label: 'تعذرت المزامنة',
        detail: 'بياناتك محفوظة محلياً، ويمكنك المحاولة مجدداً.',
      };
    case 'conflict':
      return {
        tone: 'error',
        label: 'تحتاج قرارك',
        detail: 'يوجد اختلاف بين نسختك هنا ونسختك السحابية. لم يُستبدل أي ملف.',
      };
    case 'partial':
      return {
        tone: 'error',
        label: 'تعذرت المزامنة',
        detail: 'لم تكتمل قراءة كل الصفحات، ولم تُحذف أي بيانات.',
      };
    case 'needs_upload':
      return {
        tone: 'pending',
        label: 'محفوظ محلياً',
        detail: 'يمكنك رفع ملفك لحسابك السحابي من صفحة ملفي.',
      };
    default:
      return {
        tone: 'local',
        label: 'محفوظ محلياً',
        detail: 'بياناتك محفوظة على هذا الجهاز.',
      };
  }
}
