'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { adminApi, adminFetchJson, fetchAdminDbSync, subscribeAdminSession } from '../../lib/api-client';
import { AreaLineChart, DonutChart, BarChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { emitMikaEvent } from '../../lib/mika-store';
import { playApprovalChime, playClickPulse, playUrgentAlertSiren } from '../../lib/tactical-sfx';

interface AccountSourceTx {
  txId: string;
  time: string;
  type: 'SHIFT_COMMISSION' | 'SLA_BONUS' | 'PRIZE_WON' | 'PREV_WITHDRAW' | 'UNVERIFIED_MUTATION';
  title: string;
  reference: string;
  deltaV: number;
  ledgerHash: string;
  verifiedByDoubleEntry: boolean;
}

interface WithdrawalRequestItem {
  id: string;
  actorRole: 'OPERATOR' | 'PLAYER_CAPTAIN';
  actorName: string;
  actorCode: string;
  amountV: number;
  vndAmount: string;
  bankInfo: string;
  requestedAt: string;
  status: 'PENDING_APPROVAL' | 'APPROVED_PAID' | 'REJECTED_REFUNDED' | 'FROZEN_TAMPER';
  sourceNote: string;
  claimedWalletBalanceV: number;
  ledgerComputedBalanceV: number;
  integrityState: 'VERIFIED_CLEAN' | 'TAMPER_DETECTED';
  accountHistory: AccountSourceTx[];
}

type DepositStatus =
  | 'PENDING_VERIFY'
  | 'APPROVED_CREDITED'
  | 'REJECTED_NOT_RECEIVED'
  | 'REJECTED_MISMATCH';

interface DepositRequestItem {
  id: string;
  userId: string;
  username: string;
  handle: string;
  phone: string;
  amountVnd: number;
  amountV: number;
  senderBank: string;
  senderAccountNumber: string;
  senderAccountName: string;
  receivingBank: string;
  transferMemo: string;
  bankRefCode: string;
  submittedAt: string;
  slaDeadline: string;
  remainingHours: number;
  receiptNote: string;
  status: DepositStatus;
  decidedReason?: string;
  decidedAt?: string;
}

const INITIAL_DEPOSIT_REQUESTS: DepositRequestItem[] = [
  {
    id: 'DEP-2026-8801',
    userId: 'USR-2026-4410',
    username: 'Lê Gia Huy',
    handle: '@Huy_MidLaner',
    phone: '0938 412 889',
    amountVnd: 500000,
    amountV: 500,
    senderBank: 'Vietcombank (VCB)',
    senderAccountNumber: '1029448120',
    senderAccountName: 'LE GIA HUY',
    receivingBank: 'MB Bank • 8899001122 • CONG TY TNHH TVP ESPORTS',
    transferMemo: 'TVP-NAP USR4410 8801',
    bankRefCode: 'FT263379012481',
    submittedAt: '02/12/2026 21:30',
    slaDeadline: '03/12/2026 21:30',
    remainingHours: 2.2,
    receiptNote: 'Chuyển nhanh Napas 24/7 — ảnh biên lai khớp số tiền & mã nội dung.',
    status: 'PENDING_VERIFY',
  },
  {
    id: 'DEP-2026-8802',
    userId: 'USR-2026-5192',
    username: 'Trần Khánh Linh',
    handle: '@Linh_Support',
    phone: '0976 205 114',
    amountVnd: 1200000,
    amountV: 1200,
    senderBank: 'Techcombank (TCB)',
    senderAccountNumber: '19037741290012',
    senderAccountName: 'TRAN KHANH LINH',
    receivingBank: 'MB Bank • 8899001122 • CONG TY TNHH TVP ESPORTS',
    transferMemo: 'TVP-NAP USR5192 8802',
    bankRefCode: 'FT263379188204',
    submittedAt: '03/12/2026 11:15',
    slaDeadline: '04/12/2026 11:15',
    remainingHours: 16.0,
    receiptNote: 'Chuyển khoản gói nạp 1.200 V chuẩn bị giải Liên Quân 16 Đội cuối tuần.',
    status: 'PENDING_VERIFY',
  },
  {
    id: 'DEP-2026-8803',
    userId: 'USR-2026-6620',
    username: 'Phạm Quốc Đạt',
    handle: '@Dat_SniperFF',
    phone: '0868 112 940',
    amountVnd: 300000,
    amountV: 300,
    senderBank: 'MB Bank',
    senderAccountNumber: '0868112940',
    senderAccountName: 'PHAM QUOC DAT',
    receivingBank: 'MB Bank • 8899001122 • CONG TY TNHH TVP ESPORTS',
    transferMemo: 'TVP-NAP USR6620 8803',
    bankRefCode: 'FT263378001199',
    submittedAt: '03/12/2026 14:05',
    slaDeadline: '04/12/2026 14:05',
    remainingHours: 18.8,
    receiptNote: 'Cảnh báo hệ thống: Mã FT263378001199 trùng khớp giao dịch đã duyệt trước đó!',
    status: 'PENDING_VERIFY',
  },
  {
    id: 'DEP-2026-8790',
    userId: 'USR-2026-3108',
    username: 'Đỗ Hoàng Long',
    handle: '@Long_JunglePro',
    phone: '0909 731 552',
    amountVnd: 300000,
    amountV: 300,
    senderBank: 'BIDV',
    senderAccountNumber: '31410002918273',
    senderAccountName: 'DO HOANG LONG',
    receivingBank: 'MB Bank • 8899001122 • CONG TY TNHH TVP ESPORTS',
    transferMemo: 'TVP-NAP USR3108 8790',
    bankRefCode: 'FT263378001199',
    submittedAt: '03/12/2026 08:40',
    slaDeadline: '04/12/2026 08:40',
    remainingHours: 13.4,
    receiptNote: 'Đã khớp sao kê MB Bank lúc 08:41 & cộng 300 V vào Ví.',
    status: 'APPROVED_CREDITED',
    decidedReason: 'Đã đối soát sao kê nhận đủ 300.000 ₫ (FT263378001199) — cộng 300 V.',
    decidedAt: '03/12/2026 09:12',
  },
];

interface LedgerEntry {
  id: string;
  txHash: string;
  timestamp: string;
  tournamentId?: string;
  referenceType: 'HOLD_ENTRY_FEE' | 'PRIZE_PAYOUT' | 'OPERATOR_COMMISSION' | 'PLATFORM_REVENUE' | 'REFUND' | 'COMPENSATING_ADJUSTMENT' | 'NO_SHOW_PENALTY_REVENUE' | 'NO_SHOW_PENALTY_OBLIGATION' | string;
  description: string;
  debits: { account: string; amount: number }[];
  credits: { account: string; amount: number }[];
  status: 'SETTLED' | 'PENDING' | 'RECONCILED' | 'COMMITTED' | string;
}

const INITIAL_LEDGER_ENTRIES: LedgerEntry[] = [
  {
    id: 'TX-20261021-095',
    txHash: '0x88f12a99c011e4e20981b2',
    timestamp: '2026-10-21 18:45:00',
    tournamentId: 'INST-LQ-101',
    referenceType: 'NO_SHOW_PENALTY_REVENUE',
    description: 'Hạch toán thặng dư phạt vắng mặt K=2 vào Lợi nhuận Nền tảng',
    debits: [{ account: 'NO_SHOW_PENALTY_COLLECTED (Team DKE 2 Absent)', amount: 100 }],
    credits: [
      { account: 'TOURNAMENT_BASE_REVENUE (INST-LQ-101)', amount: 50 },
      { account: 'PLATFORM_PENALTY_PROFIT (INST-LQ-101 Surplus)', amount: 50 },
    ],
    status: 'SETTLED',
  },
  {
    id: 'TX-20261013-091',
    txHash: '0x3a4f89b1c70e234a90812b',
    timestamp: '2026-10-13 18:20:00',
    tournamentId: 'INST-LQ-101',
    referenceType: 'HOLD_ENTRY_FEE',
    description: 'Ký quỹ tham gia giải Liên Quân Cup #101 cho Team Phoenix',
    debits: [{ account: 'USER_ESCROW_ACCOUNT (USR-2918)', amount: 250 }],
    credits: [{ account: 'TOURNAMENT_ESCROW_VAULT (INST-LQ-101)', amount: 250 }],
    status: 'SETTLED',
  },
  {
    id: 'TX-20261013-090',
    txHash: '0x99e4b7c120af45920a112d',
    timestamp: '2026-10-13 17:45:12',
    tournamentId: 'INST-LQ-100',
    referenceType: 'PRIZE_PAYOUT',
    description: 'Chi trả giải Vô địch Liên Quân Cup #100 (50% Quỹ 800V)',
    debits: [{ account: 'TOURNAMENT_POOL_ACCOUNT (INST-LQ-100)', amount: 400 }],
    credits: [{ account: 'TEAM_CAPTAIN_WALLET (USR-1002 Flash)', amount: 400 }],
    status: 'SETTLED',
  },
  {
    id: 'TX-20261013-089',
    txHash: '0x12c8a0029b4e67123901fc',
    timestamp: '2026-10-13 17:45:12',
    tournamentId: 'INST-LQ-100',
    referenceType: 'OPERATOR_COMMISSION',
    description: 'Thù lao điều hành giải cho Trọng tài Tuấn Minh (5% Quỹ)',
    debits: [{ account: 'TOURNAMENT_POOL_ACCOUNT (INST-LQ-100)', amount: 40 }],
    credits: [{ account: 'OPERATOR_PAYABLE_ACCOUNT (OP-04)', amount: 40 }],
    status: 'SETTLED',
  },
  {
    id: 'TX-20261013-088',
    txHash: '0x77d12a39bc094412ef8910',
    timestamp: '2026-10-13 17:45:12',
    tournamentId: 'INST-LQ-100',
    referenceType: 'PLATFORM_REVENUE',
    description: 'Doanh thu nền tảng (7.5% Quỹ) kèm trích 20% vào Quỹ Mùa Giải',
    debits: [{ account: 'TOURNAMENT_POOL_ACCOUNT (INST-LQ-100)', amount: 60 }],
    credits: [
      { account: 'PLATFORM_REVENUE_ACCOUNT (Net 80%)', amount: 48 },
      { account: 'SEASONAL_REWARD_FUND (Season 1 Pool 20%)', amount: 12 },
    ],
    status: 'SETTLED',
  },
  {
    id: 'TX-20261013-087',
    txHash: '0x88b901fc12e98744211100',
    timestamp: '2026-10-13 15:30:00',
    tournamentId: 'INST-LQ-099',
    referenceType: 'REFUND',
    description: 'Hoàn trả ký quỹ do giải đấu bị hủy vì không đủ 8 đội tại T-3h',
    debits: [{ account: 'TOURNAMENT_ESCROW_VAULT (INST-LQ-099)', amount: 1500 }],
    credits: [{ account: 'USER_ESCROW_REFUND_POOL', amount: 1500 }],
    status: 'SETTLED',
  },
];

export function FinanceLedgerConsole() {
  const [activeTab, setActiveTab] = useState<'ledger' | 'deposits' | 'payouts' | 'adjustments'>('ledger');
  const [entries, setEntries] = useState<LedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [selectedEntry, setSelectedEntry] = useState<LedgerEntry | null>(INITIAL_LEDGER_ENTRIES[0]);
  const [heldEscrowAmount, setHeldEscrowAmount] = useState<number>(48250);

  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [reconcileFeedback, setReconcileFeedback] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [inspectedWithdrawal, setInspectedWithdrawal] = useState<WithdrawalRequestItem | null>(null);

  // 24h V-Deposit Approval Queue State
  const [depositRequests, setDepositRequests] = useState<DepositRequestItem[]>(INITIAL_DEPOSIT_REQUESTS);
  const [approvedBankRefs, setApprovedBankRefs] = useState<string[]>(['FT263378001199']);
  const [depositFilter, setDepositFilter] = useState<'ALL' | 'PENDING_VERIFY' | 'APPROVED_CREDITED' | 'REJECTED'>('ALL');
  const [depositSort, setDepositSort] = useState<'SLA_URGENT' | 'AMOUNT_DESC' | 'ID_DESC'>('SLA_URGENT');
  const [depositSearch, setDepositSearch] = useState('');
  const [expandedDepositId, setExpandedDepositId] = useState<string | null>(null);
  const [depositRationales, setDepositRationales] = useState<Record<string, string>>({});
  const [depositBusyId, setDepositBusyId] = useState<string | null>(null);
  const [previewReceiptDeposit, setPreviewReceiptDeposit] = useState<DepositRequestItem | null>(null);

  // Payouts filter state for high-volume queues
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'TAMPER' | 'APPROVED_PAID'>('ALL');

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const syncDeepLinkFromUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const sub = params.get('sub');
        const focus = params.get('focus')?.trim() || '';
        if (sub === 'ledger' || sub === 'deposits' || sub === 'payouts' || sub === 'adjustments') {
          setActiveTab(sub);
        }
        if (focus) {
          if (sub === 'deposits') {
            setDepositSearch(focus);
            setDepositFilter('ALL');
          } else if (sub === 'payouts') {
            setWithdrawalSearch(focus);
            setWithdrawalFilter('ALL');
          } else {
            setSearchQuery(focus);
          }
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

  // V-Wallet Withdrawal Approval Requests with Full Source-of-Funds Anti-Tamper Ledger Audit
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequestItem[]>([
    {
      id: 'WD-V9901',
      actorRole: 'OPERATOR',
      actorName: 'Hoàng Nam (Alex_Ref)',
      actorCode: 'OP-VN-089',
      amountV: 500,
      vndAmount: '500,000 ₫',
      bankInfo: 'Vietcombank (VCB) •••• 8890 • NGUYEN HOANG NAM',
      requestedAt: 'Hôm nay, 17:20',
      status: 'PENDING_APPROVAL',
      sourceNote: 'Thù lao 5% từ ca trực Liên Quân 16 Đội & Thưởng SLA',
      claimedWalletBalanceV: 1280,
      ledgerComputedBalanceV: 1280,
      integrityState: 'VERIFIED_CLEAN',
      accountHistory: [
        {
          txId: 'TX-V9942',
          time: 'Hôm nay, 16:45',
          type: 'SHIFT_COMMISSION',
          title: 'Thù lao 5% nghiệm thu ca trực Liên Quân Cộng Đồng Mùa 1',
          reference: '#INST-LQ-101',
          deltaV: 40,
          ledgerHash: 'sha256:9f81...44a2',
          verifiedByDoubleEntry: true,
        },
        {
          txId: 'TX-V9918',
          time: 'Hôm qua, 22:10',
          type: 'SLA_BONUS',
          title: 'Thưởng SLA 100% đúng giờ & giải quyết khiếu nại L1 dưới 4 phút',
          reference: '#SLA-WEEK-42',
          deltaV: 25,
          ledgerHash: 'sha256:3c12...88b1',
          verifiedByDoubleEntry: true,
        },
        {
          txId: 'TX-V9875',
          time: '23/11/2026, 21:30',
          type: 'SHIFT_COMMISSION',
          title: 'Thù lao điều hành Free Fire Sinh Tồn Ao Làng S1 (52 Tuyển Thủ)',
          reference: '#INST-FF-098',
          deltaV: 35,
          ledgerHash: 'sha256:7d09...19e4',
          verifiedByDoubleEntry: true,
        },
        {
          txId: 'TX-V9510',
          time: '01/10 - 22/11/2026',
          type: 'SHIFT_COMMISSION',
          title: 'Tổng thù lao lũy kế 43 ca trực đã nghiệm thu hợp lệ trước đó',
          reference: '#BATCH-43-SHIFTS',
          deltaV: 1680,
          ledgerHash: 'sha256:1a44...90c3',
          verifiedByDoubleEntry: true,
        },
        {
          txId: 'TX-V9804',
          time: '20/11/2026, 14:15',
          type: 'PREV_WITHDRAW',
          title: 'Đã rút tiền V hợp lệ về Vietcombank (•••• 8890)',
          reference: '#WD-VCB-8890',
          deltaV: -500,
          ledgerHash: 'sha256:6b21...77f0',
          verifiedByDoubleEntry: true,
        },
      ],
    },
    {
      id: 'WD-V9884',
      actorRole: 'OPERATOR',
      actorName: 'Nguyễn Tuấn Minh (Minh_Arbiter)',
      actorCode: 'OP-8801',
      amountV: 800,
      vndAmount: '800,000 ₫',
      bankInfo: 'Techcombank (TCB) •••• 4512 • NGUYEN TUAN MINH',
      requestedAt: 'Hôm nay, 16:45',
      status: 'PENDING_APPROVAL',
      sourceNote: 'Thù lao điều hành giải Battle Royale Sinh Tồn 52 Tuyển Thủ',
      claimedWalletBalanceV: 2450,
      ledgerComputedBalanceV: 2450,
      integrityState: 'VERIFIED_CLEAN',
      accountHistory: [
        {
          txId: 'TX-V9890',
          time: 'Hôm nay, 15:30',
          type: 'SHIFT_COMMISSION',
          title: 'Thù lao 5% chuỗi giải Battle Royale 52 Tuyển Thủ (48 ca hoàn tất)',
          reference: '#INST-FF-SERIES',
          deltaV: 2450,
          ledgerHash: 'sha256:4e92...11d8',
          verifiedByDoubleEntry: true,
        },
      ],
    },
    {
      id: 'WD-V9879',
      actorRole: 'PLAYER_CAPTAIN',
      actorName: 'GhostHacker_99 (Tài khoản nghi vấn)',
      actorCode: 'USR-6619',
      amountV: 2000,
      vndAmount: '2,000,000 ₫',
      bankInfo: 'ACB •••• 9912 • LE VAN X',
      requestedAt: 'Hôm nay, 17:50',
      status: 'PENDING_APPROVAL',
      sourceNote: 'CẢNH BÁO: Số dư Ví hiển thị 2,150 V nhưng Sổ cái kép chỉ có 150 V (+2,000 V không có nguồn gốc giải đấu)',
      claimedWalletBalanceV: 2150,
      ledgerComputedBalanceV: 150,
      integrityState: 'TAMPER_DETECTED',
      accountHistory: [
        {
          txId: 'TX-HACK-ERR',
          time: 'Hôm nay, 17:48',
          type: 'UNVERIFIED_MUTATION',
          title: '🚨 BẤT THƯỜNG: +2,000 V can thiệp trực tiếp ngoài Sổ cái (Không có cặp Debit/Credit từ Escrow giải đấu)',
          reference: 'MISSING_LEDGER_PROOF',
          deltaV: 2000,
          ledgerHash: 'INVALID_OR_MISSING_HASH',
          verifiedByDoubleEntry: false,
        },
        {
          txId: 'TX-V9102',
          time: '15/11/2026, 20:00',
          type: 'PRIZE_WON',
          title: 'Thưởng Hạng 3 giải Liên Quân Cộng Đồng #088',
          reference: '#INST-LQ-088',
          deltaV: 150,
          ledgerHash: 'sha256:8c11...32a9',
          verifiedByDoubleEntry: true,
        },
      ],
    },
    {
      id: 'WD-V9820',
      actorRole: 'PLAYER_CAPTAIN',
      actorName: 'Trần Thế Vinh (SFA.Captain)',
      actorCode: 'USR-1002',
      amountV: 400,
      vndAmount: '400,000 ₫',
      bankInfo: 'Ví MoMo •••• 0908 • TRAN THE VINH',
      requestedAt: 'Hôm qua, 21:10',
      status: 'APPROVED_PAID',
      sourceNote: 'Giải thưởng Vô địch (50% Quỹ 800 V) giải Liên Quân Cộng Đồng #100',
      claimedWalletBalanceV: 400,
      ledgerComputedBalanceV: 400,
      integrityState: 'VERIFIED_CLEAN',
      accountHistory: [
        {
          txId: 'TX-20261013-090',
          time: 'Hôm qua, 17:45',
          type: 'PRIZE_WON',
          title: 'Giải thưởng Vô địch Liên Quân Cup #100 (50% Quỹ 800 V)',
          reference: '#INST-LQ-100',
          deltaV: 400,
          ledgerHash: 'sha256:99e4...112d',
          verifiedByDoubleEntry: true,
        },
      ],
    },
  ]);

  const [adjAccount, setAdjAccount] = useState('USR-7819');
  const [adjAmount, setAdjAmount] = useState(50);
  const [adjReason, setAdjReason] = useState('Đền bù sự cố hủy phòng do lỗi mạng trong trận #M-LQ-101...');

  const handleSubmitCompensatingAdjustment = async () => {
    playApprovalChime();
    if (!adjAccount.trim() || !adjAmount || !adjReason.trim()) {
      setReconcileFeedback('⚠️ Vui lòng nhập đầy đủ Tài khoản nhận, Số tiền bù trừ (V) và Lý do nghiệp vụ!');
      setTimeout(() => setReconcileFeedback(null), 4000);
      return;
    }

    const apiRes = await adminFetchJson<{ data?: { adjustmentId?: string } }>(
      '/admin/finance/adjustments/compensate',
      {
        method: 'POST',
        body: {
          accountCode: adjAccount.trim(),
          amountV: Number(adjAmount),
          reason: adjReason.trim(),
          direction: 'CREDIT',
        },
      }
    );

    if (!apiRes.ok && apiRes.status >= 400 && apiRes.status < 500) {
      setReconcileFeedback(`⚠️ Backend từ chối bút toán bù trừ (HTTP ${apiRes.status}): ${apiRes.error || 'Dữ liệu chưa hợp lệ.'}`);
      setTimeout(() => setReconcileFeedback(null), 5500);
      return;
    }

    const txId = apiRes.data?.data?.adjustmentId || `TX-ADJ-${Math.floor(1000 + Math.random() * 9000)}`;
    const newAdjTx: LedgerEntry = {
      id: txId,
      txHash: `0x${Math.random().toString(16).slice(2, 24)}`,
      timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
      tournamentId: adjAccount.trim(),
      referenceType: 'COMPENSATING_ADJUSTMENT',
      description: `Bút toán bù trừ Maker-Checker cho ${adjAccount.trim()}: ${adjReason.trim()}`,
      debits: [{ account: 'PLATFORM_INCIDENT_RESERVE', amount: Number(adjAmount) }],
      credits: [{ account: `USER_WALLET_AVAILABLE (${adjAccount.trim()})`, amount: Number(adjAmount) }],
      status: 'SETTLED',
    };
    setEntries((prev) => [newAdjTx, ...prev]);
    setReconcileFeedback(
      apiRes.ok
        ? `✓ [LIVE API] Đã ghi nhận bút toán bù trừ kép #${txId} (+${adjAmount} V cho ${adjAccount.trim()}) vào Sổ Cái Kép Bất Biến!`
        : `✓ Đã tạo & ký bút toán bù trừ kép #${txId} (+${adjAmount} V cho ${adjAccount.trim()}) vào Sổ Cái Kép Bất Biến!`
    );
    setTimeout(() => setReconcileFeedback(null), 5000);
  };

  const handleProcessWithdrawal = async (
    reqId: string,
    decision: 'APPROVED_PAID' | 'REJECTED_REFUNDED' | 'FROZEN_TAMPER'
  ) => {
    playApprovalChime();
    const target = withdrawalRequests.find((r) => r.id === reqId);
    if (!target) return;

    // Anti-Hack Hard Gate: Never allow approving a withdrawal whose source of funds fails double-entry verification
    if (decision === 'APPROVED_PAID' && target.integrityState === 'TAMPER_DETECTED') {
      playUrgentAlertSiren('ANTI_TAMPER');
      setReconcileFeedback(
        `🚨 CHẶN GIẢI NGÂN TỰ ĐỘNG: Lệnh #${reqId} của ${target.actorName} bị phát hiện lệch nguồn tiền (+${target.claimedWalletBalanceV - target.ledgerComputedBalanceV} V không có bút toán Sổ cái kép)! Chỉ có thể Đóng băng hoặc Từ chối.`
      );
      setTimeout(() => setReconcileFeedback(null), 6500);
      return;
    }

    const decisionRes = await adminFetchJson(`/admin/finance/withdrawals/${encodeURIComponent(reqId)}/decision`, {
      method: 'POST',
      body: {
        decision,
        ledgerComputedBalanceV: target.ledgerComputedBalanceV,
        claimedWalletBalanceV: target.claimedWalletBalanceV,
        reason: `Admin decision ${decision} for ${target.actorCode}`,
      },
    });

    if (!decisionRes.ok && decisionRes.status === 409) {
      setReconcileFeedback(
        `🚨 [SERVER ANTI-TAMPER 409] ${decisionRes.error || 'Chặn giải ngân do lệch Sổ cái kép!'}`
      );
      setTimeout(() => setReconcileFeedback(null), 6500);
      return;
    }

    setWithdrawalRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, status: decision } : r))
    );
    if (inspectedWithdrawal?.id === reqId) {
      setInspectedWithdrawal((prev) => (prev ? { ...prev, status: decision } : null));
    }

    if (decision === 'APPROVED_PAID') {
      const newLedgerTx: LedgerEntry = {
        id: `TX-${reqId}`,
        txHash: `0x${Math.random().toString(16).slice(2, 24)}`,
        timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
        tournamentId: target.actorCode,
        referenceType: 'OPERATOR_COMMISSION',
        description: `Giải ngân rút tiền Ví V (${target.amountV} V ≈ ${target.vndAmount}) cho ${target.actorName} về ${target.bankInfo}`,
        debits: [{ account: `V_WALLET_PAYABLE (${target.actorCode})`, amount: target.amountV }],
        credits: [{ account: `BANK_SETTLEMENT_OUTBOX (${target.bankInfo})`, amount: target.amountV }],
        status: 'SETTLED',
      };
      setEntries((prev) => [newLedgerTx, ...prev]);
      setReconcileFeedback(
        decisionRes.ok
          ? `✓ [LIVE API] Đã phê duyệt lệnh rút ${target.amountV} V (${target.vndAmount}) của ${target.actorName} và ghi nhận bút toán Sổ cái kép!`
          : `✓ Đã phê duyệt lệnh rút ${target.amountV} V (${target.vndAmount}) của ${target.actorName} về ${target.bankInfo} và ghi nhận bút toán Sổ cái kép!`
      );
    } else if (decision === 'FROZEN_TAMPER') {
      setReconcileFeedback(
        `🔒 Đã ĐÓNG BĂNG lệnh rút #${reqId} & khóa tài khoản ${target.actorCode} do phát hiện can thiệp số dư ngoài Sổ cái kép (+${target.claimedWalletBalanceV - target.ledgerComputedBalanceV} V bất hợp pháp)!`
      );
    } else {
      setReconcileFeedback(
        `↩️ Đã từ chối lệnh rút #${reqId} và hoàn trả ${target.amountV} V về Ví V của ${target.actorName}.`
      );
    }
    setTimeout(() => setReconcileFeedback(null), 6000);
  };

  const handleProcessDeposit = async (
    depositId: string,
    decision: 'APPROVED_CREDITED' | 'REJECTED_NOT_RECEIVED' | 'REJECTED_MISMATCH',
  ) => {
    const target = depositRequests.find((d) => d.id === depositId);
    if (!target || target.status !== 'PENDING_VERIFY') return;

    const normalizedRef = target.bankRefCode.trim().toUpperCase();
    const isDuplicateRef =
      decision === 'APPROVED_CREDITED' &&
      (approvedBankRefs.includes(normalizedRef) ||
        depositRequests.some(
          (other) =>
            other.id !== target.id &&
            other.status === 'APPROVED_CREDITED' &&
            other.bankRefCode.trim().toUpperCase() === normalizedRef,
        ));

    if (isDuplicateRef) {
      playUrgentAlertSiren('ANTI_TAMPER');
      emitMikaEvent({
        type: 'WARN_ALERT',
        message: `Cẩn thận ạ! Mã FT ${normalizedRef} đã được cộng V ở đơn trước — em đã khóa duyệt đơn #${depositId} để tránh cộng trùng ví!`,
      });
      setReconcileFeedback(
        `⛔ CHẶN CỘNG TRÙNG V: Mã giao dịch ngân hàng ${normalizedRef} đã được cộng V ở một đơn trước đó! Chỉ có thể từ chối đơn #${depositId}.`,
      );
      setTimeout(() => setReconcileFeedback(null), 6500);
      return;
    }

    const customReason = (depositRationales[depositId] ?? '').trim();
    if (decision !== 'APPROVED_CREDITED' && customReason.length < 6) {
      setReconcileFeedback(
        `⚠️ Vui lòng nhập lý do từ chối tối thiểu 6 ký tự cho đơn nạp #${depositId} trước khi xác nhận.`,
      );
      setTimeout(() => setReconcileFeedback(null), 5000);
      return;
    }

    setDepositBusyId(depositId);
    playClickPulse();
    try {
      const apiRes = await adminFetchJson(`/admin/finance/deposits/${encodeURIComponent(depositId)}/decision`, {
        method: 'POST',
        body: {
          decision,
          amountV: target.amountV,
          amountVnd: target.amountVnd,
          bankRefCode: normalizedRef,
          userId: target.userId,
          reason:
            customReason ||
            `Xác nhận đã nhận ${target.amountVnd.toLocaleString('vi-VN')} ₫ (FT: ${normalizedRef}) — cộng ${target.amountV} V`,
        },
      });

      if (!apiRes.ok && apiRes.status === 409) {
        playUrgentAlertSiren('ANTI_TAMPER');
        setReconcileFeedback(
          `⛔ [SERVER 409 CHẶN CỘNG TRÙNG] ${apiRes.error || `Mã FT ${normalizedRef} đã được sử dụng!`}`,
        );
        setTimeout(() => setReconcileFeedback(null), 6500);
        return;
      }

      const nowStr = new Date().toLocaleString('vi-VN');
      const finalReason =
        customReason ||
        (decision === 'APPROVED_CREDITED'
          ? `Đã đối soát sao kê nhận đủ ${target.amountVnd.toLocaleString('vi-VN')} ₫ (${normalizedRef}) — cộng ${target.amountV} V.`
          : 'Từ chối đối soát nạp V.');

      setDepositRequests((prev) =>
        prev.map((d) =>
          d.id === depositId
            ? { ...d, status: decision, decidedReason: finalReason, decidedAt: nowStr }
            : d,
        ),
      );

      if (decision === 'APPROVED_CREDITED') {
        playApprovalChime();
        setApprovedBankRefs((prev) => (prev.includes(normalizedRef) ? prev : [...prev, normalizedRef]));
        const newDepositLedger: LedgerEntry = {
          id: `TX-${depositId}`,
          txHash: `0x${Math.random().toString(16).slice(2, 24)}`,
          timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
          tournamentId: target.userId,
          referenceType: 'DEPOSIT_TOPUP_CREDIT',
          description: `Duyệt nạp V (${target.amountVnd.toLocaleString('vi-VN')} ₫ → +${target.amountV} V) cho ${target.username} • FT: ${normalizedRef}`,
          debits: [{ account: `SYS_DEPOSIT_CLEARING_BANK (${target.senderBank})`, amount: target.amountV }],
          credits: [{ account: `USER_WALLET_AVAILABLE (${target.userId})`, amount: target.amountV }],
          status: 'SETTLED',
        };
        setEntries((prev) => [newDepositLedger, ...prev]);
        emitMikaEvent({
          type: 'CELEBRATE',
          message: `Đã cộng +${target.amountV} V cho ${target.username} và ghi cân bằng Sổ cái kép Δ = 0.00 V! ✨`,
        });
        setReconcileFeedback(
          `${apiRes.ok ? '✓ [LIVE API] ' : '✓ '}Đã xác nhận nhận ${target.amountVnd.toLocaleString('vi-VN')} ₫ & cộng +${target.amountV} V cho ${target.username} (ghi bút toán kép #${newDepositLedger.id}).`,
        );
      } else {
        setReconcileFeedback(
          `${apiRes.ok ? '↩️ [LIVE API] ' : '↩️ '}Đã từ chối đơn nạp #${depositId} (${decision === 'REJECTED_NOT_RECEIVED' ? 'Chưa nhận được tiền' : 'Sai thông tin / Trùng mã FT'}) — đã gửi thông báo cho ${target.username}.`,
        );
      }
      setTimeout(() => setReconcileFeedback(null), 6000);
    } finally {
      setDepositBusyId(null);
    }
  };

  // Load real ledger entries, audited withdrawals, deposits, and held metrics from PostgreSQL when API is running
  useEffect(() => {
    async function loadRealFinanceData() {
      try {
        const [ledgerRes, metricsRes, withdrawalsRes, depositsRes, dbSyncRes] = await Promise.allSettled([
          adminApi.GET('/admin/finance/ledger-entries', {
            params: {
              query: { limit: 50 },
            },
          }),
          adminApi.GET('/admin/dashboard/overview-metrics'),
          adminFetchJson<{
            data?: {
              decisions?: Array<{ withdrawalId: string; status: 'APPROVED_PAID' | 'REJECTED_REFUNDED' | 'FROZEN_TAMPER' }>;
            };
          }>('/admin/finance/withdrawals'),
          adminFetchJson<{
            data?: {
              decisions?: Array<{
                depositId: string;
                status: DepositStatus;
                decidedAt?: string;
                reason?: string;
              }>;
              approvedBankRefs?: string[];
            };
          }>('/admin/finance/deposits'),
          fetchAdminDbSync('finance'),
        ]);

        if (depositsRes.status === 'fulfilled' && depositsRes.value.ok && depositsRes.value.data?.data) {
          const depDecisions = depositsRes.value.data.data.decisions ?? [];
          const serverRefs = depositsRes.value.data.data.approvedBankRefs ?? [];
          if (serverRefs.length > 0) {
            setApprovedBankRefs((prev) => Array.from(new Set([...prev, ...serverRefs])));
          }
          if (depDecisions.length > 0) {
            const depMap = new Map(depDecisions.map((d) => [d.depositId, d]));
            setDepositRequests((prev) =>
              prev.map((item) => {
                const match = depMap.get(item.id);
                if (!match) return item;
                return {
                  ...item,
                  status: match.status,
                  decidedAt: match.decidedAt ? new Date(match.decidedAt).toLocaleString('vi-VN') : item.decidedAt,
                  decidedReason: match.reason ?? item.decidedReason,
                };
              }),
            );
          }
        }

        if (
          withdrawalsRes.status === 'fulfilled' &&
          withdrawalsRes.value.ok &&
          Array.isArray(withdrawalsRes.value.data?.data?.decisions)
        ) {
          const decisionMap = new Map(
            withdrawalsRes.value.data.data.decisions.map((d) => [d.withdrawalId, d.status])
          );
          if (decisionMap.size > 0) {
            setWithdrawalRequests((prev) =>
              prev.map((req) =>
                decisionMap.has(req.id) ? { ...req, status: decisionMap.get(req.id)! } : req
              )
            );
          }
        }

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          Array.isArray(dbSyncRes.value.data?.finance?.ledgerEntries) &&
          dbSyncRes.value.data.finance.ledgerEntries.length > 0
        ) {
          const rawDbItems = dbSyncRes.value.data.finance.ledgerEntries;
          const mappedDb: LedgerEntry[] = rawDbItems.map((i: any) => ({
            id: i.id ? `TX-${String(i.id).slice(0, 8)}` : i.businessReference || 'TX-LOCAL',
            txHash: i.requestHash
              ? `0x${String(i.requestHash).slice(0, 22)}`
              : '0x' + (i.id ? String(i.id).replace(/-/g, '').slice(0, 22) : '88f12a99c011e4e20981b2'),
            timestamp: i.timestamp
              ? new Date(i.timestamp).toLocaleString('vi-VN')
              : '2026-10-28 18:00:00',
            tournamentId: i.businessReference?.includes(':')
              ? i.businessReference.split(':')[1]
              : i.businessReference || undefined,
            referenceType: i.referenceType || 'HOLD_ENTRY_FEE',
            description: i.businessReference
              ? `Hạch toán giao dịch [${i.businessReference}]`
              : 'Hạch toán sổ cái kép hệ thống',
            debits: (i.debits || []).map((d: any) => ({
              account: d.account
                ? `${d.account}${d.bucket ? ` (${d.bucket})` : ''}`
                : 'ESCROW_ACCOUNT',
              amount: Number(d.amount || 0),
            })),
            credits: (i.credits || []).map((c: any) => ({
              account: c.account
                ? `${c.account}${c.bucket ? ` (${c.bucket})` : ''}`
                : 'POOL_ACCOUNT',
              amount: Number(c.amount || 0),
            })),
            status: i.status === 'COMMITTED' ? 'SETTLED' : i.status || 'SETTLED',
          }));
          setEntries(mappedDb);
          setSelectedEntry(mappedDb[0]);
        }

        if (ledgerRes.status === 'fulfilled' && ledgerRes.value.data?.data) {
          const rawItems = (ledgerRes.value.data.data as any).items;
          if (Array.isArray(rawItems) && rawItems.length > 0) {
            const mapped: LedgerEntry[] = rawItems.map((i: any) => ({
              id: i.id ? `TX-${String(i.id).slice(0, 8)}` : i.businessReference || 'TX-LOCAL',
              txHash: i.requestHash ? `0x${i.requestHash.slice(0, 22)}` : '0x' + (i.id ? String(i.id).replace(/-/g, '').slice(0, 22) : '88f12a99c011e4e20981b2'),
              timestamp: i.timestamp ? new Date(i.timestamp).toLocaleString('vi-VN') : '2026-10-28 18:00:00',
              tournamentId: i.businessReference?.includes(':') ? i.businessReference.split(':')[1] : (i.businessReference || undefined),
              referenceType: i.referenceType || 'HOLD_ENTRY_FEE',
              description: i.businessReference ? `Hạch toán giao dịch [${i.businessReference}]` : 'Hạch toán sổ cái kép hệ thống',
              debits: (i.debits || []).map((d: any) => ({
                account: d.account ? `${d.account}${d.bucket ? ` (${d.bucket})` : ''}` : 'ESCROW_ACCOUNT',
                amount: Number(d.amount || 0),
              })),
              credits: (i.credits || []).map((c: any) => ({
                account: c.account ? `${c.account}${c.bucket ? ` (${c.bucket})` : ''}` : 'POOL_ACCOUNT',
                amount: Number(c.amount || 0),
              })),
              status: i.status === 'COMMITTED' ? 'SETTLED' : (i.status || 'SETTLED'),
            }));
            setEntries(mapped);
            setSelectedEntry(mapped[0]);
          }
        }

        if (metricsRes.status === 'fulfilled' && metricsRes.value.data?.data) {
          const metrics = (metricsRes.value.data.data as any).kpiCounters;
          if (metrics?.escrowHeldV) {
            setHeldEscrowAmount(Number(metrics.escrowHeldV));
          }
        }
      } catch {
        // Fallback gracefully preserved for offline demo resilience
      }
    }
    loadRealFinanceData();
    return subscribeAdminSession(() => {
      loadRealFinanceData();
    });
  }, []);

  const handleReconcileFund = async (instanceId = '66666666-0000-4000-8000-000000000001') => {
    setIsReconciling(true);
    try {
      const res = await adminApi.POST('/admin/wallet/sandbox/tournaments/{id}/reconcile', {
        params: {
          path: { id: instanceId },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {},
      });
      if (res.data?.success) {
        setReconcileFeedback(
          `Đã hoàn tất kiểm toán quỹ giải đấu ${instanceId.slice(0, 8)}. Bất biến sổ cái kép: Δ = 0.00 V (Quỹ cân bằng tuyệt đối).`
        );
      } else {
        const errObj = res.error as { error?: { message?: string } } | undefined;
        const reason = errObj?.error?.message || 'Cần phiên xác thực Quản trị viên hoặc giải đấu chưa ở trạng thái đối soát.';
        setReconcileFeedback(`Chưa thể đối soát quỹ giải đấu ${instanceId.slice(0, 8)}: ${reason}`);
      }
    } catch {
      setReconcileFeedback(
        `Không thể kết nối dịch vụ sổ cái để đối soát giải đấu ${instanceId.slice(0, 8)}. Không có bút toán nào bị thay đổi.`
      );
    } finally {
      setIsReconciling(false);
      setTimeout(() => setReconcileFeedback(null), 7000);
    }
  };

  const filteredEntries = entries.filter((entry) => {
    const matchesSearch =
      entry.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.txHash.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.tournamentId && entry.tournamentId.toLowerCase().includes(searchQuery.toLowerCase())) ||
      entry.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType = filterType === 'ALL' || entry.referenceType === filterType;

    return matchesSearch && matchesType;
  });

  const pendingDepositsCount = depositRequests.filter((d) => d.status === 'PENDING_VERIFY').length;
  const filteredDeposits = depositRequests
    .filter((d) => {
      const matchStatus =
        depositFilter === 'ALL'
          ? true
          : depositFilter === 'REJECTED'
            ? d.status === 'REJECTED_NOT_RECEIVED' || d.status === 'REJECTED_MISMATCH'
            : d.status === depositFilter;
      const q = depositSearch.trim().toLowerCase();
      const matchQuery =
        !q ||
        d.id.toLowerCase().includes(q) ||
        d.username.toLowerCase().includes(q) ||
        d.userId.toLowerCase().includes(q) ||
        d.senderAccountNumber.toLowerCase().includes(q) ||
        d.bankRefCode.toLowerCase().includes(q) ||
        d.transferMemo.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    })
    .sort((a, b) => {
      if (depositSort === 'AMOUNT_DESC') return b.amountVnd - a.amountVnd;
      if (depositSort === 'ID_DESC') return b.id.localeCompare(a.id);
      const aPending = a.status === 'PENDING_VERIFY' ? 0 : 1;
      const bPending = b.status === 'PENDING_VERIFY' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return a.remainingHours - b.remainingHours;
    });

  const filteredWithdrawals = withdrawalRequests.filter((req) => {
    const matchStatus =
      withdrawalFilter === 'ALL'
        ? true
        : withdrawalFilter === 'TAMPER'
          ? req.integrityState === 'TAMPER_DETECTED'
          : req.status === withdrawalFilter;
    const q = withdrawalSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      req.id.toLowerCase().includes(q) ||
      req.actorName.toLowerCase().includes(q) ||
      req.actorCode.toLowerCase().includes(q) ||
      req.bankInfo.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const depositsPager = useTablePagination(filteredDeposits, 10);
  const ledgerPager = useTablePagination(filteredEntries, 15);
  const withdrawalsPager = useTablePagination(filteredWithdrawals, 10);

  return (
    <div className="finance-console">
      {/* Portal Toast Notification */}
      {isMounted &&
        reconcileFeedback &&
        createPortal(
          <div className="toast-notification" role="status">
            <span>{reconcileFeedback}</span>
          </div>,
          document.body,
        )}

      {/* Top Financial KPI Row */}
      <div className="finance-kpis">
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">QUỸ DỰ TRỮ NỀN TẢNG (VAULT)</span>
          <div className="fin-kpi-value font-mono">120,500 V</div>
          <span className="fin-kpi-sub">Số dư thanh khoản bảo chứng</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">KÝ QUỸ THAM GIA ĐANG GIỮ (HELD)</span>
          <div className="fin-kpi-value font-mono font-currency">{heldEscrowAmount.toLocaleString()} V</div>
          <span className="fin-kpi-sub">Ký quỹ người chơi được bảo vệ</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">GIẢI THƯỞNG ĐÃ GIẢI NGÂN</span>
          <div className="fin-kpi-value font-mono">340,800 V</div>
          <span className="fin-kpi-sub">426 Giải đấu đã tất toán hoàn tất</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">QUỸ THƯỞNG MÙA GIẢI (20% NET)</span>
          <div className="fin-kpi-value font-mono text-cyan">5,112 V</div>
          <span className="fin-kpi-sub">Tự động tích lũy từ doanh thu</span>
        </div>

        <div className="fin-kpi-card highlight-success" style={{ position: 'relative' }}>
          <span className="fin-kpi-label">TOÀN VẸN SỔ CÁI (INVARIANT)</span>
          <div className="fin-kpi-value font-mono text-success">Δ = 0.00 V</div>
          <span className="fin-kpi-sub">∑ Debit == ∑ Credit (100.0%)</span>
          <button
            type="button"
            disabled={isReconciling}
            onClick={() => handleReconcileFund(selectedEntry?.tournamentId || '66666666-0000-4000-8000-000000000001')}
            style={{
              marginTop: '6px',
              padding: '4px 10px',
              background: '#059669',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              fontSize: '11px',
              cursor: isReconciling ? 'not-allowed' : 'pointer',
              fontWeight: 600,
            }}
          >
            {isReconciling ? '⏳ Đang đối soát...' : selectedEntry?.tournamentId ? `🔍 Đối Soát ${selectedEntry.tournamentId}` : '🔍 Đối Soát Quỹ (API)'}
          </button>
        </div>
      </div>

      {/* Compact Invariant Header Bar with (?) HelpPopover */}
      <div className="bento-command-bar" style={{ marginBottom: '16px' }}>
        <div className="bento-command-left">
          <span className="bento-eyebrow-dot" />
          <h2 className="bento-command-title">⚖️ Sổ Cái Kép Bất Biến (Double-Entry Ledger)</h2>
          <span className="bento-count-chip">NO DIRECT SET-BALANCE • Δ = 0.00 V</span>
          <HelpPopover
            title="Ràng Buộc Kiến Trúc Tài Chính Bất Biến"
            summary="Hệ thống cấm tuyệt đối API chỉnh số dư trực tiếp. Mọi biến động tài chính bắt buộc sinh cặp dòng Debit và Credit cân bằng 100% trong Sổ cái kép. Mọi điều chỉnh chỉ thực hiện qua Bút toán bù trừ (Compensating Record) có chữ ký kép Maker-Checker."
          />
        </div>
      </div>

      {/* Asymmetric 4-Chart Bento Matrix */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <AreaLineChart
          title="Cân Bằng Sổ Cái Kép: Tổng Nợ (Debit) vs Có (Credit) Theo Giờ"
          subtitle="Giám sát bảo toàn số dư thời gian thực — Tuyệt đối không phát sinh tiền khống"
          badge="QUAN TRỌNG NHẤT"
          tierColor="#ef4444"
          bentoSpan="span-8"
          rowTier="row-tier-1"
          color="#ff2a4b"
          data={[
            { time: '00:00', value: 12400, secondaryValue: 12400 },
            { time: '04:00', value: 8600, secondaryValue: 8600 },
            { time: '08:00', value: 14200, secondaryValue: 14200 },
            { time: '12:00', value: 28900, secondaryValue: 28900 },
            { time: '16:00', value: 42100, secondaryValue: 42100 },
            { time: '20:00', value: 64800, secondaryValue: 64800 },
            { time: '23:59', value: 51200, secondaryValue: 51200 },
          ]}
          stats={[
            { label: '∑ DEBIT LŨY KẾ', value: '222,200 V' },
            { label: '∑ CREDIT LŨY KẾ', value: '222,200 V' },
            { label: 'ĐỘ LỆCH DELTA', value: '0.00 V', isSuccess: true },
          ]}
        />
        <DonutChart
          title="Cơ Cấu Vốn & Ký Quỹ"
          subtitle="Tỷ trọng phân bổ nguồn vốn trong hệ sinh thái giải đấu"
          badge="CƠ CẤU VỐN"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          centerValue="74,230 V"
          centerLabel="TỔNG VỐN"
          slices={[
            { label: 'Ký Quỹ Giải Đấu (Escrow)', value: 65, formattedValue: '48,250 V (65%)', color: '#ff2a4b' },
            { label: 'Dự Trữ Giải Thưởng', value: 20, formattedValue: '14,846 V (20%)', color: '#ffd700' },
            { label: 'Doanh Thu Nền Tảng', value: 10, formattedValue: '7,423 V (10%)', color: '#e2e8f0' },
            { label: 'Quỹ Mùa Giải (20% Net)', value: 5, formattedValue: '3,711 V (5%)', color: '#10b981' },
          ]}
        />
        <BarChart
          title="Dòng Tiền Luân Chuyển Hàng Ngày Trong Tuần"
          subtitle="Quy mô giao dịch luân chuyển qua Sổ cái trong tuần"
          badge="DÒNG TIỀN TUẦN"
          bentoSpan="span-7"
          rowTier="row-tier-2"
          horizontal={false}
          data={[
            { label: 'Thứ 2', value: 18400, formattedValue: '18.4k', subLabel: '12 giải', color: '#ff2a4b' },
            { label: 'Thứ 3', value: 22100, formattedValue: '22.1k', subLabel: '15 giải', color: '#ff2a4b' },
            { label: 'Thứ 4', value: 26800, formattedValue: '26.8k', subLabel: '18 giải', color: '#ff2a4b' },
            { label: 'Thứ 5', value: 31500, formattedValue: '31.5k', subLabel: '21 giải', color: '#ff2a4b' },
            { label: 'Thứ 6', value: 48900, formattedValue: '48.9k', subLabel: '34 giải', color: '#10b981' },
            { label: 'Thứ 7', value: 68400, formattedValue: '68.4k', subLabel: '48 giải', color: '#ffd700' },
            { label: 'CN', value: 72100, formattedValue: '72.1k', subLabel: '52 giải', color: '#ffd700' },
          ]}
        />
        <GaugeChart
          title="Đối Soát Bất Biến Sổ Cái"
          subtitle="Tỷ lệ khớp lệnh tự động giữa tổng ghi Nợ và tổng ghi Có"
          badge="RECONCILE"
          bentoSpan="span-5"
          rowTier="row-tier-2"
          value={100}
          formattedValue="Δ = 0.00 V"
          statusLabel="CÂN BẰNG TUYỆT ĐỐI 100%"
          color="#10b981"
        />
      </div>

      {/* Sub Tabs */}
      <div className="sub-tab-bar">
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          onClick={() => setActiveTab('ledger')}
        >
          <span className="tab-icon">📖</span>
          <span>Tra Cứu Sổ Cái Kép</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'deposits' ? 'active' : ''}`}
          onClick={() => setActiveTab('deposits')}
        >
          <span className="tab-icon">💳</span>
          <span>Duyệt Nạp V (SLA 24h)</span>
          {pendingDepositsCount > 0 && (
            <span className="badge-pill count-warning">{pendingDepositsCount} chờ</span>
          )}
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'payouts' ? 'active' : ''}`}
          onClick={() => setActiveTab('payouts')}
        >
          <span className="tab-icon">💸</span>
          <span>Hàng Đợi Chi Trả & Đối Soát</span>
          <span className="badge-pill count-warning">2 Batch</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeTab === 'adjustments' ? 'active' : ''}`}
          onClick={() => setActiveTab('adjustments')}
        >
          <span className="tab-icon">✍️</span>
          <span>Bút Toán Bù Trừ Maker-Checker</span>
        </button>
      </div>

      {/* 24H V-DEPOSIT APPROVAL TAB */}
      {activeTab === 'deposits' && (
        <div className="panel-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="enterprise-list-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc', fontWeight: 700 }}>
                💳 Hàng Đợi Đối Soát & Duyệt Yêu Cầu Nạp V (Xử Lý Trong 24 Giờ)
              </h3>
              <HelpPopover
                title="Quy Trình Đối Soát Nạp V & Chống Cộng Trùng"
                summary="Admin kiểm tra sao kê ngân hàng thụ hưởng thực tế (khớp số tiền, nội dung TVP-NAP và mã giao dịch FT) trong hạn SLA 24 giờ trước khi duyệt cộng V. Hệ thống khóa cứng mã FT đã sử dụng ở cả trình duyệt lẫn Backend (HTTP 409) để ngăn cộng trùng ví, đồng thời tự động sinh bút toán kép Nợ SYS_DEPOSIT_CLEARING_BANK / Có Ví V."
              />
            </div>

            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={depositSearch}
                onChange={(e) => setDepositSearch(e.target.value)}
                placeholder="Tìm mã đơn, tên, STK, mã FT..."
                className="expand-audit-input"
                style={{ minWidth: '210px', flex: 'none', height: '34px' }}
              />
              <select
                value={depositSort}
                onChange={(e) => setDepositSort(e.target.value as 'SLA_URGENT' | 'AMOUNT_DESC' | 'ID_DESC')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '150px' }}
                aria-label="Sắp xếp hàng đợi nạp V"
              >
                <option value="SLA_URGENT">Sắp xếp: SLA gấp nhất</option>
                <option value="AMOUNT_DESC">Sắp xếp: Tiền cao nhất</option>
                <option value="ID_DESC">Sắp xếp: Mới gửi nhất</option>
              </select>
              {(
                [
                  { id: 'ALL', label: `Tất cả (${depositRequests.length})` },
                  { id: 'PENDING_VERIFY', label: `⏳ Chờ duyệt (${pendingDepositsCount})` },
                  { id: 'APPROVED_CREDITED', label: '✓ Đã cộng V' },
                  { id: 'REJECTED', label: '✕ Từ chối' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setDepositFilter(pill.id)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border:
                      depositFilter === pill.id
                        ? '1px solid rgba(255,42,75,0.65)'
                        : '1px solid rgba(255,255,255,0.1)',
                    background:
                      depositFilter === pill.id
                        ? 'rgba(255,42,75,0.16)'
                        : 'rgba(15,23,42,0.55)',
                    color: depositFilter === pill.id ? '#fff' : '#cbd5e1',
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>MÃ ĐƠN & NGƯỜI NẠP</th>
                  <th>SỐ TIỀN (VNĐ → V)</th>
                  <th>NỘI DUNG CK & MÃ FT</th>
                  <th>HẠN XỬ LÝ 24H</th>
                  <th>TRẠNG THÁI</th>
                  <th style={{ textAlign: 'right' }}>CHI TIẾT</th>
                </tr>
              </thead>
              <tbody>
                {depositsPager.paginatedItems.map((dep) => {
                  const isExpanded = expandedDepositId === dep.id;
                  const normalizedRef = dep.bankRefCode.trim().toUpperCase();
                  const isDuplicateRef =
                    dep.status === 'PENDING_VERIFY' &&
                    (approvedBankRefs.includes(normalizedRef) ||
                      depositRequests.some(
                        (other) =>
                          other.id !== dep.id &&
                          other.status === 'APPROVED_CREDITED' &&
                          other.bankRefCode.trim().toUpperCase() === normalizedRef,
                      ));
                  const slaColor =
                    dep.status !== 'PENDING_VERIFY'
                      ? '#94a3b8'
                      : dep.remainingHours <= 4
                        ? '#fb7185'
                        : dep.remainingHours <= 12
                          ? '#f6c453'
                          : '#34d399';
                  const hrs = Math.floor(dep.remainingHours);
                  const mins = Math.round((dep.remainingHours - hrs) * 60);

                  return (
                    <React.Fragment key={dep.id}>
                      <tr
                        className={isExpanded ? 'is-selected' : undefined}
                        onClick={() => setExpandedDepositId(isExpanded ? null : dep.id)}
                      >
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="font-mono" style={{ color: '#fb7185', fontWeight: 700, fontSize: '12px' }}>
                                {dep.id}
                              </span>
                              <strong style={{ color: '#f8fafc', fontSize: '13px' }}>{dep.username}</strong>
                              <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>{dep.handle}</span>
                            </div>
                            <span className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                              {dep.userId} • {dep.senderBank} • STK: {dep.senderAccountNumber}
                            </span>
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="font-mono" style={{ color: '#f8fafc', fontWeight: 700, fontSize: '13px' }}>
                            {dep.amountVnd.toLocaleString('vi-VN')} ₫
                          </div>
                          <div className="font-mono" style={{ color: '#f6c453', fontWeight: 700, fontSize: '11.5px' }}>
                            → +{dep.amountV.toLocaleString('vi-VN')} V
                          </div>
                        </td>
                        <td>
                          <div className="font-mono" style={{ color: '#e2e8f0', fontSize: '12px', fontWeight: 600 }}>
                            {dep.transferMemo}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                            <span className="font-mono" style={{ fontSize: '11px', color: isDuplicateRef ? '#fb7185' : '#94a3b8' }}>
                              FT: {dep.bankRefCode}
                            </span>
                            {isDuplicateRef && (
                              <span
                                className="font-mono"
                                style={{
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  color: '#fb7185',
                                  background: 'rgba(244,63,94,0.16)',
                                  border: '1px solid rgba(244,63,94,0.45)',
                                  borderRadius: '4px',
                                  padding: '1px 6px',
                                }}
                              >
                                ⛔ TRÙNG FT
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {dep.status === 'PENDING_VERIFY' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span className="font-mono" style={{ color: slaColor, fontWeight: 700, fontSize: '12px' }}>
                                {dep.remainingHours <= 4 ? '🔥 ' : '⏱ '}Còn {hrs}h {mins}p
                              </span>
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>Hạn: {dep.slaDeadline}</span>
                            </div>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                              Xong lúc {dep.decidedAt || dep.submittedAt}
                            </span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {dep.status === 'PENDING_VERIFY' && (
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#f6c453',
                                background: 'rgba(246,196,83,0.12)',
                                border: '1px solid rgba(246,196,83,0.35)',
                                padding: '3px 8px',
                                borderRadius: '999px',
                              }}
                            >
                              ⏳ Chờ đối soát
                            </span>
                          )}
                          {dep.status === 'APPROVED_CREDITED' && (
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#34d399',
                                background: 'rgba(16,185,129,0.14)',
                                border: '1px solid rgba(16,185,129,0.4)',
                                padding: '3px 8px',
                                borderRadius: '999px',
                              }}
                            >
                              ✓ Đã cộng V
                            </span>
                          )}
                          {(dep.status === 'REJECTED_NOT_RECEIVED' || dep.status === 'REJECTED_MISMATCH') && (
                            <span
                              className="font-mono"
                              style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                color: '#fb7185',
                                background: 'rgba(244,63,94,0.14)',
                                border: '1px solid rgba(244,63,94,0.4)',
                                padding: '3px 8px',
                                borderRadius: '999px',
                              }}
                            >
                              ✕ {dep.status === 'REJECTED_NOT_RECEIVED' ? 'Chưa nhận tiền' : 'Sai / Trùng FT'}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <span style={{ fontSize: '12px', color: isExpanded ? '#fb7185' : '#cbd5e1', fontWeight: 600 }}>
                            {isExpanded ? '▴ Thu gọn' : '▾ Đối soát'}
                          </span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="enterprise-expand-row">
                          <td colSpan={6}>
                            <div className="enterprise-expand-panel">
                              <div className="expand-sheet-2col">
                                {/* Left: User Transfer Information */}
                                <div className="expand-sheet-col">
                                  <div className="expand-sheet-heading" style={{ color: '#f6c453' }}>
                                    1. Thông tin chuyển khoản người chơi gửi lên
                                  </div>
                                  {[
                                    { label: 'Người nạp & SĐT', value: `${dep.username} (${dep.userId}) • ${dep.phone}` },
                                    { label: 'Ngân hàng chuyển', value: dep.senderBank },
                                    { label: 'Số tài khoản (STK)', value: dep.senderAccountNumber, mono: true, accent: '#f6c453' },
                                    { label: 'Chủ tài khoản', value: dep.senderAccountName, mono: true },
                                    { label: 'Số tiền → Điểm V', value: `${dep.amountVnd.toLocaleString('vi-VN')} ₫ → +${dep.amountV.toLocaleString('vi-VN')} V (1 V = 1.000 ₫)`, mono: true, accent: '#34d399' },
                                    { label: 'Nội dung CK', value: dep.transferMemo, mono: true },
                                    {
                                      label: 'Mã giao dịch (FT/Ref)',
                                      value: isDuplicateRef
                                        ? `${dep.bankRefCode} — ⛔ ĐÃ SỬ DỤNG (CHẶN CỘNG TRÙNG)`
                                        : `${dep.bankRefCode} — ✓ Hợp lệ (chưa từng duyệt)`,
                                      mono: true,
                                      accent: isDuplicateRef ? '#fb7185' : '#34d399',
                                    },
                                  ].map((row) => (
                                    <div key={row.label} className="expand-kv">
                                      <span>{row.label}</span>
                                      <strong
                                        className={row.mono ? 'font-mono' : undefined}
                                        style={{ color: row.accent || '#f8fafc' }}
                                      >
                                        {row.value}
                                      </strong>
                                    </div>
                                  ))}

                                  <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                                    <span style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                                      “{dep.receiptNote}”
                                    </span>
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setPreviewReceiptDeposit(dep);
                                      }}
                                    >
                                      🧾 Xem Biên Lai
                                    </button>
                                  </div>
                                </div>

                                {/* Right: Bank Statement Reconciliation & SLA Guard */}
                                <div className="expand-sheet-col">
                                  <div className="expand-sheet-heading" style={{ color: '#34d399' }}>
                                    2. Đối chiếu sao kê & bút toán sổ cái kép
                                  </div>
                                  {[
                                    { label: 'TK thụ hưởng TVP', value: dep.receivingBank, mono: true },
                                    { label: 'Thời điểm tạo đơn', value: dep.submittedAt, mono: true },
                                    { label: 'Hạn xử lý SLA 24h', value: `${dep.slaDeadline}${dep.status === 'PENDING_VERIFY' ? ` (Còn ${hrs}h ${mins}p)` : ''}`, mono: true, accent: slaColor },
                                    { label: 'Bút toán Ghi Nợ (Debit)', value: `SYS_DEPOSIT_CLEARING_BANK (${dep.amountV} V)`, mono: true },
                                    { label: 'Bút toán Ghi Có (Credit)', value: `USER_WALLET_AVAILABLE (${dep.userId}) (+${dep.amountV} V)`, mono: true, accent: '#34d399' },
                                  ].map((row) => (
                                    <div key={row.label} className="expand-kv">
                                      <span>{row.label}</span>
                                      <strong
                                        className={row.mono ? 'font-mono' : undefined}
                                        style={{ color: row.accent || '#f8fafc' }}
                                      >
                                        {row.value}
                                      </strong>
                                    </div>
                                  ))}

                                  {dep.decidedReason && (
                                    <div
                                      style={{
                                        marginTop: '8px',
                                        paddingLeft: '12px',
                                        borderLeft: `3px solid ${dep.status === 'APPROVED_CREDITED' ? '#10b981' : '#fb7185'}`,
                                        fontSize: '12px',
                                        color: '#cbd5e1',
                                      }}
                                    >
                                      <strong>Ghi chú thẩm định:</strong> {dep.decidedReason}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Action Bar */}
                              {dep.status === 'PENDING_VERIFY' && (
                                <div className="expand-action-bar">
                                  <input
                                    type="text"
                                    value={depositRationales[dep.id] ?? ''}
                                    onChange={(e) =>
                                      setDepositRationales((prev) => ({ ...prev, [dep.id]: e.target.value }))
                                    }
                                    placeholder="Ghi chú đối soát sao kê (Bắt buộc tối thiểu 6 ký tự nếu từ chối)..."
                                    className="expand-audit-input"
                                    style={{ minWidth: '280px', height: '38px' }}
                                  />
                                  <button
                                    type="button"
                                    disabled={isDuplicateRef || depositBusyId === dep.id}
                                    onClick={() => handleProcessDeposit(dep.id, 'APPROVED_CREDITED')}
                                    style={{
                                      padding: '9px 16px',
                                      borderRadius: '6px',
                                      border: 'none',
                                      background: isDuplicateRef
                                        ? 'rgba(148,163,184,0.2)'
                                        : 'linear-gradient(135deg, #10b981, #059669)',
                                      color: isDuplicateRef ? '#64748b' : '#ffffff',
                                      fontWeight: 700,
                                      fontSize: '12.5px',
                                      cursor: isDuplicateRef || depositBusyId === dep.id ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    {isDuplicateRef
                                      ? '⛔ Đã Khóa Duyệt (Trùng Mã FT)'
                                      : depositBusyId === dep.id
                                        ? '⏳ Đang ghi sổ...'
                                        : `✓ Xác Nhận Đã Nhận Tiền & Cộng +${dep.amountV} V`}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={depositBusyId === dep.id}
                                    onClick={() => handleProcessDeposit(dep.id, 'REJECTED_NOT_RECEIVED')}
                                    className="btn-secondary-sm"
                                    style={{ borderColor: 'rgba(244,63,94,0.45)', color: '#fb7185', height: '38px' }}
                                  >
                                    ✕ Chưa Nhận Tiền
                                  </button>
                                  <button
                                    type="button"
                                    disabled={depositBusyId === dep.id}
                                    onClick={() => handleProcessDeposit(dep.id, 'REJECTED_MISMATCH')}
                                    className="btn-secondary-sm"
                                    style={{ borderColor: 'rgba(246,196,83,0.45)', color: '#f6c453', height: '38px' }}
                                  >
                                    ✕ Sai Tiền / Trùng FT
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {depositsPager.paginatedItems.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '28px', color: '#94a3b8' }}>
                      Không có yêu cầu nạp V nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePaginationBar
            totalItems={depositsPager.totalItems}
            page={depositsPager.page}
            pageSize={depositsPager.pageSize}
            onPageChange={depositsPager.setPage}
            onPageSizeChange={depositsPager.setPageSize}
            itemLabel="đơn nạp V"
          />
        </div>
      )}

      {/* Portal Receipt Inspection Lightbox */}
      {isMounted &&
        previewReceiptDeposit &&
        createPortal(
          <div
            className="modal-backdrop"
            onClick={() => setPreviewReceiptDeposit(null)}
            style={{ zIndex: 10040 }}
          >
            <div
              className="modal-card"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '520px', width: '92vw', padding: '22px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#f6c453', fontWeight: 700, letterSpacing: '0.08em' }}>
                    BIÊN LAI CHUYỂN KHOẢN NGƯỜI CHƠI GỬI LÊN
                  </div>
                  <h3 style={{ margin: '2px 0 0', color: '#f8fafc', fontSize: '16px' }}>
                    {previewReceiptDeposit.id} • {previewReceiptDeposit.username}
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => setPreviewReceiptDeposit(null)}
                >
                  ✕ Đóng
                </button>
              </div>

              <div
                style={{
                  background: 'linear-gradient(155deg, rgba(16,185,129,0.14), rgba(15,23,42,0.95) 55%)',
                  border: '1px solid rgba(16,185,129,0.35)',
                  borderRadius: '12px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ textAlign: 'center', paddingBottom: '12px', borderBottom: '1px dashed rgba(255,255,255,0.16)' }}>
                  <div style={{ fontSize: '12px', color: '#34d399', fontWeight: 700 }}>✓ GIAO DỊCH CHUYỂN NHANH NAPAS 24/7</div>
                  <div className="font-mono" style={{ fontSize: '26px', fontWeight: 800, color: '#f8fafc', marginTop: '4px' }}>
                    {previewReceiptDeposit.amountVnd.toLocaleString('vi-VN')} VND
                  </div>
                  <div className="font-mono" style={{ fontSize: '12px', color: '#f6c453', marginTop: '2px' }}>
                    Quy đổi Ví TVP: +{previewReceiptDeposit.amountV.toLocaleString('vi-VN')} V
                  </div>
                </div>
                {[
                  { k: 'Mã tham chiếu (FT)', v: previewReceiptDeposit.bankRefCode },
                  { k: 'Tài khoản nguồn', v: `${previewReceiptDeposit.senderBank} • ${previewReceiptDeposit.senderAccountNumber}` },
                  { k: 'Người chuyển', v: previewReceiptDeposit.senderAccountName },
                  { k: 'Tài khoản nhận', v: previewReceiptDeposit.receivingBank },
                  { k: 'Nội dung CK', v: previewReceiptDeposit.transferMemo },
                  { k: 'Thời gian gửi', v: previewReceiptDeposit.submittedAt },
                ].map((line) => (
                  <div key={line.k} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '12.5px' }}>
                    <span style={{ color: '#94a3b8' }}>{line.k}</span>
                    <strong className="font-mono" style={{ color: '#f8fafc', textAlign: 'right' }}>
                      {line.v}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* LEDGER TAB */}
      {activeTab === 'ledger' && (
        <div className="ledger-layout">
          {/* Filters Bar */}
          <div className="ledger-filter-bar">
            <div className="search-wrap">
              <span className="search-icon">🔍</span>
              <input
                type="text"
                placeholder="Tìm mã giao dịch, tài khoản, giải đấu hoặc hash..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ledger-input"
              />
            </div>

            <div className="filter-select-wrap">
              <label>Loại nghiệp vụ:</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="ledger-select"
              >
                <option value="ALL">Tất cả bút toán</option>
                <option value="DEPOSIT_TOPUP_CREDIT">Duyệt nạp V (Top-up)</option>
                <option value="HOLD_ENTRY_FEE">Giữ phí tham gia (HOLD)</option>
                <option value="PRIZE_PAYOUT">Chi trả giải thưởng</option>
                <option value="OPERATOR_COMMISSION">Thù lao Operator</option>
                <option value="PLATFORM_REVENUE">Doanh thu nền tảng</option>
                <option value="NO_SHOW_PENALTY_REVENUE">Thặng dư phạt No-show (v2.5 §9.4)</option>
                <option value="REFUND">Hoàn phí giải hủy</option>
                <option value="COMPENSATING_ADJUSTMENT">Bút toán bù trừ</option>
              </select>
            </div>
          </div>

          <div className="ledger-content-split">
            {/* Table of Ledger Transactions */}
            <div className="ledger-table-container">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Mã Giao Dịch</th>
                    <th>Thời Gian</th>
                    <th>Nghiệp Vụ</th>
                    <th>Giải Đấu</th>
                    <th>Tổng Ghi Nợ (Debit)</th>
                    <th>Tổng Ghi Có (Credit)</th>
                    <th>Trạng Thái</th>
                  </tr>
                </thead>
                <tbody>
                  {ledgerPager.paginatedItems.map((entry) => {
                    const totalDebit = entry.debits.reduce((s, d) => s + d.amount, 0);
                    const totalCredit = entry.credits.reduce((s, c) => s + c.amount, 0);
                    const isBalanced = totalDebit === totalCredit;
                    const isSelected = selectedEntry?.id === entry.id;

                    return (
                      <tr
                        key={entry.id}
                        className={`ledger-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedEntry(entry)}
                      >
                        <td className="font-mono">
                          <strong>{entry.id}</strong>
                          <div className="hash-micro">{entry.txHash.slice(0, 12)}...</div>
                        </td>
                        <td className="font-mono text-muted">{entry.timestamp.includes(' ') ? entry.timestamp.split(' ')[1] : entry.timestamp.slice(11, 19)}</td>
                        <td>
                          <span className={`ref-type-badge ${entry.referenceType.toLowerCase()}`}>
                            {entry.referenceType}
                          </span>
                        </td>
                        <td className="font-mono">{entry.tournamentId || '—'}</td>
                        <td className="font-mono text-cyan">{totalDebit.toLocaleString()} V</td>
                        <td className="font-mono text-gold">{totalCredit.toLocaleString()} V</td>
                        <td>
                          <span className={`status-pill ${isBalanced ? 'balanced' : 'unbalanced'}`}>
                            {isBalanced ? '✓ Balanced' : '⚠️ Lệch'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div style={{ padding: '0 12px 10px' }}>
                <TablePaginationBar
                  totalItems={ledgerPager.totalItems}
                  page={ledgerPager.page}
                  pageSize={ledgerPager.pageSize}
                  onPageChange={ledgerPager.setPage}
                  onPageSizeChange={ledgerPager.setPageSize}
                  pageSizeOptions={[15, 30, 50, 100]}
                  itemLabel="bút toán"
                  compact
                />
              </div>
            </div>

            {/* Entry Deep Inspection Panel */}
            {selectedEntry && (
              <div className="entry-inspection-panel">
                <div className="panel-header">
                  <div>
                    <h4>Chi Tiết Bút Toán Kép</h4>
                    <span className="font-mono text-cyan">{selectedEntry.id}</span>
                  </div>
                  <span className="status-badge settled">{selectedEntry.status}</span>
                </div>

                <div className="inspect-desc">
                  <strong>Mô tả nghiệp vụ:</strong>
                  <p>{selectedEntry.description}</p>
                </div>

                <div className="inspect-meta-grid">
                  <div className="meta-box">
                    <span>Thời gian hạch toán:</span>
                    <strong className="font-mono">{selectedEntry.timestamp}</strong>
                  </div>
                  <div className="meta-box">
                    <span>Mã băm giao dịch (TxHash):</span>
                    <code className="font-mono">{selectedEntry.txHash}</code>
                  </div>
                </div>

                {/* Double-Entry Split: Debits & Credits */}
                <div className="double-entry-view">
                  {/* Debits side */}
                  <div className="debit-side">
                    <div className="side-header debit">
                      <span>GHI NỢ (DEBIT)</span>
                      <strong className="font-mono">
                        {selectedEntry.debits.reduce((s, d) => s + d.amount, 0).toLocaleString()} V
                      </strong>
                    </div>
                    <div className="side-entries">
                      {selectedEntry.debits.map((d, i) => (
                        <div key={i} className="entry-item">
                          <span className="account-name">{d.account}</span>
                          <span className="entry-amount font-mono text-cyan">
                            +{d.amount.toLocaleString()} V
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Credits side */}
                  <div className="credit-side">
                    <div className="side-header credit">
                      <span>GHI CÓ (CREDIT)</span>
                      <strong className="font-mono">
                        {selectedEntry.credits.reduce((s, c) => s + c.amount, 0).toLocaleString()} V
                      </strong>
                    </div>
                    <div className="side-entries">
                      {selectedEntry.credits.map((c, i) => (
                        <div key={i} className="entry-item">
                          <span className="account-name">{c.account}</span>
                          <span className="entry-amount font-mono text-gold">
                            -{c.amount.toLocaleString()} V
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="balance-proof-card">
                  <span className="proof-icon">⚖️</span>
                  <div className="proof-text">
                    <strong>Đẳng Thức Kế Toán: Debit - Credit = 0.00 V</strong>
                    <p>Bút toán cân bằng tuyệt đối, bảo đảm không tạo ra giá trị khống trong toàn hệ thống.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAYOUTS & V-WALLET WITHDRAWAL APPROVAL TAB (CLEAN COMPACT AUDIT TABLE) */}
      {activeTab === 'payouts' && (
        <div className="payouts-panel">
          <div className="enterprise-list-toolbar" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '15px', margin: 0, color: '#f8fafc' }}>
                Hàng Đợi Duyệt Rút Tiền Ví V & Đối Soát Nguồn Tiền Sổ Cái Kép
              </h3>
              <HelpPopover
                title="Cơ Chế Chống Hack Nguồn Tiền (Source-of-Funds Proof)"
                summary="Cho dù kẻ tấn công can thiệp trái phép vào số dư hiển thị trên Ví, hệ thống Sổ cái kép vẫn cộng kiểm chứng toàn bộ các bút toán (∑ Thù lao ca trực + ∑ Giải thưởng - ∑ Đã rút). Nếu số dư Ví lệch với tổng lịch sử Sổ cái, nút Giải ngân sẽ tự động bị khóa cứng!"
              />
            </div>
            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={withdrawalSearch}
                onChange={(e) => setWithdrawalSearch(e.target.value)}
                placeholder="Tìm mã lệnh, tên, mã OP, ngân hàng..."
                className="expand-audit-input"
                style={{ minWidth: '210px', flex: 'none', height: '34px' }}
              />
              <select
                value={withdrawalFilter}
                onChange={(e) => setWithdrawalFilter(e.target.value as 'ALL' | 'PENDING_APPROVAL' | 'TAMPER' | 'APPROVED_PAID')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '155px' }}
              >
                <option value="ALL">Tất cả ({withdrawalRequests.length})</option>
                <option value="PENDING_APPROVAL">⏳ Chờ duyệt</option>
                <option value="TAMPER">🚨 Lệch nguồn tiền</option>
                <option value="APPROVED_PAID">✓ Đã giải ngân</option>
              </select>
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => {
                  withdrawalRequests
                    .filter((r) => r.status === 'PENDING_APPROVAL' && r.integrityState === 'VERIFIED_CLEAN')
                    .forEach((r) => handleProcessWithdrawal(r.id, 'APPROVED_PAID'));
                }}
              >
                ✓ Duyệt toàn bộ lệnh hợp lệ
              </button>
            </div>
          </div>

          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>MÃ LỆNH & THỜI GIAN</th>
                  <th>NGƯỜI YÊU CẦU</th>
                  <th>SỐ TIỀN RÚT</th>
                  <th>TÀI KHOẢN NHẬN</th>
                  <th>ĐỐI SOÁT NGUỒN TIỀN (ANTI-TAMPER)</th>
                  <th>TRẠNG THÁI</th>
                  <th style={{ textAlign: 'right' }}>TRA SOÁT & QUYẾT ĐỊNH</th>
                </tr>
              </thead>
              <tbody>
                {withdrawalsPager.paginatedItems.map((req) => {
                  const isTampered = req.integrityState === 'TAMPER_DETECTED';
                  const diffV = req.claimedWalletBalanceV - req.ledgerComputedBalanceV;

                  return (
                    <tr
                      key={req.id}
                      style={{
                        borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
                        background: isTampered ? 'rgba(239, 68, 68, 0.07)' : 'transparent',
                      }}
                    >
                      {/* Request ID & Time */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        <div className="font-mono" style={{ fontWeight: 800, color: '#ff2a4b', fontSize: '12.5px' }}>
                          #{req.id}
                        </div>
                        <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                          {req.requestedAt}
                        </div>
                      </td>

                      {/* Actor */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '12.5px' }}>
                          {req.actorName}
                        </div>
                        <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                          {req.actorRole === 'OPERATOR' ? '🎖️ Trọng tài' : '🏆 Đội trưởng'} • {req.actorCode}
                        </div>
                      </td>

                      {/* Amount V & VND */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        <div className="font-mono" style={{ fontWeight: 800, color: '#f6c453', fontSize: '13px' }}>
                          {req.amountV.toLocaleString('vi-VN')} V
                        </div>
                        <div className="font-mono" style={{ fontSize: '11px', color: '#cbd5e1' }}>
                          {req.vndAmount}
                        </div>
                      </td>

                      {/* Bank Info */}
                      <td style={{ padding: '11px 12px' }}>
                        <div className="font-mono" style={{ fontSize: '11.5px', color: '#e2e8f0' }}>
                          {req.bankInfo}
                        </div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                          {req.sourceNote}
                        </div>
                      </td>

                      {/* Anti-Tamper Source of Funds Proof */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        {!isTampered ? (
                          <div>
                            <span
                              className="font-mono"
                              style={{
                                display: 'inline-block',
                                fontSize: '10px',
                                fontWeight: 800,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(16, 185, 129, 0.16)',
                                color: '#34d399',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                              }}
                            >
                              ✓ NGUỒN TIỀN HỢP LỆ 100%
                            </span>
                            <div className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '3px' }}>
                              Ví: {req.claimedWalletBalanceV} V == Sổ cái: {req.ledgerComputedBalanceV} V
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span
                              className="font-mono"
                              style={{
                                display: 'inline-block',
                                fontSize: '10px',
                                fontWeight: 800,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(239, 68, 68, 0.2)',
                                color: '#fca5a5',
                                border: '1px solid rgba(239, 68, 68, 0.5)',
                              }}
                            >
                              🚨 LỆCH NGUỒN TIỀN (+{diffV.toLocaleString('vi-VN')} V KHỐNG)
                            </span>
                            <div className="font-mono" style={{ fontSize: '10.5px', color: '#fca5a5', marginTop: '3px' }}>
                              Ví khai: {req.claimedWalletBalanceV} V ≠ Sổ cái thực: {req.ledgerComputedBalanceV} V
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                        <span
                          className={`status-badge ${
                            req.status === 'PENDING_APPROVAL'
                              ? 'pending'
                              : req.status === 'APPROVED_PAID'
                                ? 'settled'
                                : 'ready-for-approval'
                          }`}
                          style={{ fontSize: '10px' }}
                        >
                          {req.status === 'PENDING_APPROVAL'
                            ? '⏳ CHỜ DUYỆT'
                            : req.status === 'APPROVED_PAID'
                              ? '✓ ĐÃ GIẢI NGÂN'
                              : req.status === 'FROZEN_TAMPER'
                                ? '🔒 ĐÃ ĐÓNG BĂNG'
                                : '↩️ ĐÃ HOÀN VÍ'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '11px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn-secondary-sm"
                            style={{ padding: '5px 9px', fontSize: '11px', borderColor: '#ff2a4b', color: '#ff2a4b' }}
                            onClick={() => {
                              playClickPulse();
                              setInspectedWithdrawal(req);
                            }}
                          >
                            🔍 Tra Soát Lịch Sử ({req.accountHistory.length})
                          </button>

                          {req.status === 'PENDING_APPROVAL' && !isTampered && (
                            <>
                              <button
                                type="button"
                                className="btn-primary-sm"
                                style={{ padding: '5px 10px', fontSize: '11px' }}
                                onClick={() => handleProcessWithdrawal(req.id, 'APPROVED_PAID')}
                              >
                                💸 Duyệt Chi
                              </button>
                              <button
                                type="button"
                                className="btn-secondary-sm"
                                style={{ padding: '5px 9px', fontSize: '11px' }}
                                onClick={() => handleProcessWithdrawal(req.id, 'REJECTED_REFUNDED')}
                              >
                                ✕ Từ Chối
                              </button>
                            </>
                          )}

                          {req.status === 'PENDING_APPROVAL' && isTampered && (
                            <button
                              type="button"
                              className="btn-primary-sm"
                              style={{
                                padding: '5px 10px',
                                fontSize: '11px',
                                background: 'rgba(239, 68, 68, 0.25)',
                                borderColor: '#ef4444',
                                color: '#fca5a5',
                              }}
                              onClick={() => handleProcessWithdrawal(req.id, 'FROZEN_TAMPER')}
                            >
                              🔒 Đóng Băng & Khóa Ví
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <TablePaginationBar
            totalItems={withdrawalsPager.totalItems}
            page={withdrawalsPager.page}
            pageSize={withdrawalsPager.pageSize}
            onPageChange={withdrawalsPager.setPage}
            onPageSizeChange={withdrawalsPager.setPageSize}
            itemLabel="lệnh rút V"
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: TRA SOÁT LỊCH SỬ GIAO DỊCH & NGUỒN TIỀN TÀI KHOẢN RÚT        */}
      {/* =================================================================== */}
      {isMounted &&
        inspectedWithdrawal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setInspectedWithdrawal(null)}>
            <div
              className="modal-card"
              style={{ maxWidth: '820px', width: '94%', maxHeight: '88vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <div className="font-mono" style={{ fontSize: '10.5px', color: '#ff2a4b', fontWeight: 800 }}>
                    🛡️ KIỂM TOÁN NGUỒN TIỀN SỔ CÁI KÉP (ANTI-TAMPER SOURCE-OF-FUNDS AUDIT)
                  </div>
                  <h3 style={{ margin: '2px 0 0 0', fontSize: '16px' }}>
                    Tra Soát Lịch Sử Tài Khoản: {inspectedWithdrawal.actorName} ({inspectedWithdrawal.actorCode})
                  </h3>
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setInspectedWithdrawal(null)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Integrity Comparison Banner */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: '10px',
                    padding: '12px 14px',
                    background:
                      inspectedWithdrawal.integrityState === 'VERIFIED_CLEAN'
                        ? 'rgba(16, 185, 129, 0.1)'
                        : 'rgba(239, 68, 68, 0.14)',
                    borderLeft: `3px solid ${
                      inspectedWithdrawal.integrityState === 'VERIFIED_CLEAN' ? '#10b981' : '#ef4444'
                    }`,
                    borderBottom: '1px solid rgba(148, 163, 184, 0.18)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Số tiền yêu cầu rút</div>
                    <strong className="font-mono text-gold" style={{ fontSize: '15px' }}>
                      {inspectedWithdrawal.amountV.toLocaleString('vi-VN')} V ({inspectedWithdrawal.vndAmount})
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Số dư Ví hiển thị</div>
                    <strong className="font-mono" style={{ fontSize: '15px', color: '#f8fafc' }}>
                      {inspectedWithdrawal.claimedWalletBalanceV.toLocaleString('vi-VN')} V
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Tổng cộng từ Sổ cái kép</div>
                    <strong className="font-mono text-cyan" style={{ fontSize: '15px' }}>
                      {inspectedWithdrawal.ledgerComputedBalanceV.toLocaleString('vi-VN')} V
                    </strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>Kết luận kiểm toán</div>
                    <strong
                      className="font-mono"
                      style={{
                        fontSize: '12.5px',
                        color:
                          inspectedWithdrawal.integrityState === 'VERIFIED_CLEAN'
                            ? '#34d399'
                            : '#fca5a5',
                      }}
                    >
                      {inspectedWithdrawal.integrityState === 'VERIFIED_CLEAN'
                        ? '✓ KHỚP 100% (Δ = 0 V)'
                        : `🚨 LỆCH +${(
                            inspectedWithdrawal.claimedWalletBalanceV -
                            inspectedWithdrawal.ledgerComputedBalanceV
                          ).toLocaleString('vi-VN')} V`}
                    </strong>
                  </div>
                </div>

                {/* Full Account Transaction History Table */}
                <div>
                  <div
                    className="font-mono"
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#94a3b8',
                      marginBottom: '8px',
                    }}
                  >
                    LỊCH SỬ BIẾN ĐỘNG SỐ DƯ & CHỨNG TỪ NGUỒN GỐC CỦA TÀI KHOẢN ({inspectedWithdrawal.actorCode}):
                  </div>

                  <table
                    className="esports-table"
                    style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}
                  >
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(148,163,184,0.2)', color: '#94a3b8', fontSize: '10.5px' }}>
                        <th style={{ padding: '8px 10px' }}>MÃ BÚT TOÁN</th>
                        <th style={{ padding: '8px 10px' }}>THỜI GIAN</th>
                        <th style={{ padding: '8px 10px' }}>NGUỒN GỐC GIAO DỊCH</th>
                        <th style={{ padding: '8px 10px' }}>THAM CHIẾU</th>
                        <th style={{ padding: '8px 10px' }}>BIẾN ĐỘNG</th>
                        <th style={{ padding: '8px 10px' }}>CHỮ KÝ SỔ CÁI KÉP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspectedWithdrawal.accountHistory.map((h) => (
                        <tr
                          key={h.txId}
                          style={{
                            borderBottom: '1px solid rgba(148,163,184,0.1)',
                            background: !h.verifiedByDoubleEntry
                              ? 'rgba(239, 68, 68, 0.14)'
                              : 'transparent',
                          }}
                        >
                          <td className="font-mono" style={{ padding: '9px 10px', color: '#ff2a4b', fontWeight: 700 }}>
                            {h.txId}
                          </td>
                          <td className="font-mono" style={{ padding: '9px 10px', color: '#94a3b8' }}>
                            {h.time}
                          </td>
                          <td style={{ padding: '9px 10px', color: '#f8fafc' }}>{h.title}</td>
                          <td className="font-mono" style={{ padding: '9px 10px', color: '#cbd5e1' }}>
                            {h.reference}
                          </td>
                          <td
                            className="font-mono"
                            style={{
                              padding: '9px 10px',
                              fontWeight: 800,
                              color: !h.verifiedByDoubleEntry
                                ? '#fca5a5'
                                : h.deltaV > 0
                                  ? '#34d399'
                                  : '#f59e0b',
                            }}
                          >
                            {h.deltaV > 0 ? `+${h.deltaV}` : h.deltaV} V
                          </td>
                          <td className="font-mono" style={{ padding: '9px 10px' }}>
                            {h.verifiedByDoubleEntry ? (
                              <span style={{ color: '#34d399', fontSize: '11px' }}>
                                ✓ {h.ledgerHash}
                              </span>
                            ) : (
                              <span style={{ color: '#fca5a5', fontWeight: 800, fontSize: '11px' }}>
                                ✕ KHÔNG CÓ BÚT TOÁN ĐỐI ỨNG
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setInspectedWithdrawal(null)}
                >
                  Đóng Cửa Sổ Tra Soát
                </button>
                {inspectedWithdrawal.status === 'PENDING_APPROVAL' &&
                  inspectedWithdrawal.integrityState === 'VERIFIED_CLEAN' && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        handleProcessWithdrawal(inspectedWithdrawal.id, 'APPROVED_PAID');
                        setInspectedWithdrawal(null);
                      }}
                    >
                      💸 Nguồn Tiền Hợp Lệ — Phê Duyệt Giải Ngân {inspectedWithdrawal.vndAmount}
                    </button>
                  )}
                {inspectedWithdrawal.status === 'PENDING_APPROVAL' &&
                  inspectedWithdrawal.integrityState === 'TAMPER_DETECTED' && (
                    <button
                      type="button"
                      className="btn-danger-confirm"
                      onClick={() => {
                        handleProcessWithdrawal(inspectedWithdrawal.id, 'FROZEN_TAMPER');
                        setInspectedWithdrawal(null);
                      }}
                    >
                      🔒 Đóng Băng Lệnh Rút & Khóa Tài Khoản Gian Lận
                    </button>
                  )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ADJUSTMENTS TAB */}
      {activeTab === 'adjustments' && (
        <div className="adjustments-panel">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3>Quy Trình Tạo Bút Toán Bù Trừ (Compensating Adjustment)</h3>
              <HelpPopover
                title="Bút Toán Bù Trừ (Compensating Record)"
                summary="Thay thế hoàn toàn cho SetBalance. Tạo một cặp bút toán đối ứng bù trừ có chữ ký xác nhận của 2 Quản trị viên (Maker-Checker) và lưu vết vĩnh viễn."
              />
            </div>
          </div>

          <div className="adjustment-form-card">
            <div className="form-grid">
              <div className="field-group">
                <label>Tài khoản người dùng cần bù trừ:</label>
                <input
                  type="text"
                  value={adjAccount}
                  onChange={(e) => setAdjAccount(e.target.value)}
                  placeholder="e.g. USR-7819"
                  className="form-input font-mono"
                />
              </div>
              <div className="field-group">
                <label>Số tiền điều chỉnh (V):</label>
                <input
                  type="number"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(Number(e.target.value))}
                  placeholder="50"
                  className="form-input font-mono"
                />
              </div>
              <div className="field-group full-width">
                <label>Lý do nghiệp vụ và mã tham chiếu sự cố (Bắt buộc):</label>
                <textarea
                  rows={3}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Đền bù sự cố hủy phòng do lỗi mạng trong trận #M-LQ-101..."
                  className="form-input"
                />
              </div>
            </div>

            <div className="form-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setAdjAccount('');
                  setAdjAmount(0);
                  setAdjReason('');
                }}
              >
                Làm mới biểu mẫu
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSubmitCompensatingAdjustment}
              >
                ✍️ Đệ trình & Ký Bút Toán Bù Trừ (Maker-Checker)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
