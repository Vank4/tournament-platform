'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AdminBootSequence } from '../intro/AdminBootSequence';
import { HelpPopover } from '../common/HelpPopover';
import { CommandPaletteModal } from '../common/CommandPaletteModal';
import { LiveEsportsTicker } from '../common/LiveEsportsTicker';
import { QuickInspectorDrawer } from '../dashboard/QuickInspectorDrawer';
import { MasterProfileConsole } from '../profile/MasterProfileConsole';
import { AdminSettingsConsole } from '../settings/AdminSettingsConsole';
import { setMikaActiveTab, subscribeMikaNavigateTab } from '../../lib/mika-store';
import {
  playHoverTick,
  playClickPulse,
} from '../../lib/tactical-sfx';
import {
  subscribeAdminSession,
  clearAdminToken,
  getAdminSession,
  type AdminSessionInfo,
  type AdminClearanceRole,
} from '../../lib/api-client';
import {
  getAdminPreferences,
  updateAdminPreferences,
  subscribeAdminPreferences,
} from '../../lib/admin-settings-store';

export type AdminTab =
  | 'overview'
  | 'accounts'
  | 'competition'
  | 'instances'
  | 'moderation'
  | 'exceptions'
  | 'operators'
  | 'finance'
  | 'engagement'
  | 'comms'
  | 'compliance'
  | 'rules'
  | 'profile'
  | 'settings';

export interface TabDefinition {
  id: AdminTab;
  label: string;
  subLabel: string;
  icon: string;
  badge?: string;
  badgeType?: 'danger' | 'warning' | 'success' | 'sandbox' | 'live';
  groupName: string;
}

export const ADMIN_TABS: TabDefinition[] = [
  {
    id: 'overview',
    label: 'Tổng quan & Hàng đợi',
    subLabel: 'Bento 3D & Sự vụ khẩn',
    icon: '📊',
    badge: '4',
    badgeType: 'danger',
    groupName: 'ĐIỀU HÀNH & HỆ THỐNG',
  },
  {
    id: 'accounts',
    label: 'Tài khoản & Đội tuyển',
    subLabel: 'Người chơi, RBAC & Đội',
    icon: '👥',
    badge: '3',
    badgeType: 'warning',
    groupName: 'ĐIỀU HÀNH & HỆ THỐNG',
  },
  {
    id: 'competition',
    label: 'Game & Mẫu giải đấu',
    subLabel: 'Thể thức & cơ cấu thưởng',
    icon: '🏆',
    groupName: 'ĐIỀU HÀNH & HỆ THỐNG',
  },
  {
    id: 'instances',
    label: 'Lịch & Phê duyệt Giải',
    subLabel: 'Phê duyệt & khóa T-3h',
    icon: '📅',
    badge: '1',
    badgeType: 'warning',
    groupName: 'ĐIỀU HÀNH & HỆ THỐNG',
  },
  {
    id: 'moderation',
    label: 'Kiểm duyệt & Tranh chấp',
    subLabel: 'Xử lý L2 & duyệt kép',
    icon: '🛡️',
    badge: '2',
    badgeType: 'warning',
    groupName: 'GIÁM SÁT & TÀI CHÍNH',
  },
  {
    id: 'exceptions',
    label: 'Ngoại lệ & Sửa kết quả',
    subLabel: 'No-Show, Walkover & Bù trừ',
    icon: '⚖️',
    badge: '3',
    badgeType: 'danger',
    groupName: 'GIÁM SÁT & TÀI CHÍNH',
  },
  {
    id: 'operators',
    label: 'Trọng tài & Uy tín',
    subLabel: 'Hồ sơ & xếp hạng ca',
    icon: '🎖️',
    badge: '2',
    badgeType: 'warning',
    groupName: 'GIÁM SÁT & TÀI CHÍNH',
  },
  {
    id: 'finance',
    label: 'Tài chính & Sổ cái',
    subLabel: 'Sổ cái kép & đối soát',
    icon: '💳',
    badge: 'Δ=0',
    badgeType: 'success',
    groupName: 'GIÁM SÁT & TÀI CHÍNH',
  },
  {
    id: 'engagement',
    label: 'Mùa giải & Sự kiện',
    subLabel: 'BXH & quỹ thưởng mùa',
    icon: '🌟',
    groupName: 'HỆ SINH THÁI CẠNH TRANH',
  },
  {
    id: 'comms',
    label: 'Thông báo & Hỗ trợ',
    subLabel: 'Phát sóng khẩn & Kháng cáo',
    icon: '📢',
    badge: '4',
    badgeType: 'danger',
    groupName: 'HỆ SINH THÁI CẠNH TRANH',
  },
  {
    id: 'compliance',
    label: 'Pháp chế & An toàn',
    subLabel: 'Cổng kiểm soát & ngắt khẩn',
    icon: '🔒',
    badge: 'Sandbox',
    badgeType: 'sandbox',
    groupName: 'HỆ SINH THÁI CẠNH TRANH',
  },
  {
    id: 'rules',
    label: 'Nội quy & Điều khoản',
    subLabel: 'Quy chuẩn & lịch sử ký',
    icon: '📜',
    badge: 'Live',
    badgeType: 'live',
    groupName: 'HỆ SINH THÁI CẠNH TRANH',
  },
];

interface AdminShellProps {
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab, subTab?: string, focusId?: string) => void;
  children: React.ReactNode;
}

export function AdminShell({ activeTab, onTabChange, children }: AdminShellProps) {
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>('18:00:00 UTC+7');
  const [layoutMode, setLayoutMode] = useState<'topbar' | 'sidebar'>('sidebar');
  // Floating Bubble Navigation Dock: collapsed into 1 top-left Logo Bubble by default; click to fan out vertical bubble column
  const [isBubbleNavOpen, setIsBubbleNavOpen] = useState<boolean>(false);
  const [logoPulseKey, setLogoPulseKey] = useState<number>(0);
  const [isBooting, setIsBooting] = useState<boolean>(true);
  const [bootInitialMode, setBootInitialMode] = useState<'auto' | 'force_full'>('auto');
  const [isTabLoading, setIsTabLoading] = useState<boolean>(false);
  const [showHologramStage, setShowHologramStage] = useState<boolean>(true);
  const [showBottomTicker, setShowBottomTicker] = useState<boolean>(true);
  const [autoCollapseBubbleOnSelect, setAutoCollapseBubbleOnSelect] = useState<boolean>(false);

  // Hydrate persisted preferences from localStorage & subscribe to live updates
  useEffect(() => {
    const applyPrefs = () => {
      const prefs = getAdminPreferences();
      setLayoutMode(prefs.layoutMode);
      setShowHologramStage(prefs.showHologramStage);
      setShowBottomTicker(prefs.showBottomTicker);
      setAutoCollapseBubbleOnSelect(prefs.autoCollapseBubbleOnSelect);
    };
    applyPrefs();

    const initialPrefs = getAdminPreferences();
    if (!initialPrefs.autoBootAiOnLoad && getAdminSession().authenticated) {
      setIsBooting(false);
    }

    return subscribeAdminPreferences(applyPrefs);
  }, []);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        playClickPulse();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Live in-memory Admin Session state
  const [session, setSession] = useState<AdminSessionInfo>({ authenticated: false });
  const [sessionRevision, setSessionRevision] = useState<number>(0);

  useEffect(() => {
    return subscribeAdminSession((nextSession) => {
      setSession((prev) => {
        if (
          prev.authenticated !== nextSession.authenticated ||
          prev.mfaVerifiedUntil !== nextSession.mfaVerifiedUntil ||
          prev.userId !== nextSession.userId
        ) {
          setSessionRevision((r) => r + 1);
        }
        return nextSession;
      });
    });
  }, []);

  const prevTabRef = useRef(activeTab);
  useEffect(() => {
    if (prevTabRef.current !== activeTab) {
      prevTabRef.current = activeTab;
      setIsTabLoading(true);
      const timer = setTimeout(() => setIsTabLoading(false), 320);
      return () => clearTimeout(timer);
    }
  }, [activeTab]);

  useEffect(() => {
    const container = document.querySelector('.admin-body');
    if (!container) return;

    let observer: IntersectionObserver | null = null;

    const attachScrollReveal = () => {
      const targets = container.querySelectorAll(
        '.kpi-card, .chart-card, .bento-chart-card, .column-card, .table-container, .audit-card, .panel-card, .action-card, .rules-section-card, .metric-box, .stat-banner, .detail-banner'
      );

      targets.forEach((el) => {
        if (!el.classList.contains('scroll-reveal')) {
          el.classList.add('scroll-reveal');
        }
      });

      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-revealed');
              observer?.unobserve(entry.target);
            }
          });
        },
        {
          root: container,
          rootMargin: '0px 0px -30px 0px',
          threshold: 0.05,
        }
      );

      const containerRect = container.getBoundingClientRect();
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= containerRect.bottom - 20) {
          el.classList.add('is-revealed');
        } else {
          observer?.observe(el);
        }
      });
    };

    const timer = setTimeout(attachScrollReveal, 80);

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, [activeTab, isBooting]);

  // Sync current active tab with root-mounted Mika Secretary without ever remounting Mika
  useEffect(() => {
    setMikaActiveTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    return subscribeMikaNavigateTab((tab) => {
      onTabChange(tab as AdminTab);
    });
  }, [onTabChange]);

  const toggleLayoutMode = () => {
    const next = layoutMode === 'topbar' ? 'sidebar' : 'topbar';
    setLayoutMode(next);
    updateAdminPreferences({ layoutMode: next });
  };

  const handleToggleHologramStage = (enabled: boolean) => {
    setShowHologramStage(enabled);
    updateAdminPreferences({ showHologramStage: enabled });
  };

  const handleToggleBottomTicker = (enabled: boolean) => {
    setShowBottomTicker(enabled);
    updateAdminPreferences({ showBottomTicker: enabled });
  };

  const displayAdminName = session.authenticated ? session.username || session.email || 'Admin' : 'Hoàng Nam';
  const displayAdminInitials =
    displayAdminName
      .split(/[\s._-]+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'HN';
  const displayRoleLabel = session.authenticated
    ? session.mfaScope
      ? `${session.mfaScope} • MFA`
      : 'MASTER COMMANDER'
    : 'TIER-0 • MASTER';

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      setCurrentTime(`${hours}:${minutes}:${seconds} UTC+7`);
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentTabDef: TabDefinition =
    activeTab === 'profile'
      ? {
          id: 'profile',
          label: 'Hồ sơ Chỉ huy Master',
          subLabel: 'Định danh Tier-0, chữ ký số kép & bảo mật FIDO2',
          icon: '👑',
          groupName: 'HỆ THỐNG',
        }
      : activeTab === 'settings'
        ? {
            id: 'settings',
            label: 'Cài đặt & Điều khiển Hệ thống',
            subLabel: 'Nhạc nền BGM, âm thanh FX, bố cục, TV Mode & AI Core',
            icon: '⚙️',
            groupName: 'HỆ THỐNG',
          }
        : ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];

  // Role-based Permission Filtering (RBAC) for Navigation Tabs
  const activeRole: AdminClearanceRole = session.clearanceRole || 'SUPREME_MASTER';
  const ROLE_ALLOWED_TABS: Record<AdminClearanceRole, AdminTab[]> = {
    SUPREME_MASTER: [
      'overview',
      'accounts',
      'competition',
      'instances',
      'moderation',
      'exceptions',
      'operators',
      'finance',
      'engagement',
      'comms',
      'compliance',
      'rules',
    ],
    TREASURY_STAFF: ['overview', 'exceptions', 'finance', 'engagement', 'comms'],
    OPERATOR_REVIEWER: ['overview', 'accounts', 'competition', 'instances', 'moderation', 'exceptions', 'operators', 'comms'],
    RULES_ADMIN: ['overview', 'comms', 'compliance', 'rules'],
  };
  const visibleAdminTabs = ADMIN_TABS.filter((t) =>
    ROLE_ALLOWED_TABS[activeRole]?.includes(t.id)
  );
  const isTabAuthorized =
    activeTab === 'profile' ||
    activeTab === 'settings' ||
    Boolean(ROLE_ALLOWED_TABS[activeRole]?.includes(activeTab));

  const renderNavButton = (tab: TabDefinition, idx: number) => {
    const isActive = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        style={{ '--bubble-idx': idx + 1 } as React.CSSProperties}
        className={`admin-nav-item collapsed-item per-item-expand bubble-nav-node ${isActive ? 'active' : ''}`}
        onMouseEnter={playHoverTick}
        onClick={() => {
          playClickPulse();
          if (autoCollapseBubbleOnSelect) {
            setIsBubbleNavOpen(false);
          }
          onTabChange(tab.id);
        }}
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
            <span className={`badge-count ${tab.badgeType || ''}`}>{tab.badge}</span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className={[
        'admin-layout',
        layoutMode === 'topbar' ? 'layout-topbar' : 'layout-sidebar',
        'nav-is-collapsed',
        layoutMode === 'sidebar' && isBubbleNavOpen ? 'bubble-dock-expanded' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* =================================================================== */}
      {/* PROGRAMMATIC CYBER-HOLOGRAPHIC TVP TROPHY STAGE BACKGROUND          */}
      {/* =================================================================== */}
      {showHologramStage && (
        <div className="tvp-hologram-stage" aria-hidden="true">
          {/* Animated SVG Orbital Reactor Rings */}
          <svg className="tvp-orbital-svg" viewBox="0 0 900 900" fill="none">
            <defs>
              <radialGradient id="tvpCrimsonGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(255, 42, 75, 0.28)" />
                <stop offset="45%" stopColor="rgba(226, 232, 240, 0.07)" />
                <stop offset="100%" stopColor="rgba(5, 5, 8, 0)" />
              </radialGradient>
              <linearGradient id="tvpRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255, 42, 75, 0.62)" />
                <stop offset="50%" stopColor="rgba(226, 232, 240, 0.45)" />
                <stop offset="100%" stopColor="rgba(246, 196, 83, 0.38)" />
              </linearGradient>
            </defs>
            <circle cx="450" cy="450" r="390" fill="url(#tvpCrimsonGlow)" />
            <circle
              className="orbital-ring slow"
              cx="450"
              cy="450"
              r="350"
              stroke="url(#tvpRingGrad)"
              strokeWidth="1.2"
              strokeDasharray="18 14 6 14"
            />
            <circle
              className="orbital-ring reverse"
              cx="450"
              cy="450"
              r="285"
              stroke="rgba(226, 232, 240, 0.22)"
              strokeWidth="1"
              strokeDasharray="40 20"
            />
            <polygon
              className="orbital-hex"
              points="450,120 735,285 735,615 450,780 165,615 165,285"
              stroke="rgba(255, 42, 75, 0.24)"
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
      )}

      {/* =================================================================== */}
      {/* FLOATING BUBBLE NAVIGATION DOCK (Top-Left Logo Bubble Launcher)     */}
      {/* - Collapsed: Single glowing TVP Logo Bubble at top-left             */}
      {/* - Click Logo Bubble: Child bubbles cascade vertically downward      */}
      {/* - Click Logo Bubble again: Child bubbles retract back into Logo     */}
      {/* =================================================================== */}
      {layoutMode === 'sidebar' && (
        <aside
          className={`admin-sidebar collapsed per-item-dock bubble-floating-dock ${
            isBubbleNavOpen ? 'is-open' : 'is-closed'
          }`}
        >
          {/* Master Logo Bubble Trigger (Top-Left Anchor) */}
          <button
            type="button"
            className={`sidebar-brand per-item-brand bubble-master-trigger ${
              isBubbleNavOpen ? 'is-open' : ''
            }`}
            onMouseEnter={playHoverTick}
            onClick={() => {
              playClickPulse();
              setLogoPulseKey((k) => k + 1);
              setIsBubbleNavOpen((prev) => !prev);
            }}
            aria-expanded={isBubbleNavOpen}
            aria-label={isBubbleNavOpen ? 'Thu gọn menu bong bóng' : 'Mở menu bong bóng điều hướng'}
          >
            <div className={`brand-logo-glow tvp-img-badge bubble-logo-orb tvp-logo-reactor ${isBubbleNavOpen ? 'is-active' : ''}`}>
              {/* Click Shockwave Ripple */}
              {logoPulseKey > 0 && <span key={logoPulseKey} className="tvp-logo-ripple" aria-hidden="true" />}

              {/* Dual Orbital Energy Reactor Rings */}
              <svg className="tvp-logo-orbit-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <g className="tvp-orbit-cw">
                  <circle
                    cx="32"
                    cy="32"
                    r="29"
                    stroke="rgba(255, 42, 75, 0.85)"
                    strokeWidth="1.4"
                    strokeDasharray="18 11 5 11"
                  />
                  <circle cx="32" cy="3" r="2.1" fill="#fde08d" />
                  <circle cx="32" cy="61" r="1.8" fill="#ff2a4b" />
                </g>
                <g className="tvp-orbit-ccw">
                  <circle
                    cx="32"
                    cy="32"
                    r="25.2"
                    stroke="rgba(253, 224, 141, 0.62)"
                    strokeWidth="1"
                    strokeDasharray="11 15"
                  />
                </g>
              </svg>

              {/* Core Trophy Orb + Glass Specular Sweep */}
              <span className="tvp-logo-core-wrap" data-tvp-logo-anchor="true">
                <img
                  src="/images/tvp-logo.jpg"
                  alt="TVP Logo"
                  className="brand-logo-img"
                />
                <span className="tvp-logo-sheen" aria-hidden="true" />
              </span>

              {/* Sleek Obsidian-Crimson Rotating Chevron Indicator */}
              <span className={`bubble-orbit-indicator ${isBubbleNavOpen ? 'open' : ''}`} aria-hidden="true">
                <svg width="9" height="9" viewBox="0 0 12 12" fill="none" className="tvp-chevron-svg">
                  <path
                    d="M2.5 4.25L6 7.75L9.5 4.25"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
          </button>

          {/* Vertical Cascading Bubble Stream */}
          <div className={`bubble-cascade-stream ${isBubbleNavOpen ? 'is-open' : 'is-closed'}`}>
            {/* Navigation Bubbles filtered by Master/Role Clearance */}
            <nav className="admin-nav bubble-nav-list">
              {visibleAdminTabs.map((tab, idx) => renderNavButton(tab, idx))}
            </nav>

            {/* System Settings Bubble */}
            <button
              type="button"
              style={{ '--bubble-idx': visibleAdminTabs.length + 1, cursor: 'pointer' } as React.CSSProperties}
              className={`admin-sidebar-footer per-item-footer bubble-nav-node ${
                activeTab === 'settings' ? 'active' : ''
              }`}
              onMouseEnter={playHoverTick}
              onClick={() => {
                playClickPulse();
                onTabChange('settings');
              }}
              aria-label="Cài đặt & Điều khiển Hệ thống"
            >
              <div className="footer-collapsed-indicator">
                <span className="nav-icon">⚙️</span>
              </div>
              <div className="nav-item-expand-capsule footer-capsule">
                <div className="capsule-texts">
                  <span className="capsule-title">Cài đặt & Điều khiển Hệ thống</span>
                  <span className="capsule-sub">Nhạc nền BGM • Âm thanh FX • TV Mode • AI Core</span>
                </div>
              </div>
            </button>
          </div>
        </aside>
      )}

      {/* Main Container */}
      <div className="admin-main">
        {isTabLoading && (
          <div className="tab-laser-loader">
            <div className="tab-laser-beam" />
          </div>
        )}

        {/* Top Header — Breadcrumb on Left; Clock -> Master Profile Bubble on Right (from right to left: Profile then Clock) */}
        <header className="admin-header">
          {layoutMode === 'topbar' ? (
            <div className="topbar-brand-group">
              <div className="brand-logo-glow tvp-img-badge tvp-logo-reactor tvp-logo-topbar-box">
                <svg className="tvp-logo-orbit-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                  <g className="tvp-orbit-cw">
                    <circle
                      cx="32"
                      cy="32"
                      r="29"
                      stroke="rgba(255, 42, 75, 0.85)"
                      strokeWidth="1.4"
                      strokeDasharray="18 11 5 11"
                    />
                    <circle cx="32" cy="3" r="2.1" fill="#fde08d" />
                  </g>
                  <g className="tvp-orbit-ccw">
                    <circle
                      cx="32"
                      cy="32"
                      r="25.2"
                      stroke="rgba(253, 224, 141, 0.6)"
                      strokeWidth="1"
                      strokeDasharray="11 15"
                    />
                  </g>
                </svg>
                <span className="tvp-logo-core-wrap" data-tvp-logo-anchor="true">
                  <img
                    src="/images/tvp-logo.jpg"
                    alt="TVP Logo"
                    className="brand-logo-img"
                  />
                  <span className="tvp-logo-sheen" aria-hidden="true" />
                </span>
              </div>
              <div className="tvp-brand-lockup">
                <div className="tvp-brand-top-row">
                  <span className="tvp-brand-wordmark" data-text="TVP">TVP</span>
                  <span className="tvp-brand-os-pill">COMMAND OS</span>
                </div>
                <div className="tvp-brand-sub-row">
                  <span className="tvp-brand-live-dot" aria-hidden="true" />
                  <span className="tvp-brand-subtext">TOURNAMENT PLATFORM</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="header-breadcrumbs">
              <div className="tvp-brand-lockup">
                <div className="tvp-brand-top-row">
                  <span className="tvp-brand-wordmark" data-text="TVP">TVP</span>
                  <span className="tvp-brand-os-pill">COMMAND OS</span>
                </div>
                <div className="tvp-brand-sub-row">
                  <span className="tvp-brand-live-dot" aria-hidden="true" />
                  <span className="tvp-brand-subtext">TOURNAMENT PLATFORM</span>
                </div>
              </div>
              <span className="tvp-crumb-slash" aria-hidden="true" />
              <span className="crumb-active">
                {currentTabDef.icon} {currentTabDef.label}
              </span>
              <HelpPopover
                title={currentTabDef.label}
                summary={currentTabDef.subLabel}
                bullets={[
                  'Bong bóng Logo góc trên bên trái: Bấm để đóng/mở chuỗi bong bóng điều hướng dọc.',
                  'Góc trên bên phải: Nút Hồ sơ Chỉ huy Master (ngoài cùng bên phải) và Đồng hồ máy chủ thời gian thực.',
                  'Tổ hợp phím Ctrl + K: Mở nhanh bảng điều khiển lệnh toàn cục.',
                ]}
              />
            </div>
          )}

          {/* Right Header: From right to left -> [Master Profile Button] then [Server Clock] */}
          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="system-clock font-mono" title="Giờ máy chủ đồng bộ thời gian thực">
              <span className="clock-live-dot" />
              <span>{currentTime}</span>
            </div>

            <button
              type="button"
              className={`header-master-profile-trigger ${activeTab === 'profile' ? 'active' : ''}`}
              onMouseEnter={playHoverTick}
              onClick={() => {
                playClickPulse();
                onTabChange('profile');
              }}
              aria-label="Hồ sơ Chỉ huy Master"
            >
              <div className="header-profile-capsule">
                <div className="capsule-texts">
                  <span className="admin-name">{displayAdminName} (Hồ sơ Master)</span>
                  <span className="admin-role-badge">{displayRoleLabel}</span>
                </div>
              </div>
              <div className="admin-avatar">
                <span>{displayAdminInitials}</span>
                <span className="mfa-badge">👑</span>
              </div>
            </button>
          </div>
        </header>

        {/* TOPBAR MODE: Hover-Expandable Horizontal Icon Bar */}
        {layoutMode === 'topbar' && (
          <nav className="topbar-nav-bar">
            <div className="topbar-nav-scroll">
              {visibleAdminTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`topbar-nav-btn icon-only ${activeTab === tab.id ? 'active' : ''}`}
                  onMouseEnter={playHoverTick}
                  onClick={() => {
                    playClickPulse();
                    onTabChange(tab.id);
                  }}
                  title={`${tab.label} — ${tab.subLabel}`}
                >
                  <span className="topbar-nav-icon">{tab.icon}</span>
                  <span className="topbar-nav-label">{tab.label}</span>
                  {tab.badge && (
                    <span className={`badge-count ${tab.badgeType || ''}`}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
              <button
                type="button"
                className={`topbar-nav-btn icon-only ${activeTab === 'settings' ? 'active' : ''}`}
                onMouseEnter={playHoverTick}
                onClick={() => {
                  playClickPulse();
                  onTabChange('settings');
                }}
                title="Cài đặt & Điều khiển Hệ thống"
              >
                <span className="topbar-nav-icon">⚙️</span>
                <span className="topbar-nav-label">Cài đặt</span>
              </button>
            </div>
          </nav>
        )}

        {/* Tab Body */}
        <main key={sessionRevision} className="admin-body">
          {activeTab === 'profile' ? (
            <MasterProfileConsole
              session={session}
              onTriggerAiReverify={() => {
                clearAdminToken();
                setBootInitialMode('force_full');
                setIsBooting(true);
              }}
              onOpenSettings={() => onTabChange('settings')}
            />
          ) : activeTab === 'settings' ? (
            <AdminSettingsConsole
              layoutMode={layoutMode}
              onToggleLayoutMode={toggleLayoutMode}
              onTriggerAiCore={() => {
                clearAdminToken();
                setBootInitialMode('force_full');
                setIsBooting(true);
              }}
              onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
              showHologramStage={showHologramStage}
              onToggleHologramStage={handleToggleHologramStage}
              showBottomTicker={showBottomTicker}
              onToggleBottomTicker={handleToggleBottomTicker}
            />
          ) : !isTabAuthorized ? (
            <section className="rbac-denied-panel" role="alert">
              <div className="rbac-denied-code">403 • ACCESS DENIED • RBAC GUARD</div>
              <h2>Không Đủ Thẩm Quyền Truy Cập Phân Hệ</h2>
              <p>
                Phiên hiện tại đang sử dụng cấp phân quyền{' '}
                <strong className="font-mono" style={{ color: '#fb7185' }}>
                  {activeRole}
                </strong>
                , không bao gồm quyền truy cập trực tiếp vào phân hệ{' '}
                <strong>
                  {currentTabDef.icon} {currentTabDef.label}
                </strong>
                . Vui lòng chuyển về trang Tổng Quan hoặc xác thực lại với cấp quyền phù hợp.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    playClickPulse();
                    onTabChange('overview');
                  }}
                >
                  ← Quay về Tổng Quan
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    clearAdminToken();
                    setBootInitialMode('force_full');
                    setIsBooting(true);
                  }}
                >
                  🔐 Xác thực lại phân quyền
                </button>
              </div>
            </section>
          ) : (
            children
          )}
        </main>

        {/* Live Esports Real-Time Ticker Bar at Bottom */}
        {showBottomTicker && <LiveEsportsTicker onNavigateTab={onTabChange} />}
      </div>

      {/* Slide-Over Quick Inspector Drawer */}
      <QuickInspectorDrawer onNavigateTab={onTabChange} />

      {/* Global Ctrl+K Command Palette Modal */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectTab={onTabChange}
        allowedTabs={ROLE_ALLOWED_TABS[activeRole]}
        onTriggerHudBoot={() => {
          clearAdminToken();
          setBootInitialMode('force_full');
          setIsBooting(true);
        }}
        onToggleLayout={toggleLayoutMode}
      />

      {isBooting && (
        <AdminBootSequence
          initialMode={bootInitialMode}
          onComplete={() => {
            setIsBooting(false);
          }}
        />
      )}
    </div>
  );
}
