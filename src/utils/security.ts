import type { GroupData, PersistedState } from '../types';
import {
  normalizeLibyanPhone,
  generatePhoneActivationCode,
  getCurrentMonthCode,
  getPreviousMonthCode,
  verifySmartActivationCode,
} from './storage';

/* ---------------- Plain-text & XSS / Markup Protection ---------------- */

const UNSAFE_MARKUP_PATTERNS = [
  /<\s*\/?\s*[a-z!][^>]*>/i,
  /<\s*script/i,
  /<\s*iframe/i,
  /<\s*object/i,
  /<\s*embed/i,
  /<\s*svg/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /on[a-z]+\s*=\s*['"`]?/i,
];

export function containsUnsafeMarkup(value: string): boolean {
  if (!value) return false;
  return UNSAFE_MARKUP_PATTERNS.some((pattern) => pattern.test(value));
}

export function sanitizePlainText(value: string, maxLength = 500): string {
  if (!value) return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/(javascript|vbscript)\s*:/gi, '')
    .replace(/data\s*:\s*text\/html/gi, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function isSafeImageDataUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^data:image\/(jpeg|jpg|png|webp|heic);base64,[A-Za-z0-9+/=\s]+$/i.test(url.trim());
}

export function isSafeAudioDataUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^data:audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a)(;[^,]+)?;base64,[A-Za-z0-9+/=\s]+$/i.test(url.trim());
}

export async function verifyImageFileMagicBytes(file: File): Promise<boolean> {
  try {
    const slice = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(slice);
    if (bytes.length < 4) return false;
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    // PNG: 89 50 4E 47
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
    // WEBP: RIFF....WEBP
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
      return true;
    }
    // HEIC/HEIF: ....ftyp
    if (
      bytes.length >= 12 &&
      bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const MAX_AUDIO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function verifyAudioBlobMagicBytes(blob: Blob): Promise<boolean> {
  try {
    if (blob.size < 4 || blob.size > MAX_AUDIO_SIZE_BYTES) return false;
    const slice = await blob.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(slice);
    // WEBM / Matroska EBML: 1A 45 DF A3
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return true;
    // OGG: OggS
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return true;
    // MP3: ID3 or MPEG frame sync FF Fx
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
    if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
    // MP4 / M4A: ....ftyp
    if (
      bytes.length >= 12 &&
      bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    ) {
      return true;
    }
    // WAV: RIFF....WAVE
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/* ---------------- Web Crypto Helpers (AES-256-GCM + PBKDF2 + HMAC-SHA256) ---------------- */

const DATA_VAULT_KEY = 'jamiyati_data_vault_v2';
const DATA_BACKUP_KEY = 'jamiyati_data_backup_v2';
const PRO_VAULT_KEY = 'jamiyati_pro_vault_v1';
const TRIAL_LEDGER_KEY = 'jamiyati_trial_ledger_v1';
const PIN_VERIFIER_KEY = 'jamiyati_pin_verifier_v2';
const LEGACY_STATE_KEY = 'jamiyati_state_v1';

const DATA_CONTEXT = 'JMYT-2027-AES256-DATA-v2';
const VAULT_CONTEXT = 'JMYT-2027-SEC-VAULT-v1';
const TRIAL_CONTEXT = 'JMYT-2027-TRIAL-LEDGER-v1';
const RECEIPT_CONTEXT = 'JMYT-2027-RECEIPT-AES-v1';
const TRIAL_SERVER_SALT = 'JMYT-2027-SERVER-TRIAL-HASH-v1';

const IDB_NAME = 'jamiyati_sec_db';
const IDB_STORE = 'trial_markers';

export const TRIAL_DURATION_MS = 48 * 60 * 60 * 1000;
export const PRO_SUBSCRIPTION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days monthly subscription
export const AUTO_LOCK_IDLE_MS = 2 * 60 * 1000; // 2 minutes inactivity auto-lock

export interface EncryptedPayload {
  v: 1;
  iv: string;
  ct: string;
  mac: string;
}

export interface EncryptedReceiptImage {
  v: 1;
  iv: string;
  ct: string;
  mac: string;
  mimeType: string;
  ownerPhoneHash: string;
}

export type TrialStatus = 'unused' | 'active' | 'expired';

export interface VerifiedTrialState {
  status: TrialStatus;
  startedAt?: number;
  expiresAt?: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function sha256Hex(input: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', toArrayBuffer(encoder.encode(input)));
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(
  secretMaterial: string,
  saltMaterial: string,
  iterations = 100_000
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(secretMaterial)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(encoder.encode(saltMaterial)),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function computeMac(secretMaterial: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(secretMaterial)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, toArrayBuffer(encoder.encode(data)));
  return bytesToBase64Url(new Uint8Array(sig));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sealJson(
  obj: unknown,
  secretMaterial: string,
  saltMaterial: string,
  iterations = 100_000
): Promise<EncryptedPayload> {
  const key = await deriveAesKey(secretMaterial, saltMaterial, iterations);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = encoder.encode(JSON.stringify(obj));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plainBytes)
  );
  const ivStr = bytesToBase64Url(iv);
  const ctStr = bytesToBase64Url(new Uint8Array(cipherBuf));
  const mac = await computeMac(`${secretMaterial}|MAC`, `v1.${ivStr}.${ctStr}`);
  return { v: 1, iv: ivStr, ct: ctStr, mac };
}

async function unsealJson<T>(
  payload: EncryptedPayload,
  secretMaterial: string,
  saltMaterial: string,
  iterations = 100_000
): Promise<T | null> {
  try {
    if (!payload || payload.v !== 1 || !payload.iv || !payload.ct || !payload.mac) return null;
    const expectedMac = await computeMac(
      `${secretMaterial}|MAC`,
      `v1.${payload.iv}.${payload.ct}`
    );
    if (!constantTimeEqual(payload.mac, expectedMac)) return null;
    const key = await deriveAesKey(secretMaterial, saltMaterial, iterations);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(base64UrlToBytes(payload.iv)) },
      key,
      toArrayBuffer(base64UrlToBytes(payload.ct))
    );
    return JSON.parse(decoder.decode(plainBuf)) as T;
  } catch {
    return null;
  }
}

function readJsonMap<T>(storageKey: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
}

function writeJsonMap<T>(storageKey: string, map: Record<string, T>): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}

/* ---------------- Salted PBKDF2 PIN Verifier (No Plaintext PIN on Disk) ---------------- */

export async function savePinVerifier(phone: string, pin: string): Promise<void> {
  const normPhone = normalizeLibyanPhone(phone);
  if (!normPhone || !/^\d{4}$/.test(pin)) return;
  const slotKey = await sha256Hex(`${DATA_CONTEXT}|PIN_SLOT|${normPhone}`);
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = bytesToBase64Url(saltBytes);
  const hash = await computeMac(`${DATA_CONTEXT}|PIN|${salt}|${normPhone}`, pin);
  const map = readJsonMap<{ salt: string; hash: string }>(PIN_VERIFIER_KEY);
  map[slotKey] = { salt, hash };
  writeJsonMap(PIN_VERIFIER_KEY, map);
}

export async function verifyPinAgainstVault(phone: string, pin: string): Promise<boolean> {
  const normPhone = normalizeLibyanPhone(phone);
  if (!normPhone || !/^\d{4}$/.test(pin)) return false;
  const slotKey = await sha256Hex(`${DATA_CONTEXT}|PIN_SLOT|${normPhone}`);
  const map = readJsonMap<{ salt: string; hash: string }>(PIN_VERIFIER_KEY);
  const rec = map[slotKey];
  if (!rec) return pin === '1234';
  const expected = await computeMac(`${DATA_CONTEXT}|PIN|${rec.salt}|${normPhone}`, pin);
  return constantTimeEqual(rec.hash, expected);
}

/* ---------------- Financial Balance & Rotation Integrity Checksum ---------------- */

export async function computeGroupsIntegrityDigest(groups: GroupData[]): Promise<string> {
  const canonical = groups
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((g) => ({
      id: g.id,
      code: g.inviteCode,
      adminPhone: normalizeLibyanPhone(g.adminPhone),
      shareAmount: g.shareAmount,
      month: g.currentMonthIndex,
      members: g.members
        .slice()
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((m) => [
          m.id,
          m.name,
          normalizeLibyanPhone(m.phone),
          m.shareType,
          m.turnOrder,
          m.paymentStatus,
          m.hasReceivedPayout ? 1 : 0,
          m.paidTotal,
        ]),
      receipts: g.receipts
        .slice()
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((r) => [
          r.id,
          r.memberId,
          r.method,
          r.amount,
          r.status,
          normalizeLibyanPhone(r.ownerPhone || ''),
          r.encryptedImage ? r.encryptedImage.mac : '',
        ]),
    }));
  return sha256Hex(`${DATA_CONTEXT}|DIGEST|${JSON.stringify(canonical)}`);
}

/* ---------------- Full AES-256-GCM Encrypted Data Vault + Tamper Recovery ---------------- */

interface EncryptedVaultEnvelope {
  v: 2;
  savedAt: number;
  integrityDigest: string;
  state: Omit<PersistedState, 'settings'> & {
    settings: Omit<PersistedState['settings'], 'planTier' | 'trialExpiresAt' | 'pinCode'>;
  };
}

export async function hasEncryptedAppVault(phone: string): Promise<boolean> {
  if (!phone || typeof crypto === 'undefined' || !crypto.subtle) return false;
  const normPhone = normalizeLibyanPhone(phone);
  const slotKey = await sha256Hex(`${DATA_CONTEXT}|SLOT|${normPhone}`);
  const vaultMap = readJsonMap<EncryptedPayload>(DATA_VAULT_KEY);
  const backupMap = readJsonMap<EncryptedPayload>(DATA_BACKUP_KEY);
  return Boolean(vaultMap[slotKey] || backupMap[slotKey]);
}

export async function saveEncryptedAppVault(
  phone: string,
  pin: string,
  state: PersistedState
): Promise<boolean> {
  try {
    if (!phone || !/^\d{4}$/.test(pin) || typeof crypto === 'undefined' || !crypto.subtle) {
      return false;
    }
    const normPhone = normalizeLibyanPhone(phone);
    const cleanedGroups: GroupData[] = state.groups.map((g) => ({
      ...g,
      receipts: g.receipts.map((r) => {
        const { imageDataUrl: _stripPlain, ...rest } = r;
        return rest;
      }),
    }));

    const integrityDigest = await computeGroupsIntegrityDigest(cleanedGroups);

    const envelope: EncryptedVaultEnvelope = {
      v: 2,
      savedAt: Date.now(),
      integrityDigest,
      state: {
        session: state.session ? { ...state.session } : null,
        groups: cleanedGroups,
        activeGroupId: state.activeGroupId,
        featurePoll: state.featurePoll,
        customSuggestions: state.customSuggestions,
        registeredUsers: state.registeredUsers?.map((u) => ({
          ...u,
          // Never store privileged pro flag unverified inside mutable snapshot
          planTier: u.planTier === 'trial48' ? 'trial48' : 'free',
        })),
        upgradeRequests: state.upgradeRequests,
        settings: {
          language: state.settings.language,
          appLockEnabled: state.settings.appLockEnabled,
          webAuthnCredentialId: state.settings.webAuthnCredentialId,
          starRating: state.settings.starRating,
          votedFeatureId: state.settings.votedFeatureId,
          lastSyncedAt: new Date().toISOString(),
        },
      },
    };

    const secret = `${DATA_CONTEXT}|${normPhone}|${pin}`;
    const salt = `DATA_SALT:${normPhone}`;
    const sealed = await sealJson(envelope, secret, salt, 100_000);
    const slotKey = await sha256Hex(`${DATA_CONTEXT}|SLOT|${normPhone}`);

    const vaultMap = readJsonMap<EncryptedPayload>(DATA_VAULT_KEY);
    vaultMap[slotKey] = sealed;
    writeJsonMap(DATA_VAULT_KEY, vaultMap);

    // Maintain a secondary known-good encrypted snapshot for automatic tamper recovery
    const backupMap = readJsonMap<EncryptedPayload>(DATA_BACKUP_KEY);
    backupMap[slotKey] = sealed;
    writeJsonMap(DATA_BACKUP_KEY, backupMap);

    // Ensure legacy plaintext state key is purged so zero sensitive fields remain unencrypted
    try {
      localStorage.removeItem(LEGACY_STATE_KEY);
    } catch {
      // ignore
    }
    return true;
  } catch {
    return false;
  }
}

export async function loadEncryptedAppVault(
  phone: string,
  pin: string
): Promise<{
  status: 'ok' | 'missing' | 'wrong_pin' | 'recovered_from_backup' | 'tampered';
  state?: PersistedState;
}> {
  try {
    if (!phone || !/^\d{4}$/.test(pin) || typeof crypto === 'undefined' || !crypto.subtle) {
      return { status: 'missing' };
    }
    const normPhone = normalizeLibyanPhone(phone);
    const slotKey = await sha256Hex(`${DATA_CONTEXT}|SLOT|${normPhone}`);
    const vaultMap = readJsonMap<EncryptedPayload>(DATA_VAULT_KEY);
    const backupMap = readJsonMap<EncryptedPayload>(DATA_BACKUP_KEY);

    const primary = vaultMap[slotKey];
    const backup = backupMap[slotKey];
    if (!primary && !backup) return { status: 'missing' };

    const secret = `${DATA_CONTEXT}|${normPhone}|${pin}`;
    const salt = `DATA_SALT:${normPhone}`;

    const tryVerifyEnvelope = async (
      payload?: EncryptedPayload
    ): Promise<PersistedState | null> => {
      if (!payload) return null;
      const env = await unsealJson<EncryptedVaultEnvelope>(payload, secret, salt, 100_000);
      if (!env || env.v !== 2 || !env.state || !Array.isArray(env.state.groups)) return null;
      const recomputed = await computeGroupsIntegrityDigest(env.state.groups);
      if (!constantTimeEqual(recomputed, env.integrityDigest)) return null;
      return {
        ...env.state,
        settings: {
          ...env.state.settings,
          pinCode: pin, // Held in memory only
          planTier: 'free', // Always re-verified from encrypted Pro vault / trial ledger
          trialExpiresAt: undefined,
        },
      };
    };

    const primaryVerified = await tryVerifyEnvelope(primary);
    if (primaryVerified) {
      return { status: 'ok', state: primaryVerified };
    }

    // Primary failed decryption or checksum — try verified backup snapshot
    const backupVerified = await tryVerifyEnvelope(backup);
    if (backupVerified) {
      // Restore primary from clean backup immediately
      vaultMap[slotKey] = backup;
      writeJsonMap(DATA_VAULT_KEY, vaultMap);
      return { status: 'recovered_from_backup', state: backupVerified };
    }

    // Distinguish wrong PIN vs actual tampering via PIN verifier
    const pinMatches = await verifyPinAgainstVault(normPhone, pin);
    return { status: pinMatches ? 'tampered' : 'wrong_pin' };
  } catch {
    return { status: 'tampered' };
  }
}

/* ---------------- Encrypted 30-Day Monthly Pro Subscription Vault ---------------- */

export type ProSubscriptionStatus = 'none' | 'active' | 'expired';

export interface VerifiedProSubscription {
  status: ProSubscriptionStatus;
  activatedAt?: number;
  expiresAt?: number;
  daysRemaining?: number;
}

interface ProVaultEntry {
  v: 1 | 2;
  phone: string;
  code: string;
  plan: 'pro';
  month?: string;
  activatedAt: number;
  expiresAt: number;
  sig: string;
}

export async function saveEncryptedProActivation(phone: string, code: string): Promise<boolean> {
  const normPhone = normalizeLibyanPhone(phone);
  const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
  if (!normPhone || !verifySmartActivationCode(cleanCode, normPhone)) {
    return false;
  }
  const activatedAt = Date.now();
  const expiresAt = activatedAt + PRO_SUBSCRIPTION_DURATION_MS;
  const month = getCurrentMonthCode();
  const sig = await computeMac(
    `${VAULT_CONTEXT}|${cleanCode}`,
    `${normPhone}|${cleanCode}|pro|${activatedAt}|${expiresAt}`
  );
  const inner: ProVaultEntry = {
    v: 2,
    phone: normPhone,
    code: cleanCode,
    plan: 'pro',
    month,
    activatedAt,
    expiresAt,
    sig,
  };
  const secret = `${VAULT_CONTEXT}|${normPhone}|${cleanCode}`;
  const salt = `PRO_SALT:${normPhone}`;
  const sealed = await sealJson(inner, secret, salt, 100_000);
  const slotKey = await sha256Hex(`${VAULT_CONTEXT}|SLOT|${normPhone}`);

  const vault = readJsonMap<EncryptedPayload>(PRO_VAULT_KEY);
  vault[slotKey] = sealed;
  writeJsonMap(PRO_VAULT_KEY, vault);
  return true;
}

export async function getVerifiedProSubscription(
  phone?: string | null
): Promise<VerifiedProSubscription> {
  try {
    if (!phone || typeof crypto === 'undefined' || !crypto.subtle) {
      return { status: 'none' };
    }
    const normPhone = normalizeLibyanPhone(phone);
    if (!normPhone || normPhone.length < 4) return { status: 'none' };

    const slotKey = await sha256Hex(`${VAULT_CONTEXT}|SLOT|${normPhone}`);
    const vault = readJsonMap<EncryptedPayload>(PRO_VAULT_KEY);
    const entry = vault[slotKey];
    if (!entry) return { status: 'none' };

    const salt = `PRO_SALT:${normPhone}`;
    const candidateMonths = [getCurrentMonthCode(), getPreviousMonthCode()];
    let matchedInner: ProVaultEntry | null = null;
    let matchedCode = '';

    for (const mm of candidateMonths) {
      const candidateCode = generatePhoneActivationCode(normPhone, mm);
      if (!candidateCode) continue;
      const secret = `${VAULT_CONTEXT}|${normPhone}|${candidateCode}`;
      const inner = await unsealJson<ProVaultEntry>(entry, secret, salt, 100_000);
      if (inner && inner.plan === 'pro' && inner.phone === normPhone && inner.code === candidateCode) {
        matchedInner = inner;
        matchedCode = candidateCode;
        break;
      }
    }

    if (!matchedInner || !matchedCode) {
      return { status: 'none' };
    }

    const expectedSig =
      matchedInner.v === 2
        ? await computeMac(
            `${VAULT_CONTEXT}|${matchedCode}`,
            `${matchedInner.phone}|${matchedInner.code}|${matchedInner.plan}|${matchedInner.activatedAt}|${matchedInner.expiresAt}`
          )
        : await computeMac(
            `${VAULT_CONTEXT}|${matchedCode}`,
            `${matchedInner.phone}|${matchedInner.code}|${matchedInner.plan}|${matchedInner.activatedAt}`
          );

    if (!constantTimeEqual(matchedInner.sig, expectedSig)) {
      return { status: 'none' };
    }

    const maxAllowedExpiry = matchedInner.activatedAt + PRO_SUBSCRIPTION_DURATION_MS;
    const rawExpiry = Number.isFinite(matchedInner.expiresAt) ? matchedInner.expiresAt : maxAllowedExpiry;
    const effectiveExpiry = Math.min(rawExpiry, maxAllowedExpiry);
    const now = Date.now();

    if (now >= effectiveExpiry || now < matchedInner.activatedAt - 60_000) {
      return {
        status: 'expired',
        activatedAt: matchedInner.activatedAt,
        expiresAt: effectiveExpiry,
        daysRemaining: 0,
      };
    }

    const daysRemaining = Math.max(1, Math.ceil((effectiveExpiry - now) / (24 * 60 * 60 * 1000)));
    return {
      status: 'active',
      activatedAt: matchedInner.activatedAt,
      expiresAt: effectiveExpiry,
      daysRemaining,
    };
  } catch {
    return { status: 'none' };
  }
}

export async function verifyEncryptedProActivation(phone?: string | null): Promise<boolean> {
  const sub = await getVerifiedProSubscription(phone);
  return sub.status === 'active';
}

/* ---------------- IndexedDB Backup Mirror + Server-Side Hashed Trial Ledger ---------------- */

function openTrialIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetTrial(slotKey: string): Promise<EncryptedPayload | null> {
  const db = await openTrialIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(slotKey);
      req.onsuccess = () => resolve((req.result as EncryptedPayload) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutTrial(slotKey: string, payload: EncryptedPayload): Promise<void> {
  const db = await openTrialIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(payload, slotKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

interface TrialLedgerInner {
  v: 1;
  phone: string;
  startedAt: number;
  expiresAt: number;
  used: true;
}

async function getServerTrialHash(normPhone: string): Promise<string> {
  return sha256Hex(`${TRIAL_SERVER_SALT}|${normPhone}`);
}

export async function getVerifiedTrialStatus(phone?: string | null): Promise<VerifiedTrialState> {
  try {
    if (!phone || typeof crypto === 'undefined' || !crypto.subtle) {
      return { status: 'unused' };
    }
    const normPhone = normalizeLibyanPhone(phone);
    if (!normPhone || normPhone.length < 4) return { status: 'unused' };

    const slotKey = await sha256Hex(`${TRIAL_CONTEXT}|SLOT|${normPhone}`);
    const ledger = readJsonMap<EncryptedPayload>(TRIAL_LEDGER_KEY);
    const localEntry = ledger[slotKey] || (await idbGetTrial(slotKey));

    // Check server-side hashed registry first if reachable (survives complete browser storage wipes)
    let serverResult: VerifiedTrialState | null = null;
    try {
      const phoneHash = await getServerTrialHash(normPhone);
      const res = await fetch('/api/trial/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneHash }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          used?: boolean;
          status?: TrialStatus;
          startedAt?: number;
          expiresAt?: number;
        };
        if (data.used) {
          serverResult = {
            status: data.status === 'active' ? 'active' : 'expired',
            startedAt: data.startedAt,
            expiresAt: data.expiresAt,
          };
        }
      }
    } catch {
      // Offline fallback to encrypted multi-store local ledger
    }

    if (serverResult) {
      // Sync encrypted mirror locally so offline checks stay locked too
      if (!localEntry && serverResult.startedAt && serverResult.expiresAt) {
        const secret = `${TRIAL_CONTEXT}|${normPhone}`;
        const salt = `TRIAL_SALT:${normPhone}`;
        const sealed = await sealJson(
          {
            v: 1,
            phone: normPhone,
            startedAt: serverResult.startedAt,
            expiresAt: serverResult.expiresAt,
            used: true,
          },
          secret,
          salt,
          60_000
        );
        ledger[slotKey] = sealed;
        writeJsonMap(TRIAL_LEDGER_KEY, ledger);
        await idbPutTrial(slotKey, sealed);
      }
      return serverResult;
    }

    if (!localEntry) return { status: 'unused' };

    const secret = `${TRIAL_CONTEXT}|${normPhone}`;
    const salt = `TRIAL_SALT:${normPhone}`;
    const inner = await unsealJson<TrialLedgerInner>(localEntry, secret, salt, 60_000);

    // Tampered local marker fails closed as expired
    if (!inner || inner.phone !== normPhone || !inner.used) {
      return { status: 'expired' };
    }

    const now = Date.now();
    const maxAllowedExpiry = inner.startedAt + TRIAL_DURATION_MS;
    const effectiveExpiry = Math.min(inner.expiresAt, maxAllowedExpiry);
    if (now >= effectiveExpiry || now < inner.startedAt - 60_000) {
      return { status: 'expired', startedAt: inner.startedAt, expiresAt: effectiveExpiry };
    }

    return { status: 'active', startedAt: inner.startedAt, expiresAt: effectiveExpiry };
  } catch {
    return { status: 'unused' };
  }
}

export async function activateOneTimeTrial48(
  phone: string
): Promise<{ ok: boolean; reason?: 'already_used' | 'invalid_phone'; expiresAt?: number }> {
  const normPhone = normalizeLibyanPhone(phone);
  if (!normPhone || normPhone.length < 4) {
    return { ok: false, reason: 'invalid_phone' };
  }

  const current = await getVerifiedTrialStatus(normPhone);
  if (current.status !== 'unused') {
    return { ok: false, reason: 'already_used', expiresAt: current.expiresAt };
  }

  let startedAt = Date.now();
  let expiresAt = startedAt + TRIAL_DURATION_MS;

  // Claim atomically on server-side hashed registry if reachable
  try {
    const phoneHash = await getServerTrialHash(normPhone);
    const res = await fetch('/api/trial/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneHash }),
    });
    if (res.status === 409) {
      const data = (await res.json()) as { expiresAt?: number };
      return { ok: false, reason: 'already_used', expiresAt: data.expiresAt };
    }
    if (res.ok) {
      const data = (await res.json()) as { startedAt?: number; expiresAt?: number };
      if (data.startedAt && data.expiresAt) {
        startedAt = data.startedAt;
        expiresAt = data.expiresAt;
      }
    }
  } catch {
    // Offline — proceed with encrypted multi-store local claim
  }

  const inner: TrialLedgerInner = {
    v: 1,
    phone: normPhone,
    startedAt,
    expiresAt,
    used: true,
  };
  const secret = `${TRIAL_CONTEXT}|${normPhone}`;
  const salt = `TRIAL_SALT:${normPhone}`;
  const sealed = await sealJson(inner, secret, salt, 60_000);
  const slotKey = await sha256Hex(`${TRIAL_CONTEXT}|SLOT|${normPhone}`);

  const ledger = readJsonMap<EncryptedPayload>(TRIAL_LEDGER_KEY);
  ledger[slotKey] = sealed;
  writeJsonMap(TRIAL_LEDGER_KEY, ledger);
  await idbPutTrial(slotKey, sealed);

  return { ok: true, expiresAt };
}

/* ---------------- Encrypted Private Receipt Images ---------------- */

export async function hashPhoneIdentifier(phone: string): Promise<string> {
  const normPhone = normalizeLibyanPhone(phone);
  return sha256Hex(`${RECEIPT_CONTEXT}|OWNER|${normPhone}`);
}

export async function encryptReceiptImage(
  imageDataUrl: string,
  mimeType: string,
  groupId: string,
  inviteCode: string,
  adminPhone: string,
  ownerPhone: string
): Promise<EncryptedReceiptImage | null> {
  try {
    if (!isSafeImageDataUrl(imageDataUrl)) return null;
    const normAdmin = normalizeLibyanPhone(adminPhone);
    const normOwner = normalizeLibyanPhone(ownerPhone);
    const cleanCode = inviteCode.trim().toUpperCase();
    const secret = `${RECEIPT_CONTEXT}|${groupId}|${cleanCode}|${normAdmin}|${normOwner}`;
    const salt = `RCP_SALT:${groupId}:${normOwner}`;
    const sealed = await sealJson({ dataUrl: imageDataUrl }, secret, salt, 60_000);
    const ownerPhoneHash = await hashPhoneIdentifier(normOwner);
    return {
      ...sealed,
      mimeType: mimeType || 'image/jpeg',
      ownerPhoneHash,
    };
  } catch {
    return null;
  }
}

export async function decryptReceiptImage(
  encrypted: EncryptedReceiptImage,
  groupId: string,
  inviteCode: string,
  adminPhone: string,
  ownerPhone: string,
  viewerPhone: string
): Promise<string | null> {
  try {
    const normAdmin = normalizeLibyanPhone(adminPhone);
    const normOwner = normalizeLibyanPhone(ownerPhone);
    const normViewer = normalizeLibyanPhone(viewerPhone);

    // Strict access control: only receipt owner or group admin may decrypt
    if (!normViewer || (normViewer !== normOwner && normViewer !== normAdmin)) {
      return null;
    }

    const expectedOwnerHash = await hashPhoneIdentifier(normOwner);
    if (!constantTimeEqual(encrypted.ownerPhoneHash, expectedOwnerHash)) {
      return null;
    }

    const cleanCode = inviteCode.trim().toUpperCase();
    const secret = `${RECEIPT_CONTEXT}|${groupId}|${cleanCode}|${normAdmin}|${normOwner}`;
    const salt = `RCP_SALT:${groupId}:${normOwner}`;
    const plain = await unsealJson<{ dataUrl: string }>(encrypted, secret, salt, 60_000);
    if (!plain || !isSafeImageDataUrl(plain.dataUrl)) return null;
    return plain.dataUrl;
  } catch {
    return null;
  }
}

export function canUserAccessReceiptImage(params: {
  viewerPhone?: string;
  adminPhone?: string;
  ownerPhone?: string;
}): boolean {
  const viewer = normalizeLibyanPhone(params.viewerPhone || '');
  const admin = normalizeLibyanPhone(params.adminPhone || '');
  const owner = normalizeLibyanPhone(params.ownerPhone || '');
  if (!viewer) return false;
  return (Boolean(owner) && viewer === owner) || (Boolean(admin) && viewer === admin);
}

/* ---------------- Passphrase-Protected Encrypted Backup & Restore ---------------- */

const BACKUP_FORMAT_TAG = 'jamiyati-backup-v1';
const BACKUP_CONTEXT = 'JMYT-2027-PORTABLE-BACKUP-v1';

interface BackupInnerEnvelope {
  v: 1;
  exportedAt: string;
  integrityDigest: string;
  groups: GroupData[];
  activeGroupId: string;
  customSuggestions: string[];
}

export async function encryptBackupBundle(
  state: PersistedState,
  passphrase: string
): Promise<{ ok: true; json: string } | { ok: false; reason: 'weak_passphrase' | 'crypto_error' }> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    return { ok: false, reason: 'weak_passphrase' };
  }
  try {
    const cleanedGroups: GroupData[] = state.groups.map((g) => ({
      ...g,
      receipts: g.receipts.map((r) => {
        const { imageDataUrl: _stripPlain, ...rest } = r;
        return rest;
      }),
    }));
    const integrityDigest = await computeGroupsIntegrityDigest(cleanedGroups);
    const inner: BackupInnerEnvelope = {
      v: 1,
      exportedAt: new Date().toISOString(),
      integrityDigest,
      groups: cleanedGroups,
      activeGroupId: state.activeGroupId,
      customSuggestions: (state.customSuggestions || []).map((s) => sanitizePlainText(s, 120)).filter(Boolean),
    };
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const salt = bytesToBase64Url(saltBytes);
    const secret = `${BACKUP_CONTEXT}|${cleanPass}`;
    const payload = await sealJson(inner, secret, `BACKUP_SALT:${salt}`, 120_000);
    return {
      ok: true,
      json: JSON.stringify({
        format: BACKUP_FORMAT_TAG,
        salt,
        payload,
      }),
    };
  } catch {
    return { ok: false, reason: 'crypto_error' };
  }
}

export async function decryptBackupBundle(
  rawJson: string,
  passphrase: string
): Promise<
  | {
      ok: true;
      groups: GroupData[];
      activeGroupId: string;
      customSuggestions: string[];
      exportedAt: string;
    }
  | { ok: false; reason: 'invalid_format' | 'wrong_passphrase' | 'tampered' | 'too_large' }
> {
  if (!rawJson || rawJson.length > 20 * 1024 * 1024) {
    return { ok: false, reason: 'too_large' };
  }
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    return { ok: false, reason: 'wrong_passphrase' };
  }
  try {
    const parsed = JSON.parse(rawJson) as {
      format?: string;
      salt?: string;
      payload?: EncryptedPayload;
    };
    if (
      !parsed ||
      parsed.format !== BACKUP_FORMAT_TAG ||
      typeof parsed.salt !== 'string' ||
      !parsed.salt ||
      !parsed.payload
    ) {
      return { ok: false, reason: 'invalid_format' };
    }
    const secret = `${BACKUP_CONTEXT}|${cleanPass}`;
    const inner = await unsealJson<BackupInnerEnvelope>(
      parsed.payload,
      secret,
      `BACKUP_SALT:${parsed.salt}`,
      120_000
    );
    if (!inner || inner.v !== 1 || !Array.isArray(inner.groups)) {
      return { ok: false, reason: 'wrong_passphrase' };
    }
    const recomputed = await computeGroupsIntegrityDigest(inner.groups);
    if (!constantTimeEqual(recomputed, inner.integrityDigest)) {
      return { ok: false, reason: 'tampered' };
    }

    // Sanitize all user-facing strings on restore to guarantee defense-in-depth
    const safeGroups: GroupData[] = inner.groups.map((g) => ({
      ...g,
      name: sanitizePlainText(g.name, 100),
      adminName: sanitizePlainText(g.adminName, 80),
      cycleLabelAr: sanitizePlainText(g.cycleLabelAr, 80),
      cycleLabelEn: sanitizePlainText(g.cycleLabelEn, 80),
      members: (g.members || []).map((m) => ({
        ...m,
        name: sanitizePlainText(m.name, 80),
        region: m.region ? sanitizePlainText(m.region, 40) : undefined,
        payoutReceiptNote: m.payoutReceiptNote ? sanitizePlainText(m.payoutReceiptNote, 220) : undefined,
      })),
      receipts: (g.receipts || []).map((r) => {
        const { imageDataUrl: _stripPlain, ...rest } = r;
        return {
          ...rest,
          memberName: sanitizePlainText(r.memberName, 80),
          bankName: r.bankName ? sanitizePlainText(r.bankName, 100) : undefined,
          reference: r.reference ? sanitizePlainText(r.reference, 80) : undefined,
          note: r.note ? sanitizePlainText(r.note, 240) : undefined,
          ocrSummary: r.ocrSummary ? sanitizePlainText(r.ocrSummary, 240) : undefined,
        };
      }),
      messages: (g.messages || []).map((msg) => ({
        ...msg,
        senderName: sanitizePlainText(msg.senderName, 80),
        text: msg.text ? sanitizePlainText(msg.text, 1000) : undefined,
      })),
      archivedCycles: Array.isArray(g.archivedCycles)
        ? g.archivedCycles.map((cyc) => ({
            ...cyc,
            cycleLabelAr: sanitizePlainText(cyc.cycleLabelAr, 80),
            cycleLabelEn: sanitizePlainText(cyc.cycleLabelEn, 80),
            membersSnapshot: (cyc.membersSnapshot || []).map((ms) => ({
              ...ms,
              name: sanitizePlainText(ms.name, 80),
              region: ms.region ? sanitizePlainText(ms.region, 40) : undefined,
            })),
          }))
        : [],
    }));

    return {
      ok: true,
      groups: safeGroups,
      activeGroupId:
        typeof inner.activeGroupId === 'string' && safeGroups.some((g) => g.id === inner.activeGroupId)
          ? inner.activeGroupId
          : safeGroups[0]?.id || '',
      customSuggestions: Array.isArray(inner.customSuggestions)
        ? inner.customSuggestions.map((s) => sanitizePlainText(String(s), 120)).filter(Boolean)
        : [],
      exportedAt: inner.exportedAt || new Date().toISOString(),
    };
  } catch {
    return { ok: false, reason: 'invalid_format' };
  }
}

