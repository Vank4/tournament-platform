import {Inject,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
import {FinalResultSourcePort,type FinalResultSource} from './final-result-source-port.js';
import {CanonicalResultStatisticsPort} from '../../engagement/application/canonical-result-statistics-port.js';
import {RegistrationLifecycle} from '../infrastructure/registration-lifecycle.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
@Injectable()
export class PaidResultApplyPort {
 constructor(@Inject(FinalResultSourcePort) private readonly results:FinalResultSourcePort,@Inject(CanonicalResultStatisticsPort) private readonly stats:CanonicalResultStatisticsPort,@Inject(RegistrationLifecycle) private readonly lifecycle:RegistrationLifecycle){}
 async applyWithin(tx:Transaction,store:FoundationStore,proposal:string,actor:string,sid:string,correlation:string){
  const p=(await tx.query<{match_id:string;expected_source_hash:string}>('SELECT match_id,expected_source_hash FROM tournament.result_correction_proposal WHERE id=$1',[proposal])).rows[0];if(!p)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const original=await this.results.readWithin(tx,p.match_id);if(original.kind!=='PLAYED'||original.next_match_id)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  const prior=(await tx.query<{source_hash:string}>('SELECT source_hash FROM tournament.effective_registration_finalization WHERE instance_id=$1',[original.instance_id])).rows[0];if(!prior)throw new ApplicationError('LIFECYCLE_TRANSITION_INVALID');
  const c=(await tx.query<{source:FinalResultSource;source_hash:string;revision:string}>("INSERT INTO tournament.result_correction(id,match_id,revision,checker_id,session_id,source,source_hash,prior_source_hash) VALUES($1,$2,1,$3,$4,'{}',repeat('0',64),$5) RETURNING source,source_hash,revision::text",[proposal,p.match_id,actor,sid,p.expected_source_hash])).rows[0]!;
  await this.stats.correctionWithin(tx,c.source,c.source_hash,p.expected_source_hash);
  const terms=(await tx.query<{document:{pricing:{required_entries:number}}}>('SELECT document FROM tournament.registration_terms WHERE id=$1',[original.terms_id])).rows[0]!;
  const resultHash=await this.lifecycle.resultFinalityWithin(tx,original.instance_id,terms.document.pricing.required_entries,'SINGLE_ELIMINATION');
  await tx.query('INSERT INTO tournament.registration_result_revision(instance_id,correction_id,prior_result_hash,result_hash) VALUES($1,$2,$3,$4)',[original.instance_id,proposal,prior.source_hash,resultHash]);
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'HEAD_RESULT_CORRECTED',eventVersion:1,aggregateType:'MATCH_RESULT_CORRECTION',aggregateId:p.match_id,aggregateVersion:c.revision,correlationId:correlation,occurredAt:new Date().toISOString(),payload:{match_id:p.match_id,correction_id:proposal,revision:c.revision}});
  return {resultHash,correctionHash:c.source_hash};
 }
}
