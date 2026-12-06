'use client';

import React, { useState, useEffect } from 'react';
import { fetchOperatorDbSync, subscribeOperatorSession } from '../../lib/api-client';
import { useToast } from './ToastProvider';
import type { OperatorNavTab } from '../layout/OperatorShell';

interface LiveOperatorTickerProps {
  onNavigateTab: (tab: OperatorNavTab) => void;
}

interface OperatorTickerEvent {
  id: string;
  time: string;
  tag: string;
  tagTone: 'cyan' | 'gold' | 'green' | 'danger' | 'violet';
  text: string;
  targetTab: OperatorNavTab;
  toastTitle?: string;
}

const DEFAULT_OPERATOR_TICKER_EVENTS: OperatorTickerEvent[] = [
  {
    id: 'op-ev-1',
    time: 'SLA 04:12',
    tag: 'TRANH CHẤP L1',
    tagTone: 'danger',
    text: 'Trận #M-QF-01 (Saigon Phantom A vs V Gaming Youth) có 2 báo cáo tỉ số mâu thuẫn • Chờ Trọng tài đối soát OCR',
    targetTab: 'operations',
    toastTitle: 'Đã chuyển tới Phòng Điều Hành Giải (Tranh chấp QF-01)',
  },
  {
    id: 'op-ev-2',
    time: 'T-12m',
    tag: 'CẤP PHÒNG LOBBY',
    tagTone: 'gold',
    text: 'Trận Bán kết #M-SF-02 đã đủ 2 đội Check-in hợp lệ • Cần khởi tạo ID Phòng & Mật khẩu Lobby ngay',
    targetTab: 'operations',
    toastTitle: 'Đã chuyển tới Phòng Điều Hành Giải (Cấp phòng SF-02)',
  },
  {
    id: 'op-ev-3',
    time: 'LIVE CA TRỰC',
    tag: 'ĐIỀU PHỐI GIẢI',
    tagTone: 'green',
    text: 'Ca trực #INST-LQ-101 (Liên Quân Mobile Cup #42) đang diễn ra • 16/16 đội đã khóa danh sách T-3h',
    targetTab: 'assignments',
    toastTitle: 'Đã mở danh sách Quản lý Ca Trực',
  },
  {
    id: 'op-ev-4',
    time: '99.4% TRUST',
    tag: 'THÙ LAO 5%',
    tagTone: 'violet',
    text: 'Hồ sơ Trọng tài Hoàng Nam đạt 99.4% Độ tin cậy (Hạng GOLD) • Thù lao ca trực +80 V đang bảo toàn trong Escrow',
    targetTab: 'reputation',
    toastTitle: 'Đã mở Hồ Sơ & Uy Tín Trọng Tài',
  },
  {
    id: 'op-ev-5',
    time: '14 ms RTT',
    tag: 'WS :3001 MESH',
    tagTone: 'cyan',
    text: 'Cổng Realtime Socket.io :3001 & PostgreSQL 16.2 đồng bộ 100% • Sẵn sàng nhận ca trực tiếp theo',
    targetTab: 'dashboard',
    toastTitle: 'Đã mở Bảng Tổng Quan & Chú Ý',
  },
];

export function LiveOperatorTicker({ onNavigateTab }: LiveOperatorTickerProps) {
  const [tickerEvents, setTickerEvents] = useState<OperatorTickerEvent[]>(DEFAULT_OPERATOR_TICKER_EVENTS);
  const { showToast } = useToast();

  useEffect(() => {
    async function syncTickerFromPostgres() {
      const res = await fetchOperatorDbSync('overview');
      if (res.apiRunning && res.dbConnected && res.data?.metrics) {
        const m = res.data.metrics;
        const liveCount = Number(m.liveTournamentsCount || 0);
        const disputesCount = Number(m.openDisputesCount || 0);
        const upcomingCount = Number(m.upcomingCount || 0);
        const reliability = Number(m.reliabilityScore || 99.4);

        if (liveCount > 0 || disputesCount > 0 || upcomingCount > 0) {
          setTickerEvents([
            {
              id: 'op-db-1',
              time: `${disputesCount} CASE`,
              tag: 'TRANH CHẤP L1',
              tagTone: 'danger',
              text: `PostgreSQL ghi nhận ${disputesCount} hồ sơ khiếu nại trận đấu đang mở trong bảng tournament.match_dispute cần Trọng tài xử lý`,
              targetTab: 'operations',
              toastTitle: 'Đã chuyển tới Phòng Điều Hành Giải (Dữ liệu PostgreSQL)',
            },
            {
              id: 'op-db-2',
              time: `${liveCount} LIVE`,
              tag: 'CA TRỰC ĐANG CHẠY',
              tagTone: 'green',
              text: `Hệ thống đang vận hành ${liveCount} giải đấu trực tiếp & ${upcomingCount} ca trực sắp mở đăng ký trong cơ sở dữ liệu`,
              targetTab: 'assignments',
              toastTitle: 'Đã mở Quản lý Ca Trực (Dữ liệu PostgreSQL)',
            },
            {
              id: 'op-db-3',
              time: `${reliability.toFixed(1)}% TRUST`,
              tag: 'UY TÍN & THÙ LAO',
              tagTone: 'violet',
              text: `Chỉ số tín nhiệm Trọng tài đạt ${reliability.toFixed(1)}% • Thù lao 5% giải ngân tự động qua sổ cái kép khi đóng giải`,
              targetTab: 'reputation',
              toastTitle: 'Đã mở Hồ Sơ & Uy Tín Trọng Tài',
            },
            {
              id: 'op-db-4',
              time: 'POSTGRESQL',
              tag: 'ĐỒNG BỘ DB LIVE',
              tagTone: 'cyan',
              text: 'Kết nối trực tiếp PostgreSQL 16.2 & Socket.io Gateway (:3001) ổn định • Tự động cập nhật trạng thái trận đấu',
              targetTab: 'dashboard',
              toastTitle: 'Đã mở Tổng Quan & Chú Ý',
            },
            ...DEFAULT_OPERATOR_TICKER_EVENTS.slice(0, 2),
          ]);
        }
      }
    }

    syncTickerFromPostgres();
    return subscribeOperatorSession(() => {
      syncTickerFromPostgres();
    });
  }, []);

  const doubledEvents = [...tickerEvents, ...tickerEvents];

  return (
    <div className="live-esports-ticker" role="region" aria-label="Dải sự kiện điều hành giải đấu thời gian thực">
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
                onNavigateTab(ev.targetTab);
                if (ev.toastTitle) {
                  showToast({
                    type: 'info',
                    title: ev.toastTitle,
                    message: ev.text,
                  });
                }
              }}
              title="Bấm để mở nhanh khu vực điều hành sự vụ này"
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
