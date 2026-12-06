import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {PenaltyObligationPort,type Obligation} from '../application/penalty-obligation-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {SandboxLedgerPort} from './sandbox-ledger-port.js';
import {penaltyPayment} from '../domain/penalty-payment.js';
import type {LedgerLine} from '../domain/sandbox-journal.js';

function view(o:Obligation){return {id:o.id,instance_id:o.instance_id,policy_version:o.policy_version,reason_code:'UNPAID_PLAYER_FAULT_NO_SHOW',principal_v:o.principal_v,paid_v:o.paid_v,remaining_v:o.remaining_v,waived_v:o.waived_v??'0',refunded_v:o.refunded_v??'0',status:BigInt(o.waived_v??'0')+BigInt(o.refunded_v??'0')>0n?'WAIVED':o.remaining_v==='0'?'PAID':'UNPAID',created_at:o.created_at.toISOString()};}
@Injectable()
export class PenaltyPaymentService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PenaltyObligationPort) private readonly obligations:PenaltyObligationPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort){}
 list(authorization:string|undefined,cursor?:string){return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.limit('penalty-read-actor',actor);const rows=await this.obligations.rowsWithin(tx,actor,cursor);
  rows.forEach(o=>this.obligations.assertTotals(o));return {items:rows.slice(0,50).map(view),next_cursor:rows.length>50?rows[49]!.id:null};
 });}
 detail(authorization:string|undefined,id:string){id=uuid(id).toLowerCase();return this.auth.withSessionActor(authorization,async(tx,actor)=>{
  await this.auth.limit('penalty-read-actor',actor);const o=await this.obligations.ownedWithin(tx,actor,id);if(!o)throw new NotFoundException();this.obligations.assertTotals(o);
  const payments=(await tx.query<{id:string;journal_id:string;amount_v:string;created_at:Date}>(`SELECT id,journal_id,amount_v::text,created_at FROM wallet.penalty_obligation_payment WHERE obligation_id=$1 ORDER BY sequence DESC LIMIT 51`,[id])).rows;
  return {...view(o),payments:payments.slice(0,50).map(p=>({...p,created_at:p.created_at.toISOString()})),older_payments:payments.length>50};
 });}
 async pay(authorization:string|undefined,id:string,key:string|undefined,correlation:string){
  id=uuid(id).toLowerCase();const mutationKey=idempotencyKey(key);
  for(let attempt=0;;attempt++)try{return await this.auth.withSessionActor(authorization,async(tx,actor,store)=>{
   await this.auth.limit('penalty-payment-actor',actor);
   const o=await this.obligations.ownedWithin(tx,actor,id);if(!o)throw new NotFoundException();this.obligations.assertTotals(o);
   return (await store.executeOnceWithin(tx,{actorId:actor,command:`PENALTY_PAYMENT:${id}`,key:mutationKey,requestHash:hashToken('{}')},async()=>{
    if(o.remaining_v==='0')return {status:200,body:{obligation:view(o),payment:null,participation_restricted:(await this.restrictions.statusWithin(tx,actor)).restricted}};
    const wallet=(await tx.query<{id:string}>(`SELECT id FROM wallet.wallet_account WHERE user_id=$1 AND account_type='USER' AND currency='FAKE_V'`,[actor])).rows[0];
    if(!wallet)throw new ApplicationError('WALLET_NOT_INITIALIZED');
    for(const account of [...new Set([wallet.id,o.base_account_id,o.penalty_account_id].filter((v):v is string=>v!==null))].sort()){
     if(!(await tx.query('SELECT id FROM wallet.wallet_account WHERE id=$1 FOR UPDATE',[account])).rowCount)throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');
    }
    for(const destination of [o.base_account_id,o.penalty_account_id].filter((v):v is string=>v!==null))if(!(await tx.query(`SELECT 1 FROM wallet.wallet_account WHERE id=$1 AND account_type='SANDBOX_CLEARING' AND currency='FAKE_V' AND NOT EXISTS(SELECT 1 FROM wallet.sandbox_fund_account WHERE account_id=$1)`,[destination])).rowCount)throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');
    const available=(await tx.query<{amount:string}>(`SELECT COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0)::text amount FROM wallet.ledger_entry WHERE account_id=$1 AND bucket='AVAILABLE'`,[wallet.id])).rows[0]!.amount;
    let plan;try{plan=penaltyPayment(available,o.remaining_v,(BigInt(o.base_due_v)-BigInt(o.base_paid_v)).toString());}catch{throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');}
    if(plan.amount_v==='0')throw new ApplicationError('INSUFFICIENT_V');
    const lines:LedgerLine[]=[{accountId:wallet.id,bucket:'AVAILABLE',direction:'DEBIT',amountV:plan.amount_v}];
    if(plan.base_v!=='0')lines.push({accountId:o.base_account_id!,bucket:'AVAILABLE',direction:'CREDIT',amountV:plan.base_v});
    if(plan.penalty_surplus_v!=='0')lines.push({accountId:o.penalty_account_id!,bucket:'AVAILABLE',direction:'CREDIT',amountV:plan.penalty_surplus_v});
    const sequence=o.sequence+1,payment=randomUUID(),journal=await new SandboxLedgerPort().postWithin(tx,store,actor,correlation,{reference:`PENALTY:${id}:${sequence}`,purpose:'SANDBOX_PENALTY_PAYMENT',lines});
    await tx.query(`INSERT INTO wallet.penalty_obligation_payment(id,obligation_id,user_id,sequence,amount_v,base_v,penalty_surplus_v,journal_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[payment,id,actor,sequence,plan.amount_v,plan.base_v,plan.penalty_surplus_v,journal.id]);
    const status=await this.restrictions.statusWithin(tx,actor),updated=await this.obligations.ownedWithin(tx,actor,id);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'PENALTY_OBLIGATION_PAYMENT',resourceType:'PENALTY_OBLIGATION',resourceId:id,correlationId:correlation,metadata:{payment_id:payment,journal_id:journal.id,amount_v:plan.amount_v}});
    for(const eventType of plan.remaining_v==='0'?['PENALTY_OBLIGATION_PAID',...(!status.restricted?['RESTRICTION_CLEARED']:[])]:[]){
     await store.appendOutbox(tx,{eventId:randomUUID(),eventType,eventVersion:1,aggregateType:'PENALTY_OBLIGATION',aggregateId:id,aggregateVersion:String(sequence),correlationId:correlation,occurredAt:new Date().toISOString(),payload:{obligation_id:id,payment_id:payment,user_id:actor}});
    }
    return {status:200,body:{obligation:view(updated!),payment:{id:payment,journal_id:journal.id,amount_v:plan.amount_v},participation_restricted:status.restricted}};
   })).body;
  });}catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code:string}).code))continue;throw error;}
 }
}
