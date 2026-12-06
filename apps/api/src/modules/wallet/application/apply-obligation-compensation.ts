import {obligationCompensationPlan,type ObligationCompensationSource,type IndependentAppealDecision} from '../domain/obligation-compensation.js';
import type {SandboxJournal} from '../domain/sandbox-journal.js';
import {validateJournal} from '../domain/sandbox-journal.js';

export type CompensationSource={obligation:ObligationCompensationSource;decision:IndependentAppealDecision;revision:string;source_hash:string};
export type CompensationReceipt={obligation_id:string;decision_id:string;plan_hash:string;refund_v:string;write_off_v:string;journal_id:string|null};
type Source=CompensationSource;
type Receipt=CompensationReceipt;
export interface CompensationUnit {
 /** Verify staff+MFA+maker/checker independence; lock identity, original obligation and accounts. */
 authorizeAndLock(obligation:string,key:string):Promise<void>;
 /** Revalidate immutable final appeal decision and every original payment journal via owner ports. */
 source(obligation:string):Promise<Source>;
 existing(obligation:string):Promise<Receipt|undefined>;
 verifyExisting(receipt:Receipt,source:Source):Promise<void>;
 accounts(source:Source):Promise<{user:string;base:string|null;surplus:string|null;base_available_v:string;surplus_available_v:string}>;
 post(journal:SandboxJournal):Promise<{id:string}>;
 hash(value:unknown):string;
 /** Append immutable correction, audit/outbox; obligation owner derives effective debt and restrictions. */
 commit(receipt:Receipt,source:Source,plan:ReturnType<typeof obligationCompensationPlan>):Promise<void>;
}
export interface CompensationTransactions {run<T>(work:(unit:CompensationUnit)=>Promise<T>):Promise<T>;}
/** Internal transaction coordinator. Requires a real reviewed authority adapter before exposure. */
export class ApplyObligationCompensation {
 constructor(private readonly transactions:CompensationTransactions){}
 async execute(obligation:string,key:string){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(obligation)||typeof key!=='string'||!/^[A-Za-z0-9_.:-]{8,128}$/.test(key))throw new Error('Invalid compensation identity');
  for(let attempt=0;;attempt++)try{return await this.transactions.run(async unit=>{
   await unit.authorizeAndLock(obligation,key);const source=structuredClone(await unit.source(obligation));
   if(source.obligation.obligation_id!==obligation||!/^[a-f0-9]{64}$/.test(source.source_hash)||!source.revision)throw new Error('Original compensation source required');
   const plan=obligationCompensationPlan(source.obligation,source.decision),hash=unit.hash({source,plan}),old=await unit.existing(obligation);
   if(old){if(old.plan_hash!==hash||old.obligation_id!==obligation||old.decision_id!==plan.decision_id||old.refund_v!==plan.refund_v||old.write_off_v!==plan.write_off_v)throw new Error('Compensation source conflict');await unit.verifyExisting(old,source);return old;}
   let journal:string|null=null;
   if(plan.refund_v!=='0'){
    const accounts=await unit.accounts(source);const amount=(v:string)=>{if(!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>9223372036854775807n)throw new Error('Invalid compensation balance');return BigInt(v);};
    if(amount(accounts.base_available_v)<BigInt(plan.refund_base_v)||amount(accounts.surplus_available_v)<BigInt(plan.refund_surplus_v))throw new Error('FINANCE_ATTENTION: original refund sources insufficient');
    const sources=[...(plan.refund_base_v!=='0'?[{account:accounts.base,amount:plan.refund_base_v}]:[]),...(plan.refund_surplus_v!=='0'?[{account:accounts.surplus,amount:plan.refund_surplus_v}]:[])];
    if(sources.some(s=>!s.account||s.account===accounts.user)||new Set(sources.map(s=>s.account)).size!==sources.length)throw new Error('Independent original refund accounts required');
    const movement:SandboxJournal={reference:`EX_WAIVER:${obligation}`,purpose:'TOURNAMENT_SETTLEMENT',lines:[...sources.map(s=>({accountId:s.account!,bucket:'AVAILABLE' as const,direction:'DEBIT' as const,amountV:s.amount})),{accountId:accounts.user,bucket:'AVAILABLE',direction:'CREDIT',amountV:plan.refund_v}]};
    validateJournal(movement);journal=(await unit.post(movement)).id;
   }
   if(unit.hash(await unit.source(obligation))!==unit.hash(source))throw new Error('Compensation source changed before commit');
   const receipt:Receipt={obligation_id:obligation,decision_id:plan.decision_id,plan_hash:hash,refund_v:plan.refund_v,write_off_v:plan.write_off_v,journal_id:journal};await unit.commit(receipt,source,plan);return receipt;
  });}catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code?:string}).code??''))continue;throw error;}
 }
}
