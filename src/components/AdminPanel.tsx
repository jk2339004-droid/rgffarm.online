import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  Sliders,
  Layers,
  Wallet,
  ClipboardCheck,
  Globe,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  RotateCcw,
  Download,
  Lock,
  Unlock,
  QrCode,
  Eye,
  EyeOff,
  Upload,
  Copy,
  MessageCircle,
  Send,
  Users,
  Ban,
  UserPlus,
  UserCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  Banknote,
  Sparkles,
  Ticket,
  BarChart3,
  LogIn,
  Palette,
  Clock,
  Bell,
  Volume2,
  VolumeX,
  ExternalLink,
  ArrowDownUp,
  Cloud,
  MessageSquare,
  LogOut
} from 'lucide-react';
import { MerchantServerCard } from './MerchantServerCard';
import { AdminCloudUsersBar } from './AdminCloudUsersBar';
import { AdminApprovalQueueCard } from './AdminApprovalQueueCard';
import { AdminAnalyticsDashboard } from './AdminAnalyticsDashboard';
import { AdminUserEditModal, AdminUserFullPatch } from './AdminUserEditModal';
import {
  TopCommunityNotifBar,
  DynamicAdminTextBar,
  DYNAMIC_BANNER_STYLE_OPTIONS,
  sanitizeHttpUrl
} from './ThemeAndCommunityBars';
import {
  fetchMerchantAdminStatus,
  getLastMerchantAdminStatusError,
  ServerMerchantOrder
} from '../utils/merchantApi';
import {
  SiteConfig,
  InvestmentTier,
  RanchTaskItem,
  DepositWithdrawRequest,
  WalletTransaction,
  PaymentGateway,
  GatewayProvider,
  SupportChatMessage,
  UserProfile,
  ManagedUser,
  CashCodeItem,
  ModeratorApplication,
  ManagementRankRule,
  PlanUpgradeReturnRecord,
  LOGO_OPTIONS,
  LOGOS
} from '../types/rgf';
import { processUploadedQrImage, isEmvCoPayload, compressLogoImage } from '../utils/duitnowQr';
import {
  CLOSED_DAY_OPTIONS,
  DEFAULT_CLOSED_DAYS_MESSAGE,
  DEFAULT_CLOSED_DAYS_OF_WEEK,
  getClosedDayStatus
} from '../utils/closedDays';

type AdminTab =
  | 'analytics'
  | 'users'
  | 'finance'
  | 'sync'
  | 'system'
  | 'gateways'
  | 'plans'
  | 'tasks'
  | 'cashcodes'
  | 'moderators'
  | 'support'
  | 'cms';

interface AdminPanelProps {
  siteConfig: SiteConfig;
  setSiteConfig: React.Dispatch<React.SetStateAction<SiteConfig>>;
  gateways: PaymentGateway[];
  setGateways: React.Dispatch<React.SetStateAction<PaymentGateway[]>>;
  tiers: InvestmentTier[];
  setTiers: React.Dispatch<React.SetStateAction<InvestmentTier[]>>;
  ranchTasks: RanchTaskItem[];
  setRanchTasks: React.Dispatch<React.SetStateAction<RanchTaskItem[]>>;
  requests: DepositWithdrawRequest[];
  onApproveRequest: (id: string) => void;
  onRejectRequest: (id: string) => void;
  onAdminDeleteRequest?: (id: string) => void;
  walletBalance: number;
  livestockValue: number;
  totalEarnings: number;
  hasDeposited: boolean;
  activePlanId: string | null;
  feedingRoundsDone: number;
  transactions: WalletTransaction[];
  supportMessages: SupportChatMessage[];
  onAdminSendSupportReply: (userId: string, text: string) => void;
  onAdminNotifyUserToChat?: (userId: string, customMessage?: string) => void;
  onMarkSupportReadByAdmin: (userId?: string) => void;
  onClearSupportChat: (userId?: string) => void;
  onAdminCreditDebit: (amount: number, mode: 'credit' | 'debit', userId?: string) => void;
  onAdminAssignPlan: (planId: string | null, userId?: string) => void;
  onAdminResetUserToZero: () => void;
  onAdminResetDailyProgress: (userId?: string) => void;
  onAdminAdjustSpinCredits: (userId: string, mode: 'add1' | 'add3' | 'reset') => void;
  activeSpinCredits: number;
  activeTotalSpinsUsed: number;
  onResetAllDefaults: () => void;
  userProfile?: UserProfile;
  managedUsers: ManagedUser[];
  onAdminToggleBanUser: (userId: string, reason?: string) => void;
  onAdminDeleteUser: (userId: string) => void;
  onAdminCreateUser: (
    fullName: string,
    email: string,
    phone: string,
    initialBalance: number
  ) => void;
  onAdminSwitchActiveUser: (userId: string) => void;
  onAdminUpdateUserFull: (userId: string, patch: AdminUserFullPatch) => void;
  cashCodes: CashCodeItem[];
  onAdminCreateCashCode: (input: {
    code: string;
    bonusAmount: number;
    maxUses: number;
    note?: string;
  }) => boolean;
  onAdminToggleCashCode: (id: string) => void;
  onAdminDeleteCashCode: (id: string) => void;
  moderatorApplications: ModeratorApplication[];
  managementRanks: ManagementRankRule[];
  setManagementRanks: React.Dispatch<React.SetStateAction<ManagementRankRule[]>>;
  onAdminUpdateUserReferrals: (
    userId: string,
    validReferralsCount: number,
    teamSizeCount: number,
    managementRole?: string | null
  ) => void;
  onAdminReviewModeratorApp: (
    appId: string,
    decision: 'approved' | 'rejected' | 'revoked',
    remark?: string,
    bonusAmount?: number
  ) => void;
  onAdminPayModeratorSalary: (userId: string, amount: number, roleLabel: string) => void;
  onAdminDeleteModeratorApp: (appId: string) => void;
  planUpgradeReturns: PlanUpgradeReturnRecord[];
  onAdminProcessPlanReturn: (
    returnId: string,
    decision: 'returned' | 'rejected',
    customAmount?: number,
    note?: string
  ) => void;
  onAdminManualPlanCloseBonus: (userId: string, amount: number, note?: string) => void;
  merchantAdminToken: string | null;
  setMerchantAdminToken: React.Dispatch<React.SetStateAction<string | null>>;
  onServerOrderSynced: (order: ServerMerchantOrder) => void;
  serverUserCount?: number | null;
  localOnlyUserCount?: number;
  serverSyncing?: boolean;
  lastServerSyncAt?: string | null;
  serverSyncError?: string;
  onRefreshServerUsers?: () => void;
  onRescueLocalUsers?: () => void;
  onFlushSyncQueue?: () => void;
  onRestoreCloudData?: (
    members: ManagedUser[],
    cloudReqs: DepositWithdrawRequest[],
    cloudMessages?: SupportChatMessage[]
  ) => void;
  onSaveSiteControls?: (nextCfg?: SiteConfig, silent?: boolean) => void;
  siteControlsSaving?: boolean;
  siteControlsSyncedAt?: string | null;
  onSaveCmsContent?: (nextCfg?: SiteConfig, silent?: boolean) => Promise<boolean> | void;
  cmsSaving?: boolean;
  cmsSyncedAt?: string | null;
  onAdminRestoreLegacyBalance?: (userId: string) => void;
  serverReachable?: boolean;
  serverStatusChecked?: boolean;
  onRequestServerUnlock?: () => void;
  onAdminLogout?: () => void;
  onUpdateServerAdminPassword?: (
    currentPass: string,
    newPass: string
  ) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
  showToast: (msg: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  siteConfig,
  setSiteConfig,
  gateways,
  setGateways,
  tiers,
  setTiers,
  ranchTasks,
  setRanchTasks,
  requests,
  onApproveRequest,
  onRejectRequest,
  walletBalance,
  livestockValue,
  totalEarnings,
  hasDeposited,
  activePlanId,
  feedingRoundsDone,
  transactions,
  supportMessages,
  onAdminSendSupportReply,
  onAdminNotifyUserToChat,
  onMarkSupportReadByAdmin,
  onClearSupportChat,
  onAdminCreditDebit,
  onAdminAssignPlan,
  onAdminResetUserToZero,
  onAdminResetDailyProgress,
  onAdminAdjustSpinCredits,
  activeSpinCredits,
  activeTotalSpinsUsed,
  onResetAllDefaults,
  userProfile,
  managedUsers,
  onAdminToggleBanUser,
  onAdminDeleteUser,
  onAdminDeleteRequest,
  onAdminCreateUser,
  onAdminSwitchActiveUser,
  onAdminUpdateUserFull,
  cashCodes,
  onAdminCreateCashCode,
  onAdminToggleCashCode,
  onAdminDeleteCashCode,
  moderatorApplications,
  managementRanks,
  setManagementRanks,
  onAdminUpdateUserReferrals,
  onAdminReviewModeratorApp,
  onAdminPayModeratorSalary,
  onAdminDeleteModeratorApp,
  planUpgradeReturns,
  onAdminProcessPlanReturn,
  onAdminManualPlanCloseBonus,
  merchantAdminToken,
  setMerchantAdminToken,
  onServerOrderSynced,
  serverUserCount = null,
  localOnlyUserCount = 0,
  serverSyncing = false,
  lastServerSyncAt = null,
  serverSyncError = '',
  onRefreshServerUsers,
  onRescueLocalUsers,
  onFlushSyncQueue,
  onRestoreCloudData,
  onSaveSiteControls,
  siteControlsSaving = false,
  siteControlsSyncedAt = null,
  onSaveCmsContent,
  cmsSaving = false,
  cmsSyncedAt = null,
  onAdminRestoreLegacyBalance,
  serverReachable = true,
  serverStatusChecked = true,
  onRequestServerUnlock,
  onAdminLogout,
  onUpdateServerAdminPassword,
  onClose,
  showToast
}) => {
  const activeSessionUserId = userProfile?.memberId || managedUsers[0]?.id || 'RGF-5647';
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [adminBalanceInput, setAdminBalanceInput] = useState<string>('500');
  const [selectedUserId, setSelectedUserId] = useState<string>(activeSessionUserId);
  const [selectedChatUserId, setSelectedChatUserId] = useState<string>(activeSessionUserId);
  const [userSearch, setUserSearch] = useState<string>('');
  const [showAddUserForm, setShowAddUserForm] = useState<boolean>(false);
  const [newUserName, setNewUserName] = useState<string>('');
  const [newUserEmail, setNewUserEmail] = useState<string>('');
  const [newUserPhone, setNewUserPhone] = useState<string>('+60');
  const [newUserBalance, setNewUserBalance] = useState<string>('0');
  const [banningUserId, setBanningUserId] = useState<string | null>(null);
  const [banReasonInput, setBanReasonInput] = useState<string>('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  const [showAdminPass, setShowAdminPass] = useState<boolean>(true);
  const [adminChatInput, setAdminChatInput] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'vip' | 'banned'>('all');
  const [queueStatusFilter, setQueueStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [queueTypeFilter, setQueueTypeFilter] = useState<'all' | 'deposit' | 'withdraw'>('all');
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      kind: 'deposit' | 'withdraw' | 'user' | 'chat';
      title: string;
      subtitle: string;
      time: string;
      unread: boolean;
      targetId: string;
    }>
  >(() => {
    try {
      const raw = localStorage.getItem('rgf_admin_notifications_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
    } catch {
      return [];
    }
  });
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const seenPendingReqIdsRef = useRef<Set<string> | null>(null);
  const seenUserIdsRef = useRef<Set<string> | null>(null);
  const seenUnreadChatIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('rgf_admin_notifications_v1', JSON.stringify(notifications.slice(0, 40)));
    } catch {
      // ignore quota errors
    }
  }, [notifications]);
  const [serverAuthState, setServerAuthState] = useState<{
    checked: boolean;
    reachable: boolean;
    claimed: boolean;
    envConfigured: boolean;
  }>({ checked: false, reachable: false, claimed: false, envConfigured: false });
  const [currAdminPassInput, setCurrAdminPassInput] = useState<string>('');
  const [newAdminPassInput, setNewAdminPassInput] = useState<string>('');
  const [confirmAdminPassInput, setConfirmAdminPassInput] = useState<string>('');
  const [adminPassBusy, setAdminPassBusy] = useState<boolean>(false);
  const [adminPassFeedback, setAdminPassFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchMerchantAdminStatus(merchantAdminToken).then((st) => {
      if (cancelled) return;
      if (!st) {
        setServerAuthState({ checked: true, reachable: false, claimed: false, envConfigured: false });
      } else {
        setServerAuthState({
          checked: true,
          reachable: true,
          claimed: Boolean(st.claimed),
          envConfigured: Boolean(st.envConfigured)
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [merchantAdminToken, activeTab]);

  // Plan editor state
  const [editingPlan, setEditingPlan] = useState<InvestmentTier | null>(null);
  const [isCreatingPlan, setIsCreatingPlan] = useState<boolean>(false);

  // Gateway editor state
  const [editingGateway, setEditingGateway] = useState<PaymentGateway | null>(null);
  const [isCreatingGateway, setIsCreatingGateway] = useState<boolean>(false);
  const [qrUploading, setQrUploading] = useState<boolean>(false);

  // Task editor state
  const [editingTask, setEditingTask] = useState<RanchTaskItem | null>(null);
  const [isCreatingTask, setIsCreatingTask] = useState<boolean>(false);

  // Cash Code generator state
  const [newCashCode, setNewCashCode] = useState<string>('');
  const [newCashBonus, setNewCashBonus] = useState<string>('15');
  const [newCashMaxUses, setNewCashMaxUses] = useState<string>('30');
  const [newCashNote, setNewCashNote] = useState<string>('');

  // Moderator Jobs control state
  const [modTargetUserId, setModTargetUserId] = useState<string>(activeSessionUserId);
  const [modValidRefsInput, setModValidRefsInput] = useState<string>('15');
  const [modTeamSizeInput, setModTeamSizeInput] = useState<string>('25');
  const [modRoleInput, setModRoleInput] = useState<string>('');
  const [modAppBonusInputs, setModAppBonusInputs] = useState<Record<string, string>>({});
  const [modAppRemarkInputs, setModAppRemarkInputs] = useState<Record<string, string>>({});
  const [modSalaryPayInput, setModSalaryPayInput] = useState<string>('600');

  // Add / Manage Moderator Job Positions state
  const [showAddModRankForm, setShowAddModRankForm] = useState<boolean>(false);
  const [newRankNumber, setNewRankNumber] = useState<string>('7');
  const [newRankTitle, setNewRankTitle] = useState<string>('');
  const [newRankTeamSize, setNewRankTeamSize] = useState<string>('150–400 members (Level 3 team)');
  const [newRankReq, setNewRankReq] = useState<string>('Level 1 direct valid invites ≥ 20 members');
  const [newRankMinRef, setNewRankMinRef] = useState<string>('20');
  const [newRankRatePerPerson, setNewRankRatePerPerson] = useState<string>('12');
  const [newRankRateLabel, setNewRankRateLabel] = useState<string>('RM 12 / person');
  const [newRankMaxSalary, setNewRankMaxSalary] = useState<string>('Up to RM 5,000 / month');
  const [newRankLogo, setNewRankLogo] = useState<string>(LOGO_OPTIONS[0]?.src || LOGOS.darkGreenGold);

  // Plan Upgrade / Close Return Bonus manager state
  const [planReturnAmountEdits, setPlanReturnAmountEdits] = useState<Record<string, string>>({});
  const [planReturnNoteEdits, setPlanReturnNoteEdits] = useState<Record<string, string>>({});
  const [manualReturnUserId, setManualReturnUserId] = useState<string>(activeSessionUserId);
  const [manualReturnAmount, setManualReturnAmount] = useState<string>('150');
  const [manualReturnNote, setManualReturnNote] = useState<string>('Old Plan Closed Return Bonus');
  const [spinRealDraft, setSpinRealDraft] = useState<string>(() =>
    (siteConfig.dailySpinRealPrizes && siteConfig.dailySpinRealPrizes.length > 0
      ? siteConfig.dailySpinRealPrizes
      : [1, 2, 3, 4, 5]
    ).join(', ')
  );
  const [spinDisplayDraft, setSpinDisplayDraft] = useState<string>(() =>
    (siteConfig.dailySpinDisplayPrizes && siteConfig.dailySpinDisplayPrizes.length > 0
      ? siteConfig.dailySpinDisplayPrizes
      : [200, 500, 800, 1000, 1200]
    ).join(', ')
  );

  const pendingModAppsCount = moderatorApplications.filter((a) => a.status === 'pending').length;
  const pendingPlanReturnsCount = planUpgradeReturns.filter((r) => r.status === 'pending').length;

  const handleGenerateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let seg1 = '';
    let seg2 = '';
    for (let i = 0; i < 4; i++) {
      seg1 += chars[Math.floor(Math.random() * chars.length)];
    }
    for (let i = 0; i < 3; i++) {
      seg2 += chars[Math.floor(Math.random() * chars.length)];
    }
    setNewCashCode(`RGF-${seg1}-${seg2}`);
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const latestPendingReq = pendingRequests[0] || null;
  const latestPendingUser = latestPendingReq
    ? managedUsers.find((u) => u.id === latestPendingReq.userId) || null
    : null;

  const pendingDeposits = pendingRequests.filter((r) => r.type === 'deposit');
  const pendingWithdraws = pendingRequests.filter((r) => r.type === 'withdraw');
  const pendingDepositsTotalRm = pendingDeposits.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const pendingWithdrawsTotalRm = pendingWithdraws.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const jumpToApprovalQueue = (type: 'all' | 'deposit' | 'withdraw' = 'all') => {
    setQueueStatusFilter('pending');
    setQueueTypeFilter(type);
    setActiveTab('finance');
    window.setTimeout(() => {
      document.getElementById('admin-approval-queue')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }, 80);
  };

  const playAlertChime = () => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(784, ctx.currentTime);
        osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.36);
      }
    } catch {
      // ignore autoplay audio blocks
    }
  };

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  // ID-based live alert for ANY new deposit or withdrawal request
  useEffect(() => {
    if (seenPendingReqIdsRef.current === null) {
      seenPendingReqIdsRef.current = new Set(pendingRequests.map((r) => r.id));
      if (pendingRequests.length > 0) {
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const initialItems = pendingRequests
            .slice(0, 12)
            .filter((r) => !existingIds.has(`req-${r.id}`))
            .map((r) => {
              const mName =
                managedUsers.find((u) => u.id === r.userId)?.fullName || r.userId || 'Member';
              return {
                id: `req-${r.id}`,
                kind: r.type,
                title: `${r.type === 'withdraw' ? 'Pending Withdrawal' : 'Pending Deposit'} · RM ${Number(
                  r.amount || 0
                ).toFixed(2)}`,
                subtitle: `${mName} (${r.userId}) · ${r.method}`,
                time: r.date || 'Pending',
                unread: true,
                targetId: r.id
              };
            });
          return [...initialItems, ...prev].slice(0, 40);
        });
      }
      return;
    }

    const seen = seenPendingReqIdsRef.current;
    const newlyArrived = pendingRequests.filter((r) => !seen.has(r.id));
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((r) => seen.add(r.id));
    const newest = newlyArrived[0];
    const memberName =
      managedUsers.find((u) => u.id === newest.userId)?.fullName || newest.userId || 'Member';

    setNotifications((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const newEntries = newlyArrived
        .filter((r) => !existingIds.has(`req-${r.id}`))
        .map((r) => {
          const mName =
            managedUsers.find((u) => u.id === r.userId)?.fullName || r.userId || 'Member';
          return {
            id: `req-${r.id}`,
            kind: r.type,
            title: `New ${r.type === 'withdraw' ? 'Withdrawal' : 'Deposit'} · RM ${Number(
              r.amount || 0
            ).toFixed(2)}`,
            subtitle: `${mName} (${r.userId}) · ${r.method}`,
            time: r.date || 'Just now',
            unread: true,
            targetId: r.id
          };
        });
      return [...newEntries, ...prev].slice(0, 40);
    });

    showToast(
      newlyArrived.length === 1
        ? `New ${newest.type === 'withdraw' ? 'Withdrawal' : 'Deposit'} Alert: RM ${Number(
            newest.amount || 0
          ).toFixed(2)} from ${memberName}!`
        : `${newlyArrived.length} new Deposit/Withdrawal requests received!`
    );
    playAlertChime();
  }, [pendingRequests, managedUsers, soundEnabled, showToast]);

  // Persistent ID-based live alert for newly registered users arriving from any phone (even while Admin was closed)
  useEffect(() => {
    const saveSeenIds = (ids: Set<string>) => {
      try {
        localStorage.setItem('rgf_admin_seen_user_ids_v1', JSON.stringify(Array.from(ids).slice(-2000)));
      } catch {
        // ignore storage errors
      }
    };

    if (seenUserIdsRef.current === null) {
      let persistedSeen: string[] | null = null;
      try {
        const raw = localStorage.getItem('rgf_admin_seen_user_ids_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) persistedSeen = parsed.map(String);
        }
      } catch {
        persistedSeen = null;
      }

      if (persistedSeen === null) {
        const seeded = new Set(managedUsers.map((u) => u.id));
        seenUserIdsRef.current = seeded;
        saveSeenIds(seeded);
        // Surface any signups from the last 24h on first boot so recent members appear immediately
        const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
        const recent = managedUsers
          .filter(
            (u) =>
              u?.id &&
              typeof u.registeredAtMs === 'number' &&
              u.registeredAtMs >= dayAgo &&
              !(u.id === 'RGF-5647' && u.fullName === 'Royal Member' && !u.email)
          )
          .sort((a, b) => (b.registeredAtMs || 0) - (a.registeredAtMs || 0))
          .slice(0, 5);
        if (recent.length > 0) {
          setNotifications((prev) => {
            const existingIds = new Set(prev.map((n) => n.id));
            const initialEntries = recent
              .filter((u) => !existingIds.has(`usr-${u.id}`))
              .map((u) => ({
                id: `usr-${u.id}`,
                kind: 'user' as const,
                title: `New User: ${u.fullName} (${u.id})`,
                subtitle: `${u.phone || '+60'}${u.email ? ` · ${u.email}` : ''}`,
                time: u.createdAt || 'Recent',
                unread: true,
                targetId: u.id
              }));
            return [...initialEntries, ...prev].slice(0, 40);
          });
        }
        return;
      }

      seenUserIdsRef.current = new Set(persistedSeen);
    }

    const seen = seenUserIdsRef.current;
    const newlyJoined = managedUsers.filter(
      (u) =>
        u?.id &&
        !seen.has(u.id) &&
        !(u.id === 'RGF-5647' && u.fullName === 'Royal Member' && !u.email)
    );
    if (newlyJoined.length === 0) return;

    newlyJoined.forEach((u) => seen.add(u.id));
    saveSeenIds(seen);

    if (newlyJoined.length > 25) {
      setNotifications((prev) =>
        [
          {
            id: `cloud-batch-${Date.now()}`,
            kind: 'user' as const,
            title: `Synced ${newlyJoined.length} members from Cloud`,
            subtitle: `All users loaded automatically across devices`,
            time: 'Just now',
            unread: false,
            targetId: newlyJoined[0].id
          },
          ...prev
        ].slice(0, 40)
      );
      return;
    }

    const sortedNew = [...newlyJoined].sort(
      (a, b) => (b.registeredAtMs || 0) - (a.registeredAtMs || 0)
    );
    setNotifications((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const newEntries = sortedNew
        .filter((u) => !existingIds.has(`usr-${u.id}`))
        .map((u) => ({
          id: `usr-${u.id}`,
          kind: 'user' as const,
          title: `New User: ${u.fullName} (${u.id})`,
          subtitle: `${u.phone || '+60'}${u.email ? ` · ${u.email}` : ''}`,
          time: u.createdAt || 'Just now',
          unread: true,
          targetId: u.id
        }));
      return [...newEntries, ...prev].slice(0, 40);
    });

    const first = sortedNew[0];
    showToast(
      sortedNew.length === 1
        ? `New User Registered: ${first.fullName} (${first.id})!`
        : `${sortedNew.length} new users registered!`
    );
    playAlertChime();
  }, [managedUsers, soundEnabled, showToast]);

  // ID-based live alert for ANY new unread user support chat message across devices
  useEffect(() => {
    const unreadMsgs = supportMessages.filter((m) => m.sender === 'user' && !m.readByAdmin);
    if (seenUnreadChatIdsRef.current === null) {
      seenUnreadChatIdsRef.current = new Set(unreadMsgs.map((m) => m.id));
      if (unreadMsgs.length > 0) {
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const initial = unreadMsgs
            .slice(-8)
            .reverse()
            .filter((m) => !existingIds.has(`chat-${m.id}`))
            .map((m) => ({
              id: `chat-${m.id}`,
              kind: 'chat' as const,
              title: `Chat: ${m.senderName || m.userId || 'Member'}`,
              subtitle: m.text.slice(0, 80),
              time: m.timestamp || 'Unread',
              unread: true,
              targetId: m.userId || activeSessionUserId
            }));
          return [...initial, ...prev].slice(0, 40);
        });
      }
      return;
    }

    const seen = seenUnreadChatIdsRef.current;
    const newlyArrived = unreadMsgs.filter((m) => !seen.has(m.id));
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((m) => seen.add(m.id));
    const latest = newlyArrived[newlyArrived.length - 1];
    setNotifications((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const newEntries = newlyArrived
        .filter((m) => !existingIds.has(`chat-${m.id}`))
        .map((m) => ({
          id: `chat-${m.id}`,
          kind: 'chat' as const,
          title: `New Chat: ${m.senderName || m.userId || 'Member'}`,
          subtitle: m.text.slice(0, 80),
          time: m.timestamp || 'Just now',
          unread: true,
          targetId: m.userId || activeSessionUserId
        }));
      return [...newEntries, ...prev].slice(0, 40);
    });

    showToast(
      newlyArrived.length === 1
        ? `New Chat Message from ${latest.senderName || latest.userId || 'Member'}!`
        : `${newlyArrived.length} new user chat messages received!`
    );
    playAlertChime();
  }, [supportMessages, activeSessionUserId, soundEnabled, showToast]);
  const activePlan = tiers.find((t) => t.id === activePlanId) || null;
  const adminUrl = typeof window !== 'undefined' ? `${window.location.origin}/admin` : '/admin';

  const totalUnreadSupport = supportMessages.filter(
    (m) => m.sender === 'user' && !m.readByAdmin
  ).length;

  const effectiveSelectedUserId = useMemo(() => {
    if (managedUsers.some((u) => u.id === selectedUserId)) return selectedUserId;
    return managedUsers[0]?.id || activeSessionUserId;
  }, [managedUsers, selectedUserId, activeSessionUserId]);

  const selectedManagedUser =
    managedUsers.find((u) => u.id === effectiveSelectedUserId) || managedUsers[0] || null;

  const chatThreadUserIds = useMemo(() => {
    const ids = new Set<string>();
    managedUsers.forEach((u) => ids.add(u.id));
    supportMessages.forEach((m) => {
      ids.add(m.userId || activeSessionUserId);
    });
    return Array.from(ids);
  }, [managedUsers, supportMessages, activeSessionUserId]);

  const effectiveChatUserId = useMemo(() => {
    if (chatThreadUserIds.includes(selectedChatUserId)) return selectedChatUserId;
    return chatThreadUserIds[0] || activeSessionUserId;
  }, [chatThreadUserIds, selectedChatUserId, activeSessionUserId]);

  const activeThreadMessages = useMemo(
    () =>
      supportMessages.filter(
        (m) => (m.userId || activeSessionUserId) === effectiveChatUserId
      ),
    [supportMessages, activeSessionUserId, effectiveChatUserId]
  );

  const activeChatUser =
    managedUsers.find((u) => u.id === effectiveChatUserId) || null;

  const filteredManagedUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return managedUsers.filter((u) => {
      if (userStatusFilter === 'active' && u.status !== 'active') return false;
      if (userStatusFilter === 'banned' && u.status !== 'banned') return false;
      if (userStatusFilter === 'vip' && !u.activePlanId) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [managedUsers, userSearch, userStatusFilter]);

  const adminNavTabs = [
    {
      id: 'analytics' as const,
      label: 'Analytics & Live',
      step: 1,
      desc: 'Daily/Monthly Stats, Overview & Activity',
      icon: BarChart3
    },
    {
      id: 'users' as const,
      label: `All Users (${managedUsers.length})`,
      step: 2,
      desc: 'User List, Edit A-Z, Balance & Ban',
      icon: Users
    },
    {
      id: 'finance' as const,
      label:
        pendingRequests.length > 0
          ? `Deposit & Withdraw (${pendingRequests.length})`
          : `Deposit & Withdraw`,
      step: 3,
      desc: 'Step-by-Step Deposit & Payout Approvals',
      icon: ArrowDownUp
    },
    {
      id: 'sync' as const,
      label: 'Cloud SQL & Sync',
      step: 4,
      desc: 'Cloud SQL Database, Server Unlock & Orders',
      icon: Cloud
    },
    {
      id: 'system' as const,
      label: 'Rules & Access',
      step: 5,
      desc: 'Rules, Min Deposit & Credentials',
      icon: Sliders
    },
    {
      id: 'gateways' as const,
      label: `Gateways & QR (${gateways.length})`,
      step: 6,
      desc: 'DuitNow / TNG QR & EMVCo',
      icon: QrCode
    },
    {
      id: 'plans' as const,
      label:
        pendingPlanReturnsCount > 0
          ? `Plans (${tiers.length} · ${pendingPlanReturnsCount})`
          : `Plans (${tiers.length})`,
      step: 7,
      desc: 'Packages, Daily Tasks & Plan Returns',
      icon: Layers
    },
    {
      id: 'tasks' as const,
      label: `Tasks (${ranchTasks.length})`,
      step: 8,
      desc: 'Working Hall Tasks & Photos',
      icon: ClipboardCheck
    },
    {
      id: 'cashcodes' as const,
      label: `Cash Codes (${cashCodes.length})`,
      step: 9,
      desc: 'Generate & Track Bonus Codes',
      icon: Banknote
    },
    {
      id: 'moderators' as const,
      label:
        pendingModAppsCount > 0
          ? `Moderator Jobs (${pendingModAppsCount})`
          : `Moderator Jobs (${moderatorApplications.length})`,
      step: 10,
      desc: '15-Ref Applications & Salaries',
      icon: UserCheck
    },
    {
      id: 'support' as const,
      label: totalUnreadSupport > 0 ? `Live Chat (${totalUnreadSupport})` : 'Live Chat',
      step: 11,
      desc: 'Personal 1-on-1 User Support',
      icon: MessageCircle
    },
    {
      id: 'cms' as const,
      label: 'Frontend CMS',
      step: 12,
      desc: 'Banner, Headlines & Instructions',
      icon: Globe
    }
  ];

  const handleTabSelect = (
    tabId: AdminTab,
    financeFilter?: 'all' | 'deposit' | 'withdraw'
  ) => {
    if (tabId === 'finance' && financeFilter) {
      setQueueStatusFilter('pending');
      setQueueTypeFilter(financeFilter);
    }
    setActiveTab(tabId);
    if (tabId === 'support') {
      onMarkSupportReadByAdmin(effectiveChatUserId);
    }
  };

  const updateConfig = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) => {
    setSiteConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    if (!editingPlan.name.trim()) {
      showToast('Plan name is required.');
      return;
    }
    if (isCreatingPlan) {
      setTiers((prev) => [...prev, editingPlan]);
      showToast(`Added new plan: ${editingPlan.name}`);
    } else {
      setTiers((prev) => prev.map((t) => (t.id === editingPlan.id ? editingPlan : t)));
      showToast(`Updated plan: ${editingPlan.name}`);
    }
    setEditingPlan(null);
    setIsCreatingPlan(false);
  };

  const handleDeletePlan = (id: string) => {
    if (tiers.length <= 1) {
      showToast('At least one plan must remain.');
      return;
    }
    setTiers((prev) => prev.filter((t) => t.id !== id));
    if (activePlanId === id) {
      onAdminAssignPlan(null);
    }
    showToast('Plan deleted.');
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    if (!editingTask.title.trim()) {
      showToast('Task title is required.');
      return;
    }
    if (isCreatingTask) {
      setRanchTasks((prev) => [...prev, editingTask]);
      showToast(`Added task: ${editingTask.title}`);
    } else {
      setRanchTasks((prev) => prev.map((t) => (t.id === editingTask.id ? editingTask : t)));
      showToast(`Updated task: ${editingTask.title}`);
    }
    setEditingTask(null);
    setIsCreatingTask(false);
  };

  const handleSaveGateway = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGateway) return;
    if (!editingGateway.name.trim()) {
      showToast('Gateway name is required.');
      return;
    }
    if (isCreatingGateway) {
      setGateways((prev) => [...prev, editingGateway]);
      showToast(`Added Malaysia gateway: ${editingGateway.name}`);
    } else {
      setGateways((prev) => prev.map((g) => (g.id === editingGateway.id ? editingGateway : g)));
      showToast(`Updated gateway: ${editingGateway.name}`);
    }
    setEditingGateway(null);
    setIsCreatingGateway(false);
  };

  const handleDeleteGateway = (id: string) => {
    if (gateways.length <= 1) {
      showToast('At least one payment gateway must remain.');
      return;
    }
    setGateways((prev) => prev.filter((g) => g.id !== id));
    showToast('Payment gateway removed.');
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingGateway) return;
    setQrUploading(true);
    try {
      const result = await processUploadedQrImage(file);
      setEditingGateway((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          qrImageSrc: result.imageDataUrl,
          duitnowPayload: result.decodedPayload ? result.decodedPayload : prev.duitnowPayload,
          // Keep original uploaded QR untouched by default so Malaysian bank/eWallet apps scan error-free
          preferDynamicAmountQr: false
        };
      });
      if (result.isEmvCo) {
        showToast('Malaysia QR decoded & saved! Original scannable QR preserved (no scan error).');
      } else if (result.decodedPayload) {
        showToast('QR image uploaded & decoded (original photo preserved).');
      } else {
        showToast('QR photo uploaded and set as exact scannable image.');
      }
    } catch {
      showToast('Could not read QR image. Please try a clearer PNG/JPG.');
    } finally {
      setQrUploading(false);
      e.target.value = '';
    }
  };

  const handleGatewayLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingGateway) return;
    try {
      const logoDataUrl = await compressLogoImage(file);
      setEditingGateway((prev) => (prev ? { ...prev, logoSrc: logoDataUrl } : prev));
      showToast('Gateway logo uploaded! Click Save Gateway to apply on QR & checkout.');
    } catch {
      showToast('Could not read logo file. Please upload a PNG, JPG, or WebP image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportConfig = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      siteConfig,
      gateways,
      tiers,
      ranchTasks
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rgf-admin-config.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported site, gateways & plan configuration JSON.');
  };

  const currentTabMeta = adminNavTabs.find((t) => t.id === activeTab) || adminNavTabs[0];

  return (
    <div className="min-h-screen bg-[#eef3ec] text-[#132a1c] overflow-x-hidden">
      {/* Responsive Sticky Top Admin Header (Mobile + PC) */}
      <header className="sticky top-0 z-30 bg-[#14532d] text-white border-b border-[#0f3f22] shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src={LOGOS.darkGreenGold}
              alt="RGF Admin"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border-2 border-amber-300 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-[14px] sm:text-base font-extrabold tracking-tight leading-tight truncate">
                RGF Admin Control Center
              </h1>
              <p className="text-[10.5px] sm:text-xs text-emerald-100/85 truncate">
                Responsive Mobile &amp; PC Console · {managedUsers.length} Users ·{' '}
                {pendingRequests.length} Pending · {totalUnreadSupport} Unread Chat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              title={soundEnabled ? 'Mute deposit alert sound' : 'Unmute deposit alert sound'}
              className="w-9 h-9 rounded-xl bg-[#0b381d] border border-[#1f6a3b] hover:bg-[#0f4726] text-emerald-100 flex items-center justify-center shrink-0 transition"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-70" />}
            </button>
            <div className="relative" ref={notifContainerRef}>
              {(() => {
                const unreadFeedCount = notifications.filter((n) => n.unread).length;
                const badgeCount = Math.max(pendingRequests.length + totalUnreadSupport, unreadFeedCount);
                return (
                  <button
                    type="button"
                    onClick={() => setNotifOpen((prev) => !prev)}
                    title="Open Live Admin Notifications"
                    className={`relative h-9 px-2.5 sm:px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition ${
                      badgeCount > 0
                        ? 'bg-[#f59e0b] border-[#fbbf24] text-[#451a03] hover:bg-[#fbbf24]'
                        : 'bg-[#0b381d] border-[#1f6a3b] text-emerald-100 hover:bg-[#0f4726]'
                    }`}
                  >
                    <Bell className={`w-4 h-4 ${badgeCount > 0 ? 'animate-bounce' : ''}`} />
                    <span className="tabular-nums">{badgeCount}</span>
                  </button>
                );
              })()}

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[310px] sm:w-[370px] bg-white text-[#132a1c] border border-[#cde0d1] rounded-2xl shadow-xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-[#f7f9f5] border-b border-[#e4ece6] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#15803d]" />
                      <span className="text-xs font-extrabold text-[#132a1c]">
                        Live Admin Notifications
                      </span>
                    </div>
                    {notifications.some((n) => n.unread) && (
                      <button
                        type="button"
                        onClick={() =>
                          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
                        }
                        className="text-[11px] font-bold text-[#15803d] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-2.5 bg-[#fafcf9] border-b border-[#e4ece6] text-[10.5px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        jumpToApprovalQueue('deposit');
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#ecfdf5] hover:bg-[#dcfce7] border border-[#86efac] text-[#14532d] text-center"
                    >
                      Deposits ({pendingDeposits.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        jumpToApprovalQueue('withdraw');
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#fcd34d] text-[#92400e] text-center"
                    >
                      Withdraws ({pendingWithdraws.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setUserStatusFilter('all');
                        setUserSearch('');
                        handleTabSelect('users');
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#f0fdf4] hover:bg-[#dcfce7] border border-[#86efac] text-[#15803d] text-center"
                    >
                      New Users ({notifications.filter((n) => n.kind === 'user' && n.unread).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        handleTabSelect('support');
                      }}
                      className="px-2 py-1.5 rounded-lg bg-[#eff6ff] hover:bg-[#dbeafe] border border-[#93c5fd] text-[#1e40af] text-center"
                    >
                      Chat ({totalUnreadSupport})
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-[#eef3ec]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#5c7264]">
                        No new alerts yet. New user signups, deposits, and withdrawals will appear here live.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifications((prev) =>
                              prev.map((item) =>
                                item.id === n.id ? { ...item, unread: false } : item
                              )
                            );
                            setNotifOpen(false);
                            if (n.kind === 'user') {
                              setSelectedUserId(n.targetId);
                              setUserStatusFilter('all');
                              setUserSearch(n.targetId);
                              handleTabSelect('users');
                            } else if (n.kind === 'chat') {
                              setSelectedChatUserId(n.targetId);
                              handleTabSelect('support');
                            } else {
                              jumpToApprovalQueue(n.kind);
                            }
                          }}
                          className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-[#f0fdf4] transition ${
                            n.unread ? 'bg-[#fffef5]' : 'bg-white'
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              n.kind === 'user' || n.kind === 'chat'
                                ? 'bg-[#dbeafe] text-[#1d4ed8]'
                                : n.kind === 'withdraw'
                                ? 'bg-[#fef3c7] text-[#b45309]'
                                : 'bg-[#dcfce7] text-[#15803d]'
                            }`}
                          >
                            {n.kind === 'user' ? (
                              <UserPlus className="w-3.5 h-3.5" />
                            ) : n.kind === 'chat' ? (
                              <MessageSquare className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowDownUp className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11.5px] font-extrabold text-[#132a1c] truncate">
                                {n.title}
                              </span>
                              {n.unread && (
                                <span className="w-2 h-2 rounded-full bg-[#f59e0b] shrink-0" />
                              )}
                            </div>
                            <p className="text-[10.5px] text-[#4b6355] truncate">{n.subtitle}</p>
                            <span className="text-[10px] text-[#6b7f72]">{n.time}</span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="p-2 bg-[#f7f9f5] border-t border-[#e4ece6]">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        jumpToApprovalQueue('all');
                      }}
                      className="w-full py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white text-[11px] font-extrabold transition"
                    >
                      Open Deposit &amp; Withdraw Queue ({pendingRequests.length}) →
                    </button>
                  </div>
                </div>
              )}
            </div>
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0b381d] border border-[#1f6a3b] text-[11px] font-bold text-emerald-100">
              <span className="w-2 h-2 rounded-full bg-[#4ade80]" />
              Preview: {activeSessionUserId}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-white text-[#14532d] hover:bg-[#dcfce7] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Site</span>
              <span className="sm:hidden">Site</span>
            </button>
            {onAdminLogout && (
              <button
                type="button"
                onClick={onAdminLogout}
                title="Sign out of Admin Control Center"
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 border border-red-400/50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition shadow-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Horizontal Scroll Tabs (Hidden on lg Desktop where Left Sidebar shows) */}
        <div className="lg:hidden border-t border-[#0f4424] bg-[#124a28] px-3 py-2 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {adminNavTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                className={`px-3 py-2 rounded-xl text-[11.5px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-white text-[#14532d] shadow-xs'
                    : 'bg-[#0b381d]/80 text-emerald-100 hover:bg-[#0f3f22]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Responsive Desktop Sidebar + Main Workspace Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 lg:py-6 flex flex-col lg:flex-row gap-5 items-start">
        {/* Desktop Sticky Left Sidebar Navigation */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 sticky top-20 bg-white border border-[#cde0d1] rounded-2xl p-3 space-y-1.5 shadow-xs">
          <div className="px-2.5 py-2 border-b border-[#e4ece6] mb-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803d]">
              Admin Modules
            </p>
            <p className="text-[11px] text-[#5c7264] mt-0.5">
              Hidden from all user pages
            </p>
          </div>
          {adminNavTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition ${
                  active
                    ? 'bg-[#14532d] text-white shadow-xs'
                    : 'text-[#132a1c] hover:bg-[#edf6ef]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    active ? 'text-emerald-200' : 'text-[#15803d]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-extrabold block truncate">{tab.label}</span>
                  <span
                    className={`text-[10px] block truncate ${
                      active ? 'text-emerald-100/85' : 'text-[#5c7264]'
                    }`}
                  >
                    {tab.desc}
                  </span>
                </div>
              </button>
            );
          })}
          {onAdminLogout && (
            <div className="pt-2 mt-2 border-t border-[#e4ece6]">
              <button
                type="button"
                onClick={onAdminLogout}
                className="w-full px-3 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout Admin</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main Content Container */}
        <main className="flex-1 min-w-0 w-full pb-16 space-y-4">
          {/* Active Step Header Bar */}
          <div className="bg-white border border-[#cde0d1] rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="bg-[#16a34a] text-white font-extrabold px-2 py-0.5 rounded-lg text-[10px] shrink-0">
                STEP {currentTabMeta.step} OF {adminNavTabs.length}
              </span>
              <span className="text-xs font-extrabold text-[#132a1c] truncate">
                {currentTabMeta.desc}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {merchantAdminToken ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#dcfce7] border border-[#86efac] text-[10.5px] font-extrabold text-[#14532d]">
                  <span className="w-2 h-2 rounded-full bg-[#16a34a]" />
                  <span>Cloud SQL Live ({serverUserCount ?? managedUsers.length} users)</span>
                </span>
              ) : !serverStatusChecked ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f1f5f9] border border-[#cbd5e1] text-[#475569] text-[10.5px] font-extrabold">
                  <span className="w-2 h-2 rounded-full bg-[#94a3b8] animate-pulse" />
                  <span>Connecting Cloud SQL...</span>
                </span>
              ) : !serverReachable ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#fef2f2] border border-[#fca5a5] text-[#991b1b] text-[10.5px] font-extrabold">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Offline Preview</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : handleTabSelect('sync'))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-[#92400e] text-[10.5px] font-extrabold shadow-xs transition"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock Cloud SQL</span>
                </button>
              )}
              <span className="text-[11px] font-semibold text-[#5c7264]">
                Active Preview User: <strong className="text-[#14532d]">{activeSessionUserId}</strong>
              </span>
            </div>
          </div>

          {/* Responsive Live KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5">
              <span className="text-[11px] text-[#5c7264] font-semibold block">
                Active User Wallet
              </span>
              <strong className="text-base sm:text-lg font-extrabold text-[#132a1c] tabular-nums">
                RM {walletBalance.toFixed(2)}
              </strong>
              <span className="text-[10.5px] text-[#4b6355] block mt-0.5">
                {hasDeposited ? 'Deposit Verified' : 'No Deposit Yet'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleTabSelect('users')}
              className="text-left bg-white border border-[#cde0d1] hover:bg-[#f7f9f5] rounded-2xl p-3.5 transition"
            >
              <span className="text-[11px] text-[#5c7264] font-semibold block">
                Registered Users
              </span>
              <strong className="text-base sm:text-lg font-extrabold text-[#14532d] tabular-nums">
                {managedUsers.length}
              </strong>
              <span className="text-[10.5px] text-[#15803d] font-bold block mt-0.5 truncate">
                {managedUsers.filter((u) => u.status === 'banned').length} Banned · Open User List →
              </span>
            </button>
            <button
              type="button"
              onClick={() => jumpToApprovalQueue('all')}
              className={`text-left border rounded-2xl p-3.5 transition ${
                pendingRequests.length > 0
                  ? 'bg-[#fffbeb] border-[#f59e0b] hover:bg-[#fef3c7]'
                  : 'bg-white border-[#cde0d1] hover:bg-[#f7f9f5]'
              }`}
            >
              <span className="text-[11px] text-[#5c7264] font-semibold block">
                Pending Approvals
              </span>
              <strong className="text-base sm:text-lg font-extrabold text-[#b45309] tabular-nums">
                {pendingRequests.length}
              </strong>
              <span className="text-[10.5px] text-[#92400e] font-bold block mt-0.5">
                {pendingRequests.length > 0 ? 'Tap to Approve Now →' : 'Deposits / Withdrawals'}
              </span>
            </button>
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5">
              <span className="text-[11px] text-[#5c7264] font-semibold block">
                Session Earnings
              </span>
              <strong className="text-base sm:text-lg font-extrabold text-[#15803d] tabular-nums">
                RM {totalEarnings.toFixed(2)}
              </strong>
              <span className="text-[10.5px] text-[#4b6355] block mt-0.5 tabular-nums">
                Rounds: {feedingRoundsDone} · Assets RM {livestockValue.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Global Live Deposit / Withdraw Notification Banner (visible on ALL tabs!) */}
          {latestPendingReq && (
            <div className="bg-[#fffbeb] border-2 border-[#f59e0b] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#f59e0b] text-white flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-[#78350f] leading-snug">
                    {pendingRequests.length} Pending{' '}
                    {latestPendingReq.type === 'deposit' ? 'Deposit' : 'Withdrawal'} Alert · RM{' '}
                    {latestPendingReq.amount.toFixed(2)}
                  </p>
                  <p className="text-[11px] text-[#92400e] truncate mt-0.5">
                    <strong>{latestPendingUser?.fullName || 'Member'}</strong> (
                    {latestPendingReq.userId}) · {latestPendingReq.method} ·{' '}
                    {latestPendingReq.date || 'Just now'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onApproveRequest(latestPendingReq.id)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Approve RM {latestPendingReq.amount.toFixed(2)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpToApprovalQueue(latestPendingReq.type)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-xs font-extrabold"
                >
                  View Queue ({pendingRequests.length})
                </button>
              </div>
            </div>
          )}

        {!serverReachable && (
          <div className="mb-3 rounded-2xl border-2 border-[#f87171] bg-[#fef2f2] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#991b1b]">
              <AlertTriangle className="w-4 h-4 text-[#dc2626] shrink-0" />
              <span>
                {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-') ? (
                  <>
                    <strong className="font-extrabold">Static Preview Link:</strong>{' '}
                    Approvals and edits made on <span className="font-mono">ais-pre</span> do not reach Cloud SQL. Open the live Full-Stack (<span className="font-mono">ais-dev</span>) Admin link.
                  </>
                ) : (
                  <>
                    <strong className="font-extrabold">Backend API Unreachable on {typeof window !== 'undefined' ? window.location.hostname : 'this domain'}:</strong>{' '}
                    {getLastMerchantAdminStatusError()?.error || (
                      <>
                        <span className="font-mono">/api/health</span> is not returning JSON yet. Check Cloudflare Workers limits or bind <span className="font-mono">rgffarm-db</span> as <span className="font-mono">DB</span>.
                      </>
                    )}
                  </>
                )}
              </span>
            </div>
            {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-') && (
              <a
                href="https://ais-dev-b5uudfwbreegww6exhq6km-790815882881.asia-southeast1.run.app/admin"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                Open Live Server Admin →
              </a>
            )}
          </div>
        )}

        {serverStatusChecked && serverReachable && activeTab !== 'sync' && !merchantAdminToken && (
          <div className="mb-3 rounded-2xl border border-[#f59e0b] bg-[#fffbeb] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#78350f]">
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
              <span>
                <strong className="font-extrabold">Cloud SQL Unlock Required:</strong>{' '}
                Unlock Server Admin once so approvals, WhatsApp link edits &amp; <strong>{managedUsers.length}</strong> user records sync live to all client phones!
              </span>
            </div>
            <button
              type="button"
              onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : handleTabSelect('sync'))}
              className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Unlock Cloud SQL Now</span>
            </button>
          </div>
        )}

        {/* ==================== TAB 1: ANALYTICS & LIVE DASHBOARD ==================== */}
        {activeTab === 'analytics' && (
          <AdminAnalyticsDashboard
            siteConfig={siteConfig}
            gateways={gateways}
            tiers={tiers}
            requests={requests}
            transactions={transactions}
            managedUsers={managedUsers}
            supportMessages={supportMessages}
            cashCodes={cashCodes}
            moderatorApplications={moderatorApplications}
            managementRanks={managementRanks}
            planUpgradeReturns={planUpgradeReturns}
            activeSessionUserId={activeSessionUserId}
            walletBalance={walletBalance}
            livestockValue={livestockValue}
            totalEarnings={totalEarnings}
            feedingRoundsDone={feedingRoundsDone}
            onJumpToTab={(tab, financeFilter) => handleTabSelect(tab, financeFilter)}
            onLoginAsUser={(userId) => {
              onAdminSwitchActiveUser(userId);
              onClose();
            }}
            onOpenUserChat={(userId) => {
              setSelectedChatUserId(userId);
              handleTabSelect('support');
            }}
            showToast={showToast}
          />
        )}

        {/* ==================== TAB 2: RULES & SYSTEM ==================== */}
        {activeTab === 'system' && (
          <div className="space-y-4">
            {/* Unique Feature Control Center — synced across all user phones */}
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#edf6ef] border border-[#b8dfc0] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-[#16a34a]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-[#132a1c] leading-tight">
                      Feature Control Center
                    </h2>
                    <p className="text-[11px] text-[#5c7264] truncate">
                      {merchantAdminToken
                        ? siteControlsSyncedAt
                          ? `Live synced to all phones · ${siteControlsSyncedAt}`
                          : 'Connected — every switch auto-syncs to all phones'
                        : 'Unlock Server Admin in Cloud & Server Sync to push changes to all phones'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={siteControlsSaving}
                  onClick={() => onSaveSiteControls?.(siteConfig, false)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 shrink-0 transition ${
                    merchantAdminToken
                      ? 'bg-[#14532d] hover:bg-[#166534] text-white'
                      : 'bg-[#f1f5f9] text-[#475569] border border-[#cbd5e1]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {siteControlsSaving ? 'Syncing...' : 'Sync Controls to All Phones'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                {[
                  {
                    group: 'Core Site & Access',
                    tone: 'bg-[#f4f8f5] border-[#d3e5d7]',
                    items: [
                      {
                        key: 'maintenanceMode' as const,
                        title: 'Maintenance Mode',
                        desc: 'Lock user pages during updates.',
                        defaultOn: false,
                        dangerWhenOn: true
                      },
                      {
                        key: 'allowRegistrations' as const,
                        title: 'New Signups (Register)',
                        desc: 'Allow new members to register.',
                        defaultOn: true
                      },
                      {
                        key: 'showEntryNotices' as const,
                        title: 'Entry Notice Popup',
                        desc: 'Show Jadual Staf & Licence popups.',
                        defaultOn: true
                      }
                    ]
                  },
                  {
                    group: 'Money & Rules',
                    tone: 'bg-[#f0fdf4] border-[#bbf7d0]',
                    items: [
                      {
                        key: 'allowDeposits' as const,
                        title: 'Deposits & Recharge QR',
                        desc: 'Allow members to submit deposits.',
                        defaultOn: true
                      },
                      {
                        key: 'allowWithdrawals' as const,
                        title: 'User Withdrawals',
                        desc: 'Allow payout requests on Wallet.',
                        defaultOn: true
                      },
                      {
                        key: 'requireDepositApproval' as const,
                        title: 'Deposit Admin Approval',
                        desc: 'Hold deposits Pending until approved.',
                        defaultOn: true
                      },
                      {
                        key: 'requirePlanForTasks' as const,
                        title: 'Require Plan for Tasks',
                        desc: 'Need active plan to earn/run tasks.',
                        defaultOn: true
                      },
                      {
                        key: 'planCloseAutoReturnEnabled' as const,
                        title: 'Auto-Return Old Plan',
                        desc: 'Auto-credit old plan on upgrade.',
                        defaultOn: true
                      }
                    ]
                  },
                  {
                    group: 'Member Features',
                    tone: 'bg-[#f8fafc] border-[#cbd5e1]',
                    items: [
                      {
                        key: 'liveChatEnabled' as const,
                        title: 'Live Support Chat',
                        desc: 'Allow 1-on-1 messages to Admin.',
                        defaultOn: true
                      },
                      {
                        key: 'cashCodesEnabled' as const,
                        title: 'Cash Code Redeem',
                        desc: 'Allow claiming bonus cash codes.',
                        defaultOn: true
                      },
                      {
                        key: 'dailySpinEnabled' as const,
                        title: 'Paid-Plan Lucky Spin',
                        desc: 'Allow Bonus Spin for paid plans.',
                        defaultOn: true
                      },
                      {
                        key: 'allowCheckIn' as const,
                        title: 'Daily Check-In',
                        desc: 'Allow daily check-in interactions.',
                        defaultOn: true
                      },
                      {
                        key: 'allowBankBinding' as const,
                        title: 'Bank / E-Wallet Binding',
                        desc: 'Allow adding new payout accounts.',
                        defaultOn: true
                      },
                      {
                        key: 'moderatorApplicationsEnabled' as const,
                        title: 'Moderator Jobs',
                        desc: 'Accept new moderator applications.',
                        defaultOn: true
                      }
                    ]
                  }
                ].map((section) => (
                  <div
                    key={section.group}
                    className={`rounded-2xl border p-3 space-y-2 ${section.tone}`}
                  >
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#14532d] pb-1 border-b border-black/5">
                      {section.group}
                    </p>
                    {section.items.map((rule) => {
                      const enabled = rule.defaultOn
                        ? siteConfig[rule.key] !== false
                        : Boolean(siteConfig[rule.key]);
                      return (
                        <div
                          key={rule.key}
                          className="flex items-center justify-between gap-2.5 bg-white rounded-xl px-2.5 py-2 border border-black/5"
                        >
                          <div className="min-w-0">
                            <p className="text-[11.5px] font-bold text-[#132a1c] leading-tight">
                              {rule.title}
                            </p>
                            <p className="text-[10px] text-[#5c7264] mt-0.5 leading-snug">
                              {rule.desc}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextCfg = { ...siteConfig, [rule.key]: !enabled };
                              setSiteConfig(nextCfg);
                              if (merchantAdminToken) {
                                onSaveSiteControls?.(nextCfg, true);
                              }
                              showToast(`${rule.title} ${!enabled ? 'ON' : 'OFF'}.`);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold shrink-0 transition ${
                              enabled
                                ? 'dangerWhenOn' in rule && rule.dangerWhenOn
                                  ? 'bg-[#dc2626] text-white'
                                  : 'bg-[#16a34a] text-white'
                                : 'bg-[#e2e8f0] text-[#475569]'
                            }`}
                          >
                            {enabled ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!serverAuthState.claimed && String(siteConfig.adminPasscode || '').trim() === '1234' && (
                <div className="md:col-span-2 bg-[#fffbeb] border border-[#f59e0b] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400e]">
                  <div>
                    <strong className="block font-extrabold">
                      Launch Security Alert: Default Admin Passcode (1234) is Still Active!
                    </strong>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      Before sharing your site publicly with real users, change the /admin passcode below and your Server Admin passcode inside Cloud &amp; Server Sync.
                    </p>
                  </div>
                </div>
              )}

            <div className="md:col-span-2 bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
              <h2 className="text-sm font-extrabold text-[#132a1c] border-b border-[#e4ece6] pb-2.5">
                Admin Domain Credentials, Thresholds &amp; Backup
              </h2>

              <div className="bg-[#edf6ef] border border-[#b8dfc0] rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-bold text-[#14532d] block">
                    Direct Admin Domain URL (Hidden from User Pages)
                  </span>
                  <span className="font-mono font-extrabold text-[#132a1c] truncate block">
                    {adminUrl}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(adminUrl).catch(() => {});
                    showToast('Admin /admin URL copied!');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#14532d] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">Admin Login Email</label>
                  <input
                    type="email"
                    value={siteConfig.adminEmail}
                    onChange={(e) => updateConfig('adminEmail', e.target.value)}
                    placeholder="admin@royalgoatfarm.com"
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">
                    Admin Password (Synced to Cloud SQL)
                  </label>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      !serverAuthState.checked
                        ? 'bg-[#f1f5f9] border-[#cbd5e1] text-[#475569]'
                        : !serverAuthState.reachable
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : serverAuthState.claimed && merchantAdminToken
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : serverAuthState.claimed
                        ? 'bg-blue-50 border-blue-300 text-blue-800'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    {!serverAuthState.checked
                      ? 'Checking server...'
                      : !serverAuthState.reachable
                      ? 'Preview Link (Server Offline)'
                      : serverAuthState.claimed && merchantAdminToken
                      ? 'Cloud SQL Password Active'
                      : serverAuthState.claimed
                      ? 'Set on Server — Enter Current Password'
                      : 'Not Set on Server Yet — Set Below'}
                  </span>
                </div>
              </div>

              <div className="bg-[#f7f9f5] border border-[#dce6de] rounded-xl p-3 space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {serverAuthState.claimed && (
                    <div>
                      <label className="font-bold text-[#3f5949] block mb-1">
                        Current Password
                      </label>
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        value={currAdminPassInput}
                        onChange={(e) => setCurrAdminPassInput(e.target.value)}
                        placeholder="Current password"
                        className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-mono font-bold"
                      />
                    </div>
                  )}
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      New Admin Password
                    </label>
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      value={newAdminPassInput}
                      onChange={(e) => setNewAdminPassInput(e.target.value)}
                      placeholder="Min 4 characters"
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      value={confirmAdminPassInput}
                      onChange={(e) => setConfirmAdminPassInput(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-mono font-bold"
                    />
                  </div>
                </div>

                {adminPassFeedback && (
                  <p
                    className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border ${
                      adminPassFeedback.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {adminPassFeedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAdminPass((prev) => !prev)}
                    className="text-[11px] font-bold text-[#4b6355] hover:text-[#14532d] inline-flex items-center gap-1"
                  >
                    {showAdminPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showAdminPass ? 'Hide passwords' : 'Show passwords'}</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={adminPassBusy || !onUpdateServerAdminPassword}
                      onClick={async () => {
                        setAdminPassFeedback(null);
                        const nextP = newAdminPassInput.trim();
                        if (nextP.length < 4) {
                          setAdminPassFeedback({
                            ok: false,
                            text: 'New password must be at least 4 characters.'
                          });
                          return;
                        }
                        if (nextP !== confirmAdminPassInput.trim()) {
                          setAdminPassFeedback({
                            ok: false,
                            text: 'New passwords do not match.'
                          });
                          return;
                        }
                        if (serverAuthState.claimed && !currAdminPassInput.trim()) {
                          setAdminPassFeedback({
                            ok: false,
                            text: 'Please enter your current Admin password.'
                          });
                          return;
                        }
                        if (!onUpdateServerAdminPassword) return;
                        setAdminPassBusy(true);
                        try {
                          const res = await onUpdateServerAdminPassword(
                            currAdminPassInput,
                            nextP
                          );
                          setAdminPassFeedback({ ok: res.ok, text: res.message });
                          if (res.ok) {
                            setCurrAdminPassInput('');
                            setNewAdminPassInput('');
                            setConfirmAdminPassInput('');
                            setServerAuthState((prev) => ({
                              ...prev,
                              checked: true,
                              reachable: true,
                              claimed: true
                            }));
                          } else if (
                            res.message.toLowerCase().includes('already set on server')
                          ) {
                            setServerAuthState((prev) => ({
                              ...prev,
                              checked: true,
                              reachable: true,
                              claimed: true
                            }));
                          }
                        } finally {
                          setAdminPassBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {adminPassBusy
                          ? 'Saving...'
                          : serverAuthState.claimed
                          ? 'Update Password (All Devices)'
                          : 'Set Password (All Devices)'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabSelect('sync')}
                      className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Cloud &amp; Server Sync</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">Min Deposit (RM)</label>
                  <input
                    type="number"
                    min={1}
                    value={siteConfig.minDeposit}
                    onChange={(e) => updateConfig('minDeposit', Math.max(1, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">Min Withdraw (RM)</label>
                  <input
                    type="number"
                    min={1}
                    value={siteConfig.minWithdraw}
                    onChange={(e) => updateConfig('minWithdraw', Math.max(1, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#64748b] block mb-1">Daily Check-In</label>
                  <div className="w-full px-3 py-2 rounded-xl border border-[#fca5a5] bg-[#fef2f2] font-black text-[#991b1b] text-[11px] flex items-center justify-center">
                    CLOSED (RM 0.00)
                  </div>
                </div>
              </div>

              {/* Weekend / Closed Days Control (Saturday & Sunday Off — ON/OFF Buttons, Day Controls & English Notification) */}
              {(() => {
                const cdStatus = getClosedDayStatus(siteConfig);
                const selectedDays = Array.isArray(siteConfig.closedDaysOfWeek)
                  ? siteConfig.closedDaysOfWeek
                  : DEFAULT_CLOSED_DAYS_OF_WEEK;
                const toggleClosedDay = (dayIdx: number) => {
                  const next = selectedDays.includes(dayIdx)
                    ? selectedDays.filter((d) => d !== dayIdx)
                    : [...selectedDays, dayIdx].sort((a, b) => a - b);
                  updateConfig('closedDaysOfWeek', next);
                };
                const scheduleEnabled = siteConfig.closedDaysEnabled !== false;
                const forceClosed = Boolean(siteConfig.closedDaysForceNow);
                const blockIncome = siteConfig.closedDaysBlockIncome !== false;
                const blockWithdraw = siteConfig.closedDaysBlockWithdraw !== false;
                return (
                  <div className="bg-[#fff7ed] border border-[#fdba74] rounded-2xl p-3.5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-[#9a3412] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#ea580c]" />
                          <span>Closed Days Control (Saturday / Weekend Off)</span>
                        </h4>
                        <p className="text-[10.5px] text-[#7c2d12]">
                          Malaysia Time (MYT): Today is <strong>{cdStatus.dayName}</strong> · Off Days: <strong>{cdStatus.closedDaysLabel}</strong> · Next Open: <strong>{cdStatus.nextOpenDayName}</strong>
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                          cdStatus.isClosedNow
                            ? 'bg-[#dc2626] text-white'
                            : 'bg-[#dcfce7] text-[#15803d] border border-[#86efac]'
                        }`}
                      >
                        {cdStatus.isForcedClosed
                          ? 'CLOSED NOW (MANUAL)'
                          : cdStatus.isScheduledClosed
                          ? 'CLOSED TODAY'
                          : 'OPEN TODAY'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="flex items-center justify-between gap-2 bg-white border border-[#fed7aa] rounded-xl px-3 py-2">
                        <span className="font-bold text-[#132a1c]">Closed Days System</span>
                        <button
                          type="button"
                          onClick={() => updateConfig('closedDaysEnabled', !scheduleEnabled)}
                          className={`px-3 py-1 rounded-lg text-[10.5px] font-black uppercase min-w-[60px] transition ${
                            scheduleEnabled
                              ? 'bg-[#16a34a] text-white hover:bg-[#15803d]'
                              : 'bg-[#e5e7eb] text-[#4b5563] hover:bg-[#d1d5db]'
                          }`}
                        >
                          {scheduleEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-white border border-[#fca5a5] rounded-xl px-3 py-2">
                        <span className="font-bold text-[#991b1b]">Force Close Today Now</span>
                        <button
                          type="button"
                          onClick={() => updateConfig('closedDaysForceNow', !forceClosed)}
                          className={`px-3 py-1 rounded-lg text-[10.5px] font-black uppercase min-w-[82px] transition ${
                            forceClosed
                              ? 'bg-[#dc2626] text-white hover:bg-[#b91c1c]'
                              : 'bg-[#e5e7eb] text-[#4b5563] hover:bg-[#d1d5db]'
                          }`}
                        >
                          {forceClosed ? 'CLOSED ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-white border border-[#fed7aa] rounded-xl px-3 py-2">
                        <span className="font-bold text-[#132a1c]">Block Income &amp; Tasks</span>
                        <button
                          type="button"
                          onClick={() => updateConfig('closedDaysBlockIncome', !blockIncome)}
                          className={`px-3 py-1 rounded-lg text-[10.5px] font-black uppercase min-w-[60px] transition ${
                            blockIncome
                              ? 'bg-[#ea580c] text-white hover:bg-[#c2410c]'
                              : 'bg-[#e5e7eb] text-[#4b5563] hover:bg-[#d1d5db]'
                          }`}
                        >
                          {blockIncome ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-white border border-[#fed7aa] rounded-xl px-3 py-2">
                        <span className="font-bold text-[#132a1c]">Block Withdrawals</span>
                        <button
                          type="button"
                          onClick={() => updateConfig('closedDaysBlockWithdraw', !blockWithdraw)}
                          className={`px-3 py-1 rounded-lg text-[10.5px] font-black uppercase min-w-[60px] transition ${
                            blockWithdraw
                              ? 'bg-[#ea580c] text-white hover:bg-[#c2410c]'
                              : 'bg-[#e5e7eb] text-[#4b5563] hover:bg-[#d1d5db]'
                          }`}
                        >
                          {blockWithdraw ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold text-[#7c2d12] text-[10.5px]">
                          Select Weekly Off Days (Red = Closed Day)
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateConfig('closedDaysOfWeek', [6, 0])}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#fdba74] text-[#9a3412] text-[10px] font-bold hover:bg-[#ffedd5]"
                          >
                            Sat &amp; Sun
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConfig('closedDaysOfWeek', [6])}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#fdba74] text-[#9a3412] text-[10px] font-bold hover:bg-[#ffedd5]"
                          >
                            Sat Only
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConfig('closedDaysOfWeek', [0])}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#fdba74] text-[#9a3412] text-[10px] font-bold hover:bg-[#ffedd5]"
                          >
                            Sun Only
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConfig('closedDaysOfWeek', [])}
                            className="px-2 py-0.5 rounded-md bg-white border border-[#e5e7eb] text-[#4b5563] text-[10px] font-bold hover:bg-[#f3f4f6]"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {CLOSED_DAY_OPTIONS.map((d) => {
                          const active = selectedDays.includes(d.index);
                          return (
                            <button
                              key={d.index}
                              type="button"
                              onClick={() => toggleClosedDay(d.index)}
                              className={`py-2 rounded-xl text-[10.5px] font-black border transition ${
                                active
                                  ? 'bg-[#dc2626] border-[#991b1b] text-white shadow-2xs'
                                  : 'bg-white border-[#fed7aa] text-[#7c2d12] hover:bg-[#ffedd5]'
                              }`}
                            >
                              {d.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-[#7c2d12] block text-[10.5px] mb-1">
                        English Site Notification Message (Shown as Closed Day Banner &amp; Popup)
                      </label>
                      <textarea
                        rows={2}
                        value={siteConfig.closedDaysMessage ?? DEFAULT_CLOSED_DAYS_MESSAGE}
                        onChange={(e) => updateConfig('closedDaysMessage', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#fed7aa] bg-white text-[11px] font-medium"
                      />
                    </div>

                    <div className="rounded-xl bg-[#7f1d1d] text-white px-3 py-2 text-[10.5px] flex items-start justify-between gap-2">
                      <div>
                        <span className="font-black uppercase tracking-wide text-[#fecaca]">
                          Live English Notification Preview:
                        </span>{' '}
                        <span className="font-semibold">{cdStatus.message}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Dedicated Paid-Plan Upgrade Bonus Spin Manager */}
              <div className="bg-[#fffef5] border border-[#f59e0b]/60 rounded-2xl p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-[#92400e] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#d97706]" />
                      <span>Paid-Plan Upgrade Spin Settings</span>
                    </h4>
                    <p className="text-[10.5px] text-[#78350f]">
                      Control wheel enablement, real winnable RM prizes &amp; showcase prizes (1 spin per new paid plan upgrade).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAdminResetDailyProgress(effectiveSelectedUserId)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-[#78350f] text-[10.5px] font-extrabold transition"
                  >
                    Reset Paid Task Progress
                  </button>
                </div>

                {/* Locked Policy Banner */}
                <div className="bg-[#fef2f2] border border-[#fca5a5] rounded-xl px-3 py-2 text-[10.5px] font-bold text-[#991b1b] leading-snug">
                  Strict Spin Policy Active: Free Spin, Daily 24h Spin, and Referral Spin are permanently CLOSED. Paid members receive exactly <strong>1 spin per new paid plan upgrade</strong> (not daily).
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 bg-white border border-[#fde68a] rounded-xl px-3 py-2 cursor-pointer">
                    <span className="font-bold text-[#132a1c]">Paid-Plan Spin Wheel</span>
                    <input
                      type="checkbox"
                      checked={siteConfig.dailySpinEnabled !== false}
                      onChange={(e) => updateConfig('dailySpinEnabled', e.target.checked)}
                      className="w-4 h-4 accent-[#16a34a]"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2 bg-[#f1f5f9] border border-[#cbd5e1] rounded-xl px-3 py-2">
                    <span className="font-bold text-[#475569]">Free / Daily / Referral Spin</span>
                    <span className="px-2 py-0.5 rounded bg-[#fee2e2] text-[#991b1b] text-[10px] font-black uppercase">
                      CLOSED
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="px-3 py-2 rounded-xl border border-[#fde68a] bg-white">
                    <span className="font-bold text-[#3f5949] block text-[10px]">
                      Spins per New Paid Plan Upgrade
                    </span>
                    <strong className="text-[#14532d] font-black text-xs">1 Spin (One-Time)</strong>
                  </div>
                  <div className="px-3 py-2 rounded-xl border border-[#cbd5e1] bg-[#f8fafc]">
                    <span className="font-bold text-[#64748b] block text-[10px]">
                      Daily Cooldown Mode
                    </span>
                    <strong className="text-[#991b1b] font-black text-xs">Disabled (Not Daily)</strong>
                  </div>
                </div>

                {/* Real Winnable Prizes (Wheel lands ONLY on these!) */}
                <div className="bg-[#f0fdf4] border border-[#86efac] rounded-xl p-2.5 space-y-1.5">
                  <label className="font-extrabold text-[#14532d] block">
                    Real Winnable Prizes (RM — pointer stops ONLY here)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={spinRealDraft}
                      onChange={(e) => setSpinRealDraft(e.target.value)}
                      placeholder="1, 2, 3, 4, 5"
                      className="flex-1 px-3 py-2 rounded-xl border border-[#86efac] bg-white font-mono text-[11px] font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = spinRealDraft
                          .split(',')
                          .map((s) => Number(s.trim()))
                          .filter((n) => !isNaN(n) && n >= 0)
                          .slice(0, 6);
                        if (parsed.length < 1) {
                          showToast('Enter at least 1 valid real prize amount (e.g. 1, 2, 3, 4, 5).');
                          return;
                        }
                        updateConfig('dailySpinRealPrizes', parsed);
                        updateConfig('dailySpinMinWin', Math.min(...parsed));
                        updateConfig('dailySpinMaxWin', Math.max(...parsed));
                        setSpinRealDraft(parsed.join(', '));
                        showToast(`Saved real winnable prizes: ${parsed.map((n) => `RM ${n}`).join(', ')}`);
                      }}
                      className="px-3 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold shrink-0 transition"
                    >
                      Save Real
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {(siteConfig.dailySpinRealPrizes || [1, 2, 3, 4, 5]).map((n, i) => (
                      <span
                        key={`admin-real-${i}`}
                        className="px-2 py-0.5 rounded-md bg-[#dcfce7] border border-[#4ade80] text-[#14532d] text-[10px] font-black tabular-nums"
                      >
                        RM {n}
                      </span>
                    ))}
                  </div>
                </div>

                {/* High Showcase Display Prizes (Display Only — never won) */}
                <div className="bg-white border border-[#fde68a] rounded-xl p-2.5 space-y-1.5">
                  <label className="font-extrabold text-[#92400e] block">
                    High Showcase Prizes (Display Only — never landed on)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={spinDisplayDraft}
                      onChange={(e) => setSpinDisplayDraft(e.target.value)}
                      placeholder="200, 500, 800, 1000, 1200"
                      className="flex-1 px-3 py-2 rounded-xl border border-[#fde68a] bg-white font-mono text-[11px] font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = spinDisplayDraft
                          .split(',')
                          .map((s) => Number(s.trim()))
                          .filter((n) => !isNaN(n) && n >= 0)
                          .slice(0, 6);
                        if (parsed.length < 1) {
                          showToast('Enter at least 1 showcase prize value (e.g. 200, 500, 800, 1000, 1200).');
                          return;
                        }
                        updateConfig('dailySpinDisplayPrizes', parsed);
                        setSpinDisplayDraft(parsed.join(', '));
                        showToast(`Saved showcase display slices: ${parsed.map((n) => `RM ${n}`).join(', ')}`);
                      }}
                      className="px-3 py-2 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white font-extrabold shrink-0 transition"
                    >
                      Save Show
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {(siteConfig.dailySpinDisplayPrizes || [200, 500, 800, 1000, 1200]).map((n, i) => (
                      <span
                        key={`admin-show-${i}`}
                        className="px-2 py-0.5 rounded-md bg-[#fef3c7] border border-[#f59e0b]/60 text-[#78350f] text-[10px] font-black tabular-nums"
                      >
                        RM {n}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Quick Spin Ticket Manager for Active User */}
                <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10.5px] font-extrabold text-[#132a1c] block">
                      Active User ({activeSessionUserId}) Spin Tickets
                    </span>
                    <span className="text-[10px] text-[#4b6355] font-bold tabular-nums">
                      Available: <strong className="text-[#15803d]">{activeSpinCredits}</strong> · Used:{' '}
                      <strong>{activeTotalSpinsUsed}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAdminAdjustSpinCredits(activeSessionUserId, 'add1')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[10.5px] font-extrabold transition"
                    >
                      +1 Spin
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdminAdjustSpinCredits(activeSessionUserId, 'add3')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#0f3f22] text-white text-[10.5px] font-extrabold transition"
                    >
                      +3 Spins
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdminAdjustSpinCredits(activeSessionUserId, 'reset')}
                      className="px-2.5 py-1.5 rounded-lg bg-[#fee2e2] hover:bg-[#fecaca] text-[#991b1b] text-[10.5px] font-extrabold transition"
                    >
                      Set 0
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">
                    Plan Close Default Return (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={siteConfig.planCloseReturnPercent ?? 100}
                    onChange={(e) =>
                      updateConfig(
                        'planCloseReturnPercent',
                        Math.max(0, Math.min(500, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <p className="text-[11px] text-[#5c7264] leading-snug">
                    Used when an active plan closes during upgrade (unless plan sets a fixed RM override).
                  </p>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#3f5949] block mb-1">
                  Maintenance Notice Message
                </label>
                <input
                  type="text"
                  value={siteConfig.maintenanceMessage}
                  onChange={(e) => updateConfig('maintenanceMessage', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs"
                />
              </div>

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportConfig}
                  className="px-3.5 py-2 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#dceee0]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Config JSON</span>
                </button>
                <button
                  type="button"
                  onClick={onResetAllDefaults}
                  className="px-3.5 py-2 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#fee2e2]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Site to Defaults</span>
                </button>
              </div>
            </div>
          </div>
          </div>
        )}

        {/* ==================== TAB: MALAYSIA GATEWAYS & QR MANAGER ==================== */}
        {activeTab === 'gateways' && (
          <div className="space-y-4">
            {/* Timer & Checkout Config */}
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-[#132a1c]">
                    Self-Hosted QR Payment Gateways ({gateways.length})
                  </h2>
                  <p className="text-[11px] text-[#5c7264]">
                    100% self-hosted (no third-party redirects). Change your QR, logo, or account anytime—users scan with auto-filled RM amount, orders stay Pending until you click Approve in Requests (instant live wallet credit).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingGateway(true);
                    setEditingGateway({
                      id: `gw-${Date.now()}`,
                      name: 'Boost / GrabPay QR',
                      provider: 'boost',
                      subtitle: 'Self-Hosted Malaysia QR · Auto-Amount',
                      accountName: 'RGF ROYAL FARM',
                      accountNumber: '120156849462',
                      bankName: 'DuitNow National QR (MY)',
                      duitnowPayload: '',
                      qrImageSrc: LOGOS.chowQrImg,
                      preferDynamicAmountQr: false,
                      enabled: true
                    });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Gateway</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#e4ece6]">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">
                    QR Countdown Timer (Seconds)
                  </label>
                  <input
                    type="number"
                    min={60}
                    max={3600}
                    step={30}
                    value={siteConfig.paymentCountdownSeconds}
                    onChange={(e) =>
                      updateConfig(
                        'paymentCountdownSeconds',
                        Math.max(60, Number(e.target.value) || 600)
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                  />
                  <span className="text-[10px] text-[#5c7264] mt-0.5 block">
                    {Math.floor(siteConfig.paymentCountdownSeconds / 60)} min{' '}
                    {siteConfig.paymentCountdownSeconds % 60}s per checkout
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-[#3f5949] block mb-1">
                    Checkout Payment Guide Text
                  </label>
                  <input
                    type="text"
                    value={siteConfig.paymentNoticeText}
                    onChange={(e) => updateConfig('paymentNoticeText', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                  />
                </div>
              </div>
            </div>

            {editingGateway && (
              <form
                onSubmit={handleSaveGateway}
                className="bg-white border-2 border-[#16a34a] rounded-2xl p-4 space-y-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                  <h3 className="text-sm font-extrabold text-[#14532d]">
                    {isCreatingGateway ? 'Add New Malaysia Payment Gateway' : `Edit ${editingGateway.name}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGateway(null);
                      setIsCreatingGateway(false);
                    }}
                    className="w-7 h-7 rounded-full hover:bg-[#edf4ee] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Gateway Name</label>
                    <input
                      type="text"
                      value={editingGateway.name}
                      onChange={(e) => setEditingGateway({ ...editingGateway, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Provider Style</label>
                    <select
                      value={editingGateway.provider}
                      onChange={(e) =>
                        setEditingGateway({
                          ...editingGateway,
                          provider: e.target.value as GatewayProvider
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                    >
                      <option value="duitnow">DuitNow QR (Pink/Crimson)</option>
                      <option value="tng">Touch &apos;n Go eWallet (Blue)</option>
                      <option value="maybank">Maybank MAE / Bank (Gold)</option>
                      <option value="boost">Boost / GrabPay (Red)</option>
                      <option value="bank">Other Malaysia Bank (Emerald)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Bank / Wallet Label</label>
                    <input
                      type="text"
                      value={editingGateway.bankName}
                      onChange={(e) => setEditingGateway({ ...editingGateway, bankName: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Recipient / Account Name</label>
                    <input
                      type="text"
                      value={editingGateway.accountName}
                      onChange={(e) =>
                        setEditingGateway({ ...editingGateway, accountName: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Account / DuitNow ID</label>
                    <input
                      type="text"
                      value={editingGateway.accountNumber}
                      onChange={(e) =>
                        setEditingGateway({ ...editingGateway, accountNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={editingGateway.subtitle}
                      onChange={(e) =>
                        setEditingGateway({ ...editingGateway, subtitle: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                </div>

                {/* Admin-Editable Gateway Logo (Displayed on QR Card, Header, Slip & Selector) */}
                <div className="bg-[#f0f9ff] border border-[#bae6fd] rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
                  <div className="w-14 h-14 rounded-xl bg-white border-2 border-[#7dd3fc] flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                    <img
                      src={
                        editingGateway.logoSrc ||
                        (editingGateway.provider === 'duitnow'
                          ? LOGOS.duitnowLogo
                          : editingGateway.provider === 'tng'
                          ? LOGOS.tngLogo
                          : LOGOS.darkGreenGold)
                      }
                      alt={editingGateway.name}
                      onError={(e) => {
                        const fallback =
                          editingGateway.provider === 'duitnow'
                            ? LOGOS.duitnowLogo
                            : editingGateway.provider === 'tng'
                            ? LOGOS.tngLogo
                            : LOGOS.darkGreenGold;
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="w-full h-full object-contain p-0.5"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="font-extrabold text-[#0c4a6e]">
                      Gateway Logo (Shows Inside Payment QR Card &amp; Checkout)
                    </p>
                    <input
                      type="text"
                      value={
                        editingGateway.logoSrc?.startsWith('data:')
                          ? '[Uploaded Logo Stored]'
                          : editingGateway.logoSrc || ''
                      }
                      onChange={(e) => {
                        if (!e.target.value.startsWith('[Uploaded')) {
                          setEditingGateway({ ...editingGateway, logoSrc: e.target.value });
                        }
                      }}
                      placeholder="Paste logo https:// URL or upload PNG/JPG"
                      className="w-full px-3 py-1.5 rounded-xl border border-[#bae6fd] bg-white text-[11px]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="px-3 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleGatewayLogoUpload}
                        className="hidden"
                      />
                    </label>
                    {editingGateway.logoSrc && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetLogo = editingGateway.logoSrc || '';
                          if (!targetLogo) return;
                          setGateways((prev) =>
                            prev.map((item) => ({ ...item, logoSrc: targetLogo }))
                          );
                          showToast('Logo applied to ALL payment gateways!');
                        }}
                        className="px-2.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white text-[10.5px] font-bold"
                      >
                        Apply to All
                      </button>
                    )}
                    {editingGateway.logoSrc && (
                      <button
                        type="button"
                        onClick={() => setEditingGateway({ ...editingGateway, logoSrc: '' })}
                        className="px-2.5 py-2 rounded-xl bg-white border border-[#fca5a5] text-[#b91c1c] text-[10.5px] font-bold hover:bg-[#fef2f2]"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* QR Upload + EMVCo Payload Decoder */}
                <div className="bg-[#f7f9f5] border border-[#cde0d1] rounded-2xl p-3.5 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <p className="font-extrabold text-[#132a1c]">
                        Upload Your DuitNow / TNG / Bank QR Photo
                      </p>
                      <p className="text-[10.5px] text-[#5c7264]">
                        Automatically reads your EMVCo DuitNow QR payload so user scan auto-fills their chosen RM amount.
                      </p>
                    </div>
                    <label className="px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{qrUploading ? 'Decoding QR...' : 'Upload QR Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleQrFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                    <div className="sm:col-span-2 space-y-2">
                      <div>
                        <label className="font-bold text-[#3f5949] block mb-1">
                          EMVCo DuitNow QR String (Auto-decoded from upload or paste)
                        </label>
                        <textarea
                          rows={2}
                          value={editingGateway.duitnowPayload}
                          onChange={(e) =>
                            setEditingGateway({ ...editingGateway, duitnowPayload: e.target.value })
                          }
                          placeholder="00020101021126... (Leave blank to auto-generate PayNet DuitNow QR from Account ID)"
                          className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-mono text-[11px]"
                        />
                        {isEmvCoPayload(editingGateway.duitnowPayload) && (
                          <span className="text-[10.5px] font-bold text-[#15803d] inline-block mt-1">
                            ✓ Valid EMVCo DuitNow payload detected — exact RM amount will auto-fill on scan!
                          </span>
                        )}
                      </div>
                      <div>
                        <label className="font-bold text-[#3f5949] block mb-1">
                          Or Direct QR Image URL (Optional)
                        </label>
                        <input
                          type="text"
                          value={
                            editingGateway.qrImageSrc.startsWith('data:')
                              ? '[Uploaded QR Image Stored]'
                              : editingGateway.qrImageSrc
                          }
                          onChange={(e) => {
                            if (!e.target.value.startsWith('[Uploaded')) {
                              setEditingGateway({ ...editingGateway, qrImageSrc: e.target.value });
                            }
                          }}
                          placeholder="https://..."
                          className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white text-[11px]"
                        />
                      </div>
                    </div>

                    <div className="bg-white border border-[#cde0d1] rounded-xl p-2.5 flex flex-col items-center justify-center text-center">
                      {editingGateway.qrImageSrc ? (
                        <>
                          <img
                            src={editingGateway.qrImageSrc}
                            alt="Uploaded QR"
                            className="w-24 h-24 object-contain rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingGateway({ ...editingGateway, qrImageSrc: '' })
                            }
                            className="text-[10px] font-bold text-[#b91c1c] mt-1.5 hover:underline"
                          >
                            Remove Image
                          </button>
                        </>
                      ) : (
                        <div className="py-4 text-[10.5px] text-[#5c7264]">
                          Dynamic QR auto-generated at checkout from merchant ID
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingGateway.preferDynamicAmountQr}
                        onChange={(e) =>
                          setEditingGateway({
                            ...editingGateway,
                            preferDynamicAmountQr: e.target.checked
                          })
                        }
                      />
                      <span>
                        Auto-Embed RM Amount (Keep OFF for static/personal DuitNow QRs to prevent scan errors)
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingGateway.enabled}
                        onChange={(e) =>
                          setEditingGateway({ ...editingGateway, enabled: e.target.checked })
                        }
                      />
                      <span>Enabled on Wallet Page</span>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#14532d] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Gateway</span>
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {gateways.map((gw) => (
                <div
                  key={gw.id}
                  className={`bg-white border rounded-2xl p-3.5 flex items-start gap-3 ${
                    gw.enabled ? 'border-[#cde0d1]' : 'border-[#e5e7eb] opacity-65'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#cde0d1] flex items-center justify-center shrink-0 overflow-hidden">
                    {gw.logoSrc ? (
                      <img
                        src={gw.logoSrc}
                        alt={gw.name}
                        onError={(e) => {
                          const fallback =
                            gw.provider === 'duitnow'
                              ? LOGOS.duitnowLogo
                              : gw.provider === 'tng'
                              ? LOGOS.tngLogo
                              : LOGOS.darkGreenGold;
                          if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                        }}
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : gw.qrImageSrc ? (
                      <img
                        src={gw.qrImageSrc}
                        alt={gw.name}
                        className="w-full h-full object-cover"
                      />
                    ) : gw.provider === 'duitnow' ? (
                      <img
                        src={LOGOS.duitnowLogo}
                        alt="DuitNow"
                        className="w-full h-full object-cover"
                      />
                    ) : gw.provider === 'tng' ? (
                      <img
                        src={LOGOS.tngLogo}
                        alt="Touch 'n Go eWallet"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <QrCode className="w-6 h-6 text-[#14532d]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-xs font-extrabold text-[#132a1c] truncate">{gw.name}</h3>
                          <span className="text-[9.5px] font-bold uppercase text-[#15803d] shrink-0">
                            {gw.provider}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#5c7264] truncate">{gw.bankName} · {gw.accountNumber}</p>
                        <p className="text-[10px] font-bold text-[#14532d] mt-0.5">
                          {gw.preferDynamicAmountQr || !gw.qrImageSrc
                            ? 'Auto-Amount Dynamic QR Enabled'
                            : 'Static Uploaded QR Photo'}
                        </p>
                      </div>
                      <img
                        src={gw.qrImageSrc || LOGOS.chowQrImg}
                        alt={`${gw.name} QR`}
                        className="w-12 h-12 rounded-lg object-contain bg-white border border-[#f8d0de] shrink-0"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 mt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreatingGateway(false);
                          setEditingGateway({ ...gw });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#edf6ef] text-[#14532d] text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit QR / Details
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setGateways((prev) =>
                            prev.map((item) =>
                              item.id === gw.id ? { ...item, enabled: !item.enabled } : item
                            )
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          gw.enabled
                            ? 'bg-[#dcfce7] text-[#15803d]'
                            : 'bg-[#f3f4f6] text-[#4b5563]'
                        }`}
                      >
                        {gw.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGateway(gw.id)}
                        className="px-2 py-1 rounded-lg bg-[#fef2f2] text-[#b91c1c] text-[11px] font-bold inline-flex items-center gap-1 ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: PLANS MANAGER ==================== */}
        {activeTab === 'plans' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-white border border-[#cde0d1] rounded-2xl p-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#132a1c]">
                  Manage Ranch Investment Plans ({tiers.length})
                </h2>
                <p className="text-[11px] text-[#5c7264]">
                  Every plan here controls Ranch tiers, deposit price, daily return %, feeding rounds &amp; task reward.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setTiers((prev) =>
                      prev.map((t) => ({
                        ...t,
                        durationDays: t.id === 'intern' ? 1 : t.durationDays,
                        locked: !['intern', 'r1', 'r2', 'r3'].includes(t.id)
                      }))
                    )
                  }
                  className="px-2.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] border border-[#cbd5e1] text-[#334155] text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Keep Only Free + R1–R3</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTiers((prev) => prev.map((t) => ({ ...t, locked: false })))}
                  className="px-2.5 py-2 rounded-xl bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#b8dfc0] text-[#14532d] text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock All</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingPlan(true);
                    setEditingPlan({
                      id: `plan-${Date.now()}`,
                      category: 'dairy',
                      name: 'New Royal Goat Plan',
                      subtitle: 'Custom dairy & breeding package',
                      dailyRate: 0.45,
                      minAmount: 1000,
                      durationDays: 120,
                      maxRounds: 5,
                      taskReward: 1.5,
                      stockLabel: '15 Goats (Boer & Saanen)',
                      bonus: '',
                      featured: false,
                      enabled: true,
                      locked: false,
                      logoSrc: LOGOS.darkGreenGold
                    });
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Plan</span>
                </button>
              </div>
            </div>

            {editingPlan && (
              <form
                onSubmit={handleSavePlan}
                className="bg-white border-2 border-[#16a34a] rounded-2xl p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                  <h3 className="text-sm font-extrabold text-[#14532d]">
                    {isCreatingPlan ? 'Create New Goat Plan' : `Edit ${editingPlan.name}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPlan(null);
                      setIsCreatingPlan(false);
                    }}
                    className="w-7 h-7 rounded-full hover:bg-[#edf4ee] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Plan Name</label>
                    <input
                      type="text"
                      value={editingPlan.name}
                      onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={editingPlan.subtitle}
                      onChange={(e) => setEditingPlan({ ...editingPlan, subtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Category</label>
                    <select
                      value={editingPlan.category}
                      onChange={(e) =>
                        setEditingPlan({
                          ...editingPlan,
                          category: e.target.value as 'dairy' | 'breeding'
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                    >
                      <option value="dairy">Dairy Goat</option>
                      <option value="breeding">Breeding Flock</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Min Invest (RM)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingPlan.minAmount}
                      onChange={(e) =>
                        setEditingPlan({ ...editingPlan, minAmount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Daily Return (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={editingPlan.dailyRate}
                      onChange={(e) =>
                        setEditingPlan({ ...editingPlan, dailyRate: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Duration (Days)</label>
                    <input
                      type="number"
                      min={1}
                      value={editingPlan.durationDays}
                      onChange={(e) =>
                        setEditingPlan({ ...editingPlan, durationDays: Number(e.target.value) || 1 })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Daily Tasks Allowed / Day</label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={editingPlan.maxRounds}
                      onChange={(e) =>
                        setEditingPlan({ ...editingPlan, maxRounds: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Reward per Task (RM)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={editingPlan.taskReward}
                      onChange={(e) =>
                        setEditingPlan({ ...editingPlan, taskReward: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Goat Stock Label</label>
                    <input
                      type="text"
                      value={editingPlan.stockLabel}
                      onChange={(e) => setEditingPlan({ ...editingPlan, stockLabel: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Bonus Text (Optional)</label>
                    <input
                      type="text"
                      value={editingPlan.bonus || ''}
                      onChange={(e) => setEditingPlan({ ...editingPlan, bonus: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Close Return Override (RM, 0 = Auto %)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min={0}
                      value={editingPlan.closeReturnBonus ?? 0}
                      onChange={(e) =>
                        setEditingPlan({
                          ...editingPlan,
                          closeReturnBonus: Math.max(0, Number(e.target.value) || 0)
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Plan Goat Photo / Badge</label>
                    <div className="flex items-center gap-2">
                      <img
                        src={editingPlan.logoSrc}
                        alt="Preview"
                        className="w-9 h-9 rounded-lg object-cover border border-[#cde0d1] shrink-0 bg-white"
                      />
                      <select
                        value={editingPlan.logoSrc}
                        onChange={(e) => setEditingPlan({ ...editingPlan, logoSrc: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                      >
                        {LOGO_OPTIONS.map((opt) => (
                          <option key={opt.src} value={opt.src}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-end gap-4 pb-2">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!editingPlan.featured}
                        onChange={(e) => setEditingPlan({ ...editingPlan, featured: e.target.checked })}
                      />
                      <span>Featured</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingPlan.enabled}
                        onChange={(e) => setEditingPlan({ ...editingPlan, enabled: e.target.checked })}
                      />
                      <span>Enabled</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer text-[#475569]">
                      <input
                        type="checkbox"
                        checked={!!editingPlan.locked}
                        onChange={(e) => setEditingPlan({ ...editingPlan, locked: e.target.checked })}
                      />
                      <span>Locked (Soon)</span>
                    </label>
                  </div>
                </div>

                {/* Live Daily Plan Income Preview */}
                <div className="bg-[#edf6ef] border border-[#b8dfc0] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
                  <span className="font-bold text-[#14532d]">
                    Daily Task Payout: {editingPlan.maxRounds} tasks × RM {editingPlan.taskReward.toFixed(2)} ={' '}
                    <strong>RM {(editingPlan.maxRounds * editingPlan.taskReward).toFixed(2)} / day</strong>
                  </span>
                  <span className="font-bold text-[#3f5949]">
                    Plan Daily Yield: <strong>RM {((editingPlan.minAmount * editingPlan.dailyRate) / 100).toFixed(2)} / day</strong>
                  </span>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#14532d] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Plan</span>
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {tiers.map((tier) => (
                <div
                  key={tier.id}
                  className={`bg-white border rounded-2xl p-3.5 flex items-start gap-3 ${
                    tier.enabled ? 'border-[#cde0d1]' : 'border-[#e5e7eb] opacity-65'
                  }`}
                >
                  <img
                    src={tier.logoSrc}
                    alt={tier.name}
                    className="w-14 h-14 rounded-xl object-cover border border-[#dce6de] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold text-[#132a1c] truncate">{tier.name}</h3>
                      <span className="text-[10px] font-bold text-[#15803d] uppercase shrink-0">
                        {tier.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5c7264] truncate">{tier.subtitle}</p>
                    <p className="text-[11px] text-[#132a1c] font-semibold mt-1 tabular-nums">
                      Min RM {tier.minAmount.toLocaleString()} · {tier.dailyRate}%/day · {tier.maxRounds} tasks/day · RM{' '}
                      {tier.taskReward.toFixed(2)}/task (RM {(tier.maxRounds * tier.taskReward).toFixed(2)}/day)
                    </p>
                    <p className="text-[10.5px] text-[#b45309] font-bold mt-0.5 tabular-nums">
                      Close Return:{' '}
                      {tier.closeReturnBonus && tier.closeReturnBonus > 0
                        ? `Fixed RM ${tier.closeReturnBonus.toFixed(2)}`
                        : `${siteConfig.planCloseReturnPercent ?? 100}% + Unclaimed Daily Profit`}
                    </p>
                    <div className="flex items-center gap-1.5 mt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreatingPlan(false);
                          setEditingPlan({ ...tier });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#edf6ef] text-[#14532d] text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTiers((prev) =>
                            prev.map((t) => (t.id === tier.id ? { ...t, enabled: !t.enabled } : t))
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          tier.enabled
                            ? 'bg-[#dcfce7] text-[#15803d]'
                            : 'bg-[#f3f4f6] text-[#4b5563]'
                        }`}
                      >
                        {tier.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTiers((prev) =>
                            prev.map((t) => (t.id === tier.id ? { ...t, locked: !t.locked } : t))
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                          tier.locked
                            ? 'bg-[#334155] text-white'
                            : 'bg-[#f1f5f9] text-[#334155] border border-[#cbd5e1]'
                        }`}
                      >
                        {tier.locked ? (
                          <>
                            <Lock className="w-3 h-3" /> Locked
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" /> Open
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlan(tier.id)}
                        className="px-2 py-1 rounded-lg bg-[#fef2f2] text-[#b91c1c] text-[11px] font-bold inline-flex items-center gap-1 ml-auto"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Plan Upgrade / Close Return Bonus Manager */}
            <div className="bg-white border-2 border-[#eab308]/70 rounded-2xl p-4 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e4ece6] pb-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-[#ca8a04]" />
                    <span>
                      Plan Upgrade &amp; Old Plan Close Return Manager ({planUpgradeReturns.length})
                    </span>
                  </h3>
                  <p className="text-[11px] text-[#5c7264] mt-0.5">
                    When a user switches to a new plan, their old plan closes. Set Auto-Return ON/OFF or manually approve &amp; credit exact RM return bonus.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = siteConfig.planCloseAutoReturnEnabled === false;
                      updateConfig('planCloseAutoReturnEnabled', next);
                      showToast(`Plan Close Auto-Return ${next ? 'enabled' : 'disabled (Admin review)'}.`);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                      siteConfig.planCloseAutoReturnEnabled !== false
                        ? 'bg-[#16a34a] text-white'
                        : 'bg-[#fef3c7] text-[#92400e] border border-[#f59e0b]'
                    }`}
                  >
                    {siteConfig.planCloseAutoReturnEnabled !== false
                      ? 'Auto-Return: ON'
                      : 'Auto-Return: OFF (Manual)'}
                  </button>
                  <div className="flex items-center gap-1.5 bg-[#f7f9f5] border border-[#cde0d1] rounded-xl px-2.5 py-1 text-[11px]">
                    <span className="font-bold text-[#3f5949]">Return %:</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={siteConfig.planCloseReturnPercent ?? 100}
                      onChange={(e) =>
                        updateConfig(
                          'planCloseReturnPercent',
                          Math.max(0, Math.min(500, Number(e.target.value) || 0))
                        )
                      }
                      className="w-14 bg-transparent font-extrabold text-[#14532d] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Direct Admin Return Bonus Sender */}
              <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl p-3 space-y-2.5">
                <p className="text-xs font-extrabold text-[#92400e]">
                  Send Direct Plan Close Return Bonus to Member
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                  <select
                    value={manualReturnUserId}
                    onChange={(e) => setManualReturnUserId(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-[#fcd34d] bg-white font-bold text-[#132a1c]"
                  >
                    {managedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.id})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    step="0.5"
                    value={manualReturnAmount}
                    onChange={(e) => setManualReturnAmount(e.target.value)}
                    placeholder="Return RM Amount"
                    className="px-2.5 py-2 rounded-xl border border-[#fcd34d] bg-white font-extrabold tabular-nums"
                  />
                  <input
                    type="text"
                    value={manualReturnNote}
                    onChange={(e) => setManualReturnNote(e.target.value)}
                    placeholder="Reason / Closed Plan Name"
                    className="px-2.5 py-2 rounded-xl border border-[#fcd34d] bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onAdminManualPlanCloseBonus(
                        manualReturnUserId,
                        Number(manualReturnAmount),
                        manualReturnNote
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Return Bonus</span>
                  </button>
                </div>
              </div>

              {/* Closed Plan Return Queue & History */}
              {planUpgradeReturns.length === 0 ? (
                <p className="text-xs text-[#5c7264] bg-[#f7f9f5] border border-[#dce6de] rounded-xl px-3.5 py-3">
                  No plan close returns recorded yet. When a user switches from an active plan to a new plan, it appears here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {planUpgradeReturns.map((rec) => {
                    const editedAmountStr =
                      planReturnAmountEdits[rec.id] ?? rec.returnAmount.toFixed(2);
                    const editedNoteStr = planReturnNoteEdits[rec.id] ?? rec.note ?? '';
                    return (
                      <div
                        key={rec.id}
                        className={`rounded-xl border p-3 space-y-2 text-xs ${
                          rec.status === 'pending'
                            ? 'bg-[#fffef5] border-[#f59e0b]'
                            : 'bg-[#f7f9f5] border-[#dce6de]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-extrabold text-[#132a1c]">
                              {rec.fullName} ({rec.userId})
                            </span>
                            <span className="text-[11px] text-[#5c7264] block">
                              Closed: <strong>{rec.oldPlanName}</strong> → Activated:{' '}
                              <strong>{rec.newPlanName}</strong>
                            </span>
                            <span className="text-[10.5px] text-[#5c7264] tabular-nums">
                              {rec.createdAt}
                              {rec.unclaimedProfit > 0
                                ? ` · Unclaimed Profit: RM ${rec.unclaimedProfit.toFixed(2)}`
                                : ''}
                            </span>
                          </div>
                          <div className="text-right shrink-0">
                            <strong className="text-sm font-extrabold text-[#15803d] tabular-nums block">
                              +RM {rec.returnAmount.toFixed(2)}
                            </strong>
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                rec.status === 'pending'
                                  ? 'bg-[#fef3c7] text-[#92400e]'
                                  : rec.status === 'rejected'
                                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                                  : 'bg-[#dcfce7] text-[#15803d]'
                              }`}
                            >
                              {rec.status}
                            </span>
                          </div>
                        </div>

                        {rec.status === 'pending' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                            <input
                              type="number"
                              min={0}
                              step="0.5"
                              value={editedAmountStr}
                              onChange={(e) =>
                                setPlanReturnAmountEdits((prev) => ({
                                  ...prev,
                                  [rec.id]: e.target.value
                                }))
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-extrabold tabular-nums"
                              placeholder="Return RM"
                            />
                            <input
                              type="text"
                              value={editedNoteStr}
                              onChange={(e) =>
                                setPlanReturnNoteEdits((prev) => ({
                                  ...prev,
                                  [rec.id]: e.target.value
                                }))
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white sm:col-span-2"
                              placeholder="Admin remark..."
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminProcessPlanReturn(
                                    rec.id,
                                    'returned',
                                    Number(editedAmountStr),
                                    editedNoteStr
                                  )
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#16a34a] text-white font-extrabold inline-flex items-center justify-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" /> Return RM
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminProcessPlanReturn(
                                    rec.id,
                                    'rejected',
                                    Number(editedAmountStr),
                                    editedNoteStr
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#fee2e2] text-[#b91c1c] font-bold"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ) : (
                          rec.note && (
                            <p className="text-[11px] text-[#4b6355]">
                              Note: {rec.note}
                              {rec.processedAt ? ` · Processed ${rec.processedAt}` : ''}
                            </p>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ALL USERS LIST & BALANCE CONTROL ==================== */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Step-by-Step Guide Header */}
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#132a1c] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#16a34a]" />
                    <span>All Users Management ({managedUsers.length})</span>
                  </h2>
                  <p className="text-[11px] text-[#5c7264] mt-0.5">
                    Step 1: Filter or search member · Step 2: Edit A–Z, Login, Chat, or Ban · Step 3: Adjust RM Balance &amp; Plan below
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => jumpToApprovalQueue('all')}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5" />
                    <span>Deposit &amp; Withdraw ({pendingRequests.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddUserForm((prev) => !prev)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{showAddUserForm ? 'Close Form' : 'Add User'}</span>
                  </button>
                </div>
              </div>

              {serverStatusChecked && serverReachable && !merchantAdminToken && (
                <div className="bg-[#fffbeb] border border-[#fcd34d] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#92400e]">
                    Unlock Cloud SQL Server Admin once so all user edits, balance updates &amp; registrations save live across every phone.
                  </span>
                  <button
                    type="button"
                    onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : handleTabSelect('sync'))}
                    className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#166534] text-white text-[11px] font-extrabold shrink-0"
                  >
                    Unlock Cloud SQL →
                  </button>
                </div>
              )}

              {/* Step 1: Status Filter + Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                  {(
                    [
                      { id: 'all', label: `All Users (${managedUsers.length})` },
                      {
                        id: 'active',
                        label: `Active (${managedUsers.filter((u) => u.status === 'active').length})`
                      },
                      {
                        id: 'vip',
                        label: `VIP Plan (${managedUsers.filter((u) => Boolean(u.activePlanId)).length})`
                      },
                      {
                        id: 'banned',
                        label: `Banned (${managedUsers.filter((u) => u.status === 'banned').length})`
                      }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserStatusFilter(f.id)}
                      className={`px-2.5 py-1.5 rounded-lg border transition whitespace-nowrap tabular-nums ${
                        userStatusFilter === f.id
                          ? 'bg-[#14532d] text-white border-[#14532d]'
                          : 'bg-[#f7f9f5] text-[#3f5949] border-[#cde0d1] hover:bg-[#edf6ef]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#5c7264] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search ID, name, phone, email..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs outline-none focus:border-[#16a34a]"
                  />
                </div>
              </div>

              {showAddUserForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newUserName.trim()) {
                      showToast('Please enter user full name.');
                      return;
                    }
                    onAdminCreateUser(
                      newUserName.trim(),
                      newUserEmail.trim(),
                      newUserPhone.trim(),
                      Math.max(0, Number(newUserBalance) || 0)
                    );
                    setNewUserName('');
                    setNewUserEmail('');
                    setNewUserPhone('+60');
                    setNewUserBalance('0');
                    setShowAddUserForm(false);
                  }}
                  className="bg-[#f7f9f5] border border-[#b8dfc0] rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs items-end"
                >
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Full Name</label>
                    <input
                      type="text"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="Ahmad Faizal"
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="user@email.com"
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Phone</label>
                    <input
                      type="text"
                      value={newUserPhone}
                      onChange={(e) => setNewUserPhone(e.target.value)}
                      placeholder="+60123456789"
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Start Balance (RM)</label>
                    <input
                      type="number"
                      min={0}
                      value={newUserBalance}
                      onChange={(e) => setNewUserBalance(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white font-bold tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-white font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Create User</span>
                  </button>
                </form>
              )}

              {/* Step 2: User Cards Grid */}
              {filteredManagedUsers.length === 0 ? (
                <div className="text-center py-8 bg-[#f7f9f5] rounded-xl border border-dashed border-[#cde0d1]">
                  <p className="text-xs font-bold text-[#3f5949]">
                    No members match the current filter or search.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearch('');
                      setUserStatusFilter('all');
                    }}
                    className="mt-2 text-xs font-extrabold text-[#16a34a] hover:underline"
                  >
                    Reset Filter &amp; Show All ({managedUsers.length})
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredManagedUsers.map((u) => {
                    const isActiveSession = u.id === activeSessionUserId;
                    const isSelected = u.id === effectiveSelectedUserId;
                    const isBanned = u.status === 'banned';
                    const uPlan = tiers.find((t) => t.id === u.activePlanId);
                    const unreadFromUser = supportMessages.filter(
                      (m) =>
                        m.sender === 'user' &&
                        !m.readByAdmin &&
                        (m.userId || activeSessionUserId) === u.id
                    ).length;

                    return (
                      <div
                        key={u.id}
                        className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                          isBanned
                            ? 'bg-[#fef2f2] border-[#fecaca]'
                            : isSelected
                            ? 'bg-[#edf6ef] border-[#16a34a]'
                            : 'bg-[#f7f9f5] border-[#dce6de]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <img
                              src={u.avatarLogo || LOGOS.darkGreenGold}
                              alt={u.fullName}
                              className="w-9 h-9 rounded-full object-cover border border-[#86efac] shrink-0 mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-xs font-extrabold text-[#14532d]">
                                  {u.id}
                                </span>
                                {isActiveSession && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#14532d] text-white text-[9.5px] font-extrabold">
                                    LIVE
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold uppercase ${
                                    isBanned
                                      ? 'bg-[#dc2626] text-white'
                                      : 'bg-[#dcfce7] text-[#15803d]'
                                  }`}
                                >
                                  {isBanned ? 'BANNED' : 'ACTIVE'}
                                </span>
                              </div>
                              <p className="text-xs font-extrabold text-[#132a1c] truncate mt-0.5">
                                {u.fullName}
                              </p>
                              <p className="text-[10.5px] text-[#5c7264] truncate">
                                {u.phone || '+60'} · {u.email || 'No email'}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <span className="text-[10px] text-[#5c7264] block font-semibold">
                              Balance
                            </span>
                            <strong className="text-sm font-extrabold text-[#132a1c]">
                              RM {u.walletBalance.toFixed(2)}
                            </strong>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1 text-[10px] text-[#3f5949] bg-white/85 rounded-xl px-2.5 py-1.5 border border-[#e4ece6] tabular-nums">
                          <div className="min-w-0">
                            <span className="text-[#5c7264] block text-[9px]">Plan</span>
                            <strong className="truncate block text-[#14532d]">
                              {uPlan ? uPlan.levelCode || uPlan.name : 'None'}
                            </strong>
                          </div>
                          <div className="text-center">
                            <span className="text-[#5c7264] block text-[9px]">Earned</span>
                            <strong className="text-[#15803d]">RM {u.totalEarnings.toFixed(0)}</strong>
                          </div>
                          <div className="text-right">
                            <span className="text-[#5c7264] block text-[9px]">Spins / Ref</span>
                            <strong>{u.spinCredits ?? 0} · {u.validReferralsCount ?? 0}</strong>
                          </div>
                        </div>

                        {u.legacySnapshot && (
                          <div className="bg-[#fffbeb] border border-[#fcd34d] rounded-xl px-2.5 py-2 text-[10px] text-[#92400e] flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-extrabold block">
                                Old Phone Data: RM {Number(u.legacySnapshot.walletBalance || 0).toFixed(2)}
                                {Number(u.legacySnapshot.totalEarnings || 0) > 0
                                  ? ` · Earned RM ${Number(u.legacySnapshot.totalEarnings).toFixed(0)}`
                                  : ''}
                                {u.legacySnapshot.activePlanId
                                  ? ` · Plan ${u.legacySnapshot.activePlanId.toUpperCase()}`
                                  : ''}
                              </span>
                              <span className="text-[9px] font-semibold opacity-80">
                                Verify before restoring · {u.legacySnapshot.capturedAt}
                              </span>
                            </div>
                            {onAdminRestoreLegacyBalance && (
                              <button
                                type="button"
                                onClick={() => onAdminRestoreLegacyBalance(u.id)}
                                className="px-2.5 py-1 rounded-lg bg-[#d97706] hover:bg-[#b45309] text-white text-[10px] font-extrabold shrink-0 transition"
                              >
                                Restore RM {Number(u.legacySnapshot.walletBalance || 0).toFixed(2)}
                              </button>
                            )}
                          </div>
                        )}

                        {isBanned && u.banReason && (
                          <p className="text-[10.5px] text-[#991b1b] font-semibold bg-white/80 rounded-lg px-2 py-1 border border-[#fecaca]">
                            Reason: {u.banReason}
                          </p>
                        )}

                        {banningUserId === u.id && !isBanned && (
                          <div className="bg-white border border-[#fecaca] rounded-xl p-2 space-y-1.5 text-xs">
                            <input
                              type="text"
                              value={banReasonInput}
                              onChange={(e) => setBanReasonInput(e.target.value)}
                              placeholder="Optional ban reason (e.g. Policy violation)"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#fecaca] text-[11px]"
                            />
                            <div className="flex gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setBanningUserId(null);
                                  setBanReasonInput('');
                                }}
                                className="px-2 py-1 rounded-lg bg-[#f3f4f6] text-[10.5px] font-bold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onAdminToggleBanUser(u.id, banReasonInput.trim() || undefined);
                                  setBanningUserId(null);
                                  setBanReasonInput('');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#dc2626] text-white text-[10.5px] font-extrabold"
                              >
                                Confirm Ban
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserId(u.id);
                              setEditingUserId(u.id);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#0f3f22] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 shadow-xs transition"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit (A–Z)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUserId(u.id);
                              document
                                .getElementById('admin-balance-plan-control')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Balance</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onAdminSwitchActiveUser(u.id);
                              onClose();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                          >
                            <LogIn className="w-3 h-3" />
                            <span>Login User</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedChatUserId(u.id);
                              setActiveTab('support');
                              onMarkSupportReadByAdmin(u.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#cde0d1] text-[#14532d] hover:bg-[#edf6ef] text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Chat{unreadFromUser > 0 ? ` (${unreadFromUser})` : ''}</span>
                          </button>

                          {onAdminNotifyUserToChat && (
                            <button
                              type="button"
                              onClick={() => {
                                onAdminNotifyUserToChat(u.id);
                                setSelectedChatUserId(u.id);
                                setActiveTab('support');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                              title="Send chat invitation notification to this user"
                            >
                              <Bell className="w-3 h-3" />
                              <span>Notify Chat</span>
                            </button>
                          )}

                          {isBanned ? (
                            <button
                              type="button"
                              onClick={() => onAdminToggleBanUser(u.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#dcfce7] text-[#15803d] text-[10.5px] font-bold inline-flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Unban</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setBanningUserId(u.id);
                                setBanReasonInput('');
                                setConfirmDeleteUserId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#fee2e2] text-[#b91c1c] text-[10.5px] font-bold inline-flex items-center justify-center gap-1"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Ban</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteUserId(u.id);
                              setBanningUserId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#fee2e2] border border-[#fca5a5] text-[#b91c1c] text-[10.5px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                            title="Delete user and all related data"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>

                        {confirmDeleteUserId === u.id && (
                          <div className="bg-[#fef2f2] border border-[#f87171] rounded-xl p-2.5 space-y-2 text-[11px]">
                            <p className="font-extrabold text-[#991b1b]">
                              Delete {u.fullName} ({u.id}) &amp; all data (requests + chat)?
                            </p>
                            <div className="flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(null)}
                                className="px-2.5 py-1 rounded-lg bg-white border border-[#d1d5db] text-[#374151] font-bold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onAdminDeleteUser(u.id);
                                  setConfirmDeleteUserId(null);
                                }}
                                className="px-3 py-1 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white font-extrabold inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Confirm Delete</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 3: Selected User Balance & Active Session Plan Control */}
            <div
              id="admin-balance-plan-control"
              className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold text-[#132a1c]">
                    Step 3 · Balance &amp; Plan Control
                  </h2>
                  <p className="text-[11px] text-[#5c7264]">
                    Add/Deduct RM balance or assign plan for the selected user
                  </p>
                </div>
                <select
                  value={effectiveSelectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs font-extrabold text-[#14532d]"
                >
                  {managedUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.id} · {u.fullName}
                    </option>
                  ))}
                </select>
              </div>

              {selectedManagedUser && (() => {
                const selectedUserPlan = tiers.find((t) => t.id === selectedManagedUser.activePlanId);
                const selectedBoundList =
                  Array.isArray(selectedManagedUser.boundAccounts) &&
                  selectedManagedUser.boundAccounts.length > 0
                    ? selectedManagedUser.boundAccounts
                    : selectedManagedUser.id === activeSessionUserId && userProfile
                    ? userProfile.boundAccounts
                    : [];
                return (
                  <div className="bg-[#f7f9f5] border border-[#dce6de] rounded-xl p-3 space-y-1 text-xs tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Selected User:{' '}
                        <strong className="text-[#14532d]">
                          {selectedManagedUser.fullName} ({selectedManagedUser.id})
                        </strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase ${
                            selectedManagedUser.status === 'banned'
                              ? 'text-[#dc2626]'
                              : 'text-[#15803d]'
                          }`}
                        >
                          {selectedManagedUser.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingUserId(selectedManagedUser.id)}
                          className="px-2 py-0.5 rounded-md bg-[#14532d] text-white text-[10px] font-extrabold"
                        >
                          Edit A–Z / Accounts
                        </button>
                      </div>
                    </div>
                    <p>
                      Wallet Balance: <strong>RM {selectedManagedUser.walletBalance.toFixed(2)}</strong>
                      {' · '}Phone: <strong className="font-mono">{selectedManagedUser.phone || '+60'}</strong>
                    </p>
                    <p>
                      Active Plan:{' '}
                      <strong>
                        {selectedManagedUser.id === activeSessionUserId
                          ? `${activePlan ? activePlan.name : 'None'} · ${
                              hasDeposited ? 'Verified' : 'Locked'
                            }`
                          : selectedUserPlan
                          ? `${selectedUserPlan.levelCode || selectedUserPlan.name} (${selectedUserPlan.name})`
                          : 'None'}
                      </strong>
                    </p>
                    <p>
                      Bound Payout Accounts:{' '}
                      <strong>
                        {selectedBoundList.length > 0
                          ? selectedBoundList
                              .map(
                                (b) =>
                                  `${b.bankName || b.gatewayName}: ${b.accountNumber} (${b.accountName})`
                              )
                              .join(' · ')
                          : 'None'}
                      </strong>
                    </p>
                  </div>
                );
              })()}

              <div className="space-y-2 text-xs">
                <label className="font-bold text-[#3f5949] block">
                  Credit / Debit Balance for {effectiveSelectedUserId} (RM)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="number"
                    min={1}
                    value={adminBalanceInput}
                    onChange={(e) => setAdminBalanceInput(e.target.value)}
                    className="flex-1 min-w-[110px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onAdminCreditDebit(
                        Number(adminBalanceInput) || 0,
                        'credit',
                        effectiveSelectedUserId
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-bold"
                  >
                    + Add Balance
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAdminCreditDebit(
                        Number(adminBalanceInput) || 0,
                        'debit',
                        effectiveSelectedUserId
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#ea580c] hover:bg-[#c2410c] text-white font-bold"
                  >
                    - Deduct
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[50, 150, 450, 1000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        onAdminCreditDebit(preset, 'credit', effectiveSelectedUserId)
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-[10.5px] font-bold hover:bg-[#dcfce7] tabular-nums"
                    >
                      +RM {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 text-xs pt-1 border-t border-[#e4ece6]">
                <label className="font-bold text-[#3f5949] block">
                  Assign Active Plan for {effectiveSelectedUserId}
                </label>
                <select
                  value={
                    selectedManagedUser
                      ? selectedManagedUser.activePlanId || ''
                      : activePlanId || ''
                  }
                  onChange={(e) =>
                    onAdminAssignPlan(e.target.value || null, effectiveSelectedUserId)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                >
                  <option value="">-- No Active Plan (Locked) --</option>
                  {tiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (Min RM {t.minAmount})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onAdminResetDailyProgress(effectiveSelectedUserId)}
                  className="px-3 py-2 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Reset Today&apos;s Tasks</span>
                </button>
                <button
                  type="button"
                  onClick={onAdminResetUserToZero}
                  className="px-3 py-2 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-bold inline-flex items-center gap-1"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Reset Session to RM 0</span>
                </button>
              </div>

              {transactions.length > 0 && (
                <div className="pt-2 border-t border-[#e4ece6] space-y-1">
                  <p className="text-[11px] font-bold text-[#5c7264]">Recent Ledger Entries</p>
                  {transactions.slice(0, 4).map((tx) => (
                    <div key={tx.id} className="flex justify-between text-[11px] tabular-nums">
                      <span className="truncate text-[#3f5949]">
                        {tx.type} · {tx.method}
                      </span>
                      <strong className="text-[#132a1c] shrink-0">
                        RM {tx.amount.toFixed(2)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: DEPOSIT & WITHDRAWAL STEP-BY-STEP ==================== */}
        {activeTab === 'finance' && (
          <div className="space-y-4">
            {/* Step 1: Dedicated Deposit vs Withdrawal Queue Selector */}
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2.5">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#132a1c] flex items-center gap-2">
                    <ArrowDownUp className="w-4 h-4 text-[#16a34a]" />
                    <span>Deposit &amp; Withdrawal Approvals (Step by Step)</span>
                  </h2>
                  <p className="text-[11px] text-[#5c7264] mt-0.5">
                    Step 1: Select Pending Deposits or Withdrawals · Step 2: Check proof &amp; tap Approve or Reject
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabSelect('users')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#cde0d1] text-[#14532d] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Open All Users ({managedUsers.length})</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
                <button
                  type="button"
                  onClick={() => {
                    setQueueStatusFilter('pending');
                    setQueueTypeFilter('deposit');
                  }}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    queueStatusFilter === 'pending' && queueTypeFilter === 'deposit'
                      ? 'bg-[#ecfdf5] border-[#16a34a]'
                      : 'bg-[#f7f9f5] border-[#dce6de] hover:bg-[#ecfdf5]'
                  }`}
                >
                  <span className="text-[10.5px] font-extrabold text-[#15803d] block">
                    01 · Pending Deposits
                  </span>
                  <strong className="text-lg font-extrabold text-[#132a1c] block mt-0.5">
                    {pendingDeposits.length} Request{pendingDeposits.length === 1 ? '' : 's'}
                  </strong>
                  <span className="text-[11px] font-bold text-[#3f5949]">
                    Total: RM {pendingDepositsTotalRm.toFixed(2)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQueueStatusFilter('pending');
                    setQueueTypeFilter('withdraw');
                  }}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    queueStatusFilter === 'pending' && queueTypeFilter === 'withdraw'
                      ? 'bg-[#fffbeb] border-[#f59e0b]'
                      : 'bg-[#f7f9f5] border-[#dce6de] hover:bg-[#fffbeb]'
                  }`}
                >
                  <span className="text-[10.5px] font-extrabold text-[#b45309] block">
                    02 · Pending Withdrawals
                  </span>
                  <strong className="text-lg font-extrabold text-[#132a1c] block mt-0.5">
                    {pendingWithdraws.length} Request{pendingWithdraws.length === 1 ? '' : 's'}
                  </strong>
                  <span className="text-[11px] font-bold text-[#3f5949]">
                    Total: RM {pendingWithdrawsTotalRm.toFixed(2)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQueueStatusFilter('all');
                    setQueueTypeFilter('all');
                  }}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    queueStatusFilter === 'all' && queueTypeFilter === 'all'
                      ? 'bg-[#edf6ef] border-[#14532d]'
                      : 'bg-[#f7f9f5] border-[#dce6de] hover:bg-[#edf6ef]'
                  }`}
                >
                  <span className="text-[10.5px] font-extrabold text-[#14532d] block">
                    03 · Full History &amp; All
                  </span>
                  <strong className="text-lg font-extrabold text-[#132a1c] block mt-0.5">
                    {requests.length} Total Record{requests.length === 1 ? '' : 's'}
                  </strong>
                  <span className="text-[11px] font-bold text-[#3f5949]">
                    Approved, Rejected &amp; Pending
                  </span>
                </button>
              </div>

              {!serverReachable && (
                <div className="bg-[#fef2f2] border border-[#f87171] rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#991b1b]">
                  {typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
                    ? 'Static Preview Link: Approvals cannot update Cloud SQL from ais-pre. Open your live Full-Stack Admin URL (ais-dev).'
                    : `Backend API (/api) is temporarily unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'} (Cloudflare D1 daily limit 429 or missing "DB" binding).`}
                </div>
              )}
              {serverStatusChecked && serverReachable && !merchantAdminToken && (
                <div className="bg-[#fffbeb] border border-[#fcd34d] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#92400e]">
                    Unlock Cloud SQL Server Admin once so approvals credit client wallets across all phones.
                  </span>
                  <button
                    type="button"
                    onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : handleTabSelect('sync'))}
                    className="px-3 py-1.5 rounded-lg bg-[#14532d] hover:bg-[#166534] text-white text-[11px] font-extrabold shrink-0"
                  >
                    Unlock Cloud SQL Now →
                  </button>
                </div>
              )}
            </div>

            {/* Step 2: Live Approval Queue Card */}
            <AdminApprovalQueueCard
              requests={requests}
              managedUsers={managedUsers}
              onApproveRequest={onApproveRequest}
              onRejectRequest={onRejectRequest}
              onDeleteRequest={onAdminDeleteRequest}
              serverUnlocked={Boolean(merchantAdminToken)}
              serverReachable={serverReachable}
              onRequestServerUnlock={onRequestServerUnlock}
              onCopyText={(_text, label) => showToast(label)}
              controlledStatusFilter={queueStatusFilter}
              onStatusFilterChange={setQueueStatusFilter}
              controlledTypeFilter={queueTypeFilter}
              onTypeFilterChange={setQueueTypeFilter}
            />
          </div>
        )}

        {/* ==================== TAB 4: CLOUD SQL DATABASE & LIVE SERVER SYNC ==================== */}
        {activeTab === 'sync' && (
          <div className="space-y-4">
            <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#132a1c] flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-[#16a34a]" />
                  <span>Cloud SQL &amp; Live Server Center</span>
                </h2>
                <p className="text-[11px] text-[#5c7264] mt-0.5">
                  All 271+ users, deposits, withdrawals, support chats &amp; settings run directly on Cloud SQL across every admin device.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTabSelect('users')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#cde0d1] text-[#14532d] text-xs font-extrabold"
                >
                  All Users ({managedUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => jumpToApprovalQueue('all')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#fffbeb] hover:bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] text-xs font-extrabold"
                >
                  Approvals ({pendingRequests.length})
                </button>
              </div>
            </div>

            <AdminCloudUsersBar
              managedUsers={managedUsers}
              requests={requests}
              supportMessages={supportMessages}
              tiers={tiers}
              merchantAdminToken={merchantAdminToken}
              serverUserCount={serverUserCount}
              localOnlyUserCount={localOnlyUserCount}
              serverSyncing={serverSyncing}
              lastServerSyncAt={lastServerSyncAt}
              serverSyncError={serverSyncError}
              onRefreshServerUsers={() => onRefreshServerUsers?.()}
              onRescueLocalUsers={() => onRescueLocalUsers?.()}
              onFlushSyncQueue={() => onFlushSyncQueue?.()}
              onRestoreCloudData={(members, cloudReqs, cloudMessages) =>
                onRestoreCloudData?.(members, cloudReqs, cloudMessages)
              }
              onServerTokenObtained={(tok) => {
                setMerchantAdminToken(tok);
              }}
              showToast={showToast}
            />
            <MerchantServerCard
              merchantAdminToken={merchantAdminToken}
              setMerchantAdminToken={setMerchantAdminToken}
              onServerOrderSynced={onServerOrderSynced}
              showToast={showToast}
            />
          </div>
        )}

        {/* ==================== TAB 4: WORKING HALL TASKS ==================== */}
        {activeTab === 'tasks' && (
          <div className="space-y-4">
            <div className="bg-[#edf6ef] border border-[#b8dfc0] rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-extrabold text-[#14532d]">
                  Plan Daily Tasks vs Working Hall Tasks
                </p>
                <p className="text-[11px] text-[#3f5949]">
                  To change how many daily feeding tasks each plan allows (and RM income per task), edit the plan in the <strong>Plans</strong> tab. Manage Working Hall bonus cards below.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('plans')}
                className="px-3 py-1.5 rounded-xl bg-[#14532d] text-white text-[11px] font-extrabold shrink-0"
              >
                Edit Plan Daily Tasks
              </button>
            </div>

            <div className="flex items-center justify-between bg-white border border-[#cde0d1] rounded-2xl p-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#132a1c]">
                  Working Hall Tasks ({ranchTasks.length})
                </h2>
                <p className="text-[11px] text-[#5c7264]">
                  Control task names, reward payouts, goat images, and availability.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingTask(true);
                  setEditingTask({
                    id: `task-${Date.now()}`,
                    title: 'Afternoon Pasture Check',
                    unit: 'Boer Paddock #5',
                    reward: 4.0,
                    status: 'ready',
                    imgSrc: LOGOS.goatFarmWide,
                    enabled: true
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-[#16a34a] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Task</span>
              </button>
            </div>

            {editingTask && (
              <form
                onSubmit={handleSaveTask}
                className="bg-white border-2 border-[#16a34a] rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                  <h3 className="text-sm font-extrabold text-[#14532d]">
                    {isCreatingTask ? 'Add Working Hall Task' : `Edit ${editingTask.title}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTask(null);
                      setIsCreatingTask(false);
                    }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Task Title</label>
                    <input
                      type="text"
                      value={editingTask.title}
                      onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Unit / Paddock</label>
                    <input
                      type="text"
                      value={editingTask.unit}
                      onChange={(e) => setEditingTask({ ...editingTask, unit: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Reward (RM)</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={editingTask.reward}
                      onChange={(e) =>
                        setEditingTask({ ...editingTask, reward: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Status</label>
                    <select
                      value={editingTask.status}
                      onChange={(e) =>
                        setEditingTask({
                          ...editingTask,
                          status: e.target.value as 'completed' | 'ready' | 'locked'
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                    >
                      <option value="ready">Ready</option>
                      <option value="completed">Completed</option>
                      <option value="locked">Locked</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Goat Photo / Crest</label>
                    <div className="flex items-center gap-2">
                      <img
                        src={editingTask.imgSrc}
                        alt="Task Goat Preview"
                        className="w-9 h-9 rounded-lg object-cover border border-[#cde0d1] shrink-0 bg-white"
                      />
                      <select
                        value={editingTask.imgSrc}
                        onChange={(e) => setEditingTask({ ...editingTask, imgSrc: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                      >
                        {LOGO_OPTIONS.map((opt) => (
                          <option key={opt.src} value={opt.src}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingTask.enabled}
                        onChange={(e) => setEditingTask({ ...editingTask, enabled: e.target.checked })}
                      />
                      <span>Visible on Site</span>
                    </label>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#14532d] text-white text-xs font-extrabold"
                  >
                    Save Task
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ranchTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white border border-[#cde0d1] rounded-2xl p-3 flex items-center gap-3"
                >
                  <img
                    src={task.imgSrc}
                    alt={task.title}
                    className="w-14 h-14 rounded-xl object-cover border border-[#dce6de] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-extrabold text-[#132a1c] truncate">{task.title}</h4>
                    <p className="text-[11px] text-[#5c7264] truncate">
                      {task.unit} · RM {task.reward.toFixed(2)} · {task.status}
                    </p>
                    <div className="flex gap-1.5 mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreatingTask(false);
                          setEditingTask({ ...task });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#edf6ef] text-[#14532d] text-[11px] font-bold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRanchTasks((prev) => prev.filter((t) => t.id !== task.id));
                          showToast('Task deleted.');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#fef2f2] text-[#b91c1c] text-[11px] font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 6: PERSONAL 1-ON-1 LIVE SUPPORT INBOX ==================== */}
        {activeTab === 'support' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Pane: User Threads / Who Sent SMS */}
            <div className="lg:col-span-4 bg-white border border-[#cde0d1] rounded-2xl overflow-hidden flex flex-col max-h-[340px] lg:max-h-[580px]">
              <div className="px-3.5 py-3 bg-[#edf6ef] border-b border-[#cde0d1] flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-extrabold text-[#132a1c]">
                    Personal User Inbox ({chatThreadUserIds.length})
                  </h2>
                  <p className="text-[10px] text-[#5c7264]">
                    Select a user to read their SMS &amp; reply 1-on-1
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#edf3ee]">
                {chatThreadUserIds.map((uid) => {
                  const uObj = managedUsers.find((u) => u.id === uid);
                  const msgs = supportMessages.filter(
                    (m) => (m.userId || activeSessionUserId) === uid
                  );
                  const lastMsg = msgs[msgs.length - 1];
                  const unreadCount = msgs.filter(
                    (m) => m.sender === 'user' && !m.readByAdmin
                  ).length;
                  const isSelected = uid === effectiveChatUserId;

                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => {
                        setSelectedChatUserId(uid);
                        onMarkSupportReadByAdmin(uid);
                      }}
                      className={`w-full text-left px-3.5 py-3 transition flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#14532d] text-white'
                          : 'hover:bg-[#f7f9f5] text-[#132a1c]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold truncate">
                            {uObj ? uObj.fullName : 'Member'}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold ${
                              isSelected ? 'text-emerald-200' : 'text-[#15803d]'
                            }`}
                          >
                            {uid}
                          </span>
                          {uObj?.status === 'banned' && (
                            <span className="px-1.5 py-0.2 rounded bg-[#dc2626] text-white text-[9px] font-extrabold">
                              BANNED
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-[11px] truncate mt-1 ${
                            isSelected ? 'text-emerald-100/90' : 'text-[#5c7264]'
                          }`}
                        >
                          {lastMsg
                            ? `${lastMsg.sender === 'admin' ? 'You: ' : ''}${lastMsg.text}`
                            : 'No messages yet'}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[9.5px] ${
                            isSelected ? 'text-emerald-200' : 'text-[#5c7264]'
                          }`}
                        >
                          {lastMsg?.timestamp || ''}
                        </span>
                        {unreadCount > 0 && (
                          <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#dc2626] text-white text-[10px] font-extrabold inline-flex items-center justify-center">
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Pane: Personal Conversation + Reply + Quick User Controls */}
            <div className="lg:col-span-8 bg-white border border-[#cde0d1] rounded-2xl overflow-hidden flex flex-col h-[520px] lg:h-[580px]">
              <div className="px-4 py-3 bg-[#edf6ef] border-b border-[#cde0d1] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a] animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#132a1c] truncate">
                      {activeChatUser ? activeChatUser.fullName : 'User'} ({effectiveChatUserId})
                    </h2>
                    <p className="text-[10.5px] text-[#5c7264] truncate">
                      Balance: RM{' '}
                      {(activeChatUser ? activeChatUser.walletBalance : walletBalance).toFixed(2)} ·{' '}
                      {activeChatUser?.status === 'banned' ? 'BANNED ACCOUNT' : 'Active Personal Chat'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {onAdminNotifyUserToChat && (
                    <button
                      type="button"
                      onClick={() => onAdminNotifyUserToChat(effectiveChatUserId)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#d97706] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 shadow-xs transition"
                    >
                      <Bell className="w-3 h-3" />
                      <span>Notify to Chat</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAdminCreditDebit(100, 'credit', effectiveChatUserId)}
                    className="px-2.5 py-1 rounded-lg bg-[#16a34a] text-white text-[10.5px] font-extrabold"
                  >
                    +RM 100
                  </button>
                  {activeChatUser && (
                    <button
                      type="button"
                      onClick={() => onAdminToggleBanUser(effectiveChatUserId)}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold ${
                        activeChatUser.status === 'banned'
                          ? 'bg-[#dcfce7] text-[#15803d]'
                          : 'bg-[#fee2e2] text-[#b91c1c]'
                      }`}
                    >
                      {activeChatUser.status === 'banned' ? 'Unban' : 'Ban User'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUserId(effectiveChatUserId);
                      setActiveTab('users');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#cde0d1] text-[10.5px] font-bold text-[#14532d]"
                  >
                    Manage
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearSupportChat(effectiveChatUserId)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#fecaca] text-[10.5px] font-bold text-[#991b1b] hover:bg-[#fef2f2]"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#f7f9f5]">
                {activeThreadMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-[#5c7264] px-6">
                    <AlertTriangle className="w-6 h-6 text-[#9ca3af] mb-2" />
                    <p className="font-bold text-[#3f5949]">
                      No personal messages from {effectiveChatUserId} yet.
                    </p>
                    <p className="text-[11px] mt-1">
                      Send a direct SMS reply below to start a private support thread with this user.
                    </p>
                  </div>
                ) : (
                  activeThreadMessages.map((msg) => {
                    const isAdminMsg = msg.sender === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-[10px] font-bold text-[#5c7264] mb-0.5 px-1 inline-flex items-center gap-1">
                          {msg.isChatInvite && (
                            <span className="px-1.5 py-0.2 rounded bg-[#fef3c7] text-[#92400e] text-[9px] font-extrabold">
                              CHAT INVITE SENT
                            </span>
                          )}
                          <span>
                            {msg.senderName} · {msg.timestamp}
                          </span>
                        </span>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                            msg.isChatInvite
                              ? 'bg-[#fffbeb] border-2 border-[#f59e0b] text-[#78350f] font-bold rounded-br-xs'
                              : isAdminMsg
                              ? 'bg-[#14532d] text-white rounded-br-xs'
                              : 'bg-white border border-[#cde0d1] text-[#132a1c] rounded-bl-xs'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Quick Admin Replies + Input */}
              <div className="p-3 bg-white border-t border-[#e4ece6] space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Hello! How can RGF Support help you today?',
                    'Your DuitNow deposit has been verified and credited.',
                    'Your plan is active! Please complete Daily Feeding Tasks.'
                  ].map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => onAdminSendSupportReply(effectiveChatUserId, quick)}
                      className="px-2.5 py-1 rounded-lg bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#cde0d1] text-[10.5px] font-bold text-[#14532d] transition"
                    >
                      + {quick}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!adminChatInput.trim()) return;
                    onAdminSendSupportReply(effectiveChatUserId, adminChatInput.trim());
                    setAdminChatInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={adminChatInput}
                    onChange={(e) => setAdminChatInput(e.target.value)}
                    placeholder={`Reply directly to ${effectiveChatUserId}...`}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs font-semibold outline-none focus:border-[#16a34a]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ==================== CASH CODES GENERATOR & MANAGEMENT ==================== */}
        {activeTab === 'cashcodes' && (() => {
          const totalIssuedClaims = cashCodes.reduce((sum, c) => sum + c.usedCount, 0);
          const totalBonusGiven = cashCodes.reduce(
            (sum, c) => sum + c.usedCount * c.bonusAmount,
            0
          );
          const activeCodeCount = cashCodes.filter(
            (c) => c.enabled && c.usedCount < c.maxUses
          ).length;

          return (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-[#5c7264] block">
                    Active Cash Codes
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-[#14532d] tabular-nums">
                    {activeCodeCount} / {cashCodes.length}
                  </strong>
                </div>
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-[#5c7264] block">
                    Total Claims
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-[#132a1c] tabular-nums">
                    {totalIssuedClaims}
                  </strong>
                </div>
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3">
                  <span className="text-[11px] font-semibold text-[#5c7264] block">
                    Bonus Paid Out
                  </span>
                  <strong className="text-base sm:text-lg font-extrabold text-[#15803d] tabular-nums">
                    RM {totalBonusGiven.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* Generate New Cash Code Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const ok = onAdminCreateCashCode({
                    code: newCashCode,
                    bonusAmount: parseFloat(newCashBonus) || 0,
                    maxUses: parseInt(newCashMaxUses, 10) || 1,
                    note: newCashNote
                  });
                  if (ok) {
                    setNewCashCode('');
                    setNewCashNote('');
                  }
                }}
                className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2.5">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#132a1c]">
                      Generate Cash Code for Users
                    </h2>
                    <p className="text-[11px] text-[#5c7264]">
                      Create random or custom RM cash bonus codes that users redeem from Home · Cash Code.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateRandomCode}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#86efac] text-[#14532d] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#16a34a]" />
                    <span>Generate Random</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Cash Code</label>
                    <input
                      type="text"
                      value={newCashCode}
                      onChange={(e) => setNewCashCode(e.target.value.toUpperCase())}
                      placeholder="e.g. RGF-GOLD50"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-mono font-extrabold uppercase text-[#14532d] outline-none focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Bonus Amount (RM)</label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={newCashBonus}
                      onChange={(e) => setNewCashBonus(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums outline-none focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Max Users / Claims</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={newCashMaxUses}
                      onChange={(e) => setNewCashMaxUses(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums outline-none focus:border-[#16a34a]"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Note / Label (Optional)</label>
                    <input
                      type="text"
                      value={newCashNote}
                      onChange={(e) => setNewCashNote(e.target.value)}
                      placeholder="Weekend Promo Bonus"
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] outline-none focus:border-[#16a34a]"
                    />
                  </div>
                </div>

                {/* Quick Bonus Presets + Submit */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#5c7264] mr-1">Quick RM:</span>
                    {[5, 10, 25, 50, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setNewCashBonus(String(preset))}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold tabular-nums border whitespace-nowrap shrink-0 transition ${
                          Number(newCashBonus) === preset
                            ? 'bg-[#14532d] text-white border-[#14532d]'
                            : 'bg-[#f7f9f5] text-[#14532d] border-[#cde0d1] hover:bg-[#edf6ef]'
                        }`}
                      >
                        RM {preset}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Cash Code</span>
                  </button>
                </div>
              </form>

              {/* Cash Codes Registry List */}
              <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[#132a1c]">
                    Generated Cash Codes ({cashCodes.length})
                  </h3>
                  <span className="text-[11px] text-[#5c7264]">
                    1 claim allowed per user account
                  </span>
                </div>

                {cashCodes.length === 0 ? (
                  <p className="text-xs text-[#5c7264] text-center py-6 bg-[#f7f9f5] rounded-xl border border-[#e4ece6]">
                    No Cash Codes created yet. Generate one above to share with users.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {cashCodes.map((item) => {
                      const isExhausted = item.usedCount >= item.maxUses;
                      return (
                        <div
                          key={item.id}
                          className="border border-[#dce6de] bg-[#f7f9f5] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold text-[#14532d]">
                                <Ticket className="w-4 h-4 text-[#16a34a] shrink-0" />
                                {item.code}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(item.code).catch(() => {});
                                  showToast(`Copied Cash Code ${item.code}`);
                                }}
                                className="px-2 py-1 rounded-lg bg-white border border-[#cde0d1] hover:bg-[#edf6ef] text-[10.5px] font-bold text-[#14532d] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#3f5949] tabular-nums">
                              <strong className="text-[#15803d]">
                                +RM {item.bonusAmount.toFixed(2)}
                              </strong>
                              <span aria-hidden="true">·</span>
                              <span>
                                Claims: <strong>{item.usedCount}</strong> / {item.maxUses}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  !item.enabled
                                    ? 'font-bold text-[#991b1b]'
                                    : isExhausted
                                    ? 'font-bold text-[#b45309]'
                                    : 'font-bold text-[#15803d]'
                                }
                              >
                                {!item.enabled
                                  ? 'Paused'
                                  : isExhausted
                                  ? 'Limit Reached'
                                  : 'Active'}
                              </span>
                              {item.createdAt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#5c7264]">{item.createdAt}</span>
                                </>
                              )}
                            </div>

                            {item.note && (
                              <p className="text-[11px] text-[#5c7264]">{item.note}</p>
                            )}

                            {item.redeemedByUserIds.length > 0 && (
                              <p className="text-[10.5px] text-[#4b6355] truncate">
                                Claimed by: {item.redeemedByUserIds.join(', ')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onAdminToggleCashCode(item.id)}
                              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                                item.enabled
                                  ? 'bg-white border-[#fcd34d] text-[#92400e] hover:bg-[#fffbeb]'
                                  : 'bg-[#dcfce7] border-[#86efac] text-[#14532d] hover:bg-[#bbf7d0]'
                              }`}
                            >
                              {item.enabled ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Pause</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onAdminDeleteCashCode(item.id)}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#fecaca] text-[#991b1b] hover:bg-[#fef2f2] text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ==================== MODERATOR JOBS & MANAGEMENT CONTROL ==================== */}
        {activeTab === 'moderators' && (() => {
          const effectiveModUser =
            managedUsers.find((u) => u.id === modTargetUserId) || managedUsers[0] || null;

          return (
            <div className="space-y-4">
              {/* Recruitment Thresholds & Global Toggle */}
              <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2.5">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#132a1c]">
                      RGF Online Moderator Recruitment Settings
                    </h2>
                    <p className="text-[11px] text-[#5c7264]">
                      Control the referral threshold, invited member minimum balance, and open/pause status.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig(
                        'moderatorApplicationsEnabled',
                        !(siteConfig.moderatorApplicationsEnabled !== false)
                      )
                    }
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-extrabold border whitespace-nowrap shrink-0 transition ${
                      siteConfig.moderatorApplicationsEnabled !== false
                        ? 'bg-[#dcfce7] border-[#4ade80] text-[#14532d]'
                        : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                    }`}
                  >
                    {siteConfig.moderatorApplicationsEnabled !== false
                      ? 'Applications Open ✓'
                      : 'Applications Paused'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Min Valid Tier-1 Referrals Required
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={siteConfig.moderatorMinReferrals ?? 15}
                      onChange={(e) =>
                        updateConfig(
                          'moderatorMinReferrals',
                          Math.max(1, parseInt(e.target.value, 10) || 15)
                        )
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Min Invited Member Balance (RM)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={siteConfig.moderatorMinInviteBalance ?? 150}
                      onChange={(e) =>
                        updateConfig(
                          'moderatorMinInviteBalance',
                          Math.max(0, parseFloat(e.target.value) || 0)
                        )
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Adjust User Valid Referrals, Team Size & Moderator Role */}
              <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
                <div className="border-b border-[#e4ece6] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[#132a1c]">
                    User Referral Count, Team Size &amp; Salary Payout Control
                  </h3>
                  <p className="text-[11px] text-[#5c7264]">
                    Verify or update any member&apos;s valid referral count (15+), assign Moderator title, or pay monthly salary directly.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">Select Member</label>
                    <select
                      value={effectiveModUser?.id || ''}
                      onChange={(e) => {
                        const uid = e.target.value;
                        setModTargetUserId(uid);
                        const u = managedUsers.find((m) => m.id === uid);
                        if (u) {
                          setModValidRefsInput(String(u.validReferralsCount ?? 0));
                          setModTeamSizeInput(String(u.teamSizeCount ?? 0));
                          setModRoleInput(u.managementRole || '');
                        }
                      }}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                    >
                      {managedUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.id}) · {u.validReferralsCount ?? 0} Ref
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Valid Referrals (L1)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={modValidRefsInput}
                      onChange={(e) => setModValidRefsInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Level 1–3 Team Size
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={modTeamSizeInput}
                      onChange={(e) => setModTeamSizeInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-[#3f5949] block mb-1">
                      Assigned Moderator Role
                    </label>
                    <select
                      value={modRoleInput}
                      onChange={(e) => setModRoleInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-bold"
                    >
                      <option value="">None (Standard Member)</option>
                      {managementRanks.map((r) => (
                        <option key={r.id} value={r.title}>
                          {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {effectiveModUser && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onAdminUpdateUserReferrals(
                            effectiveModUser.id,
                            Math.max(0, parseInt(modValidRefsInput, 10) || 0),
                            Math.max(0, parseInt(modTeamSizeInput, 10) || 0),
                            modRoleInput.trim() || null
                          )
                        }
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition"
                      >
                        Save User Referrals &amp; Role
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModValidRefsInput('15');
                          setModTeamSizeInput('25');
                          onAdminUpdateUserReferrals(
                            effectiveModUser.id,
                            15,
                            25,
                            modRoleInput.trim() || null
                          );
                        }}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-[#edf6ef] border border-[#86efac] hover:bg-[#dcfce7] text-[#14532d] text-xs font-extrabold whitespace-nowrap shrink-0 transition"
                      >
                        Set 15 Referrals (Unlock Apply)
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={modSalaryPayInput}
                        onChange={(e) => setModSalaryPayInput(e.target.value)}
                        className="w-24 min-h-[42px] px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs font-extrabold tabular-nums"
                        aria-label="Moderator Salary RM"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onAdminPayModeratorSalary(
                            effectiveModUser.id,
                            parseFloat(modSalaryPayInput) || 0,
                            effectiveModUser.managementRole || 'RGF Online Moderator'
                          )
                        }
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] text-[#fef08a] text-xs font-extrabold whitespace-nowrap shrink-0 transition"
                      >
                        Pay RM Salary
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Applications Review Queue */}
              <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[#132a1c]">
                    Moderator Job Applications ({moderatorApplications.length})
                  </h3>
                  <span className="text-[11px] font-bold text-[#b45309] tabular-nums">
                    {pendingModAppsCount} pending review
                  </span>
                </div>

                {moderatorApplications.length === 0 ? (
                  <p className="text-xs text-[#5c7264] text-center py-6 bg-[#f7f9f5] rounded-xl border border-[#e4ece6]">
                    No Online Moderator applications submitted yet. Users with {siteConfig.moderatorMinReferrals ?? 15}+ referrals can apply from Daily Try Luck + Job -&gt; Job Position.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {moderatorApplications.map((app) => {
                      const bonusVal = modAppBonusInputs[app.id] ?? '600';
                      const remarkVal = modAppRemarkInputs[app.id] ?? app.adminRemark ?? '';

                      return (
                        <div
                          key={app.id}
                          className="border border-[#dce6de] bg-[#f7f9f5] rounded-2xl p-3.5 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-extrabold text-[#132a1c]">
                                {app.fullName} ({app.userId}) · {app.targetRankTitle}
                              </p>
                              <p className="text-[11px] text-[#4b6355] mt-0.5 tabular-nums">
                                Contact: <strong>{app.contactHandle || app.phone}</strong> · Valid Referrals:{' '}
                                <strong>{app.validReferralsCount}</strong> · Team:{' '}
                                <strong>{app.teamSizeCount}</strong> · {app.appliedAt}
                              </p>
                              {app.experienceNote && (
                                <p className="text-[11px] text-[#3f5949] mt-1 bg-white border border-[#e4ece6] rounded-lg px-2.5 py-1.5">
                                  &ldquo;{app.experienceNote}&rdquo;
                                </p>
                              )}
                            </div>

                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold uppercase whitespace-nowrap shrink-0 ${
                                app.status === 'approved'
                                  ? 'bg-[#dcfce7] text-[#14532d]'
                                  : app.status === 'pending'
                                  ? 'bg-[#fef3c7] text-[#92400e]'
                                  : 'bg-[#fee2e2] text-[#991b1b]'
                              }`}
                            >
                              {app.status}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={remarkVal}
                              onChange={(e) =>
                                setModAppRemarkInputs((prev) => ({
                                  ...prev,
                                  [app.id]: e.target.value
                                }))
                              }
                              placeholder="Admin remark / welcome note..."
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="0"
                                value={bonusVal}
                                onChange={(e) =>
                                  setModAppBonusInputs((prev) => ({
                                    ...prev,
                                    [app.id]: e.target.value
                                  }))
                                }
                                placeholder="Salary Bonus RM"
                                className="w-28 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-[#cde0d1] bg-white text-xs font-bold tabular-nums"
                              />
                              <span className="text-[10.5px] text-[#5c7264]">
                                Optional RM credit on approve
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {app.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminReviewModeratorApp(
                                    app.id,
                                    'approved',
                                    remarkVal,
                                    parseFloat(bonusVal) || 0
                                  )
                                }
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve &amp; Appoint</span>
                              </button>
                            )}
                            {app.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminReviewModeratorApp(app.id, 'rejected', remarkVal)
                                }
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#fecaca] text-[#991b1b] hover:bg-[#fef2f2] text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                            {app.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminReviewModeratorApp(app.id, 'revoked', remarkVal)
                                }
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#fcd34d] text-[#92400e] hover:bg-[#fffbeb] text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Demote / Revoke</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAdminDeleteModeratorApp(app.id)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#e4ece6] text-[#5c7264] hover:text-[#991b1b] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Editable Management Rank Rules + Logos + Add New Position */}
              <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2.5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#132a1c]">
                      Manage Moderator Job Positions &amp; Logos ({managementRanks.length})
                    </h3>
                    <p className="text-[11px] text-[#5c7264]">
                      Add new job positions, customize crests/logos, requirements &amp; salary caps. Syncs live to user Job Position.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewRankNumber(String(managementRanks.length + 1));
                      setShowAddModRankForm((prev) => !prev);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#14532d] hover:bg-[#166534] text-[#fef08a] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{showAddModRankForm ? 'Close Form' : 'Add New Job Position'}</span>
                  </button>
                </div>

                {/* Add New Job Position Form */}
                {showAddModRankForm && (
                  <div className="bg-[#f0fdf4] border-2 border-[#16a34a] rounded-2xl p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-[#14532d]">
                        Create New Online Moderator / Partner Job Position
                      </h4>
                      <span className="text-[10.5px] font-bold text-[#15803d]">
                        Rank #{newRankNumber || managementRanks.length + 1}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Rank #
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={newRankNumber}
                          onChange={(e) => setNewRankNumber(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-bold tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Position Title
                        </label>
                        <input
                          type="text"
                          value={newRankTitle}
                          onChange={(e) => setNewRankTitle(e.target.value)}
                          placeholder="e.g. Executive Ranch Coordinator"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Team Size Label
                        </label>
                        <input
                          type="text"
                          value={newRankTeamSize}
                          onChange={(e) => setNewRankTeamSize(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Task / Qualification Requirement
                        </label>
                        <input
                          type="text"
                          value={newRankReq}
                          onChange={(e) => setNewRankReq(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Min Valid Referrals
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={newRankMinRef}
                          onChange={(e) => setNewRankMinRef(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Rate RM / Person
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={newRankRatePerPerson}
                          onChange={(e) => setNewRankRatePerPerson(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-bold tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Salary Rate Label
                        </label>
                        <input
                          type="text"
                          value={newRankRateLabel}
                          onChange={(e) => setNewRankRateLabel(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                          Max Monthly Cap
                        </label>
                        <input
                          type="text"
                          value={newRankMaxSalary}
                          onChange={(e) => setNewRankMaxSalary(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-bold text-[#b45309]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                        <img
                          src={newRankLogo}
                          alt="New Rank Logo Preview"
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-xl object-cover border-2 border-[#16a34a] shrink-0 bg-white"
                        />
                        <div className="flex-1 min-w-0">
                          <label className="text-[10.5px] font-bold text-[#3f5949] block mb-1">
                            Position Crest Logo
                          </label>
                          <select
                            value={newRankLogo}
                            onChange={(e) => setNewRankLogo(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-[#cde0d1] bg-white font-semibold"
                          >
                            {LOGO_OPTIONS.map((opt) => (
                              <option key={opt.src} value={opt.src}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const titleTrim = newRankTitle.trim();
                          if (!titleTrim) {
                            showToast('Please enter a Position Title first.');
                            return;
                          }
                          const parsedNum = Math.max(
                            1,
                            parseInt(newRankNumber, 10) || managementRanks.length + 1
                          );
                          const createdRank: ManagementRankRule = {
                            id: `mod-custom-${Date.now()}`,
                            rankNumber: parsedNum,
                            title: titleTrim,
                            teamSizeLabel:
                              newRankTeamSize.trim() || '1–100 members (Level 3 team)',
                            requirementLabel:
                              newRankReq.trim() || 'Level 1 direct valid invites ≥ 15 members',
                            ratePerPerson: Math.max(1, parseFloat(newRankRatePerPerson) || 10),
                            rateLabel: newRankRateLabel.trim() || 'RM 10 / person',
                            maxSalaryLabel:
                              newRankMaxSalary.trim() || 'Up to RM 5,000 / month',
                            minValidReferrals: Math.max(1, parseInt(newRankMinRef, 10) || 15),
                            logoSrc: newRankLogo,
                            enabled: true
                          };
                          setManagementRanks((prev) =>
                            [...prev, createdRank].sort((a, b) => a.rankNumber - b.rankNumber)
                          );
                          setNewRankTitle('');
                          setShowAddModRankForm(false);
                          showToast(`Added Job Position "${titleTrim}" with custom crest!`);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition"
                      >
                        Save New Position
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {managementRanks.map((rank) => (
                    <div
                      key={rank.id}
                      className="border border-[#dce6de] bg-[#f7f9f5] rounded-2xl p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece6] pb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={rank.logoSrc || LOGOS.goldLaurelBadge}
                            alt={rank.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover object-top border border-[#cde0d1] shrink-0 bg-white"
                          />
                          <div className="min-w-0">
                            <span className="text-[10.5px] font-black text-[#14532d] uppercase">
                              Rank #{rank.rankNumber}
                            </span>
                            <p className="font-extrabold text-[#132a1c] truncate">{rank.title}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id ? { ...r, enabled: !r.enabled } : r
                                )
                              )
                            }
                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border whitespace-nowrap shrink-0 ${
                              rank.enabled
                                ? 'bg-[#dcfce7] border-[#86efac] text-[#14532d]'
                                : 'bg-white border-[#fecaca] text-[#991b1b]'
                            }`}
                          >
                            {rank.enabled ? 'Active ✓' : 'Hidden'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setManagementRanks((prev) =>
                                prev.filter((r) => r.id !== rank.id)
                              );
                              showToast(`Deleted position "${rank.title}".`);
                            }}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white border border-[#fecaca] text-[#991b1b] hover:bg-[#fef2f2] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Rank #{rank.rankNumber} Title
                          </label>
                          <input
                            type="text"
                            value={rank.title}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id ? { ...r, title: e.target.value } : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-bold mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Crest Logo
                          </label>
                          <select
                            value={rank.logoSrc || LOGO_OPTIONS[0]?.src || ''}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id ? { ...r, logoSrc: e.target.value } : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-semibold mt-0.5"
                          >
                            {LOGO_OPTIONS.map((opt) => (
                              <option key={opt.src} value={opt.src}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Min Valid Referrals
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={rank.minValidReferrals}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id
                                    ? {
                                        ...r,
                                        minValidReferrals: Math.max(
                                          1,
                                          parseInt(e.target.value, 10) || 1
                                        )
                                      }
                                    : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-bold tabular-nums mt-0.5"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Team Size Label
                          </label>
                          <input
                            type="text"
                            value={rank.teamSizeLabel}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id ? { ...r, teamSizeLabel: e.target.value } : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Requirement Label
                          </label>
                          <input
                            type="text"
                            value={rank.requirementLabel}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id
                                    ? { ...r, requirementLabel: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Salary Regulation Label
                          </label>
                          <input
                            type="text"
                            value={rank.rateLabel}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id ? { ...r, rateLabel: e.target.value } : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-[#5c7264] block">
                            Max Monthly Cap
                          </label>
                          <input
                            type="text"
                            value={rank.maxSalaryLabel}
                            onChange={(e) =>
                              setManagementRanks((prev) =>
                                prev.map((r) =>
                                  r.id === rank.id
                                    ? { ...r, maxSalaryLabel: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#cde0d1] bg-white font-bold text-[#b45309] mt-0.5"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ==================== TAB 5: FRONTEND CMS ==================== */}
        {activeTab === 'cms' && (() => {
          const normalizeGroupLink = (raw?: string): string => {
            const trimmed = (raw || '').trim();
            if (!trimmed) return '';
            if (/^https?:\/\//i.test(trimmed)) return trimmed;
            if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
              return `https://${trimmed}`;
            }
            return trimmed;
          };

          const handleExplicitSaveCms = async () => {
            const cleanWa = normalizeGroupLink(siteConfig.whatsappGroupUrl);
            const cleanTg = normalizeGroupLink(siteConfig.telegramGroupUrl);
            const nextCfg: SiteConfig = {
              ...siteConfig,
              whatsappGroupUrl: cleanWa,
              telegramGroupUrl: cleanTg
            };
            setSiteConfig(nextCfg);
            if (cleanWa && !sanitizeHttpUrl(cleanWa)) {
              showToast('Please enter a valid WhatsApp Group URL (starting with https://)');
              return;
            }
            if (cleanTg && !sanitizeHttpUrl(cleanTg)) {
              showToast('Please enter a valid Telegram Group URL (starting with https://)');
              return;
            }
            await onSaveCmsContent?.(nextCfg, false);
          };

          return (
          <div className="bg-white border border-[#cde0d1] rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e4ece6] pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#132a1c]">
                  Frontend Text, Branding, Hero &amp; Community Links
                </h2>
                <p className="text-[11px] text-[#5c7264] mt-0.5">
                  {merchantAdminToken
                    ? cmsSyncedAt
                      ? `Saved permanently to Cloud SQL · ${cmsSyncedAt}`
                      : 'Server connected — click Save below anytime to push changes immediately'
                    : 'Unlock Server Admin in Cloud & Server Sync to save permanently to Cloud SQL'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!merchantAdminToken && (
                  <button
                    type="button"
                    onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : setActiveTab('sync'))}
                    className="px-3 py-2 rounded-xl bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b] text-[#92400e] font-extrabold text-[11px]"
                  >
                    Unlock Server Admin
                  </button>
                )}
                <button
                  type="button"
                  disabled={cmsSaving}
                  onClick={() => void handleExplicitSaveCms()}
                  className="px-3.5 py-2 rounded-xl bg-[#14532d] hover:bg-[#166534] border-b-2 border-[#052e16] text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-xs transition disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{cmsSaving ? 'Saving...' : 'Save CMS & Links'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['brandName', 'Site Brand Name'],
                  ['tagline', 'Header Tagline'],
                  ['tickerTitle', 'Live Ticker Title'],
                  ['tickerSubtitle', 'Live Ticker Subtitle'],
                  ['heroTitle', 'Hero Banner Headline'],
                  ['heroSubtitle', 'Hero Banner Subtitle'],
                  ['heroButtonText', 'Hero CTA Button Text'],
                  ['heroStatusText', 'Hero Funded Status Text'],
                  ['projectedYieldLabel', 'Ranch Projected APR Label'],
                  ['dailyTaskTitle', 'Daily Task Page Title'],
                  ['dailyTaskSubtitle', 'Daily Task Page Subtitle'],
                  ['jobBoardTitle', 'Luck + Job Modal Title'],
                  ['jobBoardSubtitle', 'Luck + Job Modal Subtitle'],
                  ['noticeTitle1', 'Notice Page 1 Title'],
                  ['noticeTitle2', 'Notice Page 2 Title'],
                  ['supportHotline', 'Help Center Hotline'],
                  ['supportChannel', 'Official Support Channel'],
                  ['referralCode', 'Default Referral Code']
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="font-bold text-[#3f5949] block mb-1">{label}</label>
                  <input
                    type="text"
                    value={siteConfig[field] ?? ''}
                    onChange={(e) => updateConfig(field, e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                  />
                </div>
              ))}
            </div>

            {/* Dynamic Live Announcement Text Banner (Any Text Admin Enters Appears Live!) */}
            <div className="pt-4 border-t border-[#e4ece6] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#b45309]" />
                    Dynamic Live Text Banner (Scrolling Ticker)
                  </h3>
                  <p className="text-[11px] text-[#4b6355] mt-0.5">
                    Type any announcement here — it updates live across Home &amp; Daily Tasks with animated shimmer and auto-scroll.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig(
                      'dynamicBannerEnabled',
                      !(siteConfig.dynamicBannerEnabled ?? true)
                    )
                  }
                  className={`px-3.5 py-1.5 rounded-xl font-extrabold text-[11px] border transition ${
                    (siteConfig.dynamicBannerEnabled ?? true)
                      ? 'bg-[#15803d] text-white border-[#15803d]'
                      : 'bg-[#f1f5f0] text-[#4b6355] border-[#cde0d1]'
                  }`}
                >
                  {(siteConfig.dynamicBannerEnabled ?? true) ? 'Live Text: ON' : 'Live Text: OFF'}
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">
                    Custom Dynamic Text (Shown Live on Site)
                  </label>
                  <textarea
                    rows={2}
                    value={siteConfig.dynamicBannerText ?? ''}
                    onChange={(e) => updateConfig('dynamicBannerText', e.target.value)}
                    placeholder="Type any promo, notice, event, or welcome text here..."
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] leading-relaxed"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#3f5949] block mb-1.5">
                    Banner Color Style
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DYNAMIC_BANNER_STYLE_OPTIONS.map((opt) => {
                      const active = (siteConfig.dynamicBannerStyle || 'emerald') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateConfig('dynamicBannerStyle', opt.id)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition ${
                            active
                              ? 'border-[#14532d] bg-[#eefbf2] text-[#14532d] shadow-xs'
                              : 'border-[#cde0d1] bg-white text-[#4b6355] hover:bg-[#f7f9f5]'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white shadow-xs"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-dashed border-[#b7d3be] bg-[#f7f9f5] p-2.5 space-y-1.5">
                  <p className="text-[10px] font-extrabold text-[#3f5949] uppercase tracking-wider">
                    Live Banner Preview
                  </p>
                  <DynamicAdminTextBar siteConfig={siteConfig} isPreview />
                </div>
              </div>
            </div>

            {/* Site Text Color Studio */}
            <div className="pt-4 border-t border-[#e4ece6] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#0369a1]" />
                    Site Dynamic Text Color Studio
                  </h3>
                  <p className="text-[11px] text-[#4b6355] mt-0.5">
                    Pick a preset or custom hex color — headings, accents, body, and subtitles update immediately across the site.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSiteConfig((prev) => ({
                      ...prev,
                      siteHeadingColor: '',
                      siteAccentColor: '',
                      siteBodyTextColor: '',
                      siteMutedTextColor: ''
                    }));
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#f1f5f0] hover:bg-[#e4ece6] border border-[#cde0d1] text-[11px] font-extrabold text-[#14532d]"
                >
                  Reset Theme Defaults
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: 'Royal Emerald',
                    heading: '#064e3b',
                    accent: '#059669',
                    body: '#0f2e1d',
                    muted: '#3f6350'
                  },
                  {
                    label: 'Golden Crown',
                    heading: '#78350f',
                    accent: '#b45309',
                    body: '#2a1e0b',
                    muted: '#6b532e'
                  },
                  {
                    label: 'Sapphire Sky',
                    heading: '#0c4a6e',
                    accent: '#0284c7',
                    body: '#0b2438',
                    muted: '#3a5d7a'
                  },
                  {
                    label: 'Ruby Luxe',
                    heading: '#881337',
                    accent: '#be123c',
                    body: '#2e1520',
                    muted: '#6d4154'
                  },
                  {
                    label: 'Royal Violet',
                    heading: '#312e81',
                    accent: '#6d28d9',
                    body: '#1e1b4b',
                    muted: '#524b7c'
                  }
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setSiteConfig((prev) => ({
                        ...prev,
                        siteHeadingColor: preset.heading,
                        siteAccentColor: preset.accent,
                        siteBodyTextColor: preset.body,
                        siteMutedTextColor: preset.muted
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-xl border border-[#cde0d1] bg-white hover:bg-[#f7f9f5] text-[11px] font-extrabold text-[#132a1c] inline-flex items-center gap-1.5 transition"
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${preset.heading}, ${preset.accent})`
                      }}
                    />
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    ['siteHeadingColor', 'Heading Color', '#0f2e1d'],
                    ['siteAccentColor', 'Accent Color', '#147a38'],
                    ['siteBodyTextColor', 'Body Text', '#0f2e1d'],
                    ['siteMutedTextColor', 'Subtitle / Muted', '#466353']
                  ] as const
                ).map(([field, label, fallback]) => (
                  <div
                    key={field}
                    className="rounded-xl border border-[#cde0d1] bg-[#f7f9f5] p-2 space-y-1"
                  >
                    <label className="text-[10.5px] font-extrabold text-[#3f5949] block">
                      {label}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(siteConfig[field] || '') ? siteConfig[field]! : fallback}
                        onChange={(e) => updateConfig(field, e.target.value)}
                        className="w-7 h-7 rounded-lg border border-[#cde0d1] cursor-pointer bg-white shrink-0"
                      />
                      <input
                        type="text"
                        value={siteConfig[field] ?? ''}
                        onChange={(e) => updateConfig(field, e.target.value)}
                        placeholder={fallback}
                        className="w-full min-w-0 px-2 py-1 rounded-lg border border-[#cde0d1] bg-white text-[10.5px] font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#cde0d1] bg-white p-3 space-y-1">
                <p
                  className="text-sm font-extrabold"
                  style={{ color: siteConfig.siteHeadingColor || '#0f2e1d' }}
                >
                  {siteConfig.brandName} — Live Text Preview
                </p>
                <p
                  className="text-[11.5px] font-bold"
                  style={{ color: siteConfig.siteAccentColor || '#147a38' }}
                >
                  Dynamic Accent: Daily Task Reward +RM 25.00
                </p>
                <p
                  className="text-[11px]"
                  style={{ color: siteConfig.siteBodyTextColor || '#0f2e1d' }}
                >
                  Body Text: Every heading, accent, and caption updates cleanly across the site.
                </p>
                <p
                  className="text-[10.5px]"
                  style={{ color: siteConfig.siteMutedTextColor || '#466353' }}
                >
                  Muted Text: {siteConfig.tagline}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#e4ece6] text-xs">
              <label className="font-bold text-[#3f5949] block mb-1">
                Withdrawal Instructions Notice (Shown on Withdraw Page)
              </label>
              <textarea
                rows={6}
                value={siteConfig.withdrawalInstructions}
                onChange={(e) => updateConfig('withdrawalInstructions', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] leading-relaxed"
              />
            </div>

            {/* Official WhatsApp & Telegram Community Group Notification Banner */}
            <div className="pt-4 border-t border-[#e4ece6] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-sm font-extrabold text-[#132a1c] flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-[#16a34a]" />
                    Community Group Banner (WhatsApp &amp; Telegram)
                  </h3>
                  <p className="text-[11px] text-[#4b6355] mt-0.5">
                    Shows as a dismissible notification banner at the top of the home screen. Users can close it with × and it returns on reload.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig(
                      'communityBannerEnabled',
                      !(siteConfig.communityBannerEnabled ?? true)
                    )
                  }
                  className={`px-3.5 py-1.5 rounded-xl font-extrabold text-[11px] border transition ${
                    (siteConfig.communityBannerEnabled ?? true)
                      ? 'bg-[#15803d] text-white border-[#15803d]'
                      : 'bg-[#f1f5f0] text-[#4b6355] border-[#cde0d1]'
                  }`}
                >
                  {(siteConfig.communityBannerEnabled ?? true) ? 'Banner: ON' : 'Banner: OFF'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">Banner Title</label>
                  <input
                    type="text"
                    value={siteConfig.communityBannerTitle ?? 'Join Official RGF Community'}
                    onChange={(e) => updateConfig('communityBannerTitle', e.target.value)}
                    placeholder="Join Official RGF Community"
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#3f5949] block mb-1">Banner Subtitle</label>
                  <input
                    type="text"
                    value={
                      siteConfig.communityBannerSubtitle ??
                      'Daily updates, tips & live payout proofs'
                    }
                    onChange={(e) => updateConfig('communityBannerSubtitle', e.target.value)}
                    placeholder="Daily updates, tips & live payout proofs"
                    className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-[#f7f9f5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* WhatsApp Group Control */}
                <div className="rounded-xl border border-[#c8e4d2] bg-[#f4fbf6] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#14532d] flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-[#16a34a]" />
                      WhatsApp Group
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          'whatsappGroupEnabled',
                          !(siteConfig.whatsappGroupEnabled ?? true)
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition ${
                        (siteConfig.whatsappGroupEnabled ?? true)
                          ? 'bg-[#16a34a] text-white border-[#16a34a]'
                          : 'bg-white text-[#4b6355] border-[#cde0d1]'
                      }`}
                    >
                      {(siteConfig.whatsappGroupEnabled ?? true) ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <input
                    type="url"
                    value={siteConfig.whatsappGroupUrl ?? ''}
                    onChange={(e) => updateConfig('whatsappGroupUrl', e.target.value)}
                    placeholder="https://chat.whatsapp.com/YourInviteCode"
                    className="w-full px-3 py-2 rounded-xl border border-[#c8e4d2] bg-white text-[11.5px]"
                  />
                  {siteConfig.whatsappGroupUrl &&
                    !sanitizeHttpUrl(siteConfig.whatsappGroupUrl) && (
                      <p className="text-[10.5px] font-bold text-red-600">
                        Please enter a valid URL starting with https:// or http://
                      </p>
                    )}
                </div>

                {/* Telegram Group Control */}
                <div className="rounded-xl border border-[#c5dceb] bg-[#f2f8fc] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0c4a6e] flex items-center gap-1.5">
                      <Send className="w-3.5 h-3.5 text-[#0284c7]" />
                      Telegram Group
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConfig(
                          'telegramGroupEnabled',
                          !(siteConfig.telegramGroupEnabled ?? true)
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition ${
                        (siteConfig.telegramGroupEnabled ?? true)
                          ? 'bg-[#0284c7] text-white border-[#0284c7]'
                          : 'bg-white text-[#4b6355] border-[#cde0d1]'
                      }`}
                    >
                      {(siteConfig.telegramGroupEnabled ?? true) ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <input
                    type="url"
                    value={siteConfig.telegramGroupUrl ?? ''}
                    onChange={(e) => updateConfig('telegramGroupUrl', e.target.value)}
                    placeholder="https://t.me/YourChannelOrGroup"
                    className="w-full px-3 py-2 rounded-xl border border-[#c5dceb] bg-white text-[11.5px]"
                  />
                  {siteConfig.telegramGroupUrl &&
                    !sanitizeHttpUrl(siteConfig.telegramGroupUrl) && (
                      <p className="text-[10.5px] font-bold text-red-600">
                        Please enter a valid URL starting with https:// or http://
                      </p>
                    )}
                </div>
              </div>

              {/* Save WhatsApp, Telegram & Banner Action Bar */}
              <div className="rounded-2xl border border-[#b7dcc5] bg-[#eefbf2] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-[11px]">
                  <p className="font-extrabold text-[#14532d]">
                    Publish WhatsApp &amp; Telegram Links to All Users
                  </p>
                  <p className="text-[#3f5949] mt-0.5">
                    {merchantAdminToken
                      ? cmsSyncedAt
                        ? `Last saved to Cloud SQL at ${cmsSyncedAt}. Users see updated links within seconds.`
                        : 'Ready — tap Save Links so every user device loads the new WhatsApp / Telegram link.'
                      : 'Unlock Server Admin first so WhatsApp & Telegram links save permanently to Cloud SQL.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!merchantAdminToken && (
                    <button
                      type="button"
                      onClick={() => (onRequestServerUnlock ? onRequestServerUnlock() : setActiveTab('sync'))}
                      className="px-3 py-2 rounded-xl bg-white border border-[#f59e0b] text-[#92400e] font-extrabold text-[11px]"
                    >
                      Unlock Server
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={cmsSaving}
                    onClick={() => void handleExplicitSaveCms()}
                    className="px-4 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#052e16] active:translate-y-[1px] active:border-b text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs transition disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{cmsSaving ? 'Saving Links...' : 'Save WhatsApp & Community Links'}</span>
                  </button>
                </div>
              </div>

              {/* Live Preview */}
              <div className="rounded-2xl border border-dashed border-[#b7d3be] bg-[#f7f9f5] p-3 space-y-2">
                <p className="text-[10.5px] font-extrabold text-[#3f5949] uppercase tracking-wider">
                  Live Banner Preview
                </p>
                <TopCommunityNotifBar siteConfig={siteConfig} isPreview />
              </div>
            </div>
          </div>
          );
        })()}
      </main>
      </div>

      {/* All-in-One User Editor Modal (Profile, Balance, Plan, Spin, Referral, Passwords, Ban, Delete, Login) */}
      <AdminUserEditModal
        user={editingUserId ? managedUsers.find((m) => m.id === editingUserId) || null : null}
        tiers={tiers}
        managementRanks={managementRanks}
        requests={requests}
        isActiveSession={editingUserId === activeSessionUserId}
        onClose={() => setEditingUserId(null)}
        onSave={onAdminUpdateUserFull}
        onLoginAsUser={(uid) => {
          onAdminSwitchActiveUser(uid);
          onClose();
        }}
        onOpenChat={(uid) => {
          setSelectedChatUserId(uid);
          setActiveTab('support');
          onMarkSupportReadByAdmin(uid);
        }}
        onDeleteUser={onAdminDeleteUser}
        onApproveRequest={onApproveRequest}
        onRejectRequest={onRejectRequest}
        onCopyText={(_text, label) => showToast(label)}
      />
    </div>
  );
};
