import {BadRequestException,Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {INT64_MAX} from '../domain/sandbox-journal.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
export function emptyWalletBody(body:unknown):void {
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw new BadRequestException();
}
export function ledgerCursor(query:unknown):string|undefined {
  if(!query||typeof query!=='object'||Array.isArray(query))throw new BadRequestException();
  const v=query as Record<string,unknown>;
  if(Object.keys(v).some(k=>k!=='cursor'))throw new BadRequestException();
  if(v.cursor===undefined)return undefined;
  if(typeof v.cursor!=='string'||!/^[1-9][0-9]{0,18}$/.test(v.cursor)||BigInt(v.cursor)>INT64_MAX)throw new BadRequestException();
  return v.cursor;
}
@Injectable()
export class LocalWalletService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService) {}
  private async owned(tx:Transaction,actor:string) {
    const row=(await tx.query<{id:string;currency:string}>('SELECT id,currency FROM wallet.wallet_account WHERE user_id=$1 AND account_type=\'USER\'',[actor])).rows[0];
    if(!row)throw new ApplicationError('WALLET_NOT_INITIALIZED');return row;
  }
  initialize(authorization:string|undefined,key:string,correlation:string) {
    return this.rules.withEligibility(authorization,['PLAYER_CODE_OF_CONDUCT'],async(tx,actor,store)=>store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_INITIALIZE_WALLET',key,requestHash:hashToken('{}')},async()=>{
      const inserted=await tx.query<{id:string}>(`INSERT INTO wallet.wallet_account(id,user_id,account_type) VALUES ($1,$2,'USER') ON CONFLICT(user_id) DO NOTHING RETURNING id`,[randomUUID(),actor]);
      const wallet=inserted.rows[0]??await this.owned(tx,actor);
      if(inserted.rowCount)await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_SANDBOX_WALLET_INITIALIZED',resourceType:'WALLET',resourceId:wallet.id,correlationId:correlation,metadata:{mode:'SANDBOX',currency:'FAKE_V'}});
      return {status:200,body:{id:wallet.id,mode:'SANDBOX',currency:'FAKE_V'}};
    }));
  }
  read(authorization:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx,actor)=>{
      const wallet=await this.owned(tx,actor);
      // Config and all bucket sums are read in one statement/MVCC snapshot.
      const result=(await tx.query(`SELECT c.code AS currency,c.mode,c.display_symbol,c.reference_vnd_per_unit::text,c.config_version,c.real_money_enabled,c.cash_redeemable,
        COALESCE(sum(CASE WHEN e.bucket='AVAILABLE' THEN CASE WHEN e.direction='CREDIT' THEN e.amount_v::numeric ELSE -e.amount_v::numeric END ELSE 0 END),0)::text AS available_v,
        COALESCE(sum(CASE WHEN e.bucket='HELD' THEN CASE WHEN e.direction='CREDIT' THEN e.amount_v::numeric ELSE -e.amount_v::numeric END ELSE 0 END),0)::text AS held_v,
        COALESCE(sum(CASE WHEN e.bucket='PENDING_WITHDRAW' THEN CASE WHEN e.direction='CREDIT' THEN e.amount_v::numeric ELSE -e.amount_v::numeric END ELSE 0 END),0)::text AS pending_withdraw_v
        FROM wallet.currency_config c LEFT JOIN wallet.ledger_entry e ON e.account_id=$1 WHERE c.code=$2
        GROUP BY c.code`,[wallet.id,wallet.currency])).rows[0];
      if(!result)throw new Error('Wallet currency configuration unavailable');return {id:wallet.id,...result};
    });
  }
  history(authorization:string|undefined,cursor:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx,actor)=>{
      const wallet=await this.owned(tx,actor);
      const result=await tx.query(`SELECT e.seq::text,e.transaction_id,e.bucket,e.direction,e.amount_v::text,t.purpose,t.occurred_at
        FROM wallet.ledger_entry e JOIN wallet.ledger_transaction t ON t.id=e.transaction_id
        WHERE e.account_id=$1 ${cursor?'AND e.seq<$2':''} ORDER BY e.seq DESC LIMIT 51`,cursor?[wallet.id,cursor]:[wallet.id]);
      const entries=result.rows.slice(0,50);return {entries,next_cursor:result.rows.length>50?entries.at(-1)!.seq:null};
    });
  }
}
