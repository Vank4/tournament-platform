import type {TestingModule} from '@nestjs/testing';
import {LocalAuthService} from '../../src/modules/identity/infrastructure/local-auth-service.js';

/** HTTP unit tests assert real missing-token authorization, not Redis availability.
 * Real limiter/fail-closed behavior stays covered by opt-in integration suites.
 * Never use this fixture in application code or provider/financial source tests.
 */
export function isolateAuthBoundary(module:TestingModule){module.get(LocalAuthService).limit=async()=>{};}
