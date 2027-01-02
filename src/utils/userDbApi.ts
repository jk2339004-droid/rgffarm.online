import type { DepositWithdrawRequest, ManagedUser } from '../types/rgf';
import { markGlobalRateLimited } from './syncQueue';

const USER_TOKEN_KEY = 'rgf_user_session_token_v1';
const PUBLIC_FEED_CACHE_KEY = 'rgf_public_feed_cache_v1';

export interface ServerUserSummary {
  total: number;
  active: number;
  banned: number;
  paid: number;
  free: number;
  totalWalletBalance: number;
  totalEarnings: number;
}

export interface ServerPaginationMeta {
  limit: number;
  offset: number;
  total: number;
  hasMore: boolean;
}

interface SafeJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  code?: string;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}

async function safeFetchJson<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'Request failed. Please try again.'
): Promise<SafeJsonResult<T>> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    const snippet = (await res.text().catch(() => '')).slice(0, 4000).toLowerCase();
    const isCfRateLimit =
      res.status === 429 ||
      snippet.includes('error 1027') ||
      snippet.includes('temporarily rate limited') ||
      (snippet.includes('d1') && snippet.includes('limit'));
    if (isCfRateLimit) {
      const msg =
        'Cloudflare Free Plan daily limit reached (Error 1027). Data is cached locally & will auto-sync after reset or upgrade.';
      markGlobalRateLimited(60_000, msg);
      return {
        ok: false,
        status: 429,
        data: {} as T,
        error: msg,
        code: 'CF_RATE_LIMITED',
        isRateLimited: true,
        backendUnavailable: true
      };
    }
    const isProxyErr =
      res.status === 404 ||
      res.status === 405 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504;
    return {
      ok: false,
      status: res.status,
      data: {} as T,
      error: isProxyErr
        ? 'Server API is temporarily unavailable. Please retry shortly.'
        : 'Server returned an unexpected response. Please retry.',
      backendUnavailable: true
    };
  }

  const data = (await res.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
    code?: string;
  };
  const code = typeof data?.code === 'string' ? data.code : undefined;
  const isRateLimited =
    res.status === 429 ||
    code === 'D1_LIMIT_EXCEEDED' ||
    code === 'CF_RATE_LIMITED';

  if (isRateLimited) {
    const msg =
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : 'Cloudflare D1 daily read limit reached (429). Cached view active; updates will sync shortly.';
    markGlobalRateLimited(60_000, msg);
    return {
      ok: false,
      status: 429,
      data,
      error: msg,
      code: code || 'D1_LIMIT_EXCEEDED',
      isRateLimited: true
    };
  }

  const isProxyErr =
    res.status === 502 || res.status === 503 || res.status === 504;

  return {
    ok: Boolean(res.ok && data?.ok !== false),
    status: res.status,
    data,
    error:
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : !res.ok
        ? `${fallbackError} (HTTP ${res.status})`
        : undefined,
    code,
    backendUnavailable: isProxyErr && !data?.error
  };
}

export function getStoredUserSessionToken(): string | null {
  try {
    return localStorage.getItem(USER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredUserSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(USER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(USER_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function buildAdminHeaders(adminToken: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'rgf-admin'
  };
  if (adminToken && adminToken !== 'cookie-session') {
    headers.Authorization = `Bearer ${adminToken}`;
  }
  return headers;
}

function buildUserHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'rgf-user'
  };
  const tok = getStoredUserSessionToken();
  if (tok) {
    headers.Authorization = `Bearer ${tok}`;
  }
  return headers;
}

export async function registerUserOnServer(payload: {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  password: string;
  fundPassword: string;
  referralCode: string;
  avatarLogo: string;
  createdAt: string;
}): Promise<{
  ok: boolean;
  user?: ManagedUser;
  token?: string;
  error?: string;
  code?: string;
  status?: number;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rgf-user' },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      user?: ManagedUser;
      token?: string;
      error?: string;
      code?: string;
    }>(res, 'Registration failed');
    if (parsed.data?.token) {
      setStoredUserSessionToken(String(parsed.data.token));
    }
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      user: parsed.data?.user,
      token: parsed.data?.token,
      error: parsed.error,
      code: parsed.code,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return {
      ok: false,
      backendUnavailable: true,
      error: 'Network error while saving account.'
    };
  }
}

export interface UserDailyProgressPayload {
  dateKey: string;
  earned: number;
  roundsDone: number;
}

export async function loginUserOnServer(
  identifier: string,
  password: string
): Promise<{
  ok: boolean;
  user?: ManagedUser;
  requests?: DepositWithdrawRequest[];
  dailyProgress?: UserDailyProgressPayload;
  token?: string;
  error?: string;
  status?: number;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rgf-user' },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ identifier, password })
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      user?: ManagedUser;
      requests?: DepositWithdrawRequest[];
      dailyProgress?: UserDailyProgressPayload;
      token?: string;
      error?: string;
    }>(res, 'Sign in failed');
    if (parsed.data?.token) {
      setStoredUserSessionToken(String(parsed.data.token));
    }
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      user: parsed.data?.user,
      requests: Array.isArray(parsed.data?.requests) ? parsed.data.requests : [],
      dailyProgress: parsed.data?.dailyProgress,
      token: parsed.data?.token,
      error: parsed.error,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error during sign in.' };
  }
}

export async function changeUserPasswordOnServer(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string; status?: number; isRateLimited?: boolean }> {
  if (!getStoredUserSessionToken()) return { ok: true };
  try {
    const res = await fetch('/api/users/change-password', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Password update failed'
    );
    if (parsed.backendUnavailable && !parsed.isRateLimited) {
      return { ok: true };
    }
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      error: parsed.error,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited
    };
  } catch {
    return { ok: true };
  }
}

export async function syncUserProfileToServerDetailed(
  profilePatch: Partial<ManagedUser>
): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  try {
    const res = await fetch('/api/users/sync', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      body: JSON.stringify(profilePatch)
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(res, 'Profile sync failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Network unreachable.' };
  }
}

export async function syncUserProfileToServer(
  profilePatch: Partial<ManagedUser>
): Promise<boolean> {
  const res = await syncUserProfileToServerDetailed(profilePatch);
  return res.ok;
}

export async function saveRequestToServerDetailed(
  reqItem: DepositWithdrawRequest
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  walletBalance?: number;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/requests', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      body: JSON.stringify(reqItem)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      error?: string;
      walletBalance?: number;
    }>(res, 'Request submission failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      error: parsed.error,
      walletBalance:
        typeof parsed.data?.walletBalance === 'number'
          ? parsed.data.walletBalance
          : undefined,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network unreachable.' };
  }
}

export async function saveRequestToServer(reqItem: DepositWithdrawRequest): Promise<boolean> {
  const res = await saveRequestToServerDetailed(reqItem);
  return res.ok;
}

export async function migrateLegacyPhoneDataToServer(
  users: ManagedUser[],
  requests: DepositWithdrawRequest[]
): Promise<{ ok: boolean; importedUsers?: number; importedRequests?: number; userIds?: string[] }> {
  try {
    const res = await fetch('/api/users/migrate-legacy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rgf-user' },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ users, requests })
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      importedUsers?: number;
      importedRequests?: number;
      userIds?: string[];
    }>(res, 'Migration failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      importedUsers: parsed.data?.importedUsers,
      importedRequests: parsed.data?.importedRequests,
      userIds: Array.isArray(parsed.data?.userIds) ? parsed.data.userIds : []
    };
  } catch {
    return { ok: false };
  }
}

export interface PublicSiteControlsPayload {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  showEntryNotices: boolean;
  requirePlanForTasks: boolean;
  requireDepositApproval: boolean;
  allowWithdrawals: boolean;
  allowRegistrations: boolean;
  allowDeposits: boolean;
  liveChatEnabled: boolean;
  cashCodesEnabled: boolean;
  allowCheckIn: boolean;
  allowBankBinding: boolean;
  dailySpinEnabled: boolean;
  moderatorApplicationsEnabled: boolean;
  planCloseAutoReturnEnabled: boolean;
  minDeposit: number;
  minWithdraw: number;
  closedDaysEnabled: boolean;
  closedDaysOfWeek: number[];
  closedDaysBlockIncome: boolean;
  closedDaysBlockWithdraw: boolean;
  closedDaysForceNow: boolean;
  closedDaysMessage: string;
  updatedAtMs?: number;
}

export interface ServerAppContentPayload {
  gateways?: Record<string, unknown>[];
  tiers?: Record<string, unknown>[];
  ranchTasks?: Record<string, unknown>[];
  cashCodes?: Record<string, unknown>[];
  moderatorApplications?: Record<string, unknown>[];
  managementRanks?: Record<string, unknown>[];
  planUpgradeReturns?: Record<string, unknown>[];
  publicCms?: Record<string, unknown>;
  updatedAtMs?: number;
}

function writePublicFeedCache(data: {
  controls?: PublicSiteControlsPayload | null;
  content?: ServerAppContentPayload | null;
}): void {
  try {
    const prevRaw = localStorage.getItem(PUBLIC_FEED_CACHE_KEY);
    const prev = prevRaw ? (JSON.parse(prevRaw) as Record<string, unknown>) : {};
    localStorage.setItem(
      PUBLIC_FEED_CACHE_KEY,
      JSON.stringify({
        controls: data.controls !== undefined ? data.controls : prev.controls ?? null,
        content: data.content !== undefined ? data.content : prev.content ?? null,
        savedAtMs: Date.now()
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function readPublicFeedCache(): {
  controls: PublicSiteControlsPayload | null;
  content: ServerAppContentPayload | null;
} {
  try {
    const raw = localStorage.getItem(PUBLIC_FEED_CACHE_KEY);
    if (!raw) return { controls: null, content: null };
    const parsed = JSON.parse(raw) as {
      controls?: PublicSiteControlsPayload | null;
      content?: ServerAppContentPayload | null;
    };
    return {
      controls: parsed?.controls || null,
      content: parsed?.content || null
    };
  } catch {
    return { controls: null, content: null };
  }
}

export async function fetchPublicFeed(): Promise<{
  ok: boolean;
  controls?: PublicSiteControlsPayload | null;
  content?: ServerAppContentPayload | null;
  serverNow?: number;
  fromCache?: boolean;
  isRateLimited?: boolean;
}> {
  try {
    const res = await fetch('/api/public/feed', {
      credentials: 'include',
      cache: 'default'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      controls?: PublicSiteControlsPayload | null;
      content?: ServerAppContentPayload | null;
      serverNow?: number;
    }>(res, 'Public feed unavailable');
    if (parsed.ok && parsed.data?.ok) {
      const controls = parsed.data.controls || null;
      const content = parsed.data.content || null;
      writePublicFeedCache({ controls, content });
      return {
        ok: true,
        controls,
        content,
        serverNow: typeof parsed.data.serverNow === 'number' ? parsed.data.serverNow : undefined
      };
    }
    const cached = readPublicFeedCache();
    if (cached.controls || cached.content) {
      return {
        ok: true,
        controls: cached.controls,
        content: cached.content,
        fromCache: true,
        isRateLimited: parsed.isRateLimited
      };
    }
    return { ok: false, isRateLimited: parsed.isRateLimited };
  } catch {
    const cached = readPublicFeedCache();
    if (cached.controls || cached.content) {
      return {
        ok: true,
        controls: cached.controls,
        content: cached.content,
        fromCache: true
      };
    }
    return { ok: false };
  }
}

export async function fetchMyServerAccount(): Promise<{
  ok: boolean;
  user?: ManagedUser;
  requests?: DepositWithdrawRequest[];
  dailyProgress?: UserDailyProgressPayload;
  status?: number;
  isRateLimited?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch('/api/users/me', {
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      user?: ManagedUser;
      requests?: DepositWithdrawRequest[];
      dailyProgress?: UserDailyProgressPayload;
    }>(res, 'Account refresh failed');
    if (!parsed.ok || !parsed.data?.ok) {
      return {
        ok: false,
        status: parsed.status,
        isRateLimited: parsed.isRateLimited,
        error: parsed.error
      };
    }
    return {
      ok: true,
      user: parsed.data.user,
      requests: Array.isArray(parsed.data.requests) ? parsed.data.requests : [],
      dailyProgress: parsed.data.dailyProgress
    };
  } catch {
    return { ok: false };
  }
}

export async function activatePlanOnServer(tierId: string): Promise<{
  ok: boolean;
  status?: number;
  user?: ManagedUser;
  closeReturnAmount?: number;
  spinsAwarded?: number;
  dailyProgress?: UserDailyProgressPayload;
  error?: string;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/plan/activate', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ tierId })
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      user?: ManagedUser;
      closeReturnAmount?: number;
      spinsAwarded?: number;
      dailyProgress?: UserDailyProgressPayload;
      error?: string;
    }>(res, 'Plan activation failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      user: parsed.data?.user,
      closeReturnAmount: parsed.data?.closeReturnAmount,
      spinsAwarded: parsed.data?.spinsAwarded,
      dailyProgress: parsed.data?.dailyProgress,
      error: parsed.error,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error activating plan.' };
  }
}

export async function completeTaskOnServer(payload: {
  amount?: number;
  mode?: 'task' | 'ranch_task' | 'claim';
}): Promise<{
  ok: boolean;
  status?: number;
  credited?: number;
  user?: ManagedUser;
  dailyProgress?: UserDailyProgressPayload;
  error?: string;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/tasks/complete', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      credited?: number;
      reward?: number;
      user?: ManagedUser;
      dailyProgress?: UserDailyProgressPayload;
      error?: string;
    }>(res, 'Task completion failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      credited: parsed.data?.credited ?? parsed.data?.reward,
      user: parsed.data?.user,
      dailyProgress: parsed.data?.dailyProgress,
      error: parsed.error,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error completing task.' };
  }
}

export async function spinWheelOnServer(requestedPrize?: number): Promise<{
  ok: boolean;
  status?: number;
  bonus?: number;
  user?: ManagedUser;
  error?: string;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/spin', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ requestedPrize })
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      bonus?: number;
      user?: ManagedUser;
      error?: string;
    }>(res, 'Spin failed');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      bonus: parsed.data?.bonus,
      user: parsed.data?.user,
      error: parsed.error,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error during spin.' };
  }
}

export async function fetchPublicSiteControls(): Promise<{
  ok: boolean;
  controls?: PublicSiteControlsPayload | null;
  fromCache?: boolean;
  isRateLimited?: boolean;
}> {
  try {
    const res = await fetch('/api/site/controls', {
      credentials: 'include',
      cache: 'default'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      controls?: PublicSiteControlsPayload | null;
    }>(res, 'Could not load site controls');
    if (parsed.ok && parsed.data?.ok) {
      const controls = parsed.data.controls || null;
      writePublicFeedCache({ controls });
      return { ok: true, controls };
    }
    const cached = readPublicFeedCache();
    if (cached.controls) {
      return { ok: true, controls: cached.controls, fromCache: true, isRateLimited: parsed.isRateLimited };
    }
    return { ok: false, isRateLimited: parsed.isRateLimited };
  } catch {
    const cached = readPublicFeedCache();
    if (cached.controls) {
      return { ok: true, controls: cached.controls, fromCache: true };
    }
    return { ok: false };
  }
}

export async function saveAdminSiteControls(
  adminToken: string | null,
  controls: Partial<PublicSiteControlsPayload>
): Promise<{
  ok: boolean;
  status?: number;
  controls?: PublicSiteControlsPayload;
  error?: string;
  isRateLimited?: boolean;
}> {
  if (!adminToken) return { ok: false, status: 401, error: 'Unlock Server Admin first to sync across all phones.' };
  try {
    const res = await fetch('/api/admin/site/controls', {
      method: 'PUT',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(controls)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      controls?: PublicSiteControlsPayload;
      error?: string;
    }>(res, 'Could not save site controls');
    if (parsed.ok && parsed.data?.controls) {
      writePublicFeedCache({ controls: parsed.data.controls });
    }
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      controls: parsed.data?.controls,
      error: parsed.error,
      isRateLimited: parsed.isRateLimited
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function fetchPublicAppContent(): Promise<{
  ok: boolean;
  content?: ServerAppContentPayload | null;
  fromCache?: boolean;
  isRateLimited?: boolean;
}> {
  try {
    const res = await fetch('/api/app/content', {
      credentials: 'include',
      cache: 'default'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      content?: ServerAppContentPayload | null;
    }>(res, 'Could not load app content');
    if (parsed.ok && parsed.data?.ok) {
      const content = parsed.data.content || null;
      writePublicFeedCache({ content });
      return { ok: true, content };
    }
    const cached = readPublicFeedCache();
    if (cached.content) {
      return { ok: true, content: cached.content, fromCache: true, isRateLimited: parsed.isRateLimited };
    }
    return { ok: false, isRateLimited: parsed.isRateLimited };
  } catch {
    const cached = readPublicFeedCache();
    if (cached.content) {
      return { ok: true, content: cached.content, fromCache: true };
    }
    return { ok: false };
  }
}

export async function fetchAdminAppContent(adminToken: string | null): Promise<{
  ok: boolean;
  content?: ServerAppContentPayload | null;
  isRateLimited?: boolean;
}> {
  if (!adminToken) return { ok: false };
  try {
    const res = await fetch('/api/admin/app/content', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      content?: ServerAppContentPayload | null;
    }>(res, 'Could not load admin content');
    if (!parsed.ok || !parsed.data?.ok) {
      return { ok: false, isRateLimited: parsed.isRateLimited };
    }
    return { ok: true, content: parsed.data.content || null };
  } catch {
    return { ok: false };
  }
}

export async function saveAdminAppContent(
  adminToken: string | null,
  payload: ServerAppContentPayload
): Promise<{
  ok: boolean;
  status?: number;
  updatedAtMs?: number;
  error?: string;
  isRateLimited?: boolean;
}> {
  if (!adminToken) return { ok: false, status: 401, error: 'Unlock Server Admin first.' };
  try {
    const res = await fetch('/api/admin/app/content', {
      method: 'PUT',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      updatedAtMs?: number;
      error?: string;
    }>(res, 'Could not save app content');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      updatedAtMs: parsed.data?.updatedAtMs,
      error: parsed.error,
      isRateLimited: parsed.isRateLimited
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function redeemCashCodeOnServer(code: string): Promise<{
  ok: boolean;
  code?: string;
  bonus?: number;
  walletBalance?: number;
  totalEarnings?: number;
  error?: string;
  status?: number;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  if (!getStoredUserSessionToken()) {
    return { ok: false, status: 401, error: 'Please sign in on the live server first.' };
  }
  try {
    const res = await fetch('/api/cash-codes/redeem', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ code })
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      code?: string;
      bonus?: number;
      walletBalance?: number;
      totalEarnings?: number;
      error?: string;
    }>(res, 'Could not redeem Cash Code');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      code: parsed.data?.code,
      bonus: parsed.data?.bonus,
      walletBalance: parsed.data?.walletBalance,
      totalEarnings: parsed.data?.totalEarnings,
      error: parsed.error,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error redeeming Cash Code.' };
  }
}

export async function submitModeratorAppOnServer(payload: {
  id: string;
  contactHandle: string;
  targetRankId: string;
  targetRankTitle: string;
  experienceNote: string;
  appliedAt: string;
}): Promise<{
  ok: boolean;
  error?: string;
  status?: number;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
}> {
  if (!getStoredUserSessionToken()) {
    return { ok: false, status: 401, error: 'Please sign in on the live server first.' };
  }
  try {
    const res = await fetch('/api/moderator/apply', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Could not submit application'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      error: parsed.error,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      backendUnavailable: parsed.backendUnavailable
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error submitting application.' };
  }
}

export async function fetchAdminUsersFromServer(
  adminToken: string | null,
  options?: { limit?: number; offset?: number }
): Promise<{
  ok: boolean;
  users?: ManagedUser[];
  summary?: ServerUserSummary;
  requests?: DepositWithdrawRequest[];
  pagination?: ServerPaginationMeta;
  status?: number;
  isRateLimited?: boolean;
  error?: string;
}> {
  try {
    const params = new URLSearchParams();
    if (typeof options?.limit === 'number' && options.limit > 0) {
      params.set('limit', String(Math.floor(options.limit)));
    }
    if (typeof options?.offset === 'number' && options.offset >= 0) {
      params.set('offset', String(Math.floor(options.offset)));
    }
    const qs = params.toString();
    const res = await fetch(`/api/admin/users${qs ? `?${qs}` : ''}`, {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      users?: ManagedUser[];
      summary?: ServerUserSummary;
      requests?: DepositWithdrawRequest[];
      pagination?: ServerPaginationMeta;
      error?: string;
    }>(res, 'Admin authorization required');
    if (!parsed.ok || !parsed.data?.ok) {
      return {
        ok: false,
        status: parsed.status,
        isRateLimited: parsed.isRateLimited,
        error: parsed.error || 'Admin authorization required.'
      };
    }
    return {
      ok: true,
      users: Array.isArray(parsed.data.users) ? parsed.data.users : [],
      summary: parsed.data.summary,
      requests: Array.isArray(parsed.data.requests) ? parsed.data.requests : [],
      pagination: parsed.data.pagination
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function importAdminUsersToServer(
  adminToken: string | null,
  users: ManagedUser[],
  requests: DepositWithdrawRequest[],
  supportMessages: Array<{
    id: string;
    userId?: string;
    sender: 'user' | 'admin';
    senderName: string;
    text: string;
    timestamp: string;
    readByAdmin: boolean;
    readByUser: boolean;
    isChatInvite?: boolean;
  }> = []
): Promise<{
  ok: boolean;
  imported?: number;
  requestsImported?: number;
  messagesImported?: number;
  totalUsers?: number;
  isRateLimited?: boolean;
  error?: string;
}> {
  try {
    const userChunkSize = 40;
    const reqChunkSize = 50;
    const msgChunkSize = 80;
    const totalBatches = Math.max(
      1,
      Math.ceil(users.length / userChunkSize),
      Math.ceil(requests.length / reqChunkSize),
      Math.ceil(supportMessages.length / msgChunkSize)
    );
    let totalImported = 0;
    let totalReqsImported = 0;
    let totalMsgsImported = 0;
    let latestTotalUsers: number | undefined;

    for (let i = 0; i < totalBatches; i += 1) {
      const uSlice = users.slice(i * userChunkSize, (i + 1) * userChunkSize);
      const rSlice = requests.slice(i * reqChunkSize, (i + 1) * reqChunkSize);
      const mSlice = supportMessages.slice(i * msgChunkSize, (i + 1) * msgChunkSize);
      const res = await fetch('/api/admin/users/import', {
        method: 'POST',
        headers: buildAdminHeaders(adminToken),
        credentials: 'include',
        body: JSON.stringify({ users: uSlice, requests: rSlice, supportMessages: mSlice })
      });
      const parsed = await safeFetchJson<{
        ok?: boolean;
        imported?: number;
        requestsImported?: number;
        messagesImported?: number;
        totalUsers?: number;
        error?: string;
      }>(res, 'Import failed');
      if (!parsed.ok || !parsed.data?.ok) {
        return {
          ok: false,
          imported: totalImported,
          requestsImported: totalReqsImported,
          messagesImported: totalMsgsImported,
          totalUsers: latestTotalUsers,
          isRateLimited: parsed.isRateLimited,
          error: parsed.error || `Import failed (HTTP ${parsed.status}).`
        };
      }
      totalImported += Number(parsed.data?.imported) || 0;
      totalReqsImported += Number(parsed.data?.requestsImported) || 0;
      totalMsgsImported += Number(parsed.data?.messagesImported) || 0;
      if (typeof parsed.data?.totalUsers === 'number') {
        latestTotalUsers = parsed.data.totalUsers;
      }
    }

    return {
      ok: true,
      imported: totalImported,
      requestsImported: totalReqsImported,
      messagesImported: totalMsgsImported,
      totalUsers: latestTotalUsers
    };
  } catch {
    return { ok: false, error: 'Network error importing users to server DB.' };
  }
}

export async function patchAdminUserOnServer(
  adminToken: string | null,
  userId: string,
  patch: Partial<ManagedUser> & { newPassword?: string; clearLegacySnapshot?: boolean }
): Promise<{ ok: boolean; user?: ManagedUser; status?: number; isRateLimited?: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      body: JSON.stringify(patch)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      user?: ManagedUser;
      error?: string;
    }>(res, 'Could not update member');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      user: parsed.data?.user,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function deleteAdminUserOnServer(
  adminToken: string | null,
  userId: string
): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include'
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Could not delete member'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function deleteAdminRequestOnServer(
  adminToken: string | null,
  reqId: string
): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/requests/${encodeURIComponent(reqId)}`, {
      method: 'DELETE',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include'
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Could not delete request'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function fetchServerHealthStatus(): Promise<{
  reachable: boolean;
  sqlConfigured: boolean;
  sqlHydrated: boolean;
  usersCount: number;
  requestsCount: number;
  httpStatus?: number;
  contentType?: string;
  serverError?: string;
}> {
  const attempt = async () => {
    const res = await fetch('/api/health', {
      credentials: 'include',
      cache: 'no-store'
    });
    const ct = res.headers.get('content-type') || '';
    const parsed = await safeFetchJson<{
      ok?: boolean;
      sqlConfigured?: boolean;
      sqlHydrated?: boolean;
      usersCount?: number;
      requestsCount?: number;
      error?: string;
    }>(res, 'Server health check failed');
    if (!parsed.ok || !parsed.data?.ok) {
      return {
        reachable: false,
        sqlConfigured: Boolean(parsed.data?.sqlConfigured),
        sqlHydrated: Boolean(parsed.data?.sqlHydrated),
        usersCount: Number(parsed.data?.usersCount) || 0,
        requestsCount: Number(parsed.data?.requestsCount) || 0,
        httpStatus: parsed.status,
        contentType: ct,
        serverError: parsed.error
      };
    }
    return {
      reachable: true,
      sqlConfigured: Boolean(parsed.data?.sqlConfigured),
      sqlHydrated: Boolean(parsed.data?.sqlHydrated),
      usersCount: Number(parsed.data?.usersCount) || 0,
      requestsCount: Number(parsed.data?.requestsCount) || 0,
      httpStatus: parsed.status,
      contentType: ct
    };
  };
  try {
    const first = await attempt();
    if (
      first.reachable ||
      first.httpStatus === 429 ||
      first.httpStatus === 401 ||
      first.httpStatus === 403 ||
      first.serverError
    ) {
      return first;
    }
  } catch {
    // retry once for transient startup hiccups
  }
  await new Promise((r) => setTimeout(r, 800));
  try {
    return await attempt();
  } catch {
    return {
      reachable: false,
      sqlConfigured: false,
      sqlHydrated: false,
      usersCount: 0,
      requestsCount: 0
    };
  }
}

export interface FullServerBackupPayload {
  version: number;
  exportedAt: string;
  containsPasswordHashes?: boolean;
  counts?: {
    users: number;
    requests: number;
    orders: number;
    supportMessages: number;
    hasAppContent?: boolean;
    hasSiteControls?: boolean;
  };
  users: Array<Record<string, unknown>>;
  requests: Array<Record<string, unknown>>;
  orders: Array<Record<string, unknown>>;
  supportMessages: Array<Record<string, unknown>>;
  appContent: Record<string, unknown> | null;
  siteControls: Record<string, unknown> | null;
}

export async function exportFullServerBackup(adminToken: string | null): Promise<{
  ok: boolean;
  backup?: FullServerBackupPayload;
  isRateLimited?: boolean;
  error?: string;
}> {
  if (!adminToken) {
    return { ok: false, error: 'Unlock Admin first to export the full database backup.' };
  }
  try {
    const res = await fetch('/api/admin/backup/full', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      version?: number;
      exportedAt?: string;
      containsPasswordHashes?: boolean;
      counts?: FullServerBackupPayload['counts'];
      users?: Array<Record<string, unknown>>;
      requests?: Array<Record<string, unknown>>;
      orders?: Array<Record<string, unknown>>;
      supportMessages?: Array<Record<string, unknown>>;
      appContent?: Record<string, unknown> | null;
      siteControls?: Record<string, unknown> | null;
      error?: string;
    }>(res, 'Backup export failed');
    if (!parsed.ok || !parsed.data?.ok) {
      return {
        ok: false,
        isRateLimited: parsed.isRateLimited,
        error: parsed.error || `Backup export failed (HTTP ${parsed.status}).`
      };
    }
    return {
      ok: true,
      backup: {
        version: Number(parsed.data.version) || 2,
        exportedAt: String(parsed.data.exportedAt || new Date().toISOString()),
        containsPasswordHashes: Boolean(parsed.data.containsPasswordHashes),
        counts: parsed.data.counts,
        users: Array.isArray(parsed.data.users) ? parsed.data.users : [],
        requests: Array.isArray(parsed.data.requests) ? parsed.data.requests : [],
        orders: Array.isArray(parsed.data.orders) ? parsed.data.orders : [],
        supportMessages: Array.isArray(parsed.data.supportMessages)
          ? parsed.data.supportMessages
          : [],
        appContent:
          parsed.data.appContent && typeof parsed.data.appContent === 'object'
            ? parsed.data.appContent
            : null,
        siteControls:
          parsed.data.siteControls && typeof parsed.data.siteControls === 'object'
            ? parsed.data.siteControls
            : null
      }
    };
  } catch {
    return { ok: false, error: 'Server unreachable while exporting full backup.' };
  }
}

export async function restoreFullServerBackup(
  adminToken: string | null,
  payload: {
    users?: Array<Record<string, unknown>>;
    requests?: Array<Record<string, unknown>>;
    orders?: Array<Record<string, unknown>>;
    supportMessages?: Array<Record<string, unknown>>;
    appContent?: Record<string, unknown> | null;
    siteControls?: Record<string, unknown> | null;
  }
): Promise<{
  ok: boolean;
  restored?: {
    users: number;
    requests: number;
    orders: number;
    supportMessages: number;
    appContent: boolean;
    siteControls: boolean;
  };
  totalUsers?: number;
  isRateLimited?: boolean;
  error?: string;
}> {
  if (!adminToken) {
    return { ok: false, error: 'Unlock Admin first to restore a full database backup.' };
  }
  try {
    const res = await fetch('/api/admin/backup/restore', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      restored?: {
        users: number;
        requests: number;
        orders: number;
        supportMessages: number;
        appContent: boolean;
        siteControls: boolean;
      };
      totalUsers?: number;
      error?: string;
    }>(res, 'Restore failed');
    if (!parsed.ok || !parsed.data?.ok) {
      return {
        ok: false,
        isRateLimited: parsed.isRateLimited,
        error: parsed.error || `Restore failed (HTTP ${parsed.status}).`
      };
    }
    return {
      ok: true,
      restored: parsed.data.restored,
      totalUsers:
        typeof parsed.data.totalUsers === 'number'
          ? parsed.data.totalUsers
          : undefined
    };
  } catch {
    return { ok: false, error: 'Server unreachable while restoring full backup.' };
  }
}

export async function resolveAdminRequestOnServer(
  adminToken: string | null,
  reqId: string,
  status: 'approved' | 'rejected'
): Promise<{
  ok: boolean;
  request?: DepositWithdrawRequest;
  user?: ManagedUser;
  status?: number;
  isRateLimited?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(
      `/api/admin/requests/${encodeURIComponent(reqId)}/resolve`,
      {
        method: 'POST',
        headers: buildAdminHeaders(adminToken),
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({ status })
      }
    );
    const parsed = await safeFetchJson<{
      ok?: boolean;
      request?: DepositWithdrawRequest;
      user?: ManagedUser;
      error?: string;
    }>(res, 'Could not resolve request');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      request: parsed.data?.request,
      user: parsed.data?.user,
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export interface ServerSupportChatMessage {
  id: string;
  userId: string;
  sender: 'user' | 'admin';
  senderName: string;
  text: string;
  timestamp: string;
  readByAdmin: boolean;
  readByUser: boolean;
  isChatInvite?: boolean;
}

export async function fetchUserSupportMessagesFromServer(): Promise<{
  ok: boolean;
  messages?: ServerSupportChatMessage[];
  isRateLimited?: boolean;
}> {
  if (!getStoredUserSessionToken()) return { ok: false };
  try {
    const res = await fetch('/api/support/messages', {
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      messages?: ServerSupportChatMessage[];
    }>(res, 'Could not load messages');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      messages: Array.isArray(parsed.data?.messages) ? parsed.data.messages : [],
      isRateLimited: parsed.isRateLimited
    };
  } catch {
    return { ok: false };
  }
}

export async function sendUserSupportMessageToServerDetailed(payload: {
  id: string;
  text: string;
  timestamp: string;
}): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  if (!getStoredUserSessionToken()) return { ok: false, status: 401, error: 'Not signed in.' };
  try {
    const res = await fetch('/api/support/messages', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Message send failed'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Network unreachable.' };
  }
}

export async function sendUserSupportMessageToServer(payload: {
  id: string;
  text: string;
  timestamp: string;
}): Promise<boolean> {
  const res = await sendUserSupportMessageToServerDetailed(payload);
  return res.ok;
}

export async function markUserSupportReadOnServer(): Promise<void> {
  if (!getStoredUserSessionToken()) return;
  try {
    await fetch('/api/support/messages/read', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });
  } catch {
    // ignore transient errors
  }
}

export async function fetchAdminSupportMessagesFromServer(
  adminToken: string | null
): Promise<{ ok: boolean; messages?: ServerSupportChatMessage[]; isRateLimited?: boolean }> {
  if (!adminToken) return { ok: false };
  try {
    const res = await fetch('/api/admin/support/messages', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const parsed = await safeFetchJson<{
      ok?: boolean;
      messages?: ServerSupportChatMessage[];
    }>(res, 'Could not load support chats');
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      messages: Array.isArray(parsed.data?.messages) ? parsed.data.messages : [],
      isRateLimited: parsed.isRateLimited
    };
  } catch {
    return { ok: false };
  }
}

export async function sendAdminSupportMessageToServerDetailed(
  adminToken: string | null,
  payload: {
    id: string;
    userId: string;
    text: string;
    timestamp: string;
    isChatInvite?: boolean;
  }
): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  if (!adminToken) return { ok: false, status: 401, error: 'Unlock Server Admin first.' };
  try {
    const res = await fetch('/api/admin/support/messages', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Could not send reply'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Network unreachable.' };
  }
}

export async function sendAdminSupportMessageToServer(
  adminToken: string | null,
  payload: {
    id: string;
    userId: string;
    text: string;
    timestamp: string;
    isChatInvite?: boolean;
  }
): Promise<boolean> {
  const res = await sendAdminSupportMessageToServerDetailed(adminToken, payload);
  return res.ok;
}

export async function markAdminSupportReadOnServer(
  adminToken: string | null,
  userId?: string
): Promise<void> {
  if (!adminToken) return;
  try {
    await fetch('/api/admin/support/messages/read', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ userId: userId || '' })
    });
  } catch {
    // ignore transient errors
  }
}

export async function clearAdminSupportChatOnServer(
  adminToken: string | null,
  userId: string
): Promise<void> {
  if (!adminToken) return;
  try {
    await fetch(`/api/admin/support/messages/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
  } catch {
    // ignore transient errors
  }
}

export async function resetAdminUserDailyOnServer(
  adminToken: string | null,
  userId: string
): Promise<{ ok: boolean; status?: number; isRateLimited?: boolean; error?: string }> {
  if (!adminToken) return { ok: false, error: 'Unlock Server Admin first.' };
  try {
    const res = await fetch(
      `/api/admin/users/${encodeURIComponent(userId)}/reset-daily`,
      {
        method: 'POST',
        headers: buildAdminHeaders(adminToken),
        credentials: 'include',
        cache: 'no-store'
      }
    );
    const parsed = await safeFetchJson<{ ok?: boolean; error?: string }>(
      res,
      'Could not reset daily progress'
    );
    return {
      ok: Boolean(parsed.ok && parsed.data?.ok),
      status: parsed.status,
      isRateLimited: parsed.isRateLimited,
      error: parsed.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}
