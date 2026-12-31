import React, { useEffect, useRef, useState } from 'react';
import {
  Fingerprint,
  Mic,
  Receipt,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Lock,
  MessageSquare,
  RotateCcw,
  X,
  CheckCircle2,
} from 'lucide-react';
import { Language } from '../types';
import { t } from '../i18n';
import {
  BrandLogo,
  CopyrightFooter,
  FaithRibbon,
  PWAInstallButton,
} from './BrandMark';
import {
  formatLibyanPhoneDisplay,
  generateOtp4Digits,
  loadSmsGatewayConfig,
  normalizeLibyanPhone,
} from '../utils/storage';
import { containsUnsafeMarkup, sanitizePlainText } from '../utils/security';
import { OnboardingModal } from './OnboardingModal';
interface LoginScreenProps {
  lang: Language;
  onToggleLang: () => void;
  onOpenGuide: () => void;
  hasSavedLock: boolean;
  defaultName?: string;
  defaultPhone?: string;
  onLogin: (name: string, phone: string) => void;
  onQuickUnlock: () => void;
}

const OTP_RESEND_SECONDS = 60;

export const LoginScreen: React.FC<LoginScreenProps> = ({
  lang,
  onToggleLang,
  onOpenGuide,
  hasSavedLock,
  defaultName = '',
  defaultPhone = '',
  onLogin,
  onQuickUnlock,
}) => {
  const dict = t(lang);
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');

  // OTP Step state
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [pendingCreds, setPendingCreds] = useState<{ name: string; phone: string } | null>(null);
  const [expectedOtp, setExpectedOtp] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '']);
  const [otpBannerVisible, setOtpBannerVisible] = useState(false);
  const [otpNoticeMode, setOtpNoticeMode] = useState<'instant' | 'gateway' | 'fallback'>('instant');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendLeft, setResendLeft] = useState(OTP_RESEND_SECONDS);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (step !== 'otp' || resendLeft <= 0) return;
    const id = window.setInterval(() => {
      setResendLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step, resendLeft]);

  const dispatchOtpCode = async (normPhone: string) => {
    setSendingOtp(true);
    const code = generateOtp4Digits();
    setExpectedOtp(code);
    setOtpDigits(['', '', '', '']);
    setResendLeft(OTP_RESEND_SECONDS);
    setError('');

    const gateway = loadSmsGatewayConfig();
    if (gateway.enabled && gateway.apiUrl.trim()) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (gateway.apiKey.trim()) {
          headers['Authorization'] = `Bearer ${gateway.apiKey.trim()}`;
        }
        const res = await fetch(gateway.apiUrl.trim(), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            to: `+218${normPhone}`,
            sender: gateway.senderId || 'Jamiyati',
            message:
              lang === 'ar'
                ? `رمز التحقق للدخول إلى تطبيق جمعيّتي هو: ${code}`
                : `Your Jamiyati login verification code is: ${code}`,
          }),
        });
        if (res.ok) {
          setOtpNoticeMode('gateway');
          setOtpBannerVisible(true);
          setSendingOtp(false);
          return;
        }
        // Gateway returned error — fall back cleanly so user is not locked out
        setOtpNoticeMode('fallback');
        setOtpBannerVisible(true);
      } catch {
        setOtpNoticeMode('fallback');
        setOtpBannerVisible(true);
      } finally {
        setSendingOtp(false);
      }
      return;
    }

    // Free Instant Mode: show OTP in top notification banner immediately
    setOtpNoticeMode('instant');
    setOtpBannerVisible(true);
    setSendingOtp(false);
  };

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(name)) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML في خانة الاسم.'
          : 'Blocked for security: HTML or script code is not allowed in the name field.'
      );
      return;
    }
    const cleanName = sanitizePlainText(name, 80);
    const normPhone = normalizeLibyanPhone(phone);

    if (cleanName.length < 2) {
      setError(dict.loginErrName);
      return;
    }
    if (!/^9\d{8}$/.test(normPhone)) {
      setError(dict.loginErrPhone);
      return;
    }
    if (!accepted) {
      setError(dict.loginErrTerms);
      return;
    }
    setError('');
    setPendingCreds({ name: cleanName, phone: normPhone });
    setStep('otp');
    await dispatchOtpCode(normPhone);
    window.setTimeout(() => inputRefs.current[0]?.focus(), 120);
  };

  const verifyOtpCode = (codeAttempt: string) => {
    if (!pendingCreds) return;
    if (codeAttempt.length !== 4) {
      setError(lang === 'ar' ? 'يرجى إدخال رمز التحقق المكون من 4 أرقام كاملاً.' : 'Please enter the full 4-digit OTP code.');
      return;
    }
    if (codeAttempt !== expectedOtp) {
      setError(
        lang === 'ar'
          ? 'رمز التحقق غير صحيح. يرجى التأكد من الرمز المعروض في الإشعار العلوي والمحاولة مجدداً.'
          : 'Incorrect verification code. Please check the code in the top notification and try again.'
      );
      return;
    }
    setError('');
    setOtpBannerVisible(false);
    onLogin(pendingCreds.name, pendingCreds.phone);
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned.length > 1) {
      // Support pasting full 4-digit OTP
      const chars = cleaned.slice(0, 4).split('');
      const next = ['', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      setError('');
      const joined = next.join('');
      if (joined.length === 4) {
        verifyOtpCode(joined);
      } else {
        inputRefs.current[Math.min(3, chars.length)]?.focus();
      }
      return;
    }
    const next = [...otpDigits];
    next[idx] = cleaned;
    setOtpDigits(next);
    setError('');
    if (cleaned && idx < 3) {
      inputRefs.current[idx + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 4 && next.every(Boolean)) {
      verifyOtpCode(joined);
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleFillInstantOtp = () => {
    if (!expectedOtp || expectedOtp.length !== 4) return;
    setOtpDigits(expectedOtp.split(''));
    setError('');
  };

  const handleResend = async () => {
    if (resendLeft > 0 || !pendingCreds || sendingOtp) return;
    await dispatchOtpCode(pendingCreds.phone);
    window.setTimeout(() => inputRefs.current[0]?.focus(), 100);
  };

  const handleChangePhone = () => {
    setStep('credentials');
    setOtpBannerVisible(false);
    setOtpDigits(['', '', '', '']);
    setError('');
  };

  const handleSubmitOtp = (e: React.FormEvent) => {
    e.preventDefault();
    verifyOtpCode(otpDigits.join(''));
  };

  return (
    <div className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-[#0B0F17] text-slate-100">
      {/* Free Instant Mode OTP Top Notification Banner */}
      {step === 'otp' && otpBannerVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 top-3 z-50 mx-auto max-w-md animate-blessing"
        >
          <div className="rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#142342] via-[#101A2E] to-[#1A1C12] p-3.5 shadow-2xl shadow-black/70 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#F1D57A]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#F1D57A]">
                    {otpNoticeMode === 'gateway'
                      ? lang === 'ar'
                        ? 'تم إرسال رسالة SMS عبر البوابة'
                        : 'SMS sent via Gateway'
                      : otpNoticeMode === 'fallback'
                      ? lang === 'ar'
                        ? 'تعذر الاتصال ببوابة SMS — تم تفعيل الإشعار الفوري'
                        : 'SMS Gateway unreachable — Instant fallback active'
                      : lang === 'ar'
                      ? '📩 رسالة تحقق فورية (الوضع المجاني)'
                      : '📩 Instant Verification SMS (Free Mode)'}
                  </p>
                  {otpNoticeMode === 'gateway' ? (
                    <p className="mt-0.5 text-xs text-slate-200">
                      {lang === 'ar'
                        ? `تم إرسال رمز التحقق المكون من 4 أرقام إلى +218 ${pendingCreds?.phone}`
                        : `A 4-digit code was sent to +218 ${pendingCreds?.phone}`}
                    </p>
                  ) : (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-200">
                        {lang === 'ar' ? 'رمز الدخول:' : 'Your OTP:'}
                      </span>
                      <span
                        dir="ltr"
                        className="font-num rounded-lg border border-[#D4AF37]/50 bg-[#0B0F17] px-2.5 py-0.5 text-base font-extrabold tracking-[0.25em] text-[#F1D57A]"
                      >
                        {expectedOtp}
                      </span>
                      <button
                        type="button"
                        onClick={handleFillInstantOtp}
                        className="rounded-lg bg-[#D4AF37]/20 px-2 py-0.5 text-[11px] font-bold text-[#F1D57A] hover:bg-[#D4AF37]/30 transition"
                      >
                        {lang === 'ar' ? 'إدخال تلقائي' : 'Auto-fill'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOtpBannerVisible(false)}
                className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Dismiss'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle royal ambient glow */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-32 start-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full bg-blue-700/18 blur-[120px]" />
        <div className="absolute bottom-0 end-0 h-[280px] w-[360px] rounded-full bg-[#D4AF37]/[0.06] blur-[100px]" />
      </div>

      {/* Top Bar */}
      <header className="pt-safe sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0F17]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo size={32} />
            <span className="truncate text-base font-bold tracking-tight text-white">
              <span className="md:hidden">{lang === 'ar' ? 'جمعيّتي' : 'Jamiyati'}</span>
              <span className="hidden md:inline">{dict.brandName}</span>
            </span>
          </div>

          <span className="hidden items-center gap-1.5 text-xs text-slate-400 lg:inline-flex whitespace-nowrap shrink-0">
            <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
            {dict.taglineHeader}
          </span>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/35 bg-blue-600/15 text-sm font-bold text-blue-100 hover:bg-blue-600/25 transition shrink-0 md:w-auto md:rounded-xl md:px-3 md:text-xs md:font-medium"
              title={dict.howToUseBtn}
              aria-label={dict.howToUseBtn}
            >
              <span className="md:hidden">{lang === 'ar' ? '؟' : '?'}</span>
              <span className="hidden md:inline">{dict.howToUseBtn}</span>
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10 transition whitespace-nowrap shrink-0 md:px-3.5"
            >
              <span className="sm:hidden">{lang === 'ar' ? 'EN' : 'عربي'}</span>
              <span className="hidden sm:inline">{dict.langSwitch}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-12 lg:py-12">
        {/* Intro & Faith Column */}
        <section className="mb-8 flex w-full flex-col items-center text-center lg:col-span-6 lg:mb-0 lg:items-start lg:text-start">
          <BrandLogo size={72} className="mb-5 shadow-2xl shadow-blue-950/70" />
          <h1
            className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.6rem] lg:leading-[1.2]"
            style={{ textWrap: 'balance' }}
          >
            {dict.brandName}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-300 sm:text-base">
            {dict.welcomeTagline}
          </p>

          <div className="mt-5 w-full max-w-lg">
            <FaithRibbon lang={lang} />
          </div>

          {/* 3 Feature Markers */}
          <div className="mt-7 grid w-full max-w-lg grid-cols-3 gap-3 border-t border-white/[0.08] pt-6">
            <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-start">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/15 text-blue-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium text-slate-200">
                {dict.featNoAds}
              </span>
            </div>
            <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-start">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#F1D57A]">
                <Receipt className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium text-slate-200">
                {dict.featReceiptsCash}
              </span>
            </div>
            <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-start">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Mic className="h-5 w-5" />
              </div>
              <span className="text-xs font-medium text-slate-200">
                {dict.featVoiceChat}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <PWAInstallButton lang={lang} />
          </div>
        </section>

        {/* Glass Login Card */}
        <section className="w-full max-w-md lg:col-span-6 lg:max-w-none">
          <div className="glass-panel rounded-3xl p-6 shadow-2xl shadow-black/50 sm:p-8">
            {step === 'credentials' ? (
              <>
                <h2 className="text-lg font-bold text-white sm:text-xl">
                  {dict.loginTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {dict.loginSubtitle}
                </p>

                <form onSubmit={handleSubmitCredentials} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-name"
                      className="mb-1.5 block text-xs font-medium text-slate-200"
                    >
                      {dict.fullNameLabel}
                    </label>
                    <input
                      id="login-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={dict.fullNamePlaceholder}
                      className="min-h-[48px] w-full rounded-xl border border-white/10 bg-[#0B0F17]/80 px-4 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-phone"
                      className="mb-1.5 block text-xs font-medium text-slate-200"
                    >
                      {dict.phoneLabel}
                    </label>
                    <div className="flex overflow-hidden rounded-xl border border-white/10 bg-[#0B0F17]/80 focus-within:border-blue-500 transition">
                      <span
                        dir="ltr"
                        className="font-num flex items-center gap-1.5 border-e border-white/10 bg-white/[0.04] px-3.5 text-sm font-medium text-[#F1D57A] shrink-0"
                      >
                        +218
                      </span>
                      <input
                        id="login-phone"
                        type="tel"
                        dir="ltr"
                        inputMode="numeric"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={dict.phonePlaceholder}
                        className="font-num min-h-[48px] w-full bg-transparent px-4 text-sm text-white placeholder-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Mandatory Disclaimer Checkbox */}
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 text-xs leading-relaxed text-slate-300 hover:bg-white/[0.05] transition">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={(e) => setAccepted(e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-500 bg-[#0B0F17] text-blue-600 accent-blue-600"
                    />
                    <span>{dict.disclaimerText}</span>
                  </label>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-200"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="royal-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-lg shadow-blue-900/40"
                  >
                    <span>{dict.enterBtn.replace('←', '').replace('→', '').trim()}</span>
                    {lang === 'ar' ? (
                      <ArrowLeft className="h-4 w-4" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onQuickUnlock}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] px-4 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/15 transition sm:text-sm"
                  >
                    <Fingerprint className="h-4 w-4 shrink-0" />
                    <span>{dict.quickBiometricBtn}</span>
                  </button>
                  {!hasSavedLock && (
                    <p className="text-center text-[11px] text-slate-500">
                      {lang === 'ar'
                        ? 'الرمز السري التجريبي الافتراضي: 1234 (يمكنك تغييره من حسابي)'
                        : 'Default demo PIN: 1234 (customizable inside Account settings)'}
                    </p>
                  )}
                </form>
              </>
            ) : (
              /* Step 2: 4-Digit OTP Verification */
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-white sm:text-xl">
                      <ShieldCheck className="h-5 w-5 text-[#F1D57A]" />
                      <span>
                        {lang === 'ar' ? 'التحقق من رقم الهاتف (OTP)' : 'Phone Verification (OTP)'}
                      </span>
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {lang === 'ar'
                        ? 'أدخل رمز التحقق المكون من 4 أرقام المرسل إلى:'
                        : 'Enter the 4-digit verification code sent to:'}{' '}
                      <span dir="ltr" className="font-num font-bold text-blue-300">
                        {formatLibyanPhoneDisplay(pendingCreds?.phone || phone)}
                      </span>
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmitOtp} className="mt-6 space-y-5">
                  <div className="flex items-center justify-center gap-3" dir="ltr">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                        maxLength={4}
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        aria-label={`OTP digit ${idx + 1}`}
                        className="font-num h-14 w-14 rounded-2xl border border-white/15 bg-[#0B0F17] text-center text-2xl font-bold text-[#F1D57A] focus:border-[#D4AF37] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/30 transition sm:h-16 sm:w-16"
                      />
                    ))}
                  </div>

                  {/* Quick re-show banner link if dismissed in free instant mode */}
                  {!otpBannerVisible && otpNoticeMode !== 'gateway' && (
                    <div className="text-center">
                      <button
                        type="button"
                        onClick={() => setOtpBannerVisible(true)}
                        className="text-xs font-medium text-[#F1D57A] underline decoration-[#D4AF37]/50 hover:text-white"
                      >
                        {lang === 'ar' ? 'عرض رمز التحقق الفوري مجدداً' : 'Show instant OTP code again'}
                      </button>
                    </div>
                  )}

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-center text-xs font-medium text-red-200"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={otpDigits.join('').length < 4 || sendingOtp}
                    className="royal-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-lg shadow-blue-900/40 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{lang === 'ar' ? 'تأكيد الرمز والدخول' : 'Verify Code & Sign In'}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4 text-xs">
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendLeft > 0 || sendingOtp}
                      className={`inline-flex items-center gap-1.5 font-semibold transition ${
                        resendLeft > 0 || sendingOtp
                          ? 'cursor-not-allowed text-slate-500'
                          : 'text-blue-300 hover:text-white'
                      }`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {resendLeft > 0
                        ? lang === 'ar'
                          ? `إعادة الإرسال بعد ${resendLeft} ثانية`
                          : `Resend code in ${resendLeft}s`
                        : lang === 'ar'
                        ? 'إعادة إرسال الرمز'
                        : 'Resend OTP Code'}
                    </button>

                    <button
                      type="button"
                      onClick={handleChangePhone}
                      className="font-medium text-slate-400 hover:text-white transition"
                    >
                      {lang === 'ar' ? 'تغيير رقم الهاتف' : 'Change Phone'}
                    </button>
                  </div>

                  <p className="text-center text-[11px] text-slate-500">
                    {otpNoticeMode === 'gateway'
                      ? lang === 'ar'
                        ? 'مرتبط ببوابة SMS API لإرسال رسائل التحقق النصية.'
                        : 'Connected to external SMS API gateway.'
                      : lang === 'ar'
                      ? 'وضع التشغيل الفوري المجاني مفعّل — يمكنك ربط بوابة SMS API مستقبلاً من لوحة المطور.'
                      : 'Free instant mode active — connect an SMS API gateway later in Developer Dashboard.'}
                  </p>
                </form>
              </>
            )}
          </div>
        </section>
      </main>

      <CopyrightFooter lang={lang} />
            <OnboardingModal lang={lang} />
  
    </div>
  );
};
