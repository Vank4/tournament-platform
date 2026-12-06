'use client';

import React, { useId, useState } from 'react';
import {
  COMPETITIVE_TIER_PALETTES,
  CompetitiveTierFrameSvg,
  type CompetitiveGameScope,
  type CompetitiveModeScope,
} from './CompetitiveTierFrameSvg';

export { COMPETITIVE_TIER_PALETTES, type CompetitiveGameScope, type CompetitiveModeScope };

export type FrameRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'ARBITER' | 'MYTHIC' | 'SOVEREIGN';
export type FrameSourceType =
  | 'DEFAULT'
  | 'SEASON_RANK'
  | 'EVENT_REWARD'
  | 'VERIFIED_PARTNER'
  | 'ADMIN_HONOR'
  | 'OPERATOR_OFFICIAL'
  | 'STAFF_OFFICIAL';
export type FrameVisualPreset =
  | 'TIER_PARAMETRIC'
  | 'STEEL_TACTICAL'
  | 'BRONZE_VANGUARD'
  | 'TITANIUM_AEGIS'
  | 'GENESIS_SOLAR_CROWN'
  | 'TVP_ARBITER_INITIATE'
  | 'TVP_ARBITER_BRONZE'
  | 'TVP_ARBITER_GUARDIAN'
  | 'TVP_ARBITER_GRANDMASTER'
  | 'TVP_CRIMSON_MYTHIC'
  | 'TVP_SOVEREIGN_SEAL';
export type FrameAssetType = 'PRESET_SVG' | 'IMAGE_OVERLAY' | 'SVG_URL' | 'LOTTIE_JSON' | 'RIVE_ANIM';
export type FrameDurationPolicy = 'PERMANENT' | 'SEASONAL_NEXT_SEASON' | 'CUSTOM_DURATION';
export type OperatorArbiterTier = 'PROBATION' | 'BRONZE' | 'SILVER' | 'GOLD';

export const GAME_SCOPE_META: Record<
  CompetitiveGameScope,
  { label: string; shortLabel: string; icon: string; motifTitle: string; motifDesc: string; soloBadge: string; teamBadge: string; teamSize: number }
> = {
  COMMON: {
    label: 'Chung Toàn Nền Tảng',
    shortLabel: 'Chung',
    icon: '🛡️',
    motifTitle: 'Giáp Chiến Thuật TVP',
    motifDesc: 'Vòng giáp tròn đồng nhất chuẩn Esports TVP kèm 4 mốc ngắm đối xứng',
    soloBadge: '',
    teamBadge: '',
    teamSize: 0,
  },
  AOV: {
    label: 'Liên Quân Mobile',
    shortLabel: 'Liên Quân',
    icon: '⚔️',
    motifTitle: 'Thánh Kiếm & Khiên Kỵ Sĩ',
    motifDesc: 'Cánh giáp kỵ sĩ đối xứng, lưỡi kiếm chéo hộ vệ và tinh thể vương miện',
    soloBadge: '1V1',
    teamBadge: '5V5',
    teamSize: 5,
  },
  FREE_FIRE: {
    label: 'Free Fire',
    shortLabel: 'Free Fire',
    icon: '🔥',
    motifTitle: 'Tâm Ngắm & Cánh Lửa Booyah',
    motifDesc: 'Khung lục giác vát cạnh chiến thuật, 4 ngàm khóa tâm bắn và đôi cánh lửa bốc cao',
    soloBadge: 'SOLO',
    teamBadge: 'SQUAD',
    teamSize: 4,
  },
  PUBG_MOBILE: {
    label: 'PUBG Mobile',
    shortLabel: 'PUBG Mobile',
    icon: '🎯',
    motifTitle: 'Vòng Bo Radar & Cánh Đại Bàng',
    motifDesc: 'Khung bát giác quân sự chia vạch la bàn, vòng radar và đôi cánh đại bàng chiến thuật',
    soloBadge: 'SOLO',
    teamBadge: 'SQUAD',
    teamSize: 4,
  },
  WILD_RIFT: {
    label: 'LMHT: Tốc Chiến',
    shortLabel: 'Tốc Chiến',
    icon: '✨',
    motifTitle: 'Tinh Thể Hextech & Cổ Ngữ',
    motifDesc: 'Khung hình thoi ma pháp Hextech góc nhọn cùng 4 mảnh tinh thể mana lơ lửng',
    soloBadge: '1V1',
    teamBadge: '5V5',
    teamSize: 5,
  },
};

export const MODE_SCOPE_META: Record<CompetitiveModeScope, { label: string; shortLabel: string; icon: string }> = {
  ANY: { label: 'Mọi thể thức', shortLabel: 'Chung', icon: '⚡' },
  SOLO: { label: 'Cá nhân (Solo / 1v1)', shortLabel: 'Solo', icon: '🗡️' },
  TEAM: { label: 'Đội tuyển (Team / Squad)', shortLabel: 'Đội', icon: '🛡️' },
};

export interface AvatarFrameCatalogItem {
  frameKey: string;
  displayName: string;
  subtitle: string;
  description: string;
  rarity: FrameRarity;
  sourceType: FrameSourceType;
  visualPreset: FrameVisualPreset;
  assetType: FrameAssetType;
  assetUrl: string | null;
  durationPolicy: FrameDurationPolicy;
  defaultDurationDays: number | null;
  brandSealText: string;
  tierLevel?: number;
  gameScope?: CompetitiveGameScope;
  modeScope?: CompetitiveModeScope;
  materialLabel?: string;
  unlockCriteria?: string[];
  operatorTier?: OperatorArbiterTier;
  isLimited: boolean;
  maxSupply: number | null;
  isPurchasable: boolean;
  isActive: boolean;
  sortOrder: number;
  activeHolders: number;
  equippedHolders: number;
}

export function getOperatorFrameKeyByTier(tier?: string | null): FrameVisualPreset {
  const normalized = String(tier ?? '').toUpperCase();
  if (normalized === 'GOLD' || normalized === 'TRUSTED') return 'TVP_ARBITER_GRANDMASTER';
  if (normalized === 'SILVER' || normalized === 'QUALIFIED') return 'TVP_ARBITER_GUARDIAN';
  if (normalized === 'BRONZE') return 'TVP_ARBITER_BRONZE';
  return 'TVP_ARBITER_INITIATE';
}

export function getOperatorSealByTier(tier?: string | null): string {
  const normalized = String(tier ?? '').toUpperCase();
  if (normalized === 'GOLD' || normalized === 'TRUSTED') return 'OP★';
  if (normalized === 'SILVER' || normalized === 'QUALIFIED') return 'OP';
  if (normalized === 'BRONZE') return 'OP2';
  return 'OP1';
}

export const FRAME_ASSET_TYPE_LABELS: Record<FrameAssetType, string> = {
  PRESET_SVG: 'Vector Built-in (SVG + GPU)',
  IMAGE_OVERLAY: 'CDN Ảnh Động (WebP / APNG / PNG)',
  SVG_URL: 'CDN Vector Động (SVG URL)',
  LOTTIE_JSON: 'CDN Lottie Animation (.json)',
  RIVE_ANIM: 'CDN Rive Interactive (.riv)',
};

export const FRAME_DURATION_POLICY_LABELS: Record<FrameDurationPolicy, string> = {
  PERMANENT: '♾️ Vĩnh cửu (Không hết hạn)',
  SEASONAL_NEXT_SEASON: '⏳ Có thời hạn • Mùa kế tiếp (90 ngày)',
  CUSTOM_DURATION: '⏳ Có thời hạn • Tuỳ chỉnh số ngày',
};

export const FRAME_RARITY_META: Record<
  FrameRarity,
  { label: string; color: string; bg: string; border: string; prestigeRank: number }
> = {
  COMMON: {
    label: 'STANDARD',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.3)',
    prestigeRank: 1,
  },
  RARE: {
    label: 'RARE • ĐỒNG',
    color: '#e59a64',
    bg: 'rgba(217, 145, 91, 0.14)',
    border: 'rgba(217, 145, 91, 0.38)',
    prestigeRank: 2,
  },
  EPIC: {
    label: 'EPIC • BẠCH KIM',
    color: '#e2e8f0',
    bg: 'rgba(226, 232, 240, 0.14)',
    border: 'rgba(226, 232, 240, 0.38)',
    prestigeRank: 3,
  },
  LEGENDARY: {
    label: 'LEGENDARY • HOÀNG KIM',
    color: '#f6c453',
    bg: 'rgba(246, 196, 83, 0.15)',
    border: 'rgba(246, 196, 83, 0.45)',
    prestigeRank: 4,
  },
  ARBITER: {
    label: 'ARBITER • TRỌNG TÀI',
    color: '#34d399',
    bg: 'linear-gradient(135deg, rgba(16,185,129,0.2), rgba(246,196,83,0.14))',
    border: 'rgba(16, 185, 129, 0.52)',
    prestigeRank: 5,
  },
  MYTHIC: {
    label: 'MYTHIC • TVP VERIFIED',
    color: '#ff2a4b',
    bg: 'rgba(255, 42, 75, 0.18)',
    border: 'rgba(255, 42, 75, 0.52)',
    prestigeRank: 6,
  },
  SOVEREIGN: {
    label: 'SOVEREIGN • OFFICIAL',
    color: '#fb7185',
    bg: 'linear-gradient(135deg, rgba(255,42,75,0.22), rgba(248,250,252,0.14))',
    border: 'rgba(251, 113, 133, 0.55)',
    prestigeRank: 7,
  },
};

export const FRAME_SOURCE_LABELS: Record<FrameSourceType, string> = {
  DEFAULT: 'Mặc định hệ thống',
  SEASON_RANK: 'BXH Mùa Giải (Top Rank)',
  EVENT_REWARD: 'Phần thưởng Sự kiện',
  VERIFIED_PARTNER: 'Vinh danh Thương hiệu / KOL',
  ADMIN_HONOR: 'Admin Trao Danh Dự',
  OPERATOR_OFFICIAL: 'Độc quyền Người Phụ Trách / Trọng Tài',
  STAFF_OFFICIAL: 'Độc quyền Ban Quản Trị',
};

function buildCompetitive10TierCatalog(): AvatarFrameCatalogItem[] {
  const items: AvatarFrameCatalogItem[] = [];

  // 1. TIER 1–4: COMMON UNIFIED SHAPE (NO GAME / MODE DISTINCTION — PERMANENT CAREER MILESTONES)
  const commonSpecs: Array<{
    tier: number;
    rarity: FrameRarity;
    sourceType: FrameSourceType;
    displayName: string;
    subtitle: string;
    description: string;
    seal: string;
    holders: number;
    equipped: number;
    criteria: string[];
  }> = [
    {
      tier: 1,
      rarity: 'COMMON',
      sourceType: 'DEFAULT',
      displayName: 'Cấp 1 • Khung Sắt Thô (Iron)',
      subtitle: 'Tầng 1 (Chung) • Xám sắt • Sắt thô',
      description:
        'Khung khởi đầu chuẩn TVP với vành sắt đúc nhám nguyên bản và 4 ngàm định vị chiến thuật đối xứng, dùng chung cho mọi tựa game.',
      seal: 'I',
      holders: 1240,
      equipped: 615,
      criteria: [
        'Hoàn tất xác thực Email & liên kết tối thiểu 1 Game UID hợp lệ',
        'Hoàn thành tối thiểu 1 giải đấu chính thức (0 No-Show)',
        'Điểm Fair-Play duy trì từ 80% trở lên',
      ],
    },
    {
      tier: 2,
      rarity: 'RARE',
      sourceType: 'EVENT_REWARD',
      displayName: 'Cấp 2 • Khung Chiến Binh Đồng (Bronze)',
      subtitle: 'Tầng 1 (Chung) • Nâu đồng • Đồng',
      description:
        'Vành đồng rèn hai tầng ánh kim ấm kèm đinh tán 4 hướng và giáp má hai bên, ghi nhận tuyển thủ vượt giai đoạn tập sự.',
      seal: 'II',
      holders: 540,
      equipped: 298,
      criteria: [
        'Hoàn thành tối thiểu 5 giải đấu hợp lệ (hoặc 1 chuỗi Sự kiện chính thức)',
        'Tổng số trận thi đấu hoàn tất ≥ 15 trận (không bỏ giải giữa chừng)',
        'Điểm Fair-Play ≥ 85% • Không có công nợ phạt chưa tất toán',
      ],
    },
    {
      tier: 3,
      rarity: 'RARE',
      sourceType: 'SEASON_RANK',
      displayName: 'Cấp 3 • Khung Tinh Nhuệ Bạc (Silver)',
      subtitle: 'Tầng 1 (Chung) • Bạc trắng • Bạc',
      description:
        'Vành bạc trắng đánh bóng vát cạnh sắc nét, gắn đôi nẹp cánh bạc đối xứng và hiệu ứng ánh sáng quét chéo định kỳ.',
      seal: 'III',
      holders: 318,
      equipped: 186,
      criteria: [
        'Hoàn thành tối thiểu 15 giải đấu hợp lệ trên nền tảng',
        'Đạt ít nhất 3 lần lọt Top 4 (hoặc Top 15% phòng Battle Royale)',
        'Điểm Fair-Play ≥ 88% • 0 án phạt kỷ luật trong 30 ngày gần nhất',
      ],
    },
    {
      tier: 4,
      rarity: 'LEGENDARY',
      sourceType: 'SEASON_RANK',
      displayName: 'Cấp 4 • Khung Hoàng Kim (Gold)',
      subtitle: 'Tầng 1 (Chung) • Vàng kim • Vàng',
      description:
        'Đỉnh cao Tầng 1 với vành vàng chạm khắc viền đôi, nguyệt quế ôm đáy, vương miện mini 3 chấu ở đỉnh và hào quang vàng xoay nhẹ.',
      seal: 'IV',
      holders: 164,
      equipped: 122,
      criteria: [
        'Hoàn thành ≥ 30 giải đấu hợp lệ HOẶC đạt ≥ 1.000 SeasonPoints trong 1 mùa',
        'Từng giành tối thiểu 1 chức Vô địch (Top 1) ở bất kỳ giải chính thức nào',
        'Điểm Fair-Play ≥ 90% • 0 án phạt vi phạm nghiêm trọng',
      ],
    },
  ];

  for (const s of commonSpecs) {
    const pal = COMPETITIVE_TIER_PALETTES[s.tier]!;
    items.push({
      frameKey: `TVP_TIER_${s.tier}_${pal.code}_COMMON`,
      displayName: s.displayName,
      subtitle: s.subtitle,
      description: s.description,
      rarity: s.rarity,
      sourceType: s.sourceType,
      visualPreset: 'TIER_PARAMETRIC',
      assetType: 'PRESET_SVG',
      assetUrl: null,
      durationPolicy: 'PERMANENT',
      defaultDurationDays: null,
      brandSealText: s.seal,
      tierLevel: s.tier,
      gameScope: 'COMMON',
      modeScope: 'ANY',
      materialLabel: pal.materialLabel,
      unlockCriteria: s.criteria,
      isLimited: false,
      maxSupply: null,
      isPurchasable: false,
      isActive: true,
      sortOrder: s.tier * 10,
      activeHolders: s.holders,
      equippedHolders: s.equipped,
    });
  }

  // 2. TIER 5–8: GAME-SPECIFIC SILHOUETTE (NO SOLO/TEAM SPLIT — SEASONAL 90 DAYS + PERMANENT LEGACY BADGE)
  const games: CompetitiveGameScope[] = ['AOV', 'FREE_FIRE', 'PUBG_MOBILE', 'WILD_RIFT'];
  const midTierMeta: Array<{
    tier: number;
    rarity: FrameRarity;
    holdersBase: number;
    limitPerGame: number | null;
    extraCraft: string;
    buildCriteria: (gameName: string) => string[];
  }> = [
    {
      tier: 5,
      rarity: 'EPIC',
      holdersBase: 86,
      limitPerGame: null,
      extraCraft: 'bề mặt bạch kim gương sáng cùng viên tinh thể chủ đạo khảm giữa đỉnh',
      buildCriteria: (g) => [
        `Lọt Top 25% BXH Mùa Giải riêng của ${g} (hoặc đạt ≥ 1.500 SeasonPoints ở ${g})`,
        `Hoàn tất tối thiểu 8 giải chính thức bộ môn ${g} trong mùa`,
        'Điểm Fair-Play ≥ 90% • Hiệu lực 90 ngày mùa kế tiếp + Legacy Badge vĩnh viễn',
      ],
    },
    {
      tier: 6,
      rarity: 'EPIC',
      holdersBase: 48,
      limitPerGame: null,
      extraCraft: 'cụm tinh thể ngọc lục bảo hai bên hông và mạch năng lượng xanh lục chạy dọc viền',
      buildCriteria: (g) => [
        `Lọt Top 10% BXH Mùa Giải bộ môn ${g}`,
        `Đạt tối thiểu 2 lần Top 3 giải chính thức bộ môn ${g} trong mùa`,
        'Điểm Fair-Play ≥ 92% • Tỷ lệ check-in đúng giờ ≥ 95%',
      ],
    },
    {
      tier: 7,
      rarity: 'LEGENDARY',
      holdersBase: 24,
      limitPerGame: 30,
      extraCraft: 'tầng cánh phụ mở rộng hai lớp kết hợp vòng năng lượng lam ngọc xoay quanh khung',
      buildCriteria: (g) => [
        `Lọt Top 5% (hoặc Top 30) BXH Mùa Giải bộ môn ${g}`,
        `Giành tối thiểu 2 chức Vô địch giải chính thức bộ môn ${g} trong mùa`,
        'Điểm Fair-Play ≥ 93% • 0 tranh chấp thua do vi phạm luật thi đấu',
      ],
    },
    {
      tier: 8,
      rarity: 'LEGENDARY',
      holdersBase: 9,
      limitPerGame: 10,
      extraCraft: 'bộ 3 viên hồng ngọc cắt giác rực cháy kèm vòng hào quang đỏ thẫm xoay ngược chiều',
      buildCriteria: (g) => [
        `Lọt Top 10 BXH Mùa Giải bộ môn ${g}`,
        `Giành ≥ 4 chức Vô địch (hoặc Top 3 ≥ 40% trên tối thiểu 12 giải ${g})`,
        'Điểm Fair-Play ≥ 95% • Đạt kiểm duyệt Anti-Farming / Anti-Smurf (Spec §22.4)',
      ],
    },
  ];

  for (const mt of midTierMeta) {
    const pal = COMPETITIVE_TIER_PALETTES[mt.tier]!;
    games.forEach((gameCode, gIdx) => {
      const gm = GAME_SCOPE_META[gameCode];
      const holders = Math.max(2, Math.round(mt.holdersBase * (gIdx < 2 ? 1 : 0.65)));
      items.push({
        frameKey: `TVP_TIER_${mt.tier}_${pal.code}_${gameCode}`,
        displayName: `Cấp ${mt.tier} • ${pal.name} ${gm.shortLabel}`,
        subtitle: `Tầng 2 (${gm.shortLabel}) • ${pal.colorLabel} • ${pal.materialLabel}`,
        description: `Phom dáng độc quyền ${gm.label} (${gm.motifTitle}): ${gm.motifDesc}, nâng tầm với ${mt.extraCraft}.`,
        rarity: mt.rarity,
        sourceType: 'SEASON_RANK',
        visualPreset: 'TIER_PARAMETRIC',
        assetType: 'PRESET_SVG',
        assetUrl: null,
        durationPolicy: 'SEASONAL_NEXT_SEASON',
        defaultDurationDays: 90,
        brandSealText: `${pal.code.slice(0, 3)}·${gameCode === 'PUBG_MOBILE' ? 'PG' : gameCode === 'FREE_FIRE' ? 'FF' : gameCode === 'WILD_RIFT' ? 'WR' : 'LQ'}`,
        tierLevel: mt.tier,
        gameScope: gameCode,
        modeScope: 'ANY',
        materialLabel: pal.materialLabel,
        unlockCriteria: mt.buildCriteria(gm.label),
        isLimited: Boolean(mt.limitPerGame),
        maxSupply: mt.limitPerGame,
        isPurchasable: false,
        isActive: true,
        sortOrder: mt.tier * 10 + gIdx,
        activeHolders: mt.limitPerGame ? Math.min(holders, mt.limitPerGame) : holders,
        equippedHolders: Math.max(1, Math.round((mt.limitPerGame ? Math.min(holders, mt.limitPerGame) : holders) * 0.85)),
      });
    });
  }

  // 3. TIER 9–10: APEX UNIQUE (GAME × SOLO / TEAM — STRICT SEASONAL SCARCITY PER SPEC §22.2–§22.4)
  const apexTiers: Array<{ tier: 9 | 10; rarity: FrameRarity }> = [
    { tier: 9, rarity: 'MYTHIC' },
    { tier: 10, rarity: 'MYTHIC' },
  ];

  for (const at of apexTiers) {
    const pal = COMPETITIVE_TIER_PALETTES[at.tier]!;
    const isMythic = at.tier === 10;
    games.forEach((gameCode, gIdx) => {
      const gm = GAME_SCOPE_META[gameCode];
      (['SOLO', 'TEAM'] as const).forEach((modeCode, mIdx) => {
        const isSolo = modeCode === 'SOLO';
        const modeBadge = isSolo ? gm.soloBadge : gm.teamBadge;
        const maxSupply = isMythic
          ? isSolo
            ? 1
            : gm.teamSize
          : isSolo
            ? 4
            : gm.teamSize * 2;
        const holders = Math.min(maxSupply, isMythic ? maxSupply : Math.max(1, maxSupply - 1));

        items.push({
          frameKey: `TVP_TIER_${at.tier}_${pal.code}_${gameCode}_${modeCode}`,
          displayName: `Cấp ${at.tier} • ${pal.name} ${gm.shortLabel} ${modeBadge}`,
          subtitle: `Độc Bản ${isSolo ? 'Solo' : 'Đội'} • ${gm.shortLabel} • ${pal.materialLabel}`,
          description: isSolo
            ? `Đỉnh cao cá nhân ${gm.label} (${modeBadge}): phom ${gm.motifTitle} kết hợp ${
                isMythic
                  ? 'vương miện tinh thể tím huyền thoại lơ lửng, 2 vòng hào quang ngược chiều và mũi thương độc tôn sắc bén'
                  : 'chóp tinh thể kim cương băng sắc nhọn vươn cao cùng đôi cánh sát thủ cắt giác'
              }.`
            : `Biểu tượng đế chế đồng đội ${gm.label} (${modeBadge}): phom ${gm.motifTitle} kết hợp vương miện hoàng gia khảm đúng ${gm.teamSize} tinh thể đội hình, ${
                isMythic
                  ? 'hào quang tinh thể đa sắc xoay kép và tia sao huyền thoại độc nhất #1 mùa giải'
                  : 'song cánh kim cương băng đa tầng và lõi năng lượng hợp lực bất bại'
              }.`,
          rarity: at.rarity,
          sourceType: 'SEASON_RANK',
          visualPreset: 'TIER_PARAMETRIC',
          assetType: 'PRESET_SVG',
          assetUrl: null,
          durationPolicy: 'SEASONAL_NEXT_SEASON',
          defaultDurationDays: 90,
          brandSealText: isMythic ? `#1 ${modeBadge}` : modeBadge,
          tierLevel: at.tier,
          gameScope: gameCode,
          modeScope: modeCode,
          materialLabel: pal.materialLabel,
          unlockCriteria: isMythic
            ? [
                `Quán Quân #1 tuyệt đối FINAL LEADERBOARD bảng ${gm.label} (${isSolo ? 'SOLO' : 'ĐỘI'})`,
                `Giành tối thiểu 3 chức Vô địch giải chính thức ${gm.label} ${modeBadge} trong mùa`,
                isSolo
                  ? 'Giới hạn 1 người duy nhất/mùa • Fair-Play ≥ 96% • Đạt eKYC & Anti-Smurf'
                  : `Giới hạn 1 đội vô địch (${gm.teamSize} thành viên Eligible Contributor thi đấu ≥ 70% trận theo Spec §22.3)`,
                'Hiệu lực trọn mùa kế tiếp (90 ngày) + Lưu vĩnh viễn Huy hiệu Di sản (#1 Legacy Badge)',
              ]
            : [
                `Chốt mùa trong ${isSolo ? 'Top 2–5' : 'Top 2–3 Đội'} FINAL LEADERBOARD bảng ${gm.label} (${isSolo ? 'SOLO' : 'ĐỘI'})`,
                isSolo
                  ? `Giới hạn 4 suất/mùa cho ${gm.label} ${modeBadge} • Fair-Play ≥ 95%`
                  : `Chỉ trao thành viên Eligible Contributor thi đấu thực tế ≥ 60% trận cùng đội (Spec §22.3)`,
                '0 án phạt kỷ luật toàn mùa • Tự động trao sau Season Close Review (90 ngày + Legacy Badge)',
              ],
          isLimited: true,
          maxSupply,
          isPurchasable: false,
          isActive: true,
          sortOrder: at.tier * 10 + gIdx * 2 + mIdx,
          activeHolders: holders,
          equippedHolders: holders,
        });
      });
    });
  }

  return items;
}

export const DEFAULT_AVATAR_FRAME_CATALOG: AvatarFrameCatalogItem[] = [
  ...buildCompetitive10TierCatalog(),
  {
    frameKey: 'TVP_ARBITER_INITIATE',
    displayName: 'Khung Tập Sự Trọng Tài',
    subtitle: 'Người Phụ Trách Cấp 1 • Hạng Probation (OP1)',
    description:
      'Khung khởi đầu chính thức dành cho Người Phụ Trách mới được phê duyệt: vành thép Ngọc Lục Bảo tối giản, vòng hiệu chuẩn đơn, tinh thể công lý và ấn triện OP1.',
    rarity: 'ARBITER',
    sourceType: 'OPERATOR_OFFICIAL',
    visualPreset: 'TVP_ARBITER_INITIATE',
    assetType: 'PRESET_SVG',
    assetUrl: null,
    durationPolicy: 'PERMANENT',
    defaultDurationDays: null,
    brandSealText: 'OP1',
    operatorTier: 'PROBATION',
    unlockCriteria: [
      'Đủ 18 tuổi từ ngày sinh & hoàn tất định danh eKYC',
      'Điểm Fair-Play từ 90% • 0 nợ phạt • 0 án kỷ luật',
      'Được duyệt đơn nâng cấp Player → Người Phụ Trách (Tự động cấp)',
    ],
    isLimited: false,
    maxSupply: null,
    isPurchasable: false,
    isActive: true,
    sortOrder: 210,
    activeHolders: 18,
    equippedHolders: 15,
  },
  {
    frameKey: 'TVP_ARBITER_BRONZE',
    displayName: 'Khung Trọng Tài Huy Hiệu Đồng',
    subtitle: 'Người Phụ Trách Cấp 2 • Hạng Bronze (OP2)',
    description:
      'Giáp Đồng Rèn khảm Ngọc Lục Bảo dành cho Trọng tài đã vượt sát hạch bộ môn đầu tiên: ngàm định vị hai bên, đỉnh khiên lục bảo và ấn triện OP2.',
    rarity: 'ARBITER',
    sourceType: 'OPERATOR_OFFICIAL',
    visualPreset: 'TVP_ARBITER_BRONZE',
    assetType: 'PRESET_SVG',
    assetUrl: null,
    durationPolicy: 'PERMANENT',
    defaultDurationDays: null,
    brandSealText: 'OP2',
    operatorTier: 'BRONZE',
    unlockCriteria: [
      'Vượt qua tối thiểu 1 bài thi Sát Hạch bộ môn (CCR-012)',
      'Hoàn thành từ 5 giải đấu thực tế • 0 No-Show ca trực',
      'Độ tin cậy SLA từ 95% • Đánh giá tuyển thủ từ 4.5 ★',
    ],
    isLimited: false,
    maxSupply: null,
    isPurchasable: false,
    isActive: true,
    sortOrder: 220,
    activeHolders: 14,
    equippedHolders: 12,
  },
  {
    frameKey: 'TVP_ARBITER_GUARDIAN',
    displayName: 'Khung Trọng Tài Công Lý',
    subtitle: 'Người Phụ Trách Cấp 3 • Hạng Silver (OP)',
    description:
      'Khung bảo chứng công bằng dành cho Trọng tài chính thức hạng Silver: đôi cánh Ngọc Lục Bảo–Hoàng Kim, biểu tượng Cán Cân Công Lý ở đỉnh, 2 vòng quỹ đạo hiệu chuẩn và ấn triện OP.',
    rarity: 'ARBITER',
    sourceType: 'OPERATOR_OFFICIAL',
    visualPreset: 'TVP_ARBITER_GUARDIAN',
    assetType: 'PRESET_SVG',
    assetUrl: null,
    durationPolicy: 'PERMANENT',
    defaultDurationDays: null,
    brandSealText: 'OP',
    operatorTier: 'SILVER',
    unlockCriteria: [
      'Đạt chứng chỉ sát hạch từ 2 bộ môn / chế độ trở lên',
      'Hoàn thành từ 20 giải đấu • Độ tin cậy SLA từ 97%',
      'Đánh giá tuyển thủ từ 4.7 ★ • 0 án phạt kỷ luật trong mùa',
    ],
    isLimited: true,
    maxSupply: 200,
    isPurchasable: false,
    isActive: true,
    sortOrder: 230,
    activeHolders: 26,
    equippedHolders: 24,
  },
  {
    frameKey: 'TVP_ARBITER_GRANDMASTER',
    displayName: 'Khung Đại Trọng Tài Hoàng Kim',
    subtitle: 'Người Phụ Trách Cấp 4 • Hạng Gold Tối Thượng (OP★)',
    description:
      'Đỉnh cao danh dự của đội ngũ điều hành giải đấu: đôi cánh Hoàng Kim–Ngọc Lục Bảo hai tầng, Cán Cân Công Lý đính Hồng Ngọc Đỏ Laser, 3 vòng quỹ đạo và ấn triện OP★ siêu hiếm.',
    rarity: 'ARBITER',
    sourceType: 'OPERATOR_OFFICIAL',
    visualPreset: 'TVP_ARBITER_GRANDMASTER',
    assetType: 'PRESET_SVG',
    assetUrl: null,
    durationPolicy: 'PERMANENT',
    defaultDurationDays: null,
    brandSealText: 'OP★',
    operatorTier: 'GOLD',
    unlockCriteria: [
      'Đạt hạng GOLD Tier • Điều hành từ 40 giải (gồm BR 52 hoặc 16+ đội)',
      'Độ tin cậy SLA từ 99% • Đánh giá từ 4.85 ★ (tối thiểu 30 lượt)',
      '0 án phạt toàn sự nghiệp & được Hội đồng Quản trị xét duyệt',
    ],
    isLimited: true,
    maxSupply: 30,
    isPurchasable: false,
    isActive: true,
    sortOrder: 240,
    activeHolders: 6,
    equippedHolders: 6,
  },
  {
    frameKey: 'TVP_SOVEREIGN_SEAL',
    displayName: 'Khung Hoàng Đế Quản Trị',
    subtitle: 'Hội Đồng Quản Trị & Tier-0 Master',
    description:
      'Khung bảo chứng chính chủ cấp cao nhất của TVP Command OS: giáp lục giác Bạch Kim–Đỏ Laser, đôi cánh hộ vệ và con dấu xác thực chính thức.',
    rarity: 'SOVEREIGN',
    sourceType: 'STAFF_OFFICIAL',
    visualPreset: 'TVP_SOVEREIGN_SEAL',
    assetType: 'PRESET_SVG',
    assetUrl: null,
    durationPolicy: 'PERMANENT',
    defaultDurationDays: null,
    brandSealText: 'OS',
    unlockCriteria: [
      'Nhân viên nội bộ được tuyển dụng chính thức & SUPREME_MASTER ký duyệt khởi tạo tài khoản RBAC',
      'Đủ 18 tuổi lao động, xác thực hồ sơ nhân sự & bắt buộc kích hoạt MFA TOTP/FIDO2',
      'Tự động cấp khi khởi tạo tài khoản nhân sự • Tự động gỡ & khóa khi Offboarding',
    ],
    isLimited: true,
    maxSupply: 50,
    isPurchasable: false,
    isActive: true,
    sortOrder: 260,
    activeHolders: 8,
    equippedHolders: 8,
  },
];

const LEGACY_FRAME_KEY_ALIASES: Record<string, string> = {
  TVP_STANDARD_STEEL: 'TVP_TIER_1_IRON_COMMON',
  BRONZE_VANGUARD: 'TVP_TIER_2_BRONZE_COMMON',
  TITANIUM_AEGIS: 'TVP_TIER_5_PLATINUM_AOV',
  GENESIS_GOLD_CHAMPION: 'TVP_TIER_4_GOLD_COMMON',
  TVP_CRIMSON_MYTHIC: 'TVP_TIER_10_MYTHIC_AOV_TEAM',
};

export function resolveFrameFromCatalog(
  frameKey: string | null | undefined,
  catalog: AvatarFrameCatalogItem[] = DEFAULT_AVATAR_FRAME_CATALOG,
): AvatarFrameCatalogItem | null {
  if (!frameKey || frameKey === 'NONE') return null;
  const direct = catalog.find((f) => f.frameKey === frameKey);
  if (direct) return direct;
  const aliased = LEGACY_FRAME_KEY_ALIASES[frameKey];
  if (aliased) {
    return catalog.find((f) => f.frameKey === aliased) ?? null;
  }
  return null;
}

interface PrestigeAvatarFrameProps {
  initials: string;
  avatarUrl?: string | null;
  preset: FrameVisualPreset | 'NONE';
  assetType?: FrameAssetType;
  assetUrl?: string | null;
  sealText?: string;
  tierLevel?: number;
  gameScope?: CompetitiveGameScope;
  modeScope?: CompetitiveModeScope;
  size?: 'sm' | 'md' | 'lg' | 'showcase';
  hiddenUgc?: boolean;
  title?: string;
}

const SIZE_MAP: Record<NonNullable<PrestigeAvatarFrameProps['size']>, { box: number; core: number; font: number }> = {
  sm: { box: 46, core: 29, font: 10.5 },
  md: { box: 68, core: 43, font: 15 },
  lg: { box: 96, core: 60, font: 21 },
  showcase: { box: 132, core: 80, font: 28 },
};

export const PrestigeAvatarFrame: React.FC<PrestigeAvatarFrameProps> = ({
  initials,
  avatarUrl,
  preset,
  assetType = 'PRESET_SVG',
  assetUrl,
  sealText,
  tierLevel = 1,
  gameScope = 'COMMON',
  modeScope = 'ANY',
  size = 'lg',
  hiddenUgc = false,
  title,
}) => {
  const uid = useId().replace(/:/g, '');
  const [cdnFailed, setCdnFailed] = useState(false);
  const dims = SIZE_MAP[size];
  const isFrameless = preset === 'NONE';
  const isParametric = preset === 'TIER_PARAMETRIC';
  const tierPalette = COMPETITIVE_TIER_PALETTES[Math.max(1, Math.min(10, Math.round(tierLevel)))] ?? COMPETITIVE_TIER_PALETTES[1];
  const useCdnOverlay =
    !isFrameless &&
    !cdnFailed &&
    Boolean(assetUrl && /^https?:\/\//i.test(assetUrl)) &&
    (assetType === 'IMAGE_OVERLAY' || assetType === 'SVG_URL');
  const isCompact = size === 'sm';
  const hasSheen =
    !isFrameless &&
    ((isParametric && tierLevel >= 3) ||
      preset === 'TITANIUM_AEGIS' ||
      preset === 'GENESIS_SOLAR_CROWN' ||
      preset === 'TVP_ARBITER_BRONZE' ||
      preset === 'TVP_ARBITER_GUARDIAN' ||
      preset === 'TVP_ARBITER_GRANDMASTER' ||
      preset === 'TVP_CRIMSON_MYTHIC' ||
      preset === 'TVP_SOVEREIGN_SEAL');
  const hasEmbers =
    !isFrameless &&
    ((isParametric && tierLevel >= 6) ||
      preset === 'GENESIS_SOLAR_CROWN' ||
      preset === 'TVP_ARBITER_BRONZE' ||
      preset === 'TVP_ARBITER_GUARDIAN' ||
      preset === 'TVP_ARBITER_GRANDMASTER' ||
      preset === 'TVP_CRIMSON_MYTHIC' ||
      preset === 'TVP_SOVEREIGN_SEAL');

  return (
    <div
      className={`paf-root paf-preset-${preset.toLowerCase()} paf-size-${size}`}
      style={{ width: dims.box, height: dims.box }}
      title={title || (isFrameless ? 'Không trang bị khung (Avatar mặc định)' : undefined)}
    >
      {/* Ambient aura glow for higher prestige tiers */}
      {!isFrameless && preset !== 'STEEL_TACTICAL' && (!isParametric || tierLevel >= 2) && (
        <span
          className="paf-aura"
          style={
            isParametric
              ? {
                  background: `radial-gradient(circle, ${tierPalette.aura} 0%, transparent 70%)`,
                }
              : undefined
          }
          aria-hidden="true"
        />
      )}

      {/* Floating spark / ember motes for Gem/Apex/Arbiter/Sovereign */}
      {hasEmbers && !isCompact && (
        <span className="paf-particles" aria-hidden="true">
          <i className="paf-mote paf-mote-1" style={isParametric ? { background: tierPalette.gemHi } : undefined} />
          <i className="paf-mote paf-mote-2" style={isParametric ? { background: tierPalette.gem } : undefined} />
          <i className="paf-mote paf-mote-3" style={isParametric ? { background: tierPalette.c1 } : undefined} />
          <i className="paf-mote paf-mote-4" style={isParametric ? { background: tierPalette.gemHi } : undefined} />
          {((isParametric && tierLevel >= 9) ||
            preset === 'TVP_ARBITER_GUARDIAN' ||
            preset === 'TVP_ARBITER_GRANDMASTER' ||
            preset === 'TVP_CRIMSON_MYTHIC' ||
            preset === 'TVP_SOVEREIGN_SEAL') && (
            <>
              <i className="paf-mote paf-mote-5" style={isParametric ? { background: tierPalette.gem } : undefined} />
              <i className="paf-mote paf-mote-6" style={isParametric ? { background: '#fef08a' } : undefined} />
            </>
          )}
        </span>
      )}

      {/* Central Portrait Core */}
      <div
        className={`paf-core ${isFrameless ? 'paf-core-frameless' : ''} ${hasSheen ? 'paf-core-sheen' : ''}`}
        style={{ width: dims.core, height: dims.core, fontSize: dims.font }}
      >
        {hiddenUgc ? (
          <span className="paf-initials" style={{ opacity: 0.7 }}>
            🙈
          </span>
        ) : avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt={initials} className="paf-img" />
        ) : (
          <span className="paf-initials">{initials}</span>
        )}
      </div>

      {/* Dynamic CDN Asset Overlay (Zero-deploy seasonal/event frames) with automatic preset SVG fallback */}
      {useCdnOverlay && assetUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={assetUrl}
          alt={title || 'Avatar Frame'}
          className="paf-svg"
          style={{ width: dims.box, height: dims.box, objectFit: 'contain' }}
          onError={() => setCdnFailed(true)}
        />
      )}

      {/* Handcrafted Multi-Layered Architectural Vector Crest (omitted when frameless or CDN image overlay active) */}
      {!isFrameless && !useCdnOverlay && (
      <svg
        className="paf-svg"
        viewBox="0 0 120 120"
        width={dims.box}
        height={dims.box}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-steel`} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="50%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>

          <linearGradient id={`${uid}-bronze`} x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f6c293" />
            <stop offset="45%" stopColor="#c87a45" />
            <stop offset="85%" stopColor="#7c3d18" />
            <stop offset="100%" stopColor="#eab07d" />
          </linearGradient>

          <linearGradient id={`${uid}-titanium`} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="32%" stopColor="#cbd5e1" />
            <stop offset="68%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#f1f5f9" />
          </linearGradient>

          <linearGradient id={`${uid}-gold`} x1="12" y1="6" x2="108" y2="114" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff5c2" />
            <stop offset="28%" stopColor="#f6c453" />
            <stop offset="64%" stopColor="#c77d12" />
            <stop offset="100%" stopColor="#fde08d" />
          </linearGradient>

          <linearGradient id={`${uid}-arbiter`} x1="10" y1="8" x2="110" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="38%" stopColor="#10b981" />
            <stop offset="72%" stopColor="#047857" />
            <stop offset="100%" stopColor="#f6c453" />
          </linearGradient>

          <linearGradient id={`${uid}-crimson`} x1="10" y1="8" x2="110" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ff6b81" />
            <stop offset="35%" stopColor="#ff2a4b" />
            <stop offset="72%" stopColor="#881337" />
            <stop offset="100%" stopColor="#f6c453" />
          </linearGradient>

          <linearGradient id={`${uid}-sovereign`} x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="32%" stopColor="#fda4af" />
            <stop offset="64%" stopColor="#ff2a4b" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>

          <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ================= 1. STEEL_TACTICAL (COMMON) ================= */}
        {preset === 'STEEL_TACTICAL' && (
          <g>
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-steel)`} strokeWidth="2.4" />
            <circle cx="60" cy="60" r="46" stroke="rgba(148,163,184,0.28)" strokeWidth="1" strokeDasharray="16 8" />
            {/* 4 Precision Tactical Reticle Notches */}
            <path d="M56 14 H64 L62 19 H58 Z" fill="#94a3b8" />
            <path d="M56 106 H64 L62 101 H58 Z" fill="#64748b" />
            <path d="M14 56 V64 L19 62 V58 Z" fill="#94a3b8" />
            <path d="M106 56 V64 L101 62 V58 Z" fill="#94a3b8" />
          </g>
        )}

        {/* ================= 2. BRONZE_VANGUARD (RARE) ================= */}
        {preset === 'BRONZE_VANGUARD' && (
          <g>
            {/* Outer Forged Ring */}
            <circle cx="60" cy="60" r="41.5" stroke={`url(#${uid}-bronze)`} strokeWidth="3.2" />
            <circle cx="60" cy="60" r="46.5" stroke="rgba(217,145,91,0.42)" strokeWidth="1.1" strokeDasharray="24 8 6 8" />
            {/* Sculpted Left & Right Armor Flank Wings */}
            <path
              d="M17 44 L7 52 L11 60 L7 68 L17 76 L21 69 L16 60 L21 51 Z"
              fill={`url(#${uid}-bronze)`}
              stroke="#3b1b0a"
              strokeWidth="1"
            />
            <path
              d="M103 44 L113 52 L109 60 L113 68 L103 76 L99 69 L104 60 L99 51 Z"
              fill={`url(#${uid}-bronze)`}
              stroke="#3b1b0a"
              strokeWidth="1"
            />
            {/* Top Vanguard Crest Chevron */}
            <path
              d="M49 17 L60 8 L71 17 L66 22 L60 16 L54 22 Z"
              fill={`url(#${uid}-bronze)`}
              stroke="#451e0b"
              strokeWidth="0.9"
            />
            {/* 4 Forged Rivets */}
            <circle cx="31" cy="31" r="2.2" fill="#f6c293" stroke="#5c2d12" strokeWidth="0.8" />
            <circle cx="89" cy="31" r="2.2" fill="#f6c293" stroke="#5c2d12" strokeWidth="0.8" />
            <circle cx="31" cy="89" r="2.2" fill="#f6c293" stroke="#5c2d12" strokeWidth="0.8" />
            <circle cx="89" cy="89" r="2.2" fill="#f6c293" stroke="#5c2d12" strokeWidth="0.8" />
            {/* Bottom Vanguard Shield Plate */}
            {!isCompact && (
              <g>
                <path
                  d="M47 97 L60 109 L73 97 L68 93 H52 Z"
                  fill="#1a1210"
                  stroke={`url(#${uid}-bronze)`}
                  strokeWidth="1.6"
                />
                {sealText && (
                  <text
                    x="60"
                    y="102.5"
                    textAnchor="middle"
                    fill="#f6c293"
                    fontSize="7.2"
                    fontWeight="800"
                    letterSpacing="0.8"
                  >
                    {sealText}
                  </text>
                )}
              </g>
            )}
          </g>
        )}

        {/* ================= 3. TITANIUM_AEGIS (EPIC) ================= */}
        {preset === 'TITANIUM_AEGIS' && (
          <g>
            {/* Rotating Radar Telemetry Ring */}
            <g className="paf-spin-slow">
              <circle
                cx="60"
                cy="60"
                r="49"
                stroke={`url(#${uid}-titanium)`}
                strokeWidth="1.2"
                strokeDasharray="20 12 4 12"
                opacity="0.72"
              />
            </g>
            {/* Octagonal Precision Titanium Shield Bezel */}
            <polygon
              points="42,15 78,15 105,42 105,78 78,105 42,105 15,78 15,42"
              stroke={`url(#${uid}-titanium)`}
              strokeWidth="2.4"
              fill="none"
              opacity="0.85"
            />
            {/* Inner Chrome Ring */}
            <circle cx="60" cy="60" r="40.5" stroke={`url(#${uid}-titanium)`} strokeWidth="2.8" />
            {/* Sleek Aerodynamic Wing Fins */}
            <path
              d="M15 41 L4 49 L9 60 L4 71 L15 79 L19 70 L14 60 L19 50 Z"
              fill={`url(#${uid}-titanium)`}
              stroke="#1e293b"
              strokeWidth="0.9"
            />
            <path
              d="M105 41 L116 49 L111 60 L116 71 L105 79 L101 70 L106 60 L101 50 Z"
              fill={`url(#${uid}-titanium)`}
              stroke="#1e293b"
              strokeWidth="0.9"
            />
            {/* Top Cut Diamond Apex Jewel */}
            <polygon
              points="60,5 68,15 60,24 52,15"
              fill="#f8fafc"
              stroke="#64748b"
              strokeWidth="1.2"
              filter={`url(#${uid}-glow)`}
            />
            <polygon points="60,8 65,15 60,20 55,15" fill="#cbd5e1" />
            {/* Bottom Aegis Ribbon */}
            {!isCompact && (
              <g>
                <path
                  d="M42 97 L50 107 H70 L78 97 L72 93 H48 Z"
                  fill="#0f172a"
                  stroke={`url(#${uid}-titanium)`}
                  strokeWidth="1.5"
                />
                {sealText && (
                  <text
                    x="60"
                    y="103"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="6.5"
                    fontWeight="800"
                    letterSpacing="1"
                  >
                    {sealText}
                  </text>
                )}
              </g>
            )}
          </g>
        )}

        {/* ================= 4. GENESIS_SOLAR_CROWN (LEGENDARY) ================= */}
        {preset === 'GENESIS_SOLAR_CROWN' && (
          <g>
            {/* Outer Counter-Rotating Solar Energy Arcs */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="51"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.4"
                strokeDasharray="34 22 10 22"
                opacity="0.78"
              />
            </g>
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r="46.5"
                stroke="#fde68a"
                strokeWidth="1"
                strokeDasharray="12 18"
                opacity="0.65"
              />
            </g>

            {/* Primary Beveled Gold Ring */}
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-gold)`} strokeWidth="3.4" filter={`url(#${uid}-glow)`} />
            <circle cx="60" cy="60" r="38" stroke="rgba(255,245,194,0.45)" strokeWidth="0.9" />

            {/* Sculpted Symmetrical Golden Laurel Branches (Left) */}
            <g fill={`url(#${uid}-gold)`} stroke="#522c04" strokeWidth="0.6">
              <path d="M18 82 C9 74 7 63 10 53 C14 59 17 69 22 76 Z" />
              <path d="M14 66 C5 56 6 44 12 34 C15 42 16 52 19 60 Z" />
              <path d="M17 48 C10 38 14 26 23 19 C23 28 22 37 22 44 Z" />
              <path d="M26 93 C16 89 12 80 14 72 C20 77 24 84 31 89 Z" />
            </g>

            {/* Sculpted Symmetrical Golden Laurel Branches (Right) */}
            <g fill={`url(#${uid}-gold)`} stroke="#522c04" strokeWidth="0.6">
              <path d="M102 82 C111 74 113 63 110 53 C106 59 103 69 98 76 Z" />
              <path d="M106 66 C115 56 114 44 108 34 C105 42 104 52 101 60 Z" />
              <path d="M103 48 C110 38 106 26 97 19 C97 28 98 37 98 44 Z" />
              <path d="M94 93 C104 89 108 80 106 72 C100 77 96 84 89 89 Z" />
            </g>

            {/* 3-Prong Forged Champion Crown at 12 o'clock */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M44 22 L47 9 L55 15 L60 4 L65 15 L73 9 L76 22 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#6b3806"
                strokeWidth="1"
                strokeLinejoin="round"
              />
              {/* Crimson Centerpiece Gem in Crown */}
              <polygon points="60,11 63.5,16 60,20.5 56.5,16" fill="#ff2a4b" stroke="#fff5c2" strokeWidth="0.8" />
            </g>

            {/* Bottom Champion Crest Plate */}
            {!isCompact && (
              <g>
                <path
                  d="M41 96 L48 109 H72 L79 96 L71 92 H49 Z"
                  fill="#171108"
                  stroke={`url(#${uid}-gold)`}
                  strokeWidth="1.8"
                />
                {sealText && (
                  <text
                    x="60"
                    y="103.5"
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="7.4"
                    fontWeight="900"
                    letterSpacing="1.2"
                  >
                    {sealText}
                  </text>
                )}
              </g>
            )}
          </g>
        )}

        {/* ================= 4A-1. TVP_ARBITER_INITIATE (ARBITER TIER 1 — PROBATION / OP1) ================= */}
        {preset === 'TVP_ARBITER_INITIATE' && (
          <g>
            {/* Outer Precision Jade-Slate Calibration Arc */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="47.5"
                stroke={`url(#${uid}-arbiter)`}
                strokeWidth="1.2"
                strokeDasharray="20 14 6 14"
                opacity="0.72"
              />
            </g>

            {/* Clean Jade-Steel Dual Ring */}
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-steel)`} strokeWidth="2.8" />
            <circle cx="60" cy="60" r="38" stroke="#10b981" strokeWidth="1.15" opacity="0.88" />

            {/* Minimalist Tactical Emerald Compass Tabs */}
            <path d="M16 55 L11 60 L16 65 L20 62 V58 Z" fill="#10b981" stroke="#064e3b" strokeWidth="0.7" />
            <path d="M104 55 L109 60 L104 65 L100 62 V58 Z" fill="#10b981" stroke="#064e3b" strokeWidth="0.7" />

            {/* Top Emerald Initiate Diamond */}
            <polygon points="60,8 65.5,16 60,23 54.5,16" fill="#10b981" stroke="#cbd5e1" strokeWidth="1" />
            <polygon points="60,11.5 62.5,16 60,19.5 57.5,16" fill="#d1fae5" />

            {/* Bottom Compact Shield Seal (OP1) */}
            <g>
              <path
                d="M49 94 H71 L69 105 L60 110.5 L51 105 Z"
                fill="#071a15"
                stroke="#10b981"
                strokeWidth="1.4"
              />
              <text
                x="60"
                y="103.5"
                textAnchor="middle"
                fill="#a7f3d0"
                fontSize={isCompact ? '6.4' : '7.2'}
                fontWeight="900"
                fontFamily="monospace"
                letterSpacing="0.8"
              >
                {sealText || 'OP1'}
              </text>
            </g>
          </g>
        )}

        {/* ================= 4A-2. TVP_ARBITER_BRONZE (ARBITER TIER 2 — BRONZE CERTIFIED / OP2) ================= */}
        {preset === 'TVP_ARBITER_BRONZE' && (
          <g>
            {/* Outer Bronze-Emerald Telemetry Orbit */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="49.5"
                stroke={`url(#${uid}-bronze)`}
                strokeWidth="1.35"
                strokeDasharray="24 12 8 12"
                opacity="0.85"
              />
              <circle cx="60" cy="10.5" r="2" fill="#6ee7b7" />
              <circle cx="60" cy="109.5" r="2" fill="#f6c293" />
            </g>

            {/* Symmetrical Bronze-Jade Armor Flank Shields */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M21 43 L9 50 L12 60 L9 70 L21 77 L24 68 L18 60 L24 52 Z"
                fill={`url(#${uid}-bronze)`}
                stroke="#064e3b"
                strokeWidth="0.9"
              />
              <path d="M16 53 L12 60 L16 67 L19 60 Z" fill="#10b981" />
              <path
                d="M99 43 L111 50 L108 60 L111 70 L99 77 L96 68 L102 60 L96 52 Z"
                fill={`url(#${uid}-bronze)`}
                stroke="#064e3b"
                strokeWidth="0.9"
              />
              <path d="M104 53 L108 60 L104 67 L101 60 Z" fill="#10b981" />
            </g>

            {/* Forged Bronze + Emerald Bezel */}
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-bronze)`} strokeWidth="3.2" />
            <circle cx="60" cy="60" r="37.7" stroke={`url(#${uid}-arbiter)`} strokeWidth="1.2" />

            {/* Top Bronze-Emerald Chevron Crest */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M46 18 L60 7 L74 18 L68 23 L60 15.5 L52 23 Z"
                fill={`url(#${uid}-bronze)`}
                stroke="#3b1b0a"
                strokeWidth="0.85"
              />
              <polygon points="60,9 64.5,16 60,22 55.5,16" fill="#10b981" stroke="#fde68a" strokeWidth="0.9" />
            </g>

            {/* Bottom Bronze-Rimmed Emerald Shield Seal (OP2) */}
            <g className="paf-seal-pulse">
              <path
                d="M48 93 H72 L70 105.5 L60 112 L50 105.5 Z"
                fill="#140c08"
                stroke={`url(#${uid}-bronze)`}
                strokeWidth="1.7"
              />
              <path d="M51 95.5 H69 L67.5 104 L60 109 L52.5 104 Z" fill="#065f46" />
              <text
                x="60"
                y="104"
                textAnchor="middle"
                fill="#fef3c7"
                fontSize={isCompact ? '6.5' : '7.3'}
                fontWeight="900"
                fontFamily="monospace"
                letterSpacing="0.8"
              >
                {sealText || 'OP2'}
              </text>
            </g>
          </g>
        )}

        {/* ================= 4B. TVP_ARBITER_GUARDIAN (ARBITER TIER 3 — SILVER / OP) ================= */}
        {preset === 'TVP_ARBITER_GUARDIAN' && (
          <g>
            {/* Outer Precision Emerald-Gold Calibration Orbit Ring */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="51.5"
                stroke={`url(#${uid}-arbiter)`}
                strokeWidth="1.6"
                strokeDasharray="30 14 8 14"
                filter={`url(#${uid}-glow)`}
              />
              <circle cx="60" cy="8.5" r="2.2" fill="#fde68a" />
              <circle cx="60" cy="111.5" r="2.2" fill="#34d399" />
            </g>

            {/* Inner Counter-Rotating Gold Balance Arc */}
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r="46.5"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.15"
                strokeDasharray="16 20"
                opacity="0.82"
              />
            </g>

            {/* Symmetrical Sculpted Arbiter Justice Shield-Wings (Left) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M21 52 C10 44 5 33 8 22 C14 29 20 35 27 40 C23 44 22 48 21 52 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#fde68a"
                strokeWidth="0.75"
              />
              <path
                d="M19 64 L5 58 L8 47 L19 52 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#064e3b"
                strokeWidth="0.7"
              />
              <path
                d="M23 78 C12 74 7 66 8 58 L20 64 C21 69 22 74 23 78 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#6ee7b7"
                strokeWidth="0.65"
              />
            </g>

            {/* Symmetrical Sculpted Arbiter Justice Shield-Wings (Right) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M99 52 C110 44 115 33 112 22 C106 29 100 35 93 40 C97 44 98 48 99 52 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#fde68a"
                strokeWidth="0.75"
              />
              <path
                d="M101 64 L115 58 L112 47 L101 52 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#064e3b"
                strokeWidth="0.7"
              />
              <path
                d="M97 78 C108 74 113 66 112 58 L100 64 C99 69 98 74 97 78 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#6ee7b7"
                strokeWidth="0.65"
              />
            </g>

            {/* Dual-Bezel Emerald & Gold Arbiter Core Ring */}
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-arbiter)`} strokeWidth="3.4" filter={`url(#${uid}-glow)`} />
            <circle cx="60" cy="60" r="37.6" stroke={`url(#${uid}-gold)`} strokeWidth="1.05" />

            {/* Top 12 o'clock Scales of Justice & Radiant Emerald Gem */}
            <g filter={`url(#${uid}-glow)`}>
              {/* Balance Beam */}
              <path
                d="M44 15 H76"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              {/* Twin Balance Pans */}
              <path d="M46 15 L42 22 H50 Z" fill={`url(#${uid}-gold)`} opacity="0.9" />
              <path d="M74 15 L70 22 H78 Z" fill={`url(#${uid}-gold)`} opacity="0.9" />
              {/* Central Emerald-Gold Spire Diamond */}
              <polygon
                points="60,4 66,14 60,23 54,14"
                fill="#10b981"
                stroke="#fde68a"
                strokeWidth="1.2"
              />
              <polygon points="60,8 63.2,14 60,19 56.8,14" fill="#d1fae5" />
            </g>

            {/* Bottom 6 o'clock Official Arbiter Shield Seal (OP) */}
            <g className="paf-seal-pulse" filter={`url(#${uid}-glow)`}>
              <path
                d="M48 92 H72 L70 106 L60 113 L50 106 Z"
                fill="#051711"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.8"
              />
              <path
                d="M51 94.5 H69 L67.5 104.5 L60 110 L52.5 104.5 Z"
                fill={`url(#${uid}-arbiter)`}
                opacity="0.92"
              />
              <text
                x="60"
                y="104.2"
                textAnchor="middle"
                fill="#ffffff"
                fontSize={isCompact ? '6.6' : '7.4'}
                fontWeight="900"
                letterSpacing="0.9"
              >
                {sealText || 'OP'}
              </text>
            </g>
          </g>
        )}

        {/* ================= 4C. TVP_ARBITER_GRANDMASTER (ARBITER TIER 4 — GOLD GRAND ARBITER / OP★) ================= */}
        {preset === 'TVP_ARBITER_GRANDMASTER' && (
          <g>
            {/* Outer Grand Gold-Emerald Compass Orbit Ring */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="53"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.8"
                strokeDasharray="34 12 8 12"
                filter={`url(#${uid}-glow)`}
              />
              <circle cx="60" cy="7" r="2.4" fill="#ff2a4b" stroke="#fde68a" strokeWidth="0.7" />
              <circle cx="60" cy="113" r="2.4" fill="#34d399" stroke="#fde68a" strokeWidth="0.7" />
              <circle cx="7" cy="60" r="2" fill="#fde68a" />
              <circle cx="113" cy="60" r="2" fill="#fde68a" />
            </g>

            {/* Middle Counter-Rotating Emerald Telemetry Ring */}
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r="47.5"
                stroke={`url(#${uid}-arbiter)`}
                strokeWidth="1.35"
                strokeDasharray="18 14 5 14"
                opacity="0.92"
              />
            </g>

            {/* Double-Layered Sculpted Grand Arbiter Phoenix Wings (Left) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M22 48 C8 38 3 25 7 14 C14 22 21 29 30 35 C25 40 23 44 22 48 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#fffbeb"
                strokeWidth="0.8"
              />
              <path
                d="M20 57 C9 52 3 44 4 34 C11 39 17 44 24 48 C21 51 20 54 20 57 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#fde68a"
                strokeWidth="0.75"
              />
              <path
                d="M19 67 L4 62 L7 52 L19 57 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#881337"
                strokeWidth="0.7"
              />
              <path
                d="M24 83 C11 79 5 70 7 61 L20 67 C21 73 22 78 24 83 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#6ee7b7"
                strokeWidth="0.7"
              />
            </g>

            {/* Double-Layered Sculpted Grand Arbiter Phoenix Wings (Right) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M98 48 C112 38 117 25 113 14 C106 22 99 29 90 35 C95 40 97 44 98 48 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#fffbeb"
                strokeWidth="0.8"
              />
              <path
                d="M100 57 C111 52 117 44 116 34 C109 39 103 44 96 48 C99 51 100 54 100 57 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#fde68a"
                strokeWidth="0.75"
              />
              <path
                d="M101 67 L116 62 L113 52 L101 57 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#881337"
                strokeWidth="0.7"
              />
              <path
                d="M96 83 C109 79 115 70 113 61 L100 67 C99 73 98 78 96 83 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#6ee7b7"
                strokeWidth="0.7"
              />
            </g>

            {/* Triple-Bezel Sovereign Gold & Emerald Core Ring */}
            <circle cx="60" cy="60" r="41.5" stroke={`url(#${uid}-gold)`} strokeWidth="3.6" filter={`url(#${uid}-glow)`} />
            <circle cx="60" cy="60" r="38.1" stroke={`url(#${uid}-arbiter)`} strokeWidth="1.3" />
            <circle cx="60" cy="60" r="35.8" stroke="#fde68a" strokeWidth="0.65" strokeDasharray="6 6" opacity="0.7" />

            {/* Top 12 o'clock Grand Scales of Justice + Sovereign Crimson Ruby Spire */}
            <g filter={`url(#${uid}-glow)`}>
              <path d="M40 15 H80" stroke={`url(#${uid}-gold)`} strokeWidth="2.3" strokeLinecap="round" />
              <path d="M43 15 L38.5 23 H47.5 Z" fill={`url(#${uid}-gold)`} />
              <path d="M77 15 L72.5 23 H81.5 Z" fill={`url(#${uid}-gold)`} />
              <path d="M49 15 L52 7 L56 14 M71 15 L68 7 L64 14" stroke={`url(#${uid}-gold)`} strokeWidth="1.4" strokeLinecap="round" />
              <polygon
                points="60,2 67,13 60,24 53,13"
                fill="#ff2a4b"
                stroke="#fde68a"
                strokeWidth="1.35"
              />
              <polygon points="60,6.5 63.5,13 60,19.5 56.5,13" fill="#fff1f2" />
            </g>

            {/* Bottom 6 o'clock Ornate Grand Arbiter Crest Seal (OP★) */}
            <g className="paf-seal-pulse" filter={`url(#${uid}-glow)`}>
              <path
                d="M46 91 H74 L71.5 106.5 L60 114.5 L48.5 106.5 Z"
                fill="#071612"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="2.1"
              />
              <path
                d="M49.5 94 H70.5 L68.5 104.5 L60 110.5 L51.5 104.5 Z"
                fill={`url(#${uid}-arbiter)`}
                stroke="#fde68a"
                strokeWidth="0.7"
              />
              <text
                x="60"
                y="104.2"
                textAnchor="middle"
                fill="#fffbeb"
                fontSize={isCompact ? '6.6' : '7.6'}
                fontWeight="900"
                fontFamily="monospace"
                letterSpacing="0.6"
              >
                {sealText || 'OP★'}
              </text>
            </g>
          </g>
        )}

        {/* ================= 5. TVP_CRIMSON_MYTHIC (MYTHIC — BRAND ICON / TIKTOK-LEVEL PRESTIGE) ================= */}
        {preset === 'TVP_CRIMSON_MYTHIC' && (
          <g>
            {/* Outer Plasma Laser Orbit Ring (Clockwise) */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke={`url(#${uid}-crimson)`}
                strokeWidth="1.8"
                strokeDasharray="40 16 12 16"
                filter={`url(#${uid}-glow)`}
              />
              <circle cx="60" cy="8" r="2.4" fill="#fff5c2" />
              <circle cx="60" cy="112" r="2.4" fill="#ff2a4b" />
            </g>

            {/* Inner Counter-Rotating Gold Energy Arcs */}
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r="46.5"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.2"
                strokeDasharray="18 22 6 22"
                opacity="0.85"
              />
            </g>

            {/* Sweeping Multi-Layered Crimson-Gold Phoenix Wings (Left) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M21 56 C8 47 3 34 6 21 C12 29 18 35 26 40 C22 46 21 51 21 56 Z"
                fill={`url(#${uid}-crimson)`}
                stroke="#fde08d"
                strokeWidth="0.7"
              />
              <path
                d="M19 67 C6 61 1 51 3 41 C9 47 14 52 21 56 C19 60 19 64 19 67 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#4c0519"
                strokeWidth="0.7"
              />
              <path
                d="M24 80 C12 76 6 68 7 59 C13 64 18 68 23 71 Z"
                fill={`url(#${uid}-crimson)`}
                stroke="#fda4af"
                strokeWidth="0.6"
              />
            </g>

            {/* Sweeping Multi-Layered Crimson-Gold Phoenix Wings (Right) */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M99 56 C112 47 117 34 114 21 C108 29 102 35 94 40 C98 46 99 51 99 56 Z"
                fill={`url(#${uid}-crimson)`}
                stroke="#fde08d"
                strokeWidth="0.7"
              />
              <path
                d="M101 67 C114 61 119 51 117 41 C111 47 106 52 99 56 C101 60 101 64 101 67 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#4c0519"
                strokeWidth="0.7"
              />
              <path
                d="M96 80 C108 76 114 68 113 59 C107 64 102 68 97 71 Z"
                fill={`url(#${uid}-crimson)`}
                stroke="#fda4af"
                strokeWidth="0.6"
              />
            </g>

            {/* Primary Dual-Bezel Crimson & Gold Core Ring */}
            <circle cx="60" cy="60" r="41" stroke={`url(#${uid}-crimson)`} strokeWidth="3.6" filter={`url(#${uid}-glow)`} />
            <circle cx="60" cy="60" r="37.6" stroke={`url(#${uid}-gold)`} strokeWidth="1.1" />

            {/* Top Mythic Diadem Crest */}
            <g filter={`url(#${uid}-glow)`}>
              <path
                d="M42 23 L48 11 L55 16 L60 3 L65 16 L72 11 L78 23 L69 20 L60 25 L51 20 Z"
                fill={`url(#${uid}-gold)`}
                stroke="#881337"
                strokeWidth="0.9"
              />
              <polygon points="60,8 64.5,15.5 60,22 55.5,15.5" fill="#ff2a4b" stroke="#ffffff" strokeWidth="0.9" />
            </g>

            {/* Signature TVP Verified Prism Seal at 6 o'clock (Iconic Brand Prestige Mark) */}
            <g className="paf-seal-pulse" filter={`url(#${uid}-glow)`}>
              <polygon
                points="60,88 73,96 68,111 52,111 47,96"
                fill="#14060b"
                stroke={`url(#${uid}-gold)`}
                strokeWidth="1.9"
              />
              <polygon points="60,91 69.5,97 66,108 54,108 50.5,97" fill={`url(#${uid}-crimson)`} opacity="0.92" />
              {/* Crisp White Verified Check / TVP Star */}
              {isCompact ? (
                <path
                  d="M55.5 100.5 L58.8 103.8 L65 96.8"
                  stroke="#ffffff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <>
                  <path
                    d="M55 98.5 L58.5 102 L65.5 95"
                    stroke="#ffffff"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {sealText && (
                    <text
                      x="60"
                      y="107.6"
                      textAnchor="middle"
                      fill="#fff5c2"
                      fontSize="5.4"
                      fontWeight="900"
                      letterSpacing="0.9"
                    >
                      {sealText}
                    </text>
                  )}
                </>
              )}
            </g>
          </g>
        )}

        {/* ================= 0. TIER_PARAMETRIC (10-TIER COMPETITIVE ENGINE: IRON -> MYTHIC) ================= */}
        {preset === 'TIER_PARAMETRIC' && (
          <CompetitiveTierFrameSvg
            uid={uid}
            tier={tierLevel}
            gameScope={gameScope}
            modeScope={modeScope}
            sealText={sealText}
            isCompact={isCompact}
          />
        )}

        {/* ================= 6. TVP_SOVEREIGN_SEAL (SOVEREIGN — OFFICIAL STAFF / MASTER) ================= */}
        {preset === 'TVP_SOVEREIGN_SEAL' && (
          <g>
            {/* Outer Precision Orbital Ring */}
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke={`url(#${uid}-sovereign)`}
                strokeWidth="1.6"
                strokeDasharray="28 14 6 14"
                opacity="0.88"
              />
            </g>
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r="47"
                stroke="#ff2a4b"
                strokeWidth="1.2"
                strokeDasharray="16 20"
                opacity="0.82"
              />
            </g>

            {/* Hexagonal Platinum-Crimson Aegis Outer Frame */}
            <polygon
              points="60,10 103,35 103,85 60,110 17,85 17,35"
              stroke={`url(#${uid}-sovereign)`}
              strokeWidth="2.4"
              fill="none"
              filter={`url(#${uid}-glow)`}
            />

            {/* Guardian Blade Wings Left & Right */}
            <path
              d="M17 37 L4 46 L10 60 L4 74 L17 83 L22 72 L16 60 L22 48 Z"
              fill={`url(#${uid}-sovereign)`}
              stroke="#4c0519"
              strokeWidth="0.9"
            />
            <path
              d="M103 37 L116 46 L110 60 L116 74 L103 83 L98 72 L104 60 L98 48 Z"
              fill={`url(#${uid}-sovereign)`}
              stroke="#4c0519"
              strokeWidth="0.9"
            />

            {/* Inner Polished Crimson-Platinum Ring */}
            <circle cx="60" cy="60" r="40.5" stroke={`url(#${uid}-sovereign)`} strokeWidth="3.2" />
            <circle cx="60" cy="60" r="37.4" stroke="rgba(255,42,75,0.7)" strokeWidth="1" />

            {/* Top Sovereign Spire Crest */}
            <g filter={`url(#${uid}-glow)`}>
              <polygon points="60,3 70,15 60,24 50,15" fill="#ff2a4b" stroke="#ffffff" strokeWidth="1.3" />
              <polygon points="60,8 65,15 60,20 55,15" fill="#ffffff" />
            </g>

            {/* Official Hex Seal at 6 o'clock */}
            <g className="paf-seal-pulse" filter={`url(#${uid}-glow)`}>
              <polygon
                points="60,89 72,96 72,107 60,114 48,107 48,96"
                fill="#0b0f1c"
                stroke={`url(#${uid}-sovereign)`}
                strokeWidth="1.8"
              />
              <polygon points="60,92 69,97.5 69,105.5 60,111 51,105.5 51,97.5" fill="#ff2a4b" opacity="0.9" />
              <text
                x="60"
                y="104.2"
                textAnchor="middle"
                fill="#ffffff"
                fontSize={isCompact ? '6.6' : '7.2'}
                fontWeight="900"
                letterSpacing="0.8"
              >
                {sealText || 'OS'}
              </text>
            </g>
          </g>
        )}
      </svg>
      )}
    </div>
  );
};

