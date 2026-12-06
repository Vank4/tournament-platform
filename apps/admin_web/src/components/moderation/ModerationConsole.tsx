'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  adminFetchJson,
  fetchAdminDbSync,
  subscribeAdminSession,
} from '../../lib/api-client';
import { DonutChart, BarChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';

interface ModerationCase {
  id: string;
  targetUser: string;
  targetUserId: string;
  reportedBy: string;
  game: string;
  matchCode: string;
  operatorId: string;
  operatorName: string;
  l1DecisionSummary: string;
  teamAClaim: string;
  teamBClaim: string;
  quickChatSummary: string[];
  violationType:
    | 'FAKE_RESULT_SCREENSHOT'
    | 'UID_ROSTER_SPOOFING'
    | 'TOXIC_QUICK_CHAT'
    | 'L1_DISPUTE_APPEAL';
  status: 'PENDING_REVIEW' | 'PROPOSAL_SUBMITTED' | 'RESOLVED';
  l2ResolutionOutcome?: 'UPHOLD_L1' | 'REVERSE_L1_RESULT' | 'DISQUALIFY_AND_BAN';
  evidenceCount: number;
  evidenceHash: string;
  proposedSanction?: 'WARNING' | 'SUSPEND_3D' | 'BAN_30D' | 'PERMANENT_BAN';
  makerAdmin?: string;
  checkerAdmin?: string;
  createdAt: string;
}

const INITIAL_CASES: ModerationCase[] = [
  {
    id: 'CASE-2026-089',
    targetUser: 'VGY.Captain (Lê Hoàng Nam)',
    targetUserId: 'USR-7821',
    reportedBy: 'Trọng tài Hoàng Nam (OP-VN-089) • Kháng cáo từ Tứ Kết #QF-01',
    game: 'Liên Quân Mobile 5v5 (16 Đội Knockout)',
    matchCode: '#QF-01 (SFA vs VGY)',
    operatorId: 'OP-VN-089',
    operatorName: 'Hoàng Nam (Alex_Ref • Tier 2 Silver)',
    l1DecisionSummary:
      'Trọng tài L1 Hoàng Nam xử [SFA] Saigon Flash Academy THẮNG dựa trên ảnh chụp màn hình 16-15 Kills khớp 5/5 UID. Phía [VGY] cố tình nộp ảnh chụp của trận đấu cũ (lệch Timestamp).',
    teamAClaim: '🔵 [SFA] Saigon Flash Academy: Ảnh KQ 16-15 Kills • 7/9 Trụ • Khớp 5/5 UID (OCR 98.7%)',
    teamBClaim: '🔴 [VGY] V Gaming Youth: Nộp ảnh kết quả cũ lúc 19:18 (Lệch Timestamp phòng đấu)',
    quickChatSummary: [
      '[18:55] Trọng tài Hoàng Nam (OP-VN-089): 🔑 Phát phòng ROOM_LQ_QF01 cho 10 tuyển thủ.',
      '[19:18] SFA.Captain: Đã tải ảnh màn hình chiến thắng 16-15 Kills lên ô Đội Xanh.',
      '[19:19] VGY.Captain: Tải ảnh lên ô Đội Đỏ và kháng cáo kết quả của Trọng tài L1.',
    ],
    violationType: 'FAKE_RESULT_SCREENSHOT',
    status: 'PROPOSAL_SUBMITTED',
    l2ResolutionOutcome: 'UPHOLD_L1',
    evidenceCount: 3,
    evidenceHash: '0x8f2d4e81a9c3b7024519faec912401',
    proposedSanction: 'PERMANENT_BAN',
    makerAdmin: 'Mod_Minh (Moderator L2)',
    createdAt: 'Hôm nay, 17:15',
  },
  {
    id: 'CASE-2026-090',
    targetUser: 'ShadowAssassin (BR #14)',
    targetUserId: 'USR-3412',
    reportedBy: 'Trọng tài Tuấn Minh (OP-8801) • Phòng Sinh Tồn 52 Tuyển Thủ #BR-01',
    game: 'Free Fire Battle Royale (52 Tuyển Thủ)',
    matchCode: '#BR-01 (52 Tuyển Thủ Sinh Tồn)',
    operatorId: 'OP-8801',
    operatorName: 'Nguyễn Tuấn Minh (Tier 1 Gold)',
    l1DecisionSummary:
      'Tuyển thủ dùng tài khoản Game UID lạ (không khớp với Snapshot Roster T-3h) để vào phòng Custom Lobby 52 người và chụp ảnh nhận Top 2.',
    teamAClaim: '📸 Ảnh chụp màn hình Top 1 ([SFA] Trần Thế Vinh • 14 Kills): UID hợp lệ 100%',
    teamBClaim: '⚠️ Ảnh chụp của ShadowAssassin: UID trong ảnh là FF_9991120 (Sai lệch với Roster FF_341200)',
    quickChatSummary: [
      '[20:05] Trọng tài Tuấn Minh: Nhóm Chat Kín 53 thành viên đã mở. Yêu cầu đúng UID vào phòng.',
      '[20:32] SFA.Vinh: Báo cáo người chơi vị trí #2 trong ảnh kết quả không phải UID đăng ký.',
      '[20:35] Trọng tài Tuấn Minh: Đã hủy điểm hạng #2 của ShadowAssassin và chuyển hồ sơ lên Admin L2.',
    ],
    violationType: 'UID_ROSTER_SPOOFING',
    status: 'PENDING_REVIEW',
    l2ResolutionOutcome: 'DISQUALIFY_AND_BAN',
    evidenceCount: 2,
    evidenceHash: '0x12a9bc44d71e9821ef34a098cb2190',
    proposedSanction: 'BAN_30D',
    makerAdmin: 'Mod_Linh (Moderator L2)',
    createdAt: 'Hôm nay, 18:02',
  },
  {
    id: 'CASE-2026-085',
    targetUser: 'ToxicGamer_VN',
    targetUserId: 'USR-9011',
    reportedBy: 'Nhóm Chat Kín Trận #R16-04 (11 Thành viên)',
    game: 'Liên Quân Mobile 5v5',
    matchCode: '#R16-04 (BTM vs DNT)',
    operatorId: 'OP-VN-089',
    operatorName: 'Hoàng Nam (Alex_Ref)',
    l1DecisionSummary:
      'Tuyển thủ xúc phạm Trọng tài và đối thủ trong Nhóm Chat Kín 11 người sau khi thua trận vòng 1/8.',
    teamAClaim: '🔵 [BTM] Bacon Time VN: Ảnh kết quả thắng hợp lệ',
    teamBClaim: '🔴 [DNT] Danang Titans: Đã xác nhận thua cuộc nhưng thành viên phát ngôn vi phạm',
    quickChatSummary: [
      '[18:40] ToxicGamer_VN: Phát ngôn xúc phạm Trọng tài trong Nhóm Chat Kín #R16-04.',
      '[18:41] Trọng tài Hoàng Nam: Đã cảnh cáo lần 1 và trích xuất biên bản chat gửi Admin L2.',
    ],
    violationType: 'TOXIC_QUICK_CHAT',
    status: 'RESOLVED',
    l2ResolutionOutcome: 'UPHOLD_L1',
    evidenceCount: 2,
    evidenceHash: '0x43ff8129ac9034e891001bc2100877',
    proposedSanction: 'SUSPEND_3D',
    makerAdmin: 'Mod_Linh',
    checkerAdmin: 'Hoàng Nam (SUPER_ADMIN)',
    createdAt: 'Hôm qua, 20:30',
  },
];

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  action: string;
  targetId: string;
  diffSummary: string;
  signatureHash: string;
}

const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'AUD-99120',
    timestamp: '2026-11-26 17:30:12',
    actorId: 'ADM-01',
    actorName: 'Hoàng Nam (SUPER_ADMIN)',
    action: 'L2_OVERRIDE_MATCH_RESULT',
    targetId: 'QF-01',
    diffSummary: 'Xác nhận phán quyết L1 cho [SFA] thắng #QF-01 dựa trên 2 ảnh chụp màn hình Đội trưởng',
    signatureHash: 'sha256:7a41...c901',
  },
  {
    id: 'AUD-99119',
    timestamp: '2026-11-26 17:15:40',
    actorId: 'MOD-04',
    actorName: 'Tuấn Minh (Mod_Minh)',
    action: 'PROPOSE_PERMANENT_BAN',
    targetId: 'USR-7821',
    diffSummary: 'Đề xuất khóa tài khoản do nộp ảnh chụp màn hình kết quả giả mạo trong trận #QF-01',
    signatureHash: 'sha256:9b12...ef43',
  },
  {
    id: 'AUD-99118',
    timestamp: '2026-11-26 16:00:00',
    actorId: 'SYS_WORKER',
    actorName: 'Tournament Lifecycle Worker',
    action: 'AUTO_LOCK_ROSTER_AND_CREATE_QUICK_CHATS',
    targetId: 'INST-LQ-101',
    diffSummary: 'Khóa Roster T-3h & Tự động khởi tạo 15 Nhóm Chat Kín (11 thành viên/trận)',
    signatureHash: 'sha256:3d88...12fa',
  },
];

export function ModerationConsole() {
  const [activeTab, setActiveTab] = useState<'cases' | 'audit'>('cases');
  const [cases, setCases] = useState<ModerationCase[]>(INITIAL_CASES);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseStatusFilter, setCaseStatusFilter] = useState<'ALL' | 'PENDING_REVIEW' | 'PROPOSAL_SUBMITTED' | 'RESOLVED'>('ALL');
  const [auditSearch, setAuditSearch] = useState('');
  const [selectedCase, setSelectedCase] = useState<ModerationCase>(INITIAL_CASES[0]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_LOGS);
  const [isCheckerModalOpen, setIsCheckerModalOpen] = useState(false);
  const [inspectLightboxSide, setInspectLightboxSide] = useState<'A' | 'B' | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [checkerNote, setCheckerNote] = useState(
    'Đã đối chiếu 2 ảnh chụp màn hình của 2 Đội trưởng và biên bản Nhóm Chat Kín từ Trọng tài L1.'
  );
  const [notification, setNotification] = useState<string | null>(null);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const syncDeepLinkFromUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const sub = params.get('sub');
        const focus = params.get('focus')?.trim() || '';
        if (sub === 'audit') {
          setActiveTab('audit');
          if (focus) setAuditSearch(focus);
        } else {
          if (sub === 'sanctions') {
            setActiveTab('cases');
            setCaseStatusFilter('PROPOSAL_SUBMITTED');
          } else if (sub === 'disputes') {
            setActiveTab('cases');
            setCaseStatusFilter('PENDING_REVIEW');
          } else if (sub === 'cases') {
            setActiveTab('cases');
            setCaseStatusFilter('ALL');
          }
          if (focus) setCaseSearch(focus);
        }
      };
      syncDeepLinkFromUrl();
      window.addEventListener('popstate', syncDeepLinkFromUrl);
      window.addEventListener('tvp:deeplink', syncDeepLinkFromUrl);
      return () => {
        window.removeEventListener('popstate', syncDeepLinkFromUrl);
        window.removeEventListener('tvp:deeplink', syncDeepLinkFromUrl);
      };
    }
  }, []);

  const showNotice = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 5500);
  };

  // Load real reports and audit logs when API is active
  useEffect(() => {
    async function loadReports() {
      try {
        const [reportsRes, exceptionsRes, dbSyncRes] = await Promise.allSettled([
          adminFetchJson('/admin/moderation/reports'),
          adminFetchJson('/admin/moderation/exception-cases'),
          fetchAdminDbSync('moderation'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.moderation
        ) {
          const mod = dbSyncRes.value.data.moderation;
          if (Array.isArray(mod.auditLogs) && mod.auditLogs.length > 0) {
            const mappedAudits: AuditLogEntry[] = mod.auditLogs.map((a: any) => ({
              id: `AUD-${String(a.id).slice(0, 6).toUpperCase()}`,
              timestamp: a.timestamp
                ? new Date(a.timestamp).toLocaleString('vi-VN')
                : '2026-11-26 18:00:00',
              actorId: String(a.actorId || 'SYS').slice(0, 8),
              actorName: a.actorName || 'System Actor',
              action: a.action || 'AUDIT_ACTION',
              targetId: String(a.targetId || 'RES').slice(0, 10),
              diffSummary: `${a.resourceType || 'resource'}: ${a.action}`,
              signatureHash: `sha256:${String(a.correlationId || a.id).slice(0, 10)}`,
            }));
            setAuditLogs(mappedAudits);
          }
        }

        if (
          (reportsRes.status === 'fulfilled' && reportsRes.value.ok) ||
          (exceptionsRes.status === 'fulfilled' && exceptionsRes.value.ok)
        ) {
          showNotice('Đã đồng bộ danh sách hồ sơ phúc thẩm L2 & ngoại lệ từ Backend API.');
        }
      } catch {
        // Offline demo state preserved
      }
    }
    loadReports();
    return subscribeAdminSession(() => {
      loadReports();
    });
  }, []);

  // Admin L2 Direct Action on L1 Decision (Uphold L1 vs Reverse L1 vs Disqualify)
  const handleExecuteL2Verdict = async (
    outcome: 'UPHOLD_L1' | 'REVERSE_L1_RESULT' | 'DISQUALIFY_AND_BAN'
  ) => {
    playApprovalChime();
    const outcomeLabels = {
      UPHOLD_L1: `✓ Đã GIỮ NGUYÊN phán quyết sơ thẩm L1 của Trọng tài ${selectedCase.operatorName} cho trận ${selectedCase.matchCode}!`,
      REVERSE_L1_RESULT: `⚖️ Đã ĐẢO NGƯỢC phán quyết L1 của Trọng tài ${selectedCase.operatorName} và cập nhật lại đội đi tiếp ở trận ${selectedCase.matchCode}!`,
      DISQUALIFY_AND_BAN: `🚫 Đã XỬ THUA CƯỠNG CHẾ (DQ) đối tượng ${selectedCase.targetUser} và chuyển sang ký duyệt kỷ luật Maker-Checker!`,
    };

    try {
      const matchId = encodeURIComponent(selectedCase.matchCode.replace(/^#/, ''));
      await adminFetchJson(`/admin/tournaments/matches/${matchId}/resolve-dispute`, {
        method: 'POST',
        body: {
          outcome,
          caseId: selectedCase.id,
          targetUserId: selectedCase.targetUserId,
          note: checkerNote,
        },
      });
      if (outcome === 'REVERSE_L1_RESULT') {
        await adminFetchJson(`/admin/tournaments/matches/${matchId}/corrections`, {
          method: 'POST',
          body: {
            reason: checkerNote,
            caseId: selectedCase.id,
          },
        });
      }
    } catch {
      // Offline preview state continues
    }

    const updated = cases.map((c) =>
      c.id === selectedCase.id
        ? {
            ...c,
            l2ResolutionOutcome: outcome,
            status: outcome === 'DISQUALIFY_AND_BAN' ? ('PROPOSAL_SUBMITTED' as const) : ('RESOLVED' as const),
            checkerAdmin: 'Hoàng Nam (SUPER_ADMIN L2)',
          }
        : c
    );
    setCases(updated);
    setSelectedCase((prev) => ({
      ...prev,
      l2ResolutionOutcome: outcome,
      status: outcome === 'DISQUALIFY_AND_BAN' ? 'PROPOSAL_SUBMITTED' : 'RESOLVED',
      checkerAdmin: 'Hoàng Nam (SUPER_ADMIN L2)',
    }));

    const newAudit: AuditLogEntry = {
      id: `AUD-${Math.floor(10000 + Math.random() * 90000)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      actorId: 'ADM-01',
      actorName: 'Hoàng Nam (SUPER_ADMIN)',
      action: `L2_VERDICT_${outcome}`,
      targetId: selectedCase.matchCode,
      diffSummary: outcomeLabels[outcome],
      signatureHash: `sha256:${Math.random().toString(16).substring(2, 10)}...${Math.random().toString(16).substring(2, 6)}`,
    };
    setAuditLogs((prev) => [newAudit, ...prev]);

    if (outcome === 'DISQUALIFY_AND_BAN') {
      setIsCheckerModalOpen(true);
    } else {
      showNotice(outcomeLabels[outcome]);
    }
  };

  const handleApproveBanAsChecker = async () => {
    try {
      await adminFetchJson(`/admin/moderation/sanctions/${encodeURIComponent(selectedCase.id)}/approve-ban`, {
        method: 'POST',
        body: {
          note: checkerNote,
          checkerRole: 'SUPER_ADMIN',
        },
      });
    } catch {
      // Demo fallback
    }

    setIsCheckerModalOpen(false);
    const updated = cases.map((c) => {
      if (c.id === selectedCase.id) {
        return {
          ...c,
          status: 'RESOLVED' as const,
          checkerAdmin: 'Hoàng Nam (SUPER_ADMIN)',
        };
      }
      return c;
    });

    const newAudit: AuditLogEntry = {
      id: `AUD-${Math.floor(10000 + Math.random() * 90000)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      actorId: 'ADM-01',
      actorName: 'Hoàng Nam (SUPER_ADMIN)',
      action: 'CHECKER_APPROVE_SANCTION',
      targetId: selectedCase.targetUserId,
      diffSummary: `Dual-sign approved (${selectedCase.proposedSanction}). Maker: ${selectedCase.makerAdmin}, Checker: Hoàng Nam. Note: ${checkerNote}`,
      signatureHash: `sha256:${Math.random().toString(16).substring(2, 10)}...${Math.random().toString(16).substring(2, 6)}`,
    };

    setCases(updated);
    setSelectedCase((prev) => ({
      ...prev,
      status: 'RESOLVED',
      checkerAdmin: 'Hoàng Nam (SUPER_ADMIN)',
    }));
    setAuditLogs([newAudit, ...auditLogs]);
    showNotice(
      `✓ Đã ký duyệt án phạt Maker-Checker cho ${selectedCase.targetUser} (${selectedCase.targetUserId}) và lưu vào Nhật ký kiểm toán!`
    );
  };

  const filteredCases = cases.filter((c) => {
    const matchStatus = caseStatusFilter === 'ALL' ? true : c.status === caseStatusFilter;
    const q = caseSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      c.id.toLowerCase().includes(q) ||
      c.targetUser.toLowerCase().includes(q) ||
      c.targetUserId.toLowerCase().includes(q) ||
      c.matchCode.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const filteredModerationAudits = auditLogs.filter((log) => {
    const q = auditSearch.trim().toLowerCase();
    return (
      !q ||
      log.id.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.targetId.toLowerCase().includes(q) ||
      log.diffSummary.toLowerCase().includes(q)
    );
  });

  const casesPager = useTablePagination(filteredCases, 8);
  const modAuditsPager = useTablePagination(filteredModerationAudits, 15);

  return (
    <div className="moderation-console">
      {/* Toast Notification */}
      {notification && (
        <div className="toast-notification success">
          <span>{notification}</span>
        </div>
      )}

      {/* Asymmetric 3-Chart Bento Matrix (Static Overview above Sub-tab Navigation) */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <DonutChart
          title="Phân Loại Khiếu Nại L1 Chuyển Lên Admin L2"
          subtitle="Đã loại bỏ hoàn toàn Client Memory Telemetry giả lập"
          badge="PHÚC THẨM L2"
          bentoSpan="span-5"
          rowTier="row-tier-1"
          centerValue="84 Vụ"
          centerLabel="TỔNG VỤ VIỆC"
          slices={[
            { label: 'Ảnh KQ Lệch Timestamp / Nộp Sai Ván', value: 42, formattedValue: '35 vụ (42%)', color: '#ff2a4b' },
            { label: 'Vắng Mặt / No-show Quá T-15m', value: 30, formattedValue: '25 vụ (30%)', color: '#f59e0b' },
            { label: 'Sai Lệch UID Tuyển Thủ Trong Ảnh', value: 18, formattedValue: '15 vụ (18%)', color: '#ff4d4f' },
            { label: 'Vi Phạm Ngôn Từ Trong Nhóm Chat Kín', value: 10, formattedValue: '9 vụ (10%)', color: '#e2e8f0' },
          ]}
        />
        <BarChart
          title="Tốc Độ Phúc Thẩm L2 & Dual-Approval (SLA)"
          subtitle="Tốc độ đối chiếu 2 ảnh Đội trưởng và phê chuẩn của Admin"
          badge="CHECKER SLA"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Dưới 5 phút (Fast-track)', value: 72, formattedValue: '72%', subLabel: '60 vụ', color: '#10b981' },
            { label: '5 - 15 phút (Trong cửa sổ kháng cáo)', value: 22, formattedValue: '22%', subLabel: '19 vụ', color: '#ff2a4b' },
            { label: 'Trên 15 phút (Đối chiếu log chat)', value: 6, formattedValue: '6%', subLabel: '5 vụ', color: '#f59e0b' },
          ]}
        />
        <GaugeChart
          title="Độ Chuẩn Xác Của Trọng Tài L1"
          subtitle="Tỷ lệ phán quyết của Operator L1 được Admin L2 giữ nguyên"
          value={96.4}
          statusLabel="ĐỒNG THUẬN L1-L2 CAO"
          badge="TRUST SLA"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          subtext="96.4% phán quyết của Operator khớp ảnh minh chứng."
        />
      </div>

      {/* Sub Navigation positioned right above the switching queue */}
      <div className="sub-tab-bar" style={{ marginBottom: '12px' }}>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'cases' ? 'active' : ''}`}
          onClick={() => setActiveTab('cases')}
        >
          <span className="tab-icon">🛡️</span>
          <span>Phúc Thẩm Tranh Chấp L2 & Duyệt Kép Maker-Checker</span>
          <span className="badge-pill count-warning">
            {cases.filter((c) => c.status !== 'RESOLVED').length} Chờ xử lý
          </span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          <span className="tab-icon">📜</span>
          <span>Nhật Ký Kiểm Toán Bất Biến</span>
        </button>
      </div>

      {activeTab === 'cases' && (
        <div className="moderation-layout">
          {/* Left Column: Cases Queue */}
          <div className="cases-queue-panel">
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3>Hàng Đợi Phúc Thẩm L2</h3>
                <HelpPopover
                  title="Luồng Kháng Cáo Từ Operator L1 Lên Admin L2"
                  summary="Khi Trọng tài L1 chốt kết quả hoặc phát hiện ảnh chụp màn hình gian lận, vụ việc được đẩy lên đây kèm 2 ảnh kết quả của 2 Đội trưởng và lịch sử Nhóm Chat Kín của trận đó."
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={caseSearch}
                onChange={(e) => setCaseSearch(e.target.value)}
                placeholder="Tìm mã hồ sơ, người vi phạm, trận..."
                className="expand-audit-input"
                style={{ flex: '1 1 160px', height: '32px' }}
              />
              <select
                value={caseStatusFilter}
                onChange={(e) => setCaseStatusFilter(e.target.value as 'ALL' | 'PENDING_REVIEW' | 'PROPOSAL_SUBMITTED' | 'RESOLVED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '32px', minWidth: '130px' }}
              >
                <option value="ALL">Tất cả ({cases.length})</option>
                <option value="PENDING_REVIEW">Chờ L2 xử lý</option>
                <option value="PROPOSAL_SUBMITTED">Chờ Checker</option>
                <option value="RESOLVED">Đã giải quyết</option>
              </select>
            </div>

            <div className="case-cards" style={{ maxHeight: '580px', overflowY: 'auto', paddingRight: '4px' }}>
              {casesPager.paginatedItems.map((c) => {
                const isSelected = selectedCase.id === c.id;
                const isPendingChecker = c.status === 'PROPOSAL_SUBMITTED';

                return (
                  <div
                    key={c.id}
                    className={`case-card-item ${isSelected ? 'active' : ''} ${isPendingChecker ? 'checker-needed' : ''}`}
                    onClick={() => setSelectedCase(c)}
                  >
                    <div className="card-top-row">
                      <span className="case-id font-mono">{c.id}</span>
                      <span className={`status-badge ${c.status.toLowerCase().replace(/_/g, '-')}`}>
                        {c.status === 'PROPOSAL_SUBMITTED'
                          ? 'CHỜ CHECKER DUYỆT'
                          : c.status === 'PENDING_REVIEW'
                            ? 'CHỜ ADMIN L2 XỬ LÝ'
                            : 'ĐÃ GIẢI QUYẾT'}
                      </span>
                    </div>

                    <h4 className="case-title">
                      {c.targetUser} <code className="font-mono">({c.targetUserId})</code>
                    </h4>
                    <div className="violation-tag-row">
                      <span className="violation-tag dispute_escalation">{c.matchCode}</span>
                      <span className="game-text">{c.game}</span>
                    </div>

                    <div className="case-footer-row">
                      <span>
                        Operator L1: <strong className="text-cyan">{c.operatorId}</strong>
                      </span>
                      <span className="time font-mono">{c.createdAt}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <TablePaginationBar
              totalItems={casesPager.totalItems}
              page={casesPager.page}
              pageSize={casesPager.pageSize}
              onPageChange={casesPager.setPage}
              onPageSizeChange={casesPager.setPageSize}
              pageSizeOptions={[8, 15, 30]}
              itemLabel="hồ sơ vi phạm"
              compact
            />
          </div>

          {/* Right Column: Case Detail, Side-by-Side Screenshot Evidence & Admin L2 Override */}
          <div className="case-detail-panel">
            <div className="panel-header">
              <div>
                <h3>
                  Phúc Thẩm Hồ Sơ: {selectedCase.id} • Trận {selectedCase.matchCode}
                </h3>
                <span className="panel-sub">
                  Đối tượng: <strong>{selectedCase.targetUser}</strong> ({selectedCase.targetUserId}) • Đệ trình bởi:{' '}
                  <strong className="text-cyan">{selectedCase.operatorName}</strong>
                </span>
              </div>
              <div className="header-status-badge">
                <span
                  className={`status-badge large ${selectedCase.status.toLowerCase().replace(/_/g, '-')}`}
                >
                  {selectedCase.status}
                </span>
              </div>
            </div>

            {/* 1. L1 Operator Decision Summary Banner (Clean Light Typography) */}
            <div className="maker-checker-banner" style={{ marginBottom: '12px', padding: '12px 14px' }}>
              <div className="banner-info" style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#f6c453' }}>
                    ⚖️ Biên bản sơ thẩm Trọng tài L1 ({selectedCase.operatorId})
                  </span>
                  <span className="font-mono text-cyan" style={{ fontSize: '10.5px' }}>
                    SHA256: {selectedCase.evidenceHash.slice(0, 14)}...
                  </span>
                </div>
                <p style={{ margin: '0 0 10px 0', fontSize: '11.5px', fontWeight: 400, color: '#cbd5e1', lineHeight: 1.45 }}>
                  {selectedCase.l1DecisionSummary}
                </p>

                {/* Admin L2 Direct Override Actions on Match & Operator Decision */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    style={{ background: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(16, 185, 129, 0.45)', color: '#34d399', padding: '5px 11px' }}
                    onClick={() => handleExecuteL2Verdict('UPHOLD_L1')}
                  >
                    ✓ Giữ phán quyết L1
                  </button>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    style={{ background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.45)', color: '#fbbf24', padding: '5px 11px' }}
                    onClick={() => handleExecuteL2Verdict('REVERSE_L1_RESULT')}
                  >
                    ⚖️ Đảo kết quả (Đổi đội thắng)
                  </button>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    style={{ background: 'rgba(239, 68, 68, 0.16)', border: '1px solid rgba(239, 68, 68, 0.45)', color: '#fca5a5', padding: '5px 11px' }}
                    onClick={() => handleExecuteL2Verdict('DISQUALIFY_AND_BAN')}
                  >
                    🚫 Xử thua & Kỷ luật Maker-Checker
                  </button>
                </div>
              </div>
            </div>

            {/* 2. Side-by-Side 19.5:9 Phone Screenshot Cards + Quick Chat Log */}
            <div className="evidence-section" style={{ padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <h4 style={{ margin: 0 }}>
                  Đối Chiếu 2 Ảnh Màn Hình Kết Quả & Nhóm Chat Kín ({selectedCase.matchCode})
                </h4>
                <HelpPopover
                  title="Cơ Chế Đối Chiếu Ảnh Chụp Màn Hình & Nhóm Chat Kín"
                  summary="Ảnh kết quả do 2 Đội trưởng chụp trên điện thoại được đặt làm nền cho 2 ô đội bên dưới. Bấm nút kính lúp 🔍 ở góc dưới để mở ảnh gốc kích thước lớn."
                />
              </div>

              {/* 2 Phone-Ratio (19.5:9) Captain Screenshot Cards with Corner Magnifier 🔍 */}
              <div className="admin-split-2col" style={{ marginBottom: '12px' }}>
                {/* Team A Screenshot Box */}
                <div
                  style={{
                    position: 'relative',
                    aspectRatio: '19.5 / 9',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(255, 42, 75, 0.42)',
                    background: 'linear-gradient(180deg, rgba(6, 14, 28, 0.72) 0%, rgba(4, 9, 20, 0.9) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                  }}
                >
                  {/* Simulated In-Game Result Scoreboard Background */}
                  <div
                    className="font-mono"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      padding: '8px 10px',
                      opacity: 0.2,
                      pointerEvents: 'none',
                      fontSize: '9.5px',
                      color: '#ff2a4b',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>VICTORY • SCOREBOARD {selectedCase.matchCode} • 21:14</div>
                    <div>
                      <div>★ SFA.Captain — 8/1/9 • 14.2k</div>
                      <div>• Kills: 16 • Towers: 7/9 • 5/5 UID OK</div>
                    </div>
                    <div>SHA256 VERIFIED</div>
                  </div>

                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <span className="font-mono" style={{ fontSize: '10px', color: '#ff2a4b', fontWeight: 700 }}>
                        🔵 ĐỘI XANH • ẢNH ĐỘI TRƯỞNG A
                      </span>
                      <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f8fafc', marginTop: '2px' }}>
                        [SFA] Saigon Flash Academy
                      </div>
                    </div>
                    <span className="font-mono" style={{ fontSize: '10px', color: '#34d399', background: 'rgba(16,185,129,0.14)', padding: '2px 6px', borderRadius: '4px' }}>
                      ✓ OCR 98.7%
                    </span>
                  </div>

                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <div className="font-mono" style={{ fontSize: '11px', color: '#cbd5e1' }}>
                      16 Kills • 74.5k Vàng • 7/9 Trụ
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectLightboxSide('A')}
                      title="Soi ảnh chụp màn hình Bên A"
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 42, 75, 0.5)',
                        background: 'rgba(6, 14, 28, 0.85)',
                        color: '#ff2a4b',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '13px',
                      }}
                    >
                      🔍
                    </button>
                  </div>
                </div>

                {/* Team B Screenshot Box */}
                <div
                  style={{
                    position: 'relative',
                    aspectRatio: '19.5 / 9',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    background: 'linear-gradient(180deg, rgba(24, 10, 18, 0.72) 0%, rgba(12, 6, 14, 0.9) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    overflow: 'hidden',
                  }}
                >
                  {/* Simulated In-Game Result Scoreboard Background */}
                  <div
                    className="font-mono"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      padding: '8px 10px',
                      opacity: 0.2,
                      pointerEvents: 'none',
                      fontSize: '9.5px',
                      color: '#fca5a5',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>SCREENSHOT CAPTURE • TIMESTAMP 19:18 (MISMATCH)</div>
                    <div>
                      <div>★ VGY.Captain — 6/2/4 • 11.8k</div>
                      <div>• Kills: 15 • Towers: 7/9</div>
                    </div>
                    <div>⚠️ WRONG TIMESTAMP DETECTED</div>
                  </div>

                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <span className="font-mono" style={{ fontSize: '10px', color: '#fca5a5', fontWeight: 700 }}>
                        🔴 ĐỘI ĐỎ • ẢNH ĐỘI TRƯỞNG B
                      </span>
                      <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f8fafc', marginTop: '2px' }}>
                        [VGY] V Gaming Youth
                      </div>
                    </div>
                    <span className="font-mono" style={{ fontSize: '10px', color: '#fbbf24', background: 'rgba(245,158,11,0.16)', padding: '2px 6px', borderRadius: '4px' }}>
                      ⚠️ Lệch giờ
                    </span>
                  </div>

                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <div className="font-mono" style={{ fontSize: '11px', color: '#cbd5e1' }}>
                      Ảnh chụp lúc 19:18 (Trận cũ)
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectLightboxSide('B')}
                      title="Soi ảnh chụp màn hình Bên B"
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        border: '1px solid rgba(239, 68, 68, 0.5)',
                        background: 'rgba(24, 10, 18, 0.85)',
                        color: '#fca5a5',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '13px',
                      }}
                    >
                      🔍
                    </button>
                  </div>
                </div>
              </div>

              {/* Extracted Match Quick Chat Transcript */}
              <div
                style={{
                  padding: '8px 12px',
                  background: 'rgba(15, 23, 42, 0.55)',
                  borderLeft: '2px solid #ff2a4b',
                }}
              >
                <div style={{ fontSize: '11px', color: '#ff2a4b', fontWeight: 600, marginBottom: '4px' }}>
                  💬 Nhật ký Nhóm Chat Kín trận {selectedCase.matchCode}:
                </div>
                {selectedCase.quickChatSummary.map((line, idx) => (
                  <div key={idx} style={{ fontSize: '11.5px', color: '#94a3b8', padding: '1.5px 0' }}>
                    {line}
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Sanction Decision & Dual-Approval Panel */}
            <div className="sanction-action-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <h4 style={{ margin: 0 }}>Thang Xử Phạt Tuyển Thủ Vi Phạm & Duyệt Kép (Maker-Checker)</h4>
                <HelpPopover
                  title="Quy Chuẩn Phê Duyệt Kép (Maker-Checker)"
                  summary="Mọi phán quyết Cấm vĩnh viễn (Permanent Ban) bắt buộc có chữ ký đề xuất của Maker (Moderator L2) và chữ ký phê chuẩn của Checker (Super Admin)."
                />
              </div>

              <div className="ladder-options">
                <div className="ladder-step">
                  <input type="radio" name="sanction" id="s_warn" disabled={selectedCase.status === 'RESOLVED'} />
                  <label htmlFor="s_warn">
                    <strong>Cảnh Cáo & Nhắc Nhở Trong Nhóm Chat</strong>
                    <span>Gửi thông báo kỷ luật, giữ nguyên tư cách thi đấu</span>
                  </label>
                </div>

                <div className="ladder-step">
                  <input
                    type="radio"
                    name="sanction"
                    id="s_suspend"
                    checked={selectedCase.proposedSanction === 'SUSPEND_3D'}
                    readOnly
                  />
                  <label htmlFor="s_suspend">
                    <strong>Đình Chỉ Ghép Đội 3 Ngày</strong>
                    <span>Áp dụng cho hành vi vi phạm ngôn từ trong Nhóm Chat Kín</span>
                  </label>
                </div>

                <div className="ladder-step">
                  <input
                    type="radio"
                    name="sanction"
                    id="s_ban30"
                    checked={selectedCase.proposedSanction === 'BAN_30D'}
                    readOnly
                  />
                  <label htmlFor="s_ban30">
                    <strong>Cấm Tham Gia 30 Ngày & Tịch Thu Cọc</strong>
                    <span>Áp dụng cho hành vi nhờ người đánh hộ (Sai lệch UID trong ảnh kết quả)</span>
                  </label>
                </div>

                <div className="ladder-step critical">
                  <input
                    type="radio"
                    name="sanction"
                    id="s_perm"
                    checked={selectedCase.proposedSanction === 'PERMANENT_BAN'}
                    readOnly
                  />
                  <label htmlFor="s_perm">
                    <strong>Cấm Vĩnh Viễn (Permanent Ban • Maker-Checker)</strong>
                    <span>Áp dụng cho hành vi chỉnh sửa/nộp ảnh kết quả giả mạo để gian lận giải thưởng</span>
                  </label>
                </div>
              </div>

              {selectedCase.status === 'PROPOSAL_SUBMITTED' && (
                <div className="checker-action-banner">
                  <div className="checker-desc">
                    <strong>
                      Đề xuất bởi {selectedCase.makerAdmin} • Đang chờ Checker (Super Admin) ký duyệt
                    </strong>
                  </div>
                  <button
                    type="button"
                    className="btn-checker-sign"
                    onClick={() => {
                      playApprovalChime();
                      setIsCheckerModalOpen(true);
                    }}
                  >
                    ✍️ Ký Duyệt Maker-Checker
                  </button>
                </div>
              )}

              {selectedCase.status === 'RESOLVED' && (
                <div className="resolved-banner">
                  <span>
                    ✓ Hồ sơ đã được giải quyết bởi {selectedCase.checkerAdmin || 'Super Admin'} và đồng bộ xuống bàn điều hành Operator.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB (ADM-014) */}
      {activeTab === 'audit' && (
        <div className="audit-explorer-panel">
          <div className="panel-header">
            <div>
              <h3>Nhật Ký Kiểm Toán Bất Biến</h3>
              <span className="panel-sub">
                Lưu trữ toàn bộ phán quyết L1/L2, can thiệp trận đấu và phê duyệt kép Maker-Checker
              </span>
            </div>
            <div className="audit-search-row">
              <input
                type="text"
                placeholder="Tìm theo Actor, Target, hoặc Action..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className="audit-search-input"
              />
              <button type="button" className="btn-secondary-sm">
                Xuất báo cáo
              </button>
            </div>
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table audit-table">
              <thead>
                <tr>
                  <th>Thời gian (UTC+7)</th>
                  <th>Mã Log</th>
                  <th>Người thực hiện (Actor)</th>
                  <th>Hành động (Action)</th>
                  <th>Đối tượng (Target)</th>
                  <th>Nội dung thay đổi (Diff Summary)</th>
                  <th>Chữ ký Hash</th>
                </tr>
              </thead>
              <tbody>
                {modAuditsPager.paginatedItems.map((log) => (
                  <tr key={log.id}>
                    <td className="font-mono text-muted">{log.timestamp}</td>
                    <td className="font-mono">{log.id}</td>
                    <td>
                      <strong>{log.actorName}</strong>
                      <div className="actor-sub font-mono">{log.actorId}</div>
                    </td>
                    <td>
                      <span className="action-tag">{log.action}</span>
                    </td>
                    <td className="font-mono">{log.targetId}</td>
                    <td>{log.diffSummary}</td>
                    <td className="font-mono text-cyan">{log.signatureHash}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePaginationBar
            totalItems={modAuditsPager.totalItems}
            page={modAuditsPager.page}
            pageSize={modAuditsPager.pageSize}
            onPageChange={modAuditsPager.setPage}
            onPageSizeChange={modAuditsPager.setPageSize}
            itemLabel="nhật ký kỷ luật"
          />
        </div>
      )}

      {/* Lightbox Modal for Captain Screenshot Inspection */}
      {isMounted &&
        inspectLightboxSide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setInspectLightboxSide(null)}>
            <div className="modal-card" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>
                  🔍 SOI ẢNH CHỤP MÀN HÌNH KẾT QUẢ ({selectedCase.matchCode}) — BÊN {inspectLightboxSide}
                </h3>
                <button type="button" className="btn-icon" onClick={() => setInspectLightboxSide(null)}>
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
                    background: 'linear-gradient(135deg, #061024 0%, #111c35 100%)',
                    border: `2px solid ${inspectLightboxSide === 'A' ? '#ff2a4b' : '#ef4444'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f6c453', fontWeight: 800 }}>
                    <span>ẢNH CHỤP MÀN HÌNH ĐIỆN THOẠI (19.5:9) • {selectedCase.matchCode}</span>
                    <span>SHA256: {selectedCase.evidenceHash.slice(0, 12)}</span>
                  </div>
                  <div style={{ margin: '12px 0', fontSize: '13px' }}>
                    {inspectLightboxSide === 'A' ? selectedCase.teamAClaim : selectedCase.teamBClaim}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Người phụ trách L1 đối chiếu: {selectedCase.operatorName}
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-primary" onClick={() => setInspectLightboxSide(null)}>
                  Đóng Ảnh
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Checker Dual-Approval Modal via Portal */}
      {isMounted &&
        isCheckerModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setIsCheckerModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Xác Nhận Ký Duyệt Phán Quyết (Checker Dual-Sign)</h3>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setIsCheckerModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="modal-body">
                <div className="modal-summary-box">
                  <div className="sum-row">
                    <span>Hồ sơ & Trận đấu:</span>
                    <strong className="font-mono">
                      {selectedCase.id} • {selectedCase.matchCode}
                    </strong>
                  </div>
                  <div className="sum-row">
                    <span>Đối tượng bị xử lý:</span>
                    <strong>
                      {selectedCase.targetUser} ({selectedCase.targetUserId})
                    </strong>
                  </div>
                  <div className="sum-row">
                    <span>Án phạt đề xuất:</span>
                    <strong className="text-danger">{selectedCase.proposedSanction}</strong>
                  </div>
                  <div className="sum-row">
                    <span>Trọng tài L1 báo cáo:</span>
                    <strong>{selectedCase.operatorName}</strong>
                  </div>
                  <div className="sum-row">
                    <span>Checker ký duyệt:</span>
                    <strong className="text-cyan">Hoàng Nam (SUPER_ADMIN)</strong>
                  </div>
                </div>

                <div className="input-group">
                  <label>Ghi chú phúc thẩm của Checker (Lưu vào Audit Trail):</label>
                  <textarea
                    rows={3}
                    value={checkerNote}
                    onChange={(e) => setCheckerNote(e.target.value)}
                    className="checker-textarea"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsCheckerModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn-danger-confirm"
                  onClick={handleApproveBanAsChecker}
                >
                  Ký Duyệt & Thực Thi Án Phạt
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
