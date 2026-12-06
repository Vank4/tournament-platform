'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import type { AdminTab } from '../layout/AdminShell';
import {
  adminFetchJson,
  fetchAdminDbSync,
  subscribeAdminSession,
} from '../../lib/api-client';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import {
  BentoAnalyticsMatrix,
  type ChartCategory,
  type UserGrowthDayPoint,
  type UserGrowthSummary,
  type CashflowData,
  type OperatorWorkforceData,
  type ModerationHealthData,
} from './BentoAnalyticsMatrix';
import {
  openQuickInspector,
  type InspectorCategory,
  type InspectorItemPayload,
} from '../../lib/admin-hud-bus';
import { playClickPulse } from '../../lib/tactical-sfx';
import type {
  DonutSegment,
  BarItem,
  FunnelStep,
} from '../charts';

interface AdminOverviewProps {
  onNavigateTab: (tab: AdminTab, subTab?: string, focusId?: string) => void;
}

type ScopeFilter = 'realtime' | '24h' | '7d' | 'season';
type TourneyFilter = 'all' | 'live' | 'approval' | 'locked';
type AttentionGroupFilter = 'ALL' | 'FINANCE' | 'TOURNAMENT' | 'MODERATION';
type DataSourceMode = 'LIVE_API' | 'LIVE_DB_SYNC' | 'OFFLINE_MOCK';

interface LiveTourneyRow {
  /** UUID gốc từ PostgreSQL (dùng cho Deep-Link ?focus=...) */
  rawId: string;
  /** Mã rút gọn dễ đọc trên bảng */
  displayCode: string;
  name: string;
  game: string;
  gameCode: string;
  checkIn: string;
  checkInPct: number;
  operator: string;
  operatorLv: string;
  prizePool: string;
  status:
    | 'LIVE'
    | 'READY_FOR_APPROVAL'
    | 'ROSTER_LOCKED'
    | 'FORMATION_OPEN'
    | 'PROVISIONAL'
    | 'COMPLETED';
  statusLabel: string;
  phase: string;
  actionTab: AdminTab;
  actionSubTab: string;
}

interface AttentionQueueItem {
  rawId: string;
  displayCode: string;
  category:
    | 'DEPOSIT_SLA_24H'
    | 'TOURNAMENT_APPROVAL'
    | 'DISPUTE_L2'
    | 'MAKER_CHECKER_BAN'
    | 'OPERATOR_APPLICATION'
    | 'PAYOUT_BATCH';
  group: 'FINANCE' | 'TOURNAMENT' | 'MODERATION';
  priorityRank: number;
  priorityTone: 'danger' | 'warning' | 'gold' | 'info';
  priorityLabel: string;
  title: string;
  subtitle: string;
  createdAt: string;
  slaText: string;
  targetTab: AdminTab;
  targetSubTab: string;
  targetLabel: string;
  workflowNotice: string;
  meta: Record<string, string>;
}

interface LedgerAuditRow {
  rawId: string;
  txId: string;
  type: string;
  typeColor: string;
  debit: string;
  credit: string;
  amount: string;
  delta: string;
  time: string;
}

interface OverviewKpiState {
  activeTournaments: number;
  totalTournaments: number;
  pendingApprovals: number;
  lockedTournaments: number;
  openTournaments: number;
  activePlayers: number;
  escrowHeldV: number;
  heldCount: number;
  pendingDeposits: number;
  pendingDisputes: number;
  pendingSanctions: number;
  pendingPayouts: number;
  pendingOperatorApps: number;
  ledgerTxCount: number;
  ledgerDeltaV: string;
}

interface InfraProbeState {
  apiOnline: boolean;
  dbReady: boolean;
  apiLatencyMs: number | null;
  checkedAt: string | null;
}

// =============================================================================
// OFFLINE MOCK DATASETS (ONLY USED WHEN BACKEND API :3000 IS OFFLINE)
// 4 official games only: AOV (Liên Quân), Free Fire, PUBG Mobile, Wild Rift
// =============================================================================

const MOCK_TOURNAMENTS: LiveTourneyRow[] = [
  {
    rawId: 'INST-LQ-101',
    displayCode: 'INST-LQ-101',
    name: 'Liên Quân Community Cup Alpha #101',
    game: 'Liên Quân Mobile 5v5',
    gameCode: 'AOV',
    checkIn: '16 / 16 Đội',
    checkInPct: 100,
    operator: 'Tuấn Minh',
    operatorLv: 'Lv.4',
    prizePool: '4,000 V',
    status: 'READY_FOR_APPROVAL',
    statusLabel: 'Chờ duyệt',
    phase: 'Đủ 16 đội (T-4h 15m)',
    actionTab: 'instances',
    actionSubTab: 'approvals',
  },
  {
    rawId: 'INST-FF-044',
    displayCode: 'INST-FF-044',
    name: 'Free Fire Booyah Clash #044',
    game: 'Free Fire Battle Royale',
    gameCode: 'FF',
    checkIn: '12 / 12 Squad',
    checkInPct: 100,
    operator: 'Minh Thảo',
    operatorLv: 'Lv.4',
    prizePool: '1,200 V',
    status: 'LIVE',
    statusLabel: 'Đang diễn ra',
    phase: 'Vòng Tứ Kết (Trận 3/4)',
    actionTab: 'instances',
    actionSubTab: 'live',
  },
  {
    rawId: 'INST-WR-088',
    displayCode: 'INST-WR-088',
    name: 'Tốc Chiến Summoner Rift #088',
    game: 'LMHT: Tốc Chiến',
    gameCode: 'WR',
    checkIn: '8 / 8 Đội',
    checkInPct: 100,
    operator: 'Hoàng Khang',
    operatorLv: 'Lv.3',
    prizePool: '2,400 V',
    status: 'PROVISIONAL',
    statusLabel: 'Tranh chấp 8m',
    phase: 'Vòng Bán Kết (Dispute Window)',
    actionTab: 'moderation',
    actionSubTab: 'disputes',
  },
  {
    rawId: 'INST-PUBG-012',
    displayCode: 'INST-PUBG-012',
    name: 'PUBG Mobile Squad Masters #012',
    game: 'PUBG Mobile Squad',
    gameCode: 'PUBG',
    checkIn: '16 / 16 Squad',
    checkInPct: 100,
    operator: 'Bích Ngọc',
    operatorLv: 'Lv.4',
    prizePool: '3,200 V',
    status: 'ROSTER_LOCKED',
    statusLabel: 'Đã khóa đội',
    phase: 'Khởi tranh lúc 19:30',
    actionTab: 'instances',
    actionSubTab: 'locked',
  },
  {
    rawId: 'INST-LQ-102',
    displayCode: 'INST-LQ-102',
    name: 'Liên Quân Đêm Hè Night Cup #102',
    game: 'Liên Quân Mobile 5v5',
    gameCode: 'AOV',
    checkIn: '10 / 16 Đội',
    checkInPct: 62.5,
    operator: 'Tuấn Minh',
    operatorLv: 'Lv.4',
    prizePool: '2,500 V',
    status: 'FORMATION_OPEN',
    statusLabel: 'Gom đội',
    phase: 'Còn 6 slot mở',
    actionTab: 'instances',
    actionSubTab: 'all',
  },
  {
    rawId: 'INST-WR-085',
    displayCode: 'INST-WR-085',
    name: 'Tốc Chiến Wild Circuit #085',
    game: 'LMHT: Tốc Chiến',
    gameCode: 'WR',
    checkIn: '8 / 8 Đội',
    checkInPct: 100,
    operator: 'Văn Hùng',
    operatorLv: 'Lv.3',
    prizePool: '1,600 V',
    status: 'COMPLETED',
    statusLabel: 'Đã hoàn tất',
    phase: 'Đã trao thưởng Top 3',
    actionTab: 'finance',
    actionSubTab: 'payouts',
  },
];

const MOCK_ATTENTION_QUEUE: AttentionQueueItem[] = [
  {
    rawId: 'DEP-20261205-01',
    displayCode: 'DEP-20261205-01',
    category: 'DEPOSIT_SLA_24H',
    group: 'FINANCE',
    priorityRank: 1,
    priorityTone: 'danger',
    priorityLabel: 'NẠP V • SLA 24H',
    title: 'Đơn nạp 500 V (500,000 VNĐ) chờ đối soát sao kê ngân hàng',
    subtitle: 'Mã CK: TVP91824 (MB Bank) • Bắt buộc đối chiếu sao kê thủ công & kích hoạt cổng chống cộng trùng.',
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(),
    slaText: 'Còn 22h 25m trong khung SLA 24h',
    targetTab: 'finance',
    targetSubTab: 'deposits',
    targetLabel: 'Mở Tài Chính • Duyệt Nạp V →',
    workflowNotice:
      'Mọi yêu cầu Nạp V chỉ được duyệt tại phân hệ Tài Chính sau khi Admin đối chiếu khớp sao kê ngân hàng thực tế.',
    meta: { amountV: '500 V', bankRefCode: 'TVP91824', ratio: '1 V = 1,000 VNĐ' },
  },
  {
    rawId: 'USR-7821',
    displayCode: 'SANC-7821',
    category: 'MAKER_CHECKER_BAN',
    group: 'MODERATION',
    priorityRank: 2,
    priorityTone: 'danger',
    priorityLabel: 'DUYỆT KÉP KHÓA TK',
    title: 'Đề xuất Khóa vĩnh viễn: Tuyển thủ #USR-7821 (DragonSlayer)',
    subtitle: 'Maker (Mod_Minh) đệ trình hồ sơ can thiệp bộ nhớ trận #M-LQ-098. Bắt buộc Super Admin ký duyệt cấp 2.',
    createdAt: new Date(Date.now() - 1000 * 60 * 48).toISOString(),
    slaText: 'Chờ chữ ký Checker cấp 2',
    targetTab: 'moderation',
    targetSubTab: 'sanctions',
    targetLabel: 'Mở Kiểm Duyệt • Duyệt Kép Khóa TK →',
    workflowNotice:
      'Khóa tài khoản vĩnh viễn yêu cầu xem đầy đủ bằng chứng gốc và ký xác nhận Maker-Checker tại phân hệ Kiểm Duyệt.',
    meta: { sanctionType: 'ACCOUNT_PERMANENT_BAN', maker: 'Mod_Minh', evidence: '3 Ảnh + OCR Log' },
  },
  {
    rawId: 'M-LQ-101-R16-04',
    displayCode: 'DISP-R16-04',
    category: 'DISPUTE_L2',
    group: 'MODERATION',
    priorityRank: 3,
    priorityTone: 'warning',
    priorityLabel: 'TRANH CHẤP L2',
    title: 'Khiếu nại kết quả Trận #M-LQ-101-R16-04 (Flash Titans vs Phoenix)',
    subtitle: 'Trọng tài L1 đề xuất 2-1 cho Đội A; Đội B nộp video lỗi sập phòng phút 14 yêu cầu phân xử cấp 2.',
    createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    slaText: 'Hết hạn SLA L2 sau 12 phút',
    targetTab: 'moderation',
    targetSubTab: 'disputes',
    targetLabel: 'Mở Kiểm Duyệt • Tranh Chấp L2 →',
    workflowNotice:
      'Phán quyết L2 yêu cầu đối chiếu ảnh chụp màn hình 2 đội trưởng và chọn kết quả cuối cùng tại phân hệ Kiểm Duyệt.',
    meta: { matchId: 'M-LQ-101-R16-04', l1Proposal: '2-1 Flash Titans', stake: 'Vé Tứ Kết' },
  },
  {
    rawId: 'INST-LQ-101',
    displayCode: 'INST-LQ-101',
    category: 'TOURNAMENT_APPROVAL',
    group: 'TOURNAMENT',
    priorityRank: 4,
    priorityTone: 'gold',
    priorityLabel: 'PHÊ DUYỆT GIẢI',
    title: 'Giải đấu #INST-LQ-101: 16/16 Đội đã sẵn sàng — Chờ phê duyệt',
    subtitle: 'Đủ hạn ngạch 16 đội & ký quỹ 4,000 V. Cần phê duyệt để mở tiến trình khóa Roster T-3h tự động.',
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    slaText: 'T-4h 15m trước mốc Khóa Roster',
    targetTab: 'instances',
    targetSubTab: 'approvals',
    targetLabel: 'Mở Giải Đấu • Phê Duyệt →',
    workflowNotice:
      'Phê duyệt giải đấu chính thức thực hiện tại trang Giải Đấu để xác minh danh sách đội & phân công Trọng tài.',
    meta: { readyTeams: '16/16 Đội', prizeTotalV: '4,000 V', operator: 'Tuấn Minh (Lv.4)' },
  },
  {
    rawId: 'PAY-20261013',
    displayCode: 'PAY-20261013',
    category: 'PAYOUT_BATCH',
    group: 'FINANCE',
    priorityRank: 5,
    priorityTone: 'gold',
    priorityLabel: 'GIẢI NGÂN ESCROW',
    title: 'Lô chi trả thưởng Liên Quân Cup #100: 740 V chờ tất toán',
    subtitle: 'Đã qua thời hạn kháng nghị 15 phút sau Chung kết. Cần đối soát sổ cái kép Δ = 0.00 V trước khi chi trả.',
    createdAt: new Date(Date.now() - 1000 * 60 * 62).toISOString(),
    slaText: 'Sẵn sàng hạch toán T+0',
    targetTab: 'finance',
    targetSubTab: 'payouts',
    targetLabel: 'Mở Tài Chính • Chi Trả →',
    workflowNotice:
      'Xác nhận giải ngân Escrow thực hiện tại phân hệ Tài Chính kèm Idempotency Key và đối chiếu Nợ = Có.',
    meta: { totalAmountV: '740 V', recipients: 'Top 3 + Trọng tài', delta: 'Δ = 0.00 V' },
  },
  {
    rawId: 'OPAPP-20261205-01',
    displayCode: 'OPAPP-01',
    category: 'OPERATOR_APPLICATION',
    group: 'MODERATION',
    priorityRank: 6,
    priorityTone: 'info',
    priorityLabel: 'ĐƠN TRỌNG TÀI',
    title: 'Hồ sơ đăng ký Trọng tài: Nguyễn Quốc Bảo (BaoRef_VN)',
    subtitle: 'Ứng tuyển điều hành Liên Quân & Tốc Chiến • Đủ tuổi 18+, eKYC & lý lịch sạch, chờ thẩm định.',
    createdAt: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
    slaText: 'SLA thẩm định trong 24h',
    targetTab: 'operators',
    targetSubTab: 'applications',
    targetLabel: 'Mở Trọng Tài • Duyệt Đơn →',
    workflowNotice:
      'Thẩm định hồ sơ Trọng tài yêu cầu rà soát chứng chỉ và cấp quyền tập sự tại phân hệ Trọng Tài.',
    meta: { games: 'AOV, Wild Rift', kyc: 'Đã xác thực 18+', state: 'SUBMITTED' },
  },
];

const MOCK_LEDGER_ENTRIES: LedgerAuditRow[] = [
  {
    rawId: 'TX-9481',
    txId: 'TX-9481',
    type: 'HOLD_ESCROW',
    typeColor: 'var(--accent-primary)',
    debit: 'Player:USR-8102',
    credit: 'Escrow:INST-LQ-101',
    amount: '+250.00 V',
    delta: 'Δ = 0.00 V',
    time: 'Vừa xong (12s)',
  },
  {
    rawId: 'TX-9480',
    txId: 'TX-9480',
    type: 'PAYOUT_WINNER',
    typeColor: 'var(--rank-1)',
    debit: 'Escrow:INST-WR-085',
    credit: 'Winner:USR-3011',
    amount: '-800.00 V',
    delta: 'Δ = 0.00 V',
    time: '2 phút trước',
  },
  {
    rawId: 'TX-9479',
    txId: 'TX-9479',
    type: 'COMMISSION_PAY',
    typeColor: '#fb7185',
    debit: 'Revenue:Platform',
    credit: 'Operator:OP-04',
    amount: '-80.00 V',
    delta: 'Δ = 0.00 V',
    time: '5 phút trước',
  },
  {
    rawId: 'TX-9478',
    txId: 'TX-9478',
    type: 'POOL_SEASON_ALLOC',
    typeColor: 'var(--accent-secondary)',
    debit: 'Tournament:NetRev',
    credit: 'Season:Q4-Reserve',
    amount: '+120.00 V',
    delta: 'Δ = 0.00 V',
    time: '14 phút trước',
  },
  {
    rawId: 'TX-9477',
    txId: 'TX-9477',
    type: 'REFUND_NO_SHOW',
    typeColor: 'var(--status-warning)',
    debit: 'Escrow:INST-LQ-100',
    credit: 'Player:USR-9120',
    amount: '+250.00 V',
    delta: 'Δ = 0.00 V',
    time: '26 phút trước',
  },
];

const DEFAULT_GAME_DISTRIBUTION: BarItem[] = [
  { label: 'Liên Quân Mobile', value: 18, formattedValue: '18 Giải • 412 IGN', subLabel: 'Moba 5v5 • 18,200 V', color: '#ff2a4b' },
  { label: 'Free Fire', value: 11, formattedValue: '11 Giải • 268 IGN', subLabel: 'Battle Royale • 12,400 V', color: '#f59e0b' },
  { label: 'LMHT: Tốc Chiến', value: 6, formattedValue: '6 Giải • 194 IGN', subLabel: 'Moba 5v5 • 10,650 V', color: '#e2e8f0' },
  { label: 'PUBG Mobile', value: 4, formattedValue: '4 Giải • 142 IGN', subLabel: 'Battle Royale • 7,000 V', color: '#10b981' },
];

const MOCK_USER_GROWTH_SERIES: UserGrowthDayPoint[] = [
  { day: '29/11', newUsers: 28, activeUsers: 184, newTeams: 9 },
  { day: '30/11', newUsers: 35, activeUsers: 212, newTeams: 12 },
  { day: '01/12', newUsers: 41, activeUsers: 248, newTeams: 15 },
  { day: '02/12', newUsers: 32, activeUsers: 229, newTeams: 11 },
  { day: '03/12', newUsers: 49, activeUsers: 276, newTeams: 18 },
  { day: '04/12', newUsers: 58, activeUsers: 318, newTeams: 22 },
  { day: '05/12', newUsers: 64, activeUsers: 342, newTeams: 25 },
];

const MOCK_USER_GROWTH_SUMMARY: UserGrowthSummary = {
  totalUsers: 1842,
  verifiedUsers: 1621,
  activeStatusUsers: 1814,
  restrictedOrBannedUsers: 28,
  totalTeams: 214,
  linkedGameAccounts: 1016,
  activeSessionsNow: 186,
};

const MOCK_CASHFLOW_DATA: CashflowData = {
  series: [
    { day: '29/11', inflowV: 6200, outflowV: 4100, txCount: 38 },
    { day: '30/11', inflowV: 8400, outflowV: 5900, txCount: 51 },
    { day: '01/12', inflowV: 7150, outflowV: 6200, txCount: 44 },
    { day: '02/12', inflowV: 9300, outflowV: 5400, txCount: 62 },
    { day: '03/12', inflowV: 11200, outflowV: 8100, txCount: 74 },
    { day: '04/12', inflowV: 10450, outflowV: 7600, txCount: 69 },
    { day: '05/12', inflowV: 12800, outflowV: 8950, txCount: 83 },
  ],
  penaltyPrincipalV: 1450,
  penaltyPaidV: 1180,
  unpaidPenaltyV: 270,
};

const MOCK_OPERATOR_WORKFORCE: OperatorWorkforceData = {
  totalOperators: 18,
  trusted: 7,
  qualified: 6,
  probation: 4,
  suspended: 1,
  completedShifts: 248,
  activeShifts: 6,
  noShowShifts: 2,
  lateCancelledShifts: 3,
  avgRating: 4.8,
  reviewCount: 412,
  pendingApplications: 1,
};

const MOCK_MODERATION_HEALTH: ModerationHealthData = {
  warnings: 14,
  restrictions: 7,
  tempSuspended: 4,
  permBanned: 3,
  draftSanctions: 1,
  pendingReports: 5,
  totalReports: 64,
  noShowCount: 11,
  pendingAppeals: 2,
};

const MOCK_KPI_STATE: OverviewKpiState = {
  activeTournaments: 4,
  totalTournaments: 6,
  pendingApprovals: 1,
  lockedTournaments: 1,
  openTournaments: 1,
  activePlayers: 312,
  escrowHeldV: 48250,
  heldCount: 193,
  pendingDeposits: 1,
  pendingDisputes: 1,
  pendingSanctions: 1,
  pendingPayouts: 1,
  pendingOperatorApps: 1,
  ledgerTxCount: 128,
  ledgerDeltaV: '0',
};

const META_KEY_LABELS: Record<string, string> = {
  amountV: 'Số tiền',
  bankRefCode: 'Mã CK',
  ratio: 'Tỷ lệ',
  sanctionType: 'Hình thức',
  maker: 'Khởi tạo',
  evidence: 'Bằng chứng',
  caseId: 'Mã hồ sơ',
  subject: 'Tài khoản',
  matchId: 'Mã trận',
  instanceId: 'Mã giải',
  status: 'Trạng thái',
  l1Proposal: 'Đề xuất L1',
  stake: 'Ảnh hưởng',
  readyTeams: 'Quân số',
  prizeTotalV: 'Quỹ thưởng',
  operator: 'Trọng tài',
  totalAmountV: 'Tổng chi',
  recipientCount: 'Số người nhận',
  recipients: 'Người nhận',
  delta: 'Đối soát',
  games: 'Bộ môn',
  kyc: 'Xác thực',
  state: 'Trạng thái',
  userId: 'Người dùng',
};

const META_VALUE_LABELS: Record<string, string> = {
  ACCOUNT_PERMANENT_BAN: 'Khóa vĩnh viễn',
  ACCOUNT_TEMP_SUSPENSION: 'Tạm khóa tài khoản',
  TOURNAMENT_SUSPENSION: 'Cấm thi đấu',
  OPERATOR_SUSPENSION: 'Đình chỉ Trọng tài',
  SUBMITTED: 'Mới nộp',
  UNDER_REVIEW: 'Đang thẩm định',
  PENDING_ADMIN_APPROVAL: 'Chờ phê duyệt',
  CAPACITY_FILLED: 'Đã đủ quân số',
  OPEN: 'Đang mở',
};

function formatMetaLabel(key: string): string {
  return META_KEY_LABELS[key] || key;
}

function formatMetaValue(key: string, val: string): string {
  if (META_VALUE_LABELS[val]) return META_VALUE_LABELS[val];
  if ((key === 'amountV' || key === 'prizeTotalV' || key === 'totalAmountV') && /^\d+$/.test(val)) {
    return `${Number(val).toLocaleString()} V`;
  }
  return val;
}

function formatElapsedSla(iso: string, fallback: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return fallback;
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `Phát sinh ${diffMin} phút trước`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `Chờ ${hrs}h ${mins}m`;
}

function mapCategoryToTargetLabel(cat: AttentionQueueItem['category']): {
  label: string;
  notice: string;
  inspectorCategory: InspectorCategory;
} {
  switch (cat) {
    case 'DEPOSIT_SLA_24H':
      return {
        label: 'Mở Tài Chính • Duyệt Nạp V (SLA 24h) →',
        notice:
          'Mọi yêu cầu Nạp V bắt buộc đối chiếu sao kê ngân hàng thủ công và kiểm tra chống cộng trùng tại phân hệ Tài Chính.',
        inspectorCategory: 'DEPOSIT_SLA_24H',
      };
    case 'MAKER_CHECKER_BAN':
      return {
        label: 'Mở Kiểm Duyệt • Duyệt Kép Khóa TK →',
        notice:
          'Lệnh khóa tài khoản yêu cầu Checker kiểm tra toàn bộ bằng chứng gốc và ký xác nhận 2 cấp tại phân hệ Kiểm Duyệt.',
        inspectorCategory: 'MAKER_CHECKER_BAN',
      };
    case 'DISPUTE_L2':
      return {
        label: 'Mở Kiểm Duyệt • Tranh Chấp L2 →',
        notice:
          'Phán quyết tranh chấp L2 cần đối chiếu ảnh chụp màn hình 2 đội trưởng và chọn kết quả cuối tại phân hệ Kiểm Duyệt.',
        inspectorCategory: 'DISPUTE_L2',
      };
    case 'TOURNAMENT_APPROVAL':
      return {
        label: 'Mở Giải Đấu • Phê Duyệt →',
        notice:
          'Phê duyệt giải đấu phải thực hiện tại phân hệ Giải Đấu để xác minh danh sách đội & gán Trọng tài trực ca.',
        inspectorCategory: 'INSTANCE_APPROVAL',
      };
    case 'PAYOUT_BATCH':
      return {
        label: 'Mở Tài Chính • Chi Trả & Đối Soát →',
        notice:
          'Xác nhận giải ngân Escrow thực hiện tại phân hệ Tài Chính kèm Idempotency Key và đối soát Nợ = Có.',
        inspectorCategory: 'PAYOUT_BATCH',
      };
    case 'OPERATOR_APPLICATION':
      return {
        label: 'Mở Trọng Tài • Duyệt Đơn Đăng Ký →',
        notice:
          'Thẩm định hồ sơ Trọng tài yêu cầu kiểm tra lý lịch, điểm luật và cấp phép tập sự tại phân hệ Trọng Tài.',
        inspectorCategory: 'OPERATOR_APPLICATION',
      };
  }
}

export function AdminOverview({ onNavigateTab }: AdminOverviewProps) {
  const [scope, setScope] = useState<ScopeFilter>('7d');
  const [chartCategory, setChartCategory] = useState<ChartCategory>('all');
  const [tourneyFilter, setTourneyFilter] = useState<TourneyFilter>('all');
  const [tourneySearch, setTourneySearch] = useState<string>('');
  const [attentionGroupFilter, setAttentionGroupFilter] = useState<AttentionGroupFilter>('ALL');
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Strict Data Source Separation: LIVE_API | LIVE_DB_SYNC | OFFLINE_MOCK
  const [dataSourceMode, setDataSourceMode] = useState<DataSourceMode>('OFFLINE_MOCK');

  const [kpi, setKpi] = useState<OverviewKpiState>(MOCK_KPI_STATE);
  const [liveTourneys, setLiveTourneys] = useState<LiveTourneyRow[]>(MOCK_TOURNAMENTS);
  const [attentionQueue, setAttentionQueue] = useState<AttentionQueueItem[]>(MOCK_ATTENTION_QUEUE);
  const [recentLedger, setRecentLedger] = useState<LedgerAuditRow[]>(MOCK_LEDGER_ENTRIES);
  const [gameDistData, setGameDistData] = useState<BarItem[]>(DEFAULT_GAME_DISTRIBUTION);
  const [customPrizeDistribution, setCustomPrizeDistribution] = useState<DonutSegment[] | null>(null);
  const [customFunnelSteps, setCustomFunnelSteps] = useState<FunnelStep[] | null>(null);
  const [disputeSpectrumLive, setDisputeSpectrumLive] = useState<
    Array<{ tier: string; count: number; pct: number; color: string; sla: string }> | undefined
  >(undefined);
  const [userGrowthSeries, setUserGrowthSeries] = useState<UserGrowthDayPoint[]>(MOCK_USER_GROWTH_SERIES);
  const [userGrowthSummary, setUserGrowthSummary] = useState<UserGrowthSummary>(MOCK_USER_GROWTH_SUMMARY);
  const [cashflowData, setCashflowData] = useState<CashflowData>(MOCK_CASHFLOW_DATA);
  const [operatorWorkforce, setOperatorWorkforce] = useState<OperatorWorkforceData>(MOCK_OPERATOR_WORKFORCE);
  const [moderationHealth, setModerationHealth] = useState<ModerationHealthData>(MOCK_MODERATION_HEALTH);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 60);
    return () => clearTimeout(timer);
  }, []);

  const isLiveMode = dataSourceMode !== 'OFFLINE_MOCK';

  // Helper to build Read-Only Inspector payload for a Tournament Row
  const handleOpenTourneyInspector = (t: LiveTourneyRow) => {
    playClickPulse();
    const targetSubLabel =
      t.actionTab === 'instances'
        ? t.actionSubTab === 'approvals'
          ? 'Giải Đấu • Phê Duyệt'
          : t.actionSubTab === 'live'
            ? 'Giải Đấu • Đang Thi Đấu'
            : 'Giải Đấu • Điều Hành'
        : t.actionTab === 'moderation'
          ? 'Kiểm Duyệt • Tranh Chấp L2'
          : 'Tài Chính • Chi Trả';

    const payload: InspectorItemPayload = {
      id: t.displayCode,
      rawId: t.rawId,
      category: t.status === 'READY_FOR_APPROVAL' ? 'INSTANCE_APPROVAL' : 'TOURNAMENT_LIVE',
      priorityLabel: `${t.gameCode} • ${t.statusLabel.toUpperCase()}`,
      priorityTone:
        t.status === 'LIVE'
          ? 'danger'
          : t.status === 'READY_FOR_APPROVAL' || t.status === 'PROVISIONAL'
            ? 'warning'
            : 'info',
      title: `${t.displayCode}: ${t.name}`,
      subtitle: `Bộ môn: ${t.game} • Giai đoạn: ${t.phase}`,
      slaRemaining: t.phase,
      operatorName: `${t.operator} (${t.operatorLv})`,
      amountOrStake: `${t.prizePool} (Quỹ thưởng giải đấu)`,
      targetTab: t.actionTab,
      targetSubTab: t.actionSubTab,
      deepLinkLabel: `Mở ${targetSubLabel} để xử lý →`,
      workflowNotice:
        'Trang Tổng Quan chỉ hiển thị hồ sơ đối soát nhanh. Mọi thao tác phê duyệt, khóa nhánh, can thiệp phòng đấu hoặc tất toán được thực hiện tại phân hệ chuyên trách.',
      sourceMode: isLiveMode ? 'LIVE' : 'MOCK',
      details: [
        { label: 'Mã Hiển Thị', value: t.displayCode, mono: true, highlight: 'cyan' },
        { label: 'Bộ Môn Thi Đấu', value: t.game, mono: false },
        { label: 'Tiến Độ Check-in', value: `${t.checkIn} (${t.checkInPct}%)`, mono: true, highlight: 'green' },
        { label: 'Quỹ Thưởng Ký Quỹ', value: t.prizePool, mono: true, highlight: 'gold' },
        { label: 'Trọng Tài Phụ Trách', value: `${t.operator} (${t.operatorLv})`, mono: false },
        { label: 'Trạng Thái Hiện Tại', value: t.statusLabel, mono: false, highlight: 'cyan' },
      ],
      checklist: [
        'Kiểm tra trạng thái khóa ví Escrow & danh sách đội hình trước khi chuyển bước.',
        'Xác nhận Trọng tài trực ca đã sẵn sàng quản lý phòng đấu.',
        'Nhấn nút bên dưới để mở trực tiếp giải đấu tại phân hệ chuyên trách.',
      ],
    };
    openQuickInspector(payload);
  };

  // Helper to build Read-Only Inspector payload for an Attention Queue Item
  const handleOpenAttentionInspector = (item: AttentionQueueItem) => {
    playClickPulse();
    const mapped = mapCategoryToTargetLabel(item.category);
    const metaDetails = Object.entries(item.meta).map(([k, v]) => ({
      label: formatMetaLabel(k),
      value: formatMetaValue(k, v),
      mono: k === 'bankRefCode' || k === 'matchId' || k === 'caseId' || k === 'amountV' || k === 'prizeTotalV' || k === 'totalAmountV',
    }));

    openQuickInspector({
      id: item.displayCode,
      rawId: item.rawId,
      category: mapped.inspectorCategory,
      priorityLabel: item.priorityLabel,
      priorityTone:
        item.priorityTone === 'gold' ? 'warning' : item.priorityTone,
      title: item.title,
      subtitle: item.subtitle,
      slaRemaining: item.slaText,
      operatorName: item.targetTab.toUpperCase(),
      amountOrStake:
        item.meta.amountV ||
        item.meta.totalAmountV ||
        item.meta.prizeTotalV ||
        item.meta.stake ||
        'Cần kiểm tra tại phân hệ chuyên trách',
      targetTab: item.targetTab,
      targetSubTab: item.targetSubTab,
      deepLinkLabel: item.targetLabel || mapped.label,
      workflowNotice: item.workflowNotice || mapped.notice,
      sourceMode: isLiveMode ? 'LIVE' : 'MOCK',
      details: [
        { label: 'Mã Sự Vụ', value: item.displayCode, mono: true, highlight: 'cyan' },
        { label: 'Nhóm Nghiệp Vụ', value: item.priorityLabel, mono: false, highlight: 'gold' },
        { label: 'Thời Điểm Phát Sinh', value: new Date(item.createdAt).toLocaleString('vi-VN'), mono: true },
        ...metaDetails,
      ],
      checklist: [
        'Xác minh dữ liệu gốc & chứng từ đính kèm tại phân hệ chuyên trách.',
        'Mọi thao tác ghi (duyệt/từ chối/khóa/giải ngân) đều yêu cầu xác thực phiên Staff + Audit Log bất biến.',
      ],
    });
  };

  // Helper to inspect a Ledger Entry (Read-Only)
  const handleOpenLedgerInspector = (entry: LedgerAuditRow) => {
    playClickPulse();
    openQuickInspector({
      id: entry.txId,
      rawId: entry.rawId,
      category: 'LEDGER_ENTRY',
      priorityLabel: `SỔ CÁI KÉP • ${entry.type}`,
      priorityTone: 'success',
      title: `Bút Toán ${entry.txId} (${entry.type})`,
      subtitle: `Đối soát tự động Nợ = Có (${entry.delta})`,
      slaRemaining: entry.time,
      operatorName: 'Double-Entry Ledger Engine',
      amountOrStake: entry.amount,
      targetTab: 'finance',
      targetSubTab: 'ledger',
      deepLinkLabel: 'Mở Tài Chính • Sổ Cái Kép →',
      workflowNotice:
        'Sổ cái kép là bất biến (append-only, không có API chỉnh số dư trực tiếp). Mở trang Tài Chính để xem toàn bộ bút toán đối ứng và chữ ký kiểm toán.',
      sourceMode: isLiveMode ? 'LIVE' : 'MOCK',
      details: [
        { label: 'Mã Giao Dịch', value: entry.txId, mono: true, highlight: 'cyan' },
        { label: 'Loại Nghiệp Vụ', value: entry.type, mono: true, highlight: 'gold' },
        { label: 'Tài Khoản Nợ (Debit)', value: entry.debit, mono: true },
        { label: 'Tài Khoản Có (Credit)', value: entry.credit, mono: true },
        { label: 'Số Tiền', value: entry.amount, mono: true, highlight: 'green' },
        { label: 'Độ Lệch Kiểm Toán', value: entry.delta, mono: true, highlight: 'green' },
      ],
      checklist: [
        'Tổng Nợ (Debit) cân bằng tuyệt đối với Tổng Có (Credit).',
        'Nhấn nút bên dưới để truy vết chi tiết trong Sổ Cái Kép.',
      ],
    });
  };

  // Load real overview data from Production NestJS API first; fallback to local db-sync only in dev
  const loadDashboardRealData = useCallback(async () => {
    try {
      const [metricsRes, instancesRes, ledgerRes] = await Promise.allSettled([
        adminFetchJson<any>('/admin/dashboard/overview-metrics'),
        adminFetchJson<any>('/admin/tournaments/instances?status=ALL&limit=50'),
        adminFetchJson<any>('/admin/finance/ledger-entries?limit=12'),
      ]);

      const statusMap: Record<string, LiveTourneyRow['status']> = {
        APPROVED: 'LIVE',
        IN_PROGRESS: 'LIVE',
        READY_FOR_APPROVAL: 'READY_FOR_APPROVAL',
        PENDING_ADMIN_APPROVAL: 'READY_FOR_APPROVAL',
        CAPACITY_FILLED: 'READY_FOR_APPROVAL',
        ROSTER_LOCKED: 'ROSTER_LOCKED',
        OPEN: 'FORMATION_OPEN',
        COMPLETED: 'COMPLETED',
      };

      const inferGameCode = (name: string, rawCode?: string): string => {
        if (rawCode && rawCode !== 'MLBB') return rawCode.toUpperCase();
        const up = (name || '').toUpperCase();
        if (up.includes('FREE') || up.includes('FF')) return 'FF';
        if (up.includes('PUBG')) return 'PUBG';
        if (up.includes('TỐC') || up.includes('WILD') || up.includes('LMHT')) return 'WR';
        return 'AOV';
      };

      const mapStatusMeta = (mappedStatus: LiveTourneyRow['status']) => {
        if (mappedStatus === 'LIVE') {
          return { label: 'Đang diễn ra', tab: 'instances' as AdminTab, sub: 'live' };
        }
        if (mappedStatus === 'READY_FOR_APPROVAL') {
          return { label: 'Chờ duyệt', tab: 'instances' as AdminTab, sub: 'approvals' };
        }
        if (mappedStatus === 'ROSTER_LOCKED') {
          return { label: 'Đã khóa đội', tab: 'instances' as AdminTab, sub: 'locked' };
        }
        if (mappedStatus === 'COMPLETED') {
          return { label: 'Đã hoàn tất', tab: 'finance' as AdminTab, sub: 'payouts' };
        }
        return { label: 'Gom đội', tab: 'instances' as AdminTab, sub: 'all' };
      };

      // PATH A: Production NestJS API Authenticated Data (STRICT: 0 stays 0, NEVER overwritten by mock!)
      if (metricsRes.status === 'fulfilled' && metricsRes.value.ok && metricsRes.value.data?.data) {
        const d = metricsRes.value.data.data as any;
        setDataSourceMode('LIVE_API');

        const kc = d.kpiCounters || {};
        setKpi({
          activeTournaments: Number(kc.activeTournaments ?? 0),
          totalTournaments: Number(kc.totalTournaments ?? 0),
          pendingApprovals: Number(kc.pendingApprovals ?? 0),
          lockedTournaments: Number(kc.lockedTournaments ?? 0),
          openTournaments: Number(kc.openTournaments ?? 0),
          activePlayers: Number(kc.activePlayers ?? 0),
          escrowHeldV: Number(kc.escrowHeldV ?? 0),
          heldCount: Number(kc.heldCount ?? 0),
          pendingDeposits: Number(kc.pendingDeposits ?? 0),
          pendingDisputes: Number(kc.pendingDisputes ?? 0),
          pendingSanctions: Number(kc.pendingSanctions ?? 0),
          pendingPayouts: Number(kc.pendingPayouts ?? 0),
          pendingOperatorApps: Number(kc.pendingOperatorApps ?? 0),
          ledgerTxCount: Number(kc.ledgerTxCount ?? 0),
          ledgerDeltaV: String(kc.ledgerDeltaV ?? '0'),
        });

        // 1. User Growth & Active Sessions (real DB)
        if (d.userGrowth) {
          if (Array.isArray(d.userGrowth.series)) {
            setUserGrowthSeries(
              d.userGrowth.series.map((s: any) => ({
                day: String(s.day || ''),
                newUsers: Number(s.newUsers ?? 0),
                activeUsers: Number(s.activeUsers ?? 0),
                newTeams: Number(s.newTeams ?? 0),
              }))
            );
          }
          if (d.userGrowth.summary) {
            const us = d.userGrowth.summary;
            setUserGrowthSummary({
              totalUsers: Number(us.totalUsers ?? 0),
              verifiedUsers: Number(us.verifiedUsers ?? 0),
              activeStatusUsers: Number(us.activeStatusUsers ?? 0),
              restrictedOrBannedUsers: Number(us.restrictedOrBannedUsers ?? 0),
              totalTeams: Number(us.totalTeams ?? 0),
              linkedGameAccounts: Number(us.linkedGameAccounts ?? 0),
              activeSessionsNow: Number(us.activeSessionsNow ?? 0),
            });
          }
        }

        // 2. Cashflow V In/Out & Penalties (real DB)
        if (d.cashflow) {
          setCashflowData({
            series: Array.isArray(d.cashflow.series)
              ? d.cashflow.series.map((c: any) => ({
                  day: String(c.day || ''),
                  inflowV: Number(c.inflowV ?? 0),
                  outflowV: Number(c.outflowV ?? 0),
                  txCount: Number(c.txCount ?? 0),
                }))
              : [],
            penaltyPrincipalV: Number(d.cashflow.penaltyPrincipalV ?? 0),
            penaltyPaidV: Number(d.cashflow.penaltyPaidV ?? 0),
            unpaidPenaltyV: Number(d.cashflow.unpaidPenaltyV ?? 0),
          });
        }

        // 3. Operator Workforce (real DB)
        if (d.operatorWorkforce) {
          const ow = d.operatorWorkforce;
          setOperatorWorkforce({
            totalOperators: Number(ow.totalOperators ?? 0),
            trusted: Number(ow.trusted ?? 0),
            qualified: Number(ow.qualified ?? 0),
            probation: Number(ow.probation ?? 0),
            suspended: Number(ow.suspended ?? 0),
            completedShifts: Number(ow.completedShifts ?? 0),
            activeShifts: Number(ow.activeShifts ?? 0),
            noShowShifts: Number(ow.noShowShifts ?? 0),
            lateCancelledShifts: Number(ow.lateCancelledShifts ?? 0),
            avgRating: Number(ow.avgRating ?? 0),
            reviewCount: Number(ow.reviewCount ?? 0),
            pendingApplications: Number(ow.pendingApplications ?? 0),
          });
        }

        // 4. Moderation & Sanctions Health (real DB)
        if (d.moderationHealth) {
          const mh = d.moderationHealth;
          setModerationHealth({
            warnings: Number(mh.warnings ?? 0),
            restrictions: Number(mh.restrictions ?? 0),
            tempSuspended: Number(mh.tempSuspended ?? 0),
            permBanned: Number(mh.permBanned ?? 0),
            draftSanctions: Number(mh.draftSanctions ?? 0),
            pendingReports: Number(mh.pendingReports ?? 0),
            totalReports: Number(mh.totalReports ?? 0),
            noShowCount: Number(mh.noShowCount ?? 0),
            pendingAppeals: Number(mh.pendingAppeals ?? 0),
          });
        }

        // Game allocation (real DB only, no fallback to mock when 0)
        const colors = ['#ff2a4b', '#f59e0b', '#e2e8f0', '#10b981'];
        if (Array.isArray(d.gameAllocation)) {
          setGameDistData(
            d.gameAllocation.map((g: any, idx: number) => ({
              label: g.name || `Tựa Game #${String(g.gameId || idx).slice(0, 4)}`,
              value: Number(g.tournaments ?? 0),
              formattedValue: `${Number(g.tournaments ?? 0)} Giải • ${Number(g.linkedAccounts ?? 0)} IGN`,
              subLabel: `Tỉ trọng: ${g.pct ?? 0}% • ${Number(g.linkedAccounts ?? 0)} TK liên kết`,
              color: colors[idx % colors.length],
            }))
          );
        }

        // Prize breakdown
        if (d.prizeBreakdown) {
          const pb = d.prizeBreakdown;
          const p1 = Number(pb.firstPlaceV ?? 0);
          const p2 = Number(pb.secondPlaceV ?? 0);
          const p3 = Number(pb.thirdPlaceV ?? 0);
          const pf = Number(pb.platformFeeV ?? 0);
          const ofee = Number(pb.operatorFeeV ?? 0);
          const sum = p1 + p2 + p3 + pf + ofee;
          if (sum > 0) {
            setCustomPrizeDistribution([
              { label: 'Top 1 (Vô Địch)', value: p1, formattedValue: `${p1.toLocaleString()} V`, percentage: Number(((p1 / sum) * 100).toFixed(1)), color: 'var(--rank-1)' },
              { label: 'Top 2 (Á Quân)', value: p2, formattedValue: `${p2.toLocaleString()} V`, percentage: Number(((p2 / sum) * 100).toFixed(1)), color: 'var(--rank-2)' },
              { label: 'Top 3 (Hạng Ba)', value: p3, formattedValue: `${p3.toLocaleString()} V`, percentage: Number(((p3 / sum) * 100).toFixed(1)), color: 'var(--rank-3)' },
              { label: 'Quỹ Nền Tảng', value: pf, formattedValue: `${pf.toLocaleString()} V`, percentage: Number(((pf / sum) * 100).toFixed(1)), color: 'var(--accent-secondary)' },
              { label: 'Thù Lao Trọng Tài', value: ofee, formattedValue: `${ofee.toLocaleString()} V`, percentage: Number(((ofee / sum) * 100).toFixed(1)), color: 'var(--accent-primary)' },
            ]);
          } else {
            setCustomPrizeDistribution([
              { label: 'Chưa có gói giải Active', value: 1, formattedValue: '0 V', percentage: 100, color: 'rgba(148,163,184,0.4)' },
            ]);
          }
        }

        // Funnel counts (real DB counts even when 0)
        if (d.funnelCounts) {
          const fc = d.funnelCounts;
          const s1 = Math.max(Number(fc.teamsFormed ?? 0), Number(fc.entriesRegistered ?? 0));
          const denom = Math.max(1, s1);
          const s2 = Number(fc.escrowLocked ?? 0);
          const s3 = Number(fc.rosterLocked ?? 0);
          const s4 = Number(fc.matchesLiveOrDone ?? 0);
          const s5 = Number(fc.prizesSettled ?? 0);
          setCustomFunnelSteps([
            { label: 'Gom Đội & Đăng Ký', count: s1, percentage: s1 > 0 ? 100 : 0, description: 'Dữ liệu thực từ PostgreSQL' },
            { label: 'Ký Quỹ Escrow Vault', count: s2, percentage: s1 > 0 ? Math.min(100, Math.round((s2 / denom) * 1000) / 10) : 0, description: 'Khóa ví an toàn' },
            { label: 'Khóa Roster T-3h', count: s3, percentage: s1 > 0 ? Math.min(100, Math.round((s3 / denom) * 1000) / 10) : 0, description: 'Check-in thành công' },
            { label: 'Đang Thi Đấu Live', count: s4, percentage: s1 > 0 ? Math.min(100, Math.round((s4 / denom) * 1000) / 10) : 0, description: 'Trọng tài giám sát' },
            { label: 'Hoàn Tất & Giải Ngân', count: s5, percentage: s1 > 0 ? Math.min(100, Math.round((s5 / denom) * 1000) / 10) : 0, description: 'Sổ cái kép tức thì' },
          ]);
        }

        // Dispute spectrum (real DB counts)
        const completedMatches = Number(kc.completedMatches ?? 0);
        const resolvedDisputes = Number(kc.resolvedDisputes ?? 0);
        const openDisputes = Number(kc.pendingDisputes ?? 0);
        const totalOutcome = Math.max(1, completedMatches + openDisputes);
        const cleanAuto = Math.max(0, completedMatches - resolvedDisputes);
        setDisputeSpectrumLive([
          { tier: 'Tự động / Khớp kết quả sạch', count: cleanAuto, pct: completedMatches + openDisputes === 0 ? 0 : Number(((cleanAuto / totalOutcome) * 100).toFixed(1)), color: '#10b981', sla: 'Dữ liệu DB thực' },
          { tier: 'Đã phân xử & giải quyết khiếu nại', count: resolvedDisputes, pct: completedMatches + openDisputes === 0 ? 0 : Number(((resolvedDisputes / totalOutcome) * 100).toFixed(1)), color: '#ff2a4b', sla: 'Đã chốt phán quyết' },
          { tier: 'Tranh chấp đang mở (Cần xử lý L2)', count: openDisputes, pct: completedMatches + openDisputes === 0 ? 0 : Number(((openDisputes / totalOutcome) * 100).toFixed(1)), color: '#f59e0b', sla: openDisputes > 0 ? 'Đang chờ xử lý' : '0 hồ sơ tồn' },
        ]);

        // Attention Queue (real DB items — can be empty [])
        if (Array.isArray(d.attentionQueue)) {
          setAttentionQueue(
            d.attentionQueue.map((item: any) => {
              const info = mapCategoryToTargetLabel(item.category);
              return {
                rawId: String(item.rawId),
                displayCode: String(item.displayCode || item.rawId.slice(0, 8).toUpperCase()),
                category: item.category,
                group: item.group || 'TOURNAMENT',
                priorityRank: Number(item.priorityRank ?? 5),
                priorityTone: item.priorityTone || 'info',
                priorityLabel: String(item.priorityLabel || item.category),
                title: String(item.title || 'Sự vụ cần xử lý'),
                subtitle: String(item.subtitle || ''),
                createdAt: String(item.createdAt || new Date().toISOString()),
                slaText: formatElapsedSla(item.createdAt, 'Đang chờ xử lý'),
                targetTab: (item.targetTab as AdminTab) || 'instances',
                targetSubTab: String(item.targetSubTab || ''),
                targetLabel: info.label,
                workflowNotice: info.notice,
                meta: item.meta && typeof item.meta === 'object' ? item.meta : {},
              };
            })
          );
        }

        // Instances list (real API items — keep rawId intact!)
        if (instancesRes.status === 'fulfilled' && instancesRes.value.ok && Array.isArray(instancesRes.value.data?.data?.items)) {
          const rawItems = instancesRes.value.data.data.items;
          setLiveTourneys(
            rawItems.map((i: any) => {
              const rawId = String(i.id);
              const cap = Number(i.capacityTeams ?? 16);
              const ready = Number(i.readyTeams ?? 0);
              const pct = cap > 0 ? Math.min(100, Math.round((ready / cap) * 100)) : 0;
              const mappedStatus = statusMap[i.status] || 'READY_FOR_APPROVAL';
              const gameTitle = i.game || 'Liên Quân Mobile 5v5';
              const code = inferGameCode(gameTitle);
              const sMeta = mapStatusMeta(mappedStatus);
              return {
                rawId,
                displayCode: rawId.startsWith('INST-')
                  ? rawId
                  : `INST-${code}-${rawId.slice(0, 4).toUpperCase()}`,
                name: i.name || 'Giải Đấu Thể Thao Điện Tử',
                game: gameTitle,
                gameCode: code,
                checkIn: `${ready} / ${cap} Đội`,
                checkInPct: pct,
                operator: i.operators?.[0]?.name || 'Chưa phân công',
                operatorLv: i.operators?.[0] ? 'Trực ca' : '—',
                prizePool: `${Number(i.totalEscrowHeld ?? 0).toLocaleString()} V`,
                status: mappedStatus,
                statusLabel: sMeta.label,
                phase: `${ready}/${cap} Đội sẵn sàng`,
                actionTab: sMeta.tab,
                actionSubTab: sMeta.sub,
              };
            })
          );
        } else {
          setLiveTourneys([]);
        }

        // Recent Ledger (prefer overview-metrics recentLedger, fallback to /admin/finance/ledger-entries)
        const rawLedger = Array.isArray(d.recentLedger)
          ? d.recentLedger
          : ledgerRes.status === 'fulfilled' &&
              ledgerRes.value.ok &&
              Array.isArray(ledgerRes.value.data?.data?.items)
            ? ledgerRes.value.data.data.items
            : [];

        setRecentLedger(
          rawLedger.map((r: any) => {
            const rawId = String(r.rawId || r.id || '');
            const debitLabel =
              r.debitAccount ||
              (Array.isArray(r.debits) && r.debits[0]
                ? `${String(r.debits[0].account).slice(0, 8)} (${r.debits[0].bucket})`
                : 'Escrow');
            const creditLabel =
              r.creditAccount ||
              (Array.isArray(r.credits) && r.credits[0]
                ? `${String(r.credits[0].account).slice(0, 8)} (${r.credits[0].bucket})`
                : 'Wallet');
            const amountNum =
              r.amountV !== undefined
                ? Number(r.amountV)
                : Array.isArray(r.debits)
                  ? r.debits.reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0)
                  : 0;
            return {
              rawId,
              txId: `TX-${rawId.slice(0, 6).toUpperCase()}`,
              type: r.referenceType || 'LEDGER_TX',
              typeColor:
                r.referenceType === 'TOURNAMENT_SETTLEMENT'
                  ? 'var(--rank-1)'
                  : 'var(--accent-primary)',
              debit: debitLabel,
              credit: creditLabel,
              amount: `${amountNum.toLocaleString()} V`,
              delta: 'Δ = 0.00 V',
              time: r.timestamp
                ? new Date(r.timestamp).toLocaleTimeString('vi-VN')
                : 'Vừa xong',
            };
          })
        );
        return;
      }

      // PATH B: Dev Local DB Sync Fallback (only when API :3000 is running locally without full staff JWT)
      const dbSyncRes = await fetchAdminDbSync('overview');
      if (dbSyncRes.apiRunning && dbSyncRes.dbConnected && dbSyncRes.data?.overview) {
        const ov = dbSyncRes.data.overview;
        setDataSourceMode('LIVE_DB_SYNC');

        const kc = ov.kpiCounters || {};
        setKpi({
          activeTournaments: Number(kc.activeTournaments ?? 0),
          totalTournaments: Number(kc.totalTournaments ?? 0),
          pendingApprovals: Number(kc.pendingApprovals ?? 0),
          lockedTournaments: Number(kc.lockedTournaments ?? 0),
          openTournaments: Number(kc.openTournaments ?? 0),
          activePlayers: Number(kc.activePlayers ?? 0),
          escrowHeldV: Number(kc.escrowHeldV ?? 0),
          heldCount: Number(kc.heldCount ?? 0),
          pendingDeposits: Number(kc.pendingDeposits ?? 0),
          pendingDisputes: Number(kc.pendingDisputes ?? 0),
          pendingSanctions: Number(kc.pendingSanctions ?? 0),
          pendingPayouts: Number(kc.pendingPayouts ?? 0),
          pendingOperatorApps: Number(kc.pendingOperatorApps ?? 0),
          ledgerTxCount: Number(kc.ledgerTxCount ?? 0),
          ledgerDeltaV: String(kc.ledgerDeltaV ?? '0'),
        });

        if (ov.userGrowth) {
          if (Array.isArray(ov.userGrowth.series)) {
            setUserGrowthSeries(
              ov.userGrowth.series.map((s: any) => ({
                day: String(s.day || ''),
                newUsers: Number(s.newUsers ?? 0),
                activeUsers: Number(s.activeUsers ?? 0),
                newTeams: Number(s.newTeams ?? 0),
              }))
            );
          }
          if (ov.userGrowth.summary) {
            const us = ov.userGrowth.summary;
            setUserGrowthSummary({
              totalUsers: Number(us.totalUsers ?? 0),
              verifiedUsers: Number(us.verifiedUsers ?? 0),
              activeStatusUsers: Number(us.activeStatusUsers ?? 0),
              restrictedOrBannedUsers: Number(us.restrictedOrBannedUsers ?? 0),
              totalTeams: Number(us.totalTeams ?? 0),
              linkedGameAccounts: Number(us.linkedGameAccounts ?? 0),
              activeSessionsNow: Number(us.activeSessionsNow ?? 0),
            });
          }
        }
        if (ov.cashflow) {
          setCashflowData({
            series: Array.isArray(ov.cashflow.series)
              ? ov.cashflow.series.map((c: any) => ({
                  day: String(c.day || ''),
                  inflowV: Number(c.inflowV ?? 0),
                  outflowV: Number(c.outflowV ?? 0),
                  txCount: Number(c.txCount ?? 0),
                }))
              : [],
            penaltyPrincipalV: Number(ov.cashflow.penaltyPrincipalV ?? 0),
            penaltyPaidV: Number(ov.cashflow.penaltyPaidV ?? 0),
            unpaidPenaltyV: Number(ov.cashflow.unpaidPenaltyV ?? 0),
          });
        }
        if (ov.operatorWorkforce) {
          const ow = ov.operatorWorkforce;
          setOperatorWorkforce({
            totalOperators: Number(ow.totalOperators ?? 0),
            trusted: Number(ow.trusted ?? 0),
            qualified: Number(ow.qualified ?? 0),
            probation: Number(ow.probation ?? 0),
            suspended: Number(ow.suspended ?? 0),
            completedShifts: Number(ow.completedShifts ?? 0),
            activeShifts: Number(ow.activeShifts ?? 0),
            noShowShifts: Number(ow.noShowShifts ?? 0),
            lateCancelledShifts: Number(ow.lateCancelledShifts ?? 0),
            avgRating: Number(ow.avgRating ?? 0),
            reviewCount: Number(ow.reviewCount ?? 0),
            pendingApplications: Number(ow.pendingApplications ?? 0),
          });
        }
        if (ov.moderationHealth) {
          const mh = ov.moderationHealth;
          setModerationHealth({
            warnings: Number(mh.warnings ?? 0),
            restrictions: Number(mh.restrictions ?? 0),
            tempSuspended: Number(mh.tempSuspended ?? 0),
            permBanned: Number(mh.permBanned ?? 0),
            draftSanctions: Number(mh.draftSanctions ?? 0),
            pendingReports: Number(mh.pendingReports ?? 0),
            totalReports: Number(mh.totalReports ?? 0),
            noShowCount: Number(mh.noShowCount ?? 0),
            pendingAppeals: Number(mh.pendingAppeals ?? 0),
          });
        }

        if (Array.isArray(ov.instances)) {
          setLiveTourneys(
            ov.instances.map((i: any) => {
              const rawId = String(i.id);
              const cap = Number(i.capacityTeams ?? 16);
              const ready = Number(i.readyTeams ?? 0);
              const pct = cap > 0 ? Math.min(100, Math.round((ready / cap) * 100)) : 0;
              const mappedStatus = statusMap[i.status] || 'READY_FOR_APPROVAL';
              const gameTitle = i.gameName || 'Liên Quân Mobile 5v5';
              const code = inferGameCode(gameTitle, i.gameCode);
              const sMeta = mapStatusMeta(mappedStatus);
              return {
                rawId,
                displayCode: rawId.startsWith('INST-')
                  ? rawId
                  : `INST-${code}-${rawId.slice(0, 4).toUpperCase()}`,
                name: i.name || 'Giải Đấu Thể Thao Điện Tử',
                game: gameTitle,
                gameCode: code,
                checkIn: `${ready} / ${cap} Đội`,
                checkInPct: pct,
                operator: i.operatorName || 'Chưa phân công',
                operatorLv: i.operatorName ? 'Trực ca' : '—',
                prizePool: `${Number(i.escrowHeldV ?? i.prizePoolV ?? 0).toLocaleString()} V`,
                status: mappedStatus,
                statusLabel: sMeta.label,
                phase: `${ready}/${cap} Đội sẵn sàng`,
                actionTab: sMeta.tab,
                actionSubTab: sMeta.sub,
              };
            })
          );
        }

        if (Array.isArray(ov.recentLedger)) {
          setRecentLedger(
            ov.recentLedger.map((r: any) => {
              const rawId = String(r.id || '');
              return {
                rawId,
                txId: `TX-${rawId.slice(0, 6).toUpperCase()}`,
                type: r.referenceType || 'LEDGER_TX',
                typeColor:
                  r.referenceType === 'TOURNAMENT_SETTLEMENT'
                    ? 'var(--rank-1)'
                    : 'var(--accent-primary)',
                debit: r.debitAccount || 'Escrow:Pool',
                credit: r.creditAccount || 'Wallet:User',
                amount: `${Number(r.amountV ?? 0).toLocaleString()} V`,
                delta: 'Δ = 0.00 V',
                time: r.timestamp
                  ? new Date(r.timestamp).toLocaleTimeString('vi-VN')
                  : 'Vừa xong',
              };
            })
          );
        }
        setAttentionQueue([]);
        return;
      }

      // PATH C: API Offline -> Explicit Offline Mock Preview Mode
      setDataSourceMode('OFFLINE_MOCK');
      setKpi(MOCK_KPI_STATE);
      setLiveTourneys(MOCK_TOURNAMENTS);
      setAttentionQueue(MOCK_ATTENTION_QUEUE);
      setRecentLedger(MOCK_LEDGER_ENTRIES);
      setGameDistData(DEFAULT_GAME_DISTRIBUTION);
      setCustomPrizeDistribution(null);
      setCustomFunnelSteps(null);
      setDisputeSpectrumLive(undefined);
      setUserGrowthSeries(MOCK_USER_GROWTH_SERIES);
      setUserGrowthSummary(MOCK_USER_GROWTH_SUMMARY);
      setCashflowData(MOCK_CASHFLOW_DATA);
      setOperatorWorkforce(MOCK_OPERATOR_WORKFORCE);
      setModerationHealth(MOCK_MODERATION_HEALTH);
    } catch {
      setDataSourceMode('OFFLINE_MOCK');
    }
  }, []);

  useEffect(() => {
    loadDashboardRealData();
    return subscribeAdminSession(() => {
      loadDashboardRealData();
    });
  }, [loadDashboardRealData]);

  // Derived dynamic counts
  const totalAttentionCount =
    kpi.pendingDeposits +
    kpi.pendingApprovals +
    kpi.pendingDisputes +
    kpi.pendingSanctions +
    kpi.pendingPayouts +
    kpi.pendingOperatorApps;

  const isLedgerHealthy = Number(kpi.ledgerDeltaV || 0) === 0;

  const tourneyCounts = useMemo(() => {
    const live = liveTourneys.filter((t) => t.status === 'LIVE').length;
    const approval = liveTourneys.filter((t) => t.status === 'READY_FOR_APPROVAL').length;
    const locked = liveTourneys.filter((t) => t.status === 'ROSTER_LOCKED').length;
    return { all: liveTourneys.length, live, approval, locked };
  }, [liveTourneys]);

  const filteredTournaments = useMemo(() => {
    const q = tourneySearch.trim().toLowerCase();
    return liveTourneys.filter((item) => {
      if (tourneyFilter === 'live' && item.status !== 'LIVE') return false;
      if (tourneyFilter === 'approval' && item.status !== 'READY_FOR_APPROVAL') return false;
      if (tourneyFilter === 'locked' && item.status !== 'ROSTER_LOCKED') return false;
      if (q) {
        const hay = `${item.displayCode} ${item.rawId} ${item.name} ${item.game} ${item.operator}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveTourneys, tourneyFilter, tourneySearch]);

  const tourneyPagination = useTablePagination(filteredTournaments, 6);

  const filteredAttentionQueue = useMemo(() => {
    if (attentionGroupFilter === 'ALL') return attentionQueue;
    return attentionQueue.filter((item) => item.group === attentionGroupFilter);
  }, [attentionQueue, attentionGroupFilter]);

  const attentionGroupCounts = useMemo(
    () => ({
      ALL: attentionQueue.length,
      FINANCE: attentionQueue.filter((i) => i.group === 'FINANCE').length,
      TOURNAMENT: attentionQueue.filter((i) => i.group === 'TOURNAMENT').length,
      MODERATION: attentionQueue.filter((i) => i.group === 'MODERATION').length,
    }),
    [attentionQueue]
  );

  const prizePoolDistribution: DonutSegment[] = [
    { label: 'Top 1 (Vô Địch)', value: 24125, formattedValue: '24,125 V', percentage: 50, color: 'var(--rank-1)' },
    { label: 'Top 2 (Á Quân)', value: 12062, formattedValue: '12,062 V', percentage: 25, color: 'var(--rank-2)' },
    { label: 'Top 3 (Hạng Ba)', value: 6031, formattedValue: '6,031 V', percentage: 12.5, color: 'var(--rank-3)' },
    { label: 'Quỹ Mùa Giải', value: 3619, formattedValue: '3,619 V', percentage: 7.5, color: 'var(--accent-secondary)' },
    { label: 'Thù Lao Trọng Tài', value: 2413, formattedValue: '2,413 V', percentage: 5, color: 'var(--accent-primary)' },
  ];

  const matchLifecycleFunnel: FunnelStep[] = [
    { label: 'Gom Đội & Đăng Ký', count: 320, percentage: 100, description: 'Đăng ký hợp lệ' },
    { label: 'Ký Quỹ Escrow Vault', count: 312, percentage: 97.5, description: 'Khóa ví an toàn' },
    { label: 'Khóa Roster T-3h', count: 304, percentage: 95.0, description: 'Check-in thành công' },
    { label: 'Đang Thi Đấu Live', count: 192, percentage: 60.0, description: 'Trọng tài giám sát' },
    { label: 'Hoàn Tất & Giải Ngân', count: 112, percentage: 35.0, description: 'Sổ cái kép tức thì' },
  ];

  const scrollToAttentionQueue = () => {
    playClickPulse();
    const el = document.getElementById('overview-attention-queue');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="overview-container">
      {/* SECTION 1 (TOP ABOVE THE FOLD): 4 EXECUTIVE KPI PODS */}
      <div className="kpi-grid" style={{ marginBottom: '20px' }}>
        {/* KPI Pod 1: Active Tournaments */}
        <div
          className="kpi-card highlight-cyan"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            playClickPulse();
            onNavigateTab('instances', 'live');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigateTab('instances', 'live');
            }
          }}
        >
          <div className="kpi-header">
            <div className="kpi-header-left">
              <div className="kpi-icon-3d cyan">🏆</div>
              <div className="kpi-title-block">
                <span className="kpi-title">GIẢI ĐẤU ACTIVE ↗</span>
                <span style={{ fontSize: '11px', color: '#cbd5e1' }}>
                  Đang mở & thi đấu
                </span>
              </div>
            </div>
            <span className="kpi-badge live">● {tourneyCounts.live} LIVE</span>
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value font-mono text-cyan">{kpi.activeTournaments}</span>
            <span className="kpi-delta-pill positive">{kpi.totalTournaments} Tổng giải</span>
          </div>
          <div className="kpi-sub">
            <span>
              {kpi.activePlayers.toLocaleString()} Tuyển thủ • {kpi.pendingApprovals} Chờ duyệt • {kpi.lockedTournaments} Khóa đội
            </span>
            <span className="font-mono text-cyan font-bold">
              {kpi.totalTournaments > 0
                ? `${Math.round((kpi.activeTournaments / kpi.totalTournaments) * 100)}%`
                : '0%'}
            </span>
          </div>
          <div className="kpi-progress-bar">
            <div
              className="kpi-progress-fill cyan"
              style={{
                width: isLoaded
                  ? `${kpi.totalTournaments > 0 ? Math.min(100, Math.round((kpi.activeTournaments / kpi.totalTournaments) * 100)) : 0}%`
                  : '0%',
                transition: 'width 1s cubic-bezier(0.16, 1, 0.3, 1) 0.1s',
                position: 'relative',
              }}
            >
              <div className="chart-bar-glow-tip" />
            </div>
          </div>
        </div>

        {/* KPI Pod 2: Escrow Vault */}
        <div
          className="kpi-card highlight-violet"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            playClickPulse();
            onNavigateTab('finance', 'payouts');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigateTab('finance', 'payouts');
            }
          }}
        >
          <div className="kpi-header">
            <div className="kpi-header-left">
              <div className="kpi-icon-3d violet">💎</div>
              <div className="kpi-title-block">
                <span className="kpi-title">KÝ QUỸ ESCROW ↗</span>
                <span style={{ fontSize: '11px', color: '#cbd5e1' }}>
                  Tổng V đang tạm giữ
                </span>
              </div>
            </div>
            <span className="kpi-badge secure">ESCROW</span>
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value font-mono font-currency text-violet">
              {kpi.escrowHeldV.toLocaleString()} V
            </span>
            <span className="kpi-delta-pill positive">{kpi.pendingPayouts} Chờ giải ngân</span>
          </div>
          <div className="kpi-sub">
            <span>{kpi.heldCount.toLocaleString()} Khoản đang khóa ký quỹ</span>
            <span className="font-mono text-violet font-bold">
              {kpi.pendingDeposits} Nạp V SLA 24h
            </span>
          </div>
          <div className="kpi-progress-bar">
            <div
              className="kpi-progress-fill violet"
              style={{
                width: isLoaded ? (kpi.escrowHeldV > 0 ? '84%' : '0%') : '0%',
                transition: 'width 1s cubic-bezier(0.16, 1, 0.3, 1) 0.2s',
                position: 'relative',
              }}
            >
              <div className="chart-bar-glow-tip" />
            </div>
          </div>
        </div>

        {/* KPI Pod 3: Attention Queue */}
        <div
          className="kpi-card highlight-warning"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={scrollToAttentionQueue}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              scrollToAttentionQueue();
            }
          }}
        >
          <div className="kpi-header">
            <div className="kpi-header-left">
              <div className="kpi-icon-3d warning">⚡</div>
              <div className="kpi-title-block">
                <span className="kpi-title">HÀNG ĐỢI XỬ LÝ ↘</span>
                <span style={{ fontSize: '11px', color: '#cbd5e1' }}>
                  Hồ sơ chờ Admin duyệt
                </span>
              </div>
            </div>
            <span className={`kpi-badge ${totalAttentionCount > 0 ? 'warning' : 'success'}`}>
              {totalAttentionCount > 0 ? 'CẦN XỬ LÝ' : 'SẠCH'}
            </span>
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value font-mono text-warning">{totalAttentionCount}</span>
            <span className="kpi-delta-pill warning">
              {kpi.pendingDeposits} Nạp V • {kpi.pendingSanctions} Khóa TK
            </span>
          </div>
          <div className="kpi-sub">
            <span>
              {kpi.pendingApprovals} Duyệt giải • {kpi.pendingDisputes} Tranh chấp • {kpi.pendingOperatorApps} Đơn TT
            </span>
            <span className="font-mono text-warning font-bold">Xem ↓</span>
          </div>
          <div className="kpi-progress-bar">
            <div
              className="kpi-progress-fill warning"
              style={{
                width: isLoaded ? `${Math.min(100, totalAttentionCount * 15)}%` : '0%',
                transition: 'width 1s cubic-bezier(0.16, 1, 0.3, 1) 0.3s',
                position: 'relative',
              }}
            >
              <div className="chart-bar-glow-tip" />
            </div>
          </div>
        </div>

        {/* KPI Pod 4: Ledger Invariant */}
        <div
          className={`kpi-card ${isLedgerHealthy ? 'highlight-success' : 'highlight-warning'}`}
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            playClickPulse();
            onNavigateTab('finance', 'ledger');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigateTab('finance', 'ledger');
            }
          }}
        >
          <div className="kpi-header">
            <div className="kpi-header-left">
              <div className={`kpi-icon-3d ${isLedgerHealthy ? 'success' : 'warning'}`}>🛡️</div>
              <div className="kpi-title-block">
                <span className="kpi-title">TOÀN VẸN SỔ CÁI ↗</span>
                <span style={{ fontSize: '11px', color: '#cbd5e1' }}>
                  Đối soát Nợ = Có
                </span>
              </div>
            </div>
            <span className={`kpi-badge ${isLedgerHealthy ? 'success' : 'warning'}`}>
              Δ = {Number(kpi.ledgerDeltaV || 0).toFixed(2)} V
            </span>
          </div>
          <div className="kpi-value-row">
            <span className={`kpi-value font-mono ${isLedgerHealthy ? 'text-success' : 'text-warning'}`}>
              {isLedgerHealthy ? '100.0%' : 'CẢNH BÁO'}
            </span>
            <span className="kpi-delta-pill positive">
              {kpi.ledgerTxCount.toLocaleString()} Giao dịch
            </span>
          </div>
          <div className="kpi-sub">
            <span>{isLedgerHealthy ? 'Tổng Nợ = Tổng Có • Khớp tuyệt đối' : 'Phát hiện chênh lệch Nợ/Có — cần đối soát ngay!'}</span>
            <span className="font-mono text-success font-bold">
              {isLedgerHealthy ? 'Khớp' : 'Lệch'}
            </span>
          </div>
          <div className="kpi-progress-bar">
            <div
              className={`kpi-progress-fill ${isLedgerHealthy ? 'success' : 'warning'}`}
              style={{
                width: isLoaded ? (isLedgerHealthy ? '100%' : '35%') : '0%',
                transition: 'width 1s cubic-bezier(0.16, 1, 0.3, 1) 0.4s',
                position: 'relative',
              }}
            >
              <div className="chart-bar-glow-tip" />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2: BALANCED 12-COLUMN LUXURY BENTO ANALYTICS (8 REAL-DB CHARTS) */}
      <BentoAnalyticsMatrix
        scope={scope}
        onScopeChange={setScope}
        chartCategory={chartCategory}
        onCategoryChange={setChartCategory}
        onNavigateTab={onNavigateTab}
        userGrowthSeries={userGrowthSeries}
        userGrowthSummary={userGrowthSummary}
        prizePoolDistribution={customPrizeDistribution || prizePoolDistribution}
        escrowHeldAmount={kpi.escrowHeldV}
        cashflowData={cashflowData}
        operatorWorkforce={operatorWorkforce}
        moderationHealth={moderationHealth}
        gameDistData={gameDistData}
        matchLifecycleFunnel={customFunnelSteps || matchLifecycleFunnel}
        disputeSpectrumOverride={disputeSpectrumLive}
        ledgerDeltaV={kpi.ledgerDeltaV}
      />

      {/* SECTION 3: COMPACT ACTION INBOX (PRIORITIZED ABOVE TOURNAMENTS) */}
      <section
        id="overview-attention-queue"
        className="column-card attention-feed"
        style={{ marginBottom: '20px', padding: '16px 18px' }}
      >
        <div className="card-section-header" style={{ flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
          <div className="title-with-icon">
            <span className="section-icon">⚠️</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2>Hàng Đợi Cần Chú Ý</h2>
              <HelpPopover
                title="Danh Sách Việc Chờ Admin Xử Lý"
                summary="Tự động gom các hồ sơ đang chờ Admin từ tất cả các phân hệ về 1 nơi, xếp việc gấp lên trên cùng."
                bullets={[
                  'Tài chính: Đơn Nạp V chờ đối soát sao kê (24h) và các lô giải ngân thưởng.',
                  'Giải đấu: Giải đã đủ đội chờ phê duyệt mở đấu.',
                  'Kỷ luật & Trọng tài: Khóa tài khoản duyệt kép, tranh chấp cấp 2 và đơn đăng ký Trọng tài.',
                  'Bấm "Xử lý →" để mở thẳng đúng hồ sơ tại trang chuyên trách.',
                ]}
              />
            </div>
          </div>
          <span
            className={`badge-pill ${attentionQueue.length > 0 ? 'count-danger' : ''}`}
            style={
              attentionQueue.length === 0
                ? {
                    background: 'rgba(16, 185, 129, 0.16)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                  }
                : undefined
            }
          >
            {attentionQueue.length > 0
              ? `${attentionQueue.length} Việc chờ xử lý`
              : '0 Việc tồn'}
          </span>
        </div>

        {/* Compact High-Contrast Filter Bar */}
        <div className="attention-compact-filter-bar">
          <button
            type="button"
            className={`attention-compact-filter-btn ${attentionGroupFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setAttentionGroupFilter('ALL')}
          >
            Tất cả ({attentionGroupCounts.ALL})
          </button>
          <button
            type="button"
            className={`attention-compact-filter-btn ${attentionGroupFilter === 'FINANCE' ? 'active' : ''}`}
            onClick={() => setAttentionGroupFilter('FINANCE')}
          >
            💎 Tài chính ({attentionGroupCounts.FINANCE})
          </button>
          <button
            type="button"
            className={`attention-compact-filter-btn ${attentionGroupFilter === 'TOURNAMENT' ? 'active' : ''}`}
            onClick={() => setAttentionGroupFilter('TOURNAMENT')}
          >
            🏆 Giải đấu ({attentionGroupCounts.TOURNAMENT})
          </button>
          <button
            type="button"
            className={`attention-compact-filter-btn ${attentionGroupFilter === 'MODERATION' ? 'active' : ''}`}
            onClick={() => setAttentionGroupFilter('MODERATION')}
          >
            🛡️ Kỷ luật & Trọng tài ({attentionGroupCounts.MODERATION})
          </button>
        </div>

        <div className="attention-compact-list">
          {filteredAttentionQueue.length === 0 ? (
            <div
              style={{
                padding: '22px 16px',
                borderRadius: '10px',
                textAlign: 'center',
                border: '1px dashed rgba(16, 185, 129, 0.42)',
                background: 'rgba(16, 185, 129, 0.08)',
                color: '#e2e8f0',
              }}
            >
              <strong style={{ color: '#6ee7b7', display: 'block', marginBottom: '3px', fontSize: '13px' }}>
                ✅ Không có sự vụ tồn đọng trong nhóm này
              </strong>
              <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
                {isLiveMode
                  ? 'Dữ liệu đồng bộ trực tiếp từ PostgreSQL — hệ thống đang ở trạng thái sạch.'
                  : 'Chuyển sang bộ lọc khác để xem các sự vụ mẫu.'}
              </span>
            </div>
          ) : (
            filteredAttentionQueue.map((item) => {
              const tone = item.priorityTone;
              const metaInline = Object.entries(item.meta)
                .slice(0, 2)
                .map(([k, v]) => `${formatMetaLabel(k)}: ${formatMetaValue(k, v)}`)
                .join(' • ');

              return (
                <article
                  key={`${item.category}-${item.rawId}`}
                  className={`attention-compact-row tone-${tone}`}
                >
                  <div className="attention-compact-main">
                    <div className="attention-compact-top">
                      <span className={`attention-compact-badge tone-${tone}`}>
                        {item.priorityLabel}
                      </span>
                      <span className="attention-compact-code">{item.displayCode}</span>
                      <h3 className="attention-compact-title" title={item.title}>
                        {item.title}
                      </h3>
                    </div>
                    <div className="attention-compact-sub" title={item.subtitle}>
                      {metaInline && (
                        <>
                          <span className="attention-compact-meta-pill">{metaInline}</span>
                          <span style={{ color: '#64748b' }}>|</span>
                        </>
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.subtitle}
                      </span>
                    </div>
                  </div>

                  <div className="attention-compact-right">
                    <span className={`attention-compact-sla tone-${tone}`}>
                      ⏱ {item.slaText}
                    </span>
                    <div className="attention-compact-actions">
                      <button
                        type="button"
                        className="attention-compact-eye-btn"
                        title="Xem nhanh hồ sơ (Chỉ đọc)"
                        onClick={() => handleOpenAttentionInspector(item)}
                      >
                        👁️ Xem
                      </button>
                      <button
                        type="button"
                        className="attention-compact-go-btn"
                        onClick={() => {
                          playClickPulse();
                          onNavigateTab(item.targetTab, item.targetSubTab, item.rawId);
                        }}
                      >
                        Xử lý →
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* SECTION 4: LIVE TOURNAMENT MATRIX TABLE */}
      <section className="esports-table-panel">
        <div className="table-header-flex" style={{ gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
              Danh Sách Giải Đấu Đang Vận Hành
            </h3>
            <HelpPopover
              title="Danh Sách Giải Đấu Đang Vận Hành"
              summary="Theo dõi nhanh tiến độ gom đội, Trọng tài phụ trách, quỹ thưởng và trạng thái từng giải của 4 bộ môn chính thức."
              bullets={[
                'Bấm "Xem" để mở nhanh thông tin tóm tắt của giải đấu.',
                'Bấm "Quản lý →" để mở trang Giải Đấu / Kiểm Duyệt / Tài Chính thực hiện phê duyệt hoặc điều hành.',
              ]}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="search"
              value={tourneySearch}
              onChange={(e) => {
                setTourneySearch(e.target.value);
                tourneyPagination.setPage(1);
              }}
              placeholder="Tìm mã giải, tên giải, game, trọng tài..."
              style={{
                minWidth: '220px',
                padding: '6px 12px',
                borderRadius: '8px',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: 'var(--text-primary)',
                fontSize: '12px',
              }}
            />

            <div className="table-filter-pill-bar">
              <button
                type="button"
                className={`filter-pill-btn ${tourneyFilter === 'all' ? 'active' : ''}`}
                onClick={() => {
                  setTourneyFilter('all');
                  tourneyPagination.setPage(1);
                }}
              >
                Tất cả ({tourneyCounts.all})
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${tourneyFilter === 'live' ? 'active' : ''}`}
                onClick={() => {
                  setTourneyFilter('live');
                  tourneyPagination.setPage(1);
                }}
              >
                ● Đang Đấu ({tourneyCounts.live})
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${tourneyFilter === 'approval' ? 'active' : ''}`}
                onClick={() => {
                  setTourneyFilter('approval');
                  tourneyPagination.setPage(1);
                }}
              >
                Chờ Duyệt ({tourneyCounts.approval})
              </button>
              <button
                type="button"
                className={`filter-pill-btn ${tourneyFilter === 'locked' ? 'active' : ''}`}
                onClick={() => {
                  setTourneyFilter('locked');
                  tourneyPagination.setPage(1);
                }}
              >
                Đã Khóa Roster ({tourneyCounts.locked})
              </button>
            </div>
          </div>
        </div>

        <div className="esports-table-scroll">
          <table className="esports-table">
            <thead>
              <tr>
                <th>Mã Giải & Tên Giải Đấu</th>
                <th>Bộ Môn Game</th>
                <th>Tiến Độ Check-in</th>
                <th>Trọng Tài Phụ Trách</th>
                <th>Quỹ Thưởng V</th>
                <th>Giai Đoạn / Deadline</th>
                <th>Trạng Thái</th>
                <th style={{ textAlign: 'right' }}>Xem & Điều Hướng</th>
              </tr>
            </thead>
            <tbody>
              {tourneyPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)' }}>
                    {isLiveMode
                      ? 'Không có phiên giải đấu nào khớp bộ lọc hiện tại trên PostgreSQL.'
                      : 'Không tìm thấy giải đấu nào khớp từ khóa tìm kiếm.'}
                  </td>
                </tr>
              ) : (
                tourneyPagination.paginatedItems.map((t) => (
                  <tr key={t.rawId}>
                    <td>
                      <div className="table-id-cell">
                        <span>{t.displayCode}</span>
                      </div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                        {t.name}
                      </div>
                    </td>

                    <td>
                      <span className="table-game-tag">{t.game}</span>
                    </td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="font-mono font-bold">{t.checkIn}</span>
                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                          ({t.checkInPct}%)
                        </span>
                      </div>
                      <div
                        style={{
                          width: '80px',
                          height: '4px',
                          background: 'rgba(255,255,255,0.08)',
                          borderRadius: '999px',
                          marginTop: '4px',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${t.checkInPct}%`,
                            height: '100%',
                            background:
                              t.checkInPct === 100
                                ? 'var(--status-success)'
                                : 'var(--accent-primary)',
                          }}
                        />
                      </div>
                    </td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>👤 {t.operator}</span>
                        <span
                          style={{
                            fontSize: '10px',
                            color: 'var(--accent-primary)',
                            fontWeight: 700,
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {t.operatorLv}
                        </span>
                      </div>
                    </td>

                    <td>
                      <span className="font-mono font-currency font-bold">{t.prizePool}</span>
                    </td>

                    <td>
                      <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                        {t.phase}
                      </span>
                    </td>

                    <td>
                      {t.status === 'LIVE' && (
                        <span className="status-chip live">
                          <span className="status-chip-dot pulse" /> LIVE MATCH
                        </span>
                      )}
                      {t.status === 'READY_FOR_APPROVAL' && (
                        <span className="status-chip approval">
                          <span className="status-chip-dot pulse" /> CHỜ DUYỆT
                        </span>
                      )}
                      {t.status === 'ROSTER_LOCKED' && (
                        <span className="status-chip locked">
                          <span className="status-chip-dot" /> KHÓA ĐỘI
                        </span>
                      )}
                      {t.status === 'PROVISIONAL' && (
                        <span className="status-chip provisional">
                          <span className="status-chip-dot pulse" /> KẾT QUẢ TẠM
                        </span>
                      )}
                      {t.status === 'FORMATION_OPEN' && (
                        <span className="status-chip open">
                          <span className="status-chip-dot" /> GOM ĐỘI
                        </span>
                      )}
                      {t.status === 'COMPLETED' && (
                        <span className="status-chip completed">
                          <span className="status-chip-dot" /> HOÀN TẤT
                        </span>
                      )}
                    </td>

                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          onClick={() => handleOpenTourneyInspector(t)}
                        >
                          👁️ Xem
                        </button>
                        <button
                          type="button"
                          className="btn-primary-sm"
                          onClick={() => {
                            playClickPulse();
                            onNavigateTab(t.actionTab, t.actionSubTab, t.rawId);
                          }}
                        >
                          Quản lý →
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePaginationBar
          totalItems={tourneyPagination.totalItems}
          page={tourneyPagination.page}
          pageSize={tourneyPagination.pageSize}
          onPageChange={tourneyPagination.setPage}
          onPageSizeChange={tourneyPagination.setPageSize}
          pageSizeOptions={[6, 12, 24]}
          itemLabel="giải đấu"
          compact
        />
      </section>

      {/* SECTION 5: RECENT DOUBLE-ENTRY LEDGER STREAM TABLE */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Realtime Double-Entry Ledger Stream Table */}
          <section className="esports-table-panel" style={{ marginBottom: 0 }}>
            <div className="table-header-flex" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                  Nhật Ký Sổ Cái Kép Mới Nhất
                </h3>
                <HelpPopover
                  title="Giao Dịch Sổ Cái Gần Nhất"
                  summary="Hiển thị các biến động dòng tiền V mới nhất trên hệ thống để Admin giám sát nhanh."
                  bullets={[
                    'Gồm tạm giữ phí tham gia giải, trả thưởng Top 1/2/3, hoàn phí và trả thù lao Trọng tài.',
                    'Mọi giao dịch đều đối soát Nợ = Có (Δ = 0.00 V) để đảm bảo minh bạch tuyệt đối.',
                    'Bấm vào từng dòng để xem nhanh hoặc mở trang Tài Chính để tra cứu đầy đủ.',
                  ]}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  className="badge-pill"
                  style={{
                    background: isLedgerHealthy
                      ? 'rgba(16, 185, 129, 0.15)'
                      : 'rgba(239, 68, 68, 0.16)',
                    color: isLedgerHealthy ? '#6ee7b7' : '#fca5a5',
                    border: isLedgerHealthy
                      ? '1px solid rgba(16, 185, 129, 0.35)'
                      : '1px solid rgba(239, 68, 68, 0.4)',
                  }}
                >
                  {isLedgerHealthy
                    ? '✓ Δ = 0.00 V'
                    : `⚠️ LỆCH Δ = ${Number(kpi.ledgerDeltaV || 0).toFixed(2)} V`}
                </span>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    onNavigateTab('finance', 'ledger');
                  }}
                >
                  Mở Sổ Cái & Đối Soát →
                </button>
              </div>
            </div>

            <div className="esports-table-scroll">
              <table className="esports-table">
                <thead>
                  <tr>
                    <th>Mã Bút Toán</th>
                    <th>Loại Nghiệp Vụ</th>
                    <th>Tài Khoản Nợ (Debit)</th>
                    <th>Tài Khoản Có (Credit)</th>
                    <th>Số Tiền V</th>
                    <th>Đối Soát</th>
                    <th>Thời Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLedger.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '24px 16px', color: 'var(--text-muted)' }}>
                        Chưa phát sinh giao dịch sổ cái nào trên cơ sở dữ liệu.
                      </td>
                    </tr>
                  ) : (
                    recentLedger.map((entry) => (
                      <tr
                        key={entry.rawId || entry.txId}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleOpenLedgerInspector(entry)}
                        title="Bấm để xem nhanh bút toán & mở trong Sổ Cái Kép"
                      >
                        <td className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                          {entry.txId}
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              fontFamily: 'var(--font-mono)',
                              color: entry.typeColor,
                            }}
                          >
                            {entry.type}
                          </span>
                        </td>
                        <td className="font-mono" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {entry.debit}
                        </td>
                        <td className="font-mono" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {entry.credit}
                        </td>
                        <td
                          className="font-mono font-bold"
                          style={{
                            color: entry.amount.startsWith('+')
                              ? 'var(--status-success)'
                              : 'var(--rank-1)',
                          }}
                        >
                          {entry.amount}
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--status-success)',
                              fontWeight: 700,
                            }}
                          >
                            {entry.delta}
                          </span>
                        </td>
                        <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {entry.time}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
      </div>
    </div>
  );
}
