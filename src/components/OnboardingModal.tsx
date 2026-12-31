import React, { useState, useEffect } from 'react';
import { ShieldCheck, Users, CalendarCheck, Sparkles, ArrowLeft, ArrowRight } from 'lucide-react';
import { BrandLogo } from './BrandMark';

const ONBOARDING_KEY = 'jamiyati_onboarding_done_v1';

interface OnboardingModalProps {
  lang: 'ar' | 'en';
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ lang }) => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(ONBOARDING_KEY)) {
        setOpen(true);
      }
    } catch {
      setOpen(false);
    }
  }, []);

  const finish = () => {
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {}
    setOpen(false);
  };

  if (!open) return null;

  const slides = [
    {
      icon: <Users className="h-8 w-8 text-[#D4AF37]" />,
      titleAr: 'نظّم جمعيّتك بذكاء واحترافية',
      titleEn: 'Organize Your Savings Group Smartly',
      descAr: 'أنشئ جمعياتك في ثوانٍ، وحدد قيمة السهم، وعدد الأعضاء، وتابع كل التفاصيل في مكان واحد.',
      descEn: 'Create savings groups in seconds, set share amounts, and manage members effortlessly.',
    },
    {
      icon: <CalendarCheck className="h-8 w-8 text-[#D4AF37]" />,
      titleAr: 'شفافية كاملة في الأدوار والدفعات',
      titleEn: 'Full Transparency in Turns & Payments',
      descAr: 'ترتيب تلقائي وعادل للأدوار مع تنبيهات الدفع وسجل واضح لكل عملية استلام وتسليم.',
      descEn: 'Automatic fair turn order with payment alerts and clear records for every transaction.',
    },
    {
      icon: <ShieldCheck className="h-8 w-8 text-[#D4AF37]" />,
      titleAr: 'حماية بنكية وخصوصية تامة',
      titleEn: 'Bank-Grade Security & Privacy',
      descAr: 'قفل بالبصمة والرمز السري (PIN) ونسخ احتياطي مشفّر (AES-256) لحماية بياناتك بالكامل.',
      descEn: 'Biometric & PIN lock plus encrypted (AES-256) backups to keep your data safe.',
    },
  ];

  const current = slides[step];
  const isLast = step === slides.length - 1;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0B0F17]/95 p-4 backdrop-blur-md">
      <div className="glass-panel relative w-full max-w-sm rounded-3xl border border-[#D4AF37]/30 p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={finish}
          className="absolute top-4 end-4 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-400 hover:bg-white/10 hover:text-white"
        >
          {lang === 'ar' ? 'تخطي' : 'Skip'}
        </button>

        <BrandLogo size={56} className="mx-auto mb-4" />

        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10">
          {current.icon}
        </div>

        <h2 className="text-lg font-extrabold text-white">
          {lang === 'ar' ? current.titleAr : current.titleEn}
        </h2>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
          {lang === 'ar' ? current.descAr : current.descEn}
        </p>

        {/* Dots */}
        <div className="my-5 flex items-center justify-center gap-2">
          {slides.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${
                i === step ? 'w-6 bg-[#D4AF37]' : 'w-2 bg-white/20'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
          className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#B89225] px-4 text-sm font-bold text-[#0B0F17] shadow-lg"
        >
          {isLast ? (
            <>
              <Sparkles className="h-4 w-4" />
              <span>{lang === 'ar' ? 'ابدأ استخدام جمعيّتي' : 'Get Started'}</span>
            </>
          ) : (
            <>
              <span>{lang === 'ar' ? 'التالي' : 'Next'}</span>
              {lang === 'ar' ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
