import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Upload,
  Banknote,
  ShieldCheck,
  FileCheck2,
  Loader2,
  AlertCircle,
  Lock,
  UserCheck,
  Send,
} from 'lucide-react';
import { GroupData, GroupMember, Language, PaymentReceipt, UserSession } from '../types';
import {
  formatLyd,
  getMemberMonthlyPaid,
  normalizeLibyanPhone,
  validateReceiptImageFile,
} from '../utils/storage';
import {
  containsUnsafeMarkup,
  encryptReceiptImage,
  isSafeImageDataUrl,
  sanitizePlainText,
  verifyImageFileMagicBytes,
} from '../utils/security';
import { getEffectiveContributionMode, isSolidarityFund } from '../utils/groupTypes';

interface PayShareModalProps {
  open: boolean;
  lang: Language;
  group: GroupData;
  member: GroupMember;
  session: UserSession;
  hideSensitiveInfo?: boolean;
  onClose: () => void;
  onSubmitProof: (receipt: Omit<PaymentReceipt, 'id' | 'createdAt' | 'status'>) => void;
}

export const PayShareModal: React.FC<PayShareModalProps> = ({
  open,
  lang,
  group,
  member,
  session,
  hideSensitiveInfo = false,
  onClose,
  onSubmitProof,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const isFund = isSolidarityFund(group);
  const isOpenContribution = isFund && getEffectiveContributionMode(group) === 'open';
  const fullDue = member.shareType * group.shareAmount;
  const alreadyPaid = getMemberMonthlyPaid(member, group.shareAmount);
  const remainingDue = alreadyPaid < fullDue ? Math.max(0, fullDue - alreadyPaid) : fullDue;

  const [method, setMethod] = useState<'transfer' | 'cash'>('transfer');
  const [amount, setAmount] = useState<string>(String(remainingDue));
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [bankName, setBankName] = useState('');
  const [reference, setReference] = useState('');
  const [cashReceiverName, setCashReceiverName] = useState('');
  const [note, setNote] = useState('');
  const [ocrSummary, setOcrSummary] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Reset fields cleanly each time modal opens
  React.useEffect(() => {
    if (open) {
      const due = member.shareType * group.shareAmount;
      const paid = getMemberMonthlyPaid(member, group.shareAmount);
      const rem = paid < due ? Math.max(0, due - paid) : due;
      setAmount(String(rem));
      setImageDataUrl(undefined);
      setBankName('');
      setReference('');
      setCashReceiverName('');
      setNote('');
      setOcrSummary('');
      setError('');
      setAnalyzing(false);
      setSubmitting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }, [open, member, group.shareAmount]);

  const suggestedCashReceivers = useMemo(() => {
    const list: Array<{ label: string; name: string }> = [];
    const adminName = group.adminName?.trim();
    if (adminName) {
      list.push({
        label: lang === 'ar' ? `الأمين: ${adminName}` : `Admin: ${adminName}`,
        name: adminName,
      });
    }
    group.members
      .filter((m) => m.isRegionAgent && m.name.trim())
      .forEach((m) => {
        if (m.name.trim() === adminName) return;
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

  if (!open) return null;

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
          if (data.receipt.amount > 0) setAmount(String(data.receipt.amount));
          if (data.receipt.reference) setReference(data.receipt.reference);
          if (data.receipt.bankName) setBankName(data.receipt.bankName);
          if (data.receipt.summaryAr) setOcrSummary(data.receipt.summaryAr);
        } else {
          setOcrSummary(
            lang === 'ar'
              ? 'تم إرفاق صورة القسيمة بنجاح ✅'
              : 'Receipt image attached successfully ✅'
          );
        }
      } catch {
        setOcrSummary(
          lang === 'ar'
            ? 'تم إرفاق صورة القسيمة — تأكد من مطابقة المبلغ قبل الإرسال.'
            : 'Receipt image attached — verify the amount before submitting.'
        );
      } finally {
        setAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || analyzing) return;

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال مبلغ صحيح أكبر من صفر.'
          : 'Please enter a valid amount greater than 0.'
      );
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

    const ownerPhone = normalizeLibyanPhone(member.phone || session.phone);

    if (method === 'transfer') {
      if (!imageDataUrl) {
        setError(
          lang === 'ar'
            ? 'إلزامي: يجب رفع صورة قسيمة التحويل المصرفي قبل الإرسال.'
            : 'Required: You must upload a bank transfer receipt image before submitting.'
        );
        return;
      }
      if (!isSafeImageDataUrl(imageDataUrl)) {
        setError(
          lang === 'ar'
            ? 'صورة القسيمة غير صالحة أو تالفة.'
            : 'Invalid receipt image data.'
        );
        return;
      }

      setSubmitting(true);
      setError('');
      try {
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
        if (!encrypted) {
          setError(
            lang === 'ar'
              ? 'تعذر تشفير صورة القسيمة — حاول اختيار صورة أخرى.'
              : 'Could not encrypt receipt image — please try another image.'
          );
          return;
        }
        onSubmitProof({
          groupId: group.id,
          memberId: member.id,
          memberName: sanitizePlainText(member.name, 80),
          ownerPhone,
          method: 'transfer',
          amount: numericAmount,
          bankName: sanitizePlainText(bankName, 100) || undefined,
          reference: sanitizePlainText(reference, 80) || undefined,
          receiptDate: new Date().toISOString().slice(0, 10),
          encryptedImage: encrypted,
          hasPrivateImage: true,
          note:
            sanitizePlainText(note, 240) ||
            (lang === 'ar' ? 'إثبات تحويل مصرفي مرفق' : 'Bank transfer proof attached'),
          ocrSummary: sanitizePlainText(ocrSummary, 240) || undefined,
        });
        onClose();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Cash mode: receiver name is strictly mandatory
    const cleanReceiver = sanitizePlainText(cashReceiverName, 80).trim();
    if (cleanReceiver.length < 2) {
      setError(
        lang === 'ar'
          ? 'إلزامي: يرجى كتابة اسم الشخص الذي استلم منك الكاش (الأمين أو مندوب المنطقة).'
          : 'Required: Please enter the name of the person who received your cash (Admin or Region Agent).'
      );
      return;
    }

    const cleanNote = sanitizePlainText(note, 130).trim();
    const fullNote = sanitizePlainText(
      lang === 'ar'
        ? `استلام كاش بواسطة: ${cleanReceiver}${cleanNote ? ` — ${cleanNote}` : ''}`
        : `Cash received by: ${cleanReceiver}${cleanNote ? ` — ${cleanNote}` : ''}`,
      240
    );

    onSubmitProof({
      groupId: group.id,
      memberId: member.id,
      memberName: sanitizePlainText(member.name, 80),
      ownerPhone,
      method: 'cash',
      amount: numericAmount,
      bankName: lang === 'ar' ? `كاش — المستلم: ${cleanReceiver}` : `Cash — Received by: ${cleanReceiver}`,
      cashReceiverName: cleanReceiver,
      receiptDate: new Date().toISOString().slice(0, 10),
      note: fullNote,
    });
    onClose();
  };

  const hasValidProof =
    method === 'transfer'
      ? Boolean(imageDataUrl)
      : sanitizePlainText(cashReceiverName, 80).trim().length >= 2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/15 bg-[#0F1523] p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F1D57A]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white sm:text-lg">
                {lang === 'ar' ? 'تأكيد إثبات الدفع — دفعت السهم 📤' : 'Verify Payment Proof — Paid Share 📤'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'لمنع الضغط الخاطئ أو الوهمي، يجب إرفاق إثبات حقيقي قبل الإرسال.'
                  : 'Real proof is mandatory before sending to prevent accidental or fake requests.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5 text-slate-300 hover:bg-white/10"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Method Selector */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-black/35 p-1.5">
          <button
            type="button"
            onClick={() => {
              setMethod('transfer');
              setError('');
            }}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
              method === 'transfer'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Upload className="h-4 w-4" />
            <span>{lang === 'ar' ? 'تحويل مصرفي (صورة)' : 'Bank Transfer (Image)'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMethod('cash');
              setError('');
            }}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
              method === 'cash'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Banknote className="h-4 w-4" />
            <span>{lang === 'ar' ? 'كاش (اسم المستلم)' : 'Cash (Receiver Name)'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Amount & Quick Split / Flexible Presets */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <label className="font-semibold text-slate-200">
                {isOpenContribution
                  ? lang === 'ar'
                    ? 'مبلغ المساهمة المفتوح (د.ل)'
                    : 'Flexible Contribution (LYD)'
                  : lang === 'ar'
                  ? 'المبلغ المدفوع (د.ل)'
                  : 'Amount Paid (LYD)'}
              </label>
              <span className="font-num text-[11px] text-slate-400">
                {isOpenContribution
                  ? lang === 'ar'
                    ? 'مفتوح حسب رغبتك'
                    : 'Any amount > 0'
                  : lang === 'ar'
                  ? `المتبقي لقسطك: ${hideSensitiveInfo ? '****' : formatLyd(remainingDue)} د.ل`
                  : `Remaining: ${hideSensitiveInfo ? '****' : formatLyd(remainingDue)} LYD`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                dir="ltr"
                min="1"
                step="0.5"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-num min-h-[46px] flex-1 rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm font-bold text-white focus:border-blue-500 focus:outline-none"
              />
              {isOpenContribution ? (
                [50, 100, 200, 500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="font-num min-h-[46px] rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    {preset}
                  </button>
                ))
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setAmount(String(remainingDue))}
                    className="min-h-[46px] rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    {lang === 'ar' ? (isFund ? 'كامل المساهمة' : 'كامل القسط') : 'Full'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round((fullDue / 2) * 100) / 100))}
                    className="min-h-[46px] rounded-xl border border-sky-400/30 bg-sky-500/15 px-3 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    {lang === 'ar' ? 'نصف القسط' : 'Half'}
                  </button>
                </>
              )}
            </div>
          </div>

          {method === 'transfer' ? (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={handleFileChange}
                className="hidden"
                id="pay-share-receipt-input"
              />
              <label
                htmlFor="pay-share-receipt-input"
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition ${
                  imageDataUrl
                    ? 'border-emerald-400/50 bg-emerald-500/[0.08]'
                    : 'border-blue-400/45 bg-blue-600/[0.08] hover:bg-blue-600/[0.14]'
                }`}
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-7 w-7 animate-spin text-blue-300" />
                    <span className="text-xs font-semibold text-blue-200">
                      {lang === 'ar' ? 'جاري التحقق من الصورة...' : 'Verifying image...'}
                    </span>
                  </>
                ) : imageDataUrl ? (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={imageDataUrl}
                      alt="Transfer proof"
                      referrerPolicy="no-referrer"
                      className="max-h-36 rounded-xl border border-white/15 object-contain"
                    />
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      <FileCheck2 className="h-4 w-4" />
                      {lang === 'ar' ? 'تم إرفاق قسيمة التحويل (اضغط للتغيير)' : 'Receipt attached (tap to change)'}
                    </span>
                  </div>
                ) : (
                  <>
                    <Upload className="h-7 w-7 text-blue-300" />
                    <span className="text-sm font-bold text-white">
                      {lang === 'ar' ? 'ارفع صورة قسيمة التحويل المصرفي *' : 'Upload Bank Transfer Receipt Image *'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {lang === 'ar'
                        ? 'إلزامي • تُشفّر الصورة ولا يراها إلا أنت والأمين فقط'
                        : 'Required • Encrypted, visible only to you and admin'}
                    </span>
                  </>
                )}
              </label>

              {ocrSummary && (
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-[11px] text-[#F1D57A]">
                  {ocrSummary}
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder={lang === 'ar' ? 'اسم المصرف / الخدمة (اختياري)' : 'Bank / service (optional)'}
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={lang === 'ar' ? 'رقم العملية / المرجع (اختياري)' : 'Reference (optional)'}
                  className="font-num min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
              <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-100">
                <UserCheck className="h-4 w-4 text-emerald-300" />
                <span>
                  {lang === 'ar'
                    ? 'اسم الشخص الذي استلم منك الكاش *'
                    : 'Who received your cash payment? *'}
                </span>
              </label>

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
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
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
                    : 'e.g. Admin or Region Agent full name'
                }
                className="min-h-[44px] w-full rounded-xl border border-emerald-400/30 bg-[#0B0F17] px-3.5 text-xs font-semibold text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
              <p className="text-[11px] text-emerald-200/80">
                {lang === 'ar'
                  ? 'سيصل هذا الاسم للأمين للتحقق من استلام المبلغ قبل إضافته للرصيد.'
                  : 'This name is sent to the admin to verify receipt before adding to the balance.'}
              </p>
            </div>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={lang === 'ar' ? 'ملاحظة إضافية (اختياري)...' : 'Additional note (optional)...'}
            className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />

          <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>
              {lang === 'ar'
                ? 'بعد الإرسال سيُقفل زر «دفعت السهم» مؤقتاً كـ (⏳ بانتظار مراجعة الأمين)، ولن يُضاف أي مبلغ للرصيد إلا بعد موافقة الأمين.'
                : 'After submitting, the button locks as (⏳ Waiting for Admin Review) and no amount is added until the admin confirms.'}
            </span>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={analyzing || submitting || !hasValidProof}
              className="royal-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {lang === 'ar' ? 'إرسال الإثبات لمراجعة الأمين' : 'Send Proof for Admin Review'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
