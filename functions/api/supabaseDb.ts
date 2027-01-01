// Zero-dependency Supabase PostgREST HTTPS adapter for Cloudflare Workers & Pages Functions.
// Runs using SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (server-side secret only).

export interface SupabaseConfig {
  url: string;
  secretKey: string;
  isLegacyJwt: boolean;
}

export function resolveSupabaseConfig(env: {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}): SupabaseConfig | null {
  const url = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key || !url.startsWith('http')) return null;
  const isLegacyJwt = !key.startsWith('sb_') && key.split('.').length === 3;
  return { url, secretKey: key, isLegacyJwt };
}

function sbHeaders(cfg: SupabaseConfig, extra?: Record<string, string>): Record<string, string> {
  const base: Record<string, string> = {
    apikey: cfg.secretKey,
    'Content-Type': 'application/json',
    ...(extra || {}),
  };
  // New Supabase sb_secret_ keys MUST NOT be sent in Authorization: Bearer (PostgREST rejects them with 401).
  if (cfg.isLegacyJwt) {
    base.Authorization = `Bearer ${cfg.secretKey}`;
  }
  return base;
}

function escapeIlikeExact(value: string): string {
  return value.replace(/[\\%_*]/g, (ch) => `\\${ch}`);
}

function unwrapJson<T>(raw: unknown): T | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
}

async function sbFetch(
  cfg: SupabaseConfig,
  pathAndQuery: string,
  init?: RequestInit,
  extraHeaders?: Record<string, string>
): Promise<Response> {
  const res = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers: sbHeaders(cfg, extraHeaders),
  });
  if (!res.ok) {
    let bodyText = '';
    try {
      bodyText = await res.text();
    } catch {
      bodyText = '';
    }
    const lower = bodyText.toLowerCase();
    if (res.status === 404 || lower.includes('could not find the table') || lower.includes('relation "public.rgf_')) {
      throw new Error(
        'Supabase tables not created yet. Run supabase/schema.sql once in Supabase SQL Editor.'
      );
    }
    throw new Error(`Supabase HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
  }
  return res;
}

async function sbCountExact(cfg: SupabaseConfig, table: string, pkCol: string): Promise<number> {
  const res = await sbFetch(
    cfg,
    `${table}?select=${encodeURIComponent(pkCol)}&limit=1`,
    { method: 'HEAD' },
    { Prefer: 'count=exact' }
  );
  const range = res.headers.get('content-range') || '';
  const totalPart = range.split('/')[1];
  const parsed = Number(totalPart);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

async function sbPaginatedAll<T>(
  cfg: SupabaseConfig,
  pathAndQuery: string,
  maxRows = 5000
): Promise<T[]> {
  const pageSize = 1000;
  const out: T[] = [];
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const end = Math.min(maxRows - 1, offset + pageSize - 1);
    const res = await sbFetch(
      cfg,
      pathAndQuery,
      { method: 'GET' },
      { Range: `${offset}-${end}` }
    );
    const page = (await res.json()) as T[];
    if (!Array.isArray(page) || page.length === 0) break;
    out.push(...page);
    if (page.length < pageSize) break;
  }
  return out;
}

export async function sbGetKv<T>(cfg: SupabaseConfig, key: string): Promise<T | null> {
  const res = await sbFetch(
    cfg,
    `rgf_app_store?select=data&key=eq.${encodeURIComponent(key)}&limit=1`
  );
  const rows = (await res.json()) as Array<{ data: unknown }>;
  return rows.length > 0 ? unwrapJson<T>(rows[0].data) : null;
}

export async function sbSetKv(cfg: SupabaseConfig, key: string, value: unknown): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_app_store?on_conflict=key`,
    {
      method: 'POST',
      body: JSON.stringify([{ key, data: value ?? {}, updated_at_ms: Date.now() }]),
    },
    { Prefer: 'resolution=merge-duplicates,return=minimal' }
  );
}

export async function sbGetMember<T extends { id: string }>(
  cfg: SupabaseConfig,
  userId: string
): Promise<T | null> {
  const needle = userId.trim().toLowerCase();
  if (!needle) return null;
  const res = await sbFetch(
    cfg,
    `rgf_members?select=id,data&id=ilike.${encodeURIComponent(escapeIlikeExact(userId.trim()))}&limit=10`
  );
  const rows = (await res.json()) as Array<{ id: string; data: unknown }>;
  for (const row of rows) {
    if (String(row.id || '').toLowerCase() === needle) {
      return unwrapJson<T>(row.data);
    }
  }
  return null;
}

export async function sbGetMemberByEmail<T extends { email?: string }>(
  cfg: SupabaseConfig,
  email: string
): Promise<T | null> {
  const needle = email.trim().toLowerCase();
  if (!needle) return null;
  const res = await sbFetch(
    cfg,
    `rgf_members?select=email,data&email=ilike.${encodeURIComponent(escapeIlikeExact(needle))}&limit=10`
  );
  const rows = (await res.json()) as Array<{ email: string; data: unknown }>;
  for (const row of rows) {
    if (String(row.email || '').toLowerCase() === needle) {
      return unwrapJson<T>(row.data);
    }
  }
  return null;
}

export async function sbUpsertMember<
  T extends { id: string; fullName?: string; email?: string; phone?: string; updatedAtMs: number }
>(cfg: SupabaseConfig, u: T): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_members?on_conflict=id`,
    {
      method: 'POST',
      body: JSON.stringify([
        {
          id: u.id,
          full_name: u.fullName || 'Member',
          email: u.email || '',
          phone: u.phone || '',
          data: u,
          updated_at_ms: u.updatedAtMs,
        },
      ]),
    },
    { Prefer: 'resolution=merge-duplicates,return=minimal' }
  );
}

export async function sbListMembers<T>(cfg: SupabaseConfig): Promise<T[]> {
  const rows = await sbPaginatedAll<{ data: unknown }>(
    cfg,
    `rgf_members?select=data&order=updated_at_ms.desc`,
    5000
  );
  const out: T[] = [];
  for (const r of rows) {
    const parsed = unwrapJson<T>(r.data);
    if (parsed) out.push(parsed);
  }
  return out;
}

export async function sbListMemberPhones(cfg: SupabaseConfig): Promise<string[]> {
  const rows = await sbPaginatedAll<{ phone: string }>(
    cfg,
    `rgf_members?select=phone`,
    5000
  );
  return rows.map((r) => String(r.phone || ''));
}

export async function sbCountMembers(cfg: SupabaseConfig): Promise<number> {
  return sbCountExact(cfg, 'rgf_members', 'id');
}

export async function sbDeleteMemberCascade(cfg: SupabaseConfig, userId: string): Promise<void> {
  const pat = encodeURIComponent(escapeIlikeExact(userId.trim()));
  await Promise.all([
    sbFetch(cfg, `rgf_members?id=ilike.${pat}`, { method: 'DELETE' }),
    sbFetch(cfg, `rgf_requests?user_id=ilike.${pat}`, { method: 'DELETE' }),
    sbFetch(cfg, `rgf_support_messages?user_id=ilike.${pat}`, { method: 'DELETE' }),
  ]);
}

export async function sbGetRequestById<T>(cfg: SupabaseConfig, id: string): Promise<T | null> {
  const res = await sbFetch(
    cfg,
    `rgf_requests?select=data&id=eq.${encodeURIComponent(id)}&limit=1`
  );
  const rows = (await res.json()) as Array<{ data: unknown }>;
  return rows.length > 0 ? unwrapJson<T>(rows[0].data) : null;
}

export async function sbUpsertRequest<
  T extends { id: string; userId: string; type: string; status: string; amount: number; date?: string }
>(cfg: SupabaseConfig, r: T): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_requests?on_conflict=id`,
    {
      method: 'POST',
      body: JSON.stringify([
        {
          id: r.id,
          user_id: r.userId,
          type: r.type,
          status: r.status,
          amount: r.amount,
          date_label: r.date || '',
          data: r,
          updated_at_ms: Date.now(),
        },
      ]),
    },
    { Prefer: 'resolution=merge-duplicates,return=minimal' }
  );
}

export async function sbListRequests<T>(cfg: SupabaseConfig, userId?: string): Promise<T[]> {
  const rows = userId
    ? await sbPaginatedAll<{ user_id: string; data: unknown }>(
        cfg,
        `rgf_requests?select=user_id,data&user_id=ilike.${encodeURIComponent(escapeIlikeExact(userId.trim()))}&order=updated_at_ms.desc`,
        200
      )
    : await sbPaginatedAll<{ user_id: string; data: unknown }>(
        cfg,
        `rgf_requests?select=user_id,data&order=updated_at_ms.desc`,
        3000
      );
  const needle = userId?.trim().toLowerCase();
  const out: T[] = [];
  for (const r of rows) {
    if (needle && String(r.user_id || '').toLowerCase() !== needle) continue;
    const parsed = unwrapJson<T>(r.data);
    if (parsed) out.push(parsed);
  }
  return out;
}

export async function sbResolveRequestAtomic<T>(
  cfg: SupabaseConfig,
  reqId: string,
  status: 'approved' | 'rejected',
  item: T
): Promise<boolean> {
  const res = await sbFetch(
    cfg,
    `rgf_requests?id=eq.${encodeURIComponent(reqId)}&status=eq.pending`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        data: item,
        updated_at_ms: Date.now(),
      }),
    },
    { Prefer: 'return=representation' }
  );
  const updated = (await res.json()) as unknown[];
  return Array.isArray(updated) && updated.length > 0;
}

export async function sbDeleteRequest(cfg: SupabaseConfig, reqId: string): Promise<void> {
  await sbFetch(cfg, `rgf_requests?id=eq.${encodeURIComponent(reqId)}`, { method: 'DELETE' });
}

export async function sbGetOrderById<T>(cfg: SupabaseConfig, orderId: string): Promise<T | null> {
  const res = await sbFetch(
    cfg,
    `rgf_orders?select=data&order_id=eq.${encodeURIComponent(orderId)}&limit=1`
  );
  const rows = (await res.json()) as Array<{ data: unknown }>;
  return rows.length > 0 ? unwrapJson<T>(rows[0].data) : null;
}

export async function sbUpsertOrder<
  T extends { orderId: string; requestId?: string; userId: string; status: string; amount: number; createdAt?: number }
>(cfg: SupabaseConfig, o: T): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_orders?on_conflict=order_id`,
    {
      method: 'POST',
      body: JSON.stringify([
        {
          order_id: o.orderId,
          request_id: o.requestId || '',
          user_id: o.userId,
          status: o.status,
          amount: o.amount,
          created_at_ms: o.createdAt || Date.now(),
          data: o,
        },
      ]),
    },
    { Prefer: 'resolution=merge-duplicates,return=minimal' }
  );
}

export async function sbListOrders<T>(cfg: SupabaseConfig): Promise<T[]> {
  const rows = await sbPaginatedAll<{ data: unknown }>(
    cfg,
    `rgf_orders?select=data&order=created_at_ms.desc`,
    2000
  );
  const out: T[] = [];
  for (const r of rows) {
    const parsed = unwrapJson<T>(r.data);
    if (parsed) out.push(parsed);
  }
  return out;
}

export async function sbUpsertSupportMessage<
  T extends {
    id: string;
    userId: string;
    sender: string;
    readByAdmin?: boolean;
    readByUser?: boolean;
    createdAtMs?: number;
  }
>(cfg: SupabaseConfig, m: T): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_support_messages?on_conflict=id`,
    {
      method: 'POST',
      body: JSON.stringify([
        {
          id: m.id,
          user_id: m.userId,
          sender: m.sender,
          read_by_admin: m.readByAdmin ? 1 : 0,
          read_by_user: m.readByUser ? 1 : 0,
          data: m,
          created_at_ms: m.createdAtMs || Date.now(),
        },
      ]),
    },
    { Prefer: 'resolution=merge-duplicates,return=minimal' }
  );
}

export async function sbListSupportMessages<T>(cfg: SupabaseConfig, userId?: string): Promise<T[]> {
  const rows = userId
    ? await sbPaginatedAll<{ user_id: string; data: unknown }>(
        cfg,
        `rgf_support_messages?select=user_id,data&user_id=ilike.${encodeURIComponent(escapeIlikeExact(userId.trim()))}&order=created_at_ms.asc`,
        500
      )
    : await sbPaginatedAll<{ user_id: string; data: unknown }>(
        cfg,
        `rgf_support_messages?select=user_id,data&order=created_at_ms.asc`,
        2000
      );
  const needle = userId?.trim().toLowerCase();
  const out: T[] = [];
  for (const r of rows) {
    if (needle && String(r.user_id || '').toLowerCase() !== needle) continue;
    const parsed = unwrapJson<T>(r.data);
    if (parsed) out.push(parsed);
  }
  return out;
}

export async function sbBulkUpsert(
  cfg: SupabaseConfig,
  table: string,
  conflictCol: string,
  rows: Array<Record<string, unknown>>,
  chunkSize = 100
): Promise<number> {
  let sent = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    if (chunk.length === 0) continue;
    await sbFetch(
      cfg,
      `${table}?on_conflict=${encodeURIComponent(conflictCol)}`,
      {
        method: 'POST',
        body: JSON.stringify(chunk),
      },
      { Prefer: 'resolution=merge-duplicates,return=minimal' }
    );
    sent += chunk.length;
  }
  return sent;
}

export async function sbDeleteSupportMessagesByUser(cfg: SupabaseConfig, userId: string): Promise<void> {
  await sbFetch(
    cfg,
    `rgf_support_messages?user_id=ilike.${encodeURIComponent(escapeIlikeExact(userId.trim()))}`,
    { method: 'DELETE' }
  );
}

export async function sbHealthCounts(cfg: SupabaseConfig) {
  const [usersCount, requestsCount, ordersCount, supportMessagesCount] = await Promise.all([
    sbCountExact(cfg, 'rgf_members', 'id'),
    sbCountExact(cfg, 'rgf_requests', 'id'),
    sbCountExact(cfg, 'rgf_orders', 'order_id'),
    sbCountExact(cfg, 'rgf_support_messages', 'id'),
  ]);
  return { usersCount, requestsCount, ordersCount, supportMessagesCount };
}
