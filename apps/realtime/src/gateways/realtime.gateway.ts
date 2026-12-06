import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { RealtimeAuthService, type AuthenticatedUser } from '../auth/realtime-auth.service.js';
import { ChannelAuthorizationService } from '../subscriptions/channel-authorization.service.js';
import { PresenceService } from '../subscriptions/presence.service.js';
import {
  parseChannel,
  sanitizeRealtimePayload,
  type RealtimeEnvelope,
} from '../shared/realtime-event-envelope.js';

interface SocketWithUser extends Socket {
  data: {
    user?: AuthenticatedUser;
    [key: string]: unknown;
  };
}

@WebSocketGateway({ namespace: '/realtime', cors: { origin: '*' } })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly authService: RealtimeAuthService,
    private readonly channelAuth: ChannelAuthorizationService,
    private readonly presence: PresenceService,
  ) {}

  /**
   * Handles incoming WebSocket connection.
   * Enforces strict fail-closed JWT authentication.
   */
  async handleConnection(client: SocketWithUser): Promise<void> {
    const user = await this.authService.authenticateSocket(client);
    if (!user) {
      // Fail closed: disconnect unauthenticated or forged token connections
      client.disconnect(true);
      return;
    }

    // Attach authenticated identity to socket session data
    client.data.user = user;

    // Automatically join user's private channel
    const userChannel = `user:${user.userId}`;
    await client.join(userChannel);

    // Register presence
    this.presence.addSocket(client.id, user.userId);
    this.presence.joinChannel(client.id, userChannel);

    // Emit connection acknowledgement
    client.emit('connected', {
      user_id: user.userId,
      session_id: user.sessionId,
      server_time: new Date().toISOString(),
    });
  }

  /**
   * Cleans up channel membership and presence upon disconnect.
   */
  handleDisconnect(client: SocketWithUser): void {
    this.presence.removeSocket(client.id);
  }

  /**
   * Client requests subscription to a channel (e.g. tournament:id, match:id).
   */
  @SubscribeMessage('subscribe')
  async handleSubscribe(
    @ConnectedSocket() client: SocketWithUser,
    @MessageBody() data: { channel?: string },
  ): Promise<{ success: boolean; channel?: string; error?: string; reason?: string }> {
    const user = client.data.user;
    if (!user) {
      client.disconnect(true);
      return { success: false, error: 'UNAUTHENTICATED' };
    }

    const rawChannel = data?.channel;
    if (!rawChannel) {
      return { success: false, error: 'MISSING_CHANNEL' };
    }

    const parsed = parseChannel(rawChannel);
    if (!parsed) {
      return { success: false, error: 'INVALID_CHANNEL_FORMAT' };
    }

    const permission = await this.channelAuth.canSubscribe(user, parsed);
    if (!permission.allowed) {
      return {
        success: false,
        channel: parsed.raw,
        error: 'CHANNEL_SUBSCRIPTION_FORBIDDEN',
        reason: permission.reason,
      };
    }

    await client.join(parsed.raw);
    this.presence.joinChannel(client.id, parsed.raw);

    return { success: true, channel: parsed.raw };
  }

  /**
   * Client requests unsubscription from a channel.
   */
  @SubscribeMessage('unsubscribe')
  async handleUnsubscribe(
    @ConnectedSocket() client: SocketWithUser,
    @MessageBody() data: { channel?: string },
  ): Promise<{ success: boolean; channel?: string; error?: string }> {
    const user = client.data.user;
    if (!user) {
      client.disconnect(true);
      return { success: false, error: 'UNAUTHENTICATED' };
    }

    const rawChannel = data?.channel;
    if (!rawChannel) {
      return { success: false, error: 'MISSING_CHANNEL' };
    }

    const parsed = parseChannel(rawChannel);
    if (!parsed) {
      return { success: false, error: 'INVALID_CHANNEL_FORMAT' };
    }

    await client.leave(parsed.raw);
    this.presence.leaveChannel(client.id, parsed.raw);

    return { success: true, channel: parsed.raw };
  }

  /**
   * Heartbeat ping / pong to keep connection alive and detect clock skew.
   */
  @SubscribeMessage('ping')
  handlePing(): { pong: boolean; timestamp: number } {
    return { pong: true, timestamp: Date.now() };
  }

  /**
   * Broadcasts a domain event envelope to all sockets subscribed to a channel.
   * Automatically strips sensitive secrets (e.g. lobby credentials) for public channels.
   */
  broadcastToChannel<T = unknown>(
    channel: string,
    event: RealtimeEnvelope<T>,
  ): void {
    if (!this.server) return;
    const parsed = parseChannel(channel);
    const sanitizedData = parsed
      ? sanitizeRealtimePayload(parsed.type, event.data)
      : event.data;

    const payload: RealtimeEnvelope<T> = {
      ...event,
      data: sanitizedData,
    };

    // Emit under specific event type and generic 'realtime_event'
    this.server.to(channel).emit(event.event_type, payload);
    this.server.to(channel).emit('realtime_event', payload);
  }

  /**
   * Directly sends an event envelope to a specific user's private channel.
   */
  sendToUser<T>(userId: string, event: RealtimeEnvelope<T>): void {
    if (!this.server) return;
    const userChannel = `user:${userId.toLowerCase()}`;
    this.server.to(userChannel).emit(event.event_type, event);
    this.server.to(userChannel).emit('realtime_event', event);
  }
}
