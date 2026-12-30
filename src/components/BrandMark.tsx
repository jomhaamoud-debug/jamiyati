import React, { useState } from 'react';
import { Download, Lock, ShieldCheck, WifiOff, RefreshCw, X, Share } from 'lucide-react';
import { Language } from '../types';
import { COPYRIGHT_AR, COPYRIGHT_EN, DUA_TAWAKKUL, DUA_TAWAKKUL_EN, t } from '../i18n';
import { APP_ICON_SRC } from '../data/seed';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const BrandLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 36,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#172D6E] to-[#0B0F17] shadow-lg shadow-blue-500/25 flex items-center justify-center ${className}`}
    >
      {!imgFailed ? (
        <img
          src={APP_ICON_SRC}
          alt="جمعيّتي | Jamiyati"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full scale-110 object-cover"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="h-4/5 w-4/5 drop-shadow-[0_0_6px_rgba(59,130,246,0.75)]" aria-hidden="true">
          <path d="M8 29l8-5 7 14-8 5zM56 29l-8-5-7 14 8 5z" fill="#D4AF37" stroke="#60A5FA" strokeWidth="1.8" strokeLinejoin="round" />
          <path
            d="M21 28l8-5c3-1.6 6.5-1.6 9.5 0l4 2.5-6.5 5.5c-2.6 2.2-6.5 2.2-9 0l-2-1.6-6 3.8 11 12.5c3 3 7.5 3.2 10.7.6l7-5.5c2.8-2.2 3.2-6.3.9-9.1l-6-7.2"
            fill="#E5C158"
            stroke="#60A5FA"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
};

export const FaithRibbon: React.FC<{ lang: Language; compact?: boolean }> = ({
  lang,
  compact = false,
}) => {
  return (
    <div
      className={`flex items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/25 bg-gradient-to-r from-[#D4AF37]/[0.06] via-[#1E3A8A]/20 to-[#D4AF37]/[0.06] text-center ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <span className="font-medium leading-relaxed text-[#F1D57A]">
        {lang === 'ar' ? DUA_TAWAKKUL : DUA_TAWAKKUL_EN}
      </span>
    </div>
  );
};

export const CopyrightFooter: React.FC<{ lang: Language; className?: string }> = ({
  lang,
  className = '',
}) => (
  <footer
    className={`w-full border-t border-white/[0.06] bg-[#090D14] px-4 py-4 text-center text-[11px] leading-relaxed text-slate-400 ${className}`}
  >
    <p className="mx-auto max-w-4xl">{lang === 'ar' ? COPYRIGHT_AR : COPYRIGHT_EN}</p>
  </footer>
);

export const OfflineBanner: React.FC<{
  lang: Language;
  isOnline: boolean;
  queuedCount: number;
  onSync: () => void;
}> = ({ lang, isOnline, queuedCount, onSync }) => {
  const dict = t(lang);
  if (isOnline && queuedCount === 0) return null;

  return (
    <div className="no-print mx-auto mb-3 flex max-w-6xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          {!isOnline
            ? dict.offlineBanner
            : lang === 'ar'
            ? `توجد ${queuedCount} رسالة بانتظار المزامنة.`
            : `${queuedCount} queued message(s) waiting to sync.`}
        </span>
      </div>
      {isOnline && queuedCount > 0 && (
        <button
          onClick={onSync}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1 font-medium text-amber-100 hover:bg-amber-500/30 transition whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {dict.syncNow}
        </button>
      )}
    </div>
  );
};

export const PWAInstallButton: React.FC<{ lang: Language; fullWidth?: boolean }> = ({
  lang,
  fullWidth = false,
}) => {
  const dict = t(lang);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-blue-600/20 px-3.5 py-2 text-xs font-medium text-blue-100 hover:bg-blue-600/30 transition whitespace-nowrap shrink-0 ${
          fullWidth ? 'w-full py-2.5 text-sm' : ''
        }`}
      >
        <Download className="h-4 w-4" />
        {dict.installApp}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition whitespace-nowrap shrink-0 ${
            fullWidth ? 'w-full py-2.5 text-sm' : ''
          }`}
        >
          <Share className="h-4 w-4" />
          {dict.installIOS}
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="glass-panel w-full max-w-sm rounded-3xl p-6 text-slate-100">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  {lang === 'ar' ? 'تثبيت جمعيّتي على آيفون / آيباد' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label={dict.close}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {lang === 'ar'
                  ? '1. اضغط على زر المشاركة (Share) أسفل متصفح Safari.\n2. اختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                  : '1. Tap the Share button in Safari.\n2. Scroll down and tap Add to Home Screen.'}
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="royal-btn mt-5 w-full rounded-xl py-2.5 text-sm font-semibold text-white"
              >
                {dict.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const SecurityNoteChip: React.FC<{ lang: Language }> = ({ lang }) => {
  const dict = t(lang);
  return (
    <span className="hidden items-center gap-1.5 text-xs text-slate-400 md:inline-flex whitespace-nowrap shrink-0">
      <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
      {dict.taglineHeader}
    </span>
  );
};

export const TrustBadgeRow: React.FC<{ lang: Language }> = ({ lang }) => {
  const dict = t(lang);
  return (
    <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
      <ShieldCheck className="h-4 w-4 text-emerald-400" />
      <span>{dict.welcomeTagline}</span>
    </div>
  );
};
