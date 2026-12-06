import {Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {SandboxLedgerPort} from '../infrastructure/sandbox-ledger-port.js';

@Injectable()
export class ParticipationHoldPort {
  async lockParticipantsWithin(tx:Transaction,users:string[]){
    const wallets=await tx.query('SELECT id FROM wallet.wallet_account WHERE user_id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',[users]);
    if(wallets.rowCount!==new Set(users).size)throw new ApplicationError('WALLET_NOT_INITIALIZED');
  }
  async assertQueueHoldsWithin(tx:Transaction,queue:string,ids:string[]){
    if((await tx.query("SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1 AND status IN ('HELD','CAPTURED') AND NOT(id=ANY($2::uuid[])) LIMIT 1",[queue,ids])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  }
  async hasQueueCommitmentsWithin(tx:Transaction,queue:string){return !!(await tx.query('SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1 LIMIT 1',[queue])).rowCount;}
  private readonly ledger=new SandboxLedgerPort();
  private async walletWithin(tx:Transaction,actor:string){
    const wallet=(await tx.query<{id:string}>("SELECT id FROM wallet.wallet_account WHERE user_id=$1 AND account_type='USER' AND currency='FAKE_V' FOR UPDATE",[actor])).rows[0];
    if(!wallet)throw new ApplicationError('WALLET_NOT_INITIALIZED');return wallet.id;
  }
  async assertHeldWithin(tx:Transaction,actor:string,queue:string,team:string,id:string|null,amount:string){
    if(amount==='0'){if(id!==null||(await tx.query("SELECT 1 FROM wallet.participation_hold WHERE user_id=$1 AND queue_id=$2 AND status='HELD'",[actor,queue])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return;}
    if(!id||!(await tx.query("SELECT 1 FROM wallet.participation_hold WHERE id=$1 AND user_id=$2 AND queue_id=$3 AND team_id=$4 AND status='HELD' AND amount_v=$5",[id,actor,queue,team,amount])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  }
  async holdWithin(tx:Transaction,store:FoundationStore,input:{actor:string;queue:string;team:string;amount:string;correlation:string}){
    if(!/^(0|[1-9][0-9]{0,18})$/.test(input.amount)||BigInt(input.amount)>9223372036854775807n)throw new ApplicationError('REGISTRATION_CONTRACT_NOT_READY');
    if((await tx.query("SELECT 1 FROM wallet.participation_hold WHERE user_id=$1 AND queue_id=$2 AND status='HELD'",[input.actor,input.queue])).rowCount)throw new ApplicationError('ACTIVE_HOLD_EXISTS');
    if(input.amount==='0')return null;
    const wallet=await this.walletWithin(tx,input.actor);
    const available=(await tx.query<{amount:string}>(`SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0)::text AS amount
      FROM wallet.ledger_entry WHERE account_id=$1 AND bucket='AVAILABLE'`,[wallet])).rows[0]!.amount;
    if(BigInt(available)<BigInt(input.amount))throw new ApplicationError('INSUFFICIENT_V');
    const id=randomUUID(),posted=await this.ledger.postWithin(tx,store,input.actor,input.correlation,{reference:`REG_HOLD:${id}`,purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
      {accountId:wallet,bucket:'AVAILABLE',direction:'DEBIT',amountV:input.amount},{accountId:wallet,bucket:'HELD',direction:'CREDIT',amountV:input.amount}]});
    await tx.query(`INSERT INTO wallet.participation_hold(id,user_id,queue_id,team_id,amount_v,status,ledger_transaction_id)
      VALUES ($1,$2,$3,$4,$5,'HELD',$6)`,[id,input.actor,input.queue,input.team,input.amount,posted.id]);
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'PARTICIPATION_HOLD_CREATED',eventVersion:1,aggregateType:'PARTICIPATION_HOLD',aggregateId:id,aggregateVersion:'1',correlationId:input.correlation,occurredAt:new Date().toISOString(),payload:{hold_id:id,queue_id:input.queue,user_id:input.actor,amount_v:input.amount,currency:'FAKE_V'}});
    return {id,amount_v:input.amount,status:'HELD' as const};
  }
  async releaseWithin(tx:Transaction,store:FoundationStore,input:{actor:string;queue:string;team:string;id:string|null;amount:string;correlation:string}){
    if(input.amount==='0'){await this.assertHeldWithin(tx,input.actor,input.queue,input.team,input.id,input.amount);return null;}
    const wallet=await this.walletWithin(tx,input.actor);
    const hold=(await tx.query<{id:string;status:string;amount_v:string}>(`SELECT id,status,amount_v::text FROM wallet.participation_hold
      WHERE id=$1 AND user_id=$2 AND queue_id=$3 AND team_id=$4 FOR UPDATE`,[input.id,input.actor,input.queue,input.team])).rows[0];
    if(!hold||hold.amount_v!==input.amount||!['HELD','RELEASED'].includes(hold.status))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    if(hold.status==='RELEASED')return {id:hold.id,status:'RELEASED' as const};
    const posted=await this.ledger.postWithin(tx,store,input.actor,input.correlation,{reference:`REG_RELEASE:${hold.id}`,purpose:'SANDBOX_INTERNAL_MOVEMENT',lines:[
      {accountId:wallet,bucket:'HELD',direction:'DEBIT',amountV:input.amount},{accountId:wallet,bucket:'AVAILABLE',direction:'CREDIT',amountV:input.amount}]});
    await tx.query("UPDATE wallet.participation_hold SET status='RELEASED',release_transaction_id=$2,updated_at=clock_timestamp() WHERE id=$1",[hold.id,posted.id]);
    return {id:hold.id,status:'RELEASED' as const};
  }
}
