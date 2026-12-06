'use client';

import React from 'react';

export function SkeletonBox({
  width = '100%',
  height = '16px',
  borderRadius = '6px',
  className = '',
  style = {},
}: {
  width?: string | number;
  height?: string | number;
  borderRadius?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`esports-skeleton-box ${className}`}
      style={{
        width,
        height,
        borderRadius,
        ...style,
      }}
    />
  );
}

export function OverviewSkeleton() {
  return (
    <div className="overview-skeleton-wrap">
      {/* 4 Metric Cards Skeleton */}
      <div className="metrics-grid">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="metric-card skeleton-card">
            <div className="skeleton-row-spaced">
              <SkeletonBox width="80px" height="12px" />
              <SkeletonBox width="28px" height="28px" borderRadius="8px" />
            </div>
            <div style={{ marginTop: '12px' }}>
              <SkeletonBox width="100px" height="26px" />
            </div>
            <div style={{ marginTop: '10px' }}>
              <SkeletonBox width="140px" height="10px" />
            </div>
          </div>
        ))}
      </div>

      {/* Main Split Grid Skeleton */}
      <div className="overview-split-grid" style={{ marginTop: '24px' }}>
        {/* Left Table Skeleton */}
        <div className="console-panel">
          <div className="panel-header">
            <SkeletonBox width="180px" height="18px" />
            <SkeletonBox width="80px" height="14px" />
          </div>
          <div style={{ padding: '16px' }}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="skeleton-table-row">
                <SkeletonBox width="30%" height="16px" />
                <SkeletonBox width="20%" height="16px" />
                <SkeletonBox width="15%" height="16px" />
                <SkeletonBox width="15%" height="24px" borderRadius="12px" />
              </div>
            ))}
          </div>
        </div>

        {/* Right Incident Queue Skeleton */}
        <div className="console-panel">
          <div className="panel-header">
            <SkeletonBox width="160px" height="18px" />
            <SkeletonBox width="50px" height="14px" />
          </div>
          <div style={{ padding: '16px' }}>
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="skeleton-incident-card">
                <div className="skeleton-row-spaced">
                  <SkeletonBox width="120px" height="14px" />
                  <SkeletonBox width="60px" height="18px" borderRadius="10px" />
                </div>
                <div style={{ marginTop: '8px' }}>
                  <SkeletonBox width="90%" height="12px" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OperationsConsoleSkeleton() {
  return (
    <div className="operations-skeleton-wrap">
      {/* Subtab Bar Skeleton */}
      <div className="subtabs-bar" style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        {Array.from({ length: 5 }).map((_, idx) => (
          <SkeletonBox key={idx} width="120px" height="36px" borderRadius="8px" />
        ))}
      </div>

      {/* Main Inspection Grid Skeleton */}
      <div className="console-split-layout">
        <div className="console-panel" style={{ flex: 1 }}>
          <div className="panel-header">
            <SkeletonBox width="200px" height="18px" />
            <SkeletonBox width="70px" height="14px" />
          </div>
          <div style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '24px' }}>
              <div style={{ textAlign: 'center' }}>
                <SkeletonBox width="80px" height="80px" borderRadius="50%" />
                <div style={{ marginTop: '8px' }}>
                  <SkeletonBox width="100px" height="14px" />
                </div>
              </div>
              <SkeletonBox width="60px" height="40px" borderRadius="6px" />
              <div style={{ textAlign: 'center' }}>
                <SkeletonBox width="80px" height="80px" borderRadius="50%" />
                <div style={{ marginTop: '8px' }}>
                  <SkeletonBox width="100px" height="14px" />
                </div>
              </div>
            </div>

            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} style={{ marginBottom: '12px' }}>
                <SkeletonBox width="100%" height="20px" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AvailabilitySkeleton() {
  return (
    <div className="availability-skeleton-wrap">
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
        <SkeletonBox width="100px" height="32px" borderRadius="6px" />
        <SkeletonBox width="100px" height="32px" borderRadius="6px" />
        <SkeletonBox width="100px" height="32px" borderRadius="6px" />
      </div>
      <div className="console-panel" style={{ padding: '20px' }}>
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '12px' }}>
            <SkeletonBox width="100%" height="28px" />
            <SkeletonBox width="100%" height="28px" />
            <SkeletonBox width="100%" height="28px" />
            <SkeletonBox width="100%" height="28px" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AssignmentsSkeleton() {
  return (
    <div className="assignments-skeleton-wrap">
      {/* 4 Metric Cards */}
      <div className="metrics-row">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="metric-card skeleton-card">
            <div className="skeleton-row-spaced">
              <SkeletonBox width="90px" height="12px" />
              <SkeletonBox width="45px" height="18px" borderRadius="4px" />
            </div>
            <div style={{ marginTop: '12px' }}>
              <SkeletonBox width="80px" height="28px" />
            </div>
            <div style={{ marginTop: '10px' }}>
              <SkeletonBox width="150px" height="11px" />
            </div>
          </div>
        ))}
      </div>

      {/* Policy Timeline Skeleton */}
      <div className="policy-timeline-card" style={{ marginBottom: '20px' }}>
        <SkeletonBox width="260px" height="16px" style={{ marginBottom: '14px' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '10px', padding: '10px', background: 'rgba(15, 23, 42, 0.6)', borderRadius: '6px' }}>
              <SkeletonBox width="28px" height="28px" borderRadius="50%" />
              <div style={{ flex: 1 }}>
                <SkeletonBox width="70%" height="12px" />
                <div style={{ marginTop: '6px' }}>
                  <SkeletonBox width="95%" height="10px" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Table Panel Skeleton */}
      <div className="ops-panel">
        <div className="ops-panel-header">
          <div>
            <SkeletonBox width="320px" height="20px" />
            <div style={{ marginTop: '6px' }}>
              <SkeletonBox width="220px" height="12px" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <SkeletonBox width="90px" height="32px" borderRadius="6px" />
            <SkeletonBox width="90px" height="32px" borderRadius="6px" />
            <SkeletonBox width="90px" height="32px" borderRadius="6px" />
          </div>
        </div>

        <div style={{ padding: '16px 0' }}>
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="skeleton-table-row" style={{ padding: '16px 8px' }}>
              <SkeletonBox width="15%" height="16px" />
              <SkeletonBox width="25%" height="16px" />
              <SkeletonBox width="15%" height="16px" />
              <SkeletonBox width="15%" height="16px" />
              <SkeletonBox width="10%" height="16px" />
              <SkeletonBox width="10%" height="24px" borderRadius="12px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

