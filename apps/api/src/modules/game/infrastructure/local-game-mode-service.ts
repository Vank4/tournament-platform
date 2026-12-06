import {BadRequestException,ConflictException,Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,fields,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalOperatorReviewerAccess} from '../../identity/infrastructure/local-operator-reviewer-access.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export function modeFields(body:unknown){
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const {team_size,...text}=body as Record<string,unknown>;
  if(!Number.isInteger(team_size)||Number(team_size)<1||Number(team_size)>10)throw new BadRequestException();
  const v=fields(text,{code:[1,64],name:[1,128],rule_version:[1,128],reason:[1,500],participant_type:[4,4]});
  if(!/^[A-Z0-9_]+$/.test(v.code!)||!['SOLO','TEAM'].includes(v.participant_type!)||(v.participant_type==='SOLO'&&team_size!==1)||Object.values(v).some(t=>!t?.trim()||t!==t.trim()||/[\p{Cc}\p{Cs}]/u.test(t)))throw new BadRequestException();
  return {code:v.code!,name:v.name!,rule_version:v.rule_version!,reason:v.reason!,participant_type:v.participant_type!,team_size:Number(team_size)};
}
@Injectable()
export class LocalGameModeService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalOperatorReviewerAccess) private readonly reviewers:LocalOperatorReviewerAccess){}
  list(authorization:string|undefined,gameId:string){return this.auth.withSessionActor(authorization,async tx=>{
    if(!(await tx.query('SELECT game.lock_enabled_game($1) AS enabled',[gameId])).rows[0]?.enabled)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
    return (await tx.query('SELECT m.id,m.game_id,m.code,m.name,m.team_size,m.participant_type,r.rule_version FROM game.game_mode m JOIN game.operator_mode_rule r ON r.mode_id=m.id AND r.game_id=m.game_id WHERE m.game_id=$1 AND r.enabled ORDER BY m.code,m.id LIMIT 100',[gameId])).rows;
  });}
  create(authorization:string|undefined,gameId:string,v:ReturnType<typeof modeFields>,key:string,correlation:string){return this.reviewers.withReviewer(authorization,async(tx,actor,store,sid)=>{
    await this.reviewers.assertCapability(tx,actor,sid,'POLICY_MANAGEMENT');
    // Serialize creators before taking catalog SHARE, avoiding two SHARE-to-UPDATE upgrades.
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('local-mode-create:' || $1::text,0))",[gameId]);
    if(!(await tx.query('SELECT game.lock_enabled_game($1) AS enabled',[gameId])).rows[0]?.enabled)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
    return store.executeOnceWithin(tx,{actorId:actor,command:`LOCAL_CREATE_GAME_MODE:${gameId}`,key,requestHash:hashToken(JSON.stringify(v))},async()=>{
      if((await tx.query('SELECT 1 FROM game.game_mode WHERE game_id=$1 AND code=$2',[gameId,v.code])).rowCount)throw new ConflictException('Mode exists');
      const row=(await tx.query('INSERT INTO game.game_mode(id,game_id,code,name,team_size,participant_type) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,game_id,code,name,team_size,participant_type',[randomUUID(),gameId,v.code,v.name,v.team_size,v.participant_type])).rows[0];
      await tx.query('INSERT INTO game.operator_mode_rule(mode_id,game_id,rule_version) VALUES ($1,$2,$3)',[row.id,gameId,v.rule_version]);row.rule_version=v.rule_version;
      await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_GAME_MODE_CREATED',resourceType:'GAME_MODE',resourceId:row.id,correlationId:correlation,metadata:{reason_hash:hashToken(v.reason!)}});return {status:200,body:row};
    });
  });}
}
