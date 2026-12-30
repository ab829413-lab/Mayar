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
  getLocalDateString,
} from './utils/cloudSync';
import { getFriendlySyncInfo } from './utils/syncStatus';
import {
  FontSizePreference,
  LoadPortfolioResult,
  createDemoState,
  createInitialState,
  createRecoverySnapshot,
  loadFontSizePreference,
  loadPortfolioStateWithStatus,
  restoreLastGoodSnapshot,
  saveFontSizePreference,
  savePortfolioState,
  triggerFileDownload,
} from './utils/storage';
import {
  DEFAULT_PAYMENT_CONFIG,
  FREE_EVIDENCE_LIMIT,
  PaymentConfig,
  assertCanAddEvidence,
  buildWhatsAppPaymentUrl,
  countTotalEvidences,
  isAdminEmail,
  loadOfflineLicenseCache,
  saveOfflineLicenseCache,
  validatePortfolioLicenseCount,
} from './utils/licensing';
import {
  ConflictResolutionChoice,
  SyncComparisonResult,
  applyConflictResolutions,
  comparePortfolios,
  mergePortfolios,
} from './utils/syncEngine';
import {
  deleteCloudEvidence,
  fetchAllCloudPortfolio,
  getPaymentConfig,
  redeemActivationCode,
  saveCloudEvidence,
  saveCloudMastery,
  saveCloudProfile,
  signInWithGoogle,
  signOutCloud,
  subscribeToAuth,
  subscribeToLicense,
  uploadFullPortfolioToCloud,
} from './services/firebase';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DashboardView } from './components/DashboardView';
import { MyEvidencesSection, MyEvidencesView } from './components/MyEvidencesView';
import { ProfileHubView } from './components/ProfileHubView';
import { OnboardingView } from './components/OnboardingView';
import { StandardsView } from './components/StandardsView';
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
import { SyncConflictModal } from './components/SyncConflictModal';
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
  const initialLoadRef = useRef<LoadPortfolioResult | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadPortfolioStateWithStatus();
  }

  const [state, setState] = useState<PortfolioState>(() => {
    const loaded = initialLoadRef.current!.state;
    const params = new URLSearchParams(window.location.search);
    if (
      initialLoadRef.current!.status !== 'corrupted' &&
      params.get('autostart') === '1' &&
      !loaded.profile.onboarded
    ) {
      return createDemoState();
    }
    return loaded;
  });

  const [corruptedRecovery, setCorruptedRecovery] = useState<{
    rawCorrupted?: string;
    lastGoodAvailable: boolean;
    message: string;
  } | null>(() =>
    initialLoadRef.current!.status === 'corrupted'
      ? {
          rawCorrupted: initialLoadRef.current!.rawCorrupted,
          lastGoodAvailable: initialLoadRef.current!.lastGoodAvailable,
          message:
            initialLoadRef.current!.error ||
            'تعذّر قراءة البيانات المحلية السابقة. لم يُمسح الملف لحماية بياناتك.',
        }
      : null
  );
  const [localSaveError, setLocalSaveError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | undefined>(() => state.lastSyncedAt);
  const [pendingConflict, setPendingConflict] = useState<{
    cloudState: PortfolioState;
    comparison: SyncComparisonResult;
  } | null>(null);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [conflictBusy, setConflictBusy] = useState(false);

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(ActiveTab.HOME);
  const [evidencesSection, setEvidencesSection] = useState<MyEvidencesSection>('list');
  const [selectedCode, setSelectedCode] = useState<string>('1.1.1');
  const [evidenceModalOpen, setEvidenceModalOpen] = useState(false);
  const [evidenceDraft, setEvidenceDraft] = useState<EvidenceDraftInitial | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'profile' | 'backup'>('profile');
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
    // Do NOT overwrite corrupted localStorage until the user explicitly recovers or clears it!
    if (corruptedRecovery) return;
    const result = savePortfolioState(state);
    if (result.ok) {
      setLocalSaveError(null);
    } else {
      setLocalSaveError(result.message);
    }
  }, [state, corruptedRecovery]);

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

  const isAdminUserRef = useRef(false);
  const licenseActiveRef = useRef(false);

  // On sign-in: fetch ALL pages via cursor pagination and compare local vs cloud safely.
  // NEVER auto-overwrite local state with incoming Firebase snapshots!
  useEffect(() => {
    if (!authReady || !authUser) return;
    let cancelled = false;
    setCloudStatus('loading');
    setCloudError(null);

    void (async () => {
      try {
        const remote = await fetchAllCloudPortfolio(authUser.uid);
        if (cancelled) return;

        if (!remote.complete) {
          setCloudStatus('partial');
          setCloudError('تعذّر تحميل جميع صفحات النسخة السحابية. لم تُعدَّل أو تُحذف أي بيانات.');
          return;
        }

        const cloudState = buildPortfolioStateFromCloud(
          remote.profile ? remote.profile : { onboarded: remote.exists },
          remote.indicators,
          remote.evidences,
          remote.tombstones
        );
        if (remote.exists && !remote.profile) {
          cloudState.profile.onboarded = true;
        }

        const localState = stateRef.current;
        const comparison = comparePortfolios(localState, cloudState);

        if (comparison.status === 'empty') {
          setCloudStatus('idle');
          setCloudError(null);
          setPendingConflict(null);
          setOnboardingCloudMsg('لم يُعثر على ملف مزامن لهذا الحساب بعد — أكمل الإعداد للبدء.');
        } else if (comparison.status === 'identical') {
          const now = Date.now();
          setPendingConflict(null);
          setConflictModalOpen(false);
          setLastSyncedAt(now);
          setState((prev) => ({ ...prev, lastSyncedAt: now }));
          setCloudStatus('synced');
          setCloudError(null);
          setOnboardingCloudMsg(null);
        } else if (comparison.status === 'local_only') {
          setPendingConflict(null);
          setCloudStatus('needs_upload');
          setCloudError(null);
          setOnboardingCloudMsg(null);
          notify('تم تسجيل الدخول! افتح الإعدادات لرفع بياناتك المحلية إلى السحابة.');
        } else if (comparison.status === 'cloud_only') {
          const now = Date.now();
          const hydrated: PortfolioState = { ...cloudState, lastSyncedAt: now };
          setPendingConflict(null);
          setConflictModalOpen(false);
          setLastSyncedAt(now);
          setState(hydrated);
          setCloudStatus('synced');
          setCloudError(null);
          setOnboardingCloudMsg(null);
        } else {
          // BOTH local and cloud contain data with differences -> ask user BEFORE replacing or merging!
          setPendingConflict({ cloudState, comparison });
          setCloudStatus('conflict');
          setCloudError(null);
          setOnboardingCloudMsg(null);
          setConflictModalOpen(true);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = formatCloudErrorMessage(
          err,
          'تعذّرت قراءة النسخة السحابية حالياً؛ بياناتك المحلية محفوظة.'
        );
        setCloudStatus('error');
        setCloudError(msg);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, authUser, notify]);

  const runCloudMutation = useCallback(
    async (
      task: (uid: string) => Promise<void>,
      onErrorFallback: string,
      onSuccessMessage?: string
    ) => {
      if (!authUser) return;
      setCloudStatus('syncing');
      setCloudError(null);
      try {
        await task(authUser.uid);
        const now = Date.now();
        setLastSyncedAt(now);
        setState((prev) => ({ ...prev, lastSyncedAt: now }));
        setCloudStatus('synced');
        if (onSuccessMessage) {
          notify(onSuccessMessage);
        }
      } catch (err) {
        const raw = err instanceof Error ? err.message : String(err ?? '');
        if (raw.startsWith('FREE_LIMIT_REACHED:')) {
          setCloudStatus('error');
          const limitMsg = `وصلت للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة للمزامنة والرفع.`;
          setCloudError(limitMsg);
          notify(limitMsg);
          setActivationReason(limitMsg);
          setActivationOpen(true);
          return;
        }
        if (raw === 'CLOUD_READ_INCOMPLETE') {
          setCloudStatus('partial');
          const msg = 'تعذّر التحقق من اكتمال صفحات حسابك؛ أُلغي الحذف/الاستبدال لحماية بياناتك.';
          setCloudError(msg);
          notify(msg);
          return;
        }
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
    const activatedNow = Boolean(isAdminUserRef.current || licenseActiveRef.current);
    const localCount = countTotalEvidences(stateRef.current.records);
    const licenseCheck = validatePortfolioLicenseCount(localCount, activatedNow);
    if (!licenseCheck.ok) {
      setActivationReason(licenseCheck.message);
      setActivationOpen(true);
      notify(licenseCheck.message);
      return;
    }

    setCloudStatus('syncing');
    setCloudError(null);
    try {
      await uploadFullPortfolioToCloud(authUser.uid, stateRef.current, {
        isActivated: activatedNow,
      });
      const now = Date.now();
      setLastSyncedAt(now);
      setState((prev) => ({ ...prev, lastSyncedAt: now }));
      setCloudStatus('synced');
      notify('تم رفع ومزامنة ملفك بالكامل مع السحابة بنجاح.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err ?? '');
      if (raw.startsWith('FREE_LIMIT_REACHED:')) {
        const msg = `وصلت للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة للمزامنة والرفع.`;
        setCloudStatus('error');
        setCloudError(msg);
        setActivationReason(msg);
        setActivationOpen(true);
        return;
      }
      if (raw === 'CLOUD_READ_INCOMPLETE') {
        const msg = 'تعذّر التحقق من اكتمال صفحات السحابة؛ لم يُرفع أو يُحذف أي ملف.';
        setCloudStatus('partial');
        setCloudError(msg);
        notify(msg);
        return;
      }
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
  useEffect(() => {
    isAdminUserRef.current = isAdminUser;
    licenseActiveRef.current = licenseActive;
  }, [isAdminUser, licenseActive]);

  const openActivationModal = useCallback((reason?: string) => {
    setActivationReason(reason || null);
    setActivationOpen(true);
  }, []);

  const openSettings = useCallback((section: 'profile' | 'backup' = 'profile') => {
    setSettingsInitialSection(section);
    setSettingsOpen(true);
  }, []);

  const friendlySyncInfo = useMemo(
    () => getFriendlySyncInfo(Boolean(authUser), cloudStatus, lastSyncedAt),
    [authUser, cloudStatus, lastSyncedAt]
  );

  const lastActiveCode = useMemo(() => {
    let latestCode = '';
    let latestTime = 0;
    for (const [code, rec] of Object.entries(state.records)) {
      if (rec.evidences.length === 0 && rec.mastery === MasteryLevel.NONE) continue;
      if ((rec.updatedAt ?? 0) > latestTime) {
        latestTime = rec.updatedAt ?? 0;
        latestCode = code;
      }
      for (const ev of rec.evidences) {
        const t = ev.updatedAt ?? ev.createdAtMs ?? 0;
        if (t >= latestTime) {
          latestTime = t;
          latestCode = ev.indicatorCode;
        }
      }
    }
    return latestCode;
  }, [state.records]);

  const handleQuickBackupDownload = useCallback(() => {
    const json = JSON.stringify(stateRef.current, null, 2);
    triggerFileDownload(
      `miyar-backup-${getLocalDateString()}.json`,
      json,
      'application/json;charset=utf-8'
    );
    notify('تم تنزيل نسخة احتياطية من ملفك بنجاح.');
  }, [notify]);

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

  const handleResolveConflictLocal = useCallback(async () => {
    if (!authUser || !pendingConflict) return;
    setConflictBusy(true);
    try {
      createRecoverySnapshot(stateRef.current, 'قبل اعتماد النسخة المحلية ومزامنتها');
      const activatedNow = Boolean(isAdminUserRef.current || licenseActiveRef.current);
      const licenseCheck = validatePortfolioLicenseCount(
        countTotalEvidences(stateRef.current.records),
        activatedNow
      );
      if (!licenseCheck.ok) {
        setConflictBusy(false);
        setActivationReason(licenseCheck.message);
        setActivationOpen(true);
        return;
      }
      await uploadFullPortfolioToCloud(authUser.uid, stateRef.current, {
        isActivated: activatedNow,
      });
      const now = Date.now();
      setLastSyncedAt(now);
      setState((prev) => ({ ...prev, lastSyncedAt: now }));
      setPendingConflict(null);
      setConflictModalOpen(false);
      setCloudStatus('synced');
      notify('تم اعتماد نسختك المحلية ورفعها للسحابة بنجاح (مع نسخة استرجاع محلية).');
    } catch (err) {
      const msg = formatCloudErrorMessage(err, 'تعذّر رفع النسخة المحلية حالياً.');
      setCloudStatus('error');
      setCloudError(msg);
      notify(msg);
    } finally {
      setConflictBusy(false);
    }
  }, [authUser, pendingConflict, notify]);

  const handleResolveConflictCloud = useCallback(() => {
    if (!pendingConflict) return;
    createRecoverySnapshot(stateRef.current, 'قبل استبدال المحلي بالنسخة السحابية');
    const now = Date.now();
    setState({ ...pendingConflict.cloudState, lastSyncedAt: now });
    setLastSyncedAt(now);
    setPendingConflict(null);
    setConflictModalOpen(false);
    setCloudStatus('synced');
    notify('تم اعتماد النسخة السحابية (وحفظ نسخة استرجاع محلية من نسختك السابقة).');
  }, [pendingConflict, notify]);

  const handleResolveConflictMerge = useCallback(
    async (choices: Record<string, ConflictResolutionChoice>) => {
      if (!authUser || !pendingConflict) return;
      setConflictBusy(true);
      try {
        createRecoverySnapshot(stateRef.current, 'قبل دمج النسخة المحلية والسحابية');
        const merged = mergePortfolios(stateRef.current, pendingConflict.cloudState, 'local');
        const resolved = applyConflictResolutions(merged.state, merged.conflicts, choices);
        const activatedNow = Boolean(isAdminUserRef.current || licenseActiveRef.current);
        const mergedCount = countTotalEvidences(resolved.records);
        const licenseCheck = validatePortfolioLicenseCount(mergedCount, activatedNow);
        if (!licenseCheck.ok) {
          setConflictBusy(false);
          setActivationReason(
            `بعد دمج النسختين يصبح العدد ${mergedCount} أدلة، بينما الحد المجاني ${FREE_EVIDENCE_LIMIT} أدلة. فعّل النسخة الكاملة أو اختر إحدى النسختين.`
          );
          setActivationOpen(true);
          return;
        }
        const now = Date.now();
        const finalState: PortfolioState = { ...resolved, lastSyncedAt: now };
        setState(finalState);
        await uploadFullPortfolioToCloud(authUser.uid, finalState, {
          isActivated: activatedNow,
        });
        setLastSyncedAt(now);
        setPendingConflict(null);
        setConflictModalOpen(false);
        setCloudStatus('synced');
        notify('تم دمج النسختين ومزامنتهما بأمان (مع حفظ نسخة استرجاع محلية).');
      } catch (err) {
        const msg = formatCloudErrorMessage(
          err,
          'تم الدمج محلياً وتعذّرت مزامنته للسحابة حالياً.'
        );
        setCloudStatus('error');
        setCloudError(msg);
        notify(msg);
      } finally {
        setConflictBusy(false);
      }
    },
    [authUser, pendingConflict, notify]
  );

  const handleOnboardingComplete = (profile: UserProfile, loadDemo: boolean) => {
    if (loadDemo) {
      const demo = createDemoState(profile);
      setState(demo);
      notify('تم تحميل النموذج التجريبي لتبدأ الاستكشاف فوراً.');
      if (authUser && isActivated) {
        void runCloudMutation(
          async (uid) => {
            await uploadFullPortfolioToCloud(uid, demo, { isActivated: true });
          },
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
    if (tab === ActiveTab.BANK) {
      setEvidencesSection('bank');
      setActiveTab(ActiveTab.EVIDENCES);
    } else if (tab === ActiveTab.EVIDENCES) {
      setEvidencesSection('list');
      setActiveTab(ActiveTab.EVIDENCES);
    } else {
      setActiveTab(tab);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSetMastery = (code: string, mastery: MasteryLevel) => {
    const snapshotProfile = stateRef.current.profile;
    const snapshotChecklist = stateRef.current.checklist;
    const now = Date.now();

    setState((prev) => {
      const existing = prev.records[code] ?? { mastery: MasteryLevel.NONE, evidences: [] };
      return {
        ...prev,
        records: {
          ...prev.records,
          [code]: {
            ...existing,
            mastery,
            updatedAt: now,
          },
        },
      };
    });

    if (authUser) {
      void runCloudMutation(
        (uid) => saveCloudMastery(uid, code, mastery, snapshotProfile, snapshotChecklist, now),
        'حُفظ التقييم محلياً وتعذّرت مزامنته حالياً.'
      );
    }
  };

  const handleOpenAddEvidence = (code?: string, suggestion?: BankEvidenceIdea) => {
    const currentTotal = countTotalEvidences(stateRef.current.records);
    const guard = assertCanAddEvidence(currentTotal, isActivated);
    if (!guard.ok) {
      openActivationModal(
        `وصلت للحد المجاني (${FREE_EVIDENCE_LIMIT} أدلة). فعّل النسخة الكاملة دفعة واحدة لإضافة أدلة غير محدودة وتصدير ملفك.`
      );
      return;
    }
    const targetCode = code ?? '';
    setToastMsg(null);
    setEvidenceDraft({
      indicatorCode: targetCode,
      title: suggestion?.title || '',
      type: suggestion?.type,
      experience: suggestion?.recommendedExperience,
      reflection: '',
      link: '',
      isSuggestion: Boolean(suggestion),
    });
    setEvidenceModalOpen(true);
  };

  const handleEditEvidence = (item: EvidenceItem) => {
    setToastMsg(null);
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
      mastery: state.records[item.indicatorCode]?.mastery ?? MasteryLevel.NONE,
    });
    setEvidenceModalOpen(true);
  };

  const handleSaveEvidence = (item: EvidenceItem, mastery: MasteryLevel) => {
    const snapshotProfile = stateRef.current.profile;
    const snapshotChecklist = stateRef.current.checklist;
    const existingForIndicator = stateRef.current.records[item.indicatorCode]?.evidences ?? [];
    const existingItem = existingForIndicator.find((e) => e.id === item.id);
    const isEditingExisting = Boolean(existingItem);
    if (!isEditingExisting) {
      const guard = assertCanAddEvidence(countTotalEvidences(stateRef.current.records), isActivated);
      if (!guard.ok) {
        setEvidenceModalOpen(false);
        setEvidenceDraft(null);
        openActivationModal(guard.message);
        return;
      }
    }

    const now = Date.now();
    const stampedItem: EvidenceItem = {
      ...item,
      createdAtMs: existingItem?.createdAtMs ?? now,
      updatedAt: now,
    };

    setState((prev) => {
      const existing = prev.records[item.indicatorCode] ?? {
        mastery: MasteryLevel.NONE,
        evidences: [],
      };
      const isEditing = existing.evidences.some((e) => e.id === item.id);
      const nextEvidences = isEditing
        ? existing.evidences.map((e) => (e.id === item.id ? stampedItem : e))
        : [...existing.evidences, stampedItem];

      return {
        ...prev,
        records: {
          ...prev.records,
          [item.indicatorCode]: {
            mastery,
            evidences: nextEvidences,
            updatedAt: now,
          },
        },
      };
    });

    setSelectedCode(item.indicatorCode);
    setEvidenceModalOpen(false);
    setEvidenceDraft(null);
    if (authUser) {
      notify('تم حفظ الشاهد بنجاح على جهازك — المزامنة قيد الانتظار');
      void runCloudMutation(
        (uid) =>
          saveCloudEvidence(
            uid,
            stampedItem,
            mastery,
            snapshotProfile,
            snapshotChecklist,
            isActivated
          ),
        'تم حفظ الشاهد بنجاح على جهازك — تعذرت المزامنة، يمكنك المحاولة مجدداً',
        'تم حفظ الشاهد بنجاح على جهازك — تمت المزامنة'
      );
    } else {
      notify('تم حفظ الشاهد بنجاح على جهازك');
    }
  };

  const handleDeleteEvidence = (indicatorCode: string, evidenceId: string) => {
    const existing = stateRef.current.records[indicatorCode];
    if (!existing) return;
    const nextEvidences = existing.evidences.filter((e) => e.id !== evidenceId);
    const nextMastery = nextEvidences.length === 0 ? MasteryLevel.NONE : existing.mastery;
    const deletedAt = Date.now();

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
            updatedAt: deletedAt,
          },
        },
        deletedEvidences: {
          ...(prev.deletedEvidences ?? {}),
          [evidenceId]: {
            id: evidenceId,
            indicatorCode,
            deletedAt,
          },
        },
      };
    });
    notify('تم حذف الدليل من ملفك (وسُجِّل الحذف لمنع عودته عند المزامنة).');

    if (authUser) {
      void runCloudMutation(
        (uid) => deleteCloudEvidence(uid, indicatorCode, evidenceId, nextMastery, deletedAt),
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

  const supportWhatsAppUrl = buildWhatsAppPaymentUrl(
    paymentConfig.whatsappNumber || DEFAULT_PAYMENT_CONFIG.whatsappNumber,
    'السلام عليكم، عندي استفسار عن منصة معيار.'
  );

  return (
    <div className="mobile-bottom-pad flex min-h-screen flex-col bg-canvas text-ink">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenAddEvidence={() => handleOpenAddEvidence(undefined)}
        onOpenSettings={() => openSettings('profile')}
      />

      {corruptedRecovery ? (
        <div role="alert" className="no-print border-b border-danger/30 bg-danger-soft">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-danger sm:px-6">
            <span className="font-semibold">{corruptedRecovery.message}</span>
            <div className="flex flex-wrap items-center gap-2">
              {corruptedRecovery.lastGoodAvailable ? (
                <button
                  type="button"
                  onClick={() => {
                    const restored = restoreLastGoodSnapshot();
                    if (restored) {
                      setCorruptedRecovery(null);
                      setState(restored);
                      notify('تم استرداد آخر نسخة سليمة محفوظة على جهازك.');
                    } else {
                      notify('تعذّر قراءة آخر نسخة سليمة.');
                    }
                  }}
                  className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white cursor-pointer"
                >
                  استرداد آخر نسخة سليمة
                </button>
              ) : null}
              {corruptedRecovery.rawCorrupted ? (
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      'miyar-corrupted-raw.txt',
                      corruptedRecovery.rawCorrupted || '',
                      'text/plain;charset=utf-8'
                    )
                  }
                  className="rounded-lg border border-danger/40 bg-surface px-3 py-1.5 font-semibold text-danger cursor-pointer"
                >
                  تنزيل الملف التالف للفحص
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setCorruptedRecovery(null);
                  setState(createInitialState());
                }}
                className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 font-medium text-ink cursor-pointer"
              >
                بدء ملف جديد
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {localSaveError ? (
        <div role="alert" className="no-print border-b border-warn/30 bg-warn-soft">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-medium text-warn sm:px-6">
            <span>{localSaveError}</span>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  'miyar-emergency-backup.json',
                  JSON.stringify(stateRef.current, null, 2),
                  'application/json;charset=utf-8'
                )
              }
              className="shrink-0 font-bold underline cursor-pointer"
            >
              تنزيل نسخة احتياطية الآن
            </button>
          </div>
        </div>
      ) : null}

      {cloudStatus === 'conflict' && pendingConflict && !conflictModalOpen ? (
        <div role="alert" className="no-print border-b border-warn/30 bg-warn-soft">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-medium text-warn sm:px-6">
            <span>يوجد اختلاف بين نسختك المحلية والسحابية — لم يُستبدل أي ملف تلقائياً.</span>
            <button
              type="button"
              onClick={() => setConflictModalOpen(true)}
              className="shrink-0 font-bold underline cursor-pointer"
            >
              حسم التعارض الآن
            </button>
          </div>
        </div>
      ) : null}

      {!isActivated ? (
        <div className="no-print hidden border-b border-border-hairline bg-accent-soft/80 md:block">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
            <span className="font-medium text-ink">
              {totalEvidences >= FREE_EVIDENCE_LIMIT ? (
                <>
                  التجربة المجانية (حتى <strong className="tabular-nums">{FREE_EVIDENCE_LIMIT}</strong> شواهد) · فعّل النسخة الكاملة لإضافة المزيد والتصدير
                </>
              ) : (
                <>
                  التجربة المجانية: <strong className="tabular-nums text-accent">{totalEvidences}</strong> من{' '}
                  <strong className="tabular-nums">{FREE_EVIDENCE_LIMIT}</strong> شواهد · التصفح وبنك الأفكار وفحص صيغة الروابط مجاني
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
        {activeTab === ActiveTab.HOME ? (
          <DashboardView
            profile={state.profile}
            records={state.records}
            stats={stats}
            syncInfo={friendlySyncInfo}
            isActivated={isActivated}
            totalEvidences={totalEvidences}
            lastActiveCode={lastActiveCode}
            onAddEvidence={(code) => handleOpenAddEvidence(code)}
            onNavigateTab={handleSelectTab}
            onJumpToIndicator={handleJumpToIndicator}
            onOpenSettings={() => openSettings('profile')}
            onOpenActivation={() => openActivationModal()}
          />
        ) : null}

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
            onOpenSettings={() => openSettings('profile')}
          />
        ) : null}

        {activeTab === ActiveTab.EVIDENCES || activeTab === ActiveTab.BANK ? (
          <MyEvidencesView
            profile={state.profile}
            records={state.records}
            activeSection={activeTab === ActiveTab.BANK ? 'bank' : evidencesSection}
            onChangeSection={(sec) => {
              setEvidencesSection(sec);
              if (activeTab === ActiveTab.BANK && sec === 'list') {
                setActiveTab(ActiveTab.EVIDENCES);
              }
            }}
            onAddEvidence={() => handleOpenAddEvidence(undefined)}
            onEditEvidence={handleEditEvidence}
            onDeleteEvidence={handleDeleteEvidence}
            onJumpToIndicator={handleJumpToIndicator}
            onUseIdea={handleUseBankIdea}
          />
        ) : null}

        {activeTab === ActiveTab.PROFILE ? (
          <ProfileHubView
            profile={state.profile}
            stats={stats}
            syncInfo={friendlySyncInfo}
            isActivated={isActivated}
            isAdminUser={isAdminUser}
            totalEvidences={totalEvidences}
            whatsappUrl={supportWhatsAppUrl}
            onNavigateTab={handleSelectTab}
            onOpenSettings={(sec) => openSettings(sec || 'profile')}
            onOpenActivation={() => openActivationModal()}
            onOpenAdmin={() => navigateToPath('/admin')}
            onQuickBackupDownload={handleQuickBackupDownload}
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
            onBackToProfile={() => handleSelectTab(ActiveTab.PROFILE)}
          />
        ) : null}

        {activeTab === ActiveTab.ONEDRIVE ? (
          <OneDrivePlannerView
            profile={state.profile}
            records={state.records}
            checklist={state.checklist}
            onToggleChecklist={handleToggleChecklist}
            onNotify={notify}
            onBackToProfile={() => handleSelectTab(ActiveTab.PROFILE)}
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
        institutionConfig={state.profile.institutionConfig}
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
        initialSection={settingsInitialSection}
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
        lastSyncedAt={lastSyncedAt}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onUploadLocalToCloud={handleUploadLocalToCloud}
        onOpenConflictModal={() => setConflictModalOpen(true)}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onLoadDemo={() => {
          const demo = createDemoState(state.profile);
          createRecoverySnapshot(stateRef.current, 'قبل تعبئة النموذج التجريبي');
          setState(demo);
          notify('تم تحميل النموذج التجريبي (6 أدلة) محلياً.');
          if (authUser && isActivated) {
            void runCloudMutation(
              async (uid) => {
                await uploadFullPortfolioToCloud(uid, demo, { isActivated: true });
              },
              'حُفظ النموذج محلياً وتعذّرت مزامنته سحابياً.'
            );
          }
        }}
        onImportState={(nextState, options) => {
          setState(nextState);
          if (authUser && options.uploadToCloud) {
            const check = validatePortfolioLicenseCount(
              countTotalEvidences(nextState.records),
              isActivated
            );
            if (!check.ok) {
              setActivationReason(check.message);
              setActivationOpen(true);
              return;
            }
            void runCloudMutation(
              async (uid) => {
                await uploadFullPortfolioToCloud(uid, nextState, { isActivated });
              },
              'تم الاسترجاع محلياً وتعذّرت المزامنة السحابية حالياً.'
            );
          }
        }}
        onResetAll={() => {
          createRecoverySnapshot(stateRef.current, 'قبل مسح البيانات المحلية');
          setState(createInitialState());
          notify('تم مسح جميع البيانات المحلية على هذا الجهاز (مع حفظ نسخة استرجاع تلقائية).');
        }}
        onNotify={notify}
      />

      {pendingConflict ? (
        <SyncConflictModal
          isOpen={conflictModalOpen}
          comparison={pendingConflict.comparison}
          busy={conflictBusy}
          onChooseLocal={() => void handleResolveConflictLocal()}
          onChooseCloud={handleResolveConflictCloud}
          onChooseMerge={(choices) => void handleResolveConflictMerge(choices)}
          onClose={() => setConflictModalOpen(false)}
        />
      ) : null}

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

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
      />

      <OfflineIndicator />

      {toastMsg ? (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-4 z-50 mx-auto max-w-md rounded-xl bg-ink px-4 py-3 text-center text-xs font-semibold text-white shadow-lg md:right-auto md:bottom-5 md:left-1/2 md:-translate-x-1/2"
        >
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
