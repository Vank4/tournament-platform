import {Inject,Injectable,BadRequestException} from '@nestjs/common';
import {LocalAuthService} from '../../identity/infrastructure/local-auth-service.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
@Injectable()
export class CriticalInboxService {
 constructor(@Inject(LocalAuthService) private readonly auth:LocalAuthService){}
 read(authorization:string|undefined,query:unknown){const q=strictFields(query,['cursor','limit']);
  const cursor=q.cursor===undefined?null:uuid(q.cursor).toLowerCase();if(q.limit!==undefined&&(typeof q.limit!=='string'||!/^([1-9]|[1-4][0-9]|50)$/.test(q.limit)))throw new BadRequestException();const limit=q.limit===undefined?20:Number(q.limit);
  return this.auth.withSessionActor(authorization,async(tx,actor)=>{await this.auth.limit('critical-inbox-actor',actor);const rows=(await tx.query<{id:string;instance_id:string;roster_member_id:string;delivered_at:Date}>(`SELECT n.id,n.instance_id,n.roster_member_id,b.delivered_at FROM notification.critical_intent n JOIN notification.critical_inbox b ON b.intent_id=n.id WHERE n.user_id=$1 AND ($2::uuid IS NULL OR n.id>$2) ORDER BY n.id LIMIT $3`,[actor,cursor,limit+1])).rows;const more=rows.length>limit,items=rows.slice(0,limit).map(row=>({...row,delivered_at:row.delivered_at.toISOString(),kind:'CRITICAL_CHECKIN',message:'Tournament check-in requires your attention.'}));return {items,next_cursor:more?items.at(-1)!.id:null};});
 }
}
