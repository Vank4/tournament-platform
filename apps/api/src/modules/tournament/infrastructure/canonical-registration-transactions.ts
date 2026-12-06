import {BadRequestException,Inject,Injectable} from '@nestjs/common';
import {randomUUID,createHmac} from 'node:crypto';
import * as argon2 from 'argon2';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {REGISTRATION_GAME_ACCOUNT,type RegistrationGameAccountPort} from '../../game/application/registration-game-account-port.js';
import {RegistrationTeamPort,type RegistrationTeam} from '../../team/application/registration-team-port.js';
import {PlayerScheduleCommitmentPort} from '../../operation/application/player-schedule-commitment-port.js';
import {ParticipationHoldPort} from '../../wallet/application/participation-hold-port.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {RegistrationContractError,registrationCommand,registrationIdentitySnapshot,type RegistrationSelection} from '../domain/registration-contract.js';
import type {QueueTermsDocument} from '../domain/queue-terms-document.js';
import {RegistrationConfigurationPort} from './registration-configuration.js';
import {ReviewedRegistrationPolicy} from './reviewed-registration-policy.js';
import {QueueTermsReader} from './queue-terms-reader.js';
import {RegistrationFillFirst} from './registration-fill-first.js';

type Identity=ReturnType<typeof registrationIdentitySnapshot>;
type Snapshot={id:string;member_id:string;user_id:string;queue_id:string;terms_snapshot_id:string;schedule_commitment_id:string;hold_id:string|null;identity:Identity;captured_at:Date};
class RetryMemberSet extends Error{}

/** Staged authorized application commands, intentionally NOT exposed by HTTP create/join.
 * No bypass flag. All owner effects share one transaction. Full rollout gates remain in CCR-015/016.
 */
@Injectable()
export class CanonicalRegistrationTransactions {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService,
    @Inject(RegistrationConfigurationPort) private readonly config:RegistrationConfigurationPort,@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,
    @Inject(QueueTermsReader) private readonly terms:QueueTermsReader,@Inject(REGISTRATION_GAME_ACCOUNT) private readonly games:RegistrationGameAccountPort,
    @Inject(RegistrationTeamPort) private readonly teams:RegistrationTeamPort,@Inject(PlayerScheduleCommitmentPort) private readonly schedule:PlayerScheduleCommitmentPort,
    @Inject(ParticipationHoldPort) private readonly holds:ParticipationHoldPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort,
    @Inject(RegistrationFillFirst) private readonly fillFirst:RegistrationFillFirst){}
  private parse(body:unknown,action:'CREATE'|'JOIN'){try{return registrationCommand(body,action);}catch(error){if(error instanceof RegistrationContractError)throw new BadRequestException();throw error;}}
  private fingerprint(actor:string,key:string,resource:string,body:unknown){return createHmac('sha256',process.env.AUTH_LOCAL_SIGNING_KEY!).update(JSON.stringify({actor,key,resource,body})).digest('hex');}
  private async translate<T>(work:()=>Promise<T>):Promise<T>{
    for(let attempt=0;;attempt++)try{return await work();}catch(error){
      if((error instanceof RetryMemberSet||['40P01','40001'].includes((error as {code:string}).code))&&attempt<2)continue;
      const e=error as {code?:string;constraint?:string};
      if(e.code==='23P01')throw new ApplicationError('SCHEDULE_CONFLICT');
      if(e.code==='23505'){
        if(e.constraint==='tournament_team_casefold_name'||e.constraint==='tournament_team_queue_id_name_key')throw new ApplicationError('TEAM_NAME_CONFLICT');
        if(e.constraint==='one_active_registration_identity')throw new ApplicationError('UID_ALREADY_REGISTERED');
        throw new ApplicationError('ALREADY_IN_TEAM');
      }
      if(error instanceof RetryMemberSet)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');throw error;
    }
  }
  private async actorWithin(tx:Transaction,user:string){await this.auth.requireVerifiedActiveActor(tx,user);await this.rules.assertActorRulesWithin(tx,user,['PLAYER_CODE_OF_CONDUCT']);}
  private async legacyWorkloadWithin(tx:Transaction,user:string){
    const memberships=await this.teams.activeMembershipsWithin(tx,user);if(memberships.length>100)throw new ApplicationError('SCHEDULE_CONFLICT');
    const instances=(await tx.query<{queue_id:string;instance_id:string}>(`SELECT q.id AS queue_id,i.id AS instance_id FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id
      WHERE q.id=ANY($1::uuid[]) AND i.status NOT IN ('COMPLETED','CANCELLED')`,[memberships.map(m=>m.queue_id)])).rows;
    const activeQueues=new Set(instances.map(i=>i.queue_id)),activeMembers=memberships.filter(m=>activeQueues.has(m.queue_id));
    const captured=(await tx.query<{member_id:string}>('SELECT member_id FROM tournament.registration_identity_snapshot WHERE member_id=ANY($1::uuid[])',[activeMembers.map(m=>m.id)])).rows;
    if(activeMembers.some(m=>!captured.some(c=>c.member_id===m.id)))throw new ApplicationError('SCHEDULE_CONFLICT');
    // Unknown legacy roster is not reconciled by guessing a current profile.
    if((await tx.query(`SELECT 1 FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id JOIN tournament.tournament_instance i ON i.id=e.tournament_instance_id
      WHERE r.user_id=$1 AND i.status NOT IN ('COMPLETED','CANCELLED') AND r.registration_snapshot_id IS NULL LIMIT 1`,[user])).rowCount)throw new ApplicationError('SCHEDULE_CONFLICT');
    return instances.map(i=>i.instance_id);
  }
  private async snapshotWithin(tx:Transaction,member:string){return (await tx.query<Snapshot>('SELECT * FROM tournament.registration_identity_snapshot WHERE member_id=$1',[member])).rows[0];}
  private async acceptanceWithin(tx:Transaction,user:string,document:QueueTermsDocument,hash:string){
    const accepted=await this.terms.acceptanceWithin(tx,user,document.queue_id,document.snapshot_id);
    if(!accepted||accepted.terms_hash!==hash||Date.parse(accepted.accepted_at)<Date.parse(document.published_at))throw new ApplicationError('TERMS_NOT_ACCEPTED');
  }
  private window(document:QueueTermsDocument){return {from:Date.parse(document.scheduling.player_busy_from),until:Date.parse(document.scheduling.player_busy_until)};}
  private async openWithin(tx:Transaction,queue:string,action:'CREATE'|'JOIN'|'WITHDRAW',document:QueueTermsDocument){
    const q=await this.config.lockQueueWithin(tx,queue),now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now.getTime();
    if(!['OPEN','CAPACITY_FILLED','PENDING_ADMIN_APPROVAL','APPROVED'].includes(q.status)||!['FORMATION_OPEN',...(action==='CREATE'?[]:['CONSOLIDATION'])].includes(q.phase)||
      now>=Date.parse(document.scheduling.final_lock_at)||(action!=='WITHDRAW'&&now<Date.parse(document.scheduling.opens_at)))throw new ApplicationError('REGISTRATION_LOCKED');
    return {q,now};
  }
  async assertRosterMemberWithin(tx:Transaction,team:RegistrationTeam,member:{id:string;user_id:string},document:QueueTermsDocument,hash:string){
    await this.actorWithin(tx,member.user_id);
    const s=await this.snapshotWithin(tx,member.id);
    if(!s||s.user_id!==member.user_id||s.queue_id!==document.queue_id||s.terms_snapshot_id!==document.snapshot_id||s.identity.terms_hash!==hash||!await this.teams.hasReservationWithin(tx,s.id))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    await this.restrictions.assertWithin(tx,member.user_id,{game_id:document.game.game_id,instance_id:document.instance_id,registered_at:s.captured_at});
    await this.acceptanceWithin(tx,member.user_id,document,hash);
    const g=s.identity;
    await this.games.assertSnapshotWithin(tx,member.user_id,{id:g.game_account_id,user_id:g.user_id,game_id:g.game_id,server:g.server,uid:g.uid,ign:g.ign,revision:g.revision,identifier_policy_version:g.identifier_policy_version,verification_level:g.verification_level,verification_evidence:null},document.game);
    if(document.game.required_verification!=='NONE')throw new ApplicationError('GAME_VERIFICATION_REQUIRED');
    const window=this.window(document);await this.schedule.assertPlayerWithin(tx,{id:s.schedule_commitment_id,user:member.user_id,instance:document.instance_id,...window});
    await this.schedule.assertWorkloadWithin(tx,member.user_id,await this.legacyWorkloadWithin(tx,member.user_id),window,s.schedule_commitment_id);
    await this.holds.assertHeldWithin(tx,member.user_id,document.queue_id,team.id,s.hold_id,document.pricing.fee_v);
  }
  private async writeAdmissionWithin(tx:Transaction,store:FoundationStore,actor:string,document:QueueTermsDocument,hash:string,input:RegistrationSelection,team:RegistrationTeam,member:string,identity:Parameters<typeof registrationIdentitySnapshot>[0],now:number,correlation:string){
    const commitment=randomUUID(),snapshot=randomUUID();
    await this.schedule.reserveWithin(tx,{id:commitment,user_id:actor,instance_id:document.instance_id,...this.window(document)});
    const hold=await this.holds.holdWithin(tx,store,{actor,queue:document.queue_id,team:team.id,amount:document.pricing.fee_v,correlation});
    const captured=registrationIdentitySnapshot(identity,actor,input,now);
    await tx.query(`INSERT INTO tournament.registration_identity_snapshot(id,member_id,user_id,queue_id,terms_snapshot_id,schedule_commitment_id,hold_id,game_id,server,uid,identity,captured_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[snapshot,member,actor,document.queue_id,document.snapshot_id,commitment,hold?.id??null,captured.game_id,captured.server,captured.uid,captured,new Date(now)]);
    await this.teams.reserveIdentityWithin(tx,{snapshot,user:actor,queue:document.queue_id,game:captured.game_id,server:captured.server,uid:captured.uid});
    return {team_id:team.id,member_id:member,queue_id:document.queue_id,terms_snapshot_id:document.snapshot_id,game_identity_snapshot_id:snapshot,schedule_commitment_id:commitment,hold,team_status:team.status,revision:team.revision};
  }
  create(authorization:string|undefined,queueId:string,body:unknown,keyHeader:string|undefined,correlation:string){
    return this.admit(authorization,'CREATE',uuid(queueId).toLowerCase(),this.parse(body,'CREATE'),idempotencyKey(keyHeader),correlation);
  }
  join(authorization:string|undefined,teamId:string,body:unknown,keyHeader:string|undefined,correlation:string){
    return this.admit(authorization,'JOIN',uuid(teamId).toLowerCase(),this.parse(body,'JOIN'),idempotencyKey(keyHeader),correlation);
  }
  private admit(authorization:string|undefined,action:'CREATE'|'JOIN',resource:string,input:ReturnType<typeof registrationCommand>,key:string,correlation:string){
    return this.translate(async()=>{
      await this.auth.authenticate(authorization);
      const discovery=action==='JOIN'?await this.auth.withSystemTransaction(tx=>this.teams.discoverWithin(tx,resource)):null;
      if(discovery&&discovery.members.length>10)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
      const queue=discovery?.queue_id??resource;
      return this.auth.withSessionActors(authorization,discovery?.members.map(m=>m.user_id)??[],async(tx,actor,store)=>{
        await this.actorWithin(tx,actor);await this.auth.limit('registration-actor',actor);
        const context=await this.policy.historicalWithin(tx,queue);
        await this.restrictions.assertWithin(tx,actor,{game_id:context.document.game.game_id,instance_id:context.document.instance_id});
        const response=await store.executeOnceWithin(tx,{actorId:actor,command:`CANONICAL_${action}:${resource}`,key,requestHash:this.fingerprint(actor,key,resource,input)},async()=>{
          await this.config.lockQueueWithin(tx,queue);
          let locked:RegistrationTeam|undefined;
          let members:Awaited<ReturnType<RegistrationTeamPort['membersWithin']>>=[];
          if(discovery){
            locked=await this.teams.lockWithin(tx,resource);members=await this.teams.membersWithin(tx,resource);
            if(locked.queue_id!==queue||members.map(m=>m.id).sort().join()!==discovery.members.map(m=>m.id).sort().join())throw new RetryMemberSet();
          }
          const terms=await this.policy.publishedWithin(tx,queue),d=terms.document;
          const {q,now}=await this.openWithin(tx,queue,action,d);
          if(terms.id!==input.terms_snapshot_id||terms.terms_hash!==input.terms_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
          await this.acceptanceWithin(tx,actor,d,terms.terms_hash);await this.teams.assertNotMemberWithin(tx,actor,queue);
          if(discovery){
            if(members.length!==locked!.member_count||locked!.max_members!==d.pricing.roster_size)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
            if(locked!.status!=='FORMING'||locked!.member_count>=locked!.max_members)throw new ApplicationError('TEAM_FULL');
            await this.auth.limit('registration-password',actor+':'+resource);
            if(locked!.access_type==='PASSWORD_PROTECTED'&&(!input.password||!locked!.password_hash||!await argon2.verify(locked!.password_hash,input.password)))throw new ApplicationError('TEAM_PASSWORD_INVALID');
            for(const member of members)await this.assertRosterMemberWithin(tx,locked!,member,d,terms.terms_hash);
          }else if(q.claimed_entries>=q.max_entries)throw new ApplicationError('QUEUE_CAPACITY_FULL');
          const account=await this.games.ownedWithin(tx,actor,{id:input.game_account_id,revision:input.game_account_revision},d.game);
          if(d.game.required_verification!=='NONE')throw new ApplicationError('GAME_VERIFICATION_REQUIRED');
          await this.schedule.assertWorkloadWithin(tx,actor,await this.legacyWorkloadWithin(tx,actor),this.window(d));
          let changed:{team:RegistrationTeam;member:string};
          if(action==='CREATE'){
            if(!('name' in input)||!('access_type' in input))throw new BadRequestException();
            const passwordHash=input.password?await argon2.hash(input.password,{type:argon2.argon2id,memoryCost:65536,timeCost:3,parallelism:1}):null;
            changed=await this.teams.createWithin(tx,{queue,actor,name:input.name,access:input.access_type,passwordHash,rosterSize:d.pricing.roster_size});
            const claimed=await tx.query(`UPDATE tournament.queue_team_slot SET status='CLAIMED',claimed_team_id=$2 WHERE id=(SELECT id FROM tournament.queue_team_slot
              WHERE queue_id=$1 AND status='AVAILABLE' ORDER BY slot_number LIMIT 1 FOR UPDATE) RETURNING id`,[queue,changed.team.id]);
            if(claimed.rowCount!==1)throw new ApplicationError('QUEUE_CAPACITY_FULL');
            await tx.query('UPDATE tournament.queue SET claimed_entries=claimed_entries+1,updated_at=clock_timestamp() WHERE id=$1',[queue]);
          }else changed=await this.teams.joinWithin(tx,locked!,actor);
          // Clock may cross final lock during password hashing/contended owner locks.
          const finalCheck=await this.openWithin(tx,queue,action,d);
          const result=await this.writeAdmissionWithin(tx,store,actor,d,terms.terms_hash,input,changed.team,changed.member,account,finalCheck.now,correlation);
          await this.openWithin(tx,queue,action,d);
          if(changed.team.status==='READY'){
            await tx.query('UPDATE tournament.queue SET ready_entries=ready_entries+1,updated_at=clock_timestamp() WHERE id=$1',[queue]);
            await tx.query("UPDATE tournament.tournament_instance SET status='CAPACITY_FILLED' WHERE id=$1 AND (SELECT ready_entries>=max_entries FROM tournament.queue WHERE id=$2)",[d.instance_id,queue]);
            const capacity=(await tx.query<{full:boolean}>('SELECT ready_entries=max_entries AS full FROM tournament.queue WHERE id=$1',[queue])).rows[0]?.full;
            if(capacity)await this.fillFirst.spawnWithin(tx,store,queue,actor,correlation);
          }
          const event=action==='CREATE'?'TEAM_CREATED':'TEAM_MEMBER_JOINED';
          await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:event,resourceType:'TOURNAMENT_TEAM',resourceId:changed.team.id,correlationId:correlation,metadata:{queue_id:queue,member_id:changed.member,terms_snapshot_id:d.snapshot_id,revision:changed.team.revision}});
          await store.appendOutbox(tx,{eventId:randomUUID(),eventType:event,eventVersion:1,aggregateType:'TOURNAMENT_TEAM',aggregateId:changed.team.id,aggregateVersion:String(changed.team.revision),correlationId:correlation,occurredAt:new Date(finalCheck.now).toISOString(),payload:{queue_id:queue,team_id:changed.team.id,member_id:changed.member,terms_snapshot_id:d.snapshot_id,revision:changed.team.revision}});
          return {status:action==='CREATE'?201:200,body:result};
        });return response;
      });
    });
  }
  withdraw(authorization:string|undefined,teamId:string,keyHeader:string|undefined,correlation:string){
    const id=uuid(teamId).toLowerCase(),key=idempotencyKey(keyHeader);
    return this.translate(async()=>{
      await this.auth.authenticate(authorization);const discovery=await this.auth.withSystemTransaction(tx=>this.teams.discoverWithin(tx,id));
      return this.auth.withSessionActors(authorization,discovery.members.map(m=>m.user_id),async(tx,actor,store)=>{
        // Recovery does not require ACTIVE/new rules/new GameAccount, but session/verified/non-banned authority remains.
        await this.auth.limit('registration-withdraw',actor);
        return store.executeOnceWithin(tx,{actorId:actor,command:`CANONICAL_WITHDRAW:${id}`,key,requestHash:this.fingerprint(actor,key,id,{action:'WITHDRAW'})},async()=>{
          await this.config.lockQueueWithin(tx,discovery.queue_id);
          const team=await this.teams.lockWithin(tx,id),members=await this.teams.membersWithin(tx,id);
          if(team.queue_id!==discovery.queue_id||members.map(m=>m.id).sort().join()!==discovery.members.map(m=>m.id).sort().join())throw new RetryMemberSet();
          const member=members.find(m=>m.user_id===actor);if(!member)throw new ApplicationError('NOT_IN_TEAM');
          if(members.length!==team.member_count||!['FORMING','READY','ACTION_REQUIRED'].includes(team.status))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
          const snapshot=await this.snapshotWithin(tx,member.id);
          if(!snapshot||snapshot.user_id!==actor||snapshot.queue_id!==team.queue_id)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
          // Immutable original terms, not a new current policy; deliberately no policy/current account check.
          const terms=await this.terms.currentWithin(tx,team.queue_id);
          if(terms.id!==snapshot.terms_snapshot_id||terms.terms_hash!==snapshot.identity.terms_hash)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
          const d=terms.document;await this.openWithin(tx,team.queue_id,'WITHDRAW',d);
          // A slot moved earlier must not allow withdrawal after the actual lock; config inactivity must not trap funds.
          await tx.query('SELECT tournament.lock_registration_configuration($1)',[team.queue_id]);
          const slot=(await tx.query<{final_lock_at:Date;now:Date}>('SELECT final_lock_at,clock_timestamp() AS now FROM tournament.schedule_slot WHERE id=$1',[d.slot_id])).rows[0];
          if(!slot||slot.now>=slot.final_lock_at)throw new ApplicationError('ROSTER_LOCKED');
          const release=await this.holds.releaseWithin(tx,store,{actor,queue:team.queue_id,team:id,id:snapshot.hold_id,amount:d.pricing.fee_v,correlation});
          if(!await this.schedule.releaseWithin(tx,{id:snapshot.schedule_commitment_id,user_id:actor,instance_id:d.instance_id}))throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
          await this.teams.releaseIdentityWithin(tx,snapshot.id);
          const next=await this.teams.withdrawWithin(tx,team,member),wasReady=team.status==='READY';
          if(wasReady&&!(await tx.query('UPDATE tournament.queue SET ready_entries=ready_entries-1,updated_at=clock_timestamp() WHERE id=$1 AND ready_entries>0',[team.queue_id])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
          if(next.member_count===0){
            const freed=await tx.query("UPDATE tournament.queue_team_slot SET status='AVAILABLE',claimed_team_id=NULL WHERE queue_id=$1 AND claimed_team_id=$2 AND status='CLAIMED' RETURNING id",[team.queue_id,id]);
            if(freed.rowCount!==1)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
            if(!(await tx.query('UPDATE tournament.queue SET claimed_entries=claimed_entries-1,updated_at=clock_timestamp() WHERE id=$1 AND claimed_entries>0',[team.queue_id])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
          }
          await tx.query(`UPDATE tournament.tournament_instance SET status=CASE WHEN EXISTS(SELECT 1 FROM tournament.registration_fill_first WHERE parent_instance_id=$1) THEN 'PENDING_ADMIN_APPROVAL' ELSE 'OPEN' END
            WHERE id=$1 AND status='CAPACITY_FILLED'`,[d.instance_id]);
          await tx.query(`UPDATE tournament.queue SET phase='CONSOLIDATION' WHERE id=$1 AND EXISTS(SELECT 1 FROM tournament.registration_fill_first WHERE parent_instance_id=$2)`,[team.queue_id,d.instance_id]);
          await this.openWithin(tx,team.queue_id,'WITHDRAW',d);
          if((await tx.query<{closed:boolean}>('SELECT clock_timestamp()>=final_lock_at AS closed FROM tournament.schedule_slot WHERE id=$1',[d.slot_id])).rows[0]?.closed)throw new ApplicationError('ROSTER_LOCKED');
          await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'REGISTRATION_WITHDRAWN',resourceType:'TOURNAMENT_TEAM',resourceId:id,correlationId:correlation,metadata:{queue_id:team.queue_id,member_id:member.id,revision:next.revision}});
          return {status:200,body:{team_id:id,member_id:member.id,queue_id:team.queue_id,status:'LEFT',team_status:next.status,revision:next.revision,hold:release}};
        });
      });
    });
  }
}
