import {
  DisbursementReason,
  FundDisbursement,
  GroupData,
  GroupType,
  Language,
} from '../types';

export const DISBURSEMENT_PREFIX = '[صرف:';

export function getEffectiveGroupType(group?: Pick<GroupData, 'groupType'> | null): GroupType {
  return group?.groupType || 'rotating';
}

export function isSolidarityFund(group?: Pick<GroupData, 'groupType'> | null): boolean {
  const t = getEffectiveGroupType(group);
  return t === 'eid' || t === 'weddings' || t === 'condolence';
}

export function getEffectiveContributionMode(
  group?: Pick<GroupData, 'groupType' | 'contributionMode'> | null
): 'fixed' | 'open' {
  if (!isSolidarityFund(group)) return 'fixed';
  return group?.contributionMode === 'open' ? 'open' : 'fixed';
}

export function getGroupTypeMeta(type: GroupType, lang: Language) {
  switch (type) {
    case 'eid':
      return {
        type,
        emoji: '🐑',
        titleAr: 'جمعية الأعياد',
        titleEn: 'Eid Fund',
        shortAr: 'الأعياد',
        shortEn: 'Eid',
        descAr: 'تجميع لشراء الأضاحي أو مستلزمات العيد',
        descEn: 'Pooling savings for Eid sacrifice or essentials',
        defaultReason: 'eid' as DisbursementReason,
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
        activeCardClass: 'border-emerald-400/70 bg-emerald-500/15 ring-1 ring-emerald-400/35',
      };
    case 'weddings':
      return {
        type,
        emoji: '💍',
        titleAr: 'صندوق الأفراح والمناسبات',
        titleEn: 'Weddings & Events Fund',
        shortAr: 'الأفراح',
        shortEn: 'Weddings',
        descAr: 'مساهمات وتكافل للأفراح والمناسبات السعيدة',
        descEn: 'Shared support for weddings and happy occasions',
        defaultReason: 'wedding' as DisbursementReason,
        badgeClass: 'border-[#D4AF37]/45 bg-[#D4AF37]/15 text-[#F1D57A]',
        activeCardClass: 'border-[#D4AF37]/75 bg-[#D4AF37]/15 ring-1 ring-[#D4AF37]/35',
      };
    case 'condolence':
      return {
        type,
        emoji: '🤲',
        titleAr: 'صندوق العزاء والفزعة',
        titleEn: 'Condolence & Solidarity Fund',
        shortAr: 'العزاء والفزعة',
        shortEn: 'Solidarity',
        descAr: 'التكافل الاجتماعي ومساعدة الأعضاء وقت الشدة',
        descEn: 'Social solidarity and rapid community assistance',
        defaultReason: 'condolence' as DisbursementReason,
        badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
        activeCardClass: 'border-sky-400/70 bg-sky-500/15 ring-1 ring-sky-400/35',
      };
    case 'rotating':
    default:
      return {
        type: 'rotating' as GroupType,
        emoji: '💰',
        titleAr: 'جمعية سهمية',
        titleEn: 'Rotating Circle',
        shortAr: 'سهمية',
        shortEn: 'Rotating',
        descAr: 'أدوار شهرية بنظام الأسهم والقرعة العادلة',
        descEn: 'Monthly turns by shares and live fair draw',
        defaultReason: 'other' as DisbursementReason,
        badgeClass: 'border-blue-400/40 bg-blue-500/15 text-blue-200',
        activeCardClass: 'border-blue-400/70 bg-blue-500/15 ring-1 ring-blue-400/35',
      };
  }
}

export function getDisbursementReasonMeta(reason: DisbursementReason, lang: Language) {
  switch (reason) {
    case 'wedding':
      return {
        reason,
        emoji: '💍',
        label: lang === 'ar' ? 'فرح ومناسبة' : 'Wedding / Event',
        shortLabel: lang === 'ar' ? 'فرح' : 'Wedding',
        code: 'فرح',
        badgeClass: 'border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#F1D57A]',
      };
    case 'condolence':
      return {
        reason,
        emoji: '🤲',
        label: lang === 'ar' ? 'عزاء وفزعة' : 'Condolence / Aid',
        shortLabel: lang === 'ar' ? 'عزاء' : 'Condolence',
        code: 'عزاء',
        badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
      };
    case 'eid':
      return {
        reason,
        emoji: '🐑',
        label: lang === 'ar' ? 'أضاحي / مستلزمات عيد' : 'Eid / Sacrifice',
        shortLabel: lang === 'ar' ? 'عيد' : 'Eid',
        code: 'عيد',
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
      };
    case 'other':
    default:
      return {
        reason: 'other' as DisbursementReason,
        emoji: '📌',
        label: lang === 'ar' ? 'مساعدة / مصروف آخر' : 'Other Assistance',
        shortLabel: lang === 'ar' ? 'أخرى' : 'Other',
        code: 'أخرى',
        badgeClass: 'border-slate-400/35 bg-white/10 text-slate-200',
      };
  }
}

export function encodeDisbursementNote(
  reason: DisbursementReason,
  recipientName: string,
  extraNote?: string
): string {
  const code = getDisbursementReasonMeta(reason, 'ar').code;
  const suffix = extraNote?.trim() ? ` — ${extraNote.trim()}` : '';
  return `${DISBURSEMENT_PREFIX}${code}] سُلِّم إلى: ${recipientName}${suffix}`.slice(0, 240);
}

function decodeReasonFromNote(note: string): DisbursementReason {
  if (note.includes('[صرف:فرح]')) return 'wedding';
  if (note.includes('[صرف:عزاء]')) return 'condolence';
  if (note.includes('[صرف:عيد]')) return 'eid';
  return 'other';
}

export function getMergedDisbursements(group: GroupData): FundDisbursement[] {
  const map = new Map<string, FundDisbursement>();
  for (const d of group.disbursements || []) {
    map.set(d.id, d);
  }
  for (const r of group.receipts || []) {
    if (r.method !== 'payout' || r.status !== 'confirmed') continue;
    const note = r.note || '';
    if (!note.startsWith(DISBURSEMENT_PREFIX)) continue;
    const disId = r.id.startsWith('rec-dis-') ? r.id.replace('rec-dis-', 'dis-') : r.id;
    if (map.has(disId)) continue;
    const cleanNoteParts = note.replace(/^\[صرف:[^\]]+\]\s*/, '').split(' — ');
    const extra = cleanNoteParts.length > 1 ? cleanNoteParts.slice(1).join(' — ').trim() : undefined;
    map.set(disId, {
      id: disId,
      groupId: group.id,
      recipientName: r.memberName,
      reason: decodeReasonFromNote(note),
      amount: Math.abs(r.amount),
      note: extra || undefined,
      recordedBy: group.adminName || 'الأمين',
      createdAt: r.confirmedAt || r.createdAt,
    });
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function computeFundTotals(group: GroupData) {
  const collected = group.receipts
    .filter((r) => r.status === 'confirmed' && r.method !== 'payout')
    .reduce((acc, r) => acc + r.amount, 0);
  const disbursements = getMergedDisbursements(group);
  const disbursed = isSolidarityFund(group)
    ? disbursements.reduce((acc, d) => acc + Math.max(0, d.amount), 0)
    : 0;
  const netBalance = isSolidarityFund(group) ? collected - disbursed : collected;
  const totalShares = group.members.reduce((acc, m) => acc + m.shareType, 0);
  const targetPool = totalShares * group.shareAmount;
  const remaining = Math.max(0, targetPool - collected);
  return { collected, disbursed, netBalance, targetPool, totalShares, remaining, disbursements };
}
