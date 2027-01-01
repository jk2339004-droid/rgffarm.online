import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { isSqlConfigured } from './src/db/index.ts';
import {
  deleteMemberSql,
  deleteRequestSql,
  deleteRequestsForUserSql,
  deleteSupportMessagesForUserSql,
  getOrCreateUser,
  hydrateAllFromSql,
  markSupportReadSql,
  saveStoreKvSql,
  upsertMemberSql,
  upsertOrderSql,
  upsertRequestSql,
  upsertSupportMessageSql,
} from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

type OrderStatus = 'created' | 'pending' | 'paid' | 'rejected' | 'expired' | 'cancelled';
type GatewayProvider = 'duitnow' | 'tng' | 'maybank' | 'boost' | 'bank';

interface MerchantOrder {
  orderId: string;
  requestId: string;
  userId: string;
  amount: number;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  accountName: string;
  accountNumber: string;
  status: OrderStatus;
  reference: string;
  receiptImage?: string;
  createdAt: number;
  expiresAt: number;
  updatedAt: number;
  paidAt?: number;
  credited: boolean;
  approvalSource?: 'webhook' | 'admin';
  providerRef?: string;
  userWalletCreditedAt?: number;
}

interface AdminAuthStore {
  salt: string;
  hash: string;
  claimedAt: number;
  updatedAt?: number;
}

interface RawBodyRequest extends Request {
  rawBody?: string;
}

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const ORDERS_FILE = path.resolve(DATA_DIR, 'merchant-orders.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const ADMIN_SESSIONS_FILE = path.resolve(DATA_DIR, 'admin-sessions.json');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const USERS_BACKUP_FILE = path.resolve(DATA_DIR, 'users-backup.json');
const USER_SESSIONS_FILE = path.resolve(DATA_DIR, 'user-sessions.json');
const REQUESTS_FILE = path.resolve(DATA_DIR, 'requests.json');
const SUPPORT_MESSAGES_FILE = path.resolve(DATA_DIR, 'support-messages.json');
const SITE_CONTROLS_FILE = path.resolve(DATA_DIR, 'site-settings.json');
const APP_CONTENT_FILE = path.resolve(DATA_DIR, 'app-content.json');
const ADMIN_SESSION_COOKIE = 'rgf_admin_sess';
const USER_SESSION_COOKIE = 'rgf_user_sess';

const ALLOWED_PROVIDERS = new Set<GatewayProvider>([
  'duitnow',
  'tng',
  'maybank',
  'boost',
  'bank',
]);

const ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,80}$/;
const USER_ID_REGEX = /^[A-Za-z0-9_-]{2,40}$/;
const MAX_RECEIPT_DATA_URL_LEN = 800_000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30-day rolling member session
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365 * 10; // 10-year rolling admin session
const MAX_ORDERS_IN_MEMORY = 1000;
const MAX_ADMIN_SESSIONS = 200;
const MAX_STREAMS_PER_ORDER = 10;
const MAX_TOTAL_STREAMS = 200;

interface RateBucket {
  count: number;
  resetAt: number;
}

// In-memory store synced atomically to disk
let ordersMap = new Map<string, MerchantOrder>();
// SHA-256 hashed Admin session tokens -> expiresAtMs (persisted atomically to disk)
const adminSessions = new Map<string, number>();
// Active SSE subscribers keyed by orderId
const orderStreams = new Map<string, Set<Response>>();
// Sliding-window rate-limit buckets keyed by "<scope>:<ip>"
const rateBuckets = new Map<string, RateBucket>();

function getClientIp(req: Request): string {
  const cfIp = String(req.headers['cf-connecting-ip'] || '').split(',')[0].trim();
  if (cfIp && /^[0-9a-fA-F:.]{3,64}$/.test(cfIp)) {
    return cfIp;
  }
  const raw = String(req.ip || req.socket?.remoteAddress || 'unknown').trim();
  return raw.slice(0, 64) || 'unknown';
}

function checkRateLimit(scope: string, ip: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  const key = `${scope}:${ip}`;
  const current = rateBuckets.get(key);
  if (!current || now >= current.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxHits) {
    return false;
  }
  current.count += 1;
  return true;
}

function clearRateLimit(scope: string, ip: string): void {
  rateBuckets.delete(`${scope}:${ip}`);
}

function pruneOrdersMap(): void {
  if (ordersMap.size < MAX_ORDERS_IN_MEMORY) return;
  const sorted = Array.from(ordersMap.values()).sort((a, b) => a.updatedAt - b.updatedAt);
  for (const order of sorted) {
    if (ordersMap.size < MAX_ORDERS_IN_MEMORY) break;
    if (order.status === 'expired' || order.status === 'cancelled' || order.status === 'rejected') {
      ordersMap.delete(order.orderId);
    }
  }
  if (ordersMap.size >= MAX_ORDERS_IN_MEMORY) {
    const oldest = sorted[0];
    if (oldest) ordersMap.delete(oldest.orderId);
  }
}

function totalActiveStreams(): number {
  let count = 0;
  for (const subs of orderStreams.values()) {
    count += subs.size;
  }
  return count;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDataDir();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const tmpPath = `${resolved}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, resolved);
}

function loadOrders(): void {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return;
    const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const next = new Map<string, MerchantOrder>();
      for (const item of parsed) {
        if (item && typeof item.orderId === 'string' && ORDER_ID_REGEX.test(item.orderId)) {
          next.set(item.orderId, item as MerchantOrder);
        }
      }
      ordersMap = next;
    }
  } catch {
    ordersMap = new Map();
  }
}

function saveOrders(): void {
  try {
    // Keep most recent 500 orders so disk stays bounded
    const list = Array.from(ordersMap.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 500);
    writeJsonAtomic(ORDERS_FILE, list);
  } catch {
    // ignore transient disk errors
  }
}

let adminAuthCache: AdminAuthStore | null = null;

function readAdminAuthStore(): AdminAuthStore | null {
  if (adminAuthCache) return adminAuthCache;
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8')) as Partial<AdminAuthStore>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      adminAuthCache = {
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: typeof parsed.claimedAt === 'number' ? parsed.claimedAt : Date.now(),
        ...(typeof (parsed as { updatedAt?: number }).updatedAt === 'number'
          ? { updatedAt: (parsed as { updatedAt?: number }).updatedAt }
          : {}),
      } as AdminAuthStore;
      return adminAuthCache;
    }
    return null;
  } catch {
    return null;
  }
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPassword(candidate: string): boolean {
  const trimmed = sanitizeText(candidate, 128);
  if (!trimmed) return false;

  const envPasscode = sanitizeText(process.env.ADMIN_PASSCODE || '', 128);
  if (envPasscode) {
    return safeEqualText(trimmed, envPasscode);
  }

  const stored = readAdminAuthStore();
  if (!stored) return false;
  try {
    const computedHex = hashPasswordScrypt(trimmed, stored.salt);
    const computedBuf = Buffer.from(computedHex, 'hex');
    const storedBuf = Buffer.from(stored.hash, 'hex');
    if (computedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(computedBuf, storedBuf);
  } catch {
    return false;
  }
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function loadAdminSessions(): void {
  try {
    if (!fs.existsSync(ADMIN_SESSIONS_FILE)) return;
    const raw = fs.readFileSync(ADMIN_SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const now = Date.now();
    for (const [tokenHash, exp] of Object.entries(parsed || {})) {
      if (typeof exp === 'number' && exp > now && /^[a-f0-9]{64}$/.test(tokenHash)) {
        adminSessions.set(tokenHash, exp);
      }
    }
  } catch {
    // ignore corrupted session file safely
  }
}

function buildValidAdminSessionsRecord(): Record<string, number> {
  const now = Date.now();
  const out: Record<string, number> = {};
  for (const [tokenHash, exp] of adminSessions.entries()) {
    if (exp > now) {
      out[tokenHash] = exp;
    } else {
      adminSessions.delete(tokenHash);
    }
  }
  return out;
}

function saveAdminSessions(): void {
  try {
    const out = buildValidAdminSessionsRecord();
    writeJsonAtomic(ADMIN_SESSIONS_FILE, out);
    if (isSqlConfigured() && sqlHydrated) {
      void saveStoreKvSql('admin_sessions', out).catch(() => {});
    }
  } catch {
    // ignore transient disk errors
  }
}

async function saveAdminSessionsToSql(): Promise<void> {
  if (!isSqlConfigured()) return;
  await saveStoreKvSql('admin_sessions', buildValidAdminSessionsRecord());
}

function setAdminSessionCookie(res: Response, rawToken: string): void {
  const maxAgeSec = Math.floor(ADMIN_SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearAdminSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function createAdminSession(res: Response): string {
  const now = Date.now();
  // Prune expired or overflow sessions to keep memory & disk bounded
  for (const [hash, exp] of adminSessions.entries()) {
    if (exp <= now) adminSessions.delete(hash);
  }
  if (adminSessions.size >= MAX_ADMIN_SESSIONS) {
    const oldest = Array.from(adminSessions.entries()).sort((a, b) => a[1] - b[1])[0];
    if (oldest) adminSessions.delete(oldest[0]);
  }
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  adminSessions.set(tokenHash, now + ADMIN_SESSION_TTL_MS);
  saveAdminSessions();
  setAdminSessionCookie(res, rawToken);
  return rawToken;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 32 ? token : null;
}

function extractCookieToken(req: Request): string | null {
  const cookieHeader = req.headers.cookie || '';
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === ADMIN_SESSION_COOKIE && rest.length > 0) {
      try {
        const val = decodeURIComponent(rest.join('=')).trim();
        return val.length >= 32 ? val : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with']) {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(String(origin)).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const expectedHost = forwardedHost || String(req.headers.host || '').trim().toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function isValidAdminSession(req: Request): boolean {
  const bearer = extractBearerToken(req);
  const cookieTok = bearer ? null : extractCookieToken(req);
  const rawToken = bearer || cookieTok;
  if (!rawToken) return false;

  // Enforce CSRF check when authenticating via cookie on state-changing requests
  if (!bearer && cookieTok && !isSameOriginOrCustomHeader(req)) {
    return false;
  }

  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = adminSessions.get(tokenHash);
  if (!expiresAt) return false;
  const now = Date.now();
  if (now > expiresAt) {
    adminSessions.delete(tokenHash);
    saveAdminSessions();
    void saveAdminSessionsToSql();
    return false;
  }
  // Rolling renewal keeps active admins logged in reliably (refresh file & SQL at most once per hour)
  if (expiresAt - now < ADMIN_SESSION_TTL_MS - 1000 * 60 * 60) {
    adminSessions.set(tokenHash, now + ADMIN_SESSION_TTL_MS);
    saveAdminSessions();
    void saveAdminSessionsToSql();
  }
  return true;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isValidAdminSession(req)) {
    res.status(401).json({ ok: false, error: 'Admin authorization required' });
    return;
  }
  next();
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, maxLen);
}

function isValidReceiptImage(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  if (value.length > MAX_RECEIPT_DATA_URL_LEN) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function buildSafeHostedCheckoutUrl(order: MerchantOrder): {
  hostedGatewayConfigured: boolean;
  checkoutUrl?: string;
} {
  const baseRaw = (process.env.HOSTED_CHECKOUT_URL || '').trim();
  if (!baseRaw) return { hostedGatewayConfigured: false };

  try {
    const parsed = new URL(baseRaw);
    if (parsed.protocol !== 'https:') {
      return { hostedGatewayConfigured: false };
    }
    const appUrlRaw = (process.env.APP_URL || '').trim();
    const returnUrl = appUrlRaw && /^https?:\/\//i.test(appUrlRaw)
      ? `${appUrlRaw.replace(/\/+$/, '')}/api/payments/return?orderId=${encodeURIComponent(order.orderId)}`
      : '';
    parsed.searchParams.set('orderId', order.orderId);
    parsed.searchParams.set('amount', order.amount.toFixed(2));
    parsed.searchParams.set('currency', 'MYR');
    parsed.searchParams.set('method', order.provider);
    if (returnUrl) {
      parsed.searchParams.set('returnUrl', returnUrl);
    }
    return {
      hostedGatewayConfigured: true,
      checkoutUrl: parsed.toString(),
    };
  } catch {
    return { hostedGatewayConfigured: false };
  }
}

function publicOrder(order: MerchantOrder, includeReceipt = false) {
  const hosted = buildSafeHostedCheckoutUrl(order);
  return {
    orderId: order.orderId,
    requestId: order.requestId,
    userId: order.userId,
    amount: order.amount,
    gatewayId: order.gatewayId,
    gatewayName: order.gatewayName,
    provider: order.provider,
    accountName: order.accountName,
    accountNumber: order.accountNumber,
    status: order.status,
    reference: order.reference,
    hasReceipt: Boolean(order.receiptImage),
    ...(includeReceipt && order.receiptImage ? { receiptImage: order.receiptImage } : {}),
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    updatedAt: order.updatedAt,
    paidAt: order.paidAt,
    credited: order.credited,
    approvalSource: order.approvalSource,
    providerRef: order.providerRef,
    userWalletCreditedAt: order.userWalletCreditedAt,
    remainingSeconds:
      order.status === 'created'
        ? Math.max(0, Math.ceil((order.expiresAt - Date.now()) / 1000))
        : 0,
    hostedGatewayConfigured: hosted.hostedGatewayConfigured,
    ...(hosted.checkoutUrl ? { checkoutUrl: hosted.checkoutUrl } : {}),
  };
}

function emitOrderUpdate(order: MerchantOrder): void {
  const subs = orderStreams.get(order.orderId);
  if (!subs || subs.size === 0) return;
  const payload = JSON.stringify({
    type: 'order_update',
    order: publicOrder(order, false),
    serverNow: Date.now(),
  });
  for (const res of subs) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      subs.delete(res);
    }
  }
}

function sweepExpiredOrders(): boolean {
  const now = Date.now();
  let changed = false;
  const expiredOrders: MerchantOrder[] = [];
  for (const order of ordersMap.values()) {
    if (order.status === 'created' && now >= order.expiresAt) {
      order.status = 'expired';
      order.updatedAt = now;
      changed = true;
      expiredOrders.push(order);
      emitOrderUpdate(order);
    }
  }
  for (const [key, bucket] of rateBuckets.entries()) {
    if (now >= bucket.resetAt) {
      rateBuckets.delete(key);
    }
  }
  if (changed) {
    saveOrders();
    if (isSqlConfigured() && sqlHydrated) {
      for (const expired of expiredOrders) {
        void upsertOrderSql(expired).catch(() => {});
      }
    }
  }
  return changed;
}

function verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
  const secret = (process.env.MERCHANT_WEBHOOK_SECRET || '').trim();
  if (!secret || !signatureHeader) return false;
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');
  const provided = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-fA-F0-9]{64}$/.test(provided)) return false;
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(provided.toLowerCase(), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ==================== Persistent Registered Users & Requests Database ====================
interface StoredBoundAccount {
  id: string;
  gatewayId: string;
  gatewayName: string;
  provider: GatewayProvider;
  bankName?: string;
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
  updatedAtMs: number;
  passwordSalt: string;
  passwordHash: string;
  fundPassword?: string;
  avatarLogo?: string;
  referralCode?: string;
  boundAccounts?: StoredBoundAccount[];
  spinCredits?: number;
  totalSpinsUsed?: number;
  paidSpinPlanIdsClaimed?: string[];
  freeTaskUsed?: boolean;
  realName?: string;
  realNameVerified?: boolean;
  validReferralsCount?: number;
  teamSizeCount?: number;
  managementRole?: string | null;
  legacySnapshot?: {
    walletBalance: number;
    totalEarnings: number;
    activePlanId: string | null;
    capturedAt: string;
  };
}

interface StoredRequestItem {
  id: string;
  orderId?: string;
  userId: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  method: string;
  status: 'pending' | 'approved' | 'rejected';
  date: string;
  dateKey?: string;
  reference?: string;
  receiptImage?: string;
  createdAtMs: number;
}

let usersMap = new Map<string, StoredUser>();
let requestsMap = new Map<string, StoredRequestItem>();
const userSessions = new Map<string, { userId: string; expiresAt: number }>();

function publicUser(u: StoredUser) {
  const { passwordSalt: _s, passwordHash: _h, ...safe } = u;
  return safe;
}

function findUserById(rawId: string | null | undefined): StoredUser | undefined {
  const clean = sanitizeText(rawId, 40);
  if (!clean) return undefined;
  const direct = usersMap.get(clean);
  if (direct) return direct;
  const lower = clean.toLowerCase();
  for (const u of usersMap.values()) {
    if (u.id.toLowerCase() === lower) return u;
  }
  return undefined;
}

async function ensureAndCreditUserWallet(
  userId: string,
  amountDelta: number,
  fallbackInfo?: { fullName?: string; phone?: string }
): Promise<StoredUser | null> {
  const cleanId = sanitizeText(userId, 40);
  if (!USER_ID_REGEX.test(cleanId)) return null;
  const cleanDelta = Number(amountDelta);
  if (!Number.isFinite(cleanDelta)) return null;

  const now = Date.now();
  let owner = findUserById(cleanId);
  if (!owner) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt('123456', salt);
    owner = {
      id: cleanId,
      fullName: sanitizeText(fallbackInfo?.fullName, 120) || cleanId,
      email: '',
      phone: sanitizeText(fallbackInfo?.phone, 40) || '+60',
      walletBalance: 0,
      totalEarnings: 0,
      activePlanId: null,
      status: 'active',
      createdAt: new Date(now).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      registeredAtMs: now,
      updatedAtMs: now,
      passwordSalt: salt,
      passwordHash: hash,
      fundPassword: '',
      avatarLogo: '',
      referralCode: '',
      boundAccounts: [],
      spinCredits: 0,
      totalSpinsUsed: 0,
      paidSpinPlanIdsClaimed: [],
      freeTaskUsed: false,
    };
    usersMap.set(cleanId, owner);
  }
  if (cleanDelta !== 0) {
    owner.walletBalance = Math.max(0, Number((owner.walletBalance + cleanDelta).toFixed(2)));
  }
  owner.updatedAtMs = now;
  await upsertMemberSql(owner);
  saveUsers();
  return owner;
}

function buildUsersSummary() {
  let active = 0;
  let banned = 0;
  let paid = 0;
  let free = 0;
  let totalWalletBalance = 0;
  let totalEarnings = 0;
  for (const u of usersMap.values()) {
    if (u.status === 'banned') banned += 1;
    else active += 1;
    if (u.activePlanId && u.activePlanId !== 'intern') paid += 1;
    else free += 1;
    totalWalletBalance += Number(u.walletBalance) || 0;
    totalEarnings += Number(u.totalEarnings) || 0;
  }
  return {
    total: usersMap.size,
    active,
    banned,
    paid,
    free,
    totalWalletBalance: Number(totalWalletBalance.toFixed(2)),
    totalEarnings: Number(totalEarnings.toFixed(2)),
  };
}

function loadUsers(): void {
  try {
    const fileToRead = fs.existsSync(USERS_FILE)
      ? USERS_FILE
      : fs.existsSync(USERS_BACKUP_FILE)
      ? USERS_BACKUP_FILE
      : null;
    if (!fileToRead) return;
    const raw = fs.readFileSync(fileToRead, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const next = new Map<string, StoredUser>();
      for (const item of parsed) {
        if (item && typeof item.id === 'string' && USER_ID_REGEX.test(item.id)) {
          next.set(item.id, item as StoredUser);
        }
      }
      usersMap = next;
    }
  } catch {
    // fallback to backup file if main file was ever damaged
    try {
      if (fs.existsSync(USERS_BACKUP_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(USERS_BACKUP_FILE, 'utf8'));
        if (Array.isArray(parsed)) {
          const next = new Map<string, StoredUser>();
          for (const item of parsed) {
            if (item && typeof item.id === 'string' && USER_ID_REGEX.test(item.id)) {
              next.set(item.id, item as StoredUser);
            }
          }
          usersMap = next;
        }
      }
    } catch {
      // keep existing memory map
    }
  }
}

function saveUsers(): void {
  try {
    const list = Array.from(usersMap.values()).sort(
      (a, b) => (b.registeredAtMs || 0) - (a.registeredAtMs || 0)
    );
    writeJsonAtomic(USERS_FILE, list);
    // Keep a rolling redundant backup copy so registered users are never lost
    writeJsonAtomic(USERS_BACKUP_FILE, list);
  } catch {
    // ignore transient disk errors
  }
}

function loadRequests(): void {
  try {
    if (!fs.existsSync(REQUESTS_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
    if (Array.isArray(parsed)) {
      const next = new Map<string, StoredRequestItem>();
      for (const item of parsed) {
        if (item && typeof item.id === 'string' && ORDER_ID_REGEX.test(item.id)) {
          next.set(item.id, item as StoredRequestItem);
        }
      }
      requestsMap = next;
    }
  } catch {
    // ignore corrupted file safely
  }
}

function saveRequests(): void {
  try {
    const list = Array.from(requestsMap.values())
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 1000);
    writeJsonAtomic(REQUESTS_FILE, list);
  } catch {
    // ignore transient disk errors
  }
}

interface StoredSupportMessage {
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

let supportMessagesList: StoredSupportMessage[] = [];

function loadSupportMessages(): void {
  try {
    if (!fs.existsSync(SUPPORT_MESSAGES_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(SUPPORT_MESSAGES_FILE, 'utf8'));
    if (Array.isArray(parsed)) {
      supportMessagesList = parsed
        .filter((m) => m && typeof m.id === 'string' && typeof m.userId === 'string' && typeof m.text === 'string')
        .slice(-1500);
    }
  } catch {
    // ignore corrupted file safely
  }
}

function saveSupportMessages(): void {
  try {
    supportMessagesList = supportMessagesList.slice(-1500);
    writeJsonAtomic(SUPPORT_MESSAGES_FILE, supportMessagesList);
  } catch {
    // ignore transient disk errors
  }
}

function loadUserSessions(): void {
  try {
    if (!fs.existsSync(USER_SESSIONS_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(USER_SESSIONS_FILE, 'utf8')) as Record<string, { userId: string; expiresAt: number }>;
    const now = Date.now();
    for (const [hash, entry] of Object.entries(parsed || {})) {
      if (entry && typeof entry.userId === 'string' && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
        userSessions.set(hash, entry);
      }
    }
  } catch {
    // ignore corrupted session file
  }
}

function buildValidUserSessionsRecord(): Record<string, { userId: string; expiresAt: number }> {
  const now = Date.now();
  const out: Record<string, { userId: string; expiresAt: number }> = {};
  for (const [hash, entry] of userSessions.entries()) {
    if (entry.expiresAt > now) {
      out[hash] = entry;
    } else {
      userSessions.delete(hash);
    }
  }
  return out;
}

function saveUserSessions(): void {
  try {
    const out = buildValidUserSessionsRecord();
    writeJsonAtomic(USER_SESSIONS_FILE, out);
    if (isSqlConfigured() && sqlHydrated) {
      void saveStoreKvSql('user_sessions', out).catch(() => {});
    }
  } catch {
    // ignore transient disk errors
  }
}

async function saveUserSessionsToSql(): Promise<void> {
  if (!isSqlConfigured()) return;
  await saveStoreKvSql('user_sessions', buildValidUserSessionsRecord());
}

function createUserSession(res: Response, userId: string): string {
  const now = Date.now();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  userSessions.set(tokenHash, { userId, expiresAt: now + SESSION_TTL_MS });
  saveUserSessions();
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${USER_SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
  return rawToken;
}

function extractUserSessionUserId(req: Request): string | null {
  const header = req.headers.authorization || '';
  let rawToken: string | null = null;
  if (header.startsWith('Bearer ')) {
    const t = header.slice(7).trim();
    if (t.length >= 32) rawToken = t;
  }
  if (!rawToken) {
    const cookieHeader = req.headers.cookie || '';
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === USER_SESSION_COOKIE && rest.length > 0) {
        try {
          const val = decodeURIComponent(rest.join('=')).trim();
          if (val.length >= 32) {
            rawToken = val;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }
  if (!rawToken) return null;
  const entry = userSessions.get(hashSessionToken(rawToken));
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}

function verifyUserPassword(u: StoredUser, candidate: string): boolean {
  if (!candidate || !u.passwordSalt || !u.passwordHash) return false;
  try {
    const computedHex = hashPasswordScrypt(candidate, u.passwordSalt);
    const computedBuf = Buffer.from(computedHex, 'hex');
    const storedBuf = Buffer.from(u.passwordHash, 'hex');
    if (computedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(computedBuf, storedBuf);
  } catch {
    return false;
  }
}

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  // Normalize Malaysian local/international phone variants: 01x..., 601x..., 1x...
  if (digits.startsWith('60') && digits.length >= 10) {
    return digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 9) {
    return digits.slice(1);
  }
  return digits;
}

function phoneNumbersMatch(a: string, b: string): boolean {
  const rawA = String(a || '').replace(/[^0-9]/g, '');
  const rawB = String(b || '').replace(/[^0-9]/g, '');
  if (rawA.length < 6 || rawB.length < 6) return false;
  if (rawA === rawB) return true;
  const normA = normalizePhoneDigits(rawA);
  const normB = normalizePhoneDigits(rawB);
  return Boolean(normA.length >= 6 && normA === normB);
}

function normalizeMemberIdInput(raw: string): string {
  return String(raw || '').trim().replace(/\s+/g, '-').toLowerCase();
}

interface PublicSiteControls {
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
  updatedAtMs: number;
}

let siteControls: PublicSiteControls | null = null;

function sanitizeSiteControls(input: Record<string, unknown>, prev?: PublicSiteControls | null): PublicSiteControls {
  const bool = (key: keyof PublicSiteControls, fallback: boolean): boolean =>
    typeof input[key] === 'boolean'
      ? (input[key] as boolean)
      : prev && typeof prev[key] === 'boolean'
      ? (prev[key] as boolean)
      : fallback;
  const num = (key: keyof PublicSiteControls, fallback: number, min: number, max: number): number => {
    const raw = input[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(min, Math.min(max, Number(raw.toFixed(2))));
    }
    return prev && typeof prev[key] === 'number' ? (prev[key] as number) : fallback;
  };
  const days = Array.isArray(input.closedDaysOfWeek)
    ? Array.from(
        new Set(
          input.closedDaysOfWeek
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      )
    : prev?.closedDaysOfWeek || [0, 6];

  return {
    maintenanceMode: bool('maintenanceMode', false),
    maintenanceMessage:
      typeof input.maintenanceMessage === 'string'
        ? sanitizeText(input.maintenanceMessage, 280) ||
          'RGF system maintenance is in progress. Please check back shortly.'
        : prev?.maintenanceMessage ||
          'RGF system maintenance is in progress. Please check back shortly.',
    showEntryNotices: bool('showEntryNotices', true),
    requirePlanForTasks: bool('requirePlanForTasks', true),
    requireDepositApproval: bool('requireDepositApproval', true),
    allowWithdrawals: bool('allowWithdrawals', true),
    allowRegistrations: bool('allowRegistrations', true),
    allowDeposits: bool('allowDeposits', true),
    liveChatEnabled: bool('liveChatEnabled', true),
    cashCodesEnabled: bool('cashCodesEnabled', true),
    allowCheckIn: bool('allowCheckIn', true),
    allowBankBinding: bool('allowBankBinding', true),
    dailySpinEnabled: bool('dailySpinEnabled', true),
    moderatorApplicationsEnabled: bool('moderatorApplicationsEnabled', true),
    planCloseAutoReturnEnabled: bool('planCloseAutoReturnEnabled', true),
    minDeposit: num('minDeposit', 100, 1, 100_000),
    minWithdraw: num('minWithdraw', 10, 1, 100_000),
    closedDaysEnabled: bool('closedDaysEnabled', true),
    closedDaysOfWeek: days,
    closedDaysBlockIncome: bool('closedDaysBlockIncome', true),
    closedDaysBlockWithdraw: bool('closedDaysBlockWithdraw', true),
    closedDaysForceNow: bool('closedDaysForceNow', false),
    closedDaysMessage:
      typeof input.closedDaysMessage === 'string'
        ? sanitizeText(input.closedDaysMessage, 280)
        : prev?.closedDaysMessage || '',
    updatedAtMs: Date.now(),
  };
}

function loadSiteControls(): void {
  try {
    if (!fs.existsSync(SITE_CONTROLS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SITE_CONTROLS_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      siteControls = sanitizeSiteControls(raw as Record<string, unknown>, null);
    }
  } catch {
    siteControls = null;
  }
}

function saveSiteControls(): void {
  if (!siteControls) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${SITE_CONTROLS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(siteControls, null, 2), 'utf8');
    fs.renameSync(tmp, SITE_CONTROLS_FILE);
  } catch (err) {
    console.error('[SiteControls] Failed to save site-settings.json:', err);
  }
}

interface StoredCashCode {
  id: string;
  code: string;
  bonusAmount: number;
  maxUses: number;
  usedCount: number;
  redeemedByUserIds: string[];
  enabled: boolean;
  note?: string;
  createdAt: string;
}

interface StoredModeratorApplication {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  email: string;
  contactHandle: string;
  targetRankId: string;
  targetRankTitle: string;
  validReferralsCount: number;
  teamSizeCount: number;
  experienceNote: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  adminRemark?: string;
  assignedSalary?: number;
  appliedAt: string;
  reviewedAt?: string;
}

interface StoredAppContent {
  gateways: Record<string, unknown>[];
  tiers: Record<string, unknown>[];
  ranchTasks: Record<string, unknown>[];
  cashCodes: StoredCashCode[];
  moderatorApplications: StoredModeratorApplication[];
  managementRanks: Record<string, unknown>[];
  planUpgradeReturns: Record<string, unknown>[];
  publicCms: Record<string, unknown>;
  updatedAtMs: number;
}

const PUBLIC_CMS_KEYS = new Set<string>([
  'brandName',
  'tagline',
  'tickerTitle',
  'tickerSubtitle',
  'heroTitle',
  'heroSubtitle',
  'heroButtonText',
  'heroStatusText',
  'projectedYieldLabel',
  'noticeTitle1',
  'noticeTitle2',
  'dailyCheckInBonus',
  'supportHotline',
  'supportChannel',
  'referralCode',
  'paymentCountdownSeconds',
  'paymentNoticeText',
  'withdrawalInstructions',
  'moderatorMinReferrals',
  'moderatorMinInviteBalance',
  'planCloseReturnPercent',
  'dailySpinVipOnly',
  'dailySpinMode',
  'dailySpinAllowDailyMode',
  'spinsPerPlanPurchase',
  'dailySpinCooldownHours',
  'dailySpinMinWin',
  'dailySpinMaxWin',
  'dailySpinRealPrizes',
  'dailySpinDisplayPrizes',
  'communityBannerEnabled',
  'communityBannerTitle',
  'communityBannerSubtitle',
  'whatsappGroupEnabled',
  'whatsappGroupUrl',
  'telegramGroupEnabled',
  'telegramGroupUrl',
  'dynamicBannerEnabled',
  'dynamicBannerText',
  'dynamicBannerStyle',
  'siteHeadingColor',
  'siteAccentColor',
  'siteBodyTextColor',
  'siteMutedTextColor',
  'dailyTaskTitle',
  'dailyTaskSubtitle',
  'jobBoardTitle',
  'jobBoardSubtitle',
]);

let appContent: StoredAppContent | null = null;

function sanitizePublicCms(input: unknown, prev?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(prev || {}) };
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (!PUBLIC_CMS_KEYS.has(k)) continue; // strictly exclude adminEmail / adminPasscode / unknown keys
    if (typeof v === 'string') out[k] = v.slice(0, 2000);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v)) out[k] = v.slice(0, 30).filter((item) => typeof item === 'number' && Number.isFinite(item));
  }
  return out;
}

function loadAppContent(): void {
  try {
    if (!fs.existsSync(APP_CONTENT_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(APP_CONTENT_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      appContent = {
        gateways: Array.isArray(raw.gateways) ? raw.gateways : [],
        tiers: Array.isArray(raw.tiers) ? raw.tiers : [],
        ranchTasks: Array.isArray(raw.ranchTasks) ? raw.ranchTasks : [],
        cashCodes: Array.isArray(raw.cashCodes) ? raw.cashCodes : [],
        moderatorApplications: Array.isArray(raw.moderatorApplications) ? raw.moderatorApplications : [],
        managementRanks: Array.isArray(raw.managementRanks) ? raw.managementRanks : [],
        planUpgradeReturns: Array.isArray(raw.planUpgradeReturns) ? raw.planUpgradeReturns : [],
        publicCms: sanitizePublicCms(raw.publicCms),
        updatedAtMs: Number(raw.updatedAtMs) || Date.now(),
      };
    }
  } catch {
    appContent = null;
  }
}

function saveAppContent(): void {
  if (!appContent) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${APP_CONTENT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(appContent, null, 2), 'utf8');
    fs.renameSync(tmp, APP_CONTENT_FILE);
  } catch (err) {
    console.error('[AppContent] Failed to save app-content.json:', err);
  }
}

interface ServerTierRule {
  id: string;
  name: string;
  minAmount: number;
  maxRounds: number;
  taskReward: number;
  durationDays?: number;
  closeReturnBonus?: number;
  enabled?: boolean;
  locked?: boolean;
}

const DEFAULT_SERVER_TIERS: ServerTierRule[] = [
  { id: 'intern', name: 'Intern · Starter Goat Care', minAmount: 0, maxRounds: 1, taskReward: 1.0, durationDays: 1, enabled: true, locked: false },
  { id: 'r1', name: 'R1 · Goat Cultivator Herd', minAmount: 150, maxRounds: 5, taskReward: 1.0, durationDays: 365, enabled: true, locked: false },
  { id: 'r2', name: 'R2 · Royal Dairy Herd', minAmount: 450, maxRounds: 10, taskReward: 1.5, durationDays: 365, enabled: true, locked: false },
  { id: 'r3', name: 'R3 · Royal Goat Estate', minAmount: 1350, maxRounds: 20, taskReward: 2.25, durationDays: 365, enabled: true, locked: false },
  { id: 'r4', name: 'R4 · Crowned Milk Estate', minAmount: 4480, maxRounds: 40, taskReward: 4.0, durationDays: 365, enabled: true, locked: true },
  { id: 'r5', name: 'R5 · Emerald Pasture Reserve', minAmount: 13440, maxRounds: 80, taskReward: 6.0, durationDays: 365, enabled: true, locked: true },
  { id: 'r6', name: 'R6 · Imperial Dairy Sanctuary', minAmount: 32400, maxRounds: 150, taskReward: 8.0, durationDays: 365, enabled: true, locked: true },
  { id: 'g1', name: 'Breeding G1: Boer Kid Rearing', minAmount: 450, maxRounds: 10, taskReward: 1.5, durationDays: 60, enabled: true, locked: true },
  { id: 'g2', name: 'Breeding G2: Royal Boer Flock', minAmount: 1350, maxRounds: 20, taskReward: 2.25, durationDays: 150, enabled: true, locked: true },
  { id: 'g3', name: 'Breeding G3: Imperial Goat Reserve', minAmount: 4480, maxRounds: 40, taskReward: 4.0, durationDays: 300, enabled: true, locked: true },
];

interface UserDailyProgress {
  dateKey: string;
  earned: number;
  roundsDone: number;
}

const userDailyProgressMap = new Map<string, UserDailyProgress>();

function getMalaysiaDateKeyServer(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const SERVER_WEEKDAY_MAP: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

function getMalaysiaDayIndexServer(date: Date = new Date()): number {
  try {
    const shortName = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kuala_Lumpur',
      weekday: 'short',
    })
      .format(date)
      .slice(0, 3)
      .toLowerCase();
    return SERVER_WEEKDAY_MAP[shortName] ?? date.getDay();
  } catch {
    return date.getDay();
  }
}

function getClosedDayServerState(now: Date = new Date()): {
  isClosedNow: boolean;
  incomeBlocked: boolean;
  withdrawBlocked: boolean;
  message: string;
} {
  const enabled = siteControls ? siteControls.closedDaysEnabled !== false : false;
  const days =
    siteControls && Array.isArray(siteControls.closedDaysOfWeek)
      ? siteControls.closedDaysOfWeek
      : [0, 6];
  const dayIndex = getMalaysiaDayIndexServer(now);
  const isScheduledClosed = enabled && days.includes(dayIndex);
  const isForcedClosed = Boolean(siteControls && siteControls.closedDaysForceNow);
  const isClosedNow = isForcedClosed || isScheduledClosed;
  const blockIncome = siteControls ? siteControls.closedDaysBlockIncome !== false : true;
  const blockWithdraw = siteControls ? siteControls.closedDaysBlockWithdraw !== false : true;
  const message =
    (siteControls?.closedDaysMessage || '').trim() ||
    'Closed Day active. Daily tasks, income, and withdrawals are temporarily paused.';
  return {
    isClosedNow,
    incomeBlocked: isClosedNow && blockIncome,
    withdrawBlocked: isClosedNow && blockWithdraw,
    message,
  };
}

function hasUserWithdrawnTodayServer(userId: string, todayKey: string = getMalaysiaDateKeyServer()): boolean {
  const targetLower = userId.toLowerCase();
  for (const r of requestsMap.values()) {
    if (r.type !== 'withdraw' || r.status === 'rejected') continue;
    if (String(r.userId || '').toLowerCase() !== targetLower) continue;
    if (r.dateKey) {
      if (r.dateKey === todayKey) return true;
      continue;
    }
    const match = /^REQ-(\d{12,})/.exec(r.id || '');
    if (match) {
      const ts = Number(match[1]);
      if (Number.isFinite(ts) && ts > 0) {
        try {
          const dk = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Kuala_Lumpur',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date(ts));
          if (dk === todayKey) return true;
        } catch {
          // ignore
        }
      }
    }
  }
  return false;
}

function getUserDailyProgress(userId: string): UserDailyProgress {
  const today = getMalaysiaDateKeyServer();
  let existing = userDailyProgressMap.get(userId);
  if (!existing) {
    const lower = userId.toLowerCase();
    for (const [k, v] of userDailyProgressMap.entries()) {
      if (k.toLowerCase() === lower) {
        existing = v;
        break;
      }
    }
  }
  if (!existing || existing.dateKey !== today) {
    return { dateKey: today, earned: 0, roundsDone: 0 };
  }
  return existing;
}

function serializeDailyProgressMap(): Record<string, UserDailyProgress> {
  const today = getMalaysiaDateKeyServer();
  const out: Record<string, UserDailyProgress> = {};
  for (const [uid, prog] of userDailyProgressMap.entries()) {
    if (prog && prog.dateKey === today) {
      out[uid] = prog;
    } else {
      userDailyProgressMap.delete(uid);
    }
  }
  return out;
}

function findServerTier(tierId: string | null | undefined): ServerTierRule | null {
  if (!tierId) return null;
  const list =
    appContent && Array.isArray(appContent.tiers) && appContent.tiers.length > 0
      ? (appContent.tiers as unknown as ServerTierRule[])
      : DEFAULT_SERVER_TIERS;
  const found = list.find((t) => t && t.id === tierId);
  if (found) return found;
  return DEFAULT_SERVER_TIERS.find((t) => t.id === tierId) || null;
}

loadOrders();
loadAdminSessions();
loadUsers();
loadUserSessions();
loadRequests();
loadSupportMessages();
loadSiteControls();
loadAppContent();
readAdminAuthStore();
sweepExpiredOrders();
const expiryInterval = setInterval(sweepExpiredOrders, 10_000);
expiryInterval.unref?.();

let sqlHydrated = false;
let sqlHydrationPromise: Promise<void> | null = null;

async function ensureSqlHydrated(): Promise<void> {
  if (!isSqlConfigured() || sqlHydrated) return;
  if (sqlHydrationPromise) {
    return sqlHydrationPromise;
  }

  sqlHydrationPromise = (async () => {
    const sqlData = await hydrateAllFromSql();
    const now = Date.now();
    let usersChanged = false;
    let requestsChanged = false;
    let ordersChanged = false;
    let supportChanged = false;

    // 1. Merge members (SQL <-> disk)
    const sqlMembersById = new Map<string, StoredUser>();
    for (const m of sqlData.members) {
      const asStored: StoredUser = {
        ...m,
        boundAccounts: Array.isArray(m.boundAccounts)
          ? (m.boundAccounts as StoredBoundAccount[])
          : [],
      };
      sqlMembersById.set(m.id, asStored);
      const existing = usersMap.get(m.id);
      if (!existing || (asStored.updatedAtMs || 0) >= (existing.updatedAtMs || 0)) {
        usersMap.set(m.id, asStored);
        usersChanged = true;
      }
    }
    for (const u of usersMap.values()) {
      const inSql = sqlMembersById.get(u.id);
      if (!inSql || (u.updatedAtMs || 0) > (inSql.updatedAtMs || 0)) {
        await upsertMemberSql(u);
      }
    }

    // 2. Merge requests (SQL <-> disk)
    const sqlReqsById = new Map<string, StoredRequestItem>();
    for (const r of sqlData.requests) {
      sqlReqsById.set(r.id, r);
      const existing = requestsMap.get(r.id);
      if (!existing || (existing.status === 'pending' && r.status !== 'pending')) {
        requestsMap.set(r.id, r);
        requestsChanged = true;
      }
    }
    for (const r of requestsMap.values()) {
      const inSql = sqlReqsById.get(r.id);
      if (!inSql || (inSql.status === 'pending' && r.status !== 'pending')) {
        await upsertRequestSql(r);
      }
    }

    // 3. Merge orders (SQL <-> disk)
    const sqlOrdersById = new Map<string, MerchantOrder>();
    for (const o of sqlData.orders) {
      const ord: MerchantOrder = {
        ...o,
        provider: ALLOWED_PROVIDERS.has(o.provider as GatewayProvider)
          ? (o.provider as GatewayProvider)
          : 'duitnow',
        status: o.status as OrderStatus,
      };
      sqlOrdersById.set(ord.orderId, ord);
      const existing = ordersMap.get(ord.orderId);
      if (!existing || (ord.updatedAt || 0) >= (existing.updatedAt || 0)) {
        ordersMap.set(ord.orderId, ord);
        ordersChanged = true;
      }
    }
    for (const o of ordersMap.values()) {
      const inSql = sqlOrdersById.get(o.orderId);
      if (!inSql || (o.updatedAt || 0) > (inSql.updatedAt || 0)) {
        await upsertOrderSql(o);
      }
    }

    // 4. Merge support messages (SQL <-> disk)
    const mergedMsgs = new Map<string, StoredSupportMessage>();
    const sqlMsgIds = new Set<string>();
    for (const s of sqlData.supportMessages) {
      sqlMsgIds.add(s.id);
      mergedMsgs.set(s.id, s);
    }
    for (const localMsg of supportMessagesList) {
      const fromSql = mergedMsgs.get(localMsg.id);
      if (fromSql) {
        fromSql.readByAdmin = fromSql.readByAdmin || localMsg.readByAdmin;
        fromSql.readByUser = fromSql.readByUser || localMsg.readByUser;
      } else {
        mergedMsgs.set(localMsg.id, localMsg);
        await upsertSupportMessageSql(localMsg);
        supportChanged = true;
      }
    }
    if (sqlData.supportMessages.length > 0 || supportChanged) {
      supportMessagesList = Array.from(mergedMsgs.values())
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0))
        .slice(-1500);
      supportChanged = true;
    }

    // 5. Merge KV store: site_controls, app_content, admin_auth, sessions
    const kvControls = sqlData.kv['site_controls'];
    if (kvControls && typeof kvControls === 'object') {
      const sqlControls = sanitizeSiteControls(kvControls as Record<string, unknown>, null);
      if (!siteControls || (sqlControls.updatedAtMs || 0) >= (siteControls.updatedAtMs || 0)) {
        siteControls = sqlControls;
        saveSiteControls();
      } else {
        await saveStoreKvSql('site_controls', siteControls);
      }
    } else if (siteControls) {
      await saveStoreKvSql('site_controls', siteControls);
    }

    const kvContent = sqlData.kv['app_content'];
    if (kvContent && typeof kvContent === 'object') {
      const raw = kvContent as Record<string, unknown>;
      const sqlContent: StoredAppContent = {
        gateways: Array.isArray(raw.gateways) ? raw.gateways : [],
        tiers: Array.isArray(raw.tiers) ? raw.tiers : [],
        ranchTasks: Array.isArray(raw.ranchTasks) ? raw.ranchTasks : [],
        cashCodes: Array.isArray(raw.cashCodes) ? (raw.cashCodes as StoredCashCode[]) : [],
        moderatorApplications: Array.isArray(raw.moderatorApplications)
          ? (raw.moderatorApplications as StoredModeratorApplication[])
          : [],
        managementRanks: Array.isArray(raw.managementRanks) ? raw.managementRanks : [],
        planUpgradeReturns: Array.isArray(raw.planUpgradeReturns) ? raw.planUpgradeReturns : [],
        publicCms: sanitizePublicCms(raw.publicCms),
        updatedAtMs: Number(raw.updatedAtMs) || Date.now(),
      };
      if (!appContent || (sqlContent.updatedAtMs || 0) >= (appContent.updatedAtMs || 0)) {
        appContent = sqlContent;
        saveAppContent();
      } else {
        await saveStoreKvSql('app_content', appContent);
      }
    } else if (appContent) {
      await saveStoreKvSql('app_content', appContent);
    }

    const kvAdminAuth = sqlData.kv['admin_auth'];
    if (
      kvAdminAuth &&
      typeof kvAdminAuth === 'object' &&
      typeof (kvAdminAuth as Partial<AdminAuthStore>).salt === 'string' &&
      typeof (kvAdminAuth as Partial<AdminAuthStore>).hash === 'string'
    ) {
      const parsedAuth = kvAdminAuth as AdminAuthStore & { updatedAt?: number };
      const localAuth = adminAuthCache as (AdminAuthStore & { updatedAt?: number }) | null;
      const sqlTs = Math.max(
        typeof parsedAuth.updatedAt === 'number' ? parsedAuth.updatedAt : 0,
        typeof parsedAuth.claimedAt === 'number' ? parsedAuth.claimedAt : 0
      );
      const localTs = localAuth
        ? Math.max(
            typeof localAuth.updatedAt === 'number' ? localAuth.updatedAt : 0,
            typeof localAuth.claimedAt === 'number' ? localAuth.claimedAt : 0
          )
        : 0;
      if (!localAuth || sqlTs >= localTs) {
        adminAuthCache = {
          salt: parsedAuth.salt,
          hash: parsedAuth.hash,
          claimedAt: typeof parsedAuth.claimedAt === 'number' ? parsedAuth.claimedAt : now,
          ...(typeof parsedAuth.updatedAt === 'number' ? { updatedAt: parsedAuth.updatedAt } : {}),
        };
        writeJsonAtomic(ADMIN_AUTH_FILE, adminAuthCache);
      } else {
        await saveStoreKvSql('admin_auth', localAuth);
      }
    } else if (adminAuthCache) {
      await saveStoreKvSql('admin_auth', adminAuthCache);
    }

    const kvAdminSessions = sqlData.kv['admin_sessions'];
    if (kvAdminSessions && typeof kvAdminSessions === 'object') {
      for (const [tokenHash, exp] of Object.entries(kvAdminSessions as Record<string, unknown>)) {
        if (typeof exp === 'number' && exp > now && /^[a-f0-9]{64}$/.test(tokenHash)) {
          const prevExp = adminSessions.get(tokenHash) || 0;
          if (exp > prevExp) adminSessions.set(tokenHash, exp);
        }
      }
    } else if (adminSessions.size > 0) {
      await saveStoreKvSql('admin_sessions', buildValidAdminSessionsRecord());
    }

    const kvUserSessions = sqlData.kv['user_sessions'];
    if (kvUserSessions && typeof kvUserSessions === 'object') {
      for (const [hash, entry] of Object.entries(
        kvUserSessions as Record<string, { userId?: string; expiresAt?: number }>
      )) {
        if (entry && typeof entry.userId === 'string' && typeof entry.expiresAt === 'number' && entry.expiresAt > now) {
          const prev = userSessions.get(hash);
          if (!prev || entry.expiresAt > prev.expiresAt) {
            userSessions.set(hash, { userId: entry.userId, expiresAt: entry.expiresAt });
          }
        }
      }
    } else if (userSessions.size > 0) {
      await saveStoreKvSql('user_sessions', buildValidUserSessionsRecord());
    }

    const kvDailyProgress = sqlData.kv['user_daily_progress'];
    if (kvDailyProgress && typeof kvDailyProgress === 'object') {
      const today = getMalaysiaDateKeyServer();
      for (const [uid, entry] of Object.entries(
        kvDailyProgress as Record<string, Partial<UserDailyProgress>>
      )) {
        if (entry && entry.dateKey === today) {
          userDailyProgressMap.set(uid, {
            dateKey: today,
            earned: Math.max(0, Number(entry.earned) || 0),
            roundsDone: Math.max(0, Math.floor(Number(entry.roundsDone) || 0)),
          });
        }
      }
    }

    if (usersChanged) saveUsers();
    if (requestsChanged) saveRequests();
    if (ordersChanged) saveOrders();
    if (supportChanged) saveSupportMessages();

    sqlHydrated = true;
  })().catch((err) => {
    sqlHydrationPromise = null;
    throw err;
  });

  return sqlHydrationPromise;
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', true);

  // Capture raw JSON body for HMAC webhook signature verification (keep 1.5mb cap on public routes;
  // allow up to 8mb exclusively for authenticated admin app-content uploads containing QR/plan images)
  const standardJsonParser = express.json({
    limit: '1.5mb',
    verify: (req, _res, buf) => {
      (req as RawBodyRequest).rawBody = buf.toString('utf8');
    },
  });
  const adminContentJsonParser = express.json({ limit: '8mb' });
  app.use((req, res, next) => {
    if (
      (req.method === 'PUT' && req.path === '/api/admin/app/content') ||
      (req.method === 'POST' && req.path === '/api/admin/users/import')
    ) {
      return adminContentJsonParser(req, res, next);
    }
    return standardJsonParser(req, res, next);
  });

  // Security headers & lazy Cloud SQL hydration on first API traffic
  app.use('/api', async (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    if (req.path === '/health' || req.path === '/payments/health') {
      // Never block health checks on Cloud SQL cold start; warm up in background
      void ensureSqlHydrated().catch((err) => {
        console.error('[SQL Warmup Error]', err);
      });
      next();
      return;
    }
    try {
      await ensureSqlHydrated();
    } catch (err) {
      console.error('[SQL Hydrate Error]', err);
      res.status(500).json({ ok: false, error: 'Database connection error. Please try again.' });
      return;
    }
    next();
  });

  // ---------------- Firebase Auth -> Cloud SQL Profile ----------------
  app.get('/api/sql/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const user = await getOrCreateUser(uid, req.user?.email ?? '');
      res.json({ ok: true, user });
    } catch (err) {
      console.error('[SQL /me Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again later.' });
    }
  });

  // ---------------- Health Check ----------------
  app.get('/api/payments/health', (_req, res) => {
    let hostedGatewayConfigured = false;
    try {
      const raw = (process.env.HOSTED_CHECKOUT_URL || '').trim();
      if (raw) {
        hostedGatewayConfigured = new URL(raw).protocol === 'https:';
      }
    } catch {
      hostedGatewayConfigured = false;
    }
    res.json({
      ok: true,
      mode: 'merchant-backend',
      provider: process.env.MERCHANT_PROVIDER || 'duitnow-merchant',
      webhookConfigured: Boolean((process.env.MERCHANT_WEBHOOK_SECRET || '').trim()),
      apiKeyConfigured: Boolean((process.env.MERCHANT_API_KEY || '').trim()),
      hostedGatewayConfigured,
      serverNow: Date.now(),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'rgf-backend',
      sqlConfigured: isSqlConfigured(),
      sqlHydrated,
      usersCount: usersMap.size,
      requestsCount: requestsMap.size,
      ordersCount: ordersMap.size,
      supportMessagesCount: supportMessagesList.length,
      appContentSaved: Boolean(appContent),
      adminClaimed: Boolean((process.env.ADMIN_PASSCODE || '').trim() || readAdminAuthStore()),
      serverNow: Date.now(),
    });
  });

  // ---------------- Safe Hosted Gateway Return Callback ----------------
  // Never trusts query-param payment status; redirects to SPA which verifies order on server.
  app.get('/api/payments/return', (req, res) => {
    const orderId = sanitizeText(req.query.orderId || req.query.order_id, 64);
    if (!ORDER_ID_REGEX.test(orderId)) {
      res.redirect(302, '/');
      return;
    }
    res.redirect(302, `/?payment_order=${encodeURIComponent(orderId)}`);
  });

  // ---------------- Admin Auth Status / Claim / Login ----------------
  app.get('/api/payments/admin/status', (req, res) => {
    const envConfigured = Boolean((process.env.ADMIN_PASSCODE || '').trim());
    const claimed = Boolean(readAdminAuthStore());
    res.json({
      ok: true,
      envConfigured,
      claimed: envConfigured || claimed,
      authenticated: isValidAdminSession(req),
      webhookConfigured: Boolean((process.env.MERCHANT_WEBHOOK_SECRET || '').trim()),
      provider: process.env.MERCHANT_PROVIDER || 'duitnow-merchant',
    });
  });

  // One-time first-run password setup (locked permanently once claimed or when ADMIN_PASSCODE env is set)
  app.post('/api/payments/admin/claim', async (req, res) => {
    try {
      if (!checkRateLimit('admin_claim', getClientIp(req), 10, 15 * 60_000)) {
        res.status(429).json({
          ok: false,
          error: 'Too many setup attempts. Please wait a few minutes and try again.',
        });
        return;
      }
      if ((process.env.ADMIN_PASSCODE || '').trim()) {
        res.status(409).json({
          ok: false,
          error: 'Admin passcode is managed by environment secret.',
        });
        return;
      }
      if (readAdminAuthStore()) {
        res.status(409).json({
          ok: false,
          error: 'Admin password already claimed. Please sign in.',
        });
        return;
      }

      const passcode = sanitizeText(req.body?.passcode, 128);
      if (passcode.length < 4) {
        res.status(400).json({
          ok: false,
          error: 'Please choose a passcode with at least 4 characters.',
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(passcode, salt);
      const authRecord: AdminAuthStore = {
        salt,
        hash,
        claimedAt: Date.now(),
      };
      adminAuthCache = authRecord;
      writeJsonAtomic(ADMIN_AUTH_FILE, authRecord);
      await saveStoreKvSql('admin_auth', authRecord);

      const token = createAdminSession(res);
      await saveAdminSessionsToSql();
      res.status(201).json({ ok: true, token });
    } catch (err) {
      console.error('[Admin Claim Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/payments/admin/session', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (!checkRateLimit('admin_login', ip, 15, 15 * 60_000)) {
        res.status(429).json({
          ok: false,
          error: 'Too many login attempts. Please wait a few minutes and try again.',
        });
        return;
      }
      const passcode = sanitizeText(req.body?.passcode, 128);
      if (!verifyAdminPassword(passcode)) {
        res.status(401).json({ ok: false, error: 'Invalid admin passcode.' });
        return;
      }
      clearRateLimit('admin_login', ip);
      const token = createAdminSession(res);
      await saveAdminSessionsToSql();
      res.json({ ok: true, token });
    } catch (err) {
      console.error('[Admin Session Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/payments/admin/change-password', requireAdminAuth, async (req, res) => {
    try {
      if ((process.env.ADMIN_PASSCODE || '').trim()) {
        res.status(409).json({
          ok: false,
          error: 'Server passcode is managed by environment secret (ADMIN_PASSCODE).',
        });
        return;
      }
      const currentPassword = sanitizeText(req.body?.currentPassword, 128);
      const newPassword = sanitizeText(req.body?.newPassword, 128);
      if (!verifyAdminPassword(currentPassword)) {
        res.status(401).json({ ok: false, error: 'Current server password is incorrect.' });
        return;
      }
      if (newPassword.length < 4) {
        res.status(400).json({ ok: false, error: 'New password must be at least 4 characters.' });
        return;
      }
      const now = Date.now();
      const prevClaimedAt = adminAuthCache?.claimedAt || now;
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(newPassword, salt);
      const authRecord: AdminAuthStore = {
        salt,
        hash,
        claimedAt: prevClaimedAt,
        updatedAt: now,
      };
      adminAuthCache = authRecord;
      writeJsonAtomic(ADMIN_AUTH_FILE, authRecord);
      await saveStoreKvSql('admin_auth', authRecord);
      // Revoke all previous sessions across other devices when password changes
      adminSessions.clear();
      const token = createAdminSession(res);
      await saveAdminSessionsToSql();
      res.json({ ok: true, token });
    } catch (err) {
      console.error('[Admin Change Password Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/payments/admin/logout', async (req, res) => {
    try {
      const bearer = extractBearerToken(req);
      const cookieTok = extractCookieToken(req);
      if (bearer) adminSessions.delete(hashSessionToken(bearer));
      if (cookieTok) adminSessions.delete(hashSessionToken(cookieTok));
      saveAdminSessions();
      await saveAdminSessionsToSql();
      clearAdminSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Logout Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Create Authoritative Merchant Order ----------------
  app.post('/api/payments/orders', async (req, res) => {
    try {
      if (!checkRateLimit('create_order', getClientIp(req), 30, 5 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many order requests. Please slow down.' });
        return;
      }
      sweepExpiredOrders();

      const orderId = sanitizeText(req.body?.orderId, 64);
      const userId = sanitizeText(req.body?.userId, 40);
      const rawAmount = Number(req.body?.amount);
      const gatewayId = sanitizeText(req.body?.gatewayId, 64);
      const gatewayName = sanitizeText(req.body?.gatewayName, 80);
      const providerRaw = sanitizeText(req.body?.provider, 20).toLowerCase() as GatewayProvider;
      const accountName = sanitizeText(req.body?.accountName, 100);
      const accountNumber = sanitizeText(req.body?.accountNumber, 64);
      const rawTtl = Number(req.body?.ttlSeconds);
      const ttlSeconds = Number.isFinite(rawTtl)
        ? Math.max(60, Math.min(3600, Math.round(rawTtl)))
        : 600;

      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      if (!USER_ID_REGEX.test(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid userId format.' });
        return;
      }
      if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 1_000_000) {
        res.status(400).json({ ok: false, error: 'Amount must be a positive number.' });
        return;
      }

      const existing = ordersMap.get(orderId);
      if (existing) {
        if (existing.userId.toLowerCase() !== userId.toLowerCase()) {
          res.status(409).json({ ok: false, error: 'Order ID already exists.' });
          return;
        }
        res.json({ ok: true, order: publicOrder(existing, false), serverNow: Date.now() });
        return;
      }

      pruneOrdersMap();
      const now = Date.now();
      const order: MerchantOrder = {
        orderId,
        requestId: `REQ-${now}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        userId,
        amount: Number(rawAmount.toFixed(2)),
        gatewayId: gatewayId || 'gw-default',
        gatewayName: gatewayName || 'DuitNow QR',
        provider: ALLOWED_PROVIDERS.has(providerRaw) ? providerRaw : 'duitnow',
        accountName: accountName || 'Merchant',
        accountNumber: accountNumber || '-',
        status: 'created',
        reference: `MERCH-${orderId}`,
        createdAt: now,
        expiresAt: now + ttlSeconds * 1000,
        updatedAt: now,
        credited: false,
      };

      ordersMap.set(orderId, order);
      await upsertOrderSql(order);
      saveOrders();
      res.status(201).json({ ok: true, order: publicOrder(order, false), serverNow: now });
    } catch (err) {
      console.error('[Create Order Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Read Single Order Status ----------------
  app.get('/api/payments/orders/:orderId', (req, res) => {
    sweepExpiredOrders();
    const orderId = sanitizeText(req.params.orderId, 64);
    if (!ORDER_ID_REGEX.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
      return;
    }
    const order = ordersMap.get(orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }
    res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
  });

  // ---------------- List Orders (User-Scoped or Admin-Authenticated) ----------------
  app.get('/api/payments/orders', (req, res) => {
    sweepExpiredOrders();
    const isAdmin = isValidAdminSession(req);
    const requestedUserId = sanitizeText(req.query.userId, 40);

    if (!isAdmin && !USER_ID_REGEX.test(requestedUserId)) {
      res.status(401).json({ ok: false, error: 'Admin auth or valid userId is required.' });
      return;
    }

    const requestedLower = requestedUserId.toLowerCase();
    const list = Array.from(ordersMap.values())
      .filter((order) => (isAdmin ? true : order.userId.toLowerCase() === requestedLower))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, isAdmin ? 200 : 50)
      .map((order) => publicOrder(order, isAdmin));

    res.json({ ok: true, orders: list, serverNow: Date.now() });
  });

  // ---------------- Real-Time SSE Stream for Checkout ----------------
  app.get('/api/payments/orders/:orderId/stream', (req, res) => {
    sweepExpiredOrders();
    const orderId = sanitizeText(req.params.orderId, 64);
    if (!ORDER_ID_REGEX.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
      return;
    }
    const order = ordersMap.get(orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found.' });
      return;
    }

    let subs = orderStreams.get(orderId);
    if ((subs && subs.size >= MAX_STREAMS_PER_ORDER) || totalActiveStreams() >= MAX_TOTAL_STREAMS) {
      res.status(429).json({ ok: false, error: 'Too many live listeners open.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (!subs) {
      subs = new Set();
      orderStreams.set(orderId, subs);
    }
    subs.add(res);

    // Send immediate authoritative snapshot
    res.write(
      `data: ${JSON.stringify({
        type: 'order_snapshot',
        order: publicOrder(order, false),
        serverNow: Date.now(),
      })}\n\n`
    );

    const ping = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        clearInterval(ping);
      }
    }, 15_000);

    req.on('close', () => {
      clearInterval(ping);
      subs?.delete(res);
      if (subs && subs.size === 0) {
        orderStreams.delete(orderId);
      }
    });
  });

  // ---------------- User Claims Payment ("I Have Paid" -> ALWAYS Pending!) ----------------
  app.post('/api/payments/orders/:orderId/claim', async (req, res) => {
    try {
      if (!checkRateLimit('claim_order', getClientIp(req), 30, 5 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
        return;
      }
      sweepExpiredOrders();
      const orderId = sanitizeText(req.params.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      const claimedBy = sanitizeText(req.body?.userId, 40);
      if (claimedBy && claimedBy.toLowerCase() !== order.userId.toLowerCase()) {
        res.status(403).json({ ok: false, error: 'Order belongs to another member.' });
        return;
      }

      if (order.status === 'paid') {
        res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
        return;
      }
      if (order.status === 'expired' || order.status === 'cancelled' || order.status === 'rejected') {
        res.status(409).json({
          ok: false,
          error: `Order is already ${order.status}. Please create a new deposit order.`,
          order: publicOrder(order, false),
        });
        return;
      }

      const refInput = sanitizeText(req.body?.reference, 80);
      if (refInput.length >= 3) {
        order.reference = refInput;
      }
      if (isValidReceiptImage(req.body?.receiptImage)) {
        order.receiptImage = req.body.receiptImage;
      }

      order.status = 'pending';
      order.updatedAt = Date.now();
      await upsertOrderSql(order);
      saveOrders();
      emitOrderUpdate(order);

      res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
    } catch (err) {
      console.error('[Claim Order Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- User Cancels Unpaid Order ----------------
  app.post('/api/payments/orders/:orderId/cancel', async (req, res) => {
    try {
      sweepExpiredOrders();
      const orderId = sanitizeText(req.params.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      const actor = sanitizeText(req.body?.userId, 40);
      if (actor && actor.toLowerCase() !== order.userId.toLowerCase()) {
        res.status(403).json({ ok: false, error: 'Order belongs to another member.' });
        return;
      }
      if (order.status === 'created') {
        order.status = 'cancelled';
        order.updatedAt = Date.now();
        await upsertOrderSql(order);
        saveOrders();
        emitOrderUpdate(order);
      }
      res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
    } catch (err) {
      console.error('[Cancel Order Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Acknowledge Wallet Credit (Prevents Double-Credit) ----------------
  app.post('/api/payments/orders/:orderId/ack-credit', async (req, res) => {
    try {
      const orderId = sanitizeText(req.params.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      const actor = sanitizeText(req.body?.userId, 40);
      if (actor && actor.toLowerCase() !== order.userId.toLowerCase()) {
        res.status(403).json({ ok: false, error: 'Order belongs to another member.' });
        return;
      }
      if (order.status !== 'paid') {
        res.status(409).json({ ok: false, error: 'Order is not paid yet.' });
        return;
      }
      if (!order.userWalletCreditedAt) {
        order.userWalletCreditedAt = Date.now();
        order.updatedAt = Date.now();
        await upsertOrderSql(order);
        saveOrders();
      }
      res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
    } catch (err) {
      console.error('[Ack Credit Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Admin Approve / Reject (Authoritative Server Transition) ----------------
  app.post('/api/payments/admin/orders/:orderId/approve', requireAdminAuth, async (req, res) => {
    try {
      sweepExpiredOrders();
      const orderId = sanitizeText(req.params.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      let alreadyApprovedReq = false;
      for (const r of requestsMap.values()) {
        if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'approved') {
          alreadyApprovedReq = true;
          break;
        }
      }

      if (order.status === 'paid' && (order.credited || alreadyApprovedReq)) {
        const existingOwner = findUserById(order.userId);
        res.json({
          ok: true,
          alreadyPaid: true,
          order: publicOrder(order, true),
          user: existingOwner ? publicUser(existingOwner) : undefined,
        });
        return;
      }
      if (order.status === 'rejected' || order.status === 'cancelled') {
        res.status(409).json({
          ok: false,
          error: `Cannot approve order in ${order.status} status.`,
        });
        return;
      }

      const now = Date.now();
      const wasCredited = Boolean(order.credited || alreadyApprovedReq);
      order.status = 'paid';
      order.credited = true;
      order.paidAt = order.paidAt || now;
      order.updatedAt = now;
      order.approvalSource = 'admin';
      // Synchronously sync any matching pending deposit request before awaiting so concurrent /resolve cannot double-credit
      let matchedReq: StoredRequestItem | null = null;
      for (const r of requestsMap.values()) {
        if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'pending') {
          r.status = 'approved';
          matchedReq = r;
          break;
        }
      }
      const creditAmount = matchedReq ? matchedReq.amount : order.amount;
      let updatedOwner: StoredUser | null = findUserById(matchedReq?.userId || order.userId) || null;
      if (!wasCredited && creditAmount > 0) {
        updatedOwner = await ensureAndCreditUserWallet(
          matchedReq?.userId || order.userId,
          creditAmount
        );
      }
      await upsertOrderSql(order);
      saveOrders();
      if (matchedReq) {
        await upsertRequestSql(matchedReq);
        saveRequests();
      }
      emitOrderUpdate(order);

      res.json({
        ok: true,
        order: publicOrder(order, true),
        user: updatedOwner ? publicUser(updatedOwner) : undefined,
        request: matchedReq || undefined,
        serverNow: now,
      });
    } catch (err) {
      console.error('[Approve Order Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/payments/admin/orders/:orderId/reject', requireAdminAuth, async (req, res) => {
    try {
      sweepExpiredOrders();
      const orderId = sanitizeText(req.params.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }
      if (order.status === 'paid') {
        res.status(409).json({ ok: false, error: 'Paid order cannot be rejected.' });
        return;
      }

      order.status = 'rejected';
      order.updatedAt = Date.now();
      let matchedReq: StoredRequestItem | null = null;
      for (const r of requestsMap.values()) {
        if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'pending') {
          r.status = 'rejected';
          matchedReq = r;
          break;
        }
      }
      await upsertOrderSql(order);
      saveOrders();
      if (matchedReq) {
        await upsertRequestSql(matchedReq);
        saveRequests();
      }
      emitOrderUpdate(order);

      res.json({ ok: true, order: publicOrder(order, true), serverNow: Date.now() });
    } catch (err) {
      console.error('[Reject Order Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Real Merchant Gateway Webhook (HMAC-SHA256 Verified) ----------------
  app.post('/api/payments/webhook', async (req, res) => {
    try {
      if (!(process.env.MERCHANT_WEBHOOK_SECRET || '').trim()) {
        res.status(503).json({
          ok: false,
          error: 'MERCHANT_WEBHOOK_SECRET is not configured on the server.',
        });
        return;
      }

      const rawBody = (req as RawBodyRequest).rawBody || '';
      const signature = String(req.headers['x-merchant-signature'] || '');
      if (!verifyWebhookSignature(rawBody, signature)) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }

      const orderId = sanitizeText(req.body?.orderId, 64);
      if (!ORDER_ID_REGEX.test(orderId)) {
        res.status(400).json({ ok: false, error: 'Invalid orderId format.' });
        return;
      }
      const statusRaw = sanitizeText(req.body?.status, 24).toLowerCase();
      const paidAmount = Number(req.body?.amount);
      const providerRef = sanitizeText(req.body?.providerRef, 80);

      const order = ordersMap.get(orderId);
      if (!order) {
        res.status(404).json({ ok: false, error: 'Order not found.' });
        return;
      }

      if (order.status === 'paid' && order.credited) {
        res.json({ ok: true, idempotent: true, orderId });
        return;
      }

      if (statusRaw === 'paid' || statusRaw === 'success' || statusRaw === 'completed') {
        if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - order.amount) >= 0.01) {
          res.status(400).json({ ok: false, error: 'Paid amount mismatch.' });
          return;
        }
        const now = Date.now();
        let alreadyApprovedReq = false;
        for (const r of requestsMap.values()) {
          if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'approved') {
            alreadyApprovedReq = true;
            break;
          }
        }
        const wasCredited = Boolean(order.credited || alreadyApprovedReq);
        order.status = 'paid';
        order.credited = true;
        order.paidAt = order.paidAt || now;
        order.updatedAt = now;
        order.approvalSource = 'webhook';
        if (providerRef) order.providerRef = providerRef;
        let matchedReq: StoredRequestItem | null = null;
        for (const r of requestsMap.values()) {
          if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'pending') {
            r.status = 'approved';
            matchedReq = r;
            break;
          }
        }
        if (!wasCredited) {
          await ensureAndCreditUserWallet(
            matchedReq?.userId || order.userId,
            matchedReq ? matchedReq.amount : order.amount
          );
        }
        await upsertOrderSql(order);
        saveOrders();
        if (matchedReq) {
          await upsertRequestSql(matchedReq);
          saveRequests();
        }
        emitOrderUpdate(order);
        res.json({ ok: true, orderId, status: 'paid' });
        return;
      }

      if (statusRaw === 'failed' || statusRaw === 'rejected' || statusRaw === 'expired') {
        order.status = statusRaw === 'expired' ? 'expired' : 'rejected';
        order.updatedAt = Date.now();
        if (providerRef) order.providerRef = providerRef;
        let matchedReq: StoredRequestItem | null = null;
        for (const r of requestsMap.values()) {
          if (r.orderId === order.orderId && r.type === 'deposit' && r.status === 'pending') {
            r.status = 'rejected';
            matchedReq = r;
            break;
          }
        }
        await upsertOrderSql(order);
        saveOrders();
        if (matchedReq) {
          await upsertRequestSql(matchedReq);
          saveRequests();
        }
        emitOrderUpdate(order);
        res.json({ ok: true, orderId, status: order.status });
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported webhook status.' });
    } catch (err) {
      console.error('[Webhook Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Persistent User Registration / Login / Sync Routes ----------------
  app.post('/api/users/register', async (req, res) => {
    try {
      if (!checkRateLimit('user_register', getClientIp(req), 60, 10 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many registrations. Please wait a moment.' });
        return;
      }
      if (siteControls && siteControls.allowRegistrations === false) {
        res.status(403).json({
          ok: false,
          error: 'New member registrations are temporarily paused by Admin. Please check back shortly.',
        });
        return;
      }
      const id = sanitizeText(req.body?.id, 40);
      const fullName = sanitizeText(req.body?.fullName, 120);
      const rawPhone = sanitizeText(req.body?.phone, 40);
      const phone = rawPhone || '+60';
      const email = sanitizeText(req.body?.email, 160);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const fundPassword = sanitizeText(req.body?.fundPassword, 64);
      const referralCode = sanitizeText(req.body?.referralCode, 64);
      const avatarLogo = sanitizeText(req.body?.avatarLogo, 512);
      const createdAt =
        sanitizeText(req.body?.createdAt, 64) ||
        new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      if (!USER_ID_REGEX.test(id)) {
        res.status(400).json({ ok: false, error: 'Invalid Member ID format. Tap New ID to refresh.' });
        return;
      }
      if (fullName.length < 2) {
        res.status(400).json({ ok: false, error: 'Please enter your full name (min 2 characters).' });
        return;
      }
      const phoneDigitCount = phone.replace(/[^0-9]/g, '').length;
      if (phoneDigitCount < 6 && !email) {
        res.status(400).json({ ok: false, error: 'Please enter a valid phone number or email address.' });
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ ok: false, error: 'Please enter a valid email address (or leave it empty).' });
        return;
      }
      if (password.length < 4 || password.length > 128) {
        res.status(400).json({ ok: false, error: 'Password must be between 4 and 128 characters.' });
        return;
      }

      const emailLower = email.toLowerCase();
      for (const u of usersMap.values()) {
        if (u.id.toLowerCase() === id.toLowerCase()) {
          res.status(409).json({
            ok: false,
            code: 'ID_EXISTS',
            error: 'Member ID is already registered. Tap New ID or Sign In.',
          });
          return;
        }
        if (emailLower && u.email && u.email.toLowerCase() === emailLower) {
          res.status(409).json({
            ok: false,
            code: 'EMAIL_EXISTS',
            error: 'This email is already registered. Please Sign In or leave Email empty.',
          });
          return;
        }
        if (phoneDigitCount >= 8 && u.phone && phoneNumbersMatch(u.phone, phone)) {
          res.status(409).json({
            ok: false,
            code: 'PHONE_EXISTS',
            error: 'This phone number is already registered. Please Sign In.',
          });
          return;
        }
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(password, salt);
      const now = Date.now();
      const stored: StoredUser = {
        id,
        fullName,
        email,
        phone,
        walletBalance: 0,
        totalEarnings: 0,
        activePlanId: null,
        status: 'active',
        createdAt,
        registeredAtMs: now,
        updatedAtMs: now,
        passwordSalt: salt,
        passwordHash: hash,
        fundPassword,
        avatarLogo,
        referralCode,
        boundAccounts: [],
        spinCredits: 0,
        totalSpinsUsed: 0,
        paidSpinPlanIdsClaimed: [],
        freeTaskUsed: false,
      };

      await upsertMemberSql(stored);
      usersMap.set(id, stored);
      saveUsers();
      const token = createUserSession(res, id);
      await saveUserSessionsToSql();
      res.status(201).json({ ok: true, user: publicUser(stored), token });
    } catch (err) {
      console.error('[RGF Register Error]', err);
      res.status(500).json({ ok: false, error: 'Server could not create your account right now. Please try again.' });
    }
  });

  // Add-only, cookie-free automatic migration for returning users who have legacy accounts
  // saved only in their phone's localStorage. Never overwrites existing users or trusts balances.
  app.post('/api/users/migrate-legacy', async (req, res) => {
    try {
      if (!checkRateLimit('legacy_migrate', getClientIp(req), 20, 10 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many migration requests. Please try later.' });
        return;
      }
      const rawUsers = Array.isArray(req.body?.users) ? req.body.users : [];
      const rawRequests = Array.isArray(req.body?.requests) ? req.body.requests : [];

      let importedUsers = 0;
      let importedRequests = 0;
      const savedIds: string[] = [];
      const now = Date.now();
      const capturedAt = new Date(now).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const existingEmails = new Set<string>();
      for (const existing of usersMap.values()) {
        if (existing.email) existingEmails.add(existing.email.toLowerCase());
      }

      for (const item of rawUsers.slice(0, 150)) {
        const id = sanitizeText(item?.id, 40);
        if (!USER_ID_REGEX.test(id)) continue;

        const fullName = sanitizeText(item?.fullName, 120) || 'Member';
        const email = sanitizeText(item?.email, 160);
        const phone = sanitizeText(item?.phone, 40) || '+60';
        const emailLower = email.toLowerCase();

        // Skip untouched default placeholder record
        if (id === 'RGF-5647' && fullName === 'Royal Member' && !email && phone === '+60') {
          continue;
        }
        if (usersMap.has(id)) {
          savedIds.push(id);
          continue;
        }
        if (emailLower && existingEmails.has(emailLower)) continue;

        const rawPass =
          typeof item?.loginPassword === 'string' &&
          item.loginPassword.length >= 4 &&
          item.loginPassword.length <= 128
            ? item.loginPassword
            : '123456';
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = hashPasswordScrypt(rawPass, salt);

        const claimedBalance = Math.max(0, Math.min(1_000_000, Number(item?.walletBalance) || 0));
        const claimedEarnings = Math.max(0, Math.min(1_000_000, Number(item?.totalEarnings) || 0));
        const claimedPlanId = sanitizeText(item?.activePlanId, 64) || null;
        const hasLegacyValues = claimedBalance > 0 || claimedEarnings > 0 || Boolean(claimedPlanId);

        const boundAccounts: StoredBoundAccount[] = Array.isArray(item?.boundAccounts)
          ? item.boundAccounts.slice(0, 10).map((b: Partial<StoredBoundAccount>) => ({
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
            }))
          : [];

        const stored: StoredUser = {
          id,
          fullName,
          email,
          phone,
          // Never trust client-supplied balances on unauthenticated endpoints; Admin verifies snapshot
          walletBalance: 0,
          totalEarnings: 0,
          activePlanId: null,
          status: 'active',
          createdAt: sanitizeText(item?.createdAt, 64) || 'Phone Auto-Saved',
          registeredAtMs: now,
          updatedAtMs: now,
          passwordSalt: salt,
          passwordHash: hash,
          fundPassword: sanitizeText(item?.fundPassword, 64),
          avatarLogo: sanitizeText(item?.avatarLogo, 512),
          referralCode: sanitizeText(item?.referralCode, 64),
          boundAccounts,
          spinCredits: 0,
          totalSpinsUsed: 0,
          paidSpinPlanIdsClaimed: [],
          freeTaskUsed: Boolean(item?.freeTaskUsed),
          realName: sanitizeText(item?.realName, 120) || undefined,
          realNameVerified: Boolean(item?.realNameVerified),
          legacySnapshot: hasLegacyValues
            ? {
                walletBalance: Number(claimedBalance.toFixed(2)),
                totalEarnings: Number(claimedEarnings.toFixed(2)),
                activePlanId: claimedPlanId,
                capturedAt,
              }
            : undefined,
        };

        await upsertMemberSql(stored);
        usersMap.set(id, stored);
        if (emailLower) existingEmails.add(emailLower);
        importedUsers += 1;
        savedIds.push(id);
      }

      for (const r of rawRequests.slice(0, 200)) {
        const id = sanitizeText(r?.id, 80);
        const userId = sanitizeText(r?.userId, 40);
        const amount = Number(r?.amount);
        if (!ORDER_ID_REGEX.test(id) || !USER_ID_REGEX.test(userId) || requestsMap.has(id)) continue;
        if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) continue;
        if (r?.status && r.status !== 'pending') continue;
        const reqItem: StoredRequestItem = {
          id,
          orderId: sanitizeText(r?.orderId, 80) || undefined,
          userId,
          type: r?.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Number(amount.toFixed(2)),
          method: sanitizeText(r?.method, 100) || 'DuitNow QR',
          status: 'pending',
          date: sanitizeText(r?.date, 64),
          dateKey: sanitizeText(r?.dateKey, 20) || undefined,
          reference: sanitizeText(r?.reference, 200) || undefined,
          receiptImage: isValidReceiptImage(r?.receiptImage) ? r.receiptImage : undefined,
          createdAtMs: now,
        };
        await upsertRequestSql(reqItem);
        requestsMap.set(id, reqItem);
        importedRequests += 1;
      }

      if (importedUsers > 0) saveUsers();
      if (importedRequests > 0) saveRequests();

      res.json({ ok: true, importedUsers, importedRequests, userIds: savedIds });
    } catch (err) {
      console.error('[Legacy Migrate Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/users/login', async (req, res) => {
    try {
      const ip = getClientIp(req);
      if (!checkRateLimit('user_login', ip, 80, 10 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a minute.' });
        return;
      }
      const rawIdentifier = sanitizeText(req.body?.identifier, 160);
      const identifier = rawIdentifier.toLowerCase();
      const identifierNormalizedId = normalizeMemberIdInput(rawIdentifier);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!identifier || !password) {
        res.status(400).json({ ok: false, error: 'Member ID / Phone / Email and password required.' });
        return;
      }

      let found: StoredUser | null = null;
      for (const u of usersMap.values()) {
        if (
          u.id.toLowerCase() === identifier ||
          u.id.toLowerCase() === identifierNormalizedId ||
          (u.email && u.email.toLowerCase() === identifier) ||
          (u.phone && phoneNumbersMatch(u.phone, rawIdentifier))
        ) {
          found = u;
          break;
        }
      }

      if (!found) {
        res.status(404).json({ ok: false, error: 'Account not found on server.' });
        return;
      }
      if (!verifyUserPassword(found, password)) {
        res.status(401).json({ ok: false, error: 'Incorrect password. Please try again.' });
        return;
      }
      if (found.status === 'banned') {
        res.status(403).json({ ok: false, error: found.banReason || 'Account restricted. Please contact Live Support.' });
        return;
      }

      clearRateLimit('user_login', ip);
      const token = createUserSession(res, found.id);
      await saveUserSessionsToSql();
      const foundLower = found.id.toLowerCase();
      const myRequests = Array.from(requestsMap.values())
        .filter((r) => r.userId.toLowerCase() === foundLower)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        .slice(0, 50);
      res.json({
        ok: true,
        user: publicUser(found),
        requests: myRequests,
        dailyProgress: getUserDailyProgress(found.id),
        token,
      });
    } catch (err) {
      console.error('[RGF Login Error]', err);
      res.status(500).json({ ok: false, error: 'Server error during sign in. Please try again.' });
    }
  });

  app.post('/api/users/change-password', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in again to change your password.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!verifyUserPassword(u, currentPassword)) {
        res.status(401).json({ ok: false, error: 'Current login password is incorrect.' });
        return;
      }
      if (newPassword.length < 4 || newPassword.length > 128) {
        res.status(400).json({ ok: false, error: 'New password must be between 4 and 128 characters.' });
        return;
      }
      const salt = crypto.randomBytes(16).toString('hex');
      u.passwordSalt = salt;
      u.passwordHash = hashPasswordScrypt(newPassword, salt);
      u.updatedAtMs = Date.now();
      await upsertMemberSql(u);
      saveUsers();
      res.json({ ok: true });
    } catch (err) {
      console.error('[Change Password Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Public read-only feature controls & rules (never exposes adminEmail/adminPasscode)
  app.get('/api/site/controls', (_req, res) => {
    res.json({ ok: true, controls: siteControls });
  });

  app.put('/api/admin/site/controls', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      siteControls = sanitizeSiteControls(body, siteControls);
      await saveStoreKvSql('site_controls', siteControls);
      saveSiteControls();
      res.json({ ok: true, controls: siteControls });
    } catch (err) {
      console.error('[Site Controls Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative live profile + requests sync for signed-in member phones
  app.get('/api/users/me', (req, res) => {
    const sessionUserId = extractUserSessionUserId(req);
    if (!sessionUserId) {
      res.status(401).json({ ok: false, error: 'User session required.' });
      return;
    }
    const u = findUserById(sessionUserId);
    if (!u) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    const myRequests = Array.from(requestsMap.values())
      .filter((r) => r.userId.toLowerCase() === u.id.toLowerCase())
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, 50);
    res.json({
      ok: true,
      user: publicUser(u),
      requests: myRequests,
      dailyProgress: getUserDailyProgress(u.id),
      serverNow: Date.now(),
    });
  });

  app.post('/api/users/sync', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'User session required.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User not found.' });
        return;
      }

      // Only allow syncing safe member-owned fields (never status/ban/balance forgery)
      if (typeof req.body?.fullName === 'string') {
        const n = sanitizeText(req.body.fullName, 120);
        if (n.length >= 2) u.fullName = n;
      }
      if (typeof req.body?.email === 'string') {
        u.email = sanitizeText(req.body.email, 160);
      }
      if (typeof req.body?.phone === 'string') {
        u.phone = sanitizeText(req.body.phone, 40);
      }
      if (typeof req.body?.fundPassword === 'string') {
        u.fundPassword = sanitizeText(req.body.fundPassword, 64);
      }
      if (typeof req.body?.avatarLogo === 'string') {
        u.avatarLogo = sanitizeText(req.body.avatarLogo, 512);
      }
      if (typeof req.body?.referralCode === 'string') {
        u.referralCode = sanitizeText(req.body.referralCode, 64);
      }
      if (typeof req.body?.realName === 'string') {
        u.realName = sanitizeText(req.body.realName, 120);
      }
      if (typeof req.body?.realNameVerified === 'boolean') {
        u.realNameVerified = req.body.realNameVerified;
      }
      if (typeof req.body?.freeTaskUsed === 'boolean' && req.body.freeTaskUsed) {
        u.freeTaskUsed = true;
      }
      if (Array.isArray(req.body?.boundAccounts)) {
        u.boundAccounts = req.body.boundAccounts.slice(0, 10).map((b: Partial<StoredBoundAccount>) => ({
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
      u.updatedAtMs = Date.now();
      await upsertMemberSql(u);
      saveUsers();
      res.json({ ok: true, user: publicUser(u) });
    } catch (err) {
      console.error('[User Sync Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/users/requests', async (req, res) => {
    try {
      if (!checkRateLimit('save_request', getClientIp(req), 40, 5 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many requests.' });
        return;
      }
      const id = sanitizeText(req.body?.id, 80);
      const userId = sanitizeText(req.body?.userId, 40);
      const type = req.body?.type === 'withdraw' ? 'withdraw' : 'deposit';
      const amount = Number(req.body?.amount);
      if (!ORDER_ID_REGEX.test(id) || !USER_ID_REGEX.test(userId) || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
        res.status(400).json({ ok: false, error: 'Invalid request payload.' });
        return;
      }
      const existing = requestsMap.get(id);
      if (existing) {
        const owner = findUserById(existing.userId);
        res.json({ ok: true, request: existing, walletBalance: owner?.walletBalance });
        return;
      }

      const cleanAmount = Number(amount.toFixed(2));
      const matchedOwner = findUserById(userId);
      const canonicalUserId = matchedOwner ? matchedOwner.id : userId;
      if (type === 'deposit' && siteControls && siteControls.allowDeposits === false) {
        res.status(403).json({
          ok: false,
          error: 'Deposits are temporarily paused by Admin. Please check back soon.',
        });
        return;
      }
      const minDeposit = siteControls ? Math.max(1, Number(siteControls.minDeposit) || 100) : 100;
      if (type === 'deposit' && cleanAmount + 0.001 < minDeposit) {
        res.status(400).json({
          ok: false,
          error: `Minimum deposit is RM ${minDeposit.toFixed(2)}.`,
        });
        return;
      }
      if (type === 'deposit' && matchedOwner && matchedOwner.status === 'banned') {
        res.status(403).json({
          ok: false,
          error: matchedOwner.banReason || 'Account restricted. Please contact Live Support.',
        });
        return;
      }
      let updatedWalletBalance: number | undefined;
      const todayKey = getMalaysiaDateKeyServer();
      if (type === 'withdraw') {
        if (siteControls && siteControls.allowWithdrawals === false) {
          res.status(403).json({
            ok: false,
            error: 'Withdrawals are temporarily paused by Admin.',
          });
          return;
        }
        const closedState = getClosedDayServerState();
        if (closedState.withdrawBlocked) {
          res.status(403).json({
            ok: false,
            error: closedState.message,
          });
          return;
        }
        const minWithdraw = siteControls ? Math.max(1, Number(siteControls.minWithdraw) || 10) : 10;
        if (cleanAmount + 0.001 < minWithdraw) {
          res.status(400).json({
            ok: false,
            error: `Minimum withdrawal is RM ${minWithdraw.toFixed(2)}.`,
          });
          return;
        }
        const sessionUserId = extractUserSessionUserId(req);
        if (!sessionUserId) {
          res.status(401).json({ ok: false, error: 'Please sign in again before submitting a withdrawal.' });
          return;
        }
        if (sessionUserId.toLowerCase() !== canonicalUserId.toLowerCase()) {
          res.status(403).json({ ok: false, error: 'Withdrawal request must match your signed-in account.' });
          return;
        }
        const owner = findUserById(sessionUserId);
        if (!owner) {
          res.status(404).json({ ok: false, error: 'User account not found.' });
          return;
        }
        if (owner.status === 'banned') {
          res.status(403).json({
            ok: false,
            error: owner.banReason || 'Account restricted. Please contact Live Support.',
          });
          return;
        }
        if (hasUserWithdrawnTodayServer(owner.id, todayKey)) {
          res.status(409).json({
            ok: false,
            error: 'Daily limit reached: You can only withdraw once per day (MYT).',
          });
          return;
        }
        if (owner.walletBalance + 0.001 < cleanAmount) {
          res.status(400).json({ ok: false, error: 'Insufficient wallet balance for withdrawal.' });
          return;
        }
        owner.walletBalance = Math.max(0, Number((owner.walletBalance - cleanAmount).toFixed(2)));
        owner.updatedAtMs = Date.now();
        updatedWalletBalance = owner.walletBalance;
        await upsertMemberSql(owner);
        saveUsers();
      }

      const item: StoredRequestItem = {
        id,
        orderId: sanitizeText(req.body?.orderId, 80) || undefined,
        userId: canonicalUserId,
        type,
        amount: cleanAmount,
        method: sanitizeText(req.body?.method, 100) || 'DuitNow QR',
        status: 'pending',
        date: sanitizeText(req.body?.date, 64),
        dateKey: sanitizeText(req.body?.dateKey, 20) || todayKey,
        reference: sanitizeText(req.body?.reference, 200) || undefined,
        receiptImage: isValidReceiptImage(req.body?.receiptImage) ? req.body.receiptImage : undefined,
        createdAtMs: Date.now(),
      };
      await upsertRequestSql(item);
      requestsMap.set(id, item);
      saveRequests();
      res.status(201).json({ ok: true, request: item, walletBalance: updatedWalletBalance });
    } catch (err) {
      console.error('[Create Request Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative plan activation / upgrade persisted straight to Cloud SQL
  app.post('/api/users/plan/activate', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in to activate a plan.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      if (u.status === 'banned') {
        res.status(403).json({ ok: false, error: u.banReason || 'Account restricted. Please contact Live Support.' });
        return;
      }
      const tierId = sanitizeText(req.body?.tierId, 64);
      const tier = findServerTier(tierId);
      if (!tier || tier.enabled === false) {
        res.status(404).json({ ok: false, error: 'Selected plan is not available.' });
        return;
      }
      if (tier.locked) {
        res.status(403).json({ ok: false, error: `${tier.name} is currently locked by Admin.` });
        return;
      }

      const oldPlan = findServerTier(u.activePlanId);
      const tierMin = Math.max(0, Number(tier.minAmount) || 0);
      if (tierMin === 0) {
        if (u.freeTaskUsed) {
          res.status(409).json({ ok: false, error: 'Free Intern plan is one-time only and already used.' });
          return;
        }
        if (oldPlan && Number(oldPlan.minAmount) > 0) {
          res.status(400).json({ ok: false, error: 'Paid members cannot downgrade to the free trial plan.' });
          return;
        }
      }

      const isSwitchingPlan = Boolean(oldPlan && oldPlan.id !== tier.id);
      const prog = getUserDailyProgress(sessionUserId);
      const oldDailyCap = oldPlan
        ? Number(((Number(oldPlan.maxRounds) || 0) * (Number(oldPlan.taskReward) || 0)).toFixed(2))
        : 0;
      const oldUnclaimedProfit =
        oldPlan && Number(oldPlan.minAmount) > 0
          ? Math.max(0, Number((oldDailyCap - prog.earned).toFixed(2)))
          : 0;

      let closeReturnAmount = 0;
      if (isSwitchingPlan && oldPlan && (Number(oldPlan.minAmount) > 0 || Number(oldPlan.closeReturnBonus || 0) > 0)) {
        if (typeof oldPlan.closeReturnBonus === 'number' && oldPlan.closeReturnBonus > 0) {
          closeReturnAmount = Number(oldPlan.closeReturnBonus.toFixed(2));
        } else {
          const rawPct = Number(appContent?.publicCms?.planCloseReturnPercent);
          const pct = Number.isFinite(rawPct) && rawPct >= 0 ? rawPct : 100;
          closeReturnAmount = Number(Math.max(0, (Number(oldPlan.minAmount) * pct) / 100 + oldUnclaimedProfit).toFixed(2));
        }
      }
      const isAutoReturn = siteControls ? siteControls.planCloseAutoReturnEnabled !== false : true;
      const autoCredit = closeReturnAmount > 0 && isAutoReturn ? closeReturnAmount : 0;

      if (u.walletBalance + autoCredit + 0.001 < tierMin) {
        res.status(400).json({ ok: false, error: 'Insufficient wallet balance for this plan.' });
        return;
      }

      u.walletBalance = Math.max(0, Number((u.walletBalance + autoCredit - tierMin).toFixed(2)));
      if (autoCredit > 0) {
        u.totalEarnings = Number((u.totalEarnings + autoCredit).toFixed(2));
      }
      u.activePlanId = tier.id;

      const claimed = Array.isArray(u.paidSpinPlanIdsClaimed) ? [...u.paidSpinPlanIdsClaimed] : [];
      const spinAllowed = siteControls ? siteControls.dailySpinEnabled !== false : true;
      let spinsAwarded = 0;
      if (tierMin > 0 && spinAllowed && !claimed.includes(tier.id)) {
        spinsAwarded = 1;
        u.spinCredits = Math.max(0, (Number(u.spinCredits) || 0) + 1);
        claimed.push(tier.id);
        u.paidSpinPlanIdsClaimed = claimed;
      }

      u.updatedAtMs = Date.now();
      const today = getMalaysiaDateKeyServer();
      userDailyProgressMap.set(u.id, { dateKey: today, earned: 0, roundsDone: 0 });
      await upsertMemberSql(u);
      await saveStoreKvSql('user_daily_progress', serializeDailyProgressMap());
      saveUsers();

      res.json({
        ok: true,
        user: publicUser(u),
        closeReturnAmount,
        spinsAwarded,
        dailyProgress: { dateKey: today, earned: 0, roundsDone: 0 },
      });
    } catch (err) {
      console.error('[Activate Plan Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative daily task / feeding reward persisted straight to Cloud SQL
  app.post('/api/users/tasks/complete', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in to complete tasks.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      if (u.status === 'banned') {
        res.status(403).json({ ok: false, error: u.banReason || 'Account restricted. Please contact Live Support.' });
        return;
      }
      const closedState = getClosedDayServerState();
      if (closedState.incomeBlocked) {
        res.status(403).json({ ok: false, error: closedState.message });
        return;
      }
      const activePlan = findServerTier(u.activePlanId);
      const isPaidPlan = Boolean(activePlan && Number(activePlan.minAmount) > 0);
      const today = getMalaysiaDateKeyServer();
      const prog = getUserDailyProgress(u.id);

      if (!isPaidPlan) {
        if (u.freeTaskUsed) {
          res.status(409).json({ ok: false, error: 'Free task is one-time only and already used.' });
          return;
        }
        const freePlan = findServerTier(u.activePlanId || 'intern');
        const freeReward = freePlan ? Math.min(5, Math.max(0, Number(freePlan.taskReward) || 1.0)) : 1.0;
        const credited = Number(freeReward.toFixed(2));
        u.freeTaskUsed = true;
        if (credited > 0) {
          u.walletBalance = Number((u.walletBalance + credited).toFixed(2));
          u.totalEarnings = Number((u.totalEarnings + credited).toFixed(2));
        }
        u.updatedAtMs = Date.now();
        const nextProg: UserDailyProgress = { dateKey: today, earned: credited, roundsDone: 1 };
        userDailyProgressMap.set(u.id, nextProg);
        await upsertMemberSql(u);
        await saveStoreKvSql('user_daily_progress', serializeDailyProgressMap());
        saveUsers();
        res.json({ ok: true, credited, user: publicUser(u), dailyProgress: nextProg });
        return;
      }

      const dailyCap = Number(((Number(activePlan!.maxRounds) || 1) * (Number(activePlan!.taskReward) || 0)).toFixed(2));
      const remaining = Math.max(0, Number((dailyCap - prog.earned).toFixed(2)));
      const mode =
        req.body?.mode === 'claim'
          ? 'claim'
          : req.body?.mode === 'ranch_task'
          ? 'ranch_task'
          : 'task';
      const requestedAmt = Number(req.body?.amount);
      const rawReward =
        mode === 'claim'
          ? remaining
          : Number.isFinite(requestedAmt) && requestedAmt > 0
          ? Math.min(remaining, requestedAmt)
          : Math.min(remaining, Number(activePlan!.taskReward) || 0);
      const credited = Number(Math.max(0, rawReward).toFixed(2));

      if (credited > 0) {
        u.walletBalance = Number((u.walletBalance + credited).toFixed(2));
        u.totalEarnings = Number((u.totalEarnings + credited).toFixed(2));
      }
      u.updatedAtMs = Date.now();
      const nextRoundsDone =
        mode === 'task'
          ? Math.min(Number(activePlan!.maxRounds) || 100, prog.roundsDone + 1)
          : prog.roundsDone;
      const nextProg: UserDailyProgress = {
        dateKey: today,
        earned: Number(Math.min(dailyCap, prog.earned + credited).toFixed(2)),
        roundsDone: nextRoundsDone,
      };
      userDailyProgressMap.set(u.id, nextProg);
      await upsertMemberSql(u);
      await saveStoreKvSql('user_daily_progress', serializeDailyProgressMap());
      saveUsers();

      res.json({ ok: true, credited, user: publicUser(u), dailyProgress: nextProg });
    } catch (err) {
      console.error('[Complete Task Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative paid-plan bonus spin persisted straight to Cloud SQL
  app.post('/api/users/spin', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in to spin.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      if (u.status === 'banned') {
        res.status(403).json({ ok: false, error: u.banReason || 'Account restricted. Please contact Live Support.' });
        return;
      }
      const closedState = getClosedDayServerState();
      if (closedState.incomeBlocked) {
        res.status(403).json({ ok: false, error: closedState.message });
        return;
      }
      if (siteControls && siteControls.dailySpinEnabled === false) {
        res.status(403).json({ ok: false, error: 'Bonus Spin is currently paused by Admin.' });
        return;
      }
      const activePlan = findServerTier(u.activePlanId);
      if (!activePlan || Number(activePlan.minAmount) <= 0) {
        res.status(403).json({ ok: false, error: 'Buy a paid plan (R1–R3) to unlock Bonus Spin.' });
        return;
      }
      if ((Number(u.spinCredits) || 0) <= 0) {
        res.status(409).json({ ok: false, error: 'No spin ticket left.' });
        return;
      }

      const rawPrizes = appContent?.publicCms?.dailySpinRealPrizes;
      const realPrizes =
        Array.isArray(rawPrizes) && rawPrizes.length > 0 && rawPrizes.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
          ? (rawPrizes as number[])
          : [1, 2, 3, 4, 5];
      const requested = Number(req.body?.requestedPrize);
      const matched =
        Number.isFinite(requested) && requested >= 0
          ? realPrizes.find((p) => Math.abs(p - requested) < 0.01)
          : undefined;
      const bonus = Number((matched ?? realPrizes[0] ?? 1).toFixed(2));

      u.spinCredits = Math.max(0, (Number(u.spinCredits) || 0) - 1);
      u.totalSpinsUsed = Math.max(0, (Number(u.totalSpinsUsed) || 0) + 1);
      u.walletBalance = Number((u.walletBalance + bonus).toFixed(2));
      u.totalEarnings = Number((u.totalEarnings + bonus).toFixed(2));
      u.updatedAtMs = Date.now();
      await upsertMemberSql(u);
      saveUsers();

      res.json({ ok: true, bonus, user: publicUser(u) });
    } catch (err) {
      console.error('[Spin Wheel Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Admin Live User & Request Database Routes ----------------
  app.get('/api/admin/users', requireAdminAuth, (_req, res) => {
    const users = Array.from(usersMap.values())
      .sort((a, b) => (b.registeredAtMs || 0) - (a.registeredAtMs || 0))
      .map(publicUser);
    const requests = Array.from(requestsMap.values()).sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
    res.json({
      ok: true,
      users,
      summary: buildUsersSummary(),
      requests,
      serverNow: Date.now(),
    });
  });

  app.post('/api/admin/users/import', requireAdminAuth, async (req, res) => {
    try {
      const rawUsers = Array.isArray(req.body?.users) ? req.body.users : [];
      const rawRequests = Array.isArray(req.body?.requests) ? req.body.requests : [];
      const rawMessages = Array.isArray(req.body?.supportMessages) ? req.body.supportMessages : [];
      let imported = 0;
      let requestsImported = 0;
      let messagesImported = 0;

      // Build default scrypt hash once per import call instead of blocking event loop N times
      const defaultSalt = crypto.randomBytes(16).toString('hex');
      const defaultHash = hashPasswordScrypt('123456', defaultSalt);

      const newUsers: StoredUser[] = [];
      for (const item of rawUsers.slice(0, 1000)) {
        const id = sanitizeText(item?.id, 40);
        if (!USER_ID_REGEX.test(id)) continue;
        const existing = findUserById(id);
        if (existing) {
          // Enrich missing/empty/zero fields on existing server user with richer cloud/restored data (never wipe real server values)
          const incName = sanitizeText(item?.fullName, 120);
          const incEmail = sanitizeText(item?.email, 160);
          const incPhone = sanitizeText(item?.phone, 40);
          const incBal = Math.max(0, Number(item?.walletBalance) || 0);
          const incEarn = Math.max(0, Number(item?.totalEarnings) || 0);
          const incPlan = sanitizeText(item?.activePlanId, 64) || null;
          const incBound = Array.isArray(item?.boundAccounts) ? item.boundAccounts.slice(0, 10) : [];
          const incFundPass = sanitizeText(item?.fundPassword, 64);
          const incAvatar = sanitizeText(item?.avatarLogo, 512);
          const incRef = sanitizeText(item?.referralCode, 64);
          const incRealName = sanitizeText(item?.realName, 120);
          const incValidRefs = Math.max(0, Math.floor(Number(item?.validReferralsCount) || 0));
          const incTeamSize = Math.max(0, Math.floor(Number(item?.teamSizeCount) || 0));
          const incMgmtRole = sanitizeText(item?.managementRole, 120) || null;
          const incSpinCredits = Math.max(0, Math.floor(Number(item?.spinCredits) || 0));
          const incTotalSpins = Math.max(0, Math.floor(Number(item?.totalSpinsUsed) || 0));
          const incClaimedSpins = Array.isArray(item?.paidSpinPlanIdsClaimed)
            ? item.paidSpinPlanIdsClaimed.slice(0, 20)
            : [];
          let enriched = false;
          if ((!existing.fullName || existing.fullName === 'Member' || existing.fullName === id) && incName && incName !== 'Member') {
            existing.fullName = incName;
            enriched = true;
          }
          if (!existing.email && incEmail) {
            existing.email = incEmail;
            enriched = true;
          }
          if ((!existing.phone || existing.phone === '+60') && incPhone && incPhone !== '+60') {
            existing.phone = incPhone;
            enriched = true;
          }
          if (existing.walletBalance === 0 && incBal > 0) {
            existing.walletBalance = incBal;
            enriched = true;
          }
          if (existing.totalEarnings === 0 && incEarn > 0) {
            existing.totalEarnings = incEarn;
            enriched = true;
          }
          if (!existing.activePlanId && incPlan) {
            existing.activePlanId = incPlan;
            enriched = true;
          }
          if ((!existing.boundAccounts || existing.boundAccounts.length === 0) && incBound.length > 0) {
            existing.boundAccounts = incBound;
            enriched = true;
          }
          if (!existing.fundPassword && incFundPass) {
            existing.fundPassword = incFundPass;
            enriched = true;
          }
          if (!existing.avatarLogo && incAvatar) {
            existing.avatarLogo = incAvatar;
            enriched = true;
          }
          if (!existing.referralCode && incRef) {
            existing.referralCode = incRef;
            enriched = true;
          }
          if (!existing.realName && incRealName) {
            existing.realName = incRealName;
            enriched = true;
          }
          if (!existing.realNameVerified && item?.realNameVerified === true) {
            existing.realNameVerified = true;
            enriched = true;
          }
          if ((existing.validReferralsCount || 0) < incValidRefs) {
            existing.validReferralsCount = incValidRefs;
            enriched = true;
          }
          if ((existing.teamSizeCount || 0) < incTeamSize) {
            existing.teamSizeCount = incTeamSize;
            enriched = true;
          }
          if (!existing.managementRole && incMgmtRole) {
            existing.managementRole = incMgmtRole;
            enriched = true;
          }
          if ((existing.spinCredits || 0) === 0 && incSpinCredits > 0) {
            existing.spinCredits = incSpinCredits;
            enriched = true;
          }
          if ((existing.totalSpinsUsed || 0) < incTotalSpins) {
            existing.totalSpinsUsed = incTotalSpins;
            enriched = true;
          }
          if ((!existing.paidSpinPlanIdsClaimed || existing.paidSpinPlanIdsClaimed.length === 0) && incClaimedSpins.length > 0) {
            existing.paidSpinPlanIdsClaimed = incClaimedSpins;
            enriched = true;
          }
          if (!existing.freeTaskUsed && item?.freeTaskUsed === true) {
            existing.freeTaskUsed = true;
            enriched = true;
          }
          if (existing.status !== 'banned' && item?.status === 'banned') {
            existing.status = 'banned';
            existing.banReason = sanitizeText(item?.banReason, 240) || existing.banReason;
            enriched = true;
          }
          if (enriched) {
            existing.updatedAtMs = Date.now();
            newUsers.push(existing);
          }
          continue;
        }
        const customPass =
          typeof item?.loginPassword === 'string' &&
          item.loginPassword.length >= 4 &&
          item.loginPassword !== '123456'
            ? item.loginPassword
            : null;
        const salt = customPass ? crypto.randomBytes(16).toString('hex') : defaultSalt;
        const hash = customPass ? hashPasswordScrypt(customPass, salt) : defaultHash;
        const now = Date.now();
        const stored: StoredUser = {
          id,
          fullName: sanitizeText(item?.fullName, 120) || 'Member',
          email: sanitizeText(item?.email, 160),
          phone: sanitizeText(item?.phone, 40) || '+60',
          walletBalance: Math.max(0, Number(item?.walletBalance) || 0),
          totalEarnings: Math.max(0, Number(item?.totalEarnings) || 0),
          activePlanId: sanitizeText(item?.activePlanId, 64) || null,
          status: item?.status === 'banned' ? 'banned' : 'active',
          banReason: sanitizeText(item?.banReason, 240) || undefined,
          createdAt: sanitizeText(item?.createdAt, 64) || 'Imported',
          registeredAtMs:
            typeof item?.registeredAtMs === 'number' && Number.isFinite(item.registeredAtMs) && item.registeredAtMs > 0
              ? Math.floor(item.registeredAtMs)
              : now,
          updatedAtMs: now,
          passwordSalt: salt,
          passwordHash: hash,
          fundPassword: sanitizeText(item?.fundPassword, 64),
          avatarLogo: sanitizeText(item?.avatarLogo, 512),
          referralCode: sanitizeText(item?.referralCode, 64),
          boundAccounts: Array.isArray(item?.boundAccounts) ? item.boundAccounts.slice(0, 10) : [],
          spinCredits: Math.max(0, Number(item?.spinCredits) || 0),
          totalSpinsUsed: Math.max(0, Number(item?.totalSpinsUsed) || 0),
          paidSpinPlanIdsClaimed: Array.isArray(item?.paidSpinPlanIdsClaimed)
            ? item.paidSpinPlanIdsClaimed.slice(0, 20)
            : [],
          freeTaskUsed: Boolean(item?.freeTaskUsed),
          realName: sanitizeText(item?.realName, 120) || undefined,
          realNameVerified: Boolean(item?.realNameVerified),
          validReferralsCount: Math.max(0, Math.floor(Number(item?.validReferralsCount) || 0)),
          teamSizeCount: Math.max(0, Math.floor(Number(item?.teamSizeCount) || 0)),
          managementRole: sanitizeText(item?.managementRole, 120) || null,
        };
        usersMap.set(id, stored);
        newUsers.push(stored);
        imported += 1;
      }

      for (let i = 0; i < newUsers.length; i += 10) {
        await Promise.all(newUsers.slice(i, i + 10).map((u) => upsertMemberSql(u)));
      }

      const newReqs: StoredRequestItem[] = [];
      for (const r of rawRequests.slice(0, 1000)) {
        const id = sanitizeText(r?.id, 80);
        const userId = sanitizeText(r?.userId, 40);
        const amount = Number(r?.amount);
        if (!ORDER_ID_REGEX.test(id) || !USER_ID_REGEX.test(userId)) continue;
        if (requestsMap.has(id)) {
          const existingReq = requestsMap.get(id)!;
          let reqChanged = false;
          const incStatus = r?.status === 'approved' || r?.status === 'rejected' ? r.status : 'pending';
          if (existingReq.status === 'pending' && incStatus !== 'pending') {
            existingReq.status = incStatus;
            reqChanged = true;
          }
          if (!existingReq.orderId && typeof r?.orderId === 'string') {
            existingReq.orderId = sanitizeText(r.orderId, 80) || undefined;
            reqChanged = true;
          }
          if (!existingReq.dateKey && typeof r?.dateKey === 'string') {
            existingReq.dateKey = sanitizeText(r.dateKey, 20) || undefined;
            reqChanged = true;
          }
          if (!existingReq.reference && typeof r?.reference === 'string') {
            existingReq.reference = sanitizeText(r.reference, 200) || undefined;
            reqChanged = true;
          }
          if (!existingReq.receiptImage && isValidReceiptImage(r?.receiptImage)) {
            existingReq.receiptImage = r.receiptImage;
            reqChanged = true;
          }
          if (!existingReq.date && typeof r?.date === 'string') {
            existingReq.date = sanitizeText(r.date, 64);
            reqChanged = true;
          }
          if (reqChanged) newReqs.push(existingReq);
          continue;
        }
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const reqItem: StoredRequestItem = {
          id,
          orderId: sanitizeText(r?.orderId, 80) || undefined,
          userId,
          type: r?.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Number(amount.toFixed(2)),
          method: sanitizeText(r?.method, 100) || 'DuitNow QR',
          status: r?.status === 'approved' || r?.status === 'rejected' ? r.status : 'pending',
          date: sanitizeText(r?.date, 64),
          dateKey: sanitizeText(r?.dateKey, 20) || undefined,
          reference: sanitizeText(r?.reference, 200) || undefined,
          receiptImage: isValidReceiptImage(r?.receiptImage) ? r.receiptImage : undefined,
          createdAtMs:
            typeof r?.createdAtMs === 'number' && Number.isFinite(r.createdAtMs) && r.createdAtMs > 0
              ? Math.floor(r.createdAtMs)
              : Date.now(),
        };
        requestsMap.set(id, reqItem);
        newReqs.push(reqItem);
        requestsImported += 1;
      }

      for (let i = 0; i < newReqs.length; i += 10) {
        await Promise.all(newReqs.slice(i, i + 10).map((reqItem) => upsertRequestSql(reqItem)));
      }

      const existingMsgIds = new Set(supportMessagesList.map((m) => m.id));
      const newMsgs: StoredSupportMessage[] = [];
      for (const m of rawMessages.slice(0, 1000)) {
        const id = sanitizeText(m?.id, 80);
        const userId = sanitizeText(m?.userId, 40);
        const text = sanitizeText(m?.text, 1000);
        if (!id || !USER_ID_REGEX.test(userId) || !text || existingMsgIds.has(id)) continue;
        existingMsgIds.add(id);
        const msg: StoredSupportMessage = {
          id,
          userId,
          sender: m?.sender === 'admin' ? 'admin' : 'user',
          senderName: sanitizeText(m?.senderName, 120) || userId,
          text,
          timestamp: sanitizeText(m?.timestamp, 32) || '',
          readByAdmin: Boolean(m?.readByAdmin),
          readByUser: Boolean(m?.readByUser),
          isChatInvite: Boolean(m?.isChatInvite),
          createdAtMs: Date.now(),
        };
        supportMessagesList.push(msg);
        newMsgs.push(msg);
        messagesImported += 1;
      }

      for (let i = 0; i < newMsgs.length; i += 10) {
        await Promise.all(newMsgs.slice(i, i + 10).map((msg) => upsertSupportMessageSql(msg)));
      }

      saveUsers();
      saveRequests();
      if (messagesImported > 0) saveSupportMessages();
      res.json({
        ok: true,
        imported,
        requestsImported,
        messagesImported,
        totalUsers: usersMap.size,
        totalRequests: requestsMap.size,
        totalMessages: supportMessagesList.length,
        summary: buildUsersSummary(),
      });
    } catch (err) {
      console.error('[Admin Import Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.patch('/api/admin/users/:userId', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.params.userId, 40);
      const u = findUserById(userId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User not found.' });
        return;
      }
      if (typeof req.body?.fullName === 'string') u.fullName = sanitizeText(req.body.fullName, 120) || u.fullName;
      if (typeof req.body?.email === 'string') u.email = sanitizeText(req.body.email, 160);
      if (typeof req.body?.phone === 'string') u.phone = sanitizeText(req.body.phone, 40);
      if (typeof req.body?.walletBalance === 'number' && Number.isFinite(req.body.walletBalance)) {
        u.walletBalance = Math.max(0, Number(req.body.walletBalance.toFixed(2)));
      }
      if (typeof req.body?.totalEarnings === 'number' && Number.isFinite(req.body.totalEarnings)) {
        u.totalEarnings = Math.max(0, Number(req.body.totalEarnings.toFixed(2)));
      }
      if (req.body?.activePlanId === null || typeof req.body?.activePlanId === 'string') {
        u.activePlanId = req.body.activePlanId ? sanitizeText(req.body.activePlanId, 64) : null;
      }
      if (req.body?.status === 'active' || req.body?.status === 'banned') {
        u.status = req.body.status;
      }
      if (typeof req.body?.banReason === 'string') u.banReason = sanitizeText(req.body.banReason, 240);
      if (typeof req.body?.spinCredits === 'number' && Number.isFinite(req.body.spinCredits)) {
        u.spinCredits = Math.max(0, Math.floor(req.body.spinCredits));
      }
      if (typeof req.body?.totalSpinsUsed === 'number' && Number.isFinite(req.body.totalSpinsUsed)) {
        u.totalSpinsUsed = Math.max(0, Math.floor(req.body.totalSpinsUsed));
      }
      if (Array.isArray(req.body?.paidSpinPlanIdsClaimed)) {
        u.paidSpinPlanIdsClaimed = req.body.paidSpinPlanIdsClaimed
          .filter((x: unknown): x is string => typeof x === 'string')
          .map((x: string) => sanitizeText(x, 64))
          .filter(Boolean)
          .slice(0, 50);
      }
      if (typeof req.body?.freeTaskUsed === 'boolean') u.freeTaskUsed = req.body.freeTaskUsed;
      if (typeof req.body?.avatarLogo === 'string') u.avatarLogo = sanitizeText(req.body.avatarLogo, 512);
      if (typeof req.body?.referralCode === 'string') u.referralCode = sanitizeText(req.body.referralCode, 64);
      if (typeof req.body?.validReferralsCount === 'number' && Number.isFinite(req.body.validReferralsCount)) {
        u.validReferralsCount = Math.max(0, Math.floor(req.body.validReferralsCount));
      }
      if (typeof req.body?.teamSizeCount === 'number' && Number.isFinite(req.body.teamSizeCount)) {
        u.teamSizeCount = Math.max(0, Math.floor(req.body.teamSizeCount));
      }
      if (req.body?.managementRole === null || typeof req.body?.managementRole === 'string') {
        u.managementRole = req.body.managementRole ? sanitizeText(req.body.managementRole, 120) : null;
      }
      if (req.body?.clearLegacySnapshot === true) {
        delete u.legacySnapshot;
      }
      if (typeof req.body?.realName === 'string') {
        const cleanReal = sanitizeText(req.body.realName, 120);
        u.realName = cleanReal || undefined;
      }
      if (typeof req.body?.realNameVerified === 'boolean') {
        u.realNameVerified = req.body.realNameVerified;
      }
      if (Array.isArray(req.body?.boundAccounts)) {
        u.boundAccounts = req.body.boundAccounts.slice(0, 10).map((b: Partial<StoredBoundAccount>) => ({
          id: sanitizeText(b?.id, 64) || `ba-${Date.now()}`,
          gatewayId: sanitizeText(b?.gatewayId, 64) || 'gw-duitnow',
          gatewayName: sanitizeText(b?.gatewayName, 100) || 'DuitNow / Bank',
          provider: ALLOWED_PROVIDERS.has((b?.provider || 'duitnow') as GatewayProvider)
            ? (b!.provider as GatewayProvider)
            : 'duitnow',
          bankName: sanitizeText(b?.bankName, 80),
          accountName: sanitizeText(b?.accountName, 100),
          accountNumber: sanitizeText(b?.accountNumber, 64),
          boundAt: sanitizeText(b?.boundAt, 64) || 'Admin Updated',
        }));
      }
      if (typeof req.body?.fundPassword === 'string') u.fundPassword = sanitizeText(req.body.fundPassword, 64);
      if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 4) {
        const salt = crypto.randomBytes(16).toString('hex');
        u.passwordSalt = salt;
        u.passwordHash = hashPasswordScrypt(req.body.newPassword, salt);
      }
      u.updatedAtMs = Date.now();
      await upsertMemberSql(u);
      saveUsers();
      res.json({ ok: true, user: publicUser(u) });
    } catch (err) {
      console.error('[Admin Patch User Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/admin/users/:userId/reset-daily', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.params.userId, 40);
      const u = findUserById(userId);
      const targetId = u ? u.id : userId;
      if (!targetId || !USER_ID_REGEX.test(targetId)) {
        res.status(400).json({ ok: false, error: 'Invalid userId.' });
        return;
      }
      const today = getMalaysiaDateKeyServer();
      const resetProg: UserDailyProgress = { dateKey: today, earned: 0, roundsDone: 0 };
      userDailyProgressMap.set(targetId, resetProg);
      await saveStoreKvSql('user_daily_progress', serializeDailyProgressMap());
      res.json({ ok: true, dailyProgress: resetProg });
    } catch (err) {
      console.error('[Admin Reset Daily Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.delete('/api/admin/users/:userId', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.params.userId, 40);
      if (!userId || !USER_ID_REGEX.test(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid user ID.' });
        return;
      }
      const existingUser = findUserById(userId);
      const canonicalId = existingUser ? existingUser.id : userId;
      const canonicalLower = canonicalId.toLowerCase();
      if (!existingUser) {
        await deleteRequestsForUserSql(canonicalId);
        await deleteSupportMessagesForUserSql(canonicalId);
        let removedOrphans = 0;
        for (const [rid, r] of requestsMap.entries()) {
          if (r.userId.toLowerCase() === canonicalLower) {
            requestsMap.delete(rid);
            removedOrphans += 1;
          }
        }
        const beforeMsgs = supportMessagesList.length;
        supportMessagesList = supportMessagesList.filter((m) => m.userId.toLowerCase() !== canonicalLower);
        if (removedOrphans > 0) saveRequests();
        if (supportMessagesList.length !== beforeMsgs) saveSupportMessages();
        res.json({ ok: true, totalUsers: usersMap.size, deletedOrphans: removedOrphans });
        return;
      }

      await Promise.all([
        deleteMemberSql(canonicalId),
        deleteRequestsForUserSql(canonicalId),
        deleteSupportMessagesForUserSql(canonicalId),
      ]);
      usersMap.delete(canonicalId);

      let deletedRequests = 0;
      for (const [rid, r] of requestsMap.entries()) {
        if (r.userId.toLowerCase() === canonicalLower) {
          requestsMap.delete(rid);
          deletedRequests += 1;
        }
      }
      const prevSupportLen = supportMessagesList.length;
      supportMessagesList = supportMessagesList.filter((m) => m.userId.toLowerCase() !== canonicalLower);

      let revokedSessions = 0;
      for (const [hash, s] of userSessions.entries()) {
        if (s.userId.toLowerCase() === canonicalLower) {
          userSessions.delete(hash);
          revokedSessions += 1;
        }
      }
      userDailyProgressMap.delete(canonicalId);

      saveUsers();
      if (deletedRequests > 0) saveRequests();
      if (supportMessagesList.length !== prevSupportLen) saveSupportMessages();
      if (revokedSessions > 0) saveUserSessions();

      res.json({ ok: true, totalUsers: usersMap.size, deletedRequests });
    } catch (err) {
      console.error('[Admin Delete User Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.delete('/api/admin/requests/:reqId', requireAdminAuth, async (req, res) => {
    try {
      const reqId = sanitizeText(req.params.reqId, 80);
      if (!reqId || !ORDER_ID_REGEX.test(reqId)) {
        res.status(400).json({ ok: false, error: 'Invalid request ID.' });
        return;
      }
      await deleteRequestSql(reqId);
      const existed = requestsMap.delete(reqId);
      if (existed) saveRequests();
      res.json({ ok: true, deleted: existed });
    } catch (err) {
      console.error('[Admin Delete Request Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/admin/requests/:reqId/resolve', requireAdminAuth, async (req, res) => {
    try {
      const reqId = sanitizeText(req.params.reqId, 80);
      const status = req.body?.status === 'rejected' ? 'rejected' : 'approved';
      const item = requestsMap.get(reqId);
      if (!item) {
        res.status(404).json({ ok: false, error: 'Request not found.' });
        return;
      }
      if (item.status !== 'pending') {
        const existingOwner = findUserById(item.userId);
        res.json({
          ok: true,
          request: item,
          user: existingOwner ? publicUser(existingOwner) : undefined,
        });
        return;
      }

      const now = Date.now();
      const linkedOrder =
        item.type === 'deposit' && item.orderId ? ordersMap.get(item.orderId) : undefined;
      const alreadyCreditedByOrder = Boolean(linkedOrder && linkedOrder.credited);
      if (item.type === 'deposit' && status === 'rejected' && linkedOrder && linkedOrder.status === 'paid') {
        res.status(409).json({ ok: false, error: 'Deposit order is already paid and cannot be rejected.' });
        return;
      }

      // Update status synchronously before any await so concurrent calls cannot double-credit
      item.status = status;
      let updatedUser: StoredUser | null = findUserById(item.userId) || null;

      if (item.type === 'deposit' && status === 'approved') {
        if (!alreadyCreditedByOrder) {
          updatedUser = await ensureAndCreditUserWallet(item.userId, item.amount);
        }
        if (linkedOrder && linkedOrder.status !== 'rejected' && linkedOrder.status !== 'cancelled') {
          linkedOrder.status = 'paid';
          linkedOrder.credited = true;
          linkedOrder.paidAt = linkedOrder.paidAt || now;
          linkedOrder.updatedAt = now;
          linkedOrder.approvalSource = 'admin';
          await upsertOrderSql(linkedOrder);
          saveOrders();
          emitOrderUpdate(linkedOrder);
        }
      } else if (item.type === 'deposit' && status === 'rejected') {
        if (linkedOrder && linkedOrder.status !== 'paid') {
          linkedOrder.status = 'rejected';
          linkedOrder.updatedAt = now;
          await upsertOrderSql(linkedOrder);
          saveOrders();
          emitOrderUpdate(linkedOrder);
        }
      } else if (item.type === 'withdraw' && status === 'rejected') {
        updatedUser = await ensureAndCreditUserWallet(item.userId, item.amount);
      }

      await upsertRequestSql(item);
      saveRequests();

      res.json({
        ok: true,
        request: item,
        user: updatedUser ? publicUser(updatedUser) : undefined,
      });
    } catch (err) {
      console.error('[Admin Resolve Request Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Persistent Cross-Device Support Chat & Invite Notifications ----------------
  app.get('/api/support/messages', (req, res) => {
    const sessionUserId = extractUserSessionUserId(req);
    if (!sessionUserId) {
      res.status(401).json({ ok: false, error: 'User session required.' });
      return;
    }
    const mine = supportMessagesList.filter((m) => m.userId === sessionUserId);
    res.json({ ok: true, messages: mine });
  });

  app.post('/api/support/messages', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'User session required.' });
        return;
      }
      const text = sanitizeText(req.body?.text, 1000);
      if (!text) {
        res.status(400).json({ ok: false, error: 'Message text required.' });
        return;
      }
      const u = findUserById(sessionUserId);
      const canonicalUserId = u ? u.id : sessionUserId;
      const nowTime =
        sanitizeText(req.body?.timestamp, 24) ||
        new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const id = sanitizeText(req.body?.id, 80) || `msg-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      const msg: StoredSupportMessage = {
        id,
        userId: canonicalUserId,
        sender: 'user',
        senderName: `${u?.fullName || 'Member'} (${canonicalUserId})`,
        text,
        timestamp: nowTime,
        readByAdmin: false,
        readByUser: true,
        createdAtMs: Date.now(),
      };
      if (!supportMessagesList.some((m) => m.id === id)) {
        await upsertSupportMessageSql(msg);
        supportMessagesList.push(msg);
        saveSupportMessages();
      }
      res.status(201).json({ ok: true, message: msg });
    } catch (err) {
      console.error('[Support Send Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/support/messages/read', async (req, res) => {
    try {
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'User session required.' });
        return;
      }
      let changed = false;
      for (const m of supportMessagesList) {
        if (m.userId === sessionUserId && m.sender === 'admin' && !m.readByUser) {
          m.readByUser = true;
          changed = true;
        }
      }
      if (changed) {
        await markSupportReadSql(sessionUserId, 'user');
        saveSupportMessages();
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('[Support Read Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.get('/api/admin/support/messages', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, messages: supportMessagesList });
  });

  app.post('/api/admin/support/messages', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.body?.userId, 40);
      const text = sanitizeText(req.body?.text, 1000);
      const isChatInvite = Boolean(req.body?.isChatInvite);
      if (!USER_ID_REGEX.test(userId) || !text) {
        res.status(400).json({ ok: false, error: 'Valid userId and message text required.' });
        return;
      }
      const nowTime =
        sanitizeText(req.body?.timestamp, 24) ||
        new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const id = sanitizeText(req.body?.id, 80) || `msg-${Date.now()}-${Math.floor(Math.random() * 999)}`;
      let markedAny = false;
      for (const m of supportMessagesList) {
        if (m.userId === userId && m.sender === 'user' && !m.readByAdmin) {
          m.readByAdmin = true;
          markedAny = true;
        }
      }
      if (markedAny) {
        await markSupportReadSql(userId, 'admin');
      }
      const msg: StoredSupportMessage = {
        id,
        userId,
        sender: 'admin',
        senderName: isChatInvite ? 'RGF Admin Chat Invite' : 'RGF Live Support Admin',
        text,
        timestamp: nowTime,
        readByAdmin: true,
        readByUser: false,
        isChatInvite,
        createdAtMs: Date.now(),
      };
      if (!supportMessagesList.some((m) => m.id === id)) {
        await upsertSupportMessageSql(msg);
        supportMessagesList.push(msg);
        saveSupportMessages();
      }
      res.status(201).json({ ok: true, message: msg });
    } catch (err) {
      console.error('[Admin Support Send Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.post('/api/admin/support/messages/read', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.body?.userId, 40);
      let changed = false;
      for (const m of supportMessagesList) {
        if ((!userId || m.userId === userId) && m.sender === 'user' && !m.readByAdmin) {
          m.readByAdmin = true;
          changed = true;
        }
      }
      if (changed) {
        await markSupportReadSql(userId, 'admin');
        saveSupportMessages();
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Support Read Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  app.delete('/api/admin/support/messages/:userId', requireAdminAuth, async (req, res) => {
    try {
      const userId = sanitizeText(req.params.userId, 40);
      if (!USER_ID_REGEX.test(userId)) {
        res.status(400).json({ ok: false, error: 'Invalid userId.' });
        return;
      }
      await deleteSupportMessagesForUserSql(userId);
      supportMessagesList = supportMessagesList.filter((m) => m.userId !== userId);
      saveSupportMessages();
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Support Delete Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // ---------------- Persistent A-to-Z App Content (Plans, Gateways/QR, Tasks, CMS, Cash Codes, Moderator Jobs) ----------------
  app.get('/api/app/content', (_req, res) => {
    if (!appContent) {
      res.json({ ok: true, content: null });
      return;
    }
    // Public read-only view (never leaks secret cashCodes list or other users' moderator applications)
    res.json({
      ok: true,
      content: {
        gateways: appContent.gateways,
        tiers: appContent.tiers,
        ranchTasks: appContent.ranchTasks,
        managementRanks: appContent.managementRanks,
        publicCms: appContent.publicCms,
        updatedAtMs: appContent.updatedAtMs,
      },
    });
  });

  app.get('/api/admin/app/content', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, content: appContent });
  });

  app.put('/api/admin/app/content', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const prev: StoredAppContent = appContent || {
        gateways: [],
        tiers: [],
        ranchTasks: [],
        cashCodes: [],
        moderatorApplications: [],
        managementRanks: [],
        planUpgradeReturns: [],
        publicCms: {},
        updatedAtMs: Date.now(),
      };
      appContent = {
        gateways: Array.isArray(body.gateways) ? body.gateways.slice(0, 50) : prev.gateways,
        tiers: Array.isArray(body.tiers) ? body.tiers.slice(0, 50) : prev.tiers,
        ranchTasks: Array.isArray(body.ranchTasks) ? body.ranchTasks.slice(0, 100) : prev.ranchTasks,
        cashCodes: Array.isArray(body.cashCodes) ? (body.cashCodes as StoredCashCode[]).slice(0, 500) : prev.cashCodes,
        moderatorApplications: Array.isArray(body.moderatorApplications)
          ? (body.moderatorApplications as StoredModeratorApplication[]).slice(0, 500)
          : prev.moderatorApplications,
        managementRanks: Array.isArray(body.managementRanks) ? body.managementRanks.slice(0, 30) : prev.managementRanks,
        planUpgradeReturns: Array.isArray(body.planUpgradeReturns)
          ? body.planUpgradeReturns.slice(0, 500)
          : prev.planUpgradeReturns,
        publicCms: body.publicCms ? sanitizePublicCms(body.publicCms, prev.publicCms) : prev.publicCms,
        updatedAtMs: Date.now(),
      };
      await saveStoreKvSql('app_content', appContent);
      saveAppContent();
      res.json({ ok: true, updatedAtMs: appContent.updatedAtMs });
    } catch (err) {
      console.error('[App Content Put Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative single-use Cash Code redemption (updates both users & app-content)
  app.post('/api/cash-codes/redeem', async (req, res) => {
    try {
      if (!checkRateLimit('cash_code_redeem', getClientIp(req), 20, 5 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a moment.' });
        return;
      }
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in to redeem a Cash Code.' });
        return;
      }
      if (siteControls && !siteControls.cashCodesEnabled) {
        res.status(403).json({ ok: false, error: 'Cash Code redemption is temporarily paused by Admin.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      const normalized = sanitizeText(req.body?.code, 64).toUpperCase();
      if (!normalized) {
        res.status(400).json({ ok: false, error: 'Please enter a valid Cash Code.' });
        return;
      }
      if (!appContent) {
        appContent = {
          gateways: [],
          tiers: [],
          ranchTasks: [],
          cashCodes: [
            {
              id: 'cash-welcome-10',
              code: 'RGF-CASH10',
              bonusAmount: 10,
              maxUses: 50,
              usedCount: 0,
              redeemedByUserIds: [],
              enabled: true,
              note: 'Starter Royal Cash Code Bonus',
              createdAt: 'Official',
            },
          ],
          moderatorApplications: [],
          managementRanks: [],
          planUpgradeReturns: [],
          publicCms: {},
          updatedAtMs: Date.now(),
        };
      } else if (!Array.isArray(appContent.cashCodes) || appContent.cashCodes.length === 0) {
        appContent.cashCodes = [
          {
            id: 'cash-welcome-10',
            code: 'RGF-CASH10',
            bonusAmount: 10,
            maxUses: 50,
            usedCount: 0,
            redeemedByUserIds: [],
            enabled: true,
            note: 'Starter Royal Cash Code Bonus',
            createdAt: 'Official',
          },
        ];
      }
      const target = appContent.cashCodes.find((c) => String(c.code || '').trim().toUpperCase() === normalized);
      if (!target) {
        res.status(404).json({ ok: false, error: `Cash Code "${normalized}" not found.` });
        return;
      }
      if (!target.enabled) {
        res.status(403).json({ ok: false, error: `Cash Code "${target.code}" is paused by Admin.` });
        return;
      }
      const redeemedList = Array.isArray(target.redeemedByUserIds) ? target.redeemedByUserIds : [];
      if ((Number(target.usedCount) || 0) >= (Number(target.maxUses) || 1)) {
        res.status(409).json({ ok: false, error: `Cash Code "${target.code}" has reached its claim limit.` });
        return;
      }
      if (redeemedList.includes(sessionUserId)) {
        res.status(409).json({ ok: false, error: `You already redeemed "${target.code}".` });
        return;
      }
      const bonus = Math.max(0, Math.min(100_000, Number(Number(target.bonusAmount || 0).toFixed(2))));
      target.usedCount = (Number(target.usedCount) || 0) + 1;
      target.redeemedByUserIds = [...redeemedList, sessionUserId];
      appContent.updatedAtMs = Date.now();
      u.walletBalance = Number((u.walletBalance + bonus).toFixed(2));
      u.totalEarnings = Number((u.totalEarnings + bonus).toFixed(2));
      u.updatedAtMs = Date.now();
      await saveStoreKvSql('app_content', appContent);
      await upsertMemberSql(u);
      saveAppContent();
      saveUsers();
      res.json({ ok: true, code: target.code, bonus, walletBalance: u.walletBalance, totalEarnings: u.totalEarnings });
    } catch (err) {
      console.error('[Cash Code Redeem Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Authoritative Moderator Job application submission saved straight to server
  app.post('/api/moderator/apply', async (req, res) => {
    try {
      if (!checkRateLimit('mod_apply', getClientIp(req), 10, 10 * 60_000)) {
        res.status(429).json({ ok: false, error: 'Too many applications submitted.' });
        return;
      }
      const sessionUserId = extractUserSessionUserId(req);
      if (!sessionUserId) {
        res.status(401).json({ ok: false, error: 'Please sign in first.' });
        return;
      }
      if (siteControls && !siteControls.moderatorApplicationsEnabled) {
        res.status(403).json({ ok: false, error: 'Moderator applications are paused by Admin.' });
        return;
      }
      const u = findUserById(sessionUserId);
      if (!u) {
        res.status(404).json({ ok: false, error: 'User account not found.' });
        return;
      }
      const contactHandle = sanitizeText(req.body?.contactHandle, 120);
      if (contactHandle.length < 4) {
        res.status(400).json({ ok: false, error: 'Enter a valid WhatsApp or Telegram contact.' });
        return;
      }
      const newApp: StoredModeratorApplication = {
        id: sanitizeText(req.body?.id, 64) || `MOD-${Date.now()}`,
        userId: sessionUserId,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email,
        contactHandle,
        targetRankId: sanitizeText(req.body?.targetRankId, 64),
        targetRankTitle: sanitizeText(req.body?.targetRankTitle, 120),
        validReferralsCount: Number(u.validReferralsCount) || 0,
        teamSizeCount: Number(u.teamSizeCount) || 0,
        experienceNote: sanitizeText(req.body?.experienceNote, 500),
        status: 'pending',
        appliedAt:
          sanitizeText(req.body?.appliedAt, 64) ||
          new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      };
      if (!appContent) {
        appContent = {
          gateways: [],
          tiers: [],
          ranchTasks: [],
          cashCodes: [],
          moderatorApplications: [newApp],
          managementRanks: [],
          planUpgradeReturns: [],
          publicCms: {},
          updatedAtMs: Date.now(),
        };
      } else {
        appContent.moderatorApplications = [
          newApp,
          ...appContent.moderatorApplications.filter((a) => a.id !== newApp.id),
        ].slice(0, 500);
        appContent.updatedAtMs = Date.now();
      }
      await saveStoreKvSql('app_content', appContent);
      saveAppContent();
      res.status(201).json({ ok: true, application: newApp });
    } catch (err) {
      console.error('[Moderator Apply Error]', err);
      res.status(500).json({ ok: false, error: 'Database query failed. Please try again.' });
    }
  });

  // Guarantee JSON 404 for unknown /api routes in both dev and production (never serve HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API route not found.' });
  });

  // ---------------- Frontend Middleware / Static Serving ----------------
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Safety error handler prevents malformed JSON/oversized payloads from crashing or leaking internals
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const errObj = err as { status?: number; type?: string; message?: string } | null;
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      res.status(413).json({ ok: false, error: 'Request payload is too large.' });
      return;
    }
    if (err instanceof SyntaxError || errObj?.type === 'entity.parse.failed' || errObj?.status === 400) {
      res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
      return;
    }
    console.error('[RGF Server Error]', errObj?.message || err);
    res.status(500).json({ ok: false, error: 'Unexpected server error. Please try again.' });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RGF Merchant Server listening on http://localhost:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[RGF Server] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[RGF Server] Uncaught exception:', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
