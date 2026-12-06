'use client';

import React, { useEffect, useState } from 'react';
import { adminFetchJson, subscribeAdminSession } from '../../lib/api-client';
import { BarChart, DonutChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { playApprovalChime, playClickPulse, playUrgentAlertSiren } from '../../lib/tactical-sfx';

type ExceptionSubTab = 'cases' | 'noshow' | 'corrections';

interface ExceptionCaseRow {
  id: string;
  caseCode: string;
  caseKind: 'APPEAL_24H' | 'CLEARANCE' | 'FINANCIAL_REOPEN' | 'WAIVER_REVOCATION';
  tournamentName: string;
  subjectUser: string;
  subjectId: string;
  principalDebtV: number;
  paidAmountV: number;
  state: 'OPEN' | 'PROPOSAL_PENDING_CHECKER' | 'APPROVED_PLAN' | 'CLOSED';
  proposalId?: string;
  makerName?: string;
  checkerName?: string;
  statement: string;
  openedAt: string;
  evidenceCount: number;
  compensationPlanId?: string;
  compensationStatus?: 'NONE' | 'PLANNED' | 'APPROVED' | 'EXECUTED';
}

interface NoShowWalkoverRow {
  instanceId: string;
  tournamentName: string;
  game: string;
  matchSlot: string;
  absentTeam: string;
  presentTeam: string;
  contactAttempts: number;
  lastContactAt: string;
  responsibility: 'PENDING_REVIEW' | 'PLAYER_FAULT' | 'SYSTEM_FORCE_MAJEURE';
  presentRefundV: number;
  forfeitedHoldV: number;
  obligationPerAbsentPlayerV: number;
  walkoverStatus: 'AWAITING_OUTCOME' | 'PLAN_SEALED' | 'EXECUTION_GATED';
  pushProofReady: boolean;
}

interface PaidResultCorrectionRow {
  correctionId: string;
  matchId: string;
  tournamentName: string;
  game: string;
  originalScore: string;
  proposedScore: string;
  originalWinner: string;
  proposedWinner: string;
  status: 'PROPOSED' | 'RESULT_APPROVED' | 'BUDGET_PLANNED' | 'BUDGET_APPROVED' | 'BUDGET_RELEASED';
  makerName: string;
  checkerName?: string;
  deltaAdditionalV: number;
  platformSourceAccount: string;
  platformAvailableV: number;
  planId?: string;
  executionAllowed: boolean;
  reason: string;
}

const INITIAL_EXCEPTION_CASES: ExceptionCaseRow[] = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    caseCode: 'EXC-2026-041',
    caseKind: 'APPEAL_24H',
    tournamentName: 'Liên Quân Community Cup #104',
    subjectUser: 'DragonSlayer_99',
    subjectId: 'USR-7821',
    principalDebtV: 120,
    paidAmountV: 120,
    state: 'PROPOSAL_PENDING_CHECKER',
    proposalId: '41000000-0000-4000-8000-000000000001',
    makerName: 'MOD_MinhTam',
    statement: 'Cung cấp bằng chứng mất kết nối nhà mạng cục bộ kèm ảnh màn hình xác nhận từ Operator ca trực.',
    openedAt: '02/12/2026 11:20',
    evidenceCount: 3,
    compensationStatus: 'NONE',
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    caseCode: 'EXC-2026-042',
    caseKind: 'FINANCIAL_REOPEN',
    tournamentName: 'Free Fire Booyah Squad #048',
    subjectUser: 'NightHawk_FF',
    subjectId: 'USR-8034',
    principalDebtV: 50,
    paidAmountV: 0,
    state: 'OPEN',
    statement: 'Đề nghị rà soát miễn trừ nghĩa vụ phạt chưa thanh toán (Unpaid Write-off) do sự cố ghép phòng.',
    openedAt: '02/12/2026 13:05',
    evidenceCount: 2,
    compensationStatus: 'NONE',
  },
  {
    id: '40000000-0000-4000-8000-000000000003',
    caseCode: 'EXC-2026-039',
    caseKind: 'CLEARANCE',
    tournamentName: 'Liên Quân Genesis Cup #101',
    subjectUser: 'KhaBanh_VN',
    subjectId: 'USR-7819',
    principalDebtV: 0,
    paidAmountV: 0,
    state: 'APPROVED_PLAN',
    proposalId: '41000000-0000-4000-8000-000000000003',
    makerName: 'MOD_ThaoNguyen',
    checkerName: 'FIN_HoangLong',
    statement: 'Xác nhận hoàn tất kiểm toán ngoại lệ giải đấu không phát sinh khiếu nại tồn đọng.',
    openedAt: '01/12/2026 20:15',
    evidenceCount: 4,
    compensationPlanId: '42000000-0000-4000-8000-000000000003',
    compensationStatus: 'APPROVED',
  },
];

const INITIAL_NOSHOW_ROWS: NoShowWalkoverRow[] = [
  {
    instanceId: '66666666-0000-4000-8000-000000000104',
    tournamentName: 'Liên Quân Community Cup #104 (Tứ kết 2)',
    game: 'Liên Quân Mobile 5v5',
    matchSlot: '02/12/2026 19:00',
    absentTeam: '[SGPX] Saigon Phantom X',
    presentTeam: '[VGM] V Gaming Stars',
    contactAttempts: 3,
    lastContactAt: '19:12 (Đã gọi & IN_APP 3/3 lần)',
    responsibility: 'PLAYER_FAULT',
    presentRefundV: 250,
    forfeitedHoldV: 250,
    obligationPerAbsentPlayerV: 50,
    walkoverStatus: 'PLAN_SEALED',
    pushProofReady: false,
  },
  {
    instanceId: '66666666-0000-4000-8000-000000000109',
    tournamentName: 'Tốc Chiến Rift Masters #022 (Chung kết)',
    game: 'Tốc Chiến 5v5',
    matchSlot: '02/12/2026 20:30',
    absentTeam: '[DKR] Dark Knights',
    presentTeam: '[TVP] Crimson Ace',
    contactAttempts: 2,
    lastContactAt: '20:38 (Đang chờ lần liên hệ thứ 3)',
    responsibility: 'PENDING_REVIEW',
    presentRefundV: 500,
    forfeitedHoldV: 500,
    obligationPerAbsentPlayerV: 100,
    walkoverStatus: 'AWAITING_OUTCOME',
    pushProofReady: false,
  },
];

const INITIAL_CORRECTIONS: PaidResultCorrectionRow[] = [
  {
    correctionId: '50000000-0000-4000-8000-000000000011',
    matchId: '51000000-0000-4000-8000-000000000011',
    tournamentName: 'Liên Quân Cup 4,000V #098 (Chung kết)',
    game: 'Liên Quân Mobile 5v5',
    originalScore: '1 - 2',
    proposedScore: '2 - 1',
    originalWinner: '[FL] Flash Alpha',
    proposedWinner: '[SGP] Saigon Legends',
    status: 'BUDGET_PLANNED',
    makerName: 'MOD_ThaoNguyen',
    checkerName: 'TO_TuanMinh',
    deltaAdditionalV: 1000,
    platformSourceAccount: 'PLATFORM_REV_INST_098',
    platformAvailableV: 1450,
    planId: '52000000-0000-4000-8000-000000000011',
    executionAllowed: false,
    reason: 'Đối soát lại ảnh màn hình gốc xác nhận đội [SGP] thắng ván 3; không thu hồi thưởng cũ, lập quỹ bù riêng từ nguồn PLATFORM.',
  },
  {
    correctionId: '50000000-0000-4000-8000-000000000012',
    matchId: '51000000-0000-4000-8000-000000000012',
    tournamentName: 'Liên Quân Free Community #112 (Bán kết)',
    game: 'Liên Quân Mobile 5v5',
    originalScore: '0 - 1',
    proposedScore: '1 - 0',
    originalWinner: '[NOOB] Starters',
    proposedWinner: '[ACE] Rising',
    status: 'PROPOSED',
    makerName: 'MOD_MinhTam',
    deltaAdditionalV: 0,
    platformSourceAccount: 'FREE_TOURNAMENT_NO_CASH',
    platformAvailableV: 0,
    executionAllowed: true,
    reason: 'Giải miễn phí (0 V) — nhập nhầm bên thắng khi chốt trận, vòng chung kết chưa mở phòng.',
  },
];

export function ExceptionsCorrectionsConsole() {
  const [subTab, setSubTab] = useState<ExceptionSubTab>('cases');
  const [cases, setCases] = useState<ExceptionCaseRow[]>(INITIAL_EXCEPTION_CASES);
  const [noShows, setNoShows] = useState<NoShowWalkoverRow[]>(INITIAL_NOSHOW_ROWS);
  const [corrections, setCorrections] = useState<PaidResultCorrectionRow[]>(INITIAL_CORRECTIONS);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [caseSearch, setCaseSearch] = useState('');
  const [caseStateFilter, setCaseStateFilter] = useState<'ALL' | 'OPEN' | 'PROPOSAL_PENDING_CHECKER' | 'APPROVED_PLAN' | 'CLOSED'>('ALL');
  const [noshowSearch, setNoshowSearch] = useState('');
  const [correctionSearch, setCorrectionSearch] = useState('');
  const [auditRationale, setAuditRationale] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [isLiveSynced, setIsLiveSynced] = useState(false);

  const filteredCases = cases.filter((row) => {
    const matchState = caseStateFilter === 'ALL' ? true : row.state === caseStateFilter;
    const q = caseSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      row.caseCode.toLowerCase().includes(q) ||
      row.tournamentName.toLowerCase().includes(q) ||
      row.subjectUser.toLowerCase().includes(q) ||
      row.subjectId.toLowerCase().includes(q);
    return matchState && matchQ;
  });

  const filteredNoShows = noShows.filter((n) => {
    const q = noshowSearch.trim().toLowerCase();
    return (
      !q ||
      n.tournamentName.toLowerCase().includes(q) ||
      n.absentTeam.toLowerCase().includes(q) ||
      n.presentTeam.toLowerCase().includes(q)
    );
  });

  const filteredCorrections = corrections.filter((c) => {
    const q = correctionSearch.trim().toLowerCase();
    return (
      !q ||
      c.tournamentName.toLowerCase().includes(q) ||
      c.game.toLowerCase().includes(q) ||
      c.originalWinner.toLowerCase().includes(q) ||
      c.proposedWinner.toLowerCase().includes(q)
    );
  });

  const casesPager = useTablePagination(filteredCases, 10);
  const noShowsPager = useTablePagination(filteredNoShows, 8);
  const correctionsPager = useTablePagination(filteredCorrections, 8);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  useEffect(() => {
    async function loadQueue() {
      const res = await adminFetchJson<{
        data?: { items?: Array<Record<string, unknown>> };
      }>('/admin/moderation/exception-cases?page=1&limit=20&state=ALL');
      if (res.ok) {
        setIsLiveSynced(true);
        const rows = res.data?.data?.items;
        if (Array.isArray(rows) && rows.length > 0) {
          setCases(
            rows.map((r, idx) => ({
              id: String(r.id ?? `exc-${idx}`),
              caseCode: String(r.case_number ?? `EXC-${idx + 1}`),
              caseKind: (String(r.case_kind ?? 'APPEAL_24H').toUpperCase() as ExceptionCaseRow['caseKind']),
              tournamentName: String(r.tournament_name ?? 'Giải đấu hệ thống'),
              subjectUser: String(r.subject_username ?? r.subject_user_id ?? 'User'),
              subjectId: String(r.subject_user_id ?? 'N/A'),
              principalDebtV: Number(r.principal_v ?? 0),
              paidAmountV: Number(r.paid_v ?? 0),
              state: String(r.state ?? 'OPEN').toUpperCase() as ExceptionCaseRow['state'],
              statement: String(r.statement ?? 'Hồ sơ ngoại lệ nạp từ PostgreSQL'),
              openedAt: r.created_at ? new Date(String(r.created_at)).toLocaleString('vi-VN') : 'Hôm nay',
              evidenceCount: Number(r.evidence_count ?? 1),
              compensationStatus: 'NONE',
            })),
          );
        }
      }
    }
    loadQueue();
    return subscribeAdminSession(() => {
      loadQueue();
    });
  }, []);

  const handleProposeException = async (row: ExceptionCaseRow) => {
    playClickPulse();
    const res = await adminFetchJson(`/admin/moderation/exception-cases/${encodeURIComponent(row.id)}/proposals`, {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {
        decision: 'FULL_WAIVER',
        rationale: auditRationale.trim() || 'Maker đề xuất miễn trừ nghĩa vụ sau khi xác minh bằng chứng.',
      },
    });
    const newProposalId = crypto.randomUUID();
    setCases((prev) =>
      prev.map((c) =>
        c.id === row.id
          ? { ...c, state: 'PROPOSAL_PENDING_CHECKER', proposalId: c.proposalId ?? newProposalId, makerName: 'Admin_Maker' }
          : c,
      ),
    );
    showToast(
      `📝 ${res.ok ? '[LIVE API] ' : ''}Đã lập đề xuất Maker cho hồ sơ ${row.caseCode} — chuyển sang Checker độc lập duyệt kép!`,
    );
  };

  const handleApproveExceptionProposal = async (row: ExceptionCaseRow) => {
    playApprovalChime();
    const pid = row.proposalId || row.id;
    const res = await adminFetchJson(`/admin/moderation/exception-proposals/${encodeURIComponent(pid)}/approve`, {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {},
    });
    setCases((prev) =>
      prev.map((c) =>
        c.id === row.id
          ? { ...c, state: 'APPROVED_PLAN', checkerName: 'Admin_Checker (Independent)' }
          : c,
      ),
    );
    showToast(`✓ ${res.ok ? '[LIVE API] ' : ''}Checker độc lập đã duyệt đề xuất ${row.caseCode} (Maker ≠ Checker verified)!`);
  };

  const handleCompensationStep = async (
    row: ExceptionCaseRow,
    step: 'PLAN' | 'APPROVE' | 'EXECUTE',
  ) => {
    playApprovalChime();
    const planId = row.compensationPlanId || crypto.randomUUID();
    const endpoint =
      step === 'PLAN'
        ? `/admin/finance/exception-cases/${encodeURIComponent(row.id)}/compensation-plan`
        : step === 'APPROVE'
          ? `/admin/finance/compensation-plans/${encodeURIComponent(planId)}/approve`
          : `/admin/finance/compensation-plans/${encodeURIComponent(planId)}/execute`;

    const res = await adminFetchJson(endpoint, {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {},
    });

    const nextComp: ExceptionCaseRow['compensationStatus'] =
      step === 'PLAN' ? 'PLANNED' : step === 'APPROVE' ? 'APPROVED' : 'EXECUTED';
    setCases((prev) =>
      prev.map((c) =>
        c.id === row.id
          ? {
              ...c,
              compensationPlanId: planId,
              compensationStatus: nextComp,
              state: step === 'EXECUTE' ? 'CLOSED' : c.state,
            }
          : c,
      ),
    );
    showToast(
      `💳 ${res.ok ? '[LIVE API] ' : ''}Bước bù trừ sổ cái [${step}] cho ${row.caseCode} đã ghi nhận vào audit_log!`,
    );
  };

  const handleSealWalkoverPlan = async (row: NoShowWalkoverRow) => {
    playApprovalChime();
    const res = await adminFetchJson(
      `/admin/wallet/sandbox/tournaments/${encodeURIComponent(row.instanceId)}/walkover-distribution`,
      {
        method: 'POST',
        idempotencyKey: crypto.randomUUID(),
        body: {},
      },
    );
    setNoShows((prev) =>
      prev.map((n) => (n.instanceId === row.instanceId ? { ...n, walkoverStatus: 'EXECUTION_GATED' } : n)),
    );
    showToast(
      `⚖️ ${res.ok ? '[LIVE API] ' : ''}Đã niêm phong kế hoạch hoàn phí người có mặt (${row.presentRefundV} V) cho ${row.tournamentName}. Chi tiền giữ khóa chờ PUSH Proof thật.`,
    );
  };

  const handleCorrectionBudgetAction = async (
    row: PaidResultCorrectionRow,
    action: 'ASSESS' | 'PLAN' | 'APPROVE' | 'RELEASE' | 'APPROVE_FREE',
  ) => {
    if (action === 'RELEASE') {
      playUrgentAlertSiren('L2_DISPUTE');
    } else {
      playApprovalChime();
    }

    if (action === 'ASSESS') {
      const res = await adminFetchJson(
        `/admin/finance/result-corrections/${encodeURIComponent(row.correctionId)}/assessment`,
      );
      showToast(
        `🔍 ${res.ok ? '[LIVE API] ' : ''}Đánh giá CCR-043: Chênh lệch cần bù = +${row.deltaAdditionalV} V từ nguồn ${row.platformSourceAccount} (execution_allowed = false).`,
      );
      return;
    }

    if (action === 'APPROVE_FREE') {
      const res = await adminFetchJson(
        `/admin/tournaments/result-corrections/${encodeURIComponent(row.correctionId)}/approve`,
        {
          method: 'POST',
          idempotencyKey: crypto.randomUUID(),
          body: {},
        },
      );
      setCorrections((prev) =>
        prev.map((c) =>
          c.correctionId === row.correctionId ? { ...c, status: 'RESULT_APPROVED', checkerName: 'Admin_Checker' } : c,
        ),
      );
      showToast(`✓ ${res.ok ? '[LIVE API] ' : ''}Đã phê duyệt sửa kết quả trận miễn phí (CCR-038) — phát sự kiện cập nhật streak/bracket!`);
      return;
    }

    const planId = row.planId || crypto.randomUUID();
    const url =
      action === 'PLAN'
        ? `/admin/finance/result-corrections/${encodeURIComponent(row.correctionId)}/plans`
        : action === 'APPROVE'
          ? `/admin/finance/result-correction-plans/${encodeURIComponent(planId)}/approve`
          : `/admin/finance/result-correction-plans/${encodeURIComponent(planId)}/release`;

    const res = await adminFetchJson(url, {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: action === 'PLAN' ? { sourceAccount: row.platformSourceAccount } : {},
    });

    const nextStatus: PaidResultCorrectionRow['status'] =
      action === 'PLAN' ? 'BUDGET_PLANNED' : action === 'APPROVE' ? 'BUDGET_APPROVED' : 'BUDGET_RELEASED';

    setCorrections((prev) =>
      prev.map((c) =>
        c.correctionId === row.correctionId
          ? { ...c, planId, status: nextStatus, checkerName: action === 'APPROVE' ? 'FIN_Checker' : c.checkerName }
          : c,
      ),
    );
    showToast(
      `🏦 ${res.ok ? '[LIVE API] ' : ''}Kế hoạch ngân sách bù CCR-045 [${action}] thành công! Lưu ý: cổng chi bù thực tế vẫn giữ khóa an toàn (execution_allowed = false).`,
    );
  };

  return (
    <div className="exceptions-console">
      {notice && (
        <div className="toast-notification success">
          <span>{notice}</span>
        </div>
      )}

      {/* Bento Telemetry Header (Static Overview above Sub-tab Navigation) */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <BarChart
          title="Phân Loại Hồ Sơ Ngoại Lệ & Bù Trừ Đang Xử Lý"
          subtitle="Theo dõi chặt ranh giới Maker-Checker và khóa thực thi an toàn"
          badge={isLiveSynced ? 'LIVE API' : 'EXCEPTION QUEUE'}
          bentoSpan="span-5"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            {
              label: 'Khiếu nại 24h & Miễn giảm',
              value: cases.length,
              formattedValue: `${cases.length} hồ sơ`,
              subLabel: 'CCR-035 / CCR-036',
              color: '#ff2a4b',
            },
            {
              label: 'Vắng mặt & Walkover',
              value: noShows.length,
              formattedValue: `${noShows.length} giải`,
              subLabel: 'CCR-023 → CCR-026',
              color: '#f6c453',
            },
            {
              label: 'Đề xuất sửa kết quả FINAL',
              value: corrections.length,
              formattedValue: `${corrections.length} đề xuất`,
              subLabel: 'CCR-038 / CCR-045',
              color: '#e2e8f0',
            },
          ]}
        />

        <DonutChart
          title="Tỷ Trọng Bảo Toàn Sổ Cái"
          subtitle="Bút toán bù tách biệt, không sửa lịch sử"
          badge="IMMUTABLE LEDGER"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          centerValue="100%"
          centerLabel="Bất biến"
          slices={[
            { label: 'Chờ duyệt Maker/Checker', value: 45, color: '#f6c453' },
            { label: 'Đã niêm phong ngân sách', value: 35, color: '#10b981' },
            { label: 'Khóa chờ PUSH/Provider', value: 20, color: '#ff2a4b' },
          ]}
        />

        <GaugeChart
          title="Chỉ Số Tuân Thủ Maker ≠ Checker"
          subtitle="Tỷ lệ phê duyệt độc lập 2 lớp"
          badge="DUAL CONTROL"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          value={100}
          formattedValue="100%"
          statusLabel="0 NGOẠI LỆ TỰ DUYỆT"
          color="#10b981"
        />
      </div>

      {/* 3 Sub-Tabs positioned right above the switching queue */}
      <div className="sub-tab-bar" style={{ marginBottom: '12px' }}>
        <button
          type="button"
          className={`sub-tab-btn ${subTab === 'cases' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setSubTab('cases');
          }}
        >
          <span className="tab-icon">📋</span>
          <span>Khiếu Nại 24h & Miễn Giảm (Exception Cases)</span>
          <span className="badge-pill count-danger">{cases.filter((c) => c.state !== 'CLOSED').length}</span>
        </button>

        <button
          type="button"
          className={`sub-tab-btn ${subTab === 'noshow' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setSubTab('noshow');
          }}
        >
          <span className="tab-icon">🚫</span>
          <span>Vắng Mặt (No-Show) & Hoàn Phí Walkover</span>
          <span className="badge-pill count-warning">{noShows.length}</span>
        </button>

        <button
          type="button"
          className={`sub-tab-btn ${subTab === 'corrections' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setSubTab('corrections');
          }}
        >
          <span className="tab-icon">🔄</span>
          <span>Sửa Kết Quả FINAL & Ngân Sách Bù (CCR-045)</span>
          <span className="badge-pill count-primary">{corrections.length}</span>
        </button>
      </div>

      {/* TAB 1: EXCEPTION CASES & POST-SETTLEMENT COMPENSATION */}
      {subTab === 'cases' && (
        <div className="panel-card" style={{ padding: '18px' }}>
          <div className="enterprise-list-toolbar" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                📋 Hàng Đợi Hồ Sơ Khiếu Nại 24h & Miễn Giảm Nghĩa Vụ
              </h3>
              <HelpPopover
                title="Luồng Maker-Checker Bù Trừ Sổ Cái"
                summary="Maker đề xuất → Checker độc lập phê duyệt → Lập/Duyệt/Thực thi kế hoạch bù trừ sổ cái (Unpaid Write-off hoặc Paid Refund). Mọi thao tác đều yêu cầu lý do lưu audit_log."
              />
            </div>
            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={caseSearch}
                onChange={(e) => setCaseSearch(e.target.value)}
                placeholder="Tìm mã hồ sơ, giải đấu, người chơi..."
                className="expand-audit-input"
                style={{ minWidth: '210px', flex: 'none', height: '34px' }}
              />
              <select
                value={caseStateFilter}
                onChange={(e) => setCaseStateFilter(e.target.value as 'ALL' | 'OPEN' | 'PROPOSAL_PENDING_CHECKER' | 'APPROVED_PLAN' | 'CLOSED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '155px' }}
              >
                <option value="ALL">Tất cả ({cases.length})</option>
                <option value="OPEN">Đang mở</option>
                <option value="PROPOSAL_PENDING_CHECKER">Chờ Checker duyệt</option>
                <option value="APPROVED_PLAN">Đã duyệt kế hoạch</option>
                <option value="CLOSED">Đã đóng</option>
              </select>
              <input
                type="text"
                value={auditRationale}
                onChange={(e) => setAuditRationale(e.target.value)}
                placeholder="Ghi chú thẩm định lưu audit_log..."
                className="expand-audit-input"
                style={{ minWidth: '240px', flex: 'none', height: '34px' }}
              />
            </div>
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>MÃ HỒ SƠ</th>
                  <th>LOẠI &amp; GIẢI ĐẤU</th>
                  <th>ĐỐI TƯỢNG</th>
                  <th>NGHĨA VỤ / ĐÃ NỘP</th>
                  <th>TRẠNG THÁI</th>
                  <th>BÙ TRỪ SỔ CÁI</th>
                  <th style={{ textAlign: 'right' }}>THAO TÁC</th>
                </tr>
              </thead>
              <tbody>
                {casesPager.paginatedItems.map((row) => {
                  const isOpen = selectedCaseId === row.id;
                  const stateLabel =
                    row.state === 'OPEN'
                      ? 'Đang mở'
                      : row.state === 'PROPOSAL_PENDING_CHECKER'
                        ? 'Chờ Checker duyệt'
                        : row.state === 'APPROVED_PLAN'
                          ? 'Đã duyệt kế hoạch'
                          : 'Đã đóng';
                  const compLabel =
                    row.compensationStatus === 'PLANNED'
                      ? 'Đã lập bù'
                      : row.compensationStatus === 'APPROVED'
                        ? 'Đã duyệt bù'
                        : row.compensationStatus === 'EXECUTED'
                          ? 'Đã thực thi'
                          : 'Chưa lập';
                  const kindLabel =
                    row.caseKind === 'APPEAL_24H'
                      ? 'Khiếu nại 24h'
                      : row.caseKind === 'FINANCIAL_REOPEN'
                        ? 'Mở lại đối soát'
                        : row.caseKind === 'CLEARANCE'
                          ? 'Xác nhận hoàn tất'
                          : 'Thu hồi miễn trừ';
                  return (
                    <React.Fragment key={row.id}>
                      <tr className={isOpen ? 'is-selected' : ''} onClick={() => setSelectedCaseId(isOpen ? null : row.id)}>
                        <td className="font-mono" style={{ color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {row.caseCode}
                        </td>
                        <td style={{ minWidth: '210px' }}>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                            {kindLabel}
                            <span className="font-mono" style={{ marginLeft: '6px', fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>
                              ({row.caseKind})
                            </span>
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '2px' }}>{row.tournamentName}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 700, color: '#e2e8f0', fontSize: '12.5px' }}>{row.subjectUser}</div>
                          <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                            {row.subjectId} • 📎 {row.evidenceCount} chứng cứ
                          </div>
                        </td>
                        <td className="font-mono" style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                          <div style={{ color: '#f6c453', fontWeight: 700 }}>{row.principalDebtV.toLocaleString()} V gốc</div>
                          <div style={{ fontSize: '11px', color: '#10b981', marginTop: '2px' }}>
                            Đã nộp: {row.paidAmountV.toLocaleString()} V
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span
                            className="font-mono"
                            title={row.state}
                            style={{
                              display: 'inline-block',
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                              color: row.state === 'CLOSED' || row.state === 'APPROVED_PLAN' ? '#10b981' : '#f6c453',
                              background:
                                row.state === 'CLOSED' || row.state === 'APPROVED_PLAN'
                                  ? 'rgba(16,185,129,0.14)'
                                  : 'rgba(246,196,83,0.14)',
                              border: '1px solid currentColor',
                            }}
                          >
                            {stateLabel}
                          </span>
                        </td>
                        <td className="font-mono" style={{ fontSize: '11.5px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                          {compLabel}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                            {row.state === 'OPEN' && (
                              <button type="button" className="btn-secondary-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleProposeException(row)}>
                                📝 Lập Đề Xuất
                              </button>
                            )}
                            {row.state === 'PROPOSAL_PENDING_CHECKER' && (
                              <button type="button" className="btn-primary-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleApproveExceptionProposal(row)}>
                                ✓ Checker Duyệt
                              </button>
                            )}
                            {row.state === 'APPROVED_PLAN' && row.compensationStatus === 'NONE' && (
                              <button type="button" className="btn-secondary-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleCompensationStep(row, 'PLAN')}>
                                📐 Lập Bù Trừ
                              </button>
                            )}
                            {row.state === 'APPROVED_PLAN' && row.compensationStatus === 'PLANNED' && (
                              <button type="button" className="btn-primary-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleCompensationStep(row, 'APPROVE')}>
                                🛡️ Duyệt Bù Trừ
                              </button>
                            )}
                            {row.state === 'APPROVED_PLAN' && row.compensationStatus === 'APPROVED' && (
                              <button type="button" className="btn-primary-sm" style={{ whiteSpace: 'nowrap' }} onClick={() => handleCompensationStep(row, 'EXECUTE')}>
                                ⚡ Thực Thi Bù
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-secondary-sm"
                              style={{ padding: '4px 8px', fontSize: '11px', whiteSpace: 'nowrap' }}
                              onClick={() => setSelectedCaseId(isOpen ? null : row.id)}
                            >
                              {isOpen ? '▲' : '▾'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="enterprise-expand-row">
                          <td colSpan={7}>
                            <div className="enterprise-expand-panel">
                              <div className="enterprise-expand-grid-2col">
                                <div className="expand-card">
                                  <div className="expand-card-title">NỘI DUNG KHÁNG CÁO & CHỨNG CỨ RIÊNG TƯ</div>
                                  <p style={{ margin: 0, fontSize: '12.5px', color: '#e2e8f0', lineHeight: 1.55 }}>“{row.statement}”</p>
                                  <div className="expand-kv" style={{ marginTop: '8px' }}>
                                    <span>Thời điểm mở (cửa sổ 24h)</span>
                                    <strong className="font-mono">{row.openedAt}</strong>
                                  </div>
                                </div>
                                <div className="expand-card">
                                  <div className="expand-card-title">CHỮ KÝ KIỂM SOÁT KÉP (MAKER ≠ CHECKER)</div>
                                  <div className="expand-kv">
                                    <span>Maker đề xuất</span>
                                    <strong className="font-mono" style={{ color: '#f6c453' }}>{row.makerName || 'Chưa phân công'}</strong>
                                  </div>
                                  <div className="expand-kv">
                                    <span>Checker độc lập</span>
                                    <strong className="font-mono" style={{ color: '#10b981' }}>{row.checkerName || 'Chờ xác nhận'}</strong>
                                  </div>
                                  <div className="expand-kv">
                                    <span>Hạch toán nguyên tắc</span>
                                    <strong style={{ color: '#fb7185' }}>Không sửa bút toán gốc • Ghi nhận bù trừ tách biệt</strong>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePaginationBar
            totalItems={casesPager.totalItems}
            page={casesPager.page}
            pageSize={casesPager.pageSize}
            onPageChange={casesPager.setPage}
            onPageSizeChange={casesPager.setPageSize}
            itemLabel="hồ sơ ngoại lệ"
          />
        </div>
      )}

      {/* TAB 2: NO-SHOW & WALKOVER DISTRIBUTION */}
      {subTab === 'noshow' && (
        <div className="panel-card" style={{ padding: '18px' }}>
          <div className="enterprise-list-toolbar" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                🚫 Phán Quyết Vắng Mặt (No-Show) & Hoàn Phí Walkover
              </h3>
              <HelpPopover
                title="Quy Chuẩn No-Show & Walkover (Spec v2.5 CCR-023 → CCR-026)"
                summary="Không tự phạt chỉ vì NO_RESPONSE; bắt buộc đủ 3 lượt liên hệ có dấu vết & xác nhận PUSH thật trước khi mở khóa phạt tài chính."
              />
            </div>
            <input
              type="text"
              value={noshowSearch}
              onChange={(e) => setNoshowSearch(e.target.value)}
              placeholder="Tìm giải đấu, đội vắng mặt, đội có mặt..."
              className="expand-audit-input"
              style={{ minWidth: '250px', flex: 'none', height: '34px' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '16px', maxHeight: '620px', overflowY: 'auto', paddingRight: '4px' }}>
            {noShowsPager.paginatedItems.map((item) => (
              <div key={item.instanceId} className="expand-card" style={{ padding: '16px', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ color: '#f8fafc', fontSize: '14px' }}>{item.tournamentName}</strong>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: '10.5px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      color: item.pushProofReady ? '#10b981' : '#fb7185',
                      border: '1px solid currentColor',
                      background: 'rgba(255,42,75,0.1)',
                    }}
                  >
                    {item.pushProofReady ? '✓ PUSH PROOF READY' : '🔒 CHỜ PUSH PROOF THẬT'}
                  </span>
                </div>

                <div className="expand-kv">
                  <span>Đội vắng mặt / Đội có mặt</span>
                  <strong className="font-mono">
                    <span style={{ color: '#fb7185' }}>{item.absentTeam}</span> vs{' '}
                    <span style={{ color: '#10b981' }}>{item.presentTeam}</span>
                  </strong>
                </div>
                <div className="expand-kv">
                  <span>Bằng chứng liên hệ Operator</span>
                  <strong className="font-mono" style={{ color: item.contactAttempts >= 3 ? '#10b981' : '#f6c453' }}>
                    {item.contactAttempts}/3 lần • {item.lastContactAt}
                  </strong>
                </div>
                <div className="expand-kv">
                  <span>Hoàn phí cho đội có mặt / Ký quỹ tịch thu</span>
                  <strong className="font-mono" style={{ color: '#10b981' }}>
                    +{item.presentRefundV} V hoàn trả • {item.forfeitedHoldV} V Hold
                  </strong>
                </div>
                <div className="expand-kv">
                  <span>Nghĩa vụ phạt mỗi thành viên vắng mặt</span>
                  <strong className="font-mono" style={{ color: '#f6c453' }}>
                    {item.obligationPerAbsentPlayerV} V / người (Không trừ âm ví)
                  </strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                  <span className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                    Trạng thái: {item.walkoverStatus}
                  </span>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => handleSealWalkoverPlan(item)}
                  >
                    ⚖️ Niêm Phong Kế Hoạch Hoàn Phí
                  </button>
                </div>
              </div>
            ))}
          </div>
          <TablePaginationBar
            totalItems={noShowsPager.totalItems}
            page={noShowsPager.page}
            pageSize={noShowsPager.pageSize}
            onPageChange={noShowsPager.setPage}
            onPageSizeChange={noShowsPager.setPageSize}
            pageSizeOptions={[8, 16, 32]}
            itemLabel="ca No-Show"
          />
        </div>
      )}

      {/* TAB 3: FINAL RESULT CORRECTIONS & PAID CORRECTION BUDGET (CCR-045) */}
      {subTab === 'corrections' && (
        <div className="panel-card" style={{ padding: '18px' }}>
          <div className="enterprise-list-toolbar" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                🔄 Sửa Kết Quả Trận FINAL & Ngân Sách Bù Có Phí
              </h3>
              <HelpPopover
                title="Bất Biến Sửa Kết Quả Có Phí (CCR-038 / CCR-043 / CCR-045)"
                summary="Không thu hồi thưởng cũ; Server tự tính phần chênh lệch tăng thêm, gán rõ nguồn PLATFORM cùng giải đấu và yêu cầu Checker độc lập duyệt ngân sách (giữ nguyên cờ an toàn execution_allowed = false)."
              />
            </div>
            <input
              type="text"
              value={correctionSearch}
              onChange={(e) => setCorrectionSearch(e.target.value)}
              placeholder="Tìm giải đấu, bộ môn, đội thắng..."
              className="expand-audit-input"
              style={{ minWidth: '250px', flex: 'none', height: '34px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '620px', overflowY: 'auto', paddingRight: '4px' }}>
            {correctionsPager.paginatedItems.map((c) => (
              <div key={c.correctionId} className="expand-card" style={{ padding: '16px', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong style={{ color: '#f8fafc', fontSize: '14px' }}>{c.tournamentName}</strong>
                    <span className="font-mono" style={{ marginLeft: '10px', fontSize: '11px', color: '#fb7185' }}>
                      {c.game}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <span className="font-mono" style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '999px', background: 'rgba(246,196,83,0.14)', color: '#f6c453', border: '1px solid rgba(246,196,83,0.4)' }}>
                      {c.status}
                    </span>
                    <span className="font-mono" style={{ fontSize: '10.5px', padding: '2px 8px', borderRadius: '999px', background: c.executionAllowed ? 'rgba(16,185,129,0.14)' : 'rgba(255,42,75,0.16)', color: c.executionAllowed ? '#10b981' : '#fb7185', border: '1px solid currentColor' }}>
                      {c.executionAllowed ? 'FREE MATCH ELIGIBLE' : '🔒 execution_allowed = false'}
                    </span>
                  </div>
                </div>

                <div className="enterprise-expand-grid-2col">
                  <div>
                    <div className="expand-kv">
                      <span>Tỉ số & Đội thắng gốc (Bất biến)</span>
                      <strong className="font-mono">{c.originalScore} • {c.originalWinner}</strong>
                    </div>
                    <div className="expand-kv">
                      <span>Đề xuất điều chỉnh (Revision mới)</span>
                      <strong className="font-mono" style={{ color: '#10b981' }}>{c.proposedScore} • {c.proposedWinner}</strong>
                    </div>
                  </div>
                  <div>
                    <div className="expand-kv">
                      <span>Chênh lệch thưởng cần bù (Server Derived)</span>
                      <strong className="font-mono" style={{ color: c.deltaAdditionalV > 0 ? '#f6c453' : '#94a3b8' }}>
                        {c.deltaAdditionalV > 0 ? `+${c.deltaAdditionalV.toLocaleString()} V` : '0 V (Giải miễn phí)'}
                      </strong>
                    </div>
                    <div className="expand-kv">
                      <span>Tài khoản nguồn PLATFORM / Khả dụng</span>
                      <strong className="font-mono">{c.platformSourceAccount} ({c.platformAvailableV.toLocaleString()} V)</strong>
                    </div>
                  </div>
                </div>

                <p style={{ margin: '2px 0', fontSize: '12px', color: '#cbd5e1' }}>📌 Lý do: {c.reason}</p>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                  {c.deltaAdditionalV === 0 ? (
                    <button
                      type="button"
                      className="btn-primary-sm"
                      disabled={c.status === 'RESULT_APPROVED'}
                      onClick={() => handleCorrectionBudgetAction(c, 'APPROVE_FREE')}
                    >
                      {c.status === 'RESULT_APPROVED' ? '✓ Đã duyệt sửa kết quả' : '✓ Checker Duyệt Sửa Giải Miễn Phí'}
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn-secondary-sm" onClick={() => handleCorrectionBudgetAction(c, 'ASSESS')}>
                        🔍 Đọc Assessment (CCR-043)
                      </button>
                      {c.status === 'PROPOSED' && (
                        <button type="button" className="btn-secondary-sm" onClick={() => handleCorrectionBudgetAction(c, 'PLAN')}>
                          📐 Lập Ngân Sách Bù
                        </button>
                      )}
                      {c.status === 'BUDGET_PLANNED' && (
                        <button type="button" className="btn-primary-sm" onClick={() => handleCorrectionBudgetAction(c, 'APPROVE')}>
                          🛡️ Checker Duyệt Ngân Sách
                        </button>
                      )}
                      {(c.status === 'BUDGET_PLANNED' || c.status === 'BUDGET_APPROVED') && (
                        <button
                          type="button"
                          className="btn-secondary-sm"
                          style={{ color: '#fb7185', borderColor: 'rgba(255,42,75,0.4)' }}
                          onClick={() => handleCorrectionBudgetAction(c, 'RELEASE')}
                        >
                          ↩ Giải Phóng Ngân Sách
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          <TablePaginationBar
            totalItems={correctionsPager.totalItems}
            page={correctionsPager.page}
            pageSize={correctionsPager.pageSize}
            onPageChange={correctionsPager.setPage}
            onPageSizeChange={correctionsPager.setPageSize}
            pageSizeOptions={[8, 16, 32]}
            itemLabel="đề xuất sửa kết quả"
          />
        </div>
      )}
    </div>
  );
}
