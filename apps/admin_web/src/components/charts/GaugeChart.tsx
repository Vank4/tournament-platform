'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import { animateMetricString, useCountUpProgress } from '../common/CountUpNumber';
import { playExpandTelemetry, playHoverTick } from '../../lib/tactical-sfx';

interface GaugeChartProps {
  title: string;
  subtitle?: string;
  value: number;
  formattedValue?: string;
  statusLabel: string;
  badge?: string;
  color?: string;
  subtext?: string;
  bentoSpan?: 'span-8' | 'span-7' | 'span-6' | 'span-5' | 'span-4' | 'span-3';
  rowTier?: 'row-tier-1' | 'row-tier-2' | 'row-tier-3';
  tierLabel?: string;
}

export function GaugeChart({
  title,
  subtitle,
  value,
  formattedValue,
  statusLabel,
  badge,
  color = 'var(--status-success)',
  subtext,
  bentoSpan = 'span-4',
  rowTier = 'row-tier-3',
  tierLabel = 'ĐỒNG HỒ ĐO',
}: GaugeChartProps) {
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const countProgress = useCountUpProgress(1550);
  const displayValue = animateMetricString(formattedValue || `${value}%`, countProgress);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoaded(true), 60);
    return () => clearTimeout(timer);
  }, []);

  const clampedValue = Math.max(0, Math.min(100, value));
  const radius = 65;
  const strokeWidth = 14;
  const arcLength = Math.PI * radius;
  const progressLength = (clampedValue / 100) * arcLength;
  const gradId = `gaugeGrad_${title.replace(/[^a-zA-Z0-9]/g, '_')}`;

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
              background: 'rgba(16, 185, 129, 0.14)',
              color: 'var(--status-success)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
            }}
          >
            {badge || tierLabel}
          </span>
          <h3>{title}</h3>
          <HelpPopover
            title={title}
            summary={subtitle || subtext || 'Đồng hồ bán nguyệt đo lường hiệu suất và ngưỡng an toàn.'}
            bullets={[
              'Mặc định hiển thị đồng hồ đo bán nguyệt cỡ lớn vừa khít khung.',
              'Rê chuột (Hover) để xem ngưỡng chuẩn và độ lệch.',
              'Bấm (Click) trực tiếp vào ô để mở thông số kiểm định chi tiết.',
            ]}
          />
        </div>
        {expanded && <span className="bento-interaction-pill">Thu gọn ▲</span>}
      </div>

      <div className="bento-stage-viewport">
        <div className="bento-visual-stage">
          <div className="shared-morph-gauge">
            <svg viewBox="0 0 180 110" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#ff2a4b" />
                  <stop offset="60%" stopColor={color} />
                  <stop offset="100%" stopColor={color} />
                </linearGradient>
              </defs>

              <path
                d="M 25 95 A 65 65 0 0 1 155 95"
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
              />

              <path
                d="M 25 95 A 65 65 0 0 1 155 95"
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth={strokeWidth}
                strokeDasharray={`${isLoaded ? progressLength : 0} ${arcLength}`}
                strokeLinecap="round"
                style={{
                  transition: 'stroke-dasharray 1.1s cubic-bezier(0.16, 1, 0.3, 1)',
                  filter: `drop-shadow(0 0 8px ${color})`,
                }}
              />
            </svg>

            <div className="shared-gauge-center">
              <span className="font-mono font-bold shared-gauge-val">
                {displayValue}
              </span>
              <span className="shared-gauge-lbl" style={{ color }}>
                {statusLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="bento-hover-metrics">
          <div className="bento-metrics-strip">
            <div className="bento-metric-box">
              <div className="bento-metric-lbl">CHỈ SỐ ĐO</div>
              <div className="bento-metric-val" style={{ color }}>
                {displayValue}
              </div>
            </div>
            <div className="bento-metric-box">
              <div className="bento-metric-lbl">TRẠNG THÁI</div>
              <div className="bento-metric-val" style={{ color: 'var(--text-primary)' }}>
                {statusLabel}
              </div>
            </div>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bento-inline-details" onClick={(e) => e.stopPropagation()}>
          <div className="bento-inline-details-header">
            <span className="bento-inline-details-title">📊 THÔNG SỐ KIỂM ĐỊNH // {title.toUpperCase()}</span>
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
            <div className="bento-inline-row">
              <span>Giá trị hiện hành</span>
              <strong className="font-mono" style={{ color }}>
                {formattedValue || `${value}%`}
              </strong>
            </div>
            <div className="bento-inline-row">
              <span>Đánh giá ngưỡng vận hành</span>
              <strong className="font-mono" style={{ color }}>
                {statusLabel}
              </strong>
            </div>
            <div className="bento-inline-row">
              <span>Ghi chú kỹ thuật</span>
              <span style={{ color: 'var(--text-secondary)' }}>{subtext || subtitle || 'Đạt chuẩn SLA'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
