import {Inject,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {RegistrationGameAccount,RegistrationGameAccountPort} from '../application/registration-game-account-port.js';
import {LocalGameModeScope} from './local-game-mode-scope.js';

@Injectable()
export class OwnedRegistrationGameAccount implements RegistrationGameAccountPort {
  constructor(@Inject(LocalGameModeScope) private readonly modes:LocalGameModeScope){}
  async assertSnapshotWithin(tx:Transaction,actor:string,snapshot:RegistrationGameAccount,scope:{game_id:string;game_mode_id:string;game_mode_rule_version:string;server:string;identifier_policy_version:string}){
    await this.modes.assertWithin(tx,scope.game_id,scope.game_mode_id,scope.game_mode_rule_version);
    const current=(await tx.query<{policy_version:string}>(`SELECT policy_version FROM game.server_identifier_policy WHERE game_id=$1 AND server=$2 AND effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1`,[scope.game_id,scope.server])).rows[0];
    const account=(await tx.query<{game_id:string;server:string;uid:string;identifier_policy_version:string}>('SELECT game_id,server,uid,identifier_policy_version FROM game.game_account WHERE id=$1 AND user_id=$2 FOR SHARE',[snapshot.id,actor])).rows[0];
    if(!current||current.policy_version!==scope.identifier_policy_version||!account||snapshot.user_id!==actor||snapshot.game_id!==scope.game_id||snapshot.server!==scope.server||account.game_id!==snapshot.game_id||account.server!==snapshot.server||account.uid!==snapshot.uid||account.identifier_policy_version!==snapshot.identifier_policy_version||account.identifier_policy_version!==current.policy_version)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
    // IGN/revision are deliberately not compared: the immutable registration retains the captured identity.
  }
  async ownedWithin(tx:Transaction,actor:string,selection:{id:string;revision:number},
    scope:{game_id:string;game_mode_id:string;game_mode_rule_version:string;server:string;identifier_policy_version:string}):Promise<RegistrationGameAccount>{
    // Identity -> instance/queue -> Game catalog -> account. No nested transaction.
    await this.modes.assertWithin(tx,scope.game_id,scope.game_mode_id,scope.game_mode_rule_version);
    const policy=(await tx.query<{policy_version:string}>(`SELECT policy_version FROM game.server_identifier_policy
      WHERE game_id=$1 AND server=$2 AND effective_from<=clock_timestamp()
      ORDER BY effective_from DESC LIMIT 1`,[scope.game_id,scope.server])).rows[0];
    if(!policy||policy.policy_version!==scope.identifier_policy_version)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
    const row=(await tx.query<Omit<RegistrationGameAccount,'verification_level'|'verification_evidence'>>(`SELECT id,user_id,game_id,server,uid,ign,revision,identifier_policy_version
      FROM game.game_account WHERE id=$1 AND user_id=$2 FOR SHARE`,[selection.id,actor])).rows[0];
    // Same error for missing/foreign accounts; do not disclose another owner's identity.
    if(!row)throw new ApplicationError('GAME_ACCOUNT_NOT_FOUND');
    if(row.game_id!==scope.game_id||row.server!==scope.server)throw new ApplicationError('GAME_ACCOUNT_REQUIRED');
    if(row.revision!==selection.revision)throw new ApplicationError('GAME_ACCOUNT_REVISION_CONFLICT');
    if(row.identifier_policy_version!==policy.policy_version)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
    // No configured game verification provider: sandbox admission never upgrades this fact.
    return {...row,verification_level:'UNVERIFIED',verification_evidence:null};
  }
}
