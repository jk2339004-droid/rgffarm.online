import React, { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Layers,
  LogIn,
  MessageCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  Wallet,
  X,
  XCircle,
  ZoomIn
} from 'lucide-react';
import {
  BoundPaymentAccount,
  DepositWithdrawRequest,
  GatewayProvider,
  InvestmentTier,
  LOGOS,
  ManagedUser,
  ManagementRankRule
} from '../types/rgf';

export interface AdminUserFullPatch {
  fullName: string;
  email: string;
  phone: string;
  walletBalance: number;
  totalEarnings: number;
  activePlanId: string | null;
  status: 'active' | 'banned';
  banReason?: string;
  loginPassword?: string;
  fundPassword?: string;
  referralCode?: string;
  validReferralsCount: number;
  teamSizeCount: number;
  managementRole?: string | null;
  spinCredits: number;
  totalSpinsUsed: number;
  realName?: string;
  realNameVerified?: boolean;
  boundAccounts?: BoundPaymentAccount[];
}

interface AdminUserEditModalProps {
  user: ManagedUser | null;
  tiers: InvestmentTier[];
  managementRanks: ManagementRankRule[];
  requests?: DepositWithdrawRequest[];
  isActiveSession: boolean;
  onClose: () => void;
  onSave: (userId: string, patch: AdminUserFullPatch) => void;
  onLoginAsUser: (userId: string) => void;
  onOpenChat: (userId: string) => void;
  onDeleteUser: (userId: string) => void;
  onApproveRequest?: (reqId: string) => void;
  onRejectRequest?: (reqId: string) => void;
  onCopyText?: (text: string, label: string) => void;
}

export const AdminUserEditModal: React.FC<AdminUserEditModalProps> = ({
  user,
  tiers,
  managementRanks,
  requests = [],
  isActiveSession,
  onClose,
  onSave,
  onLoginAsUser,
  onOpenChat,
  onDeleteUser,
  onApproveRequest,
  onRejectRequest,
  onCopyText
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [walletBalance, setWalletBalance] = useState('0');
  const [totalEarnings, setTotalEarnings] = useState('0');
  const [quickAdjustAmt, setQuickAdjustAmt] = useState('100');
  const [activePlanId, setActivePlanId] = useState<string>('');
  const [status, setStatus] = useState<'active' | 'banned'>('active');
  const [banReason, setBanReason] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [fundPassword, setFundPassword] = useState('');
  const [showPass, setShowPass] = useState(true);
  const [referralCode, setReferralCode] = useState('');
  const [validReferrals, setValidReferrals] = useState('0');
  const [teamSize, setTeamSize] = useState('0');
  const [managementRole, setManagementRole] = useState('');
  const [spinCredits, setSpinCredits] = useState('0');
  const [totalSpinsUsed, setTotalSpinsUsed] = useState('0');
  const [realName, setRealName] = useState('');
  const [realNameVerified, setRealNameVerified] = useState(false);
  const [boundAccounts, setBoundAccounts] = useState<BoundPaymentAccount[]>([]);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccProvider, setNewAccProvider] = useState<GatewayProvider>('bank');
  const [newAccBank, setNewAccBank] = useState('');
  const [newAccHolder, setNewAccHolder] = useState('');
  const [newAccNumber, setNewAccNumber] = useState('');
  const [zoomReceipt, setZoomReceipt] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setEmail(user.email || '');
    setPhone(user.phone || '+60');
    setWalletBalance(String(Number((user.walletBalance ?? 0).toFixed(2))));
    setTotalEarnings(String(Number((user.totalEarnings ?? 0).toFixed(2))));
    setQuickAdjustAmt('100');
    setActivePlanId(user.activePlanId || '');
    setStatus(user.status === 'banned' ? 'banned' : 'active');
    setBanReason(user.banReason || '');
    setLoginPassword(user.loginPassword || '123456');
    setFundPassword(user.fundPassword || '');
    setReferralCode(user.referralCode || '');
    setValidReferrals(String(user.validReferralsCount ?? 0));
    setTeamSize(String(user.teamSizeCount ?? 0));
    setManagementRole(user.managementRole || '');
    setSpinCredits(String(user.spinCredits ?? 0));
    setTotalSpinsUsed(String(user.totalSpinsUsed ?? 0));
    setRealName(user.realName || '');
    setRealNameVerified(Boolean(user.realNameVerified));
    setBoundAccounts(Array.isArray(user.boundAccounts) ? user.boundAccounts : []);
    setShowAddAccount(false);
    setNewAccProvider('bank');
    setNewAccBank('');
    setNewAccHolder(user.realName || user.fullName || '');
    setNewAccNumber('');
    setZoomReceipt(null);
    setConfirmDelete(false);
  }, [user]);

  if (!user) return null;

  const userRequests = requests.filter((r) => r.userId === user.id);

  const parseSafeNum = (val: string) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  const handleAdjustBalance = (delta: number) => {
    const next = Math.max(0, Number((parseSafeNum(walletBalance) + delta).toFixed(2)));
    setWalletBalance(String(next));
  };

  const handleAddBoundAccount = () => {
    const cleanNum = newAccNumber.trim();
    const cleanHolder = newAccHolder.trim() || fullName.trim() || user.fullName;
    if (!cleanNum || !cleanHolder) return;
    const labelMap: Record<GatewayProvider, string> = {
      duitnow: 'DuitNow Account',
      tng: "Touch 'n Go eWallet",
      maybank: 'Maybank2u',
      boost: 'Boost eWallet',
      bank: newAccBank.trim() || 'Bank Transfer'
    };
    const nextItem: BoundPaymentAccount = {
      id: `ba-${Date.now()}`,
      gatewayId: `gw-${newAccProvider}`,
      gatewayName: labelMap[newAccProvider],
      provider: newAccProvider,
      bankName: newAccBank.trim() || labelMap[newAccProvider],
      accountName: cleanHolder,
      accountNumber: cleanNum,
      boundAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    };
    setBoundAccounts((prev) => [nextItem, ...prev]);
    setNewAccBank('');
    setNewAccNumber('');
    setShowAddAccount(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim() || user.fullName || 'RGF Member';
    onSave(user.id, {
      fullName: cleanName,
      email: email.trim(),
      phone: phone.trim(),
      walletBalance: Number(parseSafeNum(walletBalance).toFixed(2)),
      totalEarnings: Number(parseSafeNum(totalEarnings).toFixed(2)),
      activePlanId: activePlanId || null,
      status,
      banReason: status === 'banned' ? banReason.trim() || 'Account restricted by Admin' : undefined,
      loginPassword: loginPassword.trim() || '123456',
      fundPassword: fundPassword.trim(),
      referralCode: referralCode.trim(),
      validReferralsCount: Math.max(0, Math.floor(parseSafeNum(validReferrals))),
      teamSizeCount: Math.max(0, Math.floor(parseSafeNum(teamSize))),
      managementRole: managementRole.trim() || null,
      spinCredits: Math.max(0, Math.floor(parseSafeNum(spinCredits))),
      totalSpinsUsed: Math.max(0, Math.floor(parseSafeNum(totalSpinsUsed))),
      realName: realName.trim() || undefined,
      realNameVerified,
      boundAccounts
    });
    onClose();
  };

  const selectedPlanObj = tiers.find((t) => t.id === activePlanId) || null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit user ${user.id}`}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#f4f8f3] w-full sm:max-w-[680px] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-pop-in"
      >
        {/* Sticky Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0f3f22] via-[#14532d] to-[#166534] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={user.avatarLogo || LOGOS.darkGreenGold}
              alt={user.fullName}
              className="w-10 h-10 rounded-full object-cover border-2 border-[#facc15] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono text-xs font-black text-[#fef08a]">{user.id}</span>
                {isActiveSession && (
                  <span className="px-1.5 py-0.5 rounded bg-white/20 text-[9.5px] font-extrabold">
                    LIVE
                  </span>
                )}
                <span
                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase ${
                    status === 'banned'
                      ? 'bg-[#ef4444] text-white'
                      : 'bg-[#22c55e] text-[#052e16]'
                  }`}
                >
                  {status}
                </span>
              </div>
              <h3 className="text-sm font-extrabold truncate">
                All-in-One Control · {fullName || user.fullName}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user editor"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Top Action Strip */}
        <div className="px-4 sm:px-5 py-2.5 bg-white border-b border-[#d5e3d7] flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onLoginAsUser(user.id);
              onClose();
            }}
            className="px-3 py-1.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Login as User</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenChat(user.id);
              onClose();
            }}
            className="px-3 py-1.5 rounded-xl bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#b8dfc0] text-[#14532d] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Live Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setStatus((prev) => (prev === 'banned' ? 'active' : 'banned'))}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition ${
              status === 'banned'
                ? 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'
                : 'bg-[#fee2e2] text-[#b91c1c] border border-[#fca5a5]'
            }`}
          >
            {status === 'banned' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Unban Account</span>
              </>
            ) : (
              <>
                <Ban className="w-3.5 h-3.5" />
                <span>Ban Account</span>
              </>
            )}
          </button>
        </div>

        {/* Scrollable All-in-One Controls Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
          {/* 1. Balance & Earnings Control */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#edf3ee] pb-2">
              <span className="font-extrabold text-[#132a1c] inline-flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-[#16a34a]" />
                <span>Balance &amp; Earnings Control (RM)</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[#15803d] tabular-nums">
                RM {parseSafeNum(walletBalance).toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">
                  Wallet Balance (RM)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={walletBalance}
                  onChange={(e) => setWalletBalance(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#86efac] bg-[#f0fdf4] font-black text-sm text-[#14532d] tabular-nums"
                />
              </div>
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">
                  Total Earnings (RM)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={totalEarnings}
                  onChange={(e) => setTotalEarnings(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-bold text-sm text-[#132a1c] tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-[#5c7264] mr-1">Quick Add:</span>
              {[50, 100, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleAdjustBalance(amt)}
                  className="px-2.5 py-1 rounded-lg bg-[#dcfce7] hover:bg-[#bbf7d0] text-[#14532d] font-extrabold text-[10.5px] tabular-nums transition"
                >
                  +{amt}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setWalletBalance('0')}
                className="px-2.5 py-1 rounded-lg bg-[#fee2e2] hover:bg-[#fecaca] text-[#991b1b] font-extrabold text-[10.5px] transition"
              >
                Set 0
              </button>
              <div className="flex items-center gap-1 ml-auto">
                <input
                  type="number"
                  min={0}
                  value={quickAdjustAmt}
                  onChange={(e) => setQuickAdjustAmt(e.target.value)}
                  className="w-20 px-2 py-1 rounded-lg border border-[#cde0d1] text-[11px] font-bold tabular-nums"
                  placeholder="RM"
                />
                <button
                  type="button"
                  onClick={() => handleAdjustBalance(parseSafeNum(quickAdjustAmt))}
                  className="px-2 py-1 rounded-lg bg-[#16a34a] text-white font-extrabold text-[10.5px]"
                >
                  +Add
                </button>
                <button
                  type="button"
                  onClick={() => handleAdjustBalance(-parseSafeNum(quickAdjustAmt))}
                  className="px-2 py-1 rounded-lg bg-[#dc2626] text-white font-extrabold text-[10.5px]"
                >
                  -Sub
                </button>
              </div>
            </div>
          </div>

          {/* 2. Active Investment Plan Control */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 border-b border-[#edf3ee] pb-2 font-extrabold text-[#132a1c]">
              <Layers className="w-4 h-4 text-[#16a34a]" />
              <span>Active Plan / VIP Level Control</span>
            </div>
            <select
              value={activePlanId}
              onChange={(e) => setActivePlanId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7faf5] font-bold text-[#132a1c]"
            >
              <option value="">No Active Plan (Free / Locked)</option>
              {tiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.levelCode ? `${t.levelCode} · ` : ''}{t.name} — RM {t.minAmount.toLocaleString()} (Daily RM {(t.maxRounds * t.taskReward).toFixed(2)})
                </option>
              ))}
            </select>
            {selectedPlanObj && (
              <div className="bg-[#edf6ef] border border-[#b8dfc0] rounded-xl px-3 py-2 text-[10.5px] font-bold text-[#14532d] flex flex-wrap justify-between gap-2 tabular-nums">
                <span>Capital: RM {selectedPlanObj.minAmount.toLocaleString()}</span>
                <span>Rounds: {selectedPlanObj.maxRounds}/day</span>
                <span>Daily Return: RM {(selectedPlanObj.maxRounds * selectedPlanObj.taskReward).toFixed(2)}</span>
              </div>
            )}
          </div>

          {/* 3. Profile Info, KYC Real Name & Ban Reason */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#edf3ee] pb-2">
              <span className="font-extrabold text-[#132a1c] inline-flex items-center gap-1.5">
                <User className="w-4 h-4 text-[#16a34a]" />
                <span>Profile Info &amp; KYC Identity</span>
              </span>
              <span className="text-[10px] font-bold text-[#5c7264]">
                Joined: {user.createdAt || 'Active'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">
                  KYC Real Name (IC / Bank Holder)
                </label>
                <input
                  type="text"
                  value={realName}
                  onChange={(e) => setRealName(e.target.value)}
                  placeholder="Optional verified real name"
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] font-semibold"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setRealNameVerified((v) => !v)}
                  className={`w-full py-2 px-3 rounded-xl border font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    realNameVerified
                      ? 'bg-[#dcfce7] border-[#86efac] text-[#15803d]'
                      : 'bg-[#f7f9f5] border-[#cde0d1] text-[#5c7264]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{realNameVerified ? 'Real Name Verified' : 'Mark Real Name Verified'}</span>
                </button>
              </div>
            </div>

            {status === 'banned' && (
              <div>
                <label className="font-bold text-[#b91c1c] block mb-1">Ban Reason (Shown to User)</label>
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Policy violation / suspicious activity"
                  className="w-full px-3 py-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] font-semibold text-[#991b1b]"
                />
              </div>
            )}
          </div>

          {/* 3B. Bound Bank & eWallet Payout Accounts */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 border-b border-[#edf3ee] pb-2">
              <span className="font-extrabold text-[#132a1c] inline-flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-[#0284c7]" />
                <span>Bound Bank &amp; eWallet Accounts ({boundAccounts.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setShowAddAccount((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#b8dfc0] text-[#14532d] text-[10.5px] font-extrabold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>{showAddAccount ? 'Close' : 'Add Account'}</span>
              </button>
            </div>

            {showAddAccount && (
              <div className="bg-[#f7faf5] border border-[#cde0d1] rounded-xl p-2.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={newAccProvider}
                    onChange={(e) => setNewAccProvider(e.target.value as GatewayProvider)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-bold text-[11px]"
                  >
                    <option value="bank">Bank Account (Maybank / CIMB / Public Bank)</option>
                    <option value="tng">Touch &apos;n Go eWallet</option>
                    <option value="duitnow">DuitNow ID</option>
                    <option value="maybank">Maybank MAE</option>
                    <option value="boost">Boost eWallet</option>
                  </select>
                  <input
                    type="text"
                    value={newAccBank}
                    onChange={(e) => setNewAccBank(e.target.value)}
                    placeholder="Bank / Wallet Name (e.g. Maybank)"
                    className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white text-[11px]"
                  />
                  <input
                    type="text"
                    value={newAccHolder}
                    onChange={(e) => setNewAccHolder(e.target.value)}
                    placeholder="Account Holder Name"
                    className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white text-[11px] font-semibold"
                  />
                  <input
                    type="text"
                    value={newAccNumber}
                    onChange={(e) => setNewAccNumber(e.target.value)}
                    placeholder="Account Number / eWallet Phone"
                    className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-mono text-[11px] font-bold"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddBoundAccount}
                  className="px-3 py-1.5 rounded-lg bg-[#14532d] text-white text-[11px] font-extrabold"
                >
                  Save Account to User (Remember to Save All Changes below)
                </button>
              </div>
            )}

            {boundAccounts.length === 0 ? (
              <p className="text-[11px] text-[#5c7264] bg-[#f8faf8] rounded-xl px-3 py-2 border border-dashed border-[#dce6de]">
                No bank or eWallet withdrawal account bound by this user yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {boundAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#f7faf5] border border-[#dce6de] rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#132a1c] text-[11.5px] truncate">
                        {acc.bankName || acc.gatewayName} · {acc.accountName}
                      </p>
                      <p className="font-mono text-[11px] font-bold text-[#14532d]">
                        {acc.accountNumber}{' '}
                        <span className="font-sans font-normal text-[10px] text-[#5c7264]">
                          ({acc.gatewayName} · {acc.boundAt})
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(acc.accountNumber).catch(() => {});
                          onCopyText?.(acc.accountNumber, 'Account number copied!');
                        }}
                        className="px-2 py-1 rounded-lg bg-white border border-[#cde0d1] text-[#14532d] text-[10px] font-extrabold inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBoundAccounts((prev) => prev.filter((item) => item.id !== acc.id))
                        }
                        className="px-2 py-1 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[10px] font-extrabold"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Spin Tickets & Referral / Team Control */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#fffbeb] border border-[#fde68a] rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 font-extrabold text-[#92400e]">
                <Sparkles className="w-4 h-4 text-[#d97706]" />
                <span>VIP Spin Tickets</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#78350f] block mb-1 text-[10.5px]">
                    Tickets Left
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={spinCredits}
                    onChange={(e) => setSpinCredits(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#fcd34d] bg-white font-black tabular-nums text-[#14532d]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#78350f] block mb-1 text-[10.5px]">
                    Spins Used
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={totalSpinsUsed}
                    onChange={(e) => setTotalSpinsUsed(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#fcd34d] bg-white font-bold tabular-nums"
                  />
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpinCredits(String(Math.floor(parseSafeNum(spinCredits)) + 1))}
                  className="flex-1 py-1.5 rounded-lg bg-[#16a34a] text-white font-extrabold text-[10.5px]"
                >
                  +1 Spin
                </button>
                <button
                  type="button"
                  onClick={() => setSpinCredits(String(Math.floor(parseSafeNum(spinCredits)) + 3))}
                  className="flex-1 py-1.5 rounded-lg bg-[#14532d] text-white font-extrabold text-[10.5px]"
                >
                  +3 Spins
                </button>
                <button
                  type="button"
                  onClick={() => setSpinCredits('0')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#fee2e2] text-[#991b1b] font-extrabold text-[10.5px]"
                >
                  0
                </button>
              </div>
            </div>

            <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 font-extrabold text-[#132a1c]">
                <Users className="w-4 h-4 text-[#16a34a]" />
                <span>Referral &amp; Partner Role</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1 text-[10.5px]">
                    Direct L1 Refs
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={validReferrals}
                    onChange={(e) => setValidReferrals(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cde0d1] font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1 text-[10.5px]">
                    Total Team
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={teamSize}
                    onChange={(e) => setTeamSize(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#cde0d1] font-bold tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Sponsor Code"
                  className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] font-mono text-[10.5px]"
                />
                <select
                  value={managementRole}
                  onChange={(e) => setManagementRole(e.target.value)}
                  className="px-2 py-1.5 rounded-lg border border-[#cde0d1] text-[10.5px] font-bold"
                >
                  <option value="">No Partner Role</option>
                  {managementRanks.map((r) => (
                    <option key={r.id} value={r.title}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 5. Login & Fund Password Reset */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#edf3ee] pb-2">
              <span className="font-extrabold text-[#132a1c] inline-flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-[#16a34a]" />
                <span>Login &amp; Fund Passwords</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                className="text-[10.5px] font-bold text-[#14532d] inline-flex items-center gap-1"
              >
                {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPass ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">Login Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] font-mono font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-[#3f5949] block mb-1">Fund / Withdraw Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={fundPassword}
                  onChange={(e) => setFundPassword(e.target.value)}
                  placeholder="Optional withdraw PIN"
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] font-mono font-bold"
                />
              </div>
            </div>
          </div>

          {/* 6. Member Deposit & Withdrawal History */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#edf3ee] pb-2">
              <span className="font-extrabold text-[#132a1c] inline-flex items-center gap-1.5">
                <ArrowDownCircle className="w-4 h-4 text-[#16a34a]" />
                <span>Deposit &amp; Withdrawal History ({userRequests.length})</span>
              </span>
              <span className="text-[10.5px] font-bold text-[#5c7264] tabular-nums">
                {userRequests.filter((r) => r.status === 'pending').length} Pending
              </span>
            </div>

            {userRequests.length === 0 ? (
              <p className="text-[11px] text-[#5c7264] bg-[#f8faf8] rounded-xl px-3 py-2 border border-dashed border-[#dce6de]">
                No deposit or withdrawal requests from {user.id} yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
                {userRequests.map((req) => {
                  const isDeposit = req.type === 'deposit';
                  const isPending = req.status === 'pending';
                  return (
                    <div
                      key={req.id}
                      className={`rounded-xl p-2.5 border flex flex-wrap items-center justify-between gap-2 ${
                        isPending
                          ? isDeposit
                            ? 'bg-[#f0fdf4] border-[#86efac]'
                            : 'bg-[#fffbeb] border-[#fcd34d]'
                          : 'bg-[#f8faf8] border-[#dce6de]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {req.receiptImage ? (
                          <button
                            type="button"
                            onClick={() => setZoomReceipt(req.receiptImage || null)}
                            className="w-10 h-10 rounded-lg overflow-hidden border border-[#16a34a] shrink-0 relative group"
                            title="Zoom receipt"
                          >
                            <img
                              src={req.receiptImage}
                              alt="Receipt"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                              <ZoomIn className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        ) : isDeposit ? (
                          <ArrowDownCircle className="w-5 h-5 text-[#16a34a] shrink-0" />
                        ) : (
                          <ArrowUpCircle className="w-5 h-5 text-[#d97706] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase ${
                                isDeposit
                                  ? 'bg-[#16a34a] text-white'
                                  : 'bg-[#d97706] text-white'
                              }`}
                            >
                              {req.type}
                            </span>
                            <strong className="text-xs font-extrabold text-[#132a1c] tabular-nums">
                              RM {Number(req.amount).toFixed(2)}
                            </strong>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                                req.status === 'approved'
                                  ? 'bg-[#dcfce7] text-[#15803d]'
                                  : req.status === 'rejected'
                                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                                  : 'bg-[#fef3c7] text-[#92400e]'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[#4b6355] truncate">
                            {req.method} · {req.date || 'Recent'}
                            {req.reference ? ` · Ref: ${req.reference}` : ''}
                          </p>
                        </div>
                      </div>

                      {isPending && onApproveRequest && onRejectRequest && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onApproveRequest(req.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectRequest(req.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#fef2f2] border border-[#fca5a5] text-[#b91c1c] text-[10.5px] font-extrabold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Bar */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-[#d5e3d7] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteUser(user.id);
                  onClose();
                }}
                className="px-3 py-2 rounded-xl bg-[#dc2626] text-white text-xs font-extrabold"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] text-xs font-bold"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-3 py-2 rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#fecaca] text-[#b91c1c] text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete User</span>
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#edf4ee] hover:bg-[#dcebe0] text-[#14532d] text-xs font-extrabold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition"
            >
              <Check className="w-4 h-4" />
              <span>Save All Changes</span>
            </button>
          </div>
        </div>
      </form>

      {zoomReceipt && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomReceipt(null)}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-[#cde0d1]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e4ece6]">
              <p className="text-xs font-extrabold text-[#132a1c]">Payment Receipt Proof</p>
              <button
                type="button"
                onClick={() => setZoomReceipt(null)}
                className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#4b6355]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={zoomReceipt}
              alt="Payment receipt full view"
              className="w-full max-h-[75vh] object-contain bg-[#f8faf8]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
