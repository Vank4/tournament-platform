import assert from 'node:assert/strict';
import test from 'node:test';
import { Test } from '@nestjs/testing';
import { RealtimeModule } from '../src/realtime.module.js';
import { RealtimeGateway } from '../src/gateways/realtime.gateway.js';
import { RealtimeAuthService } from '../src/auth/realtime-auth.service.js';
import { ChannelAuthorizationService } from '../src/subscriptions/channel-authorization.service.js';
import { PresenceService } from '../src/subscriptions/presence.service.js';
import type { Socket } from 'socket.io';

test('unverified realtime connections are rejected even with a forged token', async () => {
  const auth = new RealtimeAuthService();
  const channelAuth = new ChannelAuthorizationService();
  const presence = new PresenceService();
  const gateway = new RealtimeGateway(auth, channelAuth, presence);

  for (const token of [undefined, 'forged-token']) {
    let disconnected = false;
    const socket = {
      id: 'mock-socket-1',
      handshake: { auth: { token } },
      disconnect: (close: boolean) => {
        disconnected = close;
      },
    };
    await gateway.handleConnection(socket as unknown as Socket);
    assert.equal(disconnected, true);
  }
});

test('realtime module compiles and resolves all providers', async () => {
  const moduleRef = await Test.createTestingModule({ imports: [RealtimeModule] }).compile();
  assert.ok(moduleRef);

  const gateway = moduleRef.get(RealtimeGateway);
  const authService = moduleRef.get(RealtimeAuthService);
  const channelAuth = moduleRef.get(ChannelAuthorizationService);
  const presence = moduleRef.get(PresenceService);

  assert.ok(gateway);
  assert.ok(authService);
  assert.ok(channelAuth);
  assert.ok(presence);

  await moduleRef.close();
});
