import {settlementAmount} from './sandbox-settlement.js';

export type ObligationPaymentFact={id:string;journal_id:string;sequence:number;amount_v:string;base_v:string;penalty_surplus_v:string};
export type ObligationCompensationSource={obligation_id:string;user_id:string;principal_v:string;base_due_v:string;penalty_surplus_due_v:string;payments:ObligationPaymentFact[]};
export type IndependentAppealDecision={appeal_id:string;decision_id:string;obligation_id:string;user_id:string;outcome:'WAIVE_ADDITIONAL_OBLIGATION';status:'FINAL';original_decider_id:string;maker_id:string;checker_id:string};

/** Append-only FULL additional-obligation waiver. Never fee/prize/result reversal authority. */
export function obligationCompensationPlan(source:ObligationCompensationSource,decision:IndependentAppealDecision){
 const d=decision,s=source,actors=[d.original_decider_id,d.maker_id,d.checker_id,s.user_id];
 const uuid=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
 if(d.outcome!=='WAIVE_ADDITIONAL_OBLIGATION'||d.status!=='FINAL'||d.obligation_id!==s.obligation_id||d.user_id!==s.user_id||![s.obligation_id,d.appeal_id,d.decision_id,...actors].every(uuid)||new Set(actors).size!==actors.length)throw new RangeError('Independent final appeal and maker/checker required');
 const principal=settlementAmount(s.principal_v),base=settlementAmount(s.base_due_v),surplus=settlementAmount(s.penalty_surplus_due_v);
 if(principal<=0n||principal!==base+surplus||source.payments.length>10000)throw new RangeError('Exact original obligation required');
 let paid=0n,basePaid=0n,surplusPaid=0n;const ids=new Set<string>(),journals=new Set<string>();
 for(const [index,p] of s.payments.entries()){
  const amount=settlementAmount(p.amount_v),b=settlementAmount(p.base_v),extra=settlementAmount(p.penalty_surplus_v),remainingBase=base-basePaid;
  if(p.sequence!==index+1||!uuid(p.id)||!uuid(p.journal_id)||ids.has(p.id)||journals.has(p.journal_id)||amount<=0n||b!==(amount<remainingBase?amount:remainingBase)||extra!==amount-b)throw new RangeError('Exact ordered original payments required');
  ids.add(p.id);journals.add(p.journal_id);paid+=amount;basePaid+=b;surplusPaid+=extra;
 }
 if(paid>principal||basePaid>base||surplusPaid>surplus)throw new RangeError('Original obligation overpaid');
 return {obligation_id:s.obligation_id,user_id:s.user_id,decision_id:d.decision_id,write_off_v:(principal-paid).toString(),write_off_base_v:(base-basePaid).toString(),write_off_surplus_v:(surplus-surplusPaid).toString(),refund_v:paid.toString(),refund_base_v:basePaid.toString(),refund_surplus_v:surplusPaid.toString(),payment_refs:s.payments.map(p=>({id:p.id,journal_id:p.journal_id})),clears_restriction:false as const};
}
