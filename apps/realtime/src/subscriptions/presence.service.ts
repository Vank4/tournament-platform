import { Injectable } from '@nestjs/common';

@Injectable()
export class PresenceService {
  // socketId -> userId
  private readonly socketToUser = new Map<string, string>();

  // userId -> Set<socketId> (supports multi-device/multi-tab)
  private readonly userToSockets = new Map<string, Set<string>>();

  // socketId -> Set<channel>
  private readonly socketChannels = new Map<string, Set<string>>();

  // channel -> Set<userId>
  private readonly channelUsers = new Map<string, Set<string>>();

  /**
   * Registers a newly authenticated socket connection
   */
  addSocket(socketId: string, userId: string): void {
    this.socketToUser.set(socketId, userId);

    let sockets = this.userToSockets.get(userId);
    if (!sockets) {
      sockets = new Set();
      this.userToSockets.set(userId, sockets);
    }
    sockets.add(socketId);

    if (!this.socketChannels.has(socketId)) {
      this.socketChannels.set(socketId, new Set());
    }
  }

  /**
   * Tracks socket joining a channel
   */
  joinChannel(socketId: string, channel: string): void {
    const userId = this.socketToUser.get(socketId);
    if (!userId) return;

    let channels = this.socketChannels.get(socketId);
    if (!channels) {
      channels = new Set();
      this.socketChannels.set(socketId, channels);
    }
    channels.add(channel);

    let users = this.channelUsers.get(channel);
    if (!users) {
      users = new Set();
      this.channelUsers.set(channel, users);
    }
    users.add(userId);
  }

  /**
   * Tracks socket leaving a channel
   */
  leaveChannel(socketId: string, channel: string): void {
    const userId = this.socketToUser.get(socketId);
    const channels = this.socketChannels.get(socketId);
    if (channels) {
      channels.delete(channel);
    }

    if (userId) {
      // Check if user still has other sockets in this channel
      const userSockets = this.userToSockets.get(userId);
      let stillInChannel = false;
      if (userSockets) {
        for (const otherSocketId of userSockets) {
          if (otherSocketId !== socketId && this.socketChannels.get(otherSocketId)?.has(channel)) {
            stillInChannel = true;
            break;
          }
        }
      }

      if (!stillInChannel) {
        const users = this.channelUsers.get(channel);
        if (users) {
          users.delete(userId);
          if (users.size === 0) {
            this.channelUsers.delete(channel);
          }
        }
      }
    }
  }

  /**
   * Cleans up all presence data for a disconnected socket.
   * Returns list of channels that the socket was joined to.
   */
  removeSocket(socketId: string): string[] {
    const userId = this.socketToUser.get(socketId);
    const channels = Array.from(this.socketChannels.get(socketId) ?? []);

    for (const channel of channels) {
      this.leaveChannel(socketId, channel);
    }

    this.socketToUser.delete(socketId);
    this.socketChannels.delete(socketId);

    if (userId) {
      const sockets = this.userToSockets.get(userId);
      if (sockets) {
        sockets.delete(socketId);
        if (sockets.size === 0) {
          this.userToSockets.delete(userId);
        }
      }
    }

    return channels;
  }

  /**
   * Returns online status of a user
   */
  isUserOnline(userId: string): boolean {
    const sockets = this.userToSockets.get(userId);
    return !!sockets && sockets.size > 0;
  }

  /**
   * Returns active user IDs subscribed to a channel
   */
  getChannelMembers(channel: string): string[] {
    const users = this.channelUsers.get(channel);
    return users ? Array.from(users) : [];
  }

  /**
   * Returns active socket IDs for a user
   */
  getUserSockets(userId: string): string[] {
    const sockets = this.userToSockets.get(userId);
    return sockets ? Array.from(sockets) : [];
  }

  /**
   * Returns number of unique active users in a channel
   */
  getChannelMemberCount(channel: string): number {
    return this.channelUsers.get(channel)?.size ?? 0;
  }
}
