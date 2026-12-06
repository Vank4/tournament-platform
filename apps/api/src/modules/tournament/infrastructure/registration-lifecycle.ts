import {BadRequestException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {LocalAuthService,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {RegistrationTeamPort,type RegistrationTeam,type RegistrationMember} from '../../team/application/registration-team-port.js';
import {PlayerScheduleCommitmentPort} from '../../operation/application/player-schedule-commitment-port.js';
import {TournamentOperationLifecyclePort} from '../../operation/application/tournament-operation-lifecycle-port.js';
import {ParticipationHoldPort} from '../../wallet/application/participation-hold-port.js';
import {TournamentFinancialFinalityPort} from '../../wallet/application/tournament-financial-finality-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {text,uuid} from '../../../shared/security/staff-mutation.js';
import {registrationTermsHash} from '../application/registration-terms-hash.js';
import {RegistrationConfigurationPort} from './registration-configuration.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';
import {CanonicalRegistrationTransactions} from './canonical-registration-transactions.js';
import {RegistrationFillFirst} from './registration-fill-first.js';
import {ReadinessService} from './readiness-service.js';
import {AttendanceService} from './attendance-service.js';

type Action='APPROVE'|'FINAL_LOCK'|'CANCEL'|'FINALIZE'|'COMPLETE'|'SPAWN';
type Snapshot={id:string;member_id:string;user_id:string;queue_id:string;terms_snapshot_id:string;hold_id:string|null;schedule_commitment_id:string;uid:string;identity:{terms_hash:string}};
class RetryDiscovery extends Error{}
const SYSTEM='00000000-0000-4000-8000-000000000000';

@Injectable()
export class RegistrationLifecycle {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(RegistrationTeamPort) private readonly teams:RegistrationTeamPort,
    @Inject(RegistrationConfigurationPort) private readonly config:RegistrationConfigurationPort,@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,
    @Inject(CanonicalRegistrationTransactions) private readonly registration:CanonicalRegistrationTransactions,@Inject(RegistrationFillFirst) private readonly fill:RegistrationFillFirst,
    @Inject(PlayerScheduleCommitmentPort) private readonly schedule:PlayerScheduleCommitmentPort,@Inject(TournamentOperationLifecyclePort) private readonly operations:TournamentOperationLifecyclePort,
    @Inject(ParticipationHoldPort) private readonly holds:ParticipationHoldPort,@Inject(TournamentFinancialFinalityPort) private readonly financial:TournamentFinancialFinalityPort,@Inject(ReadinessService) private readonly readiness:ReadinessService,@Inject(AttendanceService) private readonly attendance:AttendanceService){}
  private async discover(tx:Transaction,instance:string){
    const scope=(await tx.query<{queue_id:string;slot_id:string}>('SELECT q.id AS queue_id,i.schedule_slot_id AS slot_id FROM tournament.tournament_instance i JOIN tournament.queue q ON q.instance_id=i.id WHERE i.id=$1',[instance])).rows[0];
    if(!scope)throw new NotFoundException();
    const ids=await this.teams.queueTeamsWithin(tx,scope.queue_id);if(ids.length>128)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const roster=[];for(const id of ids){const members=await this.teams.membersWithin(tx,id);if(members.length>10)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');roster.push({id,members});}
    const operators=await this.operations.identitiesWithin(tx,instance);if(operators.length>128)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    return {...scope,roster,operators,users:[...new Set([...roster.flatMap(t=>t.members.map(m=>m.user_id)),...operators])].sort()};
  }
  private async authorized<T>(authorization:string|undefined,action:Action,work:()=>Promise<T>){
    await this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async(tx,actor,_store,sid)=>{
      if(['FINALIZE','COMPLETE'].includes(action))await this.auth.requireStaffWithin(tx,actor,sid,'FINANCE');
      await this.auth.limit('registration-lifecycle-actor',actor);
    });return work();
  }
  async command(authorization:string|undefined,action:Action,id:string,keyHeader:string|undefined,correlation:string,reason?:unknown){
    const instance=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader),cancelReason=action==='CANCEL'?text(reason,512):undefined;
    return this.authorized(authorization,action,()=>this.retry(async()=>{
      const found=await this.auth.withSystemTransaction(tx=>this.discover(tx,instance));
      return this.auth.withSessionActors(authorization,found.users,async(tx,actor,store,sid)=>{
        await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');
        if(['FINALIZE','COMPLETE'].includes(action))await this.auth.requireStaffWithin(tx,actor,sid,'FINANCE');
        return store.executeOnceWithin(tx,{actorId:actor,command:`LIFECYCLE_${action}:${instance}`,key,requestHash:hashToken(JSON.stringify({instance,action,reason:cancelReason??null}))},async()=>({status:200,body:await this.executeWithin(tx,store,found,instance,action,actor,correlation,cancelReason)}));
      });
    }));
  }
  private async retry<T>(work:()=>Promise<T>):Promise<T>{
    for(let n=0;;n++)try{return await work();}catch(error){if((error instanceof RetryDiscovery||['40P01','40001'].includes((error as {code:string}).code))&&n<2)continue;if(error instanceof RetryDiscovery)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');throw error;}
  }
  private async record(tx:Transaction,store:FoundationStore,instance:string,action:Exclude<Action,'SPAWN'>,terms:string|null,hash:string,data:Record<string,unknown>,actor:string|null,correlation:string,event:string){
    const version=(await tx.query<{v:string}>('UPDATE tournament.tournament_instance SET lifecycle_revision=lifecycle_revision+1 WHERE id=$1 RETURNING lifecycle_revision::text AS v',[instance])).rows[0]!.v;
    const receipt={...data,revision:version};
    await tx.query('INSERT INTO tournament.registration_lifecycle_transition(instance_id,action,terms_snapshot_id,source_hash,receipt) VALUES ($1,$2,$3,$4,$5)',[instance,action,terms,hash,receipt]);
    await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:event,resourceType:'TOURNAMENT_INSTANCE',resourceId:instance,correlationId:correlation,metadata:{terms_snapshot_id:terms,source_hash:hash,revision:version}});
    await store.appendOutbox(tx,{eventId:randomUUID(),eventType:event,eventVersion:1,aggregateType:'TOURNAMENT_INSTANCE',aggregateId:instance,aggregateVersion:version,correlationId:correlation,occurredAt:new Date().toISOString(),payload:receipt});
    return receipt;
  }
  private async executeWithin(tx:Transaction,store:FoundationStore,found:Awaited<ReturnType<RegistrationLifecycle['discover']>>,instance:string,action:Action,actor:string|null,correlation:string,reason?:string):Promise<Record<string,unknown>>{
    const q=await this.config.lockQueueWithin(tx,found.queue_id);
    if(q.instance_id!==instance)throw new RetryDiscovery();
    const liveIds=await this.teams.queueTeamsWithin(tx,found.queue_id);
    if(liveIds.join()!==found.roster.map(t=>t.id).join())throw new RetryDiscovery();
    const locked:Array<{team:RegistrationTeam;members:RegistrationMember[]}>=[];
    for(const expected of found.roster){const team=await this.teams.lockWithin(tx,expected.id),members=await this.teams.membersWithin(tx,expected.id);
      if(members.map(m=>m.id).join()!==expected.members.map(m=>m.id).join()||team.queue_id!==found.queue_id)throw new RetryDiscovery();locked.push({team,members});}
    if((await this.operations.identitiesWithin(tx,instance)).sort().join()!==found.operators.slice().sort().join())throw new RetryDiscovery();
    const old=(await tx.query<{receipt:Record<string,unknown>;source_hash:string}>('SELECT receipt,source_hash FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action=$2 ORDER BY occurred_at DESC LIMIT 1',[instance,action])).rows[0];
    if(old&&action!=='APPROVE')return old.receipt;
    if(action==='FINAL_LOCK'){
      const cancelled=(await tx.query<{receipt:Record<string,unknown>}>("SELECT receipt FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='CANCEL'",[instance])).rows[0];
      if(cancelled)return cancelled.receipt;
    }
    await this.config.lockSourcesWithin(tx,found.queue_id);
    const slot=(await tx.query<{final_lock_at:Date;starts_at:Date;now:Date}>('SELECT final_lock_at,starts_at,clock_timestamp() AS now FROM tournament.schedule_slot WHERE id=$1',[found.slot_id])).rows[0]!;
    const hasTerms=!!(await tx.query('SELECT 1 FROM tournament.registration_terms WHERE queue_id=$1',[found.queue_id])).rowCount;
    // A never-published empty child can expire, but no legacy money/workload is guessed.
    const terms=hasTerms?await this.policy.historicalWithin(tx,found.queue_id):null,d=terms?.document;
    const hash=registrationTermsHash({action,instance,terms_hash:terms?.terms_hash??null,roster:locked.map(t=>({id:t.team.id,revision:t.team.revision,membership_hash:registrationTermsHash(t.members.map(m=>m.id))}))});
    if(action==='SPAWN')return this.fill.spawnWithin(tx,store,found.queue_id,actor,correlation);
    if(action==='APPROVE'){
      if(old&&old.source_hash===hash&&q.status==='APPROVED')return old.receipt;
      if(!d||!['CAPACITY_FILLED','PENDING_ADMIN_APPROVAL'].includes(q.status)||q.ready_entries!==q.max_entries||locked.length!==q.max_entries||locked.some(t=>t.team.status!=='READY'||t.members.length!==d.pricing.roster_size))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      await this.policy.publishedWithin(tx,found.queue_id);await tx.query("UPDATE tournament.tournament_instance SET status='APPROVED' WHERE id=$1",[instance]);
      return this.record(tx,store,instance,'APPROVE',terms!.id,hash,{instance_id:instance,status:'APPROVED'},actor,correlation,'TOURNAMENT_APPROVED');
    }
    const due=slot.now>=slot.final_lock_at&&(!d||slot.now.getTime()>=Date.parse(d.scheduling.final_lock_at));
    if(action==='FINAL_LOCK'&&!due)throw new ApplicationError('LIFECYCLE_NOT_DUE');
    const cancellation=action==='CANCEL'||(action==='FINAL_LOCK'&&(q.ready_entries<q.max_entries||slot.now>=slot.starts_at));
    if(cancellation){
      if((await tx.query('SELECT 1 FROM tournament.no_show_outcome WHERE instance_id=$1',[instance])).rowCount)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      if(!['OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED','ROSTER_LOCKED'].includes(q.status)||(await tx.query("SELECT 1 FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINALIZE'",[instance])).rowCount||
        (await tx.query("SELECT 1 FROM tournament.match WHERE tournament_instance_id=$1 AND (started_at IS NOT NULL OR state NOT IN ('PENDING','SCHEDULED','CANCELLED')) LIMIT 1",[instance])).rowCount)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      const snapshots=await this.snapshotsWithin(tx,locked,found.queue_id,terms?.id??null,terms?.terms_hash??null);
      await this.schedule.assertInstancePlayersWithin(tx,instance,snapshots.map(s=>s.schedule_commitment_id));
      await this.holds.assertQueueHoldsWithin(tx,found.queue_id,snapshots.flatMap(s=>s.hold_id?[s.hold_id]:[]));
      await this.holds.lockParticipantsWithin(tx,snapshots.filter(s=>s.hold_id).map(s=>s.user_id));
      for(const s of snapshots){
        await this.holds.assertHeldWithin(tx,s.user_id,found.queue_id,s.team_id,s.hold_id,d!.pricing.fee_v);
        await this.holds.releaseWithin(tx,store,{actor:s.user_id,queue:found.queue_id,team:s.team_id,id:s.hold_id,amount:d!.pricing.fee_v,correlation});
        if(!await this.schedule.releaseWithin(tx,{id:s.schedule_commitment_id,user_id:s.user_id,instance_id:instance}))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
        await this.teams.releaseIdentityWithin(tx,s.id);
      }
      if(!d&&(locked.length||found.operators.length||await this.holds.hasQueueCommitmentsWithin(tx,found.queue_id)))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
      for(const t of locked)await this.teams.cancelWithin(tx,t.team.id);
      await this.operations.terminalWithin(tx,store,instance,true,actor,correlation);
      await tx.query("UPDATE tournament.queue_team_slot SET status='AVAILABLE',claimed_team_id=NULL WHERE queue_id=$1",[found.queue_id]);
      await tx.query("UPDATE tournament.queue SET phase='CLOSED',claimed_entries=0,ready_entries=0,updated_at=clock_timestamp() WHERE id=$1",[found.queue_id]);
      await tx.query("UPDATE tournament.tournament_instance SET status='CANCELLED' WHERE id=$1",[instance]);
      return this.record(tx,store,instance,'CANCEL',terms?.id??null,hash,{instance_id:instance,status:'CANCELLED',refunded_holds:snapshots.filter(s=>s.hold_id).length,reason_code:action==='CANCEL'?'STAFF_CANCELLED':slot.now>=slot.starts_at?'DEADLINE_MISSED':'CAPACITY_NOT_MET'},actor,correlation,'TOURNAMENT_CANCELLED');
    }
    if(!d)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if(action==='FINAL_LOCK'){
      if(q.status!=='APPROVED'||q.ready_entries!==q.max_entries||locked.length!==d.pricing.required_entries||q.max_entries!==d.pricing.required_entries||q.claimed_entries!==locked.length||locked.some(t=>t.team.status!=='READY'||t.team.member_count!==t.members.length||t.members.length!==d.pricing.roster_size))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
      await this.policy.publishedWithin(tx,found.queue_id);
      const configuration=await this.config.currentWithin(tx,found.queue_id);
      if((await tx.query('SELECT 1 FROM tournament.competition_entry WHERE tournament_instance_id=$1',[instance])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
      const snapshots=await this.snapshotsWithin(tx,locked,found.queue_id,terms!.id,terms!.terms_hash);
      await this.holds.assertQueueHoldsWithin(tx,found.queue_id,snapshots.flatMap(s=>s.hold_id?[s.hold_id]:[]));await this.schedule.assertInstancePlayersWithin(tx,instance,snapshots.map(s=>s.schedule_commitment_id));
      for(const t of locked)for(const m of t.members)await this.registration.assertRosterMemberWithin(tx,t.team,m,d,terms!.terms_hash);
      await tx.query("UPDATE tournament.queue SET phase='LOCKING' WHERE id=$1",[found.queue_id]);
      let entryNo=0;const rosterIds:string[]=[];
      for(const t of locked){const entry=randomUUID();await tx.query(`INSERT INTO tournament.competition_entry(id,tournament_instance_id,entry_number,participant_type,source_team_id,team_name,captain_user_id)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,[entry,instance,++entryNo,configuration.participant_type,t.team.id,t.team.name,t.team.captain_user_id]);
        for(const m of t.members){const s=snapshots.find(s=>s.member_id===m.id)!,roster=randomUUID();rosterIds.push(roster);
          await tx.query(`INSERT INTO tournament.tournament_roster_member(id,competition_entry_id,user_id,role,game_account_uid,registration_snapshot_id,prize_eligible) VALUES ($1,$2,$3,$4,$5,$6,true)`,[roster,entry,m.user_id,m.role,s.uid,s.id]);
          await tx.query('INSERT INTO tournament.registration_readiness_request(roster_member_id) VALUES ($1)',[roster]);}
        await this.teams.lockRosterWithin(tx,t.team.id);
      }
      await this.readiness.initializeWithin(tx,store,instance,terms!.id,d,correlation);
      await this.attendance.initializeWithin(tx,store,instance,terms!.id,d,correlation);
      const slots=await tx.query("UPDATE tournament.queue_team_slot SET status='LOCKED' WHERE queue_id=$1 AND status='CLAIMED' AND claimed_team_id=ANY($2::uuid[]) RETURNING id",[found.queue_id,locked.map(t=>t.team.id)]);
      if(slots.rowCount!==locked.length)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
      await tx.query("UPDATE tournament.queue SET phase='CLOSED',updated_at=clock_timestamp() WHERE id=$1",[found.queue_id]);await tx.query("UPDATE tournament.tournament_instance SET status='ROSTER_LOCKED' WHERE id=$1",[instance]);
      const result=await this.record(tx,store,instance,'FINAL_LOCK',terms!.id,hash,{instance_id:instance,status:'ROSTER_LOCKED',format:configuration.format,entries:locked.length,roster_members:rosterIds.length},actor,correlation,'ROSTER_LOCKED');
      await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'READINESS_REQUESTED',eventVersion:1,aggregateType:'TOURNAMENT_READINESS',aggregateId:instance,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{instance_id:instance,roster_member_ids:rosterIds}});
      return result;
    }
    if(q.status!=='IN_PROGRESS')throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const snapshots=await this.snapshotsWithin(tx,locked,found.queue_id,terms!.id,terms!.terms_hash);
    const frozen=(await tx.query<{receipt:{format:string};terms_snapshot_id:string}>("SELECT receipt,terms_snapshot_id FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[instance])).rows[0];
    const roster=(await tx.query<{registration_snapshot_id:string;user_id:string;game_account_uid:string}>(`SELECT r.registration_snapshot_id,r.user_id,r.game_account_uid FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1`,[instance])).rows;
    if(!frozen||frozen.terms_snapshot_id!==terms!.id||locked.length!==d.pricing.required_entries||locked.some(t=>t.team.status!=='LOCKED'||t.members.length!==d.pricing.roster_size)||roster.length!==d.pricing.required_entries*d.pricing.roster_size||snapshots.length!==roster.length||roster.some(r=>!snapshots.some(s=>s.id===r.registration_snapshot_id&&s.user_id===r.user_id&&s.uid===r.game_account_uid)))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    const resultHash=await this.resultFinalityWithin(tx,instance,d.pricing.required_entries,frozen.receipt.format);
    const final=(await tx.query<{source_hash:string}>('SELECT source_hash FROM tournament.effective_registration_finalization WHERE instance_id=$1',[instance])).rows[0];
    if(action==='FINALIZE')return this.record(tx,store,instance,'FINALIZE',terms!.id,resultHash,{instance_id:instance,status:'FINALIZED',result_set_hash:resultHash},actor,correlation,'TOURNAMENT_FINALIZED');
    if(!final||final.source_hash!==resultHash)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    await this.financial.assertWithin(tx,instance,found.queue_id,d.pricing.expected_gross_v,{termsId:terms!.id,termsHash:terms!.terms_hash,resultHash});
    const rosterCount=(await tx.query<{n:number}>(`SELECT count(*)::int AS n FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 AND r.registration_snapshot_id=ANY($2::uuid[])`,[instance,snapshots.map(s=>s.id)])).rows[0]!.n;
    if(rosterCount!==d.pricing.required_entries*d.pricing.roster_size||snapshots.length!==rosterCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    for(const s of snapshots){if(!await this.schedule.releaseWithin(tx,{id:s.schedule_commitment_id,user_id:s.user_id,instance_id:instance}))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');await this.teams.releaseIdentityWithin(tx,s.id);}
    await this.operations.terminalWithin(tx,store,instance,false,actor,correlation);await tx.query("UPDATE tournament.tournament_instance SET status='COMPLETED' WHERE id=$1",[instance]);
    return this.record(tx,store,instance,'COMPLETE',terms!.id,resultHash,{instance_id:instance,status:'COMPLETED',result_set_hash:resultHash},actor,correlation,'TOURNAMENT_COMPLETED');
  }
  private async snapshotsWithin(tx:Transaction,teams:Array<{team:RegistrationTeam;members:RegistrationMember[]}>,queue:string,terms:string|null,hash:string|null){
    const rows:Array<Snapshot&{team_id:string}>=[];
    for(const t of teams)for(const m of t.members){const s=(await tx.query<Snapshot>('SELECT * FROM tournament.registration_identity_snapshot WHERE member_id=$1',[m.id])).rows[0];
      if(!s||s.user_id!==m.user_id||s.queue_id!==queue||s.terms_snapshot_id!==terms||s.identity.terms_hash!==hash||!await this.teams.hasReservationWithin(tx,s.id))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');rows.push({...s,team_id:t.team.id});}
    return rows;
  }
  async resultFinalityWithin(tx:Transaction,instance:string,capacity:number,format:string){
    if(format==='BATTLE_ROYALE'){
      const matches=(await tx.query<{id:string}>('SELECT id FROM tournament.match WHERE tournament_instance_id=$1 ORDER BY id',[instance])).rows;
      if(matches.length!==1)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');const row=(await tx.query<{source: {kind:string;entries:unknown[]};source_hash:string}>(`SELECT source,source_hash FROM tournament.final_result_effect WHERE match_id=$1`,[matches[0]!.id])).rows[0];
      if(!row||row.source.kind!=='BR'||row.source.entries.length!==capacity)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
      const actual=(await tx.query<{source:unknown}>('SELECT tournament.read_final_result_source($1) AS source',[matches[0]!.id])).rows[0]!.source;
      if(registrationTermsHash(actual)!==registrationTermsHash(row.source))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');return row.source_hash;
    }
    if(format!=='SINGLE_ELIMINATION'||capacity<2||capacity>128||(capacity&(capacity-1))!==0)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const rows=(await tx.query<{id:string;state:string;next_match_id:string|null;dispute_closes_at:Date|null;result_id:string;status:string;winner_entry_id:string;loser_entry_id:string|null;finalized_at:Date|null;score_a:number;score_b:number;decided_by:string}>(`SELECT m.id,m.state,m.next_match_id,m.dispute_closes_at,r.id AS result_id,r.status,r.winner_entry_id,r.loser_entry_id,r.finalized_at,r.score_a,r.score_b,r.decided_by
      FROM tournament.match m LEFT JOIN tournament.effective_match_result r ON r.match_id=m.id WHERE m.tournament_instance_id=$1 ORDER BY m.id FOR UPDATE OF m`,[instance])).rows;
    const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
    if(rows.length!==capacity-1||rows.filter(m=>m.next_match_id===null).length!==1||rows.some(m=>m.state!=='FINAL'||m.status!=='FINAL'||!m.finalized_at||m.finalized_at>now||!m.dispute_closes_at||m.dispute_closes_at>now))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const reviewedHead=(await tx.query(`SELECT 1 FROM tournament.queue q JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE q.instance_id=$1 AND t.document ? 'head_to_head'`,[instance])).rowCount;
    if(reviewedHead&&(await tx.query('SELECT 1 FROM tournament.match m WHERE m.tournament_instance_id=$1 AND NOT EXISTS(SELECT 1 FROM tournament.final_result_effect f WHERE f.match_id=m.id) LIMIT 1',[instance])).rowCount)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if((await tx.query("SELECT 1 FROM tournament.match_dispute d JOIN tournament.match m ON m.id=d.match_id WHERE m.tournament_instance_id=$1 AND d.status IN ('OPEN','UNDER_REVIEW') LIMIT 1",[instance])).rowCount)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    const facts=[];const firstRoundEntries:string[]=[],leafDepths:number[]=[];
    for(const m of rows){const seen=new Set<string>();let at:typeof m|undefined=m;while(at?.next_match_id){if(seen.has(at.id))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');seen.add(at.id);at=rows.find(r=>r.id===at!.next_match_id);if(!at)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');}
      const participants=(await tx.query<{entry_id:string;slot:string}>(`SELECT p.entry_id,p.slot FROM tournament.match_participant p JOIN tournament.competition_entry e ON e.id=p.entry_id WHERE p.match_id=$1 AND e.tournament_instance_id=$2 ORDER BY p.slot FOR SHARE OF p,e`,[m.id,instance])).rows;
      const total=(await tx.query<{n:number}>('SELECT count(*)::int AS n FROM tournament.match_participant WHERE match_id=$1',[m.id])).rows[0]!.n;
      if(total!==2||participants.length!==2||participants[0]!.slot!=='A'||participants[1]!.slot!=='B'||new Set(participants.map(p=>p.entry_id)).size!==2||!participants.some(p=>p.entry_id===m.winner_entry_id)||!m.loser_entry_id||m.loser_entry_id===m.winner_entry_id||!participants.some(p=>p.entry_id===m.loser_entry_id))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      if(m.decided_by!=='FORFEIT'&&(m.score_a===m.score_b||participants[m.score_a>m.score_b?0:1]!.entry_id!==m.winner_entry_id))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      const feeders=rows.filter(r=>r.next_match_id===m.id);
      if(feeders.length!==0&&feeders.length!==2)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      if(feeders.length===2&&!participants.every(p=>feeders.some(f=>f.winner_entry_id===p.entry_id)))throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
      if(!feeders.length){firstRoundEntries.push(...participants.map(p=>p.entry_id));leafDepths.push(seen.size);}
      facts.push({match_id:m.id,result_id:m.result_id,winner_entry_id:m.winner_entry_id,loser_entry_id:m.loser_entry_id,next_match_id:m.next_match_id,score_a:m.score_a,score_b:m.score_b,decided_by:m.decided_by,finalized_at:m.finalized_at!.toISOString(),participants});
    }
    const entries=(await tx.query<{id:string}>('SELECT id FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY id FOR SHARE',[instance])).rows;
    if(entries.length!==capacity||firstRoundEntries.length!==capacity||new Set(firstRoundEntries).size!==capacity||!entries.every(e=>firstRoundEntries.includes(e.id))||new Set(leafDepths).size!==1)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
    return registrationTermsHash(facts.map(f=>registrationTermsHash(f)));
  }
  async evaluate(authorization:string|undefined,key:string|undefined,correlation:string){
    idempotencyKey(key);return this.authorized(authorization,'FINAL_LOCK',async()=>{
      const ids=await this.dueIds();const results=[];for(const id of ids)try{const r=await this.command(authorization,'FINAL_LOCK',id,hashToken(`${key}:${id}`),correlation);results.push(r.body);}catch(error){results.push({instance_id:id,error_code:error instanceof ApplicationError?error.code:'LIFECYCLE_TRANSITION_INVALID'});}
      return {instances:results};
    });
  }
  private async dueIds(){return this.auth.withSystemTransaction(async tx=>(await tx.query<{id:string}>(`SELECT i.id FROM tournament.tournament_instance i JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id
    WHERE i.status IN ('OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED') AND s.final_lock_at<=clock_timestamp() ORDER BY s.final_lock_at,i.id LIMIT 64`)).rows.map(r=>r.id));}
  async processDueAsSystem(){
    const results=[];for(const id of await this.dueIds())try{results.push(await this.processDeadlineAsSystem(id));}catch(error){results.push({instance_id:id,error_code:error instanceof ApplicationError?error.code:'LIFECYCLE_TRANSITION_INVALID'});}return {instances:results};
  }
  async processDeadlineAsSystem(id:string){
    id=uuid(id).toLowerCase();return this.retry(async()=>{
      const found=await this.auth.withSystemTransaction(tx=>this.discover(tx,id));return this.auth.withSystemTransaction(async(tx,store)=>{
        await this.auth.lockIdentitiesWithin(tx,found.users);
        return (await store.executeOnceWithin(tx,{actorId:SYSTEM,command:`SYSTEM_FINAL_LOCK:${id}`,key:`deadline:${id}`,requestHash:hashToken(id)},async()=>({status:200,body:await this.executeWithin(tx,store,found,id,'FINAL_LOCK',null,randomUUID())}))).body;
      });
    });
  }
}
