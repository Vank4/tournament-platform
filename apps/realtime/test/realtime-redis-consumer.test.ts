import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { RealtimeRedisConsumerService } from '../src/shared/realtime-redis-consumer.service.js';
import type { RealtimeEnvelope } from '../src/shared/realtime-event-envelope.js';

test('RealtimeRedisConsumerService: Dispatches incoming Redis Pub/Sub envelopes to Gateway channels', async (t) => {
  const broadcastedChannels: Array<{ channel: string; event: RealtimeEnvelope }> = [];
  const userMessages: Array<{ userId: string; event: RealtimeEnvelope }> = [];

  const mockGateway = {
    broadcastToChannel: (channel: string, event: RealtimeEnvelope) => {
      broadcastedChannels.push({ channel, event });
    },
    sendToUser: (userId: string, event: RealtimeEnvelope) => {
      userMessages.push({ userId, event });
    },
  };

  const consumerService = new RealtimeRedisConsumerService(mockGateway as any);

  await t.test('1. Routes TOURNAMENT aggregate events to tournament:{id} channel', () => {
    const tournamentId = randomUUID();
    const envelope: RealtimeEnvelope = {
      event_id: randomUUID(),
      event_type: 'TOURNAMENT_STATE_CHANGED',
      event_version: 1,
      aggregate_type: 'TOURNAMENT',
      aggregate_id: tournamentId,
      aggregate_version: 3,
      occurred_at: new Date().toISOString(),
      correlation_id: randomUUID(),
      data: { new_state: 'IN_PROGRESS' },
    };

    consumerService.handleIncomingRedisMessage(JSON.stringify(envelope));

    assert.equal(broadcastedChannels.length, 1);
    assert.equal(broadcastedChannels[0]?.channel, `tournament:${tournamentId}`);
    assert.equal(broadcastedChannels[0]?.event.event_type, 'TOURNAMENT_STATE_CHANGED');
  });

  await t.test('2. Routes MATCH aggregate events to match:{id} channel', () => {
    const matchId = randomUUID();
    const envelope: RealtimeEnvelope = {
      event_id: randomUUID(),
      event_type: 'MATCH_RESULT_PROVISIONAL',
      event_version: 1,
      aggregate_type: 'MATCH',
      aggregate_id: matchId,
      aggregate_version: 2,
      occurred_at: new Date().toISOString(),
      correlation_id: randomUUID(),
      data: { score_a: 2, score_b: 1 },
    };

    consumerService.handleIncomingRedisMessage(JSON.stringify(envelope));

    assert.equal(broadcastedChannels.length, 2);
    assert.equal(broadcastedChannels[1]?.channel, `match:${matchId}`);
    assert.equal(broadcastedChannels[1]?.event.event_type, 'MATCH_RESULT_PROVISIONAL');
  });

  await t.test('3. Routes USER aggregate events to user:{id} private channel', () => {
    const userId = randomUUID();
    const envelope: RealtimeEnvelope = {
      event_id: randomUUID(),
      event_type: 'WALLET_UPDATED',
      event_version: 1,
      aggregate_type: 'USER',
      aggregate_id: userId,
      aggregate_version: 4,
      occurred_at: new Date().toISOString(),
      correlation_id: randomUUID(),
      data: { amount_v: '500' },
    };

    consumerService.handleIncomingRedisMessage(JSON.stringify(envelope));

    assert.equal(userMessages.length, 1);
    assert.equal(userMessages[0]?.userId, userId);
    assert.equal(userMessages[0]?.event.event_type, 'WALLET_UPDATED');
  });

  await t.test('4. Gracefully ignores malformed JSON without crashing', () => {
    assert.doesNotThrow(() => {
      consumerService.handleIncomingRedisMessage('NOT_VALID_JSON{:::');
      consumerService.handleIncomingRedisMessage('');
      consumerService.handleIncomingRedisMessage('{}');
    });
  });
});
