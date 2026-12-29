import { initializeApp } from 'firebase/app';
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
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { DepositWithdrawRequest, ManagedUser } from '../types/rgf';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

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

function safeDocId(raw: string): string {
  return (raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64) || `DOC-${Date.now()}`;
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
  const recentReqs = requests.slice(0, 300);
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
}> {
  if (!auth.currentUser?.uid) {
    throw new Error('Sign in with Google Admin first to restore from Firebase Cloud.');
  }

  const members: ManagedUser[] = [];
  try {
    const snap = await getDocs(query(collection(db, 'cloudMembers'), limit(500)));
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
        realNameVerified: Boolean(d.realNameVerified)
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudMembers');
  }

  const requests: DepositWithdrawRequest[] = [];
  try {
    const snap = await getDocs(query(collection(db, 'cloudRequests'), limit(500)));
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      requests.push({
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
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cloudRequests');
  }

  return { members, requests };
}
