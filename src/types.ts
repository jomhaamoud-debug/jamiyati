export type Language = 'ar' | 'en';

export type TabKey = 'home' | 'rotation' | 'chat' | 'upgrade' | 'profile';

export type HomeSubView = 'overview' | 'receipts';

export type PaymentStatus = 'unpaid' | 'pending' | 'confirmed' | 'excused_salary';

export type SalaryExcuseStatus = 'none' | 'requested' | 'approved' | 'rejected';

export type ShareType = 0.5 | 1 | 2;

export type PlanTier = 'free' | 'trial48' | 'pro';

export type DisplayScale = 100 | 110 | 120;

export type GroupType = 'rotating' | 'eid' | 'weddings' | 'condolence';

export type ContributionMode = 'fixed' | 'open';

export type DisbursementReason = 'wedding' | 'condolence' | 'eid' | 'other';

export interface FundDisbursement {
  id: string;
  groupId: string;
  recipientName: string;
  reason: DisbursementReason;
  amount: number;
  note?: string;
  recordedBy: string;
  createdAt: string; // ISO timestamp
}

export const REGION_PRESETS = ['غات', 'العوينات', 'تهالة', 'البركت'] as const;

export interface UserSession {
  id: string;
  name: string;
  phone: string; // Stored without leading +218 or normalized digits
  joinedAt: string;
  disclaimerAccepted: boolean;
  isAdminView: boolean; // Toggleable in Profile/Group so evaluator can test admin & member rights
}

export interface GuarantorInfo {
  name: string;
  phone: string;
}

export interface GroupMember {
  id: string;
  name: string;
  phone: string;
  shareType: ShareType;
  turnOrder: number; // 1-indexed month order
  payoutMonthLabelAr: string;
  payoutMonthLabelEn: string;
  paymentStatus: PaymentStatus;
  hasReceivedPayout: boolean;
  receivedPreviously?: boolean;
  receivedAt?: string;
  commitmentRate: number; // 0-100
  paidTotal: number;
  currentMonthPaid?: number; // Accumulated confirmed payments for current month (supports split payments)
  salaryExcuseStatus?: SalaryExcuseStatus;
  salaryExcuseNote?: string;
  salaryExcuseRequestedAt?: string;
  guarantor?: GuarantorInfo;
  isCurrentUser?: boolean;
  pledgeAccepted?: boolean;
  replacedHistory?: string[]; // Audit trail when member is replaced
  noPhone?: boolean; // Member managed directly by admin without a phone
  region?: string; // Optional city/region (e.g., غات، العوينات، تهالة، البركت)
  isRegionAgent?: boolean; // Designated regional cash collection delegate (مندوب منطقة)
  payoutReceiptImage?: {
    v: 1;
    iv: string;
    ct: string;
    mac: string;
    mimeType: string;
    ownerPhoneHash: string;
  };
  hasPayoutReceiptImage?: boolean;
  payoutReceiptNote?: string;
  payoutReceiptDate?: string;
  payoutReceiptAmount?: number;
  payoutGrossAmount?: number;
  payoutAppFeeDeducted?: number;
}

export interface NotebookExtractedEntry {
  id: string;
  name: string;
  shareCount: ShareType;
  paidAmount: number;
  dueAmount: number;
  hasReceivedPayout: boolean;
  note?: string;
}

export interface DraftMemberItem {
  id: string;
  name: string;
  shareCount: ShareType;
  receivedPreviously: boolean;
  paidAmount?: number;
  dueAmount?: number;
}

export interface PaymentReceipt {
  id: string;
  groupId: string;
  memberId: string;
  memberName: string;
  ownerPhone?: string; // Normalized Libyan phone of the receipt owner for strict access control
  method: 'transfer' | 'cash' | 'adjustment' | 'payout';
  amount: number;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
  confirmedAt?: string;
  reference?: string;
  bankName?: string;
  receiptDate?: string;
  imageDataUrl?: string; // In-memory only (stripped before localStorage save)
  encryptedImage?: {
    v: 1;
    iv: string;
    ct: string;
    mac: string;
    mimeType: string;
    ownerPhoneHash: string;
  };
  hasPrivateImage?: boolean;
  note?: string;
  cashReceiverName?: string; // Mandatory recipient name for cash payments (admin or regional agent)
  ocrSummary?: string;
  adjustmentOfId?: string;
  grossAmount?: number;
  appFeeDeducted?: number;
  netPayoutAmount?: number;
}

export interface ChatPollOption {
  id: string;
  label: string;
  voterIds: string[];
}

export interface ChatPoll {
  question: string;
  options: ChatPollOption[];
  closed?: boolean;
}

export interface ChatMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderIsAdmin?: boolean;
  type: 'text' | 'voice' | 'announcement' | 'poll';
  text?: string;
  voiceDataUrl?: string;
  voiceDurationSec?: number;
  poll?: ChatPoll;
  createdAt: string;
  pinned?: boolean;
  autoPinned?: boolean;
  offlinePending?: boolean;
}

export interface DeletedMessageEntry {
  message: ChatMessage;
  deletedAt: number; // Unix ms timestamp (24h retention for admin)
}

export interface ArchivedCycleMemberSnapshot {
  name: string;
  region?: string;
  shareType: ShareType;
  paidTotal: number;
  hasReceivedPayout: boolean;
  commitmentRate: number;
  noPhone?: boolean;
  isRegionAgent?: boolean;
}

export interface ArchivedCycle {
  id: string;
  cycleLabelAr: string;
  cycleLabelEn: string;
  closedAt: string;
  shareAmount: number;
  totalShares: number;
  targetPool: number;
  collectedTotal: number;
  membersCount: number;
  membersSnapshot: ArchivedCycleMemberSnapshot[];
}

export type AuditLogAction =
  | 'confirm_payment'
  | 'reject_receipt'
  | 'adjust_amount'
  | 'record_cash'
  | 'confirm_payout'
  | 'swap_turn'
  | 'replace_member'
  | 'salary_excuse'
  | 'grace_period'
  | 'region_agent'
  | 'live_draw'
  | 'new_cycle'
  | 'add_member'
  | 'disbursement';

export interface AuditLogEntry {
  id: string;
  groupId: string;
  action: AuditLogAction;
  actorName: string;
  actorPhone?: string;
  summaryAr: string;
  summaryEn: string;
  amount?: number;
  targetMemberName?: string;
  createdAt: string; // ISO timestamp with exact date & time
}

export interface LiveDrawState {
  drawId: string;
  status: 'spinning' | 'winner';
  startedAt: number; // Unix ms
  durationMs: number;
  winnerId: string;
  winnerName: string;
  winnerMonthLabelAr: string;
  winnerMonthLabelEn: string;
  eligibleIds: string[];
  targetTurnOrder: number;
}

export interface GroupData {
  id: string;
  name: string;
  inviteCode: string;
  adminId: string;
  adminName: string;
  adminPhone: string;
  shareAmount: number; // LYD per 1 full share per month
  dueDayOfMonth: number; // End of grace window (kept for compatibility)
  graceStartDay?: number; // Start day of monthly payment grace period (1-28)
  graceEndDay?: number; // End day of monthly payment grace period (1-28)
  nextDrawAt?: number | null; // Scheduled Unix ms for next live monthly draw
  liveDraw?: LiveDrawState | null; // Active/latest live draw synced across members
  cycleLabelAr: string;
  cycleLabelEn: string;
  currentMonthIndex: number;
  members: GroupMember[];
  receipts: PaymentReceipt[];
  messages: ChatMessage[];
  trash: DeletedMessageEntry[];
  archivedCycles?: ArchivedCycle[];
  auditLogs?: AuditLogEntry[];
  groupType?: GroupType;
  contributionMode?: ContributionMode;
  disbursements?: FundDisbursement[];
  firstMonthFeePaidByAdmin?: boolean;
  createdAt: string;
}

export interface FeaturePollItem {
  id: string;
  labelAr: string;
  labelEn: string;
  votes: number;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  phone: string;
  joinedAt: string;
  lastSeenAt: string;
  planTier: PlanTier;
}

export interface UpgradeRequestRecord {
  id: string;
  userName: string;
  userPhone: string;
  method: 'bank' | 'telecom' | 'binance' | 'trial48';
  amountLabel: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  smartCodeIssued?: string;
}

export interface AppSettings {
  language: Language;
  appLockEnabled: boolean;
  pinCode: string;
  webAuthnCredentialId?: string;
  planTier: PlanTier;
  trialExpiresAt?: number; // Unix ms for 48h instant trial
  starRating: number;
  votedFeatureId?: string;
  lastSyncedAt?: string;
  displayScaleEnabled?: boolean;
  displayScale?: DisplayScale;
}

export type SanctionType = 'warning' | 'suspended' | 'banned';

export interface SanctionRecord {
  phone: string; // Normalized Libyan phone (e.g., 912345678)
  userName?: string;
  type: SanctionType;
  reason: string;
  expiresAt?: number | null; // Unix ms for temporary suspension, null/undefined for permanent
  issuedAt: string;
  issuedBy: string;
}

export interface ViolationReport {
  id: string;
  reporterName: string;
  reporterPhone: string;
  targetName?: string;
  targetPhone?: string;
  groupName?: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface PersistedState {
  session: UserSession | null;
  groups: GroupData[];
  activeGroupId: string;
  featurePoll: FeaturePollItem[];
  customSuggestions: string[];
  registeredUsers?: RegisteredUserRecord[];
  upgradeRequests?: UpgradeRequestRecord[];
  sanctions?: SanctionRecord[];
  violationReports?: ViolationReport[];
  settings: AppSettings;
}

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'blessing' | 'undo';
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}
