import { Body, Controller, Get, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { ModerationService } from '../infrastructure/moderation.service.js';
import type {
  CreateReportDto,
  OpenModerationCaseDto,
  RecordViolationDto,
  ApplySanctionDto,
  SubmitAppealDto,
  ResolveAppealDto,
} from '../domain/moderation.types.js';

@Controller()
export class ModerationController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(ModerationService) private readonly moderationService: ModerationService,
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

  @Post('moderation/reports')
  createReport(@Body() body: CreateReportDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-create-report', 201, () => {
      return this.moderationService.createReport(req.headers.authorization, body);
    });
  }

  @Get('admin/moderation/reports')
  listReports(@Query('status') status: string | undefined, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-list-reports', 200, () => {
      return this.moderationService.listReports(req.headers.authorization, status);
    });
  }

  @Post('admin/moderation/cases')
  openCase(@Body() body: OpenModerationCaseDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-open-case', 201, () => {
      return this.moderationService.openModerationCase(req.headers.authorization, body);
    });
  }

  @Post('admin/moderation/violations')
  recordViolation(@Body() body: RecordViolationDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-record-violation', 201, () => {
      return this.moderationService.recordViolation(req.headers.authorization, body);
    });
  }

  @Post('admin/moderation/sanctions')
  applySanction(@Body() body: ApplySanctionDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-apply-sanction', 201, () => {
      return this.moderationService.applySanction(req.headers.authorization, body,req.get('Idempotency-Key'));
    });
  }

  @Post('admin/moderation/sanctions/:sanctionId/approve-ban')
  approveBan(@Param('sanctionId') sanctionId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-approve-ban', 200, () => {
      return this.moderationService.approvePermanentBan(req.headers.authorization, sanctionId);
    });
  }

  @Post('moderation/appeals')
  submitAppeal(@Body() body: SubmitAppealDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-submit-appeal', 201, () => {
      return this.moderationService.submitAppeal(req.headers.authorization, body);
    });
  }

  @Post('admin/moderation/appeals/:appealId/resolve')
  resolveAppeal(
    @Param('appealId') appealId: string,
    @Body() body: ResolveAppealDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'moderation-resolve-appeal', 200, () => {
      return this.moderationService.resolveAppeal(req.headers.authorization, appealId, body);
    });
  }

  @Get('moderation/my-sanctions')
  getMySanctions(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'moderation-get-my-sanctions', 200, () => {
      return this.moderationService.getUserSanctions(req.headers.authorization);
    });
  }
}
