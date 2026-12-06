'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { HelpPopover } from '../common/HelpPopover';
import { OperationsConsoleSkeleton } from '../common/OperatorSkeletons';
import { NoShowAdjudicationModal, type CheckinMember } from './NoShowAdjudicationModal';
import { BrPlacementEditor } from './BrPlacementEditor';
import {
  TournamentBracketBoard,
  adjudicateAndCascadeMatches,
  type MatchAdjudicationDecision,
} from './TournamentBracketBoard';
import { useRealtime } from '../../hooks/useRealtime';
import { operatorApi, getOperatorToken, fetchOperatorDbSync, postOperatorDbSync } from '../../lib/api-client';

// Cấu trúc dữ liệu trận đấu ma trận & sơ đồ nhánh 16 đội (OP-005)
interface MatrixMatch {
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

// Cấu trúc đội tuyển Check-in (OP-006)
interface CheckinTeam {
  id: string;
  name: string;
  tag: string;
  captain: string;
  captainUid: string;
  checkedInCount: number;
  totalMembers: number;
  contact1Time?: string;
  contact2Time?: string;
  contact3Time?: string;
  isNoShowPenalized?: boolean;
  forfeitAudit?: {
    faultType: string;
    totalLiabilityV: number;
    presentRefundsV: number;
    penaltySurplusV: number;
    auditNote: string;
    timestamp: string;
  };
  members: CheckinMember[];
  matchId?: string;
}

export function OperationsConsole() {
  const [subTab, setSubTab] = useState<'matches' | 'br_placement' | 'checkin' | 'handover'>('matches');
  const [isConsoleLoading, setIsConsoleLoading] = useState<boolean>(true);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [isCompletingHandover, setIsCompletingHandover] = useState<boolean>(false);
  const [adjudicatingTeam, setAdjudicatingTeam] = useState<CheckinTeam | null>(null);
  const { showToast } = useToast();
  const tabsWrapperRef = React.useRef<HTMLDivElement>(null);
  const tabsNavRef = React.useRef<HTMLElement>(null);

  // Ngăn toàn trang bị cuộn và lăn ngang mượt mà khi người dùng cuộn chuột trong phạm vi thanh tabs
  useEffect(() => {
    if (isConsoleLoading) return;
    const wrapperEl = tabsWrapperRef.current;
    const navEl = tabsNavRef.current;
    if (!wrapperEl || !navEl) return;

    const onWheel = (e: WheelEvent) => {
      const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        e.preventDefault(); // Ngăn hoàn toàn sự kiện cuộn dọc của trang web
        navEl.scrollLeft += delta * 1.2;
      }
    };

    wrapperEl.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      wrapperEl.removeEventListener('wheel', onWheel);
    };
  }, [isConsoleLoading]);

  const { isConnected: isRealtimeConnected, onEvent, subscribe } = useRealtime();

  useEffect(() => {
    setIsMounted(true);
    const timer = setTimeout(() => {
      setIsConsoleLoading(false);
    }, 550);
    return () => clearTimeout(timer);
  }, []);

  // Đồng bộ dữ liệu trận đấu & điểm danh từ PostgreSQL khi Backend API (:3000) đang chạy
  useEffect(() => {
    async function syncOperationsFromDb() {
      try {
        const dbRes = await fetchOperatorDbSync('operations');
        if (dbRes.apiRunning && dbRes.dbConnected && dbRes.data?.operations) {
          const ops = dbRes.data.operations;
          if (Array.isArray(ops.matches) && ops.matches.length >= 4) {
            setMatches((prev) =>
              prev.map((m, idx) => {
                const dbM = ops.matches[idx];
                if (!dbM) return m;
                const stateUpper = String(dbM.state || '').toUpperCase();
                const statusMap: Record<string, MatrixMatch['status']> = {
                  READY: 'READY',
                  SCHEDULED: 'READY',
                  IN_PROGRESS: 'PLAYING',
                  LIVE: 'PLAYING',
                  PROVISIONAL: 'PROVISIONAL',
                  DISPUTED: 'DISPUTED',
                  FINAL: 'FINAL',
                  COMPLETED: 'FINAL',
                };
                return {
                  ...m,
                  teamA: {
                    name: dbM.teamAName || m.teamA.name,
                    tag: dbM.teamATag || m.teamA.tag,
                    score: dbM.scoreA ?? m.teamA.score,
                  },
                  teamB: {
                    name: dbM.teamBName || m.teamB.name,
                    tag: dbM.teamBTag || m.teamB.tag,
                    score: dbM.scoreB ?? m.teamB.score,
                  },
                  status: statusMap[stateUpper] || m.status,
                  lobbyRoomId: dbM.roomId || m.lobbyRoomId,
                };
              })
            );
          }
        }
      } catch {
        // Giữ nguyên dữ liệu mẫu khi chạy offline
      }
    }
    syncOperationsFromDb();
  }, []);

  // Lắng nghe các sự kiện cập nhật giải đấu và trận đấu realtime
  useEffect(() => {
    // Đăng ký kênh giải đấu
    subscribe('tournament:550e8400-e29b-41d4-a716-446655440000');

    // 1. Kết quả tạm tính (MATCH_RESULT_PROVISIONAL): nhảy tỉ số và đổi status
    const unsubResult = onEvent('MATCH_RESULT_PROVISIONAL', (envelope) => {
      const matchId = (envelope.aggregate_id || envelope.data?.match_id || '').toUpperCase();
      const scoreA = envelope.data?.score_a;
      const scoreB = envelope.data?.score_b;

      setMatches((prev) =>
        prev.map((m) => {
          if (m.id === matchId || matchId.includes(m.id)) {
            return {
              ...m,
              status: 'PROVISIONAL',
              teamA: { ...m.teamA, score: scoreA !== undefined ? scoreA : m.teamA.score },
              teamB: { ...m.teamB, score: scoreB !== undefined ? scoreB : m.teamB.score },
              disputeTimeLeft: '15:00',
            };
          }
          return m;
        })
      );

      showToast(`⚡ [Realtime] Trận ${matchId} vừa cập nhật tỉ số: ${scoreA} - ${scoreB}`);
    });

    // 2. Thay đổi trạng thái trận (MATCH_STATE_CHANGED)
    const unsubState = onEvent('MATCH_STATE_CHANGED', (envelope) => {
      const matchId = (envelope.aggregate_id || envelope.data?.match_id || '').toUpperCase();
      const newState = envelope.data?.new_state;

      if (newState) {
        setMatches((prev) =>
          prev.map((m) => {
            if (m.id === matchId || matchId.includes(m.id)) {
              return {
                ...m,
                status: newState as any,
              };
            }
            return m;
          })
        );
        showToast(`⚡ [Realtime] Trận ${matchId} chuyển sang trạng thái: ${newState}`);
      }
    });

    return () => {
      unsubResult();
      unsubState();
    };
  }, [onEvent, subscribe, showToast]);

  // --- TAB 1: CHECK-IN BOARD & NO-SHOW TRACKER (OP-006) ---
  const [checkinFilter, setCheckinFilter] = useState<'ALL' | 'READY' | 'WARNING'>('ALL');
  const [teams, setTeams] = useState<CheckinTeam[]>([
    {
      id: 'team-1',
      name: 'Saigon Flash Academy',
      tag: 'SFA',
      captain: 'Trần Thế Vinh',
      captainUid: 'LQ_8829103',
      checkedInCount: 5,
      totalMembers: 5,
      matchId: 'QF-01',
      members: [
        { id: 'm-1', name: 'Trần Thế Vinh', uid: 'LQ_8829103', isCaptain: true, isCheckedIn: true, checkinTime: '18:12:05' },
        { id: 'm-2', name: 'Nguyễn Văn Kiệt', uid: 'LQ_8829104', isCaptain: false, isCheckedIn: true, checkinTime: '18:14:20' },
        { id: 'm-3', name: 'Lê Gia Hào', uid: 'LQ_8829105', isCaptain: false, isCheckedIn: true, checkinTime: '18:16:11' },
        { id: 'm-4', name: 'Phạm Đức Thành', uid: 'LQ_8829106', isCaptain: false, isCheckedIn: true, checkinTime: '18:19:45' },
        { id: 'm-5', name: 'Vũ Quốc Bảo', uid: 'LQ_8829107', isCaptain: false, isCheckedIn: true, checkinTime: '18:22:01' },
      ],
    },
    {
      id: 'team-2',
      name: 'V Gaming Youth',
      tag: 'VGY',
      captain: 'Lê Hoàng Nam',
      captainUid: 'LQ_9102847',
      checkedInCount: 5,
      totalMembers: 5,
      matchId: 'QF-01',
      members: [
        { id: 'm-6', name: 'Lê Hoàng Nam', uid: 'LQ_9102847', isCaptain: true, isCheckedIn: true, checkinTime: '18:10:30' },
        { id: 'm-7', name: 'Đỗ Minh Luân', uid: 'LQ_9102848', isCaptain: false, isCheckedIn: true, checkinTime: '18:15:10' },
        { id: 'm-8', name: 'Hoàng Văn Phong', uid: 'LQ_9102849', isCaptain: false, isCheckedIn: true, checkinTime: '18:18:22' },
        { id: 'm-9', name: 'Trương Nhật Tân', uid: 'LQ_9102850', isCaptain: false, isCheckedIn: true, checkinTime: '18:20:05' },
        { id: 'm-10', name: 'Bùi Tuấn Hùng', uid: 'LQ_9102851', isCaptain: false, isCheckedIn: true, checkinTime: '18:24:19' },
      ],
    },
    {
      id: 'team-3',
      name: 'Dragon Slayer Club',
      tag: 'DSC',
      captain: 'Nguyễn Văn Đạt',
      captainUid: 'LQ_4719204',
      checkedInCount: 5,
      totalMembers: 5,
      matchId: 'QF-02',
      members: [
        { id: 'm-11', name: 'Nguyễn Văn Đạt', uid: 'LQ_4719204', isCaptain: true, isCheckedIn: true, checkinTime: '18:05:40' },
        { id: 'm-12', name: 'Trịnh Công Sơn', uid: 'LQ_4719205', isCaptain: false, isCheckedIn: true, checkinTime: '18:08:15' },
        { id: 'm-13', name: 'Lý Tiểu Long', uid: 'LQ_4719206', isCaptain: false, isCheckedIn: true, checkinTime: '18:11:55' },
        { id: 'm-14', name: 'Trần Quốc Tuấn', uid: 'LQ_4719207', isCaptain: false, isCheckedIn: true, checkinTime: '18:15:30' },
        { id: 'm-15', name: 'Phan Đình Giót', uid: 'LQ_4719208', isCaptain: false, isCheckedIn: true, checkinTime: '18:21:40' },
      ],
    },
    {
      id: 'team-4',
      name: 'Bacon Time VN',
      tag: 'BTM',
      captain: 'Phạm Quốc Bảo',
      captainUid: 'LQ_1029384',
      checkedInCount: 5,
      totalMembers: 5,
      matchId: 'QF-02',
      members: [
        { id: 'm-16', name: 'Phạm Quốc Bảo', uid: 'LQ_1029384', isCaptain: true, isCheckedIn: true, checkinTime: '18:14:02' },
        { id: 'm-17', name: 'Vũ Minh Trí', uid: 'LQ_1029385', isCaptain: false, isCheckedIn: true, checkinTime: '18:17:40' },
        { id: 'm-18', name: 'Nguyễn Văn Lâm', uid: 'LQ_1029386', isCaptain: false, isCheckedIn: true, checkinTime: '18:20:12' },
        { id: 'm-19', name: 'Đoàn Văn Hậu', uid: 'LQ_1029387', isCaptain: false, isCheckedIn: true, checkinTime: '18:23:55' },
        { id: 'm-20', name: 'Lê Văn Xuân', uid: 'LQ_1029388', isCaptain: false, isCheckedIn: true, checkinTime: '18:25:30' },
      ],
    },
    {
      id: 'team-5',
      name: 'Phoenix Legion',
      tag: 'PHX',
      captain: 'Vũ Minh Khang',
      captainUid: 'LQ_5519201',
      checkedInCount: 4,
      totalMembers: 5,
      contact1Time: '18:15:22 (Đã liên hệ)',
      contact2Time: '18:20:45 (Đã nhắc Captain)',
      matchId: 'QF-04',
      members: [
        { id: 'm-21', name: 'Vũ Minh Khang', uid: 'LQ_5519201', isCaptain: true, isCheckedIn: true, checkinTime: '18:12:05' },
        { id: 'm-22', name: 'Ngô Tấn Tài', uid: 'LQ_5519202', isCaptain: false, isCheckedIn: true, checkinTime: '18:16:30' },
        { id: 'm-23', name: 'Phan Văn Đức', uid: 'LQ_5519203', isCaptain: false, isCheckedIn: true, checkinTime: '18:21:10' },
        { id: 'm-24', name: 'Lê Văn Đô', uid: 'LQ_5519204', isCaptain: false, isCheckedIn: true, checkinTime: '18:26:40' },
        { id: 'm-25', name: 'Nguyễn Hoàng Long', uid: 'LQ_5519205', isCaptain: false, isCheckedIn: false },
      ],
    },
    {
      id: 'team-6',
      name: 'Dark Knight Esports',
      tag: 'DKE',
      captain: 'Hoàng Quốc Việt',
      captainUid: 'LQ_7720194',
      checkedInCount: 3,
      totalMembers: 5,
      contact1Time: '18:10:15 (Đã gọi)',
      matchId: 'QF-03',
      members: [
        { id: 'm-26', name: 'Hoàng Quốc Việt', uid: 'LQ_7720194', isCaptain: true, isCheckedIn: true, checkinTime: '18:09:12' },
        { id: 'm-27', name: 'Vũ Tiến Dũng', uid: 'LQ_7720195', isCaptain: false, isCheckedIn: true, checkinTime: '18:14:40' },
        { id: 'm-28', name: 'Trần Đình Trọng', uid: 'LQ_7720196', isCaptain: false, isCheckedIn: true, checkinTime: '18:22:15' },
        { id: 'm-29', name: 'Đặng Thanh Tùng', uid: 'LQ_7720197', isCaptain: false, isCheckedIn: false },
        { id: 'm-30', name: 'Bùi Anh Khoa', uid: 'LQ_7720198', isCaptain: false, isCheckedIn: false },
      ],
    },
  ]);

  const handleRecordContact = async (teamId: string, level: 1 | 2 | 3) => {
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    const targetTeam = teams.find((t) => t.id === teamId);
    const unCheckedMember = targetTeam?.members.find((m) => !m.isCheckedIn) || targetTeam?.members[0];

    let isServerRecorded = false;
    try {
      const res = await operatorApi.POST('/operator/tournaments/instances/{id}/attendance/contacts', {
        params: {
          path: { id: '550e8400-e29b-41d4-a716-446655440000' },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {
          roster_member_id: unCheckedMember?.id || teamId,
          expected_attempts: level,
          channel: level === 1 ? 'PHONE' : 'IN_APP',
          outcome: 'NO_RESPONSE',
          evidence_note: `Liên hệ Lần ${level} cho đội #${teamId} lúc ${timeStr}`,
        },
      });
      if (res.data?.success) {
        isServerRecorded = true;
      }
    } catch {
      isServerRecorded = false;
    }

    setTeams((prev) =>
      prev.map((t) => {
        if (t.id !== teamId) return t;
        if (level === 1) return { ...t, contact1Time: `${timeStr} (Operator đã gọi)` };
        if (level === 2) return { ...t, contact2Time: `${timeStr} (Nhắc Captain)` };
        return { ...t, contact3Time: `${timeStr} (Cảnh báo hủy slot)` };
      })
    );

    showToast(
      isServerRecorded
        ? `Đã lưu nhật ký điểm danh: Liên hệ Lần ${level} cho đội #${teamId} lúc ${timeStr}.`
        : `Đã ghi nhận nhật ký phiên trực: Liên hệ Lần ${level} cho đội #${teamId} lúc ${timeStr}.`
    );
  };

  const handleConfirmForfeit = async (data: {
    teamId: string;
    faultType: 'PLAYER_FAULT' | 'EXCUSED' | 'SYSTEM_FAULT' | 'GAME_PROVIDER_FAULT';
    responsibleMemberIds: string[];
    auditNote: string;
    totalLiabilityV: number;
    presentRefundsV: number;
    penaltySurplusV: number;
  }) => {
    const targetTeam = teams.find((t) => t.id === data.teamId);
    if (!targetTeam) return;

    let isServerConfirmed = false;
    try {
      const res = await operatorApi.POST('/operator/tournaments/instances/{id}/no-show-outcome', {
        params: {
          path: { id: '550e8400-e29b-41d4-a716-446655440000' },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {},
      });
      if (res.data?.success) {
        isServerConfirmed = true;
      }
    } catch {
      isServerConfirmed = false;
    }

    await new Promise((resolve) => setTimeout(resolve, 600));

    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });

    // 1. Cập nhật trạng thái CheckinTeam
    setTeams((prev) =>
      prev.map((t) =>
        t.id === data.teamId
          ? {
              ...t,
              isNoShowPenalized: true,
              forfeitAudit: {
                faultType: data.faultType,
                totalLiabilityV: data.totalLiabilityV,
                presentRefundsV: data.presentRefundsV,
                penaltySurplusV: data.penaltySurplusV,
                auditNote: data.auditNote,
                timestamp: timeStr,
              },
            }
          : t
      )
    );

    // 2. Cập nhật nhánh đấu: Xử thua 0-2 (FORFEIT) cho đội vi phạm và xử thắng 2-0 (WALKOVER) cho đối thủ
    setMatches((prev) =>
      prev.map((m) => {
        const isTeamA = m.teamA.name === targetTeam.name || m.teamA.tag === targetTeam.tag;
        const isTeamB = m.teamB.name === targetTeam.name || m.teamB.tag === targetTeam.tag;
        if (!isTeamA && !isTeamB) return m;

        const winnerName = isTeamA ? m.teamB.name : m.teamA.name;
        return {
          ...m,
          status: 'FINAL',
          teamA: {
            ...m.teamA,
            score: isTeamA ? '0 (FORFEIT)' : '2 (WALKOVER)',
          },
          teamB: {
            ...m.teamB,
            score: isTeamB ? '0 (FORFEIT)' : '2 (WALKOVER)',
          },
          winner: winnerName,
        };
      })
    );

    showToast({
      type: isServerConfirmed ? 'success' : 'info',
      title: isServerConfirmed
        ? 'Đã hoàn tất xử thua No-show trên hệ thống'
        : 'Đã cập nhật biên bản xử thua No-show tại bàn điều hành',
      message: `Đội ${targetTeam.name}: Hoàn cọc +${data.presentRefundsV} V cho thành viên có mặt, phân bổ +${data.penaltySurplusV} V theo quy chuẩn v2.5.`,
    });
  };

  // --- TAB 1: LIVE MATCH MATRIX & BRACKET BOARD (OP-005) ---
  const [selectedBracketMatchId, setSelectedBracketMatchId] = useState<string>('QF-01');
  const [inspectedMatch, setInspectedMatch] = useState<MatrixMatch | null>(null);

  // Khóa cuộn toàn trang và container nội dung khi Inspector modal đang mở
  useEffect(() => {
    if (inspectedMatch) {
      const contentEl = document.querySelector('.content-container') as HTMLElement | null;
      const prevBodyOverflow = document.body.style.overflow;
      const prevContentOverflow = contentEl?.style.overflow || '';
      document.body.style.overflow = 'hidden';
      if (contentEl) contentEl.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevBodyOverflow;
        if (contentEl) contentEl.style.overflow = prevContentOverflow;
      };
    }
  }, [inspectedMatch]);

  const [matches, setMatches] = useState<MatrixMatch[]>([
    // --- VÒNG 1/8 (ROUND OF 16: 16 ĐỘI TUYỂN • 8 PHÒNG ĐẤU R16-01 .. R16-08 • 1 VÁN QUYẾT ĐỊNH) ---
    {
      id: 'R16-01',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 01 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Saigon Flash Academy', tag: 'SFA', score: '🏆 WIN' },
      teamB: { name: 'Phantom Squad', tag: 'PHT', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Saigon Flash Academy',
      lobbyRoomId: 'ROOM_LQ_R1601',
    },
    {
      id: 'R16-02',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 02 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'V Gaming Youth', tag: 'VGY', score: '🏆 WIN' },
      teamB: { name: 'MĐPro Esports', tag: 'MDP', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'V Gaming Youth',
      lobbyRoomId: 'ROOM_LQ_R1602',
    },
    {
      id: 'R16-03',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 03 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Dragon Slayer Club', tag: 'DSC', score: '🏆 WIN' },
      teamB: { name: 'Hanoi Phoenix', tag: 'HNP', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Dragon Slayer Club',
      lobbyRoomId: 'ROOM_LQ_R1603',
    },
    {
      id: 'R16-04',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 04 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Bacon Time VN', tag: 'BTM', score: '🏆 WIN' },
      teamB: { name: 'Danang Titans', tag: 'DNT', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Bacon Time VN',
      lobbyRoomId: 'ROOM_LQ_R1604',
    },
    {
      id: 'R16-05',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 05 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Team Flash Junior', tag: 'TFJ', score: '🏆 WIN' },
      teamB: { name: 'Saigon Wolves', tag: 'SGW', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Team Flash Junior',
      lobbyRoomId: 'ROOM_LQ_R1605',
    },
    {
      id: 'R16-06',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 06 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'V Gaming Rising', tag: 'VGR', score: '🏆 WIN' },
      teamB: { name: 'Cerberus Rookies', tag: 'CES', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'V Gaming Rising',
      lobbyRoomId: 'ROOM_LQ_R1606',
    },
    {
      id: 'R16-07',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 07 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Box Gaming Neo', tag: 'BOX', score: '🏆 WIN' },
      teamB: { name: 'Cantho Storm', tag: 'CTS', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Box Gaming Neo',
      lobbyRoomId: 'ROOM_LQ_R1607',
    },
    {
      id: 'R16-08',
      round: 'R16',
      matchName: 'VÒNG 1/8 • TRẬN 08 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Heavy Academy', tag: 'HEV', score: '🏆 WIN' },
      teamB: { name: 'One Star Academy', tag: '1SA', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Heavy Academy',
      lobbyRoomId: 'ROOM_LQ_R1608',
    },
    // --- VÒNG TỨ KẾT (QUARTERFINALS: 8 ĐỘI • 4 PHÒNG ĐẤU QF-01 .. QF-04 • 1 VÁN QUYẾT ĐỊNH) ---
    {
      id: 'QF-01',
      round: 'QF',
      matchName: 'TỨ KẾT 01 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Saigon Flash Academy', tag: 'SFA', score: '⚡ KHIẾU NẠI' },
      teamB: { name: 'V Gaming Youth', tag: 'VGY', score: '⚡ KHIẾU NẠI' },
      status: 'DISPUTED',
      disputeTimeLeft: '09:42',
      lobbyRoomId: 'ROOM_LQ_QF01',
    },
    {
      id: 'QF-02',
      round: 'QF',
      matchName: 'TỨ KẾT 02 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Dragon Slayer Club', tag: 'DSC', score: '🏆 WIN' },
      teamB: { name: 'Bacon Time VN', tag: 'BTM', score: '💀 LOSS' },
      status: 'FINAL',
      winner: 'Dragon Slayer Club',
      lobbyRoomId: 'ROOM_LQ_QF02',
    },
    {
      id: 'QF-03',
      round: 'QF',
      matchName: 'TỨ KẾT 03 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Team Flash Junior', tag: 'TFJ', score: '⚔️ LIVE' },
      teamB: { name: 'V Gaming Rising', tag: 'VGR', score: '⚔️ LIVE' },
      status: 'PLAYING',
      gameTime: '16:40 (Đang giao tranh)',
      lobbyRoomId: 'ROOM_LQ_QF03',
    },
    {
      id: 'QF-04',
      round: 'QF',
      matchName: 'TỨ KẾT 04 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Box Gaming Neo', tag: 'BOX', score: '🛡️ READY' },
      teamB: { name: 'Heavy Academy', tag: 'HEV', score: '🛡️ READY' },
      status: 'READY',
      lobbyRoomId: 'ROOM_LQ_QF04',
    },
    // --- VÒNG BÁN KẾT (SEMIFINALS: 4 ĐỘI • 2 PHÒNG ĐẤU SF-01 .. SF-02) ---
    {
      id: 'SF-01',
      round: 'SF',
      matchName: 'BÁN KẾT 01 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Chờ phán quyết QF-01', tag: 'TBD', score: '⏳ CHỜ' },
      teamB: { name: 'Dragon Slayer Club', tag: 'DSC', score: '🛡️ READY' },
      status: 'READY',
    },
    {
      id: 'SF-02',
      round: 'SF',
      matchName: 'BÁN KẾT 02 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Thắng QF-03', tag: 'TBD', score: '⏳ CHỜ' },
      teamB: { name: 'Thắng QF-04', tag: 'TBD', score: '⏳ CHỜ' },
      status: 'READY',
      lobbyRoomId: 'LQ_SEMIS_88192',
    },
    // --- CHUNG KẾT TỔNG & TRANH HẠNG 3 (2 PHÒNG ĐẤU) ---
    {
      id: '3RD',
      round: '3RD',
      matchName: 'TRANH HẠNG 3 (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Thua SF-01', tag: 'TBD', score: '⏳ CHỜ' },
      teamB: { name: 'Thua SF-02', tag: 'TBD', score: '⏳ CHỜ' },
      status: 'READY',
    },
    {
      id: 'GF',
      round: 'FINAL',
      matchName: 'CHUNG KẾT TỔNG (1 VÁN QUYẾT ĐỊNH)',
      teamA: { name: 'Thắng SF-01', tag: 'TBD', score: '⏳ CHỜ' },
      teamB: { name: 'Thắng SF-02', tag: 'TBD', score: '⏳ CHỜ' },
      status: 'READY',
    },
  ]);

  const handleBracketAdjudicateMatch = (
    matchId: string,
    decision: MatchAdjudicationDecision
  ) => {
    const target = matches.find((m) => m.id === matchId);
    setMatches((prev) => adjudicateAndCascadeMatches(prev, matchId, decision));

    if (target) {
      if (decision.winnerSide === 'A' || decision.winnerSide === 'B') {
        const winTeam = decision.winnerSide === 'A' ? target.teamA : target.teamB;
        const loseTeam = decision.winnerSide === 'A' ? target.teamB : target.teamA;
        showToast({
          type: 'success',
          title: `🏆 Phán quyết #${matchId}: [${winTeam.tag}] ${winTeam.name} THẮNG`,
          message: `Đội [${loseTeam.tag}] nhận LOSS (nhánh mất màu) • Đội [${winTeam.tag}] đã được đẩy tự động lên vòng tiếp theo!`,
        });
      } else if (decision.nextStatus === 'PLAYING') {
        showToast({
          type: 'info',
          title: `⚔️ Nhánh #${matchId} chuyển sang ĐANG GIAO TRANH (LIVE)`,
          message: `Trận đấu [${target.teamA.tag}] vs [${target.teamB.tag}] đang diễn ra trực tiếp.`,
        });
      } else if (decision.nextStatus === 'DISPUTED') {
        showToast({
          type: 'warning',
          title: `⚠️ Nhánh #${matchId} đã đánh dấu TRANH CHẤP L1`,
          message: `Đã khóa tạm kết quả nhánh #${matchId} chờ Trọng tài kiểm tra bằng chứng.`,
        });
      } else {
        showToast({
          type: 'info',
          title: `↺ Đã mở lại nhánh #${matchId} về trạng thái chờ đấu`,
          message: `Bạn có thể chọn lại đội thắng mới cho nhánh #${matchId}.`,
        });
      }
    }
  };

  // --- TAB 5: HANDOVER & COMPLETION (OP-010) ---
  const [checklistFinalMatchDone, setChecklistFinalMatchDone] = useState(false);
  const [handoverCompleted, setHandoverCompleted] = useState(false);

  const handleCompleteHandover = async () => {
    setIsCompletingHandover(true);
    let isServerConfirmed = false;
    try {
      const res = await operatorApi.POST('/admin/operators/assignments/{assignmentId}/complete', {
        params: {
          path: { assignmentId: '66666666-0000-4000-8000-000000000001' },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {},
      });
      if (res.data?.success) {
        isServerConfirmed = true;
      }
    } catch {
      isServerConfirmed = false;
    } finally {
      await new Promise((resolve) => setTimeout(resolve, 600));
      setHandoverCompleted(true);
      setIsCompletingHandover(false);
      showToast({
        type: isServerConfirmed ? 'success' : 'info',
        title: isServerConfirmed
          ? 'Nghiệm thu ca trực thành công!'
          : 'Đã hoàn tất biên bản bàn giao ca trực',
        message: isServerConfirmed
          ? 'Thù lao 40 V đã được ghi nhận vào Ví V của Trọng tài qua Sổ cái kép.'
          : 'Biên bản bàn giao đã khóa. Thù lao 40 V sẽ được giải ngân sau khi máy chủ xác thực phiên trực.',
      });
    }
  };

  if (isConsoleLoading) {
    return <OperationsConsoleSkeleton />;
  }

  return (
    <div className="operations-console tab-content-enter">
      {/* Tournament Live Header - Frameless Cinematic Esports Broadcast Masthead (Không khoanh khung) */}
      <section className="tour-live-masthead">
        <div className="masthead-main">
          {/* Top Metadata Strip: Clean text badges, inline dot separators, no chunky pill boxes */}
          <div className="masthead-meta-strip">
            <span className="masthead-game-label">
              <span className="masthead-laser-prefix">▰</span> LIÊN QUÂN MOBILE 5V5
            </span>
            <span className="masthead-meta-sep">•</span>
            <span className="masthead-status-live">
              <span className="beacon-sonar-dot" style={{ width: '7px', height: '7px' }} />
              ĐANG VẬN HÀNH TRỰC TIẾP
            </span>
            <span className="masthead-meta-sep">•</span>
            <span className="masthead-instance-id font-mono">#INST-LQ-101</span>
          </div>

          {/* Tournament Title */}
          <h1 className="masthead-title">LIÊN QUÂN CỘNG ĐỒNG — MÙA 1 (SƠ ĐỒ 16 ĐỘI: VÒNG 1/8 ĐẾN CHUNG KẾT)</h1>

          {/* Architectural Stat Pillars: Zero border boxes / chips, pure high-contrast telemetry pillars with subtle hairline dividers */}
          <div className="masthead-stat-pillars">
            <div className="stat-pillar">
              <span className="pillar-label">
                <span className="pillar-icon">👥</span> QUY MÔ THI ĐẤU
              </span>
              <div className="pillar-value">
                <strong className="pillar-number">16</strong>
                <span className="pillar-unit">ĐỘI</span>
                <span className="pillar-sub">(80 TUYỂN THỦ)</span>
              </div>
            </div>

            <div className="stat-pillar-divider" />

            <div className="stat-pillar">
              <span className="pillar-label">
                <span className="pillar-icon">🏆</span> TỔNG QUỸ THƯỞNG
              </span>
              <div className="pillar-value text-gold font-mono">
                <strong className="pillar-number">800</strong>
                <span className="pillar-unit">V</span>
              </div>
            </div>

            <div className="stat-pillar-divider" />

            <div className="stat-pillar">
              <span className="pillar-label">
                <span className="pillar-icon">💰</span> HOA HỒNG OPERATOR
              </span>
              <div className="pillar-value text-cyan font-mono">
                <strong className="pillar-number">40</strong>
                <span className="pillar-unit">V</span>
                <span className="pillar-badge-sub">5%</span>
              </div>
            </div>

            <div className="stat-pillar-divider" />

            <div className="stat-pillar">
              <span className="pillar-label">
                <span className="pillar-icon">🔒</span> SNAPSHOT ROSTER
              </span>
              <div className="pillar-value font-mono text-slate-300">
                <strong className="pillar-number">#SNAP-90A7F2</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Open Persona Lockup - Pure open-air layout, zero enclosing rectangular frame! */}
        <div className="masthead-operator-persona">
          <div className="operator-avatar-glow">HN</div>

          <div className="operator-details">
            <div className="operator-role-caption">
              <span>OPERATOR PHỤ TRÁCH</span>
            </div>

            <div className="operator-name-row">
              <span className="op-name">Hoàng Nam</span>
              <span className="op-tier-badge">TIER 2</span>
            </div>

            <div className="operator-telemetry-row font-mono">
              <span className="telemetry-time">Check-in 18:15 GMT+7</span>
              <span className="telemetry-sep">•</span>
              <span className={`telemetry-sync-status ${isRealtimeConnected ? 'live' : 'connecting'}`}>
                {isRealtimeConnected ? '● REALTIME' : '○ SYNCING'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Sub Tabs Bar - 4 Core Tabs on 1 Flat Row (No Horizontal Scroll Arrows Needed) */}
      <div ref={tabsWrapperRef} className="ops-tabs-wrapper">
        <nav
          ref={tabsNavRef}
          className="ops-tabs-nav"
        >
          <button
            type="button"
            className={`ops-tab-btn ${subTab === 'matches' ? 'active' : ''}`}
            onClick={() => setSubTab('matches')}
          >
            <span className="tab-num">01</span>
            <span>Sơ Đồ Nhánh Đấu</span>
            <span className="tab-badge live">16 NHÁNH</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${subTab === 'br_placement' ? 'active' : ''}`}
            onClick={() => setSubTab('br_placement')}
          >
            <span className="tab-num">02</span>
            <span>BXH Battle Royale</span>
            <span className="tab-badge cyan">52 TUYỂN THỦ</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${subTab === 'checkin' ? 'active' : ''}`}
            onClick={() => setSubTab('checkin')}
          >
            <span className="tab-num">03</span>
            <span>Check-in & Điểm Danh</span>
            <span className="tab-badge alert">2 CẦN GỌI</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${subTab === 'handover' ? 'active' : ''}`}
            onClick={() => setSubTab('handover')}
          >
            <span className="tab-num">04</span>
            <span>Nghiệm Thu & Thù Lao</span>
            <span className="tab-badge gold">40 V</span>
          </button>
        </nav>
      </div>

      <div key={subTab} className="ops-subtab-pane">
        {/* ============================================================== */}
      {/* ============================================================== */}
      {/* SUBTAB 01: TOURNAMENT BRACKET BOARD (OP-005)                   */}
      {/* ============================================================== */}
      {subTab === 'matches' && (
        <section className="ops-panel">
          <div className="ops-panel-header" style={{ marginBottom: '10px', paddingBottom: '10px' }}>
            <div>
              <h2>SƠ ĐỒ NHÁNH ĐẤU & ĐIỀU HÀNH PHÒNG ĐẤU</h2>
            </div>
          </div>

          <TournamentBracketBoard
            matches={matches}
            selectedMatchId={selectedBracketMatchId}
            onSelectMatch={(m) => setSelectedBracketMatchId(m.id)}
            onAdjudicateMatch={handleBracketAdjudicateMatch}
            onInspectMatch={(m) => setInspectedMatch(m)}
          />

          {/* Inspector Modal for Matrix match - Render qua Portal ra document.body để luôn cố định giữa màn hình và không bị ảnh hưởng bởi thanh cuộn trang */}
          {isMounted && inspectedMatch && typeof document !== 'undefined' && createPortal(
            <div
              className="ops-modal-backdrop modal-backdrop-animate"
              onClick={(e) => {
                if (e.target === e.currentTarget) setInspectedMatch(null);
              }}
              onWheel={(e) => e.stopPropagation()}
            >
              <div
                className="ops-modal-box drawer-animate-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <h3>CHI TIẾT TRẬN ĐẤU #{inspectedMatch.id} ({inspectedMatch.matchName})</h3>
                  <button
                    type="button"
                    className="modal-close"
                    onClick={() => setInspectedMatch(null)}
                    title="Đóng (Esc)"
                    aria-label="Đóng"
                  >
                    ✕
                  </button>
                </div>
                <div className="modal-body">
                  <div className="inspector-grid">
                    <div className="inspect-box">
                      <span className="inspect-label">Đội A</span>
                      <strong className="text-cyan text-lg">{inspectedMatch.teamA.name}</strong>
                      <div className="text-xs text-muted font-mono mt-1">TAG: {inspectedMatch.teamA.tag} • Khai: {inspectedMatch.teamA.score}</div>
                    </div>

                    <div className="inspect-vs">
                      <span className="text-xl font-bold font-mono text-gold">VS</span>
                      <span className={`status-pill mt-2 ${inspectedMatch.status === 'DISPUTED' ? 'alert' : 'live'}`}>
                        {inspectedMatch.status}
                      </span>
                    </div>

                    <div className="inspect-box">
                      <span className="inspect-label">Đội B</span>
                      <strong className="text-cyan text-lg">{inspectedMatch.teamB.name}</strong>
                      <div className="text-xs text-muted font-mono mt-1">TAG: {inspectedMatch.teamB.tag} • Khai: {inspectedMatch.teamB.score}</div>
                    </div>
                  </div>

                  <div className="inspector-meta-row mt-4">
                    <div>
                      <span className="text-xs text-muted block">Mã phòng thi đấu:</span>
                      <code className="text-cyan font-bold">{inspectedMatch.lobbyRoomId || 'Chưa cấp phòng'}</code>
                    </div>
                    <div>
                      <span className="text-xs text-muted block">Quy tắc thể thức:</span>
                      <strong>1 Ván Quyết Định (Knockout) • Cấm Chọn Quốc Tế</strong>
                    </div>
                    <div>
                      <span className="text-xs text-muted block">Thẩm quyền can thiệp:</span>
                      <strong className="text-green">Operator L1 Thẩm tra</strong>
                    </div>
                  </div>
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setInspectedMatch(null)}
                  >
                    ĐÓNG
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
        </section>
      )}

      {/* ============================================================== */}
      {/* SUBTAB 02: BATTLE ROYALE PLACEMENT EDITOR (OP-011 • SPEC v2.5) */}
      {/* ============================================================== */}
      {subTab === 'br_placement' && <BrPlacementEditor />}

      {/* ============================================================== */}
      {/* SUBTAB 03: CHECK-IN BOARD & NO-SHOW TRACKER (OP-006)           */}
      {/* ============================================================== */}
      {subTab === 'checkin' && (
        <section className="ops-panel">
          <div className="ops-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2>BẢNG KIỂM SOÁT ĐIỂM DANH & NO-SHOW (CHECK-IN BOARD • OP-006)</h2>
              <HelpPopover
                title="Quy Tắc Điểm Danh & Xử Lý No-Show"
                summary="Mỗi thành viên tự điểm danh trên thiết bị di động trước giờ thi đấu. Hệ thống khóa danh sách tại mốc T-15m."
                bullets={[
                  'Mốc T-30m đến T-15m: Cửa sổ điểm danh cho toàn bộ tuyển thủ.',
                  'Quy trình 3 lần gọi: Nếu đội thiếu người, Operator ghi nhận đủ 3 lần liên hệ (T-20m, T-10m, T-5m).',
                  'Quá hạn T-15m thiếu quân: Xử thua Forfeit 0-2, hoàn cọc cho thành viên có mặt và phạt cọc người vắng mặt.',
                ]}
              />
            </div>
            <div className="header-actions-group">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => showToast('Đã phát thông báo đẩy khẩn cấp tới 3 tuyển thủ chưa check-in!')}
              >
                🔔 PHÁT CẢNH BÁO PUSH TỚI TUYỂN THỦ CHƯA CHECK-IN
              </button>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="checkin-toolbar">
            <div className="filter-chips">
              <button
                type="button"
                className={`chip-btn ${checkinFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setCheckinFilter('ALL')}
              >
                Tất cả các đội ({teams.length})
              </button>
              <button
                type="button"
                className={`chip-btn ${checkinFilter === 'READY' ? 'active' : ''}`}
                onClick={() => setCheckinFilter('READY')}
              >
                Đã đủ quân 5/5 ({teams.filter((t) => t.checkedInCount === t.totalMembers).length})
              </button>
              <button
                type="button"
                className={`chip-btn ${checkinFilter === 'WARNING' ? 'active' : ''}`}
                onClick={() => setCheckinFilter('WARNING')}
              >
                Chưa đủ quân ({teams.filter((t) => t.checkedInCount < t.totalMembers).length})
              </button>
            </div>
          </div>

          {/* Table Teams */}
          <div className="table-responsive">
            <table className="ops-table">
              <thead>
                <tr>
                  <th>ĐỘI TUYỂN</th>
                  <th>TAG</th>
                  <th>ĐỘI TRƯỞNG & GAME UID</th>
                  <th>TIẾN ĐỘ CHECK-IN</th>
                  <th>TRẠNG THÁI</th>
                  <th>TRACKER LIÊN HỆ NO-SHOW (3 LẦN GỌI)</th>
                  <th>THAO TÁC</th>
                </tr>
              </thead>
              <tbody>
                {teams
                  .filter((t) => {
                    if (checkinFilter === 'READY') return t.checkedInCount === t.totalMembers;
                    if (checkinFilter === 'WARNING') return t.checkedInCount < t.totalMembers;
                    return true;
                  })
                  .map((t) => {
                    const isFull = t.checkedInCount === t.totalMembers;
                    return (
                      <tr key={t.id} className={!isFull ? 'row-warning' : ''}>
                        <td>
                          <strong>{t.name}</strong>
                          {t.isNoShowPenalized && (
                            <span className="badge-tag alert ml-2">ĐÃ XỬ THUA NO-SHOW</span>
                          )}
                        </td>
                        <td>
                          <span className="tag-pill font-mono">{t.tag}</span>
                        </td>
                        <td>
                          <div>{t.captain}</div>
                          <code className="text-xs text-muted font-mono">{t.captainUid}</code>
                        </td>
                        <td>
                          <div className="checkin-progress-dots">
                            <span className="dots font-mono">
                              {'● '.repeat(t.checkedInCount)}
                              {'○ '.repeat(t.totalMembers - t.checkedInCount)}
                            </span>
                            <span className="count font-mono font-bold">
                              ({t.checkedInCount}/{t.totalMembers})
                            </span>
                          </div>
                        </td>
                        <td>
                          {isFull ? (
                            <span className="status-pill success">HỢP LỆ (READY)</span>
                          ) : (
                            <span className="status-pill alert">THIẾU {t.totalMembers - t.checkedInCount} NGƯỜI</span>
                          )}
                        </td>
                        <td>
                          {isFull ? (
                            <span className="text-xs text-muted">Không cần liên hệ</span>
                          ) : (
                            <div className="contact-tracker-btns">
                              <button
                                type="button"
                                className={`btn-contact ${t.contact1Time ? 'done' : ''}`}
                                title={t.contact1Time || 'Gọi lần 1 (T-20m)'}
                                onClick={() => handleRecordContact(t.id, 1)}
                              >
                                {t.contact1Time ? '✓ Lần 1' : '📞 Lần 1'}
                              </button>
                              <button
                                type="button"
                                className={`btn-contact ${t.contact2Time ? 'done' : ''}`}
                                title={t.contact2Time || 'Gọi lần 2 (T-10m)'}
                                onClick={() => handleRecordContact(t.id, 2)}
                              >
                                {t.contact2Time ? '✓ Lần 2' : '📞 Lần 2'}
                              </button>
                              <button
                                type="button"
                                className={`btn-contact warning ${t.contact3Time ? 'done' : ''}`}
                                title={t.contact3Time || 'Gọi lần 3 (T-5m Hạn chót)'}
                                onClick={() => handleRecordContact(t.id, 3)}
                              >
                                {t.contact3Time ? '✓ Lần 3' : '⚠️ Lần 3'}
                              </button>
                            </div>
                          )}
                        </td>
                        <td>
                          {isFull ? (
                            <button type="button" className="btn-table" disabled>
                              ĐỦ ĐIỀU KIỆN
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-table danger"
                              disabled={t.isNoShowPenalized}
                              onClick={() => setAdjudicatingTeam(t)}
                            >
                              {t.isNoShowPenalized ? 'ĐÃ XỬ THUA FORFEIT' : 'THẨM TRA NO-SHOW'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ============================================================== */}
      {/* SUBTAB 04: HANDOVER & COMPLETION (OP-010)                      */}
      {/* ============================================================== */}
      {subTab === 'handover' && (
        <section className="ops-panel">
          <div className="ops-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2>NGHIỆM THU & BÀN GIAO CA TRỰC (COMPLETION & HANDOVER • OP-010)</h2>
              <HelpPopover
                title="Quy Trình Nghiệm Thu & Giải Ngân Sổ Cái Kép"
                summary="Sau khi trận Chung kết hoàn tất, Operator rà soát checklist 4 điều kiện để tự động giải ngân hoa hồng và quỹ thưởng."
                bullets={[
                  'Hoa hồng Operator (5% quỹ giải) được chuyển trực tiếp vào Ví V ngay khi ký duyệt nghiệm thu.',
                  'Quỹ thưởng Top 1 / Top 2 / Top 3 được giải ngân đồng thời từ tài khoản Escrow.',
                ]}
              />
            </div>
            {handoverCompleted && (
              <span className="status-pill success font-mono">
                ✓ ĐÃ NGHIỆM THU CA TRỰC • SỔ CÁI KÉP HOÀN TẤT
              </span>
            )}
          </div>

          <div className="handover-grid">
            {/* Checklist */}
            <div className="handover-checklist">
              <div className="section-hud-header">
                <div className="hud-title-wrap">
                  <span className="hud-icon-badge cyan">📋</span>
                  <div>
                    <span className="hud-kicker">QUALITY ASSURANCE • SPEC §20.6</span>
                    <h3 className="hud-title">CHECKLIST NGHIỆM THU ĐIỀU KIỆN (4 INVARIANTS)</h3>
                  </div>
                </div>
                <span className="badge-tag cyan font-mono">
                  {checklistFinalMatchDone ? '4/4 HOÀN TẤT' : '3/4 TIẾN ĐỘ'}
                </span>
              </div>

              <div className="check-item done">
                <span className="check-icon">✓</span>
                <div>
                  <strong>Check-in và khóa đội hình T-3h hoàn tất:</strong>
                  <p>16/16 Đội tuyển đã được kiểm tra điều kiện và tài khoản Game UID hợp lệ.</p>
                </div>
              </div>

              <div className="check-item done">
                <span className="check-icon">✓</span>
                <div>
                  <strong>Xử lý toàn bộ tranh chấp vòng Tứ kết:</strong>
                  <p>Vụ việc #DSP-LQ-001 đã được ban hành phán quyết L1 và không phát sinh kháng cáo.</p>
                </div>
              </div>

              <div className={`check-item ${checklistFinalMatchDone ? 'done' : 'pending'}`}>
                <span className="check-icon">{checklistFinalMatchDone ? '✓' : '⏳'}</span>
                <div>
                  <strong>15/15 Trận đấu đạt trạng thái FINAL:</strong>
                  <p>
                    {checklistFinalMatchDone
                      ? 'Trận Chung kết tổng đã kết thúc với chiến thắng 3 - 1 cho Saigon Flash Academy!'
                      : 'Chờ trận Chung kết tổng hoàn tất tỉ số chính thức.'}
                  </p>
                  {!checklistFinalMatchDone && (
                    <button
                      type="button"
                      className="btn-action cyan mt-2 text-xs"
                      onClick={() => {
                        setChecklistFinalMatchDone(true);
                        showToast('Đã mô phỏng kết thúc trận Chung kết (FINAL)!');
                      }}
                    >
                      ⚡ Mô phỏng kết thúc Chung kết (SFA thắng 3-1)
                    </button>
                  )}
                </div>
              </div>

              <div className={`check-item ${checklistFinalMatchDone ? 'done' : 'pending'}`}>
                <span className="check-icon">{checklistFinalMatchDone ? '✓' : '⏳'}</span>
                <div>
                  <strong>Kích hoạt Transactional Outbox giải ngân Quỹ giải:</strong>
                  <p>
                    Hệ thống tự động phân bổ 800 V từ Quỹ ký quỹ Escrow: 40 V (5% Operator) + 760 V (Giải thưởng Top 4).
                  </p>
                </div>
              </div>
            </div>

            {/* Reward Payout Breakdown */}
            <div className="handover-payout-box laser-scan-border card-tactile-lift">
              <div className="section-hud-header">
                <div className="hud-title-wrap">
                  <span className="hud-icon-badge gold">💰</span>
                  <div>
                    <span className="hud-kicker">FINANCIAL SETTLEMENT</span>
                    <h3 className="hud-title">BẢNG KẾT TOÁN PHÂN BỔ TÀI CHÍNH</h3>
                  </div>
                </div>
                <span className="badge-tag gold font-mono">QUỸ GIẢI: 800 V</span>
              </div>

              <div className="payout-row highlight">
                <span>HOA HỒNG OPERATOR (5%):</span>
                <strong className="text-cyan font-mono text-lg">+40 V</strong>
              </div>

              <div className="payout-divider" />

              <div className="payout-row">
                <span>🏆 Quán quân (Hạng 1 - 50%):</span>
                <strong className="text-gold font-mono">400 V</strong>
              </div>
              <div className="payout-row">
                <span>🥈 Á quân (Hạng 2 - 25%):</span>
                <strong className="font-mono">200 V</strong>
              </div>
              <div className="payout-row">
                <span>🥉 Hạng 3 & 4 (Mỗi đội 12.5%):</span>
                <strong className="font-mono">100 V (50 V x 2)</strong>
              </div>
              <div className="payout-row text-muted">
                <span>Phí duy trì nền tảng Platform Fee (7.5%):</span>
                <strong className="font-mono">60 V</strong>
              </div>

              <div className="payout-total">
                <span>TỔNG QUỸ GIẢI ĐÃ HOLD BAN ĐẦU:</span>
                <strong className="text-gold font-mono text-lg">800 V</strong>
              </div>

              <div className="handover-action-wrap mt-4">
                <LoadingButton
                  variant="primary"
                  className="btn-large-primary btn-cyber-glow"
                  disabled={!checklistFinalMatchDone || handoverCompleted}
                  isLoading={isCompletingHandover}
                  loadingText="Đang kết toán sổ cái kép & giải ngân..."
                  onClick={handleCompleteHandover}
                >
                  {handoverCompleted
                    ? '✓ CA TRỰC ĐÃ NGHIỆM THU THÀNH CÔNG'
                    : 'HOÀN TẤT CA TRỰC & KÝ DUYỆT NGHIỆM THU (40 V)'}
                </LoadingButton>
              </div>
            </div>
          </div>
        </section>
      )}
      </div>

      {/* No-show Adjudication Modal (Spec v2.5 §9.4 & §20.6) */}
      {adjudicatingTeam && (
        <NoShowAdjudicationModal
          team={adjudicatingTeam}
          isOpen={true}
          onClose={() => setAdjudicatingTeam(null)}
          onConfirmForfeit={handleConfirmForfeit}
        />
      )}
    </div>
  );
}


