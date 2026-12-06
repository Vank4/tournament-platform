'use client';

export interface AdminPreferences {
  layoutMode: 'sidebar' | 'topbar';
  showHologramStage: boolean;
  showBottomTicker: boolean;
  smoothMotionEnabled: boolean;
  autoBootAiOnLoad: boolean;
  autoCollapseBubbleOnSelect: boolean;
  telemetryIntervalSec: 5 | 10 | 30;
  l2DisputeSiren: boolean;
  antiTamperAlert: boolean;
  soundEnabled: boolean;
  bgmEnabled: boolean;
  bgmVolume: number;
  bgmAutoDuckingEnabled: boolean;
}

export interface MasterProfileSaved {
  displayName: string;
  callsign: string;
  adminCode: string;
  clearanceTier: string;
  email: string;
  hotline: string;
  discordTag: string;
  primaryNode: string;
  dutyState: 'ONLINE' | 'STANDBY' | 'DND';
  bio: string;
  selectedPresetId: string;
  customAvatarUrl: string | null;
}

const PREFS_STORAGE_KEY = 'tvp_admin_preferences_v25';
const PROFILE_STORAGE_KEY = 'tvp_admin_master_profile_v25';

export const DEFAULT_ADMIN_PREFERENCES: AdminPreferences = {
  layoutMode: 'sidebar',
  showHologramStage: true,
  showBottomTicker: true,
  smoothMotionEnabled: true,
  autoBootAiOnLoad: true,
  autoCollapseBubbleOnSelect: true,
  telemetryIntervalSec: 10,
  l2DisputeSiren: true,
  antiTamperAlert: true,
  soundEnabled: true,
  bgmEnabled: true,
  bgmVolume: 0.24,
  bgmAutoDuckingEnabled: true,
};

let currentPrefs: AdminPreferences = { ...DEFAULT_ADMIN_PREFERENCES };
let hydrated = false;
const listeners = new Set<(prefs: AdminPreferences) => void>();

function hydratePreferences(): void {
  if (hydrated || typeof window === 'undefined') return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<AdminPreferences>;
    currentPrefs = {
      ...DEFAULT_ADMIN_PREFERENCES,
      ...parsed,
    };
  } catch {
    // Ignore malformed storage
  }
}

export function getAdminPreferences(): AdminPreferences {
  hydratePreferences();
  return { ...currentPrefs };
}

export function updateAdminPreferences(patch: Partial<AdminPreferences>): AdminPreferences {
  hydratePreferences();
  currentPrefs = {
    ...currentPrefs,
    ...patch,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(currentPrefs));
    } catch {
      // Ignore quota errors
    }
  }
  const snapshot = { ...currentPrefs };
  listeners.forEach((cb) => cb(snapshot));
  return snapshot;
}

export function subscribeAdminPreferences(cb: (prefs: AdminPreferences) => void): () => void {
  hydratePreferences();
  listeners.add(cb);
  cb({ ...currentPrefs });
  return () => {
    listeners.delete(cb);
  };
}

export function loadSavedMasterProfile<T extends Partial<MasterProfileSaved>>(fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<T>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function saveMasterProfile(data: Partial<MasterProfileSaved>): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadSavedMasterProfile<Partial<MasterProfileSaved>>({});
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ ...existing, ...data }));
  } catch {
    // Ignore quota errors
  }
}

