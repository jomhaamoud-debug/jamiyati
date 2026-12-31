import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AuditLogAction,
  AuditLogEntry,
  ChatMessage,
  ContributionMode,
  GroupData,
  GroupMember,
  GroupType,
  LiveDrawState,
  PaymentReceipt,
  SanctionRecord,
  SanctionType,
  ShareType,
  ViolationReport,
} from '../types';
import { sanitizePlainText } from '../utils/security';
import { normalizeLibyanPhone } from '../utils/storage';
import { getMergedDisbursements } from '../utils/groupTypes';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './config';

export const DEVELOPER_VERIFIED_EMAIL = 'jummhaamoudshraqi@gmail.com';

export function isDeveloperCloudUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === DEVELOPER_VERIFIED_EMAIL
  );
}

function safeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

function safeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
}

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function sanitizeLiveDrawForCloud(ld: LiveDrawState | null | undefined): LiveDrawState | null {
  if (!ld || !ld.drawId || !ld.winnerId || !Array.isArray(ld.eligibleIds) || ld.eligibleIds.length === 0) {
    return null;
  }
  return {
    drawId: safeId(ld.drawId).slice(0, 64),
    status: ld.status === 'winner' ? 'winner' : 'spinning',
    startedAt: Math.max(1, Math.round(Number(ld.startedAt) || Date.now())),
    durationMs: Math.min(15000, Math.max(1000, Math.round(Number(ld.durationMs) || 5200))),
    winnerId: safeId(ld.winnerId).slice(0, 128),
    winnerName: sanitizePlainText(ld.winnerName, 80) || 'عضو',
    winnerMonthLabelAr: sanitizePlainText(ld.winnerMonthLabelAr, 60) || 'الشهر الحالي',
    winnerMonthLabelEn: sanitizePlainText(ld.winnerMonthLabelEn, 60) || 'Current Month',
    eligibleIds: ld.eligibleIds.slice(0, 50).map((id) => safeId(String(id)).slice(0, 128)),
    targetTurnOrder: Math.min(100, Math.max(1, Math.round(Number(ld.targetTurnOrder) || 1))),
  };
}

function parseLiveDrawFromCloud(raw: unknown): LiveDrawState | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.drawId !== 'string' || typeof d.winnerId !== 'string' || !Array.isArray(d.eligibleIds)) {
    return null;
  }
  return {
    drawId: d.drawId,
    status: d.status === 'winner' ? 'winner' : 'spinning',
    startedAt: Number(d.startedAt) || Date.now(),
    durationMs: Number(d.durationMs) || 5200,
    winnerId: d.winnerId,
    winnerName: String(d.winnerName || ''),
    winnerMonthLabelAr: String(d.winnerMonthLabelAr || ''),
    winnerMonthLabelEn: String(d.winnerMonthLabelEn || ''),
    eligibleIds: d.eligibleIds.map((x) => String(x)).slice(0, 50),
    targetTurnOrder: Number(d.targetTurnOrder) || 1,
  };
}

export async function updateCloudLiveDraw(
  groupId: string,
  payload: { nextDrawAt?: number | null; liveDraw?: LiveDrawState | null }
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const gid = safeId(groupId);
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if ('nextDrawAt' in payload) {
    updates.nextDrawAt =
      typeof payload.nextDrawAt === 'number' && payload.nextDrawAt > 0
        ? Math.round(payload.nextDrawAt)
        : null;
  }
  if ('liveDraw' in payload) {
    updates.liveDraw = sanitizeLiveDrawForCloud(payload.liveDraw);
  }
  try {
    await updateDoc(doc(db, 'groups', gid), updates);
  } catch {
    // Non-fatal if group is local-only or offline
  }
}

export async function commitCloudLiveDrawWinner(
  groupId: string,
  orderedMembers: GroupMember[],
  winnerId: string,
  currentMonthIndex: number,
  finalizedDraw: LiveDrawState,
  announce: ChatMessage
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const gid = safeId(groupId);
  const safeWinnerId = safeId(winnerId);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'groups', gid), {
      nextDrawAt: null,
      liveDraw: sanitizeLiveDrawForCloud(finalizedDraw),
      currentMonthIndex: Math.max(1, Math.min(120, Math.round(currentMonthIndex) || 1)),
      updatedAt: serverTimestamp(),
    });
    for (const m of orderedMembers.slice(0, 50)) {
      const mid = safeId(m.id);
      batch.update(doc(db, 'groups', gid, 'members', mid), {
        turnOrder: Math.max(1, Math.min(100, Math.round(m.turnOrder) || 1)),
        ...(mid === safeWinnerId ? { hasReceivedPayout: true } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    const msgId = safeId(announce.id);
    batch.set(doc(db, 'groups', gid, 'messages', msgId), {
      senderId: user.uid,
      senderName: sanitizePlainText(announce.senderName, 80) || 'أمين الجمعية',
      senderIsAdmin: true,
      type: 'announcement',
      text: sanitizePlainText(announce.text || '', 1000) || '.',
      pinned: true,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Non-fatal if group is local-only or offline
  }
}

export async function appendCloudAuditLog(
  groupId: string,
  entry: AuditLogEntry
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const gid = safeId(groupId);
  const lid = safeId(entry.id);
  const validActions: Set<AuditLogAction> = new Set([
    'confirm_payment',
    'reject_receipt',
    'adjust_amount',
    'record_cash',
    'confirm_payout',
    'swap_turn',
    'replace_member',
    'salary_excuse',
    'grace_period',
    'region_agent',
    'live_draw',
    'new_cycle',
    'add_member',
  ]);
  const action: AuditLogAction = validActions.has(entry.action) ? entry.action : 'confirm_payment';
  try {
    await setDoc(doc(db, 'groups', gid, 'auditLogs', lid), {
      actorUid: user.uid,
      actorName: sanitizePlainText(entry.actorName, 80) || 'أمين الجمعية',
      action,
      summaryAr: sanitizePlainText(entry.summaryAr, 320) || 'تعديل إداري',
      summaryEn: sanitizePlainText(entry.summaryEn, 320) || 'Admin update',
      ...(typeof entry.amount === 'number' && Number.isFinite(entry.amount)
        ? { amount: Math.max(-9_999_999, Math.min(9_999_999, entry.amount)) }
        : {}),
      ...(entry.targetMemberName
        ? { targetMemberName: sanitizePlainText(entry.targetMemberName, 80) }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if group is local-only or offline
  }
}

import { signInWithRedirect, getRedirectResult } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';

export async function signInWithGoogleCloud(displayNameHint?: string, phoneHint?: string): Promise<User> {
  if (Capacitor.isNativePlatform()) {
    const redirectRes = await getRedirectResult(auth).catch(() => null);
    if (!redirectRes || !redirectRes.user) {
      await signInWithRedirect(auth, googleProvider);
      return new Promise(() => {});
    }
    const user = redirectRes.user;
    if (!user.emailVerified) {
      throw new Error('EMAIL_NOT_VERIFIED');
    }
    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      const safeName = sanitizePlainText(displayNameHint || user.displayName || 'عضو جمعيّتي', 80) || 'Member';
      const safePhone = phoneHint ? normalizeLibyanPhone(phoneHint).slice(0, 20) : '';
      const safeEmail = (user.email || '').slice(0, 160);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: safeName,
          email: safeEmail,
          ...(safePhone ? { phone: safePhone } : {}),
          role: 'member',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: safeName,
          ...(safePhone ? { phone: safePhone } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
    return user;
  }

  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  if (!user.emailVerified) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const safeName = sanitizePlainText(displayNameHint || user.displayName || 'عضو جمعيّتي', 80) || 'Member';
    const safePhone = phoneHint ? normalizeLibyanPhone(phoneHint).slice(0, 20) : '';
    const safeEmail = (user.email || '').slice(0, 160);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: safeName,
        email: safeEmail,
        ...(safePhone ? { phone: safePhone } : {}),
        role: 'member',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: safeName,
        ...(safePhone ? { phone: safePhone } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
  return user;
}

export async function signOutGoogleCloud(): Promise<void> {
  await signOut(auth);
}

export async function pushGroupToCloud(group: GroupData, user: User): Promise<{ ok: boolean; error?: string }> {
  if (!user.emailVerified) {
    return { ok: false, error: 'Email not verified' };
  }
  const gid = safeId(group.id);
  const code = safeInviteCode(group.inviteCode);
  if (code.length < 4) {
    return { ok: false, error: 'Invalid invite code' };
  }

  const groupRef = doc(db, 'groups', gid);
  try {
    const existingSnap = await getDoc(groupRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(groupRef, {
        ownerId: user.uid,
        name: sanitizePlainText(group.name, 100) || 'جمعية',
        adminName: sanitizePlainText(group.adminName || user.displayName || 'أمين الجمعية', 80) || 'Admin',
        adminPhone: normalizeLibyanPhone(group.adminPhone || '').slice(0, 20),
        inviteCode: code,
        shareAmount: Math.max(1, Math.min(1_000_000, Number(group.shareAmount) || 500)),
        dueDayOfMonth: Math.max(1, Math.min(28, Number(group.graceEndDay ?? group.dueDayOfMonth) || 10)),
        graceStartDay: Math.max(1, Math.min(28, Number(group.graceStartDay) || 1)),
        graceEndDay: Math.max(1, Math.min(28, Number(group.graceEndDay ?? group.dueDayOfMonth) || 10)),
        nextDrawAt: typeof group.nextDrawAt === 'number' && group.nextDrawAt > 0 ? Math.round(group.nextDrawAt) : null,
        liveDraw: sanitizeLiveDrawForCloud(group.liveDraw),
        cycleLabelAr: sanitizePlainText(group.cycleLabelAr, 80) || 'الدورة الأولى',
        cycleLabelEn: sanitizePlainText(group.cycleLabelEn, 80) || 'Cycle 1',
        currentMonthIndex: Math.max(1, Math.min(120, Number(group.currentMonthIndex) || 1)),
        groupType:
          group.groupType === 'eid' ||
          group.groupType === 'weddings' ||
          group.groupType === 'condolence'
            ? group.groupType
            : 'rotating',
        contributionMode: group.contributionMode === 'open' ? 'open' : 'fixed',
        memberUids: [user.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const codeRef = doc(db, 'inviteCodes', code);
      batch.set(codeRef, {
        groupId: gid,
        ownerId: user.uid,
        active: true,
        createdAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data();
      if (existingData.ownerId === user.uid || isDeveloperCloudUser(user)) {
        batch.update(groupRef, {
          name: sanitizePlainText(group.name, 100) || 'جمعية',
          adminName: sanitizePlainText(group.adminName || user.displayName || 'أمين الجمعية', 80) || 'Admin',
          adminPhone: normalizeLibyanPhone(group.adminPhone || '').slice(0, 20),
          shareAmount: Math.max(1, Math.min(1_000_000, Number(group.shareAmount) || 500)),
          dueDayOfMonth: Math.max(1, Math.min(28, Number(group.graceEndDay ?? group.dueDayOfMonth) || 10)),
          graceStartDay: Math.max(1, Math.min(28, Number(group.graceStartDay) || 1)),
          graceEndDay: Math.max(1, Math.min(28, Number(group.graceEndDay ?? group.dueDayOfMonth) || 10)),
          nextDrawAt: typeof group.nextDrawAt === 'number' && group.nextDrawAt > 0 ? Math.round(group.nextDrawAt) : null,
          liveDraw: sanitizeLiveDrawForCloud(group.liveDraw),
          cycleLabelAr: sanitizePlainText(group.cycleLabelAr, 80) || 'الدورة الأولى',
          cycleLabelEn: sanitizePlainText(group.cycleLabelEn, 80) || 'Cycle 1',
          currentMonthIndex: Math.max(1, Math.min(120, Number(group.currentMonthIndex) || 1)),
          groupType:
            group.groupType === 'eid' ||
            group.groupType === 'weddings' ||
            group.groupType === 'condolence'
              ? group.groupType
              : 'rotating',
          contributionMode: group.contributionMode === 'open' ? 'open' : 'fixed',
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Sync up to 50 members
    const canWriteAll =
      !existingSnap.exists() ||
      existingSnap.data().ownerId === user.uid ||
      isDeveloperCloudUser(user);

    if (canWriteAll) {
      for (const m of group.members.slice(0, 50)) {
        const mid = safeId(m.id);
        const memRef = doc(db, 'groups', gid, 'members', mid);
        batch.set(memRef, {
          memberId: mid,
          userId: m.isCurrentUser ? user.uid : safeId(m.id),
          name: sanitizePlainText(m.name, 80) || 'عضو',
          phone: m.noPhone ? '' : normalizeLibyanPhone(m.phone || '').slice(0, 20),
          ...(m.region ? { region: sanitizePlainText(m.region, 40) } : {}),
          isRegionAgent: Boolean(m.isRegionAgent),
          noPhone: Boolean(m.noPhone),
          shareType: m.shareType === 0.5 || m.shareType === 2 ? m.shareType : 1,
          turnOrder: Math.max(1, Math.min(100, Number(m.turnOrder) || 1)),
          payoutMonthLabelAr: sanitizePlainText(m.payoutMonthLabelAr, 40) || 'الشهر 1',
          payoutMonthLabelEn: sanitizePlainText(m.payoutMonthLabelEn, 40) || 'Month 1',
          paymentStatus:
            m.paymentStatus === 'confirmed' ||
            m.paymentStatus === 'pending' ||
            m.paymentStatus === 'excused_salary'
              ? m.paymentStatus
              : 'unpaid',
          hasReceivedPayout: Boolean(m.hasReceivedPayout),
          receivedPreviously: Boolean(m.receivedPreviously),
          commitmentRate: Math.max(0, Math.min(100, Number(m.commitmentRate) || 0)),
          paidTotal: Math.max(0, Math.min(100_000_000, Number(m.paidTotal) || 0)),
          ...(typeof m.currentMonthPaid === 'number'
            ? { currentMonthPaid: Math.max(0, Math.min(10_000_000, m.currentMonthPaid)) }
            : {}),
          ...(m.salaryExcuseStatus ? { salaryExcuseStatus: m.salaryExcuseStatus } : {}),
          ...(m.salaryExcuseNote
            ? { salaryExcuseNote: sanitizePlainText(m.salaryExcuseNote, 200) }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Sync recent receipt metadata only (NO base64 images)
      for (const r of group.receipts.slice(0, 60)) {
        const rid = safeId(r.id);
        const recRef = doc(db, 'groups', gid, 'receipts', rid);
        batch.set(recRef, {
          memberId: safeId(r.memberId),
          memberName: sanitizePlainText(r.memberName, 80) || 'عضو',
          ownerUid: user.uid,
          method: r.method,
          amount: Math.max(-9_999_999, Math.min(9_999_999, Number(r.amount) || 0)),
          status: r.status,
          ...(r.bankName ? { bankName: sanitizePlainText(r.bankName, 100) } : {}),
          ...(r.reference ? { reference: sanitizePlainText(r.reference, 80) } : {}),
          ...(r.note ? { note: sanitizePlainText(r.note, 240) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Sync recent text/announcement messages
      for (const msg of group.messages.filter((x) => (x.type === 'text' || x.type === 'announcement') && x.text?.trim()).slice(-50)) {
        const msgid = safeId(msg.id);
        const msgRef = doc(db, 'groups', gid, 'messages', msgid);
        batch.set(msgRef, {
          senderId: user.uid,
          senderName: sanitizePlainText(msg.senderName, 80) || 'عضو',
          senderIsAdmin: Boolean(msg.senderIsAdmin),
          type: msg.type === 'announcement' ? 'announcement' : 'text',
          text: sanitizePlainText(msg.text || '', 1000) || '.',
          pinned: Boolean(msg.pinned),
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${gid}`);
  }
}

export async function joinCloudGroupByInviteCode(
  rawCode: string,
  user: User,
  memberInput: { name: string; phone: string; shareType: ShareType; region?: string }
): Promise<{ ok: true; groupId: string } | { ok: false; error: string }> {
  const code = safeInviteCode(rawCode);
  if (code.length < 4) {
    return { ok: false, error: 'INVALID_CODE' };
  }
  try {
    const codeSnap = await getDoc(doc(db, 'inviteCodes', code));
    if (!codeSnap.exists() || !codeSnap.data().active) {
      return { ok: false, error: 'CODE_NOT_FOUND' };
    }
    const groupId = String(codeSnap.data().groupId || '');
    if (!groupId) {
      return { ok: false, error: 'CODE_NOT_FOUND' };
    }
    const groupRef = doc(db, 'groups', groupId);
    await updateDoc(groupRef, {
      memberUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });

    const membersSnap = await getDocs(query(collection(db, 'groups', groupId, 'members'), limit(50)));
    const nextOrder = membersSnap.size + 1;
    const memberRef = doc(db, 'groups', groupId, 'members', safeId(user.uid));
    await setDoc(memberRef, {
      memberId: safeId(user.uid),
      userId: user.uid,
      name: sanitizePlainText(memberInput.name || user.displayName || 'عضو جديد', 80) || 'Member',
      phone: normalizeLibyanPhone(memberInput.phone).slice(0, 20),
      ...(memberInput.region ? { region: sanitizePlainText(memberInput.region, 40) } : {}),
      isRegionAgent: false,
      noPhone: false,
      shareType: memberInput.shareType,
      turnOrder: nextOrder,
      payoutMonthLabelAr: `الشهر ${nextOrder}`,
      payoutMonthLabelEn: `Month ${nextOrder}`,
      paymentStatus: 'unpaid',
      hasReceivedPayout: false,
      receivedPreviously: false,
      commitmentRate: 100,
      paidTotal: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { ok: true, groupId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inviteCodes/${code}`);
  }
}

export function subscribeMyCloudGroups(
  user: User,
  currentPhone: string,
  onLoaded: (groups: GroupData[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'groups';
  const q = query(
    collection(db, path),
    where('memberUids', 'array-contains', user.uid),
    limit(20)
  );
  const normViewer = normalizeLibyanPhone(currentPhone);

  return onSnapshot(
    q,
    async (snap) => {
      try {
        const hydrated: GroupData[] = [];
        for (const d of snap.docs) {
          const data = d.data();
          const gid = d.id;
          const [memSnap, recSnap, msgSnap, auditSnap] = await Promise.all([
            getDocs(query(collection(db, 'groups', gid, 'members'), limit(50))),
            getDocs(query(collection(db, 'groups', gid, 'receipts'), limit(100))),
            getDocs(query(collection(db, 'groups', gid, 'messages'), limit(100))),
            getDocs(query(collection(db, 'groups', gid, 'auditLogs'), limit(100))),
          ]);

          const members: GroupMember[] = memSnap.docs.map((md) => {
            const m = md.data();
            const mPhone = typeof m.phone === 'string' ? m.phone : '';
            return {
              id: md.id,
              name: String(m.name || ''),
              phone: mPhone,
              region: typeof m.region === 'string' ? m.region : undefined,
              isRegionAgent: Boolean(m.isRegionAgent),
              noPhone: Boolean(m.noPhone),
              shareType: m.shareType === 0.5 || m.shareType === 2 ? m.shareType : 1,
              turnOrder: Number(m.turnOrder) || 1,
              payoutMonthLabelAr: String(m.payoutMonthLabelAr || 'الشهر 1'),
              payoutMonthLabelEn: String(m.payoutMonthLabelEn || 'Month 1'),
              paymentStatus:
                m.paymentStatus === 'confirmed' ||
                m.paymentStatus === 'pending' ||
                m.paymentStatus === 'excused_salary'
                  ? m.paymentStatus
                  : 'unpaid',
              hasReceivedPayout: Boolean(m.hasReceivedPayout),
              receivedPreviously: Boolean(m.receivedPreviously),
              commitmentRate: Number(m.commitmentRate) || 100,
              paidTotal: Number(m.paidTotal) || 0,
              currentMonthPaid:
                typeof m.currentMonthPaid === 'number' ? m.currentMonthPaid : undefined,
              salaryExcuseStatus:
                m.salaryExcuseStatus === 'requested' ||
                m.salaryExcuseStatus === 'approved' ||
                m.salaryExcuseStatus === 'rejected'
                  ? m.salaryExcuseStatus
                  : 'none',
              salaryExcuseNote:
                typeof m.salaryExcuseNote === 'string' ? m.salaryExcuseNote : undefined,
              isCurrentUser:
                m.userId === user.uid ||
                (Boolean(normViewer) && normalizeLibyanPhone(mPhone) === normViewer),
              pledgeAccepted: true,
            };
          });

          const receipts: PaymentReceipt[] = recSnap.docs.map((rd) => {
            const r = rd.data();
            return {
              id: rd.id,
              groupId: gid,
              memberId: String(r.memberId || ''),
              memberName: String(r.memberName || ''),
              method:
                r.method === 'cash' || r.method === 'adjustment' || r.method === 'payout'
                  ? r.method
                  : 'transfer',
              amount: Number(r.amount) || 0,
              status:
                r.status === 'confirmed' || r.status === 'rejected' ? r.status : 'pending',
              bankName: typeof r.bankName === 'string' ? r.bankName : undefined,
              reference: typeof r.reference === 'string' ? r.reference : undefined,
              note: typeof r.note === 'string' ? r.note : undefined,
              createdAt: tsToIso(r.createdAt),
            };
          });

          const messages: ChatMessage[] = msgSnap.docs
            .map((msd) => {
              const ms = msd.data();
              return {
                id: msd.id,
                groupId: gid,
                senderId: String(ms.senderId || ''),
                senderName: String(ms.senderName || ''),
                senderIsAdmin: Boolean(ms.senderIsAdmin),
                type: ms.type === 'announcement' ? ('announcement' as const) : ('text' as const),
                text: String(ms.text || ''),
                pinned: Boolean(ms.pinned),
                createdAt: tsToIso(ms.createdAt),
              };
            })
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

          const auditLogs: AuditLogEntry[] = auditSnap.docs
            .map((ad) => {
              const a = ad.data();
              return {
                id: ad.id,
                groupId: gid,
                action: (a.action || 'confirm_payment') as AuditLogAction,
                actorName: String(a.actorName || ''),
                summaryAr: String(a.summaryAr || ''),
                summaryEn: String(a.summaryEn || ''),
                amount: typeof a.amount === 'number' ? a.amount : undefined,
                targetMemberName:
                  typeof a.targetMemberName === 'string' ? a.targetMemberName : undefined,
                createdAt: tsToIso(a.createdAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

          const hydratedGroupType: GroupType =
            data.groupType === 'eid' ||
            data.groupType === 'weddings' ||
            data.groupType === 'condolence'
              ? data.groupType
              : 'rotating';
          const hydratedContributionMode: ContributionMode =
            data.contributionMode === 'open' ? 'open' : 'fixed';

          const baseGroup: GroupData = {
            id: gid,
            name: String(data.name || ''),
            inviteCode: String(data.inviteCode || ''),
            adminId: String(data.ownerId || ''),
            adminName: String(data.adminName || ''),
            adminPhone: String(data.adminPhone || ''),
            shareAmount: Number(data.shareAmount) || 500,
            dueDayOfMonth: Number(data.dueDayOfMonth) || 10,
            graceStartDay:
              typeof data.graceStartDay === 'number' ? data.graceStartDay : 1,
            graceEndDay:
              typeof data.graceEndDay === 'number'
                ? data.graceEndDay
                : Number(data.dueDayOfMonth) || 10,
            nextDrawAt:
              typeof data.nextDrawAt === 'number' && data.nextDrawAt > 0
                ? data.nextDrawAt
                : null,
            liveDraw: parseLiveDrawFromCloud(data.liveDraw),
            cycleLabelAr: String(data.cycleLabelAr || 'الدورة الأولى'),
            cycleLabelEn: String(data.cycleLabelEn || 'Cycle 1'),
            currentMonthIndex: Number(data.currentMonthIndex) || 1,
            groupType: hydratedGroupType,
            contributionMode: hydratedContributionMode,
            members,
            receipts,
            messages,
            trash: [],
            archivedCycles: [],
            auditLogs,
            createdAt: tsToIso(data.createdAt),
          };
          baseGroup.disbursements = getMergedDisbursements(baseGroup);
          hydrated.push(baseGroup);
        }
        onLoaded(hydrated);
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/* ---------------- Developer Moderation & Sanctions ---------------- */

function safePhoneKey(raw: string): string {
  const digits = normalizeLibyanPhone(raw).replace(/\D/g, '').slice(0, 15);
  return digits.length >= 7 ? digits : '';
}

function parseSanctionDoc(id: string, data: Record<string, unknown>): SanctionRecord {
  const rawType = data.type;
  const type: SanctionType =
    rawType === 'banned' || rawType === 'suspended' ? rawType : 'warning';
  const expiresAt = typeof data.expiresAt === 'number' && Number.isFinite(data.expiresAt)
    ? data.expiresAt
    : null;
  return {
    phone: typeof data.phone === 'string' && data.phone ? data.phone : id,
    userName: typeof data.userName === 'string' ? data.userName : undefined,
    type,
    reason: typeof data.reason === 'string' ? data.reason : '',
    expiresAt,
    issuedAt: tsToIso(data.issuedAt),
    issuedBy: DEVELOPER_VERIFIED_EMAIL,
  };
}

export async function submitCloudViolationReport(
  user: User,
  payload: {
    reporterName: string;
    reporterPhone?: string;
    targetName?: string;
    targetPhone?: string;
    groupName?: string;
    reason: string;
  }
): Promise<{ ok: boolean; id?: string }> {
  if (!user.emailVerified) return { ok: false };
  const cleanReason = sanitizePlainText(payload.reason, 500);
  if (!cleanReason) return { ok: false };
  const reportId = safeId(`rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  const reporterName = sanitizePlainText(payload.reporterName || user.displayName || 'مستخدم', 80) || 'Member';
  const reporterPhone = payload.reporterPhone ? normalizeLibyanPhone(payload.reporterPhone).slice(0, 20) : '';
  const targetName = payload.targetName ? sanitizePlainText(payload.targetName, 80) : '';
  const targetPhone = payload.targetPhone ? normalizeLibyanPhone(payload.targetPhone).slice(0, 20) : '';
  const groupName = payload.groupName ? sanitizePlainText(payload.groupName, 100) : '';

  try {
    await setDoc(doc(db, 'violationReports', reportId), {
      reporterUid: user.uid,
      reporterName,
      ...(reporterPhone ? { reporterPhone } : {}),
      ...(targetName ? { targetName } : {}),
      ...(targetPhone ? { targetPhone } : {}),
      ...(groupName ? { groupName } : {}),
      reason: cleanReason,
      status: 'open',
      createdAt: serverTimestamp(),
    });
    return { ok: true, id: reportId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `violationReports/${reportId}`);
  }
}

export async function fetchCloudViolationReports(adminUser: User): Promise<ViolationReport[]> {
  if (!isDeveloperCloudUser(adminUser)) return [];
  try {
    const snap = await getDocs(query(collection(db, 'violationReports'), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const status: ViolationReport['status'] =
          data.status === 'resolved' || data.status === 'dismissed' ? data.status : 'open';
        return {
          id: d.id,
          reporterName: String(data.reporterName || ''),
          reporterPhone: typeof data.reporterPhone === 'string' ? data.reporterPhone : '',
          targetName: typeof data.targetName === 'string' ? data.targetName : undefined,
          targetPhone: typeof data.targetPhone === 'string' ? data.targetPhone : undefined,
          groupName: typeof data.groupName === 'string' ? data.groupName : undefined,
          reason: String(data.reason || ''),
          status,
          createdAt: tsToIso(data.createdAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'violationReports');
  }
}

export async function updateCloudViolationReportStatus(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<void> {
  const rid = safeId(reportId);
  try {
    await updateDoc(doc(db, 'violationReports', rid), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `violationReports/${rid}`);
  }
}

export async function upsertCloudSanction(sanction: SanctionRecord): Promise<void> {
  const phoneKey = safePhoneKey(sanction.phone);
  if (!phoneKey) return;
  const ref = doc(db, 'sanctions', phoneKey);
  const cleanName = sanction.userName ? sanitizePlainText(sanction.userName, 80) : '';
  const cleanReason = sanitizePlainText(sanction.reason, 300) || 'مخالفة شروط الاستخدام';
  const expiresAt =
    sanction.type === 'suspended' && typeof sanction.expiresAt === 'number'
      ? sanction.expiresAt
      : null;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...(cleanName ? { userName: cleanName } : {}),
        type: sanction.type,
        reason: cleanReason,
        expiresAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        phone: phoneKey,
        ...(cleanName ? { userName: cleanName } : {}),
        type: sanction.type,
        reason: cleanReason,
        expiresAt,
        issuedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sanctions/${phoneKey}`);
  }
}

export async function deleteCloudSanction(phone: string): Promise<void> {
  const phoneKey = safePhoneKey(phone);
  if (!phoneKey) return;
  try {
    await deleteDoc(doc(db, 'sanctions', phoneKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sanctions/${phoneKey}`);
  }
}

export async function fetchCloudSanctions(adminUser: User): Promise<SanctionRecord[]> {
  if (!isDeveloperCloudUser(adminUser)) return [];
  try {
    const snap = await getDocs(query(collection(db, 'sanctions'), limit(100)));
    return snap.docs
      .map((d) => parseSanctionDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sanctions');
  }
}

export async function checkUserCloudSanction(phone: string): Promise<SanctionRecord | null> {
  const phoneKey = safePhoneKey(phone);
  if (!phoneKey || !auth.currentUser || !auth.currentUser.emailVerified) return null;
  try {
    const snap = await getDoc(doc(db, 'sanctions', phoneKey));
    if (!snap.exists()) return null;
    return parseSanctionDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

