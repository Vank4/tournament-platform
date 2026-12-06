import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {queryRows,type QueryPage} from '../../../shared/validation/query-page.js';
@Injectable()
export class BackofficeWalletQueryPort {
 async remunerationWithin(tx:Transaction,user:string){return (await tx.query(`WITH paid AS (
 SELECT 'LEGACY'::text AS source,paid_at AS paid_at,amount_v FROM wallet.operator_commission_entitlement WHERE operator_user_id=$1 AND status='PAID' AND paid_at IS NOT NULL
 UNION ALL SELECT 'REVIEWED_SETTLEMENT',p.paid_at,e.amount_v FROM wallet.sandbox_entitlement e JOIN wallet.sandbox_payment p ON p.entitlement_id=e.id WHERE e.user_id=$1 AND e.kind='OPERATOR'
 UNION ALL SELECT 'EXCEPTION_SETTLEMENT',r.created_at,l.amount_v FROM wallet.exception_execution x JOIN wallet.exception_execution_receipt r ON r.instance_id=x.instance_id JOIN wallet.ledger_transaction t ON t.business_reference='EX_OPERATOR:'||x.instance_id::text||':'||$1::text JOIN wallet.ledger_entry l ON l.transaction_id=t.id JOIN wallet.wallet_account a ON a.id=l.account_id WHERE x.commission->>'user_id'=$1::text AND a.user_id=$1 AND l.direction='CREDIT'
 ), days AS (SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date-n)::date AS day FROM generate_series(0,6) n), sources AS (SELECT unnest(ARRAY['LEGACY','REVIEWED_SETTLEMENT','EXCEPTION_SETTLEMENT']) AS source)
 SELECT d.day::text AS day,s.source,COALESCE(sum(p.amount_v),0)::text AS amount FROM days d CROSS JOIN sources s LEFT JOIN paid p ON (p.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d.day AND p.source=s.source GROUP BY d.day,s.source ORDER BY d.day,s.source`,[user])).rows;}
 ledgerWithin(tx:Transaction,p:QueryPage){return queryRows(tx,`SELECT t.id,t.business_reference AS "businessReference",t.request_hash AS "requestHash",t.occurred_at AS timestamp,t.purpose AS "referenceType",'COMMITTED'::text AS status,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('account',e.account_id,'bucket',e.bucket,'amount',e.amount_v::text,'lineNo',e.line_no) ORDER BY e.line_no) FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='DEBIT'),'[]'::jsonb) AS debits,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('account',e.account_id,'bucket',e.bucket,'amount',e.amount_v::text,'lineNo',e.line_no) ORDER BY e.line_no) FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='CREDIT'),'[]'::jsonb) AS credits
 FROM wallet.ledger_transaction t WHERE ($1::text IS NULL OR t.purpose=$1) ORDER BY t.occurred_at DESC,t.id DESC`,[p.filter],p);}
 async heldWithin(tx:Transaction,queues:readonly string[]){return (await tx.query<{queue_id:string;amount:string}>(`SELECT queue_id,COALESCE(sum(amount_v),0)::text AS amount FROM wallet.participation_hold WHERE status='HELD' AND queue_id=ANY($1::uuid[]) GROUP BY queue_id`,[queues])).rows;}
 async totalHeldWithin(tx:Transaction){return (await tx.query<{amount:string}>("SELECT COALESCE(sum(amount_v),0)::text AS amount FROM wallet.participation_hold WHERE status='HELD'")).rows[0]!.amount;}
 async ledgerHealthWithin(tx:Transaction){
  const core=(await tx.query<{heldCount:number;pendingPayouts:number;ledgerTxCount:number;ledgerDeltaV:string}>(`SELECT
   (SELECT count(*)::int FROM wallet.participation_hold WHERE status='HELD') AS "heldCount",
   (SELECT count(*)::int FROM wallet.prize_entitlement WHERE status='PENDING') AS "pendingPayouts",
   (SELECT count(*)::int FROM wallet.ledger_transaction) AS "ledgerTxCount",
   (SELECT (COALESCE(sum(amount_v) FILTER (WHERE direction='DEBIT'),0)-COALESCE(sum(amount_v) FILTER (WHERE direction='CREDIT'),0))::text FROM wallet.ledger_entry) AS "ledgerDeltaV"`)).rows[0]!;
  let pendingDeposits=0;
  let pendingDepositItems:Array<{rawId:string;amountV:string;bankRefCode:string;createdAt:string}>=[];
  await tx.query('SAVEPOINT sp_overview_deposits');
  try{
   const dep=(await tx.query<{resource_id:string;metadata:Record<string,unknown>|null;occurred_at:Date}>(`SELECT c.resource_id::text AS resource_id,c.metadata,c.occurred_at
    FROM audit.audit_log c
    WHERE c.resource_type='DEPOSIT_REQUEST' AND c.action IN ('DEPOSIT_REQUEST_CREATED','DEPOSIT_SUBMITTED')
      AND NOT EXISTS (
        SELECT 1 FROM audit.audit_log d
        WHERE d.resource_type='DEPOSIT_REQUEST' AND d.resource_id=c.resource_id AND d.action LIKE 'DEPOSIT_DECISION_%'
      )
    ORDER BY c.occurred_at ASC LIMIT 20`)).rows;
   pendingDeposits=dep.length;
   pendingDepositItems=dep.slice(0,8).map(r=>({
    rawId:r.resource_id,
    amountV:String(r.metadata?.amountV??0),
    bankRefCode:String(r.metadata?.bankRefCode??''),
    createdAt:r.occurred_at instanceof Date?r.occurred_at.toISOString():String(r.occurred_at),
   }));
  }catch{
   await tx.query('ROLLBACK TO SAVEPOINT sp_overview_deposits');
  }finally{
   await tx.query('RELEASE SAVEPOINT sp_overview_deposits');
  }
  return {...core,pendingDeposits,pendingDepositItems};
 }
 async pendingPayoutGroupsWithin(tx:Transaction,limit=8){
  return (await tx.query<{rawId:string;tournamentName:string;recipientCount:number;totalAmountV:string;oldestCreatedAt:Date}>(`SELECT
   p.tournament_instance_id::text AS "rawId",
   COALESCE(t.name,'Giải đấu') AS "tournamentName",
   count(*)::int AS "recipientCount",
   COALESCE(sum(p.amount_v),0)::bigint::text AS "totalAmountV",
   min(p.created_at) AS "oldestCreatedAt"
   FROM wallet.prize_entitlement p
   LEFT JOIN tournament.tournament_instance i ON i.id=p.tournament_instance_id
   LEFT JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id
   LEFT JOIN tournament.tournament_template t ON t.id=s.template_id
   WHERE p.status='PENDING'
   GROUP BY p.tournament_instance_id,t.name
   ORDER BY min(p.created_at) ASC LIMIT $1`,[limit])).rows;
 }
 async recentLedgerSummaryWithin(tx:Transaction,limit=10){
  return (await tx.query<{rawId:string;businessReference:string|null;referenceType:string;timestamp:Date;debitAccount:string|null;creditAccount:string|null;amountV:string}>(`SELECT
   t.id::text AS "rawId",
   t.business_reference AS "businessReference",
   t.purpose AS "referenceType",
   t.occurred_at AS timestamp,
   (SELECT e.account_id::text||' ('||e.bucket||')' FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='DEBIT' ORDER BY e.line_no LIMIT 1) AS "debitAccount",
   (SELECT e.account_id::text||' ('||e.bucket||')' FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='CREDIT' ORDER BY e.line_no LIMIT 1) AS "creditAccount",
   COALESCE((SELECT sum(e.amount_v) FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='DEBIT'),0)::bigint::text AS "amountV"
   FROM wallet.ledger_transaction t
   ORDER BY t.occurred_at DESC,t.id DESC LIMIT $1`,[limit])).rows;
 }
 async cashflowSeriesWithin(tx:Transaction){
  const series=(await tx.query<{day:string;inflowV:string;outflowV:string;txCount:number}>(`WITH days AS (
   SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - n)::date AS day
   FROM generate_series(6,0,-1) n
  ), tx_sums AS (
   SELECT
    (t.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
    t.purpose,
    COALESCE((SELECT sum(e.amount_v) FROM wallet.ledger_entry e WHERE e.transaction_id=t.id AND e.direction='DEBIT'),0) AS amount_v
   FROM wallet.ledger_transaction t
   WHERE t.occurred_at >= clock_timestamp() - interval '8 days'
  )
  SELECT
   to_char(d.day,'DD/MM') AS day,
   COALESCE(sum(s.amount_v) FILTER (WHERE s.purpose ILIKE '%DEPOSIT%' OR s.purpose ILIKE '%HOLD%' OR s.purpose ILIKE '%CAPTURE%' OR s.purpose ILIKE '%FEE%' OR s.purpose ILIKE '%ENTRY%' OR s.purpose ILIKE '%TOPUP%'),0)::bigint::text AS "inflowV",
   COALESCE(sum(s.amount_v) FILTER (WHERE s.purpose ILIKE '%PAYOUT%' OR s.purpose ILIKE '%PRIZE%' OR s.purpose ILIKE '%SETTLEMENT%' OR s.purpose ILIKE '%REFUND%' OR s.purpose ILIKE '%COMMISSION%' OR s.purpose ILIKE '%WITHDRAW%'),0)::bigint::text AS "outflowV",
   count(s.day)::int AS "txCount"
  FROM days d
  LEFT JOIN tx_sums s ON s.day=d.day
  GROUP BY d.day
  ORDER BY d.day ASC`)).rows;
  let penaltyPrincipalV='0';
  let penaltyPaidV='0';
  await tx.query('SAVEPOINT sp_overview_penalties');
  try{
   const pen=(await tx.query<{principalV:string;paidV:string}>(`SELECT
    (SELECT COALESCE(sum(principal_v),0)::bigint::text FROM wallet.penalty_obligation) AS "principalV",
    (SELECT COALESCE(sum(amount_v),0)::bigint::text FROM wallet.penalty_obligation_payment) AS "paidV"`)).rows[0];
   if(pen){penaltyPrincipalV=pen.principalV;penaltyPaidV=pen.paidV;}
  }catch{
   await tx.query('ROLLBACK TO SAVEPOINT sp_overview_penalties');
  }finally{
   await tx.query('RELEASE SAVEPOINT sp_overview_penalties');
  }
  const unpaidPenaltyV=String(Math.max(0,Number(penaltyPrincipalV)-Number(penaltyPaidV)));
  return {series,penaltyPrincipalV,penaltyPaidV,unpaidPenaltyV};
 }
 async commissionWithin(tx:Transaction,user:string){return (await tx.query(`WITH owned AS (
 SELECT 'LEGACY'::text AS source,status,amount_v FROM wallet.operator_commission_entitlement WHERE operator_user_id=$1
 UNION ALL SELECT 'REVIEWED_SETTLEMENT',CASE WHEN p.entitlement_id IS NULL THEN 'ENTITLED' ELSE 'PAID' END,e.amount_v FROM wallet.sandbox_entitlement e LEFT JOIN wallet.sandbox_payment p ON p.entitlement_id=e.id WHERE e.user_id=$1 AND e.kind='OPERATOR'
 UNION ALL SELECT 'EXCEPTION_SETTLEMENT','PAID',l.amount_v FROM wallet.exception_execution x JOIN wallet.exception_execution_receipt r ON r.instance_id=x.instance_id JOIN wallet.ledger_transaction t ON t.business_reference='EX_OPERATOR:'||x.instance_id::text||':'||$1::text JOIN wallet.ledger_entry l ON l.transaction_id=t.id JOIN wallet.wallet_account a ON a.id=l.account_id WHERE x.commission->>'user_id'=$1::text AND a.user_id=$1 AND l.direction='CREDIT'
 ) SELECT source,status,sum(amount_v)::text AS amount FROM owned GROUP BY source,status ORDER BY source,status`,[user])).rows;}
}
