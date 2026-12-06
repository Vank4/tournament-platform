import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export type SandboxCommission={assignment_id:string;user_id:string;policy_version:string};
@Injectable()
export class SandboxCommissionPort {
 async completedWithin(tx:Transaction,instance:string,amount:string){
  if(amount==='0')return null;
  const rows=(await tx.query<{id:string;operator_user_id:string;policy_version:string;valid:boolean}>(`SELECT a.id,a.operator_user_id,a.policy_version,(s.instance_id IS NOT NULL AND a.busy_start=s.busy_start AND a.busy_end=s.busy_end AND a.policy_version=s.policy_version) valid FROM operation.operator_assignment a LEFT JOIN operation.assignment_scope s ON s.instance_id=a.tournament_instance_id WHERE a.tournament_instance_id=$1 AND a.state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE','COMPLETED') ORDER BY a.id FOR UPDATE OF a`,[instance])).rows;
  if(rows.length!==1||!rows[0]!.policy_version||!rows[0]!.valid)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');const a=rows[0]!;
  const c={assignment_id:a.id,user_id:a.operator_user_id,policy_version:a.policy_version};await this.assertCompletedWithin(tx,instance,c);return {...c,state:'COMPLETED' as const,completion_ref:a.id};
 }
 async identitiesWithin(tx:Transaction,id:string){return (await tx.query<{user_id:string}>('SELECT operator_user_id AS user_id FROM operation.operator_assignment WHERE tournament_instance_id=$1 ORDER BY id LIMIT 129',[id])).rows.map(r=>r.user_id);}
 async captureWithin(tx:Transaction,instance:string,amount:string):Promise<SandboxCommission|null>{
  if(amount==='0')return null;
  const rows=(await tx.query<{id:string;operator_user_id:string;state:string;policy_version:string|null;valid:boolean}>(`SELECT a.id,a.operator_user_id,a.state,a.policy_version,(s.instance_id IS NOT NULL AND a.busy_start=s.busy_start AND a.busy_end=s.busy_end AND a.policy_version=s.policy_version) AS valid
   FROM operation.operator_assignment a LEFT JOIN operation.assignment_scope s ON s.instance_id=a.tournament_instance_id
   WHERE a.tournament_instance_id=$1 AND a.state IN ('OFFERED','CONFIRMED','LOCKED','CHECKED_IN','ACTIVE','COMPLETED') ORDER BY a.id FOR UPDATE OF a`,[instance])).rows;
  if(rows.length!==1||rows[0]!.state!=='ACTIVE'||!rows[0]!.valid||!rows[0]!.policy_version)throw new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');
  const a=rows[0]!;return {assignment_id:a.id,user_id:a.operator_user_id,policy_version:a.policy_version!};
 }
 async assertCompletedWithin(tx:Transaction,instance:string,source:SandboxCommission){
  const a=(await tx.query<{state:string;completed_at:Date|null}>('SELECT state,completed_at FROM operation.operator_assignment WHERE id=$1 AND tournament_instance_id=$2 AND operator_user_id=$3 AND policy_version=$4 FOR UPDATE',[source.assignment_id,instance,source.user_id,source.policy_version])).rows[0];
  if(a?.state!=='COMPLETED'||!a.completed_at||!(await tx.query("SELECT 1 FROM operation.operator_reliability_event WHERE source_id=$1 AND operator_user_id=$2 AND event_type='ASSIGNMENT_COMPLETED'",[source.assignment_id,source.user_id])).rowCount)throw new ApplicationError('SANDBOX_SETTLEMENT_NOT_READY');
 }
}
