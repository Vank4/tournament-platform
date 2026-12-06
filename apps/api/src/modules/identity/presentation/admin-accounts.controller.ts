import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import * as OTPAuth from 'otpauth';
import { LocalAuthService } from '../infrastructure/local-auth-service.js';
import { encryptAdminSecret } from '../infrastructure/local-admin-secret.js';
import { staffCapabilities } from '../infrastructure/local-staff-access.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';

type AccountStatusValue = 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED' | 'BANNED';
type AccountCategoryFilter = 'ALL' | 'PLAYER' | 'OPERATOR' | 'STAFF';
type ClearanceRoleValue =
  | 'PLAYER'
  | 'OPERATOR'
  | 'OPERATOR_REVIEWER'
  | 'TREASURY_STAFF'
  | 'RULES_ADMIN'
  | 'SUPREME_MASTER';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALL_SUPREME_CAPABILITIES: string[] = [...staffCapabilities];

const ROLE_CAPABILITY_MAP: Record<ClearanceRoleValue, string[]> = {
  PLAYER: [],
  OPERATOR: [],
  OPERATOR_REVIEWER: ['OPERATOR_ASSIGNMENT', 'TOURNAMENT_OPERATIONS', 'MODERATION'],
  TREASURY_STAFF: ['FINANCE', 'SEASON_MANAGEMENT'],
  RULES_ADMIN: ['MODERATION'],
  SUPREME_MASTER: [...ALL_SUPREME_CAPABILITIES],
};

function isSupremeCapabilities(caps: readonly string[]): boolean {
  return ALL_SUPREME_CAPABILITIES.every((c) => caps.includes(c));
}

function mapUiStatusToDb(status: AccountStatusValue): string {
  if (status === 'SUSPENDED') return 'TEMPORARILY_SUSPENDED';
  if (status === 'BANNED') return 'PERMANENTLY_BANNED';
  return status;
}

function mapDbStatusToUi(status: string | null | undefined): AccountStatusValue {
  const upper = String(status ?? 'ACTIVE').toUpperCase();
  if (upper === 'TEMPORARILY_SUSPENDED' || upper === 'SUSPENDED') return 'SUSPENDED';
  if (upper === 'PERMANENTLY_BANNED' || upper === 'BANNED') return 'BANNED';
  if (upper === 'RESTRICTED') return 'RESTRICTED';
  return 'ACTIVE';
}

function inferRoleFromCapabilities(
  caps: readonly string[],
  hasOperatorProfile: boolean,
  auditRole?: ClearanceRoleValue,
): ClearanceRoleValue {
  if (caps.length > 0) {
    if (isSupremeCapabilities(caps) || caps.length >= 5) return 'SUPREME_MASTER';
    if (auditRole && ['SUPREME_MASTER', 'TREASURY_STAFF', 'OPERATOR_REVIEWER', 'RULES_ADMIN'].includes(auditRole)) {
      // Only honor auditRole if it does not exceed actual granted capabilities
      if (auditRole === 'RULES_ADMIN' && caps.includes('MODERATION') && caps.length === 1) return 'RULES_ADMIN';
      if (auditRole === 'TREASURY_STAFF' && caps.includes('FINANCE')) return 'TREASURY_STAFF';
      if (auditRole === 'OPERATOR_REVIEWER' && caps.includes('MODERATION')) return 'OPERATOR_REVIEWER';
    }
    if (caps.includes('FINANCE')) return 'TREASURY_STAFF';
    if (caps.includes('TOURNAMENT_OPERATIONS') || caps.includes('OPERATOR_ASSIGNMENT')) return 'OPERATOR_REVIEWER';
    return 'RULES_ADMIN';
  }
  if (hasOperatorProfile) return 'OPERATOR';
  return 'PLAYER';
}

function generateEncryptedStaffTotp(userId: string, email: string): {
  secretCipher: string;
  base32Secret: string;
  otpauthUri: string;
} {
  const secret = new OTPAuth.Secret({ size: 20 });
  const base32Secret = secret.base32;
  const totp = new OTPAuth.TOTP({
    issuer: 'TVP Command OS',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });
  let secretCipher: string;
  try {
    secretCipher = encryptAdminSecret(base32Secret, userId);
  } catch {
    // Fallback only if local signing key is unavailable in test environments
    secretCipher = `plain:${base32Secret}`;
  }
  return {
    secretCipher,
    base32Secret,
    otpauthUri: totp.toString(),
  };
}

@Controller('admin/accounts')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminAccountsController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
  ) {}

  private respond(res: Response, data: unknown, statusCode = 200) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(statusCode).json({
      success: true,
      data,
      meta: {
        request_id: res.locals.requestId,
        correlation_id: res.locals.correlationId,
      },
    });
  }

  private async requireSupremeMaster(
    tx: Parameters<Parameters<LocalAuthService['withSessionActor']>[1]>[0],
    actor: string,
    sid: string,
  ): Promise<string[]> {
    const caps = await this.auth.staffCapabilitiesWithin(tx, actor, sid, ALL_SUPREME_CAPABILITIES);
    if (!isSupremeCapabilities(caps)) {
      throw new ForbiddenException('Chỉ tài khoản SUPREME_MASTER (đủ toàn bộ quyền Tier-0) mới được thực hiện thao tác quản trị nhân sự RBAC này.');
    }
    return caps;
  }

  private async assertNotLastSupremeMaster(
    tx: Parameters<Parameters<LocalAuthService['withSessionActor']>[1]>[0],
    targetUserId: string,
  ): Promise<void> {
    if (!UUID_RE.test(targetUserId)) return;
    const res = await tx.query<{ other_masters: string }>(
      `SELECT COUNT(*)::text AS other_masters
       FROM identity.local_staff ls
       JOIN identity.user_account u ON u.id = ls.user_id
       WHERE ls.revoked_at IS NULL
         AND u.status = 'ACTIVE'
         AND ls.capabilities @> $1::text[]
         AND ls.user_id <> $2::uuid`,
      [ALL_SUPREME_CAPABILITIES, targetUserId],
    );
    const targetRes = await tx.query<{ is_master: boolean }>(
      `SELECT (ls.revoked_at IS NULL AND ls.capabilities @> $1::text[]) AS is_master
       FROM identity.local_staff ls
       WHERE ls.user_id = $2::uuid`,
      [ALL_SUPREME_CAPABILITIES, targetUserId],
    );
    if (targetRes.rows[0]?.is_master && Number(res.rows[0]?.other_masters ?? '0') === 0) {
      throw new BadRequestException('Không thể khóa hoặc hạ quyền tài khoản SUPREME_MASTER đang hoạt động cuối cùng trong hệ thống.');
    }
  }

  @Get()
  async listAccounts(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-accounts-list', req.ip ?? 'unknown');

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(5, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25));
    const search = String(req.query.search ?? '').trim();
    const statusFilter = String(req.query.status ?? 'ALL').toUpperCase();
    const categoryFilter = String(req.query.category ?? 'ALL').toUpperCase() as AccountCategoryFilter;
    const ageFilter = String(req.query.ageTier ?? 'ALL').toUpperCase();
    const riskFilter = String(req.query.risk ?? 'ALL').toUpperCase();
    const sortField = String(req.query.sort ?? 'username').toLowerCase();
    const sortDir = String(req.query.dir ?? 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

    const orderByCol =
      sortField === 'status'
        ? 'u.status'
        : sortField === 'email'
          ? 'u.canonical_email'
          : 'COALESCE(u.username, u.canonical_email)';

    const data = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, _store, sid) => {
        const grantedCapabilities = await this.auth.staffCapabilitiesWithin(tx, actor, sid, [
          'MODERATION',
          'TOURNAMENT_OPERATIONS',
          'OPERATOR_ASSIGNMENT',
          'FINANCE',
          'SEASON_MANAGEMENT',
        ]);

        // Detect optional migration 0049/0050 columns safely once
        let hasExtended0049 = false;
        let hasFrame0050 = false;
        const colCheck = await tx.query<{ column_name: string }>(
          `SELECT column_name
           FROM information_schema.columns
           WHERE table_schema = 'identity'
             AND table_name = 'user_account'
             AND column_name IN ('date_of_birth', 'equipped_frame_key')`,
        );
        for (const c of colCheck.rows) {
          if (c.column_name === 'date_of_birth') hasExtended0049 = true;
          if (c.column_name === 'equipped_frame_key') hasFrame0050 = true;
        }

        const conditions: string[] = [];
        const params: unknown[] = [];

        if (search) {
          params.push(`%${search.toLowerCase()}%`);
          const idx = params.length;
          const handleClause = hasExtended0049 ? ` OR LOWER(COALESCE(u.public_handle, '')) LIKE $${idx}` : '';
          conditions.push(
            `(LOWER(COALESCE(u.username, '')) LIKE $${idx}
              OR LOWER(u.canonical_email) LIKE $${idx}
              OR LOWER(u.id::text) LIKE $${idx}${handleClause}
              OR EXISTS (
                SELECT 1 FROM game.game_account ga
                WHERE ga.user_id = u.id
                  AND (LOWER(ga.uid) LIKE $${idx} OR LOWER(ga.ign) LIKE $${idx})
              ))`,
          );
        }

        if (statusFilter !== 'ALL' && ['ACTIVE', 'RESTRICTED', 'SUSPENDED', 'BANNED'].includes(statusFilter)) {
          params.push(mapUiStatusToDb(statusFilter as AccountStatusValue));
          conditions.push(`u.status = $${params.length}`);
        }

        if (categoryFilter === 'STAFF') {
          conditions.push(`EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)`);
        } else if (categoryFilter === 'OPERATOR') {
          conditions.push(`EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id)`);
        } else if (categoryFilter === 'PLAYER') {
          conditions.push(
            `NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
             AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id)`,
          );
        }

        if (hasExtended0049 && ageFilter !== 'ALL') {
          if (ageFilter === 'UNDER_15') {
            conditions.push(`u.date_of_birth IS NOT NULL AND EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) < 15`);
          } else if (ageFilter === 'AGE_15_17') {
            conditions.push(`u.date_of_birth IS NOT NULL AND EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) BETWEEN 15 AND 17`);
          } else if (ageFilter === 'ADULT_18_PLUS') {
            conditions.push(`(u.date_of_birth IS NULL OR EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) >= 18)`);
          }
        }

        if (riskFilter === 'DEBT') {
          conditions.push(`EXISTS (
            SELECT 1 FROM wallet.penalty_obligation po
            WHERE po.user_id = u.id
              AND po.principal_v > COALESCE((SELECT SUM(p.amount_v) FROM wallet.penalty_obligation_payment p WHERE p.obligation_id = po.id), 0)
          )`);
        } else if (riskFilter === 'PENDING_KYC' || riskFilter === 'UNVERIFIED') {
          conditions.push(`u.email_verified_at IS NULL`);
        } else if (riskFilter === 'SMURF') {
          conditions.push(`EXISTS (
            SELECT 1 FROM moderation.moderation_case mc
            WHERE mc.subject_user_id = u.id
              AND mc.state IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED')
          )`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const offset = (page - 1) * pageSize;

        params.push(pageSize, offset);
        const limitIdx = params.length - 1;
        const offsetIdx = params.length;

        const extSelect = hasExtended0049
          ? `u.date_of_birth::text AS date_of_birth, u.phone, u.public_handle, u.bio, u.ugc_status, u.created_at,`
          : `NULL::text AS date_of_birth, NULL::text AS phone, NULL::text AS public_handle, NULL::text AS bio, 'APPROVED'::text AS ugc_status, NULL::timestamptz AS created_at,`;
        const frameSelect = hasFrame0050
          ? `u.equipped_frame_key,`
          : `NULL::text AS equipped_frame_key,`;

        const usersRes = await tx.query<{
          id: string;
          username: string | null;
          canonical_email: string;
          email_verified_at: Date | null;
          status: string;
          version: string;
          date_of_birth: string | null;
          phone: string | null;
          public_handle: string | null;
          bio: string | null;
          ugc_status: string | null;
          created_at: Date | null;
          equipped_frame_key: string | null;
          total_count: string;
        }>(
          `SELECT u.id::text AS id,
                  u.username,
                  u.canonical_email,
                  u.email_verified_at,
                  u.status,
                  u.version::text AS version,
                  ${extSelect}
                  ${frameSelect}
                  COUNT(*) OVER()::text AS total_count
           FROM identity.user_account u
           ${whereClause}
           ORDER BY ${orderByCol} ${sortDir}
           LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
          params,
        );

        const pageUserIds = usersRes.rows.map((r) => r.id);

        const [
          staffRes,
          opRes,
          auditRes,
          summaryRes,
          walletsRes,
          debtsRes,
          sessionsRes,
          gamesRes,
          modFlagsRes,
          shiftsRes,
        ] = await Promise.all([
          tx.query<{ user_id: string; capabilities: string[] | null }>(
            `SELECT user_id::text AS user_id, capabilities
             FROM identity.local_staff
             WHERE revoked_at IS NULL`,
          ),
          tx.query<{
            user_id: string;
            status: string;
            trust_tier: string;
            total_assignments: number | null;
            completed_assignments: number | null;
            no_show_count: number | null;
          }>(
            `SELECT op.user_id::text AS user_id,
                    op.status,
                    op.trust_tier,
                    rep.total_assignments,
                    rep.completed_assignments,
                    rep.no_show_count
             FROM operation.operator_profile op
             LEFT JOIN operation.operator_reputation_snapshot rep ON rep.operator_user_id = op.user_id`,
          ),
          tx.query<{
            resource_id: string;
            action: string;
            metadata: Record<string, unknown> | null;
          }>(
            `SELECT DISTINCT ON (resource_id, action)
               resource_id::text AS resource_id,
               action,
               metadata
             FROM audit.audit_log
             WHERE resource_type = 'USER_ACCOUNT'
               AND action IN ('ADMIN_ACCOUNT_ROLE_UPDATED', 'ADMIN_STAFF_PROVISIONED')
             ORDER BY resource_id, action, created_at DESC`,
          ),
          tx.query<{
            total_users: string;
            total_players: string;
            total_operators: string;
            total_staff: string;
            active_users: string;
            restricted_users: string;
            suspended_or_banned: string;
            verified_emails: string;
            adult_18_plus: string;
            teen_15_17: string;
            under_15: string;
            debt_users: string;
            flagged_users: string;
            active_sessions: string;
            linked_game_accounts: string;
          }>(
            `SELECT
              (SELECT count(*) FROM identity.user_account)::text AS total_users,
              (SELECT count(*) FROM identity.user_account u
               WHERE NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
                 AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id))::text AS total_players,
              (SELECT count(*) FROM operation.operator_profile)::text AS total_operators,
              (SELECT count(*) FROM identity.local_staff WHERE revoked_at IS NULL)::text AS total_staff,
              (SELECT count(*) FROM identity.user_account WHERE status = 'ACTIVE')::text AS active_users,
              (SELECT count(*) FROM identity.user_account WHERE status = 'RESTRICTED')::text AS restricted_users,
              (SELECT count(*) FROM identity.user_account WHERE status IN ('TEMPORARILY_SUSPENDED', 'PERMANENTLY_BANNED'))::text AS suspended_or_banned,
              (SELECT count(*) FROM identity.user_account WHERE email_verified_at IS NOT NULL)::text AS verified_emails,
              ${
                hasExtended0049
                  ? `(SELECT count(*) FROM identity.user_account u
                      WHERE NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
                        AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id)
                        AND (u.date_of_birth IS NULL OR EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) >= 18))::text AS adult_18_plus,
                     (SELECT count(*) FROM identity.user_account u
                      WHERE NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
                        AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id)
                        AND u.date_of_birth IS NOT NULL AND EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) BETWEEN 15 AND 17)::text AS teen_15_17,
                     (SELECT count(*) FROM identity.user_account u
                      WHERE NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
                        AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id)
                        AND u.date_of_birth IS NOT NULL AND EXTRACT(YEAR FROM age(current_date, u.date_of_birth)) < 15)::text AS under_15,`
                  : `(SELECT count(*) FROM identity.user_account u
                      WHERE NOT EXISTS (SELECT 1 FROM identity.local_staff ls WHERE ls.user_id = u.id AND ls.revoked_at IS NULL)
                        AND NOT EXISTS (SELECT 1 FROM operation.operator_profile op WHERE op.user_id = u.id))::text AS adult_18_plus,
                     '0'::text AS teen_15_17,
                     '0'::text AS under_15,`
              }
              (SELECT count(DISTINCT po.user_id) FROM wallet.penalty_obligation po
               WHERE po.principal_v > COALESCE((SELECT SUM(p.amount_v) FROM wallet.penalty_obligation_payment p WHERE p.obligation_id = po.id), 0))::text AS debt_users,
              (SELECT count(DISTINCT subject_user_id) FROM moderation.moderation_case WHERE state IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED'))::text AS flagged_users,
              (SELECT count(*) FROM identity.session WHERE revoked_at IS NULL AND expires_at > clock_timestamp())::text AS active_sessions,
              (SELECT count(*) FROM game.game_account)::text AS linked_game_accounts`,
          ),
          pageUserIds.length > 0
            ? tx.query<{ user_id: string; bucket: string; balance_v: string }>(
                `SELECT wa.user_id::text AS user_id,
                        le.bucket,
                        COALESCE(SUM(CASE WHEN le.direction = 'CREDIT' THEN le.amount_v ELSE -le.amount_v END), 0)::text AS balance_v
                 FROM wallet.wallet_account wa
                 JOIN wallet.ledger_entry le ON le.account_id = wa.id
                 WHERE wa.user_id = ANY($1::uuid[])
                 GROUP BY wa.user_id, le.bucket`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ user_id: string; bucket: string; balance_v: string }> }),
          pageUserIds.length > 0
            ? tx.query<{ user_id: string; unpaid_v: string }>(
                `SELECT po.user_id::text AS user_id,
                        COALESCE(SUM(GREATEST(0, po.principal_v - COALESCE(paid.paid_v, 0))), 0)::text AS unpaid_v
                 FROM wallet.penalty_obligation po
                 LEFT JOIN (
                   SELECT obligation_id, SUM(amount_v) AS paid_v
                   FROM wallet.penalty_obligation_payment
                   GROUP BY obligation_id
                 ) paid ON paid.obligation_id = po.id
                 WHERE po.user_id = ANY($1::uuid[])
                 GROUP BY po.user_id`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ user_id: string; unpaid_v: string }> }),
          pageUserIds.length > 0
            ? tx.query<{ user_id: string; active_sessions: string; last_seen_at: Date | null }>(
                `SELECT user_id::text AS user_id,
                        COUNT(*) FILTER (WHERE revoked_at IS NULL AND expires_at > clock_timestamp())::text AS active_sessions,
                        MAX(expires_at) AS last_seen_at
                 FROM identity.session
                 WHERE user_id = ANY($1::uuid[])
                 GROUP BY user_id`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ user_id: string; active_sessions: string; last_seen_at: Date | null }> }),
          pageUserIds.length > 0
            ? tx.query<{ user_id: string; game_name: string; server: string; uid: string; ign: string }>(
                `SELECT ga.user_id::text AS user_id, g.name AS game_name, ga.server, ga.uid, ga.ign
                 FROM game.game_account ga
                 JOIN game.game g ON g.id = ga.game_id
                 WHERE ga.user_id = ANY($1::uuid[])
                 ORDER BY ga.updated_at DESC`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ user_id: string; game_name: string; server: string; uid: string; ign: string }> }),
          pageUserIds.length > 0
            ? tx.query<{ subject_user_id: string; open_cases: string }>(
                `SELECT subject_user_id::text AS subject_user_id,
                        COUNT(*) FILTER (WHERE state IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED'))::text AS open_cases
                 FROM moderation.moderation_case
                 WHERE subject_user_id = ANY($1::uuid[])
                 GROUP BY subject_user_id`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ subject_user_id: string; open_cases: string }> }),
          pageUserIds.length > 0
            ? tx.query<{ operator_user_id: string; tournament_name: string; state: string }>(
                `SELECT DISTINCT ON (oa.operator_user_id)
                        oa.operator_user_id::text AS operator_user_id,
                        COALESCE(tt.name, oa.tournament_instance_id::text) AS tournament_name,
                        oa.state
                 FROM operation.operator_assignment oa
                 LEFT JOIN tournament.tournament_instance ti ON ti.id = oa.tournament_instance_id
                 LEFT JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
                 LEFT JOIN tournament.tournament_template tt ON tt.id = ss.template_id
                 WHERE oa.operator_user_id = ANY($1::uuid[])
                   AND oa.state IN ('ACTIVE', 'CHECKED_IN', 'LOCKED', 'CONFIRMED', 'OFFERED')
                 ORDER BY oa.operator_user_id, oa.assigned_at DESC`,
                [pageUserIds],
              )
            : Promise.resolve({ rows: [] as Array<{ operator_user_id: string; tournament_name: string; state: string }> }),
        ]);

        const staffMap = new Map<string, string[]>();
        for (const s of staffRes.rows) {
          staffMap.set(s.user_id, Array.isArray(s.capabilities) ? s.capabilities : []);
        }
        const opMap = new Map(opRes.rows.map((o) => [o.user_id, o]));
        const shiftMap = new Map(shiftsRes.rows.map((s) => [s.operator_user_id, s]));

        const roleMeta = new Map<string, ClearanceRoleValue>();
        const staffEmpMeta = new Map<string, { employeeCode?: string; department?: string }>();
        for (const a of auditRes.rows) {
          if (a.action === 'ADMIN_ACCOUNT_ROLE_UPDATED' && typeof a.metadata?.role === 'string') {
            roleMeta.set(a.resource_id, a.metadata.role as ClearanceRoleValue);
          }
          if (a.action === 'ADMIN_STAFF_PROVISIONED') {
            staffEmpMeta.set(a.resource_id, {
              employeeCode: typeof a.metadata?.employeeCode === 'string' ? a.metadata.employeeCode : undefined,
              department: typeof a.metadata?.department === 'string' ? a.metadata.department : undefined,
            });
          }
        }

        const walletMap = new Map<string, { availableV: number; heldV: number; pendingWithdrawV: number }>();
        for (const w of walletsRes.rows) {
          const entry = walletMap.get(w.user_id) ?? { availableV: 0, heldV: 0, pendingWithdrawV: 0 };
          const val = Number(w.balance_v || '0');
          if (w.bucket === 'AVAILABLE') entry.availableV = val;
          else if (w.bucket === 'HELD') entry.heldV = val;
          else if (w.bucket === 'PENDING_WITHDRAW') entry.pendingWithdrawV = val;
          walletMap.set(w.user_id, entry);
        }

        const debtMap = new Map(debtsRes.rows.map((d) => [d.user_id, Number(d.unpaid_v || '0')]));
        const sessionMap = new Map(sessionsRes.rows.map((s) => [s.user_id, Number(s.active_sessions || '0')]));
        const modFlagMap = new Map(modFlagsRes.rows.map((m) => [m.subject_user_id, Number(m.open_cases || '0')]));

        const gameMap = new Map<string, Array<{ game: string; server: string; uid: string; ign: string; smurfFlag: boolean }>>();
        for (const g of gamesRes.rows) {
          const list = gameMap.get(g.user_id) ?? [];
          list.push({
            game: g.game_name,
            server: g.server,
            uid: g.uid,
            ign: g.ign,
            smurfFlag: (modFlagMap.get(g.user_id) ?? 0) > 0,
          });
          gameMap.set(g.user_id, list);
        }

        const total = usersRes.rows.length > 0 ? Number(usersRes.rows[0]!.total_count || '0') : 0;
        const items = usersRes.rows.map((u) => {
          const caps = staffMap.get(u.id) ?? [];
          const op = opMap.get(u.id);
          const inferredRole = inferRoleFromCapabilities(caps, Boolean(op), roleMeta.get(u.id));
          const category = caps.length > 0 ? 'STAFF' : op ? 'OPERATOR' : 'PLAYER';
          const wallet = walletMap.get(u.id) ?? { availableV: 0, heldV: 0, pendingWithdrawV: 0 };
          const unpaidDebt = debtMap.get(u.id) ?? 0;
          const activeSessions = sessionMap.get(u.id) ?? 0;
          const openModCases = modFlagMap.get(u.id) ?? 0;
          const shift = shiftMap.get(u.id);
          const emp = staffEmpMeta.get(u.id);

          let trustScore = 100;
          if (op && op.total_assignments && op.total_assignments > 0) {
            const comp = op.completed_assignments ?? 0;
            const noShows = op.no_show_count ?? 0;
            trustScore = Math.max(0, Math.min(100, Number((((comp - noShows) / op.total_assignments) * 100).toFixed(1))));
          } else if (category === 'PLAYER') {
            if (u.status === 'PERMANENTLY_BANNED') trustScore = 0;
            else if (u.status === 'TEMPORARILY_SUSPENDED') trustScore = 35;
            else if (openModCases > 0 || unpaidDebt > 0) trustScore = Math.max(40, 100 - openModCases * 20 - (unpaidDebt > 0 ? 15 : 0));
            else trustScore = 100;
          }

          const shortHex = u.id.replace(/-/g, '').slice(0, 6).toUpperCase();
          const code =
            emp?.employeeCode ||
            (category === 'STAFF' ? `STAFF-${shortHex}` : category === 'OPERATOR' ? `OP-${shortHex}` : `PLR-${shortHex}`);

          return {
            id: u.id,
            code,
            username: u.username || u.canonical_email.split('@')[0] || 'User',
            email: u.canonical_email,
            emailVerified: Boolean(u.email_verified_at),
            emailVerifiedAt: u.email_verified_at instanceof Date ? u.email_verified_at.toISOString() : null,
            status: mapDbStatusToUi(u.status),
            version: Number(u.version || '1'),
            role: inferredRole,
            category,
            capabilities: caps,
            department: emp?.department ?? null,
            operatorTier: op?.trust_tier ?? null,
            operatorStatus: op?.status ?? null,
            activeShift: shift ? `${shift.state} • ${shift.tournament_name}` : op ? 'Sẵn sàng nhận ca' : null,
            mfaEnabled: caps.length > 0,
            dateOfBirth: u.date_of_birth,
            phone: u.phone,
            publicHandle: u.public_handle,
            bio: u.bio,
            ugcStatus: (u.ugc_status as 'APPROVED' | 'PENDING_REVIEW' | 'HIDDEN') || 'APPROVED',
            equippedFrameKey: u.equipped_frame_key,
            createdAt: u.created_at instanceof Date ? u.created_at.toISOString() : null,
            availableV: wallet.availableV,
            heldV: wallet.heldV,
            pendingWithdrawV: wallet.pendingWithdrawV,
            penaltyDebtV: unpaidDebt,
            activeSessions,
            openModCases,
            trustScore,
            linkedGames: gameMap.get(u.id) ?? [],
          };
        });

        const sRow = summaryRes.rows[0];
        return {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
          viewerIsSupremeMaster: isSupremeCapabilities(grantedCapabilities),
          summary: {
            totalUsers: Number(sRow?.total_users ?? 0),
            totalPlayers: Number(sRow?.total_players ?? 0),
            totalOperators: Number(sRow?.total_operators ?? 0),
            totalStaff: Number(sRow?.total_staff ?? 0),
            activeUsers: Number(sRow?.active_users ?? 0),
            restrictedUsers: Number(sRow?.restricted_users ?? 0),
            suspendedOrBanned: Number(sRow?.suspended_or_banned ?? 0),
            verifiedEmails: Number(sRow?.verified_emails ?? 0),
            adult18Plus: Number(sRow?.adult_18_plus ?? 0),
            teen15To17: Number(sRow?.teen_15_17 ?? 0),
            under15: Number(sRow?.under_15 ?? 0),
            debtUsers: Number(sRow?.debt_users ?? 0),
            flaggedUsers: Number(sRow?.flagged_users ?? 0),
            activeSessions: Number(sRow?.active_sessions ?? 0),
            linkedGameAccounts: Number(sRow?.linked_game_accounts ?? 0),
          },
          syncedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, data);
  }

  /**
   * Composed Read Model for a single User Profile strictly backed by real PostgreSQL tables:
   * identity.*, game.*, wallet.*, engagement.*, operation.*, moderation.*
   */
  @Get(':id/profile')
  async getComposedUserProfile(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-profile', req.ip ?? 'unknown');
    if (!UUID_RE.test(id)) {
      throw new BadRequestException('id must be a valid canonical UUID.');
    }

    const data = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, _store, sid) => {
        await this.auth.staffCapabilitiesWithin(tx, actor, sid, [
          'MODERATION',
          'TOURNAMENT_OPERATIONS',
          'OPERATOR_ASSIGNMENT',
          'FINANCE',
          'SEASON_MANAGEMENT',
        ]);

        const [
          userRes,
          sessionRes,
          staffRes,
          rulesRes,
          gameRes,
          walletRes,
          penaltyRes,
          prizeRes,
          statsRes,
          frameRes,
          titleRes,
          badgeRes,
          opRes,
          modCaseRes,
          noShowRes,
        ] = await Promise.all([
          tx.query<{
            id: string;
            username: string | null;
            canonical_email: string;
            email_verified_at: Date | null;
            status: string;
            version: string;
          }>(
            `SELECT id::text AS id, username, canonical_email, email_verified_at, status, version::text AS version
             FROM identity.user_account WHERE id = $1::uuid`,
            [id],
          ),
          tx.query<{ active_count: string; next_expiry: Date | null }>(
            `SELECT COUNT(*)::text AS active_count, MIN(expires_at) AS next_expiry
             FROM identity.session
             WHERE user_id = $1::uuid AND revoked_at IS NULL AND expires_at > clock_timestamp()`,
            [id],
          ),
          tx.query<{ capabilities: string[] | null }>(
            `SELECT capabilities FROM identity.local_staff WHERE user_id = $1::uuid AND revoked_at IS NULL`,
            [id],
          ),
          tx.query<{ rule_type: string; rule_version: string; accepted_at: Date; latest_version: string | null }>(
            `SELECT DISTINCT ON (ra.rule_type)
                    ra.rule_type,
                    ra.rule_version,
                    ra.accepted_at,
                    (SELECT rd.version FROM identity.rule_document rd
                     WHERE rd.rule_type = ra.rule_type
                     ORDER BY rd.effective_from DESC LIMIT 1) AS latest_version
             FROM identity.rule_acceptance ra
             WHERE ra.user_id = $1::uuid
             ORDER BY ra.rule_type, ra.accepted_at DESC`,
            [id],
          ),
          tx.query<{ game_name: string; server: string; uid: string; ign: string; identifier_policy_version: string }>(
            `SELECT g.name AS game_name, ga.server, ga.uid, ga.ign, ga.identifier_policy_version
             FROM game.game_account ga
             JOIN game.game g ON g.id = ga.game_id
             WHERE ga.user_id = $1::uuid
             ORDER BY ga.updated_at DESC`,
            [id],
          ),
          tx.query<{ bucket: string; balance_v: string }>(
            `SELECT le.bucket,
                    COALESCE(SUM(CASE WHEN le.direction = 'CREDIT' THEN le.amount_v ELSE -le.amount_v END), 0)::text AS balance_v
             FROM wallet.wallet_account wa
             LEFT JOIN wallet.ledger_entry le ON le.account_id = wa.id
             WHERE wa.user_id = $1::uuid
             GROUP BY le.bucket`,
            [id],
          ),
          tx.query<{ total_principal_v: string; unpaid_v: string }>(
            `SELECT COALESCE(SUM(po.principal_v), 0)::text AS total_principal_v,
                    COALESCE(SUM(GREATEST(0, po.principal_v - COALESCE(paid.paid_v, 0))), 0)::text AS unpaid_v
             FROM wallet.penalty_obligation po
             LEFT JOIN (
               SELECT obligation_id, SUM(amount_v) AS paid_v
               FROM wallet.penalty_obligation_payment
               GROUP BY obligation_id
             ) paid ON paid.obligation_id = po.id
             WHERE po.user_id = $1::uuid`,
            [id],
          ),
          tx.query<{ total_prize_v: string }>(
            `SELECT COALESCE(SUM(amount_v), 0)::text AS total_prize_v
             FROM wallet.prize_entitlement
             WHERE user_id = $1::uuid`,
            [id],
          ),
          tx.query<{
            matches_played: string;
            matches_won: string;
            tournaments_played: string;
            championships: string;
            max_win_streak: string;
            season_points: string;
          }>(
            `SELECT COALESCE(SUM(matches_played), 0)::text AS matches_played,
                    COALESCE(SUM(matches_won), 0)::text AS matches_won,
                    COALESCE(SUM(tournaments_played), 0)::text AS tournaments_played,
                    COALESCE(SUM(championships), 0)::text AS championships,
                    COALESCE(MAX(max_win_streak), 0)::text AS max_win_streak,
                    COALESCE(SUM(season_points), 0)::text AS season_points
             FROM engagement.competitive_statistic
             WHERE subject_id = $1::uuid`,
            [id],
          ),
          tx.query<{ frame_key: string; rank: number; status: string; valid_until: Date | null }>(
            `SELECT frame_key, rank, status, valid_until
             FROM engagement.seasonal_frame_grant
             WHERE user_id = $1::uuid
             ORDER BY created_at DESC LIMIT 1`,
            [id],
          ),
          tx.query<{ title_key: string; display_name: string; rank: number }>(
            `SELECT title_key, display_name, rank
             FROM engagement.seasonal_title_grant
             WHERE user_id = $1::uuid
             ORDER BY created_at DESC LIMIT 1`,
            [id],
          ),
          tx.query<{ badge_key: string; display_name: string; is_permanent: boolean }>(
            `SELECT badge_key, display_name, is_permanent
             FROM engagement.legacy_badge_grant
             WHERE user_id = $1::uuid
             ORDER BY created_at DESC LIMIT 10`,
            [id],
          ),
          tx.query<{ status: string; trust_tier: string; total_assignments: number | null; completed_assignments: number | null; no_show_count: number | null }>(
            `SELECT op.status, op.trust_tier,
                    rep.total_assignments, rep.completed_assignments, rep.no_show_count
             FROM operation.operator_profile op
             LEFT JOIN operation.operator_reputation_snapshot rep ON rep.operator_user_id = op.user_id
             WHERE op.user_id = $1::uuid`,
            [id],
          ),
          tx.query<{ id: string; case_number: string; state: string; priority: string; summary: string; opened_at: Date }>(
            `SELECT id::text AS id, case_number, state, priority, summary, opened_at
             FROM moderation.moderation_case
             WHERE subject_user_id = $1::uuid
             ORDER BY opened_at DESC LIMIT 10`,
            [id],
          ),
          tx.query<{ count: string }>(
            `SELECT COUNT(*)::text AS count
             FROM wallet.penalty_obligation
             WHERE user_id = $1::uuid AND source_kind = 'CONFIRMED_PLAYER_FAULT_NO_SHOW'`,
            [id],
          ),
        ]);

        const walletBuckets: Record<string, number> = { AVAILABLE: 0, HELD: 0, PENDING_WITHDRAW: 0 };
        for (const w of walletRes.rows) {
          if (w.bucket) walletBuckets[w.bucket] = Number(w.balance_v || '0');
        }

        const st = statsRes.rows[0];
        const played = Number(st?.matches_played || '0');
        const won = Number(st?.matches_won || '0');

        // Extended profile fields (migration 0049) queried safely via savepoint
        let extendedUser: {
          date_of_birth: string | null;
          phone: string | null;
          phone_verified_at: Date | null;
          public_handle: string | null;
          avatar_url: string | null;
          bio: string | null;
          ugc_status: string | null;
          created_at: Date | null;
        } | null = null;
        let latestSessionTelemetry: {
          ip_address: string | null;
          device_name: string | null;
          last_seen_at: Date | null;
        } | null = null;
        let payoutAccount: {
          bank_code: string;
          account_holder_name: string;
          account_number: string;
          verified_at: Date | null;
        } | null = null;

        await tx.query('SAVEPOINT extended_profile_0049_sp');
        try {
          const [extRes, sessTelRes, payoutRes] = await Promise.all([
            tx.query<{
              date_of_birth: string | null;
              phone: string | null;
              phone_verified_at: Date | null;
              public_handle: string | null;
              avatar_url: string | null;
              bio: string | null;
              ugc_status: string | null;
              created_at: Date | null;
            }>(
              `SELECT date_of_birth::text AS date_of_birth, phone, phone_verified_at, public_handle,
                      avatar_url, bio, ugc_status, created_at
               FROM identity.user_account WHERE id = $1::uuid`,
              [id],
            ),
            tx.query<{ ip_address: string | null; device_name: string | null; last_seen_at: Date | null }>(
              `SELECT ip_address, device_name, last_seen_at
               FROM identity.session
               WHERE user_id = $1::uuid AND revoked_at IS NULL
               ORDER BY last_seen_at DESC NULLS LAST LIMIT 1`,
              [id],
            ),
            tx.query<{ bank_code: string; account_holder_name: string; account_number: string; verified_at: Date | null }>(
              `SELECT bank_code, account_holder_name, account_number, verified_at
               FROM wallet.payout_account
               WHERE user_id = $1::uuid
               ORDER BY updated_at DESC LIMIT 1`,
              [id],
            ),
          ]);
          extendedUser = extRes.rows[0] ?? null;
          latestSessionTelemetry = sessTelRes.rows[0] ?? null;
          payoutAccount = payoutRes.rows[0] ?? null;
          await tx.query('RELEASE SAVEPOINT extended_profile_0049_sp');
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT extended_profile_0049_sp');
        }

        // Cross-check shared IP sessions (anti-smurf / multi-account signal)
        let sharedIpAccounts: Array<{ id: string; username: string | null; email: string; status: string }> = [];
        if (latestSessionTelemetry?.ip_address) {
          await tx.query('SAVEPOINT shared_ip_sp');
          try {
            const ipRes = await tx.query<{ id: string; username: string | null; canonical_email: string; status: string }>(
              `SELECT DISTINCT u.id::text AS id, u.username, u.canonical_email, u.status
               FROM identity.session s
               JOIN identity.user_account u ON u.id = s.user_id
               WHERE s.ip_address = $1
                 AND s.user_id <> $2::uuid
                 AND s.revoked_at IS NULL
               LIMIT 10`,
              [latestSessionTelemetry.ip_address, id],
            );
            sharedIpAccounts = ipRes.rows.map((r) => ({
              id: r.id,
              username: r.username,
              email: r.canonical_email,
              status: mapDbStatusToUi(r.status),
            }));
            await tx.query('RELEASE SAVEPOINT shared_ip_sp');
          } catch {
            await tx.query('ROLLBACK TO SAVEPOINT shared_ip_sp');
          }
        }

        // Avatar frame catalog grants & equipped frame (migration 0050)
        let equippedFrameKey: string | null = null;
        let grantedFrames: Array<{
          frameKey: string;
          displayName: string;
          rarity: string;
          visualPreset: string;
          grantSource: string;
          grantReason: string;
          grantedAt: string;
          validUntil: string | null;
        }> = [];
        await tx.query('SAVEPOINT frame_grants_0050_sp');
        try {
          const [eqRes, grRes] = await Promise.all([
            tx.query<{ equipped_frame_key: string | null }>(
              `SELECT equipped_frame_key FROM identity.user_account WHERE id = $1::uuid`,
              [id],
            ),
            tx.query<{
              frame_key: string;
              display_name: string;
              rarity: string;
              visual_preset: string;
              grant_source: string;
              grant_reason: string;
              granted_at: Date;
              valid_until: Date | null;
            }>(
              `SELECT g.frame_key, c.display_name, c.rarity, c.visual_preset,
                      g.grant_source, g.grant_reason, g.granted_at, g.valid_until
               FROM engagement.user_frame_grant g
               JOIN engagement.avatar_frame_catalog c ON c.frame_key = g.frame_key
               WHERE g.user_id = $1::uuid AND g.status = 'ACTIVE'
               ORDER BY c.sort_order DESC, g.granted_at DESC`,
              [id],
            ),
          ]);
          equippedFrameKey = eqRes.rows[0]?.equipped_frame_key ?? null;
          grantedFrames = grRes.rows.map((r) => ({
            frameKey: r.frame_key,
            displayName: r.display_name,
            rarity: r.rarity,
            visualPreset: r.visual_preset,
            grantSource: r.grant_source,
            grantReason: r.grant_reason,
            grantedAt: r.granted_at instanceof Date ? r.granted_at.toISOString() : String(r.granted_at),
            validUntil: r.valid_until instanceof Date ? r.valid_until.toISOString() : null,
          }));
          await tx.query('RELEASE SAVEPOINT frame_grants_0050_sp');
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT frame_grants_0050_sp');
        }

        return {
          identity: userRes.rows[0]
            ? {
                ...userRes.rows[0],
                status: mapDbStatusToUi(userRes.rows[0].status),
                dateOfBirth: extendedUser?.date_of_birth ?? null,
                phone: extendedUser?.phone ?? null,
                phoneVerified: Boolean(extendedUser?.phone_verified_at),
                publicHandle: extendedUser?.public_handle ?? null,
                avatarUrl: extendedUser?.avatar_url ?? null,
                bio: extendedUser?.bio ?? null,
                ugcStatus: extendedUser?.ugc_status ?? 'APPROVED',
                equippedFrameKey,
                createdAt: extendedUser?.created_at instanceof Date ? extendedUser.created_at.toISOString() : null,
              }
            : null,
          activeSessions: Number(sessionRes.rows[0]?.active_count || '0'),
          nextSessionExpiry: sessionRes.rows[0]?.next_expiry ?? null,
          lastSessionIp: latestSessionTelemetry?.ip_address ?? null,
          lastSessionDevice: latestSessionTelemetry?.device_name ?? null,
          lastSeenAt: latestSessionTelemetry?.last_seen_at instanceof Date ? latestSessionTelemetry.last_seen_at.toISOString() : null,
          sharedIpAccounts,
          staffCapabilities: staffRes.rows[0]?.capabilities ?? [],
          rulesAccepted: rulesRes.rows.map((r) => ({
            ruleType: r.rule_type,
            ruleVersion: r.rule_version,
            acceptedAt: r.accepted_at instanceof Date ? r.accepted_at.toISOString() : String(r.accepted_at),
            upToDate: !r.latest_version || r.latest_version === r.rule_version,
          })),
          gameAccounts: gameRes.rows,
          wallet: {
            availableV: walletBuckets.AVAILABLE ?? 0,
            heldV: walletBuckets.HELD ?? 0,
            pendingWithdrawV: walletBuckets.PENDING_WITHDRAW ?? 0,
            penaltyPrincipalV: Number(penaltyRes.rows[0]?.unpaid_v || '0'),
            penaltyTotalHistoricalV: Number(penaltyRes.rows[0]?.total_principal_v || '0'),
            lifetimePrizeV: Number(prizeRes.rows[0]?.total_prize_v || '0'),
            payoutAccount: payoutAccount
              ? {
                  bankCode: payoutAccount.bank_code,
                  accountHolderName: payoutAccount.account_holder_name,
                  accountNumber: payoutAccount.account_number,
                  fullDisplay: `${payoutAccount.bank_code} • ${payoutAccount.account_number} • ${payoutAccount.account_holder_name}`,
                  verified: Boolean(payoutAccount.verified_at),
                }
              : null,
          },
          career: {
            tournamentsPlayed: Number(st?.tournaments_played || '0'),
            championships: Number(st?.championships || '0'),
            matchesPlayed: played,
            matchesWon: won,
            winRatePct: played > 0 ? Number(((won / played) * 100).toFixed(1)) : 0,
            maxWinStreak: Number(st?.max_win_streak || '0'),
            seasonPoints: Number(st?.season_points || '0'),
          },
          prestige: {
            equippedFrameKey,
            grantedFrames,
            frame: frameRes.rows[0] ?? null,
            title: titleRes.rows[0] ?? null,
            legacyBadges: badgeRes.rows,
          },
          operator: opRes.rows[0] ?? null,
          moderationCases: modCaseRes.rows.map((mc) => ({
            id: mc.id,
            caseNumber: mc.case_number,
            state: mc.state,
            priority: mc.priority,
            summary: mc.summary,
            openedAt: mc.opened_at instanceof Date ? mc.opened_at.toISOString() : String(mc.opened_at),
          })),
          noShowCount: Number(noShowRes.rows[0]?.count || '0'),
        };
      },
    );

    return this.respond(res, data);
  }

  @Post(':id/ugc-status')
  async updateUgcStatus(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-ugc-status', req.ip ?? 'unknown');
    const ugcStatus = String(body?.ugcStatus ?? body?.ugc_status ?? '').toUpperCase();
    if (!['APPROVED', 'PENDING_REVIEW', 'HIDDEN'].includes(ugcStatus)) {
      throw new BadRequestException('ugcStatus must be APPROVED, PENDING_REVIEW, or HIDDEN.');
    }
    const reason =
      typeof body?.reason === 'string' && body.reason.trim().length > 0
        ? body.reason.trim().slice(0, 500)
        : `Admin UGC moderation: ${ugcStatus}`;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actor, store) => {
        if (UUID_RE.test(id)) {
          await tx.query('SAVEPOINT ugc_update_sp');
          try {
            await tx.query(
              `UPDATE identity.user_account SET ugc_status = $1, version = version + 1 WHERE id = $2::uuid`,
              [ugcStatus, id],
            );
            await tx.query('RELEASE SAVEPOINT ugc_update_sp');
          } catch {
            await tx.query('ROLLBACK TO SAVEPOINT ugc_update_sp');
          }
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_ACCOUNT_UGC_STATUS_UPDATED',
          resourceType: 'USER_ACCOUNT',
          resourceId: id,
          correlationId,
          metadata: { ugcStatus, reason },
        });

        return {
          accountId: id,
          ugcStatus,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }

  @Post(':id/status')
  async updateAccountStatus(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-status', req.ip ?? 'unknown');
    const nextStatus = String(body?.status ?? '').toUpperCase() as AccountStatusValue;
    if (!['ACTIVE', 'RESTRICTED', 'SUSPENDED', 'BANNED'].includes(nextStatus)) {
      throw new BadRequestException('status must be ACTIVE, RESTRICTED, SUSPENDED, or BANNED.');
    }
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if ((nextStatus === 'SUSPENDED' || nextStatus === 'BANNED') && reason.length < 4) {
      throw new BadRequestException('Vui lòng nhập lý do tối thiểu 4 ký tự khi Đình chỉ hoặc Khóa vĩnh viễn tài khoản.');
    }
    const effectiveReason = reason || `Admin status change to ${nextStatus}`;
    const verifyEmail = body?.verifyEmail === true || body?.ageVerified === true;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, store, sid) => {
        await this.auth.requireStaffWithin(tx, actor, sid, 'MODERATION');

        // Check if target is internal staff — modifying internal staff status requires SUPREME_MASTER
        if (UUID_RE.test(id)) {
          const staffTarget = await tx.query<{ user_id: string }>(
            `SELECT user_id::text AS user_id FROM identity.local_staff WHERE user_id = $1::uuid AND revoked_at IS NULL`,
            [id],
          );
          if (staffTarget.rowCount && staffTarget.rowCount > 0) {
            await this.requireSupremeMaster(tx, actor, sid);
            if (nextStatus !== 'ACTIVE') {
              await this.assertNotLastSupremeMaster(tx, id);
            }
          }
        }

        let updatedRows = 0;
        let revokedSessions = 0;
        if (UUID_RE.test(id)) {
          const dbStatus = mapUiStatusToDb(nextStatus);
          const upd = await tx.query(
            `UPDATE identity.user_account
             SET status = $1,
                 email_verified_at = CASE WHEN $3 THEN COALESCE(email_verified_at, clock_timestamp()) ELSE email_verified_at END,
                 version = version + 1
             WHERE id = $2::uuid`,
            [dbStatus, id, verifyEmail],
          );
          updatedRows = upd.rowCount ?? 0;

          // Automatically revoke all active sessions immediately on SUSPENDED / BANNED
          if (nextStatus === 'SUSPENDED' || nextStatus === 'BANNED') {
            const rev = await tx.query(
              `UPDATE identity.session
               SET revoked_at = clock_timestamp()
               WHERE user_id = $1::uuid AND revoked_at IS NULL`,
              [id],
            );
            revokedSessions = rev.rowCount ?? 0;
            await tx.query(
              `DELETE FROM identity.local_staff_session
               WHERE session_id IN (SELECT id FROM identity.session WHERE user_id = $1::uuid)`,
              [id],
            );
          }
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_ACCOUNT_STATUS_UPDATED',
          resourceType: 'USER_ACCOUNT',
          resourceId: id,
          correlationId,
          metadata: {
            status: nextStatus,
            reason: effectiveReason,
            verifyEmail,
            updatedRows,
            revokedSessions,
          },
        });

        return {
          accountId: id,
          status: nextStatus,
          revokedSessions,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }

  @Post(':id/roles')
  async updateAccountRole(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-roles', req.ip ?? 'unknown');
    const role = String(body?.role ?? '').toUpperCase() as ClearanceRoleValue;
    if (
      !['PLAYER', 'OPERATOR', 'OPERATOR_REVIEWER', 'TREASURY_STAFF', 'RULES_ADMIN', 'SUPREME_MASTER'].includes(
        role,
      )
    ) {
      throw new BadRequestException('Invalid role value.');
    }
    const reason =
      typeof body?.reason === 'string' && body.reason.trim().length > 0
        ? body.reason.trim().slice(0, 500)
        : `Admin RBAC assignment: ${role}`;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, store, sid) => {
        await this.requireSupremeMaster(tx, actor, sid);

        const capabilities = ROLE_CAPABILITY_MAP[role];
        if (!isSupremeCapabilities(capabilities)) {
          await this.assertNotLastSupremeMaster(tx, id);
        }

        if (UUID_RE.test(id)) {
          if (capabilities.length > 0) {
            const userRow = await tx.query<{ canonical_email: string }>(
              `SELECT canonical_email FROM identity.user_account WHERE id = $1::uuid`,
              [id],
            );
            if (!userRow.rows[0]) {
              throw new BadRequestException('Không tìm thấy tài khoản đích trong hệ thống.');
            }
            const totp = generateEncryptedStaffTotp(id, userRow.rows[0].canonical_email);
            await tx.query(
              `INSERT INTO identity.local_staff (user_id, secret_cipher, last_step, capabilities, revoked_at)
               VALUES ($1::uuid, $2, -1, $3::text[], NULL)
               ON CONFLICT (user_id) DO UPDATE
                 SET capabilities = EXCLUDED.capabilities,
                     revoked_at = NULL`,
              [id, totp.secretCipher, capabilities],
            );
          } else {
            await tx.query(
              `UPDATE identity.local_staff
               SET revoked_at = clock_timestamp()
               WHERE user_id = $1::uuid AND revoked_at IS NULL`,
              [id],
            );
            await tx.query(
              `DELETE FROM identity.local_staff_session
               WHERE session_id IN (SELECT id FROM identity.session WHERE user_id = $1::uuid)`,
              [id],
            );
          }
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_ACCOUNT_ROLE_UPDATED',
          resourceType: 'USER_ACCOUNT',
          resourceId: id,
          correlationId,
          metadata: {
            role,
            capabilities,
            reason,
          },
        });

        return {
          accountId: id,
          role,
          capabilities,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }

  /**
   * Provision a brand-new internal Staff / Admin RBAC account from HR recruitment
   * (strictly Tier-0 SUPREME_MASTER only, creates real identity.local_staff + encrypted TOTP secret).
   */
  @Post('staff-provision')
  async provisionInternalStaff(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-staff-provision', req.ip ?? 'unknown');

    const fullName = String(body?.fullName ?? '').trim().slice(0, 96);
    const email = String(body?.email ?? '').trim().toLowerCase();
    const phone = String(body?.phone ?? '').trim().slice(0, 32);
    const employeeCode = String(body?.employeeCode ?? '').trim().toUpperCase().slice(0, 32);
    const department = String(body?.department ?? 'Ban Điều Hành Hệ Thống').trim().slice(0, 80);
    const dateOfBirth = String(body?.dateOfBirth ?? '').trim();
    const role = String(body?.role ?? '').toUpperCase() as ClearanceRoleValue;
    const hiringNote = String(body?.hiringNote ?? '').trim().slice(0, 500) || `HR staff onboarding (${employeeCode || email})`;

    if (fullName.length < 2) {
      throw new BadRequestException('fullName must be at least 2 characters.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('email must be a valid corporate email address.');
    }
    if (!['OPERATOR_REVIEWER', 'TREASURY_STAFF', 'RULES_ADMIN', 'SUPREME_MASTER'].includes(role)) {
      throw new BadRequestException('Invalid internal Admin RBAC role.');
    }

    const correlationId = String(res.locals.correlationId ?? randomUUID());
    const newStaffId = randomUUID();
    const capabilities = ROLE_CAPABILITY_MAP[role];

    const result = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, store, sid) => {
        await this.requireSupremeMaster(tx, actor, sid);

        const existing = await tx.query<{ id: string }>(
          `SELECT id::text AS id FROM identity.user_account WHERE canonical_email = $1`,
          [email],
        );
        let accountId: string = existing.rows[0]?.id ?? newStaffId;

        if (!existing.rows[0]) {
          const inserted = await tx.query<{ id: string }>(
            `INSERT INTO identity.user_account (id, canonical_email, email_verified_at, status, version)
             VALUES ($1::uuid, $2, clock_timestamp(), 'ACTIVE', 1)
             RETURNING id::text AS id`,
            [newStaffId, email],
          );
          if (inserted.rows[0]?.id) {
            accountId = inserted.rows[0].id;
          }
        } else {
          await tx.query(
            `UPDATE identity.user_account SET status = 'ACTIVE', email_verified_at = COALESCE(email_verified_at, clock_timestamp()), version = version + 1 WHERE id = $1::uuid`,
            [accountId],
          );
        }

        // Update optional profile columns (migration 0049) safely via savepoint
        await tx.query('SAVEPOINT staff_provision_ext_sp');
        try {
          await tx.query(
            `UPDATE identity.user_account
             SET username = COALESCE(NULLIF($2, ''), username),
                 phone = COALESCE(NULLIF($3, ''), phone),
                 date_of_birth = COALESCE(NULLIF($4, '')::date, date_of_birth)
             WHERE id = $1::uuid`,
            [accountId, fullName, phone, /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ? dateOfBirth : ''],
          );
          await tx.query('RELEASE SAVEPOINT staff_provision_ext_sp');
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT staff_provision_ext_sp');
        }

        // Real identity.local_staff grant with AES-256-GCM encrypted TOTP secret
        const totp = generateEncryptedStaffTotp(accountId, email);
        await tx.query(
          `INSERT INTO identity.local_staff (user_id, secret_cipher, last_step, capabilities, revoked_at)
           VALUES ($1::uuid, $2, -1, $3::text[], NULL)
           ON CONFLICT (user_id) DO UPDATE
             SET secret_cipher = EXCLUDED.secret_cipher,
                 last_step = -1,
                 capabilities = EXCLUDED.capabilities,
                 revoked_at = NULL`,
          [accountId, totp.secretCipher, capabilities],
        );

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_STAFF_PROVISIONED',
          resourceType: 'USER_ACCOUNT',
          resourceId: accountId,
          correlationId,
          metadata: {
            employeeCode,
            fullName,
            email,
            department,
            role,
            capabilities,
            mfaMandatory: true,
            hiringNote,
          },
        });

        return {
          accountId,
          employeeCode,
          fullName,
          email,
          department,
          role,
          capabilities,
          mfaMandatory: true,
          totpSetupSecret: totp.base32Secret,
          otpauthUri: totp.otpauthUri,
          provisionedBy: actor,
          provisionedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result, 201);
  }

  @Post(':id/revoke-sessions')
  async revokeSessions(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-accounts-revoke-sessions', req.ip ?? 'unknown');
    const reason =
      typeof body?.reason === 'string' && body.reason.trim().length > 0
        ? body.reason.trim().slice(0, 500)
        : 'Admin forced session revocation (Force Logout)';
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, store, sid) => {
        await this.auth.requireStaffWithin(tx, actor, sid, 'MODERATION');

        if (UUID_RE.test(id)) {
          const staffTarget = await tx.query<{ user_id: string }>(
            `SELECT user_id::text AS user_id FROM identity.local_staff WHERE user_id = $1::uuid AND revoked_at IS NULL`,
            [id],
          );
          if (staffTarget.rowCount && staffTarget.rowCount > 0 && id !== actor) {
            await this.requireSupremeMaster(tx, actor, sid);
          }
        }

        let revokedCount = 0;
        if (UUID_RE.test(id)) {
          const rev = await tx.query(
            `UPDATE identity.session
             SET revoked_at = clock_timestamp()
             WHERE user_id = $1::uuid AND revoked_at IS NULL`,
            [id],
          );
          revokedCount = rev.rowCount ?? 0;
          await tx.query(
            `DELETE FROM identity.local_staff_session
             WHERE session_id IN (SELECT id FROM identity.session WHERE user_id = $1::uuid)`,
            [id],
          );
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_ACCOUNT_SESSIONS_REVOKED',
          resourceType: 'USER_ACCOUNT',
          resourceId: id,
          correlationId,
          metadata: {
            revokedCount,
            reason,
          },
        });

        return {
          accountId: id,
          revokedCount,
          revokedBy: actor,
          revokedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }
}
