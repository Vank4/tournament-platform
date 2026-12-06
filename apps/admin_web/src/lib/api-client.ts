import { createTournamentClient } from '@tournament/api-contracts';
import type { paths, components } from '@tournament/api-contracts';

export type AdminMfaScope = 'STAFF' | 'OPERATOR_REVIEWER' | 'RULES_ADMIN';
export type AdminClearanceRole =
  | 'SUPREME_MASTER'
  | 'TREASURY_STAFF'
  | 'OPERATOR_REVIEWER'
  | 'RULES_ADMIN';

export interface AdminSessionInfo {
  authenticated: boolean;
  userId?: string;
  email?: string;
  username?: string;
  accountStatus?: string;
  mfaScope?: AdminMfaScope | null;
  clearanceRole?: AdminClearanceRole;
  mfaVerifiedUntil?: string | null;
}

const ADMIN_SESSION_STORAGE_KEY = 'tvp_admin_master_session_v25';

let memoryAdminToken: string | undefined = undefined;
let memoryRefreshToken: string | undefined = undefined;
let currentSession: AdminSessionInfo = { authenticated: false };
let storageHydrated = false;
const sessionListeners = new Set<(session: AdminSessionInfo) => void>();

function hydrateSessionFromStorage(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      token?: string;
      session?: AdminSessionInfo;
    };
    if (parsed?.session?.authenticated) {
      memoryAdminToken = parsed.token || 'master-local-token';
      currentSession = {
        ...parsed.session,
        authenticated: true,
      };
    }
  } catch {
    // Ignore storage parse error
  }
}

function persistSessionToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    if (currentSession.authenticated) {
      window.localStorage.setItem(
        ADMIN_SESSION_STORAGE_KEY,
        JSON.stringify({
          token: memoryAdminToken || 'master-local-token',
          session: currentSession,
        })
      );
    } else {
      window.localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

function notifySessionListeners(): void {
  persistSessionToStorage();
  const snapshot = { ...currentSession };
  sessionListeners.forEach((listener) => listener(snapshot));
}

export function getAdminToken(): string | undefined {
  hydrateSessionFromStorage();
  return memoryAdminToken;
}

export function getAdminSession(): AdminSessionInfo {
  hydrateSessionFromStorage();
  return { ...currentSession };
}

export function subscribeAdminSession(listener: (session: AdminSessionInfo) => void): () => void {
  hydrateSessionFromStorage();
  sessionListeners.add(listener);
  listener({ ...currentSession });
  return () => {
    sessionListeners.delete(listener);
  };
}

export function setAdminToken(token: string, sessionPatch?: Partial<AdminSessionInfo>): void {
  hydrateSessionFromStorage();
  memoryAdminToken = token;
  currentSession = {
    ...currentSession,
    authenticated: Boolean(token),
    ...sessionPatch,
  };
  notifySessionListeners();
}

export function clearAdminToken(): void {
  memoryAdminToken = undefined;
  memoryRefreshToken = undefined;
  currentSession = { authenticated: false };
  notifySessionListeners();
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3000/api/v1';

/**
 * Dev-only bypass flag (Master Passkey & local role switching).
 * Strictly disabled in Production builds (`NODE_ENV === 'production'`) unless explicitly opted-in for staging.
 */
export function isDevBypassAllowed(): boolean {
  if (process.env.NEXT_PUBLIC_ENABLE_DEV_BYPASS === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

/**
 * Typed client dành cho Admin Web kết nối backend API theo @tournament/api-contracts
 */
export const adminApi = createTournamentClient({
  baseUrl: API_BASE_URL,
  getAccessToken: () => getAdminToken(),
});

/**
 * Unified authenticated fetch helper for Admin Web mutations & queries
 * Automatically attaches Bearer JWT + Idempotency-Key for write methods.
 */
export async function adminFetchJson<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
    timeoutMs?: number;
  } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const method = options.method || 'GET';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (method !== 'GET') {
    headers['Idempotency-Key'] =
      options.idempotencyKey ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `adm-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  }

  try {
    const res = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${normalizedPath}`, {
      method,
      headers,
      cache: 'no-store',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal:
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(options.timeoutMs ?? 8000)
          : undefined,
    });

    let payload: any = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          payload?.error?.message ||
          payload?.message ||
          `HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: (payload?.data !== undefined ? payload.data : payload) as T,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function checkBackendApiHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal:
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(1800)
          : undefined,
    });
    return res.status > 0;
  } catch {
    return false;
  }
}

export async function loginAdminWithCredentials(params: {
  email: string;
  password: string;
  mfaCode?: string;
  mfaScope?: AdminMfaScope;
}): Promise<{ ok: boolean; error?: string; session: AdminSessionInfo }> {
  try {
    const loginRes = await adminApi.POST('/auth/login', {
      body: {
        email: params.email.trim(),
        password: params.password,
      },
    });

    const token = loginRes.data?.data?.access_token;
    const refresh = loginRes.data?.data?.refresh_token;
    if (!token) {
      const errObj = loginRes.error as { error?: { message?: string } } | undefined;
      return {
        ok: false,
        error: errObj?.error?.message || 'Thông tin đăng nhập không hợp lệ hoặc tài khoản chưa kích hoạt.',
        session: getAdminSession(),
      };
    }

    memoryAdminToken = token;
    memoryRefreshToken = refresh;

    const meRes = await adminApi.GET('/users/me');
    const profile = meRes.data?.data;

    let mfaScope: AdminMfaScope | null = null;
    let mfaVerifiedUntil: string | null = null;

    if (params.mfaCode && params.mfaCode.trim().length > 0) {
      const scope = params.mfaScope || 'STAFF';
      const stepUp = await verifyAdminStepUpMfa(params.mfaCode.trim(), scope, false);
      if (!stepUp.ok) {
        await adminApi.POST('/auth/logout').catch(() => undefined);
        clearAdminToken();
        return {
          ok: false,
          error: stepUp.error || 'Mã xác thực MFA không hợp lệ hoặc tài khoản chưa được cấp quyền tương ứng.',
          session: getAdminSession(),
        };
      }
      mfaScope = scope;
      mfaVerifiedUntil = stepUp.verifiedUntil || null;
    }

    currentSession = {
      authenticated: true,
      userId: profile?.id,
      email: profile?.email || params.email.trim(),
      username: profile?.username || params.email.trim().split('@')[0],
      accountStatus: profile?.account_status || 'ACTIVE',
      mfaScope,
      mfaVerifiedUntil,
    };
    notifySessionListeners();

    return { ok: true, session: getAdminSession() };
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ xác thực API (:3000). Kiểm tra dịch vụ dev:api và Redis.',
      session: getAdminSession(),
    };
  }
}

export async function verifyAdminStepUpMfa(
  code: string,
  scope: AdminMfaScope = 'STAFF',
  notify = true
): Promise<{ ok: boolean; verifiedUntil?: string; error?: string }> {
  if (!memoryAdminToken) {
    return { ok: false, error: 'Vui lòng đăng nhập phiên Admin trước khi xác thực MFA.' };
  }

  try {
    const cleanCode = code.trim();
    if (scope === 'OPERATOR_REVIEWER') {
      const res = await adminApi.POST('/admin/operator/auth/step-up', {
        body: { code: cleanCode },
      });
      if (res.data?.success) {
        const verifiedUntil = res.data.data?.verified_until;
        currentSession = {
          ...currentSession,
          mfaScope: scope,
          mfaVerifiedUntil: verifiedUntil || null,
        };
        if (notify) notifySessionListeners();
        return { ok: true, verifiedUntil };
      }
      const errObj = res.error as { error?: { message?: string } } | undefined;
      return { ok: false, error: errObj?.error?.message || 'Không thể xác thực MFA quyền Operator Reviewer.' };
    }

    if (scope === 'RULES_ADMIN') {
      const res = await adminApi.POST('/admin/auth/step-up', {
        body: { code: cleanCode },
      });
      if (res.data?.success) {
        const verifiedUntil = res.data.data?.verified_until;
        currentSession = {
          ...currentSession,
          mfaScope: scope,
          mfaVerifiedUntil: verifiedUntil || null,
        };
        if (notify) notifySessionListeners();
        return { ok: true, verifiedUntil };
      }
      const errObj = res.error as { error?: { message?: string } } | undefined;
      return { ok: false, error: errObj?.error?.message || 'Không thể xác thực MFA quyền Rules Admin.' };
    }

    const res = await adminApi.POST('/admin/staff/auth/step-up', {
      body: { code: cleanCode },
    });
    if (res.data?.success) {
      const verifiedUntil = res.data.data?.verified_until;
      currentSession = {
        ...currentSession,
        mfaScope: 'STAFF',
        mfaVerifiedUntil: verifiedUntil || null,
      };
      if (notify) notifySessionListeners();
      return { ok: true, verifiedUntil };
    }
    const errObj = res.error as { error?: { message?: string } } | undefined;
    return { ok: false, error: errObj?.error?.message || 'Mã TOTP 6 chữ số không hợp lệ hoặc đã được sử dụng.' };
  } catch {
    return { ok: false, error: 'Không thể kết nối dịch vụ xác thực Step-Up MFA.' };
  }
}

export async function logoutAdminSession(): Promise<void> {
  try {
    if (memoryAdminToken) {
      await adminApi.POST('/auth/logout');
    }
  } catch {
    // Ignore network error on session cleanup
  } finally {
    clearAdminToken();
  }
}

export type ApiPaths = paths;
export type ApiComponents = components;

export interface AdminDbSyncResponse<T = any> {
  apiRunning: boolean;
  dbConnected: boolean;
  data?: T;
  message?: string;
}

/**
 * Fetches live PostgreSQL data via Next.js Server Route (/api/db-sync) ONLY when the Backend API (:3000) is running.
 * When developing/designing UI offline (API not running), returns { apiRunning: false, dbConnected: false }
 * so all UI components seamlessly preserve their rich mock design state.
 */
export async function fetchAdminDbSync<T = any>(
  section: 'all' | 'overview' | 'competition' | 'operators' | 'moderation' | 'finance' | 'season' | 'compliance' = 'all'
): Promise<AdminDbSyncResponse<T>> {
  try {
    const token = getAdminToken();
    const res = await fetch(`/api/db-sync?section=${encodeURIComponent(section)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) {
      return { apiRunning: false, dbConnected: false };
    }
    return (await res.json()) as AdminDbSyncResponse<T>;
  } catch {
    return { apiRunning: false, dbConnected: false };
  }
}

export async function postAdminDbSync(payload: Record<string, unknown>): Promise<{
  ok: boolean;
  apiRunning: boolean;
  dbConnected: boolean;
}> {
  try {
    const token = getAdminToken();
    const res = await fetch('/api/db-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, apiRunning: false, dbConnected: false };
    }
    return await res.json();
  } catch {
    return { ok: false, apiRunning: false, dbConnected: false };
  }
}

