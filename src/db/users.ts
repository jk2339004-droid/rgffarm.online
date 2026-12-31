import { desc, eq } from 'drizzle-orm';
import { db, isSqlConfigured } from './index.ts';
import {
  rgfAppStore,
  rgfMembers,
  rgfOrders,
  rgfRequests,
  rgfSupportMessages,
  users,
} from './schema.ts';

export interface SqlMemberRow {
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
  boundAccounts?: unknown[];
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

export interface SqlRequestRow {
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

export interface SqlOrderRow {
  orderId: string;
  requestId: string;
  userId: string;
  amount: number;
  gatewayId: string;
  gatewayName: string;
  provider: string;
  accountName: string;
  accountNumber: string;
  status: string;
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

export interface SqlSupportMessageRow {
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

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertMemberSql(m: SqlMemberRow): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db
      .insert(rgfMembers)
      .values({
        id: m.id,
        fullName: m.fullName,
        email: m.email || '',
        phone: m.phone || '+60',
        walletBalance: Number(m.walletBalance) || 0,
        totalEarnings: Number(m.totalEarnings) || 0,
        activePlanId: m.activePlanId ?? null,
        status: m.status === 'banned' ? 'banned' : 'active',
        banReason: m.banReason ?? null,
        createdAtLabel: m.createdAt || '',
        registeredAtMs: Number(m.registeredAtMs) || Date.now(),
        updatedAtMs: Number(m.updatedAtMs) || Date.now(),
        passwordSalt: m.passwordSalt || 'legacy_salt',
        passwordHash: m.passwordHash || 'legacy_hash',
        fundPassword: m.fundPassword ?? null,
        avatarLogo: m.avatarLogo ?? null,
        referralCode: m.referralCode ?? null,
        boundAccounts: Array.isArray(m.boundAccounts) ? m.boundAccounts : [],
        spinCredits: Math.max(0, Math.floor(Number(m.spinCredits) || 0)),
        totalSpinsUsed: Math.max(0, Math.floor(Number(m.totalSpinsUsed) || 0)),
        paidSpinPlanIdsClaimed: Array.isArray(m.paidSpinPlanIdsClaimed)
          ? m.paidSpinPlanIdsClaimed
          : [],
        freeTaskUsed: Boolean(m.freeTaskUsed),
        realName: m.realName ?? null,
        realNameVerified: Boolean(m.realNameVerified),
        validReferralsCount: Math.max(0, Math.floor(Number(m.validReferralsCount) || 0)),
        teamSizeCount: Math.max(0, Math.floor(Number(m.teamSizeCount) || 0)),
        managementRole: m.managementRole ?? null,
        legacySnapshot: m.legacySnapshot ?? null,
      })
      .onConflictDoUpdate({
        target: rgfMembers.id,
        set: {
          fullName: m.fullName,
          email: m.email || '',
          phone: m.phone || '+60',
          walletBalance: Number(m.walletBalance) || 0,
          totalEarnings: Number(m.totalEarnings) || 0,
          activePlanId: m.activePlanId ?? null,
          status: m.status === 'banned' ? 'banned' : 'active',
          banReason: m.banReason ?? null,
          updatedAtMs: Number(m.updatedAtMs) || Date.now(),
          passwordSalt: m.passwordSalt,
          passwordHash: m.passwordHash,
          fundPassword: m.fundPassword ?? null,
          avatarLogo: m.avatarLogo ?? null,
          referralCode: m.referralCode ?? null,
          boundAccounts: Array.isArray(m.boundAccounts) ? m.boundAccounts : [],
          spinCredits: Math.max(0, Math.floor(Number(m.spinCredits) || 0)),
          totalSpinsUsed: Math.max(0, Math.floor(Number(m.totalSpinsUsed) || 0)),
          paidSpinPlanIdsClaimed: Array.isArray(m.paidSpinPlanIdsClaimed)
            ? m.paidSpinPlanIdsClaimed
            : [],
          freeTaskUsed: Boolean(m.freeTaskUsed),
          realName: m.realName ?? null,
          realNameVerified: Boolean(m.realNameVerified),
          validReferralsCount: Math.max(0, Math.floor(Number(m.validReferralsCount) || 0)),
          teamSizeCount: Math.max(0, Math.floor(Number(m.teamSizeCount) || 0)),
          managementRole: m.managementRole ?? null,
          legacySnapshot: m.legacySnapshot ?? null,
        },
      });
  } catch (error) {
    console.error('Database member upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteMemberSql(userId: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db.delete(rgfMembers).where(eq(rgfMembers.id, userId));
  } catch (error) {
    console.error('Database member delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteRequestsForUserSql(userId: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db.delete(rgfRequests).where(eq(rgfRequests.userId, userId));
  } catch (error) {
    console.error('Database user requests delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteRequestSql(reqId: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db.delete(rgfRequests).where(eq(rgfRequests.id, reqId));
  } catch (error) {
    console.error('Database request delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertRequestSql(r: SqlRequestRow): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db
      .insert(rgfRequests)
      .values({
        id: r.id,
        orderId: r.orderId ?? null,
        userId: r.userId,
        type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount: Number(r.amount) || 0,
        method: r.method || 'DuitNow QR',
        status: r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
        dateLabel: r.date || '',
        dateKey: r.dateKey ?? null,
        reference: r.reference ?? null,
        receiptImage: r.receiptImage ?? null,
        createdAtMs: Number(r.createdAtMs) || Date.now(),
      })
      .onConflictDoUpdate({
        target: rgfRequests.id,
        set: {
          orderId: r.orderId ?? null,
          userId: r.userId,
          type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Number(r.amount) || 0,
          method: r.method || 'DuitNow QR',
          status: r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
          dateLabel: r.date || '',
          dateKey: r.dateKey ?? null,
          reference: r.reference ?? null,
          receiptImage: r.receiptImage ?? null,
        },
      });
  } catch (error) {
    console.error('Database request upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertOrderSql(o: SqlOrderRow): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db
      .insert(rgfOrders)
      .values({
        orderId: o.orderId,
        requestId: o.requestId,
        userId: o.userId,
        amount: Number(o.amount) || 0,
        gatewayId: o.gatewayId,
        gatewayName: o.gatewayName,
        provider: o.provider,
        accountName: o.accountName,
        accountNumber: o.accountNumber,
        status: o.status,
        reference: o.reference || '',
        receiptImage: o.receiptImage ?? null,
        createdAtMs: Number(o.createdAt) || Date.now(),
        expiresAtMs: Number(o.expiresAt) || Date.now(),
        updatedAtMs: Number(o.updatedAt) || Date.now(),
        paidAtMs: o.paidAt ?? null,
        credited: Boolean(o.credited),
        approvalSource: o.approvalSource ?? null,
        providerRef: o.providerRef ?? null,
        userWalletCreditedAtMs: o.userWalletCreditedAt ?? null,
      })
      .onConflictDoUpdate({
        target: rgfOrders.orderId,
        set: {
          status: o.status,
          reference: o.reference || '',
          receiptImage: o.receiptImage ?? null,
          updatedAtMs: Number(o.updatedAt) || Date.now(),
          paidAtMs: o.paidAt ?? null,
          credited: Boolean(o.credited),
          approvalSource: o.approvalSource ?? null,
          providerRef: o.providerRef ?? null,
          userWalletCreditedAtMs: o.userWalletCreditedAt ?? null,
        },
      });
  } catch (error) {
    console.error('Database order upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertSupportMessageSql(msg: SqlSupportMessageRow): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db
      .insert(rgfSupportMessages)
      .values({
        id: msg.id,
        userId: msg.userId,
        sender: msg.sender,
        senderName: msg.senderName,
        text: msg.text,
        timestampLabel: msg.timestamp,
        readByAdmin: Boolean(msg.readByAdmin),
        readByUser: Boolean(msg.readByUser),
        isChatInvite: Boolean(msg.isChatInvite),
        createdAtMs: Number(msg.createdAtMs) || Date.now(),
      })
      .onConflictDoUpdate({
        target: rgfSupportMessages.id,
        set: {
          readByAdmin: Boolean(msg.readByAdmin),
          readByUser: Boolean(msg.readByUser),
        },
      });
  } catch (error) {
    console.error('Database support message upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function markSupportReadSql(userId: string, role: 'user' | 'admin'): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    if (role === 'user') {
      await db
        .update(rgfSupportMessages)
        .set({ readByUser: true })
        .where(eq(rgfSupportMessages.userId, userId));
    } else if (userId) {
      await db
        .update(rgfSupportMessages)
        .set({ readByAdmin: true })
        .where(eq(rgfSupportMessages.userId, userId));
    } else {
      await db.update(rgfSupportMessages).set({ readByAdmin: true });
    }
  } catch (error) {
    console.error('Database mark support read failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteSupportMessagesForUserSql(userId: string): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    await db.delete(rgfSupportMessages).where(eq(rgfSupportMessages.userId, userId));
  } catch (error) {
    console.error('Database support delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveStoreKvSql(key: string, data: unknown): Promise<void> {
  if (!isSqlConfigured()) return;
  try {
    const now = Date.now();
    await db
      .insert(rgfAppStore)
      .values({ key, data, updatedAtMs: now })
      .onConflictDoUpdate({
        target: rgfAppStore.key,
        set: { data, updatedAtMs: now },
      });
  } catch (error) {
    console.error(`Database KV upsert failed (${key}):`, error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function hydrateAllFromSql(): Promise<{
  members: SqlMemberRow[];
  requests: SqlRequestRow[];
  orders: SqlOrderRow[];
  supportMessages: SqlSupportMessageRow[];
  kv: Record<string, unknown>;
}> {
  try {
    const [memberRows, reqRows, orderRows, supportRows, kvRows] = await Promise.all([
      db.select().from(rgfMembers).orderBy(desc(rgfMembers.registeredAtMs)),
      db.select().from(rgfRequests).orderBy(desc(rgfRequests.createdAtMs)).limit(1000),
      db.select().from(rgfOrders).orderBy(desc(rgfOrders.createdAtMs)).limit(500),
      db.select().from(rgfSupportMessages).orderBy(rgfSupportMessages.createdAtMs).limit(1500),
      db.select().from(rgfAppStore),
    ]);

    const kv: Record<string, unknown> = {};
    for (const row of kvRows) {
      kv[row.key] = row.data;
    }

    return {
      members: memberRows.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        email: m.email,
        phone: m.phone,
        walletBalance: Number(m.walletBalance) || 0,
        totalEarnings: Number(m.totalEarnings) || 0,
        activePlanId: m.activePlanId ?? null,
        status: m.status === 'banned' ? 'banned' : 'active',
        banReason: m.banReason ?? undefined,
        createdAt: m.createdAtLabel,
        registeredAtMs: Number(m.registeredAtMs) || 0,
        updatedAtMs: Number(m.updatedAtMs) || 0,
        passwordSalt: m.passwordSalt,
        passwordHash: m.passwordHash,
        fundPassword: m.fundPassword ?? undefined,
        avatarLogo: m.avatarLogo ?? undefined,
        referralCode: m.referralCode ?? undefined,
        boundAccounts: Array.isArray(m.boundAccounts) ? m.boundAccounts : [],
        spinCredits: Number(m.spinCredits) || 0,
        totalSpinsUsed: Number(m.totalSpinsUsed) || 0,
        paidSpinPlanIdsClaimed: Array.isArray(m.paidSpinPlanIdsClaimed)
          ? m.paidSpinPlanIdsClaimed
          : [],
        freeTaskUsed: Boolean(m.freeTaskUsed),
        realName: m.realName ?? undefined,
        realNameVerified: Boolean(m.realNameVerified),
        validReferralsCount: Number(m.validReferralsCount) || 0,
        teamSizeCount: Number(m.teamSizeCount) || 0,
        managementRole: m.managementRole ?? undefined,
        legacySnapshot: (m.legacySnapshot as SqlMemberRow['legacySnapshot']) ?? undefined,
      })),
      requests: reqRows.map((r) => ({
        id: r.id,
        orderId: r.orderId ?? undefined,
        userId: r.userId,
        type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount: Number(r.amount) || 0,
        method: r.method,
        status:
          r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
        date: r.dateLabel,
        dateKey: r.dateKey ?? undefined,
        reference: r.reference ?? undefined,
        receiptImage: r.receiptImage ?? undefined,
        createdAtMs: Number(r.createdAtMs) || 0,
      })),
      orders: orderRows.map((o) => ({
        orderId: o.orderId,
        requestId: o.requestId,
        userId: o.userId,
        amount: Number(o.amount) || 0,
        gatewayId: o.gatewayId,
        gatewayName: o.gatewayName,
        provider: o.provider,
        accountName: o.accountName,
        accountNumber: o.accountNumber,
        status: o.status,
        reference: o.reference,
        receiptImage: o.receiptImage ?? undefined,
        createdAt: Number(o.createdAtMs) || 0,
        expiresAt: Number(o.expiresAtMs) || 0,
        updatedAt: Number(o.updatedAtMs) || 0,
        paidAt: o.paidAtMs ?? undefined,
        credited: Boolean(o.credited),
        approvalSource:
          o.approvalSource === 'webhook' || o.approvalSource === 'admin'
            ? o.approvalSource
            : undefined,
        providerRef: o.providerRef ?? undefined,
        userWalletCreditedAt: o.userWalletCreditedAtMs ?? undefined,
      })),
      supportMessages: supportRows.map((s) => ({
        id: s.id,
        userId: s.userId,
        sender: s.sender === 'admin' ? 'admin' : 'user',
        senderName: s.senderName,
        text: s.text,
        timestamp: s.timestampLabel,
        readByAdmin: Boolean(s.readByAdmin),
        readByUser: Boolean(s.readByUser),
        isChatInvite: Boolean(s.isChatInvite),
        createdAtMs: Number(s.createdAtMs) || 0,
      })),
      kv,
    };
  } catch (error) {
    console.error('Database hydrate failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
