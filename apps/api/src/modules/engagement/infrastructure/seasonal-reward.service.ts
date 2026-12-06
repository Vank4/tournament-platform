import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import type {
  EstimateSeasonFundDto,
  GrantSeasonRewardsDto,
  UserPrestigeSummary,
} from '../domain/seasonal-rewards.types.js';

@Injectable()
export class SeasonalRewardService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService) {}

  private async audit(
    tx: any,
    store: any,
    action: string,
    resourceType: string,
    resourceId: string,
    actorId: string,
    metadata: Record<string, unknown> = {},
  ) {
    if (store && typeof store.appendAudit === 'function') {
      await store.appendAudit(tx, {
        id: randomUUID(),
        actorId,
        action,
        resourceType,
        resourceId,
        correlationId: randomUUID(),
        metadata,
      });
    }
  }

  /**
   * Calculate and persist the estimated or reconciled Season Reward Fund (20% Eligible Net Platform Revenue).
   */
  async estimateOrReconcileFund(authorization: string | undefined, _dto: EstimateSeasonFundDto) {
    return this.auth.withStaffActor(authorization,'FINANCE', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Grant seasonal reward entitlements and prestige (VIP Frame, Title, Legacy Badge)
   * to Top 1-3 participants of all finalized rewarded leaderboards.
   */
  async grantSeasonRewards(authorization: string | undefined, _dto: GrantSeasonRewardsDto) {
    return this.auth.withStaffActor(authorization,'FINANCE', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Get user's active prestige profile (active frames, titles, permanent legacy badges).
   */
  async getUserPrestige(authorization: string | undefined, targetUserId?: string): Promise<UserPrestigeSummary> {
    return this.auth.withSessionActor(authorization, async (tx, actorId) => {
      const queryUserId = targetUserId ?? actorId;
      const now = new Date();

      // Active VIP frames (not expired and status is ACTIVE)
      const framesRes = await tx.query(
        `SELECT * FROM engagement.seasonal_frame_grant
         WHERE user_id = $1 AND status = 'ACTIVE' AND valid_until > $2
         ORDER BY created_at DESC;`,
        [queryUserId, now],
      );

      // Titles
      const titlesRes = await tx.query(
        `SELECT * FROM engagement.seasonal_title_grant
         WHERE user_id = $1
         ORDER BY created_at DESC;`,
        [queryUserId],
      );

      // Permanent legacy badges
      const badgesRes = await tx.query(
        `SELECT * FROM engagement.legacy_badge_grant
         WHERE user_id = $1
         ORDER BY created_at DESC;`,
        [queryUserId],
      );

      return {
        userId: queryUserId,
        activeFrames: framesRes.rows,
        titles: titlesRes.rows,
        legacyBadges: badgesRes.rows,
      };
    });
  }
}
