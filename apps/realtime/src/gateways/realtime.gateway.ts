import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Socket } from 'socket.io';

@WebSocketGateway({ namespace: '/realtime', cors: { origin: false } })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  handleConnection(client: Socket): void {
    if (!client.handshake.auth?.token) {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket): void {
    // Presence cleanup is added with the authenticated subscription slice.
  }
}

