'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  adminApi,
  adminFetchJson,
  fetchAdminDbSync,
} from '../../lib/api-client';
import { RadarChart, DonutChart, BarChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import {
  PrestigeAvatarFrame,
  getOperatorFrameKeyByTier,
  getOperatorSealByTier,
} from '../common/PrestigeAvatarFrame';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';

// --- DATA TYPES ---
export type OperatorTier = 'GOLD' | 'SILVER' | 'BRONZE' | 'PROBATION';
export type OperatorStatus = 'ACTIVE' | 'PENDING_ONBOARDING' | 'SUSPENDED';
export type OperatorDutyState = 'ONLINE' | 'AWAY' | 'DND';

export interface OperatorRecord {
  id: string;
  name: string;
  callsign: string;
  avatarInitials: string;
  kycStatus: 'VERIFIED' | 'PENDING' | 'REJECTED';
  ageVerified: boolean;
  vWalletBalance: number;
  bankDestination: string;
  dutyState: OperatorDutyState;
  activeShiftLabel: string;
  gameUids: { lq: string; ff: string; wr: string };
  tier: OperatorTier;
  status: OperatorStatus;
  reliabilityRate: number;
  ratingScore: number;
  reviewCount: number;
  completedTournaments: number;
  certifications: string[];
  hasPendingExam?: boolean;
  probationNotes?: string;
  sanctionHistory: number;
}

export type ReviewModerationStatus =
  | 'PENDING_PROPOSAL'
  | 'PENDING_CHECKER'
  | 'RESOLVED_KEPT'
  | 'RESOLVED_HIDDEN'
  | 'RESOLVED_SANCTIONED';

export interface FlaggedReviewCase {
  id: string;
  reviewId: string;
  operatorId: string;
  operatorName: string;
  participantId: string;
  participantName: string;
  participantTeam: string;
  tournamentTitle: string;
  rating: number;
  reviewComment: string;
  reportReason: string;
  reportedAt: string;
  status: ReviewModerationStatus;
  evidenceHash: string;
  makerAdmin?: string;
  makerAction?: 'KEEP_PUBLIC' | 'HIDE_REVIEW' | 'HIDE_AND_SANCTION';
  makerRationale?: string;
  checkerAdmin?: string;
  checkerResolvedAt?: string;
}

// --- INITIAL MOCK DATA SYNCHRONIZED WITH OPERATOR_WEB PROFILE ---
const INITIAL_OPERATORS: OperatorRecord[] = [
  {
    id: 'OP-VN-089',
    name: 'Hoàng Nam',
    callsign: 'Alex_Ref',
    avatarInitials: 'HN',
    kycStatus: 'VERIFIED',
    ageVerified: true,
    vWalletBalance: 1280,
    bankDestination: 'Vietcombank •••• 8890',
    dutyState: 'ONLINE',
    activeShiftLabel: 'Đang trực #INST-LQ-101 (Liên Quân 16 Đội)',
    gameUids: {
      lq: 'LQ_REF_882901',
      ff: 'FF_REF_551920',
      wr: 'WR_REF_990112',
    },
    tier: 'SILVER',
    status: 'ACTIVE',
    reliabilityRate: 98.5,
    ratingScore: 4.9,
    reviewCount: 38,
    completedTournaments: 45,
    certifications: [
      'Liên Quân Mobile 5v5 (1 Ván Quyết Định)',
      'Tốc Chiến 5v5 (Competitive)',
      'Battle Royale 52 Tuyển Thủ (Chờ duyệt sát hạch)',
    ],
    hasPendingExam: true,
    sanctionHistory: 0,
  },
  {
    id: 'OP-8801',
    name: 'Nguyễn Tuấn Minh',
    callsign: 'Minh_Arbiter',
    avatarInitials: 'TM',
    kycStatus: 'VERIFIED',
    ageVerified: true,
    vWalletBalance: 2450,
    bankDestination: 'Techcombank •••• 4512',
    dutyState: 'ONLINE',
    activeShiftLabel: 'Đang trực #INST-FF-044 (Battle Royale 52 Người)',
    gameUids: {
      lq: 'LQ_REF_102931',
      ff: 'FF_REF_778120',
      wr: 'WR_REF_441029',
    },
    tier: 'GOLD',
    status: 'ACTIVE',
    reliabilityRate: 99.4,
    ratingScore: 4.9,
    reviewCount: 48,
    completedTournaments: 48,
    certifications: [
      'Liên Quân Mobile 5v5 (Chuyên sâu)',
      'Battle Royale 52 Tuyển Thủ (Certified)',
    ],
    sanctionHistory: 0,
  },
  {
    id: 'OP-8802',
    name: 'Trần Hoàng Long',
    callsign: 'Long_Enforcer',
    avatarInitials: 'HL',
    kycStatus: 'VERIFIED',
    ageVerified: true,
    vWalletBalance: 640,
    bankDestination: 'Ví MoMo •••• 0918',
    dutyState: 'AWAY',
    activeShiftLabel: 'Tạm nghỉ giữa ca (Chờ ca 21:30)',
    gameUids: {
      lq: 'LQ_REF_331902',
      ff: 'FF_REF_910294',
      wr: '—',
    },
    tier: 'SILVER',
    status: 'ACTIVE',
    reliabilityRate: 97.2,
    ratingScore: 4.7,
    reviewCount: 22,
    completedTournaments: 24,
    certifications: ['Battle Royale 52 Tuyển Thủ', 'PUBG Mobile Sinh Tồn'],
    sanctionHistory: 0,
  },
  {
    id: 'OP-8804',
    name: 'Phạm Đức Duy',
    callsign: 'Duy_Rookie',
    avatarInitials: 'DD',
    kycStatus: 'PENDING',
    ageVerified: false,
    vWalletBalance: 0,
    bankDestination: 'MB Bank •••• 1104',
    dutyState: 'DND',
    activeShiftLabel: 'Chờ Admin phê duyệt KYC & Sát hạch',
    gameUids: {
      lq: 'LQ_REF_660129',
      ff: 'FF_REF_660130',
      wr: '—',
    },
    tier: 'PROBATION',
    status: 'PENDING_ONBOARDING',
    reliabilityRate: 100.0,
    ratingScore: 5.0,
    reviewCount: 0,
    completedTournaments: 0,
    certifications: ['Battle Royale 52 Tuyển Thủ (Đang thi sát hạch)'],
    hasPendingExam: true,
    probationNotes: 'Chờ đối soát CCCD chip điện tử và duyệt bài sát hạch thực hành.',
    sanctionHistory: 0,
  },
];

const INITIAL_FLAGGED_REVIEWS: FlaggedReviewCase[] = [
  {
    id: 'MOD-REV-2026-01',
    reviewId: 'rev-03',
    operatorId: 'OP-VN-089',
    operatorName: 'Hoàng Nam (Alex_Ref)',
    participantId: 'USR-9022',
    participantName: 'ToxicGamer#9999',
    participantTeam: 'Rogue Squad',
    tournamentTitle: 'Arena of Glory Pre-Season',
    rating: 1,
    reviewComment:
      'Trọng tài xử ép đội chúng tôi khi xử thua vì lỗi không check-in đúng giờ. Không thể chấp nhận được!',
    reportReason:
      'Đội Rogue Squad quá hạn check-in T-15m và Trọng tài đã thực hiện đủ 3 lần gọi No-Show (T-20m, T-10m, T-5m) theo đúng quy chuẩn v2.5.',
    reportedAt: '16/10/2026 19:30',
    status: 'PENDING_CHECKER',
    evidenceHash: '0x8f2d4e81a9c3b7024519faec912401',
    makerAdmin: 'Mod_Linh (Maker)',
    makerAction: 'HIDE_REVIEW',
    makerRationale:
      'Đã thẩm định nhật ký 3 lần gọi No-Show và log Nhóm Chat Kín trận đấu: Phán quyết của Trọng tài Hoàng Nam chuẩn xác 100%. Đánh giá mang tính trả thù.',
  },
  {
    id: 'MOD-REV-2026-02',
    reviewId: 'rev-04',
    operatorId: 'OP-8802',
    operatorName: 'Trần Hoàng Long (Long_Enforcer)',
    participantId: 'USR-8811',
    participantName: 'ViperSniper',
    participantTeam: 'Shadow Wolves',
    tournamentTitle: 'Clash of Titans - Weekly #02',
    rating: 2,
    reviewComment:
      'Trọng tài phát mã phòng vào Nhóm Chat Kín hơi trễ 4 phút làm cả đội sốt ruột.',
    reportReason:
      'Khiếu nại cho rằng Trọng tài đang xử lý tranh chấp ảnh kết quả ở nhánh trước nên phát phòng trễ 4 phút.',
    reportedAt: '18/10/2026 21:15',
    status: 'PENDING_PROPOSAL',
    evidenceHash: '0x43ff8129ac9034e891001bc2100877',
  },
];

export type OperatorApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED';

export interface OperatorApplicationRecord {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  avatarInitials: string;
  dob: string;
  email: string;
  phone: string;
  citizenIdNumber: string;
  gender: 'Nam' | 'Nữ' | 'Khác';
  nationality: string;
  permanentAddress: string;
  idIssueDate: string;
  idIssuedBy: string;
  payoutBankName: string;
  payoutAccountNumber: string;
  payoutAccountHolder: string;
  operatorCodeVersion: string;
  portraitPhotoUrl?: string | null;
  kycVerified: boolean;
  fairPlayScore: number;
  penaltyDebtV: number;
  sanctionCount: number;
  playedTournaments: number;
  linkedGames: string[];
  targetGameModes: string[];
  statement: string;
  submittedAt: string;
  revision: number;
  status: OperatorApplicationStatus;
  onboardingState: string;
  reviewerNote?: string;
  reviewedAt?: string;
  assignedFrameKey?: string | null;
}

function formatCitizenIdDisplay(raw?: string): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }
  return raw || '—';
}

function hydrateOperatorApplication(app: OperatorApplicationRecord): OperatorApplicationRecord {
  const fallback = INITIAL_OPERATOR_APPLICATIONS.find((item) => item.id === app.id);
  return {
    ...fallback,
    ...app,
    citizenIdNumber: app.citizenIdNumber || fallback?.citizenIdNumber || '079201014829',
    gender: app.gender || fallback?.gender || 'Nam',
    nationality: app.nationality || fallback?.nationality || 'Việt Nam',
    permanentAddress: app.permanentAddress || fallback?.permanentAddress || 'TP. Hồ Chí Minh',
    idIssueDate: app.idIssueDate || fallback?.idIssueDate || '12/08/2022',
    idIssuedBy: app.idIssuedBy || fallback?.idIssuedBy || 'Cục CSQLHC về TTXH',
    payoutBankName: app.payoutBankName || fallback?.payoutBankName || 'Vietcombank',
    payoutAccountNumber: app.payoutAccountNumber || fallback?.payoutAccountNumber || '1029485712',
    payoutAccountHolder:
      app.payoutAccountHolder ||
      fallback?.payoutAccountHolder ||
      app.fullName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(),
    operatorCodeVersion: app.operatorCodeVersion || fallback?.operatorCodeVersion || 'v2026.10.4',
  };
}

function formatDobDisplay(dob: string): string {
  const parts = dob.split('-');
  if (parts.length !== 3) return dob;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function computeExactAgeFromDob(dob: string): number {
  const parts = dob.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return 0;
  const [y, m, d] = parts;
  const now = new Date();
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) {
    age -= 1;
  }
  return Math.max(0, age);
}

const INITIAL_OPERATOR_APPLICATIONS: OperatorApplicationRecord[] = [
  {
    id: 'APP-OP-2026-001',
    userId: 'USR-2026-8841',
    fullName: 'Nguyễn Minh Quân',
    username: 'Quan_Tactician',
    avatarInitials: 'MQ',
    dob: '2001-05-14',
    email: 'minhquan.esports@tvp.vn',
    phone: '0914 882 319',
    citizenIdNumber: '079201014829',
    gender: 'Nam',
    nationality: 'Việt Nam',
    permanentAddress: 'Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh',
    idIssueDate: '12/08/2022',
    idIssuedBy: 'Cục CSQLHC về TTXH',
    payoutBankName: 'Vietcombank',
    payoutAccountNumber: '1029485712',
    payoutAccountHolder: 'NGUYEN MINH QUAN',
    operatorCodeVersion: 'v2026.10.4',
    kycVerified: true,
    fairPlayScore: 97,
    penaltyDebtV: 0,
    sanctionCount: 0,
    playedTournaments: 34,
    linkedGames: ['Liên Quân Mobile (UID 8901244)', 'LMHT: Tốc Chiến (UID 4419201)'],
    targetGameModes: ['Liên Quân Mobile 5v5 (16 Đội)', 'Tốc Chiến 5v5 Competitive'],
    statement:
      'Đã tham gia 34 giải đấu trên TVP với 0 vi phạm, có kinh nghiệm điều phối phòng đấu cộng đồng 2 năm và nắm vững quy trình gọi No-Show 3 lần theo Spec v2.5.',
    submittedAt: '02/12/2026 09:15',
    revision: 2,
    status: 'UNDER_REVIEW',
    onboardingState: 'PENDING_REVIEW',
  },
  {
    id: 'APP-OP-2026-002',
    userId: 'USR-2026-7912',
    fullName: 'Lê Thị Bảo Ngọc',
    username: 'Ngoc_Observer',
    avatarInitials: 'BN',
    dob: '2003-11-22',
    email: 'baongoc.ref@tvp.vn',
    phone: '0978 510 642',
    citizenIdNumber: '001303028416',
    gender: 'Nữ',
    nationality: 'Việt Nam',
    permanentAddress: 'Phường Dịch Vọng Hậu, Quận Cầu Giấy, TP. Hà Nội',
    idIssueDate: '04/03/2023',
    idIssuedBy: 'Cục CSQLHC về TTXH',
    payoutBankName: 'Techcombank',
    payoutAccountNumber: '19037845120018',
    payoutAccountHolder: 'LE THI BAO NGOC',
    operatorCodeVersion: 'v2026.10.4',
    kycVerified: true,
    fairPlayScore: 95,
    penaltyDebtV: 0,
    sanctionCount: 0,
    playedTournaments: 19,
    linkedGames: ['Free Fire (UID 7729104)', 'PUBG Mobile (UID 5102938)'],
    targetGameModes: ['Free Fire Battle Royale 52 Tuyển Thủ', 'PUBG Mobile Squad'],
    statement:
      'Chuyên thống kê bảng điểm Placement & Kill Battle Royale 52 người, sẵn sàng trực ca tối 19:00–23:00 các ngày trong tuần và vượt bài thi sát hạch thực hành.',
    submittedAt: '02/12/2026 11:40',
    revision: 1,
    status: 'SUBMITTED',
    onboardingState: 'SUBMITTED',
  },
];

export function OperatorTrustConsole() {
  const [activeSubTab, setActiveSubTab] = useState<'operators' | 'applications' | 'moderation' | 'qualifications'>('operators');
  const [operators, setOperators] = useState<OperatorRecord[]>(INITIAL_OPERATORS);
  const [operatorApplications, setOperatorApplications] = useState<OperatorApplicationRecord[]>(
    INITIAL_OPERATOR_APPLICATIONS
  );
  const [appRationales, setAppRationales] = useState<Record<string, string>>({});
  const [appActionBusyId, setAppActionBusyId] = useState<string | null>(null);
  const [expandedAppId, setExpandedAppId] = useState<string | null>(null);
  const [qualPolicies, setQualPolicies] = useState<
    Array<{
      id: string;
      code: string;
      gameName: string;
      modeName: string;
      minReliabilityPct: number;
      probationTournaments: number;
      certifiedCount: number;
      openShifts: number;
      status: 'PUBLISHED' | 'DRAFT';
    }>
  >([
    {
      id: 'qual-aov-5v5',
      code: 'QUAL-AOV-5V5-2026',
      gameName: 'Liên Quân Mobile',
      modeName: '5v5 Single Elimination (16 Đội)',
      minReliabilityPct: 95,
      probationTournaments: 3,
      certifiedCount: 14,
      openShifts: 2,
      status: 'PUBLISHED',
    },
    {
      id: 'qual-ff-br52',
      code: 'QUAL-FF-BR52-2026',
      gameName: 'Free Fire',
      modeName: 'Battle Royale 52 Tuyển Thủ (Placement Scoring)',
      minReliabilityPct: 97,
      probationTournaments: 5,
      certifiedCount: 7,
      openShifts: 3,
      status: 'PUBLISHED',
    },
    {
      id: 'qual-wr-5v5',
      code: 'QUAL-WR-5V5-2026',
      gameName: 'LMHT: Tốc Chiến',
      modeName: '5v5 Competitive Draft',
      minReliabilityPct: 95,
      probationTournaments: 3,
      certifiedCount: 5,
      openShifts: 1,
      status: 'PUBLISHED',
    },
  ]);
  const [newQualCode, setNewQualCode] = useState('');
  const [newQualGame, setNewQualGame] = useState('Liên Quân Mobile');
  const [newQualMode, setNewQualMode] = useState('');
  const [flaggedReviews, setFlaggedReviews] = useState<FlaggedReviewCase[]>(INITIAL_FLAGGED_REVIEWS);
  const [isMounted, setIsMounted] = useState(false);

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('ALL');
  const [appSearch, setAppSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'ALL' | 'PENDING' | 'EXECUTED'>('ALL');

  // Selected operator for detail & intervention modal
  const [selectedOperator, setSelectedOperator] = useState<OperatorRecord | null>(null);
  const [directiveMessage, setDirectiveMessage] = useState('');

  // Maker-Checker Review Modal state
  const [selectedReviewCase, setSelectedReviewCase] = useState<FlaggedReviewCase | null>(null);
  const [makerActionProposal, setMakerActionProposal] = useState<
    'KEEP_PUBLIC' | 'HIDE_REVIEW' | 'HIDE_AND_SANCTION'
  >('HIDE_REVIEW');
  const [makerRationaleInput, setMakerRationaleInput] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const syncSubFromUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const sub = params.get('sub');
        const focus = params.get('focus')?.trim() || '';
        if (sub === 'applications' || sub === 'moderation' || sub === 'qualifications' || sub === 'operators') {
          setActiveSubTab(sub);
        }
        if (focus) {
          if (sub === 'applications') {
            setAppSearch(focus);
            setAppStatusFilter('ALL');
          } else if (sub === 'moderation') {
            setReviewSearch(focus);
            setReviewStatusFilter('ALL');
          } else {
            setSearchQuery(focus);
          }
        }
      };
      syncSubFromUrl();
      window.addEventListener('popstate', syncSubFromUrl);
      window.addEventListener('tvp:deeplink', syncSubFromUrl);
      return () => {
        window.removeEventListener('popstate', syncSubFromUrl);
        window.removeEventListener('tvp:deeplink', syncSubFromUrl);
      };
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Only applicants who passed system pre-eligibility gates are allowed to submit into Admin queue
  const eligibleApplications = operatorApplications
    .map(hydrateOperatorApplication)
    .filter(
      (a) =>
        computeExactAgeFromDob(a.dob) >= 18 &&
        a.kycVerified &&
        a.fairPlayScore >= 90 &&
        a.penaltyDebtV === 0 &&
        a.sanctionCount === 0
    );

  // KPI Calculations
  const activeCount = operators.filter((o) => o.status === 'ACTIVE').length;
  const onlineDutyCount = operators.filter((o) => o.dutyState === 'ONLINE').length;
  const pendingApplicationsCount = eligibleApplications.filter(
    (a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW'
  ).length;
  const pendingReviewCases = flaggedReviews.filter(
    (r) => r.status === 'PENDING_PROPOSAL' || r.status === 'PENDING_CHECKER'
  ).length;
  const avgReliability = (
    operators.reduce((sum, o) => sum + o.reliabilityRate, 0) / operators.length
  ).toFixed(1);

  // Filtered Operators
  const filteredOperators = operators.filter((op) => {
    const matchesSearch =
      op.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      op.callsign.toLowerCase().includes(searchQuery.toLowerCase()) ||
      op.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      op.certifications.some((c) => c.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesTier = tierFilter === 'ALL' || op.tier === tierFilter;
    return matchesSearch && matchesTier;
  });

  const filteredApplications = eligibleApplications.filter((app) => {
    const matchStatus =
      appStatusFilter === 'ALL'
        ? true
        : appStatusFilter === 'PENDING'
          ? app.status === 'SUBMITTED' || app.status === 'UNDER_REVIEW'
          : app.status === appStatusFilter;
    const q = appSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      app.fullName.toLowerCase().includes(q) ||
      app.username.toLowerCase().includes(q) ||
      app.id.toLowerCase().includes(q) ||
      app.phone.toLowerCase().includes(q) ||
      app.citizenIdNumber.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const filteredFlaggedReviews = flaggedReviews.filter((c) => {
    const matchStatus =
      reviewStatusFilter === 'ALL'
        ? true
        : reviewStatusFilter === 'PENDING'
          ? c.status === 'PENDING_PROPOSAL' || c.status === 'PENDING_CHECKER'
          : c.status !== 'PENDING_PROPOSAL' && c.status !== 'PENDING_CHECKER';
    const q = reviewSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      c.id.toLowerCase().includes(q) ||
      c.operatorName.toLowerCase().includes(q) ||
      c.tournamentTitle.toLowerCase().includes(q) ||
      c.participantName.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const operatorsPager = useTablePagination(filteredOperators, 10);
  const appsPager = useTablePagination(filteredApplications, 10);
  const reviewsPager = useTablePagination(filteredFlaggedReviews, 10);

  // Sync with DB if API is running
  useEffect(() => {
    async function loadOperatorsAndPolicies() {
      try {
        const [opsRes, dbSyncRes, appsRes] = await Promise.allSettled([
          adminApi.GET('/admin/operators', {
            params: {
              query: { limit: 50 },
            },
          }),
          fetchAdminDbSync('operators'),
          adminFetchJson<{ data?: Array<Record<string, unknown>> }>('/admin/operator/applications'),
        ]);

        if (
          appsRes.status === 'fulfilled' &&
          appsRes.value.ok &&
          Array.isArray(appsRes.value.data?.data) &&
          appsRes.value.data.data.length > 0
        ) {
          const liveApps: OperatorApplicationRecord[] = appsRes.value.data.data.map((row, idx) => {
            const rawId = String(row.id ?? `LIVE-APP-${idx + 1}`);
            const rawUserId = String(row.user_id ?? rawId);
            const rawState = String(row.state ?? 'SUBMITTED').toUpperCase();
            const mappedStatus: OperatorApplicationStatus =
              rawState === 'APPROVED' || rawState === 'REJECTED' || rawState === 'UNDER_REVIEW'
                ? (rawState as OperatorApplicationStatus)
                : 'SUBMITTED';
            return {
              id: rawId,
              userId: rawUserId,
              fullName: `Ứng viên #${rawUserId.slice(0, 8)}`,
              username: `op_cand_${rawUserId.slice(0, 6)}`,
              avatarInitials: rawUserId.slice(0, 2).toUpperCase(),
              dob: '2000-01-01',
              email: `${rawUserId.slice(0, 8)}@tvp.vn`,
              phone: '0900 000 000',
              citizenIdNumber: '079200000001',
              gender: 'Nam',
              nationality: 'Việt Nam',
              permanentAddress: 'Hồ sơ kê khai định danh từ PostgreSQL',
              idIssueDate: '01/01/2023',
              idIssuedBy: 'Cục CSQLHC về TTXH',
              payoutBankName: 'Vietcombank',
              payoutAccountNumber: '1000000001',
              payoutAccountHolder: `UNG VIEN ${rawUserId.slice(0, 6).toUpperCase()}`,
              operatorCodeVersion: 'v2026.10.4',
              kycVerified: true,
              fairPlayScore: 95,
              penaltyDebtV: 0,
              sanctionCount: 0,
              playedTournaments: 12,
              linkedGames: ['Đã liên kết Game UID'],
              targetGameModes: ['Liên Quân Mobile 5v5'],
              statement: 'Hồ sơ đăng ký nâng cấp lên Người Phụ Trách được đồng bộ trực tiếp từ PostgreSQL.',
              submittedAt: row.submitted_at ? String(row.submitted_at).slice(0, 16).replace('T', ' ') : 'Live DB',
              revision: Number(row.revision ?? 1) || 1,
              status: mappedStatus,
              onboardingState: String(row.onboarding_state ?? rawState),
            };
          });
          setOperatorApplications((prev) => {
            const existingIds = new Set(liveApps.map((a) => a.id));
            return [...liveApps, ...prev.filter((p) => !existingIds.has(p.id))];
          });
        }

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          Array.isArray(dbSyncRes.value.data?.operators?.operators) &&
          dbSyncRes.value.data.operators.operators.length > 0
        ) {
          showToast('Đã đồng bộ danh sách Trọng tài và phân hạng Trust Tier từ PostgreSQL.');
        } else if (opsRes.status === 'fulfilled' && opsRes.value.data?.data) {
          showToast('Đã đồng bộ danh sách Trọng tài từ trung tâm điều hành.');
        }
      } catch {
        // Fallback offline
      }
    }
    loadOperatorsAndPolicies();
  }, []);

  // Action: Promote/Demote Tier (auto-upgrades Operator Prestige Frame)
  const handleUpdateTier = async (opId: string, newTier: OperatorTier) => {
    playApprovalChime();
    const nextFrameKey = getOperatorFrameKeyByTier(newTier);
    const grantRes = await adminFetchJson('/admin/frames/grant', {
      method: 'POST',
      idempotencyKey: crypto.randomUUID(),
      body: {
        userId: opId,
        frameKey: nextFrameKey,
        sourceType: 'OPERATOR_OFFICIAL',
        equipImmediately: true,
        reason: `Cập nhật hạng Trọng tài lên ${newTier} — tự động đồng bộ khung ${nextFrameKey}`,
      },
    });
    setOperators((prev) =>
      prev.map((op) => (op.id === opId ? { ...op, tier: newTier } : op))
    );
    showToast(
      `🎖️ ${grantRes.ok ? '[LIVE API] ' : ''}Đã cập nhật hạng [${newTier}] cho Trọng tài [${opId}] & tự động đồng bộ khung [${nextFrameKey}]!`
    );
    if (selectedOperator?.id === opId) {
      setSelectedOperator((prev) => (prev ? { ...prev, tier: newTier } : null));
    }
  };

  // Action: Force Change Operator Duty Status (Admin Override)
  const handleForceDutyState = async (opId: string, nextState: OperatorDutyState) => {
    playClickPulse();
    await adminFetchJson('/admin/operators/assignments', {
      method: 'POST',
      body: { operatorId: opId, dutyState: nextState },
    });
    setOperators((prev) =>
      prev.map((op) =>
        op.id === opId
          ? {
              ...op,
              dutyState: nextState,
              activeShiftLabel:
                nextState === 'ONLINE'
                  ? '🟢 Đã được Admin bật SẴN SÀNG NHẬN CA'
                  : nextState === 'AWAY'
                    ? '🟡 Tạm nghỉ theo điều phối Admin'
                    : '🔴 Admin khóa nhận ca mới (DND)',
            }
          : op
      )
    );
    if (selectedOperator?.id === opId) {
      setSelectedOperator((prev) =>
        prev
          ? {
              ...prev,
              dutyState: nextState,
            }
          : null
      );
    }
    showToast(`⚡ Admin đã chuyển trạng thái trực giải của [${opId}] sang [${nextState}].`);
  };

  // Action: Approve Practical Exam Certification (Probation -> Certified)
  const handleApproveCertificationExam = async (opId: string) => {
    playApprovalChime();
    await adminFetchJson(`/admin/operator/applications/${encodeURIComponent(opId)}/qualification-attempts`, {
      method: 'POST',
      body: { status: 'PASSED', certification: 'BR_52' },
    });
    setOperators((prev) =>
      prev.map((op) =>
        op.id === opId
          ? {
              ...op,
              hasPendingExam: false,
              certifications: op.certifications.map((c) =>
                c.includes('Chờ') || c.includes('Đang thi')
                  ? 'Battle Royale 52 Tuyển Thủ (✓ Đã Cấp Chứng Chỉ)'
                  : c
              ),
            }
          : op
      )
    );
    if (selectedOperator?.id === opId) {
      setSelectedOperator((prev) =>
        prev
          ? {
              ...prev,
              hasPendingExam: false,
              certifications: prev.certifications.map((c) =>
                c.includes('Chờ') || c.includes('Đang thi')
                  ? 'Battle Royale 52 Tuyển Thủ (✓ Đã Cấp Chứng Chỉ)'
                  : c
              ),
            }
          : null
      );
    }
    showToast(`🎓 Đã phê duyệt bài thi sát hạch và cấp chứng chỉ Battle Royale 52 Tuyển Thủ cho [${opId}]!`);
  };

  // Action: Approve Onboarding KYC
  const handleApproveKyc = async (opId: string) => {
    try {
      await adminApi.POST('/admin/operator/applications/{id}/review', {
        params: {
          path: { id: opId },
          header: { 'Idempotency-Key': crypto.randomUUID() },
        },
        body: {
          decision: 'APPROVED',
          notes: `Phê duyệt KYC và xác nhận độ tuổi ≥18 cho ${opId}`,
        } as any,
      });
    } catch {
      // Demo fallback
    }

    setOperators((prev) =>
      prev.map((op) =>
        op.id === opId
          ? {
              ...op,
              kycStatus: 'VERIFIED',
              ageVerified: true,
              status: 'ACTIVE',
              dutyState: 'ONLINE',
              activeShiftLabel: 'Sẵn sàng nhận ca trực đầu tiên',
            }
          : op
      )
    );
    showToast(`✓ Đã phê duyệt hồ sơ KYC (Đủ 18 tuổi) và kích hoạt quyền nhận ca cho Trọng tài [${opId}].`);
    if (selectedOperator?.id === opId) {
      setSelectedOperator((prev) =>
        prev ? { ...prev, kycStatus: 'VERIFIED', ageVerified: true, status: 'ACTIVE' } : null
      );
    }
  };

  // Action: Review Player -> Operator Onboarding Application
  const handleReviewOperatorApplication = async (
    app: OperatorApplicationRecord,
    action: 'START_REVIEW' | 'APPROVE' | 'REJECT'
  ) => {
    const exactAge = computeExactAgeFromDob(app.dob);
    const meetsEligibility =
      exactAge >= 18 && app.kycVerified && app.fairPlayScore >= 90 && app.penaltyDebtV === 0 && app.sanctionCount === 0;

    if (action === 'APPROVE' && !meetsEligibility) {
      showToast(
        `⛔ Hồ sơ ${app.id} chưa đủ 4 điều kiện bắt buộc (Đủ 18 tuổi, eKYC đã duyệt, Fair-Play 90%+, 0 nợ phạt/án phạt).`
      );
      return;
    }

    const rawReason = (appRationales[app.id] ?? '').trim();
    if ((action === 'APPROVE' || action === 'REJECT') && !rawReason) {
      showToast('⚠️ Vui lòng nhập lý do thẩm định (Audit Rationale) trước khi Phê duyệt hoặc Từ chối hồ sơ.');
      return;
    }

    const reasonText =
      rawReason || `Tiếp nhận thẩm định hồ sơ đăng ký Người Phụ Trách cho ${app.fullName} (${app.username})`;

    setAppActionBusyId(app.id);
    if (action === 'APPROVE') {
      playApprovalChime();
    } else {
      playClickPulse();
    }

    try {
      const reviewRes = await adminFetchJson(`/admin/operator/applications/${encodeURIComponent(app.id)}/review`, {
        method: 'POST',
        idempotencyKey: crypto.randomUUID(),
        body: {
          action,
          reason: reasonText,
          expected_revision: app.revision,
        },
      });

      let frameGrantOk = false;
      if (action === 'APPROVE') {
        const grantRes = await adminFetchJson('/admin/frames/grant', {
          method: 'POST',
          idempotencyKey: crypto.randomUUID(),
          body: {
            userId: app.userId,
            frameKey: 'TVP_ARBITER_INITIATE',
            sourceType: 'OPERATOR_OFFICIAL',
            equipImmediately: true,
            reason: `Tự động cấp Khung Tập Sự Trọng Tài (Cấp 1 — OP1) khi phê duyệt hồ sơ ${app.id}: ${reasonText}`,
          },
        });
        frameGrantOk = grantRes.ok;
      }

      const nowLabel = new Date().toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const nextStatus: OperatorApplicationStatus =
        action === 'START_REVIEW' ? 'UNDER_REVIEW' : action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

      setOperatorApplications((prev) =>
        prev.map((item) =>
          item.id === app.id
            ? {
                ...item,
                status: nextStatus,
                revision: item.revision + 1,
                onboardingState:
                  action === 'APPROVE'
                    ? 'APPROVED_AWAITING_QUALIFICATION'
                    : action === 'REJECT'
                      ? 'REJECTED'
                      : 'UNDER_REVIEW',
                reviewerNote: reasonText,
                reviewedAt: nowLabel,
                assignedFrameKey: action === 'APPROVE' ? 'TVP_ARBITER_INITIATE' : item.assignedFrameKey,
              }
            : item
        )
      );

      if (action === 'APPROVE') {
        const newOpId = `OP-${app.userId.slice(-4)}`;
        setOperators((prev) => {
          if (prev.some((o) => o.callsign === app.username || o.id === newOpId)) {
            return prev;
          }
          const promotedOp: OperatorRecord = {
            id: newOpId,
            name: app.fullName,
            callsign: app.username,
            avatarInitials: app.avatarInitials,
            kycStatus: 'VERIFIED',
            ageVerified: true,
            vWalletBalance: 0,
            bankDestination: `${app.payoutBankName} • ${app.payoutAccountNumber} (${app.payoutAccountHolder})`,
            dutyState: 'AWAY',
            activeShiftLabel: 'Mới duyệt Onboarding • Chờ thi sát hạch bộ môn (CCR-012)',
            gameUids: {
              lq: app.linkedGames[0] ?? '—',
              ff: app.linkedGames[1] ?? '—',
              wr: '—',
            },
            tier: 'PROBATION',
            status: 'ACTIVE',
            reliabilityRate: 100.0,
            ratingScore: 5.0,
            reviewCount: 0,
            completedTournaments: 0,
            certifications: app.targetGameModes.map((m) => `${m} (Chờ duyệt sát hạch)`),
            hasPendingExam: true,
            probationNotes: `Duyệt từ hồ sơ ${app.id}: ${reasonText}`,
            sanctionHistory: 0,
          };
          return [promotedOp, ...prev];
        });
        showToast(
          `⚖️ ${reviewRes.ok || frameGrantOk ? '[LIVE API] ' : ''}Đã phê duyệt ${app.fullName} lên Người Phụ Trách (Probation) và tự động cấp Khung Tập Sự Trọng Tài (TVP_ARBITER_INITIATE • OP1)!`
        );
      } else if (action === 'START_REVIEW') {
        showToast(`🔎 Đã chuyển hồ sơ ${app.id} (${app.fullName}) sang trạng thái Đang thẩm định.`);
      } else {
        showToast(`✕ Đã từ chối hồ sơ đăng ký Người Phụ Trách ${app.id} (${app.fullName}) và lưu nhật ký Audit.`);
      }
    } finally {
      setAppActionBusyId(null);
    }
  };

  // Action: Toggle Suspend
  const handleToggleSuspend = (opId: string) => {
    setOperators((prev) =>
      prev.map((op) => {
        if (op.id === opId) {
          const nextStatus = op.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
          return {
            ...op,
            status: nextStatus,
            dutyState: nextStatus === 'SUSPENDED' ? 'DND' : 'ONLINE',
          };
        }
        return op;
      })
    );
    const target = operators.find((o) => o.id === opId);
    const isNowSuspended = target?.status !== 'SUSPENDED';
    showToast(
      isNowSuspended
        ? `⛔ Đã tạm đình chỉ công tác và thu hồi quyền ca trực của Trọng tài [${opId}].`
        : `✓ Đã khôi phục quyền hoạt động cho Trọng tài [${opId}].`
    );
  };

  // Maker: Submit proposal
  const handleSubmitMakerProposal = (caseId: string) => {
    if (!makerRationaleInput.trim()) {
      showToast('⚠️ Vui lòng nhập lý giải phán quyết (Rationale) để chuyển sang Checker thẩm định!');
      return;
    }
    setFlaggedReviews((prev) =>
      prev.map((c) => {
        if (c.id === caseId) {
          return {
            ...c,
            status: 'PENDING_CHECKER',
            makerAdmin: 'Hoàng Nam (Maker)',
            makerAction: makerActionProposal,
            makerRationale: makerRationaleInput,
          };
        }
        return c;
      })
    );
    setSelectedReviewCase(null);
    setMakerRationaleInput('');
    showToast(`Maker đã gửi đề xuất phán quyết cho vụ việc [${caseId}]. Đang chờ Checker duyệt.`);
  };

  // Checker: Finalize Maker-Checker decision
  const handleCheckerApprove = async (caseId: string) => {
    const targetCase = flaggedReviews.find((c) => c.id === caseId);
    if (!targetCase) return;

    let finalStatus: ReviewModerationStatus = 'RESOLVED_KEPT';
    if (targetCase.makerAction === 'HIDE_REVIEW') finalStatus = 'RESOLVED_HIDDEN';
    if (targetCase.makerAction === 'HIDE_AND_SANCTION') finalStatus = 'RESOLVED_SANCTIONED';

    await adminFetchJson(`/admin/moderation/sanctions/${encodeURIComponent(caseId)}/approve-ban`, {
      method: 'POST',
      body: { action: targetCase.makerAction, rationale: targetCase.makerRationale },
    });

    setFlaggedReviews((prev) =>
      prev.map((c) => {
        if (c.id === caseId) {
          return {
            ...c,
            status: finalStatus,
            checkerAdmin: 'Hoàng Nam (SUPER_ADMIN / Checker)',
            checkerResolvedAt: 'Hôm nay, 18:05',
          };
        }
        return c;
      })
    );
    setSelectedReviewCase(null);
    showToast(`✓ Checker đã phê duyệt thực thi phán quyết [${caseId}]. Bất biến Maker-Checker hoàn tất!`);
  };

  return (
    <div className="operator-trust-root" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Portal Toast Notification (always above headers, popovers & bottom telemetry ticker) */}
      {isMounted &&
        toastMessage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className={`toast-notification ${
              toastMessage.startsWith('⚠️') || toastMessage.startsWith('⛔') ? 'warning' : 'success'
            }`}
          >
            <span>{toastMessage}</span>
          </div>,
          document.body
        )}

      {/* KPI Summary Cards (Static Overview above Sub-tab Navigation) */}
      <div className="finance-kpis">
        <div className="fin-kpi-card">
          <span className="fin-kpi-label">TRỌNG TÀI ĐANG TRỰC (ONLINE)</span>
          <div className="fin-kpi-value font-mono text-success">
            {onlineDutyCount} / {activeCount} Active
          </div>
          <span className="fin-kpi-sub">Đang điều hành nhánh 16 đội & BR 52</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">ĐƠN ĐĂNG KÝ & CHỜ SÁT HẠCH</span>
          <div className="fin-kpi-value font-mono" style={{ color: '#f59e0b' }}>
            {pendingApplicationsCount} Đơn • {operators.filter((o) => o.hasPendingExam || o.kycStatus === 'PENDING').length} Sát hạch
          </div>
          <span className="fin-kpi-sub">Player → Người phụ trách • Đủ 18 tuổi & eKYC</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">KHIẾU NẠI ĐÁNH GIÁ</span>
          <div
            className="fin-kpi-value font-mono"
            style={{ color: pendingReviewCases > 0 ? '#ef4444' : '#10b981' }}
          >
            {pendingReviewCases} Vụ việc
          </div>
          <span className="fin-kpi-sub">Bảo lưu Maker-Checker</span>
        </div>

        <div className="fin-kpi-card">
          <span className="fin-kpi-label">ĐỘ TIN CẬY TRUNG BÌNH</span>
          <div className="fin-kpi-value font-mono text-cyan">{avgReliability}%</div>
          <span className="fin-kpi-sub">0 No-show • Chuẩn SLA 100%</span>
        </div>
      </div>

      {/* Asymmetric 3-Chart Bento Matrix */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '0px' }}>
        <RadarChart
          title="Radar Năng Lực Đội Ngũ Trọng Tài"
          subtitle="Đo lường 6 tiêu chuẩn nghiệp vụ vận hành thực tế"
          badge="COHORT SLA"
          bentoSpan="span-5"
          rowTier="row-tier-1"
          overallScore="98.2%"
          axes={[
            { label: 'Phát Phòng T-15m', value: 98 },
            { label: 'Soi Ảnh KQ Đội Trưởng', value: 99 },
            { label: 'Gọi Điểm Danh 3 Lần', value: 99 },
            { label: 'Điều Hành Nhóm Chat Kín', value: 97 },
            { label: 'Tuân Thủ Spec v2.5', value: 98 },
            { label: 'Phán Quyết L1 < 4 Phút', value: 96 },
          ]}
        />
        <BarChart
          title="Mức Độ Hài Lòng Của Tuyển Thủ"
          subtitle="Điểm số trung bình người tham gia đánh giá sau mỗi giải đấu"
          badge="ĐIỂM SAO"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Hoàng Nam (Alex_Ref • Silver)', value: 4.9, formattedValue: '4.90 ★', subLabel: '45 giải', color: '#ff2a4b' },
            { label: 'Tuấn Minh (Minh_Arbiter • Gold)', value: 4.9, formattedValue: '4.90 ★', subLabel: '48 giải', color: '#ffd700' },
            { label: 'Hoàng Long (Long_Enforcer • Silver)', value: 4.7, formattedValue: '4.70 ★', subLabel: '24 giải', color: '#c0c0c0' },
          ]}
        />
        <DonutChart
          title="Cơ Cấu Cấp Bậc Trọng Tài"
          subtitle="Tỷ trọng phân cấp bậc nhân sự vận hành"
          badge="24 NHÂN SỰ"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          centerValue="24 OP"
          centerLabel="ĐANG TRỰC"
          slices={[
            { label: 'Gold Tier (Lv.5)', value: 25, formattedValue: '6 OP (25%)', color: '#ffd700' },
            { label: 'Silver Tier (Lv.4)', value: 46, formattedValue: '11 OP (46%)', color: '#c0c0c0' },
            { label: 'Bronze Tier (Lv.3)', value: 21, formattedValue: '5 OP (21%)', color: '#cd7f32' },
            { label: 'Probation (Tập sự)', value: 8, formattedValue: '2 OP (8%)', color: '#ff2a4b' },
          ]}
        />
      </div>

      {/* Sub Tab Switcher positioned right above the switching list/panel */}
      <div className="sub-tab-bar">
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'operators' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveSubTab('operators');
          }}
        >
          <span className="tab-icon">👥</span>
          <span>Danh Sách Trọng Tài & Ca Trực</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'applications' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveSubTab('applications');
          }}
        >
          <span className="tab-icon">📋</span>
          <span>Duyệt Đơn Người Phụ Trách</span>
          {pendingApplicationsCount > 0 && (
            <span className="badge-pill count-warning" style={{ fontSize: '10px', padding: '1px 7px' }}>
              {pendingApplicationsCount} Chờ duyệt
            </span>
          )}
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'moderation' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveSubTab('moderation');
          }}
        >
          <span className="tab-icon">🛡️</span>
          <span>Kiểm Duyệt Đánh Giá</span>
          {pendingReviewCases > 0 && (
            <span className="badge-pill count-danger" style={{ fontSize: '10px', padding: '1px 7px' }}>
              {pendingReviewCases} Chờ duyệt
            </span>
          )}
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${activeSubTab === 'qualifications' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setActiveSubTab('qualifications');
          }}
        >
          <span className="tab-icon">🎓</span>
          <span>Sát Hạch Game/Mode</span>
          <span className="badge-pill count-warning" style={{ fontSize: '10px', padding: '1px 7px' }}>
            {qualPolicies.length} Chuẩn
          </span>
        </button>
      </div>

      {/* --- SUBTAB 1: OPERATOR TRUST CONSOLE (ADM-021) --- */}
      {activeSubTab === 'operators' && (
        <div className="plan-detail-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Controls bar */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', gap: '10px', flex: 1, minWidth: '280px' }}>
              <input
                type="text"
                placeholder="Tìm trọng tài theo Tên, Callsign (Alex_Ref), Mã ID hoặc Bộ môn..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  flex: 1,
                  background: 'rgba(30, 41, 59, 0.7)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '8px',
                  padding: '9px 14px',
                  color: '#f8fafc',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                style={{
                  background: 'rgba(30, 41, 59, 0.7)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '8px',
                  padding: '9px 12px',
                  color: '#f8fafc',
                  fontSize: '13px',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="ALL">Tất cả Tier</option>
                <option value="GOLD">Tier Vàng (Senior)</option>
                <option value="SILVER">Tier Bạc (Certified)</option>
                <option value="BRONZE">Tier Đồng (Junior)</option>
                <option value="PROBATION">Probation (Tập sự)</option>
              </select>
            </div>

            <div style={{ fontSize: '12px', color: '#94a3b8' }}>
              Hiển thị <strong style={{ color: '#f8fafc' }}>{filteredOperators.length}</strong> trọng tài
            </div>
          </div>

          {/* Table - Clean Proportional Non-Wrapping Layout */}
          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table operator-trust-table">
              <thead>
                <tr>
                  <th>TRỌNG TÀI</th>
                  <th>CA TRỰC HIỆN TẠI</th>
                  <th>SỐ DƯ VÍ V & THỤ HƯỞNG</th>
                  <th>HẠNG & UY TÍN</th>
                  <th>BỘ MÔN & GAME UID</th>
                  <th style={{ textAlign: 'right' }}>THAO TÁC ADMIN</th>
                </tr>
              </thead>
              <tbody>
                {operatorsPager.paginatedItems.map((op) => (
                  <tr
                    key={op.id}
                    style={{
                      borderBottom: '1px solid rgba(148, 163, 184, 0.1)',
                      transition: 'background 0.18s ease',
                    }}
                  >
                    {/* Name, Callsign & ID */}
                    <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <PrestigeAvatarFrame
                          preset={getOperatorFrameKeyByTier(op.tier)}
                          initials={op.avatarInitials}
                          size="sm"
                          sealText={getOperatorSealByTier(op.tier)}
                        />
                        <div>
                          <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '13px' }}>
                            {op.name} <span className="font-mono text-cyan">({op.callsign})</span>
                          </div>
                          <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                            {op.id} •{' '}
                            <span style={{ color: op.kycStatus === 'VERIFIED' ? '#34d399' : '#fbbf24' }}>
                              {op.kycStatus === 'VERIFIED' ? '✓ eKYC Đã xác thực' : '⏳ Chờ eKYC'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Live Duty State & Current Shift (Single-line badge) */}
                    <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <span
                          className="font-mono"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            width: 'fit-content',
                            whiteSpace: 'nowrap',
                            fontSize: '10px',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontWeight: 800,
                            background:
                              op.dutyState === 'ONLINE'
                                ? 'rgba(16, 185, 129, 0.16)'
                                : op.dutyState === 'AWAY'
                                  ? 'rgba(245, 158, 11, 0.16)'
                                  : 'rgba(239, 68, 68, 0.16)',
                            color:
                              op.dutyState === 'ONLINE'
                                ? '#34d399'
                                : op.dutyState === 'AWAY'
                                  ? '#fbbf24'
                                  : '#f87171',
                            border: `1px solid ${
                              op.dutyState === 'ONLINE'
                                ? 'rgba(16, 185, 129, 0.35)'
                                : op.dutyState === 'AWAY'
                                  ? 'rgba(245, 158, 11, 0.35)'
                                  : 'rgba(239, 68, 68, 0.35)'
                            }`,
                          }}
                        >
                          {op.dutyState === 'ONLINE'
                            ? '● ĐANG TRỰC (ONLINE)'
                            : op.dutyState === 'AWAY'
                              ? '◐ TẠM NGHỈ (AWAY)'
                              : '⊘ NGƯNG CA (DND)'}
                        </span>
                        <span style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                          {op.activeShiftLabel}
                        </span>
                      </div>
                    </td>

                    {/* V-Wallet Balance & Bank Account */}
                    <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                      <div className="font-mono" style={{ fontWeight: 800, color: '#f6c453', fontSize: '13px' }}>
                        {op.vWalletBalance.toLocaleString('vi-VN')} V{' '}
                        <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 500 }}>
                          ({(op.vWalletBalance * 1000).toLocaleString('vi-VN')} ₫)
                        </span>
                      </div>
                      <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                        🏦 {op.bankDestination}
                      </div>
                    </td>

                    {/* Tier & Reliability */}
                    <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                        <span
                          className="font-mono"
                          style={{
                            padding: '1px 7px',
                            borderRadius: '4px',
                            fontWeight: 800,
                            fontSize: '10px',
                            background:
                              op.tier === 'GOLD'
                                ? 'rgba(234, 179, 8, 0.15)'
                                : op.tier === 'SILVER'
                                  ? 'rgba(255, 42, 75, 0.15)'
                                  : 'rgba(226, 232, 240, 0.15)',
                            color:
                              op.tier === 'GOLD'
                                ? '#facc15'
                                : op.tier === 'SILVER'
                                  ? '#ff2a4b'
                                  : '#e2e8f0',
                          }}
                        >
                          {op.tier}
                        </span>
                        <span className="font-mono" style={{ fontWeight: 700, color: '#34d399', fontSize: '12px' }}>
                          {op.reliabilityRate}%
                        </span>
                      </div>
                      <div className="font-mono" style={{ fontSize: '11px', color: '#eab308' }}>
                        ★ {op.ratingScore.toFixed(1)} ({op.completedTournaments} giải)
                      </div>
                    </td>

                    {/* Certifications as Compact Horizontal Tags & Game UIDs */}
                    <td style={{ padding: '11px 12px' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '4px' }}>
                        {op.certifications.map((cert, idx) => {
                          const isPending = cert.includes('Chờ') || cert.includes('Đang thi');
                          const shortLabel = cert
                            .replace(' (1 Ván Quyết Định)', '')
                            .replace(' (Competitive)', '')
                            .replace(' (Chuyên sâu)', '')
                            .replace(' (Certified)', '');
                          return (
                            <span
                              key={idx}
                              className="font-mono"
                              style={{
                                fontSize: '10px',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                whiteSpace: 'nowrap',
                                background: isPending
                                  ? 'rgba(245, 158, 11, 0.14)'
                                  : 'rgba(255, 42, 75, 0.1)',
                                color: isPending ? '#fbbf24' : '#e2e8f0',
                                border: `1px solid ${
                                  isPending ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255, 42, 75, 0.25)'
                                }`,
                              }}
                            >
                              {shortLabel}
                            </span>
                          );
                        })}
                      </div>
                      <div className="font-mono" style={{ fontSize: '10.5px', color: '#fb7185', whiteSpace: 'nowrap' }}>
                        UID: {op.gameUids.lq} • {op.gameUids.ff}
                      </div>
                    </td>

                    {/* Admin Intervention Actions (Compact so they never clip) */}
                    <td style={{ padding: '11px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn-primary-sm"
                          style={{ padding: '5px 10px', fontSize: '11px' }}
                          onClick={() => setSelectedOperator(op)}
                        >
                          ⚡ Can Thiệp
                        </button>

                        {op.hasPendingExam && (
                          <button
                            type="button"
                            className="btn-secondary-sm"
                            style={{ padding: '5px 9px', fontSize: '11px', borderColor: '#f6c453', color: '#f6c453' }}
                            onClick={() => handleApproveCertificationExam(op.id)}
                          >
                            🎓 Duyệt Thi
                          </button>
                        )}

                        {op.kycStatus === 'PENDING' && (
                          <button
                            type="button"
                            className="btn-secondary-sm"
                            style={{ padding: '5px 9px', fontSize: '11px', borderColor: '#10b981', color: '#34d399' }}
                            onClick={() => handleApproveKyc(op.id)}
                          >
                            ✓ KYC
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn-secondary-sm"
                          style={{
                            padding: '5px 9px',
                            fontSize: '11px',
                            borderColor: op.status === 'SUSPENDED' ? '#10b981' : 'rgba(239, 68, 68, 0.45)',
                            color: op.status === 'SUSPENDED' ? '#34d399' : '#fca5a5',
                          }}
                          onClick={() => handleToggleSuspend(op.id)}
                        >
                          {op.status === 'SUSPENDED' ? 'Mở Lại' : 'Đình Chỉ'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePaginationBar
            totalItems={operatorsPager.totalItems}
            page={operatorsPager.page}
            pageSize={operatorsPager.pageSize}
            onPageChange={operatorsPager.setPage}
            onPageSizeChange={operatorsPager.setPageSize}
            itemLabel="trọng tài"
          />
        </div>
      )}

      {/* --- SUBTAB 2: OPERATOR ONBOARDING APPROVAL QUEUE (PLAYER -> OPERATOR) --- */}
      {activeSubTab === 'applications' && (
        <div className="panel-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Header & 4-Tier Official Arbiter Frame Progression Ladder */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              padding: '14px 16px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(15, 23, 42, 0.85) 60%, rgba(246, 196, 83, 0.08))',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '14.5px', color: '#f8fafc' }}>
                  ⚖️ Hàng Đợi Duyệt Đơn Người Phụ Trách (Player → Operator)
                </h3>
                <HelpPopover
                  title="Quy trình đối soát & duyệt Người Phụ Trách"
                  summary="Hệ thống tự động lọc các tài khoản đạt đủ điều kiện (đủ 18 tuổi, Fair-Play 90%+, 0 nợ/án phạt, đã ký Quy tắc Trọng tài). Ứng viên kê khai trực tiếp thông tin CCCD và TK ngân hàng nhận thù lao (làm có thù lao, vi phạm xử phạt — không lưu ảnh CCCD gốc). Admin đối chiếu thông tin rồi Phê duyệt cấp Khung Tập Sự OP1 hoặc Từ chối."
                />
              </div>
              <span className="font-mono" style={{ fontSize: '11px', color: '#34d399', fontWeight: 700 }}>
                Lộ trình 4 cấp khung Trọng Tài (OP1 → OP★)
              </span>
            </div>

            {/* 4-Tier Arbiter Frame Progression Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '10px',
              }}
            >
              {[
                {
                  preset: 'TVP_ARBITER_INITIATE' as const,
                  seal: 'OP1',
                  tier: 'Cấp 1 • PROBATION',
                  name: 'Tập Sự Trọng Tài',
                  cond: 'Đủ 18 tuổi • eKYC • Fair-Play 90%+ • Duyệt đơn Player → OP',
                  accent: '#34d399',
                },
                {
                  preset: 'TVP_ARBITER_BRONZE' as const,
                  seal: 'OP2',
                  tier: 'Cấp 2 • BRONZE',
                  name: 'Huy Hiệu Đồng',
                  cond: 'Đạt 1 sát hạch bộ môn • 5+ giải • SLA 95%+ • 4.5★+',
                  accent: '#eab07d',
                },
                {
                  preset: 'TVP_ARBITER_GUARDIAN' as const,
                  seal: 'OP',
                  tier: 'Cấp 3 • SILVER',
                  name: 'Trọng Tài Công Lý',
                  cond: '2+ chứng chỉ sát hạch • 20+ giải • SLA 97%+ • 4.7★+',
                  accent: '#10b981',
                },
                {
                  preset: 'TVP_ARBITER_GRANDMASTER' as const,
                  seal: 'OP★',
                  tier: 'Cấp 4 • GOLD (Top 30)',
                  name: 'Đại Trọng Tài Hoàng Kim',
                  cond: '40+ giải (16+ đội/BR 52) • SLA 99%+ • 4.85★+ • 0 án phạt',
                  accent: '#f6c453',
                },
              ].map((step) => (
                <div
                  key={step.preset}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 11px',
                    borderRadius: '10px',
                    background: 'rgba(6, 12, 20, 0.72)',
                    border: '1px solid rgba(148, 163, 184, 0.16)',
                  }}
                >
                  <PrestigeAvatarFrame preset={step.preset} initials={step.seal} size="sm" sealText={step.seal} />
                  <div style={{ minWidth: 0 }}>
                    <div className="font-mono" style={{ fontSize: '10px', fontWeight: 800, color: step.accent }}>
                      {step.tier}
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#f8fafc' }}>{step.name}</div>
                    <div style={{ fontSize: '10.5px', color: '#94a3b8', lineHeight: 1.35, marginTop: '2px' }}>
                      {step.cond}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Search & Status Filter Toolbar for High-Volume Applications */}
          <div className="enterprise-list-toolbar">
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>
              Danh sách ứng viên đạt chuẩn ({filteredApplications.length} hồ sơ)
            </span>
            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Tìm tên, @handle, mã đơn, SĐT, CCCD..."
                className="expand-audit-input"
                style={{ minWidth: '240px', flex: 'none', height: '34px' }}
              />
              <select
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '150px' }}
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">⏳ Chờ thẩm định</option>
                <option value="APPROVED">✓ Đã phê duyệt</option>
                <option value="REJECTED">✕ Đã từ chối</option>
              </select>
            </div>
          </div>

          {/* Compact Expandable Table of System-Eligible Operator Applications */}
          <div className="enterprise-table-scroll">
            <table className="enterprise-data-table">
              <thead>
                <tr>
                  <th>ỨNG VIÊN</th>
                  <th>TUỔI & LIÊN HỆ</th>
                  <th>FAIR-PLAY & KINH NGHIỆM</th>
                  <th>BỘ MÔN ĐĂNG KÝ</th>
                  <th>NGÀY NỘP & TRẠNG THÁI</th>
                  <th style={{ textAlign: 'right' }}>CHI TIẾT</th>
                </tr>
              </thead>
              <tbody>
                {appsPager.paginatedItems.map((app) => {
                  const exactAge = computeExactAgeFromDob(app.dob);
                  const isFinal = app.status === 'APPROVED' || app.status === 'REJECTED';
                  const isBusy = appActionBusyId === app.id;
                  const isExpanded = expandedAppId === app.id;

                  return (
                    <React.Fragment key={app.id}>
                      <tr
                        className={isExpanded ? 'row-selected' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          playClickPulse();
                          setExpandedAppId((prev) => (prev === app.id ? null : app.id));
                        }}
                      >
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <PrestigeAvatarFrame
                              preset="TVP_ARBITER_INITIATE"
                              initials={app.avatarInitials}
                              size="sm"
                              sealText="OP1"
                            />
                            <div>
                              <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: '13px' }}>
                                {app.fullName}{' '}
                                <span className="font-mono text-cyan" style={{ fontSize: '11.5px' }}>
                                  @{app.username}
                                </span>
                              </div>
                              <div className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                                {app.id} • Rev.{app.revision}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="font-mono" style={{ fontSize: '12px', color: '#f8fafc', fontWeight: 700 }}>
                            {exactAge} tuổi • {app.phone}
                          </div>
                          <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8' }}>
                            {app.email}
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="font-mono" style={{ fontSize: '12px', color: '#34d399', fontWeight: 800 }}>
                            {app.fairPlayScore}% • {app.playedTournaments} giải
                          </div>
                          <div className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                            0 V nợ • 0 án phạt
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            {app.targetGameModes.map((mode, idx) => (
                              <span
                                key={idx}
                                className="font-mono"
                                style={{
                                  fontSize: '10px',
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  whiteSpace: 'nowrap',
                                  background: 'rgba(16, 185, 129, 0.14)',
                                  color: '#34d399',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                }}
                              >
                                {mode}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                            {app.status === 'SUBMITTED' && (
                              <span className="status-badge ready-for-approval">⏳ Chờ đối soát</span>
                            )}
                            {app.status === 'UNDER_REVIEW' && (
                              <span className="status-badge live">🔎 Đang đối soát</span>
                            )}
                            {app.status === 'APPROVED' && (
                              <span className="status-badge approved">✓ Đã duyệt • OP1</span>
                            )}
                            {app.status === 'REJECTED' && (
                              <span
                                className="font-mono"
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  background: 'rgba(239, 68, 68, 0.16)',
                                  color: '#fca5a5',
                                  border: '1px solid rgba(239, 68, 68, 0.4)',
                                }}
                              >
                                ✕ Đã từ chối
                              </span>
                            )}
                            <span className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                              {app.submittedAt}
                            </span>
                          </div>
                        </td>

                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className={isExpanded ? 'btn-primary-sm' : 'btn-secondary-sm'}
                            style={{ padding: '5px 11px', fontSize: '11.5px' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              playClickPulse();
                              setExpandedAppId((prev) => (prev === app.id ? null : app.id));
                            }}
                          >
                            {isExpanded ? '▴ Thu gọn' : '▾ Xem hồ sơ'}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="enterprise-expand-row">
                          <td colSpan={6} style={{ padding: 0 }}>
                            <div
                              className="enterprise-expand-shell"
                              style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}
                            >
                              {/* 2-Column Main Verification Dossier: CCCD + Bank Cards (Left) & Eligibility + Ops Info (Right) */}
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                                  gap: '14px',
                                  alignItems: 'stretch',
                                }}
                              >
                                {/* LEFT COLUMN: CCCD Declaration Card + Dedicated Payout Bank Card */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {/* 1. Digital CCCD Declaration Card */}
                                  <div className="tvp-id-card" style={{ flex: 1 }}>
                                    <div className="tvp-id-card-header">
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                        <span style={{ fontSize: '13px' }}>🪪</span>
                                        <span className="font-mono" style={{ fontSize: '10.5px', fontWeight: 800, color: '#f6c453', letterSpacing: '0.07em' }}>
                                          THẺ CĂN CƯỚC CÔNG DÂN
                                        </span>
                                      </div>
                                      <span
                                        className="font-mono"
                                        style={{
                                          fontSize: '9.5px',
                                          fontWeight: 800,
                                          color: '#34d399',
                                          padding: '2px 7px',
                                          borderRadius: '999px',
                                          background: 'rgba(16, 185, 129, 0.14)',
                                          border: '1px solid rgba(16, 185, 129, 0.36)',
                                        }}
                                      >
                                        ĐẦY ĐỦ ✓
                                      </span>
                                    </div>

                                    <div className="tvp-id-card-body">
                                      <div className="tvp-id-portrait-col">
                                        <div
                                          className="tvp-id-photo-3x4"
                                          title={`Ảnh chân dung 3×4 của ${app.fullName}`}
                                        >
                                          {app.portraitPhotoUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={app.portraitPhotoUrl} alt={`Ảnh 3x4 ${app.fullName}`} />
                                          ) : (
                                            <svg
                                              viewBox="0 0 96 128"
                                              width="96"
                                              height="128"
                                              fill="none"
                                              xmlns="http://www.w3.org/2000/svg"
                                              aria-label={`Ảnh 3x4 ${app.fullName}`}
                                            >
                                              <defs>
                                                <linearGradient id={`bg34-${app.id}`} x1="0" y1="0" x2="0" y2="128" gradientUnits="userSpaceOnUse">
                                                  <stop offset="0%" stopColor="#1e3a5f" />
                                                  <stop offset="100%" stopColor="#0f1f36" />
                                                </linearGradient>
                                                <linearGradient id={`suit34-${app.id}`} x1="12" y1="88" x2="84" y2="128" gradientUnits="userSpaceOnUse">
                                                  <stop offset="0%" stopColor="#334155" />
                                                  <stop offset="100%" stopColor="#0f172a" />
                                                </linearGradient>
                                              </defs>
                                              <rect width="96" height="128" fill={`url(#bg34-${app.id})`} />
                                              <path
                                                d="M8 128 C10 100 24 88 48 88 C72 88 86 100 88 128 Z"
                                                fill={`url(#suit34-${app.id})`}
                                              />
                                              <path d="M38 89 L48 106 L58 89 Z" fill="#e2e8f0" opacity="0.9" />
                                              <rect x="41" y="72" width="14" height="19" rx="6" fill="#d4a37f" />
                                              {app.gender === 'Nữ' ? (
                                                <>
                                                  <path
                                                    d="M25 54 C25 29 34 20 48 20 C62 20 71 29 71 54 L73 84 C65 86 60 80 59 74 L37 74 C36 80 31 86 23 84 Z"
                                                    fill="#1e293b"
                                                  />
                                                  <ellipse cx="48" cy="52" rx="17" ry="21" fill="#e2b494" />
                                                  <path
                                                    d="M31 46 C33 31 41 26 48 26 C55 26 63 31 65 46 C60 39 54 36 48 36 C42 36 36 39 31 46 Z"
                                                    fill="#1e293b"
                                                  />
                                                </>
                                              ) : (
                                                <>
                                                  <ellipse cx="48" cy="52" rx="17.5" ry="21.5" fill="#d9aa88" />
                                                  <path
                                                    d="M30 48 C30 29 38 22 48 22 C58 22 66 29 66 48 C62 39 55 34 48 34 C41 34 34 39 30 48 Z"
                                                    fill="#1e293b"
                                                  />
                                                </>
                                              )}
                                            </svg>
                                          )}
                                          <span className="tvp-id-photo-badge font-mono">3×4</span>
                                        </div>
                                      </div>

                                      <div className="tvp-id-fields">
                                        <div>
                                          <div className="tvp-id-field-label">Số định danh / CCCD</div>
                                          <div
                                            className="font-mono"
                                            style={{ fontSize: '15px', fontWeight: 900, color: '#fde68a', letterSpacing: '0.1em', marginTop: '1px' }}
                                          >
                                            {formatCitizenIdDisplay(app.citizenIdNumber)}
                                          </div>
                                        </div>

                                        <div>
                                          <div className="tvp-id-field-label">Họ và tên</div>
                                          <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#ffffff', letterSpacing: '0.03em' }}>
                                            {app.fullName.toUpperCase()}
                                          </div>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '10px' }}>
                                          <div>
                                            <div className="tvp-id-field-label">Ngày sinh / Tuổi</div>
                                            <div className="tvp-id-field-val font-mono">
                                              {formatDobDisplay(app.dob)} ({exactAge} tuổi)
                                            </div>
                                          </div>
                                          <div>
                                            <div className="tvp-id-field-label">Giới tính • Quốc tịch</div>
                                            <div className="tvp-id-field-val">
                                              {app.gender} • {app.nationality}
                                            </div>
                                          </div>
                                        </div>

                                        <div>
                                          <div className="tvp-id-field-label">Nơi thường trú</div>
                                          <div className="tvp-id-field-val" style={{ fontSize: '11.5px', color: '#e2e8f0', fontWeight: 600 }}>
                                            {app.permanentAddress}
                                          </div>
                                        </div>

                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: '10px' }}>
                                          <div>
                                            <div className="tvp-id-field-label">Ngày cấp</div>
                                            <div className="tvp-id-field-val font-mono" style={{ fontSize: '11.5px' }}>
                                              {app.idIssueDate}
                                            </div>
                                          </div>
                                          <div>
                                            <div className="tvp-id-field-label">Nơi cấp</div>
                                            <div className="tvp-id-field-val" style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 600 }}>
                                              {app.idIssuedBy}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="tvp-id-card-footer">
                                      <span className="font-mono">📞 {app.phone}</span>
                                      <span className="font-mono" style={{ color: '#94a3b8' }}>✉️ {app.email}</span>
                                    </div>
                                  </div>

                                  {/* 2. Dedicated Payout Bank Account Card */}
                                  <div className="tvp-bank-card">
                                    <div className="tvp-bank-card-header">
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <span style={{ fontSize: '13px' }}>🏦</span>
                                        <span className="font-mono" style={{ fontSize: '10px', fontWeight: 800, color: '#f6c453', letterSpacing: '0.06em' }}>
                                          TÀI KHOẢN NGÂN HÀNG NHẬN THÙ LAO
                                        </span>
                                      </div>
                                      <span className="font-mono" style={{ fontSize: '10px', color: '#34d399', fontWeight: 700 }}>
                                        ✓ Khớp họ tên CCCD
                                      </span>
                                    </div>

                                    <div className="tvp-bank-card-grid">
                                      <div>
                                        <div className="tvp-id-field-label">Tên ngân hàng</div>
                                        <div className="tvp-id-field-val" style={{ color: '#f8fafc', fontSize: '12px' }}>
                                          {app.payoutBankName}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="tvp-id-field-label">Số tài khoản (STK)</div>
                                        <div className="tvp-id-field-val font-mono" style={{ color: '#fde68a', fontSize: '12.5px', letterSpacing: '0.04em' }}>
                                          {app.payoutAccountNumber}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="tvp-id-field-label">Tên chủ tài khoản</div>
                                        <div className="tvp-id-field-val" style={{ color: '#34d399', fontSize: '12px' }}>
                                          {app.payoutAccountHolder}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* RIGHT COLUMN: Clean Borderless Dossier Sheet (Zero Nested Boxes) */}
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: '14px',
                                    padding: '16px 18px',
                                    borderRadius: '14px',
                                    background: 'rgba(13, 19, 34, 0.72)',
                                    border: '1px solid rgba(148, 163, 184, 0.14)',
                                  }}
                                >
                                  {/* Section 1: Eligibility Key-Value List */}
                                  <div>
                                    <div
                                      className="font-mono"
                                      style={{
                                        fontSize: '10px',
                                        color: '#34d399',
                                        fontWeight: 800,
                                        letterSpacing: '0.07em',
                                        marginBottom: '8px',
                                      }}
                                    >
                                      ĐIỀU KIỆN ĐẠT CHUẨN NÂNG CẤP
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                                      {[
                                        { label: 'Độ tuổi lao động', value: `✓ ${exactAge} tuổi (Đủ 18)` },
                                        { label: 'Quy tắc Trọng tài', value: `✓ Đã ký ${app.operatorCodeVersion}` },
                                        {
                                          label: 'Fair-Play & Kinh nghiệm',
                                          value: `✓ ${app.fairPlayScore}% • ${app.playedTournaments} giải đã đấu`,
                                        },
                                        { label: 'Kỷ luật & Công nợ', value: '✓ 0 V nợ • 0 án phạt' },
                                      ].map((row, idx) => (
                                        <div
                                          key={row.label}
                                          style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '6px 0',
                                            borderBottom:
                                              idx < 3 ? '1px solid rgba(148, 163, 184, 0.08)' : 'none',
                                            fontSize: '12px',
                                          }}
                                        >
                                          <span style={{ color: '#94a3b8' }}>{row.label}</span>
                                          <strong className="font-mono" style={{ color: '#34d399', fontWeight: 700 }}>
                                            {row.value}
                                          </strong>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Section 2: Registered GameModes & Linked UIDs */}
                                  <div
                                    style={{
                                      paddingTop: '12px',
                                      borderTop: '1px solid rgba(148, 163, 184, 0.12)',
                                    }}
                                  >
                                    <div
                                      className="font-mono"
                                      style={{
                                        fontSize: '10px',
                                        color: '#94a3b8',
                                        fontWeight: 800,
                                        letterSpacing: '0.07em',
                                        marginBottom: '7px',
                                      }}
                                    >
                                      BỘ MÔN ĐĂNG KÝ & GAME UID
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        gap: '8px',
                                        marginBottom: '6px',
                                      }}
                                    >
                                      {app.targetGameModes.map((mode, i) => (
                                        <span
                                          key={i}
                                          className="font-mono"
                                          style={{
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            padding: '2px 8px',
                                            borderRadius: '4px',
                                            background: 'rgba(16, 185, 129, 0.12)',
                                            color: '#34d399',
                                          }}
                                        >
                                          {mode}
                                        </span>
                                      ))}
                                    </div>
                                    <div className="font-mono" style={{ fontSize: '11.5px', color: '#cbd5e1' }}>
                                      {app.linkedGames.join('  •  ')}
                                    </div>
                                  </div>

                                  {/* Section 3: Candidate Statement with Clean Left Accent Bar */}
                                  <div
                                    style={{
                                      paddingTop: '12px',
                                      borderTop: '1px solid rgba(148, 163, 184, 0.12)',
                                    }}
                                  >
                                    <div
                                      className="font-mono"
                                      style={{
                                        fontSize: '10px',
                                        color: '#94a3b8',
                                        fontWeight: 800,
                                        letterSpacing: '0.07em',
                                        marginBottom: '6px',
                                      }}
                                    >
                                      CAM KẾT & KINH NGHIỆM CỦA ỨNG VIÊN
                                    </div>
                                    <div
                                      style={{
                                        paddingLeft: '12px',
                                        borderLeft: '2px solid rgba(16, 185, 129, 0.65)',
                                        fontSize: '12.5px',
                                        color: '#e2e8f0',
                                        lineHeight: 1.55,
                                        fontStyle: 'italic',
                                      }}
                                    >
                                      “{app.statement}”
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Decision Controls or Finalized Audit Receipt */}
                              {!isFinal ? (
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    flexWrap: 'wrap',
                                    paddingTop: '4px',
                                  }}
                                >
                                  <input
                                    type="text"
                                    value={appRationales[app.id] ?? ''}
                                    onChange={(e) =>
                                      setAppRationales((prev) => ({
                                        ...prev,
                                        [app.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Nhập lý do thẩm định bắt buộc (VD: Đã đối soát CCCD & STK ngân hàng khớp, duyệt lên Probation)..."
                                    className="expand-audit-input"
                                    style={{ flex: '1 1 280px' }}
                                  />
                                  {app.status === 'SUBMITTED' && (
                                    <button
                                      type="button"
                                      className="btn-secondary-sm"
                                      disabled={isBusy}
                                      onClick={() => handleReviewOperatorApplication(app, 'START_REVIEW')}
                                    >
                                      🔎 Tiếp Nhận Đối Soát
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn-primary-sm"
                                    disabled={isBusy}
                                    title="Xác nhận thông tin chính xác — Phê duyệt lên Người Phụ Trách và cấp Khung Tập Sự OP1"
                                    style={{
                                      background: 'linear-gradient(135deg, #059669, #10b981)',
                                      borderColor: 'rgba(52, 211, 153, 0.55)',
                                    }}
                                    onClick={() => handleReviewOperatorApplication(app, 'APPROVE')}
                                  >
                                    ✓ Phê Duyệt & Cấp Khung Tập Sự OP1
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary-sm"
                                    disabled={isBusy}
                                    style={{ borderColor: 'rgba(239, 68, 68, 0.5)', color: '#fca5a5' }}
                                    onClick={() => handleReviewOperatorApplication(app, 'REJECT')}
                                  >
                                    ✕ Từ Chối Hồ Sơ
                                  </button>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    paddingTop: '8px',
                                    borderTop: '1px dashed rgba(148, 163, 184, 0.2)',
                                    fontSize: '12px',
                                    color: app.status === 'APPROVED' ? '#34d399' : '#fca5a5',
                                  }}
                                >
                                  <span>
                                    <strong>Quyết định ({app.reviewedAt}):</strong> {app.reviewerNote}
                                  </span>
                                  {app.assignedFrameKey && (
                                    <span className="font-mono" style={{ fontSize: '11px', color: '#f6c453' }}>
                                      ⚖️ Đã cấp khung: {app.assignedFrameKey}
                                    </span>
                                  )}
                                </div>
                              )}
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
            totalItems={appsPager.totalItems}
            page={appsPager.page}
            pageSize={appsPager.pageSize}
            onPageChange={appsPager.setPage}
            onPageSizeChange={appsPager.setPageSize}
            itemLabel="hồ sơ ứng viên"
          />
        </div>
      )}

      {/* --- SUBTAB 3: OPERATOR REVIEW MODERATION QUEUE (ADM-022) --- */}
      {activeSubTab === 'moderation' && (
        <div
          className="panel-card"
          style={{
            padding: '18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div className="enterprise-list-toolbar">
            <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
              🚩 Hàng Đợi Kiểm Duyệt Đánh Giá Trọng Tài (Maker-Checker)
            </h3>
            <div className="enterprise-list-toolbar-controls">
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="Tìm mã vụ việc, trọng tài, giải đấu..."
                className="expand-audit-input"
                style={{ minWidth: '230px', flex: 'none', height: '34px' }}
              />
              <select
                value={reviewStatusFilter}
                onChange={(e) => setReviewStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'EXECUTED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '34px', minWidth: '150px' }}
              >
                <option value="ALL">Tất cả ({flaggedReviews.length})</option>
                <option value="PENDING">⏳ Chờ xử lý</option>
                <option value="EXECUTED">✓ Đã thực thi</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '620px', overflowY: 'auto', paddingRight: '4px' }}>
            {reviewsPager.paginatedItems.map((c) => (
              <div
                key={c.id}
                style={{
                  background: 'rgba(15, 23, 42, 0.55)',
                  borderLeft: '3px solid #fb7185',
                  borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <code className="font-mono text-cyan" style={{ fontWeight: 800 }}>
                      {c.id}
                    </code>
                    <span style={{ color: '#94a3b8', fontSize: '12px' }}>• {c.reportedAt}</span>
                    <span style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 600 }}>
                      Giải đấu: <strong style={{ color: '#f8fafc' }}>{c.tournamentTitle}</strong>
                    </span>
                  </div>

                  <div>
                    {c.status === 'PENDING_PROPOSAL' && (
                      <span className="status-badge ready-for-approval">⏳ Chờ Maker đề xuất</span>
                    )}
                    {c.status === 'PENDING_CHECKER' && (
                      <span className="status-badge live">🛡️ Đã có Maker • Chờ Checker duyệt</span>
                    )}
                    {c.status === 'RESOLVED_HIDDEN' && (
                      <span className="status-badge approved">🔒 Đã ẩn đánh giá trả thù</span>
                    )}
                    {c.status === 'RESOLVED_KEPT' && (
                      <span className="status-badge approved">✅ Giữ nguyên đánh giá</span>
                    )}
                    {c.status === 'RESOLVED_SANCTIONED' && (
                      <span className="status-badge ready-for-approval">🚫 Đã ẩn & Chế tài</span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                    gap: '14px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                      ĐÁNH GIÁ TỪ TUYỂN THỦ: {c.participantName} ({c.participantTeam}) • ★ {c.rating}/5
                    </div>
                    <div style={{ fontSize: '13px', color: '#e2e8f0', fontStyle: 'italic' }}>
                      “{c.reviewComment}”
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '11px', color: '#ff2a4b', fontWeight: 700, marginBottom: '4px' }}>
                      BÁO CÁO LẠM DỤNG TỪ TRỌNG TÀI: {c.operatorName} ({c.operatorId})
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#f8fafc' }}>{c.reportReason}</div>
                  </div>
                </div>

                {c.makerAdmin && (
                  <div style={{ fontSize: '12px', color: '#cbd5e1', paddingTop: '8px', borderTop: '1px dashed rgba(148,163,184,0.2)' }}>
                    <strong className="text-cyan">Đề xuất Maker ({c.makerAdmin}):</strong> {c.makerRationale}
                    {c.checkerAdmin && (
                      <div style={{ color: '#34d399', marginTop: '4px' }}>
                        ✓ Checker đã phê chuẩn: <strong>{c.checkerAdmin}</strong> ({c.checkerResolvedAt})
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  {c.status === 'PENDING_PROPOSAL' && (
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => {
                        setSelectedReviewCase(c);
                        setMakerActionProposal('HIDE_REVIEW');
                        setMakerRationaleInput('');
                      }}
                    >
                      ✍️ Đề Xuất Phán Quyết (Maker)
                    </button>
                  )}

                  {c.status === 'PENDING_CHECKER' && (
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => handleCheckerApprove(c.id)}
                    >
                      ✓ Ký Duyệt & Thực Thi (Checker Super Admin)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <TablePaginationBar
            totalItems={reviewsPager.totalItems}
            page={reviewsPager.page}
            pageSize={reviewsPager.pageSize}
            onPageChange={reviewsPager.setPage}
            onPageSizeChange={reviewsPager.setPageSize}
            itemLabel="khiếu nại đánh giá"
          />
        </div>
      )}

      {/* --- MODAL 1: OPERATOR FULL OVERWATCH & INTERVENTION MODAL (PORTAL) --- */}
      {isMounted &&
        selectedOperator &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setSelectedOperator(null)}>
            <div
              className="modal-card"
              style={{ maxWidth: '660px', width: '94%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <PrestigeAvatarFrame
                    preset={getOperatorFrameKeyByTier(selectedOperator.tier)}
                    initials={selectedOperator.avatarInitials}
                    size="md"
                    sealText={getOperatorSealByTier(selectedOperator.tier)}
                  />
                  <div>
                    <div className="font-mono" style={{ fontSize: '11px', color: '#10b981', fontWeight: 800 }}>
                      ⚖️ HỒ SƠ ĐỊNH DANH & QUYỀN CAN THIỆP TRỌNG TÀI ({selectedOperator.id})
                    </div>
                    <h3 style={{ margin: '2px 0 0 0' }}>
                      {selectedOperator.name} ({selectedOperator.callsign}) — Tier {selectedOperator.tier}
                    </h3>
                  </div>
                </div>
                <button type="button" className="btn-icon" onClick={() => setSelectedOperator(null)}>
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Live Duty Status Override */}
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '6px' }}>
                    1. ADMIN GHI ĐÈ TRẠNG THÁI TRỰC GIẢI CỦA TRỌNG TÀI:
                  </label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {(['ONLINE', 'AWAY', 'DND'] as OperatorDutyState[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={selectedOperator.dutyState === st ? 'btn-primary-sm' : 'btn-secondary-sm'}
                        onClick={() => handleForceDutyState(selectedOperator.id, st)}
                      >
                        {st === 'ONLINE'
                          ? '🟢 Bật Sẵn Sàng Nhận Ca (ONLINE)'
                          : st === 'AWAY'
                            ? '🟡 Chuyển Tạm Nghỉ (AWAY)'
                            : '🔴 Khóa Nhận Ca Mới (DND)'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Game UIDs & V-Wallet Summary */}
                <div className="modal-summary-box">
                  <div className="sum-row">
                    <span>Ca trực hiện tại:</span>
                    <strong className="text-cyan">{selectedOperator.activeShiftLabel}</strong>
                  </div>
                  <div className="sum-row">
                    <span>Số dư Ví V & Ngân hàng nhận thù lao:</span>
                    <strong className="font-mono text-gold">
                      {selectedOperator.vWalletBalance.toLocaleString('vi-VN')} V • {selectedOperator.bankDestination}
                    </strong>
                  </div>
                  <div className="sum-row">
                    <span>Định danh Game UID Trọng tài:</span>
                    <strong className="font-mono">
                      LQ: {selectedOperator.gameUids.lq} • BR: {selectedOperator.gameUids.ff} • WR: {selectedOperator.gameUids.wr}
                    </strong>
                  </div>
                  <div className="sum-row">
                    <span>Độ tin cậy & Đánh giá:</span>
                    <strong>
                      {selectedOperator.reliabilityRate}% • ★ {selectedOperator.ratingScore.toFixed(1)} ({selectedOperator.completedTournaments} giải hoàn thành)
                    </strong>
                  </div>
                </div>

                {/* Tier Promotion / Demotion */}
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '6px' }}>
                    2. NÂNG / HẠ CẤP BẬC TIER TRỌNG TÀI:
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {(['GOLD', 'SILVER', 'BRONZE', 'PROBATION'] as OperatorTier[]).map((tierOption) => (
                      <button
                        key={tierOption}
                        type="button"
                        className={selectedOperator.tier === tierOption ? 'btn-primary-sm' : 'btn-secondary-sm'}
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => handleUpdateTier(selectedOperator.id, tierOption)}
                      >
                        {tierOption}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Admin Directive Input */}
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '6px' }}>
                    3. GỬI CHỈ THỊ TRỰC TIẾP XUỐNG MÀN HÌNH CỦA TRỌNG TÀI NÀY:
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      value={directiveMessage}
                      onChange={(e) => setDirectiveMessage(e.target.value)}
                      placeholder="Nhập mệnh lệnh điều phối hoặc nhắc nhở nghiệp vụ..."
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        background: '#0f172a',
                        border: '1px solid rgba(255, 42, 75, 0.35)',
                        borderRadius: '6px',
                        color: '#ffffff',
                        fontSize: '12.5px',
                      }}
                    />
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => {
                        if (!directiveMessage.trim()) return;
                        showToast(
                          `📢 Đã phát chỉ thị khẩn của Admin xuống bàn điều hành của ${selectedOperator.name} (${selectedOperator.callsign})!`
                        );
                        setDirectiveMessage('');
                      }}
                    >
                      📢 Phát Chỉ Thị
                    </button>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                {selectedOperator.hasPendingExam && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => handleApproveCertificationExam(selectedOperator.id)}
                  >
                    🎓 Phê Duyệt Sát Hạch Battle Royale 52 Người
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={() => setSelectedOperator(null)}>
                  Đóng Hồ Sơ
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* --- MODAL 2: MAKER PROPOSAL MODAL (PORTAL) --- */}
      {isMounted &&
        selectedReviewCase &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setSelectedReviewCase(null)}>
            <div className="modal-card" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Đề Xuất Phán Quyết Maker: {selectedReviewCase.id}</h3>
                <button type="button" className="btn-icon" onClick={() => setSelectedReviewCase(null)}>
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ fontSize: '13px', color: '#cbd5e1' }}>
                  Đánh giá từ <strong>{selectedReviewCase.participantName}</strong> ({selectedReviewCase.rating}★):
                  <div style={{ fontStyle: 'italic', marginTop: '4px', color: '#f8fafc' }}>
                    “{selectedReviewCase.reviewComment}”
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {[
                    { id: 'HIDE_REVIEW', label: 'Ẩn đánh giá trả thù phán quyết đúng luật khỏi hồ sơ Trọng tài' },
                    { id: 'KEEP_PUBLIC', label: 'Bác khiếu nại & Giữ công khai (Đánh giá hợp lệ)' },
                    { id: 'HIDE_AND_SANCTION', label: 'Ẩn đánh giá & Cảnh cáo tài khoản tuyển thủ vu khống' },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '12.5px',
                        color: '#f8fafc',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="radio"
                        name="makerAction"
                        checked={makerActionProposal === opt.id}
                        onChange={() => setMakerActionProposal(opt.id as any)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '4px' }}>
                    LÝ GIẢI THẨM ĐỊNH (RATIONALE CHO CHECKER):
                  </label>
                  <textarea
                    rows={3}
                    value={makerRationaleInput}
                    onChange={(e) => setMakerRationaleInput(e.target.value)}
                    placeholder="Nhập kết quả đối soát log 3 lần gọi No-show và Nhóm Chat Kín..."
                    className="checker-textarea"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setSelectedReviewCase(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleSubmitMakerProposal(selectedReviewCase.id)}
                >
                  Gửi Sang Checker Thẩm Định
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* --- SUBTAB 3: PER-GAME/MODE QUALIFICATION POLICIES & OPEN SHIFTS (CLUSTER 2B — CCR-012) --- */}
      {activeSubTab === 'qualifications' && (
        <div className="panel-card" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#f8fafc' }}>
                🎓 Chuẩn Sát Hạch Trọng Tài Theo Game/Mode (<code>GET/POST /admin/operator/qualification-policies</code>)
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                Đúng CCR-012: Duyệt hồ sơ onboarding chưa đồng nghĩa đủ điều kiện điều hành giải — Trọng tài bắt buộc vượt qua đánh giá riêng theo từng Game & GameMode trước khi nhận ca trực mở.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={async () => {
                playClickPulse();
                const res = await adminFetchJson('/admin/operator/qualification-policies');
                showToast(
                  `🔄 ${res.ok ? '[LIVE API] ' : ''}Đã đồng bộ danh sách chính sách sát hạch trọng tài từ Backend!`,
                );
              }}
            >
              🔄 Đồng bộ từ Backend
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '14px' }}>
            {qualPolicies.map((qp) => (
              <div key={qp.id} className="expand-card" style={{ padding: '15px', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#f8fafc', fontSize: '13.5px' }}>{qp.gameName}</strong>
                  <span className="font-mono" style={{ fontSize: '10.5px', color: '#10b981', border: '1px solid rgba(16,185,129,0.4)', padding: '2px 8px', borderRadius: '999px' }}>
                    {qp.status}
                  </span>
                </div>
                <div className="expand-kv">
                  <span>Mã chuẩn / Thể thức</span>
                  <strong className="font-mono" style={{ color: '#fb7185' }}>{qp.code}</strong>
                </div>
                <div className="expand-kv">
                  <span>GameMode áp dụng</span>
                  <strong>{qp.modeName}</strong>
                </div>
                <div className="expand-kv">
                  <span>Ngưỡng Tin cậy tối thiểu / Thử việc</span>
                  <strong className="font-mono" style={{ color: '#f6c453' }}>
                    {qp.minReliabilityPct}% SLA • {qp.probationTournaments} giải thử việc
                  </strong>
                </div>
                <div className="expand-kv">
                  <span>Trọng tài đạt chuẩn / Ca trực đang mở</span>
                  <strong className="font-mono" style={{ color: '#10b981' }}>
                    {qp.certifiedCount} đạt chuẩn • {qp.openShifts} ca mở
                  </strong>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newQualCode.trim() || !newQualMode.trim()) return;
              playApprovalChime();
              const code = newQualCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
              const res = await adminFetchJson('/admin/operator/qualification-policies', {
                method: 'POST',
                idempotencyKey: crypto.randomUUID(),
                body: {
                  code,
                  gameName: newQualGame,
                  modeName: newQualMode.trim(),
                  minReliabilityPct: 95,
                  probationTournaments: 3,
                },
              });
              setQualPolicies((prev) => [
                ...prev,
                {
                  id: crypto.randomUUID(),
                  code,
                  gameName: newQualGame,
                  modeName: newQualMode.trim(),
                  minReliabilityPct: 95,
                  probationTournaments: 3,
                  certifiedCount: 0,
                  openShifts: 1,
                  status: 'PUBLISHED',
                },
              ]);
              setNewQualCode('');
              setNewQualMode('');
              showToast(
                `🎓 ${res.ok ? '[LIVE API] ' : ''}Đã xuất bản chính sách sát hạch bất biến ${code} cho ${newQualGame}!`,
              );
            }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}
          >
            <input
              type="text"
              value={newQualCode}
              onChange={(e) => setNewQualCode(e.target.value)}
              placeholder="Mã chuẩn (VD: QUAL-PUBG-SQUAD)"
              className="expand-audit-input"
            />
            <select
              value={newQualGame}
              onChange={(e) => setNewQualGame(e.target.value)}
              className="enterprise-filter-select"
            >
              <option value="Liên Quân Mobile">Liên Quân Mobile</option>
              <option value="Free Fire">Free Fire</option>
              <option value="LMHT: Tốc Chiến">LMHT: Tốc Chiến</option>
              <option value="PUBG Mobile">PUBG Mobile</option>
            </select>
            <input
              type="text"
              value={newQualMode}
              onChange={(e) => setNewQualMode(e.target.value)}
              placeholder="Tên GameMode (VD: Squad 4v4 Point Rush)..."
              className="expand-audit-input"
            />
            <button type="submit" className="btn-primary-sm">
              🎓 Xuất Bản Chuẩn Sát Hạch Mới
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
