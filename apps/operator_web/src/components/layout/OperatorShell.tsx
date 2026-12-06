'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useToast } from '../common/ToastProvider';
import { HelpPopover } from '../common/HelpPopover';
import { LiveOperatorTicker } from '../common/LiveOperatorTicker';
import { OperatorBootSequence } from '../intro/OperatorBootSequence';
import { attachOperatorGlobalSaoClickSfx } from '../../lib/tactical-sfx';
import {
  subscribeOperatorSession,
  loginOperatorWithCredentials,
  logoutOperatorSession,
  type OperatorSessionInfo,
} from '../../lib/api-client';

export type OperatorNavTab = 'dashboard' | 'operations' | 'assignments' | 'availability' | 'reputation';

export interface TabDefinition {
  id: OperatorNavTab;
  label: string;
  subLabel: string;
  icon: string;
  badge?: string;
  badgeType?: 'alert' | 'live' | 'warning' | 'gold';
}

export const OPERATOR_TABS: TabDefinition[] = [
  {
    id: 'dashboard',
    label: 'Tổng quan & Chú ý',
    subLabel: 'Giám sát ca & cảnh báo',
    icon: '📊',
    badge: '2',
    badgeType: 'alert',
  },
  {
    id: 'operations',
    label: 'Phòng Điều Hành Giải',
    subLabel: 'Vận hành trực tiếp & Lobby',
    icon: '⚔️',
    badge: 'LIVE',
    badgeType: 'live',
  },
  {
    id: 'assignments',
    label: 'Quản lý Ca Trực',
    subLabel: 'Lịch thi đấu & nhận ca',
    icon: '📋',
  },
  {
    id: 'availability',
    label: 'Lịch Rảnh Hàng Tuần',
    subLabel: 'Đăng ký khung giờ trực',
    icon: '📅',
  },
  {
    id: 'reputation',
    label: 'Hồ Sơ & Uy Tín',
    subLabel: 'Độ tin cậy & chứng chỉ',
    icon: '🌟',
    badge: '99.4%',
    badgeType: 'gold',
  },
];

interface OperatorShellProps {
  activeTab?: OperatorNavTab;
  onTabChange?: (tab: OperatorNavTab) => void;
  children: (currentTab: OperatorNavTab) => React.ReactNode;
}

export function OperatorShell({ activeTab: controlledTab, onTabChange, children }: OperatorShellProps) {
  const [internalTab, setInternalTab] = useState<OperatorNavTab>('dashboard');
  const [serverTime, setServerTime] = useState<string>('20:00:00 UTC+7');
  const [wsLatency, setWsLatency] = useState<number>(14);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [layoutMode, setLayoutMode] = useState<'sidebar' | 'topbar'>('sidebar');
  // Always boot on page load / reload as requested
  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [isTabLoading, setIsTabLoading] = useState<boolean>(false);

  // Live in-memory Operator Session state
  const [session, setSession] = useState<OperatorSessionInfo>({ authenticated: false });
  const [sessionRevision, setSessionRevision] = useState<number>(0);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const { showToast } = useToast();

  useEffect(() => {
    attachOperatorGlobalSaoClickSfx();
  }, []);

  useEffect(() => {
    return subscribeOperatorSession((nextSession) => {
      setSession((prev) => {
        if (prev.authenticated !== nextSession.authenticated || prev.userId !== nextSession.userId) {
          setSessionRevision((r) => r + 1);
        }
        return nextSession;
      });
    });
  }, []);

  const handleOperatorLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword) {
      setAuthError('Vui lòng nhập đầy đủ Email và Mật khẩu Trọng tài.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    const result = await loginOperatorWithCredentials({
      email: authEmail,
      password: authPassword,
    });
    setAuthBusy(false);
    if (!result.ok) {
      setAuthError(result.error || 'Xác thực thất bại.');
      return;
    }
    setAuthPassword('');
    setIsAuthModalOpen(false);
    showToast({
      type: 'success',
      title: 'Đã kích hoạt phiên trực Trọng tài!',
      message: `Xin chào ${result.session.username}. Dữ liệu ca trực và phòng điều hành đã được đồng bộ.`,
    });
  };

  const handleOperatorLogout = async () => {
    setAuthBusy(true);
    await logoutOperatorSession();
    setAuthBusy(false);
    setIsAuthModalOpen(false);
    showToast({
      type: 'info',
      title: 'Đã kết thúc phiên trực Trọng tài',
      message: 'Khóa truy cập trong bộ nhớ đã được thu hồi an toàn.',
    });
  };

  const displayOperatorName = session.authenticated ? session.username || session.email || 'Operator' : 'Hoàng Nam';
  const displayOperatorInitials = displayOperatorName
    .split(/[\s._-]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'OP';
  const displayOperatorBadge = session.authenticated
    ? session.operatorStatus || 'ACTIVE'
    : 'PREVIEW';

  // Sync state if controlled from outside
  const currentTab = controlledTab !== undefined ? controlledTab : internalTab;

  // Trigger laser beam on tab change
  const prevTabRef = useRef(currentTab);
  useEffect(() => {
    if (prevTabRef.current !== currentTab) {
      prevTabRef.current = currentTab;
      setIsTabLoading(true);
      const timer = setTimeout(() => setIsTabLoading(false), 360);
      return () => clearTimeout(timer);
    }
  }, [currentTab]);

  // Scroll container to top when changing tabs
  useEffect(() => {
    const container = document.querySelector('.content-container');
    if (container) {
      container.scrollTop = 0;
    }
  }, [currentTab]);

  const handleTabClick = (tab: OperatorNavTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  const toggleLayoutMode = () => {
    const next = layoutMode === 'sidebar' ? 'topbar' : 'sidebar';
    setLayoutMode(next);
    showToast({
      type: 'info',
      title: `Đã đổi sang ${next === 'topbar' ? 'Bố cục Ngang (Toàn Màn Hình)' : 'Bố cục Cột (Mission Control)'}`,
      message: next === 'topbar'
        ? 'Thanh điều hướng chuyển lên đỉnh, mở rộng tối đa vùng hiển thị trận đấu.'
        : 'Thanh điều hướng bên trái với thông tin hồ sơ và hệ thống đầy đủ.',
    });
  };

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    await new Promise((resolve) => setTimeout(resolve, 600));
    setWsLatency(Math.floor(11 + Math.random() * 7));
    setIsSyncing(false);
    showToast({
      type: 'info',
      title: 'Đồng bộ Realtime thành công',
      message: `Đã làm mới kênh WebSocket Operator :3001 (Độ trễ: ${wsLatency}ms).`,
    });
  };

  // Real-time ticking clock (GMT+7)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      setServerTime(`${hours}:${minutes}:${seconds} UTC+7`);
    };

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const currentTabDef = OPERATOR_TABS.find((t) => t.id === currentTab) || OPERATOR_TABS[0];

  const renderNavButton = (tab: TabDefinition) => {
    const isActive = currentTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        className={`nav-item collapsed-item per-item-expand ${isActive ? 'active' : ''}`}
        onClick={() => handleTabClick(tab.id)}
        aria-label={tab.label}
      >
        <span className="nav-icon-box">
          <span className="nav-icon">{tab.icon}</span>
          {tab.badge && (
            <span className={`collapsed-mini-dot ${tab.badgeType || ''}`} />
          )}
        </span>

        {/* Smooth Single-Item Capsule Expansion on Hover ONLY for this item */}
        <div className="nav-item-expand-capsule">
          <div className="capsule-texts">
            <span className="capsule-title">{tab.label}</span>
            <span className="capsule-sub">{tab.subLabel}</span>
          </div>
          {tab.badge && (
            <span className={`nav-badge ${tab.badgeType || ''}`}>
              {tab.badge}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <>
      {/* Esports Mission Control HUD Boot Sequence */}
      {isBooting && (
        <OperatorBootSequence onComplete={() => setIsBooting(false)} />
      )}

      <div className={`operator-layout ${layoutMode === 'topbar' ? 'layout-topbar' : 'layout-sidebar'} nav-is-collapsed`}>
        {/* =================================================================== */}
        {/* PROGRAMMATIC CYBER-HOLOGRAPHIC TVP TROPHY STAGE BACKGROUND          */}
        {/* =================================================================== */}
        <div className="tvp-hologram-stage" aria-hidden="true">
          {/* Animated SVG Orbital Reactor Rings */}
          <svg className="tvp-orbital-svg" viewBox="0 0 900 900" fill="none">
            <defs>
              <radialGradient id="opTvpCrimsonGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(239, 68, 68, 0.26)" />
                <stop offset="45%" stopColor="rgba(0, 242, 254, 0.09)" />
                <stop offset="100%" stopColor="rgba(6, 9, 19, 0)" />
              </radialGradient>
              <linearGradient id="opTvpRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(239, 68, 68, 0.55)" />
                <stop offset="50%" stopColor="rgba(0, 242, 254, 0.45)" />
                <stop offset="100%" stopColor="rgba(246, 196, 83, 0.4)" />
              </linearGradient>
            </defs>
            <circle cx="450" cy="450" r="390" fill="url(#opTvpCrimsonGlow)" />
            <circle
              className="orbital-ring slow"
              cx="450"
              cy="450"
              r="350"
              stroke="url(#opTvpRingGrad)"
              strokeWidth="1.2"
              strokeDasharray="18 14 6 14"
            />
            <circle
              className="orbital-ring reverse"
              cx="450"
              cy="450"
              r="285"
              stroke="rgba(0, 242, 254, 0.25)"
              strokeWidth="1"
              strokeDasharray="40 20"
            />
            <polygon
              className="orbital-hex"
              points="450,120 735,285 735,615 450,780 165,615 165,285"
              stroke="rgba(239, 68, 68, 0.2)"
              strokeWidth="1"
            />
          </svg>

          {/* Central TVP Emblem Watermark with Energy Pulse */}
          <div className="tvp-emblem-core">
            <img
              src="/images/tvp-logo.jpg"
              alt=""
              className="tvp-stage-img"
            />
            <div className="tvp-laser-sweep" />
          </div>
        </div>

        {/* =================================================================== */}
        {/* SIDEBAR MODE: Per-Item Hover-Expanding Icon Dock (76px)             */}
        {/* Hovering a single icon expands ONLY that icon's name capsule!       */}
        {/* =================================================================== */}
        {layoutMode === 'sidebar' && (
          <aside className="sidebar collapsed per-item-dock">
            {/* Brand Header (Hovering logo expands only brand title) */}
            <div className="sidebar-brand per-item-brand">
              <div className="brand-badge brand-logo-glow tvp-img-badge" style={{ padding: 0, overflow: 'hidden', background: '#050811' }}>
                <img
                  src="/images/tvp-logo.jpg"
                  alt="TVP Logo"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>

              <div className="nav-item-expand-capsule brand-capsule">
                <div className="capsule-texts">
                  <span className="capsule-title">TVP OPERATOR OS</span>
                  <span className="capsule-sub">Mission Control v2.5</span>
                </div>
              </div>
            </div>

            {/* Operator Profile Card (Hovering avatar expands only profile info) */}
            <div
              className="operator-profile-card collapsed-profile per-item-profile"
              onClick={() => {
                setAuthError(null);
                setIsAuthModalOpen(true);
              }}
              style={{ cursor: 'pointer' }}
              title="Bấm để quản lý phiên đăng nhập Trọng tài (In-Memory Session)"
            >
              <div className="avatar-wrap">
                <div className="avatar-circle">{displayOperatorInitials}</div>
                <span
                  className="duty-status-dot pulse-live-cyan"
                  title={session.authenticated ? 'Phiên trực đã xác thực' : 'Chế độ xem • Bấm để đăng nhập'}
                />
              </div>
              <div className="nav-item-expand-capsule profile-capsule">
                <div className="capsule-texts">
                  <span className="capsule-title">
                    {displayOperatorName}{' '}
                    <span className="badge-level" style={{ marginLeft: '4px' }}>
                      {displayOperatorBadge}
                    </span>
                  </span>
                  <span className="capsule-sub">
                    {session.authenticated ? '🔒 In-Memory JWT • Đã xác thực' : '🔑 Chế độ xem • Bấm đăng nhập'}
                  </span>
                </div>
              </div>
            </div>

            {/* Navigation Items (Hovering any icon expands ONLY that icon's label) */}
            <nav className="nav-menu">
              <div className="nav-group-divider" />
              {OPERATOR_TABS.slice(0, 2).map(renderNavButton)}

              <div className="nav-group-divider" />
              {OPERATOR_TABS.slice(2, 4).map(renderNavButton)}

              <div className="nav-group-divider" />
              {OPERATOR_TABS.slice(4).map(renderNavButton)}
            </nav>

            {/* Sidebar Footer System Monitor (Hovering dot expands only footer info) */}
            <div
              className="sidebar-footer per-item-footer"
              onClick={handleManualSync}
              style={{ cursor: 'pointer' }}
              title="Bấm để đồng bộ lại kết nối Realtime"
            >
              <div className="footer-collapsed-indicator">
                <span className={`pulse-dot ${isSyncing ? 'pulse-urgent-amber' : 'pulse-live-cyan'}`} />
              </div>
              <div className="nav-item-expand-capsule footer-capsule">
                <div className="capsule-texts">
                  <span className="capsule-title">
                    {isSyncing ? 'Đang đồng bộ Realtime...' : `PG 16.2 • WS :3001 (${wsLatency}ms)`}
                  </span>
                  <span className="capsule-sub">⚡ Mission Control v2.5 • Spec §24.2</span>
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <div className="main-wrapper">
          {/* Laser Loader on Tab Hydration */}
          {isTabLoading && (
            <div className="tab-laser-loader">
              <div className="tab-laser-beam" />
            </div>
          )}

          {/* Top Header */}
          <header className="top-header">
            {layoutMode === 'topbar' ? (
              <div className="topbar-brand-group">
                <div className="brand-badge pulse-live-cyan" style={{ padding: 0, overflow: 'hidden', background: '#050811' }}>
                  <img
                    src="/images/tvp-logo.jpg"
                    alt="TVP Logo"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
                <div className="brand-titles">
                  <span className="brand-name">TVP OPERATOR</span>
                  <span className="brand-sub">Mission Control Console</span>
                </div>
                <div className="env-pill sandbox">
                  <span className="env-dot" />
                  <span>{session.authenticated ? 'LIVE • API' : 'DEMO • PREVIEW'}</span>
                </div>
              </div>
            ) : (
              <div className="header-left">
                <div className="breadcrumb">
                  <span className="crumb-root">TVP OS</span>
                  <span className="crumb-sep">/</span>
                  <span className="crumb-current" title={currentTabDef.label}>
                    {currentTabDef.icon} {currentTabDef.label}
                  </span>
                  <HelpPopover
                    title={currentTabDef.label}
                    summary={currentTabDef.subLabel}
                    bullets={[
                      'Thanh điều hướng thông minh: Thu gọn thành cột biểu tượng (76px) và bung mượt nhãn chi tiết khi rê chuột vào từng mục.',
                      'Biểu đồ tương tác 3 tầng: Rê chuột lên các điểm/cột để xem thông số chi tiết -> Bấm vào thẻ biểu đồ để mở bảng kiểm toán tại chỗ.',
                      'Chế độ Dual-Mode: Tự động đồng bộ dữ liệu thật từ PostgreSQL khi chạy API và giữ nguyên dữ liệu mẫu khi thiết kế giao diện.',
                    ]}
                  />
                </div>
              </div>
            )}

            <div className="header-right">
              {/* Telemetry nodes */}
              <div className="telemetry-node-group">
                <div className="telemetry-node" title="Socket.io Realtime Gateway :3001">
                  <span className="beacon-sonar-dot cyan" style={{ width: '6px', height: '6px', marginRight: '2px' }} />
                  <span>WS :3001</span>
                  <div className="signal-bars active" style={{ marginLeft: '4px' }}>
                    <div className="signal-bar" />
                    <div className="signal-bar" />
                    <div className="signal-bar" />
                    <div className="signal-bar" />
                  </div>
                </div>
                <div className="telemetry-node" title="PostgreSQL 16.2 Connection Pool">
                  <span className="beacon-sonar-dot" style={{ width: '6px', height: '6px', marginRight: '2px' }} />
                  <span>PG 16.2</span>
                </div>
              </div>

              {/* Live Event Warning Ticker */}
              <div
                className="header-event-ticker pulse-urgent-red laser-scan-border danger"
                onClick={() => {
                  handleTabClick('operations');
                  showToast({
                    type: 'warning',
                    title: 'Chuyển hướng đến Tranh chấp QF-01',
                    message: 'Trận tứ kết 1 đang có 2 đội gửi tỷ số mâu thuẫn cần đối soát.',
                  });
                }}
                title="Bấm để xử lý tranh chấp ngay"
              >
                <span className="beacon-sonar-dot red" style={{ width: '6px', height: '6px' }} />
                <span className="ticker-text">⚠️ 1 Tranh chấp (QF-01)</span>
              </div>

              {/* Server Clock synchronized */}
              <div className="server-clock font-mono" title="Thời gian chuẩn hệ thống (GMT+7)">
                <span className="beacon-sonar-dot cyan" style={{ width: '6px', height: '6px' }} />
                <span className="clock-time">{serverTime}</span>
              </div>

              {/* Emergency Shift Status */}
              <div
                className="header-status-badge pulse-live-cyan"
                onClick={() => {
                  setAuthError(null);
                  setIsAuthModalOpen(true);
                }}
                style={{ cursor: 'pointer' }}
                title="Bấm để quản lý phiên trực Trọng tài"
              >
                <span className="beacon-sonar-dot" style={{ width: '6px', height: '6px' }} />
                <span className="status-label">Ca:</span>
                <span className="status-value active">
                  {session.authenticated ? 'ON DUTY' : 'PREVIEW'}
                </span>
              </div>

              {/* HUD Boot Trigger */}
              <button
                type="button"
                className="hud-reboot-btn"
                onClick={() => setIsBooting(true)}
                title="Khởi chạy lại hiệu ứng Boot Sequence HUD Esports"
              >
                <span>⚡ <span className="btn-full-text">Khởi Động </span>HUD</span>
              </button>

              {/* Layout Toggle Button */}
              <button
                type="button"
                className="layout-toggle-btn"
                onClick={toggleLayoutMode}
                title={layoutMode === 'topbar' ? 'Chuyển sang dạng Sidebar (Cột đứng)' : 'Chuyển sang dạng Thanh Ngang (Toàn màn hình)'}
              >
                <span>{layoutMode === 'topbar' ? '📑 ' : '🖥️ '}<span className="btn-full-text">Bố cục </span>{layoutMode === 'topbar' ? 'Cột' : 'Ngang'}</span>
              </button>

              {/* Operator User Pill */}
              <div
                className="operator-user-pill"
                onClick={() => {
                  setAuthError(null);
                  setIsAuthModalOpen(true);
                }}
                style={{ cursor: 'pointer' }}
                title={
                  session.authenticated
                    ? `Đang trực: ${displayOperatorName} (${displayOperatorBadge})`
                    : 'Bấm để đăng nhập phiên Trọng tài (In-Memory Session)'
                }
              >
                <span className="operator-user-initial">{displayOperatorInitials}</span>
                <span className="operator-user-tag">
                  {session.authenticated ? displayOperatorName : '🔐 Phiên Trọng Tài'}
                </span>
              </div>
            </div>
          </header>

          {/* TOPBAR MODE: Sticky Horizontal Navigation Bar */}
          {layoutMode === 'topbar' && (
            <nav className="topbar-nav-bar">
              <div className="topbar-nav-scroll">
                {OPERATOR_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`topbar-nav-btn ${currentTab === tab.id ? 'active' : ''}`}
                    onClick={() => handleTabClick(tab.id)}
                  >
                    <span className="topbar-nav-icon">{tab.icon}</span>
                    <span className="topbar-nav-label">{tab.label}</span>
                    {tab.badge && (
                      <span className={`nav-badge ${tab.badgeType || ''}`}>
                        {tab.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </nav>
          )}

          {/* Viewport Content */}
          <main key={sessionRevision} className="content-container">
            {children(currentTab)}
          </main>

          {/* Real-Time Esports Event Marquee Ticker at Bottom */}
          <LiveOperatorTicker onNavigateTab={handleTabClick} />
        </div>
      </div>

      {/* Esports Referee Session Modal */}
      {isAuthModalOpen && (
        <div className="ops-modal-backdrop modal-backdrop-animate" onClick={() => setIsAuthModalOpen(false)}>
          <div
            className="ops-modal-box drawer-animate-in"
            style={{ maxWidth: '480px', width: '92%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', color: '#22d3ee', letterSpacing: '0.08em' }}>
                  OPERATOR MISSION CONTROL • SESSION GATE
                </div>
                <h3 style={{ marginTop: '3px' }}>
                  {session.authenticated ? 'Phiên Trực Trọng Tài Đang Hoạt Động' : 'Đăng Nhập Ca Trực Trọng Tài'}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setIsAuthModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="alert-box-info mb-3">
                <strong>Bảo mật phiên trực (In-Memory Session):</strong>
                <p style={{ marginTop: '4px', fontSize: '12px' }}>
                  Khóa xác thực của Trọng tài được giữ hoàn toàn trong bộ nhớ RAM của phiên hiện tại, không lưu xuống{' '}
                  <code>localStorage</code> để bảo vệ thông tin phòng đấu và biên bản trọng tài.
                </p>
              </div>

              {authError && (
                <div
                  className="alert-box-warning mb-3"
                  style={{ borderColor: 'rgba(239, 68, 68, 0.55)', color: '#fca5a5' }}
                >
                  ⚠️ {authError}
                </div>
              )}

              {!session.authenticated ? (
                <form onSubmit={handleOperatorLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="operatorAuthEmail">EMAIL TRỌNG TÀI:</label>
                    <input
                      id="operatorAuthEmail"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="operator@tournament.local"
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        background: '#090d16',
                        border: '1px solid rgba(148, 163, 184, 0.25)',
                        color: '#f8fafc',
                        fontSize: '13px',
                      }}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label htmlFor="operatorAuthPassword">MẬT KHẨU:</label>
                    <input
                      id="operatorAuthPassword"
                      type="password"
                      required
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="••••••••••••"
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        background: '#090d16',
                        border: '1px solid rgba(148, 163, 184, 0.25)',
                        color: '#f8fafc',
                        fontSize: '13px',
                      }}
                    />
                  </div>

                  <div className="modal-actions">
                    <button
                      type="button"
                      className="btn-action secondary"
                      onClick={() => setIsAuthModalOpen(false)}
                    >
                      ĐÓNG
                    </button>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="btn-action primary"
                      style={{
                        padding: '9px 16px',
                        borderRadius: '8px',
                        border: '1px solid #22d3ee',
                        background: 'linear-gradient(135deg, rgba(34, 211, 238, 0.25), rgba(59, 130, 246, 0.25))',
                        color: '#f8fafc',
                        fontWeight: 700,
                      }}
                    >
                      {authBusy ? 'ĐANG XÁC THỰC...' : '⚡ KÍCH HOẠT CA TRỰC'}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div
                    style={{
                      padding: '12px',
                      borderRadius: '8px',
                      background: '#090d16',
                      border: '1px solid rgba(34, 211, 238, 0.35)',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                      fontSize: '12px',
                    }}
                  >
                    <div>
                      <span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>TRỌNG TÀI ĐANG TRỰC</span>
                      <strong style={{ color: '#f8fafc' }}>{session.username}</strong>
                      <div style={{ color: '#64748b', fontSize: '11px' }}>{session.email}</div>
                    </div>
                    <div>
                      <span style={{ color: '#94a3b8', display: 'block', fontSize: '10px' }}>TRẠNG THÁI ĐIỀU PHỐI</span>
                      <strong style={{ color: '#22c55e' }}>{session.operatorStatus || 'QUALIFIED'}</strong>
                      <div style={{ color: '#64748b', fontSize: '11px' }}>
                        {session.canReceiveAssignments ? 'Sẵn sàng nhận ca' : 'Đang khóa phân ca'}
                      </div>
                    </div>
                  </div>

                  <div className="modal-actions">
                    <button
                      type="button"
                      className="btn-action secondary"
                      onClick={() => setIsAuthModalOpen(false)}
                    >
                      ĐÓNG
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={handleOperatorLogout}
                      className="btn-action danger"
                      style={{
                        padding: '9px 14px',
                        borderRadius: '8px',
                        border: '1px solid rgba(239, 68, 68, 0.5)',
                        background: 'rgba(239, 68, 68, 0.16)',
                        color: '#fca5a5',
                        fontWeight: 700,
                      }}
                    >
                      {authBusy ? 'ĐANG THU HỒI...' : 'KẾT THÚC PHIÊN TRỌNG TÀI'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
