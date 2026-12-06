import {settlementAmount} from './sandbox-settlement.js';
import {noShowWalletPlan,type NoShowWalletSource} from './no-show-wallet-plan.js';
import {walkoverPrizePlan,type WalkoverPrizeSource} from './walkover-prize-plan.js';

export type ExceptionSource=NoShowWalletSource & WalkoverPrizeSource & {
 walkover_finality?:{policy_version:string;appeal_window_seconds:86400;starts_at:'DECISION_NOTIFICATION_DELIVERED'};
 pricing:NoShowWalletSource['pricing'] & WalkoverPrizeSource['pricing'] & {expected_gross_v:string;operator_v:string;platform_v:string};
};
export type ExceptionCollection={base_collected_v:string;penalty_surplus_collected_v:string;outstanding_v:string;waived_v?:string};
export type CompletedCommission={assignment_id:string;user_id:string;policy_version:string;state:'COMPLETED';completion_ref:string};
export class ExceptionNotReady extends Error{}

/** Exact budget plan only. Owner proofs, account locks and journals are separate authority. */
export function exceptionSettlementPlan(source:ExceptionSource,collection:ExceptionCollection,commission:CompletedCommission|null){
 const noShow=noShowWalletPlan(source),prizes=walkoverPrizePlan(source),p=source.pricing;
 const team=settlementAmount(noShow.summary.team_fee_v),gross=settlementAmount(p.expected_gross_v);
 const prize=settlementAmount(p.prize_v),operator=settlementAmount(p.operator_v),platform=settlementAmount(p.platform_v);
 if(gross!==team*2n||gross!==prize+operator+platform)throw new ExceptionNotReady('Original complete budget required');
 if(settlementAmount(collection.outstanding_v)!==0n||settlementAmount(collection.base_collected_v)!==team||settlementAmount(collection.penalty_surplus_collected_v)+settlementAmount(collection.waived_v??'0')!==settlementAmount(noShow.summary.penalty_surplus_v))throw new ExceptionNotReady('Original base must be actual cash; surplus waiver is not cash');
 const winner=source.entries.find(e=>e.entry_id===source.plan.winner_entry_id)!;
 const captures=winner.members.map(m=>({hold_id:m.hold_id!,user_id:m.user_id,team_id:winner.team_id,amount_v:p.fee_v})).sort((a,b)=>a.hold_id<b.hold_id?-1:1);
 if(operator>0n){if(!commission||commission.state!=='COMPLETED'||![commission.assignment_id,commission.user_id,commission.policy_version,commission.completion_ref].every(v=>typeof v==='string'&&!!v.trim())||source.entries.some(e=>e.members.some(m=>m.user_id===commission.user_id)))throw new ExceptionNotReady('Independent completed original assignment required');}
 else if(commission)throw new ExceptionNotReady('Unexpected commission source');
 const awards=[...prizes.awards.map(a=>({kind:'PRIZE' as const,source_id:a.entry_id,user_id:a.user_id,amount_v:a.amount_v,placement:a.position})),...(commission?[{kind:'OPERATOR' as const,source_id:commission.assignment_id,user_id:commission.user_id,amount_v:p.operator_v,placement:null}]:[])].sort((a,b)=>a.kind.localeCompare(b.kind)||a.source_id.localeCompare(b.source_id)||a.user_id.localeCompare(b.user_id));
 if(captures.reduce((n,c)=>n+settlementAmount(c.amount_v),0n)!==team||awards.reduce((n,a)=>n+settlementAmount(a.amount_v),0n)!==prize+operator)throw new ExceptionNotReady('Capture and award conservation required');
 return {captures,awards,losing_base_transfer_v:team.toString(),gross_v:gross.toString(),prize_v:prize.toString(),operator_v:operator.toString(),platform_v:platform.toString(),retained_penalty_surplus_v:collection.penalty_surplus_collected_v};
}

export type ExceptionExecutionPlan=ReturnType<typeof exceptionSettlementPlan>;
