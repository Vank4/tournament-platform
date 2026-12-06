import {Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import type {Transaction,FoundationStore} from '../../../infrastructure/persistence/foundation-store.js';
@Injectable()
export class ReadinessNotificationPort {
 async scheduleWithin(tx:Transaction,store:FoundationStore,input:{instance:string;user:string;kind:'READINESS_REQUEST'|'READINESS_REMINDER';offset:number;due:Date;correlation:string}){
  const inserted=await tx.query<{id:string}>(`INSERT INTO notification.readiness_intent(id,instance_id,user_id,kind,offset_minutes,due_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(instance_id,user_id,kind,offset_minutes) DO NOTHING RETURNING id`,[randomUUID(),input.instance,input.user,input.kind,input.offset,input.due]);
  if(!inserted.rowCount)return false;
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:'NOTIFICATION_INTENT_CREATED',eventVersion:1,aggregateType:'NOTIFICATION_INTENT',aggregateId:inserted.rows[0]!.id,aggregateVersion:'1',correlationId:input.correlation,occurredAt:new Date().toISOString(),payload:{intent_id:inserted.rows[0]!.id}});
  return true;
 }
}
