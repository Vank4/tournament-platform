import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {FinalResultSourcePort} from './final-result-source-port.js';
import {CanonicalResultStatisticsPort} from '../../engagement/application/canonical-result-statistics-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
@Injectable()
export class FinalResultEffectsService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(FinalResultSourcePort) private readonly source:FinalResultSourcePort,@Inject(CanonicalResultStatisticsPort) private readonly stats:CanonicalResultStatisticsPort){}
 async consume(id:string){const match=uuid(id).toLowerCase();for(let attempt=0;;attempt++)try{
  const found=await this.auth.withSystemTransaction(tx=>this.source.discoverWithin(tx,match));return await this.auth.withSystemTransaction(async(tx,store)=>{
   await this.auth.lockIdentitiesWithin(tx,found.users);const s=await this.source.readWithin(tx,match),current=await this.source.discoverWithin(tx,match);if(current.instance_id!==found.instance_id||current.users.join()!==found.users.join())throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
   const old=(await tx.query('SELECT 1 FROM tournament.final_result_effect WHERE match_id=$1',[match])).rowCount,hash=await this.source.recordWithin(tx,s),advanced=await this.source.advanceWithin(tx,s);await this.stats.recordWithin(tx,s,hash);
   if(!old)await store.appendAudit(tx,{id:randomUUID(),actorId:null,action:'CANONICAL_FINAL_RESULT_APPLIED',resourceType:'MATCH_RESULT',resourceId:match,correlationId:randomUUID(),metadata:{source_hash:hash,kind:s.kind}});
   return {match_id:match,kind:s.kind,source_hash:hash,bracket_advanced:advanced};
  });
 }catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code?:string}).code??''))continue;if((error as {code?:string}).code==='P0033')throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');throw error;}}
}
