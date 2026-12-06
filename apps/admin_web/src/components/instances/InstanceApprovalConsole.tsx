'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { adminApi, adminFetchJson, fetchAdminDbSync, subscribeAdminSession } from '../../lib/api-client';
import { FunnelChart, GaugeChart, BarChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';

interface TournamentInstance {
  id: string;
  name: string;
  game: string;
  formatType: 'MOBA_16' | 'BR_52';
  slotTime: string;
  rosterLockDeadline: string;
  capacityTeams: number;
  readyTeams: number;
  formingTeams: number;
  status:
    | 'REGISTRATION_OPEN'
    | 'CONSOLIDATION'
    | 'READY_FOR_APPROVAL'
    | 'APPROVED'
    | 'ROSTER_LOCKED'
    | 'LIVE'
    | 'COMPLETED'
    | 'CANCELLED';
  operatorId: string;
  operatorName: string;
  operatorCallsign: string;
  operatorDutyStatus: 'ONLINE' | 'AWAY' | 'DND';
  operatorReliability: number;
  totalEscrowHeld: number;
  isSettlementFrozen?: boolean;
}

interface LiveMatchNode {
  id: string;
  roundLabel: string;
  teamA: { name: string; tag: string; captain: string; kills: number; gold: string; towers: string; claim: string };
  teamB: { name: string; tag: string; captain: string; kills: number; gold: string; towers: string; claim: string };
  status: 'PLAYING' | 'DISPUTED' | 'FINAL' | 'FROZEN';
  winnerTag?: string;
  lobbyRoomId: string;
  lobbyPassword: string;
  l1OperatorNote: string;
  chatMemberCount: number;
}

interface QuickChatMsg {
  id: string;
  senderRole: 'SUPER_ADMIN' | 'OPERATOR' | 'CAPTAIN_A' | 'CAPTAIN_B';
  senderName: string;
  time: string;
  text: string;
}

const INITIAL_INSTANCES: TournamentInstance[] = [
  {
    id: '66666666-0000-4000-8000-000000000001',
    name: 'Liên Quân Cộng Đồng — Mùa 1 (Sơ Đồ 16 Đội Knockout)',
    game: 'Liên Quân Mobile 5v5',
    formatType: 'MOBA_16',
    slotTime: 'Hôm nay, 19:00 (UTC+7)',
    rosterLockDeadline: 'Hôm nay, 16:00 (T-3h)',
    capacityTeams: 16,
    readyTeams: 16,
    formingTeams: 0,
    status: 'READY_FOR_APPROVAL',
    operatorId: 'OP-VN-089',
    operatorName: 'Hoàng Nam (Tier 2 Silver)',
    operatorCallsign: 'Alex_Ref',
    operatorDutyStatus: 'ONLINE',
    operatorReliability: 98.5,
    totalEscrowHeld: 800,
    isSettlementFrozen: false,
  },
  {
    id: '66666666-0000-4000-8000-000000000002',
    name: 'Free Fire Sinh Tồn Ao Làng S1 (52 Tuyển Thủ • 13 Squads)',
    game: 'Free Fire Battle Royale (52 Tuyển Thủ)',
    formatType: 'BR_52',
    slotTime: 'Đang diễn ra • Bo 4/6',
    rosterLockDeadline: 'Đã khóa T-3h',
    capacityTeams: 13,
    readyTeams: 13,
    formingTeams: 0,
    status: 'LIVE',
    operatorId: 'OP-8801',
    operatorName: 'Nguyễn Tuấn Minh (Tier 1 Gold)',
    operatorCallsign: 'Minh_Arbiter',
    operatorDutyStatus: 'ONLINE',
    operatorReliability: 99.4,
    totalEscrowHeld: 1300,
    isSettlementFrozen: false,
  },
];

const INITIAL_LIVE_MATCHES: LiveMatchNode[] = [
  {
    id: 'QF-01',
    roundLabel: 'TỨ KẾT 01 (1 VÁN QUYẾT ĐỊNH)',
    teamA: {
      name: 'Saigon Flash Academy',
      tag: 'SFA',
      captain: 'SFA.Captain (LQ_8829103)',
      kills: 16,
      gold: '74.5k',
      towers: '7 / 9',
      claim: 'KHAI THẮNG (Ảnh hợp lệ 98.7%)',
    },
    teamB: {
      name: 'V Gaming Youth',
      tag: 'VGY',
      captain: 'VGY.Captain (LQ_9102847)',
      kills: 15,
      gold: '73.8k',
      towers: '7 / 9',
      claim: 'KHIẾU NẠI (Ảnh lệch Timestamp)',
    },
    status: 'DISPUTED',
    lobbyRoomId: 'ROOM_LQ_QF01',
    lobbyPassword: 'PASS_QF01_2026',
    l1OperatorNote: 'Trọng tài Hoàng Nam (OP-VN-089) đang đối chiếu 2 ảnh màn hình kết quả do SFA và VGY gửi lên.',
    chatMemberCount: 11,
  },
  {
    id: 'QF-02',
    roundLabel: 'TỨ KẾT 02 (1 VÁN QUYẾT ĐỊNH)',
    teamA: {
      name: 'Dragon Slayer Club',
      tag: 'DSC',
      captain: 'DSC.Dat (LQ_4719204)',
      kills: 19,
      gold: '68.2k',
      towers: '9 / 9',
      claim: '🏆 WIN (Đã xác nhận)',
    },
    teamB: {
      name: 'Bacon Time VN',
      tag: 'BTM',
      captain: 'BTM.Bao (LQ_1029384)',
      kills: 8,
      gold: '54.1k',
      towers: '2 / 9',
      claim: '💀 LOSS',
    },
    status: 'FINAL',
    winnerTag: 'DSC',
    lobbyRoomId: 'ROOM_LQ_QF02',
    lobbyPassword: 'PASS_QF02_2026',
    l1OperatorNote: 'Trọng tài Hoàng Nam đã chốt DSC thắng và đẩy tự động lên nhánh Bán kết #SF-01.',
    chatMemberCount: 11,
  },
  {
    id: 'QF-03',
    roundLabel: 'TỨ KẾT 03 (1 VÁN QUYẾT ĐỊNH)',
    teamA: {
      name: 'Team Flash Junior',
      tag: 'TFJ',
      captain: 'TFJ.Leader (LQ_5512901)',
      kills: 11,
      gold: '49.0k',
      towers: '4 / 9',
      claim: '⚔️ ĐANG GIAO TRANH (Phút 16:40)',
    },
    teamB: {
      name: 'V Gaming Rising',
      tag: 'VGR',
      captain: 'VGR.Ace (LQ_6630192)',
      kills: 10,
      gold: '48.2k',
      towers: '3 / 9',
      claim: '⚔️ ĐANG GIAO TRANH (Phút 16:40)',
    },
    status: 'PLAYING',
    lobbyRoomId: 'ROOM_LQ_QF03',
    lobbyPassword: 'PASS_QF03_2026',
    l1OperatorNote: '10/10 tuyển thủ đang thi đấu bình thường trong phòng Custom Lobby.',
    chatMemberCount: 11,
  },
  {
    id: 'BR-01',
    roundLabel: 'PHÒNG SINH TỒN 52 TUYỂN THỦ (13 SQUADS)',
    teamA: {
      name: 'Top 1 Tạm Tính: [SFA] Trần Thế Vinh',
      tag: 'SFA',
      captain: 'SFA.Vinh (14 Kills • #1 Booyah)',
      kills: 14,
      gold: '38 Điểm',
      towers: 'Sống sót #1',
      claim: 'Đã nộp ảnh màn hình #1 Booyah',
    },
    teamB: {
      name: 'Top 2 Tạm Tính: [VGY] Lê Hoàng Nam',
      tag: 'VGY',
      captain: 'VGY.Nam (11 Kills • #2)',
      kills: 11,
      gold: '29 Điểm',
      towers: 'Hạng #2',
      claim: 'Đã nộp ảnh màn hình #2',
    },
    status: 'PLAYING',
    lobbyRoomId: 'FF_SURVIVAL_52P',
    lobbyPassword: 'BOOYAH_52',
    l1OperatorNote: 'Nhóm Chat Kín 53 thành viên (52 tuyển thủ + Operator) đang hoạt động ổn định.',
    chatMemberCount: 53,
  },
];

export function InstanceApprovalConsole() {
  const [instances, setInstances] = useState<TournamentInstance[]>(INITIAL_INSTANCES);
  const [instanceSearch, setInstanceSearch] = useState('');
  const [instanceStatusFilter, setInstanceStatusFilter] = useState<'ALL' | 'READY_FOR_APPROVAL' | 'LIVE' | 'OTHER'>('ALL');
  const [matchSearch, setMatchSearch] = useState('');
  const [selectedInstance, setSelectedInstance] = useState<TournamentInstance>(INITIAL_INSTANCES[0]);
  const [liveMatches, setLiveMatches] = useState<LiveMatchNode[]>(INITIAL_LIVE_MATCHES);
  const [overwatchMatch, setOverwatchMatch] = useState<LiveMatchNode | null>(null);
  const [inspectScreenshotSide, setInspectScreenshotSide] = useState<'A' | 'B' | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  // Sync deep-link ?sub=approvals|live|all and ?focus=<id> from URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncDeepLinkFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get('sub');
      const focus = params.get('focus')?.trim() || '';
      if (sub === 'approvals') {
        setInstanceStatusFilter('READY_FOR_APPROVAL');
      } else if (sub === 'live') {
        setInstanceStatusFilter('LIVE');
      } else if (sub === 'locked' || sub === 'other') {
        setInstanceStatusFilter('OTHER');
      } else if (sub === 'all') {
        setInstanceStatusFilter('ALL');
      }
      if (focus) {
        setInstanceSearch(focus);
      }
    };
    syncDeepLinkFromUrl();
    window.addEventListener('popstate', syncDeepLinkFromUrl);
    window.addEventListener('tvp:deeplink', syncDeepLinkFromUrl);
    return () => {
      window.removeEventListener('popstate', syncDeepLinkFromUrl);
      window.removeEventListener('tvp:deeplink', syncDeepLinkFromUrl);
    };
  }, []);

  // Admin Override Lobby & Chat inside Overwatch Modal
  const [overrideRoomId, setOverrideRoomId] = useState('');
  const [overridePassword, setOverridePassword] = useState('');
  const [adminChatInput, setAdminChatInput] = useState('');
  const [chatFeedByMatch, setChatFeedByMatch] = useState<Record<string, QuickChatMsg[]>>({
    'QF-01': [
      {
        id: 'm-1',
        senderRole: 'OPERATOR',
        senderName: 'Trọng tài Hoàng Nam (OP-VN-089)',
        time: '18:55',
        text: '🔑 [PHÁT PHÒNG LOBBY]: Room ID: ROOM_LQ_QF01 • Pass: PASS_QF01_2026. Mời 10 tuyển thủ 2 đội SFA và VGY vào đúng vị trí!',
      },
      {
        id: 'm-2',
        senderRole: 'CAPTAIN_A',
        senderName: 'SFA.Captain (Đội Xanh)',
        time: '19:18',
        text: 'Đội SFA đã chụp màn hình kết quả thắng 16-15 Kills (7/9 trụ) gửi lên hệ thống.',
      },
      {
        id: 'm-3',
        senderRole: 'CAPTAIN_B',
        senderName: 'VGY.Captain (Đội Đỏ)',
        time: '19:19',
        text: 'Bên VGY khiếu nại pha combat cuối bị lag server, yêu cầu Trọng tài và Admin kiểm tra.',
      },
    ],
  });

  // Admin Directive to Operator Modal
  const [isDirectiveModalOpen, setIsDirectiveModalOpen] = useState(false);
  const [directiveText, setDirectiveText] = useState(
    'Yêu cầu Trọng tài kiểm tra kỹ Timestamp trên 2 ảnh chụp màn hình trận #QF-01 trước khi khóa kết quả.'
  );

  const [notification, setNotification] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [selectedReplacementOp, setSelectedReplacementOp] = useState('OP-01');

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const showNotice = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5500);
  };

  // Load real instances from DB when API is running
  const loadRealInstances = async () => {
    try {
      const [res, dbSyncRes] = await Promise.allSettled([
        adminApi.GET('/admin/tournaments/instances', {
          params: {
            query: { status: 'ALL', limit: 50 },
          },
        }),
        fetchAdminDbSync('overview'),
      ]);

      if (
        dbSyncRes.status === 'fulfilled' &&
        dbSyncRes.value.apiRunning &&
        dbSyncRes.value.dbConnected &&
        Array.isArray(dbSyncRes.value.data?.overview?.instances) &&
        dbSyncRes.value.data.overview.instances.length > 0
      ) {
        const dbItems = dbSyncRes.value.data.overview.instances;
        const mappedDb: TournamentInstance[] = dbItems.map((i: any, idx: number) => {
          const isBr = String(i.gameName || '').toUpperCase().includes('FREE') || String(i.gameName || '').toUpperCase().includes('PUBG');
          return {
            id: i.id,
            name: i.name || 'Giải đấu Cộng đồng',
            game: i.gameName || 'Liên Quân Mobile 5v5',
            formatType: isBr ? 'BR_52' : 'MOBA_16',
            slotTime: i.startsAt ? new Date(i.startsAt).toLocaleString('vi-VN') : 'Hôm nay, 19:00 (UTC+7)',
            rosterLockDeadline: i.rosterLockDeadline
              ? new Date(i.rosterLockDeadline).toLocaleString('vi-VN')
              : 'Hôm nay, 16:00 (T-3h)',
            capacityTeams: Number(i.capacityTeams || (isBr ? 13 : 16)),
            readyTeams: Number(i.readyTeams || (isBr ? 13 : 16)),
            formingTeams: Math.max(0, Number(i.claimedTeams || 0) - Number(i.readyTeams || 0)),
            status:
              i.status === 'OPEN' || i.status === 'PENDING_ADMIN_APPROVAL' || i.status === 'CAPACITY_FILLED'
                ? 'READY_FOR_APPROVAL'
                : (i.status as any),
            operatorId: idx === 0 ? 'OP-VN-089' : 'OP-8801',
            operatorName: i.operatorName || 'Hoàng Nam (Tier 2 Silver)',
            operatorCallsign: idx === 0 ? 'Alex_Ref' : 'Minh_Arbiter',
            operatorDutyStatus: 'ONLINE',
            operatorReliability: 98.5,
            totalEscrowHeld: Number(i.escrowHeldV || i.prizePoolV || 800),
          };
        });
        setInstances(mappedDb);
        setSelectedInstance(mappedDb[0]);
      }

      if (res.status === 'fulfilled') {
        const rawItems = (res.value.data?.data as { items?: unknown[] } | undefined)?.items;
        if (Array.isArray(rawItems) && rawItems.length > 0) {
          showNotice('Đã đồng bộ danh sách giải đấu trực tuyến từ trung tâm điều hành.');
        }
      }
    } catch {
      // Offline fallback
    }
  };

  useEffect(() => {
    loadRealInstances();
    return subscribeAdminSession(() => {
      loadRealInstances();
    });
  }, []);

  const handleApproveInstance = async (instanceId: string) => {
    setIsApproving(true);
    try {
      await adminApi.POST('/admin/tournaments/instances/{id}/approve', {
        params: {
          path: { id: instanceId },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {},
      });
    } catch {
      // Offline demo fallback
    } finally {
      setInstances((prev) =>
        prev.map((inst) => (inst.id === instanceId ? { ...inst, status: 'APPROVED' as const } : inst))
      );
      setSelectedInstance((prev) => (prev.id === instanceId ? { ...prev, status: 'APPROVED' } : prev));
      setIsApproving(false);
      showNotice(
        `✓ Đã phê duyệt giải đấu ${instanceId.slice(0, 8)} thành công! Trạng thái chuyển sang APPROVED, sẵn sàng khóa đội hình lúc T-3h.`
      );
    }
  };

  const handleEvaluateWindows = async () => {
    setIsEvaluating(true);
    try {
      await adminApi.POST('/admin/tournaments/evaluate-windows', {
        params: {
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {},
      });
    } catch {
      // Fallback
    } finally {
      setIsEvaluating(false);
      showNotice('⚡ Đã kích hoạt rà soát khung giờ đăng ký và kiểm tra đủ đội trên toàn hệ thống.');
    }
  };

  const handleInstanceLifecycleAction = async (
    instanceId: string,
    action: 'final-lock' | 'complete' | 'cancel'
  ) => {
    playApprovalChime();
    const encodedId = encodeURIComponent(instanceId);
    const res = await adminFetchJson(`/admin/tournaments/instances/${encodedId}/${action}`, {
      method: 'POST',
      body: {
        reason: `Admin triggered lifecycle command: ${action}`,
      },
    });

    const nextStatusMap: Record<'final-lock' | 'complete' | 'cancel', TournamentInstance['status']> = {
      'final-lock': 'ROSTER_LOCKED',
      complete: 'COMPLETED',
      cancel: 'CANCELLED',
    };
    const nextStatus = nextStatusMap[action];

    setInstances((prev) =>
      prev.map((inst) => (inst.id === instanceId ? { ...inst, status: nextStatus } : inst))
    );
    setSelectedInstance((prev) => (prev.id === instanceId ? { ...prev, status: nextStatus } : prev));

    const labelMap: Record<'final-lock' | 'complete' | 'cancel', string> = {
      'final-lock': `🔒 ${res.ok ? '[LIVE API] ' : ''}Đã khóa đội hình T-3h (FINAL-LOCK) cho giải ${instanceId.slice(0, 12)}!`,
      complete: `🏁 ${res.ok ? '[LIVE API] ' : ''}Đã đóng và hoàn tất giải đấu ${instanceId.slice(0, 12)} (COMPLETED)!`,
      cancel: `⛔ ${res.ok ? '[LIVE API] ' : ''}Đã hủy giải đấu ${instanceId.slice(0, 12)} và kích hoạt hoàn ký quỹ Escrow!`,
    };
    showNotice(labelMap[action]);
  };

  const handleReassignOperator = async () => {
    const opMap: Record<string, { name: string; callsign: string; reliability: number }> = {
      'OP-01': { name: 'Quốc Bảo (Tier 1 Gold - Senior)', callsign: 'Bao_ChiefRef', reliability: 99.9 },
      'OP-03': { name: 'Khánh Linh (Tier 2 Silver)', callsign: 'Linh_Ref', reliability: 98.7 },
      'OP-ADMIN': { name: 'Hoàng Nam (SUPER ADMIN TIẾP QUẢN)', callsign: 'SuperAdmin_L2', reliability: 100.0 },
    };

    const targetOp = opMap[selectedReplacementOp];
    if (!targetOp) return;

    await adminFetchJson('/admin/operators/assignments', {
      method: 'POST',
      body: {
        tournamentInstanceId: selectedInstance.id,
        operatorId: selectedReplacementOp,
        reason: 'Admin hot-swap operator assignment',
      },
    });

    setIsReassignModalOpen(false);
    const updated = instances.map((inst) => {
      if (inst.id === selectedInstance.id) {
        return {
          ...inst,
          operatorId: selectedReplacementOp,
          operatorName: targetOp.name,
          operatorCallsign: targetOp.callsign,
          operatorReliability: targetOp.reliability,
        };
      }
      return inst;
    });
    setInstances(updated);
    setSelectedInstance((prev) => ({
      ...prev,
      operatorId: selectedReplacementOp,
      operatorName: targetOp.name,
      operatorCallsign: targetOp.callsign,
      operatorReliability: targetOp.reliability,
    }));
    showNotice(
      selectedReplacementOp === 'OP-ADMIN'
        ? `⚡ SUPER ADMIN đã trực tiếp tiếp quản quyền điều hành giải đấu ${selectedInstance.name}!`
        : `🔄 Đã thay thế nóng Trọng tài sang ${targetOp.name} cho giải đấu ${selectedInstance.name}.`
    );
  };

  // Open Match Overwatch & Override Modal
  const handleOpenMatchOverwatch = (m: LiveMatchNode) => {
    playClickPulse();
    setOverwatchMatch(m);
    setOverrideRoomId(m.lobbyRoomId);
    setOverridePassword(m.lobbyPassword);
  };

  // Admin L2 Override Match Result
  const handleAdminOverrideMatchResult = async (
    matchId: string,
    action: 'WIN_A' | 'WIN_B' | 'REMATCH' | 'FREEZE'
  ) => {
    if (!overwatchMatch) return;
    playApprovalChime();

    const timeNow = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    let systemAnnouncement = '';
    let nextStatus: LiveMatchNode['status'] = overwatchMatch.status;
    let nextWinnerTag: string | undefined = overwatchMatch.winnerTag;

    if (action === 'WIN_A') {
      nextStatus = 'FINAL';
      nextWinnerTag = overwatchMatch.teamA.tag;
      systemAnnouncement = `⚖️ [PHÁN QUYẾT GHI ĐÈ ADMIN L2]: Super Admin đã xác nhận đội [${overwatchMatch.teamA.tag}] ${overwatchMatch.teamA.name} CHIẾN THẮNG và đi tiếp vào nhánh tiếp theo!`;
    } else if (action === 'WIN_B') {
      nextStatus = 'FINAL';
      nextWinnerTag = overwatchMatch.teamB.tag;
      systemAnnouncement = `⚖️ [PHÁN QUYẾT GHI ĐÈ ADMIN L2]: Super Admin đã đảo ngược phán quyết, xác nhận đội [${overwatchMatch.teamB.tag}] ${overwatchMatch.teamB.name} CHIẾN THẮNG!`;
    } else if (action === 'REMATCH') {
      nextStatus = 'PLAYING';
      nextWinnerTag = undefined;
      systemAnnouncement = `🔄 [LỆNH ĐẤU LẠI TỪ ADMIN L2]: Super Admin yêu cầu 2 đội [${overwatchMatch.teamA.tag}] và [${overwatchMatch.teamB.tag}] vào lại phòng Lobby để ĐẤU LẠI (REMATCH)!`;
    } else {
      nextStatus = 'FROZEN';
      systemAnnouncement = `⏸️ [ĐÓNG BĂNG TRẬN ĐẤU]: Super Admin đã tạm đóng băng nhánh #${matchId} để kiểm tra bằng chứng chống gian lận.`;
    }

    const encodedMatch = encodeURIComponent(matchId.replace(/^#/, ''));
    await adminFetchJson(`/admin/tournaments/matches/${encodedMatch}/resolve-dispute`, {
      method: 'POST',
      body: {
        action,
        winnerTag: nextWinnerTag,
        note: systemAnnouncement,
      },
    });
    if (action === 'WIN_A' || action === 'WIN_B') {
      await adminFetchJson(`/admin/tournaments/matches/${encodedMatch}/finalize-result`, {
        method: 'POST',
        body: {
          winnerTag: nextWinnerTag,
          decidedBy: 'SUPER_ADMIN_L2',
        },
      });
    }

    const updatedMatch: LiveMatchNode = {
      ...overwatchMatch,
      status: nextStatus,
      winnerTag: nextWinnerTag,
      l1OperatorNote: systemAnnouncement,
    };

    setLiveMatches((prev) => prev.map((item) => (item.id === matchId ? updatedMatch : item)));
    setOverwatchMatch(updatedMatch);

    setChatFeedByMatch((prev) => ({
      ...prev,
      [matchId]: [
        ...(prev[matchId] || []),
        {
          id: `adm-${Date.now()}`,
          senderRole: 'SUPER_ADMIN',
          senderName: '🛡️ SUPER ADMIN (L2 OVERRIDE)',
          time: timeNow,
          text: systemAnnouncement,
        },
      ],
    }));

    showNotice(systemAnnouncement);
  };

  // Admin Override Lobby Broadcast into Quick Chat
  const handleAdminBroadcastLobby = async () => {
    if (!overwatchMatch) return;
    playClickPulse();
    const encodedMatch = encodeURIComponent(overwatchMatch.id.replace(/^#/, ''));
    await adminFetchJson(`/tournaments/matches/${encodedMatch}/room`, {
      method: 'PATCH',
      body: {
        room_code: overrideRoomId,
        room_password: overridePassword,
      },
    });
    const timeNow = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const msgText = `🔑 [ADMIN CẤP PHÒNG LOBBY KHẨN CẤP]: Room ID: ${overrideRoomId} • Mật khẩu: ${overridePassword}. Yêu cầu toàn bộ tuyển thủ vào phòng ngay!`;

    const updated: LiveMatchNode = {
      ...overwatchMatch,
      lobbyRoomId: overrideRoomId,
      lobbyPassword: overridePassword,
    };
    setOverwatchMatch(updated);
    setLiveMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));

    setChatFeedByMatch((prev) => ({
      ...prev,
      [updated.id]: [
        ...(prev[updated.id] || []),
        {
          id: `lobby-${Date.now()}`,
          senderRole: 'SUPER_ADMIN',
          senderName: '🛡️ SUPER ADMIN (LOBBY OVERRIDE)',
          time: timeNow,
          text: msgText,
        },
      ],
    }));

    showNotice(`🔑 Đã phát mã phòng ${overrideRoomId} trực tiếp vào Nhóm Chat Kín #${updated.id}!`);
  };

  // Send Super Admin Message to Match Quick Chat
  const handleSendAdminChat = () => {
    if (!overwatchMatch || !adminChatInput.trim()) return;
    const timeNow = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const text = adminChatInput.trim();
    setChatFeedByMatch((prev) => ({
      ...prev,
      [overwatchMatch.id]: [
        ...(prev[overwatchMatch.id] || []),
        {
          id: `chat-${Date.now()}`,
          senderRole: 'SUPER_ADMIN',
          senderName: '🛡️ SUPER ADMIN (CHỈ HUY GIẢI)',
          time: timeNow,
          text,
        },
      ],
    }));
    setAdminChatInput('');
  };

  const filteredInstances = instances.filter((inst) => {
    const matchStatus =
      instanceStatusFilter === 'ALL'
        ? true
        : instanceStatusFilter === 'READY_FOR_APPROVAL'
          ? inst.status === 'READY_FOR_APPROVAL'
          : instanceStatusFilter === 'LIVE'
            ? inst.status === 'LIVE' || inst.status === 'APPROVED' || inst.status === 'ROSTER_LOCKED'
            : inst.status === 'REGISTRATION_OPEN' || inst.status === 'CONSOLIDATION' || inst.status === 'CANCELLED' || inst.status === 'COMPLETED';
    const q = instanceSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      inst.id.toLowerCase().includes(q) ||
      inst.name.toLowerCase().includes(q) ||
      inst.game.toLowerCase().includes(q) ||
      inst.operatorCallsign.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const filteredLiveMatches = liveMatches.filter((m) => {
    const q = matchSearch.trim().toLowerCase();
    return (
      !q ||
      m.id.toLowerCase().includes(q) ||
      m.roundLabel.toLowerCase().includes(q) ||
      m.teamA.name.toLowerCase().includes(q) ||
      m.teamB.name.toLowerCase().includes(q)
    );
  });

  const instancesPager = useTablePagination(filteredInstances, 8);
  const matchesPager = useTablePagination(filteredLiveMatches, 10);

  return (
    <div className="instance-approval-console">
      {/* Toast Notification */}
      {notification && (
        <div className="toast-notification info">
          <span>{notification}</span>
        </div>
      )}

      {/* Compact Invariant Header Bar with (?) HelpPopover */}
      <div className="bento-command-bar" style={{ marginBottom: '16px' }}>
        <div className="bento-command-left">
          <span className="bento-eyebrow-dot" />
          <h2 className="bento-command-title">Lịch Trình, Phê Duyệt & Giám Sát Can Thiệp Trận Đấu</h2>
          <span className="bento-count-chip">LIVE OVERWATCH & L2 OVERRIDE</span>
          <HelpPopover
            title="Quyền Can Thiệp Cấp Cao Của Admin Vào Giải Đấu & Ca Trực"
            summary="Ngoài việc phê duyệt giải đấu (ApproveInstance != Roster Lock T-3h), Admin có toàn quyền theo dõi trực tiếp mọi trận đấu, soi 2 ảnh kết quả đội trưởng, nhắn tin vào Nhóm Chat Kín (11/53 người), cấp phòng Lobby khẩn cấp, ghi đè kết quả L2 hoặc thay thế nóng Trọng tài giữa ca."
          />
        </div>
        <button
          type="button"
          className="btn-secondary-sm"
          disabled={isEvaluating}
          onClick={() => {
            playClickPulse();
            handleEvaluateWindows();
          }}
        >
          {isEvaluating ? '⏳ Đang rà soát...' : '⚡ Rà Soát Window Đăng Ký'}
        </button>
      </div>

      {/* Asymmetric 3-Chart Bento Matrix */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <FunnelChart
          title="Phễu Vòng Đời Giải Đấu & Giám Sát Hiện Trường"
          subtitle="Đo lường từ lúc mở đăng ký đến khởi tranh và quyết toán"
          badge="VÒNG ĐỜI GIẢI"
          bentoSpan="span-5"
          rowTier="row-tier-1"
          steps={[
            { label: 'Mở Gom Đội (Registration Open)', count: 24, percentage: 100, description: 'Tất cả giải đã lên lịch' },
            { label: 'Đủ Đội READY (Chờ Admin Duyệt)', count: 18, percentage: 75.0, description: '16 Đội MOBA / 52 Tuyển thủ BR' },
            { label: 'Admin Phê Duyệt (Approved)', count: 17, percentage: 70.8, color: '#ff2a4b', description: 'Chờ worker khóa đội hình T-3h' },
            { label: 'Đang Thi Đấu & Giám Sát Live', count: 16, percentage: 66.7, color: '#10b981', description: 'Operator L1 + Admin L2 Overwatch' },
          ]}
        />
        <BarChart
          title="Tốc Độ Gom Đội Theo Khung Giờ"
          subtitle="Tốc độ lấp đầy slot đội tuyển vào các ca đấu (phút)"
          badge="TỐC ĐỘ LẤP ĐẦY"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Ca Tối (19:00 - 21:00)', value: 38, formattedValue: '38 phút', subLabel: 'Cao điểm nhất', color: '#ff2a4b' },
            { label: 'Ca Đêm (21:30 - 23:30)', value: 52, formattedValue: '52 phút', subLabel: 'Cộng đồng sôi động', color: '#10b981' },
            { label: 'Ca Chiều (14:00 - 17:00)', value: 85, formattedValue: '85 phút', subLabel: 'Cuối tuần / Sinh viên', color: '#f59e0b' },
          ]}
        />
        <GaugeChart
          title="Tỷ Lệ Đúng Giờ (SLA)"
          subtitle="Giải đấu khởi tranh đúng giờ quy định không bị hoãn"
          value={98.4}
          statusLabel="CHUẨN ESPORTS TỐI ƯU"
          badge="ĐÚNG GIỜ T-0"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          subtext="98.4% giải đấu bắt đầu trận 1 đúng mốc T-0."
        />
      </div>

      <div className="instance-grid-layout">
        {/* Left Column: Instance List */}
        <div className="instance-list-panel">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3>Danh Sách Giải Đấu Cần Quản Lý</h3>
              <HelpPopover
                title="Danh Sách Giải Đấu (Instances)"
                summary="Chọn một giải đấu để phê duyệt, điều động Trọng tài hoặc can thiệp trực tiếp vào các trận đấu đang chạy."
              />
            </div>
            <span className="badge-pill count-primary">{instances.length} Giải đấu</span>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={instanceSearch}
              onChange={(e) => setInstanceSearch(e.target.value)}
              placeholder="Tìm mã giải, tên giải, game, trọng tài..."
              className="expand-audit-input"
              style={{ flex: '1 1 160px', height: '32px' }}
            />
            <select
              value={instanceStatusFilter}
              onChange={(e) => setInstanceStatusFilter(e.target.value as 'ALL' | 'READY_FOR_APPROVAL' | 'LIVE' | 'OTHER')}
              className="expand-audit-input"
              style={{ flex: 'none', height: '32px', minWidth: '130px' }}
            >
              <option value="ALL">Tất cả ({instances.length})</option>
              <option value="READY_FOR_APPROVAL">Chờ duyệt</option>
              <option value="LIVE">Đang chạy / Đã duyệt</option>
              <option value="OTHER">Đăng ký / Khác</option>
            </select>
          </div>

          <div className="instance-cards" style={{ maxHeight: '580px', overflowY: 'auto', paddingRight: '4px' }}>
            {instancesPager.paginatedItems.map((inst) => {
              const isSelected = selectedInstance.id === inst.id;
              const isNeedApproval = inst.status === 'READY_FOR_APPROVAL';

              return (
                <div
                  key={inst.id}
                  className={`instance-card-item ${isSelected ? 'active' : ''} ${isNeedApproval ? 'need-approval' : ''}`}
                  onClick={() => setSelectedInstance(inst)}
                >
                  <div className="card-top-row">
                    <span className="inst-id font-mono">{inst.id.slice(0, 13)}</span>
                    <span className={`status-badge ${inst.status.toLowerCase().replace(/_/g, '-')}`}>
                      {inst.status === 'READY_FOR_APPROVAL' ? 'CHỜ ADMIN DUYỆT' : inst.status}
                    </span>
                  </div>

                  <h4 className="inst-title">{inst.name}</h4>
                  <div className="inst-game-label">{inst.game}</div>

                  <div className="progress-bar-wrap">
                    <div className="progress-labels">
                      <span>Tiến độ đội ngũ:</span>
                      <strong className="font-mono">
                        {inst.readyTeams} / {inst.capacityTeams} READY
                      </strong>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${inst.readyTeams === inst.capacityTeams ? 'full' : ''}`}
                        style={{ width: `${(inst.readyTeams / inst.capacityTeams) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="card-bottom-meta">
                    <div className="meta-time">
                      <span>
                        Khởi tranh: <strong>{inst.slotTime}</strong>
                      </span>
                    </div>
                    <div className="meta-op">
                      <span>
                        Operator: <strong className="text-cyan">{inst.operatorCallsign}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <TablePaginationBar
            totalItems={instancesPager.totalItems}
            page={instancesPager.page}
            pageSize={instancesPager.pageSize}
            onPageChange={instancesPager.setPage}
            onPageSizeChange={instancesPager.setPageSize}
            pageSizeOptions={[8, 15, 30]}
            itemLabel="giải đấu"
            compact
          />
        </div>

        {/* Right Column: Instance Detail, Operator Control & Live Match Overwatch */}
        <div className="instance-detail-panel">
          <div className="panel-header">
            <div>
              <h3>Điều Hành & Giám Sát: {selectedInstance.name}</h3>
              <span className="panel-sub font-mono">
                Mã Instance: {selectedInstance.id} • Thể thức:{' '}
                {selectedInstance.formatType === 'MOBA_16'
                  ? '16 Đội Knockout (1 Ván Quyết Định)'
                  : '52 Tuyển Thủ Sinh Tồn (13 Squads)'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{
                  borderColor: selectedInstance.isSettlementFrozen ? '#10b981' : '#ef4444',
                  color: selectedInstance.isSettlementFrozen ? '#34d399' : '#fca5a5',
                }}
                onClick={() => {
                  const nextFrozen = !selectedInstance.isSettlementFrozen;
                  setSelectedInstance((prev) => ({ ...prev, isSettlementFrozen: nextFrozen }));
                  setInstances((prev) =>
                    prev.map((i) =>
                      i.id === selectedInstance.id ? { ...i, isSettlementFrozen: nextFrozen } : i
                    )
                  );
                  showNotice(
                    nextFrozen
                      ? `⏸️ Đã KHÓA TẠM NGHIỆM THU giải đấu ${selectedInstance.name} để Admin kiểm tra!`
                      : `✓ Đã MỞ KHÓA cho phép Operator nghiệm thu giải đấu ${selectedInstance.name}.`
                  );
                }}
              >
                {selectedInstance.isSettlementFrozen
                  ? '🔓 Mở Khóa Nghiệm Thu'
                  : '⏸️ Khóa Tạm Nghiệm Thu'}
              </button>
              <span
                className={`status-badge large ${selectedInstance.status.toLowerCase().replace(/_/g, '-')}`}
              >
                {selectedInstance.status}
              </span>
            </div>
          </div>

          {/* Quick Metric Tiles */}
          <div className="instance-stat-tiles">
            <div className="stat-tile">
              <span className="tile-title">Quy Mô Tham Gia</span>
              <strong className="tile-value font-mono text-cyan">
                {selectedInstance.readyTeams} / {selectedInstance.capacityTeams} Đội
              </strong>
              <span className="tile-foot">
                {selectedInstance.formatType === 'MOBA_16' ? '80 Tuyển thủ 5v5' : '52 Tuyển thủ Sinh tồn'}
              </span>
            </div>

            <div className="stat-tile">
              <span className="tile-title">Quỹ Ký Quỹ Escrow</span>
              <strong className="tile-value font-mono font-currency">
                {selectedInstance.totalEscrowHeld.toLocaleString()} V
              </strong>
              <span className="tile-foot">Hoa hồng Operator 5%: {Math.round(selectedInstance.totalEscrowHeld * 0.05)} V</span>
            </div>

            <div className="stat-tile">
              <span className="tile-title">Mốc T-3h Roster Lock</span>
              <strong className="tile-value font-mono text-warning">
                {selectedInstance.rosterLockDeadline}
              </strong>
              <span className="tile-foot">Tự động tạo Nhóm Chat Kín</span>
            </div>

            <div className="stat-tile">
              <span className="tile-title">Người Phụ Trách (L1)</span>
              <strong className="tile-value font-mono text-success">
                ● {selectedInstance.operatorCallsign}
              </strong>
              <span className="tile-foot">Độ tin cậy: {selectedInstance.operatorReliability}%</span>
            </div>
          </div>

          {/* 1. Approval Section */}
          <div className="action-control-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <h4 style={{ margin: 0 }}>1. Quy Trình Phê Duyệt Giải Đấu</h4>
              <HelpPopover
                title="Điều Kiện Phê Duyệt Giải Đấu"
                summary="Khi đủ đội READY và ký quỹ an toàn, Admin bấm Phê Duyệt để chuyển sang APPROVED. Đội hình sẽ tự động khóa lúc T-3h."
              />
            </div>

            {selectedInstance.status === 'READY_FOR_APPROVAL' ? (
              <div className="approval-callout pending">
                <div className="callout-desc">
                  <strong>
                    Instance đã đủ {selectedInstance.readyTeams}/{selectedInstance.capacityTeams} đội READY!
                  </strong>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn-approve-pulse"
                    disabled={isApproving}
                    onClick={() => {
                      playApprovalChime();
                      handleApproveInstance(selectedInstance.id);
                    }}
                  >
                    {isApproving ? '⏳ Đang phê duyệt...' : '✓ Phê Duyệt Giải Đấu'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="approval-callout approved">
                <div className="callout-desc">
                  <strong>
                    ✓ Giải đấu đã được phê duyệt ({selectedInstance.status}) • Admin đang bật chế độ Giám sát trực tiếp (Live Overwatch)
                  </strong>
                </div>
                <div className="status-indicator-box">
                  <span className="pulse-dot green" />
                  <span>Overwatch Active</span>
                </div>
              </div>
            )}

            {/* Lifecycle Control Buttons wired to NestJS final-lock / complete / cancel */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={selectedInstance.status === 'ROSTER_LOCKED' || selectedInstance.status === 'COMPLETED' || selectedInstance.status === 'CANCELLED'}
                onClick={() => handleInstanceLifecycleAction(selectedInstance.id, 'final-lock')}
              >
                🔒 Khóa Đội Hình T-3h (Final-Lock)
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ borderColor: 'rgba(16, 185, 129, 0.45)', color: '#10b981' }}
                disabled={selectedInstance.status === 'COMPLETED' || selectedInstance.status === 'CANCELLED'}
                onClick={() => handleInstanceLifecycleAction(selectedInstance.id, 'complete')}
              >
                🏁 Hoàn Tất Giải (Complete)
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                style={{ borderColor: 'rgba(255, 42, 75, 0.45)', color: '#fb7185' }}
                disabled={selectedInstance.status === 'COMPLETED' || selectedInstance.status === 'CANCELLED'}
                onClick={() => handleInstanceLifecycleAction(selectedInstance.id, 'cancel')}
              >
                ⛔ Hủy & Hoàn Ký Quỹ (Cancel)
              </button>
            </div>
          </div>

          {/* 2. Operator Oversight & Intervention Bar */}
          <div className="operator-assignment-card">
            <div className="card-top-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h4 style={{ margin: 0 }}>2. Giám Sát & Can Thiệp Người Phụ Trách Ca Trực</h4>
                <HelpPopover
                  title="Quyền Của Admin Đối Với Người Phụ Trách"
                  summary="Admin có thể gửi chỉ thị khẩn hiện thẳng lên màn hình Operator, điều động thay thế nóng Trọng tài khác, hoặc đích thân Super Admin tiếp quản ca trực."
                />
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    setIsDirectiveModalOpen(true);
                  }}
                >
                  📢 Gửi Chỉ Thị Khẩn Cho Operator
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    setSelectedReplacementOp('OP-01');
                    setIsReassignModalOpen(true);
                  }}
                >
                  🔄 Thay Thế Nóng Trọng Tài
                </button>
                <button
                  type="button"
                  className="btn-primary-sm"
                  style={{ background: 'rgba(239, 68, 68, 0.2)', borderColor: '#ef4444', color: '#fca5a5' }}
                  onClick={() => {
                    playClickPulse();
                    setSelectedReplacementOp('OP-ADMIN');
                    setIsReassignModalOpen(true);
                  }}
                >
                  ⚡ Admin Tiếp Quản Ca Trực
                </button>
              </div>
            </div>

            <div className="operator-profile-snippet">
              <div className="op-avatar">HN</div>
              <div className="op-info">
                <div className="op-name-row">
                  <span className="name">{selectedInstance.operatorName}</span>
                  <span className="code font-mono">[{selectedInstance.operatorId}]</span>
                  <span className="duty-tag">🟢 ĐANG TRỰC GIẢI (ONLINE)</span>
                </div>
                <div className="op-meta-row">
                  <span>
                    Biệt danh: <strong className="text-cyan">{selectedInstance.operatorCallsign}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Độ tin cậy: <strong>{selectedInstance.operatorReliability}%</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Nhật ký gần nhất: <strong>Vừa phát mã phòng #QF-01 & kiểm tra ảnh kết quả (2 phút trước)</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Live Match Overwatch & L2 Override Matrix (Crisp Single-Row Match Table) */}
          <div className="operator-assignment-card" style={{ marginTop: '14px' }}>
            <div className="card-top-header" style={{ marginBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h4 style={{ margin: 0 }}>
                  3. Giám Sát & Can Thiệp Trực Tiếp Trận Đấu (Sơ Đồ 16 Đội & Battle Royale 52 Người)
                </h4>
                <HelpPopover
                  title="Can Thiệp Trực Tiếp Trận Đấu (Admin L2 Match Override)"
                  summary="Bấm vào nút Giám sát trên bất kỳ dòng trận đấu nào để soi 2 ảnh chụp màn hình kết quả của 2 Đội trưởng, đọc/nhắn tin vào Nhóm Chat Kín, cấp lại mã phòng Lobby hoặc Ghi đè phán quyết Thắng/Thua (L2 Override)."
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="text"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Tìm trận đấu, đội..."
                  className="expand-audit-input"
                  style={{ width: '180px', flex: 'none', height: '30px' }}
                />
                <span className="badge-pill count-warning" style={{ fontSize: '10.5px' }}>
                  1 Trận Tranh Chấp L1
                </span>
              </div>
            </div>

            <div className="enterprise-table-scroll">
              <table className="enterprise-data-table">
                <thead>
                  <tr>
                    <th>MÃ & VÒNG ĐẤU</th>
                    <th>CẶP ĐẤU & KẾT QUẢ BÁO CÁO</th>
                    <th>PHÒNG LOBBY & CHAT KÍN</th>
                    <th>TRẠNG THÁI</th>
                    <th style={{ textAlign: 'right' }}>CAN THIỆP L2</th>
                  </tr>
                </thead>
                <tbody>
                  {matchesPager.paginatedItems.map((m) => (
                    <tr
                      key={m.id}
                      style={{
                        borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
                        background:
                          m.status === 'DISPUTED'
                            ? 'rgba(239, 68, 68, 0.06)'
                            : 'transparent',
                      }}
                    >
                      {/* Match ID & Round */}
                      <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                        <div className="font-mono" style={{ fontWeight: 700, color: '#ff2a4b', fontSize: '12px' }}>
                          #{m.id}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 400 }}>
                          {m.roundLabel.replace(' (1 VÁN QUYẾT ĐỊNH)', '')}
                        </div>
                      </td>

                      {/* Teams & Compact Score/Claim */}
                      <td style={{ padding: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ color: '#f8fafc', fontWeight: 600, fontSize: '12.5px' }}>
                            <code className="font-mono text-cyan">[{m.teamA.tag}]</code> {m.teamA.name}
                          </span>
                          <span
                            className="font-mono"
                            style={{
                              fontSize: '10.5px',
                              padding: '1px 7px',
                              borderRadius: '4px',
                              background: 'rgba(15, 23, 42, 0.85)',
                              color: '#f6c453',
                              border: '1px solid rgba(246, 196, 83, 0.3)',
                            }}
                          >
                            {m.teamA.kills} - {m.teamB.kills}
                          </span>
                          <span style={{ color: '#f8fafc', fontWeight: 600, fontSize: '12.5px' }}>
                            <code className="font-mono" style={{ color: '#e2e8f0' }}>[{m.teamB.tag}]</code> {m.teamB.name}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 400, marginTop: '2px' }}>
                          {m.l1OperatorNote}
                        </div>
                      </td>

                      {/* Lobby & Quick Chat */}
                      <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                        <div className="font-mono" style={{ fontSize: '11px', color: '#e2e8f0' }}>
                          🔑 {m.lobbyRoomId}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                          💬 Nhóm Chat ({m.chatMemberCount} người)
                        </div>
                      </td>

                      {/* Status Badge */}
                      <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                        <span
                          className={`status-badge ${
                            m.status === 'DISPUTED'
                              ? 'ready-for-approval'
                              : m.status === 'FINAL'
                                ? 'approved'
                                : 'live'
                          }`}
                        >
                          {m.status === 'DISPUTED'
                            ? '⚡ Tranh chấp L1'
                            : m.status === 'FINAL'
                              ? `✓ ${m.winnerTag} Thắng`
                              : m.status === 'FROZEN'
                                ? '⏸️ Đóng băng'
                                : '⚔️ Đang đấu'}
                        </span>
                      </td>

                      {/* Action Button */}
                      <td style={{ padding: '10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn-primary-sm"
                          style={{ padding: '5px 11px' }}
                          onClick={() => handleOpenMatchOverwatch(m)}
                        >
                          👁️ Giám sát #{m.id}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePaginationBar
              totalItems={matchesPager.totalItems}
              page={matchesPager.page}
              pageSize={matchesPager.pageSize}
              onPageChange={matchesPager.setPage}
              onPageSizeChange={matchesPager.setPageSize}
              itemLabel="trận đấu"
              compact
            />
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODAL 1: ADMIN LIVE MATCH OVERWATCH & L2 OVERRIDE MODAL (PORTAL)     */}
      {/* =================================================================== */}
      {isMounted &&
        overwatchMatch &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-backdrop"
            onClick={() => setOverwatchMatch(null)}
          >
            <div
              className="modal-card"
              style={{ maxWidth: '940px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <div
                    className="font-mono"
                    style={{ fontSize: '11px', color: '#ff2a4b', fontWeight: 800 }}
                  >
                    🛡️ SUPER ADMIN LIVE OVERWATCH • QUYỀN CAN THIỆP CẤP 2 (L2 OVERRIDE)
                  </div>
                  <h3 style={{ margin: '2px 0 0 0' }}>
                    PHÒNG ĐẤU #{overwatchMatch.id} — {overwatchMatch.roundLabel}
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setOverwatchMatch(null)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* 1. 2 Team Cards with Captain Screenshot Background & Magnifier Button */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr',
                    gap: '14px',
                    alignItems: 'stretch',
                  }}
                >
                  {/* Team A Card with Screenshot Background */}
                  <div
                    style={{
                      position: 'relative',
                      minHeight: '190px',
                      padding: '14px',
                      borderRadius: '12px',
                      border: '1.5px solid rgba(255, 42, 75, 0.5)',
                      background:
                        'linear-gradient(180deg, rgba(6, 12, 26, 0.78) 0%, rgba(4, 9, 20, 0.92) 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Simulated Phone Screenshot Watermark Background */}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: 0.22,
                        pointerEvents: 'none',
                        padding: '10px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        color: '#ff2a4b',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>VICTORY • BẢNG KẾT QUẢ TRẬN ĐẤU #{overwatchMatch.id} • 21:14</div>
                      <div>
                        <div>★ {overwatchMatch.teamA.captain} — 8/1/9 • 14.2k Gold</div>
                        <div>• Tổng Hạ Gục: {overwatchMatch.teamA.kills} Kills</div>
                        <div>• Phá Trụ Bảo Vệ: {overwatchMatch.teamA.towers}</div>
                      </div>
                      <div>✓ MATCH COMPANION OCR VERIFIED (98.7%)</div>
                    </div>

                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="font-mono" style={{ fontSize: '10.5px', color: '#ff2a4b', fontWeight: 800 }}>
                          🔵 ĐỘI XANH • [{overwatchMatch.teamA.tag}]
                        </span>
                        <span className="status-badge approved" style={{ fontSize: '10px' }}>
                          📸 ĐÃ NỘP ẢNH KQ
                        </span>
                      </div>
                      <h4 style={{ margin: '4px 0 2px 0', fontSize: '16px', color: '#ffffff' }}>
                        {overwatchMatch.teamA.name}
                      </h4>
                      <div className="font-mono" style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                        👑 Đội trưởng: {overwatchMatch.teamA.captain}
                      </div>
                    </div>

                    <div
                      style={{
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'space-between',
                        marginTop: '14px',
                      }}
                    >
                      <div className="font-mono" style={{ fontSize: '11.5px', color: '#34d399' }}>
                        ⚔️ {overwatchMatch.teamA.kills} Kills • 💰 {overwatchMatch.teamA.gold} • 🗼{' '}
                        {overwatchMatch.teamA.towers}
                        <div style={{ color: '#f8fafc', fontWeight: 700, marginTop: '2px' }}>
                          {overwatchMatch.teamA.claim}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInspectScreenshotSide('A')}
                        title="Soi rõ ảnh chụp màn hình của Đội Xanh"
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          border: '1px solid #ff2a4b',
                          background: 'rgba(255, 42, 75, 0.16)',
                          color: '#ff2a4b',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '16px',
                        }}
                      >
                        🔍
                      </button>
                    </div>
                  </div>

                  {/* Center VS Pillar */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      padding: '0 6px',
                    }}
                  >
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '10px',
                        padding: '2px 8px',
                        borderRadius: '99px',
                        background: 'rgba(246, 196, 83, 0.14)',
                        color: '#f6c453',
                        border: '1px solid rgba(246, 196, 83, 0.35)',
                      }}
                    >
                      1 VÁN QUYẾT ĐỊNH
                    </span>
                    <div
                      className="font-mono"
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        border: '1px solid rgba(255, 42, 75, 0.4)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        color: '#f6c453',
                        background: 'rgba(15, 23, 42, 0.85)',
                      }}
                    >
                      VS
                    </div>
                    <span className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                      ⏱ 21:14
                    </span>
                  </div>

                  {/* Team B Card with Screenshot Background */}
                  <div
                    style={{
                      position: 'relative',
                      minHeight: '190px',
                      padding: '14px',
                      borderRadius: '12px',
                      border: '1.5px solid rgba(226, 232, 240, 0.5)',
                      background:
                        'linear-gradient(180deg, rgba(16, 10, 28, 0.78) 0%, rgba(8, 6, 18, 0.92) 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Simulated Phone Screenshot Watermark Background */}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: 0.22,
                        pointerEvents: 'none',
                        padding: '10px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        color: '#e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>RESULT SCREENSHOT • #{overwatchMatch.id} • TIMESTAMP CHECK</div>
                      <div>
                        <div>★ {overwatchMatch.teamB.captain} — 6/2/7 • 13.4k Gold</div>
                        <div>• Tổng Hạ Gục: {overwatchMatch.teamB.kills} Kills</div>
                        <div>• Phá Trụ Bảo Vệ: {overwatchMatch.teamB.towers}</div>
                      </div>
                      <div>⚠️ OCR TIMESTAMP CHECK REQUIRED</div>
                    </div>

                    <div style={{ position: 'relative', zIndex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="font-mono" style={{ fontSize: '10.5px', color: '#e2e8f0', fontWeight: 800 }}>
                          🔴 ĐỘI ĐỎ • [{overwatchMatch.teamB.tag}]
                        </span>
                        <span className="status-badge ready-for-approval" style={{ fontSize: '10px' }}>
                          📸 ĐÃ NỘP ẢNH KQ
                        </span>
                      </div>
                      <h4 style={{ margin: '4px 0 2px 0', fontSize: '16px', color: '#ffffff' }}>
                        {overwatchMatch.teamB.name}
                      </h4>
                      <div className="font-mono" style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                        👑 Đội trưởng: {overwatchMatch.teamB.captain}
                      </div>
                    </div>

                    <div
                      style={{
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'space-between',
                        marginTop: '14px',
                      }}
                    >
                      <div className="font-mono" style={{ fontSize: '11.5px', color: '#e9d5ff' }}>
                        ⚔️ {overwatchMatch.teamB.kills} Kills • 💰 {overwatchMatch.teamB.gold} • 🗼{' '}
                        {overwatchMatch.teamB.towers}
                        <div style={{ color: '#f8fafc', fontWeight: 700, marginTop: '2px' }}>
                          {overwatchMatch.teamB.claim}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInspectScreenshotSide('B')}
                        title="Soi rõ ảnh chụp màn hình của Đội Đỏ"
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          background: 'rgba(226, 232, 240, 0.16)',
                          color: '#e2e8f0',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '16px',
                        }}
                      >
                        🔍
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. Admin L2 Override Adjudication Bar */}
                <div
                  style={{
                    padding: '14px',
                    background: 'rgba(15, 23, 42, 0.72)',
                    borderLeft: '3px solid #f6c453',
                    borderBottom: '1px solid rgba(246, 196, 83, 0.3)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      marginBottom: '10px',
                    }}
                  >
                    <strong className="font-mono" style={{ fontSize: '12px', color: '#f6c453' }}>
                      ⚖️ BÀN PHÁN QUYẾT TỐI CAO ADMIN L2 (GHI ĐÈ KẾT QUẢ CỦA OPERATOR L1 • #{overwatchMatch.id})
                    </strong>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        onClick={() => handleAdminOverrideMatchResult(overwatchMatch.id, 'REMATCH')}
                      >
                        🔄 BẮT ĐẤU LẠI (REMATCH)
                      </button>
                      <button
                        type="button"
                        className="btn-secondary-sm"
                        style={{ borderColor: '#ef4444', color: '#fca5a5' }}
                        onClick={() => handleAdminOverrideMatchResult(overwatchMatch.id, 'FREEZE')}
                      >
                        ⏸️ ĐÓNG BĂNG TRẬN ĐẤU
                      </button>
                    </div>
                  </div>

                  <div className="admin-split-2col">
                    <button
                      type="button"
                      className="btn-primary-sm"
                      style={{
                        padding: '10px 14px',
                        justifyContent: 'center',
                        background: 'rgba(255, 42, 75, 0.16)',
                        border: '1px solid #ff2a4b',
                        color: '#fb7185',
                      }}
                      onClick={() => handleAdminOverrideMatchResult(overwatchMatch.id, 'WIN_A')}
                    >
                      🏆 ADMIN CHỐT ĐỘI XANH THẮNG: [{overwatchMatch.teamA.tag}] {overwatchMatch.teamA.name}
                    </button>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      style={{
                        padding: '10px 14px',
                        justifyContent: 'center',
                        background: 'rgba(226, 232, 240, 0.12)',
                        border: '1px solid #e2e8f0',
                        color: '#e9d5ff',
                      }}
                      onClick={() => handleAdminOverrideMatchResult(overwatchMatch.id, 'WIN_B')}
                    >
                      🏆 ADMIN CHỐT ĐỘI ĐỎ THẮNG: [{overwatchMatch.teamB.tag}] {overwatchMatch.teamB.name}
                    </button>
                  </div>
                </div>

                {/* 3. Match Quick Chat & Inline Admin Lobby Override */}
                <div
                  style={{
                    padding: '14px',
                    background: 'rgba(9, 14, 26, 0.85)',
                    borderLeft: '3px solid #ff2a4b',
                    borderBottom: '1px solid rgba(255, 42, 75, 0.25)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '10px',
                      paddingBottom: '10px',
                      marginBottom: '10px',
                      borderBottom: '1px solid rgba(148, 163, 184, 0.15)',
                    }}
                  >
                    <div>
                      <strong className="font-mono" style={{ fontSize: '12px', color: '#ff2a4b' }}>
                        💬 NHÓM CHAT KÍN TRẬN #{overwatchMatch.id} ({overwatchMatch.chatMemberCount} THÀNH VIÊN + SUPER ADMIN)
                      </strong>
                      <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                        Admin theo dõi toàn bộ tin nhắn giữa Tuyển thủ & Trọng tài và có thể phát thông báo chỉ đạo trực tiếp
                      </div>
                    </div>

                    {/* Inline Lobby Override Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span className="font-mono" style={{ fontSize: '11px', color: '#f6c453', fontWeight: 700 }}>
                        🔑 LOBBY:
                      </span>
                      <input
                        type="text"
                        value={overrideRoomId}
                        onChange={(e) => setOverrideRoomId(e.target.value)}
                        placeholder="Room ID"
                        className="font-mono"
                        style={{
                          width: '125px',
                          padding: '5px 8px',
                          background: '#0f172a',
                          border: '1px solid rgba(255, 42, 75, 0.35)',
                          borderRadius: '6px',
                          color: '#f8fafc',
                          fontSize: '11.5px',
                        }}
                      />
                      <input
                        type="text"
                        value={overridePassword}
                        onChange={(e) => setOverridePassword(e.target.value)}
                        placeholder="Mật khẩu"
                        className="font-mono"
                        style={{
                          width: '115px',
                          padding: '5px 8px',
                          background: '#0f172a',
                          border: '1px solid rgba(255, 42, 75, 0.35)',
                          borderRadius: '6px',
                          color: '#f8fafc',
                          fontSize: '11.5px',
                        }}
                      />
                      <button
                        type="button"
                        className="btn-primary-sm"
                        onClick={handleAdminBroadcastLobby}
                      >
                        📡 ADMIN PHÁT PHÒNG
                      </button>
                    </div>
                  </div>

                  {/* Chat Messages Feed */}
                  <div
                    style={{
                      maxHeight: '150px',
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      marginBottom: '10px',
                      paddingRight: '4px',
                    }}
                  >
                    {(chatFeedByMatch[overwatchMatch.id] || chatFeedByMatch['QF-01']).map((msg) => (
                      <div
                        key={msg.id}
                        style={{
                          padding: '7px 10px',
                          borderRadius: '6px',
                          background:
                            msg.senderRole === 'SUPER_ADMIN'
                              ? 'rgba(239, 68, 68, 0.16)'
                              : msg.senderRole === 'OPERATOR'
                                ? 'rgba(255, 42, 75, 0.1)'
                                : 'rgba(30, 41, 59, 0.55)',
                          borderLeft: `3px solid ${
                            msg.senderRole === 'SUPER_ADMIN'
                              ? '#ef4444'
                              : msg.senderRole === 'OPERATOR'
                                ? '#ff2a4b'
                                : '#94a3b8'
                          }`,
                          fontSize: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', marginBottom: '2px' }}>
                          <strong
                            style={{
                              color:
                                msg.senderRole === 'SUPER_ADMIN'
                                  ? '#fca5a5'
                                  : msg.senderRole === 'OPERATOR'
                                    ? '#ff2a4b'
                                    : '#e2e8f0',
                            }}
                          >
                            {msg.senderName}
                          </strong>
                          <span className="font-mono" style={{ color: '#64748b' }}>{msg.time}</span>
                        </div>
                        <div style={{ color: '#f8fafc' }}>{msg.text}</div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Preset Chips + Input */}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    {[
                      '🛡️ [SUPER ADMIN]: Yêu cầu 2 Đội trưởng giữ nguyên hiện trạng phòng đấu chờ Admin L2 đối chiếu ảnh!',
                      '🛡️ [SUPER ADMIN]: Nhắc nhở Trọng tài L1 hoàn tất kiểm tra UID và chốt kết quả trong 3 phút.',
                      '🛡️ [SUPER ADMIN]: Đã xác minh chữ ký OCR trên ảnh kết quả hợp lệ 100%.',
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="btn-secondary-sm"
                        style={{ fontSize: '10.5px', padding: '3px 8px' }}
                        onClick={() => setAdminChatInput(preset)}
                      >
                        ⚡ Mẫu chỉ thị #{idx + 1}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      value={adminChatInput}
                      onChange={(e) => setAdminChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendAdminChat();
                      }}
                      placeholder="Nhập thông báo chỉ đạo với tư cách [🛡️ SUPER ADMIN] gửi vào Nhóm Chat Kín..."
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        background: '#0f172a',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        borderRadius: '6px',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                    />
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={handleSendAdminChat}
                    >
                      📢 GỬI VÀO NHÓM CHAT
                    </button>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setOverwatchMatch(null)}
                >
                  Đóng Cửa Sổ Giám Sát
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 2: LIGHTBOX SOI ẢNH CHỤP MÀN HÌNH ĐỘI TRƯỞNG (🔍)             */}
      {/* =================================================================== */}
      {isMounted &&
        overwatchMatch &&
        inspectScreenshotSide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="modal-backdrop"
            style={{ zIndex: 10050 }}
            onClick={() => setInspectScreenshotSide(null)}
          >
            <div
              className="modal-card"
              style={{ maxWidth: '640px', width: '92%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>
                  🔍 ẢNH CHỤP MÀN HÌNH KẾT QUẢ —{' '}
                  {inspectScreenshotSide === 'A'
                    ? `[${overwatchMatch.teamA.tag}] ${overwatchMatch.teamA.name}`
                    : `[${overwatchMatch.teamB.tag}] ${overwatchMatch.teamB.name}`}
                </h3>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setInspectScreenshotSide(null)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <div
                  className="font-mono"
                  style={{
                    aspectRatio: '19.5 / 9',
                    padding: '16px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #061024 0%, #0d1f3c 100%)',
                    border: `2px solid ${inspectScreenshotSide === 'A' ? '#ff2a4b' : '#e2e8f0'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f6c453', fontWeight: 800 }}>
                    <span>VICTORY • BẢNG KẾT QUẢ CUỐI TRẬN #{overwatchMatch.id}</span>
                    <span>THỜI LƯỢNG: 21:14 • SERVER VN-HCM</span>
                  </div>
                  <div className="admin-split-2col" style={{ margin: '10px 0' }}>
                    <div>
                      <div style={{ color: '#fb7185', fontWeight: 700 }}>
                        ĐỘI NỘP ẢNH:{' '}
                        {inspectScreenshotSide === 'A'
                          ? overwatchMatch.teamA.name
                          : overwatchMatch.teamB.name}
                      </div>
                      <div>
                        Đội trưởng:{' '}
                        {inspectScreenshotSide === 'A'
                          ? overwatchMatch.teamA.captain
                          : overwatchMatch.teamB.captain}
                      </div>
                      <div>
                        Tổng Kills:{' '}
                        {inspectScreenshotSide === 'A'
                          ? overwatchMatch.teamA.kills
                          : overwatchMatch.teamB.kills}
                      </div>
                    </div>
                    <div>
                      <div>
                        Tổng Vàng / Điểm:{' '}
                        {inspectScreenshotSide === 'A'
                          ? overwatchMatch.teamA.gold
                          : overwatchMatch.teamB.gold}
                      </div>
                      <div>
                        Phá Trụ / Thứ Hạng:{' '}
                        {inspectScreenshotSide === 'A'
                          ? overwatchMatch.teamA.towers
                          : overwatchMatch.teamB.towers}
                      </div>
                      <div style={{ color: '#34d399' }}>✓ 5/5 UID Khớp Snapshot Roster #SNAP-90A7F2</div>
                    </div>
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Ảnh gốc tỷ lệ màn hình điện thoại 19.5:9 do Đội trưởng chụp và tải lên sau khi trận đấu kết thúc.
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setInspectScreenshotSide(null)}
                >
                  Đóng Ảnh Minh Chứng
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 3: GỬI CHỈ THỊ KHẨN CHO OPERATOR (DIRECT ADMIN DIRECTIVE)     */}
      {/* =================================================================== */}
      {isMounted &&
        isDirectiveModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setIsDirectiveModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>📢 Gửi Chỉ Thị Khẩn Xuống Bàn Điều Hành Operator</h3>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setIsDirectiveModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p style={{ fontSize: '12.5px', color: '#cbd5e1', marginBottom: '10px' }}>
                  Người nhận: <strong>{selectedInstance.operatorName}</strong> (
                  <code className="font-mono text-cyan">{selectedInstance.operatorId}</code>) • Giải:{' '}
                  <strong>{selectedInstance.name}</strong>
                </p>
                <textarea
                  rows={3}
                  value={directiveText}
                  onChange={(e) => setDirectiveText(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px',
                    background: '#0f172a',
                    border: '1px solid rgba(255, 42, 75, 0.35)',
                    borderRadius: '8px',
                    color: '#ffffff',
                    fontSize: '13px',
                  }}
                />
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsDirectiveModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setIsDirectiveModalOpen(false);
                    showNotice(
                      `📢 Đã phát chỉ thị khẩn của Super Admin tới màn hình của Trọng tài ${selectedInstance.operatorCallsign}!`
                    );
                  }}
                >
                  Phát Chỉ Thị Ngay
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 4: THAY THẾ NÓNG TRỌNG TÀI / ADMIN TIẾP QUẢN CA TRỰC          */}
      {/* =================================================================== */}
      {isMounted &&
        isReassignModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setIsReassignModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>🔄 Điều Động Thay Thế Nóng Trọng Tài / Tiếp Quản Ca Trực</h3>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setIsReassignModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <p>Chọn phương án chuyển giao quyền điều hành giải đấu <strong>{selectedInstance.name}</strong>:</p>
                <div className="operator-select-list">
                  <label className="op-radio-item">
                    <input
                      type="radio"
                      name="replacementOp"
                      value="OP-ADMIN"
                      checked={selectedReplacementOp === 'OP-ADMIN'}
                      onChange={(e) => setSelectedReplacementOp(e.target.value)}
                    />
                    <div className="op-radio-info">
                      <strong style={{ color: '#fca5a5' }}>
                        ⚡ SUPER ADMIN TRỰC TIẾP TIẾP QUẢN CA TRỰC (FORCE TAKEOVER)
                      </strong>
                      <span>Tạm khóa quyền thao tác của Operator hiện tại và chuyển về bàn chỉ huy Admin L2</span>
                    </div>
                  </label>

                  <label className="op-radio-item">
                    <input
                      type="radio"
                      name="replacementOp"
                      value="OP-01"
                      checked={selectedReplacementOp === 'OP-01'}
                      onChange={(e) => setSelectedReplacementOp(e.target.value)}
                    />
                    <div className="op-radio-info">
                      <strong>Quốc Bảo (Tier 1 Gold - Senior Operator)</strong>
                      <span>Độ tin cậy: 99.9% • Đang ONLINE sẵn sàng nhận bàn giao nóng</span>
                    </div>
                  </label>

                  <label className="op-radio-item">
                    <input
                      type="radio"
                      name="replacementOp"
                      value="OP-03"
                      checked={selectedReplacementOp === 'OP-03'}
                      onChange={(e) => setSelectedReplacementOp(e.target.value)}
                    />
                    <div className="op-radio-info">
                      <strong>Khánh Linh (Tier 2 Silver)</strong>
                      <span>Độ tin cậy: 98.7% • Đang ONLINE sẵn sàng nhận ca</span>
                    </div>
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsReassignModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleReassignOperator}
                >
                  Xác Nhận Thực Thi
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
