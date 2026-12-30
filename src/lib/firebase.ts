import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BoundPaymentAccount,
  DepositWithdrawRequest,
  GatewayProvider,
  ManagedUser,
  SupportChatMessage
} from '../types/rgf';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}
export const db = dbInstance;
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  connectionChecked = true;
  try {
    await auth.authStateReady();
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      msg.includes('the client is offline') ||
      msg.includes("Backend didn't respond") ||
      msg.includes('unavailable')
    ) {
      connectionChecked = false;
      console.warn('Cloud Firestore is currently unreachable; operating with live Server/SQL database.');
    }
  }
}

export function subscribeFirebaseAdminAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInFirebaseAdminWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutFirebaseAdmin(): Promise<void> {
  await signOut(auth);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

function safeDocId(raw: string): string {
  return (raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64) || `DOC-${Date.now()}`;
}

function encodeBoundAccountsSummary(accounts?: BoundPaymentAccount[]): string {
  if (!Array.isArray(accounts) || accounts.length === 0) return '';
  const sanitize = (v?: string) => String(v || '').replace(/[|\n]/g, ' ').trim();
  const lines = accounts
    .slice(0, 6)
    .map((a) =>
      [
        sanitize(a.gatewayName).slice(0, 32),
        sanitize(a.bankName).slice(0, 32),
        sanitize(a.accountName).slice(0, 48),
        sanitize(a.accountNumber).slice(0, 40),
        sanitize(a.provider || 'duitnow_qr').slice(0, 20)
      ].join('|')
    )
    .filter((line) => line.replace(/\|/g, '').trim().length > 0);
  return lines.join('\n').slice(0, 1000);
}

function decodeBoundAccountsSummary(summary: unknown, memberId: string): BoundPaymentAccount[] | undefined {
  if (typeof summary !== 'string' || !summary.trim()) return undefined;
  const rows = summary
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((line, idx): BoundPaymentAccount | null => {
      const [gatewayName, bankName, accountName, accountNumber, providerRaw] = line.split('|');
      if (!accountNumber && !accountName) return null;
      const validProvider = (
        providerRaw === 'tng_ewallet' ||
        providerRaw === 'bank_qr' ||
        providerRaw === 'custom_qr' ||
        providerRaw === 'duitnow_qr'
          ? providerRaw
          : 'duitnow_qr'
      ) as GatewayProvider;
      return {
        id: `cloud-acc-${memberId}-${idx}`,
        gatewayId: `cloud-${idx}`,
        gatewayName: gatewayName || 'Bank / eWallet',
        bankName: bankName || undefined,
        accountName: accountName || '',
        accountNumber: accountNumber || '',
        provider: validProvider,
        boundAt: 'Cloud Synced'
      };
    })
    .filter((x): x is BoundPaymentAccount => x !== null);
  return rows.length > 0 ? rows : undefined;
}

const FB_SYNC_CACHE_KEY = 'rgf_fb_synced_ids_v1';

function readSyncedIdSet(): Set<string> {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(FB_SYNC_CACHE_KEY) : null;
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function markIdSynced(key: string): void {
  try {
    if (typeof window === 'undefined') return;
    const set = readSyncedIdSet();
    set.add(key);
    const trimmed = Array.from(set).slice(-300);
    window.localStorage.setItem(FB_SYNC_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export async function submitRegistrationToFirestore(
  member: Pick<
    ManagedUser,
    'id' | 'fullName' | 'email' | 'phone' | 'activePlanId' | 'referralCode' | 'createdAt' | 'avatarLogo'
  >,
  source = 'web-app'
): Promise<boolean> {
  const memberId = safeDocId(member.id).slice(0, 40);
  const rawName = String(member.fullName || '').trim();
  const fullName = (rawName.length >= 2 ? rawName : 'Member').slice(0, 120);
  if (memberId.length < 2) return false;

  const cacheKey = `reg:${memberId}`;
  if (readSyncedIdSet().has(cacheKey)) return true;

  const payload: Record<string, unknown> = {
    memberId,
    fullName,
    email: String(member.email || '').trim().slice(0, 160),
    phone: String(member.phone || '+60').trim().slice(0, 40),
    walletBalance: 0,
    totalEarnings: 0,
    status: 'active',
    source: String(source || 'web-app').slice(0, 40),
    createdAt: serverTimestamp()
  };
  if (member.activePlanId) payload.activePlanId = String(member.activePlanId).slice(0, 64);
  if (member.referralCode) payload.referralCode = String(member.referralCode).slice(0, 64);
  if (member.createdAt) payload.registeredDate = String(member.createdAt).slice(0, 64);
  if (
    member.avatarLogo &&
    !String(member.avatarLogo).startsWith('data:') &&
    String(member.avatarLogo).length <= 512
  ) {
    payload.avatarLogo = String(member.avatarLogo);
  }

  try {
    await setDoc(doc(db, 'publicRegistrations', memberId), payload);
    markIdSynced(cacheKey);
    return true;
  } catch {
    // Already submitted or offline; skip quietly without blocking user flow
    return false;
  }
}

export async function submitPaymentRequestToFirestore(
  reqItem: DepositWithdrawRequest,
  userMeta?: { fullName?: string; phone?: string }
): Promise<boolean> {
  const requestId = safeDocId(reqItem.id).slice(0, 80);
  const userId = safeDocId(reqItem.userId).slice(0, 40);
  const amount = Number(reqItem.amount);
  if (requestId.length < 4 || userId.length < 2 || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return false;
  }

  const cacheKey = `req:${requestId}`;
  if (readSyncedIdSet().has(cacheKey)) return true;

  const payload: Record<string, unknown> = {
    requestId,
    userId,
    type: reqItem.type === 'withdraw' ? 'withdraw' : 'deposit',
    amount: Number(amount.toFixed(2)),
    method: String(reqItem.method || 'DuitNow QR').trim().slice(0, 100) || 'DuitNow QR',
    status: 'pending',
    hasReceipt: Boolean(reqItem.receiptImage),
    createdAt: serverTimestamp()
  };
  if (reqItem.orderId) payload.orderId = String(reqItem.orderId).slice(0, 80);
  if (userMeta?.fullName) payload.userName = String(userMeta.fullName).trim().slice(0, 120);
  if (userMeta?.phone) payload.userPhone = String(userMeta.phone).trim().slice(0, 40);
  if (reqItem.date) payload.dateLabel = String(reqItem.date).slice(0, 64);
  if (reqItem.dateKey) payload.dateKey = String(reqItem.dateKey).slice(0, 20);
  if (reqItem.reference) payload.reference = String(reqItem.reference).slice(0, 240);

  try {
    await setDoc(doc(db, 'publicPaymentRequests', requestId), payload);
    markIdSynced(cacheKey);
    return true;
  } catch {
    return false;
  }
}

export async function resolveRequestInFirestore(
  requestId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const safeId = safeDocId(requestId).slice(0, 80);
  try {
    const pubSnap = await getDoc(doc(db, 'publicPaymentRequests', safeId));
    if (pubSnap.exists()) {
      await updateDoc(doc(db, 'publicPaymentRequests', safeId), {
        status,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicPaymentRequests/${safeId}`);
  }
  try {
    const cloudSnap = await getDoc(doc(db, 'cloudRequests', safeId));
    if (cloudSnap.exists()) {
      await updateDoc(doc(db, 'cloudRequests', safeId), {
        status,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `cloudRequests/${safeId}`);
  }
}

export async function upsertSingleMemberInFirestore(m: ManagedUser): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const memberId = safeDocId(m.id);
  const ref = doc(db, 'cloudMembers', memberId);

  const mutableFields: Record<string, unknown> = {
    fullName: (m.fullName || 'Member').slice(0, 120),
    email: (m.email || '').slice(0, 160),
    phone: (m.phone || '').slice(0, 40),
    walletBalance: Math.max(0, Number(m.walletBalance) || 0),
    totalEarnings: Math.max(0, Number(m.totalEarnings) || 0),
    status: m.status === 'banned' ? 'banned' : 'active',
    freeTaskUsed: Boolean(m.freeTaskUsed),
    updatedAt: serverTimestamp()
  };
  if (m.activePlanId) mutableFields.activePlanId = m.activePlanId.slice(0, 64);
  if (m.referralCode) mutableFields.referralCode = m.referralCode.slice(0, 64);
  if (m.createdAt) mutableFields.registeredDate = String(m.createdAt).slice(0, 64);
  if (typeof m.spinCredits === 'number') mutableFields.spinCredits = Math.max(0, m.spinCredits);
  if (typeof m.totalSpinsUsed === 'number') mutableFields.totalSpinsUsed = Math.max(0, m.totalSpinsUsed);
  if (m.realName) mutableFields.realName = m.realName.slice(0, 120);
  if (typeof m.realNameVerified === 'boolean') mutableFields.realNameVerified = m.realNameVerified;
  const boundSummary = encodeBoundAccountsSummary(m.boundAccounts);
  if (boundSummary) mutableFields.boundAccountsSummary = boundSummary;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const updatePayload: Record<string, unknown> = { ...mutableFields };
      if (!m.activePlanId) updatePayload.activePlanId = deleteField();
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        memberId,
        ...mutableFields,
        ownerUid: uid,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cloudMembers/${memberId}`);
  }
}

export async function upsertSingleRequestInFirestore(r: DepositWithdrawRequest): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const requestId = safeDocId(r.id).slice(0, 80);
  const userId = safeDocId(r.userId).slice(0, 64);
  const amount = Number(r.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return;

  const ref = doc(db, 'cloudRequests', requestId);
  const mutableFields: Record<string, unknown> = {
    userId,
    type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
    amount,
    method: (r.method || 'DuitNow QR').slice(0, 100),
    status: r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
    updatedAt: serverTimestamp()
  };
  if (r.orderId) mutableFields.orderId = String(r.orderId).slice(0, 80);
  if (r.date) mutableFields.dateLabel = String(r.date).slice(0, 64);
  if (r.reference) mutableFields.reference = String(r.reference).slice(0, 200);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        requestId,
        ...mutableFields,
        ownerUid: uid,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `cloudRequests/${requestId}`);
  }
}

export async function deleteRequestInFirestore(requestId: string): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const safeId = safeDocId(requestId).slice(0, 80);
  try {
    await deleteDoc(doc(db, 'cloudRequests', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cloudRequests/${safeId}`);
  }
  try {
    await deleteDoc(doc(db, 'publicPaymentRequests', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicPaymentRequests/${safeId}`);
  }
}

export async function deleteMemberInFirestore(
  memberId: string,
  knownRequestIds: string[] = []
): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const safeId = safeDocId(memberId);
  try {
    await deleteDoc(doc(db, 'cloudMembers', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `cloudMembers/${safeId}`);
  }
  try {
    await deleteDoc(doc(db, 'publicRegistrations', safeId.slice(0, 40)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicRegistrations/${safeId}`);
  }

  // Delete all known and cloud-indexed payment requests belonging to this user
  const reqIdsToDelete = new Set<string>(
    knownRequestIds.map((id) => safeDocId(id).slice(0, 80)).filter(Boolean)
  );
  try {
    const cloudSnap = await getDocs(
      query(collection(db, 'cloudRequests'), where('userId', '==', safeId), limit(200))
    );
    cloudSnap.forEach((d) => reqIdsToDelete.add(d.id));
  } catch {
    // non-fatal during cascade cleanup
  }
  try {
    const pubSnap = await getDocs(
      query(
        collection(db, 'publicPaymentRequests'),
        where('userId', '==', safeId.slice(0, 40)),
        limit(200)
      )
    );
    pubSnap.forEach((d) => reqIdsToDelete.add(d.id));
  } catch {
    // non-fatal during cascade cleanup
  }

  const ids = Array.from(reqIdsToDelete);
  for (let i = 0; i < ids.length; i += 100) {
    const slice = ids.slice(i, i + 100);
    const batch = writeBatch(db);
    for (const rid of slice) {
      batch.delete(doc(db, 'cloudRequests', rid));
      batch.delete(doc(db, 'publicPaymentRequests', rid));
    }
    try {
      await batch.commit();
    } catch {
      // non-fatal if individual doc already deleted
    }
  }

  await deleteSupportMessagesForUserInFirestore(safeId);
}

export async function submitSupportMessageToFirestore(msg: SupportChatMessage): Promise<boolean> {
  const messageId = safeDocId(msg.id).slice(0, 80);
  const userId = safeDocId(msg.userId || '').slice(0, 40);
  const text = String(msg.text || '').trim().slice(0, 1000);
  if (messageId.length < 4 || userId.length < 2 || text.length < 1) return false;
  const isAdminSender = msg.sender === 'admin';
  if (isAdminSender && !auth.currentUser?.uid) return false;

  const payload: Record<string, unknown> = {
    messageId,
    userId,
    sender: isAdminSender ? 'admin' : 'user',
    senderName: String(msg.senderName || (isAdminSender ? 'RGF Admin' : userId)).trim().slice(0, 120),
    text,
    timeLabel: String(msg.timestamp || '').slice(0, 32),
    readByAdmin: isAdminSender ? true : false,
    readByUser: isAdminSender ? false : true,
    isChatInvite: isAdminSender ? Boolean(msg.isChatInvite) : false,
    createdAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'publicSupportMessages', messageId), payload);
    return true;
  } catch {
    return false;
  }
}

export async function markSupportMessagesReadInFirestore(
  messageIds: string[],
  by: 'admin' | 'user'
): Promise<void> {
  if (!auth.currentUser?.uid || messageIds.length === 0) return;
  const uniqueIds = Array.from(new Set(messageIds.map((id) => safeDocId(id).slice(0, 80)))).slice(0, 100);
  const field = by === 'admin' ? 'readByAdmin' : 'readByUser';
  const batch = writeBatch(db);
  for (const mid of uniqueIds) {
    batch.update(doc(db, 'publicSupportMessages', mid), {
      [field]: true,
      updatedAt: serverTimestamp()
    });
  }
  try {
    await batch.commit();
  } catch {
    // non-fatal if doc was deleted or only exists locally
  }
}

export async function deleteSupportMessagesForUserInFirestore(userId: string): Promise<void> {
  if (!auth.currentUser?.uid) return;
  const safeUid = safeDocId(userId).slice(0, 40);
  if (safeUid.length < 2) return;
  try {
    const snap = await getDocs(
      query(collection(db, 'publicSupportMessages'), where('userId', '==', safeUid), limit(200))
    );
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 100) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + 100)) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
  } catch {
    // non-fatal during cleanup
  }
}

export function subscribeAdminLiveInbox(
  callbacks: {
    onMembers: (members: ManagedUser[], source: 'publicRegistrations' | 'cloudMembers') => void;
    onRequests: (reqs: DepositWithdrawRequest[], source: 'publicPaymentRequests' | 'cloudRequests') => void;
    onSupportMessages?: (messages: SupportChatMessage[]) => void;
    onError?: (err: unknown) => void;
  }
): () => void {
  if (!auth.currentUser?.uid) return () => {};
  const unsubs: Unsubscribe[] = [];

  try {
    const qPubRegs = query(
      collection(db, 'publicRegistrations'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );
    unsubs.push(
      onSnapshot(
        qPubRegs,
        (snap) => {
          const members: ManagedUser[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            members.push({
              id: String(d.memberId || docSnap.id),
              fullName: String(d.fullName || 'Member'),
              email: String(d.email || ''),
              phone: String(d.phone || '+60'),
              walletBalance: 0,
              totalEarnings: 0,
              activePlanId: d.activePlanId ? String(d.activePlanId) : null,
              status: 'active',
              createdAt: String(d.registeredDate || 'Cloud Registered'),
              referralCode: d.referralCode ? String(d.referralCode) : undefined,
              avatarLogo: d.avatarLogo ? String(d.avatarLogo) : undefined,
              spinCredits: 0,
              totalSpinsUsed: 0,
              freeTaskUsed: false
            });
          });
          if (members.length > 0) callbacks.onMembers(members, 'publicRegistrations');
        },
        (error) => {
          callbacks.onError?.(error);
          try {
            handleFirestoreError(error, OperationType.LIST, 'publicRegistrations');
          } catch {
            // logged cleanly
          }
        }
      )
    );
  } catch (err) {
    callbacks.onError?.(err);
  }

  try {
    const qPubReqs = query(
      collection(db, 'publicPaymentRequests'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );
    unsubs.push(
      onSnapshot(
        qPubReqs,
        (snap) => {
          const reqs: DepositWithdrawRequest[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            reqs.push({
              id: String(d.requestId || docSnap.id),
              orderId: d.orderId ? String(d.orderId) : undefined,
              userId: String(d.userId || ''),
              userName: d.userName ? String(d.userName) : undefined,
              userPhone: d.userPhone ? String(d.userPhone) : undefined,
              type: d.type === 'withdraw' ? 'withdraw' : 'deposit',
              amount: Number(d.amount) || 0,
              method: String(d.method || 'DuitNow QR'),
              status:
                d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
              date: String(d.dateLabel || ''),
              dateKey: d.dateKey ? String(d.dateKey) : undefined,
              reference: d.reference ? String(d.reference) : undefined
            });
          });
          if (reqs.length > 0) callbacks.onRequests(reqs, 'publicPaymentRequests');
        },
        (error) => {
          callbacks.onError?.(error);
          try {
            handleFirestoreError(error, OperationType.LIST, 'publicPaymentRequests');
          } catch {
            // logged cleanly
          }
        }
      )
    );
  } catch (err) {
    callbacks.onError?.(err);
  }

  try {
    const qMembers = query(
      collection(db, 'cloudMembers'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );
    unsubs.push(
      onSnapshot(
        qMembers,
        (snap) => {
          const members: ManagedUser[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            members.push({
              id: String(d.memberId || docSnap.id),
              fullName: String(d.fullName || 'Member'),
              email: String(d.email || ''),
              phone: String(d.phone || '+60'),
              walletBalance: Number(d.walletBalance) || 0,
              totalEarnings: Number(d.totalEarnings) || 0,
              activePlanId: d.activePlanId ? String(d.activePlanId) : null,
              status: d.status === 'banned' ? 'banned' : 'active',
              createdAt: String(d.registeredDate || 'Cloud Backup'),
              referralCode: d.referralCode ? String(d.referralCode) : undefined,
              spinCredits: typeof d.spinCredits === 'number' ? d.spinCredits : 0,
              totalSpinsUsed: typeof d.totalSpinsUsed === 'number' ? d.totalSpinsUsed : 0,
              freeTaskUsed: Boolean(d.freeTaskUsed),
              realName: d.realName ? String(d.realName) : undefined,
              realNameVerified: Boolean(d.realNameVerified),
              boundAccounts: decodeBoundAccountsSummary(d.boundAccountsSummary, String(d.memberId || docSnap.id))
            });
          });
          if (members.length > 0) callbacks.onMembers(members, 'cloudMembers');
        },
        (error) => {
          callbacks.onError?.(error);
          try {
            handleFirestoreError(error, OperationType.LIST, 'cloudMembers');
          } catch {
            // logged cleanly
          }
        }
      )
    );
  } catch (err) {
    callbacks.onError?.(err);
  }

  try {
    const qCloudReqs = query(
      collection(db, 'cloudRequests'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );
    unsubs.push(
      onSnapshot(
        qCloudReqs,
        (snap) => {
          const reqs: DepositWithdrawRequest[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            reqs.push({
              id: String(d.requestId || docSnap.id),
              orderId: d.orderId ? String(d.orderId) : undefined,
              userId: String(d.userId || ''),
              type: d.type === 'withdraw' ? 'withdraw' : 'deposit',
              amount: Number(d.amount) || 0,
              method: String(d.method || 'DuitNow QR'),
              status:
                d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
              date: String(d.dateLabel || ''),
              reference: d.reference ? String(d.reference) : undefined
            });
          });
          if (reqs.length > 0) callbacks.onRequests(reqs, 'cloudRequests');
        },
        (error) => {
          callbacks.onError?.(error);
          try {
            handleFirestoreError(error, OperationType.LIST, 'cloudRequests');
          } catch {
            // logged cleanly
          }
        }
      )
    );
  } catch (err) {
    callbacks.onError?.(err);
  }

  try {
    const qSupport = query(
      collection(db, 'publicSupportMessages'),
      orderBy('createdAt', 'desc'),
      limit(500)
    );
    unsubs.push(
      onSnapshot(
        qSupport,
        (snap) => {
          if (!callbacks.onSupportMessages) return;
          const msgs: SupportChatMessage[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            msgs.push({
              id: String(d.messageId || docSnap.id),
              userId: d.userId ? String(d.userId) : undefined,
              sender: d.sender === 'admin' ? 'admin' : 'user',
              senderName: String(d.senderName || 'Member'),
              text: String(d.text || ''),
              timestamp: String(d.timeLabel || ''),
              readByAdmin: Boolean(d.readByAdmin),
              readByUser: Boolean(d.readByUser),
              isChatInvite: Boolean(d.isChatInvite)
            });
          });
          if (msgs.length > 0) callbacks.onSupportMessages(msgs.reverse());
        },
        (error) => {
          callbacks.onError?.(error);
          try {
            handleFirestoreError(error, OperationType.LIST, 'publicSupportMessages');
          } catch {
            // logged cleanly
          }
        }
      )
    );
  } catch (err) {
    callbacks.onError?.(err);
  }

  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // ignore
      }
    }
  };
}

export async function backupAllUsersToFirestore(
  members: ManagedUser[],
  requests: DepositWithdrawRequest[]
): Promise<{ memberCount: number; requestCount: number; backupId: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google Admin first to back up to Firebase Cloud.');
  }

  // Fetch existing doc IDs once so repeat backups use update (preserving immutable createdAt/ownerUid)
  const existingMemberIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, 'cloudMembers'), limit(1000)));
    existingSnap.forEach((d) => existingMemberIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudMembers');
  }

  const existingRequestIds = new Set<string>();
  try {
    const existingSnap = await getDocs(query(collection(db, 'cloudRequests'), limit(1000)));
    existingSnap.forEach((d) => existingRequestIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudRequests');
  }

  const chunkSize = 150;
  let memberCount = 0;
  for (let i = 0; i < members.length; i += chunkSize) {
    const slice = members.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const m of slice) {
      const memberId = safeDocId(m.id);
      const ref = doc(db, 'cloudMembers', memberId);
      const mutableFields: Record<string, unknown> = {
        fullName: (m.fullName || 'Member').slice(0, 120),
        email: (m.email || '').slice(0, 160),
        phone: (m.phone || '').slice(0, 40),
        walletBalance: Math.max(0, Number(m.walletBalance) || 0),
        totalEarnings: Math.max(0, Number(m.totalEarnings) || 0),
        status: m.status === 'banned' ? 'banned' : 'active',
        freeTaskUsed: Boolean(m.freeTaskUsed),
        updatedAt: serverTimestamp()
      };
      if (m.activePlanId) mutableFields.activePlanId = m.activePlanId.slice(0, 64);
      if (m.referralCode) mutableFields.referralCode = m.referralCode.slice(0, 64);
      if (m.createdAt) mutableFields.registeredDate = String(m.createdAt).slice(0, 64);
      if (typeof m.spinCredits === 'number') mutableFields.spinCredits = Math.max(0, m.spinCredits);
      if (typeof m.totalSpinsUsed === 'number') mutableFields.totalSpinsUsed = Math.max(0, m.totalSpinsUsed);
      if (m.realName) mutableFields.realName = m.realName.slice(0, 120);
      if (typeof m.realNameVerified === 'boolean') mutableFields.realNameVerified = m.realNameVerified;
      const boundSummary = encodeBoundAccountsSummary(m.boundAccounts);
      if (boundSummary) mutableFields.boundAccountsSummary = boundSummary;

      if (existingMemberIds.has(memberId)) {
        batch.update(ref, mutableFields);
      } else {
        batch.set(ref, {
          memberId,
          ...mutableFields,
          ownerUid: uid,
          createdAt: serverTimestamp()
        });
      }
      memberCount += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'cloudMembers');
    }
  }

  let requestCount = 0;
  const recentReqs = requests.slice(0, 800);
  for (let i = 0; i < recentReqs.length; i += chunkSize) {
    const slice = recentReqs.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const r of slice) {
      const requestId = safeDocId(r.id);
      const userId = safeDocId(r.userId);
      const amount = Number(r.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) continue;
      const ref = doc(db, 'cloudRequests', requestId);
      const mutableFields: Record<string, unknown> = {
        userId,
        type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount,
        method: (r.method || 'DuitNow QR').slice(0, 100),
        status: r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
        updatedAt: serverTimestamp()
      };
      if (r.orderId) mutableFields.orderId = String(r.orderId).slice(0, 80);
      if (r.date) mutableFields.dateLabel = String(r.date).slice(0, 64);
      if (r.reference) mutableFields.reference = String(r.reference).slice(0, 200);

      if (existingRequestIds.has(requestId)) {
        batch.update(ref, mutableFields);
      } else {
        batch.set(ref, {
          requestId,
          ...mutableFields,
          ownerUid: uid,
          createdAt: serverTimestamp()
        });
      }
      requestCount += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'cloudRequests');
    }
  }

  const backupId = `BKP-${Date.now()}`;
  try {
    await setDoc(doc(db, 'cloudBackups', backupId), {
      backupId,
      memberCount,
      requestCount,
      ownerUid: uid,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `cloudBackups/${backupId}`);
  }

  return { memberCount, requestCount, backupId };
}

export async function restoreUsersFromFirestore(): Promise<{
  members: ManagedUser[];
  requests: DepositWithdrawRequest[];
  supportMessages: SupportChatMessage[];
}> {
  if (!auth.currentUser?.uid) {
    throw new Error('Sign in with Google Admin first to restore from Firebase Cloud.');
  }

  const membersMap = new Map<string, ManagedUser>();
  try {
    const snap = await getDocs(
      query(collection(db, 'publicRegistrations'), orderBy('createdAt', 'desc'), limit(1000))
    );
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const id = String(d.memberId || docSnap.id);
      membersMap.set(id, {
        id,
        fullName: String(d.fullName || 'Member'),
        email: String(d.email || ''),
        phone: String(d.phone || '+60'),
        walletBalance: 0,
        totalEarnings: 0,
        activePlanId: d.activePlanId ? String(d.activePlanId) : null,
        status: 'active',
        createdAt: String(d.registeredDate || 'Cloud Registered'),
        referralCode: d.referralCode ? String(d.referralCode) : undefined,
        avatarLogo: d.avatarLogo ? String(d.avatarLogo) : undefined,
        spinCredits: 0,
        totalSpinsUsed: 0,
        freeTaskUsed: false
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicRegistrations');
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'cloudMembers'), orderBy('createdAt', 'desc'), limit(1000))
    );
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const id = String(d.memberId || docSnap.id);
      membersMap.set(id, {
        ...(membersMap.get(id) || {}),
        id,
        fullName: String(d.fullName || 'Member'),
        email: String(d.email || ''),
        phone: String(d.phone || '+60'),
        walletBalance: Number(d.walletBalance) || 0,
        totalEarnings: Number(d.totalEarnings) || 0,
        activePlanId: d.activePlanId ? String(d.activePlanId) : null,
        status: d.status === 'banned' ? 'banned' : 'active',
        createdAt: String(d.registeredDate || 'Cloud Backup'),
        referralCode: d.referralCode ? String(d.referralCode) : undefined,
        spinCredits: typeof d.spinCredits === 'number' ? d.spinCredits : 0,
        totalSpinsUsed: typeof d.totalSpinsUsed === 'number' ? d.totalSpinsUsed : 0,
        freeTaskUsed: Boolean(d.freeTaskUsed),
        realName: d.realName ? String(d.realName) : undefined,
        realNameVerified: Boolean(d.realNameVerified),
        boundAccounts: decodeBoundAccountsSummary(d.boundAccountsSummary, id) || membersMap.get(id)?.boundAccounts
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudMembers');
  }

  const reqsMap = new Map<string, DepositWithdrawRequest>();
  try {
    const snap = await getDocs(
      query(collection(db, 'publicPaymentRequests'), orderBy('createdAt', 'desc'), limit(1000))
    );
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const id = String(d.requestId || docSnap.id);
      reqsMap.set(id, {
        id,
        orderId: d.orderId ? String(d.orderId) : undefined,
        userId: String(d.userId || ''),
        userName: d.userName ? String(d.userName) : undefined,
        userPhone: d.userPhone ? String(d.userPhone) : undefined,
        type: d.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount: Number(d.amount) || 0,
        method: String(d.method || 'DuitNow QR'),
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        date: String(d.dateLabel || ''),
        dateKey: d.dateKey ? String(d.dateKey) : undefined,
        reference: d.reference ? String(d.reference) : undefined
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicPaymentRequests');
  }

  try {
    const snap = await getDocs(
      query(collection(db, 'cloudRequests'), orderBy('createdAt', 'desc'), limit(1000))
    );
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const id = String(d.requestId || docSnap.id);
      reqsMap.set(id, {
        ...(reqsMap.get(id) || {}),
        id,
        orderId: d.orderId ? String(d.orderId) : undefined,
        userId: String(d.userId || ''),
        type: d.type === 'withdraw' ? 'withdraw' : 'deposit',
        amount: Number(d.amount) || 0,
        method: String(d.method || 'DuitNow QR'),
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        date: String(d.dateLabel || ''),
        reference: d.reference ? String(d.reference) : undefined
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudRequests');
  }

  const supportMessages: SupportChatMessage[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, 'publicSupportMessages'), orderBy('createdAt', 'desc'), limit(500))
    );
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      supportMessages.push({
        id: String(d.messageId || docSnap.id),
        userId: d.userId ? String(d.userId) : undefined,
        sender: d.sender === 'admin' ? 'admin' : 'user',
        senderName: String(d.senderName || 'Member'),
        text: String(d.text || ''),
        timestamp: String(d.timeLabel || ''),
        readByAdmin: Boolean(d.readByAdmin),
        readByUser: Boolean(d.readByUser),
        isChatInvite: Boolean(d.isChatInvite)
      });
    });
    supportMessages.reverse();
  } catch {
    // non-fatal if collection empty/newly added
  }

  return {
    members: Array.from(membersMap.values()),
    requests: Array.from(reqsMap.values()),
    supportMessages
  };
}
