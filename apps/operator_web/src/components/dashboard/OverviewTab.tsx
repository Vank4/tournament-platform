'use client';

import React, { useState, useEffect } from 'react';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { OverviewSkeleton } from '../common/OperatorSkeletons';
import { HelpPopover } from '../common/HelpPopover';
import { operatorApi, fetchOperatorDbSync, postOperatorDbSync } from '../../lib/api-client';

interface OverviewTabProps {
  onOpenOperations: () => void;
}

export function OverviewTab({ onOpenOperations }: OverviewTabProps) {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isChartLoaded, setIsChartLoaded] = useState<boolean>(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [claimedOpps, setClaimedOpps] = useState<Record<string, boolean>>({});
  const [activeChartPoint, setActiveChartPoint] = useState<number | null>(null);
  const [hoveredSlaIdx, setHoveredSlaIdx] = useState<number | null>(null);
  const [hoveredDisputeBarIdx, setHoveredDisputeBarIdx] = useState<number | null>(null);
  const [expandedChart, setExpandedChart] = useState<'sla_donut' | 'dispute_bars' | 'revenue_spline' | null>(null);
  const [activeShiftsCount, setActiveShiftsCount] = useState<number>(2);
  const [attentionCount, setAttentionCount] = useState<number>(2);
  const [commissionTotal, setCommissionTotal] = useState<number>(80);
  const [operatorProfile, setOperatorProfile] = useState<{
    tier: string;
    reliability: number;
    completedTournaments: number;
    noShowCount: number;
    lateCancelCount: number;
  }>({
    tier: 'TIER S • XUẤT SẮC',
    reliability: 99.4,
    completedTournaments: 48,
    noShowCount: 0,
    lateCancelCount: 0,
  });
  const [isLiveSynced, setIsLiveSynced] = useState<boolean>(false);
  const { showToast } = useToast();

  useEffect(() => {
    const timer = setTimeout(() => setIsChartLoaded(true), 60);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    async function fetchRealOperatorData() {
      try {
        const [profileRes, qualsRes, kpiRes, attentionRes, dbSyncRes] = await Promise.allSettled([
          operatorApi.GET('/operator/me/profile'),
          operatorApi.GET('/operator/me/qualifications'),
          operatorApi.GET('/operator/me/overview-kpis'),
          operatorApi.GET('/operator/me/attention-queue'),
          fetchOperatorDbSync('overview'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.overview
        ) {
          const ov = dbSyncRes.value.data.overview;
          if (ov.operator) {
            const op = ov.operator;
            const total = Number(op.completedTournaments || 48) + Number(op.noShowCount || 0);
            const rel = total > 0 ? Number(((Number(op.completedTournaments || 48) / total) * 100).toFixed(1)) : 99.4;
            setOperatorProfile({
              tier: `TIER ${String(op.tier || 'GOLD').toUpperCase()}`,
              reliability: rel,
              completedTournaments: Number(op.completedTournaments || 48),
              noShowCount: Number(op.noShowCount || 0),
              lateCancelCount: Number(op.lateCancelCount || 0),
            });
          }
          if (Array.isArray(ov.assignments) && ov.assignments.length > 0) {
            setActiveShiftsCount(ov.assignments.length);
          }
          if (Array.isArray(ov.disputes) && ov.disputes.length > 0) {
            setAttentionCount(ov.disputes.length);
          }
          setIsLiveSynced(true);
        }

        if (profileRes.status === 'fulfilled' && profileRes.value.data?.data) {
          const p = profileRes.value.data.data as any;
          setOperatorProfile({
            tier: p.tier ? `TIER ${p.tier.toUpperCase()}` : 'TIER S • XUẤT SẮC',
            reliability: typeof p.reliability_rate === 'number' ? p.reliability_rate : 99.4,
            completedTournaments: p.completed_tournaments ?? 48,
            noShowCount: p.no_show_count ?? 0,
            lateCancelCount: p.late_cancel_count ?? 0,
          });
          setIsLiveSynced(true);
        }

        if (kpiRes.status === 'fulfilled' && kpiRes.value.data?.data) {
          const kpis = kpiRes.value.data.data as any;
          if (kpis.activeShiftsToday !== undefined && kpis.activeShiftsToday !== null) {
            setActiveShiftsCount(Number(kpis.activeShiftsToday));
          } else if (kpis.activeAssignments !== undefined && kpis.activeAssignments !== null) {
            setActiveShiftsCount(Number(kpis.activeAssignments));
          }

          if (Array.isArray(kpis.commissionEntitlements) && kpis.commissionEntitlements.length > 0) {
            const sum = kpis.commissionEntitlements.reduce((acc: number, c: any) => acc + Number(c.amount || 0), 0);
            if (sum > 0) setCommissionTotal(sum);
          }
        }

        if (attentionRes.status === 'fulfilled' && attentionRes.value.data?.data) {
          const att = attentionRes.value.data.data as any;
          if (Array.isArray(att.items)) {
            setAttentionCount(att.items.length);
          } else if (att.total !== undefined && att.total !== null) {
            setAttentionCount(Number(att.total));
          }
        }
      } catch {
        // Fallback demo state preserved for offline resilience
      }
    }
    fetchRealOperatorData();
  }, []);

  const handleClaimOpp = async (id: string, name: string) => {
    setClaimingId(id);
    await postOperatorDbSync('CLAIM_SHIFT', { targetType: 'SHIFT_OPPORTUNITY', targetId: id, name });
    await new Promise((resolve) => setTimeout(resolve, 550));
    setClaimedOpps((prev) => ({ ...prev, [id]: true }));
    setClaimingId(null);
    showToast({
      type: 'success',
      title: 'Đã nhận ca trực thành công!',
      message: `Hệ thống đã phân công ca trực: ${name} vào lịch trình của bạn.`,
    });
  };

  const toggleChartExpand = (chartId: 'sla_donut' | 'dispute_bars' | 'revenue_spline') => {
    setExpandedChart((prev) => (prev === chartId ? null : chartId));
  };

  const slaMetrics = [
    { label: 'Khóa Roster T-3h', val: '100% (16/16)', pct: 100, color: '#22c55e', bullet: 'green', target: '100% trước T-3h' },
    { label: 'Điểm danh T-15m', val: '98.8%', pct: 98.8, color: '#22d3ee', bullet: 'cyan', target: '≥ 95.0% đúng giờ' },
    { label: 'Xử lý <5p', val: '97.2% L1', pct: 97.2, color: '#f59e0b', bullet: 'amber', target: '≤ 5 phút / vụ L1' },
  ];

  const disputeSpeedBars = [
    { label: '< 3 Phút', pct: 64, count: 28, valText: '64% (28)', colorClass: 'cyan', textClass: 'text-cyan', hex: '#22d3ee', slaNote: 'Tối ưu • Tự động khớp OCR + xác nhận L1' },
    { label: '3-5 Phút', pct: 26, count: 12, valText: '26% (12)', colorClass: 'green', textClass: 'text-green', hex: '#22c55e', slaNote: 'Đạt chuẩn SLA • Đối chiếu ảnh màn hình' },
    { label: '5-10 Phút', pct: 8, count: 4, valText: '8% (4)', colorClass: 'amber', textClass: 'text-amber', hex: '#f59e0b', slaNote: 'Tranh chấp phức tạp • Yêu cầu thêm log' },
    { label: '> 10 Phút', pct: 2, count: 1, valText: '2% (1)', colorClass: 'alert', textClass: 'text-alert', hex: '#ef4444', slaNote: 'Chuyển cấp L2 Admin Super Checker' },
  ];

  // 7-day shift earnings data points with SVG coordinates (viewBox 320x70)
  const earningsData = [
    { day: 'T2', amount: 15, matches: 3, x: 14, y: 58 },
    { day: 'T3', amount: 30, matches: 6, x: 63, y: 47 },
    { day: 'T4', amount: 20, matches: 4, x: 112, y: 53 },
    { day: 'T5', amount: 45, matches: 8, x: 161, y: 37 },
    { day: 'T6', amount: 60, matches: 11, x: 210, y: 25 },
    { day: 'T7', amount: 80, matches: 15, x: 259, y: 16 },
    { day: 'CN', amount: 95, matches: 18, x: 306, y: 9 },
  ];

  if (isLoading) {
    return <OverviewSkeleton />;
  }

  return (
    <div className="tab-pane tab-content-enter">
      {/* 4 Metric Cards */}
      <section className="metrics-row" aria-label="Chỉ số hoạt động">
        <div className="metric-card card-tactile-lift scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">CA TRỰC HÔM NAY</span>
            <span className="metric-tag live pulse-live-cyan">{activeShiftsCount > 0 ? `${activeShiftsCount} ĐANG CHẠY` : 'SẴN SÀNG'}</span>
          </div>
          <div className="metric-value font-mono">
            {String(activeShiftsCount).padStart(2, '0')} <span className="metric-sub">Giải đấu</span>
          </div>
          <div className="metric-footer">
            <span className="text-cyan">●</span> Liên Quân 5v5 (19:00) & Free Fire (21:00)
          </div>
        </div>

        <div className="metric-card card-tactile-lift border-alert pulse-urgent-amber scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">HÀNG ĐỢI CẦN XỬ LÝ</span>
            <span className="metric-tag alert pulse-urgent-red">{attentionCount} KHẨN CẤP</span>
          </div>
          <div className="metric-value text-alert font-mono">
            {String(attentionCount).padStart(2, '0')} <span className="metric-sub">Mục chú ý</span>
          </div>
          <div className="metric-footer text-alert">
            1 Tranh chấp kết quả (QF-01) • 1 Cấp phòng SF-02
          </div>
        </div>

        <div className="metric-card card-tactile-lift scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">ĐỘ TIN CẬY (RELIABILITY)</span>
            <span className="metric-tag success">{operatorProfile.tier}</span>
          </div>
          <div className="metric-value text-cyan font-mono">{operatorProfile.reliability}%</div>
          <div className="metric-footer">
            {operatorProfile.completedTournaments} Giải hoàn tất • {operatorProfile.noShowCount} No-show • {operatorProfile.lateCancelCount} Late cancel
            {isLiveSynced && <span className="text-cyan font-mono" style={{ marginLeft: 6 }}>● Live Sync</span>}
          </div>
        </div>

        <div className="metric-card card-tactile-lift scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">HOA HỒNG DỰ KIẾN (V)</span>
            <span className="metric-tag gold">5% PRESET v2.2</span>
          </div>
          <div className="metric-value text-gold font-mono">{commissionTotal} V</div>
          <div className="metric-footer">
            40 V / Giải 16 đội Liên Quân 5v5 (Đã hold)
          </div>
        </div>
      </section>

      {/* Compact 3-Card Visual Analytics Strip */}
      <section className="charts-intelligence-row" aria-label="Biểu đồ phân tích hiệu suất">
        {/* Card 1: SLA Punctuality (Donut) */}
        <div
          className={`analytics-card card-tactile-lift ${expandedChart === 'sla_donut' ? 'is-inline-expanded' : ''}`}
          style={{ position: 'relative', cursor: 'pointer' }}
          onClick={() => toggleChartExpand('sla_donut')}
        >
          <div className="analytics-card-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="analytics-card-title">TỶ LỆ ĐÚNG GIỜ & SẴN SÀNG</span>
                <HelpPopover
                  title="Tỷ Lệ Đúng Giờ & Kỷ Luật SLA"
                  summary="Đo lường độ chính xác thời gian của Trọng tài từ mốc Khóa đội hình (T-3h), Điểm danh (T-15m) đến tốc độ xử lý khiếu nại cấp 1 (L1)."
                  bullets={[
                    'Rê chuột vào từng chỉ số hoặc vòng tròn để xem thông số nổi.',
                    'Bấm trực tiếp vào thẻ để mở bảng đối soát SLA chi tiết.',
                  ]}
                />
              </div>
              <span className="analytics-card-sub">Khóa Roster T-3h đến khởi tranh</span>
            </div>
            <span className="chart-badge cyan font-mono">
              {expandedChart === 'sla_donut' ? '● CHI TIẾT' : '99.4% SLA'}
            </span>
          </div>

          <div className="donut-compact-body" style={{ position: 'relative' }}>
            {hoveredSlaIdx !== null && slaMetrics[hoveredSlaIdx] && (
              <div className="chart-point-floating-hud">
                <span className="hud-pt-time" style={{ color: slaMetrics[hoveredSlaIdx].color }}>
                  [{slaMetrics[hoveredSlaIdx].label}]
                </span>
                <span className="hud-pt-primary">
                  Đạt: <strong>{slaMetrics[hoveredSlaIdx].val}</strong>
                </span>
              </div>
            )}

            <div
              className="donut-compact-svg-wrap"
              onMouseEnter={() => setHoveredSlaIdx(0)}
              onMouseLeave={() => setHoveredSlaIdx(null)}
            >
              <svg viewBox="0 0 120 120" className="donut-compact-svg" aria-label="Biểu đồ tròn 99.4%">
                <defs>
                  <linearGradient id="compactGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" />
                    <stop offset="100%" stopColor="#818cf8" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="46" className="donut-bg-ring" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  className="donut-fill-ring donut-fill-animated"
                  style={{
                    strokeDasharray: 289,
                    strokeDashoffset: isChartLoaded
                      ? hoveredSlaIdx !== null
                        ? 289 - (slaMetrics[hoveredSlaIdx].pct / 100) * 289
                        : 1.7
                      : 289,
                    strokeWidth: hoveredSlaIdx !== null ? 12 : undefined,
                    transition: 'stroke-dashoffset 0.55s cubic-bezier(0.16, 1, 0.3, 1), stroke-width 0.2s ease',
                  }}
                />
              </svg>
              <div
                className="donut-compact-text font-mono"
                style={{
                  pointerEvents: 'none',
                  color: hoveredSlaIdx !== null ? slaMetrics[hoveredSlaIdx].color : undefined,
                  opacity: isChartLoaded ? 1 : 0,
                  transform: isChartLoaded ? 'scale(1)' : 'scale(0.75)',
                  transformOrigin: 'center center',
                  transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                {hoveredSlaIdx !== null ? `${slaMetrics[hoveredSlaIdx].pct}%` : '99.4%'}
              </div>
            </div>

            <div className="donut-compact-stats">
              {slaMetrics.map((m, idx) => (
                <div
                  key={m.label}
                  className="donut-stat-item"
                  style={{
                    cursor: 'pointer',
                    opacity: isChartLoaded ? 1 : 0,
                    transform: isChartLoaded
                      ? hoveredSlaIdx === idx
                        ? 'translateX(3px)'
                        : 'translateX(0)'
                      : 'translateX(10px)',
                    background: hoveredSlaIdx === idx ? 'rgba(34, 211, 238, 0.08)' : undefined,
                    borderRadius: '6px',
                    padding: '2px 4px',
                    transition: 'all 0.25s ease',
                  }}
                  onMouseEnter={() => setHoveredSlaIdx(idx)}
                  onMouseLeave={() => setHoveredSlaIdx(null)}
                >
                  <span className={`stat-bullet ${m.bullet}`} />
                  <span className="stat-lbl" style={{ whiteSpace: 'nowrap' }}>{m.label}:</span>
                  <span className="stat-val font-mono" style={{ color: hoveredSlaIdx === idx ? m.color : undefined, whiteSpace: 'nowrap' }}>
                    {m.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {expandedChart === 'sla_donut' && (
            <div className="op-chart-inline-details" onClick={(e) => e.stopPropagation()}>
              <div className="op-inline-header">
                <span>🛡️ BẢNG KIỂM TOÁN CHI TIẾT CHỈ SỐ ĐÚNG GIỜ & SẴN SÀNG (SLA)</span>
                <button type="button" className="op-inline-close" onClick={() => setExpandedChart(null)}>
                  Thu gọn ▲
                </button>
              </div>
              <table className="ops-table compact-audit-table">
                <thead>
                  <tr>
                    <th>Chặng Kiểm Soát</th>
                    <th>Chỉ Số Đạt Được</th>
                    <th>Ngưỡng Cam Kết</th>
                    <th>Đánh Giá</th>
                  </tr>
                </thead>
                <tbody>
                  {slaMetrics.map((m) => (
                    <tr key={m.label}>
                      <td className="font-bold">{m.label}</td>
                      <td className="font-mono font-bold" style={{ color: m.color }}>{m.val}</td>
                      <td className="font-mono">{m.target}</td>
                      <td><span className="status-pill success">✓ Đạt chuẩn SLA</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Card 2: Dispute Handling Speed (Bars) */}
        <div
          className={`analytics-card card-tactile-lift ${expandedChart === 'dispute_bars' ? 'is-inline-expanded' : ''}`}
          style={{ position: 'relative', cursor: 'pointer' }}
          onClick={() => toggleChartExpand('dispute_bars')}
        >
          <div className="analytics-card-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="analytics-card-title">TỐC ĐỘ XỬ LÝ TRANH CHẤP</span>
                <HelpPopover
                  title="Phổ Thời Gian Xử Lý Khiếu Nại L1"
                  summary="Thống kê thời gian phản hồi và ra phán quyết sơ thẩm (L1) của Trọng tài khi hai đội khai báo kết quả lệch nhau."
                  bullets={[
                    'Rê chuột vào từng thanh thời gian để xem số vụ và tỷ lệ.',
                    'Bấm vào thẻ để xem bảng phân tích chi tiết theo từng ngưỡng.',
                  ]}
                />
              </div>
              <span className="analytics-card-sub">Phán quyết Maker-Checker L1</span>
            </div>
            <span className="chart-badge green font-mono">
              {expandedChart === 'dispute_bars' ? '● CHI TIẾT' : '2.8 Phút TB'}
            </span>
          </div>

          <div className="dispute-compact-bars" style={{ position: 'relative' }}>
            {hoveredDisputeBarIdx !== null && disputeSpeedBars[hoveredDisputeBarIdx] && (
              <div className="chart-point-floating-hud">
                <span className="hud-pt-time" style={{ color: disputeSpeedBars[hoveredDisputeBarIdx].hex }}>
                  [{disputeSpeedBars[hoveredDisputeBarIdx].label}]
                </span>
                <span className="hud-pt-primary">
                  <strong>{disputeSpeedBars[hoveredDisputeBarIdx].count} vụ ({disputeSpeedBars[hoveredDisputeBarIdx].pct}%)</strong>
                </span>
              </div>
            )}

            {disputeSpeedBars.map((bar, idx) => {
              const isHovered = hoveredDisputeBarIdx === idx;
              return (
                <div
                  key={bar.label}
                  className="compact-bar-row"
                  style={{
                    cursor: 'pointer',
                    transform: isHovered ? 'translateX(3px)' : 'none',
                    transition: 'transform 0.2s ease',
                  }}
                  onMouseEnter={() => setHoveredDisputeBarIdx(idx)}
                  onMouseLeave={() => setHoveredDisputeBarIdx(null)}
                >
                  <span className="compact-bar-lbl font-mono" style={{ color: isHovered ? '#f8fafc' : undefined, fontWeight: isHovered ? 700 : undefined }}>
                    {bar.label}
                  </span>
                  <div className="compact-bar-track">
                    <div
                      className={`compact-bar-fill ${bar.colorClass} bar-grow-animated`}
                      style={{
                        width: isChartLoaded ? `${bar.pct}%` : '0%',
                        boxShadow: isHovered ? `0 0 12px ${bar.hex}` : undefined,
                        transition: `width 0.9s cubic-bezier(0.16, 1, 0.3, 1) ${0.05 + idx * 0.1}s, box-shadow 0.2s ease`,
                        position: 'relative',
                      }}
                    >
                      <div className="chart-bar-glow-tip" />
                    </div>
                  </div>
                  <span className={`compact-bar-val font-mono ${bar.textClass}`}>{bar.valText}</span>
                </div>
              );
            })}
          </div>

          {expandedChart === 'dispute_bars' && (
            <div className="op-chart-inline-details" onClick={(e) => e.stopPropagation()}>
              <div className="op-inline-header">
                <span>⚖️ BẢNG PHÂN TÍCH TỐC ĐỘ PHÁN QUYẾT KHIẾU NẠI CẤP 1 (L1)</span>
                <button type="button" className="op-inline-close" onClick={() => setExpandedChart(null)}>
                  Thu gọn ▲
                </button>
              </div>
              <table className="ops-table compact-audit-table">
                <thead>
                  <tr>
                    <th>Khung Thời Gian</th>
                    <th>Số Vụ Xử Lý</th>
                    <th>Tỷ Trọng</th>
                    <th>Quy Trình Nghiệp Vụ</th>
                  </tr>
                </thead>
                <tbody>
                  {disputeSpeedBars.map((bar) => (
                    <tr key={bar.label}>
                      <td className="font-mono font-bold" style={{ color: bar.hex }}>{bar.label}</td>
                      <td className="font-mono">{bar.count} vụ</td>
                      <td className="font-mono font-bold">{bar.pct}%</td>
                      <td>{bar.slaNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Card 3: Weekly Shift Revenue & Matches (Spline Area) */}
        <div
          className={`analytics-card card-tactile-lift ${expandedChart === 'revenue_spline' ? 'is-inline-expanded' : ''}`}
          style={{ position: 'relative', cursor: 'pointer' }}
          onClick={() => toggleChartExpand('revenue_spline')}
        >
          <div className="analytics-card-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="analytics-card-title">XU HƯỚNG THÙ LAO 7 NGÀY</span>
                <HelpPopover
                  title="Biểu Đồ Tích Lũy Thù Lao Trọng Tài (7 Ngày)"
                  summary="Theo dõi thù lao hoa hồng (5% quỹ giải) và số trận đấu đã điều hành qua từng ngày trong tuần."
                  bullets={[
                    'Rê chuột vào từng điểm nút hoặc thứ trong tuần để xem thù lao & số trận.',
                    'Bấm vào thẻ để mở sổ đối soát thù lao 7 ngày chi tiết.',
                  ]}
                />
              </div>
              <span className="analytics-card-sub">Tích lũy phí hoa hồng 5%</span>
            </div>
            <span className="chart-badge gold font-mono">
              {expandedChart === 'revenue_spline' ? '● CHI TIẾT' : '345 V (+28%)'}
            </span>
          </div>

          <div className="compact-spline-body" style={{ position: 'relative' }}>
            {activeChartPoint !== null && earningsData[activeChartPoint] && (
              <div className="chart-point-floating-hud">
                <span className="hud-pt-time">[{earningsData[activeChartPoint].day}]</span>
                <span className="hud-pt-primary">
                  Thù lao: <strong>+{earningsData[activeChartPoint].amount} V</strong>
                </span>
                <span className="hud-pt-secondary">
                  <strong>{earningsData[activeChartPoint].matches} trận</strong>
                </span>
              </div>
            )}

            <svg viewBox="0 0 320 70" className="compact-spline-svg" preserveAspectRatio="none" style={{ overflow: 'visible' }}>
              <defs>
                <linearGradient id="compactRevGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00f2fe" stopOpacity="0.45" />
                  <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#0b1220" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="compactLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#00f2fe" />
                  <stop offset="60%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <path
                d="M 14 58 Q 45 52 63 47 T 112 53 T 161 37 T 210 25 T 259 16 T 306 9 L 306 65 L 14 65 Z"
                fill="url(#compactRevGrad)"
                style={{
                  opacity: isChartLoaded ? 1 : 0,
                  transition: 'opacity 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.2s',
                }}
              />
              <path
                d="M 14 58 Q 45 52 63 47 T 112 53 T 161 37 T 210 25 T 259 16 T 306 9"
                fill="none"
                stroke="url(#compactLineGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="400"
                strokeDashoffset={isChartLoaded ? 0 : 400}
                style={{
                  transition: 'stroke-dashoffset 1.3s cubic-bezier(0.16, 1, 0.3, 1)',
                  filter: 'drop-shadow(0 0 8px rgba(0, 242, 254, 0.6))',
                }}
              />
              {activeChartPoint !== null && earningsData[activeChartPoint] && (
                <line
                  x1={earningsData[activeChartPoint].x}
                  y1={4}
                  x2={earningsData[activeChartPoint].x}
                  y2={65}
                  stroke="rgba(0, 242, 254, 0.55)"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}
              {earningsData.map((pt, idx) => {
                const isHovered = activeChartPoint === idx;
                return (
                  <g key={pt.day}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 5 : 3.2}
                      fill={isHovered ? '#00f2fe' : '#060913'}
                      stroke={isHovered ? '#ffffff' : '#00f2fe'}
                      strokeWidth={isHovered ? 2.2 : 1.8}
                      style={{
                        opacity: isChartLoaded ? 1 : 0,
                        transition: 'all 0.2s ease',
                      }}
                    />
                    <rect
                      x={pt.x - 22}
                      y={0}
                      width={44}
                      height={70}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setActiveChartPoint(idx)}
                      onMouseLeave={() => setActiveChartPoint(null)}
                    />
                  </g>
                );
              })}
            </svg>

            <div className="compact-spline-labels font-mono">
              {earningsData.map((d, i) => (
                <div
                  key={i}
                  className={`spline-lbl-item ${activeChartPoint === i ? 'active' : ''}`}
                  onMouseEnter={() => setActiveChartPoint(i)}
                  onMouseLeave={() => setActiveChartPoint(null)}
                  style={{
                    opacity: isChartLoaded ? 1 : 0,
                    transform: isChartLoaded ? 'translateY(0)' : 'translateY(8px)',
                    transition: 'all 0.3s ease',
                    transitionDelay: `${i * 0.05}s`,
                    cursor: 'pointer',
                  }}
                >
                  <span className="s-day">{d.day}</span>
                  <span className="s-amt">{d.amount}V</span>
                </div>
              ))}
            </div>
          </div>

          {expandedChart === 'revenue_spline' && (
            <div className="op-chart-inline-details" onClick={(e) => e.stopPropagation()}>
              <div className="op-inline-header">
                <span>💎 SỔ ĐỐI SOÁT THÙ LAO HOA HỒNG TRỌNG TÀI 7 NGÀY GẦN NHẤT</span>
                <button type="button" className="op-inline-close" onClick={() => setExpandedChart(null)}>
                  Thu gọn ▲
                </button>
              </div>
              <table className="ops-table compact-audit-table">
                <thead>
                  <tr>
                    <th>Ngày Trực</th>
                    <th>Số Trận Điều Hành</th>
                    <th>Thù Lao Hoa Hồng (5%)</th>
                    <th>Trạng Thái Giải Ngân</th>
                  </tr>
                </thead>
                <tbody>
                  {earningsData.map((d) => (
                    <tr key={d.day}>
                      <td className="font-mono font-bold text-cyan">{d.day}</td>
                      <td className="font-mono">{d.matches} trận</td>
                      <td className="font-mono font-bold text-gold">+{d.amount} V</td>
                      <td>
                        <span className="status-pill success">
                          {d.day === 'CN' || d.day === 'T7' ? '⏳ Tạm giữ Escrow' : '✓ Đã về Ví V'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Main Grid: Attention Queue (Left 60%) + Today's Tournaments (Right 40%) */}
      <div className="dashboard-grid" style={{ marginTop: '24px' }}>
        {/* Left Column: Attention Queue (OP-008 / OP-009) */}
        <section className="panel-box scroll-reveal">
          <div className="panel-header">
            <div className="panel-title-wrap">
              <span className="panel-icon pulse-urgent-red">⚠️</span>
              <h2>HÀNG ĐỢI CHÚ Ý KHẨN CẤP (ATTENTION QUEUE)</h2>
            </div>
            <span className="badge-count pulse-urgent-red">2 YÊU CẦU ĐANG CHỜ</span>
          </div>

          <div className="attention-list">
            {/* Attention Item 1: Disputed Match Result */}
            <article className="attention-item danger pulse-urgent-red scroll-reveal">
              <div className="attention-top">
                <span className="severity-pill critical">CRITICAL • TRANH CHẤP TỈ SỐ (L1)</span>
                <span className="item-time font-mono">5 phút trước</span>
              </div>
              <h3 className="attention-heading">
                Trận Tứ kết 01: SFA vs VGY khai báo kết quả bất đồng
              </h3>
              <p className="attention-desc">
                Saigon Flash Academy khai thắng <strong>2 - 1</strong> (có ảnh Game 3), V Gaming Youth khai thắng <strong>1 - 2</strong>. Trận đấu rơi vào trạng thái <code>DISPUTED</code>. Cần Operator đối soát bằng chứng hình ảnh OCR và ban hành phán quyết thẩm quyền L1.
              </p>
              <div className="attention-actions">
                <LoadingButton
                  variant="danger"
                  onClick={onOpenOperations}
                >
                  ⚖️ XỬ LÝ KHIẾU NẠI L1 NGAY →
                </LoadingButton>
                <button
                  type="button"
                  className="btn-action secondary"
                  onClick={onOpenOperations}
                >
                  🔍 Soi ảnh bằng chứng
                </button>
              </div>
            </article>

            {/* Attention Item 2: Lobby Pending */}
            <article className="attention-item warning scroll-reveal">
              <div className="attention-top">
                <span className="severity-pill warning">CẦN XỬ LÝ • CẤP PHÒNG LOBBY</span>
                <span className="item-time font-mono">15 phút trước</span>
              </div>
              <h3 className="attention-heading">
                Trận Bán kết 02: Cần cấp Room ID & Password phòng Operator-hosted
              </h3>
              <p className="attention-desc">
                Trận Bán kết 02 chuẩn bị bắt đầu lúc 20:15. Theo điều lệ v2.2, Operator trực tiếp tạo phòng và phát tán bảo mật credential tới 10 tuyển thủ trong trận đấu.
              </p>
              <div className="attention-actions">
                <LoadingButton
                  variant="primary"
                  onClick={onOpenOperations}
                >
                  📡 CẤP MẬT KHẨU PHÒNG THI ĐẤU →
                </LoadingButton>
              </div>
            </article>

            {/* Mini Live Matrix Tracker inside Overview */}
            <div className="mini-matrix-box scroll-reveal">
              <div className="mini-matrix-header">
                <h4>THEO DÕI NHANH TIẾN ĐỘ 4 TRẬN TỨ KẾT (QF MATRIX)</h4>
                <button
                  type="button"
                  className="link-cyan text-xs font-bold"
                  onClick={onOpenOperations}
                >
                  Xem toàn bộ 8 trận →
                </button>
              </div>
              <div className="mini-matrix-grid">
                <div className="mini-card disputed pulse-urgent-red" onClick={onOpenOperations}>
                  <div className="mini-tag alert">DISPUTED</div>
                  <div className="mini-teams">SFA vs VGY</div>
                  <div className="mini-score text-alert font-mono">2-1 vs 1-2</div>
                </div>

                <div className="mini-card final" onClick={onOpenOperations}>
                  <div className="mini-tag green">FINAL</div>
                  <div className="mini-teams">DSC vs BTM</div>
                  <div className="mini-score text-gold font-mono">2 - 0</div>
                </div>

                <div className="mini-card live pulse-live-cyan" onClick={onOpenOperations}>
                  <div className="mini-tag live">PLAYING</div>
                  <div className="mini-teams">TDT vs VGM</div>
                  <div className="mini-score text-cyan font-mono">1 - 1 (Game 3)</div>
                </div>

                <div className="mini-card ready" onClick={onOpenOperations}>
                  <div className="mini-tag">READY</div>
                  <div className="mini-teams">BOX vs HEV</div>
                  <div className="mini-score text-muted font-mono">0 - 0 (T-10m)</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Today's Tournaments & Quick Actions */}
        <div className="side-column">
          {/* Active Tournament Card */}
          <section className="panel-box highlight pulse-live-cyan scroll-reveal">
            <div className="panel-header">
              <div className="panel-title-wrap">
                <span className="panel-icon">🎮</span>
                <h2>CA TRỰC ĐANG CHẠY</h2>
              </div>
              <span className="badge-pulse live">LIVE NOW</span>
            </div>

            <div className="active-tour-card">
              <div className="tour-badge-row">
                <span className="game-badge">LIÊN QUÂN MOBILE 5V5</span>
                <span className="tour-code font-mono">#INST-LQ-101</span>
              </div>
              <h3 className="tour-name">LIÊN QUÂN CỘNG ĐỒNG - MÙA 1</h3>
              <div className="tour-meta-grid">
                <div>
                  <span className="meta-lbl">Quy mô</span>
                  <strong className="meta-val">16 Đội (80 Tuyển thủ)</strong>
                </div>
                <div>
                  <span className="meta-lbl">Vòng đấu</span>
                  <strong className="meta-val text-cyan">Tứ Kết (QF BO3)</strong>
                </div>
                <div>
                  <span className="meta-lbl">Check-in</span>
                  <strong className="meta-val text-green font-mono">16/16 Đủ quân</strong>
                </div>
                <div>
                  <span className="meta-lbl">Thù lao Operator</span>
                  <strong className="meta-val text-gold font-mono">40 V (5%)</strong>
                </div>
              </div>

              <div className="tour-progress-bar">
                <div className="bar-fill" style={{ width: '66%' }} />
              </div>
              <div className="progress-lbl font-mono">
                Đã hoàn thành 10/15 trận đấu (Tiến độ: 66%)
              </div>

              <LoadingButton
                variant="primary"
                className="btn-large-primary"
                onClick={onOpenOperations}
              >
                ⚔️ VÀO PHÒNG ĐIỀU HÀNH GIẢI ĐẤU ➔
              </LoadingButton>
            </div>
          </section>

          {/* Opportunities / Next assignments */}
          <section className="panel-box scroll-reveal">
            <div className="panel-header">
              <div className="panel-title-wrap">
                <span className="panel-icon">⚡</span>
                <h2>CƠ HỘI NHẬN CA MỚI (OPPORTUNITIES)</h2>
              </div>
            </div>

            <div className="opportunity-list">
              <div className="opp-item scroll-reveal">
                <div>
                  <div className="opp-title">Free Fire Sinh Tồn Ao Làng S1</div>
                  <div className="opp-time font-mono">
                    Ngày mai 20:00 • 12 Squads BR • Thù lao: <strong className="text-gold">30 V</strong>
                  </div>
                </div>
                {claimedOpps['opp-1'] ? (
                  <span className="status-pill success font-mono">ĐÃ NHẬN</span>
                ) : (
                  <LoadingButton
                    variant="primary"
                    isLoading={claimingId === 'opp-1'}
                    loadingText="Đang nhận..."
                    className="btn-sm-cyan"
                    onClick={() => handleClaimOpp('opp-1', 'Free Fire Sinh Tồn Ao Làng S1')}
                  >
                    NHẬN CA
                  </LoadingButton>
                )}
              </div>

              <div className="opp-item scroll-reveal">
                <div>
                  <div className="opp-title">Liên Quân Solo 1v1 Đại Chiến S2</div>
                  <div className="opp-time font-mono">
                    Thứ 7 15:00 • 16 Players • Thù lao: <strong className="text-gold">25 V</strong>
                  </div>
                </div>
                {claimedOpps['opp-2'] ? (
                  <span className="status-pill success font-mono">ĐÃ NHẬN</span>
                ) : (
                  <LoadingButton
                    variant="primary"
                    isLoading={claimingId === 'opp-2'}
                    loadingText="Đang nhận..."
                    className="btn-sm-cyan"
                    onClick={() => handleClaimOpp('opp-2', 'Liên Quân Solo 1v1 Đại Chiến S2')}
                  >
                    NHẬN CA
                  </LoadingButton>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
