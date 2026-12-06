import {INT64_MAX} from './sandbox-journal.js';

/** Exact allocation, no client-selected amount and no access to HELD funds. */
export function penaltyPayment(available:string,remaining:string,baseRemaining:string){
 const values=[available,remaining,baseRemaining];
 if(values.some(v=>! /^(0|[1-9][0-9]*)$/.test(v)||BigInt(v)>INT64_MAX))throw new RangeError('Invalid obligation amounts');
 const [a,r,b]=values.map(BigInt) as [bigint,bigint,bigint];
 if(b>r)throw new RangeError('Invalid obligation allocation');
 const amount=a<r?a:r,base=amount<b?amount:b;
 return {amount_v:amount.toString(),base_v:base.toString(),penalty_surplus_v:(amount-base).toString(),remaining_v:(r-amount).toString()};
}
