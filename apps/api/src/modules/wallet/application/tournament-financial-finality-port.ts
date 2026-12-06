import {Inject,Injectable} from '@nestjs/common';
import {SandboxSettlementStore} from '../infrastructure/sandbox-settlement-store.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

/** Wallet-owned journal proof only; legacy SETTLED flags are never evidence. */
@Injectable()
export class TournamentFinancialFinalityPort {
  constructor(@Inject(SandboxSettlementStore) private readonly funds:SandboxSettlementStore){}
  async assertWithin(tx:Transaction,instance:string,queue:string,expectedGross:string,expected?:{termsId:string;termsHash:string;resultHash:string}){
    if(expectedGross!=='0'){
      if(!expected||!await this.funds.loadWithin(tx,instance))throw new ApplicationError('FINANCIAL_FINALITY_REQUIRED');
      await this.funds.assertFinalWithin(tx,instance,queue,expectedGross,expected);return;
    }
    if((await tx.query('SELECT 1 FROM wallet.tournament_fund WHERE tournament_instance_id=$1',[instance])).rowCount||
      (await tx.query('SELECT 1 FROM wallet.sandbox_capture WHERE instance_id=$1',[instance])).rowCount||
      (await tx.query('SELECT 1 FROM wallet.participation_hold WHERE queue_id=$1',[queue])).rowCount)throw new ApplicationError('FINANCIAL_FINALITY_REQUIRED');
  }
}
