import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';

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
const ADMIN_SESSION_COOKIE = 'rgf_admin_sess';
const USER_SESSION_COOKIE = 'rgf_user_sess';

const ALLOWED_PROVIDERS = new Set<GatewayProvider>([
  'duitnow',
  'tng',
  'maybank',
  'boost',
  'bank',
]);

const ORDER_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const USER_ID_REGEX = /^[A-Za-z0-9_-]{2,40}$/;
const MAX_RECEIPT_DATA_URL_LEN = 800_000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30-day rolling session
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

function readAdminAuthStore(): AdminAuthStore | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8')) as Partial<AdminAuthStore>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: typeof parsed.claimedAt === 'number' ? parsed.claimedAt : Date.now(),
      };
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
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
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

function saveAdminSessions(): void {
  try {
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const [tokenHash, exp] of adminSessions.entries()) {
      if (exp > now) {
        out[tokenHash] = exp;
      } else {
        adminSessions.delete(tokenHash);
      }
    }
    writeJsonAtomic(ADMIN_SESSIONS_FILE, out);
  } catch {
    // ignore transient disk errors
  }
}

function setAdminSessionCookie(res: Response, rawToken: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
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
  adminSessions.set(tokenHash, now + SESSION_TTL_MS);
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
    const originHost = new URL(String(origin)).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const expectedHost = forwardedHost || String(req.headers.host || '').trim();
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
    return false;
  }
  // Rolling renewal keeps active admins logged in reliably (refresh file at most once per hour)
  if (expiresAt - now < SESSION_TTL_MS - 1000 * 60 * 60) {
    adminSessions.set(tokenHash, now + SESSION_TTL_MS);
    saveAdminSessions();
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
  for (const order of ordersMap.values()) {
    if (order.status === 'created' && now >= order.expiresAt) {
      order.status = 'expired';
      order.updatedAt = now;
      changed = true;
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

function saveUserSessions(): void {
  try {
    const now = Date.now();
    const out: Record<string, { userId: string; expiresAt: number }> = {};
    for (const [hash, entry] of userSessions.entries()) {
      if (entry.expiresAt > now) {
        out[hash] = entry;
      } else {
        userSessions.delete(hash);
      }
    }
    writeJsonAtomic(USER_SESSIONS_FILE, out);
  } catch {
    // ignore transient disk errors
  }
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

loadOrders();
loadAdminSessions();
loadUsers();
loadUserSessions();
loadRequests();
loadSupportMessages();
sweepExpiredOrders();
const expiryInterval = setInterval(sweepExpiredOrders, 10_000);
expiryInterval.unref?.();

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  // Capture raw JSON body for HMAC webhook signature verification
  app.use(
    express.json({
      limit: '1.5mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  // Security headers for API responses (no X-Frame-Options so iframe preview works)
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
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
      usersCount: usersMap.size,
      requestsCount: requestsMap.size,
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
  app.post('/api/payments/admin/claim', (req, res) => {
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
    writeJsonAtomic(ADMIN_AUTH_FILE, {
      salt,
      hash,
      claimedAt: Date.now(),
    });

    const token = createAdminSession(res);
    res.status(201).json({ ok: true, token });
  });

  app.post('/api/payments/admin/session', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('admin_login', ip, 15, 15 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many login attempts. Please wait a few minutes and try again.',
      });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!verifyAdminPassword(passcode)) {
      res.status(401).json({ ok: false, error: 'Invalid admin passcode.' });
      return;
    }
    clearRateLimit('admin_login', ip);
    const token = createAdminSession(res);
    res.json({ ok: true, token });
  });

  app.post('/api/payments/admin/change-password', requireAdminAuth, (req, res) => {
    if ((process.env.ADMIN_PASSCODE || '').trim()) {
      res.status(409).json({
        ok: false,
        error: 'Server passcode is managed by environment secret (ADMIN_PASSCODE).',
      });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = sanitizeText(req.body?.newPassword, 128);
    if (!verifyAdminPassword(currentPassword)) {
      res.status(401).json({ ok: false, error: 'Current server password is incorrect.' });
      return;
    }
    if (newPassword.length < 4) {
      res.status(400).json({ ok: false, error: 'New password must be at least 4 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(newPassword, salt);
    writeJsonAtomic(ADMIN_AUTH_FILE, {
      salt,
      hash,
      claimedAt: Date.now(),
      updatedAt: Date.now(),
    });
    const token = createAdminSession(res);
    res.json({ ok: true, token });
  });

  app.post('/api/payments/admin/logout', (req, res) => {
    const bearer = extractBearerToken(req);
    const cookieTok = extractCookieToken(req);
    if (bearer) adminSessions.delete(hashSessionToken(bearer));
    if (cookieTok) adminSessions.delete(hashSessionToken(cookieTok));
    saveAdminSessions();
    clearAdminSessionCookie(res);
    res.json({ ok: true });
  });

  // ---------------- Create Authoritative Merchant Order ----------------
  app.post('/api/payments/orders', (req, res) => {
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
      if (existing.userId !== userId) {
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
    saveOrders();
    res.status(201).json({ ok: true, order: publicOrder(order, false), serverNow: now });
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

    const list = Array.from(ordersMap.values())
      .filter((order) => (isAdmin ? true : order.userId === requestedUserId))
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
  app.post('/api/payments/orders/:orderId/claim', (req, res) => {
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
    if (claimedBy && claimedBy !== order.userId) {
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
    saveOrders();
    emitOrderUpdate(order);

    res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
  });

  // ---------------- User Cancels Unpaid Order ----------------
  app.post('/api/payments/orders/:orderId/cancel', (req, res) => {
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
    if (actor && actor !== order.userId) {
      res.status(403).json({ ok: false, error: 'Order belongs to another member.' });
      return;
    }
    if (order.status === 'created') {
      order.status = 'cancelled';
      order.updatedAt = Date.now();
      saveOrders();
      emitOrderUpdate(order);
    }
    res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
  });

  // ---------------- Acknowledge Wallet Credit (Prevents Double-Credit) ----------------
  app.post('/api/payments/orders/:orderId/ack-credit', (req, res) => {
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
    if (actor && actor !== order.userId) {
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
      saveOrders();
    }
    res.json({ ok: true, order: publicOrder(order, false), serverNow: Date.now() });
  });

  // ---------------- Admin Approve / Reject (Authoritative Server Transition) ----------------
  app.post('/api/payments/admin/orders/:orderId/approve', requireAdminAuth, (req, res) => {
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
    if (order.status === 'paid' && order.credited) {
      res.json({ ok: true, alreadyPaid: true, order: publicOrder(order, true) });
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
    order.status = 'paid';
    order.credited = true;
    order.paidAt = now;
    order.updatedAt = now;
    order.approvalSource = 'admin';
    saveOrders();
    emitOrderUpdate(order);

    res.json({ ok: true, order: publicOrder(order, true), serverNow: now });
  });

  app.post('/api/payments/admin/orders/:orderId/reject', requireAdminAuth, (req, res) => {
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
    saveOrders();
    emitOrderUpdate(order);

    res.json({ ok: true, order: publicOrder(order, true), serverNow: Date.now() });
  });

  // ---------------- Real Merchant Gateway Webhook (HMAC-SHA256 Verified) ----------------
  app.post('/api/payments/webhook', (req, res) => {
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
      order.status = 'paid';
      order.credited = true;
      order.paidAt = now;
      order.updatedAt = now;
      order.approvalSource = 'webhook';
      if (providerRef) order.providerRef = providerRef;
      saveOrders();
      emitOrderUpdate(order);
      res.json({ ok: true, orderId, status: 'paid' });
      return;
    }

    if (statusRaw === 'failed' || statusRaw === 'rejected' || statusRaw === 'expired') {
      order.status = statusRaw === 'expired' ? 'expired' : 'rejected';
      order.updatedAt = Date.now();
      if (providerRef) order.providerRef = providerRef;
      saveOrders();
      emitOrderUpdate(order);
      res.json({ ok: true, orderId, status: order.status });
      return;
    }

    res.status(400).json({ ok: false, error: 'Unsupported webhook status.' });
  });

  // ---------------- Persistent User Registration / Login / Sync Routes ----------------
  app.post('/api/users/register', (req, res) => {
    if (!checkRateLimit('user_register', getClientIp(req), 30, 10 * 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many registrations. Please wait a moment.' });
      return;
    }
    const id = sanitizeText(req.body?.id, 40);
    const fullName = sanitizeText(req.body?.fullName, 120);
    const phone = sanitizeText(req.body?.phone, 40) || '+60';
    const email = sanitizeText(req.body?.email, 160);
    const password = String(req.body?.password || '');
    const fundPassword = sanitizeText(req.body?.fundPassword, 64);
    const referralCode = sanitizeText(req.body?.referralCode, 64);
    const avatarLogo = sanitizeText(req.body?.avatarLogo, 512);
    const createdAt =
      sanitizeText(req.body?.createdAt, 64) ||
      new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

    if (!USER_ID_REGEX.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid Member ID format.' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter your full name.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Password must be at least 4 characters.' });
      return;
    }

    const emailLower = email.toLowerCase();
    for (const u of usersMap.values()) {
      if (u.id.toLowerCase() === id.toLowerCase()) {
        res.status(409).json({ ok: false, error: 'Member ID is already registered. Tap New ID or Sign In.' });
        return;
      }
      if (emailLower && u.email && u.email.toLowerCase() === emailLower) {
        res.status(409).json({ ok: false, error: 'This email is already registered. Please Sign In.' });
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

    usersMap.set(id, stored);
    saveUsers();
    const token = createUserSession(res, id);
    res.status(201).json({ ok: true, user: publicUser(stored), token });
  });

  app.post('/api/users/login', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('user_login', ip, 25, 10 * 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const identifier = sanitizeText(req.body?.identifier, 160).toLowerCase();
    const identifierDigits = identifier.replace(/\s+/g, '');
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      res.status(400).json({ ok: false, error: 'Member ID / Phone / Email and password required.' });
      return;
    }

    let found: StoredUser | null = null;
    for (const u of usersMap.values()) {
      if (
        u.id.toLowerCase() === identifier ||
        (u.email && u.email.toLowerCase() === identifier) ||
        (u.phone && u.phone.replace(/\s+/g, '').toLowerCase() === identifierDigits)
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
    res.json({ ok: true, user: publicUser(found), token });
  });

  app.post('/api/users/sync', (req, res) => {
    const sessionUserId = extractUserSessionUserId(req);
    if (!sessionUserId) {
      res.status(401).json({ ok: false, error: 'User session required.' });
      return;
    }
    const u = usersMap.get(sessionUserId);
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
    saveUsers();
    res.json({ ok: true, user: publicUser(u) });
  });

  app.post('/api/users/requests', (req, res) => {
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
      res.json({ ok: true, request: existing });
      return;
    }
    const item: StoredRequestItem = {
      id,
      orderId: sanitizeText(req.body?.orderId, 80) || undefined,
      userId,
      type,
      amount: Number(amount.toFixed(2)),
      method: sanitizeText(req.body?.method, 100) || 'DuitNow QR',
      status: 'pending',
      date: sanitizeText(req.body?.date, 64),
      dateKey: sanitizeText(req.body?.dateKey, 20) || undefined,
      reference: sanitizeText(req.body?.reference, 200) || undefined,
      receiptImage: isValidReceiptImage(req.body?.receiptImage) ? req.body.receiptImage : undefined,
      createdAtMs: Date.now(),
    };
    requestsMap.set(id, item);
    saveRequests();
    res.status(201).json({ ok: true, request: item });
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

  app.post('/api/admin/users/import', requireAdminAuth, (req, res) => {
    const rawUsers = Array.isArray(req.body?.users) ? req.body.users : [];
    const rawRequests = Array.isArray(req.body?.requests) ? req.body.requests : [];
    let imported = 0;

    for (const item of rawUsers.slice(0, 1000)) {
      const id = sanitizeText(item?.id, 40);
      if (!USER_ID_REGEX.test(id)) continue;
      if (usersMap.has(id)) continue; // never overwrite existing authoritative server record
      const rawPass = typeof item?.loginPassword === 'string' && item.loginPassword.length >= 4
        ? item.loginPassword
        : '123456';
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPasswordScrypt(rawPass, salt);
      const now = Date.now();
      usersMap.set(id, {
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
        registeredAtMs: now,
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
      });
      imported += 1;
    }

    for (const r of rawRequests.slice(0, 1000)) {
      const id = sanitizeText(r?.id, 80);
      const userId = sanitizeText(r?.userId, 40);
      const amount = Number(r?.amount);
      if (!ORDER_ID_REGEX.test(id) || !USER_ID_REGEX.test(userId) || requestsMap.has(id)) continue;
      if (!Number.isFinite(amount) || amount <= 0) continue;
      requestsMap.set(id, {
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
        createdAtMs: Date.now(),
      });
    }

    saveUsers();
    saveRequests();
    res.json({ ok: true, imported, totalUsers: usersMap.size, summary: buildUsersSummary() });
  });

  app.patch('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = sanitizeText(req.params.userId, 40);
    const u = usersMap.get(userId);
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
    if (typeof req.body?.freeTaskUsed === 'boolean') u.freeTaskUsed = req.body.freeTaskUsed;
    if (typeof req.body?.fundPassword === 'string') u.fundPassword = sanitizeText(req.body.fundPassword, 64);
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 4) {
      const salt = crypto.randomBytes(16).toString('hex');
      u.passwordSalt = salt;
      u.passwordHash = hashPasswordScrypt(req.body.newPassword, salt);
    }
    u.updatedAtMs = Date.now();
    saveUsers();
    res.json({ ok: true, user: publicUser(u) });
  });

  app.delete('/api/admin/users/:userId', requireAdminAuth, (req, res) => {
    const userId = sanitizeText(req.params.userId, 40);
    if (!usersMap.has(userId)) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    usersMap.delete(userId);
    saveUsers();
    res.json({ ok: true, totalUsers: usersMap.size });
  });

  app.post('/api/admin/requests/:reqId/resolve', requireAdminAuth, (req, res) => {
    const reqId = sanitizeText(req.params.reqId, 80);
    const status = req.body?.status === 'rejected' ? 'rejected' : 'approved';
    const item = requestsMap.get(reqId);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Request not found.' });
      return;
    }
    if (item.status !== 'pending') {
      res.json({ ok: true, request: item });
      return;
    }
    item.status = status;
    saveRequests();
    const u = usersMap.get(item.userId);
    if (u) {
      if (item.type === 'deposit' && status === 'approved') {
        u.walletBalance = Number((u.walletBalance + item.amount).toFixed(2));
        u.updatedAtMs = Date.now();
        saveUsers();
      } else if (item.type === 'withdraw' && status === 'rejected') {
        u.walletBalance = Number((u.walletBalance + item.amount).toFixed(2));
        u.updatedAtMs = Date.now();
        saveUsers();
      }
    }
    res.json({ ok: true, request: item });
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

  app.post('/api/support/messages', (req, res) => {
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
    const u = usersMap.get(sessionUserId);
    const nowTime =
      sanitizeText(req.body?.timestamp, 24) ||
      new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const id = sanitizeText(req.body?.id, 80) || `msg-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const msg: StoredSupportMessage = {
      id,
      userId: sessionUserId,
      sender: 'user',
      senderName: `${u?.fullName || 'Member'} (${sessionUserId})`,
      text,
      timestamp: nowTime,
      readByAdmin: false,
      readByUser: true,
      createdAtMs: Date.now(),
    };
    if (!supportMessagesList.some((m) => m.id === id)) {
      supportMessagesList.push(msg);
      saveSupportMessages();
    }
    res.status(201).json({ ok: true, message: msg });
  });

  app.post('/api/support/messages/read', (req, res) => {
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
    if (changed) saveSupportMessages();
    res.json({ ok: true });
  });

  app.get('/api/admin/support/messages', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, messages: supportMessagesList });
  });

  app.post('/api/admin/support/messages', requireAdminAuth, (req, res) => {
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
    for (const m of supportMessagesList) {
      if (m.userId === userId && m.sender === 'user' && !m.readByAdmin) {
        m.readByAdmin = true;
      }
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
      supportMessagesList.push(msg);
      saveSupportMessages();
    }
    res.status(201).json({ ok: true, message: msg });
  });

  app.post('/api/admin/support/messages/read', requireAdminAuth, (req, res) => {
    const userId = sanitizeText(req.body?.userId, 40);
    let changed = false;
    for (const m of supportMessagesList) {
      if ((!userId || m.userId === userId) && m.sender === 'user' && !m.readByAdmin) {
        m.readByAdmin = true;
        changed = true;
      }
    }
    if (changed) saveSupportMessages();
    res.json({ ok: true });
  });

  app.delete('/api/admin/support/messages/:userId', requireAdminAuth, (req, res) => {
    const userId = sanitizeText(req.params.userId, 40);
    if (!USER_ID_REGEX.test(userId)) {
      res.status(400).json({ ok: false, error: 'Invalid userId.' });
      return;
    }
    supportMessagesList = supportMessagesList.filter((m) => m.userId !== userId);
    saveSupportMessages();
    res.json({ ok: true });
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
