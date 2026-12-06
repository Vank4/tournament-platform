import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
export const REGISTRATION_GAME_ACCOUNT=Symbol('REGISTRATION_GAME_ACCOUNT');

/** Private owner facts, never a public response. Caller owns the authorized transaction. */
export interface RegistrationGameAccount {
  id:string;user_id:string;game_id:string;server:string;uid:string;ign:string;revision:number;
  identifier_policy_version:string;verification_level:'UNVERIFIED'|'PROVIDER_VERIFIED';
  verification_evidence:{policy_version:string;provider_ref:string;valid_until:number}|null;
}
export interface RegistrationGameAccountPort {
  assertSnapshotWithin(tx:Transaction,actor:string,snapshot:RegistrationGameAccount,
    scope:{game_id:string;game_mode_id:string;game_mode_rule_version:string;server:string;identifier_policy_version:string}):Promise<void>;
  ownedWithin(tx:Transaction,actor:string,selection:{id:string;revision:number},
    scope:{game_id:string;game_mode_id:string;game_mode_rule_version:string;server:string;identifier_policy_version:string}):Promise<RegistrationGameAccount>;
}
