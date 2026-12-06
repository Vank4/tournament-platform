import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
@Injectable()
export class ExceptionObligationReviewPort {
 async obligationWithin(tx:Transaction,review:string,user:string,instance:string){const row=(await tx.query<{id:string}>('SELECT id FROM wallet.penalty_obligation WHERE source_ref=$1 AND user_id=$2 AND instance_id=$3',[review,user,instance])).rows[0];if(!row)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');return row.id;}
 async executedWithin(tx:Transaction,instance:string){return !!(await tx.query('SELECT 1 FROM wallet.exception_execution_receipt WHERE instance_id=$1',[instance])).rowCount;}
 async referenceWithin(tx:Transaction,id:string){const row=(await tx.query<{source_ref:string}>('SELECT source_ref FROM wallet.penalty_obligation WHERE id=$1',[id])).rows[0];if(!row)throw new ApplicationError('EXCEPTION_APPEAL_REQUIRED');return row.source_ref;}
}
