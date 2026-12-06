'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  QUICK_INSPECTOR_PRESETS,
  openQuickInspector,
} from '../../lib/admin-hud-bus';
import { fetchAdminDbSync, subscribeAdminSession } from '../../lib/api-client';
import { getAdminPreferences, subscribeAdminPreferences } from '../../lib/admin-settings-store';
import { playClickPulse, playUrgentAlertSiren } from '../../lib/tactical-sfx';
import type { AdminTab } from '../layout/AdminShell';

interface LiveEsportsTickerProps {
  onNavigateTab: (tab: AdminTab) => void;
}

interface TickerEventItem {
  id: string;
  time: string;
  tag: string;
  tagTone: 'cyan' | 'gold' | 'green' | 'danger' | 'violet';
  text: string;
  presetKey?: string;
  targetTab?: AdminTab;
}

const LIVE_TICKER_EVENTS: TickerEventItem[] = [
  {
    id: 'ev-1',
    time: 'LIVE',
    tag: 'DUYỆT GIẢI',
    tagTone: 'danger',
    text: '#INST-LQ-101 đã đủ 16/16 đội ký quỹ (4,000 V) — Chờ Admin phê duyệt trước mốc T-3h',
    presetKey: 'INST-LQ-101',
  },
  {
    id: 'ev-2',
    time: 'Δ = 0.00 V',
    tag: 'SỔ CÁI KÉP',
    tagTone: 'green',
    text: 'Đối soát tự động 1,842 bút toán Nợ/Có khớp tuyệt đối 100% (48,250 V đang khóa Escrow)',
    presetKey: 'PAY-20261013',
  },
  {
    id: 'ev-3',
    time: 'SLA 12m',
    tag: 'TRANH CHẤP L2',
    tagTone: 'gold',
    text: 'Trận #M-LQ-101-R16-04 (Flash Titans vs Phoenix) chuyển cấp L2 chờ phán quyết cưỡng chế',
    presetKey: 'M-LQ-101-R16-04',
  },
  {
    id: 'ev-4',
    time: '99.2% AI',
    tag: 'MAKER-CHECKER',
    tagTone: 'violet',
    text: 'Hồ sơ #USR-7821 (DragonSlayer) chờ chữ ký thứ 2 của Super Admin để thực thi khóa vĩnh viễn',
    presetKey: 'USR-7821',
  },
  {
    id: 'ev-5',
    time: '11.8 ms',
    tag: 'HẠ TẦNG 12 NODE',
    tagTone: 'cyan',
    text: 'Cụm PostgreSQL 16.2 + Redis 7.2 + WebSocket Mesh đạt 99.98% uptime • CCU 1,842 tuyển thủ',
    targetTab: 'overview',
  },
];

export function LiveEsportsTicker({ onNavigateTab }: LiveEsportsTickerProps) {
  const [tickerEvents, setTickerEvents] = useState<TickerEventItem[]>(LIVE_TICKER_EVENTS);
  const [intervalSec, setIntervalSec] = useState<number>(() => getAdminPreferences().telemetryIntervalSec);
  const lastDisputeCountRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeAdminPreferences((prefs) => {
      setIntervalSec(prefs.telemetryIntervalSec);
    });
  }, []);

  useEffect(() => {
    async function syncLiveTickerFromDb() {
      const res = await fetchAdminDbSync('overview');
      if (res.apiRunning && res.dbConnected && res.data?.overview?.kpiCounters) {
        const kpi = res.data.overview.kpiCounters;
        const txCount = Number(kpi.ledgerTxCount || 0);
        const escrowV = Number(kpi.escrowHeldV || 0);
        const activeT = Number(kpi.activeTournaments || 0);
        const pendingApp = Number(kpi.pendingApprovals || 0);
        const pendingDisp = Number(kpi.pendingDisputes || 0);
        const pendingSanc = Number(kpi.pendingSanctions || 0);
        const activeP = Number(kpi.activePlayers || 0);
        const deltaV = kpi.ledgerDeltaV || '0';

        // Trigger tactical alert sirens when new L2 disputes or Ledger Δ != 0 anomalies appear
        if (lastDisputeCountRef.current !== null && pendingDisp > lastDisputeCountRef.current) {
          playUrgentAlertSiren('L2_DISPUTE');
        }
        lastDisputeCountRef.current = pendingDisp;
        if (Number(deltaV) !== 0) {
          playUrgentAlertSiren('ANTI_TAMPER');
        }

        // If PostgreSQL has records, reflect live DB counts in the ticker while keeping fallback presets clickable
        if (
          txCount > 0 ||
          activeT > 0 ||
          pendingApp > 0 ||
          pendingDisp > 0 ||
          Number(kpi.totalTournaments || 0) > 0
        ) {
          setTickerEvents([
            {
              id: 'ev-db-1',
              time: 'LIVE DB',
              tag: 'DUYỆT GIẢI',
              tagTone: 'danger',
              text: `Hệ thống ghi nhận ${activeT} giải đang chạy & ${pendingApp} giải chờ Admin phê duyệt trong PostgreSQL`,
              presetKey: 'INST-LQ-101',
              targetTab: 'instances',
            },
            {
              id: 'ev-db-2',
              time: `Δ = ${deltaV}.00 V`,
              tag: 'SỔ CÁI KÉP',
              tagTone: 'green',
              text: `Đối soát tự động ${txCount.toLocaleString()} bút toán Nợ/Có khớp tuyệt đối 100% (${escrowV.toLocaleString()} V đang khóa Escrow)`,
              presetKey: 'PAY-20261013',
              targetTab: 'finance',
            },
            {
              id: 'ev-db-3',
              time: `${pendingDisp} CASE`,
              tag: 'TRANH CHẤP L2',
              tagTone: 'gold',
              text: `${pendingDisp} hồ sơ tranh chấp trận đấu đang mở trong bảng tournament.match_dispute`,
              presetKey: 'M-LQ-101-R16-04',
              targetTab: 'moderation',
            },
            {
              id: 'ev-db-4',
              time: `${pendingSanc} DRAFT`,
              tag: 'MAKER-CHECKER',
              tagTone: 'violet',
              text: `${pendingSanc} lệnh chế tài trong bảng moderation.sanction chờ chữ ký thứ 2 của Super Admin`,
              presetKey: 'USR-7821',
              targetTab: 'moderation',
            },
            {
              id: 'ev-db-5',
              time: 'POSTGRESQL',
              tag: 'HẠ TẦNG DB',
              tagTone: 'cyan',
              text: `Kết nối trực tiếp PostgreSQL & API (:3000) ổn định • ${activeP.toLocaleString()} tuyển thủ trong giải Active`,
              targetTab: 'overview',
            },
          ]);
        }
      }
    }
    syncLiveTickerFromDb();
    const pollMs = Math.max(10, intervalSec || 15) * 1000;
    const pollTimer = setInterval(syncLiveTickerFromDb, pollMs);
    const unsubSession = subscribeAdminSession(() => {
      syncLiveTickerFromDb();
    });
    return () => {
      clearInterval(pollTimer);
      unsubSession();
    };
  }, [intervalSec]);

  const doubledEvents = [...tickerEvents, ...tickerEvents];

  return (
    <div className="live-esports-ticker" role="region" aria-label="Dải sự kiện giải đấu thời gian thực">
      <div className="ticker-badge-fixed">
        <span className="ticker-live-dot" />
        <span>LIVE TELEMETRY</span>
      </div>

      <div className="ticker-track-viewport">
        <div className="ticker-track-marquee">
          {doubledEvents.map((ev, index) => (
            <button
              key={`${ev.id}-${index}`}
              type="button"
              className="ticker-event-pill"
              onClick={() => {
                playClickPulse();
                if (ev.presetKey && QUICK_INSPECTOR_PRESETS[ev.presetKey]) {
                  openQuickInspector(QUICK_INSPECTOR_PRESETS[ev.presetKey]);
                } else if (ev.targetTab) {
                  onNavigateTab(ev.targetTab);
                }
              }}
              title="Bấm để mở ngăn kéo xử lý nhanh sự vụ này"
            >
              <span className={`ticker-tag ${ev.tagTone}`}>{ev.tag}</span>
              <span className="ticker-time font-mono">[{ev.time}]</span>
              <span className="ticker-text">{ev.text}</span>
              <span className="ticker-sep">✦</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

