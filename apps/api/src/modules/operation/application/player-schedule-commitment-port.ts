import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

/** Operations-owned effects only. Caller must hold sorted Identity locks and instance lock,
 * validate canonical scope, legacy workload and current eligibility before calling reserve.
 * A returned commitment is NOT an eligibility decision. No HTTP/client facts accepted here.
 */
@Injectable()
export class PlayerScheduleCommitmentPort {
  async assertInstancePlayersWithin(tx:Transaction,instance:string,ids:string[]){
    if((await tx.query("SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 AND kind='PLAYER_TOURNAMENT' AND state='ACTIVE' AND NOT(id=ANY($2::uuid[])) LIMIT 1",[instance,ids])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  }
  async hasInstanceCommitmentsWithin(tx:Transaction,instanceId:string){return !!(await tx.query('SELECT 1 FROM operation.schedule_commitment WHERE instance_id=$1 LIMIT 1',[instanceId])).rowCount;}
  async assertWorkloadWithin(tx:Transaction,user:string,playerInstances:string[],window:{from:number;until:number},ownCommitment?:string){
    const active=await this.activeWithin(tx,user);
    if(playerInstances.some(instance=>!active.some(c=>c.instance_id===instance&&c.kind==='PLAYER_TOURNAMENT')))throw new ApplicationError('SCHEDULE_CONFLICT');
    const legacy=await tx.query(`SELECT 1 FROM operation.operator_assignment a WHERE a.operator_user_id=$1 AND a.state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE')
      AND NOT EXISTS(SELECT 1 FROM operation.schedule_commitment c WHERE c.assignment_id=a.id AND c.state='ACTIVE' AND c.kind='OPERATOR_TOURNAMENT') LIMIT 1`,[user]);
    if(legacy.rowCount||!Number.isSafeInteger(window.from)||!Number.isSafeInteger(window.until)||window.from>=window.until||active.some(c=>c.id!==ownCommitment&&c.from<window.until&&window.from<c.until))throw new ApplicationError('SCHEDULE_CONFLICT');
  }
  async assertPlayerWithin(tx:Transaction,input:{id:string;user:string;instance:string;from:number;until:number}){
    if(!(await tx.query("SELECT 1 FROM operation.schedule_commitment WHERE id=$1 AND user_id=$2 AND instance_id=$3 AND kind='PLAYER_TOURNAMENT' AND state='ACTIVE' AND starts_at=$4 AND ends_at=$5",[input.id,input.user,input.instance,new Date(input.from),new Date(input.until)])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  }
  async activeWithin(tx:Transaction,userId:string){
    const result=await tx.query<{id:string;instance_id:string;kind:string;starts_at:Date;ends_at:Date}>(`SELECT id,instance_id,kind,starts_at,ends_at
      FROM operation.schedule_commitment WHERE user_id=$1 AND state='ACTIVE' ORDER BY starts_at,id`,[userId]);
    return result.rows.map(row=>({id:row.id,instance_id:row.instance_id,kind:row.kind,from:row.starts_at.getTime(),until:row.ends_at.getTime()}));
  }
  async reserveWithin(tx:Transaction,input:{id:string;user_id:string;instance_id:string;from:number;until:number}){
    if(!Number.isSafeInteger(input.from)||!Number.isSafeInteger(input.until)||input.from>=input.until||
      !Number.isFinite(new Date(input.from).getTime())||!Number.isFinite(new Date(input.until).getTime()))throw new ApplicationError('REGISTRATION_CONTRACT_NOT_READY');
    // Error translation happens outside the transaction: exclusion failure aborts it.
    await tx.query(`INSERT INTO operation.schedule_commitment(id,user_id,instance_id,kind,starts_at,ends_at)
      VALUES ($1,$2,$3,'PLAYER_TOURNAMENT',$4,$5)`,[input.id,input.user_id,input.instance_id,new Date(input.from),new Date(input.until)]);
    return input.id;
  }
  async releaseWithin(tx:Transaction,input:{id:string;user_id:string;instance_id:string}):Promise<boolean>{
    const result=await tx.query(`UPDATE operation.schedule_commitment SET state='RELEASED'
      WHERE id=$1 AND user_id=$2 AND instance_id=$3 AND kind='PLAYER_TOURNAMENT' AND state='ACTIVE' RETURNING id`,[input.id,input.user_id,input.instance_id]);
    return result.rowCount===1;
  }
}
