import {Inject,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {RegistrationConfigurationPort} from '../infrastructure/registration-configuration.js';
import {ReviewedRegistrationPolicy} from '../infrastructure/reviewed-registration-policy.js';
import {RegistrationLifecycle} from '../infrastructure/registration-lifecycle.js';
import type {QueueTermsDocument} from '../domain/queue-terms-document.js';

export type SandboxTournamentSource={instance_id:string;queue_id:string;terms_id:string;terms_hash:string;pricing:QueueTermsDocument['pricing'];settlement:NonNullable<QueueTermsDocument['settlement']>;
 entries:Array<{id:string;team_id:string;members:Array<{user_id:string;snapshot_id:string;hold_id:string}>}>};
const missing=()=>new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');
@Injectable()
export class SandboxSettlementSource {
 constructor(@Inject(RegistrationConfigurationPort) private readonly config:RegistrationConfigurationPort,@Inject(ReviewedRegistrationPolicy) private readonly policy:ReviewedRegistrationPolicy,@Inject(RegistrationLifecycle) private readonly lifecycle:RegistrationLifecycle){}
 async discoverWithin(tx:Transaction,id:string){return (await tx.query<{user_id:string}>(`SELECT DISTINCT r.user_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 ORDER BY r.user_id LIMIT 1281`,[id])).rows.map(r=>r.user_id);}
 async factsWithin(tx:Transaction,id:string):Promise<{source:SandboxTournamentSource;status:string;starts_at:string;finalHash:string|null;format:string}>{
  const queue=(await tx.query<{id:string}>('SELECT id FROM tournament.queue WHERE instance_id=$1',[id])).rows[0];if(!queue)throw missing();
  const q=await this.config.lockQueueWithin(tx,queue.id),terms=await this.policy.historicalWithin(tx,queue.id),d=terms.document;
  if(!d.settlement||d.mode!=='SANDBOX'||d.currency!=='FAKE_V'||d.pricing.fee_v==='0'||d.pricing.required_entries>128||(d.pricing.required_entries&(d.pricing.required_entries-1))!==0)throw missing();
  const lock=(await tx.query<{terms_snapshot_id:string;receipt:{format:string}}>("SELECT terms_snapshot_id,receipt FROM tournament.registration_lifecycle_transition WHERE instance_id=$1 AND action='FINAL_LOCK'",[id])).rows[0];
  if(!lock||lock.terms_snapshot_id!==terms.id||lock.receipt.format!=='SINGLE_ELIMINATION')throw missing();
  const rows=(await tx.query<{id:string;source_team_id:string;status:string}>('SELECT id,source_team_id,status FROM tournament.competition_entry WHERE tournament_instance_id=$1 ORDER BY id',[id])).rows;
  if(rows.length!==d.pricing.required_entries||rows.some(e=>e.status==='DISQUALIFIED'))throw missing();
  const entries:SandboxTournamentSource['entries']=[];const users=new Set<string>();
  for(const e of rows){const roster=(await tx.query<{user_id:string;snapshot_id:string;hold_id:string;valid:boolean}>(`SELECT r.user_id,s.id AS snapshot_id,s.hold_id,
    (r.prize_eligible IS TRUE AND s.user_id=r.user_id AND s.queue_id=$2 AND s.terms_snapshot_id=$3 AND s.terms_hash=$4 AND s.uid=r.game_account_uid) AS valid
    FROM tournament.tournament_roster_member r LEFT JOIN tournament.registration_identity_snapshot s ON s.id=r.registration_snapshot_id WHERE r.competition_entry_id=$1 ORDER BY r.user_id`,[e.id,queue.id,terms.id,terms.terms_hash])).rows;
   if(roster.length!==d.pricing.roster_size||roster.some(r=>!r.valid||!r.hold_id||users.has(r.user_id)))throw missing();
   for(const r of roster)users.add(r.user_id);entries.push({id:e.id,team_id:e.source_team_id,members:roster.map(({user_id,snapshot_id,hold_id})=>({user_id,snapshot_id,hold_id}))});}
  const final=(await tx.query<{source_hash:string}>("SELECT source_hash FROM tournament.effective_registration_finalization WHERE instance_id=$1",[id])).rows[0];
  return {source:{instance_id:id,queue_id:queue.id,terms_id:terms.id,terms_hash:terms.terms_hash,pricing:d.pricing,settlement:d.settlement,entries},status:q.status,starts_at:d.scheduling.starts_at,finalHash:final?.source_hash??null,format:lock.receipt.format};
 }
 async assertStartedWithin(tx:Transaction,facts:Awaited<ReturnType<SandboxSettlementSource['factsWithin']>>){
  if(facts.status!=='IN_PROGRESS'||facts.finalHash)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
  const started=(await tx.query<{id:string;started_at:Date}>(`SELECT id,started_at FROM tournament.match WHERE tournament_instance_id=$1 AND state='IN_PROGRESS' AND started_at>=$2::timestamptz AND started_at<=clock_timestamp() AND clock_timestamp()>=$2::timestamptz ORDER BY id LIMIT 1`,[facts.source.instance_id,facts.starts_at])).rows[0];
  if(!started)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
  const participants=(await tx.query<{entry_id:string}>('SELECT entry_id FROM tournament.match_participant WHERE match_id=$1 ORDER BY entry_id',[started.id])).rows;
  if(participants.length!==2||new Set(participants.map(p=>p.entry_id)).size!==2||participants.some(p=>!facts.source.entries.some(e=>e.id===p.entry_id)))throw missing();
  return {match_id:started.id,started_at:started.started_at.toISOString()};
 }
 async finalWithin(tx:Transaction,facts:Awaited<ReturnType<SandboxSettlementSource['factsWithin']>>){
  if(facts.status!=='IN_PROGRESS'||!facts.finalHash)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
  if(await this.lifecycle.resultFinalityWithin(tx,facts.source.instance_id,facts.source.pricing.required_entries,facts.format)!==facts.finalHash)throw missing();
  const rows=(await tx.query<{id:string;next_match_id:string|null;winner_entry_id:string;loser_entry_id:string}>(`SELECT m.id,m.next_match_id,r.winner_entry_id,r.loser_entry_id FROM tournament.match m JOIN tournament.match_result r ON r.match_id=m.id WHERE m.tournament_instance_id=$1 ORDER BY m.id`,[facts.source.instance_id])).rows;
  const champion=rows.find(m=>!m.next_match_id);if(!champion)throw missing();
  const placements=[{entry_id:champion.winner_entry_id,from:1,to:1}];
  for(const m of rows){let depth=0,at=m;while(at.next_match_id){if(++depth>7)throw missing();at=rows.find(r=>r.id===at.next_match_id)!;if(!at)throw missing();}placements.push({entry_id:m.loser_entry_id,from:2**depth+1,to:2**(depth+1)});}
  if(new Set(placements.map(p=>p.entry_id)).size!==facts.source.entries.length)throw missing();return {result_hash:facts.finalHash,placements};
 }
}
