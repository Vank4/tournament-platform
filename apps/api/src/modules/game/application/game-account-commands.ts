import {assertGameUid,GameAccountError,normalizeIgn,type GameAccount,type IdentifierKind} from '../domain/game-account.js';
export interface GameAccountRepository {
  policy(gameId:string,server:string,now:Date):Promise<{version:string;kind:IdentifierKind}|undefined>;
  insert(account:GameAccount):Promise<void>;
  owned(id:string,ownerId:string):Promise<GameAccount|undefined>;
  updateIgn(id:string,ownerId:string,ign:string,expectedRevision:number,now:Date):Promise<GameAccount|undefined>;
}
export interface GameAccountEffects { audit(action:'GAME_ACCOUNT_CREATED'|'GAME_ACCOUNT_IGN_UPDATED',account:GameAccount):Promise<void>; }
export interface GameAccountReceipt { id:string; revision:number; verification_state:'UNVERIFIED'; }
export class GameAccountCommands {
  constructor(private readonly repository:GameAccountRepository,private readonly effects:GameAccountEffects,
    private readonly clock:{now():Date},private readonly ids:{newId():string}) {}
  private receipt(account:GameAccount):GameAccountReceipt {return {id:account.id,revision:account.revision,verification_state:'UNVERIFIED'};}
  async create(actor:string,input:{gameId:string;server:string;uid:string;ign:string}):Promise<GameAccountReceipt> {
    const ign=normalizeIgn(input.ign);
    const policy=await this.repository.policy(input.gameId,input.server,this.clock.now());
    if(!policy)throw new GameAccountError('CONFIG_UNAVAILABLE');
    assertGameUid(input.uid,policy.kind);
    const now=this.clock.now();
    const account:GameAccount={id:this.ids.newId(),ownerId:actor,gameId:input.gameId,server:input.server,uid:input.uid,ign,
      revision:1,policyVersion:policy.version,createdAt:now,updatedAt:now};
    await this.repository.insert(account);
    await this.effects.audit('GAME_ACCOUNT_CREATED',account);
    return this.receipt(account);
  }
  async update(actor:string,id:string,input:{ign:string;expectedRevision:number}):Promise<GameAccountReceipt> {
    const ign=normalizeIgn(input.ign);
    const previous=await this.repository.owned(id,actor);
    if(!previous)throw new GameAccountError('NOT_FOUND');
    if(previous.revision!==input.expectedRevision)throw new GameAccountError('REVISION_CONFLICT');
    const updated=await this.repository.updateIgn(id,actor,ign,input.expectedRevision,this.clock.now());
    if(!updated)throw new GameAccountError('REVISION_CONFLICT');
    await this.effects.audit('GAME_ACCOUNT_IGN_UPDATED',updated);
    return this.receipt(updated);
  }
}
