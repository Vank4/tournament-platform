export type StatSubjectType = 'PLAYER' | 'COMMUNITY_TEAM';

export type StatMetric =
  | 'MATCH_WIN'
  | 'MATCH_LOSS'
  | 'MATCH_DRAW'
  | 'TOURNAMENT_CHAMPIONSHIP'
  | 'TOURNAMENT_PARTICIPATION'
  | 'FIRST_PLACE'
  | 'PLACEMENT'
  | 'SEASON_POINTS';

export type StatSourceType = 'MATCH_RESULT' | 'TOURNAMENT_RESULT' | 'MANUAL_COMPENSATION' | 'REVERSAL';

export interface RecordMatchOutcomeDto {
  seasonId: string;
  matchId: string;
  gameId: string;
  gameModeId?: string;
  winnerSubjectId?: string;
  loserSubjectId?: string;
  isDraw?: boolean;
  subjectType?: StatSubjectType;
}

export interface RecordTournamentOutcomeDto {
  seasonId: string;
  tournamentInstanceId: string;
  gameId: string;
  gameModeId?: string;
  championSubjectId: string;
  subjectType?: StatSubjectType;
}

export interface CompensateStatDto {
  transactionId: string;
  reason: string;
}

export interface CompetitiveStatisticRecord {
  id: string;
  season_id: string;
  subject_type: StatSubjectType;
  subject_id: string;
  game_id: string;
  game_mode_id: string | null;
  matches_played: number;
  matches_won: number;
  matches_lost: number;
  matches_drawn: number;
  win_rate_bp: number;
  current_win_streak: number;
  max_win_streak: number;
  tournaments_played: number;
  championships: number;
  season_points: number;
  updated_at: string;
}
