export type LeaderboardParticipantType = 'PLAYER' | 'COMMUNITY_TEAM';

export type LeaderboardPrimaryMetric =
  | 'MATCH_WINS'
  | 'MAX_WIN_STREAK'
  | 'CHAMPIONSHIPS'
  | 'WIN_RATE'
  | 'SEASON_POINTS';

export interface CreateLeaderboardDefinitionDto {
  seasonId: string;
  boardKey: string;
  displayName: string;
  gameId: string;
  gameModeId?: string;
  participantType: LeaderboardParticipantType;
  primaryMetric: LeaderboardPrimaryMetric;
  minimumMatches?: number;
  rewarded?: boolean;
}

export interface LeaderboardDefinitionRecord {
  id: string;
  season_id: string;
  board_key: string;
  display_name: string;
  game_id: string;
  game_mode_id: string | null;
  participant_type: LeaderboardParticipantType;
  primary_metric: LeaderboardPrimaryMetric;
  minimum_matches: number;
  rewarded: boolean;
  created_at: string;
}

export interface LeaderboardEntryRecord {
  id: string;
  leaderboard_id: string;
  subject_id: string;
  subject_name: string;
  rank: number;
  metric_value: number;
  secondary_metric_value: number;
  updated_at: string;
}
