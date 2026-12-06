import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class BackofficeGameQueryPort {
 async modesWithin(tx:Transaction,ids:readonly string[]){return (await tx.query<{id:string;game_id:string;game:string;mode:string}>(`SELECT m.id,m.game_id,g.name AS game,m.name AS mode FROM game.game_mode m JOIN game.game g ON g.id=m.game_id WHERE m.id=ANY($1::uuid[]) ORDER BY m.id`,[ids])).rows;}
}
