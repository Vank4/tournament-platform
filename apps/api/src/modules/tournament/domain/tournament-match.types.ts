import { BadRequestException } from '@nestjs/common';

export type TournamentFormat = 'SINGLE_ELIMINATION' | 'SWISS' | 'FREE_FOR_ALL';
export type MatchFormat = 'BO1' | 'BO3' | 'BO5' | 'BO7';
export type MatchState =
  | 'PENDING'
  | 'SCHEDULED'
  | 'READY'
  | 'IN_PROGRESS'
  | 'RESULT_PENDING'
  | 'PROVISIONAL'
  | 'FINAL'
  | 'COMPLETED'
  | 'DISPUTED'
  | 'CANCELLED';

export type ParticipantSourceType =
  | 'DIRECT_ENTRY'
  | 'MATCH_RESULT_WINNER'
  | 'MATCH_RESULT_LOSER';

export type MatchParticipantResult = 'WIN' | 'LOSS' | 'DRAW' | 'FORFEIT' | 'NO_SHOW';

export type EntryCheckInStatus = 'PENDING' | 'CHECKED_IN' | 'NO_SHOW' | 'EXEMPT';

export interface MatchNode {
  id: string;
  tournamentInstanceId: string;
  matchNo: number;
  round: number;
  roundName: string;
  format: MatchFormat;
  state: MatchState;
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  scheduledAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
  participants: MatchParticipantInfo[];
}

export interface MatchParticipantInfo {
  id: string;
  slot: string;
  entryId?: string;
  teamName?: string;
  seedNumber?: number;
  sourceType: ParticipantSourceType;
  sourceMatchId?: string;
  score: number;
  result?: MatchParticipantResult;
  placement?: number;
}

export interface BracketView {
  tournamentInstanceId: string;
  instanceNo: number;
  instanceStatus: string;
  format: TournamentFormat;
  totalRounds: number;
  rounds: {
    round: number;
    roundName: string;
    matches: MatchNode[];
  }[];
}

export interface CheckInResult {
  entryId: string;
  memberUserId: string;
  memberCheckedInAt: Date;
  entryStatus: string;
  entryCheckInStatus: EntryCheckInStatus;
  checkedInMembersCount: number;
  requiredMembersCount: number;
  isEntryFullyCheckedIn: boolean;
}

export interface FinalizeCheckInResult {
  instanceId: string;
  totalEntries: number;
  checkedInEntries: number;
  noShowEntries: number;
  bracketGenerated: boolean;
  totalMatchesGenerated: number;
  nextState: string;
}

export type HostType = 'CAPTAIN_A' | 'CAPTAIN_B' | 'OPERATOR' | 'PLATFORM';
export type ResultDecidedBy = 'MUTUAL_SUBMISSION' | 'OPERATOR_DECISION' | 'FORFEIT' | 'ADMIN_INTERVENTION';
export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED';

export interface RoomDetails {
  matchId: string;
  tournamentInstanceId: string;
  matchNo: number;
  customRoomId?: string;
  customRoomPassword?: string;
  hostType: HostType;
  hostUserId?: string;
  hostUserName?: string;
}

export interface UpdateRoomCredentialsBody {
  custom_room_id?: string;
  custom_room_password?: string;
  host_type?: HostType;
}

export interface SubmitResultBody {
  claimed_winner_entry_id: string;
  score_a: number;
  score_b: number;
  evidence_urls?: string[];
  notes?: string;
}

export interface OpenDisputeBody {
  reason: string;
  evidence_urls?: string[];
}

export interface ResolveDisputeBody {
  winner_entry_id: string;
  score_a: number;
  score_b: number;
  resolution_notes: string;
  immediate_final?: boolean;
}

export interface ResultSubmissionResponse {
  submissionId: string;
  matchId: string;
  submitterUserId: string;
  matchState: MatchState;
  isMatching: boolean;
  disputeClosesAt?: Date;
  resultId?: string;
}

export interface FinalizeMatchResultResponse {
  matchId: string;
  resultId: string;
  matchState: 'FINAL';
  winnerEntryId: string;
  loserEntryId?: string;
  scoreA: number;
  scoreB: number;
  bracketAdvanced: boolean;
  nextMatchId?: string;
  nextMatchSlot?: 'A' | 'B';
  nextMatchState?: MatchState;
}

export function validateTournamentFormat(format: string): TournamentFormat {
  if (format === 'SINGLE_ELIMINATION' || format === 'SWISS' || format === 'FREE_FOR_ALL') {
    return format;
  }
  throw new BadRequestException(`Unsupported tournament format: ${format}`);
}

export function parseSubmitResultBody(body: unknown): SubmitResultBody {
  if (!body || typeof body !== 'object') {
    throw new BadRequestException('Request body must be a valid JSON object');
  }
  const b = body as Record<string, unknown>;
  if (!b.claimed_winner_entry_id || typeof b.claimed_winner_entry_id !== 'string') {
    throw new BadRequestException('claimed_winner_entry_id is required');
  }
  const scoreA = Number(b.score_a);
  const scoreB = Number(b.score_b);
  if (isNaN(scoreA) || scoreA < 0 || isNaN(scoreB) || scoreB < 0) {
    throw new BadRequestException('score_a and score_b must be non-negative integers');
  }
  const evidence = Array.isArray(b.evidence_urls)
    ? b.evidence_urls.filter((u): u is string => typeof u === 'string')
    : [];
  const notes = typeof b.notes === 'string' ? b.notes.slice(0, 500) : undefined;
  return {
    claimed_winner_entry_id: b.claimed_winner_entry_id,
    score_a: Math.floor(scoreA),
    score_b: Math.floor(scoreB),
    evidence_urls: evidence,
    notes,
  };
}

export function parseOpenDisputeBody(body: unknown): OpenDisputeBody {
  if (!body || typeof body !== 'object') {
    throw new BadRequestException('Request body must be a valid JSON object');
  }
  const b = body as Record<string, unknown>;
  if (!b.reason || typeof b.reason !== 'string' || b.reason.trim().length < 5) {
    throw new BadRequestException('reason is required and must be at least 5 characters');
  }
  const evidence = Array.isArray(b.evidence_urls)
    ? b.evidence_urls.filter((u): u is string => typeof u === 'string')
    : [];
  return {
    reason: b.reason.trim().slice(0, 1000),
    evidence_urls: evidence,
  };
}

