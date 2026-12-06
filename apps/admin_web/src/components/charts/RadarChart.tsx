'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { animateMetricString, useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

export interface RadarAxis {
  label: string;
  value: number;
  fullMark?: number;
}

interface RadarChartProps {
  title: string;
  subtitle?: string;
  axes: RadarAxis[];
  badge?: string;
  color?: string;
  overallScore?: string;
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
  tierColor?: string;
}

export function RadarChart({
  title,
  subtitle,
  axes,
  badge,
  color = '#ff2a4b',
  overallScore,
  bentoSpan = 'span-4',
  rowTier = 'row-tier-2',
  tierLabel = 'ĐA TRỤC SLA',
  tierColor = '#ff2a4b',
}: RadarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 60);
    return () => clearTimeout(timer);
  }, []);

  if (!axes || axes.length < 3) return null;

  const size = 210;
  const center = size / 2;
  const radius = 66;
  const totalAxes = axes.length;

  const getCoordinates = (index: number, valPct: number) => {
    const angle = ((Math.PI * 2) / totalAxes) * index - Math.PI / 2;
    const r = radius * (valPct / 100);
    const x = center + r * Math.cos(angle);
    const y = center + r * Math.sin(angle);
    return { x, y };
  };

  const polygonPoints = axes
    .map((axis, i) => {
      const coords = getCoordinates(i, axis.value);
      return `${coords.x},${coords.y}`;
    })
    .join(' ');

  const rings = [0.25, 0.5, 0.75, 1];
  const avgScore = overallScore || `${(axes.reduce((s, a) => s + a.value, 0) / axes.length).toFixed(1)}%`;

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
            summary={subtitle || 'Đa giác Radar kiểm toán cân bằng đa chiều và ngưỡng SLA.'}
            bullets={[
              'Mặc định hiển thị mạng lưới đa giác lớn vừa khít khung.',
              'Rê chuột (Hover) để hiện điểm tổng hợp và các trục chính.',
              'Bấm (Click) trực tiếp vào ô để mở bảng chấm điểm từng trục.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          <div className="shared-morph-radar">
            <svg viewBox="-26 -14 262 238" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              {rings.map((ring) => {
                const ringPoints = axes
                  .map((_, i) => {
                    const coords = getCoordinates(i, ring * 100);
                    return `${coords.x},${coords.y}`;
                  })
                  .join(' ');
                return (
                  <polygon
                    key={ring}
                    points={ringPoints}
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="1"
                    strokeDasharray={ring === 1 ? 'none' : '3 3'}
                  />
                );
              })}

              {axes.map((_, i) => {
                const coords = getCoordinates(i, 100);
                return (
                  <line
                    key={i}
                    x1={center}
                    y1={center}
                    x2={coords.x}
                    y2={coords.y}
                    stroke="rgba(255, 255, 255, 0.1)"
                    strokeWidth="1"
                  />
                );
              })}

              <polygon
                points={polygonPoints}
                fill={`${color}33`}
                stroke={color}
                strokeWidth="2.5"
                style={{
                  transformOrigin: `${center}px ${center}px`,
                  transform: isLoaded ? 'scale(1)' : 'scale(0)',
                  opacity: isLoaded ? 1 : 0,
                  transition: 'transform 0.9s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s ease',
                }}
              />

              {axes.map((axis, i) => {
                const vertex = getCoordinates(i, axis.value);
                const labelPos = getCoordinates(i, 118);
                const isHovered = hoveredIdx === i;
                return (
                  <g key={axis.label}>
                    {isHovered && (
                      <line
                        x1={center}
                        y1={center}
                        x2={vertex.x}
                        y2={vertex.y}
                        stroke={color}
                        strokeWidth="2"
                      />
                    )}
                    <circle
                      cx={vertex.x}
                      cy={vertex.y}
                      r={isHovered ? 6 : 3.5}
                      fill={isHovered ? color : '#060913'}
                      stroke={isHovered ? '#ffffff' : color}
                      strokeWidth={isHovered ? 2.5 : 2}
                    />
                    <circle
                      cx={vertex.x}
                      cy={vertex.y}
                      r="14"
                      fill="transparent"
                      style={{ cursor: 'pointer' }}
                      data-hover-sfx="radar-vertex"
                      onMouseEnter={() => {
                        setHoveredIdx(i);
                        playHoverTick();
                      }}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y + 3}
                      textAnchor="middle"
                      fill={isHovered ? '#ffffff' : 'var(--text-secondary)'}
                      fontSize={isHovered ? '10' : '9'}
                      fontFamily="var(--font-mono)"
                      fontWeight="700"
                    >
                      {axis.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          {hoveredIdx !== null && axes[hoveredIdx] && (
            <div className="chart-point-floating-hud">
              <span className="hud-pt-time" style={{ color }}>
                [{axes[hoveredIdx].label}]
              </span>
              <span className="hud-pt-primary">
                Điểm SLA: <strong>{axes[hoveredIdx].value}%</strong>
              </span>
            </div>
          )}
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            <div className="bento-metric-box">
              <div className="bento-metric-lbl">ĐIỂM TỔNG HỢP</div>
              <div className="bento-metric-val" style={{ color }}>
                {animateMetricString(avgScore, countProgress)}
              </div>
            </div>
            {axes.slice(0, 2).map((ax) => (
              <div key={ax.label} className="bento-metric-box">
                <div className="bento-metric-lbl">{ax.label}</div>
                <div className="bento-metric-val" style={{ color: 'var(--status-success)' }}>
                  {Math.round(ax.value * countProgress)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 CHẤM ĐIỂM ĐA TRỤC // {title.toUpperCase()}</span>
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
            {axes.map((ax) => (
              <div key={ax.label} className="bento-inline-row" style={{ borderLeft: `3px solid ${color}` }}>
                <span>{ax.label}</span>
                <span className="font-mono font-bold" style={{ color }}>
                  {ax.value}% / {ax.fullMark || 100}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
