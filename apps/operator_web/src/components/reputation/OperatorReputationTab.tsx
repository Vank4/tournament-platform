'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../common/ToastProvider';
import { HelpPopover } from '../common/HelpPopover';
import { operatorApi, fetchOperatorDbSync } from '../../lib/api-client';

interface ReviewItem {
  id: string;
  tournamentTitle: string;
  reviewerName: string;
  reviewerTeam: string;
  rating: number;
  date: string;
  comment: string;
  tags: string[];
  isReported: boolean;
  status: 'APPROVED' | 'PENDING_MODERATION';
}

interface QualificationItem {
  id: string;
  game: string;
  mode: string;
  certifiedDate: string;
  status: 'CERTIFIED' | 'PROBATION' | 'EXPIRED';
  expiryDate: string;
  gameUid: string;
}

interface WalletTransaction {
  id: string;
  type: 'PAYOUT' | 'WITHDRAW' | 'BONUS';
  title: string;
  referenceCode: string;
  timestamp: string;
  amountV: number;
  balanceAfterV: number;
  status: 'COMPLETED' | 'PROCESSING';
  bankTarget?: string;
}

interface PayoutBankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isDefault: boolean;
  type: 'BANK' | 'EWALLET';
}

interface AvatarPreset {
  id: string;
  label: string;
  badgeText: string;
  gradient: string;
  ringColor: string;
  glow: string;
}

const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'preset-cyan',
    label: 'Cyber Referee Cyan',
    badgeText: 'HN',
    gradient: 'linear-gradient(135deg, #0284C7 0%, #00F2FE 100%)',
    ringColor: '#00F2FE',
    glow: '0 0 22px rgba(0, 242, 254, 0.45)',
  },
  {
    id: 'preset-gold',
    label: 'Grandmaster Gold',
    badgeText: '⚡HN',
    gradient: 'linear-gradient(135deg, #B45309 0%, #F6C453 100%)',
    ringColor: '#F6C453',
    glow: '0 0 22px rgba(246, 196, 83, 0.45)',
  },
  {
    id: 'preset-crimson',
    label: 'Apex Enforcer Red',
    badgeText: '🛡️HN',
    gradient: 'linear-gradient(135deg, #991B1B 0%, #EF4444 100%)',
    ringColor: '#EF4444',
    glow: '0 0 22px rgba(239, 68, 68, 0.45)',
  },
  {
    id: 'preset-purple',
    label: 'Quantum Arbiter',
    badgeText: '⚖️HN',
    gradient: 'linear-gradient(135deg, #6B21A8 0%, #A855F7 100%)',
    ringColor: '#A855F7',
    glow: '0 0 22px rgba(168, 85, 247, 0.45)',
  },
];

export function OperatorReputationTab() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sub-navigation inside Profile & Reputation
  const [activeSubView, setActiveSubView] = useState<'profile' | 'wallet' | 'settings'>('profile');
  const [isMounted, setIsMounted] = useState(false);

  // --- 1. INTERACTIVE OPERATOR PROFILE & AVATAR STATE ---
  const [profileData, setProfileData] = useState({
    displayName: 'Hoàng Nam',
    callsign: 'Alex_Ref',
    operatorCode: 'OP-VN-089',
    tierLabel: 'TIER 2 • SILVER',
    joinedDate: '15/06/2026',
    dutyStatus: 'ONLINE' as 'ONLINE' | 'AWAY' | 'DND',
    phoneHotline: '0912 889 045',
    discordTag: 'Alex_Ref#0089',
    serverRegion: 'VN-HCM (Cụm Máy Chủ Miền Nam)',
    bio: 'Trọng tài Esports cấp độ Tier 2 chuyên trách MOBA 5v5 (Liên Quân, Tốc Chiến) và Battle Royale Sinh Tồn 52 người.',
    lqUid: 'LQ_REF_882901',
    ffUid: 'FF_REF_551920',
    wrUid: 'WR_REF_990112',
  });

  const [selectedPresetId, setSelectedPresetId] = useState<string>('preset-cyan');
  const [customAvatarDataUrl, setCustomAvatarDataUrl] = useState<string | null>(null);
  const [avatarFrameStyle, setAvatarFrameStyle] = useState<'SILVER_LASER' | 'GOLD_CROWN' | 'NEON_PULSE'>('SILVER_LASER');
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [editDraft, setEditDraft] = useState(profileData);

  // --- 2. V-WALLET, WITHDRAWAL & TRANSACTION LEDGER STATE ---
  const [availableBalanceV, setAvailableBalanceV] = useState<number>(1280);
  const [escrowBalanceV] = useState<number>(80);
  const [lifetimeEarnedV, setLifetimeEarnedV] = useState<number>(4650);
  const [txFilter, setTxFilter] = useState<'ALL' | 'PAYOUT' | 'WITHDRAW' | 'BONUS'>('ALL');

  const [bankAccounts, setBankAccounts] = useState<PayoutBankAccount[]>([
    {
      id: 'bank-01',
      bankName: 'Vietcombank (VCB)',
      accountNumber: '•••• •••• 8890',
      accountHolder: 'NGUYEN HOANG NAM',
      isDefault: true,
      type: 'BANK',
    },
    {
      id: 'bank-02',
      bankName: 'Ví Điện Tử MoMo',
      accountNumber: '0912 ••• 045',
      accountHolder: 'NGUYEN HOANG NAM',
      isDefault: false,
      type: 'EWALLET',
    },
  ]);

  const [transactions, setTransactions] = useState<WalletTransaction[]>([
    {
      id: 'TX-V9942',
      type: 'PAYOUT',
      title: 'Thù lao 5% nghiệm thu ca trực Liên Quân Cộng Đồng — Mùa 1',
      referenceCode: '#INST-LQ-101',
      timestamp: 'Hôm nay, 16:45',
      amountV: 40,
      balanceAfterV: 1280,
      status: 'COMPLETED',
    },
    {
      id: 'TX-V9918',
      type: 'BONUS',
      title: 'Thưởng SLA 100% đúng giờ & giải quyết khiếu nại L1 dưới 4 phút',
      referenceCode: '#SLA-WEEK-42',
      timestamp: 'Hôm qua, 22:10',
      amountV: 25,
      balanceAfterV: 1240,
      status: 'COMPLETED',
    },
    {
      id: 'TX-V9875',
      type: 'PAYOUT',
      title: 'Thù lao điều hành Free Fire Sinh Tồn Ao Làng S1 (52 Tuyển Thủ)',
      referenceCode: '#INST-FF-098',
      timestamp: '23/11/2026, 21:30',
      amountV: 35,
      balanceAfterV: 1215,
      status: 'COMPLETED',
    },
    {
      id: 'TX-V9804',
      type: 'WITHDRAW',
      title: 'Rút tiền V về tài khoản Vietcombank (•••• 8890)',
      referenceCode: '#WD-VCB-8890',
      timestamp: '20/11/2026, 14:15',
      amountV: -500,
      balanceAfterV: 1180,
      status: 'COMPLETED',
      bankTarget: 'Vietcombank •••• 8890 (500,000 ₫)',
    },
    {
      id: 'TX-V9760',
      type: 'PAYOUT',
      title: 'Thù lao ca trực Liên Quân Cuối Tuần — Tuần 2 (BO3)',
      referenceCode: '#INST-LQ-092',
      timestamp: '18/11/2026, 20:55',
      amountV: 40,
      balanceAfterV: 1680,
      status: 'COMPLETED',
    },
  ]);

  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAmountV, setWithdrawAmountV] = useState<string>('500');
  const [selectedBankId, setSelectedBankId] = useState<string>('bank-01');
  const [withdrawPin, setWithdrawPin] = useState<string>('');
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState<boolean>(false);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<WalletTransaction | null>(null);

  // Add Bank Account Modal
  const [isAddBankModalOpen, setIsAddBankModalOpen] = useState(false);
  const [newBankName, setNewBankName] = useState('Techcombank (TCB)');
  const [newBankNumber, setNewBankNumber] = useState('');
  const [newBankHolder, setNewBankHolder] = useState('NGUYEN HOANG NAM');

  // --- 3. SECURITY, PASSWORD & CONSOLE PREFERENCES STATE ---
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [autoPayoutWithdraw, setAutoPayoutWithdraw] = useState(false);

  const [consolePrefs, setConsolePrefs] = useState({
    disputeSirenSound: true,
    noShowAutoReminder: true,
    autoWelcomeChatMsg: true,
    compactBracketHud: false,
    welcomeTemplate:
      '[THÔNG BÁO TRỌNG TÀI]: Chào mừng 10 tuyển thủ! Vui lòng kiểm tra đúng UID trong Snapshot Roster và vào phòng Lobby trước 5 phút.',
  });

  // --- 4. REVIEWS & QUALIFICATIONS STATE ---
  const [reviews, setReviews] = useState<ReviewItem[]>([
    {
      id: 'rev-01',
      tournamentTitle: 'Genesis Open Championship 2026',
      reviewerName: 'Lai Bâng (Captain)',
      reviewerTeam: 'Saigon Phantom',
      rating: 5,
      date: '20/10/2026',
      comment:
        'Trọng tài điều hành rất chuyên nghiệp, tạo phòng và phát mật khẩu đúng giờ. Khiếu nại mismatch tỉ số được giải quyết trong 3 phút.',
      tags: ['Đúng giờ', 'Phán quyết công tâm', 'Xử lý tranh chấp nhanh'],
      isReported: false,
      status: 'APPROVED',
    },
    {
      id: 'rev-02',
      tournamentTitle: 'Clash of Titans - Weekly #02',
      reviewerName: 'QuangHai (Co-Captain)',
      reviewerTeam: 'V Gaming',
      rating: 5,
      date: '18/10/2026',
      comment: 'Hỗ trợ nhiệt tình, giải thích luật no-show rõ ràng giúp 2 đội yên tâm thi đấu.',
      tags: ['Giao tiếp lịch sự', 'Hỗ trợ kịp thời'],
      isReported: false,
      status: 'APPROVED',
    },
    {
      id: 'rev-03',
      tournamentTitle: 'Arena of Glory Pre-Season',
      reviewerName: 'ToxicGamer#9999',
      reviewerTeam: 'Rogue Squad',
      rating: 1,
      date: '16/10/2026',
      comment:
        'Trọng tài xử ép đội chúng tôi khi xử thua vì lỗi không check-in đúng giờ. Không thể chấp nhận được!',
      tags: ['Thái độ chưa chuyên nghiệp'],
      isReported: false,
      status: 'APPROVED',
    },
  ]);

  const [qualifications, setQualifications] = useState<QualificationItem[]>([
    {
      id: 'qual-01',
      game: 'Liên Quân Mobile',
      mode: 'Standard 5v5 & Tournament BO3/BO5',
      certifiedDate: '15/08/2026',
      status: 'CERTIFIED',
      expiryDate: '15/08/2027',
      gameUid: 'LQ_REF_882901',
    },
    {
      id: 'qual-02',
      game: 'Tốc Chiến (Wild Rift)',
      mode: 'Competitive 5v5 Standard',
      certifiedDate: '01/09/2026',
      status: 'CERTIFIED',
      expiryDate: '01/09/2027',
      gameUid: 'WR_REF_990112',
    },
    {
      id: 'qual-03',
      game: 'Battle Royale Esports (52 Tuyển Thủ)',
      mode: 'Solo / Squad Sinh Tồn - Placement & Kill Matrix',
      certifiedDate: '—',
      status: 'PROBATION',
      expiryDate: 'Sẵn sàng thi sát hạch thực hành',
      gameUid: 'FF_REF_551920',
    },
  ]);

  // Report Modal State
  const [selectedReviewForReport, setSelectedReviewForReport] = useState<ReviewItem | null>(null);
  const [reportReason, setReportReason] = useState('RETALIATION_REVIEW');
  const [reportEvidence, setReportEvidence] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Load real data if backend is active
  useEffect(() => {
    async function loadRealData() {
      try {
        const [profileRes, qualsRes, dbSyncRes] = await Promise.allSettled([
          operatorApi.GET('/operator/me/profile'),
          operatorApi.GET('/operator/me/qualifications'),
          fetchOperatorDbSync('reputation'),
        ]);

        if (
          dbSyncRes.status === 'fulfilled' &&
          dbSyncRes.value.apiRunning &&
          dbSyncRes.value.dbConnected &&
          dbSyncRes.value.data?.reputation
        ) {
          const rep = dbSyncRes.value.data.reputation;
          if (Array.isArray(rep.qualifications) && rep.qualifications.length > 0) {
            const mapped: QualificationItem[] = rep.qualifications.map((q: any, idx: number) => ({
              id: String(q.id || `qual-db-${idx}`),
              game: q.game || 'Liên Quân Mobile',
              mode: q.mode || 'Standard 5v5 & Tournament BO3/BO5',
              certifiedDate: q.certifiedAt
                ? new Date(q.certifiedAt).toLocaleDateString('vi-VN')
                : '15/08/2026',
              status: (String(q.status || 'CERTIFIED').toUpperCase() as any) || 'CERTIFIED',
              expiryDate: q.expiresAt
                ? new Date(q.expiresAt).toLocaleDateString('vi-VN')
                : '15/08/2027',
              gameUid: idx === 0 ? 'LQ_REF_882901' : idx === 1 ? 'WR_REF_990112' : 'FF_REF_551920',
            }));
            setQualifications(mapped);
          }

          if (Array.isArray(rep.reviews) && rep.reviews.length > 0) {
            const mappedRevs: ReviewItem[] = rep.reviews.map((r: any, idx: number) => ({
              id: String(r.id || `rev-db-${idx}`),
              tournamentTitle: r.tournamentTitle || 'Giải Đấu Cộng Đồng 2026',
              reviewerName: r.reviewerName || 'Tuyển thủ',
              reviewerTeam: 'Team Esports VN',
              rating: Number(r.rating || 5),
              date: r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '20/10/2026',
              comment: r.comment || 'Trọng tài điều hành rất chuyên nghiệp, đúng giờ.',
              tags:
                Number(r.rating || 5) >= 4
                  ? ['Đúng giờ', 'Phán quyết công tâm']
                  : ['Cần xem xét'],
              isReported:
                String(r.status).toUpperCase().includes('FLAG') ||
                String(r.status).toUpperCase().includes('PENDING'),
              status: String(r.status).toUpperCase().includes('PENDING')
                ? 'PENDING_MODERATION'
                : 'APPROVED',
            }));
            setReviews(mappedRevs);
          }
        }

        if (
          qualsRes.status === 'fulfilled' &&
          qualsRes.value.data?.data &&
          Array.isArray(qualsRes.value.data.data) &&
          qualsRes.value.data.data.length > 0
        ) {
          const mapped: QualificationItem[] = qualsRes.value.data.data.map((q: any, idx: number) => ({
            id: q.id || `qual-real-${idx}`,
            game: q.game_name || q.game_id || 'Liên Quân Mobile',
            mode: q.game_mode_code || 'Standard 5v5',
            certifiedDate: q.certified_at
              ? new Date(q.certified_at).toLocaleDateString('vi-VN')
              : '15/08/2026',
            status: (q.status as any) || 'CERTIFIED',
            expiryDate: q.expires_at
              ? new Date(q.expires_at).toLocaleDateString('vi-VN')
              : '15/08/2027',
            gameUid: idx === 0 ? 'LQ_REF_882901' : 'WR_REF_990112',
          }));
          setQualifications(mapped);
        }

        if (profileRes.status === 'fulfilled' && profileRes.value.data?.data) {
          showToast('Đã đồng bộ chứng chỉ và hồ sơ Trọng tài từ hệ thống điều hành.');
        }
      } catch {
        // Fallback giữ nguyên dữ liệu demo khi chạy offline
      }
    }
    loadRealData();
  }, [showToast]);

  const currentAvatarPreset =
    AVATAR_PRESETS.find((p) => p.id === selectedPresetId) || AVATAR_PRESETS[0];

  // Handle Custom Avatar Upload from Device
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomAvatarDataUrl(reader.result);
        showToast({
          type: 'success',
          title: 'Đã cập nhật ảnh đại diện Trọng tài',
          message: `Ảnh "${file.name}" đã được áp dụng lên Thẻ Định Danh Trọng Tài.`,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // Cycle Duty Status directly from Banner
  const handleCycleDutyStatus = (nextStatus: 'ONLINE' | 'AWAY' | 'DND') => {
    setProfileData((prev) => ({ ...prev, dutyStatus: nextStatus }));
    const labelMap = {
      ONLINE: '🟢 SẴN SÀNG NHẬN CA (ONLINE)',
      AWAY: '🟡 TẠM NGHỈ GIỮA CA (AWAY)',
      DND: '🔴 NGƯNG NHẬN CA KHẨN CẤP (DO NOT DISTURB)',
    };
    showToast({
      type: nextStatus === 'ONLINE' ? 'success' : nextStatus === 'AWAY' ? 'info' : 'warning',
      title: 'Đã chuyển trạng thái nhận ca trực',
      message: `Trạng thái hiện tại: ${labelMap[nextStatus]}`,
    });
  };

  // Save Profile Changes
  const handleSaveProfile = () => {
    setProfileData(editDraft);
    setQualifications((prev) =>
      prev.map((q, idx) => ({
        ...q,
        gameUid:
          idx === 0
            ? editDraft.lqUid
            : idx === 1
              ? editDraft.wrUid
              : editDraft.ffUid,
      }))
    );
    setIsEditProfileModalOpen(false);
    showToast({
      type: 'success',
      title: 'Đã lưu Hồ sơ & Định danh Game UID',
      message: `Hồ sơ Trọng tài ${editDraft.displayName} (${editDraft.callsign}) đã được cập nhật.`,
    });
  };

  // Handle V-Wallet Withdrawal
  const handleConfirmWithdraw = async () => {
    const amountNum = Number(withdrawAmountV);
    if (!Number.isFinite(amountNum) || amountNum < 100) {
      showToast({
        type: 'warning',
        title: 'Số lượng rút tối thiểu là 100 V',
        message: 'Vui lòng nhập số lượng từ 100 V trở lên (tương đương 100,000 ₫).',
      });
      return;
    }
    if (amountNum > availableBalanceV) {
      showToast({
        type: 'error',
        title: 'Vượt quá số dư khả dụng',
        message: `Số dư khả dụng hiện tại của bạn là ${availableBalanceV.toLocaleString('vi-VN')} V.`,
      });
      return;
    }
    if (withdrawPin.trim().length < 4) {
      showToast({
        type: 'warning',
        title: 'Thiếu mã xác thực rút tiền',
        message: 'Vui lòng nhập mã PIN bảo mật hoặc mật khẩu xác nhận (tối thiểu 4 ký tự).',
      });
      return;
    }

    setIsProcessingWithdraw(true);
    await new Promise((res) => setTimeout(res, 650));

    const targetBank =
      bankAccounts.find((b) => b.id === selectedBankId) || bankAccounts[0];
    const nextBalance = availableBalanceV - amountNum;
    const vndFormatted = (amountNum * 1000).toLocaleString('vi-VN');
    const newTx: WalletTransaction = {
      id: `TX-V${Math.floor(1000 + Math.random() * 8999)}`,
      type: 'WITHDRAW',
      title: `Rút tiền V về ${targetBank.bankName} (${targetBank.accountNumber})`,
      referenceCode: `#WD-${Date.now().toString().slice(-5)}`,
      timestamp: 'Vừa xong',
      amountV: -amountNum,
      balanceAfterV: nextBalance,
      status: 'COMPLETED',
      bankTarget: `${targetBank.bankName} • ${targetBank.accountNumber} (${vndFormatted} ₫)`,
    };

    setAvailableBalanceV(nextBalance);
    setTransactions((prev) => [newTx, ...prev]);
    setIsProcessingWithdraw(false);
    setIsWithdrawModalOpen(false);
    setWithdrawPin('');

    showToast({
      type: 'success',
      title: `Đã rút thành công ${amountNum.toLocaleString('vi-VN')} V (${vndFormatted} ₫)`,
      message: `Lệnh chi #${newTx.id} đã chuyển khoản tới ${targetBank.bankName} (${targetBank.accountNumber}).`,
    });
  };

  // Add new payout bank account
  const handleAddBankAccount = () => {
    if (!newBankNumber.trim() || !newBankHolder.trim()) {
      showToast({
        type: 'warning',
        title: 'Thiếu thông tin tài khoản thụ hưởng',
        message: 'Vui lòng nhập đầy đủ số tài khoản và tên chủ tài khoản.',
      });
      return;
    }
    const last4 = newBankNumber.trim().slice(-4);
    const created: PayoutBankAccount = {
      id: `bank-${Date.now()}`,
      bankName: newBankName,
      accountNumber: `•••• •••• ${last4}`,
      accountHolder: newBankHolder.toUpperCase(),
      isDefault: bankAccounts.length === 0,
      type: newBankName.toLowerCase().includes('momo') || newBankName.toLowerCase().includes('zalo') ? 'EWALLET' : 'BANK',
    };
    setBankAccounts((prev) => [...prev, created]);
    setSelectedBankId(created.id);
    setNewBankNumber('');
    setIsAddBankModalOpen(false);
    showToast({
      type: 'success',
      title: 'Đã liên kết tài khoản nhận thù lao mới',
      message: `${created.bankName} (${created.accountNumber}) đã sẵn sàng nhận giải ngân Ví V.`,
    });
  };

  // Change Password Handler
  const handleUpdatePassword = async () => {
    if (!currentPassword || !newPassword) {
      showToast({
        type: 'warning',
        title: 'Vui lòng nhập đầy đủ mật khẩu',
        message: 'Cần nhập mật khẩu hiện tại và mật khẩu mới.',
      });
      return;
    }
    if (newPassword.length < 8) {
      showToast({
        type: 'warning',
        title: 'Mật khẩu mới chưa đủ mạnh',
        message: 'Mật khẩu Trọng tài phải có tối thiểu 8 ký tự.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast({
        type: 'error',
        title: 'Mật khẩu xác nhận không khớp',
        message: 'Vui lòng kiểm tra lại ô nhập lại mật khẩu mới.',
      });
      return;
    }

    setIsUpdatingPassword(true);
    await new Promise((r) => setTimeout(r, 600));
    setIsUpdatingPassword(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    showToast({
      type: 'success',
      title: 'Đổi mật khẩu thành công!',
      message: 'Mật khẩu phiên Trọng tài đã được mã hóa và cập nhật an toàn.',
    });
  };

  // Probation Qualification Practice Exam
  const handleCompleteProbationExam = (qualId: string) => {
    setQualifications((prev) =>
      prev.map((q) =>
        q.id === qualId
          ? {
              ...q,
              status: 'CERTIFIED',
              certifiedDate: '26/11/2026',
              expiryDate: '26/11/2027',
            }
          : q
      )
    );
    showToast({
      type: 'success',
      title: '🎓 Đã vượt qua bài sát hạch Battle Royale 52 Tuyển Thủ!',
      message: 'Chứng chỉ Battle Royale Esports của bạn đã chuyển sang trạng thái ĐÃ CẤP CHỨNG CHỈ.',
    });
  };

  const handleOpenReportModal = (review: ReviewItem) => {
    setSelectedReviewForReport(review);
    setReportReason('RETALIATION_REVIEW');
    setReportEvidence('');
  };

  const handleConfirmReport = async () => {
    if (!selectedReviewForReport) return;
    setIsSubmittingReport(true);
    await new Promise((res) => setTimeout(res, 600));

    setReviews((prev) =>
      prev.map((r) =>
        r.id === selectedReviewForReport.id
          ? { ...r, isReported: true, status: 'PENDING_MODERATION' }
          : r
      )
    );

    setIsSubmittingReport(false);
    setSelectedReviewForReport(null);

    showToast({
      type: 'warning',
      title: 'Đã gửi báo cáo đánh giá lạm dụng',
      message: `Đánh giá #${selectedReviewForReport.id} đã được chuyển tới Ban Kiểm Duyệt Admin (ADM-022) để thẩm định Maker-Checker.`,
    });
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (txFilter === 'ALL') return true;
    return tx.type === txFilter;
  });

  const passwordStrength =
    newPassword.length === 0
      ? 0
      : newPassword.length < 6
        ? 30
        : newPassword.length < 10
          ? 70
          : 100;

  return (
    <div className="tab-pane-container op-profile-hub">
      {/* Hidden File Input for Custom Avatar Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleAvatarFileChange}
      />

      {/* =================================================================== */}
      {/* 1. PROPORTIONAL ESPORTS OPERATOR ID BANNER (BALANCED 3-ROW LOCKUP)  */}
      {/* =================================================================== */}
      <section className="op-id-banner">
        <div className="op-id-left">
          {/* Proportional Chamfered Hex/Shield Avatar Lockup matched to 3-row info height */}
          <div
            className={`op-avatar-emblem frame-${avatarFrameStyle.toLowerCase()}`}
            style={{
              background: customAvatarDataUrl ? '#090D16' : currentAvatarPreset.gradient,
              boxShadow: currentAvatarPreset.glow,
              borderColor: currentAvatarPreset.ringColor,
            }}
            onClick={() => {
              setEditDraft(profileData);
              setIsEditProfileModalOpen(true);
            }}
            title="Bấm để chỉnh sửa Hồ sơ & Ảnh đại diện"
          >
            {customAvatarDataUrl ? (
              <img
                src={customAvatarDataUrl}
                alt={profileData.displayName}
                className="op-avatar-img"
              />
            ) : (
              <span className="op-avatar-initials">{currentAvatarPreset.badgeText}</span>
            )}
            <div className="op-avatar-hover-overlay">
              <span>✏️ SỬA HỒ SƠ</span>
            </div>
            <span
              className={`op-avatar-status-dot status-${profileData.dutyStatus.toLowerCase()}`}
            />
          </div>

          {/* Symmetrical 3-Row Identity Lockup (Matches Avatar Height 1:1) */}
          <div className="op-identity-block">
            {/* Row 1: Name, Callsign, Tier, KYC & Help (?) */}
            <div className="op-identity-top-row">
              <h1 className="op-identity-name">
                {profileData.displayName}{' '}
                <span className="op-identity-callsign">({profileData.callsign})</span>
              </h1>
              <span className="op-badge-tier">{profileData.tierLabel}</span>
              <span className="op-badge-kyc">✓ ĐÃ XÁC THỰC KYC</span>
              <HelpPopover
                title="Hồ Sơ Định Danh & Ví V Trọng Tài"
                summary={`${profileData.bio} Quản lý định danh In-Game, rút thù lao Ví V về ngân hàng, đổi mật khẩu và cài đặt bàn điều hành.`}
                bullets={[
                  'Bấm vào "CHỈNH SỬA HỒ SƠ" (hoặc bấm vào Avatar) để cập nhật ảnh đại diện, khung viền hạng và thông tin cá nhân.',
                  'Chuyển đổi trạng thái Sẵn sàng / Tạm nghỉ để hệ thống tự động phân phối ca trực phù hợp.',
                  'Mọi khoản thù lao ca trực (5% quỹ giải) và thưởng SLA được quyết toán tức thì vào Ví V.',
                ]}
              />
            </div>

            {/* Row 2: Single-line crisp telemetry tags */}
            <div className="op-identity-meta-row font-mono">
              <span className="op-meta-tag">
                ID: <strong className="text-cyan">{profileData.operatorCode}</strong>
              </span>
              <span className="meta-dot">•</span>
              <span className="op-meta-tag">
                Khu vực: <strong>{profileData.serverRegion.split(' ')[0]}</strong>
              </span>
              <span className="meta-dot">•</span>
              <span className="op-meta-tag">
                Hotline: <strong className="text-slate-200">{profileData.phoneHotline}</strong>
              </span>
              <span className="meta-dot">•</span>
              <span className="op-meta-tag">
                Discord: <strong>{profileData.discordTag}</strong>
              </span>
              <span className="meta-dot">•</span>
              <span className="op-meta-tag">Tham gia: {profileData.joinedDate}</span>
            </div>

            {/* Row 3: Live Duty Status Selector Pill Bar */}
            <div className="op-duty-status-bar">
              <span className="duty-bar-label">TRẠNG THÁI CA TRỰC:</span>
              <button
                type="button"
                className={`duty-status-pill online ${profileData.dutyStatus === 'ONLINE' ? 'active' : ''}`}
                onClick={() => handleCycleDutyStatus('ONLINE')}
              >
                ● SẴN SÀNG NHẬN CA
              </button>
              <button
                type="button"
                className={`duty-status-pill away ${profileData.dutyStatus === 'AWAY' ? 'active' : ''}`}
                onClick={() => handleCycleDutyStatus('AWAY')}
              >
                ◐ TẠM NGHỈ GIỮA CA
              </button>
              <button
                type="button"
                className={`duty-status-pill dnd ${profileData.dutyStatus === 'DND' ? 'active' : ''}`}
                onClick={() => handleCycleDutyStatus('DND')}
              >
                ⊘ NGƯNG NHẬN CA
              </button>
            </div>
          </div>
        </div>

        {/* Right: Symmetrical V-Wallet Deck & 2 Clean Action Buttons */}
        <div className="op-id-right">
          <div className="op-wallet-mini-banner" onClick={() => setActiveSubView('wallet')}>
            <div className="wallet-mini-info">
              <span className="wallet-mini-kicker">💰 SỐ DƯ VÍ V KHẢ DỤNG</span>
              <div className="wallet-mini-amount font-mono">
                <strong>{availableBalanceV.toLocaleString('vi-VN')}</strong>
                <span className="v-unit">V</span>
                <span className="vnd-equiv">
                  (≈ {(availableBalanceV * 1000).toLocaleString('vi-VN')} ₫)
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn-action primary"
              onClick={(e) => {
                e.stopPropagation();
                setActiveSubView('wallet');
                setIsWithdrawModalOpen(true);
              }}
            >
              💸 RÚT TIỀN V
            </button>
          </div>

          <div className="op-id-quick-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setEditDraft(profileData);
                setIsEditProfileModalOpen(true);
              }}
            >
              ✏️ CHỈNH SỬA HỒ SƠ
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setActiveSubView('settings')}
            >
              🔒 MẬT KHẨU & CÀI ĐẶT
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. FRAMELESS TELEMETRY PILLARS (KPIs + TIER 1 PROGRESSION)          */}
      {/* =================================================================== */}
      <section className="op-telemetry-strip">
        <div className="op-telemetry-pillar">
          <span className="t-pillar-label">ĐỘ TIN CẬY (RELIABILITY)</span>
          <div className="t-pillar-val text-green font-mono">98.5%</div>
          <span className="t-pillar-sub">0 No-show • 45/45 Ca chuẩn giờ</span>
        </div>

        <div className="op-telemetry-divider" />

        <div className="op-telemetry-pillar">
          <span className="t-pillar-label">ĐÁNH GIÁ TUYỂN THỦ</span>
          <div className="t-pillar-val text-gold font-mono">4.9 / 5.0 ★</div>
          <span className="t-pillar-sub">38 Lượt đánh giá chính thức</span>
        </div>

        <div className="op-telemetry-divider" />

        <div className="op-telemetry-pillar">
          <span className="t-pillar-label">PHÁN QUYẾT TRANH CHẤP L1</span>
          <div className="t-pillar-val text-cyan font-mono">100%</div>
          <span className="t-pillar-sub">Tốc độ xử lý TB: 3.8 phút/ca</span>
        </div>

        <div className="op-telemetry-divider" />

        <div className="op-telemetry-pillar">
          <span className="t-pillar-label">SÁT HẠCH BỘ MÔN</span>
          <div className="t-pillar-val text-purple font-mono">
            {qualifications.filter((q) => q.status === 'CERTIFIED').length} / {qualifications.length} HỢP LỆ
          </div>
          <span className="t-pillar-sub">Tiến trình lên Tier 1 Gold: 98.5% / 99.0%</span>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 3. SUB-NAVIGATION BAR (3 CORE WORKSPACES)                           */}
      {/* =================================================================== */}
      <div className="ops-tabs-wrapper" style={{ marginBottom: '20px' }}>
        <nav className="ops-tabs-nav">
          <button
            type="button"
            className={`ops-tab-btn ${activeSubView === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveSubView('profile')}
          >
            <span className="tab-num">01</span>
            <span>Hồ Sơ & Năng Lực Sát Hạch</span>
            <span className="tab-badge cyan">{qualifications.length} BỘ MÔN</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeSubView === 'wallet' ? 'active' : ''}`}
            onClick={() => setActiveSubView('wallet')}
          >
            <span className="tab-num">02</span>
            <span>Ví V & Lịch Sử Giao Dịch</span>
            <span className="tab-badge gold">{availableBalanceV.toLocaleString('vi-VN')} V</span>
          </button>

          <button
            type="button"
            className={`ops-tab-btn ${activeSubView === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveSubView('settings')}
          >
            <span className="tab-num">03</span>
            <span>Bảo Mật & Cài Đặt Điều Hành</span>
            <span className="tab-badge live">{mfaEnabled ? '2FA ON' : '2FA OFF'}</span>
          </button>
        </nav>
      </div>

      {/* =================================================================== */}
      {/* SUB-VIEW 01: HỒ SƠ, NĂNG LỰC SÁT HẠCH & ĐÁNH GIÁ TUYỂN THỦ         */}
      {/* =================================================================== */}
      {activeSubView === 'profile' && (
        <div className="op-subview-enter">
          {/* Competency SLA Bars */}
          <div className="op-frameless-section">
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge cyan">📊</div>
                <div>
                  <span className="hud-kicker">COMPETENCY & SLA TELEMETRY</span>
                  <h3 className="hud-title">CHỈ SỐ NĂNG LỰC ĐIỀU HÀNH & KỶ LUẬT TRỌNG TÀI</h3>
                </div>
              </div>
              <span className="badge-tag cyan font-mono">TIER 2 SILVER • 98.5 PTS</span>
            </div>

            <div className="op-sla-bars-grid">
              {[
                { label: 'Check-in & Điểm Danh Đúng Giờ', score: '99.4%', color: '#22C55E' },
                { label: 'Độ Chính Xác Phán Quyết OCR / Ảnh KQ', score: '96.8%', color: '#00F2FE' },
                { label: 'Tốc Độ Xử Lý Tranh Chấp L1', score: '98.2%', color: '#F6C453' },
                { label: 'Tác Phong Giao Tiếp Nhóm Chat Kín', score: '99.0%', color: '#A855F7' },
              ].map((bar) => (
                <div key={bar.label} className="op-sla-bar-item">
                  <div className="sla-bar-top">
                    <span>{bar.label}</span>
                    <strong className="font-mono" style={{ color: bar.color }}>
                      {bar.score}
                    </strong>
                  </div>
                  <div className="sla-bar-track">
                    <div
                      className="sla-bar-fill"
                      style={{
                        width: bar.score,
                        background: bar.color,
                        boxShadow: `0 0 10px ${bar.color}`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2-Column Layout: Qualification Center + Personal Game UIDs & Compliance */}
          <div className="op-two-col-grid">
            {/* Left Column: Qualification Center */}
            <div className="op-frameless-section">
              <div className="section-hud-header">
                <div className="hud-title-wrap">
                  <div className="hud-icon-badge gold">🎓</div>
                  <div>
                    <span className="hud-kicker">QUALIFICATION & GAME UIDS</span>
                    <h3 className="hud-title">CHỨNG CHỈ BỘ MÔN & ĐỊNH DANH IN-GAME</h3>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditDraft(profileData);
                    setIsEditProfileModalOpen(true);
                  }}
                >
                  ✏️ CẬP NHẬT GAME UID
                </button>
              </div>

              <div className="op-Open-list">
                {qualifications.map((q) => (
                  <div key={q.id} className="op-open-row-item">
                    <div className="row-item-main">
                      <div className="row-item-title-line">
                        <strong className="row-item-title">{q.game}</strong>
                        <span
                          className={`status-pill ${q.status === 'CERTIFIED' ? 'success' : 'warning'}`}
                        >
                          {q.status === 'CERTIFIED'
                            ? '✓ ĐÃ CẤP CHỨNG CHỈ'
                            : '⏳ ĐANG THỬ VIỆC (PROBATION)'}
                        </span>
                      </div>
                      <div className="row-item-sub">{q.mode}</div>
                      <div className="row-item-uid font-mono">
                        UID Trọng Tài: <code className="text-cyan">{q.gameUid}</code>
                      </div>
                    </div>

                    <div className="row-item-actions">
                      <div className="row-item-dates font-mono">
                        <div>Cấp: {q.certifiedDate}</div>
                        <div>Hạn: {q.expiryDate}</div>
                      </div>
                      {q.status === 'PROBATION' ? (
                        <button
                          type="button"
                          className="btn-action primary"
                          onClick={() => handleCompleteProbationExam(q.id)}
                        >
                          ▶️ THI SÁT HẠCH NGAY
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() =>
                            showToast({
                              type: 'info',
                              title: `Chứng chỉ ${q.game}`,
                              message: `Mã chứng chỉ #${q.id.toUpperCase()} • UID Trọng tài: ${q.gameUid} • Hợp lệ tới ${q.expiryDate}.`,
                            })
                          }
                        >
                          📄 XEM CHỨNG CHỈ
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Editable Contact & Legal Compliance */}
            <div className="op-frameless-section">
              <div className="section-hud-header">
                <div className="hud-title-wrap">
                  <div className="hud-icon-badge cyan">🪪</div>
                  <div>
                    <span className="hud-kicker">IDENTITY & COMPLIANCE</span>
                    <h3 className="hud-title">THÔNG TIN LIÊN HỆ & PHÁP CHẾ</h3>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditDraft(profileData);
                    setIsEditProfileModalOpen(true);
                  }}
                >
                  ✏️ SỬA THÔNG TIN
                </button>
              </div>

              <div className="op-kv-list">
                <div className="op-kv-row">
                  <span className="kv-label">Họ tên & Biệt danh điều hành:</span>
                  <strong className="kv-val">
                    {profileData.displayName} ({profileData.callsign})
                  </strong>
                </div>
                <div className="op-kv-row">
                  <span className="kv-label">Số điện thoại Hotline trực giải:</span>
                  <strong className="kv-val font-mono text-cyan">{profileData.phoneHotline}</strong>
                </div>
                <div className="op-kv-row">
                  <span className="kv-label">Discord / Kênh liên lạc điều phối:</span>
                  <strong className="kv-val font-mono">{profileData.discordTag}</strong>
                </div>
                <div className="op-kv-row">
                  <span className="kv-label">Xác minh độ tuổi & CCCD (KYC):</span>
                  <strong className="kv-val text-green">✓ Hợp lệ (≥18 tuổi • Đã duyệt)</strong>
                </div>
                <div className="op-kv-row">
                  <span className="kv-label">Tài khoản nhận thù lao mặc định:</span>
                  <strong className="kv-val text-gold">
                    {bankAccounts.find((b) => b.isDefault)?.bankName} (
                    {bankAccounts.find((b) => b.isDefault)?.accountNumber})
                  </strong>
                </div>
                <div className="op-kv-row">
                  <span className="kv-label">Bảo mật phiên Trọng tài:</span>
                  <strong className="kv-val text-cyan">
                    {mfaEnabled ? '🔒 MFA 2-Factor Đang Bật' : '⚠️ Chưa bật 2FA'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Player Reviews Feed */}
          <div className="op-frameless-section" style={{ marginTop: '16px' }}>
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge gold">⭐</div>
                <div>
                  <span className="hud-kicker">PLAYER FEEDBACK & REPUTATION</span>
                  <h3 className="hud-title">ĐÁNH GIÁ TỪ TUYỂN THỦ SAU GIẢI ĐẤU</h3>
                </div>
              </div>
              <span className="badge-tag gold font-mono">
                {reviews.length} ĐÁNH GIÁ CHÍNH THỨC
              </span>
            </div>

            <div className="op-Open-list">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className={`op-open-row-item ${rev.isReported ? 'reported' : ''}`}
                >
                  <div className="row-item-main">
                    <div className="row-item-title-line">
                      <strong className="row-item-title">{rev.reviewerName}</strong>
                      <span className="text-cyan font-mono" style={{ fontSize: '12px' }}>
                        [{rev.reviewerTeam}]
                      </span>
                      <span className="text-gold" style={{ fontSize: '13px' }}>
                        {'★'.repeat(rev.rating)}
                        {'☆'.repeat(5 - rev.rating)}
                      </span>
                      {rev.isReported && (
                        <span className="status-pill warning">
                          ⏳ ĐANG THẨM ĐỊNH BÁO CÁO (ADM-022)
                        </span>
                      )}
                    </div>
                    <div className="row-item-sub">
                      Giải đấu: <strong>{rev.tournamentTitle}</strong> • Ngày: {rev.date}
                    </div>
                    <p className="rev-comment-text">“{rev.comment}”</p>
                    <div className="rev-tag-list">
                      {rev.tags.map((tag, idx) => (
                        <span key={idx} className="rev-tag-chip">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {!rev.isReported && (
                    <div className="row-item-actions">
                      <button
                        type="button"
                        className="btn-table danger"
                        onClick={() => handleOpenReportModal(rev)}
                      >
                        🚩 BÁO CÁO LẠM DỤNG
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-VIEW 02: TRUNG TÂM VÍ V, RÚT TIỀN & SỔ CÁI LỊCH SỬ GIAO DỊCH    */}
      {/* =================================================================== */}
      {activeSubView === 'wallet' && (
        <div className="op-subview-enter">
          {/* Top V-Wallet Balance Hero Deck */}
          <div className="v-wallet-hero-deck">
            <div className="v-wallet-balance-block">
              <span className="v-wallet-kicker">💰 SỐ DƯ VÍ V KHẢ DỤNG (AVAILABLE FOR WITHDRAWAL)</span>
              <div className="v-wallet-main-figure font-mono">
                <span className="v-amount">{availableBalanceV.toLocaleString('vi-VN')}</span>
                <span className="v-symbol">V</span>
                <span className="v-vnd-badge">
                  ≈ {(availableBalanceV * 1000).toLocaleString('vi-VN')} VNĐ
                </span>
              </div>
              <div className="v-wallet-sub-metrics font-mono">
                <span>
                  🔒 Đang giữ trong Escrow ca trực: <strong className="text-cyan">+{escrowBalanceV} V</strong>
                </span>
                <span className="meta-dot">•</span>
                <span>
                  🏆 Tổng thu nhập tích lũy: <strong className="text-gold">{lifetimeEarnedV.toLocaleString('vi-VN')} V</strong>
                </span>
                <span className="meta-dot">•</span>
                <span>Tỷ giá quy đổi: <strong>1 V = 1,000 ₫ (Miễn phí rút)</strong></span>
              </div>
            </div>

            <div className="v-wallet-hero-actions">
              <button
                type="button"
                className="btn-action primary"
                style={{ padding: '12px 22px', fontSize: '13px', fontWeight: 800 }}
                onClick={() => setIsWithdrawModalOpen(true)}
              >
                💸 RÚT TIỀN V VỀ NGÂN HÀNG / VÍ MOMO
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsAddBankModalOpen(true)}
              >
                🏦 + THÊM TÀI KHOẢN NHẬN TIỀN
              </button>
            </div>
          </div>

          {/* Linked Payout Accounts Strip */}
          <div className="op-frameless-section">
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge cyan">🏦</div>
                <div>
                  <span className="hud-kicker">LINKED PAYOUT DESTINATIONS</span>
                  <h3 className="hud-title">TÀI KHOẢN NGÂN HÀNG & VÍ ĐIỆN TỬ NHẬN THÙ LAO</h3>
                </div>
              </div>
              <span className="badge-tag cyan font-mono">{bankAccounts.length} TÀI KHOẢN ĐÃ LIÊN KẾT</span>
            </div>

            <div className="v-bank-cards-row">
              {bankAccounts.map((b) => (
                <div
                  key={b.id}
                  className={`v-bank-item ${b.isDefault ? 'default' : ''}`}
                  onClick={() => {
                    setBankAccounts((prev) =>
                      prev.map((acc) => ({ ...acc, isDefault: acc.id === b.id }))
                    );
                    setSelectedBankId(b.id);
                    showToast({
                      type: 'info',
                      title: 'Đã đặt tài khoản nhận tiền mặc định',
                      message: `${b.bankName} (${b.accountNumber}) sẽ được chọn mặc định khi rút tiền V.`,
                    });
                  }}
                >
                  <div className="v-bank-top">
                    <strong>{b.bankName}</strong>
                    {b.isDefault ? (
                      <span className="status-pill success">✓ MẶC ĐỊNH</span>
                    ) : (
                      <span className="text-xs text-muted">Bấm để đặt mặc định</span>
                    )}
                  </div>
                  <div className="v-bank-number font-mono">{b.accountNumber}</div>
                  <div className="v-bank-holder">{b.accountHolder}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Transaction History & Double-Entry Ledger Table */}
          <div className="op-frameless-section">
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge gold">📜</div>
                <div>
                  <span className="hud-kicker">DOUBLE-ENTRY V-WALLET LEDGER</span>
                  <h3 className="hud-title">LỊCH SỬ GIAO DỊCH (NHẬN THÙ LAO, THƯỞNG SLA & RÚT TIỀN)</h3>
                </div>
              </div>

              {/* Filter Chips */}
              <div className="filter-button-group" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`filter-btn ${txFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setTxFilter('ALL')}
                >
                  TẤT CẢ ({transactions.length})
                </button>
                <button
                  type="button"
                  className={`filter-btn ${txFilter === 'PAYOUT' ? 'active' : ''}`}
                  onClick={() => setTxFilter('PAYOUT')}
                >
                  📥 NHẬN THÙ LAO CA TRỰC
                </button>
                <button
                  type="button"
                  className={`filter-btn ${txFilter === 'BONUS' ? 'active' : ''}`}
                  onClick={() => setTxFilter('BONUS')}
                >
                  🎁 THƯỞNG SLA
                </button>
                <button
                  type="button"
                  className={`filter-btn ${txFilter === 'WITHDRAW' ? 'active' : ''}`}
                  onClick={() => setTxFilter('WITHDRAW')}
                >
                  📤 RÚT TIỀN (-V)
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th>MÃ GD</th>
                    <th>LOẠI</th>
                    <th>NỘI DUNG GIAO DỊCH & MÃ THAM CHIẾU</th>
                    <th>THỜI GIAN</th>
                    <th>SỐ BIẾN ĐỘNG</th>
                    <th>SỐ DƯ SAU GD</th>
                    <th>TRẠNG THÁI</th>
                    <th>BIÊN LAI</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => {
                    const isPositive = tx.amountV > 0;
                    return (
                      <tr key={tx.id}>
                        <td className="font-mono font-bold text-cyan">{tx.id}</td>
                        <td>
                          {tx.type === 'PAYOUT' && (
                            <span className="status-pill success">📥 THÙ LAO CA</span>
                          )}
                          {tx.type === 'BONUS' && (
                            <span className="status-pill cyan">🎁 THƯỞNG SLA</span>
                          )}
                          {tx.type === 'WITHDRAW' && (
                            <span className="status-pill warning">📤 RÚT TIỀN</span>
                          )}
                        </td>
                        <td>
                          <div>
                            <strong>{tx.title}</strong>
                          </div>
                          <div className="text-xs text-muted font-mono">
                            Tham chiếu: {tx.referenceCode}
                            {tx.bankTarget ? ` • ${tx.bankTarget}` : ''}
                          </div>
                        </td>
                        <td className="font-mono text-xs">{tx.timestamp}</td>
                        <td
                          className="font-mono font-bold"
                          style={{
                            color: isPositive ? '#22C55E' : '#F59E0B',
                            fontSize: '14px',
                          }}
                        >
                          {isPositive ? `+${tx.amountV}` : tx.amountV} V
                          <div className="text-xs text-muted">
                            ({isPositive ? '+' : ''}
                            {(tx.amountV * 1000).toLocaleString('vi-VN')} ₫)
                          </div>
                        </td>
                        <td className="font-mono font-bold">
                          {tx.balanceAfterV.toLocaleString('vi-VN')} V
                        </td>
                        <td>
                          <span className="status-pill success">✓ HOÀN TẤT</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-table"
                            onClick={() => setSelectedReceiptTx(tx)}
                          >
                            📄 BIÊN LAI
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-VIEW 03: BẢO MẬT TÀI KHOẢN, ĐỔI MẬT KHẨU & CÀI ĐẶT ĐIỀU HÀNH   */}
      {/* =================================================================== */}
      {activeSubView === 'settings' && (
        <div className="op-subview-enter op-two-col-grid">
          {/* Left Column: Change Password & 2FA Security */}
          <div className="op-frameless-section">
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge cyan">🔒</div>
                <div>
                  <span className="hud-kicker">ACCOUNT SECURITY & CREDENTIALS</span>
                  <h3 className="hud-title">ĐỔI MẬT KHẨU & BẢO MẬT 2 LỚP (2FA)</h3>
                </div>
              </div>
              <span className="status-pill success">● BẢO MẬT CAO</span>
            </div>

            <div className="op-settings-form">
              <div className="form-group">
                <label>MẬT KHẨU HIỆN TẠI:</label>
                <input
                  type="password"
                  className="ops-input"
                  placeholder="Nhập mật khẩu đang sử dụng..."
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>MẬT KHẨU MỚI (TỐI THIỂU 8 KÝ TỰ):</label>
                  {newPassword.length > 0 && (
                    <span
                      className="font-mono text-xs"
                      style={{
                        color:
                          passwordStrength >= 100
                            ? '#22C55E'
                            : passwordStrength >= 70
                              ? '#F6C453'
                              : '#EF4444',
                      }}
                    >
                      Độ mạnh: {passwordStrength}%
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  className="ops-input"
                  placeholder="Nhập mật khẩu mới..."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                {newPassword.length > 0 && (
                  <div className="sla-bar-track" style={{ marginTop: '6px' }}>
                    <div
                      className="sla-bar-fill"
                      style={{
                        width: `${passwordStrength}%`,
                        background:
                          passwordStrength >= 100
                            ? '#22C55E'
                            : passwordStrength >= 70
                              ? '#F6C453'
                              : '#EF4444',
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>XÁC NHẬN MẬT KHẨU MỚI:</label>
                <input
                  type="password"
                  className="ops-input"
                  placeholder="Nhập lại mật khẩu mới..."
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn-action primary"
                  disabled={isUpdatingPassword}
                  onClick={handleUpdatePassword}
                >
                  {isUpdatingPassword ? 'ĐANG CẬP NHẬT...' : '🔑 CẬP NHẬT MẬT KHẨU MỚI'}
                </button>
              </div>
            </div>

            <div className="op-settings-divider" />

            {/* Security Toggles */}
            <div className="op-toggle-list">
              <div className="op-toggle-item">
                <div>
                  <strong>Xác thực 2 lớp (2FA / Authenticator OTP)</strong>
                  <p>Yêu cầu mã OTP khi rút tiền V hoặc ban hành phán quyết tranh chấp L1.</p>
                </div>
                <button
                  type="button"
                  className={`cyber-toggle-btn ${mfaEnabled ? 'on' : 'off'}`}
                  onClick={() => {
                    setMfaEnabled(!mfaEnabled);
                    showToast({
                      type: !mfaEnabled ? 'success' : 'warning',
                      title: !mfaEnabled ? 'Đã bật xác thực 2 lớp (2FA)' : 'Đã tắt xác thực 2 lớp',
                      message: !mfaEnabled
                        ? 'Tài khoản Trọng tài của bạn được bảo vệ 2 lớp.'
                        : 'Khuyến nghị bật 2FA để bảo vệ số dư Ví V.',
                    });
                  }}
                >
                  {mfaEnabled ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
                </button>
              </div>

              <div className="op-toggle-item">
                <div>
                  <strong>Tự động rút thù lao Ví V cuối mỗi tuần</strong>
                  <p>Tự động chuyển số dư Ví V trên 500 V về tài khoản ngân hàng mặc định vào Chủ Nhật 23:00.</p>
                </div>
                <button
                  type="button"
                  className={`cyber-toggle-btn ${autoPayoutWithdraw ? 'on' : 'off'}`}
                  onClick={() => {
                    setAutoPayoutWithdraw(!autoPayoutWithdraw);
                    showToast(
                      !autoPayoutWithdraw
                        ? 'Đã bật chế độ tự động rút thù lao Ví V hàng tuần.'
                        : 'Đã tắt chế độ tự động rút thù lao.'
                    );
                  }}
                >
                  {autoPayoutWithdraw ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Operator Console Preferences */}
          <div className="op-frameless-section">
            <div className="section-hud-header">
              <div className="hud-title-wrap">
                <div className="hud-icon-badge gold">⚙️</div>
                <div>
                  <span className="hud-kicker">OPERATOR CONSOLE PREFERENCES</span>
                  <h3 className="hud-title">CÀI ĐẶT BÀN ĐIỀU HÀNH & NHÓM CHAT KÍN</h3>
                </div>
              </div>
              <span className="badge-tag gold font-mono">TVP OS v2.5</span>
            </div>

            <div className="op-toggle-list">
              <div className="op-toggle-item">
                <div>
                  <strong>🔔 Âm thanh còi báo động khi có Khiếu nại L1 mới</strong>
                  <p>Phát âm báo khẩn cấp khi đội trưởng 2 đội gửi ảnh kết quả lệch nhau.</p>
                </div>
                <button
                  type="button"
                  className={`cyber-toggle-btn ${consolePrefs.disputeSirenSound ? 'on' : 'off'}`}
                  onClick={() =>
                    setConsolePrefs((p) => ({ ...p, disputeSirenSound: !p.disputeSirenSound }))
                  }
                >
                  {consolePrefs.disputeSirenSound ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
                </button>
              </div>

              <div className="op-toggle-item">
                <div>
                  <strong>⏱️ Tự động nhắc gọi điểm danh No-Show (T-20m, T-10m, T-5m)</strong>
                  <p>Hiển thị cảnh báo đếm ngược cho các đội chưa đủ 5/5 thành viên check-in.</p>
                </div>
                <button
                  type="button"
                  className={`cyber-toggle-btn ${consolePrefs.noShowAutoReminder ? 'on' : 'off'}`}
                  onClick={() =>
                    setConsolePrefs((p) => ({ ...p, noShowAutoReminder: !p.noShowAutoReminder }))
                  }
                >
                  {consolePrefs.noShowAutoReminder ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
                </button>
              </div>

              <div className="op-toggle-item">
                <div>
                  <strong>💬 Tự động gửi nội quy vào Nhóm Chat Kín (11 người / 53 người)</strong>
                  <p>Tự động ghim lời chào và quy định chụp ảnh màn hình kết quả ngay khi mở phòng đấu.</p>
                </div>
                <button
                  type="button"
                  className={`cyber-toggle-btn ${consolePrefs.autoWelcomeChatMsg ? 'on' : 'off'}`}
                  onClick={() =>
                    setConsolePrefs((p) => ({ ...p, autoWelcomeChatMsg: !p.autoWelcomeChatMsg }))
                  }
                >
                  {consolePrefs.autoWelcomeChatMsg ? '● ĐANG BẬT' : '○ ĐANG TẮT'}
                </button>
              </div>
            </div>

            <div className="form-group" style={{ marginTop: '16px' }}>
              <label>MẪU TIN NHẮN TỰ ĐỘNG KHI MỞ NHÓM CHAT KÍN TRẬN ĐẤU:</label>
              <textarea
                className="ops-textarea"
                rows={3}
                value={consolePrefs.welcomeTemplate}
                onChange={(e) =>
                  setConsolePrefs((p) => ({ ...p, welcomeTemplate: e.target.value }))
                }
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
              <button
                type="button"
                className="btn-action primary"
                onClick={() =>
                  showToast({
                    type: 'success',
                    title: 'Đã lưu cấu hình Bàn điều hành',
                    message: 'Các thiết lập âm báo và mẫu tin nhắn Nhóm Chat Kín đã được áp dụng.',
                  })
                }
              >
                💾 LƯU CÀI ĐẶT ĐIỀU HÀNH
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: CHỈNH SỬA HỒ SƠ, ĐỔI AVATAR & GAME UID TRỌNG TÀI           */}
      {/* =================================================================== */}
      {isMounted &&
        isEditProfileModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsEditProfileModalOpen(false);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              style={{ maxWidth: '680px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>✏️ CHỈNH SỬA HỒ SƠ, ẢNH ĐẠI DIỆN & ĐỊNH DANH GAME UID</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setIsEditProfileModalOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ padding: '18px', maxHeight: '76vh', overflowY: 'auto' }}>
                {/* Integrated Avatar & Frame Editor Section inside Edit Profile */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '16px',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    marginBottom: '16px',
                    background: 'rgba(9, 15, 28, 0.72)',
                    borderLeft: `3px solid ${currentAvatarPreset.ringColor}`,
                    borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div
                      className={`op-avatar-emblem frame-${avatarFrameStyle.toLowerCase()}`}
                      style={{
                        width: '64px',
                        height: '64px',
                        background: customAvatarDataUrl ? '#090D16' : currentAvatarPreset.gradient,
                        boxShadow: currentAvatarPreset.glow,
                        borderColor: currentAvatarPreset.ringColor,
                      }}
                    >
                      {customAvatarDataUrl ? (
                        <img
                          src={customAvatarDataUrl}
                          alt={editDraft.displayName}
                          className="op-avatar-img"
                        />
                      ) : (
                        <span className="op-avatar-initials" style={{ fontSize: '18px' }}>
                          {currentAvatarPreset.badgeText}
                        </span>
                      )}
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#00F2FE', fontFamily: 'var(--font-mono)' }}>
                        ẢNH ĐẠI DIỆN & HUY HIỆU TRỌNG TÀI
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {AVATAR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`filter-btn ${selectedPresetId === preset.id && !customAvatarDataUrl ? 'active' : ''}`}
                            style={{ padding: '3px 9px', fontSize: '10.5px' }}
                            onClick={() => {
                              setCustomAvatarDataUrl(null);
                              setSelectedPresetId(preset.id);
                            }}
                          >
                            {preset.badgeText} • {preset.label.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {customAvatarDataUrl && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setCustomAvatarDataUrl(null)}
                        >
                          ↺ PRESET
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-action primary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        📷 TẢI ẢNH TỪ MÁY
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[
                        { id: 'SILVER_LASER', label: 'Viền Silver' },
                        { id: 'GOLD_CROWN', label: 'Viền Gold' },
                        { id: 'NEON_PULSE', label: 'Viền Neon' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`filter-btn ${avatarFrameStyle === f.id ? 'active' : ''}`}
                          style={{ padding: '2px 7px', fontSize: '10px' }}
                          onClick={() => setAvatarFrameStyle(f.id as any)}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '12px',
                    marginBottom: '12px',
                  }}
                >
                  <div className="form-group">
                    <label>HỌ TÊN HIỂN THỊ:</label>
                    <input
                      type="text"
                      className="ops-input"
                      value={editDraft.displayName}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, displayName: e.target.value }))
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>BIỆT DANH TRỌNG TÀI (CALLSIGN):</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.callsign}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, callsign: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '12px',
                    marginBottom: '12px',
                  }}
                >
                  <div className="form-group">
                    <label>SỐ ĐIỆN THOẠI HOTLINE TRỰC GIẢI:</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.phoneHotline}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, phoneHotline: e.target.value }))
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>DISCORD / TELEGRAM ĐIỀU PHỐI:</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.discordTag}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, discordTag: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label>KHU VỰC MÁY CHỦ ƯU TIÊN:</label>
                  <select
                    className="ops-select"
                    value={editDraft.serverRegion}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, serverRegion: e.target.value }))
                    }
                  >
                    <option value="VN-HCM (Cụm Máy Chủ Miền Nam)">
                      VN-HCM (Cụm Máy Chủ Miền Nam)
                    </option>
                    <option value="VN-HN (Cụm Máy Chủ Miền Bắc)">
                      VN-HN (Cụm Máy Chủ Miền Bắc)
                    </option>
                    <option value="SEA-SG (Cụm Quốc Tế Singapore)">
                      SEA-SG (Cụm Quốc Tế Singapore)
                    </option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label>GIỚI THIỆU / CHUYÊN MÔN ĐIỀU HÀNH:</label>
                  <textarea
                    className="ops-textarea"
                    rows={2}
                    value={editDraft.bio}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, bio: e.target.value }))
                    }
                  />
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '10px',
                  }}
                >
                  <div className="form-group">
                    <label>UID LIÊN QUÂN MOBILE:</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.lqUid}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, lqUid: e.target.value }))
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>UID BATTLE ROYALE (FF):</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.ffUid}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, ffUid: e.target.value }))
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>UID TỐC CHIẾN (WR):</label>
                    <input
                      type="text"
                      className="ops-input font-mono"
                      value={editDraft.wrUid}
                      onChange={(e) =>
                        setEditDraft((prev) => ({ ...prev, wrUid: e.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsEditProfileModalOpen(false)}
                >
                  HỦY
                </button>
                <button
                  type="button"
                  className="btn-action primary"
                  onClick={handleSaveProfile}
                >
                  💾 LƯU HỒ SƠ CÁ NHÂN
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 3: RÚT TIỀN V VỀ NGÂN HÀNG / VÍ ĐIỆN TỬ (WITHDRAWAL MODAL)     */}
      {/* =================================================================== */}
      {isMounted &&
        isWithdrawModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsWithdrawModalOpen(false);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              style={{ maxWidth: '520px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>💸 RÚT TIỀN V VỀ TÀI KHOẢN NGÂN HÀNG / VÍ ĐIỆN TỬ</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setIsWithdrawModalOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ padding: '18px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingBottom: '12px',
                    marginBottom: '14px',
                    borderBottom: '1px solid rgba(148,163,184,0.16)',
                  }}
                >
                  <span style={{ fontSize: '12px', color: '#94A3B8' }}>
                    Số dư Ví V khả dụng:
                  </span>
                  <strong className="font-mono text-gold" style={{ fontSize: '16px' }}>
                    {availableBalanceV.toLocaleString('vi-VN')} V (≈{' '}
                    {(availableBalanceV * 1000).toLocaleString('vi-VN')} ₫)
                  </strong>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label>CHỌN TÀI KHOẢN THỤ HƯỞNG:</label>
                  <select
                    className="ops-select font-mono"
                    value={selectedBankId}
                    onChange={(e) => setSelectedBankId(e.target.value)}
                  >
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} • {b.accountNumber} ({b.accountHolder})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}
                  >
                    <label style={{ margin: 0 }}>SỐ LƯỢNG V MUỐN RÚT (TỐI THIỂU 100 V):</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {[
                        { label: '200 V', val: 200 },
                        { label: '500 V', val: 500 },
                        { label: 'TẤT CẢ', val: availableBalanceV },
                      ].map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          className="btn-table"
                          onClick={() => setWithdrawAmountV(String(q.val))}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min={100}
                    max={availableBalanceV}
                    className="ops-input font-mono"
                    value={withdrawAmountV}
                    onChange={(e) => setWithdrawAmountV(e.target.value)}
                  />
                </div>

                {/* Settlement Summary */}
                <div className="op-kv-list" style={{ marginBottom: '14px' }}>
                  <div className="op-kv-row">
                    <span className="kv-label">Số tiền quy đổi (1 V = 1,000 ₫):</span>
                    <strong className="kv-val font-mono text-cyan">
                      {(Math.max(0, Number(withdrawAmountV) || 0) * 1000).toLocaleString('vi-VN')} ₫
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Phí chuyển khoản Trọng tài:</span>
                    <strong className="kv-val text-green">0 ₫ (Miễn phí 100%)</strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Số tiền thực nhận về tài khoản:</span>
                    <strong className="kv-val font-mono text-gold" style={{ fontSize: '15px' }}>
                      {(Math.max(0, Number(withdrawAmountV) || 0) * 1000).toLocaleString('vi-VN')} VNĐ
                    </strong>
                  </div>
                </div>

                <div className="form-group">
                  <label>MÃ PIN BẢO MẬT / MẬT KHẨU XÁC NHẬN RÚT TIỀN:</label>
                  <input
                    type="password"
                    className="ops-input font-mono"
                    placeholder="Nhập mã PIN hoặc mật khẩu (tối thiểu 4 ký tự)..."
                    value={withdrawPin}
                    onChange={(e) => setWithdrawPin(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsWithdrawModalOpen(false)}
                >
                  HỦY
                </button>
                <button
                  type="button"
                  className="btn-action primary"
                  disabled={isProcessingWithdraw}
                  onClick={handleConfirmWithdraw}
                >
                  {isProcessingWithdraw
                    ? 'ĐANG XỬ LÝ LỆNH CHI...'
                    : `💸 XÁC NHẬN RÚT ${Number(withdrawAmountV || 0).toLocaleString('vi-VN')} V`}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 4: THÊM TÀI KHOẢN NGÂN HÀNG / VÍ NHẬN TIỀN                    */}
      {/* =================================================================== */}
      {isMounted &&
        isAddBankModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAddBankModalOpen(false);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              style={{ maxWidth: '480px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>🏦 LIÊN KẾT TÀI KHOẢN NHẬN THÙ LAO MỚI</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setIsAddBankModalOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ padding: '18px' }}>
                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label>NGÂN HÀNG / VÍ ĐIỆN TỬ:</label>
                  <select
                    className="ops-select"
                    value={newBankName}
                    onChange={(e) => setNewBankName(e.target.value)}
                  >
                    <option value="Techcombank (TCB)">Techcombank (TCB)</option>
                    <option value="Vietcombank (VCB)">Vietcombank (VCB)</option>
                    <option value="MB Bank (MBB)">MB Bank (MBB)</option>
                    <option value="ACB (Á Châu)">ACB (Á Châu)</option>
                    <option value="Ví Điện Tử MoMo">Ví Điện Tử MoMo</option>
                    <option value="Ví ZaloPay">Ví ZaloPay</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '12px' }}>
                  <label>SỐ TÀI KHOẢN / SỐ ĐIỆN THOẠI VÍ:</label>
                  <input
                    type="text"
                    className="ops-input font-mono"
                    placeholder="VD: 19038829104812"
                    value={newBankNumber}
                    onChange={(e) => setNewBankNumber(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>TÊN CHỦ TÀI KHOẢN (KHỚP HỒ SƠ KYC):</label>
                  <input
                    type="text"
                    className="ops-input font-mono"
                    value={newBankHolder}
                    onChange={(e) => setNewBankHolder(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsAddBankModalOpen(false)}
                >
                  HỦY
                </button>
                <button
                  type="button"
                  className="btn-action primary"
                  onClick={handleAddBankAccount}
                >
                  ✓ LIÊN KẾT TÀI KHOẢN
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 5: CHI TIẾT BIÊN LAI GIAO DỊCH SỔ CÁI KÉP                     */}
      {/* =================================================================== */}
      {isMounted &&
        selectedReceiptTx &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedReceiptTx(null);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              style={{ maxWidth: '480px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3>📄 BIÊN LAI SỔ CÁI KÉP #{selectedReceiptTx.id}</h3>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedReceiptTx(null)}
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ padding: '18px' }}>
                <div className="op-kv-list">
                  <div className="op-kv-row">
                    <span className="kv-label">Mã giao dịch Sổ cái:</span>
                    <strong className="kv-val font-mono text-cyan">
                      {selectedReceiptTx.id}
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Nội dung:</span>
                    <strong className="kv-val">{selectedReceiptTx.title}</strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Mã tham chiếu ca trực / lệnh:</span>
                    <strong className="kv-val font-mono">
                      {selectedReceiptTx.referenceCode}
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Thời gian ghi nhận:</span>
                    <strong className="kv-val font-mono">
                      {selectedReceiptTx.timestamp}
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Số lượng biến động:</span>
                    <strong
                      className="kv-val font-mono"
                      style={{
                        color: selectedReceiptTx.amountV > 0 ? '#22C55E' : '#F6C453',
                      }}
                    >
                      {selectedReceiptTx.amountV > 0
                        ? `+${selectedReceiptTx.amountV}`
                        : selectedReceiptTx.amountV}{' '}
                      V ({(selectedReceiptTx.amountV * 1000).toLocaleString('vi-VN')} ₫)
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Số dư sau giao dịch:</span>
                    <strong className="kv-val font-mono">
                      {selectedReceiptTx.balanceAfterV.toLocaleString('vi-VN')} V
                    </strong>
                  </div>
                  <div className="op-kv-row">
                    <span className="kv-label">Chữ ký kiểm toán (Audit Hash):</span>
                    <strong className="kv-val font-mono text-green">
                      SHA256 • VERIFIED_LEDGER_v2.5
                    </strong>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-action primary"
                  onClick={() => setSelectedReceiptTx(null)}
                >
                  ĐÓNG BIÊN LAI
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* =================================================================== */}
      {/* MODAL 6: BÁO CÁO ĐÁNH GIÁ LẠM DỤNG                                  */}
      {/* =================================================================== */}
      {isMounted &&
        selectedReviewForReport &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ops-modal-backdrop modal-backdrop-animate"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedReviewForReport(null);
            }}
          >
            <div
              className="ops-modal-box drawer-animate-in"
              style={{ maxWidth: '500px' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div className="hud-title-wrap">
                  <div
                    className="hud-icon-badge"
                    style={{
                      background: 'rgba(239, 68, 68, 0.12)',
                      borderColor: 'rgba(239, 68, 68, 0.4)',
                      color: '#ef4444',
                    }}
                  >
                    ⚠️
                  </div>
                  <div>
                    <span className="hud-kicker" style={{ color: '#ef4444' }}>
                      ABUSE REPORT • MAKER-CHECKER
                    </span>
                    <h3 className="hud-title" style={{ color: '#ef4444' }}>
                      BÁO CÁO ĐÁNH GIÁ LẠM DỤNG
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedReviewForReport(null)}
                >
                  ✕
                </button>
              </div>

              <div style={{ padding: '16px' }}>
                <div
                  style={{
                    padding: '10px',
                    background: 'rgba(15, 23, 42, 0.65)',
                    borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
                    marginBottom: '14px',
                  }}
                >
                  <div style={{ fontSize: '11px', color: '#94A3B8' }}>
                    Nội dung bị báo cáo:
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#CBD5E1',
                      fontStyle: 'italic',
                      marginTop: '2px',
                    }}
                  >
                    “{selectedReviewForReport.comment}”
                  </div>
                  <div style={{ fontSize: '10px', color: '#64748B', marginTop: '4px' }}>
                    Từ: {selectedReviewForReport.reviewerName} • Giải:{' '}
                    {selectedReviewForReport.tournamentTitle}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label>LÝ DO BÁO CÁO (CHỌN 1):</label>
                  <select
                    className="ops-select"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                  >
                    <option value="RETALIATION_REVIEW">
                      Đánh giá mang tính trả thù phán quyết đúng luật
                    </option>
                    <option value="DEFAMATION_FALSEHOOD">
                      Vu khống sai sự thật, làm sai lệch kết quả trận
                    </option>
                    <option value="TOXIC_HARASSMENT">
                      Ngôn từ xúc phạm, đe dọa hoặc quấy rối cá nhân
                    </option>
                    <option value="MATCH_FIXING_ALLEGATION">
                      Tố cáo gian lận vô căn cứ không có bằng chứng
                    </option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label>GIẢI TRÌNH & BẰNG CHỨNG ĐỐI CHIẾU:</label>
                  <textarea
                    className="ops-textarea"
                    value={reportEvidence}
                    onChange={(e) => setReportEvidence(e.target.value)}
                    placeholder="Dẫn chiếu Match Code, ảnh chụp phòng chờ, hoặc thời điểm đội tuyển vi phạm luật check-in..."
                    rows={3}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setSelectedReviewForReport(null)}
                  >
                    HỦY
                  </button>
                  <button
                    type="button"
                    className="btn-action primary"
                    style={{
                      background: '#EF4444',
                      borderColor: '#EF4444',
                      color: '#FFFFFF',
                    }}
                    disabled={isSubmittingReport}
                    onClick={handleConfirmReport}
                  >
                    {isSubmittingReport
                      ? 'ĐANG GỬI BÁO CÁO...'
                      : 'GỬI BÁO CÁO LÊN ADMIN'}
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
