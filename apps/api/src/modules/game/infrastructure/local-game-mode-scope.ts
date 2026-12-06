import {Injectable} from '@nestjs/common';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {GameModeScopePort} from '../application/game-mode-scope.js';
@Injectable()
export class LocalGameModeScope implements GameModeScopePort {
  async resolveWithin(tx:Transaction,modeId:string,ruleVersion:string):Promise<string>{
    const row=(await tx.query<{game_id:string}>('SELECT game_id FROM game.game_mode WHERE id=$1',[modeId])).rows[0];
    if(!row)throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');await this.assertWithin(tx,row.game_id,modeId,ruleVersion);return row.game_id;
  }
  async enabledWithin(tx:Transaction,gameId:string,modeId:string,ruleVersion:string):Promise<boolean>{
    if(!(await tx.query<{enabled:boolean}>('SELECT game.lock_enabled_game($1) AS enabled',[gameId])).rows[0]?.enabled)return false;
    return (await tx.query<{enabled:boolean}>('SELECT game.lock_enabled_mode($1,$2,$3) AS enabled',[gameId,modeId,ruleVersion])).rows[0]?.enabled===true;
  }
  async assertWithin(tx:Transaction,gameId:string,modeId:string,ruleVersion:string):Promise<void>{if(!await this.enabledWithin(tx,gameId,modeId,ruleVersion))throw new ApplicationError('GAME_CONFIGURATION_UNAVAILABLE');}
}
