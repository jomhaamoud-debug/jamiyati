import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Clock,
  Receipt,
  Banknote,
  Dices,
  Share2,
  Copy,
  Check,
  Plus,
  KeyRound,
  HandHeart,
  Lock,
} from 'lucide-react';
import { GroupData, Language } from '../types';
import { t } from '../i18n';
import { CARD_TEXTURE_SRC } from '../data/seed';
import { copyTextSafe, formatLyd, getGracePeriodStatus, getGroupGraceWindow } from '../utils/storage';
import {
  computeFundTotals,
  getEffectiveContributionMode,
  getEffectiveGroupType,
  getGroupTypeMeta,
  isSolidarityFund,
} from '../utils/groupTypes';

interface FundCardProps {
  lang: Language;
  group: GroupData;
  groups: GroupData[];
  isGroupAdmin: boolean;
  hideSensitiveInfo: boolean;
  onToggleHideSensitiveInfo: () => void;
  onSelectGroup: (id: string) => void;
  onOpenCreateGroup: () => void;
  onOpenJoinGroup: () => void;
  onOpenNotebookImport: () => void;
  onQuickUploadReceipt: () => void;
  onQuickPayCash: () => void;
  onQuickLottery: () => void;
  onQuickWhatsappStatement: () => void;
  onOpenGracePeriod?: () => void;
  onOpenMonthlySummaryWa?: () => void;
  createGroupLocked?: boolean;
}

export const FundCard: React.FC<FundCardProps> = ({
  lang,
  group,
  groups,
  isGroupAdmin,
  hideSensitiveInfo,
  onToggleHideSensitiveInfo,
  onSelectGroup,
  onOpenCreateGroup,
  onOpenJoinGroup,
  onOpenNotebookImport,
  onQuickUploadReceipt,
  onQuickPayCash,
  onQuickLottery,
  onQuickWhatsappStatement,
  onOpenGracePeriod,
  onOpenMonthlySummaryWa,
  createGroupLocked = false,
}) => {
  const dict = t(lang);
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState<'collected' | 'remaining'>('collected');
  const [copied, setCopied] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const fundMode = isSolidarityFund(group);
  const typeMeta = getGroupTypeMeta(getEffectiveGroupType(group), lang);
  const contributionMode = getEffectiveContributionMode(group);
  const { collected, disbursed, netBalance, targetPool, totalShares, remaining } =
    computeFundTotals(group);
  const progressPct = fundMode
    ? collected > 0
      ? Math.max(0, Math.min(100, Math.round((netBalance / collected) * 100)))
      : 0
    : targetPool > 0
    ? Math.min(100, Math.round((collected / targetPool) * 100))
    : 0;
  const graceWindow = getGroupGraceWindow(group);
  const graceInfo = getGracePeriodStatus(graceWindow.start, graceWindow.end);

  const displayAmount = fundMode
    ? mode === 'collected'
      ? netBalance
      : disbursed
    : mode === 'collected'
    ? collected
    : remaining;

  const handleCopyCode = async () => {
    const ok = await copyTextSafe(group.inviteCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section className="w-full max-w-full space-y-4 overflow-x-hidden">
      {/* Group Selector Strip */}
      <div className="flex w-full max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {groups.map((g) => {
            const active = g.id === group.id;
            return (
              <button
                key={g.id}
                onClick={() => onSelectGroup(g.id)}
                className={`min-h-[38px] max-w-full truncate rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border border-blue-400/40 bg-blue-600/20 text-white'
                    : 'border border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
                }`}
              >
                {g.name}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isGroupAdmin && onOpenMonthlySummaryWa && (
            <button
              type="button"
              onClick={onOpenMonthlySummaryWa}
              className="inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/25 transition"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'ar'
                  ? '📲 مشاركة ملخص الشهر على واتساب'
                  : '📲 Share Monthly Summary'}
              </span>
            </button>
          )}
          <button
            onClick={onOpenNotebookImport}
            className="inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-xl border border-blue-400/30 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-600/25 transition"
          >
            <span className="truncate">{dict.importNotebookBtn}</span>
          </button>
          <button
            onClick={onOpenJoinGroup}
            className="inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
            <span className="truncate">{dict.joinGroup}</span>
          </button>
          <button
            onClick={onOpenCreateGroup}
            className={`inline-flex min-h-[38px] max-w-full items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              createGroupLocked
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F1D57A] hover:bg-[#D4AF37]/20'
            }`}
            title={
              createGroupLocked
                ? lang === 'ar'
                  ? 'مقفل لحين تجديد الباقة الشهرية (35 د.ل)'
                  : 'Locked until monthly Pro renewal (35 LYD)'
                : undefined
            }
          >
            {createGroupLocked ? (
              <Lock className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Plus className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{dict.createGroup.replace('+ ', '')}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Royal Blue Banking Fund Card */}
      <div className="relative overflow-hidden rounded-3xl border border-blue-300/25 shadow-2xl shadow-blue-950/60 royal-gradient">
        {!bgFailed && (
          <img
            src={CARD_TEXTURE_SRC}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-85"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#0B1433]/85 via-[#17307A]/55 to-transparent"
        />

        <div className="relative z-10 p-4 sm:p-7">
          {/* Card Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100/80">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${typeMeta.badgeClass}`}
                >
                  <span>{typeMeta.emoji}</span>
                  <span>{lang === 'ar' ? typeMeta.shortAr : typeMeta.shortEn}</span>
                </span>
                <span>
                  {dict.adminLabel}: <strong className="font-semibold text-white">{group.adminName}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'ar' ? group.cycleLabelAr : group.cycleLabelEn}</span>
              </div>
              <h2 className="mt-1 truncate text-lg font-bold text-white sm:text-2xl">
                {group.name}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleHideSensitiveInfo}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  hideSensitiveInfo
                    ? 'border border-[#D4AF37]/50 bg-[#D4AF37]/25 text-[#F1D57A] hover:bg-[#D4AF37]/35'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
                title={hideSensitiveInfo ? dict.showBalance : dict.hideBalance}
                aria-label={hideSensitiveInfo ? dict.showBalance : dict.hideBalance}
                aria-pressed={hideSensitiveInfo}
              >
                {hideSensitiveInfo ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
                aria-label={collapsed ? 'Expand card' : 'Collapse card'}
              >
                {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Collapsible Body */}
          {!collapsed && (
            <>
              <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-blue-100/85">
                    {fundMode
                      ? mode === 'collected'
                        ? lang === 'ar'
                          ? 'الرصيد المتاح حالياً بالصندوق (د.ل)'
                          : 'Available Net Balance (LYD)'
                        : lang === 'ar'
                        ? 'إجمالي المصروف والمساعدات (د.ل)'
                        : 'Total Disbursed & Aid (LYD)'
                      : mode === 'collected'
                      ? dict.collectedTotal
                      : dict.remainingTotal}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="font-num text-3xl font-bold tracking-tight text-white sm:text-5xl">
                      {hideSensitiveInfo ? '******' : formatLyd(displayAmount)}
                    </span>
                    <span className="text-sm font-semibold text-[#F1D57A] sm:text-lg">
                      {dict.currency}
                    </span>
                  </div>
                  {hideSensitiveInfo ? (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#F1D57A]/90">
                      <EyeOff className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'وضع الخصوصية مفعّل — الرصيد وأرقام هواتف الأعضاء مخفية'
                          : 'Privacy mode active — balance & member phones hidden'}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-emerald-200/90">
                      <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                      <span>
                        {lang === 'ar'
                          ? 'شفافية كاملة: الرصيد وسجل الحركات مرئي لجميع أعضاء الجروب (التعديل للأمين فقط)'
                          : 'Full transparency: balance & ledger visible to all members (admin edits only)'}
                      </span>
                    </p>
                  )}
                </div>

                {/* Mode Switcher */}
                <div className="inline-flex w-full max-w-full rounded-xl bg-black/25 p-1 backdrop-blur-sm sm:w-auto sm:self-end">
                  <button
                    type="button"
                    onClick={() => setMode('collected')}
                    className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none sm:px-3.5 sm:whitespace-nowrap ${
                      mode === 'collected'
                        ? 'bg-white text-[#172D6E] shadow-sm'
                        : 'text-blue-100 hover:text-white'
                    }`}
                  >
                    {fundMode
                      ? lang === 'ar'
                        ? 'المتاح بالصندوق'
                        : 'Available'
                      : dict.toggleCollected}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('remaining')}
                    className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none sm:px-3.5 sm:whitespace-nowrap ${
                      mode === 'remaining'
                        ? 'bg-white text-[#172D6E] shadow-sm'
                        : 'text-blue-100 hover:text-white'
                    }`}
                  >
                    {fundMode
                      ? lang === 'ar'
                        ? 'إجمالي المصروف'
                        : 'Disbursed'
                      : dict.toggleRemaining}
                  </button>
                </div>
              </div>

              {/* Cycle Progress / Solidarity Fund Breakdown */}
              <div className="mt-5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-100/85">
                  {fundMode ? (
                    <>
                      <span>
                        {lang === 'ar'
                          ? `المساهمات: +${hideSensitiveInfo ? '****' : formatLyd(collected)} د.ل · المصروف: -${hideSensitiveInfo ? '****' : formatLyd(disbursed)} د.ل`
                          : `In: +${hideSensitiveInfo ? '****' : formatLyd(collected)} LYD · Out: -${hideSensitiveInfo ? '****' : formatLyd(disbursed)} LYD`}
                      </span>
                      <span className="font-semibold text-[#F1D57A]">
                        {contributionMode === 'open'
                          ? lang === 'ar'
                            ? 'مساهمة مفتوحة'
                            : 'Open'
                          : lang === 'ar'
                          ? `مساهمة ثابتة ${hideSensitiveInfo ? '****' : formatLyd(group.shareAmount)} د.ل`
                          : `Fixed ${hideSensitiveInfo ? '****' : formatLyd(group.shareAmount)} LYD`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {lang === 'ar'
                          ? `إجمالي الدورة المستهدف: ${hideSensitiveInfo ? '******' : formatLyd(targetPool)} د.ل (${totalShares} سهم)`
                          : `Cycle Target: ${hideSensitiveInfo ? '******' : formatLyd(targetPool)} LYD (${totalShares} shares)`}
                      </span>
                      <span className="font-num font-semibold text-[#F1D57A]">{progressPct}%</span>
                    </>
                  )}
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-black/30">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F1D57A] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Footer Strip: Countdown & Secret Invite Code */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-blue-100">
                  <Clock className="h-4 w-4 shrink-0 text-[#F1D57A]" />
                  <span>
                    {lang === 'ar'
                      ? `فترة السماح: يوم ${graceWindow.start} إلى ${graceWindow.end}`
                      : `Grace period: Day ${graceWindow.start}–${graceWindow.end}`}
                  </span>
                  {graceInfo.state === 'inside' ? (
                    <span className="rounded-md border border-emerald-300/35 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-100">
                      {lang === 'ar'
                        ? `داخل المهلة (${graceInfo.daysRemaining} ${graceInfo.daysRemaining === 1 ? 'يوم' : 'أيام'} متبقية)`
                        : `In window (${graceInfo.daysRemaining}d left)`}
                    </span>
                  ) : (
                    <strong className="font-num font-bold text-white">
                      {graceInfo.daysRemaining} {dict.days}
                    </strong>
                  )}
                  {isGroupAdmin && onOpenGracePeriod && (
                    <button
                      type="button"
                      onClick={onOpenGracePeriod}
                      className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-blue-100 hover:bg-white/20 transition"
                    >
                      {lang === 'ar' ? 'تعديل' : 'Edit'}
                    </button>
                  )}
                </div>

                {isGroupAdmin ? (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-xs text-blue-100 hover:bg-black/40 transition"
                  >
                    <span>{dict.inviteCode}:</span>
                    <span className="font-num font-bold text-[#F1D57A]">{group.inviteCode}</span>
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/25 px-3 py-1.5 text-[11px] text-blue-100/80">
                    <KeyRound className="h-3 w-3 text-[#F1D57A]" />
                    <span>{dict.inviteCode}:</span>
                    <span className="font-num font-semibold text-blue-200/70">••••-••••</span>
                    <span className="text-[10px] text-blue-200/60">
                      ({lang === 'ar' ? 'للأمين فقط' : 'Admin only'})
                    </span>
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4 Circular Quick Action Buttons */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4">
        {[
          {
            key: 'receipt',
            label: dict.quickUploadReceipt,
            icon: Receipt,
            onClick: onQuickUploadReceipt,
            tone: 'bg-blue-600/15 text-blue-300 border-blue-400/25 group-hover:bg-blue-600/25',
          },
          {
            key: 'cash',
            label: dict.quickPayCash,
            icon: Banknote,
            onClick: onQuickPayCash,
            tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25 group-hover:bg-emerald-500/25',
          },
          {
            key: 'lottery',
            label: fundMode
              ? lang === 'ar'
                ? 'سجل الصرف'
                : 'Disbursements'
              : dict.quickLottery,
            icon: fundMode ? HandHeart : Dices,
            onClick: onQuickLottery,
            tone: 'bg-[#D4AF37]/15 text-[#F1D57A] border-[#D4AF37]/30 group-hover:bg-[#D4AF37]/25',
          },
          {
            key: 'whatsapp',
            label: dict.quickWhatsappStatement,
            icon: Share2,
            onClick: onQuickWhatsappStatement,
            tone: 'bg-sky-500/15 text-sky-300 border-sky-400/25 group-hover:bg-sky-500/25',
          },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              className="group flex flex-col items-center gap-2 rounded-2xl py-2.5 text-center transition hover:bg-white/[0.03] active:scale-[0.97]"
            >
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-full border transition sm:h-14 sm:w-14 ${action.tone}`}
              >
                <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-200 sm:text-xs">
                {action.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
