import { GroupData, GroupMember, Language } from '../types';
import { formatLyd, normalizeLibyanPhone } from './storage';

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function pickVoice(lang: Language): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    if (lang === 'ar') {
      return (
        voices.find((v) => v.lang.toLowerCase() === 'ar-ly') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ar-')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('ar')) ||
        null
      );
    }
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith('en-')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
      null
    );
  } catch {
    return null;
  }
}

export function speakText(
  text: string,
  lang: Language,
  onEnd?: () => void
): boolean {
  if (!isSpeechSupported() || !text.trim()) {
    onEnd?.();
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utterance.rate = 0.92; // Clear, comfortable pace for seniors & accessibility
    utterance.pitch = 1;
    const voice = pickVoice(lang);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function buildMemberStatusSpeech(
  member: GroupMember,
  group: GroupData,
  lang: Language,
  hideAmounts = false
): string {
  const shareDue = member.shareType * group.shareAmount;
  if (lang === 'ar') {
    const payText =
      member.paymentStatus === 'confirmed'
        ? 'تم تأكيد دفع قسطه'
        : member.paymentStatus === 'pending'
        ? 'دفعته قيد المراجعة والتأكيد'
        : member.paymentStatus === 'excused_salary'
        ? 'معذور مؤقتاً لتأخر نزول المرتب دون تأثر التزامه'
        : 'لم يدفع قسطه بعد';
    const payoutText = member.hasReceivedPayout
      ? 'وقد استلم مبلغ الجمعية'
      : 'ولم يستلم دوره بعد';
    const regionText = member.region ? `، من منطقة ${member.region}` : '';
    const agentText = member.isRegionAgent ? '، وهو مندوب منطقة لتحصيل الكاش' : '';
    const noPhoneText = member.noPhone ? '، عضو مسجل بدون هاتف' : '';
    const amountText = hideAmounts ? '' : `، قيمة سهمه ${formatLyd(shareDue)} دينار ليبي`;
    return `${member.name}${regionText}${agentText}${noPhoneText}. ترتيبه رقم ${member.turnOrder} في ${member.payoutMonthLabelAr}${amountText}. حالته: ${payText}، ${payoutText}. نسبة الالتزام ${member.commitmentRate} بالمئة.`;
  }

  const payEn =
    member.paymentStatus === 'confirmed'
      ? 'payment confirmed'
      : member.paymentStatus === 'pending'
      ? 'payment pending review'
      : member.paymentStatus === 'excused_salary'
      ? 'excused for salary delay'
      : 'not paid yet';
  const payoutEn = member.hasReceivedPayout ? 'payout already received' : 'waiting for payout turn';
  const regionEn = member.region ? `, from ${member.region}` : '';
  const agentEn = member.isRegionAgent ? ', regional cash agent' : '';
  const noPhoneEn = member.noPhone ? ', registered without phone' : '';
  const amountEn = hideAmounts ? '' : `, share ${formatLyd(shareDue)} Libyan Dinars`;
  return `${member.name}${regionEn}${agentEn}${noPhoneEn}. Turn number ${member.turnOrder}, ${member.payoutMonthLabelEn}${amountEn}. Status: ${payEn}, ${payoutEn}. Commitment ${member.commitmentRate} percent.`;
}

export function buildCircleSummarySpeech(
  group: GroupData,
  userPhone: string,
  userName: string,
  lang: Language,
  hideAmounts = false
): string {
  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);
  const confirmedMembers = group.members.filter((m) => m.paymentStatus === 'confirmed').length;
  const normPhone = normalizeLibyanPhone(userPhone);
  const me =
    group.members.find((m) => m.isCurrentUser) ||
    group.members.find((m) => !m.noPhone && normalizeLibyanPhone(m.phone) === normPhone);

  if (lang === 'ar') {
    const moneySummary = hideAmounts
      ? 'الأرصدة مخفية حالياً لحماية الخصوصية.'
      : `إجمالي المجمّع المؤكد ${formatLyd(collected)} دينار ليبي من أصل ${formatLyd(targetPool)} دينار ليبي.`;
    const base = `أهلاً ${userName}. ملخص ${group.name}. عدد الأعضاء ${group.members.length}، وأكد ${confirmedMembers} منهم الدفع. ${moneySummary}`;
    const gStart = group.graceStartDay ?? 1;
    const gEnd = group.graceEndDay ?? group.dueDayOfMonth;
    if (!me) {
      return `${base} فترة السماح للسداد من يوم ${gStart} إلى يوم ${gEnd} من الشهر.`;
    }
    const myPay =
      me.paymentStatus === 'confirmed'
        ? 'تم تأكيد دفعتك لهذا الشهر والحمد لله'
        : me.paymentStatus === 'pending'
        ? 'دفعتك قيد المراجعة لدى الأمين'
        : me.paymentStatus === 'excused_salary'
        ? 'حالتك معذور لتأخر المرتب دون تأثر التزامك'
        : 'لم يتم تسجيل دفعتك لهذا الشهر بعد';
    const myPayout = me.hasReceivedPayout
      ? 'وقد استلمت مبلغ الجمعية سابقاً'
      : `ودورك رقم ${me.turnOrder} في ${me.payoutMonthLabelAr}`;
    return `${base} بالنسبة لحالتك: ${myPay}، ${myPayout}.`;
  }

  const moneyEn = hideAmounts
    ? 'Balances are currently hidden for privacy.'
    : `Confirmed collected total is ${formatLyd(collected)} out of ${formatLyd(targetPool)} Libyan Dinars.`;
  const baseEn = `Hello ${userName}. Summary for ${group.name}. ${group.members.length} members, with ${confirmedMembers} confirmed payments. ${moneyEn}`;
  const gStartEn = group.graceStartDay ?? 1;
  const gEndEn = group.graceEndDay ?? group.dueDayOfMonth;
  if (!me) {
    return `${baseEn} Monthly payment grace window is day ${gStartEn} to day ${gEndEn}.`;
  }
  const myPayEn =
    me.paymentStatus === 'confirmed'
      ? 'your payment is confirmed'
      : me.paymentStatus === 'pending'
      ? 'your payment is pending review'
      : me.paymentStatus === 'excused_salary'
      ? 'you are excused for salary delay'
      : 'your payment has not been recorded yet';
  const myPayoutEn = me.hasReceivedPayout
    ? 'you already received your payout'
    : `your turn is number ${me.turnOrder} in ${me.payoutMonthLabelEn}`;
  return `${baseEn} Your status: ${myPayEn}, and ${myPayoutEn}.`;
}
