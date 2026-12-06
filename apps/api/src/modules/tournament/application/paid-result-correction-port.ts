import {Inject,Injectable,ForbiddenException,NotFoundException,ConflictException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {FinalResultSourcePort} from './final-result-source-port.js';
import {SandboxSettlementSource} from './sandbox-settlement-source.js';
import {RegistrationLifecycle} from '../infrastructure/registration-lifecycle.js';
@Injectable()
export class PaidResultCorrectionPort {
 constructor(@Inject(FinalResultSourcePort) private readonly results:FinalResultSourcePort,@Inject(SandboxSettlementSource) private readonly settlement:SandboxSettlementSource,@Inject(RegistrationLifecycle) private readonly lifecycle:RegistrationLifecycle){}
 async discoverWithin(tx:Transaction,id:string){const p=(await tx.query<{match_id:string}>('SELECT match_id FROM tournament.result_correction_proposal WHERE id=$1',[id])).rows[0];if(!p)throw new NotFoundException();return {match_id:p.match_id,...await this.results.discoverWithin(tx,p.match_id)};}
 async within(tx:Transaction,id:string,actor:string,sid:string){
  const found=await this.discoverWithin(tx,id),current=await this.results.readWithin(tx,found.match_id);
  if(!(await tx.query<{allowed:boolean}>('SELECT tournament.correction_staff($1,$2,$3,clock_timestamp()) allowed',[actor,sid,found.match_id])).rows[0]?.allowed)throw new ForbiddenException('Independent finance reviewer required');
  const p=(await tx.query<{expected_source_hash:string;score_a:number;score_b:number}>('SELECT expected_source_hash,score_a,score_b FROM tournament.result_correction_proposal WHERE id=$1',[id])).rows[0]!;
  const hash=(await tx.query<{hash:string}>("SELECT encode(public.digest($1::jsonb::text,'sha256'),'hex') hash",[current])).rows[0]!.hash;
  if(hash!==p.expected_source_hash)throw new ConflictException('Effective source changed');
  const facts=await this.settlement.factsWithin(tx,found.instance_id);
  if(current.kind!=='PLAYED'||current.next_match_id||!facts.finalHash||!['IN_PROGRESS','COMPLETED'].includes(facts.status)||await this.lifecycle.resultFinalityWithin(tx,found.instance_id,facts.source.pricing.required_entries,facts.format)!==facts.finalHash)throw new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');
  const matches=(await tx.query<{id:string;next_match_id:string|null;winner_entry_id:string;loser_entry_id:string}>(`SELECT m.id,m.next_match_id,r.winner_entry_id,r.loser_entry_id FROM tournament.match m JOIN tournament.effective_match_result r ON r.match_id=m.id WHERE m.tournament_instance_id=$1 ORDER BY m.id LIMIT 128`,[found.instance_id])).rows;
  const final=matches.find(m=>!m.next_match_id);if(!final||final.id!==found.match_id||matches.length!==facts.source.pricing.required_entries-1)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const participants=(await tx.query<{entry_id:string;slot:string}>('SELECT entry_id,slot FROM tournament.match_participant WHERE match_id=$1 ORDER BY slot',[found.match_id])).rows;
  if(participants.length!==2||participants[0]!.slot!=='A'||participants[1]!.slot!=='B')throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const winner=participants[p.score_a>p.score_b?0:1]!.entry_id,loser=participants[p.score_a>p.score_b?1:0]!.entry_id;
  const placements=(changed:boolean)=>[{entry_id:changed?winner:final.winner_entry_id,from:1,to:1},...matches.map(m=>{let depth=0,at=m;while(at.next_match_id){if(++depth>7)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');const next=matches.find(r=>r.id===at.next_match_id);if(!next)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');at=next;}return {entry_id:changed&&m.id===final.id?loser:m.loser_entry_id,from:2**depth+1,to:2**(depth+1)};})];
  return {...found,proposal_id:id,source_hash:hash,result_hash:facts.finalHash,source:facts.source,original:placements(false),proposed:placements(true)};
 }
}
