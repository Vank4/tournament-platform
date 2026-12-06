'use client';

import React, { useState, useEffect } from 'react';
import {
  adminApi,
  adminFetchJson,
  fetchAdminDbSync,
  subscribeAdminSession,
} from '../../lib/api-client';
import { GaugeChart, DonutChart, BarChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { playClickPulse } from '../../lib/tactical-sfx';

interface ComplianceGate {
  id: string;
  name: string;
  category: string;
  status: 'BLOCKED_ALPHA' | 'COMPLIANT' | 'IN_REVIEW' | 'NOT_STARTED';
  description: string;
  evidenceRef: string;
  isHardRequirementForProd: boolean;
}

type AuditModuleKey =
  | 'FINANCE'
  | 'ACCOUNTS'
  | 'OPERATORS'
  | 'MODERATION'
  | 'FRAMES'
  | 'COMPLIANCE'
  | 'SYSTEM';

interface GlobalAuditLogEntry {
  id: string;
  occurredAt: string;
  actorId: string;
  actorName: string;
  module: AuditModuleKey;
  action: string;
  resourceType: string;
  resourceId: string;
  correlationId: string;
  metadata: Record<string, unknown>;
}

const AUDIT_MODULE_META: Record<AuditModuleKey, { label: string; color: string }> = {
  FINANCE: { label: 'Tài chính', color: '#f6c453' },
  ACCOUNTS: { label: 'Tài khoản & HR', color: '#fb7185' },
  OPERATORS: { label: 'Trọng tài', color: '#34d399' },
  MODERATION: { label: 'Tranh chấp', color: '#f97316' },
  FRAMES: { label: 'Khung Vinh Danh', color: '#c084fc' },
  COMPLIANCE: { label: 'Pháp chế', color: '#38bdf8' },
  SYSTEM: { label: 'Hệ thống', color: '#94a3b8' },
};

const SEEDED_GLOBAL_AUDIT_LOGS: GlobalAuditLogEntry[] = [
  {
    id: 'AUD-2026-9901',
    occurredAt: '2026-12-03T09:12:04Z',
    actorId: 'ADM-MASTER-01',
    actorName: 'SuperAdmin_TVP',
    module: 'FINANCE',
    action: 'DEPOSIT_DECISION_APPROVED_CREDITED',
    resourceType: 'DEPOSIT_REQUEST',
    resourceId: 'DEP-2026-8790',
    correlationId: 'corr-dep-8790-9a2b',
    metadata: {
      depositId: 'DEP-2026-8790',
      userId: 'USR-2026-3108',
      amountVnd: 300000,
      amountV: 300,
      bankRefCode: 'FT263378001199',
      debitAccount: 'SYS_DEPOSIT_CLEARING_BANK',
      creditAccount: 'USER_WALLET (USR-2026-3108)',
      slaWindowHours: 24,
    },
  },
  {
    id: 'AUD-2026-9898',
    occurredAt: '2026-12-03T08:45:19Z',
    actorId: 'ADM-MASTER-01',
    actorName: 'SuperAdmin_TVP',
    module: 'ACCOUNTS',
    action: 'STAFF_ADMIN_PROVISIONED',
    resourceType: 'IDENTITY',
    resourceId: 'STF-FIN-014',
    correlationId: 'corr-hr-staff-441f',
    metadata: {
      staffRole: 'FINANCE_AUDITOR',
      capabilities: ['FINANCE'],
      grantedFrameCode: 'TVP_SOVEREIGN_SEAL',
      mfaEnforced: true,
    },
  },
  {
    id: 'AUD-2026-9892',
    occurredAt: '2026-12-02T21:18:33Z',
    actorId: 'ADM-OPS-02',
    actorName: 'LeadOps_Khang',
    module: 'OPERATORS',
    action: 'OPERATOR_APPLICATION_APPROVED',
    resourceType: 'OPERATOR_ONBOARDING',
    resourceId: 'APP-OP-2026-004',
    correlationId: 'corr-op-app-772c',
    metadata: {
      applicantId: 'USR-2026-7312',
      grantedFrame: 'TVP_ARBITER_INITIATE',
      probationMode: true,
      bankMatchVerified: true,
    },
  },
  {
    id: 'AUD-2026-9887',
    occurredAt: '2026-12-02T19:05:11Z',
    actorId: 'ADM-FIN-03',
    actorName: 'Auditor_Linh',
    module: 'FINANCE',
    action: 'WITHDRAWAL_DECISION_APPROVED_PAID',
    resourceType: 'WITHDRAWAL_REQUEST',
    resourceId: 'WD-V9850',
    correlationId: 'corr-wd-9850-1e4a',
    metadata: {
      withdrawalId: 'WD-V9850',
      amountV: 500,
      ledgerComputedBalanceV: 1280,
      claimedWalletBalanceV: 1280,
      deltaV: 0,
    },
  },
  {
    id: 'AUD-2026-9881',
    occurredAt: '2026-12-02T16:40:00Z',
    actorId: 'ADM-MOD-05',
    actorName: 'ModLead_Trang',
    module: 'MODERATION',
    action: 'DISPUTE_SANCTION_APPLIED',
    resourceType: 'DISPUTE_CASE',
    resourceId: 'DSP-LQ-441',
    correlationId: 'corr-dsp-441-9c01',
    metadata: {
      sanctionType: 'NO_SHOW_PENALTY_OBLIGATION',
      penaltyV: 120,
      userId: 'USR-7821',
      walletNegativePrevented: true,
    },
  },
  {
    id: 'AUD-2026-9876',
    occurredAt: '2026-12-02T14:22:45Z',
    actorId: 'ADM-MASTER-01',
    actorName: 'SuperAdmin_TVP',
    module: 'FRAMES',
    action: 'AVATAR_FRAME_GRANTED',
    resourceType: 'AVATAR_FRAME',
    resourceId: 'TVP_ARBITER_GRANDMASTER',
    correlationId: 'corr-frm-gm-092a',
    metadata: {
      targetUserId: 'OP-8801',
      frameCode: 'TVP_ARBITER_GRANDMASTER',
      rarityCap: 30,
      reason: 'Đạt 200+ ca trực, SLA 99.6% & 0 khiếu nại bị đảo ngược',
    },
  },
  {
    id: 'AUD-2026-9870',
    occurredAt: '2026-12-01T10:08:15Z',
    actorId: 'ADM-MASTER-01',
    actorName: 'SuperAdmin_TVP',
    module: 'COMPLIANCE',
    action: 'COMPLIANCE_TAX_ASSESSED',
    resourceType: 'COMPLIANCE_TAX',
    resourceId: 'TAX-2026-001',
    correlationId: 'corr-tax-001-8b11',
    metadata: {
      grossVnd: 18000000,
      taxableVnd: 8000000,
      pitWithholdingVnd: 800000,
      netVnd: 17200000,
    },
  },
];

const PRODUCTION_LAUNCH_GATES: ComplianceGate[] = [
  {
    id: 'GATE-01',
    name: 'Thẩm Định Pháp Lý Thi Đấu Kỹ Năng (Skill-Based Competition)',
    category: 'Pháp Lý & Bản Quyền',
    status: 'IN_REVIEW',
    description: 'Xác nhận giải đấu dựa trên kỹ năng tuyển thủ, hoàn toàn không mang yếu tố may rủi hay cá cược thể thao.',
    evidenceRef: 'DOC-LEGAL-2026-OPINION-V2.pdf',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-02',
    name: 'Phân Bậc Độ Tuổi 3 Cấp (Age Verification & Youth Protection)',
    category: 'Bảo Vệ Người Dùng',
    status: 'IN_REVIEW',
    description: 'Tự động tính tuổi từ ngày sinh eKYC: Dưới 15 tuổi (Chế độ Danh dự miễn phí), 15–17 tuổi (Căn cước & TK ngân hàng riêng kèm hạn mức), Từ 18 tuổi trở lên (Toàn quyền & đủ điều kiện Trọng tài).',
    evidenceRef: 'POLICY-EKYC-VN-2026.pdf',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-03',
    name: 'Ranh Giới Tiền Thật & Cổng Thanh Toán (Payment Boundary)',
    category: 'Tài Chính & Ngân Hàng',
    status: 'BLOCKED_ALPHA',
    description: 'Khóa cứng (Hard-disabled) nạp/rút tiền thật trong Alpha Sandbox. Chỉ sử dụng Điểm Thử Nghiệm V.',
    evidenceRef: 'ENFORCED_IN_SERVER_CONFIG',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-04',
    name: 'Khấu Trừ Thuế TNCN & Chứng Từ Chi Trả (Tax Withholding)',
    category: 'Thuế & Kế Toán',
    status: 'NOT_STARTED',
    description: 'Tự động tính thuế TNCN (PIT 10%) cho các khoản thưởng vượt 10,000,000 VNĐ theo quy định pháp luật Việt Nam.',
    evidenceRef: 'TAX-SCHEMA-CIRCULAR-111.pdf',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-05',
    name: 'Bảo Vệ Dữ Liệu Cá Nhân (Privacy & PDPD Compliance)',
    category: 'An Toàn Thông Tin',
    status: 'COMPLIANT',
    description: 'Tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân (Consent, mã hóa dữ liệu CCCD tại nghỉ và truyền tải).',
    evidenceRef: 'AUDIT-SEC-ND13-PASS.pdf',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-06',
    name: 'Chính Sách Sở Hữu Trí Tuệ NPH (Publisher IP License)',
    category: 'Cộng Đồng Game',
    status: 'COMPLIANT',
    description: 'Tuân thủ điều khoản Community Tournament Guidelines của Garena và Tencent (không thương mại hóa trái phép).',
    evidenceRef: 'GARENA-COMMUNITY-LICENSE-2026.pdf',
    isHardRequirementForProd: true,
  },
  {
    id: 'GATE-07',
    name: 'Hàng Rào Chống Đánh Bạc Cơ Học (No-Betting Safeguard)',
    category: 'Liêm Chính Thể Thao',
    status: 'COMPLIANT',
    description: 'Không hỗ trợ chuyển nhượng P2P ngoài sàn, không có tỷ lệ cược (odds), không có cơ chế betting.',
    evidenceRef: 'ANTI-WAGERING-ARCH-SPEC-V2.pdf',
    isHardRequirementForProd: true,
  },
];

export function ComplianceConsole() {
  const [activeTab, setActiveTab] = useState<'gates' | 'controls' | 'minor_protection' | 'tax_publishers' | 'restrictions' | 'audit_logs'>('gates');
  const [gates, setGates] = useState<ComplianceGate[]>(PRODUCTION_LAUNCH_GATES);
  const [auditLogs, setAuditLogs] = useState<GlobalAuditLogEntry[]>(SEEDED_GLOBAL_AUDIT_LOGS);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState<'ALL' | AuditModuleKey>('ALL');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditLiveSource, setAuditLiveSource] = useState(false);
  const [taxSearch, setTaxSearch] = useState('');
  const [restrictionSearch, setRestrictionSearch] = useState('');
  const [taxGrossVnd, setTaxGrossVnd] = useState('15000000');
  const [taxRecipientName, setTaxRecipientName] = useState('KhaBanh_VN (Top 1 Season 1)');
  const [taxAssessments, setTaxAssessments] = useState<
    Array<{ id: string; recipient: string; grossVnd: number; taxableVnd: number; pitWithholdingVnd: number; netVnd: number; status: string }>
  >([
    {
      id: 'TAX-2026-001',
      recipient: 'KhaBanh_VN • Giải Thưởng Top 1 Mùa 1',
      grossVnd: 18000000,
      taxableVnd: 8000000,
      pitWithholdingVnd: 800000,
      netVnd: 17200000,
      status: 'ASSESSED_SANDBOX',
    },
    {
      id: 'TAX-2026-002',
      recipient: 'DragonSlayer_99 • Giải Thưởng Cup 4000V',
      grossVnd: 6500000,
      taxableVnd: 0,
      pitWithholdingVnd: 0,
      netVnd: 6500000,
      status: 'EXEMPT_UNDER_10M',
    },
  ]);
  const [publishers, setPublishers] = useState<
    Array<{ code: string; publisher: string; game: string; maxPrizeCapVnd: string; status: 'APPROVED' | 'PENDING_DOC'; docRef: string }>
  >([
    { code: 'PUB-GARENA-AOV', publisher: 'Garena Vietnam', game: 'Liên Quân Mobile', maxPrizeCapVnd: '50,000,000 VNĐ / giải cộng đồng', status: 'APPROVED', docRef: 'GARENA-COMMUNITY-2026.pdf' },
    { code: 'PUB-GARENA-FF', publisher: 'Garena Vietnam', game: 'Free Fire', maxPrizeCapVnd: '50,000,000 VNĐ / giải cộng đồng', status: 'APPROVED', docRef: 'GARENA-FF-GUIDELINE-2026.pdf' },
    { code: 'PUB-VNG-WR', publisher: 'VNG / Riot Games', game: 'LMHT: Tốc Chiến', maxPrizeCapVnd: '100,000,000 VNĐ / mùa', status: 'PENDING_DOC', docRef: 'RIOT-COMMUNITY-PENDING.pdf' },
  ]);
  const [restrictedAccounts] = useState<
    Array<{ userId: string; username: string; obligationId: string; debtV: number; sourceTournament: string; walletAvailableV: number; status: 'RESTRICTED_PAID_ENTRY' | 'CLEARED' }>
  >([
    { userId: 'USR-7821', username: 'DragonSlayer_99', obligationId: 'OBL-NS-091', debtV: 120, sourceTournament: 'Liên Quân Cup #104 (No-Show)', walletAvailableV: 0, status: 'RESTRICTED_PAID_ENTRY' },
    { userId: 'USR-8034', username: 'NightHawk_FF', obligationId: 'OBL-NS-094', debtV: 50, sourceTournament: 'Free Fire Squad #048 (No-Show)', walletAvailableV: 30, status: 'RESTRICTED_PAID_ENTRY' },
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLiveConnected, setIsLiveConnected] = useState<boolean>(false);

  // System Controls State
  const [isMatchmakingPaused, setIsMatchmakingPaused] = useState(false);
  const [isPayoutFrozen, setIsPayoutFrozen] = useState(false);
  const [isSandboxStrict, setIsSandboxStrict] = useState(true);
  const [killSwitchReason, setKillSwitchReason] = useState('');
  const [notification, setNotification] = useState<string | null>(null);

  // Sync deep-link ?sub=audit_logs|gates|controls|... and ?focus=<id> from URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncDeepLinkFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get('sub');
      const focus = params.get('focus')?.trim() || '';
      if (
        sub === 'gates' ||
        sub === 'controls' ||
        sub === 'minor_protection' ||
        sub === 'tax_publishers' ||
        sub === 'restrictions' ||
        sub === 'audit_logs'
      ) {
        setActiveTab(sub);
      }
      if (focus) {
        if (sub === 'audit_logs') setAuditSearch(focus);
        else if (sub === 'restrictions') setRestrictionSearch(focus);
        else if (sub === 'tax_publishers') setTaxSearch(focus);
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

  const loadGlobalAuditLogs = async (silent = false) => {
    setAuditLoading(true);
    try {
      const res = await adminFetchJson<{
        data?: { items?: GlobalAuditLogEntry[] };
      }>('/admin/audit-logs?limit=150');
      if (res.ok && Array.isArray(res.data?.data?.items) && res.data.data.items.length > 0) {
        setAuditLogs(res.data.data.items);
        setAuditLiveSource(true);
        if (!silent) {
          setNotification(`✓ [LIVE API] Đã tải ${res.data.data.items.length} bản ghi Nhật ký kiểm toán từ PostgreSQL (audit.audit_log).`);
          setTimeout(() => setNotification(null), 4000);
        }
      } else {
        setAuditLiveSource(false);
      }
    } catch {
      setAuditLiveSource(false);
    } finally {
      setAuditLoading(false);
    }
  };

  const filteredAuditLogs = auditLogs.filter((entry) => {
    if (auditModuleFilter !== 'ALL' && entry.module !== auditModuleFilter) {
      return false;
    }
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      entry.id,
      entry.action,
      entry.actorName,
      entry.actorId,
      entry.resourceType,
      entry.resourceId,
      entry.correlationId,
      JSON.stringify(entry.metadata),
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const filteredTaxAssessments = taxAssessments.filter((t) => {
    const q = taxSearch.trim().toLowerCase();
    return !q || t.id.toLowerCase().includes(q) || t.recipient.toLowerCase().includes(q);
  });

  const filteredRestrictedAccounts = restrictedAccounts.filter((r) => {
    const q = restrictionSearch.trim().toLowerCase();
    return (
      !q ||
      r.obligationId.toLowerCase().includes(q) ||
      r.username.toLowerCase().includes(q) ||
      r.userId.toLowerCase().includes(q) ||
      r.sourceTournament.toLowerCase().includes(q)
    );
  });

  const auditPager = useTablePagination(filteredAuditLogs, 20);
  const taxPager = useTablePagination(filteredTaxAssessments, 10);
  const restrictionsPager = useTablePagination(filteredRestrictedAccounts, 10);

  const handleExportAuditLogs = (format: 'csv' | 'json') => {
    playClickPulse();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    let content = '';
    let mime = 'application/json;charset=utf-8';
    let ext = 'json';

    if (format === 'json') {
      content = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          totalRecords: filteredAuditLogs.length,
          moduleFilter: auditModuleFilter,
          records: filteredAuditLogs,
        },
        null,
        2,
      );
    } else {
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['id', 'occurredAt', 'module', 'action', 'actorName', 'actorId', 'resourceType', 'resourceId', 'correlationId', 'metadataJson'].join(',');
      const lines = filteredAuditLogs.map((r) =>
        [
          esc(r.id),
          esc(r.occurredAt),
          esc(r.module),
          esc(r.action),
          esc(r.actorName),
          esc(r.actorId),
          esc(r.resourceType),
          esc(r.resourceId),
          esc(r.correlationId),
          esc(JSON.stringify(r.metadata)),
        ].join(','),
      );
      content = `\uFEFF${header}\n${lines.join('\n')}`;
      mime = 'text/csv;charset=utf-8';
      ext = 'csv';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tvp-audit-logs-${stamp}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setNotification(`⬇ Đã xuất ${filteredAuditLogs.length} dòng nhật ký kiểm toán định dạng ${format.toUpperCase()}.`);
    setTimeout(() => setNotification(null), 4000);
  };

  // Nạp các cổng tuân thủ pháp lý từ máy chủ Backend & PostgreSQL thật khi API đang chạy
  useEffect(() => {
    async function loadComplianceData() {
      try {
        setIsLoading(true);
        const [res, dbSyncRes] = await Promise.allSettled([
          adminApi.GET('/admin/compliance/gates'),
          fetchAdminDbSync('compliance'),
        ]);
        void loadGlobalAuditLogs(true);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          Array.isArray(dbSyncRes.value.data?.compliance?.gates) &&
          dbSyncRes.value.data.compliance.gates.length > 0
        ) {
          const dbGates = dbSyncRes.value.data.compliance.gates;
          const mappedDb: ComplianceGate[] = dbGates.map((item: any, idx: number) => ({
            id: item.gateKey || `GATE-0${idx + 1}`,
            name: item.displayName || `Cổng kiểm soát ${item.gateKey}`,
            category:
              item.gateKey?.includes('REAL_MONEY') || item.gateKey?.includes('PAYMENT')
                ? 'Tài Chính & Tiền Thật'
                : 'Pháp Lý & An Toàn',
            status: item.isEnabled
              ? 'COMPLIANT'
              : item.gateKey?.includes('REAL_MONEY')
                ? 'BLOCKED_ALPHA'
                : 'IN_REVIEW',
            description: `Chốt chặn kiểm soát tại bảng compliance.capability_gate (Policy ${item.policyVersion || 'v1'}).`,
            evidenceRef: item.evidenceReference || 'AUDIT-SPEC-RECORD.pdf',
            isHardRequirementForProd: item.isRequiredForLaunch !== false,
          }));
          setGates(mappedDb);
          setIsLiveConnected(true);
        }

        if (
          res.status === 'fulfilled' &&
          res.value.data?.success &&
          Array.isArray(res.value.data.data) &&
          res.value.data.data.length > 0
        ) {
          const mapped: ComplianceGate[] = res.value.data.data.map((item: any, idx: number) => ({
            id: item.gate_key || `GATE-0${idx + 1}`,
            name: item.display_name || item.name || `Cổng kiểm soát ${item.gate_key}`,
            category: item.category || 'Pháp Lý & An Toàn',
            status: item.is_enabled ? 'COMPLIANT' : item.status || 'IN_REVIEW',
            description: item.description || 'Chốt chặn kiểm soát an toàn hệ thống.',
            evidenceRef: item.evidence_reference || item.evidence_ref || 'AUDIT-SPEC-RECORD.pdf',
            isHardRequirementForProd: item.is_required_for_launch !== false,
          }));
          setGates(mapped);
          setIsLiveConnected(true);
          setNotification('Đã đồng bộ trạng thái Cổng Tuân Thủ Pháp Chế từ hệ thống kiểm toán.');
          setTimeout(() => setNotification(null), 5000);
        }
      } catch (err) {
        // Fallback demo an toàn khi offline
        setIsLiveConnected(false);
      } finally {
        setIsLoading(false);
      }
    }
    loadComplianceData();
    return subscribeAdminSession(() => {
      loadComplianceData();
    });
  }, []);

  const handleToggleMatchmaking = async () => {
    const next = !isMatchmakingPaused;
    setIsMatchmakingPaused(next);
    const res = await adminFetchJson('/admin/compliance/gates', {
      method: 'POST',
      body: {
        gate_key: 'EMERGENCY_MATCHMAKING_PAUSE',
        is_enabled: next,
        reason: next ? 'Admin activated emergency matchmaking kill-switch' : 'Admin restored matchmaking',
      },
    });
    setNotification(
      next
        ? `⚠️ ${res.ok ? '[LIVE API] ' : ''}ĐÃ KÍCH HOẠT KILL-SWITCH: Tạm dừng toàn bộ hệ thống ghép đội & phòng đấu giải (Matchmaking Paused)!`
        : `✓ ${res.ok ? '[LIVE API] ' : ''}Đã khôi phục hoạt động ghép đội bình thường!`
    );
    setTimeout(() => setNotification(null), 5000);
  };

  const handleTogglePayoutFreeze = async () => {
    const next = !isPayoutFrozen;
    setIsPayoutFrozen(next);
    const res = await adminFetchJson('/admin/compliance/gates', {
      method: 'POST',
      body: {
        gate_key: 'EMERGENCY_PAYOUT_FREEZE',
        is_enabled: next,
        reason: next ? 'Admin activated global payout freeze kill-switch' : 'Admin lifted global payout freeze',
      },
    });
    setNotification(
      next
        ? `🚨 ${res.ok ? '[LIVE API] ' : ''}ĐÃ ĐÓNG BĂNG TOÀN BỘ GIẢI NGÂN (Payout Execution Frozen) trên toàn server!`
        : `✓ ${res.ok ? '[LIVE API] ' : ''}Đã mở khóa luồng chi trả giải thưởng bình thường.`
    );
    setTimeout(() => setNotification(null), 5000);
  };

  return (
    <div className="compliance-console">
      {/* Toast Notification */}
      {notification && (
        <div className="toast-notification warning">
          <span>{notification}</span>
        </div>
      )}

      {/* Asymmetric 3-Chart Bento Matrix (Static Overview above Sub-tab Navigation) */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <BarChart
          title="Tần Suất Kiểm Toán & Truy Vết Bảo Mật"
          subtitle="Số lượt ghi nhận chứng từ kiểm toán theo danh mục pháp lý"
          badge="KIỂM TOÁN"
          bentoSpan="span-5"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Xác Thực CCCD / eKYC Độ Tuổi', value: 420, formattedValue: '420 events', subLabel: 'Gate 02', color: '#ff2a4b' },
            { label: 'Bảo Vệ Dữ Liệu PDPD (NĐ 13)', value: 285, formattedValue: '285 events', subLabel: 'Gate 05', color: '#10b981' },
            { label: 'Khóa Ranh Giới Tiền Mặt Sandbox', value: 310, formattedValue: '310 events', subLabel: 'Gate 03', color: '#f59e0b' },
            { label: 'Kiểm Soát Liêm Chính (Không Cược)', value: 195, formattedValue: '195 events', subLabel: 'Gate 07', color: '#e2e8f0' },
            { label: 'Bản Quyền NPH Game', value: 140, formattedValue: '140 events', subLabel: 'Gate 06', color: '#ffd700' },
          ]}
        />
        <DonutChart
          title="Trạng Thái 7 Cổng Kiểm Soát Pháp Lý"
          subtitle="Phân bổ trạng thái phê duyệt các điều kiện pháp luật Việt Nam"
          badge="7 CỔNG CỐT LÕI"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          centerValue="7 Cổng"
          centerLabel="TỔNG SỐ CỔNG"
          slices={[
            { label: 'Đã Tuân Thủ (Compliant)', value: 43, formattedValue: '3 cổng (43%)', color: '#10b981' },
            { label: 'Đang Thẩm Định (In-Review)', value: 29, formattedValue: '2 cổng (29%)', color: '#f59e0b' },
            { label: 'Khóa Cứng Alpha (Sandbox)', value: 14, formattedValue: '1 cổng (14%)', color: '#ff4d4f' },
            { label: 'Chưa Khởi Động', value: 14, formattedValue: '1 cổng (14%)', color: '#64748b' },
          ]}
        />
        <GaugeChart
          title="Sẵn Sàng Pháp Chế"
          subtitle="Mức độ sẵn sàng vượt qua 7 Cổng Kiểm Soát Pháp Lý Production"
          value={71.4}
          statusLabel="5/7 CỔNG SẴN SÀNG"
          badge="PHÁP CHẾ"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          color="#f59e0b"
          subtext="5/7 Cổng đạt hoặc đang thẩm định."
        />
      </div>

      {/* Sub Navigation positioned right above the switching content */}
      <div className="sub-tab-bar" style={{ marginBottom: '12px' }}>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'gates' ? 'active' : ''}`}
          onClick={() => setActiveTab('gates')}
        >
          <span className="tab-icon">🔒</span>
          <span>7 Cổng Pháp Chế Ra Mắt</span>
          <span className="badge-pill sandbox">ALPHA HARD-LOCKED</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'controls' ? 'active' : ''}`}
          onClick={() => setActiveTab('controls')}
        >
          <span className="tab-icon">⚡</span>
          <span>Điều Khiển Khẩn Cấp & Kill-Switch</span>
          { (isMatchmakingPaused || isPayoutFrozen) && (
            <span className="badge-pill count-danger">KILL-SWITCH ACTIVE</span>
          )}
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'minor_protection' ? 'active' : ''}`}
          onClick={() => setActiveTab('minor_protection')}
        >
          <span className="tab-icon">👶</span>
          <span>Bảo Vệ Người Chưa Thành Niên</span>
          <span className="badge-pill count-primary">POLICY ENFORCED</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'tax_publishers' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveTab('tax_publishers');
          }}
        >
          <span className="tab-icon">🧾</span>
          <span>Thuế TNCN (PIT 10%) & Hồ Sơ NPH</span>
          <span className="badge-pill count-warning">{taxAssessments.length}</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'restrictions' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveTab('restrictions');
          }}
        >
          <span className="tab-icon">⛓️</span>
          <span>Hạn Chế Tham Gia & Nợ Phạt</span>
          <span className="badge-pill count-danger">{restrictedAccounts.length}</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'audit_logs' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveTab('audit_logs');
          }}
        >
          <span className="tab-icon">📜</span>
          <span>Kiểm Toán Toàn Hệ Thống</span>
          <span className="badge-pill count-primary">{auditLogs.length}</span>
        </button>
      </div>

      {/* COMPLIANCE GATES TAB (ADM-019) */}
      {activeTab === 'gates' && (
        <div className="gates-layout">
          {/* Compact Policy Bar with (?) HelpPopover */}
          <div className="bento-command-bar" style={{ marginBottom: '16px' }}>
            <div className="bento-command-left">
              <span className="bento-eyebrow-dot" />
              <h2 className="bento-command-title">🛡️ 7 Cổng Pháp Chế Tiên Quyết Trước Khi Lên Production</h2>
              <span className="bento-count-chip">ALPHA SANDBOX • TIỀN THẬT KHÓA CỨNG</span>
              <HelpPopover
                title="Ranh Giới Pháp Chế Alpha Sandbox"
                summary="Hệ thống chỉ cho phép bật tiền thật khi TOÀN BỘ 7 CỔNG được phê chuẩn. Trong Alpha Sandbox, mọi tính năng nạp/rút tiền thật bị khóa cứng ở cấp hạ tầng server."
              />
            </div>
          </div>

          {/* 7 Gates Cards Grid */}
          <div className="gates-grid">
            {gates.map((gate) => (
              <div key={gate.id} className={`gate-card ${gate.status.toLowerCase()}`}>
                <div className="gate-card-top">
                  <span className="gate-id font-mono">{gate.id}</span>
                  <span className={`gate-status-pill ${gate.status.toLowerCase()}`}>
                    {gate.status === 'BLOCKED_ALPHA' && '🔒 KHÓA TRONG ALPHA'}
                    {gate.status === 'COMPLIANT' && '✓ ĐẠT CHUẨN'}
                    {gate.status === 'IN_REVIEW' && '⏳ ĐANG THẨM ĐỊNH'}
                    {gate.status === 'NOT_STARTED' && '○ CHƯA BẮT ĐẦU'}
                  </span>
                </div>

                <h4 className="gate-title">{gate.name}</h4>
                <span className="gate-cat">{gate.category}</span>
                <p className="gate-desc">{gate.description}</p>

                <div className="gate-footer">
                  <div className="evidence-link font-mono">
                    <span>Hồ sơ kiểm toán: <code>{gate.evidenceRef}</code></span>
                  </div>
                  <span className="mandatory-tag">Hard-Gate</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SYSTEM CONTROLS & KILL-SWITCHES TAB */}
      {activeTab === 'controls' && (
        <div className="controls-layout">
          <div className="panel-header">
            <div>
              <h3>Bảng Điều Khiển Khẩn Cấp & Công Tắc Ngắt</h3>
              <span className="panel-sub">Dành riêng cho Super Admin — Bắt buộc nhập lý do vào Audit Log</span>
            </div>
          </div>

          <div className="controls-grid">
            {/* Kill Switch 1: Matchmaking Pause */}
            <div className={`control-card ${isMatchmakingPaused ? 'active-alert' : ''}`}>
              <div className="card-top">
                <span className="ctrl-icon">⚔️</span>
                <span className="ctrl-title">Công Tắc Ngắt Ghép Đội Toàn Hệ Thống (Matchmaking Kill-Switch)</span>
              </div>
              <p className="ctrl-desc">
                Lập tức tạm dừng việc mở phòng, gom đội và bắt đầu trận mới trên toàn bộ hệ thống. Sử dụng khi phát hiện lỗi game nghiêm trọng hoặc tấn công DDoS.
              </p>
              <div className="ctrl-status font-mono">
                Trạng thái: <strong>{isMatchmakingPaused ? 'ĐANG TẠM DỪNG (PAUSED)' : 'HOẠT ĐỘNG BÌNH THƯỜNG'}</strong>
              </div>
              <div className="ctrl-action">
                <button
                  type="button"
                  className={isMatchmakingPaused ? 'btn-resume' : 'btn-kill-switch'}
                  onClick={handleToggleMatchmaking}
                >
                  {isMatchmakingPaused ? 'Khôi Phục Ghép Đội' : 'Kích Hoạt Tạm Dừng Ghép Đội'}
                </button>
              </div>
            </div>

            {/* Kill Switch 2: Payout Freeze */}
            <div className={`control-card ${isPayoutFrozen ? 'active-alert' : ''}`}>
              <div className="card-top">
                <span className="ctrl-icon">❄️</span>
                <span className="ctrl-title">Đóng Băng Chi Trả Giải Thưởng (Payout Execution Freeze)</span>
              </div>
              <p className="ctrl-desc">
                Khóa toàn bộ tiến trình giải ngân tự động từ ví ký quỹ sang ví người dùng. Sử dụng khi phát hiện lệch sổ cái kế toán hoặc nghi vấn gian lận kết quả hàng loạt.
              </p>
              <div className="ctrl-status font-mono">
                Trạng thái: <strong>{isPayoutFrozen ? 'ĐÃ ĐÓNG BĂNG (FROZEN)' : 'HOẠT ĐỘNG BÌNH THƯỜNG'}</strong>
              </div>
              <div className="ctrl-action">
                <button
                  type="button"
                  className={isPayoutFrozen ? 'btn-resume' : 'btn-kill-switch'}
                  onClick={handleTogglePayoutFreeze}
                >
                  {isPayoutFrozen ? 'Mở Khóa Luồng Chi Trả' : 'Đóng Băng Toàn Bộ Chi Trả'}
                </button>
              </div>
            </div>

            {/* Sandbox Boundary Control */}
            <div className="control-card locked">
              <div className="card-top">
                <span className="ctrl-icon">🧪</span>
                <span className="ctrl-title">Chế Độ Alpha Sandbox (Fake V Points Boundary)</span>
              </div>
              <p className="ctrl-desc">
                Cấu hình ép buộc toàn bộ giao dịch dùng Điểm Thử Nghiệm V. Không thể mở khóa tiền thật trên Web Console (chỉ kích hoạt qua môi trường Production khi đủ 7 Cổng Pháp Chế).
              </p>
              <div className="ctrl-status font-mono">
                Trạng thái: <strong className="text-success">BẬT CỐ ĐỊNH (ENFORCED)</strong>
              </div>
              <div className="ctrl-action">
                <button type="button" className="btn-disabled" disabled>
                  Khóa Cứng Cấp Máy Chủ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AGE TIER & YOUTH PROTECTION POLICY TAB */}
      {activeTab === 'minor_protection' && (
        <div className="minor-protection-panel" style={{ marginTop: '14px' }}>
          <div className="bento-command-bar" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '15px' }}>🛡️</span>
              <h3 className="bento-command-title">Chính Sách Phân Bậc Độ Tuổi 3 Cấp (Tính Từ Ngày Sinh eKYC)</h3>
              <HelpPopover
                title="Quy Định Phân Bậc Độ Tuổi Theo Thực Tế Việt Nam"
                summary="Hệ thống tự động tính chính xác số tuổi thật của người dùng từ ngày tháng năm sinh đã xác minh eKYC: Dưới 15 tuổi áp dụng Chế độ Danh dự miễn phí; 15–17 tuổi mở quyền dùng Ví V & tài khoản ngân hàng riêng kèm hạn mức; Từ 18 tuổi mở toàn quyền và đủ điều kiện đăng ký Trọng tài."
              />
            </div>
            <span className="status-badge status-settled">3 BẬC: DƯỚI 15 • 15–17 • TỪ 18 TUỔI</span>
          </div>

          <div className="admin-split-2col" style={{ marginTop: '16px' }}>
            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--stroke-subtle)' }}>
              <h4 style={{ color: 'var(--text-primary)', marginBottom: '8px', fontSize: '13px' }}>Căn Cứ Pháp Lý & Thực Tiễn Việt Nam</h4>
              <ul style={{ fontSize: '12px', color: 'var(--text-secondary)', paddingLeft: '18px', margin: 0, lineHeight: '1.6' }}>
                <li><strong>Quy định Ngân hàng Nhà nước:</strong> Công dân từ đủ 15 tuổi được phép mở tài khoản ngân hàng thanh toán đứng tên riêng và đã có thẻ Căn cước định danh.</li>
                <li><strong>Nghị định 147/2024/NĐ-CP & Bộ luật Dân sự:</strong> Áp dụng hạn mức bảo vệ đối với nhóm 15–17 tuổi và Chế độ Danh dự miễn phí cho người dưới 15 tuổi.</li>
                <li><strong>Trọng tài / Operator:</strong> Yêu cầu đủ 18 tuổi trở lên và xác minh eKYC đầy đủ để ký kết nghĩa vụ ca trực và nhận hoa hồng 5%.</li>
              </ul>
            </div>

            <div style={{ background: 'var(--bg-surface)', padding: '16px', borderRadius: '12px', border: '1px solid var(--stroke-subtle)' }}>
              <h4 style={{ color: 'var(--text-primary)', marginBottom: '8px', fontSize: '13px' }}>Hàng Rào Kỹ Thuật Theo Số Tuổi (Server Capability Gate)</h4>
              <ul style={{ fontSize: '12px', color: 'var(--text-secondary)', paddingLeft: '18px', margin: 0, lineHeight: '1.6' }}>
                <li><strong>Dưới 15 tuổi:</strong> Chỉ mở giải miễn phí / Danh dự (<code>can_participate_paid_tournaments = false</code>), vẫn nhận đầy đủ Khung VIP & Huy hiệu.</li>
                <li><strong>Từ 15 đến 17 tuổi:</strong> Mở quyền thi đấu giải thưởng & dùng tài khoản ngân hàng chính chủ kèm hạn mức giao dịch bảo vệ.</li>
                <li><strong>Từ 18 tuổi trở lên:</strong> Mở toàn quyền thi đấu không giới hạn hạn mức và mở cổng đăng ký làm Người phụ trách / Trọng tài.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAX ASSESSMENT (PIT 10% > 10M VND) & PUBLISHER COMPLIANCE TAB (CLUSTER 2C) */}
      {activeTab === 'tax_publishers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="panel-card" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                  🧾 Thẩm Định Thuế TNCN 10% (<code>POST /admin/compliance/tax-assessment</code> — Thông tư 111)
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                  Khấu trừ 10% phần giá trị giải thưởng vượt ngưỡng <strong>10,000,000 VNĐ</strong>/lần trúng thưởng. Công thức bảo toàn: <code>Net = Gross - Withholding</code>.
                </p>
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const gross = Math.max(0, Number.parseInt(taxGrossVnd, 10) || 0);
                const taxable = Math.max(0, gross - 10_000_000);
                const pit = Math.round(taxable * 0.1);
                const net = gross - pit;
                playClickPulse();
                const res = await adminFetchJson('/admin/compliance/tax-assessment', {
                  method: 'POST',
                  idempotencyKey: crypto.randomUUID(),
                  body: { recipient: taxRecipientName, grossAmountVnd: gross },
                });
                setTaxAssessments((prev) => [
                  {
                    id: `TAX-2026-${String(prev.length + 1).padStart(3, '0')}`,
                    recipient: taxRecipientName.trim() || 'Tuyển thủ trúng thưởng',
                    grossVnd: gross,
                    taxableVnd: taxable,
                    pitWithholdingVnd: pit,
                    netVnd: net,
                    status: pit > 0 ? 'ASSESSED_PIT_10PCT' : 'EXEMPT_UNDER_10M',
                  },
                  ...prev,
                ]);
                setNotification(
                  `🧾 ${res.ok ? '[LIVE API] ' : ''}Đã tính thẩm định thuế TNCN: Gross ${gross.toLocaleString()}đ → Thuế 10% = ${pit.toLocaleString()}đ → Thực nhận ${net.toLocaleString()}đ.`,
                );
                setTimeout(() => setNotification(null), 5000);
              }}
              style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 220px 200px', gap: '10px', marginBottom: '14px' }}
            >
              <input
                type="text"
                value={taxRecipientName}
                onChange={(e) => setTaxRecipientName(e.target.value)}
                placeholder="Người nhận thưởng & Mã giải..."
                className="expand-audit-input"
              />
              <input
                type="number"
                min={0}
                step={500000}
                value={taxGrossVnd}
                onChange={(e) => setTaxGrossVnd(e.target.value)}
                placeholder="Tổng thưởng (VNĐ)"
                className="expand-audit-input font-mono"
              />
              <button type="submit" className="btn-primary-sm">
                🧾 Tính & Lưu Thuế PIT
              </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
              <input
                type="text"
                value={taxSearch}
                onChange={(e) => setTaxSearch(e.target.value)}
                placeholder="Tìm mã chứng từ hoặc đối tượng nhận thưởng..."
                className="expand-audit-input"
                style={{ minWidth: '260px', flex: 'none', height: '34px' }}
              />
            </div>

            <div className="enterprise-table-scroll">
              <table className="enterprise-data-table">
                <thead>
                  <tr>
                    <th>MÃ CHỨNG TỪ</th>
                    <th>ĐỐI TƯỢNG NHẬN THƯỞNG</th>
                    <th>TỔNG THƯỞNG</th>
                    <th>CHỊU THUẾ (&gt;10TR)</th>
                    <th>KHẤU TRỪ 10%</th>
                    <th>THỰC NHẬN (NET)</th>
                    <th>TRẠNG THÁI</th>
                  </tr>
                </thead>
                <tbody>
                  {taxPager.paginatedItems.map((t) => (
                    <tr key={t.id}>
                      <td className="font-mono" style={{ color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap' }}>{t.id}</td>
                      <td style={{ color: '#f8fafc', fontWeight: 600, minWidth: '220px' }}>{t.recipient}</td>
                      <td className="font-mono" style={{ whiteSpace: 'nowrap' }}>{t.grossVnd.toLocaleString()} đ</td>
                      <td className="font-mono" style={{ color: '#f6c453', whiteSpace: 'nowrap' }}>{t.taxableVnd.toLocaleString()} đ</td>
                      <td className="font-mono" style={{ color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap' }}>{t.pitWithholdingVnd.toLocaleString()} đ</td>
                      <td className="font-mono" style={{ color: '#10b981', fontWeight: 700, whiteSpace: 'nowrap' }}>{t.netVnd.toLocaleString()} đ</td>
                      <td className="font-mono" style={{ fontSize: '11px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                        {t.pitWithholdingVnd > 0 ? 'Khấu trừ 10%' : 'Miễn thuế (<10tr)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePaginationBar
              totalItems={taxPager.totalItems}
              page={taxPager.page}
              pageSize={taxPager.pageSize}
              onPageChange={taxPager.setPage}
              onPageSizeChange={taxPager.setPageSize}
              itemLabel="chứng từ thuế"
              compact
            />
          </div>

          <div className="panel-card" style={{ padding: '18px' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: '#f8fafc' }}>
              🎮 Hồ Sơ Tuân Thủ Nhà Phát Hành (<code>POST /admin/compliance/publishers</code>)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '12px' }}>
              {publishers.map((p) => (
                <div key={p.code} className="expand-card" style={{ padding: '14px', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: '#f8fafc' }}>{p.game}</strong>
                    <span className="font-mono" style={{ fontSize: '10.5px', color: p.status === 'APPROVED' ? '#10b981' : '#f6c453', border: '1px solid currentColor', padding: '2px 8px', borderRadius: '999px' }}>
                      {p.status}
                    </span>
                  </div>
                  <div className="expand-kv"><span>Nhà phát hành</span><strong>{p.publisher}</strong></div>
                  <div className="expand-kv"><span>Trần giải thưởng cộng đồng</span><strong className="font-mono">{p.maxPrizeCapVnd}</strong></div>
                  <div className="expand-kv"><span>Hồ sơ bản quyền</span><code className="font-mono">{p.docRef}</code></div>
                  {p.status === 'PENDING_DOC' && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ marginTop: '6px' }}
                      onClick={async () => {
                        playClickPulse();
                        const res = await adminFetchJson('/admin/compliance/publishers', {
                          method: 'POST',
                          idempotencyKey: crypto.randomUUID(),
                          body: { code: p.code, publisher: p.publisher, game: p.game, status: 'APPROVED' },
                        });
                        setPublishers((prev) => prev.map((x) => (x.code === p.code ? { ...x, status: 'APPROVED' } : x)));
                        setNotification(`✓ ${res.ok ? '[LIVE API] ' : ''}Đã xác nhận hồ sơ tuân thủ NPH ${p.publisher} (${p.game})!`);
                        setTimeout(() => setNotification(null), 4000);
                      }}
                    >
                      ✓ Xác Nhận Hồ Sơ NPH
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PENALTY OBLIGATION PARTICIPATION RESTRICTIONS TAB (CLUSTER 2C — CCR-019) */}
      {activeTab === 'restrictions' && (
        <div className="panel-card" style={{ padding: '18px' }}>
          <div className="enterprise-list-toolbar" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                ⛓️ Tài Khoản Hạn Chế Tham Gia Do Nghĩa Vụ Phạt (<code>wallet.penalty_obligation</code>)
              </h3>
              <HelpPopover
                title="Quy Tắc Nghĩa Vụ Phạt (Spec v2.5 — CCR-019)"
                summary="Công nợ phạt No-Show KHÔNG làm âm Ví V và KHÔNG khóa đăng nhập tài khoản — chỉ chặn đăng ký giải có phí mới cho tới khi người chơi thanh toán xong hoặc được duyệt miễn giảm tại mục Ngoại lệ & Sửa kết quả."
              />
            </div>
            <input
              type="text"
              value={restrictionSearch}
              onChange={(e) => setRestrictionSearch(e.target.value)}
              placeholder="Tìm mã nghĩa vụ, tài khoản, giải đấu..."
              className="expand-audit-input"
              style={{ minWidth: '250px', flex: 'none', height: '34px' }}
            />
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>MÃ NGHĨA VỤ</th>
                  <th>TÀI KHOẢN</th>
                  <th>NGUỒN PHÁT SINH</th>
                  <th>DƯ NỢ PHẠT</th>
                  <th>VÍ KHẢ DỤNG</th>
                  <th>PHẠM VI HẠN CHẾ</th>
                </tr>
              </thead>
              <tbody>
                {restrictionsPager.paginatedItems.map((r) => (
                  <tr key={r.obligationId}>
                    <td className="font-mono" style={{ color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap' }}>{r.obligationId}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong style={{ color: '#f8fafc' }}>{r.username}</strong>{' '}
                      <span className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>({r.userId})</span>
                    </td>
                    <td style={{ color: '#cbd5e1', minWidth: '220px' }}>{r.sourceTournament}</td>
                    <td className="font-mono" style={{ color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap' }}>{r.debtV} V</td>
                    <td className="font-mono" style={{ color: '#10b981', whiteSpace: 'nowrap' }}>{r.walletAvailableV} V</td>
                    <td className="font-mono" style={{ fontSize: '11px', color: '#f6c453', whiteSpace: 'nowrap' }}>Chặn đăng ký giải có phí</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePaginationBar
            totalItems={restrictionsPager.totalItems}
            page={restrictionsPager.page}
            pageSize={restrictionsPager.pageSize}
            onPageChange={restrictionsPager.setPage}
            onPageSizeChange={restrictionsPager.setPageSize}
            itemLabel="tài khoản hạn chế"
          />
        </div>
      )}

      {/* GLOBAL AUDIT LOG EXPLORER TAB */}
      {activeTab === 'audit_logs' && (
        <div className="panel-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc', fontWeight: 700 }}>
                📜 Nhật Ký Kiểm Toán Bất Biến Toàn Hệ Thống (<code>audit.audit_log</code>)
              </h3>
              <span
                className="font-mono"
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: auditLiveSource ? '#34d399' : '#f6c453',
                  background: auditLiveSource ? 'rgba(16,185,129,0.14)' : 'rgba(246,196,83,0.12)',
                  border: `1px solid ${auditLiveSource ? 'rgba(16,185,129,0.4)' : 'rgba(246,196,83,0.35)'}`,
                  borderRadius: '999px',
                  padding: '2px 8px',
                }}
              >
                {auditLiveSource ? '● LIVE POSTGRESQL' : '○ SNAPSHOT DEMO'}
              </span>
              <HelpPopover
                title="Truy Vết Kiểm Toán Tập Trung (Append-Only Audit Trail)"
                summary="Ghi nhận bất biến mọi thao tác trọng yếu của Admin và hệ thống (duyệt nạp/rút V, tạo/thu hồi nhân sự, phê duyệt trọng tài, phạt vi phạm, cấp khung vinh danh, tính thuế TNCN). Bấm vào từng dòng để xem toàn bộ payload JSON & mã correlation_id, hoặc xuất CSV/JSON phục vụ đối soát kế toán."
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Tìm hành động, tài nguyên, actor, correlation..."
                className="expand-audit-input"
                style={{ minWidth: '240px', flex: 'none', height: '34px' }}
              />
              <select
                value={auditModuleFilter}
                onChange={(e) => setAuditModuleFilter(e.target.value as 'ALL' | AuditModuleKey)}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '165px' }}
              >
                <option value="ALL">Tất cả phân hệ ({auditLogs.length})</option>
                <option value="FINANCE">💳 Tài chính (Nạp/Rút)</option>
                <option value="ACCOUNTS">👥 Tài khoản & HR</option>
                <option value="OPERATORS">🛡️ Trọng tài</option>
                <option value="MODERATION">⚖️ Tranh chấp</option>
                <option value="FRAMES">👑 Khung Vinh Danh</option>
                <option value="COMPLIANCE">🔒 Pháp chế & Thuế</option>
                <option value="SYSTEM">⚙️ Hệ thống</option>
              </select>
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={auditLoading}
                onClick={() => void loadGlobalAuditLogs(false)}
                style={{ height: '34px' }}
              >
                {auditLoading ? '⏳ Đang tải...' : '🔄 Làm mới'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => handleExportAuditLogs('csv')}
                style={{ height: '34px', borderColor: 'rgba(16,185,129,0.45)', color: '#34d399' }}
              >
                ⬇ Xuất CSV
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => handleExportAuditLogs('json')}
                style={{ height: '34px', borderColor: 'rgba(246,196,83,0.45)', color: '#f6c453' }}
              >
                ⬇ Xuất JSON
              </button>
            </div>
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>THỜI GIAN</th>
                  <th>PHÂN HỆ</th>
                  <th>HÀNH ĐỘNG (ACTION)</th>
                  <th>NGƯỜI THỰC HIỆN</th>
                  <th>TÀI NGUYÊN</th>
                  <th style={{ textAlign: 'right' }}>CHI TIẾT</th>
                </tr>
              </thead>
              <tbody>
                {auditPager.paginatedItems.map((log) => {
                  const isExpanded = expandedAuditId === log.id;
                  const modMeta = AUDIT_MODULE_META[log.module] ?? AUDIT_MODULE_META.SYSTEM;
                  const formattedTime = Number.isNaN(Date.parse(log.occurredAt))
                    ? log.occurredAt
                    : new Date(log.occurredAt).toLocaleString('vi-VN');

                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        className={isExpanded ? 'is-selected' : undefined}
                        onClick={() => setExpandedAuditId(isExpanded ? null : log.id)}
                      >
                        <td className="font-mono" style={{ whiteSpace: 'nowrap', fontSize: '11.5px', color: '#cbd5e1' }}>
                          {formattedTime}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span
                            className="font-mono"
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 700,
                              color: modMeta.color,
                              border: `1px solid ${modMeta.color}55`,
                              background: `${modMeta.color}18`,
                              padding: '2px 8px',
                              borderRadius: '999px',
                            }}
                          >
                            {modMeta.label}
                          </span>
                        </td>
                        <td className="font-mono" style={{ color: '#f8fafc', fontWeight: 700, fontSize: '12px' }}>
                          {log.action}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <strong style={{ color: '#e2e8f0', fontSize: '12.5px' }}>{log.actorName}</strong>
                          <div className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                            {log.actorId}
                          </div>
                        </td>
                        <td className="font-mono" style={{ fontSize: '11.5px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                          <span style={{ color: '#94a3b8' }}>{log.resourceType}:</span>{' '}
                          <strong style={{ color: '#f6c453' }}>{log.resourceId}</strong>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <span style={{ fontSize: '12px', color: isExpanded ? '#fb7185' : '#94a3b8', fontWeight: 600 }}>
                            {isExpanded ? '▴ Thu gọn' : '▾ Payload'}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="enterprise-expand-row">
                          <td colSpan={6}>
                            <div className="enterprise-expand-panel">
                              <div className="expand-sheet-2col">
                                <div className="expand-sheet-col">
                                  <div className="expand-sheet-heading" style={{ color: '#38bdf8' }}>
                                    Thông tin truy vết giao dịch
                                  </div>
                                  {[
                                    { k: 'Audit Record ID', v: log.id },
                                    { k: 'Correlation ID', v: log.correlationId },
                                    { k: 'Actor', v: `${log.actorName} (${log.actorId})` },
                                    { k: 'Resource', v: `${log.resourceType} • ${log.resourceId}` },
                                    { k: 'Timestamp (ISO)', v: log.occurredAt },
                                  ].map((kv) => (
                                    <div key={kv.k} className="expand-kv">
                                      <span>{kv.k}</span>
                                      <strong className="font-mono" style={{ color: '#f8fafc', wordBreak: 'break-all' }}>
                                        {kv.v}
                                      </strong>
                                    </div>
                                  ))}
                                </div>

                                <div className="expand-sheet-col">
                                  <div className="expand-sheet-heading" style={{ color: '#f6c453' }}>
                                    Metadata Payload (JSONB)
                                  </div>
                                  <pre
                                    className="font-mono"
                                    style={{
                                      margin: 0,
                                      padding: '12px 14px',
                                      borderRadius: '8px',
                                      background: 'rgba(2,6,14,0.85)',
                                      border: '1px solid rgba(255,255,255,0.08)',
                                      color: '#cbd5e1',
                                      fontSize: '11.5px',
                                      lineHeight: 1.5,
                                      overflowX: 'auto',
                                      maxHeight: '220px',
                                    }}
                                  >
                                    {JSON.stringify(log.metadata, null, 2)}
                                  </pre>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {auditPager.paginatedItems.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#94a3b8' }}>
                      Không có bản ghi kiểm toán nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePaginationBar
            totalItems={auditPager.totalItems}
            page={auditPager.page}
            pageSize={auditPager.pageSize}
            onPageChange={auditPager.setPage}
            onPageSizeChange={auditPager.setPageSize}
            pageSizeOptions={[20, 50, 100]}
            itemLabel="bản ghi kiểm toán"
          />
        </div>
      )}
    </div>
  );
}
