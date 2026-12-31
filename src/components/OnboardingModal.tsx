import React, { useState, useEffect } from 'react';
import { BrandLogo } from './BrandMark';

interface OnboardingModalProps {
  lang: 'ar' | 'en';
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ lang }) => {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 4400);

    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, 5000);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#0A1328] via-[#0B1733] to-[#060B18] transition-opacity duration-700 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Top ambient glow */}
      <div className="pointer-events-none absolute -top-24 h-80 w-80 rounded-full bg-[#D4AF37]/15 blur-3xl animate-pulse" />
      <div className="pointer-events-none absolute top-1/3 h-64 w-64 rounded-full bg-blue-500/15 blur-3xl" />

      <div className="h-12" />

      {/* Center Animated Logo & Brand Title */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="relative flex items-center justify-center">
          <div className="absolute h-32 w-32 rounded-full border border-[#D4AF37]/30 animate-ping" style={{ animationDuration: '2.5s' }} />
          <div className="absolute h-28 w-28 rounded-full bg-[#D4AF37]/20 blur-xl animate-pulse" />
          <div className="relative transform transition-transform duration-1000 scale-100 animate-bounce" style={{ animationDuration: '2.8s' }}>
            <BrandLogo size={96} className="drop-shadow-[0_10px_30px_rgba(212,175,55,0.45)]" />
          </div>
        </div>

        <h1 className="mt-6 bg-gradient-to-r from-[#F9E79F] via-[#D4AF37] to-[#F1C40F] bg-clip-text text-3xl font-black tracking-wide text-transparent">
          {lang === 'ar' ? 'جمعيّتي' : 'Jamiyati'}
        </h1>
        <p className="mt-2 text-xs font-medium tracking-wider text-blue-200/80">
          {lang === 'ar' ? 'إدارة ذكية وآمنة لجمعياتك المالية' : 'Smart & Secure Savings Management'}
        </p>

        {/* Sleek 5-second progress bar */}
        <div className="mt-7 h-1 w-44 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] via-[#F9E79F] to-[#D4AF37]"
            style={{
              animation: 'jamiyatiSplashBar 4.8s ease-out forwards',
            }}
          />
        </div>
      </div>

      {/* Bottom Animated Dotted Wave Mesh (NAB-inspired luxury wave) */}
      <div className="relative w-full overflow-hidden pt-6">
        <svg
          viewBox="0 0 1440 320"
          className="h-44 w-full opacity-55 animate-pulse"
          style={{ animationDuration: '3.2s' }}
          preserveAspectRatio="none"
        >
          <defs>
            <pattern id="goldDots" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="3" r="1.5" fill="#93C5FD" fillOpacity="0.65" />
            </pattern>
            <linearGradient id="waveLine" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#D4AF37" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path
            fill="url(#goldDots)"
            d="M0,160 C320,280 560,40 920,170 C1180,260 1320,140 1440,120 L1440,320 L0,320 Z"
          />
          <path
            fill="none"
            stroke="url(#waveLine)"
            strokeWidth="2.5"
            d="M0,175 C340,295 580,55 940,185 C1200,275 1330,155 1440,135"
          />
          <path
            fill="none"
            stroke="url(#waveLine)"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            d="M0,210 C360,310 620,95 980,215 C1220,290 1350,185 1440,165"
          />
        </svg>

        <p className="absolute bottom-4 inset-x-0 text-center text-[11px] font-medium text-slate-400/80">
          {lang === 'ar' ? 'الإصدار v1.0.0 • حماية بنكية مشفّرة' : 'v1.0.0 • Encrypted Bank-Grade Security'}
        </p>
      </div>

      <style>{`
        @keyframes jamiyatiSplashBar {
          0% { width: 0%; }
          100% { width: 100%; }
        }
      `}</style>
    </div>
  );
};
