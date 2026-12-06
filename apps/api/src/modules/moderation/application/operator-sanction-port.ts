import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class OperatorSanctionPort {
 async blockedWithin(tx:Transaction,userId:string){return !!(await tx.query(`SELECT 1 FROM moderation.sanction WHERE subject_user_id=$1 AND state IN ('ACTIVE','APPEALED','UPHELD','REDUCED') AND effective_from<=clock_timestamp() AND (expires_at IS NULL OR expires_at>clock_timestamp()) AND sanction_type IN ('OPERATOR_SUSPENSION','TOURNAMENT_SUSPENSION','ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN')`,[userId])).rowCount;}
 async pendingSanctionsWithin(tx:Transaction,limit=8){
  const total=(await tx.query<{count:number}>(`SELECT count(*)::int AS count FROM moderation.sanction WHERE state='DRAFT'`)).rows[0]?.count??0;
  const items=(await tx.query<{rawId:string;caseId:string;subjectUserId:string;subjectUsername:string|null;sanctionType:string;reason:string;createdAt:Date}>(`SELECT
   s.id::text AS "rawId",s.case_id::text AS "caseId",s.subject_user_id::text AS "subjectUserId",
   u.username AS "subjectUsername",s.sanction_type AS "sanctionType",s.reason,s.created_at AS "createdAt"
   FROM moderation.sanction s
   LEFT JOIN identity.user_account u ON u.id=s.subject_user_id
   WHERE s.state='DRAFT'
   ORDER BY s.created_at ASC LIMIT $1`,[limit])).rows;
  return {count:total,items};
 }
 async moderationHealthWithin(tx:Transaction){
  const sanc=(await tx.query<{warnings:number;restrictions:number;tempSuspended:number;permBanned:number;draftSanctions:number}>(`SELECT
   count(*) FILTER (WHERE state IN ('ACTIVE','APPEALED','UPHELD') AND sanction_type='WARNING')::int AS warnings,
   count(*) FILTER (WHERE state IN ('ACTIVE','APPEALED','UPHELD') AND sanction_type IN ('FEATURE_RESTRICTION','TOURNAMENT_SUSPENSION','OPERATOR_SUSPENSION'))::int AS restrictions,
   count(*) FILTER (WHERE state IN ('ACTIVE','APPEALED','UPHELD') AND sanction_type='ACCOUNT_TEMP_SUSPENSION')::int AS "tempSuspended",
   count(*) FILTER (WHERE state IN ('ACTIVE','APPEALED','UPHELD') AND sanction_type='ACCOUNT_PERMANENT_BAN')::int AS "permBanned",
   count(*) FILTER (WHERE state='DRAFT')::int AS "draftSanctions"
   FROM moderation.sanction`)).rows[0]!;
  const reps=(await tx.query<{pendingReports:number;totalReports:number}>(`SELECT
   count(*) FILTER (WHERE status='PENDING')::int AS "pendingReports",
   count(*)::int AS "totalReports"
   FROM moderation.report`)).rows[0]!;
  let noShowCount=0;
  let pendingAppeals=0;
  await tx.query('SAVEPOINT sp_overview_mod_extra');
  try{
   const ns=(await tx.query<{count:number}>(`SELECT count(*)::int AS count FROM tournament.no_show_outcome`)).rows[0];
   noShowCount=ns?.count??0;
   const ap=(await tx.query<{count:number}>(`SELECT count(*)::int AS count FROM moderation.appeal WHERE resolved_at IS NULL`)).rows[0];
   pendingAppeals=ap?.count??0;
  }catch{
   await tx.query('ROLLBACK TO SAVEPOINT sp_overview_mod_extra');
  }finally{
   await tx.query('RELEASE SAVEPOINT sp_overview_mod_extra');
  }
  return {...sanc,...reps,noShowCount,pendingAppeals};
 }
}
