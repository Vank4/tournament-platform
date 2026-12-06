import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { RealtimeGateway } from '../src/gateways/realtime.gateway.js';
import { RealtimeAuthService } from '../src/auth/realtime-auth.service.js';
import { ChannelAuthorizationService } from '../src/subscriptions/channel-authorization.service.js';
import { PresenceService } from '../src/subscriptions/presence.service.js';
import type { RealtimeEnvelope } from '../src/shared/realtime-event-envelope.js';
import type { Socket } from 'socket.io';

// Mock Socket implementation
function createMockSocket(options: {
  id?: string;
  token?: string;
  authHeader?: string;
  queryToken?: string;
}) {
  const rooms = new Set<string>();
  const emittedEvents: Array<{ event: string; data: any }> = [];
  let disconnected = false;

  const socket = {
    id: options.id ?? `socket-${randomUUID()}`,
    handshake: {
      auth: options.token ? { token: options.token } : {},
      headers: options.authHeader ? { authorization: options.authHeader } : {},
      query: options.queryToken ? { token: options.queryToken } : {},
    },
    data: {} as Record<string, any>,
    join: async (room: string) => {
      rooms.add(room);
    },
    leave: async (room: string) => {
      rooms.delete(room);
    },
    emit: (event: string, data: any) => {
      emittedEvents.push({ event, data });
    },
    disconnect: (close: boolean) => {
      disconnected = close;
    },
    // Test inspection helpers
    _rooms: rooms,
    _emitted: emittedEvents,
    _isDisconnected: () => disconnected,
  };

  return socket;
}

// Mock Socket.io Server implementation for broadcast inspection
function createMockServer() {
  const broadcasts: Array<{ target: string; event: string; data: any }> = [];

  const server = {
    to: (target: string) => ({
      emit: (event: string, data: any) => {
        broadcasts.push({ target, event, data });
      },
    }),
    _broadcasts: broadcasts,
  };

  return server;
}

test('Realtime Synchronization: Handshake Authentication, Channel Authorization, Presence & Fan-out', async (t) => {
  const signingKey = randomBytes(32).toString('hex');
  process.env.AUTH_LOCAL_SIGNING_KEY = signingKey;
  const keyBytes = Buffer.from(signingKey, 'hex');

  const authService = new RealtimeAuthService();
  const presenceService = new PresenceService();

  // Create Channel Authorization with mock membership check
  const allowedMatchParticipants = new Set<string>();
  const channelAuthService = new ChannelAuthorizationService({
    isTournamentParticipant: async () => true,
    isMatchParticipantOrStaff: async (userId, matchId) => {
      return allowedMatchParticipants.has(`${userId}:${matchId}`);
    },
    isConversationMember: async () => true,
  });

  const gateway = new RealtimeGateway(authService, channelAuthService, presenceService);
  const mockServer = createMockServer();
  gateway.server = mockServer as any;

  const aliceId = randomUUID();
  const aliceSessionId = randomUUID();
  const bobId = randomUUID();
  const bobSessionId = randomUUID();

  // Helper to generate test JWT
  async function generateToken(sub: string, sid: string, expiresIn: string = '15m') {
    return await new SignJWT({ sid, kind: 'access' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('tournament-local')
      .setAudience('tournament-player')
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime(expiresIn)
      .sign(keyBytes);
  }

  const aliceToken = await generateToken(aliceId, aliceSessionId);
  const bobToken = await generateToken(bobId, bobSessionId);

  // --- SUBTEST 1: Fail-closed on missing or forged JWT ---
  await t.test('1. Connection rejected if token is missing, expired, or forged', async () => {
    // 1a. Missing token
    const noTokenSocket = createMockSocket({});
    await gateway.handleConnection(noTokenSocket as unknown as Socket);
    assert.equal(noTokenSocket._isDisconnected(), true);

    // 1b. Forged token with invalid signature
    const forgedToken = (await generateToken(aliceId, aliceSessionId)) + 'corrupted';
    const forgedSocket = createMockSocket({ token: forgedToken });
    await gateway.handleConnection(forgedSocket as unknown as Socket);
    assert.equal(forgedSocket._isDisconnected(), true);

    // 1c. Expired token
    const expiredToken = await new SignJWT({ sid: aliceSessionId, kind: 'access' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('tournament-local')
      .setAudience('tournament-player')
      .setSubject(aliceId)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1800)
      .sign(keyBytes);
    const expiredSocket = createMockSocket({ token: expiredToken });
    await gateway.handleConnection(expiredSocket as unknown as Socket);
    assert.equal(expiredSocket._isDisconnected(), true);
  });

  // --- SUBTEST 2: Successful connection & private channel join ---
  const aliceSocket = createMockSocket({ token: aliceToken });
  await t.test('2. Successful handshake assigns user and joins private user:{id} channel', async () => {
    await gateway.handleConnection(aliceSocket as unknown as Socket);

    assert.equal(aliceSocket._isDisconnected(), false);
    assert.ok(aliceSocket.data.user);
    assert.equal(aliceSocket.data.user.userId, aliceId);
    assert.equal(aliceSocket.data.user.sessionId, aliceSessionId);

    // Alice must be auto-joined into user:{aliceId}
    assert.ok(aliceSocket._rooms.has(`user:${aliceId}`));

    // Connected event emitted
    const connectedEvent = aliceSocket._emitted.find((e) => e.event === 'connected');
    assert.ok(connectedEvent);
    assert.equal(connectedEvent.data.user_id, aliceId);

    // Presence registered
    assert.equal(presenceService.isUserOnline(aliceId), true);
    assert.deepEqual(presenceService.getUserSockets(aliceId), [aliceSocket.id]);
  });

  // --- SUBTEST 3: Channel Authorization (Least Privilege) ---
  await t.test('3. Channel Authorization prevents user channel sniffing and enforces membership', async () => {
    // 3a. Alice subscribing to her own user channel is allowed
    const selfSub = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: `user:${aliceId}`,
    });
    assert.equal(selfSub.success, true);
    assert.equal(selfSub.channel, `user:${aliceId}`);

    // 3b. Alice attempting to subscribe to Bob's private user channel MUST be denied
    const eavesdropSub = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: `user:${bobId}`,
    });
    assert.equal(eavesdropSub.success, false);
    assert.equal(eavesdropSub.error, 'CHANNEL_SUBSCRIPTION_FORBIDDEN');
    assert.equal(eavesdropSub.reason, 'FORBIDDEN_USER_CHANNEL_MISMATCH');
    assert.equal(aliceSocket._rooms.has(`user:${bobId}`), false);

    // 3c. Invalid channel format
    const malformedSub = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: 'invalid-channel-format',
    });
    assert.equal(malformedSub.success, false);
    assert.equal(malformedSub.error, 'INVALID_CHANNEL_FORMAT');

    // 3d. Tournament channel subscription
    const tournamentId = randomUUID();
    const tourSub = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: `tournament:${tournamentId}`,
    });
    assert.equal(tourSub.success, true);
    assert.ok(aliceSocket._rooms.has(`tournament:${tournamentId}`));
    assert.ok(presenceService.getChannelMembers(`tournament:${tournamentId}`).includes(aliceId));

    // 3e. Match channel subscription with membership guard
    const matchId = randomUUID();
    // Before permission: Alice is NOT a participant
    const matchDenied = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: `match:${matchId}`,
    });
    assert.equal(matchDenied.success, false);
    assert.equal(matchDenied.reason, 'NOT_MATCH_PARTICIPANT');

    // Grant permission (Alice added as match participant)
    allowedMatchParticipants.add(`${aliceId}:${matchId}`);
    const matchAllowed = await gateway.handleSubscribe(aliceSocket as unknown as Socket, {
      channel: `match:${matchId}`,
    });
    assert.equal(matchAllowed.success, true);
    assert.ok(aliceSocket._rooms.has(`match:${matchId}`));
  });

  // --- SUBTEST 4: Event Fan-Out & Privacy Sanitization ---
  await t.test('4. Event Envelope broadcast filters sensitive secrets on public channels', async () => {
    const tournamentId = randomUUID();
    const event: RealtimeEnvelope = {
      event_id: randomUUID(),
      event_type: 'TOURNAMENT_STATE_CHANGED',
      event_version: 1,
      aggregate_type: 'TOURNAMENT',
      aggregate_id: tournamentId,
      aggregate_version: 2,
      occurred_at: new Date().toISOString(),
      correlation_id: randomUUID(),
      data: {
        tournament_id: tournamentId,
        new_state: 'CHECKIN_OPEN',
        // Inadvertently supplied sensitive fields
        lobby_secret: 'SUPER_SECRET_LOBBY_PASSWORD_123',
        room_credentials: { pass: 'hidden' },
      },
    };

    gateway.broadcastToChannel(`tournament:${tournamentId}`, event);

    const emitted = mockServer._broadcasts.find(
      (b) => b.target === `tournament:${tournamentId}` && b.event === 'TOURNAMENT_STATE_CHANGED',
    );
    assert.ok(emitted);
    assert.equal(emitted.data.aggregate_version, 2);
    assert.equal(emitted.data.data.new_state, 'CHECKIN_OPEN');

    // PRIVACY INVARIANT: lobby_secret and room_credentials MUST be stripped!
    assert.equal(emitted.data.data.lobby_secret, undefined);
    assert.equal(emitted.data.data.room_credentials, undefined);
  });

  // --- SUBTEST 5: Direct User Notifications & Unsubscribe ---
  await t.test('5. Direct User Fan-out and Unsubscribe cleanup', async () => {
    const userEvent: RealtimeEnvelope = {
      event_id: randomUUID(),
      event_type: 'WALLET_UPDATED',
      event_version: 1,
      aggregate_type: 'WALLET',
      aggregate_id: randomUUID(),
      aggregate_version: 5,
      occurred_at: new Date().toISOString(),
      correlation_id: randomUUID(),
      data: {
        amount_v: '100',
        purpose: 'REWARD_CLAIMED',
      },
    };

    gateway.sendToUser(aliceId, userEvent);

    const emittedUser = mockServer._broadcasts.find(
      (b) => b.target === `user:${aliceId}` && b.event === 'WALLET_UPDATED',
    );
    assert.ok(emittedUser);
    assert.equal(emittedUser.data.data.purpose, 'REWARD_CLAIMED');

    // Unsubscribe from tournament channel
    const tourChannel = Array.from(aliceSocket._rooms).find((r) => r.startsWith('tournament:'))!;
    const unsub = await gateway.handleUnsubscribe(aliceSocket as unknown as Socket, {
      channel: tourChannel,
    });
    assert.equal(unsub.success, true);
    assert.equal(aliceSocket._rooms.has(tourChannel), false);
    assert.equal(presenceService.getChannelMembers(tourChannel).includes(aliceId), false);
  });

  // --- SUBTEST 6: Disconnect Cleanup & Offline State ---
  await t.test('6. Disconnect cleans up presence across all subscribed channels', () => {
    assert.equal(presenceService.isUserOnline(aliceId), true);

    gateway.handleDisconnect(aliceSocket as unknown as Socket);

    assert.equal(presenceService.isUserOnline(aliceId), false);
    assert.deepEqual(presenceService.getUserSockets(aliceId), []);
  });

  // --- SUBTEST 7: Client Gap Detection & REST Refetch Logic ---
  await t.test('7. Client Contract: Stale events ignored, version gaps trigger canonical refetch', () => {
    // Simulated client state manager
    class MockClientSynchronizer {
      public currentVersion = 0;
      public refetchTriggered = false;
      public appliedEvents: number[] = [];

      onEvent(event: RealtimeEnvelope) {
        // If event is older than or equal to current version, drop as stale
        if (event.aggregate_version <= this.currentVersion) {
          return; // Ignore stale version
        }

        // If event is more than 1 version ahead, a gap exists! Refetch from canonical REST
        if (event.aggregate_version > this.currentVersion + 1) {
          this.refetchTriggered = true;
          // In real client: GET /api/v1/... and set currentVersion to canonical response
          return;
        }

        // Happy path: apply event monotonically
        this.currentVersion = event.aggregate_version;
        this.appliedEvents.push(event.aggregate_version);
      }
    }

    const clientSync = new MockClientSynchronizer();

    // Event 1 (v1)
    clientSync.onEvent({ aggregate_version: 1 } as RealtimeEnvelope);
    assert.equal(clientSync.currentVersion, 1);
    assert.deepEqual(clientSync.appliedEvents, [1]);

    // Event 2 (v2)
    clientSync.onEvent({ aggregate_version: 2 } as RealtimeEnvelope);
    assert.equal(clientSync.currentVersion, 2);
    assert.deepEqual(clientSync.appliedEvents, [1, 2]);

    // Event 2 (stale duplicate v2 received after network retry)
    clientSync.onEvent({ aggregate_version: 2 } as RealtimeEnvelope);
    assert.equal(clientSync.currentVersion, 2); // Unchanged
    assert.deepEqual(clientSync.appliedEvents, [1, 2]); // Not applied again

    // Event 4 (gap! missing v3)
    clientSync.onEvent({ aggregate_version: 4 } as RealtimeEnvelope);
    assert.equal(clientSync.refetchTriggered, true); // Must trigger REST refetch
    assert.equal(clientSync.currentVersion, 2); // Cannot trust intermediate state without refetch
  });
});
