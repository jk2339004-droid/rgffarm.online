// Cloudflare Pages Functions + D1 Backend for RGF Royal Goat Farm
// Runs automatically on Cloudflare Pages at /api/* with zero external dependencies.
// Required Cloudflare binding: D1 Database named "DB" (Settings > Bindings > D1 database).

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<unknown>;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

type DbHandle = D1Database;

interface PagesEnv {
  DB?: D1Database;
  ADMIN_PASSCODE?: string;
  MERCHANT_PROVIDER?: string;
  MERCHANT_WEBHOOK_SECRET?: string;
  MERCHANT_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
  params: { path?: string | string[] };
}

type GatewayProvider = 'duitnow' | 'tng' | 'maybank' | 'boost' | 'bank';

interface BoundAccount {
  id: string;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  bankName: string;
  accountName: string;
  accountNumber: string;
  boundAt: string;
}

interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  walletBalance: number;
  totalEarnings: number;
  activePlanId: string | null;
  status: 'active' | 'banned';
  banReason?: string;
  createdAt: string;
  registeredAtMs: number;
  fundPassword?: string;
  avatarLogo?: string;
  referralCode?: string;
  spinCredits: number;
  totalSpinsUsed: number;
  freeTaskUsed: boolean;
  boundAccounts: BoundAccount[];
  paidSpinPlanIdsClaimed: string[];
  realName?: string;
  realNameVerified?: boolean;
  validReferralsCount?: number;
  teamSizeCount?: number;
  managementRole?: string | null;
  passwordSalt?: string;
  passwordHash?: string;
  passwordAlgo?: 'pbkdf2' | 'scrypt';
  updatedAtMs: number;
}

interface StoredRequest {
  id: string;
  userId: string;
  userName: string;
  userPhone?: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  method: string;
  reference: string;
  accountName?: string;
  accountNumber?: string;
  date: string;
  status: 'pending' | 'approved' | 'rejected';
  orderId?: string;
  receiptImage?: string;
  createdAtMs: number;
}

interface StoredOrder {
  orderId: string;
  requestId: string;
  userId: string;
  amount: number;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  accountName: string;
  accountNumber: string;
  status: 'created' | 'pending' | 'paid' | 'rejected' | 'expired' | 'cancelled';
  reference: string;
  receiptImage?: string;
  createdAt: number;
  expiresAt: number;
  updatedAt: number;
  paidAt?: number;
  credited: boolean;
  approvalSource?: 'webhook' | 'admin';
  userWalletCreditedAt?: number;
}

interface SupportMsg {
  id: string;
  userId: string;
  sender: 'user' | 'admin';
  senderName: string;
  text: string;
  timestamp: string;
  readByAdmin: boolean;
  readByUser: boolean;
  isChatInvite?: boolean;
  createdAtMs: number;
}

interface UserDailyProgress {
  dateKey: string;
  earned: number;
  roundsDone: number;
}

const ADMIN_SESSION_COOKIE = 'rgf_admin_sess';
const USER_SESSION_COOKIE = 'rgf_user_sess';
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 10; // 10-year rolling admin session
const USER_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30-day rolling member session
const ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,80}$/;
const USER_ID_REGEX = /^[A-Za-z0-9_-]{2,40}$/;
const ALLOWED_PROVIDERS = new Set<GatewayProvider>(['duitnow', 'tng', 'maybank', 'boost', 'bank']);
const MAX_RECEIPT_LEN = 800_000;

let schemaReady = false;
const kvCache = new Map<string, { value: unknown; exp: number }>();
const memberCache = new Map<string, { value: StoredUser | null; exp: number }>();
const MEMBER_CACHE_TTL_MS = 20_000;
const KV_CACHE_TTL_MS: Record<string, number> = {
  site_controls: 300_000,
  app_content: 300_000,
  admin_auth: 300_000,
  admin_sessions: 120_000,
  user_sessions: 120_000,
  user_daily_progress: 30_000,
};
let healthCache: { payload: Record<string, unknown>; exp: number } | null = null;
let adminUsersCache: { key: string; payload: Record<string, unknown>; exp: number } | null = null;
let adminCacheGeneration = 1;

function invalidateMemberCache(userId?: string) {
  if (!userId) {
    memberCache.clear();
    return;
  }
  const lower = userId.trim().toLowerCase();
  for (const k of Array.from(memberCache.keys())) {
    if (k.toLowerCase() === lower) memberCache.delete(k);
  }
}

function invalidateAdminUsersCache() {
  adminUsersCache = null;
  healthCache = null;
  adminCacheGeneration += 1;
}

interface EdgeCacheLike {
  match(req: Request): Promise<Response | undefined>;
  put(req: Request, res: Response): Promise<void>;
  delete(req: Request): Promise<boolean>;
}

function getEdgeCache(): EdgeCacheLike | null {
  const c = (globalThis as unknown as { caches?: { default?: EdgeCacheLike } }).caches?.default;
  return c && typeof c.match === 'function' ? c : null;
}

async function purgeEdgeCachePath(origin: string, targetPath: string): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    await cache.delete(new Request(`${origin}${targetPath}`, { method: 'GET' }));
  } catch {
    // ignore edge cache delete errors
  }
}

async function purgeAdminUsersEdgeCache(): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  const targets = [
    'https://rgf-internal-cache.local/admin-users?l=500&o=0',
    'https://rgf-internal-cache.local/admin-users?l=200&o=0',
    'https://rgf-internal-cache.local/admin-users?l=1000&o=0',
  ];
  await Promise.all(
    targets.map((u) => cache.delete(new Request(u, { method: 'GET' })).catch(() => false))
  );
}

function idCaseVariants(rawId: string): string[] {
  const trimmed = rawId.trim();
  if (!trimmed) return [];
  return Array.from(new Set([trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()]));
}

function clampPagination(url: URL, defaultLimit: number, maxLimit = 1000): { limit: number; offset: number } {
  const rawLimit = Number(url.searchParams.get('limit'));
  const rawOffset = Number(url.searchParams.get('offset'));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(maxLimit, Math.floor(rawLimit)) : defaultLimit;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
  return { limit, offset };
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(extraHeaders || {}),
  };
  return new Response(JSON.stringify(data), { status, headers });
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, maxLen);
}

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('60') && digits.length >= 10) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 9) return digits.slice(1);
  return digits;
}

function getMalaysiaDateKey(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function formatNowShort(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date())
    .replace(',', '');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const buf = new ArrayBuffer(len);
  const out = new Uint8Array(buf);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function randomHex(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return bytesToHex(new Uint8Array(digest));
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function safeEqualText(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  return timingSafeEqualHex(ha, hb);
}

async function hashPasswordPbkdf2(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

async function verifyPasswordHash(
  candidate: string,
  saltHex?: string,
  storedHash?: string,
  algo?: string
): Promise<boolean> {
  if (!candidate || !saltHex || !storedHash) return false;
  if (algo === 'scrypt') {
    // Scrypt hashes from legacy Node imports cannot be verified natively in Web Crypto without nodejs_compat.
    return false;
  }
  try {
    const computed = await hashPasswordPbkdf2(candidate, saltHex);
    return timingSafeEqualHex(computed, storedHash);
  } catch {
    return false;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  const m = req.method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return true;
  if (req.headers.get('x-requested-with')) return true;
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = (
      (req.headers.get('x-forwarded-host') || '').split(',')[0].trim() ||
      req.headers.get('host') ||
      new URL(req.url).host
    ).toLowerCase();
    return Boolean(reqHost && originHost === reqHost);
  } catch {
    return false;
  }
}

function extractBearer(req: Request): string | null {
  const h = req.headers.get('authorization') || '';
  if (!h.startsWith('Bearer ')) return null;
  const tok = h.slice(7).trim();
  return tok.length >= 32 && tok !== 'cookie-session' ? tok : null;
}

function makeSessionCookie(name: string, token: string, ttlMs: number): string {
  const maxAgeSec = Math.floor(ttlMs / 1000);
  return `${name}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function makeClearCookie(name: string): string {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const raw = await req.json();
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const REQUIRED_INDEX_NAMES = [
  'idx_rgf_members_email',
  'idx_rgf_members_phone',
  'idx_rgf_members_updated_at',
  'idx_rgf_requests_user_id',
  'idx_rgf_requests_status',
  'idx_rgf_requests_updated_at',
  'idx_rgf_orders_user_id',
  'idx_rgf_orders_request_id',
  'idx_rgf_orders_created_at',
  'idx_rgf_support_user_id',
  'idx_rgf_support_created_at',
];

function buildIndexStatements(db: D1Database): D1PreparedStatement[] {
  return [
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_members_email ON rgf_members (email)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_members_phone ON rgf_members (phone)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_members_updated_at ON rgf_members (updated_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_requests_user_id ON rgf_requests (user_id, updated_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_requests_status ON rgf_requests (status, updated_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_requests_updated_at ON rgf_requests (updated_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_orders_user_id ON rgf_orders (user_id, created_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_orders_request_id ON rgf_orders (request_id)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_orders_created_at ON rgf_orders (created_at_ms DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_support_user_id ON rgf_support_messages (user_id, created_at_ms ASC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_rgf_support_created_at ON rgf_support_messages (created_at_ms ASC)`),
  ];
}

async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  // Fast check: verify table AND all required non-expression B-tree indexes exist.
  try {
    await db.prepare('SELECT 1 FROM rgf_app_store LIMIT 1').first();
    const placeholders = REQUIRED_INDEX_NAMES.map(() => '?').join(', ');
    const idxRow = await db
      .prepare(`SELECT COUNT(*) as c FROM sqlite_master WHERE type = 'index' AND name IN (${placeholders})`)
      .bind(...REQUIRED_INDEX_NAMES)
      .first<{ c: number }>();
    if ((Number(idxRow?.c) || 0) >= REQUIRED_INDEX_NAMES.length) {
      schemaReady = true;
      return;
    }
    await db.batch([
      ...buildIndexStatements(db),
      db.prepare(`UPDATE rgf_members SET email = LOWER(email) WHERE email != LOWER(email)`),
    ]);
    schemaReady = true;
    return;
  } catch {
    // Table missing or index migration fallback — initialize full schema + indexes
  }
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS rgf_members (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL DEFAULT 'Member',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL DEFAULT '{}',
      updated_at_ms INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rgf_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'deposit',
      status TEXT NOT NULL DEFAULT 'pending',
      amount REAL NOT NULL DEFAULT 0,
      date_label TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL DEFAULT '{}',
      updated_at_ms INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rgf_orders (
      order_id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL DEFAULT '',
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'created',
      amount REAL NOT NULL DEFAULT 0,
      created_at_ms INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL DEFAULT '{}'
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rgf_support_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      sender TEXT NOT NULL DEFAULT 'user',
      read_by_admin INTEGER NOT NULL DEFAULT 0,
      read_by_user INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL DEFAULT '{}',
      created_at_ms INTEGER NOT NULL DEFAULT 0
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rgf_app_store (
      key TEXT PRIMARY KEY,
      data TEXT NOT NULL DEFAULT '{}',
      updated_at_ms INTEGER NOT NULL DEFAULT 0
    )`),
    ...buildIndexStatements(db),
  ]);
  schemaReady = true;
}

function cacheKey(_db: DbHandle, key: string): string {
  return `d1:${key}`;
}

async function getKv<T>(db: DbHandle, key: string): Promise<T | null> {
  const ttl = KV_CACHE_TTL_MS[key];
  const ck = cacheKey(db, key);
  if (ttl) {
    const cached = kvCache.get(ck);
    if (cached && cached.exp > Date.now()) {
      return cached.value as T | null;
    }
  }
  let parsed: T | null = null;
  const row = await db
    .prepare('SELECT data FROM rgf_app_store WHERE key = ?')
    .bind(key)
    .first<{ data: string }>();
  if (row?.data) {
    try {
      parsed = JSON.parse(row.data) as T;
    } catch {
      parsed = null;
    }
  }
  if (ttl) {
    kvCache.set(ck, { value: parsed, exp: Date.now() + ttl });
  }
  return parsed;
}

async function setKv(db: DbHandle, key: string, value: unknown): Promise<void> {
  await db
    .prepare(
      `INSERT INTO rgf_app_store (key, data, updated_at_ms) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at_ms = excluded.updated_at_ms`
    )
    .bind(key, JSON.stringify(value), Date.now())
    .run();
  const ttl = KV_CACHE_TTL_MS[key];
  const ck = cacheKey(db, key);
  if (ttl) {
    kvCache.set(ck, { value, exp: Date.now() + ttl });
  } else {
    kvCache.delete(ck);
  }
  if (key === 'app_content' || key === 'admin_auth') {
    healthCache = null;
  }
}

function publicUser(u: StoredUser): Record<string, unknown> {
  const { passwordSalt: _s, passwordHash: _h, passwordAlgo: _a, ...rest } = u;
  return rest;
}

async function getMember(db: DbHandle, userId: string): Promise<StoredUser | null> {
  const variants = idCaseVariants(userId);
  if (variants.length === 0) return null;
  const cacheKeyId = variants[0].toLowerCase();
  const cached = memberCache.get(cacheKeyId);
  if (cached && cached.exp > Date.now()) {
    return cached.value ? { ...cached.value } : null;
  }
  const placeholders = variants.map(() => '?').join(', ');
  const row = await db
    .prepare(`SELECT data FROM rgf_members WHERE id IN (${placeholders}) LIMIT 1`)
    .bind(...variants)
    .first<{ data: string }>();
  let parsed: StoredUser | null = null;
  if (row?.data) {
    try {
      parsed = JSON.parse(row.data) as StoredUser;
    } catch {
      parsed = null;
    }
  }
  memberCache.set(cacheKeyId, { value: parsed, exp: Date.now() + MEMBER_CACHE_TTL_MS });
  return parsed ? { ...parsed } : null;
}

async function getMemberByEmail(db: DbHandle, email: string): Promise<StoredUser | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const row = await db
    .prepare('SELECT data FROM rgf_members WHERE email = ? LIMIT 1')
    .bind(clean)
    .first<{ data: string }>();
  if (!row?.data) return null;
  try {
    return JSON.parse(row.data) as StoredUser;
  } catch {
    return null;
  }
}

async function upsertMember(db: DbHandle, u: StoredUser): Promise<void> {
  u.email = (u.email || '').trim().toLowerCase();
  u.updatedAtMs = Date.now();
  await db
    .prepare(
      `INSERT INTO rgf_members (id, full_name, email, phone, data, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         full_name = excluded.full_name,
         email = excluded.email,
         phone = excluded.phone,
         data = excluded.data,
         updated_at_ms = excluded.updated_at_ms`
    )
    .bind(u.id, u.fullName || 'Member', u.email, u.phone || '', JSON.stringify(u), u.updatedAtMs)
    .run();
  memberCache.set(u.id.toLowerCase(), { value: { ...u }, exp: Date.now() + MEMBER_CACHE_TTL_MS });
  invalidateAdminUsersCache();
  void purgeAdminUsersEdgeCache();
}

async function listMembers(db: DbHandle, limit = 500, offset = 0): Promise<StoredUser[]> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const res = await db
    .prepare('SELECT data FROM rgf_members ORDER BY updated_at_ms DESC LIMIT ? OFFSET ?')
    .bind(safeLimit, safeOffset)
    .all<{ data: string }>();
  const out: StoredUser[] = [];
  for (const r of res.results || []) {
    try {
      out.push(JSON.parse(r.data) as StoredUser);
    } catch {
      // skip malformed row
    }
  }
  return out.sort((a, b) => (b.registeredAtMs || 0) - (a.registeredAtMs || 0));
}

async function listAllPaged<T>(
  fetchPage: (limit: number, offset: number) => Promise<T[]>,
  pageSize = 500,
  maxTotal = 5000
): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  while (out.length < maxTotal) {
    const batch = await fetchPage(pageSize, offset);
    if (!batch.length) break;
    out.push(...batch);
    if (batch.length < pageSize) break;
    offset += batch.length;
  }
  return out;
}

async function getRequestById(db: DbHandle, id: string): Promise<StoredRequest | null> {
  const row = await db
    .prepare('SELECT data FROM rgf_requests WHERE id = ? LIMIT 1')
    .bind(id)
    .first<{ data: string }>();
  if (!row?.data) return null;
  try {
    return JSON.parse(row.data) as StoredRequest;
  } catch {
    return null;
  }
}

async function upsertRequest(db: DbHandle, r: StoredRequest): Promise<void> {
  await db
    .prepare(
      `INSERT INTO rgf_requests (id, user_id, type, status, amount, date_label, data, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         user_id = excluded.user_id,
         type = excluded.type,
         status = excluded.status,
         amount = excluded.amount,
         date_label = excluded.date_label,
         data = excluded.data,
         updated_at_ms = excluded.updated_at_ms`
    )
    .bind(r.id, r.userId, r.type, r.status, r.amount, r.date || '', JSON.stringify(r), Date.now())
    .run();
  invalidateAdminUsersCache();
  void purgeAdminUsersEdgeCache();
}

async function listRequests(db: DbHandle, userId?: string, limit?: number, offset = 0): Promise<StoredRequest[]> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit ?? (userId ? 100 : 500))));
  const safeOffset = Math.max(0, Math.floor(offset));
  let res: { results?: { data: string }[] };
  if (userId) {
    const variants = idCaseVariants(userId);
    const placeholders = variants.map(() => '?').join(', ');
    res = await db
      .prepare(`SELECT data FROM rgf_requests WHERE user_id IN (${placeholders}) ORDER BY updated_at_ms DESC LIMIT ? OFFSET ?`)
      .bind(...variants, safeLimit, safeOffset)
      .all<{ data: string }>();
  } else {
    res = await db
      .prepare('SELECT data FROM rgf_requests ORDER BY updated_at_ms DESC LIMIT ? OFFSET ?')
      .bind(safeLimit, safeOffset)
      .all<{ data: string }>();
  }
  const out: StoredRequest[] = [];
  for (const r of res.results || []) {
    try {
      out.push(JSON.parse(r.data) as StoredRequest);
    } catch {
      // skip
    }
  }
  return out.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}

async function getOrderById(db: DbHandle, orderId: string): Promise<StoredOrder | null> {
  const row = await db
    .prepare('SELECT data FROM rgf_orders WHERE order_id = ? LIMIT 1')
    .bind(orderId)
    .first<{ data: string }>();
  if (!row?.data) return null;
  try {
    return JSON.parse(row.data) as StoredOrder;
  } catch {
    return null;
  }
}

async function upsertOrder(db: DbHandle, o: StoredOrder): Promise<void> {
  await db
    .prepare(
      `INSERT INTO rgf_orders (order_id, request_id, user_id, status, amount, created_at_ms, data)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(order_id) DO UPDATE SET
         request_id = excluded.request_id,
         user_id = excluded.user_id,
         status = excluded.status,
         amount = excluded.amount,
         data = excluded.data`
    )
    .bind(o.orderId, o.requestId || '', o.userId, o.status, o.amount, o.createdAt || Date.now(), JSON.stringify(o))
    .run();
}

async function listOrders(db: DbHandle, limit = 200, offset = 0): Promise<StoredOrder[]> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));
  const res = await db
    .prepare('SELECT data FROM rgf_orders ORDER BY created_at_ms DESC LIMIT ? OFFSET ?')
    .bind(safeLimit, safeOffset)
    .all<{ data: string }>();
  const out: StoredOrder[] = [];
  for (const r of res.results || []) {
    try {
      out.push(JSON.parse(r.data) as StoredOrder);
    } catch {
      // skip
    }
  }
  return out;
}

async function upsertSupportMessage(db: DbHandle, m: SupportMsg): Promise<void> {
  await db
    .prepare(
      `INSERT INTO rgf_support_messages (id, user_id, sender, read_by_admin, read_by_user, data, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         read_by_admin = excluded.read_by_admin,
         read_by_user = excluded.read_by_user,
         data = excluded.data`
    )
    .bind(
      m.id,
      m.userId,
      m.sender,
      m.readByAdmin ? 1 : 0,
      m.readByUser ? 1 : 0,
      JSON.stringify(m),
      m.createdAtMs || Date.now()
    )
    .run();
}

async function listSupportMessages(db: DbHandle, userId?: string, limit?: number, offset = 0): Promise<SupportMsg[]> {
  const safeLimit = Math.min(1000, Math.max(1, Math.floor(limit ?? (userId ? 200 : 500))));
  const safeOffset = Math.max(0, Math.floor(offset));
  let res: { results?: { data: string }[] };
  if (userId) {
    const variants = idCaseVariants(userId);
    const placeholders = variants.map(() => '?').join(', ');
    res = await db
      .prepare(`SELECT data FROM rgf_support_messages WHERE user_id IN (${placeholders}) ORDER BY created_at_ms ASC LIMIT ? OFFSET ?`)
      .bind(...variants, safeLimit, safeOffset)
      .all<{ data: string }>();
  } else {
    res = await db
      .prepare('SELECT data FROM rgf_support_messages ORDER BY created_at_ms ASC LIMIT ? OFFSET ?')
      .bind(safeLimit, safeOffset)
      .all<{ data: string }>();
  }
  const out: SupportMsg[] = [];
  for (const r of res.results || []) {
    try {
      out.push(JSON.parse(r.data) as SupportMsg);
    } catch {
      // skip
    }
  }
  return out;
}

async function creditMemberWallet(db: D1Database, userId: string, amount: number): Promise<StoredUser | null> {
  const cleanAmt = Number(amount);
  if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) return getMember(db, userId);
  let u = await getMember(db, userId);
  if (!u) {
    u = {
      id: userId,
      fullName: `Member ${userId}`,
      email: '',
      phone: '+60',
      walletBalance: 0,
      totalEarnings: 0,
      activePlanId: null,
      status: 'active',
      createdAt: formatNowShort(),
      registeredAtMs: Date.now(),
      spinCredits: 0,
      totalSpinsUsed: 0,
      freeTaskUsed: false,
      boundAccounts: [],
      paidSpinPlanIdsClaimed: [],
      updatedAtMs: Date.now(),
    };
  }
  u.walletBalance = Number(((Number(u.walletBalance) || 0) + cleanAmt).toFixed(2));
  await upsertMember(db, u);
  return u;
}

async function getAdminAuth(db: D1Database): Promise<{ salt: string; hash: string; claimedAt: number; updatedAt?: number } | null> {
  return getKv(db, 'admin_auth');
}

async function isValidAdminSession(req: Request, db: D1Database): Promise<boolean> {
  const bearer = extractBearer(req);
  const cookies = parseCookies(req);
  const cookieTok = bearer ? null : cookies[ADMIN_SESSION_COOKIE] || null;
  const rawToken = bearer || cookieTok;
  if (!rawToken || rawToken.length < 32) return false;
  if (!bearer && cookieTok && !isSameOriginOrCustomHeader(req)) return false;

  const sessions = (await getKv<Record<string, number>>(db, 'admin_sessions')) || {};
  const tokenHash = await sha256Hex(rawToken);
  const exp = sessions[tokenHash];
  const now = Date.now();
  if (!exp || exp <= now) return false;

  if (exp - now < ADMIN_SESSION_TTL_MS - 1000 * 60 * 60) {
    sessions[tokenHash] = now + ADMIN_SESSION_TTL_MS;
    await setKv(db, 'admin_sessions', sessions);
  }
  return true;
}

async function createAdminSession(db: D1Database): Promise<{ token: string; cookie: string }> {
  const token = randomHex(32);
  const hash = await sha256Hex(token);
  const now = Date.now();
  const sessions = (await getKv<Record<string, number>>(db, 'admin_sessions')) || {};
  for (const [k, exp] of Object.entries(sessions)) {
    if (exp <= now) delete sessions[k];
  }
  sessions[hash] = now + ADMIN_SESSION_TTL_MS;
  await setKv(db, 'admin_sessions', sessions);
  return { token, cookie: makeSessionCookie(ADMIN_SESSION_COOKIE, token, ADMIN_SESSION_TTL_MS) };
}

async function createUserSession(db: D1Database, userId: string): Promise<{ token: string; cookie: string }> {
  const token = randomHex(32);
  const hash = await sha256Hex(token);
  const now = Date.now();
  const sessions =
    (await getKv<Record<string, { userId: string; expiresAt: number }>>(db, 'user_sessions')) || {};
  for (const [k, entry] of Object.entries(sessions)) {
    if (!entry || entry.expiresAt <= now) delete sessions[k];
  }
  sessions[hash] = { userId, expiresAt: now + USER_SESSION_TTL_MS };
  await setKv(db, 'user_sessions', sessions);
  return { token, cookie: makeSessionCookie(USER_SESSION_COOKIE, token, USER_SESSION_TTL_MS) };
}

async function getSessionUserId(req: Request, db: D1Database): Promise<string | null> {
  const bearer = extractBearer(req);
  const cookies = parseCookies(req);
  const rawToken = bearer || cookies[USER_SESSION_COOKIE] || null;
  if (!rawToken || rawToken.length < 32) return null;
  const sessions =
    (await getKv<Record<string, { userId: string; expiresAt: number }>>(db, 'user_sessions')) || {};
  const entry = sessions[await sha256Hex(rawToken)];
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}

async function getUserDailyProgress(db: D1Database, userId: string): Promise<UserDailyProgress> {
  const today = getMalaysiaDateKey();
  const map = (await getKv<Record<string, UserDailyProgress>>(db, 'user_daily_progress')) || {};
  const entry = map[userId];
  if (!entry || entry.dateKey !== today) {
    return { dateKey: today, earned: 0, roundsDone: 0 };
  }
  return entry;
}

async function saveUserDailyProgress(db: D1Database, userId: string, prog: UserDailyProgress): Promise<void> {
  const map = (await getKv<Record<string, UserDailyProgress>>(db, 'user_daily_progress')) || {};
  map[userId] = prog;
  await setKv(db, 'user_daily_progress', map);
}

function buildUsersSummary(users: StoredUser[]) {
  let active = 0;
  let banned = 0;
  let paid = 0;
  let free = 0;
  let totalWalletBalance = 0;
  let totalEarnings = 0;
  for (const u of users) {
    if (u.status === 'banned') banned++;
    else active++;
    if (u.activePlanId && u.activePlanId !== 'r0') paid++;
    else free++;
    totalWalletBalance += Number(u.walletBalance) || 0;
    totalEarnings += Number(u.totalEarnings) || 0;
  }
  return {
    total: users.length,
    active,
    banned,
    paid,
    free,
    totalWalletBalance: Number(totalWalletBalance.toFixed(2)),
    totalEarnings: Number(totalEarnings.toFixed(2)),
  };
}

function findServerTier(
  appContent: Record<string, unknown> | null,
  tierId: string | null
): Record<string, unknown> | null {
  if (!tierId) return null;
  const tiers = Array.isArray(appContent?.tiers) ? (appContent!.tiers as Record<string, unknown>[]) : [];
  const found = tiers.find((t) => String(t?.id || '') === tierId);
  if (found) return found;
  const defaults: Record<string, Record<string, unknown>> = {
    r0: { id: 'r0', name: 'Intern Goat Plan', minAmount: 0, maxRounds: 1, taskReward: 1.5, enabled: true },
    r1: { id: 'r1', name: 'R1 Boer Starter', minAmount: 100, maxRounds: 4, taskReward: 2.0, enabled: true },
    r2: { id: 'r2', name: 'R2 Jamnapari Pro', minAmount: 300, maxRounds: 6, taskReward: 3.5, enabled: true },
    r3: { id: 'r3', name: 'R3 Royal Breeding', minAmount: 600, maxRounds: 8, taskReward: 5.5, enabled: true },
  };
  return defaults[tierId] || null;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request: req, env } = context;
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (!env.DB) {
    return json(
      {
        ok: false,
        service: 'rgf-backend',
        d1Configured: false,
        sqlConfigured: false,
        sqlHydrated: false,
        error: 'Cloudflare D1 binding "DB" is not connected yet. Bind D1 database "rgffarm-db" as "DB".',
      },
      503
    );
  }
  // Serve public GET cache hits BEFORE touching D1 (0 D1 reads even on cold starts or D1 rate limits).
  if (
    method === 'GET' &&
    (path === '/api/health' || path === '/api/site/controls' || path === '/api/app/content' || path === '/api/public/feed')
  ) {
    const edgeCache = getEdgeCache();
    if (edgeCache) {
      const hit = await edgeCache.match(new Request(`${url.origin}${path}`, { method: 'GET' }));
      if (hit) return hit;
    }
    if (path === '/api/health' && healthCache && healthCache.exp > Date.now()) {
      return json({ ...healthCache.payload, serverNow: Date.now(), cached: true });
    }
  }
  const db: DbHandle = env.DB;
  try {
    await ensureSchema(db);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown D1 error');
    const lower = rawMsg.toLowerCase();
    if (lower.includes('exceeded') || lower.includes('quota') || lower.includes('row read') || lower.includes('rows read') || lower.includes('daily limit')) {
      return json(
        {
          ok: false,
          code: 'D1_LIMIT_EXCEEDED',
          error:
            'Cloudflare D1 daily read/write limit reached. Upgrade Cloudflare D1 to Workers Paid ($5/mo) or wait for the daily UTC reset.',
          detail: rawMsg.replace(/[\x00-\x1F\x7F]/g, ' ').trim().slice(0, 220),
        },
        429
      );
    }
    return json({ ok: false, error: 'D1 schema init failed.', detail: rawMsg }, 500);
  }

  try {
    // ---------------- Health ----------------
    if (method === 'GET' && path === '/api/health') {
      const edgeCache = getEdgeCache();
      const healthCacheReq = new Request(`${url.origin}/api/health`, { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(healthCacheReq);
        if (hit) return hit;
      }
      if (healthCache && healthCache.exp > Date.now()) {
        return json({ ...healthCache.payload, serverNow: Date.now(), cached: true });
      }
      const [uCnt, rCnt, oCnt, mCnt, content, adminAuth] = await Promise.all([
        db.prepare('SELECT COUNT(*) as c FROM rgf_members').first<{ c: number }>(),
        db.prepare('SELECT COUNT(*) as c FROM rgf_requests').first<{ c: number }>(),
        db.prepare('SELECT COUNT(*) as c FROM rgf_orders').first<{ c: number }>(),
        db.prepare('SELECT COUNT(*) as c FROM rgf_support_messages').first<{ c: number }>(),
        getKv(db, 'app_content'),
        getAdminAuth(db),
      ]);
      const payload = {
        ok: true,
        service: 'rgf-cloudflare-d1',
        sqlConfigured: true,
        sqlHydrated: true,
        d1Configured: true,
        usersCount: Number(uCnt?.c) || 0,
        requestsCount: Number(rCnt?.c) || 0,
        ordersCount: Number(oCnt?.c) || 0,
        supportMessagesCount: Number(mCnt?.c) || 0,
        appContentSaved: Boolean(content),
        adminClaimed: Boolean((env.ADMIN_PASSCODE || '').trim() || adminAuth),
      };
      healthCache = { payload, exp: Date.now() + 120_000 };
      const resp = json(
        { ...payload, serverNow: Date.now() },
        200,
        { 'Cache-Control': 'public, max-age=30, s-maxage=60' }
      );
      if (edgeCache) {
        try {
          await edgeCache.put(healthCacheReq, resp.clone());
        } catch {
          // ignore cache put errors
        }
      }
      return resp;
    }

    if (method === 'GET' && path === '/api/payments/health') {
      return json({
        ok: true,
        mode: 'cloudflare-d1-backend',
        provider: env.MERCHANT_PROVIDER || 'duitnow-merchant',
        webhookConfigured: Boolean((env.MERCHANT_WEBHOOK_SECRET || '').trim()),
        apiKeyConfigured: Boolean((env.MERCHANT_API_KEY || '').trim()),
        hostedGatewayConfigured: false,
        serverNow: Date.now(),
      });
    }

    if (method === 'GET' && path === '/api/payments/return') {
      const orderId = sanitizeText(url.searchParams.get('orderId') || url.searchParams.get('order_id'), 64);
      const target = ORDER_ID_REGEX.test(orderId)
        ? `/?payment_order=${encodeURIComponent(orderId)}`
        : '/';
      return Response.redirect(new URL(target, url.origin).toString(), 302);
    }

    // ---------------- Admin Auth ----------------
    if (method === 'GET' && path === '/api/payments/admin/status') {
      const envConfigured = Boolean((env.ADMIN_PASSCODE || '').trim());
      const claimed = Boolean(await getAdminAuth(db));
      const authenticated = await isValidAdminSession(req, db);
      return json({
        ok: true,
        envConfigured,
        claimed: envConfigured || claimed,
        authenticated,
        webhookConfigured: Boolean((env.MERCHANT_WEBHOOK_SECRET || '').trim()),
        provider: env.MERCHANT_PROVIDER || 'duitnow-merchant',
      });
    }

    if (method === 'POST' && path === '/api/payments/admin/claim') {
      const body = await readJsonBody(req);
      const pass = sanitizeText(body.passcode || body.password, 128);
      if (pass.length < 4) return json({ ok: false, error: 'Password must be at least 4 characters.' }, 400);
      const existing = await getAdminAuth(db);
      if ((env.ADMIN_PASSCODE || '').trim() || existing) {
        return json({ ok: false, error: 'Server Admin password is already set. Please sign in.' }, 409);
      }
      const salt = randomHex(16);
      const hash = await hashPasswordPbkdf2(pass, salt);
      await setKv(db, 'admin_auth', { salt, hash, claimedAt: Date.now(), updatedAt: Date.now() });
      const sess = await createAdminSession(db);
      return json({ ok: true, token: sess.token }, 200, { 'Set-Cookie': sess.cookie });
    }

    if (method === 'POST' && path === '/api/payments/admin/session') {
      const body = await readJsonBody(req);
      const pass = sanitizeText(body.passcode || body.password, 128);
      if (!pass) return json({ ok: false, error: 'Password is required.' }, 400);
      const envPass = sanitizeText(env.ADMIN_PASSCODE || '', 128);
      let ok = false;
      if (envPass) {
        ok = await safeEqualText(pass, envPass);
      } else {
        const stored = await getAdminAuth(db);
        if (stored) {
          ok = await verifyPasswordHash(pass, stored.salt, stored.hash);
        }
      }
      if (!ok) return json({ ok: false, error: 'Incorrect Server Admin password.' }, 401);
      const sess = await createAdminSession(db);
      return json({ ok: true, token: sess.token }, 200, { 'Set-Cookie': sess.cookie });
    }

    if (method === 'POST' && path === '/api/payments/admin/change-password') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const currentPass = sanitizeText(body.currentPasscode || body.currentPassword, 128);
      const newPass = sanitizeText(body.newPasscode || body.newPassword, 128);
      if (newPass.length < 4) return json({ ok: false, error: 'New password must be at least 4 characters.' }, 400);
      const stored = await getAdminAuth(db);
      if (stored && currentPass) {
        const ok = await verifyPasswordHash(currentPass, stored.salt, stored.hash);
        if (!ok) return json({ ok: false, error: 'Current password is incorrect.' }, 401);
      }
      const salt = randomHex(16);
      const hash = await hashPasswordPbkdf2(newPass, salt);
      await setKv(db, 'admin_auth', { salt, hash, claimedAt: stored?.claimedAt || Date.now(), updatedAt: Date.now() });
      await setKv(db, 'admin_sessions', {});
      const sess = await createAdminSession(db);
      return json({ ok: true, token: sess.token }, 200, { 'Set-Cookie': sess.cookie });
    }

    if (method === 'POST' && path === '/api/payments/admin/logout') {
      const cookies = parseCookies(req);
      const rawTok = extractBearer(req) || cookies[ADMIN_SESSION_COOKIE];
      if (rawTok) {
        const sessions = (await getKv<Record<string, number>>(db, 'admin_sessions')) || {};
        delete sessions[await sha256Hex(rawTok)];
        await setKv(db, 'admin_sessions', sessions);
      }
      return json({ ok: true }, 200, { 'Set-Cookie': makeClearCookie(ADMIN_SESSION_COOKIE) });
    }

    // ---------------- Site Controls & App Content ----------------
    if (method === 'GET' && path === '/api/site/controls') {
      const edgeCache = getEdgeCache();
      const cacheReq = new Request(`${url.origin}/api/site/controls`, { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(cacheReq);
        if (hit) return hit;
      }
      const controls = await getKv<Record<string, unknown>>(db, 'site_controls');
      const resp = json(
        { ok: true, controls: controls || null },
        200,
        { 'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=300' }
      );
      if (edgeCache) {
        try {
          await edgeCache.put(cacheReq, resp.clone());
        } catch {
          // ignore cache put errors
        }
      }
      return resp;
    }

    if (method === 'PUT' && path === '/api/admin/site/controls') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const prev = (await getKv<Record<string, unknown>>(db, 'site_controls')) || {};
      const next = { ...prev, ...body, updatedAtMs: Date.now() };
      await setKv(db, 'site_controls', next);
      await Promise.all([
        purgeEdgeCachePath(url.origin, '/api/site/controls'),
        purgeEdgeCachePath(url.origin, '/api/public/feed'),
      ]);
      return json({ ok: true, controls: next });
    }

    if (method === 'GET' && path === '/api/public/feed') {
      const edgeCache = getEdgeCache();
      const cacheReq = new Request(`${url.origin}/api/public/feed`, { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(cacheReq);
        if (hit) return hit;
      }
      const [controls, content] = await Promise.all([
        getKv<Record<string, unknown>>(db, 'site_controls'),
        getKv<Record<string, unknown>>(db, 'app_content'),
      ]);
      const resp = json(
        {
          ok: true,
          controls: controls || null,
          content: content || null,
          serverNow: Date.now(),
        },
        200,
        { 'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=300' }
      );
      if (edgeCache) {
        try {
          await edgeCache.put(cacheReq, resp.clone());
        } catch {
          // ignore cache put errors
        }
      }
      return resp;
    }

    if (method === 'GET' && path === '/api/app/content') {
      const edgeCache = getEdgeCache();
      const cacheReq = new Request(`${url.origin}/api/app/content`, { method: 'GET' });
      if (edgeCache) {
        const hit = await edgeCache.match(cacheReq);
        if (hit) return hit;
      }
      const content = await getKv<Record<string, unknown>>(db, 'app_content');
      const resp = json(
        { ok: true, content: content || null },
        200,
        { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' }
      );
      if (edgeCache) {
        try {
          await edgeCache.put(cacheReq, resp.clone());
        } catch {
          // ignore cache put errors
        }
      }
      return resp;
    }

    if (method === 'GET' && path === '/api/admin/app/content') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const content = await getKv<Record<string, unknown>>(db, 'app_content');
      return json({ ok: true, content: content || null });
    }

    if (method === 'PUT' && path === '/api/admin/app/content') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const prev = (await getKv<Record<string, unknown>>(db, 'app_content')) || {};
      const next: Record<string, unknown> = {
        ...prev,
        ...(Array.isArray(body.gateways) ? { gateways: body.gateways } : {}),
        ...(Array.isArray(body.tiers) ? { tiers: body.tiers } : {}),
        ...(Array.isArray(body.ranchTasks) ? { ranchTasks: body.ranchTasks } : {}),
        ...(Array.isArray(body.cashCodes) ? { cashCodes: body.cashCodes } : {}),
        ...(Array.isArray(body.moderatorApplications) ? { moderatorApplications: body.moderatorApplications } : {}),
        ...(Array.isArray(body.managementRanks) ? { managementRanks: body.managementRanks } : {}),
        ...(Array.isArray(body.planUpgradeReturns) ? { planUpgradeReturns: body.planUpgradeReturns } : {}),
        ...(body.publicCms && typeof body.publicCms === 'object' ? { publicCms: body.publicCms } : {}),
        updatedAtMs: Date.now(),
      };
      await setKv(db, 'app_content', next);
      await Promise.all([
        purgeEdgeCachePath(url.origin, '/api/app/content'),
        purgeEdgeCachePath(url.origin, '/api/public/feed'),
        purgeEdgeCachePath(url.origin, '/api/health'),
      ]);
      return json({ ok: true, content: next });
    }

    // ---------------- Merchant Orders ----------------
    if (method === 'POST' && path === '/api/payments/orders') {
      const body = await readJsonBody(req);
      const userId = sanitizeText(body.userId, 40);
      const amount = Number(body.amount);
      if (!USER_ID_REGEX.test(userId) || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
        return json({ ok: false, error: 'Invalid deposit order payload.' }, 400);
      }
      const now = Date.now();
      const orderId = sanitizeText(body.orderId, 80) || `RGF-${now}-${Math.floor(100 + Math.random() * 900)}`;
      const requestId = sanitizeText(body.requestId, 80) || `REQ-${now}-${Math.floor(100 + Math.random() * 900)}`;
      const ttlSeconds = Math.min(3600, Math.max(60, Number(body.ttlSeconds) || 900));
      const rawProvider = String(body.provider || 'duitnow') as GatewayProvider;
      const order: StoredOrder = {
        orderId,
        requestId,
        userId,
        amount: Number(amount.toFixed(2)),
        gatewayId: sanitizeText(body.gatewayId, 64) || 'gw-duitnow',
        gatewayName: sanitizeText(body.gatewayName, 100) || 'DuitNow QR',
        provider: ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'duitnow',
        accountName: sanitizeText(body.accountName, 120),
        accountNumber: sanitizeText(body.accountNumber, 80),
        status: 'created',
        reference: `MERCH-${orderId}`,
        createdAt: now,
        expiresAt: now + ttlSeconds * 1000,
        updatedAt: now,
        credited: false,
      };
      await upsertOrder(db, order);
      return json({ ok: true, order }, 201);
    }

    if (method === 'GET' && path === '/api/payments/orders') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const { limit, offset } = clampPagination(url, 200, 1000);
      const orders = await listOrders(db, limit, offset);
      return json({ ok: true, orders, pagination: { limit, offset, hasMore: orders.length === limit } });
    }

    const orderClaimMatch = path.match(/^\/api\/payments\/orders\/([^/]+)\/claim$/);
    if (method === 'POST' && orderClaimMatch) {
      const orderId = decodeURIComponent(orderClaimMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      const body = await readJsonBody(req);
      const ref = sanitizeText(body.reference, 120);
      const receipt =
        typeof body.receiptImage === 'string' && body.receiptImage.length <= MAX_RECEIPT_LEN
          ? body.receiptImage
          : undefined;
      if (ref) order.reference = ref;
      if (receipt) order.receiptImage = receipt;
      if (order.status === 'created') order.status = 'pending';
      order.updatedAt = Date.now();
      await upsertOrder(db, order);

      const user = await getMember(db, order.userId);
      const existingReq = order.requestId ? await getRequestById(db, order.requestId) : null;
      if (!existingReq) {
        const reqItem: StoredRequest = {
          id: order.requestId || `REQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          userId: user?.id || order.userId,
          userName: user?.fullName || `Member ${order.userId}`,
          userPhone: user?.phone || '',
          type: 'deposit',
          amount: order.amount,
          method: order.gatewayName,
          reference: order.reference,
          accountName: order.accountName,
          accountNumber: order.accountNumber,
          date: formatNowShort(),
          status: 'pending',
          orderId: order.orderId,
          receiptImage: order.receiptImage,
          createdAtMs: Date.now(),
        };
        await upsertRequest(db, reqItem);
      }
      return json({ ok: true, order });
    }

    const orderCancelMatch = path.match(/^\/api\/payments\/orders\/([^/]+)\/cancel$/);
    if (method === 'POST' && orderCancelMatch) {
      const orderId = decodeURIComponent(orderCancelMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      if (order.status !== 'paid') {
        order.status = 'cancelled';
        order.updatedAt = Date.now();
        await upsertOrder(db, order);
      }
      return json({ ok: true, order });
    }

    const orderAckMatch = path.match(/^\/api\/payments\/orders\/([^/]+)\/ack-credit$/);
    if (method === 'POST' && orderAckMatch) {
      const orderId = decodeURIComponent(orderAckMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      order.userWalletCreditedAt = Date.now();
      order.updatedAt = Date.now();
      await upsertOrder(db, order);
      return json({ ok: true, order });
    }

    const adminOrderApproveMatch = path.match(/^\/api\/payments\/admin\/orders\/([^/]+)\/approve$/);
    if (method === 'POST' && adminOrderApproveMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const orderId = decodeURIComponent(adminOrderApproveMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      let updatedUser = await getMember(db, order.userId);
      if (!order.credited && order.status !== 'paid') {
        order.status = 'paid';
        order.credited = true;
        order.paidAt = Date.now();
        order.updatedAt = Date.now();
        order.approvalSource = 'admin';
        // Atomic conditional update prevents double-credit under concurrent admin clicks
        const updOrder = await db
          .prepare(`UPDATE rgf_orders SET status = 'paid', data = ? WHERE order_id = ? AND status != 'paid'`)
          .bind(JSON.stringify(order), orderId)
          .run();
        if (updOrder.meta?.changes) {
          updatedUser = await creditMemberWallet(db, order.userId, order.amount);
        } else {
          const latestOrder = await getOrderById(db, orderId);
          return json({
            ok: true,
            order: latestOrder || order,
            user: updatedUser ? publicUser(updatedUser) : undefined,
          });
        }
      }
      if (order.requestId) {
        const linked = await getRequestById(db, order.requestId);
        if (linked && linked.status === 'pending') {
          linked.status = 'approved';
          await upsertRequest(db, linked);
        }
      }
      return json({ ok: true, order, user: updatedUser ? publicUser(updatedUser) : undefined });
    }

    const adminOrderRejectMatch = path.match(/^\/api\/payments\/admin\/orders\/([^/]+)\/reject$/);
    if (method === 'POST' && adminOrderRejectMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const orderId = decodeURIComponent(adminOrderRejectMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      if (order.status === 'paid') {
        return json({ ok: false, error: 'Order is already paid.' }, 409);
      }
      order.status = 'rejected';
      order.updatedAt = Date.now();
      await upsertOrder(db, order);
      if (order.requestId) {
        const linked = await getRequestById(db, order.requestId);
        if (linked && linked.status === 'pending') {
          linked.status = 'rejected';
          await upsertRequest(db, linked);
        }
      }
      return json({ ok: true, order });
    }

    const orderGetMatch = path.match(/^\/api\/payments\/orders\/([^/]+)$/);
    if (method === 'GET' && orderGetMatch) {
      const orderId = decodeURIComponent(orderGetMatch[1]);
      const order = await getOrderById(db, orderId);
      if (!order) return json({ ok: false, error: 'Order not found.' }, 404);
      return json({ ok: true, order });
    }

    // ---------------- Member Registration & Auth ----------------
    if (method === 'POST' && path === '/api/users/register') {
      const body = await readJsonBody(req);
      const id = sanitizeText(body.id, 40) || `RGF-${Math.floor(1000 + Math.random() * 9000)}`;
      const fullName = sanitizeText(body.fullName, 120);
      const phone = sanitizeText(body.phone, 40) || '+60';
      const email = sanitizeText(body.email, 160).toLowerCase();
      const password = sanitizeText(body.password, 128);
      if (!USER_ID_REGEX.test(id) || fullName.length < 2 || password.length < 4) {
        return json({ ok: false, error: 'Enter a valid name and password (min 4 characters).' }, 400);
      }
      if (await getMember(db, id)) {
        return json({ ok: false, code: 'ID_EXISTS', error: 'Member ID already exists.' }, 409);
      }
      if (email && (await getMemberByEmail(db, email))) {
        return json({ ok: false, code: 'EMAIL_EXISTS', error: 'Email is already registered.' }, 409);
      }
      const normPhone = normalizePhoneDigits(phone);
      if (normPhone.length >= 8) {
        const phoneVariants = Array.from(
          new Set([phone.trim(), `+60${normPhone}`, `60${normPhone}`, `0${normPhone}`, normPhone, `+${normPhone}`].filter(Boolean))
        );
        const placeholders = phoneVariants.map(() => '?').join(', ');
        const existingPhone = await db
          .prepare(`SELECT id FROM rgf_members WHERE phone IN (${placeholders}) LIMIT 1`)
          .bind(...phoneVariants)
          .first<{ id: string }>();
        if (existingPhone) {
          return json({ ok: false, code: 'PHONE_EXISTS', error: 'Phone number is already registered.' }, 409);
        }
      }
      const salt = randomHex(16);
      const hash = await hashPasswordPbkdf2(password, salt);
      const newUser: StoredUser = {
        id,
        fullName,
        email,
        phone,
        walletBalance: 0,
        totalEarnings: 0,
        activePlanId: null,
        status: 'active',
        createdAt: sanitizeText(body.createdAt, 64) || formatNowShort(),
        registeredAtMs: Date.now(),
        fundPassword: sanitizeText(body.fundPassword, 64) || undefined,
        avatarLogo: sanitizeText(body.avatarLogo, 512) || undefined,
        referralCode: sanitizeText(body.referralCode, 64) || undefined,
        spinCredits: 0,
        totalSpinsUsed: 0,
        freeTaskUsed: false,
        boundAccounts: [],
        paidSpinPlanIdsClaimed: [],
        passwordSalt: salt,
        passwordHash: hash,
        passwordAlgo: 'pbkdf2',
        updatedAtMs: Date.now(),
      };
      await upsertMember(db, newUser);
      const sess = await createUserSession(db, newUser.id);
      return json({ ok: true, token: sess.token, user: publicUser(newUser) }, 201, {
        'Set-Cookie': sess.cookie,
      });
    }

    if (method === 'POST' && path === '/api/users/migrate-legacy') {
      const body = await readJsonBody(req);
      const rawUsers = Array.isArray(body.users) ? (body.users as Record<string, unknown>[]) : [];
      const rawReqs = Array.isArray(body.requests) ? (body.requests as Record<string, unknown>[]) : [];
      let savedUsers = 0;
      let savedReqs = 0;
      for (const ru of rawUsers.slice(0, 50)) {
        const uid = sanitizeText(ru?.id, 40);
        if (!USER_ID_REGEX.test(uid)) continue;
        const existing = await getMember(db, uid);
        if (existing) continue;
        const pw = sanitizeText(ru?.loginPassword, 128);
        const salt = pw ? randomHex(16) : undefined;
        const hash = pw && salt ? await hashPasswordPbkdf2(pw, salt) : undefined;
        await upsertMember(db, {
          id: uid,
          fullName: sanitizeText(ru?.fullName, 120) || 'Member',
          email: sanitizeText(ru?.email, 160).toLowerCase(),
          phone: sanitizeText(ru?.phone, 40) || '+60',
          walletBalance: Math.max(0, Number(ru?.walletBalance) || 0),
          totalEarnings: Math.max(0, Number(ru?.totalEarnings) || 0),
          activePlanId: typeof ru?.activePlanId === 'string' ? sanitizeText(ru.activePlanId, 40) : null,
          status: ru?.status === 'banned' ? 'banned' : 'active',
          createdAt: sanitizeText(ru?.createdAt, 64) || formatNowShort(),
          registeredAtMs: Number(ru?.registeredAtMs) || Date.now(),
          spinCredits: Math.max(0, Number(ru?.spinCredits) || 0),
          totalSpinsUsed: Math.max(0, Number(ru?.totalSpinsUsed) || 0),
          freeTaskUsed: Boolean(ru?.freeTaskUsed),
          boundAccounts: Array.isArray(ru?.boundAccounts) ? (ru.boundAccounts as BoundAccount[]) : [],
          paidSpinPlanIdsClaimed: Array.isArray(ru?.paidSpinPlanIdsClaimed)
            ? (ru.paidSpinPlanIdsClaimed as string[])
            : [],
          passwordSalt: salt,
          passwordHash: hash,
          passwordAlgo: hash ? 'pbkdf2' : undefined,
          updatedAtMs: Date.now(),
        });
        savedUsers++;
      }
      for (const rr of rawReqs.slice(0, 100)) {
        const rid = sanitizeText(rr?.id, 80);
        const uid = sanitizeText(rr?.userId, 40);
        if (!ORDER_ID_REGEX.test(rid) || !USER_ID_REGEX.test(uid)) continue;
        if (await getRequestById(db, rid)) continue;
        await upsertRequest(db, {
          id: rid,
          userId: uid,
          userName: sanitizeText(rr?.userName, 120) || `Member ${uid}`,
          userPhone: sanitizeText(rr?.userPhone, 40),
          type: rr?.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Math.max(0, Number(rr?.amount) || 0),
          method: sanitizeText(rr?.method, 100) || 'DuitNow QR',
          reference: sanitizeText(rr?.reference, 120),
          accountName: sanitizeText(rr?.accountName, 120),
          accountNumber: sanitizeText(rr?.accountNumber, 80),
          date: sanitizeText(rr?.date, 64) || formatNowShort(),
          status: rr?.status === 'approved' || rr?.status === 'rejected' ? rr.status : 'pending',
          orderId: typeof rr?.orderId === 'string' ? sanitizeText(rr.orderId, 80) : undefined,
          createdAtMs: Number(rr?.createdAtMs) || Date.now(),
        });
        savedReqs++;
      }
      return json({ ok: true, savedUsers, savedReqs });
    }

    if (method === 'POST' && path === '/api/users/login') {
      const body = await readJsonBody(req);
      const identifier = sanitizeText(body.identifier, 160);
      const password = sanitizeText(body.password, 128);
      if (!identifier || !password) {
        return json({ ok: false, error: 'Enter your Member ID / Phone / Email and password.' }, 400);
      }
      const lower = identifier.toLowerCase();
      const normPhone = normalizePhoneDigits(identifier);
      let user: StoredUser | null = null;
      if (lower.includes('@')) {
        user = await getMemberByEmail(db, lower);
      } else {
        user = await getMember(db, identifier);
      }
      if (!user && !lower.includes('@') && normPhone.length >= 8) {
        const phoneVariants = Array.from(
          new Set([identifier.trim(), `+60${normPhone}`, `60${normPhone}`, `0${normPhone}`, normPhone, `+${normPhone}`].filter(Boolean))
        );
        const placeholders = phoneVariants.map(() => '?').join(', ');
        const row = await db
          .prepare(`SELECT data FROM rgf_members WHERE phone IN (${placeholders}) LIMIT 1`)
          .bind(...phoneVariants)
          .first<{ data: string }>();
        if (row?.data) {
          try {
            user = JSON.parse(row.data) as StoredUser;
          } catch {
            user = null;
          }
        }
      }
      if (!user) return json({ ok: false, error: 'Account not found.' }, 404);
      if (user.status === 'banned') {
        return json({ ok: false, error: user.banReason || 'Account restricted. Please contact Live Support.' }, 403);
      }
      const valid = await verifyPasswordHash(password, user.passwordSalt, user.passwordHash, user.passwordAlgo);
      if (!valid) {
        return json(
          {
            ok: false,
            error:
              !user.passwordHash || user.passwordAlgo === 'scrypt'
                ? 'Please contact Admin to reset your password after migration.'
                : 'Incorrect password. Please try again.',
          },
          401
        );
      }
      const sess = await createUserSession(db, user.id);
      const [requests, dailyProgress] = await Promise.all([
        listRequests(db, user.id),
        getUserDailyProgress(db, user.id),
      ]);
      return json(
        { ok: true, token: sess.token, user: publicUser(user), requests, dailyProgress },
        200,
        { 'Set-Cookie': sess.cookie }
      );
    }

    if (method === 'POST' && path === '/api/users/change-password') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      const user = await getMember(db, uid);
      if (!user) return json({ ok: false, error: 'User not found.' }, 404);
      const body = await readJsonBody(req);
      const currentPassword = sanitizeText(body.currentPassword, 128);
      const newPassword = sanitizeText(body.newPassword, 128);
      if (newPassword.length < 4) return json({ ok: false, error: 'New password must be at least 4 characters.' }, 400);
      if (!(await verifyPasswordHash(currentPassword, user.passwordSalt, user.passwordHash, user.passwordAlgo))) {
        return json({ ok: false, error: 'Current password is incorrect.' }, 401);
      }
      user.passwordSalt = randomHex(16);
      user.passwordHash = await hashPasswordPbkdf2(newPassword, user.passwordSalt);
      user.passwordAlgo = 'pbkdf2';
      await upsertMember(db, user);
      return json({ ok: true });
    }

    if (method === 'GET' && path === '/api/users/me') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      const user = await getMember(db, uid);
      if (!user) return json({ ok: false, error: 'User not found.' }, 404);
      const [requests, dailyProgress] = await Promise.all([
        listRequests(db, user.id),
        getUserDailyProgress(db, user.id),
      ]);
      return json({ ok: true, user: publicUser(user), requests, dailyProgress, serverNow: Date.now() });
    }

    if (method === 'POST' && path === '/api/users/sync') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      const body = await readJsonBody(req);
      if (typeof body.fullName === 'string' && sanitizeText(body.fullName, 120).length >= 2) {
        u.fullName = sanitizeText(body.fullName, 120);
      }
      if (typeof body.email === 'string') u.email = sanitizeText(body.email, 160).toLowerCase();
      if (typeof body.phone === 'string') u.phone = sanitizeText(body.phone, 40);
      if (typeof body.fundPassword === 'string') u.fundPassword = sanitizeText(body.fundPassword, 64);
      if (typeof body.avatarLogo === 'string') u.avatarLogo = sanitizeText(body.avatarLogo, 512);
      if (typeof body.referralCode === 'string') u.referralCode = sanitizeText(body.referralCode, 64);
      if (typeof body.realName === 'string') u.realName = sanitizeText(body.realName, 120);
      if (typeof body.realNameVerified === 'boolean') u.realNameVerified = body.realNameVerified;
      if (body.freeTaskUsed === true) u.freeTaskUsed = true;
      if (Array.isArray(body.boundAccounts)) {
        u.boundAccounts = (body.boundAccounts as Partial<BoundAccount>[]).slice(0, 10).map((b) => ({
          id: sanitizeText(b?.id, 64),
          gatewayId: sanitizeText(b?.gatewayId, 64),
          gatewayName: sanitizeText(b?.gatewayName, 100),
          provider: ALLOWED_PROVIDERS.has((b?.provider || 'duitnow') as GatewayProvider)
            ? (b!.provider as GatewayProvider)
            : 'duitnow',
          bankName: sanitizeText(b?.bankName, 80),
          accountName: sanitizeText(b?.accountName, 100),
          accountNumber: sanitizeText(b?.accountNumber, 64),
          boundAt: sanitizeText(b?.boundAt, 64),
        }));
      }
      await upsertMember(db, u);
      return json({ ok: true, user: publicUser(u) });
    }

    // ---------------- Deposit / Withdraw Requests ----------------
    if (method === 'POST' && path === '/api/users/requests') {
      const body = await readJsonBody(req);
      const id = sanitizeText(body.id, 80);
      const userId = sanitizeText(body.userId, 40);
      const type = body.type === 'withdraw' ? 'withdraw' : 'deposit';
      const amount = Number(body.amount);
      if (!ORDER_ID_REGEX.test(id) || !USER_ID_REGEX.test(userId) || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
        return json({ ok: false, error: 'Invalid request payload.' }, 400);
      }
      const existing = await getRequestById(db, id);
      if (existing) {
        const owner = await getMember(db, existing.userId);
        return json({ ok: true, request: existing, walletBalance: owner?.walletBalance });
      }
      const controls = (await getKv<Record<string, unknown>>(db, 'site_controls')) || {};
      const cleanAmt = Number(amount.toFixed(2));
      const owner = await getMember(db, userId);
      if (type === 'deposit' && controls.allowDeposits === false) {
        return json({ ok: false, error: 'Deposits are temporarily paused by Admin.' }, 403);
      }
      if (type === 'withdraw') {
        const sessUid = await getSessionUserId(req, db);
        if (!sessUid) {
          return json({ ok: false, error: 'Please sign in to submit a withdrawal request.' }, 401);
        }
        if (controls.allowWithdrawals === false) {
          return json({ ok: false, error: 'Withdrawals are temporarily paused by Admin.' }, 403);
        }
        if (!owner) return json({ ok: false, error: 'User account not found.' }, 404);
        if (sessUid.toLowerCase() !== owner.id.toLowerCase()) {
          return json({ ok: false, error: 'You can only withdraw from your own account.' }, 403);
        }
        if (owner.status === 'banned') {
          return json({ ok: false, error: owner.banReason || 'Account restricted.' }, 403);
        }
        const minW = Math.max(1, Number(controls.minWithdraw) || 10);
        if (cleanAmt < minW) {
          return json({ ok: false, error: `Minimum withdrawal is RM ${minW.toFixed(2)}.` }, 400);
        }
        const todayKey = getMalaysiaDateKey();
        const existingReqs = await listRequests(db, owner.id);
        const alreadyWithdrewToday = existingReqs.some(
          (r) =>
            r.type === 'withdraw' &&
            r.status !== 'rejected' &&
            new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Kuala_Lumpur',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date(r.createdAtMs || 0)) === todayKey
        );
        if (alreadyWithdrewToday) {
          return json({ ok: false, error: 'You have already submitted 1 withdrawal request today.' }, 429);
        }
        if (owner.walletBalance + 0.001 < cleanAmt) {
          return json({ ok: false, error: 'Insufficient wallet balance.' }, 400);
        }
        owner.walletBalance = Math.max(0, Number((owner.walletBalance - cleanAmt).toFixed(2)));
        await upsertMember(db, owner);
      }
      const item: StoredRequest = {
        id,
        userId: owner?.id || userId,
        userName: sanitizeText(body.userName, 120) || owner?.fullName || `Member ${userId}`,
        userPhone: sanitizeText(body.userPhone, 40) || owner?.phone || '',
        type,
        amount: cleanAmt,
        method: sanitizeText(body.method, 100) || (type === 'deposit' ? 'DuitNow QR' : 'Bank Transfer'),
        reference: sanitizeText(body.reference, 120),
        accountName: sanitizeText(body.accountName, 120),
        accountNumber: sanitizeText(body.accountNumber, 80),
        date: sanitizeText(body.date, 64) || formatNowShort(),
        status: 'pending',
        orderId: typeof body.orderId === 'string' ? sanitizeText(body.orderId, 80) : undefined,
        receiptImage:
          typeof body.receiptImage === 'string' && body.receiptImage.length <= MAX_RECEIPT_LEN
            ? body.receiptImage
            : undefined,
        createdAtMs: Date.now(),
      };
      await upsertRequest(db, item);
      return json({ ok: true, request: item, walletBalance: owner?.walletBalance }, 201);
    }

    // ---------------- Plans, Tasks, Spin, Cash Codes, Moderator ----------------
    if (method === 'POST' && path === '/api/users/plan/activate') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'Please sign in to activate a plan.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User account not found.' }, 404);
      if (u.status === 'banned') return json({ ok: false, error: u.banReason || 'Account restricted.' }, 403);
      const body = await readJsonBody(req);
      const tierId = sanitizeText(body.tierId, 64);
      const appContent = await getKv<Record<string, unknown>>(db, 'app_content');
      const controls = (await getKv<Record<string, unknown>>(db, 'site_controls')) || {};
      const tier = findServerTier(appContent, tierId);
      if (!tier || tier.enabled === false) return json({ ok: false, error: 'Selected plan is not available.' }, 404);
      if (tier.locked) return json({ ok: false, error: `${String(tier.name || 'This plan')} is currently locked by Admin.` }, 403);
      const tierMin = Math.max(0, Number(tier.minAmount) || 0);
      const oldPlan = findServerTier(appContent, u.activePlanId);
      if (tierMin === 0) {
        if (u.freeTaskUsed) {
          return json({ ok: false, error: 'Free Intern plan is one-time only and already used.' }, 409);
        }
        if (oldPlan && Number(oldPlan.minAmount) > 0) {
          return json({ ok: false, error: 'Paid members cannot downgrade to the free trial plan.' }, 400);
        }
      }
      const isSwitching = Boolean(oldPlan && String(oldPlan.id) !== String(tier.id));
      let closeReturnAmount = 0;
      if (isSwitching && oldPlan && (Number(oldPlan.minAmount) > 0 || Number(oldPlan.closeReturnBonus || 0) > 0)) {
        const prog = await getUserDailyProgress(db, u.id);
        const oldDailyCap = Number(((Number(oldPlan.maxRounds) || 0) * (Number(oldPlan.taskReward) || 0)).toFixed(2));
        const oldUnclaimed = Number(oldPlan.minAmount) > 0 ? Math.max(0, Number((oldDailyCap - prog.earned).toFixed(2))) : 0;
        if (typeof oldPlan.closeReturnBonus === 'number' && oldPlan.closeReturnBonus > 0) {
          closeReturnAmount = Number(oldPlan.closeReturnBonus.toFixed(2));
        } else {
          const cms = (appContent?.publicCms && typeof appContent.publicCms === 'object' ? appContent.publicCms : {}) as Record<string, unknown>;
          const rawPct = Number(cms.planCloseReturnPercent);
          const pct = Number.isFinite(rawPct) && rawPct >= 0 ? rawPct : 100;
          closeReturnAmount = Number(Math.max(0, (Number(oldPlan.minAmount) * pct) / 100 + oldUnclaimed).toFixed(2));
        }
      }
      const autoCredit = closeReturnAmount > 0 && controls.planCloseAutoReturnEnabled !== false ? closeReturnAmount : 0;
      if (u.walletBalance + autoCredit + 0.001 < tierMin) {
        return json({ ok: false, error: 'Insufficient wallet balance for this plan.' }, 400);
      }
      u.walletBalance = Math.max(0, Number((u.walletBalance + autoCredit - tierMin).toFixed(2)));
      if (autoCredit > 0) {
        u.totalEarnings = Number((u.totalEarnings + autoCredit).toFixed(2));
      }
      u.activePlanId = String(tier.id);
      const claimed = Array.isArray(u.paidSpinPlanIdsClaimed) ? [...u.paidSpinPlanIdsClaimed] : [];
      let spinsAwarded = 0;
      if (tierMin > 0 && controls.dailySpinEnabled !== false && !claimed.includes(String(tier.id))) {
        spinsAwarded = 1;
        u.spinCredits = Math.max(0, (Number(u.spinCredits) || 0) + 1);
        claimed.push(String(tier.id));
        u.paidSpinPlanIdsClaimed = claimed;
      }
      const today = getMalaysiaDateKey();
      await upsertMember(db, u);
      await saveUserDailyProgress(db, u.id, { dateKey: today, earned: 0, roundsDone: 0 });
      return json({
        ok: true,
        user: publicUser(u),
        closeReturnAmount,
        spinsAwarded,
        dailyProgress: { dateKey: today, earned: 0, roundsDone: 0 },
      });
    }

    if (method === 'POST' && path === '/api/users/tasks/complete') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'Please sign in to complete tasks.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User account not found.' }, 404);
      if (u.status === 'banned') return json({ ok: false, error: u.banReason || 'Account restricted.' }, 403);
      const appContent = await getKv<Record<string, unknown>>(db, 'app_content');
      const plan = findServerTier(appContent, u.activePlanId);
      const body = await readJsonBody(req);
      const requested = Math.max(0, Number(body.reward ?? body.amount) || 0);
      const prog = await getUserDailyProgress(db, u.id);
      const maxRounds = Math.max(1, Number(plan?.maxRounds) || 1);
      const taskReward = Math.max(0, Number(plan?.taskReward) || 1.5);
      const dailyCap = Number((maxRounds * taskReward).toFixed(2));
      const remaining = Math.max(0, Number((dailyCap - prog.earned).toFixed(2)));
      if (remaining <= 0) {
        return json({ ok: false, error: 'Daily task reward limit already completed.' }, 409);
      }
      const reward = Number(Math.min(remaining, requested > 0 ? requested : taskReward).toFixed(2));
      u.walletBalance = Number((u.walletBalance + reward).toFixed(2));
      u.totalEarnings = Number((u.totalEarnings + reward).toFixed(2));
      if (!plan || Number(plan.minAmount) === 0) u.freeTaskUsed = true;
      const nextProg: UserDailyProgress = {
        dateKey: getMalaysiaDateKey(),
        earned: Number((prog.earned + reward).toFixed(2)),
        roundsDone: prog.roundsDone + 1,
      };
      await upsertMember(db, u);
      await saveUserDailyProgress(db, u.id, nextProg);
      return json({ ok: true, reward, credited: reward, user: publicUser(u), dailyProgress: nextProg });
    }

    if (method === 'POST' && path === '/api/users/spin') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'Please sign in to spin.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User account not found.' }, 404);
      if (u.status === 'banned') return json({ ok: false, error: u.banReason || 'Account restricted.' }, 403);
      const controls = (await getKv<Record<string, unknown>>(db, 'site_controls')) || {};
      if (controls.dailySpinEnabled === false) return json({ ok: false, error: 'Bonus Spin is currently paused by Admin.' }, 403);
      if ((Number(u.spinCredits) || 0) <= 0) return json({ ok: false, error: 'No spin ticket left.' }, 409);
      const appContent = await getKv<Record<string, unknown>>(db, 'app_content');
      const cms = (appContent?.publicCms && typeof appContent.publicCms === 'object' ? appContent.publicCms : {}) as Record<string, unknown>;
      const rawPrizes = cms.dailySpinRealPrizes;
      const realPrizes =
        Array.isArray(rawPrizes) && rawPrizes.length > 0 && rawPrizes.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
          ? (rawPrizes as number[])
          : [1, 2, 3, 4, 5];
      const body = await readJsonBody(req);
      const requested = Number(body.requestedPrize);
      const matched =
        Number.isFinite(requested) && requested >= 0
          ? realPrizes.find((p) => Math.abs(p - requested) < 0.01)
          : undefined;
      const bonus = Number((matched ?? realPrizes[0] ?? 1).toFixed(2));
      u.spinCredits = Math.max(0, (Number(u.spinCredits) || 0) - 1);
      u.totalSpinsUsed = Math.max(0, (Number(u.totalSpinsUsed) || 0) + 1);
      u.walletBalance = Number((u.walletBalance + bonus).toFixed(2));
      u.totalEarnings = Number((u.totalEarnings + bonus).toFixed(2));
      await upsertMember(db, u);
      return json({ ok: true, bonus, user: publicUser(u) });
    }

    if (method === 'POST' && path === '/api/cash-codes/redeem') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'Please sign in to redeem Cash Codes.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User account not found.' }, 404);
      const body = await readJsonBody(req);
      const code = sanitizeText(body.code, 64).toUpperCase();
      if (!code) return json({ ok: false, error: 'Enter a valid Cash Code.' }, 400);
      const content = (await getKv<Record<string, unknown>>(db, 'app_content')) || {};
      const cashCodes = Array.isArray(content.cashCodes) ? (content.cashCodes as Record<string, unknown>[]) : [];
      const target = cashCodes.find((c) => String(c?.code || '').trim().toUpperCase() === code);
      if (!target) return json({ ok: false, error: `Cash Code "${code}" not found.` }, 404);
      if (target.enabled === false) return json({ ok: false, error: 'This Cash Code is currently paused.' }, 403);
      const redeemedBy = Array.isArray(target.redeemedByUserIds) ? (target.redeemedByUserIds as string[]) : [];
      if (redeemedBy.includes(u.id)) return json({ ok: false, error: 'You already redeemed this Cash Code.' }, 409);
      const maxUses = Math.max(1, Number(target.maxUses) || 1);
      const usedCount = Number(target.usedCount) || 0;
      if (usedCount >= maxUses) return json({ ok: false, error: 'Cash Code claim limit reached.' }, 409);
      const bonus = Number((Number(target.bonusAmount) || 0).toFixed(2));
      if (bonus <= 0) return json({ ok: false, error: 'Invalid Cash Code bonus.' }, 400);
      target.usedCount = usedCount + 1;
      target.redeemedByUserIds = [...redeemedBy, u.id];
      content.cashCodes = cashCodes;
      content.updatedAtMs = Date.now();
      u.walletBalance = Number((u.walletBalance + bonus).toFixed(2));
      u.totalEarnings = Number((u.totalEarnings + bonus).toFixed(2));
      await setKv(db, 'app_content', content);
      await Promise.all([
        purgeEdgeCachePath(url.origin, '/api/app/content'),
        purgeEdgeCachePath(url.origin, '/api/public/feed'),
      ]);
      await upsertMember(db, u);
      return json({ ok: true, code, bonus, walletBalance: u.walletBalance, totalEarnings: u.totalEarnings });
    }

    if (method === 'POST' && path === '/api/moderator/apply') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'Please sign in first.' }, 401);
      const u = await getMember(db, uid);
      if (!u) return json({ ok: false, error: 'User account not found.' }, 404);
      const body = await readJsonBody(req);
      const newApp = {
        id: sanitizeText(body.id, 80) || `MOD-${Date.now()}`,
        userId: u.id,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email,
        contactHandle: sanitizeText(body.contactHandle, 120),
        targetRankId: sanitizeText(body.targetRankId, 64),
        targetRankTitle: sanitizeText(body.targetRankTitle, 120),
        validReferralsCount: Number(u.validReferralsCount) || 0,
        teamSizeCount: Number(u.teamSizeCount) || 0,
        experienceNote: sanitizeText(body.experienceNote, 500),
        status: 'pending',
        appliedAt: sanitizeText(body.appliedAt, 64) || formatNowShort(),
      };
      const content = (await getKv<Record<string, unknown>>(db, 'app_content')) || {};
      const list = Array.isArray(content.moderatorApplications)
        ? (content.moderatorApplications as Record<string, unknown>[])
        : [];
      content.moderatorApplications = [newApp, ...list.filter((a) => String(a?.id || '') !== newApp.id)].slice(0, 500);
      content.updatedAtMs = Date.now();
      await setKv(db, 'app_content', content);
      await Promise.all([
        purgeEdgeCachePath(url.origin, '/api/app/content'),
        purgeEdgeCachePath(url.origin, '/api/public/feed'),
      ]);
      return json({ ok: true, application: newApp }, 201);
    }

    // ---------------- Admin Users & Requests ----------------
    if (method === 'GET' && path === '/api/admin/users') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const { limit, offset } = clampPagination(url, 500, 1000);
      const cacheKeyStr = `${adminCacheGeneration}:${limit}:${offset}`;
      if (adminUsersCache && adminUsersCache.key === cacheKeyStr && adminUsersCache.exp > Date.now()) {
        return json({ ...adminUsersCache.payload, serverNow: Date.now(), cached: true });
      }
      const edgeCache = getEdgeCache();
      const internalCacheReq = new Request(
        `https://rgf-internal-cache.local/admin-users?l=${limit}&o=${offset}`,
        { method: 'GET' }
      );
      if (edgeCache) {
        const hit = await edgeCache.match(internalCacheReq);
        if (hit) return hit;
      }
      const [users, requests, totalRow] = await Promise.all([
        listMembers(db, limit, offset),
        listRequests(db, undefined, 500, 0),
        db.prepare('SELECT COUNT(*) as c FROM rgf_members').first<{ c: number }>(),
      ]);
      const total = Number(totalRow?.c) || users.length;
      const payload = {
        ok: true,
        users: users.map(publicUser),
        summary: buildUsersSummary(users),
        requests,
        pagination: { limit, offset, total, hasMore: offset + users.length < total },
      };
      adminUsersCache = { key: cacheKeyStr, payload, exp: Date.now() + 120_000 };
      const resp = json(
        { ...payload, serverNow: Date.now() },
        200,
        { 'Cache-Control': 'private, max-age=30, s-maxage=120' }
      );
      if (edgeCache) {
        try {
          await edgeCache.put(internalCacheReq, resp.clone());
        } catch {
          // ignore edge cache put errors
        }
      }
      return resp;
    }

    if (method === 'POST' && path === '/api/admin/users/import') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const rawUsers = Array.isArray(body.users) ? (body.users as Record<string, unknown>[]) : [];
      const rawReqs = Array.isArray(body.requests) ? (body.requests as Record<string, unknown>[]) : [];
      const rawMsgs = Array.isArray(body.supportMessages) ? (body.supportMessages as Record<string, unknown>[]) : [];
      let imported = 0;
      let requestsImported = 0;
      let messagesImported = 0;

      for (const ru of rawUsers.slice(0, 200)) {
        const uid = sanitizeText(ru?.id, 40);
        if (!USER_ID_REGEX.test(uid)) continue;
        const existing = await getMember(db, uid);
        const rawPw = sanitizeText(ru?.loginPassword, 128);
        let salt = existing?.passwordSalt;
        let hash = existing?.passwordHash;
        let algo = existing?.passwordAlgo;
        if (rawPw && rawPw !== '[REDACTED]') {
          salt = randomHex(16);
          hash = await hashPasswordPbkdf2(rawPw, salt);
          algo = 'pbkdf2';
        }
        const merged: StoredUser = {
          id: uid,
          fullName: sanitizeText(ru?.fullName, 120) || existing?.fullName || 'Member',
          email: sanitizeText(ru?.email, 160).toLowerCase() || existing?.email || '',
          phone: sanitizeText(ru?.phone, 40) || existing?.phone || '+60',
          walletBalance: Math.max(0, Number(ru?.walletBalance ?? existing?.walletBalance ?? 0)),
          totalEarnings: Math.max(0, Number(ru?.totalEarnings ?? existing?.totalEarnings ?? 0)),
          activePlanId:
            ru?.activePlanId !== undefined
              ? (ru.activePlanId ? sanitizeText(ru.activePlanId, 40) : null)
              : existing?.activePlanId || null,
          status: ru?.status === 'banned' ? 'banned' : existing?.status === 'banned' ? 'banned' : 'active',
          banReason: typeof ru?.banReason === 'string' ? sanitizeText(ru.banReason, 240) : existing?.banReason,
          createdAt: sanitizeText(ru?.createdAt, 64) || existing?.createdAt || formatNowShort(),
          registeredAtMs: Number(ru?.registeredAtMs) || existing?.registeredAtMs || Date.now(),
          fundPassword:
            typeof ru?.fundPassword === 'string' && ru.fundPassword !== '[REDACTED]'
              ? sanitizeText(ru.fundPassword, 64)
              : existing?.fundPassword,
          avatarLogo: sanitizeText(ru?.avatarLogo, 512) || existing?.avatarLogo,
          referralCode: sanitizeText(ru?.referralCode, 64) || existing?.referralCode,
          spinCredits: Math.max(0, Number(ru?.spinCredits ?? existing?.spinCredits ?? 0)),
          totalSpinsUsed: Math.max(0, Number(ru?.totalSpinsUsed ?? existing?.totalSpinsUsed ?? 0)),
          freeTaskUsed: Boolean(ru?.freeTaskUsed || existing?.freeTaskUsed),
          boundAccounts: Array.isArray(ru?.boundAccounts)
            ? (ru.boundAccounts as BoundAccount[])
            : existing?.boundAccounts || [],
          paidSpinPlanIdsClaimed: Array.isArray(ru?.paidSpinPlanIdsClaimed)
            ? (ru.paidSpinPlanIdsClaimed as string[])
            : existing?.paidSpinPlanIdsClaimed || [],
          realName: sanitizeText(ru?.realName, 120) || existing?.realName,
          realNameVerified: Boolean(ru?.realNameVerified ?? existing?.realNameVerified),
          validReferralsCount: Math.max(0, Number(ru?.validReferralsCount ?? existing?.validReferralsCount ?? 0)),
          teamSizeCount: Math.max(0, Number(ru?.teamSizeCount ?? existing?.teamSizeCount ?? 0)),
          managementRole:
            ru?.managementRole !== undefined
              ? (ru.managementRole ? sanitizeText(ru.managementRole, 64) : null)
              : existing?.managementRole,
          passwordSalt: salt,
          passwordHash: hash,
          passwordAlgo: algo,
          updatedAtMs: Date.now(),
        };
        await upsertMember(db, merged);
        imported++;
      }

      for (const rr of rawReqs.slice(0, 300)) {
        const rid = sanitizeText(rr?.id, 80);
        const uid = sanitizeText(rr?.userId, 40);
        if (!ORDER_ID_REGEX.test(rid) || !USER_ID_REGEX.test(uid)) continue;
        const item: StoredRequest = {
          id: rid,
          userId: uid,
          userName: sanitizeText(rr?.userName, 120) || `Member ${uid}`,
          userPhone: sanitizeText(rr?.userPhone, 40),
          type: rr?.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Math.max(0, Number(rr?.amount) || 0),
          method: sanitizeText(rr?.method, 100) || 'DuitNow QR',
          reference: sanitizeText(rr?.reference, 120),
          accountName: sanitizeText(rr?.accountName, 120),
          accountNumber: sanitizeText(rr?.accountNumber, 80),
          date: sanitizeText(rr?.date, 64) || formatNowShort(),
          status: rr?.status === 'approved' || rr?.status === 'rejected' ? rr.status : 'pending',
          orderId: typeof rr?.orderId === 'string' ? sanitizeText(rr.orderId, 80) : undefined,
          receiptImage:
            typeof rr?.receiptImage === 'string' && rr.receiptImage.length <= MAX_RECEIPT_LEN
              ? rr.receiptImage
              : undefined,
          createdAtMs: Number(rr?.createdAtMs) || Date.now(),
        };
        await upsertRequest(db, item);
        requestsImported++;
      }

      for (const rm of rawMsgs.slice(0, 300)) {
        const mid = sanitizeText(rm?.id, 80);
        const uid = sanitizeText(rm?.userId, 40);
        if (!mid || !uid) continue;
        await upsertSupportMessage(db, {
          id: mid,
          userId: uid,
          sender: rm?.sender === 'admin' ? 'admin' : 'user',
          senderName: sanitizeText(rm?.senderName, 120) || 'Support',
          text: sanitizeText(rm?.text, 1000),
          timestamp: sanitizeText(rm?.timestamp, 64) || 'Now',
          readByAdmin: Boolean(rm?.readByAdmin),
          readByUser: Boolean(rm?.readByUser),
          isChatInvite: Boolean(rm?.isChatInvite),
          createdAtMs: Number(rm?.createdAtMs) || Date.now(),
        });
        messagesImported++;
      }

      invalidateAdminUsersCache();
      const totalUsers = Number((await db.prepare('SELECT COUNT(*) as c FROM rgf_members').first<{ c: number }>())?.c) || 0;
      return json({
        ok: true,
        imported,
        requestsImported,
        messagesImported,
        totalUsers,
      });
    }

    // Full v2 Backup Export: single JSON snapshot with ALL users (incl. password hashes), requests, orders, support chats, appContent & siteControls
    if (method === 'GET' && path === '/api/admin/backup/full') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const [users, requests, orders, supportMessages, appContent, siteControls] = await Promise.all([
        listAllPaged((l, o) => listMembers(db, l, o), 500, 10000),
        listAllPaged((l, o) => listRequests(db, undefined, l, o), 500, 10000),
        listAllPaged((l, o) => listOrders(db, l, o), 500, 10000),
        listAllPaged((l, o) => listSupportMessages(db, undefined, l, o), 500, 10000),
        getKv<Record<string, unknown>>(db, 'app_content'),
        getKv<Record<string, unknown>>(db, 'site_controls'),
      ]);
      return json({
        ok: true,
        version: 2,
        exportedAt: new Date().toISOString(),
        containsPasswordHashes: true,
        counts: {
          users: users.length,
          requests: requests.length,
          orders: orders.length,
          supportMessages: supportMessages.length,
          hasAppContent: Boolean(appContent && typeof appContent === 'object'),
          hasSiteControls: Boolean(siteControls && typeof siteControls === 'object'),
        },
        users,
        requests,
        orders,
        supportMessages,
        appContent: appContent || null,
        siteControls: siteControls || null,
      });
    }

    // Full v2 Backup Restore: restores users (preserving password hashes), requests, orders, support chats, appContent & siteControls. NEVER touches admin_auth.
    if (method === 'POST' && path === '/api/admin/backup/restore') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const rawUsers = Array.isArray(body.users) ? (body.users as Record<string, unknown>[]) : [];
      const rawReqs = Array.isArray(body.requests) ? (body.requests as Record<string, unknown>[]) : [];
      const rawOrders = Array.isArray(body.orders) ? (body.orders as Record<string, unknown>[]) : [];
      const rawMsgs = Array.isArray(body.supportMessages) ? (body.supportMessages as Record<string, unknown>[]) : [];

      const existingMembers = rawUsers.length > 0 ? await listAllPaged((l, o) => listMembers(db, l, o), 500, 10000) : [];
      const existingById = new Map<string, StoredUser>();
      for (const em of existingMembers) {
        existingById.set(em.id.toLowerCase(), em);
      }

      const memberItems: StoredUser[] = [];
      for (const ru of rawUsers.slice(0, 5000)) {
        const uid = sanitizeText(ru?.id, 40);
        if (!USER_ID_REGEX.test(uid)) continue;
        const existing = existingById.get(uid.toLowerCase());
        const inSalt = typeof ru?.passwordSalt === 'string' ? sanitizeText(ru.passwordSalt, 128) : '';
        const inHash = typeof ru?.passwordHash === 'string' ? sanitizeText(ru.passwordHash, 256) : '';
        const inAlgo = ru?.passwordAlgo === 'scrypt' || ru?.passwordAlgo === 'pbkdf2' ? ru.passwordAlgo : undefined;
        const rawPw = sanitizeText(ru?.loginPassword, 128);

        let salt = existing?.passwordSalt;
        let hash = existing?.passwordHash;
        let algo = existing?.passwordAlgo;
        if (inSalt && inHash) {
          salt = inSalt;
          hash = inHash;
          algo = inAlgo || 'pbkdf2';
        } else if (rawPw && rawPw !== '[REDACTED]') {
          salt = randomHex(16);
          hash = await hashPasswordPbkdf2(rawPw, salt);
          algo = 'pbkdf2';
        }

        const merged: StoredUser = {
          id: uid,
          fullName: sanitizeText(ru?.fullName, 120) || existing?.fullName || 'Member',
          email: sanitizeText(ru?.email, 160).toLowerCase() || existing?.email || '',
          phone: sanitizeText(ru?.phone, 40) || existing?.phone || '+60',
          walletBalance: Math.max(0, Number(ru?.walletBalance ?? existing?.walletBalance ?? 0)),
          totalEarnings: Math.max(0, Number(ru?.totalEarnings ?? existing?.totalEarnings ?? 0)),
          activePlanId:
            ru?.activePlanId !== undefined
              ? (ru.activePlanId ? sanitizeText(ru.activePlanId, 40) : null)
              : existing?.activePlanId || null,
          status: ru?.status === 'banned' ? 'banned' : ru?.status === 'active' ? 'active' : existing?.status === 'banned' ? 'banned' : 'active',
          banReason: typeof ru?.banReason === 'string' ? sanitizeText(ru.banReason, 240) : existing?.banReason,
          createdAt: sanitizeText(ru?.createdAt, 64) || existing?.createdAt || formatNowShort(),
          registeredAtMs: Number(ru?.registeredAtMs) || existing?.registeredAtMs || Date.now(),
          fundPassword:
            typeof ru?.fundPassword === 'string' && ru.fundPassword !== '[REDACTED]'
              ? sanitizeText(ru.fundPassword, 64)
              : existing?.fundPassword,
          avatarLogo: sanitizeText(ru?.avatarLogo, 512) || existing?.avatarLogo,
          referralCode: sanitizeText(ru?.referralCode, 64) || existing?.referralCode,
          spinCredits: Math.max(0, Number(ru?.spinCredits ?? existing?.spinCredits ?? 0)),
          totalSpinsUsed: Math.max(0, Number(ru?.totalSpinsUsed ?? existing?.totalSpinsUsed ?? 0)),
          freeTaskUsed: Boolean(ru?.freeTaskUsed || existing?.freeTaskUsed),
          boundAccounts: Array.isArray(ru?.boundAccounts)
            ? (ru.boundAccounts as BoundAccount[])
            : existing?.boundAccounts || [],
          paidSpinPlanIdsClaimed: Array.isArray(ru?.paidSpinPlanIdsClaimed)
            ? (ru.paidSpinPlanIdsClaimed as string[])
            : existing?.paidSpinPlanIdsClaimed || [],
          realName: sanitizeText(ru?.realName, 120) || existing?.realName,
          realNameVerified: Boolean(ru?.realNameVerified ?? existing?.realNameVerified),
          validReferralsCount: Math.max(0, Number(ru?.validReferralsCount ?? existing?.validReferralsCount ?? 0)),
          teamSizeCount: Math.max(0, Number(ru?.teamSizeCount ?? existing?.teamSizeCount ?? 0)),
          managementRole:
            ru?.managementRole !== undefined
              ? (ru.managementRole ? sanitizeText(ru.managementRole, 64) : null)
              : existing?.managementRole,
          passwordSalt: salt,
          passwordHash: hash,
          passwordAlgo: algo,
          updatedAtMs: Number(ru?.updatedAtMs) || Date.now(),
        };
        memberItems.push(merged);
      }

      const reqItems: StoredRequest[] = [];
      for (const rr of rawReqs.slice(0, 5000)) {
        const rid = sanitizeText(rr?.id, 80);
        const uid = sanitizeText(rr?.userId, 40);
        if (!ORDER_ID_REGEX.test(rid) || !USER_ID_REGEX.test(uid)) continue;
        reqItems.push({
          id: rid,
          userId: uid,
          userName: sanitizeText(rr?.userName, 120) || `Member ${uid}`,
          userPhone: sanitizeText(rr?.userPhone, 40),
          type: rr?.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Math.max(0, Number(rr?.amount) || 0),
          method: sanitizeText(rr?.method, 100) || 'DuitNow QR',
          reference: sanitizeText(rr?.reference, 120),
          accountName: sanitizeText(rr?.accountName, 120),
          accountNumber: sanitizeText(rr?.accountNumber, 80),
          date: sanitizeText(rr?.date, 64) || formatNowShort(),
          status: rr?.status === 'approved' || rr?.status === 'rejected' ? rr.status : 'pending',
          orderId: typeof rr?.orderId === 'string' ? sanitizeText(rr.orderId, 80) : undefined,
          receiptImage:
            typeof rr?.receiptImage === 'string' && rr.receiptImage.length <= MAX_RECEIPT_LEN
              ? rr.receiptImage
              : undefined,
          createdAtMs: Number(rr?.createdAtMs) || Date.now(),
        });
      }

      const orderItems: StoredOrder[] = [];
      for (const ro of rawOrders.slice(0, 5000)) {
        const oid = sanitizeText(ro?.orderId, 80);
        const uid = sanitizeText(ro?.userId, 40);
        if (!ORDER_ID_REGEX.test(oid) || !USER_ID_REGEX.test(uid)) continue;
        const prov = sanitizeText(ro?.provider, 20) as GatewayProvider;
        const stRaw = sanitizeText(ro?.status, 20);
        const allowedOrderStatus: StoredOrder['status'][] = [
          'created',
          'pending',
          'paid',
          'rejected',
          'expired',
          'cancelled',
        ];
        const status: StoredOrder['status'] = allowedOrderStatus.includes(stRaw as StoredOrder['status'])
          ? (stRaw as StoredOrder['status'])
          : 'created';
        orderItems.push({
          orderId: oid,
          requestId: sanitizeText(ro?.requestId, 80),
          userId: uid,
          amount: Math.max(0, Number(ro?.amount) || 0),
          gatewayId: sanitizeText(ro?.gatewayId, 80),
          gatewayName: sanitizeText(ro?.gatewayName, 120) || 'DuitNow QR',
          provider: ALLOWED_PROVIDERS.has(prov) ? prov : 'duitnow',
          accountName: sanitizeText(ro?.accountName, 120),
          accountNumber: sanitizeText(ro?.accountNumber, 80),
          status,
          reference: sanitizeText(ro?.reference, 120),
          receiptImage:
            typeof ro?.receiptImage === 'string' && ro.receiptImage.length <= MAX_RECEIPT_LEN
              ? ro.receiptImage
              : undefined,
          createdAt: Number(ro?.createdAt) || Date.now(),
          expiresAt: Number(ro?.expiresAt) || Date.now() + 900_000,
          updatedAt: Number(ro?.updatedAt) || Date.now(),
          paidAt: typeof ro?.paidAt === 'number' ? ro.paidAt : undefined,
          credited: Boolean(ro?.credited),
          approvalSource:
            ro?.approvalSource === 'webhook' || ro?.approvalSource === 'admin'
              ? ro.approvalSource
              : undefined,
          userWalletCreditedAt:
            typeof ro?.userWalletCreditedAt === 'number' ? ro.userWalletCreditedAt : undefined,
        });
      }

      const msgItems: SupportMsg[] = [];
      for (const rm of rawMsgs.slice(0, 5000)) {
        const mid = sanitizeText(rm?.id, 80);
        const uid = sanitizeText(rm?.userId, 40);
        if (!mid || !uid) continue;
        msgItems.push({
          id: mid,
          userId: uid,
          sender: rm?.sender === 'admin' ? 'admin' : 'user',
          senderName: sanitizeText(rm?.senderName, 120) || 'Support',
          text: sanitizeText(rm?.text, 1000),
          timestamp: sanitizeText(rm?.timestamp, 64) || 'Now',
          readByAdmin: Boolean(rm?.readByAdmin),
          readByUser: Boolean(rm?.readByUser),
          isChatInvite: Boolean(rm?.isChatInvite),
          createdAtMs: Number(rm?.createdAtMs) || Date.now(),
        });
      }

      const nowMs = Date.now();
      const chunkRun = async (stmts: D1PreparedStatement[]) => {
        for (let i = 0; i < stmts.length; i += 50) {
          await db.batch(stmts.slice(i, i + 50));
        }
      };

      await chunkRun(
        memberItems.map((u) =>
          db
            .prepare(
              `INSERT INTO rgf_members (id, full_name, email, phone, data, updated_at_ms)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 full_name = excluded.full_name,
                 email = excluded.email,
                 phone = excluded.phone,
                 data = excluded.data,
                 updated_at_ms = excluded.updated_at_ms`
            )
            .bind(u.id, u.fullName || 'Member', u.email || '', u.phone || '', JSON.stringify(u), u.updatedAtMs || nowMs)
        )
      );
      const usersRestored = memberItems.length;

      await chunkRun(
        reqItems.map((r) =>
          db
            .prepare(
              `INSERT INTO rgf_requests (id, user_id, type, status, amount, date_label, data, updated_at_ms)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 user_id = excluded.user_id,
                 type = excluded.type,
                 status = excluded.status,
                 amount = excluded.amount,
                 date_label = excluded.date_label,
                 data = excluded.data,
                 updated_at_ms = excluded.updated_at_ms`
            )
            .bind(r.id, r.userId, r.type, r.status, r.amount, r.date || '', JSON.stringify(r), nowMs)
        )
      );
      const requestsRestored = reqItems.length;

      await chunkRun(
        orderItems.map((o) =>
          db
            .prepare(
              `INSERT INTO rgf_orders (order_id, request_id, user_id, status, amount, created_at_ms, data)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(order_id) DO UPDATE SET
                 request_id = excluded.request_id,
                 user_id = excluded.user_id,
                 status = excluded.status,
                 amount = excluded.amount,
                 data = excluded.data`
            )
            .bind(o.orderId, o.requestId || '', o.userId, o.status, o.amount, o.createdAt || nowMs, JSON.stringify(o))
        )
      );
      const ordersRestored = orderItems.length;

      await chunkRun(
        msgItems.map((m) =>
          db
            .prepare(
              `INSERT INTO rgf_support_messages (id, user_id, sender, read_by_admin, read_by_user, data, created_at_ms)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 read_by_admin = excluded.read_by_admin,
                 read_by_user = excluded.read_by_user,
                 data = excluded.data`
            )
            .bind(
              m.id,
              m.userId,
              m.sender,
              m.readByAdmin ? 1 : 0,
              m.readByUser ? 1 : 0,
              JSON.stringify(m),
              m.createdAtMs || nowMs
            )
        )
      );
      const messagesRestored = msgItems.length;

      let appContentRestored = false;
      if (body.appContent && typeof body.appContent === 'object' && !Array.isArray(body.appContent)) {
        await setKv(db, 'app_content', body.appContent);
        appContentRestored = true;
      }
      let siteControlsRestored = false;
      if (body.siteControls && typeof body.siteControls === 'object' && !Array.isArray(body.siteControls)) {
        await setKv(db, 'site_controls', body.siteControls);
        siteControlsRestored = true;
      }

      kvCache.clear();
      invalidateMemberCache();
      invalidateAdminUsersCache();
      await Promise.all([
        purgeEdgeCachePath(url.origin, '/api/site/controls'),
        purgeEdgeCachePath(url.origin, '/api/app/content'),
        purgeEdgeCachePath(url.origin, '/api/public/feed'),
        purgeEdgeCachePath(url.origin, '/api/health'),
        purgeAdminUsersEdgeCache(),
      ]);

      const totalUsers = Number((await db.prepare('SELECT COUNT(*) as c FROM rgf_members').first<{ c: number }>())?.c) || 0;

      return json({
        ok: true,
        restored: {
          users: usersRestored,
          requests: requestsRestored,
          orders: ordersRestored,
          supportMessages: messagesRestored,
          appContent: appContentRestored,
          siteControls: siteControlsRestored,
        },
        totalUsers,
      });
    }

    const adminResetDailyMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/reset-daily$/);
    if (method === 'POST' && adminResetDailyMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const userId = decodeURIComponent(adminResetDailyMatch[1]);
      await saveUserDailyProgress(db, userId, { dateKey: getMalaysiaDateKey(), earned: 0, roundsDone: 0 });
      return json({ ok: true });
    }

    const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (method === 'PATCH' && adminUserMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const userId = decodeURIComponent(adminUserMatch[1]);
      const u = await getMember(db, userId);
      if (!u) return json({ ok: false, error: 'User not found.' }, 404);
      const body = await readJsonBody(req);
      if (typeof body.fullName === 'string') u.fullName = sanitizeText(body.fullName, 120) || u.fullName;
      if (typeof body.email === 'string') u.email = sanitizeText(body.email, 160).toLowerCase();
      if (typeof body.phone === 'string') u.phone = sanitizeText(body.phone, 40);
      if (typeof body.walletBalance === 'number' && Number.isFinite(body.walletBalance)) {
        u.walletBalance = Math.max(0, Number(body.walletBalance.toFixed(2)));
      }
      if (typeof body.totalEarnings === 'number' && Number.isFinite(body.totalEarnings)) {
        u.totalEarnings = Math.max(0, Number(body.totalEarnings.toFixed(2)));
      }
      if (body.activePlanId !== undefined) {
        u.activePlanId = body.activePlanId ? sanitizeText(body.activePlanId, 40) : null;
      }
      if (body.status === 'active' || body.status === 'banned') u.status = body.status;
      if (typeof body.banReason === 'string') u.banReason = sanitizeText(body.banReason, 240);
      if (typeof body.spinCredits === 'number') u.spinCredits = Math.max(0, Math.floor(body.spinCredits));
      if (typeof body.validReferralsCount === 'number') {
        u.validReferralsCount = Math.max(0, Math.floor(body.validReferralsCount));
      }
      if (typeof body.teamSizeCount === 'number') {
        u.teamSizeCount = Math.max(0, Math.floor(body.teamSizeCount));
      }
      if (body.managementRole !== undefined) {
        u.managementRole = body.managementRole ? sanitizeText(body.managementRole, 64) : null;
      }
      const nextPass = sanitizeText(body.newPassword || body.loginPassword, 128);
      if (nextPass && nextPass !== '[REDACTED]' && nextPass.length >= 4) {
        u.passwordSalt = randomHex(16);
        u.passwordHash = await hashPasswordPbkdf2(nextPass, u.passwordSalt);
        u.passwordAlgo = 'pbkdf2';
      }
      if (typeof body.fundPassword === 'string' && body.fundPassword !== '[REDACTED]') {
        u.fundPassword = sanitizeText(body.fundPassword, 64);
      }
      await upsertMember(db, u);
      return json({ ok: true, user: publicUser(u) });
    }

    if (method === 'DELETE' && adminUserMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const userId = decodeURIComponent(adminUserMatch[1]);
      const variants = idCaseVariants(userId);
      const placeholders = variants.map(() => '?').join(', ');
      await db.batch([
        db.prepare(`DELETE FROM rgf_members WHERE id IN (${placeholders})`).bind(...variants),
        db.prepare(`DELETE FROM rgf_requests WHERE user_id IN (${placeholders})`).bind(...variants),
        db.prepare(`DELETE FROM rgf_support_messages WHERE user_id IN (${placeholders})`).bind(...variants),
      ]);
      invalidateMemberCache(userId);
      invalidateAdminUsersCache();
      await purgeAdminUsersEdgeCache();
      return json({ ok: true });
    }

    const adminReqResolveMatch = path.match(/^\/api\/admin\/requests\/([^/]+)\/resolve$/);
    if (method === 'POST' && adminReqResolveMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const reqId = decodeURIComponent(adminReqResolveMatch[1]);
      const body = await readJsonBody(req);
      const status = body.status === 'rejected' ? 'rejected' : 'approved';
      const item = await getRequestById(db, reqId);
      if (!item) return json({ ok: false, error: 'Request not found.' }, 404);
      if (item.status !== 'pending') {
        const owner = await getMember(db, item.userId);
        return json({ ok: true, request: item, user: owner ? publicUser(owner) : undefined });
      }

      const linkedOrder = item.type === 'deposit' && item.orderId ? await getOrderById(db, item.orderId) : null;
      if (item.type === 'deposit' && status === 'rejected' && linkedOrder && linkedOrder.status === 'paid') {
        return json({ ok: false, error: 'Deposit order is already paid and cannot be rejected.' }, 409);
      }

      // Atomic conditional update prevents concurrent double-credit
      item.status = status;
      const updRes = await db
        .prepare(
          `UPDATE rgf_requests SET status = ?, data = ?, updated_at_ms = ? WHERE id = ? AND status = 'pending'`
        )
        .bind(status, JSON.stringify(item), Date.now(), reqId)
        .run();
      const changed = Boolean(updRes.meta?.changes);
      invalidateAdminUsersCache();
      if (!changed) {
        const owner = await getMember(db, item.userId);
        const latest = await getRequestById(db, reqId);
        return json({ ok: true, request: latest || item, user: owner ? publicUser(owner) : undefined });
      }

      let updatedUser = await getMember(db, item.userId);
      if (item.type === 'deposit' && status === 'approved') {
        if (!linkedOrder?.credited) {
          updatedUser = await creditMemberWallet(db, item.userId, item.amount);
        }
        if (linkedOrder && linkedOrder.status !== 'rejected' && linkedOrder.status !== 'cancelled') {
          linkedOrder.status = 'paid';
          linkedOrder.credited = true;
          linkedOrder.paidAt = linkedOrder.paidAt || Date.now();
          linkedOrder.updatedAt = Date.now();
          linkedOrder.approvalSource = 'admin';
          await upsertOrder(db, linkedOrder);
        }
      } else if (item.type === 'deposit' && status === 'rejected' && linkedOrder && linkedOrder.status !== 'paid') {
        linkedOrder.status = 'rejected';
        linkedOrder.updatedAt = Date.now();
        await upsertOrder(db, linkedOrder);
      } else if (item.type === 'withdraw' && status === 'rejected') {
        updatedUser = await creditMemberWallet(db, item.userId, item.amount);
      }

      return json({
        ok: true,
        request: item,
        user: updatedUser ? publicUser(updatedUser) : undefined,
      });
    }

    const adminReqDeleteMatch = path.match(/^\/api\/admin\/requests\/([^/]+)$/);
    if (method === 'DELETE' && adminReqDeleteMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const reqId = decodeURIComponent(adminReqDeleteMatch[1]);
      await db.prepare('DELETE FROM rgf_requests WHERE id = ?').bind(reqId).run();
      invalidateAdminUsersCache();
      return json({ ok: true });
    }

    // ---------------- Support Messages ----------------
    if (method === 'GET' && path === '/api/support/messages') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      return json({ ok: true, messages: await listSupportMessages(db, uid) });
    }

    if (method === 'POST' && path === '/api/support/messages') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      const u = await getMember(db, uid);
      const body = await readJsonBody(req);
      const text = sanitizeText(body.text, 1000);
      if (!text) return json({ ok: false, error: 'Message text required.' }, 400);
      const msg: SupportMsg = {
        id: sanitizeText(body.id, 80) || `msg-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        userId: u?.id || uid,
        sender: 'user',
        senderName: u?.fullName || uid,
        text,
        timestamp: formatNowShort(),
        readByAdmin: false,
        readByUser: true,
        createdAtMs: Date.now(),
      };
      await upsertSupportMessage(db, msg);
      return json({ ok: true, message: msg }, 201);
    }

    if (method === 'POST' && path === '/api/support/messages/read') {
      const uid = await getSessionUserId(req, db);
      if (!uid) return json({ ok: false, error: 'User session required.' }, 401);
      const list = await listSupportMessages(db, uid);
      const updated = list.filter((m) => m.sender === 'admin' && !m.readByUser);
      for (const m of updated) m.readByUser = true;
      if (updated.length > 0) {
        await db.batch(
          updated.map((m) =>
            db
              .prepare(`UPDATE rgf_support_messages SET read_by_user = 1, data = ? WHERE id = ?`)
              .bind(JSON.stringify(m), m.id)
          )
        );
      }
      return json({ ok: true });
    }

    if (method === 'GET' && path === '/api/admin/support/messages') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const { limit, offset } = clampPagination(url, 500, 1000);
      const messages = await listSupportMessages(db, undefined, limit, offset);
      return json({ ok: true, messages, pagination: { limit, offset, hasMore: messages.length === limit } });
    }

    if (method === 'POST' && path === '/api/admin/support/messages') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const userId = sanitizeText(body.userId, 40);
      const text = sanitizeText(body.text, 1000);
      if (!userId || !text) return json({ ok: false, error: 'userId and text required.' }, 400);
      const msg: SupportMsg = {
        id: sanitizeText(body.id, 80) || `msg-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        userId,
        sender: 'admin',
        senderName: sanitizeText(body.senderName, 120) || 'RGF Live Support Admin',
        text,
        timestamp: formatNowShort(),
        readByAdmin: true,
        readByUser: false,
        isChatInvite: Boolean(body.isChatInvite),
        createdAtMs: Date.now(),
      };
      await upsertSupportMessage(db, msg);
      return json({ ok: true, message: msg }, 201);
    }

    if (method === 'POST' && path === '/api/admin/support/messages/read') {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const body = await readJsonBody(req);
      const userId = sanitizeText(body.userId, 40);
      const list = await listSupportMessages(db, userId || undefined);
      const updated = list.filter((m) => m.sender === 'user' && !m.readByAdmin);
      for (const m of updated) m.readByAdmin = true;
      if (updated.length > 0) {
        await db.batch(
          updated.map((m) =>
            db
              .prepare(`UPDATE rgf_support_messages SET read_by_admin = 1, data = ? WHERE id = ?`)
              .bind(JSON.stringify(m), m.id)
          )
        );
      }
      return json({ ok: true });
    }

    const adminDelSupportMatch = path.match(/^\/api\/admin\/support\/messages\/([^/]+)$/);
    if (method === 'DELETE' && adminDelSupportMatch) {
      if (!(await isValidAdminSession(req, db))) {
        return json({ ok: false, error: 'Admin authorization required' }, 401);
      }
      const userId = decodeURIComponent(adminDelSupportMatch[1]);
      const variants = idCaseVariants(userId);
      const placeholders = variants.map(() => '?').join(', ');
      await db.prepare(`DELETE FROM rgf_support_messages WHERE user_id IN (${placeholders})`).bind(...variants).run();
      return json({ ok: true });
    }

    return json({ ok: false, error: 'API route not found.' }, 404);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err || 'Unknown D1 error');
    const shortMsg = rawMsg.replace(/[\x00-\x1F\x7F]/g, ' ').trim().slice(0, 220);
    const lower = shortMsg.toLowerCase();
    if (lower.includes('no such table')) {
      schemaReady = false;
    }
    console.error('[RGF D1 API Error]', shortMsg);
    if (lower.includes('exceeded') || lower.includes('quota') || lower.includes('row read') || lower.includes('rows read') || lower.includes('daily limit')) {
      return json(
        {
          ok: false,
          code: 'D1_LIMIT_EXCEEDED',
          error:
            'Cloudflare D1 daily read/write limit reached. Upgrade Cloudflare D1 to Workers Paid ($5/mo) or wait for the daily UTC reset.',
          detail: shortMsg,
        },
        429
      );
    }
    return json(
      {
        ok: false,
        code: 'D1_ERROR',
        error: `Database request failed: ${shortMsg}`,
        detail: shortMsg,
      },
      500
    );
  }
}
