import { GatewayProvider, ManagedUser } from '../types/rgf';
import { markGlobalRateLimited } from './syncQueue';

export type ServerOrderStatus =
  | 'created'
  | 'pending'
  | 'paid'
  | 'rejected'
  | 'expired'
  | 'cancelled';

export interface ServerMerchantOrder {
  orderId: string;
  requestId: string;
  userId: string;
  amount: number;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  accountName: string;
  accountNumber: string;
  status: ServerOrderStatus;
  reference: string;
  hasReceipt: boolean;
  receiptImage?: string;
  createdAt: number;
  expiresAt: number;
  updatedAt: number;
  paidAt?: number;
  credited: boolean;
  approvalSource?: 'webhook' | 'admin';
  providerRef?: string;
  userWalletCreditedAt?: number;
  remainingSeconds: number;
  checkoutUrl?: string;
  hostedGatewayConfigured?: boolean;
}

export interface MerchantAdminStatus {
  ok: boolean;
  envConfigured: boolean;
  claimed: boolean;
  authenticated: boolean;
  webhookConfigured: boolean;
  provider: string;
}

interface SafeMerchantResponse {
  ok: boolean;
  status?: number;
  code?: string;
  isRateLimited?: boolean;
  backendUnavailable?: boolean;
  error?: string;
  [k: string]: unknown;
}

async function safeApiJson(res: Response): Promise<SafeMerchantResponse> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    const snippet = (await res.text().catch(() => '')).slice(0, 4000).toLowerCase();
    const isCfRateLimit =
      res.status === 429 ||
      snippet.includes('error 1027') ||
      snippet.includes('temporarily rate limited') ||
      snippet.includes('exceeded') && snippet.includes('limit');
    if (isCfRateLimit) {
      const msg =
        'Cloudflare daily limit reached (Error 1027). Please retry after reset or upgrade Workers Paid.';
      markGlobalRateLimited(60_000, msg);
      return {
        ok: false,
        status: 429,
        code: 'CF_RATE_LIMITED',
        isRateLimited: true,
        backendUnavailable: true,
        error: msg
      };
    }
    return {
      ok: false,
      status: res.status,
      backendUnavailable: true,
      error:
        'Backend API unavailable on this link. Please open the live website URL.'
    };
  }
  try {
    const data = (await res.json()) as SafeMerchantResponse;
    const isLimit = res.status === 429 || data?.code === 'D1_LIMIT_EXCEEDED' || data?.code === 'CF_RATE_LIMITED';
    if (isLimit) {
      const msg =
        typeof data?.error === 'string' && data.error.trim()
          ? data.error
          : 'Cloudflare D1 daily read limit reached (429). Please wait or retry shortly.';
      markGlobalRateLimited(60_000, msg);
      return {
        ...data,
        ok: false,
        status: 429,
        isRateLimited: true,
        error: msg
      };
    }
    return {
      ...data,
      ok: Boolean(res.ok && data?.ok),
      status: res.status
    };
  } catch {
    return { ok: false, status: res.status, error: 'Invalid server response. Please retry.' };
  }
}

export async function createServerMerchantOrder(payload: {
  orderId: string;
  userId: string;
  amount: number;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  accountName: string;
  accountNumber: string;
  ttlSeconds: number;
}): Promise<{ ok: boolean; order?: ServerMerchantOrder; error?: string; isRateLimited?: boolean; status?: number }> {
  try {
    const res = await fetch('/api/payments/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await safeApiJson(res)) as {
      ok: boolean;
      order?: ServerMerchantOrder;
      error?: string;
      isRateLimited?: boolean;
      status?: number;
    };
  } catch {
    return { ok: false, error: 'Merchant server unreachable.' };
  }
}

export async function fetchServerOrder(
  orderId: string
): Promise<{ ok: boolean; order?: ServerMerchantOrder; error?: string; isRateLimited?: boolean; status?: number }> {
  try {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}`, {
      cache: 'no-store'
    });
    return (await safeApiJson(res)) as {
      ok: boolean;
      order?: ServerMerchantOrder;
      error?: string;
      isRateLimited?: boolean;
      status?: number;
    };
  } catch {
    return { ok: false, error: 'Could not reach merchant server.' };
  }
}

export async function claimServerOrderPaid(
  orderId: string,
  payload: { reference?: string; receiptImage?: string }
): Promise<{
  ok: boolean;
  status?: number;
  order?: ServerMerchantOrder;
  error?: string;
  backendUnavailable?: boolean;
  isRateLimited?: boolean;
}> {
  try {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return (await safeApiJson(res)) as {
      ok: boolean;
      status?: number;
      order?: ServerMerchantOrder;
      error?: string;
      backendUnavailable?: boolean;
      isRateLimited?: boolean;
    };
  } catch {
    return {
      ok: false,
      backendUnavailable: true,
      error: 'Could not reach the server to submit your deposit. Please check your internet.',
    };
  }
}

export async function cancelServerOrder(
  orderId: string
): Promise<{ ok: boolean; order?: ServerMerchantOrder; error?: string }> {
  try {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    });
    return (await safeApiJson(res)) as { ok: boolean; order?: ServerMerchantOrder; error?: string };
  } catch {
    return { ok: false };
  }
}

export async function ackServerOrderCredit(
  orderId: string
): Promise<{ ok: boolean; order?: ServerMerchantOrder; error?: string }> {
  try {
    const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}/ack-credit`, {
      method: 'POST',
    });
    return (await safeApiJson(res)) as { ok: boolean; order?: ServerMerchantOrder; error?: string };
  } catch {
    return { ok: false };
  }
}

let lastMerchantAdminStatusError: {
  httpStatus?: number;
  error?: string;
  code?: string;
  isHtml?: boolean;
} | null = null;

export function getLastMerchantAdminStatusError() {
  return lastMerchantAdminStatusError;
}

export async function fetchMerchantAdminStatus(
  token?: string | null
): Promise<MerchantAdminStatus | null> {
  const headers: Record<string, string> = { 'X-Requested-With': 'RGF-Admin' };
  if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('/api/payments/admin/status', {
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt === 0) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        const snippet = (await res.text().catch(() => '')).slice(0, 4000).toLowerCase();
        const isCfRateLimit = snippet.includes('error 1027') || snippet.includes('temporarily rate limited');
        lastMerchantAdminStatusError = {
          httpStatus: res.status,
          code: isCfRateLimit ? 'CF_RATE_LIMITED' : undefined,
          isHtml: true,
          error: isCfRateLimit
            ? 'Cloudflare Free Plan daily request limit reached (Error 1027). Wait until midnight UTC (6:00 AM BD / 8:00 AM MY) or upgrade Workers Paid ($5/mo).'
            : `Backend returned non-JSON response (HTTP ${res.status}).`,
        };
        return null;
      }
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        lastMerchantAdminStatusError = {
          httpStatus: res.status,
          code: typeof data?.code === 'string' ? data.code : undefined,
          error: typeof data?.error === 'string' ? data.error : `Server error (HTTP ${res.status}).`,
        };
        return null;
      }
      lastMerchantAdminStatusError = null;
      return data as MerchantAdminStatus;
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 450));
        continue;
      }
      lastMerchantAdminStatusError = {
        error: 'Network error contacting backend API. Please check your connection and retry.',
      };
      return null;
    }
  }
  return null;
}

export async function claimMerchantAdminPassword(
  passcode: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/payments/admin/claim', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'RGF-Admin',
      },
      body: JSON.stringify({ passcode }),
    });
    return (await safeApiJson(res)) as { ok: boolean; token?: string; error?: string };
  } catch {
    return { ok: false, error: 'Server unreachable. Tap Retry or check your internet.' };
  }
}

export async function loginMerchantAdmin(
  passcode: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/payments/admin/session', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'RGF-Admin',
      },
      body: JSON.stringify({ passcode }),
    });
    return (await safeApiJson(res)) as { ok: boolean; token?: string; error?: string };
  } catch {
    return { ok: false, error: 'Server unreachable. Tap Retry or check your internet.' };
  }
}

export async function changeMerchantAdminPassword(
  token: string | null | undefined,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'RGF-Admin',
    };
    if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/payments/admin/change-password', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers,
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return (await safeApiJson(res)) as { ok: boolean; token?: string; error?: string };
  } catch {
    return { ok: false, error: 'Server unreachable. Tap Retry or check your internet.' };
  }
}

export async function logoutMerchantAdmin(token?: string | null): Promise<void> {
  try {
    const headers: Record<string, string> = { 'X-Requested-With': 'RGF-Admin' };
    if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;
    await fetch('/api/payments/admin/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // ignore transient network errors on logout
  }
}

export async function fetchAdminServerOrders(
  token?: string | null
): Promise<{ ok: boolean; orders?: ServerMerchantOrder[]; error?: string }> {
  try {
    const headers: Record<string, string> = { 'X-Requested-With': 'RGF-Admin' };
    if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/payments/orders', {
      headers,
      credentials: 'include',
    });
    return (await safeApiJson(res)) as {
      ok: boolean;
      orders?: ServerMerchantOrder[];
      error?: string;
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function approveAdminServerOrder(
  token: string | null | undefined,
  orderId: string
): Promise<{
  ok: boolean;
  order?: ServerMerchantOrder;
  user?: ManagedUser;
  request?: Record<string, unknown>;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = { 'X-Requested-With': 'RGF-Admin' };
    if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;
    const res = await fetch(
      `/api/payments/admin/orders/${encodeURIComponent(orderId)}/approve`,
      {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers,
      }
    );
    return (await safeApiJson(res)) as {
      ok: boolean;
      order?: ServerMerchantOrder;
      user?: ManagedUser;
      request?: Record<string, unknown>;
      error?: string;
    };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}

export async function rejectAdminServerOrder(
  token: string | null | undefined,
  orderId: string
): Promise<{ ok: boolean; order?: ServerMerchantOrder; error?: string }> {
  try {
    const headers: Record<string, string> = { 'X-Requested-With': 'RGF-Admin' };
    if (token && token !== 'cookie-session') headers.Authorization = `Bearer ${token}`;
    const res = await fetch(
      `/api/payments/admin/orders/${encodeURIComponent(orderId)}/reject`,
      {
        method: 'POST',
        credentials: 'include',
        headers,
      }
    );
    return (await safeApiJson(res)) as { ok: boolean; order?: ServerMerchantOrder; error?: string };
  } catch {
    return { ok: false, error: 'Server unreachable.' };
  }
}
