import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {registrationTermsHash} from '../../tournament/application/registration-terms-hash.js';
import type {finalWalkoverEffects} from '../../tournament/application/final-walkover-port.js';
@Injectable()
export class UnplayedOutcomePort {
 async recordWithin(tx:Transaction,effects:ReturnType<typeof finalWalkoverEffects>){
  await tx.query('INSERT INTO engagement.unplayed_outcome_effect(instance_id,outcome_id,source_hash,effects) VALUES($1,$2,$3,$4) ON CONFLICT(instance_id) DO NOTHING',[effects.instance_id,effects.outcome_id,effects.source_hash,effects]);await this.assertWithin(tx,effects);
 }
 async assertWithin(tx:Transaction,effects:ReturnType<typeof finalWalkoverEffects>){
  const row=(await tx.query<{effects:unknown}>('SELECT effects FROM engagement.unplayed_outcome_effect WHERE instance_id=$1',[effects.instance_id])).rows[0];
  if(!row||registrationTermsHash(row.effects)!==registrationTermsHash(effects))throw new ApplicationError('NO_SHOW_FINANCE_MISMATCH');
 }
}
