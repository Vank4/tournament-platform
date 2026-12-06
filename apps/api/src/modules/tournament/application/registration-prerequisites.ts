import { Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import type { Transaction } from '../../../infrastructure/persistence/foundation-store.js';

/** Fail closed until explicit GameAccount selection + snapshotted Tournament Terms are contracted.
 * No environment switch, inferred account selection or client-asserted eligibility may open this gate.
 */
@Injectable()
export class RegistrationPrerequisites {
  async assertWithin(_tx: Transaction, _actor: string): Promise<void> {
    throw new ApplicationError('REGISTRATION_CONTRACT_NOT_READY');
  }
}
