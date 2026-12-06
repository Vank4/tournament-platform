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

type BroadcastChannel = 'CRITICAL_INBOX' | 'MAINTENANCE_BANNER' | 'TOURNAMENT_DELAY' | 'OPERATOR_DISPATCH';
type BroadcastAudience = 'ALL_USERS' | 'ACTIVE_PLAYERS' | 'ALL_OPERATORS' | 'SPECIFIC_TOURNAMENT';
type TicketResolution = 'APPROVED' | 'REJECTED' | 'ESCALATED';

@Controller('admin')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminCommsSupportController {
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

  @Get('notifications/broadcasts')
  async listBroadcasts(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-broadcasts-list', req.ip ?? 'unknown');
    const data = await this.auth.withStaffActor(
      req.headers.authorization,
      'TOURNAMENT_OPERATIONS',
      async (tx) => {
        const rows = await tx.query<{
          id: string;
          resource_id: string;
          actor_id: string;
          metadata: Record<string, unknown> | null;
          created_at: Date;
        }>(
          `SELECT id::text AS id, resource_id::text AS resource_id, actor_id::text AS actor_id, metadata, created_at
           FROM audit.audit_log
           WHERE resource_type = 'SYSTEM_BROADCAST'
             AND action = 'ADMIN_BROADCAST_SENT'
           ORDER BY created_at DESC
           LIMIT 50`,
        );

        return {
          items: rows.rows.map((r) => ({
            id: r.resource_id,
            title: String(r.metadata?.title ?? 'Thông báo hệ thống'),
            message: String(r.metadata?.message ?? ''),
            channel: String(r.metadata?.channel ?? 'CRITICAL_INBOX'),
            audience: String(r.metadata?.audience ?? 'ALL_USERS'),
            priority: String(r.metadata?.priority ?? 'HIGH'),
            targetTournamentId: r.metadata?.targetTournamentId ? String(r.metadata.targetTournamentId) : undefined,
            sentBy: r.actor_id,
            sentAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
            deliveryStatus: 'DELIVERED',
          })),
        };
      },
    );

    return this.respond(res, data);
  }

  @Post('notifications/broadcasts')
  async sendBroadcast(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-broadcasts-send', req.ip ?? 'unknown');
    const title = String(body?.title ?? '').trim();
    const message = String(body?.message ?? '').trim();
    const channel = String(body?.channel ?? 'CRITICAL_INBOX').toUpperCase() as BroadcastChannel;
    const audience = String(body?.audience ?? 'ALL_USERS').toUpperCase() as BroadcastAudience;
    const priority = String(body?.priority ?? 'HIGH').toUpperCase();
    const targetTournamentId = body?.targetTournamentId ? String(body.targetTournamentId).trim() : undefined;

    if (title.length < 4 || title.length > 160) {
      throw new BadRequestException('title is required (4..160 chars).');
    }
    if (message.length < 8 || message.length > 1500) {
      throw new BadRequestException('message is required (8..1500 chars).');
    }
    if (!['CRITICAL_INBOX', 'MAINTENANCE_BANNER', 'TOURNAMENT_DELAY', 'OPERATOR_DISPATCH'].includes(channel)) {
      throw new BadRequestException('Invalid broadcast channel.');
    }
    if (!['ALL_USERS', 'ACTIVE_PLAYERS', 'ALL_OPERATORS', 'SPECIFIC_TOURNAMENT'].includes(audience)) {
      throw new BadRequestException('Invalid broadcast audience.');
    }

    const correlationId = String(res.locals.correlationId ?? randomUUID());
    const broadcastId = `BRC-${randomUUID().slice(0, 8).toUpperCase()}`;

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'TOURNAMENT_OPERATIONS',
      async (tx, actor, store) => {
        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_BROADCAST_SENT',
          resourceType: 'SYSTEM_BROADCAST',
          resourceId: broadcastId,
          correlationId,
          metadata: {
            title,
            message,
            channel,
            audience,
            priority,
            targetTournamentId,
          },
        });

        return {
          id: broadcastId,
          title,
          message,
          channel,
          audience,
          priority,
          targetTournamentId,
          sentBy: actor,
          sentAt: new Date().toISOString(),
          deliveryStatus: 'DELIVERED',
        };
      },
    );

    return this.respond(res, result, 201);
  }

  @Get('support/tickets')
  async listTickets(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-support-tickets-list', req.ip ?? 'unknown');
    const data = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => {
        const rows = await tx.query<{
          resource_id: string;
          actor_id: string;
          metadata: Record<string, unknown> | null;
          created_at: Date;
        }>(
          `SELECT DISTINCT ON (resource_id)
             resource_id::text AS resource_id,
             actor_id::text AS actor_id,
             metadata,
             created_at
           FROM audit.audit_log
           WHERE resource_type = 'SUPPORT_TICKET'
             AND action = 'ADMIN_SUPPORT_TICKET_RESOLVED'
           ORDER BY resource_id, created_at DESC`,
        );

        return {
          resolutions: rows.rows.map((r) => ({
            ticketId: r.resource_id,
            decision: String(r.metadata?.decision ?? 'APPROVED'),
            note: String(r.metadata?.note ?? ''),
            resolvedBy: r.actor_id,
            resolvedAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
          })),
        };
      },
    );

    return this.respond(res, data);
  }

  @Post('support/tickets/:id/resolve')
  async resolveTicket(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-support-tickets-resolve', req.ip ?? 'unknown');
    const decision = String(body?.decision ?? '').toUpperCase() as TicketResolution;
    if (!['APPROVED', 'REJECTED', 'ESCALATED'].includes(decision)) {
      throw new BadRequestException('decision must be APPROVED, REJECTED, or ESCALATED.');
    }
    const note =
      typeof body?.note === 'string' && body.note.trim().length > 0
        ? body.note.trim().slice(0, 600)
        : `Admin resolved ticket with ${decision}`;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actor, store) => {
        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'ADMIN_SUPPORT_TICKET_RESOLVED',
          resourceType: 'SUPPORT_TICKET',
          resourceId: id,
          correlationId,
          metadata: {
            decision,
            note,
          },
        });

        return {
          ticketId: id,
          decision,
          note,
          resolvedBy: actor,
          resolvedAt: new Date().toISOString(),
        };
      },
    );

    return this.respond(res, result);
  }
}

