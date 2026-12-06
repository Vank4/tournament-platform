import {exceptionSettlementPlan,type ExceptionSource,type ExceptionCollection,type CompletedCommission} from '../domain/exception-settlement.js';
import {exceptionJournals,reconcileExceptionExecution,type ExceptionAccounts,type JournalFact} from '../domain/exception-journals.js';
import type {SandboxJournal} from '../domain/sandbox-journal.js';
import {walkoverPrizePlan} from '../domain/walkover-prize-plan.js';
import {finalWalkoverEffects,type FinalWalkoverFacts} from '../../tournament/application/final-walkover-port.js';

export type ExceptionAuthority={instance_id:string;outcome_id:string;source_hash:string;plan_hash:string;finality_hash:string;revision:string;source:ExceptionSource;collection:ExceptionCollection;commission:CompletedCommission|null;final:FinalWalkoverFacts};
export type ExceptionReceipt={instance_id:string;outcome_id:string;source_hash:string;plan_hash:string;finality_hash:string;revision:string;proof_hash:string;financial_finality:true};
export interface ExceptionExecutionUnit {
 /** Staff FINANCE+TOURNAMENT_OPERATIONS, fresh MFA, nonparticipant, valid key; before writes. */
 authorizeAndLock(instance:string,key:string):Promise<void>;
 /** Public owner ports only. Includes FINAL/appeal policy, canonical source and current restriction checks. */
 authority(instance:string):Promise<ExceptionAuthority>;
 existing(instance:string):Promise<ExceptionReceipt|undefined>;
 /** Existing execution must be fully reconciled, never trusted just because it has a receipt. */
 verifyExisting(receipt:ExceptionReceipt,authority:ExceptionAuthority):Promise<void>;
 accounts(authority:ExceptionAuthority):Promise<ExceptionAccounts>;
 assertOriginalHolds(authority:ExceptionAuthority,captures:ReturnType<typeof exceptionSettlementPlan>['captures']):Promise<void>;
 assertCapturedHolds(authority:ExceptionAuthority,captures:ReturnType<typeof exceptionSettlementPlan>['captures']):Promise<void>;
 assertRecipients(users:string[],commission:CompletedCommission|null):Promise<void>;
 post(journal:SandboxJournal):Promise<{id:string}>;
 captureHold(hold:string,journal:string):Promise<void>;
 /** Exact execution journals plus reserved-account history; rejects unknown movements. */
 evidence(instance:string):Promise<{journals:JournalFact[];balances:Record<string,string>}>;
 hash(value:unknown):string;
 /** Persist immutable receipt + audit/outbox/key, and owner lifecycle/effect handoff atomically. */
 commit(receipt:ExceptionReceipt,authority:ExceptionAuthority,effects:ReturnType<typeof finalWalkoverEffects>):Promise<void>;
}
export interface ExceptionExecutionTransactions {
 /** Each retry is a fresh transaction. Must rollback every write on any error. */
 run<T>(work:(unit:ExceptionExecutionUnit)=>Promise<T>):Promise<T>;
}
const sameAuthority=(a:ExceptionAuthority,b:ExceptionAuthority,hash:(v:unknown)=>string)=>{
 const stable=(v:ExceptionAuthority)=>({...v,final:{...v.final,appeal:{...v.final.appeal,server_now:undefined}}});return hash(stable(a))===hash(stable(b));
};
function validateAuthority(a:ExceptionAuthority,instance:string,hash:(v:unknown)=>string){
 if(a.instance_id!==instance||a.source.instance_id!==instance||a.final.instance_id!==instance||a.outcome_id!==a.final.outcome_id||a.source_hash!==a.final.source_hash||![a.source_hash,a.plan_hash,a.finality_hash].every(h=>/^[a-f0-9]{64}$/.test(h))||!a.revision||JSON.stringify([...a.source.plan.placements].sort((x,y)=>x.position-y.position))!==JSON.stringify([...a.final.placements].sort((x,y)=>x.position-y.position)))throw new Error('Exception canonical authority mismatch');
 finalWalkoverEffects(a.final);
 if(!a.source.walkover_finality||hash(a.source.walkover_finality)!==hash(a.final.appeal.policy))throw new Error('Original reviewed appeal policy mismatch');
 const prize=walkoverPrizePlan(a.source);
 if(hash(a.source)!==a.source_hash||hash({source_hash:a.source_hash,policy:prize.policy,awards:prize.awards})!==a.plan_hash)throw new Error('Immutable source or prize plan hash mismatch');
}
/** Internal only: no HTTP body, no default adapter, no token/event boolean as payout authority. */
export class ExecuteExceptionSettlement {
 constructor(private readonly transactions:ExceptionExecutionTransactions){}
 async execute(instance:string,key:string):Promise<ExceptionReceipt>{
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(instance)||typeof key!=='string'||!/^[A-Za-z0-9_.:-]{8,128}$/.test(key))throw new Error('Invalid execution identity');
  for(let attempt=0;;attempt++)try{return await this.transactions.run(async unit=>{
   await unit.authorizeAndLock(instance,key);
   const authority=structuredClone(await unit.authority(instance));validateAuthority(authority,instance,v=>unit.hash(v));
   const old=await unit.existing(instance);
   if(old){if(old.instance_id!==instance||old.outcome_id!==authority.outcome_id||old.source_hash!==authority.source_hash||old.plan_hash!==authority.plan_hash||old.finality_hash!==authority.finality_hash||old.revision!==authority.revision||old.financial_finality!==true||!/^[a-f0-9]{64}$/.test(old.proof_hash))throw new Error('Immutable execution conflicts with current owner source');await unit.verifyExisting(old,authority);return old;}
   const plan=exceptionSettlementPlan(authority.source,authority.collection,authority.commission),accounts=await unit.accounts(authority);
   await unit.assertOriginalHolds(authority,plan.captures);
   await unit.assertRecipients([...new Set(plan.awards.map(a=>a.user_id))].sort(),authority.commission);
   const expected=exceptionJournals(instance,plan,accounts);
   for(const journal of expected){const posted=await unit.post(journal),capture=plan.captures.find(c=>journal.reference===`EX_CAPTURE:${instance}:${c.hold_id}`);if(capture)await unit.captureHold(capture.hold_id,posted.id);}
   await unit.assertCapturedHolds(authority,plan.captures);
   const actual=await unit.evidence(instance),proof=reconcileExceptionExecution(expected,actual.journals,accounts,plan,actual.balances);
   const current=await unit.authority(instance);validateAuthority(current,instance,v=>unit.hash(v));if(!sameAuthority(authority,current,v=>unit.hash(v)))throw new Error('Owner authority changed before commit');
   const receipt:ExceptionReceipt={instance_id:instance,outcome_id:authority.outcome_id,source_hash:authority.source_hash,plan_hash:authority.plan_hash,finality_hash:authority.finality_hash,revision:authority.revision,proof_hash:unit.hash({authority:authority.finality_hash,plan,proof}),financial_finality:true};
   await unit.commit(receipt,authority,finalWalkoverEffects(authority.final));return receipt;
  });}catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code?:string}).code??''))continue;throw error;}
 }
}
