import {Injectable,ServiceUnavailableException} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class TeamRosterQueryPort {
 async queueWithin(tx:Transaction,queue:string){
  const teams=(await tx.query<{id:string;queue_id:string;name:string;access_type:string;captain_user_id:string;status:string;member_count:number;max_members:number;created_at:Date}>(`SELECT id,queue_id,name,access_type,captain_user_id,status,member_count,max_members,created_at FROM team.tournament_team WHERE queue_id=$1 AND status<>'CANCELLED' ORDER BY created_at,id LIMIT 501`,[queue])).rows;
  if(teams.length>500)throw new ServiceUnavailableException('Queue roster pagination required');
  if(!teams.length)return [];
  const members=(await tx.query<{id:string;team_id:string;user_id:string;role:string;state:string;joined_at:Date}>("SELECT id,team_id,user_id,role,state,joined_at FROM team.tournament_team_member WHERE team_id=ANY($1::uuid[]) AND state='ACTIVE' ORDER BY joined_at,id LIMIT 5001",[teams.map(t=>t.id)])).rows;
  if(members.length>5000)throw new ServiceUnavailableException('Queue roster pagination required');
  return teams.map(t=>({...t,members:members.filter(m=>m.team_id===t.id).map(({team_id,...m})=>m)}));
 }
}
