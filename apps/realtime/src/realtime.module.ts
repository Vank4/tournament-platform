import { Module } from '@nestjs/common';
import { RealtimeGateway } from './gateways/realtime.gateway.js';

@Module({ providers: [RealtimeGateway] })
export class RealtimeModule {}

