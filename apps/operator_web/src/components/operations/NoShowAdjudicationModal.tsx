'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { LoadingButton } from '../common/LoadingButton';

export interface CheckinMember {
  id: string;
  name: string;
  uid: string;
  isCaptain: boolean;
  isCheckedIn: boolean;
  checkinTime?: string;
}

export interface NoShowTeamData {
  id: string;
  name: string;
  tag: string;
  captain: string;
  captainUid: string;
  members: CheckinMember[];
  contact1Time?: string;
  contact2Time?: string;
  contact3Time?: string;
  matchId?: string;
  opponentName?: string;
}

interface NoShowAdjudicationModalProps {
  team: NoShowTeamData;
  isOpen: boolean;
  onClose: () => void;
  onConfirmForfeit: (data: {
    teamId: string;
    faultType: 'PLAYER_FAULT' | 'EXCUSED' | 'SYSTEM_FAULT' | 'GAME_PROVIDER_FAULT';
    responsibleMemberIds: string[];
    auditNote: string;
    totalLiabilityV: number;
    presentRefundsV: number;
    penaltySurplusV: number;
  }) => Promise<void>;
}

export function NoShowAdjudicationModal({
  team,
  isOpen,
  onClose,
  onConfirmForfeit,
}: NoShowAdjudicationModalProps) {
  const [faultType, setFaultType] = useState<
    'PLAYER_FAULT' | 'EXCUSED' | 'SYSTEM_FAULT' | 'GAME_PROVIDER_FAULT'
  >('PLAYER_FAULT');

  // Mặc định chọn tất cả các thành viên chưa check-in làm responsible no-show
  const initialAbsentIds = team.members.filter((m) => !m.isCheckedIn).map((m) => m.id);
  const [responsibleMemberIds, setResponsibleMemberIds] = useState<string[]>(initialAbsentIds);
  const [auditNote, setAuditNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string>('');
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Khóa cuộn trang khi modal đang mở
  useEffect(() => {
    if (isOpen) {
      const contentEl = document.querySelector('.content-container') as HTMLElement | null;
      const prevBodyOverflow = document.body.style.overflow;
      const prevContentOverflow = contentEl?.style.overflow || '';
      document.body.style.overflow = 'hidden';
      if (contentEl) contentEl.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevBodyOverflow;
        if (contentEl) contentEl.style.overflow = prevContentOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const totalMembers = team.members.length || 5;
  const individualFeeV = 10;
  const teamEntryFeeV = totalMembers * individualFeeV; // 50 V

  const presentMembers = team.members.filter((m) => m.isCheckedIn);
  const K = responsibleMemberIds.length; // Số người chịu trách nhiệm no-show

  // Tính toán hệ quả tài chính theo System Specification v2.5 §9.4 & §20.6
  let presentRefundsV = 0;
  let penaltyPerPersonV = 0;
  let totalLiabilityPerPersonV = 0;
  let totalLiabilityAllV = 0;
  let penaltySurplusV = 0;
  let baseTeamRevenueV = 0;

  if (faultType === 'PLAYER_FAULT') {
    // 1. Hoàn trả cọc cho thành viên có mặt
    presentRefundsV = (totalMembers - K) * individualFeeV;
    // 2. Nghĩa vụ mỗi người vắng mặt: cọc forfeited (10V) + phạt bổ sung (TeamEntryFee - individual = 40V) = 50V
    penaltyPerPersonV = teamEntryFeeV - individualFeeV; // 40 V
    totalLiabilityPerPersonV = teamEntryFeeV; // 50 V
    totalLiabilityAllV = K * totalLiabilityPerPersonV;
    // 3. Hạch toán giải đấu: Base team revenue = 50V; Penalty surplus = max(0, (K - 1) * TeamEntryFee)
    baseTeamRevenueV = teamEntryFeeV;
    penaltySurplusV = Math.max(0, (K - 1) * teamEntryFeeV);
  } else if (faultType === 'EXCUSED') {
    // Miễn trừ phạt bổ sung; cọc cá nhân bị tịch thu; thành viên có mặt được hoàn cọc
    presentRefundsV = (totalMembers - K) * individualFeeV;
    penaltyPerPersonV = 0;
    totalLiabilityPerPersonV = individualFeeV; // Chỉ mất cọc 10 V
    totalLiabilityAllV = K * individualFeeV;
    baseTeamRevenueV = totalLiabilityAllV;
    penaltySurplusV = 0;
  } else {
    // Lỗi hệ thống hoặc bên thứ 3: Hoàn tiền 100% cho toàn đội, không phạt
    presentRefundsV = totalMembers * individualFeeV;
    penaltyPerPersonV = 0;
    totalLiabilityPerPersonV = 0;
    totalLiabilityAllV = 0;
    baseTeamRevenueV = 0;
    penaltySurplusV = 0;
  }

  const toggleResponsible = (memberId: string) => {
    setResponsibleMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleConfirm = async () => {
    if (faultType === 'PLAYER_FAULT' && responsibleMemberIds.length === 0) {
      setValidationError('Vui lòng chọn ít nhất 1 thành viên chịu trách nhiệm no-show!');
      return;
    }
    if (!auditNote.trim() || auditNote.trim().length < 10) {
      setValidationError('Vui lòng nhập ghi chú Audit bắt buộc (tối thiểu 10 ký tự)!');
      return;
    }

    setValidationError('');
    setIsSubmitting(true);
    try {
      await onConfirmForfeit({
        teamId: team.id,
        faultType,
        responsibleMemberIds,
        auditNote: auditNote.trim(),
        totalLiabilityV: totalLiabilityAllV,
        presentRefundsV,
        penaltySurplusV,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isMounted || !isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="ops-modal-backdrop modal-backdrop-animate"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="ops-modal-box drawer-animate-in"
        style={{ maxWidth: '780px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="modal-header">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-tag alert">SPEC v2.5 §9.4</span>
              <h3>THẨM TRA & XỬ LÝ ĐỘI NO-SHOW (TEAM NO-SHOW ADJUDICATION)</h3>
            </div>
            <p className="text-xs text-muted mt-1">
              Quy trình chuẩn hóa xác nhận FORFEIT / WALKOVER và hạch toán nghĩa vụ phạt cọc vi phạm
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} disabled={isSubmitting}>
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body space-y-4">
          {/* Target Team Banner */}
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '8px',
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div className="text-xs text-muted font-mono uppercase">Đội tuyển bị thẩm tra</div>
              <div className="text-lg font-bold text-alert flex items-center gap-2 mt-0.5">
                {team.name}
                <span className="tag-pill font-mono">{team.tag}</span>
              </div>
              <div className="text-xs text-muted mt-1">
                Đội trưởng: <strong>{team.captain}</strong> • UID: <code>{team.captainUid}</code>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div className="text-xs text-muted">Tiến độ điểm danh thực tế</div>
              <div className="text-xl font-bold font-mono text-alert">
                {presentMembers.length} / {totalMembers} THÀNH VIÊN
              </div>
              <span className="status-pill alert mt-1">
                THIẾU {totalMembers - presentMembers.length} NGƯỜI (DƯỚI MIN 5)
              </span>
            </div>
          </div>

          {/* Contact Verification Guard */}
          <div
            style={{
              background: 'var(--bg-canvas, #060913)',
              border: '1px solid var(--stroke-subtle, #22304a)',
              borderRadius: '8px',
              padding: '12px 14px',
            }}
          >
            <div className="text-xs font-bold text-cyan uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>NHẬT KÝ LIÊN HỆ ĐỘI TRƯỞNG (AUDIT CONTACT LOG • 3 LẦN GỌI)</span>
              <span className="text-xs font-normal text-muted">Spec §20.6 Contact Guard</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: team.contact1Time ? 'rgba(34, 197, 94, 0.1)' : 'rgba(148, 163, 184, 0.05)',
                  border: team.contact1Time ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid #22304a',
                }}
              >
                <div className="font-bold text-muted">LẦN 1 (T-20m)</div>
                <div className={team.contact1Time ? 'text-green font-mono' : 'text-muted'}>
                  {team.contact1Time || '○ Chưa ghi nhận'}
                </div>
              </div>
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: team.contact2Time ? 'rgba(34, 197, 94, 0.1)' : 'rgba(148, 163, 184, 0.05)',
                  border: team.contact2Time ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid #22304a',
                }}
              >
                <div className="font-bold text-muted">LẦN 2 (T-10m)</div>
                <div className={team.contact2Time ? 'text-green font-mono' : 'text-muted'}>
                  {team.contact2Time || '○ Chưa ghi nhận'}
                </div>
              </div>
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: team.contact3Time ? 'rgba(239, 68, 68, 0.1)' : 'rgba(148, 163, 184, 0.05)',
                  border: team.contact3Time ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid #22304a',
                }}
              >
                <div className="font-bold text-muted">LẦN 3 (T-5m HẠN CHÓT)</div>
                <div className={team.contact3Time ? 'text-alert font-mono' : 'text-muted'}>
                  {team.contact3Time || '○ Chưa ghi nhận'}
                </div>
              </div>
            </div>
            {!team.contact3Time && (
              <div className="text-xs text-alert mt-2 flex items-center gap-1">
                ⚠️ Cảnh báo: Chưa hoàn tất lần liên hệ thứ 3 (T-5m). Quyết định xử thua cần có lý do khẩn cấp!
              </div>
            )}
          </div>

          {/* Fault Attribution Selector */}
          <div>
            <label className="text-xs font-bold text-muted uppercase tracking-wider block mb-1.5">
              Phân loại trách nhiệm & Nguyên nhân vi phạm (Fault Attribution):
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: faultType === 'PLAYER_FAULT' ? '1px solid var(--accent-primary, #22d3ee)' : '1px solid #22304a',
                  background: faultType === 'PLAYER_FAULT' ? 'rgba(34, 211, 238, 0.08)' : '#0b1220',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="faultType"
                  value="PLAYER_FAULT"
                  checked={faultType === 'PLAYER_FAULT'}
                  onChange={() => setFaultType('PLAYER_FAULT')}
                />
                <div>
                  <div className="text-xs font-bold text-primary">PLAYER_FAULT (Lỗi VĐV)</div>
                  <div className="text-xs text-muted">VĐV cố ý vắng mặt; phạt cọc bổ sung & khóa giải</div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: faultType === 'EXCUSED' ? '1px solid #eab308' : '1px solid #22304a',
                  background: faultType === 'EXCUSED' ? 'rgba(234, 179, 8, 0.08)' : '#0b1220',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="faultType"
                  value="EXCUSED"
                  checked={faultType === 'EXCUSED'}
                  onChange={() => setFaultType('EXCUSED')}
                />
                <div>
                  <div className="text-xs font-bold text-gold">EXCUSED (Miễn trừ lý do chính đáng)</div>
                  <div className="text-xs text-muted">Tịch thu cọc cá nhân, không phạt bổ sung</div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: faultType === 'SYSTEM_FAULT' ? '1px solid #a855f7' : '1px solid #22304a',
                  background: faultType === 'SYSTEM_FAULT' ? 'rgba(168, 85, 247, 0.08)' : '#0b1220',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="faultType"
                  value="SYSTEM_FAULT"
                  checked={faultType === 'SYSTEM_FAULT'}
                  onChange={() => setFaultType('SYSTEM_FAULT')}
                />
                <div>
                  <div className="text-xs font-bold text-violet">SYSTEM_FAULT (Lỗi hệ thống nền tảng)</div>
                  <div className="text-xs text-muted">Sự cố máy chủ, hoàn cọc 100% cho toàn đội</div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: faultType === 'GAME_PROVIDER_FAULT' ? '1px solid #94a3b8' : '1px solid #22304a',
                  background: faultType === 'GAME_PROVIDER_FAULT' ? 'rgba(148, 163, 184, 0.08)' : '#0b1220',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="faultType"
                  value="GAME_PROVIDER_FAULT"
                  checked={faultType === 'GAME_PROVIDER_FAULT'}
                  onChange={() => setFaultType('GAME_PROVIDER_FAULT')}
                />
                <div>
                  <div className="text-xs font-bold text-muted">GAME_PROVIDER_FAULT (Lỗi Game Publisher)</div>
                  <div className="text-xs text-muted">Máy chủ game bảo trì đột xuất; hoàn cọc toàn đội</div>
                </div>
              </label>
            </div>
          </div>

          {/* Roster Individual Checkin & Responsible Selection */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-xs font-bold text-muted uppercase tracking-wider">
                Danh sách thành viên & Chỉ định người chịu trách nhiệm No-show:
              </label>
              <span className="text-xs text-cyan font-mono">
                {K} VĐV chịu trách nhiệm phạt (K = {K})
              </span>
            </div>

            <div
              style={{
                border: '1px solid #22304a',
                borderRadius: '8px',
                overflow: 'hidden',
              }}
            >
              <table className="ops-table" style={{ margin: 0 }}>
                <thead>
                  <tr>
                    <th style={{ width: '40px' }}>NO-SHOW</th>
                    <th>THÀNH VIÊN</th>
                    <th>GAME UID</th>
                    <th>ĐIỂM DANH</th>
                    <th>HỆ QUẢ DỰ KIẾN</th>
                  </tr>
                </thead>
                <tbody>
                  {team.members.map((member) => {
                    const isResponsible = responsibleMemberIds.includes(member.id);
                    return (
                      <tr
                        key={member.id}
                        style={{
                          background: isResponsible
                            ? 'rgba(239, 68, 68, 0.08)'
                            : member.isCheckedIn
                            ? 'transparent'
                            : 'rgba(245, 158, 11, 0.05)',
                        }}
                      >
                        <td>
                          {!member.isCheckedIn ? (
                            <input
                              type="checkbox"
                              checked={isResponsible}
                              onChange={() => toggleResponsible(member.id)}
                              title="Đánh dấu là người chịu trách nhiệm no-show"
                            />
                          ) : (
                            <span className="text-green text-xs font-bold">✓</span>
                          )}
                        </td>
                        <td>
                          <strong>{member.name}</strong>
                          {member.isCaptain && <span className="badge-tag gold ml-1">CAPTAIN</span>}
                        </td>
                        <td>
                          <code className="text-xs text-muted">{member.uid}</code>
                        </td>
                        <td>
                          {member.isCheckedIn ? (
                            <span className="status-pill success font-mono text-xs">
                              {member.checkinTime || 'ĐÃ CHECK-IN'}
                            </span>
                          ) : (
                            <span className="status-pill alert font-mono text-xs">
                              VẮNG MẶT (ABSENT)
                            </span>
                          )}
                        </td>
                        <td>
                          {member.isCheckedIn ? (
                            <span className="text-green font-mono text-xs">
                              Hoàn cọc +{individualFeeV} V
                            </span>
                          ) : isResponsible ? (
                            <span className="text-alert font-mono text-xs font-bold">
                              Nghĩa vụ phạt: {totalLiabilityPerPersonV} V (Khóa giải)
                            </span>
                          ) : (
                            <span className="text-muted font-mono text-xs">
                              Không gán trách nhiệm
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Read-only Consequence Preview (Spec v2.5 §9.4 & §20.6) */}
          <div
            style={{
              background: 'linear-gradient(180deg, rgba(11, 18, 32, 0.95), rgba(6, 9, 19, 0.98))',
              border: '1px solid rgba(34, 211, 238, 0.4)',
              borderRadius: '10px',
              padding: '16px 18px',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
            }}
          >
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-cyan font-mono uppercase tracking-wider">
                  BẢNG XEM TRƯỚC HỆ QUẢ TÀI CHÍNH & GIẢI ĐẤU (READ-ONLY CONSEQUENCE PREVIEW)
                </span>
                <span className="badge-tag cyan">v2.5 Invariant</span>
              </div>
              <span className="text-xs text-muted">Operator chỉ xác nhận sự kiện, không sửa số tiền</span>
            </div>

            <div className="grid grid-cols-4 gap-3 text-xs mb-3">
              <div style={{ background: '#060913', padding: '10px', borderRadius: '6px', border: '1px solid #22304a' }}>
                <div className="text-muted">Kết quả trận đấu</div>
                <div className="text-sm font-bold text-alert mt-0.5">0 - 2 FORFEIT</div>
                <div className="text-xs text-green mt-1">Đối thủ: WALKOVER (2-0)</div>
              </div>

              <div style={{ background: '#060913', padding: '10px', borderRadius: '6px', border: '1px solid #22304a' }}>
                <div className="text-muted">Hoàn cọc VĐV có mặt</div>
                <div className="text-sm font-bold text-green mt-0.5">+{presentRefundsV} V</div>
                <div className="text-xs text-muted mt-1">
                  {totalMembers - K} người × {individualFeeV} V
                </div>
              </div>

              <div style={{ background: '#060913', padding: '10px', borderRadius: '6px', border: '1px solid #22304a' }}>
                <div className="text-muted">Tổng nghĩa vụ phạt (K={K})</div>
                <div className="text-sm font-bold text-alert mt-0.5">{totalLiabilityAllV} V</div>
                <div className="text-xs text-muted mt-1">
                  Mỗi VĐV: {totalLiabilityPerPersonV} V
                </div>
              </div>

              <div style={{ background: '#060913', padding: '10px', borderRadius: '6px', border: '1px solid #22304a' }}>
                <div className="text-muted">Phạt dôi dư (Penalty Surplus)</div>
                <div className="text-sm font-bold text-gold mt-0.5">+{penaltySurplusV} V</div>
                <div className="text-xs text-muted mt-1">Vào Tournament Profit</div>
              </div>
            </div>

            <div className="text-xs text-muted font-mono" style={{ borderTop: '1px solid #22304a', paddingTop: '8px' }}>
              • Công thức kiểm toán: Giữ lại từ {K} no-show = {K * totalLiabilityPerPersonV} V • Base Team Revenue = {baseTeamRevenueV} V • Thặng dư chuyển Platform Profit = max(0, ({K}-1)×50V) = {penaltySurplusV} V.
              <br />
              • Chế tài tài khoản: Các VĐV vắng mặt chịu phạt sẽ bị gắn nhãn{' '}
              <strong className="text-alert font-bold">TOURNAMENT_PARTICIPATION_RESTRICTED</strong> (khóa đăng ký giải đấu mới) cho đến khi thanh toán xong nghĩa vụ phạt.
            </div>
          </div>

          {/* Audit Reason Input */}
          <div>
            <label className="text-xs font-bold text-primary block mb-1">
              Ghi chú giải trình kiểm toán bắt buộc (Audit Log Note • Tối thiểu 10 ký tự):
            </label>
            <textarea
              className="ops-textarea font-sans"
              rows={3}
              placeholder="Nhập chi tiết: Đội không đủ 5 người tại T-15m, đã gọi Captain 3 lần không phản hồi, áp dụng xử thua kỹ thuật No-show theo Điều lệ..."
              value={auditNote}
              onChange={(e) => setAuditNote(e.target.value)}
              disabled={isSubmitting}
            />
            {validationError && (
              <div className="text-xs text-alert font-bold mt-1">
                ⚠️ {validationError}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div className="text-xs text-muted font-mono">
            Hành động này mang tính pháp quy v2.5 và không thể hủy ngang tùy tiện.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              HỦY BỎ
            </button>
            <LoadingButton
              type="button"
              className="btn-large-primary alert-glow"
              style={{ background: 'var(--status-danger, #ef4444)', borderColor: '#ef4444' }}
              isLoading={isSubmitting}
              onClick={handleConfirm}
            >
              ⚖️ XÁC NHẬN FORFEIT / WALKOVER (v2.5)
            </LoadingButton>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
