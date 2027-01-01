import React, { useRef, useState } from 'react';
import {
  Users,
  Layers,
  Star,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Send,
  ShieldCheck,
  KeyRound,
  X,
  AlertTriangle,
  Ban,
  Clock,
  Flag,
  Unlock,
  Radio,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  GroupData,
  Language,
  RegisteredUserRecord,
  SanctionRecord,
  SanctionType,
  UpgradeRequestRecord,
  ViolationReport,
} from '../types';
import {
  copyTextSafe,
  formatLibyanPhoneDisplay,
  generatePhoneActivationCode,
  getCurrentMonthCode,
  isDeveloperPhone,
  loadSmsGatewayConfig,
  normalizeLibyanPhone,
  openWhatsApp,
  saveSmsGatewayConfig,
  type SmsGatewayConfig,
} from '../utils/storage';
import { containsUnsafeMarkup, sanitizePlainText } from '../utils/security';

interface DeveloperDashboardProps {
  lang: Language;
  registeredUsers: RegisteredUserRecord[];
  groups: GroupData[];
  upgradeRequests: UpgradeRequestRecord[];
  sanctions: SanctionRecord[];
  violationReports: ViolationReport[];
  onApproveRequest: (requestId: string) => string;
  onRejectRequest: (requestId: string) => void;
  onIssueSanction: (payload: {
    phone: string;
    userName?: string;
    type: SanctionType;
    reason: string;
    durationHours?: number | null;
  }) => void;
  onLiftSanction: (phone: string) => void;
  onUpdateReportStatus: (reportId: string, status: 'resolved' | 'dismissed') => void;
  onClose: () => void;
}

export const DeveloperDashboard: React.FC<DeveloperDashboardProps> = ({
  lang,
  registeredUsers,
  groups,
  upgradeRequests,
  sanctions,
  violationReports,
  onApproveRequest,
  onRejectRequest,
  onIssueSanction,
  onLiftSanction,
  onUpdateReportStatus,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [genPhone, setGenPhone] = useState('');
  const [genCode, setGenCode] = useState('');
  const [genError, setGenError] = useState('');
  const [genCopied, setGenCopied] = useState(false);
  const currentMonthCode = getCurrentMonthCode();

  // Optional SMS API Gateway state
  const [smsConfig, setSmsConfig] = useState<SmsGatewayConfig>(() => loadSmsGatewayConfig());
  const [showSmsKey, setShowSmsKey] = useState(false);
  const [smsSavedMsg, setSmsSavedMsg] = useState('');

  // Moderation & Sanctions state
  const [modPhone, setModPhone] = useState('');
  const [modName, setModName] = useState('');
  const [modType, setModType] = useState<SanctionType>('warning');
  const [modDurationHours, setModDurationHours] = useState<number>(24);
  const [modReason, setModReason] = useState('');
  const [modError, setModError] = useState('');
  const [reportFilter, setReportFilter] = useState<'open' | 'all'>('open');
  const modSectionRef = useRef<HTMLElement | null>(null);
  const isAuthorizedDev = (() => {
    try {
      const keys = Object.keys(localStorage);
      for (const k of keys) {
        const val = localStorage.getItem(k) || '';
        if (val.includes('920825404')) return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  if (!isAuthorizedDev) {
    return null;
  }
  
  // Deduplicate registered users by normalized phone plus any distinct group members
  const userMap = new Map<string, RegisteredUserRecord>();
  registeredUsers.forEach((u) => {
    const key = normalizeLibyanPhone(u.phone);
    userMap.set(key, u);
  });
  groups.forEach((g) => {
    g.members.forEach((m) => {
      const key = normalizeLibyanPhone(m.phone);
      if (key && !userMap.has(key)) {
        userMap.set(key, {
          id: m.id,
          name: m.name,
          phone: key,
          joinedAt: g.createdAt,
          lastSeenAt: g.createdAt,
          planTier: 'free',
        });
      }
    });
  });

  const allUsers = Array.from(userMap.values());
  const proCount = allUsers.filter((u) => u.planTier === 'pro').length;
  const trialCount = allUsers.filter((u) => u.planTier === 'trial48').length;
  const upgradedTotal = proCount + trialCount;
  const pendingRequests = upgradeRequests.filter((r) => r.status === 'pending');
  const filteredRequests =
    filter === 'all' ? upgradeRequests : upgradeRequests.filter((r) => r.status === filter);
  const totalSeats = groups.reduce((sum, g) => sum + g.members.length, 0);

  const handleGenerateCode = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = genPhone.replace(/\D/g, '');
    if (digits.length < 4) {
      setGenError(
        lang === 'ar'
          ? 'أدخل رقم هاتف العميل (4 أرقام على الأقل).'
          : 'Enter customer phone number (at least 4 digits).'
      );
      setGenCode('');
      return;
    }
    setGenError('');
    setGenCode(generatePhoneActivationCode(digits, currentMonthCode));
    setGenCopied(false);
  };

  const handleSaveSmsGateway = (e: React.FormEvent) => {
    e.preventDefault();
    saveSmsGatewayConfig(smsConfig);
    setSmsSavedMsg(
      lang === 'ar'
        ? smsConfig.enabled && smsConfig.apiUrl.trim()
          ? 'تم حفظ إعدادات بوابة SMS API بنجاح ✅'
          : 'تم الحفظ — يعمل التطبيق حالياً بوضع التشغيل الفوري المجاني (إشعار علوي) ✅'
        : smsConfig.enabled && smsConfig.apiUrl.trim()
        ? 'SMS API Gateway settings saved ✅'
        : 'Saved — running in Free Instant Mode (top notification) ✅'
    );
    window.setTimeout(() => setSmsSavedMsg(''), 3500);
  };

  const handleCopyGenerated = async () => {
    if (!genCode) return;
    const ok = await copyTextSafe(genCode);
    if (ok) {
      setGenCopied(true);
      setTimeout(() => setGenCopied(false), 1800);
    }
  };

  const methodLabel = (method: UpgradeRequestRecord['method']) => {
    if (lang === 'ar') {
      if (method === 'bank') return 'تحويل مصرفي (لي باي)';
      if (method === 'telecom') return 'رصيد / كروت شحن';
      if (method === 'binance') return 'Binance Pay';
      return 'تجربة فورية (48 ساعة)';
    }
    if (method === 'bank') return 'Bank Transfer (LyPay)';
    if (method === 'telecom') return 'Telecom Credit';
    if (method === 'binance') return 'Binance Pay';
    return '48h Instant Trial';
  };

  const handleCopyCode = async (reqId: string, code: string) => {
    const ok = await copyTextSafe(code);
    if (ok) {
      setCopiedId(reqId);
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const handleSendCodeWhatsApp = (req: UpgradeRequestRecord) => {
    if (!req.smartCodeIssued) return;
    const text = `مرحباً ${req.userName}، تم اعتماد اشتراكك الشهري (30 يوماً) في تطبيق جمعيّتي | Jamiyati ⭐\nكود التفعيل الخاص بك لشهر (${currentMonthCode}):\n${req.smartCodeIssued}`;
    openWhatsApp(`218${normalizeLibyanPhone(req.userPhone)}`, text);
  };

  const sanctionsByPhone = new Map<string, SanctionRecord>();
  sanctions.forEach((s) => {
    const key = normalizeLibyanPhone(s.phone);
    if (!key) return;
    if (s.type === 'suspended' && s.expiresAt && s.expiresAt <= Date.now()) return;
    sanctionsByPhone.set(key, s);
  });

  const activeSanctions = Array.from(sanctionsByPhone.values());
  const openReports = violationReports.filter((r) => r.status === 'open');
  const visibleReports = reportFilter === 'open' ? openReports : violationReports;

  const prefillSanction = (phone: string, name?: string, type: SanctionType = 'warning', reasonHint?: string) => {
    const norm = normalizeLibyanPhone(phone);
    if (isDeveloperPhone(norm)) return;
    setModPhone(norm);
    if (name) setModName(name);
    setModType(type);
    if (reasonHint) setModReason(reasonHint);
    setModError('');
    modSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmitSanction = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeLibyanPhone(modPhone);
    if (!norm || norm.replace(/\D/g, '').length < 7) {
      setModError(
        lang === 'ar'
          ? 'أدخل رقم هاتف ليبي صحيح للمخالف.'
          : 'Enter a valid Libyan phone number.'
      );
      return;
    }
    if (isDeveloperPhone(norm)) {
      setModError(
        lang === 'ar'
          ? 'لا يمكن معاقبة أو حظر رقم المطور الأساسي.'
          : 'Cannot sanction the primary developer phone.'
      );
      return;
    }
    if (containsUnsafeMarkup(modReason) || containsUnsafeMarkup(modName)) {
      setModError(
        lang === 'ar'
          ? 'النص يحتوي على رموز غير مسموح بها.'
          : 'Text contains disallowed characters.'
      );
      return;
    }
    const cleanReason = sanitizePlainText(modReason, 280);
    if (cleanReason.length < 3) {
      setModError(
        lang === 'ar'
          ? 'اكتب سبب المخالفة بوضوح (3 أحرف على الأقل).'
          : 'Enter a clear violation reason (at least 3 characters).'
      );
      return;
    }
    setModError('');
    onIssueSanction({
      phone: norm,
      userName: sanitizePlainText(modName, 80) || undefined,
      type: modType,
      reason: cleanReason,
      durationHours: modType === 'suspended' ? modDurationHours : null,
    });
    setModPhone('');
    setModName('');
    setModReason('');
  };

  const sanctionTypeLabel = (type: SanctionType) => {
    if (lang === 'ar') {
      if (type === 'banned') return 'حظر دائم';
      if (type === 'suspended') return 'إيقاف مؤقت';
      return 'إنذار رسمي';
    }
    if (type === 'banned') return 'Permanent Ban';
    if (type === 'suspended') return 'Suspended';
    return 'Warning';
  };

  const sanctionBadgeClass = (type: SanctionType) => {
    if (type === 'banned') return 'border-red-500/40 bg-red-500/15 text-red-200';
    if (type === 'suspended') return 'border-orange-500/40 bg-orange-500/15 text-orange-200';
    return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
  };

  const handleSendSanctionNoticeWa = (s: SanctionRecord) => {
    const cleanPhone = normalizeLibyanPhone(s.phone);
    const title =
      s.type === 'banned'
        ? 'إشعار حظر دائم من تطبيق جمعيّتي'
        : s.type === 'suspended'
        ? `إشعار إيقاف مؤقت حتى ${s.expiresAt ? new Date(s.expiresAt).toLocaleString('ar-LY') : ''}`
        : 'إنذار رسمي من إدارة تطبيق جمعيّتي';
    const text = `⚠️ ${title}\nالرقم: +218 ${cleanPhone}${s.userName ? `\nالاسم: ${s.userName}` : ''}\nالسبب: ${s.reason}\n\nإذا كنت تعتقد أن الإجراء تم بالخطأ يرجى الرد على هذه الرسالة لتقديم اعتراض.`;
    openWhatsApp(`218${cleanPhone}`, text);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#D4AF37]/35 shadow-2xl shadow-blue-950/60"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-gradient-to-r from-[#141F36] via-[#101828] to-[#1A1A14] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F1D57A]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-white sm:text-lg">
                {lang === 'ar'
                  ? 'لوحة تحكم المطور السرية'
                  : 'Secret Developer Dashboard'}
              </h2>
              <p className="text-[11px] text-[#F1D57A]">
                {lang === 'ar'
                  ? 'مصرح بها حصرياً للرقم +218 920825404'
                  : 'Restricted exclusively to +218 920825404'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          {/* 3 Primary KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-blue-400/25 bg-blue-600/10 p-4">
              <div className="flex items-center justify-between text-xs text-blue-200">
                <span>
                  {lang === 'ar' ? 'إجمالي المستخدمين المسجلين' : 'Total Registered Users'}
                </span>
                <Users className="h-4 w-4 text-blue-300" />
              </div>
              <p className="font-num mt-2 text-3xl font-bold text-white">
                {allUsers.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {lang === 'ar'
                  ? `${totalSeats} مقعداً عبر جميع الجروبات`
                  : `${totalSeats} total member seats`}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
              <div className="flex items-center justify-between text-xs text-emerald-200">
                <span>
                  {lang === 'ar' ? 'عدد الجمعيات النشطة' : 'Active Circles'}
                </span>
                <Layers className="h-4 w-4 text-emerald-300" />
              </div>
              <p className="font-num mt-2 text-3xl font-bold text-white">
                {groups.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'جميعها فعّالة ومنظمة'
                  : 'All active and synced locally'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 p-4">
              <div className="flex items-center justify-between text-xs text-[#F1D57A]">
                <span>
                  {lang === 'ar'
                    ? 'الحسابات المرقاة (احترافية / 48 ساعة)'
                    : 'Upgraded Accounts (Pro / 48h)'}
                </span>
                <Star className="h-4 w-4 fill-[#D4AF37] text-[#D4AF37]" />
              </div>
              <p className="font-num mt-2 text-3xl font-bold text-white">
                {upgradedTotal}
              </p>
              <p className="mt-1 text-[11px] text-[#F1D57A]/85">
                {lang === 'ar'
                  ? `دائم: ${proCount} · مؤقت 48 ساعة: ${trialCount} · طلبات معلّقة: ${pendingRequests.length}`
                  : `Pro: ${proCount} · 48h Trial: ${trialCount} · Pending: ${pendingRequests.length}`}
              </p>
            </div>
          </div>

          {/* Offline Instant Smart Code Generator */}
          <section className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#172033] to-[#111827] p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#F1D57A]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white sm:text-base">
                  {lang === 'ar'
                    ? `🔑 مولّد أكواد التفعيل الشهري (الشهر الحالي: ${currentMonthCode})`
                    : `🔑 Monthly Activation Code Generator (Month: ${currentMonthCode})`}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {lang === 'ar'
                    ? `الصيغة المعتمدة (صالحة لمدة 30 يوماً): PRO-[آخر 4 أرقام معكوسة]-[${currentMonthCode}]`
                    : `Format (valid for 30 days): PRO-[last 4 reversed]-[${currentMonthCode}]`}
                </p>
              </div>
            </div>

            <form onSubmit={handleGenerateCode} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="tel"
                dir="ltr"
                inputMode="numeric"
                value={genPhone}
                onChange={(e) => setGenPhone(e.target.value)}
                placeholder={lang === 'ar' ? '092 082 5404' : '092 082 5404'}
                className="font-num min-h-[46px] flex-1 rounded-xl border border-white/15 bg-[#0B0F17] px-4 text-sm text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                className="royal-btn min-h-[46px] rounded-xl px-6 text-sm font-bold text-white whitespace-nowrap shrink-0"
              >
                {lang === 'ar' ? 'توليد الكود' : 'Generate Code'}
              </button>
            </form>

            {genError && (
              <p className="mt-2.5 text-xs font-medium text-red-300">{genError}</p>
            )}

            {genCode && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/45 bg-[#0B0F17]/90 px-4 py-3">
                <div>
                  <span className="block text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? `الكود الصحيح لشهر (${currentMonthCode}) — صالح 30 يوماً:`
                      : `Matching code for month (${currentMonthCode}) — valid 30 days:`}
                  </span>
                  <span dir="ltr" className="font-num text-xl font-bold tracking-wider text-[#F1D57A] sm:text-2xl">
                    {genCode}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyGenerated}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                      genCopied
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'border border-white/15 bg-white/[0.08] text-white hover:bg-white/15'
                    }`}
                  >
                    {genCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {genCopied
                      ? lang === 'ar'
                        ? 'تم النسخ ✅'
                        : 'Copied ✅'
                      : lang === 'ar'
                      ? 'نسخ الكود 📋'
                      : 'Copy Code 📋'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const clean = normalizeLibyanPhone(genPhone);
                      const msg = `مرحباً، كود تفعيل الاشتراك الشهري (30 يوماً - 35 د.ل / 6 USDT) في تطبيق جمعيّتي | Jamiyati لشهر (${currentMonthCode}) هو:\n${genCode}`;
                      openWhatsApp(`218${clean}`, msg);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {lang === 'ar' ? 'إرسال واتساب' : 'WhatsApp'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Optional Future SMS API Gateway Settings (OTP Verification) */}
          <section className="rounded-2xl border border-sky-400/35 bg-gradient-to-br from-[#102033] to-[#111827] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                  <Radio className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white sm:text-base">
                    {lang === 'ar'
                      ? '📡 بوابة SMS API للتحقق برمز OTP (اختياري مستقبلاً)'
                      : '📡 SMS API Gateway for OTP Verification (Future)'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {lang === 'ar'
                      ? 'يعمل التطبيق حالياً بوضع التشغيل الفوري المجاني (يعرض رمز التحقق في إشعار علوي). عند التعاقد مع مزود SMS أدخل بيانات الربط هنا.'
                      : 'Currently running in Free Instant Mode (displays OTP in a top banner). Configure your SMS provider here when ready.'}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  smsConfig.enabled && smsConfig.apiUrl.trim()
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                }`}
              >
                {smsConfig.enabled && smsConfig.apiUrl.trim()
                  ? lang === 'ar'
                    ? 'مرتبط ببوابة خارجية'
                    : 'External Gateway'
                  : lang === 'ar'
                  ? 'الوضع الفوري المجاني'
                  : 'Free Instant Mode'}
              </span>
            </div>

            <form onSubmit={handleSaveSmsGateway} className="mt-4 space-y-3">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0F17]/70 px-3.5 py-2.5 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={smsConfig.enabled}
                  onChange={(e) => setSmsConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-sky-500"
                />
                <span>
                  {lang === 'ar'
                    ? 'تفعيل الإرسال عبر بوابة SMS API خارجية بدلاً من الإشعار الفوري'
                    : 'Enable external SMS API gateway instead of instant top notification'}
                </span>
              </label>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="url"
                  dir="ltr"
                  value={smsConfig.apiUrl}
                  onChange={(e) => setSmsConfig((prev) => ({ ...prev, apiUrl: e.target.value }))}
                  placeholder="https://api.sms-provider.ly/v1/send"
                  className="font-num min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={smsConfig.senderId}
                  onChange={(e) => setSmsConfig((prev) => ({ ...prev, senderId: e.target.value }))}
                  placeholder="Sender ID (e.g. Jamiyati)"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="relative flex items-center">
                <input
                  type={showSmsKey ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="off"
                  value={smsConfig.apiKey}
                  onChange={(e) => setSmsConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={
                    lang === 'ar'
                      ? 'SMS API Key / Bearer Token (مستقبلاً)'
                      : 'SMS API Key / Bearer Token (future)'
                  }
                  className="font-num min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0B0F17] px-3.5 pe-10 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSmsKey((v) => !v)}
                  className="absolute end-2.5 rounded-lg p-1 text-slate-400 hover:text-white"
                  aria-label={showSmsKey ? 'Hide key' : 'Show key'}
                >
                  {showSmsKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-5 text-xs font-bold text-white hover:bg-sky-500 transition"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {lang === 'ar' ? 'حفظ إعدادات SMS API' : 'Save SMS API Settings'}
                </button>
                {smsSavedMsg && <p className="text-xs font-medium text-emerald-300">{smsSavedMsg}</p>}
              </div>
            </form>
          </section>

          {/* Upgrade Requests Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white sm:text-base">
                {lang === 'ar' ? 'قائمة طلبات الترقية' : 'Upgrade Requests List'}
              </h3>
              <div className="inline-flex rounded-xl bg-black/30 p-1 text-[11px]">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((k) => {
                  const label =
                    lang === 'ar'
                      ? k === 'all'
                        ? 'الكل'
                        : k === 'pending'
                        ? 'قيد الانتظار'
                        : k === 'approved'
                        ? 'معتمد'
                        : 'مرفوض'
                      : k.charAt(0).toUpperCase() + k.slice(1);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFilter(k)}
                      className={`rounded-lg px-2.5 py-1 font-medium transition ${
                        filter === k ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F17]/60 p-6 text-center text-xs text-slate-400">
                {lang === 'ar' ? 'لا توجد طلبات ترقية مطابقة حالياً.' : 'No matching upgrade requests.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRequests.map((req) => (
                  <article
                    key={req.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0F1522] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                          <span>{req.userName}</span>
                          <span className="text-xs font-normal text-slate-400">·</span>
                          <span className="font-num text-xs font-medium text-blue-300" dir="ltr">
                            {formatLibyanPhoneDisplay(req.userPhone)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span>{methodLabel(req.method)}</span>
                          <span>·</span>
                          <span className="text-[#F1D57A]">{req.amountLabel}</span>
                          <span>·</span>
                          <span className="font-num">
                            {new Date(req.requestedAt).toLocaleString(lang === 'ar' ? 'ar-LY' : 'en-US')}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-semibold ${
                          req.status === 'approved'
                            ? 'text-emerald-300'
                            : req.status === 'rejected'
                            ? 'text-red-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {req.status === 'approved'
                          ? lang === 'ar'
                            ? 'تم الاعتماد ✅'
                            : 'Approved'
                          : req.status === 'rejected'
                          ? lang === 'ar'
                            ? 'مرفوض'
                            : 'Rejected'
                          : lang === 'ar'
                          ? 'بانتظار التأكيد'
                          : 'Pending'}
                      </span>
                    </div>

                    {req.status === 'pending' && (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
                        <button
                          type="button"
                          onClick={() => onApproveRequest(req.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {lang === 'ar'
                            ? 'اعتماد وتوليد كود ذكي'
                            : 'Approve & Issue Code'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectRequest(req.id)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-200 hover:bg-red-500/20 transition"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {lang === 'ar' ? 'رفض' : 'Reject'}
                        </button>
                      </div>
                    )}

                    {req.status === 'approved' && req.smartCodeIssued && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5">
                        <span className="font-num text-xs font-bold text-[#F1D57A]">
                          {req.smartCodeIssued}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(req.id, req.smartCodeIssued!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-black/25 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-black/40"
                          >
                            {copiedId === req.id ? (
                              <Check className="h-3 w-3 text-emerald-300" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedId === req.id
                              ? lang === 'ar'
                                ? 'تم النسخ'
                                : 'Copied'
                              : lang === 'ar'
                              ? 'نسخ'
                              : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendCodeWhatsApp(req)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/85 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <Send className="h-3 w-3" />
                            {lang === 'ar' ? 'إرسال واتساب' : 'Send WhatsApp'}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Moderation & Sanctions Center */}
          <section
            ref={modSectionRef}
            className="space-y-4 rounded-2xl border border-red-500/30 bg-gradient-to-br from-[#1C1420] to-[#111827] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300">
                  <Ban className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white sm:text-base">
                    {lang === 'ar'
                      ? '⚖️ مركز البلاغات والعقوبات (إدارة المخالفين)'
                      : '⚖️ Moderation & Sanctions Center'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {lang === 'ar'
                      ? 'وجّه إنذاراً رسمياً، أوقف حساباً مؤقتاً، أو احظره نهائياً. تُطبّق العقوبة سحابياً لكل مستخدم مرتبط بـ Google.'
                      : 'Issue warnings, temporary suspensions, or permanent bans. Enforced in cloud for Google-verified users.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                <span className="rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1 text-red-200">
                  {lang === 'ar' ? `عقوبات نشطة: ${activeSanctions.length}` : `Active: ${activeSanctions.length}`}
                </span>
                <span className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                  {lang === 'ar' ? `بلاغات مفتوحة: ${openReports.length}` : `Open Reports: ${openReports.length}`}
                </span>
              </div>
            </div>

            {/* Issue Sanction Form */}
            <form onSubmit={handleSubmitSanction} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0B0F17]/75 p-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="tel"
                  dir="ltr"
                  inputMode="numeric"
                  value={modPhone}
                  onChange={(e) => setModPhone(e.target.value)}
                  placeholder={lang === 'ar' ? 'رقم هاتف المخالف (مثال: 912345678)' : 'Violator phone (e.g. 912345678)'}
                  className="font-num min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0F1522] px-3.5 text-xs text-white placeholder-slate-500 focus:border-red-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={modName}
                  onChange={(e) => setModName(e.target.value)}
                  maxLength={80}
                  placeholder={lang === 'ar' ? 'اسم المستخدم (اختياري)' : 'User name (optional)'}
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#0F1522] px-3.5 text-xs text-white placeholder-slate-500 focus:border-red-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([
                  { key: 'warning', labelAr: 'إنذار رسمي', labelEn: 'Warning', icon: AlertTriangle, activeCls: 'border-amber-400/60 bg-amber-500/20 text-amber-100' },
                  { key: 'suspended', labelAr: 'إيقاف مؤقت', labelEn: 'Suspend', icon: Clock, activeCls: 'border-orange-400/60 bg-orange-500/20 text-orange-100' },
                  { key: 'banned', labelAr: 'حظر دائم', labelEn: 'Ban', icon: Ban, activeCls: 'border-red-400/60 bg-red-500/20 text-red-100' },
                ] as const).map((opt) => {
                  const Icon = opt.icon;
                  const active = modType === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setModType(opt.key)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                        active ? opt.activeCls : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {lang === 'ar' ? opt.labelAr : opt.labelEn}
                    </button>
                  );
                })}
              </div>

              {modType === 'suspended' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-400">{lang === 'ar' ? 'مدة الإيقاف:' : 'Duration:'}</span>
                  {[
                    { h: 24, ar: '24 ساعة', en: '24h' },
                    { h: 168, ar: '7 أيام', en: '7 days' },
                    { h: 720, ar: '30 يوماً', en: '30 days' },
                  ].map((d) => (
                    <button
                      key={d.h}
                      type="button"
                      onClick={() => setModDurationHours(d.h)}
                      className={`rounded-lg border px-2.5 py-1 font-medium transition ${
                        modDurationHours === d.h
                          ? 'border-orange-400/60 bg-orange-500/20 text-orange-100'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      {lang === 'ar' ? d.ar : d.en}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={modReason}
                onChange={(e) => setModReason(e.target.value)}
                maxLength={280}
                placeholder={
                  lang === 'ar'
                    ? 'اكتب سبب العقوبة أو المخالفة (سيظهر للمستخدم عند فتح التطبيق)...'
                    : 'Reason for sanction (shown to the user)...'
                }
                className="w-full rounded-xl border border-white/15 bg-[#0F1522] p-3 text-xs text-white placeholder-slate-500 focus:border-red-400 focus:outline-none"
              />

              {modError && <p className="text-xs font-medium text-red-300">{modError}</p>}

              <button
                type="submit"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500 transition sm:w-auto"
              >
                <Ban className="h-4 w-4" />
                {lang === 'ar' ? 'تنفيذ العقوبة الآن' : 'Issue Sanction'}
              </button>
            </form>

            {/* Active Sanctions List */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-200">
                {lang === 'ar' ? `العقوبات النشطة (${activeSanctions.length})` : `Active Sanctions (${activeSanctions.length})`}
              </h4>
              {activeSanctions.length === 0 ? (
                <p className="rounded-xl border border-white/[0.06] bg-[#0B0F17]/60 px-4 py-3 text-xs text-slate-400">
                  {lang === 'ar' ? 'لا توجد عقوبات نشطة حالياً.' : 'No active sanctions right now.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {activeSanctions.map((s) => (
                    <div
                      key={s.phone}
                      className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] bg-[#0F1522] p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            {s.userName || (lang === 'ar' ? 'مستخدم' : 'User')}
                          </span>
                          <span dir="ltr" className="font-num text-[11px] text-blue-300">
                            {formatLibyanPhoneDisplay(s.phone)}
                          </span>
                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${sanctionBadgeClass(s.type)}`}>
                            {sanctionTypeLabel(s.type)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 break-words">{s.reason}</p>
                        <p className="text-[10px] text-slate-500">
                          {s.type === 'suspended' && s.expiresAt
                            ? lang === 'ar'
                              ? `ينتهي الإيقاف: ${new Date(s.expiresAt).toLocaleString('ar-LY')}`
                              : `Expires: ${new Date(s.expiresAt).toLocaleString('en-US')}`
                            : s.type === 'banned'
                            ? lang === 'ar'
                              ? 'حظر دائم حتى الرفع اليدوي'
                              : 'Permanent until lifted'
                            : lang === 'ar'
                            ? `صدر في: ${new Date(s.issuedAt).toLocaleDateString('ar-LY')}`
                            : `Issued: ${new Date(s.issuedAt).toLocaleDateString('en-US')}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSendSanctionNoticeWa(s)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600/85 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500 transition"
                        >
                          <Send className="h-3 w-3" />
                          {lang === 'ar' ? 'إشعار واتساب' : 'WhatsApp'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onLiftSanction(s.phone)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-semibold text-slate-100 hover:bg-white/15 transition"
                        >
                          <Unlock className="h-3 w-3" />
                          {lang === 'ar' ? 'رفع العقوبة' : 'Lift'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Violation Reports Inbox */}
            <div className="space-y-2 border-t border-white/[0.08] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Flag className="h-3.5 w-3.5 text-amber-300" />
                  {lang === 'ar' ? `بلاغات المخالفات الواردة (${openReports.length})` : `Violation Reports (${openReports.length})`}
                </h4>
                <div className="inline-flex rounded-lg bg-black/30 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setReportFilter('open')}
                    className={`rounded-md px-2 py-1 font-medium transition ${
                      reportFilter === 'open' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'مفتوحة' : 'Open'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFilter('all')}
                    className={`rounded-md px-2 py-1 font-medium transition ${
                      reportFilter === 'all' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lang === 'ar' ? 'الكل' : 'All'}
                  </button>
                </div>
              </div>

              {visibleReports.length === 0 ? (
                <p className="rounded-xl border border-white/[0.06] bg-[#0B0F17]/60 px-4 py-3 text-xs text-slate-400">
                  {lang === 'ar' ? 'لا توجد بلاغات مخالفة حالياً.' : 'No violation reports found.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {visibleReports.map((rep) => (
                    <article
                      key={rep.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0F1522] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 text-[11px]">
                          <p className="font-bold text-white">
                            {rep.targetName
                              ? lang === 'ar'
                                ? `بلاغ ضد: ${rep.targetName}`
                                : `Against: ${rep.targetName}`
                              : lang === 'ar'
                              ? `بلاغ في: ${rep.groupName || 'جمعية'}`
                              : `Report in: ${rep.groupName || 'Circle'}`}
                          </p>
                          <p className="text-slate-400">
                            {lang === 'ar' ? 'المبلّغ:' : 'Reporter:'} {rep.reporterName}
                            {rep.groupName ? ` · ${rep.groupName}` : ''}
                            {' · '}
                            <span className="font-num">
                              {new Date(rep.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US')}
                            </span>
                          </p>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            rep.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : rep.status === 'dismissed'
                              ? 'bg-slate-600/30 text-slate-300'
                              : 'bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {rep.status === 'resolved'
                            ? lang === 'ar'
                              ? 'تمت المعالجة'
                              : 'Resolved'
                            : rep.status === 'dismissed'
                            ? lang === 'ar'
                              ? 'تم التجاهل'
                              : 'Dismissed'
                            : lang === 'ar'
                            ? 'مفتوح'
                            : 'Open'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 break-words">{rep.reason}</p>
                      {rep.status === 'open' && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {rep.targetPhone && !isDeveloperPhone(rep.targetPhone) && (
                            <button
                              type="button"
                              onClick={() =>
                                prefillSanction(rep.targetPhone!, rep.targetName, 'warning', rep.reason.slice(0, 180))
                              }
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-red-600/85 px-2.5 text-[11px] font-semibold text-white hover:bg-red-500 transition"
                            >
                              <Ban className="h-3 w-3" />
                              {lang === 'ar' ? 'معاقبة المُبلَّغ عنه' : 'Sanction User'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateReportStatus(rep.id, 'resolved')}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600/85 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500 transition"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {lang === 'ar' ? 'تمت المعالجة' : 'Resolve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateReportStatus(rep.id, 'dismissed')}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 text-[11px] text-slate-300 hover:bg-white/10 transition"
                          >
                            {lang === 'ar' ? 'تجاهل' : 'Dismiss'}
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Registered Users Snapshot */}
          <section className="space-y-3 border-t border-white/[0.08] pt-5">
            <h3 className="text-sm font-bold text-white sm:text-base">
              {lang === 'ar' ? 'سجل المستخدمين المسجلين' : 'Registered Users'} ({allUsers.length})
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-white/[0.08]">
              <table className="w-full min-w-[560px] border-collapse text-xs">
                <thead className="bg-white/[0.04] text-slate-300">
                  <tr>
                    <th className="p-2.5 text-start">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                    <th className="p-2.5 text-start">{lang === 'ar' ? 'الهاتف' : 'Phone'}</th>
                    <th className="p-2.5 text-start">{lang === 'ar' ? 'الباقة' : 'Plan'}</th>
                    <th className="p-2.5 text-start">{lang === 'ar' ? 'تاريخ الانضمام' : 'Joined'}</th>
                    <th className="p-2.5 text-start">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#0B0F17]/60">
                  {allUsers.map((u) => {
                    const normPhone = normalizeLibyanPhone(u.phone);
                    const isDev = isDeveloperPhone(normPhone);
                    const userSanction = sanctionsByPhone.get(normPhone);
                    return (
                      <tr key={u.phone}>
                        <td className="p-2.5 font-semibold text-white">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{u.name}</span>
                            {userSanction && (
                              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${sanctionBadgeClass(userSanction.type)}`}>
                                {sanctionTypeLabel(userSanction.type)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-num p-2.5 text-slate-300" dir="ltr">
                          {formatLibyanPhoneDisplay(u.phone)}
                        </td>
                        <td className="p-2.5 text-[#F1D57A]">
                          {u.planTier === 'pro'
                            ? 'Pro ⭐'
                            : u.planTier === 'trial48'
                            ? lang === 'ar'
                              ? 'تجربة 48 ساعة'
                              : '48h Trial'
                            : lang === 'ar'
                            ? 'مجانية'
                            : 'Free'}
                        </td>
                        <td className="font-num p-2.5 text-slate-400">
                          {new Date(u.joinedAt).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US')}
                        </td>
                        <td className="p-2.5">
                          {isDev ? (
                            <span className="text-[10px] font-semibold text-[#F1D57A]">
                              {lang === 'ar' ? 'المطور' : 'Dev'}
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => prefillSanction(normPhone, u.name, 'warning')}
                                title={lang === 'ar' ? 'إنذار' : 'Warn'}
                                className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20"
                              >
                                {lang === 'ar' ? 'إنذار' : 'Warn'}
                              </button>
                              <button
                                type="button"
                                onClick={() => prefillSanction(normPhone, u.name, 'suspended')}
                                title={lang === 'ar' ? 'إيقاف مؤقت' : 'Suspend'}
                                className="rounded-lg border border-orange-400/30 bg-orange-500/10 px-2 py-1 text-[10px] font-semibold text-orange-200 hover:bg-orange-500/20"
                              >
                                {lang === 'ar' ? 'إيقاف' : 'Suspend'}
                              </button>
                              <button
                                type="button"
                                onClick={() => prefillSanction(normPhone, u.name, 'banned')}
                                title={lang === 'ar' ? 'حظر دائم' : 'Ban'}
                                className="rounded-lg border border-red-400/30 bg-red-500/10 px-2 py-1 text-[10px] font-semibold text-red-200 hover:bg-red-500/20"
                              >
                                {lang === 'ar' ? 'حظر' : 'Ban'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
