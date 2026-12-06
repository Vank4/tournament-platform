import {
  Controller,
  Get,
  Inject,
  Query,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';

export type AuditLogModuleKey =
  | 'FINANCE'
  | 'ACCOUNTS'
  | 'OPERATORS'
  | 'MODERATION'
  | 'FRAMES'
  | 'COMPLIANCE'
  | 'SYSTEM';

export interface GlobalAuditLogItem {
  id: string;
  occurredAt: string;
  actorId: string;
  actorName: string;
  module: AuditLogModuleKey;
  action: string;
  resourceType: string;
  resourceId: string;
  correlationId: string;
  metadata: Record<string, unknown>;
}

function classifyAuditModule(action: string, resourceType: string): AuditLogModuleKey {
  const act = action.toUpperCase();
  const res = resourceType.toUpperCase();
  if (
    act.includes('DEPOSIT') ||
    act.includes('WITHDRAWAL') ||
    act.includes('FINANCE') ||
    act.includes('LEDGER') ||
    act.includes('PAYOUT') ||
    act.includes('WALLET') ||
    res.includes('DEPOSIT') ||
    res.includes('WITHDRAWAL') ||
    res.includes('LEDGER')
  ) {
    return 'FINANCE';
  }
  if (act.includes('FRAME') || res.includes('FRAME')) {
    return 'FRAMES';
  }
  if (act.includes('OPERATOR') || act.includes('SHIFT') || res.includes('OPERATOR')) {
    return 'OPERATORS';
  }
  if (
    act.includes('MODERATION') ||
    act.includes('DISPUTE') ||
    act.includes('SANCTION') ||
    act.includes('EXCEPTION') ||
    act.includes('CORRECTION') ||
    res.includes('DISPUTE') ||
    res.includes('SANCTION')
  ) {
    return 'MODERATION';
  }
  if (
    act.includes('COMPLIANCE') ||
    act.includes('TAX') ||
    act.includes('GATE') ||
    act.includes('PUBLISHER') ||
    res.includes('COMPLIANCE')
  ) {
    return 'COMPLIANCE';
  }
  if (
    act.includes('STAFF') ||
    act.includes('ACCOUNT') ||
    act.includes('USER') ||
    act.includes('ROLE') ||
    act.includes('AUTH') ||
    act.includes('LOGIN') ||
    act.includes('LOGOUT') ||
    res.includes('IDENTITY') ||
    res.includes('USER')
  ) {
    return 'ACCOUNTS';
  }
  return 'SYSTEM';
}

@Controller('admin/audit-logs')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminAuditLogsController {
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
  async listAuditLogs(
    @Query('search') searchRaw: string | undefined,
    @Query('module') moduleRaw: string | undefined,
    @Query('limit') limitRaw: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-audit-logs-list', req.ip ?? 'unknown');

    const parsedLimit = Number.parseInt(limitRaw ?? '100', 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 500) : 100;
    const search = (searchRaw ?? '').trim().toLowerCase();
    const moduleFilter = (moduleRaw ?? 'ALL').trim().toUpperCase();

    const payload = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => {
        let rows: Array<{
          id: string;
          occurred_at: Date;
          actor_id: string | null;
          actor_username: string | null;
          action: string;
          resource_type: string;
          resource_id: string;
          correlation_id: string;
          metadata: Record<string, unknown> | null;
        }> = [];

        await tx.query('SAVEPOINT sp_global_audit_logs');
        try {
          const result = await tx.query<{
            id: string;
            occurred_at: Date;
            actor_id: string | null;
            actor_username: string | null;
            action: string;
            resource_type: string;
            resource_id: string;
            correlation_id: string;
            metadata: Record<string, unknown> | null;
          }>(
            `SELECT
               a.id::text AS id,
               a.occurred_at,
               a.actor_id::text AS actor_id,
               u.username AS actor_username,
               a.action,
               a.resource_type,
               a.resource_id::text AS resource_id,
               a.correlation_id::text AS correlation_id,
               a.metadata
             FROM audit.audit_log a
             LEFT JOIN identity.user_account u ON u.id = a.actor_id
             ORDER BY a.occurred_at DESC
             LIMIT $1`,
            [Math.min(limit * 3, 600)],
          );
          rows = result.rows;
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT sp_global_audit_logs');
        } finally {
          await tx.query('RELEASE SAVEPOINT sp_global_audit_logs');
        }

        const normalized: GlobalAuditLogItem[] = rows.map((row) => ({
          id: row.id,
          occurredAt: row.occurred_at instanceof Date ? row.occurred_at.toISOString() : String(row.occurred_at),
          actorId: row.actor_id ?? 'SYSTEM',
          actorName: row.actor_username ?? (row.actor_id ? `Staff ${row.actor_id.slice(0, 8)}` : 'SYSTEM_ENGINE'),
          module: classifyAuditModule(row.action, row.resource_type),
          action: row.action,
          resourceType: row.resource_type,
          resourceId: row.resource_id,
          correlationId: row.correlation_id,
          metadata: row.metadata ?? {},
        }));

        const modulesSummary: Record<AuditLogModuleKey, number> = {
          FINANCE: 0,
          ACCOUNTS: 0,
          OPERATORS: 0,
          MODERATION: 0,
          FRAMES: 0,
          COMPLIANCE: 0,
          SYSTEM: 0,
        };
        for (const item of normalized) {
          modulesSummary[item.module] += 1;
        }

        const filtered = normalized
          .filter((item) => {
            if (moduleFilter && moduleFilter !== 'ALL' && item.module !== moduleFilter) {
              return false;
            }
            if (!search) return true;
            const hay = [
              item.action,
              item.resourceType,
              item.resourceId,
              item.actorName,
              item.actorId,
              item.correlationId,
              JSON.stringify(item.metadata),
            ]
              .join(' ')
              .toLowerCase();
            return hay.includes(search);
          })
          .slice(0, limit);

        return {
          items: filtered,
          total: filtered.length,
          modulesSummary,
          queriedAt: new Date().toISOString(),
          source: 'POSTGRESQL_AUDIT_LOG',
        };
      },
    );

    return this.respond(res, payload);
  }
}

