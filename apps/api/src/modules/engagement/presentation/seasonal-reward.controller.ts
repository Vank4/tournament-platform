import { Controller, Post, Get, Body, Param, Headers, HttpCode, UseInterceptors, Inject } from '@nestjs/common';
import { SeasonalRewardService } from '../infrastructure/seasonal-reward.service.js';
import type {
  EstimateSeasonFundDto,
  GrantSeasonRewardsDto,
} from '../domain/seasonal-rewards.types.js';

import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';

@Controller()
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class SeasonalRewardController {
  constructor(
    @Inject(SeasonalRewardService) private readonly seasonalReward: SeasonalRewardService,
  ) {}

  @Post('admin/seasons/:seasonId/reward-fund/estimate')
  @HttpCode(200)
  async estimateOrReconcileFund(
    @Headers('authorization') authorization: string | undefined,
    @Param('seasonId') seasonId: string,
    @Body() body: Partial<EstimateSeasonFundDto>,
  ) {
    const data = await this.seasonalReward.estimateOrReconcileFund(authorization, {
      seasonId,
      platformRevenueOverride: body.platformRevenueOverride,
    });
    return { success: true, data };
  }

  @Post('admin/seasons/:seasonId/grant-rewards')
  @HttpCode(200)
  async grantSeasonRewards(
    @Headers('authorization') authorization: string | undefined,
    @Param('seasonId') seasonId: string,
    @Body() body: Partial<GrantSeasonRewardsDto>,
  ) {
    const data = await this.seasonalReward.grantSeasonRewards(authorization, {
      seasonId,
    });
    return { success: true, data };
  }

  @Get('users/me/prestige')
  async getMyPrestige(@Headers('authorization') authorization: string | undefined) {
    const data = await this.seasonalReward.getUserPrestige(authorization);
    return { success: true, data };
  }

  @Get('users/:userId/prestige')
  async getUserPrestige(
    @Headers('authorization') authorization: string | undefined,
    @Param('userId') userId: string,
  ) {
    const data = await this.seasonalReward.getUserPrestige(authorization, userId);
    return { success: true, data };
  }
}
