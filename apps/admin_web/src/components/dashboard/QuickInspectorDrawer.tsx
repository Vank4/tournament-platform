'use client';

import React, { useState, useEffect } from 'react';
import {
  subscribeAdminHudState,
  closeQuickInspector,
  type InspectorItemPayload,
} from '../../lib/admin-hud-bus';
import { playClickPulse } from '../../lib/tactical-sfx';
import type { AdminTab } from '../layout/AdminShell';

interface QuickInspectorDrawerProps {
  onNavigateTab: (tab: AdminTab, subTab?: string, focusId?: string) => void;
}

export function QuickInspectorDrawer({ onNavigateTab }: QuickInspectorDrawerProps) {
  const [item, setItem] = useState<InspectorItemPayload | null>(null);
  const [copiedId, setCopiedId] = useState<boolean>(false);

  useEffect(() => {
    return subscribeAdminHudState((next) => {
      setItem(next.inspectorItem);
    });
  }, []);

  useEffect(() => {
    setCopiedId(false);
  }, [item?.id, item?.rawId]);

  if (!item) return null;

  const canonicalId = item.rawId || item.id;

  const handleCopyId = async () => {
    playClickPulse();
    try {
      await navigator.clipboard.writeText(canonicalId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const handleDeepNavigate = () => {
    playClickPulse();
    const targetTab = item.targetTab;
    const targetSubTab = item.targetSubTab;
    const focusId = canonicalId;
    closeQuickInspector();
    onNavigateTab(targetTab, targetSubTab, focusId);
  };

  return (
    <div
      className="inspector-drawer-backdrop"
      onClick={() => {
        playClickPulse();
        closeQuickInspector();
      }}
    >
      <aside
        className="inspector-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="Ngăn kéo xem nhanh hồ sơ sự vụ (Chỉ đọc)"
      >
        <div className="inspector-drawer-header">
          <div className="inspector-header-top">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={`inspector-priority-badge ${item.priorityTone}`}>
                {item.priorityLabel}
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  padding: '3px 8px',
                  borderRadius: 6,
                  border:
                    item.sourceMode === 'LIVE'
                      ? '1px solid rgba(16, 185, 129, 0.45)'
                      : '1px solid rgba(245, 158, 11, 0.45)',
                  background:
                    item.sourceMode === 'LIVE'
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(245, 158, 11, 0.12)',
                  color: item.sourceMode === 'LIVE' ? '#34d399' : '#fbbf24',
                }}
              >
                {item.sourceMode === 'LIVE' ? '● LIVE DB • CHỈ ĐỌC' : '● DỮ LIỆU MẪU • CHỈ ĐỌC'}
              </span>
            </div>
            <button
              type="button"
              className="inspector-close-btn"
              onClick={() => {
                playClickPulse();
                closeQuickInspector();
              }}
              aria-label="Đóng ngăn kéo"
            >
              ✕ Đóng
            </button>
          </div>

          <h3 className="inspector-title">{item.title}</h3>
          <p className="inspector-subtitle">{item.subtitle}</p>

          <div className="inspector-sla-strip">
            <div className="sla-strip-item">
              <span className="sla-label">THỜI HẠN SLA / TIẾN ĐỘ</span>
              <strong className="sla-val font-mono text-gold">{item.slaRemaining}</strong>
            </div>
            <div className="sla-strip-item">
              <span className="sla-label">PHỤ TRÁCH / NGUỒN</span>
              <strong className="sla-val">{item.operatorName}</strong>
            </div>
          </div>
        </div>

        <div className="inspector-drawer-body">
          {/* Read-only Safety Notice */}
          <div
            className="inspector-resolved-banner"
            style={{
              borderColor: 'rgba(56, 189, 248, 0.38)',
              background: 'rgba(14, 165, 233, 0.09)',
            }}
          >
            <span
              className="resolved-icon"
              style={{ background: 'rgba(14, 165, 233, 0.25)', color: '#7dd3fc' }}
            >
              👁️
            </span>
            <div>
              <strong style={{ color: '#e0f2fe' }}>
                Chế độ Xem Chi Tiết Nhanh (Read-Only Dossier)
              </strong>
              <p style={{ color: '#bae6fd', marginTop: 3 }}>
                {item.workflowNotice ||
                  'Trang Tổng Quan chỉ hiển thị thông tin đối soát nhanh và điều hướng sâu. Mọi quyết định phê duyệt, kỷ luật hoặc hạch toán tài chính phải thực hiện trực tiếp tại phân hệ chuyên trách.'}
              </p>
            </div>
          </div>

          {/* Canonical ID + Stake summary */}
          <div className="inspector-section">
            <div
              className="inspector-section-title"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span>ĐỊNH DANH & QUY MÔ SỰ VỤ</span>
              <button
                type="button"
                onClick={handleCopyId}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: copiedId ? '#34d399' : '#cbd5e1',
                  borderRadius: 6,
                  padding: '2px 8px',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                }}
              >
                {copiedId ? '✓ Đã sao chép ID' : '📋 Sao chép mã gốc'}
              </button>
            </div>
            <div className="inspector-kv-list">
              <div className="inspector-kv-row">
                <span className="kv-label">Mã Định Danh Gốc</span>
                <strong className="kv-val font-mono hl-cyan">{canonicalId}</strong>
              </div>
              <div className="inspector-kv-row">
                <span className="kv-label">Giá Trị / Phạm Vi Ảnh Hưởng</span>
                <strong className="kv-val font-mono hl-gold">{item.amountOrStake}</strong>
              </div>
            </div>
          </div>

          {/* Key Telemetry & Dossier Details */}
          <div className="inspector-section">
            <div className="inspector-section-title">HỒ SƠ ĐỐI SOÁT CHI TIẾT</div>
            <div className="inspector-kv-list">
              {item.details.map((d, idx) => (
                <div key={idx} className="inspector-kv-row">
                  <span className="kv-label">{d.label}</span>
                  <strong
                    className={`kv-val ${d.mono ? 'font-mono' : ''} ${
                      d.highlight ? `hl-${d.highlight}` : ''
                    }`}
                  >
                    {d.value}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          {/* Pre-flight Audit Checklist */}
          <div className="inspector-section">
            <div className="inspector-section-title">
              DANH MỤC ĐIỀU KIỆN CẦN KIỂM TRA TRƯỚC KHI XỬ LÝ
            </div>
            <div className="inspector-checklist">
              {item.checklist.map((chk, idx) => (
                <div key={idx} className="inspector-check-row">
                  <span className="check-ok-badge">✓ CHECK</span>
                  <span>{chk}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="inspector-drawer-footer">
          <button
            type="button"
            className="btn-inspector-primary"
            onClick={handleDeepNavigate}
          >
            {item.deepLinkLabel}
          </button>

          <button
            type="button"
            className="btn-inspector-secondary"
            onClick={() => {
              playClickPulse();
              closeQuickInspector();
            }}
          >
            Đóng Xem Nhanh
          </button>
        </div>
      </aside>
    </div>
  );
}
