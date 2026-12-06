import { ApplicationError } from '../errors/application-error.js';

// Fail closed in Alpha. Environment/client flags cannot authorize real money.
// Replace only through a reviewed compliance approval-state port/launch gate.
export function assertRealMoneyAllowed(): never {
  throw new ApplicationError('REAL_MONEY_CAPABILITY_DISABLED');
}
