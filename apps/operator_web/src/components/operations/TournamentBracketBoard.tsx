'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { HelpPopover } from '../common/HelpPopover';

export interface BracketMatchItem {
  id: string;
  round: 'R16' | 'QF' | 'SF' | '3RD' | 'FINAL';
  matchName: string;
  teamA: { name: string; tag: string; score: number | string };
  teamB: { name: string; tag: string; score: number | string };
  status: 'READY' | 'PLAYING' | 'PROVISIONAL' | 'DISPUTED' | 'FINAL';
  gameTime?: string;
  disputeTimeLeft?: string;
  lobbyRoomId?: string;
  winner?: string;
}

export interface MatchAdjudicationDecision {
  winnerSide?: 'A' | 'B';
  nextStatus: BracketMatchItem['status'];
}

const BRACKET_PROGRESSION_MAP: Record<
  string,
  {
    nextMatchId: string;
    slot: 'teamA' | 'teamB';
    waitingLabel: string;
    loserMatchId?: string;
    loserSlot?: 'teamA' | 'teamB';
    loserWaitingLabel?: string;
  }
> = {
  'R16-01': { nextMatchId: 'QF-01', slot: 'teamA', waitingLabel: 'Thắng R16-01' },
  'R16-02': { nextMatchId: 'QF-01', slot: 'teamB', waitingLabel: 'Thắng R16-02' },
  'R16-03': { nextMatchId: 'QF-02', slot: 'teamA', waitingLabel: 'Thắng R16-03' },
  'R16-04': { nextMatchId: 'QF-02', slot: 'teamB', waitingLabel: 'Thắng R16-04' },
  'R16-05': { nextMatchId: 'QF-03', slot: 'teamA', waitingLabel: 'Thắng R16-05' },
  'R16-06': { nextMatchId: 'QF-03', slot: 'teamB', waitingLabel: 'Thắng R16-06' },
  'R16-07': { nextMatchId: 'QF-04', slot: 'teamA', waitingLabel: 'Thắng R16-07' },
  'R16-08': { nextMatchId: 'QF-04', slot: 'teamB', waitingLabel: 'Thắng R16-08' },
  'QF-01': { nextMatchId: 'SF-01', slot: 'teamA', waitingLabel: 'Chờ phán quyết QF-01' },
  'QF-02': { nextMatchId: 'SF-01', slot: 'teamB', waitingLabel: 'Thắng QF-02' },
  'QF-03': { nextMatchId: 'SF-02', slot: 'teamA', waitingLabel: 'Thắng QF-03' },
  'QF-04': { nextMatchId: 'SF-02', slot: 'teamB', waitingLabel: 'Thắng QF-04' },
  'SF-01': {
    nextMatchId: 'GF',
    slot: 'teamA',
    waitingLabel: 'Thắng SF-01',
    loserMatchId: '3RD',
    loserSlot: 'teamA',
    loserWaitingLabel: 'Thua SF-01',
  },
  'SF-02': {
    nextMatchId: 'GF',
    slot: 'teamB',
    waitingLabel: 'Thắng SF-02',
    loserMatchId: '3RD',
    loserSlot: 'teamB',
    loserWaitingLabel: 'Thua SF-02',
  },
};

export function adjudicateAndCascadeMatches(
  prevMatches: BracketMatchItem[],
  matchId: string,
  decision: MatchAdjudicationDecision
): BracketMatchItem[] {
  const target = prevMatches.find((m) => m.id === matchId);
  if (!target) return prevMatches;

  const isWinDecision =
    (decision.nextStatus === 'FINAL' || decision.nextStatus === 'PROVISIONAL') &&
    (decision.winnerSide === 'A' || decision.winnerSide === 'B');

  const winningTeam =
    decision.winnerSide === 'A'
      ? target.teamA
      : decision.winnerSide === 'B'
        ? target.teamB
        : null;
  const losingTeam =
    decision.winnerSide === 'A'
      ? target.teamB
      : decision.winnerSide === 'B'
        ? target.teamA
        : null;

  const prog = BRACKET_PROGRESSION_MAP[matchId];

  return prevMatches.map((m) => {
    if (m.id === matchId) {
      if (isWinDecision && winningTeam) {
        return {
          ...m,
          status: decision.nextStatus,
          winner: winningTeam.name,
          teamA: {
            ...m.teamA,
            score: decision.winnerSide === 'A' ? '🏆 WIN' : '💀 LOSS',
          },
          teamB: {
            ...m.teamB,
            score: decision.winnerSide === 'B' ? '🏆 WIN' : '💀 LOSS',
          },
        };
      }

      const nextScoreLabel =
        decision.nextStatus === 'PLAYING'
          ? '⚔️ LIVE'
          : decision.nextStatus === 'DISPUTED'
            ? '⚡ L1'
            : '🛡️ READY';

      return {
        ...m,
        status: decision.nextStatus,
        winner: undefined,
        teamA: {
          ...m.teamA,
          score: m.teamA.tag === 'TBD' ? '⏳ CHỜ' : nextScoreLabel,
        },
        teamB: {
          ...m.teamB,
          score: m.teamB.tag === 'TBD' ? '⏳ CHỜ' : nextScoreLabel,
        },
      };
    }

    // Tự động đẩy Đội Thắng vào đúng Ô Tuyển Thủ của vòng tiếp theo (hoặc trả về TBD nếu mở lại trận)
    if (prog && m.id === prog.nextMatchId) {
      if (isWinDecision && winningTeam && winningTeam.tag !== 'TBD') {
        const updatedSlot = {
          name: winningTeam.name,
          tag: winningTeam.tag,
          score: m.status === 'PLAYING' ? '⚔️ LIVE' : '🛡️ READY',
        };
        return {
          ...m,
          status: m.status === 'FINAL' ? 'READY' : m.status,
          winner: m.status === 'FINAL' ? undefined : m.winner,
          [prog.slot]: updatedSlot,
        };
      } else if (!isWinDecision) {
        return {
          ...m,
          status: 'READY',
          winner: undefined,
          [prog.slot]: {
            name: prog.waitingLabel,
            tag: 'TBD',
            score: '⏳ CHỜ',
          },
        };
      }
    }

    // Tự động đẩy Đội Thua Bán Kết (SF-01, SF-02) xuống đúng Ô Tranh Top 3 (#3RD)
    if (prog && prog.loserMatchId && prog.loserSlot && m.id === prog.loserMatchId) {
      if (isWinDecision && losingTeam && losingTeam.tag !== 'TBD') {
        return {
          ...m,
          status: m.status === 'FINAL' ? 'READY' : m.status,
          winner: m.status === 'FINAL' ? undefined : m.winner,
          [prog.loserSlot]: {
            name: losingTeam.name,
            tag: losingTeam.tag,
            score: m.status === 'PLAYING' ? '⚔️ LIVE' : '🛡️ READY',
          },
        };
      } else if (!isWinDecision && prog.loserWaitingLabel) {
        return {
          ...m,
          status: 'READY',
          winner: undefined,
          [prog.loserSlot]: {
            name: prog.loserWaitingLabel,
            tag: 'TBD',
            score: '⏳ CHỜ',
          },
        };
      }
    }

    return m;
  });
}

interface TournamentBracketBoardProps {
  matches: BracketMatchItem[];
  selectedMatchId?: string | null;
  onSelectMatch: (match: BracketMatchItem) => void;
  onAdjudicateMatch?: (matchId: string, decision: MatchAdjudicationDecision) => void;
  onManageLobby?: (match: BracketMatchItem) => void;
  onOpenThread?: (match: BracketMatchItem) => void;
  onOpenDispute?: (match: BracketMatchItem) => void;
  onInspectMatch?: (match: BracketMatchItem) => void;
  compact?: boolean;
}

type BracketLayoutMode = 'BUTTERFLY_ARENA' | 'FRAMELESS_TREE';
type BracketScope = 'ALL_16' | 'FINALS_8';

interface SingleMatchBattleTelemetry {
  format: string;
  mapName: string;
  checkinStatus: string;
  captainA: string;
  captainB: string;
  seedA: string;
  seedB: string;
  killsA: number;
  killsB: number;
  goldA: string;
  goldB: string;
  towersA: number;
  towersB: number;
  dragonsA: number;
  dragonsB: number;
  caesarsA: number;
  caesarsB: number;
  duration: string;
  mvpPlayer: string;
  mvpKda: string;
  firstBloodTag: string;
  auditSummary: string;
  slaLabel: string;
}

function getEnrichedMatchMeta(match: BracketMatchItem): SingleMatchBattleTelemetry {
  const isFinal = match.status === 'FINAL';
  const isDisputed = match.status === 'DISPUTED';
  const isLive = match.status === 'PLAYING';
  const format = '1 VÁN QUYẾT ĐỊNH • KNOCKOUT';

  const seedMap: Record<string, [string, string]> = {
    'R16-01': ['#1', '#16'],
    'R16-02': ['#8', '#9'],
    'R16-03': ['#4', '#13'],
    'R16-04': ['#5', '#12'],
    'R16-05': ['#2', '#15'],
    'R16-06': ['#7', '#10'],
    'R16-07': ['#3', '#14'],
    'R16-08': ['#6', '#11'],
    'QF-01': ['#1', '#8'],
    'QF-02': ['#4', '#5'],
    'QF-03': ['#2', '#7'],
    'QF-04': ['#3', '#6'],
    'SF-01': ['Thắng QF-01', 'Thắng QF-02'],
    'SF-02': ['Thắng QF-03', 'Thắng QF-04'],
    '3RD': ['Thua Bán kết A', 'Thua Bán kết B'],
    'GF': ['Vô địch Nhánh A', 'Vô địch Nhánh B'],
  };

  const [seedA, seedB] = seedMap[match.id] || ['#A', '#B'];

  const presetStats: Record<
    string,
    {
      killsA: number;
      killsB: number;
      goldA: string;
      goldB: string;
      towersA: number;
      towersB: number;
      dragonsA: number;
      dragonsB: number;
      caesarsA: number;
      caesarsB: number;
      duration: string;
      mvpSuffix: string;
      mvpKda: string;
    }
  > = {
    'R16-01': {
      killsA: 18,
      killsB: 5,
      goldA: '62.4k',
      goldB: '45.1k',
      towersA: 9,
      towersB: 1,
      dragonsA: 3,
      dragonsB: 0,
      caesarsA: 2,
      caesarsB: 0,
      duration: '13:42',
      mvpSuffix: 'VinhJungle',
      mvpKda: '9 / 0 / 7 (12.8 MVP)',
    },
    'R16-02': {
      killsA: 21,
      killsB: 14,
      goldA: '71.8k',
      goldB: '63.2k',
      towersA: 9,
      towersB: 5,
      dragonsA: 3,
      dragonsB: 2,
      caesarsA: 2,
      caesarsB: 1,
      duration: '18:15',
      mvpSuffix: 'NamMid',
      mvpKda: '10 / 2 / 9 (11.6 MVP)',
    },
    'R16-03': {
      killsA: 19,
      killsB: 7,
      goldA: '64.2k',
      goldB: '48.9k',
      towersA: 9,
      towersB: 2,
      dragonsA: 3,
      dragonsB: 1,
      caesarsA: 2,
      caesarsB: 0,
      duration: '14:52',
      mvpSuffix: 'DatAbyss',
      mvpKda: '11 / 1 / 6 (12.4 MVP)',
    },
    'R16-04': {
      killsA: 16,
      killsB: 11,
      goldA: '68.0k',
      goldB: '59.4k',
      towersA: 9,
      towersB: 4,
      dragonsA: 2,
      dragonsB: 2,
      caesarsA: 2,
      caesarsB: 0,
      duration: '16:38',
      mvpSuffix: 'BaoADC',
      mvpKda: '8 / 2 / 7 (10.9 MVP)',
    },
    'R16-05': {
      killsA: 22,
      killsB: 6,
      goldA: '60.5k',
      goldB: '43.0k',
      towersA: 9,
      towersB: 1,
      dragonsA: 3,
      dragonsB: 0,
      caesarsA: 1,
      caesarsB: 0,
      duration: '12:55',
      mvpSuffix: 'Kuga',
      mvpKda: '12 / 1 / 8 (13.1 MVP)',
    },
    'R16-06': {
      killsA: 17,
      killsB: 12,
      goldA: '66.9k',
      goldB: '60.1k',
      towersA: 9,
      towersB: 5,
      dragonsA: 3,
      dragonsB: 1,
      caesarsA: 2,
      caesarsB: 1,
      duration: '17:20',
      mvpSuffix: 'MarisJr',
      mvpKda: '7 / 1 / 9 (11.2 MVP)',
    },
    'R16-07': {
      killsA: 20,
      killsB: 8,
      goldA: '63.7k',
      goldB: '49.8k',
      towersA: 9,
      towersB: 2,
      dragonsA: 3,
      dragonsB: 1,
      caesarsA: 2,
      caesarsB: 0,
      duration: '15:08',
      mvpSuffix: 'AraNeo',
      mvpKda: '9 / 1 / 8 (11.9 MVP)',
    },
    'R16-08': {
      killsA: 15,
      killsB: 10,
      goldA: '65.1k',
      goldB: '57.3k',
      towersA: 9,
      towersB: 4,
      dragonsA: 2,
      dragonsB: 1,
      caesarsA: 2,
      caesarsB: 0,
      duration: '16:12',
      mvpSuffix: 'HeavyKing',
      mvpKda: '8 / 2 / 6 (10.7 MVP)',
    },
    'QF-01': {
      killsA: 16,
      killsB: 15,
      goldA: '74.5k',
      goldB: '73.8k',
      towersA: 7,
      towersB: 7,
      dragonsA: 2,
      dragonsB: 2,
      caesarsA: 1,
      caesarsB: 1,
      duration: '21:14',
      mvpSuffix: 'Đang đối soát OCR L1',
      mvpKda: 'Khai lệch kết quả 2 bên',
    },
    'QF-02': {
      killsA: 19,
      killsB: 8,
      goldA: '66.4k',
      goldB: '51.2k',
      towersA: 9,
      towersB: 3,
      dragonsA: 3,
      dragonsB: 1,
      caesarsA: 2,
      caesarsB: 0,
      duration: '15:26',
      mvpSuffix: 'DatAbyss',
      mvpKda: '10 / 1 / 7 (12.2 MVP)',
    },
    'QF-03': {
      killsA: 12,
      killsB: 11,
      goldA: '54.2k',
      goldB: '52.9k',
      towersA: 5,
      towersB: 4,
      dragonsA: 2,
      dragonsB: 1,
      caesarsA: 1,
      caesarsB: 0,
      duration: '16:40 (LIVE)',
      mvpSuffix: 'Đang giao tranh',
      mvpKda: 'Trận đấu đang diễn ra',
    },
  };

  const p = presetStats[match.id];

  const killsA = p ? p.killsA : isFinal ? 18 : isLive ? 12 : isDisputed ? 16 : 0;
  const killsB = p ? p.killsB : isFinal ? 7 : isLive ? 11 : isDisputed ? 15 : 0;
  const goldA = p ? p.goldA : isFinal ? '64.2k' : isLive ? '54.2k' : '0.0k';
  const goldB = p ? p.goldB : isFinal ? '48.9k' : isLive ? '52.9k' : '0.0k';
  const towersA = p ? p.towersA : isFinal ? 9 : isLive ? 5 : 0;
  const towersB = p ? p.towersB : isFinal ? 2 : isLive ? 4 : 0;
  const dragonsA = p ? p.dragonsA : isFinal ? 3 : isLive ? 2 : 0;
  const dragonsB = p ? p.dragonsB : isFinal ? 1 : isLive ? 1 : 0;
  const caesarsA = p ? p.caesarsA : isFinal ? 2 : isLive ? 1 : 0;
  const caesarsB = p ? p.caesarsB : isFinal ? 0 : isLive ? 0 : 0;
  const duration = p ? p.duration : isFinal ? '14:52' : isLive ? match.gameTime || '16:40' : '--:--';

  const winnerTag =
    isFinal && match.winner && (match.winner === match.teamB.name || match.winner === match.teamB.tag)
      ? match.teamB.tag
      : match.teamA.tag;

  const mvpPlayer =
    isFinal || isDisputed || isLive
      ? p && (isDisputed || isLive)
        ? p.mvpSuffix
        : `${winnerTag}.${p?.mvpSuffix || 'Captain'}`
      : 'Chờ khai cuộc';

  const mvpKda = p ? p.mvpKda : isFinal ? '11 / 1 / 6 (12.4 MVP)' : 'Chưa ghi nhận';

  return {
    format,
    mapName: 'Đấu Trường Danh Vọng 5v5 • Cấm Chọn Quốc Tế',
    checkinStatus:
      match.teamA.tag === 'TBD' || match.teamB.tag === 'TBD'
        ? 'Chờ xác định đội'
        : '10/10 Tuyển thủ (Ready)',
    captainA: `${match.teamA.tag}.Captain`,
    captainB: `${match.teamB.tag}.Captain`,
    seedA,
    seedB,
    killsA,
    killsB,
    goldA,
    goldB,
    towersA,
    towersB,
    dragonsA,
    dragonsB,
    caesarsA,
    caesarsB,
    duration,
    mvpPlayer,
    mvpKda,
    firstBloodTag: match.teamA.tag === 'TBD' ? 'TBD' : match.teamA.tag,
    auditSummary: isDisputed
      ? 'Hai đội gửi ảnh chụp màn hình kết quả trận đấu mâu thuẫn • Cần Trọng tài L1 đối soát OCR và khóa biên bản.'
      : isLive
        ? `Phòng đấu ${match.lobbyRoomId || 'LIVE'} đang giao tranh trực tiếp (1 ván phân thắng bại) • Đồng bộ WebSocket :3001.`
        : isFinal
          ? `Trận đấu 1 ván quyết định đã kết thúc • Đội chiến thắng (${match.winner || match.teamA.name}) giành quyền đi tiếp.`
          : 'Thể thức 1 trận duy nhất phân thắng bại (BO1 Knockout) • Trọng tài có thể cấp mã phòng Lobby ngay.',
    slaLabel: isDisputed
      ? `SLA Phán quyết: ${match.disputeTimeLeft || '09:42'}`
      : isLive
        ? `Đang đấu: ${duration}`
        : isFinal
          ? 'Đã khóa sổ cái'
          : 'Khóa Roster T-3h',
  };
}

interface HoveredNodePopoverState {
  match: BracketMatchItem;
  top: number;
  left: number;
  arrowLeftOffset: number;
  placement: 'bottom' | 'top';
}

const ARENA_BRACKET_CSS = `
  .esports-arena-bracket-canvas {
    display: flex;
    flex-direction: column;
    gap: 14px;
    background: transparent;
    border: none;
    border-radius: 0;
    padding: 0;
    box-shadow: none;
    position: relative;
    overflow: visible;
  }

  .esports-arena-bracket-canvas::before {
    display: none;
  }

  /* Top Command & Layout Switcher Bar */
  .arena-bracket-toolbar {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding-bottom: 14px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
  }

  .arena-toolbar-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }

  .arena-layout-switcher {
    display: inline-flex;
    align-items: center;
    background: rgba(4, 8, 18, 0.92);
    border: 1px solid rgba(0, 242, 254, 0.35);
    border-radius: 10px;
    padding: 3px;
    gap: 4px;
    box-shadow: 0 0 18px rgba(0, 242, 254, 0.12);
  }

  .layout-mode-btn {
    padding: 6px 13px;
    border-radius: 7px;
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 11.5px;
    font-weight: 800;
    cursor: pointer;
    transition: all 0.18s ease;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .layout-mode-btn:hover {
    color: #f8fafc;
  }

  .layout-mode-btn.active {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.25), rgba(59, 130, 246, 0.24));
    color: #00f2fe;
    box-shadow: inset 0 0 0 1px rgba(0, 242, 254, 0.5);
  }

  .arena-scope-pills {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .v-scope-btn {
    padding: 6px 11px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.2);
    background: rgba(12, 19, 36, 0.78);
    color: #94a3b8;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.18s ease;
    white-space: nowrap;
  }

  .v-scope-btn:hover {
    color: #f8fafc;
    border-color: rgba(0, 242, 254, 0.45);
  }

  .v-scope-btn.active {
    background: rgba(246, 196, 83, 0.16);
    color: #f6c453;
    border-color: rgba(246, 196, 83, 0.55);
  }

  .arena-toolbar-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .v-step-guide-pills {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(0, 242, 254, 0.08);
    border: 1px solid rgba(0, 242, 254, 0.25);
    font-size: 10.5px;
    font-weight: 700;
    color: #cbd5e1;
    white-space: nowrap;
  }

  .v-step-guide-pills strong {
    color: #00f2fe;
  }

  /* ==========================================================================
     STAGE 1: SINGLE-LAYER FRAMELESS GAMER MATCH STRIP (ZERO NESTED BOXES)
     ========================================================================== */
  .v-bracket-node {
    position: relative;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    background: linear-gradient(165deg, rgba(11, 18, 36, 0.94) 0%, rgba(5, 9, 20, 0.98) 100%);
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: 8px;
    padding: 0;
    cursor: pointer;
    transition:
      transform 0.18s cubic-bezier(0.16, 1, 0.3, 1),
      border-color 0.18s ease,
      box-shadow 0.18s ease;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0;
    user-select: none;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42);
    overflow: hidden;
    z-index: 2;
  }

  .butterfly-arena-grid .v-bracket-node {
    height: 112px;
  }

  .v-bracket-node:hover {
    transform: translateY(-2px);
    border-color: #00f2fe;
    box-shadow:
      0 14px 30px rgba(0, 0, 0, 0.8),
      0 0 18px rgba(0, 242, 254, 0.3);
    z-index: 15;
  }

  .v-bracket-node.is-selected {
    border-color: #00f2fe;
    box-shadow:
      0 0 0 1.5px rgba(0, 242, 254, 0.5),
      0 12px 28px rgba(0, 242, 254, 0.22);
    background: linear-gradient(165deg, rgba(14, 34, 62, 0.96) 0%, rgba(8, 18, 36, 0.99) 100%);
  }

  .v-bracket-node.status-playing {
    border-left: 3px solid #00f2fe;
    box-shadow: 0 0 18px rgba(0, 242, 254, 0.16);
  }

  .v-bracket-node.status-disputed {
    border-color: rgba(239, 68, 68, 0.65);
    border-left: 3px solid #ef4444;
    box-shadow: 0 0 18px rgba(239, 68, 68, 0.2);
  }

  .v-bracket-node.status-final {
    border-left: 3px solid #f6c453;
  }

  .v-bracket-node.is-grand-final {
    border: 1.5px solid rgba(246, 196, 83, 0.88);
    background:
      radial-gradient(circle at 50% 0%, rgba(246, 196, 83, 0.22), transparent 70%),
      linear-gradient(165deg, rgba(24, 28, 48, 0.98) 0%, rgba(9, 13, 26, 0.99) 100%);
    box-shadow:
      0 14px 36px rgba(0, 0, 0, 0.75),
      0 0 28px rgba(246, 196, 83, 0.26);
    padding: 0;
  }

  .v-bracket-node.is-third-place {
    border: 1px solid rgba(245, 158, 11, 0.52);
    background:
      radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.12), transparent 70%),
      linear-gradient(165deg, rgba(18, 22, 38, 0.95) 0%, rgba(7, 11, 22, 0.98) 100%);
  }

  .v-node-top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 2.5px 7px;
    background: rgba(255, 255, 255, 0.025);
    border-bottom: 1px solid rgba(148, 163, 184, 0.08);
    white-space: nowrap;
  }

  .v-node-id-group {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .v-node-code {
    font-family: var(--font-mono);
    font-size: 8.5px;
    font-weight: 900;
    color: #94a3b8;
    letter-spacing: 0.04em;
    flex-shrink: 0;
  }

  .v-node-code.gold {
    color: #f6c453;
  }

  .v-node-code.bronze {
    color: #fbbf24;
  }

  .v-node-status-chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 8px;
    font-weight: 800;
    padding: 1px 4.5px;
    border-radius: 999px;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .v-node-status-chip.live {
    color: #00f2fe;
    background: rgba(0, 242, 254, 0.15);
    border: 1px solid rgba(0, 242, 254, 0.45);
  }

  .v-node-status-chip.disputed {
    color: #fca5a5;
    background: rgba(239, 68, 68, 0.22);
    border: 1px solid rgba(239, 68, 68, 0.55);
  }

  .v-node-status-chip.provisional {
    color: #d8b4fe;
    background: rgba(168, 85, 247, 0.18);
    border: 1px solid rgba(168, 85, 247, 0.45);
  }

  .v-node-status-chip.final {
    color: #fde68a;
    background: transparent;
    border: none;
  }

  .v-node-status-chip.ready {
    color: #64748b;
    background: transparent;
    border: none;
  }

  /* NO INNER BOX BORDER! Single-layer clean rows */
  .v-node-teams-box {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    background: transparent;
    border: none;
    border-radius: 0;
    overflow: hidden;
  }

  .v-node-team-row {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 4px 8px;
    gap: 2.5px;
    min-width: 0;
  }

  .v-node-team-row + .v-node-team-row {
    border-top: 1px solid rgba(148, 163, 184, 0.1);
  }

  .v-node-team-row.is-winner {
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.16), rgba(16, 185, 129, 0.07), transparent);
  }

  .v-node-team-row.is-eliminated {
    opacity: 0.58;
  }

  .v-team-left {
    display: flex;
    align-items: center;
    gap: 4.5px;
    min-width: 0;
    flex: 1;
  }

  .v-team-tag {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 900;
    padding: 0;
    border-radius: 0;
    background: transparent;
    color: #00f2fe;
    border: none;
    letter-spacing: 0.04em;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .v-team-tag.tbd {
    background: transparent;
    color: #64748b;
    border: none;
  }

  .v-team-name {
    font-size: 11px;
    font-weight: 700;
    color: #f1f5f9;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Gamer WIN / LOSS Stamps */
  .gamer-stamp-pill {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 1px 4.5px;
    border-radius: 3.5px;
    flex-shrink: 0;
    white-space: nowrap;
    text-transform: uppercase;
    clip-path: polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%);
  }

  .gamer-stamp-pill.win {
    background: linear-gradient(135deg, #f6c453 0%, #f59e0b 55%, #10b981 100%);
    color: #040812;
    box-shadow: 0 0 8px rgba(246, 196, 83, 0.35);
  }

  .gamer-stamp-pill.loss {
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.22), rgba(30, 41, 59, 0.85));
    color: #f87171;
    border: 1px solid rgba(239, 68, 68, 0.4);
  }

  .gamer-stamp-pill.live {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.24), rgba(59, 130, 246, 0.28));
    color: #00f2fe;
    border: 1px solid rgba(0, 242, 254, 0.55);
  }

  .gamer-stamp-pill.dispute {
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.28), rgba(245, 158, 11, 0.24));
    color: #fde047;
    border: 1px solid rgba(245, 158, 11, 0.55);
  }

  .gamer-stamp-pill.ready {
    background: rgba(16, 185, 129, 0.14);
    color: #34d399;
    border: 1px solid rgba(16, 185, 129, 0.35);
  }

  .gamer-stamp-pill.wait {
    background: rgba(148, 163, 184, 0.12);
    color: #64748b;
    border: 1px solid rgba(148, 163, 184, 0.22);
  }

  /* ==========================================================================
     THAO TÁC TRỌNG TÀI OPERATOR: PHÂN ĐỊNH NHANH WIN / LOSS TRÊN Ô ĐỘI & TRONG MODAL
     - Khi di chuột vào Ô Đội (đã có đủ 2 đội thi đấu), hiển thị nút bấm "✓ CHỐT WIN"
       (hoặc "↺ MỞ LẠI" ở đội đã thắng) ngay góc phải Hàng 1 để Trọng tài chấm 1-click!
     ========================================================================== */
  .ops-stamp-action-slot {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    flex-shrink: 0;
  }

  .ops-quick-judge-btn {
    display: none;
    align-items: center;
    gap: 2px;
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 1.5px 5.5px;
    border-radius: 3.5px;
    cursor: pointer;
    white-space: nowrap;
    text-transform: uppercase;
    transition: transform 0.12s ease, box-shadow 0.12s ease, filter 0.12s ease;
    clip-path: polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%);
  }

  .ops-quick-judge-btn.judge-win {
    background: linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #10b981 100%);
    color: #040812;
    border: 1px solid #fef08a;
    box-shadow: 0 0 10px rgba(246, 196, 83, 0.65);
  }

  .ops-quick-judge-btn.judge-reset {
    background: rgba(15, 23, 42, 0.96);
    color: #7dd3fc;
    border: 1px solid rgba(0, 242, 254, 0.65);
    box-shadow: 0 0 8px rgba(0, 242, 254, 0.35);
  }

  .ops-quick-judge-btn:hover {
    transform: scale(1.05);
    filter: brightness(1.12);
  }

  .single-team-slot-box:hover .ops-stamp-action-slot.can-judge .gamer-stamp-pill,
  .v-team-row:hover .ops-stamp-action-slot.can-judge .gamer-stamp-pill {
    display: none;
  }

  .single-team-slot-box:hover .ops-stamp-action-slot.can-judge .ops-quick-judge-btn,
  .v-team-row:hover .ops-stamp-action-slot.can-judge .ops-quick-judge-btn {
    display: inline-flex;
  }

  /* Bàn Phán Quyết Trọng Tài L1 trong Modal Chi Tiết (Bước 3) — Khử khung hộp bao ngoài, phân tách bằng đường kẻ mảnh */
  .arena-referee-command-deck {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 0 4px;
    border-radius: 0;
    background: transparent;
    border: none;
    border-top: 1px solid rgba(148, 163, 184, 0.22);
    box-shadow: none;
  }

  .referee-deck-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .referee-deck-title {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    color: #fde047;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .referee-deck-status-pills {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .ref-status-btn {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 800;
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.28);
    background: rgba(15, 23, 42, 0.65);
    color: #cbd5e1;
    cursor: pointer;
    transition: all 0.15s ease;
    clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
  }

  .ref-status-btn:hover {
    color: #ffffff;
    border-color: #00f2fe;
    background: rgba(0, 242, 254, 0.16);
  }

  .ref-status-btn.active-live {
    color: #00f2fe;
    border-color: rgba(0, 242, 254, 0.65);
    background: rgba(0, 242, 254, 0.18);
  }

  .ref-status-btn.active-dispute {
    color: #fca5a5;
    border-color: rgba(239, 68, 68, 0.65);
    background: rgba(239, 68, 68, 0.2);
  }

  .referee-win-buttons-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }

  @media (max-width: 720px) {
    .referee-win-buttons-grid {
      grid-template-columns: 1fr;
    }
  }

  .ref-declare-win-btn {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 3px;
    padding: 9px 14px;
    border-radius: 8px;
    border: 1px solid rgba(0, 242, 254, 0.36);
    border-left: 3.5px solid #00f2fe;
    background: linear-gradient(90deg, rgba(0, 242, 254, 0.14) 0%, rgba(10, 18, 36, 0.85) 100%);
    color: #f8fafc;
    cursor: pointer;
    text-align: left;
    transition: all 0.18s ease;
    clip-path: polygon(0 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
  }

  .ref-declare-win-btn.side-b {
    border-color: rgba(192, 132, 252, 0.36);
    border-left-color: #c084fc;
    background: linear-gradient(90deg, rgba(192, 132, 252, 0.14) 0%, rgba(16, 14, 38, 0.85) 100%);
  }

  .ref-declare-win-btn:hover:not(:disabled) {
    transform: translateY(-1.5px);
    border-color: #fde047;
    border-left-color: #fde047;
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.22) 0%, rgba(15, 23, 42, 0.92) 100%);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.6);
  }

  .ref-declare-win-btn.is-confirmed-winner {
    border-color: #fde047;
    border-left: 4px solid #fde047;
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.26) 0%, rgba(16, 28, 24, 0.92) 100%);
    box-shadow: 0 0 18px rgba(246, 196, 83, 0.28);
  }

  .ref-declare-win-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .ref-win-main-line {
    font-size: 12.5px;
    font-weight: 900;
    color: #fef08a;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ref-win-sub-line {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
  }

  /* ==========================================================================
     CHẾ ĐỘ MẶC ĐỊNH: 👤 MỖI Ô 1 ĐỘI (2 HÀNG RÕ NÉT + ĐƯỜNG NHÁNH VUÔNG GÓC 90°)
     - Hàng 1: Tên viết tắt [TAG] bên trái + Nhãn [🏆 WIN / 💀 LOSS] bên phải
     - Hàng 2: Tên đội đầy đủ chiếm trọn 100% chiều ngang thẻ (quá dài mới ...)
     - Đường nhánh 100% vuông góc 90 độ (border-radius: 0), không cong quẹo
     ========================================================================== */
  .single-team-duel-pair {
    position: relative;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 112px;
    cursor: pointer;
    user-select: none;
    z-index: 2;
  }

  .single-team-duel-pair:hover {
    z-index: 15;
  }

  /* Nhánh SVG vuông góc 90° nối trực tiếp từng ô tuyển thủ sang đúng vị trí ô tuyển thủ vòng tiếp theo */
  .single-team-duel-pair::after {
    display: none;
  }

  .single-team-branch-svg {
    position: absolute;
    top: 0;
    width: 38px;
    height: 112px;
    overflow: visible;
    pointer-events: none;
    z-index: 4;
  }

  .single-team-branch-svg.side-right {
    right: -38px;
  }

  .single-team-branch-svg.side-left {
    left: -38px;
  }

  .frameless-tree-container .single-team-branch-svg {
    display: none;
  }

  .single-team-branch-path {
    fill: none;
    stroke-linecap: square;
    stroke-linejoin: miter;
    transition: stroke 0.2s ease, opacity 0.2s ease;
  }

  .single-team-branch-path.is-bright-cyan {
    filter: drop-shadow(0 0 5px rgba(0, 242, 254, 0.72));
  }

  .single-team-branch-path.is-bright-purple {
    filter: drop-shadow(0 0 5px rgba(192, 132, 252, 0.72));
  }

  .single-team-branch-path.is-bright-gold {
    filter: drop-shadow(0 0 6px rgba(246, 196, 83, 0.8));
  }

  .single-team-branch-path.is-loss-faded {
    opacity: 0.55;
  }

  .mode-single-team .bf-pair-group.arm-right::after,
  .mode-single-team .bf-pair-group.arm-right::before,
  .mode-single-team .bf-pair-group.arm-left::after,
  .mode-single-team .bf-pair-group.arm-left::before,
  .mode-single-team .sf-bridge-right::after,
  .mode-single-team .sf-bridge-left::after {
    display: none;
  }

  .single-team-slot-box {
    position: relative;
    height: 48px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 5px 8px;
    gap: 3px;
    border-radius: 6px;
    background: linear-gradient(165deg, rgba(13, 22, 42, 0.96) 0%, rgba(6, 11, 24, 0.99) 100%);
    border: 1px solid rgba(148, 163, 184, 0.28);
    border-left: 3px solid rgba(0, 242, 254, 0.6);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.48);
    transition:
      transform 0.16s ease,
      border-color 0.16s ease,
      box-shadow 0.16s ease,
      opacity 0.16s ease;
  }

  .st-row-top {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }

  .st-row-bottom {
    width: 100%;
    min-width: 0;
    display: flex;
    align-items: center;
  }

  .st-row-bottom .v-team-name {
    width: 100%;
    font-size: 11.5px;
    font-weight: 800;
    color: #f8fafc;
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: left;
  }

  .single-team-duel-pair:hover .single-team-slot-box {
    border-color: #00f2fe;
    box-shadow:
      0 6px 18px rgba(0, 0, 0, 0.7),
      0 0 12px rgba(0, 242, 254, 0.25);
  }

  .single-team-slot-box.is-winner {
    background:
      linear-gradient(90deg, rgba(246, 196, 83, 0.22) 0%, rgba(16, 185, 129, 0.1) 60%, rgba(10, 18, 34, 0.96) 100%);
    border-color: rgba(246, 196, 83, 0.82);
    border-left: 3px solid #f6c453;
    box-shadow:
      0 4px 14px rgba(0, 0, 0, 0.55),
      0 0 12px rgba(246, 196, 83, 0.22);
  }

  .single-team-slot-box.is-winner .st-row-bottom .v-team-name {
    color: #fef08a;
  }

  .single-team-slot-box.is-eliminated {
    opacity: 0.48;
    border-color: rgba(148, 163, 184, 0.16);
    border-left: 3px solid rgba(239, 68, 68, 0.45);
    background: rgba(6, 10, 20, 0.82);
  }

  .single-team-slot-box.is-live {
    border-color: rgba(0, 242, 254, 0.68);
    border-left: 3px solid #00f2fe;
    box-shadow: 0 0 14px rgba(0, 242, 254, 0.18);
  }

  .single-team-slot-box.is-disputed {
    border-color: rgba(239, 68, 68, 0.7);
    border-left: 3px solid #ef4444;
    box-shadow: 0 0 14px rgba(239, 68, 68, 0.22);
  }

  .single-team-duel-pair.is-grand-final .single-team-slot-box {
    border-color: rgba(246, 196, 83, 0.85);
    border-left: 3px solid #fde047;
    background:
      radial-gradient(circle at 50% 0%, rgba(246, 196, 83, 0.22), transparent 70%),
      linear-gradient(165deg, rgba(24, 28, 48, 0.98) 0%, rgba(9, 13, 26, 0.99) 100%);
    box-shadow:
      0 6px 18px rgba(0, 0, 0, 0.7),
      0 0 16px rgba(246, 196, 83, 0.24);
  }

  .single-team-vs-divider {
    position: relative;
    height: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  .single-team-vs-divider::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 1.5px;
    transform: translateX(-50%);
    background: rgba(148, 163, 184, 0.3);
  }

  .single-team-vs-badge {
    position: relative;
    z-index: 2;
    font-family: var(--font-mono);
    font-size: 7.5px;
    font-weight: 900;
    letter-spacing: 0.05em;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(7, 12, 24, 0.96);
    border: 1px solid rgba(148, 163, 184, 0.26);
    color: #94a3b8;
    line-height: 1.25;
    white-space: nowrap;
  }

  .single-team-vs-badge.live {
    color: #00f2fe;
    border-color: rgba(0, 242, 254, 0.6);
    background: rgba(4, 20, 34, 0.96);
    box-shadow: 0 0 8px rgba(0, 242, 254, 0.3);
  }

  .single-team-vs-badge.disputed {
    color: #fca5a5;
    border-color: rgba(239, 68, 68, 0.65);
    background: rgba(32, 10, 16, 0.96);
  }

  .single-team-vs-badge.gold {
    color: #fde047;
    border-color: rgba(246, 196, 83, 0.75);
    background: rgba(28, 22, 8, 0.96);
  }

  .single-team-vs-badge.bronze {
    color: #fbbf24;
    border-color: rgba(217, 119, 6, 0.6);
    background: rgba(24, 16, 10, 0.96);
  }

  /* ==========================================================================
     LAYOUT 1: 🦋 BUTTERFLY ARENA (AUTO-FIT 1 KHUNG HÌNH + INTERACTIVE ZOOM & PAN)
     - Tự động thu phóng vừa vặn toàn bộ 16 đội trong 1 khung hình (Auto-Fit)
     - Hỗ trợ phóng to / thu nhỏ (50%..160%), Ctrl + Lăn chuột, và Kéo thả bản đồ
     ========================================================================== */
  .butterfly-viewport-shell {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    border-radius: 0;
    background: transparent;
    border: none;
    padding: 0;
    box-sizing: border-box;
  }

  .butterfly-scroll-viewport {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow: hidden;
    border-radius: 8px;
    cursor: grab;
  }

  .butterfly-scroll-viewport.is-holding-mouse,
  .butterfly-scroll-viewport.is-panning {
    cursor: grabbing;
    user-select: none;
  }

  .butterfly-zoom-sizer {
    position: relative;
    margin: 0 auto;
    overflow: hidden;
  }

  .butterfly-zoom-canvas {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    transition: transform 0.11s cubic-bezier(0.16, 1, 0.3, 1);
    will-change: transform;
  }

  .butterfly-scroll-viewport.is-panning .butterfly-zoom-canvas {
    transition: none;
  }

  /* Tâm ngắm Focal-Point khi Ấn giữ chuột + Lăn con lăn thu phóng đúng vị trí click */
  .focal-zoom-reticle {
    position: absolute;
    z-index: 40;
    width: 48px;
    height: 48px;
    margin-left: -24px;
    margin-top: -24px;
    border-radius: 50%;
    border: 1.5px dashed rgba(0, 242, 254, 0.85);
    background: radial-gradient(circle, rgba(0, 242, 254, 0.22) 0%, transparent 70%);
    box-shadow: 0 0 16px rgba(0, 242, 254, 0.45);
    pointer-events: none;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .focal-zoom-reticle::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #fde047;
    box-shadow: 0 0 10px #fde047;
  }

  .focal-zoom-badge {
    position: absolute;
    top: -24px;
    left: 50%;
    transform: translateX(-50%);
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 5px;
    background: rgba(5, 10, 22, 0.96);
    border: 1px solid #00f2fe;
    color: #00f2fe;
    white-space: nowrap;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.75);
  }

  /* Toolbar & Floating Zoom Controls */
  .arena-zoom-controls {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(5, 9, 20, 0.9);
    border: 1px solid rgba(0, 242, 254, 0.32);
    padding: 3px 5px;
    border-radius: 9px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
  }

  .zoom-ctrl-btn {
    border: 1px solid transparent;
    background: rgba(15, 23, 42, 0.75);
    color: #cbd5e1;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
  }

  .zoom-ctrl-btn:hover {
    color: #ffffff;
    background: rgba(0, 242, 254, 0.16);
    border-color: rgba(0, 242, 254, 0.45);
  }

  .zoom-ctrl-btn.active {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.24), rgba(59, 130, 246, 0.26));
    color: #00f2fe;
    border-color: rgba(0, 242, 254, 0.65);
    box-shadow: 0 0 10px rgba(0, 242, 254, 0.22);
  }

  .zoom-pct-readout {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    color: #f6c453;
    min-width: 44px;
    text-align: center;
    padding: 0 4px;
  }

  /* Floating bottom-right HUD inside the bracket viewport */
  .butterfly-floating-zoom-hud {
    position: absolute;
    right: 14px;
    bottom: 12px;
    z-index: 25;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    border-radius: 10px;
    background: rgba(6, 11, 24, 0.92);
    border: 1px solid rgba(0, 242, 254, 0.35);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.75);
    backdrop-filter: blur(8px);
  }

  .zoom-hud-hint {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 700;
    color: #94a3b8;
    white-space: nowrap;
  }

  .butterfly-arena-grid {
    display: grid;
    width: 100%;
    box-sizing: border-box;
    padding: 2px 4px;
    gap: 20px;
    align-items: start;
  }

  .butterfly-arena-grid.mode-single-team {
    gap: 38px;
  }

  .butterfly-arena-grid.cols-7 {
    width: 1540px;
    min-width: 1540px;
    max-width: 1540px;
    grid-template-columns:
      minmax(0, 1fr)
      minmax(0, 1fr)
      minmax(0, 0.98fr)
      minmax(0, 1.18fr)
      minmax(0, 0.98fr)
      minmax(0, 1fr)
      minmax(0, 1fr);
  }

  .butterfly-arena-grid.cols-7.mode-single-team {
    grid-template-columns: 174px 174px 174px 260px 174px 174px 174px;
  }

  .butterfly-arena-grid.cols-5 {
    width: 1116px;
    min-width: 1116px;
    max-width: 1116px;
    grid-template-columns:
      minmax(0, 1fr)
      minmax(0, 0.98fr)
      minmax(0, 1.2fr)
      minmax(0, 0.98fr)
      minmax(0, 1fr);
    gap: 20px;
  }

  .butterfly-arena-grid.cols-5.mode-single-team {
    grid-template-columns: 174px 174px 260px 174px 174px;
    gap: 38px;
  }

  .mode-single-team .butterfly-col.center-col {
    padding: 0 30px;
    box-sizing: border-box;
  }

  .butterfly-col {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }

  .butterfly-col-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 44px;
    box-sizing: border-box;
    padding: 6px 8px;
    border-radius: 8px;
    background: rgba(9, 15, 30, 0.78);
    border-bottom: 2px solid rgba(0, 242, 254, 0.42);
    text-align: center;
    gap: 2px;
  }

  .butterfly-col-header.wing-a {
    border-bottom-color: #00f2fe;
  }

  .butterfly-col-header.wing-b {
    border-bottom-color: #c084fc;
  }

  .butterfly-col-header.center-crown {
    background: linear-gradient(180deg, rgba(246, 196, 83, 0.2), rgba(12, 18, 34, 0.9));
    border-bottom: 2px solid #f6c453;
  }

  .bf-header-kicker {
    font-family: var(--font-mono);
    font-size: 8.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #94a3b8;
    text-transform: uppercase;
  }

  .bf-header-title {
    font-size: 11px;
    font-weight: 900;
    color: #f8fafc;
    letter-spacing: 0.02em;
    white-space: nowrap;
  }

  /* EXPLICIT 688PX COORDINATE TRACK (4 x 172px) FOR SPACIOUS VERTICAL BREATHING ROOM */
  .butterfly-slots-track {
    height: 688px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    position: relative;
  }

  .bf-pair-group {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr 1fr;
    align-items: center;
    position: relative;
  }

  .bf-pair-group.r16-pair {
    height: 344px;
  }

  .bf-pair-group.qf-pair {
    height: 688px;
  }

  .sf-single-slot {
    height: 688px;
    width: 100%;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 688px;
    align-items: center;
    position: relative;
  }

  /* 100% ORTHOGONAL 90-DEGREE BRACKET ARMS (border-radius: 0, ZERO OVERLAP: 0 -> 6px -> 13px -> 20px) */
  .bf-pair-group.arm-right::after {
    content: '';
    position: absolute;
    top: 25%;
    bottom: 25%;
    right: -13px;
    width: 7px;
    border-top: 2px solid rgba(0, 242, 254, 0.72);
    border-bottom: 2px solid rgba(0, 242, 254, 0.72);
    border-right: 2px solid rgba(0, 242, 254, 0.72);
    border-radius: 0;
    pointer-events: none;
  }

  .mode-match-box .bf-pair-group.arm-right::after {
    right: -10px;
    width: 10px;
  }

  .bf-pair-group.arm-right::before {
    content: '';
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    right: -20px;
    width: 7px;
    height: 2px;
    background: rgba(0, 242, 254, 0.78);
    pointer-events: none;
  }

  .mode-match-box .bf-pair-group.arm-right::before {
    width: 10px;
  }

  /* 100% ORTHOGONAL 90-DEGREE BRACKET ARMS ON RIGHT WING */
  .bf-pair-group.arm-left::after {
    content: '';
    position: absolute;
    top: 25%;
    bottom: 25%;
    left: -13px;
    width: 7px;
    border-top: 2px solid rgba(168, 85, 247, 0.72);
    border-bottom: 2px solid rgba(168, 85, 247, 0.72);
    border-left: 2px solid rgba(168, 85, 247, 0.72);
    border-radius: 0;
    pointer-events: none;
  }

  .mode-match-box .bf-pair-group.arm-left::after {
    left: -10px;
    width: 10px;
  }

  .bf-pair-group.arm-left::before {
    content: '';
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    left: -20px;
    width: 7px;
    height: 2px;
    background: rgba(168, 85, 247, 0.78);
    pointer-events: none;
  }

  .mode-match-box .bf-pair-group.arm-left::before {
    width: 10px;
  }

  /* Horizontal bridge line from Semifinal A & B directly into Grand Final at exact Y = 280px (50%) */
  .sf-bridge-right {
    position: relative;
    width: 100%;
    min-width: 0;
  }

  .sf-bridge-right::after {
    content: '';
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    right: -20px;
    width: 14px;
    height: 2.5px;
    background: linear-gradient(90deg, #00f2fe, #f6c453);
    box-shadow: 0 0 8px rgba(0, 242, 254, 0.65);
    pointer-events: none;
  }

  .mode-match-box .sf-bridge-right::after {
    width: 20px;
  }

  .sf-bridge-left {
    position: relative;
    width: 100%;
    min-width: 0;
  }

  .sf-bridge-left::after {
    content: '';
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    left: -20px;
    width: 14px;
    height: 2.5px;
    background: linear-gradient(90deg, #f6c453, #c084fc);
    box-shadow: 0 0 8px rgba(168, 85, 247, 0.65);
    pointer-events: none;
  }

  .mode-match-box .sf-bridge-left::after {
    width: 20px;
  }

  /* OPEN-AIR CENTER COLUMN: EXPLICIT 288px + 112px + 288px = 688px GRID
     LOCKS GRAND FINAL (112PX) TO EXACT SAME Y-COORDINATE (288px..400px) AS SF-01 & SF-02! */
  .butterfly-center-open-column {
    height: 688px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 288px 112px 288px;
    align-items: center;
    padding: 0;
    position: relative;
  }

  .butterfly-center-top-zone {
    height: 288px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: stretch;
    gap: 10px;
    padding-bottom: 12px;
  }

  .butterfly-center-bottom-zone {
    height: 288px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding-top: 30px;
    align-items: stretch;
  }

  /* 1. TOP PEDESTAL: 🏆 CHAMPION NODE (Connected UP from Grand Final) */
  .champion-throne-pedestal {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 4px;
    padding: 9px 10px;
    border-radius: 10px;
    background:
      radial-gradient(circle at 50% 0%, rgba(246, 196, 83, 0.32), transparent 72%),
      linear-gradient(180deg, rgba(28, 22, 8, 0.95) 0%, rgba(10, 15, 28, 0.96) 100%);
    border: 1.5px solid rgba(246, 196, 83, 0.85);
    box-shadow:
      0 8px 24px rgba(0, 0, 0, 0.65),
      0 0 20px rgba(246, 196, 83, 0.24);
    position: relative;
  }

  .champion-top-line {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    white-space: nowrap;
  }

  .champion-crown-emblem {
    font-size: 16px;
    line-height: 1;
    filter: drop-shadow(0 0 10px rgba(246, 196, 83, 0.85));
  }

  .champion-kicker {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 900;
    letter-spacing: 0.08em;
    color: #fde047;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .champion-team-slot {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    font-size: 11.5px;
    font-weight: 900;
    color: #ffffff;
    padding: 4px 8px;
    border-radius: 5px;
    background: rgba(246, 196, 83, 0.16);
    border: 1px solid rgba(246, 196, 83, 0.45);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Vertical Connector Arrow Going UP from Grand Final -> Champion */
  .gf-to-champion-connector {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    pointer-events: none;
  }

  .gf-up-arrow-head {
    color: #f6c453;
    font-size: 12px;
    line-height: 1;
    text-shadow: 0 0 10px rgba(246, 196, 83, 0.85);
  }

  .gf-up-laser-line {
    width: 2.5px;
    height: 26px;
    background: linear-gradient(180deg, #fde047 0%, #f59e0b 100%);
    box-shadow: 0 0 10px rgba(246, 196, 83, 0.75);
    border-radius: 999px;
  }

  .gf-up-caption {
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 900;
    color: #fde68a;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  /* 2. MIDDLE OPEN NODE: GRAND FINAL (Exact 112px Row at Y=224px..336px) */
  .center-grand-final-open-slot {
    height: 112px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: center;
    position: relative;
  }

  .gf-side-feed-labels {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 800;
    padding: 0 2px;
    white-space: nowrap;
    width: 100%;
    box-sizing: border-box;
  }

  /* ==========================================================================
     PYRAMID APEX CENTER STAGE (HẠ THẤP CÂN ĐỐI + KHÔNG CHỒNG LẤP NHÁNH CÂY)
     - Tầng Đỉnh (Ô Vàng Y=64..140px): 👑 CHAMPION • NGÔI VƯƠNG VÔ ĐỊCH
     - Cầu Nối Chữ T Vuông Góc 90° (Y=140..184px): Gộp từ đỉnh 2 Ô Chung Kết lên Ô Vàng
     - Tầng Chung Kết Đối Đầu Ngang (2 Ô Xanh Y=184..232px): [Thắng SF-01] ⚔️ [Thắng SF-02]
       Đặt tâm Ô Xanh Trái đúng tại trục đứng của nhánh SF-01 (x = -22px ngoài cột giữa)
       và tâm Ô Xanh Phải đúng tại trục đứng của nhánh SF-02 (x = +222px ngoài cột giữa)
       để nhánh cây từ SF-01 & SF-02 phóng THẲNG ĐỨNG 100% lên đáy giữa 2 Ô Xanh và
       KHÔNG BAO GIỜ chạm hay đè lên ô Tranh Top 3 nằm ở cột giữa!
     ========================================================================== */
  .apex-pyramid-top-stage {
    position: relative;
    width: 200px;
    height: 256px;
    box-sizing: border-box;
    z-index: 6;
  }

  .apex-champion-yellow-box {
    position: absolute;
    top: 64px;
    left: -6px;
    width: 212px;
    height: 76px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 8px 10px;
    border-radius: 10px;
    background:
      radial-gradient(circle at 50% 0%, rgba(253, 224, 71, 0.36), transparent 72%),
      linear-gradient(180deg, rgba(36, 27, 8, 0.98) 0%, rgba(11, 16, 30, 0.99) 100%);
    border: 2px solid #fde047;
    box-shadow:
      0 10px 28px rgba(0, 0, 0, 0.78),
      0 0 24px rgba(246, 196, 83, 0.34),
      inset 0 0 14px rgba(253, 224, 71, 0.16);
  }

  .apex-gf-bridge-svg {
    position: absolute;
    top: 140px;
    left: -104px;
    width: 408px;
    height: 44px;
    overflow: visible;
    pointer-events: none;
    z-index: 5;
  }

  .apex-gf-horizontal-duel {
    position: absolute;
    top: 184px;
    left: -104px;
    width: 408px;
    height: 48px;
    display: grid;
    grid-template-columns: 156px 96px 156px;
    align-items: center;
    cursor: pointer;
    user-select: none;
    z-index: 7;
  }

  .apex-gf-slot-box {
    height: 48px;
    width: 156px;
    box-sizing: border-box;
    border-color: rgba(56, 189, 248, 0.78);
    background:
      radial-gradient(circle at 50% 0%, rgba(0, 242, 254, 0.16), transparent 72%),
      linear-gradient(165deg, rgba(12, 25, 48, 0.98) 0%, rgba(6, 13, 28, 0.99) 100%);
    box-shadow:
      0 8px 22px rgba(0, 0, 0, 0.72),
      0 0 16px rgba(0, 242, 254, 0.2);
  }

  .apex-gf-slot-box.wing-a-finalist {
    border-left: 3px solid #00f2fe;
  }

  .apex-gf-slot-box.wing-b-finalist {
    border-color: rgba(192, 132, 252, 0.78);
    border-left: 3px solid #c084fc;
    background:
      radial-gradient(circle at 50% 0%, rgba(192, 132, 252, 0.16), transparent 72%),
      linear-gradient(165deg, rgba(22, 16, 46, 0.98) 0%, rgba(8, 11, 26, 0.99) 100%);
    box-shadow:
      0 8px 22px rgba(0, 0, 0, 0.72),
      0 0 16px rgba(192, 132, 252, 0.2);
  }

  .apex-gf-horizontal-duel:hover .apex-gf-slot-box {
    border-color: #fde047;
    box-shadow:
      0 10px 26px rgba(0, 0, 0, 0.85),
      0 0 18px rgba(246, 196, 83, 0.35);
  }

  .apex-gf-vs-core {
    width: 96px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .apex-gf-vs-core::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 2px;
    transform: translateY(-50%);
    background: linear-gradient(90deg, #00f2fe, #fde047, #c084fc);
  }

  .apex-gf-vs-pill {
    position: relative;
    z-index: 2;
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 900;
    padding: 2.5px 7px;
    border-radius: 5px;
    background: rgba(24, 18, 6, 0.98);
    border: 1px solid #fde047;
    color: #fde047;
    box-shadow: 0 0 10px rgba(246, 196, 83, 0.4);
    white-space: nowrap;
  }

  .mode-single-team .butterfly-center-open-column {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
    gap: 24px;
  }

  /* 3. BOTTOM BOXED ZONE: KHOANH Ô RIÊNG CHO 2 ĐỘI TRANH TOP 3 */
  .top3-boxed-enclosure {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 8px 9px;
    border-radius: 11px;
    background:
      radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16), transparent 72%),
      rgba(9, 14, 26, 0.88);
    border: 1.5px dashed rgba(245, 158, 11, 0.62);
    box-shadow:
      0 8px 20px rgba(0, 0, 0, 0.55),
      inset 0 0 14px rgba(245, 158, 11, 0.08);
    display: flex;
    flex-direction: column;
    gap: 6px;
    position: relative;
  }

  .top3-box-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding-bottom: 4px;
    border-bottom: 1px solid rgba(245, 158, 11, 0.22);
    white-space: nowrap;
  }

  .top3-box-title {
    font-family: var(--font-mono);
    font-size: 8.5px;
    font-weight: 900;
    color: #fbbf24;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .top3-box-sub {
    font-family: var(--font-mono);
    font-size: 8px;
    font-weight: 800;
    color: #fde68a;
    white-space: nowrap;
  }

  /* ==========================================================================
     BẢNG ĐÀI VINH DANH 3 ĐỘI TOP 1 • TOP 2 • TOP 3 (AAA ESPORTS CHAMPIONSHIP STAGE)
     ========================================================================== */
  @keyframes podiumHoloSweep {
    0% {
      transform: translateX(-140%) skewX(-25deg);
    }
    45%, 100% {
      transform: translateX(240%) skewX(-25deg);
    }
  }

  @keyframes podiumSparkRise {
    0% {
      transform: translateY(20px) scale(0.4);
      opacity: 0;
    }
    30% {
      opacity: 0.95;
    }
    100% {
      transform: translateY(-130px) scale(1.15);
      opacity: 0;
    }
  }

  @keyframes podiumHaloSpin {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  @keyframes podiumCrownPulse {
    0%, 100% {
      filter: drop-shadow(0 0 12px rgba(246, 196, 83, 0.75)) drop-shadow(0 0 26px rgba(245, 158, 11, 0.45));
      transform: translateY(0) scale(1);
    }
    50% {
      filter: drop-shadow(0 0 22px rgba(253, 224, 71, 0.98)) drop-shadow(0 0 42px rgba(245, 158, 11, 0.75));
      transform: translateY(-4px) scale(1.04);
    }
  }

  .esports-top3-podium-board {
    position: relative;
    z-index: 2;
    margin-top: 2px;
    padding: 20px 22px 18px;
    border-radius: 16px;
    background:
      radial-gradient(ellipse 65% 55% at 50% 0%, rgba(246, 196, 83, 0.25), transparent 72%),
      radial-gradient(circle at 14% 60%, rgba(0, 242, 254, 0.14), transparent 48%),
      radial-gradient(circle at 86% 60%, rgba(245, 158, 11, 0.14), transparent 48%),
      linear-gradient(180deg, rgba(10, 16, 34, 0.96) 0%, rgba(3, 6, 15, 0.99) 100%);
    border: 1.5px solid rgba(246, 196, 83, 0.55);
    box-shadow:
      0 20px 50px rgba(0, 0, 0, 0.8),
      0 0 36px rgba(246, 196, 83, 0.16),
      inset 0 1px 0 rgba(255, 255, 255, 0.16);
    display: flex;
    flex-direction: column;
    gap: 16px;
    overflow: hidden;
  }

  /* Perspective Cyber Arena Floor Grid + Rotating Conic Spotlight Rays */
  .podium-stage-fx-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    z-index: 0;
  }

  .podium-god-rays {
    position: absolute;
    top: 15%;
    left: 50%;
    width: 760px;
    height: 760px;
    background: conic-gradient(
      from 0deg,
      transparent 0deg,
      rgba(246, 196, 83, 0.13) 14deg,
      transparent 28deg,
      transparent 60deg,
      rgba(246, 196, 83, 0.09) 74deg,
      transparent 88deg,
      transparent 120deg,
      rgba(246, 196, 83, 0.13) 134deg,
      transparent 148deg,
      transparent 180deg,
      rgba(246, 196, 83, 0.13) 194deg,
      transparent 208deg,
      transparent 240deg,
      rgba(246, 196, 83, 0.09) 254deg,
      transparent 268deg,
      transparent 300deg,
      rgba(246, 196, 83, 0.13) 314deg,
      transparent 328deg
    );
    border-radius: 50%;
    animation: ceremonyRaysRotate 24s linear infinite;
  }

  .podium-cyber-floor {
    position: absolute;
    left: -10%;
    right: -10%;
    bottom: -25px;
    height: 120px;
    background-image:
      linear-gradient(rgba(246, 196, 83, 0.18) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 242, 254, 0.12) 1px, transparent 1px);
    background-size: 40px 22px;
    transform: perspective(260px) rotateX(62deg);
    mask-image: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.9) 100%);
    -webkit-mask-image: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.9) 100%);
  }

  .podium-spark {
    position: absolute;
    bottom: 8px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #fde047;
    box-shadow: 0 0 10px #f59e0b, 0 0 18px #fde047;
    animation: podiumSparkRise 3.4s ease-in infinite;
  }

  .podium-spark.s1 { left: 37%; animation-delay: 0.1s; width: 4px; height: 4px; }
  .podium-spark.s2 { left: 41%; animation-delay: 1.1s; width: 6px; height: 6px; }
  .podium-spark.s3 { left: 45%; animation-delay: 0.5s; width: 7px; height: 7px; }
  .podium-spark.s4 { left: 48.5%; animation-delay: 1.7s; width: 5px; height: 5px; }
  .podium-spark.s5 { left: 51.5%; animation-delay: 0.3s; width: 7px; height: 7px; }
  .podium-spark.s6 { left: 55%; animation-delay: 1.3s; width: 6px; height: 6px; }
  .podium-spark.s7 { left: 59%; animation-delay: 0.8s; width: 5px; height: 5px; }
  .podium-spark.s8 { left: 63%; animation-delay: 1.9s; width: 4px; height: 4px; }

  @keyframes rank1SupremeBorderPulse {
    0%, 100% {
      border-color: rgba(253, 224, 71, 0.95);
      box-shadow:
        0 24px 55px rgba(0, 0, 0, 0.9),
        0 0 42px rgba(246, 196, 83, 0.42),
        0 0 80px rgba(245, 158, 11, 0.2),
        inset 0 0 28px rgba(246, 196, 83, 0.22);
    }
    50% {
      border-color: #ffffff;
      box-shadow:
        0 28px 64px rgba(0, 0, 0, 0.95),
        0 0 58px rgba(253, 224, 71, 0.72),
        0 0 105px rgba(245, 158, 11, 0.35),
        inset 0 0 38px rgba(253, 224, 71, 0.34);
    }
  }

  .podium-board-header {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 12px;
    border-bottom: 1px solid rgba(246, 196, 83, 0.24);
  }

  .podium-board-title-group {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .podium-kicker-badge {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    padding: 4px 11px;
    border-radius: 6px;
    background: linear-gradient(135deg, #f6c453 0%, #f59e0b 100%);
    color: #040812;
    letter-spacing: 0.08em;
    box-shadow: 0 0 16px rgba(246, 196, 83, 0.45);
    clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }

  .podium-board-title {
    font-size: 15px;
    font-weight: 900;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: linear-gradient(90deg, #ffffff 0%, #fde68a 55%, #f6c453 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    text-shadow: 0 0 20px rgba(246, 196, 83, 0.25);
  }

  .podium-board-meta {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    color: #e2e8f0;
    padding: 4px 10px;
    border-radius: 7px;
    background: rgba(15, 23, 42, 0.82);
    border: 1px solid rgba(246, 196, 83, 0.35);
  }

  /* 3-Pillar Stepped Esports Stage with Graduated Hierarchy:
     [ 🥈 TOP 2 (50% FX) ] — [ 👑 TOP 1 SUPREME (100% FX) ] — [ 🥉 TOP 3 (20% FX) ] */
  .podium-pillars-grid {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: 0.96fr 1.32fr 0.92fr;
    gap: 18px;
    align-items: end;
    padding-top: 8px;
  }

  @media (max-width: 860px) {
    .podium-pillars-grid {
      grid-template-columns: 1fr;
    }
  }

  .podium-pillar-card {
    position: relative;
    border-radius: 14px;
    padding: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: rgba(10, 16, 32, 0.92);
    border: 1px solid rgba(148, 163, 184, 0.28);
    transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.24s ease;
  }

  .podium-pillar-card:hover {
    transform: translateY(-4px);
  }

  /* ==========================================================================
     TIER 1 (100% FX): 👑 TOP 1 SUPREME CHAMPION THRONE
     - Animated Plasma Gold Border + Internal Spinning Sunburst + Dual Rings
     - Strong Holographic Gold Sweep + Local Rising Gold Sparks
     ========================================================================== */
  .podium-pillar-card.rank-1 {
    background:
      radial-gradient(circle at 50% 24%, rgba(253, 224, 71, 0.38), rgba(245, 158, 11, 0.14) 48%, transparent 72%),
      linear-gradient(180deg, rgba(42, 31, 8, 0.98) 0%, rgba(10, 15, 30, 0.99) 100%);
    border: 2px solid #fde047;
    animation: rank1SupremeBorderPulse 3s ease-in-out infinite;
    z-index: 5;
  }

  .podium-pillar-card.rank-1::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 52%;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(253, 224, 71, 0.24) 50%,
      transparent 100%
    );
    pointer-events: none;
    animation: podiumHoloSweep 3.2s ease-in-out infinite;
    z-index: 3;
  }

  .rank1-inner-sunburst {
    position: absolute;
    top: 38%;
    left: 50%;
    width: 340px;
    height: 340px;
    background: conic-gradient(
      from 0deg,
      transparent 0deg,
      rgba(253, 224, 71, 0.18) 18deg,
      transparent 36deg,
      transparent 72deg,
      rgba(253, 224, 71, 0.15) 90deg,
      transparent 108deg,
      transparent 144deg,
      rgba(253, 224, 71, 0.18) 162deg,
      transparent 180deg,
      transparent 216deg,
      rgba(253, 224, 71, 0.15) 234deg,
      transparent 252deg,
      transparent 288deg,
      rgba(253, 224, 71, 0.18) 306deg,
      transparent 324deg
    );
    border-radius: 50%;
    pointer-events: none;
    animation: ceremonyRaysRotate 16s linear infinite;
    z-index: 1;
  }

  /* ==========================================================================
     TIER 2 (50% FX): 🥈 TOP 2 RUNNER-UP (MODERATE CYBER SILVER GLOW)
     - Soft Cyan Rim, Slower Gentle Shimmer, Single Slow Ring, Static Crest
     ========================================================================== */
  .podium-pillar-card.rank-2 {
    background:
      radial-gradient(circle at 50% 15%, rgba(56, 189, 248, 0.16), transparent 60%),
      linear-gradient(180deg, rgba(12, 23, 42, 0.94) 0%, rgba(7, 12, 24, 0.98) 100%);
    border: 1.5px solid rgba(56, 189, 248, 0.48);
    box-shadow:
      0 12px 26px rgba(0, 0, 0, 0.62),
      0 0 14px rgba(56, 189, 248, 0.11);
    opacity: 0.95;
  }

  .podium-pillar-card.rank-2::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 38%;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(125, 211, 252, 0.07) 50%,
      transparent 100%
    );
    pointer-events: none;
    animation: podiumHoloSweep 7.5s ease-in-out infinite;
  }

  /* ==========================================================================
     TIER 3 (20% FX): 🥉 TOP 3 THIRD PLACE (GROUNDED MATTE BRONZE)
     - No Shimmer Sweep, No Spinning Halo, Calm Warm Bronze Rim
     ========================================================================== */
  .podium-pillar-card.rank-3 {
    background:
      radial-gradient(circle at 50% 15%, rgba(217, 119, 6, 0.1), transparent 55%),
      linear-gradient(180deg, rgba(22, 15, 11, 0.9) 0%, rgba(7, 11, 20, 0.96) 100%);
    border: 1px solid rgba(217, 119, 6, 0.34);
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.5);
    opacity: 0.87;
  }

  .podium-pillar-card.rank-3::after {
    display: none;
  }

  .podium-card-inner {
    padding: 12px 14px 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 7px;
    position: relative;
    z-index: 2;
  }

  .podium-pillar-card.rank-1 .podium-card-inner {
    padding: 20px 20px 16px;
    gap: 11px;
  }

  .podium-pillar-card.rank-3 .podium-card-inner {
    padding: 10px 13px 8px;
    gap: 5px;
  }

  .podium-pillar-top {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .podium-rank-badge {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 3px 9px;
    border-radius: 5px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .podium-rank-badge.gold {
    font-size: 11px;
    padding: 4.5px 12px;
    background: linear-gradient(135deg, #ffffff 0%, #fde047 35%, #f59e0b 100%);
    color: #040812;
    box-shadow: 0 0 18px rgba(253, 224, 71, 0.75);
  }

  .podium-rank-badge.silver {
    background: linear-gradient(135deg, #cbd5e1 0%, #38bdf8 100%);
    color: #040812;
    box-shadow: 0 0 8px rgba(56, 189, 248, 0.25);
  }

  .podium-rank-badge.bronze {
    background: rgba(180, 83, 9, 0.35);
    border: 1px solid rgba(217, 119, 6, 0.5);
    color: #fcd34d;
    box-shadow: none;
  }

  .podium-prize-tag {
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 900;
    padding: 2px 8px;
    border-radius: 6px;
    background: rgba(4, 8, 18, 0.75);
  }

  .podium-prize-tag.gold {
    font-size: 14px;
    padding: 3px 10px;
    color: #fde047;
    background: rgba(246, 196, 83, 0.18);
    border: 1.5px solid rgba(253, 224, 71, 0.8);
    box-shadow: 0 0 16px rgba(246, 196, 83, 0.4);
  }

  .podium-prize-tag.silver {
    color: #7dd3fc;
    border: 1px solid rgba(56, 189, 248, 0.38);
  }

  .podium-prize-tag.bronze {
    font-size: 11px;
    color: #d97706;
    border: 1px solid rgba(217, 119, 6, 0.32);
  }

  /* Winged Esports Crest Emblem Area — Graduated by Rank */
  .podium-crest-stage {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 2px 0;
  }

  .podium-crest-halo-ring {
    position: absolute;
    width: 84px;
    height: 84px;
    border-radius: 50%;
    border: 2px dashed rgba(253, 224, 71, 0.78);
    box-shadow: 0 0 18px rgba(246, 196, 83, 0.35);
    animation: podiumHaloSpin 11s linear infinite;
    pointer-events: none;
  }

  .podium-crest-outer-ring {
    position: absolute;
    width: 102px;
    height: 102px;
    border-radius: 50%;
    border: 1px dotted rgba(245, 158, 11, 0.6);
    animation: podiumHaloSpin 18s linear infinite reverse;
    pointer-events: none;
  }

  .podium-pillar-card.rank-2 .podium-crest-halo-ring {
    width: 54px;
    height: 54px;
    border-width: 1px;
    border-color: rgba(56, 189, 248, 0.32);
    box-shadow: none;
    animation-duration: 24s;
  }

  /* Only Top 1 levitates & pulses intensely; Top 2 has subtle static glow; Top 3 is grounded */
  .podium-winged-svg {
    position: relative;
    z-index: 2;
  }

  .podium-pillar-card.rank-1 .podium-winged-svg {
    animation: podiumCrownPulse 2.8s ease-in-out infinite;
  }

  .podium-pillar-card.rank-2 .podium-winged-svg {
    filter: drop-shadow(0 0 8px rgba(56, 189, 248, 0.32));
  }

  .podium-pillar-card.rank-3 .podium-winged-svg {
    filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.45));
    opacity: 0.9;
  }

  .podium-team-identity-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-width: 0;
  }

  .podium-tag-shield {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    padding: 2px 7px;
    border-radius: 5px;
    letter-spacing: 0.06em;
    flex-shrink: 0;
  }

  .podium-tag-shield.gold {
    font-size: 12px;
    padding: 3px 9px;
    background: rgba(246, 196, 83, 0.26);
    border: 1.5px solid rgba(253, 224, 71, 0.88);
    color: #fde047;
    box-shadow: 0 0 12px rgba(246, 196, 83, 0.35);
  }

  .podium-tag-shield.silver {
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.45);
    color: #7dd3fc;
  }

  .podium-tag-shield.bronze {
    font-size: 10px;
    background: rgba(217, 119, 6, 0.12);
    border: 1px solid rgba(217, 119, 6, 0.38);
    color: #d97706;
  }

  .podium-team-name {
    font-size: 14.5px;
    font-weight: 800;
    color: #e2e8f0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .podium-pillar-card.rank-1 .podium-team-name {
    font-size: 19.5px;
    font-weight: 900;
    background: linear-gradient(180deg, #ffffff 0%, #fef08a 45%, #f59e0b 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 2px 14px rgba(253, 224, 71, 0.5));
  }

  .podium-pillar-card.rank-3 .podium-team-name {
    font-size: 13.5px;
    color: #cbd5e1;
  }

  /* Gamer Combat & MVP Telemetry Chips on Podium */
  .podium-gamer-telemetry-strip {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 2px;
  }

  .podium-stat-pill {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 800;
    padding: 2.5px 7px;
    border-radius: 5px;
    background: rgba(4, 8, 18, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.2);
    color: #94a3b8;
    white-space: nowrap;
  }

  .podium-stat-pill.mvp-gold {
    font-size: 10px;
    padding: 3px 9px;
    border-color: rgba(253, 224, 71, 0.68);
    color: #fef08a;
    background: linear-gradient(135deg, rgba(246, 196, 83, 0.22), rgba(15, 23, 42, 0.9));
    box-shadow: 0 0 12px rgba(246, 196, 83, 0.22);
  }

  /* 3D Stepped Stage Base at the bottom of each Podium Card (52px vs 32px vs 22px) */
  .podium-3d-step-base {
    position: relative;
    z-index: 2;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 14px;
    box-sizing: border-box;
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    letter-spacing: 0.08em;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
  }

  .podium-3d-step-base.rank-1 {
    height: 52px;
    font-size: 11px;
    background:
      linear-gradient(90deg, rgba(246, 196, 83, 0.38) 0%, rgba(253, 224, 71, 0.22) 50%, rgba(246, 196, 83, 0.38) 100%);
    color: #fef08a;
    border-top: 1.5px solid rgba(253, 224, 71, 0.65);
    box-shadow: inset 0 3px 14px rgba(253, 224, 71, 0.32);
  }

  .podium-3d-step-base.rank-2 {
    height: 32px;
    background:
      linear-gradient(90deg, rgba(56, 189, 248, 0.18) 0%, rgba(15, 23, 42, 0.85) 50%, rgba(56, 189, 248, 0.18) 100%);
    color: #7dd3fc;
  }

  .podium-3d-step-base.rank-3 {
    height: 22px;
    font-size: 8.5px;
    background: rgba(24, 16, 11, 0.85);
    color: #b45309;
    border-top-color: rgba(217, 119, 6, 0.22);
  }

  .podium-team-source {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
  }

  /* ==========================================================================
     HƯỚNG D: HIỆU ỨNG LỄ ĐĂNG QUANG TỰ ĐỘNG (VICTORY CEREMONY OVERLAY)
     ========================================================================== */
  @keyframes ceremonyRaysRotate {
    0% {
      transform: translate(-50%, -50%) rotate(0deg);
    }
    100% {
      transform: translate(-50%, -50%) rotate(360deg);
    }
  }

  @keyframes ceremonyTrophyFloat {
    0%, 100% {
      transform: translateY(0) scale(1);
    }
    50% {
      transform: translateY(-6px) scale(1.04);
    }
  }

  @keyframes ceremonyGoldPulse {
    0%, 100% {
      box-shadow:
        0 20px 60px rgba(0, 0, 0, 0.85),
        0 0 36px rgba(246, 196, 83, 0.32),
        inset 0 1px 0 rgba(255, 255, 255, 0.2);
    }
    50% {
      box-shadow:
        0 24px 70px rgba(0, 0, 0, 0.9),
        0 0 54px rgba(246, 196, 83, 0.55),
        inset 0 1px 0 rgba(255, 255, 255, 0.35);
    }
  }

  .ceremony-overlay-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100000;
    background:
      radial-gradient(circle at 50% 24%, rgba(246, 196, 83, 0.22), transparent 52%),
      radial-gradient(circle at 20% 75%, rgba(0, 242, 254, 0.12), transparent 45%),
      radial-gradient(circle at 80% 75%, rgba(168, 85, 247, 0.14), transparent 45%),
      rgba(2, 5, 13, 0.88);
    backdrop-filter: blur(12px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    overflow-y: auto;
  }

  .ceremony-stage-modal {
    position: relative;
    width: 100%;
    max-width: 980px;
    border-radius: 20px;
    background:
      radial-gradient(circle at 50% 0%, rgba(246, 196, 83, 0.26), transparent 58%),
      linear-gradient(180deg, rgba(16, 20, 38, 0.97) 0%, rgba(6, 10, 22, 0.99) 100%);
    border: 1.5px solid rgba(246, 196, 83, 0.78);
    padding: 26px 28px 22px;
    overflow: hidden;
    animation: ceremonyGoldPulse 3.6s ease-in-out infinite;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .ceremony-rotating-rays {
    position: absolute;
    top: 18%;
    left: 50%;
    width: 680px;
    height: 680px;
    background: conic-gradient(
      from 0deg,
      transparent 0deg,
      rgba(246, 196, 83, 0.12) 15deg,
      transparent 30deg,
      transparent 60deg,
      rgba(246, 196, 83, 0.1) 75deg,
      transparent 90deg,
      transparent 120deg,
      rgba(246, 196, 83, 0.12) 135deg,
      transparent 150deg,
      transparent 180deg,
      rgba(246, 196, 83, 0.12) 195deg,
      transparent 210deg,
      transparent 240deg,
      rgba(246, 196, 83, 0.1) 255deg,
      transparent 270deg,
      transparent 300deg,
      rgba(246, 196, 83, 0.12) 315deg,
      transparent 330deg
    );
    border-radius: 50%;
    pointer-events: none;
    animation: ceremonyRaysRotate 28s linear infinite;
    z-index: 0;
  }

  .ceremony-hero-top {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }

  .ceremony-kicker-ribbon {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 14px;
    border-radius: 999px;
    background: linear-gradient(135deg, rgba(246, 196, 83, 0.24), rgba(245, 158, 11, 0.16));
    border: 1px solid rgba(246, 196, 83, 0.65);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: 0.12em;
    color: #fde047;
    text-transform: uppercase;
  }

  .ceremony-trophy-medallion {
    width: 78px;
    height: 78px;
    border-radius: 22px;
    background:
      radial-gradient(circle at 50% 30%, rgba(253, 224, 71, 0.35), rgba(245, 158, 11, 0.12));
    border: 1.5px solid rgba(246, 196, 83, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 40px;
    box-shadow:
      0 0 32px rgba(246, 196, 83, 0.45),
      inset 0 0 18px rgba(246, 196, 83, 0.25);
    animation: ceremonyTrophyFloat 3s ease-in-out infinite;
    margin: 4px 0 2px;
  }

  .ceremony-champion-headline {
    font-size: 28px;
    font-weight: 900;
    letter-spacing: 0.03em;
    background: linear-gradient(180deg, #ffffff 0%, #fde68a 48%, #f59e0b 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    text-shadow: 0 4px 24px rgba(246, 196, 83, 0.35);
    line-height: 1.15;
  }

  .ceremony-champion-accolades {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 2px;
  }

  .ceremony-accolade-pill {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    padding: 4px 11px;
    border-radius: 7px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(246, 196, 83, 0.4);
    color: #fde68a;
  }

  /* 3D Stepped Podium Stage inside Ceremony Modal */
  .ceremony-3d-podium-stage {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: 1fr 1.18fr 1fr;
    gap: 16px;
    align-items: end;
    padding-top: 8px;
  }

  @media (max-width: 820px) {
    .ceremony-3d-podium-stage {
      grid-template-columns: 1fr;
    }
  }

  .ceremony-podium-column {
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    overflow: hidden;
    background: rgba(9, 15, 30, 0.92);
    border: 1.5px solid rgba(148, 163, 184, 0.35);
    transition: transform 0.22s ease;
  }

  .ceremony-podium-column:hover {
    transform: translateY(-4px);
  }

  .ceremony-podium-column.gold {
    border-color: rgba(246, 196, 83, 0.92);
    background:
      radial-gradient(circle at 50% 0%, rgba(246, 196, 83, 0.25), transparent 72%),
      linear-gradient(180deg, rgba(28, 23, 10, 0.96) 0%, rgba(9, 14, 28, 0.99) 100%);
    box-shadow:
      0 18px 42px rgba(0, 0, 0, 0.75),
      0 0 30px rgba(246, 196, 83, 0.26);
  }

  .ceremony-podium-column.silver {
    border-color: rgba(56, 189, 248, 0.55);
    background:
      radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.16), transparent 72%),
      linear-gradient(180deg, rgba(14, 24, 44, 0.95) 0%, rgba(8, 13, 26, 0.99) 100%);
  }

  .ceremony-podium-column.bronze {
    border-color: rgba(217, 119, 6, 0.65);
    background:
      radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16), transparent 72%),
      linear-gradient(180deg, rgba(26, 18, 12, 0.95) 0%, rgba(8, 13, 26, 0.99) 100%);
  }

  .ceremony-podium-body {
    padding: 16px 16px 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }

  .ceremony-podium-column.gold .ceremony-podium-body {
    padding: 20px 18px 18px;
  }

  .ceremony-team-crest {
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 900;
    padding: 5px 12px;
    border-radius: 8px;
    background: rgba(0, 242, 254, 0.14);
    border: 1px solid rgba(0, 242, 254, 0.4);
    color: #00f2fe;
    letter-spacing: 0.06em;
  }

  .ceremony-podium-column.gold .ceremony-team-crest {
    background: rgba(246, 196, 83, 0.22);
    border-color: rgba(246, 196, 83, 0.75);
    color: #fde047;
    font-size: 14px;
  }

  .ceremony-team-title {
    font-size: 16px;
    font-weight: 900;
    color: #f8fafc;
    line-height: 1.25;
  }

  .ceremony-podium-column.gold .ceremony-team-title {
    font-size: 18.5px;
    color: #fde68a;
  }

  .ceremony-step-pedestal-base {
    width: 100%;
    padding: 10px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-weight: 900;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }

  .ceremony-podium-column.gold .ceremony-step-pedestal-base {
    height: 54px;
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.28), rgba(245, 158, 11, 0.18));
    color: #fde047;
  }

  .ceremony-podium-column.silver .ceremony-step-pedestal-base {
    height: 42px;
    background: linear-gradient(90deg, rgba(56, 189, 248, 0.2), rgba(148, 163, 184, 0.14));
    color: #38bdf8;
  }

  .ceremony-podium-column.bronze .ceremony-step-pedestal-base {
    height: 36px;
    background: linear-gradient(90deg, rgba(217, 119, 6, 0.22), rgba(180, 83, 9, 0.14));
    color: #fbbf24;
  }

  .ceremony-footer-actions {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid rgba(246, 196, 83, 0.22);
  }

  .ceremony-launch-btn {
    padding: 6px 12px;
    border-radius: 8px;
    border: 1px solid rgba(246, 196, 83, 0.65);
    background: linear-gradient(135deg, rgba(246, 196, 83, 0.22), rgba(245, 158, 11, 0.16));
    color: #fde047;
    font-size: 11px;
    font-weight: 900;
    cursor: pointer;
    transition: all 0.18s ease;
    white-space: nowrap;
    box-shadow: 0 0 14px rgba(246, 196, 83, 0.18);
  }

  .ceremony-launch-btn:hover {
    background: linear-gradient(135deg, rgba(246, 196, 83, 0.35), rgba(245, 158, 11, 0.28));
    color: #ffffff;
    box-shadow: 0 0 20px rgba(246, 196, 83, 0.35);
  }

  /* ==========================================================================
     LAYOUT 2: 🌲 FRAMELESS VERTICAL BINARY TREE
     ========================================================================== */
  .frameless-tree-container {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 0;
    width: 100%;
  }

  .ft-round-ribbon {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-bottom: 10px;
  }

  .ft-round-ribbon::before,
  .ft-round-ribbon::after {
    content: '';
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(0, 242, 254, 0.32), transparent);
  }

  .ft-round-pill {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: 0.08em;
    padding: 4px 14px;
    border-radius: 999px;
    background: rgba(8, 15, 30, 0.9);
    border: 1px solid rgba(0, 242, 254, 0.42);
    color: #00f2fe;
    text-transform: uppercase;
  }

  .ft-round-pill.gold {
    border-color: rgba(246, 196, 83, 0.65);
    color: #f6c453;
    background: rgba(24, 20, 10, 0.92);
  }

  .ft-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }

  .ft-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 32px;
    align-items: start;
  }

  .ft-slot-centered {
    width: 100%;
    max-width: 360px;
    margin: 0 auto;
  }

  .ft-r16-pair-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px;
    border-radius: 10px;
    background: rgba(7, 13, 26, 0.55);
    border: 1px dashed rgba(0, 242, 254, 0.22);
  }

  .ft-connector-svg-wrap {
    width: 100%;
    height: 36px;
    pointer-events: none;
  }

  .ft-finals-split {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    gap: 24px;
    max-width: 880px;
    width: 100%;
    margin: 0 auto;
    align-items: center;
  }

  @media (max-width: 900px) {
    .ft-grid-4,
    .ft-grid-2,
    .ft-finals-split {
      grid-template-columns: 1fr;
    }
  }

  /* ==========================================================================
     STAGE 3: ESPORTS ARENA SHOWDOWN MODAL + TÍCH HỢP NHÓM CHAT KÍN 11 THÀNH VIÊN
     ========================================================================== */
  .esports-arena-modal {
    max-width: 1180px !important;
    width: 96% !important;
    max-height: calc(100vh - 48px) !important;
    margin: 0 !important;
    padding: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    overflow: hidden !important;
    border-radius: 16px !important;
    border: 1px solid rgba(0, 242, 254, 0.42) !important;
    background:
      radial-gradient(circle at 18% 18%, rgba(246, 196, 83, 0.12), transparent 44%),
      radial-gradient(circle at 82% 20%, rgba(0, 242, 254, 0.12), transparent 45%),
      linear-gradient(180deg, #070d1d 0%, #040813 100%) !important;
    box-shadow:
      0 28px 80px rgba(0, 0, 0, 0.88),
      0 0 40px rgba(0, 242, 254, 0.18),
      inset 0 1px 0 rgba(255, 255, 255, 0.16) !important;
  }

  .arena-split-workspace {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.38fr) 370px;
    overflow: hidden;
  }

  @media (max-width: 980px) {
    .arena-split-workspace {
      grid-template-columns: 1fr;
      overflow-y: auto;
    }
  }

  /* CỘT PHẢI: NHÓM CHAT NHANH KÍN TỰ ĐỘNG (10 THÀNH VIÊN 2 ĐỘI + OPERATOR = 11 NGƯỜI) */
  .arena-quick-chat-dock {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid rgba(148, 163, 184, 0.18);
    background: rgba(5, 9, 20, 0.72);
  }

  .arena-chat-header {
    padding: 10px 14px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .arena-chat-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .arena-chat-title {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    color: #00f2fe;
    letter-spacing: 0.04em;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .arena-chat-online-pill {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.16);
    border: 1px solid rgba(16, 185, 129, 0.45);
    color: #34d399;
    white-space: nowrap;
  }

  .arena-chat-roster-strip {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
  }

  /* Thanh cấp ID Phòng & Mật Khẩu Lobby tích hợp trực tiếp trong nhóm chat của trận đấu */
  .arena-inline-lobby-bar {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
    padding: 6px 8px;
    border-radius: 7px;
    background: rgba(4, 8, 18, 0.85);
    border: 1px solid rgba(0, 242, 254, 0.26);
  }

  .arena-lobby-mini-input {
    width: 96px;
    background: rgba(9, 15, 30, 0.95);
    border: 1px solid rgba(148, 163, 184, 0.3);
    border-radius: 5px;
    padding: 3.5px 7px;
    color: #00f2fe;
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 800;
    outline: none;
  }

  .arena-lobby-mini-input:focus {
    border-color: #00f2fe;
  }

  .arena-lobby-mini-input.pass {
    width: 86px;
    color: #fde047;
  }

  .arena-lobby-mini-btn {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 4px 8px;
    border-radius: 5px;
    cursor: pointer;
    border: 1px solid rgba(0, 242, 254, 0.6);
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.22), rgba(37, 99, 235, 0.26));
    color: #00f2fe;
    white-space: nowrap;
    clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
    transition: all 0.15s ease;
  }

  .arena-lobby-mini-btn:hover {
    background: linear-gradient(135deg, #00f2fe, #38bdf8);
    color: #040812;
  }

  .arena-roster-badge {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 800;
    padding: 1.5px 6px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .arena-roster-badge.op {
    background: rgba(246, 196, 83, 0.16);
    color: #fde047;
    border: 1px solid rgba(246, 196, 83, 0.4);
  }

  .arena-roster-badge.team-a {
    background: rgba(0, 242, 254, 0.12);
    color: #00f2fe;
    border: 1px solid rgba(0, 242, 254, 0.3);
  }

  .arena-roster-badge.team-b {
    background: rgba(192, 132, 252, 0.14);
    color: #d8b4fe;
    border: 1px solid rgba(192, 132, 252, 0.32);
  }

  .arena-chat-messages {
    flex: 1;
    min-height: 180px;
    max-height: 290px;
    overflow-y: auto;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .arena-chat-msg {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 7px 10px;
    border-radius: 8px;
    font-size: 11.5px;
    line-height: 1.38;
  }

  .arena-chat-msg.role-system {
    background: rgba(15, 23, 42, 0.78);
    border-left: 2.5px solid #38bdf8;
    color: #cbd5e1;
  }

  .arena-chat-msg.role-operator {
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.16), rgba(15, 23, 42, 0.88));
    border-left: 3px solid #fde047;
    color: #f8fafc;
  }

  .arena-chat-msg.role-team-a {
    background: rgba(0, 242, 254, 0.09);
    border-left: 2.5px solid #00f2fe;
    color: #e2e8f0;
  }

  .arena-chat-msg.role-team-b {
    background: rgba(192, 132, 252, 0.1);
    border-left: 2.5px solid #c084fc;
    color: #e2e8f0;
  }

  .arena-chat-msg-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
  }

  .arena-chat-quick-chips {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
    padding: 7px 12px;
    border-top: 1px solid rgba(148, 163, 184, 0.14);
  }

  .arena-quick-chip-btn {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
    padding: 3.5px 8px;
    border-radius: 5px;
    border: 1px solid rgba(0, 242, 254, 0.32);
    background: rgba(11, 19, 36, 0.9);
    color: #7dd3fc;
    cursor: pointer;
    transition: all 0.15s ease;
    clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
  }

  .arena-quick-chip-btn:hover {
    background: rgba(0, 242, 254, 0.2);
    border-color: #00f2fe;
    color: #ffffff;
  }

  .arena-chat-input-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px 10px;
    border-top: 1px solid rgba(148, 163, 184, 0.14);
  }

  .arena-chat-input {
    flex: 1;
    min-width: 0;
    background: rgba(4, 8, 18, 0.92);
    border: 1px solid rgba(0, 242, 254, 0.35);
    border-radius: 6px;
    padding: 6.5px 10px;
    color: #f8fafc;
    font-size: 11.5px;
    outline: none;
  }

  .arena-chat-input:focus {
    border-color: #00f2fe;
    box-shadow: 0 0 10px rgba(0, 242, 254, 0.22);
  }

  .arena-chat-send-btn {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    padding: 6.5px 12px;
    border-radius: 6px;
    border: 1px solid rgba(0, 242, 254, 0.75);
    background: linear-gradient(135deg, #00f2fe, #38bdf8);
    color: #040812;
    cursor: pointer;
    white-space: nowrap;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .arena-top-ribbon {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 18px;
    background:
      linear-gradient(90deg, rgba(0, 242, 254, 0.14) 0%, rgba(15, 23, 42, 0.9) 50%, rgba(246, 196, 83, 0.14) 100%);
    border-bottom: 1px solid rgba(0, 242, 254, 0.26);
  }

  .arena-ribbon-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .arena-kicker-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .arena-mode-pill {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 7px;
    border-radius: 4px;
    background: linear-gradient(135deg, #00f2fe, #3b82f6);
    color: #030712;
    letter-spacing: 0.06em;
    clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
  }

  .arena-map-tag {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
  }

  .arena-match-title {
    font-size: 16px;
    font-weight: 900;
    color: #f8fafc;
    letter-spacing: 0.02em;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .arena-close-btn {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: rgba(15, 23, 42, 0.85);
    color: #cbd5e1;
    font-size: 14px;
    font-weight: 800;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.16s ease;
  }

  .arena-close-btn:hover {
    border-color: #ef4444;
    background: rgba(239, 68, 68, 0.2);
    color: #fecaca;
  }

  .arena-body-content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 20px 12px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  /* Khử khung hộp bao quanh khu vực VS (.arena-vs-stage) để 2 màn hình 16:9 là khung chính duy nhất */
  .arena-vs-stage {
    position: relative;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 14px;
    padding: 0;
    border-radius: 0;
    background: transparent;
    border: none;
    box-shadow: none;
  }

  @media (max-width: 720px) {
    .arena-vs-stage {
      grid-template-columns: 1fr;
    }
  }

  .arena-team-wing {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    width: 100%;
    aspect-ratio: 16 / 9;
    box-sizing: border-box;
    padding: 11px 13px;
    border-radius: 10px;
    background: rgba(8, 15, 30, 0.92);
    border: 1.5px solid rgba(148, 163, 184, 0.28);
    overflow: hidden;
    transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
  }

  .arena-team-wing.has-evidence-bg {
    border-color: rgba(0, 242, 254, 0.52);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
  }

  .arena-team-wing.right.has-evidence-bg {
    border-color: rgba(192, 132, 252, 0.52);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.65);
  }

  .arena-team-wing.is-winner {
    border: 2px solid rgba(246, 196, 83, 0.9);
    box-shadow:
      0 0 24px rgba(246, 196, 83, 0.24),
      inset 0 1px 0 rgba(255, 255, 255, 0.2);
  }

  .arena-team-wing.is-loser {
    border: 1.5px solid rgba(239, 68, 68, 0.45);
  }

  /* LỚP ẢNH NỀN TỈ LỆ 16:9 VỪA KHÍT 100% VỚI ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI CỦA ĐỘI TRƯỞNG */
  .wing-evidence-bg-layer {
    position: absolute;
    inset: 0;
    background-size: 100% 100%;
    background-position: center;
    background-repeat: no-repeat;
    z-index: 0;
    opacity: 0.78;
    filter: saturate(1.12) contrast(1.05);
    transition: opacity 0.22s ease, transform 0.26s ease;
    pointer-events: none;
  }

  .arena-team-wing:hover .wing-evidence-bg-layer {
    opacity: 0.92;
  }

  .wing-evidence-scrim-layer {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(
      180deg,
      rgba(3, 7, 18, 0.94) 0%,
      rgba(3, 7, 18, 0.58) 34%,
      rgba(3, 7, 18, 0.12) 66%,
      rgba(3, 7, 18, 0.62) 100%
    );
    pointer-events: none;
  }

  .wing-foreground-content {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 100%;
  }

  /* NÚT KÍNH LÚP Ở GÓC DƯỚI Ô ĐỘI ĐỂ MỞ ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI LÊN XEM RÕ */
  .wing-corner-zoom-btn {
    position: absolute;
    bottom: 10px;
    right: 10px;
    z-index: 5;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    border: 1.5px solid rgba(0, 242, 254, 0.65);
    background: rgba(5, 11, 24, 0.92);
    color: #00f2fe;
    font-size: 15px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow:
      0 6px 16px rgba(0, 0, 0, 0.78),
      0 0 12px rgba(0, 242, 254, 0.28);
    transition: transform 0.16s ease, background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
  }

  .arena-team-wing.right .wing-corner-zoom-btn {
    right: auto;
    left: 10px;
    border-color: rgba(192, 132, 252, 0.65);
    color: #c084fc;
    box-shadow:
      0 6px 16px rgba(0, 0, 0, 0.78),
      0 0 12px rgba(192, 132, 252, 0.28);
  }

  .wing-corner-zoom-btn:hover {
    transform: scale(1.1);
    background: linear-gradient(135deg, #fde047, #f59e0b);
    border-color: #fef08a;
    color: #040812;
    box-shadow: 0 0 16px rgba(246, 196, 83, 0.75);
  }

  /* MODAL LIGHTBOX XEM ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI CỦA ĐỘI TRƯỞNG KHI BẤM KÍNH LÚP */
  .captain-shot-lightbox-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100020;
    background: rgba(2, 6, 15, 0.88);
    backdrop-filter: blur(10px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .captain-shot-lightbox-box {
    width: min(880px, 95vw);
    background: linear-gradient(180deg, rgba(11, 19, 38, 0.98) 0%, rgba(5, 9, 20, 0.99) 100%);
    border: 1.5px solid rgba(0, 242, 254, 0.55);
    border-radius: 14px;
    box-shadow:
      0 24px 64px rgba(0, 0, 0, 0.92),
      0 0 36px rgba(0, 242, 254, 0.22);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .captain-shot-lightbox-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    background: rgba(5, 10, 22, 0.95);
    border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  }

  .captain-shot-lightbox-tabs {
    display: inline-flex;
    gap: 6px;
  }

  .captain-shot-tab-btn {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    padding: 5px 11px;
    border-radius: 7px;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: rgba(15, 23, 42, 0.85);
    color: #cbd5e1;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .captain-shot-tab-btn.active {
    border-color: #00f2fe;
    background: rgba(0, 242, 254, 0.2);
    color: #00f2fe;
  }

  .captain-shot-frame {
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #030712;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .captain-shot-frame img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  /* Khử hộp lồng trong 2 ô đội 16:9 (.arena-wing-top): hiển thị trực tiếp trên lớp gradient đầu ảnh nên tên đội không bị cắt '...' */
  .arena-wing-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding: 0;
    border-radius: 0;
    background: transparent;
    border: none;
    backdrop-filter: none;
    box-shadow: none;
  }

  .arena-team-wing.right .arena-wing-top {
    flex-direction: row-reverse;
  }

  .arena-team-identity {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }

  .arena-team-wing.right .arena-team-identity {
    flex-direction: row-reverse;
    text-align: right;
  }

  .arena-crest-shield {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    flex-shrink: 0;
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.24), rgba(59, 130, 246, 0.2));
    border: 1.5px solid rgba(0, 242, 254, 0.6);
    color: #00f2fe;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.65);
    clip-path: polygon(18% 0%, 82% 0%, 100% 18%, 100% 82%, 50% 100%, 0% 82%, 0% 18%);
  }

  .arena-team-wing.right .arena-crest-shield {
    background: linear-gradient(135deg, rgba(192, 132, 252, 0.24), rgba(126, 34, 206, 0.2));
    border-color: rgba(192, 132, 252, 0.6);
    color: #e9d5ff;
  }

  .arena-team-wing.is-winner .arena-crest-shield {
    background: linear-gradient(135deg, #f6c453, #d97706);
    border-color: #fde68a;
    color: #050914;
    box-shadow: 0 0 14px rgba(246, 196, 83, 0.45);
  }

  .arena-team-wing.is-loser .arena-crest-shield {
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.22), rgba(30, 41, 59, 0.9));
    border-color: rgba(239, 68, 68, 0.45);
    color: #fca5a5;
  }

  .arena-team-titles {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .arena-seed-chip {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 800;
    color: #00f2fe;
    letter-spacing: 0.04em;
    white-space: nowrap;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
  }

  .arena-team-wing.right .arena-seed-chip {
    color: #d8b4fe;
  }

  .arena-team-name {
    font-size: 14px;
    font-weight: 900;
    color: #ffffff;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.98);
  }

  .arena-captain-line {
    font-size: 10px;
    color: #e2e8f0;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95);
  }

  .arena-outcome-stamp {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 3.5px 8px;
    border-radius: 6px;
    font-family: var(--font-mono);
    flex-shrink: 0;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .arena-outcome-stamp.victory {
    background: linear-gradient(135deg, #f6c453 0%, #f59e0b 60%, #10b981 100%);
    border: 1.5px solid #fef08a;
    color: #040812;
    box-shadow: 0 0 14px rgba(246, 196, 83, 0.5);
  }

  .arena-outcome-stamp.defeat {
    background: linear-gradient(135deg, rgba(127, 29, 29, 0.92), rgba(30, 41, 59, 0.95));
    border: 1px solid rgba(248, 113, 113, 0.65);
    color: #fca5a5;
  }

  .arena-outcome-stamp.live {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.25), rgba(37, 99, 235, 0.35));
    border: 1px solid #00f2fe;
    color: #00f2fe;
  }

  .arena-outcome-stamp.dispute {
    background: linear-gradient(135deg, rgba(220, 38, 38, 0.42), rgba(217, 119, 6, 0.42));
    border: 1px solid #f59e0b;
    color: #fde047;
  }

  .arena-outcome-stamp.ready {
    background: rgba(15, 23, 42, 0.92);
    border: 1px solid rgba(52, 211, 153, 0.55);
    color: #34d399;
  }

  .stamp-main-word {
    font-size: 9.5px;
    font-weight: 900;
    letter-spacing: 0.06em;
    line-height: 1.1;
  }

  .stamp-sub-word {
    font-size: 7.5px;
    font-weight: 800;
    letter-spacing: 0.04em;
    opacity: 0.92;
  }

  .arena-wing-combat-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .combat-stat-cell {
    background: rgba(4, 9, 20, 0.72);
    border: 1px solid rgba(148, 163, 184, 0.14);
    border-radius: 6px;
    padding: 4px 7px;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .arena-team-wing.right .combat-stat-cell {
    text-align: right;
  }

  .combat-stat-label {
    font-size: 9px;
    font-weight: 700;
    color: #64748b;
    text-transform: uppercase;
  }

  .combat-stat-val {
    font-family: var(--font-mono);
    font-size: 12px;
    font-weight: 800;
    color: #e2e8f0;
  }

  .arena-vs-center-column {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 92px;
  }

  .arena-vs-medallion {
    width: 52px;
    height: 52px;
    border-radius: 13px;
    transform: rotate(45deg);
    background: linear-gradient(135deg, rgba(246, 196, 83, 0.22), rgba(0, 242, 254, 0.2));
    border: 1.5px solid rgba(246, 196, 83, 0.65);
    box-shadow:
      0 0 20px rgba(246, 196, 83, 0.25),
      inset 0 0 10px rgba(0, 242, 254, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .arena-vs-medallion-inner {
    transform: rotate(-45deg);
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1;
  }

  .arena-vs-swords {
    font-size: 12px;
  }

  .arena-vs-text {
    font-family: var(--font-mono);
    font-size: 13.5px;
    font-weight: 900;
    color: #f8fafc;
    letter-spacing: 0.06em;
  }

  .arena-Bo1-pill {
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 900;
    padding: 0;
    border-radius: 0;
    background: transparent;
    border: none;
    color: #f6c453;
    letter-spacing: 0.06em;
    white-space: nowrap;
  }

  .arena-duration-pill {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 700;
    color: #94a3b8;
    white-space: nowrap;
  }

  .arena-kill-clash-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 14px;
    border-radius: 10px;
    background: rgba(8, 14, 28, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.18);
  }

  .kill-clash-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 800;
  }

  .kill-clash-track {
    width: 100%;
    height: 9px;
    border-radius: 999px;
    background: rgba(30, 41, 59, 0.9);
    overflow: hidden;
    display: flex;
    gap: 2px;
  }

  .kill-bar-a {
    height: 100%;
    background: linear-gradient(90deg, #00f2fe, #f6c453);
    border-radius: 999px 0 0 999px;
    transition: width 0.35s ease;
  }

  .kill-bar-b {
    height: 100%;
    background: linear-gradient(90deg, #f43f5e, #a855f7);
    border-radius: 0 999px 999px 0;
    transition: width 0.35s ease;
  }

  .arena-telemetry-grid {
    display: grid;
    grid-template-columns: 1.2fr 1fr;
    gap: 14px;
  }

  @media (max-width: 720px) {
    .arena-telemetry-grid {
      grid-template-columns: 1fr;
    }
  }

  .arena-panel-box {
    padding: 10px 13px;
    border-radius: 10px;
    background: rgba(8, 14, 28, 0.86);
    border: 1px solid rgba(0, 242, 254, 0.2);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .arena-panel-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    color: #00f2fe;
    letter-spacing: 0.05em;
    padding-bottom: 5px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  }

  .arena-objective-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4.5px 9px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.05);
    font-size: 11.5px;
  }

  .arena-mvp-highlight {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 10px;
    border-radius: 7px;
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.18), rgba(15, 23, 42, 0.85));
    border: 1px solid rgba(246, 196, 83, 0.45);
  }

  .arena-footer-bar {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: nowrap;
    gap: 10px;
    padding: 10px 20px;
    background: rgba(4, 8, 18, 0.96);
    border-top: 1px solid rgba(148, 163, 184, 0.18);
  }

  .arena-footer-left-actions {
    display: flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 8px;
    min-width: 0;
  }

  /* Hệ thống nút bấm Cyber Esports HUD đồng bộ phong cách giao diện (1 hàng ngang gọn gàng) */
  .arena-hud-action-btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 7px 13px;
    border-radius: 7px;
    cursor: pointer;
    white-space: nowrap;
    text-transform: uppercase;
    transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }

  .arena-hud-action-btn.cyan {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.22) 0%, rgba(37, 99, 235, 0.28) 100%);
    border: 1.5px solid rgba(0, 242, 254, 0.72);
    color: #00f2fe;
    box-shadow:
      0 4px 14px rgba(0, 0, 0, 0.55),
      0 0 14px rgba(0, 242, 254, 0.18),
      inset 0 1px 0 rgba(255, 255, 255, 0.15);
  }

  .arena-hud-action-btn.cyan:hover {
    transform: translateY(-1.5px);
    background: linear-gradient(135deg, #00f2fe 0%, #38bdf8 100%);
    color: #040812;
    border-color: #ffffff;
    box-shadow: 0 0 22px rgba(0, 242, 254, 0.55);
  }

  .arena-hud-action-btn.slate {
    background: linear-gradient(135deg, rgba(15, 23, 42, 0.92) 0%, rgba(8, 14, 28, 0.96) 100%);
    border: 1.5px solid rgba(148, 163, 184, 0.42);
    color: #e2e8f0;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  }

  .arena-hud-action-btn.slate:hover {
    transform: translateY(-1.5px);
    border-color: #00f2fe;
    color: #ffffff;
    background: rgba(0, 242, 254, 0.14);
    box-shadow: 0 0 16px rgba(0, 242, 254, 0.25);
  }

  .arena-hud-action-btn.crimson {
    background: linear-gradient(135deg, rgba(239, 68, 68, 0.28) 0%, rgba(185, 28, 28, 0.36) 100%);
    border: 1.5px solid rgba(248, 113, 113, 0.82);
    color: #fecaca;
    box-shadow:
      0 4px 14px rgba(0, 0, 0, 0.6),
      0 0 16px rgba(239, 68, 68, 0.28);
  }

  .arena-hud-action-btn.crimson:hover {
    transform: translateY(-1.5px);
    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
    color: #ffffff;
    border-color: #fef2f2;
    box-shadow: 0 0 24px rgba(239, 68, 68, 0.65);
  }

  .arena-hud-action-btn.ghost {
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.32);
    color: #94a3b8;
    padding: 7px 14px;
  }

  .arena-hud-action-btn.ghost:hover {
    border-color: rgba(248, 113, 113, 0.65);
    color: #fecaca;
    background: rgba(239, 68, 68, 0.16);
  }
`;

function buildCaptainResultScreenshotDataUri(params: {
  matchId: string;
  side: 'A' | 'B';
  teamTag: string;
  teamName: string;
  oppTag: string;
  captainName: string;
  kills: number;
  oppKills: number;
  gold: string;
  towers: number;
  duration: string;
  isVictoryClaim: boolean;
  isDisputeConflict: boolean;
}): string {
  const {
    matchId,
    side,
    teamTag,
    teamName,
    oppTag,
    captainName,
    kills,
    oppKills,
    gold,
    towers,
    duration,
    isVictoryClaim,
    isDisputeConflict,
  } = params;

  const bannerColor = isDisputeConflict
    ? '#ef4444'
    : isVictoryClaim
      ? '#fde047'
      : '#94a3b8';
  const accentColor = side === 'A' ? '#00f2fe' : '#c084fc';
  const bannerTitle = isDisputeConflict
    ? 'VICTORY (GAME 2 • SAI TIMESTAMP 19:18)'
    : isVictoryClaim
      ? 'VICTORY • BẢNG KẾT QUẢ TRẬN ĐẤU'
      : 'DEFEAT • BẢNG KẾT QUẢ TRẬN ĐẤU';
  const ocrStamp = isDisputeConflict
    ? 'OCR ALERT: WRONG TIMESTAMP'
    : 'MATCH COMPANION OCR VERIFIED';

  const safeName = teamName.replace(/&/g, 'and').replace(/</g, '').replace(/>/g, '');
  const safeCap = captainName.replace(/&/g, 'and').replace(/</g, '').replace(/>/g, '');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#071126"/>
        <stop offset="50%" stop-color="#0d1e3d"/>
        <stop offset="100%" stop-color="#040814"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="22%" r="65%">
        <stop offset="0%" stop-color="${bannerColor}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#040814" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="640" height="360" fill="url(#bg)"/>
    <rect width="640" height="360" fill="url(#glow)"/>
    <g stroke="${accentColor}" stroke-opacity="0.16" stroke-width="1">
      <line x1="0" y1="60" x2="640" y2="60"/>
      <line x1="0" y1="126" x2="640" y2="126"/>
      <line x1="0" y1="312" x2="640" y2="312"/>
      <line x1="330" y1="126" x2="330" y2="312"/>
    </g>
    <rect x="16" y="12" width="608" height="38" rx="6" fill="#050b18" fill-opacity="0.88" stroke="${bannerColor}" stroke-width="1.5"/>
    <text x="28" y="36" fill="${bannerColor}" font-family="monospace" font-size="14.5" font-weight="900">${bannerTitle}</text>
    <text x="612" y="35" text-anchor="end" fill="#e2e8f0" font-family="monospace" font-size="11.5" font-weight="700">#${matchId} • ⏱ ${duration}</text>

    <rect x="16" y="66" width="608" height="50" rx="6" fill="#09152b" fill-opacity="0.9" stroke="${accentColor}" stroke-opacity="0.5"/>
    <text x="28" y="97" fill="${accentColor}" font-family="monospace" font-size="19" font-weight="900">[${teamTag}] ${safeName}</text>
    <text x="610" y="98" text-anchor="end" fill="#fde047" font-family="monospace" font-size="21" font-weight="900">${kills} - ${oppKills} vs [${oppTag}]</text>

    <g font-family="monospace" font-size="11.5" font-weight="700">
      <rect x="18" y="136" width="298" height="30" rx="4" fill="#0b1933" stroke="${accentColor}" stroke-opacity="0.35"/>
      <text x="28" y="155" fill="#fef08a">★ ${safeCap}</text>
      <text x="306" y="155" text-anchor="end" fill="#34d399">8/1/9 • 13.4k</text>

      <rect x="18" y="172" width="298" height="28" rx="4" fill="#081326"/>
      <text x="28" y="190" fill="#cbd5e1">${teamTag}.Jungle</text>
      <text x="306" y="190" text-anchor="end" fill="#38bdf8">5/2/7 • 12.1k</text>

      <rect x="18" y="206" width="298" height="28" rx="4" fill="#081326"/>
      <text x="28" y="224" fill="#cbd5e1">${teamTag}.MidLane</text>
      <text x="306" y="224" text-anchor="end" fill="#38bdf8">3/2/11 • 11.2k</text>

      <rect x="18" y="240" width="298" height="28" rx="4" fill="#081326"/>
      <text x="28" y="258" fill="#cbd5e1">${teamTag}.Marksman</text>
      <text x="306" y="258" text-anchor="end" fill="#38bdf8">2/3/8 • 10.9k</text>

      <rect x="18" y="274" width="298" height="28" rx="4" fill="#081326"/>
      <text x="28" y="292" fill="#cbd5e1">${teamTag}.Support</text>
      <text x="306" y="292" text-anchor="end" fill="#38bdf8">0/3/14 • 8.8k</text>

      <rect x="342" y="136" width="280" height="166" rx="6" fill="#071021" stroke="${bannerColor}" stroke-opacity="0.45"/>
      <text x="358" y="164" fill="${bannerColor}" font-size="12.5" font-weight="900">BẢNG THÔNG SỐ KẾT THÚC</text>
      <text x="358" y="194" fill="#e2e8f0">• Tổng Hạ Gục: ${kills} Kills</text>
      <text x="358" y="220" fill="#fde047">• Tổng Kinh Tế: ${gold} Gold</text>
      <text x="358" y="246" fill="#38bdf8">• Phá Trụ Bảo Vệ: ${towers} / 9 Trụ</text>
      <text x="358" y="274" fill="#34d399">• Đội Trưởng Nộp: ${safeCap}</text>
    </g>

    <rect x="16" y="318" width="608" height="30" rx="5" fill="#030711" stroke="${bannerColor}" stroke-opacity="0.6"/>
    <text x="28" y="337" fill="${bannerColor}" font-family="monospace" font-size="11" font-weight="900">📸 ${ocrStamp}</text>
    <text x="612" y="337" text-anchor="end" fill="#94a3b8" font-family="monospace" font-size="10.5">SHA256: 8F92A..${teamTag} • 5/5 UID OK</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function TournamentBracketBoard({
  matches: externalMatches,
  selectedMatchId,
  onSelectMatch,
  onAdjudicateMatch,
  onManageLobby,
  onOpenThread,
  onOpenDispute,
  compact = false,
}: TournamentBracketBoardProps) {
  const [localMatches, setLocalMatches] = useState<BracketMatchItem[]>(externalMatches);
  useEffect(() => {
    setLocalMatches(externalMatches);
  }, [externalMatches]);
  const matches = localMatches;

  // Lưu ảnh chụp kết quả do Đội trưởng 2 đội gửi lên làm ảnh nền cho 2 ô đội trong Modal Chi Tiết
  const [captainEvidenceMap, setCaptainEvidenceMap] = useState<
    Record<string, { A?: string; B?: string }>
  >({});
  const [peekingEvidenceSide, setPeekingEvidenceSide] = useState<'A' | 'B' | 'BOTH' | null>(null);

  const handleAdjudicate = useCallback(
    (matchId: string, decision: MatchAdjudicationDecision) => {
      setLocalMatches((prev) => adjudicateAndCascadeMatches(prev, matchId, decision));
      // Khi trận đấu kết thúc, đảm bảo ảnh chụp kết quả của 2 đội trưởng được gắn làm nền cho 2 ô
      if (decision.nextStatus === 'FINAL' || decision.nextStatus === 'PROVISIONAL') {
        setCaptainEvidenceMap((prev) => ({
          ...prev,
          [matchId]: {
            A: prev[matchId]?.A || 'AUTO_GENERATED',
            B: prev[matchId]?.B || 'AUTO_GENERATED',
          },
        }));
      }
      if (onAdjudicateMatch) {
        onAdjudicateMatch(matchId, decision);
      }
    },
    [onAdjudicateMatch]
  );

  const [layoutMode, setLayoutMode] = useState<BracketLayoutMode>('BUTTERFLY_ARENA');
  const [nodeStyle] = useState<'SINGLE_TEAM' | 'MATCH_BOX'>('SINGLE_TEAM');
  const [scope, setScope] = useState<BracketScope>('ALL_16');
  const [mounted, setMounted] = useState(false);

  // Bước 2: Floating Portal Popover state
  const [hoveredPopover, setHoveredPopover] = useState<HoveredNodePopoverState | null>(null);

  // Bước 3: Clicked Popup Modal state
  const [popupMatchId, setPopupMatchId] = useState<string | null>(null);

  // Nhóm chat nhanh kín tự động cho từng trận đấu (10 thành viên của 2 đội + 1 Operator phụ trách = 11 thành viên)
  const [matchQuickChats, setMatchQuickChats] = useState<
    Record<
      string,
      Array<{
        id: string;
        sender: string;
        role: 'SYSTEM' | 'OPERATOR' | 'TEAM_A' | 'TEAM_B';
        time: string;
        text: string;
      }>
    >
  >({});
  const [quickChatInput, setQuickChatInput] = useState<string>('');
  const [matchLobbyCreds, setMatchLobbyCreds] = useState<
    Record<string, { roomId: string; password: string }>
  >({});

  // Auto-Fit 1 Khung Hình (= 100%) + Click Ấn Giữ Kết Hợp Con Lăn (Focal-Point Zoom đúng vị trí click) & Pan state
  const [isAutoFit, setIsAutoFit] = useState<boolean>(true);
  const [fitScale, setFitScale] = useState<number>(0.76);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [cameraPan, setCameraPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHoldingMouse, setIsHoldingMouse] = useState<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [focalReticle, setFocalReticle] = useState<{ x: number; y: number; zoom: number } | null>(
    null
  );
  const [previewResultsPodium, setPreviewResultsPodium] = useState<boolean>(false);
  const [ceremonyOverlayOpen, setCeremonyOverlayOpen] = useState<boolean>(false);
  const autoLaunchedCeremonyRef = useRef<boolean>(false);

  const shellRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sizerRef = useRef<HTMLDivElement | null>(null);
  const cameraStateRef = useRef<{
    zoomPercent: number;
    panX: number;
    panY: number;
    fitScale: number;
  }>({
    zoomPercent: 100,
    panX: 0,
    panY: 0,
    fitScale: 0.76,
  });
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    anchorX: number;
    anchorY: number;
    movedDistance: number;
    didWheelZoom: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    anchorX: 0,
    anchorY: 0,
    movedDistance: 0,
    didWheelZoom: false,
  });

  const showR16 = scope !== 'FINALS_8';
  const nativeBracketWidth = showR16 ? 1540 : 1116;
  const nativeBracketHeight = 744;
  // Khi ở mức "Vừa Khung", thông số hiển thị chuẩn là 100% (tương ứng tỷ lệ vừa khít khung nhìn fitScale)
  const effectiveScale = Number((fitScale * (zoomPercent / 100)).toFixed(4));
  const baselineFrameWidth = Math.round(nativeBracketWidth * fitScale);
  const baselineFrameHeight = Math.round(nativeBracketHeight * fitScale);

  useEffect(() => {
    cameraStateRef.current.zoomPercent = zoomPercent;
    cameraStateRef.current.panX = cameraPan.x;
    cameraStateRef.current.panY = cameraPan.y;
    cameraStateRef.current.fitScale = fitScale;
  }, [zoomPercent, cameraPan, fitScale]);

  const recalculateFitScale = useCallback(() => {
    const el = shellRef.current || viewportRef.current;
    if (!el) return;
    const availWidth = el.clientWidth;
    if (availWidth <= 0) return;
    const nextFit = Math.min(1, Math.max(0.45, Number(((availWidth - 6) / nativeBracketWidth).toFixed(4))));
    setFitScale(nextFit);
    cameraStateRef.current.fitScale = nextFit;
  }, [nativeBracketWidth]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    recalculateFitScale();
    const el = shellRef.current || viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      recalculateFitScale();
    });
    observer.observe(el);
    window.addEventListener('resize', recalculateFitScale);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recalculateFitScale);
    };
  }, [recalculateFitScale, layoutMode, scope]);

  // Helper thu phóng neo đúng vào tọa độ điểm click (focalX, focalY) trong khung sizer
  const applyFocalZoom = useCallback(
    (nextZoomRaw: number, focalX: number, focalY: number, showReticle = false) => {
      const prevZoom = cameraStateRef.current.zoomPercent;
      const nextZoom = Math.min(220, Math.max(60, nextZoomRaw));
      const curFit = cameraStateRef.current.fitScale;
      const oldScale = curFit * (prevZoom / 100);
      const newScale = curFit * (nextZoom / 100);

      let nextPanX =
        oldScale > 0
          ? focalX - (focalX - cameraStateRef.current.panX) * (newScale / oldScale)
          : 0;
      let nextPanY =
        oldScale > 0
          ? focalY - (focalY - cameraStateRef.current.panY) * (newScale / oldScale)
          : 0;

      // Nếu đưa về đúng 100% từ mức lớn hơn và người dùng không kéo lệch xa, giữ mượt tại điểm neo
      nextPanX = Number(nextPanX.toFixed(2));
      nextPanY = Number(nextPanY.toFixed(2));

      cameraStateRef.current.zoomPercent = nextZoom;
      cameraStateRef.current.panX = nextPanX;
      cameraStateRef.current.panY = nextPanY;

      setZoomPercent(nextZoom);
      setCameraPan({ x: nextPanX, y: nextPanY });
      setIsAutoFit(nextZoom === 100 && Math.abs(nextPanX) < 1 && Math.abs(nextPanY) < 1);

      if (showReticle) {
        setFocalReticle({ x: focalX, y: focalY, zoom: nextZoom });
      }
    },
    []
  );

  // NÂNG CẤP THU PHÓNG: Lăn con lăn đơn thuần KHÔNG thu phóng nữa.
  // Chỉ khi CLICK CHUỘT (ẤN GIỮ chuột trái) kết hợp LĂN CON LĂN -> thu phóng chính xác ngay tại vị trí đang click!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || layoutMode !== 'BUTTERFLY_ARENA') return;
    const onNativeWheel = (e: WheelEvent) => {
      const isLeftButtonHeld = panStateRef.current.active || (e.buttons & 1) === 1;
      if (!isLeftButtonHeld) {
        // Không ấn giữ chuột -> cho phép cuộn trang bình thường, không thu phóng bảng đấu
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setHoveredPopover(null);
      panStateRef.current.didWheelZoom = true;

      const targetBox = sizerRef.current || el;
      const rect = targetBox.getBoundingClientRect();
      // Thu phóng chính xác tại điểm click (hoặc vị trí con trỏ đang ấn giữ)
      const focalX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const focalY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

      const step = e.deltaY < 0 ? 12 : -12;
      const nextZoom = cameraStateRef.current.zoomPercent + step;
      applyFocalZoom(nextZoom, focalX, focalY, true);

      // Đồng bộ lại điểm gốc kéo thả để nếu người dùng vừa lăn vừa kéo chuột trong cùng 1 lần ấn giữ thì không bị giật
      panStateRef.current.startX = e.clientX;
      panStateRef.current.startY = e.clientY;
      panStateRef.current.startPanX = cameraStateRef.current.panX;
      panStateRef.current.startPanY = cameraStateRef.current.panY;
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [layoutMode, scope, applyFocalZoom]);

  const handleZoomIn = () => {
    const targetBox = sizerRef.current || viewportRef.current;
    const cx = targetBox ? targetBox.clientWidth / 2 : baselineFrameWidth / 2;
    const cy = targetBox ? targetBox.clientHeight / 2 : baselineFrameHeight / 2;
    applyFocalZoom(cameraStateRef.current.zoomPercent + 12, cx, cy, false);
  };

  const handleZoomOut = () => {
    const targetBox = sizerRef.current || viewportRef.current;
    const cx = targetBox ? targetBox.clientWidth / 2 : baselineFrameWidth / 2;
    const cy = targetBox ? targetBox.clientHeight / 2 : baselineFrameHeight / 2;
    applyFocalZoom(cameraStateRef.current.zoomPercent - 12, cx, cy, false);
  };

  const handleResetAutoFit = () => {
    setIsAutoFit(true);
    setZoomPercent(100);
    setCameraPan({ x: 0, y: 0 });
    setFocalReticle(null);
    cameraStateRef.current.zoomPercent = 100;
    cameraStateRef.current.panX = 0;
    cameraStateRef.current.panY = 0;
    recalculateFitScale();
  };

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !viewportRef.current) return;
    const targetBox = sizerRef.current || viewportRef.current;
    const rect = targetBox.getBoundingClientRect();
    const anchorX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const anchorY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    setIsHoldingMouse(true);
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: cameraStateRef.current.panX,
      startPanY: cameraStateRef.current.panY,
      anchorX,
      anchorY,
      movedDistance: 0,
      didWheelZoom: false,
    };
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    const dist = Math.hypot(dx, dy);
    panStateRef.current.movedDistance = Math.max(panStateRef.current.movedDistance, dist);
    if (dist > 5) {
      if (!isPanning) setIsPanning(true);
      if (hoveredPopover) setHoveredPopover(null);
      const nextPanX = Number((panStateRef.current.startPanX + dx).toFixed(2));
      const nextPanY = Number((panStateRef.current.startPanY + dy).toFixed(2));
      cameraStateRef.current.panX = nextPanX;
      cameraStateRef.current.panY = nextPanY;
      setCameraPan({ x: nextPanX, y: nextPanY });
      setIsAutoFit(false);
    }
  };

  const handleViewportMouseUpOrLeave = () => {
    panStateRef.current.active = false;
    setIsHoldingMouse(false);
    setFocalReticle(null);
    if (isPanning) {
      setTimeout(() => setIsPanning(false), 40);
    }
  };

  useEffect(() => {
    if (!popupMatchId && !ceremonyOverlayOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (ceremonyOverlayOpen) {
          setCeremonyOverlayOpen(false);
        } else {
          setPopupMatchId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [popupMatchId, ceremonyOverlayOpen]);

  useEffect(() => {
    if (!hoveredPopover) return;
    const clearHover = () => setHoveredPopover(null);
    window.addEventListener('scroll', clearHover, true);
    return () => window.removeEventListener('scroll', clearHover, true);
  }, [hoveredPopover]);

  const getMatch = (
    id: string,
    fallbackRound: BracketMatchItem['round'],
    fallbackName: string
  ): BracketMatchItem => {
    const found = matches.find((m) => m.id === id);
    if (found) return found;
    return {
      id,
      round: fallbackRound,
      matchName: fallbackName,
      teamA: { name: 'Đang chờ nhánh', tag: 'TBD', score: '-' },
      teamB: { name: 'Đang chờ nhánh', tag: 'TBD', score: '-' },
      status: 'READY',
    };
  };

  // Vòng 1/8 (16 đội -> 8 cặp đấu R16-01 .. R16-08)
  const r16_01 = getMatch('R16-01', 'R16', 'VÒNG 1/8 • TRẬN 01');
  const r16_02 = getMatch('R16-02', 'R16', 'VÒNG 1/8 • TRẬN 02');
  const r16_03 = getMatch('R16-03', 'R16', 'VÒNG 1/8 • TRẬN 03');
  const r16_04 = getMatch('R16-04', 'R16', 'VÒNG 1/8 • TRẬN 04');
  const r16_05 = getMatch('R16-05', 'R16', 'VÒNG 1/8 • TRẬN 05');
  const r16_06 = getMatch('R16-06', 'R16', 'VÒNG 1/8 • TRẬN 06');
  const r16_07 = getMatch('R16-07', 'R16', 'VÒNG 1/8 • TRẬN 07');
  const r16_08 = getMatch('R16-08', 'R16', 'VÒNG 1/8 • TRẬN 08');

  // Vòng Tứ Kết (8 đội -> 4 cặp đấu QF-01 .. QF-04)
  const qf1 = getMatch('QF-01', 'QF', 'TỨ KẾT 01 • KNOCKOUT');
  const qf2 = getMatch('QF-02', 'QF', 'TỨ KẾT 02 • KNOCKOUT');
  const qf3 = getMatch('QF-03', 'QF', 'TỨ KẾT 03 • KNOCKOUT');
  const qf4 = getMatch('QF-04', 'QF', 'TỨ KẾT 04 • KNOCKOUT');

  // Vòng Bán Kết (4 đội -> 2 cặp đấu SF-01 .. SF-02)
  const sf1 = getMatch('SF-01', 'SF', 'BÁN KẾT 01 • KNOCKOUT');
  const sf2 = getMatch('SF-02', 'SF', 'BÁN KẾT 02 • KNOCKOUT');

  // Chung Kết Tổng & Tranh Hạng 3
  const thirdPlace = getMatch('3RD', '3RD', 'TRANH HẠNG 3 • KNOCKOUT');
  const grandFinal = getMatch('GF', 'FINAL', 'CHUNG KẾT TỔNG • KNOCKOUT');

  const handleNodeMouseEnter = (e: React.MouseEvent<HTMLDivElement>, match: BracketMatchItem) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cardWidth = 328;
    const safeBottomMargin = 56; // Tránh thanh Live Telemetry cố định ở đáy màn hình
    const estimatedPopoverHeight = 235;
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const centerX = rect.left + rect.width / 2;
    let left = centerX - cardWidth / 2;
    left = Math.max(14, Math.min(left, vw - cardWidth - 14));
    const arrowLeftOffset = Math.max(20, Math.min(cardWidth - 20, centerX - left));

    const spaceBelow = vh - safeBottomMargin - rect.bottom;
    const spaceAbove = rect.top - 58;

    let placement: 'bottom' | 'top' = 'bottom';
    let top = rect.bottom + gap;

    if (spaceBelow < estimatedPopoverHeight && spaceAbove > spaceBelow) {
      placement = 'top';
      // Khi placement === 'top', lưu khoảng cách bottom tính từ đáy cửa sổ lên đỉnh thẻ (rect.top - gap)
      top = Math.max(safeBottomMargin, vh - rect.top + gap);
    } else {
      placement = 'bottom';
      top = Math.max(58, Math.min(rect.bottom + gap, vh - safeBottomMargin - estimatedPopoverHeight));
    }

    setHoveredPopover({
      match,
      top,
      left,
      arrowLeftOffset,
      placement,
    });
  };

  const handleNodeClick = (match: BracketMatchItem) => {
    if (panStateRef.current.movedDistance > 6 || panStateRef.current.didWheelZoom) {
      panStateRef.current.movedDistance = 0;
      panStateRef.current.didWheelZoom = false;
      return;
    }
    setHoveredPopover(null);
    onSelectMatch(match);
    setPopupMatchId(match.id);
  };

  const renderStatusChip = (match: BracketMatchItem) => {
    switch (match.status) {
      case 'PLAYING':
        return <span className="v-node-status-chip live">● LIVE</span>;
      case 'DISPUTED':
        return <span className="v-node-status-chip disputed">⚠️ L1</span>;
      case 'PROVISIONAL':
        return <span className="v-node-status-chip provisional">⏳ TẠM</span>;
      default:
        return null;
    }
  };

  const renderTeamGamerStamp = (
    match: BracketMatchItem,
    side: 'A' | 'B',
    isWinner: boolean
  ) => {
    const team = side === 'A' ? match.teamA : match.teamB;
    const isFinal = match.status === 'FINAL' || match.status === 'PROVISIONAL';
    const bothTeamsReady = match.teamA.tag !== 'TBD' && match.teamB.tag !== 'TBD';

    let basePill: React.ReactNode;
    if (isFinal) {
      if (isWinner) {
        basePill = <span className="gamer-stamp-pill win">🏆 WIN</span>;
      } else {
        basePill = <span className="gamer-stamp-pill loss">💀 LOSS</span>;
      }
    } else if (match.status === 'PLAYING') {
      basePill = <span className="gamer-stamp-pill live">⚔️ LIVE</span>;
    } else if (match.status === 'DISPUTED') {
      basePill = <span className="gamer-stamp-pill dispute">⚡ L1</span>;
    } else if (team.tag === 'TBD') {
      basePill = <span className="gamer-stamp-pill wait">⏳ CHỜ</span>;
    } else {
      basePill = <span className="gamer-stamp-pill ready">🛡️ READY</span>;
    }

    if (!bothTeamsReady) {
      return basePill;
    }

    return (
      <span className="ops-stamp-action-slot can-judge">
        {basePill}
        {isFinal && isWinner ? (
          <button
            type="button"
            className="ops-quick-judge-btn judge-reset"
            title={`Đặt lại kết quả trận #${match.id} về trạng thái chờ đấu`}
            onClick={(e) => {
              e.stopPropagation();
              handleAdjudicate(match.id, { nextStatus: 'READY' });
            }}
          >
            ↺ MỞ LẠI
          </button>
        ) : (
          <button
            type="button"
            className="ops-quick-judge-btn judge-win"
            title={`Phán quyết Trọng tài: Chốt [${team.tag}] ${team.name} THẮNG trận #${match.id} và đi tiếp`}
            onClick={(e) => {
              e.stopPropagation();
              handleAdjudicate(match.id, { winnerSide: side, nextStatus: 'FINAL' });
            }}
          >
            ✓ CHỐT WIN
          </button>
        )}
      </span>
    );
  };

  const renderSingleTeamBranchSvg = (
    match: BracketMatchItem,
    isTeamAWinner: boolean,
    isTeamBWinner: boolean
  ) => {
    if (
      layoutMode !== 'BUTTERFLY_ARENA' ||
      match.id === 'GF' ||
      match.id === '3RD' ||
      match.round === 'FINAL' ||
      match.round === '3RD'
    ) {
      return null;
    }

    const isFinal = match.status === 'FINAL' || match.status === 'PROVISIONAL';
    const isPlaying = match.status === 'PLAYING';
    const isDisputed = match.status === 'DISPUTED';

    // Xác định cánh Trái (nối sang phải: side = 'right') hay cánh Phải (nối sang trái: side = 'left')
    const isLeftWing = ['R16-01', 'R16-02', 'R16-03', 'R16-04', 'QF-01', 'QF-02', 'SF-01'].includes(
      match.id
    );
    const side: 'right' | 'left' = isLeftWing ? 'right' : 'left';

    // Trong khung dọc 688px (4 x 172px), mỗi cột bên rộng 174px (tâm ngang = 87px), khe giữa 2 cột = 38px:
    // Thay vì bẻ 3 góc bậc thang, đường nhánh nối THẲNG NGANG từ điểm giao (y=56) tới ĐÚNG GIỮA Ô (tâm ngang 87px) của vòng tiếp theo,
    // rồi chỉ BẺ 1 GÓC 90° DUY NHẤT móc thẳng xuống đỉnh ô trên (hoặc từ dưới móc thẳng lên đáy ô dưới)!
    const branchWidth = 38;
    const nextBoxHalfWidth = 87; // 174px / 2 = 87px (giữa ô của vòng tiếp theo)
    const startX = side === 'right' ? 0 : branchWidth;
    const midX1 = side === 'right' ? 16 : branchWidth - 16; // Trục dọc hội tụ 2 đội (x=16 ở cánh Trái, x=22 ở cánh Phải)

    let pathTeamA = '';
    let pathTeamB = '';
    let pathAdvance = '';
    let dotX = 0;
    let dotY = 56;

    if (match.id === 'SF-01') {
      // Bán kết Trái (SF-01: tâm Y=344px) đã lùi ra ngoài 30px (khe thoáng tới cột giữa = 68px):
      // - 2 ô đội gộp tại trục đứng midX1 = 18 (y=24..88)
      // - Từ tâm (18, 56), nhánh đi ngang ra thêm 24px tới trục đứng riêng biệt x = 42,
      //   rồi mới bẻ góc 90° ĐI THẲNG LÊN (V -56) cắm chính xác vào đáy giữa Ô Chung Kết Trái (Thắng SF-01)!
      // => Tuyệt đối KHÔNG ghi đè lên nhánh đứng (x=18) của 2 ô đội và cách ô Tranh Top 3 (x=68) đúng 26px!
      const sfMidX1 = 18;
      const sfUpX = 42;
      pathTeamA = `M ${startX} 24 H ${sfMidX1} V 56`;
      pathTeamB = `M ${startX} 88 H ${sfMidX1} V 56`;
      pathAdvance = `M ${sfMidX1} 56 H ${sfUpX} V -56`;
      dotX = sfUpX;
      dotY = -56;
    } else if (match.id === 'SF-02') {
      // Bán kết Phải (SF-02: tâm Y=344px) đã lùi ra ngoài 30px (khe thoáng tới cột giữa = 68px):
      // - 2 ô đội gộp tại trục đứng sfMidX1 = 20 (tức 18px từ cạnh trái SF-02 x=38)
      // - Từ tâm (20, 56), nhánh đi ngang sang trái thêm 24px tới trục đứng riêng biệt x = -4,
      //   rồi mới bẻ góc 90° ĐI THẲNG LÊN (V -56) cắm chính xác vào đáy giữa Ô Chung Kết Phải (Thắng SF-02)!
      // => Tuyệt đối KHÔNG ghi đè lên nhánh đứng (x=20) của 2 ô đội và cách ô Tranh Top 3 (x=-30) đúng 26px!
      const sfMidX1 = 20;
      const sfUpX = -4;
      pathTeamA = `M ${startX} 24 H ${sfMidX1} V 56`;
      pathTeamB = `M ${startX} 88 H ${sfMidX1} V 56`;
      pathAdvance = `M ${sfMidX1} 56 H ${sfUpX} V -56`;
      dotX = sfUpX;
      dotY = -56;
    } else {
      // Các trận R16 và QF:
      // - R16 trên (Y=86) -> móc xuống đỉnh Ô Trên của QF (Y=172-56=116): deltaY = +30px (targetY = 86)
      // - R16 dưới (Y=258) -> móc lên đáy Ô Dưới của QF (Y=172+56=228): deltaY = -30px (targetY = 26)
      // - QF trên (Y=172) -> móc xuống đỉnh Ô Trên của SF (Y=344-56=288): deltaY = +116px (targetY = 172)
      // - QF dưới (Y=516) -> móc lên đáy Ô Dưới của SF (Y=344+56=400): deltaY = -116px (targetY = -60)
      let hookDeltaY = 0;
      if (['R16-01', 'R16-03', 'R16-05', 'R16-07'].includes(match.id)) {
        hookDeltaY = 30;
      } else if (['R16-02', 'R16-04', 'R16-06', 'R16-08'].includes(match.id)) {
        hookDeltaY = -30;
      } else if (['QF-01', 'QF-03'].includes(match.id)) {
        hookDeltaY = 116;
      } else if (['QF-02', 'QF-04'].includes(match.id)) {
        hookDeltaY = -116;
      }

      const hookTargetY = 56 + hookDeltaY;
      const hookCenterX =
        side === 'right' ? branchWidth + nextBoxHalfWidth : -nextBoxHalfWidth;

      pathTeamA = `M ${startX} 24 H ${midX1} V 56`;
      pathTeamB = `M ${startX} 88 H ${midX1} V 56`;
      // Nối thẳng ngang tới chính giữa ô vòng tiếp theo (hookCenterX) rồi bẻ đúng 1 góc 90° móc xuống/lên (hookTargetY)
      pathAdvance = `M ${midX1} 56 H ${hookCenterX} V ${hookTargetY}`;
      dotX = hookCenterX;
      dotY = hookTargetY;
    }

    const brightWingColor = side === 'right' ? '#00f2fe' : '#c084fc';
    const brightGlowClass = side === 'right' ? 'is-bright-cyan' : 'is-bright-purple';
    const brightAdvanceColor = match.round === 'SF' ? '#f6c453' : brightWingColor;
    const brightAdvanceGlowClass = match.round === 'SF' ? 'is-bright-gold' : brightGlowClass;

    // Nhánh nối từ tuyển thủ thua (LOSS): mất màu / xám mờ
    const lossFadedColor = 'rgba(100, 116, 139, 0.24)';
    const waitingColor = 'rgba(148, 163, 184, 0.28)';
    const readyColor =
      side === 'right' ? 'rgba(0, 242, 254, 0.45)' : 'rgba(192, 132, 252, 0.45)';
    const disputedColor = 'rgba(248, 113, 113, 0.72)';

    const getArmVisual = (sideTeam: 'A' | 'B', isWinner: boolean) => {
      const team = sideTeam === 'A' ? match.teamA : match.teamB;
      if (isFinal) {
        if (isWinner) {
          return {
            stroke: brightWingColor,
            strokeWidth: 2.3,
            className: `single-team-branch-path ${brightGlowClass}`,
          };
        }
        return {
          stroke: lossFadedColor,
          strokeWidth: 1.4,
          className: 'single-team-branch-path is-loss-faded',
        };
      }
      if (isPlaying) {
        return {
          stroke: brightWingColor,
          strokeWidth: 2,
          className: `single-team-branch-path ${brightGlowClass}`,
        };
      }
      if (isDisputed) {
        return {
          stroke: disputedColor,
          strokeWidth: 1.8,
          className: 'single-team-branch-path',
        };
      }
      if (team.tag !== 'TBD') {
        return {
          stroke: readyColor,
          strokeWidth: 1.6,
          className: 'single-team-branch-path',
        };
      }
      return {
        stroke: waitingColor,
        strokeWidth: 1.4,
        className: 'single-team-branch-path is-loss-faded',
      };
    };

    const armA = getArmVisual('A', isTeamAWinner);
    const armB = getArmVisual('B', isTeamBWinner);
    const hasWinnerAdvanced = isFinal && (isTeamAWinner || isTeamBWinner);
    const advVisual = hasWinnerAdvanced
      ? {
          stroke: brightAdvanceColor,
          strokeWidth: 2.3,
          className: `single-team-branch-path ${brightAdvanceGlowClass}`,
        }
      : {
          stroke: waitingColor,
          strokeWidth: 1.5,
          className: 'single-team-branch-path is-loss-faded',
        };

    return (
      <svg
        className={`single-team-branch-svg side-${side}`}
        width={branchWidth}
        height="112"
        viewBox={`0 0 ${branchWidth} 112`}
        aria-hidden="true"
      >
        {/* Vẽ nhánh thua (mất màu) nằm dưới để nhánh thắng (sáng rực) luôn đè lên trên tại điểm giao (midX1, 56) */}
        {!isTeamAWinner && (
          <path
            d={pathTeamA}
            stroke={armA.stroke}
            strokeWidth={armA.strokeWidth}
            className={armA.className}
          />
        )}
        {!isTeamBWinner && (
          <path
            d={pathTeamB}
            stroke={armB.stroke}
            strokeWidth={armB.strokeWidth}
            className={armB.className}
          />
        )}
        {isTeamAWinner && (
          <path
            d={pathTeamA}
            stroke={armA.stroke}
            strokeWidth={armA.strokeWidth}
            className={armA.className}
          />
        )}
        {isTeamBWinner && (
          <path
            d={pathTeamB}
            stroke={armB.stroke}
            strokeWidth={armB.strokeWidth}
            className={armB.className}
          />
        )}
        {/* Đường dẫn thẳng góc 90° từ điểm hội tụ (y=56) cắm chính xác vào tâm Ô Tuyển Thủ đích ở vòng tiếp theo */}
        <path
          d={pathAdvance}
          stroke={advVisual.stroke}
          strokeWidth={advVisual.strokeWidth}
          className={advVisual.className}
        />
        {/* Điểm chốt cắm trực tiếp vào giữa đỉnh / đáy Ô Tuyển Thủ vòng tiếp theo */}
        <circle
          cx={dotX}
          cy={dotY}
          r={hasWinnerAdvanced ? 2.4 : 1.7}
          fill={advVisual.stroke}
        />
      </svg>
    );
  };

  const renderNodeCard = (match: BracketMatchItem, isGrandFinal = false) => {
    const isSelected = selectedMatchId === match.id || popupMatchId === match.id;
    const isFinal = match.status === 'FINAL' || match.status === 'PROVISIONAL';
    const isPlaying = match.status === 'PLAYING';
    const isDisputed = match.status === 'DISPUTED';
    const isThirdPlace = match.round === '3RD' || match.id === '3RD';
    const isTeamAWinner = Boolean(
      isFinal && match.winner && (match.winner === match.teamA.name || match.winner === match.teamA.tag)
    );
    const isTeamBWinner = Boolean(
      isFinal && match.winner && (match.winner === match.teamB.name || match.winner === match.teamB.tag)
    );

    // CHẾ ĐỘ MẶC ĐỊNH: 👤 MỖI Ô 1 ĐỘI (2 thẻ đội độc lập nối qua nút VS ở giữa)
    if (nodeStyle === 'SINGLE_TEAM') {
      const vsBadgeClass = isPlaying
        ? 'live'
        : isDisputed
          ? 'disputed'
          : isGrandFinal
            ? 'gold'
            : isThirdPlace
              ? 'bronze'
              : '';
      const vsBadgeLabel = isPlaying
        ? `● LIVE • ${match.id}`
        : isDisputed
          ? `⚠️ L1 • ${match.id}`
          : isGrandFinal
            ? '👑 CHUNG KẾT • VS'
            : isThirdPlace
              ? '🥉 TOP 3 • VS'
              : `⚔️ ${match.id}`;

      return (
        <div
          key={match.id}
          role="button"
          tabIndex={0}
          onMouseEnter={(e) => handleNodeMouseEnter(e, match)}
          onMouseLeave={() => setHoveredPopover(null)}
          onClick={() => handleNodeClick(match)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleNodeClick(match);
            }
          }}
          className={[
            'single-team-duel-pair',
            isSelected ? 'is-selected' : '',
            isGrandFinal ? 'is-grand-final' : '',
            isThirdPlace ? 'is-third-place' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* Ô ĐỘI A ĐỘC LẬP (2 HÀNG: HÀNG TRÊN [TAG + WIN/LOSS], HÀNG DƯỚI [TÊN ĐẦY ĐỦ]) */}
          <div
            className={[
              'single-team-slot-box',
              isTeamAWinner ? 'is-winner' : '',
              isFinal && !isTeamAWinner ? 'is-eliminated' : '',
              isPlaying ? 'is-live' : '',
              isDisputed ? 'is-disputed' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className="st-row-top">
              <span className={`v-team-tag ${match.teamA.tag === 'TBD' ? 'tbd' : ''}`}>
                {match.teamA.tag}
              </span>
              {renderTeamGamerStamp(match, 'A', isTeamAWinner)}
            </div>
            <div className="st-row-bottom">
              <span className="v-team-name" title={match.teamA.name}>
                {match.teamA.name}
              </span>
            </div>
          </div>

          {/* NÚT GIAO TRANH [⚔️ VS] NỐI GIỮA 2 Ô ĐỘI */}
          <div className="single-team-vs-divider" aria-hidden="true">
            <span className={`single-team-vs-badge ${vsBadgeClass}`}>{vsBadgeLabel}</span>
          </div>

          {/* Ô ĐỘI B ĐỘC LẬP (2 HÀNG: HÀNG TRÊN [TAG + WIN/LOSS], HÀNG DƯỚI [TÊN ĐẦY ĐỦ]) */}
          <div
            className={[
              'single-team-slot-box',
              isTeamBWinner ? 'is-winner' : '',
              isFinal && !isTeamBWinner ? 'is-eliminated' : '',
              isPlaying ? 'is-live' : '',
              isDisputed ? 'is-disputed' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className="st-row-top">
              <span className={`v-team-tag ${match.teamB.tag === 'TBD' ? 'tbd' : ''}`}>
                {match.teamB.tag}
              </span>
              {renderTeamGamerStamp(match, 'B', isTeamBWinner)}
            </div>
            <div className="st-row-bottom">
              <span className="v-team-name" title={match.teamB.name}>
                {match.teamB.name}
              </span>
            </div>
          </div>

          {/* ĐƯỜNG NHÁNH CÂY SVG VUÔNG GÓC 90° NỐI ĐÚNG VÀO Ô TUYỂN THỦ VÒNG TIẾP THEO (NHÁNH THUA MẤT MÀU, NHÁNH THẮNG SÁNG RỰC) */}
          {renderSingleTeamBranchSvg(match, isTeamAWinner, isTeamBWinner)}
        </div>
      );
    }

    // CHẾ ĐỘ 2: 📦 CỤM TRẬN 2 ĐỘI (Mỗi đội cũng hiển thị 2 hàng rộng rãi)
    return (
      <div
        key={match.id}
        role="button"
        tabIndex={0}
        onMouseEnter={(e) => handleNodeMouseEnter(e, match)}
        onMouseLeave={() => setHoveredPopover(null)}
        onClick={() => handleNodeClick(match)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleNodeClick(match);
          }
        }}
        className={[
          'v-bracket-node',
          `status-${match.status.toLowerCase()}`,
          isSelected ? 'is-selected' : '',
          isGrandFinal ? 'is-grand-final' : '',
          isThirdPlace ? 'is-third-place' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="v-node-top-row">
          <div className="v-node-id-group">
            <span
              className={`v-node-code ${isGrandFinal ? 'gold' : isThirdPlace ? 'bronze' : ''}`}
            >
              {isGrandFinal ? '👑 ' : isThirdPlace ? '🥉 ' : ''}
              {match.id}
            </span>
          </div>
          {renderStatusChip(match)}
        </div>

        <div className="v-node-teams-box">
          <div
            className={[
              'v-node-team-row',
              isTeamAWinner ? 'is-winner' : '',
              isFinal && !isTeamAWinner ? 'is-eliminated' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className="st-row-top">
              <span className={`v-team-tag ${match.teamA.tag === 'TBD' ? 'tbd' : ''}`}>
                {match.teamA.tag}
              </span>
              {renderTeamGamerStamp(match, 'A', isTeamAWinner)}
            </div>
            <div className="st-row-bottom">
              <span className="v-team-name" title={match.teamA.name}>
                {match.teamA.name}
              </span>
            </div>
          </div>

          <div
            className={[
              'v-node-team-row',
              isTeamBWinner ? 'is-winner' : '',
              isFinal && !isTeamBWinner ? 'is-eliminated' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className="st-row-top">
              <span className={`v-team-tag ${match.teamB.tag === 'TBD' ? 'tbd' : ''}`}>
                {match.teamB.tag}
              </span>
              {renderTeamGamerStamp(match, 'B', isTeamBWinner)}
            </div>
            <div className="st-row-bottom">
              <span className="v-team-name" title={match.teamB.name}>
                {match.teamB.name}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const allBracketMatches = [
    r16_01, r16_02, r16_03, r16_04, r16_05, r16_06, r16_07, r16_08,
    qf1, qf2, qf3, qf4,
    sf1, sf2,
    grandFinal, thirdPlace,
  ];
  const activePopupMatch = popupMatchId
    ? allBracketMatches.find((m) => m.id === popupMatchId) || null
    : null;

  // Xác định giải đấu đã kết thúc hay chưa (chỉ hiển thị Bảng Công Bố Kết Quả khi đã đấu xong hoặc bật xem thử)
  const isTournamentCompleted = Boolean(grandFinal.status === 'FINAL' && grandFinal.winner);
  const showResultsPodium = isTournamentCompleted || previewResultsPodium;

  useEffect(() => {
    if (isTournamentCompleted && !autoLaunchedCeremonyRef.current) {
      autoLaunchedCeremonyRef.current = true;
      setCeremonyOverlayOpen(true);
    }
  }, [isTournamentCompleted]);

  const top1TeamName =
    grandFinal.status === 'FINAL' && grandFinal.winner
      ? grandFinal.winner
      : previewResultsPodium || ceremonyOverlayOpen
        ? 'Dragon Slayer Club'
        : 'Chờ Vô Địch';
  const top1TeamTag =
    grandFinal.status === 'FINAL' && grandFinal.winner
      ? grandFinal.winner === grandFinal.teamB.name
        ? grandFinal.teamB.tag
        : grandFinal.teamA.tag
      : 'DSC';
  const top2TeamName =
    grandFinal.status === 'FINAL' && grandFinal.winner
      ? grandFinal.winner === grandFinal.teamA.name
        ? grandFinal.teamB.name
        : grandFinal.teamA.name
      : previewResultsPodium || ceremonyOverlayOpen
        ? 'Team Flash Junior'
        : 'Chờ Á Quân';
  const top2TeamTag =
    grandFinal.status === 'FINAL' && grandFinal.winner
      ? grandFinal.winner === grandFinal.teamA.name
        ? grandFinal.teamB.tag
        : grandFinal.teamA.tag
      : 'TFJ';
  const top3TeamName =
    thirdPlace.status === 'FINAL' && thirdPlace.winner
      ? thirdPlace.winner
      : previewResultsPodium || ceremonyOverlayOpen
        ? 'Saigon Flash Academy'
        : 'Chờ Hạng Ba';
  const top3TeamTag =
    thirdPlace.status === 'FINAL' && thirdPlace.winner
      ? thirdPlace.winner === thirdPlace.teamB.name
        ? thirdPlace.teamB.tag
        : thirdPlace.teamA.tag
      : 'SFA';

  return (
    <div className={`esports-arena-bracket-canvas ${compact ? 'compact-mode' : ''}`}>
      <style dangerouslySetInnerHTML={{ __html: ARENA_BRACKET_CSS }} />

      {/* ================================================================= */}
      {/* BẢNG CÔNG BỐ KẾT QUẢ CHUNG CUỘC • CHỈ HIỂN THỊ KHI GIẢI ĐẤU XONG   */}
      {/* ================================================================= */}
      {showResultsPodium && (
        <div className="esports-top3-podium-board" style={{ marginTop: 0, marginBottom: '6px' }}>
          {/* ANIMATED ESPORTS STAGE FX: GOD RAYS + CYBER FLOOR + EMBER SPARKS */}
          <div className="podium-stage-fx-layer" aria-hidden="true">
            <div className="podium-god-rays" />
            <div className="podium-cyber-floor" />
            <span className="podium-spark s1" />
            <span className="podium-spark s2" />
            <span className="podium-spark s3" />
            <span className="podium-spark s4" />
            <span className="podium-spark s5" />
            <span className="podium-spark s6" />
            <span className="podium-spark s7" />
            <span className="podium-spark s8" />
          </div>

          <div className="podium-board-header">
            <div className="podium-board-title-group">
              <span className="podium-kicker-badge">⚡ HALL OF LEGENDS</span>
              <span className="podium-board-title">
                ĐÀI VINH DANH NGÔI VƯƠNG • TOP 1 • TOP 2 • TOP 3
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="podium-board-meta">
                💰 QUỸ GIẢI ESCROW: <strong style={{ color: '#fde047' }}>800 V</strong>
              </span>
              <button
                type="button"
                className="ceremony-launch-btn"
                onClick={() => setCeremonyOverlayOpen(true)}
              >
                ✨ Sân Khấu Lễ Đăng Quang
              </button>
              {!isTournamentCompleted && (
                <button
                  type="button"
                  className="v-scope-btn"
                  onClick={() => setPreviewResultsPodium(false)}
                >
                  ✕ Ẩn
                </button>
              )}
            </div>
          </div>

          <div className="podium-pillars-grid">
            {/* 🥈 TOP 2: Á QUÂN (GRANDMASTER SILVER WING - BÊN TRÁI) */}
            <div className="podium-pillar-card rank-2">
              <div className="podium-card-inner">
                <div className="podium-pillar-top">
                  <span className="podium-rank-badge silver">🥈 TOP 2 • Á QUÂN</span>
                  <span className="podium-prize-tag silver">+200 V</span>
                </div>

                {/* Custom SVG Winged Platinum/Cyan Esports Crest */}
                <div className="podium-crest-stage" aria-hidden="true">
                  <div className="podium-crest-halo-ring" />
                  <svg className="podium-winged-svg" width="82" height="58" viewBox="0 0 82 58" fill="none">
                    <path d="M4 18 L24 24 L18 36 L6 30 Z" fill="rgba(56, 189, 248, 0.35)" stroke="#38bdf8" strokeWidth="1.2" />
                    <path d="M78 18 L58 24 L64 36 L76 30 Z" fill="rgba(56, 189, 248, 0.35)" stroke="#38bdf8" strokeWidth="1.2" />
                    <path d="M12 10 L28 19 L23 28 L10 20 Z" fill="#7dd3fc" opacity="0.7" />
                    <path d="M70 10 L54 19 L59 28 L72 20 Z" fill="#7dd3fc" opacity="0.7" />
                    <polygon points="41,6 55,16 50,44 41,52 32,44 27,16" fill="rgba(15, 23, 42, 0.95)" stroke="#7dd3fc" strokeWidth="2" />
                    <polygon points="41,12 50,19 46,39 41,45 36,39 32,19" fill="rgba(56, 189, 248, 0.25)" />
                    <text x="41" y="34" textAnchor="middle" fill="#e0f2fe" fontSize="14" fontWeight="900" fontFamily="monospace">II</text>
                  </svg>
                </div>

                <div className="podium-team-identity-row">
                  <span className="podium-tag-shield silver">[{top2TeamTag}]</span>
                  <div className="podium-team-name" title={top2TeamName}>{top2TeamName}</div>
                </div>

                <div className="podium-gamer-telemetry-strip">
                  <span className="podium-stat-pill">⚔️ 3W - 1L</span>
                  <span className="podium-stat-pill" style={{ color: '#7dd3fc', borderColor: 'rgba(56, 189, 248, 0.4)' }}>
                    🛡️ GRANDMASTER TIER
                  </span>
                </div>
              </div>

              <div className="podium-3d-step-base rank-2">
                <span>STAGE II • Á QUÂN</span>
                <span>25% QUỸ GIẢI</span>
              </div>
            </div>

            {/* 👑 TOP 1: QUÁN QUÂN VÔ ĐỊCH (100% SUPREME FX - CHALLENGER GOLD THRONE Ở GIỮA) */}
            <div className="podium-pillar-card rank-1">
              <div className="rank1-inner-sunburst" aria-hidden="true" />
              <div className="podium-card-inner">
                <div className="podium-pillar-top">
                  <span className="podium-rank-badge gold">👑 TOP 1 • SUPREME CHAMPION</span>
                  <span className="podium-prize-tag gold">+500 V</span>
                </div>

                {/* Custom 6-Wing Golden Sovereign Championship Trophy & Dual Counter-Rotating Rings */}
                <div className="podium-crest-stage" aria-hidden="true">
                  <div className="podium-crest-outer-ring" />
                  <div className="podium-crest-halo-ring" />
                  <svg className="podium-winged-svg" width="132" height="84" viewBox="0 0 132 84" fill="none">
                    {/* Upper Grand Golden Wings */}
                    <path d="M2 14 L44 28 L36 41 L8 25 Z" fill="#fef08a" opacity="0.95" />
                    <path d="M130 14 L88 28 L96 41 L124 25 Z" fill="#fef08a" opacity="0.95" />
                    {/* Middle Armored Mecha Wings */}
                    <path d="M8 31 L42 38 L35 51 L12 43 Z" fill="rgba(246, 196, 83, 0.65)" stroke="#fde047" strokeWidth="1.5" />
                    <path d="M124 31 L90 38 L97 51 L120 43 Z" fill="rgba(246, 196, 83, 0.65)" stroke="#fde047" strokeWidth="1.5" />
                    {/* Lower Feathered Blade Wings */}
                    <path d="M20 53 L44 47 L39 60 L22 61 Z" fill="#f59e0b" opacity="0.88" />
                    <path d="M112 53 L88 47 L93 60 L110 61 Z" fill="#f59e0b" opacity="0.88" />
                    {/* Center Sovereign Aegis Shield */}
                    <polygon points="66,4 88,19 81,62 66,76 51,62 44,19" fill="rgba(20, 15, 4, 0.98)" stroke="#fef08a" strokeWidth="2.6" />
                    <polygon points="66,11 81,22 75,56 66,67 57,56 51,22" fill="rgba(246, 196, 83, 0.34)" />
                    {/* Golden Crown + Star Gems */}
                    <path d="M54 29 L60 35 L66 24 L72 35 L78 29 L74 44 L58 44 Z" fill="#fef08a" />
                    <rect x="59" y="47" width="14" height="4.5" rx="2" fill="#f59e0b" />
                    <circle cx="66" cy="16" r="3" fill="#ffffff" />
                    <circle cx="32" cy="14" r="2" fill="#fef08a" />
                    <circle cx="100" cy="14" r="2" fill="#fef08a" />
                  </svg>
                </div>

                <div className="podium-team-identity-row">
                  <span className="podium-tag-shield gold">[{top1TeamTag}]</span>
                  <div className="podium-team-name" title={top1TeamName}>{top1TeamName}</div>
                </div>

                <div className="podium-gamer-telemetry-strip">
                  <span className="podium-stat-pill mvp-gold">🔥 BẤT BẠI 4W - 0L (100%)</span>
                  <span className="podium-stat-pill mvp-gold">🎖️ FMVP: {top1TeamTag}.Captain (18/4/31)</span>
                </div>
              </div>

              <div className="podium-3d-step-base rank-1">
                <span>👑 STAGE I • CHALLENGER CHAMPION</span>
                <span>62.5% QUỸ GIẢI</span>
              </div>
            </div>

            {/* 🥉 TOP 3: HẠNG BA (20% SUBTLE GROUNDED FX - MASTER BRONZE WING BÊN PHẢI) */}
            <div className="podium-pillar-card rank-3">
              <div className="podium-card-inner">
                <div className="podium-pillar-top">
                  <span className="podium-rank-badge bronze">🥉 TOP 3 • HẠNG BA</span>
                  <span className="podium-prize-tag bronze">+100 V</span>
                </div>

                {/* Compact Single-Wing Grounded Bronze Crest (No Spinning Halo Ring) */}
                <div className="podium-crest-stage" aria-hidden="true">
                  <svg className="podium-winged-svg" width="66" height="46" viewBox="0 0 82 58" fill="none">
                    <path d="M10 20 L26 25 L21 35 L11 30 Z" fill="rgba(217, 119, 6, 0.28)" stroke="#d97706" strokeWidth="1.1" />
                    <path d="M72 20 L56 25 L61 35 L71 30 Z" fill="rgba(217, 119, 6, 0.28)" stroke="#d97706" strokeWidth="1.1" />
                    <polygon points="41,9 53,18 49,42 41,49 33,42 29,18" fill="rgba(22, 14, 9, 0.94)" stroke="#d97706" strokeWidth="1.6" />
                    <text x="41" y="34" textAnchor="middle" fill="#fcd34d" fontSize="12.5" fontWeight="900" fontFamily="monospace">III</text>
                  </svg>
                </div>

                <div className="podium-team-identity-row">
                  <span className="podium-tag-shield bronze">[{top3TeamTag}]</span>
                  <div className="podium-team-name" title={top3TeamName}>{top3TeamName}</div>
                </div>

                <div className="podium-gamer-telemetry-strip">
                  <span className="podium-stat-pill">⚔️ 3W - 1L</span>
                  <span className="podium-stat-pill">MASTER TIER</span>
                </div>
              </div>

              <div className="podium-3d-step-base rank-3">
                <span>STAGE III • HẠNG BA</span>
                <span>12.5% QUỸ GIẢI</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TOP TOOLBAR GỌN GÀNG (ĐÃ LƯỢC BỎ CỤM 2 ĐỘI)                       */}
      {/* ================================================================= */}
      <div className="arena-bracket-toolbar">
        <div className="arena-toolbar-left">
          <div className="arena-layout-switcher">
            <button
              type="button"
              className={`layout-mode-btn ${layoutMode === 'BUTTERFLY_ARENA' ? 'active' : ''}`}
              onClick={() => setLayoutMode('BUTTERFLY_ARENA')}
            >
              🦋 Cánh Bướm
            </button>
            <button
              type="button"
              className={`layout-mode-btn ${layoutMode === 'FRAMELESS_TREE' ? 'active' : ''}`}
              onClick={() => setLayoutMode('FRAMELESS_TREE')}
            >
              🌲 Cây Dọc
            </button>
          </div>

          <div className="arena-scope-pills">
            <button
              type="button"
              className={`v-scope-btn ${scope === 'ALL_16' ? 'active' : ''}`}
              onClick={() => setScope('ALL_16')}
            >
              16 Đội
            </button>
            <button
              type="button"
              className={`v-scope-btn ${scope === 'FINALS_8' ? 'active' : ''}`}
              onClick={() => setScope('FINALS_8')}
            >
              8 Đội
            </button>
            <button
              type="button"
              className="ceremony-launch-btn"
              onClick={() => setCeremonyOverlayOpen(true)}
              title="Mở hiệu ứng Lễ Đăng Quang Ngôi Vương & Bục Top 1-2-3"
            >
              🏆 Lễ Đăng Quang
            </button>
            {!isTournamentCompleted && (
              <button
                type="button"
                className={`v-scope-btn ${previewResultsPodium ? 'active' : ''}`}
                onClick={() => setPreviewResultsPodium((v) => !v)}
                title="Ghim hoặc ẩn Bảng Đài Vinh Danh phía trên sơ đồ thi đấu"
              >
                {previewResultsPodium ? 'Ẩn Bảng Vinh Danh' : 'Bảng Vinh Danh'}
              </button>
            )}
          </div>
        </div>

        <div className="arena-toolbar-right">
          {layoutMode === 'BUTTERFLY_ARENA' && (
            <div className="arena-zoom-controls" role="group" aria-label="Điều khiển phóng to thu nhỏ bảng đấu">
              <button
                type="button"
                className="zoom-ctrl-btn"
                onClick={handleZoomOut}
                title="Thu nhỏ (-10%)"
              >
                ➖
              </button>
              <span className="zoom-pct-readout">{zoomPercent}%</span>
              <button
                type="button"
                className="zoom-ctrl-btn"
                onClick={handleZoomIn}
                title="Phóng to (+10%)"
              >
                ➕
              </button>
              <button
                type="button"
                className={`zoom-ctrl-btn ${zoomPercent === 100 ? 'active' : ''}`}
                onClick={handleResetAutoFit}
                title="Đưa bảng đấu về mức Vừa Khung Hình chuẩn (100%)"
              >
                🎯 Vừa Khung (100%)
              </button>
            </div>
          )}

          <HelpPopover
            title="Sơ Đồ Giải Đấu Esports"
            summary="Ở mức Vừa Khung (100%), toàn bộ sơ đồ 16 đội hiển thị trọn vẹn trong 1 khung hình. Ấn giữ chuột trái kết hợp lăn con lăn tại bất kỳ vị trí nào để thu phóng chính xác ngay tại vị trí đang click."
            bullets={[
              '🎯 Vừa Khung (100%): Hiển thị vừa khít 100% toàn bộ 7 cột (16 đội) không bị khuất.',
              '🖱️ Ấn Giữ Chuột + Con Lăn: Ấn giữ chuột trái tại vị trí bất kỳ và lăn con lăn để thu phóng ngay đúng tâm vị trí đó (lăn chuột thường dùng để cuộn trang).',
            ]}
          />
        </div>
      </div>

      {/* ================================================================= */}
      {/* CHẾ ĐỘ 1: 🦋 CÁNH BƯỚM ĐỐI XỨNG TÂM ĐIỂM (AUTO-FIT 100% + HOLD-CLICK WHEEL ZOOM) */}
      {/* ================================================================= */}
      {layoutMode === 'BUTTERFLY_ARENA' && (
        <div ref={shellRef} className="butterfly-viewport-shell">
          <div
            ref={viewportRef}
            onMouseDown={handleViewportMouseDown}
            onMouseMove={handleViewportMouseMove}
            onMouseUp={handleViewportMouseUpOrLeave}
            onMouseLeave={handleViewportMouseUpOrLeave}
            className={[
              'butterfly-scroll-viewport',
              isAutoFit ? 'is-fit-mode' : '',
              isHoldingMouse ? 'is-holding-mouse' : '',
              isPanning ? 'is-panning' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div
              ref={sizerRef}
              className="butterfly-zoom-sizer"
              style={{
                width: `${baselineFrameWidth}px`,
                height: `${baselineFrameHeight}px`,
              }}
            >
              {focalReticle && (
                <div
                  className="focal-zoom-reticle"
                  style={{
                    left: `${focalReticle.x}px`,
                    top: `${focalReticle.y}px`,
                  }}
                  aria-hidden="true"
                >
                  <span className="focal-zoom-badge">🔍 {focalReticle.zoom}%</span>
                </div>
              )}
              <div
                className="butterfly-zoom-canvas"
                style={{
                  width: `${nativeBracketWidth}px`,
                  height: `${nativeBracketHeight}px`,
                  transform: `translate3d(${cameraPan.x}px, ${cameraPan.y}px, 0) scale(${effectiveScale})`,
                }}
              >
                <div
                  className={[
                    'butterfly-arena-grid',
                    showR16 ? 'cols-7' : 'cols-5',
                    nodeStyle === 'MATCH_BOX' ? 'mode-match-box' : 'mode-single-team',
                  ].join(' ')}
                >
            {/* 1. LEFT WING: VÒNG 1/8 NHÁNH A (4 TRẬN) */}
            {showR16 && (
              <div className="butterfly-col">
                <div className="butterfly-col-header wing-a">
                  <span className="bf-header-title">⚡ VÒNG 1/8 (A)</span>
                </div>
                <div className="butterfly-slots-track">
                  <div className="bf-pair-group r16-pair arm-right">
                    {renderNodeCard(r16_01)}
                    {renderNodeCard(r16_02)}
                  </div>
                  <div className="bf-pair-group r16-pair arm-right">
                    {renderNodeCard(r16_03)}
                    {renderNodeCard(r16_04)}
                  </div>
                </div>
              </div>
            )}

            {/* 2. LEFT WING: TỨ KẾT NHÁNH A (2 TRẬN) */}
            <div className="butterfly-col">
              <div className="butterfly-col-header wing-a">
                <span className="bf-header-title">⚡ TỨ KẾT (A)</span>
              </div>
              <div className="butterfly-slots-track">
                <div className="bf-pair-group qf-pair arm-right">
                  {renderNodeCard(qf1)}
                  {renderNodeCard(qf2)}
                </div>
              </div>
            </div>

            {/* 3. LEFT WING: BÁN KẾT NHÁNH A (1 TRẬN — NỐI THẲNG VÀO CHUNG KẾT) */}
            <div className="butterfly-col">
              <div className="butterfly-col-header wing-a">
                <span className="bf-header-title">⚡ BÁN KẾT (A)</span>
              </div>
              <div className="butterfly-slots-track">
                <div className="sf-single-slot">
                  <div className="sf-bridge-right">
                    {renderNodeCard(sf1)}
                  </div>
                </div>
              </div>
            </div>

            {/* 4. CENTER STAGE (THÁP CHUNG KẾT PYRAMID APEX THEO BẢN PHÁC THẢO XANH - VÀNG) */}
            <div className="butterfly-col center-col">
              <div className="butterfly-col-header center-crown">
                <span className="bf-header-title" style={{ color: '#fde68a' }}>
                  👑 CHUNG KẾT
                </span>
              </div>

              <div className="butterfly-center-open-column">
                {nodeStyle === 'SINGLE_TEAM' ? (
                  <>
                    {/* TẦNG 1 (288PX TRÊN): Ô VÀNG CHAMPION (ĐỈNH THÁP) + CẦU NỐI CHỮ T 90° + 2 Ô XANH CHUNG KẾT ĐỐI ĐẦU NGANG */}
                    <div className="apex-pyramid-top-stage">
                      {/* 1. Ô VÀNG ĐỈNH THÁP: 👑 CHAMPION • 500 V (Y = 8..84px) */}
                      <div className="apex-champion-yellow-box">
                        <div className="champion-top-line">
                          <span className="champion-crown-emblem">🏆</span>
                          <span className="champion-kicker">CHAMPION • 500 V</span>
                        </div>
                        <div className="champion-team-slot" title={top1TeamName}>
                          {top1TeamName}
                        </div>
                      </div>

                      {/* 2. CẦU NỐI CHỮ T VUÔNG GÓC 90° TỪ ĐỈNH 2 Ô XANH (x=78, x=330) LÊN ĐÁY Ô VÀNG (x=204) (Y = 140..184px) */}
                      {(() => {
                        const gfFinal =
                          grandFinal.status === 'FINAL' || grandFinal.status === 'PROVISIONAL';
                        const gfAWon = Boolean(
                          gfFinal &&
                            grandFinal.winner &&
                            (grandFinal.winner === grandFinal.teamA.name ||
                              grandFinal.winner === grandFinal.teamA.tag)
                        );
                        const gfBWon = Boolean(
                          gfFinal &&
                            grandFinal.winner &&
                            (grandFinal.winner === grandFinal.teamB.name ||
                              grandFinal.winner === grandFinal.teamB.tag)
                        );
                        const leftArmStroke = gfFinal
                          ? gfAWon
                            ? '#fde047'
                            : 'rgba(100, 116, 139, 0.26)'
                          : 'rgba(0, 242, 254, 0.78)';
                        const rightArmStroke = gfFinal
                          ? gfBWon
                            ? '#fde047'
                            : 'rgba(100, 116, 139, 0.26)'
                          : 'rgba(192, 132, 252, 0.78)';
                        const topStemStroke = gfFinal ? '#fde047' : 'rgba(246, 196, 83, 0.85)';

                        return (
                          <svg
                            className="apex-gf-bridge-svg"
                            width="408"
                            height="44"
                            viewBox="0 0 408 44"
                            aria-hidden="true"
                          >
                            {/* Nhánh từ đỉnh giữa Ô Xanh Trái (x=78, y=44) lên trục ngang (y=22) tới tâm (x=204) */}
                            <path
                              d="M 78 44 V 22 H 204"
                              stroke={leftArmStroke}
                              strokeWidth={gfAWon ? 2.5 : 2}
                              className={`single-team-branch-path ${
                                gfFinal && !gfAWon ? 'is-loss-faded' : 'is-bright-cyan'
                              }`}
                            />
                            {/* Nhánh từ đỉnh giữa Ô Xanh Phải (x=330, y=44) lên trục ngang (y=22) tới tâm (x=204) */}
                            <path
                              d="M 330 44 V 22 H 204"
                              stroke={rightArmStroke}
                              strokeWidth={gfBWon ? 2.5 : 2}
                              className={`single-team-branch-path ${
                                gfFinal && !gfBWon ? 'is-loss-faded' : 'is-bright-purple'
                              }`}
                            />
                            {/* Trục đứng từ điểm hội tụ (204, 22) cắm thẳng lên đáy giữa Ô Vàng Champion (204, 0) */}
                            <path
                              d="M 204 22 V 2"
                              stroke={topStemStroke}
                              strokeWidth="2.5"
                              className="single-team-branch-path is-bright-gold"
                            />
                            <polygon points="204,0 199,7 209,7" fill={topStemStroke} />
                            <circle cx="78" cy="44" r="2.2" fill={leftArmStroke} />
                            <circle cx="330" cy="44" r="2.2" fill={rightArmStroke} />
                          </svg>
                        );
                      })()}

                      {/* 3. HAI Ô XANH CHUNG KẾT XẾP NGANG ĐỐI ĐẦU ([Thắng SF-01] ⚔️ [Thắng SF-02]) (Y = 184..232px) */}
                      {(() => {
                        const gfFinal =
                          grandFinal.status === 'FINAL' || grandFinal.status === 'PROVISIONAL';
                        const gfAWon = Boolean(
                          gfFinal &&
                            grandFinal.winner &&
                            (grandFinal.winner === grandFinal.teamA.name ||
                              grandFinal.winner === grandFinal.teamA.tag)
                        );
                        const gfBWon = Boolean(
                          gfFinal &&
                            grandFinal.winner &&
                            (grandFinal.winner === grandFinal.teamB.name ||
                              grandFinal.winner === grandFinal.teamB.tag)
                        );
                        return (
                          <div
                            role="button"
                            tabIndex={0}
                            className="apex-gf-horizontal-duel"
                            onMouseEnter={(e) => handleNodeMouseEnter(e, grandFinal)}
                            onMouseLeave={() => setHoveredPopover(null)}
                            onClick={() => handleNodeClick(grandFinal)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleNodeClick(grandFinal);
                              }
                            }}
                          >
                            {/* Ô Xanh Trái: Đại diện thắng Bán Kết A (SF-01) */}
                            <div
                              className={[
                                'single-team-slot-box',
                                'apex-gf-slot-box',
                                'wing-a-finalist',
                                gfAWon ? 'is-winner' : '',
                                gfFinal && !gfAWon ? 'is-eliminated' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            >
                              <div className="st-row-top">
                                <span
                                  className={`v-team-tag ${
                                    grandFinal.teamA.tag === 'TBD' ? 'tbd' : ''
                                  }`}
                                >
                                  {grandFinal.teamA.tag}
                                </span>
                                {renderTeamGamerStamp(grandFinal, 'A', gfAWon)}
                              </div>
                              <div className="st-row-bottom">
                                <span className="v-team-name" title={grandFinal.teamA.name}>
                                  {grandFinal.teamA.name}
                                </span>
                              </div>
                            </div>

                            {/* Tâm đối đầu VS giữa 2 Ô Xanh */}
                            <div className="apex-gf-vs-core" aria-hidden="true">
                              <span className="apex-gf-vs-pill">👑 GF • VS</span>
                            </div>

                            {/* Ô Xanh Phải: Đại diện thắng Bán Kết B (SF-02) */}
                            <div
                              className={[
                                'single-team-slot-box',
                                'apex-gf-slot-box',
                                'wing-b-finalist',
                                gfBWon ? 'is-winner' : '',
                                gfFinal && !gfBWon ? 'is-eliminated' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            >
                              <div className="st-row-top">
                                <span
                                  className={`v-team-tag ${
                                    grandFinal.teamB.tag === 'TBD' ? 'tbd' : ''
                                  }`}
                                >
                                  {grandFinal.teamB.tag}
                                </span>
                                {renderTeamGamerStamp(grandFinal, 'B', gfBWon)}
                              </div>
                              <div className="st-row-bottom">
                                <span className="v-team-name" title={grandFinal.teamB.name}>
                                  {grandFinal.teamB.name}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </>
                ) : (
                  <>
                    {/* CHẾ ĐỘ CỤM 2 ĐỘI (MATCH_BOX) */}
                    <div className="butterfly-center-top-zone">
                      <div className="champion-throne-pedestal">
                        <div className="champion-top-line">
                          <span className="champion-crown-emblem">🏆</span>
                          <span className="champion-kicker">CHAMPION • 500 V</span>
                        </div>
                        <div className="champion-team-slot" title={top1TeamName}>
                          {top1TeamName}
                        </div>
                      </div>

                      <div className="gf-to-champion-connector">
                        <span className="gf-up-arrow-head">▲</span>
                        <div className="gf-up-laser-line" />
                      </div>
                    </div>

                    <div className="center-grand-final-open-slot">
                      {renderNodeCard(grandFinal, true)}
                    </div>
                  </>
                )}

                {/* TẦNG 3 (288PX DƯỚI): KHOANH Ô RIÊNG CHO 2 ĐỘI TRANH TOP 3 (#3RD) */}
                <div className="butterfly-center-bottom-zone">
                  <div className="top3-boxed-enclosure">
                    <div className="top3-box-header">
                      <span className="top3-box-title">🥉 TRANH TOP 3</span>
                      <span className="top3-box-sub">100 V</span>
                    </div>
                    {renderNodeCard(thirdPlace, false)}
                  </div>
                </div>
              </div>
            </div>

            {/* 5. RIGHT WING: BÁN KẾT NHÁNH B (1 TRẬN — NỐI THẲNG VÀO CHUNG KẾT) */}
            <div className="butterfly-col">
              <div className="butterfly-col-header wing-b">
                <span className="bf-header-title">🛡️ BÁN KẾT (B)</span>
              </div>
              <div className="butterfly-slots-track">
                <div className="sf-single-slot">
                  <div className="sf-bridge-left">
                    {renderNodeCard(sf2)}
                  </div>
                </div>
              </div>
            </div>

            {/* 6. RIGHT WING: TỨ KẾT NHÁNH B (2 TRẬN) */}
            <div className="butterfly-col">
              <div className="butterfly-col-header wing-b">
                <span className="bf-header-title">🛡️ TỨ KẾT (B)</span>
              </div>
              <div className="butterfly-slots-track">
                <div className="bf-pair-group qf-pair arm-left">
                  {renderNodeCard(qf3)}
                  {renderNodeCard(qf4)}
                </div>
              </div>
            </div>

            {/* 7. RIGHT WING: VÒNG 1/8 NHÁNH B (4 TRẬN) */}
            {showR16 && (
              <div className="butterfly-col">
                <div className="butterfly-col-header wing-b">
                  <span className="bf-header-title">🛡️ VÒNG 1/8 (B)</span>
                </div>
                <div className="butterfly-slots-track">
                  <div className="bf-pair-group r16-pair arm-left">
                    {renderNodeCard(r16_05)}
                    {renderNodeCard(r16_06)}
                  </div>
                  <div className="bf-pair-group r16-pair arm-left">
                    {renderNodeCard(r16_07)}
                    {renderNodeCard(r16_08)}
                  </div>
                </div>
              </div>
            )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CHẾ ĐỘ 2: 🌲 CÂY GIẢI ĐẤU KHUNG MỞ (FRAMELESS BINARY TREE)        */}
      {/* ================================================================= */}
      {layoutMode === 'FRAMELESS_TREE' && (
        <div className="frameless-tree-container">
          {showR16 && (
            <>
              <div className="ft-round-ribbon">
                <span className="ft-round-pill">01 • VÒNG 1/8 (ROUND OF 16 • 16 ĐỘI)</span>
              </div>
              <div className="ft-grid-4">
                <div className="ft-r16-pair-stack">
                  {renderNodeCard(r16_01)}
                  {renderNodeCard(r16_02)}
                </div>
                <div className="ft-r16-pair-stack">
                  {renderNodeCard(r16_03)}
                  {renderNodeCard(r16_04)}
                </div>
                <div className="ft-r16-pair-stack">
                  {renderNodeCard(r16_05)}
                  {renderNodeCard(r16_06)}
                </div>
                <div className="ft-r16-pair-stack">
                  {renderNodeCard(r16_07)}
                  {renderNodeCard(r16_08)}
                </div>
              </div>

              <div className="ft-connector-svg-wrap" aria-hidden="true">
                <svg viewBox="0 0 1000 36" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
                  {[125, 375, 625, 875].map((x) => (
                    <g key={x}>
                      <line x1={x} y1="0" x2={x} y2="36" stroke="rgba(0, 242, 254, 0.6)" strokeWidth="2" />
                      <circle cx={x} cy="18" r="3.5" fill="#00F2FE" />
                    </g>
                  ))}
                </svg>
              </div>
            </>
          )}

          <div className="ft-round-ribbon">
            <span className="ft-round-pill">02 • VÒNG TỨ KẾT (QUARTERFINALS • 8 ĐỘI)</span>
          </div>
          <div className="ft-grid-4">
            {renderNodeCard(qf1)}
            {renderNodeCard(qf2)}
            {renderNodeCard(qf3)}
            {renderNodeCard(qf4)}
          </div>

          <div className="ft-connector-svg-wrap" aria-hidden="true">
            <svg viewBox="0 0 1000 36" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
              <path
                d="M 125 0 L 125 18 L 375 18 L 375 0 M 250 18 L 250 36"
                fill="none"
                stroke="rgba(0, 242, 254, 0.75)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="250" cy="18" r="4" fill="#00F2FE" />

              <path
                d="M 625 0 L 625 18 L 875 18 L 875 0 M 750 18 L 750 36"
                fill="none"
                stroke="rgba(168, 85, 247, 0.75)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="750" cy="18" r="4" fill="#C084FC" />
            </svg>
          </div>

          <div className="ft-round-ribbon">
            <span className="ft-round-pill">03 • VÒNG BÁN KẾT (SEMIFINALS • 4 ĐỘI)</span>
          </div>
          <div className="ft-grid-2">
            <div className="ft-slot-centered">{renderNodeCard(sf1)}</div>
            <div className="ft-slot-centered">{renderNodeCard(sf2)}</div>
          </div>

          <div className="ft-connector-svg-wrap" aria-hidden="true">
            <svg viewBox="0 0 1000 36" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
              <path
                d="M 250 0 L 250 18 L 750 18 L 750 0 M 500 18 L 500 36"
                fill="none"
                stroke="rgba(246, 196, 83, 0.85)"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx="500" cy="18" r="5" fill="#F6C453" />
            </svg>
          </div>

          <div className="ft-round-ribbon">
            <span className="ft-round-pill gold">👑 04 • CHUNG KẾT TỔNG ➔ CHAMPION & Ô TRANH TOP 3</span>
          </div>
          <div className="ft-finals-split">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div className="champion-throne-pedestal">
                <span className="champion-crown-emblem">🏆</span>
                <span className="champion-kicker">CHAMPION • NGÔI VƯƠNG VÔ ĐỊCH (500 V)</span>
                <div className="champion-team-slot">{top1TeamName}</div>
              </div>
              <div className="gf-to-champion-connector">
                <span className="gf-up-arrow-head">▲</span>
                <div className="gf-up-laser-line" />
                <span className="gf-up-caption">THẮNG CHUNG KẾT LÊN CHAMPION</span>
              </div>
              {renderNodeCard(grandFinal, true)}
            </div>

            <div className="top3-boxed-enclosure">
              <div className="top3-box-header">
                <span className="top3-box-title">🥉 KHU VỰC TRANH TOP 3</span>
                <span className="top3-box-sub">2 ĐỘI THUA BÁN KẾT • 100 V</span>
              </div>
              {renderNodeCard(thirdPlace, false)}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* BƯỚC 2 (HOVER): PORTAL FLOATING POPOVER (Giống hệt dấu chấm hỏi ?)  */}
      {/* =================================================================== */}
      {mounted &&
        hoveredPopover &&
        typeof document !== 'undefined' &&
        (() => {
          const m = hoveredPopover.match;
          const meta = getEnrichedMatchMeta(m);
          const isFinal = m.status === 'FINAL';
          const isTeamAWinner = Boolean(
            isFinal && m.winner && (m.winner === m.teamA.name || m.winner === m.teamA.tag)
          );
          return createPortal(
            <div
              className={`cyber-help-card cyber-help-portal placement-${hoveredPopover.placement}`}
              style={{
                position: 'fixed',
                top: hoveredPopover.placement === 'bottom' ? `${hoveredPopover.top}px` : 'auto',
                bottom: hoveredPopover.placement === 'top' ? `${hoveredPopover.top}px` : 'auto',
                left: `${hoveredPopover.left}px`,
                width: '328px',
                maxHeight: 'calc(100vh - 110px)',
                pointerEvents: 'none',
                zIndex: 99999,
              }}
            >
              <div
                className="cyber-help-arrow"
                style={{ left: `${hoveredPopover.arrowLeftOffset}px` }}
              />
              <div className="cyber-help-header">
                <span className="cyber-help-kicker">
                  CHIẾN BÁO NHANH • NHÁNH #{m.id} • 1 VÁN QUYẾT ĐỊNH
                </span>
                <strong className="cyber-help-title">
                  [{m.teamA.tag}] {m.teamA.name} ⚔️ [{m.teamB.tag}] {m.teamB.name}
                </strong>
              </div>
              <p className="cyber-help-summary" style={{ marginBottom: '8px' }}>
                {meta.auditSummary}
              </p>
              <ul className="cyber-help-list">
                <li>
                  <strong>Kết quả phân định:</strong>{' '}
                  {isFinal ? (
                    <span style={{ color: '#f6c453', fontWeight: 800 }}>
                      🏆 {isTeamAWinner ? m.teamA.name : m.teamB.name} [VICTORY]
                    </span>
                  ) : (
                    <span style={{ color: '#00f2fe', fontWeight: 700 }}>{meta.slaLabel}</span>
                  )}
                </li>
                <li>
                  <strong>Thông số giao tranh:</strong>{' '}
                  <span style={{ color: '#e2e8f0', fontFamily: 'var(--font-mono)' }}>
                    {meta.killsA > 0 || meta.killsB > 0
                      ? `${meta.killsA} - ${meta.killsB} Kills • ⏱ ${meta.duration}`
                      : 'Chưa khai cuộc (0 - 0 Kills)'}
                  </span>
                </li>
                <li>
                  <strong>Phòng Lobby & Check-in:</strong>{' '}
                  <span style={{ color: '#34d399', fontFamily: 'var(--font-mono)' }}>
                    {m.lobbyRoomId || 'Chưa cấp'} • {meta.checkinStatus}
                  </span>
                </li>
                <li style={{ color: '#00f2fe', fontWeight: 700, marginTop: '2px' }}>
                  👉 Bấm chuột để mở Bảng Chiến Báo Gamer Arena
                </li>
              </ul>
            </div>,
            document.body
          );
        })()}

      {/* =================================================================== */}
      {/* BƯỚC 3 (CLICK): ESPORTS ARENA SHOWDOWN HUD MODAL                    */}
      {/* =================================================================== */}
      {mounted &&
        activePopupMatch &&
        typeof document !== 'undefined' &&
        (() => {
          const m = activePopupMatch;
          const meta = getEnrichedMatchMeta(m);
          const isFinal = m.status === 'FINAL';
          const isDisputed = m.status === 'DISPUTED';
          const isLive = m.status === 'PLAYING';
          const isTeamAWinner = Boolean(
            isFinal && m.winner && (m.winner === m.teamA.name || m.winner === m.teamA.tag)
          );
          const isTeamBWinner = Boolean(
            isFinal && m.winner && (m.winner === m.teamB.name || m.winner === m.teamB.tag)
          );

          const totalKills = meta.killsA + meta.killsB;
          const killRatioA = totalKills > 0 ? Math.round((meta.killsA / totalKills) * 100) : 50;
          const killRatioB = 100 - killRatioA;

          const renderArenaOutcomeStamp = (isWinner: boolean, isLoser: boolean) => {
            if (isFinal) {
              if (isWinner) {
                return (
                  <div className="arena-outcome-stamp victory">
                    <span className="stamp-main-word">🏆 VICTORY</span>
                    <span className="stamp-sub-word">WINNER • ĐI TIẾP</span>
                  </div>
                );
              }
              if (isLoser) {
                return (
                  <div className="arena-outcome-stamp defeat">
                    <span className="stamp-main-word">💀 DEFEAT</span>
                    <span className="stamp-sub-word">LOSS • BỊ LOẠI</span>
                  </div>
                );
              }
            }
            if (isLive) {
              return (
                <div className="arena-outcome-stamp live">
                  <span className="stamp-main-word">⚔️ IN GAME</span>
                  <span className="stamp-sub-word">ĐANG GIAO TRANH</span>
                </div>
              );
            }
            if (isDisputed) {
              return (
                <div className="arena-outcome-stamp dispute">
                  <span className="stamp-main-word">⚡ DISPUTE</span>
                  <span className="stamp-sub-word">CHỜ TRỌNG TÀI L1</span>
                </div>
              );
            }
            return (
              <div className="arena-outcome-stamp ready">
                <span className="stamp-main-word">🛡️ READY</span>
                <span className="stamp-sub-word">CHỜ KHAI CUỘC</span>
              </div>
            );
          };

          return createPortal(
            <div
              className="ops-modal-backdrop modal-backdrop-animate"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPopupMatchId(null);
              }}
            >
              <div
                className="ops-modal-box esports-arena-modal drawer-animate-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="arena-top-ribbon">
                  <div className="arena-ribbon-left">
                    <div className="arena-kicker-row">
                      <span className="arena-mode-pill">⚔️ {meta.format}</span>
                      <span className="arena-map-tag">🗺️ {meta.mapName}</span>
                      <span className="arena-map-tag" style={{ color: '#34d399' }}>
                        ● SERVER VN-HCM • 14ms
                      </span>
                    </div>
                    <h3 className="arena-match-title">
                      <span>PHÒNG ĐẤU #{m.id} — {m.matchName.replace(/\((BO3|BO5)\)/gi, '').trim()}</span>
                      {renderStatusChip(m)}
                    </h3>
                  </div>

                  <button
                    type="button"
                    className="arena-close-btn"
                    onClick={() => setPopupMatchId(null)}
                    title="Đóng (Esc)"
                  >
                    ✕
                  </button>
                </div>

                <div className="arena-split-workspace">
                <div className="arena-body-content">
                  {(() => {
                    const getTeamBgImageUrl = (side: 'A' | 'B') => {
                      const team = side === 'A' ? m.teamA : m.teamB;
                      const oppTeam = side === 'A' ? m.teamB : m.teamA;
                      const isWinner = side === 'A' ? isTeamAWinner : isTeamBWinner;
                      const captain = side === 'A' ? meta.captainA : meta.captainB;
                      const kills = side === 'A' ? meta.killsA : meta.killsB;
                      const oppKills = side === 'A' ? meta.killsB : meta.killsA;
                      const gold = side === 'A' ? meta.goldA : meta.goldB;
                      const towers = side === 'A' ? meta.towersA : meta.towersB;

                      if (team.tag === 'TBD') return null;

                      return buildCaptainResultScreenshotDataUri({
                        matchId: m.id,
                        side,
                        teamTag: team.tag,
                        teamName: team.name,
                        oppTag: oppTeam.tag,
                        captainName: captain,
                        kills: kills > 0 ? kills : isWinner ? 18 : 11,
                        oppKills: oppKills > 0 ? oppKills : isWinner ? 11 : 18,
                        gold: gold !== '0.0k' ? gold : isWinner ? '56.4k' : '47.8k',
                        towers: towers > 0 ? towers : isWinner ? 9 : 3,
                        duration: meta.duration !== '--:--' ? meta.duration : '17:42',
                        isVictoryClaim: isDisputed ? true : isWinner || !isFinal,
                        isDisputeConflict: isDisputed && side === 'B',
                      });
                    };

                    const bgUrlA = getTeamBgImageUrl('A');
                    const bgUrlB = getTeamBgImageUrl('B');

                    const renderTeamWingWithEvidenceBg = (side: 'A' | 'B') => {
                      const team = side === 'A' ? m.teamA : m.teamB;
                      const isWinner = side === 'A' ? isTeamAWinner : isTeamBWinner;
                      const isLoser = isFinal && !isWinner;
                      const seed = side === 'A' ? meta.seedA : meta.seedB;
                      const captain = side === 'A' ? meta.captainA : meta.captainB;
                      const sideLabel = side === 'A' ? 'ĐỘI XANH' : 'ĐỘI ĐỎ';
                      const bgImageUrl = side === 'A' ? bgUrlA : bgUrlB;

                      return (
                        <div
                          className={[
                            `arena-team-wing ${side === 'A' ? 'left' : 'right'}`,
                            isWinner ? 'is-winner' : '',
                            isLoser ? 'is-loser' : '',
                            bgImageUrl ? 'has-evidence-bg' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          {/* ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI (16:9) DO ĐỘI TRƯỞNG GỬI LÊN LÀM NỀN Ô ĐỘI */}
                          {bgImageUrl && (
                            <>
                              <div
                                className="wing-evidence-bg-layer"
                                style={{ backgroundImage: `url("${bgImageUrl}")` }}
                                aria-hidden="true"
                              />
                              <div className="wing-evidence-scrim-layer" aria-hidden="true" />
                            </>
                          )}

                          <div className="wing-foreground-content">
                            <div className="arena-wing-top">
                              <div className="arena-team-identity">
                                <div className="arena-crest-shield">{team.tag}</div>
                                <div className="arena-team-titles">
                                  <span className="arena-seed-chip">
                                    HẠT GIỐNG {seed} • {sideLabel}
                                  </span>
                                  <div className="arena-team-name">{team.name}</div>
                                  <span className="arena-captain-line">
                                    ⚔️ Đội trưởng: {captain}
                                  </span>
                                </div>
                              </div>

                              {renderArenaOutcomeStamp(isWinner, isLoser)}
                            </div>
                          </div>

                          {/* NÚT KÍNH LÚP Ở GÓC Ô ĐỂ MỞ ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI CỦA ĐỘI TRƯỞNG LÊN XEM RÕ */}
                          {bgImageUrl && (
                            <button
                              type="button"
                              className="wing-corner-zoom-btn"
                              onClick={() => setPeekingEvidenceSide(side)}
                              title={`Mở xem rõ ảnh chụp màn hình kết quả do Đội trưởng [${team.tag}] gửi lên`}
                              aria-label={`Xem ảnh chụp màn hình kết quả của đội ${team.name}`}
                            >
                              🔍
                            </button>
                          )}
                        </div>
                      );
                    };

                    return (
                      <>
                        <div className="arena-vs-stage">
                          {renderTeamWingWithEvidenceBg('A')}

                          <div className="arena-vs-center-column">
                            <span className="arena-Bo1-pill">1 TRẬN DUY NHẤT</span>
                            <div className="arena-vs-medallion">
                              <div className="arena-vs-medallion-inner">
                                <span className="arena-vs-swords">⚔️</span>
                                <span className="arena-vs-text">VS</span>
                              </div>
                            </div>
                            <span className="arena-duration-pill">⏱ {meta.duration}</span>
                          </div>

                          {renderTeamWingWithEvidenceBg('B')}
                        </div>

                        {/* LIGHTBOX MỞ XEM ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI CỦA ĐỘI TRƯỞNG KHI BẤM NÚT KÍNH LÚP Ở GÓC Ô */}
                        {(peekingEvidenceSide === 'A' || peekingEvidenceSide === 'B') && (
                          <div
                            className="captain-shot-lightbox-backdrop"
                            onClick={(e) => {
                              if (e.target === e.currentTarget) setPeekingEvidenceSide(null);
                            }}
                          >
                            <div
                              className="captain-shot-lightbox-box"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="captain-shot-lightbox-header">
                                <div className="captain-shot-lightbox-tabs">
                                  {bgUrlA && (
                                    <button
                                      type="button"
                                      className={`captain-shot-tab-btn ${
                                        peekingEvidenceSide === 'A' ? 'active' : ''
                                      }`}
                                      onClick={() => setPeekingEvidenceSide('A')}
                                    >
                                      📸 Ảnh Đội Trưởng [{m.teamA.tag}] {m.teamA.name}
                                    </button>
                                  )}
                                  {bgUrlB && (
                                    <button
                                      type="button"
                                      className={`captain-shot-tab-btn ${
                                        peekingEvidenceSide === 'B' ? 'active' : ''
                                      }`}
                                      onClick={() => setPeekingEvidenceSide('B')}
                                    >
                                      📸 Ảnh Đội Trưởng [{m.teamB.tag}] {m.teamB.name}
                                    </button>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  className="arena-close-btn"
                                  onClick={() => setPeekingEvidenceSide(null)}
                                  title="Đóng ảnh (Esc)"
                                >
                                  ✕
                                </button>
                              </div>

                              <div className="captain-shot-frame">
                                <img
                                  src={
                                    (peekingEvidenceSide === 'A' ? bgUrlA : bgUrlB) || ''
                                  }
                                  alt={`Ảnh chụp kết quả trận đấu của đội ${
                                    peekingEvidenceSide === 'A' ? m.teamA.name : m.teamB.name
                                  }`}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* =============================================================== */}
                  {/* BÀN PHÁN QUYẾT TRỌNG TÀI OPERATOR: CHỌN ĐỘI WIN/LOSS & ĐẨY NHÁNH */}
                  {/* =============================================================== */}
                  {(() => {
                    const bothReady = m.teamA.tag !== 'TBD' && m.teamB.tag !== 'TBD';
                    const prog = BRACKET_PROGRESSION_MAP[m.id];
                    const nextAdvLabel =
                      m.id === 'GF'
                        ? '👑 Lên Ngôi Vô Địch (CHAMPION • 500 V)'
                        : m.id === '3RD'
                          ? '🥉 Giành Hạng Ba Chung Cuộc (TOP 3 • 100 V)'
                          : prog
                            ? `Đi tiếp vào nhánh #${prog.nextMatchId}${
                                prog.loserMatchId ? ` (Đội thua xuống #${prog.loserMatchId})` : ''
                              }`
                            : 'Đi tiếp vào vòng sau';

                    return (
                      <div className="arena-referee-command-deck">
                        <div className="referee-deck-header">
                          <span className="referee-deck-title">
                            ⚖️ BÀN PHÁN QUYẾT TRỌNG TÀI OPERATOR • CHỌN ĐỘI WIN / LOSS (#{m.id})
                          </span>
                          <div className="referee-deck-status-pills">
                            <button
                              type="button"
                              className={`ref-status-btn ${isLive ? 'active-live' : ''}`}
                              disabled={!bothReady}
                              onClick={() => handleAdjudicate(m.id, { nextStatus: 'PLAYING' })}
                            >
                              ⚔️ Đặt Đang Đấu (LIVE)
                            </button>
                            <button
                              type="button"
                              className={`ref-status-btn ${isDisputed ? 'active-dispute' : ''}`}
                              disabled={!bothReady}
                              onClick={() => handleAdjudicate(m.id, { nextStatus: 'DISPUTED' })}
                            >
                              ⚠️ Báo Tranh Chấp (L1)
                            </button>
                            <button
                              type="button"
                              className="ref-status-btn"
                              onClick={() => handleAdjudicate(m.id, { nextStatus: 'READY' })}
                            >
                              ↺ Đặt Lại Chờ Đấu (RESET)
                            </button>
                          </div>
                        </div>

                        <div className="referee-win-buttons-grid">
                          <button
                            type="button"
                            className={`ref-declare-win-btn side-a ${
                              isTeamAWinner ? 'is-confirmed-winner' : ''
                            }`}
                            disabled={!bothReady}
                            onClick={() =>
                              handleAdjudicate(m.id, { winnerSide: 'A', nextStatus: 'FINAL' })
                            }
                          >
                            <span className="ref-win-main-line">
                              🏆 {isTeamAWinner ? 'ĐÃ CHỐT THẮNG (WIN):' : 'CHỐT ĐỘI XANH THẮNG (WIN):'}{' '}
                              [{m.teamA.tag}] {m.teamA.name}
                            </span>
                            <span className="ref-win-sub-line">
                              Đội [{m.teamB.tag}] nhận 💀 LOSS • {nextAdvLabel}
                            </span>
                          </button>

                          <button
                            type="button"
                            className={`ref-declare-win-btn side-b ${
                              isTeamBWinner ? 'is-confirmed-winner' : ''
                            }`}
                            disabled={!bothReady}
                            onClick={() =>
                              handleAdjudicate(m.id, { winnerSide: 'B', nextStatus: 'FINAL' })
                            }
                          >
                            <span className="ref-win-main-line">
                              🏆 {isTeamBWinner ? 'ĐÃ CHỐT THẮNG (WIN):' : 'CHỐT ĐỘI ĐỎ THẮNG (WIN):'}{' '}
                              [{m.teamB.tag}] {m.teamB.name}
                            </span>
                            <span className="ref-win-sub-line">
                              Đội [{m.teamA.tag}] nhận 💀 LOSS • {nextAdvLabel}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* =============================================================== */}
                {/* CỘT PHẢI: NHÓM CHAT KÍN TỰ ĐỘNG (10 THÀNH VIÊN 2 ĐỘI + OPERATOR) */}
                {/* =============================================================== */}
                {(() => {
                  const defaultRoomId = m.lobbyRoomId || `ROOM_LQ_${m.id.replace('-', '')}`;
                  const defaultPass = 'CHAMP2026';
                  const activeRoomId = matchLobbyCreds[m.id]?.roomId ?? defaultRoomId;
                  const activePass = matchLobbyCreds[m.id]?.password ?? defaultPass;

                  const defaultMessages = [
                    {
                      id: 'sys-init',
                      sender: 'HỆ THỐNG GIẢI ĐẤU',
                      role: 'SYSTEM' as const,
                      time: '19:35',
                      text: `Đã tự động tạo nhóm chat kín cho trận #${m.id} gồm 10 thành viên của 2 đội [${m.teamA.tag}] & [${m.teamB.tag}] cùng Người phụ trách.`,
                    },
                    {
                      id: 'op-welcome',
                      sender: 'Hoàng Nam (Người phụ trách)',
                      role: 'OPERATOR' as const,
                      time: '19:37',
                      text: `Phòng Lobby: ${activeRoomId} • Pass: ${activePass}. Mời 10 tuyển thủ 2 đội vào đúng slot. Sau trận 2 Đội trưởng chụp màn hình kết quả gửi lên hệ thống.`,
                    },
                    ...(m.teamA.tag !== 'TBD'
                      ? [
                          {
                            id: 'cap-a',
                            sender: `${meta.captainA} (Đội trưởng ${m.teamA.tag})`,
                            role: 'TEAM_A' as const,
                            time: '19:40',
                            text: `Đội [${m.teamA.tag}] ${m.teamA.name} đã vào đủ 5/5 thành viên và gửi ảnh kết quả lên hệ thống rồi ạ!`,
                          },
                        ]
                      : []),
                    ...(m.teamB.tag !== 'TBD'
                      ? [
                          {
                            id: 'cap-b',
                            sender: `${meta.captainB} (Đội trưởng ${m.teamB.tag})`,
                            role: 'TEAM_B' as const,
                            time: '19:41',
                            text: `Đội [${m.teamB.tag}] ${m.teamB.name} cũng đã đủ 5/5 tuyển thủ trong nhóm và đồng bộ ảnh màn hình!`,
                          },
                        ]
                      : []),
                  ];

                  const chatList = matchQuickChats[m.id] || defaultMessages;

                  const pushOperatorChatMessage = (textToSend: string) => {
                    const trimmed = textToSend.trim();
                    if (!trimmed) return;
                    const nowStr = new Date().toTimeString().slice(0, 5);
                    const nextMsg = {
                      id: `msg-${Date.now()}`,
                      sender: 'Hoàng Nam (Người phụ trách)',
                      role: 'OPERATOR' as const,
                      time: nowStr,
                      text: trimmed,
                    };
                    setMatchQuickChats((prev) => ({
                      ...prev,
                      [m.id]: [...(prev[m.id] || defaultMessages), nextMsg],
                    }));
                    setQuickChatInput('');
                  };

                  return (
                    <aside className="arena-quick-chat-dock" aria-label={`Nhóm chat trận ${m.id}`}>
                      <div className="arena-chat-header">
                        <div className="arena-chat-title-row">
                          <span className="arena-chat-title">
                            💬 NHÓM CHAT KÍN #{m.id}
                          </span>
                          <span className="arena-chat-online-pill">
                            ● 11/11 THÀNH VIÊN
                          </span>
                        </div>

                        <div className="arena-chat-roster-strip">
                          <span className="arena-roster-badge op">👨‍⚖️ 1 Người phụ trách</span>
                          <span className="arena-roster-badge team-a">
                            🔵 5 [{m.teamA.tag}]
                          </span>
                          <span className="arena-roster-badge team-b">
                            🟣 5 [{m.teamB.tag}]
                          </span>
                        </div>

                        {/* Thanh cấp / đổi ID Phòng & Mật Khẩu trực tiếp ngay trong cửa sổ chi tiết */}
                        <div className="arena-inline-lobby-bar">
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '9.5px',
                              fontWeight: 900,
                              color: '#94a3b8',
                            }}
                          >
                            🔑 LOBBY:
                          </span>
                          <input
                            type="text"
                            className="arena-lobby-mini-input"
                            value={activeRoomId}
                            onChange={(e) =>
                              setMatchLobbyCreds((prev) => ({
                                ...prev,
                                [m.id]: {
                                  roomId: e.target.value,
                                  password: activePass,
                                },
                              }))
                            }
                            title="Mã phòng Lobby (Room ID)"
                            placeholder="Room ID"
                          />
                          <input
                            type="text"
                            className="arena-lobby-mini-input pass"
                            value={activePass}
                            onChange={(e) =>
                              setMatchLobbyCreds((prev) => ({
                                ...prev,
                                [m.id]: {
                                  roomId: activeRoomId,
                                  password: e.target.value,
                                },
                              }))
                            }
                            title="Mật khẩu phòng (Password)"
                            placeholder="Mật khẩu"
                          />
                          <button
                            type="button"
                            className="arena-lobby-mini-btn"
                            onClick={() => {
                              setLocalMatches((prev) =>
                                prev.map((item) =>
                                  item.id === m.id
                                    ? { ...item, lobbyRoomId: activeRoomId }
                                    : item
                                )
                              );
                              pushOperatorChatMessage(
                                `🔑 CẤP PHÒNG LOBBY #${m.id}: ID Phòng [${activeRoomId}] | Mật khẩu [${activePass}] — Mời 10 tuyển thủ 2 đội vào đúng slot!`
                              );
                            }}
                            title="Cập nhật và phát ngay ID Phòng & Mật khẩu vào nhóm chat 10 tuyển thủ"
                          >
                            📡 PHÁT PHÒNG
                          </button>
                        </div>
                      </div>

                      <div className="arena-chat-messages">
                        {chatList.map((msg) => {
                          const roleClass =
                            msg.role === 'OPERATOR'
                              ? 'role-operator'
                              : msg.role === 'TEAM_A'
                                ? 'role-team-a'
                                : msg.role === 'TEAM_B'
                                  ? 'role-team-b'
                                  : 'role-system';
                          const senderColor =
                            msg.role === 'OPERATOR'
                              ? '#fde047'
                              : msg.role === 'TEAM_A'
                                ? '#00f2fe'
                                : msg.role === 'TEAM_B'
                                  ? '#d8b4fe'
                                  : '#38bdf8';

                          return (
                            <div key={msg.id} className={`arena-chat-msg ${roleClass}`}>
                              <div className="arena-chat-msg-meta">
                                <span style={{ color: senderColor }}>{msg.sender}</span>
                                <span style={{ color: '#64748b' }}>{msg.time}</span>
                              </div>
                              <div>{msg.text}</div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="arena-chat-quick-chips">
                        <button
                          type="button"
                          className="arena-quick-chip-btn"
                          onClick={() =>
                            pushOperatorChatMessage(
                              `📢 Nhắc 10 thành viên [${m.teamA.tag}] & [${m.teamB.tag}] vào đủ slot phòng [${activeRoomId}] trong 3 phút để khởi tranh!`
                            )
                          }
                        >
                          📢 Nhắc vào phòng
                        </button>
                        <button
                          type="button"
                          className="arena-quick-chip-btn"
                          onClick={() =>
                            pushOperatorChatMessage(
                              `📸 Trận đấu kết thúc, đề nghị 2 Đội trưởng chụp màn hình kết quả và gửi lên hệ thống để đối chiếu!`
                            )
                          }
                        >
                          📸 Yêu cầu gửi ảnh KQ
                        </button>
                      </div>

                      <div className="arena-chat-input-bar">
                        <input
                          type="text"
                          className="arena-chat-input"
                          placeholder={`Thông báo cho 10 tuyển thủ trận #${m.id}...`}
                          value={quickChatInput}
                          onChange={(e) => setQuickChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              pushOperatorChatMessage(quickChatInput);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="arena-chat-send-btn"
                          onClick={() => pushOperatorChatMessage(quickChatInput)}
                        >
                          GỬI ↵
                        </button>
                      </div>
                    </aside>
                  );
                })()}
                </div>

                <div className="arena-footer-bar" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="arena-hud-action-btn ghost"
                    onClick={() => setPopupMatchId(null)}
                  >
                    ✕ ĐÓNG [ESC]
                  </button>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* =================================================================== */}
      {/* HƯỚNG D: HIỆU ỨNG LỄ ĐĂNG QUANG TỰ ĐỘNG (VICTORY CEREMONY OVERLAY) */}
      {/* =================================================================== */}
      {mounted &&
        ceremonyOverlayOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ceremony-overlay-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCeremonyOverlayOpen(false);
            }}
          >
            <div
              className="ceremony-stage-modal drawer-animate-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ceremony-rotating-rays" aria-hidden="true" />

              {/* HERO CHAMPION SPOTLIGHT */}
              <div className="ceremony-hero-top">
                <div className="ceremony-kicker-ribbon">
                  <span>✨ LỄ ĐĂNG QUANG NGÔI VƯƠNG • OFFICIAL VICTORY CEREMONY ✨</span>
                </div>

                <div className="ceremony-trophy-medallion">🏆</div>

                <div
                  className="font-mono"
                  style={{
                    fontSize: '11px',
                    fontWeight: 900,
                    color: '#f6c453',
                    letterSpacing: '0.16em',
                  }}
                >
                  👑 QUÁN QUÂN VÔ ĐỊCH • LIÊN QUÂN ARENA CHAMPIONSHIP
                </div>

                <div className="ceremony-champion-headline">{top1TeamName}</div>

                <div className="ceremony-champion-accolades">
                  <span className="ceremony-accolade-pill">
                    🛡️ TAG: <strong>[{top1TeamTag}]</strong>
                  </span>
                  <span className="ceremony-accolade-pill">
                    🎖️ FMVP CHUNG KẾT: <strong>{top1TeamTag}.Captain (KDA 18/4/31)</strong>
                  </span>
                  <span
                    className="ceremony-accolade-pill"
                    style={{
                      background: 'linear-gradient(135deg, rgba(246, 196, 83, 0.28), rgba(16, 185, 129, 0.2))',
                      borderColor: 'rgba(246, 196, 83, 0.85)',
                      color: '#fde047',
                    }}
                  >
                    💰 THƯỞNG VÔ ĐỊCH: <strong>+500 V (62.5% QUỸ GIẢI)</strong>
                  </span>
                </div>
              </div>

              {/* 3D STEPPED ESPORTS PODIUM: [ 🥈 TOP 2 ] — [ 👑 TOP 1 ] — [ 🥉 TOP 3 ] */}
              <div className="ceremony-3d-podium-stage">
                {/* 🥈 TOP 2: Á QUÂN (BÊN TRÁI) */}
                <div className="ceremony-podium-column silver">
                  <div className="ceremony-podium-body">
                    <span className="podium-rank-badge silver">🥈 TOP 2 • Á QUÂN</span>
                    <div style={{ fontSize: '30px', lineHeight: 1, margin: '4px 0' }}>🥈</div>
                    <span className="ceremony-team-crest">[{top2TeamTag}]</span>
                    <div className="ceremony-team-title">{top2TeamName}</div>
                    <span className="podium-team-source">Á Quân Chung Kết Tổng (#GF)</span>
                  </div>
                  <div className="ceremony-step-pedestal-base">
                    <span>HẠNG II</span>
                    <span>+200 V (25%)</span>
                  </div>
                </div>

                {/* 👑 TOP 1: CHAMPION (BỤC CAO NHẤT Ở GIỮA) */}
                <div className="ceremony-podium-column gold">
                  <div className="ceremony-podium-body">
                    <span className="podium-rank-badge gold">👑 TOP 1 • CHAMPION</span>
                    <div style={{ fontSize: '38px', lineHeight: 1, margin: '4px 0' }}>🏆</div>
                    <span className="ceremony-team-crest">[{top1TeamTag}]</span>
                    <div className="ceremony-team-title">{top1TeamName}</div>
                    <span className="podium-team-source" style={{ color: '#fde68a' }}>
                      Thắng Chung Kết Tổng (#GF) • 1 Ván Quyết Định
                    </span>
                  </div>
                  <div className="ceremony-step-pedestal-base">
                    <span>👑 NGÔI VƯƠNG I</span>
                    <span>+500 V (62.5%)</span>
                  </div>
                </div>

                {/* 🥉 TOP 3: HẠNG BA (BÊN PHẢI) */}
                <div className="ceremony-podium-column bronze">
                  <div className="ceremony-podium-body">
                    <span className="podium-rank-badge bronze">🥉 TOP 3 • HẠNG BA</span>
                    <div style={{ fontSize: '28px', lineHeight: 1, margin: '4px 0' }}>🥉</div>
                    <span className="ceremony-team-crest" style={{ color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.45)', background: 'rgba(245, 158, 11, 0.14)' }}>
                      [{top3TeamTag}]
                    </span>
                    <div className="ceremony-team-title">{top3TeamName}</div>
                    <span className="podium-team-source">Thắng Tranh Top 3 (#3RD)</span>
                  </div>
                  <div className="ceremony-step-pedestal-base">
                    <span>HẠNG III</span>
                    <span>+100 V (12.5%)</span>
                  </div>
                </div>
              </div>

              {/* FOOTER ACTIONS */}
              <div className="ceremony-footer-actions">
                <span className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                  🔒 TỔNG QUỸ ESCROW: <strong style={{ color: '#f6c453' }}>800 V</strong> • GIẢI NGÂN TỰ ĐỘNG THEO SỔ CÁI
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {!isTournamentCompleted && (
                    <button
                      type="button"
                      className="ceremony-launch-btn"
                      onClick={() => {
                        setPreviewResultsPodium(true);
                        setCeremonyOverlayOpen(false);
                      }}
                    >
                      📌 Ghim Bảng Vinh Danh Lên Đầu Sơ Đồ
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setCeremonyOverlayOpen(false)}
                  >
                    ĐÓNG LỄ ĐĂNG QUANG [ESC]
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
