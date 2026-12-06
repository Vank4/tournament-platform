import { BadRequestException, Body, Controller, Get, Inject, Param, Patch, Post, Req, Res } from '@nestjs/common';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { TournamentRegistrationService } from '../infrastructure/tournament-registration.service.js';
import { TournamentWindowService } from '../infrastructure/tournament-window.service.js';
import { TournamentMatchService } from '../infrastructure/tournament-match.service.js';
import { TournamentSettlementService } from '../infrastructure/tournament-settlement.service.js';
import {CanonicalRegistrationTransactions} from '../infrastructure/canonical-registration-transactions.js';

@Controller()
export class TournamentRegistrationController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(TournamentRegistrationService) private readonly registration: TournamentRegistrationService,
    @Inject(TournamentWindowService) private readonly windowService: TournamentWindowService,
    @Inject(TournamentMatchService) private readonly matchService: TournamentMatchService,
    @Inject(TournamentSettlementService) private readonly settlementService: TournamentSettlementService,
    @Inject(CanonicalRegistrationTransactions) private readonly canonical:CanonicalRegistrationTransactions,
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
    await this.auth.authenticate(req.headers.authorization);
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

  private async runPublic(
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

  @Get('tournaments')
  listTournaments(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.runPublic(req, res, 'tournament-discovery', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.windowService.listPublicTournaments();
    });
  }

  @Post('queues/:queueId/teams')
  createTeam(
    @Param('queueId') queueId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-create-team', 201, async () => {
      const result = await this.registration.createTeam(
        req.headers.authorization,
        queueId,
        body,
        req.get('Idempotency-Key'),
        res.locals.correlationId,
      );
      return result.body;
    });
  }

  @Get('queues/:queueId/teams')
  getTeams(
    @Param('queueId') queueId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-teams', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.registration.getQueueTeams(req.headers.authorization, uuid(queueId));
    });
  }

  @Post('teams/:teamId/join')
  joinTeam(
    @Param('teamId') teamId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-join-team', 200, async () => {
      const result = await this.registration.joinTeam(
        req.headers.authorization,
        teamId,
        body,
        req.get('Idempotency-Key'),
        res.locals.correlationId,
      );
      return result.body;
    });
  }

  @Post('teams/:teamId/leave')
  leaveTeam(
    @Param('teamId') teamId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-leave-team', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      strictFields(req.body??{},[]);
      const result = await this.canonical.withdraw(
        req.headers.authorization,
        teamId,
        req.get('Idempotency-Key'),
        res.locals.correlationId,
      );
      return result.body;
    });
  }

  /**
   * FILL_FIRST active queue discovery for a given Schedule Slot
   */
  @Get('slots/:slotId/active-queue')
  getActiveQueue(
    @Param('slotId') slotId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-active-queue', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.windowService.getActiveQueueForSlot(req.headers.authorization, uuid(slotId));
    });
  }

  /**
   * Evaluate registration window transitions, Roster Lock and auto-refunds
   */
  @Post('admin/tournaments/evaluate-windows')
  evaluateWindows(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-evaluate-windows', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      strictFields(req.body??{},[]);
      return this.windowService.evaluateRegistrationWindows(req.headers.authorization,req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }

  /**
   * Phê duyệt instance đạt CAPACITY_FILLED bởi Admin
   */
  @Post('admin/tournaments/instances/:instanceId/approve')
  approveInstance(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-approve-instance', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      strictFields(req.body??{},[]);
      return this.windowService.approveInstance(req.headers.authorization,instanceId,req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }

  /**
   * Tournament Check-in for entry roster member
   */
  @Post('tournaments/entries/:entryId/check-in')
  checkInMember(
    @Param('entryId') entryId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-check-in-member', 200, async () => {
      return this.matchService.checkInMember(req.headers.authorization, entryId);
    });
  }

  /**
   * Finalize Check-in Window and auto-generate bracket (Admin/Worker trigger)
   */
  @Post('admin/tournaments/instances/:instanceId/finalize-check-in')
  finalizeCheckIn(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-finalize-check-in', 200, async () => {
      return this.matchService.finalizeCheckInAndGenerateBracket(instanceId, req.headers.authorization ?? '');
    });
  }

  /**
   * Get full bracket view for a tournament instance
   */
  @Get('tournaments/instances/:instanceId/bracket')
  getBracket(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-bracket', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.matchService.getBracket(req.headers.authorization, uuid(instanceId));
    });
  }

  /**
   * Get match details
   */
  @Get('tournaments/matches/:matchId')
  getMatchDetail(
    @Param('matchId') matchId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-match-detail', 200, async () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.matchService.getMatchDetail(req.headers.authorization, uuid(matchId));
    });
  }

  /**
   * Match-level Ready Check-in
   */
  @Post('tournaments/matches/:matchId/ready')
  readyMatch(
    @Param('matchId') matchId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-ready-match', 200, async () => {
      return this.matchService.readyMatch(req.headers.authorization, matchId);
    });
  }

  /**
   * Get match room details
   */
  @Get('tournaments/matches/:matchId/room')
  getRoomDetails(
    @Param('matchId') matchId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-room-details', 200, async () => {
      return this.matchService.getRoomDetails(req.headers.authorization, matchId);
    });
  }

  /**
   * Update match room credentials (Host or Operator)
   */
  @Patch('tournaments/matches/:matchId/room')
  updateRoomCredentials(
    @Param('matchId') matchId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-update-room', 200, async () => {
      return this.matchService.updateRoomCredentials(req.headers.authorization, matchId, body as any);
    });
  }

  /**
   * Submit match result (Dual submission: Matching -> PROVISIONAL, Mismatch -> DISPUTED)
   */
  @Post('tournaments/matches/:matchId/submit-result')
  submitMatchResult(
    @Param('matchId') matchId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-submit-result', 200, async () => {
      return this.matchService.submitMatchResult(req.headers.authorization, matchId, body,req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }

  /**
   * Open match dispute in dispute window
   */
  @Post('tournaments/matches/:matchId/dispute')
  openDispute(
    @Param('matchId') matchId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-open-dispute', 200, async () => {
      return this.matchService.openDispute(req.headers.authorization, matchId, body);
    });
  }

  /**
   * Resolve dispute by Operator / Admin
   */
  @Post('admin/tournaments/matches/:matchId/resolve-dispute')
  resolveDispute(
    @Param('matchId') matchId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-resolve-dispute', 200, async () => {
      return this.matchService.resolveDispute(req.headers.authorization, matchId, body as any);
    });
  }

  /**
   * Finalize match result and advance bracket (Admin / Worker trigger)
   */
  @Post('admin/tournaments/matches/:matchId/finalize-result')
  finalizeMatchResult(
    @Param('matchId') matchId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-finalize-match-result', 200, async () => {
      strictFields(req.body??{},[],[]);
      return this.matchService.finalizeMatchResult(matchId, req.headers.authorization ?? '',req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }

  /**
   * Capture tournament participation holds into revenue fund (Admin / Worker trigger)
   */
  @Post('admin/tournaments/instances/:instanceId/capture-revenue')
  captureRevenue(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-capture-revenue', 200, async () => {
      return this.settlementService.captureTournamentRevenue(
        req.headers.authorization,
        instanceId,
        res.locals.correlationId,
      );
    });
  }

  /**
   * Finalize tournament settlement: calculate placements, prize split, commission & ledger distribution
   */
  @Post('admin/tournaments/instances/:instanceId/finalize-settlement')
  finalizeSettlement(
    @Param('instanceId') instanceId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-finalize-settlement', 200, async () => {
      const payload = (body && typeof body === 'object' ? body : {}) as { operator_user_id?: string };
      return this.settlementService.finalizeTournamentSettlement(
        req.headers.authorization,
        instanceId,
        res.locals.correlationId,
        payload.operator_user_id,
      );
    });
  }

  /**
   * Get tournament fund and prize settlement summary
   */
  @Get('tournaments/instances/:instanceId/settlement-summary')
  getSettlementSummary(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-get-settlement-summary', 200, async () => {
      return this.settlementService.getTournamentFundSummary(req.headers.authorization, instanceId);
    });
  }

  /**
   * Reconcile tournament fund: verify money conservation and ledger balance
   */
  @Get('admin/tournaments/instances/:instanceId/reconcile-fund')
  reconcileFund(
    @Param('instanceId') instanceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'tournament-reconcile-fund', 200, async () => {
      return this.settlementService.reconcileTournamentFund(req.headers.authorization, instanceId);
    });
  }
}
