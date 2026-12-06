'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { animateMetricString, useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

export interface AreaDataPoint {
  label?: string;
  time?: string;
  value: number;
  secondaryValue?: number;
}

export interface ChartStatItem {
  label: string;
  value: string;
  color?: string;
  isSuccess?: boolean;
}

interface AreaLineChartProps {
  title: string;
  subtitle?: string;
  data: AreaDataPoint[];
  badge?: string;
  badgeColor?: 'cyan' | 'emerald' | 'amber' | 'violet';
  color?: string;
  primaryColor?: string;
  secondaryColor?: string;
  stats?: { label: string; value: string; color?: string; isSuccess?: boolean }[];
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
  tierColor?: string;
}

export function AreaLineChart({
  title,
  subtitle,
  data,
  badge,
  color,
  primaryColor,
  secondaryColor = '#e2e8f0',
  stats = [],
  bentoSpan = 'span-7',
  rowTier = 'row-tier-1',
  tierLabel = 'TELEMETRY',
  tierColor = '#ff2a4b',
}: AreaLineChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);

  const mainColor = primaryColor || color || '#ff2a4b';

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 50);
    return () => clearTimeout(timer);
  }, []);

  if (!data || data.length === 0) return null;

  const normalizedData = data.map((d, i) => ({
    ...d,
    displayLabel: d.label || d.time || `#${i + 1}`,
  }));

  const width = 520;
  const height = 165;
  const padX = 24;
  const padY = 18;

  const maxVal = Math.max(...normalizedData.map((d) => Math.max(d.value, d.secondaryValue || 0)), 10);
  const minVal = 0;

  const getX = (index: number) => {
    if (normalizedData.length <= 1) return width / 2;
    return padX + (index / (normalizedData.length - 1)) * (width - padX * 2);
  };

  const getY = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal || 1);
    return height - padY - ratio * (height - padY * 2);
  };

  const primaryPoints = normalizedData.map((d, i) => `${getX(i)},${getY(d.value)}`).join(' ');
  const areaPoints = `${getX(0)},${height - padY} ${primaryPoints} ${getX(normalizedData.length - 1)},${height - padY}`;

  const hasSecondary = normalizedData.some((d) => d.secondaryValue !== undefined);
  const secondaryPoints = hasSecondary
    ? normalizedData.map((d, i) => `${getX(i)},${getY(d.secondaryValue || 0)}`).join(' ')
    : '';

  const gradId = `areaFill_${title.replace(/[^a-zA-Z0-9]/g, '_')}`;

  const computedStats =
    stats.length > 0
      ? stats.map((st) => ({
          label: st.label,
          value: st.value,
          color: st.color || (st.isSuccess ? 'var(--status-success)' : 'var(--text-primary)'),
        }))
      : [
          {
            label: 'ĐỈNH CHU KỲ',
            value: Math.max(...normalizedData.map((d) => d.value)).toLocaleString(),
            color: mainColor,
          },
          {
            label: 'TRUNG BÌNH',
            value: Math.round(normalizedData.reduce((s, d) => s + d.value, 0) / normalizedData.length).toLocaleString(),
            color: 'var(--text-primary)',
          },
          {
            label: 'MẪU ĐO GẦN NHẤT',
            value: `${normalizedData[normalizedData.length - 1]?.value.toLocaleString()} (${normalizedData[normalizedData.length - 1]?.displayLabel})`,
            color: 'var(--status-success)',
          },
        ];

  return (
    <div
      data-react-countup="true"
      className={`bento-card ${bentoSpan} ${rowTier} ${expanded ? 'is-inline-expanded' : ''}`}
      onMouseEnter={() => playHoverTick()}
      onClick={() => {
        playExpandTelemetry();
        setExpanded((prev) => !prev);
      }}
    >
      <div className="bento-header">
        <div className="bento-title-row">
          <span
            className="bento-tier-badge"
            style={{
              background: `${tierColor}1a`,
              color: tierColor,
              border: `1px solid ${tierColor}4d`,
            }}
          >
            {badge || tierLabel}
          </span>
          <h3>{title}</h3>
          <HelpPopover
            title={title}
            summary={subtitle || 'Biểu đồ chuỗi thời gian theo dõi lưu lượng và xung nhịp hệ thống.'}
            bullets={[
              'Mặc định hiển thị đồ thị cỡ lớn toàn khung.',
              'Rê chuột (Hover) để thu gọn đồ thị và trượt thông số tổng hợp lên.',
              'Bấm (Click) trực tiếp vào ô để bung bảng dữ liệu chi tiết ngay trong trang.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          <div style={{ width: '100%', height: '100%', position: 'relative' }}>
            <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={mainColor} stopOpacity="0.4" />
                  <stop offset="100%" stopColor={mainColor} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75].map((r, idx) => {
                const y = padY + r * (height - padY * 2);
                return (
                  <line
                    key={idx}
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="rgba(255, 255, 255, 0.06)"
                    strokeDasharray="4 4"
                  />
                );
              })}

              <polygon
                points={areaPoints}
                fill={`url(#${gradId})`}
                style={{ opacity: isLoaded ? 1 : 0, transition: 'opacity 0.8s ease' }}
              />

              {hasSecondary && (
                <polyline
                  fill="none"
                  stroke={secondaryColor}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  points={secondaryPoints}
                  style={{ opacity: isLoaded ? 0.82 : 0, transition: 'opacity 0.8s ease' }}
                />
              )}

              <polyline
                fill="none"
                stroke={mainColor}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={primaryPoints}
                pathLength={1000}
                strokeDasharray={1000}
                strokeDashoffset={isLoaded ? 0 : 1000}
                style={{
                  filter: `drop-shadow(0 0 8px ${mainColor})`,
                  transition: 'stroke-dashoffset 1.1s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />

              {hoveredIdx !== null && normalizedData[hoveredIdx] && (
                <line
                  x1={getX(hoveredIdx)}
                  y1={padY - 4}
                  x2={getX(hoveredIdx)}
                  y2={height - padY}
                  stroke={mainColor}
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
              )}

              {normalizedData.map((d, i) => {
                const cx = getX(i);
                const cy = getY(d.value);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={d.displayLabel}>
                    <rect
                      x={cx - 18}
                      y={0}
                      width="36"
                      height={height}
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      data-hover-sfx="point"
                      onMouseEnter={() => {
                        setHoveredIdx(i);
                        playHoverTick();
                      }}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 6 : 4}
                      fill={isHovered ? mainColor : '#050811'}
                      stroke={isHovered ? '#ffffff' : mainColor}
                      strokeWidth={isHovered ? 3 : 2}
                      style={{
                        transformBox: 'fill-box',
                        transformOrigin: 'center',
                        transform: isLoaded ? 'scale(1)' : 'scale(0)',
                        opacity: isLoaded ? 1 : 0,
                        transition: `transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) ${0.12 + i * 0.045}s, opacity 0.35s ease ${0.12 + i * 0.045}s`,
                      }}
                    />
                    <text
                      x={cx}
                      y={height - 2}
                      textAnchor="middle"
                      fill={isHovered ? '#f8fafc' : 'rgba(169, 184, 212, 0.72)'}
                      fontWeight={isHovered ? '700' : '400'}
                      fontSize="9.5"
                      fontFamily="var(--font-mono)"
                    >
                      {d.displayLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
            {hoveredIdx !== null && normalizedData[hoveredIdx] && (
              <div
                className="chart-point-floating-hud"
                style={{
                  left: `${Math.min(82, Math.max(18, (hoveredIdx / Math.max(1, normalizedData.length - 1)) * 100))}%`,
                }}
              >
                <span className="hud-pt-time" style={{ color: mainColor }}>
                  [{normalizedData[hoveredIdx].displayLabel}]
                </span>
                <span className="hud-pt-primary">
                  Giá trị: <strong>{normalizedData[hoveredIdx].value.toLocaleString()}</strong>
                </span>
                {normalizedData[hoveredIdx].secondaryValue !== undefined && (
                  <span className="hud-pt-secondary">
                    Phụ: <strong>{normalizedData[hoveredIdx].secondaryValue?.toLocaleString()}</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            {computedStats.map((st) => (
              <div key={st.label} className="bento-metric-box">
                <div className="bento-metric-lbl">{st.label}</div>
                <div className="bento-metric-val" style={{ color: st.color }}>
                  {animateMetricString(st.value, countProgress)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 BẢNG DỮ LIỆU CHI TIẾT // {title.toUpperCase()}</span>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: '26px', padding: '3px 10px', fontSize: '11px' }}
              onClick={() => setExpanded(false)}
            >
              Thu gọn ▲
            </button>
          </div>
          <div className="bento-inline-grid">
            {normalizedData.map((pt, idx) => {
              const prev = idx > 0 ? normalizedData[idx - 1].value : pt.value;
              const delta = pt.value - prev;
              return (
                <div key={pt.displayLabel} className="bento-inline-row">
                  <div>
                    <strong className="font-mono" style={{ color: mainColor }}>
                      [{pt.displayLabel}]
                    </strong>{' '}
                    <span>Giá trị đo: {pt.value.toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {pt.secondaryValue !== undefined && (
                      <span className="font-mono" style={{ color: secondaryColor }}>
                        Phụ: {pt.secondaryValue.toLocaleString()}
                      </span>
                    )}
                    <span
                      className="font-mono font-bold"
                      style={{ color: delta >= 0 ? 'var(--status-success)' : 'var(--status-warning)' }}
                    >
                      {delta >= 0 ? `+${delta}` : delta}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
