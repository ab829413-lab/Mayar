import React, { useState } from 'react';
import { CheckCircle2, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type PWAInstallVariant = 'card' | 'subtle' | 'link';

interface PWAInstallButtonProps {
  variant?: PWAInstallVariant;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'subtle',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowIOSGuide(true);
  };

  if (isInstalled) {
    if (variant !== 'card') return null;
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border-hairline bg-canvas p-3 text-xs text-ink-secondary">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
        <span>التطبيق مثبّت ويعمل الآن على جهازك.</span>
      </div>
    );
  }

  // Keep footer & onboarding uncluttered when browser neither supports native prompt nor is iOS
  if (variant !== 'card' && !isInstallable && !isIOS) {
    return null;
  }

  const iosModal = showIOSGuide ? (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setShowIOSGuide(false);
      }}
    >
      <div className="w-full max-w-sm rounded-xl border border-border-hairline bg-surface p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <img
              src="/apple-touch-icon.png"
              alt="أيقونة معيار"
              className="h-10 w-10 rounded-xl border border-border-hairline"
            />
            <div>
              <h3 id="pwa-guide-title" className="text-sm font-bold text-ink">
                تثبيت «معيار» على جهازك
              </h3>
              <p className="text-[11px] text-ink-muted">
                {isIOS ? 'iPhone / iPad · متصفح Safari' : 'تثبيت سريع من قائمة المتصفح'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="إغلاق تعليمات التثبيت"
            className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-3 text-xs leading-relaxed text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">
                1
              </span>
              <span>
                افتح هذا الرابط في متصفح <strong className="text-ink">Safari</strong>، ثم اضغط على زر{' '}
                <strong className="inline-flex items-center gap-1 text-ink">
                  المشاركة
                  <Share className="inline h-3.5 w-3.5 text-accent" aria-hidden="true" />
                </strong>{' '}
                أسفل الشاشة.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">
                2
              </span>
              <span>
                مرّر للأسفل واختر{' '}
                <strong className="inline-flex items-center gap-1 text-ink">
                  إضافة إلى الشاشة الرئيسية
                  <PlusSquare className="inline h-3.5 w-3.5 text-accent" aria-hidden="true" />
                </strong>
                .
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-bold text-accent">
                3
              </span>
              <span>
                اضغط <strong className="text-ink">إضافة</strong> أعلى الشاشة، وستظهر أيقونة «معيار» على شاشتك الرئيسية وتعمل حتى بدون إنترنت.
              </span>
            </li>
          </ol>
        ) : (
          <p className="mt-4 text-xs leading-relaxed text-ink-secondary">
            اضغط على قائمة المتصفح (⋮ أو ⋯) ثم اختر{' '}
            <strong className="text-ink">تثبيت التطبيق</strong> أو{' '}
            <strong className="text-ink">إضافة إلى الشاشة الرئيسية</strong> ليظهر «معيار» كتطبيق مستقل على جهازك.
          </p>
        )}

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="mt-5 w-full rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover cursor-pointer"
        >
          حسناً
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    return (
      <>
        <div className="rounded-lg border border-border-hairline bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
          <div className="flex items-start gap-2.5">
            <img
              src="/apple-touch-icon.png"
              alt="أيقونة معيار"
              className="h-9 w-9 shrink-0 rounded-lg border border-border-hairline"
            />
            <div className="min-w-0">
              <p className="font-semibold text-ink">تثبيت «معيار» كتطبيق على جهازك</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                افتح ملف إنجازك بضغطة واحدة من الشاشة الرئيسية وتابع العمل حتى بدون إنترنت.
              </p>
            </div>
          </div>

          {isInstallable ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تثبيت التطبيق الآن</span>
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle cursor-pointer"
            >
              <Smartphone className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>طريقة التثبيت على iPhone / iPad</span>
            </button>
          ) : (
            <p className="mt-3 rounded-md border border-border-hairline bg-surface px-3 py-2 text-[11px] text-ink-secondary">
              لتثبيت «معيار» على هذا الجهاز، افتح قائمة المتصفح (⋮ أو ⋯) واختر{' '}
              <strong className="text-ink">تثبيت التطبيق</strong> أو{' '}
              <strong className="text-ink">إضافة إلى الشاشة الرئيسية</strong>.
            </p>
          )}
        </div>
        {iosModal}
      </>
    );
  }

  if (variant === 'link') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-ink-secondary hover:text-accent hover:underline cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isIOS ? 'تثبيت على iPhone' : 'تثبيت التطبيق'}</span>
        </button>
        {iosModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border-hairline bg-canvas px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:text-ink cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        <span>
          {isIOS ? 'تثبيت «معيار» على iPhone / iPad' : 'تثبيت «معيار» كتطبيق على جهازك'}
        </span>
      </button>
      {iosModal}
    </>
  );
};
