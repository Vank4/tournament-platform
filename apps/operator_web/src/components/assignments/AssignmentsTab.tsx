'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { HelpPopover } from '../common/HelpPopover';
import { AssignmentsSkeleton } from '../common/OperatorSkeletons';
import { operatorApi, fetchOperatorDbSync, postOperatorDbSync } from '../../lib/api-client';

interface AssignmentsTabProps {
  onOpenShift?: () => void;
}

interface ShiftItem {
  id: string;
  code: string;
  tourName: string;
  format: string;
  scheduleTime: string;
  cancelDeadline: string;
  fee: number;
  status: 'LIVE' | 'CONFIRMED' | 'COMPLETED' | 'SWAP_REQUESTED';
  isLocked: boolean;
}

interface OpportunityItem {
  id: string;
  code: string;
  tourName: string;
  format: string;
  scheduleTime: string;
  fee: number;
  qualRequired: string;
  spotsLeft: number;
}

export function AssignmentsTab({ onOpenShift }: AssignmentsTabProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'UPCOMING' | 'HISTORY'>('ALL');
  const [selectedShiftForCancel, setSelectedShiftForCancel] = useState<ShiftItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);

  // Claim Shift Modal State (OP-004)
  const [selectedOppForClaim, setSelectedOppForClaim] = useState<OpportunityItem | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimCommitmentChecked, setClaimCommitmentChecked] = useState(false);
  const [claimTimerSeconds, setClaimTimerSeconds] = useState(120);
  const [isMounted, setIsMounted] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Load operator qualifications, open shifts, and assignments from Backend API & PostgreSQL
  useEffect(() => {
    async function loadRealAssignmentsData() {
      try {
        const [shiftsRes, assignmentsRes, dbSyncRes] = await Promise.allSettled([
          operatorApi.GET('/operator/open-shifts'),
          operatorApi.GET('/operator/me/assignments'),
          fetchOperatorDbSync('assignments'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.assignments
        ) {
          const asnData = dbSyncRes.value.data.assignments;
          if (Array.isArray(asnData.opportunities) && asnData.opportunities.length > 0) {
            const mappedOpps: OpportunityItem[] = asnData.opportunities.map((s: any, idx: number) => {
              const gameName = s.gameName || 'Liên Quân Mobile';
              const isFF = gameName.toUpperCase().includes('FREE');
              return {
                id: String(s.id || `opp-${idx}`),
                code: `#OPP-2026-${String(s.id).slice(0, 3).toUpperCase()}`,
                tourName: s.tourName || 'Giải Đấu Mở Rộng',
                format: isFF ? 'Free Fire • 12 Squads BR' : `${gameName} • ${s.capacity || 16} Đội (5v5)`,
                scheduleTime: s.scheduledStartAt ? new Date(s.scheduledStartAt).toLocaleString('vi-VN') : 'Hôm nay 20:00',
                fee: isFF ? 30 : 40,
                qualRequired: isFF ? 'Free Fire Battle Royale Squad' : `${gameName} 5v5`,
                spotsLeft: 1,
              };
            });
            setOpportunities(mappedOpps);
          }

          if (Array.isArray(asnData.shifts) && asnData.shifts.length > 0) {
            const stateMap: Record<string, ShiftItem['status']> = {
              ACTIVE: 'LIVE',
              OFFERED: 'CONFIRMED',
              CONFIRMED: 'CONFIRMED',
              CHECKED_IN: 'LIVE',
              COMPLETED: 'COMPLETED',
              SWAP_REQUESTED: 'SWAP_REQUESTED',
            };
            const mappedShifts: ShiftItem[] = asnData.shifts.map((a: any) => {
              const status = stateMap[String(a.state).toUpperCase()] || 'CONFIRMED';
              return {
                id: String(a.id),
                code: `#ASN-2026-${String(a.id).slice(0, 3).toUpperCase()}`,
                tourName: a.tourName || `Giải đấu Phân công [${String(a.instanceId).slice(0, 6)}]`,
                format: `${a.gameName || 'Liên Quân'} • ${a.capacity || 16} Đội (5v5)`,
                scheduleTime: a.busyStart ? new Date(a.busyStart).toLocaleString('vi-VN') : 'Hôm nay 19:00',
                cancelDeadline: status === 'LIVE' ? 'Đã qua mốc T-8h • Khóa T-3h' : 'Trước mốc T-8h (Hủy tự do)',
                fee: 40,
                status,
                isLocked: status === 'LIVE',
              };
            });
            setShifts(mappedShifts);
          }
        }

        if (shiftsRes.status === 'fulfilled' && shiftsRes.value.data?.data) {
          const rawItems = (shiftsRes.value.data.data as any).items;
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            const mappedOpps: OpportunityItem[] = rawItems.map((s: any, idx: number) => {
              const gameName = s.name || 'Giải Đấu Mở Rộng';
              const isFF = gameName.toUpperCase().includes('FREE');
              return {
                id: s.id || `opp-${idx}`,
                code: `#OPP-2026-${String(s.id).slice(0, 3)}`,
                tourName: gameName,
                format: isFF ? 'Free Fire • 12 Squads BR' : 'Liên Quân • 16 Đội (5v5)',
                scheduleTime: s.slotTime ? new Date(s.slotTime).toLocaleString('vi-VN') : 'Hôm nay 20:00',
                fee: isFF ? 30 : 40,
                qualRequired: isFF ? 'Free Fire Battle Royale Squad' : 'Liên Quân Mobile 5v5',
                spotsLeft: 1,
              };
            });
            setOpportunities(mappedOpps);
          }
        }

        if (assignmentsRes.status === 'fulfilled' && assignmentsRes.value.data?.data) {
          const rawItems = (assignmentsRes.value.data.data as any).items;
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            const mappedShifts: ShiftItem[] = rawItems.map((a: any) => {
              const stateMap: Record<string, ShiftItem['status']> = {
                ACTIVE: 'LIVE',
                OFFERED: 'CONFIRMED',
                CONFIRMED: 'CONFIRMED',
                CHECKED_IN: 'LIVE',
                COMPLETED: 'COMPLETED',
                SWAP_REQUESTED: 'SWAP_REQUESTED',
              };
              const status = stateMap[a.state] || 'CONFIRMED';
              return {
                id: a.id,
                code: `#ASN-2026-${String(a.id).slice(0, 3)}`,
                tourName: `Giải đấu Phân công [${String(a.instanceId).slice(0, 8)}]`,
                format: 'Esports Chuẩn Hóa • 16 Đội',
                scheduleTime: a.busyStart ? new Date(a.busyStart).toLocaleString('vi-VN') : 'Hôm nay 19:00',
                cancelDeadline: 'Mốc T-8h • Khóa T-3h',
                fee: 40,
                status,
                isLocked: status === 'LIVE',
              };
            });
            setShifts(mappedShifts);
          }
        }
      } catch {
        // Fallback demo state preserved for offline resilience
      }
    }
    loadRealAssignmentsData();
  }, []);

  // Reservation countdown timer for holding claimed slot
  useEffect(() => {
    if (!selectedOppForClaim) return;
    setClaimTimerSeconds(120);
    const interval = setInterval(() => {
      setClaimTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [selectedOppForClaim]);

  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([
    {
      id: 'opp-101',
      code: '#OPP-2026-105',
      tourName: 'Free Fire Sinh Tồn Ao Làng S1 (Bảng B)',
      format: 'Free Fire • 12 Squads BR',
      scheduleTime: 'Chủ Nhật 20:00',
      fee: 35,
      qualRequired: 'Free Fire Battle Royale Squad',
      spotsLeft: 1,
    },
    {
      id: 'opp-102',
      code: '#OPP-2026-106',
      tourName: 'Liên Quân Đấu Trường Danh Vọng S2',
      format: 'Liên Quân • 16 Đội (5v5 BO3)',
      scheduleTime: 'Thứ 7 14:00',
      fee: 40,
      qualRequired: 'Liên Quân Mobile 5v5 Cấp Cao',
      spotsLeft: 2,
    },
  ]);

  const [shifts, setShifts] = useState<ShiftItem[]>([
    {
      id: '1',
      code: '#ASN-2026-101',
      tourName: 'Liên Quân Cộng Đồng - Mùa 1 (Inst #1)',
      format: 'Liên Quân • 16 Đội (5v5)',
      scheduleTime: 'Hôm nay 19:00',
      cancelDeadline: 'Đã qua mốc T-8h (11:00) • Khóa T-3h',
      fee: 40,
      status: 'LIVE',
      isLocked: true,
    },
    {
      id: '2',
      code: '#ASN-2026-102',
      tourName: 'Free Fire Sinh Tồn Ao Làng S1',
      format: 'Free Fire • 12 Squads BR',
      scheduleTime: 'Ngày mai 20:00',
      cancelDeadline: 'Ngày mai 12:00 (còn 16 giờ để hủy tự do)',
      fee: 30,
      status: 'CONFIRMED',
      isLocked: false,
    },
    {
      id: '3',
      code: '#ASN-2026-098',
      tourName: 'Liên Quân Cuối Tuần Tuần 1',
      format: 'Liên Quân • 16 Đội (5v5)',
      scheduleTime: '10/10/2026 19:00',
      cancelDeadline: 'Đã hoàn tất',
      fee: 40,
      status: 'COMPLETED',
      isLocked: true,
    },
    {
      id: '4',
      code: '#ASN-2026-095',
      tourName: 'Free Fire Tử Chiến Mùa 1',
      format: 'Free Fire • Clash Squad 16 Đội',
      scheduleTime: '08/10/2026 20:00',
      cancelDeadline: 'Đã hoàn tất',
      fee: 40,
      status: 'COMPLETED',
      isLocked: true,
    },
  ]);

  const handleConfirmCancel = async () => {
    if (!selectedShiftForCancel) return;
    setIsCancelling(true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    setShifts((prev) =>
      prev.filter((s) => s.id !== selectedShiftForCancel.id)
    );
    setIsCancelling(false);
    showToast({
      type: 'info',
      title: 'Đã hủy ca trực tự nguyện',
      message: `Đã hủy ca ${selectedShiftForCancel.code} trước T-8h. Điểm tin cậy không bị ảnh hưởng.`,
    });
    setSelectedShiftForCancel(null);
    setCancelReason('');
  };

  const handleRequestSwap = async () => {
    setIsSwapping(true);
    await new Promise((resolve) => setTimeout(resolve, 850));
    setIsSwapping(false);
    showToast({
      type: 'warning',
      title: 'Đã phát tán yêu cầu đổi ca',
      message: 'Hệ thống đã gửi thông báo tới 12 Operator dự phòng có cùng chứng chỉ thi đấu.',
    });
    setSwapModalOpen(false);
  };

  const handleConfirmClaim = async () => {
    if (!selectedOppForClaim) return;
    setIsClaiming(true);
    let apiFeedback = '';
    try {
      const res = await operatorApi.GET('/operator/me/profile');
      if (res.data?.data) {
        apiFeedback = ' [Xác thực hồ sơ thành công]';
      }
    } catch {
      // Offline fallback
    }
    await new Promise((resolve) => setTimeout(resolve, 600));

    const newShift: ShiftItem = {
      id: `claimed-${Date.now()}`,
      code: selectedOppForClaim.code.replace('OPP', 'ASN'),
      tourName: selectedOppForClaim.tourName,
      format: selectedOppForClaim.format,
      scheduleTime: selectedOppForClaim.scheduleTime,
      cancelDeadline: `${selectedOppForClaim.scheduleTime} (T-8h hủy tự do)`,
      fee: selectedOppForClaim.fee,
      status: 'CONFIRMED',
      isLocked: false,
    };

    setShifts((prev) => [newShift, ...prev]);
    setOpportunities((prev) => prev.filter((o) => o.id !== selectedOppForClaim.id));
    setIsClaiming(false);
    showToast({
      type: 'success',
      title: 'Đã nhận ca trực thành công!',
      message: `Đã phân công ${newShift.code} vào lịch trình của bạn. Thù lao dự kiến: +${newShift.fee} V.`,
    });
    setSelectedOppForClaim(null);
    setClaimCommitmentChecked(false);
  };

  const filteredShifts = shifts.filter((s) => {
    if (filter === 'ACTIVE') return s.status === 'LIVE';
    if (filter === 'UPCOMING') return s.status === 'CONFIRMED' || s.status === 'SWAP_REQUESTED';
    if (filter === 'HISTORY') return s.status === 'COMPLETED';
    return true;
  });

  if (isLoading) {
    return <AssignmentsSkeleton />;
  }


  return (
    <div className="tab-pane tab-content-enter">
      {/* Overview Stat Row */}
      <div className="metrics-row scroll-reveal">
        <div className="metric-card scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">CA TRỰC TRONG TUẦN</span>
            <span className="metric-tag live pulse-live-cyan">TUẦN NÀY</span>
          </div>
          <div className="metric-value font-mono">04 <span className="metric-sub">Ca</span></div>
          <div className="metric-footer">2 Đã hoàn tất • 1 Đang chạy • 1 Sắp tới</div>
        </div>

        <div className="metric-card scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">TỔNG HOA HỒNG TÍCH LŨY</span>
            <span className="metric-tag gold">VÍ V</span>
          </div>
          <div className="metric-value text-gold font-mono">150 V</div>
          <div className="metric-footer">80 V Đã chuyển • 70 V Đang tạm giữ</div>
        </div>

        <div className="metric-card scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">QUY TẮC HỦY CA (INVARIANT)</span>
            <span className="metric-tag success">ĐỘ TIN CẬY 99.4%</span>
          </div>
          <div className="metric-value text-cyan font-mono">T - 8 Giờ</div>
          <div className="metric-footer">Hủy trước T-8h: 0 phạt • Sau T-8h: Hạ bậc 5%</div>
        </div>

        <div className="metric-card scroll-reveal">
          <div className="metric-header">
            <span className="metric-title">MẠNG LƯỚI ĐỔI CA (SWAP POOL)</span>
            <span className="metric-tag cyan">SẴN SÀNG</span>
          </div>
          <div className="metric-value font-mono">12 <span className="metric-sub">Operator</span></div>
          <div className="metric-footer">Có cùng chứng chỉ Liên Quân & Free Fire</div>
        </div>
      </div>

      {/* Main Table Panel — Hướng dẫn Quy trình khóa ca T-8h / T-3h / T-15m gom gọn vào icon "?" */}
      <div className="ops-panel scroll-reveal">
        <div className="ops-panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h2>DANH SÁCH CA TRỰC ĐƯỢC PHÂN CÔNG</h2>
            <HelpPopover
              title="Quy Trình Khóa Ca & Kỷ Luật Vận Hành"
              summary="Quản lý các ca điều hành giải đấu, kiểm soát hạn chót hủy ca và ủy quyền đổi ca theo chuẩn Invariant v2.2."
              bullets={[
                'Mốc T-8h (Hủy tự do): Hủy trước T-8h không bị phạt, Reliability giữ nguyên 100%.',
                'Mốc T-3h (Khóa ca trực): Sau T-8h không thể tự hủy, bắt buộc ủy quyền Đổi Ca (Swap).',
                'Mốc T-15m (Điểm danh Lobby): Operator mở phòng, phát tán Room ID & Mật khẩu bảo mật.',
                'Mốc T-0h (Khởi tranh & Nghiệm thu): Giám sát trận đấu và giải phóng thù lao về ví.',
              ]}
            />
          </div>

          <div className="filter-button-group">
            <button
              type="button"
              className={`filter-btn ${filter === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilter('ALL')}
            >
              TẤT CẢ ({shifts.length})
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === 'ACTIVE' ? 'active' : ''}`}
              onClick={() => setFilter('ACTIVE')}
            >
              ĐANG TRỰC (1)
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === 'UPCOMING' ? 'active' : ''}`}
              onClick={() => setFilter('UPCOMING')}
            >
              SẮP TỚI (1)
            </button>
            <button
              type="button"
              className={`filter-btn ${filter === 'HISTORY' ? 'active' : ''}`}
              onClick={() => setFilter('HISTORY')}
            >
              LỊCH SỬ (2)
            </button>
          </div>
        </div>

        <div className="table-responsive">
          <table className="ops-table">
            <thead>
              <tr>
                <th style={{ whiteSpace: 'nowrap' }}>MÃ CA TRỰC</th>
                <th style={{ whiteSpace: 'nowrap' }}>TÊN GIẢI ĐẤU & THỂ THỨC</th>
                <th style={{ whiteSpace: 'nowrap' }}>THỜI GIAN KHỞI TRANH</th>
                <th style={{ whiteSpace: 'nowrap' }}>HẠN HỦY CA (T-8H)</th>
                <th style={{ whiteSpace: 'nowrap' }}>HOA HỒNG</th>
                <th style={{ whiteSpace: 'nowrap' }}>TRẠNG THÁI</th>
                <th className="text-right" style={{ whiteSpace: 'nowrap' }}>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {filteredShifts.map((shift) => {
                const isLive = shift.status === 'LIVE';
                const isConfirmed = shift.status === 'CONFIRMED';
                const isCompleted = shift.status === 'COMPLETED';

                return (
                  <tr key={shift.id} className={isLive ? 'row-highlight pulse-live-cyan' : ''}>
                    <td className="font-mono text-cyan font-bold" style={{ whiteSpace: 'nowrap' }}>{shift.code}</td>
                    <td>
                      <div className="font-bold" style={{ whiteSpace: 'nowrap' }}>{shift.tourName}</div>
                      <div className="text-xs text-muted" style={{ whiteSpace: 'nowrap' }}>{shift.format}</div>
                    </td>
                    <td className="font-mono" style={{ whiteSpace: 'nowrap' }}>{shift.scheduleTime}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`text-xs ${shift.isLocked ? 'text-alert' : 'text-green'}`} style={{ whiteSpace: 'nowrap' }}>
                        {shift.cancelDeadline}
                      </span>
                    </td>
                    <td className="font-mono text-gold font-bold" style={{ whiteSpace: 'nowrap' }}>+{shift.fee} V</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span
                        className={`status-pill ${
                          isLive
                            ? 'live pulse-live-cyan'
                            : isConfirmed
                            ? 'cyan'
                            : isCompleted
                            ? 'gold'
                            : 'alert'
                        }`}
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {shift.status}
                      </span>
                    </td>
                    <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                      {isLive && (
                        <button
                          type="button"
                          className="btn-table primary btn-cyber-glow"
                          style={{ whiteSpace: 'nowrap' }}
                          onClick={onOpenShift}
                        >
                          ⚔️ VÀO ĐIỀU HÀNH
                        </button>
                      )}

                      {isConfirmed && (
                        <div className="btn-group-right" style={{ display: 'inline-flex', gap: '6px', flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn-table danger"
                            style={{ whiteSpace: 'nowrap' }}
                            onClick={() => setSelectedShiftForCancel(shift)}
                          >
                            HỦY CA (T-8H)
                          </button>
                          <button
                            type="button"
                            className="btn-table secondary"
                            style={{ whiteSpace: 'nowrap' }}
                            onClick={() => setSwapModalOpen(true)}
                          >
                            ĐỔI CA
                          </button>
                        </div>
                      )}

                      {isCompleted && (
                        <span className="text-xs text-muted font-mono font-bold" style={{ whiteSpace: 'nowrap' }}>
                          ✓ ĐÃ NGHIỆM THU
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Opportunity Pool inside Assignments Tab */}
        <div className="opportunity-section scroll-reveal">
          <div className="section-hud-header" style={{ marginBottom: '16px' }}>
            <div className="hud-title-wrap">
              <div className="hud-icon-badge cyan">⚡</div>
              <div>
                <span className="hud-kicker">REAL-TIME DISPATCH • T-8H LIQUIDITY</span>
                <h3 className="hud-title">CƠ HỘI NHẬN CA TRỰC ĐANG MỞ</h3>
              </div>
            </div>
            <span className="hud-ready-badge">
              <span className="live-dot-pulse" />
              {opportunities.length} CA ĐANG MỞ
            </span>
          </div>

          <div className="opportunity-grid">
            {opportunities.map((opp) => (
              <div key={opp.id} className="opportunity-card card-tactile-lift laser-scan-border">
                <div>
                  <div className="opportunity-card-header">
                    <span className="status-pill gold font-mono">+{opp.fee} V</span>
                    <span className="text-xs font-mono text-muted">{opp.code}</span>
                  </div>
                  <div className="opportunity-title">{opp.tourName}</div>
                  <div className="opportunity-meta">
                    <div>🎮 {opp.format}</div>
                    <div className="font-mono text-cyan" style={{ marginTop: '2px' }}>⏰ Khởi tranh: {opp.scheduleTime}</div>
                    <div style={{ marginTop: '4px' }}>
                      <span className="tag-qual active" style={{ fontSize: '10px' }}>
                        ✓ Yêu cầu: {opp.qualRequired}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="opportunity-footer">
                  <span className="text-xs text-muted font-mono">Còn {opp.spotsLeft} slot</span>
                  <button
                    type="button"
                    className="btn-table primary btn-cyber-glow"
                    onClick={() => {
                      setSelectedOppForClaim(opp);
                      setClaimCommitmentChecked(false);
                    }}
                  >
                    ⚡ NHẬN CA TRỰC
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal: Nhận ca trực mới (Claim Shift Modal - OP-004) — Render qua Portal cố định giữa màn hình */}
      {isMounted &&
        selectedOppForClaim &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedOppForClaim(null);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>XÁC NHẬN NHẬN CA TRỰC ({selectedOppForClaim.code})</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedOppForClaim(null)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <div className="alert-box-info mb-3">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <strong>THÔNG TIN CA ĐIỀU HÀNH:</strong>
                    <span className="status-pill cyan font-mono">
                      ⏱️ KHÓA GIỮ CHỖ: {Math.floor(claimTimerSeconds / 60)}:{(claimTimerSeconds % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 'bold' }}>{selectedOppForClaim.tourName}</div>
                  <div style={{ fontSize: '12px', marginTop: '4px' }}>
                    Thể thức: <strong>{selectedOppForClaim.format}</strong> • Khởi tranh: <strong className="text-cyan font-mono">{selectedOppForClaim.scheduleTime}</strong>
                  </div>
                  <div style={{ fontSize: '12px', marginTop: '4px' }}>
                    Thù lao dự kiến: <strong className="text-gold font-mono">+{selectedOppForClaim.fee} V</strong> (Ghi nhận vào ví ngay khi hoàn tất nghiệm thu L1).
                  </div>
                </div>

                <div className="alert-box-warning mb-3">
                  <strong>CAM KẾT KỶ LUẬT VẬN HÀNH (INVARIANT):</strong>
                  <p style={{ marginTop: '4px' }}>
                    Sau khi nhận ca, bạn có quyền hủy tự do trước mốc <strong>T-8 Giờ</strong>. Hủy sau T-8h sẽ bị trừ 5% điểm Reliability và chuyển quyền sang Operator dự phòng.
                  </p>
                </div>

                <div style={{ marginTop: '16px', background: 'var(--bg-canvas)', padding: '12px', borderRadius: '8px', border: '1px solid var(--stroke-subtle)' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={claimCommitmentChecked}
                      onChange={(e) => setClaimCommitmentChecked(e.target.checked)}
                      style={{ marginTop: '3px' }}
                    />
                    <span style={{ fontSize: '12px', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                      Tôi xác nhận có mặt tại Lobby trước <strong>15 phút</strong>, sở hữu chứng chỉ <strong>{selectedOppForClaim.qualRequired}</strong> và cam kết thực hiện đúng quy trình phân xử tranh chấp L1.
                    </span>
                  </label>
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-action secondary"
                    onClick={() => setSelectedOppForClaim(null)}
                  >
                    HỦY BỎ
                  </button>
                  <LoadingButton
                    variant="primary"
                    isLoading={isClaiming}
                    disabled={!claimCommitmentChecked}
                    loadingText="Đang xác thực và ghi nhận ca..."
                    onClick={handleConfirmClaim}
                  >
                    XÁC NHẬN NHẬN CA TRỰC (+{selectedOppForClaim.fee} V)
                  </LoadingButton>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Hủy ca trực — Render qua Portal cố định giữa màn hình */}
      {isMounted &&
        selectedShiftForCancel &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedShiftForCancel(null);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>XÁC NHẬN HỦY CA TRỰC {selectedShiftForCancel.code}</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedShiftForCancel(null)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <div className="alert-box-warning mb-3">
                  <strong>INVARIANT VẬN HÀNH v2.2:</strong>
                  <p>
                    Bạn đang hủy ca trực trước mốc T-8h ({selectedShiftForCancel.cancelDeadline}). Yêu cầu này được chấp nhận mà không ảnh hưởng tới Điểm Tin Cậy (Reliability Score). Hệ thống sẽ tự động đưa ca này vào Hàng Đợi Cơ Hội (Opportunity Pool) cho các Operator khác.
                  </p>
                </div>

                <div className="form-group">
                  <label htmlFor="cancelReasonInput">LÝ DO HỦY CA (BẮT BUỘC):</label>
                  <textarea
                    id="cancelReasonInput"
                    className="ops-textarea"
                    rows={3}
                    placeholder="Nhập lý do cá nhân hoặc sự cố kỹ thuật..."
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-action secondary"
                    onClick={() => setSelectedShiftForCancel(null)}
                  >
                    ĐÓNG
                  </button>
                  <LoadingButton
                    variant="danger"
                    isLoading={isCancelling}
                    loadingText="Đang xử lý hủy ca..."
                    disabled={!cancelReason.trim()}
                    onClick={handleConfirmCancel}
                  >
                    XÁC NHẬN HỦY CA
                  </LoadingButton>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Đổi ca trực — Render qua Portal cố định giữa màn hình */}
      {isMounted &&
        swapModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSwapModalOpen(false);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>ỦY QUYỀN & ĐỔI CA TRỰC (SWAP DELEGATION)</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSwapModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p className="text-muted mb-3">
                  Yêu cầu đổi ca sẽ được thông báo ngay lập tức tới 12 Operator dự phòng rảnh lịch có cùng chứng chỉ phù hợp. Khi có đồng nghiệp chấp thuận, quyền điều hành giải đấu sẽ được chuyển giao an toàn kèm Audit Log.
                </p>

                <div className="form-group">
                  <label htmlFor="swapNoteInput">GHI CHÚ BÀN GIAO CHO OPERATOR TIẾP QUẢN:</label>
                  <textarea
                    id="swapNoteInput"
                    className="ops-textarea"
                    rows={3}
                    defaultValue="Ca trực Free Fire Squad BR ngày mai 20:00. Đã chuẩn bị sẵn thể thức và bảng điểm OCR. Cần đồng nghiệp hỗ trợ do bận việc đột xuất."
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-action secondary"
                    onClick={() => setSwapModalOpen(false)}
                  >
                    HỦY BỎ
                  </button>
                  <LoadingButton
                    variant="primary"
                    isLoading={isSwapping}
                    loadingText="Đang phát tán yêu cầu..."
                    onClick={handleRequestSwap}
                  >
                    PHÁT TÁN YÊU CẦU ĐỔI CA (BROADCAST)
                  </LoadingButton>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

    </div>
  );
}
