import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  LogIn,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FREE_EVIDENCE_LIMIT,
  PaymentConfig,
  buildWhatsAppPaymentUrl,
  isValidActivationCodeFormat,
  normalizeActivationCode,
} from '../utils/licensing';
import { RedeemResult } from '../services/firebase';
import { CloudAuthUser } from './SettingsModal';

interface ActivationModalProps {
  isOpen: boolean;
  reason?: string | null;
  totalEvidences: number;
  isActivated: boolean;
  isAdminUser: boolean;
  authUser: CloudAuthUser | null;
  authBusy: boolean;
  paymentConfig: PaymentConfig;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onRedeemCode: (rawCode: string) => Promise<RedeemResult>;
  onNotify: (msg: string) => void;
}

const ERROR_MESSAGES: Record<Exclude<RedeemResult, { ok: true }>['reason'], string> = {
  invalid_format: 'تأكد من كتابة الكود بالشكل الصحيح مثل: MYR-XXXX-XXXX',
  not_found: 'هذا الكود غير موجود. تأكد من الحروف والأرقام وحاول مرة أخرى.',
  already_used: 'هذا الكود مستخدم مسبقاً على حساب آخر ولا يمكن استخدامه مرتين.',
  already_licensed: 'حسابك مفعّل بالفعل بالكامل!',
  unverified: 'يرجى تسجيل الدخول بحساب Google موثّق ثم المحاولة مجدداً.',
  network: 'تعذّر التحقق الآن. تأكد من اتصال الإنترنت وحاول مرة أخرى.',
};

export const ActivationModal: React.FC<ActivationModalProps> = ({
  isOpen,
  reason,
  totalEvidences,
  isActivated,
  isAdminUser,
  authUser,
  authBusy,
  paymentConfig,
  onClose,
  onSignInGoogle,
  onRedeemCode,
  onNotify,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCliq, setCopiedCliq] = useState(false);

  if (!isOpen) return null;

  const whatsappUrl = buildWhatsAppPaymentUrl(
    paymentConfig.whatsappNumber,
    'السلام عليكم، أريد تفعيل النسخة الكاملة من منصة معيار (دفعة واحدة).'
  );

  const handleCopyCliq = async () => {
    if (!paymentConfig.cliqAlias) return;
    try {
      await navigator.clipboard.writeText(paymentConfig.cliqAlias);
      setCopiedCliq(true);
      onNotify('تم نسخ حساب CliQ.');
      setTimeout(() => setCopiedCliq(false), 2000);
    } catch {
      onNotify('حدد النص وانسخه يدوياً.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setErrorMsg('يرجى تسجيل الدخول بحساب Google أولاً لربط التفعيل بحسابك.');
      return;
    }
    const normalized = normalizeActivationCode(codeInput);
    if (!isValidActivationCodeFormat(normalized)) {
      setErrorMsg(ERROR_MESSAGES.invalid_format);
      return;
    }

    setBusy(true);
    setErrorMsg('');
    try {
      const result = await onRedeemCode(normalized);
      if (result.ok) {
        setCodeInput('');
        onNotify('تم تفعيل النسخة الكاملة بنجاح! أصبحت كل الميزات مفتوحة لك.');
        onClose();
      } else {
        setErrorMsg(ERROR_MESSAGES[result.reason]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="activation-modal-title" className="text-lg font-bold text-ink">
                تفعيل النسخة الكاملة (دفعة واحدة)
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                بدون اشتراك شهري — تفعيل دائم مرتبط بحسابك على الهاتف والحاسوب.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التفعيل"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isActivated ? (
          <div className="mt-5 rounded-xl border border-ok/30 bg-ok-soft p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-ok" aria-hidden="true" />
            <h3 className="mt-2.5 text-base font-bold text-ok">
              {isAdminUser ? 'حساب الإدارة — وصول كامل' : 'نسختك مفعّلة بالكامل'}
            </h3>
            <p className="mt-1 text-sm text-ink-secondary">
              يمكنك إضافة أدلة غير محدودة وتصدير ملف Word وExcel والنسخ السحابي بدون أي قيود.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover cursor-pointer"
            >
              متابعة العمل
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {reason ? (
              <div className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-sm font-medium text-warn">
                {reason}
              </div>
            ) : (
              <p className="text-xs text-ink-secondary">
                التجربة المجانية تشمل تصفح جميع المؤشرات وبنك الأدلة وإضافة حتى{' '}
                <strong className="text-ink">{FREE_EVIDENCE_LIMIT} أدلة</strong>
                {totalEvidences <= FREE_EVIDENCE_LIMIT ? (
                  <>
                    {' '}
                    (لديك الآن <strong className="text-ink tabular-nums">{totalEvidences}</strong>).
                  </>
                ) : (
                  ' · فعّل النسخة الكاملة لإضافة المزيد والتصدير.'
                )}
              </p>
            )}

            {/* What unlocks */}
            <ul className="space-y-2 rounded-xl border border-border-hairline bg-canvas p-4 text-sm text-ink">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>أدلة غير محدودة لجميع المؤشرات الـ38 الرسمية</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>تصدير كامل إلى Word (.doc) بروابط قابلة للنقر وCSV (Excel) وPDF</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>حفظ ومزامنة بين هاتفك وحاسوبك (عند تسجيل الدخول بـ Google وتوفر الإنترنت) بدون اشتراك متجدد</span>
              </li>
            </ul>

            {/* Step 1: Payment Instructions */}
            <section className="space-y-2.5 rounded-xl border border-border-hairline bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">1. الحصول على كود التفعيل</h3>
                <span className="text-xs font-bold text-accent">{paymentConfig.priceText}</span>
              </div>
              <p className="text-xs leading-relaxed text-ink-secondary">{paymentConfig.note}</p>

              {paymentConfig.cliqAlias ? (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2.5">
                  <div className="min-w-0">
                    <span className="block text-xs text-ink-muted">اسم مستخدم CliQ / الدفع:</span>
                    <span dir="ltr" className="font-mono text-sm font-bold text-ink">
                      {paymentConfig.cliqAlias}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCliq}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
                  >
                    {copiedCliq ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>
              ) : null}

              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-accent bg-accent-soft px-4 py-2.5 text-sm font-semibold text-accent transition-colors hover:opacity-90"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>طلب كود التفعيل عبر واتساب</span>
                </a>
              ) : !paymentConfig.cliqAlias ? (
                <p className="rounded-lg bg-canvas px-3 py-2 text-xs text-ink-muted">
                  تواصل مع صاحب المنصة للحصول على كود التفعيل الخاص بك.
                </p>
              ) : null}
            </section>

            {/* Step 2: Sign in + Redeem code */}
            <form onSubmit={handleSubmit} className="space-y-3 border-t border-border-hairline pt-4">
              <h3 className="text-sm font-bold text-ink">2. أدخل كود التفعيل</h3>

              {!authUser ? (
                <div className="rounded-lg bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
                  <p>
                    لا نطلب كلمة مرورك ولا نخزّن بريدك الإلكتروني أو رقم هاتفك داخل مستندات ملفك (الاسم الاختياري فقط يُحفظ إن أدخلته) — تسجيل الدخول بـ Google يُستخدم <strong>لحفظ تفعيلك ومزامنة ملفك</strong> بين هاتفك وحاسوبك.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void onSignInGoogle()}
                    className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle disabled:opacity-60 cursor-pointer"
                  >
                    <LogIn className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>{authBusy ? 'جارٍ فتح نافذة Google...' : 'تسجيل الدخول بحساب Google'}</span>
                  </button>
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-xs text-ok">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>متصل بحسابك ({authUser.email || authUser.displayName})</span>
                </p>
              )}

              <div>
                <label htmlFor="activation-code-input" className="sr-only">
                  كود التفعيل
                </label>
                <input
                  id="activation-code-input"
                  type="text"
                  dir="ltr"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="MYR-XXXX-XXXX"
                  className="w-full rounded-lg border border-border-strong bg-surface px-4 py-3 text-center font-mono text-base font-bold tracking-wider text-ink placeholder:text-ink-muted placeholder:font-normal focus:border-accent"
                />
              </div>

              {errorMsg ? (
                <p role="alert" className="text-xs font-semibold text-danger">
                  {errorMsg}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle cursor-pointer"
                >
                  لاحقاً
                </button>
                <button
                  type="submit"
                  disabled={busy || !authUser}
                  className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'جارٍ التحقق...' : 'تفعيل الآن'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
