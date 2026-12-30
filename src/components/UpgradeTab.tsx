import React, { useEffect, useState } from 'react';
import {
  Star,
  Check,
  Copy,
  Clock,
  Landmark,
  Smartphone,
  Wallet,
  KeyRound,
  Plus,
  Send,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { Language, PlanTier } from '../types';
import { PAYMENT_INFO, t } from '../i18n';
import { copyTextSafe, getCurrentMonthCode } from '../utils/storage';
import type { ProSubscriptionStatus, TrialStatus } from '../utils/security';

interface UpgradeTabProps {
  lang: Language;
  planTier: PlanTier;
  proStatus?: ProSubscriptionStatus;
  proExpiresAt?: number;
  trialStatus: TrialStatus;
  trialExpiresAt?: number;
  onActivateTrial48: () => Promise<boolean>;
  onActivateSmartCode: (code: string) => Promise<boolean>;
  onSendPaymentNoticeWa: () => void;
  onOpenCreateGroup: () => void;
  onOpenJoinGroup: () => void;
}

const CopyRow: React.FC<{
  label: string;
  value: string;
  lang: Language;
  mono?: boolean;
}> = ({ label, value, lang, mono = true }) => {
  const dict = t(lang);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextSafe(value);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="flex w-full max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0B0F17]/75 px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] text-slate-400">{label}</span>
        <span
          dir={mono ? 'ltr' : undefined}
          className={`block break-all text-sm font-semibold text-white sm:truncate ${mono ? 'font-num' : ''}`}
        >
          {value}
        </span>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
          copied
            ? 'bg-emerald-500/20 text-emerald-200'
            : 'border border-white/10 bg-white/[0.06] text-slate-200 hover:bg-white/10'
        }`}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? dict.copied : dict.copy}
      </button>
    </div>
  );
};

export const UpgradeTab: React.FC<UpgradeTabProps> = ({
  lang,
  planTier,
  proStatus = 'none',
  proExpiresAt,
  trialStatus,
  trialExpiresAt,
  onActivateTrial48,
  onActivateSmartCode,
  onSendPaymentNoticeWa,
  onOpenCreateGroup,
  onOpenJoinGroup,
}) => {
  const dict = t(lang);
  const [code, setCode] = useState('');
  const [codeMsg, setCodeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [activatingCode, setActivatingCode] = useState(false);
  const [activatingTrial, setActivatingTrial] = useState(false);
  const [remainingText, setRemainingText] = useState('');
  const [proCountdown, setProCountdown] = useState<{ days: number; hours: number; minutes: number }>({
    days: 30,
    hours: 0,
    minutes: 0,
  });

  const currentMonth = getCurrentMonthCode();

  useEffect(() => {
    if (planTier !== 'trial48' || !trialExpiresAt) return;
    const tick = () => {
      const diff = Math.max(0, trialExpiresAt - Date.now());
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      setRemainingText(`${h}h ${m}m`);
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [planTier, trialExpiresAt]);

  useEffect(() => {
    if (planTier !== 'pro' || !proExpiresAt) return;
    const tick = () => {
      const diff = Math.max(0, proExpiresAt - Date.now());
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      setProCountdown({ days, hours, minutes });
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [planTier, proExpiresAt]);

  const handleTrialClick = async () => {
    if (trialStatus !== 'unused' || activatingTrial) return;
    setActivatingTrial(true);
    try {
      await onActivateTrial48();
    } finally {
      setActivatingTrial(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || activatingCode) return;
    setActivatingCode(true);
    try {
      const ok = await onActivateSmartCode(code);
      if (ok) {
        setCodeMsg({
          ok: true,
          text:
            lang === 'ar'
              ? 'تم تفعيل الباقة الاحترافية الشهرية (30 يوماً) وحفظها بشكل مشفر ومرتبط برقم هاتفك! ⭐🔒'
              : 'Monthly Pro plan (30 days) activated & encrypted to your phone number! ⭐🔒',
        });
        setCode('');
      } else {
        setCodeMsg({
          ok: false,
          text:
            lang === 'ar'
              ? `الكود غير صحيح أو لا يطابق رقم هاتفك أو الشهر الحالي (${currentMonth}). تأكد من كتابته كما وصلك من الإدارة.`
              : `Invalid code for your phone number or current month (${currentMonth}). Check the code sent by support.`,
        });
      }
    } finally {
      setActivatingCode(false);
    }
  };

  const isProExpired = planTier === 'free' && proStatus === 'expired';

  return (
    <section className="w-full max-w-full space-y-5 overflow-x-hidden">
      {/* Group quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#121826]/90 p-4">
        <div>
          <h2 className="text-lg font-bold text-white sm:text-xl">⭐ {dict.upgradeTitle}</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {lang === 'ar'
              ? 'بدون إعلانات نهائياً • اشتراك شهري مرن (35 د.ل / شهرياً أو 6 USDT) مع حماية كاملة للأعضاء.'
              : 'Zero ads forever • Flexible monthly plan (35 LYD / month or 6 USDT) with full member protection.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenJoinGroup}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-100 hover:bg-white/10"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#D4AF37]" />
            {dict.joinGroup}
          </button>
          <button
            type="button"
            onClick={onOpenCreateGroup}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
              isProExpired
                ? 'border border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'royal-btn text-white'
            }`}
          >
            {isProExpired ? <Lock className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {dict.createGroup.replace('+ ', '')}
          </button>
        </div>
      </div>

      {/* Active Plan Countdown Banner */}
      {planTier !== 'free' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 py-3.5 text-sm text-[#F1D57A] sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2 font-semibold">
            <Star className="h-4 w-4 shrink-0 fill-[#F1D57A]" />
            {planTier === 'pro'
              ? lang === 'ar'
                ? 'الباقة الاحترافية الشهرية مفعّلة (صالحة لمدة 30 يوماً)'
                : 'Monthly Pro Plan Active (30-day validity)'
              : `${dict.trialActiveLabel} (${remainingText})`}
          </span>
          {planTier === 'pro' && proExpiresAt && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#0B0F17]/75 px-3 py-1.5 text-xs" dir="ltr">
              <Clock className="h-3.5 w-3.5 text-[#F1D57A]" />
              <span className="font-num font-bold text-white">
                {lang === 'ar'
                  ? `متبقٍ: ${proCountdown.days} يوم · ${String(proCountdown.hours).padStart(2, '0')}س ${String(proCountdown.minutes).padStart(2, '0')}د`
                  : `${proCountdown.days}d ${String(proCountdown.hours).padStart(2, '0')}h ${String(proCountdown.minutes).padStart(2, '0')}m left`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Expired Pro Member Protection Notice */}
      {isProExpired && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-950/45 p-4 text-xs leading-relaxed text-emerald-100">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <div className="space-y-1">
            <p className="font-bold text-emerald-200">
              {lang === 'ar'
                ? 'انتهى اشتراكك الشهري (30 يوماً) — أعضاؤك الحاليون محميون بالكامل 🛡️'
                : 'Your 30-day subscription expired — all existing members are fully protected 🛡️'}
            </p>
            <p className="text-emerald-100/85">
              {lang === 'ar'
                ? 'لا يُطرد أي عضو من جروباتك القائمة (حتى لو زاد عددهم عن 10)، وتبقى جميع الجمعيات مفتوحة لإكمال الدفعات والأدوار بشكل طبيعي. تم قفل "إضافة عضو جديد" و"إنشاء جمعية جديدة" و"تصدير PDF" فقط لحين التجديد.'
                : 'No member is ever removed from existing circles (even over 10 members). All circles remain open for payments and rotations. Only adding new members, creating new circles, and PDF export are locked until renewal.'}
            </p>
          </div>
        </div>
      )}

      {/* Smart Group-Funded Monthly Renewal Policy Callout */}
      <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/[0.08] p-4 text-xs leading-relaxed text-slate-200">
        <p className="font-bold text-[#F1D57A]">
          {lang === 'ar'
            ? '💰 تجديد اشتراك التطبيق الشهري (35 د.ل) على مستلم الجمعية'
            : '💰 Smart Renewal: Monthly Fee (35 LYD) on Payout Recipient'}
        </p>
        <p className="mt-1 text-slate-300">
          {lang === 'ar'
            ? 'يدفع الأمين تفعيل الباقة في الشهر الأول عند تأسيس الجروب فقط. وفي الأشهر التالية، عند ضغط الأمين على «تسليم الجمعية لصاحب الدور» يظهر تلقائياً خيار استقطاع 35 د.ل من مبلغ الجمعية المسلّم للفائز مع توضيح صافي المبلغ في سجل الصندوق بكل شفافية أمام جميع الأعضاء.'
            : 'The admin pays Month 1 activation at group founding only. From Month 2 onward, delivering a payout automatically offers deducting the 35 LYD renewal fee from the recipient with full net-amount transparency in the fund ledger.'}
        </p>
      </div>

      {/* Plans Comparison */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-white/[0.08] bg-[#121826]/90 p-5 sm:p-6">
          <h3 className="text-base font-bold text-white">{dict.freePlan}</h3>
          <p className="mt-1 font-num text-2xl font-bold text-slate-200">
            0 <span className="text-xs font-normal text-slate-400">{dict.currency}</span>
          </p>
          <ul className="mt-4 space-y-2.5 text-xs text-slate-300">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-slate-400" />
              {lang === 'ar' ? 'جمعية واحدة نشطة' : '1 active savings circle'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-slate-400" />
              {lang === 'ar' ? 'بحد أقصى 10 مشتركين في الجروب' : 'Up to 10 members per group'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-slate-400" />
              {lang === 'ar' ? 'حفظ الصوتيات لمدة 7 أيام' : '7-day voice note retention'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-slate-400" />
              {lang === 'ar' ? 'بدون أي إعلانات' : 'Completely ad-free'}
            </li>
          </ul>
        </div>

        <div className="relative rounded-3xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#16223C] to-[#101828] p-5 shadow-xl shadow-blue-950/50 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#F1D57A]">{dict.proPlan}</h3>
            <Star className="h-5 w-5 fill-[#D4AF37] text-[#D4AF37]" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-white sm:text-2xl">
            <span className="font-num">{PAYMENT_INFO.priceLyd}</span>{' '}
            <span className="text-sm font-medium text-[#F1D57A]">
              {lang === 'ar' ? 'د.ل / شهرياً' : 'LYD / month'}
            </span>
            <span className="mx-1.5 text-xs font-normal text-slate-400">
              {lang === 'ar' ? `(أو ${PAYMENT_INFO.priceUsdt} USDT)` : `(or ${PAYMENT_INFO.priceUsdt} USDT)`}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-emerald-300">
            {lang === 'ar'
              ? 'صلاحية 30 يوماً • حماية كاملة للأعضاء عند الانتهاء (لا يُطرد أي عضو)'
              : '30-day validity • Full member protection upon expiry (zero removals)'}
          </p>
          <ul className="mt-4 space-y-2.5 text-xs text-slate-200">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              {lang === 'ar' ? 'عدد غير محدود من الجمعيات' : 'Unlimited savings circles'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              {lang === 'ar' ? 'حتى 50 مشتركاً في كل جروب' : 'Up to 50 members per circle'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              {lang === 'ar' ? 'حفظ دائم للصوتيات وكشوف الحساب لجميع الأعضاء' : 'Permanent voice & statement archive for all members'}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[#F1D57A]" />
              {lang === 'ar' ? 'تصدير كشوف الحساب بصيغة PDF احترافية' : 'Export printable PDF statements'}
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              {lang === 'ar'
                ? 'عند الانتهاء تبقى الجمعيات القائمة مفتوحة لإكمال الدفعات والأدوار'
                : 'Existing circles remain open after expiry to complete turns'}
            </li>
          </ul>

          {planTier === 'pro' && proExpiresAt && (
            <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#0B0F17]/80 px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Clock className="h-4 w-4 text-[#F1D57A]" />
                {lang === 'ar' ? 'المدة المتبقية للاشتراك:' : 'Time remaining:'}
              </span>
              <span className="font-num font-bold text-[#F1D57A]">
                {lang === 'ar'
                  ? `${proCountdown.days} يوم (${proCountdown.hours} س)`
                  : `${proCountdown.days} days (${proCountdown.hours}h)`}
              </span>
            </div>
          )}

          {planTier !== 'pro' && (
            <div className="mt-5 space-y-2">
              {trialStatus === 'unused' ? (
                <button
                  type="button"
                  disabled={activatingTrial}
                  onClick={handleTrialClick}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-xs font-bold text-[#F1D57A] hover:bg-[#D4AF37]/25 transition disabled:opacity-60 sm:text-sm"
                >
                  <Clock className="h-4 w-4" />
                  {dict.activateTrial48}
                </button>
              ) : trialStatus === 'active' ? (
                <div className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200">
                  <Clock className="h-4 w-4" />
                  <span>
                    {lang === 'ar'
                      ? `التجربة المؤقتة فعّالة الآن (${remainingText})`
                      : `One-time trial active (${remainingText} left)`}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-slate-400"
                >
                  <Clock className="h-4 w-4" />
                  {lang === 'ar'
                    ? 'تم استخدام التجربة المؤقتة (48 ساعة) لهذا الرقم مسبقاً'
                    : 'One-time 48h trial already used for this phone number'}
                </button>
              )}
              <p className="text-center text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'التجربة المؤقتة متاحة مرة واحدة فقط لكل رقم هاتف، وبعد انتهائها يعود الحساب للباقة المجانية تلقائياً بدون حذف بياناتك.'
                  : 'Trial is limited to once per phone number and reverts safely to Free without deleting data.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 3 Payment Methods */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 1) Bank Transfer */}
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-300">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold">
                {lang === 'ar' ? '1) التحويل المصرفي المحلي' : '1) Local Bank Transfer'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? PAYMENT_INFO.bank.nameAr : PAYMENT_INFO.bank.nameEn}
              </p>
            </div>
          </div>
          <CopyRow
            lang={lang}
            mono={false}
            label={lang === 'ar' ? 'اسم المستفيد' : 'Beneficiary'}
            value={PAYMENT_INFO.bank.beneficiary}
          />
          <CopyRow
            lang={lang}
            label={lang === 'ar' ? 'رقم الحساب (LYD)' : 'Account Number (LYD)'}
            value={PAYMENT_INFO.bank.account}
          />
          <CopyRow
            lang={lang}
            label={lang === 'ar' ? 'آيبان الدينار (IBAN)' : 'IBAN (LYD)'}
            value={PAYMENT_INFO.bank.iban}
          />
        </div>

        {/* 2) Telecom Balance */}
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold">
                {lang === 'ar' ? '2) تحويل رصيد أو كروت شحن' : '2) Telecom Credit / Scratch Cards'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'ليبيانا أو المدار' : 'Libyana or Almadar'}
              </p>
            </div>
          </div>
          <CopyRow
            lang={lang}
            label={lang === 'ar' ? 'ليبيانا' : 'Libyana'}
            value={PAYMENT_INFO.telecom.libyana}
          />
          <CopyRow
            lang={lang}
            label={lang === 'ar' ? 'المدار' : 'Almadar'}
            value={PAYMENT_INFO.telecom.almadar}
          />
        </div>

        {/* 3) Binance Pay */}
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#F1D57A]">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold">
                {lang === 'ar' ? '3) الدفع الرقمي عبر باينانس' : '3) Binance Pay (Digital)'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {PAYMENT_INFO.priceUsdt} USDT / {lang === 'ar' ? 'شهرياً' : 'month'} · Binance Pay ID
              </p>
            </div>
          </div>
          <CopyRow
            lang={lang}
            label="Binance Pay ID"
            value={PAYMENT_INFO.binancePayId}
          />
          <button
            type="button"
            onClick={onSendPaymentNoticeWa}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition"
          >
            <Send className="h-3.5 w-3.5" />
            {dict.sendReceiptWaBtn}
          </button>
        </div>
      </div>

      {/* Monthly Smart Activation Code */}
      <form
        onSubmit={handleCodeSubmit}
        className="glass-panel rounded-3xl p-5 sm:p-6"
      >
        <h3 className="text-sm font-bold text-white">{dict.smartCodeLabel}</h3>
        <p className="mt-1 text-xs text-slate-400">
          {lang === 'ar'
            ? `بعد تحويل قيمة الاشتراك الشهري (35 د.ل أو 6 USDT)، يصلك كود التفعيل المرتبط برقمك والشهر الحالي (${currentMonth}) عبر واتساب أو SMS بصيغة PRO-XXXX-${currentMonth}.`
            : `After payment (35 LYD or 6 USDT), you receive your monthly code tied to your phone and current month (${currentMonth}) in format PRO-XXXX-${currentMonth}.`}
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            dir="ltr"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={`PRO-XXXX-${currentMonth}`}
            className="font-num min-h-[46px] w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0F17] px-4 text-sm text-white uppercase placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="submit"
            disabled={activatingCode || !code.trim()}
            className="royal-btn min-h-[46px] w-full rounded-xl px-6 text-sm font-semibold text-white whitespace-nowrap disabled:opacity-60 sm:w-auto"
          >
            {planTier === 'pro'
              ? lang === 'ar'
                ? 'تجديد 30 يوماً'
                : 'Renew 30 Days'
              : dict.activateCodeBtn}
          </button>
        </div>
        {codeMsg && (
          <p
            className={`mt-2.5 text-xs font-medium ${
              codeMsg.ok ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {codeMsg.text}
          </p>
        )}
      </form>
    </section>
  );
};
