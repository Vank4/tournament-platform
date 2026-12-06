import {Inject,Injectable} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {ExecutePayoutDto,PayoutAttemptRecord} from '../domain/compliance.types.js';

/** No provider selected. No mock-success or generic webhook adapter.
 * A real adapter requires reviewed signature/replay/amount/state/evidence contracts.
 */
@Injectable()
export class PaymentProviderService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
  async executePayout(authorization:string|undefined,_dto:ExecutePayoutDto):Promise<PayoutAttemptRecord>{
    return this.auth.withStaffActor(authorization,'FINANCE',async()=>{
      throw new ApplicationError('PAYMENT_PROVIDER_NOT_CONFIGURED');
    });
  }
  async handleWebhook(_rawPayload:Buffer|undefined,_signature:string|undefined):Promise<never>{
    // Env flags, arbitrary signatures/status and old simulated receipts cannot enable this path.
    throw new ApplicationError('PAYMENT_PROVIDER_NOT_CONFIGURED');
  }
}
