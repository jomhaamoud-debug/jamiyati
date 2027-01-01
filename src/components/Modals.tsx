import React, { useRef, useState } from 'react';
import {
  X,
  ArrowLeftRight,
  UserCheck,
  Bell,
  Phone,
  AlertTriangle,
  ShieldCheck,
  Camera,
  Loader2,
  Plus,
  Trash2,
  CheckCircle2,
  ClipboardPaste,
  HelpCircle,
  Users,
  Receipt,
  CalendarCheck2,
  UserPlus,
  MapPin,
  Handshake,
  Upload,
  FileCheck2,
  Banknote,
  MessageCircle,
  Archive,
  RefreshCw,
  Landmark,
  CalendarClock,
  Copy,
  Check,
  Share2,
  Send,
} from 'lucide-react';
import { removeMemberFromCloudGroup } from '../firebase/cloudSync';
import {
  ContributionMode,
  DraftMemberItem,
  GroupData,
  GroupMember,
  GroupType,
  Language,
  NotebookExtractedEntry,
  PaymentReceipt,
  REGION_PRESETS,
  ShareType,
} from '../types';
import { getGroupTypeMeta } from '../utils/groupTypes';
import { COPYRIGHT_AR, COPYRIGHT_EN, t } from '../i18n';
import {
  buildFriendlyAutoReminderText,
  buildLateReminderText,
  buildMonthlySummaryWhatsAppText,
  copyTextSafe,
  formatLyd,
  getGroupGraceWindow,
  getMemberMonthlyPaid,
  isFirstMonthGroupPayout,
  MONTHLY_APP_RENEWAL_FEE_LYD,
  normalizeLibyanPhone,
  openWhatsApp,
  parseWhatsAppMemberList,
  validateReceiptImageFile,
} from '../utils/storage';
import {
  containsUnsafeMarkup,
  decryptReceiptImage,
  encryptReceiptImage,
  sanitizePlainText,
  verifyImageFileMagicBytes,
} from '../utils/security';

/* ---------------- Quick 3-Step Usage Guide Modal (Elders & New Users) ---------------- */
export const QuickGuideModal: React.FC<{
  lang: Language;
  onClose: () => void;
}> = ({ lang, onClose }) => {
  const dict = t(lang);
  const steps =
    lang === 'ar'
      ? [
          {
            num: '1',
            icon: Users,
            title: 'ادخل باسمك وأنشئ جمعيتك أو انضم بكود',
            desc: 'سجّل باسمك ورقم هاتفك فقط بدون كلمة مرور. يمكنك إنشاء جمعية جديدة، أو نسخ قائمة الأسماء من واتساب، أو تصوير الكراس الورقي بالكاميرا.',
            color: 'bg-blue-600/20 text-blue-300 border-blue-400/30',
          },
          {
            num: '2',
            icon: Receipt,
            title: 'سجّل الدفع (قسيمة أو كاش)',
            desc: 'اضغط "رفع قسيمة" لتصوير إيصال التحويل المصرفي وسيقرأ التطبيق المبلغ تلقائياً، أو اضغط "دفع كاش" لإشعار الأمين بضغطة زر.',
            color: 'bg-[#D4AF37]/20 text-[#F1D57A] border-[#D4AF37]/35',
          },
          {
            num: '3',
            icon: CalendarCheck2,
            title: 'تابع الدور والتسليم بكل وضوح وشفافية',
            desc: 'الجميع يشاهد جدول الأدوار ونسبة الالتزام والرسائل المثبتة في الدردشة. عند تأكيد استلام الجمعية تظهر رسالة دعاء بالبركة تلقائياً.',
            color: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
          },
        ]
      : [
          {
            num: '1',
            icon: Users,
            title: 'Sign in with your name & join or create a circle',
            desc: 'No email or password required. Create a circle, paste names from WhatsApp, or snap a photo of your paper notebook.',
            color: 'bg-blue-600/20 text-blue-300 border-blue-400/30',
          },
          {
            num: '2',
            icon: Receipt,
            title: 'Record payments (Transfer Receipt or Cash)',
            desc: 'Tap Upload Receipt to snap your bank transfer slip (amount is read automatically), or tap Pay Cash in one click.',
            color: 'bg-[#D4AF37]/20 text-[#F1D57A] border-[#D4AF37]/35',
          },
          {
            num: '3',
            icon: CalendarCheck2,
            title: 'Track turns & payouts transparently',
            desc: 'Everyone sees the rotation schedule, commitment rates, and pinned chat notices. Confirming a payout shows a blessing message.',
            color: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
          },
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-300">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">
                {lang === 'ar' ? 'كيف أستخدم التطبيق؟' : 'How to use Jamiyati'}
              </h3>
              <p className="text-xs text-slate-400">
                {lang === 'ar' ? 'دليل مبسّط في 3 خطوات فقط' : 'Simple guide in 3 easy steps'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={dict.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.num}
                className="flex items-start gap-4 rounded-2xl border border-white/[0.08] bg-[#0B0F17]/80 p-4"
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${s.color}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-base font-bold text-white">
                    {s.num}. {s.title}
                  </h4>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="royal-btn mt-6 min-h-[48px] w-full rounded-xl text-base font-bold text-white"
        >
          {lang === 'ar' ? 'فهمت، لنبدأ!' : 'Got it, let’s start!'}
        </button>
      </div>
    </div>
  );
};

/* ---------------- Paper Notebook Camera Import Modal (📸) ---------------- */
export const NotebookImportModal: React.FC<{
  lang: Language;
  defaultShareAmount: number;
  title?: string;
  onClose: () => void;
  onConfirmEntries: (entries: NotebookExtractedEntry[]) => void;
}> = ({ lang, defaultShareAmount, title, onClose, onConfirmEntries }) => {
  const dict = t(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [entries, setEntries] = useState<NotebookExtractedEntry[]>([]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateReceiptImageFile(file);
    if (!validation.ok) {
      setError((lang === 'ar' ? validation.errorAr : validation.errorEn) || 'Invalid file');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const magicOk = await verifyImageFileMagicBytes(file);
    if (!magicOk) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: محتوى الملف لا يطابق صيغة صورة حقيقية.'
          : 'Blocked for security: file header does not match a valid image.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setError('');
    setSummary('');
    setAnalyzing(true);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      try {
        const res = await fetch('/api/analyze-notebook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            shareAmount: defaultShareAmount,
          }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.entries)) {
          const mapped: NotebookExtractedEntry[] = data.entries.map(
            (
              row: {
                name: string;
                shareCount: number;
                paidAmount: number;
                dueAmount: number;
                hasReceivedPayout: boolean;
                note?: string;
              },
              idx: number
            ) => ({
              id: `nb-${Date.now()}-${idx}`,
              name: row.name,
              shareCount: row.shareCount === 0.5 ? 0.5 : row.shareCount === 2 ? 2 : 1,
              paidAmount: Number(row.paidAmount) || 0,
              dueAmount: Number(row.dueAmount) || defaultShareAmount,
              hasReceivedPayout: Boolean(row.hasReceivedPayout),
              note: row.note || '',
            })
          );
          setEntries(mapped);
          if (data.summaryAr) setSummary(data.summaryAr);
          if (mapped.length === 0) {
            setError(
              lang === 'ar'
                ? 'لم يتم العثور على أسماء واضحة في الصورة. جرب إضاءة أوضح أو أضف الصفوف يدوياً.'
                : 'No clear names found in photo. Try clearer lighting or add rows manually.'
            );
          }
        } else {
          setError(
            data?.error ||
              (lang === 'ar'
                ? 'تعذر قراءة الكراس الآن. يمكنك تعديل أو إضافة الصفوف يدوياً.'
                : 'Unable to read notebook page right now. You can add rows manually.')
          );
        }
      } catch {
        setError(
          lang === 'ar'
            ? 'تعذر الاتصال بخدمة قراءة الكراس (تحقق من الإنترنت). يمكنك الإضافة يدوياً بالأسفل.'
            : 'Connection error while reading notebook photo. You can add rows manually below.'
        );
      } finally {
        setAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateRow = (id: string, patch: Partial<NotebookExtractedEntry>) => {
    setEntries((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addEmptyRow = () => {
    setEntries((prev) => [
      ...prev,
      {
        id: `nb-${Date.now()}`,
        name: '',
        shareCount: 1,
        paidAmount: 0,
        dueAmount: defaultShareAmount,
        hasReceivedPayout: false,
      },
    ]);
  };

  const removeRow = (id: string) => {
    setEntries((prev) => prev.filter((r) => r.id !== id));
  };

  const totalPaid = entries.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
  const totalDue = entries.reduce((sum, r) => sum + (Number(r.dueAmount) || 0), 0);
  const totalNet = totalPaid - totalDue;

  const handleConfirm = () => {
    if (entries.some((e) => containsUnsafeMarkup(e.name) || containsUnsafeMarkup(e.note || ''))) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML في الأسماء.'
          : 'Blocked for security: HTML or script code is not allowed in names.'
      );
      return;
    }
    const valid = entries
      .map((e) => ({
        ...e,
        name: sanitizePlainText(e.name, 80),
        note: sanitizePlainText(e.note || '', 160),
      }))
      .filter((e) => e.name.length > 0);
    if (valid.length === 0) {
      setError(
        lang === 'ar'
          ? 'أضف اسماً واحداً على الأقل قبل التأكيد.'
          : 'Add at least one member name before confirming.'
      );
      return;
    }
    onConfirmEntries(valid);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[92vh] w-full max-w-3xl flex-col rounded-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white">
              {title || dict.importNotebookBtn}
            </h3>
            <p className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'صوّر صفحة الدفتر الورقي ليقرأ التطبيق الأسماء والمبالغ ويحسب (ما له وما عليه) في جدول مراجعة.'
                : 'Snap your paper notebook page to extract names, paid & due amounts, and net balances for review.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={dict.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pe-1">
          {/* Camera / Photo Upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            capture="environment"
            onChange={handlePhotoSelect}
            className="hidden"
            id="notebook-camera-input"
          />
          <label
            htmlFor="notebook-camera-input"
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4AF37]/45 bg-[#D4AF37]/[0.06] p-5 text-center hover:bg-[#D4AF37]/10 transition"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-[#F1D57A]" />
                <span className="text-sm font-semibold text-[#F1D57A]">
                  {lang === 'ar'
                    ? 'جاري قراءة صفحة الكراس وحساب ما له وما عليه...'
                    : 'Reading notebook page and calculating balances...'}
                </span>
              </>
            ) : previewUrl ? (
              <div className="flex flex-col items-center gap-2">
                <img
                  src={previewUrl}
                  alt="Notebook preview"
                  referrerPolicy="no-referrer"
                  className="max-h-36 rounded-xl border border-white/15 object-contain"
                />
                <span className="text-xs font-medium text-[#F1D57A]">
                  {lang === 'ar' ? 'اضغط لإعادة التصوير أو اختيار صورة أخرى' : 'Tap to retake or choose another photo'}
                </span>
              </div>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D4AF37]/20 text-[#F1D57A]">
                  <Camera className="h-6 w-6" />
                </div>
                <span className="text-sm font-bold text-white">
                  {lang === 'ar' ? 'اضغط لتصوير صفحة الدفتر الورقي بالكاميرا' : 'Tap to photograph paper notebook page'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'يقبل الصور فقط (JPG / PNG / WEBP) • يُمنع رفع الملفات التنفيذية.'
                    : 'Images only (JPG / PNG / WEBP) • Executable files blocked.'}
                </span>
              </>
            )}
          </label>

          {summary && (
            <div className="rounded-xl border border-blue-400/30 bg-blue-600/10 px-3.5 py-2.5 text-xs text-blue-100">
              {summary}
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </p>
          )}

          {/* Review Table Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white">
              {lang === 'ar' ? 'جدول المراجعة والتأكيد' : 'Review & Confirm Table'} ({entries.length})
            </h4>
            <button
              type="button"
              onClick={addEmptyRow}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'إضافة صف يدوياً' : 'Add row'}
            </button>
          </div>

          {entries.length > 0 && (
            <>
              <div className="overflow-x-auto rounded-2xl border border-white/[0.08]">
                <table className="w-full min-w-[600px] border-collapse text-xs">
                  <thead className="bg-white/[0.04] text-slate-300">
                    <tr>
                      <th className="p-2.5 text-start">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'السهم' : 'Share'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'المدفوع (د.ل)' : 'Paid'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'المستحق (د.ل)' : 'Due'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'ما له / ما عليه' : 'Net Balance'}</th>
                      <th className="p-2.5 text-center">{lang === 'ar' ? 'استلم؟' : 'Received?'}</th>
                      <th className="p-2.5 text-center" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {entries.map((row) => {
                      const net = (Number(row.paidAmount) || 0) - (Number(row.dueAmount) || 0);
                      return (
                        <tr key={row.id} className="bg-[#0B0F17]/60">
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => updateRow(row.id, { name: e.target.value })}
                              placeholder={lang === 'ar' ? 'الاسم' : 'Name'}
                              className="min-h-[36px] w-full rounded-lg border border-white/10 bg-[#121826] px-2.5 text-xs text-white"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <select
                              value={row.shareCount}
                              onChange={(e) =>
                                updateRow(row.id, { shareCount: Number(e.target.value) as ShareType })
                              }
                              className="min-h-[36px] rounded-lg border border-white/10 bg-[#121826] px-2 text-xs text-white"
                            >
                              <option value={0.5}>0.5</option>
                              <option value={1}>1</option>
                              <option value={2}>2</option>
                            </select>
                          </td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              dir="ltr"
                              min="0"
                              value={row.paidAmount}
                              onChange={(e) => updateRow(row.id, { paidAmount: Number(e.target.value) || 0 })}
                              className="font-num min-h-[36px] w-20 rounded-lg border border-white/10 bg-[#121826] px-2 text-center text-xs text-emerald-300"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              dir="ltr"
                              min="0"
                              value={row.dueAmount}
                              onChange={(e) => updateRow(row.id, { dueAmount: Number(e.target.value) || 0 })}
                              className="font-num min-h-[36px] w-20 rounded-lg border border-white/10 bg-[#121826] px-2 text-center text-xs text-slate-200"
                            />
                          </td>
                          <td className="p-2 text-center font-num font-bold">
                            {net > 0 ? (
                              <span className="text-emerald-300">
                                {lang === 'ar' ? `له +${formatLyd(net)}` : `+${formatLyd(net)}`}
                              </span>
                            ) : net < 0 ? (
                              <span className="text-red-300">
                                {lang === 'ar' ? `عليه ${formatLyd(Math.abs(net))}` : `-${formatLyd(Math.abs(net))}`}
                              </span>
                            ) : (
                              <span className="text-slate-300">
                                {lang === 'ar' ? 'خالص (0)' : 'Settled'}
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={row.hasReceivedPayout}
                              onChange={(e) =>
                                updateRow(row.id, { hasReceivedPayout: e.target.checked })
                              }
                              className="h-4 w-4 accent-[#D4AF37]"
                            />
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                              aria-label="Remove row"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-xs">
                <span>
                  {lang === 'ar' ? 'إجمالي المدفوع:' : 'Total Paid:'}{' '}
                  <strong className="font-num text-emerald-300">{formatLyd(totalPaid)} {dict.currency}</strong>
                </span>
                <span>
                  {lang === 'ar' ? 'إجمالي المستحق:' : 'Total Due:'}{' '}
                  <strong className="font-num text-slate-200">{formatLyd(totalDue)} {dict.currency}</strong>
                </span>
                <span>
                  {lang === 'ar' ? 'الصافي:' : 'Net:'}{' '}
                  <strong className={`font-num ${totalNet >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                    {totalNet >= 0 ? `+${formatLyd(totalNet)}` : formatLyd(totalNet)} {dict.currency}
                  </strong>
                </span>
              </div>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5"
          >
            {dict.cancel}
          </button>
          <button
            type="button"
            disabled={entries.length === 0 || analyzing}
            onClick={handleConfirm}
            className="royal-btn inline-flex min-h-[44px] flex-[2] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            {lang === 'ar' ? 'تأكيد واستيراد الأعضاء ✅' : 'Confirm & Import Members ✅'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Create Group Modal (with WhatsApp Import, Notebook Import & Ongoing Circle) ---------------- */
export const CreateGroupModal: React.FC<{
  lang: Language;
  isProActive: boolean;
  proExpired?: boolean;
  existingCount: number;
  onClose: () => void;
  onCreate: (
    name: string,
    shareAmount: number,
    dueDay: number,
    options?: {
      isOngoing?: boolean;
      currentMonth?: number;
      importedMembers?: DraftMemberItem[];
      graceStartDay?: number;
      graceEndDay?: number;
      groupType?: GroupType;
      contributionMode?: ContributionMode;
    }
  ) => void;
  onGoUpgrade: () => void;
}> = ({ lang, isProActive, proExpired = false, existingCount, onClose, onCreate, onGoUpgrade }) => {
  const dict = t(lang);
  const [groupType, setGroupType] = useState<GroupType>('rotating');
  const [contributionMode, setContributionMode] = useState<ContributionMode>('fixed');
  const [name, setName] = useState('');
  const [shareAmount, setShareAmount] = useState('500');
  const [graceStartDay, setGraceStartDay] = useState('1');
  const [graceEndDay, setGraceEndDay] = useState('10');

  const isFund = groupType !== 'rotating';

  // Ongoing circle options
  const [isOngoing, setIsOngoing] = useState(false);
  const [currentMonth, setCurrentMonth] = useState('3');

  // WhatsApp text import state
  const [showWaImport, setShowWaImport] = useState(false);
  const [waText, setWaText] = useState('');
  const [draftMembers, setDraftMembers] = useState<DraftMemberItem[]>([]);

  // Nested notebook scanner
  const [showNotebookScanner, setShowNotebookScanner] = useState(false);

  const blockedByFree = (!isProActive && existingCount >= 1) || (!isProActive && proExpired);

  const handleParseWhatsApp = () => {
    const parsed = parseWhatsAppMemberList(waText);
    if (parsed.length === 0) return;
    setDraftMembers((prev) => [
      ...prev,
      ...parsed.map((p) => ({
        id: p.id,
        name: p.name,
        shareCount: p.shareCount,
        receivedPreviously: p.receivedPreviously,
      })),
    ]);
    setWaText('');
    setShowWaImport(false);
  };

  const handleNotebookConfirmed = (entries: NotebookExtractedEntry[]) => {
    setDraftMembers((prev) => [
      ...prev,
      ...entries.map((e) => ({
        id: e.id,
        name: e.name,
        shareCount: e.shareCount,
        receivedPreviously: e.hasReceivedPayout,
        paidAmount: e.paidAmount,
        dueAmount: e.dueAmount,
      })),
    ]);
    if (entries.some((e) => e.hasReceivedPayout)) {
      setIsOngoing(true);
    }
  };

  const [formError, setFormError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(name)) {
      setFormError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML في اسم الجمعية.'
          : 'Blocked for security: HTML or script code is not allowed in circle name.'
      );
      return;
    }
    const cleanName = sanitizePlainText(name, 100);
    const effectiveAmount =
      isFund && contributionMode === 'open'
        ? Math.max(10, Number(shareAmount) || 100)
        : Number(shareAmount);
    if (!cleanName || effectiveAmount <= 0) return;
    const startD = Math.min(28, Math.max(1, Number(graceStartDay) || 1));
    const endD = Math.min(28, Math.max(startD, Number(graceEndDay) || 10));
    setFormError('');
    onCreate(cleanName, effectiveAmount, endD, {
      isOngoing: isFund ? false : isOngoing,
      currentMonth: Math.max(1, Number(currentMonth) || 1),
      graceStartDay: startD,
      graceEndDay: endD,
      groupType,
      contributionMode: isFund ? contributionMode : 'fixed',
      importedMembers:
        draftMembers.length > 0
          ? draftMembers
              .map((m) => ({ ...m, name: sanitizePlainText(m.name, 80) }))
              .filter((m) => m.name.length > 0)
          : undefined,
    });
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
        <div className="glass-panel max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">{dict.createGroup}</h3>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>

          {blockedByFree ? (
            <div className="mt-4 space-y-4 text-sm text-slate-300">
              <p className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-4 text-xs leading-relaxed text-[#F1D57A]">
                {proExpired
                  ? lang === 'ar'
                    ? 'انتهت مدة الاشتراك الشهري (30 يوماً). أعضاؤك الحاليون محميون بالكامل وتبقى جميع جمعياتك القائمة مفتوحة لإكمال دفعاتهم وأدوارهم؛ ولكن تم قفل "إنشاء جمعية جديدة" لحين تجديد الاشتراك (35 د.ل / شهرياً أو 6 USDT).'
                    : 'Your 30-day Pro subscription expired. All existing members and circles stay open and protected; creating a new circle is locked until you renew (35 LYD / month or 6 USDT).'
                  : lang === 'ar'
                  ? 'الباقة المجانية تسمح بجمعية واحدة فقط (حتى 10 مشتركين). قم بترقية الحساب (35 د.ل / شهرياً أو 6 USDT) أو تفعيل التجربة الفورية 48 ساعة لإنشاء عدد غير محدود من الجمعيات!'
                  : 'Free plan allows 1 active circle (up to 10 members). Upgrade (35 LYD/month or 6 USDT) or activate the instant 48h trial for unlimited circles!'}
              </p>
              <button
                onClick={() => {
                  onClose();
                  onGoUpgrade();
                }}
                className="royal-btn min-h-[46px] w-full rounded-xl text-sm font-bold text-white"
              >
                {dict.upgradeTitle}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Group Type Selector (Libyan Community Circles & Solidarity Funds) */}
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-200">
                  {lang === 'ar' ? 'نوع الجمعية أو الصندوق' : 'Circle / Fund Type'}
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(['rotating', 'eid', 'weddings', 'condolence'] as GroupType[]).map((gt) => {
                    const meta = getGroupTypeMeta(gt, lang);
                    const selected = groupType === gt;
                    return (
                      <button
                        key={gt}
                        type="button"
                        onClick={() => {
                          setGroupType(gt);
                          if (gt === 'rotating') {
                            setContributionMode('fixed');
                            if (Number(shareAmount) < 50) setShareAmount('500');
                          } else if (Number(shareAmount) === 500) {
                            setShareAmount(gt === 'condolence' ? '50' : gt === 'weddings' ? '100' : '200');
                          }
                        }}
                        className={`flex items-start gap-2.5 rounded-2xl border p-3 text-start transition ${
                          selected
                            ? meta.activeCardClass
                            : 'border-white/10 bg-[#0B0F17]/80 hover:border-white/25'
                        }`}
                      >
                        <span className="text-xl leading-none shrink-0 mt-0.5">{meta.emoji}</span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white">
                            {lang === 'ar' ? meta.titleAr : meta.titleEn}
                          </p>
                          <p className="mt-0.5 text-[10px] leading-snug text-slate-300">
                            {lang === 'ar' ? meta.descAr : meta.descEn}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  {isFund
                    ? lang === 'ar'
                      ? 'اسم الصندوق / الجمعية'
                      : 'Fund / Circle Name'
                    : lang === 'ar'
                    ? 'اسم الجمعية'
                    : 'Circle Name'}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    groupType === 'eid'
                      ? lang === 'ar'
                        ? 'مثال: جمعية أضحية العيد - العائلة'
                        : 'e.g. Family Eid Sacrifice Fund'
                      : groupType === 'weddings'
                      ? lang === 'ar'
                        ? 'مثال: صندوق أفراح ومناسبات القبيلة / الحي'
                        : 'e.g. Neighborhood Weddings Fund'
                      : groupType === 'condolence'
                      ? lang === 'ar'
                        ? 'مثال: صندوق العزاء والفزعة والتكافل'
                        : 'e.g. Solidarity & Condolence Fund'
                      : lang === 'ar'
                      ? 'مثال: جمعية العائلة - سهم 1000 د.ل'
                      : 'e.g. Family Circle - 1000 LYD'
                  }
                  className="min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>

              {/* Contribution Mode for Solidarity Funds */}
              {isFund && (
                <div className="space-y-2.5 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] p-3.5">
                  <p className="text-xs font-bold text-[#F1D57A]">
                    {lang === 'ar' ? 'طريقة المساهمة داخل الصندوق' : 'Contribution Mode'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setContributionMode('fixed')}
                      className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition ${
                        contributionMode === 'fixed'
                          ? 'border-blue-400/60 bg-blue-600 text-white'
                          : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? 'مبلغ ثابت' : 'Fixed Amount'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setContributionMode('open')}
                      className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition ${
                        contributionMode === 'open'
                          ? 'border-emerald-400/60 bg-emerald-600 text-white'
                          : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:text-white'
                      }`}
                    >
                      {lang === 'ar' ? 'مفتوح (حسب الرغبة)' : 'Open / Flexible'}
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {lang === 'ar'
                      ? 'سيتم تحويل تبويب الأدوار تلقائياً إلى «سجل الصرف والمساعدات 📋» ليُسجَّل كل مبلغ يُصرف وسببه وتُخصم قيمته تلقائياً من بطاقة الرصيد الزرقاء.'
                      : 'The Rotation tab will automatically switch to "Disbursements & Aid Ledger 📋", deducting every payout transparently from the blue balance card.'}
                  </p>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    {isFund
                      ? contributionMode === 'open'
                        ? lang === 'ar'
                          ? 'المبلغ المقترح فقط (اختياري — يمكن للعضو دفع أي مبلغ)'
                          : 'Suggested Amount (optional — members can pay any amount)'
                        : lang === 'ar'
                        ? 'مبلغ المساهمة الثابت (د.ل)'
                        : 'Fixed Contribution (LYD)'
                      : lang === 'ar'
                      ? 'قيمة السهم (د.ل)'
                      : 'Share (LYD)'}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    min={isFund ? '10' : '50'}
                    value={shareAmount}
                    onChange={(e) => setShareAmount(e.target.value)}
                    className="font-num min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    required={!(isFund && contributionMode === 'open')}
                  />
                </div>
                {!isFund && (
                  <div className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] p-3">
                    <p className="mb-2 text-xs font-semibold text-sky-200">
                      {lang === 'ar'
                        ? 'فترة السماح للسداد بالشهر (لحماية الالتزام عند تأخر المرتبات)'
                        : 'Monthly payment grace window'}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-300">
                          {lang === 'ar' ? 'من يوم' : 'From day'}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min="1"
                          max="28"
                          value={graceStartDay}
                          onChange={(e) => setGraceStartDay(e.target.value)}
                          className="font-num min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-300">
                          {lang === 'ar' ? 'إلى يوم' : 'To day'}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min="1"
                          max="28"
                          value={graceEndDay}
                          onChange={(e) => setGraceEndDay(e.target.value)}
                          className="font-num min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                          required
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Import Buttons: Paper Notebook & WhatsApp Text */}
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setShowNotebookScanner(true)}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20 transition"
                >
                  {dict.importNotebookBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWaImport((v) => !v)}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 transition"
                >
                  {dict.importWhatsappBtn}
                </button>
              </div>

              {/* WhatsApp Paste Panel */}
              {showWaImport && (
                <div className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
                    <ClipboardPaste className="h-4 w-4" />
                    <span>
                      {lang === 'ar'
                        ? 'الصق قائمة الأسماء المنسوخة من واتساب (سطر لكل عضو):'
                        : 'Paste member list copied from WhatsApp (one per line):'}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={waText}
                    onChange={(e) => setWaText(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? '1. أحمد علي (استلم)\n2. سارة محمد - سهم كامل\n3. خالد سالم - نصف سهم'
                        : '1. Ahmed Ali (received)\n2. Sara Mohamed - full share\n3. Khaled Salem - half share'
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0B0F17] p-3 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowWaImport(false)}
                      className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                    >
                      {dict.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={!waText.trim()}
                      onClick={handleParseWhatsApp}
                      className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      {lang === 'ar' ? 'تحويل لقائمة أعضاء' : 'Convert to Members'}
                    </button>
                  </div>
                </div>
              )}

              {/* Ongoing Active Circle Toggle (only for rotating share circles) */}
              {!isFund && (
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-white">
                    {dict.ongoingCircleLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={isOngoing}
                    onChange={(e) => setIsOngoing(e.target.checked)}
                    className="h-5 w-5 accent-[#D4AF37]"
                  />
                </label>

                {isOngoing && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <label className="text-xs text-slate-300">
                      {lang === 'ar'
                        ? 'الشهر الحالي للجمعية المستمرة:'
                        : 'Current active month number:'}
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      min="1"
                      max="50"
                      value={currentMonth}
                      onChange={(e) => setCurrentMonth(e.target.value)}
                      className="font-num min-h-[38px] w-20 rounded-lg border border-white/10 bg-[#0B0F17] px-2 text-center text-sm text-[#F1D57A]"
                    />
                  </div>
                )}
              </div>
              )}

              {/* Imported Draft Members Preview */}
              {draftMembers.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-blue-400/25 bg-[#0B0F17]/75 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-200">
                    <span>
                      {lang === 'ar'
                        ? `الأعضاء المستوردون (${draftMembers.length})`
                        : `Imported Members (${draftMembers.length})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftMembers([])}
                      className="text-[11px] text-slate-400 hover:text-red-300"
                    >
                      {lang === 'ar' ? 'مسح الكل' : 'Clear'}
                    </button>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto">
                    {draftMembers.map((dm, idx) => (
                      <div
                        key={dm.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                      >
                        <span className="font-medium text-white">
                          <span className="font-num text-slate-400 me-1.5">{idx + 1}.</span>
                          {dm.name}
                          <span className="ms-1.5 text-[10px] text-slate-400">
                            ({dm.shareCount})
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftMembers((prev) =>
                                prev.map((x) =>
                                  x.id === dm.id
                                    ? { ...x, receivedPreviously: !x.receivedPreviously }
                                    : x
                                )
                              )
                            }
                            className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                              dm.receivedPreviously
                                ? 'bg-[#D4AF37]/25 text-[#F1D57A] border border-[#D4AF37]/40'
                                : 'bg-white/[0.05] text-slate-400 hover:text-white'
                            }`}
                          >
                            {dm.receivedPreviously
                              ? dict.receivedPreviouslyLabel
                              : lang === 'ar'
                              ? 'تعليم كمستلم سابق'
                              : 'Mark received'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftMembers((prev) => prev.filter((x) => x.id !== dm.id))
                            }
                            className="text-slate-500 hover:text-red-300"
                            aria-label="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'سيتم توليد كود دعوة سري تلقائياً لمنع دخول الغرباء.'
                  : 'A secret invite code will be generated automatically to keep outsiders out.'}
              </p>
              {formError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                  {formError}
                </p>
              )}
              <button type="submit" className="royal-btn min-h-[46px] w-full rounded-xl text-sm font-bold text-white">
                {lang === 'ar' ? 'إنشاء الجمعية وتوليد الكود' : 'Create Circle & Generate Code'}
              </button>
            </form>
          )}
        </div>
      </div>

      {showNotebookScanner && (
        <NotebookImportModal
          lang={lang}
          defaultShareAmount={Number(shareAmount) || 500}
          onClose={() => setShowNotebookScanner(false)}
          onConfirmEntries={handleNotebookConfirmed}
        />
      )}
    </>
  );
};

/* ---------------- Join Group + Digital Pledge Modal ---------------- */
export const JoinGroupModal: React.FC<{
  lang: Language;
  groups: GroupData[];
  onClose: () => void;
  onJoin: (payload: {
    code: string;
    shareType: ShareType;
    region?: string;
    guarantorName?: string;
    guarantorPhone?: string;
  }) => { ok: boolean; error?: string };
}> = ({ lang, groups, onClose, onJoin }) => {
  const dict = t(lang);
  const [code, setCode] = useState('');
  const [shareType, setShareType] = useState<ShareType>(1);
  const [regionChoice, setRegionChoice] = useState<string>('');
  const [customRegion, setCustomRegion] = useState('');
  const [pledge, setPledge] = useState(false);
  const [guarantorName, setGuarantorName] = useState('');
  const [guarantorPhone, setGuarantorPhone] = useState('');
  const [error, setError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (Date.now() < cooldownUntil) {
      const secs = Math.ceil((cooldownUntil - Date.now()) / 1000);
      setError(
        lang === 'ar'
          ? `تم تجاوز عدد المحاولات. انتظر ${secs} ثانية قبل إعادة المحاولة.`
          : `Too many attempts. Please wait ${secs}s before trying again.`
      );
      return;
    }
    if (containsUnsafeMarkup(code) || containsUnsafeMarkup(guarantorName) || containsUnsafeMarkup(customRegion)) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML.'
          : 'Blocked for security: HTML or script code is not allowed.'
      );
      return;
    }
    if (!code.trim()) {
      setError(lang === 'ar' ? 'أدخل كود الدعوة السري.' : 'Enter the secret invite code.');
      return;
    }
    if (!pledge) {
      setError(
        lang === 'ar'
          ? 'يجب الموافقة على التعهد الرقمي قبل الانضمام.'
          : 'You must accept the Digital Pledge to join.'
      );
      return;
    }
    const finalRegion =
      regionChoice === '__other__'
        ? sanitizePlainText(customRegion, 40)
        : sanitizePlainText(regionChoice, 40);
    const res = onJoin({
      code: sanitizePlainText(code, 24).toUpperCase(),
      shareType,
      region: finalRegion || undefined,
      guarantorName: sanitizePlainText(guarantorName, 80) || undefined,
      guarantorPhone: guarantorPhone.trim() ? normalizeLibyanPhone(guarantorPhone) : undefined,
    });
    if (!res.ok) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= 5) {
        setCooldownUntil(Date.now() + 30_000);
        setFailedAttempts(0);
        setError(
          lang === 'ar'
            ? 'محاولات كثيرة خاطئة — تم إيقاف التحقق مؤقتاً لمدة 30 ثانية لحماية كود الجروب.'
            : 'Too many wrong attempts — locked for 30s to protect the group invite code.'
        );
        return;
      }
      setError(res.error || (lang === 'ar' ? 'كود غير صحيح.' : 'Invalid invite code.'));
      return;
    }
    setFailedAttempts(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">{dict.joinGroup}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {dict.inviteCode}
            </label>
            <input
              type="text"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="XXXX-XXXX"
              className="font-num min-h-[46px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white uppercase placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'نوع السهم' : 'Share Size'}
            </label>
            <select
              value={shareType}
              onChange={(e) => setShareType(Number(e.target.value) as ShareType)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              <option value={0.5}>{dict.shareHalf} (0.5)</option>
              <option value={1}>{dict.shareFull} (1)</option>
              <option value={2}>{dict.shareDouble} (2)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'المدينة / المنطقة (اختياري)' : 'City / Region (Optional)'}
            </label>
            <select
              value={regionChoice}
              onChange={(e) => setRegionChoice(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">{lang === 'ar' ? '— غير محدد —' : '— Not specified —'}</option>
              {REGION_PRESETS.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
              <option value="__other__">{lang === 'ar' ? 'أخرى (اكتب الاسم)...' : 'Other...'}</option>
            </select>
            {regionChoice === '__other__' && (
              <input
                type="text"
                value={customRegion}
                onChange={(e) => setCustomRegion(e.target.value)}
                placeholder={lang === 'ar' ? 'اكتب اسم المدينة أو المنطقة' : 'Enter city or region name'}
                className="mt-2 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-slate-200">
              {lang === 'ar' ? 'الضامن / الكفيل (اختياري)' : 'Guarantor (Optional)'}
            </p>
            <input
              type="text"
              value={guarantorName}
              onChange={(e) => setGuarantorName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم الضامن' : 'Guarantor name'}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="tel"
              dir="ltr"
              value={guarantorPhone}
              onChange={(e) => setGuarantorPhone(e.target.value)}
              placeholder={lang === 'ar' ? '9X XXX XXXX' : '9X XXX XXXX'}
              className="font-num min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] p-3.5 text-xs leading-relaxed text-[#F1D57A]">
            <input
              type="checkbox"
              checked={pledge}
              onChange={(e) => setPledge(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#D4AF37]"
            />
            <span>
              <ShieldCheck className="inline h-3.5 w-3.5 me-1" />
              {lang === 'ar'
                ? 'تعهد رقمي: أتعهد بالالتزام الكامل بدفع قيمة سهمي في الموعد المحدد شهرياً حتى انتهاء الدورة كاملة، وبأمانة أمام الله وأمام أعضاء الجمعية.'
                : 'Digital Pledge: I solemnly commit to paying my share on time every month until the full cycle concludes.'}
            </span>
          </label>

          {error && <p className="text-xs font-medium text-red-300">{error}</p>}

          <button type="submit" className="royal-btn min-h-[46px] w-full rounded-xl text-sm font-bold text-white">
            {lang === 'ar' ? 'تأكيد التعهد والانضمام' : 'Accept Pledge & Join'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Admin Member Actions Modal ---------------- */
export const MemberActionsModal: React.FC<{
  lang: Language;
  group: GroupData;
  member: GroupMember;
  onClose: () => void;
  onSwapTurn: (memberAId: string, memberBId: string) => void;
  onReplaceMember: (memberId: string, newName: string, newPhone: string) => void;
  onSendDelayNotice: (member: GroupMember) => void;
  onReportViolation: (member?: GroupMember) => void;
  onUpdateRegionAndAgent: (memberId: string, region: string, isRegionAgent: boolean) => void;
  onRecordCashForMember: (member: GroupMember) => void;
  onOpenPayoutReceiptUpload: (member: GroupMember) => void;
}> = ({
  lang,
  group,
  member,
  onClose,
  onSwapTurn,
  onReplaceMember,
  onSendDelayNotice,
  onReportViolation,
  onUpdateRegionAndAgent,
  onRecordCashForMember,
  onOpenPayoutReceiptUpload,
}) => {
  const dict = t(lang);
  const others = group.members.filter((m) => m.id !== member.id);
  const [mode, setMode] = useState<'menu' | 'swap' | 'replace' | 'region'>('menu');
  const [swapTargetId, setSwapTargetId] = useState(others[0]?.id || '');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const isPreset = REGION_PRESETS.includes(member.region as (typeof REGION_PRESETS)[number]);
  const [regionChoice, setRegionChoice] = useState<string>(
    !member.region ? '' : isPreset ? member.region : '__other__'
  );
  const [customRegion, setCustomRegion] = useState(!member.region || isPreset ? '' : member.region);
  const [agentFlag, setAgentFlag] = useState<boolean>(Boolean(member.isRegionAgent));

  const canContact = Boolean(member.guarantor?.phone || (!member.noPhone && member.phone));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-white">{member.name}</h3>
            <p className="text-xs text-slate-400">
              {dict.adminActions} · #{member.turnOrder}
              {member.region ? ` · ${member.region}` : ''}
              {member.noPhone ? (lang === 'ar' ? ' · بدون هاتف' : ' · No phone') : ''}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'menu' && (
          <div className="mt-4 space-y-2">
            {(member.noPhone || member.paymentStatus !== 'confirmed') && (
              <button
                onClick={() => {
                  onRecordCashForMember(member);
                  onClose();
                }}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/25"
              >
                <Banknote className="h-4 w-4 shrink-0" />
                {lang === 'ar'
                  ? 'تسجيل دفع كاش نيابة عنه (مؤكد)'
                  : 'Record confirmed cash on behalf'}
              </button>
            )}
            <button
              onClick={() => {
                onClose();
                onOpenPayoutReceiptUpload(member);
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/12 px-4 text-sm font-semibold text-[#F1D57A] hover:bg-[#D4AF37]/20"
            >
              <Upload className="h-4 w-4 shrink-0" />
              {lang === 'ar'
                ? 'رفع قسيمة تسليم الجمعية لصاحب الدور 🧾'
                : 'Upload payout transfer receipt 🧾'}
            </button>
            <button
              onClick={() => setMode('region')}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 text-sm font-medium text-sky-100 hover:bg-sky-500/20"
            >
              <MapPin className="h-4 w-4 shrink-0 text-sky-300" />
              {member.isRegionAgent
                ? lang === 'ar'
                  ? 'تعديل المدينة / مندوب منطقة 🤝'
                  : 'Edit region / Region Agent 🤝'
                : lang === 'ar'
                ? 'تعيين المدينة ومندوب منطقة 🤝'
                : 'Set region & assign Region Agent 🤝'}
            </button>
            <button
              onClick={() => setMode('swap')}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-slate-100 hover:bg-white/10"
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0 text-blue-300" />
              {dict.swapTurn}
            </button>
            <button
              onClick={() => setMode('replace')}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-slate-100 hover:bg-white/10"
            >
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              {dict.replaceMember}
            </button>
            <button
              onClick={() => {
                onSendDelayNotice(member);
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 text-sm text-amber-200 hover:bg-amber-500/20"
            >
              <Bell className="h-4 w-4 shrink-0" />
              {dict.sendDelayNotice}
            </button>
            {canContact && (
              <button
                onClick={() => {
                  const targetPhone = member.guarantor?.phone || member.phone;
                  openWhatsApp(
                    `218${normalizeLibyanPhone(targetPhone)}`,
                    `السلام عليكم ${member.guarantor?.name || member.name}، تواصل بخصوص التزام المشترك ${member.name} في ${group.name}.`
                  );
                  onClose();
                }}
                className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm text-slate-100 hover:bg-white/10"
              >
                <Phone className="h-4 w-4 shrink-0 text-sky-300" />
                {member.guarantor
                  ? `${dict.callGuarantor}: ${member.guarantor.name}`
                  : lang === 'ar'
                  ? 'التواصل مع العضو (واتساب)'
                  : 'Contact member (WhatsApp)'}
              </button>
            )}
            <button
              onClick={() => {
                onReportViolation(member);
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-sm font-semibold text-red-200 hover:bg-red-500/20"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {dict.reportViolation}
            </button>
                            <button
                  type="button"
                  onClick={async () => {
                    const ok = window.confirm(
                      lang === 'ar'
                        ? `هل أنت متأكد من طرد العضو (${member.name}) من الجمعية؟`
                        : `Are you sure you want to remove (${member.name}) from the group?`
                    );
                    if (!ok) return;
                    await removeMemberFromCloudGroup(group.inviteCode, member.id || member.phone);
                    onClose();
                    window.location.reload();
                  }}
                  className="flex min-h-[46px] w-full items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-600/20 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-600/30"
                >
                  <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{lang === 'ar' ? '🚫 طرد العضو من الجمعية' : '🚫 Kick Member from Group'}</span>
                </button>

          </div>
        )}

        {mode === 'region' && (
          <div className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {lang === 'ar' ? 'المدينة / المنطقة:' : 'City / Region:'}
              </label>
              <select
                value={regionChoice}
                onChange={(e) => setRegionChoice(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
              >
                <option value="">{lang === 'ar' ? '— غير محدد —' : '— Not specified —'}</option>
                {REGION_PRESETS.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
                <option value="__other__">{lang === 'ar' ? 'أخرى...' : 'Other...'}</option>
              </select>
              {regionChoice === '__other__' && (
                <input
                  type="text"
                  value={customRegion}
                  onChange={(e) => setCustomRegion(e.target.value)}
                  placeholder={lang === 'ar' ? 'اكتب اسم المدينة' : 'Enter city name'}
                  className="mt-2 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white"
                />
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.07] p-3.5 text-xs leading-relaxed text-[#F1D57A]">
              <input
                type="checkbox"
                checked={agentFlag}
                onChange={(e) => setAgentFlag(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#D4AF37]"
              />
              <span>
                <Handshake className="inline h-4 w-4 me-1" />
                {lang === 'ar'
                  ? 'تعيين كمندوب منطقة 🤝 لاستلام الدفعات النقدية (كاش) في مدينته وتوثيقها للأمين في المدينة الأخرى.'
                  : 'Designate as Region Agent 🤝 to collect cash payments locally and document them for the admin.'}
              </span>
            </label>

            <div className="flex gap-2">
              <button
                onClick={() => setMode('menu')}
                className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs text-slate-300"
              >
                {dict.cancel}
              </button>
              <button
                onClick={() => {
                  const chosen =
                    regionChoice === '__other__'
                      ? sanitizePlainText(customRegion, 40)
                      : sanitizePlainText(regionChoice, 40);
                  onUpdateRegionAndAgent(member.id, chosen, agentFlag);
                  onClose();
                }}
                className="royal-btn flex-1 rounded-xl py-2.5 text-xs font-bold text-white"
              >
                {dict.save}
              </button>
            </div>
          </div>
        )}

        {mode === 'swap' && (
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-slate-300">
              {lang === 'ar' ? 'اختر العضو لتبديل الدور معه:' : 'Select member to swap turn with:'}
            </label>
            <select
              value={swapTargetId}
              onChange={(e) => setSwapTargetId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
            >
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  #{o.turnOrder} — {o.name} ({lang === 'ar' ? o.payoutMonthLabelAr : o.payoutMonthLabelEn})
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button onClick={() => setMode('menu')} className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs text-slate-300">
                {dict.cancel}
              </button>
              <button
                onClick={() => {
                  if (swapTargetId) onSwapTurn(member.id, swapTargetId);
                  onClose();
                }}
                className="royal-btn flex-1 rounded-xl py-2.5 text-xs font-bold text-white"
              >
                {dict.confirm}
              </button>
            </div>
          </div>
        )}

        {mode === 'replace' && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-300">
              {lang === 'ar'
                ? `سيتم الاحتفاظ برصيد ${member.name} السابق (${formatLyd(member.paidTotal)} د.ل) في سجل التدقيق.`
                : `Previous balance of ${member.name} (${formatLyd(member.paidTotal)} LYD) is preserved in the audit log.`}
            </p>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم العضو البديل' : 'Replacement member name'}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
            />
            <input
              type="tel"
              dir="ltr"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="9X XXX XXXX"
              className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
            />
            <div className="flex gap-2">
              <button onClick={() => setMode('menu')} className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs text-slate-300">
                {dict.cancel}
              </button>
              <button
                onClick={() => {
                  if (containsUnsafeMarkup(newName)) return;
                  const cleaned = sanitizePlainText(newName, 80);
                  if (!cleaned) return;
                  onReplaceMember(member.id, cleaned, normalizeLibyanPhone(newPhone || member.phone));
                  onClose();
                }}
                className="royal-btn flex-1 rounded-xl py-2.5 text-xs font-bold text-white"
              >
                {dict.confirm}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Add Member Without Phone Modal (Seniors / Illiterate Support) ---------------- */
export const AddNoPhoneMemberModal: React.FC<{
  lang: Language;
  shareAmount: number;
  onClose: () => void;
  onAdd: (payload: {
    name: string;
    shareType: ShareType;
    region?: string;
    isRegionAgent?: boolean;
    guarantorName?: string;
    guarantorPhone?: string;
    markFirstPaidCash: boolean;
  }) => void;
}> = ({ lang, shareAmount, onClose, onAdd }) => {
  const dict = t(lang);
  const [name, setName] = useState('');
  const [shareType, setShareType] = useState<ShareType>(1);
  const [regionChoice, setRegionChoice] = useState<string>('');
  const [customRegion, setCustomRegion] = useState('');
  const [guarantorName, setGuarantorName] = useState('');
  const [guarantorPhone, setGuarantorPhone] = useState('');
  const [markFirstPaidCash, setMarkFirstPaidCash] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(name) || containsUnsafeMarkup(customRegion) || containsUnsafeMarkup(guarantorName)) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية أو وسوم HTML.'
          : 'Blocked for security: HTML or script code is not allowed.'
      );
      return;
    }
    const cleanName = sanitizePlainText(name, 80);
    if (cleanName.length < 2) {
      setError(lang === 'ar' ? 'يرجى إدخال اسم المشترك.' : 'Please enter the member name.');
      return;
    }
    const finalRegion =
      regionChoice === '__other__'
        ? sanitizePlainText(customRegion, 40)
        : sanitizePlainText(regionChoice, 40);
    onAdd({
      name: cleanName,
      shareType,
      region: finalRegion || undefined,
      guarantorName: sanitizePlainText(guarantorName, 80) || undefined,
      guarantorPhone: guarantorPhone.trim() ? normalizeLibyanPhone(guarantorPhone) : undefined,
      markFirstPaidCash,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="glass-panel max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {lang === 'ar' ? 'إضافة عضو بدون هاتف 👤' : 'Add Member Without Phone 👤'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {lang === 'ar'
                  ? 'لإدارة دفعات كبار السن والأشخاص بدون هواتف نيابة عنهم'
                  : 'Manage cash payments & payouts on behalf of members without phones'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'الاسم الكامل للمشترك' : 'Member Full Name'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: الحاج سالم أمود' : 'Enter full name'}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'نوع السهم' : 'Share Size'}
            </label>
            <select
              value={shareType}
              onChange={(e) => setShareType(Number(e.target.value) as ShareType)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              <option value={0.5}>{dict.shareHalf} (0.5 — {formatLyd(shareAmount * 0.5)} {dict.currency})</option>
              <option value={1}>{dict.shareFull} (1 — {formatLyd(shareAmount)} {dict.currency})</option>
              <option value={2}>{dict.shareDouble} (2 — {formatLyd(shareAmount * 2)} {dict.currency})</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'المدينة / المنطقة (اختياري)' : 'City / Region (Optional)'}
            </label>
            <select
              value={regionChoice}
              onChange={(e) => setRegionChoice(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">{lang === 'ar' ? '— غير محدد —' : '— Not specified —'}</option>
              {REGION_PRESETS.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
              <option value="__other__">{lang === 'ar' ? 'أخرى (اكتب الاسم)...' : 'Other...'}</option>
            </select>
            {regionChoice === '__other__' && (
              <input
                type="text"
                value={customRegion}
                onChange={(e) => setCustomRegion(e.target.value)}
                placeholder={lang === 'ar' ? 'اكتب اسم المدينة أو المنطقة' : 'Enter city or region name'}
                className="mt-2 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5">
            <p className="text-xs font-semibold text-slate-200">
              {lang === 'ar' ? 'قريب / كفيل للمتابعة (اختياري)' : 'Relative / Guarantor (Optional)'}
            </p>
            <input
              type="text"
              value={guarantorName}
              onChange={(e) => setGuarantorName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم القريب أو الكفيل' : 'Relative or guarantor name'}
              className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500"
            />
            <input
              type="tel"
              dir="ltr"
              value={guarantorPhone}
              onChange={(e) => setGuarantorPhone(e.target.value)}
              placeholder="9X XXX XXXX"
              className="font-num min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3 text-xs text-emerald-100">
            <input
              type="checkbox"
              checked={markFirstPaidCash}
              onChange={(e) => setMarkFirstPaidCash(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-emerald-500"
            />
            <span>
              {lang === 'ar'
                ? `تسجيل دفع القسط الأول نقداً (كاش) الآن (${formatLyd(shareType * shareAmount)} د.ل)`
                : `Mark first installment paid in cash (${formatLyd(shareType * shareAmount)} LYD)`}
            </span>
          </label>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 text-xs text-slate-300 hover:bg-white/5"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="royal-btn min-h-[44px] flex-[2] rounded-xl text-sm font-bold text-white"
            >
              {lang === 'ar' ? 'إضافة المشترك' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Confirm Full Payout Modal (Smart Monthly Renewal Option) ---------------- */
export const ConfirmPayoutModal: React.FC<{
  lang: Language;
  group: GroupData;
  member: GroupMember;
  defaultAmount: number;
  onClose: () => void;
  onConfirm: (payload: {
    member: GroupMember;
    grossAmount: number;
    deductAppFee: boolean;
    appFeeAmount: number;
    netAmount: number;
    note: string;
  }) => void;
  onOpenUploadSlip: (member: GroupMember, deductAppFee: boolean) => void;
}> = ({ lang, group, member, defaultAmount, onClose, onConfirm, onOpenUploadSlip }) => {
  const dict = t(lang);
  const isFirstMonth = isFirstMonthGroupPayout(group, member);
  const canDeduct = defaultAmount > MONTHLY_APP_RENEWAL_FEE_LYD;
  const [deductAppFee, setDeductAppFee] = useState<boolean>(!isFirstMonth && canDeduct);
  const [note, setNote] = useState('');

  const appliedFee = deductAppFee && canDeduct ? MONTHLY_APP_RENEWAL_FEE_LYD : 0;
  const netAmount = Math.max(0, Math.round((defaultAmount - appliedFee) * 100) / 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      member,
      grossAmount: defaultAmount,
      deductAppFee: appliedFee > 0,
      appFeeAmount: appliedFee,
      netAmount,
      note: sanitizePlainText(note, 160),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              {lang === 'ar'
                ? 'تسليم الجمعية لصاحب الدور 🤝'
                : 'Deliver Payout to Turn Holder 🤝'}
            </h3>
            <p className="mt-0.5 text-xs text-[#F1D57A]">
              {member.name} ·{' '}
              {lang === 'ar'
                ? `الدور #${member.turnOrder} (${member.payoutMonthLabelAr})`
                : `Turn #${member.turnOrder} (${member.payoutMonthLabelEn})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Founding Month vs Subsequent Months Policy Hint */}
          {isFirstMonth ? (
            <div className="rounded-2xl border border-blue-400/30 bg-blue-500/10 p-3 text-xs leading-relaxed text-blue-100">
              <strong className="block font-bold text-white">
                {lang === 'ar'
                  ? 'ℹ️ الشهر الأول (تأسيس الجروب):'
                  : 'ℹ️ First Month (Group Founding):'}
              </strong>
              {lang === 'ar'
                ? 'يدفع الأمين تفعيل الباقة في الشهر الأول عند تأسيس الجروب فقط. ومن الأشهر التالية سيُفعَّل تلقائياً خيار استقطاع 35 د.ل لتجديد التطبيق من مبلغ مستلم الجمعية.'
                : 'The admin pays activation for Month 1 at founding only. From Month 2 onward, the 35 LYD renewal deduction option is auto-enabled for the payout recipient.'}
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-100">
              {lang === 'ar'
                ? '✨ خيار ذكي تلقائي للأشهر التالية: يمكنك استقطاع رسوم التجديد الشهري للتطبيق (35 د.ل) من مبلغ الجمعية المسلّم لهذا الشهر وتوضيح صافي المبلغ للجميع بشفافية كاملة.'
                : '✨ Smart renewal option for subsequent months: deduct the 35 LYD monthly app renewal fee from this payout with full ledger transparency.'}
            </div>
          )}

          {/* Smart Renewal Option Checkbox */}
          <label
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
              deductAppFee && canDeduct
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15'
                : 'border-white/10 bg-[#0B0F17]/75 hover:border-white/20'
            }`}
          >
            <input
              type="checkbox"
              checked={deductAppFee && canDeduct}
              disabled={!canDeduct}
              onChange={(e) => setDeductAppFee(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#D4AF37]"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-white sm:text-sm">
                {lang === 'ar'
                  ? '💰 تجديد اشتراك التطبيق الشهري (35 د.ل) على مستلم الجمعية'
                  : '💰 Renew monthly app subscription (35 LYD) on payout recipient'}
              </span>
              <span className="mt-1 block text-[11px] leading-relaxed text-slate-300">
                {lang === 'ar'
                  ? 'يُخصم مبلغ 35 د.ل تلقائياً من إجمالي الجمعية ويُوثّق الصافي في سجل الصندوق والإعلان المثبت ورسالة SMS أمام جميع الأعضاء.'
                  : 'Automatically deducts 35 LYD from the gross payout and logs the exact net amount in the fund ledger, pinned chat notice, and SMS broadcast.'}
              </span>
            </div>
          </label>

          {/* Transparent Financial Breakdown */}
          <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0B0F17]/85 p-4 text-xs">
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span>{lang === 'ar' ? 'إجمالي الجمعية المستحق:' : 'Gross Payout:'}</span>
              <span className="font-num font-semibold text-white">
                {formatLyd(defaultAmount)} {dict.currency}
              </span>
            </div>
            {appliedFee > 0 && (
              <div className="flex items-center justify-between gap-2 text-amber-200">
                <span>
                  {lang === 'ar'
                    ? 'استقطاع تجديد اشتراك التطبيق الشهري:'
                    : 'Monthly app renewal deduction:'}
                </span>
                <span className="font-num font-bold text-amber-300">
                  -{formatLyd(appliedFee)} {dict.currency}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-sm">
              <span className="font-bold text-emerald-200">
                {lang === 'ar' ? 'صافي المبلغ المسلّم للمستلم:' : 'Net Amount Delivered:'}
              </span>
              <span className="font-num text-base font-bold text-emerald-300">
                {formatLyd(netAmount)} {dict.currency}
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'ملاحظة اختيارية تظهر في سجل الصندوق' : 'Optional note for ledger'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'مثال: تسليم يد بيد أو تحويل مصرفي...'
                  : 'e.g. Hand delivered or bank transfer...'
              }
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white placeholder-slate-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUploadSlip(member, appliedFee > 0);
            }}
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-400/35 bg-blue-600/15 px-3 text-xs font-semibold text-blue-100 hover:bg-blue-600/25 transition"
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'إرفاق صورة قسيمة التحويل المصرفي أيضاً 🧾'
                : 'Also attach transfer receipt photo 🧾'}
            </span>
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 text-xs text-slate-300 hover:bg-white/5"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="royal-btn inline-flex min-h-[44px] flex-[2] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white sm:text-sm"
            >
              <Handshake className="h-4 w-4 shrink-0" />
              <span>
                {appliedFee > 0
                  ? lang === 'ar'
                    ? `تأكيد التسليم (صافي ${formatLyd(netAmount)} د.ل)`
                    : `Confirm (Net ${formatLyd(netAmount)} LYD)`
                  : lang === 'ar'
                  ? 'تأكيد تسليم الجمعية الكاملة'
                  : 'Confirm Full Payout'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Upload Full Payout Transfer Receipt Modal (Cross-City Proof) ---------------- */
export const UploadPayoutReceiptModal: React.FC<{
  lang: Language;
  group: GroupData;
  member: GroupMember;
  defaultAmount: number;
  initialDeductAppFee?: boolean;
  onClose: () => void;
  onConfirmPayoutWithReceipt: (payload: {
    memberId: string;
    amount: number;
    grossAmount: number;
    appFeeDeducted: number;
    note: string;
    encryptedImage?: GroupMember['payoutReceiptImage'];
  }) => void;
}> = ({
  lang,
  group,
  member,
  defaultAmount,
  initialDeductAppFee,
  onClose,
  onConfirmPayoutWithReceipt,
}) => {
  const dict = t(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const isFirstMonth = isFirstMonthGroupPayout(group, member);
  const [amount, setAmount] = useState(String(defaultAmount));
  const [deductAppFee, setDeductAppFee] = useState<boolean>(
    typeof initialDeductAppFee === 'boolean'
      ? initialDeductAppFee
      : !isFirstMonth && defaultAmount > MONTHLY_APP_RENEWAL_FEE_LYD
  );
  const [note, setNote] = useState(
    lang === 'ar'
      ? `تحويل كامل الجمعية إلى ${member.name}${member.region ? ` (${member.region})` : ''}`
      : `Full circle payout to ${member.name}${member.region ? ` (${member.region})` : ''}`
  );
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const grossNum = Number(amount);
  const validGross = Number.isFinite(grossNum) && grossNum > 0 ? grossNum : 0;
  const canDeduct = validGross > MONTHLY_APP_RENEWAL_FEE_LYD;
  const appliedFee = deductAppFee && canDeduct ? MONTHLY_APP_RENEWAL_FEE_LYD : 0;
  const netPayout = Math.max(0, Math.round((validGross - appliedFee) * 100) / 100);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateReceiptImageFile(file);
    if (!validation.ok) {
      setError((lang === 'ar' ? validation.errorAr : validation.errorEn) || 'Invalid image');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    const magicOk = await verifyImageFileMagicBytes(file);
    if (!magicOk) {
      setError(
        lang === 'ar'
          ? 'مرفوض أمنياً: محتوى الملف لا يطابق صيغة صورة حقيقية.'
          : 'Blocked for security: invalid image header.'
      );
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setError('');
    setMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError(lang === 'ar' ? 'أدخل مبلغاً صحيحاً.' : 'Enter a valid amount.');
      return;
    }
    if (containsUnsafeMarkup(note)) {
      setError(
        lang === 'ar' ? 'مرفوض أمنياً: يُمنع إدخال أكواد برمجية.' : 'HTML/script code not allowed.'
      );
      return;
    }
    setSaving(true);
    try {
      let encrypted: GroupMember['payoutReceiptImage'];
      if (imageDataUrl) {
        const ownerPhone = member.noPhone
          ? normalizeLibyanPhone(group.adminPhone)
          : normalizeLibyanPhone(member.phone || group.adminPhone);
        const sealed = await encryptReceiptImage(
          imageDataUrl,
          mimeType,
          group.id,
          group.inviteCode,
          group.adminPhone,
          ownerPhone
        );
        if (sealed) encrypted = sealed;
      }
      const feeToApply = deductAppFee && num > MONTHLY_APP_RENEWAL_FEE_LYD ? MONTHLY_APP_RENEWAL_FEE_LYD : 0;
      const finalNet = Math.max(0, Math.round((num - feeToApply) * 100) / 100);
      onConfirmPayoutWithReceipt({
        memberId: member.id,
        amount: finalNet,
        grossAmount: num,
        appFeeDeducted: feeToApply,
        note: sanitizePlainText(note, 220),
        encryptedImage: encrypted,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="glass-panel max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              {lang === 'ar' ? 'رفع قسيمة تسليم الجمعية 🧾' : 'Upload Payout Transfer Receipt 🧾'}
            </h3>
            <p className="text-xs text-[#F1D57A]">
              {member.name}
              {member.region ? ` · ${member.region}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'إجمالي مبلغ الجمعية قبل الاستقطاع (د.ل)' : 'Gross Payout Amount (LYD)'}
            </label>
            <input
              type="number"
              dir="ltr"
              min="1"
              step="0.5"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
              required
            />
          </div>

          {/* Smart Renewal Option Checkbox */}
          <label
            className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 transition ${
              deductAppFee && canDeduct
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15'
                : 'border-white/10 bg-[#0B0F17]/75 hover:border-white/20'
            }`}
          >
            <input
              type="checkbox"
              checked={deductAppFee && canDeduct}
              disabled={!canDeduct}
              onChange={(e) => setDeductAppFee(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#D4AF37]"
            />
            <div className="min-w-0 flex-1 text-xs">
              <span className="block font-bold text-white">
                {lang === 'ar'
                  ? '💰 تجديد اشتراك التطبيق الشهري (35 د.ل) على مستلم الجمعية'
                  : '💰 Renew monthly app subscription (35 LYD) on payout recipient'}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-300">
                {isFirstMonth
                  ? lang === 'ar'
                    ? 'الشهر الأول يدفعه الأمين عند التأسيس فقط — يمكنك تفعيل الخيار فقط إن كان جروباً مستمراً.'
                    : 'Month 1 is paid by admin at founding — toggle only if continuing an existing circle.'
                  : lang === 'ar'
                  ? 'سيُوضّح صافي المبلغ بعد خصم 35 د.ل تلقائياً في سجل الصندوق.'
                  : 'Net payout after deducting 35 LYD is transparently shown in the fund ledger.'}
              </span>
            </div>
          </label>

          {validGross > 0 && appliedFee > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-emerald-400/30 bg-emerald-950/30 p-3 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span>{lang === 'ar' ? 'إجمالي الجمعية:' : 'Gross Payout:'}</span>
                <span className="font-num">{formatLyd(validGross)} {dict.currency}</span>
              </div>
              <div className="flex items-center justify-between text-amber-200">
                <span>{lang === 'ar' ? 'تجديد التطبيق الشهري:' : 'Monthly App Renewal:'}</span>
                <span className="font-num font-bold">-{formatLyd(appliedFee)} {dict.currency}</span>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-1.5 font-bold text-emerald-300">
                <span>{lang === 'ar' ? 'الصافي المسلّم للمستلم:' : 'Net Delivered:'}</span>
                <span className="font-num">{formatLyd(netPayout)} {dict.currency}</span>
              </div>
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            onChange={handleFileChange}
            className="hidden"
            id="payout-receipt-file"
          />
          <label
            htmlFor="payout-receipt-file"
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#D4AF37]/45 bg-[#D4AF37]/[0.06] p-5 text-center hover:bg-[#D4AF37]/10 transition"
          >
            {imageDataUrl ? (
              <div className="flex flex-col items-center gap-2">
                <img
                  src={imageDataUrl}
                  alt="Payout receipt"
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
                <Upload className="h-7 w-7 text-[#F1D57A]" />
                <span className="text-xs font-bold text-white">
                  {lang === 'ar' ? 'اختر صورة قسيمة التحويل المصرفي' : 'Select transfer slip photo'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {lang === 'ar'
                    ? 'تُحفظ مشفّرة (AES-256) للأمين وصاحب الدور فقط'
                    : 'Stored encrypted (AES-256) for admin & recipient only'}
                </span>
              </>
            )}
          </label>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'ملاحظة التسليم / المدينة' : 'Delivery note / City'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-xs text-white"
            />
          </div>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 text-xs text-slate-300"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="royal-btn min-h-[44px] flex-[2] rounded-xl text-sm font-bold text-white disabled:opacity-50"
            >
              {saving
                ? lang === 'ar'
                  ? 'جاري التشفير والحفظ...'
                  : 'Encrypting...'
                : lang === 'ar'
                ? appliedFee > 0
                  ? `تأكيد التسليم (صافي ${formatLyd(netPayout)} د.ل)`
                  : 'تأكيد التسليم وحفظ القسيمة'
                : 'Confirm Payout & Save Slip'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- View Encrypted Payout Receipt Modal ---------------- */
export const PayoutReceiptPreviewModal: React.FC<{
  lang: Language;
  group: GroupData;
  member: GroupMember;
  viewerPhone: string;
  onClose: () => void;
}> = ({ lang, group, member, viewerPhone, onClose }) => {
  const dict = t(lang);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  React.useEffect(() => {
    let active = true;
    (async () => {
      if (!member.payoutReceiptImage) {
        if (active) setLoading(false);
        return;
      }
      const ownerPhone = member.noPhone
        ? normalizeLibyanPhone(group.adminPhone)
        : normalizeLibyanPhone(member.phone || group.adminPhone);
      const decrypted = await decryptReceiptImage(
        member.payoutReceiptImage,
        group.id,
        group.inviteCode,
        group.adminPhone,
        ownerPhone,
        viewerPhone
      );
      if (active) {
        setUrl(decrypted);
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [group, member, viewerPhone]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="glass-panel max-h-[90vh] w-full max-w-lg overflow-auto rounded-3xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {lang === 'ar' ? `قسيمة تسليم الجمعية — ${member.name}` : `Payout Receipt — ${member.name}`}
            </h3>
            {member.payoutReceiptAmount && (
              <p className="text-xs text-[#F1D57A]">
                {formatLyd(member.payoutReceiptAmount)} {dict.currency}
                {member.payoutReceiptDate ? ` · ${new Date(member.payoutReceiptDate).toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US')}` : ''}
              </p>
            )}
          </div>
          <button onClick={onClose} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white">
            {dict.close}
          </button>
        </div>
        {member.payoutAppFeeDeducted && member.payoutAppFeeDeducted > 0 && (
          <div className="mb-3 space-y-1 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-xs">
            <div className="flex justify-between text-slate-200">
              <span>{lang === 'ar' ? 'إجمالي الجمعية:' : 'Gross Payout:'}</span>
              <span className="font-num">{formatLyd(member.payoutGrossAmount || (member.payoutReceiptAmount || 0) + member.payoutAppFeeDeducted)} {dict.currency}</span>
            </div>
            <div className="flex justify-between text-amber-200">
              <span>{lang === 'ar' ? 'استقطاع تجديد التطبيق الشهري:' : 'Monthly app renewal fee:'}</span>
              <span className="font-num font-bold">-{formatLyd(member.payoutAppFeeDeducted)} {dict.currency}</span>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-1 font-bold text-emerald-300">
              <span>{lang === 'ar' ? 'الصافي المسلّم:' : 'Net Delivered:'}</span>
              <span className="font-num">{formatLyd(member.payoutReceiptAmount || 0)} {dict.currency}</span>
            </div>
          </div>
        )}
        {member.payoutReceiptNote && (
          <p className="mb-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-slate-300">
            {member.payoutReceiptNote}
          </p>
        )}
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-blue-200">
            <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
            <span>{lang === 'ar' ? 'جاري فك التشفير بأمان...' : 'Decrypting securely...'}</span>
          </div>
        ) : url ? (
          <img
            src={url}
            alt={member.name}
            referrerPolicy="no-referrer"
            className="w-full rounded-2xl object-contain"
          />
        ) : (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-center text-xs text-red-200">
            {lang === 'ar'
              ? 'غير مصرح لك بعرض صورة قسيمة التسليم أو لم يتم إرفاق صورة.'
              : 'Unauthorized to view payout image or no image attached.'}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Receipt Adjustment Modal ("تصحيح حركة") ---------------- */
export const AdjustReceiptModal: React.FC<{
  lang: Language;
  receipt: PaymentReceipt;
  onClose: () => void;
  onSubmitAdjustment: (receipt: PaymentReceipt, deltaAmount: number, reason: string) => void;
}> = ({ lang, receipt, onClose, onSubmitAdjustment }) => {
  const dict = t(lang);
  const [delta, setDelta] = useState(String(-receipt.amount));
  const [reason, setReason] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(delta);
    if (containsUnsafeMarkup(reason)) return;
    const cleanReason = sanitizePlainText(reason, 200);
    if (!Number.isFinite(num) || num === 0 || !cleanReason) return;
    onSubmitAdjustment(receipt, num, cleanReason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">{dict.correctEntry}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-400">{dict.noFinancialDelete}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar'
                ? 'قيمة التصحيح (+ إضافة / - خصم)'
                : 'Adjustment delta (+ add / - deduct)'}
            </label>
            <input
              type="number"
              dir="ltr"
              step="0.5"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'سبب التصحيح (يظهر في السجل)' : 'Reason for adjustment'}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: خطأ إدخال في قيمة القسيمة' : 'e.g. Data entry correction'}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white"
              required
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs text-slate-300">
              {dict.cancel}
            </button>
            <button type="submit" className="royal-btn flex-1 rounded-xl py-2.5 text-xs font-bold text-white">
              {dict.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Printable Statement (Native Arabic RTL PDF Export) ---------------- */
export const PrintableStatement: React.FC<{
  lang: Language;
  group: GroupData;
  isGroupAdmin?: boolean;
}> = ({ lang, group, isGroupAdmin = false }) => {
  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);
  const remaining = Math.max(0, targetPool - collected);

  return (
    <div className="print-only p-6 text-slate-900" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="border-b-2 border-blue-900 pb-4">
        <h1 className="text-2xl font-bold text-blue-950">جمعيّتي | Jamiyati — {group.name}</h1>
        <p className="mt-1 text-xs text-slate-600">
          {lang === 'ar' ? 'الأمين:' : 'Admin:'} {group.adminName} ·{' '}
          {isGroupAdmin
            ? `${lang === 'ar' ? 'كود الجروب:' : 'Invite code:'} ${group.inviteCode} · `
            : ''}
          {new Date().toLocaleDateString(lang === 'ar' ? 'ar-LY' : 'en-US')}
        </p>
      </div>

      <div className="my-5 grid grid-cols-3 gap-4 rounded-lg border border-slate-300 p-4 text-center">
        <div>
          <p className="text-xs text-slate-500">{lang === 'ar' ? 'إجمالي الدورة' : 'Cycle Target'}</p>
          <p className="text-lg font-bold">{formatLyd(targetPool)} LYD</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{lang === 'ar' ? 'المجمّع المؤكد' : 'Collected'}</p>
          <p className="text-lg font-bold text-emerald-700">{formatLyd(collected)} LYD</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{lang === 'ar' ? 'المتبقي' : 'Remaining'}</p>
          <p className="text-lg font-bold text-amber-700">{formatLyd(remaining)} LYD</p>
        </div>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100 text-start">
            <th className="border border-slate-300 p-2">#</th>
            <th className="border border-slate-300 p-2">{lang === 'ar' ? 'العضو' : 'Member'}</th>
            <th className="border border-slate-300 p-2">{lang === 'ar' ? 'السهم' : 'Share'}</th>
            <th className="border border-slate-300 p-2">{lang === 'ar' ? 'الدفع' : 'Payment'}</th>
            <th className="border border-slate-300 p-2">{lang === 'ar' ? 'الاستلام' : 'Payout'}</th>
            <th className="border border-slate-300 p-2">{lang === 'ar' ? 'الالتزام' : 'Rate'}</th>
          </tr>
        </thead>
        <tbody>
          {group.members
            .slice()
            .sort((a, b) => a.turnOrder - b.turnOrder)
            .map((m) => (
              <tr key={m.id}>
                <td className="border border-slate-300 p-2">{m.turnOrder}</td>
                <td className="border border-slate-300 p-2 font-semibold">
                  {m.name}
                  {m.region ? ` (${m.region})` : ''}
                  {m.isRegionAgent ? ' 🤝' : ''}
                  {m.noPhone ? (lang === 'ar' ? ' — بدون هاتف' : ' — No phone') : ''}
                </td>
                <td className="border border-slate-300 p-2">{m.shareType}</td>
                <td className="border border-slate-300 p-2">{m.paymentStatus}</td>
                <td className="border border-slate-300 p-2">
                  {m.receivedPreviously ? 'Previously' : m.hasReceivedPayout ? 'Yes' : 'No'}
                </td>
                <td className="border border-slate-300 p-2">{m.commitmentRate}%</td>
              </tr>
            ))}
        </tbody>
      </table>

      <p className="mt-8 border-t border-slate-300 pt-3 text-center text-[10px] text-slate-600">
        {lang === 'ar' ? COPYRIGHT_AR : COPYRIGHT_EN}
      </p>
    </div>
  );
};

/* ---------------- Late / Unpaid WhatsApp Reminders Modal ---------------- */
export const LateRemindersModal: React.FC<{
  lang: Language;
  group: GroupData;
  onClose: () => void;
}> = ({ lang, group, onClose }) => {
  const dict = t(lang);
  const graceWindow = getGroupGraceWindow(group);
  const overdueMembers = group.members
    .filter((m) => m.paymentStatus !== 'confirmed')
    .slice()
    .sort((a, b) => a.turnOrder - b.turnOrder);

  const handleSendOne = (member: GroupMember) => {
    const rawPhone = member.noPhone ? member.guarantor?.phone || '' : member.phone;
    const norm = normalizeLibyanPhone(rawPhone);
    if (!norm) return;
    const text = buildLateReminderText(
      member.name,
      group.name,
      member.shareType * group.shareAmount,
      graceWindow.end,
      member.paymentStatus,
      lang,
      graceWindow.start
    );
    openWhatsApp(`218${norm}`, text);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              <MessageCircle className="h-5 w-5 text-emerald-400" />
              {lang === 'ar' ? 'تذكير المتأخرين عبر واتساب' : 'WhatsApp Reminders for Unpaid Members'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {lang === 'ar'
                ? `فترة السماح للسداد: من يوم ${graceWindow.start} إلى يوم ${graceWindow.end}`
                : `Grace period: Day ${graceWindow.start} to ${graceWindow.end}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={dict.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pe-1">
          {overdueMembers.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-6 text-center text-sm font-medium text-emerald-200">
              {lang === 'ar'
                ? 'ما شاء الله! جميع الأعضاء أكدوا الدفع لهذا الشهر ✅'
                : 'Great news! All members have confirmed payment this month ✅'}
            </div>
          ) : (
            overdueMembers.map((m) => {
              const targetPhone = m.noPhone ? m.guarantor?.phone || '' : m.phone;
              const norm = normalizeLibyanPhone(targetPhone);
              const due = m.shareType * group.shareAmount;
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0B0F17]/80 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {m.name}
                      {m.region ? (
                        <span className="ms-1.5 text-[11px] font-normal text-sky-300">
                          ({m.region})
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      <span className="font-num font-semibold text-[#F1D57A]">
                        {formatLyd(due)} {dict.currency}
                      </span>
                      {' · '}
                      <span
                        className={
                          m.paymentStatus === 'pending'
                            ? 'text-amber-300'
                            : m.paymentStatus === 'excused_salary'
                            ? 'text-sky-300'
                            : 'text-red-300'
                        }
                      >
                        {m.paymentStatus === 'pending'
                          ? dict.statusPending
                          : m.paymentStatus === 'excused_salary'
                          ? lang === 'ar'
                            ? 'معذور لتأخر المرتب 🔵'
                            : 'Excused (Salary) 🔵'
                          : dict.statusUnpaid}
                      </span>
                    </p>
                    {m.noPhone && !norm && (
                      <p className="mt-0.5 text-[10px] text-emerald-300/80">
                        {lang === 'ar'
                          ? 'عضو بدون هاتف — يُتابع نقداً بواسطة الأمين'
                          : 'No phone — managed in cash by admin'}
                      </p>
                    )}
                    {m.noPhone && norm && (
                      <p className="mt-0.5 text-[10px] text-sky-300/80">
                        {lang === 'ar'
                          ? `سيتم إرسال التذكير للكفيل: ${m.guarantor?.name || ''}`
                          : `Will remind guarantor: ${m.guarantor?.name || ''}`}
                      </p>
                    )}
                  </div>

                  {norm ? (
                    <button
                      type="button"
                      onClick={() => handleSendOne(m)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {lang === 'ar' ? 'إرسال تذكير' : 'Send'}
                    </button>
                  ) : (
                    <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] text-slate-400">
                      {lang === 'ar' ? 'كاش مباشر' : 'Cash only'}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 min-h-[42px] w-full rounded-xl border border-white/10 text-xs font-semibold text-slate-200 hover:bg-white/5"
        >
          {dict.close}
        </button>
      </div>
    </div>
  );
};

/* ---------------- Archive Finished Cycle & Start New Cycle Modal ---------------- */
export const ArchiveNewCycleModal: React.FC<{
  lang: Language;
  group: GroupData;
  onClose: () => void;
  onConfirmArchive: (nextLabelAr: string, nextLabelEn: string) => void;
}> = ({ lang, group, onClose, onConfirmArchive }) => {
  const dict = t(lang);
  const nextCycleNum = (group.archivedCycles?.length || 0) + 2;
  const year = new Date().getFullYear();
  const [nextLabelAr, setNextLabelAr] = useState(`الدورة ${nextCycleNum} — ${year}`);
  const [nextLabelEn, setNextLabelEn] = useState(`Cycle ${nextCycleNum} — ${year}`);
  const [error, setError] = useState('');

  const totalShares = group.members.reduce((sum, m) => sum + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((sum, r) => sum + r.amount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(nextLabelAr) || containsUnsafeMarkup(nextLabelEn)) {
      setError(
        lang === 'ar' ? 'مرفوض أمنياً: يُمنع إدخال وسوم HTML.' : 'HTML/script code not allowed.'
      );
      return;
    }
    const cleanAr = sanitizePlainText(nextLabelAr, 80);
    const cleanEn = sanitizePlainText(nextLabelEn, 80);
    if (!cleanAr) {
      setError(lang === 'ar' ? 'أدخل اسم الدورة الجديدة.' : 'Enter the new cycle label.');
      return;
    }
    onConfirmArchive(cleanAr, cleanEn || cleanAr);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Archive className="h-5 w-5 text-[#F1D57A]" />
            {lang === 'ar' ? 'إغلاق الدورة وبدء دورة جديدة' : 'Close Cycle & Start New Cycle'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
            aria-label={dict.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {lang === 'ar'
            ? 'سيتم حفظ نسخة كاملة من سجل الدورة الحالية في «أرشيف الدورات السابقة»، ثم تصفير حالات الدفع والاستلام لجميع الأعضاء لبدء دورة جديدة نظيفة مع الاحتفاظ بنفس الأعضاء.'
            : 'A snapshot of the current cycle will be saved in Previous Cycles Archive, then payment & payout statuses reset so you can start a fresh cycle with the same members.'}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-white/[0.08] bg-[#0B0F17]/70 p-3.5 text-xs">
          <div>
            <p className="text-slate-400">{lang === 'ar' ? 'المجمّع المؤكد' : 'Collected'}</p>
            <p className="font-num mt-0.5 font-bold text-emerald-300">
              {formatLyd(collected)} {dict.currency}
            </p>
          </div>
          <div>
            <p className="text-slate-400">{lang === 'ar' ? 'صافي الدورة' : 'Cycle Target'}</p>
            <p className="font-num mt-0.5 font-bold text-[#F1D57A]">
              {formatLyd(targetPool)} {dict.currency}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'اسم الدورة الجديدة (عربي)' : 'New cycle label (Arabic)'}
            </label>
            <input
              type="text"
              value={nextLabelAr}
              onChange={(e) => setNextLabelAr(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {lang === 'ar' ? 'اسم الدورة الجديدة (إنجليزي)' : 'New cycle label (English)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={nextLabelEn}
              onChange={(e) => setNextLabelEn(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="royal-btn inline-flex min-h-[44px] flex-[2] items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white"
            >
              <RefreshCw className="h-4 w-4" />
              {lang === 'ar' ? 'أرشفة وبدء الدورة الجديدة' : 'Archive & Start New'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Edit Payment Grace Period Modal ---------------- */
export const GracePeriodModal: React.FC<{
  lang: Language;
  group: GroupData;
  onClose: () => void;
  onSave: (startDay: number, endDay: number) => void;
}> = ({ lang, group, onClose, onSave }) => {
  const dict = t(lang);
  const current = getGroupGraceWindow(group);
  const [startDay, setStartDay] = useState(String(current.start));
  const [endDay, setEndDay] = useState(String(current.end));
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = Math.round(Number(startDay));
    const end = Math.round(Number(endDay));
    if (!Number.isFinite(s) || !Number.isFinite(end) || s < 1 || end > 28 || s > end) {
      setError(
        lang === 'ar'
          ? 'اختر فترة صحيحة بين يوم 1 ويوم 28 بحيث يكون يوم البداية أصغر من أو يساوي يوم النهاية.'
          : 'Choose a valid range from day 1 to 28 where start <= end.'
      );
      return;
    }
    onSave(s, end);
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
            <CalendarClock className="h-5 w-5 text-sky-300" />
            {lang === 'ar' ? 'تعديل فترة السماح للسداد' : 'Edit Payment Grace Period'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={dict.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {lang === 'ar'
            ? 'لا تنخفض نسبة التزام أي عضو طالما سدّد خلال هذه الفترة. مناسبة جداً لمرونة مواعيد المرتبات وتحويلات المصارف الليبية.'
            : 'Member commitment never drops while paying within this window.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {lang === 'ar' ? 'من يوم' : 'Start day'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                max="28"
                value={startDay}
                onChange={(e) => setStartDay(e.target.value)}
                className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {lang === 'ar' ? 'إلى يوم' : 'End day'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                max="28"
                value={endDay}
                onChange={(e) => setEndDay(e.target.value)}
                className="font-num min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0B0F17] px-3 text-sm text-white focus:border-sky-400 focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px]">
            {[
              { s: 1, e: 10, ar: '1 إلى 10', en: '1–10' },
              { s: 1, e: 15, ar: '1 إلى 15', en: '1–15' },
              { s: 25, e: 28, ar: '25 إلى 28', en: '25–28' },
            ].map((p) => (
              <button
                key={`${p.s}-${p.e}`}
                type="button"
                onClick={() => {
                  setStartDay(String(p.s));
                  setEndDay(String(p.e));
                  setError('');
                }}
                className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 font-medium text-sky-100 hover:bg-sky-500/20"
              >
                {lang === 'ar' ? p.ar : p.en}
              </button>
            ))}
          </div>

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="royal-btn min-h-[42px] flex-[2] rounded-xl text-xs font-bold text-white"
            >
              {lang === 'ar' ? 'حفظ فترة السماح' : 'Save Grace Period'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Salary Delay Extension Request Modal ---------------- */
export const SalaryExcuseModal: React.FC<{
  lang: Language;
  member: GroupMember;
  onClose: () => void;
  onSubmit: (memberId: string, note: string) => void;
}> = ({ lang, member, onClose, onSubmit }) => {
  const dict = t(lang);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (containsUnsafeMarkup(note)) {
      setError(
        lang === 'ar'
          ? 'النص يحتوي على رموز غير مسموح بها.'
          : 'Disallowed characters in note.'
      );
      return;
    }
    const clean = sanitizePlainText(note, 180);
    onSubmit(member.id, clean || (lang === 'ar' ? 'بانتظار نزول المرتب في المصرف' : 'Waiting for bank salary deposit'));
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
            <Landmark className="h-5 w-5 text-sky-300" />
            {lang === 'ar' ? 'بانتظار نزول المرتب 🏦' : 'Waiting for Salary 🏦'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label={dict.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {lang === 'ar'
            ? 'اطلب من الأمين تمديد مهلة السداد لحين نزول مرتبك. عند الموافقة تتحول حالتك إلى (معذور لتأخر المرتب 🔵) دون أن تتأثر نسبة التزامك.'
            : 'Ask the admin for an extension until your salary arrives. Once approved, your status becomes Excused (Salary Delay) without lowering your commitment score.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <textarea
            rows={3}
            maxLength={180}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'ملاحظة اختيارية للأمين (مثال: مصرف الجمهورية — متوقع نزول المرتب يوم 15)...'
                : 'Optional note (e.g. bank name or expected salary date)...'
            }
            className="w-full rounded-xl border border-white/10 bg-[#0B0F17] p-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
          />

          {error && <p className="text-xs text-red-300">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] flex-1 rounded-xl border border-white/10 text-xs font-medium text-slate-300 hover:bg-white/5"
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[42px] flex-[2] items-center justify-center gap-1.5 rounded-xl bg-sky-600 text-xs font-bold text-white hover:bg-sky-500 transition"
            >
              <Landmark className="h-4 w-4" />
              {lang === 'ar' ? 'إرسال طلب التمديد للأمين' : 'Send Request to Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ---------------- Friendly Automated Reminder Modal ("تذكير ودي آلي 🤝") ---------------- */
export const FriendlyReminderModal: React.FC<{
  lang: Language;
  group: GroupData;
  member: GroupMember;
  onClose: () => void;
  onSendInApp: (member: GroupMember, messageText: string) => void;
}> = ({ lang, group, member, onClose, onSendInApp }) => {
  const dict = t(lang);
  const graceWindow = getGroupGraceWindow(group);
  const due = member.shareType * group.shareAmount;
  const paid = getMemberMonthlyPaid(member, group.shareAmount);
  const remaining = Math.max(0, due - paid) || due;
  const [messageText, setMessageText] = useState(() =>
    buildFriendlyAutoReminderText(
      member.name,
      group.name,
      remaining,
      graceWindow.start,
      graceWindow.end,
      member.paymentStatus,
      lang
    )
  );
  const [copied, setCopied] = useState(false);

  const rawPhone = member.noPhone ? member.guarantor?.phone || '' : member.phone;
  const normPhone = normalizeLibyanPhone(rawPhone);

  const handleCopy = async () => {
    const ok = await copyTextSafe(messageText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShareWhatsApp = () => {
    openWhatsApp(normPhone ? `218${normPhone}` : '', messageText);
  };

  const handleSendInApp = () => {
    const cleaned = sanitizePlainText(messageText, 900);
    if (!cleaned || containsUnsafeMarkup(messageText)) return;
    onSendInApp(member, cleaned);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              {lang === 'ar' ? 'تذكير ودي آلي 🤝' : 'Automated Friendly Reminder 🤝'}
            </h3>
            <p className="mt-0.5 text-xs text-[#F1D57A]">
              {member.name}
              {member.noPhone && member.guarantor?.name
                ? ` · ${lang === 'ar' ? `الكفيل: ${member.guarantor.name}` : `Guarantor: ${member.guarantor.name}`}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 rounded-2xl border border-sky-400/25 bg-sky-500/10 p-3 text-[11px] leading-relaxed text-sky-100">
          {lang === 'ar'
            ? 'رسالة مهذبة مصاغة تلقائياً باسم النظام الآلي للتطبيق حتى لا يشعر الأمين أو العضو بأي إحراج شخصي. يمكنك تعديل النص إن رغبت قبل الإرسال.'
            : 'Politely phrased automatically as Jamiyati system notice to avoid personal awkwardness. You may edit the message before sending.'}
        </p>

        <textarea
          rows={7}
          maxLength={900}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          className="mt-3 w-full rounded-2xl border border-white/10 bg-[#0B0F17] p-3.5 text-xs leading-relaxed text-white focus:border-[#D4AF37] focus:outline-none"
        />

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            onClick={handleSendInApp}
            className="royal-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-white sm:text-sm"
          >
            <Send className="h-4 w-4 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'إرسال التذكير الودي داخل التطبيق (الدردشة) 💬'
                : 'Send Friendly Reminder In-App (Chat) 💬'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-100 hover:bg-emerald-500/25 transition"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>
                {normPhone
                  ? lang === 'ar'
                    ? 'إرسال واتساب'
                    : 'WhatsApp'
                  : lang === 'ar'
                  ? 'مشاركة واتساب'
                  : 'Share WA'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10 transition"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="text-emerald-200">{lang === 'ar' ? 'تم النسخ' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" />
                  <span>{lang === 'ar' ? 'نسخ الرسالة' : 'Copy Text'}</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] w-full rounded-xl border border-white/10 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
          >
            {dict.close}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Monthly Summary WhatsApp Share Modal ("📲 مشاركة ملخص الشهر على واتساب") ---------------- */
export const MonthlySummaryWaModal: React.FC<{
  lang: Language;
  group: GroupData;
  onClose: () => void;
}> = ({ lang, group, onClose }) => {
  const dict = t(lang);
  const [summaryText, setSummaryText] = useState(() => buildMonthlySummaryWhatsAppText(group, lang));
  const [copied, setCopied] = useState(false);

  const paidCount = group.members.filter((m) => m.paymentStatus === 'confirmed').length;
  const remainingCount = group.members.length - paidCount;

  const handleCopy = async () => {
    const ok = await copyTextSafe(summaryText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShareWhatsApp = () => {
    openWhatsApp('', summaryText);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              {lang === 'ar'
                ? '📲 مشاركة ملخص الشهر على واتساب'
                : '📲 Share Monthly Summary on WhatsApp'}
            </h3>
            <p className="mt-0.5 text-xs text-[#F1D57A]">
              {group.name} ·{' '}
              {lang === 'ar'
                ? `دفعوا: ${paidCount} ✅ · متبقون: ${remainingCount} ⏳`
                : `Paid: ${paidCount} ✅ · Remaining: ${remainingCount} ⏳`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-300">
          {lang === 'ar'
            ? 'ملخص منسّق جاهز يعرض حالة الصندوق وأسماء الذين دفعوا ✅ والذين تبقوا ⏳ وموعد القرعة القادمة. يمكنك نسخه أو مشاركته مباشرة على جروب واتساب بضغطة واحدة:'
            : 'Ready formatted summary with fund status, paid ✅ and remaining ⏳ members, and next draw schedule. Copy or share straight to WhatsApp:'}
        </p>

        <textarea
          rows={12}
          value={summaryText}
          onChange={(e) => setSummaryText(e.target.value)}
          className="mt-3 w-full rounded-2xl border border-white/10 bg-[#0B0F17] p-3.5 text-xs leading-relaxed text-white focus:border-emerald-400 focus:outline-none"
        />

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs font-bold text-slate-100 hover:bg-white/10 transition"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0 text-emerald-300" />
                <span className="text-emerald-200">{lang === 'ar' ? 'تم نسخ الملخص ✅' : 'Summary Copied ✅'}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0" />
                <span>{lang === 'ar' ? 'نسخ الملخص' : 'Copy Summary'}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="inline-flex min-h-[44px] flex-[1.5] items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 transition sm:text-sm"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>{lang === 'ar' ? '📲 مشاركة مباشرة على واتساب' : '📲 Share on WhatsApp'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-2.5 min-h-[38px] w-full rounded-xl border border-white/10 text-xs text-slate-400 hover:bg-white/5 hover:text-slate-200"
        >
          {dict.close}
        </button>
      </div>
    </div>
  );
};


