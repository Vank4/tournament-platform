'use client';

import type { AdminTab } from '../components/layout/AdminShell';

export type InspectorCategory =
  | 'DEPOSIT_SLA_24H'
  | 'INSTANCE_APPROVAL'
  | 'MAKER_CHECKER_BAN'
  | 'DISPUTE_L2'
  | 'PAYOUT_BATCH'
  | 'OPERATOR_APPLICATION'
  | 'TOURNAMENT_LIVE'
  | 'LEDGER_ENTRY';

export interface InspectorItemPayload {
  /** Mã hiển thị gọn (ví dụ: INST-LQ-101, DEP-9F2A1C) */
  id: string;
  /** UUID gốc từ PostgreSQL dùng để Deep-Link & đối chiếu chính xác */
  rawId?: string;
  category: InspectorCategory;
  priorityLabel: string;
  priorityTone: 'danger' | 'warning' | 'info' | 'success';
  title: string;
  subtitle: string;
  slaRemaining: string;
  operatorName: string;
  amountOrStake: string;
  targetTab: AdminTab;
  targetSubTab?: string;
  /** Nhãn đích điều hướng rõ ràng (ví dụ: 'Mở Tài Chính • Duyệt Nạp V (SLA 24h) →') */
  deepLinkLabel: string;
  /** Ghi chú quy trình an toàn nhắc Admin lý do cần sang trang chuyên trách */
  workflowNotice?: string;
  sourceMode?: 'LIVE' | 'MOCK';
  details: {
    label: string;
    value: string;
    mono?: boolean;
    highlight?: 'cyan' | 'gold' | 'green' | 'red';
  }[];
  checklist: string[];
}

interface AdminHudState {
  tvBroadcastMode: boolean;
  inspectorItem: InspectorItemPayload | null;
}

let state: AdminHudState = {
  tvBroadcastMode: false,
  inspectorItem: null,
};

const subscribers = new Set<(next: AdminHudState) => void>();

function notify() {
  const snapshot: AdminHudState = { ...state };
  subscribers.forEach((cb) => cb(snapshot));
}

export function getAdminHudState(): AdminHudState {
  return state;
}

export function subscribeAdminHudState(cb: (next: AdminHudState) => void): () => void {
  subscribers.add(cb);
  cb(state);
  return () => {
    subscribers.delete(cb);
  };
}

export function setTvBroadcastMode(enabled: boolean): void {
  state = { ...state, tvBroadcastMode: enabled };
  notify();
}

export function toggleTvBroadcastMode(): void {
  state = { ...state, tvBroadcastMode: !state.tvBroadcastMode };
  notify();
}

export function openQuickInspector(item: InspectorItemPayload): void {
  state = { ...state, inspectorItem: item };
  notify();
}

export function closeQuickInspector(): void {
  state = { ...state, inspectorItem: null };
  notify();
}

export const QUICK_INSPECTOR_PRESETS: Record<string, InspectorItemPayload> = {
  'DEP-20261205-01': {
    id: 'DEP-20261205-01',
    rawId: 'DEP-20261205-01',
    category: 'DEPOSIT_SLA_24H',
    priorityLabel: 'ƯU TIÊN CẤP 1 • NẠP V SLA 24H',
    priorityTone: 'danger',
    title: 'Đơn Nạp 500 V (500,000 VNĐ) — Chờ Đối Soát Sao Kê',
    subtitle: 'Người chơi chuyển khoản nội dung TVP91824 — Bắt buộc đối chiếu sao kê ngân hàng thủ công',
    slaRemaining: 'Còn 2h 18m trong khung SLA 24h',
    operatorName: 'Kế toán / Super Admin (Cấp quyền FINANCE)',
    amountOrStake: '500 V (500,000 VNĐ • Tỷ lệ chuẩn 1 V = 1,000 VNĐ)',
    targetTab: 'finance',
    targetSubTab: 'deposits',
    deepLinkLabel: 'Mở Tài Chính • Duyệt Nạp V (SLA 24h) →',
    workflowNotice:
      'Mọi lệnh cộng tiền Nạp V chỉ được thực hiện tại phân hệ Tài Chính sau khi Admin đối chiếu khớp mã sao kê ngân hàng & kích hoạt cổng chống cộng trùng (Anti-Double-Credit).',
    sourceMode: 'MOCK',
    details: [
      { label: 'Mã Đơn Nạp', value: 'DEP-20261205-01', mono: true, highlight: 'cyan' },
      { label: 'Mã Tham Chiếu CK', value: 'TVP91824 (MB Bank)', mono: true, highlight: 'gold' },
      { label: 'Giá Trị Quy Đổi', value: '500,000 VNĐ → 500 V', mono: true, highlight: 'green' },
      { label: 'Trạng Thái Đối Soát', value: 'CHỜ KIỂM TRA SAO KÊ THỦ CÔNG', mono: true, highlight: 'red' },
    ],
    checklist: [
      'Đối chiếu đúng số tiền thực nhận và nội dung chuyển khoản trên sao kê ngân hàng.',
      'Kiểm tra mã tham chiếu chưa từng được cộng ví trước đó (Idempotency / Anti-Double-Credit).',
      'Xác nhận cộng ví hoặc từ chối kèm lý do bắt buộc tại tab Duyệt Nạp V.',
    ],
  },
  'INST-LQ-101': {
    id: 'INST-LQ-101',
    rawId: 'INST-LQ-101',
    category: 'INSTANCE_APPROVAL',
    priorityLabel: 'ƯU TIÊN CẤP 2 • PHÊ DUYỆT GIẢI ĐẤU',
    priorityTone: 'danger',
    title: 'Giải đấu #INST-LQ-101 — Liên Quân Mobile Solo/Team Cup',
    subtitle: '16/16 Đội tuyển đã hoàn tất ký quỹ Escrow và sẵn sàng khóa nhánh T-3h',
    slaRemaining: 'T-4h 15m trước mốc Khóa Roster tự động',
    operatorName: 'Tuấn Minh (Trọng tài Lv.4 • Uy tín 99.4%)',
    amountOrStake: '4,000 V (Đã khóa 100% trong Escrow Vault)',
    targetTab: 'instances',
    targetSubTab: 'approvals',
    deepLinkLabel: 'Mở Giải Đấu • Phê Duyệt & Lịch Trình →',
    workflowNotice:
      'Phê duyệt giải đấu chính thức phải thực hiện tại phân hệ Giải Đấu để kiểm tra đủ danh sách đội, gán Trọng tài trực ca và ghi nhận Audit Log kèm MFA.',
    sourceMode: 'MOCK',
    details: [
      { label: 'Mã Phiên Giải Đấu', value: '#INST-LQ-101 (BO3 Single Elimination)', mono: true, highlight: 'cyan' },
      { label: 'Quân Số Đội Tuyển', value: '16 / 16 Đội (80 Tuyển thủ chính thức + 16 Dự bị)', mono: true },
      { label: 'Trạng Thái Ký Quỹ', value: '4,000 V — Đã đối soát Sổ cái kép Δ = 0.00 V', mono: true, highlight: 'green' },
      { label: 'Cơ Cấu Giải Thưởng', value: 'Top 1: 2,000 V • Top 2: 1,000 V • Top 3: 500 V • Quỹ mùa: 300 V', mono: true, highlight: 'gold' },
      { label: 'Trọng Tài Ca Trực', value: 'Tuấn Minh (Chính) + Hoàng Nam (Giám sát)', mono: false },
    ],
    checklist: [
      '16/16 Đội trưởng đã xác nhận danh sách In-Game ID hợp lệ.',
      'Toàn bộ 16 giao dịch thu phí tham gia đã khóa an toàn trong tài khoản Tạm giữ (Escrow).',
      'Không phát hiện tài khoản trùng IP hoặc nằm trong danh sách hạn chế chống gian lận.',
    ],
  },
  'USR-7821': {
    id: 'USR-7821',
    rawId: 'USR-7821',
    category: 'MAKER_CHECKER_BAN',
    priorityLabel: 'ƯU TIÊN CẤP 1 • DUYỆT KÉP MAKER-CHECKER',
    priorityTone: 'warning',
    title: 'Đề xuất Khóa Vĩnh Viễn: Tuyển thủ #USR-7821 (DragonSlayer)',
    subtitle: 'Phát hiện can thiệp bộ nhớ (Map Hack / Memory Hook) tại trận #M-LQ-098',
    slaRemaining: 'Chờ chữ ký số thứ 2 của Super Admin',
    operatorName: 'Mod_Minh (Người khởi tạo lệnh • Maker)',
    amountOrStake: 'Tịch thu tư cách thi đấu & đóng băng 250 V',
    targetTab: 'moderation',
    targetSubTab: 'sanctions',
    deepLinkLabel: 'Mở Kiểm Duyệt • Duyệt Kép Khóa TK →',
    workflowNotice:
      'Khóa tài khoản vĩnh viễn bắt buộc Checker xem toàn bộ ảnh chụp / video replay gốc và ký xác nhận 2 cấp (Maker-Checker) tại phân hệ Kiểm Duyệt.',
    sourceMode: 'MOCK',
    details: [
      { label: 'Đối Tượng Vi Phạm', value: '#USR-7821 • IGN: DragonSlayer (Đội: Shadow Wolves)', mono: true, highlight: 'red' },
      { label: 'Trận Đấu Phát Sinh', value: '#M-LQ-098 (Vòng Tứ Kết 02 • Hiệp 2 phút 11:42)', mono: true },
      { label: 'Mã Băm Bằng Chứng', value: 'sha256:e9b72a901c4f8812d049c7b3a1109f41', mono: true, highlight: 'cyan' },
      { label: 'Độ Tin Cậy AI/OCR', value: '99.2% — Bất thường tầm nhìn fog-of-war 14 lần liên tiếp', mono: true, highlight: 'gold' },
      { label: 'Người Khởi Tạo (Maker)', value: 'Mod_Minh • Đã ký lúc 20:14:09 UTC+7', mono: false },
    ],
    checklist: [
      'Đã đính kèm 3 ảnh chụp màn hình + 1 video replay 60fps từ phòng đấu.',
      'Biên bản đối chiếu log telemetry khớp hoàn toàn với khiếu nại của đội đối thủ.',
      'Đủ điều kiện thực thi quy tắc Maker-Checker (2 cấp phê duyệt độc lập).',
    ],
  },
  'M-LQ-101-R16-04': {
    id: 'M-LQ-101-R16-04',
    rawId: 'M-LQ-101-R16-04',
    category: 'DISPUTE_L2',
    priorityLabel: 'ƯU TIÊN CẤP 2 • TRANH CHẤP LEO THANG L2',
    priorityTone: 'info',
    title: 'Khiếu nại kết quả Trận #M-LQ-101-R16-04 (Flash Titans vs Phoenix)',
    subtitle: 'Bất đồng biên bản tỷ số 2-1 do sự cố rớt mạng máy chủ phòng đấu phút 14',
    slaRemaining: 'Còn 12 phút trong cam kết SLA Phân xử L2',
    operatorName: 'Trọng tài L1: Lê Khoa → Chuyển cấp Admin L2',
    amountOrStake: 'Vé vào Vòng Tứ Kết (QF-02) + 800 V Quỹ nhánh',
    targetTab: 'moderation',
    targetSubTab: 'disputes',
    deepLinkLabel: 'Mở Kiểm Duyệt • Tranh Chấp L2 →',
    workflowNotice:
      'Phán quyết L2 cần xem ảnh chụp kết quả hai bên và lựa chọn phương án xử lý (Giữ kết quả L1 / Đảo tỷ số / Đấu lại) trực tiếp tại trang Kiểm Duyệt.',
    sourceMode: 'MOCK',
    details: [
      { label: 'Cặp Đấu Tranh Chấp', value: 'Flash Titans (Đội A) vs Phoenix Esports (Đội B)', mono: false, highlight: 'cyan' },
      { label: 'Đề Xuất Của Trọng Tài L1', value: 'Công nhận 2-1 cho Flash Titans (Chênh lệch +11,400 Vàng trước sự cố)', mono: false, highlight: 'gold' },
      { label: 'Khiếu Nại Từ Đội B', value: 'Yêu cầu đấu lại Ván 3 (Remake) do lỗi sập lobby chung', mono: false },
      { label: 'Dữ Liệu Telemetry Phòng', value: 'Ping nhảy vọt 420ms ở 3/10 người chơi lúc 19:52:10', mono: true, highlight: 'green' },
    ],
    checklist: [
      'Theo Điều 14.2 Luật Giải Đấu: Trận đấu đã qua phút 12 và chênh lệch vàng > 10,000 Vàng.',
      'Đội A đã phá hủy 2 đường lính siêu cấp trước thời điểm phát sinh gián đoạn.',
      'Cần mở đầy đủ hồ sơ tranh chấp tại phân hệ Kiểm Duyệt để chọn phán quyết chính thức.',
    ],
  },
  'PAY-20261013': {
    id: 'PAY-20261013',
    rawId: 'PAY-20261013',
    category: 'PAYOUT_BATCH',
    priorityLabel: 'ƯU TIÊN CẤP 3 • ĐỐI SOÁT SỔ CÁI & GIẢI NGÂN',
    priorityTone: 'success',
    title: 'Lô Giải Ngân #PAY-20261013 — Liên Quân Cup #100',
    subtitle: 'Tự động chia thưởng Top 1/2/3 và thù lao Trọng tài từ tài khoản Escrow',
    slaRemaining: 'Sẵn sàng hạch toán tức thì (T+0)',
    operatorName: 'Hệ thống Double-Entry Ledger Engine v2.5',
    amountOrStake: '740 V (Tổng Nợ = 740 V / Tổng Có = 740 V • Δ = 0.00 V)',
    targetTab: 'finance',
    targetSubTab: 'payouts',
    deepLinkLabel: 'Mở Tài Chính • Chi Trả & Đối Soát →',
    workflowNotice:
      'Xác nhận giải ngân Escrow phải thực hiện tại phân hệ Tài Chính kèm Idempotency Key và kiểm tra cân đối Nợ/Có Δ = 0.00 V.',
    sourceMode: 'MOCK',
    details: [
      { label: 'Bút Toán Nợ (Debit)', value: 'TK_ESCROW_VAULT_100: -740.00 V', mono: true, highlight: 'gold' },
      { label: 'Bút Toán Có #1 (Top 1)', value: 'WALLET_SAIGON_FLASH: +400.00 V', mono: true, highlight: 'green' },
      { label: 'Bút Toán Có #2 (Top 2)', value: 'WALLET_V_GAMING: +200.00 V', mono: true, highlight: 'green' },
      { label: 'Bút Toán Có #3 (Top 3 & TT)', value: 'WALLET_DRAGON (100 V) + OP_MINH (40 V)', mono: true, highlight: 'cyan' },
      { label: 'Kiểm Toán Bất Biến Δ', value: 'Δ = 0.0000 V (Khớp tuyệt đối 100%)', mono: true, highlight: 'green' },
    ],
    checklist: [
      'Đã qua thời gian 15 phút kháng nghị sau trận Chung Kết mà không có tranh chấp.',
      'Tổng phát sinh Nợ và Có cân bằng tuyệt đối theo chuẩn Sổ cái kép.',
      'Chữ ký Idempotency Key hợp lệ, chống chi trả trùng lặp 100%.',
    ],
  },
  'OPAPP-20261205-01': {
    id: 'OPAPP-20261205-01',
    rawId: 'OPAPP-20261205-01',
    category: 'OPERATOR_APPLICATION',
    priorityLabel: 'ƯU TIÊN CẤP 4 • DUYỆT ĐƠN TRỌNG TÀI',
    priorityTone: 'info',
    title: 'Hồ Sơ Đăng Ký Trọng Tài — Nguyễn Quốc Bảo (BaoRef_VN)',
    subtitle: 'Ứng tuyển điều hành giải Liên Quân Mobile & Tốc Chiến • Đã nộp bài kiểm tra luật',
    slaRemaining: 'SLA thẩm định hồ sơ trong 24h',
    operatorName: 'Phòng Điều Hành Trọng Tài (OPERATOR_ASSIGNMENT)',
    amountOrStake: 'Hạng khởi đầu: Tập sự (PROBATION • Tối đa 2 giải/ngày)',
    targetTab: 'operators',
    targetSubTab: 'applications',
    deepLinkLabel: 'Mở Trọng Tài • Duyệt Đơn Đăng Ký →',
    workflowNotice:
      'Thẩm định hồ sơ Trọng tài yêu cầu rà soát lý lịch vi phạm, điểm kiểm tra luật thi đấu và cấp phép chuyên môn tại phân hệ Trọng Tài.',
    sourceMode: 'MOCK',
    details: [
      { label: 'Mã Hồ Sơ', value: 'OPAPP-20261205-01', mono: true, highlight: 'cyan' },
      { label: 'Tài Khoản Ứng Viên', value: 'BaoRef_VN (Tài khoản xác thực > 180 ngày)', mono: false },
      { label: 'Tựa Game Đăng Ký', value: 'Liên Quân Mobile (AOV), Tốc Chiến (WR)', mono: false, highlight: 'gold' },
      { label: 'Lịch Sử Kỷ Luật', value: 'Sạch (0 cảnh cáo, 0 án phạt)', mono: true, highlight: 'green' },
    ],
    checklist: [
      'Tài khoản đã xác minh danh tính & không nằm trong diện hạn chế thi đấu.',
      'Cần mở trang Trọng Tài để bắt đầu thẩm định (Start Review) và ra quyết định chính thức.',
    ],
  },
};
