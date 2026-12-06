import { BadRequestException, Body, Controller, Get, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import {uuid} from '../../../shared/security/staff-mutation.js';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { LeaderboardService } from '../infrastructure/leaderboard.service.js';
import type { CreateLeaderboardDefinitionDto } from '../domain/leaderboard.types.js';

@Controller()
export class LeaderboardController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(LeaderboardService) private readonly leaderboardService: LeaderboardService,
  ) {}

  private async run(
    req: Request,
    res: Response,
    action: string,
    expectedStatus: number,
    work: () => Promise<unknown>,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    await this.auth.limit(action, req.ip ?? req.socket.remoteAddress ?? 'unknown');
    const data = await work();
    res.status(expectedStatus).json({
      success: true,
      data,
      meta: {
        request_id: res.locals.requestId,
        correlation_id: res.locals.correlationId,
      },
    });
  }

  @Post('admin/leaderboards')
  createLeaderboard(@Body() body: CreateLeaderboardDefinitionDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'leaderboard-create', 201, () => {
      return this.leaderboardService.createLeaderboardDefinition(req.headers.authorization, body);
    });
  }

  @Post('admin/leaderboards/:leaderboardId/rebuild')
  rebuildLeaderboard(@Param('leaderboardId') leaderboardId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'leaderboard-rebuild', 200, () => {
      return this.leaderboardService.rebuildLeaderboard(req.headers.authorization, leaderboardId);
    });
  }

  @Get('leaderboards/:leaderboardId')
  getLeaderboard(
    @Param('leaderboardId') leaderboardId: string,
    @Query('limit') limitStr: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if(Object.keys(req.query).some(k=>k!=='limit') || (limitStr!==undefined && (typeof limitStr!=='string'||! /^(?:[1-9][0-9]?|100)$/.test(limitStr))))throw new BadRequestException();
    const limit = limitStr===undefined ? 50 : Number(limitStr);
    return this.run(req, res, 'leaderboard-get', 200, () => {
      return this.leaderboardService.getLeaderboard(uuid(leaderboardId), limit);
    });
  }

  @Get('leaderboards/:leaderboardId/me')
  getMyRank(@Param('leaderboardId') leaderboardId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'leaderboard-get-my-rank', 200, () => {
      return this.leaderboardService.getMyLeaderboardRank(req.headers.authorization, leaderboardId);
    });
  }
}
