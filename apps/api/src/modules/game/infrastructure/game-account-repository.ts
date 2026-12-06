import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {GameAccountRepository} from '../application/game-account-commands.js';
import {GameAccountError,type GameAccount,type IdentifierKind} from '../domain/game-account.js';
type Row={id:string;user_id:string;game_id:string;server:string;uid:string;ign:string;revision:number;identifier_policy_version:string;created_at:Date;updated_at:Date};
const map=(r:Row):GameAccount=>({id:r.id,ownerId:r.user_id,gameId:r.game_id,server:r.server,uid:r.uid,ign:r.ign,revision:r.revision,policyVersion:r.identifier_policy_version,createdAt:r.created_at,updatedAt:r.updated_at});
export class PostgresGameAccountRepository implements GameAccountRepository {
  constructor(private readonly tx:Transaction) {}
  async policy(gameId:string,server:string,_now:Date) {
    // Catalog updates share this row lock; no enabled-state race during creation.
    if(!(await this.tx.query<{enabled:boolean}>('SELECT game.lock_enabled_game($1) AS enabled',[gameId])).rows[0]?.enabled)return undefined;
    const row=(await this.tx.query<{policy_version:string;identifier_kind:IdentifierKind}>(`SELECT policy_version,identifier_kind FROM game.server_identifier_policy
      WHERE game_id=$1 AND server=$2 AND effective_from<=clock_timestamp() ORDER BY effective_from DESC LIMIT 1`,[gameId,server])).rows[0];
    return row?{version:row.policy_version,kind:row.identifier_kind}:undefined;
  }
  async insert(a:GameAccount) {
    try {await this.tx.query(`INSERT INTO game.game_account(id,user_id,game_id,server,uid,ign,identifier_policy_version,created_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[a.id,a.ownerId,a.gameId,a.server,a.uid,a.ign,a.policyVersion,a.createdAt,a.updatedAt]);}
    catch(error){if((error as {code?:string;constraint?:string}).code==='23505' && (error as {constraint?:string}).constraint==='game_account_game_id_server_uid_key')throw new GameAccountError('UID_CONFLICT');throw error;}
  }
  async owned(id:string,owner:string) {const r=(await this.tx.query<Row>('SELECT * FROM game.game_account WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,owner])).rows[0];return r?map(r):undefined;}
  async updateIgn(id:string,owner:string,ign:string,expectedRevision:number,now:Date) {
    const r=(await this.tx.query<Row>(`UPDATE game.game_account SET ign=$3,revision=revision+1,updated_at=$5 WHERE id=$1 AND user_id=$2 AND revision=$4 RETURNING *`,[id,owner,ign,expectedRevision,now])).rows[0];
    return r?map(r):undefined;
  }
}
