import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class OperatorLobbyPort {
 async hasAssignmentWithin(tx:Transaction,userId:string,instanceId:string){return !!(await tx.query('SELECT 1 FROM operation.operator_assignment WHERE tournament_instance_id=$1 AND operator_user_id=$2',[instanceId,userId])).rowCount;}
 async allowedLockedWithin(tx:Transaction,userId:string,instanceId:string){return !!(await tx.query(`SELECT a.id FROM operation.operator_assignment a JOIN operation.operator_profile p ON p.user_id=a.operator_user_id WHERE a.operator_user_id=$1 AND a.tournament_instance_id=$2 AND a.state='ACTIVE' AND p.status='ACTIVE' FOR SHARE OF a,p`,[userId,instanceId])).rowCount;}
 async allowedWithin(tx:Transaction,userId:string,instanceId:string){return !!(await tx.query(`SELECT 1 FROM operation.operator_assignment a JOIN operation.operator_profile p ON p.user_id=a.operator_user_id WHERE a.operator_user_id=$1 AND a.tournament_instance_id=$2 AND a.state='ACTIVE' AND p.status='ACTIVE'`,[userId,instanceId])).rowCount;}
}
