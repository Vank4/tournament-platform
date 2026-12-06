import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {NoShowOutcomeSource} from '../../tournament/application/no-show-outcome-source.js';
import {PostgresWalkoverFinalityPort} from '../../tournament/application/postgres-walkover-finality-port.js';
import {WalkoverTerminalPort} from '../../tournament/application/walkover-terminal-port.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {RegistrationRestrictionPort} from '../../moderation/application/registration-restriction-port.js';
import {ExceptionReviewPort} from '../../moderation/application/exception-review-port.js';
import {UnplayedOutcomePort} from '../../engagement/application/unplayed-outcome-port.js';
import {ExecuteExceptionSettlement} from '../application/execute-exception-settlement.js';
import {ApplyObligationCompensation} from '../application/apply-obligation-compensation.js';
import {NoShowWalletStore} from './no-show-wallet-store.js';
import {PostgresExceptionExecutionUnit} from './postgres-exception-execution-unit.js';
import {PostgresCompensationUnit} from './postgres-compensation-unit.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
/** Internal authenticated commands. No transport, fake authority adapter or environment bypass. */
@Injectable()
export class SandboxExceptionService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(NoShowOutcomeSource) private readonly source:NoShowOutcomeSource,@Inject(PostgresWalkoverFinalityPort) private readonly finality:PostgresWalkoverFinalityPort,@Inject(SandboxCommissionPort) private readonly operations:SandboxCommissionPort,@Inject(RegistrationRestrictionPort) private readonly restrictions:RegistrationRestrictionPort,@Inject(NoShowWalletStore) private readonly funds:NoShowWalletStore,@Inject(WalkoverTerminalPort) private readonly terminal:WalkoverTerminalPort,@Inject(UnplayedOutcomePort) private readonly stats:UnplayedOutcomePort,@Inject(ExceptionReviewPort) private readonly reviews:ExceptionReviewPort){}
 private async discover(tx:Parameters<NoShowOutcomeSource['discoverWithin']>[0],instance:string){const players=await this.source.discoverWithin(tx,instance),operators=await this.operations.identitiesWithin(tx,instance);if(operators.length>128)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');return [...new Set([...players,...operators])].sort();}
 private map(error:unknown):never{if((error as {code?:string}).code==='P0028')throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');throw error;}
 settle(authorization:string|undefined,id:string,keyHeader:string|undefined,correlation:string){
  const instance=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader);
  return new ExecuteExceptionSettlement({run:async work=>{
   const users=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{await this.auth.requireStaffWithin(tx,actor,sid,'TOURNAMENT_OPERATIONS');await this.auth.limit('exception-settle',actor);return this.discover(tx,instance);});
   return this.auth.withSessionActors(authorization,users,async(tx,actor,store,session)=>{
    if((await this.discover(tx,instance)).join()!==users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    return work(new PostgresExceptionExecutionUnit({tx,actor,store,session,instance,key,correlation,users},{auth:this.auth,finality:this.finality,operations:this.operations,restrictions:this.restrictions,funds:this.funds,terminal:this.terminal,stats:this.stats}));
   });
  }}).execute(instance,key).catch(error=>this.map(error));
 }
 compensate(authorization:string|undefined,id:string,keyHeader:string|undefined,correlation:string){
  const obligation=uuid(id).toLowerCase(),key=idempotencyKey(keyHeader);
  return new ApplyObligationCompensation({run:async work=>{
   const scope=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{
    for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);await this.auth.limit('exception-compensate',actor);
    const row=(await tx.query<{instance_id:string}>('SELECT instance_id FROM wallet.penalty_obligation WHERE id=$1',[obligation])).rows[0];if(!row)throw new NotFoundException();return {instance:row.instance_id,users:await this.discover(tx,row.instance_id)};
   });
   return this.auth.withSessionActors(authorization,scope.users,async(tx,actor,store,session)=>{
    if((await this.discover(tx,scope.instance)).join()!==scope.users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    return work(new PostgresCompensationUnit({tx,actor,store,session,instance:scope.instance,key,correlation,users:scope.users,obligation},this.auth,this.reviews,this.funds));
   });
  }}).execute(obligation,key).catch(error=>this.map(error));
 }
}
