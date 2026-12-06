'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ADMIN_TABS, type AdminTab } from '../layout/AdminShell';
import {
  QUICK_INSPECTOR_PRESETS,
  openQuickInspector,
  toggleTvBroadcastMode,
  getAdminHudState,
} from '../../lib/admin-hud-bus';
import {
  playClickPulse,
  playHoverTick,
  isTacticalSoundEnabled,
  setTacticalSoundEnabled,
} from '../../lib/tactical-sfx';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: AdminTab) => void;
  onTriggerHudBoot: () => void;
  onToggleLayout: () => void;
  allowedTabs?: AdminTab[];
}

interface CommandOption {
  id: string;
  group: string;
  icon: string;
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'danger' | 'warning' | 'cyan' | 'green';
  requiredTab?: AdminTab;
  onExecute: () => void;
}

export function CommandPaletteModal({
  isOpen,
  onClose,
  onSelectTab,
  onTriggerHudBoot,
  onToggleLayout,
  allowedTabs,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const hudState = getAdminHudState();
  const soundOn = isTacticalSoundEnabled();

  const rawCommands: CommandOption[] = [
    // Urgent Queue Quick Inspector Actions
    {
      id: 'cmd-inst-101',
      group: 'XỬ LÝ NHANH SỰ VỤ NÓNG (SLIDE-OVER INSPECTOR)',
      icon: '🚨',
      title: 'Duyệt Giải Đấu #INST-LQ-101 (16/16 Đội sẵn sàng)',
      subtitle: 'Mở ngăn kéo phê duyệt nhanh ngay tại chỗ • Quỹ 4,000 V',
      badge: 'T-4h 15m',
      badgeTone: 'danger',
      requiredTab: 'instances',
      onExecute: () => {
        onSelectTab('overview');
        openQuickInspector(QUICK_INSPECTOR_PRESETS['INST-LQ-101']);
      },
    },
    {
      id: 'cmd-usr-7821',
      group: 'XỬ LÝ NHANH SỰ VỤ NÓNG (SLIDE-OVER INSPECTOR)',
      icon: '🛡️',
      title: 'Ký Duyệt Kép Khóa Vĩnh Viễn #USR-7821 (DragonSlayer)',
      subtitle: 'Maker-Checker Super Admin • Hồ sơ OCR & Hash bằng chứng',
      badge: 'DUYỆT KÉP',
      badgeTone: 'warning',
      requiredTab: 'moderation',
      onExecute: () => {
        onSelectTab('overview');
        openQuickInspector(QUICK_INSPECTOR_PRESETS['USR-7821']);
      },
    },
    {
      id: 'cmd-dispute-l2',
      group: 'XỬ LÝ NHANH SỰ VỤ NÓNG (SLIDE-OVER INSPECTOR)',
      icon: '⚖️',
      title: 'Phán Quyết Tranh Chấp L2 #M-LQ-101-R16-04 (Flash vs Phoenix)',
      subtitle: 'Xem log ping phòng đấu và chốt tỷ số cưỡng chế 2-1',
      badge: 'SLA 12m',
      badgeTone: 'cyan',
      requiredTab: 'moderation',
      onExecute: () => {
        onSelectTab('overview');
        openQuickInspector(QUICK_INSPECTOR_PRESETS['M-LQ-101-R16-04']);
      },
    },
    {
      id: 'cmd-payout-batch',
      group: 'XỬ LÝ NHANH SỰ VỤ NÓNG (SLIDE-OVER INSPECTOR)',
      icon: '💳',
      title: 'Giải Ngân Lô Thưởng #PAY-20261013 (Liên Quân Cup #100)',
      subtitle: 'Đối soát Sổ cái kép Δ = 0.00 V • Chi trả 740 V tức thì',
      badge: 'Δ = 0.00 V',
      badgeTone: 'green',
      requiredTab: 'finance',
      onExecute: () => {
        onSelectTab('overview');
        openQuickInspector(QUICK_INSPECTOR_PRESETS['PAY-20261013']);
      },
    },
    // System & Broadcast Commands
    {
      id: 'cmd-tv-mode',
      group: 'CHẾ ĐỘ TRÌNH CHIẾU & ĐIỀU KHIỂN HUD',
      icon: '📺',
      title: hudState.tvBroadcastMode
        ? 'Tắt Chế Độ TV Broadcast / Wallboard NOC'
        : 'Bật Chế Độ TV Broadcast / Wallboard NOC (Tự động xoay vòng biểu đồ)',
      subtitle: 'Tự động phóng chi tiết từng biểu đồ mỗi 10 giây cho màn hình trung tâm chỉ huy',
      badge: hudState.tvBroadcastMode ? 'ĐANG BẬT' : 'WALLBOARD',
      badgeTone: 'cyan',
      onExecute: () => {
        onSelectTab('overview');
        toggleTvBroadcastMode();
      },
    },
    {
      id: 'cmd-sound-fx',
      group: 'CHẾ ĐỘ TRÌNH CHIẾU & ĐIỀU KHIỂN HUD',
      icon: soundOn ? '🔊' : '🔇',
      title: soundOn ? 'Tắt Âm Thanh Tương Tác Cơ Học (Tactical Sound FX)' : 'Bật Âm Thanh Tương Tác Cơ Học (Tactical Sound FX)',
      subtitle: 'Hiệu ứng âm thanh Web Audio Synthesizer khi di chuột, mở biểu đồ và ký duyệt',
      badge: soundOn ? 'SOUND ON' : 'MUTED',
      badgeTone: soundOn ? 'green' : 'warning',
      onExecute: () => {
        setTacticalSoundEnabled(!soundOn);
      },
    },
    {
      id: 'cmd-layout-switch',
      group: 'CHẾ ĐỘ TRÌNH CHIẾU & ĐIỀU KHIỂN HUD',
      icon: '🖥️',
      title: 'Chuyển Đổi Bố Cục Điều Hướng (Sidebar Dọc ↔ Topbar Ngang)',
      subtitle: 'Tự động thu gọn thành biểu tượng và bung mượt khi rê chuột',
      onExecute: () => {
        onToggleLayout();
      },
    },
    {
      id: 'cmd-hud-boot',
      group: 'CHẾ ĐỘ TRÌNH CHIẾU & ĐIỀU KHIỂN HUD',
      icon: '⚡',
      title: 'Kích Hoạt Trình Khởi Động Reactor TVP Esports HUD',
      subtitle: 'Chạy hiệu ứng quét hệ thống và kiểm toán Sổ cái kép',
      onExecute: () => {
        onTriggerHudBoot();
      },
    },
    // Navigation Tabs (filtered by RBAC allowedTabs when provided)
    ...ADMIN_TABS.filter((t) => !allowedTabs || allowedTabs.includes(t.id)).map((t): CommandOption => ({
      id: `nav-${t.id}`,
      group: 'ĐIỀU HƯỚNG PHÂN HỆ QUẢN TRỊ',
      icon: t.icon,
      title: `Đi tới: ${t.label}`,
      subtitle: `${t.groupName} • ${t.subLabel}`,
      badge: t.badge,
      badgeTone:
        t.badgeType === 'danger'
          ? 'danger'
          : t.badgeType === 'warning'
          ? 'warning'
          : t.badgeType === 'success'
          ? 'green'
          : 'cyan',
      requiredTab: t.id,
      onExecute: () => onSelectTab(t.id),
    })),
  ];

  const allCommands: CommandOption[] = rawCommands.filter(
    (cmd) => !cmd.requiredTab || !allowedTabs || allowedTabs.includes(cmd.requiredTab)
  );

  const normalizedQuery = query.trim().toLowerCase();
  const filteredCommands = normalizedQuery
    ? allCommands.filter(
        (cmd) =>
          cmd.title.toLowerCase().includes(normalizedQuery) ||
          cmd.subtitle.toLowerCase().includes(normalizedQuery) ||
          cmd.group.toLowerCase().includes(normalizedQuery)
      )
    : allCommands;

  useEffect(() => {
    setSelectedIndex(0);
  }, [normalizedQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        playHoverTick();
        setSelectedIndex((prev) =>
          filteredCommands.length > 0 ? (prev + 1) % filteredCommands.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        playHoverTick();
        setSelectedIndex((prev) =>
          filteredCommands.length > 0
            ? (prev - 1 + filteredCommands.length) % filteredCommands.length
            : 0
        );
      } else if (e.key === 'Enter' && filteredCommands[selectedIndex]) {
        e.preventDefault();
        playClickPulse();
        filteredCommands[selectedIndex].onExecute();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, onClose]);

  if (!isOpen) return null;

  // Group filtered commands for clean presentation
  const groups = Array.from(new Set(filteredCommands.map((c) => c.group)));

  let runningIdx = -1;

  return (
    <div className="cmd-palette-backdrop" onClick={onClose}>
      <div className="cmd-palette-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-palette-search-bar">
          <span className="cmd-search-icon">⌘</span>
          <input
            ref={inputRef}
            type="text"
            className="cmd-search-input"
            placeholder="Nhập mã giải (#INST-LQ-101), tên tuyển thủ, lệnh TV Mode hoặc tên trang..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="cmd-esc-hint">ESC để đóng</span>
        </div>

        <div className="cmd-palette-body">
          {filteredCommands.length === 0 ? (
            <div className="cmd-empty-state">
              Không tìm thấy lệnh hoặc sự vụ khớp với từ khóa <strong>&ldquo;{query}&rdquo;</strong>
            </div>
          ) : (
            groups.map((grp) => {
              const items = filteredCommands.filter((c) => c.group === grp);
              return (
                <div key={grp} className="cmd-group-block">
                  <div className="cmd-group-header">{grp}</div>
                  {items.map((item) => {
                    runningIdx += 1;
                    const idx = runningIdx;
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`cmd-item-row ${isSelected ? 'selected' : ''}`}
                        onMouseEnter={() => {
                          setSelectedIndex(idx);
                          playHoverTick();
                        }}
                        onClick={() => {
                          playClickPulse();
                          item.onExecute();
                          onClose();
                        }}
                      >
                        <span className="cmd-item-icon">{item.icon}</span>
                        <div className="cmd-item-texts">
                          <span className="cmd-item-title">{item.title}</span>
                          <span className="cmd-item-sub">{item.subtitle}</span>
                        </div>
                        {item.badge && (
                          <span className={`cmd-item-badge ${item.badgeTone || 'cyan'}`}>
                            {item.badge}
                          </span>
                        )}
                        <span className="cmd-item-enter">↵</span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="cmd-palette-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> Di chuyển</span>
          <span><kbd>Enter</kbd> Thực thi ngay</span>
          <span><kbd>Ctrl + K</kbd> Mở nhanh mọi nơi</span>
        </div>
      </div>
    </div>
  );
}

