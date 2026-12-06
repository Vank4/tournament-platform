import { Controller, Post, Get, Body, Param, Headers, HttpCode, UseInterceptors, Inject } from '@nestjs/common';
import { EventEngineService } from '../infrastructure/event-engine.service.js';
import type {
  CreateEventTemplateDto,
  CreateEventCampaignDto,
  EvaluateEventProgressDto,
} from '../domain/event-engine.types.js';

import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';

@Controller()
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class EventEngineController {
  constructor(
    @Inject(EventEngineService) private readonly eventEngine: EventEngineService,
  ) {}

  @Post('admin/events/templates')
  @HttpCode(201)
  async createTemplate(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: CreateEventTemplateDto,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.eventEngine.createTemplate(authorization, dto, key);
    return { success: true, data };
  }

  @Post('admin/events/campaigns')
  @HttpCode(201)
  async createCampaign(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: CreateEventCampaignDto,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.eventEngine.createCampaign(authorization, dto, key);
    return { success: true, data };
  }

  @Post('admin/events/campaigns/:id/publish')
  @HttpCode(200)
  async publishCampaign(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') campaignId: string,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.eventEngine.publishCampaign(authorization, campaignId, key);
    return { success: true, data };
  }

  @Post('admin/events/campaigns/:id/activate')
  @HttpCode(200)
  async activateCampaign(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') campaignId: string,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.eventEngine.activateCampaign(authorization, campaignId, key);
    return { success: true, data };
  }

  @Post('admin/events/campaigns/:id/end')
  @HttpCode(200)
  async endCampaign(
    @Headers('authorization') authorization: string | undefined,
    @Param('id') campaignId: string,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.eventEngine.endCampaign(authorization, campaignId, key);
    return { success: true, data };
  }

  @Post('admin/events/evaluate-progress')
  @HttpCode(200)
  async evaluateProgress(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: EvaluateEventProgressDto,
  ) {
    const data = await this.eventEngine.evaluateProgress(authorization, dto);
    return { success: true, data };
  }

  @Get('events/active')
  async listActiveCampaigns(@Headers('authorization') authorization: string | undefined) {
    const data = await this.eventEngine.listActiveCampaigns(authorization);
    return { success: true, data };
  }

  @Get('events/:campaignId/progress')
  async getCampaignProgress(
    @Headers('authorization') authorization: string | undefined,
    @Param('campaignId') campaignId: string,
  ) {
    const data = await this.eventEngine.getCampaignProgress(authorization, campaignId);
    return { success: true, data };
  }

  @Post('events/:campaignId/rewards/:rewardId/claim')
  @HttpCode(200)
  async claimReward(
    @Headers('authorization') authorization: string | undefined,
    @Param('campaignId') campaignId: string,
    @Param('rewardId') rewardId: string,
  ) {
    const data = await this.eventEngine.claimReward(authorization, campaignId, rewardId);
    return { success: true, data };
  }
}
