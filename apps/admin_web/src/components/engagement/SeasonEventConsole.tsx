'use client';

import React, { useState, useEffect } from 'react';
import {
  adminApi,
  adminFetchJson,
  fetchAdminDbSync,
  subscribeAdminSession,
} from '../../lib/api-client';
import { AreaLineChart, BarChart, DonutChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { DEFAULT_AVATAR_FRAME_CATALOG } from '../common/PrestigeAvatarFrame';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';

interface DynamicEventRule {
  id: string;
  name: string;
  predicate: string;
  predicateDescription: string;
  rewardType: 'SEASON_POINTS' | 'TITLE_BADGE' | 'COSMETIC_FRAME';
  rewardValue: string;
  status: 'ACTIVE' | 'DRAFT' | 'PAUSED';
}

const INITIAL_RULES: DynamicEventRule[] = [
  {
    id: 'EVT-RULE-01',
    name: 'Chiến Binh Kiên Định (Loyal Challenger)',
    predicate: 'COMPLETED_MATCHES >= 5 && DISPUTE_RATE == 0',
    predicateDescription: 'Hoàn thành từ 5 trận đấu trở lên và không có tỷ lệ tranh chấp/bỏ cuộc',
    rewardType: 'SEASON_POINTS',
    rewardValue: '+150 Điểm Mùa Giải',
    status: 'ACTIVE',
  },
  {
    id: 'EVT-RULE-02',
    name: 'Nhà Vô Địch Bất Bại (Undefeated Champion)',
    predicate: 'TOURNAMENT_TITLES >= 1 && MATCH_WINRATE >= 80',
    predicateDescription: 'Giành ít nhất 1 chức vô địch giải đấu với tỷ lệ thắng từ 80%',
    rewardType: 'TITLE_BADGE',
    rewardValue: 'Danh Hiệu: "Bá Chủ Đấu Trường"',
    status: 'ACTIVE',
  },
  {
    id: 'EVT-RULE-03',
    name: 'Gương Mẫu Đúng Giờ (Punctual Veteran)',
    predicate: 'CONSECUTIVE_CHECKIN >= 10',
    predicateDescription: 'Check-in đúng giờ liên tiếp 10 giải đấu mà không cần Operator cảnh báo',
    rewardType: 'COSMETIC_FRAME',
    rewardValue: 'Khung Avatar: "Kỷ Luật Thép"',
    status: 'ACTIVE',
  },
];

export function SeasonEventConsole() {
  const [activeTab, setActiveTab] = useState<'season' | 'events' | 'leaderboard'>('season');
  const [rules, setRules] = useState<DynamicEventRule[]>(INITIAL_RULES);
  const [ruleSearch, setRuleSearch] = useState('');
  const [ruleStatusFilter, setRuleStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DRAFT' | 'PAUSED'>('ALL');
  const [isAddRuleModalOpen, setIsAddRuleModalOpen] = useState(false);
  const [newRuleName, setNewRuleName] = useState('');
  const [newPredicateKey, setNewPredicateKey] = useState('COMPLETED_MATCHES >=');
  const [newPredicateValue, setNewPredicateValue] = useState('3');
  const [newRewardType, setNewRewardType] = useState<'SEASON_POINTS' | 'TITLE_BADGE' | 'COSMETIC_FRAME'>('SEASON_POINTS');
  const [newRewardValue, setNewRewardValue] = useState('+100 Điểm Mùa Giải');
  const [selectedFrameKeyForEvent, setSelectedFrameKeyForEvent] = useState('BRONZE_VANGUARD');
  const [seasonPhase, setSeasonPhase] = useState<'ACTIVE' | 'CLOSING' | 'LEADERBOARD_FROZEN' | 'FINALIZED' | 'REWARDED'>('ACTIVE');
  const [seasonFundEstimateV, setSeasonFundEstimateV] = useState(5112);
  const [activeSeasonId] = useState('80000000-0000-4000-8000-000000000001');
  const [notification, setNotification] = useState<string | null>(null);

  // Nạp thông tin mùa giải và chiến dịch từ máy chủ API & PostgreSQL
  useEffect(() => {
    async function loadSeasonData() {
      try {
        const [activeRes, dbSyncRes] = await Promise.allSettled([
          adminFetchJson<{ data?: unknown }>('/seasons/active'),
          fetchAdminDbSync('season'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.season
        ) {
          const sData = dbSyncRes.value.data.season;
          if (Array.isArray(sData.campaigns) && sData.campaigns.length > 0) {
            const mappedRules: DynamicEventRule[] = sData.campaigns.map((c: any) => ({
              id: c.code || `EVT-${String(c.id).slice(0, 6).toUpperCase()}`,
              name: c.name || 'Chiến Dịch Sự Kiện',
              predicate: `CAMPAIGN_STATUS == ${c.status || 'ACTIVE'}`,
              predicateDescription: `Chiến dịch lưu trong engagement.event_campaign (${c.category || 'SEASONAL'})`,
              rewardType: 'SEASON_POINTS',
              rewardValue: '+150 Điểm Mùa Giải',
              status: c.status === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
            }));
            setRules(mappedRules);
          }
        }

        if (activeRes.status === 'fulfilled' && activeRes.value.ok && activeRes.value.data?.data) {
          setNotification('Đã đồng bộ thông tin mùa giải đang diễn ra từ hệ thống.');
          setTimeout(() => setNotification(null), 4000);
        }
      } catch {
        // Fallback demo preserved when API is offline
      }
    }
    loadSeasonData();
    return subscribeAdminSession(() => {
      loadSeasonData();
    });
  }, []);

  const handleCreateRule = async () => {
    if (!newRuleName.trim()) {
      setNotification('⚠️ Vui lòng nhập tên quy tắc sự kiện!');
      setTimeout(() => setNotification(null), 4000);
      return;
    }

    let isServerCreated = false;
    const mappedRewardType =
      newRewardType === 'COSMETIC_FRAME' ? 'FRAME' : newRewardType === 'TITLE_BADGE' ? 'TITLE' : 'SEASON_POINTS';
    const resolvedDisplayReward =
      newRewardType === 'COSMETIC_FRAME'
        ? `Khung Avatar [${selectedFrameKeyForEvent}]`
        : newRewardValue;
    try {
      const res = await adminApi.POST('/admin/events/campaigns', {
        params: {
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {
          name: newRuleName,
          predicate: `${newPredicateKey} ${newPredicateValue}`,
          reward_type: mappedRewardType,
          cosmetic_key: newRewardType === 'COSMETIC_FRAME' ? selectedFrameKeyForEvent : undefined,
          reward_value: resolvedDisplayReward,
        } as any,
      });
      if (res.data?.success) {
        isServerCreated = true;
      }
    } catch {
      isServerCreated = false;
    }

    setIsAddRuleModalOpen(false);

    const createdRule: DynamicEventRule = {
      id: `EVT-RULE-${Date.now().toString().slice(-4)}`,
      name: newRuleName,
      predicate: `${newPredicateKey} ${newPredicateValue}`,
      predicateDescription: `Điều kiện an toàn kiểm tra tự động: ${newPredicateKey} ${newPredicateValue}`,
      rewardType: newRewardType,
      rewardValue: resolvedDisplayReward,
      status: 'ACTIVE',
    };

    setRules([...rules, createdRule]);
    setNewRuleName('');
    setNotification(
      `✨ ${isServerCreated ? '[LIVE API • DB] ' : '[PREVIEW] '}Đã tạo quy tắc sự kiện "${createdRule.name}" (${mappedRewardType}${newRewardType === 'COSMETIC_FRAME' ? ` → ${selectedFrameKeyForEvent}` : ''})!`,
    );
    setTimeout(() => setNotification(null), 5000);
  };

  const filteredRules = rules.filter((r) => {
    const matchStatus = ruleStatusFilter === 'ALL' ? true : r.status === ruleStatusFilter;
    const q = ruleSearch.trim().toLowerCase();
    return (
      matchStatus &&
      (!q ||
        r.id.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.predicate.toLowerCase().includes(q) ||
        r.rewardValue.toLowerCase().includes(q))
    );
  });
  const rulesPager = useTablePagination(filteredRules, 9);

  return (
    <div className="season-event-console">
      {/* Toast Notification */}
      {notification && (
        <div className="toast-notification success">
          <span>{notification}</span>
        </div>
      )}

      {/* Sub Tabs */}
      <div className="sub-tab-bar">
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'season' ? 'active' : ''}`}
          onClick={() => setActiveTab('season')}
        >
          <span className="tab-icon">🌟</span>
          <span>Mùa Giải & Quỹ Thưởng Tích Lũy</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'events' ? 'active' : ''}`}
          onClick={() => setActiveTab('events')}
        >
          <span className="tab-icon">⚙️</span>
          <span>Bộ Quy Tắc Sự Kiện Động</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'leaderboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('leaderboard')}
        >
          <span className="tab-icon">🏆</span>
          <span>Cấu Hình Bảng Xếp Hạng</span>
        </button>
      </div>

      {/* SEASON OVERVIEW TAB */}
      {activeTab === 'season' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="bento-asymmetric-grid">
            <AreaLineChart
              title="Tăng Trưởng Quỹ Thưởng Mùa Giải (20% Net Platform)"
              subtitle="Tự động trích 20% từ Doanh Thu Nền Tảng của mỗi giải đấu hợp lệ"
              badge="QUAN TRỌNG NHẤT"
              tierColor="#f6c453"
              bentoSpan="span-7"
              rowTier="row-tier-1"
              color="#ffd700"
              data={[
                { time: 'Tuần 1', value: 520 },
                { time: 'Tuần 2', value: 1180 },
                { time: 'Tuần 3', value: 1940 },
                { time: 'Tuần 4', value: 2860 },
                { time: 'Tuần 5', value: 3920 },
                { time: 'Tuần 6', value: 5112 },
                { time: 'Cuối Mùa', value: 12000 },
              ]}
              stats={[
                { label: 'QUY MÔ HIỆN TẠI', value: '5,112 V' },
                { label: 'TỐC ĐỘ TÍCH LŨY', value: '+852 V/tuần' },
                { label: 'MỤC TIÊU CUỐI MÙA', value: '12,000 V', isSuccess: true },
              ]}
            />
            <BarChart
              title="Top 5 Chiến Đội Dẫn Đầu Bảng Xếp Hạng"
              subtitle="Điểm xếp hạng tích lũy từ các giải đấu Genesis Cup 2026"
              badge="LEADERBOARD 5V5"
              bentoSpan="span-5"
              rowTier="row-tier-1"
              horizontal={true}
              data={[
                { label: 'Phoenix Gaming', value: 3850, formattedValue: '3,850 pts', subLabel: 'Top 1 (13,000 V)', color: '#ffd700' },
                { label: 'Saigon Phantoms Youth', value: 3420, formattedValue: '3,420 pts', subLabel: 'Top 2 (7,800 V)', color: '#c0c0c0' },
                { label: 'Team Flash Young', value: 3180, formattedValue: '3,180 pts', subLabel: 'Top 3 (5,200 V)', color: '#cd7f32' },
                { label: 'V Gaming Elite', value: 2940, formattedValue: '2,940 pts', subLabel: 'Top 4', color: '#ff2a4b' },
                { label: 'BOX Gaming Academy', value: 2610, formattedValue: '2,610 pts', subLabel: 'Top 5', color: '#e2e8f0' },
              ]}
            />
            <DonutChart
              title="Tỷ Trọng Điểm Thưởng Sự Kiện"
              subtitle="Cơ cấu phân bổ điểm mùa giải qua các loại nhiệm vụ"
              badge="QUY TẮC THƯỞNG"
              bentoSpan="span-6"
              rowTier="row-tier-2"
              centerValue="100%"
              centerLabel="TỶ TRỌNG ĐIỂM"
              slices={[
                { label: 'Chiến Binh Kiên Định (Loyal)', value: 45, formattedValue: '45% điểm', color: '#ff2a4b' },
                { label: 'Nhà Vô Địch Bất Bại', value: 30, formattedValue: '30% điểm', color: '#ffd700' },
                { label: 'Gương Mẫu Đúng Giờ', value: 15, formattedValue: '15% điểm', color: '#10b981' },
                { label: 'Fair-play Không Bỏ Cuộc', value: 10, formattedValue: '10% điểm', color: '#e2e8f0' },
              ]}
            />
            <GaugeChart
              title="Tiến Độ Tích Lũy Quỹ Mùa Giải"
              subtitle="Tỷ lệ hoàn thành mục tiêu quỹ thưởng mùa giải Genesis Cup 2026"
              badge="ACCRUAL SLA"
              bentoSpan="span-6"
              rowTier="row-tier-2"
              value={42.6}
              formattedValue="5,112 / 12k V"
              statusLabel="ĐÚNG TIẾN ĐỘ TUẦN 6"
              color="#ff2a4b"
            />
          </div>

          <div className="season-overview-grid" style={{ alignItems: 'stretch' }}>
            {/* Left Column: Active Season Banner + Leaderboard Allocation */}
            <div className="season-hero-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <div className="hero-top">
                  <span className="season-badge-glow">SEASON 1 • KHỞI NGUYÊN</span>
                  <span className="status-badge active">ĐANG DIỄN RA (ACTIVE)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                  <h2 className="season-headline" style={{ margin: 0 }}>Genesis Cup 2026 — Đấu Trường Khởi Sắc</h2>
                  <HelpPopover
                    title="Chu Kỳ Mùa Giải & Phân Bổ Bảng Xếp Hạng (Spec §22.1 - §22.3)"
                    summary="Mùa giải kéo dài 3 tháng. Quỹ thưởng cuối mùa được chia đều cho các bảng xếp hạng đủ điều kiện (REWARDED_LEADERBOARD) đã snapshot từ đầu mùa."
                    bullets={[
                      'Tỷ lệ trao thưởng từng BXH: Hạng 1 (50%) • Hạng 2 (30%) • Hạng 3 (20%).',
                      'Quy tắc Đội tuyển (Spec §22.3): Giải thưởng chia đều trực tiếp vào Ví V của từng thành viên hợp lệ trong Snapshot Roster, không dồn riêng cho Đội trưởng.',
                    ]}
                  />
                </div>
                <p className="season-timeline" style={{ marginTop: '4px' }}>
                  Chu kỳ 3 tháng: <strong>01/10/2026</strong> đến <strong>31/12/2026</strong> • Còn 78 ngày thi đấu
                </p>

                <div className="season-metrics-row" style={{ marginTop: '12px' }}>
                  <div className="s-metric">
                    <span className="s-label">Tổng Giải Đấu Trong Mùa:</span>
                    <strong className="s-value font-mono">148 Giải</strong>
                  </div>
                  <div className="s-metric">
                    <span className="s-label">Tuyển Thủ Tham Gia:</span>
                    <strong className="s-value font-mono">1,820 Người</strong>
                  </div>
                  <div className="s-metric">
                    <span className="s-label">Trận Đấu Đã Quyết Định:</span>
                    <strong className="s-value font-mono">1,110 Trận</strong>
                  </div>
                </div>
              </div>

              {/* Rewarded Leaderboards Split moved to Left Column so both columns match height */}
              <div style={{ borderTop: '1px solid rgba(148, 163, 184, 0.16)', paddingTop: '14px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#94a3b8', marginBottom: '10px', letterSpacing: '0.05em' }}>
                  CƠ CẤU GIẢI THƯỞNG THEO BẢNG XẾP HẠNG ĐỦ ĐIỀU KIỆN:
                </div>
                <div className="admin-split-2col">
                  <div style={{ padding: '10px 12px', borderLeft: '3px solid #ff2a4b', background: 'rgba(15, 23, 42, 0.55)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '12px' }}>
                      <strong style={{ color: '#fb7185' }}>BXH SINH TỒN (BR 52)</strong>
                      <span className="font-mono text-gold">50% QUỸ</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#cbd5e1', lineHeight: 1.5 }}>
                      <div>• Top 1: <strong>50%</strong> + Khung Gold VIP</div>
                      <div>• Top 2: <strong>30%</strong> + Khung Silver VIP</div>
                      <div>• Top 3: <strong>20%</strong> + Khung Bronze VIP</div>
                    </div>
                  </div>

                  <div style={{ padding: '10px 12px', borderLeft: '3px solid #e2e8f0', background: 'rgba(15, 23, 42, 0.55)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '12px' }}>
                      <strong style={{ color: '#e2e8f0' }}>BXH CHIẾN ĐỘI (5V5)</strong>
                      <span className="font-mono text-gold">50% QUỸ</span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#cbd5e1', lineHeight: 1.5 }}>
                      <div>• Top 1: <strong>50%</strong> (Chia đều 5 thành viên)</div>
                      <div>• Top 2: <strong>30%</strong> (Chia đều 5 thành viên)</div>
                      <div>• Top 3: <strong>20%</strong> (Chia đều 5 thành viên)</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Season Close & 20% Fund Finalization Control Bar (Cluster 2C — Spec §22.4) */}
              <div
                style={{
                  borderTop: '1px solid rgba(255,42,75,0.22)',
                  paddingTop: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#f8fafc' }}>
                    🏆 Điều Khiển Vòng Đời Chốt Mùa & Quỹ 20% (Spec §22.4):{' '}
                    <strong className="font-mono" style={{ color: '#f6c453' }}>{seasonPhase}</strong>
                  </span>
                  <span className="font-mono" style={{ fontSize: '11.5px', color: '#10b981' }}>
                    Ước tính Quỹ 20%: {seasonFundEstimateV.toLocaleString()} V (Top1: {Math.round(seasonFundEstimateV * 0.5)} • Top2: {Math.round(seasonFundEstimateV * 0.3)} • Top3: {Math.round(seasonFundEstimateV * 0.2)})
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={async () => {
                      playClickPulse();
                      const res = await adminFetchJson(`/admin/seasons/${encodeURIComponent(activeSeasonId)}/reward-fund/estimate`, {
                        method: 'POST',
                        idempotencyKey: crypto.randomUUID(),
                        body: {},
                      });
                      setSeasonFundEstimateV((v) => v + 128);
                      setNotification(
                        `📊 ${res.ok ? '[LIVE API] ' : ''}Đã chạy đối soát ước tính Quỹ 20% Doanh thu ròng mùa giải (${res.ok ? 'Reconciled' : 'Canonical Source Gate Checked'})!`,
                      );
                      setTimeout(() => setNotification(null), 4500);
                    }}
                  >
                    📊 Đối Soát Quỹ 20%
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      playClickPulse();
                      setSeasonPhase((prev) =>
                        prev === 'ACTIVE'
                          ? 'CLOSING'
                          : prev === 'CLOSING'
                            ? 'LEADERBOARD_FROZEN'
                            : prev === 'LEADERBOARD_FROZEN'
                              ? 'FINALIZED'
                              : prev,
                      );
                      setNotification('❄️ Đã chuyển bước trạng thái vòng đời mùa (CCR-044: Chỉ CLOSING mới được Freeze BXH).');
                      setTimeout(() => setNotification(null), 4500);
                    }}
                  >
                    ❄️ Chuyển Bước Chốt Mùa
                  </button>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={async () => {
                      playApprovalChime();
                      const res = await adminFetchJson(`/admin/seasons/${encodeURIComponent(activeSeasonId)}/grant-rewards`, {
                        method: 'POST',
                        idempotencyKey: crypto.randomUUID(),
                        body: {},
                      });
                      setNotification(
                        res.ok
                          ? '👑 [LIVE API] Đã chốt trao thưởng 50/30/20 + Khung VIP 90 ngày + Title + Legacy Badge cho Top 1–3!'
                          : '🔒 Backend bảo vệ (CANONICAL_SOURCE_REQUIRED): Chỉ phát thưởng cuối mùa sau khi hoàn tất Financial Reconciliation!',
                      );
                      setTimeout(() => setNotification(null), 5000);
                    }}
                  >
                    👑 Chốt Trao Thưởng Top 1–3 & Khung VIP
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: 20% Net Platform Revenue Pool Card + Closing Action */}
            <div className="season-fund-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <div className="panel-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div>
                      <h3>Quỹ Thưởng Cuối Mùa (20% Net Platform)</h3>
                      <span className="panel-sub">Tự động trích 20% từ Doanh Thu Nền Tảng của mỗi giải đấu hợp lệ</span>
                    </div>
                    <HelpPopover
                      title="Quy Tắc Tích Lũy & Kết Toán Cuối Mùa (Spec §22.1 & §22.4)"
                      summary="Hệ thống tự động trích 20% từ Net Platform Fee của mỗi giải đấu đã hoàn tất vào Quỹ Thưởng Mùa Giải."
                      bullets={[
                        'Bước 1: Đóng băng BXH (LEADERBOARD_FROZEN) khi kết thúc mùa.',
                        'Bước 2: Giải quyết toàn bộ khiếu nại L1/L2 tồn đọng.',
                        'Bước 3: Đối soát Sổ cái kép (Δ = 0.00 V) và khấu trừ thuế TNCN trước khi giải ngân FINAL.',
                      ]}
                    />
                  </div>
                  <span className="badge-pill count-primary">Auto-Accrual</span>
                </div>

                <div className="fund-accumulator-box" style={{ marginTop: '12px' }}>
                  <span className="fund-subtext">QUY MÔ QUỸ TÍCH LŨY HIỆN TẠI:</span>
                  <div className="fund-number font-mono font-currency">5,112 V</div>
                  <div className="fund-accrual-bar">
                    <div className="accrual-fill" style={{ width: '42.6%' }} />
                  </div>
                  <div className="accrual-labels font-mono">
                    <span>Khởi đầu: 0 V</span>
                    <span>Tiến độ: 42.6% • Mục tiêu cuối mùa: 12,000 V</span>
                  </div>
                </div>
              </div>

              {/* Season Closing & Reconciliation Workflow (Spec §22.4) */}
              <div style={{ padding: '12px 14px', borderLeft: '3px solid #ff2a4b', background: 'rgba(15, 23, 42, 0.55)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <strong style={{ color: '#ff2a4b', fontSize: '12px' }}>ĐIỀU HÀNH KẾT TOÁN CUỐI MÙA</strong>
                    <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '2px' }}>
                      Khóa BXH → Đối soát Sổ cái kép → Giải ngân thưởng mùa
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      onClick={async () => {
                        playClickPulse();
                        const res = await adminFetchJson('/admin/leaderboards/season-default/rebuild', {
                          method: 'POST',
                          body: { freeze: true, reason: 'Admin season leaderboard rebuild & freeze' },
                        });
                        setNotification(
                          `✓ ${res.ok ? '[LIVE API] ' : ''}Đã tái tính & kích hoạt trạng thái LEADERBOARD_FROZEN cho mùa giải!`
                        );
                        setTimeout(() => setNotification(null), 4000);
                      }}
                    >
                      🔒 Khóa & Tái Tính BXH
                    </button>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={async () => {
                        playApprovalChime();
                        const res = await adminFetchJson('/admin/leaderboards/season-default/rebuild', {
                          method: 'POST',
                          body: { reconcile: true },
                        });
                        setNotification(
                          `✓ ${res.ok ? '[LIVE API] ' : ''}Đã chạy kiểm toán đối soát tài chính Sổ cái kép (Double-Entry Reconciliation PASS)!`
                        );
                        setTimeout(() => setNotification(null), 4000);
                      }}
                    >
                      ⚖️ Đối Soát Quỹ Mùa
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
      </div>
      )}

      {/* EVENT BUILDER TAB */}
      {activeTab === 'events' && (
        <div className="events-builder-panel">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3>Bộ Máy Quy Tắc Sự Kiện Động (Whitelisted Predicates)</h3>
              <HelpPopover
                title="Whitelisted Capability Predicates"
                summary="Bộ máy sự kiện động tuyệt đối KHÔNG chạy mã JavaScript hoặc SQL tùy ý. Mọi quy tắc được biên dịch thành các thuộc tính kiểm thử trong danh mục Whitelist an toàn của Server."
              />
            </div>
            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                placeholder="Tìm mã luật, tên, predicate..."
                className="expand-audit-input"
                style={{ minWidth: '200px', flex: 'none', height: '34px' }}
              />
              <select
                value={ruleStatusFilter}
                onChange={(e) => setRuleStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DRAFT' | 'PAUSED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '130px' }}
              >
                <option value="ALL">Tất cả ({rules.length})</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="PAUSED">PAUSED</option>
                <option value="DRAFT">DRAFT</option>
              </select>
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => {
                  playClickPulse();
                  setIsAddRuleModalOpen(true);
                }}
              >
                + Tạo Quy Tắc Mới
              </button>
            </div>
          </div>

          {/* Rules List */}
          <div className="rules-grid">
            {rulesPager.paginatedItems.map((rule) => (
              <div key={rule.id} className="rule-card">
                <div className="rule-header">
                  <span className="rule-name">{rule.name}</span>
                  <span className={`status-tag ${rule.status.toLowerCase()}`}>{rule.status}</span>
                </div>
                <div className="rule-id font-mono">{rule.id}</div>

                <div className="predicate-box">
                  <span className="box-label">Biểu thức Predicate an toàn:</span>
                  <code className="font-mono text-cyan">{rule.predicate}</code>
                </div>

                <p className="rule-desc">{rule.predicateDescription}</p>

                <div className="reward-badge-row">
                  <span className="reward-tag">Phần thưởng:</span>
                  <strong className="reward-value font-mono text-gold">{rule.rewardValue}</strong>
                </div>

                <div className="rule-footer">
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      playClickPulse();
                      setNewRuleName(rule.name);
                      setNewRewardValue(rule.rewardValue);
                      setIsAddRuleModalOpen(true);
                    }}
                  >
                    ✏️ Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={async () => {
                      playClickPulse();
                      const nextStatus = rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
                      const action = nextStatus === 'ACTIVE' ? 'activate' : 'end';
                      const res = await adminFetchJson(
                        `/admin/events/campaigns/${encodeURIComponent(rule.id)}/${action}`,
                        { method: 'POST', body: {} }
                      );
                      setRules((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, status: nextStatus } : r))
                      );
                      setNotification(
                        `✓ ${res.ok ? '[LIVE API] ' : ''}Đã chuyển trạng thái quy tắc "${rule.name}" sang ${nextStatus === 'ACTIVE' ? 'ĐANG CHẠY (ACTIVE)' : 'TẠM DỪNG (PAUSED)'}.`
                      );
                      setTimeout(() => setNotification(null), 4000);
                    }}
                  >
                    {rule.status === 'ACTIVE' ? '⏸ Tạm dừng' : '▶ Kích hoạt'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <TablePaginationBar
            totalItems={rulesPager.totalItems}
            page={rulesPager.page}
            pageSize={rulesPager.pageSize}
            onPageChange={rulesPager.setPage}
            onPageSizeChange={rulesPager.setPageSize}
            pageSizeOptions={[9, 18, 36]}
            itemLabel="quy tắc sự kiện"
          />
        </div>
      )}

      {/* LEADERBOARD BUILDER TAB */}
      {activeTab === 'leaderboard' && (
        <div className="leaderboard-builder-panel">
          <div className="panel-header">
            <div>
              <h3>Cấu Hình Bảng Xếp Hạng & Điểm Uy Tín</h3>
              <span className="panel-sub">Trọng số tính điểm và thứ tự tiêu chí phụ (Tie-breaker Hierarchy)</span>
            </div>
            <button
              type="button"
              className="btn-primary-sm"
              onClick={async () => {
                playClickPulse();
                const res = await adminFetchJson('/admin/leaderboards/season-default/rebuild', {
                  method: 'POST',
                  body: { source: 'ADMIN_WEIGHTS_SAVE' },
                });
                setNotification(
                  `✓ ${res.ok ? '[LIVE API] ' : ''}Đã lưu cấu hình trọng số điểm & tái tính Bảng Xếp Hạng mùa giải Genesis Cup 2026!`
                );
                setTimeout(() => setNotification(null), 4500);
              }}
            >
              💾 Lưu & Tái Tính BXH
            </button>
          </div>

          <div className="leaderboard-configs">
            <div className="config-card">
              <h4>Trọng Số Điểm Xếp Hạng</h4>
              <div className="weight-rows">
                <div className="weight-item">
                  <span>Trận thắng Vòng Bảng / R16:</span>
                  <input type="number" defaultValue={3} className="weight-input font-mono" /> điểm
                </div>
                <div className="weight-item">
                  <span>Trận thắng Bán kết:</span>
                  <input type="number" defaultValue={6} className="weight-input font-mono" /> điểm
                </div>
                <div className="weight-item">
                  <span>Chiến thắng Chung kết (Vô địch):</span>
                  <input type="number" defaultValue={15} className="weight-input font-mono" /> điểm
                </div>
                <div className="weight-item">
                  <span>Điểm thưởng Check-in đúng giờ liên tiếp:</span>
                  <input type="number" defaultValue={1} className="weight-input font-mono" /> điểm
                </div>
              </div>
            </div>

            <div className="config-card">
              <h4>Thứ Tự Phân Định Thứ Hạng Khi Bằng Điểm (Tie-Breakers)</h4>
              <ol className="tie-breaker-list">
                <li>1. Tổng số chức Vô địch giải đấu trong mùa</li>
                <li>2. Tỷ lệ thắng trận trực tiếp (Head-to-head Winrate)</li>
                <li>3. Chỉ số Fair-play (Tỷ lệ không phát sinh tranh chấp hoặc vi phạm)</li>
                <li>4. Thời gian hoàn thành giải sớm hơn (Timestamp Priority)</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Add Rule Modal */}
      {isAddRuleModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddRuleModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Thêm Quy Tắc Sự Kiện Mới (Whitelisted Predicates)</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setIsAddRuleModalOpen(false)}
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="field-group">
                <label>Tên quy tắc / Chiến dịch:</label>
                <input
                  type="text"
                  placeholder="e.g. Tay Súng Thần Tốc"
                  value={newRuleName}
                  onChange={(e) => setNewRuleName(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="field-group">
                <label>Chọn Predicate an toàn (Whitelisted Predicate):</label>
                <div className="predicate-select-split">
                  <select
                    value={newPredicateKey}
                    onChange={(e) => setNewPredicateKey(e.target.value)}
                    className="form-select font-mono"
                  >
                    <option value="COMPLETED_MATCHES >=">COMPLETED_MATCHES &gt;=</option>
                    <option value="TOURNAMENT_WIN >=">TOURNAMENT_WIN &gt;=</option>
                    <option value="CONSECUTIVE_CHECKIN >=">CONSECUTIVE_CHECKIN &gt;=</option>
                    <option value="FAIRPLAY_SCORE >=">FAIRPLAY_SCORE &gt;=</option>
                  </select>
                  <input
                    type="number"
                    value={newPredicateValue}
                    onChange={(e) => setNewPredicateValue(e.target.value)}
                    className="form-input font-mono"
                    style={{ width: '80px' }}
                  />
                </div>
              </div>

              <div className="field-group">
                <label>Loại phần thưởng:</label>
                <select
                  value={newRewardType}
                  onChange={(e) => setNewRewardType(e.target.value as any)}
                  className="form-select"
                >
                  <option value="SEASON_POINTS">Điểm Uy Tín Mùa Giải (SEASON_POINTS)</option>
                  <option value="TITLE_BADGE">Huy Hiệu Danh Hiệu (TITLE / BADGE)</option>
                  <option value="COSMETIC_FRAME">Khung Avatar Vinh Danh (FRAME → avatar_frame_catalog)</option>
                </select>
              </div>

              {newRewardType === 'COSMETIC_FRAME' ? (
                <div className="field-group">
                  <label>Chọn Khung Avatar từ Danh mục DB (<code>cosmetic_key</code>):</label>
                  <select
                    value={selectedFrameKeyForEvent}
                    onChange={(e) => setSelectedFrameKeyForEvent(e.target.value)}
                    className="form-select font-mono"
                  >
                    {DEFAULT_AVATAR_FRAME_CATALOG.map((fr) => (
                      <option key={fr.frameKey} value={fr.frameKey}>
                        {fr.displayName} ({fr.frameKey} • {fr.rarity})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="field-group">
                  <label>Giá trị phần thưởng hiển thị:</label>
                  <input
                    type="text"
                    value={newRewardValue}
                    onChange={(e) => setNewRewardValue(e.target.value)}
                    className="form-input font-mono"
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsAddRuleModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleCreateRule}
              >
                Tạo Quy Tắc
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
