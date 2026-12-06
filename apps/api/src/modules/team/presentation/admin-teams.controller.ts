import {
  BadRequestException,
  Body,
  Controller,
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
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';

type TeamAdminStatus = 'ACTIVE' | 'LOCKED' | 'DISBANDED';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapDbTeamStatusToUi(status: string): 'FORMING' | 'READY' | 'LOCKED' | 'DISBANDED' {
  const upper = String(status ?? 'FORMING').toUpperCase();
  if (upper === 'CANCELLED' || upper === 'EXPIRED' || upper === 'DISBANDED') return 'DISBANDED';
  if (upper === 'LOCKED') return 'LOCKED';
  if (upper === 'READY' || upper === 'ACTIVE') return 'READY';
  return 'FORMING';
}

@Controller('admin/teams')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminTeamsController {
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

  @Get()
  async listTeams(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-teams-list', req.ip ?? 'unknown');

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const pageSize = Math.min(100, Math.max(5, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25));
    const search = String(req.query.search ?? '').trim();
    const tournamentFilter = String(req.query.tournamentId ?? 'ALL').trim();
    const statusFilter = String(req.query.status ?? 'ALL').toUpperCase();
    const offset = (page - 1) * pageSize;

    const data = await this.auth.withSessionActor(
      req.headers.authorization,
      async (tx, actor, _store, sid) => {
        await this.auth.staffCapabilitiesWithin(tx, actor, sid, [
          'TOURNAMENT_OPERATIONS',
          'MODERATION',
          'OPERATOR_ASSIGNMENT',
          'FINANCE',
        ]);

        const conditions: string[] = [];
        const params: unknown[] = [];

        if (search) {
          params.push(`%${search.toLowerCase()}%`);
          const idx = params.length;
          conditions.push(
            `(LOWER(tm.name) LIKE $${idx}
              OR LOWER(tm.id::text) LIKE $${idx}
              OR LOWER(COALESCE(cap.username, cap.canonical_email, '')) LIKE $${idx}
              OR LOWER(COALESCE(tt.name, '')) LIKE $${idx}
              OR LOWER(COALESCE(tt.code, '')) LIKE $${idx})`,
          );
        }

        if (tournamentFilter && tournamentFilter !== 'ALL') {
          params.push(tournamentFilter);
          const idx = params.length;
          conditions.push(`(ti.id::text = $${idx} OR tt.code = $${idx})`);
        }

        if (statusFilter !== 'ALL') {
          if (statusFilter === 'DISBANDED') {
            conditions.push(`tm.status IN ('CANCELLED', 'EXPIRED')`);
          } else if (['FORMING', 'READY', 'LOCKED', 'ACTION_REQUIRED'].includes(statusFilter)) {
            params.push(statusFilter);
            conditions.push(`tm.status = $${params.length}`);
          }
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        params.push(pageSize, offset);
        const limitIdx = params.length - 1;
        const offsetIdx = params.length;

        const [teamsRes, summaryRes, tournamentsRes] = await Promise.all([
          tx.query<{
            id: string;
            queue_id: string;
            instance_id: string | null;
            template_code: string | null;
            tournament_name: string | null;
            game_name: string | null;
            mode_name: string | null;
            name: string;
            captain_user_id: string;
            captain_name: string | null;
            status: string;
            member_count: number;
            max_members: number;
            updated_at: Date;
            held_v: string;
            held_count: string;
            total_count: string;
          }>(
            `SELECT tm.id::text AS id,
                    tm.queue_id::text AS queue_id,
                    ti.id::text AS instance_id,
                    tt.code AS template_code,
                    tt.name AS tournament_name,
                    g.name AS game_name,
                    gm.name AS mode_name,
                    tm.name,
                    tm.captain_user_id::text AS captain_user_id,
                    COALESCE(cap.username, cap.canonical_email) AS captain_name,
                    tm.status,
                    tm.member_count,
                    tm.max_members,
                    tm.updated_at,
                    COALESCE((SELECT SUM(ph.amount_v) FROM wallet.participation_hold ph WHERE ph.team_id = tm.id AND ph.status = 'HELD'), 0)::text AS held_v,
                    COALESCE((SELECT COUNT(*) FROM wallet.participation_hold ph WHERE ph.team_id = tm.id AND ph.status = 'HELD'), 0)::text AS held_count,
                    COUNT(*) OVER()::text AS total_count
             FROM team.tournament_team tm
             LEFT JOIN identity.user_account cap ON cap.id = tm.captain_user_id
             LEFT JOIN tournament.queue q ON q.id = tm.queue_id
             LEFT JOIN tournament.tournament_instance ti ON ti.id = q.instance_id
             LEFT JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
             LEFT JOIN tournament.tournament_template tt ON tt.id = ss.template_id
             LEFT JOIN game.game_mode gm ON gm.id = tt.game_mode_id
             LEFT JOIN game.game g ON g.id = gm.game_id
             ${whereClause}
             ORDER BY tm.updated_at DESC
             LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
            params,
          ),
          tx.query<{
            total_teams: string;
            forming_teams: string;
            ready_teams: string;
            locked_teams: string;
            disbanded_teams: string;
            total_held_v: string;
          }>(
            `SELECT
              COUNT(*)::text AS total_teams,
              COUNT(*) FILTER (WHERE status = 'FORMING')::text AS forming_teams,
              COUNT(*) FILTER (WHERE status = 'READY')::text AS ready_teams,
              COUNT(*) FILTER (WHERE status = 'LOCKED')::text AS locked_teams,
              COUNT(*) FILTER (WHERE status IN ('CANCELLED', 'EXPIRED'))::text AS disbanded_teams,
              COALESCE((SELECT SUM(amount_v) FROM wallet.participation_hold WHERE status = 'HELD'), 0)::text AS total_held_v
             FROM team.tournament_team`,
          ),
          tx.query<{ instance_id: string; template_code: string | null; tournament_name: string | null }>(
            `SELECT DISTINCT ti.id::text AS instance_id, tt.code AS template_code, tt.name AS tournament_name
             FROM team.tournament_team tm
             JOIN tournament.queue q ON q.id = tm.queue_id
             JOIN tournament.tournament_instance ti ON ti.id = q.instance_id
             LEFT JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
             LEFT JOIN tournament.tournament_template tt ON tt.id = ss.template_id
             ORDER BY tt.name ASC NULLS LAST
             LIMIT 50`,
          ),
        ]);

        const teamIds = teamsRes.rows.map((t) => t.id);
        const membersRes =
          teamIds.length > 0
            ? await tx.query<{
                team_id: string;
                user_id: string;
                username: string | null;
                email: string;
                role: 'CAPTAIN' | 'MEMBER';
                user_status: string;
                open_cases: string;
              }>(
                `SELECT m.team_id::text AS team_id,
                        m.user_id::text AS user_id,
                        u.username,
                        u.canonical_email AS email,
                        m.role,
                        u.status AS user_status,
                        (SELECT COUNT(*) FROM moderation.moderation_case mc
                         WHERE mc.subject_user_id = m.user_id AND mc.state IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED'))::text AS open_cases
                 FROM team.tournament_team_member m
                 JOIN identity.user_account u ON u.id = m.user_id
                 WHERE m.team_id = ANY($1::uuid[])
                   AND m.state = 'ACTIVE'
                 ORDER BY CASE WHEN m.role = 'CAPTAIN' THEN 0 ELSE 1 END, m.joined_at ASC`,
                [teamIds],
              )
            : { rows: [] };

        const membersMap = new Map<
          string,
          Array<{ id: string; name: string; role: 'CAPTAIN' | 'MEMBER'; status: string; flagged: boolean }>
        >();
        for (const m of membersRes.rows) {
          const list = membersMap.get(m.team_id) ?? [];
          list.push({
            id: m.user_id,
            name: m.username || m.email.split('@')[0] || 'Player',
            role: m.role,
            status: m.user_status,
            flagged: Number(m.open_cases || '0') > 0 || m.user_status !== 'ACTIVE',
          });
          membersMap.set(m.team_id, list);
        }

        const total = teamsRes.rows.length > 0 ? Number(teamsRes.rows[0]!.total_count || '0') : 0;
        const items = teamsRes.rows.map((t) => {
          const members = membersMap.get(t.id) ?? [];
          const flaggedMembers = members.filter((m) => m.flagged);
          const tag = t.name
            .replace(/[^A-Za-z0-9]/g, '')
            .slice(0, 3)
            .toUpperCase() || 'TVP';
          return {
            id: t.id,
            queueId: t.queue_id,
            tournamentId: t.instance_id || t.queue_id,
            tournamentCode: t.template_code || (t.instance_id ? `INST-${t.instance_id.slice(0, 6).toUpperCase()}` : 'QUEUE'),
            tournamentName: t.tournament_name || 'Giải đấu TVP',
            game: [t.game_name, t.mode_name].filter(Boolean).join(' • ') || 'Esports',
            tag,
            name: t.name,
            captainId: t.captain_user_id,
            captainName: t.captain_name || 'Captain',
            status: mapDbTeamStatusToUi(t.status),
            memberCount: Number(t.member_count ?? members.length),
            maxMembers: Number(t.max_members ?? 5),
            heldV: Number(t.held_v || '0'),
            heldCount: Number(t.held_count || '0'),
            violationFlag:
              flaggedMembers.length > 0
                ? `${flaggedMembers.length} thành viên đang có cờ kiểm duyệt/hạn chế (${flaggedMembers.map((m) => m.name).join(', ')})`
                : undefined,
            members: members.map((m) => ({
              id: m.id,
              name: m.name,
              role: m.id === t.captain_user_id ? ('CAPTAIN' as const) : m.role,
            })),
            updatedAt: t.updated_at instanceof Date ? t.updated_at.toISOString() : String(t.updated_at),
          };
        });

        const s = summaryRes.rows[0];
        return {
          items,
          total,
          page,
          pageSize,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
          tournaments: tournamentsRes.rows.map((tr) => ({
            id: tr.instance_id,
            code: tr.template_code || `INST-${tr.instance_id.slice(0, 6).toUpperCase()}`,
            name: tr.tournament_name || 'Giải đấu',
          })),
          summary: {
            totalTeams: Number(s?.total_teams ?? 0),
            formingTeams: Number(s?.forming_teams ?? 0),
            readyTeams: Number(s?.ready_teams ?? 0),
            lockedTeams: Number(s?.locked_teams ?? 0),
            disbandedTeams: Number(s?.disbanded_teams ?? 0),
            totalHeldV: Number(s?.total_held_v ?? 0),
          },
          syncedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, data);
  }

  @Post(':id/status')
  async updateTeamStatus(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-teams-status', req.ip ?? 'unknown');
    const nextStatus = String(body?.status ?? '').toUpperCase() as TeamAdminStatus;
    if (!['ACTIVE', 'LOCKED', 'DISBANDED'].includes(nextStatus)) {
      throw new BadRequestException('status must be ACTIVE, LOCKED, or DISBANDED.');
    }
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (nextStatus === 'DISBANDED' && reason.length < 4) {
      throw new BadRequestException('Vui lòng nhập lý do tối thiểu 4 ký tự khi giải tán đội thi đấu.');
    }
    const effectiveReason = reason || `Admin team status transition: ${nextStatus}`;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'TOURNAMENT_OPERATIONS',
      async (tx, actor, store) => {
        let activeHoldCount = 0;
        let activeHoldV = 0;

        if (UUID_RE.test(id)) {
          const holdRes = await tx.query<{ cnt: string; total_v: string }>(
            `SELECT COUNT(*)::text AS cnt, COALESCE(SUM(amount_v), 0)::text AS total_v
             FROM wallet.participation_hold
             WHERE team_id = $1::uuid AND status = 'HELD'`,
            [id],
          );
          activeHoldCount = Number(holdRes.rows[0]?.cnt ?? '0');
          activeHoldV = Number(holdRes.rows[0]?.total_v ?? '0');

          const dbStatus = nextStatus === 'DISBANDED' ? 'CANCELLED' : nextStatus === 'LOCKED' ? 'LOCKED' : 'READY';
          await tx.query(
            `UPDATE team.tournament_team
             SET status = $1, revision = revision + 1, updated_at = clock_timestamp()
             WHERE id = $2::uuid`,
            [dbStatus, id],
          );
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_TEAM_STATUS_UPDATED',
          resourceType: 'TOURNAMENT_TEAM',
          resourceId: id,
          correlationId,
          metadata: {
            status: nextStatus,
            reason: effectiveReason,
            activeHoldCount,
            activeHoldV,
          },
        });

        return {
          teamId: id,
          status: nextStatus,
          reason: effectiveReason,
          activeHoldCount,
          activeHoldV,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }

  @Post(':id/captain')
  async reassignCaptain(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-teams-captain', req.ip ?? 'unknown');
    const newCaptain = String(body?.newCaptain ?? body?.captainUserId ?? '').trim();
    if (!newCaptain || newCaptain.length > 128) {
      throw new BadRequestException('newCaptain is required.');
    }
    const reason =
      typeof body?.reason === 'string' && body.reason.trim().length > 0
        ? body.reason.trim().slice(0, 500)
        : 'Admin Acting Captain reassignment';
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'TOURNAMENT_OPERATIONS',
      async (tx, actor, store) => {
        if (UUID_RE.test(id) && UUID_RE.test(newCaptain)) {
          const memberCheck = await tx.query<{ id: string }>(
            `SELECT id::text AS id
             FROM team.tournament_team_member
             WHERE team_id = $1::uuid AND user_id = $2::uuid AND state = 'ACTIVE'
             FOR UPDATE`,
            [id, newCaptain],
          );
          if (!memberCheck.rows[0]) {
            throw new BadRequestException('Người được chọn không phải là thành viên đang hoạt động (ACTIVE) của đội này.');
          }

          await tx.query(
            `UPDATE team.tournament_team_member
             SET role = CASE WHEN user_id = $2::uuid THEN 'CAPTAIN' ELSE 'MEMBER' END
             WHERE team_id = $1::uuid AND state = 'ACTIVE'`,
            [id, newCaptain],
          );

          await tx.query(
            `UPDATE team.tournament_team
             SET captain_user_id = $1::uuid, revision = revision + 1, updated_at = clock_timestamp()
             WHERE id = $2::uuid`,
            [newCaptain, id],
          );
        }

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_TEAM_CAPTAIN_REASSIGNED',
          resourceType: 'TOURNAMENT_TEAM',
          resourceId: id,
          correlationId,
          metadata: {
            newCaptain,
            reason,
          },
        });

        return {
          teamId: id,
          newCaptain,
          reason,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }
}
