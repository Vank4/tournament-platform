'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

export interface FunnelStep {
  label: string;
  count: number;
  percentage: number;
  color?: string;
  description?: string;
}

interface FunnelChartProps {
  title: string;
  subtitle?: string;
  steps: FunnelStep[];
  badge?: string;
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
  tierColor?: string;
}

export function FunnelChart({
  title,
  subtitle,
  steps,
  badge,
  bentoSpan = 'span-4',
  rowTier = 'row-tier-3',
  tierLabel = 'PHỄU CHUYỂN ĐỔI',
  tierColor = '#cbd5e1',
}: FunnelChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 50);
    return () => clearTimeout(timer);
  }, []);

  if (!steps || steps.length === 0) return null;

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
            summary={subtitle || 'Phễu chuyển đổi theo dõi tỷ lệ hoàn tất qua từng chặng vận hành.'}
            bullets={[
              'Mặc định hiển thị thanh phễu chuyển đổi trực quan lấp đầy khung.',
              'Rê chuột (Hover) để xem tỷ lệ đầu vào / đầu ra bên dưới.',
              'Bấm (Click) trực tiếp vào ô để xem chi tiết từng bước chuyển đổi.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          <div className="shared-morph-bars-h">
            {steps.map((step, idx) => {
              const stepColor =
                step.color || (idx === 0 ? '#ff2a4b' : idx === steps.length - 1 ? '#10b981' : '#e2e8f0');
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={step.label}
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
                      {idx + 1}. {step.label}
                    </span>
                    <span className="font-mono font-bold shared-bar-val" style={{ color: stepColor }}>
                      {Math.round(step.count * countProgress).toLocaleString()} ({Math.round(step.percentage * countProgress)}%)
                    </span>
                  </div>
                  <div className="shared-bar-track">
                    <div
                      className="shared-bar-fill"
                      style={{
                        width: isLoaded ? `${step.percentage}%` : '0%',
                        background: stepColor,
                        boxShadow: isHovered ? `0 0 14px ${stepColor}` : `0 0 10px ${stepColor}`,
                        transitionDelay: `${idx * 0.08}s`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {hoveredIdx !== null && steps[hoveredIdx] && (
            <div className="chart-point-floating-hud">
              <span className="hud-pt-time">[{steps[hoveredIdx].label}]</span>
              <span className="hud-pt-primary">
                <strong>
                  {steps[hoveredIdx].count.toLocaleString()} ({steps[hoveredIdx].percentage}%)
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            <div className="bento-metric-box">
              <div className="bento-metric-lbl">ĐẦU VÀO</div>
              <div className="bento-metric-val" style={{ color: 'var(--accent-primary)' }}>
                {steps[0]?.count.toLocaleString()} (100%)
              </div>
            </div>
            <div className="bento-metric-box">
              <div className="bento-metric-lbl">HOÀN TẤT CUỐI</div>
              <div className="bento-metric-val" style={{ color: 'var(--status-success)' }}>
                {steps[steps.length - 1]?.count.toLocaleString()} ({steps[steps.length - 1]?.percentage}%)
              </div>
            </div>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 CHI TIẾT PHỄU CHUYỂN ĐỔI // {title.toUpperCase()}</span>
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
            {steps.map((step, idx) => (
              <div
                key={step.label}
                className="bento-inline-row"
                style={{ borderLeft: `3px solid ${step.color || '#ff2a4b'}` }}
              >
                <div>
                  <strong>
                    Bước {idx + 1}: {step.label}
                  </strong>
                  {step.description && (
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{step.description}</div>
                  )}
                </div>
                <span className="font-mono font-bold" style={{ color: step.color || 'var(--accent-primary)' }}>
                  {step.count.toLocaleString()} ({step.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
