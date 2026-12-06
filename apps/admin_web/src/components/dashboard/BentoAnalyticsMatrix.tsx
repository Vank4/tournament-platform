'use client';

import React, { useState, useEffect } from 'react';
import type { AdminTab } from '../layout/AdminShell';
import { HelpPopover } from '../common/HelpPopover';
import {
  subscribeAdminHudState,
  toggleTvBroadcastMode,
} from '../../lib/admin-hud-bus';
import {
  playHoverTick,
  playExpandTelemetry,
  playClickPulse,
} from '../../lib/tactical-sfx';
import type {
  BarItem,
  DonutSegment,
  FunnelStep,
} from '../charts';

export type ScopeFilter = 'realtime' | '24h' | '7d' | 'season';
export type ChartCategory = 'all' | 'community' | 'treasury' | 'operations';

export type ChartSpotlightId =
  | 'user_growth'
  | 'prize_escrow'
  | 'cashflow_v'
  | 'operator_workforce'
  | 'game_share'
  | 'lifecycle_funnel'
  | 'moderation_health'
  | 'dispute_spectrum';

const ALL_CHART_IDS: ChartSpotlightId[] = [
  'user_growth',
  'prize_escrow',
  'cashflow_v',
  'operator_workforce',
  'game_share',
  'lifecycle_funnel',
  'moderation_health',
  'dispute_spectrum',
];

const CHART_TITLES: Record<ChartSpotlightId, string> = {
  user_growth: 'Tăng Trưởng Tài Khoản & Người Chơi Hoạt Động',
  prize_escrow: 'Cơ Cấu Quỹ Thưởng & Ký Quỹ Escrow',
  cashflow_v: 'Dòng Tiền V Vào / Ra & Nợ Phạt No-Show',
  operator_workforce: 'Đội Ngũ Trọng Tài & Chất Lượng Ca Trực',
  game_share: 'Phân Bổ 4 Bộ Môn & Tài Khoản Game',
  lifecycle_funnel: 'Phễu Vòng Đời Giải Đấu (5 Giai Đoạn)',
  moderation_health: 'Đa Giác An Toàn Cộng Đồng & Chế Tài',
  dispute_spectrum: 'Xác Minh Kết Quả & Đối Soát Sổ Cái',
};

export interface UserGrowthDayPoint {
  day: string;
  newUsers: number;
  activeUsers: number;
  newTeams: number;
}

export interface UserGrowthSummary {
  totalUsers: number;
  verifiedUsers: number;
  activeStatusUsers: number;
  restrictedOrBannedUsers: number;
  totalTeams: number;
  linkedGameAccounts: number;
  activeSessionsNow: number;
}

export interface CashflowDayPoint {
  day: string;
  inflowV: number;
  outflowV: number;
  txCount: number;
}

export interface CashflowData {
  series: CashflowDayPoint[];
  penaltyPrincipalV: number;
  penaltyPaidV: number;
  unpaidPenaltyV: number;
}

export interface OperatorWorkforceData {
  totalOperators: number;
  trusted: number;
  qualified: number;
  probation: number;
  suspended: number;
  completedShifts: number;
  activeShifts: number;
  noShowShifts: number;
  lateCancelledShifts: number;
  avgRating: number;
  reviewCount: number;
  pendingApplications: number;
}

export interface ModerationHealthData {
  warnings: number;
  restrictions: number;
  tempSuspended: number;
  permBanned: number;
  draftSanctions: number;
  pendingReports: number;
  totalReports: number;
  noShowCount: number;
  pendingAppeals: number;
}

interface BentoAnalyticsMatrixProps {
  scope: ScopeFilter;
  onScopeChange: (scope: ScopeFilter) => void;
  chartCategory: ChartCategory;
  onCategoryChange: (cat: ChartCategory) => void;
  onNavigateTab?: (tab: AdminTab, subTab?: string, focusId?: string) => void;
  userGrowthSeries: UserGrowthDayPoint[];
  userGrowthSummary: UserGrowthSummary;
  prizePoolDistribution: DonutSegment[];
  escrowHeldAmount: number;
  cashflowData: CashflowData;
  operatorWorkforce: OperatorWorkforceData;
  moderationHealth: ModerationHealthData;
  gameDistData: BarItem[];
  matchLifecycleFunnel: FunnelStep[];
  disputeSpectrumOverride?: Array<{
    tier: string;
    count: number;
    pct: number;
    color: string;
    sla: string;
  }>;
  ledgerDeltaV?: string;
}

/**
 * Generates a silky Catmull-Rom Cubic Bezier SVG path through data coordinates
 * so lines flow gracefully instead of jagged sharp polyline segments.
 */
function buildSmoothSplinePath(pts: Array<{ x: number; y: number }>, tension = 0.22): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function formatCompactAxis(val: number): string {
  if (val >= 1000) {
    const k = val / 1000;
    return `${k >= 10 ? Math.round(k) : k.toFixed(1)}k`;
  }
  return String(Math.round(val));
}

// High-End Luminous Specular Neon-Metallic Palette (pops sharply on Obsidian Piano-Black)
const REFINED_DONUT_PALETTE = ['#ffc300', '#e2e8f0', '#ff2a5f', '#a855f7', '#00e5ff'];
const REFINED_GAME_PALETTE = ['#ff2a5f', '#ffc300', '#00e5ff', '#00e676'];
const REFINED_FUNNEL_PALETTE = ['#ff2a5f', '#ff6b35', '#ffc300', '#00e5ff', '#00e676'];

export function BentoAnalyticsMatrix({
  scope,
  onScopeChange,
  chartCategory,
  onCategoryChange,
  onNavigateTab,
  userGrowthSeries,
  userGrowthSummary,
  prizePoolDistribution,
  escrowHeldAmount,
  cashflowData,
  operatorWorkforce,
  moderationHealth,
  gameDistData,
  matchLifecycleFunnel,
  disputeSpectrumOverride,
  ledgerDeltaV = '0',
}: BentoAnalyticsMatrixProps) {
  const [expandedIds, setExpandedIds] = useState<ChartSpotlightId[]>([]);
  const [tvBroadcastMode, setTvBroadcastModeState] = useState<boolean>(false);
  const [tvCycleIndex, setTvCycleIndex] = useState<number>(0);

  // Interactive Hover States
  const [hoveredUserIdx, setHoveredUserIdx] = useState<number | null>(null);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);
  const [hoveredCashIdx, setHoveredCashIdx] = useState<number | null>(null);
  const [hoveredGameIdx, setHoveredGameIdx] = useState<number | null>(null);
  const [hoveredFunnelIdx, setHoveredFunnelIdx] = useState<number | null>(null);
  const [hoveredRadarIdx, setHoveredRadarIdx] = useState<number | null>(null);
  const [hoveredDisputeIdx, setHoveredDisputeIdx] = useState<number | null>(null);

  useEffect(() => {
    return subscribeAdminHudState((next) => {
      setTvBroadcastModeState(next.tvBroadcastMode);
    });
  }, []);

  useEffect(() => {
    if (!tvBroadcastMode) return;
    setExpandedIds([ALL_CHART_IDS[0]]);
    setTvCycleIndex(0);

    const interval = setInterval(() => {
      setTvCycleIndex((prev) => {
        const nextIdx = (prev + 1) % ALL_CHART_IDS.length;
        setExpandedIds([ALL_CHART_IDS[nextIdx]]);
        playExpandTelemetry(true);
        return nextIdx;
      });
    }, 10000);

    return () => clearInterval(interval);
  }, [tvBroadcastMode]);

  const toggleChartInlineExpand = (id: ChartSpotlightId) => {
    setExpandedIds((prev) => {
      const exists = prev.includes(id);
      playExpandTelemetry(!exists);
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const isChartExpanded = (id: ChartSpotlightId) => expandedIds.includes(id);

  const navigateSafe = (tab: AdminTab, subTab?: string) => {
    playClickPulse();
    if (onNavigateTab) {
      onNavigateTab(tab, subTab);
    }
  };

  // ===========================================================================
  // 1. HERO USER GROWTH (Smooth Cubic Bezier + Independent Team Column Scale)
  // ===========================================================================
  const safeUserSeries: UserGrowthDayPoint[] =
    userGrowthSeries.length > 0
      ? userGrowthSeries
      : [{ day: 'Hôm nay', newUsers: 0, activeUsers: 0, newTeams: 0 }];

  const maxUserVal =
    Math.max(...safeUserSeries.map((d) => Math.max(d.activeUsers, d.newUsers)), 10) * 1.18;
  const maxTeamVal = Math.max(...safeUserSeries.map((d) => d.newTeams), 5);

  const heroWidth = 660;
  const heroHeight = 202;
  const padLeft = 42;
  const padRight = 22;
  const padTop = 24;
  const padBot = 24;
  const plotW = heroWidth - padLeft - padRight;
  const plotH = heroHeight - padTop - padBot;

  const getUserX = (i: number) =>
    padLeft + (safeUserSeries.length > 1 ? (i / (safeUserSeries.length - 1)) * plotW : plotW / 2);
  const getUserY = (val: number) => padTop + plotH - (val / maxUserVal) * plotH;

  const activeCoords = safeUserSeries.map((pt, i) => ({ x: getUserX(i), y: getUserY(pt.activeUsers) }));
  const newUserCoords = safeUserSeries.map((pt, i) => ({ x: getUserX(i), y: getUserY(pt.newUsers) }));

  const activeSplinePath = buildSmoothSplinePath(activeCoords, 0.2);
  const activeAreaPath =
    activeCoords.length > 0
      ? `${activeSplinePath} L ${activeCoords[activeCoords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${activeCoords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';
  const newUserSplinePath = buildSmoothSplinePath(newUserCoords, 0.2);

  const totalNewUsersPeriod = safeUserSeries.reduce((a, b) => a + b.newUsers, 0);
  const totalNewTeamsPeriod = safeUserSeries.reduce((a, b) => a + b.newTeams, 0);
  let peakIdx = 0;
  safeUserSeries.forEach((pt, idx) => {
    if (pt.activeUsers >= safeUserSeries[peakIdx].activeUsers) peakIdx = idx;
  });
  const peakUserDay = safeUserSeries[peakIdx];
  const verifiedPct =
    userGrowthSummary.totalUsers > 0
      ? Math.round((userGrowthSummary.verifiedUsers / userGrowthSummary.totalUsers) * 100)
      : 0;

  // ===========================================================================
  // 2. REFINED DONUT RING (Harmonized Luxury Palette + 2-Col Legend)
  // ===========================================================================
  const refinedPrizeSegments = prizePoolDistribution.map((seg, idx) => ({
    ...seg,
    color: REFINED_DONUT_PALETTE[idx % REFINED_DONUT_PALETTE.length],
  }));
  const donutRadius = 66;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let donutAccumPct = 0;

  // ===========================================================================
  // 3. CASHFLOW DUAL GROUPED BAR WITH Y-AXIS SCALE
  // ===========================================================================
  const safeCashSeries: CashflowDayPoint[] =
    cashflowData.series.length > 0
      ? cashflowData.series
      : [{ day: 'Hôm nay', inflowV: 0, outflowV: 0, txCount: 0 }];
  const maxCashV = Math.max(...safeCashSeries.map((c) => Math.max(c.inflowV, c.outflowV)), 100);
  const totalInflow7d = safeCashSeries.reduce((acc, c) => acc + c.inflowV, 0);
  const totalOutflow7d = safeCashSeries.reduce((acc, c) => acc + c.outflowV, 0);
  const totalTx7d = safeCashSeries.reduce((acc, c) => acc + c.txCount, 0);
  const netCash7d = totalInflow7d - totalOutflow7d;

  // ===========================================================================
  // 4. PRECISION CHRONOGRAPH SEMI-CIRCULAR GAUGE (19 Radial Ticks + Orb)
  // ===========================================================================
  const opTotalShifts =
    operatorWorkforce.completedShifts +
    operatorWorkforce.noShowShifts +
    operatorWorkforce.lateCancelledShifts;
  const opCompletionPct =
    opTotalShifts > 0
      ? Math.round((operatorWorkforce.completedShifts / opTotalShifts) * 1000) / 10
      : 100;
  const gaugeCx = 120;
  const gaugeCy = 108;
  const gaugeRadius = 78;
  const gaugeArcLength = Math.PI * gaugeRadius;
  const clampedGaugePct = Math.min(100, Math.max(0, opCompletionPct));
  const gaugeFillLen = (clampedGaugePct / 100) * gaugeArcLength;
  // Endpoint glowing orb coordinate along semi-circle (PI -> 0)
  const orbAngle = Math.PI - (clampedGaugePct / 100) * Math.PI;
  const orbX = gaugeCx + gaugeRadius * Math.cos(orbAngle);
  const orbY = gaugeCy - gaugeRadius * Math.sin(orbAngle);
  const gaugeTicks = Array.from({ length: 19 }, (_, idx) => {
    const a = Math.PI - (idx / 18) * Math.PI;
    const isMajor = idx % 3 === 0;
    const rIn = gaugeRadius + 11;
    const rOut = gaugeRadius + (isMajor ? 19 : 14.5);
    return {
      x1: gaugeCx + rIn * Math.cos(a),
      y1: gaugeCy - rIn * Math.sin(a),
      x2: gaugeCx + rOut * Math.cos(a),
      y2: gaugeCy - rOut * Math.sin(a),
      isMajor,
      active: (idx / 18) * 100 <= clampedGaugePct,
    };
  });

  const opTierRows = [
    { label: 'Trọng tài Uy tín (Trusted)', count: operatorWorkforce.trusted, color: '#00e676', desc: 'Đủ chuẩn điều hành mọi giải lớn' },
    { label: 'Trọng tài Chuẩn (Qualified)', count: operatorWorkforce.qualified, color: '#00e5ff', desc: 'Điều hành giải cộng đồng định kỳ' },
    { label: 'Trọng tài Tập sự (Probation)', count: operatorWorkforce.probation, color: '#ffc300', desc: 'Giới hạn 2 giải/ngày dưới giám sát' },
    { label: 'Đình chỉ / Thu hồi', count: operatorWorkforce.suspended, color: '#ff2a5f', desc: 'Tạm khóa quyền nhận ca trực' },
  ];

  // ===========================================================================
  // 5. 4 OFFICIAL GAMES PILLARS (Span-4 spacious layout + refined colors)
  // ===========================================================================
  const totalGameRaw = Math.max(
    1,
    gameDistData.reduce((acc, g) => acc + (g.value || 0), 0)
  );
  const normalizedGameDist = gameDistData.map((g, idx) => ({
    ...g,
    pct: Math.round(((g.value || 0) / totalGameRaw) * 100),
    color: REFINED_GAME_PALETTE[idx % REFINED_GAME_PALETTE.length],
  }));
  const maxGamePct = Math.max(...normalizedGameDist.map((g) => g.pct), 1);
  const leadingGame = normalizedGameDist.reduce(
    (best, cur) => (cur.value >= best.value ? cur : best),
    normalizedGameDist[0] || { label: '—', value: 0, pct: 0, formattedValue: '0', subLabel: '', color: '#fb7185' }
  );

  // ===========================================================================
  // 6. BEVELED SVG TRAPEZOID FUNNEL (Step # on left + Drop Delta on right)
  // ===========================================================================
  const funnelSteps = matchLifecycleFunnel.slice(0, 5);
  const funnelBiggestDrop = funnelSteps.reduce(
    (worst, st, idx) => {
      if (idx === 0) return worst;
      const drop = Math.max(0, Number((funnelSteps[idx - 1].percentage - st.percentage).toFixed(1)));
      return drop > worst.drop ? { from: funnelSteps[idx - 1].label, to: st.label, drop } : worst;
    },
    { from: '', to: '', drop: 0 }
  );

  // ===========================================================================
  // 7. 5-AXIS SAFETY RADAR (4 rings + glowing core score + vertex scores)
  // ===========================================================================
  const totalUsersBase = Math.max(1, userGrowthSummary.totalUsers);
  const totalReportsBase = Math.max(1, moderationHealth.totalReports);
  const totalSanctionsActive =
    moderationHealth.warnings +
    moderationHealth.restrictions +
    moderationHealth.tempSuspended +
    moderationHealth.permBanned;

  const cleanCheatScore = Math.max(
    25,
    Math.min(100, Math.round(100 - ((moderationHealth.permBanned * 4 + moderationHealth.tempSuspended * 2) / totalUsersBase) * 100))
  );
  const attendanceScore = Math.max(
    25,
    Math.min(100, Math.round(100 - (moderationHealth.noShowCount / Math.max(20, userGrowthSummary.totalTeams)) * 100))
  );
  const reportHandlingScore = Math.max(
    20,
    Math.min(100, Math.round(((moderationHealth.totalReports - moderationHealth.pendingReports) / totalReportsBase) * 100))
  );
  const lowAppealScore = Math.max(
    30,
    Math.min(100, Math.round(100 - (moderationHealth.pendingAppeals / Math.max(5, totalSanctionsActive)) * 100))
  );
  const cleanAccountScore = Math.max(
    25,
    Math.min(100, Math.round(((totalUsersBase - userGrowthSummary.restrictedOrBannedUsers) / totalUsersBase) * 100))
  );

  const safetyRadarAxes = [
    { label: 'Chống gian lận', value: cleanCheatScore, detail: `${moderationHealth.permBanned} khóa vĩnh viễn • ${moderationHealth.tempSuspended} tạm khóa` },
    { label: 'Đủ mặt thi đấu', value: attendanceScore, detail: `${moderationHealth.noShowCount} ca bỏ giải No-Show` },
    { label: 'Xử lý báo cáo', value: reportHandlingScore, detail: `${moderationHealth.totalReports - moderationHealth.pendingReports}/${moderationHealth.totalReports} báo cáo đã xử lý` },
    { label: 'Ổn định phán quyết', value: lowAppealScore, detail: `${moderationHealth.pendingAppeals} đơn kháng nghị đang mở` },
    { label: 'Tài khoản sạch', value: cleanAccountScore, detail: `${userGrowthSummary.totalUsers - userGrowthSummary.restrictedOrBannedUsers}/${userGrowthSummary.totalUsers} TK không vi phạm` },
  ];
  const avgSafetyScore = Math.round(
    safetyRadarAxes.reduce((acc, a) => acc + a.value, 0) / safetyRadarAxes.length
  );

  const radarCx = 170;
  const radarCy = 104;
  const radarMaxR = 72;
  const getRadarPoint = (axisIdx: number, pct: number) => {
    const angle = (Math.PI * 2 * axisIdx) / safetyRadarAxes.length - Math.PI / 2;
    const r = (pct / 100) * radarMaxR;
    return {
      x: radarCx + r * Math.cos(angle),
      y: radarCy + r * Math.sin(angle),
    };
  };
  const radarPolyPts = safetyRadarAxes
    .map((a, idx) => {
      const p = getRadarPoint(idx, a.value);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const sanctionLadderRows = [
    { tier: 'Bậc 1 • Cảnh cáo nhắc nhở', count: moderationHealth.warnings, color: '#00e5ff', note: 'Vi phạm nhẹ lần đầu' },
    { tier: 'Bậc 2–3 • Hạn chế / Cấm giải', count: moderationHealth.restrictions, color: '#ffc300', note: 'Hạn chế tham gia hoặc bỏ giải' },
    { tier: 'Bậc 4 • Tạm khóa tài khoản', count: moderationHealth.tempSuspended, color: '#ff6b35', note: 'Vi phạm nghiêm trọng có thời hạn' },
    { tier: 'Bậc 5 • Khóa vĩnh viễn', count: moderationHealth.permBanned, color: '#ff2a5f', note: 'Gian lận / phá giải (Duyệt kép)' },
  ];

  // ===========================================================================
  // 8. DISPUTE 100% SEGMENTED BAR + GLOWING LEDGER PULSE
  // ===========================================================================
  const rawDisputeSpectrum =
    disputeSpectrumOverride && disputeSpectrumOverride.length > 0
      ? disputeSpectrumOverride
      : [
          { tier: 'Chốt kết quả sạch', count: 168, pct: 87.5, color: '#00e676', sla: 'Không khiếu nại' },
          { tier: 'Trọng tài xử lý L1', count: 21, pct: 10.9, color: '#ff2a5f', sla: 'Đã chốt L1' },
          { tier: 'Khiếu nại Admin L2', count: 3, pct: 1.6, color: '#ffc300', sla: 'Cần Admin L2' },
        ];
  const disputeColors = ['#00e676', '#ff2a5f', '#ffc300'];
  const disputeSpectrum = rawDisputeSpectrum.map((d, idx) => ({
    ...d,
    color: disputeColors[idx % disputeColors.length],
  }));
  const totalMatchesSpectrum = disputeSpectrum.reduce((a, b) => a + b.count, 0);
  const isLedgerZeroDelta = Number(ledgerDeltaV || 0) === 0;

  // Visibility per Category Filter
  const showUserGrowth = chartCategory === 'all' || chartCategory === 'community';
  const showPrizeEscrow = chartCategory === 'all' || chartCategory === 'treasury';
  const showCashflow = chartCategory === 'all' || chartCategory === 'treasury';
  const showOperators = chartCategory === 'all' || chartCategory === 'operations';
  const showGameShare = chartCategory === 'all' || chartCategory === 'community' || chartCategory === 'operations';
  const showFunnel = chartCategory === 'all' || chartCategory === 'operations';
  const showModeration = chartCategory === 'all' || chartCategory === 'community';
  const showDisputeLedger =
    chartCategory === 'all' || chartCategory === 'treasury' || chartCategory === 'operations';

  return (
    <section className="bento-analytics-section">
      {/* Compact Category & Time-Scope Filter Bar */}
      <div className="bento-command-bar bento-command-bar-compact">
        <div className="bento-command-controls" style={{ width: '100%', justifyContent: 'space-between' }}>
          <div className="bento-category-pills">
            <button
              type="button"
              className={`bento-pill-btn ${chartCategory === 'all' ? 'active' : ''}`}
              onClick={() => {
                playClickPulse();
                onCategoryChange('all');
              }}
            >
              🌐 Toàn Bộ (8)
            </button>
            <button
              type="button"
              className={`bento-pill-btn ${chartCategory === 'community' ? 'active' : ''}`}
              onClick={() => {
                playClickPulse();
                onCategoryChange('community');
              }}
            >
              👥 Người Dùng & Cộng Đồng
            </button>
            <button
              type="button"
              className={`bento-pill-btn ${chartCategory === 'treasury' ? 'active' : ''}`}
              onClick={() => {
                playClickPulse();
                onCategoryChange('treasury');
              }}
            >
              💎 Tài Chính & Dòng Tiền V
            </button>
            <button
              type="button"
              className={`bento-pill-btn ${chartCategory === 'operations' ? 'active' : ''}`}
              onClick={() => {
                playClickPulse();
                onCategoryChange('operations');
              }}
            >
              🏆 Giải Đấu & Trọng Tài
            </button>
          </div>

          <div className="bento-scope-pills">
            {(['realtime', '24h', '7d', 'season'] as ScopeFilter[]).map((s) => (
              <button
                key={s}
                type="button"
                className={`bento-scope-btn ${scope === s ? 'active' : ''}`}
                onClick={() => {
                  playClickPulse();
                  onScopeChange(s);
                }}
              >
                {s === 'realtime' ? 'Hôm nay' : s === '24h' ? '24h' : s === '7d' ? '7 Ngày' : 'Mùa giải'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active TV Broadcast / Wallboard Banner */}
      {tvBroadcastMode && (
        <div className="tv-wallboard-banner">
          <div className="tv-banner-left">
            <span className="tv-live-pill">📺 WALLBOARD LIVE</span>
            <span className="tv-banner-text">
              Đang trình chiếu tự động ({tvCycleIndex + 1}/{ALL_CHART_IDS.length}):{' '}
              <strong>{CHART_TITLES[ALL_CHART_IDS[tvCycleIndex]]}</strong>
            </span>
          </div>
          <div className="tv-banner-right">
            <div className="tv-cycle-progress">
              <div key={tvCycleIndex} className="tv-cycle-fill" />
            </div>
            <button
              type="button"
              className="tv-stop-btn"
              onClick={() => {
                playClickPulse();
                toggleTvBroadcastMode();
              }}
            >
              ✕ Tắt TV Mode
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* BALANCED 12-COLUMN LUXURY BENTO GRID                                */}
      {/* Row 1: 7 + 5 | Row 2: 4 + 4 + 4 | Row 3: 4 + 4 + 4                 */}
      {/* =================================================================== */}
      <div className="bento-asymmetric-grid">
        {/* ================================================================= */}
        {/* 1. SMOOTH CUBIC SPLINE + TEAM COLUMNS (SPAN 7): USER GROWTH       */}
        {/* ================================================================= */}
        {showUserGrowth && (
          <article
            className={`bento-chart-card span-7 tier-hero row-tier-1 ${
              isChartExpanded('user_growth') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 0 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('user_growth')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip hero">TĂNG TRƯỞNG</span>
                <h3>Tăng Trưởng Tài Khoản & Người Chơi Hoạt Động</h3>
                <HelpPopover
                  title="Tăng Trưởng Tài Khoản & Người Chơi"
                  summary="Theo dõi lượng người chơi đăng nhập thực tế, tài khoản đăng ký mới và đội tuyển mới thành lập theo từng ngày."
                  bullets={[
                    'Đường cong đỏ mượt: Số người chơi có phiên hoạt động trong ngày.',
                    'Đường nét đứt vàng: Số tài khoản đăng ký mới.',
                    'Cột xanh lam phía dưới: Nhịp tạo đội tuyển mới (tỉ lệ riêng).',
                  ]}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="bento-pro-legend-inline">
                  <span className="bento-pro-legend-dot" style={{ '--dot-c': '#ff2a5f' } as React.CSSProperties}>Hoạt động</span>
                  <span className="bento-pro-legend-dot" style={{ '--dot-c': '#ffc300' } as React.CSSProperties}>Đăng ký</span>
                  <span className="bento-pro-legend-dot" style={{ '--dot-c': '#00e5ff' } as React.CSSProperties}>Đội mới</span>
                </div>
                {isChartExpanded('user_growth') && (
                  <button
                    type="button"
                    className="inline-collapse-chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleChartInlineExpand('user_growth');
                    }}
                  >
                    ✕ Thu gọn
                  </button>
                )}
              </div>
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage hero-stage">
                <svg viewBox={`0 0 ${heroWidth} ${heroHeight}`} className="bento-hero-svg" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="bentoUserAreaVelvet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(255, 30, 77, 0.46)" />
                      <stop offset="55%" stopColor="rgba(255, 42, 95, 0.14)" />
                      <stop offset="100%" stopColor="rgba(255, 30, 77, 0.0)" />
                    </linearGradient>
                    <linearGradient id="bentoUserLineVelvet" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#ff1e4d" />
                      <stop offset="55%" stopColor="#ff3b6b" />
                      <stop offset="100%" stopColor="#ff85a2" />
                    </linearGradient>
                    <linearGradient id="bentoTeamBarGlacier" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(0, 229, 255, 0.78)" />
                      <stop offset="55%" stopColor="rgba(0, 229, 255, 0.24)" />
                      <stop offset="100%" stopColor="rgba(0, 229, 255, 0.04)" />
                    </linearGradient>
                    <filter id="velvetLineGlow" x="-15%" y="-35%" width="130%" height="170%">
                      <feGaussianBlur stdDeviation="3.6" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <filter id="goldLineGlow" x="-10%" y="-30%" width="120%" height="160%">
                      <feGaussianBlur stdDeviation="2.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Subtle horizontal gridlines + Y-axis labels */}
                  {[0, 0.5, 1].map((ratio, idx) => {
                    const y = padTop + plotH * (1 - ratio);
                    const tickVal = Math.round(maxUserVal * ratio);
                    return (
                      <g key={idx}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={heroWidth - padRight}
                          y2={y}
                          stroke="rgba(255,255,255,0.06)"
                          strokeDasharray={ratio === 0 ? undefined : '3 5'}
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9.5"
                          fill="#64748b"
                          fontFamily="var(--font-mono)"
                        >
                          {formatCompactAxis(tickVal)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Independent-scale New Teams columns (always visible & balanced!) */}
                  {safeUserSeries.map((pt, i) => {
                    const x = getUserX(i);
                    const barH = Math.max(10, (pt.newTeams / maxTeamVal) * (plotH * 0.42));
                    const isHovered = hoveredUserIdx === i;
                    return (
                      <g key={`team-bar-${i}`} opacity={hoveredUserIdx === null ? 0.72 : isHovered ? 1 : 0.25}>
                        <rect
                          x={x - 10}
                          y={padTop + plotH - barH}
                          width={20}
                          height={barH}
                          rx={4}
                          fill="url(#bentoTeamBarGlacier)"
                        />
                        <rect
                          x={x - 10}
                          y={padTop + plotH - barH}
                          width={20}
                          height={2}
                          rx={1}
                          fill="#bae6fd"
                        />
                      </g>
                    );
                  })}

                  {/* Smooth Area + Luminous Dual-Layer Specular Spline */}
                  <path d={activeAreaPath} fill="url(#bentoUserAreaVelvet)" />
                  <path
                    d={activeSplinePath}
                    fill="none"
                    stroke="url(#bentoUserLineVelvet)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    filter="url(#velvetLineGlow)"
                  />
                  {/* White-hot specular core reflection hairline */}
                  <path
                    d={activeSplinePath}
                    fill="none"
                    stroke="#ffe4ec"
                    strokeWidth="1"
                    strokeLinecap="round"
                    opacity="0.65"
                  />

                  {/* Smooth New Users Luminous Molten Gold Spline */}
                  <path
                    d={newUserSplinePath}
                    fill="none"
                    stroke="#ffc300"
                    strokeWidth="2.2"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    filter="url(#goldLineGlow)"
                  />

                  {/* Subtle Peak Tag on highest Active Users point */}
                  {activeCoords[peakIdx] && peakUserDay.activeUsers > 0 && (
                    <g>
                      <rect
                        x={Math.min(heroWidth - padRight - 64, Math.max(padLeft + 4, activeCoords[peakIdx].x - 30))}
                        y={Math.max(2, activeCoords[peakIdx].y - 22)}
                        width={60}
                        height={15}
                        rx={7.5}
                        fill="rgba(244, 63, 94, 0.22)"
                        stroke="rgba(251, 113, 133, 0.55)"
                        strokeWidth="0.8"
                      />
                      <text
                        x={Math.min(heroWidth - padRight - 34, Math.max(padLeft + 34, activeCoords[peakIdx].x))}
                        y={Math.max(12.5, activeCoords[peakIdx].y - 11.5)}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="800"
                        fill="#fecdd3"
                        fontFamily="var(--font-mono)"
                      >
                        ▲ {peakUserDay.activeUsers}
                      </text>
                    </g>
                  )}

                  {/* Interactive Hover Columns & Layered Halo Nodes */}
                  {safeUserSeries.map((pt, i) => {
                    const x = getUserX(i);
                    const yActive = getUserY(pt.activeUsers);
                    const yNew = getUserY(pt.newUsers);
                    const isHovered = hoveredUserIdx === i;
                    const hitW = safeUserSeries.length > 1 ? plotW / (safeUserSeries.length - 1) : plotW;
                    return (
                      <g
                        key={`u-pt-${i}`}
                        onMouseEnter={() => {
                          setHoveredUserIdx(i);
                          playHoverTick();
                        }}
                        onMouseLeave={() => setHoveredUserIdx(null)}
                        style={{ cursor: 'crosshair' }}
                      >
                        <rect x={x - hitW / 2} y={0} width={hitW} height={heroHeight} fill="transparent" />
                        {isHovered && (
                          <line x1={x} y1={padTop} x2={x} y2={padTop + plotH} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
                        )}
                        <circle cx={x} cy={yActive} r={isHovered ? 11 : 6.5} fill="rgba(255, 30, 77, 0.34)" />
                        <circle cx={x} cy={yActive} r={isHovered ? 5 : 3.5} fill="#ff2a5f" stroke="#ffffff" strokeWidth={isHovered ? 2 : 1.3} />
                        <circle cx={x} cy={yNew} r={isHovered ? 4.8 : 3} fill="#ffc300" stroke="#fffbeb" strokeWidth={isHovered ? 1.6 : 1} />
                        <text x={x} y={heroHeight - 6} textAnchor="middle" fontSize="10" fill={isHovered ? '#f8fafc' : '#94a3b8'} fontFamily="var(--font-mono)">
                          {pt.day}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {hoveredUserIdx !== null && safeUserSeries[hoveredUserIdx] && (
                  <div
                    className="chart-point-floating-hud"
                    style={{
                      left: `${Math.min(78, Math.max(22, (hoveredUserIdx / Math.max(1, safeUserSeries.length - 1)) * 100))}%`,
                    }}
                  >
                    <span className="hud-pt-time">[{safeUserSeries[hoveredUserIdx].day}]</span>
                    <span className="hud-pt-primary">
                      Hoạt động: <strong>{safeUserSeries[hoveredUserIdx].activeUsers}</strong>
                    </span>
                    <span className="hud-pt-secondary">
                      Đăng ký: <strong>+{safeUserSeries[hoveredUserIdx].newUsers}</strong> • Đội mới:{' '}
                      <strong>{safeUserSeries[hoveredUserIdx].newTeams}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">TỔNG TÀI KHOẢN</span>
                    <strong className="m-val font-mono" style={{ color: '#f8fafc' }}>
                      {userGrowthSummary.totalUsers.toLocaleString()} TK
                    </strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">ĐĂNG KÝ MỚI (7N)</span>
                    <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                      +{totalNewUsersPeriod.toLocaleString()} Người
                    </strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">ĐỘI TUYỂN / IGN LIÊN KẾT</span>
                    <strong className="m-val font-mono" style={{ color: '#7dd3fc' }}>
                      {userGrowthSummary.totalTeams} Đội • {userGrowthSummary.linkedGameAccounts} IGN
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('user_growth') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐỈNH HOẠT ĐỘNG</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>
                        {peakUserDay.activeUsers} ({peakUserDay.day})
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">PHIÊN ĐANG ONLINE</span>
                      <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>
                        {userGrowthSummary.activeSessionsNow} Phiên
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">XÁC MINH EMAIL</span>
                      <strong className="m-val font-mono">
                        {userGrowthSummary.verifiedUsers.toLocaleString()} ({verifiedPct}%)
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">HẠN CHẾ / KHÓA</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>
                        {userGrowthSummary.restrictedOrBannedUsers} TK
                      </strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Ngày</th>
                          <th>Hoạt động (Phiên)</th>
                          <th>Đăng ký mới</th>
                          <th>Đội tuyển mới</th>
                          <th>Tỉ lệ mới / hoạt động</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeUserSeries.map((row) => {
                          const ratio = row.activeUsers > 0 ? Math.round((row.newUsers / row.activeUsers) * 100) : 0;
                          return (
                            <tr key={row.day}>
                              <td className="font-mono" style={{ fontWeight: 700 }}>{row.day}</td>
                              <td className="font-mono" style={{ color: '#fda4af', fontWeight: 700 }}>{row.activeUsers.toLocaleString()} người</td>
                              <td className="font-mono" style={{ color: '#fcd34d' }}>+{row.newUsers.toLocaleString()}</td>
                              <td className="font-mono" style={{ color: '#7dd3fc' }}>+{row.newTeams} đội</td>
                              <td className="font-mono">{ratio}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> 7 ngày qua có <strong>+{totalNewUsersPeriod}</strong> tài khoản mới và <strong>+{totalNewTeamsPeriod}</strong> đội tuyển mới; đỉnh hoạt động rơi vào ngày <strong>{peakUserDay.day}</strong> ({peakUserDay.activeUsers} người).
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('accounts')}>
                      Mở Tài Khoản & Đội Tuyển →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 2. BALANCED 2-COL DONUT + LEGEND (SPAN 5): PRIZE & ESCROW         */}
        {/* ================================================================= */}
        {showPrizeEscrow && (
          <article
            className={`bento-chart-card span-5 tier-medium row-tier-1 ${
              isChartExpanded('prize_escrow') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 1 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('prize_escrow')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip gold">KHO BẠC</span>
                <h3>Cơ Cấu Quỹ Thưởng & Ký Quỹ</h3>
                <HelpPopover
                  title="Cơ Cấu Quỹ Thưởng & Ký Quỹ"
                  summary="Hiển thị tỉ lệ chia quỹ thưởng của các giải đang mở để Admin đối chiếu mức chi trả trước khi giải ngân."
                  bullets={[
                    'Toàn bộ lệ phí đăng ký được tạm giữ an toàn cho đến khi giải hoàn tất.',
                    'Tự động phân bổ cho Top 1, Top 2, Top 3, quỹ nền tảng và thù lao Trọng tài.',
                  ]}
                />
              </div>
              {isChartExpanded('prize_escrow') && (
                <button
                  type="button"
                  className="inline-collapse-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChartInlineExpand('prize_escrow');
                  }}
                >
                  ✕ Thu gọn
                </button>
              )}
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage center-stage">
                <div className="bento-pro-donut-split">
                  <svg viewBox="0 0 184 184" style={{ width: '190px', height: '190px', margin: '0 auto', overflow: 'visible' }}>
                    <defs>
                      <filter id="donutSoftGlow" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="3.4" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>
                    {/* Subtle inner decorative ring */}
                    <circle cx="92" cy="92" r="50" fill="none" stroke="rgba(255,195,0,0.24)" strokeDasharray="2 3" strokeWidth="1" />
                    <circle cx="92" cy="92" r={donutRadius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="16" />
                    {refinedPrizeSegments.map((seg, idx) => {
                      const segPct = seg.percentage ?? 0;
                      const dash = (segPct / 100) * donutCircumference;
                      const offset = -(donutAccumPct / 100) * donutCircumference;
                      donutAccumPct += segPct;
                      const isHovered = hoveredDonutIdx === idx;
                      return (
                        <circle
                          key={idx}
                          cx="92"
                          cy="92"
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isHovered ? 20 : 16}
                          strokeLinecap="butt"
                          strokeDasharray={`${Math.max(0, dash - 2.5)} ${donutCircumference}`}
                          strokeDashoffset={offset}
                          transform="rotate(-90 92 92)"
                          filter="url(#donutSoftGlow)"
                          opacity={hoveredDonutIdx === null || isHovered ? 1 : 0.35}
                          onMouseEnter={() => {
                            setHoveredDonutIdx(idx);
                            playHoverTick();
                          }}
                          onMouseLeave={() => setHoveredDonutIdx(null)}
                          style={{ cursor: 'pointer', transition: 'stroke-width 0.18s ease, opacity 0.18s ease' }}
                        />
                      );
                    })}
                    <text x="92" y="84" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontFamily="var(--font-mono)" letterSpacing="0.06em">
                      ESCROW GIỮ
                    </text>
                    <text x="92" y="104" textAnchor="middle" fill="#ffffff" fontSize="15.5" fontWeight="800" fontFamily="var(--font-mono)">
                      {escrowHeldAmount.toLocaleString()} V
                    </text>
                  </svg>

                  {/* Right column: crisp 5-row vertical breakdown so card is balanced & lush */}
                  <div className="bento-pro-donut-legend">
                    {refinedPrizeSegments.map((seg, idx) => (
                      <div
                        key={idx}
                        className={`bento-pro-donut-legend-item ${hoveredDonutIdx === idx ? 'active' : ''}`}
                        onMouseEnter={() => {
                          setHoveredDonutIdx(idx);
                          playHoverTick();
                        }}
                        onMouseLeave={() => setHoveredDonutIdx(null)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: seg.color, boxShadow: `0 0 6px ${seg.color}`, flexShrink: 0 }} />
                          {seg.label}
                        </span>
                        <span className="font-mono" style={{ color: seg.color, fontWeight: 800, whiteSpace: 'nowrap' }}>
                          {seg.percentage ?? 0}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">QUY ĐỔI THAM CHIẾU</span>
                    <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                      {(escrowHeldAmount * 1000).toLocaleString()} đ
                    </strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">ĐỐI SOÁT SỔ CÁI</span>
                    <strong className="m-val font-mono" style={{ color: isLedgerZeroDelta ? '#6ee7b7' : '#fb7185' }}>
                      Δ = {Number(ledgerDeltaV || 0).toFixed(2)} V
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('prize_escrow') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG KÝ QUỸ ESCROW</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>{escrowHeldAmount.toLocaleString()} V</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">QUY ĐỔI THAM CHIẾU</span>
                      <strong className="m-val font-mono">{(escrowHeldAmount * 1000).toLocaleString()} đ</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">SỐ HẠNG MỤC CHIA</span>
                      <strong className="m-val font-mono">{refinedPrizeSegments.length} Khoản</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐỐI SOÁT SỔ CÁI</span>
                      <strong className="m-val font-mono" style={{ color: isLedgerZeroDelta ? '#6ee7b7' : '#fb7185' }}>
                        Δ = {Number(ledgerDeltaV || 0).toFixed(2)} V
                      </strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Hạng mục phân bổ</th>
                          <th>Giá trị V</th>
                          <th>Tỉ lệ (%)</th>
                          <th>Vai trò hạch toán</th>
                        </tr>
                      </thead>
                      <tbody>
                        {refinedPrizeSegments.map((seg, idx) => (
                          <tr key={idx}>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: seg.color }} />
                                {seg.label}
                              </span>
                            </td>
                            <td className="font-mono" style={{ fontWeight: 700, color: '#fcd34d' }}>{seg.formattedValue}</td>
                            <td className="font-mono">{seg.percentage ?? 0}%</td>
                            <td style={{ color: '#94a3b8' }}>
                              {idx < 3 ? 'Trả trực tiếp vào ví tuyển thủ thắng giải' : idx === 3 ? 'Dự phòng quỹ giải & vận hành' : 'Chi trả sau khi chốt biên bản ca trực'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> Quỹ đang tạm giữ an toàn <strong>{escrowHeldAmount.toLocaleString()} V</strong>. Mọi giải ngân chỉ kích hoạt sau khi hết khung khiếu nại và cân đối Nợ = Có.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('finance', 'payouts')}>
                      Mở Tài Chính & Chi Trả →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 3. DUAL BARS WITH Y-AXIS SCALE (SPAN 4): 7-DAY CASHFLOW V         */}
        {/* ================================================================= */}
        {showCashflow && (
          <article
            className={`bento-chart-card span-4 tier-medium row-tier-2 ${
              isChartExpanded('cashflow_v') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 2 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('cashflow_v')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip green">DÒNG TIỀN V</span>
                <h3>Dòng Tiền Vào / Ra (7N)</h3>
                <HelpPopover
                  title="Dòng Tiền V Vào / Ra & Nợ Phạt No-Show"
                  summary="So sánh tổng lượng điểm V đi vào (Nạp V, thu phí giải) và đi ra (chi trả giải thưởng, hoàn phí, thù lao Trọng tài) trong 7 ngày gần nhất."
                  bullets={[
                    'Cột xanh ngọc: Dòng V thu vào / tạm giữ.',
                    'Cột đỏ hồng: Dòng V chi trả thưởng / hoàn phí.',
                    'Theo dõi kèm tổng nợ phạt No-Show chưa thu hồi.',
                  ]}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="bento-pro-legend-inline">
                  <span className="bento-pro-legend-dot" style={{ '--dot-c': '#00e676' } as React.CSSProperties}>Vào</span>
                  <span className="bento-pro-legend-dot" style={{ '--dot-c': '#ff2a5f' } as React.CSSProperties}>Ra</span>
                </div>
                {isChartExpanded('cashflow_v') && (
                  <button
                    type="button"
                    className="inline-collapse-chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleChartInlineExpand('cashflow_v');
                    }}
                  >
                    ✕ Thu gọn
                  </button>
                )}
              </div>
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage fill-stage" style={{ position: 'relative' }}>
                <div className="bento-pro-cash-wrap">
                  <div className="bento-pro-cash-yaxis">
                    <span>{formatCompactAxis(maxCashV)}</span>
                    <span>{formatCompactAxis(maxCashV / 2)}</span>
                    <span>0</span>
                  </div>
                  <div className="bento-pro-cash-bars">
                    {safeCashSeries.map((c, idx) => {
                      const inH = Math.max(8, Math.round((c.inflowV / maxCashV) * 102));
                      const outH = Math.max(8, Math.round((c.outflowV / maxCashV) * 102));
                      const isHovered = hoveredCashIdx === idx;
                      return (
                        <div
                          key={c.day}
                          onMouseEnter={() => {
                            setHoveredCashIdx(idx);
                            playHoverTick();
                          }}
                          onMouseLeave={() => setHoveredCashIdx(null)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 5,
                            cursor: 'pointer',
                            opacity: hoveredCashIdx === null || isHovered ? 1 : 0.38,
                            transition: 'opacity 0.16s ease',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: '108px' }}>
                            <div
                              style={{
                                width: 10,
                                height: `${inH}px`,
                                borderRadius: '4px 4px 1px 1px',
                                background: 'linear-gradient(180deg, #00ff88 0%, rgba(0,230,118,0.68) 45%, rgba(0,230,118,0.16) 100%)',
                                borderTop: '2px solid #e0ffef',
                                boxShadow: isHovered
                                  ? '0 0 16px rgba(0,230,118,0.75)'
                                  : '0 0 8px rgba(0,230,118,0.28)',
                              }}
                            />
                            <div
                              style={{
                                width: 10,
                                height: `${outH}px`,
                                borderRadius: '4px 4px 1px 1px',
                                background: 'linear-gradient(180deg, #ff3366 0%, rgba(255,30,77,0.68) 45%, rgba(255,30,77,0.16) 100%)',
                                borderTop: '2px solid #ffe0ea',
                                boxShadow: isHovered
                                  ? '0 0 16px rgba(255,30,77,0.75)'
                                  : '0 0 8px rgba(255,30,77,0.28)',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '9.5px', fontFamily: 'var(--font-mono)', color: isHovered ? '#f8fafc' : '#94a3b8' }}>
                            {c.day.slice(0, 5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {hoveredCashIdx !== null && safeCashSeries[hoveredCashIdx] && (
                  <div className="chart-point-floating-hud" style={{ left: '54%' }}>
                    <span className="hud-pt-time">[{safeCashSeries[hoveredCashIdx].day}]</span>
                    <span className="hud-pt-primary" style={{ color: '#6ee7b7' }}>
                      +{safeCashSeries[hoveredCashIdx].inflowV.toLocaleString()} V
                    </span>
                    <span className="hud-pt-secondary" style={{ color: '#fda4af' }}>
                      -{safeCashSeries[hoveredCashIdx].outflowV.toLocaleString()} V ({safeCashSeries[hoveredCashIdx].txCount} GD)
                    </span>
                  </div>
                )}
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">VÀO / RA (7N)</span>
                    <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>
                      +{formatCompactAxis(totalInflow7d)} / -{formatCompactAxis(totalOutflow7d)} V
                    </strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">NỢ PHẠT TREO</span>
                    <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                      {cashflowData.unpaidPenaltyV.toLocaleString()} V
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('cashflow_v') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG VÀO (7N)</span>
                      <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>+{totalInflow7d.toLocaleString()} V</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG RA (7N)</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>-{totalOutflow7d.toLocaleString()} V</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">CHÊNH LỆCH RÒNG</span>
                      <strong className="m-val font-mono" style={{ color: netCash7d >= 0 ? '#6ee7b7' : '#fb7185' }}>
                        {netCash7d >= 0 ? '+' : ''}{netCash7d.toLocaleString()} V
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">NỢ PHẠT TREO</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>{cashflowData.unpaidPenaltyV.toLocaleString()} V</strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Ngày</th>
                          <th>Dòng Vào (+V)</th>
                          <th>Dòng Ra (-V)</th>
                          <th>Ròng trong ngày</th>
                          <th>Số giao dịch</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeCashSeries.map((c) => {
                          const net = c.inflowV - c.outflowV;
                          return (
                            <tr key={c.day}>
                              <td className="font-mono" style={{ fontWeight: 700 }}>{c.day}</td>
                              <td className="font-mono" style={{ color: '#6ee7b7' }}>+{c.inflowV.toLocaleString()} V</td>
                              <td className="font-mono" style={{ color: '#fda4af' }}>-{c.outflowV.toLocaleString()} V</td>
                              <td className="font-mono" style={{ color: net >= 0 ? '#6ee7b7' : '#fb7185', fontWeight: 700 }}>
                                {net >= 0 ? '+' : ''}{net.toLocaleString()} V
                              </td>
                              <td className="font-mono">{c.txCount} bút toán</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> 7 ngày ghi nhận <strong>{totalTx7d}</strong> bút toán, dòng tiền ròng <strong>{netCash7d >= 0 ? '+' : ''}{netCash7d.toLocaleString()} V</strong>. Đã thu hồi <strong>{cashflowData.penaltyPaidV.toLocaleString()} V</strong> / {cashflowData.penaltyPrincipalV.toLocaleString()} V nợ phạt No-Show.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('finance', 'ledger')}>
                      Mở Sổ Cái & Đối Soát →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 4. CHRONOGRAPH SEMI-CIRCLE GAUGE (SPAN 4): OPERATOR WORKFORCE     */}
        {/* ================================================================= */}
        {showOperators && (
          <article
            className={`bento-chart-card span-4 tier-medium row-tier-2 ${
              isChartExpanded('operator_workforce') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 3 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('operator_workforce')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip cyan">TRỌNG TÀI</span>
                <h3>Đội Ngũ Trọng Tài & Ca Trực</h3>
                <HelpPopover
                  title="Đội Ngũ Trọng Tài & Chất Lượng Ca Trực"
                  summary="Đo tỉ lệ hoàn thành ca trực bằng đồng hồ bán nguyệt, hiển thị điểm đánh giá sao trung bình và phân bố Trọng tài theo 3 bậc uy tín."
                  bullets={[
                    'Vòng cung bán nguyệt thể hiện tỉ lệ hoàn thành ca đúng hạn.',
                    '3 thẻ dưới là lực lượng Trọng tài đang hoạt động (Uy tín / Chuẩn / Tập sự).',
                  ]}
                />
              </div>
              {isChartExpanded('operator_workforce') && (
                <button
                  type="button"
                  className="inline-collapse-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChartInlineExpand('operator_workforce');
                  }}
                >
                  ✕ Thu gọn
                </button>
              )}
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage center-stage">
                <div className="bento-pro-gauge-stage">
                  <svg viewBox="0 0 240 124" className="bento-pro-gauge-svg">
                    <defs>
                      <linearGradient id="opGaugeLuxury" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#00e5ff" />
                        <stop offset="52%" stopColor="#00e676" />
                        <stop offset="100%" stopColor="#ffc300" />
                      </linearGradient>
                      <filter id="gaugeArcGlow" x="-25%" y="-30%" width="150%" height="160%">
                        <feGaussianBlur stdDeviation="3.8" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                      <filter id="gaugeOrbGlow" x="-60%" y="-60%" width="220%" height="220%">
                        <feGaussianBlur stdDeviation="3.8" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    {/* Subtle inner decorative arc */}
                    <path
                      d={`M ${gaugeCx - (gaugeRadius - 15)} ${gaugeCy} A ${gaugeRadius - 15} ${gaugeRadius - 15} 0 0 1 ${gaugeCx + (gaugeRadius - 15)} ${gaugeCy}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="2 4"
                      strokeWidth="1"
                    />

                    {/* 19 Precision Radial Chronograph Tick Marks */}
                    {gaugeTicks.map((t, idx) => (
                      <line
                        key={idx}
                        x1={t.x1}
                        y1={t.y1}
                        x2={t.x2}
                        y2={t.y2}
                        stroke={t.active ? 'rgba(255, 195, 0, 0.82)' : 'rgba(148, 163, 184, 0.24)'}
                        strokeWidth={t.isMajor ? 1.8 : 1.1}
                        strokeLinecap="round"
                      />
                    ))}

                    {/* Track semi-circle (Bold & Substantial) */}
                    <path
                      d={`M ${gaugeCx - gaugeRadius} ${gaugeCy} A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${gaugeCx + gaugeRadius} ${gaugeCy}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="15"
                      strokeLinecap="round"
                    />
                    {/* Active luminous semi-circle */}
                    <path
                      d={`M ${gaugeCx - gaugeRadius} ${gaugeCy} A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${gaugeCx + gaugeRadius} ${gaugeCy}`}
                      fill="none"
                      stroke="url(#opGaugeLuxury)"
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeDasharray={`${gaugeFillLen} ${gaugeArcLength}`}
                      filter="url(#gaugeArcGlow)"
                    />
                    {/* Specular white inner highlight along arc */}
                    <path
                      d={`M ${gaugeCx - gaugeRadius} ${gaugeCy} A ${gaugeRadius} ${gaugeRadius} 0 0 1 ${gaugeCx + gaugeRadius} ${gaugeCy}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.55)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={`${gaugeFillLen} ${gaugeArcLength}`}
                    />
                    {/* Glowing endpoint orb */}
                    <circle cx={orbX} cy={orbY} r="7" fill="#fffbeb" stroke="#ffc300" strokeWidth="2.2" filter="url(#gaugeOrbGlow)" />

                    <text x="120" y="78" textAnchor="middle" fill="#ffffff" fontSize="27" fontWeight="800" fontFamily="var(--font-mono)">
                      {opCompletionPct}%
                    </text>
                    <text x="120" y="98" textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontFamily="var(--font-mono)">
                      HOÀN THÀNH CA • ★ {operatorWorkforce.avgRating > 0 ? operatorWorkforce.avgRating.toFixed(1) : '—'}
                    </text>
                  </svg>

                  <div className="bento-pro-tier-chips">
                    <div className="bento-pro-tier-chip" style={{ borderColor: 'rgba(0,230,118,0.45)', boxShadow: 'inset 0 1px 0 rgba(0,230,118,0.35)' }}>
                      <span>Uy tín</span>
                      <strong style={{ color: '#00e676', textShadow: '0 0 10px rgba(0,230,118,0.45)' }}>{operatorWorkforce.trusted}</strong>
                    </div>
                    <div className="bento-pro-tier-chip" style={{ borderColor: 'rgba(0,229,255,0.45)', boxShadow: 'inset 0 1px 0 rgba(0,229,255,0.35)' }}>
                      <span>Chuẩn</span>
                      <strong style={{ color: '#00e5ff', textShadow: '0 0 10px rgba(0,229,255,0.45)' }}>{operatorWorkforce.qualified}</strong>
                    </div>
                    <div className="bento-pro-tier-chip" style={{ borderColor: 'rgba(255,195,0,0.45)', boxShadow: 'inset 0 1px 0 rgba(255,195,0,0.35)' }}>
                      <span>Tập sự</span>
                      <strong style={{ color: '#ffc300', textShadow: '0 0 10px rgba(255,195,0,0.45)' }}>{operatorWorkforce.probation}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">CA ĐÃ HOÀN TẤT</span>
                    <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>{operatorWorkforce.completedShifts} ca</strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">ĐANG TRỰC / ĐƠN MỚI</span>
                    <strong className="m-val font-mono" style={{ color: '#7dd3fc' }}>
                      {operatorWorkforce.activeShifts} trực • {operatorWorkforce.pendingApplications} đơn
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('operator_workforce') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG TRỌNG TÀI</span>
                      <strong className="m-val font-mono">{operatorWorkforce.totalOperators} Người</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐIỂM SAO TRUNG BÌNH</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                        ★ {operatorWorkforce.avgRating > 0 ? operatorWorkforce.avgRating.toFixed(1) : '—'} ({operatorWorkforce.reviewCount} lượt)
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">VẮNG / HỦY MUỘN</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>
                        {operatorWorkforce.noShowShifts + operatorWorkforce.lateCancelledShifts} ca
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐƠN ỨNG TUYỂN CHỜ</span>
                      <strong className="m-val font-mono" style={{ color: '#7dd3fc' }}>{operatorWorkforce.pendingApplications} Hồ sơ</strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Phân bậc Trọng tài</th>
                          <th>Số lượng</th>
                          <th>Tỉ trọng</th>
                          <th>Phạm vi phụ trách</th>
                        </tr>
                      </thead>
                      <tbody>
                        {opTierRows.map((row) => {
                          const pct =
                            operatorWorkforce.totalOperators > 0
                              ? Math.round((row.count / operatorWorkforce.totalOperators) * 100)
                              : 0;
                          return (
                            <tr key={row.label}>
                              <td>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: row.color }} />
                                  {row.label}
                                </span>
                              </td>
                              <td className="font-mono" style={{ color: row.color, fontWeight: 700 }}>{row.count}</td>
                              <td className="font-mono">{pct}%</td>
                              <td style={{ color: '#94a3b8' }}>{row.desc}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> Tỉ lệ hoàn thành ca đạt <strong>{opCompletionPct}%</strong> ({operatorWorkforce.completedShifts} ca hoàn tất). Hiện có <strong>{operatorWorkforce.pendingApplications}</strong> đơn đăng ký Trọng tài đang chờ thẩm định.
                    </span>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => navigateSafe('operators', operatorWorkforce.pendingApplications > 0 ? 'applications' : 'operators')}
                    >
                      Mở Quản Lý Trọng Tài →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 5. 4-COLUMN GLASS PILLARS + RIBBON (SPAN 4): 4 OFFICIAL GAMES     */}
        {/* ================================================================= */}
        {showGameShare && (
          <article
            className={`bento-chart-card span-4 tier-medium row-tier-2 ${
              isChartExpanded('game_share') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 4 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('game_share')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip violet">4 BỘ MÔN</span>
                <h3>Phân Bổ 4 Bộ Môn Thi Đấu</h3>
                <HelpPopover
                  title="Phân Bổ 4 Bộ Môn Thi Đấu"
                  summary="So sánh số lượng giải đấu và tài khoản game đã liên kết của 4 bộ môn chính thức: Liên Quân Mobile, Free Fire, PUBG Mobile và Tốc Chiến."
                  bullets={[
                    'Thanh trên cùng thể hiện tỉ trọng tổng 100% giữa 4 tựa game.',
                    '4 trụ đứng cho thấy số lượng giải và độ sôi động của từng bộ môn.',
                  ]}
                />
              </div>
              {isChartExpanded('game_share') && (
                <button
                  type="button"
                  className="inline-collapse-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChartInlineExpand('game_share');
                  }}
                >
                  ✕ Thu gọn
                </button>
              )}
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage fill-stage">
                <div className="bento-pro-games-stage">
                  {/* Top 100% stacked proportion ribbon */}
                  <div className="bento-pro-ribbon">
                    {normalizedGameDist.map((g, i) => (
                      <div
                        key={i}
                        style={{
                          width: `${Math.max(8, g.pct)}%`,
                          background: g.color,
                          height: '100%',
                          opacity: hoveredGameIdx === null || hoveredGameIdx === i ? 0.92 : 0.35,
                          transition: 'opacity 0.16s ease',
                        }}
                      />
                    ))}
                  </div>

                  {/* 4 Spacious Vertical Glass Pillars inside Span-4 */}
                  <div className="bento-pro-pillars-grid">
                    {normalizedGameDist.map((g, i) => {
                      const isHovered = hoveredGameIdx === i;
                      const barPct = Math.max(20, Math.round((g.pct / maxGamePct) * 100));
                      const shortName = g.label
                        .replace(' Mobile', '')
                        .replace('LMHT: ', '')
                        .replace(' Booyah', '');
                      return (
                        <div
                          key={i}
                          className="bento-pro-pillar-col"
                          onMouseEnter={() => {
                            setHoveredGameIdx(i);
                            playHoverTick();
                          }}
                          onMouseLeave={() => setHoveredGameIdx(null)}
                          style={{ opacity: hoveredGameIdx === null || isHovered ? 1 : 0.42 }}
                        >
                          <span className="bento-pro-pillar-pct" style={{ color: g.color }}>
                            {g.pct}%
                          </span>
                          <div className="bento-pro-pillar-track">
                            <div
                              className="bento-pro-pillar-bar"
                              style={{
                                height: `${barPct}%`,
                                background: `linear-gradient(180deg, ${g.color} 0%, ${g.color}88 45%, ${g.color}22 100%)`,
                                boxShadow: isHovered
                                  ? `0 0 18px ${g.color}cc, inset 0 0 8px rgba(255,255,255,0.45)`
                                  : `0 0 10px ${g.color}48`,
                              }}
                            />
                          </div>
                          <span className="bento-pro-pillar-label" title={g.label}>
                            {shortName}
                          </span>
                          <span className="bento-pro-pillar-sub">{g.value} giải</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="bento-hover-metrics">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
                  {normalizedGameDist.slice(0, 3).map((g, i) => (
                    <div key={i} className="c-legend-row" style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', borderRadius: 6, fontSize: '11px' }}>
                      <span style={{ color: '#e2e8f0' }}>{g.label}</span>
                      <strong className="font-mono" style={{ color: g.color }}>{g.formattedValue}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {isChartExpanded('game_share') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">BỘ MÔN DẪN ĐẦU</span>
                      <strong className="m-val font-mono" style={{ color: leadingGame.color }}>
                        {leadingGame.label.replace(' Mobile', '')} ({leadingGame.pct}%)
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG SỐ GIẢI</span>
                      <strong className="m-val font-mono">{totalGameRaw} Giải</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG IGN LIÊN KẾT</span>
                      <strong className="m-val font-mono" style={{ color: '#7dd3fc' }}>
                        {userGrowthSummary.linkedGameAccounts.toLocaleString()} IGN
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">DANH MỤC CHÍNH THỨC</span>
                      <strong className="m-val font-mono">4 Tựa game</strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Bộ môn Esports</th>
                          <th>Số giải</th>
                          <th>Tỉ trọng</th>
                          <th>Quy mô & Tài khoản liên kết</th>
                        </tr>
                      </thead>
                      <tbody>
                        {normalizedGameDist.map((g, i) => (
                          <tr key={i}>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: g.color }} />
                                <strong>{g.label}</strong>
                              </span>
                            </td>
                            <td className="font-mono" style={{ color: g.color, fontWeight: 700 }}>{g.value} giải</td>
                            <td className="font-mono">{g.pct}%</td>
                            <td style={{ color: '#cbd5e1' }}>{g.formattedValue} • {g.subLabel}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> <strong>{leadingGame.label}</strong> đang dẫn đầu với <strong>{leadingGame.pct}%</strong> tổng số giải. Có thể cân nhắc mở thêm lịch giải cho các tựa game còn lại để cân bằng hệ sinh thái.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('competition')}>
                      Mở Cấu Hình Giải & Bộ Môn →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 6. BEVELED SVG TRAPEZOID FUNNEL (SPAN 4): LIFECYCLE FUNNEL        */}
        {/* ================================================================= */}
        {showFunnel && (
          <article
            className={`bento-chart-card span-4 tier-compact row-tier-3 ${
              isChartExpanded('lifecycle_funnel') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 5 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('lifecycle_funnel')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip cyan">VÒNG ĐỜI</span>
                <h3>Phễu Vòng Đời Giải Đấu</h3>
                <HelpPopover
                  title="Tiến Độ Vòng Đời Giải Đấu"
                  summary="Biểu đồ phễu hình thang mô phỏng tỉ lệ chuyển đổi qua 5 bước của giải đấu để phát hiện nhanh điểm nghẽn."
                  bullets={[
                    '1. Đăng ký → 2. Ký quỹ → 3. Khóa đội hình → 4. Thi đấu → 5. Trao thưởng.',
                    'Bên trái ghi số thứ tự bước, bên phải ghi mức giảm so với bước trước.',
                  ]}
                />
              </div>
              {isChartExpanded('lifecycle_funnel') && (
                <button
                  type="button"
                  className="inline-collapse-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChartInlineExpand('lifecycle_funnel');
                  }}
                >
                  ✕ Thu gọn
                </button>
              )}
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage center-stage">
                <svg viewBox="0 0 330 168" className="bento-pro-funnel-svg">
                  <defs>
                    {REFINED_FUNNEL_PALETTE.map((col, idx) => (
                      <linearGradient key={idx} id={`funnelGrad${idx}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor={col} stopOpacity="0.22" />
                        <stop offset="50%" stopColor={col} stopOpacity="0.54" />
                        <stop offset="100%" stopColor={col} stopOpacity="0.22" />
                      </linearGradient>
                    ))}
                    <filter id="funnelEdgeGlow" x="-10%" y="-20%" width="120%" height="140%">
                      <feGaussianBlur stdDeviation="2.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  {funnelSteps.map((st, idx) => {
                    const cx = 160;
                    const topW = Math.max(78, (st.percentage / 100) * 230);
                    const nextPct =
                      idx < funnelSteps.length - 1
                        ? funnelSteps[idx + 1].percentage
                        : Math.max(22, st.percentage * 0.8);
                    const botW = Math.max(66, (nextPct / 100) * 230);
                    const yTop = 5 + idx * 32;
                    const yBot = yTop + 26;
                    const points = `${(cx - topW / 2).toFixed(1)},${yTop} ${(cx + topW / 2).toFixed(1)},${yTop} ${(cx + botW / 2).toFixed(1)},${yBot} ${(cx - botW / 2).toFixed(1)},${yBot}`;
                    const color = REFINED_FUNNEL_PALETTE[idx % REFINED_FUNNEL_PALETTE.length];
                    const drop =
                      idx === 0
                        ? 0
                        : Math.max(0, Number((funnelSteps[idx - 1].percentage - st.percentage).toFixed(1)));
                    const isHovered = hoveredFunnelIdx === idx;
                    return (
                      <g
                        key={idx}
                        onMouseEnter={() => {
                          setHoveredFunnelIdx(idx);
                          playHoverTick();
                        }}
                        onMouseLeave={() => setHoveredFunnelIdx(null)}
                        style={{
                          cursor: 'pointer',
                          opacity: hoveredFunnelIdx === null || isHovered ? 1 : 0.38,
                          transition: 'opacity 0.16s ease',
                        }}
                      >
                        {/* Left step index */}
                        <text x="16" y={yTop + 16.5} textAnchor="middle" fill="#64748b" fontSize="9.5" fontWeight="700" fontFamily="var(--font-mono)">
                          0{idx + 1}
                        </text>
                        <polygon
                          points={points}
                          fill={`url(#funnelGrad${idx})`}
                          stroke={color}
                          strokeOpacity={isHovered ? 1 : 0.85}
                          strokeWidth={isHovered ? 2 : 1.3}
                          filter="url(#funnelEdgeGlow)"
                        />
                        {/* Specular top crystal bevel hairline */}
                        <line
                          x1={(cx - topW / 2 + 2).toFixed(1)}
                          y1={yTop + 0.8}
                          x2={(cx + topW / 2 - 2).toFixed(1)}
                          y2={yTop + 0.8}
                          stroke="rgba(255,255,255,0.55)"
                          strokeWidth="0.9"
                        />
                        <text
                          x={cx}
                          y={yTop + 16.5}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {st.label} • {st.percentage}%
                        </text>
                        {/* Right drop-off delta */}
                        <text
                          x="316"
                          y={yTop + 16.5}
                          textAnchor="end"
                          fill={drop > 15 ? '#fb7185' : '#94a3b8'}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                        >
                          {idx === 0 ? '100%' : `-${drop}%`}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  {funnelSteps.slice(0, 3).map((st, idx) => (
                    <div key={idx} className="bento-metric-pill">
                      <span className="m-label">{st.label.toUpperCase()}</span>
                      <strong className="m-val font-mono" style={{ color: REFINED_FUNNEL_PALETTE[idx] }}>
                        {st.count.toLocaleString()} ({st.percentage}%)
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {isChartExpanded('lifecycle_funnel') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐẦU VÀO ĐĂNG KÝ</span>
                      <strong className="m-val font-mono">{(funnelSteps[0]?.count ?? 0).toLocaleString()}</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐÃ KHÓA ĐỘI HÌNH</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                        {(funnelSteps[2]?.percentage ?? 0)}%
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">HOÀN TẤT TRAO THƯỞNG</span>
                      <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>
                        {(funnelSteps[funnelSteps.length - 1]?.percentage ?? 0)}%
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">ĐỘ RỚT LỚN NHẤT</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>
                        -{funnelBiggestDrop.drop}%
                      </strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Giai đoạn</th>
                          <th>Số lượng</th>
                          <th>Tỉ lệ giữ lại</th>
                          <th>Biến động bước trước</th>
                          <th>Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody>
                        {funnelSteps.map((st, idx) => {
                          const drop =
                            idx === 0
                              ? 0
                              : Math.max(0, Number((funnelSteps[idx - 1].percentage - st.percentage).toFixed(1)));
                          return (
                            <tr key={idx}>
                              <td>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: REFINED_FUNNEL_PALETTE[idx] }} />
                                  {idx + 1}. {st.label}
                                </span>
                              </td>
                              <td className="font-mono" style={{ fontWeight: 700 }}>{st.count.toLocaleString()}</td>
                              <td className="font-mono" style={{ color: REFINED_FUNNEL_PALETTE[idx], fontWeight: 700 }}>{st.percentage}%</td>
                              <td className="font-mono" style={{ color: drop > 15 ? '#fb7185' : '#94a3b8' }}>
                                {idx === 0 ? 'Mốc gốc' : `-${drop}%`}
                              </td>
                              <td style={{ color: '#94a3b8' }}>{st.description}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> Bước giảm mạnh nhất là từ <strong>{funnelBiggestDrop.from || 'Khóa đội'}</strong> sang <strong>{funnelBiggestDrop.to || 'Thi đấu'}</strong> (-{funnelBiggestDrop.drop}%). Kiểm tra các giải đang chờ duyệt hoặc chưa khóa roster.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('instances', 'approvals')}>
                      Mở Điều Hành Giải Đấu →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 7. 5-AXIS SAFETY RADAR WITH CORE SCORE (SPAN 4): MODERATION       */}
        {/* ================================================================= */}
        {showModeration && (
          <article
            className={`bento-chart-card span-4 tier-compact row-tier-3 ${
              isChartExpanded('moderation_health') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 6 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('moderation_health')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className="tier-chip crimson">AN TOÀN</span>
                <h3>Đa Giác An Toàn & Chế Tài</h3>
                <HelpPopover
                  title="Đa Giác Radar 5 Trục An Toàn Cộng Đồng"
                  summary="Đánh giá trực quan độ sạch của cộng đồng trên 5 trụ cột: Chống gian lận, Đủ mặt thi đấu, Xử lý báo cáo, Ổn định phán quyết và Tài khoản sạch."
                  bullets={[
                    'Điểm an toàn tổng hợp hiển thị ở góc trên phải; đa giác càng nở đều gần 100% càng an toàn.',
                    'Nếu 1 đỉnh bị lõm, bấm mở thẻ để xem bảng chế tài và điều hướng sang Kiểm Duyệt.',
                  ]}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: 'rgba(0, 230, 118, 0.14)',
                    border: '1px solid rgba(0, 230, 118, 0.4)',
                    color: '#00e676',
                    textShadow: '0 0 8px rgba(0, 230, 118, 0.45)',
                  }}
                >
                  {avgSafetyScore}/100
                </span>
                {isChartExpanded('moderation_health') && (
                  <button
                    type="button"
                    className="inline-collapse-chip"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleChartInlineExpand('moderation_health');
                    }}
                  >
                    ✕ Thu gọn
                  </button>
                )}
              </div>
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage center-stage">
                <div className="bento-pro-radar-stage">
                  <svg viewBox="0 0 340 202" className="bento-pro-radar-svg">
                    <defs>
                      <linearGradient id="safetyRadarGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="rgba(255, 30, 77, 0.30)" />
                        <stop offset="60%" stopColor="rgba(255, 42, 95, 0.16)" />
                        <stop offset="100%" stopColor="rgba(0, 229, 255, 0.16)" />
                      </linearGradient>
                      <linearGradient id="safetyRadarEdge" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ff1e4d" />
                        <stop offset="55%" stopColor="#ff4d79" />
                        <stop offset="100%" stopColor="#00e5ff" />
                      </linearGradient>
                      <filter id="radarGlow" x="-25%" y="-25%" width="150%" height="150%">
                        <feGaussianBlur stdDeviation="2.6" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    </defs>

                    {/* Outer subtle tactical orbit circle */}
                    <circle
                      cx={radarCx}
                      cy={radarCy}
                      r={radarMaxR + 6}
                      fill="none"
                      stroke="rgba(255, 42, 95, 0.14)"
                      strokeDasharray="2 5"
                      strokeWidth="1"
                    />

                    {/* 4 Crisp Concentric Spiderweb Pentagon Rings */}
                    {[25, 50, 75, 100].map((ring) => {
                      const ringPts = safetyRadarAxes
                        .map((_, idx) => {
                          const p = getRadarPoint(idx, ring);
                          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                        })
                        .join(' ');
                      return (
                        <polygon
                          key={ring}
                          points={ringPts}
                          fill={ring === 100 ? 'rgba(6, 10, 22, 0.38)' : 'none'}
                          stroke={ring === 100 ? 'rgba(148, 163, 184, 0.30)' : 'rgba(148, 163, 184, 0.16)'}
                          strokeDasharray={ring === 100 ? undefined : '3 3'}
                          strokeWidth={ring === 100 ? 1.2 : 0.9}
                        />
                      );
                    })}

                    {/* 5 Crisp Radial Spokes converging to pinpoint center */}
                    {safetyRadarAxes.map((_, idx) => {
                      const outer = getRadarPoint(idx, 100);
                      return (
                        <line
                          key={`spoke-${idx}`}
                          x1={radarCx}
                          y1={radarCy}
                          x2={outer.x}
                          y2={outer.y}
                          stroke="rgba(148, 163, 184, 0.22)"
                          strokeWidth="1"
                        />
                      );
                    })}

                    {/* Micro scale numbers (50, 100) along vertical axis */}
                    <text x={radarCx + 4} y={radarCy - radarMaxR * 0.5 + 3} fontSize="8" fill="#64748b" fontFamily="var(--font-mono)">
                      50
                    </text>

                    {/* Crystalline Holographic Data Pentagon (grid shines cleanly through!) */}
                    <polygon
                      points={radarPolyPts}
                      fill="url(#safetyRadarGlass)"
                      stroke="url(#safetyRadarEdge)"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      filter="url(#radarGlow)"
                    />
                    <polygon
                      points={radarPolyPts}
                      fill="none"
                      stroke="rgba(255, 241, 242, 0.55)"
                      strokeWidth="0.7"
                      strokeLinejoin="round"
                    />

                    {/* Clean glowing pinpoint origin (no bulky center circle!) */}
                    <circle cx={radarCx} cy={radarCy} r="2.6" fill="#ff2a5f" stroke="#ffffff" strokeWidth="0.9" />

                    {/* Jewel Vertex Orbs + 2-Line Pro Esports Labels */}
                    {safetyRadarAxes.map((axis, idx) => {
                      const pt = getRadarPoint(idx, axis.value);
                      const lblDist = idx === 0 ? 124 : idx === 2 || idx === 3 ? 128 : 122;
                      const lbl = getRadarPoint(idx, lblDist);
                      const isHovered = hoveredRadarIdx === idx;
                      const anchor =
                        idx === 0 ? 'middle' : lbl.x < radarCx - 10 ? 'end' : 'start';
                      const yOffset = idx === 0 ? -7 : idx === 2 || idx === 3 ? 6 : 0;
                      return (
                        <g
                          key={axis.label}
                          onMouseEnter={() => {
                            setHoveredRadarIdx(idx);
                            playHoverTick();
                          }}
                          onMouseLeave={() => setHoveredRadarIdx(null)}
                          style={{ cursor: 'pointer' }}
                        >
                          <circle cx={pt.x} cy={pt.y} r={isHovered ? 8.5 : 5.2} fill="rgba(255, 42, 95, 0.28)" />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isHovered ? 4.4 : 3}
                            fill="#ffffff"
                            stroke="#ff2a5f"
                            strokeWidth={isHovered ? 2 : 1.5}
                          />
                          <text
                            x={lbl.x}
                            y={lbl.y + yOffset}
                            textAnchor={anchor}
                            fill={isHovered ? '#ffffff' : '#e2e8f0'}
                            fontSize="9.8"
                            fontWeight={isHovered ? '800' : '600'}
                          >
                            {axis.label}
                          </text>
                          <text
                            x={lbl.x}
                            y={lbl.y + yOffset + 12}
                            textAnchor={anchor}
                            fill={axis.value >= 95 ? '#00e676' : axis.value >= 90 ? '#00e5ff' : '#ffc300'}
                            fontSize="9.5"
                            fontWeight="800"
                            fontFamily="var(--font-mono)"
                          >
                            {axis.value}%
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {hoveredRadarIdx !== null && safetyRadarAxes[hoveredRadarIdx] && (
                  <div className="chart-point-floating-hud" style={{ left: '50%' }}>
                    <span className="hud-pt-primary">
                      {safetyRadarAxes[hoveredRadarIdx].label}:{' '}
                      <strong>{safetyRadarAxes[hoveredRadarIdx].value}/100</strong>
                    </span>
                    <span className="hud-pt-secondary">
                      {safetyRadarAxes[hoveredRadarIdx].detail}
                    </span>
                  </div>
                )}
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">BÁO CÁO CHỜ XỬ LÝ</span>
                    <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                      {moderationHealth.pendingReports} / {moderationHealth.totalReports}
                    </strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">ÁN PHẠT HIỆU LỰC</span>
                    <strong className="m-val font-mono" style={{ color: '#fb7185' }}>
                      {totalSanctionsActive} Án phạt
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('moderation_health') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">CHỈ SỐ AN TOÀN</span>
                      <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>{avgSafetyScore} / 100</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">CHỜ DUYỆT KÉP</span>
                      <strong className="m-val font-mono" style={{ color: '#fb7185' }}>{moderationHealth.draftSanctions} Lệnh</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">BỎ GIẢI NO-SHOW</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>{moderationHealth.noShowCount} Ca</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">KHÁNG NGHỊ ĐANG MỞ</span>
                      <strong className="m-val font-mono" style={{ color: '#7dd3fc' }}>{moderationHealth.pendingAppeals} Đơn</strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Bậc thang chế tài</th>
                          <th>Số án phạt hiệu lực</th>
                          <th>Mô tả áp dụng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sanctionLadderRows.map((row) => (
                          <tr key={row.tier}>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: row.color }} />
                                {row.tier}
                              </span>
                            </td>
                            <td className="font-mono" style={{ color: row.color, fontWeight: 700 }}>{row.count}</td>
                            <td style={{ color: '#94a3b8' }}>{row.note}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> Điểm an toàn cộng đồng đạt <strong>{avgSafetyScore}/100</strong>. Hiện còn <strong>{moderationHealth.pendingReports}</strong> báo cáo chờ xem xét và <strong>{moderationHealth.draftSanctions}</strong> lệnh khóa chờ duyệt kép.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('moderation', 'sanctions')}>
                      Mở Kiểm Duyệt & Kỷ Luật →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}

        {/* ================================================================= */}
        {/* 8. SPECULAR 100% BAR + GLOWING LEDGER PULSE (SPAN 4)              */}
        {/* ================================================================= */}
        {showDisputeLedger && (
          <article
            className={`bento-chart-card span-4 tier-compact row-tier-3 ${
              isChartExpanded('dispute_spectrum') ? 'is-inline-expanded' : ''
            }`}
            style={{ '--card-idx': 7 } as React.CSSProperties}
            onMouseEnter={playHoverTick}
            onClick={() => toggleChartInlineExpand('dispute_spectrum')}
          >
            <div className="bento-card-head">
              <div className="bento-title-row">
                <span className={`tier-chip ${isLedgerZeroDelta ? 'green' : 'crimson'}`}>
                  {isLedgerZeroDelta ? 'SỔ CÁI Δ=0' : `LỆCH Δ=${ledgerDeltaV} V`}
                </span>
                <h3>Xác Minh Kết Quả & Sổ Cái</h3>
                <HelpPopover
                  title="Tỉ Lệ Xác Minh Kết Quả & Đối Soát Sổ Cái"
                  summary="Kết hợp tỉ lệ chất lượng chốt kết quả trận đấu (thanh 100% phía trên) với nhịp đối soát cân bằng Nợ/Có của Sổ cái kép phía dưới."
                  bullets={[
                    'Xanh ngọc: Trận chốt kết quả sạch, không phát sinh khiếu nại.',
                    'Đỏ hồng: Trận do Trọng tài trực ca phân xử cấp 1.',
                    'Vàng: Trận leo thang khiếu nại cần Admin xử lý cấp 2.',
                  ]}
                />
              </div>
              {isChartExpanded('dispute_spectrum') && (
                <button
                  type="button"
                  className="inline-collapse-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleChartInlineExpand('dispute_spectrum');
                  }}
                >
                  ✕ Thu gọn
                </button>
              )}
            </div>

            <div className="bento-stage-viewport">
              <div className="bento-visual-stage fill-stage">
                <div className="bento-pro-dispute-ledger">
                  <div className="bento-pro-seg-header">
                    <span>PHÂN BỔ XÁC MINH TRẬN ĐẤU</span>
                    <strong style={{ color: '#f8fafc' }}>{totalMatchesSpectrum} TRẬN</strong>
                  </div>

                  {/* Top: Single 100% Multi-Segment Specular Bar */}
                  <div className="bento-pro-seg-bar">
                    {disputeSpectrum.map((d, i) => (
                      <div
                        key={i}
                        onMouseEnter={() => {
                          setHoveredDisputeIdx(i);
                          playHoverTick();
                        }}
                        onMouseLeave={() => setHoveredDisputeIdx(null)}
                        style={{
                          width: `${Math.max(4, d.pct)}%`,
                          background: `linear-gradient(180deg, #ffffff55 0%, ${d.color} 28%, ${d.color}aa 100%)`,
                          boxShadow: `0 0 12px ${d.color}70`,
                          height: '100%',
                          cursor: 'pointer',
                          opacity: hoveredDisputeIdx === null || hoveredDisputeIdx === i ? 1 : 0.35,
                          transition: 'opacity 0.16s ease',
                        }}
                      />
                    ))}
                  </div>

                  {/* Middle: 3 Balanced Segment Counters */}
                  <div className="bento-pro-seg-legend">
                    {disputeSpectrum.map((d, i) => (
                      <div
                        key={i}
                        className="bento-pro-seg-stat"
                        style={{
                          borderTopColor: d.color,
                          borderColor: hoveredDisputeIdx === i ? d.color : undefined,
                        }}
                      >
                        <span title={d.tier}>{i === 0 ? 'Chốt sạch' : i === 1 ? 'Xử lý L1' : 'Khiếu nại L2'}</span>
                        <strong style={{ color: d.color }}>
                          {d.pct}% ({d.count})
                        </strong>
                      </div>
                    ))}
                  </div>

                  {/* Bottom: Full-Width Glowing Emerald Ledger Pulse */}
                  <div
                    className="bento-pro-pulse-box"
                    style={
                      !isLedgerZeroDelta
                        ? { borderColor: 'rgba(244,63,94,0.5)', background: 'rgba(28,8,12,0.75)' }
                        : undefined
                    }
                  >
                    <svg viewBox="0 0 240 36" style={{ flex: '1 1 auto', minWidth: '140px', maxWidth: '240px', height: '34px', overflow: 'visible' }}>
                      <defs>
                        <filter id="pulseNeonGlow" x="-15%" y="-50%" width="130%" height="200%">
                          <feGaussianBlur stdDeviation="3" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>
                      <line x1="0" y1="18" x2="240" y2="18" stroke="rgba(255,255,255,0.09)" strokeDasharray="2 3" />
                      <polyline
                        points="0,18 24,18 34,5 44,31 54,18 86,18 96,4 106,32 116,18 150,18 160,6 170,30 180,18 208,18 216,11 224,25 240,18"
                        fill="none"
                        stroke={isLedgerZeroDelta ? '#00ff88' : '#ff2a5f'}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        filter="url(#pulseNeonGlow)"
                      />
                      <polyline
                        points="0,18 24,18 34,5 44,31 54,18 86,18 96,4 106,32 116,18 150,18 160,6 170,30 180,18 208,18 216,11 224,25 240,18"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="0.7"
                        opacity="0.72"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: '9.5px', color: '#cbd5e1', fontFamily: 'var(--font-mono)' }}>
                        ĐỐI SOÁT NỢ / CÓ
                      </div>
                      <strong
                        className="font-mono"
                        style={{
                          fontSize: '13.5px',
                          color: isLedgerZeroDelta ? '#00ff88' : '#ff2a5f',
                          textShadow: isLedgerZeroDelta ? '0 0 10px rgba(0,255,136,0.45)' : 'none',
                        }}
                      >
                        Δ = {Number(ledgerDeltaV || 0).toFixed(2)} V
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bento-hover-metrics">
                <div className="bento-compact-metrics">
                  <div className="bento-metric-pill">
                    <span className="m-label">TỔNG TRẬN ĐỐI SOÁT</span>
                    <strong className="m-val font-mono">{totalMatchesSpectrum} Trận</strong>
                  </div>
                  <div className="bento-metric-pill">
                    <span className="m-label">TRẠNG THÁI SỔ CÁI</span>
                    <strong className="m-val font-mono" style={{ color: isLedgerZeroDelta ? '#6ee7b7' : '#fb7185' }}>
                      {isLedgerZeroDelta ? 'Khớp tuyệt đối' : 'Cần kiểm tra'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {isChartExpanded('dispute_spectrum') && (
              <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
                <div className="bento-pro-expanded-wrap">
                  <div className="bento-pro-expanded-kpis">
                    <div className="bento-metric-pill">
                      <span className="m-label">TỔNG TRẬN ĐÃ GHI NHẬN</span>
                      <strong className="m-val font-mono">{totalMatchesSpectrum} Trận</strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">TỈ LỆ CHỐT SẠCH</span>
                      <strong className="m-val font-mono" style={{ color: '#6ee7b7' }}>
                        {disputeSpectrum[0]?.pct ?? 0}%
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">TRANH CHẤP L2 ĐANG MỞ</span>
                      <strong className="m-val font-mono" style={{ color: '#fcd34d' }}>
                        {disputeSpectrum[2]?.count ?? 0} Hồ sơ
                      </strong>
                    </div>
                    <div className="bento-metric-pill">
                      <span className="m-label">SAI LỆCH SỔ CÁI</span>
                      <strong className="m-val font-mono" style={{ color: isLedgerZeroDelta ? '#6ee7b7' : '#fb7185' }}>
                        Δ = {Number(ledgerDeltaV || 0).toFixed(2)} V
                      </strong>
                    </div>
                  </div>

                  <div className="bento-pro-expanded-table-wrap">
                    <table className="bento-pro-expanded-table">
                      <thead>
                        <tr>
                          <th>Nhóm kết quả / đối soát</th>
                          <th>Số lượng</th>
                          <th>Tỉ lệ</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {disputeSpectrum.map((d, i) => (
                          <tr key={i}>
                            <td>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                <span style={{ width: 8, height: 8, borderRadius: '50%', background: d.color }} />
                                {d.tier}
                              </span>
                            </td>
                            <td className="font-mono" style={{ color: d.color, fontWeight: 700 }}>{d.count} trận</td>
                            <td className="font-mono">{d.pct}%</td>
                            <td style={{ color: '#cbd5e1' }}>{d.sla}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bento-pro-insight-bar">
                    <span className="bento-pro-insight-text">
                      <strong>Nhận định:</strong> {disputeSpectrum[0]?.pct ?? 0}% trận đấu hoàn tất sạch không tranh chấp; sổ cái kép duy trì <strong>Δ = {Number(ledgerDeltaV || 0).toFixed(2)} V</strong>.
                    </span>
                    <button type="button" className="btn-primary-sm" onClick={() => navigateSafe('moderation', 'disputes')}>
                      Mở Tranh Chấp L2 →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </article>
        )}
      </div>
    </section>
  );
}
