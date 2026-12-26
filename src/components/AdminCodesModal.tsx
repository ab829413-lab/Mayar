import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  PaymentConfig,
  generateActivationCodeBatch,
  sanitizePaymentConfig,
} from '../utils/licensing';
import {
  ActivationCodeRecord,
  createActivationCodesBatch,
  deleteUnusedActivationCode,
  getActivatedLicensesCount,
  listActivationCodes,
  savePaymentConfig,
} from '../services/firebase';

export interface AdminCodesPanelProps {
  adminUid: string;
  paymentConfig: PaymentConfig;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  onNotify: (msg: string) => void;
  listMaxHeightClass?: string;
}

export const AdminCodesPanel: React.FC<AdminCodesPanelProps> = ({
  adminUid,
  paymentConfig,
  onPaymentConfigUpdated,
  onNotify,
  listMaxHeightClass = 'max-h-60',
}) => {
  const [codes, setCodes] = useState<ActivationCodeRecord[]>([]);
  const [activeLicenses, setActiveLicenses] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [batchCount, setBatchCount] = useState<number>(5);
  const [batchNote, setBatchNote] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [priceText, setPriceText] = useState(paymentConfig.priceText);
  const [cliqAlias, setCliqAlias] = useState(paymentConfig.cliqAlias);
  const [whatsappNumber, setWhatsappNumber] = useState(paymentConfig.whatsappNumber);
  const [note, setNote] = useState(paymentConfig.note);
  const [savingConfig, setSavingConfig] = useState(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, count] = await Promise.all([
        listActivationCodes(),
        getActivatedLicensesCount(),
      ]);
      setCodes(list);
      setActiveLicenses(count);
    } catch {
      onNotify('تعذّر تحميل قائمة الأكواد. تأكد من الاتصال وحاول مجدداً.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    setPriceText(paymentConfig.priceText);
    setCliqAlias(paymentConfig.cliqAlias);
    setWhatsappNumber(paymentConfig.whatsappNumber);
    setNote(paymentConfig.note);
  }, [paymentConfig]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const availableCodes = codes.filter((c) => c.status === 'available');
  const redeemedCodes = codes.filter((c) => c.status === 'redeemed');

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const existing = new Set(codes.map((c) => c.code));
      const created = generateActivationCodeBatch(batchCount).filter((c) => !existing.has(c));
      if (created.length === 0) return;
      await createActivationCodesBatch(adminUid, created, batchNote);
      setBatchNote('');
      onNotify(`تم توليد ${created.length} كود تفعيل جديد بنجاح.`);
      await refreshData();
    } catch {
      onNotify('تعذّر إنشاء الأكواد. تأكد من صلاحية الإدارة.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (code: string) => {
    try {
      await deleteUnusedActivationCode(code);
      setCodes((prev) => prev.filter((c) => c.code !== code));
      onNotify('تم حذف الكود.');
    } catch {
      onNotify('تعذّر حذف الكود.');
    }
  };

  const handleCopyOne = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCode(value);
      setTimeout(() => setCopiedCode(null), 1800);
      onNotify('تم نسخ الكود.');
    } catch {
      onNotify('تعذّر النسخ التلقائي.');
    }
  };

  const handleCopyAllAvailable = async () => {
    if (availableCodes.length === 0) {
      onNotify('لا توجد أكواد متاحة للنسخ.');
      return;
    }
    const text = availableCodes.map((c) => c.code).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`تم نسخ ${availableCodes.length} كود متاح.`);
    } catch {
      onNotify('تعذّر النسخ التلقائي.');
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const clean = sanitizePaymentConfig({
        priceText,
        cliqAlias,
        whatsappNumber,
        note,
      });
      const saved = await savePaymentConfig(clean);
      onPaymentConfigUpdated(saved);
      onNotify('تم حفظ بيانات الدفع الظاهرة للمشترين.');
    } catch {
      onNotify('تعذّر حفظ بيانات الدفع.');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div>
      {/* Summary Counters */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-lg border border-border-hairline bg-canvas p-3">
          <div className="text-xl font-bold text-accent tabular-nums">{availableCodes.length}</div>
          <div className="text-xs text-ink-secondary">متاح للبيع</div>
        </div>
        <div className="rounded-lg border border-border-hairline bg-canvas p-3">
          <div className="text-xl font-bold text-ink tabular-nums">{redeemedCodes.length}</div>
          <div className="text-xs text-ink-secondary">تم استخدامه</div>
        </div>
        <div className="rounded-lg border border-border-hairline bg-canvas p-3">
          <div className="text-xl font-bold text-ok tabular-nums">{activeLicenses}</div>
          <div className="text-xs text-ink-secondary">حساب مفعّل</div>
        </div>
      </div>

      {/* Generate New Codes */}
      <section className="mt-5 rounded-xl border border-border-hairline bg-canvas p-4">
        <h3 className="text-sm font-bold text-ink">توليد أكواد تفعيل جديدة</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="admin-batch-count" className="block text-xs font-semibold text-ink">
              العدد
            </label>
            <select
              id="admin-batch-count"
              value={batchCount}
              onChange={(e) => setBatchCount(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
            >
              {[1, 5, 10, 25].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'كود' : 'أكواد'}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="admin-batch-note" className="block text-xs font-semibold text-ink">
              ملاحظة الدفعة (اختياري — بدون أسماء أو أرقام شخصية)
            </label>
            <input
              id="admin-batch-note"
              type="text"
              value={batchNote}
              onChange={(e) => setBatchNote(e.target.value)}
              placeholder="مثال: دفعة كانون الأول 2026"
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{generating ? 'جارٍ التوليد...' : 'توليد الآن'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyAllAvailable}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>نسخ كل الأكواد المتاحة</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>تحديث</span>
          </button>
        </div>
      </section>

      {/* Codes List */}
      <section className="mt-5">
        <h3 className="text-sm font-bold text-ink">قائمة الأكواد ({codes.length})</h3>
        {codes.length === 0 ? (
          <p className="mt-2 rounded-lg bg-canvas p-4 text-center text-xs text-ink-muted">
            {loading ? 'جارٍ التحميل...' : 'لا توجد أكواد بعد. اضغط «توليد الآن» لإنشاء أول دفعة.'}
          </p>
        ) : (
          <ul
            className={`mt-2 divide-y divide-border-hairline overflow-y-auto rounded-lg border border-border-hairline ${listMaxHeightClass}`}
          >
            {codes.map((item) => (
              <li
                key={item.code}
                className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <span dir="ltr" className="font-mono text-sm font-bold text-ink">
                    {item.code}
                  </span>
                  {item.note ? (
                    <span className="mr-2 text-ink-muted">· {item.note}</span>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`font-semibold ${
                      item.status === 'available' ? 'text-ok' : 'text-ink-muted'
                    }`}
                  >
                    {item.status === 'available' ? 'متاح' : 'مُستخدم'}
                  </span>
                  {item.status === 'available' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleCopyOne(item.code)}
                        className="inline-flex items-center gap-1 rounded-md border border-border-hairline px-2 py-1 font-medium text-ink-secondary hover:border-border-strong hover:text-ink cursor-pointer"
                      >
                        {copiedCode === item.code ? (
                          <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>نسخ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.code)}
                        aria-label={`حذف الكود ${item.code}`}
                        className="rounded-md border border-border-hairline p-1 text-danger hover:bg-danger-soft cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Storefront Payment Settings */}
      <form onSubmit={handleSavePayment} className="mt-6 space-y-3 border-t border-border-hairline pt-5">
        <h3 className="text-sm font-bold text-ink">بيانات الدفع الظاهرة للمشترين</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="pay-price" className="block text-xs font-semibold text-ink">
              السعر الظاهر
            </label>
            <input
              id="pay-price"
              type="text"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="مثال: 7 دنانير — دفعة واحدة"
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="pay-cliq" className="block text-xs font-semibold text-ink">
              اسم مستخدم CliQ / زين كاش
            </label>
            <input
              id="pay-cliq"
              type="text"
              dir="ltr"
              value={cliqAlias}
              onChange={(e) => setCliqAlias(e.target.value)}
              placeholder="مثال: MIYARJO"
              className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 font-mono text-sm text-ink"
            />
          </div>
        </div>
        <div>
          <label htmlFor="pay-wa" className="block text-xs font-semibold text-ink">
            رقم واتساب بالصيغة الدولية (بدون + أو مسافات)
          </label>
          <input
            id="pay-wa"
            type="text"
            dir="ltr"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="مثال: 962791234567"
            className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 font-mono text-sm text-ink"
          />
        </div>
        <div>
          <label htmlFor="pay-note" className="block text-xs font-semibold text-ink">
            ملاحظة قصيرة في نافذة التفعيل
          </label>
          <textarea
            id="pay-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
          />
        </div>
        <button
          type="submit"
          disabled={savingConfig}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{savingConfig ? 'جارٍ الحفظ...' : 'حفظ بيانات الدفع'}</span>
        </button>
      </form>
    </div>
  );
};

interface AdminCodesModalProps {
  isOpen: boolean;
  adminUid: string;
  paymentConfig: PaymentConfig;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const AdminCodesModal: React.FC<AdminCodesModalProps> = ({
  isOpen,
  adminUid,
  paymentConfig,
  onPaymentConfigUpdated,
  onClose,
  onNotify,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-codes-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-border-hairline pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-codes-title" className="text-lg font-bold text-ink">
                لوحة الإدارة: أكواد التفعيل والدفع
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                ظاهرة لك فقط — أنشئ أكواداً تُستخدم مرة واحدة واضبط بيانات الدفع للمشترين.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق لوحة الإدارة"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <AdminCodesPanel
          adminUid={adminUid}
          paymentConfig={paymentConfig}
          onPaymentConfigUpdated={onPaymentConfigUpdated}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
};
