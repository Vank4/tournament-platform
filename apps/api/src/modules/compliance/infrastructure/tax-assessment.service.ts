import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import type {
  CalculateTaxAssessmentDto,
  TaxAssessmentRecord,
} from '../domain/compliance.types.js';

@Injectable()
export class TaxAssessmentService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService) {}

  /**
   * Calculate Personal Income Tax (PIT) assessment and record auditable assessment record.
   * Conserves: gross_amount = withholding_amount + net_payout_amount
   */
  async calculateAndRecordAssessment(authorization: string | undefined, _dto: CalculateTaxAssessmentDto) {
    return this.auth.withStaffActor(authorization,'FINANCE', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Get tax assessment by entitlement id.
   */
  async getAssessmentByEntitlement(authorization: string | undefined, entitlementId: string) {
    return this.auth.withStaffActor(authorization, 'FINANCE', async (tx) => {
      uuid(entitlementId);
      const res = await tx.query(
        'SELECT * FROM compliance.tax_assessment WHERE entitlement_id = $1',
        [entitlementId],
      );
      if (res.rows.length === 0) {
        throw new NotFoundException('Tax assessment not found for this entitlement');
      }
      return res.rows[0];
    });
  }
}
