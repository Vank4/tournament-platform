export type MikaLlmProvider =
  | 'LOCAL_BUILTIN'
  | 'GEMINI'
  | 'OPENAI'
  | 'ANTHROPIC'
  | 'OPENAI_COMPATIBLE';

export type MikaHonorific = 'AUTO' | 'Sếp' | 'Anh' | 'Chị';

export type MikaPermissionTier =
  | 'READ_ONLY'
  | 'DRAFT_ASSIST'
  | 'APPROVAL_GATED_EXECUTE';

export type MikaAnimationKey =
  | 'idle_blink'
  | 'run_right'
  | 'run_left'
  | 'wave_greet'
  | 'jump'
  | 'bow_shy'
  | 'sit_idle'
  | 'sit_think'
  | 'sit_happy'
  | 'look_up'
  | 'look_around';

export interface MikaActionStep {
  id: string;
  label: string;
  checked: boolean;
}

export interface MikaActionProposal {
  proposalId: string;
  actionType: 'NAVIGATE_TAB' | 'CREATE_BROADCAST' | 'APPROVE_DEPOSIT' | 'REJECT_DEPOSIT' | 'RECONCILE_LEDGER';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  steps?: MikaActionStep[];
  requiresConfirmation: boolean;
}

export type MikaReportCadence = 'PROACTIVE' | 'BALANCED' | 'QUIET';

export interface MikaPreferences {
  enabled: boolean;
  provider: MikaLlmProvider;
  model: string;
  baseUrl: string;
  honorific: MikaHonorific;
  permissionTier: MikaPermissionTier;
  careRemindersEnabled: boolean;
  lateNightReminderEnabled: boolean;
  patrolEnabled: boolean;
  perchingEnabled: boolean;
  cursorGazeEnabled: boolean;
  reportCadence: MikaReportCadence;
  voiceTtsEnabled: boolean;
  dangerHoverGuardEnabled: boolean;
  dndMode: boolean;
  hasApiKey: boolean;
  maskedApiKey: string;
}

export interface MikaPendingTaskItem {
  id: string;
  priority: 'URGENT' | 'TODAY' | 'NORMAL';
  category: 'FINANCE_MANUAL' | 'OPERATOR' | 'MODERATION' | 'TOURNAMENT' | 'COMPLIANCE';
  title: string;
  detail: string;
  deadlineLabel: string;
  tab: string;
  selector?: string;
  isFinancialManualOnly?: boolean;
}

export interface MikaEligibleApprovalItem {
  id: string;
  type: 'OPERATOR_APPLICATION' | 'TOURNAMENT_INSTANCE' | 'COMPLIANCE_POLICY';
  title: string;
  verificationSummary: string;
  tab: string;
  selector?: string;
}

export interface MikaScheduleSlot {
  id: string;
  time: string;
  title: string;
  note: string;
  kind: 'OPS' | 'SLA' | 'CARE';
  tab?: string;
}

export interface MikaExecutiveBriefing {
  generatedAt: string;
  dateLabel: string;
  financialBoundaryNote: string;
  dailyMetrics: {
    ledgerDeltaV: string;
    auditEvents24h: number;
    processedDepositsToday: number;
    pendingDepositsCount: number;
    blockedDuplicateFtCount: number;
    eligibleNonFinancialCount: number;
    activeTournamentsCount: number;
    slaCompliancePct: number;
  };
  eligibleNonFinancial: MikaEligibleApprovalItem[];
  pendingTasks: MikaPendingTaskItem[];
  todaySchedule: MikaScheduleSlot[];
  shiftReportMarkdown: string;
}

export const MIKA_SLASH_COMMANDS: Array<{ cmd: string; desc: string; example: string }> = [
  { cmd: '/baocao', desc: 'Mở Báo cáo kết quả & thông số hôm nay', example: '/baocao' },
  { cmd: '/lich', desc: 'Xem lịch trình & đầu việc chưa làm hôm nay', example: '/lich' },
  { cmd: '/duyet', desc: 'Liệt kê mục đạt yêu cầu sẵn sàng duyệt (trừ Nạp/Rút)', example: '/duyet' },
  { cmd: '/napv', desc: 'Đi tới hàng đợi Duyệt Nạp V (SLA 24h)', example: '/napv' },
  { cmd: '/kiemtoan', desc: 'Mở Nhật ký Kiểm toán & xuất CSV/JSON', example: '/kiemtoan' },
  { cmd: '/thongbao', desc: 'Lập checklist xin phép phát sóng Broadcast', example: '/thongbao Bảo trì lúc 23:30' },
  { cmd: '/ngoi', desc: 'Chuyển tư thế Mika Ngồi nghỉ / Đứng', example: '/ngoi' },
  { cmd: '/leo', desc: 'Cho Mika nhảy leo lên một ô thẻ', example: '/leo' },
  { cmd: '/dnd', desc: 'Bật/tắt Chế độ Tập trung (Im lặng)', example: '/dnd' },
];

export interface MikaPointTarget {
  selector: string;
  label: string;
  tab?: string;
}

export type MikaLiveEvent =
  | { type: 'CELEBRATE'; message: string }
  | { type: 'WARN_ALERT'; message: string }
  | { type: 'POINT_TO'; target: MikaPointTarget; message?: string };

const STORAGE_KEY = 'tvp_mika_secretary_prefs_v1';
const CARE_SEEN_KEY = 'tvp_mika_care_seen_v1';
const RUNTIME_STATE_KEY = 'tvp_mika_runtime_state_v2';
const EVENT_NAME = 'tvp:mika-prefs-updated';
const LIVE_EVENT_NAME = 'tvp:mika-live-event';
const NAV_EVENT_NAME = 'tvp:mika-navigate-tab';

let currentActiveTab = 'overview';

export function setMikaActiveTab(tab: string): void {
  currentActiveTab = tab || 'overview';
  recordAdminTabVisit(currentActiveTab);
}

export function getMikaActiveTab(): string {
  return currentActiveTab;
}

export function requestMikaNavigateTab(tab: string): void {
  if (typeof window === 'undefined') return;
  const ev = new CustomEvent<{ tab: string; handled: boolean }>(NAV_EVENT_NAME, {
    detail: { tab, handled: false },
  });
  window.dispatchEvent(ev);
  if (!ev.detail.handled) {
    // Fallback if currently on a standalone route such as /rules
    const targetUrl = tab === 'overview' ? '/' : `/?tab=${encodeURIComponent(tab)}`;
    window.location.assign(targetUrl);
  }
}

export function subscribeMikaNavigateTab(handler: (tab: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (raw: Event) => {
    const custom = raw as CustomEvent<{ tab: string; handled: boolean }>;
    if (custom.detail?.tab) {
      custom.detail.handled = true;
      handler(custom.detail.tab);
    }
  };
  window.addEventListener(NAV_EVENT_NAME, listener);
  return () => window.removeEventListener(NAV_EVENT_NAME, listener);
}

export interface MikaRuntimeSnapshot {
  x?: number;
  y?: number;
  facing?: 1 | -1;
  isMinimized?: boolean;
  isChatOpen?: boolean;
  messages?: Array<Record<string, unknown>>;
}

export function loadMikaRuntimeSnapshot(): MikaRuntimeSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(RUNTIME_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MikaRuntimeSnapshot;
  } catch {
    return null;
  }
}

export function saveMikaRuntimeSnapshot(patch: MikaRuntimeSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = loadMikaRuntimeSnapshot() ?? {};
    window.sessionStorage.setItem(RUNTIME_STATE_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch {
    // ignore quota errors
  }
}

export const DEFAULT_MIKA_PREFS: MikaPreferences = {
  enabled: true,
  provider: 'LOCAL_BUILTIN',
  model: 'mika-ops-rules-v1',
  baseUrl: '',
  honorific: 'AUTO',
  permissionTier: 'APPROVAL_GATED_EXECUTE',
  careRemindersEnabled: true,
  lateNightReminderEnabled: true,
  patrolEnabled: true,
  perchingEnabled: true,
  cursorGazeEnabled: true,
  reportCadence: 'BALANCED',
  voiceTtsEnabled: false,
  dangerHoverGuardEnabled: true,
  dndMode: false,
  hasApiKey: false,
  maskedApiKey: '',
};

const HABIT_KEY = 'tvp_mika_admin_habits_v1';
const DONE_TASKS_KEY = 'tvp_mika_done_tasks_v1';

interface AdminHabitMemory {
  tabVisits: Record<string, number>;
  lastVisitDate: string;
}

export function recordAdminTabVisit(tab: string): void {
  if (typeof window === 'undefined' || !tab) return;
  try {
    const raw = window.localStorage.getItem(HABIT_KEY);
    const parsed: AdminHabitMemory = raw
      ? (JSON.parse(raw) as AdminHabitMemory)
      : { tabVisits: {}, lastVisitDate: '' };
    parsed.tabVisits[tab] = (parsed.tabVisits[tab] ?? 0) + 1;
    parsed.lastVisitDate = new Date().toISOString().slice(0, 10);
    window.localStorage.setItem(HABIT_KEY, JSON.stringify(parsed));
  } catch {
    // ignore
  }
}

export function getAdminFavoriteTab(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(HABIT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminHabitMemory;
    const entries = Object.entries(parsed.tabVisits || {}).filter(([k]) => k !== 'overview' && k !== 'settings');
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0]?.[0] ?? null;
  } catch {
    return null;
  }
}

export function getTodayDoneTaskIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DONE_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    const today = new Date().toISOString().slice(0, 10);
    return parsed.date === today && Array.isArray(parsed.ids) ? parsed.ids : [];
  } catch {
    return [];
  }
}

export function toggleTodayDoneTaskId(taskId: string): string[] {
  if (typeof window === 'undefined') return [];
  const today = new Date().toISOString().slice(0, 10);
  const current = getTodayDoneTaskIds();
  const next = current.includes(taskId)
    ? current.filter((id) => id !== taskId)
    : [...current, taskId];
  try {
    window.localStorage.setItem(DONE_TASKS_KEY, JSON.stringify({ date: today, ids: next }));
  } catch {
    // ignore
  }
  return next;
}

export function buildDefaultExecutiveBriefing(): MikaExecutiveBriefing {
  const now = new Date();
  const dateLabel = now.toLocaleDateString('vi-VN');
  const eligibleNonFinancial: MikaEligibleApprovalItem[] = [
    {
      id: 'ELIG-OP-001',
      type: 'OPERATOR_APPLICATION',
      title: 'Hồ sơ Trọng tài Nguyễn Minh Quân (@Quan_Tactician)',
      verificationSummary: 'Đạt 4/4 chuẩn: 25 tuổi (đủ 18+), Fair-Play 97%, 0 nợ/án phạt, khớp tên CCCD & Vietcombank.',
      tab: 'operators',
      selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
    },
    {
      id: 'ELIG-INST-101',
      type: 'TOURNAMENT_INSTANCE',
      title: 'Giải Liên Quân Cộng Đồng Cup #101 (16/16 Đội READY)',
      verificationSummary: 'Đủ 16 đội xác nhận roster, đã gán Trọng tài trực OP-VN-089 (SLA 98.5%).',
      tab: 'instances',
      selector: '.instance-card-item',
    },
    {
      id: 'ELIG-PUB-WR',
      type: 'COMPLIANCE_POLICY',
      title: 'Hồ sơ tuân thủ NPH VNG / Riot Games (LMHT: Tốc Chiến)',
      verificationSummary: 'Đã đủ điều khoản giải cộng đồng & trần thưởng hợp lệ để Sếp xác nhận.',
      tab: 'compliance',
      selector: '.sub-tab-bar .sub-tab-btn:nth-child(4)',
    },
  ];

  const pendingTasks: MikaPendingTaskItem[] = [
    {
      id: 'TASK-DEP-8801',
      priority: 'URGENT',
      category: 'FINANCE_MANUAL',
      title: 'Đối soát thủ công 3 đơn Nạp V (SLA 24h)',
      detail: 'Đơn DEP-2026-8801 còn < 3 giờ SLA; đơn DEP-2026-8803 bị chặn trùng mã FT. Sếp tự đối chiếu sao kê thật trước khi duyệt.',
      deadlineLabel: 'Còn < 3 giờ',
      tab: 'finance',
      selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
      isFinancialManualOnly: true,
    },
    {
      id: 'TASK-WD-AUDIT',
      priority: 'TODAY',
      category: 'FINANCE_MANUAL',
      title: 'Kiểm tra hàng đợi Rút Ví V (Anti-Tamper)',
      detail: '2 lệnh rút đang chờ Sếp tự đối soát Sổ cái kép — Mika không đề xuất duyệt tự động mục Nạp/Rút ví.',
      deadlineLabel: 'Trong ngày',
      tab: 'finance',
      selector: '.sub-tab-bar .sub-tab-btn:nth-child(3)',
      isFinancialManualOnly: true,
    },
    {
      id: 'TASK-OP-APP',
      priority: 'TODAY',
      category: 'OPERATOR',
      title: 'Duyệt hồ sơ Người Phụ Trách đạt chuẩn (OP1)',
      detail: 'Ứng viên đã qua 4 cổng tự động kèm thẻ định danh & TK nhận thù lao, sẵn sàng cấp khung OP1.',
      deadlineLabel: 'Hôm nay',
      tab: 'operators',
      selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
    },
    {
      id: 'TASK-MOD-L2',
      priority: 'NORMAL',
      category: 'MODERATION',
      title: 'Phúc thẩm tranh chấp L2 & Khiếu nại 24h',
      detail: 'Kiểm tra biên bản sơ thẩm của Trọng tài L1 và duyệt Maker-Checker.',
      deadlineLabel: 'Trong 24h',
      tab: 'moderation',
      selector: '.case-card-item',
    },
  ];

  const todaySchedule: MikaScheduleSlot[] = [
    { id: 'SCH-1', time: '08:30', title: 'Rà soát đầu ca & Đơn Nạp V qua đêm', note: 'Kiểm tra hạn SLA 24h và kiểm chứng Δ = 0.00 V', kind: 'SLA', tab: 'finance' },
    { id: 'SCH-2', time: '11:30', title: 'Nghỉ trưa & dùng bữa', note: 'Mika nhắc nghỉ mắt 15 phút giữ sức khỏe', kind: 'CARE' },
    { id: 'SCH-3', time: '15:00', title: 'Duyệt hồ sơ Trọng tài & Giải đấu đạt chuẩn', note: 'Phê duyệt các mục phi tài chính đã vượt điều kiện', kind: 'OPS', tab: 'operators' },
    { id: 'SCH-4', time: '17:00', title: 'Khóa danh sách Roster (Mốc T-3h)', note: 'Kiểm tra đủ đội & trọng tài cho các giải buổi tối', kind: 'OPS', tab: 'instances' },
    { id: 'SCH-5', time: '20:00', title: 'Cao điểm thi đấu & Trực tranh chấp L2', note: 'Theo dõi báo cáo trọng tài & khiếu nại trực tiếp', kind: 'OPS', tab: 'moderation' },
    { id: 'SCH-6', time: '22:30', title: 'Tổng kết ca trực & Xuất báo cáo', note: 'Xuất nhật ký kiểm toán & nghỉ ngơi sớm', kind: 'CARE', tab: 'compliance' },
  ];

  const shiftReportMarkdown = [
    `## 📋 BÁO CÁO CA ĐIỀU HÀNH TVP — ${dateLabel}`,
    `- **Toàn vẹn Sổ Cái Kép:** Δ = 0.00 V (100% cân bằng)`,
    `- **Đơn Nạp V (SLA 24h):** Đã xử lý 1 • Chờ Sếp tự đối soát: 3 (1 gấp <3h) • Chặn trùng FT: 1`,
    `- **Hạng mục phi tài chính đạt chuẩn sẵn sàng duyệt:** ${eligibleNonFinancial.length} mục (Hồ sơ Trọng tài, Giải đấu đủ đội, Hồ sơ NPH)`,
    `- **Nhật ký kiểm toán 24h (audit_log):** 7 bản ghi gần nhất`,
    `- **Ranh giới an toàn:** Toàn bộ Nạp/Rút Ví V được loại trừ khỏi đề xuất duyệt nhanh — chỉ Admin tự đối soát sao kê quyết định.`,
  ].join('\n');

  return {
    generatedAt: now.toISOString(),
    dateLabel,
    financialBoundaryNote:
      'Ranh giới an toàn: Mika chỉ liệt kê "Đạt yêu cầu" cho mục phi tài chính — mọi lệnh Nạp/Rút Ví V luôn do Sếp tự kiểm sao kê và quyết định.',
    dailyMetrics: {
      ledgerDeltaV: '0.00 V',
      auditEvents24h: 7,
      processedDepositsToday: 1,
      pendingDepositsCount: 3,
      blockedDuplicateFtCount: 1,
      eligibleNonFinancialCount: eligibleNonFinancial.length,
      activeTournamentsCount: 4,
      slaCompliancePct: 98.4,
    },
    eligibleNonFinancial,
    pendingTasks,
    todaySchedule,
    shiftReportMarkdown,
  };
}

export function emitMikaEvent(ev: MikaLiveEvent): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LIVE_EVENT_NAME, { detail: ev }));
}

export function subscribeMikaEvents(cb: (ev: MikaLiveEvent) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (raw: Event) => {
    const custom = raw as CustomEvent<MikaLiveEvent>;
    if (custom.detail) cb(custom.detail);
  };
  window.addEventListener(LIVE_EVENT_NAME, handler);
  return () => window.removeEventListener(LIVE_EVENT_NAME, handler);
}

export function getMikaPreferences(): MikaPreferences {
  if (typeof window === 'undefined') return DEFAULT_MIKA_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MIKA_PREFS;
    const parsed = JSON.parse(raw) as Partial<MikaPreferences>;
    return { ...DEFAULT_MIKA_PREFS, ...parsed };
  } catch {
    return DEFAULT_MIKA_PREFS;
  }
}

export function updateMikaPreferences(patch: Partial<MikaPreferences>): MikaPreferences {
  const next = { ...getMikaPreferences(), ...patch };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
    } catch {
      // ignore storage quota issues
    }
  }
  return next;
}

export function subscribeMikaPreferences(cb: (prefs: MikaPreferences) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<MikaPreferences>;
    cb(custom.detail ?? getMikaPreferences());
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

export function resolveMikaTerm(honorific: MikaHonorific, mode: 'executive' | 'care'): string {
  if (honorific === 'Sếp') return 'Sếp';
  if (honorific === 'Anh') return 'Anh';
  if (honorific === 'Chị') return 'Chị';
  return mode === 'executive' ? 'Sếp' : 'Anh/Chị';
}

export type MikaBubbleStyle = 'speech' | 'thought' | 'alert' | 'cheer' | 'whisper';

export interface MikaBubbleAction {
  icon: string;
  tooltip: string;
  label: string;
  replyText: string;
  reactionMood: MikaAnimationKey;
  reactionStyle?: MikaBubbleStyle;
  reactionText: string;
  tone?: 'accent' | 'emerald' | 'gold' | 'sky' | 'muted';
}

export interface CircadianCareNotice {
  slotKey: string;
  mood: MikaAnimationKey;
  bubbleStyle?: MikaBubbleStyle;
  text: string;
  quickReplies: MikaBubbleAction[];
}

function getTodayKey(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function hasSeenCareSlotToday(slotKey: string, now = new Date()): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CARE_SEEN_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return map[slotKey] === getTodayKey(now);
  } catch {
    return false;
  }
}

export function markCareSlotSeenToday(slotKey: string, now = new Date()): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CARE_SEEN_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[slotKey] = getTodayKey(now);
    window.localStorage.setItem(CARE_SEEN_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function buildCircadianCareNotice(
  now: Date,
  prefs: MikaPreferences,
  force = false,
): CircadianCareNotice | null {
  if (!prefs.careRemindersEnabled && !prefs.lateNightReminderEnabled) return null;

  const h = now.getHours();
  const m = now.getMinutes();
  const timeNum = h + m / 60;
  const careTerm = resolveMikaTerm(prefs.honorific, 'care');
  const execTerm = resolveMikaTerm(prefs.honorific, 'executive');

  let candidate: CircadianCareNotice | null = null;

  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  if (prefs.lateNightReminderEnabled && (timeNum >= 22 || timeNum < 5)) {
    const hourLabel = h === 0 ? '12 giờ khuya' : h < 5 ? `${h} giờ sáng` : `${h - 12} giờ đêm`;
    candidate = {
      slotKey: 'late_night',
      mood: 'bow_shy',
      bubbleStyle: 'thought',
      text: `Giờ này ${hourLabel} rồi (${hhmm}), sao ${careTerm} vẫn chưa đi ngủ thế...?`,
      quickReplies: [
        {
          icon: '😴',
          tooltip: 'Chút nữa nghỉ — xong việc này đi ngủ',
          label: '😴 Chút nữa nghỉ',
          replyText: 'Xong việc này mình đi ngủ',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Dạ ${careTerm} hứa rồi nha! Xong việc nhớ tắt máy nghỉ sớm giữ sức khỏe nhé ✨`,
          tone: 'emerald',
        },
        {
          icon: '⚡',
          tooltip: 'Còn ca gấp — Mika thức cùng hỗ trợ',
          label: '⚡ Còn ca gấp',
          replyText: 'Còn việc gấp cần xử lý',
          reactionMood: 'jump',
          reactionStyle: 'speech',
          reactionText: `Rõ thưa ${execTerm}! Em ở ngay đây thức canh cùng ${execTerm}, cần gì cứ gọi em nha!`,
          tone: 'gold',
        },
        {
          icon: '📋',
          tooltip: 'Xem nhanh danh sách Việc & Lịch còn lại',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 5 && timeNum < 9.5) {
    candidate = {
      slotKey: 'morning_breakfast',
      mood: 'wave_greet',
      bubbleStyle: 'speech',
      text: `Chào buổi sáng ${careTerm}! ☀️ Ăn sáng hay làm ly cà phê chưa? Nay ${careTerm} muốn làm công việc nào trước nào?`,
      quickReplies: [
        {
          icon: '☕',
          tooltip: 'Ăn sáng rồi — sẵn sàng vào ca!',
          label: '☕ Ăn sáng rồi',
          replyText: 'Mình ăn sáng rồi Mika',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Tuyệt quá! Chúc ${execTerm} một ngày điều hành thật suôn sẻ nhé ✨`,
          tone: 'emerald',
        },
        {
          icon: '📋',
          tooltip: 'Mở danh sách Việc & Lịch hôm nay',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
        {
          icon: '⏰',
          tooltip: 'Nhắc lại sau 30 phút',
          label: '⏰ Nhắc sau 30p',
          replyText: '__SNOOZE_30M__',
          reactionMood: 'bow_shy',
          reactionStyle: 'whisper',
          reactionText: `Dạ em để ${careTerm} tập trung, 30 phút nữa em ghé hỏi thăm tiếp nha.`,
          tone: 'muted',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 9.5 && timeNum < 11.25) {
    candidate = {
      slotKey: 'mid_morning',
      mood: 'wave_greet',
      bubbleStyle: 'speech',
      text: `Giữa sáng rồi nè ${careTerm} (${hhmm}), nay ${careTerm} muốn xử lý công việc nào trước nào?`,
      quickReplies: [
        {
          icon: '📋',
          tooltip: 'Mở danh sách Việc & Lịch hôm nay',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
        {
          icon: '📊',
          tooltip: 'Xem Báo cáo thông số ca trực',
          label: '📊 Báo cáo ca',
          replyText: '__OPEN_REPORT_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'gold',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 11.25 && timeNum < 13.5) {
    candidate = {
      slotKey: 'noon_lunch',
      mood: 'wave_greet',
      bubbleStyle: 'thought',
      text: `Tới giờ trưa rồi đó ${careTerm} (${hhmm}), bụng có réo chưa? Nhớ ăn cơm nghỉ mắt xíu rồi làm tiếp nha...`,
      quickReplies: [
        {
          icon: '🍱',
          tooltip: 'Ăn trưa rồi — khỏe re!',
          label: '🍱 Ăn trưa rồi',
          replyText: 'Ăn trưa rồi nhé',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Tốt quá ạ! Chiều nay cần dẫn đường duyệt việc cứ bấm gọi em nhé ✨`,
          tone: 'emerald',
        },
        {
          icon: '⏰',
          tooltip: 'Đang bận, lát nữa ăn — nhắc lại sau 30p',
          label: '⏰ Lát nữa ăn',
          replyText: '__SNOOZE_30M__',
          reactionMood: 'sit_think',
          reactionStyle: 'whisper',
          reactionText: `Dạ ${careTerm} đừng để quá trễ nha, sức khỏe là số 1 ạ...`,
          tone: 'muted',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 13.5 && timeNum < 17.75) {
    candidate = {
      slotKey: 'afternoon_check',
      mood: 'look_up',
      bubbleStyle: 'speech',
      text: `Chiều rồi nè ${careTerm} (${hhmm}), làm nãy giờ nhớ uống ngụm nước nha! Nay ${careTerm} muốn làm công việc nào tiếp theo?`,
      quickReplies: [
        {
          icon: '📋',
          tooltip: 'Mở danh sách Việc & Lịch hôm nay',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'jump',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
        {
          icon: '📊',
          tooltip: 'Xem Báo cáo thông số ca trực',
          label: '📊 Báo cáo ca',
          replyText: '__OPEN_REPORT_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'gold',
        },
        {
          icon: '💧',
          tooltip: 'Ok cảm ơn Mika, để uống nước liền!',
          label: '💧 Cảm ơn Mika',
          replyText: 'Cảm ơn Mika',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Hihi không có gì ạ! ${careTerm} cần gì cứ gọi em nhé ✨`,
          tone: 'emerald',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 17.75 && timeNum < 20.5) {
    candidate = {
      slotKey: 'evening_dinner',
      mood: 'wave_greet',
      bubbleStyle: 'thought',
      text: `Tối rồi ${careTerm} (${hhmm}) đã kịp ăn tối chưa đấy? Đừng mải trực giải đấu mà bỏ bữa nha...`,
      quickReplies: [
        {
          icon: '🍽️',
          tooltip: 'Ăn tối rồi — vào ca tối thôi!',
          label: '🍽️ Ăn tối rồi',
          replyText: 'Mình ăn tối rồi',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Nạp đủ năng lượng rồi! ${execTerm} muốn xử lý ca nào trước cứ gọi em nha ✨`,
          tone: 'emerald',
        },
        {
          icon: '📋',
          tooltip: 'Mở danh sách Việc & Lịch ca tối',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
      ],
    };
  } else if (prefs.careRemindersEnabled && timeNum >= 20.5 && timeNum < 22) {
    candidate = {
      slotKey: 'evening_late',
      mood: 'sit_think',
      bubbleStyle: 'thought',
      text: `Đã ${hhmm} tối rồi đó ${careTerm}, ca tối nay còn nhiều việc không? Để em phụ mở danh sách việc còn lại nha...`,
      quickReplies: [
        {
          icon: '📋',
          tooltip: 'Mở danh sách Việc & Lịch ca tối',
          label: '📋 Việc & Lịch',
          replyText: '__OPEN_TASKS_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'sky',
        },
        {
          icon: '📊',
          tooltip: 'Xem Báo cáo tổng kết ca tối',
          label: '📊 Báo cáo ca',
          replyText: '__OPEN_REPORT_TAB__',
          reactionMood: 'wave_greet',
          reactionStyle: 'speech',
          reactionText: '',
          tone: 'gold',
        },
        {
          icon: '⏰',
          tooltip: 'Nhắc lại sau 30 phút',
          label: '⏰ Nhắc sau 30p',
          replyText: '__SNOOZE_30M__',
          reactionMood: 'bow_shy',
          reactionStyle: 'whisper',
          reactionText: `Dạ em để ${careTerm} tập trung, 30 phút nữa em ghé hỏi thăm tiếp nha...`,
          tone: 'muted',
        },
      ],
    };
  }

  if (!candidate) return null;
  if (!force && hasSeenCareSlotToday(candidate.slotKey, now)) return null;
  return candidate;
}

export interface MikaSpontaneousLine extends CircadianCareNotice {
  id: string;
  bubbleStyle: MikaBubbleStyle;
}

export function buildMikaSpontaneousDialogue(params: {
  now: Date;
  prefs: MikaPreferences;
  activeTab: string;
  briefing: MikaExecutiveBriefing;
  doneTaskIds: string[];
  sessionMinutes: number;
  recentIds: string[];
}): MikaSpontaneousLine {
  const { now, prefs, activeTab, briefing, doneTaskIds, sessionMinutes, recentIds } = params;
  const h = now.getHours();
  const m = now.getMinutes();
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const hourLabel =
    h === 0 ? '12 giờ khuya' : h < 5 ? `${h} giờ sáng` : h >= 22 ? `${h - 12} giờ đêm` : `${h} giờ`;
  const careTerm = resolveMikaTerm(prefs.honorific, 'care');
  const execTerm = resolveMikaTerm(prefs.honorific, 'executive');

  const unfinished = briefing.pendingTasks.filter((t) => !doneTaskIds.includes(t.id));
  const unfinishedCount = unfinished.length;
  const eligibleCount = briefing.eligibleNonFinancial.length;
  const pendingDeposits = briefing.dailyMetrics.pendingDepositsCount;

  const actTasks: MikaBubbleAction = {
    icon: '📋',
    tooltip: `Mở danh sách Việc & Lịch (${unfinishedCount} chưa xong)`,
    label: 'Việc & Lịch',
    replyText: '__OPEN_TASKS_TAB__',
    reactionMood: 'wave_greet',
    reactionStyle: 'speech',
    reactionText: '',
    tone: 'sky',
  };
  const actEligible: MikaBubbleAction = {
    icon: '✅',
    tooltip: `Đi tới ${eligibleCount} mục đạt chuẩn sẵn duyệt (trừ Nạp/Rút)`,
    label: 'Mục đạt chuẩn',
    replyText: '__GOTO_ELIGIBLE__',
    reactionMood: 'jump',
    reactionStyle: 'cheer',
    reactionText: '',
    tone: 'emerald',
  };
  const actDeposits: MikaBubbleAction = {
    icon: '💳',
    tooltip: `Mở tab Duyệt Nạp V SLA 24h (${pendingDeposits} đơn chờ tự đối soát)`,
    label: 'Duyệt Nạp V',
    replyText: '__GOTO_DEPOSITS__',
    reactionMood: 'wave_greet',
    reactionStyle: 'speech',
    reactionText: '',
    tone: 'gold',
  };
  const actReport: MikaBubbleAction = {
    icon: '📊',
    tooltip: 'Xem Báo cáo thông số & kết quả ca hôm nay',
    label: 'Báo cáo ca',
    replyText: '__OPEN_REPORT_TAB__',
    reactionMood: 'wave_greet',
    reactionStyle: 'speech',
    reactionText: '',
    tone: 'gold',
  };
  const actChat: MikaBubbleAction = {
    icon: '💬',
    tooltip: 'Mở khung trò chuyện với Mika',
    label: 'Trò chuyện',
    replyText: '__OPEN_CHAT_TAB__',
    reactionMood: 'wave_greet',
    reactionStyle: 'speech',
    reactionText: '',
    tone: 'accent',
  };
  const actSnooze: MikaBubbleAction = {
    icon: '⏰',
    tooltip: 'Nhắc lại sau 30 phút',
    label: 'Nhắc sau 30p',
    replyText: '__SNOOZE_30M__',
    reactionMood: 'bow_shy',
    reactionStyle: 'whisper',
    reactionText: `Dạ em để ${careTerm} tập trung, 30 phút nữa em ghé hỏi thăm tiếp nha...`,
    tone: 'muted',
  };
  const actSleep: MikaBubbleAction = {
    icon: '😴',
    tooltip: 'Chút nữa nghỉ — xong việc này đi ngủ',
    label: 'Chút nữa nghỉ',
    replyText: 'Xong việc này mình đi ngủ',
    reactionMood: 'sit_happy',
    reactionStyle: 'cheer',
    reactionText: `Dạ ${careTerm} hứa rồi nha! Xong việc nhớ đi ngủ sớm giữ sức khỏe nhé ✨`,
    tone: 'emerald',
  };

  const pool: MikaSpontaneousLine[] = [];

  // 1. Natural Work Coordination & Conversational Openers
  if (unfinishedCount > 0) {
    pool.push(
      {
        id: 'ask_which_first',
        slotKey: 'spontaneous',
        mood: 'wave_greet',
        bubbleStyle: 'speech',
        text: `Hôm nay ${careTerm} muốn làm công việc nào trước nào?`,
        quickReplies: [actTasks, actEligible, actChat],
      },
      {
        id: 'ask_when_start',
        slotKey: 'spontaneous',
        mood: 'look_up',
        bubbleStyle: 'speech',
        text: `Chừng nào mình bắt đầu xử lý ${unfinishedCount} đầu việc hôm nay thế ${execTerm}?`,
        quickReplies: [actTasks, actSnooze],
      },
      {
        id: 'ask_what_today',
        slotKey: 'spontaneous',
        mood: 'wave_greet',
        bubbleStyle: 'speech',
        text: `Nay ${careTerm} muốn làm gì nào? Em dẫn đường tới tận nơi cho nha!`,
        quickReplies: [actTasks, actReport, actChat],
      },
    );
  }

  if (eligibleCount > 0) {
    pool.push({
      id: 'whisper_eligible',
      slotKey: 'spontaneous',
      mood: 'sit_idle',
      bubbleStyle: 'whisper',
      text: `Nhắc nhỏ xíu: có ${eligibleCount} mục phi tài chính đạt chuẩn hết rồi, ${execTerm} nghía qua duyệt luôn không?`,
      quickReplies: [actEligible, actTasks, actSnooze],
    });
  }

  if (pendingDeposits > 0) {
    pool.push({
      id: 'whisper_deposits',
      slotKey: 'spontaneous',
      mood: 'sit_think',
      bubbleStyle: 'whisper',
      text: `À, còn ${pendingDeposits} đơn Nạp V chờ đối soát sao kê — khoản tiền bạc em để ${execTerm} tự kiểm nha!`,
      quickReplies: [actDeposits, actSnooze],
    });
  }

  // 2. Heartfelt Time-of-Day & Personal Reflections (Thought Cloud / Whisper)
  if (h >= 22 || h < 5) {
    pool.push(
      {
        id: 'night_why_awake',
        slotKey: 'spontaneous',
        mood: 'bow_shy',
        bubbleStyle: 'thought',
        text: `Giờ này ${hourLabel} rồi, sao ${careTerm} vẫn chưa đi ngủ thế...?`,
        quickReplies: [actSleep, actTasks, actSnooze],
      },
      {
        id: 'night_exact_time',
        slotKey: 'spontaneous',
        mood: 'sit_think',
        bubbleStyle: 'whisper',
        text: `Đã ${hhmm} khuya lắm rồi đó ${careTerm}, còn ca nào gấp lắm hả? Để em thức canh cùng một lát rồi nghỉ nhé...`,
        quickReplies: [actSleep, actChat],
      },
      {
        id: 'night_eyes_tired',
        slotKey: 'spontaneous',
        mood: 'sit_idle',
        bubbleStyle: 'thought',
        text: `Khuya quá rồi, mắt ${careTerm} có mỏi không? Xong việc này nhớ ngủ sớm giữ sức nha...`,
        quickReplies: [actSleep, actSnooze],
      },
    );
  } else if (h >= 5 && h < 11) {
    pool.push({
      id: 'morning_warmth',
      slotKey: 'spontaneous',
      mood: 'wave_greet',
      bubbleStyle: 'speech',
      text: `Sáng nay ${careTerm} ăn sáng hay làm ly cà phê chưa? Nay mình làm gọn nhẹ thôi nha!`,
      quickReplies: [actTasks, actReport],
    });
  } else if (h >= 11 && h < 14) {
    pool.push({
      id: 'noon_care',
      slotKey: 'spontaneous',
      mood: 'sit_think',
      bubbleStyle: 'thought',
      text: `Tới giờ trưa rồi đó ${careTerm} (${hhmm}), bụng có réo chưa? Nhớ ăn cơm nghỉ mắt xíu nha...`,
      quickReplies: [actSnooze, actTasks],
    });
  } else if (h >= 14 && h < 18) {
    pool.push({
      id: 'afternoon_stretch',
      slotKey: 'spontaneous',
      mood: 'sit_idle',
      bubbleStyle: 'thought',
      text: `Chiều rồi nè ${careTerm} (${hhmm}), ngồi nãy giờ có mỏi vai không? Uống ngụm nước giãn người xíu đi ạ...`,
      quickReplies: [actReport, actSnooze],
    });
  } else if (h >= 18 && h < 20) {
    pool.push({
      id: 'evening_care',
      slotKey: 'spontaneous',
      mood: 'sit_think',
      bubbleStyle: 'thought',
      text: `Tối rồi (${hhmm}) ${careTerm} đã kịp ăn tối chưa đấy, đừng mải trực mà bỏ bữa nha...`,
      quickReplies: [actTasks, actSnooze],
    });
  } else {
    // 20:00 - 21:59 late evening
    pool.push(
      {
        id: 'evening_late_check',
        slotKey: 'spontaneous',
        mood: 'sit_think',
        bubbleStyle: 'thought',
        text: `Đã ${hhmm} tối rồi đó ${careTerm}, ca tối nay còn nhiều việc không? Để em phụ xếp gọn nha...`,
        quickReplies: [actTasks, actReport, actSnooze],
      },
      {
        id: 'evening_late_rest',
        slotKey: 'spontaneous',
        mood: 'sit_idle',
        bubbleStyle: 'whisper',
        text: `Tối muộn rồi (${hhmm}), chốt xong mấy mục quan trọng rồi nghỉ sớm giữ sức nha ${careTerm}...`,
        quickReplies: [actTasks, actSleep],
      },
    );
  }

  // 3. Quiet Companion / Idle Thoughts
  pool.push(
    {
      id: 'thought_quiet_mind',
      slotKey: 'spontaneous',
      mood: 'sit_think',
      bubbleStyle: 'thought',
      text: `Ngồi im nãy giờ... có ca nào đang làm ${careTerm} đau đầu hả?`,
      quickReplies: [actChat, actTasks],
    },
    {
      id: 'thought_favorite_corner',
      slotKey: 'spontaneous',
      mood: 'sit_idle',
      bubbleStyle: 'thought',
      text: `Hmm... không biết ${careTerm} thích em ngồi ở góc nào trên màn hình nhất nhỉ?`,
      quickReplies: [
        {
          icon: '✨',
          tooltip: 'Khen Mika đáng yêu',
          label: 'Đáng yêu',
          replyText: 'Ngồi đâu cũng dễ thương',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Hihi cảm ơn ${careTerm}! Em nạp đầy năng lượng liền nè ✨`,
          tone: 'gold',
        },
        actChat,
      ],
    },
  );

  if (sessionMinutes >= 20) {
    pool.push({
      id: 'thought_eyestrain',
      slotKey: 'spontaneous',
      mood: 'sit_think',
      bubbleStyle: 'thought',
      text: `Mình ngồi liên tục ${sessionMinutes} phút rồi đó, nhìn ra xa 20 giây cho đỡ mỏi mắt nha ${careTerm}...`,
      quickReplies: [
        {
          icon: '👀',
          tooltip: 'Ok để nghỉ mắt 20 giây!',
          label: 'Nghỉ mắt',
          replyText: 'Ok nghỉ mắt chút',
          reactionMood: 'sit_happy',
          reactionStyle: 'cheer',
          reactionText: `Tốt lắm ạ! Mắt khỏe rồi mình xử lý tiếp cho chuẩn nhé ✨`,
          tone: 'emerald',
        },
        actSnooze,
      ],
    });
  }

  // 4. Context-Aware Page Banter
  if (activeTab === 'finance') {
    pool.push({
      id: 'tab_finance_banter',
      slotKey: 'spontaneous',
      mood: 'wave_greet',
      bubbleStyle: 'speech',
      text: `Đang soi sổ cái hả ${execTerm}? Cần em chỉ thẳng tới bảng Duyệt Nạp V SLA 24h không?`,
      quickReplies: [actDeposits, actReport],
    });
  } else if (activeTab === 'operators') {
    pool.push({
      id: 'tab_operators_banter',
      slotKey: 'spontaneous',
      mood: 'wave_greet',
      bubbleStyle: 'speech',
      text: `Bên Trọng tài có hồ sơ đạt 4/4 chuẩn rồi đó ${execTerm}, mở xem duyệt luôn nha?`,
      quickReplies: [actEligible, actTasks],
    });
  } else if (activeTab === 'moderation') {
    pool.push({
      id: 'tab_mod_banter',
      slotKey: 'spontaneous',
      mood: 'look_up',
      bubbleStyle: 'speech',
      text: `Ca khiếu nại này có căng không ${execTerm}? Em đứng cạnh ghi chép phụ nhé!`,
      quickReplies: [actTasks, actChat],
    });
  } else if (activeTab === 'overview') {
    pool.push({
      id: 'tab_overview_cheer',
      slotKey: 'spontaneous',
      mood: 'sit_happy',
      bubbleStyle: 'cheer',
      text: `Hệ thống hôm nay êm ru, Sổ cái cân Δ = ${briefing.dailyMetrics.ledgerDeltaV} và SLA ${briefing.dailyMetrics.slaCompliancePct}% luôn đó ${execTerm} ✨`,
      quickReplies: [actReport, actTasks],
    });
  }

  // Filter out recently spoken IDs so Mika never repeats herself monotonously
  const fresh = pool.filter((item) => !recentIds.includes(item.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[Math.floor(Math.random() * candidates.length)]!;
}

export function runOfflineMikaBrain(
  message: string,
  prefs: MikaPreferences,
): {
  reply: string;
  moodAnimation: MikaAnimationKey;
  navigationTarget?: string;
  actionProposal?: MikaActionProposal;
  pointTarget?: MikaPointTarget;
} {
  const q = message.trim().toLowerCase();
  const execTerm = resolveMikaTerm(prefs.honorific, 'executive');
  const careTerm = resolveMikaTerm(prefs.honorific, 'care');
  const canPropose = prefs.permissionTier !== 'READ_ONLY';
  const hour = new Date().getHours();

  // Contextual Pointing / Guide requests ("chỉ chỗ...", "ở đâu...")
  if (q.includes('chỉ') || q.includes('ở đâu') || q.includes('vị trí')) {
    if (q.includes('nạp v') || q.includes('nạp tiền') || q.includes('sao kê')) {
      return {
        reply: `Em nhảy tới chỉ ngay cho ${execTerm} đây! Bấm vào tab "💳 Duyệt Nạp V (SLA 24h)" em vừa khoanh sáng để đối soát các đơn nạp V nhé!`,
        moodAnimation: 'jump',
        navigationTarget: 'finance',
        pointTarget: {
          selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
          label: 'Tab Duyệt Nạp V (SLA 24h)',
          tab: 'finance',
        },
      };
    }
    if (q.includes('kiểm toán') || q.includes('csv') || q.includes('audit')) {
      return {
        reply: `Đây ạ ${execTerm}! Em đã nhảy lên chỉ ngay tab Kiểm Toán Toàn Hệ Thống — trong đó có sẵn nút lọc phân hệ và xuất CSV/JSON luôn ạ.`,
        moodAnimation: 'jump',
        navigationTarget: 'compliance',
        pointTarget: {
          selector: '.sub-tab-bar .sub-tab-btn:last-child',
          label: 'Tab Kiểm Toán Toàn Hệ Thống',
          tab: 'compliance',
        },
      };
    }
    if (q.includes('trọng tài') || q.includes('người phụ trách') || q.includes('đơn')) {
      return {
        reply: `Em chỉ ngay khu vực duyệt đơn Người Phụ Trách cho ${execTerm} đây ạ!`,
        moodAnimation: 'jump',
        navigationTarget: 'operators',
        pointTarget: {
          selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
          label: 'Hàng đợi duyệt đơn OP1',
          tab: 'operators',
        },
      };
    }
    return {
      reply: `Dạ em nhảy lên chỉ ngay vùng thẻ chỉ số / bảng điều khiển nổi bật nhất trên màn hình hiện tại cho ${execTerm} xem nhé!`,
      moodAnimation: 'jump',
      pointTarget: {
        selector: '.fin-kpi-card, .panel-card, .enterprise-table-scroll, .sub-tab-bar',
        label: 'Khu vực thao tác chính',
      },
    };
  }

  // Schedule & Eligible-to-Approve (strictly excluding Deposit/Withdrawal!)
  if (q.includes('lịch trình') || q.includes('hôm nay làm gì') || q === '/lich') {
    return {
      reply: `Lịch trình hôm nay của ${execTerm}:\n• 08:30 Rà soát đơn Nạp V qua đêm\n• 11:30 Nghỉ trưa\n• 15:00 Duyệt hồ sơ Trọng tài & Giải đạt chuẩn\n• 17:00 Khóa Roster T-3h\n• 20:00 Cao điểm trực tranh chấp L2\n• 22:30 Tổng kết ca & nghỉ sớm.\nEm đã mở sẵn chi tiết trong tab "📋 Việc & Lịch" ngay phía trên ạ!`,
      moodAnimation: 'wave_greet',
    };
  }

  if (q.includes('đạt yêu cầu') || q.includes('có thể duyệt') || q === '/duyet') {
    return {
      reply: `Báo cáo ${execTerm}, hiện có 3 mục phi tài chính đã vượt 100% điều kiện để ${execTerm} duyệt ngay:\n1) Hồ sơ Trọng tài Nguyễn Minh Quân (4/4 chuẩn OP1)\n2) Giải Liên Quân Cup #101 (16/16 đội READY + Trọng tài trực)\n3) Hồ sơ NPH VNG/Riot Games.\n(Riêng Nạp/Rút Ví V em không đưa vào mục này — luôn để ${execTerm} tự kiểm sao kê trực tiếp ạ!)`,
      moodAnimation: 'sit_happy',
      navigationTarget: 'operators',
    };
  }

  if (q.includes('mục này') || q.includes('trang này') || q.includes('tab này')) {
    const tab = getMikaActiveTab();
    const tabHints: Record<string, string> = {
      finance: `Sếp đang ở Tài chính & Sổ cái: ưu tiên kiểm tra đơn Nạp V DEP-2026-8801 (còn < 3h SLA) và từ chối đơn DEP-2026-8803 (trùng FT). Sổ cái kép hiện cân bằng Δ = 0.00 V.`,
      operators: `Sếp đang ở Trọng tài & Uy tín: hồ sơ Nguyễn Minh Quân (@Quan_Tactician) đã đạt 4/4 điều kiện, Sếp có thể bấm mở chi tiết để kiểm tra thẻ CCCD kê khai & duyệt cấp khung OP1.`,
      compliance: `Sếp đang ở Pháp chế & Kiểm toán: Sếp có thể bấm tab "📜 Kiểm Toán Toàn Hệ Thống" để lọc theo phân hệ hoặc xuất file CSV/JSON báo cáo ca.`,
      instances: `Sếp đang ở Phê duyệt Giải đấu: Giải Liên Quân Cup #101 đã đủ 16/16 đội READY và có Trọng tài trực sẵn sàng phê duyệt.`,
    };
    return {
      reply: tabHints[tab] || `Sếp đang ở phân hệ "${tab}". Nếu cần em tóm tắt đầu việc tồn đọng hoặc chỉ chỗ thao tác, cứ nhắn /lich hoặc /duyet nhé!`,
      moodAnimation: 'look_up',
    };
  }

  if (q.includes('broadcast') || q.includes('thông báo') || q.includes('phát sóng')) {
    const draft =
      message.replace(/^(mika|em|\/thongbao)?\s*(hãy|giúp\s+\w+)?\s*(soạn|tạo|gửi|phát sóng)?\s*(thông báo|broadcast)?/i, '').trim() ||
      'Hệ thống TVP thông báo lịch bảo trì định kỳ lúc 23:30 tối nay (dự kiến 15 phút).';
    return {
      reply: canPropose
        ? `Em đã lập sẵn checklist 3 bước phát sóng cho ${execTerm}. ${execTerm} tick kiểm tra các bước bên dưới rồi bấm cho phép để em thực thi nhé!`
        : `Em đang ở chế độ Chỉ Đọc (READ_ONLY). ${execTerm} có thể vào Cài đặt → AI Thư Ký Mika để mở quyền Hỏi phép thực thi ạ.`,
      moodAnimation: 'jump',
      navigationTarget: 'comms',
      actionProposal: canPropose
        ? {
            proposalId: `MIKA-LOC-${Math.floor(1000 + Math.random() * 9000)}`,
            actionType: 'CREATE_BROADCAST',
            riskLevel: 'MEDIUM',
            title: 'Chuỗi phát sóng thông báo hệ thống (Critical Inbox)',
            summary: `Nội dung: "${draft.slice(0, 140)}"`,
            payload: {
              title: 'Thông Báo Điều Hành Từ Ban Quản Trị TVP',
              message: draft,
              channel: 'CRITICAL_INBOX',
              audience: 'ALL_USERS',
              priority: 'HIGH',
            },
            steps: [
              { id: 'step-1', label: 'Kiểm tra nội dung không chứa PII / mật khẩu', checked: true },
              { id: 'step-2', label: 'Phát sóng tới toàn bộ Người chơi & Trọng tài (Critical Inbox)', checked: true },
              { id: 'step-3', label: 'Lưu vết bất biến vào audit.audit_log', checked: true },
            ],
            requiresConfirmation: true,
          }
        : undefined,
    };
  }

  if (q.includes('nạp v') || q.includes('nạp tiền') || q.includes('sla')) {
    return {
      reply: `Báo cáo ${execTerm}: hiện có 3 đơn nạp V chờ đối soát SLA 24h (trong đó đơn DEP-2026-8801 còn dưới 3 giờ và đơn DEP-2026-8803 bị hệ thống gắn cờ ⛔ TRÙNG MÃ FT). Em sẵn sàng đưa ${execTerm} sang tab Duyệt Nạp V ngay ạ!`,
      moodAnimation: 'jump',
      navigationTarget: 'finance',
    };
  }

  if (q.includes('đối soát') || q.includes('sổ cái')) {
    return {
      reply: `Sổ cái kép hiện cân bằng tuyệt đối Δ = 0.00 V thưa ${execTerm}. ${canPropose ? `${execTerm} bấm cho phép thẻ dưới nếu muốn em chạy lại lệnh kiểm chứng sổ cái nhé!` : ''}`,
      moodAnimation: 'sit_happy',
      navigationTarget: 'finance',
      actionProposal: canPropose
        ? {
            proposalId: `MIKA-REC-${Math.floor(1000 + Math.random() * 9000)}`,
            actionType: 'RECONCILE_LEDGER',
            riskLevel: 'LOW',
            title: 'Chạy đối soát bất biến Sổ Cái Kép (Δ = 0.00 V)',
            summary: 'Kiểm chứng ∑ Debit == ∑ Credit và ghi biên bản vào audit.audit_log.',
            payload: { scope: 'GLOBAL_DOUBLE_ENTRY_LEDGER' },
            requiresConfirmation: true,
          }
        : undefined,
    };
  }

  if (q.includes('kiểm toán') || q.includes('audit') || q.includes('nhật ký')) {
    return {
      reply: `Em đã sẵn sàng mở phân khu Pháp Chế → Kiểm Toán Toàn Hệ Thống để ${execTerm} tra cứu mọi hành động (tài chính, nhân sự, trọng tài, tranh chấp) và xuất CSV/JSON nhé!`,
      moodAnimation: 'look_up',
      navigationTarget: 'compliance',
    };
  }

  if (q.includes('trọng tài') || q.includes('người phụ trách') || q.includes('operator')) {
    return {
      reply: `Dạ ${execTerm}, hàng đợi duyệt đơn Người Phụ Trách đã lọc sẵn các ứng viên đạt chuẩn 4 điều kiện kèm thẻ CCCD kê khai & TK ngân hàng. Bấm nút bên dưới để em đưa sang ngay ạ!`,
      moodAnimation: 'wave_greet',
      navigationTarget: 'operators',
    };
  }

  if (q.includes('tóm tắt') || q.includes('báo cáo') || q.includes('việc cần')) {
    const nightTip =
      hour >= 22 || hour < 5
        ? ` Trời cũng đã khuya (${hour}h), ${careTerm} xử lý xong việc gấp rồi nhớ nghỉ ngơi sớm nhé!`
        : '';
    return {
      reply: `Báo cáo nhanh cho ${execTerm}: • 3 đơn nạp V chờ duyệt 24h (1 gấp <3h, 1 trùng FT đã khóa) • 2 hồ sơ Trọng tài đạt chuẩn chờ duyệt OP1 • Sổ cái kép cân bằng Δ = 0.00 V.${nightTip}`,
      moodAnimation: 'wave_greet',
    };
  }

  if (q.includes('ăn rồi') || q.includes('đã ăn') || q.includes('cảm ơn')) {
    return {
      reply: `Hihi tuyệt quá ạ! ${careTerm} cứ yên tâm điều hành, có việc gì cần tra soát hay soạn thảo cứ gọi Mika nha!`,
      moodAnimation: 'sit_happy',
    };
  }

  if (q.includes('chưa ăn') || q.includes('đói') || q.includes('mệt') || q.includes('ngủ')) {
    return {
      reply: `${careTerm} nhớ ưu tiên sức khỏe, tranh thủ ăn uống hoặc nghỉ ngơi một lát nhé! Các chốt chặn bảo vệ ví và sổ cái vẫn tự động canh gác 24/7 ạ.`,
      moodAnimation: 'bow_shy',
    };
  }

  return {
    reply: `Dạ em nghe đây ${execTerm}! ${execTerm} có thể hỏi em: "tóm tắt việc cần duyệt", "kiểm tra nạp V 24h", "soạn thông báo bảo trì...", "xem nhật ký kiểm toán" hoặc vào Cài đặt → Trợ lý AI Mika để cắm thêm API Key Gemini / OpenAI / Claude nhé!`,
    moodAnimation: 'look_around',
  };
}

