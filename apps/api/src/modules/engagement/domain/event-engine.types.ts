export type EventTemplateCategory =
  | 'SEASONAL'
  | 'WEEKEND'
  | 'SPECIAL_TOURNAMENT'
  | 'COMMUNITY'
  | 'ONBOARDING';

export type EventCampaignStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'ENDED'
  | 'CANCELLED'
  | 'ARCHIVED';

export type EventCapability =
  | 'TOURNAMENT_COMPLETED'
  | 'TOURNAMENT_WON'
  | 'TOURNAMENT_PLACEMENT'
  | 'MATCH_WON'
  | 'CHECK_IN'
  | 'WIN_STREAK';

export type EventRewardType =
  | 'EVENT_POINTS'
  | 'SEASON_POINTS'
  | 'V_TOKEN'
  | 'TITLE'
  | 'BADGE'
  | 'TICKET'
  | 'FRAME';

export interface CreateEventTemplateDto {
  code: string;
  name: string;
  description?: string;
  category: EventTemplateCategory;
  defaultConfig?: Record<string, unknown>;
}

export interface EventObjectiveInput {
  capability: EventCapability;
  targetCount: number;
  parameters?: Record<string, unknown>;
}

export interface EventRewardInput {
  rewardType: EventRewardType;
  rewardValue: number;
  cosmeticKey?: string;
}

export interface CreateEventCampaignDto {
  templateId?: string;
  seasonId?: string;
  code: string;
  name: string;
  startsAt: string;
  endsAt: string;
  objectives: EventObjectiveInput[];
  rewards: EventRewardInput[];
}

export interface EvaluateEventProgressDto {
  userId: string;
  capability: EventCapability;
  sourceId: string;
  delta?: number;
  parameters?: Record<string, unknown>;
}

export interface EventCampaignRecord {
  id: string;
  template_id: string | null;
  season_id: string | null;
  code: string;
  name: string;
  status: EventCampaignStatus;
  starts_at: string;
  ends_at: string;
  created_at: string;
  updated_at: string;
}

export interface EventObjectiveRecord {
  id: string;
  campaign_id: string;
  capability: EventCapability;
  target_count: number;
  parameters: Record<string, unknown>;
  created_at: string;
}

export interface EventProgressRecord {
  id: string;
  campaign_id: string;
  objective_id: string;
  user_id: string;
  current_count: number;
  target_count: number;
  completed: boolean;
  completed_at: string | null;
  last_source_id: string | null;
  updated_at: string;
}

export interface EventRewardRecord {
  id: string;
  campaign_id: string;
  reward_type: EventRewardType;
  reward_value: number;
  cosmetic_key: string | null;
  created_at: string;
}
