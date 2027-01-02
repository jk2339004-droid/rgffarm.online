import React, { useState, useEffect } from 'react';
import {
  User,
  Bell,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Users,
  Wallet,
  Check,
  X,
  Copy,
  ShieldCheck,
  Sparkles,
  Calendar,
  Clock,
  PhoneCall,
  Lock,
  Settings,
  Eye,
  EyeOff,
  Send,
  Download,
  Smartphone,
  WifiOff,
  MessageCircle,
  Mail,
  KeyRound,
  CreditCard,
  CheckCircle2,
  UserCheck,
  LogOut,
  Banknote,
  Ticket,
  Gift,
  TrendingUp,
  BarChart2,
  Coins,
  Monitor,
  ExternalLink,
  Share,
  Globe,
  Palette,
  Building2
} from 'lucide-react';
import {
  QuickActionIcon,
  WorkingHallIsometricIllustration,
  StatVault2DIcon,
  StatClipboard2DIcon,
  BottomNav2DIcon,
  WalletStat2DIcon,
  Payment2DIcon,
  DailyTaskGoatMedallion2D,
  CashMoneyLogo2D,
  MagicGiftBox2D
} from './components/Illustrations';
import {
  AnimatedTaskLiveStage,
  AnimatedTaskStepIcon,
  TaskAnimStep
} from './components/AnimatedTaskScenes';
import { RealGoatHerdShowcase } from './components/RealGoatHerdShowcase';
import { HeroFarmSlider } from './components/HeroFarmSlider';
const AdminPanel = React.lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
import { AdminUserFullPatch } from './components/AdminUserEditModal';
const PaymentProcessPage = React.lazy(() =>
  import('./components/PaymentProcessPage').then((m) => ({ default: m.PaymentProcessPage }))
);
import { AuthScreen } from './components/AuthScreen';
import { DailyLuckJobModal } from './components/DailyLuckJobModal';
import { TeamReferralModal } from './components/TeamReferralModal';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import {
  safePersistAppState,
  safeStorageGetString,
  safeStorageSetString,
  safeStorageRemove
} from './utils/safeRuntime';
import {
  changeMerchantAdminPassword,
  claimMerchantAdminPassword,
  fetchMerchantAdminStatus,
  getLastMerchantAdminStatusError,
  loginMerchantAdmin,
  logoutMerchantAdmin
} from './utils/merchantApi';
import {
  activatePlanOnServer,
  changeUserPasswordOnServer,
  clearAdminSupportChatOnServer,
  completeTaskOnServer,
  deleteAdminRequestOnServer,
  deleteAdminUserOnServer,
  fetchAdminAppContent,
  fetchAdminSupportMessagesFromServer,
  fetchAdminUsersFromServer,
  fetchMyServerAccount,
  fetchPublicFeed,
  fetchServerHealthStatus,
  fetchUserSupportMessagesFromServer,
  getStoredUserSessionToken,
  importAdminUsersToServer,
  loginUserOnServer,
  markAdminSupportReadOnServer,
  markUserSupportReadOnServer,
  migrateLegacyPhoneDataToServer,
  patchAdminUserOnServer,
  redeemCashCodeOnServer,
  registerUserOnServer,
  resetAdminUserDailyOnServer,
  resolveAdminRequestOnServer,
  saveAdminAppContent,
  saveAdminSiteControls,
  saveRequestToServer,
  saveRequestToServerDetailed,
  sendAdminSupportMessageToServerDetailed,
  sendUserSupportMessageToServerDetailed,
  setStoredUserSessionToken,
  spinWheelOnServer,
  submitModeratorAppOnServer,
  syncUserProfileToServer,
  syncUserProfileToServerDetailed,
  type PublicSiteControlsPayload,
  type UserDailyProgressPayload
} from './utils/userDbApi';
import {
  clearRateLimitCooldown,
  enqueueSyncAction,
  flushSyncQueue
} from './utils/syncQueue';
import {
  ThemeModeId,
  RGF_THEME_MODES,
  isValidThemeMode,
  TopCommunityNotifBar,
  DynamicAdminTextBar,
  ThemeModePickerModal
} from './components/ThemeAndCommunityBars';
import { LiveTaskTicker } from './components/LiveTaskTicker';
import {
  WithdrawTipModal,
  SetFundPasswordModal,
  RealNameAuthModal,
  BankPickerModal
} from './components/WithdrawalSetupModals';
import {
  MALAYSIA_BANKS_AND_EWALLETS,
  maskAccountNumber,
  getBankOptionByName
} from './utils/banks';
import { AppLang, LANG_TEXT, LanguageToggle, getSavedLang, saveLang, tr } from './utils/i18n';
import { usePWAInstall, useOnlineStatus } from './hooks/usePWAInstall';
import {
  ackServerOrderCredit,
  approveAdminServerOrder,
  fetchServerOrder,
  rejectAdminServerOrder,
  ServerMerchantOrder
} from './utils/merchantApi';
import {
  LOGOS,
  ScreenView,
  SiteConfig,
  PaymentGateway,
  InvestmentTier,
  RanchTaskItem,
  WorkRecord,
  WalletTransaction,
  DepositWithdrawRequest,
  SupportChatMessage,
  UserProfile,
  BoundPaymentAccount,
  ManagedUser,
  CashCodeItem,
  ModeratorApplication,
  ManagementRankRule,
  PlanUpgradeReturnRecord,
  DEFAULT_SITE_CONFIG,
  DEFAULT_GATEWAYS,
  DEFAULT_TIERS,
  DEFAULT_RANCH_TASKS,
  DEFAULT_SUPPORT_MESSAGES,
  DEFAULT_WITHDRAWAL_INSTRUCTIONS,
  DEFAULT_USER_PROFILE,
  DEFAULT_MANAGED_USERS,
  DEFAULT_CASH_CODES,
  DEFAULT_MANAGEMENT_RANKS,
  RANK_ROLE_AVATARS,
  TASK_ROLE_META,
  LEGACY_DEFAULT_RANK_LOGOS
} from './types/rgf';
import { getClosedDayStatus, getMalaysiaDateKey, hasWithdrawnToday } from './utils/closedDays';

const STORAGE_KEY = 'rgf_royal_goat_farm_state_v2';
const ADMIN_UI_OPEN_KEY = 'rgf_admin_ui_open_v1';
const ADMIN_SERVER_TOKEN_KEY = 'rgf_admin_server_token_v1';
const SYNC_CHANNEL_NAME = 'rgf_live_support_sync';

function isAdminDomainRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  return cleanPath === '/admin' || cleanPath.endsWith('/admin') || window.location.hash === '#admin';
}

const TIER_ART_VERSION = 18;

const FIXED_DEPOSIT_PRESETS = ['100', '150', '450', '1350', '4480', '13440', '32400', '65000', '130000'] as const;
const FIXED_WITHDRAW_PRESETS = ['10', '20', '70', '200', '700', '2000', '7000', '15000', '30000'] as const;

function snapToFixedPreset(
  rawAmount: number | string | undefined,
  presets: readonly string[],
  fallback: string
): string {
  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  const exact = presets.find((p) => Number(p) === num);
  if (exact) return exact;
  let closest = fallback;
  let bestDiff = Infinity;
  for (const p of presets) {
    const diff = Math.abs(Number(p) - num);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = p;
    }
  }
  return closest;
}

function formatValidDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('60') && digits.length >= 10) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 9) return digits.slice(1);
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

function getPlanValidityDays(tier: InvestmentTier): number {
  return tier.minAmount === 0 ? 1 : Math.max(1, Number(tier.durationDays) || 365);
}

function getTodayDateKey(): string {
  return getMalaysiaDateKey();
}

interface PersistedAppState {
  siteConfig: SiteConfig;
  gateways: PaymentGateway[];
  tiers: InvestmentTier[];
  ranchTasks: RanchTaskItem[];
  requests: DepositWithdrawRequest[];
  supportMessages: SupportChatMessage[];
  cashCodes: CashCodeItem[];
  moderatorApplications: ModeratorApplication[];
  managementRanks: ManagementRankRule[];
  planUpgradeReturns: PlanUpgradeReturnRecord[];
  hasDeposited: boolean;
  activePlanId: string | null;
  planActivatedAt?: number | null;
  planExpiresAt?: number | null;
  walletBalance: number;
  livestockValue: number;
  totalEarnings: number;
  todayTaskIncome: number;
  feedingRoundsDone: number;
  workRecords: WorkRecord[];
  transactions: WalletTransaction[];
  earningsClaimedToday: boolean;
  checkedInToday: boolean;
  checkInStreak: number;
  lastSpinAt?: number | null;
  spinCredits?: number;
  totalSpinsUsed?: number;
  paidSpinPlanIdsClaimed?: string[];
  freeTaskUsed?: boolean;
  lastTaskDate: string;
  userProfile: UserProfile;
  managedUsers: ManagedUser[];
  activeUserDeleted?: boolean;
  isAuthenticated?: boolean;
  tierArtVersion?: number;
}

function recoverExtraUsersFromBrowserStorage(
  baseUsers: ManagedUser[],
  activeProfile?: Partial<UserProfile> | null,
  activeUserDeleted?: boolean,
  isAuthenticated?: boolean
): ManagedUser[] {
  const merged = new Map<string, ManagedUser>();
  for (const u of baseUsers) {
    if (u && typeof u.id === 'string' && u.id.trim()) {
      merged.set(u.id.trim(), u);
    }
  }

  // Ensure an already-logged-in legacy member is always represented in managedUsers
  if (
    isAuthenticated &&
    !activeUserDeleted &&
    activeProfile &&
    typeof activeProfile.memberId === 'string' &&
    activeProfile.memberId.trim() &&
    !merged.has(activeProfile.memberId.trim())
  ) {
    const id = activeProfile.memberId.trim();
    merged.set(id, {
      id,
      fullName: activeProfile.fullName || 'Royal Member',
      email: activeProfile.email || '',
      phone: activeProfile.phone || '+60',
      walletBalance: 0,
      totalEarnings: 0,
      activePlanId: null,
      status: 'active',
      createdAt: 'Recovered',
      loginPassword: activeProfile.loginPassword || '123456',
      fundPassword: activeProfile.fundPassword || '',
      avatarLogo: activeProfile.avatarLogo,
      boundAccounts: Array.isArray(activeProfile.boundAccounts) ? activeProfile.boundAccounts : [],
      realName: activeProfile.realName,
      realNameVerified: activeProfile.realNameVerified
    });
  }

  // Scan all rgf_* keys in localStorage so older/renamed backup keys are automatically surfaced
  const skipKeys = new Set<string>([
    STORAGE_KEY,
    ADMIN_UI_OPEN_KEY,
    'rgf_theme_mode',
    'rgf_last_custom_theme',
    'rgf_user_session_token_v1'
  ]);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('rgf_') || skipKeys.has(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw || raw[0] !== '{') continue;
      let parsedKey: Partial<PersistedAppState> | null = null;
      try {
        parsedKey = JSON.parse(raw) as Partial<PersistedAppState>;
      } catch {
        continue;
      }
      if (!parsedKey || typeof parsedKey !== 'object') continue;
      if (Array.isArray(parsedKey.managedUsers)) {
        for (const u of parsedKey.managedUsers) {
          if (u && typeof u.id === 'string' && u.id.trim() && !merged.has(u.id.trim())) {
            merged.set(u.id.trim(), u);
          }
        }
      }
      const kp = parsedKey.userProfile;
      if (
        kp &&
        typeof kp.memberId === 'string' &&
        kp.memberId.trim() &&
        !merged.has(kp.memberId.trim())
      ) {
        const id = kp.memberId.trim();
        merged.set(id, {
          id,
          fullName: kp.fullName || 'Member',
          email: kp.email || '',
          phone: kp.phone || '+60',
          walletBalance: Math.max(0, Number(parsedKey.walletBalance) || 0),
          totalEarnings: Math.max(0, Number(parsedKey.totalEarnings) || 0),
          activePlanId: parsedKey.activePlanId || null,
          status: 'active',
          createdAt: 'Recovered',
          loginPassword: kp.loginPassword || '123456',
          fundPassword: kp.fundPassword || '',
          avatarLogo: kp.avatarLogo,
          boundAccounts: Array.isArray(kp.boundAccounts) ? kp.boundAccounts : [],
          realName: kp.realName,
          realNameVerified: kp.realNameVerified
        });
      }
    }
  } catch {
    // ignore storage iteration errors
  }

  return Array.from(merged.values());
}

function loadInitialState(): PersistedAppState {
  const todayKey = getTodayDateKey();
  const defaults: PersistedAppState = {
    siteConfig: DEFAULT_SITE_CONFIG,
    gateways: DEFAULT_GATEWAYS,
    tiers: DEFAULT_TIERS,
    ranchTasks: DEFAULT_RANCH_TASKS,
    requests: [],
    supportMessages: DEFAULT_SUPPORT_MESSAGES,
    cashCodes: DEFAULT_CASH_CODES,
    moderatorApplications: [],
    managementRanks: DEFAULT_MANAGEMENT_RANKS,
    planUpgradeReturns: [],
    hasDeposited: false,
    activePlanId: null,
    planActivatedAt: null,
    planExpiresAt: null,
    walletBalance: 0,
    livestockValue: 0,
    totalEarnings: 0,
    todayTaskIncome: 0,
    feedingRoundsDone: 0,
    workRecords: [],
    transactions: [],
    earningsClaimedToday: false,
    checkedInToday: false,
    checkInStreak: 0,
    lastSpinAt: null,
    spinCredits: 0,
    totalSpinsUsed: 0,
    paidSpinPlanIdsClaimed: [],
    freeTaskUsed: false,
    lastTaskDate: todayKey,
    userProfile: DEFAULT_USER_PROFILE,
    managedUsers: DEFAULT_MANAGED_USERS,
    activeUserDeleted: false,
    isAuthenticated: false,
    tierArtVersion: TIER_ART_VERSION
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...defaults,
        managedUsers: recoverExtraUsersFromBrowserStorage(defaults.managedUsers)
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const rawTiers =
      Array.isArray(parsed.tiers) && parsed.tiers.length > 0 ? parsed.tiers : DEFAULT_TIERS;
    const rawRanchTasks =
      Array.isArray(parsed.ranchTasks) && parsed.ranchTasks.length > 0
        ? parsed.ranchTasks
        : DEFAULT_RANCH_TASKS;

    // Upgrade built-in RGF plans, CHOW KONG MING QR gateways & minWithdraw when schema updates
    const needsArtRefresh = !parsed.tierArtVersion || parsed.tierArtVersion < TIER_ART_VERSION;
    const removedTierIds = new Set(['r7', 'r8', 'r9']);
    const defaultTierIds = new Set(DEFAULT_TIERS.map((t) => t.id));
    const customUserTiers = rawTiers.filter(
      (t) => !defaultTierIds.has(t.id) && !removedTierIds.has(t.id)
    );
    const upgradedTiers = (
      needsArtRefresh ? [...DEFAULT_TIERS, ...customUserTiers] : rawTiers
    )
      .filter((t) => !removedTierIds.has(t.id))
      .map((t) =>
        t.id === 'intern' || t.minAmount === 0
          ? {
              ...t,
              maxRounds: 1,
              subtitle: 'One-Time Free Trial • 1 Task Only',
              bonus: 'RM 1.00 One-Time (Not Daily)'
            }
          : t
      );

    const defaultTaskArtMap = new Map(DEFAULT_RANCH_TASKS.map((t) => [t.id, t.imgSrc]));
    const upgradedTasks = needsArtRefresh
      ? rawRanchTasks.map((t) => ({
          ...t,
          imgSrc: defaultTaskArtMap.get(t.id) || t.imgSrc
        }))
      : rawRanchTasks;

    const defaultGatewayMap = new Map(DEFAULT_GATEWAYS.map((g) => [g.id, g]));
    const rawGateways =
      Array.isArray(parsed.gateways) && parsed.gateways.length > 0
        ? parsed.gateways
        : DEFAULT_GATEWAYS;
    const rawGatewayMap = new Map(rawGateways.map((g) => [g.id, g]));
    const upgradedGateways = needsArtRefresh
      ? [
          ...DEFAULT_GATEWAYS.map((def) => {
            const existing = rawGatewayMap.get(def.id);
            if (!existing) return def;
            return {
              ...def,
              logoSrc: existing.logoSrc || def.logoSrc,
              enabled: typeof existing.enabled === 'boolean' ? existing.enabled : def.enabled
            };
          }),
          ...rawGateways.filter((g) => !defaultGatewayMap.has(g.id))
        ]
      : rawGateways;

    const mergedSiteConfig: SiteConfig = {
      ...DEFAULT_SITE_CONFIG,
      ...(parsed.siteConfig || {}),
      // Strict locked policy: free, daily 24h, and referral spins stay permanently closed
      dailyCheckInBonus: 0,
      dailySpinVipOnly: true,
      dailySpinMode: 'per_plan' as const,
      dailySpinAllowDailyMode: false,
      spinsPerPlanPurchase: 1,
      ...(needsArtRefresh
        ? {
            maintenanceMode: false,
            minWithdraw: DEFAULT_SITE_CONFIG.minWithdraw,
            requireDepositApproval: DEFAULT_SITE_CONFIG.requireDepositApproval,
            paymentNoticeText: DEFAULT_SITE_CONFIG.paymentNoticeText,
            withdrawalInstructions: DEFAULT_SITE_CONFIG.withdrawalInstructions,
            dailySpinEnabled: true
          }
        : {})
    };

    const inferredActivePlan =
      parsed.activePlanId && !removedTierIds.has(parsed.activePlanId)
        ? upgradedTiers.find((t) => t.id === parsed.activePlanId) || null
        : null;
    const hasPaidPlanSaved = Boolean(inferredActivePlan && inferredActivePlan.minAmount > 0);
    const hasLegacyFreeWork =
      (Array.isArray(parsed.workRecords) &&
        parsed.workRecords.some((w) =>
          /intern|open feed|free/i.test(String(w?.planName || ''))
        )) ||
      (Array.isArray(parsed.transactions) &&
        parsed.transactions.some((tx) =>
          /intern|open feed|free/i.test(String(tx?.method || '')) ||
          (!hasPaidPlanSaved && tx?.type === 'Task Reward')
        )) ||
      (!hasPaidPlanSaved &&
        ((parsed.feedingRoundsDone ?? 0) > 0 ||
          (parsed.todayTaskIncome ?? 0) > 0 ||
          (Array.isArray(parsed.workRecords) && parsed.workRecords.length > 0)));
    const resolvedFreeTaskUsed = Boolean(parsed.freeTaskUsed || hasLegacyFreeWork);

    // Automatic new-day reset ONLY for active PAID plan members (free task never resets daily)
    const isNewDay = Boolean(parsed.lastTaskDate && parsed.lastTaskDate !== todayKey);
    const shouldResetDailyTasks = isNewDay && hasPaidPlanSaved;
    const finalTasks = shouldResetDailyTasks
      ? upgradedTasks.map((t) =>
          t.status === 'completed'
            ? { ...t, status: 'ready' as const }
            : t
        )
      : upgradedTasks;

    return {
      ...defaults,
      ...parsed,
      siteConfig: mergedSiteConfig,
      gateways: upgradedGateways,
      tiers: upgradedTiers,
      ranchTasks: finalTasks,
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      ...(() => {
        const savedActiveId =
          parsed.activePlanId && !removedTierIds.has(parsed.activePlanId)
            ? parsed.activePlanId
            : null;
        if (!savedActiveId) {
          return { activePlanId: null, planActivatedAt: null, planExpiresAt: null };
        }
        const matchedPlan = upgradedTiers.find((t) => t.id === savedActiveId) || null;
        const planDays = matchedPlan ? getPlanValidityDays(matchedPlan) : 365;
        const nowMs = Date.now();
        const activated =
          typeof parsed.planActivatedAt === 'number' && parsed.planActivatedAt > 0
            ? parsed.planActivatedAt
            : nowMs;
        const expires =
          typeof parsed.planExpiresAt === 'number' && parsed.planExpiresAt > 0
            ? parsed.planExpiresAt
            : activated + planDays * 86400000;
        // Recompute clean expiry when upgrading from older version or if free/paid plan expired
        const recomputedExpires = needsArtRefresh ? activated + planDays * 86400000 : expires;
        if (nowMs >= recomputedExpires) {
          return { activePlanId: null, planActivatedAt: null, planExpiresAt: null };
        }
        return {
          activePlanId: savedActiveId,
          planActivatedAt: activated,
          planExpiresAt: recomputedExpires
        };
      })(),
      supportMessages:
        Array.isArray(parsed.supportMessages) && parsed.supportMessages.length > 0
          ? parsed.supportMessages
          : DEFAULT_SUPPORT_MESSAGES,
      cashCodes: Array.isArray(parsed.cashCodes) ? parsed.cashCodes : DEFAULT_CASH_CODES,
      moderatorApplications: Array.isArray(parsed.moderatorApplications)
        ? parsed.moderatorApplications
        : [],
      managementRanks:
        Array.isArray(parsed.managementRanks) && parsed.managementRanks.length > 0
          ? parsed.managementRanks.map((rank) => {
              const defRank = DEFAULT_MANAGEMENT_RANKS.find((d) => d.id === rank.id);
              const roleAvatar = RANK_ROLE_AVATARS[rank.id];
              const isLegacyDefault =
                !rank.logoSrc || LEGACY_DEFAULT_RANK_LOGOS.has(rank.logoSrc);
              return {
                ...rank,
                logoSrc:
                  (needsArtRefresh || isLegacyDefault) && roleAvatar
                    ? roleAvatar
                    : rank.logoSrc || defRank?.logoSrc || roleAvatar || LOGOS.goldLaurelBadge
              };
            })
          : DEFAULT_MANAGEMENT_RANKS,
      planUpgradeReturns: Array.isArray(parsed.planUpgradeReturns)
        ? parsed.planUpgradeReturns
        : [],
      workRecords: Array.isArray(parsed.workRecords) ? parsed.workRecords : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      feedingRoundsDone: shouldResetDailyTasks ? 0 : (parsed.feedingRoundsDone ?? 0),
      todayTaskIncome: shouldResetDailyTasks ? 0 : (parsed.todayTaskIncome ?? 0),
      earningsClaimedToday: shouldResetDailyTasks ? false : Boolean(parsed.earningsClaimedToday),
      checkedInToday: true,
      lastSpinAt:
        typeof parsed.lastSpinAt === 'number' && parsed.lastSpinAt > 0 ? parsed.lastSpinAt : null,
      spinCredits: (() => {
        if (!hasPaidPlanSaved) return 0;
        const rawCredits =
          typeof parsed.spinCredits === 'number' &&
          !isNaN(parsed.spinCredits) &&
          parsed.spinCredits >= 0
            ? Math.floor(parsed.spinCredits)
            : 0;
        // Preserve Admin-managed spin tickets for paid members; free users always stay at 0
        return rawCredits;
      })(),
      totalSpinsUsed:
        typeof parsed.totalSpinsUsed === 'number' && !isNaN(parsed.totalSpinsUsed) && parsed.totalSpinsUsed >= 0
          ? Math.floor(parsed.totalSpinsUsed)
          : 0,
      paidSpinPlanIdsClaimed: (() => {
        if (Array.isArray(parsed.paidSpinPlanIdsClaimed)) {
          return parsed.paidSpinPlanIdsClaimed.filter((id): id is string => typeof id === 'string');
        }
        return hasPaidPlanSaved && inferredActivePlan ? [inferredActivePlan.id] : [];
      })(),
      freeTaskUsed: resolvedFreeTaskUsed,
      lastTaskDate: todayKey,
      userProfile: {
        ...DEFAULT_USER_PROFILE,
        ...(parsed.userProfile || {}),
        boundAccounts: Array.isArray(parsed.userProfile?.boundAccounts)
          ? parsed.userProfile.boundAccounts
          : []
      },
      managedUsers: recoverExtraUsersFromBrowserStorage(
        Array.isArray(parsed.managedUsers) && parsed.managedUsers.length > 0
          ? parsed.managedUsers
          : parsed.activeUserDeleted
          ? []
          : DEFAULT_MANAGED_USERS,
        parsed.userProfile,
        Boolean(parsed.activeUserDeleted),
        Boolean(parsed.isAuthenticated)
      ).map((u) =>
        u.activePlanId && removedTierIds.has(u.activePlanId)
          ? { ...u, activePlanId: null }
          : u
      ),
      activeUserDeleted: Boolean(parsed.activeUserDeleted),
      isAuthenticated: Boolean(parsed.isAuthenticated),
      tierArtVersion: TIER_ART_VERSION
    };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [initialState] = useState<PersistedAppState>(() => loadInitialState());
  const {
    isInstallable,
    isInstalled,
    isCheckingPrompt,
    isIOS,
    isInAppBrowser,
    platform,
    isInIframe,
    install: triggerPwaInstall
  } = usePWAInstall();
  const [pwaGuideTab, setPwaGuideTab] = useState<'android' | 'ios' | 'desktop'>(platform);
  const [showManualPwaGuide, setShowManualPwaGuide] = useState<boolean>(false);
  const isOnline = useOnlineStatus();

  const [screen, setScreen] = useState<ScreenView>('home');
  const [previousScreen, setPreviousScreen] = useState<ScreenView>('home');
  const [lang, setLang] = useState<AppLang>(() => getSavedLang());
  const t = LANG_TEXT[lang];

  useEffect(() => {
    saveLang(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  // Background Color Mode (persisted) & Top Notification Bars (session-only so × returns on reload)
  const [themeMode, setThemeMode] = useState<ThemeModeId>(() => {
    try {
      const saved = window.localStorage.getItem('rgf_theme_mode');
      return isValidThemeMode(saved) ? saved : 'sage';
    } catch {
      return 'sage';
    }
  });
  const lastCustomThemeRef = React.useRef<ThemeModeId>(
    (() => {
      try {
        const saved = window.localStorage.getItem('rgf_last_custom_theme');
        return isValidThemeMode(saved) && saved !== 'sage' ? saved : 'emerald';
      } catch {
        return 'emerald';
      }
    })()
  );
  const [showCommunityNotif, setShowCommunityNotif] = useState<boolean>(true);
  const [showThemePicker, setShowThemePicker] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-rgf-theme', themeMode);
    try {
      window.localStorage.setItem('rgf_theme_mode', themeMode);
      if (themeMode !== 'sage') {
        lastCustomThemeRef.current = themeMode;
        window.localStorage.setItem('rgf_last_custom_theme', themeMode);
      }
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  const handleSelectThemeMode = (id: ThemeModeId) => {
    setThemeMode(id);
    if (id !== 'sage') {
      lastCustomThemeRef.current = id;
    }
  };

  const handleToggleCustomThemeMode = () => {
    if (themeMode === 'sage') {
      setThemeMode(lastCustomThemeRef.current || 'emerald');
    } else {
      setThemeMode('sage');
    }
  };

  // Admin CMS & System State
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(initialState.siteConfig);

  useEffect(() => {
    const rootStyle = document.documentElement.style;
    const isValidHex = (v?: string) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
    if (isValidHex(siteConfig.siteHeadingColor)) {
      rootStyle.setProperty('--rgf-dyn-heading', siteConfig.siteHeadingColor!.trim());
    } else {
      rootStyle.removeProperty('--rgf-dyn-heading');
    }
    if (isValidHex(siteConfig.siteAccentColor)) {
      rootStyle.setProperty('--rgf-dyn-accent', siteConfig.siteAccentColor!.trim());
    } else {
      rootStyle.removeProperty('--rgf-dyn-accent');
    }
    if (isValidHex(siteConfig.siteBodyTextColor)) {
      rootStyle.setProperty('--rgf-dyn-body', siteConfig.siteBodyTextColor!.trim());
    } else {
      rootStyle.removeProperty('--rgf-dyn-body');
    }
    if (isValidHex(siteConfig.siteMutedTextColor)) {
      rootStyle.setProperty('--rgf-dyn-muted', siteConfig.siteMutedTextColor!.trim());
    } else {
      rootStyle.removeProperty('--rgf-dyn-muted');
    }
  }, [
    siteConfig.siteHeadingColor,
    siteConfig.siteAccentColor,
    siteConfig.siteBodyTextColor,
    siteConfig.siteMutedTextColor
  ]);
  const [gateways, setGateways] = useState<PaymentGateway[]>(initialState.gateways);
  const [tiers, setTiers] = useState<InvestmentTier[]>(initialState.tiers);
  const [ranchTasks, setRanchTasks] = useState<RanchTaskItem[]>(initialState.ranchTasks);
  const [requests, setRequests] = useState<DepositWithdrawRequest[]>(initialState.requests);
  const [supportMessages, setSupportMessages] = useState<SupportChatMessage[]>(
    initialState.supportMessages
  );
  const [dismissedChatNotifId, setDismissedChatNotifId] = useState<string | null>(null);
  const [cashCodes, setCashCodes] = useState<CashCodeItem[]>(initialState.cashCodes);
  const [moderatorApplications, setModeratorApplications] = useState<ModeratorApplication[]>(
    initialState.moderatorApplications
  );
  const [managementRanks, setManagementRanks] = useState<ManagementRankRule[]>(
    initialState.managementRanks
  );
  const [planUpgradeReturns, setPlanUpgradeReturns] = useState<PlanUpgradeReturnRecord[]>(
    initialState.planUpgradeReturns
  );
  const [cashCodeInput, setCashCodeInput] = useState<string>('');
  const [cashCodeFeedback, setCashCodeFeedback] = useState<{
    ok: boolean;
    message: string;
    bonus?: number;
  } | null>(null);
  const [userChatInput, setUserChatInput] = useState<string>('');
  const chatEndRef = React.useRef<HTMLDivElement | null>(null);

  // Strict User Account, Deposit & Plan State
  const [hasDeposited, setHasDeposited] = useState<boolean>(initialState.hasDeposited);
  const [activePlanId, setActivePlanId] = useState<string | null>(initialState.activePlanId);
  const [planActivatedAt, setPlanActivatedAt] = useState<number | null>(
    initialState.planActivatedAt ?? null
  );
  const [planExpiresAt, setPlanExpiresAt] = useState<number | null>(
    initialState.planExpiresAt ?? null
  );
  const [walletBalance, setWalletBalance] = useState<number>(initialState.walletBalance);
  const [livestockValue, setLivestockValue] = useState<number>(initialState.livestockValue);
  const [totalEarnings, setTotalEarnings] = useState<number>(initialState.totalEarnings);
  const [todayTaskIncome, setTodayTaskIncome] = useState<number>(initialState.todayTaskIncome);
  const [feedingRoundsDone, setFeedingRoundsDone] = useState<number>(initialState.feedingRoundsDone);
  const [workRecords, setWorkRecords] = useState<WorkRecord[]>(initialState.workRecords);
  const [transactions, setTransactions] = useState<WalletTransaction[]>(initialState.transactions);
  const [earningsClaimedToday, setEarningsClaimedToday] = useState<boolean>(
    initialState.earningsClaimedToday
  );
  const [checkedInToday, setCheckedInToday] = useState<boolean>(initialState.checkedInToday);
  const [checkInStreak, setCheckInStreak] = useState<number>(initialState.checkInStreak);
  const [lastSpinAt, setLastSpinAt] = useState<number | null>(initialState.lastSpinAt ?? null);
  const [spinCredits, setSpinCredits] = useState<number>(initialState.spinCredits ?? 0);
  const [totalSpinsUsed, setTotalSpinsUsed] = useState<number>(initialState.totalSpinsUsed ?? 0);
  const [paidSpinPlanIdsClaimed, setPaidSpinPlanIdsClaimed] = useState<string[]>(
    initialState.paidSpinPlanIdsClaimed ?? []
  );
  const [freeTaskUsed, setFreeTaskUsed] = useState<boolean>(Boolean(initialState.freeTaskUsed));
  const [lastLuckBonus, setLastLuckBonus] = useState<number | null>(null);
  const [lastTaskDate, setLastTaskDate] = useState<string>(initialState.lastTaskDate);

  // Admin Domain Portal & Persistent Workspace State (/admin or #admin; never drops on refresh/error)
  const [adminOpen, setAdminOpen] = useState<boolean>(
    () => safeStorageGetString(ADMIN_UI_OPEN_KEY) === '1'
  );
  const [showAdminLoginModal, setShowAdminLoginModal] = useState<boolean>(
    () => isAdminDomainRoute() && safeStorageGetString(ADMIN_UI_OPEN_KEY) !== '1'
  );
  const [adminEmailInput, setAdminEmailInput] = useState<string>(initialState.siteConfig.adminEmail);
  const [adminPasscodeInput, setAdminPasscodeInput] = useState<string>('');
  const [showLoginPass, setShowLoginPass] = useState<boolean>(false);
  const [adminLoginError, setAdminLoginError] = useState<string>('');
  const [merchantAdminToken, setMerchantAdminToken] = useState<string | null>(null);
  const [serverUserIds, setServerUserIds] = useState<string[]>([]);
  const [serverUserCount, setServerUserCount] = useState<number | null>(null);
  const [serverSyncing, setServerSyncing] = useState<boolean>(false);
  const [lastServerSyncAt, setLastServerSyncAt] = useState<string | null>(null);
  const [serverSyncError, setServerSyncError] = useState<string>('');
  const [siteControlsSaving, setSiteControlsSaving] = useState<boolean>(false);
  const [siteControlsSyncedAt, setSiteControlsSyncedAt] = useState<string | null>(null);
  const [cmsSaving, setCmsSaving] = useState<boolean>(false);
  const [cmsSyncedAt, setCmsSyncedAt] = useState<string | null>(null);
  const [userSessionRefreshTick, setUserSessionRefreshTick] = useState<number>(0);
  const [serverStatusInfo, setServerStatusInfo] = useState<{
    checked: boolean;
    reachable: boolean;
    claimed: boolean;
  }>({ checked: false, reachable: true, claimed: false });
  const [showInlineServerUnlockModal, setShowInlineServerUnlockModal] = useState<boolean>(false);
  const [inlineUnlockPass, setInlineUnlockPass] = useState<string>('');
  const [inlineUnlockShowPass, setInlineUnlockShowPass] = useState<boolean>(false);
  const [inlineUnlockBusy, setInlineUnlockBusy] = useState<boolean>(false);
  const [inlineUnlockError, setInlineUnlockError] = useState<string>('');
  const pendingAdminServerActionRef = React.useRef<
    | { type: 'approve'; reqId: string }
    | { type: 'reject'; reqId: string }
    | { type: 'save_cms'; nextCfg?: SiteConfig }
    | { type: 'save_controls'; nextCfg?: SiteConfig }
    | null
  >(null);

  // Income / Ranch screen state
  const [incomeTab, setIncomeTab] = useState<'dairy' | 'breeding'>('dairy');
  const [selectedTierId, setSelectedTierId] = useState<string>('r1');
  const [taskQueuePage, setTaskQueuePage] = useState<number>(0);

  // Processing screen state (single-flight lock prevents duplicate credits)
  const [processingStep, setProcessingStep] = useState<number>(1);
  const [processingDone, setProcessingDone] = useState<boolean>(false);
  const [isProcessingTask, setIsProcessingTask] = useState<boolean>(false);
  const processingTimersRef = React.useRef<number[]>([]);
  const roundCreditedRef = React.useRef<boolean>(false);
  const creditedOrderIdsRef = React.useRef<Set<string>>(new Set());
  const freeTaskLockedRef = React.useRef<boolean>(Boolean(initialState.freeTaskUsed));

  // Wallet & Malaysia Payment Process screen state
  const [walletMode, setWalletMode] = useState<'recharge' | 'withdraw'>('recharge');
  const [amountInput, setAmountInput] = useState<string>('150');
  const [withdrawAccountName, setWithdrawAccountName] = useState<string>('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState<string>('');
  const [selectedBoundAccId, setSelectedBoundAccId] = useState<string>('');
  const [withdrawFundPassword, setWithdrawFundPassword] = useState<string>('');
  const [showWithdrawGuideBanner, setShowWithdrawGuideBanner] = useState<boolean>(true);
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>(
    () => initialState.gateways.find((g) => g.enabled)?.id || initialState.gateways[0]?.id || 'gw-duitnow'
  );
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<{
    orderId: string;
    amount: number;
    gatewayId: string;
  } | null>(null);

  // User Profile, Email, Password & One-Time Gateway Binding state
  const [userProfile, setUserProfile] = useState<UserProfile>(initialState.userProfile);
  const [profileTab, setProfileTab] = useState<'wallet' | 'binding' | 'settings'>('wallet');
  const [profileNameInput, setProfileNameInput] = useState<string>(initialState.userProfile.fullName);
  const [profileEmailInput, setProfileEmailInput] = useState<string>(initialState.userProfile.email);
  const [profilePhoneInput, setProfilePhoneInput] = useState<string>(initialState.userProfile.phone);

  const [currentLoginPass, setCurrentLoginPass] = useState<string>('');
  const [newLoginPass, setNewLoginPass] = useState<string>('');
  const [confirmLoginPass, setConfirmLoginPass] = useState<string>('');
  const [showUserLoginPass, setShowUserLoginPass] = useState<boolean>(false);

  const [currentFundPass, setCurrentFundPass] = useState<string>('');
  const [newFundPass, setNewFundPass] = useState<string>('');
  const [confirmFundPass, setConfirmFundPass] = useState<string>('');
  const [showUserFundPass, setShowUserFundPass] = useState<boolean>(false);

  const [bindGatewayId, setBindGatewayId] = useState<string>(() => {
    const boundSet = new Set(initialState.userProfile.boundAccounts.map((b) => b.gatewayId));
    const firstUnbound = initialState.gateways.find((g) => g.enabled && !boundSet.has(g.id));
    return firstUnbound?.id || initialState.gateways[0]?.id || 'gw-duitnow';
  });
  const [bindAccountName, setBindAccountName] = useState<string>(
    initialState.userProfile.realName || ''
  );
  const [bindAccountNumber, setBindAccountNumber] = useState<string>('');
  const [bindBankName, setBindBankName] = useState<string>(
    MALAYSIA_BANKS_AND_EWALLETS[0].name
  );
  const [showBankPicker, setShowBankPicker] = useState<boolean>(false);
  const [showRealNameModal, setShowRealNameModal] = useState<boolean>(false);
  const [showSetFundPassModal, setShowSetFundPassModal] = useState<boolean>(false);
  const [withdrawTipKind, setWithdrawTipKind] = useState<
    'no_fund_password' | 'no_bank_card' | null
  >(null);
  const [depositChannelTab, setDepositChannelTab] = useState<
    'all' | 'duitnow' | 'ewallet' | 'bank'
  >('all');
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>(initialState.managedUsers);
  const [activeUserDeleted, setActiveUserDeleted] = useState<boolean>(
    Boolean(initialState.activeUserDeleted)
  );
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    Boolean(initialState.isAuthenticated)
  );

  // Modals / Drawers
  const [activeModal, setActiveModal] = useState<
    | null
    | 'checkin'
    | 'cashcode'
    | 'about'
    | 'referral'
    | 'download'
    | 'help'
    | 'notifications'
    | 'confirmInvest'
    | 'planDetails'
  >(null);

  // Entry Announcement Popup: 2 sequential pages dismissed one by one via X (skip when visiting /admin)
  const [entryNoticeStep, setEntryNoticeStep] = useState<1 | 2 | null>(() =>
    !isAdminDomainRoute() && initialState.siteConfig.showEntryNotices ? 1 : null
  );

  const handleDismissNoticeStep = () => {
    setEntryNoticeStep((prev) => (prev === 1 ? 2 : null));
  };

  // Closed Day English Notification Modal state (auto-shows once per session/state on Closed Days)
  const [closedDayModalOpen, setClosedDayModalOpen] = useState(false);
  const [dismissedClosedDayKey, setDismissedClosedDayKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem('rgf_closed_day_dismissed') || '';
    } catch {
      return '';
    }
  });

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const payload: PersistedAppState = {
        siteConfig,
        gateways,
        tiers,
        ranchTasks,
        requests,
        supportMessages,
        cashCodes,
        moderatorApplications,
        managementRanks,
        planUpgradeReturns,
        hasDeposited,
        activePlanId,
        planActivatedAt,
        planExpiresAt,
        walletBalance,
        livestockValue,
        totalEarnings,
        todayTaskIncome,
        feedingRoundsDone,
        workRecords,
        transactions,
        earningsClaimedToday,
        checkedInToday,
        checkInStreak,
        lastSpinAt,
        spinCredits,
        totalSpinsUsed,
        paidSpinPlanIdsClaimed,
        freeTaskUsed,
        lastTaskDate,
        userProfile,
        managedUsers,
        activeUserDeleted,
        isAuthenticated,
        tierArtVersion: TIER_ART_VERSION
      };
      safePersistAppState(STORAGE_KEY, payload as unknown as Record<string, unknown>);
    } catch {
      // ignore unexpected serialization errors
    }
  }, [
    siteConfig,
    gateways,
    tiers,
    ranchTasks,
    requests,
    supportMessages,
    cashCodes,
    moderatorApplications,
    managementRanks,
    planUpgradeReturns,
    hasDeposited,
    activePlanId,
    planActivatedAt,
    planExpiresAt,
    walletBalance,
    livestockValue,
    totalEarnings,
    todayTaskIncome,
    feedingRoundsDone,
    workRecords,
    transactions,
    earningsClaimedToday,
    checkedInToday,
    checkInStreak,
    lastSpinAt,
    spinCredits,
    totalSpinsUsed,
    paidSpinPlanIdsClaimed,
    freeTaskUsed,
    lastTaskDate,
    userProfile,
    managedUsers,
    activeUserDeleted,
    isAuthenticated
  ]);

  // Keep active user record synced inside managedUsers directory
  useEffect(() => {
    if (activeUserDeleted) return;
    if (!isAuthenticated && userProfile.memberId === 'RGF-5647') return;
    setManagedUsers((prev) => {
      const exists = prev.some((u) => u.id === userProfile.memberId);
      if (!exists) {
        return [
          {
            id: userProfile.memberId,
            fullName: userProfile.fullName,
            email: userProfile.email,
            phone: userProfile.phone,
            walletBalance,
            totalEarnings,
            activePlanId,
            status: 'active',
            createdAt: 'Active Session',
            loginPassword: userProfile.loginPassword,
            fundPassword: userProfile.fundPassword,
            avatarLogo: userProfile.avatarLogo || LOGOS.darkGreenGold,
            boundAccounts: userProfile.boundAccounts,
            spinCredits,
            totalSpinsUsed,
            paidSpinPlanIdsClaimed,
            freeTaskUsed,
            realName: userProfile.realName,
            realNameVerified: userProfile.realNameVerified
          },
          ...prev
        ];
      }
      let changed = false;
      const next = prev.map((u) => {
        if (u.id !== userProfile.memberId) return u;
        if (
          u.fullName === userProfile.fullName &&
          u.email === userProfile.email &&
          u.phone === userProfile.phone &&
          u.walletBalance === walletBalance &&
          u.totalEarnings === totalEarnings &&
          u.activePlanId === activePlanId &&
          u.loginPassword === userProfile.loginPassword &&
          u.fundPassword === userProfile.fundPassword &&
          u.avatarLogo === (userProfile.avatarLogo || LOGOS.darkGreenGold) &&
          (u.boundAccounts?.map((b) => `${b.id}:${b.accountNumber}`).join('|') || '') ===
            userProfile.boundAccounts.map((b) => `${b.id}:${b.accountNumber}`).join('|') &&
          (u.spinCredits ?? 0) === spinCredits &&
          (u.totalSpinsUsed ?? 0) === totalSpinsUsed &&
          Boolean(u.freeTaskUsed) === freeTaskUsed &&
          (u.paidSpinPlanIdsClaimed || []).join('|') === paidSpinPlanIdsClaimed.join('|') &&
          u.realName === userProfile.realName &&
          Boolean(u.realNameVerified) === Boolean(userProfile.realNameVerified)
        ) {
          return u;
        }
        changed = true;
        return {
          ...u,
          fullName: userProfile.fullName,
          email: userProfile.email,
          phone: userProfile.phone,
          walletBalance,
          totalEarnings,
          activePlanId,
          loginPassword: userProfile.loginPassword,
          fundPassword: userProfile.fundPassword,
          avatarLogo: userProfile.avatarLogo || LOGOS.darkGreenGold,
          boundAccounts: userProfile.boundAccounts,
          spinCredits,
          totalSpinsUsed,
          paidSpinPlanIdsClaimed,
          freeTaskUsed,
          realName: userProfile.realName,
          realNameVerified: userProfile.realNameVerified
        };
      });
      return changed ? next : prev;
    });
  }, [
    activeUserDeleted,
    userProfile.memberId,
    userProfile.fullName,
    userProfile.email,
    userProfile.phone,
    userProfile.loginPassword,
    userProfile.fundPassword,
    userProfile.avatarLogo,
    userProfile.boundAccounts,
    userProfile.realName,
    userProfile.realNameVerified,
    walletBalance,
    totalEarnings,
    activePlanId,
    spinCredits,
    totalSpinsUsed,
    paidSpinPlanIdsClaimed,
    freeTaskUsed
  ]);

  // Debounced sync of safe authenticated member fields to persistent server DB
  useEffect(() => {
    if (!isAuthenticated || activeUserDeleted || !getStoredUserSessionToken()) return;
    const timer = window.setTimeout(() => {
      const patchPayload: Partial<ManagedUser> = {
        fullName: userProfile.fullName,
        email: userProfile.email,
        phone: userProfile.phone,
        fundPassword: userProfile.fundPassword,
        avatarLogo: userProfile.avatarLogo,
        boundAccounts: userProfile.boundAccounts,
        realName: userProfile.realName,
        realNameVerified: userProfile.realNameVerified,
        freeTaskUsed
      };
      void syncUserProfileToServerDetailed(patchPayload).then((res) => {
        if (!res.ok && (res.isRateLimited || !res.status)) {
          enqueueSyncAction(
            'user_sync',
            userProfile.memberId || 'active-user',
            patchPayload as Record<string, unknown>,
            res.error || 'Profile update queued for sync.'
          );
        }
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [
    isAuthenticated,
    activeUserDeleted,
    userProfile.fullName,
    userProfile.email,
    userProfile.phone,
    userProfile.fundPassword,
    userProfile.avatarLogo,
    userProfile.boundAccounts,
    userProfile.realName,
    userProfile.realNameVerified,
    freeTaskUsed
  ]);

  // Helper to extract only safe public controls (never sends adminEmail/adminPasscode to server)
  const buildPublicControlsPayload = React.useCallback(
    (cfg: SiteConfig): Partial<PublicSiteControlsPayload> => ({
      maintenanceMode: Boolean(cfg.maintenanceMode),
      maintenanceMessage: cfg.maintenanceMessage || '',
      showEntryNotices: Boolean(cfg.showEntryNotices),
      requirePlanForTasks: Boolean(cfg.requirePlanForTasks),
      requireDepositApproval: Boolean(cfg.requireDepositApproval),
      allowWithdrawals: Boolean(cfg.allowWithdrawals),
      allowRegistrations: cfg.allowRegistrations !== false,
      allowDeposits: cfg.allowDeposits !== false,
      liveChatEnabled: cfg.liveChatEnabled !== false,
      cashCodesEnabled: cfg.cashCodesEnabled !== false,
      allowCheckIn: cfg.allowCheckIn !== false,
      allowBankBinding: cfg.allowBankBinding !== false,
      dailySpinEnabled: cfg.dailySpinEnabled !== false,
      moderatorApplicationsEnabled: cfg.moderatorApplicationsEnabled !== false,
      planCloseAutoReturnEnabled: cfg.planCloseAutoReturnEnabled !== false,
      minDeposit: Number(cfg.minDeposit) || 100,
      minWithdraw: Number(cfg.minWithdraw) || 10,
      closedDaysEnabled: cfg.closedDaysEnabled !== false,
      closedDaysOfWeek: Array.isArray(cfg.closedDaysOfWeek) ? cfg.closedDaysOfWeek : [0, 6],
      closedDaysBlockIncome: cfg.closedDaysBlockIncome !== false,
      closedDaysBlockWithdraw: cfg.closedDaysBlockWithdraw !== false,
      closedDaysForceNow: Boolean(cfg.closedDaysForceNow),
      closedDaysMessage: cfg.closedDaysMessage || ''
    }),
    []
  );

  const openServerUnlockForAction = React.useCallback(
    (
      action:
        | { type: 'approve'; reqId: string }
        | { type: 'reject'; reqId: string }
        | { type: 'save_cms'; nextCfg?: SiteConfig }
        | { type: 'save_controls'; nextCfg?: SiteConfig }
        | null = null,
      claimedHint?: boolean
    ) => {
      pendingAdminServerActionRef.current = action;
      if (typeof claimedHint === 'boolean') {
        setServerStatusInfo((prev) => ({ ...prev, checked: true, reachable: true, claimed: claimedHint }));
      }
      setInlineUnlockError('');
      setShowInlineServerUnlockModal(true);
    },
    []
  );

  const handleSaveSiteControls = React.useCallback(
    async (nextCfg?: SiteConfig, silent = false, tokenOverride?: string) => {
      let activeToken = tokenOverride || merchantAdminToken;
      const st = await fetchMerchantAdminStatus(activeToken);
      if (!st) {
        if (!silent) {
          const errInfo = getLastMerchantAdminStatusError();
          showToast(
            typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
              ? 'Offline Preview Link: Open the live server Admin URL to push controls to Cloud SQL.'
              : errInfo?.error && (!errInfo.isHtml || errInfo.code === 'CF_RATE_LIMITED')
              ? errInfo.error
              : `Backend API is unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}. Check Cloudflare D1 binding "DB" (rgffarm-db).`
          );
        }
        return;
      }
      if (!activeToken && st.authenticated) {
        activeToken = 'cookie-session';
        setMerchantAdminToken('cookie-session');
      }
      if (!activeToken || !st.authenticated) {
        if (!silent) {
          openServerUnlockForAction({ type: 'save_controls', nextCfg }, Boolean(st.claimed));
        }
        return;
      }
      setSiteControlsSaving(true);
      try {
        const controlsPayload = buildPublicControlsPayload(nextCfg || siteConfig);
        const res = await saveAdminSiteControls(activeToken, controlsPayload);
        if (res.ok) {
          setSiteControlsSyncedAt(
            new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          );
          if (!silent) showToast('Feature controls saved & synced live to all user phones!');
        } else {
          if (res.isRateLimited || !res.status) {
            enqueueSyncAction(
              'admin_site_controls',
              'global',
              controlsPayload as unknown as Record<string, unknown>,
              res.error || 'Feature controls queued for auto-sync.'
            );
          }
          if (!silent) {
            showToast(
              res.isRateLimited
                ? 'Saved locally & queued — will sync automatically once D1 limit resets.'
                : res.error || 'Could not sync feature controls right now.'
            );
          }
        }
      } finally {
        setSiteControlsSaving(false);
      }
    },
    [buildPublicControlsPayload, merchantAdminToken, openServerUnlockForAction, siteConfig]
  );

  const handleFlushSyncQueue = React.useCallback(
    async (force = false) => {
      const result = await flushSyncQueue(
        {
          user_sync: async (payload) => {
            if (!getStoredUserSessionToken()) return { ok: false, error: 'Sign in to sync profile.' };
            const r = await syncUserProfileToServerDetailed(payload as Partial<ManagedUser>);
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400 || r.status === 403,
              error: r.error
            };
          },
          user_support_msg: async (payload) => {
            if (!getStoredUserSessionToken()) return { ok: false, error: 'Sign in to send message.' };
            const r = await sendUserSupportMessageToServerDetailed({
              id: String(payload.id || `msg-${Date.now()}`),
              text: String(payload.text || ''),
              timestamp: String(payload.timestamp || '')
            });
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400,
              error: r.error
            };
          },
          admin_site_controls: async (payload) => {
            if (!merchantAdminToken) return { ok: false, error: 'Unlock Admin to sync controls.' };
            const r = await saveAdminSiteControls(
              merchantAdminToken,
              payload as Partial<PublicSiteControlsPayload>
            );
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400,
              error: r.error
            };
          },
          admin_app_content: async (payload) => {
            if (!merchantAdminToken) return { ok: false, error: 'Unlock Admin to sync CMS.' };
            const r = await saveAdminAppContent(merchantAdminToken, payload);
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400,
              error: r.error
            };
          },
          admin_support_msg: async (payload) => {
            if (!merchantAdminToken) return { ok: false, error: 'Unlock Admin to send reply.' };
            const r = await sendAdminSupportMessageToServerDetailed(merchantAdminToken, {
              id: String(payload.id || `msg-${Date.now()}`),
              userId: String(payload.userId || ''),
              text: String(payload.text || ''),
              timestamp: String(payload.timestamp || ''),
              isChatInvite: Boolean(payload.isChatInvite)
            });
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400,
              error: r.error
            };
          },
          admin_user_patch: async (payload) => {
            if (!merchantAdminToken) return { ok: false, error: 'Unlock Admin to sync user edit.' };
            const targetId = String(payload.userId || '');
            if (!targetId) return { ok: true };
            const { userId: _uid, ...rest } = payload;
            const r = await patchAdminUserOnServer(
              merchantAdminToken,
              targetId,
              rest as Partial<ManagedUser>
            );
            return {
              ok: r.ok,
              rateLimited: r.isRateLimited,
              permanentError: r.status === 400 || r.status === 404,
              error: r.error
            };
          }
        },
        { force }
      );
      if (force) {
        if (result.synced > 0) {
          showToast(`Synced ${result.synced} queued update(s) back to Cloudflare D1!`);
        } else if (result.skippedRateLimit) {
          showToast('Cloudflare D1 rate limit is still active. Updates remain safely queued.');
        } else if (result.remaining === 0) {
          showToast('All updates are already synced with Cloudflare D1.');
        }
      }
    },
    [merchantAdminToken]
  );

  // Auto-flush queued non-monetary updates when browser comes back online or Admin connects
  useEffect(() => {
    const onOnline = () => {
      void handleFlushSyncQueue(false);
    };
    window.addEventListener('online', onOnline);
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void handleFlushSyncQueue(false);
      }
    }, 60_000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(id);
    };
  }, [handleFlushSyncQueue]);

  // Extract safe public CMS branding/settings (never includes adminEmail or adminPasscode)
  const buildPublicCmsPayload = React.useCallback((cfg: SiteConfig): Record<string, unknown> => {
    const { adminEmail: _ae, adminPasscode: _ap, ...rest } = cfg;
    return rest as Record<string, unknown>;
  }, []);

  const handleSaveCmsContent = React.useCallback(
    async (nextCfg?: SiteConfig, silent = false, tokenOverride?: string): Promise<boolean> => {
      let activeToken = tokenOverride || merchantAdminToken;
      const st = await fetchMerchantAdminStatus(activeToken);
      if (!st) {
        if (!silent) {
          const errInfo = getLastMerchantAdminStatusError();
          showToast(
            typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
              ? 'Offline Preview Link: Open the live server Admin URL so WhatsApp & CMS links save to Cloud SQL.'
              : errInfo?.error && (!errInfo.isHtml || errInfo.code === 'CF_RATE_LIMITED')
              ? errInfo.error
              : `Backend API is unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}. Check Cloudflare D1 binding "DB" (rgffarm-db).`
          );
        }
        return false;
      }
      if (!activeToken && st.authenticated) {
        activeToken = 'cookie-session';
        setMerchantAdminToken('cookie-session');
      }
      if (!activeToken || !st.authenticated) {
        if (!silent) {
          openServerUnlockForAction({ type: 'save_cms', nextCfg }, Boolean(st.claimed));
        }
        return false;
      }
      setCmsSaving(true);
      try {
        const cfgToSave = nextCfg || siteConfig;
        const appContentPayload = {
          gateways: gateways as unknown as Record<string, unknown>[],
          tiers: tiers as unknown as Record<string, unknown>[],
          ranchTasks: ranchTasks as unknown as Record<string, unknown>[],
          cashCodes: cashCodes as unknown as Record<string, unknown>[],
          moderatorApplications: moderatorApplications as unknown as Record<string, unknown>[],
          managementRanks: managementRanks as unknown as Record<string, unknown>[],
          planUpgradeReturns: planUpgradeReturns as unknown as Record<string, unknown>[],
          publicCms: buildPublicCmsPayload(cfgToSave)
        };
        const res = await saveAdminAppContent(activeToken, appContentPayload);
        if (res.ok) {
          adminContentHydratedRef.current = true;
          setCmsSyncedAt(
            new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          );
          if (!silent) {
            showToast('Community links & CMS settings saved permanently to Cloudflare D1!');
          }
          return true;
        }
        if (res.isRateLimited || !res.status) {
          enqueueSyncAction(
            'admin_app_content',
            'global',
            appContentPayload as unknown as Record<string, unknown>,
            res.error || 'CMS update queued for auto-sync.'
          );
        }
        if (!silent) {
          showToast(
            res.isRateLimited
              ? 'Saved locally & queued — will sync automatically once D1 limit resets.'
              : res.error || 'Could not save CMS settings right now.'
          );
        }
        return false;
      } finally {
        setCmsSaving(false);
      }
    },
    [
      buildPublicCmsPayload,
      cashCodes,
      gateways,
      managementRanks,
      merchantAdminToken,
      moderatorApplications,
      openServerUnlockForAction,
      planUpgradeReturns,
      ranchTasks,
      siteConfig,
      tiers
    ]
  );

  // Pull unified public feed (controls + plans + gateways/QR + tasks + ranks + CMS) in 1 cached request
  useEffect(() => {
    if (adminOpen) return;
    let cancelled = false;
    const pullFeed = async () => {
      const feed = await fetchPublicFeed();
      if (cancelled) return;
      if (feed.ok && feed.controls) {
        const c = feed.controls;
        setSiteConfig((prev) => ({
          ...prev,
          maintenanceMode: c.maintenanceMode,
          maintenanceMessage: c.maintenanceMessage || prev.maintenanceMessage,
          showEntryNotices: c.showEntryNotices,
          requirePlanForTasks: c.requirePlanForTasks,
          requireDepositApproval: c.requireDepositApproval,
          allowWithdrawals: c.allowWithdrawals,
          allowRegistrations: c.allowRegistrations,
          allowDeposits: c.allowDeposits,
          liveChatEnabled: c.liveChatEnabled,
          cashCodesEnabled: c.cashCodesEnabled,
          allowCheckIn: c.allowCheckIn,
          allowBankBinding: c.allowBankBinding,
          dailySpinEnabled: c.dailySpinEnabled,
          moderatorApplicationsEnabled: c.moderatorApplicationsEnabled,
          planCloseAutoReturnEnabled: c.planCloseAutoReturnEnabled,
          minDeposit: c.minDeposit,
          minWithdraw: c.minWithdraw,
          closedDaysEnabled: c.closedDaysEnabled,
          closedDaysOfWeek: c.closedDaysOfWeek,
          closedDaysBlockIncome: c.closedDaysBlockIncome,
          closedDaysBlockWithdraw: c.closedDaysBlockWithdraw,
          closedDaysForceNow: c.closedDaysForceNow,
          closedDaysMessage: c.closedDaysMessage || prev.closedDaysMessage
        }));
      }
      if (feed.ok && feed.content) {
        const c = feed.content;
        if (Array.isArray(c.gateways) && c.gateways.length > 0) {
          setGateways(c.gateways as unknown as PaymentGateway[]);
        }
        if (Array.isArray(c.tiers) && c.tiers.length > 0) {
          setTiers(c.tiers as unknown as InvestmentTier[]);
        }
        if (Array.isArray(c.ranchTasks) && c.ranchTasks.length > 0) {
          setRanchTasks(c.ranchTasks as unknown as RanchTaskItem[]);
        }
        if (Array.isArray(c.managementRanks) && c.managementRanks.length > 0) {
          setManagementRanks(c.managementRanks as unknown as ManagementRankRule[]);
        }
        if (c.publicCms && typeof c.publicCms === 'object') {
          setSiteConfig((prev) => ({
            ...prev,
            ...(c.publicCms as Partial<SiteConfig>),
            adminEmail: prev.adminEmail,
            adminPasscode: prev.adminPasscode
          }));
        }
      }
    };
    void pullFeed();
    let lastContentFocusMs = Date.now();
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        lastContentFocusMs = Date.now();
        void pullFeed();
      }
    }, 300_000);
    const onFocus = () => {
      if (Date.now() - lastContentFocusMs < 60_000) return;
      if (typeof document === 'undefined' || !document.hidden) {
        lastContentFocusMs = Date.now();
        void pullFeed();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [adminOpen]);

  // Admin: hydrate full A-to-Z app content from server on unlock, then auto-save any edit
  const adminContentHydratedRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (!merchantAdminToken) {
      adminContentHydratedRef.current = false;
      return;
    }
    if (!adminOpen) return;
    let cancelled = false;
    const hydrateContent = async () => {
      const res = await fetchAdminAppContent(merchantAdminToken);
      if (cancelled) return;
      if (res.ok && res.content) {
        const c = res.content;
        if (Array.isArray(c.gateways) && c.gateways.length > 0) {
          setGateways(c.gateways as unknown as PaymentGateway[]);
        }
        if (Array.isArray(c.tiers) && c.tiers.length > 0) {
          setTiers(c.tiers as unknown as InvestmentTier[]);
        }
        if (Array.isArray(c.ranchTasks) && c.ranchTasks.length > 0) {
          setRanchTasks(c.ranchTasks as unknown as RanchTaskItem[]);
        }
        if (Array.isArray(c.cashCodes)) {
          setCashCodes(c.cashCodes as unknown as CashCodeItem[]);
        }
        if (Array.isArray(c.moderatorApplications)) {
          setModeratorApplications(c.moderatorApplications as unknown as ModeratorApplication[]);
        }
        if (Array.isArray(c.managementRanks) && c.managementRanks.length > 0) {
          setManagementRanks(c.managementRanks as unknown as ManagementRankRule[]);
        }
        if (Array.isArray(c.planUpgradeReturns)) {
          setPlanUpgradeReturns(c.planUpgradeReturns as unknown as PlanUpgradeReturnRecord[]);
        }
        if (c.publicCms && typeof c.publicCms === 'object') {
          setSiteConfig((prev) => ({
            ...prev,
            ...(c.publicCms as Partial<SiteConfig>),
            adminEmail: prev.adminEmail,
            adminPasscode: prev.adminPasscode
          }));
        }
        adminContentHydratedRef.current = true;
      } else if (res.ok && res.content === null) {
        // First time ever: seed server app-content.json with current Admin state
        await saveAdminAppContent(merchantAdminToken, {
          gateways: gateways as unknown as Record<string, unknown>[],
          tiers: tiers as unknown as Record<string, unknown>[],
          ranchTasks: ranchTasks as unknown as Record<string, unknown>[],
          cashCodes: cashCodes as unknown as Record<string, unknown>[],
          moderatorApplications: moderatorApplications as unknown as Record<string, unknown>[],
          managementRanks: managementRanks as unknown as Record<string, unknown>[],
          planUpgradeReturns: planUpgradeReturns as unknown as Record<string, unknown>[],
          publicCms: buildPublicCmsPayload(siteConfig)
        });
        adminContentHydratedRef.current = true;
      }
    };
    void hydrateContent();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminOpen, merchantAdminToken]);

  useEffect(() => {
    if (!adminOpen || !merchantAdminToken || !adminContentHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveAdminAppContent(merchantAdminToken, {
        gateways: gateways as unknown as Record<string, unknown>[],
        tiers: tiers as unknown as Record<string, unknown>[],
        ranchTasks: ranchTasks as unknown as Record<string, unknown>[],
        cashCodes: cashCodes as unknown as Record<string, unknown>[],
        moderatorApplications: moderatorApplications as unknown as Record<string, unknown>[],
        managementRanks: managementRanks as unknown as Record<string, unknown>[],
        planUpgradeReturns: planUpgradeReturns as unknown as Record<string, unknown>[],
        publicCms: buildPublicCmsPayload(siteConfig)
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    adminOpen,
    merchantAdminToken,
    gateways,
    tiers,
    ranchTasks,
    cashCodes,
    moderatorApplications,
    managementRanks,
    planUpgradeReturns,
    siteConfig,
    buildPublicCmsPayload
  ]);

  useEffect(() => {
    if (!adminOpen || !merchantAdminToken || !adminContentHydratedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveAdminSiteControls(
        merchantAdminToken,
        buildPublicControlsPayload(siteConfig)
      ).then((res) => {
        if (res.ok) {
          setSiteControlsSyncedAt(
            new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          );
        }
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [adminOpen, merchantAdminToken, siteConfig, buildPublicControlsPayload]);

  // Silently migrate ANY legacy phone-stored accounts & pending requests the moment a user
  // opens the site — even if they are currently on the login screen (cookie-free, add-only).
  const legacyPhoneBatchMigratedRef = React.useRef<boolean>(false);
  const legacyMigrationPromiseRef = React.useRef<Promise<unknown> | null>(null);
  useEffect(() => {
    if (adminOpen || legacyPhoneBatchMigratedRef.current) return;
    const realLocalUsers = managedUsers
      .filter(
        (u) =>
          u &&
          typeof u.id === 'string' &&
          u.id.trim() &&
          !(
            u.id === 'RGF-5647' &&
            u.fullName === 'Royal Member' &&
            !u.email &&
            (!u.phone || u.phone === '+60') &&
            (!u.boundAccounts || u.boundAccounts.length === 0)
          )
      )
      .map((u) => {
        // Ensure currently active member carries their latest local balance/plan in the read-only snapshot
        if (isAuthenticated && !activeUserDeleted && u.id === userProfile.memberId) {
          return {
            ...u,
            fullName: userProfile.fullName || u.fullName,
            email: userProfile.email || u.email,
            phone: userProfile.phone || u.phone,
            walletBalance: Math.max(u.walletBalance || 0, walletBalance || 0),
            totalEarnings: Math.max(u.totalEarnings || 0, totalEarnings || 0),
            activePlanId: activePlanId || u.activePlanId || null,
            boundAccounts:
              userProfile.boundAccounts && userProfile.boundAccounts.length > 0
                ? userProfile.boundAccounts
                : u.boundAccounts
          };
        }
        return u;
      });
    const pendingLocalRequests = requests.filter((r) => r && r.status === 'pending');

    if (realLocalUsers.length === 0 && pendingLocalRequests.length === 0) return;
    legacyPhoneBatchMigratedRef.current = true;

    legacyMigrationPromiseRef.current = migrateLegacyPhoneDataToServer(
      realLocalUsers,
      pendingLocalRequests
    ).then((res) => {
      if (res.ok && Array.isArray(res.userIds) && res.userIds.length > 0) {
        setServerUserIds((prev) => Array.from(new Set([...res.userIds!, ...prev])));
      }
    });
  }, [
    adminOpen,
    managedUsers,
    requests,
    isAuthenticated,
    activeUserDeleted,
    userProfile.memberId,
    userProfile.fullName,
    userProfile.email,
    userProfile.phone,
    userProfile.boundAccounts,
    walletBalance,
    totalEarnings,
    activePlanId
  ]);

  // Silently obtain a server session for already-logged-in legacy browser users (who lack a token)
  // so their profile edits & pending requests immediately sync to the live Admin DB.
  const legacySelfSyncedRef = React.useRef<string>('');
  useEffect(() => {
    if (!isAuthenticated || activeUserDeleted || adminOpen || !userProfile.memberId) return;
    if (getStoredUserSessionToken()) return;
    if (legacySelfSyncedRef.current === userProfile.memberId) return;
    legacySelfSyncedRef.current = userProfile.memberId;

    const existingLocal = managedUsers.find((u) => u.id === userProfile.memberId);
    const password =
      userProfile.loginPassword && userProfile.loginPassword.length >= 4
        ? userProfile.loginPassword
        : existingLocal?.loginPassword && existingLocal.loginPassword.length >= 4
        ? existingLocal.loginPassword
        : '123456';

    const syncSafeFieldsAndRequests = () => {
      void syncUserProfileToServer({
        fullName: userProfile.fullName,
        email: userProfile.email,
        phone: userProfile.phone,
        fundPassword: userProfile.fundPassword,
        avatarLogo: userProfile.avatarLogo,
        boundAccounts: userProfile.boundAccounts,
        realName: userProfile.realName,
        realNameVerified: userProfile.realNameVerified,
        freeTaskUsed
      });
      const ownPending = requests.filter(
        (r) => r && r.userId === userProfile.memberId && r.status === 'pending'
      );
      for (const reqItem of ownPending.slice(0, 15)) {
        void saveRequestToServer(reqItem);
      }
    };

    const runUpgrade = async () => {
      if (legacyMigrationPromiseRef.current) {
        await legacyMigrationPromiseRef.current.catch(() => undefined);
      }
      const res = await registerUserOnServer({
        id: userProfile.memberId,
        fullName: userProfile.fullName || existingLocal?.fullName || 'Member',
        phone: userProfile.phone || existingLocal?.phone || '+60',
        email: userProfile.email || existingLocal?.email || '',
        password,
        fundPassword: userProfile.fundPassword || existingLocal?.fundPassword || '',
        referralCode: existingLocal?.referralCode || '',
        avatarLogo: userProfile.avatarLogo || existingLocal?.avatarLogo || LOGOS.darkGreenGold,
        createdAt:
          existingLocal?.createdAt ||
          new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      });
      if (res.ok) {
        setServerUserIds((prev) =>
          prev.includes(userProfile.memberId) ? prev : [userProfile.memberId, ...prev]
        );
        syncSafeFieldsAndRequests();
        setUserSessionRefreshTick((v) => v + 1);
      } else if (res.status === 409) {
        const loginCandidates = Array.from(
          new Set(
            [
              userProfile.memberId,
              userProfile.phone && userProfile.phone.replace(/[^0-9]/g, '').length >= 6
                ? userProfile.phone
                : '',
              userProfile.email
            ]
              .map((v) => String(v || '').trim())
              .filter(Boolean)
          )
        );
        for (const identifier of loginCandidates) {
          const loginRes = await loginUserOnServer(identifier, password);
          if (loginRes.ok && loginRes.user) {
            const canonicalId = loginRes.user.id || userProfile.memberId;
            setServerUserIds((prev) =>
              prev.includes(canonicalId) ? prev : [canonicalId, ...prev]
            );
            if (canonicalId !== userProfile.memberId) {
              setUserProfile((prev) => ({ ...prev, memberId: canonicalId }));
            }
            syncSafeFieldsAndRequests();
            setUserSessionRefreshTick((v) => v + 1);
            break;
          }
        }
      }
    };

    void runUpgrade();
  }, [
    isAuthenticated,
    activeUserDeleted,
    adminOpen,
    userProfile.memberId,
    userProfile.fullName,
    userProfile.phone,
    userProfile.email,
    userProfile.loginPassword,
    userProfile.fundPassword,
    userProfile.avatarLogo,
    userProfile.boundAccounts,
    userProfile.realName,
    userProfile.realNameVerified,
    freeTaskUsed,
    managedUsers,
    requests,
    userSessionRefreshTick
  ]);

  const mergeServerAndLocalUsers = React.useCallback(
    (serverUsers: ManagedUser[], localUsers: ManagedUser[]): ManagedUser[] => {
      const merged = new Map<string, ManagedUser>();
      for (const local of localUsers) {
        if (local?.id) merged.set(local.id, local);
      }
      for (const srv of serverUsers) {
        const existingLocal = merged.get(srv.id);
        merged.set(srv.id, {
          ...existingLocal,
          ...srv,
          boundAccounts:
            Array.isArray(srv.boundAccounts) && srv.boundAccounts.length > 0
              ? srv.boundAccounts
              : existingLocal?.boundAccounts || [],
          paidSpinPlanIdsClaimed:
            Array.isArray(srv.paidSpinPlanIdsClaimed) && srv.paidSpinPlanIdsClaimed.length > 0
              ? srv.paidSpinPlanIdsClaimed
              : existingLocal?.paidSpinPlanIdsClaimed || []
        });
      }
      return Array.from(merged.values());
    },
    []
  );

  const mergeServerAndLocalRequests = React.useCallback(
    (
      serverReqs: DepositWithdrawRequest[],
      localReqs: DepositWithdrawRequest[]
    ): DepositWithdrawRequest[] => {
      const merged = new Map<string, DepositWithdrawRequest>();
      for (const r of localReqs) {
        if (r?.id) merged.set(r.id, r);
      }
      for (const srv of serverReqs) {
        const existing = merged.get(srv.id);
        merged.set(srv.id, {
          ...existing,
          ...srv,
          receiptImage: srv.receiptImage || existing?.receiptImage
        });
      }
      return Array.from(merged.values());
    },
    []
  );

  // Prevent background polling from overwriting in-flight balance/plan mutations
  const mutationInFlightUntilRef = React.useRef<number>(0);

  const mergeServerRequestsIntoTransactions = React.useCallback(
    (srvReqs: DepositWithdrawRequest[], existingTxs: WalletTransaction[]): WalletTransaction[] => {
      const next = [...existingTxs];
      const indexById = new Map<string, number>();
      next.forEach((tx, idx) => indexById.set(tx.id, idx));
      for (const sr of srvReqs) {
        const mappedStatus: 'Approved' | 'Rejected' | 'Pending' =
          sr.status === 'approved' ? 'Approved' : sr.status === 'rejected' ? 'Rejected' : 'Pending';
        const mappedType: WalletTransaction['type'] = sr.type === 'withdraw' ? 'Withdraw' : 'Recharge';
        const existingIdx = indexById.get(sr.id);
        if (existingIdx !== undefined) {
          if (next[existingIdx].status !== mappedStatus) {
            next[existingIdx] = { ...next[existingIdx], status: mappedStatus };
          }
        } else {
          next.push({
            id: sr.id,
            type: mappedType,
            amount: Number(sr.amount) || 0,
            method: sr.method || (sr.type === 'withdraw' ? 'Withdrawal' : 'Deposit'),
            date: sr.date || 'Recent',
            status: mappedStatus,
            reference: sr.reference
          });
          indexById.set(sr.id, next.length - 1);
        }
      }
      return next;
    },
    []
  );

  // Live authoritative sync of signed-in member's balance, plan, status & approved/rejected requests
  const knownReqStatusRef = React.useRef<Map<string, string>>(new Map());
  useEffect(() => {
    if (!isAuthenticated || activeUserDeleted || adminOpen) return;
    let cancelled = false;

    const pullMyAccount = async () => {
      const res = await fetchMyServerAccount();
      if (cancelled) return;
      if (res.status === 401 || res.status === 404) {
        setStoredUserSessionToken(null);
        legacySelfSyncedRef.current = '';
        setUserSessionRefreshTick((v) => v + 1);
        return;
      }
      if (!res.ok || !res.user) return;
      const srv = res.user;
      if (
        srv.id &&
        userProfile.memberId &&
        srv.id.toLowerCase() !== userProfile.memberId.toLowerCase()
      ) {
        setStoredUserSessionToken(null);
        legacySelfSyncedRef.current = '';
        setUserSessionRefreshTick((v) => v + 1);
        return;
      }

      if (srv.status === 'banned') {
        setManagedUsers((prev) => mergeServerAndLocalUsers([srv], prev));
        setIsAuthenticated(false);
        setStoredUserSessionToken(null);
        showToast(srv.banReason || 'Your account has been restricted by Admin.');
        return;
      }

      setManagedUsers((prev) => mergeServerAndLocalUsers([srv], prev));

      if (
        srv.realName !== undefined ||
        srv.realNameVerified !== undefined ||
        (Array.isArray(srv.boundAccounts) && srv.boundAccounts.length > 0)
      ) {
        setUserProfile((prev) => ({
          ...prev,
          realName: srv.realName ?? prev.realName,
          realNameVerified:
            typeof srv.realNameVerified === 'boolean'
              ? srv.realNameVerified
              : prev.realNameVerified,
          boundAccounts:
            Array.isArray(srv.boundAccounts) && srv.boundAccounts.length > 0
              ? srv.boundAccounts
              : prev.boundAccounts
        }));
      }

      const srvReqs = res.requests || [];
      let hasNewlyResolvedRequest = false;
      if (srvReqs.length > 0) {
        setRequests((prev) => mergeServerAndLocalRequests(srvReqs, prev));
        const statusMap = new Map<string, string>();
        let toastedApproval = false;
        for (const sr of srvReqs) {
          statusMap.set(sr.id, sr.status);
          const prevStatus = knownReqStatusRef.current.get(sr.id);
          if (prevStatus === 'pending' && sr.status !== 'pending') {
            hasNewlyResolvedRequest = true;
          }
          if (prevStatus === 'pending' && sr.status === 'approved' && !toastedApproval) {
            toastedApproval = true;
            showToast(
              sr.type === 'deposit'
                ? `Deposit RM ${Number(sr.amount).toFixed(2)} approved & added to wallet!`
                : `Withdrawal RM ${Number(sr.amount).toFixed(2)} approved!`
            );
          } else if (prevStatus === 'pending' && sr.status === 'rejected' && !toastedApproval) {
            toastedApproval = true;
            showToast(
              sr.type === 'withdraw'
                ? `Withdrawal RM ${Number(sr.amount).toFixed(2)} rejected & refunded.`
                : `Deposit RM ${Number(sr.amount).toFixed(2)} was rejected.`
            );
          }
        }
        knownReqStatusRef.current = statusMap;
        setTransactions((prev) => mergeServerRequestsIntoTransactions(srvReqs, prev));
      }

      const skipNumericOverwrite =
        !hasNewlyResolvedRequest && Date.now() < mutationInFlightUntilRef.current;
      if (!skipNumericOverwrite) {
        if (typeof srv.walletBalance === 'number' && Number.isFinite(srv.walletBalance)) {
          setWalletBalance((prev) => {
            if (Math.abs(srv.walletBalance - prev) > 0.005) {
              if (srv.walletBalance > 0 || srv.activePlanId !== null) setHasDeposited(true);
              return srv.walletBalance;
            }
            return prev;
          });
        }
        if (typeof srv.totalEarnings === 'number' && Number.isFinite(srv.totalEarnings)) {
          setTotalEarnings((prev) =>
            Math.abs(srv.totalEarnings - prev) > 0.005 ? srv.totalEarnings : prev
          );
        }
        if (srv.activePlanId !== undefined) {
          setActivePlanId((prev) => (prev !== srv.activePlanId ? srv.activePlanId : prev));
          if (srv.activePlanId !== null || srv.walletBalance > 0) setHasDeposited(true);
        }
        if (typeof srv.spinCredits === 'number' && Number.isFinite(srv.spinCredits)) {
          setSpinCredits((prev) => (prev !== srv.spinCredits ? srv.spinCredits! : prev));
        }
        if (Array.isArray(srv.paidSpinPlanIdsClaimed) && srv.paidSpinPlanIdsClaimed.length > 0) {
          setPaidSpinPlanIdsClaimed(srv.paidSpinPlanIdsClaimed);
        }
        if (typeof srv.freeTaskUsed === 'boolean') {
          freeTaskLockedRef.current = srv.freeTaskUsed;
          setFreeTaskUsed(srv.freeTaskUsed);
        }
        if (res.dailyProgress && res.dailyProgress.dateKey === getTodayDateKey()) {
          setTodayTaskIncome((prev) =>
            Math.abs(res.dailyProgress!.earned - prev) > 0.005
              ? res.dailyProgress!.earned
              : prev
          );
          setFeedingRoundsDone((prev) =>
            res.dailyProgress!.roundsDone !== prev ? res.dailyProgress!.roundsDone : prev
          );
        }
      }
    };

    void pullMyAccount();
    let lastAccountFocusMs = Date.now();
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        lastAccountFocusMs = Date.now();
        void pullMyAccount();
      }
    }, 90_000);
    const onFocus = () => {
      if (Date.now() - lastAccountFocusMs < 20_000) return;
      if (typeof document === 'undefined' || !document.hidden) {
        lastAccountFocusMs = Date.now();
        void pullMyAccount();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [
    isAuthenticated,
    activeUserDeleted,
    adminOpen,
    userProfile.memberId,
    userSessionRefreshTick,
    mergeServerAndLocalRequests,
    mergeServerAndLocalUsers,
    mergeServerRequestsIntoTransactions
  ]);

  const handleRefreshServerUsers = React.useCallback(
    async (silent = false) => {
      if (!merchantAdminToken) return;
      setServerSyncing(true);
      setServerSyncError('');
      try {
        const res = await fetchAdminUsersFromServer(merchantAdminToken);
        if (!res.ok) {
          if (res.status === 401) {
            try {
              sessionStorage.removeItem(ADMIN_SERVER_TOKEN_KEY);
            } catch {
              // ignore
            }
            setMerchantAdminToken(null);
            safeStorageRemove(ADMIN_UI_OPEN_KEY);
            setAdminOpen(false);
            setShowAdminLoginModal(true);
            setServerSyncError('Admin session expired. Please sign in again.');
            if (!silent) showToast('Admin session expired. Please sign in again.');
            return;
          }
          setServerSyncError(res.error || 'Could not load server users.');
          if (!silent) showToast(res.error || 'Could not load live users right now.');
          return;
        }
        const srvUsers = res.users || [];
        const srvReqs = res.requests || [];
        setServerUserIds(srvUsers.map((u) => u.id));
        for (const u of srvUsers) {
          if (u?.id) knownServerUserIdsRef.current.add(u.id);
        }
        serverReqIdsRef.current = srvReqs.map((r) => r.id);
        for (const r of srvReqs) {
          if (r?.id) knownServerReqIdsRef.current.add(r.id);
        }
        serverInitialLoadedRef.current = true;
        setServerUserCount(res.summary?.total ?? srvUsers.length);
        setManagedUsers((prev) => mergeServerAndLocalUsers(srvUsers, prev));
        if (srvReqs.length > 0) {
          setRequests((prev) => mergeServerAndLocalRequests(srvReqs, prev));
        }
        if (adminContentHydratedRef.current) {
          const contentRes = await fetchAdminAppContent(merchantAdminToken);
          if (contentRes.ok && contentRes.content) {
            const srvModApps = Array.isArray(contentRes.content.moderatorApplications)
              ? (contentRes.content.moderatorApplications as unknown as ModeratorApplication[])
              : [];
            if (srvModApps.length > 0) {
              setModeratorApplications((prev) => {
                const map = new Map<string, ModeratorApplication>();
                for (const item of srvModApps) {
                  if (item?.id) map.set(item.id, item);
                }
                for (const localItem of prev) {
                  if (!localItem?.id) continue;
                  const fromSrv = map.get(localItem.id);
                  if (!fromSrv) {
                    map.set(localItem.id, localItem);
                  } else if (localItem.status !== 'pending' && fromSrv.status === 'pending') {
                    map.set(localItem.id, localItem);
                  }
                }
                return Array.from(map.values());
              });
            }
            const srvCodes = Array.isArray(contentRes.content.cashCodes)
              ? (contentRes.content.cashCodes as unknown as CashCodeItem[])
              : [];
            if (srvCodes.length > 0) {
              setCashCodes((prev) => {
                const srvById = new Map<string, CashCodeItem>();
                for (const sc of srvCodes) {
                  if (sc?.id) srvById.set(sc.id, sc);
                }
                return prev.map((localCode) => {
                  const srvCode = srvById.get(localCode.id);
                  if (!srvCode) return localCode;
                  const localRedeemed = Array.isArray(localCode.redeemedByUserIds)
                    ? localCode.redeemedByUserIds
                    : [];
                  const srvRedeemed = Array.isArray(srvCode.redeemedByUserIds)
                    ? srvCode.redeemedByUserIds
                    : [];
                  const combinedRedeemed = Array.from(new Set([...localRedeemed, ...srvRedeemed]));
                  const nextUsed = Math.max(
                    Number(localCode.usedCount) || 0,
                    Number(srvCode.usedCount) || 0,
                    combinedRedeemed.length
                  );
                  if (
                    nextUsed === localCode.usedCount &&
                    combinedRedeemed.length === localRedeemed.length
                  ) {
                    return localCode;
                  }
                  return {
                    ...localCode,
                    usedCount: nextUsed,
                    redeemedByUserIds: combinedRedeemed
                  };
                });
              });
            }
          }
        }
        const stamp = new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });
        setLastServerSyncAt(stamp);
        if (!silent) {
          showToast(`Synced ${srvUsers.length} registered user(s) from Cloud SQL!`);
        }
      } finally {
        setServerSyncing(false);
      }
    },
    [merchantAdminToken, mergeServerAndLocalRequests, mergeServerAndLocalUsers]
  );

  const handleRescueLocalUsers = React.useCallback(async () => {
    if (!merchantAdminToken) {
      showToast('Unlock Server Admin passcode first inside Cloud & Server Sync.');
      return;
    }
    setServerSyncing(true);
    try {
      const res = await importAdminUsersToServer(
        merchantAdminToken,
        managedUsers,
        requests,
        supportMessages
      );
      if (!res.ok) {
        showToast(res.error || 'Failed to save users to Cloud SQL.');
        return;
      }
      for (const u of managedUsers) {
        if (u?.id) {
          autoPushedUserIdsRef.current.add(u.id);
          knownServerUserIdsRef.current.add(u.id);
        }
      }
      for (const r of requests) {
        if (r?.id) {
          autoPushedReqIdsRef.current.add(r.id);
          knownServerReqIdsRef.current.add(r.id);
        }
      }
      for (const m of supportMessages) {
        if (m?.id) autoPushedMsgIdsRef.current.add(m.id);
      }
      await handleRefreshServerUsers(true);
      showToast(
        `Saved permanently to Cloud SQL! +${res.imported ?? 0} user(s), +${
          res.requestsImported ?? 0
        } request(s), +${res.messagesImported ?? 0} chat(s). Total on server: ${
          res.totalUsers ?? managedUsers.length
        }.`
      );
    } finally {
      setServerSyncing(false);
    }
  }, [handleRefreshServerUsers, managedUsers, merchantAdminToken, requests, supportMessages]);

  const mergeSupportMessages = React.useCallback(
    (local: SupportChatMessage[], incoming: SupportChatMessage[]): SupportChatMessage[] => {
      const map = new Map<string, SupportChatMessage>();
      for (const m of local) {
        if (m?.id) map.set(m.id, m);
      }
      for (const inc of incoming) {
        if (inc?.id) {
          const prev = map.get(inc.id);
          map.set(inc.id, {
            ...prev,
            ...inc,
            readByAdmin: Boolean(prev?.readByAdmin || inc.readByAdmin),
            readByUser: Boolean(prev?.readByUser || inc.readByUser)
          });
        }
      }
      return Array.from(map.values());
    },
    []
  );

  const handleRestoreCloudData = React.useCallback(
    async (
      members: ManagedUser[],
      cloudReqs: DepositWithdrawRequest[],
      cloudSupportMsgs?: SupportChatMessage[]
    ) => {
      setManagedUsers((prev) => mergeServerAndLocalUsers(members, prev));
      if (cloudReqs.length > 0) {
        setRequests((prev) => mergeServerAndLocalRequests(cloudReqs, prev));
      }
      if (Array.isArray(cloudSupportMsgs) && cloudSupportMsgs.length > 0) {
        setSupportMessages((prev) => mergeSupportMessages(prev, cloudSupportMsgs));
      }
      if (!merchantAdminToken) {
        showToast(
          `Loaded ${members.length} user(s) in THIS browser only. Unlock Server Admin below & tap "Save ALL Users to Cloud SQL" so every device sees them!`
        );
        return;
      }
      setServerSyncing(true);
      try {
        const res = await importAdminUsersToServer(
          merchantAdminToken,
          members,
          cloudReqs,
          cloudSupportMsgs || []
        );
        if (!res.ok) {
          setServerSyncError(res.error || 'Could not save restored Cloud users to Cloud SQL.');
          showToast(`Cloud SQL save failed: ${res.error || 'Please try again.'}`);
          return;
        }
        for (const u of members) {
          if (u?.id) {
            autoPushedUserIdsRef.current.add(u.id);
            knownServerUserIdsRef.current.add(u.id);
          }
        }
        for (const r of cloudReqs) {
          if (r?.id) {
            autoPushedReqIdsRef.current.add(r.id);
            knownServerReqIdsRef.current.add(r.id);
          }
        }
        for (const m of cloudSupportMsgs || []) {
          if (m?.id) autoPushedMsgIdsRef.current.add(m.id);
        }
        await handleRefreshServerUsers(true);
        showToast(
          `Saved permanently to Cloud SQL! ${res.totalUsers ?? members.length} total users, +${
            res.requestsImported ?? 0
          } req(s), +${res.messagesImported ?? 0} chat(s) — visible on ALL devices without Firebase!`
        );
      } finally {
        setServerSyncing(false);
      }
    },
    [
      handleRefreshServerUsers,
      merchantAdminToken,
      mergeServerAndLocalRequests,
      mergeServerAndLocalUsers,
      mergeSupportMessages
    ]
  );

  // Keep refs to latest browser users/requests/chats so Admin unlock auto-imports & stays synced
  const autoRescuedAdminRef = React.useRef<boolean>(false);
  const serverInitialLoadedRef = React.useRef<boolean>(false);
  const knownServerUserIdsRef = React.useRef<Set<string>>(new Set());
  const knownServerReqIdsRef = React.useRef<Set<string>>(new Set());
  const autoPushedUserIdsRef = React.useRef<Set<string>>(new Set());
  const autoPushedReqIdsRef = React.useRef<Set<string>>(new Set());
  const autoPushedMsgIdsRef = React.useRef<Set<string>>(new Set());
  const autoPushInFlightRef = React.useRef<boolean>(false);
  const autoPushCooldownUntilRef = React.useRef<number>(0);
  const autoPushFailCountRef = React.useRef<number>(0);
  const managedUsersLatestRef = React.useRef<ManagedUser[]>(managedUsers);
  const requestsLatestRef = React.useRef<DepositWithdrawRequest[]>(requests);
  const supportMessagesLatestRef = React.useRef<SupportChatMessage[]>(supportMessages);
  useEffect(() => {
    managedUsersLatestRef.current = managedUsers;
  }, [managedUsers]);
  useEffect(() => {
    requestsLatestRef.current = requests;
  }, [requests]);
  useEffect(() => {
    supportMessagesLatestRef.current = supportMessages;
  }, [supportMessages]);

  // Auto-rescue local/restored browser users on Server Admin unlock & auto-sync live server DB every 10s
  useEffect(() => {
    if (!merchantAdminToken) {
      autoRescuedAdminRef.current = false;
      serverInitialLoadedRef.current = false;
      return;
    }
    if (!adminOpen) return;

    const runInitialSync = async () => {
      if (!autoRescuedAdminRef.current) {
        autoRescuedAdminRef.current = true;
        const localUsers = managedUsersLatestRef.current;
        const localReqs = requestsLatestRef.current;
        const localMsgs = supportMessagesLatestRef.current;
        if (localUsers.length > 0 || localReqs.length > 0 || localMsgs.length > 0) {
          const res = await importAdminUsersToServer(
            merchantAdminToken,
            localUsers,
            localReqs,
            localMsgs
          );
          if (res.ok) {
            for (const u of localUsers) {
              if (u?.id) {
                autoPushedUserIdsRef.current.add(u.id);
                knownServerUserIdsRef.current.add(u.id);
              }
            }
            for (const r of localReqs) {
              if (r?.id) {
                autoPushedReqIdsRef.current.add(r.id);
                knownServerReqIdsRef.current.add(r.id);
              }
            }
            for (const m of localMsgs) {
              if (m?.id) autoPushedMsgIdsRef.current.add(m.id);
            }
            if ((res.imported || 0) > 0) {
              showToast(
                `Synced ${res.imported} user(s) permanently to Cloud SQL! Total: ${
                  res.totalUsers ?? localUsers.length
                }.`
              );
            }
          } else {
            setServerSyncError(res.error || 'Could not auto-save local users to Cloud SQL.');
          }
        }
      }
      await handleRefreshServerUsers(true);
    };

    void runInitialSync();
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        void handleRefreshServerUsers(true);
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [adminOpen, merchantAdminToken, handleRefreshServerUsers]);

  // Continuous background auto-save: whenever restored/new users, requests, or chats appear
  // in Admin while Cloud SQL is connected, permanently persist them without manual clicks.
  useEffect(() => {
    if (!adminOpen || !merchantAdminToken || !serverInitialLoadedRef.current) return;
    if (autoPushInFlightRef.current) return;
    if (Date.now() < autoPushCooldownUntilRef.current) return;

    const serverUserSet = new Set(serverUserIds);
    const serverReqSet = new Set(serverReqIdsRef.current);

    const unsyncedUsers = managedUsers.filter(
      (u) =>
        u?.id &&
        !serverUserSet.has(u.id) &&
        !knownServerUserIdsRef.current.has(u.id) &&
        !deletedUserIdsRef.current.has(u.id) &&
        !autoPushedUserIdsRef.current.has(u.id)
    );
    const unsyncedReqs = requests.filter(
      (r) =>
        r?.id &&
        !serverReqSet.has(r.id) &&
        !knownServerReqIdsRef.current.has(r.id) &&
        !deletedReqIdsRef.current.has(r.id) &&
        !deletedUserIdsRef.current.has(r.userId) &&
        !autoPushedReqIdsRef.current.has(r.id)
    );
    const unsyncedMsgs = supportMessages.filter(
      (m) =>
        m?.id &&
        (!m.userId || !deletedUserIdsRef.current.has(m.userId)) &&
        !autoPushedMsgIdsRef.current.has(m.id)
    );

    if (unsyncedUsers.length === 0 && unsyncedReqs.length === 0 && unsyncedMsgs.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (autoPushInFlightRef.current) return;
      autoPushInFlightRef.current = true;
      void (async () => {
        try {
          const res = await importAdminUsersToServer(
            merchantAdminToken,
            unsyncedUsers,
            unsyncedReqs,
            unsyncedMsgs
          );
          if (!res.ok) {
            autoPushFailCountRef.current += 1;
            const steps = [15_000, 60_000, 180_000, 300_000];
            const delay = steps[Math.min(autoPushFailCountRef.current - 1, steps.length - 1)];
            autoPushCooldownUntilRef.current = Date.now() + delay;
            setServerSyncError(res.error || 'Auto-save paused during rate limit. Retrying shortly.');
            return;
          }
          autoPushFailCountRef.current = 0;
          clearRateLimitCooldown();
          for (const u of unsyncedUsers) {
            if (u?.id) {
              autoPushedUserIdsRef.current.add(u.id);
              knownServerUserIdsRef.current.add(u.id);
            }
          }
          for (const r of unsyncedReqs) {
            if (r?.id) {
              autoPushedReqIdsRef.current.add(r.id);
              knownServerReqIdsRef.current.add(r.id);
            }
          }
          for (const m of unsyncedMsgs) {
            if (m?.id) autoPushedMsgIdsRef.current.add(m.id);
          }
          await handleRefreshServerUsers(true);
          if (unsyncedUsers.length > 0 || unsyncedReqs.length > 0) {
            showToast(
              `Auto-saved permanently to Cloud SQL! +${unsyncedUsers.length} user(s), +${
                unsyncedReqs.length
              } request(s). Total: ${res.totalUsers ?? managedUsersLatestRef.current.length}.`
            );
          }
        } finally {
          autoPushInFlightRef.current = false;
        }
      })();
    }, 800);

    return () => window.clearTimeout(timer);
  }, [
    adminOpen,
    merchantAdminToken,
    managedUsers,
    requests,
    serverUserIds,
    supportMessages,
    handleRefreshServerUsers
  ]);

  const merchantAdminTokenRef = React.useRef<string | null>(merchantAdminToken);
  useEffect(() => {
    merchantAdminTokenRef.current = merchantAdminToken;
  }, [merchantAdminToken]);

  // Verify/restore existing 30-day Server Admin HttpOnly cookie session on mount & portal navigation
  useEffect(() => {
    if (!adminOpen && !showAdminLoginModal && !isAdminDomainRoute()) return;
    let cancelled = false;
    const syncCookieStatus = async () => {
      const [h, st] = await Promise.all([
        fetchServerHealthStatus(),
        fetchMerchantAdminStatus(merchantAdminTokenRef.current)
      ]);
      if (cancelled) return;
      setServerStatusInfo({
        checked: true,
        reachable: Boolean(h.reachable),
        claimed: Boolean(st?.claimed)
      });
      if (!st) return;
      if (st.authenticated) {
        // Restore active cookie session seamlessly so the admin never has to unlock Cloud SQL again
        if (!merchantAdminTokenRef.current) {
          setMerchantAdminToken('cookie-session');
        }
        if (isAdminDomainRoute() && !adminOpen) {
          safeStorageSetString(ADMIN_UI_OPEN_KEY, '1');
          setAdminOpen(true);
          setShowAdminLoginModal(false);
        }
        return;
      }
      // Server confirms no valid session: clear any stale token instead of leaving panel half-unlocked
      if (merchantAdminTokenRef.current) {
        try {
          sessionStorage.removeItem(ADMIN_SERVER_TOKEN_KEY);
        } catch {
          // ignore
        }
        setMerchantAdminToken(null);
      }
      if (adminOpen) {
        safeStorageRemove(ADMIN_UI_OPEN_KEY);
        setAdminOpen(false);
        setShowAdminLoginModal(true);
      }
    };
    void syncCookieStatus();
    return () => {
      cancelled = true;
    };
  }, [adminOpen, showAdminLoginModal]);

  // Always check backend health on public/auth screens so static offline preview links warn users immediately
  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      const h = await fetchServerHealthStatus();
      if (cancelled) return;
      setServerStatusInfo((prev) => ({
        ...prev,
        checked: true,
        reachable: Boolean(h.reachable)
      }));
    };
    void checkHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  const serverUserIdsRef = React.useRef<string[]>(serverUserIds);
  const serverReqIdsRef = React.useRef<string[]>([]);
  const deletedUserIdsRef = React.useRef<Set<string>>(new Set());
  const deletedReqIdsRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    serverUserIdsRef.current = serverUserIds;
  }, [serverUserIds]);

  // Cross-tab real-time sync for Live Support Chat & Admin actions
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event.data?.type === 'support_messages' && Array.isArray(event.data.messages)) {
          setSupportMessages(event.data.messages);
        }
        if (event.data?.type === 'requests_sync') {
          if (Array.isArray(event.data.requests)) {
            setRequests(event.data.requests);
          }
          if (event.data.approvedReqId) {
            setTransactions((prev) =>
              prev.map((tx) =>
                tx.id === event.data.approvedReqId ? { ...tx, status: 'Approved' as const } : tx
              )
            );
          }
          if (event.data.rejectedReqId) {
            setTransactions((prev) =>
              prev.map((tx) =>
                tx.id === event.data.rejectedReqId ? { ...tx, status: 'Rejected' as const } : tx
              )
            );
          }
          if (
            event.data.approvedUserId === userProfile.memberId &&
            typeof event.data.newWalletBalance === 'number'
          ) {
            setWalletBalance(event.data.newWalletBalance);
            setHasDeposited(true);
          }
        }
      };
    }

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<PersistedAppState>;
          if (Array.isArray(parsed.supportMessages)) {
            setSupportMessages(parsed.supportMessages);
          }
          if (Array.isArray(parsed.requests)) {
            setRequests(parsed.requests);
          }
          if (typeof parsed.walletBalance === 'number') {
            setWalletBalance(parsed.walletBalance);
          }
          if (typeof parsed.hasDeposited === 'boolean') {
            setHasDeposited(parsed.hasDeposited);
          }
          if (Array.isArray(parsed.transactions)) {
            setTransactions(parsed.transactions);
          }
          if (Array.isArray(parsed.cashCodes)) {
            setCashCodes(parsed.cashCodes);
          }
          if (Array.isArray(parsed.moderatorApplications)) {
            setModeratorApplications(parsed.moderatorApplications);
          }
          if (Array.isArray(parsed.managementRanks)) {
            setManagementRanks(parsed.managementRanks);
          }
        } catch {
          // ignore malformed sync
        }
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      channel?.close();
    };
  }, [userProfile.memberId]);

  useEffect(() => {
    const handleRouteCheck = () => {
      if (!isAdminDomainRoute()) return;
      if (merchantAdminTokenRef.current || safeStorageGetString(ADMIN_UI_OPEN_KEY) === '1') {
        safeStorageSetString(ADMIN_UI_OPEN_KEY, '1');
        setAdminOpen(true);
        setShowAdminLoginModal(false);
      } else {
        setShowAdminLoginModal(true);
      }
    };
    window.addEventListener('hashchange', handleRouteCheck);
    window.addEventListener('popstate', handleRouteCheck);
    return () => {
      window.removeEventListener('hashchange', handleRouteCheck);
      window.removeEventListener('popstate', handleRouteCheck);
    };
  }, []);

  useEffect(() => {
    if (activeModal === 'help') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [supportMessages, activeModal]);

  const broadcastSupportMessages = (next: SupportChatMessage[]) => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({ type: 'support_messages', messages: next });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
  };

  // Real-time cross-device polling for User Support Chat & Admin Chat Invites
  useEffect(() => {
    if (!isAuthenticated || adminOpen || !getStoredUserSessionToken()) return;
    let active = true;
    const poll = async () => {
      const res = await fetchUserSupportMessagesFromServer();
      if (active && res.ok && res.messages && res.messages.length > 0) {
        setSupportMessages((prev) => mergeSupportMessages(prev, res.messages!));
      }
    };
    void poll();
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) void poll();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [isAuthenticated, adminOpen, mergeSupportMessages]);

  // Real-time cross-device polling for Admin Support Inbox
  useEffect(() => {
    if (!adminOpen || !merchantAdminToken) return;
    let active = true;
    const poll = async () => {
      const res = await fetchAdminSupportMessagesFromServer(merchantAdminToken);
      if (active && res.ok && res.messages && res.messages.length > 0) {
        setSupportMessages((prev) => mergeSupportMessages(prev, res.messages!));
      }
    };
    void poll();
    const id = window.setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) void poll();
    }, 45_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [adminOpen, merchantAdminToken, mergeSupportMessages]);

  const handleUserSendSupportMessage = (text: string) => {
    if (siteConfig.liveChatEnabled === false) {
      showToast('Live Support Chat is temporarily paused by Admin.');
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const newMsg: SupportChatMessage = {
      id: `msg-${Date.now()}`,
      userId: userProfile.memberId,
      sender: 'user',
      senderName: `${userProfile.fullName} (${userProfile.memberId})`,
      text: trimmed,
      timestamp: nowTime,
      readByAdmin: false,
      readByUser: true
    };
    setSupportMessages((prev) => {
      const next = [...prev, newMsg];
      broadcastSupportMessages(next);
      return next;
    });
    void sendUserSupportMessageToServerDetailed({
      id: newMsg.id,
      text: trimmed,
      timestamp: nowTime
    }).then((res) => {
      if (!res.ok && (res.isRateLimited || !res.status)) {
        enqueueSyncAction(
          'user_support_msg',
          newMsg.id,
          { id: newMsg.id, text: trimmed, timestamp: nowTime },
          res.error || 'Support message queued for delivery.'
        );
      }
    });
  };

  const handleAdminSendSupportReply = (targetUserId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const uid = targetUserId || userProfile.memberId;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const replyMsg: SupportChatMessage = {
      id: `msg-${Date.now()}`,
      userId: uid,
      sender: 'admin',
      senderName: 'RGF Live Support Admin',
      text: trimmed,
      timestamp: nowTime,
      readByAdmin: true,
      readByUser: false
    };
    setSupportMessages((prev) => {
      const next = [
        ...prev.map((m) =>
          (m.userId || userProfile.memberId) === uid && m.sender === 'user'
            ? { ...m, readByAdmin: true }
            : m
        ),
        replyMsg
      ];
      broadcastSupportMessages(next);
      return next;
    });
    void sendAdminSupportMessageToServerDetailed(merchantAdminToken, {
      id: replyMsg.id,
      userId: uid,
      text: trimmed,
      timestamp: nowTime,
      isChatInvite: false
    }).then((res) => {
      if (!res.ok && (res.isRateLimited || !res.status)) {
        enqueueSyncAction(
          'admin_support_msg',
          replyMsg.id,
          {
            id: replyMsg.id,
            userId: uid,
            text: trimmed,
            timestamp: nowTime,
            isChatInvite: false
          },
          res.error || 'Admin reply queued for delivery.'
        );
      }
    });
  };

  const handleAdminNotifyUserToChat = (targetUserId: string, customMessage?: string) => {
    const uid = targetUserId || userProfile.memberId;
    const targetName = managedUsers.find((u) => u.id === uid)?.fullName || uid;
    const inviteText =
      customMessage?.trim() ||
      `Hello ${targetName}! Admin Support wants to chat with you right now. Please tap "Open Chat Now" to reply.`;
    const nowTime = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const inviteMsg: SupportChatMessage = {
      id: `invite-${Date.now()}`,
      userId: uid,
      sender: 'admin',
      senderName: 'RGF Admin Chat Invite',
      text: inviteText,
      timestamp: nowTime,
      readByAdmin: true,
      readByUser: false,
      isChatInvite: true
    };
    setSupportMessages((prev) => {
      const next = [...prev, inviteMsg];
      broadcastSupportMessages(next);
      return next;
    });
    void sendAdminSupportMessageToServerDetailed(merchantAdminToken, {
      id: inviteMsg.id,
      userId: uid,
      text: inviteText,
      timestamp: nowTime,
      isChatInvite: true
    }).then((res) => {
      if (!res.ok && (res.isRateLimited || !res.status)) {
        enqueueSyncAction(
          'admin_support_msg',
          inviteMsg.id,
          {
            id: inviteMsg.id,
            userId: uid,
            text: inviteText,
            timestamp: nowTime,
            isChatInvite: true
          },
          res.error || 'Chat invite queued for delivery.'
        );
      }
    });
    showToast(`Chat notification sent to ${targetName} (${uid})!`);
  };

  const handleMarkSupportReadByAdmin = (targetUserId?: string) => {
    setSupportMessages((prev) => {
      const hasUnread = prev.some(
        (m) =>
          m.sender === 'user' &&
          !m.readByAdmin &&
          (!targetUserId || (m.userId || userProfile.memberId) === targetUserId)
      );
      if (!hasUnread) return prev;
      const next = prev.map((m) =>
        m.sender === 'user' &&
        (!targetUserId || (m.userId || userProfile.memberId) === targetUserId)
          ? { ...m, readByAdmin: true }
          : m
      );
      broadcastSupportMessages(next);
      return next;
    });
    void markAdminSupportReadOnServer(merchantAdminToken, targetUserId);
  };

  const handleMarkSupportReadByUser = () => {
    setSupportMessages((prev) => {
      const hasUnread = prev.some(
        (m) =>
          m.sender === 'admin' &&
          !m.readByUser &&
          (m.userId || userProfile.memberId) === userProfile.memberId
      );
      if (!hasUnread) return prev;
      const next = prev.map((m) =>
        m.sender === 'admin' &&
        (m.userId || userProfile.memberId) === userProfile.memberId
          ? { ...m, readByUser: true }
          : m
      );
      broadcastSupportMessages(next);
      return next;
    });
    void markUserSupportReadOnServer();
  };

  const handleClearSupportChat = (targetUserId?: string) => {
    const uid = targetUserId || userProfile.memberId;
    setSupportMessages((prev) => {
      const others = prev.filter((m) => (m.userId || userProfile.memberId) !== uid);
      const next =
        uid === 'RGF-5647'
          ? [...others, ...DEFAULT_SUPPORT_MESSAGES.map((m) => ({ ...m, userId: uid }))]
          : others;
      broadcastSupportMessages(next);
      return next;
    });
    void clearAdminSupportChatOnServer(merchantAdminToken, uid);
    showToast(`Cleared personal chat for ${uid}.`);
  };

  useEffect(() => {
    setPwaGuideTab(platform);
  }, [platform]);

  useEffect(() => {
    if (typeof window === 'undefined' || isInIframe || isInstalled) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('install') === '1') {
        setActiveModal('download');
        params.delete('install');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, [isInIframe, isInstalled]);

  const handleDownloadAppClick = async () => {
    if (isInstalled) {
      showToast('RGF Royal Goat Farm App is already installed on your device!');
      return;
    }
    if (isInstallable) {
      const outcome = await triggerPwaInstall();
      if (outcome === 'accepted') {
        showToast('Installing RGF Royal Goat Farm App!');
        return;
      }
      setShowManualPwaGuide(true);
    }
    setActiveModal('download');
  };

  const handleCopyAppLink = async () => {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://rgf-royal-goat-farm.app';
    try {
      await navigator.clipboard?.writeText(shareUrl);
      showToast('App link copied! Paste in Chrome (Android) or Safari (iPhone) to install.');
    } catch {
      showToast(`Open in browser: ${shareUrl}`);
    }
  };

  const handleDownloadAppLauncher = () => {
    if (typeof window === 'undefined') return;
    const appOrigin = window.location.origin;
    const brandName = siteConfig.brandName || 'RGF Royal Goat Farm';
    const iconUrl = `${appOrigin}/pwa-192x192.png`;
    const safeLauncherHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="theme-color" content="#14532d" />
  <title>${brandName.replace(/[<>&"]/g, '')} App</title>
  <link rel="icon" href="${iconUrl}" />
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#14532d;color:#fff;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}
    .card{max-width:340px;width:100%;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);border-radius:24px;padding:28px 20px}
    img{width:76px;height:76px;border-radius:20px;border:2px solid #86efac;object-fit:cover;margin-bottom:14px}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:13px;opacity:.9;margin:0 0 18px;line-height:1.45}
    a{display:inline-block;background:#fff;color:#14532d;text-decoration:none;font-weight:800;font-size:14px;padding:12px 22px;border-radius:14px}
  </style>
  <script>setTimeout(function(){window.location.replace(${JSON.stringify(appOrigin + '/?install=1')});},250);</script>
</head>
<body>
  <div class="card">
    <img src="${iconUrl}" alt="RGF App" />
    <h1>${brandName.replace(/[<>&"]/g, '')}</h1>
    <p>Opening Official Web App...</p>
    <a href="${appOrigin}/?install=1">Launch App Now</a>
  </div>
</body>
</html>`;
    try {
      const blob = new Blob([safeLauncherHtml], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'RGF-Royal-Goat-Farm-App.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      showToast('App Launcher downloaded! Open RGF-Royal-Goat-Farm-App.html from Downloads.');
    } catch {
      showToast('Tap your browser menu (⋮) -> Install App to add to Home Screen.');
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const navigateTo = (target: ScreenView) => {
    setPreviousScreen(screen);
    setScreen(target);
  };

  const closedDayStatus = getClosedDayStatus(siteConfig);
  const activeClosedDayKey = `${getMalaysiaDateKey()}-${closedDayStatus.isForcedClosed ? 'forced' : 'sched'}-${closedDayStatus.closedDaysLabel}`;
  const shouldAutoShowClosedDayModal =
    closedDayStatus.isClosedNow &&
    !isAdminDomainRoute() &&
    !adminOpen &&
    !entryNoticeStep &&
    dismissedClosedDayKey !== activeClosedDayKey;
  const handleDismissClosedDayNotice = () => {
    setClosedDayModalOpen(false);
    setDismissedClosedDayKey(activeClosedDayKey);
    try {
      sessionStorage.setItem('rgf_closed_day_dismissed', activeClosedDayKey);
    } catch {
      // ignore storage errors
    }
  };
  const withdrewToday = hasWithdrawnToday(requests, userProfile.memberId);
  const activePlan = tiers.find((t) => t.id === activePlanId) || null;
  const isPaidActivePlan = Boolean(activePlan && activePlan.minAmount > 0);
  const canProcessPlanWork = isPaidActivePlan
    ? hasDeposited
    : Boolean(activePlan && activePlan.minAmount === 0 && !freeTaskUsed);
  const maxFeedingRounds = isPaidActivePlan
    ? activePlan!.maxRounds
    : activePlan && !freeTaskUsed
    ? 1
    : 0;
  const activeTaskReward = activePlan ? activePlan.taskReward : 1.0;
  const dailyReturnAmount = activePlan
    ? Number((maxFeedingRounds * activePlan.taskReward).toFixed(2))
    : 0;
  const remainingPlanProfitToday = activePlan
    ? Math.max(0, Number((dailyReturnAmount - todayTaskIncome).toFixed(2)))
    : 0;
  const todayPlanEarnedRef = React.useRef<number>(todayTaskIncome);
  todayPlanEarnedRef.current = todayTaskIncome;

  const getRanchTaskEffectiveReward = (task: RanchTaskItem): number => {
    if (!activePlan) return task.reward;
    if (remainingPlanProfitToday <= 0 || earningsClaimedToday) return 0;
    const enabledTasks = ranchTasks.filter((t) => t.enabled);
    const remainingEnabled = enabledTasks.filter((t) => t.status !== 'completed');
    if (remainingEnabled.length === 1 && remainingEnabled[0]?.id === task.id) {
      return Number(remainingPlanProfitToday.toFixed(2));
    }
    const enabledWeight = enabledTasks.reduce((sum, t) => sum + Math.max(0.01, t.reward), 0);
    if (enabledWeight <= 0) return 0;
    const proportional = Number(((Math.max(0.01, task.reward) / enabledWeight) * dailyReturnAmount).toFixed(2));
    return Math.min(proportional, remainingPlanProfitToday);
  };

  const activePlanName = activePlan ? activePlan.name : 'No Active Plan';
  const activeStockText = activePlan
    ? activePlan.stockLabel
    : hasDeposited
    ? '0 Goats — Select & activate a plan below'
    : '0 Goats — Select a plan to view details';

  const visibleTiers = tiers.filter((t) => t.enabled && t.category === incomeTab);
  const selectedTier =
    tiers.find((t) => t.id === selectedTierId && t.enabled) ||
    visibleTiers[0] ||
    tiers.find((t) => t.enabled) ||
    null;

  const openDepositFlow = (presetAmount?: number) => {
    setActiveModal(null);
    setWalletMode('recharge');
    const validDepositPresets = FIXED_DEPOSIT_PRESETS.filter(
      (p) => Number(p) >= siteConfig.minDeposit
    );
    const pool = validDepositPresets.length > 0 ? validDepositPresets : FIXED_DEPOSIT_PRESETS;
    const defaultPreset = pool.includes('150' as never) ? '150' : pool[0];
    if (presetAmount && presetAmount > 0) {
      setAmountInput(snapToFixedPreset(presetAmount, pool, defaultPreset));
    } else if (!pool.includes(amountInput as never)) {
      setAmountInput(defaultPreset);
    }
    navigateTo('deposit');
  };

  const openWithdrawFlow = () => {
    setActiveModal(null);
    setWalletMode('withdraw');
    const validWithdrawPresets = FIXED_WITHDRAW_PRESETS.filter(
      (p) => Number(p) >= siteConfig.minWithdraw
    );
    const pool = validWithdrawPresets.length > 0 ? validWithdrawPresets : FIXED_WITHDRAW_PRESETS;
    const defaultPreset = pool.includes('20' as never) ? '20' : pool[0];
    setAmountInput(defaultPreset);
    const firstBound = userProfile.boundAccounts[0];
    if (firstBound) {
      setSelectedBoundAccId(firstBound.id);
      setSelectedGatewayId(firstBound.gatewayId);
      setWithdrawAccountName(firstBound.accountName);
      setWithdrawAccountNumber(firstBound.accountNumber);
    } else {
      setSelectedBoundAccId('');
    }
    navigateTo('withdraw');
    if (!userProfile.fundPassword) {
      setWithdrawTipKind('no_fund_password');
    } else if (userProfile.boundAccounts.length === 0) {
      setWithdrawTipKind('no_bank_card');
    }
  };

  // Safe Hosted Checkout Return URL handler:
  // Reads ?payment_order=<orderId> and ALWAYS verifies authoritative order status on the server.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const returnOrderId = (params.get('payment_order') || '').trim();
      if (!returnOrderId || !/^[A-Za-z0-9_-]{4,64}$/.test(returnOrderId)) return;

      params.delete('payment_order');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);

      let cancelled = false;
      void fetchServerOrder(returnOrderId).then((res) => {
        if (cancelled) return;
        if (res.ok && res.order) {
          setPendingPaymentOrder({
            orderId: res.order.orderId,
            amount: res.order.amount,
            gatewayId: res.order.gatewayId
          });
          navigateTo('payment');
        } else {
          showToast(
            tr(
              lang,
              'Could not verify returned payment order on server.',
              'Tidak dapat mengesahkan pesanan pembayaran pada pelayan.'
            )
          );
        }
      });
      return () => {
        cancelled = true;
      };
    } catch {
      // ignore malformed URL
    }
  }, []);

  const clearProcessingTimers = () => {
    processingTimersRef.current.forEach((id) => window.clearTimeout(id));
    processingTimersRef.current = [];
    setIsProcessingTask(false);
  };

  useEffect(() => {
    const checkDayRollover = () => {
      const todayKey = getTodayDateKey();
      if (lastTaskDate !== todayKey) {
        setLastTaskDate(todayKey);
        // Only paid plan members get daily task resets; free task is one-time only
        if (isPaidActivePlan) {
          setFeedingRoundsDone(0);
          setTodayTaskIncome(0);
          setEarningsClaimedToday(false);
          setRanchTasks((prev) =>
            prev.map((t) => (t.status === 'completed' ? { ...t, status: 'ready' } : t))
          );
        }
      }
    };
    window.addEventListener('focus', checkDayRollover);
    const interval = window.setInterval(checkDayRollover, 30000);
    return () => {
      window.removeEventListener('focus', checkDayRollover);
      window.clearInterval(interval);
      processingTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, [lastTaskDate, isPaidActivePlan]);

  // Trigger Order Processing / Feeding Task flow (Strictly Plan, Deposit & Single-Flight Gated)
  const handleStartFeedingWork = () => {
    if (isProcessingTask) {
      navigateTo('processing');
      return;
    }

    if (closedDayStatus.incomeBlocked) {
      showToast(closedDayStatus.message);
      return;
    }

    if (!canProcessPlanWork) {
      if (!isPaidActivePlan && freeTaskUsed) {
        showToast('Free task is one-time only and already used! Upgrade to a paid plan (R1–R3) for daily tasks.');
        navigateTo('ranch');
      } else if (!hasDeposited) {
        showToast('Deposit or paid plan required! Select a plan on Ranch to start tasks.');
        navigateTo('ranch');
      } else {
        showToast('Active goat plan required! Activate a plan on Ranch first.');
        navigateTo('ranch');
      }
      return;
    }

    if (maxFeedingRounds <= 0 || feedingRoundsDone >= maxFeedingRounds) {
      showToast(
        isPaidActivePlan
          ? `All ${maxFeedingRounds} daily goat tasks for your plan are completed today!`
          : 'Your one-time free task is already completed! Upgrade to a paid plan (R1–R3) for daily tasks.'
      );
      return;
    }

    if (activePlan && (remainingPlanProfitToday <= 0 || earningsClaimedToday)) {
      showToast(
        `Today's exact plan profit limit (RM ${dailyReturnAmount.toFixed(2)}/day) is already credited!`
      );
      return;
    }

    const reward = activePlan
      ? Math.min(Number(activeTaskReward.toFixed(2)), remainingPlanProfitToday)
      : Number(activeTaskReward.toFixed(2));
    const planLabel = activePlan ? activePlan.name : 'Open Feed Bonus';
    const allowedMax = maxFeedingRounds;
    const roundNumber = feedingRoundsDone + 1;

    clearProcessingTimers();
    roundCreditedRef.current = false;
    // Lock free task IMMEDIATELY on start (prevents refresh/double-click loophole before animation ends)
    if (!isPaidActivePlan) {
      if (freeTaskLockedRef.current || freeTaskUsed || feedingRoundsDone >= 1) {
        showToast('Free task is one-time only and already used! Upgrade to a paid plan (R1–R3) for daily tasks.');
        navigateTo('ranch');
        return;
      }
      freeTaskLockedRef.current = true;
      setFreeTaskUsed(true);
      setEarningsClaimedToday(true);
    }
    setIsProcessingTask(true);
    setProcessingStep(1);
    setProcessingDone(false);
    navigateTo('processing');

    const t1 = window.setTimeout(() => setProcessingStep(2), 900);
    const t2 = window.setTimeout(() => setProcessingStep(3), 1800);
    const t3 = window.setTimeout(() => setProcessingStep(4), 2700);
    const t4 = window.setTimeout(() => {
      if (roundCreditedRef.current) return;
      roundCreditedRef.current = true;

      setProcessingDone(true);
      setIsProcessingTask(false);
      processingTimersRef.current = [];

      const safeCredit = activePlan
        ? Math.min(
            reward,
            Math.max(0, Number((dailyReturnAmount - todayPlanEarnedRef.current).toFixed(2)))
          )
        : reward;

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      const prevRounds = feedingRoundsDone;
      const prevFreeUsed = freeTaskUsed;
      const prevClaimedToday = earningsClaimedToday;
      const prevBalance = walletBalance;
      const prevEarnings = totalEarnings;
      const prevTodayIncome = todayTaskIncome;
      const optimisticId = `TASK-${Date.now()}`;

      setFeedingRoundsDone((prev) => Math.min(allowedMax, prev + 1));
      if (!isPaidActivePlan) {
        setFreeTaskUsed(true);
        setEarningsClaimedToday(true);
      }
      if (safeCredit > 0) {
        mutationInFlightUntilRef.current = Date.now() + 6000;
        setWalletBalance((prev) => Number((prev + safeCredit).toFixed(2)));
        setTotalEarnings((prev) => Number((prev + safeCredit).toFixed(2)));
        setTodayTaskIncome((prev) => {
          const next = Number((prev + safeCredit).toFixed(2));
          return activePlan ? Math.min(dailyReturnAmount, next) : next;
        });
        setWorkRecords((prev) => [
          {
            id: optimisticId,
            timestamp: stamp,
            earning: safeCredit,
            planName: `${planLabel} · Task #${roundNumber}/${allowedMax}`,
            status: 'Completed'
          },
          ...prev
        ]);
        setTransactions((prev) => [
          {
            id: optimisticId,
            type: 'Task Reward',
            amount: safeCredit,
            method: `Daily Task #${roundNumber} (${planLabel})`,
            date: stamp.slice(0, 16),
            status: 'Approved'
          },
          ...prev
        ]);
        void completeTaskOnServer({ amount: safeCredit, mode: 'task' }).then(async (srvTask) => {
          if (srvTask.ok && srvTask.user) {
            setWalletBalance(srvTask.user.walletBalance);
            setTotalEarnings(srvTask.user.totalEarnings);
            setFreeTaskUsed(Boolean(srvTask.user.freeTaskUsed));
            freeTaskLockedRef.current = Boolean(srvTask.user.freeTaskUsed);
            if (srvTask.dailyProgress) {
              setTodayTaskIncome(srvTask.dailyProgress.earned);
              setFeedingRoundsDone(srvTask.dailyProgress.roundsDone);
            }
          } else {
            freeTaskLockedRef.current = prevFreeUsed;
            setFeedingRoundsDone(prevRounds);
            setFreeTaskUsed(prevFreeUsed);
            setEarningsClaimedToday(prevClaimedToday);
            setWalletBalance(prevBalance);
            setTotalEarnings(prevEarnings);
            setTodayTaskIncome(prevTodayIncome);
            setWorkRecords((prev) => prev.filter((w) => w.id !== optimisticId));
            setTransactions((prev) => prev.filter((t) => t.id !== optimisticId));
            if (!srvTask.backendUnavailable) {
              const fresh = await fetchMyServerAccount();
              if (fresh.ok && fresh.user) {
                setWalletBalance(fresh.user.walletBalance);
                setTotalEarnings(fresh.user.totalEarnings);
                setFreeTaskUsed(Boolean(fresh.user.freeTaskUsed));
                freeTaskLockedRef.current = Boolean(fresh.user.freeTaskUsed);
                if (fresh.dailyProgress) {
                  setTodayTaskIncome(fresh.dailyProgress.earned);
                  setFeedingRoundsDone(fresh.dailyProgress.roundsDone);
                }
              }
            }
            showToast(
              srvTask.backendUnavailable
                ? 'Task not saved: Cloud SQL server is unreachable on this link.'
                : srvTask.error || 'Task could not be credited on server.'
            );
          }
        });
        showToast(
          `Task #${roundNumber}/${allowedMax} completed! RM ${safeCredit.toFixed(2)} added to Wallet.`
        );
      } else {
        showToast(
          `Task #${roundNumber}/${allowedMax} logged. Daily RM ${dailyReturnAmount.toFixed(2)} cap already credited.`
        );
      }
    }, 3550);

    processingTimersRef.current = [t1, t2, t3, t4];
  };

  // Start specific Ranch Task in Working Hall (Shares exact daily plan profit budget — zero extra over-profit)
  const handleRunRanchTask = (taskId: string) => {
    if (closedDayStatus.incomeBlocked) {
      showToast(closedDayStatus.message);
      return;
    }
    if (!canProcessPlanWork) {
      if (!isPaidActivePlan && freeTaskUsed) {
        showToast('Free task is one-time only and already used! Upgrade to a paid plan (R1–R3) for daily tasks.');
        navigateTo('ranch');
      } else if (!hasDeposited) {
        showToast('Activate a plan on Ranch before running Working Hall tasks!');
        navigateTo('ranch');
      } else {
        showToast('Activate an investment plan on Ranch before running Working Hall tasks!');
        navigateTo('ranch');
      }
      return;
    }

    const target = ranchTasks.find((t) => t.id === taskId);
    if (!target || target.status !== 'ready') return;

    const effectiveCredit = getRanchTaskEffectiveReward(target);
    if (!isPaidActivePlan) {
      if (freeTaskLockedRef.current || freeTaskUsed || feedingRoundsDone >= 1) {
        showToast('Free task is one-time only and already used! Upgrade to a paid plan (R1–R3) for daily tasks.');
        navigateTo('ranch');
        return;
      }
    }

    const prevRanchTasks = ranchTasks;
    const prevRounds = feedingRoundsDone;
    const prevFreeUsed = freeTaskUsed;
    const prevClaimedToday = earningsClaimedToday;
    const prevBalance = walletBalance;
    const prevEarnings = totalEarnings;
    const prevTodayIncome = todayTaskIncome;
    const optimisticId = `RANCH-${Date.now()}`;

    if (!isPaidActivePlan) {
      freeTaskLockedRef.current = true;
      setFreeTaskUsed(true);
      setEarningsClaimedToday(true);
      setFeedingRoundsDone(1);
    }

    setRanchTasks((prev) =>
      prev.map((t) => {
        if (!isPaidActivePlan) {
          return { ...t, status: 'completed', lockText: undefined };
        }
        if (t.id === taskId) return { ...t, status: 'completed' };
        if (taskId === 't3' && t.id === 't4' && t.status === 'locked') {
          return { ...t, status: 'ready', lockText: undefined };
        }
        return t;
      })
    );

    if (effectiveCredit > 0) {
      mutationInFlightUntilRef.current = Date.now() + 6000;
      setWalletBalance((prev) => Number((prev + effectiveCredit).toFixed(2)));
      setTotalEarnings((prev) => Number((prev + effectiveCredit).toFixed(2)));
      setTodayTaskIncome((prev) => {
        const next = Number((prev + effectiveCredit).toFixed(2));
        return activePlan ? Math.min(dailyReturnAmount, next) : next;
      });
      setTransactions((prev) => [
        {
          id: optimisticId,
          type: 'Task Reward',
          amount: effectiveCredit,
          method: `${target.title} (Plan Duty)`,
          date: 'Just now',
          status: 'Approved'
        },
        ...prev
      ]);
      void completeTaskOnServer({
        amount: effectiveCredit,
        mode: isPaidActivePlan ? 'ranch_task' : 'task'
      }).then(async (srvTask) => {
        if (srvTask.ok && srvTask.user) {
          setWalletBalance(srvTask.user.walletBalance);
          setTotalEarnings(srvTask.user.totalEarnings);
          setFreeTaskUsed(Boolean(srvTask.user.freeTaskUsed));
          freeTaskLockedRef.current = Boolean(srvTask.user.freeTaskUsed);
          if (srvTask.dailyProgress) {
            setTodayTaskIncome(srvTask.dailyProgress.earned);
            setFeedingRoundsDone(srvTask.dailyProgress.roundsDone);
          }
        } else {
          freeTaskLockedRef.current = prevFreeUsed;
          setRanchTasks(prevRanchTasks);
          setFeedingRoundsDone(prevRounds);
          setFreeTaskUsed(prevFreeUsed);
          setEarningsClaimedToday(prevClaimedToday);
          setWalletBalance(prevBalance);
          setTotalEarnings(prevEarnings);
          setTodayTaskIncome(prevTodayIncome);
          setTransactions((prev) => prev.filter((t) => t.id !== optimisticId));
          if (!srvTask.backendUnavailable) {
            const fresh = await fetchMyServerAccount();
            if (fresh.ok && fresh.user) {
              setWalletBalance(fresh.user.walletBalance);
              setTotalEarnings(fresh.user.totalEarnings);
              setFreeTaskUsed(Boolean(fresh.user.freeTaskUsed));
              freeTaskLockedRef.current = Boolean(fresh.user.freeTaskUsed);
              if (fresh.dailyProgress) {
                setTodayTaskIncome(fresh.dailyProgress.earned);
                setFeedingRoundsDone(fresh.dailyProgress.roundsDone);
              }
            }
          }
          showToast(
            srvTask.backendUnavailable
              ? 'Task not saved: Cloud SQL server is unreachable on this link.'
              : srvTask.error || 'Working Hall task could not be credited on server.'
          );
        }
      });
      showToast(
        `${target.title} completed! RM ${effectiveCredit.toFixed(2)} credited within plan quota.`
      );
    } else {
      showToast(
        `${target.title} checked! Daily plan limit (RM ${dailyReturnAmount.toFixed(2)}) already earned today.`
      );
    }
  };

  const handleClaimTodayRanchEarnings = () => {
    if (closedDayStatus.incomeBlocked) {
      showToast(closedDayStatus.message);
      return;
    }
    if (!canProcessPlanWork || !activePlan) {
      if (!isPaidActivePlan && freeTaskUsed) {
        showToast('Free task is one-time only and already used! Upgrade to a paid plan (R1–R3) for daily yield.');
        navigateTo('ranch');
      } else {
        showToast('Please activate a goat plan on Ranch first!');
        navigateTo('ranch');
      }
      return;
    }
    const remainingYield = Math.max(0, Number((dailyReturnAmount - todayTaskIncome).toFixed(2)));
    if (earningsClaimedToday || remainingYield <= 0) {
      setEarningsClaimedToday(true);
      showToast(
        isPaidActivePlan
          ? `Today's exact plan profit (RM ${dailyReturnAmount.toFixed(2)}) is already fully credited!`
          : 'Your one-time free reward is already claimed! Upgrade to a paid plan for daily tasks.'
      );
      return;
    }
    if (!isPaidActivePlan) {
      if (freeTaskLockedRef.current || freeTaskUsed || feedingRoundsDone >= 1) {
        showToast('Your one-time free reward is already claimed! Upgrade to a paid plan for daily tasks.');
        return;
      }
    }

    const prevRounds = feedingRoundsDone;
    const prevFreeUsed = freeTaskUsed;
    const prevClaimedToday = earningsClaimedToday;
    const prevBalance = walletBalance;
    const prevEarnings = totalEarnings;
    const prevTodayIncome = todayTaskIncome;
    const optimisticId = `CLAIM-${Date.now()}`;

    if (!isPaidActivePlan) {
      freeTaskLockedRef.current = true;
      setFreeTaskUsed(true);
      setFeedingRoundsDone(1);
    }
    setEarningsClaimedToday(true);
    mutationInFlightUntilRef.current = Date.now() + 6000;
    setWalletBalance((prev) => Number((prev + remainingYield).toFixed(2)));
    setTotalEarnings((prev) => Number((prev + remainingYield).toFixed(2)));
    setTodayTaskIncome(dailyReturnAmount);
    setTransactions((prev) => [
      {
        id: optimisticId,
        type: 'Task Reward',
        amount: remainingYield,
        method: `${activePlan.name} Remaining Daily Yield`,
        date: 'Today',
        status: 'Approved'
      },
      ...prev
    ]);
    void completeTaskOnServer({ amount: remainingYield, mode: 'claim' }).then(async (srvTask) => {
      if (srvTask.ok && srvTask.user) {
        setWalletBalance(srvTask.user.walletBalance);
        setTotalEarnings(srvTask.user.totalEarnings);
        setFreeTaskUsed(Boolean(srvTask.user.freeTaskUsed));
        freeTaskLockedRef.current = Boolean(srvTask.user.freeTaskUsed);
        if (srvTask.dailyProgress) {
          setTodayTaskIncome(srvTask.dailyProgress.earned);
          setFeedingRoundsDone(srvTask.dailyProgress.roundsDone);
        }
      } else {
        freeTaskLockedRef.current = prevFreeUsed;
        setFeedingRoundsDone(prevRounds);
        setFreeTaskUsed(prevFreeUsed);
        setEarningsClaimedToday(prevClaimedToday);
        setWalletBalance(prevBalance);
        setTotalEarnings(prevEarnings);
        setTodayTaskIncome(prevTodayIncome);
        setTransactions((prev) => prev.filter((t) => t.id !== optimisticId));
        if (!srvTask.backendUnavailable) {
          const fresh = await fetchMyServerAccount();
          if (fresh.ok && fresh.user) {
            setWalletBalance(fresh.user.walletBalance);
            setTotalEarnings(fresh.user.totalEarnings);
            setFreeTaskUsed(Boolean(fresh.user.freeTaskUsed));
            freeTaskLockedRef.current = Boolean(fresh.user.freeTaskUsed);
            if (fresh.dailyProgress) {
              setTodayTaskIncome(fresh.dailyProgress.earned);
              setFeedingRoundsDone(fresh.dailyProgress.roundsDone);
            }
          }
        }
        showToast(
          srvTask.backendUnavailable
            ? 'Claim not saved: Cloud SQL server is unreachable on this link.'
            : srvTask.error || 'Could not claim remaining daily yield on server.'
        );
      }
    });
    showToast(
      `Claimed remaining RM ${remainingYield.toFixed(2)} (Total today: RM ${dailyReturnAmount.toFixed(2)}).`
    );
  };

  const handleDailyCheckIn = (prizeAmount?: number) => {
    if (siteConfig.allowCheckIn === false) {
      showToast('Daily Check-In & Bonus is currently paused by Admin.');
      return;
    }
    if (closedDayStatus.incomeBlocked) {
      showToast(
        `Closed Day (${closedDayStatus.dayName}): Income is paused today. Your spin ticket stays saved until ${closedDayStatus.nextOpenDayName}.`
      );
      return;
    }
    if (siteConfig.dailySpinEnabled === false) {
      showToast('Paid-Plan Bonus Spin is currently paused by Admin.');
      return;
    }
    // Strictly closed: NO free spin, NO daily 24h spin, NO referral spin
    const isPaidPlanMember = Boolean(hasDeposited && activePlan && activePlan.minAmount > 0);
    if (!isPaidPlanMember) {
      showToast(
        'Free, daily, and referral spins are closed. Buy a paid plan (R1–R3) to unlock 1 Bonus Spin.'
      );
      return;
    }

    if (spinCredits <= 0) {
      showToast(
        'No spin ticket left! Upgrade to the next paid plan to unlock 1 new Bonus Spin (not daily).'
      );
      return;
    }

    const now = Date.now();
    const realPrizes =
      Array.isArray(siteConfig.dailySpinRealPrizes) &&
      siteConfig.dailySpinRealPrizes.length > 0 &&
      siteConfig.dailySpinRealPrizes.every((n) => typeof n === 'number' && !isNaN(n) && n >= 0)
        ? siteConfig.dailySpinRealPrizes
        : [1, 2, 3, 4, 5];

    // Strictly validate reward against the configured real winnable prize list (never showcase prizes)
    const requestedVal =
      typeof prizeAmount === 'number' && !isNaN(prizeAmount) && prizeAmount >= 0
        ? prizeAmount
        : realPrizes[Math.floor(Math.random() * realPrizes.length)];
    const matchedPrize = realPrizes.find((p) => Math.abs(p - requestedVal) < 0.01);
    const bonus = Number((matchedPrize ?? realPrizes[0] ?? 1).toFixed(2));

    const prevLastSpinAt = lastSpinAt;
    const prevCheckedInToday = checkedInToday;
    const prevCheckInStreak = checkInStreak;
    const prevTotalSpinsUsed = totalSpinsUsed;
    const prevSpinCredits = spinCredits;
    const prevLastLuckBonus = lastLuckBonus;
    const prevBalance = walletBalance;
    const prevEarnings = totalEarnings;
    const optimisticId = `SPIN-${now}`;

    const spinNumber = totalSpinsUsed + 1;
    mutationInFlightUntilRef.current = Date.now() + 6000;
    setLastSpinAt(now);
    setCheckedInToday(true);
    setCheckInStreak((s) => s + 1);
    setTotalSpinsUsed((c) => c + 1);
    setSpinCredits((c) => Math.max(0, c - 1));
    setLastLuckBonus(bonus);
    setWalletBalance((prev) => Number((prev + bonus).toFixed(2)));
    setTotalEarnings((prev) => Number((prev + bonus).toFixed(2)));
    setTransactions((prev) => [
      {
        id: optimisticId,
        type: 'Task Reward',
        amount: bonus,
        method: `Paid Plan Upgrade Spin #${spinNumber}`,
        date: 'Just now',
        status: 'Approved'
      },
      ...prev
    ]);
    void spinWheelOnServer(bonus).then(async (srvSpin) => {
      if (srvSpin.ok && srvSpin.user) {
        setWalletBalance(srvSpin.user.walletBalance);
        setTotalEarnings(srvSpin.user.totalEarnings);
        if (typeof srvSpin.user.spinCredits === 'number') setSpinCredits(srvSpin.user.spinCredits);
        if (typeof srvSpin.user.totalSpinsUsed === 'number') setTotalSpinsUsed(srvSpin.user.totalSpinsUsed);
      } else {
        setLastSpinAt(prevLastSpinAt);
        setCheckedInToday(prevCheckedInToday);
        setCheckInStreak(prevCheckInStreak);
        setTotalSpinsUsed(prevTotalSpinsUsed);
        setSpinCredits(prevSpinCredits);
        setLastLuckBonus(prevLastLuckBonus);
        setWalletBalance(prevBalance);
        setTotalEarnings(prevEarnings);
        setTransactions((prev) => prev.filter((t) => t.id !== optimisticId));
        if (!srvSpin.backendUnavailable) {
          const fresh = await fetchMyServerAccount();
          if (fresh.ok && fresh.user) {
            setWalletBalance(fresh.user.walletBalance);
            setTotalEarnings(fresh.user.totalEarnings);
            if (typeof fresh.user.spinCredits === 'number') setSpinCredits(fresh.user.spinCredits);
            if (typeof fresh.user.totalSpinsUsed === 'number') setTotalSpinsUsed(fresh.user.totalSpinsUsed);
          }
        }
        showToast(
          srvSpin.backendUnavailable
            ? 'Spin not saved: Cloud SQL server is unreachable on this link.'
            : srvSpin.error || 'Spin ticket could not be verified by server.'
        );
      }
    });
    showToast(
      `Spin Won RM ${bonus.toFixed(2)}! Remaining tickets: ${Math.max(0, spinCredits - 1)}. Upgrade to the next paid plan for another spin.`
    );
  };

  const computeOldPlanCloseReturn = (oldPlan: InvestmentTier, unclaimedProfitToday: number) => {
    const fixedOverride =
      typeof oldPlan.closeReturnBonus === 'number' && oldPlan.closeReturnBonus > 0
        ? oldPlan.closeReturnBonus
        : null;
    if (fixedOverride !== null) {
      return Number(fixedOverride.toFixed(2));
    }
    const pct = siteConfig.planCloseReturnPercent ?? 100;
    const capitalReturn = (oldPlan.minAmount * pct) / 100;
    return Number(Math.max(0, capitalReturn + unclaimedProfitToday).toFixed(2));
  };

  const computeAutoCloseCreditForTier = (targetTier: InvestmentTier) => {
    const oldPlan = activePlanId ? tiers.find((t) => t.id === activePlanId) || null : null;
    if (!oldPlan || oldPlan.id === targetTier.id) return 0;
    if (!(oldPlan.minAmount > 0 || (oldPlan.closeReturnBonus ?? 0) > 0)) return 0;
    if (siteConfig.planCloseAutoReturnEnabled === false) return 0;
    const oldDailyCap = Number((oldPlan.maxRounds * oldPlan.taskReward).toFixed(2));
    const oldUnclaimed =
      oldPlan.minAmount > 0
        ? Math.max(0, Number((oldDailyCap - todayTaskIncome).toFixed(2)))
        : 0;
    return computeOldPlanCloseReturn(oldPlan, oldUnclaimed);
  };

  const activateOrAutoBuyTier = (tier: InvestmentTier) => {
    if (tier.locked) {
      showToast(`${tier.name} is currently locked for future release. Admin can unlock it anytime.`);
      return;
    }
    const oldPlan = activePlanId ? tiers.find((t) => t.id === activePlanId) || null : null;
    if (tier.minAmount === 0) {
      if (freeTaskUsed) {
        showToast('Free Intern plan is one-time only and already used! Please upgrade to a paid plan (R1–R3).');
        return;
      }
      if (oldPlan && oldPlan.minAmount > 0) {
        showToast('Paid members cannot downgrade to the free one-time trial plan.');
        return;
      }
    }
    const autoCloseCredit = computeAutoCloseCreditForTier(tier);
    if (walletBalance + autoCloseCredit < tier.minAmount) {
      setSelectedTierId(tier.id);
      setActiveModal('planDetails');
      return;
    }

    const isSwitchingPlan = Boolean(oldPlan && oldPlan.id !== tier.id);
    const oldDailyCap = oldPlan ? Number((oldPlan.maxRounds * oldPlan.taskReward).toFixed(2)) : 0;
    const oldUnclaimedProfit =
      oldPlan && oldPlan.minAmount > 0
        ? Math.max(0, Number((oldDailyCap - todayTaskIncome).toFixed(2)))
        : 0;
    const closeReturnAmount =
      isSwitchingPlan && oldPlan && (oldPlan.minAmount > 0 || (oldPlan.closeReturnBonus ?? 0) > 0)
        ? computeOldPlanCloseReturn(oldPlan, oldUnclaimedProfit)
        : 0;
    const isAutoReturn = siteConfig.planCloseAutoReturnEnabled !== false;
    const nowLabel = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const prevBalance = walletBalance;
    const prevEarnings = totalEarnings;
    const prevLivestock = livestockValue;
    const prevPlanId = activePlanId;
    const prevActivatedAt = planActivatedAt;
    const prevExpiresAt = planExpiresAt;
    const prevHasDeposited = hasDeposited;
    const prevRounds = feedingRoundsDone;
    const prevTodayIncome = todayTaskIncome;
    const prevClaimedToday = earningsClaimedToday;
    const prevSpins = spinCredits;
    const prevClaimedSpins = paidSpinPlanIdsClaimed;
    const invTxId = `INV-${Date.now()}`;
    const returnRecordId = `PCR-${Date.now()}`;

    setSelectedTierId(tier.id);
    mutationInFlightUntilRef.current = Date.now() + 6000;

    const balanceDelta =
      (closeReturnAmount > 0 && isAutoReturn ? closeReturnAmount : 0) - tier.minAmount;
    if (balanceDelta !== 0) {
      setWalletBalance((prev) => Number(Math.max(0, prev + balanceDelta).toFixed(2)));
    }
    if (closeReturnAmount > 0 && isAutoReturn) {
      setTotalEarnings((prev) => Number((prev + closeReturnAmount).toFixed(2)));
    }

    setLivestockValue((prev) =>
      Number(Math.max(0, prev - (oldPlan?.minAmount || 0) + tier.minAmount).toFixed(2))
    );
    const validDays = getPlanValidityDays(tier);
    const activatedMs = Date.now();
    const expiresMs = activatedMs + validDays * 86400000;
    if (tier.minAmount > 0) {
      setHasDeposited(true);
    }
    setActivePlanId(tier.id);
    setPlanActivatedAt(activatedMs);
    setPlanExpiresAt(expiresMs);
    setFeedingRoundsDone(0);
    setTodayTaskIncome(0);
    setEarningsClaimedToday(false);

    // Strictly 1 spin ticket per NEW paid plan upgrade (never daily, never free, never re-buying same plan)
    const alreadyClaimedForTier = paidSpinPlanIdsClaimed.includes(tier.id);
    const spinsAwarded =
      tier.minAmount > 0 && siteConfig.dailySpinEnabled !== false && !alreadyClaimedForTier
        ? 1
        : 0;
    if (spinsAwarded > 0) {
      setSpinCredits((prev) => prev + spinsAwarded);
      setPaidSpinPlanIdsClaimed((prev) =>
        prev.includes(tier.id) ? prev : [...prev, tier.id]
      );
    }

    void activatePlanOnServer(tier.id).then(async (srvPlan) => {
      if (srvPlan.ok && srvPlan.user) {
        setWalletBalance(srvPlan.user.walletBalance);
        setTotalEarnings(srvPlan.user.totalEarnings);
        setActivePlanId(srvPlan.user.activePlanId);
        if (srvPlan.user.activePlanId !== null || srvPlan.user.walletBalance > 0) {
          setHasDeposited(true);
        }
        if (typeof srvPlan.user.spinCredits === 'number') setSpinCredits(srvPlan.user.spinCredits);
        if (Array.isArray(srvPlan.user.paidSpinPlanIdsClaimed)) {
          setPaidSpinPlanIdsClaimed(srvPlan.user.paidSpinPlanIdsClaimed);
        }
        if (srvPlan.dailyProgress) {
          setTodayTaskIncome(srvPlan.dailyProgress.earned);
          setFeedingRoundsDone(srvPlan.dailyProgress.roundsDone);
        }
      } else {
        setWalletBalance(prevBalance);
        setTotalEarnings(prevEarnings);
        setLivestockValue(prevLivestock);
        setActivePlanId(prevPlanId);
        setPlanActivatedAt(prevActivatedAt);
        setPlanExpiresAt(prevExpiresAt);
        setHasDeposited(prevHasDeposited);
        setFeedingRoundsDone(prevRounds);
        setTodayTaskIncome(prevTodayIncome);
        setEarningsClaimedToday(prevClaimedToday);
        setSpinCredits(prevSpins);
        setPaidSpinPlanIdsClaimed(prevClaimedSpins);
        setTransactions((prev) =>
          prev.filter((t) => t.id !== invTxId && t.id !== returnRecordId)
        );
        setPlanUpgradeReturns((prev) => prev.filter((r) => r.id !== returnRecordId));
        if (srvPlan.backendUnavailable) {
          showToast('Plan not activated: Cloud SQL server is unreachable on this link.');
          return;
        }
        const fresh = await fetchMyServerAccount();
        if (fresh.ok && fresh.user) {
          setWalletBalance(fresh.user.walletBalance);
          setTotalEarnings(fresh.user.totalEarnings);
          setActivePlanId(fresh.user.activePlanId);
          setHasDeposited(fresh.user.walletBalance > 0 || fresh.user.activePlanId !== null);
          if (typeof fresh.user.spinCredits === 'number') setSpinCredits(fresh.user.spinCredits);
          if (Array.isArray(fresh.user.paidSpinPlanIdsClaimed)) {
            setPaidSpinPlanIdsClaimed(fresh.user.paidSpinPlanIdsClaimed);
          }
          if (fresh.dailyProgress) {
            setTodayTaskIncome(fresh.dailyProgress.earned);
            setFeedingRoundsDone(fresh.dailyProgress.roundsDone);
          }
        }
        showToast(srvPlan.error || 'Plan activation could not be completed on server.');
      }
    });

    const newTxList: WalletTransaction[] = [
      {
        id: invTxId,
        type: 'Investment',
        amount: tier.minAmount,
        method: tier.name,
        date: 'Just now',
        status: 'Approved',
        reference: isSwitchingPlan && oldPlan ? `Closed ${oldPlan.name}` : undefined
      }
    ];

    if (isSwitchingPlan && oldPlan && closeReturnAmount > 0) {
      const returnRecord: PlanUpgradeReturnRecord = {
        id: returnRecordId,
        userId: userProfile.memberId,
        fullName: userProfile.fullName,
        oldPlanId: oldPlan.id,
        oldPlanName: oldPlan.name,
        oldPlanAmount: oldPlan.minAmount,
        unclaimedProfit: oldUnclaimedProfit,
        newPlanId: tier.id,
        newPlanName: tier.name,
        returnAmount: closeReturnAmount,
        status: isAutoReturn ? 'auto-returned' : 'pending',
        mode: isAutoReturn ? 'auto' : 'admin',
        note: isAutoReturn
          ? `Auto-returned on closing ${oldPlan.name} -> ${tier.name}`
          : `Pending Admin release after closing ${oldPlan.name} -> ${tier.name}`,
        createdAt: nowLabel,
        processedAt: isAutoReturn ? nowLabel : undefined
      };
      setPlanUpgradeReturns((prev) => [returnRecord, ...prev]);

      newTxList.unshift({
        id: returnRecordId,
        type: 'Plan Close Return',
        amount: closeReturnAmount,
        method: `${oldPlan.name} Closed`,
        date: 'Just now',
        status: isAutoReturn ? 'Approved' : 'Pending',
        reference: returnRecordId
      });
    }

    setTransactions((prev) => [...newTxList, ...prev]);
    setActiveModal(null);

    const spinMsg =
      spinsAwarded > 0 ? ` +${spinsAwarded} VIP Spin ticket${spinsAwarded > 1 ? 's' : ''} unlocked!` : '';
    const validMsg = ` Valid until ${formatValidDate(expiresMs)} (${validDays} ${validDays === 1 ? 'day' : 'days'}).`;
    if (isSwitchingPlan && oldPlan && closeReturnAmount > 0) {
      if (isAutoReturn) {
        showToast(
          `${oldPlan.name} closed! RM ${closeReturnAmount.toFixed(2)} return bonus auto-credited & ${tier.name} activated.${validMsg}${spinMsg}`
        );
      } else {
        showToast(
          `${oldPlan.name} closed! RM ${closeReturnAmount.toFixed(2)} return bonus sent to Admin. ${tier.name} is now active.${validMsg}${spinMsg}`
        );
      }
    } else {
      showToast(
        `${tier.name} activated! ${tier.maxRounds} daily tasks (RM ${(tier.maxRounds * tier.taskReward).toFixed(2)}/day) ready.${validMsg}${spinMsg}`
      );
    }
  };

  const handlePlanCardClick = (tier: InvestmentTier) => {
    setSelectedTierId(tier.id);
    if (activePlanId === tier.id) {
      setActiveModal('planDetails');
      return;
    }
    if (tier.locked) {
      showToast(`${tier.name} is locked right now (coming soon).`);
      setActiveModal('planDetails');
      return;
    }
    const currentlyActivePlan = activePlanId ? tiers.find((t) => t.id === activePlanId) || null : null;
    const isSwitchingPaidPlan = Boolean(currentlyActivePlan && currentlyActivePlan.minAmount > 0);
    // If switching from an active paid plan, show Plan Details with Old Plan Close Return summary first
    if (!isSwitchingPaidPlan && tier.minAmount > 0 && walletBalance >= tier.minAmount) {
      activateOrAutoBuyTier(tier);
      return;
    }
    setActiveModal('planDetails');
  };

  const handleConfirmInvestment = () => {
    if (!selectedTier) return;
    if (selectedTier.locked) {
      showToast(`${selectedTier.name} is currently locked for future release.`);
      return;
    }
    const autoCloseCredit = computeAutoCloseCreditForTier(selectedTier);
    if (walletBalance + autoCloseCredit < selectedTier.minAmount) {
      showToast(
        `Insufficient wallet balance! Need RM ${Math.max(
          0,
          selectedTier.minAmount - walletBalance - autoCloseCredit
        ).toFixed(2)} more.`
      );
      return;
    }
    activateOrAutoBuyTier(selectedTier);
  };

  const enabledGateways = gateways.filter((g) => g.enabled);
  const activeGateway =
    enabledGateways.find((g) => g.id === selectedGatewayId) || enabledGateways[0] || gateways[0];

  const boundForActiveGateway = activeGateway
    ? userProfile.boundAccounts.find((b) => b.gatewayId === activeGateway.id) || null
    : null;

  const handleSaveProfileInfo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = profileNameInput.trim();
    const cleanEmail = profileEmailInput.trim();
    const cleanPhone = profilePhoneInput.trim();

    if (!cleanName) {
      showToast('Please enter your full name.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast('Please enter a valid email address.');
      return;
    }

    setUserProfile((prev) => ({
      ...prev,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone || prev.phone
    }));
    showToast('Profile & email settings saved!');
  };

  const handleChangeLoginPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentLoginPass !== userProfile.loginPassword) {
      showToast('Current login password is incorrect.');
      return;
    }
    if (newLoginPass.trim().length < 4) {
      showToast('New login password must be at least 4 characters.');
      return;
    }
    if (newLoginPass !== confirmLoginPass) {
      showToast('New login passwords do not match.');
      return;
    }
    const srvPassRes = await changeUserPasswordOnServer(currentLoginPass, newLoginPass);
    if (!srvPassRes.ok) {
      showToast(srvPassRes.error || 'Could not update password on server.');
      return;
    }
    setUserProfile((prev) => ({ ...prev, loginPassword: newLoginPass }));
    setManagedUsers((prev) =>
      prev.map((u) => (u.id === userProfile.memberId ? { ...u, loginPassword: newLoginPass } : u))
    );
    setCurrentLoginPass('');
    setNewLoginPass('');
    setConfirmLoginPass('');
    showToast('Login password updated successfully!');
  };

  const handleSaveFundPasswordDirect = (
    currentPass: string,
    newPass: string,
    confirmPass: string
  ): boolean => {
    if (userProfile.fundPassword && currentPass !== userProfile.fundPassword) {
      showToast(
        tr(lang, 'Current fund password is incorrect.', 'Kata laluan dana semasa tidak tepat.')
      );
      return false;
    }
    if (newPass.trim().length < 4) {
      showToast(
        tr(
          lang,
          'Fund password must be at least 4 characters.',
          'Kata laluan dana mesti sekurang-kurangnya 4 aksara.'
        )
      );
      return false;
    }
    if (newPass !== confirmPass) {
      showToast(
        tr(lang, 'New fund passwords do not match.', 'Kata laluan dana baru tidak sepadan.')
      );
      return false;
    }
    const wasEmpty = !userProfile.fundPassword;
    setUserProfile((prev) => ({ ...prev, fundPassword: newPass }));
    setCurrentFundPass('');
    setNewFundPass('');
    setConfirmFundPass('');
    showToast(
      wasEmpty
        ? tr(lang, 'Fund password set successfully!', 'Kata laluan dana berjaya ditetapkan!')
        : tr(lang, 'Fund password updated successfully!', 'Kata laluan dana berjaya dikemaskini!')
    );
    if (wasEmpty && userProfile.boundAccounts.length === 0) {
      window.setTimeout(() => {
        setWithdrawTipKind('no_bank_card');
      }, 250);
    }
    return true;
  };

  const handleChangeFundPassword = (e: React.FormEvent) => {
    e.preventDefault();
    handleSaveFundPasswordDirect(currentFundPass, newFundPass, confirmFundPass);
  };

  const handleSaveRealName = (verifiedName: string) => {
    const clean = verifiedName.trim();
    if (clean.length < 2) return;
    setUserProfile((prev) => ({
      ...prev,
      realName: clean,
      realNameVerified: true
    }));
    setBindAccountName(clean);
    showToast(
      tr(
        lang,
        'Real-name authentication completed!',
        'Pengesahan nama sebenar berjaya dilengkapkan!'
      )
    );
  };

  const handleBindPaymentAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (siteConfig.allowBankBinding === false) {
      showToast('Bank & E-Wallet binding changes are temporarily paused by Admin.');
      return;
    }
    if (!userProfile.realNameVerified) {
      showToast(
        tr(
          lang,
          'Please complete real-name authentication before adding a bank card.',
          'Sila lengkapkan pengesahan nama sebenar sebelum menambah kad bank.'
        )
      );
      setShowRealNameModal(true);
      return;
    }
    const existingBoundIds = new Set(userProfile.boundAccounts.map((b) => b.gatewayId));
    const preferredGateway = enabledGateways.find((g) => g.id === bindGatewayId);
    const targetGateway =
      preferredGateway && !existingBoundIds.has(preferredGateway.id)
        ? preferredGateway
        : enabledGateways.find((g) => !existingBoundIds.has(g.id)) || preferredGateway || null;
    if (!targetGateway) {
      showToast('No payment gateway is available to bind.');
      return;
    }
    if (existingBoundIds.has(targetGateway.id)) {
      showToast(
        `${targetGateway.name} is already bound and locked. Please choose another gateway.`
      );
      return;
    }
    const cleanHolder = (userProfile.realName || bindAccountName).trim();
    const cleanNumber = bindAccountNumber.replace(/\s+/g, ' ').trim();
    const cleanDigitsOnly = cleanNumber.replace(/[^A-Za-z0-9]/g, '');
    const chosenBankName = bindBankName.trim() || targetGateway.bankName || targetGateway.name;
    if (!cleanHolder || cleanDigitsOnly.length < 4) {
      showToast('Enter valid recipient full name and account/eWallet number (min 4 digits).');
      return;
    }

    const boundAt = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const newBinding: BoundPaymentAccount = {
      id: `BND-${Date.now()}`,
      gatewayId: targetGateway.id,
      gatewayName: targetGateway.name,
      provider: targetGateway.provider,
      bankName: chosenBankName,
      accountName: cleanHolder,
      accountNumber: cleanNumber,
      boundAt
    };

    const nextBound = [...userProfile.boundAccounts, newBinding];
    setUserProfile((prev) => ({
      ...prev,
      boundAccounts: nextBound
    }));
    setBindAccountNumber('');
    setSelectedBoundAccId(newBinding.id);
    setSelectedGatewayId(targetGateway.id);
    setWithdrawAccountName(cleanHolder);
    setWithdrawAccountNumber(cleanNumber);

    const boundIds = new Set(nextBound.map((b) => b.gatewayId));
    const nextFreeGw = enabledGateways.find((g) => !boundIds.has(g.id));
    if (nextFreeGw) {
      setBindGatewayId(nextFreeGw.id);
    }
    showToast(`${chosenBankName} bound & locked! Ready for withdrawal.`);
  };

  const handleWalletSubmit = (overrideMode?: 'recharge' | 'withdraw') => {
    const activeMode = overrideMode || walletMode;
    const val = parseFloat(amountInput);
    const allowedPresets =
      activeMode === 'recharge' ? FIXED_DEPOSIT_PRESETS : FIXED_WITHDRAW_PRESETS;
    const isExactPreset = allowedPresets.some((p) => Math.abs(Number(p) - val) < 0.001);
    if (isNaN(val) || val <= 0 || !isExactPreset) {
      showToast(
        activeMode === 'recharge'
          ? 'Custom amount disabled. Please select one of the fixed deposit amounts.'
          : 'Custom amount disabled. Please select one of the fixed withdrawal amounts.'
      );
      return;
    }

    if (activeMode === 'recharge') {
      if (siteConfig.allowDeposits === false) {
        showToast('Deposits are temporarily paused by Admin. Please check back soon.');
        return;
      }
      if (val < siteConfig.minDeposit) {
        showToast(`Minimum deposit is RM ${siteConfig.minDeposit.toFixed(2)}.`);
        return;
      }
      if (!activeGateway) {
        showToast('No payment gateway is enabled right now.');
        return;
      }
      // Open dedicated Payment Process Page with QR, countdown timer & auto-filled amount
      const orderId = `RGF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      setPendingPaymentOrder({
        orderId,
        amount: val,
        gatewayId: activeGateway.id
      });
      navigateTo('payment');
      return;
    }

    // Withdraw flow
    const chosenBoundAcc = selectedBoundAccId
      ? userProfile.boundAccounts.find((b) => b.id === selectedBoundAccId) || null
      : null;
    const activeBoundAcc = chosenBoundAcc || boundForActiveGateway || userProfile.boundAccounts[0] || null;
    const methodLabel = activeBoundAcc ? activeBoundAcc.gatewayName : (activeGateway ? activeGateway.name : 'DuitNow / Bank Transfer');
    const holderName = activeBoundAcc
      ? activeBoundAcc.accountName
      : withdrawAccountName.trim();
    const accountNum = activeBoundAcc
      ? activeBoundAcc.accountNumber
      : withdrawAccountNumber.trim();
    const nowStamp = new Date().toLocaleString('en-GB', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

    if (!siteConfig.allowWithdrawals) {
      showToast('Withdrawals are temporarily paused by Admin.');
      return;
    }
    if (closedDayStatus.withdrawBlocked) {
      showToast(closedDayStatus.message);
      return;
    }
    if (withdrewToday) {
      showToast('Daily limit reached: You can only withdraw once per day. Please try again tomorrow (MYT).');
      return;
    }
    if (!userProfile.fundPassword) {
      setWithdrawTipKind('no_fund_password');
      return;
    }
    if (!holderName || !accountNum) {
      setWithdrawTipKind('no_bank_card');
      return;
    }
    if (val < siteConfig.minWithdraw) {
      showToast(`Minimum withdrawal is RM ${siteConfig.minWithdraw.toFixed(2)}.`);
      return;
    }
    if (val > walletBalance) {
      showToast('Insufficient wallet balance for withdrawal.');
      return;
    }
    if (!withdrawFundPassword.trim()) {
      showToast('Please enter your fund password.');
      return;
    }
    if (withdrawFundPassword !== userProfile.fundPassword) {
      showToast('Incorrect fund password. Check My → Profile Settings.');
      return;
    }

    const reqId = `REQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const payoutRef = `${activeBoundAcc?.bankName || methodLabel} · ${holderName} · ${accountNum}`;
    const newWithdrawReq: DepositWithdrawRequest = {
      id: reqId,
      userId: userProfile.memberId,
      userName: userProfile.fullName,
      userPhone: userProfile.phone,
      type: 'withdraw',
      amount: val,
      method: methodLabel,
      status: 'pending',
      date: nowStamp,
      dateKey: getMalaysiaDateKey(),
      reference: payoutRef
    };
    const prevWalletSnapshot = walletBalance;
    mutationInFlightUntilRef.current = Date.now() + 6000;
    setWalletBalance((prev) => Math.max(0, Number((prev - val).toFixed(2))));
    const nextWithdrawReqs = [newWithdrawReq, ...requests];
    setRequests(nextWithdrawReqs);
    void saveRequestToServerDetailed(newWithdrawReq).then((srvRes) => {
      if (srvRes.ok) {
        if (typeof srvRes.walletBalance === 'number' && Number.isFinite(srvRes.walletBalance)) {
          setWalletBalance(srvRes.walletBalance);
        }
        return;
      }
      // Roll back local UI on ANY server failure so withdrawals never save only in browser storage
      setWalletBalance(prevWalletSnapshot);
      setRequests((prev) => prev.filter((r) => r.id !== reqId));
      setTransactions((prev) => prev.filter((tx) => tx.id !== reqId));
      showToast(
        srvRes.backendUnavailable
          ? 'Withdrawal not saved: Cloud SQL server is unreachable on this link.'
          : srvRes.error || 'Withdrawal rejected by server. Please sign in and retry.'
      );
    });
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({ type: 'requests_sync', requests: nextWithdrawReqs });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
    setTransactions((prev) => [
      {
        id: reqId,
        type: 'Withdraw',
        amount: val,
        method: methodLabel,
        date: nowStamp,
        status: 'Pending',
        reference: payoutRef
      },
      ...prev
    ]);
    setWithdrawFundPassword('');
    showToast(`Withdrawal of RM ${val.toFixed(2)} submitted for Admin review!`);
    navigateTo('profile');
  };

  const handleCompleteGatewayPayment = (
    gateway: PaymentGateway,
    referenceNote: string,
    mode: 'completed' | 'pending' = 'pending',
    receiptImage?: string
  ): string | null => {
    if (!pendingPaymentOrder) return null;
    const duplicateForOrder = requests.find(
      (r) => r.orderId === pendingPaymentOrder.orderId && r.type === 'deposit' && r.status !== 'rejected'
    );
    if (duplicateForOrder) {
      showToast('Deposit proof for this order is already submitted and being tracked.');
      return duplicateForOrder.id;
    }
    const val = pendingPaymentOrder.amount;
    const refText = referenceNote.trim();
    const hasProof = refText.length >= 6 || Boolean(receiptImage);
    if (!hasProof) {
      showToast('Payment proof required: upload receipt screenshot or enter Reference No.');
      return null;
    }

    const displayRef = refText || `RECEIPT-${pendingPaymentOrder.orderId}`;
    const nowStamp = new Date().toLocaleString('en-GB', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
    const reqId = `REQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const nextReq: DepositWithdrawRequest = {
      id: reqId,
      orderId: pendingPaymentOrder.orderId,
      userId: userProfile.memberId,
      userName: userProfile.fullName,
      userPhone: userProfile.phone,
      type: 'deposit',
      amount: val,
      method: gateway.name,
      status: 'pending',
      date: nowStamp,
      dateKey: getMalaysiaDateKey(),
      reference: displayRef,
      receiptImage
    };
    knownReqStatusRef.current.set(reqId, 'pending');
    const nextReqs = [nextReq, ...requests];
    setRequests(nextReqs);
    void saveRequestToServerDetailed(nextReq).then((srvRes) => {
      if (srvRes.ok) return;
      // Never keep deposit requests only in browser storage when Cloud SQL rejects or is unreachable
      knownReqStatusRef.current.delete(reqId);
      setRequests((prev) => prev.filter((r) => r.id !== reqId));
      setTransactions((prev) => prev.filter((tx) => tx.id !== reqId));
      showToast(
        srvRes.backendUnavailable
          ? 'Deposit not saved: Cloud SQL server is unreachable on this link. Please use the live website URL.'
          : srvRes.error || 'Deposit request was rejected by server.'
      );
    });
    setTransactions((prev) => [
      {
        id: reqId,
        type: 'Recharge',
        amount: val,
        method: gateway.name,
        date: nowStamp,
        status: 'Pending',
        reference: displayRef
      },
      ...prev
    ]);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
        ch.postMessage({ type: 'requests_sync', requests: nextReqs });
        ch.close();
      }
    } catch {
      // ignore broadcast errors
    }
    showToast(`Proof submitted for RM ${val.toFixed(2)}. Tracking settlement live!`);
    return reqId;
  };

  // ==================== SERVER-AUTHORITATIVE MERCHANT PAYMENT SYNC ====================
  const handleServerOrderPaid = (order: ServerMerchantOrder) => {
    if (order.status !== 'paid') return;
    if (creditedOrderIdsRef.current.has(order.orderId)) return;

    const existingReq = requests.find(
      (r) => r.orderId === order.orderId && r.type === 'deposit'
    );
    const alreadyCredited = Boolean(
      existingReq?.status === 'approved' || order.userWalletCreditedAt
    );

    const nowStamp = new Date().toLocaleString('en-GB', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
    const reqId = existingReq?.id || order.requestId || `REQ-${Date.now()}`;

    if (!alreadyCredited) {
      creditedOrderIdsRef.current.add(order.orderId);
      const orderUserLower = order.userId.toLowerCase();
      const isCurrentActiveMember =
        orderUserLower === userProfile.memberId.toLowerCase() && !activeUserDeleted;
      let updatedBal: number | undefined;
      if (isCurrentActiveMember) {
        updatedBal = Number((walletBalance + order.amount).toFixed(2));
        setWalletBalance((prev) => Number((prev + order.amount).toFixed(2)));
        setHasDeposited(true);
      } else {
        const target = managedUsers.find((u) => u.id.toLowerCase() === orderUserLower);
        updatedBal = target
          ? Number((target.walletBalance + order.amount).toFixed(2))
          : undefined;
      }
      setManagedUsers((prev) =>
        prev.map((u) =>
          u.id.toLowerCase() === orderUserLower
            ? { ...u, walletBalance: Number((u.walletBalance + order.amount).toFixed(2)) }
            : u
        )
      );

      const nextReqs: DepositWithdrawRequest[] = existingReq
        ? requests.map((r) =>
            r.id === existingReq.id ? { ...r, status: 'approved' as const } : r
          )
        : [
            {
              id: reqId,
              orderId: order.orderId,
              userId: order.userId,
              type: 'deposit',
              amount: order.amount,
              method: order.gatewayName,
              status: 'approved',
              date: nowStamp,
              reference: order.reference
            },
            ...requests
          ];

      setRequests((prev) => {
        const found = prev.find(
          (r) =>
            (order.orderId && r.orderId === order.orderId && r.type === 'deposit') ||
            r.id === reqId
        );
        if (found) {
          return prev.map((r) =>
            r.id === found.id ? { ...r, status: 'approved' as const } : r
          );
        }
        return [
          {
            id: reqId,
            orderId: order.orderId,
            userId: order.userId,
            type: 'deposit',
            amount: order.amount,
            method: order.gatewayName,
            status: 'approved',
            date: nowStamp,
            reference: order.reference
          },
          ...prev
        ];
      });
      setTransactions((prev) => {
        const hasTx = prev.some((t) => t.id === reqId);
        if (hasTx) {
          return prev.map((t) =>
            t.id === reqId ? { ...t, status: 'Approved' as const } : t
          );
        }
        return [
          {
            id: reqId,
            type: 'Recharge',
            amount: order.amount,
            method: order.gatewayName,
            date: nowStamp,
            status: 'Approved',
            reference: order.reference
          },
          ...prev
        ];
      });

      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
          ch.postMessage({
            type: 'requests_sync',
            requests: nextReqs,
            approvedReqId: reqId,
            approvedUserId: order.userId,
            newWalletBalance: updatedBal
          });
          ch.close();
        }
      } catch {
        // ignore broadcast errors
      }

      void ackServerOrderCredit(order.orderId);
      if (isCurrentActiveMember) {
        void fetchMyServerAccount().then((accRes) => {
          if (
            accRes.ok &&
            accRes.user &&
            accRes.user.id.toLowerCase() === userProfile.memberId.toLowerCase()
          ) {
            setWalletBalance(accRes.user.walletBalance);
            setHasDeposited(accRes.user.walletBalance > 0 || accRes.user.activePlanId !== null);
            setManagedUsers((prev) => mergeServerAndLocalUsers([accRes.user!], prev));
          }
        });
      }
      showToast(
        `Payment confirmed! +RM ${order.amount.toFixed(2)} credited via ${order.gatewayName}.`
      );
    }
  };

  const handleServerOrderSynced = (order: ServerMerchantOrder) => {
    if (order.status === 'paid') {
      handleServerOrderPaid(order);
      if (merchantAdminToken) {
        void handleRefreshServerUsers(true);
      }
      return;
    }
    if (order.status === 'rejected') {
      const existingReq = requests.find(
        (r) => r.orderId === order.orderId && r.type === 'deposit'
      );
      if (existingReq && existingReq.status === 'pending') {
        const nextReqs = requests.map((r) =>
          r.id === existingReq.id ? { ...r, status: 'rejected' as const } : r
        );
        setRequests(nextReqs);
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === existingReq.id ? { ...tx, status: 'Rejected' as const } : tx
          )
        );
      }
    }
  };

  // ==================== ADMIN ACTION HANDLERS ====================
  const handleApproveRequest = (reqId: string, tokenOverride?: string) => {
    const req = requests.find((r) => r.id === reqId);
    if (!req || req.status !== 'pending') return;

    const reqUserIdLower = req.userId.toLowerCase();
    const existingTarget = managedUsers.find(
      (u) =>
        u.id.toLowerCase() === reqUserIdLower ||
        (req.userPhone && phoneNumbersMatch(u.phone || '', req.userPhone))
    );
    let updatedBal: number | undefined;
    if (req.type === 'deposit') {
      if (req.userId.toLowerCase() === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
        updatedBal = Number((walletBalance + req.amount).toFixed(2));
        mutationInFlightUntilRef.current = Date.now() + 8000;
      } else if (existingTarget) {
        updatedBal = Number((existingTarget.walletBalance + req.amount).toFixed(2));
      } else {
        updatedBal = Number(req.amount.toFixed(2));
      }
    }

    const fallbackMember: ManagedUser = existingTarget
      ? {
          ...existingTarget,
          walletBalance: updatedBal ?? existingTarget.walletBalance
        }
      : {
          id: req.userId,
          fullName: req.userName || req.userId,
          email: '',
          phone: req.userPhone || '+60',
          walletBalance: updatedBal ?? 0,
          totalEarnings: 0,
          activePlanId: null,
          status: 'active',
          createdAt: req.date || 'Approved Request'
        };

    const commitLocalApproval = (authoritativeUser?: ManagedUser | null) => {
      const finalBal =
        authoritativeUser && typeof authoritativeUser.walletBalance === 'number'
          ? authoritativeUser.walletBalance
          : updatedBal;

      const nextReqs = requests.map((r) =>
        r.id === reqId ? { ...r, status: 'approved' as const } : r
      );
      const nextTxs = transactions.map((tx) =>
        tx.id === reqId ? { ...tx, status: 'Approved' as const } : tx
      );
      setRequests(nextReqs);
      setTransactions(nextTxs);

      if (req.type === 'deposit' && typeof finalBal === 'number') {
        if (
          (req.userId.toLowerCase() === userProfile.memberId.toLowerCase() ||
            authoritativeUser?.id.toLowerCase() === userProfile.memberId.toLowerCase()) &&
          !activeUserDeleted
        ) {
          setWalletBalance(finalBal);
          setHasDeposited(true);
        }

        if (authoritativeUser) {
          setManagedUsers((prev) => mergeServerAndLocalUsers([authoritativeUser], prev));
        } else {
          setManagedUsers((prev) => {
            const exists = prev.some((u) => u.id.toLowerCase() === reqUserIdLower);
            if (!exists) return [fallbackMember, ...prev];
            return prev.map((u) =>
              u.id.toLowerCase() === reqUserIdLower ? { ...u, walletBalance: finalBal } : u
            );
          });
        }

        try {
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
            ch.postMessage({
              type: 'requests_sync',
              requests: nextReqs,
              approvedReqId: reqId,
              approvedUserId: authoritativeUser?.id || req.userId,
              newWalletBalance: finalBal
            });
            ch.close();
          }
        } catch {
          // ignore broadcast errors
        }
        showToast(
          `Approved deposit RM ${req.amount.toFixed(2)}! Client wallet updated to RM ${finalBal.toFixed(
            2
          )} on Cloud SQL.`
        );
      } else {
        if (authoritativeUser) {
          setManagedUsers((prev) => mergeServerAndLocalUsers([authoritativeUser], prev));
          if (authoritativeUser.id.toLowerCase() === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
            setWalletBalance(authoritativeUser.walletBalance);
          }
        }
        showToast(`Approved withdrawal RM ${req.amount.toFixed(2)}.`);
      }
    };

    const syncApprovalToServer = async () => {
      let activeTok = tokenOverride || merchantAdminToken;
      const st = await fetchMerchantAdminStatus(activeTok);
      if (!st) {
        setServerStatusInfo((prev) => ({ ...prev, checked: true, reachable: false }));
        const errInfo = getLastMerchantAdminStatusError();
        showToast(
          typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
            ? 'Offline Preview Link: Cannot add client RM from this static preview link. Open the live server Admin URL.'
            : errInfo?.error && (!errInfo.isHtml || errInfo.code === 'CF_RATE_LIMITED')
            ? errInfo.error
            : `Backend API is unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}. Check Cloudflare D1 binding "DB" (rgffarm-db).`
        );
        return;
      }
      if (!activeTok && st.authenticated) {
        activeTok = 'cookie-session';
        setMerchantAdminToken('cookie-session');
      }
      if (!activeTok || !st.authenticated) {
        openServerUnlockForAction({ type: 'approve', reqId }, Boolean(st.claimed));
        return;
      }

      // Authoritative sequential server resolve (never race /approve + /resolve concurrently!)
      let res = await resolveAdminRequestOnServer(activeTok, reqId, 'approved');
      if (!res.ok && res.status === 404) {
        const importTarget: ManagedUser = existingTarget
          ? existingTarget
          : { ...fallbackMember, walletBalance: 0 };
        await importAdminUsersToServer(activeTok, [importTarget], [req]);
        res = await resolveAdminRequestOnServer(activeTok, reqId, 'approved');
      }

      if (res.ok) {
        knownServerReqIdsRef.current.add(reqId);
        autoPushedReqIdsRef.current.add(reqId);
        if (res.user) {
          knownServerUserIdsRef.current.add(res.user.id);
          autoPushedUserIdsRef.current.add(res.user.id);
        }
        commitLocalApproval(res.user || null);
        await handleRefreshServerUsers(true);
        return;
      }

      // Fallback if request was tracked only as a server order
      if (req.type === 'deposit' && req.orderId) {
        const ordRes = await approveAdminServerOrder(activeTok, req.orderId);
        if (ordRes.ok) {
          knownServerReqIdsRef.current.add(reqId);
          autoPushedReqIdsRef.current.add(reqId);
          commitLocalApproval(ordRes.user || null);
          await handleRefreshServerUsers(true);
          return;
        }
      }

      showToast(res.error || 'Cloud SQL approval failed. Please retry or check server sync.');
    };

    void syncApprovalToServer();
  };

  const handleRejectRequest = (reqId: string, tokenOverride?: string) => {
    const req = requests.find((r) => r.id === reqId);
    if (!req || req.status !== 'pending') return;

    const reqUserIdLower = req.userId.toLowerCase();
    const existingTarget = managedUsers.find((u) => u.id.toLowerCase() === reqUserIdLower);
    const refundedBal =
      req.type === 'withdraw'
        ? req.userId.toLowerCase() === userProfile.memberId.toLowerCase() && !activeUserDeleted
          ? Number((walletBalance + req.amount).toFixed(2))
          : existingTarget
          ? Number((existingTarget.walletBalance + req.amount).toFixed(2))
          : Number(req.amount.toFixed(2))
        : undefined;

    const fallbackMember: ManagedUser = existingTarget
      ? { ...existingTarget, walletBalance: refundedBal ?? existingTarget.walletBalance }
      : {
          id: req.userId,
          fullName: req.userName || req.userId,
          email: '',
          phone: req.userPhone || '+60',
          walletBalance: refundedBal ?? 0,
          totalEarnings: 0,
          activePlanId: null,
          status: 'active',
          createdAt: req.date || 'Refunded Request'
        };

    const commitLocalReject = (authoritativeUser?: ManagedUser | null) => {
      const nextReqs = requests.map((r) =>
        r.id === reqId ? { ...r, status: 'rejected' as const } : r
      );
      setRequests(nextReqs);
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === reqId ? { ...tx, status: 'Rejected' } : tx))
      );

      if (req.type === 'withdraw') {
        const finalBal =
          authoritativeUser && typeof authoritativeUser.walletBalance === 'number'
            ? authoritativeUser.walletBalance
            : refundedBal;
        if (typeof finalBal === 'number') {
          if (req.userId.toLowerCase() === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
            setWalletBalance(finalBal);
          }
          setManagedUsers((prev) => {
            const exists = prev.some((u) => u.id.toLowerCase() === reqUserIdLower);
            if (!exists) return [authoritativeUser || fallbackMember, ...prev];
            return prev.map((u) =>
              u.id.toLowerCase() === reqUserIdLower ? { ...u, walletBalance: finalBal } : u
            );
          });
        }
      }
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
          ch.postMessage({
            type: 'requests_sync',
            requests: nextReqs,
            rejectedReqId: reqId
          });
          ch.close();
        }
      } catch {
        // ignore broadcast errors
      }
      showToast(
        req.type === 'withdraw'
          ? `Rejected withdrawal RM ${req.amount.toFixed(2)} & refunded wallet on Cloud SQL.`
          : `Rejected deposit request ${req.id} on Cloud SQL.`
      );
    };

    const syncRejectToServer = async () => {
      let activeTok = tokenOverride || merchantAdminToken;
      const st = await fetchMerchantAdminStatus(activeTok);
      if (!st) {
        setServerStatusInfo((prev) => ({ ...prev, checked: true, reachable: false }));
        const errInfo = getLastMerchantAdminStatusError();
        showToast(
          typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
            ? 'Offline Preview Link: Open the live server Admin URL so rejections save to Cloud SQL.'
            : errInfo?.error && (!errInfo.isHtml || errInfo.code === 'CF_RATE_LIMITED')
            ? errInfo.error
            : `Backend API is unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}. Check Cloudflare D1 binding "DB" (rgffarm-db).`
        );
        return;
      }
      if (!activeTok && st.authenticated) {
        activeTok = 'cookie-session';
        setMerchantAdminToken('cookie-session');
      }
      if (!activeTok || !st.authenticated) {
        openServerUnlockForAction({ type: 'reject', reqId }, Boolean(st.claimed));
        return;
      }
      let res = await resolveAdminRequestOnServer(activeTok, reqId, 'rejected');
      if (!res.ok && res.status === 404) {
        const importTarget: ManagedUser = existingTarget
          ? existingTarget
          : { ...fallbackMember, walletBalance: 0 };
        await importAdminUsersToServer(activeTok, [importTarget], [req]);
        res = await resolveAdminRequestOnServer(activeTok, reqId, 'rejected');
      }
      if (res.ok) {
        knownServerReqIdsRef.current.add(reqId);
        autoPushedReqIdsRef.current.add(reqId);
        commitLocalReject(res.user || null);
        await handleRefreshServerUsers(true);
        return;
      }
      showToast(res.error || 'Cloud SQL rejection failed. Refresh & retry.');
    };
    void syncRejectToServer();
  };

  const handleSubmitInlineServerUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const pass = inlineUnlockPass.trim();
    if (pass.length < 4) {
      setInlineUnlockError('Enter at least 4 characters.');
      return;
    }
    setInlineUnlockBusy(true);
    setInlineUnlockError('');
    try {
      const st = await fetchMerchantAdminStatus();
      if (!st) {
        setServerStatusInfo((prev) => ({ ...prev, checked: true, reachable: false }));
        setInlineUnlockError(
          typeof window !== 'undefined' && window.location.hostname.includes('ais-pre-')
            ? 'Offline Preview Link: Open the live server Admin URL to unlock Cloud SQL.'
            : `Backend API (/api) is unreachable on ${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}. Ensure your host runs npm run start (Node server.ts), not static-only files.`
        );
        return;
      }
      const authRes = !st.claimed
        ? await claimMerchantAdminPassword(pass)
        : await loginMerchantAdmin(pass);
      if (!authRes.ok || !authRes.token) {
        setInlineUnlockError(authRes.error || 'Incorrect Server Admin password.');
        return;
      }
      const tok = authRes.token;
      setMerchantAdminToken(tok);
      setServerStatusInfo({ checked: true, reachable: true, claimed: true });
      setInlineUnlockPass('');
      setShowInlineServerUnlockModal(false);

      // Push all local & Google-synced users/requests/messages straight into Cloud SQL right away
      await importAdminUsersToServer(
        tok,
        managedUsersLatestRef.current,
        requestsLatestRef.current,
        supportMessagesLatestRef.current
      ).catch(() => undefined);

      const pendingAction = pendingAdminServerActionRef.current;
      pendingAdminServerActionRef.current = null;
      if (pendingAction?.type === 'approve' && pendingAction.reqId) {
        handleApproveRequest(pendingAction.reqId, tok);
      } else if (pendingAction?.type === 'reject' && pendingAction.reqId) {
        handleRejectRequest(pendingAction.reqId, tok);
      } else if (pendingAction?.type === 'save_cms') {
        void handleSaveCmsContent(pendingAction.nextCfg, false, tok);
      } else if (pendingAction?.type === 'save_controls') {
        void handleSaveSiteControls(pendingAction.nextCfg, false, tok);
      } else {
        showToast('Cloud SQL Server Admin unlocked! All live users & requests synced.');
        void handleRefreshServerUsers(true);
      }
    } finally {
      setInlineUnlockBusy(false);
    }
  };

  const ensureCloudSqlUnlockedForEdit = (): boolean => {
    if (merchantAdminToken) return true;
    if (!serverStatusInfo.checked || serverStatusInfo.reachable) {
      openServerUnlockForAction(null, serverStatusInfo.claimed);
      showToast('Unlock Cloud SQL Admin first so changes save across all devices.');
      return false;
    }
    return true;
  };

  const persistAdminContentSliceNow = (patch: Record<string, unknown>) => {
    if (!merchantAdminToken) return;
    void saveAdminAppContent(merchantAdminToken, patch).then((res) => {
      if (res.ok) {
        setCmsSyncedAt(
          new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
        );
      } else {
        showToast(res.error || 'Could not save change to Cloud SQL right now.');
      }
    });
  };

  const handleAdminCreditDebit = (amount: number, mode: 'credit' | 'debit', targetUserId?: string) => {
    if (amount <= 0) {
      showToast('Enter a valid amount above 0.');
      return;
    }
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uid = targetUserId || userProfile.memberId;
    const uidLower = uid.toLowerCase();
    if (uidLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
      const nextBal =
        mode === 'credit'
          ? Number((walletBalance + amount).toFixed(2))
          : Number(Math.max(0, walletBalance - amount).toFixed(2));
      setWalletBalance(nextBal);
      if (mode === 'credit') {
        setHasDeposited(true);
      }
      setTransactions((prev) => [
        {
          id: `ADM-${Date.now()}`,
          type: mode === 'credit' ? 'Admin Credit' : 'Admin Debit',
          amount,
          method: mode === 'credit' ? 'Admin Manual Credit' : 'Admin Manual Debit',
          date: 'Admin',
          status: 'Approved'
        },
        ...prev
      ]);
      let snapshotForServer: ManagedUser | null = null;
      setManagedUsers((prev) =>
        prev.map((u) => {
          if (u.id.toLowerCase() !== uidLower) return u;
          const updatedUser = { ...u, walletBalance: nextBal };
          snapshotForServer = updatedUser;
          return updatedUser;
        })
      );
      if (merchantAdminToken) {
        void patchAdminUserOnServer(merchantAdminToken, uid, { walletBalance: nextBal }).then(
          async (res) => {
            if (!res.ok) {
              if (snapshotForServer) {
                await importAdminUsersToServer(merchantAdminToken, [snapshotForServer], []);
                const retry = await patchAdminUserOnServer(merchantAdminToken, uid, {
                  walletBalance: nextBal
                });
                if (!retry.ok) {
                  showToast(retry.error || 'Could not save balance change to Cloud SQL.');
                }
              } else {
                showToast(res.error || 'Could not save balance change to Cloud SQL.');
              }
            }
          }
        );
      }
      showToast(
        mode === 'credit'
          ? `Credited RM ${amount.toFixed(2)} to ${uid}.`
          : `Debited RM ${amount.toFixed(2)} from ${uid}.`
      );
      return;
    }

    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        const nextBalance =
          mode === 'credit'
            ? Number((u.walletBalance + amount).toFixed(2))
            : Number(Math.max(0, u.walletBalance - amount).toFixed(2));
        const updatedUser = { ...u, walletBalance: nextBalance };
        if (merchantAdminToken) {
          void patchAdminUserOnServer(merchantAdminToken, u.id, { walletBalance: nextBalance }).then(
            async (res) => {
              if (!res.ok) {
                await importAdminUsersToServer(merchantAdminToken, [updatedUser], []);
                const retry = await patchAdminUserOnServer(merchantAdminToken, u.id, {
                  walletBalance: nextBalance
                });
                if (!retry.ok) {
                  showToast(retry.error || 'Could not save balance change to Cloud SQL.');
                }
              }
            }
          );
        }
        return updatedUser;
      })
    );
    showToast(
      mode === 'credit'
        ? `Credited RM ${amount.toFixed(2)} to ${uid}.`
        : `Debited RM ${amount.toFixed(2)} from ${uid}.`
    );
  };

  const handleAdminToggleBanUser = (userId: string, reason?: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    let nextStatus: 'active' | 'banned' = 'banned';
    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        nextStatus = u.status === 'banned' ? 'active' : 'banned';
        const nextBanReason =
          nextStatus === 'banned'
            ? reason?.trim() || 'Suspended by RGF Admin for policy review.'
            : undefined;
        const updatedUser = {
          ...u,
          status: nextStatus,
          banReason: nextBanReason
        };
        if (merchantAdminToken) {
          void patchAdminUserOnServer(merchantAdminToken, u.id, {
            status: nextStatus,
            banReason: nextBanReason || ''
          }).then(async (res) => {
            if (!res.ok) {
              await importAdminUsersToServer(merchantAdminToken, [updatedUser], []);
              const retry = await patchAdminUserOnServer(merchantAdminToken, u.id, {
                status: nextStatus,
                banReason: nextBanReason || ''
              });
              if (!retry.ok) {
                showToast(retry.error || 'Could not update ban status in Cloud SQL.');
              }
            }
          });
        }
        return updatedUser;
      })
    );
    showToast(
      nextStatus === 'banned'
        ? `User ${userId} has been banned.`
        : `User ${userId} has been unbanned.`
    );
  };

  const handleAdminDeleteUser = (userId: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const userReqIds = requests
      .filter((r) => r.userId.toLowerCase() === uidLower)
      .map((r) => r.id);
    deletedUserIdsRef.current.add(userId);
    for (const rid of userReqIds) {
      deletedReqIdsRef.current.add(rid);
    }
    setManagedUsers((prev) => prev.filter((u) => u.id.toLowerCase() !== uidLower));
    if (merchantAdminToken) {
      void deleteAdminUserOnServer(merchantAdminToken, userId).then((res) => {
        if (!res.ok) {
          showToast(res.error || 'Could not delete user from Cloud SQL.');
        } else {
          setServerUserCount((prev) => (typeof prev === 'number' ? Math.max(0, prev - 1) : prev));
        }
      });
      setServerUserIds((prev) => prev.filter((id) => id.toLowerCase() !== uidLower));
    }
    serverReqIdsRef.current = serverReqIdsRef.current.filter((rid) => !userReqIds.includes(rid));
    setSupportMessages((prev) => {
      const next = prev.filter((m) => (m.userId || userProfile.memberId).toLowerCase() !== uidLower);
      broadcastSupportMessages(next);
      return next;
    });
    setRequests((prev) => prev.filter((r) => r.userId.toLowerCase() !== uidLower));
    if (uidLower === userProfile.memberId.toLowerCase()) {
      setActiveUserDeleted(true);
      setWalletBalance(0);
      setLivestockValue(0);
      setTotalEarnings(0);
      setTodayTaskIncome(0);
      setHasDeposited(false);
      setActivePlanId(null);
      setFeedingRoundsDone(0);
      setWorkRecords([]);
      setTransactions([]);
    }
    showToast(`Deleted user ${userId} and all related data.`);
  };

  const handleAdminDeleteRequest = (reqId: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    deletedReqIdsRef.current.add(reqId);
    setRequests((prev) => prev.filter((r) => r.id !== reqId));
    serverReqIdsRef.current = serverReqIdsRef.current.filter((id) => id !== reqId);
    if (merchantAdminToken) {
      void deleteAdminRequestOnServer(merchantAdminToken, reqId).then((res) => {
        if (!res.ok) {
          showToast(res.error || 'Could not delete request from Cloud SQL.');
        }
      });
    }
    showToast(`Deleted request ${reqId}.`);
  };

  const handleAdminCreateUser = (
    fullName: string,
    email: string,
    phone: string,
    initialBalance: number
  ) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const cleanName = fullName.trim();
    if (!cleanName) {
      showToast('Enter user full name.');
      return;
    }
    const newId = `RGF-${Math.floor(1000 + Math.random() * 9000)}`;
    const newUser: ManagedUser = {
      id: newId,
      fullName: cleanName,
      email: email.trim(),
      phone: phone.trim() || '+60',
      walletBalance: Math.max(0, Number(initialBalance) || 0),
      totalEarnings: 0,
      activePlanId: null,
      status: 'active',
      createdAt: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    };
    setManagedUsers((prev) => [newUser, ...prev]);
    if (merchantAdminToken) {
      void importAdminUsersToServer(merchantAdminToken, [newUser], []).then((r) => {
        if (r.ok) {
          setServerUserIds((prev) => (prev.includes(newUser.id) ? prev : [newUser.id, ...prev]));
          if (typeof r.totalUsers === 'number') setServerUserCount(r.totalUsers);
        } else {
          showToast(r.error || 'Created locally, but Cloud SQL save failed.');
        }
      });
    }
    const welcomeMsg: SupportChatMessage = {
      id: `msg-${Date.now()}`,
      userId: newId,
      sender: 'admin',
      senderName: 'RGF Live Support Admin',
      text: `Hello ${cleanName}! Welcome to RGF Royal Goat Farm support desk.`,
      timestamp: 'Now',
      readByAdmin: true,
      readByUser: false
    };
    setSupportMessages((prev) => {
      const next = [...prev, welcomeMsg];
      broadcastSupportMessages(next);
      return next;
    });
    showToast(`Created user ${cleanName} (${newId}).`);
  };

  const handleAdminUpdateUserFull = (userId: string, patch: AdminUserFullPatch) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const existingUser = managedUsers.find((u) => u.id.toLowerCase() === uidLower) || null;
    const buildUpdatedUser = (u: ManagedUser): ManagedUser => ({
      ...u,
      fullName: patch.fullName,
      email: patch.email,
      phone: patch.phone,
      walletBalance: patch.walletBalance,
      totalEarnings: patch.totalEarnings,
      activePlanId: patch.activePlanId,
      status: patch.status,
      banReason: patch.status === 'banned' ? patch.banReason : undefined,
      loginPassword: patch.loginPassword ?? u.loginPassword,
      fundPassword: patch.fundPassword ?? u.fundPassword,
      referralCode: patch.referralCode ?? u.referralCode,
      validReferralsCount: patch.validReferralsCount,
      teamSizeCount: patch.teamSizeCount,
      managementRole: patch.managementRole,
      spinCredits: patch.spinCredits,
      totalSpinsUsed: patch.totalSpinsUsed,
      realName: patch.realName !== undefined ? patch.realName : u.realName,
      realNameVerified:
        patch.realNameVerified !== undefined ? patch.realNameVerified : u.realNameVerified,
      boundAccounts:
        patch.boundAccounts !== undefined ? patch.boundAccounts : u.boundAccounts
    });
    const updatedUserSnapshot = existingUser ? buildUpdatedUser(existingUser) : null;
    setManagedUsers((prev) =>
      prev.map((u) => (u.id.toLowerCase() !== uidLower ? u : buildUpdatedUser(u)))
    );

    if (merchantAdminToken) {
      const serverPatchPayload = {
        fullName: patch.fullName,
        email: patch.email,
        phone: patch.phone,
        walletBalance: patch.walletBalance,
        totalEarnings: patch.totalEarnings,
        activePlanId: patch.activePlanId,
        status: patch.status,
        banReason: patch.status === 'banned' ? patch.banReason || '' : '',
        fundPassword: patch.fundPassword,
        newPassword: patch.loginPassword && patch.loginPassword.length >= 4 ? patch.loginPassword : undefined,
        referralCode: patch.referralCode,
        spinCredits: patch.spinCredits,
        totalSpinsUsed: patch.totalSpinsUsed,
        validReferralsCount: patch.validReferralsCount,
        teamSizeCount: patch.teamSizeCount,
        managementRole: patch.managementRole ?? null,
        realName: patch.realName ?? '',
        realNameVerified: patch.realNameVerified,
        boundAccounts: patch.boundAccounts
      };
      const targetId = updatedUserSnapshot?.id || userId;
      void patchAdminUserOnServer(merchantAdminToken, targetId, serverPatchPayload).then(async (res) => {
        if (!res.ok) {
          if (updatedUserSnapshot) {
            await importAdminUsersToServer(merchantAdminToken, [updatedUserSnapshot], []);
            const retry = await patchAdminUserOnServer(
              merchantAdminToken,
              targetId,
              serverPatchPayload
            );
            if (!retry.ok) {
              showToast(retry.error || 'Could not save user changes to Cloud SQL.');
            }
          } else {
            showToast(res.error || 'Could not save user changes to Cloud SQL.');
          }
        }
      });
    }

    if (uidLower === userProfile.memberId.toLowerCase()) {
      setUserProfile((prev) => ({
        ...prev,
        fullName: patch.fullName,
        email: patch.email,
        phone: patch.phone,
        loginPassword: patch.loginPassword ?? prev.loginPassword,
        fundPassword: patch.fundPassword ?? prev.fundPassword,
        realName: patch.realName !== undefined ? patch.realName : prev.realName,
        realNameVerified:
          patch.realNameVerified !== undefined ? patch.realNameVerified : prev.realNameVerified,
        boundAccounts:
          patch.boundAccounts !== undefined ? patch.boundAccounts : prev.boundAccounts
      }));
      setProfileNameInput(patch.fullName);
      setProfileEmailInput(patch.email);
      setProfilePhoneInput(patch.phone);
      setWalletBalance(patch.walletBalance);
      setTotalEarnings(patch.totalEarnings);
      setActivePlanId(patch.activePlanId);
      setTotalSpinsUsed(patch.totalSpinsUsed);
      if (patch.activePlanId) {
        const planObj = tiers.find((t) => t.id === patch.activePlanId);
        const isPaidPlan = Boolean(planObj && planObj.minAmount > 0);
        setHasDeposited(isPaidPlan || patch.walletBalance > 0);
        setSpinCredits(isPaidPlan ? patch.spinCredits : 0);
        if (planObj && planObj.minAmount > 0) {
          setLivestockValue(planObj.minAmount);
        }
      } else {
        setHasDeposited(patch.walletBalance > 0);
        setSpinCredits(0);
      }
    }

    showToast(`Saved all changes for ${patch.fullName} (${userId})!`);
  };

  const handleAdminSwitchActiveUser = (userId: string) => {
    const target = managedUsers.find((u) => u.id === userId);
    if (!target) return;
    setActiveUserDeleted(false);
    setUserProfile((prev) => ({
      ...prev,
      memberId: target.id,
      fullName: target.fullName,
      email: target.email,
      phone: target.phone,
      loginPassword: target.loginPassword || prev.loginPassword,
      fundPassword: target.fundPassword || '',
      avatarLogo: target.avatarLogo || prev.avatarLogo,
      boundAccounts: Array.isArray(target.boundAccounts) ? target.boundAccounts : [],
      realName: target.realName,
      realNameVerified: target.realNameVerified
    }));
    setProfileNameInput(target.fullName);
    setProfileEmailInput(target.email);
    setProfilePhoneInput(target.phone);
    setWalletBalance(target.walletBalance);
    setTotalEarnings(target.totalEarnings);
    setActivePlanId(target.activePlanId);
    const assignedPlan = target.activePlanId
      ? tiers.find((t) => t.id === target.activePlanId) || null
      : null;
    const isPaidAssigned = Boolean(assignedPlan && assignedPlan.minAmount > 0);
    setHasDeposited(target.walletBalance > 0 || isPaidAssigned);
    const claimedSwitch = Array.isArray(target.paidSpinPlanIdsClaimed)
      ? target.paidSpinPlanIdsClaimed
      : isPaidAssigned && target.activePlanId
      ? [target.activePlanId]
      : [];
    setSpinCredits(isPaidAssigned ? Math.max(0, Math.floor(target.spinCredits ?? 0)) : 0);
    setTotalSpinsUsed(target.totalSpinsUsed ?? 0);
    setPaidSpinPlanIdsClaimed(claimedSwitch);
    freeTaskLockedRef.current = Boolean(target.freeTaskUsed);
    setFreeTaskUsed(Boolean(target.freeTaskUsed));
    showToast(`Switched user preview to ${target.fullName} (${target.id}).`);
  };

  const handleAdminAssignPlan = (planId: string | null, targetUserId?: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uid = targetUserId || userProfile.memberId;
    const uidLower = uid.toLowerCase();
    const isTargetActiveSession = uidLower === userProfile.memberId.toLowerCase();
    const targetUserObj = managedUsers.find((u) => u.id.toLowerCase() === uidLower);
    const currentSpins = isTargetActiveSession
      ? spinCredits
      : targetUserObj?.spinCredits ?? 0;
    const currentClaimed = isTargetActiveSession
      ? paidSpinPlanIdsClaimed
      : targetUserObj?.paidSpinPlanIdsClaimed || [];

    if (isTargetActiveSession) {
      setActivePlanId(planId);
      setFeedingRoundsDone(0);
    }
    if (planId) {
      const target = tiers.find((t) => t.id === planId);
      const isPaidTarget = Boolean(target && target.minAmount > 0);
      const alreadyClaimed = currentClaimed.includes(planId);
      const bonusSpins =
        isPaidTarget && siteConfig.dailySpinEnabled !== false && !alreadyClaimed
          ? 1
          : 0;
      const nextSpins = bonusSpins > 0 ? currentSpins + bonusSpins : isPaidTarget ? currentSpins : 0;
      const nextClaimed =
        bonusSpins > 0 && !alreadyClaimed
          ? [...currentClaimed, planId]
          : currentClaimed;
      if (isTargetActiveSession) {
        if (isPaidTarget) {
          setHasDeposited(true);
        }
        if (target && isPaidTarget && livestockValue === 0) {
          setLivestockValue(target.minAmount);
        }
        if (bonusSpins > 0) {
          setSpinCredits(nextSpins);
          setPaidSpinPlanIdsClaimed(nextClaimed);
        } else if (!isPaidTarget) {
          setSpinCredits(0);
        }
      }
      setManagedUsers((prev) =>
        prev.map((u) => {
          if (u.id.toLowerCase() !== uidLower) return u;
          return {
            ...u,
            activePlanId: planId,
            spinCredits: nextSpins,
            paidSpinPlanIdsClaimed: nextClaimed
          };
        })
      );
      if (merchantAdminToken) {
        void patchAdminUserOnServer(merchantAdminToken, uid, {
          activePlanId: planId,
          spinCredits: nextSpins,
          paidSpinPlanIdsClaimed: nextClaimed
        }).then((res) => {
          if (!res.ok) showToast(res.error || 'Could not assign plan in Cloud SQL.');
        });
      }
      showToast(
        `Assigned ${target?.name || 'plan'} (${target?.maxRounds || 0} task${(target?.maxRounds || 0) === 1 ? '' : 's'}) to ${uid}${bonusSpins > 0 ? ` +${bonusSpins} Paid Plan spin!` : '.'}`
      );
    } else {
      if (isTargetActiveSession) {
        setSpinCredits(0);
      }
      setManagedUsers((prev) =>
        prev.map((u) => {
          if (u.id.toLowerCase() !== uidLower) return u;
          return { ...u, activePlanId: null, spinCredits: 0 };
        })
      );
      if (merchantAdminToken) {
        void patchAdminUserOnServer(merchantAdminToken, uid, {
          activePlanId: null,
          spinCredits: 0
        }).then((res) => {
          if (!res.ok) showToast(res.error || 'Could not revoke plan in Cloud SQL.');
        });
      }
      showToast(`Revoked active plan for ${uid}.`);
    }
  };

  const handleAdminAdjustSpinCredits = (userId: string, mode: 'add1' | 'add3' | 'reset') => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const targetUser = managedUsers.find((u) => u.id.toLowerCase() === uidLower);
    const targetPlanId =
      uidLower === userProfile.memberId.toLowerCase() ? activePlanId : targetUser?.activePlanId;
    const targetPlanObj = targetPlanId ? tiers.find((t) => t.id === targetPlanId) : null;
    const isTargetPaid = Boolean(targetPlanObj && targetPlanObj.minAmount > 0);
    if (mode !== 'reset' && !isTargetPaid) {
      showToast('Blocked: Free users cannot receive spin tickets. Assign a paid plan first.');
      return;
    }
    if (uidLower === userProfile.memberId.toLowerCase()) {
      setSpinCredits((prev) => {
        const next = mode === 'reset' ? 0 : prev + (mode === 'add3' ? 3 : 1);
        return Math.max(0, next);
      });
    }
    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        const curr = u.spinCredits ?? 0;
        const next = Math.max(0, mode === 'reset' ? 0 : curr + (mode === 'add3' ? 3 : 1));
        if (merchantAdminToken) {
          void patchAdminUserOnServer(merchantAdminToken, u.id, { spinCredits: next }).then((res) => {
            if (!res.ok) showToast(res.error || 'Could not update spin tickets in Cloud SQL.');
          });
        }
        return { ...u, spinCredits: next };
      })
    );
    showToast(
      mode === 'reset'
        ? `Reset spin tickets to 0 for ${userId}.`
        : `Granted +${mode === 'add3' ? 3 : 1} Paid-Plan spin ticket(s) to ${userId}.`
    );
  };

  const handleAdminResetUserToZero = () => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uid = userProfile.memberId;
    const uidLower = uid.toLowerCase();
    setWalletBalance(0);
    setLivestockValue(0);
    setTotalEarnings(0);
    setTodayTaskIncome(0);
    setHasDeposited(false);
    setActivePlanId(null);
    setFeedingRoundsDone(0);
    setWorkRecords([]);
    setTransactions([]);
    setRequests((prev) => prev.filter((r) => r.userId.toLowerCase() !== uidLower));
    setEarningsClaimedToday(false);
    setCheckedInToday(false);
    setLastSpinAt(null);
    setSpinCredits(0);
    setTotalSpinsUsed(0);
    setPaidSpinPlanIdsClaimed([]);
    freeTaskLockedRef.current = false;
    setFreeTaskUsed(false);
    setCheckInStreak(0);
    setRanchTasks(DEFAULT_RANCH_TASKS);
    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        return {
          ...u,
          walletBalance: 0,
          totalEarnings: 0,
          activePlanId: null,
          spinCredits: 0,
          totalSpinsUsed: 0,
          paidSpinPlanIdsClaimed: [],
          freeTaskUsed: false
        };
      })
    );
    if (merchantAdminToken) {
      void patchAdminUserOnServer(merchantAdminToken, uid, {
        walletBalance: 0,
        totalEarnings: 0,
        activePlanId: null,
        spinCredits: 0,
        totalSpinsUsed: 0,
        paidSpinPlanIdsClaimed: [],
        freeTaskUsed: false
      }).then((res) => {
        if (!res.ok) showToast(res.error || 'Could not reset user in Cloud SQL.');
      });
      void resetAdminUserDailyOnServer(merchantAdminToken, uid);
    }
    showToast('User account reset to RM 0.00 (No Deposit / Locked) & synced.');
  };

  const handleAdminResetDailyProgress = (targetUserId?: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uid = targetUserId || userProfile.memberId;
    const uidLower = uid.toLowerCase();
    const isTargetActiveSession = uidLower === userProfile.memberId.toLowerCase();
    const targetUserObj = managedUsers.find((u) => u.id.toLowerCase() === uidLower);
    const targetPlanId = isTargetActiveSession ? activePlanId : targetUserObj?.activePlanId || null;
    const targetPlanObj = targetPlanId ? tiers.find((t) => t.id === targetPlanId) : null;
    const isTargetPaid = Boolean(
      targetPlanObj && targetPlanObj.minAmount > 0 && (isTargetActiveSession ? hasDeposited : true)
    );
    if (!isTargetPaid) {
      showToast('Free plan tasks are strictly one-time only and cannot be reset daily.');
      return;
    }
    if (isTargetActiveSession) {
      setFeedingRoundsDone(0);
      setEarningsClaimedToday(false);
      setTodayTaskIncome(0);
      setRanchTasks((prev) =>
        prev.map((t) => (t.status === 'completed' ? { ...t, status: 'ready' } : t))
      );
    }
    if (merchantAdminToken) {
      void resetAdminUserDailyOnServer(merchantAdminToken, uid).then((res) => {
        if (!res.ok) showToast(res.error || 'Could not reset daily progress in Cloud SQL.');
      });
    }
    showToast(`Reset daily tasks for ${uid} (free trial & spins unaffected).`);
  };

  const handleRedeemCashCode = async (rawCode: string) => {
    if (siteConfig.cashCodesEnabled === false) {
      setCashCodeFeedback({
        ok: false,
        message: 'Cash Code redemption is temporarily paused by Admin.'
      });
      return;
    }
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      setCashCodeFeedback({
        ok: false,
        message: 'Please enter a valid Cash Code from RGF Admin.'
      });
      return;
    }

    if (!getStoredUserSessionToken()) {
      setCashCodeFeedback({
        ok: false,
        message: 'Please sign in on the live Cloud SQL website link to redeem Cash Codes.'
      });
      showToast('Sign in on the live Cloud SQL link to redeem Cash Codes.');
      return;
    }

    // Authoritative Cloud SQL redemption only (no local browser bonus fallback)
    const srvRes = await redeemCashCodeOnServer(normalized);
    if (srvRes.ok && typeof srvRes.bonus === 'number') {
      const bonus = srvRes.bonus;
      const codeLabel = srvRes.code || normalized;
      if (typeof srvRes.walletBalance === 'number') setWalletBalance(srvRes.walletBalance);
      if (typeof srvRes.totalEarnings === 'number') setTotalEarnings(srvRes.totalEarnings);
      setCashCodes((prev) =>
        prev.map((item) =>
          item.code.trim().toUpperCase() === codeLabel.toUpperCase()
            ? {
                ...item,
                usedCount: item.usedCount + 1,
                redeemedByUserIds: item.redeemedByUserIds.includes(userProfile.memberId)
                  ? item.redeemedByUserIds
                  : [...item.redeemedByUserIds, userProfile.memberId]
              }
            : item
        )
      );
      setTransactions((prev) => [
        {
          id: `CASH-${Date.now()}`,
          type: 'Cash Code Bonus',
          amount: bonus,
          method: `Cash Code (${codeLabel})`,
          date: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          status: 'Approved',
          reference: codeLabel
        },
        ...prev
      ]);
      setCashCodeInput('');
      setCashCodeFeedback({
        ok: true,
        message: `RM ${bonus.toFixed(2)} Cash Code bonus credited directly to your Wallet!`,
        bonus
      });
      showToast(`Redeemed ${codeLabel}! +RM ${bonus.toFixed(2)} added to Wallet.`);
      return;
    }

    const failMsg = srvRes.backendUnavailable
      ? 'Server is temporarily unreachable. Please try again on the live website.'
      : srvRes.error || `Cash Code "${normalized}" could not be redeemed. Please try again.`;
    setCashCodeFeedback({
      ok: false,
      message: failMsg
    });
    showToast(failMsg);
  };

  const handleAdminCreateCashCode = (input: {
    code: string;
    bonusAmount: number;
    maxUses: number;
    note?: string;
  }): boolean => {
    if (!ensureCloudSqlUnlockedForEdit()) return false;
    const cleanCode = input.code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || cleanCode.length < 3) {
      showToast('Cash Code must be at least 3 characters.');
      return false;
    }
    if (cashCodes.some((c) => c.code.toUpperCase() === cleanCode)) {
      showToast(`Cash Code "${cleanCode}" already exists.`);
      return false;
    }
    const bonus = Number(input.bonusAmount);
    const maxUses = Math.max(1, Math.floor(Number(input.maxUses) || 1));
    if (!Number.isFinite(bonus) || bonus <= 0) {
      showToast('Enter a valid RM bonus amount above 0.');
      return false;
    }
    const newItem: CashCodeItem = {
      id: `cash-${Date.now()}`,
      code: cleanCode,
      bonusAmount: Number(bonus.toFixed(2)),
      maxUses,
      usedCount: 0,
      redeemedByUserIds: [],
      enabled: true,
      note: input.note?.trim() || undefined,
      createdAt: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    };
    const nextCodes = [newItem, ...cashCodes];
    setCashCodes(nextCodes);
    persistAdminContentSliceNow({ cashCodes: nextCodes as unknown as Record<string, unknown>[] });
    showToast(`Generated Cash Code ${cleanCode} (+RM ${newItem.bonusAmount.toFixed(2)}).`);
    return true;
  };

  const handleAdminToggleCashCode = (id: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const nextCodes = cashCodes.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    setCashCodes(nextCodes);
    persistAdminContentSliceNow({ cashCodes: nextCodes as unknown as Record<string, unknown>[] });
    showToast('Updated Cash Code status.');
  };

  const handleAdminDeleteCashCode = (id: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const nextCodes = cashCodes.filter((item) => item.id !== id);
    setCashCodes(nextCodes);
    persistAdminContentSliceNow({ cashCodes: nextCodes as unknown as Record<string, unknown>[] });
    showToast('Cash Code removed.');
  };

  const handleSubmitModeratorApplication = (input: {
    targetRankId: string;
    targetRankTitle: string;
    contactHandle: string;
    experienceNote: string;
  }): boolean => {
    if (siteConfig.moderatorApplicationsEnabled === false) {
      showToast('Online Moderator applications are currently paused by RGF Admin.');
      return false;
    }
    const minRef = siteConfig.moderatorMinReferrals ?? 15;
    const activeMember = managedUsers.find((u) => u.id === userProfile.memberId);
    const validReferralsCount = activeMember?.validReferralsCount ?? 0;
    const teamSizeCount = activeMember?.teamSizeCount ?? validReferralsCount;

    if (validReferralsCount < minRef) {
      showToast(`Need at least ${minRef} valid direct referrals to apply (you have ${validReferralsCount}).`);
      return false;
    }
    const hasPending = moderatorApplications.some(
      (app) => app.userId === userProfile.memberId && app.status === 'pending'
    );
    if (hasPending) {
      showToast('You already have a pending Moderator application under Admin review.');
      return false;
    }
    const cleanContact = input.contactHandle.trim();
    if (cleanContact.length < 4) {
      showToast('Enter a valid WhatsApp or Telegram contact for RGF HR interview.');
      return false;
    }

    const newApp: ModeratorApplication = {
      id: `MOD-${Date.now()}`,
      userId: userProfile.memberId,
      fullName: userProfile.fullName,
      phone: userProfile.phone,
      email: userProfile.email,
      contactHandle: cleanContact,
      targetRankId: input.targetRankId,
      targetRankTitle: input.targetRankTitle,
      validReferralsCount,
      teamSizeCount,
      experienceNote: input.experienceNote.trim(),
      status: 'pending',
      appliedAt: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    };

    if (serverStatusInfo.checked && !serverStatusInfo.reachable) {
      showToast('Server is temporarily unreachable. Please try again in a moment.');
      return false;
    }
    if (!getStoredUserSessionToken()) {
      showToast('Please sign in on the live Cloud SQL server before submitting your application.');
      return false;
    }

    setModeratorApplications((prev) => [newApp, ...prev]);
    void submitModeratorAppOnServer({
      id: newApp.id,
      contactHandle: newApp.contactHandle,
      targetRankId: newApp.targetRankId,
      targetRankTitle: newApp.targetRankTitle,
      experienceNote: newApp.experienceNote,
      appliedAt: newApp.appliedAt
    }).then((res) => {
      if (!res.ok) {
        setModeratorApplications((prev) => prev.filter((item) => item.id !== newApp.id));
        showToast(res.error || 'Could not save Moderator application to Cloud SQL.');
      }
    });
    showToast(`Online Moderator application (${input.targetRankTitle}) submitted to RGF Admin!`);
    return true;
  };

  const handleAdminUpdateUserReferrals = (
    userId: string,
    validReferralsCount: number,
    teamSizeCount: number,
    managementRole?: string | null
  ) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const cleanRef = Math.max(0, Math.floor(validReferralsCount || 0));
    const cleanTeam = Math.max(cleanRef, Math.floor(teamSizeCount || 0));
    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        return {
          ...u,
          validReferralsCount: cleanRef,
          teamSizeCount: cleanTeam,
          managementRole: managementRole === undefined ? u.managementRole : managementRole
        };
      })
    );
    if (merchantAdminToken) {
      void patchAdminUserOnServer(merchantAdminToken, userId, {
        validReferralsCount: cleanRef,
        teamSizeCount: cleanTeam,
        ...(managementRole !== undefined ? { managementRole } : {})
      }).then((res) => {
        if (!res.ok) showToast(res.error || 'Could not update referral/role in Cloud SQL.');
      });
    }
    showToast(`Updated ${userId}: ${cleanRef} valid referrals · Team ${cleanTeam}.`);
  };

  const handleAdminPayModeratorSalary = (userId: string, amount: number, roleLabel: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const cleanAmount = Number(Number(amount || 0).toFixed(2));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      showToast('Enter a valid RM salary amount above 0.');
      return;
    }
    const cleanRole = roleLabel.trim() || 'Online Moderator';
    const targetUser = managedUsers.find((u) => u.id.toLowerCase() === uidLower);
    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        return {
          ...u,
          walletBalance: Number((u.walletBalance + cleanAmount).toFixed(2)),
          totalEarnings: Number((u.totalEarnings + cleanAmount).toFixed(2))
        };
      })
    );
    if (merchantAdminToken && targetUser) {
      void patchAdminUserOnServer(merchantAdminToken, targetUser.id, {
        walletBalance: Number((targetUser.walletBalance + cleanAmount).toFixed(2)),
        totalEarnings: Number((targetUser.totalEarnings + cleanAmount).toFixed(2))
      }).then((res) => {
        if (!res.ok) showToast(res.error || 'Could not pay Moderator salary in Cloud SQL.');
      });
    }
    if (uidLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
      setWalletBalance((prev) => Number((prev + cleanAmount).toFixed(2)));
      setTotalEarnings((prev) => Number((prev + cleanAmount).toFixed(2)));
      setHasDeposited(true);
      setTransactions((prev) => [
        {
          id: `MODSAL-${Date.now()}`,
          type: 'Moderator Salary',
          amount: cleanAmount,
          method: `${cleanRole} Monthly Salary`,
          date: new Date().toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          }),
          status: 'Approved',
          reference: cleanRole
        },
        ...prev
      ]);
    }
    showToast(`Paid RM ${cleanAmount.toFixed(2)} Moderator Salary to ${userId}.`);
  };

  const handleAdminReviewModeratorApp = (
    appId: string,
    decision: 'approved' | 'rejected' | 'revoked',
    remark?: string,
    bonusAmount?: number
  ) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const targetApp = moderatorApplications.find((a) => a.id === appId);
    if (!targetApp) return;

    const cleanRemark = remark?.trim() || undefined;
    const cleanBonus = Math.max(0, Number(Number(bonusAmount || 0).toFixed(2)));
    const reviewedDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const nextApps = moderatorApplications.map((app) =>
      app.id === appId
        ? {
            ...app,
            status: decision,
            adminRemark: cleanRemark,
            assignedSalary: decision === 'approved' && cleanBonus > 0 ? cleanBonus : app.assignedSalary,
            reviewedAt: reviewedDate
          }
        : app
    );
    setModeratorApplications(nextApps);
    persistAdminContentSliceNow({
      moderatorApplications: nextApps as unknown as Record<string, unknown>[]
    });

    const appUserLower = targetApp.userId.toLowerCase();
    if (decision === 'approved') {
      const targetUser = managedUsers.find((u) => u.id.toLowerCase() === appUserLower);
      setManagedUsers((prev) =>
        prev.map((u) => {
          if (u.id.toLowerCase() !== appUserLower) return u;
          return {
            ...u,
            managementRole: targetApp.targetRankTitle,
            walletBalance:
              cleanBonus > 0 ? Number((u.walletBalance + cleanBonus).toFixed(2)) : u.walletBalance,
            totalEarnings:
              cleanBonus > 0 ? Number((u.totalEarnings + cleanBonus).toFixed(2)) : u.totalEarnings
          };
        })
      );
      if (merchantAdminToken && targetUser) {
        void patchAdminUserOnServer(merchantAdminToken, targetUser.id, {
          managementRole: targetApp.targetRankTitle,
          walletBalance:
            cleanBonus > 0
              ? Number((targetUser.walletBalance + cleanBonus).toFixed(2))
              : targetUser.walletBalance,
          totalEarnings:
            cleanBonus > 0
              ? Number((targetUser.totalEarnings + cleanBonus).toFixed(2))
              : targetUser.totalEarnings
        }).then((res) => {
          if (!res.ok) showToast(res.error || 'Could not update Moderator role in Cloud SQL.');
        });
      }
      if (cleanBonus > 0 && appUserLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
        setWalletBalance((prev) => Number((prev + cleanBonus).toFixed(2)));
        setTotalEarnings((prev) => Number((prev + cleanBonus).toFixed(2)));
        setHasDeposited(true);
        setTransactions((prev) => [
          {
            id: `MODAPP-${Date.now()}`,
            type: 'Moderator Salary',
            amount: cleanBonus,
            method: `${targetApp.targetRankTitle} Welcome Stipend`,
            date: reviewedDate,
            status: 'Approved',
            reference: targetApp.id
          },
          ...prev
        ]);
      }
      showToast(
        `Approved ${targetApp.fullName} as ${targetApp.targetRankTitle}${
          cleanBonus > 0 ? ` (+RM ${cleanBonus.toFixed(2)})` : ''
        }.`
      );
    } else if (decision === 'revoked') {
      setManagedUsers((prev) =>
        prev.map((u) => {
          if (u.id.toLowerCase() !== appUserLower) return u;
          return { ...u, managementRole: null };
        })
      );
      if (merchantAdminToken) {
        void patchAdminUserOnServer(merchantAdminToken, targetApp.userId, {
          managementRole: null
        }).then((res) => {
          if (!res.ok) showToast(res.error || 'Could not revoke Moderator role in Cloud SQL.');
        });
      }
      showToast(`Revoked Moderator position for ${targetApp.userId}.`);
    } else {
      showToast(`Rejected Moderator application ${targetApp.id}.`);
    }
  };

  const handleAdminDeleteModeratorApp = (appId: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const nextApps = moderatorApplications.filter((a) => a.id !== appId);
    setModeratorApplications(nextApps);
    persistAdminContentSliceNow({
      moderatorApplications: nextApps as unknown as Record<string, unknown>[]
    });
    showToast('Moderator application record removed.');
  };

  const handleAdminProcessPlanReturn = (
    returnId: string,
    decision: 'returned' | 'rejected',
    customAmount?: number,
    note?: string
  ) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const target = planUpgradeReturns.find((r) => r.id === returnId);
    if (!target || target.status !== 'pending') return;

    const finalAmount =
      customAmount !== undefined && Number.isFinite(customAmount) && customAmount >= 0
        ? Number(customAmount.toFixed(2))
        : target.returnAmount;
    const processedDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const cleanNote = note?.trim() || target.note;

    const nextReturns = planUpgradeReturns.map((item) =>
      item.id === returnId
        ? {
            ...item,
            returnAmount: finalAmount,
            status: decision,
            mode: 'admin' as const,
            note: cleanNote,
            processedAt: processedDate
          }
        : item
    );
    setPlanUpgradeReturns(nextReturns);
    persistAdminContentSliceNow({
      planUpgradeReturns: nextReturns as unknown as Record<string, unknown>[]
    });

    const targetUidLower = target.userId.toLowerCase();
    if (decision === 'returned') {
      if (finalAmount > 0) {
        const targetUser = managedUsers.find((u) => u.id.toLowerCase() === targetUidLower);
        setManagedUsers((prev) =>
          prev.map((u) => {
            if (u.id.toLowerCase() !== targetUidLower) return u;
            return {
              ...u,
              walletBalance: Number((u.walletBalance + finalAmount).toFixed(2)),
              totalEarnings: Number((u.totalEarnings + finalAmount).toFixed(2))
            };
          })
        );
        if (merchantAdminToken && targetUser) {
          void patchAdminUserOnServer(merchantAdminToken, targetUser.id, {
            walletBalance: Number((targetUser.walletBalance + finalAmount).toFixed(2)),
            totalEarnings: Number((targetUser.totalEarnings + finalAmount).toFixed(2))
          }).then((res) => {
            if (!res.ok) showToast(res.error || 'Could not credit plan return in Cloud SQL.');
          });
        }
        if (targetUidLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
          setWalletBalance((prev) => Number((prev + finalAmount).toFixed(2)));
          setTotalEarnings((prev) => Number((prev + finalAmount).toFixed(2)));
          setTransactions((prev) => {
            const hasTx = prev.some((tx) => tx.id === target.id || tx.reference === target.id);
            if (hasTx) {
              return prev.map((tx) =>
                tx.id === target.id || tx.reference === target.id
                  ? { ...tx, amount: finalAmount, status: 'Approved' as const }
                  : tx
              );
            }
            return [
              {
                id: target.id,
                type: 'Plan Close Return' as const,
                amount: finalAmount,
                method: `${target.oldPlanName} Closed (Admin Return)`,
                date: processedDate,
                status: 'Approved' as const,
                reference: target.id
              },
              ...prev
            ];
          });
        }
      }
      showToast(`Returned RM ${finalAmount.toFixed(2)} plan close bonus to ${target.fullName}.`);
    } else {
      if (targetUidLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
        setTransactions((prev) =>
          prev.map((tx) =>
            tx.id === target.id || tx.reference === target.id
              ? { ...tx, status: 'Rejected' as const }
              : tx
          )
        );
      }
      showToast(`Rejected plan close return ${target.id}.`);
    }
  };

  const handleAdminManualPlanCloseBonus = (userId: string, amount: number, note?: string) => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    const uidLower = userId.toLowerCase();
    const cleanAmount = Number(Number(amount || 0).toFixed(2));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      showToast('Enter a valid positive RM return bonus amount.');
      return;
    }
    const targetUser = managedUsers.find((u) => u.id.toLowerCase() === uidLower);
    if (!targetUser) {
      showToast('Selected member not found.');
      return;
    }
    const currentPlan = targetUser.activePlanId
      ? tiers.find((t) => t.id === targetUser.activePlanId) || null
      : null;
    const processedDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const recordId = `PCR-ADM-${Date.now()}`;
    const cleanNote = note?.trim() || 'Admin Plan Close Return Bonus';

    setManagedUsers((prev) =>
      prev.map((u) => {
        if (u.id.toLowerCase() !== uidLower) return u;
        return {
          ...u,
          walletBalance: Number((u.walletBalance + cleanAmount).toFixed(2)),
          totalEarnings: Number((u.totalEarnings + cleanAmount).toFixed(2))
        };
      })
    );
    if (merchantAdminToken) {
      void patchAdminUserOnServer(merchantAdminToken, targetUser.id, {
        walletBalance: Number((targetUser.walletBalance + cleanAmount).toFixed(2)),
        totalEarnings: Number((targetUser.totalEarnings + cleanAmount).toFixed(2))
      }).then((res) => {
        if (!res.ok) showToast(res.error || 'Could not credit return bonus in Cloud SQL.');
      });
    }

    if (uidLower === userProfile.memberId.toLowerCase() && !activeUserDeleted) {
      setWalletBalance((prev) => Number((prev + cleanAmount).toFixed(2)));
      setTotalEarnings((prev) => Number((prev + cleanAmount).toFixed(2)));
      setHasDeposited(true);
      setTransactions((prev) => [
        {
          id: recordId,
          type: 'Plan Close Return',
          amount: cleanAmount,
          method: cleanNote,
          date: processedDate,
          status: 'Approved',
          reference: recordId
        },
        ...prev
      ]);
    }

    const record: PlanUpgradeReturnRecord = {
      id: recordId,
      userId: targetUser.id,
      fullName: targetUser.fullName,
      oldPlanId: 'manual-close',
      oldPlanName: cleanNote,
      oldPlanAmount: 0,
      unclaimedProfit: 0,
      newPlanId: currentPlan?.id || 'active',
      newPlanName: currentPlan?.name || 'Active Package',
      returnAmount: cleanAmount,
      status: 'returned',
      mode: 'admin',
      note: cleanNote,
      createdAt: processedDate,
      processedAt: processedDate
    };
    const nextReturns = [record, ...planUpgradeReturns];
    setPlanUpgradeReturns(nextReturns);
    persistAdminContentSliceNow({
      planUpgradeReturns: nextReturns as unknown as Record<string, unknown>[]
    });
    showToast(`Sent RM ${cleanAmount.toFixed(2)} Plan Close Return Bonus to ${targetUser.fullName}.`);
  };

  const handleResetAllDefaults = () => {
    if (!ensureCloudSqlUnlockedForEdit()) return;
    setSiteConfig(DEFAULT_SITE_CONFIG);
    setGateways(DEFAULT_GATEWAYS);
    setTiers(DEFAULT_TIERS);
    setRanchTasks(DEFAULT_RANCH_TASKS);
    setCashCodes(DEFAULT_CASH_CODES);
    setManagementRanks(DEFAULT_MANAGEMENT_RANKS);
    if (merchantAdminToken) {
      void saveAdminAppContent(merchantAdminToken, {
        gateways: DEFAULT_GATEWAYS as unknown as Record<string, unknown>[],
        tiers: DEFAULT_TIERS as unknown as Record<string, unknown>[],
        ranchTasks: DEFAULT_RANCH_TASKS as unknown as Record<string, unknown>[],
        cashCodes: DEFAULT_CASH_CODES as unknown as Record<string, unknown>[],
        managementRanks: DEFAULT_MANAGEMENT_RANKS as unknown as Record<string, unknown>[],
        publicCms: buildPublicCmsPayload(DEFAULT_SITE_CONFIG)
      });
      void saveAdminSiteControls(
        merchantAdminToken,
        buildPublicControlsPayload(DEFAULT_SITE_CONFIG)
      );
    }
    showToast('All CMS text, gateways, plans, tasks, cash codes, and rank rules reset to defaults.');
  };

  const exitAdminUrl = () => {
    if (typeof window !== 'undefined' && isAdminDomainRoute()) {
      window.history.replaceState(null, '', '/');
    }
  };

  const handleUnlockAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredEmail = adminEmailInput.trim().toLowerCase();
    const enteredPass = adminPasscodeInput.trim();
    const emailMatches =
      enteredEmail === siteConfig.adminEmail.trim().toLowerCase() ||
      enteredEmail === 'jk2339004@gmail.com' ||
      enteredEmail === 'admin@royalgoatfarm.com';
    const localPassMatches = enteredPass === siteConfig.adminPasscode;

    if (!emailMatches) {
      setAdminLoginError('Incorrect Admin email.');
      return;
    }

    // One-step Admin login & Cloud SQL unlock across all devices
    let resolvedServerToken: string | null = null;
    let serverAuthSucceeded = false;
    let claimedNow = false;
    let serverAuthError = '';
    const st = await fetchMerchantAdminStatus();
    if (st) {
      if (enteredPass.length < 4) {
        setAdminLoginError('Admin password must be at least 4 characters.');
        return;
      }
      if (!st.claimed) {
        const claimRes = await claimMerchantAdminPassword(enteredPass);
        if (claimRes.ok && claimRes.token) {
          resolvedServerToken = claimRes.token;
          serverAuthSucceeded = true;
          claimedNow = true;
        } else {
          serverAuthError = claimRes.error || '';
        }
      } else {
        const loginRes = await loginMerchantAdmin(enteredPass);
        if (loginRes.ok && loginRes.token) {
          resolvedServerToken = loginRes.token;
          serverAuthSucceeded = true;
        } else {
          serverAuthError = loginRes.error || '';
        }
      }
    }

    const serverEnforcesAuth = Boolean(st);
    if (serverAuthSucceeded || (!serverEnforcesAuth && localPassMatches)) {
      if (resolvedServerToken) {
        setMerchantAdminToken(resolvedServerToken);
      }
      if (serverAuthSucceeded && enteredPass.length >= 4) {
        setSiteConfig((prev) => ({ ...prev, adminPasscode: enteredPass }));
      }
      if (st) {
        setServerStatusInfo({
          checked: true,
          reachable: true,
          claimed: Boolean(st.claimed || claimedNow)
        });
      }
      safeStorageSetString(ADMIN_UI_OPEN_KEY, '1');
      setAdminOpen(true);
      setShowAdminLoginModal(false);
      setAdminEmailInput(enteredEmail || siteConfig.adminEmail);
      setAdminPasscodeInput('');
      setAdminLoginError('');
      showToast(
        claimedNow
          ? 'Admin password saved to Cloud SQL! Loading all live users & requests.'
          : serverAuthSucceeded
          ? 'Admin & Cloud SQL unlocked! Loading all live users & requests.'
          : 'Admin unlocked in offline preview mode.'
      );
    } else {
      setAdminLoginError(
        serverAuthError
          ? serverAuthError
          : st && !st.claimed
          ? 'First-time Cloud SQL setup: enter any password (at least 4 characters).'
          : st
          ? 'Incorrect Admin password. Enter the password saved in Cloud SQL.'
          : 'Invalid admin password.'
      );
    }
  };

  const handleAdminLogout = React.useCallback(() => {
    const activeToken = merchantAdminToken;
    safeStorageRemove(ADMIN_UI_OPEN_KEY);
    try {
      sessionStorage.removeItem(ADMIN_SERVER_TOKEN_KEY);
    } catch {
      // ignore storage errors
    }
    adminContentHydratedRef.current = false;
    autoRescuedAdminRef.current = false;
    serverInitialLoadedRef.current = false;
    autoPushedUserIdsRef.current.clear();
    autoPushedReqIdsRef.current.clear();
    autoPushedMsgIdsRef.current.clear();
    knownServerUserIdsRef.current.clear();
    knownServerReqIdsRef.current.clear();
    autoPushCooldownUntilRef.current = 0;
    autoPushFailCountRef.current = 0;
    setMerchantAdminToken(null);
    setAdminOpen(false);
    setShowAdminLoginModal(false);
    setAdminPasscodeInput('');
    setAdminLoginError('');
    exitAdminUrl();
    if (activeToken) {
      void logoutMerchantAdmin(activeToken);
    }
    showToast('Admin logged out successfully.');
  }, [merchantAdminToken]);

  const handleUpdateServerAdminPassword = React.useCallback(
    async (
      currentPass: string,
      newPass: string
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanNew = newPass.trim();
      const cleanCurr = currentPass.trim();
      if (cleanNew.length < 4) {
        return { ok: false, message: 'New password must be at least 4 characters.' };
      }

      const st = await fetchMerchantAdminStatus(merchantAdminToken);
      if (!st) {
        setSiteConfig((prev) => ({ ...prev, adminPasscode: cleanNew }));
        return {
          ok: false,
          message:
            'Backend server unreachable on this preview link. Saved locally only — open the live full-stack link to update for ALL devices.'
        };
      }

      if (st.envConfigured) {
        return {
          ok: false,
          message: 'Server password is locked by environment secret (ADMIN_PASSCODE).'
        };
      }

      let mustVerifyCurrent = Boolean(st.claimed);

      if (!st.claimed) {
        const claimRes = await claimMerchantAdminPassword(cleanNew);
        if (claimRes.ok && claimRes.token) {
          setMerchantAdminToken(claimRes.token);
          setServerStatusInfo({ checked: true, reachable: true, claimed: true });
          setSiteConfig((prev) => ({ ...prev, adminPasscode: cleanNew }));
          showToast('Admin password saved to Cloud SQL for ALL devices!');
          return {
            ok: true,
            message:
              'Admin password saved permanently to Cloud SQL! Any device can now log in with this password.'
          };
        }
        const errText = (claimRes.error || '').toLowerCase();
        if (errText.includes('already') || errText.includes('claimed')) {
          mustVerifyCurrent = true;
          setServerStatusInfo({ checked: true, reachable: true, claimed: true });
          if (!cleanCurr) {
            return {
              ok: false,
              message:
                'Password is already set on server. Enter your Current Password and try again.'
            };
          }
        } else {
          return {
            ok: false,
            message: claimRes.error || 'Could not save Admin password to server.'
          };
        }
      }

      if (mustVerifyCurrent && !cleanCurr) {
        return { ok: false, message: 'Enter your current Admin password to confirm.' };
      }

      let activeToken = merchantAdminToken;
      if (!activeToken) {
        const loginRes = await loginMerchantAdmin(cleanCurr);
        if (!loginRes.ok || !loginRes.token) {
          return {
            ok: false,
            message: loginRes.error || 'Current Admin password is incorrect.'
          };
        }
        activeToken = loginRes.token;
        setMerchantAdminToken(activeToken);
      }

      let res = await changeMerchantAdminPassword(activeToken, cleanCurr, cleanNew);
      if (!res.ok) {
        const errLower = (res.error || '').toLowerCase();
        const looksLikeSessionError =
          !errLower.includes('current') &&
          (errLower.includes('authorization') ||
            errLower.includes('session') ||
            errLower.includes('expired') ||
            errLower.includes('unlock'));
        if (looksLikeSessionError) {
          const loginRes = await loginMerchantAdmin(cleanCurr);
          if (loginRes.ok && loginRes.token) {
            activeToken = loginRes.token;
            res = await changeMerchantAdminPassword(activeToken, cleanCurr, cleanNew);
          } else if (loginRes.error) {
            return { ok: false, message: loginRes.error };
          }
        }
      }
      if (!res.ok) {
        return {
          ok: false,
          message: res.error || 'Current Admin password is incorrect.'
        };
      }
      const nextToken = res.token || activeToken;
      if (nextToken) {
        setMerchantAdminToken(nextToken);
      }
      setServerStatusInfo({ checked: true, reachable: true, claimed: true });
      setSiteConfig((prev) => ({ ...prev, adminPasscode: cleanNew }));
      showToast('Admin password updated in Cloud SQL! All old sessions signed out.');
      return {
        ok: true,
        message:
          'Password updated in Cloud SQL for ALL devices! Old sessions on other devices have been logged out.'
      };
    },
    [merchantAdminToken]
  );

  // ==================== USER LOGIN, QUICK REGISTER & LOGOUT ====================
  const applyAuthenticatedMember = (
    target: ManagedUser,
    options?: {
      serverRequests?: DepositWithdrawRequest[];
      dailyProgress?: UserDailyProgressPayload;
      resetWorkspace?: boolean;
    }
  ) => {
    const isSwitchingAccount = userProfile.memberId !== target.id;
    const shouldReset = Boolean(options?.resetWorkspace || isSwitchingAccount);
    setActiveUserDeleted(false);
    setUserProfile({
      memberId: target.id,
      fullName: target.fullName,
      email: target.email,
      phone: target.phone,
      loginPassword: target.loginPassword || '123456',
      fundPassword: target.fundPassword || '',
      avatarLogo: target.avatarLogo || LOGOS.darkGreenGold,
      boundAccounts: Array.isArray(target.boundAccounts) ? target.boundAccounts : [],
      realName: target.realName,
      realNameVerified: target.realNameVerified
    });
    setBindAccountName(target.realName || '');
    setProfileNameInput(target.fullName);
    setProfileEmailInput(target.email);
    setProfilePhoneInput(target.phone);
    setWalletBalance(target.walletBalance);
    setTotalEarnings(target.totalEarnings);
    setActivePlanId(target.activePlanId);
    const targetPlanObj = target.activePlanId
      ? tiers.find((t) => t.id === target.activePlanId) || null
      : null;
    const isPaidTargetMember = Boolean(targetPlanObj && targetPlanObj.minAmount > 0);
    setHasDeposited(target.walletBalance > 0 || isPaidTargetMember);
    const claimedAuth = Array.isArray(target.paidSpinPlanIdsClaimed)
      ? target.paidSpinPlanIdsClaimed
      : isPaidTargetMember && target.activePlanId
      ? [target.activePlanId]
      : [];
    setSpinCredits(isPaidTargetMember ? Math.max(0, Math.floor(target.spinCredits ?? 0)) : 0);
    setTotalSpinsUsed(target.totalSpinsUsed ?? 0);
    setPaidSpinPlanIdsClaimed(claimedAuth);
    freeTaskLockedRef.current = Boolean(target.freeTaskUsed);
    setFreeTaskUsed(Boolean(target.freeTaskUsed));

    if (shouldReset) {
      setLivestockValue(targetPlanObj?.minAmount || 0);
      if (targetPlanObj) {
        const nowTs = Date.now();
        setPlanActivatedAt(nowTs);
        setPlanExpiresAt(nowTs + getPlanValidityDays(targetPlanObj) * 86400000);
      } else {
        setPlanActivatedAt(null);
        setPlanExpiresAt(null);
      }
      setWorkRecords([]);
      setRanchTasks(DEFAULT_RANCH_TASKS);
      setCheckedInToday(false);
      setLastSpinAt(null);
      if (options?.dailyProgress && options.dailyProgress.dateKey === getTodayDateKey()) {
        setTodayTaskIncome(options.dailyProgress.earned);
        setFeedingRoundsDone(options.dailyProgress.roundsDone);
      } else {
        setTodayTaskIncome(0);
        setFeedingRoundsDone(0);
      }
      setEarningsClaimedToday(false);
      const sourceReqs = Array.isArray(options?.serverRequests)
        ? options!.serverRequests!
        : requests.filter((r) => r.userId === target.id);
      if (Array.isArray(options?.serverRequests) && options!.serverRequests!.length > 0) {
        setRequests((prev) => mergeServerAndLocalRequests(options!.serverRequests!, prev));
        const stMap = new Map<string, string>();
        for (const sr of options!.serverRequests!) {
          stMap.set(sr.id, sr.status);
        }
        knownReqStatusRef.current = stMap;
      } else {
        knownReqStatusRef.current = new Map();
      }
      setTransactions(mergeServerRequestsIntoTransactions(sourceReqs, []));
    }

    setIsAuthenticated(true);
    setScreen('home');
  };

  const handleUserLogin = async (identifier: string, password: string): Promise<string | null> => {
    const rawIdentifier = identifier.trim();
    const cleanId = rawIdentifier.toLowerCase();
    const normId = normalizeMemberIdInput(rawIdentifier);
    if (!rawIdentifier || !password) {
      return 'Please enter your Member ID / Phone / Email and password.';
    }

    // 1. Check authoritative persistent server DB first (works across all phones & browsers!)
    const srvRes = await loginUserOnServer(rawIdentifier, password);
    if (srvRes.ok && srvRes.user) {
      const mergedUser: ManagedUser = {
        ...srvRes.user,
        loginPassword: password
      };
      const localPendingForUser = requests.filter(
        (r) => r && r.userId === mergedUser.id && r.status === 'pending'
      );
      for (const reqItem of localPendingForUser.slice(0, 15)) {
        void saveRequestToServer(reqItem);
      }
      const combinedReqs = mergeServerAndLocalRequests(
        srvRes.requests || [],
        localPendingForUser
      );
      setManagedUsers((prev) => mergeServerAndLocalUsers([mergedUser], prev));
      setServerUserIds((prev) => (prev.includes(mergedUser.id) ? prev : [mergedUser.id, ...prev]));
      applyAuthenticatedMember(mergedUser, {
        serverRequests: combinedReqs,
        dailyProgress: srvRes.dailyProgress,
        resetWorkspace: true
      });
      showToast(`Welcome back, ${mergedUser.fullName} (${mergedUser.id})!`);
      return null;
    }
    if (srvRes.isRateLimited || srvRes.status === 429) {
      return (
        srvRes.error ||
        'Server daily limit reached (429 / Error 1027). Please try again shortly.'
      );
    }
    if (
      srvRes.status === 400 ||
      srvRes.status === 401 ||
      srvRes.status === 403
    ) {
      return srvRes.error || 'Incorrect password. Please try again.';
    }
    if (srvRes.status === 500) {
      return srvRes.error || 'Server error during sign in. Please try again.';
    }

    if (srvRes.backendUnavailable) {
      return 'Cannot sign in right now: server is temporarily unreachable. Please check your internet or try again shortly.';
    }

    // 2. Legacy member migration ONLY when live server is reachable and returned 404
    const target = managedUsers.find(
      (u) =>
        u.id.toLowerCase() === cleanId ||
        u.id.toLowerCase() === normId ||
        (u.email && u.email.toLowerCase() === cleanId) ||
        (u.phone && phoneNumbersMatch(u.phone, rawIdentifier))
    );
    if (!target) {
      return 'Account not found. Please check your Member ID / Phone / Email or create a new account.';
    }
    const expectedPass = target.loginPassword || '123456';
    if (password !== expectedPass) {
      return 'Incorrect password. Please try again.';
    }
    if (target.status === 'banned') {
      return target.banReason || 'Account restricted. Please contact Live Support.';
    }

    // Auto-save legacy/demo browser user + old balance snapshot + pending requests to SQL DB right away
    if (!srvRes.backendUnavailable) {
      if (legacyMigrationPromiseRef.current) {
        await legacyMigrationPromiseRef.current.catch(() => undefined);
      }
      const localPendingForTarget = requests.filter(
        (r) => r && r.userId === target.id && r.status === 'pending'
      );
      await migrateLegacyPhoneDataToServer([target], localPendingForTarget);
      const retryLogin = await loginUserOnServer(target.id, expectedPass);
      if (retryLogin.ok && retryLogin.user) {
        const syncedUser: ManagedUser = { ...retryLogin.user, loginPassword: expectedPass };
        setManagedUsers((prev) => mergeServerAndLocalUsers([syncedUser], prev));
        setServerUserIds((prev) => (prev.includes(target.id) ? prev : [target.id, ...prev]));
        applyAuthenticatedMember(syncedUser, {
          serverRequests: retryLogin.requests || localPendingForTarget,
          dailyProgress: retryLogin.dailyProgress,
          resetWorkspace: true
        });
        showToast(`Welcome back, ${syncedUser.fullName} (${syncedUser.id})!`);
        return null;
      }
      const migRes = await registerUserOnServer({
        id: target.id,
        fullName: target.fullName,
        phone: target.phone || '+60',
        email: target.email || '',
        password: expectedPass,
        fundPassword: target.fundPassword || '',
        referralCode: target.referralCode || '',
        avatarLogo: target.avatarLogo || LOGOS.darkGreenGold,
        createdAt: target.createdAt
      });
      if (migRes.ok && migRes.user) {
        const syncedUser: ManagedUser = { ...migRes.user, loginPassword: expectedPass };
        setManagedUsers((prev) => mergeServerAndLocalUsers([syncedUser], prev));
        setServerUserIds((prev) => (prev.includes(target.id) ? prev : [target.id, ...prev]));
        applyAuthenticatedMember(syncedUser, {
          serverRequests: localPendingForTarget,
          resetWorkspace: true
        });
        showToast(`Welcome back, ${syncedUser.fullName} (${syncedUser.id})!`);
        return null;
      }
    }

    applyAuthenticatedMember(target, { resetWorkspace: true });
    showToast(`Welcome back, ${target.fullName} (${target.id})!`);
    return null;
  };

  const handleQuickUserLogin = (userId: string): string | null => {
    const target = managedUsers.find((u) => u.id === userId);
    if (!target) return 'Selected account not found.';
    if (target.status === 'banned') {
      return target.banReason || 'Account restricted. Please contact Live Support.';
    }
    setStoredUserSessionToken(null);
    legacySelfSyncedRef.current = '';
    applyAuthenticatedMember(target, { resetWorkspace: true });
    const pass = target.loginPassword || '123456';
    void loginUserOnServer(target.id, pass).then((srvRes) => {
      if (srvRes.ok && srvRes.user) {
        const merged: ManagedUser = { ...srvRes.user, loginPassword: pass };
        setManagedUsers((prev) => mergeServerAndLocalUsers([merged], prev));
        setWalletBalance(merged.walletBalance);
        setTotalEarnings(merged.totalEarnings);
        setActivePlanId(merged.activePlanId);
        setHasDeposited(merged.walletBalance > 0 || merged.activePlanId !== null);
        if (Array.isArray(srvRes.requests) && srvRes.requests.length > 0) {
          setRequests((prev) => mergeServerAndLocalRequests(srvRes.requests!, prev));
          setTransactions((prev) => mergeServerRequestsIntoTransactions(srvRes.requests!, prev));
        }
      } else {
        setUserSessionRefreshTick((v) => v + 1);
      }
    });
    showToast(`Signed in as ${target.fullName} (${target.id})!`);
    return null;
  };

  const handleUserRegister = async (payload: {
    memberId: string;
    fullName: string;
    phone: string;
    email: string;
    password: string;
    fundPassword: string;
    referralCode: string;
    avatarLogo: string;
  }): Promise<string | null> => {
    if (siteConfig.allowRegistrations === false) {
      return 'New member registrations are temporarily paused by Admin. Please check back shortly.';
    }
    const cleanName = payload.fullName.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim();
    const cleanPass = payload.password;
    const phoneDigitsCount = cleanPhone.replace(/[^0-9]/g, '').length;

    if (cleanName.length < 2) {
      return 'Please enter your full name (min 2 characters).';
    }
    if (phoneDigitsCount < 6 && !cleanEmail) {
      return 'Please enter a valid phone number or email address.';
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return 'Please enter a valid email address (or leave Email empty).';
    }
    if (cleanPass.length < 4 || cleanPass.length > 128) {
      return 'Password must be at least 4 characters.';
    }

    const createdAt = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    let activeId = payload.memberId.trim();
    // Save immediately to persistent server DB so Admin on any device sees this user!
    let srvRes = await registerUserOnServer({
      id: activeId,
      fullName: cleanName,
      phone: cleanPhone || '+60',
      email: cleanEmail,
      password: cleanPass,
      fundPassword: payload.fundPassword.trim(),
      referralCode: payload.referralCode.trim(),
      avatarLogo: payload.avatarLogo || LOGOS.darkGreenGold,
      createdAt
    });

    // If auto-generated ID happened to exist on server, automatically pick a fresh ID and retry once
    if (!srvRes.ok && srvRes.code === 'ID_EXISTS') {
      activeId = `RGF-${Math.floor(1000 + Math.random() * 9000)}`;
      srvRes = await registerUserOnServer({
        id: activeId,
        fullName: cleanName,
        phone: cleanPhone || '+60',
        email: cleanEmail,
        password: cleanPass,
        fundPassword: payload.fundPassword.trim(),
        referralCode: payload.referralCode.trim(),
        avatarLogo: payload.avatarLogo || LOGOS.darkGreenGold,
        createdAt
      });
    }

    let savedUser: ManagedUser;
    let savedToServer = false;

    if (srvRes.ok && srvRes.user) {
      savedUser = {
        ...srvRes.user,
        loginPassword: cleanPass,
        boundAccounts: [],
        paidSpinPlanIdsClaimed: [],
        freeTaskUsed: false
      };
      savedToServer = true;
    } else if (srvRes.isRateLimited || srvRes.status === 429) {
      return (
        srvRes.error ||
        'Server daily limit reached (429 / Error 1027). Please try registering again shortly.'
      );
    } else if (srvRes.backendUnavailable) {
      return 'Cannot create account right now: server is temporarily unreachable. Please try again shortly.';
    } else {
      return (
        srvRes.error ||
        'Could not save your account right now. Please check your details and try again.'
      );
    }

    const newUser = savedUser;

    setManagedUsers((prev) => [newUser, ...prev.filter((u) => u.id !== newUser.id)]);
    if (savedToServer) {
      setServerUserIds((prev) => (prev.includes(newUser.id) ? prev : [newUser.id, ...prev]));
      setServerUserCount((prev) => (typeof prev === 'number' ? prev + 1 : 1));
    }
    setFeedingRoundsDone(0);
    setTodayTaskIncome(0);
    setWorkRecords([]);
    setTransactions([]);
    setLivestockValue(0);
    setEarningsClaimedToday(false);
    setCheckedInToday(false);
    setLastSpinAt(null);
    setRanchTasks(DEFAULT_RANCH_TASKS);

    const welcomeMsg: SupportChatMessage = {
      id: `msg-${Date.now()}`,
      userId: newUser.id,
      sender: 'admin',
      senderName: 'RGF Live Support Admin',
      text: `Welcome ${cleanName} (${newUser.id})! Your RGF Royal Goat Farm account is active.`,
      timestamp: 'Now',
      readByAdmin: true,
      readByUser: false
    };
    setSupportMessages((prev) => {
      const next = [...prev, welcomeMsg];
      broadcastSupportMessages(next);
      return next;
    });

    applyAuthenticatedMember(newUser);
    showToast(
      savedToServer
        ? `Account saved! Welcome ${cleanName} (${newUser.id}).`
        : `Account created! Welcome ${cleanName} (${newUser.id}).`
    );
    return null;
  };

  const handleUserLogout = () => {
    setStoredUserSessionToken(null);
    knownReqStatusRef.current = new Map();
    setWalletBalance(0);
    setTotalEarnings(0);
    setActivePlanId(null);
    setPlanActivatedAt(null);
    setPlanExpiresAt(null);
    setLivestockValue(0);
    setHasDeposited(false);
    setTodayTaskIncome(0);
    setFeedingRoundsDone(0);
    setEarningsClaimedToday(false);
    setWorkRecords([]);
    setTransactions([]);
    setSpinCredits(0);
    setTotalSpinsUsed(0);
    setPaidSpinPlanIdsClaimed([]);
    setFreeTaskUsed(false);
    freeTaskLockedRef.current = false;
    setRanchTasks(DEFAULT_RANCH_TASKS);
    setIsAuthenticated(false);
    setScreen('home');
    showToast('Signed out cleanly. Sign in anytime with your Member ID or Phone.');
  };

  const visibleRanchTasks = ranchTasks.filter((t) => t.enabled);
  const completedRanchCount =
    visibleRanchTasks.filter((t) => t.status === 'completed').length +
    (maxFeedingRounds > 0 && feedingRoundsDone >= maxFeedingRounds ? 1 : 0);
  const totalProgressGoal = Math.max(1, visibleRanchTasks.length + 1);
  const progressPercent = Math.min(100, Math.round((completedRanchCount / totalProgressGoal) * 100));

  const adminAuthModal = showAdminLoginModal && (
    <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
      <form
        onSubmit={handleUnlockAdmin}
        className="bg-white w-full max-w-[360px] rounded-3xl p-5 space-y-4 shadow-2xl border border-[#cde0d1]"
      >
        <div className="flex items-center justify-between border-b border-[#e4ece6] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#14532d]" />
            <h3 className="text-sm font-extrabold text-[#132a1c]">Admin Domain Login (/admin)</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAdminLoginModal(false);
              setAdminLoginError('');
              exitAdminUrl();
            }}
            className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl px-3 py-2 text-[11px] text-[#14532d] leading-snug">
          {serverStatusInfo.checked && !serverStatusInfo.reachable
            ? 'Offline preview mode: Admin actions stay local until live Cloud SQL is connected.'
            : serverStatusInfo.claimed
            ? 'Cloud SQL Live: Enter your saved Admin password to access & manage all devices.'
            : 'First-time Cloud SQL setup: Enter any 4+ character password to secure Admin for all devices.'}
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <label className="font-bold text-[#3f5949] block mb-1">Admin Email</label>
            <input
              type="email"
              value={adminEmailInput}
              onChange={(e) => {
                setAdminEmailInput(e.target.value);
                setAdminLoginError('');
              }}
              placeholder={siteConfig.adminEmail}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs font-bold outline-none focus:border-[#16a34a]"
            />
          </div>

          <div>
            <label className="font-bold text-[#3f5949] block mb-1">
              {serverStatusInfo.claimed || !serverStatusInfo.checked
                ? 'Admin Password'
                : 'Set New Admin Password (4+ chars)'}
            </label>
            <div className="relative flex items-center">
              <input
                type={showLoginPass ? 'text' : 'password'}
                value={adminPasscodeInput}
                onChange={(e) => {
                  setAdminPasscodeInput(e.target.value);
                  setAdminLoginError('');
                }}
                placeholder="••••"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-mono text-sm font-bold outline-none focus:border-[#16a34a]"
              />
              <button
                type="button"
                onClick={() => setShowLoginPass((prev) => !prev)}
                aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                className="absolute right-3 text-[#5c7264] hover:text-[#14532d]"
              >
                {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {adminLoginError && (
            <p className="text-[11px] font-bold text-[#b91c1c]">{adminLoginError}</p>
          )}
        </div>

        <button
          type="submit"
          className="w-full bg-[#14532d] hover:bg-[#166534] border-b-[3px] border-[#052e16] active:border-b active:translate-y-[1px] text-white font-extrabold text-xs py-3 rounded-xl transition-all"
        >
          {serverStatusInfo.claimed || !serverStatusInfo.checked
            ? 'Unlock Admin & Cloud SQL'
            : 'Save Password & Unlock Admin'}
        </button>
      </form>
    </div>
  );

  if (adminOpen) {
    return (
      <>
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[450px] z-[70] bg-[#14532d] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border border-emerald-400/30">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <p className="text-xs font-semibold leading-snug">{toast}</p>
          </div>
        )}
        <AppErrorBoundary
          scope="Admin Control Center"
          onExitScope={handleAdminLogout}
        >
        <React.Suspense
          fallback={
            <div className="min-h-screen bg-[#f7f9f5] flex flex-col items-center justify-center p-6 text-center gap-3">
              <div className="w-8 h-8 rounded-full border-3 border-[#cde0d1] border-t-[#16a34a] animate-spin" />
              <p className="text-xs font-extrabold text-[#14532d]">Loading Admin Control Center...</p>
            </div>
          }
        >
        <AdminPanel
          siteConfig={siteConfig}
          setSiteConfig={setSiteConfig}
          gateways={gateways}
          setGateways={setGateways}
          tiers={tiers}
          setTiers={setTiers}
          ranchTasks={ranchTasks}
          setRanchTasks={setRanchTasks}
          requests={requests}
          onApproveRequest={handleApproveRequest}
          onRejectRequest={handleRejectRequest}
          onAdminDeleteRequest={handleAdminDeleteRequest}
          walletBalance={walletBalance}
          livestockValue={livestockValue}
          totalEarnings={totalEarnings}
          hasDeposited={hasDeposited}
          activePlanId={activePlanId}
          feedingRoundsDone={feedingRoundsDone}
          transactions={transactions}
          supportMessages={supportMessages}
          onAdminSendSupportReply={handleAdminSendSupportReply}
          onAdminNotifyUserToChat={handleAdminNotifyUserToChat}
          onMarkSupportReadByAdmin={handleMarkSupportReadByAdmin}
          onClearSupportChat={handleClearSupportChat}
          onAdminCreditDebit={handleAdminCreditDebit}
          onAdminAssignPlan={handleAdminAssignPlan}
          onAdminResetUserToZero={handleAdminResetUserToZero}
          onAdminResetDailyProgress={handleAdminResetDailyProgress}
          onAdminAdjustSpinCredits={handleAdminAdjustSpinCredits}
          activeSpinCredits={spinCredits}
          activeTotalSpinsUsed={totalSpinsUsed}
          onResetAllDefaults={handleResetAllDefaults}
          userProfile={userProfile}
          managedUsers={managedUsers}
          onAdminToggleBanUser={handleAdminToggleBanUser}
          onAdminDeleteUser={handleAdminDeleteUser}
          onAdminCreateUser={handleAdminCreateUser}
          onAdminSwitchActiveUser={handleAdminSwitchActiveUser}
          onAdminUpdateUserFull={handleAdminUpdateUserFull}
          cashCodes={cashCodes}
          onAdminCreateCashCode={handleAdminCreateCashCode}
          onAdminToggleCashCode={handleAdminToggleCashCode}
          onAdminDeleteCashCode={handleAdminDeleteCashCode}
          moderatorApplications={moderatorApplications}
          managementRanks={managementRanks}
          setManagementRanks={setManagementRanks}
          onAdminUpdateUserReferrals={handleAdminUpdateUserReferrals}
          onAdminReviewModeratorApp={handleAdminReviewModeratorApp}
          onAdminPayModeratorSalary={handleAdminPayModeratorSalary}
          onAdminDeleteModeratorApp={handleAdminDeleteModeratorApp}
          planUpgradeReturns={planUpgradeReturns}
          onAdminProcessPlanReturn={handleAdminProcessPlanReturn}
          onAdminManualPlanCloseBonus={handleAdminManualPlanCloseBonus}
          merchantAdminToken={merchantAdminToken}
          setMerchantAdminToken={setMerchantAdminToken}
          onServerOrderSynced={handleServerOrderSynced}
          serverUserCount={serverUserCount}
          localOnlyUserCount={
            merchantAdminToken
              ? managedUsers.filter((u) => !serverUserIds.includes(u.id)).length
              : 0
          }
          serverSyncing={serverSyncing}
          lastServerSyncAt={lastServerSyncAt}
          serverSyncError={serverSyncError}
          onRefreshServerUsers={() => void handleRefreshServerUsers(false)}
          onRescueLocalUsers={() => void handleRescueLocalUsers()}
          onFlushSyncQueue={() => void handleFlushSyncQueue(true)}
          onRestoreCloudData={(members, cloudReqs, cloudMessages) =>
            void handleRestoreCloudData(members, cloudReqs, cloudMessages)
          }
          onAdminLogout={handleAdminLogout}
          onUpdateServerAdminPassword={handleUpdateServerAdminPassword}
          onSaveSiteControls={(nextCfg, silent) => void handleSaveSiteControls(nextCfg, silent)}
          siteControlsSaving={siteControlsSaving}
          siteControlsSyncedAt={siteControlsSyncedAt}
          onSaveCmsContent={(nextCfg, silent) => handleSaveCmsContent(nextCfg, silent)}
          cmsSaving={cmsSaving}
          cmsSyncedAt={cmsSyncedAt}
          serverReachable={!serverStatusInfo.checked || serverStatusInfo.reachable}
          serverStatusChecked={serverStatusInfo.checked}
          onRequestServerUnlock={() =>
            openServerUnlockForAction(null, serverStatusInfo.claimed)
          }
          onAdminRestoreLegacyBalance={(userId) => {
            const target = managedUsers.find((u) => u.id === userId);
            if (!target?.legacySnapshot) return;
            if (!merchantAdminToken) {
              openServerUnlockForAction(null, serverStatusInfo.claimed);
              showToast('Unlock Server Admin passcode first to restore balances permanently.');
              return;
            }
            const snap = target.legacySnapshot;
            const nextBalance = Number(Math.max(target.walletBalance || 0, snap.walletBalance || 0).toFixed(2));
            const nextEarnings = Number(Math.max(target.totalEarnings || 0, snap.totalEarnings || 0).toFixed(2));
            const nextPlan = target.activePlanId || snap.activePlanId || null;
            void patchAdminUserOnServer(merchantAdminToken, userId, {
              walletBalance: nextBalance,
              totalEarnings: nextEarnings,
              activePlanId: nextPlan,
              clearLegacySnapshot: true
            }).then((res) => {
              if (res.ok) {
                setManagedUsers((prev) =>
                  prev.map((u) =>
                    u.id === userId
                      ? {
                          ...u,
                          walletBalance: nextBalance,
                          totalEarnings: nextEarnings,
                          activePlanId: nextPlan,
                          legacySnapshot: undefined
                        }
                      : u
                  )
                );
                if (userId === userProfile.memberId && !activeUserDeleted) {
                  setWalletBalance(nextBalance);
                  setTotalEarnings(nextEarnings);
                  if (nextPlan) setActivePlanId(nextPlan);
                }
                void handleRefreshServerUsers(true);
                showToast(`Restored ${target.fullName} (${userId}): RM ${nextBalance.toFixed(2)}!`);
              } else {
                showToast(res.error || 'Could not restore old balance right now.');
              }
            });
          }}
          onClose={() => {
            // Keep the 30-day HttpOnly Admin session active when previewing the site so returning to /admin does not ask to unlock Cloud SQL again
            safeStorageRemove(ADMIN_UI_OPEN_KEY);
            setAdminOpen(false);
            exitAdminUrl();
          }}
          showToast={showToast}
        />
        </React.Suspense>
        </AppErrorBoundary>

        {showInlineServerUnlockModal && (
          <div className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[80] flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleSubmitInlineServerUnlock(e)}
              className="bg-white w-full max-w-[380px] rounded-3xl p-5 space-y-4 shadow-2xl border-2 border-[#16a34a]"
            >
              <div className="flex items-center justify-between border-b border-[#e4ece6] pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#16a34a]" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[#132a1c]">
                      {serverStatusInfo.claimed
                        ? 'Unlock Cloud SQL Server Admin'
                        : 'Set Server Admin Password Once'}
                    </h3>
                    <p className="text-[11px] text-[#5c7264]">
                      Required so approvals &amp; WhatsApp links save to Cloud SQL
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pendingAdminServerActionRef.current = null;
                    setShowInlineServerUnlockModal(false);
                    setInlineUnlockError('');
                  }}
                  className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl p-3 text-[11.5px] text-[#14532d] leading-snug">
                {serverStatusInfo.claimed
                  ? 'Enter your Server Admin password to unlock Cloud SQL. Your queued approval / save will run immediately after unlock.'
                  : 'Create a Server Admin password (4+ characters). This protects Cloud SQL across all admin devices and immediately runs your queued action.'}
              </div>

              <div className="space-y-1.5 text-xs">
                <label className="font-bold text-[#3f5949] block">
                  {serverStatusInfo.claimed ? 'Server Admin Password' : 'New Server Admin Password'}
                </label>
                <div className="relative flex items-center">
                  <input
                    type={inlineUnlockShowPass ? 'text' : 'password'}
                    value={inlineUnlockPass}
                    onChange={(e) => {
                      setInlineUnlockPass(e.target.value);
                      setInlineUnlockError('');
                    }}
                    placeholder="Enter 4+ character password"
                    autoFocus
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] font-mono text-sm font-bold outline-none focus:border-[#16a34a]"
                  />
                  <button
                    type="button"
                    onClick={() => setInlineUnlockShowPass((prev) => !prev)}
                    aria-label={inlineUnlockShowPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 text-[#5c7264] hover:text-[#14532d]"
                  >
                    {inlineUnlockShowPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {inlineUnlockError && (
                  <p className="text-[11px] font-bold text-[#b91c1c]">{inlineUnlockError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={inlineUnlockBusy}
                className="w-full bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#052e16] active:border-b active:translate-y-[1px] text-white font-extrabold text-xs py-3 rounded-xl transition-all disabled:opacity-60"
              >
                {inlineUnlockBusy
                  ? 'Unlocking & Syncing Cloud SQL...'
                  : serverStatusInfo.claimed
                  ? 'Unlock & Execute Action'
                  : 'Save Password & Execute Action'}
              </button>
            </form>
          </div>
        )}
      </>
    );
  }

  const currentManagedUser = managedUsers.find((u) => u.id === userProfile.memberId) || null;
  const unreadAdminMessages = supportMessages.filter(
    (m) =>
      m.sender === 'admin' &&
      !m.readByUser &&
      (m.userId || userProfile.memberId) === userProfile.memberId
  );
  const userUnreadSupportCount = unreadAdminMessages.length;
  const latestUnreadAdminMsg = unreadAdminMessages[unreadAdminMessages.length - 1] || null;
  const showUserChatInvitePopup = Boolean(
    latestUnreadAdminMsg &&
      activeModal !== 'help' &&
      dismissedChatNotifId !== latestUnreadAdminMsg.id
  );
  const activeUserChatMessages = supportMessages.filter(
    (m) => (m.userId || userProfile.memberId) === userProfile.memberId
  );

  const topLevelInstallUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?install=1` : '/?install=1';

  const runDirectPwaInstall = async () => {
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      setActiveModal(null);
      showToast('RGF Royal Goat Farm App installed successfully!');
    } else {
      setShowManualPwaGuide(true);
    }
  };

  const downloadAppModal = activeModal === 'download' && (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[65] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-[400px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl text-center animate-pop-in">
        {/* Top Gradient Brand Banner */}
        <div className="bg-gradient-to-r from-[#14532d] via-[#15803d] to-[#166534] px-4 py-3.5 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="RGF App"
              className="w-8 h-8 rounded-xl border border-amber-300 object-cover bg-white shrink-0"
            />
            <div className="text-left min-w-0">
              <h3 className="text-sm font-extrabold leading-tight truncate">
                Download Our App
              </h3>
              <p className="text-[10.5px] text-emerald-100/90 truncate">
                Official RGF · All Devices (PWA)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Close Download Our App modal"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[78vh] overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-[#f7f9f5]">
          {/* App Preview Card (clicking card also fires native install prompt when ready) */}
          <div
            onClick={() => {
              if (isInstallable && !isInstalled) {
                void runDirectPwaInstall();
              }
            }}
            className={`bg-white border border-[#cde0d1] rounded-2xl p-3.5 flex items-center gap-3.5 text-left shadow-xs ${
              isInstallable && !isInstalled ? 'cursor-pointer hover:border-[#16a34a] transition' : ''
            }`}
          >
            <div className="relative shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="RGF App Icon"
                className="w-[64px] h-[64px] rounded-2xl object-cover border-2 border-[#16a34a] shadow-md"
              />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-[1px] rounded-md bg-[#14532d] text-[#fef08a] text-[8px] font-black whitespace-nowrap border border-[#facc15]/60">
                PWA APP
              </span>
            </div>
            <div className="min-w-0 space-y-0.5">
              <span className="inline-block px-2 py-0.5 rounded bg-[#dcfce7] text-[#14532d] text-[9px] font-black">
                {isInstallable
                  ? 'READY TO INSTALL'
                  : isInstalled
                  ? 'INSTALLED'
                  : 'ALL-DEVICE BUILD'}
              </span>
              <p className="text-sm font-extrabold text-[#132a1c] leading-tight truncate">
                RGF · Royal Goat Farm
              </p>
              <p className="text-[11px] text-[#5c7264] leading-snug">
                1-Tap Launch · Full-Screen UI · Offline Ready
              </p>
            </div>
          </div>

          {isInstalled ? (
            <div className="bg-[#dcfce7] border border-[#86efac] rounded-2xl p-3.5 text-xs font-extrabold text-[#14532d] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
              <span>RGF App is already installed on this device!</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Primary Auto / 1-Tap Action */}
              {isInstallable ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => void runDirectPwaInstall()}
                    className="relative overflow-hidden w-full min-h-[50px] bg-gradient-to-r from-[#14532d] via-[#16a34a] to-[#15803d] border-b-[4px] border-[#052e16] active:border-b active:translate-y-[2px] text-white font-extrabold text-sm py-3.5 px-4 rounded-2xl inline-flex items-center justify-center gap-2 shadow-md transition-all"
                  >
                    <span className="absolute inset-y-0 w-12 bg-white/25 animate-shine-sweep pointer-events-none" />
                    <Download className="w-4 h-4 relative shrink-0" />
                    <span className="relative">Install App Now (1-Tap)</span>
                  </button>
                  <p className="text-[10.5px] text-[#5c7264]">
                    Tap once above to open your device&apos;s official install popup immediately.
                  </p>
                </div>
              ) : isInIframe ? (
                <div className="space-y-1.5">
                  <a
                    href={topLevelInstallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative overflow-hidden w-full min-h-[50px] bg-gradient-to-r from-[#14532d] via-[#16a34a] to-[#15803d] border-b-[4px] border-[#052e16] active:border-b active:translate-y-[2px] text-white font-extrabold text-xs py-3.5 px-4 rounded-2xl inline-flex items-center justify-center gap-2 shadow-md transition-all"
                  >
                    <span className="absolute inset-y-0 w-12 bg-white/25 animate-shine-sweep pointer-events-none" />
                    <ExternalLink className="w-4 h-4 relative shrink-0" />
                    <span className="relative">Launch &amp; Auto-Install PWA App</span>
                  </a>
                  <p className="text-[10.5px] text-[#5c7264]">
                    Opens directly in your main browser so 1-tap install activates automatically.
                  </p>
                </div>
              ) : isCheckingPrompt ? (
                <div className="w-full min-h-[50px] rounded-2xl bg-[#eef7f0] border border-[#b7dcc1] px-4 py-3 text-xs font-extrabold text-[#14532d] flex items-center justify-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-[#16a34a] border-t-transparent animate-spin shrink-0" />
                  <span>Preparing automatic installer…</span>
                </div>
              ) : isIOS ? (
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 text-left space-y-1.5 text-[11.5px] text-[#3f5949]">
                  <p className="font-extrabold text-[#14532d] flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                    <span>iPhone / iPad Quick Install (Safari)</span>
                  </p>
                  <p>
                    Tap <strong>Share</strong> → <strong>Add to Home Screen</strong> → <strong>Add</strong>.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 text-left space-y-2 text-[11.5px] text-[#3f5949]">
                  <p className="font-extrabold text-[#14532d]">
                    Direct App Download &amp; Browser Install
                  </p>
                  <p>
                    Tap <strong>Download App Launcher</strong> below to save the RGF shortcut directly to your phone Downloads, or tap menu <strong>⋮ → Install app</strong> in Chrome/Edge.
                  </p>
                </div>
              )}

              {/* Always-working Direct Download & Copy Link Actions (never leaves user stuck!) */}
              <div className="grid grid-cols-1 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleDownloadAppLauncher}
                  className="w-full min-h-[46px] bg-[#14532d] hover:bg-[#166534] text-white font-extrabold text-xs py-3 px-4 rounded-2xl inline-flex items-center justify-center gap-2 shadow-sm transition"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download App Launcher File (.html)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyAppLink()}
                  className="w-full min-h-[40px] bg-white hover:bg-[#eef7f0] border border-[#cde0d1] text-[#14532d] font-bold text-[11.5px] py-2 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>Copy App Link (Open in Chrome / Safari)</span>
                </button>
              </div>

              {/* In-App Browser Notice */}
              {isInAppBrowser && (
                <div className="bg-[#fef3c7] border border-[#f59e0b]/45 rounded-xl p-2.5 text-left flex items-start gap-2 text-[11px] text-[#78350f]">
                  <Globe className="w-4 h-4 shrink-0 mt-0.5 text-[#b45309]" />
                  <span>
                    In-app browser detected. Tap <strong>⋮ / Share</strong> →{' '}
                    <strong>Open in Chrome / Safari</strong> to install automatically.
                  </span>
                </div>
              )}

              {/* Collapsible Manual Steps (hidden by default so launch flow stays clean) */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowManualPwaGuide((prev) => !prev)}
                  className="text-[11px] font-bold text-[#15803d] hover:text-[#14532d] underline underline-offset-2"
                >
                  {showManualPwaGuide
                    ? 'Hide manual browser steps'
                    : 'Manual steps (Android · iPhone · PC)'}
                </button>
              </div>

              {showManualPwaGuide && (
                <div className="space-y-2 text-left pt-1">
                  <div className="grid grid-cols-3 gap-1.5 bg-[#e6efe8] p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPwaGuideTab('android')}
                      className={`min-h-[34px] rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-all ${
                        pwaGuideTab === 'android'
                          ? 'bg-[#14532d] text-white shadow-xs'
                          : 'text-[#3f5949] hover:text-[#14532d]'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 shrink-0" />
                      <span>Android</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPwaGuideTab('ios')}
                      className={`min-h-[34px] rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-all ${
                        pwaGuideTab === 'ios'
                          ? 'bg-[#14532d] text-white shadow-xs'
                          : 'text-[#3f5949] hover:text-[#14532d]'
                      }`}
                    >
                      <Share className="w-3.5 h-3.5 shrink-0" />
                      <span>iPhone/iPad</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPwaGuideTab('desktop')}
                      className={`min-h-[34px] rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-all ${
                        pwaGuideTab === 'desktop'
                          ? 'bg-[#14532d] text-white shadow-xs'
                          : 'text-[#3f5949] hover:text-[#14532d]'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5 shrink-0" />
                      <span>PC / Mac</span>
                    </button>
                  </div>

                  <div className="bg-white border border-[#cde0d1] rounded-2xl p-3 space-y-1.5 text-[11px] text-[#3f5949] leading-snug">
                    {pwaGuideTab === 'android' && (
                      <>
                        <p className="font-extrabold text-[#14532d]">Android (Chrome / Samsung / Edge)</p>
                        <p><strong>1.</strong> Tap menu (<strong>⋮</strong>) top-right → <strong>Install app</strong> / <strong>Add to Home screen</strong>.</p>
                        <p><strong>2.</strong> Confirm <strong>Install</strong>.</p>
                      </>
                    )}
                    {pwaGuideTab === 'ios' && (
                      <>
                        <p className="font-extrabold text-[#14532d]">iPhone / iPad (Safari)</p>
                        <p><strong>1.</strong> Tap <strong>Share</strong> icon in Safari.</p>
                        <p><strong>2.</strong> Tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</p>
                      </>
                    )}
                    {pwaGuideTab === 'desktop' && (
                      <>
                        <p className="font-extrabold text-[#14532d]">Windows / Mac / Chromebook</p>
                        <p><strong>1.</strong> Click <strong>Install (⊕)</strong> in the address bar (or menu <strong>⋮ → Apps → Install</strong>).</p>
                        <p><strong>2.</strong> Click <strong>Install</strong>.</p>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (siteConfig.maintenanceMode) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef3ec] flex items-center justify-center p-4 text-[#132a1c]">
        {adminAuthModal}
        <div className="bg-white border border-[#cde0d1] rounded-3xl p-6 max-w-[360px] w-full mx-auto text-center space-y-4 shadow-md">
          <img
            src={LOGOS.darkGreenGold}
            alt={siteConfig.brandName}
            className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#16a34a]"
          />
          <div className="space-y-1.5">
            <h1 className="text-base font-extrabold text-[#14532d]">{siteConfig.brandName}</h1>
            <p className="text-xs text-[#4b6355] leading-relaxed">{siteConfig.maintenanceMessage}</p>
          </div>
        </div>
      </div>
    );
  }

  if (activeUserDeleted || currentManagedUser?.status === 'banned') {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#eef3ec] flex items-center justify-center p-4 text-[#132a1c]">
        {adminAuthModal}
        <div className="bg-white border border-[#fecaca] rounded-3xl p-6 max-w-[380px] w-full mx-auto text-center space-y-4 shadow-md">
          <img
            src={LOGOS.darkGreenGold}
            alt={siteConfig.brandName}
            className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#ef4444]"
          />
          <div className="space-y-1.5">
            <h1 className="text-base font-extrabold text-[#991b1b]">
              {activeUserDeleted ? 'Account Removed' : 'Account Suspended'}
            </h1>
            <p className="text-xs text-[#4b6355] leading-relaxed">
              {activeUserDeleted
                ? 'This member account has been removed from RGF Royal Goat Farm.'
                : currentManagedUser?.banReason ||
                  'Your account has been temporarily restricted. Please contact 24/7 Live Support.'}
            </p>
          </div>
          {!activeUserDeleted ? (
            <button
              type="button"
              onClick={() => {
                handleMarkSupportReadByUser();
                setActiveModal('help');
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-[#16a34a] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contact Live Support</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveUserDeleted(false);
                setUserProfile(DEFAULT_USER_PROFILE);
                setManagedUsers(DEFAULT_MANAGED_USERS);
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-[#16a34a] text-white text-xs font-extrabold"
            >
              Start Fresh Member Session
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        {adminAuthModal}
        {downloadAppModal}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[450px] z-[70] bg-[#14532d] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border border-emerald-400/30">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <p className="text-xs font-semibold leading-snug">{toast}</p>
          </div>
        )}
        <AuthScreen
          siteConfig={siteConfig}
          managedUsers={managedUsers}
          onLogin={handleUserLogin}
          onQuickUserLogin={handleQuickUserLogin}
          onRegister={handleUserRegister}
          onOpenDownloadApp={handleDownloadAppClick}
          isPwaInstalled={isInstalled}
          lang={lang}
          onChangeLang={setLang}
        />
      </>
    );
  }

  return (
    <div
      data-rgf-theme={themeMode}
      className="rgf-outer min-h-screen w-full overflow-x-hidden flex justify-center"
    >
      {adminAuthModal}
      {/* Clean Responsive Web App Shell (No fake phone frame or 9:41 bar) */}
      <div className="rgf-shell w-full max-w-[480px] md:max-w-[540px] min-h-screen sm:border-x sm:shadow-sm flex flex-col relative overflow-x-hidden">

        {/* Toast Feedback */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[450px] z-50 bg-[#14532d] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border border-emerald-400/30">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <p className="text-xs font-semibold leading-snug">{toast}</p>
          </div>
        )}

        {/* Live Admin Chat Invitation / Unread Message Popup for User */}
        {showUserChatInvitePopup && latestUnreadAdminMsg && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-[450px] z-[58] bg-white border-2 border-[#f59e0b] rounded-2xl p-3.5 shadow-2xl space-y-2.5 animate-pop-in">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#f59e0b] text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#132a1c] leading-tight">
                    {latestUnreadAdminMsg.isChatInvite
                      ? 'Admin Support Wants to Chat!'
                      : 'New Message from Admin Support'}
                  </p>
                  <p className="text-[11px] text-[#4b6355] mt-1 line-clamp-2 leading-snug">
                    {latestUnreadAdminMsg.text}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDismissedChatNotifId(latestUnreadAdminMsg.id)}
                aria-label="Dismiss notification"
                className="w-7 h-7 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDismissedChatNotifId(latestUnreadAdminMsg.id);
                  handleMarkSupportReadByUser();
                  setActiveModal('help');
                }}
                className="flex-1 min-h-[38px] rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Open Chat Now</span>
              </button>
              <button
                type="button"
                onClick={() => setDismissedChatNotifId(latestUnreadAdminMsg.id)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#f1f5f2] hover:bg-[#e2ece4] text-[#3f5949] text-xs font-bold"
              >
                Later
              </button>
            </div>
          </div>
        )}

        {/* PWA Offline Indicator */}
        {!isOnline && (
          <div className="bg-[#f59e0b] text-white px-3.5 py-2 text-[11px] font-extrabold flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>Offline Mode — Viewing cached RGF Royal Goat Farm data</span>
          </div>
        )}

        {/* Site-Wide English Closed Day Notification Banner */}
        {closedDayStatus.isClosedNow && (
          <div className="bg-[#991b1b] text-white px-3.5 py-2.5 flex items-center justify-between gap-2.5 border-b border-[#7f1d1d] z-20">
            <div className="flex items-start gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[#fef08a] shrink-0 mt-0.5" />
              <div className="min-w-0 text-[11px] leading-snug">
                <p className="font-black uppercase tracking-wide text-[#fef08a] truncate">
                  Closed Day Notice · {closedDayStatus.dayName}
                </p>
                <p className="text-white/95 font-medium truncate">
                  {closedDayStatus.incomeBlocked && closedDayStatus.withdrawBlocked
                    ? `Income & withdrawals are paused today. Reopens ${closedDayStatus.nextOpenDayName}.`
                    : closedDayStatus.incomeBlocked
                    ? `Daily tasks & income are paused today. Reopens ${closedDayStatus.nextOpenDayName}.`
                    : closedDayStatus.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setClosedDayModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-white text-[#991b1b] text-[10px] font-black uppercase shrink-0 hover:bg-[#fee2e2] transition"
            >
              Notice
            </button>
          </div>
        )}

        {/* ==================== MAIN WEB CONTENT ==================== */}
        <div className="flex-1 pb-24">

          {/* ---------------------------------------------------------------
              SCREEN 1: HOME & SERVICES (ROYAL GOAT FARM)
             --------------------------------------------------------------- */}
          {screen === 'home' && (
            <div className="space-y-2 pb-3">
              {/* Compact Sticky Brand Header */}
              <header className="rgf-header px-3 py-2 flex items-center justify-between gap-2 backdrop-blur-md border-b sticky top-0 z-20">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-full border-2 border-[#15803d] bg-[#f7f9f5] overflow-hidden shadow-xs shrink-0">
                    <img
                      src={LOGOS.darkGreenGold}
                      alt="RGF Royal Goat Farm Logo"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1
                      className={`text-[12.5px] sm:text-[14px] font-black tracking-tight leading-tight truncate ${
                        siteConfig.siteHeadingColor ? 'rgf-dyn-heading' : 'rgf-magic-emerald'
                      }`}
                    >
                      {siteConfig.brandName}
                    </h1>
                    <p className="text-[9.5px] rgf-dyn-muted font-semibold truncate">
                      {siteConfig.tagline}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <LanguageToggle lang={lang} onChange={setLang} compact />
                  <button
                    onClick={() => setShowThemePicker(true)}
                    aria-label={t.colorMode}
                    title={t.colorMode}
                    className="w-8 h-8 rounded-full bg-white border border-[#dce6de] border-b-2 flex items-center justify-center text-[#14532d] hover:bg-[#edf3ee] active:translate-y-[1px] transition relative"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    {themeMode !== 'sage' && (
                      <span
                        className="absolute bottom-1 right-1 w-2 h-2 rounded-full border border-white"
                        style={{
                          backgroundColor: (
                            RGF_THEME_MODES.find((t) => t.id === themeMode) ||
                            RGF_THEME_MODES[0]
                          ).swatchAccent
                        }}
                      />
                    )}
                  </button>
                  <button
                    onClick={() => navigateTo('profile')}
                    aria-label={t.my}
                    className="w-8 h-8 rounded-full bg-[#e4ece6] border border-[#c6d7cb] border-b-2 flex items-center justify-center text-[#14532d] font-bold text-xs hover:bg-[#d6e4da] active:translate-y-[1px] transition"
                  >
                    <User className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setActiveModal('notifications')}
                    aria-label="Notifications"
                    className="w-8 h-8 rounded-full bg-white border border-[#dce6de] border-b-2 flex items-center justify-center text-[#132a1c] hover:bg-[#edf3ee] active:translate-y-[1px] transition relative"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-500" />
                  </button>
                </div>
              </header>

              {/* Top Notification: Official WhatsApp & Telegram Community Groups (Admin-managed, × returns on reload) */}
              {showCommunityNotif && (
                <TopCommunityNotifBar
                  siteConfig={siteConfig}
                  isDarkTheme={themeMode === 'midnight'}
                  onDismiss={() => setShowCommunityNotif(false)}
                  lang={lang}
                />
              )}

              {/* Live Completed Big Tasks Ticker Bar */}
              <LiveTaskTicker
                siteConfig={siteConfig}
                workRecords={workRecords}
                managedUsers={managedUsers}
                isDarkTheme={themeMode === 'midnight'}
                onOpenTasks={() => navigateTo('ranch')}
                lang={lang}
              />

              {/* Admin-Controlled Dynamic Live Text Banner */}
              <DynamicAdminTextBar siteConfig={siteConfig} />

              {/* Compact Interactive Multi-Slide Hero Goat Farm Slider */}
              <HeroFarmSlider
                siteConfig={siteConfig}
                onOpenIncomePlans={(tab) => {
                  setIncomeTab(tab || 'dairy');
                  navigateTo('income');
                }}
              />

              {/* Crisp Non-Truncated 3D Stat Cards */}
              <div className="mx-3.5 grid grid-cols-2 gap-2">
                <button
                  onClick={() => navigateTo('ranch')}
                  className="rgf-stat-3d rgf-tile-3d relative overflow-hidden bg-gradient-to-b from-white via-[#f3fcf6] to-[#e3f7ea] border border-[#86efac] border-b-[4px] border-b-[#16a34a] rounded-2xl px-2.5 py-2 flex items-center gap-2 text-left group"
                >
                  <span className="shrink-0 w-10 h-10 flex items-center justify-center rgf-icon-bob">
                    <StatVault2DIcon className="w-10 h-10" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[9.5px] text-[#356347] font-extrabold block leading-tight">
                      {tr(lang, 'Goat Assets', 'Aset Kambing')}
                    </span>
                    <span className="text-[13.5px] sm:text-[14.5px] font-black text-[#0f3d21] tabular-nums block leading-tight mt-0.5 whitespace-nowrap">
                      RM {livestockValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </button>

                <button
                  onClick={() => navigateTo('tasks')}
                  className="rgf-stat-3d rgf-tile-3d relative overflow-hidden bg-gradient-to-b from-white via-[#fffdf2] to-[#fef3c7] border border-[#fcd34d] border-b-[4px] border-b-[#d97706] rounded-2xl px-2.5 py-2 flex items-center gap-2 text-left group"
                >
                  <span className="shrink-0 w-10 h-10 flex items-center justify-center rgf-icon-bob-delay-1">
                    <StatClipboard2DIcon active={canProcessPlanWork} className="w-10 h-10" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[9.5px] text-[#78350f] font-extrabold block leading-tight">
                      {tr(lang, 'Daily Tasks', 'Tugas Harian')}
                    </span>
                    <span
                      className={`text-[13px] sm:text-[14px] font-black tabular-nums block leading-tight mt-0.5 whitespace-nowrap ${
                        canProcessPlanWork ? 'text-[#14532d]' : 'text-[#b45309]'
                      }`}
                    >
                      {canProcessPlanWork
                        ? `${feedingRoundsDone} / ${maxFeedingRounds} ${tr(lang, 'Done', 'Siap')}`
                        : tr(lang, 'Locked', 'Terkunci')}
                    </span>
                  </div>
                </button>
              </div>

              {/* Unique 3D Jewel-Colored Quick Action Menu Grid (Visible Right Above the Fold!) */}
              <div className="mx-3.5 grid grid-cols-3 gap-2">
                <button
                  onClick={() => openDepositFlow()}
                  style={{ animationDelay: '30ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#ecfdf5] via-[#d1fae5] to-[#86efac] border border-[#4ade80] border-b-[4px] border-b-[#059669] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="absolute inset-y-0 w-10 bg-white/35 rgf-sheen-fast pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob group-hover:scale-110 transition-transform">
                    <QuickActionIcon type="deposit" />
                  </span>
                  <span className="relative text-[11px] font-black text-[#064e3b] mt-0.5 leading-tight">
                    {t.deposit}
                  </span>
                  <span className="relative text-[9px] text-[#047857] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Top-Up RM', 'Tambah RM')}
                  </span>
                </button>

                <button
                  onClick={openWithdrawFlow}
                  style={{ animationDelay: '75ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#fffbeb] via-[#fef3c7] to-[#fcd34d] border border-[#fbbf24] border-b-[4px] border-b-[#d97706] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob-delay-1 group-hover:scale-110 transition-transform">
                    <QuickActionIcon type="withdraw" />
                  </span>
                  <span className="relative text-[11px] font-black text-[#78350f] mt-0.5 leading-tight">
                    {t.withdraw}
                  </span>
                  <span className="relative text-[9px] text-[#92400e] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Cash Out', 'Tarik Tunai')}
                  </span>
                </button>

                <button
                  onClick={() => setActiveModal('checkin')}
                  style={{ animationDelay: '120ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#fefce8] via-[#dcfce7] to-[#fde047]/80 border border-[#eab308] border-b-[4px] border-b-[#a16207] rounded-2xl py-2 px-1 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="absolute inset-y-0 w-9 bg-white/40 rgf-sheen-fast pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center scale-[0.86] rgf-icon-bob-delay-2 group-hover:scale-95 transition-transform">
                    <QuickActionIcon type="checkin" />
                  </span>
                  <span className="relative text-[10.5px] font-black text-[#14532d] mt-0.5 leading-tight">
                    {tr(lang, 'Spin + Job', 'Spin + Kerja')}
                  </span>
                  <span className="relative text-[9px] text-[#713f12] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Luck & Rank', 'Tuah & Pangkat')}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setCashCodeFeedback(null);
                    setActiveModal('cashcode');
                  }}
                  style={{ animationDelay: '165ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#f0fdfa] via-[#ccfbf1] to-[#5eead4] border border-[#2dd4bf] border-b-[4px] border-b-[#0d9488] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="absolute inset-y-0 w-9 bg-white/35 rgf-sheen-fast pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center scale-[0.86] rgf-icon-bob-delay-3 group-hover:scale-95 transition-transform">
                    <CashMoneyLogo2D size="sm" />
                  </span>
                  <span className="relative text-[11px] font-black text-[#134e4a] mt-0.5 leading-tight">
                    {t.cashCode}
                  </span>
                  <span className="relative text-[9px] text-[#0f766e] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Redeem Bonus', 'Tebus Bonus')}
                  </span>
                </button>

                <button
                  onClick={() => setActiveModal('about')}
                  style={{ animationDelay: '210ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#eff6ff] via-[#dbeafe] to-[#93c5fd] border border-[#60a5fa] border-b-[4px] border-b-[#2563eb] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob group-hover:scale-110 transition-transform">
                    <span className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#f59e0b] bg-[#0f3d21] shadow-md flex items-center justify-center">
                      <img
                        src={LOGOS.darkGreenGold}
                        alt="RGF About Us"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover scale-105"
                      />
                    </span>
                  </span>
                  <span className="relative text-[11px] font-black text-[#1e3a8a] mt-0.5 leading-tight">
                    {t.aboutUs}
                  </span>
                  <span className="relative text-[9px] text-[#1d4ed8] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'RGF Licence', 'Lesen RGF')}
                  </span>
                </button>

                <button
                  onClick={() => setActiveModal('referral')}
                  style={{ animationDelay: '255ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#eef2ff] via-[#e0e7ff] to-[#a5b4fc] border border-[#818cf8] border-b-[4px] border-b-[#4f46e5] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob-delay-1 group-hover:scale-110 transition-transform">
                    <QuickActionIcon type="team" />
                  </span>
                  <span className="relative text-[10.5px] font-black text-[#312e81] mt-0.5 leading-tight">
                    {tr(lang, 'Team & Ref', 'Pasukan & Ref')}
                  </span>
                  <span className="relative text-[9px] text-[#4338ca] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Invite Reward', 'Ganjaran Rujuk')}
                  </span>
                </button>

                <button
                  onClick={handleDownloadAppClick}
                  style={{ animationDelay: '300ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#ecfeff] via-[#cffafe] to-[#67e8f9] border border-[#22d3ee] border-b-[4px] border-b-[#0891b2] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <div className="relative w-full h-[48px] flex items-center justify-center rgf-icon-bob-delay-2">
                    <div className="relative w-11 h-11 rounded-xl border-2 border-[#0891b2] bg-white shadow-md overflow-hidden group-hover:scale-110 transition-transform duration-200">
                      <img
                        src="/pwa-192x192.png"
                        alt="Download Our App"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="absolute -bottom-0.5 right-[22%] w-5 h-5 rounded-full bg-[#16a34a] border-2 border-white text-white flex items-center justify-center shadow-sm">
                      {isInstalled ? (
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      ) : (
                        <Download className="w-2.5 h-2.5 stroke-[2.5]" />
                      )}
                    </span>
                  </div>
                  <span className="relative text-[10.5px] font-black text-[#164e63] mt-0.5 leading-tight">
                    {t.downloadApp}
                  </span>
                  <span className="relative text-[9px] text-[#0e7490] font-bold leading-tight truncate max-w-full">
                    {isInstalled
                      ? tr(lang, 'Installed ✓', 'Dipasang ✓')
                      : tr(lang, 'Install PWA', 'Pasang App')}
                  </span>
                </button>

                <button
                  onClick={() => {
                    handleMarkSupportReadByUser();
                    setActiveModal('help');
                  }}
                  style={{ animationDelay: '345ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#fff1f2] via-[#ffe4e6] to-[#fda4af] border border-[#fb7185] border-b-[4px] border-b-[#e11d48] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  {userUnreadSupportCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 bg-[#be123c] text-white text-[9px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center shadow-xs z-10">
                      {userUnreadSupportCount}
                    </span>
                  )}
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob-delay-3 group-hover:scale-110 transition-transform">
                    <QuickActionIcon type="help" />
                  </span>
                  <span className="relative text-[11px] font-black text-[#881337] mt-0.5 leading-tight">
                    {t.helpCenter}
                  </span>
                  <span className="relative text-[9px] text-[#be123c] font-bold leading-tight truncate max-w-full">
                    {tr(lang, '24/7 Support', 'Sokongan 24/7')}
                  </span>
                </button>

                <button
                  onClick={() => navigateTo('profile')}
                  style={{ animationDelay: '390ms' }}
                  className="rgf-tile-3d rgf-tile-enter relative overflow-hidden bg-gradient-to-b from-[#fff7ed] via-[#ffedd5] to-[#fdba74] border border-[#fb923c] border-b-[4px] border-b-[#ea580c] rounded-2xl py-2 px-1.5 flex flex-col items-center text-center group"
                >
                  <span className="absolute inset-x-0 top-0 h-5 bg-white/55 pointer-events-none" />
                  <span className="relative h-[48px] flex items-center justify-center rgf-icon-bob group-hover:scale-110 transition-transform">
                    <QuickActionIcon type="profile" />
                  </span>
                  <span className="relative text-[11px] font-black text-[#7c2d12] mt-0.5 leading-tight">
                    {tr(lang, 'My Account', 'Akaun Saya')}
                  </span>
                  <span className="relative text-[9px] text-[#c2410c] font-bold leading-tight truncate max-w-full">
                    {tr(lang, 'Profile & Bind', 'Profil & Paut')}
                  </span>
                </button>
              </div>

              {/* Explore Working Hall 3D Animated Banner -> Opens Income (Working Hall) */}
              <div
                onClick={() => navigateTo('income')}
                className="rgf-tile-3d mx-3.5 bg-gradient-to-r from-[#f0fdf4] via-white to-[#dcfce7] border border-[#86efac] border-b-[4px] border-b-[#15803d] rounded-2xl overflow-hidden cursor-pointer relative flex items-center min-h-[104px] group"
              >
                <div className="p-3 w-[56%] relative z-10">
                  <h3 className="text-[13px] font-black text-[#132a1c]">
                    Explore Working Hall
                  </h3>
                  <p className="text-[10px] text-[#4b6355] mt-0.5 font-semibold">
                    Complete Ranch Tasks &amp; Daily Yields
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1 bg-gradient-to-b from-[#22c55e] to-[#15803d] border-b-2 border-[#052e16] text-white font-extrabold text-[10px] px-2.5 py-1.5 rounded-lg shadow-xs transition group-hover:brightness-110">
                    <span>OPEN WORKING HALL</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                </div>
                <div className="w-[44%] h-[104px] shrink-0 bg-[#dcfce7] flex items-center justify-center relative overflow-hidden">
                  <WorkingHallIsometricIllustration className="w-full h-full group-hover:scale-105 transition-transform duration-300" />
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SCREEN 2: DAILY TASK - FEEDING WORK (SUAPAN / FEED)
             --------------------------------------------------------------- */}
          {screen === 'tasks' && (
            <div className="space-y-4 pb-6">
              {/* Sub-header */}
              <div className="px-4 py-3 bg-white border-b border-[#e4ece6] flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => navigateTo('home')}
                    aria-label="Back to Home"
                    className="w-9 h-9 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#132a1c] transition"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h2 className="text-[15px] font-extrabold rgf-dyn-heading leading-tight">
                      {siteConfig.dailyTaskTitle || 'Goat Feeding Work • Suapan'}
                    </h2>
                    <p className="text-[11px] rgf-dyn-muted">
                      {siteConfig.dailyTaskSubtitle ||
                        'Feed Royal Goat Farm units with our specialist crew to earn daily returns'}
                    </p>
                  </div>
                </div>
                <img
                  src={LOGOS.cleanSeal}
                  alt="RGF"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border border-[#dce6de] object-cover shrink-0"
                />
              </div>

              <DynamicAdminTextBar siteConfig={siteConfig} />

              <div className="px-4 space-y-4">
                {closedDayStatus.incomeBlocked && (
                  <div className="bg-[#fff7ed] border-2 border-[#fb923c] rounded-2xl p-3.5 flex items-start gap-2.5 text-[#9a3412] shadow-xs">
                    <Clock className="w-5 h-5 shrink-0 mt-0.5 text-[#ea580c]" />
                    <div className="text-[11.5px] leading-snug">
                      <p className="font-black text-[#991b1b] uppercase tracking-wide">
                        Closed Day · {closedDayStatus.dayName} ({closedDayStatus.closedDaysLabel} Off)
                      </p>
                      <p className="font-semibold text-[#7c2d12] mt-0.5">{closedDayStatus.message}</p>
                    </div>
                  </div>
                )}

                {/* Daily Task 3D Specialist Character Crew */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11.5px] font-extrabold rgf-dyn-heading flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 rgf-dyn-accent" />
                      Royal Farm Daily Task Crew
                    </p>
                    <span className="text-[10px] font-bold rgf-dyn-accent">
                      3 Roles Active
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {TASK_ROLE_META.map((member, mIdx) => {
                      const isCrewActive =
                        canProcessPlanWork &&
                        feedingRoundsDone < maxFeedingRounds &&
                        feedingRoundsDone % TASK_ROLE_META.length === mIdx;
                      return (
                        <div
                          key={member.id}
                          className={`rounded-xl border p-1.5 flex flex-col items-center text-center gap-1 transition ${
                            isCrewActive
                              ? 'bg-[#edf9f0] border-[#16a34a] shadow-xs'
                              : 'bg-[#f7f9f5] border-[#dce6de]'
                          }`}
                        >
                          <div
                            className={`rgf-char-frame w-14 h-14 rounded-xl p-[2.5px] bg-gradient-to-br ${member.ringGradient} ${
                              isCrewActive ? 'rgf-icon-bob' : ''
                            }`}
                          >
                            <img
                              src={member.avatar}
                              alt={member.roleLabel}
                              referrerPolicy="no-referrer"
                              className="w-full h-full rounded-[9px] object-cover object-top bg-white"
                            />
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[8.5px] font-black leading-none whitespace-nowrap ${member.badgeClass}`}
                          >
                            {member.roleLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {/* Feeding Task Main Card with Animated Real Goat Herd Showcase */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl overflow-hidden shadow-xs">
                  <RealGoatHerdShowcase
                    activePlanName={activePlanName}
                    stockLabel={activeStockText}
                    feedingRoundsDone={Math.min(feedingRoundsDone, maxFeedingRounds)}
                    maxFeedingRounds={maxFeedingRounds}
                    canProcessPlanWork={canProcessPlanWork}
                    activeTaskReward={activeTaskReward}
                  />
                  <div className="p-4 space-y-3 text-center">
                    <div className="grid grid-cols-3 gap-2 text-left bg-[#f4faf5] border border-[#cde0d1] rounded-xl p-2.5 tabular-nums">
                      <div>
                        <span className="text-[9.5px] font-bold text-[#5c7264] block">Active Plan</span>
                        <strong className="text-[11.5px] font-extrabold text-[#14532d] block truncate">
                          {activePlan ? (activePlan.levelCode || activePlan.name) : 'None'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold text-[#5c7264] block">Unit / Daily</span>
                        <strong className="text-[11.5px] font-extrabold text-[#132a1c] block">
                          RM {activeTaskReward.toFixed(2)} • RM {(maxFeedingRounds * activeTaskReward).toFixed(0)}
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-[9.5px] font-bold text-[#5c7264] block">Daily Tasks</span>
                        <strong className="text-[11.5px] font-extrabold text-[#15803d] block">
                          {Math.min(feedingRoundsDone, maxFeedingRounds)} / {maxFeedingRounds}
                        </strong>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        if (!canProcessPlanWork) {
                          navigateTo('ranch');
                          return;
                        }
                        handleStartFeedingWork();
                      }}
                      disabled={
                        closedDayStatus.incomeBlocked ||
                        (canProcessPlanWork && feedingRoundsDone >= maxFeedingRounds)
                      }
                      className={`relative overflow-hidden w-full font-extrabold text-[13px] py-3.5 rounded-xl border-b-[4px] active:border-b active:translate-y-[2px] shadow-sm transition-all flex items-center justify-center gap-2 ${
                        closedDayStatus.incomeBlocked
                          ? 'bg-[#fee2e2] border-[#f87171] text-[#991b1b] cursor-not-allowed'
                          : !canProcessPlanWork
                          ? 'bg-[#14532d] hover:bg-[#166534] border-[#052e16] text-white'
                          : feedingRoundsDone >= maxFeedingRounds
                          ? 'bg-[#dce6de] border-[#9fb5a5] text-[#4b6355] cursor-default'
                          : 'bg-[#16a34a] hover:bg-[#15803d] border-[#14532d] text-white'
                      }`}
                    >
                      {!closedDayStatus.incomeBlocked &&
                        (!canProcessPlanWork || feedingRoundsDone < maxFeedingRounds) && (
                          <span className="absolute inset-y-0 w-12 bg-white/25 animate-shine-sweep pointer-events-none" />
                        )}
                      {closedDayStatus.incomeBlocked ? (
                        <>
                          <Lock className="w-4 h-4 relative" />
                          <span className="relative">
                            Closed Day ({closedDayStatus.closedDaysLabel}) · Tasks Paused
                          </span>
                        </>
                      ) : !canProcessPlanWork ? (
                        <>
                          <ArrowRight className="w-4 h-4 relative" />
                          <span className="relative">
                            {!isPaidActivePlan && freeTaskUsed
                              ? 'Free Task Used (1× Only) · Upgrade Plan'
                              : 'Select a Ranch Plan to Start Tasks'}
                          </span>
                        </>
                      ) : feedingRoundsDone >= maxFeedingRounds ? (
                        <>
                          <Check className="w-4 h-4 relative" />
                          <span className="relative">
                            All {maxFeedingRounds} Daily Tasks Completed Today ✓
                          </span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4 relative" />
                          <span className="relative">
                            Start Task #{feedingRoundsDone + 1} of {maxFeedingRounds} (+RM {activeTaskReward.toFixed(2)})
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Plan-Based Daily Task Queue (Windowed for up to 600 tasks/day) */}
                {canProcessPlanWork && maxFeedingRounds > 0 && (() => {
                  const pageSize = 10;
                  const totalPages = Math.max(1, Math.ceil(maxFeedingRounds / pageSize));
                  const defaultPage = Math.min(
                    totalPages - 1,
                    Math.floor(Math.min(feedingRoundsDone, maxFeedingRounds - 1) / pageSize)
                  );
                  const activePage = Math.min(totalPages - 1, Math.max(0, taskQueuePage || defaultPage));
                  const startIdx = activePage * pageSize;
                  const endIdx = Math.min(maxFeedingRounds, startIdx + pageSize);
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13px] font-extrabold rgf-dyn-heading">
                          Today&apos;s Task Queue ({Math.min(feedingRoundsDone, maxFeedingRounds)} / {maxFeedingRounds})
                        </h3>
                        <span className="text-[10.5px] font-bold rgf-dyn-accent tabular-nums">
                          Earned: RM {todayTaskIncome.toFixed(2)}
                        </span>
                      </div>

                      {totalPages > 1 && (
                        <div className="flex items-center justify-between bg-[#edf6ef] border border-[#cde0d1] rounded-xl px-3 py-1.5 text-[11px] font-bold text-[#14532d]">
                          <span>
                            Tasks {startIdx + 1}–{endIdx} of {maxFeedingRounds}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={activePage === 0}
                              onClick={() => setTaskQueuePage(Math.max(0, activePage - 1))}
                              className="px-2 py-0.5 rounded-lg bg-white border border-[#cde0d1] disabled:opacity-40"
                            >
                              Prev
                            </button>
                            <button
                              type="button"
                              disabled={activePage >= totalPages - 1}
                              onClick={() => setTaskQueuePage(Math.min(totalPages - 1, activePage + 1))}
                              className="px-2 py-0.5 rounded-lg bg-white border border-[#cde0d1] disabled:opacity-40"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        {Array.from({ length: endIdx - startIdx }).map((_, offset) => {
                          const idx = startIdx + offset;
                          const taskNum = idx + 1;
                          const isDone = idx < feedingRoundsDone;
                          const isCurrent = idx === feedingRoundsDone;
                          const specialist = TASK_ROLE_META[idx % TASK_ROLE_META.length];
                          return (
                            <div
                              key={`plan-task-${taskNum}`}
                              className={`rounded-2xl p-2.5 border border-b-[3px] flex items-center justify-between gap-2.5 transition-all ${
                                isDone
                                  ? 'bg-[#edf9f0] border-[#86efac]'
                                  : isCurrent
                                  ? 'bg-white border-[#16a34a] ring-1 ring-[#16a34a]/25 shadow-xs'
                                  : 'bg-white/80 border-[#dce6de] opacity-90'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className={`rgf-char-frame w-12 h-12 rounded-xl p-[2px] bg-gradient-to-br shrink-0 ${specialist.ringGradient}`}
                                >
                                  <img
                                    src={specialist.avatar}
                                    alt={specialist.roleLabel}
                                    referrerPolicy="no-referrer"
                                    className={`w-full h-full rounded-[9px] object-cover object-top bg-white ${
                                      isCurrent ? 'animate-herd-breath' : ''
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-[12px] font-extrabold rgf-dyn-heading truncate">
                                    {specialist.taskTitle} #{taskNum}
                                  </p>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`px-1.5 py-[1px] rounded border text-[8.5px] font-black leading-tight ${specialist.badgeClass}`}
                                    >
                                      {specialist.roleLabel}
                                    </span>
                                    <span className="text-[10.5px] font-bold rgf-dyn-accent tabular-nums">
                                      +RM {activeTaskReward.toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {isDone ? (
                                <span className="px-2.5 py-1 rounded-lg bg-[#16a34a] text-white text-[10.5px] font-extrabold inline-flex items-center gap-1 shrink-0">
                                  Completed <Check className="w-3 h-3" />
                                </span>
                              ) : isCurrent ? (
                                <button
                                  type="button"
                                  onClick={handleStartFeedingWork}
                                  className="px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-2 border-[#052e16] active:translate-y-[1px] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 shadow-2xs"
                                >
                                  Process <ArrowRight className="w-3 h-3" />
                                </button>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-[#edf2ee] text-[#64796c] text-[10.5px] font-bold shrink-0">
                                  Queued
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Record / Rekod */}
                <div className="space-y-2.5">
                  <h3 className="text-[13px] font-extrabold text-[#132a1c]">
                    Record / Rekod
                  </h3>

                  {workRecords.length === 0 ? (
                    <div className="bg-white border border-[#dce6de] rounded-xl px-4 py-4 text-center text-xs text-[#5c7264]">
                      No feeding records yet. Activate a plan and start your daily rounds.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {workRecords.slice(0, 12).map((rec) => (
                        <div
                          key={rec.id}
                          className="bg-white border border-[#dce6de] rounded-xl px-3.5 py-2.5 flex items-center justify-between shadow-2xs"
                        >
                          <div>
                            <p className="text-[12.5px] font-bold text-[#132a1c] tabular-nums">
                              {rec.timestamp}
                            </p>
                            <p className="text-[11px] text-[#5c7264] mt-0.5 tabular-nums">
                              Earning / Pendapatan: RM {rec.earning.toFixed(2)} ({rec.planName})
                            </p>
                          </div>
                          <span className="text-[11.5px] font-bold text-[#15803d] flex items-center gap-1">
                            {rec.status} <Check className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Daily Work Summary */}
                  <div className="bg-[#eaf4ec] border border-[#cfe3d3] rounded-xl px-4 py-3">
                    <p className="text-[12.5px] font-extrabold text-[#14532d]">
                      Daily Work Summary
                    </p>
                    <p className="text-[11px] text-[#3f5949] mt-0.5 tabular-nums">
                      {Math.min(feedingRoundsDone, maxFeedingRounds)} / {maxFeedingRounds} Plan Tasks Completed Today • Total RM{' '}
                      {todayTaskIncome.toFixed(2)} Earned
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SCREEN 3: ORDER PROCESSING / TASK PROGRESS (PEMPROSESAN PESANAN)
             --------------------------------------------------------------- */}
          {screen === 'processing' && (
            <div className="space-y-4 pb-6">
              {/* Sub-header */}
              <div className="px-4 py-3 bg-white border-b border-[#e4ece6] flex items-center gap-3 sticky top-0 z-10">
                <button
                  onClick={() => {
                    if (!processingDone) {
                      clearProcessingTimers();
                    }
                    navigateTo('tasks');
                  }}
                  aria-label="Back to Feeding Work"
                  className="w-9 h-9 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#132a1c] transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h2 className="text-[15px] font-extrabold text-[#132a1c] leading-tight">
                    Order Processing
                  </h2>
                  <p className="text-[11px] text-[#5c7264]">Pemprosesan Pesanan</p>
                </div>
              </div>

              <div className="px-5 pt-2 space-y-5">
                {!canProcessPlanWork ? (
                  <div className="bg-white border border-[#cde0d1] rounded-2xl p-5 text-center space-y-3">
                    <img
                      src={LOGOS.darkGreenGold}
                      alt="RGF"
                      className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#16a34a]"
                    />
                    <h3 className="text-sm font-extrabold text-[#132a1c]">
                      Select an RGF Plan
                    </h3>
                    <p className="text-xs text-[#5c7264]">
                      View plan packages on Ranch to start your daily goat feeding tasks.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo('ranch')}
                      className="w-full bg-[#16a34a] text-white font-bold text-xs py-2.5 rounded-xl"
                    >
                      View Ranch Plans
                    </button>
                  </div>
                ) : (
                  (() => {
                  const taskSteps: Array<{
                    step: TaskAnimStep;
                    title: string;
                    sub: string;
                    liveCaption: string;
                    activeBg: string;
                    activeBorder: string;
                    badgeBg: string;
                    ringColor: string;
                  }> = [
                    {
                      step: 1,
                      title: 'Feed Preparation',
                      sub: 'Kemajuan 25% · Fresh grass & feed mix',
                      liveCaption: 'Fresh green grass & golden hay dropping into the wooden feed trough',
                      activeBg: 'bg-gradient-to-r from-[#ecfdf5] via-[#f0fdf4] to-[#ffffff]',
                      activeBorder: 'border-[#16a34a]',
                      badgeBg: 'bg-[#16a34a]',
                      ringColor: 'ring-[#16a34a]/20'
                    },
                    {
                      step: 2,
                      title: 'Royal Goat Feeding',
                      sub: 'Kemajuan 50% · Goats grazing & chewing',
                      liveCaption: 'Royal goats happily grazing, chewing fresh grass & wagging their tails',
                      activeBg: 'bg-gradient-to-r from-[#eff6ff] via-[#ecfdf5] to-[#ffffff]',
                      activeBorder: 'border-[#0284c7]',
                      badgeBg: 'bg-[#0284c7]',
                      ringColor: 'ring-[#0284c7]/20'
                    },
                    {
                      step: 3,
                      title: 'Health & Milk Log',
                      sub: 'Kemajuan 75% · Dairy & health check',
                      liveCaption: 'Live heartbeat health check passed & foaming fresh milk pail filling up',
                      activeBg: 'bg-gradient-to-r from-[#eef2ff] via-[#f0f9ff] to-[#ffffff]',
                      activeBorder: 'border-[#4f46e5]',
                      badgeBg: 'bg-[#4f46e5]',
                      ringColor: 'ring-[#4f46e5]/20'
                    },
                    {
                      step: 4,
                      title: 'Task Verified & Reward Disbursed',
                      sub: `Kemajuan 100% · RM ${activeTaskReward.toFixed(2)} credited`,
                      liveCaption: `All feeding steps completed! RM ${activeTaskReward.toFixed(2)} sent to your wallet`,
                      activeBg: 'bg-gradient-to-r from-[#fefce8] via-[#ecfdf5] to-[#ffffff]',
                      activeBorder: 'border-[#d97706]',
                      badgeBg: 'bg-[#d97706]',
                      ringColor: 'ring-[#facc15]/30'
                    }
                  ];

                  const stageStep = (
                    processingDone ? 4 : Math.min(4, Math.max(1, processingStep || 1))
                  ) as TaskAnimStep;
                  const currentStageMeta = taskSteps[stageStep - 1];
                  const stagePct = processingDone ? 100 : stageStep * 25;

                  return (
                    <>
                      {/* Widescreen Task Text → Live Animated Goat Video Stage */}
                      <AnimatedTaskLiveStage
                        step={stageStep}
                        done={processingDone}
                        rewardAmount={activeTaskReward}
                        title={currentStageMeta.title}
                        subtitle={currentStageMeta.liveCaption}
                        progressPct={stagePct}
                      />

                      {/* Vertical 4-Step Progress Timeline with Matching Live Motion Video & RGF Logo Frames */}
                      <div className="relative space-y-3">
                        <div className="absolute left-[40px] top-8 bottom-8 w-[3px] rounded-full bg-gradient-to-b from-[#4ade80]/60 via-[#38bdf8]/60 to-[#fbbf24]/70" />

                        {taskSteps.map((item) => {
                          const completed = processingDone || processingStep > item.step;
                          const active = !processingDone && stageStep === item.step;
                          return (
                            <div
                              key={item.step}
                              className={`relative flex items-center justify-between gap-3 rounded-2xl p-2 border border-b-[3.5px] transition-all duration-300 ${
                                active
                                  ? `${item.activeBg} ${item.activeBorder} border-b-[#16a34a] shadow-md scale-[1.015] ring-2 ${item.ringColor}`
                                  : completed
                                  ? 'bg-gradient-to-r from-white via-[#f0fdf4]/70 to-[#dcfce7]/55 border-[#86efac] border-b-[#22c55e] shadow-2xs'
                                  : 'bg-white/85 border-[#e2ece5] border-b-[#cbd5e1]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className="relative z-10 shrink-0">
                                  <AnimatedTaskStepIcon
                                    step={item.step}
                                    active={active}
                                    completed={completed}
                                  />
                                  <span
                                    className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center border-2 border-white shadow-sm ${
                                      active
                                        ? `${item.badgeBg} text-white`
                                        : completed
                                        ? 'bg-[#16a34a] text-white'
                                        : 'bg-[#cbd5e1] text-[#334155]'
                                    }`}
                                  >
                                    {item.step}
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-[13px] font-extrabold leading-tight ${
                                      active
                                        ? 'rgf-magic-emerald'
                                        : completed
                                        ? 'text-[#132a1c]'
                                        : 'text-[#475569]'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  <p className="text-[11px] text-[#4b6355] mt-0.5 leading-snug">
                                    {item.sub}
                                  </p>
                                  {active && (
                                    <span className="inline-flex items-center gap-1 mt-1 text-[9.5px] font-extrabold text-[#15803d]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] animate-ping" />
                                      Live action running...
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                  completed
                                    ? 'bg-gradient-to-br from-[#22c55e] to-[#15803d] text-white ring-4 ring-[#16a34a]/15 shadow-xs'
                                    : active
                                    ? `border-2 ${item.activeBorder} text-[#16a34a] animate-pulse bg-white`
                                    : 'border border-[#cbd9cf] text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Success / Berjaya Badge + Wallet Credit Box */}
                      {processingDone ? (
                        <div className="space-y-3 pt-1">
                          <div className="flex justify-center">
                            <span className="bg-gradient-to-r from-[#ecfdf5] via-[#fef9c3] to-[#ecfdf5] border-2 border-[#86efac] shadow-sm text-[#14532d] text-xs font-black px-5 py-1.5 rounded-xl">
                              Success / Berjaya
                            </span>
                          </div>

                          <div className="bg-gradient-to-b from-white via-[#ecfdf5] to-[#bbf7d0] border border-[#4ade80] border-b-[4px] border-b-[#16a34a] rounded-2xl px-4 py-3.5 flex items-center gap-3 text-[#064e3b] shadow-sm">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#fef9c3] to-[#fde68a] border border-[#fbbf24] border-b-2 border-b-[#d97706] text-[#78350f] flex items-center justify-center shrink-0 shadow-xs">
                              <Wallet className="w-4.5 h-4.5" />
                            </div>
                            <p className="text-[12.5px] font-bold leading-snug">
                              Earning{' '}
                              <strong className="font-black text-[14px] text-[#15803d]">
                                RM {activeTaskReward.toFixed(2)}
                              </strong>{' '}
                              credited to wallet
                            </p>
                          </div>

                          <button
                            onClick={() => navigateTo('tasks')}
                            className="w-full bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] hover:brightness-105 border border-[#4ade80] border-b-[4px] border-b-[#16a34a] active:border-b active:translate-y-[2px] text-[#064e3b] font-black text-xs py-3.5 rounded-2xl transition-all shadow-sm"
                          >
                            Back to Feeding Work
                          </button>
                        </div>
                      ) : (
                        <div className="bg-gradient-to-r from-[#ecfdf5] via-[#eff6ff] to-[#ecfdf5] border border-[#bbf7d0] rounded-2xl px-4 py-3 text-center text-xs text-[#0f5132] font-bold">
                          Live verifying RGF goat feed intake &amp; dairy telemetry...
                        </div>
                      )}
                    </>
                  );
                })()
                )}
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SCREEN 4: INCOME · PLAN TASKS & DAILY GOAT TASKS
             --------------------------------------------------------------- */}
          {screen === 'income' && (
            <div className="space-y-3.5 pb-6">
              {/* Sub-header */}
              <div className="px-4 py-3 bg-white border-b border-[#e4ece6] flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => navigateTo('home')}
                    aria-label="Back to Home"
                    className="w-9 h-9 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#132a1c] transition"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h2
                      className={`text-[15.5px] font-black leading-tight ${
                        siteConfig.siteHeadingColor ? 'rgf-dyn-heading' : 'rgf-magic-emerald'
                      }`}
                    >
                      Income &amp; Plan Tasks
                    </h2>
                    <p className="text-[11px] rgf-dyn-muted font-semibold">
                      Wallet: RM {walletBalance.toFixed(2)} • Tap any plan to view or auto-buy
                    </p>
                  </div>
                </div>
                <img
                  src={LOGOS.darkGreenGold}
                  alt="RGF"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border-2 border-[#facc15] object-cover shadow-xs"
                />
              </div>

              <div className="px-4 space-y-3.5">
                {/* BANNER 1: RG Digital Farm Story & Dairy Plans Banner (Bright & Crystal Clear) */}
                <div className="relative rounded-3xl overflow-hidden border border-[#4ade80] border-b-[4px] border-b-[#16a34a] shadow-sm bg-white">
                  <div className="relative h-40 w-full">
                    <img
                      src={LOGOS.digitalFarmPanorama}
                      alt="RGF Digital Farm Plans Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#fef9c3] to-[#fde047] border border-[#f59e0b] text-[#78350f] text-[9px] font-black shadow-sm">
                      ★ OFFICIAL 2026 PLANS
                    </span>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 rounded-2xl bg-white/92 backdrop-blur-xs border border-[#86efac] px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[13px] font-black leading-snug text-[#065f46]">
                          R-Level &amp; Breeding Packages · Daily Yield
                        </h3>
                        <p className="text-[10px] text-[#3f5949] font-semibold leading-snug">
                          Bright color-coded farm plans · 365-day contract &amp; verified daily payouts
                        </p>
                      </div>
                      <img
                        src={LOGOS.darkGreenGold}
                        alt="RGF Seal"
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border-2 border-[#facc15] shrink-0 animate-float-gentle shadow-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* BANNER 2: Bright Glossy Pastel 3-Color Highlight Strip */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-white via-[#ecfdf5] to-[#bbf7d0] border border-[#4ade80] border-b-[3.5px] border-b-[#16a34a] px-2 py-2.5 text-[#065f46] shadow-2xs">
                    <span className="rgf-sheen-fast" aria-hidden="true" />
                    <strong className="relative text-[11.5px] font-black block leading-tight">Daily Yield</strong>
                    <span className="relative text-[9.5px] font-bold text-[#15803d]">Instant Wallet</span>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-white via-[#eff6ff] to-[#bfdbfe] border border-[#60a5fa] border-b-[3.5px] border-b-[#2563eb] px-2 py-2.5 text-[#1e3a8a] shadow-2xs">
                    <span className="rgf-sheen-fast" aria-hidden="true" />
                    <strong className="relative text-[11.5px] font-black block leading-tight">365-Day</strong>
                    <span className="relative text-[9.5px] font-bold text-[#1d4ed8]">Paid Validity</span>
                  </div>
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-white via-[#fefce8] to-[#fde68a] border border-[#fbbf24] border-b-[3.5px] border-b-[#d97706] px-2 py-2.5 text-[#78350f] shadow-2xs">
                    <span className="rgf-sheen-fast" aria-hidden="true" />
                    <strong className="relative text-[11.5px] font-black block leading-tight">+1 VIP Spin</strong>
                    <span className="relative text-[9.5px] font-bold text-[#b45309]">Per Paid Plan</span>
                  </div>
                </div>

                {/* Bright Pastel 3D Segmented Toggle: R-Level Plan Tasks | Breeding Flock Plans */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] p-1 rounded-2xl grid grid-cols-2 gap-1.5 shadow-2xs">
                  <button
                    onClick={() => {
                      setIncomeTab('dairy');
                      const first = tiers.find((t) => t.enabled && t.category === 'dairy');
                      if (first) setSelectedTierId(first.id);
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border border-b-[3.5px] active:border-b active:translate-y-[1px] ${
                      incomeTab === 'dairy'
                        ? 'bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] border-[#4ade80] border-b-[#16a34a] text-[#065f46] shadow-xs'
                        : 'bg-[#f8fafc] border-[#e2e8f0] border-b-[#cbd5e1] text-[#475569] hover:bg-[#f0fdf4]'
                    }`}
                  >
                    R-Level Plans (Intern–R6)
                  </button>
                  <button
                    onClick={() => {
                      setIncomeTab('breeding');
                      const first = tiers.find((t) => t.enabled && t.category === 'breeding');
                      if (first) setSelectedTierId(first.id);
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border border-b-[3.5px] active:border-b active:translate-y-[1px] ${
                      incomeTab === 'breeding'
                        ? 'bg-gradient-to-b from-white via-[#f5f3ff] to-[#ddd6fe] border-[#a78bfa] border-b-[#7c3aed] text-[#4c1d95] shadow-xs'
                        : 'bg-[#f8fafc] border-[#e2e8f0] border-b-[#cbd5e1] text-[#475569] hover:bg-[#f5f3ff]'
                    }`}
                  >
                    Breeding Flock (G1–G3)
                  </button>
                </div>

                {/* Active Summary Card */}
                <div className="bg-gradient-to-b from-white via-[#f0fdf4] to-[#e0f2fe]/60 border border-[#86efac] border-b-[3px] border-b-[#22c55e] rounded-2xl p-3.5 shadow-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12px] rgf-dyn-muted truncate">
                      Active: <strong className="rgf-dyn-heading">{activePlanName}</strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo('ranch')}
                      className="text-[10.5px] font-extrabold text-[#1e3a8a] bg-gradient-to-b from-white via-[#eff6ff] to-[#bfdbfe] border border-[#60a5fa] border-b-[2.5px] border-b-[#2563eb] px-2.5 py-1 rounded-xl shrink-0"
                    >
                      Income Table →
                    </button>
                  </div>
                  <p className="text-[12px] rgf-dyn-muted">
                    Active Stock: <strong className="rgf-dyn-heading">{activeStockText}</strong>
                  </p>
                  <div className="flex items-center justify-between pt-0.5">
                    <p className="text-[12px] rgf-dyn-muted tabular-nums">
                      Daily Income: <strong className="rgf-dyn-accent">RM {dailyReturnAmount.toFixed(2)}</strong>
                    </p>
                    <p className="text-[11px] rgf-dyn-muted tabular-nums">
                      Daily Tasks: <strong className="rgf-dyn-heading">{maxFeedingRounds} Tasks</strong>
                    </p>
                  </div>
                </div>

                {/* Unique Color, Shape & Motion Plan Cards */}
                <div className="space-y-3.5">
                  {visibleTiers.map((tier, idx) => {
                    const isSelected = selectedTier?.id === tier.id;
                    const isActive = activePlanId === tier.id;
                    const isLocked = Boolean(tier.locked) && !isActive;
                    const canAfford = !isLocked && walletBalance >= tier.minAmount && tier.minAmount > 0;
                    const dailyIncome = Number((tier.maxRounds * tier.taskReward).toFixed(2));
                    const monthlyIncome = Number((dailyIncome * 30).toFixed(0));
                    const planThemeMap: Record<
                      string,
                      {
                        card: string;
                        header: string;
                        badge: string;
                        halo: string;
                        shape: string;
                      }
                    > = {
                      intern: {
                        card: 'from-white via-[#f0fdfa] to-[#ccfbf1] border-[#2dd4bf] border-b-[#0d9488]',
                        header: 'from-[#ccfbf1] via-[#f0fdfa] to-white text-[#115e59] border-[#5eead4]',
                        badge: 'bg-white text-[#0f766e] border border-[#2dd4bf]',
                        halo: 'from-[#99f6e4] via-[#2dd4bf] to-[#0d9488]',
                        shape: 'rounded-2xl'
                      },
                      r1: {
                        card: 'from-white via-[#f0fdf4] to-[#bbf7d0] border-[#4ade80] border-b-[#16a34a]',
                        header: 'from-[#bbf7d0] via-[#ecfdf5] to-white text-[#065f46] border-[#4ade80]',
                        badge: 'bg-[#fef9c3] text-[#78350f] border border-[#fbbf24]',
                        halo: 'from-[#bbf7d0] via-[#4ade80] to-[#16a34a]',
                        shape: 'rounded-tl-[26px] rounded-br-[26px] rounded-tr-xl rounded-bl-xl'
                      },
                      r2: {
                        card: 'from-white via-[#eff6ff] to-[#bfdbfe] border-[#60a5fa] border-b-[#2563eb]',
                        header: 'from-[#bfdbfe] via-[#eff6ff] to-white text-[#1e3a8a] border-[#60a5fa]',
                        badge: 'bg-white text-[#1d4ed8] border border-[#60a5fa]',
                        halo: 'from-[#bfdbfe] via-[#38bdf8] to-[#2563eb]',
                        shape: 'rounded-tr-[26px] rounded-bl-[26px] rounded-tl-xl rounded-br-xl'
                      },
                      r3: {
                        card: 'from-white via-[#f5f3ff] to-[#ddd6fe] border-[#a78bfa] border-b-[#7c3aed]',
                        header: 'from-[#ddd6fe] via-[#f5f3ff] to-white text-[#4c1d95] border-[#a78bfa]',
                        badge: 'bg-[#fef9c3] text-[#4c1d95] border border-[#fbbf24]',
                        halo: 'from-[#ddd6fe] via-[#a78bfa] to-[#7c3aed]',
                        shape: 'rounded-tl-[26px] rounded-br-[26px] rounded-tr-xl rounded-bl-xl'
                      },
                      r4: {
                        card: 'from-white via-[#fefce8] to-[#fde68a] border-[#fbbf24] border-b-[#d97706]',
                        header: 'from-[#fde68a] via-[#fefce8] to-white text-[#78350f] border-[#fbbf24]',
                        badge: 'bg-white text-[#b45309] border border-[#fbbf24]',
                        halo: 'from-[#fde68a] via-[#fbbf24] to-[#d97706]',
                        shape: 'rounded-tr-[26px] rounded-bl-[26px] rounded-tl-xl rounded-br-xl'
                      },
                      r5: {
                        card: 'from-white via-[#fff1f2] to-[#fecdd3] border-[#fb7185] border-b-[#e11d48]',
                        header: 'from-[#fecdd3] via-[#fff1f2] to-white text-[#9f1239] border-[#fb7185]',
                        badge: 'bg-[#fef9c3] text-[#9f1239] border border-[#fbbf24]',
                        halo: 'from-[#fecdd3] via-[#fb7185] to-[#e11d48]',
                        shape: 'rounded-tl-[26px] rounded-br-[26px] rounded-tr-xl rounded-bl-xl'
                      },
                      r6: {
                        card: 'from-white via-[#ecfdf5] to-[#fde68a] border-[#eab308] border-b-[#16a34a]',
                        header: 'from-[#fde68a] via-[#fefce8] to-[#bbf7d0] text-[#064e3b] border-[#eab308]',
                        badge: 'bg-white text-[#065f46] border border-[#eab308]',
                        halo: 'from-[#fde68a] via-[#4ade80] to-[#eab308]',
                        shape: 'rounded-[26px]'
                      },
                      g1: {
                        card: 'from-white via-[#f5f3ff] to-[#bfdbfe] border-[#8b5cf6] border-b-[#6366f1]',
                        header: 'from-[#ddd6fe] via-[#eff6ff] to-white text-[#3730a3] border-[#a78bfa]',
                        badge: 'bg-[#fef9c3] text-[#4c1d95] border border-[#fbbf24]',
                        halo: 'from-[#ddd6fe] via-[#818cf8] to-[#38bdf8]',
                        shape: 'rounded-tl-[26px] rounded-br-[26px] rounded-tr-xl rounded-bl-xl'
                      },
                      g2: {
                        card: 'from-white via-[#fff7ed] to-[#fed7aa] border-[#fb923c] border-b-[#ea580c]',
                        header: 'from-[#fed7aa] via-[#fff7ed] to-white text-[#9a3412] border-[#fb923c]',
                        badge: 'bg-white text-[#9a3412] border border-[#fb923c]',
                        halo: 'from-[#fed7aa] via-[#fb923c] to-[#ea580c]',
                        shape: 'rounded-tr-[26px] rounded-bl-[26px] rounded-tl-xl rounded-br-xl'
                      },
                      g3: {
                        card: 'from-white via-[#fefce8] to-[#bbf7d0] border-[#eab308] border-b-[#16a34a]',
                        header: 'from-[#fef08a] via-[#f5f3ff] to-[#bbf7d0] text-[#064e3b] border-[#eab308]',
                        badge: 'bg-white text-[#78350f] border border-[#eab308]',
                        halo: 'from-[#fef08a] via-[#c4b5fd] to-[#4ade80]',
                        shape: 'rounded-[26px]'
                      }
                    };
                    const pTheme =
                      planThemeMap[tier.id] ||
                      planThemeMap[(tier.levelCode || '').toLowerCase()] ||
                      planThemeMap.r1;

                    return (
                      <div
                        key={tier.id}
                        onClick={() => handlePlanCardClick(tier)}
                        className={`rgf-plan-card relative overflow-hidden border-2 border-b-[5px] transition-all cursor-pointer bg-gradient-to-br ${
                          pTheme.shape
                        } ${
                          isActive
                            ? 'from-[#dcfce7] via-[#ecfdf5] to-[#fef9c3] border-[#15803d] border-b-[#052e16] ring-2 ring-[#22c55e]/50 shadow-lg'
                            : isLocked
                            ? 'from-[#f8fafc] to-[#e2e8f0] border-[#cbd5e1] border-b-[#64748b] opacity-85'
                            : isSelected
                            ? `${pTheme.card} ring-2 ring-[#16a34a]/40 shadow-md`
                            : `${pTheme.card} shadow-sm hover:shadow-md`
                        }`}
                      >
                        {!isLocked && (
                          <span className="rgf-sheen-fast" aria-hidden="true" />
                        )}

                        {/* Top Unique Colored Crest Ribbon */}
                        <div
                          className={`relative z-10 px-3.5 py-2 flex items-center justify-between gap-2 border-b bg-gradient-to-r ${
                            isLocked
                              ? 'from-[#64748b] to-[#475569] text-white border-[#94a3b8]'
                              : pTheme.header
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {tier.levelCode && (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black tracking-wide shrink-0 shadow-2xs ${
                                  isLocked ? 'bg-[#334155] text-white' : pTheme.badge
                                }`}
                              >
                                {tier.levelCode}
                              </span>
                            )}
                            <h3 className="text-[12.5px] font-black leading-tight truncate drop-shadow-xs">
                              {tier.name}
                            </h3>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black whitespace-nowrap shrink-0 inline-flex items-center gap-1 shadow-2xs ${
                              isActive
                                ? 'bg-[#4ade80] text-[#052e16]'
                                : isLocked
                                ? 'bg-[#334155] text-[#f8fafc]'
                                : 'bg-white/20 text-white border border-white/30'
                            }`}
                          >
                            {isActive ? (
                              planExpiresAt
                                ? `Active · ${formatValidDate(planExpiresAt)}`
                                : 'Active Plan ✓'
                            ) : isLocked ? (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                <span>Locked</span>
                              </>
                            ) : tier.minAmount === 0 ? (
                              freeTaskUsed
                                ? tr(lang, 'Used (1× Only)', 'Sudah Guna (1×)')
                                : tr(lang, 'One-Time Only', 'Sekali Sahaja')
                            ) : (
                              tr(lang, `${getPlanValidityDays(tier)} Days`, `Sah ${getPlanValidityDays(tier)} Hari`)
                            )}
                          </span>
                        </div>

                        {/* Card Main Body with Motion Logo & Structured Profit Telemetry */}
                        <div className="p-3.5 flex items-center gap-3.5 relative z-10">
                          {/* Animated Floating Plan Package Logo */}
                          <div className="relative shrink-0">
                            <div
                              className={`w-[72px] h-[72px] rounded-2xl p-[3px] shadow-sm ${
                                isLocked
                                  ? 'bg-[#cbd5e1]'
                                  : `animate-plan-halo bg-gradient-to-br ${pTheme.halo}`
                              }`}
                              style={{ animationDelay: `${(idx % 5) * 0.25}s` }}
                            >
                              <div className="w-full h-full rounded-[13px] overflow-hidden bg-white relative">
                                <img
                                  src={tier.logoSrc}
                                  alt={tier.name}
                                  referrerPolicy="no-referrer"
                                  className={`w-full h-full object-cover ${
                                    isLocked ? 'grayscale opacity-60' : 'animate-plan-logo-motion'
                                  }`}
                                  style={{ animationDelay: `${(idx % 6) * 0.22}s` }}
                                />
                                {isLocked && (
                                  <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center">
                                    <Lock className="w-5 h-5 text-white drop-shadow" />
                                  </div>
                                )}
                              </div>
                            </div>
                            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-[1px] rounded-md bg-[#14532d] text-[#fef08a] text-[9px] font-black border border-[#facc15]/60 whitespace-nowrap shadow-2xs tabular-nums">
                              RM {tier.taskReward.toFixed(2)}/task
                            </span>
                          </div>

                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] font-semibold text-[#4b6355] truncate">
                                {tier.stockLabel}
                              </p>
                              <span
                                className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 tabular-nums ${
                                  isLocked
                                    ? 'text-[#475569] bg-[#e2e8f0]'
                                    : 'text-[#15803d] bg-[#dcfce7]'
                                }`}
                              >
                                {isLocked
                                  ? t.comingSoon
                                  : tier.minAmount > 0
                                  ? `${((dailyIncome / tier.minAmount) * 100).toFixed(1)}% / ${tr(lang, 'day', 'hari')}`
                                  : `${tier.durationDays}d ${tr(lang, 'Free', 'Percuma')}`}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#f4faf5] border border-[#dce6de] p-2 text-center text-[10.5px] tabular-nums">
                              <div className="flex flex-col items-center justify-center">
                                <span className="text-[#4b6355] inline-flex items-center justify-center gap-1 text-[9.5px] font-bold">
                                  <Coins className="w-3 h-3 text-[#b45309] shrink-0" />
                                  <span>{t.price}</span>
                                </span>
                                <strong className="text-[#132a1c] font-extrabold mt-0.5 text-[11.5px]">
                                  {tier.minAmount === 0
                                    ? tr(lang, 'Free', 'Percuma')
                                    : `RM ${tier.minAmount.toLocaleString()}`}
                                </strong>
                                <span className="text-[8.5px] text-[#64796c] font-semibold">
                                  {tr(lang, 'Entry Capital', 'Modal Masuk')}
                                </span>
                              </div>
                              <div className="border-x border-[#dce6de] px-1 flex flex-col items-center justify-center">
                                <span className="text-[#15803d] inline-flex items-center justify-center gap-1 text-[9.5px] font-bold">
                                  <TrendingUp className="w-3 h-3 text-[#16a34a] shrink-0" />
                                  <span>{t.dailyYield}</span>
                                </span>
                                <strong className="text-[#15803d] font-extrabold mt-0.5 text-[11.5px]">
                                  RM {dailyIncome.toLocaleString()}
                                </strong>
                                <span className="text-[8.5px] text-[#16a34a] font-semibold">
                                  {tier.minAmount > 0
                                    ? `+${((dailyIncome / tier.minAmount) * 100).toFixed(1)}% ROI`
                                    : tr(lang, 'Starter Bonus', 'Bonus Permulaan')}
                                </span>
                              </div>
                              <div className="flex flex-col items-center justify-center">
                                <span className="text-[#b45309] inline-flex items-center justify-center gap-1 text-[9.5px] font-bold">
                                  <BarChart2 className="w-3 h-3 text-[#d97706] shrink-0" />
                                  <span>{tier.minAmount === 0 ? t.validity : tr(lang, '30-Day', '30-Hari')}</span>
                                </span>
                                <strong className="text-[#b45309] font-extrabold mt-0.5 text-[11.5px]">
                                  {tier.minAmount === 0
                                    ? `${tier.durationDays}d ${tr(lang, 'Trial', 'Percubaan')}`
                                    : `RM ${monthlyIncome.toLocaleString()}`}
                                </strong>
                                <span className="text-[8.5px] text-[#64796c] font-semibold">
                                  {tier.minAmount === 0 ? t.freePeriod : t.monthlyEst}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold tabular-nums">
                              <span className="text-[#3f5949] inline-flex items-center gap-1 min-w-0 truncate">
                                <Clock className="w-3 h-3 text-[#15803d] shrink-0" />
                                <span className="truncate">
                                  {isActive && planExpiresAt
                                    ? `${tr(lang, 'Valid till', 'Sah hingga')} ${formatValidDate(planExpiresAt)}`
                                    : `${tier.maxRounds} ${t.tasksPerDay} · ${getPlanValidityDays(tier)}d ${tr(lang, 'Valid', 'Sah')}`}
                                </span>
                              </span>
                              <span
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                                  isActive
                                    ? 'bg-[#14532d] text-[#fef08a]'
                                    : isLocked
                                    ? 'bg-[#e2e8f0] text-[#475569] border border-[#cbd5e1]'
                                    : canAfford
                                    ? 'bg-[#16a34a] text-white shadow-2xs'
                                    : 'bg-[#edf6ef] text-[#14532d] border border-[#cde0d1]'
                                }`}
                              >
                                {isActive ? (
                                  t.running
                                ) : isLocked ? (
                                  <>
                                    <Lock className="w-3 h-3" />
                                    <span>{t.lockedSoon}</span>
                                  </>
                                ) : canAfford ? (
                                  t.buyActivate
                                ) : tier.minAmount === 0 ? (
                                  freeTaskUsed
                                    ? tr(lang, 'One-Time Used ✓', 'Telah Diguna ✓')
                                    : tr(lang, '1-Time Free Task →', 'Tugas Percuma 1× →')
                                ) : (
                                  t.planDetails
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Plan Action CTA */}
                {selectedTier && (
                  <button
                    onClick={() => handlePlanCardClick(selectedTier)}
                    className="relative overflow-hidden w-full bg-[#16a34a] hover:bg-[#15803d] border-b-[4px] border-[#052e16] active:border-b active:translate-y-[2px] text-white font-extrabold text-[13px] py-3.5 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
                  >
                    <span className="absolute inset-y-0 w-12 bg-white/25 animate-shine-sweep pointer-events-none" />
                    <span className="relative">
                      {walletBalance + computeAutoCloseCreditForTier(selectedTier) >=
                        selectedTier.minAmount && selectedTier.minAmount > 0
                        ? `Buy & Activate ${selectedTier.levelCode || selectedTier.name} (RM ${selectedTier.minAmount.toLocaleString()})`
                        : `View ${selectedTier.levelCode || selectedTier.name} Plan Details`}
                    </span>
                    <ArrowRight className="w-4 h-4 relative" />
                  </button>
                )}

                {/* Active Task Duty Progress Card */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3.5 shadow-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-extrabold text-[#132a1c] truncate">
                      Active Task Duty • {activePlan ? activePlan.name : 'Select a Plan'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => navigateTo('tasks')}
                      className="text-[10.5px] font-extrabold text-[#15803d] bg-[#edf6ef] px-2.5 py-1 rounded-lg border border-[#cde0d1] shrink-0"
                    >
                      Daily Tasks →
                    </button>
                  </div>
                  <p className="text-[11px] text-[#5c7264] tabular-nums">
                    Current Task Progress: {completedRanchCount} / {totalProgressGoal} Tasks Done today
                  </p>
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-2.5 bg-[#e4ece6] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#16a34a] rounded-full transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11.5px] font-extrabold text-[#132a1c] tabular-nums">
                      {progressPercent}%
                    </span>
                  </div>
                </div>

                {/* Live Royal Goat Task Cards (Strictly within Active Plan's Daily Profit Cap) */}
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-[13px] font-extrabold text-[#132a1c]">
                      Live Royal Goat Task Cards
                    </h3>
                    <span className="text-[10.5px] font-semibold text-[#15803d] tabular-nums">
                      {activePlan
                        ? `Today Earned: RM ${todayTaskIncome.toFixed(2)} / RM ${dailyReturnAmount.toFixed(2)}`
                        : 'Select a Plan First'}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {visibleRanchTasks.map((task) => {
                      const planReward = getRanchTaskEffectiveReward(task);
                      return (
                        <div
                          key={task.id}
                          className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-2xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#cfe3d3] bg-[#f7faf7] shrink-0 shadow-2xs">
                              <img
                                src={task.imgSrc}
                                alt={task.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-center animate-herd-breath"
                              />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-[12.5px] font-bold text-[#132a1c] truncate">
                                {task.title}
                              </h4>
                              <p className="text-[10.5px] text-[#5c7264] truncate">({task.unit})</p>
                              <p className="text-[11px] font-bold text-[#15803d] mt-0.5 tabular-nums">
                                {activePlan && remainingPlanProfitToday <= 0 && task.status !== 'completed'
                                  ? `Plan Cap Reached (RM ${dailyReturnAmount.toFixed(2)}/day)`
                                  : `Earn RM ${planReward.toFixed(2)}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {task.status === 'completed' && (
                              <span className="bg-[#16a34a] text-white text-[10.5px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                                Completed <Check className="w-3 h-3" />
                              </span>
                            )}
                            {task.status === 'ready' && (
                              <button
                                onClick={() => handleRunRanchTask(task.id)}
                                className={`border-b-2 active:translate-y-[1px] text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 shadow-xs transition ${
                                  canProcessPlanWork
                                    ? 'bg-[#ea580c] hover:bg-[#c2410c] border-[#9a3412] text-white'
                                    : 'bg-[#edf6ef] border-[#86efac] text-[#14532d]'
                                }`}
                              >
                                {canProcessPlanWork ? (
                                  <>
                                    {planReward > 0 ? 'Start Task' : 'Check Unit'} <ArrowRight className="w-3 h-3" />
                                  </>
                                ) : (
                                  <>
                                    Select Plan <ArrowRight className="w-3 h-3" />
                                  </>
                                )}
                              </button>
                            )}
                            {task.status === 'locked' && (
                              <span className="bg-[#edf2ee] text-[#64796c] text-[10.5px] font-semibold px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {task.lockText || 'Queued'}
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-[#8ca394]" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Special Interactive Task */}
                <div className="space-y-2">
                  <h3 className="text-[13px] font-extrabold text-[#132a1c]">
                    Special Interactive Task
                  </h3>
                  <div
                    onClick={() => navigateTo('tasks')}
                    className="bg-white border border-[#cde0d1] border-b-[3px] hover:border-[#16a34a] rounded-2xl p-3 flex items-center gap-3 cursor-pointer shadow-xs transition"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#e4ece6] bg-[#edf6ef]">
                      <img
                        src={LOGOS.rgfSilhouettes}
                        alt="RGF Royal Goat Unit 24"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-[12.5px] font-extrabold text-[#132a1c] leading-snug">
                        {activePlan ? `${activePlan.name} — Active` : 'Royal Goat Unit — View Daily Tasks'}
                      </h4>
                      <p className="text-[11px] text-[#4b6355] mt-1 tabular-nums">
                        • Daily Plan Profit Cap: <strong className="text-[#132a1c]">RM {dailyReturnAmount.toFixed(2)}</strong>
                      </p>
                      <p className="text-[11px] text-[#4b6355] tabular-nums">
                        • Feeding Rounds: <strong className="text-[#132a1c]">{feedingRoundsDone} / {maxFeedingRounds}</strong>
                      </p>
                      {activePlan && planExpiresAt && (
                        <p className="text-[11px] text-[#15803d] font-semibold tabular-nums">
                          • {tr(lang, 'Valid Until', 'Sah Hingga')}:{' '}
                          <strong>{formatValidDate(planExpiresAt)}</strong>{' '}
                          ({Math.max(1, Math.ceil((planExpiresAt - Date.now()) / 86400000))}d{' '}
                          {tr(lang, 'left', 'baki')})
                        </p>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#8ca394] shrink-0" />
                  </div>
                </div>

                {/* Bottom Claim Remaining Yield CTA */}
                {closedDayStatus.incomeBlocked && (
                  <div className="bg-[#fff7ed] border border-[#fdba74] rounded-xl px-3 py-2 text-[11px] font-bold text-[#9a3412] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#ea580c] shrink-0" />
                    <span>{closedDayStatus.message}</span>
                  </div>
                )}
                <button
                  onClick={handleClaimTodayRanchEarnings}
                  disabled={
                    closedDayStatus.incomeBlocked ||
                    earningsClaimedToday ||
                    (Boolean(activePlan) && remainingPlanProfitToday <= 0)
                  }
                  className={`w-full font-bold text-[13px] py-3.5 rounded-xl shadow-sm transition tabular-nums ${
                    closedDayStatus.incomeBlocked
                      ? 'bg-[#fee2e2] border border-[#f87171] text-[#991b1b] cursor-not-allowed'
                      : !canProcessPlanWork || !activePlan
                      ? 'bg-[#edf6ef] border border-[#cde0d1] text-[#14532d]'
                      : earningsClaimedToday || remainingPlanProfitToday <= 0
                      ? 'bg-[#dce6de] text-[#4b6355] cursor-default'
                      : 'bg-[#14532d] hover:bg-[#166534] border-b-[3px] border-[#052e16] active:translate-y-[1px] text-white'
                  }`}
                >
                  {closedDayStatus.incomeBlocked
                    ? `Closed Day (${closedDayStatus.closedDaysLabel}) · Income Paused`
                    : !canProcessPlanWork || !activePlan
                    ? 'Select a Ranch Plan to Claim Daily Yield'
                    : earningsClaimedToday || remainingPlanProfitToday <= 0
                    ? `Daily Plan Profit Complete (RM ${dailyReturnAmount.toFixed(2)} / RM ${dailyReturnAmount.toFixed(2)}) ✓`
                    : `Claim Remaining Plan Yield (RM ${remainingPlanProfitToday.toFixed(2)})`}
                </button>

                {/* JOB POSITION DETAILS BANNER (Below Plan Packages & Tasks) */}
                <div className="rounded-2xl bg-gradient-to-br from-[#0e4223] via-[#14532d] to-[#166534] border-2 border-[#eab308]/65 p-4 text-white space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#facc15] text-[#451a03] text-[9.5px] font-black mb-1">
                        RGF JOB POSITION DETAILS
                      </span>
                      <h3 className="text-sm font-extrabold leading-tight">
                        Farm Staff Positions &amp; Online Moderator Career
                      </h3>
                      <p className="text-[11px] text-emerald-100/90 mt-0.5">
                        Unlock Online Moderator monthly salary when 15+ valid referrals &amp; rank tasks are completed.
                      </p>
                    </div>
                    <img
                      src={LOGOS.goldLaurelBadge}
                      alt="RGF Position Badge"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-[#facc15] shrink-0"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl bg-black/25 border border-white/15 p-2.5 space-y-0.5">
                      <span className="text-[10px] text-[#fef08a] font-bold block">Farm Staff Positions</span>
                      <strong className="block font-extrabold">Intern (Free) → R6</strong>
                      <span className="text-[10px] text-emerald-100/85 block tabular-nums">
                        RM 5/day – RM 1,200/day
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/25 border border-white/15 p-2.5 space-y-0.5">
                      <span className="text-[10px] text-[#fef08a] font-bold block">Online Moderator (15+ Ref)</span>
                      <strong className="block font-extrabold">Intern → Founding Partner</strong>
                      <span className="text-[10px] text-emerald-100/85 block tabular-nums">
                        RM 600 – RM 100,000+/mo
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveModal('checkin')}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#facc15] hover:bg-[#fde047] text-[#451a03] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition"
                  >
                    <span>Open Job Position &amp; Promotion Hub</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* BANNER 2 (BOTTOM CARD 1): Boer & Saanen Automated Herd Operations */}
                <div className="relative rounded-2xl overflow-hidden border border-[#cde0d1] bg-white shadow-xs">
                  <div className="relative h-28 w-full bg-[#0f3d21]">
                    <img
                      src={LOGOS.goatFarmWide}
                      alt="RGF Boer & Saanen Dairy Pasture Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-70"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#052e16]/90 via-[#14532d]/65 to-transparent" />
                    <div className="absolute inset-0 p-3.5 flex items-center justify-between gap-2 text-white">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] font-black text-[#fef08a] uppercase">
                          1000+ Dairy Goats · Automated Milking
                        </span>
                        <h4 className="text-xs font-extrabold leading-tight truncate">
                          RGF Commercial Goat Breeding &amp; Milk Logistics
                        </h4>
                        <p className="text-[10.5px] text-emerald-100/90 truncate">
                          10+ Refrigerated Delivery Vans · Daily Settled Yield
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo('ranch')}
                        className="px-3 py-1.5 rounded-xl bg-white text-[#14532d] text-[10.5px] font-extrabold whitespace-nowrap shrink-0"
                      >
                        Income Table
                      </button>
                    </div>
                  </div>
                </div>

                {/* BANNER 3 (BOTTOM CARD 2): Partner Recruitment & Monthly Salary */}
                <div className="relative rounded-2xl overflow-hidden border border-[#cde0d1] bg-white shadow-xs">
                  <div className="relative h-28 w-full bg-[#0f3d21]">
                    <img
                      src={LOGOS.emeraldMeadowCrest}
                      alt="RGF Online Moderator Recruitment Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-65"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#052e16]/92 via-[#14532d]/70 to-transparent" />
                    <div className="absolute inset-0 p-3.5 flex items-center justify-between gap-2 text-white">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] font-black text-[#fef08a] uppercase">
                          6-Tier RGF Management Ladder
                        </span>
                        <h4 className="text-xs font-extrabold leading-tight truncate">
                          Invite {siteConfig.moderatorMinReferrals ?? 15}+ Friends · Unlock Moderator Salary
                        </h4>
                        <p className="text-[10.5px] text-emerald-100/90 truncate">
                          Monthly Evaluation 1st · Credited Directly 15th
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveModal('checkin')}
                        className="px-3 py-1.5 rounded-xl bg-[#facc15] text-[#451a03] text-[10.5px] font-extrabold whitespace-nowrap shrink-0"
                      >
                        Check Rank
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SCREEN 5: RANCH · RGF STAFF & HERD INCOME SCHEDULE
             --------------------------------------------------------------- */}
          {screen === 'ranch' && (
            <div className="space-y-3.5 pb-6">
              {/* Sub-header */}
              <div className="px-4 py-3 bg-white border-b border-[#e4ece6] flex items-center justify-between sticky top-0 z-10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => navigateTo(previousScreen === 'ranch' ? 'home' : previousScreen)}
                    aria-label="Back"
                    className="w-9 h-9 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#132a1c] transition"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h2
                      className={`text-[15.5px] font-black leading-tight ${
                        siteConfig.siteHeadingColor ? 'rgf-dyn-heading' : 'rgf-magic-emerald'
                      }`}
                    >
                      Royal Goat Ranch &amp; Schedule
                    </h2>
                    <p className="text-[11px] rgf-dyn-muted font-semibold">
                      RGF Official Level Income Table &amp; Herd Stock
                    </p>
                  </div>
                </div>
                <img
                  src={LOGOS.cleanSealAlt}
                  alt="RGF"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border-2 border-[#facc15] object-cover"
                />
              </div>

              <div className="px-4 space-y-3.5">
                {/* BANNER 1: RG Digital Farm Story & Income Schedule Banner */}
                <div className="relative rounded-3xl overflow-hidden border-2 border-[#16a34a]/60 border-b-[4px] border-b-[#064e3b] shadow-md bg-[#0f3d21]">
                  <div className="relative h-36 w-full">
                    <img
                      src={LOGOS.digitalFarmPanorama}
                      alt="RGF Digital Farm Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#052e16]/94 via-[#052e16]/35 to-transparent" />
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#facc15] to-[#f59e0b] text-[#451a03] text-[9px] font-black shadow-sm">
                      ★ LICENSED RGF-2030-001
                    </span>
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-white">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14px] font-black leading-snug rgf-magic-gold">
                          RGF Staff Levels &amp; Daily Dairy Yield Table
                        </h3>
                        <p className="text-[10px] text-emerald-100/95">
                          Transparent daily tasks, 30-day &amp; 365-day income overview
                        </p>
                      </div>
                      <img
                        src={LOGOS.darkGreenGold}
                        alt="RGF Crest"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border-2 border-[#facc15] shrink-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Extra Colorful Metric Strip */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-gradient-to-b from-[#dcfce7] to-white border border-[#86efac] border-b-[3px] py-2 px-1.5">
                    <strong className="text-[12.5px] font-black text-[#14532d] block">24,500+</strong>
                    <span className="text-[9px] font-bold text-[#166534]">Active Goats</span>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-b from-[#e0f2fe] to-white border border-[#7dd3fc] border-b-[3px] py-2 px-1.5">
                    <strong className="text-[12.5px] font-black text-[#0c4a6e] block">365 Days</strong>
                    <span className="text-[9px] font-bold text-[#0369a1]">Paid Contracts</span>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-b from-[#fef3c7] to-white border border-[#fcd34d] border-b-[3px] py-2 px-1.5">
                    <strong className="text-[12.5px] font-black text-[#78350f] block">Intern–R6</strong>
                    <span className="text-[9px] font-bold text-[#b45309]">7 Official Tiers</span>
                  </div>
                </div>

                {/* RGF Goat Logo + Official Income Schedule Card (Moved to Ranch Page) */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl overflow-hidden shadow-xs">
                  <div className="bg-[#0e4223] px-3.5 py-3 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={LOGOS.darkGreenGold}
                        alt="RGF Royal Goat Farm Logo"
                        className="w-11 h-11 rounded-full object-cover border-2 border-amber-300 shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-[13.5px] font-extrabold leading-tight truncate">
                          RGF Staff &amp; Herd Income Schedule
                        </h3>
                        <p className="text-[10px] text-emerald-100/90 truncate">
                          Tap any level to inspect details or buy with wallet balance
                        </p>
                      </div>
                    </div>
                    <img
                      src={LOGOS.goatFarmWide}
                      alt="RGF Goat Herd"
                      className="w-11 h-11 rounded-xl object-cover border border-white/30 shrink-0"
                    />
                  </div>

                  {/* Dynamic Official RGF Table matching uploaded schedule (Intern, R1..R6) */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-center border-collapse text-[10.5px] tabular-nums">
                      <thead>
                        <tr className="bg-[#14532d] text-white font-extrabold border-b border-[#16a34a]">
                          <th className="py-2 px-1.5">Level</th>
                          <th className="py-2 px-1.5">Price</th>
                          <th className="py-2 px-1">Tasks</th>
                          <th className="py-2 px-1">Unit</th>
                          <th className="py-2 px-1.5">Daily</th>
                          <th className="py-2 px-1.5">30 Days</th>
                          <th className="py-2 px-1.5">365-Day</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tiers
                          .filter((t) => t.enabled && t.category === 'dairy')
                          .map((tier) => {
                            const daily = Number((tier.maxRounds * tier.taskReward).toFixed(2));
                            const monthly = daily * 30;
                            const yearly = daily * 365;
                            const isIntern = tier.minAmount === 0;
                            const isActive = activePlanId === tier.id;
                            return (
                              <tr
                                key={tier.id}
                                onClick={() => handlePlanCardClick(tier)}
                                className={`border-b border-[#d1fae5] cursor-pointer transition hover:bg-[#ecfdf5] ${
                                  isActive ? 'bg-[#dcfce7] font-extrabold' : 'bg-white'
                                }`}
                              >
                                <td className="py-2 px-1.5 font-extrabold text-[#14532d]">
                                  {tier.levelCode || tier.id.toUpperCase()}
                                  {isActive && ' ✓'}
                                </td>
                                <td className="py-2 px-1.5 font-bold text-[#132a1c]">
                                  {isIntern ? '-' : tier.minAmount.toLocaleString()}
                                </td>
                                <td className="py-2 px-1">{tier.maxRounds}</td>
                                <td className="py-2 px-1">{tier.taskReward}</td>
                                <td className="py-2 px-1.5 font-extrabold text-[#15803d]">{daily}</td>
                                <td className="py-2 px-1.5">{isIntern ? '-' : monthly.toLocaleString()}</td>
                                <td className="py-2 px-1.5 font-semibold">{isIntern ? '-' : yearly.toLocaleString()}</td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Active Ranch Herd Summary + Quick Jump to Income Plan Tasks */}
                <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3.5 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[12px] text-[#4b6355]">
                      Active Plan: <strong className="text-[#132a1c]">{activePlanName}</strong>
                    </p>
                    <span className="text-[11px] font-extrabold text-[#15803d] tabular-nums">
                      Balance: RM {walletBalance.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#4b6355]">
                    Active Stock: <strong className="text-[#132a1c]">{activeStockText}</strong>
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => navigateTo('income')}
                      className="py-2.5 px-3 rounded-xl bg-[#16a34a] border-b-[3px] border-[#14532d] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <span>Open Plan Tasks</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('tasks')}
                      className="py-2.5 px-3 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <span>Daily Goat Tasks</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* JOB POSITION DETAILS BANNER (Directly below Income Schedule) */}
                <div className="rounded-2xl bg-gradient-to-br from-[#0e4223] via-[#14532d] to-[#166534] border-2 border-[#eab308]/65 p-4 text-white space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#facc15] text-[#451a03] text-[9.5px] font-black mb-1">
                        RGF JOB POSITION DETAILS
                      </span>
                      <h3 className="text-sm font-extrabold leading-tight">
                        Farm Staff Roles &amp; Online Moderator Career
                      </h3>
                      <p className="text-[11px] text-emerald-100/90 mt-0.5">
                        Complete daily herd rounds or invite 15+ valid members to unlock monthly Partner salary.
                      </p>
                    </div>
                    <img
                      src={LOGOS.goldLaurelBadge}
                      alt="RGF Position Badge"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-xl object-cover border border-[#facc15] shrink-0"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl bg-black/25 border border-white/15 p-2.5 space-y-0.5">
                      <span className="text-[10px] text-[#fef08a] font-bold block">Farm Staff Positions</span>
                      <strong className="block font-extrabold">Intern (Free) → R6</strong>
                      <span className="text-[10px] text-emerald-100/85 block tabular-nums">
                        RM 5/day – RM 1,200/day
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/25 border border-white/15 p-2.5 space-y-0.5">
                      <span className="text-[10px] text-[#fef08a] font-bold block">Online Moderator (15+ Ref)</span>
                      <strong className="block font-extrabold">Intern → Founding Partner</strong>
                      <span className="text-[10px] text-emerald-100/85 block tabular-nums">
                        RM 600 – RM 100,000+/mo
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/10 border border-white/15 p-2.5 text-[10.5px] text-emerald-50 space-y-1 leading-snug">
                    <p>
                      <strong>Work Schedule:</strong> Intern (Mon–Sun) · R1–R6 Staff (Mon–Fri) · Withdrawal 10:00 AM–5:00 PM (Min RM {siteConfig.minWithdraw.toFixed(0)} MYR).
                    </p>
                    <p>
                      <strong>Promotion Rule:</strong> 15+ Direct Tier-1 valid invites (≥ RM {siteConfig.moderatorMinInviteBalance ?? 150} balance) auto-unlocks Online Moderator application. Salary evaluated 1st, paid 15th.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveModal('checkin')}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#facc15] hover:bg-[#fde047] text-[#451a03] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition"
                  >
                    <span>Open Job Position &amp; Promotion Hub</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* BANNER 2 (BOTTOM SECTION 1): Boer & Saanen Automated Herd Operations Banner */}
                <div className="relative rounded-2xl overflow-hidden border border-[#cde0d1] bg-white shadow-xs">
                  <div className="relative h-28 w-full bg-[#0f3d21]">
                    <img
                      src={LOGOS.goatFarmWide}
                      alt="RGF Boer & Saanen Dairy Pasture Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-70"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#052e16]/90 via-[#14532d]/65 to-transparent" />
                    <div className="absolute inset-0 p-3.5 flex items-center justify-between gap-2 text-white">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] font-black text-[#fef08a] uppercase">
                          1000+ Dairy Goats · Automated Milking
                        </span>
                        <h4 className="text-xs font-extrabold leading-tight truncate">
                          RGF Commercial Goat Breeding &amp; Milk Logistics
                        </h4>
                        <p className="text-[10.5px] text-emerald-100/90 truncate">
                          10+ Refrigerated Delivery Vans · Daily Settled Yield
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo('income')}
                        className="px-3 py-1.5 rounded-xl bg-white text-[#14532d] text-[10.5px] font-extrabold whitespace-nowrap shrink-0"
                      >
                        View Plans
                      </button>
                    </div>
                  </div>
                </div>

                {/* BANNER 3 (BOTTOM SECTION 2): Partner Recruitment & Monthly Salary Banner */}
                <div className="relative rounded-2xl overflow-hidden border border-[#cde0d1] bg-white shadow-xs">
                  <div className="relative h-28 w-full bg-[#0f3d21]">
                    <img
                      src={LOGOS.emeraldMeadowCrest}
                      alt="RGF Online Moderator Recruitment Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-65"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#052e16]/92 via-[#14532d]/70 to-transparent" />
                    <div className="absolute inset-0 p-3.5 flex items-center justify-between gap-2 text-white">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] font-black text-[#fef08a] uppercase">
                          6-Tier RGF Management Ladder
                        </span>
                        <h4 className="text-xs font-extrabold leading-tight truncate">
                          Invite {siteConfig.moderatorMinReferrals ?? 15}+ Friends · Unlock Moderator Salary
                        </h4>
                        <p className="text-[10.5px] text-emerald-100/90 truncate">
                          Monthly Evaluation 1st · Credited Directly 15th
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveModal('checkin')}
                        className="px-3 py-1.5 rounded-xl bg-[#facc15] text-[#451a03] text-[10.5px] font-extrabold whitespace-nowrap shrink-0"
                      >
                        Check Rank
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              SCREEN 6: MY ACCOUNT · USER PROFILE, SETTINGS & PAYMENT BINDING
             --------------------------------------------------------------- */}
          {screen === 'profile' && (() => {
            const boundGatewayIds = new Set(userProfile.boundAccounts.map((b) => b.gatewayId));
            const unboundGateways = enabledGateways.filter((g) => !boundGatewayIds.has(g.id));
            const selectedBindGateway =
              enabledGateways.find((g) => g.id === bindGatewayId) || unboundGateways[0] || null;
            const isSelectedBindGatewayLocked = selectedBindGateway
              ? boundGatewayIds.has(selectedBindGateway.id)
              : true;

            return (
              <div className="space-y-3.5 pb-8">
                {/* Sub-header */}
                <div className="px-4 py-3 bg-white border-b border-[#e4ece6] flex items-center justify-between sticky top-0 z-10">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => navigateTo('home')}
                      aria-label="Back to Home"
                      className="w-9 h-9 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#132a1c] transition"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <h2
                        className={`text-[15px] font-black leading-tight truncate ${
                          siteConfig.siteHeadingColor ? 'rgf-dyn-heading' : 'rgf-magic-royal'
                        }`}
                      >
                        {t.myAccountProfile}
                      </h2>
                      <p className="text-[10.5px] rgf-dyn-muted truncate font-semibold">
                        {t.profileSub}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <LanguageToggle lang={lang} onChange={setLang} compact />
                    <button
                      type="button"
                      onClick={() => setProfileTab('settings')}
                      aria-label="Profile Settings"
                      className="w-8 h-8 rounded-xl bg-[#f5f3ff] border border-[#c4b5fd] border-b-2 flex items-center justify-center text-[#5b21b6] active:translate-y-[1px] transition"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleUserLogout}
                      aria-label={t.signOut}
                      className="px-2 h-8 rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#fca5a5] border-b-2 text-[#b91c1c] text-[10.5px] font-extrabold inline-flex items-center gap-1 active:translate-y-[1px] transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.signOut}</span>
                    </button>
                  </div>
                </div>

                <div className="px-4 space-y-3.5">
                  {/* Bright Pastel 3D Member Hero Card (Matches Home Menu Glossy Style) */}
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-white via-[#f5f3ff] to-[#e0f2fe] border border-[#a78bfa] border-b-[5px] border-b-[#7c3aed] p-4 shadow-sm text-[#1e1b4b] space-y-3">
                    <span className="rgf-sheen-fast" aria-hidden="true" />
                    <div className="relative z-10 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-14 rounded-2xl p-[2.5px] bg-gradient-to-br from-[#fde047] via-[#a78bfa] to-[#4ade80] shrink-0 shadow-sm">
                          <img
                            src={userProfile.avatarLogo || LOGOS.darkGreenGold}
                            alt="Member Crest"
                            className="w-full h-full rounded-[13px] object-cover bg-white"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-[15px] font-black leading-tight truncate text-[#4c1d95]">
                              {userProfile.fullName}
                            </h3>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(userProfile.memberId).catch(() => {});
                                showToast(`Copied Member ID: ${userProfile.memberId}`);
                              }}
                              className="px-2 py-0.5 rounded-full bg-white border border-[#c4b5fd] hover:bg-[#f5f3ff] text-[#5b21b6] text-[9.5px] font-black shrink-0 inline-flex items-center gap-1 transition shadow-2xs"
                            >
                              {userProfile.memberId}
                              <Copy className="w-2.5 h-2.5" />
                            </button>
                          </div>
                          <p className="text-[10.5px] text-[#334155] truncate flex items-center gap-1 mt-0.5 font-semibold">
                            <Mail className="w-3 h-3 text-[#7c3aed] shrink-0" />
                            <span>{userProfile.email || 'Email not set — tap Settings'}</span>
                          </p>
                          <p className="text-[10px] text-[#15803d] truncate font-bold">
                            Phone: {userProfile.phone || '+60'} · {activePlan ? activePlan.levelCode || 'VIP' : 'Starter'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 grid grid-cols-3 gap-1.5 pt-2 border-t border-[#ddd6fe] text-[9.5px] font-bold">
                      <button
                        type="button"
                        onClick={() => setProfileTab('binding')}
                        className="bg-white/90 hover:bg-white border border-[#93c5fd] border-b-[2.5px] border-b-[#2563eb] rounded-xl px-2 py-1.5 text-center transition"
                      >
                        <span className="text-[#1d4ed8] block">Bound Bank</span>
                        <strong className="text-[#1e3a8a] text-[11px] font-black">
                          {userProfile.boundAccounts.length} / {enabledGateways.length}
                        </strong>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileTab('settings')}
                        className="bg-white/90 hover:bg-white border border-[#86efac] border-b-[2.5px] border-b-[#16a34a] rounded-xl px-2 py-1.5 text-center transition"
                      >
                        <span className="text-[#15803d] block">Fund PIN</span>
                        <strong className={userProfile.fundPassword ? 'text-[#065f46] text-[11px] font-black' : 'text-[#b45309] text-[11px] font-black'}>
                          {userProfile.fundPassword ? 'Set ✓' : 'Set Now'}
                        </strong>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileTab('settings')}
                        className="bg-white/90 hover:bg-white border border-[#c4b5fd] border-b-[2.5px] border-b-[#7c3aed] rounded-xl px-2 py-1.5 text-center transition"
                      >
                        <span className="text-[#6d28d9] block">Email</span>
                        <strong className={userProfile.email ? 'text-[#065f46] text-[11px] font-black' : 'text-[#b45309] text-[11px] font-black'}>
                          {userProfile.email ? 'Saved ✓' : 'Unset'}
                        </strong>
                      </button>
                    </div>
                  </div>

                  {/* Bright Pastel 3D Quick Account Function Hub (Matches Home Grid Reference) */}
                  <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-2.5 shadow-xs space-y-2">
                    <p className="text-[11px] font-black px-0.5 text-[#065f46]">
                      Quick Account Functions
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        {
                          label: 'Deposit',
                          bg: 'from-white via-[#ecfdf5] to-[#bbf7d0] border-[#4ade80] border-b-[#16a34a] text-[#065f46]',
                          iconBg: 'bg-[#dcfce7] text-[#15803d]',
                          onClick: () => openDepositFlow(),
                          icon: <Wallet className="w-4 h-4" />
                        },
                        {
                          label: 'Withdraw',
                          bg: 'from-white via-[#fefce8] to-[#fde68a] border-[#fbbf24] border-b-[#d97706] text-[#78350f]',
                          iconBg: 'bg-[#fef9c3] text-[#b45309]',
                          onClick: openWithdrawFlow,
                          icon: <ArrowUpRight className="w-4 h-4" />
                        },
                        {
                          label: 'Bind Bank',
                          bg: 'from-white via-[#eff6ff] to-[#bfdbfe] border-[#60a5fa] border-b-[#2563eb] text-[#1e3a8a]',
                          iconBg: 'bg-[#dbeafe] text-[#1d4ed8]',
                          onClick: () => setProfileTab('binding'),
                          icon: <CreditCard className="w-4 h-4" />
                        },
                        {
                          label: 'Spin + Job',
                          bg: 'from-white via-[#f7fee7] to-[#fef08a] border-[#a3e635] border-b-[#65a30d] text-[#3f6212]',
                          iconBg: 'bg-[#ecfccb] text-[#4d7c0f]',
                          onClick: () => setActiveModal('checkin'),
                          icon: <Sparkles className="w-4 h-4" />
                        },
                        {
                          label: 'Team & Ref',
                          bg: 'from-white via-[#eef2ff] to-[#c7d2fe] border-[#818cf8] border-b-[#4f46e5] text-[#312e81]',
                          iconBg: 'bg-[#e0e7ff] text-[#4338ca]',
                          onClick: () => setActiveModal('referral'),
                          icon: <Users className="w-4 h-4" />
                        },
                        {
                          label: 'Daily Task',
                          bg: 'from-white via-[#ecfeff] to-[#a5f3fc] border-[#22d3ee] border-b-[#0891b2] text-[#155e75]',
                          iconBg: 'bg-[#cffafe] text-[#0e7490]',
                          onClick: () => navigateTo('tasks'),
                          icon: <CheckCircle2 className="w-4 h-4" />
                        },
                        {
                          label: 'Security',
                          bg: 'from-white via-[#f5f3ff] to-[#ddd6fe] border-[#a78bfa] border-b-[#7c3aed] text-[#4c1d95]',
                          iconBg: 'bg-[#ede9fe] text-[#6d28d9]',
                          onClick: () => setProfileTab('settings'),
                          icon: <KeyRound className="w-4 h-4" />
                        },
                        {
                          label: 'Support',
                          bg: 'from-white via-[#fff1f2] to-[#fecdd3] border-[#fb7185] border-b-[#e11d48] text-[#9f1239]',
                          iconBg: 'bg-[#ffe4e6] text-[#be123c]',
                          onClick: () => {
                            setActiveModal('help');
                            handleMarkSupportReadByUser();
                          },
                          icon: <MessageCircle className="w-4 h-4" />
                        }
                      ].map((fn) => (
                        <button
                          key={fn.label}
                          type="button"
                          onClick={fn.onClick}
                          className={`relative overflow-hidden rounded-xl bg-gradient-to-b border border-b-[3.5px] py-2 px-1 flex flex-col items-center justify-center gap-1 active:translate-y-[1px] transition shadow-2xs ${fn.bg}`}
                        >
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${fn.iconBg}`}>
                            {fn.icon}
                          </span>
                          <span className="text-[9px] font-black leading-none truncate w-full text-center">
                            {fn.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Download Our App (PWA) Banner in Account */}
                  {!isInstalled && (
                    <div className="bg-gradient-to-r from-white via-[#fefce8] to-[#dcfce7] border border-[#fbbf24] border-b-[3.5px] border-b-[#d97706] rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-2xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src="/pwa-192x192.png"
                          alt="Download Our App"
                          className="w-10 h-10 rounded-xl border border-[#4ade80] object-cover shrink-0 bg-white"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#132a1c] truncate">
                            Download Our App
                          </p>
                          <p className="text-[10.5px] text-[#3f5949] truncate">
                            Install RGF standalone PWA on Home Screen
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadAppClick}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] border border-[#4ade80] border-b-[3px] border-b-[#16a34a] text-[#065f46] text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Install PWA</span>
                      </button>
                    </div>
                  )}

                  {/* Bright Pastel 3D 3-Tab Profile Switcher */}
                  <div className="bg-white border border-[#cde0d1] border-b-[3px] p-1 rounded-2xl grid grid-cols-3 gap-1.5 shadow-2xs">
                    {[
                      {
                        id: 'wallet' as const,
                        label: 'My Wallet',
                        active: 'bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] border-[#4ade80] border-b-[#16a34a] text-[#065f46] shadow-2xs',
                        idle: 'bg-[#f8fafc] border-[#e2e8f0] border-b-[#cbd5e1] text-[#475569]'
                      },
                      {
                        id: 'binding' as const,
                        label: 'Payment Bind',
                        active: 'bg-gradient-to-b from-white via-[#eff6ff] to-[#bfdbfe] border-[#60a5fa] border-b-[#2563eb] text-[#1e3a8a] shadow-2xs',
                        idle: 'bg-[#f8fafc] border-[#e2e8f0] border-b-[#cbd5e1] text-[#475569]'
                      },
                      {
                        id: 'settings' as const,
                        label: 'Settings',
                        active: 'bg-gradient-to-b from-white via-[#f5f3ff] to-[#ddd6fe] border-[#a78bfa] border-b-[#7c3aed] text-[#4c1d95] shadow-2xs',
                        idle: 'bg-[#f8fafc] border-[#e2e8f0] border-b-[#cbd5e1] text-[#475569]'
                      }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setProfileTab(tab.id)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-black transition-all border border-b-[3.5px] active:translate-y-[1px] ${
                          profileTab === tab.id ? tab.active : tab.idle
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* TAB 1: MY WALLET & ACCOUNT OVERVIEW */}
                  {profileTab === 'wallet' && (
                    <div className="space-y-3.5">
                      {/* Bright Pastel Glossy 3D Balance Vault Card */}
                      <div className="relative rounded-3xl bg-gradient-to-b from-white via-[#ecfdf5] to-[#bbf7d0] border border-[#4ade80] border-b-[5px] border-b-[#16a34a] text-[#064e3b] p-4 shadow-sm overflow-hidden">
                        <span className="rgf-sheen-fast" aria-hidden="true" />
                        <svg
                          viewBox="0 0 360 110"
                          preserveAspectRatio="none"
                          className="absolute bottom-0 left-0 right-0 w-full h-16 opacity-30 pointer-events-none"
                          aria-hidden="true"
                        >
                          <path d="M0 70 Q90 35 180 65 T360 50 L360 110 L0 110 Z" fill="#86efac" />
                          <path d="M0 86 Q140 60 280 82 T360 72 L360 110 L0 110 Z" fill="#fde68a" />
                        </svg>

                        <div className="absolute right-3.5 top-3.5 w-14 h-14 rounded-full overflow-hidden border-2 border-[#fbbf24] shadow-sm ring-4 ring-white/80">
                          <img
                            src={LOGOS.darkGreenGold}
                            alt="RGF Royal Goat Farm"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <p className="text-[11.5px] text-[#15803d] font-bold relative z-10">
                          Royal Goat Farm Balance
                        </p>
                        <p className="text-[31px] font-black tracking-tight tabular-nums mt-0.5 relative z-10 text-[#065f46]">
                          RM {walletBalance.toFixed(2)}
                        </p>

                        <div className="grid grid-cols-2 gap-2.5 mt-3.5 relative z-10">
                          <button
                            onClick={() => openDepositFlow()}
                            className="py-2.5 rounded-xl text-xs font-black transition-all border border-b-[3.5px] active:border-b active:translate-y-[2px] bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] border-[#4ade80] border-b-[#16a34a] text-[#065f46] shadow-xs"
                          >
                            + Deposit
                          </button>
                          <button
                            onClick={openWithdrawFlow}
                            className="py-2.5 rounded-xl text-xs font-black transition-all border border-b-[3.5px] active:border-b active:translate-y-[2px] bg-gradient-to-b from-white via-[#fefce8] to-[#fde68a] border-[#fbbf24] border-b-[#d97706] text-[#78350f] shadow-xs"
                          >
                            Withdraw →
                          </button>
                        </div>
                      </div>

                      {/* 2D Tactile 2x2 Earnings Breakdown Grid */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-gradient-to-b from-white to-[#f6fbf7] border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
                          <WalletStat2DIcon kind="earnings" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-[#5c7264] font-bold block truncate">
                              Total Earnings
                            </span>
                            <strong className="text-[14.5px] font-extrabold text-[#132a1c] tabular-nums block mt-0.5 truncate">
                              RM {totalEarnings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </strong>
                          </div>
                        </div>
                        <div className="bg-gradient-to-b from-white to-[#f6fbf7] border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
                          <WalletStat2DIcon kind="today" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-[#5c7264] font-bold block truncate">
                              Today&apos;s Task Income
                            </span>
                            <strong className="text-[14.5px] font-extrabold text-[#132a1c] tabular-nums block mt-0.5 truncate">
                              RM {todayTaskIncome.toFixed(2)}
                            </strong>
                          </div>
                        </div>
                        <div className="bg-gradient-to-b from-white to-[#f6fbf7] border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
                          <WalletStat2DIcon kind="assets" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-[#5c7264] font-bold block truncate">
                              Total Goat Assets
                            </span>
                            <strong className="text-[14.5px] font-extrabold text-[#132a1c] tabular-nums block mt-0.5 truncate">
                              RM {livestockValue.toFixed(2)}
                            </strong>
                          </div>
                        </div>
                        <div className="bg-gradient-to-b from-white to-[#f6fbf7] border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 flex items-center gap-2.5 shadow-2xs">
                          <WalletStat2DIcon kind="plan" />
                          <div className="min-w-0">
                            <span className="text-[10px] text-[#5c7264] font-bold block truncate">
                              Active Plan Status
                            </span>
                            <strong className="text-[12px] font-extrabold text-[#14532d] block mt-0.5 truncate">
                              {activePlan ? activePlan.name : hasDeposited ? 'Ready to Pick Plan' : 'Deposit Ready'}
                            </strong>
                          </div>
                        </div>
                      </div>

                      {/* Quick Bound Payment & Settings Menu */}
                      <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[12.5px] font-extrabold text-[#132a1c]">
                            Account Security &amp; Bound Payment
                          </h4>
                          <button
                            type="button"
                            onClick={() => setProfileTab('binding')}
                            className="text-[10.5px] font-extrabold text-[#15803d] hover:underline"
                          >
                            Manage →
                          </button>
                        </div>

                        {userProfile.boundAccounts.length === 0 ? (
                          <div className="bg-[#f7faf7] border border-[#dce6de] rounded-xl p-2.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#5c7264]">
                              No payment account bound yet.
                            </span>
                            <button
                              type="button"
                              onClick={() => setProfileTab('binding')}
                              className="px-2.5 py-1 rounded-lg bg-[#16a34a] text-white text-[10.5px] font-extrabold shrink-0"
                            >
                              Bind Now
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {userProfile.boundAccounts.map((acc) => (
                              <div
                                key={acc.id}
                                className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <div className="min-w-0">
                                  <span className="font-extrabold text-[#14532d] block truncate">
                                    {acc.gatewayName}
                                  </span>
                                  <span className="text-[#4b6355] block truncate">
                                    {acc.accountName} · {acc.accountNumber}
                                  </span>
                                </div>
                                <span className="px-2 py-0.5 rounded-md bg-[#14532d] text-white text-[9.5px] font-extrabold shrink-0 inline-flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5" /> Bound
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setProfileTab('settings')}
                            className="py-2 px-3 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Password &amp; Email</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveModal('help');
                              handleMarkSupportReadByUser();
                            }}
                            className="py-2 px-3 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Live Support</span>
                          </button>
                        </div>
                      </div>

                      {/* Recent Wallet Activity */}
                      <div className="pt-1 space-y-2">
                        <h4 className="text-[12px] font-extrabold text-[#132a1c]">Recent Activity</h4>
                        {transactions.length === 0 ? (
                          <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl px-3.5 py-3 text-[11px] text-[#5c7264]">
                            No wallet activity yet. Minimum deposit: RM {siteConfig.minDeposit.toFixed(2)}.
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {transactions.slice(0, 8).map((tx) => (
                              <div
                                key={tx.id}
                                className="bg-white border border-[#cde0d1] border-b-[2px] rounded-xl px-3 py-2 flex items-center justify-between text-[11px]"
                              >
                                <div className="min-w-0 pr-2">
                                  <span className="font-bold text-[#132a1c] block truncate">
                                    {tx.type} · {tx.method}
                                  </span>
                                  <span className="text-[10px] text-[#64796c] block truncate">
                                    {tx.date}
                                    {tx.status ? ` · ${tx.status}` : ''}
                                    {tx.reference ? ` · ${tx.reference}` : ''}
                                  </span>
                                </div>
                                <span
                                  className={`font-extrabold tabular-nums shrink-0 ${
                                    tx.status === 'Pending'
                                      ? 'text-[#b45309]'
                                      : tx.status === 'Rejected'
                                      ? 'text-[#b91c1c]'
                                      : tx.type === 'Withdraw' || tx.type === 'Investment' || tx.type === 'Admin Debit'
                                      ? 'text-[#b45309]'
                                      : 'text-[#15803d]'
                                  }`}
                                >
                                  {tx.type === 'Withdraw' || tx.type === 'Investment' || tx.type === 'Admin Debit'
                                    ? '-'
                                    : '+'}
                                  RM {tx.amount.toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: PAYMENT ACCOUNT BINDING (ONE-TIME LOCK PER GATEWAY) */}
                  {profileTab === 'binding' && (
                    <div className="space-y-3.5">
                      {/* Bound Accounts Display */}
                      <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-4 space-y-3 shadow-xs">
                        <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2.5">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-[#16a34a]" />
                            <h3 className="text-[13.5px] font-extrabold text-[#132a1c]">
                              Bound Payment Accounts
                            </h3>
                          </div>
                          <span className="text-[10px] font-extrabold bg-[#edf6ef] text-[#14532d] px-2 py-0.5 rounded-full">
                            One-Time Bind Lock
                          </span>
                        </div>

                        <p className="text-[11px] text-[#5c7264] leading-snug bg-[#f7faf7] border border-[#dce6de] rounded-xl p-2.5">
                          Each payment gateway can only be bound <strong>once</strong> for withdrawal security. Once a gateway is bound, it is locked and cannot be bound again.
                        </p>

                        {userProfile.boundAccounts.length === 0 ? (
                          <div className="text-center py-4 text-xs text-[#64796c] bg-[#f9fcf9] border border-dashed border-[#cde0d1] rounded-xl">
                            {tr(
                              lang,
                              'No payment gateways bound yet. Bind your first bank card below.',
                              'Belum ada akaun bank dipautkan. Pautkan kad bank pertama anda di bawah.'
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {userProfile.boundAccounts.map((acc) => {
                              const bankOpt = getBankOptionByName(acc.bankName || acc.gatewayName);
                              const masked = maskAccountNumber(acc.accountNumber);
                              return (
                                <div
                                  key={acc.id}
                                  className="rounded-2xl p-3.5 text-white shadow-sm flex items-center justify-between gap-2.5"
                                  style={{
                                    background: bankOpt
                                      ? `linear-gradient(135deg, ${bankOpt.bgColor} 0%, #0f172a 135%)`
                                      : 'linear-gradient(135deg, #15803d 0%, #052e16 125%)'
                                  }}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-black uppercase tracking-wider text-white/95 truncate">
                                        {acc.bankName || acc.gatewayName}
                                      </span>
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
                                    </div>
                                    <p className="text-[15px] font-mono font-extrabold tracking-widest mt-1 truncate">
                                      {masked}
                                    </p>
                                    <p className="text-[10.5px] text-white/85 font-semibold mt-0.5 truncate">
                                      {acc.accountName} · {acc.gatewayName} · {acc.boundAt}
                                    </p>
                                  </div>
                                  <span className="px-2 py-1 rounded-lg bg-white/15 backdrop-blur-xs text-white text-[9.5px] font-extrabold shrink-0 inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    {tr(lang, 'Locked', 'Dikunci')}
                                  </span>
                                </div>
                              );
                            })}
                            {userProfile.boundAccounts.length > 0 && (
                              <button
                                type="button"
                                onClick={openWithdrawFlow}
                                className="w-full py-2.5 rounded-xl bg-gradient-to-b from-[#22c55e] to-[#15803d] border-b-[3px] border-[#052e16] active:translate-y-[1px] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition"
                              >
                                <span>{tr(lang, 'Proceed to Withdraw Now', 'Teruskan ke Pengeluaran')}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Real-Name Authentication Gate Banner (Video 1) */}
                      <div
                        className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                          userProfile.realNameVerified
                            ? 'bg-[#f0fdf4] border-[#86efac]'
                            : 'bg-[#eff6ff] border-[#93c5fd]'
                        }`}
                      >
                        <div className="min-w-0 flex items-start gap-2.5">
                          <ShieldCheck
                            className={`w-5 h-5 shrink-0 mt-0.5 ${
                              userProfile.realNameVerified ? 'text-[#16a34a]' : 'text-[#1d4ed8]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-[12px] font-extrabold text-[#132a1c]">
                              {userProfile.realNameVerified
                                ? tr(lang, 'Real-Name Verified', 'Nama Sebenar Disahkan')
                                : tr(
                                    lang,
                                    'Real-Name Authentication Required',
                                    'Pengesahan Nama Sebenar Diperlukan'
                                  )}
                            </p>
                            <p className="text-[10.5px] text-[#4b6355] leading-snug mt-0.5">
                              {userProfile.realNameVerified
                                ? `${userProfile.realName} — ${tr(
                                    lang,
                                    'Bank card account name must match this real name.',
                                    'Nama akaun bank mesti sepadan dengan nama sebenar ini.'
                                  )}`
                                : tr(
                                    lang,
                                    'Please complete real-name authentication before adding a bank card.',
                                    'Sila lengkapkan pengesahan nama sebenar sebelum menambah kad bank.'
                                  )}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowRealNameModal(true)}
                          className={`px-3 py-2 rounded-xl text-[10.5px] font-extrabold shrink-0 transition ${
                            userProfile.realNameVerified
                              ? 'bg-white border border-[#86efac] text-[#14532d]'
                              : 'bg-[#1d4ed8] text-white hover:bg-[#1e40af]'
                          }`}
                        >
                          {userProfile.realNameVerified
                            ? tr(lang, 'View', 'Lihat')
                            : tr(lang, 'Authenticate now', 'Sahkan sekarang')}
                        </button>
                      </div>

                      {/* Bind New Gateway Form */}
                      <form
                        onSubmit={handleBindPaymentAccount}
                        className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-4 space-y-3 shadow-xs"
                      >
                        <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                          <h3 className="text-[13.5px] font-extrabold text-[#132a1c]">
                            {tr(lang, 'Bind Bank Card / Payment Account', 'Pautkan Kad Bank / Akaun Pembayaran')}
                          </h3>
                          <span className="text-[10px] font-bold text-[#15803d]">
                            {tr(lang, 'Add bank card', 'Tambah kad bank')}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11.5px] font-bold text-[#3f5949] block">
                            1. {tr(lang, 'Select Payment Gateway', 'Pilih Gerbang Pembayaran')}
                          </label>
                          <div className="space-y-2">
                            {enabledGateways.map((gw) => {
                              const isLocked = boundGatewayIds.has(gw.id);
                              const isChosen = !isLocked && selectedBindGateway?.id === gw.id;
                              return (
                                <button
                                  key={gw.id}
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => setBindGatewayId(gw.id)}
                                  className={`w-full rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 text-left transition ${
                                    isLocked
                                      ? 'bg-[#f1f5f9] border-[#cbd5e1] text-[#64748b] cursor-not-allowed opacity-75'
                                      : isChosen
                                      ? 'bg-[#ecf7ee] border-[#16a34a] ring-1 ring-[#16a34a]/30 text-[#132a1c]'
                                      : 'bg-white border-[#cde0d1] hover:border-[#86efac] text-[#132a1c]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <span className="text-xs font-extrabold block truncate">
                                      {gw.name}
                                    </span>
                                    <span className="text-[10px] text-[#64796c] block truncate">
                                      {isLocked
                                        ? 'Already bound — cannot bind this gateway again'
                                        : gw.subtitle}
                                    </span>
                                  </div>
                                  {isLocked ? (
                                    <span className="px-2 py-0.5 rounded-md bg-[#475569] text-white text-[9.5px] font-extrabold shrink-0 inline-flex items-center gap-1">
                                      <Lock className="w-2.5 h-2.5" /> Bound
                                    </span>
                                  ) : isChosen ? (
                                    <span className="w-5 h-5 rounded-full bg-[#16a34a] text-white flex items-center justify-center shrink-0">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {unboundGateways.length === 0 ? (
                          <div className="bg-[#dcfce7] border border-[#86efac] rounded-xl p-3 text-center text-xs font-bold text-[#14532d]">
                            All available payment gateways are already bound and locked to your profile.
                          </div>
                        ) : (
                          <>
                            {/* Malaysian Bank / eWallet Picker (Video 1) */}
                            <div className="space-y-1.5 text-xs">
                              <label className="font-bold text-[#3f5949] block">
                                2. {tr(lang, 'Bank / eWallet Name', 'Nama Bank / eWallet')}
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowBankPicker(true)}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] hover:border-[#16a34a] bg-[#f9fcf9] flex items-center justify-between gap-2 text-left transition"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {(() => {
                                    const chosenOpt = getBankOptionByName(bindBankName);
                                    return chosenOpt ? (
                                      <span
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-black shrink-0"
                                        style={{
                                          backgroundColor: chosenOpt.bgColor,
                                          color: chosenOpt.textColor
                                        }}
                                      >
                                        {chosenOpt.shortCode.slice(0, 4)}
                                      </span>
                                    ) : (
                                      <Building2 className="w-4 h-4 text-[#16a34a] shrink-0" />
                                    );
                                  })()}
                                  <span className="font-extrabold text-[#132a1c] truncate">
                                    {bindBankName}
                                  </span>
                                </span>
                                <ChevronRight className="w-4 h-4 text-[#5c7264] shrink-0" />
                              </button>
                            </div>

                            <div className="space-y-1.5 text-xs">
                              <label className="font-bold text-[#3f5949] block">
                                3. {tr(lang, 'Account Holder Full Name', 'Nama Penuh Pemegang Akaun')}
                              </label>
                              <input
                                type="text"
                                readOnly={Boolean(userProfile.realNameVerified)}
                                value={
                                  userProfile.realNameVerified
                                    ? userProfile.realName || ''
                                    : bindAccountName
                                }
                                onChange={(e) => {
                                  if (!userProfile.realNameVerified) {
                                    setBindAccountName(e.target.value);
                                  }
                                }}
                                placeholder={
                                  userProfile.realNameVerified
                                    ? userProfile.realName
                                    : tr(
                                        lang,
                                        'Complete real-name auth above first',
                                        'Lengkapkan pengesahan nama sebenar dahulu'
                                      )
                                }
                                className={`w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] font-bold outline-none ${
                                  userProfile.realNameVerified
                                    ? 'bg-[#edf6ef] text-[#14532d] cursor-not-allowed'
                                    : 'bg-[#f9fcf9] focus:border-[#16a34a]'
                                }`}
                              />
                              <p className="text-[10px] text-[#b45309] leading-snug">
                                {tr(
                                  lang,
                                  'The account name on your bank card must be consistent with the real-name you authenticated, otherwise you will not be able to withdraw cash successfully.',
                                  'Nama akaun pada kad bank anda mesti selaras dengan nama sebenar yang disahkan, jika tidak pengeluaran mungkin gagal.'
                                )}
                              </p>
                            </div>

                            <div className="space-y-1.5 text-xs">
                              <label className="font-bold text-[#3f5949] block">
                                4. {tr(lang, 'Bank Account / eWallet Number', 'Nombor Akaun Bank / eWallet')} ({selectedBindGateway?.name})
                              </label>
                              <input
                                type="text"
                                value={bindAccountNumber}
                                onChange={(e) => setBindAccountNumber(e.target.value)}
                                placeholder="e.g. 0123456789 or Bank Account No."
                                className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold font-mono outline-none"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={isSelectedBindGatewayLocked}
                              className="w-full py-3 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:bg-[#cbd5e1] border-b-[3px] border-[#14532d] text-white text-xs font-extrabold transition"
                            >
                              {tr(lang, 'Add now · Bind & Lock Account', 'Tambah sekarang · Paut & Kunci')}
                            </button>
                          </>
                        )}
                      </form>
                    </div>
                  )}

                  {/* TAB 3: PROFILE SETTINGS (EMAIL, NAME, LOGIN PASSWORD, FUND PASSWORD) */}
                  {profileTab === 'settings' && (
                    <div className="space-y-3.5">
                      {/* Quick Account Info Rows (Video 1 Style) */}
                      <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl overflow-hidden shadow-xs divide-y divide-[#edf3ee] text-xs">
                        <div className="px-4 py-3 flex items-center justify-between gap-2">
                          <span className="font-bold text-[#3f5949]">
                            {tr(lang, 'Mobile number', 'Nombor telefon')}
                          </span>
                          <span className="font-mono font-extrabold text-[#132a1c]">
                            {userProfile.phone || '+60'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowRealNameModal(true)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#f7faf7] text-left transition"
                        >
                          <span className="font-bold text-[#3f5949]">
                            {tr(lang, 'Real name', 'Nama sebenar')}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-extrabold ${
                              userProfile.realNameVerified ? 'text-[#15803d]' : 'text-[#64796c]'
                            }`}
                          >
                            <span>
                              {userProfile.realNameVerified
                                ? userProfile.realName || tr(lang, 'Verified', 'Disahkan')
                                : tr(lang, 'Click Settings', 'Klik Tetapan')}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileTab('binding')}
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#f7faf7] text-left transition"
                        >
                          <span className="font-bold text-[#3f5949]">
                            {tr(lang, 'Add a bank account', 'Tambah akaun bank')}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-extrabold ${
                              userProfile.boundAccounts.length > 0
                                ? 'text-[#15803d]'
                                : 'text-[#64796c]'
                            }`}
                          >
                            <span>
                              {userProfile.boundAccounts.length > 0
                                ? `${userProfile.boundAccounts.length} ${tr(lang, 'Linked', 'Dipautkan')}`
                                : tr(lang, 'Click Settings', 'Klik Tetapan')}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSetFundPassModal(true)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#f7faf7] text-left transition"
                        >
                          <span className="font-bold text-[#3f5949]">
                            {tr(lang, 'Fund password', 'Kata laluan dana')}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-extrabold ${
                              userProfile.fundPassword ? 'text-[#15803d]' : 'text-[#b45309]'
                            }`}
                          >
                            <span>
                              {userProfile.fundPassword
                                ? tr(lang, 'Set ✓', 'Ditetapkan ✓')
                                : tr(lang, 'Click Settings', 'Klik Tetapan')}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </button>
                      </div>

                      {/* Profile Info & Email Setup */}
                      <form
                        onSubmit={handleSaveProfileInfo}
                        className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-4 space-y-3 shadow-xs text-xs"
                      >
                        <div className="flex items-center gap-2 border-b border-[#e4ece6] pb-2">
                          <UserCheck className="w-4 h-4 text-[#16a34a]" />
                          <h3 className="text-[13.5px] font-extrabold text-[#132a1c]">
                            Personal Info &amp; Email Settings
                          </h3>
                        </div>

                        <div>
                          <label className="font-bold text-[#3f5949] block mb-1">Full Name</label>
                          <input
                            type="text"
                            value={profileNameInput}
                            onChange={(e) => setProfileNameInput(e.target.value)}
                            placeholder="Enter your full name"
                            className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                          />
                        </div>

                        <div>
                          <label className="font-bold text-[#3f5949] block mb-1">Email Address</label>
                          <input
                            type="email"
                            value={profileEmailInput}
                            onChange={(e) => setProfileEmailInput(e.target.value)}
                            placeholder="name@example.com"
                            className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                          />
                        </div>

                        <div>
                          <label className="font-bold text-[#3f5949] block mb-1">Phone Number</label>
                          <input
                            type="text"
                            value={profilePhoneInput}
                            onChange={(e) => setProfilePhoneInput(e.target.value)}
                            placeholder="+60 12-345 6789"
                            className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#14532d] text-white font-extrabold transition"
                        >
                          Save Profile &amp; Email
                        </button>
                      </form>

                      {/* Change Login Password */}
                      <form
                        onSubmit={handleChangeLoginPassword}
                        className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-4 space-y-3 shadow-xs text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                          <div className="flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-[#16a34a]" />
                            <h3 className="text-[13.5px] font-extrabold text-[#132a1c]">
                              Change Login Password
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowUserLoginPass((prev) => !prev)}
                            className="text-[10.5px] font-bold text-[#5c7264] inline-flex items-center gap-1"
                          >
                            {showUserLoginPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showUserLoginPass ? 'Hide' : 'Show'}</span>
                          </button>
                        </div>

                        {userProfile.loginPassword === '123456' && (
                          <p className="text-[10.5px] text-[#5c7264] bg-[#f7faf7] border border-[#dce6de] rounded-xl px-2.5 py-1.5">
                            Default current password is <strong className="font-mono text-[#14532d]">123456</strong> until changed.
                          </p>
                        )}

                        <div>
                          <label className="font-bold text-[#3f5949] block mb-1">Current Password</label>
                          <input
                            type={showUserLoginPass ? 'text' : 'password'}
                            value={currentLoginPass}
                            onChange={(e) => setCurrentLoginPass(e.target.value)}
                            placeholder="Enter current password"
                            className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="font-bold text-[#3f5949] block mb-1">New Password</label>
                            <input
                              type={showUserLoginPass ? 'text' : 'password'}
                              value={newLoginPass}
                              onChange={(e) => setNewLoginPass(e.target.value)}
                              placeholder="Min 6 chars"
                              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                            />
                          </div>
                          <div>
                            <label className="font-bold text-[#3f5949] block mb-1">Confirm New</label>
                            <input
                              type={showUserLoginPass ? 'text' : 'password'}
                              value={confirmLoginPass}
                              onChange={(e) => setConfirmLoginPass(e.target.value)}
                              placeholder="Repeat password"
                              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-[#14532d] hover:bg-[#166534] border-b-[3px] border-[#052e16] text-white font-extrabold transition"
                        >
                          Update Login Password
                        </button>
                      </form>

                      {/* Set / Change Fund Password (Withdrawal PIN) */}
                      <form
                        onSubmit={handleChangeFundPassword}
                        className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-4 space-y-3 shadow-xs text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-[#e4ece6] pb-2">
                          <div className="flex items-center gap-2">
                            <Lock className="w-4 h-4 text-[#16a34a]" />
                            <h3 className="text-[13.5px] font-extrabold text-[#132a1c]">
                              {userProfile.fundPassword ? 'Change Fund Password' : 'Set Fund Password'}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowUserFundPass((prev) => !prev)}
                            className="text-[10.5px] font-bold text-[#5c7264] inline-flex items-center gap-1"
                          >
                            {showUserFundPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showUserFundPass ? 'Hide' : 'Show'}</span>
                          </button>
                        </div>

                        {userProfile.fundPassword && (
                          <div>
                            <label className="font-bold text-[#3f5949] block mb-1">Current Fund Password</label>
                            <input
                              type={showUserFundPass ? 'text' : 'password'}
                              value={currentFundPass}
                              onChange={(e) => setCurrentFundPass(e.target.value)}
                              placeholder="Enter current fund password"
                              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="font-bold text-[#3f5949] block mb-1">New Fund PIN</label>
                            <input
                              type={showUserFundPass ? 'text' : 'password'}
                              value={newFundPass}
                              onChange={(e) => setNewFundPass(e.target.value)}
                              placeholder="Min 4 chars"
                              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                            />
                          </div>
                          <div>
                            <label className="font-bold text-[#3f5949] block mb-1">Confirm Fund PIN</label>
                            <input
                              type={showUserFundPass ? 'text' : 'password'}
                              value={confirmFundPass}
                              onChange={(e) => setConfirmFundPass(e.target.value)}
                              placeholder="Repeat PIN"
                              className="w-full px-3 py-2.5 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] bg-[#f9fcf9] font-bold outline-none"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#14532d] text-white font-extrabold transition"
                        >
                          {userProfile.fundPassword ? 'Update Fund Password' : 'Save Fund Password'}
                        </button>
                      </form>

                      {/* Support & Account Sign Out Actions */}
                      <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl p-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal('help');
                            handleMarkSupportReadByUser();
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#edf6ef] border border-[#cde0d1] text-[#14532d] text-xs font-extrabold flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Live Support</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleUserLogout}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#fef2f2] hover:bg-[#fee2e2] border border-[#fecaca] text-[#b91c1c] text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Switch / Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ---------------------------------------------------------------
              SCREEN 6B: DEDICATED DEPOSIT & WITHDRAW PAGE WITH TOP SWITCHER
             --------------------------------------------------------------- */}
          {(screen === 'deposit' || screen === 'withdraw') && (() => {
            const isWithdrawPage = screen === 'withdraw';
            const presets = isWithdrawPage
              ? FIXED_WITHDRAW_PRESETS
              : FIXED_DEPOSIT_PRESETS;

            const renderGoldCoins = () => (
              <svg viewBox="0 0 36 28" className="w-8 h-6 mx-auto shrink-0" aria-hidden="true">
                <ellipse cx="18" cy="22" rx="11" ry="3.6" fill="#d97706" />
                <ellipse cx="18" cy="20.5" rx="11" ry="3.6" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
                <ellipse cx="18" cy="17.5" rx="11" ry="3.6" fill="#d97706" />
                <ellipse cx="18" cy="16" rx="11" ry="3.6" fill="#fcd34d" stroke="#b45309" strokeWidth="1" />
                <ellipse cx="18" cy="13" rx="11" ry="3.6" fill="#d97706" />
                <ellipse cx="18" cy="11.5" rx="11" ry="3.6" fill="#fde68a" stroke="#b45309" strokeWidth="1" />
                <ellipse cx="18" cy="8.5" rx="11" ry="3.6" fill="#f59e0b" />
                <ellipse cx="18" cy="7" rx="11" ry="3.6" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
              </svg>
            );

            return (
              <div className="space-y-3.5 pb-10">
                {/* Sticky Header */}
                <div className="px-4 py-3 bg-[#22c55e] text-white flex items-center justify-between sticky top-0 z-10 shadow-xs">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => navigateTo('profile')}
                      aria-label="Back to Wallet"
                      className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center text-white transition"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                      <h2 className="text-[15.5px] font-extrabold leading-tight">
                        {isWithdrawPage ? 'Withdrawal' : 'Deposit Funds'}
                      </h2>
                      <p className="text-[10.5px] text-white/90">
                        {isWithdrawPage ? 'RGF Royal Goat Farm Payout' : 'CHOW KONG MING · National QR'}
                      </p>
                    </div>
                  </div>
                  <img
                    src={LOGOS.darkGreenGold}
                    alt="RGF Logo"
                    className="w-9 h-9 rounded-full object-cover border-2 border-amber-300 shadow-xs"
                  />
                </div>

                <div className="px-4 space-y-3.5">
                  {/* Top 2D Segmented Switcher: Deposit | Withdraw */}
                  <div className="bg-[#e3eee5] border border-[#cde0d1] border-b-[3px] p-1 rounded-2xl grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        setWalletMode('recharge');
                        if (!amountInput || parseFloat(amountInput) < siteConfig.minDeposit) {
                          setAmountInput(String(Math.max(siteConfig.minDeposit, 150)));
                        }
                        navigateTo('deposit');
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border-b-[3px] active:border-b active:translate-y-[1px] ${
                        !isWithdrawPage
                          ? 'bg-[#16a34a] border-[#14532d] text-white shadow-xs'
                          : 'bg-white/75 border-[#cde0d1] text-[#3f5949] hover:text-[#132a1c]'
                      }`}
                    >
                      Deposit
                    </button>
                    <button
                      onClick={() => {
                        setWalletMode('withdraw');
                        setAmountInput(String(Math.max(siteConfig.minWithdraw, 20)));
                        navigateTo('withdraw');
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border-b-[3px] active:border-b active:translate-y-[1px] ${
                        isWithdrawPage
                          ? 'bg-[#16a34a] border-[#14532d] text-white shadow-xs'
                          : 'bg-white/75 border-[#cde0d1] text-[#3f5949] hover:text-[#132a1c]'
                      }`}
                    >
                      Withdraw
                    </button>
                  </div>

                  {/* Withdraw Account & Fund Password Section */}
                  {isWithdrawPage && (() => {
                    const activeWithdrawBoundAcc =
                      (selectedBoundAccId
                        ? userProfile.boundAccounts.find((b) => b.id === selectedBoundAccId)
                        : null) ||
                      boundForActiveGateway ||
                      userProfile.boundAccounts[0] ||
                      null;

                    return (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-1 h-4 rounded-full bg-[#22c55e]" />
                            <span className="text-[13px] font-extrabold text-[#132a1c]">Account</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileTab('binding');
                              navigateTo('profile');
                            }}
                            className="text-[10.5px] font-extrabold text-[#15803d] hover:underline"
                          >
                            {activeWithdrawBoundAcc ? 'Manage / Add Account →' : 'Bind Account in Profile →'}
                          </button>
                        </div>

                        <div className="bg-white border border-[#cde0d1] rounded-2xl p-3 space-y-2.5 shadow-2xs">
                          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#3f5949] border-b border-[#edf3ee] pb-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <User className="w-4 h-4 text-[#16a34a] shrink-0" />
                              <span className="truncate">
                                {activeWithdrawBoundAcc?.bankName || activeGateway?.name || "Touch 'n GO"}
                              </span>
                            </div>
                            {activeWithdrawBoundAcc && (
                              <span className="px-2 py-0.5 rounded-md bg-[#dcfce7] text-[#15803d] text-[10px] font-extrabold shrink-0 inline-flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> Bound
                              </span>
                            )}
                          </div>

                        {userProfile.boundAccounts.length > 0 && (
                          <div className="mb-2">
                            <label className="text-[11px] font-bold text-[#3f5949] block mb-1">
                              {tr(
                                lang,
                                `Withdrawal method (${userProfile.boundAccounts.length} linked)`,
                                `Kaedah pengeluaran (${userProfile.boundAccounts.length} dipautkan)`
                              )}
                            </label>
                            <select
                              value={activeWithdrawBoundAcc?.id || ''}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                setSelectedBoundAccId(nextId);
                                const matched = userProfile.boundAccounts.find((b) => b.id === nextId);
                                if (matched) {
                                  setSelectedGatewayId(matched.gatewayId);
                                  setWithdrawAccountName(matched.accountName);
                                  setWithdrawAccountNumber(matched.accountNumber);
                                }
                              }}
                              className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] bg-white text-xs font-bold text-[#132a1c] outline-none"
                            >
                              {userProfile.boundAccounts.map((acc) => (
                                <option key={acc.id} value={acc.id}>
                                  {(acc.bankName || acc.gatewayName).toUpperCase()} · {maskAccountNumber(acc.accountNumber)} ({acc.accountName})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                          {activeWithdrawBoundAcc ? (
                            <div className="bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl px-3 py-2.5 space-y-0.5 text-xs">
                              <p className="font-extrabold text-[#14532d] uppercase tracking-wide text-[11px]">
                                {activeWithdrawBoundAcc.bankName || activeWithdrawBoundAcc.gatewayName}
                              </p>
                              <p className="font-mono font-extrabold text-[#132a1c] text-[13px]">
                                {maskAccountNumber(activeWithdrawBoundAcc.accountNumber)}
                              </p>
                              <p className="text-[10.5px] font-semibold text-[#4b6355]">
                                {activeWithdrawBoundAcc.accountName} · {activeWithdrawBoundAcc.gatewayName}
                              </p>
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                value={withdrawAccountName}
                                onChange={(e) => setWithdrawAccountName(e.target.value)}
                                placeholder="Recipient Full Name (e.g. Ahmad Bin Abdullah)"
                                className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] text-xs font-bold text-[#132a1c] outline-none bg-[#f9fcf9]"
                              />
                              <input
                                type="text"
                                value={withdrawAccountNumber}
                                onChange={(e) => setWithdrawAccountNumber(e.target.value)}
                                placeholder="Bank / Touch 'n Go / DuitNow Account Number"
                                className="w-full px-3 py-2 rounded-xl border border-[#cde0d1] focus:border-[#16a34a] text-xs font-bold text-[#132a1c] outline-none bg-[#f9fcf9]"
                              />
                            </>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-1 h-4 rounded-full bg-[#22c55e]" />
                            <span className="text-[13px] font-extrabold text-[#132a1c]">Fund password</span>
                          </div>
                          {!userProfile.fundPassword && (
                            <button
                              type="button"
                              onClick={() => setShowSetFundPassModal(true)}
                              className="text-[10px] font-extrabold text-[#b45309] hover:underline"
                            >
                              {tr(lang, 'Set Fund Password →', 'Tetapkan Kata Laluan →')}
                            </button>
                          )}
                        </div>
                        <div className="bg-white border border-[#cde0d1] rounded-2xl px-3 py-2.5 flex items-center gap-2.5 shadow-2xs focus-within:border-[#16a34a]">
                          <Lock className="w-4 h-4 text-[#94a3b8] shrink-0" />
                          <input
                            type="password"
                            value={withdrawFundPassword}
                            onChange={(e) => setWithdrawFundPassword(e.target.value)}
                            placeholder="Please enter fund password"
                            className="w-full text-xs font-bold text-[#132a1c] outline-none bg-transparent"
                          />
                        </div>
                      </div>
                    </div>
                    );
                  })()}

                  {/* Amount Header + Balance Card */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-1 h-4 rounded-full bg-[#22c55e]" />
                        <label className="text-[13px] font-extrabold text-[#132a1c]">
                          {isWithdrawPage ? 'Withdraw amount' : 'Deposit Amount'}
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-[#fef2f2] border border-[#fca5a5] text-[9.5px] font-black text-[#991b1b] uppercase inline-flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          Fixed Only
                        </span>
                        <span className="text-[10.5px] font-bold text-[#5c7264] tabular-nums">
                          Min: RM {(isWithdrawPage ? siteConfig.minWithdraw : siteConfig.minDeposit).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="bg-white border border-[#cde0d1] rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-2xs">
                      <span className="text-xs font-extrabold text-[#132a1c]">Balance</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-[#64796c] font-semibold">RM</span>
                        <strong className="text-[17px] font-extrabold text-[#22c55e] tabular-nums">
                          {walletBalance.toFixed(2)}
                        </strong>
                        <span className="w-9 h-9 rounded-full bg-[#86efac]/35 border border-[#4ade80] flex items-center justify-center text-[#15803d]">
                          <Wallet className="w-4 h-4" />
                        </span>
                      </div>
                    </div>

                    {/* Locked Read-Only Preset Amount Display (Custom Typing Disabled) */}
                    <div className="bg-[#f8fafc] border-2 border-[#c7dfd0] border-b-[3px] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xs select-none">
                      <span className="text-sm font-extrabold text-[#14532d] bg-[#edf6ef] px-2.5 py-1 rounded-lg shrink-0">
                        RM
                      </span>
                      <div
                        className={`flex-1 text-xl font-extrabold tabular-nums text-center ${
                          isWithdrawPage ? 'text-[#15803d]' : 'text-[#132a1c]'
                        }`}
                      >
                        {presets.includes(amountInput as never)
                          ? Number(amountInput).toLocaleString('en-MY', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2
                            })
                          : '— Select Below —'}
                      </div>
                      <span
                        className="w-7 h-7 rounded-lg bg-[#e2e8f0] text-[#475569] flex items-center justify-center shrink-0"
                        title="Custom amount disabled — select a fixed preset below"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    </div>
                    <p className="text-[10.5px] font-bold text-[#4b6355] text-center -mt-1">
                      Select a fixed {isWithdrawPage ? 'withdrawal' : 'deposit'} package amount below (custom input closed)
                    </p>

                    {/* 3-Column Coin-Icon Preset Amount Grid matching uploaded UI */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {presets.map((preset) => {
                        const isSelectedPreset = amountInput === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmountInput(preset)}
                            className={`rounded-2xl py-2.5 px-2 flex flex-col items-center justify-center gap-1 border-2 transition-all active:scale-95 tabular-nums ${
                              isSelectedPreset
                                ? 'bg-[#f0fdf4] border-[#22c55e] text-[#14532d] shadow-xs'
                                : 'bg-white border-[#e4ece6] text-[#132a1c] hover:border-[#86efac]'
                            }`}
                          >
                            {renderGoldCoins()}
                            <span className="text-[12.5px] font-extrabold">
                              {Number(preset).toLocaleString()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2D Malaysia Payment Gateways */}
                  <div className="space-y-2">
                    <h3 className="text-[12.5px] font-extrabold text-[#132a1c]">
                      {isWithdrawPage ? 'Withdraw To Method' : 'Select Malaysia Payment Gateway'}
                    </h3>

                    {/* Deposit Channel Category Tabs (Video 2 Style — keeps all existing gateways intact) */}
                    {!isWithdrawPage && (
                      <div className="grid grid-cols-4 gap-1.5 bg-[#e3eee5] p-1 rounded-xl border border-[#cde0d1] text-[10.5px] font-extrabold">
                        {[
                          { id: 'all' as const, label: tr(lang, 'All', 'Semua') },
                          { id: 'duitnow' as const, label: 'DuitNow QR' },
                          { id: 'ewallet' as const, label: 'TNG / eWallet' },
                          { id: 'bank' as const, label: 'FPX / Bank' }
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setDepositChannelTab(tab.id)}
                            className={`py-1.5 px-1 rounded-lg truncate transition ${
                              depositChannelTab === tab.id
                                ? 'bg-[#14532d] text-white shadow-2xs'
                                : 'text-[#3f5949] hover:bg-white/70'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      {enabledGateways
                        .filter((gw) => {
                          if (isWithdrawPage || depositChannelTab === 'all') return true;
                          if (depositChannelTab === 'duitnow') return gw.provider === 'duitnow';
                          if (depositChannelTab === 'ewallet') {
                            return gw.provider === 'tng' || gw.provider === 'boost';
                          }
                          return gw.provider === 'maybank' || gw.provider === 'bank';
                        })
                        .map((gw) => {
                        const active = activeGateway?.id === gw.id;
                        const boundMatch = userProfile.boundAccounts.find((b) => b.gatewayId === gw.id);
                        const iconKind =
                          gw.provider === 'maybank'
                            ? 'card'
                            : gw.provider === 'bank'
                            ? 'wallet'
                            : 'duitnow';
                        return (
                          <button
                            key={gw.id}
                            onClick={() => {
                              setSelectedGatewayId(gw.id);
                              if (isWithdrawPage) {
                                setSelectedBoundAccId(boundMatch ? boundMatch.id : '');
                                if (boundMatch) {
                                  setWithdrawAccountName(boundMatch.accountName);
                                  setWithdrawAccountNumber(boundMatch.accountNumber);
                                }
                              }
                            }}
                            className={`w-full rounded-2xl px-3 py-2.5 border border-b-[3px] active:border-b active:translate-y-[2px] flex items-center justify-between transition-all ${
                              active
                                ? 'bg-[#ecf7ee] border-[#16a34a] shadow-xs'
                                : 'bg-white border-[#cde0d1] hover:border-[#86efac]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {gw.logoSrc ? (
                                <div className="w-10 h-10 rounded-xl bg-white border border-[#cde0d1] border-b-2 overflow-hidden shrink-0 shadow-2xs flex items-center justify-center">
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
                                      if (e.currentTarget.src !== fallback) {
                                        e.currentTarget.src = fallback;
                                      }
                                    }}
                                    className="w-full h-full object-contain p-0.5"
                                  />
                                </div>
                              ) : gw.provider === 'duitnow' ? (
                                <div className="w-10 h-10 rounded-xl bg-white border border-[#f9a8d4] border-b-2 overflow-hidden shrink-0 shadow-2xs">
                                  <img
                                    src={LOGOS.duitnowLogo}
                                    alt="DuitNow"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : gw.provider === 'tng' ? (
                                <div className="w-10 h-10 rounded-xl bg-white border border-[#93c5fd] border-b-2 overflow-hidden shrink-0 shadow-2xs">
                                  <img
                                    src={LOGOS.tngLogo}
                                    alt="Touch 'n Go eWallet"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : (
                                <Payment2DIcon method={iconKind} />
                              )}
                              <div className="text-left min-w-0">
                                <span className="text-[12.5px] font-extrabold text-[#132a1c] block truncate">
                                  {gw.name}
                                </span>
                                <span className="text-[10px] text-[#5c7264] block truncate">
                                  {isWithdrawPage
                                    ? boundMatch
                                      ? `Bound: ${(boundMatch.bankName || boundMatch.accountName)} · ${maskAccountNumber(boundMatch.accountNumber)}`
                                      : 'Not bound yet — enter above or bind in Profile'
                                    : `${gw.accountName} · RM ${siteConfig.minDeposit} - 130K`}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isWithdrawPage && (
                                <img
                                  src={gw.qrImageSrc || LOGOS.chowQrImg}
                                  alt={`${gw.name} QR`}
                                  className="w-9 h-9 rounded-lg object-contain bg-white border border-[#f8d0de] shrink-0"
                                />
                              )}
                              {isWithdrawPage && boundMatch && (
                                <span className="px-2 py-0.5 rounded-md bg-[#dcfce7] text-[#15803d] text-[9.5px] font-extrabold">
                                  Bound
                                </span>
                              )}
                              {active && (
                                <span className="w-6 h-6 rounded-full bg-[#16a34a] border-b-2 border-[#14532d] text-white flex items-center justify-center shadow-2xs shrink-0">
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Video 2 Style You get / You pay Summary Box on Deposit */}
                  {!isWithdrawPage && activeGateway && (
                    <div className="rounded-2xl bg-[#f0fdf4] border border-[#86efac] p-3 space-y-1.5 text-[11.5px] text-[#14532d] tabular-nums">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#4b6355]">
                          {tr(lang, 'You get (Wallet Credit)', 'Anda terima (Kredit Dompet)')}
                        </span>
                        <strong className="text-[13px] font-extrabold text-[#15803d]">
                          RM {(Number(amountInput) || 0).toFixed(2)}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#4b6355]">
                          {tr(lang, 'You pay via', 'Anda bayar melalui')} {activeGateway.name}
                        </span>
                        <strong className="text-[13px] font-extrabold text-[#132a1c]">
                          RM {(Number(amountInput) || 0).toFixed(2)}
                        </strong>
                      </div>
                      <div className="pt-1 border-t border-[#bbf7d0] flex items-center justify-between text-[10px] font-bold">
                        <span className="truncate">Verified Original QR · Zero Fee</span>
                        <span className="whitespace-nowrap shrink-0">
                          {siteConfig.requireDepositApproval ? 'Self-Hosted QR · Admin Verify' : 'Instant Approve'}
                        </span>
                      </div>

                      <div className="pt-2 mt-1 border-t border-[#bbf7d0] flex items-center gap-3">
                        <img
                          src={activeGateway.qrImageSrc || LOGOS.chowQrImg}
                          alt="Malaysia National QR"
                          className="w-16 h-16 rounded-xl object-contain bg-white border border-[#f8d0de] shrink-0 p-0.5"
                        />
                        <div className="min-w-0 text-left space-y-0.5">
                          <p className="text-[11px] font-extrabold text-[#ed3068] truncate">
                            MALAYSIA NATIONAL QR
                          </p>
                          <p className="text-[10.5px] font-mono font-bold text-[#132a1c] truncate">
                            ID: {activeGateway.accountNumber}
                          </p>
                          <p className="text-[10px] text-[#4b6355] leading-snug">
                            Tap below to open your payment QR with RM {(Number(amountInput) || 0).toFixed(2)} ready.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Closed Day Notice Banner on Withdraw Screen */}
                  {isWithdrawPage && closedDayStatus.withdrawBlocked && (
                    <div className="bg-[#fff7ed] border-2 border-[#fb923c] rounded-2xl p-3.5 flex items-start gap-2.5 text-[#9a3412] shadow-xs">
                      <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[#dc2626]" />
                      <div className="text-[11.5px] leading-snug">
                        <p className="font-black text-[#991b1b] uppercase tracking-wide">
                          Withdrawals OFF · {closedDayStatus.dayName} ({closedDayStatus.closedDaysLabel} Closed)
                        </p>
                        <p className="font-semibold text-[#7c2d12] mt-0.5">{closedDayStatus.message}</p>
                      </div>
                    </div>
                  )}

                  {/* Daily Once-Per-Day Withdrawal Limit Notice */}
                  {isWithdrawPage && !closedDayStatus.withdrawBlocked && withdrewToday && (
                    <div className="bg-[#fffbeb] border-2 border-[#f59e0b] rounded-2xl p-3.5 flex items-start gap-2.5 text-[#92400e] shadow-xs">
                      <Clock className="w-5 h-5 shrink-0 mt-0.5 text-[#d97706]" />
                      <div className="text-[11.5px] leading-snug">
                        <p className="font-black text-[#92400e] uppercase tracking-wide">
                          Daily Withdrawal Limit Reached (1/1 Today)
                        </p>
                        <p className="font-semibold text-[#78350f] mt-0.5">
                          You have already submitted 1 withdrawal today. You can submit your next withdrawal tomorrow (MYT).
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Submit / Deposit QR CTA */}
                  <button
                    disabled={isWithdrawPage && (closedDayStatus.withdrawBlocked || withdrewToday)}
                    onClick={() => handleWalletSubmit(isWithdrawPage ? 'withdraw' : 'recharge')}
                    className={`relative overflow-hidden w-full font-extrabold text-[14px] py-3.5 rounded-2xl shadow-sm transition-all border-b-[4px] active:border-b active:translate-y-[2px] ${
                      isWithdrawPage && (closedDayStatus.withdrawBlocked || withdrewToday)
                        ? 'bg-[#fee2e2] border-[#f87171] text-[#991b1b] cursor-not-allowed'
                        : 'bg-[#22c55e] hover:bg-[#16a34a] border-[#15803d] text-white'
                    }`}
                  >
                    {!(isWithdrawPage && (closedDayStatus.withdrawBlocked || withdrewToday)) && (
                      <span className="absolute inset-y-0 w-12 bg-white/25 animate-shine-sweep pointer-events-none" />
                    )}
                    <span className="relative">
                      {isWithdrawPage
                        ? closedDayStatus.withdrawBlocked
                          ? `Withdrawals OFF (${closedDayStatus.closedDaysLabel} Closed)`
                          : withdrewToday
                          ? 'Daily Limit Used (1/1 Today)'
                          : tr(lang, 'Submit', 'Hantar')
                        : `${tr(lang, 'Deposit', 'Deposit')} RM ${(Number(amountInput) || 0).toFixed(2)} · Auto-Amount QR`}
                    </span>
                  </button>

                  {/* RGF Withdrawal Instructions Section (Logo + Official Graphic + Exact 5-Point Text) */}
                  {isWithdrawPage && (
                    <div className="bg-white border border-[#cde0d1] border-b-[3px] rounded-2xl overflow-hidden shadow-xs">
                      <div className="bg-gradient-to-r from-[#0c356a] via-[#134e9b] to-[#0c356a] px-3.5 py-2.5 text-white flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={LOGOS.darkGreenGold}
                            alt="RGF Logo"
                            className="w-8 h-8 rounded-full border border-amber-300 object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-[12px] font-extrabold leading-tight truncate">
                              RGF – ROYAL GOAT FARM
                            </p>
                            <p className="text-[10px] text-amber-300 font-bold truncate">
                              WITHDRAWAL INSTRUCTIONS
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowWithdrawGuideBanner((prev) => !prev)}
                          className="px-2.5 py-1 rounded-lg bg-amber-400 text-[#0c356a] text-[10px] font-extrabold shrink-0"
                        >
                          {showWithdrawGuideBanner ? 'Hide Poster' : 'View Poster'}
                        </button>
                      </div>

                      {showWithdrawGuideBanner && (
                        <div className="p-2.5 bg-[#f0f7ff] border-b border-[#dbeafe]">
                          <img
                            src={LOGOS.withdrawalGuideImg}
                            alt="RGF Withdrawal Instructions"
                            className="w-full h-auto rounded-xl border border-[#bfdbfe]"
                          />
                        </div>
                      )}

                      <div className="p-3.5 space-y-2 text-[11.5px] text-[#1e293b]">
                        <p className="font-extrabold text-center text-[#0c356a] bg-[#fef08a] py-1 rounded-lg">
                          Withdrawal Information
                        </p>
                        {siteConfig.withdrawalInstructions &&
                        siteConfig.withdrawalInstructions.trim() !== DEFAULT_WITHDRAWAL_INSTRUCTIONS.trim() ? (
                          <div className="whitespace-pre-line leading-relaxed text-[#1e293b]">
                            {siteConfig.withdrawalInstructions}
                          </div>
                        ) : (
                          <div className="space-y-1.5 leading-snug">
                            <p>
                              <strong className="text-[#0c356a]">1. Withdrawal Hours:</strong> 10:00 AM to 5:00 PM
                            </p>
                            <p>
                              <strong className="text-[#0c356a]">2. Availability:</strong> Interns: Monday to Sunday · R-Level Staff: Monday to Friday
                            </p>
                            <p>
                              <strong className="text-[#0c356a]">3. Withdrawal Limits:</strong> One withdrawal allowed per day. Minimum withdrawal amount is 10 MYR.
                            </p>
                            <p>
                              <strong className="text-[#0c356a]">4. Processing Time:</strong> 10 minutes to 72 hours.
                            </p>
                            <p>
                              <strong className="text-[#0c356a]">5. For Any Inquiries:</strong> Please contact RGF online customer service or your recruitment manager.
                            </p>
                          </div>
                        )}
                        <div className="pt-2 border-t border-[#e4ece6] text-center">
                          <p className="text-[11px] font-extrabold text-[#14532d]">
                            RGF – Your Trusted Partner
                          </p>
                          <p className="text-[10.5px] font-bold text-[#0c356a]">
                            Grow Together, Prosper Together.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ---------------------------------------------------------------
              SCREEN 7: MALAYSIA PAYMENT GATEWAY PROCESS PAGE (QR + TIMER)
             --------------------------------------------------------------- */}
          {screen === 'payment' && pendingPaymentOrder && (
            <React.Suspense
              fallback={
                <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center gap-3">
                  <div className="w-8 h-8 rounded-full border-3 border-[#cde0d1] border-t-[#16a34a] animate-spin" />
                  <p className="text-xs font-extrabold text-[#14532d]">Opening Payment Gateway...</p>
                </div>
              }
            >
            <PaymentProcessPage
              orderId={pendingPaymentOrder.orderId}
              amount={pendingPaymentOrder.amount}
              walletBalance={walletBalance}
              memberId={userProfile.memberId}
              gateways={gateways}
              initialGatewayId={pendingPaymentOrder.gatewayId}
              countdownSeconds={siteConfig.paymentCountdownSeconds}
              paymentNoticeText={siteConfig.paymentNoticeText}
              requireDepositApproval={siteConfig.requireDepositApproval}
              requests={requests}
              onBack={() => {
                setPendingPaymentOrder(null);
                navigateTo('deposit');
              }}
              onFinishOrder={(destination) => {
                setPendingPaymentOrder(null);
                navigateTo(destination);
              }}
              onSubmitPayment={handleCompleteGatewayPayment}
              onServerOrderPaid={handleServerOrderPaid}
              showToast={showToast}
            />
            </React.Suspense>
          )}
        </div>

        {/* ==================== 3D COLORED TACTILE BOTTOM NAVIGATION DOCK ==================== */}
        {screen !== 'payment' && screen !== 'deposit' && screen !== 'withdraw' && (
        <nav className="rgf-nav-dock fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] md:max-w-[540px] h-[74px] bg-gradient-to-b from-white/95 to-[#edf6f0]/98 backdrop-blur-md border-t-2 border-[#a7d7b8] px-2 flex items-center justify-around z-30 shadow-[0_-8px_28px_rgba(19,42,28,0.14)]">
          <button
            onClick={() => navigateTo('home')}
            className={`rgf-nav-3d min-w-[60px] min-h-[50px] px-2 py-1 rounded-2xl border border-b-[4px] flex flex-col items-center justify-center gap-0.5 active:translate-y-[2px] active:border-b transition-all ${
              screen === 'home'
                ? 'rgf-nav-3d-active bg-gradient-to-b from-[#22c55e] to-[#15803d] border-[#4ade80] border-b-[#052e16] text-white font-black'
                : 'bg-gradient-to-b from-[#f0fdf4] to-[#dcfce7] border-[#86efac] border-b-[#16a34a]/70 text-[#14532d] hover:brightness-105 font-extrabold'
            }`}
          >
            <BottomNav2DIcon tab="home" active={screen === 'home'} />
            <span className="text-[9.5px] leading-none whitespace-nowrap">{t.home}</span>
          </button>

          <button
            onClick={() => navigateTo('income')}
            className={`rgf-nav-3d min-w-[60px] min-h-[50px] px-2 py-1 rounded-2xl border border-b-[4px] flex flex-col items-center justify-center gap-0.5 active:translate-y-[2px] active:border-b transition-all ${
              screen === 'income'
                ? 'rgf-nav-3d-active bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-[#7dd3fc] border-b-[#082f49] text-white font-black'
                : 'bg-gradient-to-b from-[#f0f9ff] to-[#e0f2fe] border-[#7dd3fc] border-b-[#0284c7]/70 text-[#0c4a6e] hover:brightness-105 font-extrabold'
            }`}
          >
            <BottomNav2DIcon tab="income" active={screen === 'income'} />
            <span className="text-[9.5px] leading-none whitespace-nowrap">{t.income}</span>
          </button>

          {/* Center Floating 3D Animated Royal Goat Medallion */}
          <button
            onClick={() => navigateTo('tasks')}
            aria-label={t.dailyTask}
            className="flex flex-col items-center justify-center -mt-4 group active:translate-y-[2px] transition-transform"
          >
            <div
              className={`w-[58px] h-[58px] rounded-full p-0.5 rgf-medallion-glow transition-transform duration-200 group-hover:scale-110 ${
                screen === 'tasks' || screen === 'processing'
                  ? 'scale-105 ring-2 ring-[#facc15]'
                  : ''
              }`}
            >
              <DailyTaskGoatMedallion2D active={screen === 'tasks' || screen === 'processing'} />
            </div>
            <span
              className={`text-[9px] leading-none whitespace-nowrap mt-0.5 px-2 py-0.5 rounded-full border-b-2 shadow-2xs font-black ${
                screen === 'tasks' || screen === 'processing'
                  ? 'bg-gradient-to-b from-[#22c55e] to-[#14532d] border-[#052e16] text-white'
                  : 'bg-gradient-to-b from-[#fef08a] to-[#facc15] border-[#a16207] text-[#451a03]'
              }`}
            >
              {t.dailyTask}
            </span>
          </button>

          <button
            onClick={() => navigateTo('ranch')}
            className={`rgf-nav-3d min-w-[60px] min-h-[50px] px-2 py-1 rounded-2xl border border-b-[4px] flex flex-col items-center justify-center gap-0.5 active:translate-y-[2px] active:border-b transition-all ${
              screen === 'ranch'
                ? 'rgf-nav-3d-active bg-gradient-to-b from-[#facc15] to-[#d97706] border-[#fef08a] border-b-[#78350f] text-[#451a03] font-black'
                : 'bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] border-[#fcd34d] border-b-[#d97706]/70 text-[#78350f] hover:brightness-105 font-extrabold'
            }`}
          >
            <BottomNav2DIcon tab="ranch" active={screen === 'ranch'} />
            <span className="text-[9.5px] leading-none whitespace-nowrap">{t.ranch}</span>
          </button>

          <button
            onClick={() => navigateTo('profile')}
            className={`rgf-nav-3d min-w-[60px] min-h-[50px] px-2 py-1 rounded-2xl border border-b-[4px] flex flex-col items-center justify-center gap-0.5 active:translate-y-[2px] active:border-b transition-all ${
              screen === 'profile'
                ? 'rgf-nav-3d-active bg-gradient-to-b from-[#8b5cf6] to-[#6d28d9] border-[#c4b5fd] border-b-[#2e1065] text-white font-black'
                : 'bg-gradient-to-b from-[#f5f3ff] to-[#ede9fe] border-[#c4b5fd] border-b-[#7c3aed]/70 text-[#4c1d95] hover:brightness-105 font-extrabold'
            }`}
          >
            <BottomNav2DIcon tab="my" active={screen === 'profile'} />
            <span className="text-[9.5px] leading-none whitespace-nowrap">{t.my}</span>
          </button>
        </nav>
        )}

        {/* ==================== MODALS ==================== */}

        {/* Color Mode & Background Filter Picker Modal */}
        <ThemeModePickerModal
          isOpen={showThemePicker}
          themeMode={themeMode}
          onSelectTheme={handleSelectThemeMode}
          onToggleCustomMode={handleToggleCustomThemeMode}
          onClose={() => setShowThemePicker(false)}
        />

        {/* Daily Try Luck + Job (My Position / Job Position / Story & Job) Modal */}
        <DailyLuckJobModal
          isOpen={activeModal === 'checkin'}
          onClose={() => setActiveModal(null)}
          siteConfig={siteConfig}
          userProfile={userProfile}
          activePlan={activePlan}
          tiers={tiers}
          managedUsers={managedUsers}
          managementRanks={managementRanks}
          moderatorApplications={moderatorApplications}
          hasDeposited={hasDeposited}
          walletBalance={walletBalance}
          livestockValue={livestockValue}
          totalEarnings={totalEarnings}
          transactions={transactions}
          checkedInToday={checkedInToday}
          checkInStreak={checkInStreak}
          lastSpinAt={lastSpinAt}
          spinCredits={spinCredits}
          totalSpinsUsed={totalSpinsUsed}
          lastLuckBonus={lastLuckBonus}
          onSpinDailyLuck={handleDailyCheckIn}
          onSelectTierAction={(tier) => activateOrAutoBuyTier(tier)}
          onOpenDeposit={openDepositFlow}
          onOpenRanch={() => navigateTo('ranch')}
          onSubmitModeratorApplication={handleSubmitModeratorApplication}
          onShowToast={showToast}
        />

        {/* Magic Cash Gift Box Redeem Modal */}
        {activeModal === 'cashcode' && (() => {
          const userClaimedCodes = cashCodes.filter((c) =>
            c.redeemedByUserIds.includes(userProfile.memberId)
          );
          const giftBoxState: 'sealed' | 'typing' | 'opened' = cashCodeFeedback?.ok
            ? 'opened'
            : cashCodeInput.trim().length > 0
            ? 'typing'
            : 'sealed';

          return (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="bg-white w-full sm:max-w-[400px] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto animate-pop-in">
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Gift className="w-4 h-4 text-[#ca8a04] shrink-0" />
                    <h3 className="text-sm font-extrabold text-[#132a1c] truncate">
                      Royal Magic Cash Gift Box
                    </h3>
                  </div>
                  <button
                    onClick={() => {
                      setCashCodeFeedback(null);
                      setActiveModal(null);
                    }}
                    aria-label="Close Cash Code modal"
                    className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Magic Gift Chest Interactive Stage */}
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0b331b] via-[#14532d] to-[#166534] border-2 border-[#eab308]/55 px-4 pt-3 pb-4 text-center text-white shadow-sm">
                  <div className="flex justify-center">
                    <MagicGiftBox2D
                      state={giftBoxState}
                      bonusAmount={cashCodeFeedback?.ok ? cashCodeFeedback.bonus : undefined}
                    />
                  </div>
                  <p className="text-[13px] font-extrabold text-[#fef08a] tracking-tight">
                    {giftBoxState === 'opened'
                      ? `Magic Cash Gift Unlocked! (+RM ${cashCodeFeedback?.bonus?.toFixed(2)})`
                      : giftBoxState === 'typing'
                      ? 'Magic Lid Peeking... Tap Open Gift to Claim'
                      : 'Tap Your Magic Cash Gift Box'}
                  </p>
                  <p className="text-[11px] text-emerald-100/90 mt-1 tabular-nums">
                    Account: <strong className="text-white">{userProfile.memberId}</strong>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    Wallet: <strong className="text-[#fef08a]">RM {walletBalance.toFixed(2)}</strong>
                  </p>
                </div>

                {/* Magic Ribbon-Wrapped Gift Redeem Box */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRedeemCashCode(cashCodeInput);
                  }}
                  className="relative overflow-hidden rounded-2xl border-2 border-[#eab308] bg-gradient-to-b from-[#fffef7] to-[#fef9e2] shadow-sm"
                >
                  {/* Golden Gift Box Ribbon Lid Header */}
                  <div className="relative bg-gradient-to-r from-[#ca8a04] via-[#eab308] to-[#ca8a04] px-3.5 py-2 flex items-center justify-between text-[#451a03] border-b border-[#ca8a04]/40">
                    <span className="text-[11.5px] font-extrabold inline-flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#451a03] shrink-0" />
                      <span>Magic Gift Redeem Box</span>
                    </span>
                    <span className="text-[10.5px] font-bold">Instant RM Bonus</span>
                  </div>

                  {/* Gift Box Ribbon Body Content */}
                  <div className="p-3.5 space-y-2.5">
                    <div className="relative">
                      <Ticket className="w-4 h-4 text-[#ca8a04] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={cashCodeInput}
                        onChange={(e) => {
                          setCashCodeInput(e.target.value.toUpperCase());
                          if (cashCodeFeedback) setCashCodeFeedback(null);
                        }}
                        placeholder="Enter Magic Cash Code (e.g. RGF-CASH10)"
                        autoCapitalize="characters"
                        autoComplete="off"
                        className="w-full min-h-[48px] pl-10 pr-9 py-2.5 rounded-xl border-2 border-[#fde047] bg-white font-mono text-sm font-extrabold tracking-wider text-[#14532d] uppercase outline-none focus:border-[#16a34a] shadow-2xs"
                      />
                      {cashCodeInput.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCashCodeInput('');
                            setCashCodeFeedback(null);
                          }}
                          aria-label="Clear code"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full hover:bg-[#fef3c7] flex items-center justify-center text-[#92400e]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-[#14532d] via-[#16a34a] to-[#15803d] hover:from-[#166534] hover:to-[#16a34a] border-b-[3px] border-[#052e16] active:border-b active:translate-y-[1px] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm transition"
                    >
                      <Gift className="w-4 h-4 text-[#fef08a] shrink-0" />
                      <span>Open Gift &amp; Claim RM Bonus</span>
                    </button>

                    <p className="text-[11px] text-[#78350f] text-center leading-snug">
                      Paste the Cash Code sent by RGF Admin to unwrap instant cash into your Wallet.
                    </p>
                  </div>
                </form>

                {/* Inline Gift Reveal / Error Notice */}
                {cashCodeFeedback && (
                  <div
                    className={`rounded-2xl p-3.5 border text-xs flex items-start gap-2.5 animate-pop-in ${
                      cashCodeFeedback.ok
                        ? 'bg-[#dcfce7] border-[#4ade80] text-[#14532d]'
                        : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                    }`}
                  >
                    {cashCodeFeedback.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
                    ) : (
                      <X className="w-4 h-4 text-[#dc2626] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-extrabold">
                        {cashCodeFeedback.ok ? 'Magic Cash Gift Unwrapped!' : 'Could Not Open Gift'}
                      </p>
                      <p className="text-[11px] mt-0.5 leading-snug">{cashCodeFeedback.message}</p>
                    </div>
                  </div>
                )}

                {/* User's Claimed Cash Gifts Receipt List */}
                <div className="pt-2 border-t border-[#e4ece6] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-[#132a1c]">Your Opened Cash Gifts</span>
                    <span className="text-[#5c7264] tabular-nums">
                      {userClaimedCodes.length} opened
                    </span>
                  </div>
                  {userClaimedCodes.length === 0 ? (
                    <p className="text-[11px] text-[#5c7264] bg-[#f7f9f5] border border-[#e4ece6] rounded-xl px-3 py-2.5 text-center">
                      No cash gifts unwrapped yet on {userProfile.memberId}.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#e4ece6] bg-[#f7f9f5] border border-[#dce6de] rounded-xl px-3">
                      {userClaimedCodes.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-extrabold text-[#14532d] block truncate">
                              {item.code}
                            </span>
                            {item.note && (
                              <span className="text-[10px] text-[#5c7264] block truncate">
                                {item.note}
                              </span>
                            )}
                          </div>
                          <span className="font-extrabold text-[#15803d] tabular-nums whitespace-nowrap shrink-0">
                            +RM {item.bonusAmount.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* About Us Modal (Expanded Flagship Story + Colorful Banners + Licences) */}
        {activeModal === 'about' && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-[430px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col animate-pop-in">
              {/* Bright Pastel Glossy Header */}
              <div className="px-4 py-3.5 bg-gradient-to-r from-[#ecfdf5] via-white to-[#eff6ff] border-b-2 border-[#86efac] text-[#064e3b] flex items-center justify-between gap-2 shrink-0 relative overflow-hidden">
                <span className="rgf-sheen-fast" aria-hidden="true" />
                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <img
                    src={LOGOS.darkGreenGold}
                    alt="RGF Crest"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border-2 border-[#fbbf24] shrink-0 shadow-xs"
                  />
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-black leading-tight text-[#065f46] truncate">
                      About RGF · Royal Goat Farm
                    </h3>
                    <p className="text-[10px] text-[#15803d] font-semibold truncate">
                      Heritage · Sustainability · Official Licences
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="relative z-10 w-8 h-8 rounded-full bg-[#f0fdf4] hover:bg-[#dcfce7] border border-[#86efac] flex items-center justify-center text-[#065f46] shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Rich Story Content */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-gradient-to-b from-[#f0fdf4] via-white to-[#f5f3ff]/50">
                {/* Unique Panorama Hero Banner (Bright & Crystal Clear) */}
                <div className="relative rounded-2xl overflow-hidden border border-[#4ade80] border-b-[4px] border-b-[#16a34a] shadow-sm bg-white">
                  <img
                    src={LOGOS.digitalFarmPanorama}
                    alt="RGF Digital Farm Panorama"
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover"
                  />
                  <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-b from-[#fef9c3] to-[#fde047] border border-[#f59e0b] text-[#78350f] text-[9px] font-black shadow-sm">
                    EST. MALAYSIA
                  </span>
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 rounded-xl bg-white/92 backdrop-blur-xs border border-[#86efac] px-3 py-2 shadow-sm">
                    <p className="text-[13px] font-black text-[#065f46] leading-snug">
                      Healthy Goat • Fresh Milk • Prosperous Farm
                    </p>
                    <p className="text-[10px] text-[#3f5949] font-semibold leading-snug">
                      Solar-powered automated dairy barns serving members nationwide
                    </p>
                  </div>
                </div>

                {/* 4 Colorful Milestone Tiles */}
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-gradient-to-b from-[#dcfce7] to-white border border-[#86efac] border-b-[3px] p-2.5">
                    <strong className="text-[14px] font-black text-[#14532d] block">24,500+</strong>
                    <span className="text-[10px] font-bold text-[#166534]">Verified Active Goats</span>
                  </div>
                  <div className="rounded-xl bg-gradient-to-b from-[#e0f2fe] to-white border border-[#7dd3fc] border-b-[3px] p-2.5">
                    <strong className="text-[14px] font-black text-[#0c4a6e] block">10+ Fleet</strong>
                    <span className="text-[10px] font-bold text-[#0369a1]">Chilled Milk Vans</span>
                  </div>
                  <div className="rounded-xl bg-gradient-to-b from-[#fef3c7] to-white border border-[#fcd34d] border-b-[3px] p-2.5">
                    <strong className="text-[14px] font-black text-[#78350f] block">365-Day</strong>
                    <span className="text-[10px] font-bold text-[#b45309]">Contract Stability</span>
                  </div>
                  <div className="rounded-xl bg-gradient-to-b from-[#ede9fe] to-white border border-[#c4b5fd] border-b-[3px] p-2.5">
                    <strong className="text-[14px] font-black text-[#4c1d95] block">24/7 Live</strong>
                    <span className="text-[10px] font-bold text-[#6d28d9]">Support &amp; Audits</span>
                  </div>
                </div>

                {/* Long Detailed Story Sections */}
                <div className="bg-white border border-[#cde0d1] rounded-2xl p-3.5 space-y-2.5 text-[11.5px] text-[#1f3d2b] leading-relaxed shadow-2xs">
                  <h4 className="text-[12.5px] font-black rgf-magic-emerald">
                    1. Our Heritage &amp; Modern Vision
                  </h4>
                  <p>
                    <strong>RGF · Royal Goat Farm</strong> was founded with one clear mission: to modernize sustainable goat agriculture in Malaysia while giving everyday digital partners direct access to transparent livestock income. By uniting pedigree farming expertise with solar-assisted climate barns and digital herd tracking, RGF ensures every animal receives clean pasture, balanced herbal silage, and regular veterinary oversight.
                  </p>
                  <h4 className="text-[12.5px] font-black rgf-magic-royal pt-1">
                    2. Pedigree Boer &amp; Saanen Dairy Excellence
                  </h4>
                  <p>
                    Across our licensed estates, we cultivate high-yield <strong>Saanen</strong> dairy goats alongside hardy <strong>Boer</strong> and <strong>Jamnapari</strong> breeding flocks. Our automated stainless milking bays keep milk chilled immediately from collection to cold-chain delivery vans, maintaining strict Grade-A freshness standards every morning and evening.
                  </p>
                  <h4 className="text-[12.5px] font-black rgf-magic-emerald pt-1">
                    3. Transparent Daily Tasks &amp; Career Ladder
                  </h4>
                  <p>
                    Members participate directly through daily <strong>Suapan</strong> feeding verification rounds, earning scheduled daily settlements from <strong>Intern</strong> starter trials all the way through <strong>R6 Imperial Dairy</strong> packages. Active community builders can also qualify for our 6-tier Moderator &amp; Partner career ladder, earning monthly leadership salaries alongside team referral commissions.
                  </p>
                </div>

                {/* Extra Bright Pastel Banner: Security & Verified Docs */}
                <div className="rounded-2xl bg-gradient-to-b from-white via-[#eef2ff] to-[#dcfce7] border border-[#818cf8] border-b-[3.5px] border-b-[#4f46e5] p-3 text-[#1e1b4b] flex items-center gap-2.5 shadow-2xs">
                  <span className="w-9 h-9 rounded-xl bg-[#e0e7ff] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#4338ca]" />
                  </span>
                  <p className="text-[10.5px] font-bold leading-snug">
                    Official Farm Operation Licence <strong>RGF-2030-001</strong> (Valid 2027–2030) &amp; Published Staff Payout Schedule <strong>RGF-FN-2027-001</strong>.
                  </p>
                </div>

                <div className="rounded-2xl overflow-hidden border border-[#cde0d1] bg-white p-2 space-y-2.5 shadow-2xs">
                  <img
                    src={LOGOS.staffScheduleNotice}
                    alt="RGF Jadual Pengeluaran Staf RS"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto rounded-xl object-contain"
                  />
                  <p className="text-[10px] font-bold text-[#14532d] text-center">
                    Jadual Pengeluaran Staf RS (RGF-FN-2027-001)
                  </p>
                  <img
                    src={LOGOS.farmLicenceCert}
                    alt="RGF Royal Goat Farm Operation Licence RGF-2030-001"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto rounded-xl object-contain"
                  />
                  <p className="text-[10px] font-bold text-[#14532d] text-center">
                    Official Farm Operation Licence · No. RGF-2030-001 (Valid 2027–2030)
                  </p>
                </div>
              </div>

              <div className="p-3.5 bg-white border-t border-[#e4ece6] shrink-0">
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-full bg-gradient-to-b from-white via-[#dcfce7] to-[#86efac] border border-[#4ade80] border-b-[3.5px] border-b-[#16a34a] text-[#065f46] font-black text-xs py-3 rounded-xl active:translate-y-[1px] transition shadow-2xs"
                >
                  Close Story &amp; Return
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Team & Referral Hub Modal (R1-R9 Commission Table + Personal QR + Link + 3-Level Breakdown) */}
        <TeamReferralModal
          isOpen={activeModal === 'referral'}
          onClose={() => setActiveModal(null)}
          siteConfig={siteConfig}
          userProfile={userProfile}
          managedUsers={managedUsers}
          tiers={tiers}
          transactions={transactions}
          showToast={showToast}
        />

        {/* Download Our App (Universal Cross-Device PWA Installer Modal) */}
        {downloadAppModal}

        {/* Help Center -> 24/7 Direct Admin Live Support Chat Modal */}
        {activeModal === 'help' && (
          <div className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-[390px] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
              {/* Live Support Header */}
              <div className="px-4 py-3.5 bg-[#14532d] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={LOGOS.darkGreenGold}
                      alt="RGF Live Support"
                      className="w-9 h-9 rounded-full object-cover border border-amber-300"
                    />
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#4ade80] border border-[#14532d] animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold leading-tight truncate">
                      RGF 24/7 Live Support
                    </h3>
                    <p className="text-[10.5px] text-emerald-100/90 truncate">
                      Admin Direct Chat · Online Now
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Compact Hotline & Email Strip */}
              <div className="px-3.5 py-2 bg-[#edf6ef] border-b border-[#cde0d1] flex items-center justify-between gap-2 text-[10.5px] text-[#14532d]">
                <span className="inline-flex items-center gap-1 font-bold truncate">
                  <PhoneCall className="w-3 h-3 shrink-0" />
                  {siteConfig.supportHotline}
                </span>
                <span className="font-semibold truncate max-w-[155px]">
                  {siteConfig.supportChannel}
                </span>
              </div>

              {/* Live Messages Feed (Filtered for current user) */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#f7f9f5] min-h-[260px]">
                {activeUserChatMessages.map((msg) => {
                  const isUserMsg = msg.sender === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUserMsg ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[9.5px] font-bold text-[#5c7264] mb-0.5 px-1">
                        {msg.senderName} · {msg.timestamp}
                      </span>
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                          isUserMsg
                            ? 'bg-[#16a34a] text-white rounded-br-xs'
                            : 'bg-white border border-[#cde0d1] text-[#132a1c] rounded-bl-xs'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Topic Starters + Chat Input */}
              <div className="p-3 bg-white border-t border-[#e4ece6] space-y-2">
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                  {['Deposit QR Help', 'Activate Plan', 'Withdrawal Status'].map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => handleUserSendSupportMessage(topic)}
                      className="px-2.5 py-1 rounded-lg bg-[#edf6ef] hover:bg-[#dcfce7] border border-[#cde0d1] text-[10.5px] font-bold text-[#14532d] whitespace-nowrap shrink-0 transition"
                    >
                      <MessageCircle className="w-3 h-3 inline mr-1" />
                      {topic}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!userChatInput.trim()) return;
                    handleUserSendSupportMessage(userChatInput);
                    setUserChatInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={userChatInput}
                    onChange={(e) => setUserChatInput(e.target.value)}
                    placeholder="Write message to Live Support Admin..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#cde0d1] bg-[#f7f9f5] text-xs font-semibold outline-none focus:border-[#16a34a]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] border-b-[3px] border-[#052e16] active:border-b active:translate-y-[1px] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Notifications Modal */}
        {activeModal === 'notifications' && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-[360px] rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#e4ece6] pb-3">
                <h3 className="text-sm font-extrabold text-[#132a1c]">RGF Notifications</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {closedDayStatus.isClosedNow && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setClosedDayModalOpen(true);
                    }}
                    className="w-full text-left bg-[#fef2f2] border border-[#fca5a5] hover:border-[#dc2626] rounded-xl p-3 transition flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-extrabold text-[#991b1b] uppercase text-[10.5px] tracking-wide">
                        Closed Day Notice · {closedDayStatus.dayName}
                      </p>
                      <p className="text-[#7f1d1d] mt-0.5 leading-snug">
                        {closedDayStatus.message}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#991b1b] shrink-0" />
                  </button>
                )}
                <button
                  onClick={() => {
                    setActiveModal(null);
                    setEntryNoticeStep(1);
                  }}
                  className="w-full text-left bg-[#fffbeb] border border-[#fde68a] hover:border-[#f59e0b] rounded-xl p-3 transition flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-[#92400e]">
                      {siteConfig.noticeTitle1} &amp; {siteConfig.noticeTitle2}
                    </p>
                    <p className="text-[#78350f] mt-0.5">Tap to view both official RGF notices (2 pages).</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#92400e] shrink-0" />
                </button>
                <div
                  className={`rounded-xl p-3 border ${
                    closedDayStatus.incomeBlocked
                      ? 'bg-[#fff7ed] border-[#fdba74]'
                      : 'bg-[#edf6ef] border-[#cfe3d3]'
                  }`}
                >
                  <p
                    className={`font-bold ${
                      closedDayStatus.incomeBlocked ? 'text-[#9a3412]' : 'text-[#14532d]'
                    }`}
                  >
                    {closedDayStatus.incomeBlocked
                      ? 'Daily Tasks & Income Paused (Closed Day)'
                      : 'Goat Feeding Window Active'}
                  </p>
                  <p
                    className={`mt-0.5 ${
                      closedDayStatus.incomeBlocked ? 'text-[#7c2d12]' : 'text-[#4b6355]'
                    }`}
                  >
                    {closedDayStatus.incomeBlocked
                      ? `No income is credited on ${closedDayStatus.dayName}. Tasks resume on ${closedDayStatus.nextOpenDayName} (MYT).`
                      : canProcessPlanWork
                      ? `Complete your ${maxFeedingRounds} Suapan feeding rounds before midnight.`
                      : 'Deposit and activate a plan to unlock Suapan feeding rounds.'}
                  </p>
                </div>
                <div className="bg-[#f7f9f5] border border-[#dce6de] rounded-xl p-3">
                  <p className="font-bold text-[#132a1c]">
                    {activePlan ? 'Fresh Milk Yield Settled' : 'Plan Activation Status'}
                  </p>
                  <p className="text-[#5c7264] mt-0.5">
                    {activePlan
                      ? `${activePlan.name} yield RM ${dailyReturnAmount.toFixed(2)} is ready in Working Hall.`
                      : 'No active plan yet. Deposit and select a tier on Ranch.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="w-full bg-[#14532d] text-white font-bold text-xs py-2.5 rounded-xl"
              >
                Mark All Read
              </button>
            </div>
          </div>
        )}

        {/* Plan Details & Smart Auto-Buy Modal */}
        {(activeModal === 'confirmInvest' || activeModal === 'planDetails') && selectedTier && (() => {
          const dailyIncome = Number((selectedTier.maxRounds * selectedTier.taskReward).toFixed(2));
          const isIntern = selectedTier.minAmount === 0;
          const autoCloseCredit = computeAutoCloseCreditForTier(selectedTier);
          const effectiveSpendable = Number((walletBalance + autoCloseCredit).toFixed(2));
          const hasEnoughBalance = effectiveSpendable >= selectedTier.minAmount;
          const shortfallAmount = Math.max(0, Number((selectedTier.minAmount - effectiveSpendable).toFixed(2)));
          const isActivePlan = activePlanId === selectedTier.id;
          return (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="bg-white w-full sm:max-w-[380px] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#e4ece6] pb-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {selectedTier.levelCode && (
                      <span className="px-2 py-0.5 rounded-md bg-[#14532d] text-white text-[11px] font-extrabold shrink-0">
                        {selectedTier.levelCode}
                      </span>
                    )}
                    <h3 className="text-sm font-extrabold text-[#132a1c] truncate">
                      Plan Details
                    </h3>
                  </div>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="w-8 h-8 rounded-full hover:bg-[#edf4ee] flex items-center justify-center text-[#5c7264]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-3 bg-[#f7f9f5] border border-[#dce6de] rounded-2xl p-3">
                  <img
                    src={selectedTier.logoSrc}
                    alt={selectedTier.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-[#cde0d1] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-extrabold text-[#132a1c] leading-tight">
                      {selectedTier.name}
                    </p>
                    <p className="text-[11px] text-[#5c7264] mt-0.5">{selectedTier.stockLabel}</p>
                  </div>
                </div>

                <div className="bg-[#f4faf5] border border-[#cde0d1] rounded-2xl p-3.5 space-y-2 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">Plan Price</span>
                    <strong className="text-[#14532d]">
                      {isIntern ? 'Free (Intern)' : `RM ${selectedTier.minAmount.toLocaleString()}`}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">Daily Order Quantity</span>
                    <strong className="text-[#132a1c]">{selectedTier.maxRounds} Tasks / Day</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">Unit Price (Per Task)</span>
                    <strong className="text-[#132a1c]">RM {selectedTier.taskReward.toFixed(2)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">Daily Income</span>
                    <strong className="text-[#15803d]">RM {dailyIncome.toLocaleString()} / day</strong>
                  </div>
                  {!isIntern && (
                    <>
                      <div className="flex justify-between">
                        <span className="text-[#5c7264]">30-Day Income</span>
                        <strong className="text-[#132a1c]">RM {(dailyIncome * 30).toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#5c7264]">365-Day Income</span>
                        <strong className="text-[#15803d]">RM {(dailyIncome * 365).toLocaleString()}</strong>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">{tr(lang, 'Plan Validity', 'Tempoh Sah Pelan')}</span>
                    <strong className={isIntern ? 'text-[#b45309]' : 'text-[#15803d]'}>
                      {isIntern
                        ? freeTaskUsed
                          ? tr(lang, 'One-Time Only (Already Used)', 'Sekali Sahaja (Sudah Diguna)')
                          : tr(lang, 'One-Time Only (Not Daily)', 'Sekali Sahaja (Bukan Harian)')
                        : tr(lang, `${getPlanValidityDays(selectedTier)} Days (1 Year)`, `${getPlanValidityDays(selectedTier)} Hari (1 Tahun)`)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5c7264]">{tr(lang, 'Valid Date', 'Tarikh Sah')}</span>
                    <strong className="text-[#132a1c]">
                      {isActivePlan && planActivatedAt && planExpiresAt
                        ? `${formatValidDate(planActivatedAt)} → ${formatValidDate(planExpiresAt)}`
                        : `${formatValidDate(Date.now())} → ${formatValidDate(
                            Date.now() + getPlanValidityDays(selectedTier) * 86400000
                          )}`}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-[#dce6de]">
                    <span className="text-[#5c7264]">Your Wallet Balance</span>
                    <strong className={hasEnoughBalance ? 'text-[#15803d]' : 'text-[#b45309]'}>
                      RM {walletBalance.toFixed(2)}
                    </strong>
                  </div>
                </div>

                {!isActivePlan &&
                  activePlan &&
                  activePlan.id !== selectedTier.id &&
                  (activePlan.minAmount > 0 || (activePlan.closeReturnBonus ?? 0) > 0) && (() => {
                    const oldDailyCap = Number((activePlan.maxRounds * activePlan.taskReward).toFixed(2));
                    const oldUnclaimed =
                      activePlan.minAmount > 0
                        ? Math.max(0, Number((oldDailyCap - todayTaskIncome).toFixed(2)))
                        : 0;
                    const estCloseReturn = computeOldPlanCloseReturn(activePlan, oldUnclaimed);
                    const isAutoReturn = siteConfig.planCloseAutoReturnEnabled !== false;
                    return (
                      <div className="bg-[#fffbeb] border border-[#fde68a] rounded-2xl p-3 space-y-1.5 text-[11.5px] tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#92400e]">
                            Old Plan Close &amp; Return Bonus
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] text-[10px] font-extrabold">
                            {isAutoReturn ? 'Auto-Return ON' : 'Admin Return'}
                          </span>
                        </div>
                        <div className="flex justify-between text-[#78350f]">
                          <span>Closing Current Plan</span>
                          <strong className="truncate max-w-[175px]">{activePlan.name}</strong>
                        </div>
                        <div className="flex justify-between text-[#15803d]">
                          <span>Old Plan Balance Return</span>
                          <strong>+RM {estCloseReturn.toFixed(2)}</strong>
                        </div>
                        <p className="text-[10.5px] text-[#78350f] leading-snug pt-0.5">
                          {isAutoReturn
                            ? `Activating ${selectedTier.name} will close ${activePlan.name} and auto-credit RM ${estCloseReturn.toFixed(2)} back to your Wallet immediately.`
                            : `Activating ${selectedTier.name} will close ${activePlan.name} and submit RM ${estCloseReturn.toFixed(2)} return bonus for Admin payout.`}
                        </p>
                      </div>
                    );
                  })()}

                {isActivePlan ? (
                  <button
                    onClick={() => {
                      setActiveModal(null);
                      navigateTo('tasks');
                    }}
                    className="w-full bg-[#14532d] hover:bg-[#166534] text-white font-extrabold text-xs py-3 rounded-xl shadow-sm transition"
                  >
                    Active Plan ✓ · Go to Daily Tasks
                  </button>
                ) : selectedTier.locked ? (
                  <div className="rounded-xl border border-[#cbd5e1] bg-[#f1f5f9] p-3 text-center space-y-1">
                    <div className="inline-flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#334155]">
                      <Lock className="w-4 h-4" />
                      <span>Locked · Coming Soon</span>
                    </div>
                    <p className="text-[11px] text-[#475569]">
                      This plan is locked for future release. Currently Free (1-day), R1, R2 &amp; R3 are open.
                    </p>
                  </div>
                ) : !hasEnoughBalance ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-center text-[#5c7264] font-semibold">
                      Add RM {shortfallAmount.toFixed(2)} to wallet to purchase this plan.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveModal(null)}
                        className="w-full bg-[#edf6ef] text-[#14532d] font-bold text-xs py-3 rounded-xl transition"
                      >
                        Close Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openDepositFlow(shortfallAmount || selectedTier.minAmount)}
                        className="w-full bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold text-xs py-3 rounded-xl shadow-sm transition"
                      >
                        Deposit RM {(shortfallAmount > 0 ? shortfallAmount : selectedTier.minAmount).toLocaleString()}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleConfirmInvestment}
                    disabled={isIntern && freeTaskUsed}
                    className={`w-full font-extrabold text-xs py-3 rounded-xl shadow-sm transition ${
                      isIntern && freeTaskUsed
                        ? 'bg-[#dce6de] text-[#4b6355] cursor-not-allowed'
                        : 'bg-[#16a34a] hover:bg-[#15803d] text-white'
                    }`}
                  >
                    {isIntern
                      ? freeTaskUsed
                        ? 'Free One-Time Task Already Used (Upgrade Plan)'
                        : 'Activate 1-Time Free Intern Task (Not Daily)'
                      : activePlan && activePlan.minAmount > 0 && activePlan.id !== selectedTier.id
                      ? `Close Old Plan & Activate Now (RM ${selectedTier.minAmount.toLocaleString()})`
                      : `Buy & Activate Now (RM ${selectedTier.minAmount.toLocaleString()})`}
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Entry Sequential 2-Page Announcement Notification Popups (Cross 1 by 1) */}
        {entryNoticeStep !== null && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              entryNoticeStep === 1
                ? 'RGF Official Schedule Notice (1 of 2)'
                : 'RGF Official Farm Licence Certificate (2 of 2)'
            }
            onClick={handleDismissNoticeStep}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-3.5"
          >
            <div
              key={entryNoticeStep}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[385px] rounded-2xl overflow-hidden bg-white shadow-2xl border-2 border-[#ca8a04]/80 animate-pop-in"
            >
              {/* Top-right interactive X close button (crosses page 1 -> shows page 2 -> closes) */}
              <button
                type="button"
                onClick={handleDismissNoticeStep}
                aria-label={entryNoticeStep === 1 ? 'Close notice 1 and view notice 2' : 'Close notice 2'}
                className="absolute top-1.5 right-1.5 z-20 w-10 h-10 min-w-[44px] min-h-[44px] -mt-1 -mr-1 rounded-full flex items-center justify-center group focus:outline-none"
              >
                <span className="w-8 h-8 rounded-full bg-white shadow-md border-2 border-[#16a34a] group-hover:bg-[#dcfce7] group-active:scale-90 flex items-center justify-center transition">
                  <X className="w-4 h-4 text-[#14532d] stroke-[3]" />
                </span>
              </button>

              {/* Sequential Notice Image */}
              <div className="bg-[#f8faf7]">
                <img
                  src={
                    entryNoticeStep === 1
                      ? LOGOS.staffScheduleNotice
                      : LOGOS.farmLicenceCert
                  }
                  alt={
                    entryNoticeStep === 1
                      ? siteConfig.noticeTitle1
                      : siteConfig.noticeTitle2
                  }
                  referrerPolicy="no-referrer"
                  className="w-full h-auto max-h-[70vh] object-contain block"
                />
              </div>

              {/* Footer showing step progress (1/2 -> 2/2) and dismiss/next button */}
              <div className="bg-[#14532d] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold text-[#fef08a] tabular-nums">
                    Notis {entryNoticeStep} / 2
                  </span>
                  <span className="text-[10.5px] text-white/85 truncate max-w-[180px]">
                    {entryNoticeStep === 1
                      ? siteConfig.noticeTitle1
                      : siteConfig.noticeTitle2}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDismissNoticeStep}
                  className="px-3 py-1.5 rounded-lg bg-white text-[#14532d] hover:bg-[#dcfce7] active:scale-95 text-[11px] font-extrabold transition inline-flex items-center gap-1"
                >
                  <span>{entryNoticeStep === 1 ? 'Tutup & Seterusnya' : 'Tutup (X)'}</span>
                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Guided Withdrawal Setup Modals (Video 1: Tips -> Fund Password -> Real-Name Auth -> Malaysian Bank Picker) */}
        {withdrawTipKind && (
          <WithdrawTipModal
            lang={lang}
            kind={withdrawTipKind}
            onCancel={() => setWithdrawTipKind(null)}
            onConfirm={() => {
              const kind = withdrawTipKind;
              setWithdrawTipKind(null);
              if (kind === 'no_fund_password') {
                setShowSetFundPassModal(true);
              } else {
                setProfileTab('binding');
                navigateTo('profile');
                if (!userProfile.realNameVerified) {
                  setShowRealNameModal(true);
                }
              }
            }}
          />
        )}

        {showSetFundPassModal && (
          <SetFundPasswordModal
            lang={lang}
            hasExisting={Boolean(userProfile.fundPassword)}
            onClose={() => setShowSetFundPassModal(false)}
            onSave={handleSaveFundPasswordDirect}
          />
        )}

        {showRealNameModal && (
          <RealNameAuthModal
            lang={lang}
            initialName={userProfile.realName || ''}
            onClose={() => setShowRealNameModal(false)}
            onSaveRealName={handleSaveRealName}
          />
        )}

        {showBankPicker && (
          <BankPickerModal
            lang={lang}
            selectedBankName={bindBankName}
            onSelect={(bank) => setBindBankName(bank.name)}
            onClose={() => setShowBankPicker(false)}
          />
        )}

        {/* English Closed Day Popup Notification Modal */}
        {(closedDayModalOpen || shouldAutoShowClosedDayModal) && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-[370px] rounded-3xl overflow-hidden shadow-2xl border-2 border-[#fca5a5] animate-pop-in">
              <div className="bg-[#991b1b] px-5 py-4 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-[#fef08a]" />
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#fef08a]">
                      Closed Day Notice
                    </p>
                    <h3 className="text-base font-extrabold leading-tight">
                      Today is a Closed Day ({closedDayStatus.dayName})
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDismissClosedDayNotice}
                  aria-label="Close notice"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5 text-center">
                <p className="text-xs font-semibold text-[#374151] leading-relaxed">
                  {closedDayStatus.message}
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
                  <div
                    className={`rounded-xl px-2.5 py-2 border ${
                      closedDayStatus.incomeBlocked
                        ? 'bg-[#fef2f2] border-[#fca5a5] text-[#991b1b]'
                        : 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]'
                    }`}
                  >
                    Income &amp; Tasks: {closedDayStatus.incomeBlocked ? 'PAUSED' : 'OPEN'}
                  </div>
                  <div
                    className={`rounded-xl px-2.5 py-2 border ${
                      closedDayStatus.withdrawBlocked
                        ? 'bg-[#fef2f2] border-[#fca5a5] text-[#991b1b]'
                        : 'bg-[#f0fdf4] border-[#86efac] text-[#15803d]'
                    }`}
                  >
                    Withdrawals: {closedDayStatus.withdrawBlocked ? 'OFF' : 'OPEN'}
                  </div>
                </div>
                <p className="text-[11px] font-bold text-[#9a3412] bg-[#fff7ed] border border-[#fed7aa] rounded-xl px-3 py-2">
                  Next Working Day: {closedDayStatus.nextOpenDayName} (Malaysia Time)
                </p>
                <button
                  type="button"
                  onClick={handleDismissClosedDayNotice}
                  className="w-full py-3 rounded-2xl bg-[#991b1b] hover:bg-[#7f1d1d] text-white text-xs font-extrabold transition"
                >
                  I Understand
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
