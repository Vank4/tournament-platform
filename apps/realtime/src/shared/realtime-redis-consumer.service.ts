import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown, Optional, Inject, forwardRef } from '@nestjs/common';
import { createClient } from 'redis';
import { RealtimeGateway } from '../gateways/realtime.gateway.js';
import type { RealtimeEnvelope } from './realtime-event-envelope.js';

export const REDIS_SUBSCRIBER_CLIENT = 'REDIS_SUBSCRIBER_CLIENT';
export const REALTIME_REDIS_CHANNEL = 'tournament.realtime.events';

export interface RedisSubscriberPort {
  subscribe(channel: string, listener: (message: string) => void): Promise<void>;
  unsubscribe(channel: string): Promise<void>;
  disconnect?(): Promise<void>;
}

@Injectable()
export class RealtimeRedisConsumerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RealtimeRedisConsumerService.name);
  private subscriberClient: any = null;

  constructor(
    @Inject(forwardRef(() => RealtimeGateway))
    private readonly gateway: RealtimeGateway,
    @Optional()
    @Inject(REDIS_SUBSCRIBER_CLIENT)
    private readonly customSubscriber?: RedisSubscriberPort,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.customSubscriber) {
      await this.customSubscriber.subscribe(REALTIME_REDIS_CHANNEL, (msg) => this.handleIncomingRedisMessage(msg));
      this.logger.log(`Subscribed to custom Redis transport: ${REALTIME_REDIS_CHANNEL}`);
      return;
    }

    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      this.logger.warn('REDIS_URL not configured; Realtime Redis consumer is disabled');
      return;
    }

    try {
      this.subscriberClient = createClient({ url: redisUrl });
      this.subscriberClient.on('error', (err: any) => {
        this.logger.error(`Redis subscriber error: ${err.message}`);
      });

      await this.subscriberClient.connect();
      await this.subscriberClient.subscribe(REALTIME_REDIS_CHANNEL, (message: string) => {
        this.handleIncomingRedisMessage(message);
      });

      this.logger.log(`Realtime Redis consumer active on channel: ${REALTIME_REDIS_CHANNEL}`);
    } catch (err: any) {
      this.logger.error(`Failed to connect Redis subscriber: ${err.message}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.customSubscriber?.disconnect) {
      await this.customSubscriber.disconnect();
    }
    if (this.subscriberClient?.isOpen) {
      await this.subscriberClient.unsubscribe(REALTIME_REDIS_CHANNEL);
      await this.subscriberClient.quit();
    }
  }

  /**
   * Processes incoming event envelope from Redis and routes to relevant WebSocket rooms
   */
  handleIncomingRedisMessage(messageStr: string): void {
    try {
      const envelope = JSON.parse(messageStr) as RealtimeEnvelope<Record<string, any>>;
      if (!envelope || !envelope.event_type) return;

      const { aggregate_type, aggregate_id, data } = envelope;

      // 1. Route by aggregate type
      if (aggregate_type === 'TOURNAMENT' && aggregate_id) {
        this.gateway.broadcastToChannel(`tournament:${aggregate_id}`, envelope);
      } else if (aggregate_type === 'MATCH' && aggregate_id) {
        this.gateway.broadcastToChannel(`match:${aggregate_id}`, envelope);
      } else if (aggregate_type === 'USER' && aggregate_id) {
        this.gateway.sendToUser(aggregate_id, envelope);
      }

      // 2. Route by specific payload context if different from aggregate
      if (data && typeof data === 'object') {
        const tournamentId = data.tournament_id as string | undefined;
        if (tournamentId && aggregate_id !== tournamentId) {
          this.gateway.broadcastToChannel(`tournament:${tournamentId}`, envelope);
        }

        const matchId = data.match_id as string | undefined;
        if (matchId && aggregate_id !== matchId) {
          this.gateway.broadcastToChannel(`match:${matchId}`, envelope);
        }

        const targetUser = data.user_id as string | undefined;
        if (targetUser && aggregate_id !== targetUser) {
          this.gateway.sendToUser(targetUser, envelope);
        }
      }
    } catch {
      // Ignore malformed message without logging sensitive payload
    }
  }
}
