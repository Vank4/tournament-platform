'use client';

import React from 'react';

export type CompetitiveGameScope = 'COMMON' | 'AOV' | 'FREE_FIRE' | 'PUBG_MOBILE' | 'WILD_RIFT';
export type CompetitiveModeScope = 'ANY' | 'SOLO' | 'TEAM';

export interface CompetitiveTierPalette {
  tier: number;
  code: string;
  name: string;
  materialLabel: string;
  colorLabel: string;
  c1: string;
  c2: string;
  c3: string;
  stroke: string;
  gem: string;
  gemHi: string;
  aura: string;
  badgeBg: string;
  badgeBorder: string;
}

export const COMPETITIVE_TIER_PALETTES: Record<number, CompetitiveTierPalette> = {
  1: {
    tier: 1,
    code: 'IRON',
    name: 'Iron',
    materialLabel: 'Sắt thô',
    colorLabel: 'Xám sắt',
    c1: '#9ca3af',
    c2: '#64748b',
    c3: '#1f2937',
    stroke: '#111827',
    gem: '#94a3b8',
    gemHi: '#e2e8f0',
    aura: 'rgba(148, 163, 184, 0.16)',
    badgeBg: 'rgba(100, 116, 139, 0.16)',
    badgeBorder: 'rgba(148, 163, 184, 0.36)',
  },
  2: {
    tier: 2,
    code: 'BRONZE',
    name: 'Bronze',
    materialLabel: 'Đồng',
    colorLabel: 'Nâu đồng',
    c1: '#f5c28b',
    c2: '#c27438',
    c3: '#5c2d10',
    stroke: '#3b1806',
    gem: '#f59e0b',
    gemHi: '#fef3c7',
    aura: 'rgba(205, 127, 50, 0.24)',
    badgeBg: 'rgba(194, 116, 56, 0.16)',
    badgeBorder: 'rgba(245, 194, 139, 0.42)',
  },
  3: {
    tier: 3,
    code: 'SILVER',
    name: 'Silver',
    materialLabel: 'Bạc',
    colorLabel: 'Bạc trắng',
    c1: '#ffffff',
    c2: '#cbd5e1',
    c3: '#475569',
    stroke: '#1e293b',
    gem: '#e2e8f0',
    gemHi: '#ffffff',
    aura: 'rgba(226, 232, 240, 0.26)',
    badgeBg: 'rgba(203, 213, 225, 0.16)',
    badgeBorder: 'rgba(241, 245, 249, 0.46)',
  },
  4: {
    tier: 4,
    code: 'GOLD',
    name: 'Gold',
    materialLabel: 'Vàng',
    colorLabel: 'Vàng kim',
    c1: '#fef08a',
    c2: '#f59e0b',
    c3: '#92400e',
    stroke: '#451a03',
    gem: '#fde047',
    gemHi: '#ffffff',
    aura: 'rgba(246, 196, 83, 0.34)',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    badgeBorder: 'rgba(254, 240, 138, 0.48)',
  },
  5: {
    tier: 5,
    code: 'PLATINUM',
    name: 'Platinum',
    materialLabel: 'Bạch kim',
    colorLabel: 'Trắng bạch kim',
    c1: '#ffffff',
    c2: '#bae6fd',
    c3: '#64748b',
    stroke: '#0f172a',
    gem: '#e0f2fe',
    gemHi: '#ffffff',
    aura: 'rgba(186, 230, 253, 0.36)',
    badgeBg: 'rgba(186, 230, 253, 0.16)',
    badgeBorder: 'rgba(224, 242, 254, 0.54)',
  },
  6: {
    tier: 6,
    code: 'EMERALD',
    name: 'Emerald',
    materialLabel: 'Ngọc lục bảo',
    colorLabel: 'Xanh lục',
    c1: '#a7f3d0',
    c2: '#10b981',
    c3: '#064e3b',
    stroke: '#022c22',
    gem: '#34d399',
    gemHi: '#ecfdf5',
    aura: 'rgba(16, 185, 129, 0.38)',
    badgeBg: 'rgba(16, 185, 129, 0.16)',
    badgeBorder: 'rgba(52, 211, 153, 0.54)',
  },
  7: {
    tier: 7,
    code: 'SAPPHIRE',
    name: 'Sapphire',
    materialLabel: 'Lam ngọc',
    colorLabel: 'Xanh lam',
    c1: '#bfdbfe',
    c2: '#2563eb',
    c3: '#172554',
    stroke: '#0c1638',
    gem: '#60a5fa',
    gemHi: '#eff6ff',
    aura: 'rgba(59, 130, 246, 0.42)',
    badgeBg: 'rgba(37, 99, 235, 0.18)',
    badgeBorder: 'rgba(96, 165, 250, 0.56)',
  },
  8: {
    tier: 8,
    code: 'RUBY',
    name: 'Ruby',
    materialLabel: 'Hồng ngọc',
    colorLabel: 'Đỏ thẫm',
    c1: '#fda4af',
    c2: '#e11d48',
    c3: '#4c0519',
    stroke: '#2b030e',
    gem: '#ff2a4b',
    gemHi: '#ffe4e6',
    aura: 'rgba(225, 29, 72, 0.46)',
    badgeBg: 'rgba(225, 29, 72, 0.18)',
    badgeBorder: 'rgba(251, 113, 133, 0.58)',
  },
  9: {
    tier: 9,
    code: 'DIAMOND',
    name: 'Diamond',
    materialLabel: 'Kim cương',
    colorLabel: 'Xanh băng',
    c1: '#ffffff',
    c2: '#38bdf8',
    c3: '#0369a1',
    stroke: '#082f49',
    gem: '#7dd3fc',
    gemHi: '#ffffff',
    aura: 'rgba(56, 189, 248, 0.52)',
    badgeBg: 'linear-gradient(135deg, rgba(56,189,248,0.22), rgba(224,242,254,0.16))',
    badgeBorder: 'rgba(125, 211, 252, 0.72)',
  },
  10: {
    tier: 10,
    code: 'MYTHIC',
    name: 'Mythic',
    materialLabel: 'Tinh thể huyền thoại',
    colorLabel: 'Tím huyền ảo',
    c1: '#f5d0fe',
    c2: '#a855f7',
    c3: '#4c1d95',
    stroke: '#2e1065',
    gem: '#e879f9',
    gemHi: '#fef08a',
    aura: 'rgba(168, 85, 247, 0.58)',
    badgeBg: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(236,72,153,0.22), rgba(246,196,83,0.18))',
    badgeBorder: 'rgba(232, 121, 249, 0.78)',
  },
};

interface CompetitiveTierFrameSvgProps {
  uid: string;
  tier: number;
  gameScope: CompetitiveGameScope;
  modeScope: CompetitiveModeScope;
  sealText?: string;
  isCompact?: boolean;
}

/**
 * 3-Layer Parametric Esports Frame Renderer (viewBox 0..120):
 * - Tier 1..4 (COMMON): Unified TVP tactical ring escalating from raw Iron -> Gold Crown.
 * - Tier 5..8 (GAME_SPECIFIC): Distinct architectural silhouette per game (AOV, Free Fire, PUBG, Wild Rift)
 *   + escalating gemstone conduits, wings, and orbital rings.
 * - Tier 9..10 (APEX UNIQUE): Splits SOLO (razor vertical lone crest) vs TEAM (imperial twin-blade crest
 *   with exact squad star gems: 5 for MOBA 5v5, 4 for BR Squad) + Diamond Prism / Mythic Levitating Crown.
 */
export const CompetitiveTierFrameSvg: React.FC<CompetitiveTierFrameSvgProps> = ({
  uid,
  tier,
  gameScope,
  modeScope,
  sealText,
  isCompact = false,
}) => {
  const safeTier = Math.max(1, Math.min(10, Math.round(tier)));
  const pal = COMPETITIVE_TIER_PALETTES[safeTier] ?? COMPETITIVE_TIER_PALETTES[1];
  const gradId = `${uid}-t${safeTier}-main`;
  const accentGradId = `${uid}-t${safeTier}-acc`;
  const glowId = `${uid}-t${safeTier}-glow`;
  const isMythic = safeTier === 10;
  const isDiamond = safeTier === 9;
  const isApex = safeTier >= 9;
  const teamStarCount = gameScope === 'FREE_FIRE' || gameScope === 'PUBG_MOBILE' ? 4 : 5;

  return (
    <g>
      <defs>
        <linearGradient id={gradId} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={pal.c1} />
          <stop offset="50%" stopColor={pal.c2} />
          <stop offset="100%" stopColor={pal.c3} />
        </linearGradient>
        <linearGradient id={accentGradId} x1="0" y1="10" x2="120" y2="110" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isMythic ? '#f6c453' : pal.gemHi} />
          <stop offset="52%" stopColor={isMythic ? '#ec4899' : pal.gem} />
          <stop offset="100%" stopColor={isMythic ? '#a855f7' : pal.c2} />
        </linearGradient>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation={isMythic ? '2.6' : isDiamond ? '2.1' : safeTier >= 6 ? '1.6' : '1.0'} result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ==================== TIER 1–4: UNIFIED SHAPE (NO GAME SPLIT) ==================== */}
      {safeTier <= 4 && (
        <g>
          {/* Tier 4 subtle golden outer orbital aura */}
          {safeTier === 4 && (
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r="49.5"
                stroke={`url(#${gradId})`}
                strokeWidth="1.15"
                strokeDasharray="18 14 6 14"
                opacity="0.72"
              />
            </g>
          )}

          {/* Base Structural Tactical Ring */}
          <circle
            cx="60"
            cy="60"
            r="43"
            stroke={`url(#${gradId})`}
            strokeWidth={safeTier === 1 ? '3.4' : safeTier === 2 ? '3.9' : '4.2'}
            filter={safeTier >= 3 ? `url(#${glowId})` : undefined}
          />
          <circle
            cx="60"
            cy="60"
            r="38.2"
            stroke={safeTier === 1 ? 'rgba(148,163,184,0.34)' : pal.c1}
            strokeWidth={safeTier === 1 ? '0.9' : '1.15'}
            opacity={safeTier === 1 ? '0.6' : '0.82'}
          />

          {/* 4 Symmetric Cardinal Brackets (Shared Core Silhouette across Tiers 1..4) */}
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 60 60)`}>
              <path
                d="M54 14.5 L60 11.5 L66 14.5 L64 18.8 L56 18.8 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.9"
              />
              {safeTier >= 2 && <circle cx="60" cy="15.4" r="1.25" fill={pal.gemHi} />}
            </g>
          ))}

          {/* Tier 2+ Forged Cheek Armor Plates */}
          {safeTier >= 2 && (
            <>
              <path
                d="M15.5 47 L11 54 L11 66 L15.5 73 L19.5 68 L17.5 60 L19.5 52 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.9"
              />
              <path
                d="M104.5 47 L109 54 L109 66 L104.5 73 L100.5 68 L102.5 60 L100.5 52 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.9"
              />
            </>
          )}

          {/* Tier 3+ Swept Silver/Gold Wing Trim */}
          {safeTier >= 3 && (
            <>
              <path
                d="M16 44 L7.5 49 L11.5 60 L7.5 71 L16 76"
                stroke={pal.c1}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.88"
              />
              <path
                d="M104 44 L112.5 49 L108.5 60 L112.5 71 L104 76"
                stroke={pal.c1}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.88"
              />
            </>
          )}

          {/* Tier 4 Gold Mini Crown & Laurel Arcs */}
          {safeTier === 4 && (
            <g filter={`url(#${glowId})`}>
              <path
                d="M48 16.5 L51 8.5 L56.5 13 L60 6.2 L63.5 13 L69 8.5 L72 16.5 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.95"
                strokeLinejoin="round"
              />
              <circle cx="60" cy="11.5" r="1.6" fill="#fffbeb" />
              <path d="M21 80 C28 95, 42 103, 52 104" stroke={pal.c1} strokeWidth="1.7" strokeLinecap="round" opacity="0.85" />
              <path d="M99 80 C92 95, 78 103, 68 104" stroke={pal.c1} strokeWidth="1.7" strokeLinecap="round" opacity="0.85" />
            </g>
          )}
        </g>
      )}

      {/* ==================== TIER 5–10: DISTINCT GAME SILHOUETTES ==================== */}
      {safeTier >= 5 && (
        <g>
          {/* Tier 7+ Spinning Energy Orbital Rings */}
          {safeTier >= 7 && (
            <g className="paf-spin-cw">
              <circle
                cx="60"
                cy="60"
                r={isMythic ? '54.5' : '52'}
                stroke={`url(#${accentGradId})`}
                strokeWidth={isMythic ? '1.65' : '1.25'}
                strokeDasharray={isMythic ? '26 10 6 10' : '22 14 5 14'}
                opacity={isMythic ? '0.92' : '0.78'}
              />
            </g>
          )}
          {safeTier >= 8 && (
            <g className="paf-spin-ccw">
              <circle
                cx="60"
                cy="60"
                r={isMythic ? '49.5' : '47.5'}
                stroke={isMythic ? '#f6c453' : pal.gem}
                strokeWidth={isMythic ? '1.25' : '1.05'}
                strokeDasharray="14 16"
                opacity="0.82"
              />
            </g>
          )}

          {/* --- SILHOUETTE A: AOV (LIÊN QUÂN MOBILE) — KNIGHTLY SHIELD WINGS & CROSSED SWORDS --- */}
          {(gameScope === 'AOV' || gameScope === 'COMMON') && (
            <g>
              {/* Layered Knightly Crest Ring */}
              <circle cx="60" cy="60" r="42.5" stroke={`url(#${gradId})`} strokeWidth="4.2" filter={`url(#${glowId})`} />
              <circle cx="60" cy="60" r="38" stroke={pal.gem} strokeWidth="1.2" opacity="0.85" />
              {/* Symmetric Knight Shield Wings */}
              <path
                d="M17 41 C9 46, 5 55, 7 65 C9 74, 15 82, 24 87 L21 76 C15 70, 14 56, 20 47 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="1"
              />
              <path
                d="M103 41 C111 46, 115 55, 113 65 C111 74, 105 82, 96 87 L99 76 C105 70, 106 56, 100 47 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="1"
              />
              {/* Tier 7+ Secondary Feather Plumes */}
              {safeTier >= 7 && (
                <>
                  <path d="M12 45 L3.5 39 L8 53 L2.5 58 L9 67" stroke={`url(#${accentGradId})`} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M108 45 L116.5 39 L112 53 L117.5 58 L111 67" stroke={`url(#${accentGradId})`} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </>
              )}
              {/* Lower Crossed Sword Guards */}
              <path d="M35 95 L48 104 L43 108 L31 99 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.9" />
              <path d="M85 95 L72 104 L77 108 L89 99 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.9" />
              {/* Tier 6+ Glowing Flank Gems */}
              {safeTier >= 6 && (
                <>
                  <polygon points="12,60 15.5,55 19,60 15.5,65" fill={pal.gem} stroke={pal.gemHi} strokeWidth="0.8" filter={`url(#${glowId})`} />
                  <polygon points="108,60 104.5,55 101,60 104.5,65" fill={pal.gem} stroke={pal.gemHi} strokeWidth="0.8" filter={`url(#${glowId})`} />
                </>
              )}
            </g>
          )}

          {/* --- SILHOUETTE B: FREE FIRE — TACTICAL HEXAGON, RETICLE LOCKS & BOOYAH FLAME WINGS --- */}
          {gameScope === 'FREE_FIRE' && (
            <g>
              {/* Sharp Tactical Hexagonal Chassis */}
              <polygon
                points="60,15 99,37.5 99,82.5 60,105 21,82.5 21,37.5"
                stroke={`url(#${gradId})`}
                strokeWidth="3.8"
                strokeLinejoin="miter"
                filter={`url(#${glowId})`}
              />
              <circle cx="60" cy="60" r="38" stroke={pal.gem} strokeWidth="1.25" strokeDasharray="12 5" opacity="0.85" />
              {/* Jagged Booyah Flame Blades Left & Right */}
              <path
                d="M20 40 L6 34 L14 49 L4 59 L14 68 L8 82 L22 79 L20 60 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.95"
                strokeLinejoin="round"
              />
              <path
                d="M100 40 L114 34 L106 49 L116 59 L106 68 L112 82 L98 79 L100 60 Z"
                fill={`url(#${gradId})`}
                stroke={pal.stroke}
                strokeWidth="0.95"
                strokeLinejoin="round"
              />
              {/* 4 Precision Sniper Reticle Corner Locks */}
              <path d="M31 24 L24 24 L24 31 M89 24 L96 24 L96 31 M31 96 L24 96 L24 89 M89 96 L96 96 L96 89" stroke={pal.gemHi} strokeWidth="1.7" strokeLinecap="round" />
              {safeTier >= 6 && (
                <>
                  <path d="M10 49 L16 59 L10 68" stroke={`url(#${accentGradId})`} strokeWidth="1.6" strokeLinecap="round" filter={`url(#${glowId})`} />
                  <path d="M110 49 L104 59 L110 68" stroke={`url(#${accentGradId})`} strokeWidth="1.6" strokeLinecap="round" filter={`url(#${glowId})`} />
                </>
              )}
            </g>
          )}

          {/* --- SILHOUETTE C: PUBG MOBILE — MILITARY OCTAGON, COMPASS RADAR & EAGLE CHEVRONS --- */}
          {gameScope === 'PUBG_MOBILE' && (
            <g>
              {/* Rugged Octagonal Military Bezel */}
              <polygon
                points="42,16.5 78,16.5 103.5,42 103.5,78 78,103.5 42,103.5 16.5,78 16.5,42"
                stroke={`url(#${gradId})`}
                strokeWidth="3.9"
                strokeLinejoin="bevel"
                filter={`url(#${glowId})`}
              />
              {/* Compass / Safe-Zone Radar Tick Ring */}
              <circle cx="60" cy="60" r="38.2" stroke={pal.gem} strokeWidth="1.35" strokeDasharray="3 5" opacity="0.88" />
              {/* Military Eagle Chevron Wings */}
              <path d="M16 44 L5 48 L12 56 L5 62 L12 69 L6 76 L17 77" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.95" strokeLinejoin="round" />
              <path d="M104 44 L115 48 L108 56 L115 62 L108 69 L114 76 L103 77" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.95" strokeLinejoin="round" />
              {/* 4 Diagonal Armored Bolt Plates */}
              {[45, 135, 225, 315].map((deg) => (
                <g key={deg} transform={`rotate(${deg} 60 60)`}>
                  <rect x="57" y="12.5" width="6" height="5" rx="1.2" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.8" />
                  {safeTier >= 6 && <circle cx="60" cy="15" r="1.2" fill={pal.gemHi} />}
                </g>
              ))}
            </g>
          )}

          {/* --- SILHOUETTE D: WILD RIFT — HEXTECH RHOMBIC FILIGREE & LEVITATING MANA SHARDS --- */}
          {gameScope === 'WILD_RIFT' && (
            <g>
              {/* Ornate Hextech Octa-Diamond Outer Ring */}
              <circle cx="60" cy="60" r="42" stroke={`url(#${gradId})`} strokeWidth="3.6" filter={`url(#${glowId})`} />
              <polygon
                points="60,12 108,60 60,108 12,60"
                stroke={`url(#${accentGradId})`}
                strokeWidth="1.65"
                opacity="0.82"
              />
              {/* Sleek Hextech Wing Filigree */}
              <path d="M18 46 L5 60 L18 74 L23 67 L15 60 L23 53 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.9" />
              <path d="M102 46 L115 60 L102 74 L97 67 L105 60 L97 53 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.9" />
              {/* 4 Levitating Hextech Crystal Shards at 45° diagonals */}
              {[45, 135, 225, 315].map((deg) => (
                <g key={deg} transform={`rotate(${deg} 60 60)`} filter={safeTier >= 6 ? `url(#${glowId})` : undefined}>
                  <polygon points="60,7.5 64,14.5 60,20 56,14.5" fill={pal.gem} stroke={pal.gemHi} strokeWidth="0.85" />
                </g>
              ))}
            </g>
          )}

          {/* ==================== TIER 5–8: STANDARD APEX GEMSTONE CROWN ==================== */}
          {!isApex && (
            <g filter={`url(#${glowId})`}>
              <polygon
                points="60,7 67,16 60,23 53,16"
                fill={pal.gem}
                stroke={pal.gemHi}
                strokeWidth="1.15"
              />
              <polygon points="60,10.5 63.5,16 60,19.5 56.5,16" fill={pal.gemHi} opacity="0.9" />
              {safeTier === 8 && (
                <>
                  {/* Tier 8 Ruby Triple Gem Flank Crown */}
                  <polygon points="48,14 52,18 48,22 44,18" fill={pal.gem} stroke={pal.gemHi} strokeWidth="0.8" />
                  <polygon points="72,14 76,18 72,22 68,18" fill={pal.gem} stroke={pal.gemHi} strokeWidth="0.8" />
                </>
              )}
            </g>
          )}

          {/* ==================== TIER 9–10: APEX UNIQUE SOLO vs TEAM EMBLEM ==================== */}
          {isApex && modeScope === 'SOLO' && (
            <g filter={`url(#${glowId})`}>
              {/* SOLO: Razor Lone Spire / Apex Assassin Crystal piercing skyward */}
              <g className={isMythic ? 'paf-seal-pulse' : undefined}>
                <polygon
                  points="60,1.5 66.5,14 60,25 53.5,14"
                  fill={`url(#${accentGradId})`}
                  stroke="#ffffff"
                  strokeWidth="1.25"
                />
                <polygon points="60,5 63,14 60,20 57,14" fill="#ffffff" opacity="0.92" />
                {/* Sharp Solo Side Horn Blades */}
                <path d="M46 18 L51 8 L55 17 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.85" />
                <path d="M74 18 L69 8 L65 17 Z" fill={`url(#${gradId})`} stroke={pal.stroke} strokeWidth="0.85" />
              </g>
              {/* Diamond / Mythic Swept Solo Upper Wings */}
              <path d="M18 35 L4 24 L13 44" stroke={`url(#${accentGradId})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M102 35 L116 24 L107 44" stroke={`url(#${accentGradId})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}

          {isApex && modeScope !== 'SOLO' && (
            <g filter={`url(#${glowId})`}>
              {/* TEAM: Majestic Imperial Crown + Exact Squad Star Gems (4 for BR Squad, 5 for MOBA 5v5) */}
              <g className={isMythic ? 'paf-seal-pulse' : undefined}>
                <path
                  d="M42 19 L46 8 L53 14 L60 3.5 L67 14 L74 8 L78 19 L69 22.5 L60 20 L51 22.5 Z"
                  fill={`url(#${accentGradId})`}
                  stroke="#ffffff"
                  strokeWidth="1.15"
                  strokeLinejoin="round"
                />
                {/* Squad Formation Star Crystals arching across the imperial crown */}
                {Array.from({ length: teamStarCount }).map((_, idx) => {
                  const spread = teamStarCount === 5 ? [-15, -7.5, 0, 7.5, 15] : [-12, -4, 4, 12];
                  const ox = spread[idx] ?? 0;
                  const oy = Math.abs(ox) * 0.24;
                  return (
                    <polygon
                      key={idx}
                      points={`${60 + ox},${11.5 + oy} ${62 + ox},${14 + oy} ${60 + ox},${16.5 + oy} ${58 + ox},${14 + oy}`}
                      fill={isMythic ? '#fef08a' : '#ffffff'}
                    />
                  );
                })}
              </g>
              {/* Imperial Twin-Blade Sovereign Wing Aura */}
              <path d="M14 40 L2.5 34 L9 50 L2 60 L9 70 L3 84 L16 80" stroke={`url(#${accentGradId})`} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M106 40 L117.5 34 L111 50 L118 60 L111 70 L117 84 L104 80" stroke={`url(#${accentGradId})`} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}

          {/* Tier 10 Mythic Four-Corner Radiant Star Flares */}
          {isMythic && (
            <g filter={`url(#${glowId})`}>
              {[
                { x: 18, y: 20, s: 4.2 },
                { x: 102, y: 20, s: 4.2 },
                { x: 15, y: 94, s: 3.4 },
                { x: 105, y: 94, s: 3.4 },
              ].map((st, i) => (
                <path
                  key={i}
                  d={`M${st.x} ${st.y - st.s} L${st.x + 1.1} ${st.y - 1.1} L${st.x + st.s} ${st.y} L${st.x + 1.1} ${st.y + 1.1} L${st.x} ${st.y + st.s} L${st.x - 1.1} ${st.y + 1.1} L${st.x - st.s} ${st.y} L${st.x - 1.1} ${st.y - 1.1} Z`}
                  fill="#fef08a"
                />
              ))}
            </g>
          )}
        </g>
      )}

      {/* ==================== BOTTOM HONOR SEAL PLATE (6 O'CLOCK) ==================== */}
      {sealText && !isCompact && (
        <g filter={safeTier >= 5 ? `url(#${glowId})` : undefined}>
          <path
            d="M42 97 L60 93.5 L78 97 L74.5 109.5 L60 113.5 L45.5 109.5 Z"
            fill="#090d1a"
            stroke={`url(#${isApex ? accentGradId : gradId})`}
            strokeWidth={isApex ? '1.8' : '1.4'}
            strokeLinejoin="round"
          />
          <text
            x="60"
            y="105.6"
            textAnchor="middle"
            fill={isMythic ? '#fef08a' : isDiamond ? '#e0f2fe' : pal.c1}
            fontSize={sealText.length > 5 ? '5.2' : '6.1'}
            fontWeight="900"
            letterSpacing="0.7"
          >
            {sealText}
          </text>
        </g>
      )}
    </g>
  );
};

