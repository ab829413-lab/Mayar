import React from 'react';
import { ArrowRight, KeyRound, LogIn, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { PaymentConfig } from '../utils/licensing';
import { CloudAuthUser } from './SettingsModal';
import { AdminCodesPanel } from './AdminCodesModal';

interface AdminPageProps {
  authUser: CloudAuthUser | null;
  authReady: boolean;
  authBusy: boolean;
  isAdminUser: boolean;
  paymentConfig: PaymentConfig;
  cloudError: string | null;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onBackToApp: () => void;
  onNotify: (msg: string) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  authUser,
  authReady,
  authBusy,
  isAdminUser,
  paymentConfig,
  cloudError,
  onPaymentConfigUpdated,
  onSignInGoogle,
  onSignOutGoogle,
  onBackToApp,
  onNotify,
}) => {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-border-hairline bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-ink sm:text-lg">
                لوحة إدارة معيار
              </h1>
              <p className="truncate text-xs text-ink-secondary">
                أكواد التفعيل الدائم وبيانات الدفع
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span>العودة للمنصة</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        {!authReady ? (
          <div className="rounded-xl border border-border-hairline bg-surface p-8 text-center text-sm text-ink-secondary">
            جارٍ التحقق من الجلسة...
          </div>
        ) : !authUser ? (
          <section className="mx-auto max-w-md rounded-xl border border-border-hairline bg-surface p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-ink">تسجيل دخول الإدارة</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              هذه الصفحة مخصصة لصاحب المنصة فقط لإدارة أكواد التفعيل وإعدادات الدفع. يرجى تسجيل الدخول بحساب Google المعتمد.
            </p>
            {cloudError ? (
              <p role="alert" className="mt-3 rounded-lg bg-danger-soft p-2.5 text-xs font-medium text-danger">
                {cloudError}
              </p>
            ) : null}
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignInGoogle()}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{authBusy ? 'جارٍ فتح نافذة Google...' : 'تسجيل الدخول بحساب Google'}</span>
            </button>
          </section>
        ) : !isAdminUser ? (
          <section className="mx-auto max-w-md rounded-xl border border-danger/30 bg-surface p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-ink">لا تملك صلاحية الدخول</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              أنت مسجّل الآن بحساب غير مخوّل لإدارة المنصة. بدّل إلى حساب الإدارة المعتمد للمتابعة.
            </p>
            {authUser.email ? (
              <p dir="ltr" className="mt-2 font-mono text-xs text-ink-muted">
                {authUser.email}
              </p>
            ) : null}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignOutGoogle()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>تسجيل الخروج وتبديل الحساب</span>
              </button>
              <button
                type="button"
                onClick={onBackToApp}
                className="rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-hover cursor-pointer"
              >
                العودة للمنصة
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4">
              <div className="flex items-center gap-2 text-xs text-ok">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  مسجّل كمدير: <bdi dir="ltr" className="font-mono font-semibold">{authUser.email}</bdi>
                </span>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignOutGoogle()}
                className="inline-flex items-center gap-1 rounded-lg border border-border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-border-strong hover:text-ink disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            </div>

            <AdminCodesPanel
              adminUid={authUser.uid}
              paymentConfig={paymentConfig}
              onPaymentConfigUpdated={onPaymentConfigUpdated}
              onNotify={onNotify}
              listMaxHeightClass="max-h-96"
            />
          </section>
        )}
      </main>
    </div>
  );
};
