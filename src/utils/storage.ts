import { GroupData, GroupMember, PersistedState, UserSession } from '../types';
import { DEVELOPER_WHATSAPP } from '../i18n';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { Capacitor } from '@capacitor/core';

const STORAGE_KEY = 'jamiyati_state_v1';
const PREFS_KEY = 'jamiyati_prefs_v1';
const ACTIVE_SESSION_KEY = 'jamiyati_active_session_v1';

// Strict allowlists: accept ONLY images for receipts and audio for voice messages
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic']);
const ALLOWED_AUDIO_MIME = new Set(['audio/webm', 'audio/ogg', 'audio/mp3', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav']);
const BLOCKED_EXTENSIONS = /\.(exe|bat|cmd|msi|apk|ipa|sh|bash|js|mjs|cjs|vbs|ps1|scr|dll|dmg|pkg|zip|rar|php|py|jar)$/i;

export function validateReceiptImageFile(file: File): { ok: boolean; errorAr?: string; errorEn?: string } {
  if (BLOCKED_EXTENSIONS.test(file.name)) {
    return {
      ok: false,
      errorAr: 'مرفوض أمنياً: يُمنع رفع الملفات التنفيذية أو المضغوطة. اختر صورة فقط.',
      errorEn: 'Blocked for security: executable or archive files are prohibited. Select an image only.',
    };
  }
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    return {
      ok: false,
      errorAr: 'صيغة غير مدعومة: يقبل التطبيق صور القسائم فقط (JPG, PNG, WEBP).',
      errorEn: 'Unsupported format: only receipt images (JPG, PNG, WEBP) are accepted.',
    };
  }
  if (file.size > 6 * 1024 * 1024) {
    return {
      ok: false,
      errorAr: 'حجم الصورة كبير جداً (الحد الأقصى 6 ميجابايت).',
      errorEn: 'Image file is too large (max 6 MB).',
    };
  }
  return { ok: true };
}

export function validateAudioFile(file: File): boolean {
  if (BLOCKED_EXTENSIONS.test(file.name)) return false;
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) return false;
  const cleanMime = file.type.toLowerCase().split(';')[0].trim();
  return ALLOWED_AUDIO_MIME.has(cleanMime);
}

export interface PublicPrefs {
  language: 'ar' | 'en';
  appLockEnabled: boolean;
  starRating: number;
  votedFeatureId?: string;
  lastSyncedAt?: string;
  displayScaleEnabled?: boolean;
  displayScale?: 100 | 110 | 120;
}

export function loadPublicPrefs(): Partial<PublicPrefs> | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rawScale = Number(parsed.displayScale);
    const validScale: 100 | 110 | 120 = rawScale === 110 ? 110 : rawScale === 120 ? 120 : 100;
    return {
      language: parsed.language === 'en' ? 'en' : 'ar',
      appLockEnabled: Boolean(parsed.appLockEnabled),
      starRating: Number.isFinite(Number(parsed.starRating)) ? Math.max(0, Math.min(5, Number(parsed.starRating))) : 0,
      votedFeatureId: typeof parsed.votedFeatureId === 'string' ? parsed.votedFeatureId : undefined,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
      displayScaleEnabled: Boolean(parsed.displayScaleEnabled),
      displayScale: validScale,
    };
  } catch {
    return null;
  }
}

export function savePublicPrefs(prefs: PublicPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Gracefully ignore storage quota issues
  }
}

export function loadState(): PersistedState | null {
  // Legacy plaintext storage is purged in favor of the AES-256-GCM encrypted vault.
  return null;
}

export function saveState(state: PersistedState): void {
  // Never store member names, phone numbers, balances, receipts, PIN, or planTier in plaintext.
  savePublicPrefs({
    language: state.settings.language,
    appLockEnabled: state.settings.appLockEnabled,
    starRating: state.settings.starRating,
    votedFeatureId: state.settings.votedFeatureId,
    lastSyncedAt: state.settings.lastSyncedAt,
    displayScaleEnabled: Boolean(state.settings.displayScaleEnabled),
    displayScale: state.settings.displayScale === 110 || state.settings.displayScale === 120 ? state.settings.displayScale : 100,
  });
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveActiveSession(session: UserSession): void {
  try {
    const safePhone = normalizeLibyanPhone(session.phone);
    const safeName = session.name
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 80);
    if (!safeName || !/^9\d{8}$/.test(safePhone)) return;
    const record: UserSession = {
      id: typeof session.id === 'string' && session.id ? session.id : `user-${safePhone}`,
      name: safeName,
      phone: safePhone,
      joinedAt: typeof session.joinedAt === 'string' && session.joinedAt ? session.joinedAt : new Date().toISOString(),
      disclaimerAccepted: Boolean(session.disclaimerAccepted),
      isAdminView: Boolean(session.isAdminView),
    };
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(record));
  } catch {
    // Gracefully ignore storage quota issues
  }
}

export function loadActiveSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rawPhone = typeof parsed.phone === 'string' ? parsed.phone : '';
    const safePhone = normalizeLibyanPhone(rawPhone);
    const rawName = typeof parsed.name === 'string' ? parsed.name : '';
    const safeName = rawName
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .replace(/<[^>]*>/g, '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 80);
    if (safeName.length < 2 || !/^9\d{8}$/.test(safePhone)) return null;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `user-${safePhone}`,
      name: safeName,
      phone: safePhone,
      joinedAt:
        typeof parsed.joinedAt === 'string' && parsed.joinedAt
          ? parsed.joinedAt
          : new Date().toISOString(),
      disclaimerAccepted: parsed.disclaimerAccepted !== false,
      isAdminView: Boolean(parsed.isAdminView),
    };
  } catch {
    return null;
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function clearSessionKeepData(state: PersistedState): PersistedState {
  clearActiveSession();
  return {
    ...state,
    session: null,
  };
}

export function normalizeLibyanPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.startsWith('218')) return digits.slice(3);
  if (digits.startsWith('00218')) return digits.slice(5);
  if (digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function formatLibyanPhoneDisplay(phone: string): string {
  const norm = normalizeLibyanPhone(phone);
  return `+218 ${norm}`;
}

export function maskPhoneDisplay(_phone: string): string {
  return '+218 *** *** ****';
}

export function formatLyd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function daysUntilDueDay(dueDay: number): number {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  let target = new Date(year, month, dueDay);
  if (target.getTime() < now.getTime() - 86400000) {
    target = new Date(year, month + 1, dueDay);
  }
  const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export function getGroupGraceWindow(group: Pick<GroupData, 'dueDayOfMonth' | 'graceStartDay' | 'graceEndDay'>): {
  start: number;
  end: number;
} {
  const fallbackEnd = Math.min(28, Math.max(1, Number(group.dueDayOfMonth) || 10));
  const rawStart = typeof group.graceStartDay === 'number' ? group.graceStartDay : 1;
  const rawEnd = typeof group.graceEndDay === 'number' ? group.graceEndDay : fallbackEnd;
  const start = Math.min(28, Math.max(1, Math.round(rawStart)));
  const end = Math.min(28, Math.max(start, Math.round(rawEnd)));
  return { start, end };
}

export function getGracePeriodStatus(startDay: number, endDay: number): {
  state: 'before' | 'inside' | 'after';
  daysRemaining: number;
  start: number;
  end: number;
} {
  const start = Math.min(28, Math.max(1, Math.round(startDay)));
  const end = Math.min(28, Math.max(start, Math.round(endDay)));
  const today = new Date().getDate();
  if (today >= start && today <= end) {
    return { state: 'inside', daysRemaining: Math.max(0, end - today), start, end };
  }
  if (today < start) {
    return { state: 'before', daysRemaining: Math.max(0, end - today), start, end };
  }
  return { state: 'after', daysRemaining: daysUntilDueDay(end), start, end };
}

export function isTodayWithinGracePeriod(group: Pick<GroupData, 'dueDayOfMonth' | 'graceStartDay' | 'graceEndDay'>): boolean {
  const { start, end } = getGroupGraceWindow(group);
  return getGracePeriodStatus(start, end).state === 'inside';
}

export function getMemberMonthlyPaid(
  member: Pick<GroupMember, 'paymentStatus' | 'shareType'> & { currentMonthPaid?: number },
  shareAmount: number
): number {
  if (typeof member.currentMonthPaid === 'number' && Number.isFinite(member.currentMonthPaid)) {
    return Math.max(0, member.currentMonthPaid);
  }
  return member.paymentStatus === 'confirmed' ? member.shareType * shareAmount : 0;
}

export function generateInviteCode(prefix = 'JM'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(rand);
  } else {
    for (let i = 0; i < rand.length; i++) rand[i] = Math.floor(Math.random() * 256);
  }
  let part = '';
  for (let i = 0; i < 6; i++) {
    part += chars.charAt(rand[i] % chars.length);
  }
  return `${prefix}-${part}`;
}

export function openWhatsApp(phoneE164Digits: string, text: string): void {
  const clean = phoneE164Digits.replace(/\D/g, '');
  const url = `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/* ---------------- Group SMS Broadcast Helpers ---------------- */

export function getGroupSmsRecipients(group: GroupData): string[] {
  const seen = new Set<string>();
  const recipients: string[] = [];
  group.members.forEach((m) => {
    const raw = m.noPhone ? m.guarantor?.phone || '' : m.phone;
    const norm = normalizeLibyanPhone(raw);
    if (!/^9\d{8}$/.test(norm)) return;
    if (seen.has(norm)) return;
    seen.add(norm);
    recipients.push(`+218${norm}`);
  });
  return recipients;
}

export function buildGroupSmsHref(phones: string[], body: string): string {
  const cleaned = phones.map((p) => p.replace(/[^\d+]/g, '')).filter(Boolean);
  const recipientList = cleaned.join(',');
  const encodedBody = encodeURIComponent(body);
  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const sep = isIOS ? '&' : '?';
  return `sms:${recipientList}${sep}body=${encodedBody}`;
}

export function openGroupSms(
  group: GroupData,
  body: string
): { ok: boolean; count: number; href: string } {
  const recipients = getGroupSmsRecipients(group);
  if (recipients.length === 0) {
    return { ok: false, count: 0, href: '' };
  }
  const href = buildGroupSmsHref(recipients, body);
  try {
    const a = document.createElement('a');
    a.href = href;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // Fallback ignored if platform blocks custom scheme
  }
  return { ok: true, count: recipients.length, href };
}

export function buildDrawWinnerSmsText(
  groupName: string,
  winnerName: string,
  monthLabel: string,
  poolAmount?: number,
  lang: 'ar' | 'en' = 'ar'
): string {
  if (lang === 'en') {
    const amountLine = poolAmount && poolAmount > 0 ? `\nEstimated payout: ${formatLyd(poolAmount)} LYD` : '';
    return `Congratulations! Live fair draw result for "${groupName}" (Jamiyati):\nWinner: ${winnerName}\nTurn: ${monthLabel}${amountLine}\nMay Allah bless everyone!`;
  }
  const amountLine = poolAmount && poolAmount > 0 ? `\nقيمة الجمعية التقديرية: ${formatLyd(poolAmount)} د.ل` : '';
  return `🎉 مبروك! نتيجة القرعة العادلة في جمعية (${groupName}) عبر تطبيق جمعيّتي:\nالفائز بالدور: ${winnerName}\nالشهر/الدور: ${monthLabel}${amountLine}\nبارك الله للجميع!`;
}

export const MONTHLY_APP_RENEWAL_FEE_LYD = 35;

export function isFirstMonthGroupPayout(group: GroupData, member?: GroupMember): boolean {
  const receivedCount = group.members.filter((m) => m.hasReceivedPayout).length;
  if (receivedCount > 0) return false;
  if ((group.currentMonthIndex || 1) > 1) return false;
  if (member && member.turnOrder > 1) return false;
  return true;
}

export function extractPayoutFeeFromReceipt(receipt: {
  grossAmount?: number;
  appFeeDeducted?: number;
  netPayoutAmount?: number;
  amount: number;
  note?: string;
}): { gross: number; fee: number; net: number } | null {
  if (receipt.appFeeDeducted && receipt.appFeeDeducted > 0) {
    const net =
      typeof receipt.netPayoutAmount === 'number'
        ? receipt.netPayoutAmount
        : Math.abs(receipt.amount);
    const fee = receipt.appFeeDeducted;
    const gross =
      typeof receipt.grossAmount === 'number' ? receipt.grossAmount : net + fee;
    return { gross, fee, net };
  }
  const note = receipt.note || '';
  if (note.includes('تجديد اشتراك التطبيق الشهري') || note.includes('Monthly App Renewal')) {
    const fee = MONTHLY_APP_RENEWAL_FEE_LYD;
    const net = Math.abs(receipt.amount);
    return { gross: net + fee, fee, net };
  }
  return null;
}

export function formatPayoutWithFeeNote(
  grossAmount: number,
  feeAmount: number,
  netAmount: number,
  baseNote: string,
  lang: 'ar' | 'en'
): string {
  const cleanBase = baseNote.trim();
  if (feeAmount <= 0) {
    return cleanBase.slice(0, 240);
  }
  const tag =
    lang === 'en'
      ? `Gross: ${formatLyd(grossAmount)} LYD | Monthly App Renewal Fee: -${formatLyd(feeAmount)} LYD | Net Payout: ${formatLyd(netAmount)} LYD`
      : `الإجمالي: ${formatLyd(grossAmount)} د.ل | استقطاع تجديد اشتراك التطبيق الشهري: -${formatLyd(feeAmount)} د.ل | الصافي المسلّم: ${formatLyd(netAmount)} د.ل`;
  return (cleanBase ? `${cleanBase} • ${tag}` : tag).slice(0, 240);
}

export function buildPayoutConfirmedSmsText(
  groupName: string,
  memberName: string,
  turnOrder: number,
  amount?: number,
  lang: 'ar' | 'en' = 'ar',
  appRenewalFee?: number
): string {
  const hasFee = Boolean(appRenewalFee && appRenewalFee > 0 && amount && amount > appRenewalFee);
  if (lang === 'en') {
    const amountLine = hasFee
      ? `\nGross payout: ${formatLyd(amount!)} LYD\nMonthly app renewal fee: -${formatLyd(appRenewalFee!)} LYD\nNet delivered: ${formatLyd(amount! - appRenewalFee!)} LYD`
      : amount && amount > 0
      ? `\nAmount: ${formatLyd(amount)} LYD`
      : '';
    return `Payout Confirmed — "${groupName}" (Jamiyati):\n${memberName} has received the full payout for turn #${turnOrder}.${amountLine}\nMay Allah bless their wealth and family!`;
  }
  const amountLine = hasFee
    ? `\nإجمالي الجمعية: ${formatLyd(amount!)} د.ل\nاستقطاع تجديد اشتراك التطبيق الشهري: -${formatLyd(appRenewalFee!)} د.ل\nالصافي المسلّم للمستلم: ${formatLyd(amount! - appRenewalFee!)} د.ل`
    : amount && amount > 0
    ? `\nالمبلغ المسلّم: ${formatLyd(amount)} د.ل`
    : '';
  return `🤝 إشعار استلام من جمعية (${groupName}) عبر تطبيق جمعيّتي:\nمبارك للأخ/الأخت (${memberName}) استلام الجمعية الكاملة لدوره رقم #${turnOrder}.${amountLine}\nبَارَكَ اللَّهُ لَهُ فِي مَالِهِ وَأَهْلِهِ ✨`;
}

/* ---------------- Optional Future SMS API Gateway Config ---------------- */

const SMS_GATEWAY_KEY = 'jamiyati_sms_gateway_v1';

export interface SmsGatewayConfig {
  enabled: boolean;
  apiUrl: string;
  senderId: string;
  apiKey: string;
}

export function loadSmsGatewayConfig(): SmsGatewayConfig {
  try {
    const raw = localStorage.getItem(SMS_GATEWAY_KEY);
    if (!raw) {
      return { enabled: false, apiUrl: '', senderId: 'Jamiyati', apiKey: '' };
    }
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      apiUrl: typeof parsed?.apiUrl === 'string' ? parsed.apiUrl.trim() : '',
      senderId: typeof parsed?.senderId === 'string' && parsed.senderId.trim() ? parsed.senderId.trim() : 'Jamiyati',
      apiKey: typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '',
    };
  } catch {
    return { enabled: false, apiUrl: '', senderId: 'Jamiyati', apiKey: '' };
  }
}

export function saveSmsGatewayConfig(cfg: SmsGatewayConfig): void {
  try {
    localStorage.setItem(
      SMS_GATEWAY_KEY,
      JSON.stringify({
        enabled: Boolean(cfg.enabled),
        apiUrl: cfg.apiUrl.trim().slice(0, 300),
        senderId: (cfg.senderId.trim() || 'Jamiyati').slice(0, 32),
        apiKey: cfg.apiKey.trim().slice(0, 240),
      })
    );
  } catch {
    // ignore quota issues
  }
}

export function generateOtp4Digits(): string {
  const buf = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    buf[0] = Math.floor(Math.random() * 1_000_000);
  }
  const num = 1000 + (buf[0] % 9000);
  return String(num);
}

export function buildGroupStatementText(group: GroupData): string {
  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);
  const remaining = Math.max(0, targetPool - collected);

  const totalAppFees = group.receipts
    .filter((r) => r.method === 'payout' && r.status === 'confirmed')
    .reduce((sum, r) => sum + (extractPayoutFeeFromReceipt(r)?.fee || 0), 0);

  const lines = [
    `📋 كشف حساب: ${group.name}`,
    `👤 الأمين: ${group.adminName}`,
    `💰 قيمة السهم: ${formatLyd(group.shareAmount)} د.ل`,
    `✅ المجمّع المؤكد: ${formatLyd(collected)} د.ل`,
    `⏳ المتبقي: ${formatLyd(remaining)} د.ل`,
    ...(totalAppFees > 0
      ? [`🔄 إجمالي رسوم تجديد التطبيق المستقطعة من المستلمين: ${formatLyd(totalAppFees)} د.ل`]
      : []),
    `────────────────`,
    ...group.members
      .slice()
      .sort((a, b) => a.turnOrder - b.turnOrder)
      .map((m) => {
        const payIcon =
          m.paymentStatus === 'confirmed'
            ? '🟢 تم التأكيد'
            : m.paymentStatus === 'pending'
            ? '🟡 بانتظار التأكيد'
            : m.paymentStatus === 'excused_salary'
            ? '🔵 معذور لتأخر المرتب'
            : '🔴 لم يدفع';
        const recIcon = m.hasReceivedPayout ? '💰 استلم' : '⏳ لم يستلم';
        return `${m.turnOrder}. ${m.name} (${m.shareType} سهم) | ${payIcon} | ${recIcon} | التزام ${m.commitmentRate}%`;
      }),
    `────────────────`,
    `جميع الحقوق محفوظة © 2027 • جمعيّتي | Jamiyati (تطوير: جمعة أمود)`,
  ];
  return lines.join('\n');
}

export function buildDeveloperWhatsAppReport(
  userName: string,
  userPhone: string,
  kind: 'feedback' | 'violation' | 'upgrade',
  body: string
): string {
  const header =
    kind === 'violation'
      ? '🚨 إبلاغ عن مخالفة — تطبيق جمعيّتي'
      : kind === 'upgrade'
      ? '⭐ طلب تفعيل باقة احترافية — تطبيق جمعيّتي'
      : '💡 رأي / شكوى / اقتراح — تطبيق جمعيّتي';
  return `${header}\nالاسم: ${userName}\nالهاتف: +218 ${normalizeLibyanPhone(userPhone)}\n────────\n${body}`;
}

export function buildLateReminderText(
  memberName: string,
  groupName: string,
  amountDue: number,
  dueDayOfMonth: number,
  status: 'unpaid' | 'pending' | 'confirmed' | 'excused_salary',
  lang: 'ar' | 'en',
  graceStartDay?: number
): string {
  const formatted = formatLyd(amountDue);
  const windowLabelAr =
    graceStartDay && graceStartDay < dueDayOfMonth
      ? `من يوم ${graceStartDay} إلى يوم ${dueDayOfMonth}`
      : `يوم ${dueDayOfMonth}`;
  const windowLabelEn =
    graceStartDay && graceStartDay < dueDayOfMonth
      ? `from day ${graceStartDay} to day ${dueDayOfMonth}`
      : `by day ${dueDayOfMonth}`;
  if (lang === 'en') {
    if (status === 'pending') {
      return `Assalamu Alaikum ${memberName},\nFriendly reminder from "${groupName}" (Jamiyati): your payment of ${formatted} LYD is currently awaiting admin confirmation. Please double-check the transfer receipt if needed. JazakAllah Khair.`;
    }
    if (status === 'excused_salary') {
      return `Assalamu Alaikum ${memberName},\nGentle follow-up from "${groupName}" (Jamiyati): you are excused for salary delay. Whenever your salary arrives, please share your payment (${formatted} LYD — split payments allowed). BarakAllahu feek.`;
    }
    return `Assalamu Alaikum ${memberName},\nFriendly reminder from "${groupName}" (Jamiyati): your monthly installment of ${formatted} LYD is due ${windowLabelEn} of the month (split payments accepted). BarakAllahu feek.`;
  }
  if (status === 'pending') {
    return `السلام عليكم ورحمة الله يا ${memberName}،\nتذكير لطيف من (${groupName}) عبر تطبيق جمعيّتي:\nدفعتك بقيمة ${formatted} د.ل لا تزال قيد المراجعة والتأكيد لدى الأمين. في حال أرسلت التحويل أو الكاش يرجى التأكد من التفاصيل. جزاكم الله خيراً وبارك فيكم.`;
  }
  if (status === 'excused_salary') {
    return `السلام عليكم ورحمة الله يا ${memberName}،\nمتابعة لطيفة من (${groupName}) عبر تطبيق جمعيّتي:\nحالتك مسجلة حالياً (معذور لتأخر المرتب 🔵). فور نزول المرتب نرجو المبادرة بسداد القسط (${formatted} د.ل — ويمكن دفعه على دفعتين). يسّر الله أمركم وبارك فيكم.`;
  }
  return `السلام عليكم ورحمة الله يا ${memberName}،\nتذكير لطيف من (${groupName}) عبر تطبيق جمعيّتي:\nفترة السماح لسداد القسط الشهري (${formatted} د.ل) هي ${windowLabelAr} من الشهر، ويمكن السداد على دفعتين (كاش + تحويل) عند الحاجة. بارك الله فيكم ويسّر أمركم.`;
}

export function buildFriendlyAutoReminderText(
  memberName: string,
  groupName: string,
  amountRemaining: number,
  graceStartDay: number,
  graceEndDay: number,
  status: 'unpaid' | 'pending' | 'confirmed' | 'excused_salary',
  lang: 'ar' | 'en'
): string {
  const formatted = formatLyd(amountRemaining);
  const windowAr =
    graceStartDay < graceEndDay
      ? `من يوم ${graceStartDay} إلى يوم ${graceEndDay}`
      : `حتى يوم ${graceEndDay}`;
  const windowEn =
    graceStartDay < graceEndDay
      ? `days ${graceStartDay}–${graceEndDay}`
      : `by day ${graceEndDay}`;

  if (lang === 'en') {
    if (status === 'pending') {
      return `🤖 [Automated Friendly Reminder — Jamiyati]\nHello ${memberName},\nThis is an automated gentle reminder from "${groupName}". Your payment of ${formatted} LYD is currently awaiting review. If you already transferred, no worries — just double-check the slip details if needed. Payment window: ${windowEn}. Wishing you a blessed day!`;
    }
    if (status === 'excused_salary') {
      return `🤖 [Automated Friendly Reminder — Jamiyati]\nHello ${memberName},\nThis is a polite automated note from "${groupName}". Your status is kindly marked as excused (waiting for salary). Whenever it becomes convenient, you may complete your installment (${formatted} LYD — split payments allowed). Thank you for your commitment!`;
    }
    return `🤖 [Automated Friendly Reminder — Jamiyati]\nHello ${memberName},\nThis is a polite automated reminder from "${groupName}" that the monthly payment window (${windowEn}) is approaching its close.\n• Remaining installment: ${formatted} LYD\n• Split payments are welcome anytime.\nThis message is sent automatically by Jamiyati to help keep the circle running smoothly. Wishing you blessings!`;
  }

  if (status === 'pending') {
    return `🤖 [رسالة تذكير ودية آلية من نظام تطبيق جمعيّتي]\nالسلام عليكم ورحمة الله يا ${memberName}،\nهذه رسالة آلية لطيفة لتذكيركم بأن دفعتكم في جمعية (${groupName}) بقيمة ${formatted} د.ل لا تزال قيد المراجعة والتأكيد.\nإذا تم التحويل بالفعل نرجو التأكد من وضوح القسيمة، شاكرين حسن تعاونكم وحرصكم على انتظام الجمعية. نافذة السداد: ${windowAr}.\n✨ أُرسلت تلقائياً عبر النظام الآلي لتطبيق جمعيّتي.`;
  }
  if (status === 'excused_salary') {
    return `🤖 [رسالة تذكير ودية آلية من نظام تطبيق جمعيّتي]\nالسلام عليكم ورحمة الله يا ${memberName}،\nمتابعة ودية آلية من جمعية (${groupName}): نعلم أنكم مسجّلون بعذر انتظار نزول المرتب، ونسأل الله أن ييسّر أمركم.\nعند توفر المبلغ (${formatted} د.ل) يمكنكم إرساله مباشرة أو على دفعتين.\n✨ أُرسلت تلقائياً عبر النظام الآلي لتطبيق جمعيّتي لتيسير المتابعة بكل احترام.`;
  }
  return `🤖 [رسالة تذكير ودية آلية من نظام تطبيق جمعيّتي]\nالسلام عليكم ورحمة الله يا ${memberName}،\nنودّ تذكيركم بكل ودّ واحترام باقتراب انتهاء نافذة السداد الشهرية (${windowAr}) في جمعية (${groupName}).\n• المبلغ المتبقي لهذا الشهر: ${formatted} د.ل\n• يمكنكم السداد بتحويل مصرفي أو نقداً (وعلى دفعتين عند الحاجة).\n✨ هذه رسالة آلية صادرة عن النظام لتذكير الأعضاء بلطف ومساعدة الجميع على انتظام الجمعية، وبارك الله فيكم جميعاً.`;
}

export function buildMonthlySummaryWhatsAppText(
  group: GroupData,
  lang: 'ar' | 'en' = 'ar'
): string {
  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);
  const remaining = Math.max(0, targetPool - collected);
  const pct = targetPool > 0 ? Math.min(100, Math.round((collected / targetPool) * 100)) : 0;

  const sorted = group.members.slice().sort((a, b) => a.turnOrder - b.turnOrder);
  const paidMembers = sorted.filter((m) => m.paymentStatus === 'confirmed');
  const waitingMembers = sorted.filter((m) => m.paymentStatus !== 'confirmed');
  const eligibleDrawCount = sorted.filter((m) => !m.hasReceivedPayout).length;
  const graceWindow = getGroupGraceWindow(group);

  const nextDrawText = group.nextDrawAt
    ? new Date(group.nextDrawAt).toLocaleString(lang === 'ar' ? 'ar-LY' : 'en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : lang === 'ar'
    ? `لم يُحدَّد موعد بعد (${eligibleDrawCount} مؤهلون للقرعة)`
    : `Not scheduled yet (${eligibleDrawCount} eligible)`;

  if (lang === 'en') {
    const paidList =
      paidMembers.length > 0
        ? paidMembers.map((m) => `✅ ${m.name}`).join('\n')
        : '— None yet';
    const waitList =
      waitingMembers.length > 0
        ? waitingMembers
            .map((m) => {
              const tag =
                m.paymentStatus === 'pending'
                  ? ' (Pending review)'
                  : m.paymentStatus === 'excused_salary'
                  ? ' (Excused - salary delay)'
                  : '';
              return `⏳ ${m.name}${tag}`;
            })
            .join('\n')
        : '🎉 Everyone has paid!';
    return [
      `📲 Monthly Circle Summary — ${group.name}`,
      `🗓 Cycle: ${group.cycleLabelEn}`,
      `────────────────`,
      `💰 Fund Status:`,
      `• Target Pool: ${formatLyd(targetPool)} LYD`,
      `• Collected: ${formatLyd(collected)} LYD (${pct}%)`,
      `• Remaining: ${formatLyd(remaining)} LYD`,
      `• Payment Window: Day ${graceWindow.start}–${graceWindow.end}`,
      `────────────────`,
      `✅ Paid (${paidMembers.length}):`,
      paidList,
      ``,
      `⏳ Remaining (${waitingMembers.length}):`,
      waitList,
      `────────────────`,
      `🎲 Next Fair Draw: ${nextDrawText}`,
      `────────────────`,
      `Shared via Jamiyati | جمعيّتي`,
    ].join('\n');
  }

  const paidList =
    paidMembers.length > 0
      ? paidMembers.map((m) => `✅ ${m.name}`).join('\n')
      : '— لا يوجد بعد';
  const waitList =
    waitingMembers.length > 0
      ? waitingMembers
          .map((m) => {
            const tag =
              m.paymentStatus === 'pending'
                ? ' (قيد المراجعة)'
                : m.paymentStatus === 'excused_salary'
                ? ' (معذور لتأخر المرتب)'
                : '';
            return `⏳ ${m.name}${tag}`;
          })
          .join('\n')
      : '🎉 ما شاء الله، جميع الأعضاء أتمّوا السداد!';

  return [
    `📲 ملخص الشهر — ${group.name}`,
    `🗓 الدورة: ${group.cycleLabelAr}`,
    `────────────────`,
    `💰 حالة الصندوق:`,
    `• المستهدف الكلي: ${formatLyd(targetPool)} د.ل`,
    `• المجمّع المؤكد: ${formatLyd(collected)} د.ل (${pct}%)`,
    `• المتبقي للتحصيل: ${formatLyd(remaining)} د.ل`,
    `• نافذة السداد: من يوم ${graceWindow.start} إلى يوم ${graceWindow.end}`,
    `────────────────`,
    `✅ الأعضاء الذين دفعوا (${paidMembers.length}):`,
    paidList,
    ``,
    `⏳ الأعضاء المتبقون (${waitingMembers.length}):`,
    waitList,
    `────────────────`,
    `🎲 موعد القرعة القادمة: ${nextDrawText}`,
    `────────────────`,
    `جمعيّتي | Jamiyati — شفافية وأمان بلا إعلانات`,
  ].join('\n');
}

export function buildAgentReportText(
  groupName: string,
  regionLabel: string,
  agentName: string | undefined,
  shareAmount: number,
  members: GroupData['members'],
  lang: 'ar' | 'en'
): string {
  const expectedTotal = members.reduce((sum, m) => sum + m.shareType * shareAmount, 0);
  const confirmedMembers = members.filter((m) => m.paymentStatus === 'confirmed');
  const pendingMembers = members.filter((m) => m.paymentStatus === 'pending');
  const excusedMembers = members.filter((m) => m.paymentStatus === 'excused_salary');
  const unpaidMembers = members.filter((m) => m.paymentStatus === 'unpaid');
  const collectedTotal = members.reduce(
    (sum, m) => sum + getMemberMonthlyPaid(m, shareAmount),
    0
  );
  const remainingTotal = Math.max(0, expectedTotal - collectedTotal);

  if (lang === 'en') {
    const lines = [
      `🤝 Region Agent Cash Report — ${groupName}`,
      `📍 Region: ${regionLabel}`,
      agentName ? `👤 Agent: ${agentName}` : '',
      `👥 Members: ${members.length} (Paid: ${confirmedMembers.length} | Pending: ${pendingMembers.length} | Excused: ${excusedMembers.length} | Unpaid: ${unpaidMembers.length})`,
      `💵 Collected: ${formatLyd(collectedTotal)} LYD`,
      `⏳ Remaining: ${formatLyd(remainingTotal)} LYD`,
      `────────────────`,
      ...members.map((m) => {
        const due = formatLyd(m.shareType * shareAmount);
        const icon =
          m.paymentStatus === 'confirmed'
            ? '🟢'
            : m.paymentStatus === 'pending'
            ? '🟡'
            : m.paymentStatus === 'excused_salary'
            ? '🔵'
            : '🔴';
        return `${icon} ${m.name} (${due} LYD)${m.noPhone ? ' [No phone]' : ''}`;
      }),
      `────────────────`,
      `Sent via Jamiyati`,
    ].filter(Boolean);
    return lines.join('\n');
  }

  const lines = [
    `🤝 كشف مندوب المنطقة — ${groupName}`,
    `📍 المنطقة: ${regionLabel}`,
    agentName ? `👤 المندوب: ${agentName}` : '',
    `👥 عدد الأعضاء: ${members.length} (مدفوع: ${confirmedMembers.length} | قيد التأكيد: ${pendingMembers.length} | معذور: ${excusedMembers.length} | لم يدفع: ${unpaidMembers.length})`,
    `💵 إجمالي المبالغ المحصّلة: ${formatLyd(collectedTotal)} د.ل`,
    `⏳ إجمالي المتبقي بالمنطقة: ${formatLyd(remainingTotal)} د.ل`,
    `────────────────`,
    ...members.map((m) => {
      const due = formatLyd(m.shareType * shareAmount);
      const st =
        m.paymentStatus === 'confirmed'
          ? '🟢 تم التأكيد'
          : m.paymentStatus === 'pending'
          ? '🟡 بانتظار التأكيد'
          : m.paymentStatus === 'excused_salary'
          ? '🔵 معذور لتأخر المرتب'
          : '🔴 لم يدفع';
      return `${st} | ${m.name} (${due} د.ل)${m.noPhone ? ' [بدون هاتف]' : ''}`;
    }),
    `────────────────`,
    `جمعيّتي | Jamiyati`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function getDeveloperWhatsAppDigits(): string {
  return DEVELOPER_WHATSAPP;
}

export function isDeveloperPhone(phone?: string | null): boolean {
  if (!phone) return false;
  return normalizeLibyanPhone(phone) === '920825404';
}

export function generateSmartActivationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () =>
    Array.from({ length: 4 }, () => chars.charAt(Math.floor(Math.random() * chars.length))).join('');
  return `JMYT-${seg()}-${seg()}`;
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function getCurrentMonthCode(): string {
  return String(new Date().getMonth() + 1).padStart(2, '0');
}

export function getPreviousMonthCode(): string {
  const m = new Date().getMonth(); // 0..11, where 0 is Jan -> prev is 12
  return String(m === 0 ? 12 : m).padStart(2, '0');
}

export function generatePhoneActivationCode(phone: string, monthOverride?: string | number): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '';
  const last4 = digits.slice(-4);
  const reversed = last4.split('').reverse().join('');
  const monthNum =
    monthOverride !== undefined
      ? Math.min(12, Math.max(1, Number(monthOverride) || 1))
      : new Date().getMonth() + 1;
  const mm = String(monthNum).padStart(2, '0');
  return `PRO-${reversed}-${mm}`;
}

export function verifySmartActivationCode(
  code: string,
  phone?: string,
  monthOverride?: string | number
): boolean {
  const cleaned = code.trim().toUpperCase().replace(/\s+/g, '');
  if (phone) {
    const expected = generatePhoneActivationCode(phone, monthOverride);
    return Boolean(expected) && cleaned === expected;
  }
  return /^PRO-\d{4}-(0[1-9]|1[0-2])$/.test(cleaned);
}




export async function isWebAuthnAvailable(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      const info = await BiometricAuth.checkBiometry();
      return Boolean(info.isAvailable);
    }
    return (
      typeof window !== 'undefined' &&
      'PublicKeyCredential' in window &&
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function' &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(userName: string): Promise<string | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      await BiometricAuth.authenticate({
        reason: 'تأكيد بصمتك لتفعيل قفل تطبيق جمعيّتي',
        cancelTitle: 'إلغاء',
        allowDeviceCredential: true,
      });
      return 'native-biometric-' + Date.now();
    }
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'جمعيّتي | Jamiyati' },
        user: {
          id: userId,
          name: userName || 'member',
          displayName: userName || 'Jamiyati Member',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'preferred',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
    return credential ? credential.id : null;
  } catch {
    return null;
  }
}

export async function verifyBiometricCredential(credentialId: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform() || credentialId.startsWith('native-biometric-')) {
      await BiometricAuth.authenticate({
        reason: 'استخدم بصمتك لفتح تطبيق جمعيّتي',
        cancelTitle: 'إلغاء',
        allowDeviceCredential: true,
      });
      return true;
    }
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const rawId = Uint8Array.from(atob(credentialId.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
      c.charCodeAt(0)
    );
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: rawId }],
        userVerification: 'preferred',
        timeout: 60000,
      },
    });
    return !!assertion;
  } catch {
    return false;
  }
}


export interface ParsedWhatsAppMember {
  id: string;
  name: string;
  shareCount: 0.5 | 1 | 2;
  receivedPreviously: boolean;
}

export function parseWhatsAppMemberList(rawText: string): ParsedWhatsAppMember[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedWhatsAppMember[] = [];
  lines.forEach((line, idx) => {
    // Strip leading bullets, Arabic/Latin digits, parens, dashes, colons
    let cleaned = line
      .replace(/^[\d٠-٩]+\s*[.\-):–—/]+\s*/u, '')
      .replace(/^[\-*•▪▫️🔹🔸✅☑️💰⏳\s]+/u, '')
      .trim();

    if (!cleaned || cleaned.length < 2) return;

    // Detect if already received payout from text hints
    const receivedPreviously = /(استلم|مستلم|قبض|تم الاستلام|خالص|✅|💰|received|paid out)/i.test(line);

    // Detect share size
    let shareCount: 0.5 | 1 | 2 = 1;
    if (/(نصف سهم|نص سهم|0\.5|1\/2|half)/i.test(line)) {
      shareCount = 0.5;
    } else if (/(سهمين|2 سهم|double|2\s*shares)/i.test(line)) {
      shareCount = 2;
    }

    // Remove status annotations/parens from name and strip any unsafe HTML/script markup
    cleaned = cleaned
      .replace(/<\s*(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/[<>]/g, '')
      .replace(/(javascript|vbscript)\s*:/gi, '')
      .replace(/\(.*?(سهم|استلم|قبض|خالص|half|share|received).*?\)/gi, '')
      .replace(/(استلم سابقاً|استلم سابقا|تم الاستلام|استلم|قبض|نصف سهم|نص سهم|سهمين|سهم كامل)/g, '')
      .replace(/[✅☑️💰⏳💵🔴🟡🟢\-–—]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 80);

    if (cleaned.length >= 2) {
      results.push({
        id: `wa-${Date.now()}-${idx}`,
        name: cleaned,
        shareCount,
        receivedPreviously,
      });
    }
  });
  return results;
}

