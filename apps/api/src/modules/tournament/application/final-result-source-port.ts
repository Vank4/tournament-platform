import {ConflictException,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export type FinalResultSource={match_id:string;instance_id:string;source_id:string;terms_id:string;terms_hash:string;kind:'PLAYED'|'BR';game_id:string;mode_id:string;occurred_at:string;next_match_id:string|null;next_match_slot:'A'|'B'|null;winner_entry_id:string|null;correction_id?:string;correction_revision?:string;entries:{entry_id:string;position:number|null;outcome:'WIN'|'LOSS'|null;users:string[]}[]};
@Injectable()
export class FinalResultSourcePort {
 async discoverWithin(tx:Transaction,match:string){const m=(await tx.query<{instance_id:string}>('SELECT tournament_instance_id AS instance_id FROM tournament.match WHERE id=$1',[match])).rows[0];if(!m)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
 const users=(await tx.query<{user_id:string}>(`SELECT DISTINCT r.user_id FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id=r.competition_entry_id WHERE e.tournament_instance_id=$1 ORDER BY r.user_id LIMIT 1281`,[m.instance_id])).rows.map(r=>r.user_id);if(users.length<2||users.length>1280)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return {...m,users};}
 async readWithin(tx:Transaction,match:string){const scope=await this.discoverWithin(tx,match);await tx.query('SELECT id FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[scope.instance_id]);return (await tx.query<{source:FinalResultSource}>('SELECT tournament.read_final_result_source($1) AS source',[match])).rows[0]!.source;}
 async recordWithin(tx:Transaction,source:FinalResultSource){
 if(source.correction_id){const row=(await tx.query<{source:FinalResultSource;source_hash:string}>('SELECT source,source_hash FROM tournament.result_correction WHERE id=$1 AND match_id=$2',[source.correction_id,source.match_id])).rows[0];if(!row||JSON.stringify(row.source)!==JSON.stringify(source))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');return row.source_hash;}
 await tx.query("INSERT INTO tournament.final_result_effect(match_id,source_id,source,source_hash) VALUES($1,$2,$3,repeat('0',64)) ON CONFLICT(match_id) DO NOTHING",[source.match_id,source.source_id,source]);
 const row=(await tx.query<{source:FinalResultSource;source_hash:string}>('SELECT source,source_hash FROM tournament.final_result_effect WHERE match_id=$1',[source.match_id])).rows[0]!;if(JSON.stringify(row.source)!==JSON.stringify(source))throw new ConflictException('Consumed result source changed');return row.source_hash;}
 async advanceWithin(tx:Transaction,s:FinalResultSource){
  if(s.kind==='BR'){if(s.next_match_id)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');return false;}if(!s.next_match_id)return false;if(!s.next_match_slot||!s.winner_entry_id)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const target=(await tx.query<{tournament_instance_id:string;state:string;started_at:Date|null;round:number}>(`SELECT tournament_instance_id,state,started_at,round FROM tournament.match WHERE id=$1 FOR UPDATE`,[s.next_match_id])).rows[0];
  const parent=(await tx.query<{round:number}>('SELECT round FROM tournament.match WHERE id=$1',[s.match_id])).rows[0]!;
  if(!target||target.tournament_instance_id!==s.instance_id||target.round!==parent.round+1)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const slot=(await tx.query<{entry_id:string|null;source_type:string;source_match_id:string|null}>('SELECT entry_id,source_type,source_match_id FROM tournament.match_participant WHERE match_id=$1 AND slot=$2 FOR UPDATE',[s.next_match_id,s.next_match_slot])).rows[0];
  if(!slot||slot.source_type!=='MATCH_RESULT_WINNER'||slot.source_match_id!==s.match_id||slot.entry_id&&slot.entry_id!==s.winner_entry_id)throw new ConflictException('Dependent feeder source conflict');
  if(slot.entry_id===s.winner_entry_id)return true;
  if(target.started_at||!['PENDING','SCHEDULED'].includes(target.state))throw new ConflictException('Started dependent requires exceptional review');
  if((await tx.query('SELECT 1 FROM tournament.match_participant WHERE match_id=$1 AND slot<>$2 AND entry_id=$3',[s.next_match_id,s.next_match_slot,s.winner_entry_id])).rowCount)throw new ConflictException('Duplicate dependent entry');
  await tx.query('UPDATE tournament.match_participant SET entry_id=$3 WHERE match_id=$1 AND slot=$2',[s.next_match_id,s.next_match_slot,s.winner_entry_id]);
  const participants=(await tx.query<{entry_id:string|null;slot:string}>('SELECT entry_id,slot FROM tournament.match_participant WHERE match_id=$1 ORDER BY slot',[s.next_match_id])).rows;
  if(participants.length!==2||participants[0]!.slot!=='A'||participants[1]!.slot!=='B')throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  if(participants.every(p=>p.entry_id))await tx.query("UPDATE tournament.match SET state='SCHEDULED',updated_at=clock_timestamp() WHERE id=$1 AND state='PENDING'",[s.next_match_id]);return true;
 }
}
