import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = ['https://', 'xpnhbwebdrscxlrgav', '.supabase.co'].join('');
const SUPABASE_KEY = 'sb_publishable_KrW2CrU5yeb16fGWv1JOWA_1WQwPIq5';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function getAutoCloudUser() {
  let uid = localStorage.getItem('jamiyati_auto_uid');
  if (!uid) {
    uid = 'user_' + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
    localStorage.setItem('jamiyati_auto_uid', uid);
  }
  return {
    uid,
    email: `${uid}@jamiyati.app`,
    emailVerified: true,
    displayName: localStorage.getItem('jamiyati_user_name') || 'مستخدم جمعيتي',
    isAnonymous: false,
  };
}

export async function signInWithGoogleCloud(): Promise<any> {
  return getAutoCloudUser();
}

export async function signOutGoogleCloud(): Promise<void> {}

export function isDeveloperCloudUser(_user: any): boolean {
  try {
    return Object.keys(localStorage).some((k) => (localStorage.getItem(k) || '').includes('920825404'));
  } catch {
    return false;
  }
}

const syncedMsgIds = new Set<string>();
const syncedReceiptSig = new Map<string, string>();
const localDeletedIds = new Map<string, Set<string>>();

async function syncMessagesTable(code: string, messages: any[], deletedIds: Set<string>) {
  if (!code) return;
  const toUpsert = (messages || []).filter((m) => m && m.id && !deletedIds.has(m.id) && !syncedMsgIds.has(m.id));
  if (toUpsert.length > 0) {
    const rows = toUpsert.map((m) => ({
      id: String(m.id),
      invite_code: code,
      sender_id: String(m.senderId || ''),
      sender_name: String(m.senderName || ''),
      sender_phone: String(m.senderPhone || ''),
      message_data: m,
      created_at: m.createdAt || new Date().toISOString(),
    }));
    const { error } = await supabase.from('group_messages').upsert(rows, { onConflict: 'id' });
    if (!error) {
      toUpsert.forEach((m) => syncedMsgIds.add(String(m.id)));
    }
  }
  if (deletedIds.size > 0) {
    const idsArr = Array.from(deletedIds);
    await supabase.from('group_messages').delete().eq('invite_code', code).in('id', idsArr);
  }
}

async function syncReceiptsTable(code: string, receipts: any[]) {
  if (!code || !Array.isArray(receipts) || receipts.length === 0) return;
  const changed = receipts.filter((r) => {
    if (!r || !r.id) return false;
    const sig = `${r.status}:${r.confirmedAt || ''}:${r.amount || ''}`;
    return syncedReceiptSig.get(String(r.id)) !== sig;
  });
  if (changed.length === 0) return;
  const rows = changed.map((r) => ({
    id: String(r.id),
    invite_code: code,
    member_id: String(r.memberId || ''),
    status: String(r.status || 'pending'),
    receipt_data: r,
    created_at: r.createdAt || new Date().toISOString(),
  }));
  const { error } = await supabase.from('group_receipts').upsert(rows, { onConflict: 'id' });
  if (!error) {
    changed.forEach((r) => {
      syncedReceiptSig.set(String(r.id), `${r.status}:${r.confirmedAt || ''}:${r.amount || ''}`);
    });
  }
}

export async function pushGroupToCloud(group: any, _user?: any): Promise<{ ok: boolean }> {
  if (!group) return { ok: false };
  const rawCode = group.inviteCode || group.code || group.joinCode || group.groupCode || group.id;
  if (!rawCode) return { ok: false };
  const code = String(rawCode).trim().toUpperCase();

  const localDel = localDeletedIds.get(code) || new Set<string>();
  if (Array.isArray(group.deletedMessageIds)) {
    group.deletedMessageIds.forEach((id: string) => id && localDel.add(String(id)));
  }
  localDeletedIds.set(code, localDel);

  const { data: existing } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  let mergedGroup = { ...group, inviteCode: code };

  if (existing?.group_data) {
    const cloudData = existing.group_data;
    const deletedIds = new Set<string>([
      ...Array.from(localDel),
      ...(Array.isArray(cloudData.deletedMessageIds) ? cloudData.deletedMessageIds : []),
    ]);
    mergedGroup.deletedMessageIds = Array.from(deletedIds);

    const kickedIds = new Set<string>([
      ...(Array.isArray(group.kickedMemberIds) ? group.kickedMemberIds : []),
      ...(Array.isArray(cloudData.kickedMemberIds) ? cloudData.kickedMemberIds : []),
    ]);
    mergedGroup.kickedMemberIds = Array.from(kickedIds);

    const cloudMembers = Array.isArray(cloudData.members) ? cloudData.members : [];
    const localMembers = Array.isArray(group.members) ? group.members : [];
    const memberMap = new Map<string, any>();
    [...cloudMembers, ...localMembers].forEach((mem: any) => {
      if (!mem) return;
      const key = String(mem.phone || mem.id || '').replace(/\D/g, '').slice(-9) || mem.id;
      if (!key || kickedIds.has(mem.id) || kickedIds.has(key)) return;
      if (!memberMap.has(key)) {
        memberMap.set(key, mem);
      } else {
        memberMap.set(key, { ...memberMap.get(key), ...mem });
      }
    });
    mergedGroup.members = Array.from(memberMap.values());

    // حماية القرعة المباشرة من التصفير أثناء الدوران
    const localDraw = group.liveDraw;
    const cloudDraw = cloudData.liveDraw;
    if (cloudDraw && (!localDraw || (cloudDraw.startedAt || 0) > (localDraw.startedAt || 0))) {
      mergedGroup.liveDraw = cloudDraw;
    }

    const msgMap = new Map<string, any>();
    [...(cloudData.messages || []), ...(group.messages || [])].forEach((m: any) => {
      if (m && m.id && !deletedIds.has(String(m.id))) msgMap.set(String(m.id), m);
    });
    mergedGroup.messages = Array.from(msgMap.values()).sort(
      (a: any, b: any) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );

    const receiptMap = new Map<string, any>();
    [...(cloudData.receipts || []), ...(group.receipts || [])].forEach((r: any) => {
      if (r && r.id) {
        const prev = receiptMap.get(String(r.id));
        if (!prev || r.status !== 'pending') receiptMap.set(String(r.id), { ...prev, ...r });
      }
    });
    mergedGroup.receipts = Array.from(receiptMap.values());
  }

  await Promise.all([
    syncMessagesTable(code, mergedGroup.messages || [], new Set(mergedGroup.deletedMessageIds || [])),
    syncReceiptsTable(code, mergedGroup.receipts || []),
  ]);

  const { error } = await supabase.from('app_groups').upsert({
  invite_code: code,
  group_data: mergedGroup,
  updated_at: new Date().toISOString(),
});
if (error) {
  alert('خطأ رفع الجمعية: ' + error.message);
}
return { ok: !error };

}

export async function joinCloudGroupByInviteCode(
  inviteCode: string,
  memberPayload?: any,
  _user?: any
): Promise<{ ok: boolean; group?: any; reason?: string }> {
    const rawInput = String(inviteCode || '').trim().toUpperCase();
  const extracted = rawInput.match(/JM-?[A-Z0-9]{4,8}/)?.[0] || rawInput;
  const codeNoDash = extracted.replace(/[^A-Z0-9]/g, '');
  if (!codeNoDash) return { ok: false, reason: 'EMPTY_CODE' };
  const { data: allRows, error: fetchErr } = await supabase.from('app_groups').select('invite_code, group_data');
if (fetchErr) {
  alert('خطأ قراءة السحابة: ' + fetchErr.message);
}
  
  const found = (allRows || []).find((r: any) => {
    const g = r.group_data || {};
    const candidates = [r.invite_code, g.inviteCode, g.code, g.joinCode, g.groupCode]
      .map((v) => String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''))
      .filter(Boolean);
    return candidates.includes(codeNoDash);
  });

  if (!found?.group_data) {
        alert(`الكود المطلوب: ${codeNoDash} | عدد الجمعيات في السحابة: ${(allRows || []).length}`);
    
    return { ok: false, reason: 'NOT_FOUND' };
        
  }

  const code = String(found.invite_code || found.group_data.inviteCode || extracted).trim().toUpperCase();
  const group = { ...found.group_data, inviteCode: code };

  if (memberPayload && Array.isArray(group.members)) {
    const maxAllowed = group.isPro || group.plan === 'pro' ? 100 : 10;
    const cleanNewPhone = String(memberPayload.phone || '').replace(/\D/g, '').slice(-9);
    const exists = group.members.some(
      (m: any) => cleanNewPhone && String(m.phone || '').replace(/\D/g, '').slice(-9) === cleanNewPhone
    );

    if (!exists && group.members.length >= maxAllowed) {
      return {
        ok: false,
        reason: maxAllowed === 10 ? 'FREE_LIMIT_10' : 'PRO_LIMIT_100',
      };
    }

    const newMember = {
      id: memberPayload.id || 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: memberPayload.name || 'عضو جديد',
      phone: memberPayload.phone || '',
      shareType: memberPayload.shareType || 'full',
      region: memberPayload.region || '',
      joinedAt: new Date().toISOString(),
    };

    if (!exists) {
      group.members.push(newMember);
      group.kickedMemberIds = (group.kickedMemberIds || []).filter(
        (id: string) => id !== newMember.id && id !== cleanNewPhone
      );
      await supabase.from('app_groups').upsert({
        invite_code: code,
        group_data: group,
        updated_at: new Date().toISOString(),
      });
    }
  }

  return { ok: true, group };
}

export async function deleteCloudGroup(inviteCode: string): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code) return;
  await Promise.all([
    supabase.from('app_groups').delete().eq('invite_code', code),
    supabase.from('group_messages').delete().eq('invite_code', code),
    supabase.from('group_receipts').delete().eq('invite_code', code),
  ]);
}

export function subscribeMyCloudGroups(
  userOrPhone: any,
  onGroupsUpdate: (groups: any[]) => void
): () => void {
  const rawPhone =
    typeof userOrPhone === 'string'
      ? userOrPhone
      : userOrPhone?.phone || userOrPhone?.phoneNumber || '';
  const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-9);

  let isFetching = false;
  let queued = false;

  const fetchAll = async () => {
    if (isFetching) {
      queued = true;
      return;
    }
    isFetching = true;
    try {
      const { data, error } = await supabase.from('app_groups').select('invite_code, group_data');
      if (error || !data) return;

      const allGroups = data
        .map((row: any) => row.group_data)
        .filter((g: any) => g && typeof g === 'object');

      const myGroups = cleanPhone
        ? allGroups.filter((g: any) => {
            const adminMatch = String(g.adminPhone || '').replace(/\D/g, '').endsWith(cleanPhone);
            const memberMatch =
              Array.isArray(g.members) &&
              g.members.some((m: any) => String(m.phone || '').replace(/\D/g, '').endsWith(cleanPhone));
              return adminMatch || memberMatch;
            })
          : allGroups;

      const codes = myGroups
        .map((g: any) => String(g.inviteCode || g.code || g.id || '').trim().toUpperCase())
        .filter(Boolean);

      if (codes.length > 0) {
        const [{ data: msgRows }, { data: recRows }] = await Promise.all([
          supabase.from('group_messages').select('invite_code, message_data').in('invite_code', codes),
          supabase.from('group_receipts').select('invite_code, receipt_data').in('invite_code', codes),
        ]);

        const msgsByCode = new Map<string, any[]>();
        (msgRows || []).forEach((r: any) => {
          const c = String(r.invite_code || '').toUpperCase();
          if (!msgsByCode.has(c)) msgsByCode.set(c, []);
          if (r.message_data) msgsByCode.get(c)!.push(r.message_data);
        });

        const recsByCode = new Map<string, any[]>();
        (recRows || []).forEach((r: any) => {
          const c = String(r.invite_code || '').toUpperCase();
          if (!recsByCode.has(c)) recsByCode.set(c, []);
          if (r.receipt_data) recsByCode.get(c)!.push(r.receipt_data);
        });

        myGroups.forEach((g: any) => {
          const c = String(g.inviteCode || g.code || g.id || '').trim().toUpperCase();
          const delSet = new Set([
            ...(Array.isArray(g.deletedMessageIds) ? g.deletedMessageIds : []),
            ...Array.from(localDeletedIds.get(c) || []),
          ]);
          const combinedMsgs = new Map<string, any>();
          [...(g.messages || []), ...(msgsByCode.get(c) || [])].forEach((m: any) => {
            if (m && m.id && !delSet.has(String(m.id))) {
              combinedMsgs.set(String(m.id), m);
              syncedMsgIds.add(String(m.id));
            }
          });
          g.messages = Array.from(combinedMsgs.values()).sort(
            (a: any, b: any) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
          );

          const combinedRecs = new Map<string, any>();
          [...(g.receipts || []), ...(recsByCode.get(c) || [])].forEach((rec: any) => {
            if (rec && rec.id) {
              const prev = combinedRecs.get(String(rec.id));
              if (!prev || rec.status !== 'pending') combinedRecs.set(String(rec.id), { ...prev, ...rec });
            }
          });
          g.receipts = Array.from(combinedRecs.values());
        });
      }

      onGroupsUpdate(myGroups);
    } finally {
      isFetching = false;
      if (queued) {
        queued = false;
        fetchAll();
      }
    }
  };

  fetchAll();
  const timer = setInterval(fetchAll, 800);

  const channel = supabase
    .channel('realtime_jamiyati_all')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_groups' }, () => fetchAll())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_messages' }, () => fetchAll())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_receipts' }, () => fetchAll())
    .subscribe();

  return () => {
    clearInterval(timer);
    supabase.removeChannel(channel);
  };
}

export async function updateCloudLiveDraw(inviteCode: string, liveDrawState: any): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  const { data } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (data?.group_data) {
    await supabase.from('app_groups').upsert({
      invite_code: code,
      group_data: { ...data.group_data, liveDraw: liveDrawState },
      updated_at: new Date().toISOString(),
    });
  }
}

export async function commitCloudLiveDrawWinner(
  inviteCode: string,
  winnerData: any,
  updatedGroup?: any
): Promise<void> {
  if (updatedGroup) {
    await pushGroupToCloud(updatedGroup);
    return;
  }
  await updateCloudLiveDraw(inviteCode, winnerData);
}

export async function appendCloudAuditLog(inviteCode: string, logEntry: any): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  const { data } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (data?.group_data) {
    const logs = Array.isArray(data.group_data.auditLogs) ? data.group_data.auditLogs : [];
    await pushGroupToCloud({
      ...data.group_data,
      auditLogs: [logEntry, ...logs],
    });
  }
}

export async function fetchCloudSanctions(): Promise<any[]> {
  const { data } = await supabase.from('app_meta').select('value').eq('key', 'sanctions').maybeSingle();
  return Array.isArray(data?.value) ? data.value : [];
}

export async function upsertCloudSanction(sanction: any): Promise<void> {
  const list = await fetchCloudSanctions();
  const filtered = list.filter((s: any) => s.id !== sanction.id);
  await supabase.from('app_meta').upsert({ key: 'sanctions', value: [sanction, ...filtered] });
}

export async function deleteCloudSanction(id: string): Promise<void> {
  const list = await fetchCloudSanctions();
  await supabase.from('app_meta').upsert({ key: 'sanctions', value: list.filter((s: any) => s.id !== id) });
}

export async function checkUserCloudSanction(phoneOrId: string): Promise<any | null> {
  const list = await fetchCloudSanctions();
  return list.find((s: any) => s.phone === phoneOrId || s.userId === phoneOrId) || null;
}

export async function fetchCloudViolationReports(): Promise<any[]> {
  const { data } = await supabase.from('app_meta').select('value').eq('key', 'reports').maybeSingle();
  return Array.isArray(data?.value) ? data.value : [];
}

export async function submitCloudViolationReport(report: any): Promise<void> {
  const list = await fetchCloudViolationReports();
  await supabase.from('app_meta').upsert({
    key: 'reports',
    value: [{ ...report, id: report.id || Date.now().toString() }, ...list],
  });
}

export async function updateCloudViolationReportStatus(id: string, status: string): Promise<void> {
  const list = await fetchCloudViolationReports();
  const updated = list.map((r: any) => (r.id === id ? { ...r, status } : r));
  await supabase.from('app_meta').upsert({ key: 'reports', value: updated });
}

export async function markGroupMessagesRead(
  inviteCode: string,
  readerId: string,
  readerName: string
): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code || !readerId) return;
  const key = `read_receipts_${code}`;
  const { data } = await supabase.from('app_meta').select('value').eq('key', key).maybeSingle();
  const current: Record<string, { name: string; readAt: number }> =
    data?.value && typeof data.value === 'object' ? data.value : {};
  current[readerId] = { name: readerName || 'عضو', readAt: Date.now() };
  await supabase.from('app_meta').upsert({
    key,
    value: current,
    updated_at: new Date().toISOString(),
  });
}

export async function fetchGroupReadReceipts(
  inviteCode: string
): Promise<Record<string, { name: string; readAt: number }>> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code) return {};
  const { data } = await supabase
    .from('app_meta')
    .select('value')
    .eq('key', `read_receipts_${code}`)
    .maybeSingle();
  return data?.value && typeof data.value === 'object' ? data.value : {};
}

export const auth: any = { currentUser: getAutoCloudUser() };
export const db: any = {};

export async function testFirestoreConnection(): Promise<boolean> {
  return true;
}

export function onAuthStateChanged(_auth: any, callback: (user: any) => void): () => void {
  setTimeout(() => {
    callback(getAutoCloudUser());
  }, 50);
  return () => {};
}

export async function removeMemberFromCloudGroup(
  inviteCode: string,
  memberIdOrPhone: string
): Promise<{ ok: boolean }> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code || !memberIdOrPhone) return { ok: false };

  const { data, error } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (error || !data?.group_data) return { ok: false };

  const group = data.group_data;
  const cleanTarget = String(memberIdOrPhone).replace(/\D/g, '').slice(-9);
  const kicked = new Set([...(group.kickedMemberIds || []), memberIdOrPhone, cleanTarget].filter(Boolean));
  group.kickedMemberIds = Array.from(kicked);

  if (Array.isArray(group.members)) {
    group.members = group.members.filter((m: any) => {
      if (m.id === memberIdOrPhone) return false;
      const mPhone = String(m.phone || '').replace(/\D/g, '').slice(-9);
      if (cleanTarget && mPhone && mPhone === cleanTarget) return false;
      return true;
    });
    group.members = group.members.map((m: any, idx: number) => ({
      ...m,
      turnOrder: idx + 1,
    }));
  }

  const { error: upErr } = await supabase.from('app_groups').upsert({
    invite_code: code,
    group_data: group,
    updated_at: new Date().toISOString(),
  });

  return { ok: !upErr };
}

export async function uploadChatMediaToCloud(
  blob: Blob,
  folder: 'voice' | 'images' = 'voice'
): Promise<string | null> {
  try {
    const ext = folder === 'voice' ? 'webm' : 'jpg';
    const fileName = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from('jamiyati_media')
      .upload(fileName, blob, {
        contentType: blob.type || (folder === 'voice' ? 'audio/webm' : 'image/jpeg'),
        upsert: false,
      });
    if (error) return null;
    const { data } = supabase.storage.from('jamiyati_media').getPublicUrl(fileName);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
}
