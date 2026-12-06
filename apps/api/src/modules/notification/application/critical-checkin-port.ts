import {Inject,Injectable} from '@nestjs/common';
import {DurableCommandQueue} from '../../../infrastructure/persistence/durable-command-queue.js';
import {randomUUID} from 'node:crypto';
import type {FoundationStore,Transaction} from '../../../infrastructure/persistence/foundation-store.js';
export type CriticalDelivery={intent_id:string;channel:'IN_APP'|'PUSH';status:'REQUESTED'|'DELIVERED'|'FAILED';failure_code:string|null;occurred_at:Date|null};
@Injectable()
export class CriticalCheckinPort {
 constructor(@Inject(DurableCommandQueue) private readonly jobs:DurableCommandQueue){}
 async evidenceWithin(tx:Transaction,instance:string,roster:string):Promise<CriticalDelivery[]>{return (await tx.query<CriticalDelivery>(`SELECT n.id AS intent_id,n.channel,COALESCE(d.status,'REQUESTED') AS status,d.failure_code,d.occurred_at FROM notification.critical_intent n LEFT JOIN LATERAL (SELECT status,failure_code,occurred_at FROM notification.critical_delivery_attempt WHERE intent_id=n.id ORDER BY sequence DESC LIMIT 1) d ON true WHERE n.instance_id=$1 AND n.roster_member_id=$2 ORDER BY n.channel`,[instance,roster])).rows;}
 async requestAndDeliverLocalWithin(tx:Transaction,store:FoundationStore,input:{instance:string;roster:string;user:string;correlation:string}){
  let requested=0,delivered=0,failed=0;
  for(const channel of ['IN_APP','PUSH']){
   const added=(await tx.query<{id:string}>(`INSERT INTO notification.critical_intent(id,instance_id,roster_member_id,user_id,channel,kind) VALUES ($1,$2,$3,$4,$5,'CRITICAL_CHECKIN') ON CONFLICT(instance_id,roster_member_id,channel) DO NOTHING RETURNING id`,[randomUUID(),input.instance,input.roster,input.user,channel])).rows[0];
   if(!added)continue;requested++;
   await this.event(tx,store,'CRITICAL_NOTIFICATION_REQUESTED',added.id,input.correlation);
   if(channel==='IN_APP'){await tx.query('INSERT INTO notification.critical_inbox(intent_id) VALUES ($1)',[added.id]);delivered++;}else failed++;
   await tx.query(`INSERT INTO notification.critical_delivery_attempt(id,intent_id,sequence,status,failure_code) VALUES ($1,$2,1,$3,$4)`,[randomUUID(),added.id,channel==='IN_APP'?'DELIVERED':'FAILED',channel==='IN_APP'?null:'PUSH_NOT_CONFIGURED']);
   if(channel==='PUSH')await this.jobs.enqueueWithin(tx,'SEND_NOTIFICATION',added.id,'CRITICAL_CHECKIN');
   await this.event(tx,store,'CRITICAL_NOTIFICATION_DELIVERY_RECORDED',added.id,input.correlation);
  }return {requested,delivered,failed};
 }
 private async event(tx:Transaction,store:FoundationStore,type:string,id:string,correlation:string){
  await store.appendAudit(tx,{id:randomUUID(),actorId:null,action:type,resourceType:'CRITICAL_NOTIFICATION',resourceId:id,correlationId:correlation,metadata:{intent_id:id}});
  await store.appendOutbox(tx,{eventId:randomUUID(),eventType:type,eventVersion:1,aggregateType:type==='CRITICAL_NOTIFICATION_REQUESTED'?'CRITICAL_NOTIFICATION':'CRITICAL_DELIVERY',aggregateId:id,aggregateVersion:'1',correlationId:correlation,occurredAt:new Date().toISOString(),payload:{intent_id:id}});
 }
}
