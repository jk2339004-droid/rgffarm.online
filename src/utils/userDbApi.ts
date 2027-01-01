import type { DepositWithdrawRequest, ManagedUser } from '../types/rgf';

const USER_TOKEN_KEY = 'rgf_user_session_token_v1';

export interface ServerUserSummary {
  total: number;
  active: number;
  banned: number;
  paid: number;
  free: number;
  totalWalletBalance: number;
  totalEarnings: number;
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
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        backendUnavailable: true,
        error: 'Server API unavailable on this link.'
      };
    }
    const data = await res.json().catch(() => ({}));
    if (data?.token) {
      setStoredUserSessionToken(String(data.token));
    }
    const isProxyErr = res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503 || res.status === 504;
    return {
      ok: Boolean(res.ok && data?.ok),
      user: data?.user,
      token: data?.token,
      error: data?.error,
      code: data?.code,
      status: res.status,
      backendUnavailable: isProxyErr && !data?.error
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error while saving account.' };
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
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: res.status,
        backendUnavailable: true,
        error: 'Server API unavailable on this link.'
      };
    }
    const data = await res.json().catch(() => ({}));
    if (data?.token) {
      setStoredUserSessionToken(String(data.token));
    }
    const isProxyErr = res.status === 405 || res.status === 502 || res.status === 503 || res.status === 504;
    return {
      ok: Boolean(res.ok && data?.ok),
      user: data?.user,
      requests: Array.isArray(data?.requests) ? data.requests : [],
      dailyProgress: data?.dailyProgress,
      token: data?.token,
      error: data?.error,
      status: res.status,
      backendUnavailable: isProxyErr && !data?.error
    };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error during sign in.' };
  }
}

export async function changeUserPasswordOnServer(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  if (!getStoredUserSessionToken()) return { ok: true };
  try {
    const res = await fetch('/api/users/change-password', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: true };
    }
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error, status: res.status };
  } catch {
    return { ok: true };
  }
}

export async function syncUserProfileToServer(
  profilePatch: Partial<ManagedUser>
): Promise<boolean> {
  try {
    const res = await fetch('/api/users/sync', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      body: JSON.stringify(profilePatch)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveRequestToServerDetailed(
  reqItem: DepositWithdrawRequest
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  walletBalance?: number;
  backendUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/users/requests', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      body: JSON.stringify(reqItem)
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, status: res.status, backendUnavailable: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      error: typeof data?.error === 'string' ? data.error : undefined,
      walletBalance: typeof data?.walletBalance === 'number' ? data.walletBalance : undefined
    };
  } catch {
    return { ok: false, backendUnavailable: true };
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
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      importedUsers: data?.importedUsers,
      importedRequests: data?.importedRequests,
      userIds: Array.isArray(data?.userIds) ? data.userIds : []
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

export async function fetchMyServerAccount(): Promise<{
  ok: boolean;
  user?: ManagedUser;
  requests?: DepositWithdrawRequest[];
  dailyProgress?: UserDailyProgressPayload;
  status?: number;
}> {
  try {
    const res = await fetch('/api/users/me', {
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, status: res.status };
    }
    return {
      ok: true,
      user: data.user,
      requests: Array.isArray(data.requests) ? data.requests : [],
      dailyProgress: data.dailyProgress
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
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, status: res.status, backendUnavailable: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      user: data?.user,
      closeReturnAmount: data?.closeReturnAmount,
      spinsAwarded: data?.spinsAwarded,
      dailyProgress: data?.dailyProgress,
      error: data?.error
    };
  } catch {
    return { ok: false, backendUnavailable: true };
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
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, status: res.status, backendUnavailable: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      credited: data?.credited,
      user: data?.user,
      dailyProgress: data?.dailyProgress,
      error: data?.error
    };
  } catch {
    return { ok: false, backendUnavailable: true };
  }
}

export async function spinWheelOnServer(requestedPrize?: number): Promise<{
  ok: boolean;
  status?: number;
  bonus?: number;
  user?: ManagedUser;
  error?: string;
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
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, status: res.status, backendUnavailable: true };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      bonus: data?.bonus,
      user: data?.user,
      error: data?.error
    };
  } catch {
    return { ok: false, backendUnavailable: true };
  }
}

export async function fetchPublicSiteControls(): Promise<{
  ok: boolean;
  controls?: PublicSiteControlsPayload | null;
}> {
  try {
    const res = await fetch('/api/site/controls', {
      credentials: 'include',
      cache: 'default'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false };
    return { ok: true, controls: data.controls || null };
  } catch {
    return { ok: false };
  }
}

export async function saveAdminSiteControls(
  adminToken: string | null,
  controls: Partial<PublicSiteControlsPayload>
): Promise<{ ok: boolean; status?: number; controls?: PublicSiteControlsPayload; error?: string }> {
  if (!adminToken) return { ok: false, status: 401, error: 'Unlock Server Admin first to sync across all phones.' };
  try {
    const res = await fetch('/api/admin/site/controls', {
      method: 'PUT',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(controls)
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      controls: data?.controls,
      error: data?.error
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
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

export async function fetchPublicAppContent(): Promise<{
  ok: boolean;
  content?: ServerAppContentPayload | null;
}> {
  try {
    const res = await fetch('/api/app/content', {
      credentials: 'include',
      cache: 'default'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false };
    return { ok: true, content: data.content || null };
  } catch {
    return { ok: false };
  }
}

export async function fetchAdminAppContent(adminToken: string | null): Promise<{
  ok: boolean;
  content?: ServerAppContentPayload | null;
}> {
  if (!adminToken) return { ok: false };
  try {
    const res = await fetch('/api/admin/app/content', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false };
    return { ok: true, content: data.content || null };
  } catch {
    return { ok: false };
  }
}

export async function saveAdminAppContent(
  adminToken: string | null,
  payload: ServerAppContentPayload
): Promise<{ ok: boolean; status?: number; updatedAtMs?: number; error?: string }> {
  if (!adminToken) return { ok: false, status: 401, error: 'Unlock Server Admin first.' };
  try {
    const res = await fetch('/api/admin/app/content', {
      method: 'PUT',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      status: res.status,
      updatedAtMs: data?.updatedAtMs,
      error: data?.error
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
  backendUnavailable?: boolean;
}> {
  if (!getStoredUserSessionToken()) return { ok: false, status: 401, error: 'Please sign in on the live Cloud SQL server first.' };
  try {
    const res = await fetch('/api/cash-codes/redeem', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ code })
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json') || res.status === 502 || res.status === 503 || res.status === 504) {
      return {
        ok: false,
        status: res.status,
        backendUnavailable: true,
        error: 'Cloud SQL server is unreachable from this link. Open the live website URL.'
      };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      code: data?.code,
      bonus: data?.bonus,
      walletBalance: data?.walletBalance,
      totalEarnings: data?.totalEarnings,
      error: data?.error,
      status: res.status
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
}): Promise<{ ok: boolean; error?: string; status?: number; backendUnavailable?: boolean }> {
  if (!getStoredUserSessionToken()) {
    return { ok: false, status: 401, error: 'Please sign in on the live Cloud SQL server first.' };
  }
  try {
    const res = await fetch('/api/moderator/apply', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json') || res.status === 502 || res.status === 503 || res.status === 504) {
      return {
        ok: false,
        status: res.status,
        backendUnavailable: true,
        error: 'Cloud SQL server is unreachable from this link. Open the live website URL.'
      };
    }
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error, status: res.status };
  } catch {
    return { ok: false, backendUnavailable: true, error: 'Network error submitting application.' };
  }
}

export async function fetchAdminUsersFromServer(adminToken: string | null): Promise<{
  ok: boolean;
  users?: ManagedUser[];
  summary?: ServerUserSummary;
  requests?: DepositWithdrawRequest[];
  status?: number;
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/users', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, status: res.status, error: data?.error || 'Admin authorization required.' };
    }
    return {
      ok: true,
      users: Array.isArray(data.users) ? data.users : [],
      summary: data.summary,
      requests: Array.isArray(data.requests) ? data.requests : []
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          imported: totalImported,
          requestsImported: totalReqsImported,
          messagesImported: totalMsgsImported,
          totalUsers: latestTotalUsers,
          error: data?.error || `Import failed (HTTP ${res.status}).`
        };
      }
      totalImported += Number(data?.imported) || 0;
      totalReqsImported += Number(data?.requestsImported) || 0;
      totalMsgsImported += Number(data?.messagesImported) || 0;
      if (typeof data?.totalUsers === 'number') latestTotalUsers = data.totalUsers;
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
): Promise<{ ok: boolean; user?: ManagedUser; error?: string }> {
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      body: JSON.stringify(patch)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), user: data?.user, error: data?.error };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function deleteAdminUserOnServer(
  adminToken: string | null,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function deleteAdminRequestOnServer(
  adminToken: string | null,
  reqId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/requests/${encodeURIComponent(reqId)}`, {
      method: 'DELETE',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function fetchServerHealthStatus(): Promise<{
  reachable: boolean;
  sqlConfigured: boolean;
  sqlHydrated: boolean;
  dbEngine?: 'supabase' | 'd1';
  d1Available?: boolean;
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
    if (!ct.includes('application/json')) {
      return {
        reachable: false,
        sqlConfigured: false,
        sqlHydrated: false,
        usersCount: 0,
        requestsCount: 0,
        httpStatus: res.status,
        contentType: ct
      };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        reachable: false,
        sqlConfigured: Boolean(data?.sqlConfigured),
        sqlHydrated: Boolean(data?.sqlHydrated),
        usersCount: Number(data?.usersCount) || 0,
        requestsCount: Number(data?.requestsCount) || 0,
        httpStatus: res.status,
        contentType: ct,
        serverError: typeof data?.error === 'string' ? data.error : undefined
      };
    }
    return {
      reachable: true,
      sqlConfigured: Boolean(data?.sqlConfigured),
      sqlHydrated: Boolean(data?.sqlHydrated),
      dbEngine: data?.dbEngine === 'supabase' ? ('supabase' as const) : ('d1' as const),
      d1Available: Boolean(data?.d1Available),
      usersCount: Number(data?.usersCount) || 0,
      requestsCount: Number(data?.requestsCount) || 0,
      httpStatus: res.status,
      contentType: ct
    };
  };
  try {
    const first = await attempt();
    if (first.reachable || first.httpStatus === 429 || first.httpStatus === 401 || first.httpStatus === 403) {
      return first;
    }
  } catch {
    // retry once for transient startup hiccups
  }
  await new Promise((r) => setTimeout(r, 800));
  try {
    return await attempt();
  } catch {
    return { reachable: false, sqlConfigured: false, sqlHydrated: false, usersCount: 0, requestsCount: 0 };
  }
}

export async function migrateD1ToSupabase(adminToken: string | null): Promise<{
  ok: boolean;
  members?: number;
  requests?: number;
  orders?: number;
  supportMessages?: number;
  appStoreKeys?: number;
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/migrate-d1-to-supabase', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : `Migration failed (HTTP ${res.status}).`
      };
    }
    return {
      ok: true,
      members: Number(data.members) || 0,
      requests: Number(data.requests) || 0,
      orders: Number(data.orders) || 0,
      supportMessages: Number(data.supportMessages) || 0,
      appStoreKeys: Number(data.appStoreKeys) || 0
    };
  } catch {
    return { ok: false, error: 'Server unreachable while migrating D1 data to Supabase.' };
  }
}

export interface FullServerBackupPayload {
  version: number;
  exportedAt: string;
  dbEngine?: 'supabase' | 'd1';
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : `Backup export failed (HTTP ${res.status}).`
      };
    }
    return {
      ok: true,
      backup: {
        version: Number(data.version) || 2,
        exportedAt: String(data.exportedAt || new Date().toISOString()),
        dbEngine: data.dbEngine === 'supabase' ? 'supabase' : 'd1',
        containsPasswordHashes: Boolean(data.containsPasswordHashes),
        counts: data.counts,
        users: Array.isArray(data.users) ? data.users : [],
        requests: Array.isArray(data.requests) ? data.requests : [],
        orders: Array.isArray(data.orders) ? data.orders : [],
        supportMessages: Array.isArray(data.supportMessages) ? data.supportMessages : [],
        appContent: data.appContent && typeof data.appContent === 'object' ? data.appContent : null,
        siteControls: data.siteControls && typeof data.siteControls === 'object' ? data.siteControls : null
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : `Restore failed (HTTP ${res.status}).`
      };
    }
    return {
      ok: true,
      restored: data.restored,
      totalUsers: typeof data.totalUsers === 'number' ? data.totalUsers : undefined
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
  error?: string;
}> {
  try {
    const res = await fetch(`/api/admin/requests/${encodeURIComponent(reqId)}/resolve`, {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ status })
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      request: data?.request,
      user: data?.user,
      status: res.status,
      error: data?.error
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
}> {
  if (!getStoredUserSessionToken()) return { ok: false };
  try {
    const res = await fetch('/api/support/messages', {
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      messages: Array.isArray(data?.messages) ? data.messages : []
    };
  } catch {
    return { ok: false };
  }
}

export async function sendUserSupportMessageToServer(payload: {
  id: string;
  text: string;
  timestamp: string;
}): Promise<boolean> {
  if (!getStoredUserSessionToken()) return false;
  try {
    const res = await fetch('/api/support/messages', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch {
    return false;
  }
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
): Promise<{ ok: boolean; messages?: ServerSupportChatMessage[] }> {
  if (!adminToken) return { ok: false };
  try {
    const res = await fetch('/api/admin/support/messages', {
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      messages: Array.isArray(data?.messages) ? data.messages : []
    };
  } catch {
    return { ok: false };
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
  if (!adminToken) return false;
  try {
    const res = await fetch('/api/admin/support/messages', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch {
    return false;
  }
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
): Promise<{ ok: boolean; error?: string }> {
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
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}
