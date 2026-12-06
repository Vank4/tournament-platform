import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class OperatorParticipationPort {
 async inQueueWithin(tx:Transaction,queueId:string,userId:string){return !!(await tx.query("SELECT 1 FROM team.tournament_team_member WHERE queue_id=$1 AND user_id=$2 AND state='ACTIVE'",[queueId,userId])).rowCount;}
}
