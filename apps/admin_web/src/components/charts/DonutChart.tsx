'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { animateMetricString, useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

export interface DonutSegment {
  label: string;
  value: number;
  formattedValue?: string;
  percentage?: number;
  color: string;
}

interface DonutChartProps {
  title: string;
  subtitle?: string;
  data?: DonutSegment[];
  slices?: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  badge?: string;
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
  tierColor?: string;
}

export function DonutChart({
  title,
  subtitle,
  data,
  slices,
  centerValue,
  centerLabel,
  badge,
  bentoSpan = 'span-5',
  rowTier = 'row-tier-1',
  tierLabel = 'CƠ CẤU',
  tierColor = '#f6c453',
}: DonutChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 60);
    return () => clearTimeout(timer);
  }, []);

  const rawSegments = data || slices || [];
  const totalValue = rawSegments.reduce((sum, s) => sum + s.value, 0);
  const normalizedData = rawSegments.map((s) => ({
    ...s,
    formattedValue: s.formattedValue || `${s.value.toLocaleString()}`,
    percentage:
      s.percentage !== undefined
        ? Math.round(s.percentage)
        : totalValue > 0
          ? Math.round((s.value / totalValue) * 100)
          : 0,
  }));

  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPct = 0;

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
            summary={subtitle || 'Biểu đồ tỷ trọng vòng tròn phân bổ nguồn lực và trạng thái.'}
            bullets={[
              'Mặc định hiển thị vòng tròn tỷ trọng lớn vừa khít khung.',
              'Rê chuột (Hover) để hiện danh sách tỷ lệ từng nhóm bên dưới.',
              'Bấm (Click) trực tiếp vào ô để mở bảng phân rã chi tiết.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          <div className="donut-svg-wrapper shared-morph-donut">
            <svg viewBox="0 0 160 160" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
              <circle cx="80" cy="80" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="18" />
              {normalizedData.map((seg, idx) => {
                const dashLength = (seg.percentage / 100) * circumference;
                const dashOffset = -(accumulatedPct / 100) * circumference;
                accumulatedPct += seg.percentage;
                const isHovered = hoveredIdx === idx;

                return (
                  <circle
                    key={seg.label}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? 22 : 18}
                    strokeDasharray={`${isLoaded ? dashLength : 0} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    style={{
                      transition: 'stroke-dasharray 0.9s cubic-bezier(0.16, 1, 0.3, 1), stroke-width 0.25s ease',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={() => {
                      setHoveredIdx(idx);
                      playHoverTick();
                    }}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })}
            </svg>
            <div className="donut-center-text" style={{ pointerEvents: 'none' }}>
              <span
                className="donut-center-val"
                style={{
                  color:
                    hoveredIdx !== null && normalizedData[hoveredIdx]
                      ? normalizedData[hoveredIdx].color
                      : undefined,
                }}
              >
                {hoveredIdx !== null && normalizedData[hoveredIdx]
                  ? normalizedData[hoveredIdx].formattedValue
                  : animateMetricString(centerValue, countProgress)}
              </span>
              <span className="donut-center-lbl">
                {hoveredIdx !== null && normalizedData[hoveredIdx]
                  ? `${normalizedData[hoveredIdx].label} (${normalizedData[hoveredIdx].percentage}%)`
                  : centerLabel}
              </span>
            </div>
          </div>
          {hoveredIdx !== null && normalizedData[hoveredIdx] && (
            <div className="chart-point-floating-hud">
              <span className="hud-pt-time" style={{ color: normalizedData[hoveredIdx].color }}>
                [{normalizedData[hoveredIdx].label}]
              </span>
              <span className="hud-pt-primary">
                <strong>
                  {normalizedData[hoveredIdx].percentage}% ({normalizedData[hoveredIdx].formattedValue})
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            {normalizedData.slice(0, 3).map((seg, idx) => (
              <div
                key={seg.label}
                className="bento-metric-box"
                style={{
                  cursor: 'pointer',
                  borderColor: hoveredIdx === idx ? seg.color : undefined,
                }}
                onMouseEnter={() => {
                  setHoveredIdx(idx);
                  playHoverTick();
                }}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <div className="bento-metric-lbl">
                  {seg.label} ({seg.percentage}%)
                </div>
                <div className="bento-metric-val" style={{ color: seg.color }}>
                  {seg.formattedValue}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 CHI TIẾT TỶ TRỌNG // {title.toUpperCase()}</span>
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
            {normalizedData.map((seg) => (
              <div key={seg.label} className="bento-inline-row" style={{ borderLeft: `3px solid ${seg.color}` }}>
                <div>
                  <strong style={{ color: seg.color }}>{seg.label}</strong>
                  <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Tỷ trọng: {seg.percentage}% tổng thể</div>
                </div>
                <span className="font-mono font-bold" style={{ color: seg.color, fontSize: '13px' }}>
                  {seg.formattedValue}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
