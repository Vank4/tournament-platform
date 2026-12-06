'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { adminFetchJson } from '../../lib/api-client';
import { playApprovalChime, playClickPulse, playUrgentAlertSiren } from '../../lib/tactical-sfx';
import { HelpPopover } from '../common/HelpPopover';
import {
  COMPETITIVE_TIER_PALETTES,
  FRAME_RARITY_META,
  FRAME_SOURCE_LABELS,
  GAME_SCOPE_META,
  MODE_SCOPE_META,
  PrestigeAvatarFrame,
  type AvatarFrameCatalogItem,
  type CompetitiveGameScope,
  type CompetitiveModeScope,
  type FrameRarity,
  type FrameSourceType,
} from '../common/PrestigeAvatarFrame';

interface FrameHolderRow {
  grant_id: string;
  user_id: string;
  username: string | null;
  canonical_email: string;
  grant_source: string;
  grant_reason: string;
  granted_at: string;
  valid_until: string | null;
  equipped: boolean;
}

interface FrameVaultSectionProps {
  frameCatalog: AvatarFrameCatalogItem[];
  onCatalogUpdated: (next: AvatarFrameCatalogItem[]) => void;
  onToast: (msg: string) => void;
  onJumpToAccount?: (userId: string) => void;
}

export function FrameVaultSection({
  frameCatalog,
  onCatalogUpdated,
  onToast,
  onJumpToAccount,
}: FrameVaultSectionProps) {
  const [frameCategoryFilter, setFrameCategoryFilter] = useState<'ALL' | 'PLAYER' | 'OPERATOR' | 'ADMIN'>('PLAYER');
  const [frameTierGroupFilter, setFrameTierGroupFilter] = useState<'ALL' | 'T1_4' | 'T5_8' | 'T9_10'>('ALL');
  const [frameGameFilter, setFrameGameFilter] = useState<'ALL' | CompetitiveGameScope>('ALL');
  const [frameModeFilter, setFrameModeFilter] = useState<'ALL' | CompetitiveModeScope>('ALL');
  const [framePreviewSize, setFramePreviewSize] = useState<'sm' | 'lg' | 'showcase'>('showcase');

  // Holders viewer modal state
  const [holdersFrame, setHoldersFrame] = useState<AvatarFrameCatalogItem | null>(null);
  const [holdersLoading, setHoldersLoading] = useState(false);
  const [holders, setHolders] = useState<FrameHolderRow[]>([]);
  const [revokeReason, setRevokeReason] = useState('');

  // Upsert Frame modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [fKey, setFKey] = useState('');
  const [fName, setFName] = useState('');
  const [fSubtitle, setFSubtitle] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fRarity, setFRarity] = useState<FrameRarity>('EPIC');
  const [fSource, setFSource] = useState<FrameSourceType>('ADMIN_HONOR');
  const [fDuration, setFDuration] = useState<'PERMANENT' | 'SEASONAL_NEXT_SEASON' | 'CUSTOM_DURATION'>('PERMANENT');
  const [fDays, setFDays] = useState('90');
  const [fLimited, setFLimited] = useState(false);
  const [fMaxSupply, setFMaxSupply] = useState('50');
  const [fSeal, setFSeal] = useState('TVP');
  const [fActive, setFActive] = useState(true);
  const [fReason, setFReason] = useState('');
  const [editorBusy, setEditorBusy] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  const openHoldersModal = async (frame: AvatarFrameCatalogItem) => {
    playClickPulse();
    setHoldersFrame(frame);
    setHolders([]);
    setRevokeReason('');
    setHoldersLoading(true);
    try {
      const res = await adminFetchJson<{ data?: { items?: FrameHolderRow[] } }>(
        `/admin/frames/holders/${encodeURIComponent(frame.frameKey)}`,
      );
      if (res.ok && Array.isArray(res.data?.data?.items)) {
        setHolders(res.data.data.items);
      }
    } finally {
      setHoldersLoading(false);
    }
  };

  const handleRevokeHolder = async (holder: FrameHolderRow) => {
    if (!holdersFrame) return;
    const reasonText = revokeReason.trim() || `Thu hồi khung ${holdersFrame.displayName} từ Kho Khung Vinh Danh`;
    if (reasonText.length < 4) {
      onToast('⚠️ Lý do thu hồi tối thiểu 4 ký tự.');
      return;
    }
    playUrgentAlertSiren('L2_DISPUTE');
    const res = await adminFetchJson('/admin/frames/revoke', {
      method: 'POST',
      body: {
        userId: holder.user_id,
        frameKey: holdersFrame.frameKey,
        reason: reasonText,
      },
    });
    if (!res.ok) {
      onToast(`⛔ Không thể thu hồi khung (HTTP ${res.status}): ${res.error || 'Lỗi Backend'}`);
      return;
    }
    setHolders((prev) => prev.filter((h) => h.grant_id !== holder.grant_id));
    onCatalogUpdated(
      frameCatalog.map((f) =>
        f.frameKey === holdersFrame.frameKey
          ? {
              ...f,
              activeHolders: Math.max(0, f.activeHolders - 1),
              equippedHolders: holder.equipped ? Math.max(0, f.equippedHolders - 1) : f.equippedHolders,
            }
          : f,
      ),
    );
    onToast(`✓ [LIVE API] Đã thu hồi khung "${holdersFrame.displayName}" khỏi ${holder.username || holder.canonical_email}.`);
  };

  const openCreateEditor = () => {
    playClickPulse();
    setIsEditingExisting(false);
    setFKey('TVP_SPECIAL_HONOR_2026');
    setFName('');
    setFSubtitle('');
    setFDesc('');
    setFRarity('LEGENDARY');
    setFSource('ADMIN_HONOR');
    setFDuration('PERMANENT');
    setFDays('90');
    setFLimited(false);
    setFMaxSupply('50');
    setFSeal('TVP');
    setFActive(true);
    setFReason('');
    setEditorError(null);
    setEditorOpen(true);
  };

  const openEditEditor = (frame: AvatarFrameCatalogItem) => {
    playClickPulse();
    setIsEditingExisting(true);
    setFKey(frame.frameKey);
    setFName(frame.displayName);
    setFSubtitle(frame.subtitle);
    setFDesc(frame.description);
    setFRarity(frame.rarity);
    setFSource(frame.sourceType);
    setFDuration(frame.durationPolicy ?? 'PERMANENT');
    setFDays(String(frame.defaultDurationDays ?? 90));
    setFLimited(frame.isLimited);
    setFMaxSupply(String(frame.maxSupply ?? 50));
    setFSeal(frame.brandSealText || '');
    setFActive(frame.isActive !== false);
    setFReason('');
    setEditorError(null);
    setEditorOpen(true);
  };

  const handleSaveFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);
    const keyClean = fKey.trim().toUpperCase();
    if (!/^[A-Z0-9_]{3,64}$/.test(keyClean)) {
      setEditorError('Mã khung chỉ gồm chữ HOA, số và dấu gạch dưới (3–64 ký tự).');
      return;
    }
    if (fName.trim().length < 2) {
      setEditorError('Tên khung tối thiểu 2 ký tự.');
      return;
    }

    setEditorBusy(true);
    try {
      const existing = frameCatalog.find((f) => f.frameKey === keyClean);
      const res = await adminFetchJson('/admin/frames', {
        method: 'POST',
        body: {
          frameKey: keyClean,
          displayName: fName.trim(),
          subtitle: fSubtitle.trim(),
          description: fDesc.trim(),
          rarity: fRarity,
          sourceType: fSource,
          visualPreset: existing?.visualPreset ?? 'GENESIS_SOLAR_CROWN',
          assetType: existing?.assetType ?? 'PRESET_SVG',
          assetUrl: existing?.assetUrl ?? null,
          durationPolicy: fDuration,
          defaultDurationDays: fDuration === 'PERMANENT' ? null : Math.max(1, Number(fDays) || 90),
          brandSealText: fSeal.trim().toUpperCase().slice(0, 8),
          isLimited: fLimited,
          maxSupply: fLimited ? Math.max(1, Number(fMaxSupply) || 50) : null,
          isActive: fActive,
          sortOrder: existing?.sortOrder ?? 100,
          reason: fReason.trim() || `Cập nhật cấu hình khung ${keyClean}`,
        },
      });

      if (!res.ok) {
        setEditorError(res.error || `Backend từ chối lưu khung (HTTP ${res.status}).`);
        return;
      }

      playApprovalChime();
      const updatedItem: AvatarFrameCatalogItem = {
        ...(existing ?? {
          frameKey: keyClean,
          visualPreset: 'GENESIS_SOLAR_CROWN',
          assetType: 'PRESET_SVG',
          assetUrl: null,
          isPurchasable: false,
          sortOrder: 100,
          activeHolders: 0,
          equippedHolders: 0,
          unlockCriteria: [],
        }),
        frameKey: keyClean,
        displayName: fName.trim(),
        subtitle: fSubtitle.trim(),
        description: fDesc.trim(),
        rarity: fRarity,
        sourceType: fSource,
        durationPolicy: fDuration,
        defaultDurationDays: fDuration === 'PERMANENT' ? null : Math.max(1, Number(fDays) || 90),
        brandSealText: fSeal.trim().toUpperCase().slice(0, 8),
        isLimited: fLimited,
        maxSupply: fLimited ? Math.max(1, Number(fMaxSupply) || 50) : null,
        isActive: fActive,
      };

      const nextCatalog = existing
        ? frameCatalog.map((f) => (f.frameKey === keyClean ? updatedItem : f))
        : [...frameCatalog, updatedItem];

      onCatalogUpdated(nextCatalog);
      setEditorOpen(false);
      onToast(`👑 [LIVE API] Đã lưu cấu hình khung "${updatedItem.displayName}" xuống PostgreSQL!`);
    } finally {
      setEditorBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div
        className="bento-command-bar"
        style={{
          borderColor: 'rgba(255, 42, 75, 0.3)',
          background: 'linear-gradient(135deg, rgba(255,42,75,0.09), rgba(246,196,83,0.06))',
        }}
      >
        <div className="bento-command-left">
          <span className="bento-eyebrow-dot" />
          <h3 className="bento-command-title" style={{ fontSize: '13.5px' }}>
            👑 Kho Khung Vinh Danh 10 Cấp Độc Nhất
          </h3>
          <span className="bento-count-chip">{frameCatalog.length} khung • Không bán thương mại</span>
          <HelpPopover
            title="Quản trị Kho Khung Vinh Danh"
            summary="Tuyển thủ gồm 10 cấp bậc danh giá (Iron → Mythic), tách nhánh riêng theo 4 tựa game và thể thức Solo/Đội. Trọng tài và Ban Quản Trị giữ nhánh chức danh riêng. Admin có thể xem danh sách người sở hữu, thu hồi khung hoặc tạo/cập nhật chính sách từng khung."
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              gap: '4px',
              padding: '2px',
              borderRadius: '999px',
              background: 'rgba(15,23,42,0.8)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            {(
              [
                { id: 'sm', label: '46px BXH' },
                { id: 'lg', label: '96px Thẻ' },
                { id: 'showcase', label: '132px Hồ sơ' },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => {
                  playClickPulse();
                  setFramePreviewSize(sz.id);
                }}
                style={{
                  padding: '3px 8px',
                  borderRadius: '999px',
                  border: 'none',
                  background: framePreviewSize === sz.id ? 'rgba(255,42,75,0.28)' : 'transparent',
                  color: framePreviewSize === sz.id ? '#fff' : '#94a3b8',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {sz.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary-sm"
            style={{ padding: '6px 12px', fontSize: '11.5px' }}
            onClick={openCreateEditor}
          >
            ➕ Tạo Khung Mới
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        {(
          [
            { key: 'ALL', label: `Tất cả (${frameCatalog.length})` },
            {
              key: 'PLAYER',
              label: `🏆 Tuyển Thủ 10 Cấp (${frameCatalog.filter((f) => f.sourceType !== 'OPERATOR_OFFICIAL' && f.sourceType !== 'STAFF_OFFICIAL').length})`,
            },
            {
              key: 'OPERATOR',
              label: `⚖️ Trọng Tài (${frameCatalog.filter((f) => f.sourceType === 'OPERATOR_OFFICIAL').length} cấp)`,
            },
            {
              key: 'ADMIN',
              label: `👑 Ban Quản Trị (${frameCatalog.filter((f) => f.sourceType === 'STAFF_OFFICIAL').length})`,
            },
          ] as const
        ).map((pill) => {
          const active = frameCategoryFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => {
                playClickPulse();
                setFrameCategoryFilter(pill.key);
              }}
              className={active ? 'btn-primary-sm' : 'btn-secondary-sm'}
              style={{
                padding: '6px 12px',
                fontSize: '11.5px',
                borderRadius: '999px',
                borderColor: active && pill.key === 'OPERATOR' ? 'rgba(0, 230, 118, 0.7)' : undefined,
                background:
                  active && pill.key === 'OPERATOR' ? 'linear-gradient(135deg, #059669, #00e676)' : undefined,
              }}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Tier × Game × Mode Filters */}
      {(frameCategoryFilter === 'PLAYER' || frameCategoryFilter === 'ALL') && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px',
            padding: '9px 12px',
            borderRadius: '10px',
            background: 'rgba(10, 15, 28, 0.76)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            <span className="font-mono" style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
              TẦNG BẬC:
            </span>
            {(
              [
                { id: 'ALL', label: '10 Cấp' },
                { id: 'T1_4', label: 'Cấp 1–4 (Chung)' },
                { id: 'T5_8', label: 'Cấp 5–8 (Theo Game)' },
                { id: 'T9_10', label: 'Cấp 9–10 (Độc Bản)' },
              ] as const
            ).map((tg) => (
              <button
                key={tg.id}
                type="button"
                onClick={() => {
                  playClickPulse();
                  setFrameTierGroupFilter(tg.id);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: '999px',
                  border: `1px solid ${frameTierGroupFilter === tg.id ? 'rgba(255,195,0,0.65)' : 'rgba(255,255,255,0.1)'}`,
                  background: frameTierGroupFilter === tg.id ? 'rgba(255,195,0,0.18)' : 'rgba(15,23,42,0.55)',
                  color: frameTierGroupFilter === tg.id ? '#fef08a' : '#cbd5e1',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tg.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            <span className="font-mono" style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
              BỘ MÔN:
            </span>
            {(
              [
                { id: 'ALL', label: 'Tất cả' },
                { id: 'COMMON', label: '🛡️ Chung' },
                { id: 'AOV', label: '⚔️ Liên Quân' },
                { id: 'FREE_FIRE', label: '🔥 Free Fire' },
                { id: 'PUBG_MOBILE', label: '🎯 PUBG' },
                { id: 'WILD_RIFT', label: '✨ Tốc Chiến' },
              ] as const
            ).map((gf) => (
              <button
                key={gf.id}
                type="button"
                onClick={() => {
                  playClickPulse();
                  setFrameGameFilter(gf.id);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: '999px',
                  border: `1px solid ${frameGameFilter === gf.id ? 'rgba(0,229,255,0.65)' : 'rgba(255,255,255,0.1)'}`,
                  background: frameGameFilter === gf.id ? 'rgba(0,229,255,0.18)' : 'rgba(15,23,42,0.55)',
                  color: frameGameFilter === gf.id ? '#bae6fd' : '#cbd5e1',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {gf.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
            <span className="font-mono" style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 700 }}>
              THỂ THỨC:
            </span>
            {(
              [
                { id: 'ALL', label: 'Tất cả' },
                { id: 'SOLO', label: '🗡️ Solo' },
                { id: 'TEAM', label: '🛡️ Đội' },
              ] as const
            ).map((mf) => (
              <button
                key={mf.id}
                type="button"
                onClick={() => {
                  playClickPulse();
                  setFrameModeFilter(mf.id);
                }}
                style={{
                  padding: '4px 9px',
                  borderRadius: '999px',
                  border: `1px solid ${frameModeFilter === mf.id ? 'rgba(168,85,247,0.72)' : 'rgba(255,255,255,0.1)'}`,
                  background: frameModeFilter === mf.id ? 'rgba(168,85,247,0.22)' : 'rgba(15,23,42,0.55)',
                  color: frameModeFilter === mf.id ? '#f5d0fe' : '#cbd5e1',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {mf.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Frame Cards Grid */}
      <div className="frame-vault-grid">
        {frameCatalog
          .filter((f) => {
            if (frameCategoryFilter === 'OPERATOR') return f.sourceType === 'OPERATOR_OFFICIAL';
            if (frameCategoryFilter === 'ADMIN') return f.sourceType === 'STAFF_OFFICIAL';
            const isPlayerFrame = f.sourceType !== 'OPERATOR_OFFICIAL' && f.sourceType !== 'STAFF_OFFICIAL';
            if (frameCategoryFilter === 'PLAYER' && !isPlayerFrame) return false;
            if (isPlayerFrame || frameTierGroupFilter !== 'ALL' || frameGameFilter !== 'ALL' || frameModeFilter !== 'ALL') {
              if (frameTierGroupFilter === 'T1_4' && !(f.tierLevel && f.tierLevel <= 4)) return false;
              if (frameTierGroupFilter === 'T5_8' && !(f.tierLevel && f.tierLevel >= 5 && f.tierLevel <= 8)) return false;
              if (frameTierGroupFilter === 'T9_10' && !(f.tierLevel && f.tierLevel >= 9)) return false;
              if (frameGameFilter !== 'ALL' && f.gameScope !== frameGameFilter) return false;
              if (frameModeFilter !== 'ALL' && f.modeScope !== frameModeFilter) return false;
            }
            return true;
          })
          .map((frame) => {
            const meta = FRAME_RARITY_META[frame.rarity];
            const tierPal = frame.tierLevel ? COMPETITIVE_TIER_PALETTES[frame.tierLevel] : null;
            const gameMeta = frame.gameScope ? GAME_SCOPE_META[frame.gameScope] : null;
            const modeMeta = frame.modeScope && frame.modeScope !== 'ANY' ? MODE_SCOPE_META[frame.modeScope] : null;
            const accentColor = tierPal ? tierPal.c1 : meta.color;
            const criteria = frame.unlockCriteria && frame.unlockCriteria.length > 0 ? frame.unlockCriteria : [];

            return (
              <div
                key={frame.frameKey}
                className={`frame-vault-card rarity-${frame.rarity.toLowerCase()}`}
                style={
                  tierPal && frame.tierLevel && frame.tierLevel >= 9
                    ? { borderColor: tierPal.badgeBorder, boxShadow: `0 0 22px ${tierPal.aura}` }
                    : undefined
                }
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: accentColor,
                        background: tierPal ? tierPal.badgeBg : meta.bg,
                        border: `1px solid ${tierPal ? tierPal.badgeBorder : meta.border}`,
                        padding: '3px 8px',
                        borderRadius: '999px',
                      }}
                    >
                      {frame.operatorTier
                        ? `ARBITER • ${frame.operatorTier}`
                        : tierPal
                          ? `CẤP ${tierPal.tier} • ${tierPal.name.toUpperCase()}`
                          : meta.label}
                    </span>
                    {gameMeta && frame.gameScope !== 'COMMON' && (
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 700,
                          color: '#bae6fd',
                          background: 'rgba(0,229,255,0.14)',
                          border: '1px solid rgba(0,229,255,0.34)',
                          padding: '2px 7px',
                          borderRadius: '999px',
                        }}
                      >
                        {gameMeta.icon} {gameMeta.shortLabel}
                      </span>
                    )}
                    {modeMeta && (
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 800,
                          color: frame.modeScope === 'SOLO' ? '#fde68a' : '#f5d0fe',
                          background: frame.modeScope === 'SOLO' ? 'rgba(245,158,11,0.18)' : 'rgba(168,85,247,0.22)',
                          border: `1px solid ${frame.modeScope === 'SOLO' ? 'rgba(251,191,36,0.48)' : 'rgba(216,180,254,0.48)'}`,
                          padding: '2px 7px',
                          borderRadius: '999px',
                        }}
                      >
                        {modeMeta.icon} {modeMeta.shortLabel.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span className="font-mono" style={{ fontSize: '10px', color: '#94a3b8' }}>
                    {frame.isLimited && frame.maxSupply
                      ? `🔒 ${frame.activeHolders}/${frame.maxSupply} suất`
                      : `∞ ${frame.activeHolders.toLocaleString()} sở hữu`}
                  </span>
                </div>

                <div className="frame-vault-stage">
                  <PrestigeAvatarFrame
                    initials={frame.brandSealText || 'TV'}
                    preset={frame.visualPreset}
                    assetType={frame.assetType}
                    assetUrl={frame.assetUrl}
                    sealText={frame.brandSealText}
                    tierLevel={frame.tierLevel}
                    gameScope={frame.gameScope}
                    modeScope={frame.modeScope}
                    size={framePreviewSize}
                    title={frame.displayName}
                  />
                </div>

                <div>
                  <strong style={{ fontSize: '14.5px', color: '#f8fafc' }}>{frame.displayName}</strong>
                  <div style={{ fontSize: '11.5px', color: accentColor, fontWeight: 600, marginTop: '2px' }}>
                    {frame.subtitle}
                  </div>
                  <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#94a3b8', lineHeight: 1.48 }}>
                    {frame.description}
                  </p>
                </div>

                {criteria.length > 0 && (
                  <div
                    style={{
                      padding: '9px 11px',
                      borderRadius: '8px',
                      background: 'rgba(10, 15, 28, 0.7)',
                      border: '1px solid rgba(148, 163, 184, 0.16)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div className="font-mono" style={{ fontSize: '10px', fontWeight: 800, color: meta.color }}>
                      🎯 ĐIỀU KIỆN ĐẠT ĐƯỢC
                    </div>
                    {criteria.map((cond, idx) => (
                      <div key={idx} style={{ fontSize: '11.3px', color: '#e2e8f0', lineHeight: 1.4, display: 'flex', gap: '6px' }}>
                        <span style={{ color: meta.color, fontWeight: 800 }}>•</span>
                        <span>{cond}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    marginTop: 'auto',
                    paddingTop: '10px',
                    borderTop: '1px solid rgba(255,255,255,0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    fontSize: '11.5px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                    <span>Mã khung</span>
                    <strong className="font-mono" style={{ color: '#ff4d79' }}>{frame.frameKey}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                    <span>Thời hạn</span>
                    <strong style={{ color: frame.durationPolicy === 'PERMANENT' ? '#00e676' : '#ffc300' }}>
                      {frame.durationPolicy === 'PERMANENT'
                        ? '♾️ Vĩnh cửu'
                        : `⏳ ${frame.defaultDurationDays || 90} ngày`}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#cbd5e1' }}>
                    <span>Nguồn & Trạng thái</span>
                    <strong style={{ color: frame.isActive === false ? '#ff4d79' : '#e2e8f0' }}>
                      {FRAME_SOURCE_LABELS[frame.sourceType]} • {frame.isActive === false ? 'Tạm ngưng' : 'Đang mở'}
                    </strong>
                  </div>

                  {/* Operational Buttons: View Holders & Edit */}
                  <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ flex: 1, justifyContent: 'center', fontSize: '11px', padding: '5px 8px' }}
                      onClick={() => openHoldersModal(frame)}
                    >
                      👥 Người sở hữu ({frame.activeHolders})
                    </button>
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ fontSize: '11px', padding: '5px 10px', borderColor: 'rgba(255,195,0,0.4)', color: '#ffc300' }}
                      onClick={() => openEditEditor(frame)}
                    >
                      ✏️ Cấu hình
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* Holders Modal */}
      {holdersFrame &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setHoldersFrame(null)}>
            <div className="modal-card" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <div className="font-mono" style={{ fontSize: '10.5px', color: '#00e5ff', fontWeight: 800 }}>
                    DANH SÁCH SỞ HỮU KHUNG • {holdersFrame.frameKey}
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: '16px', color: '#f8fafc' }}>
                    👑 {holdersFrame.displayName}
                  </h3>
                </div>
                <button type="button" className="btn-icon-sm" onClick={() => setHoldersFrame(null)}>
                  ✕
                </button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input
                  type="text"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Lý do thu hồi khung (nếu cần gỡ khỏi người chơi)..."
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '36px' }}
                />

                {holdersLoading ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                    Đang tải danh sách từ PostgreSQL...
                  </div>
                ) : holders.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                    Chưa có tài khoản nào đang sở hữu khung này trong cơ sở dữ liệu.
                  </div>
                ) : (
                  <div style={{ maxHeight: '360px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {holders.map((h) => (
                      <div
                        key={h.grant_id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'rgba(10, 15, 28, 0.72)',
                          border: '1px solid rgba(255,255,255,0.08)',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '13px' }}>
                            {h.username || h.canonical_email}{' '}
                            {h.equipped && (
                              <span style={{ fontSize: '10.5px', color: '#00e676', marginLeft: '6px' }}>● Đang đeo</span>
                            )}
                          </div>
                          <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                            {h.canonical_email} • Nguồn: {h.grant_source} • Hạn:{' '}
                            {h.valid_until ? new Date(h.valid_until).toLocaleDateString('vi-VN') : 'Vĩnh cửu'}
                          </div>
                          {h.grant_reason && (
                            <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>“{h.grant_reason}”</div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                          {onJumpToAccount && (
                            <button
                              type="button"
                              className="btn-secondary-sm"
                              style={{ fontSize: '11px', padding: '4px 8px' }}
                              onClick={() => {
                                setHoldersFrame(null);
                                onJumpToAccount(h.user_id);
                              }}
                            >
                              Hồ sơ →
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-secondary-sm"
                            style={{ fontSize: '11px', padding: '4px 8px', color: '#ff4d79', borderColor: 'rgba(255,42,95,0.45)' }}
                            onClick={() => handleRevokeHolder(h)}
                          >
                            ↩ Thu hồi
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setHoldersFrame(null)}>
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Upsert Frame Modal */}
      {editorOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => !editorBusy && setEditorOpen(false)}>
            <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <div className="font-mono" style={{ fontSize: '10.5px', color: '#ffc300', fontWeight: 800 }}>
                    QUẢN TRỊ DANH MỤC KHUNG VINH DANH
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: '16px', color: '#f8fafc' }}>
                    {isEditingExisting ? `✏️ Cấu Hình Khung: ${fKey}` : '➕ Tạo Khung Vinh Danh Mới'}
                  </h3>
                </div>
                <button type="button" className="btn-icon-sm" disabled={editorBusy} onClick={() => setEditorOpen(false)}>
                  ✕
                </button>
              </div>
              <form onSubmit={handleSaveFrame}>
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Mã khung (A-Z, 0-9, _) *</span>
                      <input
                        type="text"
                        required
                        disabled={isEditingExisting}
                        value={fKey}
                        onChange={(e) => setFKey(e.target.value.toUpperCase())}
                        className="expand-audit-input font-mono"
                        style={{ width: '100%', flex: 'none', height: '36px' }}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Tên hiển thị *</span>
                      <input
                        type="text"
                        required
                        value={fName}
                        onChange={(e) => setFName(e.target.value)}
                        placeholder="VD: Khung Chiến Thần Mùa Hè"
                        className="expand-audit-input"
                        style={{ width: '100%', flex: 'none', height: '36px' }}
                      />
                    </label>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Phẩm chất (Rarity)</span>
                      <select
                        value={fRarity}
                        onChange={(e) => setFRarity(e.target.value as FrameRarity)}
                        className="enterprise-filter-select"
                        style={{ width: '100%', height: '36px' }}
                      >
                        <option value="COMMON">COMMON</option>
                        <option value="RARE">RARE</option>
                        <option value="EPIC">EPIC</option>
                        <option value="LEGENDARY">LEGENDARY</option>
                        <option value="ARBITER">ARBITER</option>
                        <option value="MYTHIC">MYTHIC</option>
                        <option value="SOVEREIGN">SOVEREIGN</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Nguồn phát hành</span>
                      <select
                        value={fSource}
                        onChange={(e) => setFSource(e.target.value as FrameSourceType)}
                        className="enterprise-filter-select"
                        style={{ width: '100%', height: '36px' }}
                      >
                        <option value="ADMIN_HONOR">Admin Trao Danh Dự</option>
                        <option value="SEASON_RANK">BXH Mùa Giải</option>
                        <option value="EVENT_REWARD">Phần Thưởng Sự Kiện</option>
                        <option value="VERIFIED_PARTNER">Đối Tác / KOL</option>
                        <option value="OPERATOR_OFFICIAL">Trọng Tài Chính Thức</option>
                        <option value="STAFF_OFFICIAL">Ban Quản Trị</option>
                      </select>
                    </label>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Chính sách thời hạn</span>
                      <select
                        value={fDuration}
                        onChange={(e) => setFDuration(e.target.value as typeof fDuration)}
                        className="enterprise-filter-select"
                        style={{ width: '100%', height: '36px' }}
                      >
                        <option value="PERMANENT">Vĩnh cửu</option>
                        <option value="SEASONAL_NEXT_SEASON">Theo mùa (90 ngày)</option>
                        <option value="CUSTOM_DURATION">Tùy chỉnh ngày</option>
                      </select>
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Số ngày mặc định</span>
                      <input
                        type="number"
                        min={1}
                        disabled={fDuration === 'PERMANENT'}
                        value={fDays}
                        onChange={(e) => setFDays(e.target.value)}
                        className="expand-audit-input font-mono"
                        style={{ width: '100%', flex: 'none', height: '36px' }}
                      />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                      <span>Chữ ấn triện (≤8)</span>
                      <input
                        type="text"
                        maxLength={8}
                        value={fSeal}
                        onChange={(e) => setFSeal(e.target.value.toUpperCase())}
                        className="expand-audit-input font-mono"
                        style={{ width: '100%', flex: 'none', height: '36px' }}
                      />
                    </label>
                  </div>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                    <span>Phụ đề ngắn</span>
                    <input
                      type="text"
                      value={fSubtitle}
                      onChange={(e) => setFSubtitle(e.target.value)}
                      className="expand-audit-input"
                      style={{ width: '100%', flex: 'none', height: '36px' }}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                    <span>Mô tả ý nghĩa vinh danh</span>
                    <textarea
                      rows={2}
                      value={fDesc}
                      onChange={(e) => setFDesc(e.target.value)}
                      className="expand-audit-input"
                      style={{ width: '100%', height: 'auto', padding: '8px 10px' }}
                    />
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', fontSize: '12px', color: '#e2e8f0' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={fActive} onChange={(e) => setFActive(e.target.checked)} />
                      <span>Đang kích hoạt phát hành</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={fLimited} onChange={(e) => setFLimited(e.target.checked)} />
                      <span>Giới hạn số lượng</span>
                    </label>
                    {fLimited && (
                      <input
                        type="number"
                        min={1}
                        value={fMaxSupply}
                        onChange={(e) => setFMaxSupply(e.target.value)}
                        className="expand-audit-input font-mono"
                        style={{ width: '90px', flex: 'none', height: '30px' }}
                        placeholder="Suất"
                      />
                    )}
                  </div>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: '#cbd5e1' }}>
                    <span>Ghi chú kiểm toán (Audit reason)</span>
                    <input
                      type="text"
                      value={fReason}
                      onChange={(e) => setFReason(e.target.value)}
                      placeholder="VD: Bổ sung khung sự kiện Chung Kết Mùa 1"
                      className="expand-audit-input"
                      style={{ width: '100%', flex: 'none', height: '36px' }}
                    />
                  </label>

                  {editorError && <div style={{ fontSize: '12px', color: '#ff4d79', fontWeight: 600 }}>⛔ {editorError}</div>}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn-secondary" disabled={editorBusy} onClick={() => setEditorOpen(false)}>
                    Hủy
                  </button>
                  <button type="submit" className="btn-primary" disabled={editorBusy}>
                    {editorBusy ? 'Đang lưu...' : '✓ Lưu Cấu Hình Khung'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

