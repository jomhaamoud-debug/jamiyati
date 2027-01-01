import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dices,
  CalendarClock,
  X,
  Trophy,
  Sparkles,
  CheckCircle2,
  Volume2,
  Square,
  Users,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Radio,
  MessageSquare,
} from 'lucide-react';
import { GroupData, GroupMember, Language, LiveDrawState } from '../types';
import {
  buildDrawWinnerSmsText,
  formatLyd,
  getGroupSmsRecipients,
  openGroupSms,
} from '../utils/storage';
import { speakText, stopSpeaking } from '../utils/speech';

/* ---------------- Helpers ---------------- */
function formatCountdownParts(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { diff, days, hours, minutes, seconds, isDue: diff === 0 };
}

function toLocalDatetimeInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const WHEEL_COLORS = [
  '#1E3A8A', // royal blue
  '#0F172A', // deep charcoal
  '#1D4ED8', // bright royal
  '#115E59', // deep emerald teal
  '#312E81', // indigo
  '#92400E', // warm bronze gold
  '#0C4A6E', // deep sky
  '#1E293B', // slate charcoal
];

/* ---------------- Shared Live Countdown Banner (Chat & Rotation) ---------------- */
export const DrawCountdownBanner: React.FC<{
  lang: Language;
  group: GroupData;
  isAdmin: boolean;
  compact?: boolean;
  onOpenSchedule: () => void;
  onOpenLiveDraw: () => void;
}> = ({ lang, group, isAdmin, compact = false, onOpenSchedule, onOpenLiveDraw }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const nextDrawAt = typeof group.nextDrawAt === 'number' && group.nextDrawAt > 0 ? group.nextDrawAt : null;
  const isLiveSpinning =
    group.liveDraw?.status === 'spinning' &&
    Date.now() - group.liveDraw.startedAt < (group.liveDraw.durationMs || 5200) + 1500;

  useEffect(() => {
    if (!nextDrawAt && !isLiveSpinning) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [nextDrawAt, isLiveSpinning]);

  const eligibleCount = useMemo(
    () => group.members.filter((m) => !m.hasReceivedPayout).length,
    [group.members]
  );
  const receivedCount = group.members.length - eligibleCount;

  if (!nextDrawAt && !isLiveSpinning && !isAdmin) return null;
  if (!nextDrawAt && !isLiveSpinning && compact) return null;

  const countdown = nextDrawAt ? formatCountdownParts(nextDrawAt, nowMs) : null;
  const formattedDate = nextDrawAt
    ? new Date(nextDrawAt).toLocaleString(lang === 'ar' ? 'ar-LY' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div
      className={`w-full max-w-full overflow-hidden rounded-2xl border p-3.5 transition ${
        isLiveSpinning
          ? 'border-[#F1D57A]/70 bg-gradient-to-br from-[#D4AF37]/25 via-[#1E3A8A]/45 to-[#0B0F17] shadow-lg shadow-[#D4AF37]/15'
          : nextDrawAt
          ? 'border-[#D4AF37]/40 bg-gradient-to-br from-[#162036]/95 via-[#121826]/95 to-[#0B0F17]'
          : 'border-white/10 bg-[#121826]/80'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isLiveSpinning ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-100 animate-pulse">
                <Radio className="h-3 w-3" />
                {lang === 'ar' ? 'سحب حي الآن!' : 'LIVE DRAW NOW!'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F1D57A]">
                <CalendarClock className="h-4 w-4 shrink-0" />
                {nextDrawAt
                  ? lang === 'ar'
                    ? '📌 موعد القرعة الشهرية القادمة'
                    : '📌 Next Monthly Live Draw'
                  : lang === 'ar'
                  ? '🎲 القرعة الشهرية الحية'
                  : '🎲 Live Monthly Draw'}
              </span>
            )}
          </div>

          {nextDrawAt ? (
            <p className="text-xs text-slate-200">
              {formattedDate}{' '}
              <span className="text-slate-400">
                •{' '}
                {lang === 'ar'
                  ? `المؤهلون: ${eligibleCount} | المستبعدون (استلموا): ${receivedCount}`
                  : `Eligible: ${eligibleCount} | Excluded (paid): ${receivedCount}`}
              </span>
            </p>
          ) : (
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? `المؤهلون للسحب: ${eligibleCount} عضو (يُستبعد من استلم تلقائياً)`
                : `Eligible for draw: ${eligibleCount} member(s) (auto-excludes paid)`}
            </p>
          )}
        </div>

        {/* Countdown Boxes */}
        {countdown && !isLiveSpinning && (
          <div className="flex shrink-0 items-center gap-1.5 self-start sm:self-center" dir="ltr">
            {countdown.isDue ? (
              <span className="rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-100 animate-pulse">
                {lang === 'ar' ? 'حان موعد السحب!' : 'Draw Time!'}
              </span>
            ) : (
              [
                { v: countdown.days, l: lang === 'ar' ? 'ي' : 'D' },
                { v: countdown.hours, l: lang === 'ar' ? 'س' : 'H' },
                { v: countdown.minutes, l: lang === 'ar' ? 'د' : 'M' },
                { v: countdown.seconds, l: lang === 'ar' ? 'ث' : 'S' },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="flex min-w-[40px] flex-col items-center rounded-xl border border-[#D4AF37]/30 bg-black/35 px-1.5 py-1"
                >
                  <span className="font-num text-sm font-bold leading-none text-[#F1D57A]">
                    {String(item.v).padStart(2, '0')}
                  </span>
                  <span className="mt-0.5 text-[9px] text-slate-400">{item.l}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenLiveDraw}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition sm:flex-none ${
            isLiveSpinning || (countdown?.isDue && eligibleCount > 0)
              ? 'bg-gradient-to-r from-[#D4AF37] via-[#F1D57A] to-[#D4AF37] text-[#0B0F17] shadow-md hover:brightness-110'
              : 'royal-btn text-white'
          }`}
        >
          <Dices className={`h-4 w-4 shrink-0 ${isLiveSpinning ? 'animate-spin' : ''}`} />
          <span>
            {isLiveSpinning
              ? lang === 'ar'
                ? 'مشاهدة السحب الحي الآن 🎲'
                : 'Watch Live Draw 🎲'
              : isAdmin
              ? lang === 'ar'
                ? 'غرفة القرعة / ابدأ السحب 🎲'
                : 'Draw Room / Start 🎲'
              : lang === 'ar'
              ? 'دخول غرفة القرعة الحية'
              : 'Open Live Draw Room'}
          </span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenSchedule}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {nextDrawAt
                ? lang === 'ar'
                  ? 'تعديل الموعد'
                  : 'Edit Time'
                : lang === 'ar'
                ? 'تحديد موعد القرعة'
                : 'Schedule Draw'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

/* ---------------- Schedule Draw Date/Time Modal ---------------- */
export const ScheduleDrawModal: React.FC<{
  lang: Language;
  group: GroupData;
  onClose: () => void;
  onSave: (timestampMs: number | null) => void;
}> = ({ lang, group, onClose, onSave }) => {
  const defaultMs =
    typeof group.nextDrawAt === 'number' && group.nextDrawAt > Date.now()
      ? group.nextDrawAt
      : Date.now() + 24 * 60 * 60 * 1000;
  const [dateTimeVal, setDateTimeVal] = useState(toLocalDatetimeInputValue(defaultMs));
  const [error, setError] = useState('');

  const applyPreset = (offsetHours: number, fixedHour?: number) => {
    const d = new Date();
    if (typeof fixedHour === 'number') {
      d.setHours(fixedHour, 0, 0, 0);
      if (offsetHours >= 24) d.setDate(d.getDate() + Math.floor(offsetHours / 24));
      if (d.getTime() <= Date.now() + 60_000) d.setDate(d.getDate() + 1);
    } else {
      d.setTime(Date.now() + offsetHours * 3600 * 1000);
      d.setSeconds(0, 0);
    }
    setDateTimeVal(toLocalDatetimeInputValue(d.getTime()));
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(dateTimeVal).getTime();
    if (!Number.isFinite(parsed) || parsed <= Date.now() - 60_000) {
      setError(
        lang === 'ar'
          ? 'يرجى اختيار تاريخ ووقت في المستقبل لإجراء القرعة.'
          : 'Please choose a future date and time for the draw.'
      );
      return;
    }
    onSave(parsed);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <CalendarClock className="h-5 w-5 text-[#F1D57A]" />
            {lang === 'ar' ? 'تحديد موعد القرعة الشهرية' : 'Schedule Monthly Live Draw'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {lang === 'ar'
            ? 'عند الحفظ سيظهر عداد تنازلي وإشعار مثبت في أعلى دردشة الجروب لتنبيه جميع الأعضاء بحضور السحب الحي.'
            : 'Saving will pin a live countdown notice at the top of the group chat to alert all members.'}
        </p>

        {/* Quick Presets */}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyPreset(0, 21)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
          >
            {lang === 'ar' ? 'اليوم 9:00 م' : 'Tonight 9 PM'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(24, 20)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
          >
            {lang === 'ar' ? 'غداً 8:00 م' : 'Tomorrow 8 PM'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset(24 * 7, 20)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
          >
            {lang === 'ar' ? 'بعد أسبوع' : 'In 7 days'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'التاريخ والساعة' : 'Date & Time'}
            </label>
            <input
              type="datetime-local"
              value={dateTimeVal}
              onChange={(e) => {
                setDateTimeVal(e.target.value);
                setError('');
              }}
              dir="ltr"
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0B0F17] px-3 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              required
            />
          </div>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex flex-wrap gap-2 pt-2">
            {group.nextDrawAt && (
              <button
                type="button"
                onClick={() => {
                  onSave(null);
                  onClose();
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3 text-xs font-semibold text-red-200 hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'إلغاء الموعد' : 'Clear'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="royal-btn inline-flex min-h-[42px] flex-[2] items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white"
            >
              <CalendarClock className="h-4 w-4" />
              {lang === 'ar' ? 'حفظ وتثبيت الإشعار' : 'Save & Pin Notice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Animated SVG Prize Wheel ---------------- */
const SpinningWheel: React.FC<{
  participants: Array<{ id: string; name: string }>;
  rotationDeg: number;
  durationMs: number;
  spinning: boolean;
}> = ({ participants, rotationDeg, durationMs, spinning }) => {
  const count = participants.length;
  const radius = 140;
  const cx = 150;
  const cy = 150;
  const sliceAngle = count > 0 ? 360 / count : 360;

  return (
    <div className="relative mx-auto flex h-[280px] w-[280px] items-center justify-center sm:h-[310px] sm:w-[310px]">
      {/* Top stationary golden pointer */}
      <div
        aria-hidden="true"
        className="absolute top-0 z-20 -translate-y-1.5 drop-shadow-[0_4px_10px_rgba(212,175,55,0.65)]"
      >
        <div
          className="h-0 w-0 border-x-[13px] border-t-[24px] border-x-transparent border-t-[#F1D57A]"
        />
      </div>

      {/* Outer golden rim glow */}
      <div
        className={`relative h-full w-full rounded-full border-4 border-[#D4AF37]/80 p-1 shadow-[0_0_40px_rgba(212,175,55,0.22)] transition-shadow ${
          spinning ? 'shadow-[0_0_55px_rgba(241,213,122,0.45)]' : ''
        }`}
      >
        <svg
          viewBox="0 0 300 300"
          className="h-full w-full rounded-full"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: spinning
              ? `transform ${durationMs}ms cubic-bezier(0.14, 0.82, 0.12, 1)`
              : 'transform 0.3s ease-out',
          }}
        >
          {count === 1 ? (
            <>
              <circle cx={cx} cy={cy} r={radius} fill={WHEEL_COLORS[0]} stroke="#D4AF37" strokeWidth="2" />
              <text
                x={cx}
                y={cy - 45}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="14"
                fontWeight="700"
              >
                {participants[0].name.slice(0, 16)}
              </text>
            </>
          ) : (
            participants.map((p, i) => {
              const startAngle = ((i * sliceAngle - 90) * Math.PI) / 180;
              const endAngle = (((i + 1) * sliceAngle - 90) * Math.PI) / 180;
              const x1 = cx + radius * Math.cos(startAngle);
              const y1 = cy + radius * Math.sin(startAngle);
              const x2 = cx + radius * Math.cos(endAngle);
              const y2 = cy + radius * Math.sin(endAngle);
              const largeArc = sliceAngle > 180 ? 1 : 0;
              const path = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
              const midDeg = i * sliceAngle + sliceAngle / 2 - 90;
              const labelLen = count > 10 ? 9 : count > 6 ? 12 : 15;
              const shortName = p.name.length > labelLen ? `${p.name.slice(0, labelLen - 1)}…` : p.name;
              const fontSize = count > 12 ? 9.5 : count > 8 ? 11 : 12.5;

              return (
                <g key={p.id}>
                  <path
                    d={path}
                    fill={WHEEL_COLORS[i % WHEEL_COLORS.length]}
                    stroke="#D4AF37"
                    strokeOpacity="0.6"
                    strokeWidth="1.4"
                  />
                  <text
                    x={cx + radius * 0.62}
                    y={cy + 4}
                    fill="#F8FAFC"
                    fontSize={fontSize}
                    fontWeight="700"
                    textAnchor="middle"
                    transform={`rotate(${midDeg} ${cx} ${cy})`}
                  >
                    {shortName}
                  </text>
                </g>
              );
            })
          )}
          <circle cx={cx} cy={cy} r="28" fill="#0B0F17" stroke="#F1D57A" strokeWidth="3" />
        </svg>

        {/* Center icon */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Dices className={`h-6 w-6 text-[#F1D57A] ${spinning ? 'animate-spin' : ''}`} />
        </div>
      </div>
    </div>
  );
};

/* ---------------- Main Live Draw Theater Modal ---------------- */
export const LiveDrawModal: React.FC<{
  lang: Language;
  group: GroupData;
  isAdmin: boolean;
  hideSensitiveInfo: boolean;
  onStartLiveDraw: () => LiveDrawState | null;
  onFinalizeLiveDraw: (draw: LiveDrawState) => void;
  onOpenSchedule: () => void;
  onOpenArchiveNewCycle: () => void;
  onBroadcastSms?: (message: string, count: number) => void;
  onClose: () => void;
}> = ({
  lang,
  group,
  isAdmin,
  hideSensitiveInfo,
  onStartLiveDraw,
  onFinalizeLiveDraw,
  onOpenSchedule,
  onOpenArchiveNewCycle,
  onBroadcastSms,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'wheel' | 'cards'>('wheel');
  const [activeDraw, setActiveDraw] = useState<LiveDrawState | null>(null);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'winner'>('idle');
  const [rotationDeg, setRotationDeg] = useState(0);
  const [activeCardName, setActiveCardName] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const finalizedDrawIdRef = useRef<string | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const cardIntervalRef = useRef<number | null>(null);

  const eligibleMembers = useMemo(
    () => group.members.filter((m) => !m.hasReceivedPayout).sort((a, b) => a.turnOrder - b.turnOrder),
    [group.members]
  );
  const receivedMembers = useMemo(
    () => group.members.filter((m) => m.hasReceivedPayout).sort((a, b) => a.turnOrder - b.turnOrder),
    [group.members]
  );

  // Participants snapshot during an active spin (so wheel keeps exact names until reveal finishes!)
  const drawParticipants = useMemo(() => {
    if (activeDraw && activeDraw.eligibleIds.length > 0) {
      const map = new Map(group.members.map((m) => [m.id, m]));
      const list = activeDraw.eligibleIds
        .map((id) => map.get(id))
        .filter((m): m is GroupMember => Boolean(m))
        .map((m) => ({ id: m.id, name: m.name }));
      if (list.length > 0) return list;
    }
    return eligibleMembers.map((m) => ({ id: m.id, name: m.name }));
  }, [activeDraw, group.members, eligibleMembers]);

  const totalShares = useMemo(() => group.members.reduce((sum, m) => sum + m.shareType, 0), [group.members]);
  const fullPool = totalShares * group.shareAmount;

  const triggerSpinAnimation = (draw: LiveDrawState) => {
    const map = new Map(group.members.map((m) => [m.id, m]));
    const participants = draw.eligibleIds
      .map((id) => map.get(id))
      .filter((m): m is GroupMember => Boolean(m));
    if (participants.length === 0) return;

    const winnerIdx = Math.max(
      0,
      participants.findIndex((p) => p.id === draw.winnerId)
    );
    const sliceAngle = 360 / participants.length;
    // Slice center sits at (winnerIdx * sliceAngle + sliceAngle/2) degrees clockwise from top.
    // Rotating clockwise by `targetMod` brings it directly under the top pointer (0 deg).
    const targetMod = (360 - (winnerIdx * sliceAngle + sliceAngle / 2)) % 360;
    const baseTurns = 6 * 360;

    setActiveDraw(draw);
    setPhase('spinning');
    setRotationDeg((prev) => {
      const normalizedPrev = ((prev % 360) + 360) % 360;
      const delta = (targetMod - normalizedPrev + 360) % 360;
      return prev + baseTurns + delta;
    });

    if (cardIntervalRef.current) window.clearInterval(cardIntervalRef.current);
    let idx = 0;
    cardIntervalRef.current = window.setInterval(() => {
      setActiveCardName(participants[idx % participants.length].name);
      idx += 1;
    }, 95);

    const remainingMs = draw.durationMs || 5200;
    
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => {
      if (cardIntervalRef.current) {
        window.clearInterval(cardIntervalRef.current);
        cardIntervalRef.current = null;
      }
      setActiveCardName(draw.winnerName);
      setPhase('winner');
      if (finalizedDrawIdRef.current !== draw.drawId) {
        finalizedDrawIdRef.current = draw.drawId;
        onFinalizeLiveDraw(draw);
      }
    }, remainingMs);
  };

  // Sync if another member/admin started a live draw while this modal is open (or when opened mid-spin)
    useEffect(() => {
    const remote = group.liveDraw;
    if (!remote) return;
    if (remote.status === 'spinning') {
      if (activeDraw?.drawId !== remote.drawId) {
        triggerSpinAnimation(remote);
      }
    } else if (
      (remote.status === 'completed' || remote.status === 'winner') &&
      remote.winnerName &&
      activeDraw?.drawId === remote.drawId &&
      phase !== 'winner'
    ) {
      setActiveDraw(remote);
      setActiveCardName(remote.winnerName);
      setPhase('winner');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.liveDraw?.drawId, group.liveDraw?.status]);


  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      if (cardIntervalRef.current) window.clearInterval(cardIntervalRef.current);
      stopSpeaking();
    };
  }, []);

  const handleStartClick = () => {
    if (!isAdmin || phase === 'spinning' || eligibleMembers.length === 0) return;
    const draw = onStartLiveDraw();
    if (draw) {
      triggerSpinAnimation(draw);
    }
  };

  const handleSpeakWinner = () => {
    if (!activeDraw) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text =
      lang === 'ar'
        ? `مبروك! وقع اختيار القرعة العادلة الحية في جمعية ${group.name} على ${activeDraw.winnerName} لدور ${activeDraw.winnerMonthLabelAr}. وقد تم نقله تلقائياً إلى قائمة استلموا الجمعية واستبعاده من السحوبات القادمة.`
        : `Congratulations! The live fair draw for ${group.name} selected ${activeDraw.winnerName} for ${activeDraw.winnerMonthLabelEn}. They have been automatically moved to the received list and excluded from future draws.`;
    setSpeaking(true);
    speakText(text, lang, () => setSpeaking(false));
  };

  const handleResetForNext = () => {
    setActiveDraw(null);
    setPhase('idle');
    setActiveCardName('');
    stopSpeaking();
    setSpeaking(false);
  };

  const winnerMember = activeDraw
    ? group.members.find((m) => m.id === activeDraw.winnerId)
    : undefined;
  const winnerPoolEst = winnerMember
    ? Math.min(fullPool, winnerMember.shareType * group.shareAmount * group.members.length)
    : fullPool;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-4"
      onClick={phase === 'spinning' ? undefined : onClose}
    >
      <div
        className="glass-panel relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border-[#D4AF37]/35 p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-white sm:text-lg">
                <Dices className="h-5 w-5 text-[#F1D57A]" />
                {lang === 'ar' ? 'القرعة الشهرية العادلة الحية' : 'Live Monthly Fair Draw'}
              </h2>
              {phase === 'spinning' && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-red-400/50 bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-100 animate-pulse">
                  <Radio className="h-3 w-3" />
                  {lang === 'ar' ? 'مباشر أمام الجميع' : 'LIVE'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {group.name} •{' '}
              {lang === 'ar'
                ? 'سحب عشوائي آمن يمنع تكرار المستلمين تلقائياً'
                : 'Fair draw that automatically excludes past recipients'}
            </p>
          </div>
          <button
            type="button"
            disabled={phase === 'spinning'}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Toggle: Wheel vs Cards */}
        {drawParticipants.length > 0 && phase !== 'winner' && (
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('wheel')}
              className={`min-h-[34px] rounded-xl border px-3.5 text-xs font-semibold transition ${
                viewMode === 'wheel'
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#F1D57A]'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {lang === 'ar' ? 'عجلة الحظ 🎡' : 'Wheel 🎡'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`min-h-[34px] rounded-xl border px-3.5 text-xs font-semibold transition ${
                viewMode === 'cards'
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/20 text-[#F1D57A]'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {lang === 'ar' ? 'بطاقات متقلبة 🃏' : 'Card Reel 🃏'}
            </button>
          </div>
        )}

        {/* Stage */}
        <div className="mt-4 rounded-3xl border border-white/[0.08] bg-[#0B0F17]/80 p-4 sm:p-5">
          {phase === 'winner' && activeDraw ? (
            <div className="relative overflow-hidden py-4 text-center">
              <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#F1D57A] bg-gradient-to-br from-[#D4AF37]/30 to-blue-600/30 shadow-[0_0_35px_rgba(241,213,122,0.45)]">
                <Trophy className="h-8 w-8 text-[#F1D57A]" />
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F1D57A]">
                <Sparkles className="h-4 w-4" />
                {lang === 'ar' ? 'مبروك الفوز بدور هذا الشهر!' : 'Winner of This Month’s Turn!'}
                <Sparkles className="h-4 w-4" />
              </p>
              <h3 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">
                {activeDraw.winnerName}
              </h3>
              <p className="mt-1.5 text-sm font-medium text-blue-200">
                {lang === 'ar' ? activeDraw.winnerMonthLabelAr : activeDraw.winnerMonthLabelEn} •{' '}
                <span className="font-num font-bold text-[#F1D57A]">
                  {hideSensitiveInfo ? '******' : formatLyd(winnerPoolEst)}{' '}
                  {lang === 'ar' ? 'د.ل' : 'LYD'}
                </span>
              </p>

              <div className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-100">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  {lang === 'ar'
                    ? 'تم نقله تلقائياً إلى قائمة «استلموا الجمعية 💰» واستبعاده من السحوبات القادمة.'
                    : 'Automatically moved to «Received 💰» and excluded from future draws.'}
                </span>
              </div>

              {isAdmin && (
                <div className="mx-auto mt-4 max-w-md">
                  <button
                    type="button"
                    onClick={() => {
                      const body = buildDrawWinnerSmsText(
                        group.name,
                        activeDraw.winnerName,
                        lang === 'ar' ? activeDraw.winnerMonthLabelAr : activeDraw.winnerMonthLabelEn,
                        hideSensitiveInfo ? undefined : winnerPoolEst,
                        lang
                      );
                      const result = openGroupSms(group, body);
                      if (onBroadcastSms) {
                        onBroadcastSms(body, result.count);
                      }
                    }}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-600/90 px-4 text-xs font-extrabold text-white shadow-lg shadow-emerald-950/50 hover:bg-emerald-500 transition sm:text-sm"
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? `📩 إرسال رسالة SMS جماعية لكل أعضاء الجروب (${getGroupSmsRecipients(group).length})`
                        : `📩 Send Group SMS to All Members (${getGroupSmsRecipients(group).length})`}
                    </span>
                  </button>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakWinner}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 text-xs font-semibold text-sky-100 hover:bg-sky-500/25"
                >
                  {speaking ? <Square className="h-3.5 w-3.5 fill-current" /> : <Volume2 className="h-4 w-4" />}
                  {speaking
                    ? lang === 'ar'
                      ? 'إيقاف الصوت'
                      : 'Stop Voice'
                    : lang === 'ar'
                    ? '🔊 إعلان صوتي للفائز'
                    : '🔊 Announce Winner'}
                </button>
                {isAdmin && eligibleMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetForNext}
                    className="royal-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white"
                  >
                    <Dices className="h-4 w-4" />
                    {lang === 'ar' ? 'السحب للشهر التالي' : 'Next Month Draw'}
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSchedule();
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20"
                  >
                    <CalendarClock className="h-4 w-4" />
                    {lang === 'ar' ? 'جدولة القرعة القادمة' : 'Schedule Next'}
                  </button>
                )}
              </div>
            </div>
          ) : eligibleMembers.length === 0 && phase === 'idle' ? (
            <div className="py-8 text-center">
              <Trophy className="mx-auto h-12 w-12 text-[#F1D57A]" />
              <h3 className="mt-3 text-lg font-bold text-white">
                {lang === 'ar'
                  ? 'ما شاء الله! جميع الأعضاء استلموا أدوارهم 💰'
                  : 'All members have received their payouts! 💰'}
              </h3>
              <p className="mt-1.5 text-xs text-slate-400">
                {lang === 'ar'
                  ? 'تم استبعاد كل الأعضاء المستلمين لمنع التكرار. يمكنك إغلاق الدورة وأرشفتها لبدء دورة جديدة.'
                  : 'All recipients are excluded to prevent duplicates. Close & archive to start a new cycle.'}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenArchiveNewCycle();
                  }}
                  className="royal-btn mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  {lang === 'ar' ? 'إغلاق الدورة وبدء دورة جديدة' : 'Close & Start New Cycle'}
                </button>
              )}
            </div>
          ) : viewMode === 'wheel' ? (
            <div className="space-y-4">
              <SpinningWheel
                participants={drawParticipants}
                rotationDeg={rotationDeg}
                durationMs={activeDraw?.durationMs || 5200}
                spinning={phase === 'spinning'}
              />
              {phase === 'spinning' && (
                <p className="text-center text-sm font-bold text-[#F1D57A] animate-pulse">
                  {lang === 'ar'
                    ? 'جاري دوران العجلة واختيار الفائز عشوائياً...'
                    : 'Spinning the wheel to select the winner...'}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6">
              <div
                className={`flex min-h-[120px] w-full max-w-sm flex-col items-center justify-center rounded-3xl border-2 px-6 py-5 text-center transition-all ${
                  phase === 'spinning'
                    ? 'border-[#F1D57A] bg-gradient-to-br from-blue-900/60 via-[#121826] to-[#D4AF37]/25 shadow-[0_0_40px_rgba(241,213,122,0.3)] scale-[1.02]'
                    : 'border-[#D4AF37]/40 bg-[#121826]'
                }`}
              >
                <Dices
                  className={`mb-2 h-8 w-8 text-[#F1D57A] ${phase === 'spinning' ? 'animate-spin' : ''}`}
                />
                <p className="text-xs text-slate-400">
                  {phase === 'spinning'
                    ? lang === 'ar'
                      ? 'الاسم المختار قريباً...'
                      : 'Drawing name...'
                    : lang === 'ar'
                    ? 'بطاقات السحب الحي'
                    : 'Live Card Shuffle'}
                </p>
                <p className="mt-1 text-2xl font-extrabold text-white">
                  {activeCardName || (drawParticipants[0]?.name ?? '—')}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {drawParticipants.map((p) => (
                  <span
                    key={p.id}
                    className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition ${
                      phase === 'spinning' && activeCardName === p.name
                        ? 'border-[#F1D57A] bg-[#D4AF37]/30 text-[#F1D57A] scale-105'
                        : 'border-white/10 bg-white/[0.04] text-slate-300'
                    }`}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Start Draw Primary Action */}
          {phase === 'idle' && eligibleMembers.length > 0 && (
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={handleStartClick}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F1D57A] to-[#D4AF37] px-6 text-sm font-extrabold text-[#0B0F17] shadow-lg shadow-[#D4AF37]/25 hover:brightness-110 transition"
                  >
                    <Dices className="h-5 w-5" />
                    <span>{lang === 'ar' ? 'ابدأ السحب الآن 🎲' : 'Start Live Draw Now 🎲'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSchedule}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-xs font-semibold text-slate-200 hover:bg-white/10 transition"
                  >
                    <CalendarClock className="h-4 w-4 text-[#F1D57A]" />
                    {lang === 'ar' ? 'تحديد موعد القرعة' : 'Schedule Time'}
                  </button>
                </>
              ) : (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 text-xs font-medium text-blue-100">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-blue-300" />
                  <span>
                    {lang === 'ar'
                      ? 'بانتظار ضغط الأمين على «ابدأ السحب الآن 🎲» — سيظهر الدوران هنا مباشرة.'
                      : 'Waiting for the admin to start the live draw — the spin will appear right here.'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Two Transparent Lists: Eligible vs Auto-Excluded (Already Received) */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {/* Eligible Pool */}
          <div className="rounded-2xl border border-blue-400/25 bg-blue-950/25 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-blue-200">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'الداخلون في السحب (لم يستلموا بعد)' : 'Eligible Pool (Not Paid Yet)'}
              </span>
              <span className="font-num rounded-md bg-blue-500/25 px-1.5 py-0.5 text-[11px]">
                {eligibleMembers.length}
              </span>
            </div>
            {eligibleMembers.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'لا يوجد أعضاء متبقون.' : 'No eligible members left.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {eligibleMembers.map((m) => (
                  <span
                    key={m.id}
                    className="rounded-lg border border-blue-400/20 bg-black/25 px-2.5 py-1 text-[11px] font-medium text-slate-100"
                  >
                    {m.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Excluded (Already Received Payout) */}
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/20 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-emerald-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {lang === 'ar'
                  ? 'استلموا الجمعية 💰 (مستبعدون تلقائياً)'
                  : 'Received 💰 (Auto-Excluded)'}
              </span>
              <span className="font-num rounded-md bg-emerald-500/25 px-1.5 py-0.5 text-[11px]">
                {receivedMembers.length}
              </span>
            </div>
            {receivedMembers.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'لم يستلم أي عضو بعد — كل من يقع عليه الاختيار يُنقل هنا تلقائياً.'
                  : 'None yet — selected winners automatically move here.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {receivedMembers.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100 line-through decoration-emerald-400/60"
                  >
                    {m.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
