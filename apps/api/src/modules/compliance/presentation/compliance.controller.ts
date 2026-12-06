import { Controller, Post, Get, Body, Param, Headers, HttpCode, UseInterceptors, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import type {RawBodyRequest} from '@nestjs/common';
import { ComplianceService } from '../infrastructure/compliance.service.js';
import { TaxAssessmentService } from '../infrastructure/tax-assessment.service.js';
import { PaymentProviderService } from '../infrastructure/payment-provider.service.js';
import type {
  UpdateCapabilityGateDto,
  UpdatePublisherProfileDto,
  CalculateTaxAssessmentDto,
  ExecutePayoutDto,
  PayoutStatus,
} from '../domain/compliance.types.js';

import {PrivilegedSurfaceInterceptor} from '../../../shared/security/privileged-surface.interceptor.js';

@Controller()
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class ComplianceController {
  constructor(
    @Inject(ComplianceService) private readonly compliance: ComplianceService,
    @Inject(TaxAssessmentService) private readonly taxService: TaxAssessmentService,
    @Inject(PaymentProviderService) private readonly paymentProvider: PaymentProviderService,
  ) {}

  @Get('admin/compliance/gates')
  async listGates(@Headers('authorization') authorization: string | undefined) {
    const data = await this.compliance.listGates(authorization);
    return { success: true, data };
  }

  @Post('admin/compliance/gates')
  @HttpCode(200)
  async updateGate(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: UpdateCapabilityGateDto,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.compliance.updateGate(authorization, dto, key);
    return { success: true, data };
  }

  @Get('admin/compliance/launch-checklist')
  async getLaunchChecklist(@Headers('authorization') authorization: string | undefined) {
    const data = await this.compliance.evaluateLaunchGates(authorization);
    return { success: true, data };
  }

  @Post('admin/compliance/publishers')
  @HttpCode(200)
  async updatePublisherProfile(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: UpdatePublisherProfileDto,
    @Headers('idempotency-key') key:string|undefined,
  ) {
    const data = await this.compliance.upsertPublisherProfile(authorization, dto, key);
    return { success: true, data };
  }

  @Post('admin/compliance/tax-assessment')
  @HttpCode(200)
  async calculateTaxAssessment(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: CalculateTaxAssessmentDto,
  ) {
    const data = await this.taxService.calculateAndRecordAssessment(authorization, dto);
    return { success: true, data };
  }

  @Get('admin/compliance/tax-assessment/:entitlementId')
  async getTaxAssessment(
    @Headers('authorization') authorization: string | undefined,
    @Param('entitlementId') entitlementId: string,
  ) {
    const data = await this.taxService.getAssessmentByEntitlement(authorization, entitlementId);
    return { success: true, data };
  }

  @Post('admin/compliance/payouts')
  @HttpCode(200)
  async executePayout(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: ExecutePayoutDto,
  ) {
    const data = await this.paymentProvider.executePayout(authorization, dto);
    return { success: true, data };
  }

  @Post('compliance/webhooks/payment')
  @HttpCode(200)
  async handlePaymentWebhook(
    @Headers('x-provider-signature') signature: string | undefined,
    @Body() body: { providerTxId: string; status: PayoutStatus; errorReason?: string },
    @Req() req: RawBodyRequest<Request>,
  ) {
    const data = await this.paymentProvider.handleWebhook(req.rawBody, signature);
    return { success: true, data };
  }
}
