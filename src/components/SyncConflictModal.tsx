import React, { useState } from 'react';
import { AlertTriangle, Cloud, HardDrive, Merge, ShieldCheck, X } from 'lucide-react';
import {
  ConflictResolutionChoice,
  EvidenceConflict,
  SyncComparisonResult,
} from '../utils/syncEngine';

interface SyncConflictModalProps {
  isOpen: boolean;
  comparison: SyncComparisonResult;
  busy?: boolean;
  onChooseLocal: () => void;
  onChooseCloud: () => void;
  onChooseMerge: (choices: Record<string, ConflictResolutionChoice>) => void;
  onClose: () => void;
}

export const SyncConflictModal: React.FC<SyncConflictModalProps> = ({
  isOpen,
  comparison,
  busy = false,
  onChooseLocal,
  onChooseCloud,
  onChooseMerge,
  onClose,
}) => {
  const [itemChoices, setItemChoices] = useState<Record<string, ConflictResolutionChoice>>({});
  const [showMergeDetails, setShowMergeDetails] = useState<boolean>(
    comparison.evidenceConflicts.length > 0
  );

  if (!isOpen) return null;

  const conflicts: EvidenceConflict[] = comparison.evidenceConflicts;

  const formatTimestamp = (ts?: number) => {
    if (!ts || ts <= 0) return 'غير محدد';
    try {
      return new Date(ts).toLocaleString('ar-JO', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'غير محدد';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-conflict-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border-hairline bg-surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border-hairline pb-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
            <div>
              <h2 id="sync-conflict-title" className="text-base font-bold text-ink sm:text-lg">
                تم العثور على اختلاف بين النسخة المحلية والسحابية
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                لم يتم استبدال أي بيانات تلقائياً. اختر الإجراء المناسب لحماية ملف إنجازك.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="إغلاق نافذة حسم التعارض مؤقتاً"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Comparison summary cards */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border-hairline bg-canvas p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-ink">
              <HardDrive className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>النسخة المحلية (هذا الجهاز)</span>
            </div>
            <p className="mt-2 text-xs text-ink-secondary">
              الأدلة: <strong className="tabular-nums text-ink">{comparison.localEvidenceCount}</strong> ·
              المؤشرات المسجّلة: <strong className="tabular-nums text-ink">{comparison.localCoveredIndicators}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-border-hairline bg-canvas p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-ink">
              <Cloud className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>النسخة السحابية (Google)</span>
            </div>
            <p className="mt-2 text-xs text-ink-secondary">
              الأدلة: <strong className="tabular-nums text-ink">{comparison.cloudEvidenceCount}</strong> ·
              المؤشرات المسجّلة: <strong className="tabular-nums text-ink">{comparison.cloudCoveredIndicators}</strong>
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg bg-ok-soft p-3 text-xs leading-relaxed text-ok">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            قبل تطبيق أي اختيار، سيتم إنشاء <strong>نسخة استرجاع محلية تلقائية</strong> من بياناتك الحالية على هذا الجهاز.
          </span>
        </div>

        {/* Per-evidence conflict picker */}
        {conflicts.length > 0 ? (
          <div className="mt-4 space-y-3 rounded-xl border border-warn/30 bg-warn-soft/50 p-4">
            <button
              type="button"
              onClick={() => setShowMergeDetails((v) => !v)}
              className="flex w-full items-center justify-between text-start text-sm font-bold text-ink cursor-pointer"
            >
              <span>
                يوجد تعارض تعديل في {conflicts.length}{' '}
                {conflicts.length === 1 ? 'دليل مشترك' : 'أدلة مشتركة'} — حدد النسخة المطلوبة
              </span>
              <span className="text-xs font-semibold text-accent">
                {showMergeDetails ? 'إخفاء' : 'عرض'}
              </span>
            </button>

            {showMergeDetails ? (
              <div className="space-y-3">
                {conflicts.map((conflict) => {
                  const selected = itemChoices[conflict.id] ?? 'keep_both';
                  return (
                    <div
                      key={conflict.id}
                      className="rounded-lg border border-border-hairline bg-surface p-3 text-xs"
                    >
                      <p className="font-bold text-ink">
                        المؤشر {conflict.indicatorCode} — معرف: <bdi dir="ltr" className="font-mono text-[11px]">{conflict.id}</bdi>
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-md bg-canvas p-2.5">
                          <p className="font-semibold text-ink">محلي: {conflict.local.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-ink-secondary">{conflict.local.reflection}</p>
                          <p className="mt-1 text-[11px] text-ink-muted">
                            تحديث: {formatTimestamp(conflict.local.updatedAt ?? conflict.local.createdAtMs)}
                          </p>
                        </div>
                        <div className="rounded-md bg-canvas p-2.5">
                          <p className="font-semibold text-ink">سحابي: {conflict.cloud.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-ink-secondary">{conflict.cloud.reflection}</p>
                          <p className="mt-1 text-[11px] text-ink-muted">
                            تحديث: {formatTimestamp(conflict.cloud.updatedAt ?? conflict.cloud.createdAtMs)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {(
                          [
                            ['keep_both', 'الاحتفاظ بالنسختين'],
                            ['local', 'اعتماد المحلي'],
                            ['cloud', 'اعتماد السحابة'],
                          ] as Array<[ConflictResolutionChoice, string]>
                        ).map(([choice, label]) => (
                          <button
                            key={choice}
                            type="button"
                            aria-pressed={selected === choice}
                            onClick={() =>
                              setItemChoices((prev) => ({ ...prev, [conflict.id]: choice }))
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                              selected === choice
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-border-hairline bg-surface text-ink-secondary hover:bg-subtle'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Action buttons */}
        <div className="mt-5 flex flex-col gap-2.5 border-t border-border-hairline pt-4 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const resolved: Record<string, ConflictResolutionChoice> = {};
              for (const c of conflicts) {
                resolved[c.id] = itemChoices[c.id] ?? 'keep_both';
              }
              onChooseMerge(resolved);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover cursor-pointer disabled:opacity-60"
          >
            <Merge className="h-4 w-4" aria-hidden="true" />
            <span>دمج النسختين</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onChooseLocal}
            className="rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer disabled:opacity-60"
          >
            اعتماد المحلي
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onChooseCloud}
            className="rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle cursor-pointer disabled:opacity-60"
          >
            اعتماد السحابة
          </button>
        </div>

        <p className="mt-3 text-center text-[11px] text-ink-muted">
          إذا أغلقت هذه النافذة الآن، ستبقى بياناتك المحلية كما هي ولن تُعدَّل السحابة حتى تحسم القرار.
        </p>
      </div>
    </div>
  );
};
