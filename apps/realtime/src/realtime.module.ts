import { Module } from '@nestjs/common';
import { RealtimeGateway } from './gateways/realtime.gateway.js';
import { RealtimeAuthService } from './auth/realtime-auth.service.js';
import { ChannelAuthorizationService } from './subscriptions/channel-authorization.service.js';
import { PresenceService } from './subscriptions/presence.service.js';

import { RealtimeRedisConsumerService } from './shared/realtime-redis-consumer.service.js';

@Module({
  providers: [
    RealtimeAuthService,
    ChannelAuthorizationService,
    PresenceService,
    RealtimeGateway,
    RealtimeRedisConsumerService,
  ],
  exports: [
    RealtimeAuthService,
    ChannelAuthorizationService,
    PresenceService,
    RealtimeGateway,
    RealtimeRedisConsumerService,
  ],
})
export class RealtimeModule {}
