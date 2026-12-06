import {Inject,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {AbsenceCaseScopePort} from '../../tournament/application/absence-case-scope-port.js';
import {SandboxCommissionPort} from '../../operation/application/sandbox-commission-port.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
/** Moderation owns the reviewed case; Wallet cannot substitute a caller decision. */
@Injectable()
export class PostCompensationSourcePort {
 constructor(@Inject(AbsenceCaseScopePort) private readonly scopes:AbsenceCaseScopePort,@Inject(SandboxCommissionPort) private readonly operations:SandboxCommissionPort){}
 async within(tx:Transaction,id:string){
  const c=(await tx.query<{instance_id:string;review_id:string;source_hash:string}>(`SELECT c.instance_id,c.review_id,c.source_hash FROM moderation.exception_case c JOIN moderation.exception_case_resolution r ON r.case_id=c.id WHERE c.id=$1 AND c.kind IN('APPEAL','REOPEN') AND c.closed_at IS NOT NULL AND r.effect='REOPEN_REQUIRED' AND r.receipt->>'action'='WAIVE_ADDITIONAL_OBLIGATION'`,[id])).rows[0];
  if(!c)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  const scope=await this.scopes.reviewWithin(tx,c.review_id),operators=await this.operations.identitiesWithin(tx,c.instance_id);
  if(scope.instance_id!==c.instance_id||scope.source_hash!==c.source_hash||operators.length>128)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');
  return {instance_id:c.instance_id,users:[...new Set([...scope.participants,...scope.original_reviewers,...operators])].sort()};
 }
}
