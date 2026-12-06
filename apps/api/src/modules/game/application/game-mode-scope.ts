import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
// Public Game-owned boundary. Operations never selects Game tables directly.
export interface GameModeScopePort {
  assertWithin(tx:Transaction,gameId:string,modeId:string,ruleVersion:string):Promise<void>;
  enabledWithin(tx:Transaction,gameId:string,modeId:string,ruleVersion:string):Promise<boolean>;
}
