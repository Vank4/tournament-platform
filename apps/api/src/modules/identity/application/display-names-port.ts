import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class DisplayNamesPort {
 async within(tx:Transaction,ids:readonly string[]){return (await tx.query<{id:string;name:string}>(`SELECT id,username AS name FROM identity.user_account WHERE id=ANY($1::uuid[]) ORDER BY id`,[ids])).rows;}
}
