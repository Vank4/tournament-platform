import {ForbiddenException,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {queryRows,type QueryPage} from '../../../shared/validation/query-page.js';
@Injectable()
export class BackofficeOperationQueryPort {
 async requireActiveWithin(tx:Transaction,user:string){if(!(await tx.query("SELECT 1 FROM operation.operator_profile WHERE user_id=$1 AND status='ACTIVE'",[user])).rowCount)throw new ForbiddenException();}
 directoryWithin(tx:Transaction,p:QueryPage){return queryRows(tx,`SELECT p.user_id AS id,p.status,p.trust_tier AS tier,
 (SELECT count(*)::text FROM operation.operator_assignment a WHERE a.operator_user_id=p.user_id AND a.state='COMPLETED') AS "completedTournaments",
 (SELECT jsonb_agg(jsonb_build_object('gameId',q.game_id,'modeId',q.mode_id) ORDER BY q.game_id,q.mode_id) FROM operation.operator_game_qualification q WHERE q.user_id=p.user_id) AS certifications,
 (SELECT avg(r.rating)::float8 FROM operation.operator_review r WHERE r.operator_user_id=p.user_id AND r.moderation_state='PUBLISHED') AS "ratingScore",
 (SELECT count(*)::text FROM operation.operator_review r WHERE r.operator_user_id=p.user_id AND r.moderation_state='PUBLISHED') AS "reviewCount",
 NULL::float8 AS "reliabilityRate" FROM operation.operator_profile p ORDER BY p.user_id`,[],p);}
 assignmentsWithin(tx:Transaction,user:string,p:QueryPage){return queryRows(tx,`SELECT id,tournament_instance_id AS "instanceId",state,revision,assigned_at AS "assignedAt",busy_start AS "busyStart",busy_end AS "busyEnd" FROM operation.operator_assignment WHERE operator_user_id=$1 ORDER BY assigned_at DESC,id DESC`,[user],p);}
 async occupiedWithin(tx:Transaction,instances:readonly string[]){return (await tx.query<{instance_id:string;operator_user_id:string;state:string}>(`SELECT tournament_instance_id AS instance_id,operator_user_id,state FROM operation.operator_assignment WHERE tournament_instance_id=ANY($1::uuid[]) AND state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE') ORDER BY tournament_instance_id,id`,[instances])).rows;}
 async activeInstancesWithin(tx:Transaction,user:string){return (await tx.query<{id:string}>("SELECT DISTINCT tournament_instance_id AS id FROM operation.operator_assignment WHERE operator_user_id=$1 AND state='ACTIVE' ORDER BY tournament_instance_id",[user])).rows.map(r=>r.id);}
 async summaryWithin(tx:Transaction,user:string){return (await tx.query(`SELECT count(*)::text AS "totalAssignments",count(*) FILTER(WHERE state='COMPLETED')::text AS "completedAssignments",count(*) FILTER(WHERE state='NO_SHOW')::text AS "noShows",count(*) FILTER(WHERE state='LATE_CANCELLED')::text AS "lateCancellations",count(*) FILTER(WHERE state='ACTIVE')::text AS "activeAssignments",NULL::float8 AS "slaRate" FROM operation.operator_assignment WHERE operator_user_id=$1`,[user])).rows[0]!;}
 async scopeCandidatesWithin(tx:Transaction){return (await tx.query<{instance_id:string}>(`SELECT s.instance_id FROM operation.assignment_scope s WHERE NOT EXISTS(SELECT 1 FROM operation.operator_assignment a WHERE a.tournament_instance_id=s.instance_id AND a.state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE')) ORDER BY s.instance_id LIMIT 1001`)).rows;}
 async pendingApplicationsWithin(tx:Transaction,limit=8){
  const total=(await tx.query<{count:number}>(`SELECT count(*)::int AS count FROM operation.operator_application WHERE state IN ('SUBMITTED','UNDER_REVIEW')`)).rows[0]?.count??0;
  const items=(await tx.query<{rawId:string;userId:string;username:string|null;state:string;submittedAt:Date}>(`SELECT
   a.id::text AS "rawId",a.user_id::text AS "userId",u.username,a.state,a.submitted_at AS "submittedAt"
   FROM operation.operator_application a
   LEFT JOIN identity.user_account u ON u.id=a.user_id
   WHERE a.state IN ('SUBMITTED','UNDER_REVIEW')
   ORDER BY a.submitted_at ASC LIMIT $1`,[limit])).rows;
  return {count:total,items};
 }
 async workforceStatsWithin(tx:Transaction){
  const prof=(await tx.query<{totalOperators:number;trusted:number;qualified:number;probation:number;suspended:number}>(`SELECT
   count(*)::int AS "totalOperators",
   count(*) FILTER (WHERE status='ACTIVE' AND trust_tier='TRUSTED')::int AS trusted,
   count(*) FILTER (WHERE status='ACTIVE' AND trust_tier='QUALIFIED')::int AS qualified,
   count(*) FILTER (WHERE status='ACTIVE' AND (trust_tier='PROBATION' OR trust_tier IS NULL))::int AS probation,
   count(*) FILTER (WHERE status IN ('SUSPENDED','REVOKED'))::int AS suspended
   FROM operation.operator_profile`)).rows[0]!;
  const shifts=(await tx.query<{completedShifts:number;activeShifts:number;noShowShifts:number;lateCancelledShifts:number}>(`SELECT
   count(*) FILTER (WHERE state='COMPLETED')::int AS "completedShifts",
   count(*) FILTER (WHERE state IN ('ACTIVE','CHECKED_IN','LOCKED','CONFIRMED'))::int AS "activeShifts",
   count(*) FILTER (WHERE state='NO_SHOW')::int AS "noShowShifts",
   count(*) FILTER (WHERE state='LATE_CANCELLED')::int AS "lateCancelledShifts"
   FROM operation.operator_assignment`)).rows[0]!;
  const reviews=(await tx.query<{avgRating:number|null;reviewCount:number}>(`SELECT
   round(avg(rating)::numeric,2)::float8 AS "avgRating",
   count(*)::int AS "reviewCount"
   FROM operation.operator_review WHERE moderation_state='PUBLISHED'`)).rows[0]!;
  const pendingApplications=(await tx.query<{count:number}>(`SELECT count(*)::int AS count FROM operation.operator_application WHERE state IN ('SUBMITTED','UNDER_REVIEW')`)).rows[0]?.count??0;
  return {...prof,...shifts,avgRating:reviews.avgRating??0,reviewCount:reviews.reviewCount,pendingApplications};
 }
 async userGrowthStatsWithin(tx:Transaction){
  let series:Array<{day:string;newUsers:number;activeUsers:number;newTeams:number}>=[];
  let summary={totalUsers:0,verifiedUsers:0,activeStatusUsers:0,restrictedOrBannedUsers:0,totalTeams:0,linkedGameAccounts:0,activeSessionsNow:0};
  await tx.query('SAVEPOINT sp_overview_user_growth');
  try{
   const sumRow=(await tx.query<{totalUsers:number;verifiedUsers:number;activeStatusUsers:number;restrictedOrBannedUsers:number;totalTeams:number;linkedGameAccounts:number;activeSessionsNow:number}>(`SELECT
    (SELECT count(*)::int FROM identity.user_account) AS "totalUsers",
    (SELECT count(*)::int FROM identity.user_account WHERE email_verified_at IS NOT NULL) AS "verifiedUsers",
    (SELECT count(*)::int FROM identity.user_account WHERE status='ACTIVE') AS "activeStatusUsers",
    (SELECT count(*)::int FROM identity.user_account WHERE status IN ('RESTRICTED','TEMPORARILY_SUSPENDED','PERMANENTLY_BANNED')) AS "restrictedOrBannedUsers",
    (SELECT count(*)::int FROM team.tournament_team) AS "totalTeams",
    (SELECT count(*)::int FROM game.game_account) AS "linkedGameAccounts",
    (SELECT count(DISTINCT user_id)::int FROM identity.session WHERE revoked_at IS NULL AND expires_at>clock_timestamp()) AS "activeSessionsNow"`)).rows[0];
   if(sumRow)summary=sumRow;
   series=(await tx.query<{day:string;newUsers:number;activeUsers:number;newTeams:number}>(`WITH days AS (
    SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - n)::date AS day
    FROM generate_series(6,0,-1) n
   )
   SELECT
    to_char(d.day,'DD/MM') AS day,
    (SELECT count(*)::int FROM identity.user_account u WHERE (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d.day) AS "newUsers",
    (SELECT count(DISTINCT s.user_id)::int FROM identity.session s WHERE (s.last_seen_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d.day) AS "activeUsers",
    (SELECT count(*)::int FROM team.tournament_team t WHERE (t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=d.day) AS "newTeams"
   FROM days d ORDER BY d.day ASC`)).rows;
  }catch{
   await tx.query('ROLLBACK TO SAVEPOINT sp_overview_user_growth');
  }finally{
   await tx.query('RELEASE SAVEPOINT sp_overview_user_growth');
  }
  const linkedByGame=(await tx.query<{gameId:string;linkedAccounts:number}>(`SELECT game_id::text AS "gameId",count(*)::int AS "linkedAccounts" FROM game.game_account GROUP BY game_id`)).rows;
  return {series,summary,linkedByGame};
 }
}
