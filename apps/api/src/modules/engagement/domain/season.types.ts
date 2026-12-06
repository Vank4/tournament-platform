export type SeasonStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'CLOSING'
  | 'LEADERBOARD_FROZEN'
  | 'FINALIZED'
  | 'REWARDED'
  | 'ARCHIVED';

export interface CreateSeasonDto {
  code: string;
  name: string;
  startsAt: string;
  endsAt: string;
  rewardPolicyVersion?: string;
}

export interface SeasonRecord {
  id: string;
  code: string;
  name: string;
  status: SeasonStatus;
  starts_at: string;
  ends_at: string;
  reward_policy_version: string;
  created_at: string;
  updated_at: string;
}
