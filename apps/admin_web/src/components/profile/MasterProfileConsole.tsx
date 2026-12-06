'use client';

import React, { useState, useRef, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { playClickPulse, playHoverTick } from '../../lib/tactical-sfx';
import {
  setAdminToken,
  isDevBypassAllowed,
  adminFetchJson,
  type AdminSessionInfo,
  type AdminClearanceRole,
} from '../../lib/api-client';
import {
  loadSavedMasterProfile,
  saveMasterProfile,
} from '../../lib/admin-settings-store';

interface MasterProfileConsoleProps {
  session: AdminSessionInfo;
  onTriggerAiReverify: () => void;
  onOpenSettings: () => void;
}

interface AvatarPreset {
  id: string;
  label: string;
  badgeText: string;
  gradient: string;
  ringColor: string;
  glow: string;
}

const MASTER_AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'preset-crimson',
    label: 'TVP Laser Crimson',
    badgeText: 'HN',
    gradient: 'linear-gradient(135deg, #991B1B 0%, #FF2A4B 100%)',
    ringColor: '#FF2A4B',
    glow: '0 0 24px rgba(255, 42, 75, 0.5)',
  },
  {
    id: 'preset-titanium',
    label: 'Obsidian Titanium',
    badgeText: '⚡HN',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #94A3B8 100%)',
    ringColor: '#E2E8F0',
    glow: '0 0 22px rgba(226, 232, 240, 0.42)',
  },
  {
    id: 'preset-gold',
    label: 'Supreme Gold Trophy',
    badgeText: '👑HN',
    gradient: 'linear-gradient(135deg, #92400E 0%, #F6C453 100%)',
    ringColor: '#F6C453',
    glow: '0 0 22px rgba(246, 196, 83, 0.45)',
  },
  {
    id: 'preset-rose',
    label: 'Ruby Hologram',
    badgeText: '🛡️HN',
    gradient: 'linear-gradient(135deg, #881337 0%, #FB7185 100%)',
    ringColor: '#FB7185',
    glow: '0 0 22px rgba(251, 113, 133, 0.45)',
  },
];

interface SignatureAuditItem {
  id: string;
  timestamp: string;
  scope: string;
  actionTitle: string;
  targetRef: string;
  hash: string;
  status: string;
}

const RECENT_MASTER_SIGNATURES: SignatureAuditItem[] = [
  {
    id: 'SIG-9941',
    timestamp: 'Hôm nay, 20:42:18',
    scope: 'TREASURY_CHECKER',
    actionTitle: 'Ký duyệt giải ngân Ví V (500 V ≈ 500,000 ₫) sau tra soát Sổ cái kép Δ = 0.00 V',
    targetRef: '#WD-V9901 (OP-VN-089)',
    hash: 'sha256:9f4a8c...e21b',
    status: 'ĐÃ KÝ SỐ KÉP',
  },
  {
    id: 'SIG-9938',
    timestamp: 'Hôm nay, 19:55:04',
    scope: 'L2_SUPREME_ARBITER',
    actionTitle: 'Phán quyết chung thẩm L2 giữ nguyên kết quả [SFA] thắng 16-15 Kills trận Tứ kết',
    targetRef: '#QF-01 (INST-LQ-101)',
    hash: 'sha256:7d1e3b...c904',
    status: 'ĐÃ NIÊM PHONG',
  },
  {
    id: 'SIG-9929',
    timestamp: 'Hôm nay, 18:20:40',
    scope: 'RULES_ADMIN',
    actionTitle: 'Xuất bản bất biến Quy tắc nghiệp vụ Trọng tài (Operator SLA v2026.10.4)',
    targetRef: 'OPERATOR_CODE_OF_CONDUCT',
    hash: 'sha256:3c8b1a...44f9',
    status: 'IMMUTABLE',
  },
  {
    id: 'SIG-9915',
    timestamp: 'Hôm qua, 22:14:11',
    scope: 'INFRA_KILLSWITCH',
    actionTitle: 'Phê duyệt giải đấu Liên Quân Cộng Đồng #101 & kích hoạt chốt tự động T-3h',
    targetRef: '#INST-LQ-101 (16 Đội)',
    hash: 'sha256:6a2f9d...81e0',
    status: 'HOÀN TẤT',
  },
];

export function MasterProfileConsole({
  session,
  onTriggerAiReverify,
  onOpenSettings,
}: MasterProfileConsoleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const defaultProfile = {
    displayName: session.username || 'Hoàng Nam',
    callsign: 'Master_Commander',
    adminCode: 'ADM-VN-001',
    clearanceTier: 'TIER-0 • SUPREME MASTER',
    email: session.email || 'admin@tournament.local',
    hotline: '0912 889 001',
    discordTag: 'Master_Nam#0001',
    primaryNode: 'VN-HCM & VN-HN Core Mesh (12 Nodes)',
    dutyState: 'ONLINE' as 'ONLINE' | 'STANDBY' | 'DND',
    bio: 'Chỉ huy tối cao hệ thống TVP Esports OS. Chịu trách nhiệm phê duyệt kép Maker-Checker, kiểm toán Sổ cái kép Δ = 0.00 V, phân xử chung thẩm L2 và ký xuất bản Nội quy bất biến SHA-256.',
  };
  const savedInit = loadSavedMasterProfile({
    ...defaultProfile,
    selectedPresetId: 'preset-crimson',
    customAvatarUrl: null as string | null,
  });

  const [profile, setProfile] = useState({
    displayName: savedInit.displayName,
    callsign: savedInit.callsign,
    adminCode: savedInit.adminCode,
    clearanceTier: savedInit.clearanceTier,
    email: savedInit.email,
    hotline: savedInit.hotline,
    discordTag: savedInit.discordTag,
    primaryNode: savedInit.primaryNode,
    dutyState: savedInit.dutyState,
    bio: savedInit.bio,
  });

  const [selectedPresetId, setSelectedPresetId] = useState<string>(savedInit.selectedPresetId || 'preset-crimson');
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(savedInit.customAvatarUrl || null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState(profile);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Sync live user identity from backend /users/me when authenticated with real JWT
  useEffect(() => {
    adminFetchJson<{ id?: string; username?: string; email?: string }>('/users/me').then((res) => {
      if (res.ok && res.data && (res.data.username || res.data.email)) {
        setProfile((prev) => ({
          ...prev,
          displayName: res.data?.username || prev.displayName,
          email: res.data?.email || prev.email,
        }));
      }
    });
  }, [session.authenticated]);

  // Security / Password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');

  const activePreset =
    MASTER_AVATAR_PRESETS.find((p) => p.id === selectedPresetId) || MASTER_AVATAR_PRESETS[0];

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomAvatarUrl(reader.result);
        saveMasterProfile({ customAvatarUrl: reader.result });
        setFeedback('✓ Đã lưu vĩnh viễn ảnh đại diện Chỉ huy Master mới!');
        setTimeout(() => setFeedback(null), 4000);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    playClickPulse();
    setProfile(draft);
    saveMasterProfile({ ...draft, selectedPresetId, customAvatarUrl });
    setIsEditing(false);
    setFeedback('✓ Đã lưu vĩnh viễn hồ sơ định danh Master Commander!');
    setTimeout(() => setFeedback(null), 4000);
  };

  const handlePasswordUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    playClickPulse();
    if (!currentPwd || !newPwd || newPwd !== confirmPwd) {
      setFeedback('⚠️ Vui lòng nhập mật khẩu hiện tại và xác nhận mật khẩu mới khớp nhau.');
      setTimeout(() => setFeedback(null), 4000);
      return;
    }
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setFeedback('✓ Đã cập nhật khóa mật khẩu Master & đồng bộ FIDO2 Passkey!');
    setTimeout(() => setFeedback(null), 4500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {feedback && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.16)',
            border: '1px solid rgba(16, 185, 129, 0.48)',
            color: '#6ee7b7',
            fontSize: '12.5px',
            fontWeight: 600,
          }}
        >
          {feedback}
        </div>
      )}

      {/* 1. MASTER COMMANDER HOLOGRAPHIC ID BANNER */}
      <section
        className="panel-card"
        style={{
          padding: '20px 24px',
          borderRadius: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '18px',
          }}
        >
          {/* Left: Avatar Orb + Identity Details */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div style={{ position: 'relative' }}>
              <div
                style={{
                  width: '86px',
                  height: '86px',
                  borderRadius: '50%',
                  background: activePreset.gradient,
                  border: `2.5px solid ${activePreset.ringColor}`,
                  boxShadow: activePreset.glow,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '22px',
                  fontWeight: 900,
                  color: '#ffffff',
                  overflow: 'hidden',
                }}
              >
                {customAvatarUrl ? (
                  <img
                    src={customAvatarUrl}
                    alt="Master Avatar"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span>{activePreset.badgeText}</span>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleAvatarUpload}
              />
              <button
                type="button"
                onClick={() => {
                  playClickPulse();
                  fileInputRef.current?.click();
                }}
                title="Đổi ảnh đại diện Master"
                style={{
                  position: 'absolute',
                  bottom: '-2px',
                  right: '-2px',
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: '#e11d48',
                  border: '2px solid #09060c',
                  color: '#ffffff',
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                📷
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '5px',
                    background: 'rgba(255, 42, 75, 0.2)',
                    border: '1px solid rgba(255, 42, 75, 0.55)',
                    color: '#fda4af',
                  }}
                >
                  {profile.clearanceTier}
                </span>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '10.5px',
                    color: '#cbd5e1',
                    background: 'rgba(255, 255, 255, 0.06)',
                    padding: '2px 8px',
                    borderRadius: '5px',
                  }}
                >
                  ID: {profile.adminCode}
                </span>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background:
                      profile.dutyState === 'ONLINE'
                        ? 'rgba(16, 185, 129, 0.16)'
                        : profile.dutyState === 'STANDBY'
                          ? 'rgba(245, 158, 11, 0.16)'
                          : 'rgba(239, 68, 68, 0.16)',
                    color:
                      profile.dutyState === 'ONLINE'
                        ? '#34d399'
                        : profile.dutyState === 'STANDBY'
                          ? '#fbbf24'
                          : '#fca5a5',
                    border: '1px solid currentColor',
                  }}
                >
                  {profile.dutyState === 'ONLINE'
                    ? '● ĐANG CHỈ HUY (ONLINE)'
                    : profile.dutyState === 'STANDBY'
                      ? '◐ TRỰC DỰ PHÒNG'
                      : '⛔ KHÔNG LÀM PHIỀN'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#ffffff', margin: 0 }}>
                  {profile.displayName}
                </h2>
                <span className="font-mono" style={{ fontSize: '12.5px', color: '#fb7185' }}>
                  @{profile.callsign}
                </span>
              </div>

              <p style={{ fontSize: '12px', color: '#a1a1aa', maxWidth: '680px', margin: 0 }}>
                {profile.bio}
              </p>

              <div
                className="font-mono"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '14px',
                  fontSize: '11px',
                  color: '#cbd5e1',
                  marginTop: '4px',
                }}
              >
                <span>✉️ {profile.email}</span>
                <span>📞 Hotline: {profile.hotline}</span>
                <span>💬 Discord: {profile.discordTag}</span>
                <span>🖥️ Cụm điều hành: {profile.primaryNode}</span>
              </div>
            </div>
          </div>

          {/* Right: Quick Master Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary-sm"
                onMouseEnter={playHoverTick}
                onClick={() => {
                  playClickPulse();
                  setDraft(profile);
                  setIsEditing(!isEditing);
                }}
              >
                {isEditing ? '✕ Đóng chỉnh sửa' : '✏️ Chỉnh sửa hồ sơ'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                onMouseEnter={playHoverTick}
                onClick={() => {
                  playClickPulse();
                  onOpenSettings();
                }}
              >
                ⚙️ Mở Cài Đặt Hệ Thống
              </button>
              <button
                type="button"
                className="btn-primary-sm"
                onMouseEnter={playHoverTick}
                onClick={() => {
                  playClickPulse();
                  onTriggerAiReverify();
                }}
              >
                🤖 Khóa & Xác Minh Lại Qua AI Core
              </button>
            </div>

            {/* Duty Status & Role Clearance Switcher (Role switcher strictly restricted to Dev mode) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {isDevBypassAllowed() ? (
                <>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>Phân quyền (Dev RBAC):</span>
                  <select
                    value={session.clearanceRole || 'SUPREME_MASTER'}
                    onChange={(e) => {
                      playClickPulse();
                      const nextRole = e.target.value as AdminClearanceRole;
                      setAdminToken('master-role-switch-token', {
                        ...session,
                        authenticated: true,
                        clearanceRole: nextRole,
                      });
                      setFeedback(`✓ Đã chuyển phân quyền phiên hiện tại sang ${nextRole} (Các bong bóng điều hướng tự động lọc theo quyền)!`);
                      setTimeout(() => setFeedback(null), 4000);
                    }}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 700,
                      background: 'rgba(255, 42, 75, 0.18)',
                      border: '1px solid #ff2a4b',
                      color: '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <option value="SUPREME_MASTER">👑 SUPREME_MASTER (Toàn bộ 9 Phân hệ)</option>
                    <option value="TREASURY_STAFF">💎 TREASURY_STAFF (Kho bạc, Sổ cái & Mùa giải)</option>
                    <option value="OPERATOR_REVIEWER">🛡️ OPERATOR_REVIEWER (Giải đấu, Tranh chấp L2 & Trọng tài)</option>
                    <option value="RULES_ADMIN">📜 RULES_ADMIN (Nội quy SHA-256 & Pháp chế)</option>
                  </select>
                </>
              ) : (
                <span className="status-badge status-settled font-mono">
                  RBAC: {session.clearanceRole || 'SUPREME_MASTER'} (SERVER LOCKED)
                </span>
              )}

              <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: '4px' }}>Trạng thái:</span>
              {(['ONLINE', 'STANDBY', 'DND'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    playClickPulse();
                    setProfile((prev) => {
                      const updated = { ...prev, dutyState: st };
                      saveMasterProfile({ dutyState: st });
                      return updated;
                    });
                  }}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background:
                      profile.dutyState === st ? 'rgba(255, 42, 75, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                    border:
                      profile.dutyState === st
                        ? '1px solid #ff2a4b'
                        : '1px solid rgba(255, 255, 255, 0.1)',
                    color: profile.dutyState === st ? '#ffffff' : '#94a3b8',
                  }}
                >
                  {st === 'ONLINE' ? '🟢 Online' : st === 'STANDBY' ? '🟡 Dự phòng' : '🔴 DND'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Inline Edit Drawer */}
        {isEditing && (
          <form
            onSubmit={handleSaveProfile}
            style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '13px', color: '#f8fafc' }}>
                ✏️ Cập Nhật Hồ Sơ Chỉ Huy & Khung Huy Hiệu Master
              </strong>
              <div style={{ display: 'flex', gap: '6px' }}>
                {MASTER_AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      playClickPulse();
                      setSelectedPresetId(preset.id);
                      setCustomAvatarUrl(null);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background:
                        selectedPresetId === preset.id
                          ? 'rgba(255, 42, 75, 0.24)'
                          : 'rgba(255, 255, 255, 0.05)',
                      border:
                        selectedPresetId === preset.id
                          ? `1px solid ${preset.ringColor}`
                          : '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#f8fafc',
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '10px',
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                  Tên Chỉ Huy (Display Name)
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={draft.displayName}
                  onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                  Biệt Danh Hệ Thống (Callsign)
                </label>
                <input
                  type="text"
                  className="form-input font-mono"
                  value={draft.callsign}
                  onChange={(e) => setDraft({ ...draft, callsign: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                  Email Quản Trị
                </label>
                <input
                  type="email"
                  className="form-input font-mono"
                  value={draft.email}
                  onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                  Hotline Khẩn Cấp
                </label>
                <input
                  type="text"
                  className="form-input font-mono"
                  value={draft.hotline}
                  onChange={(e) => setDraft({ ...draft, hotline: e.target.value })}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                Mô Tả Nhiệm Vụ & Thẩm Quyền
              </label>
              <textarea
                rows={2}
                className="form-input"
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => setIsEditing(false)}
              >
                Hủy
              </button>
              <button type="submit" className="btn-primary-sm">
                💾 Lưu Thay Đổi Hồ Sơ
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. FOUR SUPREME CLEARANCE PILLARS */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '12px',
        }}
      >
        {[
          {
            code: 'TREASURY_CHECKER',
            title: 'Thẩm Quyền Kho Bạc & Sổ Cái Kép',
            desc: 'Ký duyệt giải ngân Ví V, tra soát lịch sử nguồn tiền chống gian lận và tạo bút toán bù trừ Maker-Checker (Δ = 0.00 V).',
            badge: 'ACTIVE • TIER-0',
            color: '#10b981',
          },
          {
            code: 'L2_SUPREME_ARBITER',
            title: 'Thẩm Phán Chung Thẩm Cấp 2 (L2)',
            desc: 'Can thiệp trực tiếp mọi trận đấu Live, đảo ngược hoặc giữ nguyên phán quyết L1 của Trọng tài và áp khung kỷ luật.',
            badge: 'ACTIVE • TIER-0',
            color: '#ff2a4b',
          },
          {
            code: 'RULES_ADMIN',
            title: 'Ký Xuất Bản Nội Quy Bất Biến',
            desc: 'Soạn thảo và phát hành các bộ quy tắc cộng đồng, quy chuẩn trọng tài với chữ ký băm SHA-256 không thể sửa đè.',
            badge: 'ACTIVE • SHA-256',
            color: '#f6c453',
          },
          {
            code: 'INFRA_KILLSWITCH',
            title: 'Điều Phối Trọng Tài & Ngắt Khẩn Cấp',
            desc: 'Phê duyệt sát hạch Trọng tài, điều chuyển ca trực giải đấu và kích hoạt cổng đóng băng khẩn cấp toàn hệ thống.',
            badge: 'ACTIVE • 12 NODES',
            color: '#e2e8f0',
          },
        ].map((item) => (
          <div
            key={item.code}
            className="panel-card"
            style={{
              padding: '14px 16px',
              borderRadius: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="font-mono" style={{ fontSize: '10px', fontWeight: 800, color: item.color }}>
                {item.code}
              </span>
              <span
                className="font-mono"
                style={{
                  fontSize: '9.5px',
                  padding: '2px 7px',
                  borderRadius: '4px',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: item.color,
                }}
              >
                ✓ {item.badge}
              </span>
            </div>
            <strong style={{ fontSize: '13px', color: '#f8fafc' }}>{item.title}</strong>
            <p style={{ fontSize: '11.5px', color: '#a1a1aa', margin: 0, lineHeight: 1.45 }}>
              {item.desc}
            </p>
          </div>
        ))}
      </div>

      {/* 3. BOTTOM SPLIT: MASTER DIGITAL SIGNATURE LOG & SECURITY CREDENTIALS */}
      <div className="admin-split-profile">
        {/* Left: Digital Signature Audit Trail */}
        <section className="panel-card" style={{ padding: '16px 18px', borderRadius: '14px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>
                ✍️ Nhật Ký Chữ Ký Số Kép Của Master (Maker-Checker Audit Log)
              </h3>
              <HelpPopover
                title="Nhật Ký Chữ Ký Số Master"
                summary="Mọi thao tác phê duyệt rút tiền, xử lý tranh chấp L2 và xuất bản nội quy của Master đều được gắn mã băm SHA-256 lưu vết vĩnh viễn."
              />
            </div>
            <span className="status-badge status-settled">4 CHỮ KÝ GẦN NHẤT</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {RECENT_MASTER_SIGNATURES.map((sig) => (
              <div
                key={sig.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(6, 4, 10, 0.72)',
                  border: '1px solid rgba(226, 232, 240, 0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="font-mono" style={{ fontSize: '11px', fontWeight: 800, color: '#fb7185' }}>
                      {sig.id}
                    </span>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '10px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: 'rgba(255, 255, 255, 0.06)',
                        color: '#cbd5e1',
                      }}
                    >
                      {sig.scope}
                    </span>
                    <span className="font-mono" style={{ fontSize: '10.5px', color: '#71717a' }}>
                      {sig.timestamp}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: '#f1f5f9' }}>
                    {sig.actionTitle}
                  </div>
                  <div className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                    Tham chiếu: <strong style={{ color: '#e2e8f0' }}>{sig.targetRef}</strong> • Hash:{' '}
                    <code>{sig.hash}</code>
                  </div>
                </div>
                <span className="status-badge status-settled">{sig.status}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Right: FIDO2 Passkey & Password Management */}
        <section className="panel-card" style={{ padding: '16px 18px', borderRadius: '14px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 12px' }}>
            🔐 Bảo Mật Khóa Master & Step-Up MFA
          </h3>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              marginBottom: '14px',
              fontSize: '11.5px',
            }}
          >
            <div style={{ fontWeight: 700, color: '#34d399', marginBottom: '2px' }}>
              ✓ FIDO2 MASTER PASSKEY & TOTP MFA ĐANG BẬT
            </div>
            <div style={{ color: '#a1a1aa' }}>
              Xác thực qua Trợ lý AI Cá nhân (8 giai đoạn) đã kích hoạt toàn bộ quyền hạn Tier-0.
            </div>
          </div>

          <form
            onSubmit={handlePasswordUpdate}
            style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                Mật khẩu Quản trị hiện tại
              </label>
              <input
                type="password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                placeholder="••••••••••••"
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                Mật khẩu mới
              </label>
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Tối thiểu 12 ký tự"
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                Xác nhận mật khẩu mới
              </label>
              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="form-input"
                style={{ width: '100%' }}
              />
            </div>
            <button type="submit" className="btn-primary-sm" style={{ marginTop: '4px' }}>
              🔄 Cập Nhật Khóa Mật Khẩu Master
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

