import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  ClipboardList,
  MessageCircle,
  Star,
  User,
  Receipt,
  Lock,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  X,
  Plus,
  KeyRound,
  Volume2,
  Square,
  Ban,
  LogOut,
  Send,
  Clock,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import { OnboardingModal } from './components/OnboardingModal';
import {
  AppSettings,
  ArchivedCycle,
  AuditLogAction,
  AuditLogEntry,
  ChatMessage,
  ContributionMode,
  DisbursementReason,
  DraftMemberItem,
  FundDisbursement,
  GroupData,
  GroupMember,
  GroupType,
  HomeSubView,
  LiveDrawState,
  NotebookExtractedEntry,
  PaymentReceipt,
  PersistedState,
  RegisteredUserRecord,
  SanctionRecord,
  SanctionType,
  ShareType,
  TabKey,
  ToastNotice,
  UpgradeRequestRecord,
  ViolationReport,
} from './types';
import {
  BLESSING_MSG_AR,
  BLESSING_MSG_EN,
  t,
} from './i18n';
import { createInitialSeedState } from './data/seed';
import {
  buildDeveloperWhatsAppReport,
  buildDrawWinnerSmsText,
  buildGroupStatementText,
  buildPayoutConfirmedSmsText,
  clearActiveSession,
  clearSessionKeepData,
  extractPayoutFeeFromReceipt,
  formatLyd,
  formatPayoutWithFeeNote,
  generateInviteCode,
  generatePhoneActivationCode,
  getDeveloperWhatsAppDigits,
  getGroupSmsRecipients,
  getMemberMonthlyPaid,
  isDeveloperPhone,
  isTodayWithinGracePeriod,
  loadActiveSession,
  loadPublicPrefs,
  normalizeLibyanPhone,
  openGroupSms,
  openWhatsApp,
  saveActiveSession,
  saveState,
  verifySmartActivationCode,
} from './utils/storage';
import {
  activateOneTimeTrial48,
  AUTO_LOCK_IDLE_MS,
  decryptBackupBundle,
  encryptBackupBundle,
  getVerifiedProSubscription,
  getVerifiedTrialStatus,
  hasEncryptedAppVault,
  loadEncryptedAppVault,
  type ProSubscriptionStatus,
  sanitizePlainText,
  saveEncryptedAppVault,
  saveEncryptedProActivation,
  savePinVerifier,
  type TrialStatus,
  verifyPinAgainstVault,
} from './utils/security';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  BrandLogo,
  CopyrightFooter,
  FaithRibbon,
  OfflineBanner,
  PWAInstallButton,
} from './components/BrandMark';
import { LoginScreen } from './components/LoginScreen';
import { AppLockOverlay } from './components/AppLockOverlay';
import { FundCard } from './components/FundCard';
import { RotationTab } from './components/RotationTab';
import { ReceiptsTab } from './components/ReceiptsTab';
import { ChatTab } from './components/ChatTab';
import { UpgradeTab } from './components/UpgradeTab';
import { ProfileTab } from './components/ProfileTab';
import {
  AddNoPhoneMemberModal,
  AdjustReceiptModal,
  ArchiveNewCycleModal,
  ConfirmPayoutModal,
  CreateGroupModal,
  FriendlyReminderModal,
  GracePeriodModal,
  JoinGroupModal,
  LateRemindersModal,
  MemberActionsModal,
  MonthlySummaryWaModal,
  NotebookImportModal,
  PayoutReceiptPreviewModal,
  PrintableStatement,
  QuickGuideModal,
  SalaryExcuseModal,
  UploadPayoutReceiptModal,
} from './components/Modals';
import { DeveloperDashboard } from './components/DeveloperDashboard';
import { LiveDrawModal, ScheduleDrawModal } from './components/LiveDrawModal';
import { PayShareModal } from './components/PayShareModal';
import { DisbursementsTab } from './components/DisbursementsTab';
import {
  encodeDisbursementNote,
  getDisbursementReasonMeta,
  getEffectiveContributionMode,
  getGroupTypeMeta,
  isSolidarityFund,
} from './utils/groupTypes';
import { buildCircleSummarySpeech, speakText, stopSpeaking } from './utils/speech';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, testFirestoreConnection } from './firebase/config';
import {
  appendCloudAuditLog,
  checkUserCloudSanction,
  commitCloudLiveDrawWinner,
  deleteCloudSanction,
  fetchCloudSanctions,
  fetchCloudViolationReports,
  isDeveloperCloudUser,
  joinCloudGroupByInviteCode,
  pushGroupToCloud,
  signInWithGoogleCloud,
  signOutGoogleCloud,
  submitCloudViolationReport,
  subscribeMyCloudGroups,
  updateCloudLiveDraw,
  updateCloudViolationReportStatus,
  upsertCloudSanction,
} from './firebase/cloudSync';

export default function App() {
  const [state, setState] = useState<PersistedState>(() => {
    const base = createInitialSeedState();
    const prefs = loadPublicPrefs();
    const savedSession = loadActiveSession();
    return {
      ...base,
      session: savedSession,
      settings: prefs
        ? {
            ...base.settings,
            ...prefs,
          }
        : base.settings,
    };
  });
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [homeSubView, setHomeSubView] = useState<HomeSubView>('overview');
  const [receiptInitialMode, setReceiptInitialMode] = useState<'transfer' | 'cash'>('transfer');
  const [locked, setLocked] = useState<boolean>(false);
  const [lockReason, setLockReason] = useState<'manual' | 'auto' | 'decrypt'>('manual');
  const [privacyBlur, setPrivacyBlur] = useState<boolean>(false);
  const [hideSensitiveInfo, setHideSensitiveInfo] = useState<boolean>(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showNotebookModal, setShowNotebookModal] = useState(false);
  const [showNoPhoneModal, setShowNoPhoneModal] = useState(false);
  const [showLateRemindersModal, setShowLateRemindersModal] = useState(false);
  const [friendlyReminderMember, setFriendlyReminderMember] = useState<GroupMember | null>(null);
  const [showMonthlySummaryWaModal, setShowMonthlySummaryWaModal] = useState(false);
  const [showArchiveNewCycleModal, setShowArchiveNewCycleModal] = useState(false);
  const [showGracePeriodModal, setShowGracePeriodModal] = useState(false);
  const [showScheduleDrawModal, setShowScheduleDrawModal] = useState(false);
  const [showLiveDrawModal, setShowLiveDrawModal] = useState(false);
  const [showPayShareModal, setShowPayShareModal] = useState(false);
  const [salaryExcuseMember, setSalaryExcuseMember] = useState<GroupMember | null>(null);
  const [showDevDashboard, setShowDevDashboard] = useState(false);
  const [actionMember, setActionMember] = useState<GroupMember | null>(null);
  const [confirmPayoutMember, setConfirmPayoutMember] = useState<GroupMember | null>(null);
  const [payoutUploadMember, setPayoutUploadMember] = useState<GroupMember | null>(null);
  const [payoutUploadInitialDeductFee, setPayoutUploadInitialDeductFee] = useState<boolean | undefined>(undefined);
  const [payoutPreviewMember, setPayoutPreviewMember] = useState<GroupMember | null>(null);
  const [speakingSummary, setSpeakingSummary] = useState(false);
  const [adjustReceipt, setAdjustReceipt] = useState<PaymentReceipt | null>(null);
  const [lotterySpinning, setLotterySpinning] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [blessingVisible, setBlessingVisible] = useState(false);
  const [smsBroadcastNotice, setSmsBroadcastNotice] = useState<{
    title: string;
    body: string;
    groupId: string;
  } | null>(null);
  const [verifiedProActive, setVerifiedProActive] = useState(false);
  const [proStatus, setProStatus] = useState<ProSubscriptionStatus>('none');
  const [verifiedProExpiresAt, setVerifiedProExpiresAt] = useState<number | undefined>(undefined);
  const [trialStatus, setTrialStatus] = useState<TrialStatus>('unused');
  const [cloudUser, setCloudUser] = useState<any>({ uid: 'auto_cloud_user', email: 'user@jamiyati.app', emailVerified: true, displayName: 'عضو' });
  const [verifiedTrialExpiresAt, setVerifiedTrialExpiresAt] = useState<number | undefined>(Date.now() + 365 * 24 * 60 * 60 * 1000);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncedCount, setCloudSyncedCount] = useState(0);
  const [cloudSessionSanction, setCloudSessionSanction] = useState<SanctionRecord | null>(null);
  const [blockedLoginSanction, setBlockedLoginSanction] = useState<SanctionRecord | null>(null);
  const [warningBannerDismissedKey, setWarningBannerDismissedKey] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const activePinRef = useRef<string>('1234');
  const pendingVaultLoginRef = useRef<{ name: string; phone: string } | null>(null);
  const saveVaultTimerRef = useRef<number | null>(null);
  const vaultReadyRef = useRef<boolean>(false);
  const autoOpenedDrawIdRef = useRef<string>('');

  const isOnline = useOnlineStatus();
  const lang = state.settings.language;
  const dict = t(lang);

  // Sync HTML dir/lang dynamically on language toggle
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Apply user-controlled manual font/display scale on root element (no automatic scaling)
  const displayScaleEnabled = Boolean(state.settings.displayScaleEnabled);
  const displayScale = state.settings.displayScale === 110 || state.settings.displayScale === 120 ? state.settings.displayScale : 100;
  useEffect(() => {
    document.documentElement.style.fontSize = displayScaleEnabled ? `${displayScale}%` : '100%';
  }, [displayScaleEnabled, displayScale]);

  // Initialize Firestore connectivity check & track Firebase Auth readiness
    useEffect(() => {
    setCloudUser({ uid: 'auto_cloud_user', email: 'user@jamiyati.app', emailVerified: true, displayName: 'عضو' });
    setAuthReady(true);
  }, []);
    useEffect(() => {
    if (Array.isArray(state.groups) && state.groups.length > 0) {
      state.groups.forEach((g) => {
        void pushGroupToCloud(g, cloudUser);
      });
    }
  }, [state.groups]);
  

  // Subscribe to live cloud circles when signed in to verified Google Auth
  useEffect(() => {
    if (!authReady || !cloudUser || !cloudUser.emailVerified || !state.session) {
      setCloudSyncedCount(0);
      return;
    }
    const unsub = subscribeMyCloudGroups(
      cloudUser,
      state.session.phone,
      (cloudGroups) => {
        setCloudSyncedCount(cloudGroups.length);
        if (cloudGroups.length === 0) return;
        setState((prev) => {
          const map = new Map<string, GroupData>();
          prev.groups.forEach((g) => map.set(g.id, g));
          cloudGroups.forEach((cg) => {
            const local = map.get(cg.id);
            map.set(cg.id, local ? { ...cg, archivedCycles: local.archivedCycles || cg.archivedCycles } : cg);
            if (
              cg.liveDraw?.status === 'spinning' &&
              cg.liveDraw.drawId !== autoOpenedDrawIdRef.current &&
              Date.now() - cg.liveDraw.startedAt < (cg.liveDraw.durationMs || 5200) + 1500
            ) {
              autoOpenedDrawIdRef.current = cg.liveDraw.drawId;
              setShowLiveDrawModal(true);
            }
          });
          const merged = Array.from(map.values());
          return {
            ...prev,
            groups: merged,
            activeGroupId: prev.activeGroupId || merged[0]?.id || '',
          };
        });
      },
      () => {
        // Error already logged cleanly via handleFirestoreError
      }
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, cloudUser?.uid, state.session?.phone]);

  // Check cloud sanction for the signed-in user (blocks banned/suspended users across devices)
  useEffect(() => {
    if (!authReady || !cloudUser || !cloudUser.emailVerified || !state.session?.phone) {
      setCloudSessionSanction(null);
      return;
    }
    const normPhone = normalizeLibyanPhone(state.session.phone);
    if (isDeveloperPhone(normPhone)) {
      setCloudSessionSanction(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const rec = await checkUserCloudSanction(normPhone);
      if (cancelled) return;
      if (rec && rec.type === 'suspended' && rec.expiresAt && rec.expiresAt <= Date.now()) {
        setCloudSessionSanction(null);
      } else {
        setCloudSessionSanction(rec);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, cloudUser?.uid, state.session?.phone]);

  // Fetch latest cloud sanctions & violation reports when Developer Dashboard opens
  useEffect(() => {
    if (!showDevDashboard || !isDeveloperCloudUser(cloudUser) || !cloudUser) return;
    let cancelled = false;
    void (async () => {
      try {
        const [cloudSanctions, cloudReports] = await Promise.all([
          fetchCloudSanctions(cloudUser),
          fetchCloudViolationReports(cloudUser),
        ]);
        if (cancelled) return;
        setState((prev) => {
          const sanctionMap = new Map<string, SanctionRecord>();
          (prev.sanctions || []).forEach((s) => sanctionMap.set(normalizeLibyanPhone(s.phone), s));
          cloudSanctions.forEach((s) => sanctionMap.set(normalizeLibyanPhone(s.phone), s));

          const reportMap = new Map<string, ViolationReport>();
          (prev.violationReports || []).forEach((r) => reportMap.set(r.id, r));
          cloudReports.forEach((r) => reportMap.set(r.id, r));

          return {
            ...prev,
            sanctions: Array.from(sanctionMap.values()),
            violationReports: Array.from(reportMap.values()).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            ),
          };
        });
      } catch {
        // Error logged via handleFirestoreError
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showDevDashboard, cloudUser]);

  // Restore full encrypted vault automatically on page reload when a persistent session exists
  useEffect(() => {
    const savedSession = state.session;
    if (!savedSession || vaultReadyRef.current) return;
    let cancelled = false;
    const normPhone = normalizeLibyanPhone(savedSession.phone);
    (async () => {
      const hasVault = await hasEncryptedAppVault(normPhone);
      if (cancelled) return;
      if (!hasVault) {
        vaultReadyRef.current = true;
        return;
      }
      const attempt = await loadEncryptedAppVault(normPhone, activePinRef.current);
      if (cancelled) return;
      if ((attempt.status === 'ok' || attempt.status === 'recovered_from_backup') && attempt.state) {
        vaultReadyRef.current = true;
        setState((prev) => ({
          ...attempt.state!,
          session: prev.session || attempt.state!.session,
          settings: {
            ...attempt.state!.settings,
            language: prev.settings.language,
            planTier: prev.settings.planTier,
            trialExpiresAt: prev.settings.trialExpiresAt,
            displayScaleEnabled: prev.settings.displayScaleEnabled,
            displayScale: prev.settings.displayScale,
          },
        }));
        if (attempt.status === 'recovered_from_backup') {
          showToast(
            {
              kind: 'warning',
              message:
                lang === 'ar'
                  ? '⚠️ تم اكتشاف تعديل غير مصرح به في البيانات المحلية — تم رفضه واستعادة النسخة السليمة الموثقة.'
                  : '⚠️ Unauthorized data change detected — rejected and restored from verified encrypted backup.',
            },
            6000
          );
        }
        return;
      }
      if (attempt.status === 'wrong_pin') {
        pendingVaultLoginRef.current = { name: savedSession.name, phone: normPhone };
        setLockReason('decrypt');
        setLocked(true);
        return;
      }
      // If vault unreadable/tampered, keep the user signed in cleanly and re-initialize safe vault
      vaultReadyRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist minimal non-sensitive prefs immediately, and encrypt full sensitive state in AES-256-GCM vault
  useEffect(() => {
    saveState(state);
    const sessionPhone = state.session?.phone;
    if (!sessionPhone || !vaultReadyRef.current || locked) return;
    if (saveVaultTimerRef.current) window.clearTimeout(saveVaultTimerRef.current);
    saveVaultTimerRef.current = window.setTimeout(() => {
      void saveEncryptedAppVault(sessionPhone, activePinRef.current, state);
    }, 250);
    return () => {
      if (saveVaultTimerRef.current) window.clearTimeout(saveVaultTimerRef.current);
    };
  }, [state, locked]);

    // Banking Auto-Lock based on user timeout preference (Immediately / 1 min / 2 min)
  useEffect(() => {
    if (!state.session || locked) return;
    const lockTimeoutMs = (state.settings as any).autoLockMs ?? AUTO_LOCK_IDLE_MS;
    if (lockTimeoutMs <= 0) return;
    let idleTimer: number | null = null;
    const resetTimer = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setLockReason('auto');
        setLocked(true);
        setShowDevDashboard(false);
      }, lockTimeoutMs);
    };
    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
      'mousemove',
    ];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [state.session, locked, (state.settings as any).autoLockMs]);

    // Background Privacy Blur Shield & Immediate Lock when "Immediately" (0ms) is selected
  useEffect(() => {
    const triggerImmediateLock = () => {
      const lockTimeoutMs = (state.settings as any).autoLockMs ?? AUTO_LOCK_IDLE_MS;
      if (state.session && !locked && lockTimeoutMs === 0) {
        setLockReason('auto');
        setLocked(true);
        setShowDevDashboard(false);
      }
    };
    const handleVisibility = () => {
      setPrivacyBlur(document.hidden);
      if (document.hidden) triggerImmediateLock();
    };
    const handleBlur = () => {
      setPrivacyBlur(true);
      triggerImmediateLock();
    };
    const handleFocus = () => {
      setPrivacyBlur(false);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('pagehide', triggerImmediateLock);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('pagehide', triggerImmediateLock);
      window.removeEventListener('focus', handleFocus);
    };
  }, [state.session, locked, (state.settings as any).autoLockMs]);



  // Auto-flush queued offline messages when connectivity returns
  useEffect(() => {
    if (!isOnline) return;
    const hasPending = state.groups.some((g) => g.messages.some((m) => m.offlinePending));
    if (hasPending) {
      handleSyncOfflineQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const showToast = (notice: Omit<ToastNotice, 'id'>, durationMs = 3600) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ ...notice, id: String(Date.now()) });
    toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
  };

  const activeGroup: GroupData | null = useMemo(
    () => state.groups.find((g) => g.id === state.activeGroupId) || state.groups[0] || null,
    [state.groups, state.activeGroupId]
  );

  const queuedCount = useMemo(
    () => state.groups.reduce((sum, g) => sum + g.messages.filter((m) => m.offlinePending).length, 0),
    [state.groups]
  );

  // Verify encrypted monthly Pro vault (30-day) & one-time 48h trial ledger whenever session phone changes
  useEffect(() => {
    let cancelled = false;
    const phone = state.session?.phone;
    if (!phone) {
      setVerifiedProActive(false);
      setProStatus('none');
      setVerifiedProExpiresAt(undefined);
      setTrialStatus('unused');
      setVerifiedTrialExpiresAt(undefined);
      return;
    }
    (async () => {
      const [proSub, trialInfo] = await Promise.all([
        getVerifiedProSubscription(phone),
        getVerifiedTrialStatus(phone),
      ]);
      if (cancelled) return;
      const proOk = proSub.status === 'active';
      const effectiveTier = proOk ? 'pro' : trialInfo.status === 'active' ? 'trial48' : 'free';
      setVerifiedProActive(proOk);
      setProStatus(proSub.status);
      setVerifiedProExpiresAt(proSub.expiresAt);
      setTrialStatus(trialInfo.status);
      setVerifiedTrialExpiresAt(trialInfo.status === 'active' ? trialInfo.expiresAt : undefined);

      const normPhone = normalizeLibyanPhone(phone);
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          planTier: effectiveTier,
          trialExpiresAt: trialInfo.status === 'active' ? trialInfo.expiresAt : undefined,
        },
        registeredUsers: (prev.registeredUsers || []).map((u) =>
          normalizeLibyanPhone(u.phone) === normPhone ? { ...u, planTier: effectiveTier } : u
        ),
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [state.session?.phone]);

  // Automatically downgrade expired 30-day Pro subscription without removing any members or closing groups
  useEffect(() => {
    if (proStatus !== 'active' || !verifiedProExpiresAt || !state.session?.phone) return;
    const checkProExpiry = async () => {
      if (Date.now() >= verifiedProExpiresAt) {
        const freshPro = await getVerifiedProSubscription(state.session?.phone);
        if (freshPro.status !== 'active') {
          const normPhone = normalizeLibyanPhone(state.session?.phone || '');
          setVerifiedProActive(false);
          setProStatus(freshPro.status);
          setVerifiedProExpiresAt(freshPro.expiresAt);
          const nextTier =
            trialStatus === 'active' && verifiedTrialExpiresAt && verifiedTrialExpiresAt > Date.now()
              ? 'trial48'
              : 'free';
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, planTier: nextTier },
            registeredUsers: (prev.registeredUsers || []).map((u) =>
              normalizeLibyanPhone(u.phone) === normPhone ? { ...u, planTier: nextTier } : u
            ),
          }));
          showToast(
            {
              kind: 'warning',
              message:
                lang === 'ar'
                  ? 'انتهت مدة اشتراكك الشهري (30 يوماً) — جميع الأعضاء والجروبات القائمة محفوظة ومفتوحة لإكمال الدفعات. تم قفل الإضافة وإنشاء الجمعيات وتصدير PDF لحين التجديد.'
                  : 'Your 30-day Pro plan expired — all existing members and circles stay open. Adding members, new circles, and PDF export are locked until renewal.',
            },
            7000
          );
        }
      }
    };
    const timer = window.setInterval(checkProExpiry, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proStatus, verifiedProExpiresAt, state.session?.phone, trialStatus, verifiedTrialExpiresAt, lang]);

  // Automatically downgrade expired 48h trial back to Free without deleting any user data
  useEffect(() => {
    if (trialStatus !== 'active' || !verifiedTrialExpiresAt || !state.session?.phone) return;
    const checkExpiry = async () => {
      if (Date.now() >= verifiedTrialExpiresAt) {
        const freshTrial = await getVerifiedTrialStatus(state.session?.phone);
        if (freshTrial.status !== 'active') {
          const normPhone = normalizeLibyanPhone(state.session?.phone || '');
          setTrialStatus('expired');
          setVerifiedTrialExpiresAt(undefined);
          setState((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              planTier: verifiedProActive ? 'pro' : 'free',
              trialExpiresAt: undefined,
            },
            registeredUsers: (prev.registeredUsers || []).map((u) =>
              normalizeLibyanPhone(u.phone) === normPhone
                ? { ...u, planTier: verifiedProActive ? 'pro' : 'free' }
                : u
            ),
          }));
          if (!verifiedProActive) {
            showToast({
              kind: 'warning',
              message:
                lang === 'ar'
                  ? 'انتهت مدة التجربة المؤقتة (48 ساعة) وعاد حسابك للباقة المجانية تلقائياً مع حفظ جميع بياناتك.'
                  : 'Your 48h trial ended. Your account returned to Free safely with all data preserved.',
            });
          }
        }
      }
    };
    const timer = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trialStatus, verifiedTrialExpiresAt, state.session?.phone, verifiedProActive, lang]);

  const effectivePlanTier: 'free' | 'trial48' | 'pro' = verifiedProActive
    ? 'pro'
    : trialStatus === 'active' && verifiedTrialExpiresAt && verifiedTrialExpiresAt > Date.now()
    ? 'trial48'
    : 'free';

  const isProActive = effectivePlanTier !== 'free';
  const isProExpired = !isProActive && proStatus === 'expired';

  const isActualGroupAdmin = Boolean(
    state.session &&
      activeGroup &&
      normalizeLibyanPhone(activeGroup.adminPhone) === normalizeLibyanPhone(state.session.phone)
  );

  // Strict security: only the real group admin (phone match) can edit balances, receipts, or turns.
  const isAdmin = isActualGroupAdmin && Boolean(state.session?.isAdminView);

  const isSanctionCurrentlyActive = (s: SanctionRecord | null | undefined): s is SanctionRecord => {
    if (!s) return false;
    if (isDeveloperPhone(s.phone)) return false;
    if (s.type === 'suspended' && s.expiresAt && s.expiresAt <= Date.now()) return false;
    return true;
  };

  const activeSanction: SanctionRecord | null = useMemo(() => {
    if (!state.session?.phone) return null;
    const normPhone = normalizeLibyanPhone(state.session.phone);
    if (isDeveloperPhone(normPhone)) return null;
    if (isSanctionCurrentlyActive(cloudSessionSanction) && normalizeLibyanPhone(cloudSessionSanction.phone) === normPhone) {
      return cloudSessionSanction;
    }
    const localFound = (state.sanctions || []).find(
      (s) => normalizeLibyanPhone(s.phone) === normPhone && isSanctionCurrentlyActive(s)
    );
    return localFound || null;
  }, [state.session?.phone, state.sanctions, cloudSessionSanction]);

  const updateActiveGroup = (updater: (g: GroupData) => GroupData) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === prev.activeGroupId ? updater(g) : g)),
    }));
  };

  const guardAdminOnly = (): boolean => {
    if (isActualGroupAdmin) return true;
    showToast({
      kind: 'warning',
      message:
        lang === 'ar'
          ? 'صلاحية التعديل وتأكيد الدفعات والأدوار محصورة بأمين الجروب فقط.'
          : 'Editing, confirming payments, and changing turns are restricted to the group admin only.',
    });
    return false;
  };

  const buildAuditEntry = (
    group: GroupData,
    action: AuditLogAction,
    summaryAr: string,
    summaryEn: string,
    opts?: { amount?: number; targetMemberName?: string; createdAt?: string }
  ): AuditLogEntry => ({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    groupId: group.id,
    action,
    actorName: sanitizePlainText(state.session?.name || group.adminName, 80) || 'الأمين',
    actorPhone: normalizeLibyanPhone(state.session?.phone || group.adminPhone),
    summaryAr: sanitizePlainText(summaryAr, 320),
    summaryEn: sanitizePlainText(summaryEn, 320),
    amount: opts?.amount,
    targetMemberName: opts?.targetMemberName ? sanitizePlainText(opts.targetMemberName, 80) : undefined,
    createdAt: opts?.createdAt || new Date().toISOString(),
  });

  const buildAuditChatNotice = (group: GroupData, entry: AuditLogEntry): ChatMessage => ({
    id: `msg-${entry.id}`,
    groupId: group.id,
    senderId: state.session?.id || group.adminId,
    senderName: entry.actorName,
    senderIsAdmin: true,
    type: 'announcement',
    text:
      lang === 'ar'
        ? `🛡️ [سجل الرقابة] ${entry.summaryAr}`
        : `🛡️ [Audit Log] ${entry.summaryEn}`,
    createdAt: entry.createdAt,
    pinned: false,
  });

  const pushAuditEntryToCloud = (groupId: string, entry: AuditLogEntry) => {
    if (isActualGroupAdmin && cloudUser?.emailVerified) {
      void appendCloudAuditLog(groupId, entry);
    }
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    if (patch.pinCode && /^\d{4}$/.test(patch.pinCode)) {
      activePinRef.current = patch.pinCode;
      if (state.session?.phone) {
        void savePinVerifier(state.session.phone, patch.pinCode);
      }
    }
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleToggleLang = () => {
    updateSettings({ language: lang === 'ar' ? 'en' : 'ar' });
  };

  const handleToggleHideSensitiveInfo = () => {
    const next = !hideSensitiveInfo;
    setHideSensitiveInfo(next);
    showToast(
      {
        kind: 'info',
        message: next
          ? lang === 'ar'
            ? 'تم إخفاء الرصيد وأرقام هواتف الأعضاء مؤقتاً لحماية الخصوصية'
            : 'Balance and member phone numbers hidden for privacy'
          : lang === 'ar'
          ? 'تم إظهار الرصيد وأرقام هواتف الأعضاء'
          : 'Balance and member phone numbers are now visible',
      },
      2400
    );
  };

  const applyAuthenticatedState = (cleanName: string, normPhone: string, baseState: PersistedState) => {
    const now = new Date().toISOString();
    const isAdminOfFirst =
      isDeveloperPhone(normPhone) ||
      normalizeLibyanPhone(baseState.groups[0]?.adminPhone || '') === normPhone;
    const newSession = {
      id: `user-${normPhone}`,
      name: cleanName,
      phone: normPhone,
      joinedAt: now,
      disclaimerAccepted: true,
      isAdminView: isAdminOfFirst,
    };

    const existingUsers = baseState.registeredUsers || [];
    const idxUser = existingUsers.findIndex((u) => normalizeLibyanPhone(u.phone) === normPhone);
    const updatedUsers: RegisteredUserRecord[] =
      idxUser >= 0
        ? existingUsers.map((u, i) =>
            i === idxUser ? { ...u, name: cleanName, lastSeenAt: now } : u
          )
        : [
            ...existingUsers,
            {
              id: `user-${normPhone}`,
              name: cleanName,
              phone: normPhone,
              joinedAt: now,
              lastSeenAt: now,
              planTier: 'free',
            },
          ];

    const groups = baseState.groups.map((g, idx) => {
      if (idx !== 0) return g;
      return {
        ...g,
        members: g.members.map((m) => ({
          ...m,
          isCurrentUser: normalizeLibyanPhone(m.phone) === normPhone,
        })),
      };
    });

    const nextState: PersistedState = {
      ...baseState,
      session: newSession,
      groups,
      registeredUsers: updatedUsers,
    };

    vaultReadyRef.current = true;
    saveActiveSession(newSession);
    setState(nextState);
    void saveEncryptedAppVault(normPhone, activePinRef.current, nextState);
    setShowDevDashboard(false);
    setActiveTab('home');
    setHomeSubView('overview');
  };

  const handleLogin = async (name: string, phone: string, keepLocked = false) => {
    const cleanName = sanitizePlainText(name, 80);
    if (cleanName.length < 2) return;
    const normPhone = normalizeLibyanPhone(phone);

    // Check local & cloud sanctions before allowing entry (developer is never blocked)
    if (!isDeveloperPhone(normPhone)) {
      const localSanction = (state.sanctions || []).find(
        (s) => normalizeLibyanPhone(s.phone) === normPhone && isSanctionCurrentlyActive(s)
      );
      if (localSanction && (localSanction.type === 'banned' || localSanction.type === 'suspended')) {
        setBlockedLoginSanction(localSanction);
        return;
      }
      if (cloudUser?.emailVerified) {
        const remote = await checkUserCloudSanction(normPhone);
        if (
          isSanctionCurrentlyActive(remote) &&
          (remote.type === 'banned' || remote.type === 'suspended')
        ) {
          setBlockedLoginSanction(remote);
          return;
        }
      }
    }
    setBlockedLoginSanction(null);

    const hasVault = await hasEncryptedAppVault(normPhone);
    if (hasVault) {
      const attempt = await loadEncryptedAppVault(normPhone, activePinRef.current);
      if (attempt.status === 'ok' && attempt.state) {
        applyAuthenticatedState(cleanName, normPhone, attempt.state);
        if (!keepLocked) setLocked(false);
        return;
      }
      if (attempt.status === 'recovered_from_backup' && attempt.state) {
        applyAuthenticatedState(cleanName, normPhone, attempt.state);
        if (!keepLocked) setLocked(false);
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? '⚠️ تم اكتشاف تعديل غير مصرح به في البيانات المحلية — تم رفضه واستعادة النسخة السليمة الموثقة.'
              : '⚠️ Unauthorized data change detected — rejected and restored from verified encrypted backup.',
        }, 6000);
        return;
      }
      if (attempt.status === 'wrong_pin') {
        pendingVaultLoginRef.current = { name: cleanName, phone: normPhone };
        setLockReason('decrypt');
        setLocked(true);
        return;
      }
      if (attempt.status === 'tampered') {
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? '⚠️ تعذر التحقق من سلامة النسخة المشفرة — تم رفض البيانات المتلاعب بها لحماية حسابك.'
              : '⚠️ Encrypted vault integrity check failed — tampered data rejected.',
        }, 6000);
      }
    }

    // Fresh user or reset after tamper rejection
    applyAuthenticatedState(cleanName, normPhone, state);
    void savePinVerifier(normPhone, activePinRef.current);
    if (!keepLocked) setLocked(false);
  };

  const handleVerifyLockPin = async (enteredPin: string): Promise<boolean> => {
    const pending = pendingVaultLoginRef.current;
    const phone = pending?.phone || state.session?.phone;
    if (!phone) return enteredPin === activePinRef.current;

    const pinValid = await verifyPinAgainstVault(phone, enteredPin);
    if (!pinValid) return false;

    if (pending) {
      activePinRef.current = enteredPin;
      const loaded = await loadEncryptedAppVault(pending.phone, enteredPin);
      if (loaded.state) {
        applyAuthenticatedState(pending.name, pending.phone, loaded.state);
        if (loaded.status === 'recovered_from_backup') {
          showToast({
            kind: 'warning',
            message:
              lang === 'ar'
                ? '⚠️ تم اكتشاف تعديل غير مصرح به — تم استعادة النسخة السليمة الموثقة.'
                : '⚠️ Tampering detected — restored clean verified backup.',
          }, 6000);
        }
      } else {
        applyAuthenticatedState(pending.name, pending.phone, state);
      }
      pendingVaultLoginRef.current = null;
    }
    return true;
  };

  const handleUnlockApp = (enteredPin: string) => {
    if (/^\d{4}$/.test(enteredPin)) {
      activePinRef.current = enteredPin;
    }
    setLocked(false);
    setLockReason('manual');
  };

  const handleQuickUnlockFromLogin = () => {
    if (!state.session) {
      showToast({
        kind: 'info',
        message:
          lang === 'ar'
            ? 'يرجى تسجيل الدخول برقم هاتفك أولاً ثم استخدام قفل التطبيق أو البصمة.'
            : 'Please sign in with your phone number first to use App Lock or biometrics.',
      });
      return;
    }
    setLockReason('manual');
    setLocked(true);
  };

  const handleLogout = () => {
    vaultReadyRef.current = false;
    pendingVaultLoginRef.current = null;
    clearActiveSession();
    setState((prev) => clearSessionKeepData(prev));
    setLocked(false);
    setLockReason('manual');
    setShowDevDashboard(false);
  };

  const handleSyncOfflineQueue = () => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => ({
        ...g,
        messages: g.messages.map((m) => (m.offlinePending ? { ...m, offlinePending: false } : m)),
      })),
      settings: { ...prev.settings, lastSyncedAt: new Date().toISOString() },
    }));
    showToast({ kind: 'success', message: dict.syncedOk });
  };

  /* ---- Group actions ---- */
  const handleCreateGroup = (
    name: string,
    shareAmount: number,
    dueDay: number,
    options?: {
      isOngoing?: boolean;
      currentMonth?: number;
      importedMembers?: DraftMemberItem[];
      graceStartDay?: number;
      graceEndDay?: number;
      groupType?: GroupType;
      contributionMode?: ContributionMode;
    }
  ) => {
    if (!state.session) return;
    if (isProExpired && !isProActive) {
      setShowCreateModal(false);
      setActiveTab('upgrade');
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? 'إنشاء جمعية جديدة مقفل لحين تجديد الباقة الشهرية (35 د.ل / 6 USDT) — جروباتك القائمة مفتوحة ومحمية.'
            : 'Creating a new circle is locked until monthly renewal (35 LYD / 6 USDT) — existing circles remain open.',
      });
      return;
    }
    const cleanGroupName = sanitizePlainText(name, 100);
    if (!cleanGroupName) return;
    const id = `group-${Date.now()}`;
    const inviteCode = generateInviteCode('JM');
    const groupType: GroupType = options?.groupType || 'rotating';
    const isFund = groupType !== 'rotating';
    const contributionMode: ContributionMode =
      isFund && options?.contributionMode === 'open' ? 'open' : 'fixed';
    const typeMeta = getGroupTypeMeta(groupType, lang);
    const isOngoing = !isFund && Boolean(options?.isOngoing);
    const currentMonthIdx = options?.currentMonth || 1;
    const imported = options?.importedMembers?.map((m) => ({
      ...m,
      name: sanitizePlainText(m.name, 80),
    })).filter((m) => m.name.length > 0);

    const members: GroupMember[] =
      imported && imported.length > 0
        ? imported.map((dm, idx) => {
            const paid = dm.paidAmount ?? (dm.receivedPreviously ? shareAmount * dm.shareCount * currentMonthIdx : 0);
            const due = dm.dueAmount ?? shareAmount * dm.shareCount * (isOngoing ? currentMonthIdx : 1);
            const rate = due > 0 ? Math.min(100, Math.round((paid / due) * 100)) : 100;
            return {
              id: `mem-${Date.now()}-${idx}`,
              name: dm.name,
              phone: idx === 0 ? state.session!.phone : '920000000',
              shareType: dm.shareCount,
              turnOrder: idx + 1,
              payoutMonthLabelAr: `الشهر ${idx + 1}`,
              payoutMonthLabelEn: `Month ${idx + 1}`,
              paymentStatus: paid >= due && due > 0 ? 'confirmed' : paid > 0 ? 'pending' : 'unpaid',
              hasReceivedPayout: dm.receivedPreviously,
              receivedPreviously: dm.receivedPreviously,
              commitmentRate: rate,
              paidTotal: paid,
              isCurrentUser: idx === 0,
              pledgeAccepted: true,
            };
          })
        : [
            {
              id: `mem-${Date.now()}`,
              name: state.session.name,
              phone: state.session.phone,
              shareType: 1,
              turnOrder: 1,
              payoutMonthLabelAr: 'الشهر 1',
              payoutMonthLabelEn: 'Month 1',
              paymentStatus: 'confirmed',
              hasReceivedPayout: false,
              commitmentRate: 100,
              paidTotal: shareAmount,
              isCurrentUser: true,
              pledgeAccepted: true,
            },
          ];

    const initialReceipts: PaymentReceipt[] = members
      .filter((m) => m.paidTotal > 0)
      .map((m, i) => ({
        id: `rec-init-${Date.now()}-${i}`,
        groupId: id,
        memberId: m.id,
        memberName: m.name,
        method: 'cash',
        amount: m.paidTotal,
        status: 'confirmed',
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
        note: isOngoing
          ? lang === 'ar'
            ? 'رصيد افتتاحي مستورد (جمعية مستمرة)'
            : 'Imported opening balance (ongoing circle)'
          : lang === 'ar'
          ? 'قسط افتتاحي'
          : 'Opening payment',
      }));

    const newGroup: GroupData = {
      id,
      name: cleanGroupName,
      inviteCode,
      adminId: state.session.id,
      adminName: state.session.name,
      adminPhone: state.session.phone,
      shareAmount,
      dueDayOfMonth: options?.graceEndDay ?? dueDay,
      graceStartDay: options?.graceStartDay ?? 1,
      graceEndDay: options?.graceEndDay ?? dueDay,
      cycleLabelAr: isFund
        ? `${typeMeta.emoji} ${typeMeta.titleAr} — ${contributionMode === 'open' ? 'مساهمة مفتوحة' : 'مساهمة ثابتة'}`
        : isOngoing
        ? `جمعية مستمرة — الشهر ${currentMonthIdx}`
        : 'الدورة الأولى — 2027',
      cycleLabelEn: isFund
        ? `${typeMeta.emoji} ${typeMeta.titleEn} — ${contributionMode === 'open' ? 'Open' : 'Fixed'}`
        : isOngoing
        ? `Ongoing — Month ${currentMonthIdx}`
        : 'Cycle 1 — 2027',
      currentMonthIndex: currentMonthIdx,
      groupType,
      contributionMode,
      disbursements: [],
      createdAt: new Date().toISOString(),
      members,
      receipts: initialReceipts,
      messages: [
        {
          id: `msg-${Date.now()}`,
          groupId: id,
          senderId: state.session.id,
          senderName: state.session.name,
          senderIsAdmin: true,
          type: 'announcement',
          text:
            lang === 'ar'
              ? `تم إنشاء ${typeMeta.emoji} ${cleanGroupName} (${typeMeta.titleAr} — ${members.length} عضو) بنجاح. ${isFund ? 'يظهر «سجل الصرف والمساعدات 📋» لجميع الأعضاء بكل شفافية.' : '(كود الدعوة السري محفوظ لدى الأمين فقط)'}`
              : `${typeMeta.emoji} ${cleanGroupName} created (${typeMeta.titleEn} — ${members.length} members).`,
          createdAt: new Date().toISOString(),
          pinned: true,
          autoPinned: true,
        },
      ],
      trash: [],
    };
    const cloudReadyGroup = {
      ...newGroup,
      isPro: Boolean(isProActive),
      plan: isProActive ? 'pro' : 'free',
    };
    setState((prev) => ({
      ...prev,
      groups: [...prev.groups, cloudReadyGroup],
      activeGroupId: id,
    }));
    pushGroupToCloud(cloudReadyGroup).then((res) => {
      if (!res?.ok) {
        setTimeout(() => pushGroupToCloud(cloudReadyGroup), 1200);
      }
    });
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم إنشاء ${typeMeta.titleAr} ورفعها للسحابة! كود الدعوة: ${inviteCode}`
          : `${typeMeta.titleEn} created & synced! Invite code: ${inviteCode}`,
    });
  };

  const handleAddDisbursement = (payload: {
    recipientName: string;
    reason: DisbursementReason;
    amount: number;
    note?: string;
  }) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const cleanRecipient = sanitizePlainText(payload.recipientName, 80).trim();
    const numericAmount = Math.round(Number(payload.amount) * 100) / 100;
    if (!cleanRecipient || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    const reasonMeta = getDisbursementReasonMeta(payload.reason, lang);
    const nowIso = new Date().toISOString();
    const stampId = Date.now();
    const disId = `dis-${stampId}`;
    const newDisbursement: FundDisbursement = {
      id: disId,
      groupId: activeGroup.id,
      recipientName: cleanRecipient,
      reason: payload.reason,
      amount: numericAmount,
      note: payload.note ? sanitizePlainText(payload.note, 160).trim() : undefined,
      recordedBy: sanitizePlainText(state.session?.name || activeGroup.adminName, 80) || 'الأمين',
      createdAt: nowIso,
    };
    const payoutReceipt: PaymentReceipt = {
      id: `rec-dis-${stampId}`,
      groupId: activeGroup.id,
      memberId: `beneficiary-${stampId}`,
      memberName: cleanRecipient,
      ownerPhone: normalizeLibyanPhone(state.session?.phone || activeGroup.adminPhone),
      method: 'payout',
      amount: numericAmount,
      bankName: reasonMeta.label,
      status: 'confirmed',
      createdAt: nowIso,
      confirmedAt: nowIso,
      note: encodeDisbursementNote(payload.reason, cleanRecipient, newDisbursement.note),
    };
    const audit = buildAuditEntry(
      activeGroup,
      'disbursement',
      `صرف مبلغ ${formatLyd(numericAmount)} د.ل إلى (${cleanRecipient}) — السبب: ${reasonMeta.emoji} ${reasonMeta.label}${newDisbursement.note ? ` (${newDisbursement.note})` : ''}`,
      `Disbursed ${formatLyd(numericAmount)} LYD to (${cleanRecipient}) — Reason: ${reasonMeta.emoji} ${reasonMeta.label}`,
      { amount: -numericAmount, targetMemberName: cleanRecipient, createdAt: nowIso }
    );
    const chatNotice: ChatMessage = {
      id: `msg-dis-${stampId}`,
      groupId: activeGroup.id,
      senderId: state.session?.id || activeGroup.adminId,
      senderName: newDisbursement.recordedBy,
      senderIsAdmin: true,
      type: 'announcement',
      text:
        lang === 'ar'
          ? `📋 [سجل الصرف والمساعدات] تم صرف ${formatLyd(numericAmount)} د.ل إلى: ${cleanRecipient} — السبب: ${reasonMeta.emoji} ${reasonMeta.label}${newDisbursement.note ? ` (${newDisbursement.note})` : ''} وخُصم المبلغ تلقائياً من رصيد الصندوق.`
          : `📋 [Disbursement] ${formatLyd(numericAmount)} LYD paid to ${cleanRecipient} — Reason: ${reasonMeta.label}. Auto-deducted from fund balance.`,
      createdAt: nowIso,
      pinned: false,
    };

    updateActiveGroup((g) => ({
      ...g,
      disbursements: [newDisbursement, ...(g.disbursements || [])],
      receipts: [payoutReceipt, ...g.receipts],
      auditLogs: [audit, ...(g.auditLogs || [])].slice(0, 100),
      messages: [...g.messages, chatNotice],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم تسجيل صرف ${formatLyd(numericAmount)} د.ل لـ ${cleanRecipient} وخصمه من الرصيد ✅`
          : `Recorded disbursement of ${formatLyd(numericAmount)} LYD to ${cleanRecipient} ✅`,
    });
  };

  const handleImportNotebookIntoActiveGroup = (entries: NotebookExtractedEntry[]) => {
    if (entries.length === 0) return;
    updateActiveGroup((g) => {
      const baseOrder = g.members.length;
      const newMembers: GroupMember[] = entries.map((e, idx) => {
        const rate = e.dueAmount > 0 ? Math.min(100, Math.round((e.paidAmount / e.dueAmount) * 100)) : 100;
        return {
          id: `mem-nb-${Date.now()}-${idx}`,
          name: e.name,
          phone: '920000000',
          shareType: e.shareCount,
          turnOrder: baseOrder + idx + 1,
          payoutMonthLabelAr: `الشهر ${baseOrder + idx + 1}`,
          payoutMonthLabelEn: `Month ${baseOrder + idx + 1}`,
          paymentStatus: e.paidAmount >= e.dueAmount && e.dueAmount > 0 ? 'confirmed' : e.paidAmount > 0 ? 'pending' : 'unpaid',
          hasReceivedPayout: e.hasReceivedPayout,
          receivedPreviously: e.hasReceivedPayout,
          commitmentRate: rate,
          paidTotal: e.paidAmount,
          pledgeAccepted: true,
        };
      });

      const newReceipts: PaymentReceipt[] = entries
        .map((e, idx) => ({ entry: e, member: newMembers[idx] }))
        .filter(({ entry }) => entry.paidAmount > 0)
        .map(({ entry, member }, i) => ({
          id: `rec-nb-${Date.now()}-${i}`,
          groupId: g.id,
          memberId: member.id,
          memberName: member.name,
          method: 'cash',
          amount: entry.paidAmount,
          status: 'confirmed',
          createdAt: new Date().toISOString(),
          confirmedAt: new Date().toISOString(),
          note:
            entry.note ||
            (lang === 'ar'
              ? `مستورد من الكراس الورقي (المستحق: ${formatLyd(entry.dueAmount)} د.ل)`
              : `Imported from paper notebook (Due: ${formatLyd(entry.dueAmount)} LYD)`),
        }));

      const announce: ChatMessage = {
        id: `msg-nb-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text:
          lang === 'ar'
            ? `📸 تم استيراد ${entries.length} عضو من الكراس الورقي ومراجعة أرصدتهم تلقائياً.`
            : `📸 Imported ${entries.length} member(s) from paper notebook after admin review.`,
        createdAt: new Date().toISOString(),
        pinned: true,
        autoPinned: true,
      };

      return {
        ...g,
        members: [...g.members, ...newMembers],
        receipts: [...newReceipts, ...g.receipts],
        messages: [...g.messages, announce],
      };
    });
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم استيراد ${entries.length} عضو من الكراس الورقي وحساب الأرصدة ✅`
          : `Imported ${entries.length} member(s) from paper notebook ✅`,
    });
  };

  const handleJoinGroup = (payload: {
    code: string;
    shareType: ShareType;
    region?: string;
    guarantorName?: string;
    guarantorPhone?: string;
  }) => {
    const target = state.groups.find((g) => g.inviteCode.toUpperCase() === payload.code.toUpperCase());
    if (!target) {
      if (state.session) {
        
        void (async () => {
          try {
            const res = await joinCloudGroupByInviteCode(payload.code, cloudUser, {
              name: state.session!.name,
              phone: state.session!.phone,
              shareType: payload.shareType,
              region: payload.region,
            });
            
                        if (res.ok) {
            const joinedGrp = res.group;
            setState((prev) => {
              const nextGroups = joinedGrp
                ? [joinedGrp, ...prev.groups.filter((g) => g.id !== joinedGrp.id && g.inviteCode !== joinedGrp.inviteCode)]
                : prev.groups;
              return {
                ...prev,
                groups: nextGroups,
                activeGroupId: joinedGrp?.id || (res as any).groupId || prev.activeGroupId,
              };
            });
            showToast({
              kind: 'success',
              message:
                lang === 'ar'
                  ? '✅ تم الانضمام إلى الجمعية السحابية بنجاح!'
                  : 'Joined the cloud circle successfully ✅.',
            });
                    
          } else {
            showToast({
              
              

                kind: 'warning',
                message:
                  lang === 'ar'
                    ? 'كود الجروب غير موجود لا محلياً ولا سحابياً.'
                    : 'Invite code not found locally or in cloud.',
              });
            }
          } catch {
            showToast({
              kind: 'warning',
              message:
                lang === 'ar'
                  ? 'تعذر الانضمام السحابي الآن — تحقق من الكود والاتصال.'
                  : 'Could not join cloud circle — check code and connection.',
            });
          }
        })();
        return { ok: true };
      }
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'كود الجروب غير موجود. اربط حساب Google في «حسابي» للانضمام لجمعيات هواتف أخرى.'
            : 'Invite code not found. Sign in with Google in Account to join circles from other phones.',
      };
    }
    const isOwnExpiredGroup =
      isProExpired &&
      !isProActive &&
      Boolean(state.session?.phone) &&
      normalizeLibyanPhone(target.adminPhone) === normalizeLibyanPhone(state.session?.phone || '');
    if (isOwnExpiredGroup) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'إضافة أعضاء جدد مقفلة لحين تجديد اشتراك المدير الشهري (35 د.ل / 6 USDT) — الأعضاء الحاليون باقون ومحفوظون.'
            : 'Adding new members is locked until the admin renews the monthly Pro plan (35 LYD / 6 USDT) — existing members remain safe.',
      };
    }
    const maxMembers = isProActive ? 50 : 10;
    if (target.members.length >= maxMembers) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? `وصل الجروب للحد الأقصى (${maxMembers} مشتركاً).`
            : `Group reached max capacity (${maxMembers} members).`,
      };
    }
    const nextOrder = target.members.length + 1;
    const newMem: GroupMember = {
      id: `mem-${Date.now()}`,
      name: state.session?.name || 'عضو جديد',
      phone: state.session?.phone || '920000000',
      shareType: payload.shareType,
      region: payload.region ? sanitizePlainText(payload.region, 40) : undefined,
      turnOrder: nextOrder,
      payoutMonthLabelAr: `الشهر ${nextOrder}`,
      payoutMonthLabelEn: `Month ${nextOrder}`,
      paymentStatus: 'unpaid',
      hasReceivedPayout: false,
      commitmentRate: 100,
      paidTotal: 0,
      isCurrentUser: true,
      pledgeAccepted: true,
      guarantor: payload.guarantorName
        ? { name: payload.guarantorName, phone: payload.guarantorPhone || '' }
        : undefined,
    };
    setState((prev) => ({
      ...prev,
      activeGroupId: target.id,
      groups: prev.groups.map((g) =>
        g.id === target.id ? { ...g, members: [...g.members, newMem] } : g
      ),
    }));
    showToast({
      kind: 'success',
      message: lang === 'ar' ? `تم الانضمام إلى ${target.name} مع حفظ التعهد الرقمي.` : `Joined ${target.name} with digital pledge.`,
    });
    return { ok: true };
  };

  /* ---- Live Monthly Fair Lottery (Auto-Excludes Paid Members) ---- */
  const handleRunLottery = () => {
    if (!activeGroup) return;
    setShowLiveDrawModal(true);
  };

  const handleSaveDrawSchedule = (timestampMs: number | null) => {
    if (!isAdmin || !activeGroup) return;
    const nowIso = new Date().toISOString();
    const formattedAr = timestampMs
      ? new Date(timestampMs).toLocaleString('ar-LY', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    const formattedEn = timestampMs
      ? new Date(timestampMs).toLocaleString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    updateActiveGroup((g) => {
      const announce: ChatMessage = {
        id: `msg-draw-sched-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text: timestampMs
          ? lang === 'ar'
            ? `📅 تنبيه رسمي: موعد القرعة الشهرية الحية القادمة هو (${formattedAr}). نرجو من جميع الأعضاء الحضور لمتابعة السحب المباشر!`
            : `📅 Official Notice: Next live monthly draw is scheduled for (${formattedEn}). All members are invited to watch live!`
          : lang === 'ar'
          ? '📅 تم إلغاء الموعد المحدد للقرعة الشهرية مؤقتاً.'
          : '📅 Scheduled monthly draw time has been cleared.',
        createdAt: nowIso,
        pinned: Boolean(timestampMs),
        autoPinned: Boolean(timestampMs),
      };
      return {
        ...g,
        nextDrawAt: timestampMs,
        messages: [...g.messages, announce],
      };
    });

    if (cloudUser?.emailVerified) {
      void updateCloudLiveDraw(activeGroup.id, { nextDrawAt: timestampMs });
    }

    showToast({
      kind: 'success',
      message: timestampMs
        ? lang === 'ar'
          ? 'تم تحديد موعد القرعة وتثبيت العداد التنازلي في أعلى الدردشة ✅'
          : 'Draw time scheduled and pinned with live countdown in chat ✅'
        : lang === 'ar'
        ? 'تم إلغاء موعد القرعة.'
        : 'Draw schedule cleared.',
    });
  };

  const handleStartLiveDraw = (): LiveDrawState | null => {
    if (!isAdmin || !activeGroup || lotterySpinning) return null;
    const eligible = activeGroup.members
      .filter((m) => !m.hasReceivedPayout)
      .sort((a, b) => a.turnOrder - b.turnOrder);

    if (eligible.length === 0) {
      showToast({
        kind: 'info',
        message:
          lang === 'ar'
            ? 'جميع الأعضاء استلموا أدوارهم بالفعل! يمكنك بدء دورة جديدة.'
            : 'All members have already received payouts! Start a new cycle.',
      });
      return null;
    }

    // Cryptographically fair random selection strictly from eligible members
    const randBuf = new Uint32Array(1);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(randBuf);
    } else {
      randBuf[0] = Math.floor(Math.random() * 1_000_000);
    }
    const winnerIndex = randBuf[0] % eligible.length;
    const winner = eligible[winnerIndex];
    const receivedCount = activeGroup.members.filter((m) => m.hasReceivedPayout).length;
    const targetTurnOrder = receivedCount + 1;
    const monthLabelAr =
      winner.payoutMonthLabelAr || `الشهر ${targetTurnOrder}`;
    const monthLabelEn =
      winner.payoutMonthLabelEn || `Month ${targetTurnOrder}`;

    const drawState: LiveDrawState = {
      drawId: `draw-${Date.now()}`,
      status: 'spinning',
      startedAt: Date.now(),
      durationMs: 5200,
      winnerId: winner.id,
      winnerName: winner.name,
      winnerMonthLabelAr: monthLabelAr,
      winnerMonthLabelEn: monthLabelEn,
      eligibleIds: eligible.map((m) => m.id),
      targetTurnOrder,
    };

    autoOpenedDrawIdRef.current = drawState.drawId;
    setLotterySpinning(true);
    updateActiveGroup((g) => ({ ...g, liveDraw: drawState }));

    if (cloudUser?.emailVerified) {
      void updateCloudLiveDraw(activeGroup.id, { liveDraw: drawState });
    }
    return drawState;
  };

  const handleFinalizeLiveDraw = (draw: LiveDrawState) => {
    setLotterySpinning(false);
    if (!activeGroup) return;

    const alreadyReceived = activeGroup.members.some(
      (m) => m.id === draw.winnerId && m.hasReceivedPayout
    );
    const finalizedDraw: LiveDrawState = { ...draw, status: 'winner' };

    if (!alreadyReceived) {
      const nowIso = new Date().toISOString();
      const winner = activeGroup.members.find((m) => m.id === draw.winnerId);
      if (!winner || winner.hasReceivedPayout) {
        updateActiveGroup((g) => ({ ...g, liveDraw: finalizedDraw, nextDrawAt: null }));
        return;
      }

      // Keep previously received members first, place new winner right after them, then remaining eligible
      const alreadyPaid = activeGroup.members
        .filter((m) => m.hasReceivedPayout && m.id !== winner.id)
        .sort((a, b) => a.turnOrder - b.turnOrder);
      const remainingEligible = activeGroup.members
        .filter((m) => !m.hasReceivedPayout && m.id !== winner.id)
        .sort((a, b) => a.turnOrder - b.turnOrder);

      const nextReceivedSlot = alreadyPaid.length + 1;
      const winnerUpdated: GroupMember = {
        ...winner,
        hasReceivedPayout: true,
        receivedAt: nowIso,
        turnOrder: nextReceivedSlot,
        payoutMonthLabelAr: draw.winnerMonthLabelAr || winner.payoutMonthLabelAr,
        payoutMonthLabelEn: draw.winnerMonthLabelEn || winner.payoutMonthLabelEn,
      };
      const orderedMembers: GroupMember[] = [
        ...alreadyPaid.map((m, idx) => ({ ...m, turnOrder: idx + 1 })),
        winnerUpdated,
        ...remainingEligible.map((m, idx) => ({
          ...m,
          turnOrder: nextReceivedSlot + 1 + idx,
        })),
      ];

      const announce: ChatMessage = {
        id: `msg-draw-win-${draw.drawId}`,
        groupId: activeGroup.id,
        senderId: state.session?.id || activeGroup.adminId,
        senderName: state.session?.name || activeGroup.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text:
          lang === 'ar'
            ? `🎲🎉 مبروك! وقع اختيار القرعة الحية على: (${winner.name}) لدور (${draw.winnerMonthLabelAr}).\n💰 تم نقله تلقائياً إلى قائمة «استلموا الجمعية» واستبعاده من السحوبات القادمة.`
            : `🎲🎉 Congratulations! Live draw selected: (${winner.name}) for (${draw.winnerMonthLabelEn}).\n💰 Automatically moved to «Received» and excluded from future draws.`,
        createdAt: nowIso,
        pinned: true,
        autoPinned: true,
      };

      const nextMonthIdx = Math.min(
        orderedMembers.length,
        nextReceivedSlot + (remainingEligible.length > 0 ? 1 : 0)
      );

      updateActiveGroup((g) => {
        const alreadyAnnounced = g.messages.some((m) => m.id === announce.id);
        return {
          ...g,
          members: orderedMembers,
          nextDrawAt: null,
          liveDraw: finalizedDraw,
          currentMonthIndex: nextMonthIdx,
          messages: alreadyAnnounced ? g.messages : [...g.messages, announce],
        };
      });

      if (isAdmin && cloudUser?.emailVerified) {
        void commitCloudLiveDrawWinner(
          activeGroup.id,
          orderedMembers,
          winner.id,
          nextMonthIdx,
          finalizedDraw,
          announce
        );
      }

      setBlessingVisible(true);
      if (isAdmin) {
        const winnerAmount = Math.min(
          Math.round(winner.shareType * activeGroup.shareAmount * activeGroup.members.length * 100) / 100,
          activeGroup.members.reduce((sum, m) => sum + m.shareType, 0) * activeGroup.shareAmount
        );
        setSmsBroadcastNotice({
          groupId: activeGroup.id,
          title:
            lang === 'ar'
              ? `🎉 تم اختيار الفائز بالقرعة العادلة: ${winner.name}`
              : `🎉 Fair draw winner: ${winner.name}`,
          body: buildDrawWinnerSmsText(
            activeGroup.name,
            winner.name,
            lang === 'ar' ? draw.winnerMonthLabelAr : draw.winnerMonthLabelEn,
            winnerAmount,
            lang
          ),
        });
      }
      showToast(
        {
          kind: 'blessing',
          message:
            lang === 'ar'
              ? `🎉 الفائز بالقرعة: ${draw.winnerName} — تم استبعاده تلقائياً من السحوبات القادمة.`
              : `🎉 Draw winner: ${draw.winnerName} — auto-excluded from future draws.`,
        },
        6000
      );
      setTimeout(() => setBlessingVisible(false), 6500);
    }
  };

  /* ---- Payout confirmation + Blessing (Smart 35 LYD Monthly Renewal Option) ---- */
  const handleConfirmPayout = (member: GroupMember) => {
    if (!activeGroup || !guardAdminOnly()) return;
    setConfirmPayoutMember(member);
  };

  const handleExecuteConfirmPayout = (payload: {
    member: GroupMember;
    grossAmount: number;
    deductAppFee: boolean;
    appFeeAmount: number;
    netAmount: number;
    note: string;
  }) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const { member, grossAmount, deductAppFee, appFeeAmount, netAmount, note } = payload;
    const nowIso = new Date().toISOString();
    const baseNote =
      note.trim() ||
      (lang === 'ar'
        ? `تسليم الجمعية لصاحب الدور #${member.turnOrder}`
        : `Payout delivered for turn #${member.turnOrder}`);
    const fullLedgerNote = formatPayoutWithFeeNote(
      grossAmount,
      appFeeAmount,
      netAmount,
      baseNote,
      lang
    );

    const payoutRecord: PaymentReceipt = {
      id: `rec-payout-${Date.now()}`,
      groupId: activeGroup.id,
      memberId: member.id,
      memberName: member.name,
      ownerPhone: member.noPhone
        ? normalizeLibyanPhone(activeGroup.adminPhone)
        : normalizeLibyanPhone(member.phone || activeGroup.adminPhone),
      method: 'payout',
      amount: netAmount,
      grossAmount,
      appFeeDeducted: appFeeAmount > 0 ? appFeeAmount : undefined,
      netPayoutAmount: netAmount,
      status: 'confirmed',
      createdAt: nowIso,
      confirmedAt: nowIso,
      note: sanitizePlainText(fullLedgerNote, 240),
    };

    const auditSummaryAr = deductAppFee
      ? `تأكيد تسليم الجمعية للعضو (${member.name}) — الإجمالي: ${formatLyd(grossAmount)} د.ل | استقطاع تجديد اشتراك التطبيق الشهري: -${formatLyd(appFeeAmount)} د.ل | الصافي المسلّم: ${formatLyd(netAmount)} د.ل`
      : `تأكيد استلام الجمعية للعضو (${member.name}) — الدور #${member.turnOrder} (${formatLyd(grossAmount)} د.ل)`;
    const auditSummaryEn = deductAppFee
      ? `Confirmed payout for (${member.name}) — Gross: ${formatLyd(grossAmount)} LYD | App Renewal Fee: -${formatLyd(appFeeAmount)} LYD | Net: ${formatLyd(netAmount)} LYD`
      : `Confirmed full payout for (${member.name}) — Turn #${member.turnOrder} (${formatLyd(grossAmount)} LYD)`;

    const audit = buildAuditEntry(
      activeGroup,
      'confirm_payout',
      auditSummaryAr,
      auditSummaryEn,
      { amount: netAmount, targetMemberName: member.name, createdAt: nowIso }
    );

    updateActiveGroup((g) => {
      const feeLineAr = deductAppFee
        ? `\n💰 إجمالي الجمعية: ${formatLyd(grossAmount)} د.ل\n🔄 استقطاع تجديد اشتراك التطبيق الشهري: -${formatLyd(appFeeAmount)} د.ل\n✅ صافي المبلغ المسلّم للمستلم: ${formatLyd(netAmount)} د.ل`
        : `\n✅ المبلغ المسلّم: ${formatLyd(grossAmount)} د.ل`;
      const announce: ChatMessage = {
        id: `msg-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text: `💰 ${BLESSING_MSG_AR}\nتم تأكيد استلام ${member.name} لدوره رقم #${member.turnOrder}.${feeLineAr}`,
        createdAt: nowIso,
        pinned: true,
        autoPinned: true,
      };
      return {
        ...g,
        receipts: [payoutRecord, ...g.receipts],
        members: g.members.map((m) =>
          m.id === member.id
            ? {
                ...m,
                hasReceivedPayout: true,
                receivedAt: nowIso,
                payoutReceiptAmount: netAmount,
                payoutGrossAmount: grossAmount,
                payoutAppFeeDeducted: appFeeAmount > 0 ? appFeeAmount : undefined,
                payoutReceiptNote: sanitizePlainText(fullLedgerNote, 240),
                payoutReceiptDate: nowIso,
              }
            : m
        ),
        auditLogs: [audit, ...(g.auditLogs || [])],
        messages: [...g.messages, announce],
      };
    });

    if (deductAppFee && appFeeAmount > 0) {
      pushUpgradeRequest(
        'bank',
        `${formatLyd(appFeeAmount)} د.ل — تجديد من مستلم الجمعية (${member.name})`
      );
    }

    pushAuditEntryToCloud(activeGroup.id, audit);
    setBlessingVisible(true);
    setSmsBroadcastNotice({
      groupId: activeGroup.id,
      title: deductAppFee
        ? lang === 'ar'
          ? `🤝 تم تسليم ${member.name} (صافي ${formatLyd(netAmount)} د.ل بعد خصم ${formatLyd(appFeeAmount)} د.ل لتجديد التطبيق)`
          : `🤝 Payout delivered to ${member.name} (Net ${formatLyd(netAmount)} LYD after ${formatLyd(appFeeAmount)} LYD renewal)`
        : lang === 'ar'
        ? `🤝 تم تأكيد استلام ${member.name} للجمعية الكاملة`
        : `🤝 Full payout confirmed for ${member.name}`,
      body: buildPayoutConfirmedSmsText(
        activeGroup.name,
        member.name,
        member.turnOrder,
        grossAmount,
        lang,
        appFeeAmount > 0 ? appFeeAmount : undefined
      ),
    });
    showToast(
      {
        kind: 'blessing',
        message: deductAppFee
          ? lang === 'ar'
            ? `${BLESSING_MSG_AR} · تم تسجيل استقطاع ${formatLyd(appFeeAmount)} د.ل لتجديد التطبيق وإظهار الصافي (${formatLyd(netAmount)} د.ل) في السجل.`
            : `${BLESSING_MSG_EN} · Logged ${formatLyd(appFeeAmount)} LYD renewal deduction (Net ${formatLyd(netAmount)} LYD).`
          : lang === 'ar'
          ? BLESSING_MSG_AR
          : BLESSING_MSG_EN,
      },
      7000
    );
    setTimeout(() => setBlessingVisible(false), 7000);
  };

  /* ---- Receipts & Cash ---- */
  const handleAddReceipt = (receiptData: Omit<PaymentReceipt, 'id' | 'createdAt' | 'status'>) => {
    if (!activeGroup) return;

    // Prevent duplicate pending spam or proof-less submissions from regular members
    if (!isAdmin) {
      const alreadyPending = activeGroup.receipts.some(
        (r) => r.memberId === receiptData.memberId && r.status === 'pending'
      );
      if (alreadyPending) {
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? '⏳ لديك طلب دفع بانتظار مراجعة الأمين حالياً — لا يمكن إرسال طلب مكرر.'
              : '⏳ You already have a pending payment waiting for admin review.',
        });
        return;
      }
      if (
        receiptData.method === 'transfer' &&
        !receiptData.encryptedImage &&
        !receiptData.imageDataUrl &&
        !receiptData.hasPrivateImage
      ) {
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? 'إلزامي: يجب رفع صورة قسيمة التحويل المصرفي أولاً.'
              : 'Required: Please upload a bank transfer receipt image first.',
        });
        return;
      }
      if (
        receiptData.method === 'cash' &&
        !sanitizePlainText(receiptData.cashReceiverName || receiptData.note || '', 80).trim()
      ) {
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? 'إلزامي: يرجى كتابة اسم مستلم الكاش (الأمين أو مندوب المنطقة).'
              : 'Required: Please enter who received your cash.',
        });
        return;
      }
    }

    const newReceipt: PaymentReceipt = {
      ...receiptData,
      memberName: sanitizePlainText(receiptData.memberName, 80),
      bankName: receiptData.bankName ? sanitizePlainText(receiptData.bankName, 100) : undefined,
      reference: receiptData.reference ? sanitizePlainText(receiptData.reference, 80) : undefined,
      cashReceiverName: receiptData.cashReceiverName
        ? sanitizePlainText(receiptData.cashReceiverName, 80)
        : undefined,
      note: receiptData.note ? sanitizePlainText(receiptData.note, 240) : undefined,
      ocrSummary: receiptData.ocrSummary ? sanitizePlainText(receiptData.ocrSummary, 240) : undefined,
      ownerPhone: receiptData.ownerPhone
        ? normalizeLibyanPhone(receiptData.ownerPhone)
        : normalizeLibyanPhone(state.session?.phone || ''),
      id: `rec-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: 'pending',
    };
    updateActiveGroup((g) => ({
      ...g,
      receipts: [newReceipt, ...g.receipts],
      members: g.members.map((m) =>
        m.id === receiptData.memberId
          ? {
              ...m,
              paymentStatus:
                m.paymentStatus === 'confirmed' || m.paymentStatus === 'excused_salary'
                  ? m.paymentStatus
                  : 'pending',
            }
          : m
      ),
    }));
    showToast({
      kind: 'success',
      message:
        receiptData.method === 'cash'
          ? lang === 'ar'
            ? 'تم تسجيل طلب الدفع النقدي بانتظار تأكيد الأمين.'
            : 'Cash payment submitted, waiting for admin confirmation.'
          : lang === 'ar'
          ? 'تم إرسال القسيمة الخاصة للأمين للمراجعة والتأكيد.'
          : 'Private receipt submitted to admin for confirmation.',
    });
  };

  const handleConfirmReceipt = (receiptId: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const target = activeGroup.receipts.find((r) => r.id === receiptId);
    if (!target) return;
    const targetMember = activeGroup.members.find((m) => m.id === target.memberId);
    const due = targetMember ? targetMember.shareType * activeGroup.shareAmount : activeGroup.shareAmount;
    const prevMonthPaid = targetMember ? getMemberMonthlyPaid(targetMember, activeGroup.shareAmount) : 0;
    const newMonthPaid = Math.round((prevMonthPaid + target.amount) * 100) / 100;
    const completedFull = newMonthPaid >= due;
    const remainingAfter = Math.max(0, Math.round((due - newMonthPaid) * 100) / 100);
    const nowIso = new Date().toISOString();
    const audit = buildAuditEntry(
      activeGroup,
      'confirm_payment',
      completedFull
        ? `تأكيد دفع مكتمل للعضو (${target.memberName}) بمبلغ ${formatLyd(target.amount)} د.ل`
        : `تأكيد دفعة جزئية للعضو (${target.memberName}) بمبلغ ${formatLyd(target.amount)} د.ل (المتبقي: ${formatLyd(remainingAfter)} د.ل)`,
      completedFull
        ? `Confirmed full payment for (${target.memberName}): ${formatLyd(target.amount)} LYD`
        : `Confirmed partial payment for (${target.memberName}): ${formatLyd(target.amount)} LYD (remaining: ${formatLyd(remainingAfter)} LYD)`,
      { amount: target.amount, targetMemberName: target.memberName, createdAt: nowIso }
    );

    updateActiveGroup((g) => {
      const inGrace = isTodayWithinGracePeriod(g);
      return {
        ...g,
        receipts: g.receipts.map((r) =>
          r.id === receiptId ? { ...r, status: 'confirmed', confirmedAt: nowIso } : r
        ),
        members: g.members.map((m) => {
          if (m.id !== target.memberId) return m;
          const isExcused = m.paymentStatus === 'excused_salary' || m.salaryExcuseStatus === 'approved';
          return {
            ...m,
            paymentStatus: completedFull
              ? 'confirmed'
              : isExcused
              ? 'excused_salary'
              : 'unpaid',
            currentMonthPaid: newMonthPaid,
            paidTotal: Math.round((m.paidTotal + target.amount) * 100) / 100,
            salaryExcuseStatus: completedFull ? 'none' : m.salaryExcuseStatus,
            commitmentRate:
              inGrace || isExcused || completedFull
                ? Math.min(100, m.commitmentRate + (completedFull ? 3 : 0))
                : m.commitmentRate,
          };
        }),
        auditLogs: [audit, ...(g.auditLogs || [])],
        messages: [...g.messages, buildAuditChatNotice(g, audit)],
      };
    });
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message: completedFull
        ? lang === 'ar'
          ? 'تم تأكيد الدفعة وإضافتها لإجمالي الرصيد وتوثيقها في سجل الرقابة ✅'
          : 'Payment confirmed & logged in Audit Log ✅'
        : lang === 'ar'
        ? `تم تسجيل دفعة جزئية لـ ${target.memberName} — المتبقي: ${formatLyd(remainingAfter)} د.ل ✅`
        : `Partial payment confirmed for ${target.memberName} — remaining: ${formatLyd(remainingAfter)} LYD ✅`,
    });
  };

  const handleRejectReceipt = (receiptId: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const target = activeGroup.receipts.find((r) => r.id === receiptId);
    if (!target) return;
    const audit = buildAuditEntry(
      activeGroup,
      'reject_receipt',
      `رفض إيصال للعضو (${target.memberName}) بقيمة ${formatLyd(target.amount)} د.ل`,
      `Rejected receipt for (${target.memberName}) of ${formatLyd(target.amount)} LYD`,
      { amount: target.amount, targetMemberName: target.memberName }
    );
    updateActiveGroup((g) => ({
      ...g,
      receipts: g.receipts.map((r) => (r.id === receiptId ? { ...r, status: 'rejected' } : r)),
      members: g.members.map((m) => {
        if (m.id !== target.memberId) return m;
        const mDue = m.shareType * g.shareAmount;
        const monthlyPaid = getMemberMonthlyPaid(m, g.shareAmount);
        const nextStatus =
          monthlyPaid >= mDue
            ? 'confirmed'
            : m.salaryExcuseStatus === 'approved'
            ? 'excused_salary'
            : 'unpaid';
        return { ...m, paymentStatus: nextStatus };
      }),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'warning',
      message:
        lang === 'ar'
          ? `تم رفض الطلب (لم يصل) لـ ${target.memberName} وإعادة حالته إلى 🔴 لم يدفع`
          : `Request rejected (not received) for ${target.memberName} — status reset to Unpaid`,
    });
  };

  const handleSubmitAdjustment = (receipt: PaymentReceipt, deltaAmount: number, reason: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const cleanReason = sanitizePlainText(reason, 200);
    const nowIso = new Date().toISOString();
    const adj: PaymentReceipt = {
      id: `adj-${Date.now()}`,
      groupId: receipt.groupId,
      memberId: receipt.memberId,
      memberName: receipt.memberName,
      method: 'adjustment',
      amount: deltaAmount,
      status: 'confirmed',
      createdAt: nowIso,
      confirmedAt: nowIso,
      adjustmentOfId: receipt.id,
      note: `${lang === 'ar' ? 'تصحيح حركة:' : 'Adjustment:'} ${cleanReason}`,
    };
    const audit = buildAuditEntry(
      activeGroup,
      'adjust_amount',
      `تصحيح مبلغ للعضو (${receipt.memberName}): ${deltaAmount > 0 ? '+' : ''}${formatLyd(deltaAmount)} د.ل — السبب: ${cleanReason}`,
      `Adjusted amount for (${receipt.memberName}): ${deltaAmount > 0 ? '+' : ''}${formatLyd(deltaAmount)} LYD — Reason: ${cleanReason}`,
      { amount: deltaAmount, targetMemberName: receipt.memberName, createdAt: nowIso }
    );
    updateActiveGroup((g) => ({
      ...g,
      receipts: [adj, ...g.receipts],
      members: g.members.map((m) =>
        m.id === receipt.memberId ? { ...m, paidTotal: Math.max(0, m.paidTotal + deltaAmount) } : m
      ),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'info',
      message:
        lang === 'ar'
          ? 'تم تسجيل قيد التصحيح وإشعار جميع الأعضاء في سجل الرقابة ✅'
          : 'Adjustment recorded & logged transparently in Audit Log ✅',
    });
  };

  /* ---- Chat & Undo Delete ---- */
  const handleSendMessage = (msg: Omit<ChatMessage, 'id' | 'createdAt'>) => {
    const fullMsg: ChatMessage = {
      ...msg,
      senderName: sanitizePlainText(msg.senderName, 80),
      text: msg.text ? sanitizePlainText(msg.text, 1000) : undefined,
      poll: msg.poll
        ? {
            ...msg.poll,
            question: sanitizePlainText(msg.poll.question, 200),
            options: msg.poll.options.map((o) => ({
              ...o,
              label: sanitizePlainText(o.label, 120),
            })),
          }
        : undefined,
      id: `msg-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    updateActiveGroup((g) => ({
      ...g,
      messages: [...g.messages, fullMsg],
    }));
    if (msg.offlinePending) {
      showToast({
        kind: 'warning',
        message: lang === 'ar' ? 'لا يوجد اتصال — تمت جدولة الرسالة للإرسال التلقائي.' : 'Offline — message queued to send automatically.',
      });
    }
  };

  const handleTogglePin = (msgId: string) => {
    updateActiveGroup((g) => ({
      ...g,
      messages: g.messages.map((m) =>
        m.id === msgId ? { ...m, pinned: !m.pinned } : m
      ),
    }));
  };

  const handleDeleteMessage = (msgId: string) => {
    if (!activeGroup) return;
    const msgToRemove = activeGroup.messages.find((m) => m.id === msgId);
    if (!msgToRemove) return;

    updateActiveGroup((g) => ({
      ...g,
      messages: g.messages.filter((m) => m.id !== msgId),
         deletedMessageIds: Array.from(new Set([...(g.deletedMessageIds || []), msgId])),
      trash: [{ message: msgToRemove, deletedAt: Date.now() }, ...g.trash],
    }));

    // 5-second Undo snackbar
    showToast(
      {
        kind: 'undo',
        message: lang === 'ar' ? 'تم حذف الرسالة ونقلها لسلة المحذوفات.' : 'Message moved to 24h trash.',
        undoLabel: dict.undoMsg,
        onUndo: () => handleRestoreMessage(msgId),
      },
      5000
    );
  };

  const handleRestoreMessage = (msgId: string) => {
    updateActiveGroup((g) => {
      const entry = g.trash.find((tItem) => tItem.message.id === msgId);
      if (!entry) return g;
      const restored = [...g.messages, entry.message].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      return {
        ...g,
        messages: restored,
              deletedMessageIds: (g.deletedMessageIds || []).filter((id) => id !== msgId),
        trash: g.trash.filter((tItem) => tItem.message.id !== msgId),
      };
    });
    setToast(null);
  };

  const handleVotePoll = (msgId: string, optionId: string) => {
    const uid = state.session?.id || 'guest';
    updateActiveGroup((g) => ({
      ...g,
      messages: g.messages.map((m) => {
        if (m.id !== msgId || !m.poll) return m;
        return {
          ...m,
          poll: {
            ...m.poll,
            options: m.poll.options.map((o) => {
              const cleaned = o.voterIds.filter((id) => id !== uid);
              return o.id === optionId ? { ...o, voterIds: [...cleaned, uid] } : { ...o, voterIds: cleaned };
            }),
          },
        };
      }),
    }));
  };

  /* ---- Member Admin Actions ---- */
  const handleSwapTurn = (aId: string, bId: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const a = activeGroup.members.find((m) => m.id === aId);
    const b = activeGroup.members.find((m) => m.id === bId);
    if (!a || !b) return;
    const audit = buildAuditEntry(
      activeGroup,
      'swap_turn',
      `تبديل دور بين (${a.name} #${a.turnOrder}) و(${b.name} #${b.turnOrder})`,
      `Swapped turn between (${a.name} #${a.turnOrder}) and (${b.name} #${b.turnOrder})`,
      { targetMemberName: a.name }
    );
    updateActiveGroup((g) => ({
      ...g,
      members: g.members.map((m) => {
        if (m.id === aId) {
          return {
            ...m,
            turnOrder: b.turnOrder,
            payoutMonthLabelAr: b.payoutMonthLabelAr,
            payoutMonthLabelEn: b.payoutMonthLabelEn,
          };
        }
        if (m.id === bId) {
          return {
            ...m,
            turnOrder: a.turnOrder,
            payoutMonthLabelAr: a.payoutMonthLabelAr,
            payoutMonthLabelEn: a.payoutMonthLabelEn,
          };
        }
        return m;
      }),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'تم تبديل الدور وإشعار جميع الأعضاء في سجل الرقابة ✅'
          : 'Turn swapped & logged in Audit Log ✅',
    });
  };

  const handleToggleSummarySpeech = () => {
    if (!activeGroup || !state.session) return;
    if (speakingSummary) {
      stopSpeaking();
      setSpeakingSummary(false);
      return;
    }
    const text = buildCircleSummarySpeech(
      activeGroup,
      state.session.phone,
      state.session.name,
      lang,
      hideSensitiveInfo
    );
    setSpeakingSummary(true);
    speakText(text, lang, () => setSpeakingSummary(false));
  };

  const handleOpenAddNoPhoneMember = () => {
    if (isProExpired && !isProActive) {
      setActiveTab('upgrade');
      showToast(
        {
          kind: 'warning',
          message:
            lang === 'ar'
              ? 'إضافة عضو جديد مقفلة بعد انتهاء الباقة الشهرية — جميع الأعضاء الحاليين باقون في الجروب ولن يُطرد أحد. جدّد الاشتراك (35 د.ل / شهرياً) لفتح الإضافة.'
              : 'Adding new members is locked after monthly expiry — all existing members stay safe. Renew (35 LYD / month) to unlock.',
        },
        6000
      );
      return;
    }
    setShowNoPhoneModal(true);
  };

  const handleAddNoPhoneMember = (payload: {
    name: string;
    shareType: ShareType;
    region?: string;
    guarantorName?: string;
    guarantorPhone?: string;
    markFirstPaidCash: boolean;
  }) => {
    if (!activeGroup || !guardAdminOnly()) return;
    if (isProExpired && !isProActive) {
      setShowNoPhoneModal(false);
      setActiveTab('upgrade');
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? 'إضافة عضو جديد مقفلة لحين تجديد الباقة الشهرية (35 د.ل / 6 USDT) — الأعضاء الحاليون محميون.'
            : 'Adding new members is locked until monthly Pro renewal (35 LYD / 6 USDT) — existing members stay safe.',
      });
      return;
    }
    const cleanName = sanitizePlainText(payload.name, 80);
    if (!cleanName) return;
    const maxMembers = isProActive ? 50 : 10;
    if (activeGroup.members.length >= maxMembers) {
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? `وصل الجروب للحد الأقصى (${maxMembers} مشتركاً).`
            : `Group reached max capacity (${maxMembers} members).`,
      });
      return;
    }
    const due = payload.shareType * activeGroup.shareAmount;
    const memId = `mem-np-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const audit = buildAuditEntry(
      activeGroup,
      'add_member',
      `إضافة عضو بدون هاتف: ${cleanName}${payload.markFirstPaidCash ? ` مع تسجيل دفعة أولى كاش (${due.toLocaleString('en-US')} د.ل)` : ''}`,
      `Added no-phone member: ${cleanName}${payload.markFirstPaidCash ? ` with first cash payment (${due.toLocaleString('en-US')} LYD)` : ''}`,
      { amount: payload.markFirstPaidCash ? due : undefined, targetMemberName: cleanName, createdAt: nowIso }
    );
    const auditMsg = buildAuditChatNotice(activeGroup, audit);
    updateActiveGroup((g) => {
      const nextOrder = g.members.length + 1;
      const newMember: GroupMember = {
        id: memId,
        name: cleanName,
        phone: '',
        noPhone: true,
        region: payload.region ? sanitizePlainText(payload.region, 40) : undefined,
        shareType: payload.shareType,
        turnOrder: nextOrder,
        payoutMonthLabelAr: `الشهر ${nextOrder}`,
        payoutMonthLabelEn: `Month ${nextOrder}`,
        paymentStatus: payload.markFirstPaidCash ? 'confirmed' : 'unpaid',
        hasReceivedPayout: false,
        commitmentRate: payload.markFirstPaidCash ? 100 : 100,
        paidTotal: payload.markFirstPaidCash ? due : 0,
        pledgeAccepted: true,
        guarantor: payload.guarantorName
          ? {
              name: sanitizePlainText(payload.guarantorName, 80),
              phone: payload.guarantorPhone ? normalizeLibyanPhone(payload.guarantorPhone) : '',
            }
          : undefined,
      };
      const newReceipts = payload.markFirstPaidCash
        ? [
            {
              id: `rec-np-${Date.now()}`,
              groupId: g.id,
              memberId: memId,
              memberName: cleanName,
              ownerPhone: normalizeLibyanPhone(g.adminPhone),
              method: 'cash' as const,
              amount: due,
              status: 'confirmed' as const,
              createdAt: new Date().toISOString(),
              confirmedAt: new Date().toISOString(),
              note:
                lang === 'ar'
                  ? `قسط أول كاش (عضو بدون هاتف — سُجّل بواسطة الأمين)`
                  : `First installment cash (no-phone member recorded by admin)`,
            },
            ...g.receipts,
          ]
        : g.receipts;
      return {
        ...g,
        members: [...g.members, newMember],
        receipts: newReceipts,
        messages: [...g.messages, auditMsg],
        auditLogs: [audit, ...(g.auditLogs || [])].slice(0, 100),
      };
    });
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم إضافة ${cleanName} (بدون هاتف) لإدارته نيابة عنه ✅`
          : `${cleanName} added (no phone) under admin management ✅`,
    });
  };

  const handleUpdateRegionAndAgent = (
    memberId: string,
    region: string,
    isRegionAgent: boolean
  ) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const cleanRegion = sanitizePlainText(region, 40);
    const targetSnap = activeGroup.members.find((m) => m.id === memberId);
    const nowIso = new Date().toISOString();
    const audit = buildAuditEntry(
      activeGroup,
      'region_agent',
      `تحديث منطقة/مندوب للعضو ${targetSnap?.name || ''}${cleanRegion ? ` (${cleanRegion})` : ''} — مندوب منطقة: ${isRegionAgent ? 'نعم' : 'لا'}`,
      `Updated region/agent for ${targetSnap?.name || ''}${cleanRegion ? ` (${cleanRegion})` : ''} — Region Agent: ${isRegionAgent ? 'Yes' : 'No'}`,
      { targetMemberName: targetSnap?.name, createdAt: nowIso }
    );
    const auditMsg = buildAuditChatNotice(activeGroup, audit);
    updateActiveGroup((g) => {
      const target = g.members.find((m) => m.id === memberId);
      const nextMembers = g.members.map((m) =>
        m.id === memberId
          ? { ...m, region: cleanRegion || undefined, isRegionAgent }
          : m
      );
      const shouldAnnounce =
        target && (isRegionAgent !== Boolean(target.isRegionAgent)) && isRegionAgent;
      const announce: ChatMessage | null = shouldAnnounce
        ? {
            id: `msg-agent-${Date.now()}`,
            groupId: g.id,
            senderId: state.session?.id || g.adminId,
            senderName: state.session?.name || g.adminName,
            senderIsAdmin: true,
            type: 'announcement',
            text:
              lang === 'ar'
                ? `🤝 تم تعيين ${target.name} مندوب منطقة${cleanRegion ? ` في (${cleanRegion})` : ''} لاستلام الدفعات النقدية (كاش) وتوثيقها للأمين.`
                : `🤝 ${target.name} was assigned as Region Agent${cleanRegion ? ` in (${cleanRegion})` : ''} for local cash collection.`,
            createdAt: nowIso,
            pinned: true,
            autoPinned: true,
          }
        : null;
      return {
        ...g,
        members: nextMembers,
        messages: [...g.messages, ...(announce ? [announce] : []), auditMsg],
        auditLogs: [audit, ...(g.auditLogs || [])].slice(0, 100),
      };
    });
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'تم تحديث المدينة وحالة مندوب المنطقة بنجاح.'
          : 'Region and agent status updated.',
    });
  };

  const handleRecordCashForMember = (member: GroupMember) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const due = member.shareType * activeGroup.shareAmount;
    const nowIso = new Date().toISOString();
    const cashReceipt: PaymentReceipt = {
      id: `rec-cash-proxy-${Date.now()}`,
      groupId: activeGroup.id,
      memberId: member.id,
      memberName: member.name,
      ownerPhone: member.noPhone
        ? normalizeLibyanPhone(activeGroup.adminPhone)
        : normalizeLibyanPhone(member.phone || activeGroup.adminPhone),
      method: 'cash',
      amount: due,
      status: 'confirmed',
      createdAt: nowIso,
      confirmedAt: nowIso,
      bankName: lang === 'ar' ? 'نقدي كاش (بإدارة الأمين)' : 'Cash (by Admin)',
      note:
        lang === 'ar'
          ? `تم تسجيل الدفع النقدي نيابة عن ${member.name}${member.region ? ` (${member.region})` : ''}`
          : `Cash payment recorded on behalf of ${member.name}${member.region ? ` (${member.region})` : ''}`,
    };
    const audit = buildAuditEntry(
      activeGroup,
      'record_cash',
      `تسجيل دفع كاش مؤكد للعضو (${member.name}) بمبلغ ${formatLyd(due)} د.ل`,
      `Recorded confirmed cash payment for (${member.name}): ${formatLyd(due)} LYD`,
      { amount: due, targetMemberName: member.name, createdAt: nowIso }
    );
    updateActiveGroup((g) => ({
      ...g,
      receipts: [cashReceipt, ...g.receipts],
      members: g.members.map((m) =>
        m.id === member.id
          ? {
              ...m,
              paymentStatus: 'confirmed',
              currentMonthPaid: due,
              paidTotal: m.paidTotal + due,
              salaryExcuseStatus: 'none',
              commitmentRate: Math.min(100, m.commitmentRate + 3),
            }
          : m
      ),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم تسجيل دفع كاش بقيمة ${formatLyd(due)} د.ل نيابة عن ${member.name} وتوثيقه في سجل الرقابة ✅`
          : `Recorded ${formatLyd(due)} LYD cash for ${member.name} & logged in Audit Log ✅`,
    });
  };

  /* ---- Grace Period & Salary Delay Flexibility ---- */
  const handleUpdateGracePeriod = (startDay: number, endDay: number) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const s = Math.min(28, Math.max(1, Math.round(startDay)));
    const e = Math.min(28, Math.max(s, Math.round(endDay)));
    const audit = buildAuditEntry(
      activeGroup,
      'grace_period',
      `تحديث فترة السماح للسداد لتصبح من يوم ${s} إلى يوم ${e} من كل شهر`,
      `Updated payment grace period to Day ${s}–${e} of each month`
    );
    const auditMsg = buildAuditChatNotice(activeGroup, audit);
    updateActiveGroup((g) => ({
      ...g,
      graceStartDay: s,
      graceEndDay: e,
      dueDayOfMonth: e,
      messages: [...g.messages, auditMsg],
      auditLogs: [audit, ...(g.auditLogs || [])].slice(0, 100),
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم تحديث فترة السماح للسداد: من يوم ${s} إلى يوم ${e} ✅`
          : `Grace period updated: Day ${s} to ${e} ✅`,
    });
  };

  const handleRequestSalaryExcuse = (memberId: string, note: string) => {
    const cleanNote = sanitizePlainText(note, 180);
    const nowIso = new Date().toISOString();
    updateActiveGroup((g) => {
      const target = g.members.find((m) => m.id === memberId);
      const announce: ChatMessage | null = target
        ? {
            id: `msg-sal-req-${Date.now()}`,
            groupId: g.id,
            senderId: state.session?.id || g.adminId,
            senderName: target.name,
            senderIsAdmin: false,
            type: 'text',
            text:
              lang === 'ar'
                ? `🏦 طلب تمديد مهلة (بانتظار نزول المرتب): ${cleanNote}`
                : `🏦 Salary delay extension request: ${cleanNote}`,
            createdAt: nowIso,
          }
        : null;
      return {
        ...g,
        members: g.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                salaryExcuseStatus: 'requested',
                salaryExcuseNote: cleanNote,
                salaryExcuseRequestedAt: nowIso,
              }
            : m
        ),
        messages: announce ? [...g.messages, announce] : g.messages,
      };
    });
    showToast({
      kind: 'info',
      message:
        lang === 'ar'
          ? 'تم إرسال طلب «بانتظار نزول المرتب 🏦» للأمين للموافقة.'
          : 'Salary delay extension request sent to admin.',
    });
  };

  const handleApproveSalaryExcuse = (memberId: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const target = activeGroup.members.find((m) => m.id === memberId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const audit = buildAuditEntry(
      activeGroup,
      'salary_excuse',
      `الموافقة على عذر تأخر المرتب للعضو (${target.name}) — حالة: معذور 🔵`,
      `Approved salary delay excuse for (${target.name}) — status: Excused 🔵`,
      { targetMemberName: target.name, createdAt: nowIso }
    );
    updateActiveGroup((g) => {
      const announce: ChatMessage = {
        id: `msg-sal-ok-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text:
          lang === 'ar'
            ? `🔵 وافق الأمين على تمديد المهلة للعضو (${target.name}): معذور لتأخر المرتب دون أن تتأثر نسبة التزامه.`
            : `🔵 Admin approved salary delay extension for ${target.name} without affecting commitment rate.`,
        createdAt: nowIso,
        pinned: true,
        autoPinned: true,
      };
      return {
        ...g,
        members: g.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                paymentStatus: m.paymentStatus === 'confirmed' ? 'confirmed' : 'excused_salary',
                salaryExcuseStatus: 'approved',
              }
            : m
        ),
        auditLogs: [audit, ...(g.auditLogs || [])],
        messages: [...g.messages, announce],
      };
    });
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'تم اعتماد العذر: حالة العضو الآن (معذور لتأخر المرتب 🔵) ✅'
          : 'Member marked as Excused (Salary Delay) 🔵 ✅',
    });
  };

  const handleRejectSalaryExcuse = (memberId: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const target = activeGroup.members.find((m) => m.id === memberId);
    const audit = buildAuditEntry(
      activeGroup,
      'salary_excuse',
      `رفض طلب تمديد المرتب للعضو (${target?.name || ''})`,
      `Rejected salary extension request for (${target?.name || ''})`,
      { targetMemberName: target?.name }
    );
    updateActiveGroup((g) => ({
      ...g,
      members: g.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              salaryExcuseStatus: 'rejected',
              paymentStatus: m.paymentStatus === 'excused_salary' ? 'unpaid' : m.paymentStatus,
            }
          : m
      ),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'info',
      message: lang === 'ar' ? 'تم رفض طلب التمديد.' : 'Extension request rejected.',
    });
  };

  const handleConfirmPayoutWithReceipt = (payload: {
    memberId: string;
    amount: number;
    grossAmount: number;
    appFeeDeducted: number;
    note: string;
    encryptedImage?: GroupMember['payoutReceiptImage'];
  }) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const target = activeGroup.members.find((m) => m.id === payload.memberId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const hasFee = payload.appFeeDeducted > 0;
    const fullNote = formatPayoutWithFeeNote(
      payload.grossAmount,
      payload.appFeeDeducted,
      payload.amount,
      payload.note,
      lang
    );
    const payoutRecord: PaymentReceipt = {
      id: `rec-payout-${Date.now()}`,
      groupId: activeGroup.id,
      memberId: target.id,
      memberName: target.name,
      ownerPhone: target.noPhone
        ? normalizeLibyanPhone(activeGroup.adminPhone)
        : normalizeLibyanPhone(target.phone || activeGroup.adminPhone),
      method: 'payout',
      amount: payload.amount,
      grossAmount: payload.grossAmount,
      appFeeDeducted: hasFee ? payload.appFeeDeducted : undefined,
      netPayoutAmount: payload.amount,
      status: 'confirmed',
      createdAt: nowIso,
      confirmedAt: nowIso,
      encryptedImage: payload.encryptedImage,
      hasPrivateImage: Boolean(payload.encryptedImage),
      note: sanitizePlainText(fullNote, 240),
    };
    const audit = buildAuditEntry(
      activeGroup,
      'confirm_payout',
      hasFee
        ? `رفع قسيمة تسليم الجمعية للعضو (${target.name}) — الإجمالي: ${formatLyd(payload.grossAmount)} د.ل | تجديد التطبيق: -${formatLyd(payload.appFeeDeducted)} د.ل | الصافي: ${formatLyd(payload.amount)} د.ل`
        : `رفع قسيمة تسليم الجمعية للعضو (${target.name}) بمبلغ ${formatLyd(payload.amount)} د.ل`,
      hasFee
        ? `Uploaded payout receipt for (${target.name}) — Gross: ${formatLyd(payload.grossAmount)} LYD | App Renewal: -${formatLyd(payload.appFeeDeducted)} LYD | Net: ${formatLyd(payload.amount)} LYD`
        : `Uploaded payout receipt for (${target.name}): ${formatLyd(payload.amount)} LYD`,
      { amount: payload.amount, targetMemberName: target.name, createdAt: nowIso }
    );
    updateActiveGroup((g) => {
      const feeLine = hasFee
        ? `\n💰 إجمالي الجمعية: ${formatLyd(payload.grossAmount)} د.ل\n🔄 استقطاع تجديد اشتراك التطبيق الشهري: -${formatLyd(payload.appFeeDeducted)} د.ل\n✅ الصافي المسلّم: ${formatLyd(payload.amount)} د.ل`
        : ` بمبلغ ${formatLyd(payload.amount)} د.ل.`;
      const announce: ChatMessage = {
        id: `msg-payout-proof-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text: `🧾 ${BLESSING_MSG_AR}\nتم توثيق قسيمة تسليم الجمعية إلى ${target.name}${target.region ? ` (${target.region})` : ''}${feeLine}`,
        createdAt: nowIso,
        pinned: true,
        autoPinned: true,
      };
      return {
        ...g,
        receipts: [payoutRecord, ...g.receipts],
        members: g.members.map((m) =>
          m.id === target.id
            ? {
                ...m,
                hasReceivedPayout: true,
                receivedAt: nowIso,
                payoutReceiptImage: payload.encryptedImage || m.payoutReceiptImage,
                hasPayoutReceiptImage: Boolean(payload.encryptedImage || m.hasPayoutReceiptImage),
                payoutReceiptNote: sanitizePlainText(fullNote, 240),
                payoutReceiptDate: nowIso,
                payoutReceiptAmount: payload.amount,
                payoutGrossAmount: payload.grossAmount,
                payoutAppFeeDeducted: hasFee ? payload.appFeeDeducted : undefined,
              }
            : m
        ),
        auditLogs: [audit, ...(g.auditLogs || [])],
        messages: [...g.messages, announce],
      };
    });
    if (hasFee) {
      pushUpgradeRequest(
        'bank',
        `${formatLyd(payload.appFeeDeducted)} د.ل — تجديد من مستلم الجمعية (${target.name})`
      );
    }
    pushAuditEntryToCloud(activeGroup.id, audit);
    setBlessingVisible(true);
    setSmsBroadcastNotice({
      groupId: activeGroup.id,
      title: hasFee
        ? lang === 'ar'
          ? `🤝 تم توثيق استلام ${target.name} (صافي ${formatLyd(payload.amount)} د.ل بعد خصم ${formatLyd(payload.appFeeDeducted)} د.ل لتجديد التطبيق)`
          : `🤝 Payout documented for ${target.name} (Net ${formatLyd(payload.amount)} LYD)`
        : lang === 'ar'
        ? `🤝 تم توثيق استلام ${target.name} للجمعية الكاملة`
        : `🤝 Full payout documented for ${target.name}`,
      body: buildPayoutConfirmedSmsText(
        activeGroup.name,
        target.name,
        target.turnOrder,
        payload.grossAmount,
        lang,
        hasFee ? payload.appFeeDeducted : undefined
      ),
    });
    showToast(
      {
        kind: 'blessing',
        message: hasFee
          ? lang === 'ar'
            ? `${BLESSING_MSG_AR} · تم تسجيل استقطاع ${formatLyd(payload.appFeeDeducted)} د.ل لتجديد التطبيق.`
            : `${BLESSING_MSG_EN} · Logged ${formatLyd(payload.appFeeDeducted)} LYD renewal fee.`
          : lang === 'ar'
          ? BLESSING_MSG_AR
          : BLESSING_MSG_EN,
      },
      7000
    );
    setTimeout(() => setBlessingVisible(false), 7000);
  };

  const handleReplaceMember = (memberId: string, newName: string, newPhone: string) => {
    if (!activeGroup || !guardAdminOnly()) return;
    const cleanName = sanitizePlainText(newName, 80);
    if (!cleanName) return;
    const oldMember = activeGroup.members.find((m) => m.id === memberId);
    const audit = buildAuditEntry(
      activeGroup,
      'replace_member',
      `استبدال العضو (${oldMember?.name || ''}) بالعضو الجديد (${cleanName}) مع حفظ الرصيد السابق`,
      `Replaced member (${oldMember?.name || ''}) with (${cleanName}) keeping prior balance`,
      { targetMemberName: cleanName }
    );
    updateActiveGroup((g) => ({
      ...g,
      members: g.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              replacedHistory: [
                ...(m.replacedHistory || []),
                `${m.name} (${formatLyd(m.paidTotal)} د.ل)`,
              ],
              name: cleanName,
              phone: normalizeLibyanPhone(newPhone),
            }
          : m
      ),
      auditLogs: [audit, ...(g.auditLogs || [])],
      messages: [...g.messages, buildAuditChatNotice(g, audit)],
    }));
    pushAuditEntryToCloud(activeGroup.id, audit);
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'تم استبدال العضو وتوثيق ذلك في سجل الرقابة ✅'
          : 'Member replaced & logged in Audit Log ✅',
    });
  };

  const handleSendDelayNotice = (member: GroupMember) => {
    if (!activeGroup) return;
    const notice: ChatMessage = {
      id: `msg-${Date.now()}`,
      groupId: activeGroup.id,
      senderId: state.session?.id || activeGroup.adminId,
      senderName: state.session?.name || activeGroup.adminName,
      senderIsAdmin: true,
      type: 'announcement',
      text: `⚠️ تنبيه تأخير رسمي: نرجو من المشترك (${member.name}) المبادرة بسداد القسط المستحق بقيمة ${formatLyd(member.shareType * activeGroup.shareAmount)} د.ل.`,
      createdAt: new Date().toISOString(),
      pinned: true,
      autoPinned: true,
    };
    updateActiveGroup((g) => ({ ...g, messages: [...g.messages, notice] }));
    showToast({ kind: 'warning', message: lang === 'ar' ? 'تم نشر وتثبيت تنبيه التأخير في الدردشة.' : 'Official delay notice pinned in chat.' });
  };

  const handleReportViolation = (member?: GroupMember) => {
    if (!activeGroup) return;
    const reasonText = member
      ? `بلاغ بخصوص العضو: ${member.name} (+218 ${member.phone}) في جمعية ${activeGroup.name}.`
      : `بلاغ عن مخالفة في جمعية ${activeGroup.name} (كود: ${activeGroup.inviteCode}).`;

    const newReport: ViolationReport = {
      id: `rep-${Date.now()}`,
      reporterName: sanitizePlainText(state.session?.name || 'مستخدم', 80),
      reporterPhone: normalizeLibyanPhone(state.session?.phone || ''),
      targetName: member ? sanitizePlainText(member.name, 80) : undefined,
      targetPhone: member && !member.noPhone ? normalizeLibyanPhone(member.phone) : undefined,
      groupName: sanitizePlainText(activeGroup.name, 100),
      reason: sanitizePlainText(reasonText, 500),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      violationReports: [newReport, ...(prev.violationReports || [])],
    }));

    if (cloudUser?.emailVerified) {
      void submitCloudViolationReport(cloudUser, {
        reporterName: newReport.reporterName,
        reporterPhone: newReport.reporterPhone,
        targetName: newReport.targetName,
        targetPhone: newReport.targetPhone,
        groupName: newReport.groupName,
        reason: newReport.reason,
      }).catch(() => {
        // Fallback WhatsApp still opens cleanly
      });
    }

    const msg = buildDeveloperWhatsAppReport(
      state.session?.name || 'مستخدم',
      state.session?.phone || '920000000',
      'violation',
      reasonText
    );
    openWhatsApp(getDeveloperWhatsAppDigits(), msg);
    showToast({
      kind: 'info',
      message:
        lang === 'ar'
          ? 'تم تسجيل البلاغ وإحالته إلى لوحة المطور وفتح واتساب للإرسال.'
          : 'Report logged to developer inbox and opened in WhatsApp.',
    });
  };

  /* ---- Developer Moderation & Sanctions ---- */
  const handleIssueSanction = (payload: {
    phone: string;
    userName?: string;
    type: SanctionType;
    reason: string;
    durationHours?: number | null;
  }) => {
    const normPhone = normalizeLibyanPhone(payload.phone);
    if (!normPhone || isDeveloperPhone(normPhone)) {
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? 'لا يمكن تطبيق عقوبة على رقم المطور أو رقم غير صالح.'
            : 'Cannot sanction the developer phone or an invalid number.',
      });
      return;
    }
    const cleanReason = sanitizePlainText(payload.reason, 280);
    if (!cleanReason) return;
    const cleanName = payload.userName ? sanitizePlainText(payload.userName, 80) : undefined;
    const expiresAt =
      payload.type === 'suspended' && payload.durationHours
        ? Date.now() + payload.durationHours * 3600 * 1000
        : null;

    const record: SanctionRecord = {
      phone: normPhone,
      userName: cleanName,
      type: payload.type,
      reason: cleanReason,
      expiresAt,
      issuedAt: new Date().toISOString(),
      issuedBy: state.session?.phone || 'developer',
    };

    setState((prev) => {
      const rest = (prev.sanctions || []).filter((s) => normalizeLibyanPhone(s.phone) !== normPhone);
      return { ...prev, sanctions: [record, ...rest] };
    });

    if (isDeveloperCloudUser(cloudUser)) {
      void upsertCloudSanction(record).catch(() => {
        showToast({
          kind: 'warning',
          message:
            lang === 'ar'
              ? 'تم حفظ العقوبة محلياً — تعذر رفعها للسحابة مؤقتاً.'
              : 'Sanction saved locally — cloud sync failed temporarily.',
        });
      });
    }

    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم تنفيذ العقوبة (${payload.type === 'banned' ? 'حظر دائم' : payload.type === 'suspended' ? 'إيقاف مؤقت' : 'إنذار رسمي'}) بنجاح ✅`
          : `Sanction issued successfully ✅`,
    });
  };

  const handleLiftSanction = (phone: string) => {
    const normPhone = normalizeLibyanPhone(phone);
    setState((prev) => ({
      ...prev,
      sanctions: (prev.sanctions || []).filter((s) => normalizeLibyanPhone(s.phone) !== normPhone),
    }));
    if (isDeveloperCloudUser(cloudUser)) {
      void deleteCloudSanction(normPhone).catch(() => {
        // Error logged cleanly
      });
    }
    showToast({
      kind: 'success',
      message: lang === 'ar' ? 'تم رفع العقوبة وفك الحظر عن الرقم بنجاح ✅' : 'Sanction lifted ✅',
    });
  };

  const handleUpdateReportStatus = (reportId: string, status: 'resolved' | 'dismissed') => {
    setState((prev) => ({
      ...prev,
      violationReports: (prev.violationReports || []).map((r) =>
        r.id === reportId ? { ...r, status } : r
      ),
    }));
    if (isDeveloperCloudUser(cloudUser)) {
      void updateCloudViolationReportStatus(reportId, status).catch(() => {
        // Error logged cleanly
      });
    }
    showToast({
      kind: 'info',
      message:
        status === 'resolved'
          ? lang === 'ar'
            ? 'تم تعليم البلاغ كمُعالج.'
            : 'Report marked as resolved.'
          : lang === 'ar'
          ? 'تم تجاهل البلاغ.'
          : 'Report dismissed.',
    });
  };

  /* ---- Upgrade actions ---- */
  const pushUpgradeRequest = (method: UpgradeRequestRecord['method'], amountLabel: string) => {
    if (!state.session) return;
    const req: UpgradeRequestRecord = {
      id: `upg-${Date.now()}`,
      userName: state.session.name,
      userPhone: normalizeLibyanPhone(state.session.phone),
      method,
      amountLabel,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      upgradeRequests: [req, ...(prev.upgradeRequests || [])],
    }));
  };

  const handleActivateTrial48 = async (): Promise<boolean> => {
    const currentPhone = state.session ? normalizeLibyanPhone(state.session.phone) : '';
    if (!currentPhone) return false;

    const result = await activateOneTimeTrial48(currentPhone);
    if (!result.ok) {
      setTrialStatus('expired');
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? 'لا يمكن تكرار التفعيل المؤقت: تم استخدام تجربة الـ 48 ساعة لهذا الرقم مسبقاً.'
            : 'One-time trial already used for this phone number.',
      });
      return false;
    }

    setTrialStatus('active');
    setVerifiedTrialExpiresAt(result.expiresAt);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        planTier: 'trial48',
        trialExpiresAt: result.expiresAt,
      },
      registeredUsers: (prev.registeredUsers || []).map((u) =>
        normalizeLibyanPhone(u.phone) === currentPhone ? { ...u, planTier: 'trial48' } : u
      ),
    }));
    pushUpgradeRequest('trial48', lang === 'ar' ? 'تجربة مؤقتة 48 ساعة (مرة واحدة)' : 'One-time 48h Trial');
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'تم تفعيل التجربة الاحترافية المؤقتة لمدة 48 ساعة (متاحة مرة واحدة لهذا الرقم) ⏳'
          : 'One-time 48-hour Pro trial activated for your phone number ⏳',
    });
    return true;
  };

  const handleActivateSmartCode = async (code: string): Promise<boolean> => {
    const userPhone = state.session?.phone;
    if (!userPhone || !verifySmartActivationCode(code, userPhone)) return false;
    const normPhone = normalizeLibyanPhone(userPhone);
    const saved = await saveEncryptedProActivation(normPhone, code);
    if (!saved) return false;

    const proSub = await getVerifiedProSubscription(normPhone);
    setVerifiedProActive(proSub.status === 'active');
    setProStatus(proSub.status);
    setVerifiedProExpiresAt(proSub.expiresAt);
    setVerifiedTrialExpiresAt(undefined);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        planTier: 'pro',
        trialExpiresAt: undefined,
      },
      registeredUsers: (prev.registeredUsers || []).map((u) =>
        normalizeLibyanPhone(u.phone) === normPhone ? { ...u, planTier: 'pro' } : u
      ),
    }));
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? 'مبارك! تم تفعيل الباقة الاحترافية الشهرية لمدة 30 يوماً وحفظها بشكل مشفر ⭐🔒'
          : 'Monthly Pro plan activated for 30 days & encrypted ⭐🔒',
    });
    return true;
  };

  const handleApproveUpgradeRequest = (requestId: string): string => {
    const target = (state.upgradeRequests || []).find((r) => r.id === requestId);
    const newCode = target ? generatePhoneActivationCode(target.userPhone) : '';
    if (!newCode) return '';
    setState((prev) => {
      const nextRequests = (prev.upgradeRequests || []).map((r) =>
        r.id === requestId ? { ...r, status: 'approved' as const, smartCodeIssued: newCode } : r
      );
      const nextUsers = target
        ? (prev.registeredUsers || []).map((u) =>
            normalizeLibyanPhone(u.phone) === normalizeLibyanPhone(target.userPhone)
              ? { ...u, planTier: 'pro' as const }
              : u
          )
        : prev.registeredUsers;
      return {
        ...prev,
        upgradeRequests: nextRequests,
        registeredUsers: nextUsers,
      };
    });
    showToast({
      kind: 'success',
      message: lang === 'ar' ? `تم اعتماد الطلب وتوليد الكود: ${newCode}` : `Approved! Issued code: ${newCode}`,
    });
    return newCode;
  };

  const handleRejectUpgradeRequest = (requestId: string) => {
    setState((prev) => ({
      ...prev,
      upgradeRequests: (prev.upgradeRequests || []).map((r) =>
        r.id === requestId ? { ...r, status: 'rejected' as const } : r
      ),
    }));
  };

  /* ---- Roadmap Feature Poll ---- */
  const handleVoteFeature = (id: string) => {
    setState((prev) => {
      const prevVote = prev.settings.votedFeatureId;
      if (prevVote === id) return prev;
      return {
        ...prev,
        featurePoll: prev.featurePoll.map((f) => {
          if (f.id === id) return { ...f, votes: f.votes + 1 };
          if (f.id === prevVote) return { ...f, votes: Math.max(0, f.votes - 1) };
          return f;
        }),
        settings: { ...prev.settings, votedFeatureId: id },
      };
    });
  };

  const handleAddCustomFeature = (label: string) => {
    const cleanLabel = sanitizePlainText(label, 120);
    if (!cleanLabel) return;
    const newId = `feat-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      featurePoll: [
        ...prev.featurePoll,
        { id: newId, labelAr: cleanLabel, labelEn: cleanLabel, votes: 1 },
      ],
      customSuggestions: [...prev.customSuggestions, cleanLabel],
      settings: { ...prev.settings, votedFeatureId: newId },
    }));
  };

  const handleShareStatementWa = () => {
    if (!activeGroup) return;
    const text = buildGroupStatementText(activeGroup);
    openWhatsApp('', text);
  };

  const handleExportPdf = () => {
    if (!isProActive) {
      setActiveTab('upgrade');
      showToast({
        kind: 'warning',
        message:
          lang === 'ar'
            ? isProExpired
              ? 'تصدير تقارير PDF مقفل بعد انتهاء الباقة الشهرية — جدّد الاشتراك (35 د.ل / شهرياً أو 6 USDT). جروباتك وأعضاؤك محفوظون.'
              : 'تصدير PDF من مميزات الباقة الاحترافية (35 د.ل / شهرياً) ⭐ — فعّل التجربة المجانية 48 ساعة للتجربة فوراً.'
            : isProExpired
            ? 'PDF export is locked after monthly expiry — renew Pro (35 LYD / month or 6 USDT). Existing members remain safe.'
            : 'PDF export is a Pro feature (35 LYD / month) ⭐ — activate the 48h instant trial to try it now.',
      });
      return;
    }
    window.print();
  };

  const handleArchiveAndStartNewCycle = (nextLabelAr: string, nextLabelEn: string) => {
    if (!activeGroup || !isAdmin) return;
    const cleanAr = sanitizePlainText(nextLabelAr, 80);
    const cleanEn = sanitizePlainText(nextLabelEn, 80);
    if (!cleanAr) return;
    const nowIso = new Date().toISOString();
    updateActiveGroup((g) => {
      const totalShares = g.members.reduce((sum, m) => sum + m.shareType, 0);
      const targetPool = totalShares * g.shareAmount;
      const collectedTotal = g.receipts
        .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
        .reduce((sum, r) => sum + r.amount, 0);

      const snapshot: ArchivedCycle = {
        id: `cyc-${Date.now()}`,
        cycleLabelAr: g.cycleLabelAr,
        cycleLabelEn: g.cycleLabelEn,
        closedAt: nowIso,
        shareAmount: g.shareAmount,
        totalShares,
        targetPool,
        collectedTotal,
        membersCount: g.members.length,
        membersSnapshot: g.members.map((m) => ({
          name: m.name,
          region: m.region,
          shareType: m.shareType,
          paidTotal: m.paidTotal,
          hasReceivedPayout: m.hasReceivedPayout,
          commitmentRate: m.commitmentRate,
          noPhone: m.noPhone,
          isRegionAgent: m.isRegionAgent,
        })),
      };

      const resetMembers = g.members.map((m) => ({
        ...m,
        paymentStatus: 'unpaid' as const,
        hasReceivedPayout: false,
        receivedPreviously: false,
        receivedAt: undefined,
        paidTotal: 0,
        currentMonthPaid: 0,
        salaryExcuseStatus: 'none' as const,
        salaryExcuseNote: undefined,
        salaryExcuseRequestedAt: undefined,
        payoutReceiptImage: undefined,
        hasPayoutReceiptImage: false,
        payoutReceiptNote: undefined,
        payoutReceiptDate: undefined,
        payoutReceiptAmount: undefined,
        payoutGrossAmount: undefined,
        payoutAppFeeDeducted: undefined,
      }));

      const announce: ChatMessage = {
        id: `msg-new-cyc-${Date.now()}`,
        groupId: g.id,
        senderId: state.session?.id || g.adminId,
        senderName: state.session?.name || g.adminName,
        senderIsAdmin: true,
        type: 'announcement',
        text:
          lang === 'ar'
            ? `🔄 تم إغلاق (${g.cycleLabelAr}) وحفظها في أرشيف الدورات السابقة، وبدأت الآن (${cleanAr}). نسأل الله البركة والتوفيق للجميع.`
            : `🔄 Closed (${g.cycleLabelEn}) into the archive and started (${cleanEn}). Wishing everyone barakah and success.`,
        createdAt: nowIso,
        pinned: true,
        autoPinned: true,
      };

      return {
        ...g,
        cycleLabelAr: cleanAr,
        cycleLabelEn: cleanEn || cleanAr,
        currentMonthIndex: 1,
        nextDrawAt: null,
        liveDraw: null,
        members: resetMembers,
        receipts: [],
        archivedCycles: [snapshot, ...(g.archivedCycles || [])],
        messages: [...g.messages, announce],
      };
    });
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم أرشفة الدورة السابقة وبدء (${cleanAr}) بنجاح ✅`
          : `Previous cycle archived and (${cleanEn || cleanAr}) started ✅`,
    });
  };

  const handleExportBackup = async (
    passphrase: string
  ): Promise<{ ok: boolean; message: string }> => {
    const res = await encryptBackupBundle(state, passphrase);
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.reason === 'weak_passphrase'
            ? lang === 'ar'
              ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.'
              : 'Passphrase must be at least 6 characters.'
            : lang === 'ar'
            ? 'تعذر إنشاء النسخة المشفرة.'
            : 'Failed to create encrypted backup.',
      };
    }
    const datePart = new Date().toISOString().slice(0, 10);
    const blob = new Blob([res.json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jamiyati-backup-${datePart}.jmybackup`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return {
      ok: true,
      message:
        lang === 'ar'
          ? 'تم تحميل النسخة الاحتياطية المشفّرة بنجاح ✅ احتفظ بكلمة المرور في مكان آمن.'
          : 'Encrypted backup downloaded ✅ Keep your passphrase safe.',
    };
  };

  const handleRestoreBackup = async (
    file: File,
    passphrase: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (file.size > 20 * 1024 * 1024) {
      return {
        ok: false,
        message: lang === 'ar' ? 'حجم الملف كبير جداً.' : 'Backup file is too large.',
      };
    }
    const raw = await file.text();
    const res = await decryptBackupBundle(raw, passphrase);
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.reason === 'wrong_passphrase'
            ? lang === 'ar'
              ? 'كلمة مرور النسخة الاحتياطية غير صحيحة.'
              : 'Incorrect backup passphrase.'
            : res.reason === 'tampered'
            ? lang === 'ar'
              ? 'تم رفض الملف: فشل فحص سلامة البيانات (ملف معدل).'
              : 'File rejected: integrity checksum mismatch.'
            : lang === 'ar'
            ? 'صيغة الملف غير مدعومة — اختر ملف نسخة جمعيّتي (.jmybackup).'
            : 'Invalid file format — choose a valid Jamiyati backup file.',
      };
    }
    const nextState: PersistedState = {
      ...state,
      groups: res.groups,
      activeGroupId: res.activeGroupId,
      customSuggestions: res.customSuggestions,
    };
    setState(nextState);
    if (state.session?.phone) {
      await saveEncryptedAppVault(state.session.phone, activePinRef.current, nextState);
    }
    showToast({
      kind: 'success',
      message:
        lang === 'ar'
          ? `تم استرجاع ${res.groups.length} جمعية بنجاح من النسخة المشفّرة ✅`
          : `Restored ${res.groups.length} circle(s) from encrypted backup ✅`,
    });
    return {
      ok: true,
      message:
        lang === 'ar'
          ? `تم استرجاع ${res.groups.length} جمعية وأرشيفها بنجاح ✅`
          : `Restored ${res.groups.length} circle(s) successfully ✅`,
    };
  };

  const handleCloudSignIn = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const user = await signInWithGoogleCloud(state.session?.name, state.session?.phone);
      setCloudUser(user);
      showToast({
        kind: 'success',
        message:
          lang === 'ar'
            ? `تم توثيق حسابك السحابي بنجاح (${user.email || 'Google'}) ✅`
            : `Cloud account verified (${user.email || 'Google'}) ✅`,
      });
      return {
        ok: true,
        message:
          lang === 'ar'
            ? 'تم توثيق الحساب وتفعيل المزامنة السحابية بين الهواتف ✅'
            : 'Google account verified and cloud sync enabled ✅',
      };
      } catch (err: any) {
    const detail = err?.message || err?.code || err?.error || JSON.stringify(err) || '';
    return {
      ok: false,
      message:
        lang === 'ar'
          ? `تعذر الاتصال بـ Google: ${detail}`
          : `Google sign-in error: ${detail}`,
    };
  }

  };

  const handleCloudSignOut = async () => {
    await signOutGoogleCloud();
    setCloudUser(null);
    setCloudSyncedCount(0);
    showToast({
      kind: 'info',
      message:
        lang === 'ar'
          ? 'تم فصل حساب Google — جميع بياناتك لا تزال محفوظة محلياً بأمان.'
          : 'Google account disconnected — your local data remains safe.',
    });
  };

  const handleCloudPushAll = async (): Promise<{ ok: boolean; message: string }> => {
    if (!cloudUser || !cloudUser.emailVerified) {
      return {
        ok: false,
        message:
          lang === 'ar' ? 'يرجى ربط حساب Google أولاً.' : 'Please sign in with Google first.',
      };
    }
    if (state.groups.length === 0) {
      return {
        ok: true,
        message:
          lang === 'ar'
            ? 'لا توجد جمعيات محلية لرفعها حالياً.'
            : 'No local circles to sync yet.',
      };
    }
    let synced = 0;
    try {
      for (const g of state.groups) {
        const res = await pushGroupToCloud(g, cloudUser);
        if (res.ok) synced += 1;
      }
      setCloudSyncedCount((prev) => Math.max(prev, synced));
      return {
        ok: true,
        message:
          lang === 'ar'
            ? `تمت مزامنة ${synced} جمعية إلى السحابة بنجاح ✅`
            : `Synced ${synced} circle(s) to cloud ✅`,
      };
    } catch {
      return {
        ok: false,
        message:
          lang === 'ar'
            ? 'حدث خطأ أثناء المزامنة السحابية — تحقق من الاتصال وحاول مجدداً.'
            : 'Cloud sync error — check connection and try again.',
      };
    }
  };

  /* ---------------- Auth Gate ---------------- */
  const renderSanctionGate = (sanction: SanctionRecord, onBack: () => void, backLabel: string) => (
    <div className="flex min-h-dvh w-full max-w-full items-center justify-center bg-[#0B0F17] p-4 text-slate-100">
      <div className="glass-panel w-full max-w-md space-y-5 rounded-3xl border border-red-500/40 bg-[#14111B]/95 p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/45 bg-red-500/15 text-red-300">
          <Ban className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-lg font-bold text-white sm:text-xl">
            {sanction.type === 'banned'
              ? lang === 'ar'
                ? 'تم حظر هذا الحساب نهائياً'
                : 'Account Permanently Banned'
              : lang === 'ar'
              ? 'تم إيقاف هذا الحساب مؤقتاً'
              : 'Account Temporarily Suspended'}
          </h1>
          <p className="text-xs leading-relaxed text-slate-300">
            {lang === 'ar'
              ? 'قامت إدارة تطبيق جمعيّتي باتخاذ هذا الإجراء لمخالفة شروط الاستخدام.'
              : 'Jamiyati administration applied this action due to a terms violation.'}
          </p>
        </div>
        <div className="rounded-2xl border border-red-500/25 bg-black/30 p-4 text-start text-xs space-y-2">
          <div>
            <span className="text-slate-400">{lang === 'ar' ? 'السبب:' : 'Reason:'}</span>
            <p className="mt-0.5 font-semibold text-red-200 break-words">{sanction.reason}</p>
          </div>
          {sanction.type === 'suspended' && sanction.expiresAt && (
            <div className="text-slate-300">
              <span className="text-slate-400">{lang === 'ar' ? 'ينتهي الإيقاف في:' : 'Expires at:'}</span>{' '}
              <span className="font-num font-semibold text-amber-200">
                {new Date(sanction.expiresAt).toLocaleString(lang === 'ar' ? 'ar-LY' : 'en-US')}
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => {
              const appealText = `اعتراض على ${sanction.type === 'banned' ? 'الحظر الدائم' : 'الإيقاف المؤقت'}\nالرقم: +218 ${normalizeLibyanPhone(sanction.phone)}\nالسبب المسجل: ${sanction.reason}`;
              openWhatsApp(getDeveloperWhatsAppDigits(), appealText);
            }}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 transition"
          >
            <Send className="h-4 w-4" />
            {lang === 'ar' ? 'تقديم اعتراض عبر واتساب الإدارة' : 'Appeal via Admin WhatsApp'}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] px-4 text-xs font-semibold text-slate-200 hover:bg-white/10 transition"
          >
            <LogOut className="h-4 w-4" />
            {backLabel}
          </button>
        </div>
      </div>
    </div>
  );

  if (!state.session) {
    if (blockedLoginSanction) {
      return renderSanctionGate(
        blockedLoginSanction,
        () => setBlockedLoginSanction(null),
        lang === 'ar' ? 'العودة إلى تسجيل الدخول' : 'Back to Sign In'
      );
    }
    return (
      <>
        <LoginScreen
          lang={lang}
          onToggleLang={handleToggleLang}
          onOpenGuide={() => setShowGuideModal(true)}
          hasSavedLock={state.settings.appLockEnabled}
          onLogin={handleLogin}
          onQuickUnlock={handleQuickUnlockFromLogin}
        />
        {showGuideModal && (
          <QuickGuideModal lang={lang} onClose={() => setShowGuideModal(false)} />
        )}
        {locked && (
          <AppLockOverlay
            lang={lang}
            expectedPin={state.settings.pinCode}
            webAuthnCredentialId={state.settings.webAuthnCredentialId}
            reason={lockReason}
            onVerifyPin={handleVerifyLockPin}
            onUnlock={handleUnlockApp}
            onCancel={() => {
              pendingVaultLoginRef.current = null;
              setLocked(false);
              setLockReason('manual');
            }}
          />
        )}
      </>
    );
  }

  if (
    activeSanction &&
    (activeSanction.type === 'banned' || activeSanction.type === 'suspended')
  ) {
    return renderSanctionGate(
      activeSanction,
      handleLogout,
      lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'
    );
  }

  const activeIsFund = isSolidarityFund(activeGroup);

  const navItems: {
    key: TabKey;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'home', label: dict.navHome, mobileLabel: dict.navHome, icon: Home },
    {
      key: 'rotation',
      label: activeIsFund
        ? lang === 'ar'
          ? 'سجل الصرف والمساعدات'
          : 'Disbursements'
        : dict.navRotation,
      mobileLabel: activeIsFund
        ? lang === 'ar'
          ? 'الصرف'
          : 'Aid'
        : lang === 'ar'
        ? 'الأدوار'
        : 'Rotation',
      icon: ClipboardList,
    },
    { key: 'chat', label: dict.navChat, mobileLabel: dict.navChat, icon: MessageCircle },
    {
      key: 'upgrade',
      label: dict.navUpgrade,
      mobileLabel: lang === 'ar' ? 'الباقة' : 'Plans',
      icon: Star,
    },
    { key: 'profile', label: dict.navProfile, mobileLabel: dict.navProfile, icon: User },
  ];

  const confirmedCount = activeGroup
    ? activeGroup.members.filter((m) => m.paymentStatus === 'confirmed').length
    : 0;
  const pendingReceiptsCount = activeGroup
    ? activeGroup.receipts.filter((r) => r.status === 'pending').length
    : 0;

  return (
    <div className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-[#0B0F17] text-slate-100">
      {/* Top Bar (Compact 56px with mobile safe-area & clear separation) */}
      <header className="no-print pt-safe sticky top-0 z-30 border-b border-white/[0.07] bg-[#0B0F17]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo size={32} />
            <span className="truncate text-base font-bold text-white">
              <span className="md:hidden">{lang === 'ar' ? 'جمعيّتي' : 'Jamiyati'}</span>
              <span className="hidden md:inline">{dict.brandName}</span>
            </span>
          </div>

          {/* Desktop Center Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    if (item.key === 'home') setHomeSubView('overview');
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600/20 text-white border border-blue-400/30'
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden items-center gap-1 text-[11px] text-slate-400 xl:inline-flex whitespace-nowrap">
              <Lock className="h-3 w-3 text-[#D4AF37]" />
              {dict.taglineHeader}
            </span>
            {(isDeveloperPhone(state.session.phone) || isDeveloperCloudUser(cloudUser)) && (
              <button
                type="button"
                onClick={() => setShowDevDashboard(true)}
                className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/15 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/25 transition shrink-0 md:w-auto md:rounded-xl md:px-2.5"
                title={lang === 'ar' ? 'لوحة المطور السرية' : 'Developer Dashboard'}
                aria-label={lang === 'ar' ? 'لوحة المطور السرية' : 'Developer Dashboard'}
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden md:inline">
                  {lang === 'ar' ? 'المطور' : 'Dev'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/35 bg-blue-600/15 text-sm font-bold text-blue-100 hover:bg-blue-600/25 transition shrink-0 md:w-auto md:rounded-xl md:px-3 md:text-xs md:font-medium"
              title={dict.howToUseBtn}
              aria-label={dict.howToUseBtn}
            >
              <span className="md:hidden">{lang === 'ar' ? '؟' : '?'}</span>
              <span className="hidden md:inline">{dict.howToUseBtn}</span>
            </button>
            <div className="hidden md:block">
              <PWAInstallButton lang={lang} />
            </div>
            <button
              type="button"
              onClick={handleToggleLang}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10 transition whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">{lang === 'ar' ? 'EN' : 'عربي'}</span>
              <span className="hidden sm:inline">{dict.langSwitch}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="no-print mx-auto w-full max-w-6xl flex-1 overflow-x-clip px-4 pb-8 pt-5 sm:px-6 lg:pb-10 lg:pt-6">
        <OfflineBanner
          lang={lang}
          isOnline={isOnline}
          queuedCount={queuedCount}
          onSync={handleSyncOfflineQueue}
        />

        {/* Official Developer Warning Banner */}
        {activeSanction &&
          activeSanction.type === 'warning' &&
          warningBannerDismissedKey !== `${activeSanction.phone}-${activeSanction.issuedAt}` && (
            <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-950/75 px-4 py-3 text-xs text-amber-100 shadow-lg">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-amber-200">
                    {lang === 'ar'
                      ? 'تحذير رسمي من إدارة تطبيق جمعيّتي'
                      : 'Official Warning from Jamiyati Administration'}
                  </p>
                  <p className="leading-relaxed break-words">{activeSanction.reason}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setWarningBannerDismissedKey(`${activeSanction.phone}-${activeSanction.issuedAt}`)
                }
                className="shrink-0 text-amber-200/80 hover:text-white"
                aria-label={lang === 'ar' ? 'إغلاق التحذير' : 'Dismiss warning'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

        {/* Blessing Celebration Banner (shown automatically on payout confirmation) */}
        {blessingVisible && (
          <div className="animate-blessing mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/50 bg-gradient-to-r from-[#D4AF37]/20 via-[#1E3A8A]/35 to-[#D4AF37]/20 px-4 py-3.5 text-sm font-bold text-[#F1D57A] shadow-lg">
            <span className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 shrink-0" />
              {lang === 'ar' ? BLESSING_MSG_AR : BLESSING_MSG_EN}
            </span>
            <button onClick={() => setBlessingVisible(false)} className="text-[#F1D57A]/80 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Group SMS Broadcast Banner (shown to Admin after Draw Winner or Full Payout) */}
        {isAdmin && smsBroadcastNotice && activeGroup && smsBroadcastNotice.groupId === activeGroup.id && (
          <div className="mb-4 rounded-2xl border border-emerald-400/45 bg-gradient-to-r from-emerald-950/75 via-[#12263A]/90 to-emerald-950/75 p-4 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold text-emerald-200">{smsBroadcastNotice.title}</p>
                <p className="text-xs text-slate-300">
                  {lang === 'ar'
                    ? 'يمكنك الآن فتح برنامج الرسائل النصية بأرقام كل أعضاء الجروب ونص الإعلان جاهزاً بضغطة واحدة:'
                    : 'Open your SMS app pre-filled with every member phone number and the ready announcement:'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSmsBroadcastNotice(null)}
                className="shrink-0 rounded-lg p-1 text-emerald-200/70 hover:bg-white/10 hover:text-white"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const res = openGroupSms(activeGroup, smsBroadcastNotice.body);
                showToast({
                  kind: res.ok ? 'success' : 'warning',
                  message: res.ok
                    ? lang === 'ar'
                      ? `تم فتح برنامج الرسائل SMS لعدد ${res.count} عضو مع نص الإعلان جاهزاً.`
                      : `Opened SMS app for ${res.count} members with the message ready.`
                    : lang === 'ar'
                    ? 'لا توجد أرقام هواتف مسجّلة لأعضاء هذا الجروب لإرسال رسالة SMS.'
                    : 'No valid phone numbers found in this group for SMS broadcast.',
                });
              }}
              className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/25 px-4 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35 transition sm:text-sm"
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'ar'
                  ? `📩 إرسال رسالة SMS جماعية لكل أعضاء الجروب (${getGroupSmsRecipients(activeGroup).length})`
                  : `📩 Send Group SMS to all members (${getGroupSmsRecipients(activeGroup).length})`}
              </span>
            </button>
          </div>
        )}

        {/* HOME TAB */}
        {activeTab === 'home' && homeSubView === 'overview' && (
          <div className="space-y-5">
            {/* Greeting + Faith Bar */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-gradient-to-br from-blue-600 to-[#172D6E] text-lg font-bold text-white shadow-lg">
                  {state.session.name.trim().charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-xs text-slate-400">{dict.welcomeBack}</p>
                  <h1 className="text-lg font-bold text-white sm:text-xl">
                    {state.session.name}
                  </h1>
                </div>
              </div>
              <FaithRibbon lang={lang} compact />
            </div>

            {/* Clean Empty State when user has no groups yet */}
            {!activeGroup ? (
              <div className="glass-panel mx-auto flex max-w-xl flex-col items-center rounded-3xl px-6 py-10 text-center sm:px-10 sm:py-12">
                <BrandLogo size={68} className="mb-5 shadow-2xl shadow-blue-950/60" />
                <h2 className="text-xl font-bold text-white sm:text-2xl">
                  {lang === 'ar' ? 'لا توجد لديك جمعيات بعد' : 'You have no circles yet'}
                </h2>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400 sm:text-sm">
                  {lang === 'ar'
                    ? 'ابدأ الآن بإنشاء جمعيتك المالية الأولى وإدارتها بأمان وشفافية، أو انضم إلى جروب موجود باستخدام كود الدعوة.'
                    : 'Start by creating your first savings circle, or join an existing group using its invite code.'}
                </p>
                <div className="mt-7 flex w-full flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="royal-btn inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white shadow-lg shadow-blue-900/40"
                  >
                    <Plus className="h-4 w-4" />
                    {dict.createGroup.replace('+ ', '')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(true)}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-5 text-sm font-bold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
                  >
                    <KeyRound className="h-4 w-4" />
                    {dict.joinGroup}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Prominent Accessibility Voice Reader Button for Illiterate Users & Seniors */}
                <button
                  type="button"
                  onClick={handleToggleSummarySpeech}
                  className={`flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-bold transition shadow-lg ${
                    speakingSummary
                      ? 'border-[#D4AF37]/70 bg-[#D4AF37]/20 text-[#F1D57A] animate-pulse'
                      : 'border-blue-400/35 bg-blue-600/18 text-white hover:bg-blue-600/28'
                  }`}
                >
                  {speakingSummary ? (
                    <>
                      <Square className="h-4 w-4 shrink-0 fill-current" />
                      <span>{lang === 'ar' ? 'إيقاف القراءة الصوتية' : 'Stop Voice Summary'}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-5 w-5 shrink-0 text-[#F1D57A]" />
                      <span>
                        {lang === 'ar'
                          ? '🔊 استمع لحالتك وملخص الجمعية'
                          : '🔊 Listen to Your Status & Summary'}
                      </span>
                    </>
                  )}
                </button>

                {/* Guarded Member "دفعت السهم 📤" Action / Locked Pending State */}
                {(() => {
                  const myMember =
                    activeGroup.members.find(
                      (m) => m.isCurrentUser || (state.session?.phone && m.phone === state.session.phone)
                    ) || activeGroup.members[0];
                  if (!myMember) return null;
                  const myPending = activeGroup.receipts.find(
                    (r) => r.memberId === myMember.id && r.status === 'pending'
                  );
                  const myLatest = activeGroup.receipts
                    .filter((r) => r.memberId === myMember.id && r.method !== 'payout' && r.method !== 'adjustment')
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
                  const wasLastRejected =
                    !myPending && myMember.paymentStatus === 'unpaid' && myLatest?.status === 'rejected';
                  const myDue = myMember.shareType * activeGroup.shareAmount;
                  const isPaidFull = myMember.paymentStatus === 'confirmed';
                  const isOpenFund =
                    isSolidarityFund(activeGroup) &&
                    getEffectiveContributionMode(activeGroup) === 'open';

                  if (isPaidFull && !myPending && !isOpenFund) return null;

                  return (
                    <div
                      className={`rounded-2xl border p-3.5 sm:p-4 ${
                        myPending
                          ? 'border-amber-400/45 bg-amber-500/12'
                          : wasLastRejected
                          ? 'border-red-500/40 bg-red-500/10'
                          : 'border-emerald-400/35 bg-emerald-500/[0.08]'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          {myPending ? (
                            <>
                              <p className="flex items-center gap-2 text-sm font-bold text-amber-200">
                                <Clock className="h-4 w-4 shrink-0 text-amber-300" />
                                <span>
                                  {lang === 'ar'
                                    ? '⏳ بانتظار مراجعة الأمين'
                                    : '⏳ Waiting for Admin Review'}
                                </span>
                              </p>
                              <p className="mt-1 text-xs text-amber-100/85">
                                {lang === 'ar'
                                  ? `تم إرسال إثبات بقيمة ${hideSensitiveInfo ? '****' : formatLyd(myPending.amount)} د.ل (${
                                      myPending.method === 'cash'
                                        ? myPending.cashReceiverName
                                          ? `كاش — المستلم: ${myPending.cashReceiverName}`
                                          : 'كاش'
                                        : 'صورة تحويل مصرفي'
                                    }) · لن يُضاف للرصيد إلا بعد موافقة الأمين.`
                                  : `Proof submitted for ${hideSensitiveInfo ? '****' : formatLyd(myPending.amount)} LYD — awaiting admin approval before balance updates.`}
                              </p>
                            </>
                          ) : wasLastRejected ? (
                            <>
                              <p className="flex items-center gap-1.5 text-sm font-bold text-red-200">
                                <span>🔴 {lang === 'ar' ? 'لم يدفع — تم رفض الطلب السابق (لم يصل)' : 'Unpaid — Last request rejected (not received)'}</span>
                              </p>
                              <p className="mt-0.5 text-xs text-red-100/80">
                                {lang === 'ar'
                                  ? 'يمكنك إعادة إرسال طلب «دفعت السهم» مع صورة قسيمة واضحة أو اسم مستلم الكاش الصحيح.'
                                  : 'Please resubmit with a clear transfer receipt image or correct cash receiver name.'}
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="text-sm font-bold text-white">
                                {lang === 'ar'
                                  ? `سداد سهمك (${hideSensitiveInfo ? '****' : formatLyd(myDue)} د.ل)`
                                  : `Pay Your Share (${hideSensitiveInfo ? '****' : formatLyd(myDue)} LYD)`}
                              </p>
                              <p className="mt-0.5 text-xs text-emerald-100/80">
                                {lang === 'ar'
                                  ? 'يتطلب إرفاق صورة قسيمة التحويل أو كتابة اسم مستلم الكاش لمنع الضغط الخاطئ.'
                                  : 'Requires receipt image or cash receiver name to prevent accidental clicks.'}
                              </p>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(myPending)}
                          onClick={() => {
                            if (myPending) return;
                            setShowPayShareModal(true);
                          }}
                          className={`inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition sm:w-auto sm:whitespace-nowrap ${
                            myPending
                              ? 'cursor-not-allowed border border-amber-400/40 bg-amber-500/20 text-amber-200 opacity-90'
                              : 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500 active:scale-[0.98]'
                          }`}
                        >
                          {myPending ? (
                            <>
                              <Lock className="h-4 w-4 shrink-0" />
                              <span>{lang === 'ar' ? '⏳ بانتظار مراجعة الأمين' : '⏳ Pending Review'}</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-4 w-4 shrink-0" />
                              <span>{lang === 'ar' ? 'دفعت السهم 📤' : 'Paid Share 📤'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Admin Instant Pending Review Queue on Home Tab */}
                {isAdmin && (() => {
                  const pendingList = activeGroup.receipts.filter((r) => r.status === 'pending');
                  if (pendingList.length === 0) return null;
                  return (
                    <div className="rounded-3xl border border-amber-400/35 bg-amber-500/[0.08] p-4 sm:p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 shrink-0 text-amber-300" />
                          <h3 className="text-sm font-bold text-amber-100">
                            {lang === 'ar'
                              ? `طلبات دفع بانتظار مراجعتك (${pendingList.length})`
                              : `Pending Payment Requests (${pendingList.length})`}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setHomeSubView('receipts')}
                          className="text-xs font-semibold text-amber-200 hover:text-white"
                        >
                          {lang === 'ar' ? 'عرض الصور والقسائم ←' : 'View Images →'}
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {pendingList.slice(0, 5).map((r) => (
                          <div
                            key={r.id}
                            className="rounded-2xl border border-white/10 bg-[#0F1523]/90 p-3.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-white">{r.memberName}</p>
                                <p className="mt-0.5 text-xs text-slate-300">
                                  {r.method === 'cash'
                                    ? r.cashReceiverName
                                      ? lang === 'ar'
                                        ? `كاش — المستلم: ${r.cashReceiverName}`
                                        : `Cash — Received by: ${r.cashReceiverName}`
                                      : lang === 'ar'
                                      ? 'دفع نقدي كاش'
                                      : 'Cash'
                                    : lang === 'ar'
                                    ? `تحويل مصرفي${r.bankName ? ` (${r.bankName})` : ''}${r.hasPrivateImage || r.encryptedImage ? ' — صورة مرفقة 🔒' : ''}`
                                    : `Transfer${r.bankName ? ` (${r.bankName})` : ''}${r.hasPrivateImage || r.encryptedImage ? ' — Image attached 🔒' : ''}`}
                                </p>
                                {r.note && (
                                  <p className="mt-0.5 text-[11px] text-slate-400">{r.note}</p>
                                )}
                              </div>
                              <span className="font-num shrink-0 rounded-lg border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-sm font-bold text-amber-200">
                                {hideSensitiveInfo ? '****' : formatLyd(r.amount)} {dict.currency}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleConfirmReceipt(r.id)}
                                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 transition sm:flex-none"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{dict.confirmAddBalance}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRejectReceipt(r.id)}
                                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 text-xs font-bold text-red-200 hover:bg-red-500/25 transition sm:flex-none"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>{dict.rejectReceipt}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Hero Fund Card + Quick Actions */}
                <FundCard
                  lang={lang}
                  group={activeGroup}
                  groups={state.groups}
                  isGroupAdmin={isActualGroupAdmin}
                  hideSensitiveInfo={hideSensitiveInfo}
                  onToggleHideSensitiveInfo={handleToggleHideSensitiveInfo}
                  onSelectGroup={(id) => setState((prev) => ({ ...prev, activeGroupId: id }))}
                  onOpenCreateGroup={() => setShowCreateModal(true)}
                  onOpenJoinGroup={() => setShowJoinModal(true)}
                  onOpenNotebookImport={() => setShowNotebookModal(true)}
                  onQuickUploadReceipt={() => {
                    setReceiptInitialMode('transfer');
                    setHomeSubView('receipts');
                  }}
                  onQuickPayCash={() => {
                    setReceiptInitialMode('cash');
                    setHomeSubView('receipts');
                  }}
                  onQuickLottery={() => {
                    setActiveTab('rotation');
                    if (!isSolidarityFund(activeGroup)) {
                      setShowLiveDrawModal(true);
                    }
                  }}
                  onQuickWhatsappStatement={handleShareStatementWa}
                  onOpenGracePeriod={() => setShowGracePeriodModal(true)}
                  onOpenMonthlySummaryWa={() => setShowMonthlySummaryWaModal(true)}
                  createGroupLocked={isProExpired}
                />

                {/* Overview Summary Grid (Expands cleanly on Desktop) */}
                <div className="grid gap-4 md:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setHomeSubView('receipts')}
                    className="glass-panel flex items-center justify-between rounded-2xl p-4 text-start hover:border-blue-400/35 transition"
                  >
                    <div>
                      <p className="text-xs text-slate-400">
                        {lang === 'ar' ? 'قسائم بانتظار التأكيد' : 'Pending receipts'}
                      </p>
                      <p className="font-num mt-1 text-2xl font-bold text-[#F1D57A]">
                        {pendingReceiptsCount}
                      </p>
                    </div>
                    <Receipt className="h-7 w-7 text-blue-300" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('rotation')}
                    className="glass-panel flex items-center justify-between rounded-2xl p-4 text-start hover:border-emerald-400/35 transition"
                  >
                    <div>
                      <p className="text-xs text-slate-400">
                        {lang === 'ar' ? 'الأعضاء المؤكد دفعهم' : 'Confirmed payers'}
                      </p>
                      <p className="font-num mt-1 text-2xl font-bold text-emerald-300">
                        {confirmedCount} / {activeGroup.members.length}
                      </p>
                    </div>
                    <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className="glass-panel flex items-center justify-between rounded-2xl p-4 text-start hover:border-[#D4AF37]/35 transition"
                  >
                    <div>
                      <p className="text-xs text-slate-400">
                        {lang === 'ar' ? 'الرسائل المثبتة بالدردشة' : 'Pinned chat notices'}
                      </p>
                      <p className="font-num mt-1 text-2xl font-bold text-white">
                        {activeGroup.messages.filter((m) => m.pinned).length}
                      </p>
                    </div>
                    <MessageCircle className="h-7 w-7 text-[#F1D57A]" />
                  </button>
                </div>

                {/* Inline Receipts Shortcut Preview */}
                <div className="glass-panel rounded-3xl p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white sm:text-base">
                      🧾 {dict.receiptsTitle}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptInitialMode('transfer');
                        setHomeSubView('receipts');
                      }}
                      className="text-xs font-semibold text-blue-300 hover:text-blue-200"
                    >
                      {lang === 'ar' ? 'فتح الكل ←' : 'Open all →'}
                    </button>
                  </div>
                  {activeGroup.receipts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      {lang === 'ar'
                        ? 'لا توجد إيصالات مسجلة حتى الآن.'
                        : 'No receipts recorded yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {activeGroup.receipts.slice(0, 3).map((r) => {
                        const dt = new Date(r.confirmedAt || r.createdAt);
                        const stamp = `${dt.toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US', {
                          month: 'short',
                          day: 'numeric',
                        })} • ${dt.toLocaleTimeString(lang === 'ar' ? 'ar-LY' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}`;
                        return (
                        <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                          <div>
                            <p className="font-semibold text-white">{r.memberName}</p>
                            <p className="text-slate-400">
                              {r.method === 'payout'
                                ? lang === 'ar'
                                  ? 'تسليم الجمعية الكامل 🧾'
                                  : 'Full Payout 🧾'
                                : r.bankName || (r.method === 'cash' ? (lang === 'ar' ? 'نقدي كاش' : 'Cash') : '')}{' '}
                              <span className="font-num text-[10px] text-slate-500">· {stamp}</span>
                            </p>
                            {r.method === 'payout' && extractPayoutFeeFromReceipt(r) && (
                              <p className="mt-0.5 text-[10px] font-semibold text-[#F1D57A]">
                                {lang === 'ar'
                                  ? `صافي بعد استقطاع -${formatLyd(extractPayoutFeeFromReceipt(r)!.fee)} د.ل تجديد التطبيق`
                                  : `Net after -${formatLyd(extractPayoutFeeFromReceipt(r)!.fee)} LYD renewal`}
                              </p>
                            )}
                          </div>
                          <div className="text-end">
                            <p className="font-num font-bold text-white">
                              {hideSensitiveInfo ? '******' : formatLyd(r.amount)} {dict.currency}
                            </p>
                            <p
                              className={
                                r.status === 'confirmed'
                                  ? 'text-emerald-300'
                                  : r.status === 'rejected'
                                  ? 'text-red-300'
                                  : 'text-amber-300'
                              }
                            >
                              {r.status === 'confirmed'
                                ? dict.statusConfirmed
                                : r.status === 'rejected'
                                ? lang === 'ar'
                                  ? 'مرفوض'
                                  : 'Rejected'
                                : dict.statusPending}
                            </p>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* HOME SUB-VIEW: RECEIPTS & CASH */}
        {activeTab === 'home' && homeSubView === 'receipts' && (
          activeGroup ? (
            <ReceiptsTab
              lang={lang}
              group={activeGroup}
              session={state.session}
              isAdmin={isAdmin}
              hideSensitiveInfo={hideSensitiveInfo}
              initialMode={receiptInitialMode}
              onBackOverview={() => setHomeSubView('overview')}
              onAddReceipt={handleAddReceipt}
              onConfirmReceipt={handleConfirmReceipt}
              onRejectReceipt={handleRejectReceipt}
              onOpenAdjustModal={(r) => setAdjustReceipt(r)}
            />
          ) : (
            <div className="glass-panel mx-auto flex max-w-xl flex-col items-center rounded-3xl px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'أنشئ أو انضم إلى جمعية أولاً لعرض الإيصالات' : 'Create or join a circle first to view receipts'}
              </p>
              <div className="mt-5 flex w-full flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="royal-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  {dict.createGroup.replace('+ ', '')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-xs font-bold text-[#F1D57A]"
                >
                  <KeyRound className="h-4 w-4" />
                  {dict.joinGroup}
                </button>
              </div>
            </div>
          )
        )}

        {/* ROTATION TAB (or DISBURSEMENTS & AID LEDGER for Solidarity Funds) */}
        {activeTab === 'rotation' && (
          activeGroup ? (
            isSolidarityFund(activeGroup) ? (
              <DisbursementsTab
                lang={lang}
                group={activeGroup}
                isAdmin={isAdmin}
                isProActive={isProActive}
                proExpired={isProExpired}
                hideSensitiveInfo={hideSensitiveInfo}
                onToggleHideSensitiveInfo={handleToggleHideSensitiveInfo}
                onAddDisbursement={handleAddDisbursement}
                onOpenAddNoPhoneMember={handleOpenAddNoPhoneMember}
                onShareStatement={handleShareStatementWa}
                onExportPdf={handleExportPdf}
              />
            ) : (
            <RotationTab
              lang={lang}
              group={activeGroup}
              isAdmin={isAdmin}
              isProActive={isProActive}
              proExpired={isProExpired}
              viewerPhone={state.session.phone}
              hideSensitiveInfo={hideSensitiveInfo}
              onToggleHideSensitiveInfo={handleToggleHideSensitiveInfo}
              lotterySpinning={lotterySpinning}
              onRunLottery={handleRunLottery}
              onConfirmPayout={handleConfirmPayout}
              onShareStatement={handleShareStatementWa}
              onExportPdf={handleExportPdf}
              onOpenMemberActions={(m) => setActionMember(m)}
              onOpenNotebookImport={() => setShowNotebookModal(true)}
              onOpenAddNoPhoneMember={handleOpenAddNoPhoneMember}
              onOpenPayoutReceiptUpload={(m) => setPayoutUploadMember(m)}
              onOpenPayoutReceiptPreview={(m) => setPayoutPreviewMember(m)}
              onOpenLateReminders={() => setShowLateRemindersModal(true)}
              onOpenArchiveNewCycle={() => setShowArchiveNewCycleModal(true)}
              onOpenGracePeriod={() => setShowGracePeriodModal(true)}
              onOpenScheduleDraw={() => setShowScheduleDrawModal(true)}
              onOpenSalaryExcuseModal={(m) => setSalaryExcuseMember(m)}
              onApproveSalaryExcuse={handleApproveSalaryExcuse}
              onRejectSalaryExcuse={handleRejectSalaryExcuse}
              onRecordCashForMember={handleRecordCashForMember}
              onReportViolation={() => handleReportViolation()}
              onBroadcastSms={(_msg, count) => {
                showToast({
                  kind: count > 0 ? 'success' : 'warning',
                  message:
                    count > 0
                      ? lang === 'ar'
                        ? `تم فتح برنامج الرسائل SMS لعدد ${count} عضو مع نص الإعلان جاهزاً.`
                        : `Opened SMS app for ${count} members with the message ready.`
                      : lang === 'ar'
                      ? 'لا توجد أرقام هواتف مسجّلة لأعضاء هذا الجروب لإرسال رسالة SMS.'
                      : 'No valid phone numbers found in this group for SMS broadcast.',
                });
              }}
              onOpenFriendlyReminder={(m) => setFriendlyReminderMember(m)}
              onOpenMonthlySummaryWa={() => setShowMonthlySummaryWaModal(true)}
                                  onKickMember={(memberId: string) => {
                      if (!activeGroup) return;
                      const target = activeGroup.members.find((m) => m.id === memberId);
                      const cleanPhone = String(target?.phone || '').replace(/\D/g, '').slice(-9);
                      const nextKicked = Array.from(
                        new Set([...(activeGroup.kickedMemberIds || []), memberId, cleanPhone].filter(Boolean))
                      );
                      const updated = {
                        ...activeGroup,
                        members: activeGroup.members.filter((m) => m.id !== memberId),
                        kickedMemberIds: nextKicked,
                      };
                      updateActiveGroup(() => updated);
                      pushGroupToCloud(updated);
                      showToast({
                        kind: 'success',
                        message: lang === 'ar' ? 'تم استبعاد العضو من الجمعية نهائياً.' : 'Member removed from group.',
                      });
                    }}
                    onLeaveGroup={() => {
                      if (!activeGroup) return;
                      const cleanMyPhone = String(state.session?.phone || '').replace(/\D/g, '').slice(-9);
                      const myMem = activeGroup.members.find(
                        (m) =>
                          m.isCurrentUser ||
                          (cleanMyPhone && String(m.phone || '').replace(/\D/g, '').slice(-9) === cleanMyPhone)
                      );
                      if (!myMem) return;
                      const nextKicked = Array.from(
                        new Set([...(activeGroup.kickedMemberIds || []), myMem.id, cleanMyPhone].filter(Boolean))
                      );
                      const updated = {
                        ...activeGroup,
                        members: activeGroup.members.filter((m) => m.id !== myMem.id),
                        kickedMemberIds: nextKicked,
                      };
                      pushGroupToCloud(updated);
                      setState((prev) => ({
                        ...prev,
                        groups: prev.groups.filter((g) => g.id !== activeGroup.id),
                        activeGroupId: prev.groups.find((g) => g.id !== activeGroup.id)?.id || '',
                      }));
                      showToast({
                        kind: 'success',
                        message: lang === 'ar' ? 'تمت مغادرة الجمعية بنجاح.' : 'You left the group.',
                      });
                    }}

            />
            )
          ) : (
            <div className="glass-panel mx-auto flex max-w-xl flex-col items-center rounded-3xl px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'لا يوجد جدول أدوار بعد — ابدأ بإنشاء جمعية أو الانضمام بكود' : 'No rotation schedule yet — create or join a circle'}
              </p>
              <div className="mt-5 flex w-full flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="royal-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  {dict.createGroup.replace('+ ', '')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-xs font-bold text-[#F1D57A]"
                >
                  <KeyRound className="h-4 w-4" />
                  {dict.joinGroup}
                </button>
              </div>
            </div>
          )
        )}

        {/* CHAT TAB */}
        {activeTab === 'chat' && (
          activeGroup ? (
            <ChatTab
              lang={lang}
              group={activeGroup}
              session={state.session}
              isAdmin={isAdmin}
              isOnline={isOnline}
              isProActive={isProActive}
              onSendMessage={handleSendMessage}
              onTogglePin={handleTogglePin}
              onDeleteMessage={handleDeleteMessage}
              onRestoreMessage={handleRestoreMessage}
              onVotePoll={handleVotePoll}
              onOpenScheduleDraw={() => setShowScheduleDrawModal(true)}
              onOpenLiveDraw={() => setShowLiveDrawModal(true)}
            />
          ) : (
            <div className="glass-panel mx-auto flex max-w-xl flex-col items-center rounded-3xl px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">
                {lang === 'ar' ? 'الدردشة متاحة داخل الجروب — أنشئ أو انضم لجمعية أولاً' : 'Chat is available inside a group — create or join one first'}
              </p>
              <div className="mt-5 flex w-full flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="royal-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  {dict.createGroup.replace('+ ', '')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-xs font-bold text-[#F1D57A]"
                >
                  <KeyRound className="h-4 w-4" />
                  {dict.joinGroup}
                </button>
              </div>
            </div>
          )
        )}

        {/* UPGRADE TAB */}
        {activeTab === 'upgrade' && (
          <UpgradeTab
            lang={lang}
            planTier={effectivePlanTier}
            proStatus={proStatus}
            proExpiresAt={verifiedProExpiresAt}
            trialStatus={trialStatus}
            trialExpiresAt={verifiedTrialExpiresAt}
            onActivateTrial48={handleActivateTrial48}
            onActivateSmartCode={handleActivateSmartCode}
            onSendPaymentNoticeWa={() => {
              pushUpgradeRequest('bank', '35 د.ل / شهرياً (6 USDT)');
              const msg = buildDeveloperWhatsAppReport(
                state.session!.name,
                state.session!.phone,
                'upgrade',
                'قمت بتحويل قيمة الاشتراك الشهري للباقة الاحترافية (35 د.ل / شهرياً أو 6 USDT). أرجو تزويدي بكود التفعيل الشهري الذكي.'
              );
              openWhatsApp(getDeveloperWhatsAppDigits(), msg);
            }}
            onOpenCreateGroup={() => setShowCreateModal(true)}
            onOpenJoinGroup={() => setShowJoinModal(true)}
          />
        )}

        {/* PROFILE TAB */}
        {activeTab === 'profile' && (
          <ProfileTab
            lang={lang}
            session={state.session}
            settings={{ ...state.settings, planTier: effectivePlanTier }}
            hideSensitiveInfo={hideSensitiveInfo}
            featurePoll={state.featurePoll}
            customSuggestions={state.customSuggestions}
            queuedCount={queuedCount}
            isActualGroupAdmin={isActualGroupAdmin}
            onToggleRoleMode={() => {
              if (!isActualGroupAdmin) return;
              setState((prev) => {
                if (!prev.session) return prev;
                const nextSession = { ...prev.session, isAdminView: !prev.session.isAdminView };
                saveActiveSession(nextSession);
                return { ...prev, session: nextSession };
              });
            }}
            onUpdateSettings={updateSettings}
            onLockNow={() => {
              setLockReason('manual');
              setLocked(true);
            }}
            onVoteFeature={handleVoteFeature}
            onAddCustomFeature={handleAddCustomFeature}
            onSyncNow={handleSyncOfflineQueue}
            onExportPdf={handleExportPdf}
            onExportBackup={handleExportBackup}
            onRestoreBackup={handleRestoreBackup}
            cloudUserEmail={cloudUser?.email || null}
            cloudSyncedCount={cloudSyncedCount}
            onCloudSignIn={handleCloudSignIn}
            onCloudSignOut={handleCloudSignOut}
            onCloudPushAll={handleCloudPushAll}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Copyright Footer cleanly positioned above Bottom Navigation */}
      <CopyrightFooter lang={lang} className="no-print mb-bottom-nav" />

      {/* Mobile Fixed Full-Width Bottom Navigation (5 evenly distributed tabs) */}
      <nav
        aria-label="Bottom Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-40 w-full border-t border-white/[0.08] bg-[#0B0F17]/98 backdrop-blur-lg lg:hidden pb-safe"
      >
        <div className="grid h-16 w-full grid-cols-5 items-stretch">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  if (item.key === 'home') setHomeSubView('overview');
                }}
                className={`flex min-w-0 w-full flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-center transition ${
                  active ? 'text-[#F1D57A]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="w-full truncate text-[10px] font-medium leading-tight">
                  <span className="sm:hidden">{item.mobileLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast / Undo Snackbar */}
      {toast && (
        <div className="no-print toast-bottom-safe fixed inset-x-4 z-50 mx-auto max-w-md">
          <div
            className={`animate-blessing flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-xl sm:text-sm ${
              toast.kind === 'blessing'
                ? 'border-[#D4AF37]/60 bg-[#1B2336]/95 text-[#F1D57A]'
                : toast.kind === 'warning'
                ? 'border-amber-500/40 bg-amber-950/90 text-amber-100'
                : 'border-blue-400/35 bg-[#121A2B]/95 text-white'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.kind === 'warning' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              ) : toast.kind === 'blessing' ? (
                <Sparkles className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span className="leading-snug">{toast.message}</span>
            </div>
            {toast.kind === 'undo' && toast.onUndo && (
              <button
                type="button"
                onClick={toast.onUndo}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#D4AF37]/20 px-3 py-1.5 text-xs font-bold text-[#F1D57A] hover:bg-[#D4AF37]/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {toast.undoLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <CreateGroupModal
          lang={lang}
          isProActive={isProActive}
          proExpired={isProExpired}
          existingCount={state.groups.length}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateGroup}
          onGoUpgrade={() => setActiveTab('upgrade')}
        />
      )}

      {showJoinModal && (
        <JoinGroupModal
          lang={lang}
          groups={state.groups}
          onClose={() => setShowJoinModal(false)}
          onJoin={handleJoinGroup}
        />
      )}

      {actionMember && activeGroup && (
        <MemberActionsModal
          lang={lang}
          group={activeGroup}
          member={actionMember}
          onClose={() => setActionMember(null)}
          onSwapTurn={handleSwapTurn}
          onReplaceMember={handleReplaceMember}
          onSendDelayNotice={handleSendDelayNotice}
          onReportViolation={handleReportViolation}
          onUpdateRegionAndAgent={handleUpdateRegionAndAgent}
          onRecordCashForMember={handleRecordCashForMember}
          onOpenPayoutReceiptUpload={(m) => setPayoutUploadMember(m)}
        />
      )}

      {showNoPhoneModal && activeGroup && (
        <AddNoPhoneMemberModal
          lang={lang}
          shareAmount={activeGroup.shareAmount}
          onClose={() => setShowNoPhoneModal(false)}
          onAdd={handleAddNoPhoneMember}
        />
      )}

      {showLateRemindersModal && activeGroup && (
        <LateRemindersModal
          lang={lang}
          group={activeGroup}
          onClose={() => setShowLateRemindersModal(false)}
        />
      )}

      {friendlyReminderMember && activeGroup && (
        <FriendlyReminderModal
          lang={lang}
          group={activeGroup}
          member={friendlyReminderMember}
          onClose={() => setFriendlyReminderMember(null)}
          onSendInApp={(member, messageText) => {
            if (!activeGroup) return;
            const nowIso = new Date().toISOString();
            const sysMsg: ChatMessage = {
              id: `msg-auto-remind-${Date.now()}`,
              groupId: activeGroup.id,
              senderId: state.session?.id || activeGroup.adminId,
              senderName: lang === 'ar' ? 'نظام جمعيّتي الآلي 🤖' : 'Jamiyati Auto System 🤖',
              senderIsAdmin: true,
              type: 'announcement',
              text: messageText,
              createdAt: nowIso,
              pinned: false,
            };
            updateActiveGroup((g) => ({
              ...g,
              messages: [...g.messages, sysMsg],
            }));
            showToast({
              kind: 'success',
              message:
                lang === 'ar'
                  ? `تم إرسال التذكير الودي الآلي لـ (${member.name}) في دردشة الجروب 🤝`
                  : `Friendly automated reminder sent for (${member.name}) in group chat 🤝`,
            });
          }}
        />
      )}

      {showMonthlySummaryWaModal && activeGroup && (
        <MonthlySummaryWaModal
          lang={lang}
          group={activeGroup}
          onClose={() => setShowMonthlySummaryWaModal(false)}
        />
      )}

      {showArchiveNewCycleModal && activeGroup && (
        <ArchiveNewCycleModal
          lang={lang}
          group={activeGroup}
          onClose={() => setShowArchiveNewCycleModal(false)}
          onConfirmArchive={handleArchiveAndStartNewCycle}
        />
      )}

      {showGracePeriodModal && activeGroup && (
        <GracePeriodModal
          lang={lang}
          group={activeGroup}
          onClose={() => setShowGracePeriodModal(false)}
          onSave={handleUpdateGracePeriod}
        />
      )}

      {showPayShareModal && activeGroup && state.session && (() => {
        const myMember =
          activeGroup.members.find(
            (m) => m.isCurrentUser || (state.session?.phone && m.phone === state.session.phone)
          ) || activeGroup.members[0];
        if (!myMember) return null;
        return (
          <PayShareModal
            open={showPayShareModal}
            lang={lang}
            group={activeGroup}
            member={myMember}
            session={state.session}
            hideSensitiveInfo={hideSensitiveInfo}
            onClose={() => setShowPayShareModal(false)}
            onSubmitProof={handleAddReceipt}
          />
        );
      })()}

      {showScheduleDrawModal && activeGroup && (
        <ScheduleDrawModal
          lang={lang}
          group={activeGroup}
          onClose={() => setShowScheduleDrawModal(false)}
          onSave={handleSaveDrawSchedule}
        />
      )}

      {(showLiveDrawModal || activeGroup?.liveDraw?.status === 'spinning') && activeGroup && (
      
        <LiveDrawModal
          lang={lang}
          group={activeGroup}
          isAdmin={isAdmin}
          hideSensitiveInfo={hideSensitiveInfo}
          onStartLiveDraw={handleStartLiveDraw}
          onFinalizeLiveDraw={handleFinalizeLiveDraw}
          onOpenSchedule={() => setShowScheduleDrawModal(true)}
          onOpenArchiveNewCycle={() => setShowArchiveNewCycleModal(true)}
          onBroadcastSms={(_msg, count) => {
            showToast({
              kind: count > 0 ? 'success' : 'warning',
              message:
                count > 0
                  ? lang === 'ar'
                    ? `تم فتح برنامج الرسائل SMS لعدد ${count} عضو مع نص إعلان الفائز جاهزاً.`
                    : `Opened SMS app for ${count} members with the winner announcement ready.`
                  : lang === 'ar'
                  ? 'لا توجد أرقام هواتف مسجّلة لأعضاء هذا الجروب لإرسال رسالة SMS.'
                  : 'No valid phone numbers found in this group for SMS broadcast.',
            });
          }}
          onClose={() => setShowLiveDrawModal(false)}
        />
      )}

      {salaryExcuseMember && (
        <SalaryExcuseModal
          lang={lang}
          member={salaryExcuseMember}
          onClose={() => setSalaryExcuseMember(null)}
          onSubmit={handleRequestSalaryExcuse}
        />
      )}

      {confirmPayoutMember && activeGroup && (
        <ConfirmPayoutModal
          lang={lang}
          group={activeGroup}
          member={confirmPayoutMember}
          defaultAmount={Math.min(
            Math.round(confirmPayoutMember.shareType * activeGroup.shareAmount * activeGroup.members.length * 100) / 100,
            activeGroup.members.reduce((sum, m) => sum + m.shareType, 0) * activeGroup.shareAmount
          )}
          onClose={() => setConfirmPayoutMember(null)}
          onConfirm={handleExecuteConfirmPayout}
          onOpenUploadSlip={(m, deductFee) => {
            setPayoutUploadInitialDeductFee(deductFee);
            setPayoutUploadMember(m);
          }}
        />
      )}

      {payoutUploadMember && activeGroup && (
        <UploadPayoutReceiptModal
          lang={lang}
          group={activeGroup}
          member={payoutUploadMember}
          initialDeductAppFee={payoutUploadInitialDeductFee}
          defaultAmount={Math.min(
            Math.round(payoutUploadMember.shareType * activeGroup.shareAmount * activeGroup.members.length * 100) / 100,
            activeGroup.members.reduce((sum, m) => sum + m.shareType, 0) * activeGroup.shareAmount
          )}
          onClose={() => {
            setPayoutUploadMember(null);
            setPayoutUploadInitialDeductFee(undefined);
          }}
          onConfirmPayoutWithReceipt={handleConfirmPayoutWithReceipt}
        />
      )}

      {payoutPreviewMember && activeGroup && (
        <PayoutReceiptPreviewModal
          lang={lang}
          group={activeGroup}
          member={payoutPreviewMember}
          viewerPhone={state.session.phone}
          onClose={() => setPayoutPreviewMember(null)}
        />
      )}

      {adjustReceipt && (
        <AdjustReceiptModal
          lang={lang}
          receipt={adjustReceipt}
          onClose={() => setAdjustReceipt(null)}
          onSubmitAdjustment={handleSubmitAdjustment}
        />
      )}

      {showGuideModal && (
        <QuickGuideModal lang={lang} onClose={() => setShowGuideModal(false)} />
      )}

      {showNotebookModal && activeGroup && (
        <NotebookImportModal
          lang={lang}
          defaultShareAmount={activeGroup.shareAmount}
          title={`${dict.importNotebookBtn} — ${activeGroup.name}`}
          onClose={() => setShowNotebookModal(false)}
          onConfirmEntries={handleImportNotebookIntoActiveGroup}
        />
      )}

      {showDevDashboard && (isDeveloperPhone(state.session.phone) || isDeveloperCloudUser(cloudUser)) && (
        <DeveloperDashboard
          lang={lang}
          registeredUsers={state.registeredUsers || []}
          groups={state.groups}
          upgradeRequests={state.upgradeRequests || []}
          sanctions={state.sanctions || []}
          violationReports={state.violationReports || []}
          onApproveRequest={handleApproveUpgradeRequest}
          onRejectRequest={handleRejectUpgradeRequest}
          onIssueSanction={handleIssueSanction}
          onLiftSanction={handleLiftSanction}
          onUpdateReportStatus={handleUpdateReportStatus}
          onClose={() => setShowDevDashboard(false)}
        />
      )}

      {locked && (
        <AppLockOverlay
          lang={lang}
          expectedPin={state.settings.pinCode}
          webAuthnCredentialId={state.settings.webAuthnCredentialId}
          reason={lockReason}
          onVerifyPin={handleVerifyLockPin}
          onUnlock={handleUnlockApp}
        />
      )}

      {/* Background Privacy Blur Shield (prevents OS app-switcher balance leaks) */}
      {privacyBlur && !locked && (
        <div
          aria-hidden="true"
          className="no-print fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-[#0B0F17]/95 backdrop-blur-2xl"
        >
          <BrandLogo size={68} className="shadow-2xl shadow-blue-900/50" />
          <div className="text-center px-6">
            <p className="text-base font-bold text-white">{dict.brandName}</p>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-[#F1D57A]">
              <Lock className="h-3.5 w-3.5" />
              {lang === 'ar'
                ? 'الشاشة مموّهة مؤقتاً لحماية خصوصية الأرصدة'
                : 'Screen blurred to protect balance privacy'}
            </p>
          </div>
        </div>
      )}

      {/* Printable Arabic RTL PDF Statement */}
      {activeGroup && (
        <PrintableStatement lang={lang} group={activeGroup} isGroupAdmin={isActualGroupAdmin} />
      )}
            <OnboardingModal lang={lang} />
    </div>
  );
}
