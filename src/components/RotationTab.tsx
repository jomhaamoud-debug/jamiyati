import React, { useMemo, useState } from 'react';
import {
  Dices,
  CheckCircle2,
  Clock,
  AlertCircle,
  Handshake,
  Share2,
  Printer,
  MoreVertical,
  Award,
  AlertTriangle,
  Shield,
  Eye,
  EyeOff,
  Phone,
  Volume2,
  Square,
  UserPlus,
  MapPin,
  Upload,
  FileCheck2,
  Banknote,
  MessageCircle,
  Archive,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Landmark,
  CalendarClock,
  Lock,
  MessageSquare,
} from 'lucide-react';
import { GroupData, GroupMember, Language } from '../types';
import { t } from '../i18n';
import {
  buildAgentReportText,
  buildLateReminderText,
  buildPayoutConfirmedSmsText,
  formatLibyanPhoneDisplay,
  formatLyd,
  getGroupGraceWindow,
  getGroupSmsRecipients,
  getMemberMonthlyPaid,
  maskPhoneDisplay,
  normalizeLibyanPhone,
  openGroupSms,
  openWhatsApp,
} from '../utils/storage';
import { buildMemberStatusSpeech, speakText, stopSpeaking } from '../utils/speech';
import { DrawCountdownBanner } from './LiveDrawModal';
import { removeMemberFromCloudGroup } from '../firebase/cloudSync';

interface RotationTabProps {
  lang: Language;
  group: GroupData;
  isAdmin: boolean;
  isProActive: boolean;
  proExpired?: boolean;
  viewerPhone: string;
  hideSensitiveInfo: boolean;
  onToggleHideSensitiveInfo: () => void;
  lotterySpinning: boolean;
  onRunLottery: () => void;
  onConfirmPayout: (member: GroupMember) => void;
  onShareStatement: () => void;
  onExportPdf: () => void;
  onOpenMemberActions: (member: GroupMember) => void;
  onOpenNotebookImport: () => void;
  onOpenAddNoPhoneMember: () => void;
  onOpenPayoutReceiptUpload: (member: GroupMember) => void;
  onOpenPayoutReceiptPreview: (member: GroupMember) => void;
  onOpenLateReminders: () => void;
  onOpenArchiveNewCycle: () => void;
  onOpenGracePeriod: () => void;
  onOpenScheduleDraw: () => void;
  onOpenSalaryExcuseModal: (member: GroupMember) => void;
  onApproveSalaryExcuse: (memberId: string) => void;
  onRejectSalaryExcuse: (memberId: string) => void;
  onRecordCashForMember: (member: GroupMember) => void;
  onReportViolation: () => void;
  onBroadcastSms?: (message: string, count: number) => void;
  onOpenFriendlyReminder?: (member: GroupMember) => void;
  onOpenMonthlySummaryWa?: () => void;
}

export const RotationTab: React.FC<RotationTabProps> = ({
  lang,
  group,
  isAdmin,
  isProActive,
  proExpired = false,
  viewerPhone,
  hideSensitiveInfo,
  onToggleHideSensitiveInfo,
  lotterySpinning,
  onRunLottery,
  onConfirmPayout,
  onShareStatement,
  onExportPdf,
  onOpenMemberActions,
  onOpenNotebookImport,
  onOpenAddNoPhoneMember,
  onOpenPayoutReceiptUpload,
  onOpenPayoutReceiptPreview,
  onOpenLateReminders,
  onOpenArchiveNewCycle,
  onOpenGracePeriod,
  onOpenScheduleDraw,
  onOpenSalaryExcuseModal,
  onApproveSalaryExcuse,
  onRejectSalaryExcuse,
  onRecordCashForMember,
  onReportViolation,
  onBroadcastSms,
  onOpenFriendlyReminder,
  onOpenMonthlySummaryWa,
}) => {
  const dict = t(lang);
  const [speakingMemberId, setSpeakingMemberId] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>('__all__');
  const [showArchive, setShowArchive] = useState<boolean>(false);

  const sorted = useMemo(
    () => group.members.slice().sort((a, b) => a.turnOrder - b.turnOrder),
    [group.members]
  );

  const distinctRegions = useMemo(() => {
    const set = new Set<string>();
    group.members.forEach((m) => {
      if (m.region && m.region.trim()) set.add(m.region.trim());
    });
    return Array.from(set);
  }, [group.members]);

  const hasNoPhoneMembers = useMemo(
    () => group.members.some((m) => Boolean(m.noPhone)),
    [group.members]
  );

  const eligibleDrawCount = useMemo(
    () => group.members.filter((m) => !m.hasReceivedPayout).length,
    [group.members]
  );
  const receivedDrawCount = group.members.length - eligibleDrawCount;

  const filteredMembers = useMemo(() => {
    if (regionFilter === '__all__') return sorted;
    if (regionFilter === '__eligible__') return sorted.filter((m) => !m.hasReceivedPayout);
    if (regionFilter === '__received__') return sorted.filter((m) => Boolean(m.hasReceivedPayout));
    if (regionFilter === '__nophone__') return sorted.filter((m) => Boolean(m.noPhone));
    return sorted.filter((m) => (m.region || '').trim() === regionFilter);
  }, [sorted, regionFilter]);

  const unpaidCount = useMemo(
    () =>
      group.members.filter(
        (m) => m.paymentStatus !== 'confirmed' && m.paymentStatus !== 'excused_salary'
      ).length,
    [group.members]
  );

  const graceWindow = useMemo(() => getGroupGraceWindow(group), [group]);

  const activeFilterStats = useMemo(() => {
    const expected = filteredMembers.reduce((sum, m) => sum + m.shareType * group.shareAmount, 0);
    const confirmed = filteredMembers.filter((m) => m.paymentStatus === 'confirmed');
    const pending = filteredMembers.filter((m) => m.paymentStatus === 'pending');
    const excused = filteredMembers.filter((m) => m.paymentStatus === 'excused_salary');
    const unpaid = filteredMembers.filter((m) => m.paymentStatus === 'unpaid');
    const collected = filteredMembers.reduce(
      (sum, m) => sum + getMemberMonthlyPaid(m, group.shareAmount),
      0
    );
    const remaining = Math.max(0, expected - collected);
    const agent = filteredMembers.find((m) => m.isRegionAgent);
    return {
      expected,
      collected,
      remaining,
      confirmedCount: confirmed.length,
      pendingCount: pending.length,
      excusedCount: excused.length,
      unpaidCount: unpaid.length,
      agent,
    };
  }, [filteredMembers, group.shareAmount]);

  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const fullPool = totalShares * group.shareAmount;
  const archivedCycles = group.archivedCycles || [];

  React.useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleToggleSpeakMember = (member: GroupMember) => {
    if (speakingMemberId === member.id) {
      stopSpeaking();
      setSpeakingMemberId(null);
      return;
    }
    const text = buildMemberStatusSpeech(member, group, lang, hideSensitiveInfo);
    setSpeakingMemberId(member.id);
    speakText(text, lang, () => setSpeakingMemberId(null));
  };

  const handleSendWhatsAppReminder = (member: GroupMember) => {
    const rawPhone = member.noPhone ? member.guarantor?.phone || '' : member.phone;
    const norm = normalizeLibyanPhone(rawPhone);
    if (!norm) return;
    const text = buildLateReminderText(
      member.name,
      group.name,
      member.shareType * group.shareAmount,
      graceWindow.end,
      member.paymentStatus,
      lang,
      graceWindow.start
    );
    openWhatsApp(`218${norm}`, text);
  };

  const handleSendAgentReportToAdmin = () => {
    const regionLabel =
      regionFilter === '__nophone__'
        ? lang === 'ar'
          ? 'أعضاء بدون هاتف'
          : 'No-phone members'
        : regionFilter === '__all__'
        ? lang === 'ar'
          ? 'جميع المناطق'
          : 'All regions'
        : regionFilter;
    const text = buildAgentReportText(
      group.name,
      regionLabel,
      activeFilterStats.agent?.name,
      group.shareAmount,
      filteredMembers,
      lang
    );
    const adminNorm = normalizeLibyanPhone(group.adminPhone);
    openWhatsApp(adminNorm ? `218${adminNorm}` : '', text);
  };

  const canViewPayoutReceipt = (member: GroupMember) => {
    const viewer = normalizeLibyanPhone(viewerPhone);
    const admin = normalizeLibyanPhone(group.adminPhone);
    const owner = member.noPhone ? admin : normalizeLibyanPhone(member.phone);
    return Boolean(viewer && (viewer === admin || (owner && viewer === owner) || isAdmin));
  };

  const shareLabel = (s: number) => {
    if (s === 0.5) return dict.shareHalf;
    if (s === 2) return dict.shareDouble;
    return dict.shareFull;
  };

  const renderPayStatus = (status: GroupMember['paymentStatus']) => {
    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{dict.statusConfirmed}</span>
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{dict.statusPending}</span>
        </span>
      );
    }
    if (status === 'excused_salary') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-200">
          <Landmark className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>{lang === 'ar' ? 'معذور لتأخر المرتب 🔵' : 'Excused (Salary Delay) 🔵'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-300">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{dict.statusUnpaid}</span>
      </span>
    );
  };

  const showAgentSummaryCard =
    regionFilter !== '__all__' || Boolean(group.members.some((m) => m.isRegionAgent));

  return (
    <section className="w-full max-w-full space-y-4 overflow-x-hidden">
      {/* Header & Controls */}
      <div className="glass-panel w-full max-w-full min-w-0 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white sm:text-xl">
              {lang === 'ar' ? '📋 جدول الأدوار والالتزام' : '📋 Rotation & Commitment Schedule'}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
              <Shield className="h-3.5 w-3.5 shrink-0 text-blue-400" />
              <span className="break-words">{dict.transparencyNote}</span>
            </p>
            <p className="mt-1 text-[11px] font-medium text-[#F1D57A]">
              {lang === 'ar' ? group.cycleLabelAr : group.cycleLabelEn}
            </p>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleHideSensitiveInfo}
              aria-pressed={hideSensitiveInfo}
              title={hideSensitiveInfo ? dict.showBalance : dict.hideBalance}
              className={`inline-flex min-h-[42px] max-w-full items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition sm:px-3.5 ${
                hideSensitiveInfo
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/20 text-[#F1D57A] hover:bg-[#D4AF37]/30'
                  : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
              }`}
            >
              {hideSensitiveInfo ? <EyeOff className="h-4 w-4 shrink-0" /> : <Eye className="h-4 w-4 shrink-0" />}
              <span className="truncate">
                {hideSensitiveInfo
                  ? lang === 'ar'
                    ? 'إظهار الرصيد والأرقام'
                    : 'Show balance & phones'
                  : lang === 'ar'
                  ? 'إخفاء الخصوصية'
                  : 'Privacy mask'}
              </span>
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={onOpenAddNoPhoneMember}
                  className={`inline-flex min-h-[42px] max-w-full items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition sm:px-3.5 ${
                    proExpired && !isProActive
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                  }`}
                  title={
                    proExpired && !isProActive
                      ? lang === 'ar'
                        ? 'مقفل لحين تجديد الباقة الشهرية (الأعضاء الحاليون محفوظون)'
                        : 'Locked until monthly Pro renewal (existing members remain safe)'
                      : undefined
                  }
                >
                  {proExpired && !isProActive ? (
                    <Lock className="h-4 w-4 shrink-0" />
                  ) : (
                    <UserPlus className="h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {lang === 'ar' ? '+ إضافة عضو بدون هاتف 👤' : '+ Add member (no phone) 👤'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenLateReminders}
                  className="inline-flex min-h-[42px] max-w-full items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 transition sm:px-3.5"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {lang === 'ar'
                      ? `تذكير المتأخرين (${unpaidCount})`
                      : `Remind Unpaid (${unpaidCount})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenArchiveNewCycle}
                  className="inline-flex min-h-[42px] max-w-full items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-500/25 transition sm:px-3.5"
                >
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {lang === 'ar' ? 'إغلاق الدورة وبدء جديدة' : 'Close & New Cycle'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNotebookImport}
                  className="inline-flex min-h-[42px] max-w-full items-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-600/20 px-3 text-xs font-semibold text-blue-100 hover:bg-blue-600/30 transition sm:px-3.5"
                >
                  <span className="truncate">{dict.importNotebookBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={lotterySpinning}
                  onClick={onRunLottery}
                  className="royal-btn inline-flex min-h-[42px] max-w-full items-center gap-2 rounded-xl px-3.5 text-xs font-semibold text-white disabled:opacity-60 sm:px-4"
                >
                  <Dices className={`h-4 w-4 shrink-0 ${lotterySpinning ? 'animate-spin' : ''}`} />
                  <span className="truncate">{lotterySpinning ? dict.lotteryRunning : dict.fairLotteryBtn}</span>
                </button>
              </>
            )}
            {isAdmin && onOpenMonthlySummaryWa && (
              <button
                type="button"
                onClick={onOpenMonthlySummaryWa}
                className="inline-flex min-h-[42px] max-w-full items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-600/20 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-600/30 transition sm:px-3.5"
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {lang === 'ar'
                    ? '📲 مشاركة ملخص الشهر على واتساب'
                    : '📲 Monthly Summary WA'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onShareStatement}
              className="inline-flex min-h-[42px] max-w-full items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition sm:px-3.5"
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{dict.shareStatementWa}</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className={`inline-flex min-h-[42px] max-w-full items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition sm:px-3.5 ${
                !isProActive && proExpired
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F1D57A] hover:bg-[#D4AF37]/20'
              }`}
            >
              {!isProActive && proExpired ? (
                <Lock className="h-4 w-4 shrink-0" />
              ) : (
                <Printer className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{dict.exportPdf}</span>
              {!isProActive && <span className="shrink-0 text-[10px] opacity-80">⭐</span>}
            </button>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.08] pt-4 text-xs text-slate-300">
          <span>
            {lang === 'ar' ? 'عدد المشتركين:' : 'Members:'}{' '}
            <strong className="font-num text-white">{group.members.length}</strong>
          </span>
          <span>
            {lang === 'ar' ? 'قيمة السهم:' : 'Share value:'}{' '}
            <strong className="font-num text-white">
              {hideSensitiveInfo ? '******' : formatLyd(group.shareAmount)} {dict.currency}
            </strong>
          </span>
          <span>
            {lang === 'ar' ? 'صافي الدورة:' : 'Full payout:'}{' '}
            <strong className="font-num text-[#F1D57A]">
              {hideSensitiveInfo ? '******' : formatLyd(fullPool)} {dict.currency}
            </strong>
          </span>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
            {lang === 'ar'
              ? `فترة السماح: من يوم ${graceWindow.start} إلى ${graceWindow.end}`
              : `Grace window: Day ${graceWindow.start}–${graceWindow.end}`}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenGracePeriod}
                className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/25 transition"
              >
                {lang === 'ar' ? 'تعديل' : 'Edit'}
              </button>
            )}
          </span>
        </div>

        {/* Live Draw Countdown & Room Banner */}
        <div className="mt-4">
          <DrawCountdownBanner
            lang={lang}
            group={group}
            isAdmin={isAdmin}
            onOpenSchedule={onOpenScheduleDraw}
            onOpenLiveDraw={onRunLottery}
          />
        </div>

        {/* Payout Status, Region & Agent Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            {lang === 'ar' ? 'تصفية:' : 'Filter:'}
          </span>
          <button
            type="button"
            onClick={() => setRegionFilter('__all__')}
            className={`min-h-[32px] rounded-xl border px-3 text-[11px] font-semibold transition ${
              regionFilter === '__all__'
                ? 'border-[#D4AF37]/50 bg-[#D4AF37]/20 text-[#F1D57A]'
                : 'border-white/10 bg-[#0B0F17]/70 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            {lang === 'ar' ? `الكل (${sorted.length})` : `All (${sorted.length})`}
          </button>
          <button
            type="button"
            onClick={() => setRegionFilter('__eligible__')}
            className={`min-h-[32px] rounded-xl border px-3 text-[11px] font-semibold transition ${
              regionFilter === '__eligible__'
                ? 'border-blue-400/55 bg-blue-500/20 text-blue-100'
                : 'border-white/10 bg-[#0B0F17]/70 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            {lang === 'ar'
              ? `🎲 مؤهلون للقرعة (${eligibleDrawCount})`
              : `🎲 Draw Eligible (${eligibleDrawCount})`}
          </button>
          <button
            type="button"
            onClick={() => setRegionFilter('__received__')}
            className={`min-h-[32px] rounded-xl border px-3 text-[11px] font-semibold transition ${
              regionFilter === '__received__'
                ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                : 'border-white/10 bg-[#0B0F17]/70 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            {lang === 'ar'
              ? `💰 استلموا الجمعية (${receivedDrawCount})`
              : `💰 Received (${receivedDrawCount})`}
          </button>
          {distinctRegions.map((reg) => {
            const count = sorted.filter((m) => (m.region || '').trim() === reg).length;
            return (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`min-h-[32px] rounded-xl border px-3 text-[11px] font-semibold transition ${
                  regionFilter === reg
                    ? 'border-sky-400/55 bg-sky-500/20 text-sky-100'
                    : 'border-white/10 bg-[#0B0F17]/70 text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                {reg} ({count})
              </button>
            );
          })}
          {hasNoPhoneMembers && (
            <button
              type="button"
              onClick={() => setRegionFilter('__nophone__')}
              className={`min-h-[32px] rounded-xl border px-3 text-[11px] font-semibold transition ${
                regionFilter === '__nophone__'
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                  : 'border-white/10 bg-[#0B0F17]/70 text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {lang === 'ar'
                ? `بدون هاتف (${sorted.filter((m) => m.noPhone).length})`
                : `No phone (${sorted.filter((m) => m.noPhone).length})`}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Regional Agent Cash Report Card */}
      {showAgentSummaryCard && (
        <div className="w-full max-w-full min-w-0 rounded-3xl border border-sky-400/30 bg-gradient-to-br from-sky-950/55 via-[#121826]/95 to-[#0B0F17] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-white sm:text-base">
                <Handshake className="h-4 w-4 shrink-0 text-[#F1D57A]" />
                <span>
                  {lang === 'ar' ? 'كشف مندوب المنطقة المالي' : 'Regional Agent Cash Report'}
                </span>
                {regionFilter !== '__all__' && (
                  <span className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-100">
                    {regionFilter === '__nophone__'
                      ? lang === 'ar'
                        ? 'بدون هاتف'
                        : 'No phone'
                      : regionFilter}
                  </span>
                )}
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                {activeFilterStats.agent
                  ? lang === 'ar'
                    ? `مندوب هذه القائمة: ${activeFilterStats.agent.name}${activeFilterStats.agent.region ? ` (${activeFilterStats.agent.region})` : ''}`
                    : `Assigned Agent: ${activeFilterStats.agent.name}${activeFilterStats.agent.region ? ` (${activeFilterStats.agent.region})` : ''}`
                  : lang === 'ar'
                  ? 'ملخص المبالغ المحصّلة والمتبقية للأعضاء الظاهرين حالياً.'
                  : 'Summary of collected and pending cash for the filtered members.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSendAgentReportToAdmin}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 transition sm:w-auto sm:shrink-0"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>
                {lang === 'ar' ? 'إرسال كشف المندوب للأمين' : 'Send Agent Report to Admin'}
              </span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/70 p-3">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'مدفوع مؤكد' : 'Paid'}
              </p>
              <p className="font-num mt-0.5 text-base font-bold text-emerald-300">
                {activeFilterStats.confirmedCount} / {filteredMembers.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/70 p-3">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'لم يدفع / قيد التأكيد' : 'Unpaid / Pending'}
              </p>
              <p className="font-num mt-0.5 text-base font-bold text-amber-300">
                {activeFilterStats.unpaidCount + activeFilterStats.pendingCount}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/70 p-3">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'المحصّل الكاش/المؤكد' : 'Collected'}
              </p>
              <p className="font-num mt-0.5 text-base font-bold text-white">
                {hideSensitiveInfo ? '******' : formatLyd(activeFilterStats.collected)}{' '}
                <span className="text-[10px] font-normal text-slate-400">{dict.currency}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/70 p-3">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'المتبقي للتحصيل' : 'Remaining'}
              </p>
              <p className="font-num mt-0.5 text-base font-bold text-[#F1D57A]">
                {hideSensitiveInfo ? '******' : formatLyd(activeFilterStats.remaining)}{' '}
                <span className="text-[10px] font-normal text-slate-400">{dict.currency}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Member Cards List */}
      <div className="grid gap-3 md:grid-cols-2">
        {filteredMembers.map((member) => {
          const isTurnNext =
            !member.hasReceivedPayout &&
            sorted.findIndex((m) => !m.hasReceivedPayout) ===
              sorted.findIndex((m) => m.id === member.id);
          const expectedPayout =
            Math.round(member.shareType * group.shareAmount * group.members.length * 100) / 100;
          const commitmentColor =
            member.commitmentRate >= 95
              ? 'from-emerald-500 to-emerald-400'
              : member.commitmentRate >= 80
              ? 'from-blue-500 to-sky-400'
              : 'from-amber-500 to-orange-400';
          const reminderPhone = member.noPhone ? member.guarantor?.phone || '' : member.phone;
          const canRemindWa =
            isAdmin && member.paymentStatus !== 'confirmed' && Boolean(normalizeLibyanPhone(reminderPhone));
          const memberDue = member.shareType * group.shareAmount;
          const monthlyPaid = getMemberMonthlyPaid(member, group.shareAmount);
          const monthlyRemaining = Math.max(0, memberDue - monthlyPaid);
          const hasPartialPayment = monthlyPaid > 0 && monthlyPaid < memberDue;
          const isViewerMember =
            Boolean(member.isCurrentUser) ||
            (!member.noPhone &&
              Boolean(viewerPhone) &&
              normalizeLibyanPhone(member.phone) === normalizeLibyanPhone(viewerPhone));

          return (
            <article
              key={member.id}
              className={`w-full max-w-full min-w-0 rounded-2xl border p-4 transition ${
                isTurnNext
                  ? 'border-[#D4AF37]/45 bg-[#162036]/90 shadow-lg shadow-[#D4AF37]/[0.05]'
                  : 'border-white/[0.08] bg-[#121826]/90'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`font-num flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${
                      member.hasReceivedPayout
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : isTurnNext
                        ? 'bg-[#D4AF37]/20 text-[#F1D57A] border border-[#D4AF37]/40'
                        : 'bg-blue-600/15 text-blue-300 border border-blue-400/20'
                    }`}
                  >
                    {member.turnOrder}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-bold text-white sm:text-base">
                        {member.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleToggleSpeakMember(member)}
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                          speakingMemberId === member.id
                            ? 'border-[#D4AF37]/60 bg-[#D4AF37]/25 text-[#F1D57A] animate-pulse'
                            : 'border-white/10 bg-white/[0.05] text-blue-200 hover:bg-blue-600/25 hover:text-white'
                        }`}
                        title={
                          speakingMemberId === member.id
                            ? lang === 'ar'
                              ? 'إيقاف القراءة'
                              : 'Stop reading'
                            : lang === 'ar'
                            ? '🔊 استمع لاسم العضو وحالته'
                            : '🔊 Listen to member status'
                        }
                        aria-label={lang === 'ar' ? `استمع لحالة ${member.name}` : `Listen to ${member.name}`}
                      >
                        {speakingMemberId === member.id ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {member.isCurrentUser && (
                        <span className="text-[11px] font-medium text-blue-300">
                          ({lang === 'ar' ? 'أنت' : 'You'})
                        </span>
                      )}
                    </div>
                    {(member.region || member.isRegionAgent || member.noPhone) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {member.region && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 font-medium text-sky-200">
                            <MapPin className="h-2.5 w-2.5 shrink-0" />
                            {member.region}
                          </span>
                        )}
                        {member.isRegionAgent && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-1.5 py-0.5 font-semibold text-[#F1D57A]">
                            {lang === 'ar' ? 'مندوب منطقة 🤝' : 'Region Agent 🤝'}
                          </span>
                        )}
                        {member.noPhone && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-200">
                            {lang === 'ar' ? 'بدون هاتف' : 'No phone'}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                      <span>{lang === 'ar' ? member.payoutMonthLabelAr : member.payoutMonthLabelEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>{shareLabel(member.shareType)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-num text-slate-300">
                        {hideSensitiveInfo
                          ? '******'
                          : formatLyd(member.shareType * group.shareAmount)}{' '}
                        {dict.currency}
                      </span>
                    </div>
                    {member.noPhone ? (
                      <p className="mt-1 text-[11px] text-emerald-300/85">
                        {lang === 'ar'
                          ? '👤 يُدار بواسطة الأمين (كاش واستلام نيابة عنه)'
                          : '👤 Managed directly by admin (cash & payout)'}
                      </p>
                    ) : (
                      <p
                        className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"
                        dir="ltr"
                      >
                        <Phone className="h-3 w-3 shrink-0 text-blue-300/80" />
                        <span className="font-num">
                          {hideSensitiveInfo
                            ? maskPhoneDisplay(member.phone)
                            : formatLibyanPhoneDisplay(member.phone)}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onOpenMemberActions(member)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition"
                    aria-label={dict.adminActions}
                    title={dict.adminActions}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Payment & Payout Status Row */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  {renderPayStatus(member.paymentStatus)}
                  {isAdmin && member.paymentStatus !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFriendlyReminder
                          ? onOpenFriendlyReminder(member)
                          : canRemindWa && handleSendWhatsAppReminder(member)
                      }
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/25 transition"
                      title={
                        lang === 'ar'
                          ? 'إرسال رسالة تذكير ودية آلية بصيغة النظام (داخل التطبيق أو واتساب)'
                          : 'Send polite automated friendly reminder (in-app or WhatsApp)'
                      }
                    >
                      <Handshake className="h-3 w-3 shrink-0 text-[#F1D57A]" />
                      <span>{lang === 'ar' ? 'تذكير ودي آلي 🤝' : 'Friendly Remind 🤝'}</span>
                    </button>
                  )}
                </div>
                <span
                  className={`text-xs font-medium ${
                    member.hasReceivedPayout ? 'text-[#F1D57A]' : 'text-slate-400'
                  }`}
                >
                  {member.receivedPreviously
                    ? dict.receivedPreviouslyLabel
                    : member.hasReceivedPayout
                    ? dict.payoutReceived
                    : dict.payoutWaiting}
                </span>
              </div>

              {/* Partial Split Payment Progress (for 2-part monthly installments) */}
              {hasPartialPayment && (
                <div className="mt-3 rounded-xl border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-sky-100">
                    <span className="font-semibold">
                      {lang === 'ar' ? 'دفعة جزئية مسجّلة هذا الشهر' : 'Partial payment recorded'}
                    </span>
                    <span className="font-num font-bold text-[#F1D57A]">
                      {hideSensitiveInfo
                        ? '******'
                        : `${formatLyd(monthlyPaid)} / ${formatLyd(memberDue)} ${dict.currency}`}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/30">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                      style={{ width: `${Math.min(100, Math.round((monthlyPaid / memberDue) * 100))}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-sky-200/85">
                    {lang === 'ar'
                      ? `المتبقي لإكمال الشهر: ${hideSensitiveInfo ? '******' : formatLyd(monthlyRemaining)} د.ل (يمكن دفعه كاش أو تحويل)`
                      : `Remaining this month: ${hideSensitiveInfo ? '******' : formatLyd(monthlyRemaining)} LYD`}
                  </p>
                </div>
              )}

              {/* Salary Delay Request / Admin Approval Controls */}
              {member.paymentStatus !== 'confirmed' && member.salaryExcuseStatus === 'requested' && (
                <div className="mt-3 rounded-xl border border-sky-400/35 bg-sky-950/50 p-3 space-y-2 text-xs">
                  <div className="flex items-start gap-2 text-sky-100">
                    <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <div className="min-w-0">
                      <p className="font-bold">
                        {lang === 'ar'
                          ? 'طلب تمديد: بانتظار نزول المرتب 🏦'
                          : 'Salary Delay Extension Requested 🏦'}
                      </p>
                      {member.salaryExcuseNote && (
                        <p className="mt-0.5 text-[11px] text-sky-200/90 break-words">
                          {member.salaryExcuseNote}
                        </p>
                      )}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onApproveSalaryExcuse(member.id)}
                        className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-sky-600 px-3 text-[11px] font-bold text-white hover:bg-sky-500 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {lang === 'ar' ? 'موافقة (معذور 🔵)' : 'Approve (Excused 🔵)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectSalaryExcuse(member.id)}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-[11px] font-semibold text-slate-200 hover:bg-white/15 transition"
                      >
                        {lang === 'ar' ? 'رفض' : 'Reject'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Member Action: Request Salary Delay Extension */}
              {isViewerMember &&
                member.paymentStatus !== 'confirmed' &&
                member.paymentStatus !== 'excused_salary' &&
                member.salaryExcuseStatus !== 'requested' && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => onOpenSalaryExcuseModal(member)}
                      className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-500/20 transition"
                    >
                      <Landmark className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                      <span>
                        {lang === 'ar'
                          ? 'بانتظار نزول المرتب 🏦 (طلب تمديد المهلة)'
                          : 'Waiting for Salary 🏦 (Request Extension)'}
                      </span>
                    </button>
                  </div>
                )}

              {/* Commitment Progress Bar */}
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    {member.commitmentRate >= 95 && <Award className="h-3.5 w-3.5 text-[#F1D57A]" />}
                    {dict.commitmentLabel}
                  </span>
                  <span className="font-num font-semibold text-white">
                    {member.commitmentRate}% {member.commitmentRate === 100 ? '🏅' : ''}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${commitmentColor} transition-all duration-500`}
                    style={{ width: `${Math.min(100, Math.max(0, member.commitmentRate))}%` }}
                  />
                </div>
              </div>

              {/* Replacement Audit Note */}
              {member.replacedHistory && member.replacedHistory.length > 0 && (
                <p className="mt-2.5 text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? `تم حفظ رصيد العضو السابق: ${member.replacedHistory[member.replacedHistory.length - 1]}`
                    : `Replaced member history: ${member.replacedHistory[member.replacedHistory.length - 1]}`}
                </p>
              )}

              {/* Guarantor Line */}
              {member.guarantor && (
                <p className="mt-2 text-[11px] text-slate-400">
                  {lang === 'ar' ? 'الضامن / الكفيل:' : 'Guarantor:'}{' '}
                  <span className="text-slate-200">{member.guarantor.name}</span>{' '}
                  <span className="font-num text-slate-400" dir="ltr">
                    (
                    {hideSensitiveInfo
                      ? maskPhoneDisplay(member.guarantor.phone)
                      : formatLibyanPhoneDisplay(member.guarantor.phone)}
                    )
                  </span>
                </p>
              )}

              {/* Encrypted Payout Receipt Proof Preview (Admin or Recipient Only) */}
              {(member.payoutReceiptImage || member.hasPayoutReceiptImage) && canViewPayoutReceipt(member) && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onOpenPayoutReceiptPreview(member)}
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
                  >
                    <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? 'عرض قسيمة تسليم الجمعية الموثقة 🔒'
                        : 'View encrypted payout receipt 🔒'}
                    </span>
                  </button>
                </div>
              )}

              {/* Quick Admin Cash Recording for No-Phone Members */}
              {isAdmin && member.noPhone && member.paymentStatus !== 'confirmed' && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onRecordCashForMember(member)}
                    className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 transition"
                  >
                    <Banknote className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? `تسجيل دفع كاش نيابة عنه (${hideSensitiveInfo ? '******' : formatLyd(member.shareType * group.shareAmount)} د.ل)`
                        : `Record cash on behalf (${hideSensitiveInfo ? '******' : formatLyd(member.shareType * group.shareAmount)} LYD)`}
                    </span>
                  </button>
                </div>
              )}

              {/* Confirm Full Payout Action */}
              {!member.hasReceivedPayout && (isAdmin || member.isCurrentUser) && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => onConfirmPayout(member)}
                    className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition ${
                      isTurnNext
                        ? 'royal-btn text-white'
                        : 'border border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Handshake className="h-4 w-4 shrink-0" />
                    <span>
                      {member.noPhone && isAdmin
                        ? lang === 'ar'
                          ? 'تأكيد استلام الجمعية نيابة عنه'
                          : 'Confirm payout on behalf'
                        : dict.confirmFullPayout}{' '}
                      (
                      {hideSensitiveInfo
                        ? '******'
                        : formatLyd(Math.min(expectedPayout, fullPool))}{' '}
                      {dict.currency})
                    </span>
                  </button>
                </div>
              )}

              {/* Transparent App Renewal Fee Summary on Paid-Out Member */}
              {member.hasReceivedPayout && member.payoutAppFeeDeducted && member.payoutAppFeeDeducted > 0 && (
                <div className="mt-2.5 space-y-0.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.08] px-3 py-2 text-[11px]">
                  <p className="font-bold text-[#F1D57A]">
                    {lang === 'ar'
                      ? '💰 تم استقطاع تجديد اشتراك التطبيق الشهري:'
                      : '💰 Monthly app renewal deducted:'}{' '}
                    <span className="font-num">-{formatLyd(member.payoutAppFeeDeducted)} {dict.currency}</span>
                  </p>
                  <p className="text-emerald-200">
                    {lang === 'ar' ? 'الصافي المسلّم:' : 'Net delivered:'}{' '}
                    <strong className="font-num">
                      {hideSensitiveInfo
                        ? '******'
                        : formatLyd(
                            member.payoutReceiptAmount ||
                              Math.max(
                                0,
                                (member.payoutGrossAmount || Math.min(expectedPayout, fullPool)) -
                                  member.payoutAppFeeDeducted
                              )
                          )}{' '}
                      {dict.currency}
                    </strong>
                    {!hideSensitiveInfo && member.payoutGrossAmount ? (
                      <span className="ms-1 text-slate-400">
                        ({lang === 'ar' ? `من إجمالي ${formatLyd(member.payoutGrossAmount)} د.ل` : `of ${formatLyd(member.payoutGrossAmount)} LYD`})
                      </span>
                    ) : null}
                  </p>
                </div>
              )}

              {/* Admin Group SMS Broadcast for Received Payout */}
              {isAdmin && member.hasReceivedPayout && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const grossForSms =
                        member.payoutGrossAmount || Math.min(expectedPayout, fullPool);
                      const smsBody = buildPayoutConfirmedSmsText(
                        group.name,
                        member.name,
                        member.turnOrder,
                        grossForSms,
                        lang,
                        member.payoutAppFeeDeducted
                      );
                      const res = openGroupSms(group, smsBody);
                      onBroadcastSms?.(smsBody, res.count);
                    }}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20 transition"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'ar'
                        ? `📩 إرسال رسالة SMS جماعية لكل أعضاء الجروب (${getGroupSmsRecipients(group).length})`
                        : `📩 Send Group SMS to all members (${getGroupSmsRecipients(group).length})`}
                    </span>
                  </button>
                </div>
              )}

              {/* Admin Upload Payout Transfer Receipt Button (Cross-City Delivery Proof) */}
              {isAdmin && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenPayoutReceiptUpload(member)}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-400/25 bg-blue-600/10 px-3 text-[11px] font-semibold text-blue-200 hover:bg-blue-600/20 transition"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'ar'
                        ? 'رفع قسيمة تسليم الجمعية لصاحب الدور 🧾'
                        : 'Upload payout receipt for turn holder 🧾'}
                    </span>
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Archived Cycles History */}
      {archivedCycles.length > 0 && (
        <div className="glass-panel w-full max-w-full min-w-0 rounded-3xl p-4 sm:p-5">
          <button
            type="button"
            onClick={() => setShowArchive((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-start"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-white">
              <Archive className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              {lang === 'ar'
                ? `أرشيف الدورات السابقة (${archivedCycles.length})`
                : `Previous Cycles Archive (${archivedCycles.length})`}
            </span>
            {showArchive ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showArchive && (
            <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
              {archivedCycles.map((cyc) => (
                <div
                  key={cyc.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/75 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#F1D57A]">
                        {lang === 'ar' ? cyc.cycleLabelAr : cyc.cycleLabelEn}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {lang === 'ar' ? 'تاريخ الإغلاق:' : 'Closed on:'}{' '}
                        {new Date(cyc.closedAt).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US')}
                      </p>
                    </div>
                    <div className="text-end text-xs">
                      <p className="font-num font-bold text-emerald-300">
                        {hideSensitiveInfo ? '******' : formatLyd(cyc.collectedTotal)} {dict.currency}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {lang === 'ar' ? `${cyc.membersCount} عضو` : `${cyc.membersCount} members`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cyc.membersSnapshot.map((ms, i) => (
                      <span
                        key={`${cyc.id}-${i}`}
                        className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] text-slate-300"
                      >
                        {ms.name}
                        {ms.region ? ` (${ms.region})` : ''}
                        {' · '}
                        {ms.hasReceivedPayout
                          ? lang === 'ar'
                            ? 'استلم ✓'
                            : 'Paid ✓'
                          : lang === 'ar'
                          ? 'لم يستلم'
                          : 'Waiting'}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Report Violation Footer Bar */}
      <div className="flex w-full max-w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/20 bg-red-500/[0.05] px-4 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs text-slate-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span className="break-words">
            {lang === 'ar'
              ? 'هل واجهت أي مخالفة أو تلاعب في هذا الجروب؟ تواصل مباشرة مع إدارة جمعيّتي.'
              : 'Facing any violation or issue in this circle? Contact Jamiyati support directly.'}
          </span>
        </div>
        <button
          type="button"
          onClick={onReportViolation}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 transition sm:w-auto sm:shrink-0 sm:whitespace-nowrap"
        >
          {dict.reportViolation}
        </button>
      </div>
            {!isAdmin && (
        <div className="mt-4 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={async () => {
              const ok = window.confirm(
                lang === 'ar'
                  ? 'هل أنت متأكد من مغادرة هذه الجمعية نهائياً؟'
                  : 'Are you sure you want to leave this group?'
              );
              if (!ok) return;
              await removeMemberFromCloudGroup(group.inviteCode, viewerPhone);
              window.location.reload();
            }}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
          >
            <span>{lang === 'ar' ? '🚪 مغادرة الجمعية' : '🚪 Leave Group'}</span>
          </button>
        </div>
      )}

    </section>
  );
};
