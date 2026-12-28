import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STANDARDS } from './data/standards';
import {
  ActiveTab,
  BankEvidenceIdea,
  EvidenceItem,
  MasteryLevel,
  PortfolioState,
  UserProfile,
} from './types';
import { calculateProgressStats } from './utils/portfolio';
import {
  buildPortfolioStateFromCloud,
  isLocalPortfolioNonEmpty,
} from './utils/cloudSync';
import {
  FontSizePreference,
  createDemoState,
  createInitialState,
  loadFontSizePreference,
  loadPortfolioState,
  saveFontSizePreference,
  savePortfolioState,
} from './utils/storage';
import {
  DEFAULT_PAYMENT_CONFIG,
  FREE_EVIDENCE_LIMIT,
  PaymentConfig,
  buildWhatsAppPaymentUrl,
  canAddMoreEvidences,
  countTotalEvidences,
  isAdminEmail,
  loadOfflineLicenseCache,
  saveOfflineLicenseCache,
} from './utils/licensing';
import {
  deleteCloudEvidence,
  getPaymentConfig,
  redeemActivationCode,
  saveCloudEvidence,
  saveCloudMastery,
  saveCloudProfile,
  signInWithGoogle,
  signOutCloud,
  subscribeToAuth,
  subscribeToCloudPortfolio,
  subscribeToLicense,
  uploadFullPortfolioToCloud,
} from './services/firebase';
import { TopBar } from './components/TopBar';
import { OnboardingView } from './components/OnboardingView';
import { StandardsView } from './components/StandardsView';
import { EvidenceBankView } from './components/EvidenceBankView';
import { FinalStatementView } from './components/FinalStatementView';
import { OneDrivePlannerView } from './components/OneDrivePlannerView';
import {
  EvidenceDraftInitial,
  EvidenceFormModal,
} from './components/EvidenceFormModal';
import {
  CloudAuthUser,
  CloudSyncStatus,
  SettingsModal,
} from './components/SettingsModal';
import { ActivationModal } from './components/ActivationModal';
import { AdminPage } from './components/AdminPage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized === '/admin';
}

function formatCloudErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('popup-closed-by-user')) {
    return 'تم إغلاق نافذة تسجيل الدخول قبل الإتمام.';
  }
  if (raw.includes('popup-blocked')) {
    return 'منع المتصفح فتح نافذة Google. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.';
  }
  if (raw.includes('unauthorized-domain')) {
    return 'هذا النطاق غير مفعّل في إعدادات تسجيل الدخول بعد.';
  }
  if (raw.includes('permission-denied')) {
    return 'لا تتوفر صلاحية مزامنة هذا الحساب حالياً. تأكد من توثيق بريدك في Google.';
  }
  if (raw.includes('network-request-failed') || raw.includes('offline')) {
    return 'تعذّر الاتصال بالشبكة؛ بياناتك محفوظة محلياً ويمكنك المحاولة لاحقاً.';
  }
  return fallback;
}

export default function App() {
  const [state, setState] = useState<PortfolioState>(() => {
    const loaded = loadPortfolioState();
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !loaded.profile.onboarded) {
      return createDemoState();
    }
    return loaded;
  });

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(ActiveTab.STANDARDS);
  const [selectedCode, setSelectedCode] = useState<string>('2.4.2');
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [evidenceDraft, setEvidenceDraft] = useState<EvidenceDraftInitial | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activationOpen, setActivationOpen] = useState(false);
  const [activationReason, setActivationReason] = useState<string | null>(null);
  const [onAdminRoute, setOnAdminRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPath(window.location.pathname) : false
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<FontSizePreference>(() => loadFontSizePreference());

  useEffect(() => {
    const handlePopState = () => {
      setOnAdminRoute(isAdminPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToPath = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setOnAdminRoute(isAdminPath(path));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const [authUser, setAuthUser] = useState<CloudAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [onboardingCloudMsg, setOnboardingCloudMsg] = useState<string | null>(null);
  const [licenseActive, setLicenseActive] = useState<boolean>(false);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);

  const notify = useCallback((msg: string) => setToastMsg(msg), []);

  useEffect(() => {
    savePortfolioState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
    saveFontSizePreference(fontSize);
  }, [fontSize]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Listen to Firebase Auth state
  useEffect(() => {
    return subscribeToAuth((user) => {
      if (user) {
        setAuthUser({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
        });
        setLicenseActive(loadOfflineLicenseCache(user.uid));
      } else {
        setAuthUser(null);
        setLicenseActive(false);
        setCloudStatus('idle');
        setCloudError(null);
      }
      setAuthReady(true);
    });
  }, []);

  // Listen to verified lifetime license status for signed-in user
  useEffect(() => {
    if (!authReady || !authUser) return;
    const unsub = subscribeToLicense(
      authUser.uid,
      (status) => {
        setLicenseActive(status.active);
        saveOfflineLicenseCache(authUser.uid, status.active, status.activationCode);
      },
      () => {
        // Keep cached state if temporarily offline
      }
    );
    return () => unsub();
  }, [authReady, authUser]);

  // Fetch public payment instructions on demand when opening activation modal or /admin page
  useEffect(() => {
    if (!activationOpen && !onAdminRoute) return;
    let cancelled = false;
    void getPaymentConfig().then((cfg) => {
      if (!cancelled) setPaymentConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, [activationOpen, onAdminRoute]);

  // Listen to Cloud Firestore portfolio when signed in (read-only snapshot; never writes here)
  useEffect(() => {
    if (!authReady || !authUser) return;
    setCloudStatus('syncing');
    setCloudError(null);

    const unsubscribe = subscribeToCloudPortfolio(
      authUser.uid,
      (bundle) => {
        if (bundle.exists) {
          const nextState = buildPortfolioStateFromCloud(
            bundle.profile ? bundle.profile : { onboarded: true },
            bundle.indicators,
            bundle.evidences
          );
          if (!bundle.profile) {
            nextState.profile.onboarded = true;
          }
          setState(nextState);
          setCloudStatus('synced');
          setCloudError(null);
          setOnboardingCloudMsg(null);
        } else if (isLocalPortfolioNonEmpty(stateRef.current)) {
          setCloudStatus('needs_upload');
          setCloudError(null);
          setOnboardingCloudMsg(null);
          notify('تم تسجيل الدخول! افتح الإعدادات لرفع بياناتك المحلية إلى السحابة.');
        } else {
          setCloudStatus('idle');
          setCloudError(null);
          setOnboardingCloudMsg('لم يُعثر على ملف مزامن لهذا الحساب بعد — أكمل الإعداد للبدء.');
        }
      },
      (err) => {
        const msg = formatCloudErrorMessage(
          err,
          'تعذّرت قراءة النسخة السحابية حالياً؛ بياناتك المحلية محفوظة.'
        );
        setCloudStatus('error');
        setCloudError(msg);
      }
    );

    return () => unsubscribe();
  }, [authReady, authUser, notify]);

  const runCloudMutation = useCallback(
    async (task: (uid: string) => Promise<void>, onErrorFallback: string) => {
      if (!authUser) return;
      setCloudStatus('syncing');
      setCloudError(null);
      try {
        await task(authUser.uid);
        setCloudStatus('synced');
      } catch (err) {
        const msg = formatCloudErrorMessage(err, onErrorFallback);
        setCloudStatus('error');
        setCloudError(msg);
        notify(msg);
      }
    },
    [authUser, notify]
  );

  const handleSignInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setCloudError(null);
    setOnboardingCloudMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = formatCloudErrorMessage(
        err,
        'تعذّر تسجيل الدخول عبر Google. يمكنك المتابعة محلياً.'
      );
      setCloudError(msg);
      setOnboardingCloudMsg(msg);
      notify(msg);
    } finally {
      setAuthBusy(false);
    }
  }, [notify]);

  const handleSignOutGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutCloud();
      setCloudStatus('idle');
      setCloudError(null);
      notify('تم تسجيل الخروج؛ بياناتك لا تزال محفوظة محلياً على هذا الجهاز.');
    } catch {
      notify('تعذّر تسجيل الخروج حالياً.');
    } finally {
      setAuthBusy(false);
    }
  }, [notify]);

  const handleUploadLocalToCloud = useCallback(async () => {
    if (!authUser) return;
    setCloudStatus('syncing');
    setCloudError(null);
    try {
      await uploadFullPortfolioToCloud(authUser.uid, stateRef.current);
      setCloudStatus('synced');
      notify('تم رفع ومزامنة ملفك مع السحابة بنجاح.');
    } catch (err) {
      const msg = formatCloudErrorMessage(
        err,
        'تعذّر رفع البيانات للسحابة حالياً. بقيت بياناتك محفوظة محلياً.'
      );
      setCloudStatus('error');
      setCloudError(msg);
      notify(msg);
    }
  }, [authUser, notify]);

  const stats = useMemo(
    () => calculateProgressStats(STANDARDS, state.records),
    [state.records]
  );

  const totalEvidences = useMemo(
    () => countTotalEvidences(state.records),
    [state.records]
  );

  const isAdminUser = isAdminEmail(authUser?.email);
  const isActivated = Boolean(isAdminUser || licenseActive);

  const openActivationModal = useCallback((reason?: string) => {
    setActivationReason(reason || null);
    setActivationOpen(true);
  }, []);

  const handleRedeemCode = useCallback(
    async (rawCode: string) => {
      if (!authUser) return { ok: false as const, reason: 'unverified' as const };
      const res = await redeemActivationCode(authUser.uid, rawCode);
      if (res.ok) {
        setLicenseActive(true);
        saveOfflineLicenseCache(authUser.uid, true, res.code);
      }
      return res;
    },
    [authUser]
  );

  const currentMasteryByIndicator = useMemo(() => {
    const map: Record<string, MasteryLevel> = {};
    for (const [code, rec] of Object.entries(state.records)) {
      map[code] = rec.mastery;
    }
    return map;
  }, [state.records]);

  const handleOnboardingComplete = (profile: UserProfile, loadDemo: boolean) => {
    if (loadDemo) {
      const demo = createDemoState(profile);
      setState(demo);
      notify('تم تحميل النموذج التجريبي لتبدأ الاستكشاف فوراً.');
      if (authUser) {
        void runCloudMutation(
          (uid) => uploadFullPortfolioToCloud(uid, demo),
          'حُفظ النموذج محلياً وتعذّرت مزامنته حالياً.'
        );
      }
    } else {
      const nextProfile = { ...profile, onboarded: true };
      const currentChecklist = stateRef.current.checklist;
      setState((prev) => ({
        ...prev,
        profile: nextProfile,
      }));
      notify('تم إعداد مساحتك بنجاح.');
      if (authUser) {
        void runCloudMutation(
          (uid) => saveCloudProfile(uid, nextProfile, currentChecklist),
          'حُفظت إعداداتك محلياً وتعذّرت مزامنتها حالياً.'
        );
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSetMastery = (code: string, mastery: MasteryLevel) => {
    const snapshotProfile = stateRef.current.profile;
    const snapshotChecklist = stateRef.current.checklist;

    setState((prev) => {
      const existing = prev.records[code] ?? { mastery: MasteryLevel.NONE, evidences: [] };
      return {
        ...prev,
        records: {
          ...prev.records,
          [code]: {
            ...existing,
            mastery,
          },
        },
      };
    });

    if (authUser) {
      void runCloudMutation(
        (uid) => saveCloudMastery(uid, code, mastery, snapshotProfile, snapshotChecklist),
        'حُفظ التقييم محلياً وتعذّرت مزامنته حالياً.'
      );
    }
  };

  const handleOpenAddEvidence = (code?: string, suggestion?: BankEvidenceIdea) => {
    const currentTotal = countTotalEvidences(stateRef.current.records);
    if (!canAddMoreEvidences(currentTotal, isActivated)) {
      openActivationModal(
        `وصلت للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة دفعة واحدة لإضافة أدلة غير محدودة وتصدير ملفك.`
      );
      return;
    }
    const targetCode = code || selectedCode || '2.4.2';
    setEvidenceDraft({
      indicatorCode: targetCode,
      title: suggestion?.title || '',
      type: suggestion?.type,
      experience: suggestion?.recommendedExperience,
      reflection: '',
      link: '',
    });
    setEvidenceModalOpen(true);
  };

  const handleEditEvidence = (item: EvidenceItem) => {
    setEvidenceDraft({
      editingId: item.id,
      indicatorCode: item.indicatorCode,
      title: item.title,
      type: item.type,
      experience: item.experience,
      date: item.date,
      link: item.link,
      reflection: item.reflection,
      mentorFeedback: item.mentorFeedback || '',
      mastery: state.records[item.indicatorCode]?.mastery ?? MasteryLevel.WORKING_AT,
    });
    setEvidenceModalOpen(true);
  };

  const handleSaveEvidence = (item: EvidenceItem, mastery: MasteryLevel) => {
    const snapshotProfile = stateRef.current.profile;
    const snapshotChecklist = stateRef.current.checklist;
    const existingForIndicator = stateRef.current.records[item.indicatorCode]?.evidences ?? [];
    const isEditingExisting = existingForIndicator.some((e) => e.id === item.id);
    if (!isEditingExisting && !canAddMoreEvidences(countTotalEvidences(stateRef.current.records), isActivated)) {
      setEvidenceModalOpen(false);
      setEvidenceDraft(null);
      openActivationModal(
        `وصلت للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة دفعة واحدة لإضافة المزيد.`
      );
      return;
    }

    setState((prev) => {
      const existing = prev.records[item.indicatorCode] ?? {
        mastery: MasteryLevel.NONE,
        evidences: [],
      };
      const isEditing = existing.evidences.some((e) => e.id === item.id);
      const nextEvidences = isEditing
        ? existing.evidences.map((e) => (e.id === item.id ? item : e))
        : [...existing.evidences, item];

      return {
        ...prev,
        records: {
          ...prev.records,
          [item.indicatorCode]: {
            mastery,
            evidences: nextEvidences,
          },
        },
      };
    });

    setSelectedCode(item.indicatorCode);
    setEvidenceModalOpen(false);
    setEvidenceDraft(null);
    notify('تم حفظ الدليل وتحديث البيان الختامي تلقائياً.');

    if (authUser) {
      void runCloudMutation(
        (uid) => saveCloudEvidence(uid, item, mastery, snapshotProfile, snapshotChecklist),
        'حُفظ الدليل محلياً وتعذّرت مزامنته سحابياً.'
      );
    }
  };

  const handleDeleteEvidence = (indicatorCode: string, evidenceId: string) => {
    const existing = stateRef.current.records[indicatorCode];
    if (!existing) return;
    const nextEvidences = existing.evidences.filter((e) => e.id !== evidenceId);
    const nextMastery = nextEvidences.length === 0 ? MasteryLevel.NONE : existing.mastery;

    setState((prev) => {
      const cur = prev.records[indicatorCode];
      if (!cur) return prev;
      const filtered = cur.evidences.filter((e) => e.id !== evidenceId);
      return {
        ...prev,
        records: {
          ...prev.records,
          [indicatorCode]: {
            mastery: filtered.length === 0 ? MasteryLevel.NONE : cur.mastery,
            evidences: filtered,
          },
        },
      };
    });
    notify('تم حذف الدليل من ملفك.');

    if (authUser) {
      void runCloudMutation(
        (uid) => deleteCloudEvidence(uid, indicatorCode, evidenceId, nextMastery),
        'حُذف الدليل محلياً وتعذّر حذفه من السحابة حالياً.'
      );
    }
  };

  const handleUseBankIdea = (idea: BankEvidenceIdea) => {
    setSelectedCode(idea.indicatorCode);
    handleOpenAddEvidence(idea.indicatorCode, idea);
  };

  const handleJumpToIndicator = (code: string) => {
    setSelectedCode(code);
    setActiveTab(ActiveTab.STANDARDS);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleChecklist = (id: string) => {
    const snapshotProfile = stateRef.current.profile;
    const nextChecklist = {
      ...stateRef.current.checklist,
      [id]: !stateRef.current.checklist[id],
    };

    setState((prev) => ({
      ...prev,
      checklist: {
        ...prev.checklist,
        [id]: !prev.checklist[id],
      },
    }));

    if (authUser) {
      void runCloudMutation(
        (uid) => saveCloudProfile(uid, snapshotProfile, nextChecklist),
        'تم تحديث القائمة محلياً وتعذّرت مزامنتها حالياً.'
      );
    }
  };

  const handleUpdateProfile = (profile: UserProfile) => {
    const snapshotChecklist = stateRef.current.checklist;
    setState((prev) => ({ ...prev, profile }));
    if (authUser) {
      void runCloudMutation(
        (uid) => saveCloudProfile(uid, profile, snapshotChecklist),
        'حُفظت إعدادات المسار محلياً وتعذّرت مزامنتها حالياً.'
      );
    }
  };

  if (onAdminRoute) {
    return (
      <>
        <AdminPage
          authUser={authUser}
          authReady={authReady}
          authBusy={authBusy}
          isAdminUser={isAdminUser}
          paymentConfig={paymentConfig}
          cloudError={cloudError}
          onPaymentConfigUpdated={setPaymentConfig}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onBackToApp={() => navigateToPath('/')}
          onNotify={notify}
        />
        {toastMsg ? (
          <div
            role="status"
            aria-live="polite"
            className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-lg"
          >
            {toastMsg}
          </div>
        ) : null}
      </>
    );
  }

  if (!state.profile.onboarded) {
    return (
      <OnboardingView
        initialProfile={state.profile}
        onComplete={handleOnboardingComplete}
        onSignInGoogle={handleSignInGoogle}
        onOpenAdmin={() => navigateToPath('/admin')}
        authBusy={authBusy}
        cloudMessage={onboardingCloudMsg}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAddEvidence={() => handleOpenAddEvidence(selectedCode)}
      />

      {!isActivated ? (
        <div className="no-print border-b border-border-hairline bg-accent-soft/80">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
            <span className="font-medium text-ink">
              {totalEvidences >= FREE_EVIDENCE_LIMIT ? (
                <>
                  التجربة المجانية (حتى <strong className="tabular-nums">{FREE_EVIDENCE_LIMIT}</strong> أدلة) · فعّل النسخة الكاملة لإضافة المزيد والتصدير
                </>
              ) : (
                <>
                  التجربة المجانية: <strong className="tabular-nums text-accent">{totalEvidences}</strong> من{' '}
                  <strong className="tabular-nums">{FREE_EVIDENCE_LIMIT}</strong> أدلة · التصفح وفحص الروابط مجاني بالكامل
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => openActivationModal()}
              className="shrink-0 whitespace-nowrap font-bold text-accent hover:underline cursor-pointer"
            >
              تفعيل النسخة الكاملة (دفعة واحدة)
            </button>
          </div>
        </div>
      ) : null}

      <main className="flex-1">
        {activeTab === ActiveTab.STANDARDS ? (
          <StandardsView
            profile={state.profile}
            records={state.records}
            stats={stats}
            selectedCode={selectedCode}
            cloudSynced={Boolean(authUser && cloudStatus === 'synced')}
            onSelectCode={setSelectedCode}
            onSetMastery={handleSetMastery}
            onAddEvidenceForCode={handleOpenAddEvidence}
            onEditEvidence={handleEditEvidence}
            onDeleteEvidence={handleDeleteEvidence}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : null}

        {activeTab === ActiveTab.BANK ? (
          <EvidenceBankView
            profile={state.profile}
            onUseIdea={handleUseBankIdea}
          />
        ) : null}

        {activeTab === ActiveTab.STATEMENT ? (
          <FinalStatementView
            profile={state.profile}
            records={state.records}
            stats={stats}
            isActivated={isActivated}
            onRequireActivation={(reason) => openActivationModal(reason)}
            onJumpToIndicator={handleJumpToIndicator}
            onNotify={notify}
          />
        ) : null}

        {activeTab === ActiveTab.ONEDRIVE ? (
          <OneDrivePlannerView
            profile={state.profile}
            records={state.records}
            checklist={state.checklist}
            onToggleChecklist={handleToggleChecklist}
            onNotify={notify}
          />
        ) : null}
      </main>

      <footer className="no-print mt-12 border-t border-border-hairline bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-ink-muted sm:px-6">
          <p>
            معيار — أداة مستقلة غير رسمية لتنظيم الأدلة الصفية وفق معايير المعلمين المعتمدة في الأردن. تُحفظ بياناتك تلقائياً على جهازك مع خيار النسخ السحابي عبر Google.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigateToPath('/admin')}
              className={`shrink-0 hover:underline cursor-pointer ${
                isAdminUser ? 'font-semibold text-accent' : 'font-medium text-ink-muted hover:text-accent'
              }`}
            >
              لوحة الإدارة
            </button>
            {(() => {
              const waUrl = buildWhatsAppPaymentUrl(
                paymentConfig.whatsappNumber || DEFAULT_PAYMENT_CONFIG.whatsappNumber,
                'السلام عليكم، عندي استفسار عن منصة معيار.'
              );
              return waUrl ? (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 font-medium text-accent hover:underline"
                >
                  تواصل واتساب
                </a>
              ) : null;
            })()}
            <PWAInstallButton variant="link" />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="shrink-0 font-medium text-accent hover:underline cursor-pointer"
            >
              تثبيت التطبيق / الإعدادات
            </button>
          </div>
        </div>
      </footer>

      <EvidenceFormModal
        isOpen={evidenceModalOpen}
        track={state.profile.track}
        initial={evidenceDraft}
        currentMasteryByIndicator={currentMasteryByIndicator}
        onClose={() => {
          setEvidenceModalOpen(false);
          setEvidenceDraft(null);
        }}
        onSave={handleSaveEvidence}
      />

      <SettingsModal
        isOpen={settingsOpen}
        state={state}
        fontSize={fontSize}
        onChangeFontSize={setFontSize}
        isActivated={isActivated}
        isAdminUser={isAdminUser}
        totalEvidences={totalEvidences}
        onOpenActivation={() => openActivationModal()}
        onOpenAdminCodes={() => navigateToPath('/admin')}
        authUser={authUser}
        authReady={authReady}
        cloudStatus={cloudStatus}
        cloudError={cloudError}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onUploadLocalToCloud={handleUploadLocalToCloud}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onLoadDemo={() => {
          const demo = createDemoState(state.profile);
          setState(demo);
          notify('تم تحميل النموذج التجريبي (6 أدلة).');
          if (authUser) {
            void runCloudMutation(
              (uid) => uploadFullPortfolioToCloud(uid, demo),
              'حُفظ النموذج محلياً وتعذّرت مزامنته سحابياً.'
            );
          }
        }}
        onImportState={(nextState) => {
          setState(nextState);
          if (authUser) {
            void runCloudMutation(
              (uid) => uploadFullPortfolioToCloud(uid, nextState),
              'تم الاسترجاع محلياً وتعذّرت المزامنة السحابية حالياً.'
            );
          }
        }}
        onResetAll={() => {
          setState(createInitialState());
          notify('تم مسح جميع البيانات المحلية على هذا الجهاز.');
        }}
        onNotify={notify}
      />

      <ActivationModal
        isOpen={activationOpen}
        reason={activationReason}
        totalEvidences={totalEvidences}
        isActivated={isActivated}
        isAdminUser={isAdminUser}
        authUser={authUser}
        authBusy={authBusy}
        paymentConfig={paymentConfig}
        onClose={() => {
          setActivationOpen(false);
          setActivationReason(null);
        }}
        onSignInGoogle={handleSignInGoogle}
        onRedeemCode={handleRedeemCode}
        onNotify={notify}
      />

      <OfflineIndicator />

      {toastMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
