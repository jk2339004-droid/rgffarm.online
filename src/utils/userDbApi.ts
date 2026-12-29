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
  if (adminToken) {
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
}): Promise<{ ok: boolean; user?: ManagedUser; token?: string; error?: string; status?: number }> {
  try {
    const res = await fetch('/api/users/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rgf-user' },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (data?.token) {
      setStoredUserSessionToken(String(data.token));
    }
    return { ok: Boolean(res.ok && data?.ok), user: data?.user, token: data?.token, error: data?.error, status: res.status };
  } catch {
    return { ok: false, error: 'Network error while saving account.' };
  }
}

export async function loginUserOnServer(
  identifier: string,
  password: string
): Promise<{ ok: boolean; user?: ManagedUser; token?: string; error?: string; status?: number }> {
  try {
    const res = await fetch('/api/users/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rgf-user' },
      credentials: 'include',
      cache: 'no-store',
      body: JSON.stringify({ identifier, password })
    });
    const data = await res.json().catch(() => ({}));
    if (data?.token) {
      setStoredUserSessionToken(String(data.token));
    }
    return { ok: Boolean(res.ok && data?.ok), user: data?.user, token: data?.token, error: data?.error, status: res.status };
  } catch {
    return { ok: false, error: 'Network error during sign in.' };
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

export async function saveRequestToServer(reqItem: DepositWithdrawRequest): Promise<boolean> {
  try {
    const res = await fetch('/api/users/requests', {
      method: 'POST',
      headers: buildUserHeaders(),
      credentials: 'include',
      body: JSON.stringify(reqItem)
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAdminUsersFromServer(adminToken: string | null): Promise<{
  ok: boolean;
  users?: ManagedUser[];
  summary?: ServerUserSummary;
  requests?: DepositWithdrawRequest[];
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
      return { ok: false, error: data?.error || 'Admin authorization required.' };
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
  requests: DepositWithdrawRequest[]
): Promise<{ ok: boolean; imported?: number; totalUsers?: number; error?: string }> {
  try {
    const res = await fetch('/api/admin/users/import', {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      body: JSON.stringify({ users, requests })
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      imported: data?.imported,
      totalUsers: data?.totalUsers,
      error: data?.error
    };
  } catch {
    return { ok: false, error: 'Network error importing users.' };
  }
}

export async function patchAdminUserOnServer(
  adminToken: string | null,
  userId: string,
  patch: Partial<ManagedUser> & { newPassword?: string }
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

export async function resolveAdminRequestOnServer(
  adminToken: string | null,
  reqId: string,
  status: 'approved' | 'rejected'
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/requests/${encodeURIComponent(reqId)}/resolve`, {
      method: 'POST',
      headers: buildAdminHeaders(adminToken),
      credentials: 'include',
      body: JSON.stringify({ status })
    });
    const data = await res.json().catch(() => ({}));
    return { ok: Boolean(res.ok && data?.ok), error: data?.error };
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

