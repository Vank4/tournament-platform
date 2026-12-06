import {Inject,Injectable,ForbiddenException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {PaidResultCorrectionPort} from '../../tournament/application/paid-result-correction-port.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {SandboxSettlementStore,financialHash} from './sandbox-settlement-store.js';
import {uuid} from '../../../shared/security/staff-mutation.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {equalPrizeShares,prizeForTiedRange} from '../domain/sandbox-settlement.js';
import {resultCorrectionImpact} from '../domain/result-correction-impact.js';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
export type PaidCorrectionAssessment=ReturnType<typeof resultCorrectionImpact>&{proposal_id:string;match_id:string;instance_id:string;source_hash:string;terms_hash:string;result_set_hash:string;original_proof_hash:string|null;payment_stage:string};
@Injectable()
export class PaidResultAssessmentService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService,@Inject(PaidResultCorrectionPort) private readonly results:PaidResultCorrectionPort,@Inject(SandboxCommissionPort) private readonly operators:SandboxCommissionPort,@Inject(SandboxSettlementStore) private readonly funds:SandboxSettlementStore){}
 async read(authorization:string|undefined,id:string){return this.withAssessment(authorization,id,async(_tx,_actor,_store,_sid,data)=>data);}
 async withAssessment<T>(authorization:string|undefined,id:string,work:(tx:Transaction,actor:string,store:FoundationStore,sid:string,data:PaidCorrectionAssessment)=>Promise<T>):Promise<T>{
  id=uuid(id).toLowerCase();
  for(let attempt=0;;attempt++)try{
   const found=await this.auth.withStaffActor(authorization,'FINANCE',async(tx,actor,_store,sid)=>{for(const cap of ['MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);await this.auth.limit('paid-result-assessment',actor);const f=await this.results.discoverWithin(tx,id);return {...f,operators:await this.operators.identitiesWithin(tx,f.instance_id)};});
   return await this.auth.withSessionActors(authorization,[...found.users,...found.operators],async(tx,actor,store,sid)=>{
    for(const cap of ['FINANCE','MODERATION','TOURNAMENT_OPERATIONS'])await this.auth.requireStaffWithin(tx,actor,sid,cap);
    if(found.users.includes(actor)||found.operators.includes(actor))throw new ForbiddenException();
    const facts=await this.results.within(tx,id,actor,sid);
    if(facts.users.join()!==found.users.join()||(await this.operators.identitiesWithin(tx,found.instance_id)).join()!==found.operators.join())throw new ApplicationError('SANDBOX_SETTLEMENT_SOURCE_REQUIRED');
    const checked=await this.funds.checkWithin(tx,found.instance_id);
    if(financialHash(checked.capture.source.tournament)!==financialHash(facts.source))throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');
    const shares=(r:typeof facts.original)=>r.flatMap(rank=>{const e=facts.source.entries.find(e=>e.id===rank.entry_id);if(!e)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');return equalPrizeShares(prizeForTiedRange(facts.source.settlement.prize_positions,rank.from,rank.to),e.members.map(m=>m.user_id));});
    const original=shares(facts.original),proposed=shares(facts.proposed);
    if(checked.settled){const final=(await tx.query<{result_hash:string}>('SELECT result_hash FROM wallet.sandbox_financial_finality WHERE instance_id=$1',[found.instance_id])).rows[0];if(final?.result_hash!==facts.result_hash)throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');const paid=(await tx.query<{user_id:string;amount_v:string}>("SELECT user_id,amount_v::text FROM wallet.sandbox_entitlement WHERE instance_id=$1 AND kind='PRIZE' ORDER BY user_id",[found.instance_id])).rows;const order=(rows:typeof paid)=>[...rows].sort((a,b)=>a.user_id.localeCompare(b.user_id));if(financialHash(order(paid))!==financialHash(order(original)))throw new ApplicationError('SANDBOX_RECONCILIATION_REQUIRED');}
    const impact=resultCorrectionImpact(original,proposed,facts.source.pricing.prize_v,checked.settled);
    const assessment={proposal_id:id,match_id:found.match_id,instance_id:found.instance_id,source_hash:facts.source_hash,terms_hash:facts.source.terms_hash,result_set_hash:facts.result_hash,original_proof_hash:checked.settled?checked.proofHash:null,payment_stage:checked.settled?'SETTLED':checked.allocated?'ALLOCATED':'CAPTURED',...impact};
    return work(tx,actor,store,sid,assessment);
   });
  }catch(error){if(attempt<2&&['40P01','40001'].includes((error as {code?:string}).code??''))continue;throw error;}
 }
}
