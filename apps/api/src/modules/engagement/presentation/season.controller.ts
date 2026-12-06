import { Body, Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { SeasonService } from '../infrastructure/season.service.js';
import { CompetitiveStatsService } from '../infrastructure/competitive-stats.service.js';
import type { CreateSeasonDto } from '../domain/season.types.js';
import type {
  RecordMatchOutcomeDto,
  RecordTournamentOutcomeDto,
} from '../domain/competitive-stats.types.js';

@Controller()
export class SeasonController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(SeasonService) private readonly seasonService: SeasonService,
    @Inject(CompetitiveStatsService) private readonly statsService: CompetitiveStatsService,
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

  @Get('seasons/active')
  getActiveSeason(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-get-active', 200, () => {
      return this.seasonService.getActiveSeason();
    });
  }

  @Get('seasons/:seasonId')
  getSeason(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-get-by-id', 200, () => {
      return this.seasonService.getSeason(seasonId);
    });
  }

  @Get('seasons/:seasonId/stats/me')
  getMyStats(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-get-my-stats', 200, async () => {
      const me = await this.auth.me(req.headers.authorization);
      return this.statsService.getPlayerStats(seasonId, me.id);
    });
  }

  @Post('admin/seasons')
  createSeason(@Body() body: CreateSeasonDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-create', 201, () => {
      return this.seasonService.createSeason(req.headers.authorization, body);
    });
  }

  @Post('admin/seasons/:seasonId/activate')
  activateSeason(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-activate', 200, () => {
      return this.seasonService.activateSeason(req.headers.authorization, seasonId);
    });
  }

  @Post('admin/seasons/:seasonId/close')
  closeSeason(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-close', 200, () => {
      return this.seasonService.beginSeasonClose(req.headers.authorization, seasonId);
    });
  }

  @Post('admin/seasons/:seasonId/freeze')
  freezeSeason(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-freeze', 200, () => {
      return this.seasonService.freezeLeaderboards(req.headers.authorization, seasonId);
    });
  }

  @Post('admin/seasons/:seasonId/finalize')
  finalizeSeason(@Param('seasonId') seasonId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-finalize', 200, () => {
      return this.seasonService.finalizeSeason(req.headers.authorization, seasonId);
    });
  }

  @Post('admin/seasons/match-outcome')
  recordMatchOutcome(@Body() body: RecordMatchOutcomeDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-match-outcome', 200, () => {
      return this.statsService.recordMatchOutcome(req.headers.authorization, body);
    });
  }

  @Post('admin/seasons/tournament-outcome')
  recordTournamentOutcome(@Body() body: RecordTournamentOutcomeDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'season-tournament-outcome', 200, () => {
      return this.statsService.recordTournamentOutcome(req.headers.authorization, body);
    });
  }
}
