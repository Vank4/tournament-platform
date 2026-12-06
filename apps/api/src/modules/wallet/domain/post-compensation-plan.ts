import {settlementAmount} from './sandbox-settlement.js';
export type PostCompensationSource={case_id:string;decision_id:string;obligation_id:string;instance_id:string;user_id:string;original_proof_hash:string;refund_v:string;refund_base_v:string;refund_surplus_v:string;platform_account:string;surplus_account:string|null;user_account:string;payments:unknown[]};
export function fundedCompensation(source:PostCompensationSource,balances:Record<string,string>){
 const total=settlementAmount(source.refund_v),base=settlementAmount(source.refund_base_v),surplus=settlementAmount(source.refund_surplus_v);
 if(total<=0n||base+surplus!==total||!source.platform_account||!source.user_account||surplus>0n&&!source.surplus_account||new Set([source.platform_account,source.user_account,...(source.surplus_account?[source.surplus_account]:[])]).size!==(source.surplus_account?3:2))throw new RangeError('Exact original compensation and independent accounts required');
 const enough=settlementAmount(balances[source.platform_account]??'0')>=base&&(!source.surplus_account||settlementAmount(balances[source.surplus_account]??'0')>=surplus);
 return {funded:enough,refund_v:total.toString(),lines:[...(base>0n?[{accountId:source.platform_account,bucket:'AVAILABLE' as const,direction:'DEBIT' as const,amountV:base.toString()}]:[]),...(surplus>0n?[{accountId:source.surplus_account!,bucket:'AVAILABLE' as const,direction:'DEBIT' as const,amountV:surplus.toString()}]:[]),{accountId:source.user_account,bucket:'AVAILABLE' as const,direction:'CREDIT' as const,amountV:total.toString()}]};
}
