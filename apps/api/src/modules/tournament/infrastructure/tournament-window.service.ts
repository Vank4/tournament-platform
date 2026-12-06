import {Inject,Injectable,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {RegistrationLifecycle} from './registration-lifecycle.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';

/** Discovery is not admission. Mutations use the reviewed canonical lifecycle. */
@Injectable()
export class TournamentWindowService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,
    @Inject(RegistrationLifecycle) private readonly lifecycle:RegistrationLifecycle){}
  async getActiveQueueForSlot(authorization:string|undefined,slotId:string){
    return this.auth.withSessionActor(authorization,async tx=>{
      const row=(await tx.query(`SELECT q.id AS queue_id,q.phase,q.max_entries,q.claimed_entries,q.ready_entries,
        ti.id AS instance_id,ti.instance_no,ti.status AS instance_status,ss.id AS slot_id,ss.slot_code,ss.opens_at,ss.final_lock_at,ss.starts_at,
        tt.id AS template_id,tt.name AS template_name,tt.format,tt.players_per_entry,
        pp.fee_per_player_v::text,pp.expected_gross_v::text,pp.prize_total_v::text
        FROM tournament.schedule_slot ss JOIN tournament.tournament_instance ti ON ti.schedule_slot_id=ss.id
        JOIN tournament.queue q ON q.instance_id=ti.id JOIN tournament.tournament_template tt ON tt.id=ss.template_id
        JOIN tournament.pricing_plan pp ON pp.id=ss.pricing_plan_id
        WHERE ss.id=$1 AND ti.status='OPEN' AND q.phase IN ('FORMATION_OPEN','CONSOLIDATION')
        AND q.claimed_entries<q.max_entries AND clock_timestamp()>=ss.opens_at AND clock_timestamp()<ss.final_lock_at
        ORDER BY ti.instance_no LIMIT 1`,[slotId])).rows[0];
      if(!row)throw new NotFoundException('No active forming queue found for this slot');
      return {queue_id:row.queue_id,phase:row.phase,max_entries:row.max_entries,claimed_entries:row.claimed_entries,ready_entries:row.ready_entries,can_register:false,
        instance:{id:row.instance_id,instance_no:row.instance_no,status:row.instance_status},
        slot:{id:row.slot_id,slot_code:row.slot_code,opens_at:row.opens_at,final_lock_at:row.final_lock_at,starts_at:row.starts_at},
        template:{id:row.template_id,name:row.template_name,format:row.format,players_per_entry:row.players_per_entry},
        pricing:{fee_per_player_v:row.fee_per_player_v,expected_gross_v:row.expected_gross_v,prize_total_v:row.prize_total_v}};
    });
  }
  /** Compatibility barrier for the gated legacy adapter: never writes. */
  async spawnNextInstanceWithin(_tx:Transaction,_slot:string,_capacity:number):Promise<{instanceId:string;instanceNo:number;queueId:string}|null>{
    throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  }
  evaluateRegistrationWindows(authorization:string|undefined,key:string|undefined,correlation:string){return this.lifecycle.evaluate(authorization,key,correlation);}
  async approveInstance(authorization:string|undefined,instance:string,key:string|undefined,correlation:string){
    return (await this.lifecycle.command(authorization,'APPROVE',instance,key,correlation)).body;
  }
  async listPublicTournaments() {
    return this.auth.withSystemTransaction(async tx => {
      const rows = (await tx.query(`SELECT
        ti.id AS id,
        ti.instance_no,
        ti.status AS status,
        tt.name AS title,
        tt.format AS format,
        g.name AS game,
        g.code AS game_code,
        pp.prize_total_v::text AS prize_pool,
        pp.fee_per_player_v::text AS entry_fee,
        q.ready_entries AS current_entries,
        q.max_entries AS max_entries,
        q.phase AS phase,
        ss.starts_at AS starts_at,
        ss.opens_at AS opens_at,
        ss.final_lock_at AS final_lock_at
      FROM tournament.tournament_instance ti
      JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
      JOIN tournament.tournament_template tt ON tt.id = ss.template_id
      JOIN game.game_mode gm ON gm.id = tt.game_mode_id
      JOIN game.game g ON g.id = gm.game_id
      JOIN tournament.pricing_plan pp ON pp.id = ss.pricing_plan_id
      JOIN tournament.queue q ON q.instance_id = ti.id
      ORDER BY ss.starts_at ASC, ti.instance_no ASC,ti.id LIMIT 501`)).rows;
      if(rows.length>500)throw new ServiceUnavailableException('Discovery pagination required');

      return rows.map((r: any) => ({
        id: r.id,
        instanceNo: r.instance_no,
        title: r.title,
        game: r.game,
        gameCode: r.game_code,
        format: r.format,
        prizePool: r.prize_pool,
        entryFee: r.entry_fee,
        currentEntries: Number(r.current_entries),
        maxEntries: Number(r.max_entries),
        status: r.status,
        phase: r.phase,
        startsAt: new Date(r.starts_at).toISOString(),
        opensAt: new Date(r.opens_at).toISOString(),
        finalLockAt: new Date(r.final_lock_at).toISOString(),
        canRegister:false,
      }));
    });
  }
}
