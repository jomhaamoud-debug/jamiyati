import React, { useRef, useState } from 'react';
import {
  Upload,
  Banknote,
  CheckCircle2,
  XCircle,
  EyeOff,
  Loader2,
  ShieldAlert,
  ArrowLeftRight,
  FileCheck2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Clock,
  Lock,
  History,
  Eye,
} from 'lucide-react';
import { AuditLogEntry, GroupData, Language, PaymentReceipt, UserSession } from '../types';
import { t } from '../i18n';
import {
  extractPayoutFeeFromReceipt,
  formatLyd,
  getMemberMonthlyPaid,
  normalizeLibyanPhone,
  validateReceiptImageFile,
} from '../utils/storage';
import {
  canUserAccessReceiptImage,
  containsUnsafeMarkup,
  decryptReceiptImage,
  encryptReceiptImage,
  isSafeImageDataUrl,
  sanitizePlainText,
  verifyImageFileMagicBytes,
} from '../utils/security';

interface ReceiptsTabProps {
  lang: Language;
  group: GroupData;
  session: UserSession;
  isAdmin: boolean;
  hideSensitiveInfo?: boolean;
  initialMode?: 'transfer' | 'cash';
  onBackOverview?: () => void;
  onAddReceipt: (receipt: Omit<PaymentReceipt, 'id' | 'createdAt' | 'status'>) => void;
  onConfirmReceipt: (receiptId: string) => void;
  onRejectReceipt: (receiptId: string) => void;
  onOpenAdjustModal: (receipt: PaymentReceipt) => void;
}

export const ReceiptsTab: React.FC<ReceiptsTabProps> = ({
  lang,
  group,
  session,
  isAdmin,
  hideSensitiveInfo = false,
  initialMode = 'transfer',
  onBackOverview,
  onAddReceipt,
  onConfirmReceipt,
  onRejectReceipt,
  onOpenAdjustModal,
}) => {
  const dict = t(lang);
  const fileRef = useRef<HTMLInputElement>(null);

  const currentMember =
    group.members.find((m) => m.isCurrentUser || m.phone === session.phone) || group.members[0];
  const initialDue = currentMember ? currentMember.shareType * group.shareAmount : group.shareAmount;
  const initialPaid = currentMember ? getMemberMonthlyPaid(currentMember, group.shareAmount) : 0;
  const initialRemaining = initialPaid < initialDue ? Math.max(0, initialDue - initialPaid) : initialDue;

  const [mode, setMode] = useState<'transfer' | 'cash'>(initialMode);
  const [selectedMemberId, setSelectedMemberId] = useState(currentMember?.id || group.members[0]?.id || '');
  const [amount, setAmount] = useState(String(initialRemaining));
  const [reference, setReference] = useState('');
  const [bankName, setBankName] = useState('');
  const [cashReceiverName, setCashReceiverName] = useState('');
  const [note, setNote] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [ocrSummary, setOcrSummary] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceipt | null>(null);
  const [decryptedPreviewUrl, setDecryptedPreviewUrl] = useState<string | null>(null);
  const [decryptingPreview, setDecryptingPreview] = useState(false);
  const [ledgerView, setLedgerView] = useState<'ledger' | 'audit'>('ledger');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'confirmed' | 'pending' | 'payout' | 'adjustment'>('all');

  const pendingReceiptForMe = currentMember
    ? group.receipts.find((r) => r.memberId === currentMember.id && r.status === 'pending')
    : undefined;
  const isMemberLockedPending = Boolean(!isAdmin && pendingReceiptForMe);

  const suggestedCashReceivers = React.useMemo(() => {
    const list: Array<{ label: string; name: string }> = [];
    if (group.adminName?.trim()) {
      list.push({
        label: lang === 'ar' ? `الأمين: ${group.adminName}` : `Admin: ${group.adminName}`,
        name: group.adminName.trim(),
      });
    }
    group.members
      .filter((m) => m.isRegionAgent && m.name.trim() && m.name.trim() !== group.adminName?.trim())
      .forEach((m) => {
        list.push({
          label:
            lang === 'ar'
              ? `مندوب${m.region ? ` (${m.region})` : ''}: ${m.name}`
              : `Agent${m.region ? ` (${m.region})` : ''}: ${m.name}`,
          name: m.name.trim(),
        });
      });
    return list;
  }, [group.adminName, group.members, lang]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateReceiptImageFile(file);
    if (!validation.ok) {
      setError((lang === 'ar' ? validation.errorAr : validation.errorEn) || 'Invalid file');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    const magicOk = await verifyImageFileMagicBytes(file);
    if (!magicOk) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: محتوى الملف لا يطابق صيغة صورة حقيقية.'
          : 'Blocked for security: file header does not match a valid image.'
      );
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    setError('');
    setAnalyzing(true);
    setOcrSummary('');

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setImageDataUrl(dataUrl);
      try {
        const res = await fetch('/api/analyze-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/jpeg',
          }),
        });
        const data = await res.json();
        if (res.ok && data?.receipt) {
          if (data.receipt.amount > 0) {
            setAmount(String(data.receipt.amount));
          }
          if (data.receipt.reference) setReference(data.receipt.reference);
          if (data.receipt.bankName) setBankName(data.receipt.bankName);
          if (data.receipt.summaryAr) setOcrSummary(data.receipt.summaryAr);
        } else {
          setOcrSummary(
            lang === 'ar'
              ? 'تم إرفاق الصورة بنجاح — يمكنك التحقق من المبلغ وإدخاله يدوياً.'
              : 'Image attached — please verify and enter the transfer amount manually.'
          );
        }
      } catch {
        setOcrSummary(
          lang === 'ar'
            ? 'تعذرت القراءة الآلية حالياً (وضع عدم الاتصال أو انقطاع الخادم) — أدخل القيمة يدوياً.'
            : 'Automatic reader unavailable right now — please enter the amount manually.'
        );
      } finally {
        setAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMemberLockedPending) {
      setError(
        lang === 'ar'
          ? 'لديك طلب دفع قيد مراجعة الأمين حالياً — يرجى الانتظار.'
          : 'You already have a payment request pending admin review.'
      );
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(lang === 'ar' ? 'يرجى إدخال مبلغ صحيح أكبر من صفر.' : 'Please enter a valid amount > 0.');
      return;
    }

    if (
      containsUnsafeMarkup(bankName) ||
      containsUnsafeMarkup(reference) ||
      containsUnsafeMarkup(cashReceiverName) ||
      containsUnsafeMarkup(note)
    ) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML.'
          : 'Blocked for security: HTML or script code is not allowed.'
      );
      return;
    }

    const targetMember = isAdmin
      ? group.members.find((m) => m.id === selectedMemberId) || currentMember
      : currentMember;
    if (!targetMember) return;

    // Mandatory proof enforcement for members (prevents accidental/fake clicks)
    if (!isAdmin && mode === 'transfer' && !imageDataUrl) {
      setError(
        lang === 'ar'
          ? 'إلزامي: يجب رفع صورة قسيمة التحويل المصرفي قبل إرسال الطلب.'
          : 'Required: You must upload a bank transfer receipt image before submitting.'
      );
      return;
    }
    const cleanReceiver = sanitizePlainText(cashReceiverName, 80).trim();
    if (!isAdmin && mode === 'cash' && cleanReceiver.length < 2) {
      setError(
        lang === 'ar'
          ? 'إلزامي: يرجى كتابة اسم الشخص الذي استلم منك الكاش (الأمين أو مندوب المنطقة).'
          : 'Required: Please enter who received your cash (Admin or Region Agent).'
      );
      return;
    }

    const ownerPhone = normalizeLibyanPhone(targetMember.phone || session.phone);

    let encryptedImage: PaymentReceipt['encryptedImage'];
    if (mode === 'transfer' && imageDataUrl) {
      if (!isSafeImageDataUrl(imageDataUrl)) {
        setError(
          lang === 'ar'
            ? 'صورة القسيمة غير صالحة أو تالفة.'
            : 'Invalid receipt image data.'
        );
        return;
      }
      const mimeMatch = imageDataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,/i);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const encrypted = await encryptReceiptImage(
        imageDataUrl,
        mimeType,
        group.id,
        group.inviteCode,
        group.adminPhone,
        ownerPhone
      );
      if (encrypted) {
        encryptedImage = encrypted;
      }
    }

    const cleanNoteText = sanitizePlainText(note, 130).trim();
    const cashNoteFormatted = cleanReceiver
      ? sanitizePlainText(
          lang === 'ar'
            ? `استلام كاش بواسطة: ${cleanReceiver}${cleanNoteText ? ` — ${cleanNoteText}` : ''}`
            : `Cash received by: ${cleanReceiver}${cleanNoteText ? ` — ${cleanNoteText}` : ''}`,
          240
        )
      : sanitizePlainText(note, 240) ||
        (lang === 'ar' ? 'طلب تسجيل دفع نقدي كاش' : 'Cash payment request');

    onAddReceipt({
      groupId: group.id,
      memberId: targetMember.id,
      memberName: sanitizePlainText(targetMember.name, 80),
      ownerPhone,
      method: mode,
      amount: numericAmount,
      reference: sanitizePlainText(reference, 80) || undefined,
      bankName:
        mode === 'cash'
          ? cleanReceiver
            ? lang === 'ar'
              ? `كاش — المستلم: ${cleanReceiver}`
              : `Cash — Received by: ${cleanReceiver}`
            : lang === 'ar'
            ? 'نقدي كاش'
            : 'Cash'
          : sanitizePlainText(bankName, 100) || undefined,
      cashReceiverName: mode === 'cash' && cleanReceiver ? cleanReceiver : undefined,
      receiptDate: new Date().toISOString().slice(0, 10),
      encryptedImage,
      hasPrivateImage: Boolean(encryptedImage),
      note: mode === 'cash' ? cashNoteFormatted : sanitizePlainText(note, 240) || undefined,
      ocrSummary: sanitizePlainText(ocrSummary, 240) || undefined,
    });

    setReference('');
    setBankName('');
    setCashReceiverName('');
    setNote('');
    setImageDataUrl(undefined);
    setOcrSummary('');
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleOneTapCash = () => {
    if (!isAdmin) return;
    const targetMember = group.members.find((m) => m.id === selectedMemberId) || currentMember;
    if (!targetMember) return;
    const fullDue = targetMember.shareType * group.shareAmount;
    const alreadyPaid = getMemberMonthlyPaid(targetMember, group.shareAmount);
    const remainingDue = alreadyPaid > 0 && alreadyPaid < fullDue ? fullDue - alreadyPaid : fullDue;
    const chosenAmount = Number(amount);
    const cashAmount =
      Number.isFinite(chosenAmount) && chosenAmount > 0 && chosenAmount <= fullDue
        ? chosenAmount
        : remainingDue;
    const cleanReceiver = sanitizePlainText(cashReceiverName, 80).trim() || group.adminName;
    onAddReceipt({
      groupId: group.id,
      memberId: targetMember.id,
      memberName: sanitizePlainText(targetMember.name, 80),
      ownerPhone: normalizeLibyanPhone(targetMember.phone || session.phone),
      method: 'cash',
      amount: cashAmount,
      bankName: lang === 'ar' ? `كاش — المستلم: ${cleanReceiver}` : `Cash — Received by: ${cleanReceiver}`,
      cashReceiverName: cleanReceiver,
      receiptDate: new Date().toISOString().slice(0, 10),
      note:
        cashAmount < fullDue
          ? lang === 'ar'
            ? `دفعة كاش جزئية (${formatLyd(cashAmount)} من أصل ${formatLyd(fullDue)} د.ل) — المستلم: ${cleanReceiver}`
            : `Partial cash (${formatLyd(cashAmount)} / ${formatLyd(fullDue)} LYD) — Received by: ${cleanReceiver}`
          : lang === 'ar'
          ? `استلام كاش بواسطة: ${cleanReceiver}`
          : `Cash received by: ${cleanReceiver}`,
    });
  };

  const activeSelectedMember =
    group.members.find((m) => m.id === selectedMemberId) || currentMember;
  const activeMemberDue = activeSelectedMember
    ? activeSelectedMember.shareType * group.shareAmount
    : group.shareAmount;
  const activeMemberPaid = activeSelectedMember
    ? getMemberMonthlyPaid(activeSelectedMember, group.shareAmount)
    : 0;
  const activeMemberRemaining = Math.max(0, activeMemberDue - activeMemberPaid);

  const resolveReceiptOwnerPhone = (r: PaymentReceipt): string => {
    if (r.ownerPhone) return normalizeLibyanPhone(r.ownerPhone);
    const ownerMember = group.members.find((m) => m.id === r.memberId);
    return ownerMember ? normalizeLibyanPhone(ownerMember.phone) : '';
  };

  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collectedTotal = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);
  const remainingTotal = Math.max(0, targetPool - collectedTotal);
  const paidMembersCount = group.members.filter((m) => m.paymentStatus === 'confirmed').length;
  const receivedMembersCount = group.members.filter((m) => m.hasReceivedPayout).length;

  const receiptsSorted = group.receipts
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filteredReceipts = receiptsSorted.filter((r) => {
    if (ledgerFilter === 'all') return true;
    if (ledgerFilter === 'confirmed') return r.status === 'confirmed' && r.method !== 'payout' && r.method !== 'adjustment';
    if (ledgerFilter === 'pending') return r.status === 'pending';
    if (ledgerFilter === 'payout') return r.method === 'payout';
    if (ledgerFilter === 'adjustment') return r.method === 'adjustment';
    return true;
  });

  const auditLogsSorted: AuditLogEntry[] = (group.auditLogs || [])
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const formatExactDateTime = (iso: string) => {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const timePart = d.toLocaleTimeString(lang === 'ar' ? 'ar-LY' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return `${datePart} • ${timePart}`;
  };

  // Strict privacy gate: NEVER match by display name. Only verified owner phone or group admin phone.
  const canViewPrivateImage = (r: PaymentReceipt) =>
    canUserAccessReceiptImage({
      viewerPhone: session.phone,
      adminPhone: group.adminPhone,
      ownerPhone: resolveReceiptOwnerPhone(r),
    });

  const handleOpenPrivatePreview = async (r: PaymentReceipt) => {
    if (!canViewPrivateImage(r)) return;
    setPreviewReceipt(r);
    setDecryptedPreviewUrl(null);
    if (r.encryptedImage) {
      setDecryptingPreview(true);
      try {
        const plainUrl = await decryptReceiptImage(
          r.encryptedImage,
          group.id,
          group.inviteCode,
          group.adminPhone,
          resolveReceiptOwnerPhone(r),
          session.phone
        );
        setDecryptedPreviewUrl(plainUrl);
      } finally {
        setDecryptingPreview(false);
      }
    } else if (isSafeImageDataUrl(r.imageDataUrl)) {
      setDecryptedPreviewUrl(r.imageDataUrl || null);
    }
  };

  const handleClosePrivatePreview = () => {
    setPreviewReceipt(null);
    setDecryptedPreviewUrl(null);
  };

  return (
    <section className="w-full max-w-full space-y-4 overflow-x-hidden">
      {/* Header */}
      <div className="glass-panel w-full max-w-full min-w-0 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {onBackOverview && (
              <button
                type="button"
                onClick={onBackOverview}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-300 hover:text-blue-200"
              >
                {lang === 'ar' ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
                {dict.navHome}
              </button>
            )}
            <h2 className="text-lg font-bold text-white sm:text-xl">🧾 {dict.receiptsTitle}</h2>
            <p className="mt-1 break-words text-xs text-slate-400">{dict.receiptsSubtitle}</p>
          </div>

          {/* Method Toggle */}
          <div className="inline-flex w-full max-w-full rounded-xl bg-black/30 p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setMode('transfer')}
              className={`min-h-[38px] flex-1 rounded-lg px-3 py-1 text-xs font-semibold transition sm:flex-none sm:px-3.5 sm:whitespace-nowrap ${
                mode === 'transfer' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {dict.quickUploadReceipt}
            </button>
            <button
              type="button"
              onClick={() => setMode('cash')}
              className={`min-h-[38px] flex-1 rounded-lg px-3 py-1 text-xs font-semibold transition sm:flex-none sm:px-3.5 sm:whitespace-nowrap ${
                mode === 'cash' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {dict.cashPaymentBtn}
            </button>
          </div>
        </div>

        {/* Submission Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <span>{lang === 'ar' ? 'اسم المشترك' : 'Member'}</span>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                    <Lock className="h-2.5 w-2.5" />
                    {lang === 'ar' ? 'مقفل على حسابك' : 'Locked to you'}
                  </span>
                )}
              </label>
              <select
                value={selectedMemberId}
                disabled={!isAdmin}
                onChange={(e) => {
                  setSelectedMemberId(e.target.value);
                  const m = group.members.find((x) => x.id === e.target.value);
                  if (m) {
                    const mDue = m.shareType * group.shareAmount;
                    const mPaid = getMemberMonthlyPaid(m, group.shareAmount);
                    const mRem = mPaid > 0 && mPaid < mDue ? mDue - mPaid : mDue;
                    setAmount(String(mRem));
                  }
                }}
                className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none disabled:opacity-75"
              >
                {group.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.shareType * group.shareAmount} {dict.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {lang === 'ar' ? 'المبلغ (د.ل)' : 'Amount (LYD)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                step="0.5"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-num min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Split Monthly Payment Helper */}
          <div className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sky-100">
                {lang === 'ar'
                  ? 'يمكنك دفع قسط الشهر على دفعتين (جزء كاش + جزء تحويل مصرفي) وسيُجمعان تلقائياً.'
                  : 'You can split your monthly payment (e.g. cash + bank transfer) — auto-summed.'}
              </span>
              {activeMemberDue > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setAmount(String(Math.round((activeMemberDue / 2) * 100) / 100))
                    }
                    className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/25"
                  >
                    {lang === 'ar'
                      ? `نصف القسط (${hideSensitiveInfo ? '****' : formatLyd(activeMemberDue / 2)})`
                      : `Half (${hideSensitiveInfo ? '****' : formatLyd(activeMemberDue / 2)})`}
                  </button>
                  {activeMemberRemaining > 0 && activeMemberRemaining < activeMemberDue && (
                    <button
                      type="button"
                      onClick={() => setAmount(String(activeMemberRemaining))}
                      className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/25"
                    >
                      {lang === 'ar'
                        ? `كامل المتبقي (${hideSensitiveInfo ? '****' : formatLyd(activeMemberRemaining)})`
                        : `Remaining (${hideSensitiveInfo ? '****' : formatLyd(activeMemberRemaining)})`}
                    </button>
                  )}
                </div>
              )}
            </div>
            {activeMemberPaid > 0 && activeMemberPaid < activeMemberDue && (
              <p className="mt-1.5 text-[11px] font-semibold text-[#F1D57A]">
                {lang === 'ar'
                  ? `المدفوع حتى الآن هذا الشهر: ${hideSensitiveInfo ? '******' : formatLyd(activeMemberPaid)} د.ل · المتبقي لإكمال القسط: ${hideSensitiveInfo ? '******' : formatLyd(activeMemberRemaining)} د.ل`
                  : `Paid this month: ${hideSensitiveInfo ? '******' : formatLyd(activeMemberPaid)} LYD · Remaining: ${hideSensitiveInfo ? '******' : formatLyd(activeMemberRemaining)} LYD`}
              </p>
            )}
          </div>

          {mode === 'transfer' ? (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={handleFileChange}
                className="hidden"
                id="receipt-file-input"
              />
              <label
                htmlFor="receipt-file-input"
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-blue-400/40 bg-blue-600/[0.06] p-6 text-center hover:bg-blue-600/10 transition"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
                    <span className="text-xs font-medium text-blue-200">{dict.readingReceipt}</span>
                  </>
                ) : imageDataUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={imageDataUrl}
                      alt="Receipt preview"
                      referrerPolicy="no-referrer"
                      className="max-h-40 rounded-xl border border-white/10 object-contain"
                    />
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      {lang === 'ar' ? 'تم إرفاق صورة القسيمة (اضغط للتغيير)' : 'Receipt attached (tap to change)'}
                    </span>
                  </div>
                ) : (
                  <>
                    <Upload className="h-7 w-7 text-blue-300" />
                    <span className="text-sm font-semibold text-white">{dict.uploadReceiptLabel}</span>
                    <span className="text-[11px] text-slate-400">{dict.uploadHint}</span>
                  </>
                )}
              </label>

              {ocrSummary && (
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#F1D57A]">
                  {ocrSummary}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder={lang === 'ar' ? 'اسم المصرف / الخدمة (مثال: لي باي)' : 'Bank / service (e.g. LyPay)'}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={lang === 'ar' ? 'رقم العملية / المرجع' : 'Reference number'}
                  className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
              <div className="flex items-start gap-2.5">
                <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-bold text-emerald-100">
                    {isAdmin
                      ? lang === 'ar'
                        ? 'اسم مستلم الكاش (الأمين أو مندوب المنطقة):'
                        : 'Cash receiver name (Admin or Region Agent):'
                      : lang === 'ar'
                      ? 'إلزامي: اكتب اسم الشخص الذي استلم منك الكاش (الأمين أو مندوب المنطقة) *'
                      : 'Required: Enter the name of who received your cash *'}
                  </p>
                  {suggestedCashReceivers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedCashReceivers.map((rec) => {
                        const selected = cashReceiverName.trim() === rec.name;
                        return (
                          <button
                            key={rec.label}
                            type="button"
                            onClick={() => {
                              setCashReceiverName(rec.name);
                              setError('');
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? 'border-emerald-300 bg-emerald-600 text-white'
                                : 'border-emerald-400/30 bg-black/30 text-emerald-100 hover:bg-emerald-500/20'
                            }`}
                          >
                            {rec.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <input
                    type="text"
                    value={cashReceiverName}
                    onChange={(e) => {
                      setCashReceiverName(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={
                      lang === 'ar'
                        ? 'مثال: اسم الأمين أو مندوب المنطقة'
                        : 'e.g. Admin or Region Agent name'
                    }
                    className="min-h-[42px] w-full rounded-xl border border-emerald-400/30 bg-[#0B0F17] px-3.5 text-xs font-semibold text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>
              {isAdmin && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleOneTapCash}
                    className="min-h-[40px] w-full rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 transition sm:w-auto sm:whitespace-nowrap"
                  >
                    {lang === 'ar' ? 'تسجيل كاش سريع (للأمين) 💵' : 'Quick Cash Entry (Admin) 💵'}
                  </button>
                </div>
              )}
            </div>
          )}

          {isMemberLockedPending && pendingReceiptForMe && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-500/12 px-4 py-3 text-xs text-amber-100">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div>
                <p className="font-bold text-amber-200">
                  {lang === 'ar' ? '⏳ بانتظار مراجعة الأمين (مقفل مؤقتاً)' : '⏳ Waiting for Admin Review (Temporarily Locked)'}
                </p>
                <p className="mt-0.5 text-[11px] text-amber-100/85">
                  {lang === 'ar'
                    ? `تم إرسال طلبك بقيمة ${hideSensitiveInfo ? '****' : formatLyd(pendingReceiptForMe.amount)} د.ل — لا يُضاف أي مبلغ للرصيد إلا بعد موافقة الأمين.`
                    : `Your request of ${hideSensitiveInfo ? '****' : formatLyd(pendingReceiptForMe.amount)} LYD is pending — no balance added until approved.`}
                </p>
              </div>
            </div>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={lang === 'ar' ? 'ملاحظة اختيارية...' : 'Optional note...'}
            className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={analyzing || isMemberLockedPending}
            className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-65 ${
              isMemberLockedPending
                ? 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'royal-btn text-white'
            }`}
          >
            {isMemberLockedPending
              ? lang === 'ar'
                ? '⏳ بانتظار مراجعة الأمين'
                : '⏳ Waiting for Admin Review'
              : isAdmin
              ? mode === 'transfer'
                ? dict.submitReceiptBtn
                : dict.cashPaymentBtn
              : lang === 'ar'
              ? 'دفعت السهم 📤 — إرسال الإثبات لمراجعة الأمين'
              : 'Paid Share 📤 — Send Proof for Review'}
          </button>
        </form>
      </div>

      {/* Transparent Fund Summary (Visible to ALL Members) */}
      <div className="glass-panel w-full max-w-full rounded-3xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-emerald-300" />
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'كشف الصندوق الشفاف (مرئي لجميع الأعضاء)' : 'Transparent Fund Ledger (Visible to All)'}
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
            <Lock className="h-3 w-3 text-[#F1D57A]" />
            {isAdmin
              ? lang === 'ar'
                ? 'أنت الأمين (التعديلات تُوثّق في السجل)'
                : 'Admin mode (edits auto-logged)'
              : lang === 'ar'
              ? 'مشاهدة فقط — التعديل للأمين'
              : 'View-only — Admin edits only'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3">
            <p className="text-[11px] text-emerald-200/85">
              {lang === 'ar' ? 'المجمّع المؤكد بالصندوق' : 'Collected in Fund'}
            </p>
            <p className="font-num mt-0.5 text-base font-bold text-emerald-100">
              {hideSensitiveInfo ? '******' : formatLyd(collectedTotal)}{' '}
              <span className="text-[10px] font-normal">{dict.currency}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#D4AF37]/10 p-3">
            <p className="text-[11px] text-[#F1D57A]/85">
              {lang === 'ar' ? 'المتبقي لإكمال الدورة' : 'Remaining'}
            </p>
            <p className="font-num mt-0.5 text-base font-bold text-[#F1D57A]">
              {hideSensitiveInfo ? '******' : formatLyd(remainingTotal)}{' '}
              <span className="text-[10px] font-normal">{dict.currency}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-blue-400/25 bg-blue-500/10 p-3">
            <p className="text-[11px] text-blue-200/85">
              {lang === 'ar' ? 'من دفع هذا الشهر' : 'Paid This Month'}
            </p>
            <p className="font-num mt-0.5 text-base font-bold text-white">
              {paidMembersCount} / {group.members.length}
            </p>
          </div>
          <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3">
            <p className="text-[11px] text-sky-200/85">
              {lang === 'ar' ? 'استلموا الجمعية 💰' : 'Received Payout'}
            </p>
            <p className="font-num mt-0.5 text-base font-bold text-sky-100">
              {receivedMembersCount} / {group.members.length}
            </p>
          </div>
        </div>

        {/* View Switcher: Transactions Ledger vs Immutable Audit Log */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setLedgerView('ledger')}
            className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition sm:flex-none ${
              ledgerView === 'ledger'
                ? 'border-blue-400/50 bg-blue-600/25 text-white'
                : 'border-white/10 bg-[#0B0F17]/60 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {lang === 'ar'
              ? `سجل الحركات والدفعات (${receiptsSorted.length})`
              : `Transactions (${receiptsSorted.length})`}
          </button>
          <button
            type="button"
            onClick={() => setLedgerView('audit')}
            className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition sm:flex-none ${
              ledgerView === 'audit'
                ? 'border-[#D4AF37]/55 bg-[#D4AF37]/20 text-[#F1D57A]'
                : 'border-white/10 bg-[#0B0F17]/60 text-slate-300 hover:bg-white/[0.06]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {lang === 'ar'
              ? `سجل الرقابة والشفافية (${auditLogsSorted.length})`
              : `Audit Log (${auditLogsSorted.length})`}
          </button>
        </div>

        {ledgerView === 'ledger' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                { key: 'all', labelAr: 'الكل', labelEn: 'All' },
                { key: 'confirmed', labelAr: 'مدفوع مؤكد', labelEn: 'Confirmed' },
                { key: 'pending', labelAr: 'قيد المراجعة', labelEn: 'Pending' },
                { key: 'payout', labelAr: 'تسليم الجمعية 💰', labelEn: 'Payouts' },
                { key: 'adjustment', labelAr: 'تصحيحات', labelEn: 'Adjustments' },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setLedgerFilter(f.key)}
                className={`min-h-[30px] rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                  ledgerFilter === f.key
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                    : 'border-white/10 bg-black/25 text-slate-400 hover:text-slate-200'
                }`}
              >
                {lang === 'ar' ? f.labelAr : f.labelEn}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Audit Policy Note */}
      <div className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-[11px] text-slate-400">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#D4AF37]" />
        <span>{dict.noFinancialDelete}</span>
      </div>

      {/* Immutable Audit Log Timeline */}
      {ledgerView === 'audit' ? (
        <div className="space-y-2.5">
          {auditLogsSorted.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#121826]/80 p-6 text-center text-xs text-slate-400">
              {lang === 'ar'
                ? 'لا توجد تعديلات إدارية مسجّلة حتى الآن — أي تأكيد دفع أو تصحيح مبلغ أو تبديل دور يقوم به الأمين سيظهر هنا تلقائياً بالتاريخ والوقت.'
                : 'No admin modifications logged yet — every confirmation, adjustment, or turn swap appears here automatically with exact timestamp.'}
            </div>
          ) : (
            auditLogsSorted.map((entry) => (
              <article
                key={entry.id}
                className="w-full max-w-full rounded-2xl border border-[#D4AF37]/25 bg-[#121826]/95 p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F1D57A]" />
                    <div className="min-w-0">
                      <p className="break-words text-xs font-semibold text-white sm:text-sm">
                        {lang === 'ar' ? entry.summaryAr : entry.summaryEn}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>
                          {lang === 'ar' ? 'بواسطة:' : 'By:'}{' '}
                          <strong className="text-blue-200">{entry.actorName}</strong>
                        </span>
                        <span>·</span>
                        <span className="font-num">{formatExactDateTime(entry.createdAt)}</span>
                      </p>
                    </div>
                  </div>
                  {typeof entry.amount === 'number' && (
                    <span
                      className={`font-num shrink-0 rounded-lg border px-2 py-0.5 text-xs font-bold ${
                        entry.amount < 0
                          ? 'border-red-400/35 bg-red-500/15 text-red-200'
                          : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                      }`}
                    >
                      {hideSensitiveInfo
                        ? '******'
                        : `${entry.amount > 0 ? '+' : ''}${formatLyd(entry.amount)} ${dict.currency}`}
                    </span>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      ) : (
      /* Ledger List */
      <div className="space-y-2.5">
        {filteredReceipts.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121826]/80 p-6 text-center text-xs text-slate-400">
            {lang === 'ar' ? 'لا توجد حركات مطابقة لهذا التصنيف.' : 'No transactions match this filter.'}
          </div>
        ) : (
        filteredReceipts.map((r) => {
          const isVisible = canViewPrivateImage(r);
          const feeInfo = r.method === 'payout' ? extractPayoutFeeFromReceipt(r) : null;
          return (
            <article
              key={r.id}
              className="w-full max-w-full min-w-0 rounded-2xl border border-white/[0.08] bg-[#121826]/90 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-words text-sm font-bold text-white">{r.memberName}</h3>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs text-slate-300">
                      {r.method === 'cash'
                        ? lang === 'ar'
                          ? 'دفع نقدي كاش'
                          : 'Cash'
                        : r.method === 'payout'
                        ? lang === 'ar'
                          ? 'تسليم الجمعية الكامل 🧾'
                          : 'Full Payout Delivery 🧾'
                        : r.method === 'adjustment'
                        ? lang === 'ar'
                          ? 'تصحيح حركة'
                          : 'Adjustment'
                        : r.bankName || (lang === 'ar' ? 'تحويل مصرفي' : 'Bank Transfer')}
                    </span>
                    {feeInfo && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#F1D57A]">
                        {lang === 'ar'
                          ? `تجديد التطبيق -${formatLyd(feeInfo.fee)} د.ل`
                          : `App Renewal -${formatLyd(feeInfo.fee)} LYD`}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-num inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-500" />
                      {formatExactDateTime(r.confirmedAt || r.createdAt)}
                    </span>
                    {r.reference && (
                      <>
                        <span>·</span>
                        <span className="font-num break-all">Ref: {r.reference}</span>
                      </>
                    )}
                  </div>
                  {r.note && <p className="mt-1.5 break-words text-xs text-slate-300">{r.note}</p>}
                  {r.ocrSummary && <p className="mt-1 break-words text-[11px] text-[#F1D57A]">{r.ocrSummary}</p>}
                </div>

                <div className="text-end shrink-0">
                  <div
                    className={`font-num text-base font-bold ${
                      r.amount < 0 ? 'text-red-300' : 'text-white'
                    }`}
                  >
                    {hideSensitiveInfo
                      ? '******'
                      : `${r.amount > 0 ? '+' : ''}${formatLyd(r.amount)}`}{' '}
                    {dict.currency}
                  </div>
                  {feeInfo && (
                    <p className="text-[10px] text-emerald-300">
                      {lang === 'ar' ? 'الصافي بعد خصم التجديد' : 'Net after renewal fee'}
                    </p>
                  )}
                  <div className="mt-1 text-[11px] font-medium">
                    {r.status === 'confirmed' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {dict.statusConfirmed}
                      </span>
                    ) : r.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 text-red-300">
                        <XCircle className="h-3.5 w-3.5" />
                        {lang === 'ar' ? 'مرفوض' : 'Rejected'}
                      </span>
                    ) : (
                      <span className="text-amber-300">{dict.statusPending}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Transparent Payout App Renewal Breakdown */}
              {feeInfo && (
                <div className="mt-3 space-y-1 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.08] p-3 text-xs">
                  <p className="mb-1 text-[11px] font-bold text-[#F1D57A]">
                    {lang === 'ar'
                      ? '💰 تفاصيل صافي تسليم الجمعية (مرئية لجميع الأعضاء):'
                      : '💰 Net Payout Breakdown (Visible to all members):'}
                  </p>
                  <div className="flex items-center justify-between gap-2 text-slate-300">
                    <span>{lang === 'ar' ? 'إجمالي الجمعية:' : 'Gross Payout:'}</span>
                    <span className="font-num font-semibold text-white">
                      {hideSensitiveInfo ? '******' : formatLyd(feeInfo.gross)} {dict.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-amber-200">
                    <span>
                      {lang === 'ar'
                        ? 'استقطاع تجديد اشتراك التطبيق الشهري:'
                        : 'Monthly app renewal fee:'}
                    </span>
                    <span className="font-num font-bold text-amber-300">
                      -{formatLyd(feeInfo.fee)} {dict.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1 font-bold text-emerald-300">
                    <span>{lang === 'ar' ? 'الصافي المسلّم فعلياً للمستلم:' : 'Net Delivered to Recipient:'}</span>
                    <span className="font-num">
                      {hideSensitiveInfo ? '******' : formatLyd(feeInfo.net)} {dict.currency}
                    </span>
                  </div>
                </div>
              )}

              {/* Privacy-Protected Encrypted Receipt Thumbnail */}
              {(r.encryptedImage || r.hasPrivateImage || r.imageDataUrl) && (
                <div className="mt-3">
                  {isVisible ? (
                    <button
                      type="button"
                      onClick={() => handleOpenPrivatePreview(r)}
                      className="inline-flex items-center gap-2 rounded-xl border border-blue-400/25 bg-blue-600/10 px-3 py-1.5 text-xs text-blue-200 hover:bg-blue-600/20 transition"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar'
                          ? 'عرض صورة القسيمة المشفرة 🔒'
                          : 'View encrypted receipt image 🔒'}
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                      <EyeOff className="h-3.5 w-3.5" />
                      {dict.privateImageLabel}
                    </span>
                  )}
                </div>
              )}

              {/* Admin Controls */}
              {isAdmin && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
                  {r.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onConfirmReceipt(r.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {dict.confirmAddBalance}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectReceipt(r.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 text-xs font-medium text-red-200 hover:bg-red-500/20 transition"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {dict.rejectReceipt}
                      </button>
                    </>
                  )}
                  {r.status === 'confirmed' && r.method !== 'adjustment' && (
                    <button
                      type="button"
                      onClick={() => onOpenAdjustModal(r)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      {dict.correctEntry}
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        }))}
      </div>
      )}

      {/* Private Encrypted Image Preview Modal */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={handleClosePrivatePreview}
        >
          <div
            className="glass-panel max-h-[90vh] w-full max-w-lg overflow-auto rounded-3xl p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">{previewReceipt.memberName}</h3>
                <p className="text-[11px] text-slate-400">{dict.privateImageLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleClosePrivatePreview}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white"
              >
                {dict.close}
              </button>
            </div>
            {decryptingPreview ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-blue-200">
                <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
                <span>
                  {lang === 'ar' ? 'جاري فك التشفير بأمان...' : 'Decrypting securely...'}
                </span>
              </div>
            ) : decryptedPreviewUrl ? (
              <img
                src={decryptedPreviewUrl}
                alt={previewReceipt.memberName}
                referrerPolicy="no-referrer"
                className="w-full rounded-2xl object-contain"
              />
            ) : (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center text-xs text-red-200">
                {lang === 'ar'
                  ? 'غير مصرح لك بعرض هذه القسيمة أو تعذر التحقق من سلامة التشفير.'
                  : 'Unauthorized to view this receipt or encrypted data verification failed.'}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
