import {Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

export interface RegistrationMember {id:string;user_id:string;queue_id:string;role:string;joined_at:Date}
export interface RegistrationTeam {id:string;queue_id:string;status:string;name:string;access_type:string;password_hash:string|null;captain_user_id:string;member_count:number;max_members:number;revision:number}

@Injectable()
export class RegistrationTeamPort {
  async queueTeamsWithin(tx:Transaction,queue:string){return (await tx.query<{id:string}>("SELECT id FROM team.tournament_team WHERE queue_id=$1 AND status IN ('FORMING','READY','ACTION_REQUIRED','LOCKED') ORDER BY id LIMIT 129",[queue])).rows.map(r=>r.id);}
  async lockRosterWithin(tx:Transaction,id:string){await tx.query("UPDATE team.tournament_team SET status='LOCKED',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1",[id]);}
  async cancelWithin(tx:Transaction,id:string){
    await tx.query("UPDATE team.tournament_team_member SET state='LEFT' WHERE team_id=$1 AND state='ACTIVE'",[id]);
    await tx.query("UPDATE team.tournament_team SET status='CANCELLED',member_count=0,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1",[id]);
  }
  async hasHistoryWithin(tx:Transaction,queue:string){return !!(await tx.query('SELECT 1 FROM team.tournament_team_member WHERE queue_id=$1 LIMIT 1',[queue])).rowCount;}
  async discoverWithin(tx:Transaction,id:string){
    const team=(await tx.query<{queue_id:string}>('SELECT queue_id FROM team.tournament_team WHERE id=$1',[id])).rows[0];
    if(!team)throw new ApplicationError('TEAM_NOT_FOUND');return {queue_id:team.queue_id,members:await this.membersWithin(tx,id)};
  }
  async membersWithin(tx:Transaction,id:string){return (await tx.query<RegistrationMember>("SELECT id,user_id,queue_id,role,joined_at FROM team.tournament_team_member WHERE team_id=$1 AND state='ACTIVE' ORDER BY user_id LIMIT 11",[id])).rows;}
  async lockWithin(tx:Transaction,id:string){const t=(await tx.query<RegistrationTeam>('SELECT * FROM team.tournament_team WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!t)throw new ApplicationError('TEAM_NOT_FOUND');return t;}
  async activeMembershipsWithin(tx:Transaction,user:string){return (await tx.query<{id:string;queue_id:string}>("SELECT id,queue_id FROM team.tournament_team_member WHERE user_id=$1 AND state='ACTIVE' LIMIT 101",[user])).rows;}
  async assertNotMemberWithin(tx:Transaction,user:string,queue:string){if((await tx.query("SELECT 1 FROM team.tournament_team_member WHERE user_id=$1 AND queue_id=$2 AND state='ACTIVE'",[user,queue])).rowCount)throw new ApplicationError('ALREADY_IN_TEAM');}
  async createWithin(tx:Transaction,input:{queue:string;actor:string;name:string;access:string;passwordHash:string|null;rosterSize:number}){
    const id=randomUUID(),member=randomUUID(),ready=input.rosterSize===1;
    await tx.query(`INSERT INTO team.tournament_team(id,queue_id,name,access_type,password_hash,captain_user_id,status,member_count,max_members)
      VALUES ($1,$2,$3,$4,$5,$6,$7,1,$8)`,[id,input.queue,input.name,input.access,input.passwordHash,input.actor,ready?'READY':'FORMING',input.rosterSize]);
    await tx.query("INSERT INTO team.tournament_team_member(id,team_id,queue_id,user_id,role) VALUES ($1,$2,$3,$4,'CAPTAIN')",[member,id,input.queue,input.actor]);
    return {team:await this.lockWithin(tx,id),member};
  }
  async joinWithin(tx:Transaction,team:RegistrationTeam,actor:string){
    if(team.status!=='FORMING'||team.member_count>=team.max_members)throw new ApplicationError('TEAM_FULL');
    const member=randomUUID();await tx.query("INSERT INTO team.tournament_team_member(id,team_id,queue_id,user_id,role) VALUES ($1,$2,$3,$4,'MEMBER')",[member,team.id,team.queue_id,actor]);
    await tx.query("UPDATE team.tournament_team SET member_count=member_count+1,status=CASE WHEN member_count+1=max_members THEN 'READY' ELSE 'FORMING' END,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1",[team.id]);
    return {team:await this.lockWithin(tx,team.id),member};
  }
  async reserveIdentityWithin(tx:Transaction,input:{snapshot:string;user:string;queue:string;game:string;server:string;uid:string}){
    await tx.query('INSERT INTO team.registration_reservation(snapshot_id,user_id,queue_id,game_id,server,uid) VALUES ($1,$2,$3,$4,$5,$6)',[input.snapshot,input.user,input.queue,input.game,input.server,input.uid]);
  }
  async hasReservationWithin(tx:Transaction,snapshot:string){return !!(await tx.query("SELECT 1 FROM team.registration_reservation WHERE snapshot_id=$1 AND state='ACTIVE'",[snapshot])).rowCount;}
  async releaseIdentityWithin(tx:Transaction,snapshot:string){if(!(await tx.query("UPDATE team.registration_reservation SET state='RELEASED' WHERE snapshot_id=$1 AND state='ACTIVE' RETURNING snapshot_id",[snapshot])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');}
  async withdrawWithin(tx:Transaction,team:RegistrationTeam,member:RegistrationMember){
    await tx.query("UPDATE team.tournament_team_member SET state='LEFT' WHERE id=$1 AND state='ACTIVE'",[member.id]);
    const rest=await this.membersWithin(tx,team.id),captain=rest.slice().sort((a,b)=>a.joined_at.getTime()-b.joined_at.getTime()||a.id.localeCompare(b.id))[0];
    if(captain&&team.captain_user_id===member.user_id)await tx.query("UPDATE team.tournament_team_member SET role='CAPTAIN' WHERE id=$1",[captain.id]);
    await tx.query(`UPDATE team.tournament_team SET member_count=$2,status=$3,captain_user_id=$4,revision=revision+1,updated_at=clock_timestamp() WHERE id=$1`,[team.id,rest.length,rest.length?'FORMING':'CANCELLED',team.captain_user_id===member.user_id&&captain?captain.user_id:team.captain_user_id]);
    return this.lockWithin(tx,team.id);
  }
}
