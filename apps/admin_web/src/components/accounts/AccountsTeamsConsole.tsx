'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, scrollPaginatedListToTop } from '../common/TablePaginationBar';
import {
  DEFAULT_AVATAR_FRAME_CATALOG,
  FRAME_RARITY_META,
  PrestigeAvatarFrame,
  resolveFrameFromCatalog,
  type AvatarFrameCatalogItem,
  type FrameSourceType,
} from '../common/PrestigeAvatarFrame';
import {
  adminFetchJson,
  getAdminSession,
  subscribeAdminSession,
  type AdminClearanceRole,
} from '../../lib/api-client';
import type { AdminTab } from '../layout/AdminShell';
import { playApprovalChime, playClickPulse, playUrgentAlertSiren } from '../../lib/tactical-sfx';
import { AccountConfirmModal } from './AccountConfirmModal';
import { AccountsBentoAnalytics } from './AccountsBentoAnalytics';
import { FrameVaultSection } from './FrameVaultSection';
import { StaffProvisionModal } from './StaffProvisionModal';
import {
  ADMIN_ROLE_MODULES,
  UUID_RE,
  buildOfflinePreviewData,
  calculateAgeFromDob,
  formatDobVi,
  getAgePolicyTier,
  getAgeTierDescription,
  mapApiAccountRow,
  mapApiTeamRow,
  mapDbSyncAccountRow,
  resolveAccountFrame,
  type AccountStatus,
  type AccountsSummaryStats,
  type AgePolicyTier,
  type ClearanceRole,
  type ComposedProfileDetail,
  type ConfirmActionRequest,
  type DataSourceMode,
  type DetailMiniTab,
  type ManagedAccount,
  type SubTabKey,
  type TeamsSummaryStats,
  type TournamentTeamRecord,
} from './accounts-types';

const VALID_SUBTABS: SubTabKey[] = ['players', 'operators', 'admins', 'teams', 'frames'];

interface AccountsTeamsConsoleProps {
  onOpenOperatorOnboarding?: () => void;
  onNavigateTab?: (tab: AdminTab, subTab?: string, focusId?: string) => void;
}

export function AccountsTeamsConsole({
  onOpenOperatorOnboarding,
  onNavigateTab,
}: AccountsTeamsConsoleProps = {}) {
  const [subTab, setSubTab] = useState<SubTabKey>('players');
  const [dataSource, setDataSource] = useState<DataSourceMode>('OFFLINE_MOCK');
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Accounts & Teams State
  const [liveAccounts, setLiveAccounts] = useState<ManagedAccount[]>([]);
  const [liveAccountsTotal, setLiveAccountsTotal] = useState<number>(0);
  const [dbSyncAllAccounts, setDbSyncAllAccounts] = useState<ManagedAccount[]>([]);
  const [offlineData] = useState(() => buildOfflinePreviewData());

  const [teams, setTeams] = useState<TournamentTeamRecord[]>([]);
  const [teamsTotal, setTeamsTotal] = useState<number>(0);
  const [tournamentOptions, setTournamentOptions] = useState<Array<{ id: string; code: string; name: string }>>([]);

  const [accountSummary, setAccountSummary] = useState<AccountsSummaryStats | null>(null);
  const [teamSummary, setTeamSummary] = useState<TeamsSummaryStats | null>(null);
  const [viewerIsSupremeApi, setViewerIsSupremeApi] = useState<boolean | null>(null);

  // Filters, Sorting & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | AgePolicyTier>('ALL');
  const [riskFilter, setRiskFilter] = useState<'ALL' | 'SMURF' | 'DEBT' | 'PENDING_KYC'>('ALL');
  const [tournamentFilter, setTournamentFilter] = useState<string>('ALL');
  const [teamStatusFilter, setTeamStatusFilter] = useState<'ALL' | 'FORMING' | 'READY' | 'LOCKED' | 'DISBANDED'>('ALL');
  const [sortBy, setSortBy] = useState<'username' | 'status' | 'email'>('username');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Expanded Row & Composed Profile Cache (100% real DB)
  const [drawerAccountId, setDrawerAccountId] = useState<string | null>(null);
  const [detailMiniTab, setDetailMiniTab] = useState<DetailMiniTab>('identity');
  const [profileCache, setProfileCache] = useState<Record<string, ComposedProfileDetail>>({});
  const [drawerTeamId, setDrawerTeamId] = useState<string | null>(null);

  // Action Inputs & Feedback
  const [actionNote, setActionNote] = useState('');
  const [newCaptainChoice, setNewCaptainChoice] = useState('');
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [viewerRole, setViewerRole] = useState<AdminClearanceRole>('SUPREME_MASTER');
  const [confirmRequest, setConfirmRequest] = useState<ConfirmActionRequest | null>(null);

  // Avatar Frames Catalog & Grant UI
  const [frameCatalog, setFrameCatalog] = useState<AvatarFrameCatalogItem[]>(DEFAULT_AVATAR_FRAME_CATALOG);
  const [frameGrantOpenForId, setFrameGrantOpenForId] = useState<string | null>(null);
  const [selectedGrantFrameKey, setSelectedGrantFrameKey] = useState<string>('TVP_TIER_10_MYTHIC_AOV_TEAM');
  const [grantSourceType, setGrantSourceType] = useState<FrameSourceType>('ADMIN_HONOR');
  const [grantDurationChoice, setGrantDurationChoice] = useState<'CATALOG_DEFAULT' | 'PERMANENT' | '30' | '90' | '365'>(
    'CATALOG_DEFAULT',
  );

  // Create Admin Staff Modal
  const [createAdminModalOpen, setCreateAdminModalOpen] = useState(false);
  const paginationBarRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone });
    setTimeout(() => setNotice(null), 5200);
  }, []);

  const navigateTab = useCallback(
    (tab: AdminTab, nextSub?: string, focusId?: string) => {
      if (onNavigateTab) {
        onNavigateTab(tab, nextSub, focusId);
      } else if (typeof window !== 'undefined') {
        const params = new URLSearchParams({ tab });
        if (nextSub) params.set('sub', nextSub);
        if (focusId) params.set('focus', focusId);
        window.location.href = `/?${params.toString()}`;
      }
    },
    [onNavigateTab],
  );

  // Session Role Subscription
  useEffect(() => {
    setViewerRole(getAdminSession().clearanceRole || 'SUPREME_MASTER');
    return subscribeAdminSession((next) => {
      setViewerRole(next.clearanceRole || 'SUPREME_MASTER');
      setRefreshTick((t) => t + 1);
    });
  }, []);

  const canModifyAdmins = viewerIsSupremeApi ?? viewerRole === 'SUPREME_MASTER';

  // Deep-Link Listener (?tab=accounts&sub=...&focus=...)
  useEffect(() => {
    const applyDeepLink = (subParam: string | null, focusParam: string | null) => {
      if (subParam && VALID_SUBTABS.includes(subParam as SubTabKey)) {
        setSubTab(subParam as SubTabKey);
      }
      if (focusParam) {
        setSearchQuery(focusParam);
        if (subParam === 'teams') {
          setDrawerTeamId(focusParam);
        } else {
          setDrawerAccountId(focusParam);
          setDetailMiniTab('identity');
        }
      }
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'accounts') {
        applyDeepLink(params.get('sub'), params.get('focus'));
      }
    }

    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'accounts') {
        applyDeepLink(params.get('sub'), params.get('focus'));
      }
    };

    const onCustomDeepLink = (ev: Event) => {
      const detail = (ev as CustomEvent<{ tab?: string; subTab?: string | null; focusId?: string | null }>).detail;
      if (detail?.tab === 'accounts') {
        applyDeepLink(detail.subTab ?? null, detail.focusId ?? null);
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('tvp:deeplink', onCustomDeepLink);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('tvp:deeplink', onCustomDeepLink);
    };
  }, []);

  // Reset to page 1 when filters/subTab change
  useEffect(() => {
    setPage(1);
  }, [subTab, searchQuery, statusFilter, ageFilter, riskFilter, tournamentFilter, teamStatusFilter, pageSize]);

  // Load Master Avatar Frame Catalog from Backend
  useEffect(() => {
    const SUPERSEDED_LEGACY_KEYS = new Set([
      'TVP_STANDARD_STEEL',
      'BRONZE_VANGUARD',
      'TITANIUM_AEGIS',
      'GENESIS_GOLD_CHAMPION',
      'TVP_CRIMSON_MYTHIC',
    ]);
    adminFetchJson<{ data?: { items?: AvatarFrameCatalogItem[] } }>('/admin/frames').then((res) => {
      if (res.ok && Array.isArray(res.data?.data?.items) && res.data.data.items.length > 0) {
        const defaultMap = new Map(DEFAULT_AVATAR_FRAME_CATALOG.map((d) => [d.frameKey, d]));
        const liveItems = res.data.data.items
          .filter((item) => !SUPERSEDED_LEGACY_KEYS.has(item.frameKey))
          .map((item) => {
            const fallback = defaultMap.get(item.frameKey);
            return {
              ...fallback,
              ...item,
              unlockCriteria:
                item.unlockCriteria && item.unlockCriteria.length > 0
                  ? item.unlockCriteria
                  : fallback?.unlockCriteria ?? [],
              operatorTier: item.operatorTier ?? fallback?.operatorTier,
              tierLevel: item.tierLevel ?? fallback?.tierLevel,
              gameScope: item.gameScope ?? fallback?.gameScope,
              modeScope: item.modeScope ?? fallback?.modeScope,
              materialLabel: item.materialLabel ?? fallback?.materialLabel,
            };
          });
        const liveKeys = new Set(liveItems.map((i) => i.frameKey));
        const merged = [
          ...liveItems,
          ...DEFAULT_AVATAR_FRAME_CATALOG.filter((d) => !liveKeys.has(d.frameKey)),
        ].sort((a, b) => a.sortOrder - b.sortOrder);
        setFrameCatalog(merged);
      }
    });
  }, [refreshTick]);

  // Primary Real-DB Data Sync (NestJS Live API -> Local DB Sync -> Clean Offline Preview)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadRealData() {
      setLoadingList(true);
      try {
        // 1. Try Production NestJS APIs first
        const cat =
          subTab === 'players'
            ? 'PLAYER'
            : subTab === 'operators'
              ? 'OPERATOR'
              : subTab === 'admins'
                ? 'STAFF'
                : 'ALL';

        const accQs = new URLSearchParams({
          page: String(subTab === 'teams' ? 1 : page),
          pageSize: String(subTab === 'teams' ? 10 : pageSize),
          category: cat,
          status: statusFilter,
          ageTier: subTab === 'players' ? ageFilter : 'ALL',
          risk: subTab === 'players' ? riskFilter : 'ALL',
          sort: sortBy,
          dir: sortDir,
          ...(subTab !== 'teams' && searchQuery.trim() ? { search: searchQuery.trim() } : {}),
        });

        const teamQs = new URLSearchParams({
          page: String(subTab === 'teams' ? page : 1),
          pageSize: String(subTab === 'teams' ? pageSize : 25),
          tournamentId: tournamentFilter,
          status: teamStatusFilter,
          ...(subTab === 'teams' && searchQuery.trim() ? { search: searchQuery.trim() } : {}),
        });

        const [accRes, teamRes] = await Promise.all([
          adminFetchJson<{
            data?: {
              items?: Array<Record<string, unknown>>;
              total?: number;
              viewerIsSupremeMaster?: boolean;
              summary?: AccountsSummaryStats;
            };
          }>(`/admin/accounts?${accQs.toString()}`),
          adminFetchJson<{
            data?: {
              items?: Array<Record<string, unknown>>;
              total?: number;
              tournaments?: Array<{ id: string; code: string; name: string }>;
              summary?: TeamsSummaryStats;
            };
          }>(`/admin/teams?${teamQs.toString()}`),
        ]);

        if (!active) return;

        if (accRes.ok && Array.isArray(accRes.data?.data?.items)) {
          setDataSource('LIVE_API');
          setLiveAccounts(accRes.data.data.items.map(mapApiAccountRow));
          setLiveAccountsTotal(Number(accRes.data.data.total ?? accRes.data.data.items.length));
          if (accRes.data.data.summary) setAccountSummary(accRes.data.data.summary);
          if (typeof accRes.data.data.viewerIsSupremeMaster === 'boolean') {
            setViewerIsSupremeApi(accRes.data.data.viewerIsSupremeMaster);
          }

          if (teamRes.ok && Array.isArray(teamRes.data?.data?.items)) {
            setTeams(teamRes.data.data.items.map(mapApiTeamRow));
            setTeamsTotal(Number(teamRes.data.data.total ?? teamRes.data.data.items.length));
            if (Array.isArray(teamRes.data.data.tournaments)) setTournamentOptions(teamRes.data.data.tournaments);
            if (teamRes.data.data.summary) setTeamSummary(teamRes.data.data.summary);
          }
          return;
        }

        // 2. Fallback to Local Dev PostgreSQL Sync (/api/db-sync?section=accounts)
        const syncResp = await fetch('/api/db-sync?section=accounts', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!active) return;

        if (syncResp.ok) {
          const json = await syncResp.json();
          if (json?.dbConnected && json?.data?.accounts) {
            const rawItems: Array<Record<string, unknown>> = Array.isArray(json.data.accounts.items)
              ? json.data.accounts.items
              : [];
            const rawTeams: Array<Record<string, unknown>> = Array.isArray(json.data.accounts.teams)
              ? json.data.accounts.teams
              : [];

            const mappedAccounts = rawItems.map(mapDbSyncAccountRow);
            const mappedTeams = rawTeams.map(mapApiTeamRow);

            setDataSource('LIVE_DB_SYNC');
            setDbSyncAllAccounts(mappedAccounts);
            setTeams(mappedTeams);
            setTeamsTotal(mappedTeams.length);

            const tMap = new Map<string, { id: string; code: string; name: string }>();
            for (const tm of mappedTeams) {
              if (!tMap.has(tm.tournamentId)) {
                tMap.set(tm.tournamentId, { id: tm.tournamentId, code: tm.tournamentCode, name: tm.tournamentName });
              }
            }
            setTournamentOptions([...tMap.values()]);
            setAccountSummary(computeSummaryFromList(mappedAccounts));
            setTeamSummary(computeTeamSummary(mappedTeams));
            return;
          }
        }

        // 3. Offline Design Mock Mode (strictly when both API and DB are offline)
        setDataSource('OFFLINE_MOCK');
        setTeams(offlineData.teams);
        setTeamsTotal(offlineData.teams.length);
        setTournamentOptions(
          offlineData.teams.map((t) => ({ id: t.tournamentId, code: t.tournamentCode, name: t.tournamentName })),
        );
        const allMock = [...offlineData.players, ...offlineData.operators, ...offlineData.admins];
        setAccountSummary(computeSummaryFromList(allMock));
        setTeamSummary(computeTeamSummary(offlineData.teams));
      } catch {
        if (!active) return;
        setDataSource('OFFLINE_MOCK');
        setTeams(offlineData.teams);
        setTeamsTotal(offlineData.teams.length);
        const allMock = [...offlineData.players, ...offlineData.operators, ...offlineData.admins];
        setAccountSummary(computeSummaryFromList(allMock));
        setTeamSummary(computeTeamSummary(offlineData.teams));
      } finally {
        if (active) setLoadingList(false);
      }
    }

    loadRealData();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    subTab,
    page,
    pageSize,
    statusFilter,
    ageFilter,
    riskFilter,
    tournamentFilter,
    teamStatusFilter,
    searchQuery,
    sortBy,
    sortDir,
    refreshTick,
    offlineData,
  ]);

  // Hydrate 100% Real PostgreSQL Composed Profile when expanding any UUID account
  useEffect(() => {
    if (!drawerAccountId || !UUID_RE.test(drawerAccountId)) return;
    let active = true;

    setProfileCache((prev) => ({
      ...prev,
      [drawerAccountId]: prev[drawerAccountId]
        ? { ...prev[drawerAccountId], loading: true }
        : {
            loadedFromDb: false,
            loading: true,
            lastIp: null,
            lastDevice: null,
            lastSeenAt: null,
            sharedIpAccounts: [],
            availableV: 0,
            heldV: 0,
            pendingWithdrawV: 0,
            penaltyDebtV: 0,
            lifetimePrizeV: 0,
            payoutBankDisplay: null,
            career: {
              tournamentsPlayed: 0,
              championships: 0,
              matchesPlayed: 0,
              matchesWon: 0,
              winRatePct: 0,
              maxWinStreak: 0,
              seasonPoints: 0,
            },
            rulesAccepted: [],
            moderationCases: [],
            grantedFrames: [],
            equippedTitle: null,
            legacyBadges: [],
            noShowCount: 0,
          },
    }));

    adminFetchJson<{ data?: any }>(`/admin/accounts/${encodeURIComponent(drawerAccountId)}/profile`).then((res) => {
      if (!active) return;
      if (!res.ok || !res.data?.data) {
        setProfileCache((prev) => ({
          ...prev,
          [drawerAccountId]: { ...(prev[drawerAccountId]!), loading: false },
        }));
        return;
      }
      const p = res.data.data;
      const detail: ComposedProfileDetail = {
        loadedFromDb: true,
        loading: false,
        lastIp: p.lastSessionIp ?? null,
        lastDevice: p.lastSessionDevice ?? null,
        lastSeenAt: p.lastSeenAt ?? null,
        sharedIpAccounts: Array.isArray(p.sharedIpAccounts) ? p.sharedIpAccounts : [],
        availableV: Number(p.wallet?.availableV ?? 0),
        heldV: Number(p.wallet?.heldV ?? 0),
        pendingWithdrawV: Number(p.wallet?.pendingWithdrawV ?? 0),
        penaltyDebtV: Number(p.wallet?.penaltyPrincipalV ?? 0),
        lifetimePrizeV: Number(p.wallet?.lifetimePrizeV ?? 0),
        payoutBankDisplay: p.wallet?.payoutAccount?.fullDisplay ?? null,
        career: {
          tournamentsPlayed: Number(p.career?.tournamentsPlayed ?? 0),
          championships: Number(p.career?.championships ?? 0),
          matchesPlayed: Number(p.career?.matchesPlayed ?? 0),
          matchesWon: Number(p.career?.matchesWon ?? 0),
          winRatePct: Number(p.career?.winRatePct ?? 0),
          maxWinStreak: Number(p.career?.maxWinStreak ?? 0),
          seasonPoints: Number(p.career?.seasonPoints ?? 0),
        },
        rulesAccepted: Array.isArray(p.rulesAccepted) ? p.rulesAccepted : [],
        moderationCases: Array.isArray(p.moderationCases) ? p.moderationCases : [],
        grantedFrames: Array.isArray(p.prestige?.grantedFrames) ? p.prestige.grantedFrames : [],
        equippedTitle: p.prestige?.title?.display_name ?? null,
        legacyBadges: Array.isArray(p.prestige?.legacyBadges)
          ? p.prestige.legacyBadges.map((b: any) => String(b.display_name || b.badge_key))
          : [],
        noShowCount: Number(p.noShowCount ?? 0),
      };
      setProfileCache((prev) => ({ ...prev, [drawerAccountId]: detail }));
    });

    return () => {
      active = false;
    };
  }, [drawerAccountId, refreshTick]);

  // Derived Visible Rows (Server-paginated in LIVE_API, Client-filtered in DB_SYNC / OFFLINE_MOCK)
  const localFilteredAccounts = useMemo(() => {
    if (dataSource === 'LIVE_API') return liveAccounts;
    const pool =
      dataSource === 'LIVE_DB_SYNC'
        ? dbSyncAllAccounts.filter((a) =>
            subTab === 'players'
              ? a.category === 'PLAYER'
              : subTab === 'operators'
                ? a.category === 'OPERATOR'
                : a.category === 'STAFF',
          )
        : subTab === 'players'
          ? offlineData.players
          : subTab === 'operators'
            ? offlineData.operators
            : offlineData.admins;

    const q = searchQuery.trim().toLowerCase();
    const filtered = pool.filter((acc) => {
      if (statusFilter !== 'ALL' && acc.status !== statusFilter) return false;
      if (subTab === 'players' && ageFilter !== 'ALL') {
        if (getAgePolicyTier(calculateAgeFromDob(acc.dateOfBirth)) !== ageFilter) return false;
      }
      if (riskFilter === 'SMURF' && !acc.linkedGames.some((g) => g.smurfFlag) && (acc.openModCases ?? 0) === 0) {
        return false;
      }
      if (riskFilter === 'DEBT' && acc.penaltyDebtV <= 0) return false;
      if (riskFilter === 'PENDING_KYC' && acc.kycVerified) return false;
      if (!q) return true;
      return (
        acc.username.toLowerCase().includes(q) ||
        acc.email.toLowerCase().includes(q) ||
        acc.code.toLowerCase().includes(q) ||
        acc.id.toLowerCase().includes(q) ||
        acc.linkedGames.some((g) => g.uid.toLowerCase().includes(q) || g.ign.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'status') cmp = a.status.localeCompare(b.status);
      else if (sortBy === 'email') cmp = a.email.localeCompare(b.email);
      else cmp = a.username.localeCompare(b.username);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    dataSource,
    liveAccounts,
    dbSyncAllAccounts,
    offlineData,
    subTab,
    searchQuery,
    statusFilter,
    ageFilter,
    riskFilter,
    sortBy,
    sortDir,
  ]);

  const localFilteredTeams = useMemo(() => {
    if (dataSource === 'LIVE_API') return teams;
    const q = searchQuery.trim().toLowerCase();
    return teams.filter((t) => {
      if (tournamentFilter !== 'ALL' && t.tournamentId !== tournamentFilter && t.tournamentCode !== tournamentFilter) {
        return false;
      }
      if (teamStatusFilter !== 'ALL' && t.status !== teamStatusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.tag.toLowerCase().includes(q) ||
        t.captainName.toLowerCase().includes(q) ||
        t.tournamentName.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [dataSource, teams, tournamentFilter, teamStatusFilter, searchQuery]);

  const totalItems =
    subTab === 'teams'
      ? dataSource === 'LIVE_API'
        ? teamsTotal
        : localFilteredTeams.length
      : dataSource === 'LIVE_API'
        ? liveAccountsTotal
        : localFilteredAccounts.length;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedAccounts =
    dataSource === 'LIVE_API'
      ? liveAccounts
      : localFilteredAccounts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const pagedTeams =
    dataSource === 'LIVE_API'
      ? teams
      : localFilteredTeams.slice((safePage - 1) * pageSize, safePage * pageSize);

  const goToAccountsPage = (nextPage: number) => {
    setPage(nextPage);
    setDrawerAccountId(null);
    setDrawerTeamId(null);
    scrollPaginatedListToTop(paginationBarRef.current);
  };

  // Strict Backend-Verified Mutations (ZERO fake RAM approvals when API rejects!)
  const executeAccountStatusChange = async (
    account: ManagedAccount,
    nextStatus: AccountStatus,
    reasonText: string,
    verifyEmail?: boolean,
  ) => {
    if (account.category === 'STAFF' && !canModifyAdmins) {
      showToast('🔒 Chỉ SUPREME_MASTER mới có quyền thay đổi trạng thái Quản trị viên nội bộ.', 'error');
      return;
    }

    const res = await adminFetchJson<{ data?: { revokedSessions?: number } }>(
      `/admin/accounts/${encodeURIComponent(account.id)}/status`,
      {
        method: 'POST',
        body: {
          status: nextStatus,
          verifyEmail: Boolean(verifyEmail),
          reason: reasonText || `Admin cập nhật trạng thái ${account.username} → ${nextStatus}`,
        },
      },
    );

    if (!res.ok) {
      const msg = res.error || `Backend từ chối (HTTP ${res.status || 'OFFLINE'}). Dữ liệu chưa được thay đổi.`;
      showToast(`⛔ ${msg}`, 'error');
      throw new Error(msg);
    }

    if (nextStatus === 'BANNED' || nextStatus === 'SUSPENDED') {
      playUrgentAlertSiren('L2_DISPUTE');
    } else {
      playApprovalChime();
    }

    const revoked = res.data?.data?.revokedSessions ?? 0;
    setActionNote('');
    setRefreshTick((t) => t + 1);
    showToast(
      `✓ [LIVE API] Đã chuyển [${account.code}] ${account.username} → ${nextStatus}${revoked > 0 ? ` & đăng xuất cưỡng chế ${revoked} phiên` : ''}.`,
    );
  };

  const requestAccountStatusChange = (account: ManagedAccount, nextStatus: AccountStatus, verifyEmail?: boolean) => {
    if (nextStatus === 'SUSPENDED' || nextStatus === 'BANNED') {
      setConfirmRequest({
        title: nextStatus === 'BANNED' ? 'Khóa Vĩnh Viễn Tài Khoản (BAN)' : 'Đình Chỉ Tạm Thời Tài Khoản',
        severity: 'danger',
        targetLabel: `[${account.code}] ${account.username} (${account.email})`,
        impactBullets: [
          nextStatus === 'BANNED'
            ? 'Tài khoản bị chặn vĩnh viễn khỏi mọi giải đấu, ví và đăng nhập.'
            : 'Tài khoản bị tạm khóa đăng nhập và không thể tham gia giải đấu.',
          'Hệ thống sẽ tự động thu hồi toàn bộ phiên đăng nhập đang hoạt động ngay lập tức.',
          'Hành động và lý do sẽ được lưu bất biến vào Nhật ký kiểm toán.',
        ],
        requireReason: true,
        defaultReason: actionNote.trim(),
        confirmLabel: nextStatus === 'BANNED' ? '🔒 Xác Nhận Khóa Vĩnh Viễn' : '⛔ Xác Nhận Đình Chỉ',
        onConfirm: async (reason) => executeAccountStatusChange(account, nextStatus, reason, verifyEmail),
      });
      return;
    }

    void executeAccountStatusChange(account, nextStatus, actionNote.trim(), verifyEmail).catch(() => undefined);
  };

  const handleUpdateRole = async (account: ManagedAccount, nextRole: ClearanceRole) => {
    if (!canModifyAdmins) {
      showToast('🔒 Chỉ SUPREME_MASTER mới được phép phân quyền RBAC.', 'error');
      return;
    }
    const res = await adminFetchJson(`/admin/accounts/${encodeURIComponent(account.id)}/roles`, {
      method: 'POST',
      body: {
        role: nextRole,
        reason: actionNote.trim() || `Cập nhật vai trò RBAC → ${nextRole}`,
      },
    });
    if (!res.ok) {
      showToast(`⛔ Backend từ chối phân quyền (HTTP ${res.status || 'OFFLINE'}): ${res.error || 'Thiếu quyền Tier-0.'}`, 'error');
      return;
    }
    playApprovalChime();
    setRefreshTick((t) => t + 1);
    showToast(`🛡️ [LIVE API] Đã cập nhật vai trò [${nextRole}] cho ${account.username}!`);
  };

  const requestOffboardStaff = (account: ManagedAccount) => {
    if (!canModifyAdmins) {
      showToast('🔒 Chỉ SUPREME_MASTER mới được quyền Offboarding nhân sự.', 'error');
      return;
    }
    setConfirmRequest({
      title: 'Thu Hồi Quyền & Khóa Nhân Sự (Offboarding)',
      severity: 'danger',
      targetLabel: `[${account.code}] ${account.username} • ${account.role}`,
      impactBullets: [
        'Khóa trạng thái tài khoản sang SUSPENDED và chặn đăng nhập ngay lập tức.',
        'Thu hồi toàn bộ quyền RBAC (identity.local_staff) và hủy mọi phiên MFA.',
        'Tự động gỡ Khung Hoàng Đế Quản Trị khỏi hồ sơ.',
      ],
      requireReason: true,
      defaultReason: actionNote.trim() || `Offboarding nhân sự nội bộ (${account.code})`,
      confirmLabel: '🔒 Xác Nhận Offboarding',
      onConfirm: async (reason) => {
        const statusRes = await adminFetchJson(`/admin/accounts/${encodeURIComponent(account.id)}/status`, {
          method: 'POST',
          body: { status: 'SUSPENDED', reason },
        });
        if (!statusRes.ok) {
          const msg = statusRes.error || `Không thể khóa nhân sự (HTTP ${statusRes.status}).`;
          showToast(`⛔ ${msg}`, 'error');
          throw new Error(msg);
        }
        const roleRes = await adminFetchJson(`/admin/accounts/${encodeURIComponent(account.id)}/roles`, {
          method: 'POST',
          body: { role: 'PLAYER', reason },
        });
        if (!roleRes.ok) {
          const msg = roleRes.error || `Không thể thu hồi quyền RBAC (HTTP ${roleRes.status}).`;
          showToast(`⛔ ${msg}`, 'error');
          throw new Error(msg);
        }
        await adminFetchJson('/admin/frames/revoke', {
          method: 'POST',
          body: { userId: account.id, frameKey: 'TVP_SOVEREIGN_SEAL', reason },
        });
        playUrgentAlertSiren('L2_DISPUTE');
        setActionNote('');
        setRefreshTick((t) => t + 1);
        showToast(`🔒 [LIVE API] Đã hoàn tất Offboarding cho ${account.username} (${account.code}).`);
      },
    });
  };

  const handleRevokeSessions = async (account: ManagedAccount) => {
    if (account.category === 'STAFF' && !canModifyAdmins) {
      showToast('🔒 Chỉ SUPREME_MASTER mới được Force Logout Quản trị viên khác.', 'error');
      return;
    }
    playClickPulse();
    const res = await adminFetchJson<{ data?: { revokedCount?: number } }>(
      `/admin/accounts/${encodeURIComponent(account.id)}/revoke-sessions`,
      {
        method: 'POST',
        body: { reason: actionNote.trim() || 'Admin forced session revocation' },
      },
    );
    if (!res.ok) {
      showToast(`⛔ Không thể thu hồi phiên (HTTP ${res.status || 'OFFLINE'}): ${res.error || 'Lỗi Backend'}`, 'error');
      return;
    }
    setRefreshTick((t) => t + 1);
    showToast(`🚪 [LIVE API] Đã thu hồi ${res.data?.data?.revokedCount ?? 0} phiên đăng nhập của ${account.username}.`);
  };

  const handleToggleUgc = async (account: ManagedAccount) => {
    const nextUgc = account.ugcStatus === 'HIDDEN' ? 'APPROVED' : 'HIDDEN';
    const res = await adminFetchJson(`/admin/accounts/${encodeURIComponent(account.id)}/ugc-status`, {
      method: 'POST',
      body: {
        ugcStatus: nextUgc,
        reason: actionNote.trim() || `Admin UGC moderation → ${nextUgc}`,
      },
    });
    if (!res.ok) {
      showToast(`⛔ Không thể cập nhật trạng thái Avatar/Tiểu sử: ${res.error || `HTTP ${res.status}`}`, 'error');
      return;
    }
    playClickPulse();
    setRefreshTick((t) => t + 1);
    showToast(
      nextUgc === 'HIDDEN'
        ? `🚫 [LIVE API] Đã ẩn Avatar & Tiểu sử vi phạm của ${account.username}.`
        : `✓ [LIVE API] Đã khôi phục hiển thị Avatar & Tiểu sử của ${account.username}.`,
    );
  };

  const handleGrantFrame = async (acc: ManagedAccount, frameKey: string) => {
    const targetFrame = resolveFrameFromCatalog(frameKey, frameCatalog);
    if (!targetFrame) return;
    const durationDaysNum =
      grantDurationChoice === '30' || grantDurationChoice === '90' || grantDurationChoice === '365'
        ? Number(grantDurationChoice)
        : null;

    const res = await adminFetchJson('/admin/frames/grant', {
      method: 'POST',
      body: {
        userId: acc.id,
        frameKey: targetFrame.frameKey,
        grantSource: grantSourceType,
        durationDays: durationDaysNum,
        useCatalogDuration: grantDurationChoice === 'CATALOG_DEFAULT',
        validUntil: grantDurationChoice === 'PERMANENT' ? null : undefined,
        equipNow: true,
        reason: actionNote.trim() || `Admin vinh danh & trao ${targetFrame.displayName}`,
      },
    });
    if (!res.ok) {
      showToast(`⛔ Không thể trao khung (HTTP ${res.status || 'OFFLINE'}): ${res.error || 'Lỗi Backend'}`, 'error');
      return;
    }
    playApprovalChime();
    setFrameGrantOpenForId(null);
    setRefreshTick((t) => t + 1);
    showToast(`👑 [LIVE API] Đã trao & trang bị "${targetFrame.displayName}" cho ${acc.username}!`);
  };

  const handleRevokeFrame = async (acc: ManagedAccount, currentFrameKey: string | null) => {
    if (!currentFrameKey) {
      showToast('Tài khoản hiện không trang bị khung nào.', 'error');
      return;
    }
    const res = await adminFetchJson('/admin/frames/revoke', {
      method: 'POST',
      body: {
        userId: acc.id,
        frameKey: currentFrameKey,
        reason: actionNote.trim() || 'Admin gỡ khung vinh danh về trạng thái mặc định',
      },
    });
    if (!res.ok) {
      showToast(`⛔ Không thể gỡ khung: ${res.error || `HTTP ${res.status}`}`, 'error');
      return;
    }
    playUrgentAlertSiren('L2_DISPUTE');
    setFrameGrantOpenForId(null);
    setRefreshTick((t) => t + 1);
    showToast(`↩ [LIVE API] Đã gỡ khung khỏi ${acc.username}.`);
  };

  const executeTeamStatusChange = async (
    team: TournamentTeamRecord,
    nextStatus: 'READY' | 'LOCKED' | 'DISBANDED',
    reasonText: string,
  ) => {
    const apiStatus = nextStatus === 'READY' ? 'ACTIVE' : nextStatus;
    const res = await adminFetchJson(`/admin/teams/${encodeURIComponent(team.id)}/status`, {
      method: 'POST',
      body: { status: apiStatus, reason: reasonText || `Team ${team.tag} → ${nextStatus}` },
    });
    if (!res.ok) {
      const msg = res.error || `Backend từ chối đổi trạng thái đội (HTTP ${res.status || 'OFFLINE'}).`;
      showToast(`⛔ ${msg}`, 'error');
      throw new Error(msg);
    }
    playApprovalChime();
    setActionNote('');
    setRefreshTick((t) => t + 1);
    showToast(`⚔️ [LIVE API] Đã chuyển trạng thái đội [${team.tag}] ${team.name} → ${nextStatus}!`);
  };

  const requestTeamStatusChange = (team: TournamentTeamRecord, nextStatus: 'READY' | 'LOCKED' | 'DISBANDED') => {
    if (nextStatus === 'DISBANDED') {
      setConfirmRequest({
        title: 'Giải Tán Đội Thi Đấu (CANCELLED)',
        severity: 'danger',
        targetLabel: `[${team.tag}] ${team.name} — ${team.tournamentName}`,
        impactBullets: [
          team.heldV > 0
            ? `⚠️ ĐỘI ĐANG CÓ ${team.heldCount} KHOẢN KÝ QUỸ (${team.heldV.toLocaleString()} V) ĐANG GIỮ TRONG ESCROW — cần đối soát giải phóng/hoàn cọc ở mục Tài chính sau khi giải tán!`
            : 'Đội hiện không có khoản ký quỹ HELD đang khóa.',
          'Đội sẽ bị loại khỏi danh sách ghép giải hiện tại.',
          'Quyết định và lý do sẽ được lưu vào Nhật ký kiểm toán.',
        ],
        requireReason: true,
        defaultReason: actionNote.trim(),
        confirmLabel: '🗑️ Xác Nhận Giải Tán Đội',
        onConfirm: async (reason) => executeTeamStatusChange(team, nextStatus, reason),
      });
      return;
    }
    void executeTeamStatusChange(team, nextStatus, actionNote.trim()).catch(() => undefined);
  };

  const handleReassignCaptain = async (team: TournamentTeamRecord) => {
    const member = team.members.find((m) => m.id === newCaptainChoice);
    if (!member) {
      showToast('⚠️ Vui lòng chọn thành viên nhận quyền Đội trưởng thay thế!', 'error');
      return;
    }
    const res = await adminFetchJson(`/admin/teams/${encodeURIComponent(team.id)}/captain`, {
      method: 'POST',
      body: { newCaptain: member.id, reason: actionNote.trim() || `Chuyển Đội trưởng → ${member.name}` },
    });
    if (!res.ok) {
      showToast(`⛔ Không thể chuyển Đội trưởng: ${res.error || `HTTP ${res.status}`}`, 'error');
      return;
    }
    playApprovalChime();
    setNewCaptainChoice('');
    setRefreshTick((t) => t + 1);
    showToast(`👑 [LIVE API] Đã chuyển quyền Đội trưởng [${team.tag}] sang ${member.name}!`);
  };

  const toggleSort = (col: typeof sortBy) => {
    playClickPulse();
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const renderStatusPill = (status: string) => {
    const tone =
      status === 'ACTIVE' || status === 'READY'
        ? '#00e676'
        : status === 'RESTRICTED' || status === 'FORMING'
          ? '#ffc300'
          : '#ff2a5f';
    return (
      <span
        className="font-mono"
        style={{
          fontSize: '10.5px',
          fontWeight: 800,
          color: tone,
          padding: '2px 8px',
          borderRadius: '999px',
          border: `1px solid ${tone}66`,
          background: `${tone}18`,
          whiteSpace: 'nowrap',
        }}
      >
        {status}
      </span>
    );
  };

  const summary = accountSummary ?? computeSummaryFromList([]);
  const tSummary = teamSummary ?? computeTeamSummary(teams);

  const sourceBadge =
    dataSource === 'LIVE_API'
      ? { label: 'LIVE API • POSTGRESQL', color: '#00e676' }
      : dataSource === 'LIVE_DB_SYNC'
        ? { label: 'LOCAL DB SYNC (READ)', color: '#00e5ff' }
        : { label: 'OFFLINE PREVIEW', color: '#ffc300' };

  return (
    <div className="accounts-teams-console">
      {notice && (
        <div className={`toast-notification ${notice.tone === 'error' ? 'error' : 'success'}`}>
          <span>{notice.text}</span>
        </div>
      )}

      {/* 3-CARD COMPACT BENTO ANALYTICS (5 - 4 - 3) */}
      <AccountsBentoAnalytics
        summary={summary}
        teamSummary={tSummary}
        onQuickFilter={(opts) => {
          if (opts.subTab) setSubTab(opts.subTab);
          if (opts.status !== undefined) setStatusFilter(opts.status);
          if (opts.age !== undefined) setAgeFilter(opts.age);
          if (opts.risk !== undefined) setRiskFilter(opts.risk);
          setDrawerAccountId(null);
          setDrawerTeamId(null);
        }}
      />

      {/* 5 SUB-TABS + DATA SOURCE INDICATOR */}
      <div
        className="sub-tab-bar"
        style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`sub-tab-btn ${subTab === 'players' ? 'active' : ''}`}
            onClick={() => {
              playClickPulse();
              setSubTab('players');
              setDrawerAccountId(null);
              setDrawerTeamId(null);
            }}
          >
            <span className="tab-icon">🎮</span>
            <span>Người Chơi</span>
            <span className="badge-pill count-primary">{summary.totalPlayers.toLocaleString()}</span>
          </button>

          <button
            type="button"
            className={`sub-tab-btn ${subTab === 'operators' ? 'active' : ''}`}
            onClick={() => {
              playClickPulse();
              setSubTab('operators');
              setDrawerAccountId(null);
              setDrawerTeamId(null);
            }}
          >
            <span className="tab-icon">🎖️</span>
            <span>Trọng Tài</span>
            <span className="badge-pill count-warning">{summary.totalOperators}</span>
          </button>

          <button
            type="button"
            className={`sub-tab-btn ${subTab === 'admins' ? 'active' : ''}`}
            onClick={() => {
              playClickPulse();
              setSubTab('admins');
              setDrawerAccountId(null);
              setDrawerTeamId(null);
            }}
          >
            <span className="tab-icon">🛡️</span>
            <span>Quản Trị RBAC</span>
            <span className="badge-pill count-danger">{summary.totalStaff}</span>
          </button>

          <button
            type="button"
            className={`sub-tab-btn ${subTab === 'teams' ? 'active' : ''}`}
            onClick={() => {
              playClickPulse();
              setSubTab('teams');
              setDrawerAccountId(null);
              setDrawerTeamId(null);
            }}
          >
            <span className="tab-icon">⚔️</span>
            <span>Đội Tham Dự Giải</span>
            <span className="badge-pill count-success">{tSummary.totalTeams}</span>
          </button>

          <button
            type="button"
            className={`sub-tab-btn ${subTab === 'frames' ? 'active' : ''}`}
            onClick={() => {
              playClickPulse();
              setSubTab('frames');
              setDrawerAccountId(null);
              setDrawerTeamId(null);
            }}
          >
            <span className="tab-icon">👑</span>
            <span>Kho Khung Vinh Danh</span>
            <span className="badge-pill count-primary">{frameCatalog.length}</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            className="font-mono"
            style={{
              fontSize: '10px',
              fontWeight: 800,
              padding: '3px 9px',
              borderRadius: '999px',
              color: sourceBadge.color,
              background: `${sourceBadge.color}16`,
              border: `1px solid ${sourceBadge.color}44`,
            }}
          >
            ● {sourceBadge.label}
          </span>
          <button
            type="button"
            className="btn-secondary-sm"
            style={{ padding: '4px 10px', fontSize: '11px' }}
            onClick={() => {
              playClickPulse();
              setRefreshTick((t) => t + 1);
            }}
          >
            ↻ Làm mới
          </button>
        </div>
      </div>

      {/* CONTEXTUAL COMMAND BAR FOR OPERATORS / ADMINS / TEAMS */}
      {subTab === 'operators' && (
        <div
          className="bento-command-bar"
          style={{ marginBottom: '12px', borderColor: 'rgba(0, 230, 118, 0.28)', background: 'rgba(0, 230, 118, 0.05)' }}
        >
          <div className="bento-command-left">
            <span className="bento-eyebrow-dot" style={{ background: '#00e676', boxShadow: '0 0 8px #00e676' }} />
            <h3 className="bento-command-title" style={{ fontSize: '13.5px' }}>
              ⚖️ Danh Sách Trọng Tài Điều Phối Giải
            </h3>
            <span className="bento-count-chip">{summary.totalOperators} tài khoản</span>
            <HelpPopover
              title="Trọng Tài Điều Phối (Player → Operator)"
              summary="Trọng tài được xét duyệt từ Người chơi đủ điều kiện tuổi, xác thực và vượt qua sát hạch bộ môn. Mọi đơn đăng ký mới được duyệt tại phân hệ Trọng tài & Uy tín."
            />
          </div>
          <button
            type="button"
            className="btn-primary-sm"
            style={{
              background: 'linear-gradient(135deg, #059669, #00e676)',
              borderColor: 'rgba(0, 230, 118, 0.55)',
              color: '#03120b',
              fontWeight: 800,
              padding: '6px 13px',
              fontSize: '12px',
            }}
            onClick={() => {
              playClickPulse();
              if (onOpenOperatorOnboarding) onOpenOperatorOnboarding();
              else navigateTab('operators', 'applications');
            }}
          >
            📋 Mở Hàng Đợi Duyệt Đơn Trọng Tài →
          </button>
        </div>
      )}

      {subTab === 'admins' && (
        <div
          className="bento-command-bar"
          style={{ marginBottom: '12px', borderColor: 'rgba(255, 42, 95, 0.28)', background: 'rgba(255, 42, 95, 0.06)' }}
        >
          <div className="bento-command-left">
            <span className="bento-eyebrow-dot" />
            <h3 className="bento-command-title" style={{ fontSize: '13.5px' }}>
              🛡️ Nhân Sự Quản Trị Nội Bộ (RBAC & MFA Bắt Buộc)
            </h3>
            <span className="bento-count-chip">{summary.totalStaff} nhân sự</span>
            <HelpPopover
              title="Cấp & Thu Hồi Quyền Quản Trị Nội Bộ"
              summary="Chỉ SUPREME_MASTER (đủ toàn bộ quyền Tier-0) mới có quyền khởi tạo nhân sự, đổi vai trò RBAC hoặc Offboarding. Hệ thống tự động sinh khóa TOTP MFA mã hóa AES-256-GCM và chặn khóa tài khoản Master cuối cùng."
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="font-mono" style={{ fontSize: '11px', color: canModifyAdmins ? '#00e676' : '#ffc300' }}>
              {canModifyAdmins ? '✓ Quyền Tier-0 (SUPREME_MASTER)' : '🔒 Chế độ chỉ xem'}
            </span>
            {canModifyAdmins && (
              <button
                type="button"
                className="btn-primary-sm"
                style={{ padding: '7px 14px', fontSize: '12px' }}
                onClick={() => {
                  playClickPulse();
                  setCreateAdminModalOpen(true);
                }}
              >
                ➕ Tạo Tài Khoản Quản Trị
              </button>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 5: FRAME VAULT MANAGEMENT */}
      {subTab === 'frames' ? (
        <FrameVaultSection
          frameCatalog={frameCatalog}
          onCatalogUpdated={setFrameCatalog}
          onToast={showToast}
          onJumpToAccount={(userId) => {
            setSubTab('players');
            setSearchQuery(userId);
            setDrawerAccountId(userId);
            setDetailMiniTab('identity');
          }}
        />
      ) : (
        /* FULL-WIDTH OPERATIONAL DATA TABLE */
        <div className="panel-card" style={{ padding: '16px 18px' }} ref={paginationBarRef}>
          {/* Filter Toolbar */}
          <div className="enterprise-filter-bar">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                subTab === 'teams'
                  ? 'Tìm theo tên đội, đội trưởng, tên giải hoặc UUID...'
                  : 'Tìm theo tên, email, handle, UUID hoặc UID/IGN game...'
              }
              className="enterprise-search-input"
            />

            {subTab !== 'teams' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
                className="enterprise-filter-select"
              >
                <option value="ALL">Trạng thái: Tất cả</option>
                <option value="ACTIVE">Đang hoạt động (ACTIVE)</option>
                <option value="RESTRICTED">Bị hạn chế (RESTRICTED)</option>
                <option value="SUSPENDED">Đình chỉ (SUSPENDED)</option>
                <option value="BANNED">Khóa vĩnh viễn (BANNED)</option>
              </select>
            )}

            {subTab === 'players' && (
              <>
                <select
                  value={ageFilter}
                  onChange={(e) => setAgeFilter(e.target.value as 'ALL' | AgePolicyTier)}
                  className="enterprise-filter-select"
                >
                  <option value="ALL">Độ tuổi: Tất cả</option>
                  <option value="ADULT_18_PLUS">Từ 18 tuổi trở lên</option>
                  <option value="AGE_15_17">Từ 15 đến 17 tuổi</option>
                  <option value="UNDER_15">Dưới 15 tuổi (Danh dự)</option>
                </select>

                <select
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value as 'ALL' | 'SMURF' | 'DEBT' | 'PENDING_KYC')}
                  className="enterprise-filter-select"
                >
                  <option value="ALL">Cờ rủi ro: Tất cả</option>
                  <option value="SMURF">🚨 Đang có hồ sơ kiểm duyệt</option>
                  <option value="DEBT">💸 Đang nợ phạt No-Show</option>
                  <option value="PENDING_KYC">⏳ Chưa xác thực Email</option>
                </select>
              </>
            )}

            {subTab === 'teams' && (
              <>
                <select
                  value={tournamentFilter}
                  onChange={(e) => setTournamentFilter(e.target.value)}
                  className="enterprise-filter-select"
                >
                  <option value="ALL">Mọi giải đấu ({tournamentOptions.length})</option>
                  {tournamentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.code} — {opt.name}
                    </option>
                  ))}
                </select>
                <select
                  value={teamStatusFilter}
                  onChange={(e) => setTeamStatusFilter(e.target.value as typeof teamStatusFilter)}
                  className="enterprise-filter-select"
                >
                  <option value="ALL">Trạng thái đội: Tất cả</option>
                  <option value="FORMING">Đang gom đội (FORMING)</option>
                  <option value="READY">Sẵn sàng (READY)</option>
                  <option value="LOCKED">Đã khóa T-3h (LOCKED)</option>
                  <option value="DISBANDED">Đã hủy/Giải tán</option>
                </select>
              </>
            )}

            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#94a3b8' }}>
              {loadingList && <span className="font-mono" style={{ color: '#00e5ff' }}>Đang tải...</span>}
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="enterprise-filter-select"
                style={{ minWidth: '88px' }}
              >
                <option value={10}>10 / trang</option>
                <option value={25}>25 / trang</option>
                <option value={50}>50 / trang</option>
                <option value={100}>100 / trang</option>
              </select>
            </div>
          </div>

          {/* ACCOUNTS TABLE */}
          {subTab !== 'teams' ? (
            <div className="enterprise-table-scroll">
              <table className="enterprise-data-table">
                <thead>
                  <tr>
                    <th>MÃ TK</th>
                    <th onClick={() => toggleSort('username')} className="sortable-th">
                      TÀI KHOẢN / EMAIL {sortBy === 'username' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    <th onClick={() => toggleSort('status')} className="sortable-th">
                      TRẠNG THÁI {sortBy === 'status' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                    </th>
                    {subTab === 'players' && <th>TUỔI & XÁC THỰC</th>}
                    {subTab === 'players' && <th>UID GAME LIÊN KẾT</th>}
                    {subTab === 'players' && <th>VÍ V / NỢ PHẠT</th>}
                    {subTab === 'operators' && <th>HẠNG & CA TRỰC</th>}
                    {subTab === 'operators' && <th>XÁC THỰC / MFA</th>}
                    {subTab === 'admins' && <th>VAI TRÒ RBAC</th>}
                    {subTab === 'admins' && <th>PHẠM VI QUYỀN</th>}
                    <th>UY TÍN / PHIÊN</th>
                    <th style={{ textAlign: 'right' }}>THAO TÁC</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedAccounts.map((acc) => {
                    const hasFlag = acc.linkedGames.some((g) => g.smurfFlag) || (acc.openModCases ?? 0) > 0;
                    const isExpanded = drawerAccountId === acc.id;
                    const colCount = subTab === 'players' ? 8 : 7;
                    const frameItem = resolveAccountFrame(acc, frameCatalog);
                    const frameRarityMeta = frameItem ? FRAME_RARITY_META[frameItem.rarity] : null;
                    const ugcStatus = acc.ugcStatus ?? 'APPROVED';
                    const age = calculateAgeFromDob(acc.dateOfBirth);
                    const detail = profileCache[acc.id];
                    const initials =
                      acc.username
                        .replace(/[^a-zA-Z0-9\s_]/g, '')
                        .split(/[\s_]+/)
                        .filter(Boolean)
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase() || 'TV';

                    return (
                      <React.Fragment key={acc.id}>
                        <tr
                          className={isExpanded ? 'is-selected' : ''}
                          onClick={() => {
                            playClickPulse();
                            setDrawerAccountId((prev) => (prev === acc.id ? null : acc.id));
                            setDetailMiniTab('identity');
                          }}
                        >
                          <td className="font-mono" style={{ color: '#ff4d79', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {acc.code}
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <PrestigeAvatarFrame
                                initials={initials}
                                preset={frameItem ? frameItem.visualPreset : 'NONE'}
                                assetType={frameItem?.assetType}
                                assetUrl={frameItem?.assetUrl}
                                sealText={frameItem?.brandSealText}
                                tierLevel={frameItem?.tierLevel}
                                gameScope={frameItem?.gameScope}
                                modeScope={frameItem?.modeScope}
                                size="sm"
                                hiddenUgc={ugcStatus === 'HIDDEN'}
                                title={frameItem ? frameItem.displayName : 'Chưa trang bị khung'}
                              />
                              <div>
                                <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>{acc.username}</span>
                                  {acc.publicHandle && (
                                    <span style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 500 }}>
                                      {acc.publicHandle}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>{acc.email}</div>
                              </div>
                            </div>
                          </td>
                          <td>{renderStatusPill(acc.status)}</td>

                          {subTab === 'players' && (
                            <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                              <div style={{ fontWeight: 700, color: '#f8fafc' }}>
                                {age !== null ? `${age} tuổi` : 'Chưa khai báo'}
                              </div>
                              <div style={{ fontSize: '11px', color: acc.kycVerified ? '#00e676' : '#ffc300' }}>
                                {acc.kycVerified ? '✓ Email đã xác thực' : '⏳ Chưa xác thực Email'}
                              </div>
                            </td>
                          )}

                          {subTab === 'players' && (
                            <td className="font-mono" style={{ fontSize: '11.5px' }}>
                              {acc.linkedGames[0] ? (
                                <>
                                  <div>{acc.linkedGames[0].uid}</div>
                                  <div style={{ fontSize: '10.5px', color: hasFlag ? '#ff4d79' : '#94a3b8' }}>
                                    {hasFlag ? '🚨 Đang có cờ kiểm duyệt' : `${acc.linkedGames[0].game} (${acc.linkedGames.length})`}
                                  </div>
                                </>
                              ) : (
                                <span style={{ color: '#64748b' }}>Chưa liên kết</span>
                              )}
                            </td>
                          )}

                          {subTab === 'players' && (
                            <td className="font-mono" style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                              <div style={{ color: '#00e676', fontWeight: 700 }}>{acc.availableV.toLocaleString()} V</div>
                              {acc.penaltyDebtV > 0 && (
                                <div style={{ fontSize: '11px', color: '#ff4d79' }}>
                                  Nợ phạt: {acc.penaltyDebtV.toLocaleString()} V
                                </div>
                              )}
                            </td>
                          )}

                          {subTab === 'operators' && (
                            <td style={{ fontSize: '12px' }}>
                              <div className="font-mono" style={{ color: '#ffc300', fontWeight: 700 }}>
                                {acc.operatorTier || 'PROBATION'}
                              </div>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>{acc.activeShift || 'Sẵn sàng'}</div>
                            </td>
                          )}

                          {subTab === 'operators' && (
                            <td style={{ whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                              <div style={{ color: acc.kycVerified ? '#00e676' : '#ffc300' }}>
                                {acc.kycVerified ? '✓ Email xác thực' : '⏳ Chưa xác thực'}
                              </div>
                              <div style={{ color: acc.mfaEnabled ? '#e2e8f0' : '#94a3b8' }}>
                                {acc.mfaEnabled ? '🔐 MFA Bật' : 'MFA Tiêu chuẩn'}
                              </div>
                            </td>
                          )}

                          {subTab === 'admins' && (
                            <td className="font-mono" style={{ color: '#ffc300', fontWeight: 800, fontSize: '12px', whiteSpace: 'nowrap' }}>
                              {acc.role}
                            </td>
                          )}

                          {subTab === 'admins' && (
                            <td style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                              {(acc.rbacModules || []).join(' • ') || '—'}
                            </td>
                          )}

                          <td className="font-mono" style={{ whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                            <div style={{ color: acc.trustScore >= 80 ? '#00e676' : '#ff4d79', fontWeight: 700 }}>
                              {acc.trustScore.toFixed(1)}%
                            </div>
                            <div style={{ color: '#94a3b8', fontSize: '10.5px' }}>{acc.activeSessions} phiên</div>
                          </td>

                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className={isExpanded ? 'btn-primary-sm' : 'btn-secondary-sm'}
                              style={{ padding: '4px 10px', fontSize: '11.5px' }}
                              onClick={() => {
                                playClickPulse();
                                setDrawerAccountId((prev) => (prev === acc.id ? null : acc.id));
                                setDetailMiniTab('identity');
                              }}
                            >
                              {isExpanded ? 'Thu gọn ▲' : 'Xử lý ▾'}
                            </button>
                          </td>
                        </tr>

                        {/* INLINE EXPANDABLE REAL-DB PROFILE PANEL */}
                        {isExpanded && (
                          <tr className="enterprise-expand-row">
                            <td colSpan={colCount}>
                              <div className="enterprise-expand-panel">
                                {/* HERO HEADER */}
                                <div className="expand-profile-hero">
                                  <div className="expand-profile-identity">
                                    <PrestigeAvatarFrame
                                      initials={initials}
                                      preset={frameItem ? frameItem.visualPreset : 'NONE'}
                                      assetType={frameItem?.assetType}
                                      assetUrl={frameItem?.assetUrl}
                                      sealText={frameItem?.brandSealText}
                                      tierLevel={frameItem?.tierLevel}
                                      gameScope={frameItem?.gameScope}
                                      modeScope={frameItem?.modeScope}
                                      size="lg"
                                      hiddenUgc={ugcStatus === 'HIDDEN'}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <strong style={{ fontSize: '15.5px', color: '#f8fafc' }}>{acc.username}</strong>
                                        {acc.publicHandle && (
                                          <span className="font-mono" style={{ fontSize: '12px', color: '#ff4d79' }}>
                                            {acc.publicHandle}
                                          </span>
                                        )}
                                        {detail?.equippedTitle && (
                                          <span className="profile-title-chip">✦ {detail.equippedTitle}</span>
                                        )}
                                        {frameItem && frameRarityMeta ? (
                                          <span
                                            className="profile-frame-chip"
                                            style={{
                                              color: frameRarityMeta.color,
                                              background: frameRarityMeta.bg,
                                              borderColor: frameRarityMeta.border,
                                              fontWeight: 700,
                                            }}
                                          >
                                            {frameItem.displayName} • {frameRarityMeta.label}
                                          </span>
                                        ) : (
                                          <span className="profile-frame-chip" style={{ color: '#94a3b8', borderStyle: 'dashed' }}>
                                            Không trang bị khung
                                          </span>
                                        )}
                                      </div>

                                      <p style={{ margin: '5px 0 6px', fontSize: '12px', color: ugcStatus === 'HIDDEN' ? '#ff4d79' : '#cbd5e1' }}>
                                        {ugcStatus === 'HIDDEN'
                                          ? '🚫 Avatar & Tiểu sử đang bị Admin ẩn do vi phạm nội quy hiển thị.'
                                          : acc.bio
                                            ? `“${acc.bio}”`
                                            : 'Người dùng chưa thiết lập tiểu sử cá nhân.'}
                                      </p>

                                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                                        {(detail?.legacyBadges ?? []).map((b, i) => (
                                          <span key={i} className="profile-legacy-badge">
                                            🏅 {b}
                                          </span>
                                        ))}
                                        <button
                                          type="button"
                                          className="btn-secondary-sm"
                                          style={{ padding: '2px 9px', fontSize: '11px', borderColor: 'rgba(255,195,0,0.45)', color: '#ffc300' }}
                                          onClick={() => {
                                            playClickPulse();
                                            setSelectedGrantFrameKey(frameItem?.frameKey ?? frameCatalog[0]?.frameKey ?? '');
                                            setFrameGrantOpenForId((prev) => (prev === acc.id ? null : acc.id));
                                          }}
                                        >
                                          👑 {frameGrantOpenForId === acc.id ? 'Đóng chọn khung' : 'Trao / Đổi Khung'}
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-secondary-sm"
                                          style={{ padding: '2px 8px', fontSize: '11px' }}
                                          onClick={() => handleToggleUgc(acc)}
                                        >
                                          {ugcStatus === 'HIDDEN' ? '👁️ Khôi phục Avatar/Bio' : '🚫 Ẩn Avatar/Bio vi phạm'}
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* 4 Mini-Tabs */}
                                  <div className="expand-mini-tabs">
                                    {(
                                      [
                                        { id: 'identity', label: '🪪 Định danh & Phiên' },
                                        { id: 'career', label: '🏆 Game & Thành tích' },
                                        { id: 'wallet', label: '💳 Ví V & Công nợ' },
                                        { id: 'governance', label: '📜 Nội quy & Kỷ luật' },
                                      ] as const
                                    ).map((mt) => (
                                      <button
                                        key={mt.id}
                                        type="button"
                                        className={`expand-mini-tab ${detailMiniTab === mt.id ? 'active' : ''}`}
                                        onClick={() => {
                                          playClickPulse();
                                          setDetailMiniTab(mt.id);
                                        }}
                                      >
                                        {mt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* INLINE FRAME GRANT PANEL */}
                                {frameGrantOpenForId === acc.id && (
                                  <div className="frame-grant-panel">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#f8fafc' }}>
                                        👑 Chọn Khung Vinh Danh trao cho <strong>{acc.username}</strong>:
                                      </span>
                                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                        <select
                                          value={grantSourceType}
                                          onChange={(e) => setGrantSourceType(e.target.value as FrameSourceType)}
                                          className="enterprise-filter-select"
                                          style={{ height: '30px', fontSize: '11.5px' }}
                                        >
                                          <option value="ADMIN_HONOR">Nguồn: Admin Trao Danh Dự</option>
                                          <option value="VERIFIED_PARTNER">Nguồn: Vinh Danh Đối Tác / KOL</option>
                                          <option value="SEASON_RANK">Nguồn: BXH Mùa Giải</option>
                                          <option value="EVENT_REWARD">Nguồn: Phần Thưởng Sự Kiện</option>
                                          <option value="OPERATOR_OFFICIAL">Nguồn: Trọng Tài Chính Thức</option>
                                          <option value="STAFF_OFFICIAL">Nguồn: Ban Quản Trị</option>
                                        </select>
                                        <select
                                          value={grantDurationChoice}
                                          onChange={(e) => setGrantDurationChoice(e.target.value as typeof grantDurationChoice)}
                                          className="enterprise-filter-select"
                                          style={{ height: '30px', fontSize: '11.5px' }}
                                        >
                                          <option value="CATALOG_DEFAULT">Thời hạn: Mặc định khung</option>
                                          <option value="PERMANENT">♾️ Vĩnh cửu</option>
                                          <option value="30">⏳ 30 ngày</option>
                                          <option value="90">⏳ 90 ngày (1 Mùa)</option>
                                          <option value="365">⏳ 365 ngày (1 Năm)</option>
                                        </select>
                                      </div>
                                    </div>
                                    <div className="frame-grant-picker">
                                      {frameCatalog.map((fr) => {
                                        const rm = FRAME_RARITY_META[fr.rarity];
                                        const isSelected = selectedGrantFrameKey === fr.frameKey;
                                        return (
                                          <button
                                            key={fr.frameKey}
                                            type="button"
                                            className={`frame-grant-pill ${isSelected ? 'selected' : ''}`}
                                            onClick={() => {
                                              playClickPulse();
                                              setSelectedGrantFrameKey(fr.frameKey);
                                            }}
                                          >
                                            <PrestigeAvatarFrame
                                              initials={initials}
                                              preset={fr.visualPreset}
                                              assetType={fr.assetType}
                                              assetUrl={fr.assetUrl}
                                              sealText={fr.brandSealText}
                                              tierLevel={fr.tierLevel}
                                              gameScope={fr.gameScope}
                                              modeScope={fr.modeScope}
                                              size="sm"
                                            />
                                            <span style={{ textAlign: 'left', lineHeight: 1.25 }}>
                                              <span style={{ display: 'block', color: '#f8fafc' }}>{fr.displayName}</span>
                                              <span style={{ display: 'block', fontSize: '10px', color: rm.color }}>{rm.label}</span>
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        className="btn-secondary-sm"
                                        style={{ padding: '6px 12px', fontSize: '11.5px', color: '#ff4d79', borderColor: 'rgba(255,42,95,0.4)' }}
                                        onClick={() => handleRevokeFrame(acc, frameItem?.frameKey ?? null)}
                                      >
                                        ↩ Gỡ khung hiện tại
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-primary-sm"
                                        style={{ padding: '6px 14px', fontSize: '11.5px' }}
                                        onClick={() => handleGrantFrame(acc, selectedGrantFrameKey)}
                                      >
                                        ✨ Trao & Trang Bị Ngay
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* MINI-TAB 1: IDENTITY & SESSIONS + ANTI-SMURF SHARED IP */}
                                {detailMiniTab === 'identity' && (
                                  <div className="enterprise-expand-grid-2col">
                                    <div className="expand-card">
                                      <div className="expand-card-title">HỒ SƠ ĐỊNH DANH TÀI KHOẢN</div>
                                      <div className="expand-kv">
                                        <span>Mã định danh (UUID)</span>
                                        <strong className="font-mono" style={{ color: '#e2e8f0' }}>{acc.id}</strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Email & Xác thực</span>
                                        <strong>
                                          {acc.email}{' '}
                                          <span style={{ color: acc.kycVerified ? '#00e676' : '#ffc300' }}>
                                            {acc.kycVerified ? '(✓ Đã xác thực)' : '(Chưa xác thực)'}
                                          </span>
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Số điện thoại</span>
                                        <strong className="font-mono">{acc.phoneMasked || 'Chưa cập nhật'}</strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Ngày sinh & Nhóm tuổi</span>
                                        <strong className="font-mono">
                                          {formatDobVi(acc.dateOfBirth)} {age !== null ? `(${age} tuổi)` : ''} •{' '}
                                          <span style={{ color: '#ffc300' }}>{getAgeTierDescription(age)}</span>
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Ngày tạo / Phiên bản hồ sơ</span>
                                        <strong className="font-mono">{acc.createdAt || '—'} • v{acc.version ?? 1}</strong>
                                      </div>
                                    </div>

                                    <div className="expand-card">
                                      {acc.category === 'STAFF' ? (
                                        <>
                                          <div className="expand-card-title">PHÂN QUYỀN NHÂN SỰ NỘI BỘ (RBAC)</div>
                                          <select
                                            disabled={!canModifyAdmins}
                                            value={acc.role}
                                            onChange={(e) => handleUpdateRole(acc, e.target.value as ClearanceRole)}
                                            className="enterprise-filter-select"
                                            style={{ width: '100%' }}
                                          >
                                            <option value="SUPREME_MASTER">SUPREME_MASTER (Toàn quyền Tier-0)</option>
                                            <option value="TREASURY_STAFF">TREASURY_STAFF (Kho bạc, Sổ cái & Mùa giải)</option>
                                            <option value="OPERATOR_REVIEWER">OPERATOR_REVIEWER (Giải đấu, Trọng tài & Tranh chấp L2)</option>
                                            <option value="RULES_ADMIN">RULES_ADMIN (Nội quy & Pháp chế)</option>
                                          </select>
                                          <div className="expand-kv">
                                            <span>Phạm vi truy cập</span>
                                            <strong>{(acc.rbacModules || []).join(' • ')}</strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Thiết bị / IP gần nhất</span>
                                            <strong className="font-mono">
                                              {detail?.lastDevice || 'Chưa ghi nhận'} • {detail?.lastIp || '—'}
                                            </strong>
                                          </div>
                                          {canModifyAdmins && acc.status !== 'SUSPENDED' && (
                                            <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed rgba(255,42,95,0.32)' }}>
                                              <button
                                                type="button"
                                                className="btn-secondary-sm"
                                                style={{ width: '100%', justifyContent: 'center', borderColor: 'rgba(255,42,95,0.55)', color: '#ff4d79' }}
                                                onClick={() => requestOffboardStaff(acc)}
                                              >
                                                🔒 Offboarding Nhân Sự (Khóa TK, Thu Hồi RBAC & Gỡ Khung)
                                              </button>
                                            </div>
                                          )}
                                        </>
                                      ) : (
                                        <>
                                          <div className="expand-card-title">PHIÊN ĐĂNG NHẬP & KIỂM TRA TRÙNG IP (ANTI-SMURF)</div>
                                          <div className="expand-kv">
                                            <span>Thiết bị gần nhất</span>
                                            <strong className="font-mono">{detail?.lastDevice || 'Chưa có dữ liệu phiên'}</strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Địa chỉ IP / Phiên đang mở</span>
                                            <strong className="font-mono">
                                              {detail?.lastIp || '—'} • {acc.activeSessions} phiên
                                            </strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Tài khoản trùng IP hiện hành</span>
                                            {detail?.sharedIpAccounts && detail.sharedIpAccounts.length > 0 ? (
                                              <strong style={{ color: '#ff4d79' }}>
                                                🚨 Phát hiện {detail.sharedIpAccounts.length} tài khoản cùng IP
                                              </strong>
                                            ) : (
                                              <strong style={{ color: '#00e676' }}>✓ Không phát hiện trùng IP</strong>
                                            )}
                                          </div>
                                          {detail?.sharedIpAccounts && detail.sharedIpAccounts.length > 0 && (
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                                              {detail.sharedIpAccounts.map((sa) => (
                                                <button
                                                  key={sa.id}
                                                  type="button"
                                                  className="btn-secondary-sm"
                                                  style={{ fontSize: '10.5px', padding: '3px 8px', borderColor: 'rgba(255,42,95,0.45)', color: '#fda4af' }}
                                                  onClick={() => {
                                                    setSearchQuery(sa.id);
                                                    setDrawerAccountId(sa.id);
                                                  }}
                                                >
                                                  🔍 {sa.username || sa.email} ({sa.status})
                                                </button>
                                              ))}
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* MINI-TAB 2: GAME ACCOUNTS & REAL CAREER STATS */}
                                {detailMiniTab === 'career' && (
                                  <div className="enterprise-expand-grid-2col">
                                    <div className="expand-card">
                                      <div className="expand-card-title">THÀNH TÍCH THI ĐẤU CHÍNH THỨC</div>
                                      {detail?.loading ? (
                                        <div style={{ fontSize: '12px', color: '#94a3b8' }}>Đang tải số liệu thật từ DB...</div>
                                      ) : (
                                        <>
                                          <div className="expand-kv">
                                            <span>Giải đã tham dự / Chức vô địch</span>
                                            <strong className="font-mono" style={{ color: '#ffc300' }}>
                                              {detail?.career.tournamentsPlayed ?? 0} giải • 🏆 {detail?.career.championships ?? 0} vô địch
                                            </strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Trận thắng / Tổng trận</span>
                                            <strong className="font-mono" style={{ color: '#00e676' }}>
                                              {detail?.career.matchesWon ?? 0}/{detail?.career.matchesPlayed ?? 0} trận (
                                              {detail?.career.winRatePct ?? 0}%)
                                            </strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Chuỗi thắng cao nhất / Điểm mùa</span>
                                            <strong className="font-mono">
                                              🔥 {detail?.career.maxWinStreak ?? 0} liên tiếp •{' '}
                                              {(detail?.career.seasonPoints ?? 0).toLocaleString()} điểm
                                            </strong>
                                          </div>
                                          <div className="expand-kv">
                                            <span>Khung đang sở hữu</span>
                                            <strong className="font-mono" style={{ color: '#00e5ff' }}>
                                              {(detail?.grantedFrames ?? []).length} khung hợp lệ
                                            </strong>
                                          </div>
                                        </>
                                      )}
                                    </div>

                                    <div className="expand-card">
                                      <div className="expand-card-title">TÀI KHOẢN GAME ĐÃ LIÊN KẾT ({acc.linkedGames.length})</div>
                                      {acc.linkedGames.length === 0 ? (
                                        <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa liên kết tài khoản game nào.</div>
                                      ) : (
                                        acc.linkedGames.map((g, idx) => (
                                          <div key={idx} className="expand-kv">
                                            <span>
                                              🎮 {g.game} ({g.server}) • IGN: <strong>{g.ign}</strong>
                                            </span>
                                            <strong className="font-mono" style={{ color: g.smurfFlag ? '#ff4d79' : '#e2e8f0' }}>
                                              {g.uid} {g.smurfFlag ? '🚨 CỜ KIỂM DUYỆT' : '✓'}
                                            </strong>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* MINI-TAB 3: WALLET & PENALTY DEBT + DEEP-LINK TO FINANCE */}
                                {detailMiniTab === 'wallet' && (
                                  <div className="enterprise-expand-grid-2col">
                                    <div className="expand-card">
                                      <div className="expand-card-title">SỐ DƯ VÍ V (SỔ CÁI KÉP)</div>
                                      <div className="expand-kv">
                                        <span>Số dư khả dụng</span>
                                        <strong className="font-mono" style={{ color: '#00e676' }}>
                                          {(detail?.loadedFromDb ? detail.availableV : acc.availableV).toLocaleString()} V
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Đang ký quỹ giải đấu (Escrow)</span>
                                        <strong className="font-mono" style={{ color: '#ffc300' }}>
                                          {(detail?.loadedFromDb ? detail.heldV : acc.heldV).toLocaleString()} V
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Đang chờ rút thưởng</span>
                                        <strong className="font-mono">
                                          {(detail?.loadedFromDb ? detail.pendingWithdrawV : acc.pendingWithdrawV).toLocaleString()} V
                                        </strong>
                                      </div>
                                    </div>

                                    <div className="expand-card">
                                      <div className="expand-card-title">NGÂN HÀNG RÚT THƯỞNG & CÔNG NỢ</div>
                                      <div className="expand-kv">
                                        <span>Tài khoản ngân hàng thụ hưởng</span>
                                        <strong className="font-mono">
                                          {detail?.payoutBankDisplay || 'Chưa liên kết ngân hàng'}
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Công nợ phạt No-Show chưa thanh toán</span>
                                        <strong
                                          className="font-mono"
                                          style={{
                                            color:
                                              (detail?.loadedFromDb ? detail.penaltyDebtV : acc.penaltyDebtV) > 0
                                                ? '#ff4d79'
                                                : '#00e676',
                                          }}
                                        >
                                          {(detail?.loadedFromDb ? detail.penaltyDebtV : acc.penaltyDebtV).toLocaleString()} V
                                        </strong>
                                      </div>
                                      <div className="expand-kv">
                                        <span>Tổng giải thưởng tích luỹ</span>
                                        <strong className="font-mono" style={{ color: '#ffc300' }}>
                                          {(detail?.lifetimePrizeV ?? 0).toLocaleString()} V
                                        </strong>
                                      </div>
                                      <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                          type="button"
                                          className="btn-secondary-sm"
                                          style={{ fontSize: '11px' }}
                                          onClick={() => navigateTab('finance', 'ledger', acc.id)}
                                        >
                                          💳 Đối soát Sổ Cái của tài khoản này →
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* MINI-TAB 4: RULES & DISCIPLINE + DEEP-LINK TO MODERATION */}
                                {detailMiniTab === 'governance' && (
                                  <div className="enterprise-expand-grid-2col">
                                    <div className="expand-card">
                                      <div className="expand-card-title">NỘI QUY ĐÃ CHẤP THUẬN</div>
                                      {detail?.rulesAccepted && detail.rulesAccepted.length > 0 ? (
                                        detail.rulesAccepted.map((r, idx) => (
                                          <div key={idx} className="expand-kv">
                                            <span className="font-mono" style={{ fontSize: '11.5px' }}>{r.ruleType}</span>
                                            <strong className="font-mono" style={{ color: r.upToDate ? '#00e676' : '#ffc300' }}>
                                              {r.ruleVersion} ({new Date(r.acceptedAt).toLocaleDateString('vi-VN')}){' '}
                                              {r.upToDate ? '✓ Mới nhất' : '⚠️ Cần ký lại'}
                                            </strong>
                                          </div>
                                        ))
                                      ) : (
                                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                                          Chưa ghi nhận lịch sử ký nội quy trong cơ sở dữ liệu.
                                        </div>
                                      )}
                                    </div>

                                    <div className="expand-card">
                                      <div className="expand-card-title">HỒ SƠ KỶ LUẬT & NO-SHOW</div>
                                      <div className="expand-kv">
                                        <span>Số lần vi phạm No-Show / Hồ sơ kỷ luật</span>
                                        <strong
                                          className="font-mono"
                                          style={{
                                            color:
                                              (detail?.noShowCount ?? 0) > 0 || (detail?.moderationCases.length ?? 0) > 0
                                                ? '#ff4d79'
                                                : '#00e676',
                                          }}
                                        >
                                          {detail?.noShowCount ?? 0} No-Show • {detail?.moderationCases.length ?? 0} hồ sơ
                                        </strong>
                                      </div>
                                      {detail?.moderationCases && detail.moderationCases.length > 0 && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                                          {detail.moderationCases.slice(0, 3).map((mc) => (
                                            <div key={mc.id} style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                                              <strong className="font-mono" style={{ color: '#ffc300' }}>{mc.caseNumber}</strong> [{mc.state}] — {mc.summary}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                                        {acc.category === 'OPERATOR' && (
                                          <button
                                            type="button"
                                            className="btn-secondary-sm"
                                            style={{ fontSize: '11px' }}
                                            onClick={() => navigateTab('operators', 'operators', acc.id)}
                                          >
                                            🎖️ Hồ sơ Trọng Tài →
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          className="btn-secondary-sm"
                                          style={{ fontSize: '11px' }}
                                          onClick={() => navigateTab('moderation', 'cases', acc.id)}
                                        >
                                          🛡️ Mở Kiểm Duyệt & Chế Tài →
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* OPERATIONAL ACTION BAR */}
                                <div className="expand-action-bar">
                                  <input
                                    type="text"
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder="Lý do xử lý (lưu bất biến vào Nhật ký kiểm toán)..."
                                    className="expand-audit-input"
                                  />
                                  <div className="expand-action-buttons">
                                    {!acc.kycVerified && (
                                      <button
                                        type="button"
                                        className="btn-primary-sm"
                                        onClick={() => requestAccountStatusChange(acc, 'ACTIVE', true)}
                                      >
                                        ✓ Xác thực Email
                                      </button>
                                    )}
                                    {acc.status !== 'ACTIVE' && (
                                      <button
                                        type="button"
                                        className="btn-secondary-sm"
                                        style={{ borderColor: 'rgba(0, 230, 118, 0.5)', color: '#00e676' }}
                                        onClick={() => requestAccountStatusChange(acc, 'ACTIVE')}
                                      >
                                        ✓ Mở khóa (ACTIVE)
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(255, 195, 0, 0.5)', color: '#ffc300' }}
                                      onClick={() => requestAccountStatusChange(acc, 'RESTRICTED')}
                                    >
                                      ⚠️ Hạn Chế
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(255, 42, 95, 0.55)', color: '#ff4d79' }}
                                      onClick={() => requestAccountStatusChange(acc, 'SUSPENDED')}
                                    >
                                      ⛔ Đình Chỉ
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(255, 30, 77, 0.75)', background: 'rgba(255, 30, 77, 0.14)', color: '#ff4d79' }}
                                      onClick={() => requestAccountStatusChange(acc, 'BANNED')}
                                    >
                                      🔒 Khóa Vĩnh Viễn
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      onClick={() => handleRevokeSessions(acc)}
                                    >
                                      🚪 Force Logout
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {pagedAccounts.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#94a3b8' }}>
                        {loadingList
                          ? 'Đang tải danh sách tài khoản từ cơ sở dữ liệu...'
                          : 'Không có tài khoản nào khớp bộ lọc hiện tại.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* TOURNAMENT TEAMS TABLE */
            <div className="enterprise-table-scroll">
              <table className="enterprise-data-table">
                <thead>
                  <tr>
                    <th>GIẢI ĐẤU</th>
                    <th>TÊN ĐỘI & CỜ CẢNH BÁO</th>
                    <th>ĐỘI TRƯỞNG</th>
                    <th>SĨ SỐ</th>
                    <th>KÝ QUỸ ESCROW</th>
                    <th>TRẠNG THÁI</th>
                    <th style={{ textAlign: 'right' }}>THAO TÁC</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedTeams.map((team) => {
                    const isExpanded = drawerTeamId === team.id;
                    return (
                      <React.Fragment key={team.id}>
                        <tr
                          className={isExpanded ? 'is-selected' : ''}
                          onClick={() => {
                            playClickPulse();
                            setDrawerTeamId((prev) => (prev === team.id ? null : team.id));
                            setNewCaptainChoice('');
                          }}
                        >
                          <td>
                            <div className="font-mono" style={{ color: '#ff4d79', fontWeight: 700, fontSize: '12px' }}>
                              {team.tournamentCode}
                            </div>
                            <div style={{ fontSize: '11px', color: '#94a3b8' }}>{team.tournamentName}</div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#f8fafc' }}>
                              [{team.tag}] {team.name}
                            </div>
                            <div style={{ fontSize: '11px', color: team.violationFlag ? '#ff4d79' : '#94a3b8' }}>
                              {team.violationFlag ? `⚠️ ${team.violationFlag}` : team.game}
                            </div>
                          </td>
                          <td style={{ color: '#ffc300', fontWeight: 700, fontSize: '12.5px' }}>👑 {team.captainName}</td>
                          <td className="font-mono" style={{ fontSize: '12px' }}>
                            {team.memberCount} / {team.maxMembers}
                          </td>
                          <td className="font-mono" style={{ fontSize: '12px', color: team.heldV > 0 ? '#ffc300' : '#64748b' }}>
                            {team.heldV > 0 ? `${team.heldV.toLocaleString()} V (${team.heldCount})` : '0 V'}
                          </td>
                          <td>{renderStatusPill(team.status)}</td>
                          <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className={isExpanded ? 'btn-primary-sm' : 'btn-secondary-sm'}
                              style={{ padding: '4px 10px', fontSize: '11.5px' }}
                              onClick={() => {
                                playClickPulse();
                                setDrawerTeamId((prev) => (prev === team.id ? null : team.id));
                                setNewCaptainChoice('');
                              }}
                            >
                              {isExpanded ? 'Thu gọn ▲' : 'Quản lý ▾'}
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="enterprise-expand-row">
                            <td colSpan={7}>
                              <div className="enterprise-expand-panel">
                                <div className="enterprise-expand-grid-2col">
                                  <div className="expand-card">
                                    <div className="expand-card-title">
                                      ĐỘI HÌNH THAM DỰ ({team.memberCount}/{team.maxMembers})
                                    </div>
                                    {team.members.length === 0 ? (
                                      <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa có thành viên hoạt động.</div>
                                    ) : (
                                      team.members.map((m) => (
                                        <div key={m.id} className="expand-kv">
                                          <button
                                            type="button"
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#e2e8f0', cursor: 'pointer', textAlign: 'left' }}
                                            onClick={() => {
                                              setSubTab('players');
                                              setSearchQuery(m.id);
                                              setDrawerAccountId(m.id);
                                            }}
                                          >
                                            <strong>{m.name}</strong>{' '}
                                            <span className="font-mono" style={{ color: '#64748b', fontSize: '11px' }}>
                                              ({m.id.slice(0, 8)})
                                            </span>
                                          </button>
                                          <strong className="font-mono" style={{ color: m.role === 'CAPTAIN' ? '#ffc300' : '#94a3b8' }}>
                                            {m.role === 'CAPTAIN' ? '👑 ĐỘI TRƯỞNG' : 'THÀNH VIÊN'}
                                          </strong>
                                        </div>
                                      ))
                                    )}
                                  </div>

                                  <div className="expand-card">
                                    <div className="expand-card-title">CHUYỂN QUYỀN ĐỘI TRƯỞNG (ACTING CAPTAIN)</div>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                      <select
                                        value={newCaptainChoice}
                                        onChange={(e) => setNewCaptainChoice(e.target.value)}
                                        className="enterprise-filter-select"
                                        style={{ flex: 1, height: '36px', padding: '0 10px' }}
                                      >
                                        <option value="">-- Chọn thành viên thay thế --</option>
                                        {team.members
                                          .filter((m) => m.id !== team.captainId)
                                          .map((m) => (
                                            <option key={m.id} value={m.id}>
                                              {m.name}
                                            </option>
                                          ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="btn-primary-sm"
                                        style={{ height: '36px', padding: '0 14px', fontSize: '12px' }}
                                        onClick={() => handleReassignCaptain(team)}
                                      >
                                        👑 Chuyển
                                      </button>
                                    </div>
                                    <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '8px' }}>
                                      Cập nhật đồng bộ quyền Đội trưởng trên bảng đội và danh sách thành viên để điều phối phòng đấu & nộp ảnh kết quả.
                                    </div>
                                    <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                                      <button
                                        type="button"
                                        className="btn-secondary-sm"
                                        style={{ fontSize: '11px' }}
                                        onClick={() => navigateTab('instances', 'all', team.tournamentId)}
                                      >
                                        📅 Mở Giải Đấu Này →
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                <div className="expand-action-bar">
                                  <input
                                    type="text"
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder="Lý do thay đổi trạng thái đội (lưu vào Nhật ký kiểm toán)..."
                                    className="expand-audit-input"
                                  />
                                  <div className="expand-action-buttons">
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(0, 230, 118, 0.5)', color: '#00e676' }}
                                      onClick={() => requestTeamStatusChange(team, 'READY')}
                                    >
                                      ✓ Sẵn sàng (READY)
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(255, 195, 0, 0.5)', color: '#ffc300' }}
                                      onClick={() => requestTeamStatusChange(team, 'LOCKED')}
                                    >
                                      🔒 Khóa Đội (LOCKED)
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ borderColor: 'rgba(255, 42, 95, 0.55)', color: '#ff4d79' }}
                                      onClick={() => requestTeamStatusChange(team, 'DISBANDED')}
                                    >
                                      🗑️ Giải Tán Đội
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  {pagedTeams.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#94a3b8' }}>
                        {loadingList
                          ? 'Đang tải danh sách đội thi đấu...'
                          : 'Chưa có đội thi đấu nào khớp bộ lọc hiện tại.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* STANDARDIZED PAGINATION BAR */}
          <TablePaginationBar
            page={safePage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={goToAccountsPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
            itemLabel={subTab === 'teams' ? 'đội' : 'tài khoản'}
          />
        </div>
      )}

      {/* HIGH-RISK ACTION CONFIRMATION MODAL */}
      <AccountConfirmModal request={confirmRequest} onClose={() => setConfirmRequest(null)} />

      {/* TIER-0 STAFF PROVISIONING MODAL */}
      <StaffProvisionModal
        open={createAdminModalOpen}
        existingAdmins={
          dataSource === 'LIVE_API' && subTab === 'admins'
            ? liveAccounts
            : dataSource === 'LIVE_DB_SYNC'
              ? dbSyncAllAccounts.filter((a) => a.category === 'STAFF')
              : offlineData.admins
        }
        canModifyAdmins={canModifyAdmins}
        onClose={() => setCreateAdminModalOpen(false)}
        onProvisioned={() => setRefreshTick((t) => t + 1)}
        onToast={showToast}
      />
    </div>
  );
}

function computeSummaryFromList(all: ManagedAccount[]): AccountsSummaryStats {
  let totalPlayers = 0;
  let totalOperators = 0;
  let totalStaff = 0;
  let activeUsers = 0;
  let restrictedUsers = 0;
  let suspendedOrBanned = 0;
  let verifiedEmails = 0;
  let adult18Plus = 0;
  let teen15To17 = 0;
  let under15 = 0;
  let debtUsers = 0;
  let flaggedUsers = 0;
  let activeSessions = 0;
  let linkedGameAccounts = 0;

  for (const a of all) {
    if (a.category === 'STAFF') totalStaff++;
    else if (a.category === 'OPERATOR') totalOperators++;
    else totalPlayers++;

    if (a.status === 'ACTIVE') activeUsers++;
    else if (a.status === 'RESTRICTED') restrictedUsers++;
    else suspendedOrBanned++;

    if (a.kycVerified) verifiedEmails++;

    if (a.category === 'PLAYER') {
      const age = calculateAgeFromDob(a.dateOfBirth);
      if (age === null || age >= 18) adult18Plus++;
      else if (age >= 15) teen15To17++;
      else under15++;
    }

    if (a.penaltyDebtV > 0) debtUsers++;
    if ((a.openModCases ?? 0) > 0 || a.linkedGames.some((g) => g.smurfFlag)) flaggedUsers++;
    activeSessions += a.activeSessions;
    linkedGameAccounts += a.linkedGames.length;
  }

  return {
    totalUsers: all.length,
    totalPlayers,
    totalOperators,
    totalStaff,
    activeUsers,
    restrictedUsers,
    suspendedOrBanned,
    verifiedEmails,
    adult18Plus,
    teen15To17,
    under15,
    debtUsers,
    flaggedUsers,
    activeSessions,
    linkedGameAccounts,
  };
}

function computeTeamSummary(teams: TournamentTeamRecord[]): TeamsSummaryStats {
  return {
    totalTeams: teams.length,
    formingTeams: teams.filter((t) => t.status === 'FORMING').length,
    readyTeams: teams.filter((t) => t.status === 'READY').length,
    lockedTeams: teams.filter((t) => t.status === 'LOCKED').length,
    disbandedTeams: teams.filter((t) => t.status === 'DISBANDED').length,
    totalHeldV: teams.reduce((sum, t) => sum + (t.heldV || 0), 0),
  };
}
