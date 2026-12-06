'use client';

import React, { useState, useEffect } from 'react';
import {
  adminApi,
  adminFetchJson,
  fetchAdminDbSync,
  postAdminDbSync,
  subscribeAdminSession,
  isDevBypassAllowed,
} from '../../lib/api-client';
import { AreaLineChart, DonutChart, BarChart, FunnelChart, RadarChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { playClickPulse, playApprovalChime } from '../../lib/tactical-sfx';

interface PricingPlan {
  id: string;
  name: string;
  version: string;
  gameId: string;
  entryFeePerPlayer: number;
  teamSize: number;
  totalTeams: number;
  totalPool: number;
  firstPlacePct: number;
  secondPlacePct: number;
  thirdPlacePct: number;
  operatorFeePct: number;
  platformFeePct: number;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
}

const INITIAL_PLANS: PricingPlan[] = [
  {
    id: 'PLAN-LQ-800V',
    name: 'Liên Quân Tiêu Chuẩn 800V Baseline',
    version: '2.2',
    gameId: 'LQ_MOBILE',
    entryFeePerPlayer: 10,
    teamSize: 5,
    totalTeams: 16,
    totalPool: 800,
    firstPlacePct: 50.0,
    secondPlacePct: 25.0,
    thirdPlacePct: 12.5,
    operatorFeePct: 5.0,
    platformFeePct: 7.5,
    status: 'ACTIVE',
  },
  {
    id: 'PLAN-LQ-4000V',
    name: 'Liên Quân Cup 4,000V (50V/Player)',
    version: '2.2',
    gameId: 'LQ_MOBILE',
    entryFeePerPlayer: 50,
    teamSize: 5,
    totalTeams: 16,
    totalPool: 4000,
    firstPlacePct: 50.0,
    secondPlacePct: 25.0,
    thirdPlacePct: 12.5,
    operatorFeePct: 5.0,
    platformFeePct: 7.5,
    status: 'ACTIVE',
  },
  {
    id: 'PLAN-FF-1300V',
    name: 'Free Fire Battle Royale Sinh Tồn 52 Tuyển Thủ (Solo / 13 Squads)',
    version: '2.5',
    gameId: 'FREE_FIRE',
    entryFeePerPlayer: 25,
    teamSize: 4,
    totalTeams: 13,
    totalPool: 1300,
    firstPlacePct: 50.0,
    secondPlacePct: 25.0,
    thirdPlacePct: 12.5,
    operatorFeePct: 5.0,
    platformFeePct: 7.5,
    status: 'ACTIVE',
  },
];

export function CompetitionConsole() {
  const [activeSubTab, setActiveSubTab] = useState<'templates' | 'pricing' | 'games' | 'policies'>('pricing');
  const [plans, setPlans] = useState<PricingPlan[]>(INITIAL_PLANS);
  const [planSearch, setPlanSearch] = useState('');
  const [planStatusFilter, setPlanStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED'>('ALL');
  const [regPolicies, setRegPolicies] = useState<
    Array<{
      id: string;
      code: string;
      title: string;
      gameMode: string;
      lockOffsetMinutes: number;
      readinessWindowMinutes: number;
      checkInGraceMinutes: number;
      status: 'DRAFT_PENDING_CHECKER' | 'APPROVED_IMMUTABLE';
      termsVersion: string;
      termsHash: string;
      readinessRatePct: number;
    }>
  >([
    {
      id: '70000000-0000-4000-8000-000000000001',
      code: 'REG-POL-AOV-5V5-V2',
      title: 'Chính sách Đăng ký Liên Quân 5v5 Chuẩn T-3h',
      gameMode: 'Liên Quân Mobile • 5v5 Single Elimination',
      lockOffsetMinutes: 180,
      readinessWindowMinutes: 120,
      checkInGraceMinutes: 15,
      status: 'APPROVED_IMMUTABLE',
      termsVersion: 'QT-2026.12.1',
      termsHash: 'sha256:9f4e...2a1c',
      readinessRatePct: 96.4,
    },
    {
      id: '70000000-0000-4000-8000-000000000002',
      code: 'REG-POL-FF-BR52-V1',
      title: 'Chính sách Đăng ký Free Fire BR 52 Tuyển Thủ',
      gameMode: 'Free Fire • Battle Royale 52 Players',
      lockOffsetMinutes: 180,
      readinessWindowMinutes: 90,
      checkInGraceMinutes: 10,
      status: 'DRAFT_PENDING_CHECKER',
      termsVersion: 'QT-2026.12.2-DRAFT',
      termsHash: 'sha256:3c8b...7d0e',
      readinessRatePct: 91.2,
    },
  ]);
  const [newPolicyCode, setNewPolicyCode] = useState('');
  const [newPolicyTitle, setNewPolicyTitle] = useState('');
  const [newTermsSummary, setNewTermsSummary] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan>(INITIAL_PLANS[0]);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<PricingPlan>(INITIAL_PLANS[0]);
  const [notification, setNotification] = useState<string | null>(null);
  const [gamesList, setGamesList] = useState<Array<{ id: string; code: string; name: string; servers: any[] }>>([
    {
      id: 'aov-uuid',
      code: 'AOV',
      name: 'Liên Quân Mobile (Arena of Valor)',
      servers: [{ server: 'VN', identifier_kind: 'ASCII_TOKEN', policy_version: 'v1' }],
    },
    {
      id: 'ff-uuid',
      code: 'FREE_FIRE',
      name: 'Free Fire (Booyah Battle Royale)',
      servers: [{ server: 'VN', identifier_kind: 'DECIMAL', policy_version: 'v1' }],
    },
  ]);

  useEffect(() => {
    async function loadCompetitionFromDb() {
      try {
        const [gamesRes, dbSyncRes] = await Promise.allSettled([
          adminApi.GET('/games'),
          fetchAdminDbSync('competition'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.competition
        ) {
          const comp = dbSyncRes.value.data.competition;

          if (Array.isArray(comp.pricingPlans) && comp.pricingPlans.length > 0) {
            const mappedPlans: PricingPlan[] = comp.pricingPlans.map((p: any) => {
              const totalPool = Math.max(1, Number(p.expectedGrossV || p.prizeTotalV || 800));
              const pfPct = Number(((Number(p.platformFeeV || 0) / totalPool) * 100).toFixed(1));
              const opPct = Number(((Number(p.operatorCommissionV || 0) / totalPool) * 100).toFixed(1));
              const remainingPct = Math.max(0, 100 - pfPct - opPct);
              const p1V = Number(p.firstPlaceV || 0);
              const p2V = Number(p.secondPlaceV || 0);
              const p3V = Number(p.thirdPlaceV || 0);
              const pSum = p1V + p2V + p3V;

              const firstPct =
                pSum > 0
                  ? Number(((p1V / totalPool) * 100).toFixed(1))
                  : Number((remainingPct * (50 / 87.5)).toFixed(1));
              const secondPct =
                pSum > 0
                  ? Number(((p2V / totalPool) * 100).toFixed(1))
                  : Number((remainingPct * (25 / 87.5)).toFixed(1));
              const thirdPct = Number(
                Math.max(0, 100 - pfPct - opPct - firstPct - secondPct).toFixed(1)
              );

              return {
                id: p.code || p.id,
                name: p.templateName
                  ? `${p.templateName} (${p.code})`
                  : `Bảng Giá ${p.code}`,
                version: '2.5',
                gameId: p.gameCode || 'LQ_MOBILE',
                entryFeePerPlayer: Number(p.entryFeePerPlayer || 10),
                teamSize: Number(p.teamSize || 5),
                totalTeams: Number(p.totalTeams || 16),
                totalPool,
                firstPlacePct: firstPct,
                secondPlacePct: secondPct,
                thirdPlacePct: thirdPct,
                operatorFeePct: opPct,
                platformFeePct: pfPct,
                status: (p.status as any) || 'ACTIVE',
              };
            });
            setPlans(mappedPlans);
            setSelectedPlan(mappedPlans[0]);
            setEditForm(mappedPlans[0]);
          }

          if (Array.isArray(comp.games) && comp.games.length > 0) {
            setGamesList(comp.games);
          }
        }

        if (
          gamesRes.status === 'fulfilled' &&
          gamesRes.value.data?.data &&
          Array.isArray(gamesRes.value.data.data) &&
          gamesRes.value.data.data.length > 0
        ) {
          setGamesList(gamesRes.value.data.data as any);
        }
      } catch {
        // Fallback demo preserved when API is not running
      }
    }
    loadCompetitionFromDb();
    return subscribeAdminSession(() => {
      loadCompetitionFromDb();
    });
  }, []);

  const totalCalculatedPct =
    editForm.firstPlacePct +
    editForm.secondPlacePct +
    editForm.thirdPlacePct +
    editForm.operatorFeePct +
    editForm.platformFeePct;

  const isValid100Pct = Math.abs(totalCalculatedPct - 100.0) < 0.001;

  const firstPlaceAmount = Math.round((editForm.totalPool * editForm.firstPlacePct) / 100);
  const secondPlaceAmount = Math.round((editForm.totalPool * editForm.secondPlacePct) / 100);
  const thirdPlaceAmount = Math.round((editForm.totalPool * editForm.thirdPlacePct) / 100);
  const operatorFeeAmount = Math.round((editForm.totalPool * editForm.operatorFeePct) / 100);
  const platformFeeAmount = Math.round((editForm.totalPool * editForm.platformFeePct) / 100);

  const sumAmounts =
    firstPlaceAmount +
    secondPlaceAmount +
    thirdPlaceAmount +
    operatorFeeAmount +
    platformFeeAmount;

  const handleSelectPlan = (plan: PricingPlan) => {
    setSelectedPlan(plan);
    setEditForm(plan);
    setIsEditing(false);
  };

  const handleSavePlan = async () => {
    if (!isValid100Pct) {
      setNotification('⚠️ Lỗi: Tổng tỷ lệ phần trăm phân bổ phải chính xác bằng 100.0%!');
      setTimeout(() => setNotification(null), 4500);
      return;
    }

    const updated = plans.map((p) => (p.id === editForm.id ? editForm : p));
    setPlans(updated);
    setSelectedPlan(editForm);
    setIsEditing(false);

    const apiRes = await adminFetchJson(`/admin/tournaments/pricing-plans/${encodeURIComponent(editForm.id)}`, {
      method: 'PATCH',
      body: editForm,
    });

    if (apiRes.ok) {
      setNotification(
        `✓ [LIVE API] Đã ghi nhận và đồng bộ bảng giá ${editForm.name} trực tiếp vào PostgreSQL (tournament.pricing_plan)!`
      );
      setTimeout(() => setNotification(null), 4500);
      return;
    }

    if (!isDevBypassAllowed()) {
      setNotification(
        `⚠️ Không thể lưu bảng giá lên Backend API (HTTP ${apiRes.status}): ${apiRes.error || 'Kiểm tra phiên MFA & quyền TOURNAMENT_OPERATIONS.'}`
      );
      setTimeout(() => setNotification(null), 5000);
      return;
    }

    const dbRes = await postAdminDbSync({
      action: 'UPDATE_PRICING_PLAN',
      plan: editForm,
    });

    if (dbRes.apiRunning && dbRes.dbConnected) {
      setNotification(
        `Đã ghi nhận và đồng bộ bảng giá ${editForm.name} trực tiếp vào PostgreSQL (tournament.pricing_plan)!`
      );
    } else {
      setNotification(`Đã lưu thành công cấu hình bảng giá ${editForm.name} (v${editForm.version})!`);
    }
    setTimeout(() => setNotification(null), 4000);
  };

  const filteredPlans = plans.filter((p) => {
    const matchStatus = planStatusFilter === 'ALL' ? true : p.status === planStatusFilter;
    const q = planSearch.trim().toLowerCase();
    return matchStatus && (!q || p.id.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
  });
  const plansPager = useTablePagination(filteredPlans, 8);

  return (
    <div className="competition-console">
      {/* Sub-tab Navigation */}
      <div className="sub-tab-bar">
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'pricing' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('pricing')}
        >
          <span className="tab-icon">💰</span>
          <span>Bảng giá & Phân bổ giải thưởng</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'templates' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('templates')}
        >
          <span className="tab-icon">📋</span>
          <span>Mẫu giải đấu & Thể thức</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'games' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('games')}
        >
          <span className="tab-icon">🎮</span>
          <span>Cấu hình Game & Chế độ</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'policies' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveSubTab('policies');
          }}
        >
          <span className="tab-icon">📑</span>
          <span>Chính sách Đăng ký & Điều khoản Hàng đợi</span>
          <span className="badge-pill count-warning">{regPolicies.length}</span>
        </button>
      </div>

      {notification && (
        <div className="toast-notification success">
          <span>✓ {notification}</span>
        </div>
      )}

      {/* PRICING TAB */}
      {activeSubTab === 'pricing' && (
        <>
          <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
            <DonutChart
              title={`Cơ Cấu Phân Bổ: ${selectedPlan.name}`}
              subtitle="Tỷ lệ 100% giải ngân theo thể thức chuẩn"
              badge={selectedPlan.id}
              bentoSpan="span-5"
              rowTier="row-tier-1"
              centerValue={`${selectedPlan.totalPool.toLocaleString()} V`}
              centerLabel="TỔNG QUỸ THƯỞNG"
              slices={[
                { label: 'Vô địch (Top 1)', value: selectedPlan.firstPlacePct, formattedValue: `${Math.round((selectedPlan.totalPool * selectedPlan.firstPlacePct) / 100)} V (${selectedPlan.firstPlacePct}%)`, color: '#ffd700' },
                { label: 'Á quân (Top 2)', value: selectedPlan.secondPlacePct, formattedValue: `${Math.round((selectedPlan.totalPool * selectedPlan.secondPlacePct) / 100)} V (${selectedPlan.secondPlacePct}%)`, color: '#c0c0c0' },
                { label: 'Hạng ba (Top 3)', value: selectedPlan.thirdPlacePct, formattedValue: `${Math.round((selectedPlan.totalPool * selectedPlan.thirdPlacePct) / 100)} V (${selectedPlan.thirdPlacePct}%)`, color: '#cd7f32' },
                { label: 'Thù lao Trọng tài (5%)', value: selectedPlan.operatorFeePct, formattedValue: `${Math.round((selectedPlan.totalPool * selectedPlan.operatorFeePct) / 100)} V (${selectedPlan.operatorFeePct}%)`, color: '#ff2a4b' },
                { label: 'Doanh thu Nền tảng (7.5%)', value: selectedPlan.platformFeePct, formattedValue: `${Math.round((selectedPlan.totalPool * selectedPlan.platformFeePct) / 100)} V (${selectedPlan.platformFeePct}%)`, color: '#e2e8f0' },
              ]}
            />
            <BarChart
              title="So Sánh Quy Mô Quỹ Thưởng Các Gói"
              subtitle="Tổng giá trị giải ngân quy đổi điểm V"
              badge="QUY MÔ QUỸ"
              bentoSpan="span-4"
              rowTier="row-tier-1"
              horizontal={true}
              data={plans.map((p) => ({
                label: p.id,
                value: p.totalPool,
                formattedValue: `${p.totalPool.toLocaleString()} V`,
                subLabel: `${p.totalTeams} đội x ${p.entryFeePerPlayer}V`,
                color: p.id === selectedPlan.id ? '#ff2a4b' : 'rgba(255, 42, 75, 0.45)',
              }))}
            />
            <GaugeChart
              title="Bảo Toàn Tỷ Lệ Giải Ngân"
              subtitle="Kiểm toán tổng tỷ lệ phân bổ 5 hạng mục đúng 100.0%"
              badge="INVARIANT"
              bentoSpan="span-3"
              rowTier="row-tier-1"
              value={Math.min(100, totalCalculatedPct)}
              formattedValue={`${totalCalculatedPct.toFixed(1)}%`}
              statusLabel={isValid100Pct ? 'CÂN BẰNG 100%' : 'CẦN ĐIỀU CHỈNH'}
              color={isValid100Pct ? '#10b981' : '#ef4444'}
            />
          </div>

          <div className="pricing-grid-layout">
          {/* Left Column: Pricing Plan List */}
          <div className="plan-list-panel">
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3>Danh sách Gói Bảng Giá</h3>
                <HelpPopover
                  title="Gói Bảng Giá Tiêu Chuẩn"
                  summary="Quản lý các mẫu cấu trúc phí tham gia và tỷ lệ phân bổ giải thưởng 100% bất biến."
                />
              </div>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => {
                  playClickPulse();
                  const newPlan: PricingPlan = {
                    id: `PLAN-CUSTOM-${Date.now().toString().slice(-4)}`,
                    name: 'Gói Giải Đấu Mới (Bản nháp)',
                    version: '2.2',
                    gameId: 'LQ_MOBILE',
                    entryFeePerPlayer: 20,
                    teamSize: 5,
                    totalTeams: 16,
                    totalPool: 1600,
                    firstPlacePct: 50.0,
                    secondPlacePct: 25.0,
                    thirdPlacePct: 12.5,
                    operatorFeePct: 5.0,
                    platformFeePct: 7.5,
                    status: 'DRAFT',
                  };
                  setPlans([...plans, newPlan]);
                  handleSelectPlan(newPlan);
                  setIsEditing(true);
                }}
              >
                + Thêm gói mới
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Tìm mã gói, tên gói định phí..."
                className="expand-audit-input"
                style={{ flex: '1 1 150px', height: '32px' }}
              />
              <select
                value={planStatusFilter}
                onChange={(e) => setPlanStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DRAFT' | 'ARCHIVED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '32px', minWidth: '115px' }}
              >
                <option value="ALL">Tất cả ({plans.length})</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="DRAFT">DRAFT</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>

            <div className="plan-cards" style={{ maxHeight: '560px', overflowY: 'auto', paddingRight: '4px' }}>
              {plansPager.paginatedItems.map((plan) => (
                <div
                  key={plan.id}
                  className={`plan-card-item ${selectedPlan.id === plan.id ? 'active' : ''}`}
                  onClick={() => handleSelectPlan(plan)}
                >
                  <div className="plan-card-top">
                    <span className="plan-name">{plan.name}</span>
                    <span className={`status-tag ${plan.status.toLowerCase()}`}>
                      {plan.status}
                    </span>
                  </div>
                  <div className="plan-id-row">
                    <code className="font-mono">{plan.id}</code>
                    <span className="version-pill">v{plan.version}</span>
                  </div>
                  <div className="plan-stats-row">
                    <div className="stat-unit">
                      <span className="stat-label">Quỹ thưởng:</span>
                      <strong className="stat-val font-mono">{plan.totalPool.toLocaleString()} V</strong>
                    </div>
                    <div className="stat-unit">
                      <span className="stat-label">Phí/người:</span>
                      <span className="stat-val font-mono">{plan.entryFeePerPlayer} V</span>
                    </div>
                    <div className="stat-unit">
                      <span className="stat-label">Quy mô:</span>
                      <span className="stat-val font-mono">{plan.totalTeams} đội</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <TablePaginationBar
              totalItems={plansPager.totalItems}
              page={plansPager.page}
              pageSize={plansPager.pageSize}
              onPageChange={plansPager.setPage}
              onPageSizeChange={plansPager.setPageSize}
              pageSizeOptions={[8, 16, 32]}
              itemLabel="gói định phí"
              compact
            />
          </div>

          {/* Right Column: Pricing Breakdown Inspector & Editor */}
          <div className="plan-detail-panel">
            <div className="panel-header">
              <div>
                <h3>Cấu hình Phân Bổ: {selectedPlan.name}</h3>
                <span className="panel-sub">
                  Mã gói: <code className="font-mono">{selectedPlan.id}</code> • Tiêu chuẩn Preset 800V v2.2
                </span>
              </div>
              <div className="header-actions">
                {!isEditing ? (
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => {
                      setEditForm(selectedPlan);
                      setIsEditing(true);
                    }}
                  >
                    ✏️ Chỉnh sửa tỷ lệ
                  </button>
                ) : (
                  <div className="edit-action-group">
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={() => {
                        setEditForm(selectedPlan);
                        setIsEditing(false);
                      }}
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      disabled={!isValid100Pct}
                      onClick={handleSavePlan}
                    >
                      Lưu cấu hình
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Validation Alert */}
            <div className={`validation-alert ${isValid100Pct ? 'valid' : 'invalid'}`}>
              <div className="validation-left">
                <span className="validation-icon">{isValid100Pct ? '✓' : '⚠️'}</span>
                <div>
                  <strong>
                    {isValid100Pct
                      ? 'Tổng tỷ lệ phân bổ hợp lệ: 100.0%'
                      : `Tổng tỷ lệ đang là ${totalCalculatedPct.toFixed(1)}% (Cần điều chỉnh về 100.0%)`}
                  </strong>
                  <p>
                    Tổng giá trị phân bổ: <strong className="font-mono">{sumAmounts.toLocaleString()} V</strong> / {editForm.totalPool.toLocaleString()} V
                  </p>
                </div>
              </div>
              <span className={`pct-indicator font-mono ${isValid100Pct ? 'text-success' : 'text-danger'}`}>
                {totalCalculatedPct.toFixed(1)}%
              </span>
            </div>

            {/* Visual Breakdown Bar */}
            <div className="breakdown-visual-bar">
              <div
                className="bar-segment first"
                style={{ width: `${editForm.firstPlacePct}%` }}
                title={`Vô địch (Top 1): ${editForm.firstPlacePct}%`}
              >
                1st: {editForm.firstPlacePct}%
              </div>
              <div
                className="bar-segment second"
                style={{ width: `${editForm.secondPlacePct}%` }}
                title={`Á quân (Top 2): ${editForm.secondPlacePct}%`}
              >
                2nd: {editForm.secondPlacePct}%
              </div>
              <div
                className="bar-segment third"
                style={{ width: `${editForm.thirdPlacePct}%` }}
                title={`Hạng 3: ${editForm.thirdPlacePct}%`}
              >
                3rd: {editForm.thirdPlacePct}%
              </div>
              <div
                className="bar-segment operator"
                style={{ width: `${editForm.operatorFeePct}%` }}
                title={`Operator: ${editForm.operatorFeePct}%`}
              >
                Op: {editForm.operatorFeePct}%
              </div>
              <div
                className="bar-segment platform"
                style={{ width: `${editForm.platformFeePct}%` }}
                title={`Platform: ${editForm.platformFeePct}%`}
              >
                Plat: {editForm.platformFeePct}%
              </div>
            </div>

            {/* Detailed Table / Sliders */}
            <div className="breakdown-table-wrap">
              <table className="breakdown-table">
                <thead>
                  <tr>
                    <th>Hạng mục phân bổ</th>
                    <th>Ý nghĩa nghiệp vụ</th>
                    <th>Tỷ lệ (%)</th>
                    <th>Số tiền V</th>
                    {isEditing && <th>Điều chỉnh nhanh</th>}
                  </tr>
                </thead>
                <tbody>
                  {/* Row 1: First Place */}
                  <tr>
                    <td>
                      <div className="tier-cell">
                        <span className="tier-badge rank-1">🥇 1st Place</span>
                        <strong>Vô Địch</strong>
                      </div>
                    </td>
                    <td>Trao thưởng tự động cho Đội trưởng và thành viên</td>
                    <td className="font-mono">{editForm.firstPlacePct.toFixed(1)}%</td>
                    <td className="font-mono text-gold font-bold">
                      {firstPlaceAmount.toLocaleString()} V
                    </td>
                    {isEditing && (
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={editForm.firstPlacePct}
                          onChange={(e) =>
                            setEditForm({ ...editForm, firstPlacePct: parseFloat(e.target.value) || 0 })
                          }
                          className="pct-input"
                        />
                      </td>
                    )}
                  </tr>

                  {/* Row 2: Second Place */}
                  <tr>
                    <td>
                      <div className="tier-cell">
                        <span className="tier-badge rank-2">🥈 2nd Place</span>
                        <strong>Á Quân</strong>
                      </div>
                    </td>
                    <td>Giải thưởng đội về nhì giải đấu</td>
                    <td className="font-mono">{editForm.secondPlacePct.toFixed(1)}%</td>
                    <td className="font-mono text-silver font-bold">
                      {secondPlaceAmount.toLocaleString()} V
                    </td>
                    {isEditing && (
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={editForm.secondPlacePct}
                          onChange={(e) =>
                            setEditForm({ ...editForm, secondPlacePct: parseFloat(e.target.value) || 0 })
                          }
                          className="pct-input"
                        />
                      </td>
                    )}
                  </tr>

                  {/* Row 3: Third Place */}
                  <tr>
                    <td>
                      <div className="tier-cell">
                        <span className="tier-badge rank-3">🥉 3rd Place</span>
                        <strong>Hạng Ba</strong>
                      </div>
                    </td>
                    <td>Giải thưởng đội thắng trận tranh hạng 3</td>
                    <td className="font-mono">{editForm.thirdPlacePct.toFixed(1)}%</td>
                    <td className="font-mono text-bronze font-bold">
                      {thirdPlaceAmount.toLocaleString()} V
                    </td>
                    {isEditing && (
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={editForm.thirdPlacePct}
                          onChange={(e) =>
                            setEditForm({ ...editForm, thirdPlacePct: parseFloat(e.target.value) || 0 })
                          }
                          className="pct-input"
                        />
                      </td>
                    )}
                  </tr>

                  {/* Row 4: Operator Commission */}
                  <tr>
                    <td>
                      <div className="tier-cell">
                        <span className="tier-badge operator-badge">⚖️ Operator</span>
                        <strong>Thù lao Trọng tài</strong>
                      </div>
                    </td>
                    <td>Hạch toán sau khi hoàn tất nghiệm thu ca trực</td>
                    <td className="font-mono">{editForm.operatorFeePct.toFixed(1)}%</td>
                    <td className="font-mono font-bold">
                      {operatorFeeAmount.toLocaleString()} V
                    </td>
                    {isEditing && (
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={editForm.operatorFeePct}
                          onChange={(e) =>
                            setEditForm({ ...editForm, operatorFeePct: parseFloat(e.target.value) || 0 })
                          }
                          className="pct-input"
                        />
                      </td>
                    )}
                  </tr>

                  {/* Row 5: Platform Revenue */}
                  <tr>
                    <td>
                      <div className="tier-cell">
                        <span className="tier-badge platform-badge">🏢 Platform</span>
                        <strong>Doanh thu Nền tảng</strong>
                      </div>
                    </td>
                    <td>20% phần này sẽ tự động trích vào Quỹ Thưởng Mùa Giải</td>
                    <td className="font-mono">{editForm.platformFeePct.toFixed(1)}%</td>
                    <td className="font-mono font-bold">
                      {platformFeeAmount.toLocaleString()} V
                    </td>
                    {isEditing && (
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={editForm.platformFeePct}
                          onChange={(e) =>
                            setEditForm({ ...editForm, platformFeePct: parseFloat(e.target.value) || 0 })
                          }
                          className="pct-input"
                        />
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Invariant Footer Info replaced with compact HelpPopover */}
            <div className="breakdown-footer-info" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                🛡️ <strong>Bảo toàn số dư:</strong> Tự động làm tròn nguyên và bù trừ phần dư vào Quỹ Nền tảng.
              </span>
              <HelpPopover
                title="Quy Chuẩn Làm Tròn & Bảo Toàn Số Dư"
                summary="Tỷ lệ phần trăm và số dư V được làm tròn số nguyên an toàn. Sai lệch làm tròn nếu có sẽ được tự động bù trừ vào Quỹ Nền tảng đảm bảo không phát sinh tiền khống."
              />
            </div>
          </div>
        </div>
        </>
      )}

      {/* TEMPLATES TAB (ADM-003) */}
      {activeSubTab === 'templates' && (
        <div className="templates-tab-panel">
          <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
            <FunnelChart
              title="Tiến Trình Sơ Đồ Nhánh Đấu 16 Đội (1 Ván Quyết Định)"
              subtitle="Vòng 1/8 → Tứ kết → Bán kết → Tranh Hạng 3 & Chung kết (15 Nhóm Chat Kín)"
              badge="TMPL-MOBA-16-KO"
              bentoSpan="span-7"
              rowTier="row-tier-1"
              steps={[
                { label: 'Vòng 1/8 (Round of 16)', count: 16, percentage: 100, description: '8 phòng đấu • 1 Ván Quyết Định' },
                { label: 'Vòng Tứ Kết (Quarter-Finals)', count: 8, percentage: 50, description: '4 phòng đấu • 1 Ván Quyết Định' },
                { label: 'Vòng Bán Kết (Semi-Finals)', count: 4, percentage: 25, description: '2 phòng đấu • 1 Ván Quyết Định' },
                { label: 'Chung Kết Tổng & Tranh Hạng 3', count: 2, percentage: 12.5, description: '2 phòng đấu phân định Top 1-2-3' },
                { label: 'Quán Quân Vô Địch', count: 1, percentage: 6.25, color: '#ffd700', description: 'Nhận 50% quỹ giải thưởng' },
              ]}
            />
            <BarChart
              title="Thời Lượng Vận Hành 2 Thể Thức Chuẩn Hóa"
              subtitle="Đã loại bỏ Cụm 2 Đội, Danh sách lưới, Double Elim & Vòng tròn"
              badge="SLA CA TRỰC v2.5"
              bentoSpan="span-5"
              rowTier="row-tier-1"
              horizontal={true}
              data={[
                { label: 'MOBA 5v5 Sơ Đồ 16 Đội (1 Ván Quyết Định)', value: 115, formattedValue: '115 phút', subLabel: '15 trận • 15 Nhóm Chat 11 người', color: '#ff2a4b' },
                { label: 'Battle Royale 52 Tuyển Thủ (Solo Sinh Tồn)', value: 45, formattedValue: '45 phút', subLabel: '52 người • 1 Nhóm Chat 53 người', color: '#10b981' },
                { label: 'Battle Royale 52 Tuyển Thủ (13 Squads x 4)', value: 55, formattedValue: '55 phút', subLabel: '13 đội • Đài Vinh Danh Top 1-2-3', color: '#f59e0b' },
              ]}
            />
          </div>

          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3>Mẫu Thể Thức Giải Đấu Chuẩn Hóa (Đồng Bộ Bàn Điều Hành Operator)</h3>
              <HelpPopover
                title="2 Thể Thức Thi Đấu Chuẩn Hóa v2.5"
                summary="Hệ thống đã lược bỏ các chế độ hiển thị Cụm 2 đội / Danh sách lưới và chỉ tập trung vào 2 thể thức tối ưu nhất: Sơ đồ nhánh 16 đội Knockout (MOBA 5v5) và BXH Sinh tồn 52 tuyển thủ (Battle Royale)."
              />
            </div>
            <button type="button" className="btn-primary-sm" onClick={() => playClickPulse()}>+ Tạo Template mới</button>
          </div>

          <div className="template-grid">
            <div className="template-card">
              <div className="card-top">
                <span className="template-name">MOBA 5v5 — Sơ Đồ Nhánh Đấu 16 Đội (1 Ván Quyết Định)</span>
                <span className="status-tag active">CHUẨN HÓA v2.5</span>
              </div>
              <div className="card-meta font-mono">
                <code>TMPL-MOBA-16-KO</code> • 16 Đội (80 Tuyển thủ) • 15 Phòng đấu
              </div>
              <div className="card-props">
                <div className="prop-row">
                  <span>Thể thức nhánh đấu:</span>
                  <strong>Loại trực tiếp 1 Ván Quyết Định (Vòng 1/8 → Tứ kết → Bán kết → Hạng 3 & CK)</strong>
                </div>
                <div className="prop-row">
                  <span>Cơ chế đối chiếu kết quả:</span>
                  <strong className="text-cyan">Ảnh chụp màn hình của 2 Đội trưởng làm nền 2 ô đội + Nút kính lúp 🔍</strong>
                </div>
                <div className="prop-row">
                  <span>Nhóm Chat Kín tự động:</span>
                  <strong className="text-success">11 Thành viên / trận (10 Tuyển thủ 2 đội + 1 Operator + Admin L2)</strong>
                </div>
                <div className="prop-row">
                  <span>Cấp phòng Custom Lobby:</span>
                  <strong>Cấp trực tiếp Room ID & Password ngay trên thanh tiêu đề Nhóm Chat trận đấu</strong>
                </div>
                <div className="prop-row">
                  <span>Khóa đội hình (Roster Lock):</span>
                  <strong className="text-warning">T-3h trước giờ khởi tranh (Check-in T-30m → T-15m)</strong>
                </div>
              </div>
              <div className="card-footer">
                <button type="button" className="btn-secondary-sm">Chỉnh sửa thông số</button>
                <button type="button" className="btn-secondary-sm">Nhân bản</button>
              </div>
            </div>

            <div className="template-card">
              <div className="card-top">
                <span className="template-name">Battle Royale — BXH Sinh Tồn 52 Tuyển Thủ (Solo 52 / 13 Squads)</span>
                <span className="status-tag active">CHUẨN HÓA v2.5</span>
              </div>
              <div className="card-meta font-mono">
                <code>TMPL-BR-52-SURVIVAL</code> • 52 Tuyển thủ (Solo hoặc 13 Đội x 4)
              </div>
              <div className="card-props">
                <div className="prop-row">
                  <span>Cấu trúc bảng điều hành:</span>
                  <strong>Đài Vinh Danh Sinh Tồn (Top 1 • Top 2 • Top 3) → Thanh lọc/tìm kiếm → Danh sách 52 Tuyển thủ</strong>
                </div>
                <div className="prop-row">
                  <span>Cơ chế đối chiếu kết quả:</span>
                  <strong className="text-cyan">Tuyển thủ chụp màn hình kết quả gửi lên làm ảnh nền + Nút kính lúp 🔍</strong>
                </div>
                <div className="prop-row">
                  <span>Nhóm Chat Kín tự động:</span>
                  <strong className="text-success">53 Thành viên / phòng (52 Tuyển thủ + 1 Operator + Admin L2)</strong>
                </div>
                <div className="prop-row">
                  <span>Quy tắc an toàn vận hành:</span>
                  <strong className="text-warning">Đã loại bỏ nút "Loại nhanh / Giả lập bo cuối" tránh xung đột dữ liệu</strong>
                </div>
              </div>
              <div className="card-footer">
                <button type="button" className="btn-secondary-sm">Chỉnh sửa thông số</button>
                <button type="button" className="btn-secondary-sm">Nhân bản</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GAMES TAB (ADM-002) */}
      {activeSubTab === 'games' && (
        <div className="games-tab-panel">
          <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
            <DonutChart
              title="Tỷ Trọng Giải Đấu Theo Tựa Game"
              subtitle="Thị phần phân bổ giải đấu trên nền tảng"
              badge="THỊ PHẦN"
              bentoSpan="span-5"
              rowTier="row-tier-1"
              centerValue="148 Giải"
              centerLabel="TỔNG QUY MÔ"
              slices={[
                { label: 'Liên Quân Mobile (Arena of Valor)', value: 54, formattedValue: '54% (80 giải)', color: '#ff2a4b' },
                { label: 'Free Fire (52 Tuyển Thủ BR)', value: 28, formattedValue: '28% (42 giải)', color: '#ff6b6b' },
                { label: 'Tốc Chiến (Wild Rift 5v5)', value: 12, formattedValue: '12% (18 giải)', color: '#e2e8f0' },
                { label: 'PUBG Mobile (52 Tuyển Thủ BR)', value: 6, formattedValue: '6% (8 giải)', color: '#f59e0b' },
              ]}
            />
            <RadarChart
              title="Chỉ Số Vận Hành Tựa Game Chuẩn Hóa"
              subtitle="Đánh giá 5 chiều độ hoàn thiện tích hợp kỹ thuật"
              badge="TÍCH HỢP"
              bentoSpan="span-4"
              rowTier="row-tier-1"
              overallScore="96.4%"
              axes={[
                { label: 'Ảnh KQ Đội Trưởng', value: 98 },
                { label: 'Nhóm Chat Kín Tự Động', value: 100 },
                { label: 'Kiểm Tra Roster T-3h', value: 98 },
                { label: 'Cấp Phòng Inline', value: 96 },
                { label: 'Can Thiệp Admin L2', value: 99 },
              ]}
            />
            <GaugeChart
              title="Độ Chính Xác OCR Kết Quả"
              subtitle="Tỷ lệ trích xuất bảng điểm tự động từ ảnh chụp màn hình điện thoại"
              badge="OCR ENGINE"
              bentoSpan="span-3"
              rowTier="row-tier-1"
              value={98.7}
              statusLabel="CHUẨN XÁC CAO"
              color="#ff2a4b"
            />
          </div>

          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3>Hồ Sơ Game & Tích Hợp Nhà Phát Hành</h3>
              <HelpPopover
                title="Hồ Sơ Game & Định Danh NPH"
                summary="Quản lý Game ID, chế độ phòng đấu Custom Room và quy chuẩn định danh OpenID / UID tuân thủ bản quyền NPH."
              />
            </div>
            <button type="button" className="btn-primary-sm" onClick={() => playClickPulse()}>+ Thêm tựa game</button>
          </div>

          <div className="games-grid">
            {gamesList.map((g) => {
              const code = g.code.toUpperCase();
              const isFF = code.includes('FIRE') || code.includes('FF');
              const iconClass = isFF ? 'ff' : 'lq';
              const iconText = isFF ? 'FF' : 'LQ';
              const publisher = isFF ? 'Garena' : 'Garena / Tencent Games';
              const modes = isFF
                ? 'Battle Royale Sinh Tồn 52 Tuyển Thủ (Solo 52 / 13 Squads x 4)'
                : '5v5 Sơ Đồ 16 Đội (1 Ván Quyết Định • Cấm Chọn Quốc Tế)';
              const accountFmt = g.servers?.[0]?.identifier_kind === 'DECIMAL'
                ? 'Player UID + Referee UID (Số nguyên 8-10 chữ số)'
                : 'OpenID + In-game Name + Referee UID';

              return (
                <div key={g.id} className="game-profile-card">
                  <div className="game-card-head">
                    <div className={`game-icon-box ${iconClass}`}>{iconText}</div>
                    <div>
                      <h4>{g.name}</h4>
                      <span className="game-publisher">{publisher}</span>
                    </div>
                  </div>
                  <div className="game-body">
                    <div className="prop-row">
                      <span>Game Code:</span>
                      <code className="font-mono">{g.code}</code>
                    </div>
                    <div className="prop-row">
                      <span>Chế độ hỗ trợ:</span>
                      <strong>{modes}</strong>
                    </div>
                    <div className="prop-row">
                      <span>Định dạng Account:</span>
                      <strong>{accountFmt}</strong>
                    </div>
                    <div className="prop-row">
                      <span>Tuân thủ IP NPH:</span>
                      <strong className="text-success">Đã đối chiếu Community Guidelines</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* REVIEWED REGISTRATION POLICIES & QUEUE TERMS TAB (CLUSTER 2B — CCR-015 / CCR-016 / CCR-021) */}
      {activeSubTab === 'policies' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="panel-card" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                  📑 Chính Sách Đăng Ký Đã Thẩm Định (<code>ReviewedRegistrationPolicy</code>) & Điều Khoản Cam Kết Hold Phí (<code>QueueTermsSnapshot</code>)
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                  Đúng CCR-015/016/021: Mọi giải đấu phải khóa bản chụp điều khoản bất biến kèm mã băm SHA-256 trước khi người chơi bấm Hold phí; Checker độc lập duyệt tách biệt người tạo.
                </p>
              </div>
              <span className="font-mono" style={{ fontSize: '11px', color: '#10b981' }}>
                ✓ FILL_FIRST • T-3h LOCK • READINESS NON-PUNITIVE
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '14px', marginBottom: '16px' }}>
              {regPolicies.map((pol) => (
                <div key={pol.id} className="expand-card" style={{ padding: '15px', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ color: '#f8fafc', fontSize: '13.5px' }}>{pol.title}</strong>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '10.5px',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        color: pol.status === 'APPROVED_IMMUTABLE' ? '#10b981' : '#f6c453',
                        border: '1px solid currentColor',
                      }}
                    >
                      {pol.status}
                    </span>
                  </div>
                  <div className="expand-kv">
                    <span>Mã Policy / Game Mode</span>
                    <strong className="font-mono" style={{ color: '#fb7185' }}>{pol.code} • {pol.gameMode}</strong>
                  </div>
                  <div className="expand-kv">
                    <span>Khóa Roster / Readiness / Grace Check-in</span>
                    <strong className="font-mono">T-{pol.lockOffsetMinutes}p • Sẵn sàng {pol.readinessWindowMinutes}p • Gia hạn {pol.checkInGraceMinutes}p</strong>
                  </div>
                  <div className="expand-kv">
                    <span>Bản chụp Điều khoản & Hash (CCR-015)</span>
                    <strong className="font-mono">{pol.termsVersion} ({pol.termsHash})</strong>
                  </div>
                  <div className="expand-kv">
                    <span>Tỷ lệ phản hồi Readiness T-3h trung bình</span>
                    <strong className="font-mono" style={{ color: '#10b981' }}>{pol.readinessRatePct}% (Cảnh báo sớm, không phạt tự động)</strong>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                    {pol.status === 'DRAFT_PENDING_CHECKER' && (
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={async () => {
                          playApprovalChime();
                          const res = await adminFetchJson(
                            `/admin/tournaments/registration-policies/${encodeURIComponent(pol.id)}/approve`,
                            {
                              method: 'POST',
                              idempotencyKey: crypto.randomUUID(),
                              body: {},
                            },
                          );
                          setRegPolicies((prev) =>
                            prev.map((p) => (p.id === pol.id ? { ...p, status: 'APPROVED_IMMUTABLE' } : p)),
                          );
                          setNotification(
                            `✓ ${res.ok ? '[LIVE API] ' : ''}Checker độc lập đã phê duyệt & khóa bất biến policy ${pol.code}!`,
                          );
                          setTimeout(() => setNotification(null), 4500);
                        }}
                      >
                        🛡️ Checker Duyệt & Khóa Bất Biến
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={async () => {
                        playClickPulse();
                        const res = await adminFetchJson('/admin/compliance/queue-terms', {
                          method: 'POST',
                          idempotencyKey: crypto.randomUUID(),
                          body: {
                            policyId: pol.id,
                            version: `${pol.termsVersion}-R`,
                            summary: newTermsSummary.trim() || `Bản chụp điều khoản Hold phí minh bạch cho ${pol.code}`,
                          },
                        });
                        setNotification(
                          `📜 ${res.ok ? '[LIVE API] ' : ''}Đã xuất bản QueueTermsSnapshot mới cho ${pol.code} (POST /admin/compliance/queue-terms)!`,
                        );
                        setTimeout(() => setNotification(null), 4500);
                      }}
                    >
                      📜 Xuất Bản QueueTerms Snapshot
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Register New Reviewed Registration Policy */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newPolicyCode.trim() || !newPolicyTitle.trim()) return;
                playApprovalChime();
                const code = newPolicyCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
                const res = await adminFetchJson('/admin/tournaments/registration-policies', {
                  method: 'POST',
                  idempotencyKey: crypto.randomUUID(),
                  body: {
                    code,
                    title: newPolicyTitle.trim(),
                    lockOffsetMinutes: 180,
                    readinessWindowMinutes: 120,
                    checkInGraceMinutes: 15,
                    termsSummary: newTermsSummary.trim() || 'Phí tạm giữ sẽ tự động hoàn trả nếu giải không đủ đội khởi tranh.',
                  },
                });
                setRegPolicies((prev) => [
                  {
                    id: crypto.randomUUID(),
                    code,
                    title: newPolicyTitle.trim(),
                    gameMode: 'Custom Policy (Chờ duyệt)',
                    lockOffsetMinutes: 180,
                    readinessWindowMinutes: 120,
                    checkInGraceMinutes: 15,
                    status: 'DRAFT_PENDING_CHECKER',
                    termsVersion: 'QT-NEW-DRAFT',
                    termsHash: `sha256:${crypto.randomUUID().slice(0, 8)}`,
                    readinessRatePct: 0,
                  },
                  ...prev,
                ]);
                setNewPolicyCode('');
                setNewPolicyTitle('');
                setNewTermsSummary('');
                setNotification(
                  `➕ ${res.ok ? '[LIVE API] ' : ''}Đã tạo bản nháp chính sách đăng ký ${code} (Chờ Checker độc lập duyệt)!`,
                );
                setTimeout(() => setNotification(null), 4500);
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}
            >
              <input
                type="text"
                value={newPolicyCode}
                onChange={(e) => setNewPolicyCode(e.target.value)}
                placeholder="Mã Policy (VD: REG-POL-WR-5V5)"
                className="expand-audit-input"
              />
              <input
                type="text"
                value={newPolicyTitle}
                onChange={(e) => setNewPolicyTitle(e.target.value)}
                placeholder="Tên Chính sách đăng ký..."
                className="expand-audit-input"
              />
              <input
                type="text"
                value={newTermsSummary}
                onChange={(e) => setNewTermsSummary(e.target.value)}
                placeholder="Tóm tắt điều khoản cam kết trước khi Hold V..."
                className="expand-audit-input"
              />
              <button type="submit" className="btn-primary-sm">
                ➕ Tạo Bản Nháp Policy (Chờ Checker)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
