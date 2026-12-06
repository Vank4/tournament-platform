import { BadRequestException,Body, Controller, Get, Inject, Param, Post, Req, Res } from '@nestjs/common';
import {applicationId,emptyApplicationBody} from '../infrastructure/local-operator-service.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import type { Request, Response } from 'express';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { OperatorReviewService } from '../infrastructure/operator-review.service.js';
import type {
  AssignOperatorDto,
  SubmitOperatorReviewDto,
} from '../domain/operator-review.types.js';

@Controller()
export class OperatorReviewController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(OperatorReviewService) private readonly reviewService: OperatorReviewService,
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

  @Post('tournaments/instances/:instanceId/operator-review')
  submitReview(
    @Param('instanceId') instanceId: string,
    @Body() body: SubmitOperatorReviewDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'operator-submit-review', 201, () => {
      return this.reviewService.submitOperatorReview(req.headers.authorization, instanceId, body);
    });
  }

  @Get('operators/:operatorId/reviews')
  getReviews(@Param('operatorId') operatorId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'operator-get-reviews', 200, () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.reviewService.getOperatorReviews(uuid(operatorId));
    });
  }

  @Get('operators/:operatorId/reputation')
  getReputation(@Param('operatorId') operatorId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'operator-get-reputation', 200, () => {
      if(Object.keys(req.query).length)throw new BadRequestException();
      return this.reviewService.getOperatorReputation(uuid(operatorId));
    });
  }

  @Post('admin/operators/assignments')
  assignOperator(@Body() body: AssignOperatorDto, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 'operator-assign', 201, async () => {
      await this.auth.authenticate(req.headers.authorization);if(Object.keys(req.query).length)throw new BadRequestException();
      return this.reviewService.assignOperator(req.headers.authorization, body,req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }

  @Post('admin/operators/assignments/:assignmentId/complete')
  completeAssignment(
    @Param('assignmentId') assignmentId: string,
    @Body() body:unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, 'operator-complete-assignment', 200, async () => {
      await this.auth.authenticate(req.headers.authorization);emptyApplicationBody(body);if(Object.keys(req.query).length)throw new BadRequestException();
      return this.reviewService.completeOperatorAssignment(req.headers.authorization, applicationId(assignmentId),req.get('Idempotency-Key'),res.locals.correlationId);
    });
  }
}
