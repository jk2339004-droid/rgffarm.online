import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  DepositWithdrawRequest,
  InvestmentTier,
  ManagedUser
} from '../types/rgf';
import {
  backupAllUsersToFirestore,
  restoreUsersFromFirestore,
  signInFirebaseAdminWithGoogle,
  signOutFirebaseAdmin,
  subscribeFirebaseAdminAuth
} from '../lib/firebase';

interface AdminCloudUsersBarProps {
  managedUsers: ManagedUser[];
  requests: DepositWithdrawRequest[];
  tiers: InvestmentTier[];
  merchantAdminToken: string | null;
  serverUserCount: number | null;
  localOnlyUserCount: number;
  serverSyncing: boolean;
  lastServerSyncAt: string | null;
  serverSyncError: string;
  onRefreshServerUsers: () => void;
  onRescueLocalUsers: () => void;
  onRestoreCloudData: (members: ManagedUser[], cloudReqs: DepositWithdrawRequest[]) => void;
  showToast: (msg: string) => void;
}

function parseFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) {
      if (String(parsed.error).includes('permission')) {
        return 'Access denied: Sign in with your verified Admin Google account (jk2339004@gmail.com).';
      }
      return String(parsed.error);
    }
  } catch {
    // not JSON
  }
  if (raw.includes('popup-closed-by-user')) return 'Google sign-in popup was closed.';
  if (raw.includes('insufficient permissions')) {
    return 'Access denied: Sign in with your verified Admin Google account (jk2339004@gmail.com).';
  }
  return raw.slice(0, 180);
}

export const AdminCloudUsersBar: React.FC<AdminCloudUsersBarProps> = ({
  managedUsers,
  requests,
  tiers,
  merchantAdminToken,
  serverUserCount,
  localOnlyUserCount,
  serverSyncing,
  lastServerSyncAt,
  serverSyncError,
  onRefreshServerUsers,
  onRescueLocalUsers,
  onRestoreCloudData,
  showToast
}) => {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [cloudBusy, setCloudBusy] = useState<'signin' | 'backup' | 'restore' | null>(null);
  const [cloudError, setCloudError] = useState<string>('');
  const [lastCloudInfo, setLastCloudInfo] = useState<string>('');
  const [showDbDetails, setShowDbDetails] = useState<boolean>(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeFirebaseAdminAuth((u) => setFbUser(u));
    return () => unsub();
  }, []);

  const stats = useMemo(() => {
    const paidIds = new Set(tiers.filter((t) => t.minAmount > 0).map((t) => t.id));
    let active = 0;
    let banned = 0;
    let paid = 0;
    for (const u of managedUsers) {
      if (u.status === 'banned') banned += 1;
      else active += 1;
      if (u.activePlanId && paidIds.has(u.activePlanId)) paid += 1;
    }
    return {
      total: managedUsers.length,
      active,
      banned,
      paid,
      free: Math.max(0, managedUsers.length - paid)
    };
  }, [managedUsers, tiers]);

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    showToast(`${label} copied!`);
  };

  const handleExportUsersBackupJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      firebaseProjectId: firebaseConfig.projectId,
      firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
      totalUsers: managedUsers.length,
      totalRequests: requests.length,
      users: managedUsers.map((u) => ({
        ...u,
        loginPassword: u.loginPassword ? '[REDACTED]' : undefined
      })),
      requests
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rgf-users-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded backup JSON (${managedUsers.length} users, ${requests.length} requests).`);
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawUsers = Array.isArray(parsed?.users) ? parsed.users : [];
      const rawReqs = Array.isArray(parsed?.requests) ? parsed.requests : [];
      const validUsers: ManagedUser[] = rawUsers
        .filter((u: Partial<ManagedUser>) => u && typeof u.id === 'string' && u.id.trim().length >= 2)
        .map((u: Partial<ManagedUser>) => ({
          id: String(u.id),
          fullName: String(u.fullName || 'Member'),
          email: String(u.email || ''),
          phone: String(u.phone || '+60'),
          walletBalance: Math.max(0, Number(u.walletBalance) || 0),
          totalEarnings: Math.max(0, Number(u.totalEarnings) || 0),
          activePlanId: u.activePlanId ? String(u.activePlanId) : null,
          status: u.status === 'banned' ? 'banned' : 'active',
          createdAt: String(u.createdAt || 'Imported Backup'),
          referralCode: u.referralCode ? String(u.referralCode) : undefined,
          spinCredits: Math.max(0, Number(u.spinCredits) || 0),
          totalSpinsUsed: Math.max(0, Number(u.totalSpinsUsed) || 0),
          freeTaskUsed: Boolean(u.freeTaskUsed),
          boundAccounts: Array.isArray(u.boundAccounts) ? u.boundAccounts : [],
          paidSpinPlanIdsClaimed: Array.isArray(u.paidSpinPlanIdsClaimed)
            ? u.paidSpinPlanIdsClaimed
            : [],
          realName: u.realName ? String(u.realName) : undefined,
          realNameVerified: Boolean(u.realNameVerified)
        }));
      const validReqs: DepositWithdrawRequest[] = rawReqs
        .filter((r: Partial<DepositWithdrawRequest>) => r && typeof r.id === 'string' && typeof r.userId === 'string')
        .map((r: Partial<DepositWithdrawRequest>) => ({
          id: String(r.id),
          orderId: r.orderId ? String(r.orderId) : undefined,
          userId: String(r.userId),
          type: r.type === 'withdraw' ? 'withdraw' : 'deposit',
          amount: Math.max(0, Number(r.amount) || 0),
          method: String(r.method || 'DuitNow QR'),
          status: r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
          date: String(r.date || ''),
          reference: r.reference ? String(r.reference) : undefined
        }));
      if (validUsers.length === 0 && validReqs.length === 0) {
        showToast('No valid users or requests found in this JSON file.');
        return;
      }
      onRestoreCloudData(validUsers, validReqs);
      showToast(`Imported ${validUsers.length} users & ${validReqs.length} requests from JSON backup!`);
    } catch {
      showToast('Invalid JSON backup file. Please select a valid rgf-users-backup JSON file.');
    }
  };

  const handleGoogleSignIn = async () => {
    setCloudError('');
    setCloudBusy('signin');
    try {
      const u = await signInFirebaseAdminWithGoogle();
      showToast(`Connected Google Cloud Admin: ${u.email || u.displayName || 'Admin'}`);
    } catch (err) {
      setCloudError(parseFriendlyError(err));
    } finally {
      setCloudBusy(null);
    }
  };

  const handleCloudBackup = async () => {
    setCloudError('');
    setCloudBusy('backup');
    try {
      const res = await backupAllUsersToFirestore(managedUsers, requests);
      const stamp = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      setLastCloudInfo(`Backed up ${res.memberCount} users & ${res.requestCount} requests at ${stamp}`);
      showToast(`Cloud backup complete! Saved ${res.memberCount} users to Firebase Firestore.`);
    } catch (err) {
      setCloudError(parseFriendlyError(err));
    } finally {
      setCloudBusy(null);
    }
  };

  const handleCloudRestore = async () => {
    setCloudError('');
    setCloudBusy('restore');
    try {
      const res = await restoreUsersFromFirestore();
      onRestoreCloudData(res.members, res.requests);
      const stamp = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      setLastCloudInfo(`Restored ${res.members.length} users & ${res.requests.length} requests at ${stamp}`);
    } catch (err) {
      setCloudError(parseFriendlyError(err));
    } finally {
      setCloudBusy(null);
    }
  };

  return (
    <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
        <div>
          <h2 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#16a34a]" />
            <span>Database, Registered Users &amp; Cloud Backup Center</span>
          </h2>
          <p className="text-[11px] text-[#5c7264] mt-0.5">
            Connected to <strong>Google Firebase Cloud Firestore</strong> (not SQL, not Cloudflare) + automatic server backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-[#e0f2fe] text-[#0369a1] inline-flex items-center gap-1">
            <Cloud className="w-3.5 h-3.5" />
            <span>{fbUser ? 'Firebase Connected' : 'Firebase Ready'}</span>
          </span>
          {merchantAdminToken ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] text-[#15803d] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Server DB Linked ({serverUserCount ?? stats.total})</span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#92400e] inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Unlock Server below to sync devices</span>
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center tabular-nums">
        <div className="rounded-xl border border-[#cde0d1] bg-[#f0fdf4] p-2.5">
          <p className="text-xl font-extrabold text-[#14532d]">{stats.total}</p>
          <p className="text-[11px] font-bold text-[#3f5949]">Total Registered</p>
        </div>
        <div className="rounded-xl border border-[#e4ece6] bg-[#f7f9f5] p-2.5">
          <p className="text-xl font-extrabold text-[#15803d]">{stats.active}</p>
          <p className="text-[11px] font-bold text-[#5c7264]">Active</p>
        </div>
        <div className="rounded-xl border border-[#e4ece6] bg-[#f7f9f5] p-2.5">
          <p className="text-xl font-extrabold text-[#0369a1]">{stats.paid}</p>
          <p className="text-[11px] font-bold text-[#5c7264]">Paid Plans</p>
        </div>
        <div className="rounded-xl border border-[#e4ece6] bg-[#f7f9f5] p-2.5">
          <p className="text-xl font-extrabold text-[#334155]">{stats.free}</p>
          <p className="text-[11px] font-bold text-[#5c7264]">Free Members</p>
        </div>
        <div className="rounded-xl border border-[#e4ece6] bg-[#f7f9f5] p-2.5">
          <p className="text-xl font-extrabold text-[#b91c1c]">{stats.banned}</p>
          <p className="text-[11px] font-bold text-[#5c7264]">Banned</p>
        </div>
        <div
          className={`rounded-xl border p-2.5 ${
            localOnlyUserCount > 0
              ? 'border-[#fcd34d] bg-[#fffbeb]'
              : 'border-[#e4ece6] bg-[#f7f9f5]'
          }`}
        >
          <p
            className={`text-xl font-extrabold ${
              localOnlyUserCount > 0 ? 'text-[#b45309]' : 'text-[#5c7264]'
            }`}
          >
            {localOnlyUserCount}
          </p>
          <p className="text-[11px] font-bold text-[#5c7264]">Browser-Only</p>
        </div>
      </div>

      {/* Connected Firebase & Database Details */}
      <div className="rounded-xl border border-[#bae6fd] bg-[#f0f9ff] p-3 space-y-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-[#0c4a6e] flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-[#0284c7]" />
            <span>Where Is My Database? (Firebase Info)</span>
          </p>
          <button
            type="button"
            onClick={() => setShowDbDetails((prev) => !prev)}
            className="font-bold text-[#0369a1] hover:underline"
          >
            {showDbDetails ? 'Hide' : 'Show'}
          </button>
        </div>
        {showDbDetails && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[#0f172a]">
            <div className="bg-white/90 border border-[#e0f2fe] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#64748b] block">
                  Database Type (NOT SQL / NOT Cloudflare)
                </span>
                <span className="font-extrabold text-[#0c4a6e] block truncate">
                  Google Firebase Cloud Firestore (NoSQL)
                </span>
              </div>
            </div>
            <div className="bg-white/90 border border-[#e0f2fe] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#64748b] block">
                  Firebase Project ID
                </span>
                <span className="font-mono font-extrabold text-[#0c4a6e] block truncate">
                  {firebaseConfig.projectId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyText(firebaseConfig.projectId, 'Firebase Project ID')}
                className="p-1.5 rounded-md hover:bg-[#e0f2fe] text-[#0369a1] shrink-0"
                title="Copy Project ID"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="bg-white/90 border border-[#e0f2fe] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#64748b] block">
                  Firestore Database Name
                </span>
                <span className="font-mono font-bold text-[#0c4a6e] block truncate">
                  {firebaseConfig.firestoreDatabaseId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => copyText(firebaseConfig.firestoreDatabaseId, 'Database Name')}
                className="p-1.5 rounded-md hover:bg-[#e0f2fe] text-[#0369a1] shrink-0"
                title="Copy Database Name"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="bg-white/90 border border-[#e0f2fe] rounded-lg px-2.5 py-2">
              <span className="text-[10px] font-bold text-[#64748b] block">
                Authorized Admin Google Account
              </span>
              <span className="font-mono font-bold text-[#14532d] block truncate">
                jk2339004@gmail.com
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Server & JSON Backup Action Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRefreshServerUsers}
          disabled={!merchantAdminToken || serverSyncing}
          className="px-3 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${serverSyncing ? 'animate-spin' : ''}`} />
          <span>{serverSyncing ? 'Syncing...' : 'Refresh Live Users'}</span>
        </button>

        <button
          type="button"
          onClick={onRescueLocalUsers}
          disabled={!merchantAdminToken || serverSyncing}
          className="px-3 py-2 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          <span>
            Rescue Browser Users{localOnlyUserCount > 0 ? ` (${localOnlyUserCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={handleExportUsersBackupJson}
          className="px-3 py-2 rounded-xl bg-[#edf4ee] hover:bg-[#dcfce7] border border-[#cde0d1] text-[#14532d] text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Backup (JSON)</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3 py-2 rounded-xl bg-white hover:bg-[#f7f9f5] border border-[#cde0d1] text-[#132a1c] text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5 text-[#16a34a]" />
          <span>Import Backup (JSON)</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImportJsonFile(e)}
          className="hidden"
        />

        {lastServerSyncAt && (
          <span className="text-[11px] text-[#5c7264] font-semibold ml-auto">
            Last server sync: {lastServerSyncAt}
          </span>
        )}
      </div>

      {serverSyncError && (
        <div className="text-[11px] font-bold text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2">
          {serverSyncError}
        </div>
      )}

      {/* Firebase Cloud Firestore Backup / Restore Row */}
      <div className="border-t border-[#e4ece6] pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Cloud className="w-4 h-4 text-[#0284c7] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#132a1c] truncate">
              Firebase Cloud Firestore Backup &amp; Restore
              {fbUser ? ` · ${fbUser.email || 'Signed In'}` : ''}
            </p>
            <p className="text-[11px] text-[#5c7264] truncate">
              {lastCloudInfo ||
                'Works directly from browser even if server backend is offline (zero passwords stored in cloud).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!fbUser ? (
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={cloudBusy !== null}
              className="px-3 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{cloudBusy === 'signin' ? 'Connecting...' : 'Google Admin Sign In'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void handleCloudBackup()}
                disabled={cloudBusy !== null}
                className="px-3 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>{cloudBusy === 'backup' ? 'Backing Up...' : 'Backup to Cloud'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCloudRestore()}
                disabled={cloudBusy !== null}
                className="px-3 py-2 rounded-xl bg-[#e0f2fe] hover:bg-[#bae6fd] border border-[#7dd3fc] disabled:opacity-60 text-[#0c4a6e] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>{cloudBusy === 'restore' ? 'Restoring...' : 'Restore from Cloud'}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOutFirebaseAdmin()}
                title="Sign out of Google Cloud Admin"
                className="p-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#475569]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {cloudError && (
        <div className="text-[11px] font-bold text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2">
          {cloudError}
        </div>
      )}
    </div>
  );
};
