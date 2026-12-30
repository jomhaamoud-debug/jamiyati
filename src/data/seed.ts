import { PersistedState } from '../types';

export const APP_ICON_SRC = '/pwa-512x512.png?v=2';
export const CARD_TEXTURE_SRC = '/src/assets/images/royal_card_texture_1798600108637.jpg';

const nowIso = () => new Date().toISOString();

export function createInitialSeedState(): PersistedState {
  return {
    session: null,
    activeGroupId: '',
    groups: [],
    featurePoll: [
      {
        id: 'feat-budget',
        labelAr: 'حاسبة تقسيم الميزانية والمصروفات',
        labelEn: 'Budget & expense splitter calculator',
        votes: 0,
      },
      {
        id: 'feat-sms',
        labelAr: 'تنبيهات SMS تلقائية قبل موعد السداد',
        labelEn: 'Automatic SMS due-date reminders',
        votes: 0,
      },
      {
        id: 'feat-savings',
        labelAr: 'ربط حسابات الادخار والأهداف الشخصية',
        labelEn: 'Personal savings goals & wallet tracker',
        votes: 0,
      },
    ],
    customSuggestions: [],
    registeredUsers: [],
    upgradeRequests: [],
    settings: {
      language: 'ar',
      appLockEnabled: false,
      pinCode: '1234',
      planTier: 'free',
      starRating: 0,
      lastSyncedAt: nowIso(),
      displayScaleEnabled: false,
      displayScale: 100,
    },
  };
}
