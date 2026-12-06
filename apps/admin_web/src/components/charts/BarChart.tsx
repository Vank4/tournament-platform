'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { animateMetricString, useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

export interface BarItem {
  label: string;
  value: number;
  formattedValue?: string;
  color?: string;
  subLabel?: string;
}

interface BarChartProps {
  title: string;
  subtitle?: string;
  data: BarItem[];
  badge?: string;
  horizontal?: boolean;
  max?: number;
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
  tierColor?: string;
}

export function BarChart({
  title,
  subtitle,
  data,
  badge,
  horizontal = true,
  max,
  bentoSpan = 'span-5',
  rowTier = 'row-tier-2',
  tierLabel = 'PHÂN BỔ',
  tierColor = '#fb7185',
}: BarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 50);
    return () => clearTimeout(timer);
  }, []);

  if (!data || data.length === 0) return null;

  const computedMax = max || Math.max(...data.map((d) => d.value), 1);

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
            summary={subtitle || 'Biểu đồ thanh so sánh định lượng giữa các phân nhóm.'}
            bullets={[
              'Mặc định hiển thị đồ thị thanh trực quan lấp đầy khung.',
              'Rê chuột (Hover) để hiện các chỉ số dẫn đầu bên dưới.',
              'Bấm (Click) trực tiếp vào ô để mở bảng đối chiếu toàn phần.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          {horizontal ? (
            <div className="shared-morph-bars-h">
              {data.slice(0, 5).map((item, idx) => {
                const pct = Math.min(100, Math.round((item.value / computedMax) * 100));
                const barColor = item.color || 'var(--accent-primary)';
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={item.label}
                    className="shared-bar-row"
                    style={{
                      cursor: 'pointer',
                      transform: isHovered ? 'translateX(2px)' : 'none',
                      transition: 'transform 0.2s ease',
                    }}
                    onMouseEnter={() => {
                      setHoveredIdx(idx);
                      playHoverTick();
                    }}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <div className="shared-bar-meta">
                      <span
                        className="shared-bar-lbl"
                        style={{ color: isHovered ? '#f8fafc' : undefined, fontWeight: isHovered ? 700 : undefined }}
                      >
                        {item.label}
                      </span>
                      <span className="font-mono font-bold shared-bar-val" style={{ color: barColor }}>
                        {animateMetricString(item.formattedValue || item.value, countProgress)}
                      </span>
                    </div>
                    <div className="shared-bar-track">
                      <div
                        className="shared-bar-fill"
                        style={{
                          width: isLoaded ? `${pct}%` : '0%',
                          background: barColor,
                          boxShadow: isHovered ? `0 0 14px ${barColor}` : `0 0 10px ${barColor}`,
                          transitionDelay: `${idx * 0.06}s`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="shared-morph-bars-v">
              {data.map((item, idx) => {
                const pct = Math.min(100, Math.round((item.value / computedMax) * 100));
                const barColor = item.color || 'var(--accent-primary)';
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={item.label}
                    className="shared-v-col"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => {
                      setHoveredIdx(idx);
                      playHoverTick();
                    }}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <span
                      className="font-mono shared-v-val"
                      style={{
                        color: barColor,
                        transform: isHovered ? 'translateY(-2px) scale(1.08)' : 'none',
                        transition: 'transform 0.2s ease',
                      }}
                    >
                      {animateMetricString(item.formattedValue || item.value, countProgress)}
                    </span>
                    <div
                      className="shared-v-bar"
                      style={{
                        height: isLoaded ? `${Math.max(12, Math.round(pct * 0.62))}%` : '0%',
                        background: barColor,
                        boxShadow: isHovered ? `0 0 14px ${barColor}` : `0 0 8px ${barColor}`,
                        transform: isHovered ? 'scaleX(1.12)' : 'scaleX(1)',
                        transitionDelay: `${idx * 0.06}s`,
                      }}
                    />
                    <span
                      className="shared-v-lbl"
                      style={{ color: isHovered ? '#f8fafc' : undefined, fontWeight: isHovered ? 700 : undefined }}
                    >
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {hoveredIdx !== null && data[hoveredIdx] && (
            <div className="chart-point-floating-hud">
              <span
                className="hud-pt-time"
                style={{ color: data[hoveredIdx].color || 'var(--accent-primary)' }}
              >
                [{data[hoveredIdx].label}]
              </span>
              <span className="hud-pt-primary">
                <strong>{data[hoveredIdx].formattedValue || data[hoveredIdx].value}</strong>
              </span>
              {data[hoveredIdx].subLabel && (
                <span className="hud-pt-secondary">
                  <strong>{data[hoveredIdx].subLabel}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            {data.slice(0, 3).map((item) => (
              <div key={item.label} className="bento-metric-box">
                <div className="bento-metric-lbl">{item.label}</div>
                <div className="bento-metric-val" style={{ color: item.color || 'var(--accent-primary)' }}>
                  {item.formattedValue || item.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 BẢNG ĐỐI CHIẾU ĐỊNH LƯỢNG // {title.toUpperCase()}</span>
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
            {data.map((item) => (
              <div
                key={item.label}
                className="bento-inline-row"
                style={{ borderLeft: `3px solid ${item.color || 'var(--accent-primary)'}` }}
              >
                <div>
                  <strong>{item.label}</strong>
                  {item.subLabel && (
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{item.subLabel}</div>
                  )}
                </div>
                <span className="font-mono font-bold" style={{ color: item.color || 'var(--accent-primary)' }}>
                  {item.formattedValue || item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
