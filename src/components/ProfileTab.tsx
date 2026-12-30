import React, { useState } from 'react';
import {
  Fingerprint,
  Lock,
  LogOut,
  Send,
  Star,
  Plus,
  RefreshCw,
  ShieldCheck,
  Printer,
  UserCog,
  Download,
  Upload,
  Cloud,
  CloudOff,
} from 'lucide-react';
import { AppSettings, FeaturePollItem, Language, UserSession } from '../types';
import { t } from '../i18n';
import {
  buildDeveloperWhatsAppReport,
  formatLibyanPhoneDisplay,
  getDeveloperWhatsAppDigits,
  isWebAuthnAvailable,
  maskPhoneDisplay,
  openWhatsApp,
  registerBiometricCredential,
} from '../utils/storage';
import { containsUnsafeMarkup, sanitizePlainText } from '../utils/security';
import { PWAInstallButton } from './BrandMark';

interface ProfileTabProps {
  lang: Language;
  session: UserSession;
  settings: AppSettings;
  hideSensitiveInfo?: boolean;
  featurePoll: FeaturePollItem[];
  customSuggestions: string[];
  queuedCount: number;
  isActualGroupAdmin?: boolean;
  onToggleRoleMode: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onLockNow: () => void;
  onVoteFeature: (id: string) => void;
  onAddCustomFeature: (text: string) => void;
  onSyncNow: () => void;
  onExportPdf: () => void;
  onExportBackup: (passphrase: string) => Promise<{ ok: boolean; message: string }>;
  onRestoreBackup: (file: File, passphrase: string) => Promise<{ ok: boolean; message: string }>;
  cloudUserEmail?: string | null;
  cloudSyncedCount?: number;
  onCloudSignIn: () => Promise<{ ok: boolean; message: string }>;
  onCloudSignOut: () => Promise<void>;
  onCloudPushAll: () => Promise<{ ok: boolean; message: string }>;
  onLogout: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  lang,
  session,
  settings,
  hideSensitiveInfo = false,
  featurePoll,
  customSuggestions,
  queuedCount,
  isActualGroupAdmin = false,
  onToggleRoleMode,
  onUpdateSettings,
  onLockNow,
  onVoteFeature,
  onAddCustomFeature,
  onSyncNow,
  onExportPdf,
  onExportBackup,
  onRestoreBackup,
  cloudUserEmail,
  cloudSyncedCount = 0,
  onCloudSignIn,
  onCloudSignOut,
  onCloudPushAll,
  onLogout,
}) => {
  const dict = t(lang);
  const [complaintText, setComplaintText] = useState('');
  const [newPin, setNewPin] = useState(settings.pinCode);
  const [pinSaved, setPinSaved] = useState('');
  const [bioStatus, setBioStatus] = useState('');
  const [customFeature, setCustomFeature] = useState('');
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudFeedback, setCloudFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const backupFileRef = React.useRef<HTMLInputElement>(null);

  const totalVotes = featurePoll.reduce((sum, f) => sum + f.votes, 0);

  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(complaintText)) return;
    const cleaned = sanitizePlainText(complaintText, 600);
    if (!cleaned) return;
    const msg = buildDeveloperWhatsAppReport(
      sanitizePlainText(session.name, 80),
      session.phone,
      'feedback',
      cleaned
    );
    openWhatsApp(getDeveloperWhatsAppDigits(), msg);
    setComplaintText('');
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = newPin.replace(/\D/g, '');
    if (digits.length !== 4) {
      setPinSaved(lang === 'ar' ? 'يجب إدخال 4 أرقام.' : 'Enter exactly 4 digits.');
      return;
    }
    onUpdateSettings({ pinCode: digits, appLockEnabled: true });
    setPinSaved(lang === 'ar' ? 'تم حفظ الرمز وتفعيل القفل ✅' : 'PIN saved & lock enabled ✅');
    setTimeout(() => setPinSaved(''), 2500);
  };

  const handleRegisterBiometric = async () => {
    const supported = await isWebAuthnAvailable();
    if (!supported) {
      setBioStatus(
        lang === 'ar'
          ? 'جهازك أو المتصفح لا يدعم WebAuthn حالياً — يمكنك استخدام الرمز السري (PIN).'
          : 'Biometric authenticator unavailable on this device — use PIN lock instead.'
      );
      return;
    }
    const credId = await registerBiometricCredential(session.name);
    if (credId) {
      onUpdateSettings({ webAuthnCredentialId: credId, appLockEnabled: true });
      setBioStatus(
        lang === 'ar' ? 'تم ربط بصمة الهاتف بنجاح ✅' : 'Device biometrics linked successfully ✅'
      );
    } else {
      setBioStatus(
        lang === 'ar' ? 'تم إلغاء الربط أو تعذر التحقق.' : 'Biometric enrollment was canceled.'
      );
    }
  };

  const handleAddFeature = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(customFeature)) return;
    const cleaned = sanitizePlainText(customFeature, 120);
    if (!cleaned) return;
    onAddCustomFeature(cleaned);
    setCustomFeature('');
  };

  return (
    <section className="w-full max-w-full space-y-4 overflow-x-hidden">
      {/* User Summary */}
      <div className="glass-panel w-full max-w-full min-w-0 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-[#172D6E] text-xl font-bold text-white border border-[#D4AF37]/40">
              {session.name.trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-white">{session.name}</h2>
              <p className="font-num text-xs text-slate-400" dir="ltr">
                {hideSensitiveInfo
                  ? maskPhoneDisplay(session.phone)
                  : formatLibyanPhoneDisplay(session.phone)}
              </p>
              <p className="mt-1 text-xs text-[#F1D57A]">
                {settings.planTier === 'pro'
                  ? dict.proActiveLabel
                  : settings.planTier === 'trial48'
                  ? dict.trialActiveLabel
                  : dict.freePlan}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 text-xs font-medium text-[#F1D57A] hover:bg-[#D4AF37]/20"
            >
              <Printer className="h-4 w-4" />
              {dict.exportPdf}
            </button>
          </div>
        </div>

        {/* Role indicator (strictly locked for non-admins to prevent tampering) */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <UserCog className="h-4 w-4 text-blue-400" />
            <span>{dict.roleModeLabel}:</span>
            <strong className="text-white">
              {isActualGroupAdmin
                ? session.isAdminView
                  ? dict.adminMode
                  : dict.memberMode
                : lang === 'ar'
                ? 'عضو (مشاهدة كاملة فقط)'
                : 'Member (View-only)'}
            </strong>
          </div>
          {isActualGroupAdmin ? (
            <button
              type="button"
              onClick={onToggleRoleMode}
              className="min-h-[36px] rounded-xl border border-white/15 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-100 hover:bg-white/10 transition"
            >
              {session.isAdminView
                ? lang === 'ar'
                  ? 'معاينة كعضو عادي'
                  : 'Preview as Member'
                : lang === 'ar'
                ? 'العودة لوضع الأمين'
                : 'Switch to Admin'}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
              <Lock className="h-3 w-3 shrink-0" />
              {lang === 'ar' ? 'التعديل للأمين فقط' : 'Admin edits only'}
            </span>
          )}
        </div>
      </div>

      {/* Display Zoom / Font Size Control */}
      <div className="glass-panel w-full max-w-full min-w-0 space-y-4 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-white">
              {lang === 'ar' ? '🔍 حجم الخط والعرض' : '🔍 Font & Display Size'}
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              {lang === 'ar'
                ? 'مقفل افتراضياً على الحجم الطبيعي 100% بدون أي تكبير تلقائي — فعّله يدوياً فقط إذا أردت تكبير الخط.'
                : 'Locked OFF at normal 100% by default (no auto-zoom) — enable manually only if you want larger text.'}
            </p>
          </div>
          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(settings.displayScaleEnabled)}
              onChange={(e) =>
                onUpdateSettings({
                  displayScaleEnabled: e.target.checked,
                  displayScale: e.target.checked ? settings.displayScale || 100 : 100,
                })
              }
              className="h-5 w-5 accent-blue-600"
            />
            {settings.displayScaleEnabled
              ? lang === 'ar'
                ? 'مفعّل'
                : 'ON'
              : lang === 'ar'
              ? 'مقفل (OFF)'
              : 'OFF (100%)'}
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([
            { value: 100, labelAr: 'عادي 100%', labelEn: 'Normal 100%' },
            { value: 110, labelAr: 'متوسط 110%', labelEn: 'Medium 110%' },
            { value: 120, labelAr: 'كبير 120%', labelEn: 'Large 120%' },
          ] as const).map((opt) => {
            const currentActiveScale = settings.displayScaleEnabled ? settings.displayScale || 100 : 100;
            const isSelected =
              currentActiveScale === opt.value && (settings.displayScaleEnabled || opt.value === 100);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    displayScaleEnabled: opt.value !== 100,
                    displayScale: opt.value,
                  })
                }
                className={`min-h-[42px] rounded-xl border px-2 py-2 text-center text-xs font-semibold transition ${
                  isSelected
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F1D57A]'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {lang === 'ar' ? opt.labelAr : opt.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/[0.08] bg-[#0B0F17]/60 px-3.5 py-2.5">
          <p className="text-xs text-slate-300">
            {lang === 'ar'
              ? `الحجم الحالي: ${settings.displayScaleEnabled ? `${settings.displayScale || 100}%` : 'عادي 100%'}`
              : `Current size: ${settings.displayScaleEnabled ? `${settings.displayScale || 100}%` : 'Normal 100%'}`}
          </p>
          <button
            type="button"
            onClick={() => {
              document.documentElement.style.fontSize = '100%';
              onUpdateSettings({
                displayScaleEnabled: false,
                displayScale: 100,
              });
            }}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-blue-400/35 bg-blue-600/15 px-3.5 text-xs font-semibold text-blue-100 hover:bg-blue-600/25 transition"
          >
            {lang === 'ar' ? 'إعادة الضبط للحجم الطبيعي 100%' : 'Reset to Normal 100%'}
          </button>
        </div>
      </div>

      {/* Security: Biometric + PIN Lock */}
      <div className="glass-panel w-full max-w-full min-w-0 space-y-4 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-white">{dict.lockSettingTitle}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              {lang === 'ar'
                ? 'حماية خصوصية جمعيتك عبر مستشعر بصمة الهاتف (WebAuthn) أو رمز PIN من 4 أرقام.'
                : 'Protect your savings circle with device biometrics (WebAuthn) or a 4-digit PIN.'}
            </p>
          </div>
          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
            <input
              type="checkbox"
              checked={settings.appLockEnabled}
              onChange={(e) => onUpdateSettings({ appLockEnabled: e.target.checked })}
              className="h-5 w-5 accent-blue-600"
            />
            {settings.appLockEnabled
              ? lang === 'ar'
                ? 'مفعّل'
                : 'Enabled'
              : lang === 'ar'
              ? 'معطّل'
              : 'Disabled'}
          </label>
        </div>

        <form onSubmit={handleSavePin} className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            dir="ltr"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="1234"
            className="font-num min-h-[42px] w-28 min-w-0 rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-center text-sm text-white focus:border-blue-500 focus:outline-none sm:w-32"
          />
          <button
            type="submit"
            className="royal-btn min-h-[42px] rounded-xl px-4 text-xs font-semibold text-white"
          >
            {lang === 'ar' ? 'حفظ الرمز (PIN)' : 'Save PIN'}
          </button>
          <button
            type="button"
            onClick={handleRegisterBiometric}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
          >
            <Fingerprint className="h-4 w-4 shrink-0" />
            {lang === 'ar' ? 'ربط البصمة' : 'Link Biometrics'}
          </button>
          {settings.appLockEnabled && (
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" />
              {lang === 'ar' ? 'قفل الآن' : 'Lock Now'}
            </button>
          )}
        </form>
        {pinSaved && <p className="text-xs text-emerald-300">{pinSaved}</p>}
        {bioStatus && <p className="text-xs text-blue-200 break-words">{bioStatus}</p>}
        <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-emerald-200 break-words">
          {lang === 'ar'
            ? '🔒 الحماية البنكية مفعّلة: تشفير محلي AES-256، قفل تلقائي بعد دقيقتين من الخمول، وتمويه الشاشة في الخلفية لحماية أرصدتك.'
            : '🔒 Banking protection active: AES-256 local encryption, 2-minute inactivity auto-lock, and background privacy blur.'}
        </p>
      </div>

      {/* Real-Time Cloud Sync & Google Authentication */}
      <div className="glass-panel w-full max-w-full min-w-0 space-y-3.5 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              {cloudUserEmail ? (
                <Cloud className="h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <CloudOff className="h-5 w-5 shrink-0 text-sky-400" />
              )}
              <span>
                {lang === 'ar'
                  ? 'المزامنة السحابية وتوثيق الحساب'
                  : 'Cloud Sync & Verified Sign-In'}
              </span>
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {lang === 'ar'
                ? 'اربط حسابك بـ Google لتوثيق هويتك ومزامنة الجمعيات والأعضاء والرسائل لحظياً بين هواتفكم في غات والعوينات وغيرها.'
                : 'Link your Google account to verify identity and sync circles, members, and chat in real time across phones.'}
            </p>
          </div>
          {cloudUserEmail && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'موثّق سحابياً' : 'Verified'}
            </span>
          )}
        </div>

        {cloudUserEmail ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#0B0F17]/75 px-3.5 py-2.5 text-xs text-slate-200">
              <p className="truncate font-semibold" dir="ltr">
                {cloudUserEmail}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-300">
                {lang === 'ar'
                  ? `عدد الجمعيات المتزامنة سحابياً: ${cloudSyncedCount}`
                  : `Synced cloud circles: ${cloudSyncedCount}`}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  setCloudFeedback(null);
                  try {
                    const res = await onCloudPushAll();
                    setCloudFeedback({ ok: res.ok, text: res.message });
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="royal-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-45"
              >
                <RefreshCw className={`h-4 w-4 shrink-0 ${cloudBusy ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'رفع ومزامنة جميع جمعياتي الآن' : 'Sync All Circles to Cloud'}</span>
              </button>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={async () => {
                  setCloudBusy(true);
                  setCloudFeedback(null);
                  try {
                    await onCloudSignOut();
                  } finally {
                    setCloudBusy(false);
                  }
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-45"
              >
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'فصل الحساب' : 'Disconnect'}</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={cloudBusy}
            onClick={async () => {
              setCloudBusy(true);
              setCloudFeedback(null);
              try {
                const res = await onCloudSignIn();
                setCloudFeedback({ ok: res.ok, text: res.message });
              } finally {
                setCloudBusy(false);
              }
            }}
            className="royal-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-45"
          >
            <Cloud className="h-4 w-4 shrink-0" />
            <span>
              {cloudBusy
                ? lang === 'ar'
                  ? 'جاري الربط والتوثيق...'
                  : 'Connecting...'
                : lang === 'ar'
                ? 'ربط وتوثيق حساب Google للمزامنة بين الهواتف'
                : 'Sign in with Google for Cloud Sync'}
            </span>
          </button>
        )}

        {cloudFeedback && (
          <p
            className={`rounded-xl border px-3 py-2 text-xs break-words ${
              cloudFeedback.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            {cloudFeedback.text}
          </p>
        )}
      </div>

      {/* Encrypted Backup & Restore */}
      <div className="glass-panel w-full max-w-full min-w-0 space-y-3.5 rounded-3xl p-4 sm:p-6">
        <div>
          <h3 className="text-base font-bold text-white">
            {lang === 'ar'
              ? '💾 النسخ الاحتياطي والاسترجاع المشفّر'
              : '💾 Encrypted Backup & Restore'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {lang === 'ar'
              ? 'احفظ نسخة احتياطية مشفّرة بكلمة مرور خاصة بك (AES-256) لحماية جميع جمعياتك وأرشيف الدورات عند تغيير الهاتف أو مسح المتصفح.'
              : 'Export a passphrase-protected AES-256 backup of all circles and cycle archives so you can safely restore them on any phone.'}
          </p>
        </div>

        <input
          type="password"
          value={backupPassphrase}
          onChange={(e) => setBackupPassphrase(e.target.value)}
          placeholder={
            lang === 'ar'
              ? 'أدخل كلمة مرور النسخة (6 أحرف أو أكثر)'
              : 'Enter backup passphrase (min 6 chars)'
          }
          className="min-h-[44px] w-full min-w-0 rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
        />

        <input
          ref={backupFileRef}
          type="file"
          accept=".jmybackup,.json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBackupBusy(true);
            setBackupFeedback(null);
            try {
              const res = await onRestoreBackup(file, backupPassphrase);
              setBackupFeedback({ ok: res.ok, text: res.message });
              if (res.ok) setBackupPassphrase('');
            } finally {
              setBackupBusy(false);
              if (backupFileRef.current) backupFileRef.current.value = '';
            }
          }}
        />

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={backupBusy || backupPassphrase.trim().length < 6}
            onClick={async () => {
              setBackupBusy(true);
              setBackupFeedback(null);
              try {
                const res = await onExportBackup(backupPassphrase);
                setBackupFeedback({ ok: res.ok, text: res.message });
              } finally {
                setBackupBusy(false);
              }
            }}
            className="royal-btn inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{lang === 'ar' ? 'تصدير نسخة مشفّرة' : 'Export Encrypted Backup'}</span>
          </button>

          <button
            type="button"
            disabled={backupBusy || backupPassphrase.trim().length < 6}
            onClick={() => backupFileRef.current?.click()}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/12 px-4 text-xs font-bold text-[#F1D57A] hover:bg-[#D4AF37]/20 disabled:opacity-45 transition"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>{lang === 'ar' ? 'استرجاع من ملف نسخة' : 'Restore Backup File'}</span>
          </button>
        </div>

        {backupFeedback && (
          <p
            className={`rounded-xl border px-3 py-2 text-xs break-words ${
              backupFeedback.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            {backupFeedback.text}
          </p>
        )}
      </div>

      {/* Feedback, Complaints & Roadmap Poll */}
      <div className="glass-panel w-full max-w-full min-w-0 space-y-6 rounded-3xl p-4 sm:p-6">
        <h3 className="text-base font-bold text-white">{dict.feedbackSectionTitle}</h3>

        {/* 1) Complaint / Suggestion box */}
        <form onSubmit={handleSendFeedback} className="space-y-2.5">
          <label className="block text-xs font-semibold text-slate-200">
            {dict.complaintBoxTitle}
          </label>
          <textarea
            rows={3}
            value={complaintText}
            onChange={(e) => setComplaintText(e.target.value)}
            placeholder={dict.complaintPlaceholder}
            className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0B0F17] p-3.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!complaintText.trim()}
            className="royal-btn inline-flex min-h-[44px] w-full flex-wrap items-center justify-center gap-2 rounded-xl px-4 py-2 text-center text-xs font-bold leading-snug text-white disabled:opacity-45 sm:w-auto sm:px-5"
          >
            <Send className="h-4 w-4 shrink-0" />
            <span className="break-words">{dict.sendToAdminBtn} (0920825404)</span>
          </button>
        </form>

        {/* 2) Feature roadmap poll */}
        <div className="border-t border-white/[0.08] pt-5 space-y-3">
          <h4 className="text-sm font-bold text-white">{dict.featurePollTitle}</h4>
          <div className="space-y-2.5">
            {featurePoll.map((item) => {
              const pct = totalVotes > 0 ? Math.round((item.votes / totalVotes) * 100) : 0;
              const selected = settings.votedFeatureId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onVoteFeature(item.id)}
                  className={`relative w-full overflow-hidden rounded-xl border p-3 text-start transition ${
                    selected
                      ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10'
                      : 'border-white/[0.08] bg-[#0B0F17]/70 hover:bg-white/[0.04]'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 start-0 bg-blue-600/20 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                  <div className="relative z-10 flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="min-w-0 flex-1 break-words font-medium text-slate-100">
                      {lang === 'ar' ? item.labelAr : item.labelEn}
                    </span>
                    <span className="font-num shrink-0 font-bold text-[#F1D57A]">
                      {pct}% ({item.votes})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddFeature} className="flex flex-col gap-2 pt-1 sm:flex-row">
            <input
              type="text"
              value={customFeature}
              onChange={(e) => setCustomFeature(e.target.value)}
              placeholder={dict.customFeaturePlaceholder}
              className="min-h-[42px] w-full min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!customFeature.trim()}
              className="inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-1 rounded-xl border border-blue-400/30 bg-blue-600/20 px-4 text-xs font-semibold text-blue-100 hover:bg-blue-600/30 disabled:opacity-40 sm:w-auto sm:whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              {dict.addFeatureBtn}
            </button>
          </form>

          {customSuggestions.length > 0 && (
            <p className="break-words text-[11px] leading-relaxed text-slate-400">
              {lang === 'ar' ? 'اقتراحات مضافة:' : 'Added suggestions:'}{' '}
              {customSuggestions.join(' · ')}
            </p>
          )}
        </div>

        {/* 3) 1–5 Star Rating */}
        <div className="border-t border-white/[0.08] pt-5">
          <h4 className="text-sm font-bold text-white">{dict.ratingTitle}</h4>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= settings.starRating;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => onUpdateSettings({ starRating: star })}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0B0F17] transition hover:scale-105 sm:h-11 sm:w-11"
                  aria-label={`${star} stars`}
                >
                  <Star
                    className={`h-5 w-5 ${
                      active ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-slate-500'
                    }`}
                  />
                </button>
              );
            })}
            {settings.starRating > 0 && (
              <span className="ms-1 font-num shrink-0 text-sm font-bold text-[#F1D57A] sm:ms-2">
                {settings.starRating} / 5
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Offline Cache & Logout */}
      <div className="flex w-full max-w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#121826]/90 p-4">
        <div className="flex min-w-0 items-center gap-2.5 text-xs text-slate-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="break-words">
            {lang === 'ar'
              ? `آخر مزامنة محلية: ${settings.lastSyncedAt ? new Date(settings.lastSyncedAt).toLocaleTimeString('ar-LY') : 'الآن'}`
              : `Last local snapshot: ${settings.lastSyncedAt ? new Date(settings.lastSyncedAt).toLocaleTimeString('en-US') : 'Now'}`}
            {queuedCount > 0 && ` · (${queuedCount} pending)`}
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-200 hover:bg-white/10 sm:flex-none"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>{dict.syncNow}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 text-xs font-semibold text-red-200 hover:bg-red-500/20 sm:flex-none"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>{dict.logout}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
