import {BadRequestException,Inject,Injectable,NotFoundException} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService,fields,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {LocalRulesService} from '../../identity/infrastructure/local-rules-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {GameAccountCommands} from '../application/game-account-commands.js';
import {GameAccountError,normalizeIgn} from '../domain/game-account.js';
import {PostgresGameAccountRepository} from './game-account-repository.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';

export function accountId(value:string):string {
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value))throw new BadRequestException();
  return value.toLowerCase();
}
export {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
function ign(value:string):string {try{return normalizeIgn(value);}catch{throw new BadRequestException();}}
export function createGameAccountFields(body:unknown) {
  const v=fields(body,{game_id:[36,36],server:[1,64],uid:[1,128],ign:[1,256]});
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(v.server!) || !/^[A-Za-z0-9_-]{1,128}$/.test(v.uid!))throw new BadRequestException();
  return {gameId:accountId(v.game_id!),server:v.server!,uid:v.uid!,ign:ign(v.ign!)};
}
export function updateGameAccountFields(body:unknown) {
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const {expected_revision,...text}=body as Record<string,unknown>;
  if(!Number.isSafeInteger(expected_revision)||Number(expected_revision)<1||Number(expected_revision)>2147483646)throw new BadRequestException();
  const v=fields(text,{ign:[1,256]});
  return {ign:ign(v.ign!),expectedRevision:Number(expected_revision)};
}
@Injectable()
export class LocalGameAccountService {
  constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(LocalRulesService) private readonly rules:LocalRulesService) {}
  catalog(authorization:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx)=>(await tx.query(`SELECT g.id,g.code,g.name,COALESCE(p.servers,'[]'::jsonb) AS servers
      FROM game.game g LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('server',s.server,'identifier_kind',s.identifier_kind,'policy_version',s.policy_version) ORDER BY s.server) AS servers
        FROM (SELECT DISTINCT ON (server) server,identifier_kind,policy_version FROM game.server_identifier_policy
          WHERE game_id=g.id AND effective_from<=clock_timestamp() ORDER BY server,effective_from DESC) s) p ON true
      WHERE g.enabled=true ORDER BY g.code,g.id LIMIT 100`)).rows);
  }
  mine(authorization:string|undefined) {
    return this.auth.withSessionActor(authorization,async(tx,actor)=>(await tx.query(`SELECT id,game_id,server,uid,ign,revision,identifier_policy_version,
      created_at,updated_at,'UNVERIFIED'::text AS verification_state FROM game.game_account WHERE user_id=$1 ORDER BY created_at,id LIMIT 100`,[actor])).rows);
  }
  private commands(tx:Transaction,store:FoundationStore,actor:string,correlation:string) {
    return new GameAccountCommands(new PostgresGameAccountRepository(tx),{audit:async(action,account)=>{
      await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action,resourceType:'GAME_ACCOUNT',resourceId:account.id,correlationId:correlation,
        metadata:{game_id:account.gameId,revision:account.revision}});
    }},{now:()=>new Date()},{newId:randomUUID});
  }
  private async translate<T>(work:()=>Promise<T>):Promise<T> {
    try{return await work();}catch(error){
      if(!(error instanceof GameAccountError))throw error;
      switch(error.kind){
        case 'INVALID_IGN':throw new BadRequestException();
        case 'INVALID_IDENTIFIER':throw new ApplicationError('GAME_IDENTIFIER_INVALID');
        case 'CONFIG_UNAVAILABLE':throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
        case 'UID_CONFLICT':throw new ApplicationError('GAME_UID_CONFLICT');
        case 'REVISION_CONFLICT':throw new ApplicationError('GAME_ACCOUNT_REVISION_CONFLICT');
        case 'NOT_FOUND':throw new NotFoundException();
      }
    }
  }
  create(authorization:string|undefined,input:ReturnType<typeof createGameAccountFields>,key:string,correlation:string) {
    return this.translate(()=>this.rules.withEligibility(authorization,['PLAYER_CODE_OF_CONDUCT'],async(tx,actor,store)=>{
      const result=await store.executeOnceWithin(tx,{actorId:actor,command:'LOCAL_CREATE_GAME_ACCOUNT',key,requestHash:hashToken(JSON.stringify(input))},async()=>{
        const receipt=await this.commands(tx,store,actor,correlation).create(actor,input);
        return {status:201,body:{...receipt}};
      });
      return result;
    }));
  }
  update(authorization:string|undefined,id:string,input:ReturnType<typeof updateGameAccountFields>,key:string,correlation:string) {
    return this.translate(()=>this.rules.withEligibility(authorization,['PLAYER_CODE_OF_CONDUCT'],async(tx,actor,store)=>{
      return store.executeOnceWithin(tx,{actorId:actor,command:`LOCAL_UPDATE_GAME_ACCOUNT:${id}`,key,requestHash:hashToken(JSON.stringify(input))},async()=>{
        const receipt=await this.commands(tx,store,actor,correlation).update(actor,id,input);
        return {status:200,body:{...receipt}};
      });
    }));
  }
}
