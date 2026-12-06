import { Injectable, Optional, Inject } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/realtime-auth.service.js';
import type { ParsedChannel } from '../shared/realtime-event-envelope.js';

export interface SubscriptionPermission {
  allowed: boolean;
  reason?: string;
}

export interface ChannelMembershipChecker {
  isTournamentParticipant(userId: string, tournamentId: string): Promise<boolean>;
  isMatchParticipantOrStaff(userId: string, matchId: string): Promise<boolean>;
  isConversationMember(userId: string, conversationId: string): Promise<boolean>;
}

export const CHANNEL_MEMBERSHIP_CHECKER = 'CHANNEL_MEMBERSHIP_CHECKER';

@Injectable()
export class ChannelAuthorizationService {
  constructor(
    @Optional()
    @Inject(CHANNEL_MEMBERSHIP_CHECKER)
    private readonly membershipChecker?: ChannelMembershipChecker,
  ) {}

  /**
   * Evaluates if an authenticated user is authorized to subscribe to a given channel.
   * Least-privilege rules according to System Spec v2.5 Section 24.2 / Section 25.
   */
  async canSubscribe(
    user: AuthenticatedUser,
    channel: ParsedChannel,
  ): Promise<SubscriptionPermission> {
    switch (channel.type) {
      case 'user': {
        // Strict isolation: users can ONLY subscribe to their own user channel
        if (channel.id !== user.userId) {
          return {
            allowed: false,
            reason: 'FORBIDDEN_USER_CHANNEL_MISMATCH',
          };
        }
        return { allowed: true };
      }

      case 'tournament': {
        // Tournament channel: broadcast bracket, phase updates.
        // If strict membership checker is attached, verify participation
        if (this.membershipChecker) {
          const isEligible = await this.membershipChecker.isTournamentParticipant(
            user.userId,
            channel.id,
          );
          if (!isEligible) {
            return {
              allowed: false,
              reason: 'NOT_TOURNAMENT_PARTICIPANT',
            };
          }
        }
        return { allowed: true };
      }

      case 'match': {
        // Match channel: carries match state, provisional results, disputes.
        // Requires participant or staff role.
        if (this.membershipChecker) {
          const isEligible = await this.membershipChecker.isMatchParticipantOrStaff(
            user.userId,
            channel.id,
          );
          if (!isEligible) {
            return {
              allowed: false,
              reason: 'NOT_MATCH_PARTICIPANT',
            };
          }
        }
        return { allowed: true };
      }

      case 'conversation': {
        // Thread/chat channel: only authorized thread members
        if (this.membershipChecker) {
          const isEligible = await this.membershipChecker.isConversationMember(
            user.userId,
            channel.id,
          );
          if (!isEligible) {
            return {
              allowed: false,
              reason: 'NOT_CONVERSATION_MEMBER',
            };
          }
        }
        return { allowed: true };
      }

      default: {
        return {
          allowed: false,
          reason: 'UNSUPPORTED_CHANNEL_TYPE',
        };
      }
    }
  }
}
