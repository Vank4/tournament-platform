import {Inject,Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {LocalGameModeScope} from '../infrastructure/local-game-mode-scope.js';

@Injectable()
export class RegistrationGameScopePort {
  async existsWithin(tx:Transaction,id:string){return !!(await tx.query('SELECT id FROM game.game WHERE id=$1',[id])).rowCount;}
  constructor(@Inject(LocalGameModeScope) private readonly modes:LocalGameModeScope){}
  async assertRosterWithin(tx:Transaction,mode:string,size:number,participant:string){
    const row=(await tx.query<{team_size:number;participant_type:string}>('SELECT team_size,participant_type FROM game.game_mode WHERE id=$1',[mode])).rows[0];
    if(!row||row.team_size!==size||row.participant_type!==participant||(participant==='SOLO'&&size!==1))throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
  }
  async currentWithin(tx:Transaction,modeId:string,ruleVersion:string,server:string){
    const gameId=await this.modes.resolveWithin(tx,modeId,ruleVersion);
    const row=(await tx.query<{policy_version:string}>(`SELECT policy_version FROM game.server_identifier_policy
      WHERE game_id=$1 AND server=$2 AND effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1`,[gameId,server])).rows[0];
    if(!row)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');
    return {game_id:gameId,game_mode_id:modeId,game_mode_rule_version:ruleVersion,server,identifier_policy_version:row.policy_version};
  }
}
