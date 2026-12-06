import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';
import { MikaLlmService } from '../infrastructure/mika-llm.service.js';
import type { MikaChatHistoryItem, MikaHonorific } from '../domain/mika.types.js';

@Controller('admin/assistant')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminAssistantController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(MikaLlmService) private readonly mika: MikaLlmService,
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

  @Get('config')
  async getConfig(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-assistant-config-get', req.ip ?? 'unknown');
    const config = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => this.mika.hydrateConfig(tx),
    );
    return this.respond(res, config);
  }

  @Get('briefing')
  async getBriefing(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-assistant-briefing', req.ip ?? 'unknown');
    const briefing = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => this.mika.getExecutiveBriefing(tx),
    );
    return this.respond(res, briefing);
  }

  @Post('config')
  async updateConfig(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-assistant-config-update', req.ip ?? 'unknown');
    const correlationId = String(res.locals.correlationId ?? randomUUID());
    const config = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actor, store) => this.mika.updateConfig(tx, actor, store, correlationId, body ?? {}),
    );
    return this.respond(res, config);
  }

  @Post('test-connection')
  async testConnection(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-assistant-test', req.ip ?? 'unknown');
    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => this.mika.testConnection(tx),
    );
    return this.respond(res, result);
  }

  @Post('chat')
  async chat(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-assistant-chat', req.ip ?? 'unknown');
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 1500) : '';
    if (!message) {
      throw new BadRequestException('message is required.');
    }

    const activeTab = typeof body?.activeTab === 'string' ? body.activeTab.slice(0, 48) : 'overview';
    const localHourRaw = Number(body?.localHour);
    const localHour =
      Number.isFinite(localHourRaw) && localHourRaw >= 0 && localHourRaw <= 23
        ? Math.floor(localHourRaw)
        : new Date().getHours();
    const honorific =
      typeof body?.honorific === 'string' && ['AUTO', 'Sếp', 'Anh', 'Chị'].includes(body.honorific)
        ? (body.honorific as MikaHonorific)
        : undefined;

    const history: MikaChatHistoryItem[] = Array.isArray(body?.history)
      ? body.history
          .slice(-8)
          .filter(
            (item): item is MikaChatHistoryItem =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.text === 'string',
          )
          .map((item) => ({ role: item.role, text: item.text.slice(0, 600) }))
      : [];

    const reply = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => this.mika.chat(tx, message, activeTab, localHour, history, honorific),
    );
    return this.respond(res, reply);
  }

  @Post('execute-action')
  async executeAction(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-assistant-execute', req.ip ?? 'unknown');
    const correlationId = String(res.locals.correlationId ?? randomUUID());
    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actor, store) => this.mika.executeApprovedAction(tx, actor, store, correlationId, body ?? {}),
    );
    return this.respond(res, result);
  }
}

