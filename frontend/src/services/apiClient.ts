import type {
  AccountItem,
  AuthStatus,
  CandlesResponse,
  CommissionItem,
  ConnectPayload,
  ExchangeRateInfo,
  HoldingItem,
  SimulationRequest,
  SimulationResponse,
  StockSearchItem,
} from '@toss-sim/shared';

const STORAGE_APP_KEY = 'toss_sim_app_access_key';
const STORAGE_API_BASE = 'toss_sim_api_base_url';

function readStorage(key: string): string {
  try {
    return typeof localStorage !== 'undefined' ? (localStorage.getItem(key) ?? '') : '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

/**
 * Platform-agnostic API client.
 * - Web dev: defaults to relative `/api/...` via Vite proxy.
 * - Cloud / Desktop (Tauri/Electron) / Android (Capacitor): configure `VITE_API_BASE_URL`
 *   or call `setApiBaseUrl(...)` at runtime.
 * - Cloud security: automatically sends `X-App-Key` when `APP_ACCESS_KEY` is enabled on the backend.
 */
let runtimeBaseUrl = (
  readStorage(STORAGE_API_BASE) ||
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  ''
).replace(/\/+$/, '');

let runtimeAppKey = readStorage(STORAGE_APP_KEY);

export function setApiBaseUrl(url: string): void {
  runtimeBaseUrl = url.trim().replace(/\/+$/, '');
  writeStorage(STORAGE_API_BASE, runtimeBaseUrl);
}

export function getApiBaseUrl(): string {
  return runtimeBaseUrl;
}

export function setAppAccessKey(key: string): void {
  runtimeAppKey = key.trim();
  writeStorage(STORAGE_APP_KEY, runtimeAppKey);
}

export function getAppAccessKey(): string {
  return runtimeAppKey;
}

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string> | undefined) || {}),
  };
  if (runtimeAppKey) {
    headers['X-App-Key'] = runtimeAppKey;
  }

  const res = await fetch(`${runtimeBaseUrl}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errObj = data as { error?: string; detail?: string; code?: string } | null;
    const msg =
      errObj?.error ||
      (typeof errObj?.detail === 'string' ? errObj.detail : null) ||
      `요청 실패 (HTTP ${res.status})`;
    throw new ApiClientError(msg, res.status, errObj?.code);
  }

  return data as T;
}

export const api = {
  checkAccess: () => request<{ required: boolean; valid: boolean }>('/api/auth/access-check'),
  getAuthStatus: () => request<AuthStatus>('/api/auth/status'),
  getPublicIp: () => request<{ ip: string | null }>('/api/auth/public-ip'),
  connectToss: (payload: ConnectPayload) =>
    request<AuthStatus>('/api/auth/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  disconnectToss: () =>
    request<AuthStatus>('/api/auth/disconnect', { method: 'POST' }),

  searchStocks: (q: string, market: 'ALL' | 'KR' | 'US' = 'ALL') =>
    request<StockSearchItem[]>(
      `/api/market/search?q=${encodeURIComponent(q)}&market=${market}&limit=25`,
    ),
  getCandles: (symbol: string, days = 365, adjusted = true) =>
    request<CandlesResponse>(
      `/api/market/candles?symbol=${encodeURIComponent(symbol)}&interval=1d&days=${days}&adjusted=${adjusted}`,
    ),
  getExchangeRate: (dateTime?: string) => {
    const q = dateTime ? `&date_time=${encodeURIComponent(dateTime)}` : '';
    return request<ExchangeRateInfo>(
      `/api/market/exchange-rate?base=USD&quote=KRW${q}`,
    );
  },

  getAccounts: () => request<AccountItem[]>('/api/account/accounts'),
  selectAccount: (accountSeq: number) =>
    request<{ account_seq: number }>(`/api/account/select/${accountSeq}`, {
      method: 'POST',
    }),
  getHoldings: () => request<HoldingItem[]>('/api/account/holdings'),
  getCommissions: () => request<CommissionItem[]>('/api/account/commissions'),

  simulate: (payload: SimulationRequest) =>
    request<SimulationResponse>('/api/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
