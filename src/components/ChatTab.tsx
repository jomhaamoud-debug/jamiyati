import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Mic,
  Square,
  Pin,
  PinOff,
  Trash2,
  RotateCcw,
  BarChart3,
  Clock,
  Play,
  Pause,
  X,
  Plus,
} from 'lucide-react';
import { ChatMessage, GroupData, Language, UserSession } from '../types';
import { t } from '../i18n';
import { formatDuration } from '../utils/storage';
import {
  containsUnsafeMarkup,
  isSafeAudioDataUrl,
  MAX_AUDIO_SIZE_BYTES,
  sanitizePlainText,
  verifyAudioBlobMagicBytes,
} from '../utils/security';
import { DrawCountdownBanner } from './LiveDrawModal';
import { Check, CheckCheck } from 'lucide-react';
import { markGroupMessagesRead, fetchGroupReadReceipts, uploadChatMediaToCloud } from '../firebase/cloudSync';
const MAX_VOICE_SECONDS = 300; // 5 minutes max

interface ChatTabProps {
  lang: Language;
  group: GroupData;
  session: UserSession;
  isAdmin: boolean;
  isOnline: boolean;
  isProActive: boolean;
  onSendMessage: (msg: Omit<ChatMessage, 'id' | 'createdAt'>) => void;
  onTogglePin: (msgId: string) => void;
  onDeleteMessage: (msgId: string) => void;
  onRestoreMessage: (msgId: string) => void;
  onVotePoll: (msgId: string, optionId: string) => void;
  onOpenScheduleDraw: () => void;
  onOpenLiveDraw: () => void;
}

const VoiceBubblePlayer: React.FC<{ src?: string; duration: number }> = ({ src, duration }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
const safeAudioSrc = (src?.startsWith('https://') || isSafeAudioDataUrl(src)) ? src : undefined;
  
  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !safeAudioSrc) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  };

  return (
    <div className="flex w-full max-w-full items-center gap-3 rounded-xl bg-black/25 px-3 py-2 sm:min-w-[200px]">
      {safeAudioSrc && (
        <audio
          ref={audioRef}
          src={safeAudioSrc}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration) setProgress((el.currentTime / el.duration) * 100);
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
        />
      )}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!src}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white hover:bg-blue-400 transition disabled:opacity-50"
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ms-0.5" />}
      </button>
      <div className="flex-1 space-y-1">
        <div className="flex h-5 items-center gap-0.5">
          {[35, 65, 90, 50, 80, 40, 95, 60, 45, 75, 55, 85, 45, 70, 50, 60].map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={`w-1 rounded-full transition-colors ${
                (i / 16) * 100 < progress ? 'bg-[#F1D57A]' : 'bg-white/30'
              }`}
            />
          ))}
        </div>
        <span className="font-num block text-[10px] text-slate-300">
          {formatDuration(duration)}
        </span>
      </div>
    </div>
  );
};

export const ChatTab: React.FC<ChatTabProps> = ({
  lang,
  group,
  session,
  isAdmin,
  isOnline,
  isProActive,
  onSendMessage,
  onTogglePin,
  onDeleteMessage,
  onRestoreMessage,
  onVotePoll,
  onOpenScheduleDraw,
  onOpenLiveDraw,
}) => {
  const dict = t(lang);
  const [text, setText] = useState('');
  const [asAnnouncement, setAsAnnouncement] = useState(false);
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [showTrash, setShowTrash] = useState(false);
  const [readReceipts, setReadReceipts] = useState<Record<string, { name: string; readAt: number }>>({});

  useEffect(() => {
    if (!group?.inviteCode || !session?.id) return;
    const syncReads = async () => {
      await markGroupMessagesRead(group.inviteCode, session.id, session.name);
      const receipts = await fetchGroupReadReceipts(group.inviteCode);
      setReadReceipts(receipts);
    };
    syncReads();
    const timer = setInterval(syncReads, 2500);
    return () => clearInterval(timer);
  }, [group?.inviteCode, session?.id, session?.name, group?.messages?.length]);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [voiceError, setVoiceError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  const pinnedMessages = group.messages.filter((m) => m.pinned);
  const activeTrash = group.trash.filter(
    (entry) => Date.now() - entry.deletedAt < 24 * 60 * 60 * 1000
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(text)) {
      setVoiceError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إرسال أكواد برمجية أو وسوم HTML في الدردشة.'
          : 'Blocked for security: HTML or script code is not allowed in chat.'
      );
      return;
    }
    const cleaned = sanitizePlainText(text, 1000);
    if (!cleaned) return;
    setVoiceError('');
    const isAutoPinned = isAdmin && asAnnouncement;
    onSendMessage({
      groupId: group.id,
      senderId: session.id,
      senderName: sanitizePlainText(session.name, 80),
      senderIsAdmin: isAdmin,
      type: isAutoPinned ? 'announcement' : 'text',
      text: cleaned,
      pinned: isAutoPinned,
      autoPinned: isAutoPinned,
      offlinePending: !isOnline,
    });
    setText('');
    setAsAnnouncement(false);
  };

  const handleStartRecording = async () => {
    setVoiceError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordSec(0);
      setRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const elapsed = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const rawMime = (recorder.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
        const blob = new Blob(chunksRef.current, { type: rawMime || 'audio/webm' });

        if (blob.size > MAX_AUDIO_SIZE_BYTES) {
          setVoiceError(
            lang === 'ar'
              ? 'حجم الرسالة الصوتية تجاوز الحد الأقصى المسموح (5 ميجابايت).'
              : 'Voice note exceeded the 5 MB security limit.'
          );
          setRecording(false);
          setRecordSec(0);
          return;
        }

        const headerValid = await verifyAudioBlobMagicBytes(blob);
        if (!headerValid) {
          setVoiceError(
            lang === 'ar'
              ? 'مرفوض أمنياً: صيغة الملف الصوتي غير مدعومة أو غير صالحة.'
              : 'Blocked for security: unsupported or invalid audio format.'
          );
          setRecording(false);
          setRecordSec(0);
          return;
        }

              const cloudUrl = await uploadChatMediaToCloud(blob, 'voice');
      if (cloudUrl) {
        onSendMessage({
          groupId: group.id,
          senderId: session.id,
          senderName: sanitizePlainText(session.name, 80),
          senderIsAdmin: isAdmin,
          type: 'voice',
          voiceDataUrl: cloudUrl,
          voiceDurationSec: Math.min(MAX_VOICE_SECONDS, elapsed),
          offlinePending: !isOnline,
        });
        setRecording(false);
        setRecordSec(0);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          const audioUrl = String(reader.result || '');
          if (!isSafeAudioDataUrl(audioUrl)) return;
          onSendMessage({
            groupId: group.id,
            senderId: session.id,
            senderName: sanitizePlainText(session.name, 80),
            senderIsAdmin: isAdmin,
            type: 'voice',
            voiceDataUrl: audioUrl,
            voiceDurationSec: Math.min(MAX_VOICE_SECONDS, elapsed),
            offlinePending: !isOnline,
          });
        };
        reader.readAsDataURL(blob);
        setRecording(false);
        setRecordSec(0);
      }
    };
      recorder.start();
      timerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSec(s);
        if (s >= MAX_VOICE_SECONDS) {
          recorder.stop();
        }
      }, 500);
    } catch {
      setVoiceError(
        lang === 'ar'
          ? 'تعذر الوصول للميكروفون. اسمح بإذن الميكروفون من المتصفح ثم أعد المحاولة.'
          : 'Microphone access denied. Please allow microphone permission and try again.'
      );
      setRecording(false);
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(pollQuestion) || pollOptions.some((o) => containsUnsafeMarkup(o))) {
      setVoiceError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية في أسئلة أو خيارات التصويت.'
          : 'Blocked for security: HTML or script code is not allowed in polls.'
      );
      return;
    }
    const q = sanitizePlainText(pollQuestion, 200);
    const opts = pollOptions.map((o) => sanitizePlainText(o, 120)).filter(Boolean);
    if (!q || opts.length < 2) return;
    setVoiceError('');
    onSendMessage({
      groupId: group.id,
      senderId: session.id,
      senderName: sanitizePlainText(session.name, 80),
      senderIsAdmin: isAdmin,
      type: 'poll',
      text: dict.newPoll,
      poll: {
        question: q,
        options: opts.map((label, idx) => ({
          id: `opt-${Date.now()}-${idx}`,
          label,
          voterIds: [],
        })),
      },
      pinned: isAdmin,
      autoPinned: isAdmin,
      offlinePending: !isOnline,
    });
    setPollQuestion('');
    setPollOptions(['', '']);
    setShowPollForm(false);
  };

  return (
    <section className="flex w-full max-w-full flex-col gap-3 overflow-x-hidden">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">💬 {dict.chatTitle}</h2>
            <p className="text-[11px] text-slate-400">
              {isProActive
                ? lang === 'ar'
                  ? 'حفظ دائم للصوتيات وكشوف الحساب (الباقة الاحترافية ⭐)'
                  : 'Permanent voice & statement archive (Pro ⭐)'
                : lang === 'ar'
                ? 'حفظ الصوتيات لمدة 7 أيام (الباقة المجانية) • تسجيل حتى 5 دقائق'
                : '7-day voice retention (Free plan) • Up to 5-minute recordings'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPollForm((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-400/30 bg-blue-600/15 px-3 text-xs font-medium text-blue-200 hover:bg-blue-600/25 transition whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              {dict.newPoll}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowTrash((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-300 hover:bg-white/10 transition whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{activeTrash.length}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Draw Countdown Pinned Banner */}
        <div className="mt-3">
          <DrawCountdownBanner
            lang={lang}
            group={group}
            isAdmin={isAdmin}
            compact
            onOpenSchedule={onOpenScheduleDraw}
            onOpenLiveDraw={onOpenLiveDraw}
          />
        </div>

        {/* Pinned Messages Sticky Strip */}
        {pinnedMessages.length > 0 && (
          <div className="mt-3 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#F1D57A]">
              <Pin className="h-3.5 w-3.5" />
              <span>{dict.pinnedMessages} ({pinnedMessages.length})</span>
            </div>
            <div className="space-y-1.5">
              {pinnedMessages.slice(-2).map((pm) => (
                <div
                  key={pm.id}
                  className="flex items-start justify-between gap-2 text-xs text-slate-100"
                >
                  <p className="line-clamp-2 leading-relaxed">
                    <strong className="text-[#F1D57A]">{pm.senderName}: </strong>
                    {pm.type === 'voice'
                      ? lang === 'ar'
                        ? `رسالة صوتية (${formatDuration(pm.voiceDurationSec || 0)})`
                        : `Voice note (${formatDuration(pm.voiceDurationSec || 0)})`
                      : pm.poll
                      ? pm.poll.question
                      : pm.text}
                    {pm.autoPinned && (
                      <span className="ms-2 text-[10px] text-blue-300">
                        · {dict.autoPinnedTag}
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => onTogglePin(pm.id)}
                    className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                    title={dict.unpinMsg}
                  >
                    <PinOff className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Admin 24h Trash Bin */}
        {isAdmin && showTrash && (
          <div className="mt-3 rounded-2xl border border-white/10 bg-black/30 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>{dict.trashBin}</span>
              <button onClick={() => setShowTrash(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {activeTrash.length === 0 ? (
              <p className="text-xs text-slate-400">
                {lang === 'ar' ? 'سلة المحذوفات فارغة.' : 'Trash bin is empty.'}
              </p>
            ) : (
              <div className="space-y-2">
                {activeTrash.map((entry) => (
                  <div
                    key={entry.message.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                  >
                    <span className="truncate text-slate-300">
                      {entry.message.senderName}:{' '}
                      {entry.message.text || (lang === 'ar' ? 'رسالة صوتية' : 'Voice note')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreMessage(entry.message.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600/25 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-600/40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {dict.restoreMsg}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Create Poll Form */}
        {showPollForm && (
          <form onSubmit={handleCreatePoll} className="mt-3 space-y-2.5 rounded-2xl border border-blue-400/25 bg-[#0B0F17]/90 p-3.5">
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder={lang === 'ar' ? 'سؤال التصويت...' : 'Poll question...'}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#121826] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {pollOptions.map((opt, idx) => (
              <input
                key={idx}
                type="text"
                value={opt}
                onChange={(e) => {
                  const next = [...pollOptions];
                  next[idx] = e.target.value;
                  setPollOptions(next);
                }}
                placeholder={`${lang === 'ar' ? 'خيار' : 'Option'} ${idx + 1}`}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#121826] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            ))}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPollOptions((o) => (o.length < 4 ? [...o, ''] : o))}
                className="inline-flex items-center gap-1 text-xs text-blue-300 hover:text-blue-200"
              >
                <Plus className="h-3.5 w-3.5" />
                {lang === 'ar' ? 'إضافة خيار' : 'Add option'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPollForm(false)}
                  className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                >
                  {dict.cancel}
                </button>
                <button
                  type="submit"
                  className="royal-btn rounded-lg px-4 py-1.5 text-xs font-semibold text-white"
                >
                  {lang === 'ar' ? 'نشر التصويت' : 'Post Poll'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Messages Feed */}
      <div className="min-h-[240px] max-h-[48dvh] space-y-3 overflow-y-auto rounded-3xl border border-white/[0.07] bg-[#0F1522] p-3.5 sm:max-h-[55dvh] sm:p-4">
        {group.messages.map((msg) => {
          const isMine = msg.senderId === session.id || msg.senderName === session.name;
          const totalVotes = msg.poll
            ? msg.poll.options.reduce((sum, o) => sum + o.voterIds.length, 0)
            : 0;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`group relative max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${
                  msg.type === 'announcement'
                    ? 'border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-slate-100'
                    : isMine
                    ? 'bg-gradient-to-br from-[#1E40AF] to-[#2563EB] text-white'
                    : 'border border-white/[0.08] bg-[#161E2E] text-slate-100'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4 text-[11px]">
                  <span
                    className={`font-semibold ${
                      msg.type === 'announcement'
                        ? 'text-[#F1D57A]'
                        : isMine
                        ? 'text-blue-100'
                        : 'text-blue-300'
                    }`}
                  >
                    {msg.senderName}
                    {msg.senderIsAdmin && ` · ${dict.adminLabel}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {msg.pinned && <Pin className="h-3 w-3 text-[#F1D57A]" />}
                    {msg.offlinePending && (
                      <span
                        className="inline-flex items-center gap-1 text-amber-200"
                        title={dict.offlineQueued}
                      >
                        <Clock className="h-3 w-3" />
                      </span>
                    )}
                    <span className="font-num opacity-70">
                      {new Date(msg.createdAt).toLocaleTimeString(lang === 'ar' ? 'ar-LY' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                {msg.type === 'voice' ? (
                  <VoiceBubblePlayer
                    src={msg.voiceDataUrl}
                    duration={msg.voiceDurationSec || 1}
                  />
                ) : msg.type === 'poll' && msg.poll ? (
                  <div className="w-full min-w-0 space-y-2 sm:min-w-[230px]">
                    <p className="text-sm font-bold text-white">{msg.poll.question}</p>
                    {msg.poll.options.map((opt) => {
                      const pct =
                        totalVotes > 0 ? Math.round((opt.voterIds.length / totalVotes) * 100) : 0;
                      const voted = opt.voterIds.includes(session.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onVotePoll(msg.id, opt.id)}
                          className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-start text-xs transition ${
                            voted
                              ? 'border-[#D4AF37]/60 bg-black/30 text-white'
                              : 'border-white/15 bg-black/20 text-slate-200 hover:bg-black/30'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 start-0 bg-blue-500/25 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <span>{opt.label}</span>
                            <span className="font-num font-semibold text-[#F1D57A]">{pct}%</span>
                          </div>
                        </button>
                      );
                    })}
                    <p className="text-[10px] text-slate-300/80">
                      {totalVotes} {lang === 'ar' ? 'صوت' : 'vote(s)'}
                    </p>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
                )}
              {isMine && (() => {
                const msgTime = new Date(msg.createdAt).getTime();
                const readers = Object.entries(readReceipts)
                  .filter(([uid, info]) => uid !== session.id && info.readAt >= msgTime - 3000)
                  .map(([, info]) => info.name);
                const isRead = readers.length > 0;
                return (
                  <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5 text-[10px]">
                    {isRead ? (
                      <span className="inline-flex items-center gap-1 font-medium text-sky-300">
                        <CheckCheck className="h-3.5 w-3.5 text-sky-400" />
                        <span>
                          {lang === 'ar'
                            ? `قُرئت بواسطة: ${readers.join('، ')}`
                            : `Read by: ${readers.join(', ')}`}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-slate-300/80">
                        <Check className="h-3.5 w-3.5" />
                        <span>{lang === 'ar' ? 'تم الإرسال' : 'Sent'}</span>
                      </span>
                    )}
                  </div>
                );
              })()}

                {/* Pin & Delete micro-actions */}
                <div className="mt-2 flex items-center justify-end gap-2 border-t border-white/10 pt-1.5 text-[10px] opacity-80">
                  <button
                    type="button"
                    onClick={() => onTogglePin(msg.id)}
                    className="inline-flex items-center gap-1 hover:text-[#F1D57A] transition"
                  >
                    {msg.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                    {msg.pinned ? dict.unpinMsg : dict.pinMsg}
                  </button>
                  {(isMine || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg.id)}
                      className="inline-flex items-center gap-1 hover:text-red-300 transition"
                    >
                      <Trash2 className="h-3 w-3" />
                      {dict.deleteMsg}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSendText}
        className="glass-panel rounded-2xl p-3"
      >
        {voiceError && (
          <p className="mb-2 rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-200">{voiceError}</p>
        )}

        {isAdmin && (
          <label className="mb-2 inline-flex cursor-pointer items-center gap-2 px-1 text-[11px] text-[#F1D57A]">
            <input
              type="checkbox"
              checked={asAnnouncement}
              onChange={(e) => setAsAnnouncement(e.target.checked)}
              className="accent-[#D4AF37]"
            />
            <span>
              {lang === 'ar'
                ? 'إرسال كإعلان أمين مهم (تثبيت تلقائي أعلى الدردشة)'
                : 'Send as admin announcement (auto-pinned on top)'}
            </span>
          </label>
        )}

        <div className="flex items-center gap-2">
          {recording ? (
            <div className="flex flex-1 items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-sm text-red-100">
              <span className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-red-400" />
                <span className="font-num font-bold">
                  {formatDuration(recordSec)} / 05:00
                </span>
              </span>
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Square className="h-3.5 w-3.5" />
                {dict.stopVoice}
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleStartRecording}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
                title={dict.recordVoice}
                aria-label={dict.recordVoice}
              >
                <Mic className="h-5 w-5" />
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={dict.typeMessagePlaceholder}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none sm:px-3.5"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                className="royal-btn flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white disabled:opacity-40 sm:w-auto sm:px-4"
                aria-label={dict.send}
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{dict.send}</span>
              </button>
            </>
          )}
        </div>
      </form>
    </section>
  );
};
