import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

export interface RegistrationConfiguration {
  prize_positions:Array<{position_from:number;position_to:number;amount_v:string}>;
  queue_id:string;instance_id:string;slot_id:string;template_id:string;pricing_id:string;game_mode_id:string;
  required_entries:number;roster_size:number;max_entries:number;participant_type:string;format:string;opens_at:string;final_lock_at:string;starts_at:string;
  fee_v:string;expected_gross_v:string;prize_v:string;platform_v:string;operator_v:string;
}
@Injectable()
export class RegistrationConfigurationPort {
  async lockQueueWithin(tx:Transaction,queueId:string){
    const discovered=(await tx.query<{instance_id:string}>('SELECT instance_id FROM tournament.queue WHERE id=$1',[queueId])).rows[0];
    if(!discovered)throw new ApplicationError('QUEUE_NOT_FOUND');
    const instance=(await tx.query<{status:string}>('SELECT status FROM tournament.tournament_instance WHERE id=$1 FOR UPDATE',[discovered.instance_id])).rows[0];
    const queue=(await tx.query<{instance_id:string;phase:string;claimed_entries:number;ready_entries:number;max_entries:number}>('SELECT instance_id,phase,claimed_entries,ready_entries,max_entries FROM tournament.queue WHERE id=$1 FOR UPDATE',[queueId])).rows[0];
    if(!queue||!instance||queue.instance_id!==discovered.instance_id)throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    return {...queue,status:instance.status};
  }
  async currentWithin(tx:Transaction,queueId:string):Promise<RegistrationConfiguration>{
    await this.lockSourcesWithin(tx,queueId);
    const r=(await tx.query(`SELECT q.id AS queue_id,q.instance_id,s.id AS slot_id,t.id AS template_id,p.id AS pricing_id,t.game_mode_id,
      t.required_entries,t.players_per_entry AS roster_size,q.max_entries,t.participant_type,t.format,s.opens_at,s.final_lock_at,s.starts_at,
      p.fee_per_player_v::text AS fee_v,p.expected_gross_v::text AS expected_gross_v,p.prize_total_v::text AS prize_v,
      p.platform_fee_v::text AS platform_v,p.operator_commission_v::text AS operator_v
      FROM tournament.queue q JOIN tournament.tournament_instance i ON i.id=q.instance_id
      JOIN tournament.schedule_slot s ON s.id=i.schedule_slot_id JOIN tournament.tournament_template t ON t.id=s.template_id
      JOIN tournament.pricing_plan p ON p.id=s.pricing_plan_id AND p.template_id=t.id
      WHERE q.id=$1 AND t.enabled AND p.status='ACTIVE' AND s.status IN ('SCHEDULED','ACTIVE')`,[queueId])).rows[0];
    if(!r)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const prize_positions=(await tx.query<{position_from:number;position_to:number;amount_v:string}>('SELECT position_from,position_to,amount_v::text FROM tournament.prize_rule_position WHERE pricing_plan_id=$1 ORDER BY position_from',[r.pricing_id])).rows;
    return {...r,prize_positions,opens_at:r.opens_at.toISOString(),final_lock_at:r.final_lock_at.toISOString(),starts_at:r.starts_at.toISOString()} as RegistrationConfiguration;
  }
  /** Lock clocks/config even for recovery without requiring currently enabled pricing/game. */
  async lockSourcesWithin(tx:Transaction,queue:string){
    if(!(await tx.query<{ok:boolean}>('SELECT tournament.lock_registration_configuration($1) AS ok',[queue])).rows[0]?.ok)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  }
}
