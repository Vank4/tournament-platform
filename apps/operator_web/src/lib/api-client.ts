import { createTournamentClient } from '@tournament/api-contracts';
import type { paths, components } from '@tournament/api-contracts';

export interface OperatorSessionInfo {
  authenticated: boolean;
  userId?: string;
  email?: string;
  username?: string;
  accountStatus?: string;
  operatorStatus?: string;
  canReceiveAssignments?: boolean;
}

let memoryToken: string | undefined = undefined;
let memoryRefreshToken: string | undefined = undefined;
let currentOperatorSession: OperatorSessionInfo = { authenticated: false };
const operatorListeners = new Set<(session: OperatorSessionInfo) => void>();

function notifyOperatorListeners(): void {
  const snapshot = { ...currentOperatorSession };
  operatorListeners.forEach((listener) => listener(snapshot));
}

export function getOperatorToken(): string | undefined {
  return memoryToken;
}

export function getOperatorSession(): OperatorSessionInfo {
  return { ...currentOperatorSession };
}

export function subscribeOperatorSession(listener: (session: OperatorSessionInfo) => void): () => void {
  operatorListeners.add(listener);
  listener({ ...currentOperatorSession });
  return () => {
    operatorListeners.delete(listener);
  };
}

export function setOperatorToken(token: string, sessionPatch?: Partial<OperatorSessionInfo>): void {
  memoryToken = token;
  currentOperatorSession = {
    ...currentOperatorSession,
    authenticated: Boolean(token),
    ...sessionPatch,
  };
  notifyOperatorListeners();
}

export function clearOperatorToken(): void {
  memoryToken = undefined;
  memoryRefreshToken = undefined;
  currentOperatorSession = { authenticated: false };
  notifyOperatorListeners();
}

/**
 * Typed client kết nối backend API theo hợp đồng @tournament/api-contracts
 */
export const operatorApi = createTournamentClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:3000/api/v1',
  getAccessToken: () => getOperatorToken(),
});

export async function loginOperatorWithCredentials(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; error?: string; session: OperatorSessionInfo }> {
  try {
    const loginRes = await operatorApi.POST('/auth/login', {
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
        session: getOperatorSession(),
      };
    }

    memoryToken = token;
    memoryRefreshToken = refresh;

    const [meRes, opProfileRes] = await Promise.allSettled([
      operatorApi.GET('/users/me'),
      operatorApi.GET('/operator/me/profile'),
    ]);

    const userData = meRes.status === 'fulfilled' ? meRes.value.data?.data : undefined;
    const opData = opProfileRes.status === 'fulfilled' ? opProfileRes.value.data?.data : undefined;

    currentOperatorSession = {
      authenticated: true,
      userId: userData?.id,
      email: userData?.email || params.email.trim(),
      username: userData?.username || params.email.trim().split('@')[0],
      accountStatus: userData?.account_status || 'ACTIVE',
      operatorStatus: opData?.trust_tier || opData?.profile_status || 'QUALIFIED',
      canReceiveAssignments: opData?.can_receive_assignments ?? true,
    };
    notifyOperatorListeners();

    return { ok: true, session: getOperatorSession() };
  } catch {
    return {
      ok: false,
      error: 'Không thể kết nối máy chủ xác thực API (:3000). Kiểm tra dịch vụ dev:api và Redis.',
      session: getOperatorSession(),
    };
  }
}

export async function logoutOperatorSession(): Promise<void> {
  try {
    if (memoryToken) {
      await operatorApi.POST('/auth/logout');
    }
  } catch {
    // Ignore network errors during session cleanup
  } finally {
    clearOperatorToken();
  }
}

export type ApiPaths = paths;
export type ApiComponents = components;

export interface OperatorDbSyncResponse {
  apiRunning: boolean;
  dbConnected: boolean;
  timestamp?: string;
  data?: Record<string, any>;
}

export async function fetchOperatorDbSync(
  section: 'all' | 'overview' | 'operations' | 'assignments' | 'reputation' = 'all'
): Promise<OperatorDbSyncResponse> {
  try {
    const res = await fetch(`/api/db-sync?section=${encodeURIComponent(section)}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return { apiRunning: false, dbConnected: false };
    }
    return (await res.json()) as OperatorDbSyncResponse;
  } catch {
    return { apiRunning: false, dbConnected: false };
  }
}

export async function postOperatorDbSync(
  action: string,
  payload?: Record<string, any>
): Promise<{ apiRunning: boolean; dbConnected: boolean; persisted: boolean }> {
  try {
    const res = await fetch('/api/db-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
    if (!res.ok) {
      return { apiRunning: false, dbConnected: false, persisted: false };
    }
    return await res.json();
  } catch {
    return { apiRunning: false, dbConnected: false, persisted: false };
  }
}

