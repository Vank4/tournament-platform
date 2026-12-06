import {Injectable} from '@nestjs/common';
import {ApplicationError} from '../../../shared/errors/application-error.js';
export type VerifiedNotificationCallback={key_id:string;event_id:string;message_ref:string;status:'ACCEPTED'|'DELIVERED'|'FAILED'};
export interface NotificationProviderPort {
 supports(provider:string):boolean;
 verify(provider:string,raw:Buffer,headers:Readonly<Record<string,string|string[]|undefined>>,context:{method:string;request_target:string}):Promise<VerifiedNotificationCallback>;
 send(provider:string,keyId:string,intent:{kind:'CRITICAL_CHECKIN'|'WALKOVER_DECISION';id:string;user_id:string},idempotencyKey:string):Promise<{message_ref:string}>;
}
export const NOTIFICATION_PROVIDER=Symbol('NOTIFICATION_PROVIDER');
/** No invented signature format, mock receipt, external send or paid enrollment. */
@Injectable()
export class UnconfiguredNotificationProvider implements NotificationProviderPort {
 supports(_provider:string){return false;}
 async verify(_p:string,_b:Buffer,_h:Readonly<Record<string,string|string[]|undefined>>):Promise<VerifiedNotificationCallback>{throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');}
 async send():Promise<{message_ref:string}>{throw new ApplicationError('NOTIFICATION_PROVIDER_NOT_CONFIGURED');}
}
