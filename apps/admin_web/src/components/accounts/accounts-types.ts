import {
  DEFAULT_AVATAR_FRAME_CATALOG,
  getOperatorFrameKeyByTier,
  resolveFrameFromCatalog,
  type AvatarFrameCatalogItem,
} from '../common/PrestigeAvatarFrame';

export type SubTabKey = 'players' | 'operators' | 'admins' | 'teams' | 'frames';
export type AccountCategory = 'PLAYER' | 'OPERATOR' | 'STAFF';
export type AccountStatus = 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED' | 'BANNED';
export type ClearanceRole =
  | 'PLAYER'
  | 'OPERATOR'
  | 'OPERATOR_REVIEWER'
  | 'TREASURY_STAFF'
  | 'RULES_ADMIN'
  | 'SUPREME_MASTER';

export type StaffRole = Extract<
  ClearanceRole,
  'TREASURY_STAFF' | 'OPERATOR_REVIEWER' | 'RULES_ADMIN' | 'SUPREME_MASTER'
>;

export type AgePolicyTier = 'UNDER_15' | 'AGE_15_17' | 'ADULT_18_PLUS';
export type DetailMiniTab = 'identity' | 'career' | 'wallet' | 'governance';
export type DataSourceMode = 'LIVE_API' | 'LIVE_DB_SYNC' | 'OFFLINE_MOCK';

export interface LinkedGameUid {
  game: string;
  server: string;
  uid: string;
  ign: string;
  smurfFlag?: boolean;
}

export interface ManagedAccount {
  id: string;
  code: string;
  username: string;
  email: string;
  category: AccountCategory;
  role: ClearanceRole;
  status: AccountStatus;
  dateOfBirth: string | null;
  kycVerified: boolean;
  mfaEnabled: boolean;
  availableV: number;
  heldV: number;
  pendingWithdrawV: number;
  penaltyDebtV: number;
  activeSessions: number;
  lastActiveAt: string;
  linkedGames: LinkedGameUid[];
  trustScore: number;
  openModCases?: number;
  operatorTier?: string | null;
  operatorStatus?: string | null;
  activeShift?: string | null;
  department?: string | null;
  rbacModules?: string[];
  capabilities?: string[];
  publicHandle?: string | null;
  bio?: string | null;
  phoneMasked?: string | null;
  createdAt?: string | null;
  ugcStatus?: 'APPROVED' | 'PENDING_REVIEW' | 'HIDDEN';
  lastIp?: string | null;
  lastDevice?: string | null;
  payoutBankMasked?: string | null;
  equippedFrameKey?: string | null;
  version?: number;
}

export interface ComposedProfileDetail {
  loadedFromDb: boolean;
  loading?: boolean;
  lastIp: string | null;
  lastDevice: string | null;
  lastSeenAt: string | null;
  sharedIpAccounts: Array<{ id: string; username: string | null; email: string; status: string }>;
  availableV: number;
  heldV: number;
  pendingWithdrawV: number;
  penaltyDebtV: number;
  lifetimePrizeV: number;
  payoutBankDisplay: string | null;
  career: {
    tournamentsPlayed: number;
    championships: number;
    matchesPlayed: number;
    matchesWon: number;
    winRatePct: number;
    maxWinStreak: number;
    seasonPoints: number;
  };
  rulesAccepted: Array<{
    ruleType: string;
    ruleVersion: string;
    acceptedAt: string;
    upToDate: boolean;
  }>;
  moderationCases: Array<{
    id: string;
    caseNumber: string;
    state: string;
    priority: string;
    summary: string;
    openedAt: string;
  }>;
  grantedFrames: Array<{
    frameKey: string;
    displayName: string;
    rarity: string;
    grantSource: string;
    grantReason: string;
    grantedAt: string;
    validUntil: string | null;
  }>;
  equippedTitle: string | null;
  legacyBadges: string[];
  noShowCount: number;
}

export interface TournamentTeamRecord {
  id: string;
  queueId?: string;
  tournamentId: string;
  tournamentCode: string;
  tournamentName: string;
  tag: string;
  name: string;
  game: string;
  captainName: string;
  captainId: string;
  memberCount: number;
  maxMembers: number;
  heldV: number;
  heldCount: number;
  status: 'FORMING' | 'READY' | 'LOCKED' | 'DISBANDED';
  violationFlag?: string;
  members: Array<{ id: string; name: string; role: 'CAPTAIN' | 'MEMBER' }>;
}

export interface AccountsSummaryStats {
  totalUsers: number;
  totalPlayers: number;
  totalOperators: number;
  totalStaff: number;
  activeUsers: number;
  restrictedUsers: number;
  suspendedOrBanned: number;
  verifiedEmails: number;
  adult18Plus: number;
  teen15To17: number;
  under15: number;
  debtUsers: number;
  flaggedUsers: number;
  activeSessions: number;
  linkedGameAccounts: number;
}

export interface TeamsSummaryStats {
  totalTeams: number;
  formingTeams: number;
  readyTeams: number;
  lockedTeams: number;
  disbandedTeams: number;
  totalHeldV: number;
}

export interface CreatedStaffReceipt {
  accountId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  department: string;
  role: StaffRole;
  totpSetupSecret: string | null;
  otpauthUri: string | null;
  persistedToDb: boolean;
}

export interface ConfirmActionRequest {
  title: string;
  severity: 'warning' | 'danger';
  targetLabel: string;
  impactBullets: string[];
  requireReason: boolean;
  defaultReason?: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<void>;
}

export const ADMIN_ROLE_MODULES: Record<StaffRole, string[]> = {
  SUPREME_MASTER: ['Toàn quyền Tier-0', 'RBAC & Audit', 'Kho bạc & Sổ cái', 'Tranh chấp L2'],
  TREASURY_STAFF: ['Kho bạc & Sổ cái V', 'Duyệt Rút tiền & PIT 10%', 'Mùa giải & Quỹ 20%'],
  OPERATOR_REVIEWER: ['Duyệt Giải & Trọng tài', 'Tranh chấp L2 & Sự cố 24h', 'Kiểm duyệt Đánh giá'],
  RULES_ADMIN: ['Nội quy SHA-256', 'Pháp chế & Rủi ro', 'Kháng cáo Chế tài'],
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function calculateAgeFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const parts = dob.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [year, month, day] = parts as [number, number, number];
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function formatDobVi(dob: string | null | undefined): string {
  if (!dob) return 'Chưa cập nhật';
  const parts = dob.slice(0, 10).split('-');
  if (parts.length !== 3) return dob;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getAgePolicyTier(age: number | null): AgePolicyTier {
  if (age === null || age >= 18) return 'ADULT_18_PLUS';
  if (age < 15) return 'UNDER_15';
  return 'AGE_15_17';
}

export function getAgeTierDescription(age: number | null): string {
  if (age === null) return 'Chưa khai báo ngày sinh';
  if (age < 15) return 'Chế độ Danh dự (Miễn phí)';
  if (age < 18) return 'Thi đấu có hạn mức (15–17 tuổi)';
  return 'Đầy đủ quyền thi đấu (18+)';
}

export function resolveAccountFrame(
  acc: ManagedAccount,
  catalog: AvatarFrameCatalogItem[] = DEFAULT_AVATAR_FRAME_CATALOG,
): AvatarFrameCatalogItem | null {
  if (acc.equippedFrameKey === null || acc.equippedFrameKey === 'NONE') return null;
  if (acc.equippedFrameKey) return resolveFrameFromCatalog(acc.equippedFrameKey, catalog);
  if (acc.category === 'STAFF') return resolveFrameFromCatalog('TVP_SOVEREIGN_SEAL', catalog);
  if (acc.category === 'OPERATOR' && acc.operatorTier) {
    return resolveFrameFromCatalog(getOperatorFrameKeyByTier(acc.operatorTier), catalog);
  }
  return null;
}

export function normalizeDbStatus(raw: unknown): AccountStatus {
  const s = String(raw ?? 'ACTIVE').toUpperCase();
  if (s === 'TEMPORARILY_SUSPENDED' || s === 'SUSPENDED') return 'SUSPENDED';
  if (s === 'PERMANENTLY_BANNED' || s === 'BANNED') return 'BANNED';
  if (s === 'RESTRICTED') return 'RESTRICTED';
  return 'ACTIVE';
}

export function mapApiAccountRow(raw: Record<string, unknown>): ManagedAccount {
  const id = String(raw.id ?? '');
  const category = (String(raw.category ?? 'PLAYER').toUpperCase() as AccountCategory);
  const role = (String(raw.role ?? (category === 'OPERATOR' ? 'OPERATOR' : 'PLAYER')).toUpperCase() as ClearanceRole);
  const caps = Array.isArray(raw.capabilities) ? raw.capabilities.map(String) : [];
  const shortHex = id.replace(/-/g, '').slice(0, 6).toUpperCase();
  const code =
    typeof raw.code === 'string' && raw.code
      ? raw.code
      : category === 'STAFF'
        ? `STAFF-${shortHex}`
        : category === 'OPERATOR'
          ? `OP-${shortHex}`
          : `PLR-${shortHex}`;

  const rbacModules =
    category === 'STAFF' && role in ADMIN_ROLE_MODULES
      ? ADMIN_ROLE_MODULES[role as StaffRole]
      : caps.length > 0
        ? caps
        : undefined;

  const linkedGames: LinkedGameUid[] = Array.isArray(raw.linkedGames)
    ? raw.linkedGames.map((g: any) => ({
        game: String(g.game ?? g.game_name ?? 'Game'),
        server: String(g.server ?? 'VN'),
        uid: String(g.uid ?? ''),
        ign: String(g.ign ?? ''),
        smurfFlag: Boolean(g.smurfFlag),
      }))
    : [];

  const activeSessions = Number(raw.activeSessions ?? 0);
  const createdAt = raw.createdAt ? new Date(String(raw.createdAt)).toLocaleDateString('vi-VN') : null;

  return {
    id,
    code,
    username: String(raw.username ?? raw.email ?? 'User'),
    email: String(raw.email ?? ''),
    category,
    role,
    status: normalizeDbStatus(raw.status),
    dateOfBirth: typeof raw.dateOfBirth === 'string' ? raw.dateOfBirth : null,
    kycVerified: Boolean(raw.emailVerified ?? raw.emailVerifiedAt),
    mfaEnabled: Boolean(raw.mfaEnabled ?? caps.length > 0),
    availableV: Number(raw.availableV ?? 0),
    heldV: Number(raw.heldV ?? 0),
    pendingWithdrawV: Number(raw.pendingWithdrawV ?? 0),
    penaltyDebtV: Number(raw.penaltyDebtV ?? 0),
    activeSessions,
    lastActiveAt:
      activeSessions > 0
        ? `${activeSessions} phiên đang hoạt động`
        : category === 'STAFF'
          ? 'Chưa có phiên mở'
          : 'Ngoại tuyến',
    linkedGames,
    trustScore: Number(raw.trustScore ?? 100),
    openModCases: Number(raw.openModCases ?? 0),
    operatorTier: typeof raw.operatorTier === 'string' ? raw.operatorTier : null,
    operatorStatus: typeof raw.operatorStatus === 'string' ? raw.operatorStatus : null,
    activeShift: typeof raw.activeShift === 'string' ? raw.activeShift : null,
    department: typeof raw.department === 'string' ? raw.department : null,
    rbacModules,
    capabilities: caps,
    publicHandle: typeof raw.publicHandle === 'string' && raw.publicHandle ? `@${raw.publicHandle.replace(/^@/, '')}` : null,
    bio: typeof raw.bio === 'string' ? raw.bio : null,
    phoneMasked: typeof raw.phone === 'string' ? raw.phone : null,
    createdAt,
    ugcStatus: (raw.ugcStatus as 'APPROVED' | 'PENDING_REVIEW' | 'HIDDEN') || 'APPROVED',
    equippedFrameKey: typeof raw.equippedFrameKey === 'string' ? raw.equippedFrameKey : null,
    version: Number(raw.version ?? 1),
  };
}

export function mapDbSyncAccountRow(raw: Record<string, unknown>): ManagedAccount {
  const caps = Array.isArray(raw.capabilities) ? raw.capabilities.map(String) : [];
  const isStaff = Boolean(raw.isStaff) || caps.length > 0;
  const hasOp = Boolean(raw.operatorTier || raw.operatorStatus);
  const category: AccountCategory = isStaff ? 'STAFF' : hasOp ? 'OPERATOR' : 'PLAYER';
  const role: ClearanceRole = isStaff
    ? caps.length >= 5
      ? 'SUPREME_MASTER'
      : caps.includes('FINANCE')
        ? 'TREASURY_STAFF'
        : caps.includes('TOURNAMENT_OPERATIONS') || caps.includes('OPERATOR_ASSIGNMENT')
          ? 'OPERATOR_REVIEWER'
          : 'RULES_ADMIN'
    : hasOp
      ? 'OPERATOR'
      : 'PLAYER';

  const openCases = Number(raw.openModCases ?? 0);
  const debt = Number(raw.penaltyDebtV ?? 0);
  const status = normalizeDbStatus(raw.status);
  const trustScore =
    status === 'BANNED'
      ? 0
      : status === 'SUSPENDED'
        ? 35
        : openCases > 0 || debt > 0
          ? Math.max(40, 100 - openCases * 20 - (debt > 0 ? 15 : 0))
          : 100;

  return mapApiAccountRow({
    ...raw,
    category,
    role,
    capabilities: caps,
    trustScore,
    mfaEnabled: isStaff,
    activeShift: hasOp ? 'Sẵn sàng nhận ca' : null,
  });
}

export function mapApiTeamRow(raw: Record<string, unknown>): TournamentTeamRecord {
  const rawStatus = String(raw.status ?? 'FORMING').toUpperCase();
  const status: TournamentTeamRecord['status'] =
    rawStatus === 'CANCELLED' || rawStatus === 'EXPIRED' || rawStatus === 'DISBANDED'
      ? 'DISBANDED'
      : rawStatus === 'LOCKED'
        ? 'LOCKED'
        : rawStatus === 'READY' || rawStatus === 'ACTIVE'
          ? 'READY'
          : 'FORMING';

  const name = String(raw.name ?? 'Team');
  const tag =
    typeof raw.tag === 'string' && raw.tag
      ? raw.tag
      : name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'TVP';

  const members: Array<{ id: string; name: string; role: 'CAPTAIN' | 'MEMBER' }> = Array.isArray(raw.members)
    ? raw.members.map((m: any) => ({
        id: String(m.id ?? ''),
        name: String(m.name ?? 'Player'),
        role: m.role === 'CAPTAIN' ? 'CAPTAIN' : 'MEMBER',
      }))
    : [];

  return {
    id: String(raw.id ?? ''),
    queueId: typeof raw.queueId === 'string' ? raw.queueId : undefined,
    tournamentId: String(raw.tournamentId ?? raw.queueId ?? ''),
    tournamentCode: String(raw.tournamentCode ?? raw.tournamentId ?? 'QUEUE'),
    tournamentName: String(raw.tournamentName ?? 'Giải đấu TVP'),
    tag,
    name,
    game: String(raw.game ?? 'Esports'),
    captainId: String(raw.captainId ?? raw.captainUserId ?? ''),
    captainName: String(raw.captainName ?? 'Captain'),
    memberCount: Number(raw.memberCount ?? members.length),
    maxMembers: Number(raw.maxMembers ?? 5),
    heldV: Number(raw.heldV ?? 0),
    heldCount: Number(raw.heldCount ?? 0),
    status,
    violationFlag: typeof raw.violationFlag === 'string' ? raw.violationFlag : undefined,
    members,
  };
}

// Clean offline-only sample dataset (strictly isolated — NEVER merged with live PostgreSQL data)
export function buildOfflinePreviewData(): {
  players: ManagedAccount[];
  operators: ManagedAccount[];
  admins: ManagedAccount[];
  teams: TournamentTeamRecord[];
} {
  const players: ManagedAccount[] = [
    {
      id: 'DEMO-USR-7819',
      code: 'PLR-0001',
      username: 'KhaBanh_VN',
      email: 'khabanh.pro@gmail.com',
      category: 'PLAYER',
      role: 'PLAYER',
      status: 'ACTIVE',
      dateOfBirth: '2003-05-14',
      kycVerified: true,
      mfaEnabled: false,
      availableV: 1450,
      heldV: 100,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 1,
      lastActiveAt: '2 phút trước',
      trustScore: 98.4,
      publicHandle: '@khabanh_vn',
      bio: 'Main Carry / Đội trưởng Flash Titans.',
      ugcStatus: 'APPROVED',
      equippedFrameKey: 'TVP_TIER_10_MYTHIC_AOV_TEAM',
      linkedGames: [
        { game: 'Liên Quân Mobile', server: 'VN', uid: 'AOV-99281722', ign: 'FL.KhaBanh' },
        { game: 'Free Fire', server: 'VN', uid: '2048192831', ign: 'KB_Booyah' },
      ],
    },
    {
      id: 'DEMO-USR-7821',
      code: 'PLR-0002',
      username: 'DragonSlayer_99',
      email: 'dragonslayer99@proton.me',
      category: 'PLAYER',
      role: 'PLAYER',
      status: 'RESTRICTED',
      dateOfBirth: '2010-08-22',
      kycVerified: true,
      mfaEnabled: false,
      availableV: 620,
      heldV: 50,
      pendingWithdrawV: 0,
      penaltyDebtV: 150,
      activeSessions: 3,
      lastActiveAt: 'Đang hoạt động',
      trustScore: 41.2,
      openModCases: 1,
      publicHandle: '@dragonslayer99',
      ugcStatus: 'APPROVED',
      equippedFrameKey: null,
      linkedGames: [
        { game: 'Liên Quân Mobile', server: 'VN', uid: 'AOV-44109821', ign: 'DS99_Carry', smurfFlag: true },
      ],
    },
    {
      id: 'DEMO-USR-8042',
      code: 'PLR-0003',
      username: 'MinhAnh_Junior',
      email: 'minhanh.2013@gmail.com',
      category: 'PLAYER',
      role: 'PLAYER',
      status: 'ACTIVE',
      dateOfBirth: '2013-03-10',
      kycVerified: true,
      mfaEnabled: false,
      availableV: 0,
      heldV: 0,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 1,
      lastActiveAt: '18 phút trước',
      trustScore: 96.0,
      publicHandle: '@minhanh_jr',
      ugcStatus: 'APPROVED',
      equippedFrameKey: null,
      linkedGames: [
        { game: 'LMHT: Tốc Chiến', server: 'VN', uid: 'WR-77218#VN', ign: 'MinhAnhJR' },
      ],
    },
  ];

  const operators: ManagedAccount[] = [
    {
      id: 'DEMO-OP-01',
      code: 'OP-001',
      username: 'Quốc Bảo (Bao_ChiefRef)',
      email: 'bao.referee@tvp.esports',
      category: 'OPERATOR',
      role: 'OPERATOR',
      status: 'ACTIVE',
      dateOfBirth: '1999-06-15',
      kycVerified: true,
      mfaEnabled: true,
      availableV: 4820,
      heldV: 0,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 1,
      lastActiveAt: 'Trực tuyến',
      trustScore: 99.9,
      operatorTier: 'TRUSTED',
      activeShift: 'Đang trực Liên Quân Cup #101',
      linkedGames: [{ game: 'Liên Quân Mobile', server: 'VN', uid: 'REF-0001', ign: 'TVP_RefBao' }],
    },
    {
      id: 'DEMO-OP-04',
      code: 'OP-004',
      username: 'Thành Đạt (Dat_Probation)',
      email: 'dat.operator@tvp.esports',
      category: 'OPERATOR',
      role: 'OPERATOR',
      status: 'SUSPENDED',
      dateOfBirth: '2001-03-20',
      kycVerified: false,
      mfaEnabled: true,
      availableV: 350,
      heldV: 0,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 0,
      lastActiveAt: '1 ngày trước',
      trustScore: 74.5,
      operatorTier: 'PROBATION',
      activeShift: 'Tạm khóa nhận ca',
      linkedGames: [],
    },
  ];

  const admins: ManagedAccount[] = [
    {
      id: 'DEMO-ADM-01',
      code: 'STAFF-001',
      username: 'Hoàng Nam (Master)',
      email: 'admin@tournament.local',
      category: 'STAFF',
      role: 'SUPREME_MASTER',
      status: 'ACTIVE',
      dateOfBirth: '1997-04-12',
      kycVerified: true,
      mfaEnabled: true,
      availableV: 0,
      heldV: 0,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 1,
      lastActiveAt: 'Trực tuyến • MFA',
      trustScore: 100,
      department: 'Ban Giám Đốc / Tier-0',
      rbacModules: ADMIN_ROLE_MODULES.SUPREME_MASTER,
      equippedFrameKey: 'TVP_SOVEREIGN_SEAL',
      linkedGames: [],
    },
    {
      id: 'DEMO-ADM-02',
      code: 'STAFF-002',
      username: 'Thu Hương (Treasury)',
      email: 'treasury@tvp.esports',
      category: 'STAFF',
      role: 'TREASURY_STAFF',
      status: 'ACTIVE',
      dateOfBirth: '1998-09-18',
      kycVerified: true,
      mfaEnabled: true,
      availableV: 0,
      heldV: 0,
      pendingWithdrawV: 0,
      penaltyDebtV: 0,
      activeSessions: 1,
      lastActiveAt: '12 phút trước • MFA',
      trustScore: 100,
      department: 'Phòng Kho Bạc & Kế Toán',
      rbacModules: ADMIN_ROLE_MODULES.TREASURY_STAFF,
      equippedFrameKey: 'TVP_SOVEREIGN_SEAL',
      linkedGames: [],
    },
  ];

  const teams: TournamentTeamRecord[] = [
    {
      id: 'DEMO-TTEAM-01',
      tournamentId: 'INST-LQ-101',
      tournamentCode: 'INST-LQ-101',
      tournamentName: 'Liên Quân Community Cup #101',
      tag: 'FLT',
      name: 'Flash Titans Esports',
      game: 'Liên Quân Mobile • 5v5',
      captainName: 'KhaBanh_VN',
      captainId: 'DEMO-USR-7819',
      memberCount: 5,
      maxMembers: 5,
      heldV: 500,
      heldCount: 5,
      status: 'READY',
      members: [
        { id: 'DEMO-USR-7819', name: 'KhaBanh_VN', role: 'CAPTAIN' },
        { id: 'DEMO-USR-7825', name: 'SniperPro_VN', role: 'MEMBER' },
        { id: 'DEMO-USR-7830', name: 'MidKing_99', role: 'MEMBER' },
        { id: 'DEMO-USR-7834', name: 'JungleGod_HN', role: 'MEMBER' },
        { id: 'DEMO-USR-7839', name: 'SupportCarry', role: 'MEMBER' },
      ],
    },
    {
      id: 'DEMO-TTEAM-02',
      tournamentId: 'INST-FF-044',
      tournamentCode: 'INST-FF-044',
      tournamentName: 'Free Fire Booyah Clash #044',
      tag: 'PHX',
      name: 'Phoenix Rising Squad',
      game: 'Free Fire • Squad 4',
      captainName: 'DragonSlayer_99',
      captainId: 'DEMO-USR-7821',
      memberCount: 4,
      maxMembers: 4,
      heldV: 200,
      heldCount: 4,
      status: 'LOCKED',
      violationFlag: '1 thành viên đang có cờ kiểm duyệt (DragonSlayer_99)',
      members: [
        { id: 'DEMO-USR-7821', name: 'DragonSlayer_99', role: 'CAPTAIN' },
        { id: 'DEMO-USR-7850', name: 'FireStorm_SG', role: 'MEMBER' },
        { id: 'DEMO-USR-7851', name: 'BooyahAce', role: 'MEMBER' },
        { id: 'DEMO-USR-7852', name: 'ShadowSniper', role: 'MEMBER' },
      ],
    },
  ];

  return { players, operators, admins, teams };
}

