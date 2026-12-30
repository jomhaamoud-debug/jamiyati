import React, { useMemo, useState } from 'react';
import {
  Plus,
  HandHeart,
  Clock,
  Lock,
  Eye,
  EyeOff,
  Users,
  UserPlus,
  Share2,
  Printer,
  ArrowDownLeft,
  ArrowUpRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { DisbursementReason, GroupData, Language } from '../types';
import { t } from '../i18n';
import { formatLyd } from '../utils/storage';
import { containsUnsafeMarkup, sanitizePlainText } from '../utils/security';
import {
  computeFundTotals,
  getDisbursementReasonMeta,
  getEffectiveContributionMode,
  getEffectiveGroupType,
  getGroupTypeMeta,
} from '../utils/groupTypes';

interface DisbursementsTabProps {
  lang: Language;
  group: GroupData;
  isAdmin: boolean;
  isProActive?: boolean;
  proExpired?: boolean;
  hideSensitiveInfo: boolean;
  onToggleHideSensitiveInfo: () => void;
  onAddDisbursement: (payload: {
    recipientName: string;
    reason: DisbursementReason;
    amount: number;
    note?: string;
  }) => void;
  onOpenAddNoPhoneMember: () => void;
  onShareStatement: () => void;
  onExportPdf: () => void;
}

export const DisbursementsTab: React.FC<DisbursementsTabProps> = ({
  lang,
  group,
  isAdmin,
  isProActive = false,
  proExpired = false,
  hideSensitiveInfo,
  onToggleHideSensitiveInfo,
  onAddDisbursement,
  onOpenAddNoPhoneMember,
  onShareStatement,
  onExportPdf,
}) => {
  const dict = t(lang);
  const typeMeta = getGroupTypeMeta(getEffectiveGroupType(group), lang);
  const contributionMode = getEffectiveContributionMode(group);
  const totals = useMemo(() => computeFundTotals(group), [group]);

  const [recipientName, setRecipientName] = useState('');
  const [reason, setReason] = useState<DisbursementReason>(typeMeta.defaultReason);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [filterReason, setFilterReason] = useState<'all' | DisbursementReason>('all');

  React.useEffect(() => {
    setReason(typeMeta.defaultReason);
  }, [group.id, typeMeta.defaultReason]);

  const filteredDisbursements = useMemo(() => {
    if (filterReason === 'all') return totals.disbursements;
    return totals.disbursements.filter((d) => d.reason === filterReason);
  }, [totals.disbursements, filterReason]);

  const formatExactDateTime = (iso: string) => {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const timePart = d.toLocaleTimeString(lang === 'ar' ? 'ar-LY' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} • ${timePart}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const cleanRecipient = sanitizePlainText(recipientName, 80).trim();
    const numericAmount = Number(amount);
    if (cleanRecipient.length < 2) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستفيد أو الجهة التي سُلّم إليها المبلغ.'
          : 'Please enter the recipient name.'
      );
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال مبلغ صرف صحيح أكبر من صفر.'
          : 'Please enter a valid amount greater than 0.'
      );
      return;
    }
    if (containsUnsafeMarkup(recipientName) || containsUnsafeMarkup(note)) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML.'
          : 'Blocked for security: HTML or script code is not allowed.'
      );
      return;
    }
    setError('');
    onAddDisbursement({
      recipientName: cleanRecipient,
      reason,
      amount: Math.round(numericAmount * 100) / 100,
      note: sanitizePlainText(note, 160).trim() || undefined,
    });
    setRecipientName('');
    setAmount('');
    setNote('');
    setShowForm(false);
  };

  const numEntered = Number(amount);
  const exceedsBalance =
    Number.isFinite(numEntered) && numEntered > 0 && numEntered > totals.netBalance;

  return (
    <section className="w-full max-w-full space-y-4 overflow-x-hidden">
      {/* Header Panel */}
      <div className="glass-panel rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${typeMeta.badgeClass}`}
              >
                <span>{typeMeta.emoji}</span>
                <span>{lang === 'ar' ? typeMeta.titleAr : typeMeta.titleEn}</span>
              </span>
              <span className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                {contributionMode === 'open'
                  ? lang === 'ar'
                    ? 'مساهمة مفتوحة (مرنة)'
                    : 'Open Contribution'
                  : lang === 'ar'
                  ? `مساهمة ثابتة (${hideSensitiveInfo ? '****' : formatLyd(group.shareAmount)} د.ل)`
                  : `Fixed (${hideSensitiveInfo ? '****' : formatLyd(group.shareAmount)} LYD)`}
              </span>
            </div>
            <h2 className="mt-2.5 text-lg font-bold text-white sm:text-xl">
              {lang === 'ar' ? 'سجل الصرف والمساعدات 📋' : 'Disbursements & Aid Ledger 📋'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'ar'
                ? 'مرئي بالكامل لجميع الأعضاء لتحقيق الشفافية — يُخصم كل مصروف تلقائياً من بطاقة الرصيد الزرقاء العلوية.'
                : 'Fully visible to all members for transparency — every payout auto-deducts from the top blue balance card.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleHideSensitiveInfo}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10"
              aria-label={hideSensitiveInfo ? dict.showBalance : dict.hideBalance}
            >
              {hideSensitiveInfo ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onShareStatement}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{dict.shareStatementWa}</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                !isProActive && proExpired
                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10'
              }`}
            >
              {!isProActive && proExpired ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{dict.exportPdf}</span>
              {!isProActive && <span className="shrink-0 text-[10px] opacity-80">⭐</span>}
            </button>
          </div>
        </div>

        {/* 3 Transparent Summary Cards */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-200/85">
              <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-300" />
              <span>{lang === 'ar' ? 'إجمالي المساهمات المؤكدة' : 'Total Contributions'}</span>
            </p>
            <p className="font-num mt-1 text-xl font-bold text-emerald-100">
              {hideSensitiveInfo ? '******' : `+${formatLyd(totals.collected)}`}{' '}
              <span className="text-xs font-normal">{dict.currency}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-rose-200/85">
              <ArrowUpRight className="h-3.5 w-3.5 text-rose-300" />
              <span>{lang === 'ar' ? 'إجمالي المصروف والمساعدات' : 'Total Disbursed'}</span>
            </p>
            <p className="font-num mt-1 text-xl font-bold text-rose-100">
              {hideSensitiveInfo ? '******' : `-${formatLyd(totals.disbursed)}`}{' '}
              <span className="text-xs font-normal">{dict.currency}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-blue-400/35 bg-blue-600/15 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-blue-100/85">
              <HandHeart className="h-3.5 w-3.5 text-[#F1D57A]" />
              <span>{lang === 'ar' ? 'الرصيد المتاح حالياً بالصندوق' : 'Available Net Balance'}</span>
            </p>
            <p className="font-num mt-1 text-xl font-bold text-white">
              {hideSensitiveInfo ? '******' : formatLyd(totals.netBalance)}{' '}
              <span className="text-xs font-normal text-[#F1D57A]">{dict.currency}</span>
            </p>
          </div>
        </div>

        {/* Admin Actions Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
          {isAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="royal-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {showForm
                    ? lang === 'ar'
                      ? 'إخفاء نموذج الصرف'
                      : 'Hide Form'
                    : lang === 'ar'
                    ? 'تسجيل صرف / مساعدة جديدة'
                    : 'Record New Disbursement'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenAddNoPhoneMember}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition ${
                  proExpired && !isProActive
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/10'
                }`}
              >
                {proExpired && !isProActive ? (
                  <Lock className="h-4 w-4 shrink-0" />
                ) : (
                  <UserPlus className="h-4 w-4 text-[#F1D57A]" />
                )}
                <span>{lang === 'ar' ? 'إضافة عضو بدون هاتف' : 'Add No-Phone Member'}</span>
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300">
              <Lock className="h-3.5 w-3.5 text-[#F1D57A]" />
              <span>
                {lang === 'ar'
                  ? 'مشاهدة كاملة لجميع الأعضاء — تسجيل الصرف والمساعدات محصور بالأمين فقط.'
                  : 'Full read visibility for all members — recording payouts is Admin only.'}
              </span>
            </span>
          )}
        </div>

        {/* Admin Record Disbursement Form */}
        {isAdmin && showForm && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-3.5 rounded-2xl border border-[#D4AF37]/35 bg-[#0B0F17]/90 p-4"
          >
            <h3 className="text-sm font-bold text-[#F1D57A]">
              {lang === 'ar' ? '📋 تسجيل عملية صرف / مساعدة جديدة' : '📋 Record New Aid / Disbursement'}
            </h3>

            {/* Reason Selector */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {lang === 'ar' ? 'سبب الصرف *' : 'Disbursement Reason *'}
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(['wedding', 'condolence', 'eid', 'other'] as DisbursementReason[]).map((rk) => {
                  const rm = getDisbursementReasonMeta(rk, lang);
                  const active = reason === rk;
                  return (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setReason(rk)}
                      className={`min-h-[40px] rounded-xl border px-2.5 text-xs font-bold transition ${
                        active
                          ? 'border-[#D4AF37]/75 bg-[#D4AF37]/20 text-[#F1D57A]'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      {rm.emoji} {rm.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {lang === 'ar' ? 'لمن سُلِّم المبلغ؟ (اسم المستفيد) *' : 'Recipient Name *'}
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => {
                    setRecipientName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={lang === 'ar' ? 'مثال: عائلة المرحوم / محمد علي' : 'e.g. Recipient full name'}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#121826] px-3.5 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {lang === 'ar' ? 'المبلغ المصروف (د.ل) *' : 'Amount Disbursed (LYD) *'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  min="1"
                  step="0.5"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="0"
                  className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#121826] px-3.5 text-sm font-bold text-white focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>
            </div>

            {/* Quick Member Picker */}
            {group.members.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">
                  {lang === 'ar' ? 'اختيار سريع من الأعضاء:' : 'Quick pick:'}
                </span>
                {group.members.slice(0, 8).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRecipientName(m.name)}
                    className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-blue-600/25 hover:text-white"
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'تفاصيل إضافية (مثال: مساهمة زواج / شراء أضحية / واجب عزاء)...'
                  : 'Optional note (details about this disbursement)...'
              }
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#121826] px-3.5 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
            />

            {exceedsBalance && (
              <p className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `تنبيه: هذا المبلغ يتجاوز الرصيد المتاح حالياً (${hideSensitiveInfo ? '****' : formatLyd(totals.netBalance)} د.ل). سيُسجَّل بكل شفافية أمام الجميع.`
                    : `Notice: Amount exceeds current balance (${hideSensitiveInfo ? '****' : formatLyd(totals.netBalance)} LYD).`}
                </span>
              </p>
            )}

            {error && (
              <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="min-h-[42px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-300 hover:bg-white/5"
              >
                {dict.cancel}
              </button>
              <button
                type="submit"
                className="royal-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {lang === 'ar'
                    ? 'تسجيل الصرف والخصم تلقائياً من الرصيد'
                    : 'Record & Deduct from Balance'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Reason Filter Chips */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: 'all', label: lang === 'ar' ? `الكل (${totals.disbursements.length})` : `All (${totals.disbursements.length})` },
            { key: 'wedding', label: lang === 'ar' ? '💍 فرح' : '💍 Wedding' },
            { key: 'condolence', label: lang === 'ar' ? '🤲 عزاء' : '🤲 Condolence' },
            { key: 'eid', label: lang === 'ar' ? '🐑 عيد' : '🐑 Eid' },
            { key: 'other', label: lang === 'ar' ? '📌 أخرى' : '📌 Other' },
          ] as const
        ).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilterReason(f.key)}
            className={`min-h-[34px] rounded-xl border px-3 text-xs font-semibold transition ${
              filterReason === f.key
                ? 'border-blue-400/55 bg-blue-600/25 text-white'
                : 'border-white/10 bg-[#121826]/80 text-slate-400 hover:text-slate-200'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Disbursements List */}
      <div className="space-y-2.5">
        {filteredDisbursements.length === 0 ? (
          <div className="glass-panel rounded-3xl p-8 text-center">
            <HandHeart className="mx-auto mb-2.5 h-8 w-8 text-slate-500" />
            <p className="text-sm font-semibold text-white">
              {lang === 'ar'
                ? 'لا توجد عمليات صرف أو مساعدات مسجّلة حتى الآن.'
                : 'No disbursements or aid recorded yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {lang === 'ar'
                ? 'أي مبلغ يصرفه الأمين سيظهر هنا تلقائياً مع اسم المستفيد والسبب والتاريخ والوقت ويُخصم من الرصيد.'
                : 'Every payout logged by the admin appears here with recipient, reason, and exact timestamp.'}
            </p>
          </div>
        ) : (
          filteredDisbursements.map((d) => {
            const rm = getDisbursementReasonMeta(d.reason, lang);
            return (
              <article
                key={d.id}
                className="w-full rounded-2xl border border-white/[0.08] bg-[#121826]/95 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-white">{d.recipientName}</h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${rm.badgeClass}`}
                      >
                        <span>{rm.emoji}</span>
                        <span>{rm.label}</span>
                      </span>
                    </div>
                    {d.note && <p className="mt-1.5 text-xs text-slate-300">{d.note}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="font-num inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-500" />
                        {formatExactDateTime(d.createdAt)}
                      </span>
                      <span>·</span>
                      <span>
                        {lang === 'ar' ? 'سُجّل بواسطة:' : 'By:'}{' '}
                        <strong className="text-blue-200">{d.recordedBy}</strong>
                      </span>
                    </p>
                  </div>
                  <span className="font-num shrink-0 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-sm font-bold text-rose-200">
                    {hideSensitiveInfo ? '******' : `-${formatLyd(d.amount)}`} {dict.currency}
                  </span>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Participating Members Contributions Overview */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-4 w-4 text-blue-300" />
          <h3 className="text-sm font-bold text-white">
            {lang === 'ar'
              ? `الأعضاء المساهمون (${group.members.length})`
              : `Participating Members (${group.members.length})`}
          </h3>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {group.members.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {m.name}
                  {m.region ? <span className="ms-1.5 text-[10px] text-slate-400">({m.region})</span> : null}
                </p>
                <p className="text-[11px] text-slate-400">
                  {m.paymentStatus === 'confirmed'
                    ? lang === 'ar'
                      ? '🟢 ساهم (مؤكد)'
                      : '🟢 Confirmed'
                    : m.paymentStatus === 'pending'
                    ? lang === 'ar'
                      ? '⏳ بانتظار المراجعة'
                      : '⏳ Pending'
                    : lang === 'ar'
                    ? '⚪ لم يُسجّل مساهمة بعد'
                    : '⚪ No contribution yet'}
                </p>
              </div>
              <span className="font-num shrink-0 font-bold text-emerald-200">
                {hideSensitiveInfo ? '****' : formatLyd(m.paidTotal)} {dict.currency}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
