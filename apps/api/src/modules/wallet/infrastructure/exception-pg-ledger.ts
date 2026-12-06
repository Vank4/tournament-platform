import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {JournalFact} from '../domain/exception-journals.js';
import type {LedgerLine} from '../domain/sandbox-journal.js';
export const exceptionMismatch=()=>new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
export class ExceptionPgLedger {
 async wallets(tx:Transaction,users:string[]){
  const ids=[...new Set(users)],rows=(await tx.query<{id:string;user_id:string}>("SELECT id,user_id FROM wallet.wallet_account WHERE user_id=ANY($1::uuid[]) AND account_type='USER' AND currency='FAKE_V' ORDER BY id",[ids])).rows;
  if(rows.length!==ids.length)throw new ApplicationError('WALLET_NOT_INITIALIZED');return Object.fromEntries(rows.map(r=>[r.user_id,r.id]));
 }
 async lock(tx:Transaction,ids:string[]){for(const id of [...new Set(ids)].sort())if((await tx.query('SELECT id FROM wallet.wallet_account WHERE id=$1 FOR UPDATE',[id])).rowCount!==1)throw exceptionMismatch();}
 async balances(tx:Transaction,ids:string[]){
  const rows=(await tx.query<{account_id:string;amount:string}>(`SELECT account_id,COALESCE(sum(CASE WHEN direction='CREDIT' THEN amount_v::numeric ELSE -amount_v::numeric END),0)::text amount FROM wallet.ledger_entry WHERE account_id=ANY($1::uuid[]) AND bucket='AVAILABLE' GROUP BY account_id`,[ids])).rows;
  return Object.fromEntries(ids.map(id=>[id,rows.find(r=>r.account_id===id)?.amount??'0']));
 }
 async journal(tx:Transaction,reference:string):Promise<JournalFact>{
  const h=(await tx.query<{id:string;purpose:JournalFact['purpose'];request_hash:string}>('SELECT id,purpose,request_hash FROM wallet.ledger_transaction WHERE business_reference=$1',[reference])).rows[0];if(!h)throw exceptionMismatch();
  const rows=(await tx.query<{accountId:string;bucket:LedgerLine['bucket'];direction:LedgerLine['direction'];amountV:string;line_no:number}>('SELECT account_id AS "accountId",bucket,direction,amount_v::text AS "amountV",line_no FROM wallet.ledger_entry WHERE transaction_id=$1 ORDER BY line_no',[h.id])).rows;
  const lines=rows.map(({line_no,...l})=>l);if(rows.some((r,i)=>r.line_no!==i+1)||h.request_hash!==hashToken(JSON.stringify({purpose:h.purpose,lines})))throw exceptionMismatch();return {id:h.id,reference,purpose:h.purpose,lines};
 }
}
