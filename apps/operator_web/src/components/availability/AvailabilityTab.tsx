'use client';

import React, { useState, useEffect } from 'react';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { HelpPopover } from '../common/HelpPopover';
import { AvailabilitySkeleton } from '../common/OperatorSkeletons';

type DayOfWeek = 'Thứ 2' | 'Thứ 3' | 'Thứ 4' | 'Thứ 5' | 'Thứ 6' | 'Thứ 7' | 'Chủ Nhật';
type TimeSlot = '18:00 - 20:00' | '20:00 - 22:00' | '22:00 - 24:00';

const DAYS: DayOfWeek[] = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];
const TIME_SLOTS: TimeSlot[] = ['18:00 - 20:00', '20:00 - 22:00', '22:00 - 24:00'];

export function AvailabilityTab() {
  const [isLoading, setIsLoading] = useState(false);
  const [autoAssign, setAutoAssign] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  const [activeSlots, setActiveSlots] = useState<Record<string, boolean>>({
    'Thứ 5_18:00 - 20:00': true,
    'Thứ 5_20:00 - 22:00': true,
    'Thứ 6_18:00 - 20:00': true,
    'Thứ 6_20:00 - 22:00': true,
    'Thứ 7_18:00 - 20:00': true,
    'Thứ 7_20:00 - 22:00': true,
    'Thứ 7_22:00 - 24:00': true,
    'Chủ Nhật_18:00 - 20:00': true,
    'Chủ Nhật_20:00 - 22:00': true,
    'Chủ Nhật_22:00 - 24:00': true,
  });

  const toggleSlot = (day: DayOfWeek, slot: TimeSlot) => {
    const key = `${day}_${slot}`;
    setActiveSlots((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleWholeDay = (day: DayOfWeek) => {
    const isAllActive = TIME_SLOTS.every((s) => activeSlots[`${day}_${s}`]);
    const updated = { ...activeSlots };
    TIME_SLOTS.forEach((s) => {
      updated[`${day}_${s}`] = !isAllActive;
    });
    setActiveSlots(updated);
    showToast({
      type: 'info',
      title: `${isAllActive ? 'Tắt' : 'Bật'} toàn bộ ca ${day}`,
      message: `Đã ${isAllActive ? 'hủy chọn' : 'kích hoạt'} tất cả khung giờ của ${day}.`,
    });
  };

  const handleSelectPeakHours = () => {
    const updated: Record<string, boolean> = { ...activeSlots };
    DAYS.forEach((d) => {
      updated[`${d}_18:00 - 20:00`] = true;
      updated[`${d}_20:00 - 22:00`] = true;
    });
    setActiveSlots(updated);
    showToast({
      type: 'info',
      title: 'Đã chọn Khung Giờ Cao Điểm (18:00 - 22:00)',
      message: 'Ánh xạ chuẩn Section 14 Spec v2.2 cho tất cả các ngày trong tuần.',
    });
  };

  const handleSelectAllEvening = () => {
    const updated: Record<string, boolean> = {};
    DAYS.forEach((d) => {
      updated[`${d}_18:00 - 20:00`] = true;
      updated[`${d}_20:00 - 22:00`] = true;
    });
    setActiveSlots(updated);
    showToast({
      type: 'info',
      title: 'Đã chọn preset Buổi Tối',
      message: 'Đã đánh dấu sẵn sàng tất cả các ca 18:00 - 22:00 từ Thứ 2 đến Chủ Nhật.',
    });
  };

  const handleSelectWeekendsOnly = () => {
    const updated: Record<string, boolean> = {};
    ['Thứ 7', 'Chủ Nhật'].forEach((d) => {
      TIME_SLOTS.forEach((s) => {
        updated[`${d}_${s}`] = true;
      });
    });
    setActiveSlots(updated);
    showToast({
      type: 'info',
      title: 'Đã chọn preset Cuối Tuần',
      message: 'Đã đánh dấu sẵn sàng toàn bộ khung giờ Thứ 7 và Chủ Nhật.',
    });
  };

  const handleClearAll = () => {
    setActiveSlots({});
    showToast({
      type: 'warning',
      title: 'Đã xóa toàn bộ lịch rảnh',
      message: 'Hệ thống sẽ tạm dừng ghép ca tự động cho đến khi bạn chọn lại lịch.',
    });
  };

  const handleSaveAvailability = async () => {
    setIsSaving(true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    setIsSaving(false);
    showToast({
      type: 'success',
      title: 'Lưu lịch rảnh thành công!',
      message: 'Cấu hình sẵn sàng đã được cập nhật vào CSDL phân công tự động (Auto-assignment Engine).',
    });
  };

  const totalActiveSlots = Object.values(activeSlots).filter(Boolean).length;
  const maxPossibleSlots = DAYS.length * TIME_SLOTS.length; // 21
  const workloadPercent = Math.round((totalActiveSlots / maxPossibleSlots) * 100);

  let workloadStatus = { label: 'TẢI TỐI ƯU (RECOMMENDED: 4-8 CA)', colorClass: 'text-green', barColor: '#22c55e' };
  if (totalActiveSlots < 4) {
    workloadStatus = { label: 'TẢI NHẸ (DƯỚI ĐỊNH MỨC)', colorClass: 'text-cyan', barColor: '#22d3ee' };
  } else if (totalActiveSlots > 12) {
    workloadStatus = { label: 'CẢNH BÁO QUÁ TẢI (BURNOUT RISK)', colorClass: 'text-alert', barColor: '#ef4444' };
  } else if (totalActiveSlots > 8) {
    workloadStatus = { label: 'TẢI CAO (TRÊN 8 CA/TUẦN)', colorClass: 'text-gold', barColor: '#f59e0b' };
  }

  if (isLoading) {
    return <AvailabilitySkeleton />;
  }

  return (
    <div className="tab-pane tab-content-enter">
      <div className="ops-panel scroll-reveal">
        <div className="section-hud-header" style={{ marginBottom: '18px' }}>
          <div className="hud-title-wrap">
            <div className="hud-icon-badge cyan">📅</div>
            <div>
              <span className="hud-kicker">AVAILABILITY & SHIFT SCHEDULER</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 className="hud-title" style={{ fontSize: '16px' }}>CẤU HÌNH LỊCH RẢNH OPERATOR</h2>
                <HelpPopover
                  title="Quy Tắc Lịch Rảnh & Ghép Ca Tự Động"
                  summary="Cấu hình khung giờ sẵn sàng để hệ thống tự động phân công ca trực giải đấu phù hợp với chứng chỉ của bạn."
                  bullets={[
                    'Định mức khuyến nghị: 4 - 8 ca / tuần để tối ưu hiệu suất và tránh quá tải.',
                    'Bấm trực tiếp vào tiêu đề từng Thứ để chọn hoặc bỏ chọn cả ngày.',
                    'Lịch rảnh tuần kế tiếp cần lưu trước 23:59 Chủ Nhật hàng tuần.',
                  ]}
                />
              </div>
            </div>
          </div>
          <div className="header-stats-group" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span className="hud-ready-badge">
              <span className="live-dot-pulse" />
              {totalActiveSlots} CA RẢNH / TUẦN
            </span>
            <span className="hud-ready-badge" style={{ borderColor: 'rgba(34, 197, 94, 0.4)', color: '#22c55e', background: 'rgba(34, 197, 94, 0.12)' }}>
              RELIABILITY 99.4%
            </span>
          </div>
        </div>

        {/* Auto Assign Toggle & Qualification */}
        <div className="availability-settings-row">
          <div className="setting-box">
            <div className="toggle-label-group">
              <strong>TỰ ĐỘNG GHÉP CA TRỰC (AUTO-ASSIGNMENT ENGINE)</strong>
              <p>Cho phép thuật toán điều phối tự động ghép ca khi có giải đấu phù hợp với chứng chỉ của bạn.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={autoAssign}
                onChange={(e) => setAutoAssign(e.target.checked)}
              />
              <span className="slider round" />
            </label>
          </div>

          <div className="qualification-box">
            <strong>CHỨNG CHỈ TRỌNG TÀI ĐÃ ĐƯỢC PHÊ DUYỆT (QUALIFICATIONS):</strong>
            <div className="qual-tags">
              <span className="tag-qual active">✓ Liên Quân Mobile 5v5 (Cấp Cao • Solo & Squad)</span>
              <span className="tag-qual active">✓ Free Fire Battle Royale (Squad 12 Teams)</span>
              <span className="tag-qual locked" title="Chưa vượt qua kỳ thi sát hạch lý thuyết">🔒 Valorant 5v5 (Chờ sát hạch)</span>
            </div>
          </div>
        </div>

        {/* Workload & Anti-Burnout Health Meter */}
        <div className="workload-meter-box laser-scan-border">
          <div className="workload-info">
            <span style={{ fontSize: '14px' }}>⚖️</span>
            <div>
              <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', fontWeight: 'bold' }}>
                ĐỊNH MỨC TẢI TUẦN: <span className={workloadStatus.colorClass}>{workloadStatus.label}</span>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Đã kích hoạt {totalActiveSlots} / {maxPossibleSlots} khung giờ ({workloadPercent}% khả dụng)
              </div>
            </div>
          </div>
          <div className="workload-bar-wrap">
            <div
              className="workload-bar-fill energy-bar-animated"
              style={{
                width: `${workloadPercent}%`,
                backgroundColor: workloadStatus.barColor,
              }}
            />
          </div>
        </div>

        {/* Preset Toolbar */}
        <div className="availability-toolbar" style={{ marginTop: '16px' }}>
          <span className="preset-label">CHỌN NHANH THEO MẪU (PRESETS):</span>
          <div className="preset-buttons">
            <button
              type="button"
              className="btn-preset"
              onClick={handleSelectPeakHours}
              title="Khung giờ cao điểm quy định trong Spec v2.2 Section 14"
            >
              ⚡ Giờ Cao Điểm (18:00 - 22:00)
            </button>
            <button
              type="button"
              className="btn-preset"
              onClick={handleSelectAllEvening}
            >
              🌙 Tất cả buổi tối (18h-22h)
            </button>
            <button
              type="button"
              className="btn-preset"
              onClick={handleSelectWeekendsOnly}
            >
              🎉 Chỉ trực Cuối Tuần (T7 & CN)
            </button>
            <button
              type="button"
              className="btn-preset danger"
              onClick={handleClearAll}
            >
              ✕ Xóa toàn bộ
            </button>
          </div>
        </div>

        {/* Weekly Slot Grid */}
        <div className="table-responsive">
          <table className="ops-table availability-table">
            <thead>
              <tr>
                <th style={{ width: '140px' }}>KHUNG GIỜ</th>
                {DAYS.map((day) => (
                  <th
                    key={day}
                    className="text-center day-header-clickable"
                    onClick={() => handleToggleWholeDay(day)}
                    title={`Bấm để bật/tắt toàn bộ ca ${day}`}
                  >
                    <div>{day}</div>
                    <span style={{ fontSize: '9px', fontWeight: 'normal', color: 'var(--text-muted)' }}>
                      (Chọn cả ngày)
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIME_SLOTS.map((slot) => (
                <tr key={slot}>
                  <td className="font-mono font-bold text-cyan">{slot}</td>
                  {DAYS.map((day) => {
                    const key = `${day}_${slot}`;
                    const isSelected = !!activeSlots[key];

                    return (
                      <td
                        key={key}
                        className={`slot-cell ${isSelected ? 'selected pulse-live-cyan' : ''}`}
                        onClick={() => toggleSlot(day, slot)}
                      >
                        <div className="slot-indicator">
                          {isSelected ? (
                            <span className="slot-text-active">✓ SẴN SÀNG</span>
                          ) : (
                            <span className="slot-text-idle">+ BẬN</span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Save Footer Bar */}
        <div className="availability-footer-bar" style={{ justifyContent: 'flex-end' }}>
          <LoadingButton
            variant="primary"
            isLoading={isSaving}
            loadingText="Đang lưu vào CSDL điều phối..."
            onClick={handleSaveAvailability}
          >
            💾 LƯU CẤU HÌNH LỊCH RẢNH ({totalActiveSlots} CA)
          </LoadingButton>
        </div>
      </div>
    </div>
  );
}

