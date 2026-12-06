import {randomUUID} from 'node:crypto';
import {validateLocalAuth,hashToken} from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {SandboxJournal} from '../domain/sandbox-journal.js';
import {PostSandboxJournal} from '../application/post-sandbox-journal.js';

// Internal port only: caller must supply an authorized application transaction.
// No HTTP funding/transfer/hold command is exposed by this foundation slice.
export class SandboxLedgerPort {
  async postWithin(tx:Transaction,store:FoundationStore,actor:string,correlation:string,journal:SandboxJournal):Promise<{id:string}> {
    if(process.env.AUTH_LOCAL_ENABLED!=='true')throw new Error('Sandbox ledger disabled');
    validateLocalAuth(process.env);
    if(['REAL_MONEY_ENTRY_ENABLED','REAL_MONEY_PAYOUT_ENABLED'].some(k=>['true','1'].includes(process.env[k]??'')))throw new ApplicationError('REAL_MONEY_CAPABILITY_DISABLED');
    return new PostSandboxJournal({postOnce:value=>this.persistWithin(tx,value),audit:async(id,purpose,lineCount)=>{
      await store.appendAudit(tx,{id:randomUUID(),actorId:actor,action:'LOCAL_SANDBOX_JOURNAL_POSTED',resourceType:'WALLET',resourceId:id,correlationId:correlation,metadata:{purpose,line_count:lineCount}});
    }}).execute(journal);
  }
  private async persistWithin(tx:Transaction,journal:SandboxJournal):Promise<{id:string;created:boolean}> {
    const accounts=[...new Set(journal.lines.map(l=>l.accountId))].sort();
    for(const id of accounts)if(!(await tx.query('SELECT id FROM wallet.wallet_account WHERE id=$1 FOR UPDATE',[id])).rowCount)throw new Error('Unknown journal account');
    const hash=hashToken(JSON.stringify({purpose:journal.purpose,lines:journal.lines.map(l=>({accountId:l.accountId,bucket:l.bucket,direction:l.direction,amountV:l.amountV}))}));
    const inserted=await tx.query<{id:string}>(`INSERT INTO wallet.ledger_transaction(id,business_reference,request_hash,purpose)
      VALUES ($1,$2,$3,$4) ON CONFLICT(business_reference) DO NOTHING RETURNING id`,[randomUUID(),journal.reference,hash,journal.purpose]);
    if(!inserted.rowCount){const old=(await tx.query<{id:string;request_hash:string}>('SELECT id,request_hash FROM wallet.ledger_transaction WHERE business_reference=$1',[journal.reference])).rows[0]!;
      if(old.request_hash!==hash)throw new ApplicationError('SANDBOX_JOURNAL_CONFLICT');return {id:old.id,created:false};}
    const id=inserted.rows[0]!.id;
    for(const [index,line] of journal.lines.entries())await tx.query(`INSERT INTO wallet.ledger_entry(transaction_id,line_no,account_id,bucket,direction,amount_v) VALUES ($1,$2,$3,$4,$5,$6)`,[id,index+1,line.accountId,line.bucket,line.direction,line.amountV]);
    for(const account of accounts)await tx.query('UPDATE wallet.wallet_account SET version=version+1 WHERE id=$1',[account]);
    return {id,created:true};
  }
}
