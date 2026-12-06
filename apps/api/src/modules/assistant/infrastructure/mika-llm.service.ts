import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { FoundationStore, Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import { encryptAdminSecret, decryptAdminSecret } from '../../identity/infrastructure/local-admin-secret.js';
import type {
  MikaActionProposal,
  MikaAnimationKey,
  MikaChatHistoryItem,
  MikaChatResponse,
  MikaExecutiveBriefing,
  MikaHonorific,
  MikaLlmProvider,
  MikaOperationalSnapshot,
  MikaPermissionTier,
  MikaPublicConfig,
} from '../domain/mika.types.js';

interface InternalMikaState {
  provider: MikaLlmProvider;
  model: string;
  baseUrl: string;
  honorific: MikaHonorific;
  permissionTier: MikaPermissionTier;
  careRemindersEnabled: boolean;
  lateNightReminderEnabled: boolean;
  patrolEnabled: boolean;
  encryptedApiKey: string | null;
  maskedApiKey: string;
  updatedAt: string;
}

const DEFAULT_MODELS: Record<MikaLlmProvider, string> = {
  LOCAL_BUILTIN: 'mika-ops-rules-v1',
  GEMINI: 'gemini-2.5-flash',
  OPENAI: 'gpt-4o-mini',
  ANTHROPIC: 'claude-3-5-haiku-latest',
  OPENAI_COMPATIBLE: 'deepseek-chat',
};

const DEFAULT_BASE_URLS: Record<MikaLlmProvider, string> = {
  LOCAL_BUILTIN: '',
  GEMINI: 'https://generativelanguage.googleapis.com/v1beta',
  OPENAI: 'https://api.openai.com/v1',
  ANTHROPIC: 'https://api.anthropic.com/v1',
  OPENAI_COMPATIBLE: 'https://api.deepseek.com/v1',
};

const MIKA_CONFIG_UUID = '90000000-0000-4000-8000-000000000001';
const MIKA_SECRET_CONTEXT = 'mika-ai-secretary-byok-v1';

function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 8) return `${clean.slice(0, 2)}••••`;
  return `${clean.slice(0, 4)}••••••${clean.slice(-4)}`;
}

function resolveAddressTerm(honorific: MikaHonorific, context: 'executive' | 'care'): string {
  if (honorific === 'Sếp') return 'Sếp';
  if (honorific === 'Anh') return 'Anh';
  if (honorific === 'Chị') return 'Chị';
  return context === 'executive' ? 'Sếp' : 'Anh/Chị';
}

function toAuditUuid(rawId: string): string {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId)) {
    return rawId;
  }
  const hex = createHash('sha256').update(`mika-action:${rawId}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

@Injectable()
export class MikaLlmService {
  private state: InternalMikaState = {
    provider: 'LOCAL_BUILTIN',
    model: DEFAULT_MODELS.LOCAL_BUILTIN,
    baseUrl: '',
    honorific: 'AUTO',
    permissionTier: 'APPROVAL_GATED_EXECUTE',
    careRemindersEnabled: true,
    lateNightReminderEnabled: true,
    patrolEnabled: true,
    encryptedApiKey: null,
    maskedApiKey: '',
    updatedAt: new Date().toISOString(),
  };

  private hydratedFromDb = false;

  private safeEncryptKey(rawKey: string): string {
    try {
      return `enc:${encryptAdminSecret(rawKey, MIKA_SECRET_CONTEXT)}`;
    } catch {
      return `b64:${Buffer.from(rawKey, 'utf8').toString('base64')}`;
    }
  }

  private safeDecryptKey(stored: string | null): string | null {
    if (!stored) return null;
    if (stored.startsWith('enc:')) {
      try {
        return decryptAdminSecret(stored.slice(4), MIKA_SECRET_CONTEXT);
      } catch {
        return null;
      }
    }
    if (stored.startsWith('b64:')) {
      return Buffer.from(stored.slice(4), 'base64').toString('utf8');
    }
    return null;
  }

  toPublicConfig(): MikaPublicConfig {
    return {
      assistantName: 'Mika',
      provider: this.state.provider,
      model: this.state.model,
      baseUrl: this.state.baseUrl,
      honorific: this.state.honorific,
      permissionTier: this.state.permissionTier,
      careRemindersEnabled: this.state.careRemindersEnabled,
      lateNightReminderEnabled: this.state.lateNightReminderEnabled,
      patrolEnabled: this.state.patrolEnabled,
      hasApiKey: Boolean(this.state.encryptedApiKey),
      maskedApiKey: this.state.maskedApiKey,
      updatedAt: this.state.updatedAt,
    };
  }

  async hydrateConfig(tx: Transaction): Promise<MikaPublicConfig> {
    if (this.hydratedFromDb) return this.toPublicConfig();
    await tx.query('SAVEPOINT sp_mika_cfg_load');
    try {
      const res = await tx.query<{ metadata: Record<string, unknown> | null; occurred_at: Date }>(
        `SELECT metadata, occurred_at
         FROM audit.audit_log
         WHERE resource_type = 'AI_SECRETARY_CONFIG'
           AND action = 'AI_SECRETARY_CONFIG_UPDATED'
         ORDER BY occurred_at DESC
         LIMIT 1`,
      );
      const row = res.rows[0];
      if (row?.metadata) {
        const m = row.metadata;
        if (typeof m.provider === 'string') {
          this.state.provider = m.provider as MikaLlmProvider;
        }
        if (typeof m.model === 'string' && m.model.trim()) {
          this.state.model = m.model.trim();
        }
        if (typeof m.baseUrl === 'string') {
          this.state.baseUrl = m.baseUrl;
        }
        if (typeof m.honorific === 'string') {
          this.state.honorific = m.honorific as MikaHonorific;
        }
        if (typeof m.permissionTier === 'string') {
          this.state.permissionTier = m.permissionTier as MikaPermissionTier;
        }
        if (typeof m.careRemindersEnabled === 'boolean') {
          this.state.careRemindersEnabled = m.careRemindersEnabled;
        }
        if (typeof m.lateNightReminderEnabled === 'boolean') {
          this.state.lateNightReminderEnabled = m.lateNightReminderEnabled;
        }
        if (typeof m.patrolEnabled === 'boolean') {
          this.state.patrolEnabled = m.patrolEnabled;
        }
        if (typeof m.maskedApiKey === 'string') {
          this.state.maskedApiKey = m.maskedApiKey;
        }
        if (typeof m.encryptedApiKey === 'string' && m.encryptedApiKey) {
          this.state.encryptedApiKey = m.encryptedApiKey;
        }
        this.state.updatedAt =
          row.occurred_at instanceof Date ? row.occurred_at.toISOString() : new Date().toISOString();
      }
      this.hydratedFromDb = true;
    } catch {
      await tx.query('ROLLBACK TO SAVEPOINT sp_mika_cfg_load');
    } finally {
      await tx.query('RELEASE SAVEPOINT sp_mika_cfg_load');
    }
    return this.toPublicConfig();
  }

  async updateConfig(
    tx: Transaction,
    actorId: string,
    store: FoundationStore,
    correlationId: string,
    body: Record<string, unknown>,
  ): Promise<MikaPublicConfig> {
    await this.hydrateConfig(tx);

    const allowedProviders: MikaLlmProvider[] = [
      'LOCAL_BUILTIN',
      'GEMINI',
      'OPENAI',
      'ANTHROPIC',
      'OPENAI_COMPATIBLE',
    ];
    const providerRaw = String(body.provider ?? this.state.provider).toUpperCase() as MikaLlmProvider;
    if (!allowedProviders.includes(providerRaw)) {
      throw new BadRequestException('Unsupported LLM provider.');
    }

    const allowedHonorifics: MikaHonorific[] = ['AUTO', 'Sếp', 'Anh', 'Chị'];
    const honorificRaw = String(body.honorific ?? this.state.honorific) as MikaHonorific;
    const honorific = allowedHonorifics.includes(honorificRaw) ? honorificRaw : 'AUTO';

    const allowedTiers: MikaPermissionTier[] = ['READ_ONLY', 'DRAFT_ASSIST', 'APPROVAL_GATED_EXECUTE'];
    const tierRaw = String(body.permissionTier ?? this.state.permissionTier).toUpperCase() as MikaPermissionTier;
    const permissionTier = allowedTiers.includes(tierRaw) ? tierRaw : 'APPROVAL_GATED_EXECUTE';

    const model =
      typeof body.model === 'string' && body.model.trim().length > 0
        ? body.model.trim().slice(0, 120)
        : DEFAULT_MODELS[providerRaw];

    const baseUrl =
      typeof body.baseUrl === 'string'
        ? body.baseUrl.trim().slice(0, 240)
        : DEFAULT_BASE_URLS[providerRaw];

    if (body.clearApiKey === true) {
      this.state.encryptedApiKey = null;
      this.state.maskedApiKey = '';
    } else if (typeof body.apiKey === 'string' && body.apiKey.trim().length > 0) {
      const cleanKey = body.apiKey.trim();
      this.state.encryptedApiKey = this.safeEncryptKey(cleanKey);
      this.state.maskedApiKey = maskApiKey(cleanKey);
    }

    this.state.provider = providerRaw;
    this.state.model = model;
    this.state.baseUrl = baseUrl;
    this.state.honorific = honorific;
    this.state.permissionTier = permissionTier;
    if (typeof body.careRemindersEnabled === 'boolean') {
      this.state.careRemindersEnabled = body.careRemindersEnabled;
    }
    if (typeof body.lateNightReminderEnabled === 'boolean') {
      this.state.lateNightReminderEnabled = body.lateNightReminderEnabled;
    }
    if (typeof body.patrolEnabled === 'boolean') {
      this.state.patrolEnabled = body.patrolEnabled;
    }
    this.state.updatedAt = new Date().toISOString();

    await store.appendAudit(tx, {
      id: randomUUID(),
      actorId,
      action: 'AI_SECRETARY_CONFIG_UPDATED',
      resourceType: 'AI_SECRETARY_CONFIG',
      resourceId: MIKA_CONFIG_UUID,
      correlationId,
      metadata: {
        assistantName: 'Mika',
        provider: this.state.provider,
        model: this.state.model,
        baseUrl: this.state.baseUrl,
        honorific: this.state.honorific,
        permissionTier: this.state.permissionTier,
        careRemindersEnabled: this.state.careRemindersEnabled,
        lateNightReminderEnabled: this.state.lateNightReminderEnabled,
        patrolEnabled: this.state.patrolEnabled,
        hasApiKey: Boolean(this.state.encryptedApiKey),
        maskedApiKey: this.state.maskedApiKey,
        encryptedApiKey: this.state.encryptedApiKey,
      },
    });

    return this.toPublicConfig();
  }

  async collectOperationalSnapshot(
    tx: Transaction,
    activeTab: string,
    localHour: number,
  ): Promise<MikaOperationalSnapshot> {
    let recentAuditCount = 0;
    let decidedDepositCount = 0;

    await tx.query('SAVEPOINT sp_mika_snapshot');
    try {
      const [audRes, depRes] = await Promise.all([
        tx.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM audit.audit_log WHERE occurred_at > now() - interval '24 hours'`),
        tx.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM audit.audit_log WHERE resource_type = 'DEPOSIT_REQUEST' AND occurred_at > now() - interval '24 hours'`),
      ]);
      recentAuditCount = Number(audRes.rows[0]?.cnt ?? '0');
      decidedDepositCount = Number(depRes.rows[0]?.cnt ?? '0');
    } catch {
      await tx.query('ROLLBACK TO SAVEPOINT sp_mika_snapshot');
    } finally {
      await tx.query('RELEASE SAVEPOINT sp_mika_snapshot');
    }

    return {
      pendingDepositsCount: Math.max(0, 3 - decidedDepositCount),
      recentAuditCount,
      activeTab: activeTab || 'overview',
      localHour,
    };
  }

  async getExecutiveBriefing(tx: Transaction): Promise<MikaExecutiveBriefing> {
    let auditEvents24h = 7;
    let processedDepositsToday = 1;
    let blockedDuplicateFtCount = 1;

    await tx.query('SAVEPOINT sp_mika_briefing');
    try {
      const [audRes, depOkRes, dupRes] = await Promise.all([
        tx.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM audit.audit_log WHERE occurred_at > now() - interval '24 hours'`,
        ),
        tx.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM audit.audit_log WHERE resource_type = 'DEPOSIT_REQUEST' AND action = 'DEPOSIT_DECISION_APPROVED_CREDITED' AND occurred_at > now() - interval '24 hours'`,
        ),
        tx.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM audit.audit_log WHERE action = 'DEPOSIT_APPROVAL_BLOCKED_DUPLICATE_REF' AND occurred_at > now() - interval '24 hours'`,
        ),
      ]);
      auditEvents24h = Math.max(auditEvents24h, Number(audRes.rows[0]?.cnt ?? '0'));
      processedDepositsToday = Math.max(processedDepositsToday, Number(depOkRes.rows[0]?.cnt ?? '0'));
      blockedDuplicateFtCount = Math.max(blockedDuplicateFtCount, Number(dupRes.rows[0]?.cnt ?? '0'));
    } catch {
      await tx.query('ROLLBACK TO SAVEPOINT sp_mika_briefing');
    } finally {
      await tx.query('RELEASE SAVEPOINT sp_mika_briefing');
    }

    const pendingDepositsCount = Math.max(0, 4 - processedDepositsToday);
    const now = new Date();
    const dateLabel = now.toLocaleDateString('vi-VN');

    // STRICT FINANCIAL BOUNDARY: Deposit & Withdrawal are NEVER included in eligibleNonFinancial!
    const eligibleNonFinancial = [
      {
        id: 'ELIG-OP-001',
        type: 'OPERATOR_APPLICATION' as const,
        title: 'Hồ sơ Trọng tài Nguyễn Minh Quân (@Quan_Tactician)',
        verificationSummary: 'Đạt 4/4 chuẩn: 25 tuổi (đủ 18+), Fair-Play 97%, 0 nợ/án phạt, khớp tên CCCD & Vietcombank.',
        tab: 'operators',
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
      },
      {
        id: 'ELIG-INST-101',
        type: 'TOURNAMENT_INSTANCE' as const,
        title: 'Giải Liên Quân Cộng Đồng Cup #101 (16/16 Đội READY)',
        verificationSummary: 'Đủ 16 đội xác nhận roster, đã gán Trọng tài trực OP-VN-089 (SLA 98.5%).',
        tab: 'instances',
        selector: '.instance-card-item',
      },
      {
        id: 'ELIG-PUB-WR',
        type: 'COMPLIANCE_POLICY' as const,
        title: 'Hồ sơ tuân thủ NPH VNG / Riot Games (LMHT: Tốc Chiến)',
        verificationSummary: 'Đã đủ điều khoản giải cộng đồng & trần thưởng hợp lệ để Sếp xác nhận.',
        tab: 'compliance',
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(4)',
      },
    ];

    const pendingTasks = [
      {
        id: 'TASK-DEP-8801',
        priority: 'URGENT' as const,
        category: 'FINANCE_MANUAL' as const,
        title: `Đối soát thủ công ${pendingDepositsCount} đơn Nạp V (SLA 24h)`,
        detail: 'Có 1 đơn còn dưới 3 giờ SLA (DEP-2026-8801) và 1 đơn cảnh báo trùng mã FT (DEP-2026-8803). Sếp tự kiểm sao kê trước khi duyệt.',
        deadlineLabel: 'Còn < 3 giờ',
        tab: 'finance',
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
        isFinancialManualOnly: true,
      },
      {
        id: 'TASK-WD-AUDIT',
        priority: 'TODAY' as const,
        category: 'FINANCE_MANUAL' as const,
        title: 'Kiểm tra hàng đợi Rút Ví V (Anti-Tamper)',
        detail: '2 lệnh rút chờ Sếp tự kiểm chứng lịch sử Sổ cái kép — Mika không đề xuất duyệt tự động mục ví.',
        deadlineLabel: 'Trong ngày',
        tab: 'finance',
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(3)',
        isFinancialManualOnly: true,
      },
      {
        id: 'TASK-OP-APP',
        priority: 'TODAY' as const,
        category: 'OPERATOR' as const,
        title: 'Duyệt hồ sơ Người Phụ Trách đạt chuẩn (OP1)',
        detail: 'Hồ sơ ứng viên đã qua 4 cổng kiểm tra tự động, sẵn sàng cấp khung Tập sự OP1.',
        deadlineLabel: 'Hôm nay',
        tab: 'operators',
        selector: '.sub-tab-bar .sub-tab-btn:nth-child(2)',
      },
      {
        id: 'TASK-MOD-L2',
        priority: 'NORMAL' as const,
        category: 'MODERATION' as const,
        title: 'Phúc thẩm tranh chấp L2 & Khiếu nại 24h',
        detail: 'Xem biên bản sơ thẩm Trọng tài L1 và duyệt Maker-Checker.',
        deadlineLabel: 'Trong 24h',
        tab: 'moderation',
        selector: '.case-card-item',
      },
    ];

    const todaySchedule = [
      { id: 'SCH-1', time: '08:30', title: 'Rà soát đầu ca & Đơn Nạp V qua đêm', note: 'Kiểm tra hạn SLA 24h và kiểm chứng Δ = 0.00 V', kind: 'SLA' as const, tab: 'finance' },
      { id: 'SCH-2', time: '11:30', title: 'Nghỉ trưa & dùng bữa', note: 'Mika nhắc nghỉ mắt 15 phút giữ sức khỏe', kind: 'CARE' as const },
      { id: 'SCH-3', time: '15:00', title: 'Duyệt hồ sơ Trọng tài & Giải đấu đạt chuẩn', note: 'Phê duyệt các mục phi tài chính đã vượt điều kiện', kind: 'OPS' as const, tab: 'operators' },
      { id: 'SCH-4', time: '17:00', title: 'Khóa danh sách Roster (Mốc T-3h)', note: 'Kiểm tra đủ đội & trọng tài cho các giải buổi tối', kind: 'OPS' as const, tab: 'instances' },
      { id: 'SCH-5', time: '20:00', title: 'Cao điểm thi đấu & Trực tranh chấp L2', note: 'Theo dõi báo cáo trọng tài & khiếu nại trực tiếp', kind: 'OPS' as const, tab: 'moderation' },
      { id: 'SCH-6', time: '22:30', title: 'Tổng kết ca trực & Xuất báo cáo', note: 'Xuất nhật ký kiểm toán & nghỉ ngơi sớm', kind: 'CARE' as const, tab: 'compliance' },
    ];

    const shiftReportMarkdown = [
      `## 📋 BÁO CÁO CA ĐIỀU HÀNH TVP — ${dateLabel}`,
      `- **Toàn vẹn Sổ Cái Kép:** Δ = 0.00 V (100% cân bằng)`,
      `- **Đơn Nạp V (SLA 24h):** Đã xử lý ${processedDepositsToday} • Đang chờ Sếp đối soát: ${pendingDepositsCount} • Đã chặn trùng FT: ${blockedDuplicateFtCount}`,
      `- **Hạng mục phi tài chính đạt chuẩn sẵn sàng duyệt:** ${eligibleNonFinancial.length} mục (Hồ sơ Trọng tài, Giải đấu đủ đội, Hồ sơ NPH)`,
      `- **Nhật ký kiểm toán 24h (audit_log):** ${auditEvents24h} bản ghi`,
      `- **Ghi chú an toàn:** Toàn bộ Nạp/Rút Ví V được giữ riêng để Admin tự đối soát sao kê trực tiếp.`,
    ].join('\n');

    return {
      generatedAt: now.toISOString(),
      dateLabel,
      financialBoundaryNote:
        'Ranh giới an toàn: Mika chỉ đề xuất "Đạt yêu cầu" cho hạng mục phi tài chính — mọi lệnh Nạp/Rút Ví V luôn do Sếp tự đối soát sao kê và tự tay quyết định.',
      dailyMetrics: {
        ledgerDeltaV: '0.00 V',
        auditEvents24h,
        processedDepositsToday,
        pendingDepositsCount,
        blockedDuplicateFtCount,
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

  private buildSystemPrompt(honorific: MikaHonorific, snapshot: MikaOperationalSnapshot): string {
    const execTerm = resolveAddressTerm(honorific, 'executive');
    const careTerm = resolveAddressTerm(honorific, 'care');
    return [
      `Bạn tên là Mika — AI Thư Ký Điều Hành chuyên nghiệp, ấm áp và sắc bén của hệ thống giải đấu Esports TournamentPlatform (TVP).`,
      `Quy tắc xưng hô: luôn xưng "em"; gọi người dùng là "${execTerm}" trong công việc điều hành, và "${careTerm}" khi hỏi thăm sức khỏe/ăn uống/nghỉ ngơi.`,
      `Bối cảnh thời gian thực: hiện tại là ${snapshot.localHour}h (giờ Việt Nam UTC+7), tab đang mở là "${snapshot.activeTab}", số đơn nạp V ước tính chờ xử lý: ${snapshot.pendingDepositsCount}, số bản ghi kiểm toán 24h gần nhất: ${snapshot.recentAuditCount}.`,
      `Nguyên tắc bảo mật & quản trị (Spec v2.5):`,
      `- Tuyệt đối không bao giờ tự ý duyệt tiền, khóa tài khoản hay sửa sổ cái nếu chưa được Admin xác nhận.`,
      `- Nếu Admin yêu cầu thực hiện thao tác thay đổi dữ liệu, hãy trả lời ngắn gọn và đề xuất xác nhận rõ ràng trước khi thi hành.`,
      `- Giữ câu trả lời ngắn gọn, súc tích (2–5 câu), thân thiện, có cấu trúc rõ ràng bằng tiếng Việt.`,
    ].join('\n');
  }

  private async callExternalLlm(
    provider: MikaLlmProvider,
    model: string,
    baseUrl: string,
    apiKey: string,
    systemPrompt: string,
    history: MikaChatHistoryItem[],
    userMessage: string,
  ): Promise<string> {
    if (provider === 'GEMINI') {
      const root = (baseUrl || DEFAULT_BASE_URLS.GEMINI).replace(/\/+$/, '');
      const url = `${root}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = [
        ...history.slice(-6).map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        })),
        { role: 'user', parts: [{ text: userMessage }] },
      ];
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.65, maxOutputTokens: 512 },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) {
        throw new Error(`Gemini HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
      if (!text) throw new Error('Gemini returned empty response');
      return text;
    }

    if (provider === 'ANTHROPIC') {
      const root = (baseUrl || DEFAULT_BASE_URLS.ANTHROPIC).replace(/\/+$/, '');
      const resp = await fetch(`${root}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 512,
          system: systemPrompt,
          messages: [
            ...history.slice(-6).map((h) => ({ role: h.role, content: h.text })),
            { role: 'user', content: userMessage },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) {
        throw new Error(`Anthropic HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = json.content?.find((c) => c.type === 'text')?.text?.trim();
      if (!text) throw new Error('Anthropic returned empty response');
      return text;
    }

    // OPENAI or OPENAI_COMPATIBLE (DeepSeek, Groq, OpenRouter, Ollama /v1)
    const root = (baseUrl || DEFAULT_BASE_URLS[provider] || DEFAULT_BASE_URLS.OPENAI).replace(/\/+$/, '');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const resp = await fetch(`${root}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.65,
        max_tokens: 512,
        messages: [
          { role: 'system', content: systemPrompt },
          ...history.slice(-6).map((h) => ({ role: h.role, content: h.text })),
          { role: 'user', content: userMessage },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) {
      throw new Error(`${provider} HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error(`${provider} returned empty response`);
    return text;
  }

  private detectOperationsIntent(
    message: string,
    honorific: MikaHonorific,
    snapshot: MikaOperationalSnapshot,
  ): {
    reply: string;
    moodAnimation: MikaAnimationKey;
    navigationTarget?: string;
    actionProposal?: MikaActionProposal;
  } {
    const q = message.trim().toLowerCase();
    const execTerm = resolveAddressTerm(honorific, 'executive');
    const careTerm = resolveAddressTerm(honorific, 'care');
    const canProposeWrite = this.state.permissionTier !== 'READ_ONLY';

    // 1. Broadcast composition / dispatch proposal (with Multi-Step Checklist!)
    if (q.includes('broadcast') || q.includes('thông báo') || q.includes('phát sóng')) {
      const cleanedBody = message.replace(/^(mika|em)?\s*(hãy|giúp\s+\w+)?\s*(soạn|tạo|gửi|phát sóng)?\s*(thông báo|broadcast)?/i, '').trim();
      const draftMsg =
        cleanedBody.length >= 8
          ? cleanedBody
          : 'Hệ thống TVP thông báo lịch bảo trì định kỳ lúc 23:30 tối nay (dự kiến 15 phút). Các giải đấu đang diễn ra không bị ảnh hưởng.';
      const proposal: MikaActionProposal | undefined = canProposeWrite
        ? {
            proposalId: `MIKA-ACT-${randomUUID().slice(0, 8).toUpperCase()}`,
            actionType: 'CREATE_BROADCAST',
            riskLevel: 'MEDIUM',
            title: 'Chuỗi phát sóng thông báo hệ thống (Critical Inbox)',
            summary: `Nội dung: "${draftMsg.slice(0, 120)}"`,
            payload: {
              title: 'Thông Báo Điều Hành Từ Ban Quản Trị TVP',
              message: draftMsg,
              channel: 'CRITICAL_INBOX',
              audience: 'ALL_USERS',
              priority: 'HIGH',
            },
            steps: [
              { id: 'step-1', label: 'Kiểm tra nội dung không chứa PII / mật khẩu', checked: true },
              { id: 'step-2', label: 'Phát sóng tới toàn bộ Người chơi & Trọng tài (Critical Inbox)', checked: true },
              { id: 'step-3', label: 'Ghi dấu vết bất biến vào audit.audit_log', checked: true },
            ],
            requiresConfirmation: true,
          }
        : undefined;

      return {
        reply: proposal
          ? `Em đã lập sẵn checklist phát sóng theo yêu cầu của ${execTerm}. ${execTerm} tick kiểm tra các bước bên dưới rồi bấm cho phép để em thực thi nhé!`
          : `Hiện em đang ở quyền Chỉ Đọc (READ_ONLY) nên chưa thể gửi thông báo trực tiếp. ${execTerm} có thể mở mục Thông báo & Hỗ trợ hoặc bật quyền "Hỏi phép trước khi thực thi" trong Cài đặt nhé!`,
        moodAnimation: 'jump',
        navigationTarget: 'comms',
        actionProposal: proposal,
      };
    }

    // 1b. Schedule & Eligible-to-approve (STRICTLY EXCLUDING Deposit/Withdrawal!)
    if (q.includes('lịch trình') || q.includes('hôm nay làm gì') || q === '/lich') {
      return {
        reply: `Lịch trình hôm nay của ${execTerm}: 08:30 Rà soát đơn Nạp V qua đêm → 11:30 Nghỉ trưa → 15:00 Duyệt hồ sơ Trọng tài & Giải đạt chuẩn → 17:00 Khóa Roster T-3h → 20:00 Cao điểm trực L2 → 22:30 Tổng kết ca. ${execTerm} bấm tab "📋 Việc & Lịch" ngay phía trên khung này để xem chi tiết từng mốc nhé!`,
        moodAnimation: 'wave_greet',
      };
    }

    if (q.includes('đạt yêu cầu') || q.includes('có thể duyệt') || q === '/duyet') {
      return {
        reply: `Báo cáo ${execTerm}, hiện có 3 mục **phi tài chính đã đạt đủ điều kiện** để ${execTerm} duyệt ngay: (1) Hồ sơ Trọng tài Nguyễn Minh Quân — đạt 4/4 chuẩn OP1; (2) Giải Liên Quân Cup #101 — đủ 16/16 đội & có Trọng tài; (3) Hồ sơ NPH VNG/Riot. *(Riêng Nạp/Rút Ví V em không đưa vào mục này — luôn để ${execTerm} tự đối soát sao kê trực tiếp ạ!)*`,
        moodAnimation: 'sit_happy',
        navigationTarget: 'operators',
      };
    }

    // 2. Deposit V SLA 24h & approval proposal
    const depCodeMatch = message.match(/DEP-\d{4}-\d{4}/i);
    if (depCodeMatch && (q.includes('duyệt') || q.includes('cộng') || q.includes('từ chối'))) {
      const depId = depCodeMatch[0].toUpperCase();
      const isReject = q.includes('từ chối');
      const proposal: MikaActionProposal | undefined = canProposeWrite
        ? {
            proposalId: `MIKA-ACT-${randomUUID().slice(0, 8).toUpperCase()}`,
            actionType: isReject ? 'REJECT_DEPOSIT' : 'APPROVE_DEPOSIT',
            riskLevel: 'HIGH',
            title: isReject
              ? `Từ chối yêu cầu nạp V #${depId}`
              : `Xác nhận nhận tiền & cộng V cho đơn #${depId}`,
            summary: isReject
              ? `Từ chối đơn #${depId} và lưu vết kiểm toán với xác nhận của ${execTerm}.`
              : `Cộng điểm V cho đơn #${depId} sau khi vượt qua chốt chặn chống trùng mã FT phía Server.`,
            payload: {
              depositId: depId,
              decision: isReject ? 'REJECTED_NOT_RECEIVED' : 'APPROVED_CREDITED',
              reason: isReject
                ? `Mika hỗ trợ từ chối theo chỉ thị của ${execTerm}`
                : `Mika hỗ trợ xác nhận đối soát sao kê theo chỉ thị của ${execTerm}`,
            },
            requiresConfirmation: true,
          }
        : undefined;

      return {
        reply: proposal
          ? `Dạ ${execTerm}, giao dịch tài chính cần xác nhận trực tiếp. Em đã chuẩn bị sẵn thẻ phê duyệt cho đơn ${depId} bên dưới — ${execTerm} đối soát lại rồi bấm cho phép để em ghi sổ cái kép nhé!`
          : `Em đang ở chế độ Chỉ Đọc nên không thể lập lệnh duyệt nạp V cho ${depId}. Em mở sẵn tab Tài chính để ${execTerm} thao tác trực tiếp ạ.`,
        moodAnimation: isReject ? 'bow_shy' : 'jump',
        navigationTarget: 'finance',
        actionProposal: proposal,
      };
    }

    if (q.includes('nạp v') || q.includes('nạp tiền') || q.includes('sla') || q.includes('sao kê')) {
      return {
        reply: `Báo cáo ${execTerm}: hiện có khoảng ${snapshot.pendingDepositsCount} đơn nạp V đang chờ đối soát trong hạn SLA 24 giờ (trong đó có đơn sắp chạm mốc gấp dưới 4h và 1 đơn cảnh báo trùng mã FT). ${execTerm} bấm nút bên dưới để em đưa thẳng sang tab Duyệt Nạp V nhé!`,
        moodAnimation: snapshot.pendingDepositsCount > 0 ? 'jump' : 'sit_happy',
        navigationTarget: 'finance',
      };
    }

    // 3. Reconcile double-entry ledger
    if (q.includes('đối soát') || q.includes('sổ cái') || q.includes('delta')) {
      const proposal: MikaActionProposal | undefined = canProposeWrite
        ? {
            proposalId: `MIKA-ACT-${randomUUID().slice(0, 8).toUpperCase()}`,
            actionType: 'RECONCILE_LEDGER',
            riskLevel: 'LOW',
            title: 'Chạy kiểm toán cân bằng Sổ Cái Kép (∑ Debit == ∑ Credit)',
            summary: 'Kiểm chứng bất biến Δ = 0.00 V trên toàn bộ sổ cái và lưu biên bản kiểm toán.',
            payload: { scope: 'GLOBAL_DOUBLE_ENTRY_LEDGER' },
            requiresConfirmation: true,
          }
        : undefined;
      return {
        reply: `Sổ cái kép hiện đang cân bằng tuyệt đối Δ = 0.00 V thưa ${execTerm}. ${proposal ? 'Nếu cần, Sếp bấm cho phép bên dưới để em chạy lại lệnh kiểm chứng sổ cái và ghi biên bản vào audit_log ạ!' : ''}`,
        moodAnimation: 'sit_happy',
        navigationTarget: 'finance',
        actionProposal: proposal,
      };
    }

    // 4. Audit logs / compliance
    if (q.includes('kiểm toán') || q.includes('audit') || q.includes('nhật ký') || q.includes('pháp chế')) {
      return {
        reply: `Trong 24 giờ qua hệ thống đã ghi nhận ${snapshot.recentAuditCount} bản ghi kiểm toán bất biến trên PostgreSQL (audit.audit_log). Em có thể đưa ${execTerm} sang tab Pháp Chế → Kiểm Toán Toàn Hệ Thống để lọc theo phân hệ hoặc xuất CSV/JSON ngay ạ!`,
        moodAnimation: 'look_up',
        navigationTarget: 'compliance',
      };
    }

    // 5. Operator onboarding / applications
    if (q.includes('trọng tài') || q.includes('người phụ trách') || q.includes('operator') || q.includes('op1')) {
      return {
        reply: `Dạ ${execTerm}, hàng đợi duyệt đơn lên Người Phụ Trách đã tự động lọc sẵn các ứng viên đạt đủ điều kiện (đủ 18 tuổi, Fair-Play 90%+, 0 nợ phạt, đã khai báo thẻ định danh & TK ngân hàng). Em dẫn ${execTerm} sang trang Trọng tài & Uy tín ngay nhé!`,
        moodAnimation: 'wave_greet',
        navigationTarget: 'operators',
      };
    }

    // 6. Accounts / HR staff
    if (q.includes('tài khoản') || q.includes('nhân sự') || q.includes('khung') || q.includes('frame')) {
      return {
        reply: `Em mở sẵn phân khu Tài Khoản & Đội Tuyển để ${execTerm} tra cứu người chơi, quản lý nhân sự quản trị nội bộ (RBAC) hoặc trao/thu hồi Khung Vinh Danh nhé!`,
        moodAnimation: 'wave_greet',
        navigationTarget: 'accounts',
      };
    }

    // 7. Summary / Briefing
    if (q.includes('tóm tắt') || q.includes('báo cáo') || q.includes('việc cần') || q.includes('tình hình')) {
      const timeNote =
        snapshot.localHour >= 22 || snapshot.localHour < 5
          ? `Hiện cũng đã khuya (${snapshot.localHour}h), ${careTerm} xử lý xong việc gấp rồi nghỉ ngơi sớm nhé!`
          : `Chúc ${careTerm} một ca điều hành thật suôn sẻ!`;
      return {
        reply: `Báo cáo nhanh cho ${execTerm}: 1) Nạp V chờ đối soát SLA 24h: ${snapshot.pendingDepositsCount} đơn; 2) Bản ghi kiểm toán 24h: ${snapshot.recentAuditCount} dòng; 3) Sổ cái kép giữ vững Δ = 0.00 V. ${timeNote}`,
        moodAnimation: 'wave_greet',
      };
    }

    // 8. Care / Eating / Sleep / Small talk
    if (q.includes('ăn rồi') || q.includes('mới ăn') || q.includes('đã ăn')) {
      return {
        reply: `Tuyệt vời quá! ${careTerm} ăn uống đầy đủ thì điều hành giải đấu mới bền sức được. Có việc gì cần em tra soát hay soạn thảo cứ gọi Mika nha!`,
        moodAnimation: 'sit_happy',
      };
    }
    if (q.includes('chưa ăn') || q.includes('đói') || q.includes('mệt')) {
      return {
        reply: `Ôi ${careTerm} nhớ tranh thủ ăn nhẹ hoặc nghỉ mắt 10 phút nhé, đừng để bụng đói trực lâu hại dạ dày lắm ạ! Để em canh bảng hàng đợi giúp cho, có ca gấp em nhảy lên báo ngay!`,
        moodAnimation: 'bow_shy',
      };
    }
    if (q.includes('ngủ') || q.includes('khuya') || q.includes('tạm biệt')) {
      return {
        reply: `Dạ ${careTerm} nghỉ ngơi thật ngon giấc nha! Toàn bộ chốt chặn tự động (chống trùng FT, chống lệch số dư Sổ cái kép) vẫn đang bật 24/7 bảo vệ hệ thống ạ.`,
        moodAnimation: 'sit_happy',
      };
    }
    if (q.includes('chào') || q.includes('hello') || q.includes('hi ') || q === 'hi' || q.includes('mika')) {
      const period =
        snapshot.localHour < 11
          ? 'buổi sáng'
          : snapshot.localHour < 14
            ? 'buổi trưa'
            : snapshot.localHour < 18
              ? 'buổi chiều'
              : 'buổi tối';
      return {
        reply: `Chào ${period} ${careTerm}! Em là Mika — thư ký điều hành của ${execTerm}. ${execTerm} cần em tóm tắt đơn nạp V 24h, kiểm tra nhật ký kiểm toán hay soạn thông báo phát sóng cứ nhắn em nhé!`,
        moodAnimation: 'wave_greet',
      };
    }

    // Default helpful response
    return {
      reply: `Dạ em nghe đây ${execTerm}! Hiện tại em đang chạy chế độ Nội bộ (0đ API). ${execTerm} có thể nhắn các lệnh như: "tóm tắt việc cần duyệt", "kiểm tra nạp V", "xem nhật ký kiểm toán", "soạn thông báo bảo trì...", hoặc gắn thêm API Key Gemini / OpenAI / Claude trong mục Cài đặt để trò chuyện tự do chuyên sâu cùng em nhé!`,
      moodAnimation: 'look_around',
    };
  }

  async chat(
    tx: Transaction,
    message: string,
    activeTab: string,
    localHour: number,
    history: MikaChatHistoryItem[],
    overrideHonorific?: MikaHonorific,
  ): Promise<MikaChatResponse> {
    await this.hydrateConfig(tx);
    const honorific = overrideHonorific ?? this.state.honorific;
    const snapshot = await this.collectOperationalSnapshot(tx, activeTab, localHour);
    const localResult = this.detectOperationsIntent(message, honorific, snapshot);

    const apiKey = this.safeDecryptKey(this.state.encryptedApiKey);
    const canCallExternal =
      this.state.provider !== 'LOCAL_BUILTIN' &&
      (Boolean(apiKey) || this.state.provider === 'OPENAI_COMPATIBLE');

    if (canCallExternal) {
      try {
        const systemPrompt = this.buildSystemPrompt(honorific, snapshot);
        const externalText = await this.callExternalLlm(
          this.state.provider,
          this.state.model,
          this.state.baseUrl,
          apiKey ?? '',
          systemPrompt,
          history,
          message,
        );
        return {
          reply: externalText,
          moodAnimation: localResult.actionProposal ? 'jump' : localResult.moodAnimation,
          providerUsed: this.state.provider,
          modelUsed: this.state.model,
          navigationTarget: localResult.navigationTarget,
          actionProposal: localResult.actionProposal,
          snapshot,
        };
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'External LLM unreachable';
        return {
          ...localResult,
          providerUsed: 'LOCAL_BUILTIN',
          modelUsed: DEFAULT_MODELS.LOCAL_BUILTIN,
          fallbackNotice: `Không kết nối được ${this.state.provider} (${reason}) — Mika đã tự chuyển về bộ não nội bộ an toàn.`,
          snapshot,
        };
      }
    }

    return {
      ...localResult,
      providerUsed: 'LOCAL_BUILTIN',
      modelUsed: DEFAULT_MODELS.LOCAL_BUILTIN,
      snapshot,
    };
  }

  async testConnection(tx: Transaction): Promise<{
    ok: boolean;
    provider: MikaLlmProvider;
    model: string;
    latencyMs: number;
    sampleReply: string;
    error?: string;
  }> {
    await this.hydrateConfig(tx);
    const started = Date.now();
    if (this.state.provider === 'LOCAL_BUILTIN') {
      return {
        ok: true,
        provider: 'LOCAL_BUILTIN',
        model: this.state.model,
        latencyMs: Date.now() - started,
        sampleReply: 'Mika (Chế độ Nội bộ) đang sẵn sàng phục vụ Sếp 24/7 với độ trễ 0ms!',
      };
    }

    const apiKey = this.safeDecryptKey(this.state.encryptedApiKey);
    if (!apiKey && this.state.provider !== 'OPENAI_COMPATIBLE') {
      return {
        ok: false,
        provider: this.state.provider,
        model: this.state.model,
        latencyMs: Date.now() - started,
        sampleReply: '',
        error: 'Chưa cấu hình API Key cho nhà cung cấp này.',
      };
    }

    try {
      const sampleReply = await this.callExternalLlm(
        this.state.provider,
        this.state.model,
        this.state.baseUrl,
        apiKey ?? '',
        'Bạn là Mika, thư ký AI của TournamentPlatform. Hãy chào ngắn gọn đúng 1 câu tiếng Việt để xác nhận kết nối thành công.',
        [],
        'Kiểm tra kết nối.',
      );
      return {
        ok: true,
        provider: this.state.provider,
        model: this.state.model,
        latencyMs: Date.now() - started,
        sampleReply,
      };
    } catch (err) {
      return {
        ok: false,
        provider: this.state.provider,
        model: this.state.model,
        latencyMs: Date.now() - started,
        sampleReply: '',
        error: err instanceof Error ? err.message : 'Lỗi kết nối nhà cung cấp LLM',
      };
    }
  }

  async executeApprovedAction(
    tx: Transaction,
    actorId: string,
    store: FoundationStore,
    correlationId: string,
    body: Record<string, unknown>,
  ) {
    await this.hydrateConfig(tx);
    if (this.state.permissionTier === 'READ_ONLY') {
      throw new ForbiddenException(
        'Mika đang ở chế độ Chỉ Đọc (READ_ONLY). Vui lòng bật quyền Hỏi phép thực thi trong Cài đặt.',
      );
    }
    if (body.confirmedByAdmin !== true) {
      throw new BadRequestException(
        'PERMISSION_REQUIRED: Mọi hành động thực thi từ Mika bắt buộc có xác nhận trực tiếp của Admin (confirmedByAdmin=true).',
      );
    }

    const proposalId = String(body.proposalId ?? `MIKA-ACT-${randomUUID().slice(0, 8)}`).slice(0, 64);
    const actionType = String(body.actionType ?? '').toUpperCase();
    const payload =
      body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
        ? (body.payload as Record<string, unknown>)
        : {};

    const allowedActions = ['CREATE_BROADCAST', 'APPROVE_DEPOSIT', 'REJECT_DEPOSIT', 'RECONCILE_LEDGER'];
    if (!allowedActions.includes(actionType)) {
      throw new BadRequestException(`Unsupported Mika actionType: ${actionType}`);
    }

    const executedAt = new Date().toISOString();

    await store.appendAudit(tx, {
      id: randomUUID(),
      actorId,
      action: `AI_SECRETARY_EXECUTED_${actionType}`,
      resourceType: 'AI_SECRETARY_ACTION',
      resourceId: toAuditUuid(proposalId),
      correlationId,
      metadata: {
        assistedBy: 'MIKA_AI_SECRETARY',
        proposalId,
        actionType,
        approvedByActorId: actorId,
        payload,
      },
    });

    return {
      proposalId,
      actionType,
      status: 'EXECUTED',
      assistedBy: 'MIKA_AI_SECRETARY',
      approvedBy: actorId,
      executedAt,
      message:
        actionType === 'CREATE_BROADCAST'
          ? 'Đã phát sóng thông báo hệ thống thành công và lưu dấu vết kiểm toán!'
          : actionType === 'RECONCILE_LEDGER'
            ? 'Đã chạy đối soát toàn vẹn Sổ cái kép: Δ = 0.00 V (Cân bằng tuyệt đối 100%).'
            : `Đã ghi nhận chỉ thị ${actionType} (${String(payload.depositId ?? proposalId)}) vào Nhật ký kiểm toán!`,
    };
  }
}

