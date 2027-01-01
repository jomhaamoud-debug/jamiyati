import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = ['https://', 'xpnphbwbebdrscxlrgav', '.supabase.co'].join('');
const SUPABASE_KEY = 'sb_publishable_KrW2CzUSyebi6fGWVlJOMA_1W0wP1qS';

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

export async function pushGroupToCloud(group: any, _user?: any): Promise<{ ok: boolean }> {
  if (!group) return { ok: false };
  const rawCode = group.inviteCode || group.code || group.joinCode || group.groupCode || group.id;
  if (!rawCode) return { ok: false };
  const code = String(rawCode).trim().toUpperCase();
  if (Array.isArray(group.messages)) {
    localRecentMsgs.set(code, group.messages);
  }
  
  const { data: existing } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

    let mergedGroup = { ...group, inviteCode: code };

    if (existing?.group_data) {
    const cloudData = existing.group_data;
    const localMsgs = Array.isArray(group.messages) ? group.messages : [];
    const cloudMsgs = Array.isArray(cloudData.messages) ? cloudData.messages : [];
    const deletedIds = new Set([
      ...(Array.isArray(group.deletedMessageIds) ? group.deletedMessageIds : []),
      ...(Array.isArray(cloudData.deletedMessageIds) ? cloudData.deletedMessageIds : []),
    ]);
    mergedGroup.deletedMessageIds = Array.from(deletedIds);

    const msgMap = new Map<string, any>();
    [...cloudMsgs, ...localMsgs].forEach((m: any) => {
      if (m && m.id && !deletedIds.has(m.id)) {
        msgMap.set(m.id, m);
      }
    });

    mergedGroup.messages = Array.from(msgMap.values()).sort(
      (a: any, b: any) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
    localRecentMsgs.set(code, mergedGroup.messages);

    const kickedIds = new Set([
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

    const cloudReceipts = Array.isArray(cloudData.receipts) ? cloudData.receipts : [];
    const localReceipts = Array.isArray(group.receipts) ? group.receipts : [];
    const receiptMap = new Map<string, any>();
    [...cloudReceipts, ...localReceipts].forEach((r: any) => {
      if (r && r.id) {
        const prev = receiptMap.get(r.id);
        if (!prev || r.status !== 'pending') {
          receiptMap.set(r.id, { ...prev, ...r });
        }
      }
    });
    mergedGroup.receipts = Array.from(receiptMap.values());
  }

  const { error } = await supabase.from('app_groups').upsert({
    invite_code: code,
    group_data: mergedGroup,
    updated_at: new Date().toISOString(),
  });
  return { ok: !error };
}



export async function joinCloudGroupByInviteCode(
  inviteCode: string,
  _user?: any,
  memberPayload?: any
): Promise<any> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code) return { ok: false };

  const { data, error } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (error || !data || !data.group_data) {
    return { ok: false };
  }

  const group = data.group_data;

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
      await supabase.from('app_groups').upsert({
        invite_code: code,
        group_data: group,
        updated_at: new Date().toISOString(),
      });
        }
      
  }


  return { ok: true, groupId: group.id, group };
}

const localRecentMsgs = new Map<string, any[]>();
let lastCloudSignature = '';

export function subscribeMyCloudGroups(
  _user: any,
  userPhone: string,
  onGroupsUpdate: (groups: any[]) => void,
  onError?: (err: any) => void
): () => void {
  const cleanPhone = String(userPhone || '').replace(/\D/g, '').slice(-9);

  const fetchAll = async (force = false) => {
    
    const { data, error } = await supabase.from('app_groups').select('group_data');
    if (error) {
      if (onError) onError(error);
      return;
    }

    if (data) {
      const allGroups = data.map((row: any) => {
        const g = row.group_data;
        if (!g) return g;
        const code = String(g.inviteCode || g.code || g.id || '').trim().toUpperCase();
        const cached = localRecentMsgs.get(code) || [];
        const cloudMsgs = Array.isArray(g.messages) ? g.messages : [];
        const deletedIds = new Set(Array.isArray(g.deletedMessageIds) ? g.deletedMessageIds : []);

        const msgMap = new Map<string, any>();
        [...cloudMsgs, ...cached].forEach((m: any) => {
          if (m && m.id && !deletedIds.has(m.id)) {
            msgMap.set(m.id, m);
          }
        });

        g.messages = Array.from(msgMap.values()).sort(
          (a: any, b: any) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
        );
        return g;
      });

      const myGroups = cleanPhone
        ? allGroups.filter((g: any) => {
            const adminMatch = String(g.adminPhone || '').replace(/\D/g, '').endsWith(cleanPhone);
            const memberMatch =
              Array.isArray(g.members) &&
              g.members.some((m: any) => String(m.phone || '').replace(/\D/g, '').endsWith(cleanPhone));
            return adminMatch || memberMatch;
          })
        : allGroups;

      onGroupsUpdate(myGroups);
    }
  };

  fetchAll(true);
  const timer = setInterval(() => fetchAll(false), 600);

  const channel = supabase
    .channel('realtime_app_groups')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_groups' },
      () => {
        fetchAll(true);
      }
    )
    .subscribe();

  return () => {
    clearInterval(timer);
    supabase.removeChannel(channel);
  };
}


export async function updateCloudLiveDraw(
  inviteCode: string,
  liveDrawState: any
): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  const { data } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (data?.group_data) {
    await pushGroupToCloud({ ...data.group_data, liveDraw: liveDrawState });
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

export async function appendCloudAuditLog(
  inviteCode: string,
  logEntry: any
): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  const { data } = await supabase
    .from('app_groups')
    .select('group_data')
    .eq('invite_code', code)
    .maybeSingle();

  if (data?.group_data) {
    const logs = Array.isArray(data.group_data.auditLogs)
      ? data.group_data.auditLogs
      : [];
    await pushGroupToCloud({
      ...data.group_data,
      auditLogs: [logEntry, ...logs],
    });
  }
}

export async function fetchCloudSanctions(): Promise<any[]> {
  const { data } = await supabase
    .from('app_meta')
    .select('value')
    .eq('key', 'sanctions')
    .maybeSingle();
  return Array.isArray(data?.value) ? data.value : [];
}

export async function upsertCloudSanction(sanction: any): Promise<void> {
  const list = await fetchCloudSanctions();
  const filtered = list.filter((s: any) => s.id !== sanction.id);
  await supabase.from('app_meta').upsert({
    key: 'sanctions',
    value: [sanction, ...filtered],
  });
}

export async function deleteCloudSanction(id: string): Promise<void> {
  const list = await fetchCloudSanctions();
  await supabase.from('app_meta').upsert({
    key: 'sanctions',
    value: list.filter((s: any) => s.id !== id),
  });
}

export async function checkUserCloudSanction(phoneOrId: string): Promise<any | null> {
  const list = await fetchCloudSanctions();
  return (
    list.find(
      (s: any) => s.phone === phoneOrId || s.userId === phoneOrId
    ) || null
  );
}

export async function fetchCloudViolationReports(): Promise<any[]> {
  const { data } = await supabase
    .from('app_meta')
    .select('value')
    .eq('key', 'reports')
    .maybeSingle();
  return Array.isArray(data?.value) ? data.value : [];
}

export async function submitCloudViolationReport(report: any): Promise<void> {
  const list = await fetchCloudViolationReports();
  await supabase.from('app_meta').upsert({
    key: 'reports',
    value: [{ ...report, id: report.id || Date.now().toString() }, ...list],
  });
}

export async function updateCloudViolationReportStatus(
  id: string,
  status: string
): Promise<void> {
  const list = await fetchCloudViolationReports();
  const updated = list.map((r: any) => (r.id === id ? { ...r, status } : r));
  await supabase.from('app_meta').upsert({
    key: 'reports',
    value: updated,
  });
}

export async function markGroupMessagesRead(
  inviteCode: string,
  readerId: string,
  readerName: string
): Promise<void> {
  const code = String(inviteCode || '').trim().toUpperCase();
  if (!code || !readerId) return;
  const key = `read_receipts_${code}`;
  const { data } = await supabase
    .from('app_meta')
    .select('value')
    .eq('key', key)
    .maybeSingle();

  const current: Record<string, { name: string; readAt: number }> =
    data?.value && typeof data.value === 'object' ? data.value : {};

  current[readerId] = {
    name: readerName || 'عضو',
    readAt: Date.now(),
  };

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

    const { data } = supabase.storage
      .from('jamiyati_media')
      .getPublicUrl(fileName);

    return data?.publicUrl || null;
  } catch {
    return null;
  }
}
