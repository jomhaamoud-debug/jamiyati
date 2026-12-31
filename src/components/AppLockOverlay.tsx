import React, { useState } from 'react';
import { Fingerprint, Lock, X } from 'lucide-react';
import { Language } from '../types';
import { verifyBiometricCredential } from '../utils/storage';
import { Capacitor } from '@capacitor/core';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { BrandLogo } from './BrandMark';

interface AppLockOverlayProps {
  lang: Language;
  expectedPin: string;
  webAuthnCredentialId?: string;
  reason?: 'manual' | 'auto' | 'decrypt';
  onVerifyPin?: (pin: string) => Promise<boolean>;
  onUnlock: (enteredPin: string) => void;
  onCancel?: () => void;
}

export const AppLockOverlay: React.FC<AppLockOverlayProps> = ({
  lang,
  expectedPin,
  webAuthnCredentialId,
  reason = 'manual',
  onVerifyPin,
  onUnlock,
  onCancel,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [bioBusy, setBioBusy] = useState(false);
  const [checking, setChecking] = useState(false);

  const handlePinCheck = async (next: string) => {
    setError('');
    setPin(next);
    if (next.length === 4 && !checking) {
      setChecking(true);
      try {
        const ok = onVerifyPin ? await onVerifyPin(next) : next === expectedPin;
        if (ok) {
          onUnlock(next);
        } else {
          setError(lang === 'ar' ? 'الرمز السري غير صحيح.' : 'Incorrect PIN code.');
          setTimeout(() => setPin(''), 350);
        }
      } finally {
        setChecking(false);
      }
    }
  };

    const handleBiometric = async () => {
    setBioBusy(true);
    setError('');
    try {
      if (Capacitor.isNativePlatform()) {
        await BiometricAuth.authenticate({
          reason: lang === 'ar' ? 'ضع بصمتك لفتح تطبيق جمعيّتي' : 'Authenticate to unlock Jamiyati',
          cancelTitle: lang === 'ar' ? 'استخدام الرمز السري (PIN)' : 'Use PIN instead',
          allowDeviceCredential: true,
        });
        setBioBusy(false);
        onUnlock(expectedPin);
        return;
      }
      if (!webAuthnCredentialId) {
        setBioBusy(false);
        setError(
          lang === 'ar'
            ? 'استخدم لوحة الأرقام لإدخال الرمز السري (PIN).'
            : 'Please enter your PIN code.'
        );
        return;
      }
      const ok = await verifyBiometricCredential(webAuthnCredentialId);
      setBioBusy(false);
      if (ok) {
        onUnlock(expectedPin);
      } else {
        setError(
          lang === 'ar'
            ? 'تعذر التحقق من البصمة. يمكنك استخدام الرمز السري.'
            : 'Biometric verification canceled or failed. Use your PIN.'
        );
      }
    } catch {
      setBioBusy(false);
      setError(
        lang === 'ar'
          ? 'تم إلغاء البصمة — أدخل الرمز السري (PIN) للدخول.'
          : 'Biometric canceled — enter your PIN to unlock.'
      );
    }
  };


  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F17]/95 p-4 backdrop-blur-xl">
      <div className="glass-panel relative w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl">
        {onCancel && (
          <button
            onClick={onCancel}
            className="absolute top-4 end-4 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <BrandLogo size={56} className="mx-auto mb-3" />
        <h2 className="flex items-center justify-center gap-2 text-lg font-bold text-white">
          <Lock className="h-4 w-4 text-[#D4AF37]" />
          {lang === 'ar' ? 'التطبيق مقفل' : 'App Locked'}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          {reason === 'auto'
            ? lang === 'ar'
              ? 'تم القفل التلقائي لحماية بياناتك بعد دقيقتين من عدم النشاط.'
              : 'Automatically locked after 2 minutes of inactivity to protect your data.'
            : reason === 'decrypt'
            ? lang === 'ar'
              ? 'أدخل الرمز السري (PIN) لفك تشفير بياناتك المحفوظة بأمان AES-256.'
              : 'Enter your PIN to decrypt your AES-256 protected vault.'
            : lang === 'ar'
            ? 'أدخل الرمز السري المكوّن من 4 أرقام أو استخدم البصمة'
            : 'Enter your 4-digit PIN or use device biometrics'}
        </p>

        {/* PIN dots */}
        <div className="mt-6 flex items-center justify-center gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                pin.length > i
                  ? 'border-[#D4AF37] bg-[#D4AF37] scale-110'
                  : 'border-slate-500 bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && <p className="mt-3 text-xs font-medium text-red-300">{error}</p>}

        {/* Keypad */}
        <div className="mt-6 grid grid-cols-3 gap-2.5" dir="ltr">
          {digits.map((d, idx) => {
            if (!d) return <div key={idx} />;
            if (d === 'del') {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handlePinCheck(pin.slice(0, -1))}
                  className="min-h-[52px] rounded-2xl border border-white/[0.08] bg-white/[0.03] text-sm font-medium text-slate-300 hover:bg-white/10 active:scale-95 transition"
                >
                  {lang === 'ar' ? 'مسح' : 'Del'}
                </button>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (pin.length < 4) handlePinCheck(pin + d);
                }}
                className="font-num min-h-[52px] rounded-2xl border border-white/[0.08] bg-white/[0.04] text-lg font-semibold text-white hover:bg-blue-600/20 active:scale-95 transition"
              >
                {d}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={bioBusy}
          onClick={handleBiometric}
          className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
        >
          <Fingerprint className="h-4 w-4" />
          {bioBusy
            ? lang === 'ar'
              ? 'جاري التحقق...'
              : 'Verifying...'
            : lang === 'ar'
            ? 'الفتح بالبصمة (WebAuthn)'
            : 'Unlock with Biometrics (WebAuthn)'}
        </button>
      </div>
    </div>
  );
};
