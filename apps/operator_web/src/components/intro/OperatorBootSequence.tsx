'use client';

import React, { useState, useEffect } from 'react';

interface OperatorBootSequenceProps {
  onComplete: () => void;
}

interface DiagnosticStep {
  time: string;
  category: string;
  message: string;
  status: 'OPTIMAL' | 'VERIFIED' | 'CONNECTED' | 'SYNCHRONIZED' | 'ONLINE' | 'ACTIVE';
}

const DIAGNOSTIC_STEPS: DiagnosticStep[] = [
  {
    time: '0.08s',
    category: 'WS-REALTIME',
    message: 'Kết nối Socket.io Gateway :3001/realtime • Envelope v2.5 Section 24.2',
    status: 'OPTIMAL',
  },
  {
    time: '0.26s',
    category: 'CREDENTIALS',
    message: 'Xác thực định danh Trọng tài L1 • FIDO2 Step-up [Hoàng Nam - Alex_Ref]',
    status: 'VERIFIED',
  },
  {
    time: '0.52s',
    category: 'REPUTATION',
    message: 'Kiểm toán chỉ số uy tín: 99.4% Reliability • 48 Giải hoàn tất • 0 No-show',
    status: 'VERIFIED',
  },
  {
    time: '0.78s',
    category: 'ATTENTION',
    message: 'Quét hàng đợi khẩn cấp: 1 Tranh chấp tỉ số QF-01 & 1 Cấp phòng SF-02',
    status: 'ACTIVE',
  },
  {
    time: '1.04s',
    category: 'EVIDENCE-OCR',
    message: 'Kích hoạt bộ đối soát ảnh bằng chứng phân xử khiếu nại Maker-Checker',
    status: 'CONNECTED',
  },
  {
    time: '1.30s',
    category: 'STATE-MACHINE',
    message: 'Sẵn sàng điều hành giải đấu trực tiếp • Cơ chế khóa T-3h & bù giờ tự động',
    status: 'ONLINE',
  },
];

export function OperatorBootSequence({ onComplete }: OperatorBootSequenceProps) {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [progress, setProgress] = useState(14);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    // Keyboard shortcut to skip intro
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        triggerExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const triggerExit = () => {
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 450);
  };

  useEffect(() => {
    // Stepped diagnostic line reveal
    const stepInterval = setInterval(() => {
      setCurrentStepIdx((prev) => {
        if (prev < DIAGNOSTIC_STEPS.length - 1) {
          return prev + 1;
        }
        clearInterval(stepInterval);
        return prev;
      });
    }, 190);

    // Progress bar ticker
    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(progressInterval);
          setTimeout(() => {
            triggerExit();
          }, 280);
          return 100;
        }
        const delta = Math.floor(Math.random() * 16) + 12;
        return Math.min(prev + delta, 100);
      });
    }, 120);

    // Subtle audio chime on boot
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.45);

        gain.gain.setValueAtTime(0.015, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.6);
      }
    } catch {
      // Audio autoplay policy fallback
    }

    return () => {
      clearInterval(stepInterval);
      clearInterval(progressInterval);
    };
  }, []);

  return (
    <div className={`boot-overlay ${isExiting ? 'boot-exit' : ''}`}>
      <div className="boot-grid-bg" />
      <div className="boot-scanline" />
      <div className="boot-vignette" />

      {/* Top Header Bar HUD */}
      <div className="boot-top-hud">
        <div className="boot-hud-left">
          <span className="boot-beacon-dot" />
          <span className="boot-hud-code">REFEREE-SHELL // PROTOCOL 0x7F</span>
          <span className="boot-badge-tag">OPERATOR OS v2.5</span>
        </div>
        <button
          type="button"
          className="boot-skip-btn font-mono"
          onClick={triggerExit}
          title="Bấm để vào ngay bàn điều hành (Esc / Space)"
        >
          <span>BỎ QUA INTRO</span>
          <span className="boot-key-hint">ESC</span>
        </button>
      </div>

      {/* Main Center Console with Brand Reactor Logo */}
      <div className="boot-center-content">
        {/* Holographic Concentric Reactor Core with Brand Logo */}
        <div className="boot-reactor-wrapper">
          <div className="boot-reactor-ring outer" />
          <div className="boot-reactor-ring middle" />
          <div className="boot-reactor-ring inner" />
          <div className="boot-reactor-core" style={{ overflow: 'hidden', padding: 0 }}>
            <img
              src="/images/tvp-logo.jpg"
              alt="TVP Esports Logo"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                borderRadius: '50%',
                filter: 'contrast(1.18) saturate(1.25)',
              }}
            />
            <div className="boot-core-scan" />
          </div>
        </div>

        {/* Title & Organization Branding */}
        <div className="boot-titles-block">
          <div className="boot-sub-title">COMMUNITY TOURNAMENT PLATFORM</div>
          <h1 className="boot-main-title">
            TRUNG TÂM ĐIỀU HÀNH TRỌNG TÀI ESPORTS
          </h1>
          <p className="boot-desc">
            Khởi động không gian điều phối phòng đấu trực tiếp, đối soát ảnh bằng chứng OCR và phân xử tranh chấp L1
          </p>
        </div>

        <div className="boot-hud-card">
          {/* Terminal Header */}
          <div className="boot-hud-header">
            <div className="boot-title-group">
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  border: '1px solid rgba(239, 68, 68, 0.6)',
                  boxShadow: '0 0 12px rgba(239, 68, 68, 0.35)',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/images/tvp-logo.jpg"
                  alt="TVP Logo"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>
              <div>
                <div className="boot-system-name font-mono">
                  OPERATOR MISSION CONTROL HUD <span className="boot-version-chip">v2.5</span>
                </div>
                <div className="boot-system-sub font-mono">
                  COMMUNITY ESPORTS OS • ROOM COORDINATION & DISPUTE ADJUDICATION
                </div>
              </div>
            </div>
            <button
              type="button"
              className="boot-skip-btn font-mono"
              onClick={triggerExit}
              title="Bấm để vào ngay bàn điều hành (Esc / Space)"
            >
              BỎ QUA [ESC] ➔
            </button>
          </div>

          {/* Live Diagnostics Log Stream */}
          <div className="boot-log-container font-mono">
            <div className="boot-log-watermark">MISSION_CONTROL_READY</div>
            {DIAGNOSTIC_STEPS.slice(0, currentStepIdx + 1).map((step, idx) => (
              <div
                key={idx}
                className={`boot-log-line ${idx === currentStepIdx ? 'line-current' : 'line-past'}`}
              >
                <span className="log-time">{step.time}</span>
                <span className="log-category">[{step.category}]</span>
                <span className="log-msg">{step.message}</span>
                <span className={`log-status status-${step.status.toLowerCase()}`}>
                  {step.status}
                </span>
              </div>
            ))}
            {currentStepIdx < DIAGNOSTIC_STEPS.length - 1 && (
              <div className="boot-log-cursor-line">
                <span className="log-cursor">_</span>
              </div>
            )}
          </div>

          {/* Footer Progress & Verification Grid */}
          <div className="boot-footer">
            <div className="boot-progress-header font-mono">
              <span>KHỞI ĐỘNG HỆ THỐNG TRỌNG TÀI & PHÂN XỬ</span>
              <span className="text-cyan font-bold">{progress}%</span>
            </div>
            <div className="boot-progress-bar">
              <div
                className="boot-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="boot-nodes-grid font-mono">
              <div className="boot-node-item active">
                <span className="node-dot" />
                <span>WS :3001 SYNCD</span>
              </div>
              <div className="boot-node-item active">
                <span className="node-dot" />
                <span>ATTENTION QUEUE (2)</span>
              </div>
              <div className="boot-node-item active">
                <span className="node-dot" />
                <span>REPUTATION 99.4%</span>
              </div>
              <div className="boot-node-item active">
                <span className="node-dot" />
                <span>MAKER-CHECKER L1</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
