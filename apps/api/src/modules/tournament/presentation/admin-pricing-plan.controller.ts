import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Param,
  Patch,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';

@Controller('admin/tournaments/pricing-plans')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminPricingPlanController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
  ) {}

  @Patch(':id')
  async updatePricingPlan(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    await this.auth.limit('admin-pricing-plan-update', req.ip ?? 'unknown');

    const totalPool = Number(body?.totalPool ?? body?.expectedGrossV ?? 0);
    const feePerPlayer = Number(body?.entryFeePerPlayer ?? body?.feePerPlayerV ?? 0);
    const firstPlacePct = Number(body?.firstPlacePct ?? 50);
    const secondPlacePct = Number(body?.secondPlacePct ?? 25);
    const thirdPlacePct = Number(body?.thirdPlacePct ?? 12.5);
    const operatorFeePct = Number(body?.operatorFeePct ?? 5);
    const platformFeePct = Number(body?.platformFeePct ?? 7.5);

    const pctSum = firstPlacePct + secondPlacePct + thirdPlacePct + operatorFeePct + platformFeePct;
    if (!Number.isFinite(pctSum) || Math.abs(pctSum - 100) > 0.001) {
      throw new BadRequestException(
        `Invariant violation: Prize + fee allocation percentages must equal 100.0% (got ${pctSum.toFixed(2)}%).`,
      );
    }
    if (!Number.isFinite(totalPool) || totalPool <= 0 || !Number.isFinite(feePerPlayer) || feePerPlayer < 0) {
      throw new BadRequestException('totalPool must be > 0 and entryFeePerPlayer must be >= 0.');
    }

    const platformFee = Math.round((totalPool * platformFeePct) / 100);
    const operatorFee = Math.round((totalPool * operatorFeePct) / 100);
    const prizeTotal = totalPool - platformFee - operatorFee;
    const correlationId = String(res.locals.correlationId ?? randomUUID());

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'TOURNAMENT_OPERATIONS',
      async (tx, actor, store) => {
        const updateRes = await tx.query(
          `UPDATE tournament.pricing_plan
           SET fee_per_player_v = $1,
               expected_gross_v = $2,
               platform_fee_v = $3,
               operator_commission_v = $4,
               prize_total_v = $5
           WHERE code = $6 OR id::text = $6
           RETURNING id::text AS id, code`,
          [feePerPlayer, totalPool, platformFee, operatorFee, prizeTotal, id],
        );

        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'PRICING_PLAN_UPDATED',
          resourceType: 'PRICING_PLAN',
          resourceId: id,
          correlationId,
          metadata: {
            feePerPlayer,
            totalPool,
            platformFee,
            operatorFee,
            prizeTotal,
            pctSum,
            updatedRows: updateRes.rowCount ?? 0,
          },
        });

        return {
          planId: id,
          updatedRows: updateRes.rowCount ?? 0,
          feePerPlayerV: feePerPlayer,
          expectedGrossV: totalPool,
          platformFeeV: platformFee,
          operatorCommissionV: operatorFee,
          prizeTotalV: prizeTotal,
          updatedBy: actor,
          updatedAt: new Date().toISOString(),
        };
      },
    );

    res.status(200).json({
      success: true,
      data: result,
      meta: {
        request_id: res.locals.requestId,
        correlation_id: res.locals.correlationId,
      },
    });
  }
}

