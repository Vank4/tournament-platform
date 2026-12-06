export type SeasonRewardFundStatus =
  | 'ESTIMATED'
  | 'RECONCILED'
  | 'ALLOCATED'
  | 'PAID';

export type SeasonalRewardEntitlementStatus =
  | 'ENTITLED'
  | 'TAX_ASSESSED'
  | 'PAID'
  | 'FORFEITED';

export interface SeasonRewardFundRecord {
  id: string;
  season_id: string;
  eligible_net_platform_revenue: string;
  fund_rate_bp: number;
  total_fund_amount: string;
  status: SeasonRewardFundStatus;
  allocated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SeasonalRewardEntitlementRecord {
  id: string;
  season_id: string;
  leaderboard_id: string;
  user_id: string;
  rank: number;
  percentage_share: number;
  amount: string;
  status: SeasonalRewardEntitlementStatus;
  ledger_transaction_id: string | null;
  created_at: string;
}

export interface SeasonalFrameGrantRecord {
  id: string;
  season_id: string;
  user_id: string;
  rank: number;
  frame_key: string;
  valid_until: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
  created_at: string;
}

export interface SeasonalTitleGrantRecord {
  id: string;
  season_id: string;
  user_id: string;
  leaderboard_id: string;
  rank: number;
  title_key: string;
  display_name: string;
  created_at: string;
}

export interface LegacyBadgeGrantRecord {
  id: string;
  season_id: string;
  user_id: string;
  badge_key: string;
  display_name: string;
  metadata: Record<string, unknown>;
  is_permanent: boolean;
  created_at: string;
}

export interface UserPrestigeSummary {
  userId: string;
  activeFrames: SeasonalFrameGrantRecord[];
  titles: SeasonalTitleGrantRecord[];
  legacyBadges: LegacyBadgeGrantRecord[];
}

export interface EstimateSeasonFundDto {
  seasonId: string;
  platformRevenueOverride?: string;
}

export interface GrantSeasonRewardsDto {
  seasonId: string;
}
