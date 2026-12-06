'use client';

import React, { useState } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { playClickPulse, playHoverTick } from '../../lib/tactical-sfx';
import type {
  AccountStatus,
  AccountsSummaryStats,
  AgePolicyTier,
  SubTabKey,
  TeamsSummaryStats,
} from './accounts-types';

interface AccountsBentoAnalyticsProps {
  summary: AccountsSummaryStats;
  teamSummary: TeamsSummaryStats;
  onQuickFilter: (opts: {
    subTab?: SubTabKey;
    status?: 'ALL' | AccountStatus;
    age?: 'ALL' | AgePolicyTier;
    risk?: 'ALL' | 'SMURF' | 'DEBT' | 'PENDING_KYC';
  }) => void;
}

export function AccountsBentoAnalytics({
  summary,
  teamSummary,
  onQuickFilter,
}: AccountsBentoAnalyticsProps) {
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const totalAccounts = Math.max(
    1,
    summary.totalUsers || summary.totalPlayers + summary.totalOperators + summary.totalStaff,
  );

  // 1. Scale & Age Breakdown Bars (5 rows)
  const scaleBars = [
    {
      label: 'Tuyển thủ từ 18+ tuổi',
      sub: 'Full Access',
      value: summary.adult18Plus,
      color: '#00e676',
      glow: 'rgba(0, 230, 118, 0.45)',
      onClick: () => onQuickFilter({ subTab: 'players', age: 'ADULT_18_PLUS', status: 'ALL', risk: 'ALL' }),
    },
    {
      label: 'Tuyển thủ 15–17 tuổi',
      sub: 'Có hạn mức',
      value: summary.teen15To17,
      color: '#ffc300',
      glow: 'rgba(255, 195, 0, 0.45)',
      onClick: () => onQuickFilter({ subTab: 'players', age: 'AGE_15_17', status: 'ALL', risk: 'ALL' }),
    },
    {
      label: 'Tuyển thủ dưới 15 tuổi',
      sub: 'Danh dự',
      value: summary.under15,
      color: '#00e5ff',
      glow: 'rgba(0, 229, 255, 0.45)',
      onClick: () => onQuickFilter({ subTab: 'players', age: 'UNDER_15', status: 'ALL', risk: 'ALL' }),
    },
    {
      label: 'Trọng Tài điều phối',
      sub: 'Operators',
      value: summary.totalOperators,
      color: '#a855f7',
      glow: 'rgba(168, 85, 247, 0.45)',
      onClick: () => onQuickFilter({ subTab: 'operators', status: 'ALL', age: 'ALL', risk: 'ALL' }),
    },
    {
      label: 'Quản trị viên RBAC',
      sub: 'Staff MFA',
      value: summary.totalStaff,
      color: '#ff2a5f',
      glow: 'rgba(255, 42, 95, 0.45)',
      onClick: () => onQuickFilter({ subTab: 'admins', status: 'ALL', age: 'ALL', risk: 'ALL' }),
    },
  ];
  const maxBarValue = Math.max(1, ...scaleBars.map((b) => b.value));

  // 2. Risk & Status Donut Slices (3 slices)
  const rawSlices = [
    {
      label: 'Hoạt động (ACTIVE)',
      short: 'Hoạt động',
      value: summary.activeUsers,
      color: '#00e676',
      status: 'ACTIVE' as const,
    },
    {
      label: 'Hạn chế (RESTRICTED)',
      short: 'Hạn chế',
      value: summary.restrictedUsers,
      color: '#ffc300',
      status: 'RESTRICTED' as const,
    },
    {
      label: 'Đình chỉ / Khóa',
      short: 'Đình chỉ / Khóa',
      value: summary.suspendedOrBanned,
      color: '#ff1e4d',
      status: 'SUSPENDED' as const,
    },
  ];
  const donutTotal = Math.max(1, rawSlices.reduce((s, r) => s + r.value, 0));
  const donutSlices = rawSlices.map((s) => ({
    ...s,
    pct: Number(((s.value / donutTotal) * 100).toFixed(1)),
  }));

  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let donutAccumPct = 0;

  // 3. Identity Cleanliness & Escrow Chronograph Semi-Gauge
  const riskyUnique = Math.min(totalAccounts, summary.flaggedUsers + summary.suspendedOrBanned + summary.debtUsers);
  const cleanPct =
    summary.totalUsers > 0
      ? Math.max(0, Math.min(100, Number((((totalAccounts - riskyUnique) / totalAccounts) * 100).toFixed(1))))
      : 100;

  const gaugeCx = 120;
  const gaugeCy = 96;
  const gaugeR = 64;
  const gaugeArcLen = Math.PI * gaugeR;
  const gaugeFillLen = (cleanPct / 100) * gaugeArcLen;
  const gaugeAngleRad = Math.PI * (1 - cleanPct / 100);
  const orbX = gaugeCx + gaugeR * Math.cos(gaugeAngleRad);
  const orbY = gaugeCy - gaugeR * Math.sin(gaugeAngleRad);

  const gaugeTicks = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const rad = Math.PI * (1 - t);
    const isMajor = i % 7 === 0 || i === 3 || i === 11;
    const r1 = gaugeR + (isMajor ? 7 : 6);
    const r2 = gaugeR + (isMajor ? 14 : 10);
    return {
      x1: gaugeCx + r1 * Math.cos(rad),
      y1: gaugeCy - r1 * Math.sin(rad),
      x2: gaugeCx + r2 * Math.cos(rad),
      y2: gaugeCy - r2 * Math.sin(rad),
      isMajor,
    };
  });

  const hoveredSlice = hoveredDonutIdx !== null ? donutSlices[hoveredDonutIdx] : null;

  return (
    <div className="accounts-bento-543">
      {/* =================================================================== */}
      {/* CARD 1 (SPAN 5): PHÂN BỔ QUY MÔ TÀI KHOẢN & ĐỘ TUỔI                 */}
      {/* =================================================================== */}
      <article className="accounts-bento-card span-5" onMouseEnter={playHoverTick}>
        <div className="accounts-bento-head">
          <div className="bento-title-row">
            <span className="tier-chip emerald">QUY MÔ</span>
            <h3>Phân Bổ Tài Khoản & Độ Tuổi</h3>
            <HelpPopover
              title="Phân Bổ Quy Mô & Nhóm Tuổi"
              summary="Phân tách rõ 3 nhóm độ tuổi Người chơi (18+, 15–17 có hạn mức, <15 Chế độ Danh dự) với Trọng tài và Nhân sự Quản trị RBAC. Bấm trực tiếp vào bất kỳ thanh nào để lọc bảng bên dưới."
            />
          </div>
          <span className="font-mono accounts-bento-total-pill">
            {summary.totalUsers.toLocaleString()} TK
          </span>
        </div>

        <div className="accounts-scale-bars">
          {scaleBars.map((bar, idx) => {
            const pctOfTotal = summary.totalUsers > 0 ? Math.round((bar.value / totalAccounts) * 100) : 0;
            const widthPct = bar.value === 0 ? 0 : Math.max(8, Math.round((bar.value / maxBarValue) * 100));
            const isHovered = hoveredBarIdx === idx;
            return (
              <button
                key={bar.label}
                type="button"
                className={`accounts-scale-row ${isHovered ? 'is-hovered' : ''}`}
                onMouseEnter={() => {
                  setHoveredBarIdx(idx);
                  playHoverTick();
                }}
                onMouseLeave={() => setHoveredBarIdx(null)}
                onClick={() => {
                  playClickPulse();
                  bar.onClick();
                }}
              >
                <div className="accounts-scale-label">
                  <span className="dot" style={{ background: bar.color, boxShadow: `0 0 8px ${bar.glow}` }} />
                  <span className="name">{bar.label}</span>
                  <span className="sub">{bar.sub}</span>
                </div>
                <div className="accounts-scale-track">
                  <div
                    className="accounts-scale-fill"
                    style={{
                      width: `${widthPct}%`,
                      background: `linear-gradient(90deg, ${bar.color}55 0%, ${bar.color} 100%)`,
                      boxShadow: bar.value > 0 ? `0 0 12px ${bar.glow}` : 'none',
                    }}
                  />
                </div>
                <div className="accounts-scale-val font-mono">
                  <strong style={{ color: bar.color }}>{bar.value.toLocaleString()}</strong>
                  <span>{pctOfTotal}%</span>
                </div>
              </button>
            );
          })}
        </div>
      </article>

      {/* =================================================================== */}
      {/* CARD 2 (SPAN 4): TRẠNG THÁI AN TOÀN & CỜ RỦI RO (DONUT + CHIPS)     */}
      {/* =================================================================== */}
      <article className="accounts-bento-card span-4" onMouseEnter={playHoverTick}>
        <div className="accounts-bento-head">
          <div className="bento-title-row">
            <span className="tier-chip crimson">AN TOÀN</span>
            <h3>Trạng Thái & Cờ Rủi Ro</h3>
            <HelpPopover
              title="Trạng Thái Tài Khoản & Cờ Rủi Ro"
              summary="Tỉ lệ tài khoản đang hoạt động bình thường so với tài khoản bị hạn chế, đình chỉ hoặc khóa. Bấm vào lát tròn hoặc 2 chip rủi ro bên phải để lọc nhanh danh sách cần xử lý."
            />
          </div>
          <span className="font-mono accounts-bento-total-pill" style={{ color: '#00e676', borderColor: 'rgba(0,230,118,0.35)' }}>
            {donutSlices[0]?.pct ?? 100}% ACTIVE
          </span>
        </div>

        <div className="accounts-donut-layout">
          <div className="accounts-donut-svg-wrap">
            <svg viewBox="0 0 128 128" style={{ width: '132px', height: '132px', overflow: 'visible' }}>
              <defs>
                <filter id="accDonutGlow" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="2.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <circle cx="64" cy="64" r="35" fill="none" stroke="rgba(255,42,95,0.2)" strokeDasharray="2 3" strokeWidth="1" />
              <circle cx="64" cy="64" r={donutRadius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="13" />
              {donutSlices.map((slice, idx) => {
                if (slice.value <= 0) return null;
                const dash = (slice.pct / 100) * donutCircumference;
                const offset = -(donutAccumPct / 100) * donutCircumference;
                donutAccumPct += slice.pct;
                const isHovered = hoveredDonutIdx === idx;
                return (
                  <circle
                    key={slice.label}
                    cx="64"
                    cy="64"
                    r={donutRadius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isHovered ? 16 : 13}
                    strokeDasharray={`${Math.max(0, dash - 2)} ${donutCircumference}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 64 64)"
                    filter="url(#accDonutGlow)"
                    opacity={hoveredDonutIdx === null || isHovered ? 1 : 0.35}
                    style={{ cursor: 'pointer', transition: 'stroke-width 0.16s ease, opacity 0.16s ease' }}
                    onMouseEnter={() => {
                      setHoveredDonutIdx(idx);
                      playHoverTick();
                    }}
                    onMouseLeave={() => setHoveredDonutIdx(null)}
                    onClick={() => {
                      playClickPulse();
                      onQuickFilter({ subTab: 'players', status: slice.status, risk: 'ALL' });
                    }}
                  />
                );
              })}
              <text x="64" y="61" textAnchor="middle" fill="#f8fafc" fontSize="17" fontWeight="800" fontFamily="var(--font-mono)">
                {hoveredSlice ? `${hoveredSlice.pct}%` : summary.totalUsers.toLocaleString()}
              </text>
              <text x="64" y="75" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontWeight="700">
                {hoveredSlice ? hoveredSlice.short.toUpperCase() : 'TỔNG TK'}
              </text>
            </svg>
          </div>

          <div className="accounts-donut-right">
            <div className="accounts-donut-legend">
              {donutSlices.map((slice, idx) => (
                <button
                  key={slice.label}
                  type="button"
                  className={`accounts-donut-legend-row ${hoveredDonutIdx === idx ? 'is-hovered' : ''}`}
                  onMouseEnter={() => {
                    setHoveredDonutIdx(idx);
                    playHoverTick();
                  }}
                  onMouseLeave={() => setHoveredDonutIdx(null)}
                  onClick={() => {
                    playClickPulse();
                    onQuickFilter({ subTab: 'players', status: slice.status, risk: 'ALL' });
                  }}
                >
                  <span className="legend-left">
                    <span className="dot" style={{ background: slice.color, boxShadow: `0 0 7px ${slice.color}` }} />
                    <span>{slice.short}</span>
                  </span>
                  <span className="font-mono legend-right" style={{ color: slice.color }}>
                    {slice.value} <small>({slice.pct}%)</small>
                  </span>
                </button>
              ))}
            </div>

            <div className="accounts-risk-mini-pair">
              <button
                type="button"
                className="accounts-risk-chip gold"
                onClick={() => {
                  playClickPulse();
                  onQuickFilter({ subTab: 'players', risk: 'DEBT', status: 'ALL' });
                }}
              >
                <span>Nợ phạt</span>
                <strong className="font-mono">{summary.debtUsers}</strong>
              </button>
              <button
                type="button"
                className="accounts-risk-chip crimson"
                onClick={() => {
                  playClickPulse();
                  onQuickFilter({ subTab: 'players', risk: 'SMURF', status: 'ALL' });
                }}
              >
                <span>Cờ kiểm duyệt</span>
                <strong className="font-mono">{summary.flaggedUsers}</strong>
              </button>
            </div>
          </div>
        </div>
      </article>

      {/* =================================================================== */}
      {/* CARD 3 (SPAN 3): ĐỘ SẠCH ĐỊNH DANH & KÝ QUỸ ĐỘI (SEMI-GAUGE)        */}
      {/* =================================================================== */}
      <article className="accounts-bento-card span-3" onMouseEnter={playHoverTick}>
        <div className="accounts-bento-head">
          <div className="bento-title-row">
            <span className="tier-chip cyan">ĐỊNH DANH</span>
            <h3>Độ Sạch & Ký Quỹ Đội</h3>
          </div>
          <span className="font-mono accounts-bento-total-pill" style={{ color: '#00e5ff', borderColor: 'rgba(0,229,255,0.35)' }}>
            {summary.activeSessions} phiên
          </span>
        </div>

        <div className="accounts-gauge-stage">
          <svg viewBox="0 0 240 116" className="accounts-gauge-svg">
            <defs>
              <linearGradient id="accCleanGaugeGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#00e5ff" />
                <stop offset="55%" stopColor="#00e676" />
                <stop offset="100%" stopColor="#ffc300" />
              </linearGradient>
              <filter id="accGaugeGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {gaugeTicks.map((tk, i) => (
              <line
                key={i}
                x1={tk.x1}
                y1={tk.y1}
                x2={tk.x2}
                y2={tk.y2}
                stroke={tk.isMajor ? 'rgba(255, 195, 0, 0.72)' : 'rgba(148, 163, 184, 0.28)'}
                strokeWidth={tk.isMajor ? 1.5 : 1}
                strokeLinecap="round"
              />
            ))}

            <path
              d={`M ${gaugeCx - gaugeR} ${gaugeCy} A ${gaugeR} ${gaugeR} 0 0 1 ${gaugeCx + gaugeR} ${gaugeCy}`}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d={`M ${gaugeCx - gaugeR} ${gaugeCy} A ${gaugeR} ${gaugeR} 0 0 1 ${gaugeCx + gaugeR} ${gaugeCy}`}
              fill="none"
              stroke="url(#accCleanGaugeGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${gaugeFillLen} ${gaugeArcLen}`}
              filter="url(#accGaugeGlow)"
            />
            <circle cx={orbX} cy={orbY} r="7" fill="rgba(255, 195, 0, 0.28)" />
            <circle cx={orbX} cy={orbY} r="4" fill="#ffffff" stroke="#ffc300" strokeWidth="1.6" />

            <text x={gaugeCx} y={gaugeCy - 16} textAnchor="middle" fill="#f8fafc" fontSize="22" fontWeight="800" fontFamily="var(--font-mono)">
              {cleanPct}%
            </text>
            <text x={gaugeCx} y={gaugeCy + 1} textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="700" letterSpacing="0.06em">
              TÀI KHOẢN SẠCH • {summary.linkedGameAccounts} IGN
            </text>
          </svg>

          <div className="accounts-gauge-footer-chips">
            <button
              type="button"
              className="accounts-gauge-chip"
              onClick={() => {
                playClickPulse();
                onQuickFilter({ subTab: 'teams' });
              }}
            >
              <span>Đội / Khóa T-3h</span>
              <strong className="font-mono" style={{ color: '#00e5ff' }}>
                {teamSummary.totalTeams} / {teamSummary.lockedTeams}
              </strong>
            </button>
            <button
              type="button"
              className="accounts-gauge-chip"
              onClick={() => {
                playClickPulse();
                onQuickFilter({ subTab: 'teams' });
              }}
            >
              <span>Ký quỹ Escrow</span>
              <strong className="font-mono" style={{ color: '#ffc300' }}>
                {teamSummary.totalHeldV.toLocaleString()} V
              </strong>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}

