import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export type Obligation={id:string;user_id:string;instance_id:string;terms_id:string;policy_version:string;source_kind:string;created_at:Date;principal_v:string;base_due_v:string;penalty_surplus_due_v:string;base_account_id:string|null;penalty_account_id:string|null;paid_v:string;remaining_v:string;base_paid_v:string;sequence:number;waived_v?:string;refunded_v?:string};
@Injectable()
export class PenaltyObligationPort {
 async rowsWithin(tx:Transaction,user:string,cursor?:string,limit=51,id?:string):Promise<Obligation[]>{
  return (await tx.query<Obligation>(`SELECT o.*,o.principal_v::text,o.base_due_v::text,o.penalty_surplus_due_v::text,
   COALESCE(p.paid,0)::text AS paid_v,(CASE WHEN c.obligation_id IS NOT NULL THEN 0 ELSE o.principal_v::numeric-COALESCE(p.paid,0) END)::text AS remaining_v,COALESCE(p.base_paid,0)::text AS base_paid_v,COALESCE(p.sequence,0)::int AS sequence,COALESCE(c.write_off_v,0)::text AS waived_v,COALESCE(c.refund_v,0)::text AS refunded_v
   FROM wallet.penalty_obligation o LEFT JOIN LATERAL(SELECT sum(amount_v::numeric) paid,sum(base_v::numeric) base_paid,max(sequence) sequence FROM wallet.penalty_obligation_payment WHERE obligation_id=o.id) p ON true
   LEFT JOIN wallet.effective_obligation_compensation c ON c.obligation_id=o.id
   WHERE o.user_id=$1 AND ($2::uuid IS NULL OR o.id>$2) AND ($4::uuid IS NULL OR o.id=$4) ORDER BY o.id LIMIT $3`,[user,cursor??null,Math.min(limit,501),id??null])).rows;
 }
 async hasOutstandingWithin(tx:Transaction,user:string,registeredAt?:Date){
  return !!(await tx.query(`SELECT 1 FROM wallet.penalty_obligation o WHERE o.user_id=$1 AND ($2::timestamptz IS NULL OR o.created_at<=$2)
   AND NOT EXISTS(SELECT 1 FROM wallet.effective_obligation_compensation WHERE obligation_id=o.id)
   AND o.principal_v::numeric>COALESCE((SELECT sum(amount_v::numeric) FROM wallet.penalty_obligation_payment WHERE obligation_id=o.id),0) LIMIT 1`,[user,registeredAt??null])).rowCount;
 }
 async ownedWithin(tx:Transaction,user:string,id:string):Promise<Obligation|undefined>{return (await this.rowsWithin(tx,user,undefined,1,id))[0];}
 assertTotals(o:Obligation){if(BigInt(o.remaining_v)<0n||BigInt(o.paid_v)<0n||BigInt(o.waived_v??'0')<0n||BigInt(o.refunded_v??'0')<0n||BigInt(o.refunded_v??'0')>BigInt(o.paid_v)||BigInt(o.principal_v)!==BigInt(o.remaining_v)+BigInt(o.paid_v)+BigInt(o.waived_v??'0'))throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');}
}
