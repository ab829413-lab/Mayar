import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'حدث خطأ غير متوقع أثناء تشغيل التطبيق.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string };
        if (parsed?.error) {
          message = 'تعذّر إتمام المزامنة مع الخادم السحابي. يمكنك المتابعة محلياً أو إعادة المحاولة.';
        }
      } catch {
        message = 'حدث خطأ غير متوقع أثناء عرض الصفحة.';
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink"
      >
        <div className="w-full max-w-md rounded-xl border border-border-hairline bg-surface p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-soft text-danger">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-ink">تعذّر عرض هذه الصفحة</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            {this.state.message}
          </p>
          <p className="mt-2 text-xs text-ink-muted">
            بياناتك المحلية المحفوظة داخل متصفحك تبقى آمنة ولم تُحذف.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>إعادة تحميل «معيار»</span>
          </button>
        </div>
      </div>
    );
  }
}
