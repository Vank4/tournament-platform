import {BadRequestException,Injectable,NotFoundException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {queryRows,type QueryPage} from '../../../shared/validation/query-page.js';
import {battleRoyalePolicy,scoreBattleRoyale} from '../domain/battle-royale-policy.js';
import {queueTermsDocument} from '../domain/queue-terms-document.js';
import {registrationTermsHash} from './registration-terms-hash.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
const columns=`i.id,t.name,t.game_mode_id AS "gameModeId",i.status,s.starts_at AS "slotTime",s.final_lock_at AS "rosterLockDeadline",t.required_entries AS "capacityTeams",q.id AS "queueId",q.ready_entries AS "readyTeams",GREATEST(q.claimed_entries-q.ready_entries,0) AS "formingTeams"`;
const joins=`FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id LEFT JOIN tournament.queue q ON q.instance_id=i.id`;
@Injectable()
export class BackofficeTournamentQueryPort {
 async brSnapshotWithin(tx:Transaction,match:string,actor:string){
  const terms=(await tx.query<{id:string;terms_hash:string;document:unknown}>(`SELECT t.id,t.terms_hash,t.document FROM tournament.match m JOIN tournament.queue q ON q.instance_id=m.tournament_instance_id JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE m.id=$1 AND t.policy_candidate_id IS NOT NULL`,[match])).rows[0];
  if(!terms)return null;const document=queueTermsDocument(terms.document);if(registrationTermsHash(document)!==terms.terms_hash)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');if(!document.battle_royale)return null;const policy=battleRoyalePolicy(document.battle_royale);
  const r=(await tx.query<{id:string;revision:string;terms_id:string;policy:unknown;placements:unknown;computed:unknown;source_hash:string;submitted:boolean;dispute_closes_at:Date|null;final:boolean}>(`SELECT r.id,r.revision::text,r.terms_id,r.policy,r.placements,r.computed,r.source_hash,s.revision_id IS NOT NULL AS submitted,v.dispute_closes_at,f.revision_id IS NOT NULL AS final FROM tournament.br_revision r LEFT JOIN tournament.br_submission s ON s.revision_id=r.id LEFT JOIN tournament.br_review v ON v.revision_id=r.id LEFT JOIN tournament.br_final f ON f.revision_id=r.id WHERE r.match_id=$1 ORDER BY r.revision DESC LIMIT 1`,[match])).rows[0];
  const entries=(await tx.query<{id:string;name:string}>(`SELECT e.id,e.team_name AS name FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=$1 ORDER BY e.id LIMIT 129`,[match])).rows;
  const instance=(await tx.query<{status:string;participant:boolean}>(`SELECT i.status,EXISTS(SELECT 1 FROM tournament.competition_entry e JOIN tournament.tournament_roster_member r ON r.competition_entry_id=e.id WHERE e.tournament_instance_id=i.id AND r.user_id=$2) AS participant FROM tournament.match m JOIN tournament.tournament_instance i ON i.id=m.tournament_instance_id WHERE m.id=$1`,[match,actor])).rows[0]!;
  const canSubmit=!r?.final&&!instance.participant&&['ROSTER_LOCKED','IN_PROGRESS'].includes(instance.status)&&entries.length===policy.entry_count;
  if(!r)return {matchId:match,state:'DRAFT',revision:'0',scoringReady:true,canSubmit,disputeClosesAt:null,items:[]};
  const computed=scoreBattleRoyale(policy,entries.map(e=>e.id),r.placements),frame={match_id:match,terms_id:terms.id,terms_hash:terms.terms_hash,revision:r.revision,policy,placements:r.placements,computed};
  if(r.terms_id!==terms.id||registrationTermsHash(r.policy)!==registrationTermsHash(policy)||registrationTermsHash(computed)!==registrationTermsHash(r.computed)||registrationTermsHash(frame)!==r.source_hash)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  return {matchId:match,state:r.final?'FINAL':r.submitted?'PROVISIONAL':'DRAFT',revision:r.revision,scoringReady:true,canSubmit,disputeClosesAt:r.dispute_closes_at?.toISOString()??null,items:computed.map(row=>({squadId:row.entry_id,squadName:entries.find(e=>e.id===row.entry_id)!.name,placement:row.placement,rank:row.rank,kills:row.kills,rankPoints:row.rankPoints,killPoints:row.killPoints,penaltyPoints:row.penaltyPoints,totalPoints:row.totalPoints}))};
 }
 async allocationWithin(tx:Transaction){return (await tx.query<{mode_id:string;count:string}>(`SELECT t.game_mode_id AS mode_id,count(*)::text AS count ${joins} WHERE i.status IN ('APPROVED','ROSTER_LOCKED','IN_PROGRESS') GROUP BY t.game_mode_id ORDER BY t.game_mode_id`)).rows;}
 instancesWithin(tx:Transaction,p:QueryPage){let status=p.filter??'PENDING_ADMIN_APPROVAL';if(status==='READY_FOR_APPROVAL')status='PENDING_ADMIN_APPROVAL';if(!['ALL','OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED','ROSTER_LOCKED','IN_PROGRESS','COMPLETED','CANCELLED'].includes(status))throw new BadRequestException('Invalid status');return queryRows(tx,`SELECT ${columns} ${joins} WHERE ($1='ALL' OR i.status=$1) ORDER BY s.starts_at,i.id`,[status],p);}
 async metricsWithin(tx:Transaction){return (await tx.query(`SELECT
  (SELECT count(*)::text FROM tournament.tournament_instance WHERE status IN ('APPROVED','ROSTER_LOCKED','IN_PROGRESS')) AS "activeTournaments",
  (SELECT count(*)::text FROM tournament.tournament_instance) AS "totalTournaments",
  (SELECT count(*)::text FROM tournament.tournament_instance WHERE status IN ('PENDING_ADMIN_APPROVAL','CAPACITY_FILLED')) AS "pendingApprovals",
  (SELECT count(*)::text FROM tournament.tournament_instance WHERE status='ROSTER_LOCKED') AS "lockedTournaments",
  (SELECT count(*)::text FROM tournament.tournament_instance WHERE status='OPEN') AS "openTournaments",
  (SELECT count(DISTINCT r.user_id)::text FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id JOIN tournament.tournament_instance i ON i.id=e.tournament_instance_id WHERE i.status IN ('APPROVED','ROSTER_LOCKED','IN_PROGRESS')) AS "activePlayers",
  (SELECT count(*)::text FROM tournament.match_dispute WHERE status IN ('OPEN','UNDER_REVIEW')) AS "pendingDisputes",
  (SELECT count(*)::text FROM tournament.match WHERE state='COMPLETED') AS "completedMatches",
  (SELECT count(*)::text FROM tournament.match_dispute WHERE status='RESOLVED') AS "resolvedDisputes"`)).rows[0]!;}
 async prizeBreakdownWithin(tx:Transaction){return (await tx.query<{firstPlaceV:string;secondPlaceV:string;thirdPlaceV:string;platformFeeV:string;operatorFeeV:string;expectedGrossV:string}>(`SELECT
  COALESCE(sum(pr1.amount_v),0)::bigint::text AS "firstPlaceV",
  COALESCE(sum(pr2.amount_v),0)::bigint::text AS "secondPlaceV",
  COALESCE(sum(pr3.amount_v),0)::bigint::text AS "thirdPlaceV",
  COALESCE(sum(p.platform_fee_v),0)::bigint::text AS "platformFeeV",
  COALESCE(sum(p.operator_commission_v),0)::bigint::text AS "operatorFeeV",
  COALESCE(sum(p.expected_gross_v),0)::bigint::text AS "expectedGrossV"
  FROM tournament.pricing_plan p
  LEFT JOIN tournament.prize_rule_position pr1 ON pr1.pricing_plan_id=p.id AND pr1.position_from=1
  LEFT JOIN tournament.prize_rule_position pr2 ON pr2.pricing_plan_id=p.id AND pr2.position_from=2
  LEFT JOIN tournament.prize_rule_position pr3 ON pr3.pricing_plan_id=p.id AND pr3.position_from=3
  WHERE p.status='ACTIVE'`)).rows[0]??null;}
 async funnelWithin(tx:Transaction){return (await tx.query<{teamsFormed:number;entriesRegistered:number;escrowLocked:number;rosterLocked:number;matchesLiveOrDone:number;prizesSettled:number}>(`SELECT
  (SELECT count(*)::int FROM team.tournament_team) AS "teamsFormed",
  (SELECT count(*)::int FROM tournament.competition_entry) AS "entriesRegistered",
  (SELECT count(*)::int FROM wallet.participation_hold WHERE status IN ('HELD','CAPTURED')) AS "escrowLocked",
  (SELECT count(*)::int FROM tournament.competition_entry e JOIN tournament.tournament_instance i ON i.id=e.tournament_instance_id WHERE i.status IN ('ROSTER_LOCKED','IN_PROGRESS','COMPLETED')) AS "rosterLocked",
  (SELECT count(*)::int FROM tournament.match WHERE state IN ('READY','IN_PROGRESS','PROVISIONAL','COMPLETED')) AS "matchesLiveOrDone",
  (SELECT count(*)::int FROM wallet.prize_entitlement WHERE status='PAID') AS "prizesSettled"`)).rows[0]??null;}
 async pendingApprovalsSummaryWithin(tx:Transaction,limit=8){return (await tx.query<{rawId:string;templateCode:string;name:string;status:string;startsAt:Date|null;readyTeams:number;capacityTeams:number;prizeTotalV:string}>(`SELECT
  i.id::text AS "rawId",t.code AS "templateCode",t.name,i.status,s.starts_at AS "startsAt",
  COALESCE(q.ready_entries,0)::int AS "readyTeams",t.required_entries::int AS "capacityTeams",
  COALESCE(p.prize_total_v,0)::bigint::text AS "prizeTotalV"
  ${joins}
  LEFT JOIN tournament.pricing_plan p ON p.id=s.pricing_plan_id
  WHERE i.status IN ('PENDING_ADMIN_APPROVAL','CAPACITY_FILLED')
  ORDER BY s.starts_at ASC NULLS LAST,i.created_at ASC LIMIT $1`,[limit])).rows;}
 async openDisputesSummaryWithin(tx:Transaction,limit=8){return (await tx.query<{rawId:string;matchId:string;instanceId:string;tournamentName:string;roundName:string|null;reason:string;status:string;createdAt:Date}>(`SELECT
  d.id::text AS "rawId",d.match_id::text AS "matchId",m.tournament_instance_id::text AS "instanceId",
  t.name AS "tournamentName",m.round_name AS "roundName",d.reason,d.status,d.created_at AS "createdAt"
  FROM tournament.match_dispute d
  JOIN tournament.match m ON m.id=d.match_id
  JOIN tournament.tournament_instance i ON i.id=m.tournament_instance_id
  JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id
  JOIN tournament.tournament_template t ON t.id=s.template_id
  WHERE d.status IN ('OPEN','UNDER_REVIEW')
  ORDER BY d.created_at ASC LIMIT $1`,[limit])).rows;}
 async attentionWithin(tx:Transaction,instances:readonly string[],p:QueryPage){return queryRows(tx,`SELECT m.id AS "matchId",m.tournament_instance_id AS "instanceId",m.round_name AS "roundName",m.state,CASE WHEN EXISTS(SELECT 1 FROM tournament.match_dispute d WHERE d.match_id=m.id AND d.status IN ('OPEN','UNDER_REVIEW')) THEN 'DISPUTE' ELSE 'LOBBY_REQUIRED' END AS kind FROM tournament.match m WHERE m.tournament_instance_id=ANY($1::uuid[]) AND (EXISTS(SELECT 1 FROM tournament.match_dispute d WHERE d.match_id=m.id AND d.status IN ('OPEN','UNDER_REVIEW')) OR (m.state IN ('SCHEDULED','READY') AND (m.custom_room_id IS NULL OR m.custom_room_password IS NULL))) ORDER BY m.scheduled_at NULLS LAST,m.id`,[instances],p);}
 openWithin(tx:Transaction,ids:readonly string[],p:QueryPage){return queryRows(tx,`SELECT ${columns},false AS "eligibilityVerified",false AS "canAccept" ${joins} WHERE i.id=ANY($1::uuid[]) AND i.status='APPROVED' ORDER BY s.starts_at,i.id`,[ids],p);}
 async todayWithin(tx:Transaction,ids:readonly string[]){return (await tx.query<{count:string}>(`SELECT count(*)::text AS count ${joins} WHERE i.id=ANY($1::uuid[]) AND (s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=(clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,[ids])).rows[0]!.count;}
 async brScopeWithin(tx:Transaction,id:string){const r=(await tx.query<{instance_id:string;format:string;state:string}>(`SELECT m.tournament_instance_id AS instance_id,t.format,m.state FROM tournament.match m JOIN tournament.tournament_instance i ON i.id=m.tournament_instance_id JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id WHERE m.id=$1`,[id])).rows[0];if(!r)throw new NotFoundException();if(r.format!=='BATTLE_ROYALE')throw new BadRequestException('Not a Battle Royale match');return r;}
 async brWithin(tx:Transaction,id:string){return (await tx.query(`SELECT p.entry_id AS "squadId",e.team_name AS "squadName",p.placement AS rank,p.score AS "storedScore",p.result,NULL::integer AS kills,NULL::integer AS "rankPoints",NULL::integer AS "killPoints",NULL::integer AS "penaltyPoints",NULL::integer AS "totalPoints" FROM tournament.match_participant p LEFT JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=$1 ORDER BY p.placement NULLS LAST,p.slot,p.id LIMIT 129`,[id])).rows;}
}
