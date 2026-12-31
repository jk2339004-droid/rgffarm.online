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
  ExternalLink,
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
  ManagedUser,
  SupportChatMessage
} from '../types/rgf';
import {
  backupAllUsersToFirestore,
  restoreUsersFromFirestore,
  signInFirebaseAdminWithGoogle,
  signOutFirebaseAdmin,
  subscribeFirebaseAdminAuth
} from '../lib/firebase';
import {
  claimMerchantAdminPassword,
  fetchMerchantAdminStatus,
  loginMerchantAdmin
} from '../utils/merchantApi';
import { fetchServerHealthStatus, importAdminUsersToServer } from '../utils/userDbApi';

interface AdminCloudUsersBarProps {
  managedUsers: ManagedUser[];
  requests: DepositWithdrawRequest[];
  supportMessages?: SupportChatMessage[];
  tiers: InvestmentTier[];
  merchantAdminToken: string | null;
  serverUserCount: number | null;
  localOnlyUserCount: number;
  serverSyncing: boolean;
  lastServerSyncAt: string | null;
  serverSyncError: string;
  onRefreshServerUsers: () => void;
  onRescueLocalUsers: () => void;
  onRestoreCloudData: (
    members: ManagedUser[],
    cloudReqs: DepositWithdrawRequest[],
    cloudMessages?: SupportChatMessage[]
  ) => void;
  onServerTokenObtained?: (token: string) => void;
  showToast: (msg: string) => void;
}

function parseFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain not authorized for Google Sign-In (${host}). Add this domain in Firebase Console -> Authentication -> Settings -> Authorized domains, or open the main ais-dev app link.`;
  }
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
  supportMessages = [],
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
  onServerTokenObtained,
  showToast
}) => {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [cloudBusy, setCloudBusy] = useState<'signin' | 'backup' | 'restore' | null>(null);
  const [cloudError, setCloudError] = useState<string>('');
  const [unauthorizedHost, setUnauthorizedHost] = useState<string>('');
  const [lastCloudInfo, setLastCloudInfo] = useState<string>('');
  const [serverHealth, setServerHealth] = useState<{
    checked: boolean;
    reachable: boolean;
    sqlConfigured: boolean;
    sqlHydrated: boolean;
    usersCount: number;
    adminClaimed: boolean;
  }>({
    checked: false,
    reachable: false,
    sqlConfigured: false,
    sqlHydrated: false,
    usersCount: 0,
    adminClaimed: false
  });
  const [inlinePass, setInlinePass] = useState<string>('');
  const [inlineBusy, setInlineBusy] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeFirebaseAdminAuth((u) => setFbUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      const [h, st] = await Promise.all([
        fetchServerHealthStatus(),
        fetchMerchantAdminStatus(merchantAdminToken)
      ]);
      if (!cancelled) {
        setServerHealth({
          checked: true,
          reachable: h.reachable,
          sqlConfigured: h.sqlConfigured,
          sqlHydrated: h.sqlHydrated,
          usersCount: h.usersCount,
          adminClaimed: Boolean(st?.claimed)
        });
      }
    };
    void checkHealth();
    return () => {
      cancelled = true;
    };
  }, [merchantAdminToken, lastServerSyncAt]);

  const effectiveLocalOnlyCount = merchantAdminToken
    ? localOnlyUserCount
    : serverHealth.checked && serverHealth.reachable
    ? Math.max(0, managedUsers.length - serverHealth.usersCount)
    : 0;

  const handleInlineUnlockAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pass = inlinePass.trim();
    if (pass.length < 4) {
      setInlineError('Enter at least 4 characters.');
      return;
    }
    setInlineError('');
    setInlineBusy(true);
    try {
      const st = await fetchMerchantAdminStatus();
      if (!st) {
        setInlineError(
          'Backend server is offline on this preview link. Export JSON below & open the live ais-dev link.'
        );
        return;
      }
      const authRes = !st.claimed
        ? await claimMerchantAdminPassword(pass)
        : await loginMerchantAdmin(pass);
      if (!authRes.ok || !authRes.token) {
        setInlineError(authRes.error || 'Incorrect Server Admin password.');
        return;
      }
      const tok = authRes.token;
      onServerTokenObtained?.(tok);
      const saveRes = await importAdminUsersToServer(tok, managedUsers, requests, supportMessages);
      if (!saveRes.ok) {
        setInlineError(saveRes.error || 'Unlocked, but Cloud SQL save failed. Tap Save again.');
        return;
      }
      setInlinePass('');
      setServerHealth((prev) => ({
        ...prev,
        adminClaimed: true,
        usersCount: saveRes.totalUsers ?? prev.usersCount
      }));
      showToast(
        `Saved ALL permanently to Cloud SQL! ${saveRes.totalUsers ?? managedUsers.length} user(s), +${
          saveRes.requestsImported ?? 0
        } req(s), +${saveRes.messagesImported ?? 0} chat(s) — visible on ALL devices without Firebase!`
      );
      onRefreshServerUsers();
    } finally {
      setInlineBusy(false);
    }
  };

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
      totalSupportMessages: supportMessages.length,
      users: managedUsers.map((u) => ({
        ...u,
        loginPassword: u.loginPassword ? '[REDACTED]' : undefined
      })),
      requests,
      supportMessages
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rgf-users-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      `Downloaded backup JSON (${managedUsers.length} users, ${requests.length} requests, ${supportMessages.length} chats).`
    );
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
      const rawMsgs = Array.isArray(parsed?.supportMessages) ? parsed.supportMessages : [];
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
          banReason: u.banReason ? String(u.banReason) : undefined,
          createdAt: String(u.createdAt || 'Imported Backup'),
          fundPassword: u.fundPassword ? String(u.fundPassword) : undefined,
          avatarLogo: u.avatarLogo ? String(u.avatarLogo) : undefined,
          referralCode: u.referralCode ? String(u.referralCode) : undefined,
          spinCredits: Math.max(0, Number(u.spinCredits) || 0),
          totalSpinsUsed: Math.max(0, Number(u.totalSpinsUsed) || 0),
          freeTaskUsed: Boolean(u.freeTaskUsed),
          boundAccounts: Array.isArray(u.boundAccounts) ? u.boundAccounts : [],
          paidSpinPlanIdsClaimed: Array.isArray(u.paidSpinPlanIdsClaimed)
            ? u.paidSpinPlanIdsClaimed
            : [],
          realName: u.realName ? String(u.realName) : undefined,
          realNameVerified: Boolean(u.realNameVerified),
          validReferralsCount: Math.max(0, Number(u.validReferralsCount) || 0),
          teamSizeCount: Math.max(0, Number(u.teamSizeCount) || 0),
          managementRole: u.managementRole ? String(u.managementRole) : undefined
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
          dateKey: r.dateKey ? String(r.dateKey) : undefined,
          reference: r.reference ? String(r.reference) : undefined,
          receiptImage: typeof r.receiptImage === 'string' ? r.receiptImage : undefined
        }));
      const validMsgs: SupportChatMessage[] = rawMsgs
        .filter((m: Partial<SupportChatMessage>) => m && typeof m.id === 'string' && typeof m.text === 'string')
        .map((m: Partial<SupportChatMessage>) => ({
          id: String(m.id),
          userId: String(m.userId || ''),
          sender: m.sender === 'admin' ? 'admin' : 'user',
          senderName: String(m.senderName || 'Member'),
          text: String(m.text),
          timestamp: String(m.timestamp || ''),
          readByAdmin: Boolean(m.readByAdmin),
          readByUser: Boolean(m.readByUser),
          isChatInvite: Boolean(m.isChatInvite)
        }));
      if (validUsers.length === 0 && validReqs.length === 0 && validMsgs.length === 0) {
        showToast('No valid users, requests, or chats found in this JSON file.');
        return;
      }
      onRestoreCloudData(validUsers, validReqs, validMsgs);
      showToast(
        `Imported ${validUsers.length} users, ${validReqs.length} requests & ${validMsgs.length} chats from JSON backup!`
      );
    } catch {
      showToast('Invalid JSON backup file. Please select a valid rgf-users-backup JSON file.');
    }
  };

  const handleGoogleSignIn = async () => {
    setCloudError('');
    setUnauthorizedHost('');
    setCloudBusy('signin');
    try {
      const u = await signInFirebaseAdminWithGoogle();
      showToast(`Connected Google Cloud Admin: ${u.email || u.displayName || 'Admin'}`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('auth/unauthorized-domain') && typeof window !== 'undefined') {
        setUnauthorizedHost(window.location.hostname);
      }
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
      onRestoreCloudData(res.members, res.requests, res.supportMessages);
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
            <span>Registered Users, Requests &amp; Backup Center</span>
          </h2>
          <p className="text-[11px] text-[#5c7264] mt-0.5">
            All registrations, deposits, withdrawals, support messages, and settings save directly to the live database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span
            className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 ${
              fbUser ? 'bg-[#e0f2fe] text-[#0369a1]' : 'bg-[#f1f5f9] text-[#475569]'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>{fbUser ? 'Cloud Firestore Connected' : 'Cloud Sign-In Needed'}</span>
          </span>
          {serverHealth.checked && (
            <span
              className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 ${
                serverHealth.reachable && serverHealth.sqlConfigured
                  ? 'bg-[#dcfce7] text-[#15803d]'
                  : serverHealth.reachable
                  ? 'bg-[#fef3c7] text-[#92400e]'
                  : 'bg-[#f1f5f9] text-[#475569]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {serverHealth.reachable && serverHealth.sqlConfigured
                  ? serverHealth.sqlHydrated
                    ? 'Cloud SQL Live'
                    : 'Cloud SQL Configured'
                  : serverHealth.reachable
                  ? 'Server Live (File DB)'
                  : 'Cloud-Only Mode'}
              </span>
            </span>
          )}
          {merchantAdminToken ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] text-[#15803d] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Unlocked ({serverUserCount ?? stats.total})</span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#92400e] inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Unlock Admin below</span>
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
            effectiveLocalOnlyCount > 0
              ? 'border-[#fcd34d] bg-[#fffbeb]'
              : 'border-[#e4ece6] bg-[#f7f9f5]'
          }`}
        >
          <p
            className={`text-xl font-extrabold ${
              effectiveLocalOnlyCount > 0 ? 'text-[#b45309]' : 'text-[#5c7264]'
            }`}
          >
            {effectiveLocalOnlyCount}
          </p>
          <p className="text-[11px] font-bold text-[#5c7264]">Browser-Only</p>
        </div>
      </div>

      {/* Clear Permanent Cloud SQL Save / 1-Click Unlock Banner */}
      {serverHealth.checked && !serverHealth.reachable ? (
        <div className="rounded-xl border border-[#f59e0b] bg-[#fffbeb] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11.5px] text-[#78350f]">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>Preview Link Detected — Cloud SQL Server is Offline Here</span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              To save all {stats.total} users permanently to Cloud SQL: tap <strong>Export Backup (JSON)</strong>, open the live <strong>ais-dev</strong> link, then tap <strong>Import Backup (JSON)</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportUsersBackupJson}
              className="px-3 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Backup</span>
            </button>
            <a
              href="https://ais-dev-b5uudfwbreegww6exhq6km-790815882881.asia-southeast1.run.app"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Live Link</span>
            </a>
          </div>
        </div>
      ) : !merchantAdminToken && serverHealth.reachable ? (
        <form
          onSubmit={(e) => void handleInlineUnlockAndSave(e)}
          className="rounded-xl border border-[#f59e0b] bg-[#fffbeb] p-3 space-y-2.5"
        >
          <div className="text-[11.5px] text-[#78350f]">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>
                {effectiveLocalOnlyCount > 0
                  ? `${effectiveLocalOnlyCount} user(s) waiting to be saved to Cloud SQL (Live Server currently has ${serverHealth.usersCount})`
                  : serverHealth.adminClaimed
                  ? 'Unlock Cloud SQL below to view & auto-save all live users'
                  : `Set Admin Password once to lock & save ALL ${stats.total} users to Cloud SQL`}
              </span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              {serverHealth.adminClaimed
                ? 'Enter your Server Admin password once — all browser users, deposits, withdrawals & chats will immediately save to Cloud SQL.'
                : 'No password is set on Cloud SQL yet. Choose a password (min 4 chars) and tap the green button — every user & request saves permanently for ALL devices.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={inlinePass}
              onChange={(e) => setInlinePass(e.target.value)}
              placeholder={
                serverHealth.adminClaimed
                  ? 'Enter Server Admin password'
                  : 'Set Admin password (min 4 chars)'
              }
              className="flex-1 px-3 py-2 rounded-xl border border-[#fcd34d] bg-white text-xs font-mono font-bold text-[#132a1c]"
            />
            <button
              type="submit"
              disabled={inlineBusy}
              className="px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>
                {inlineBusy
                  ? 'Saving to Cloud SQL...'
                  : serverHealth.adminClaimed
                  ? `Unlock & Save ALL (${stats.total})`
                  : `Set Password & Save ALL (${stats.total})`}
              </span>
            </button>
          </div>
          {inlineError && (
            <p className="text-[11px] font-bold text-[#991b1b]">{inlineError}</p>
          )}
        </form>
      ) : effectiveLocalOnlyCount > 0 ? (
        <div className="rounded-xl border border-[#f59e0b] bg-[#fffbeb] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11.5px] text-[#78350f]">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>
                {effectiveLocalOnlyCount} user(s) are NOT saved in Cloud SQL yet!
              </span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              Auto-save is active — or tap the button to immediately save all users, requests &amp; chats to Cloud SQL for ALL devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onRescueLocalUsers}
            disabled={!merchantAdminToken || serverSyncing}
            className="px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-xs"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>
              {serverSyncing
                ? 'Saving to Cloud SQL...'
                : `Save ALL (${effectiveLocalOnlyCount}) to Cloud SQL`}
            </span>
          </button>
        </div>
      ) : serverUserCount !== null && merchantAdminToken && serverUserCount > 0 ? (
        <div className="rounded-xl border border-[#86efac] bg-[#f0fdf4] px-3 py-2 text-[11.5px] font-bold text-[#14532d] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#16a34a] shrink-0" />
          <span>
            All {serverUserCount} users are saved permanently in Cloud SQL — visible from ANY device without Google Cloud Sync!
          </span>
        </div>
      ) : null}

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
            Rescue Browser Users{effectiveLocalOnlyCount > 0 ? ` (${effectiveLocalOnlyCount})` : ''}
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
        <div className="text-[11px] font-bold text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2.5 space-y-2">
          <p>{cloudError}</p>
          {unauthorizedHost && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => copyText(unauthorizedHost, 'Domain name')}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#fee2e2] border border-[#fca5a5] text-[#991b1b] text-[10.5px] font-extrabold inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Domain ({unauthorizedHost})</span>
              </button>
              <a
                href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-[#991b1b] hover:bg-[#7f1d1d] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Add in Firebase Authorized Domains</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
