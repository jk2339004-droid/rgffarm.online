import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Upload
} from 'lucide-react';
import type {
  DepositWithdrawRequest,
  InvestmentTier,
  ManagedUser,
  SupportChatMessage
} from '../types/rgf';
import {
  claimMerchantAdminPassword,
  fetchMerchantAdminStatus,
  loginMerchantAdmin
} from '../utils/merchantApi';
import {
  exportFullServerBackup,
  fetchServerHealthStatus,
  importAdminUsersToServer,
  migrateD1ToSupabase,
  restoreFullServerBackup
} from '../utils/userDbApi';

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
  const [serverHealth, setServerHealth] = useState<{
    checked: boolean;
    reachable: boolean;
    sqlConfigured: boolean;
    sqlHydrated: boolean;
    dbEngine?: 'supabase' | 'd1';
    d1Available?: boolean;
    usersCount: number;
    adminClaimed: boolean;
    httpStatus?: number;
    serverError?: string;
  }>({
    checked: false,
    reachable: false,
    sqlConfigured: false,
    sqlHydrated: false,
    dbEngine: undefined,
    d1Available: false,
    usersCount: 0,
    adminClaimed: false,
    httpStatus: undefined,
    serverError: undefined
  });
  const [inlinePass, setInlinePass] = useState<string>('');
  const [inlineBusy, setInlineBusy] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');
  const [migratingD1, setMigratingD1] = useState<boolean>(false);
  const [exportingBackup, setExportingBackup] = useState<boolean>(false);
  const [restoringBackup, setRestoringBackup] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
          dbEngine: h.dbEngine,
          d1Available: h.d1Available,
          usersCount: h.usersCount,
          adminClaimed: Boolean(st?.claimed),
          httpStatus: h.httpStatus,
          serverError: h.serverError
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
          typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
            ? 'Backend server is offline on this preview link. Export JSON below & open the live ais-dev link.'
            : `Backend API (/api) is not active on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'} yet. Push this latest build to GitHub & bind D1 "rgffarm-db" as "DB".`
        );
        return;
      }
      const authRes = !st.claimed
        ? await claimMerchantAdminPassword(pass)
        : await loginMerchantAdmin(pass);
      if (!authRes.ok || !authRes.token) {
        setInlineError(authRes.error || 'Incorrect Admin password.');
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
        } req(s), +${saveRes.messagesImported ?? 0} chat(s) — live on ALL devices!`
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

  const downloadJsonBlob = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportUsersBackupJson = async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (merchantAdminToken && serverHealth.reachable) {
      setExportingBackup(true);
      try {
        const res = await exportFullServerBackup(merchantAdminToken);
        if (res.ok && res.backup) {
          downloadJsonBlob(`rgf-full-backup-${stamp}.json`, res.backup);
          showToast(
            `Downloaded FULL backup (${res.backup.users.length} users + passwords, ${res.backup.requests.length} requests, ${res.backup.orders.length} orders, ${res.backup.supportMessages.length} chats, plans & settings).`
          );
          return;
        }
        showToast(res.error || 'Server full export failed — downloading browser backup instead.');
      } finally {
        setExportingBackup(false);
      }
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      source: 'Browser Snapshot (unlock Admin for full server backup)',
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
    downloadJsonBlob(`rgf-users-backup-${stamp}.json`, payload);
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
      const rawOrders = Array.isArray(parsed?.orders) ? parsed.orders : [];
      const rawMsgs = Array.isArray(parsed?.supportMessages) ? parsed.supportMessages : [];
      const hasAppContent = Boolean(parsed?.appContent && typeof parsed.appContent === 'object' && !Array.isArray(parsed.appContent));
      const hasSiteControls = Boolean(parsed?.siteControls && typeof parsed.siteControls === 'object' && !Array.isArray(parsed.siteControls));
      const isFullV2Backup =
        Number(parsed?.version) >= 2 ||
        rawOrders.length > 0 ||
        hasAppContent ||
        hasSiteControls;

      if (isFullV2Backup && merchantAdminToken && serverHealth.reachable) {
        if (rawUsers.length === 0 && rawReqs.length === 0 && rawOrders.length === 0 && rawMsgs.length === 0 && !hasAppContent && !hasSiteControls) {
          showToast('No valid records found in this full backup JSON file.');
          return;
        }
        setRestoringBackup(true);
        try {
          const restoreRes = await restoreFullServerBackup(merchantAdminToken, {
            users: rawUsers,
            requests: rawReqs,
            orders: rawOrders,
            supportMessages: rawMsgs,
            appContent: hasAppContent ? parsed.appContent : null,
            siteControls: hasSiteControls ? parsed.siteControls : null
          });
          if (!restoreRes.ok) {
            showToast(restoreRes.error || 'Full backup restore failed.');
            return;
          }
          const r = restoreRes.restored;
          showToast(
            `Restored FULL backup to server! ${r?.users ?? 0} users, ${r?.requests ?? 0} reqs, ${r?.orders ?? 0} orders, ${r?.supportMessages ?? 0} chats${r?.appContent ? ', plans & CMS' : ''}${r?.siteControls ? ', controls' : ''}.`
          );
          onRefreshServerUsers();
          return;
        } finally {
          setRestoringBackup(false);
        }
      }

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
        isFullV2Backup && !merchantAdminToken
          ? `Loaded ${validUsers.length} users locally — unlock Admin & re-import to restore orders, password hashes & settings to server.`
          : `Imported ${validUsers.length} users, ${validReqs.length} requests & ${validMsgs.length} chats from JSON backup!`
      );
    } catch {
      showToast('Invalid JSON backup file. Please select a valid rgf backup JSON file.');
    }
  };

  const handleMigrateD1 = async () => {
    if (!merchantAdminToken) {
      showToast('Unlock Admin first before migrating D1 data to Supabase.');
      return;
    }
    setMigratingD1(true);
    try {
      const res = await migrateD1ToSupabase(merchantAdminToken);
      if (!res.ok) {
        showToast(res.error || 'D1 → Supabase migration failed. Retry after midnight UTC reset.');
        return;
      }
      showToast(
        `Migrated ALL from Cloudflare D1 → Supabase! ${res.members ?? 0} users, ${res.requests ?? 0} requests, ${res.orders ?? 0} orders, ${res.supportMessages ?? 0} chats, ${res.appStoreKeys ?? 0} settings.`
      );
      onRefreshServerUsers();
    } finally {
      setMigratingD1(false);
    }
  };

  return (
    <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
        <div>
          <h2 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#16a34a]" />
            <span>Cloud SQL Live Database &amp; Backup Center</span>
          </h2>
          <p className="text-[11px] text-[#5c7264] mt-0.5">
            Direct Cloud SQL storage — all users, deposits, withdrawals, chats &amp; settings sync across every admin device automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          {serverHealth.checked && (
            <span
              className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 ${
                serverHealth.reachable && serverHealth.sqlConfigured
                  ? 'bg-[#dcfce7] text-[#15803d]'
                  : serverHealth.reachable
                  ? 'bg-[#fef3c7] text-[#92400e]'
                  : 'bg-[#fef2f2] text-[#991b1b]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {serverHealth.reachable && serverHealth.sqlConfigured
                  ? serverHealth.dbEngine === 'supabase'
                    ? 'Supabase PostgreSQL Live'
                    : serverHealth.sqlHydrated
                    ? 'Cloudflare D1 Live'
                    : 'Database Configured'
                  : serverHealth.reachable
                  ? 'Server Live (File DB)'
                  : 'Preview Mode (Server Offline)'}
              </span>
            </span>
          )}
          {serverHealth.checked && serverHealth.reachable && serverHealth.dbEngine === 'supabase' && (
            <span
              className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 ${
                serverHealth.d1Available
                  ? 'bg-[#e0f2fe] text-[#0369a1]'
                  : 'bg-[#f1f5f9] text-[#475569]'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{serverHealth.d1Available ? 'D1 Backup Attached' : 'D1 Not Attached'}</span>
            </span>
          )}
          {merchantAdminToken ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#dcfce7] text-[#15803d] inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Connected ({serverUserCount ?? stats.total})</span>
            </span>
          ) : !serverHealth.checked ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#f1f5f9] text-[#475569] inline-flex items-center gap-1">
              <Database className="w-3.5 h-3.5" />
              <span>Connecting Cloud SQL...</span>
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-[#fef3c7] text-[#92400e] inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Unlock Cloud SQL below</span>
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
          <p className="text-[11px] font-bold text-[#5c7264]">Pending Sync</p>
        </div>
      </div>

      {/* Clear Permanent Cloud SQL Save / 1-Click Unlock Banner */}
      {serverHealth.checked && !serverHealth.reachable ? (
        <div className="rounded-xl border border-[#f59e0b] bg-[#fffbeb] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11.5px] text-[#78350f]">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>
                {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
                  ? 'Preview Link Detected — Cloud SQL Server is Offline Here'
                  : `Backend API Unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}${serverHealth.httpStatus ? ` (HTTP ${serverHealth.httpStatus})` : ''}`}
              </span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              {serverHealth.serverError ? (
                <span>{serverHealth.serverError}</span>
              ) : typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-') ? (
                <>
                  Open the live full-stack <strong>ais-dev</strong> link so all changes connect directly to Cloud SQL.
                </>
              ) : (
                <>
                  Push this repo to GitHub so Cloudflare Pages deploys the built-in D1 API (<span className="font-mono">/api/*</span>), then bind your D1 database as <span className="font-mono">DB</span>.
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExportUsersBackupJson()}
              disabled={exportingBackup}
              className="px-3 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingBackup ? 'Exporting...' : 'Export Backup'}</span>
            </button>
            {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-') && (
              <a
                href="https://ais-dev-b5uudfwbreegww6exhq6km-790815882881.asia-southeast1.run.app"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Live Link</span>
              </a>
            )}
          </div>
        </div>
      ) : !merchantAdminToken && serverHealth.checked && serverHealth.reachable ? (
        <form
          onSubmit={(e) => void handleInlineUnlockAndSave(e)}
          className="rounded-xl border border-[#f59e0b] bg-[#fffbeb] p-3 space-y-2.5"
        >
          <div className="text-[11.5px] text-[#78350f]">
            <p className="font-extrabold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>
                {effectiveLocalOnlyCount > 0
                  ? `${effectiveLocalOnlyCount} user(s) waiting to sync to Cloud SQL (Live Server currently has ${serverHealth.usersCount})`
                  : serverHealth.adminClaimed
                  ? 'Unlock Cloud SQL below to view & manage all live users'
                  : `Set Admin Password once to connect Cloud SQL (${stats.total} users ready)`}
              </span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              {serverHealth.adminClaimed
                ? 'Enter your Cloud SQL Admin password once to unlock live multi-device management.'
                : 'No password is saved on Cloud SQL yet. Choose a password (min 4 chars) to lock Admin & sync all devices.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={inlinePass}
              onChange={(e) => setInlinePass(e.target.value)}
              placeholder={
                serverHealth.adminClaimed
                  ? 'Enter Cloud SQL Admin password'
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
                  ? 'Connecting Cloud SQL...'
                  : serverHealth.adminClaimed
                  ? 'Unlock Cloud SQL Now'
                  : 'Set Password & Connect Cloud SQL'}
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
              <span>{effectiveLocalOnlyCount} user(s) waiting to sync to Cloud SQL!</span>
            </p>
            <p className="text-[#92400e] mt-0.5">
              Tap Save ALL to immediately sync every user, request &amp; chat to Cloud SQL across all devices.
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
            Cloud SQL Connected — All {serverUserCount} users, requests &amp; settings are live across every admin device!
          </span>
        </div>
      ) : null}

      {/* Cloud SQL & JSON Backup Action Buttons */}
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
            Sync Browser Users{effectiveLocalOnlyCount > 0 ? ` (${effectiveLocalOnlyCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void handleExportUsersBackupJson()}
          disabled={exportingBackup}
          className="px-3 py-2 rounded-xl bg-[#edf4ee] hover:bg-[#dcfce7] disabled:opacity-60 border border-[#cde0d1] text-[#14532d] text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <Download className={`w-3.5 h-3.5 ${exportingBackup ? 'animate-pulse' : ''}`} />
          <span>{exportingBackup ? 'Exporting Full Backup...' : 'Export Full Backup'}</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={restoringBackup}
          className="px-3 py-2 rounded-xl bg-white hover:bg-[#f7f9f5] disabled:opacity-60 border border-[#cde0d1] text-[#132a1c] text-xs font-extrabold inline-flex items-center gap-1.5"
        >
          <Upload className={`w-3.5 h-3.5 text-[#16a34a] ${restoringBackup ? 'animate-pulse' : ''}`} />
          <span>{restoringBackup ? 'Restoring Backup...' : 'Restore Backup (JSON)'}</span>
        </button>
        {serverHealth.dbEngine === 'supabase' && serverHealth.d1Available && (
          <button
            type="button"
            onClick={() => void handleMigrateD1()}
            disabled={!merchantAdminToken || migratingD1}
            className="px-3 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Database className={`w-3.5 h-3.5 ${migratingD1 ? 'animate-spin' : ''}`} />
            <span>{migratingD1 ? 'Migrating D1 → Supabase...' : 'Migrate D1 → Supabase'}</span>
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImportJsonFile(e)}
          className="hidden"
        />

        {lastServerSyncAt && (
          <span className="text-[11px] text-[#5c7264] font-semibold ml-auto">
            Last Cloud SQL sync: {lastServerSyncAt}
          </span>
        )}
      </div>

      {serverSyncError && (
        <div className="text-[11px] font-bold text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3 py-2">
          {serverSyncError}
        </div>
      )}
    </div>
  );
};
