/**
 * @tournament/event-contracts
 * Standard Realtime & Outbox Event Contracts per Tournament Platform v2.5 Specification
 */

export interface EventEnvelope<T = unknown> {
  event_id: string;
  event_type: string;
  event_version: number;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_version: number;
  occurred_at: string;
  correlation_id: string;
  data: T;
}

export type RealtimeChannelType = 'user' | 'tournament' | 'match' | 'conversation';

export interface ParsedRealtimeChannel {
  type: RealtimeChannelType;
  id: string;
  raw: string;
}

export interface RealtimeSubscriptionAck {
  success: boolean;
  channel?: string;
  error?: string;
  reason?: string;
}

export interface RealtimeGapDetectedPayload {
  aggregate_type: string;
  aggregate_id: string;
  last_applied_version: number;
  received_version: number;
  refetch_required: true;
}

// Canonical Event Types per System Spec v2.5 Section 24 & Section 25
export const EventTypes = {
  // Tournament lifecycle
  TOURNAMENT_STATE_CHANGED: 'TOURNAMENT_STATE_CHANGED',
  BRACKET_UPDATED: 'BRACKET_UPDATED',
  REGISTRATION_PHASE_CHANGED: 'REGISTRATION_PHASE_CHANGED',
  TOURNAMENT_CANCELLED: 'TOURNAMENT_CANCELLED',

  // Match room & Results
  MATCH_STATE_CHANGED: 'MATCH_STATE_CHANGED',
  MATCH_READY_CONFIRMED: 'MATCH_READY_CONFIRMED',
  LOBBY_UPDATED: 'LOBBY_UPDATED',
  MATCH_RESULT_PROVISIONAL: 'MATCH_RESULT_PROVISIONAL',
  DISPUTE_OPENED: 'DISPUTE_OPENED',
  DISPUTE_RESOLVED: 'DISPUTE_RESOLVED',
  MATCH_FINALIZED: 'MATCH_FINALIZED',

  // Teams & Roster
  TEAM_CREATED: 'TEAM_CREATED',
  TEAM_MEMBER_JOINED: 'TEAM_MEMBER_JOINED',
  TEAM_MEMBER_TRANSFERRED: 'TEAM_MEMBER_TRANSFERRED',
  TEAM_CAPTAIN_CHANGED: 'TEAM_CAPTAIN_CHANGED',
  TEAM_STATE_CHANGED: 'TEAM_STATE_CHANGED',
  TEAM_EXPIRED: 'TEAM_EXPIRED',

  // User & Wallet
  NOTIFICATION_CREATED: 'NOTIFICATION_CREATED',
  WALLET_UPDATED: 'WALLET_UPDATED',
  SANCTION_UPDATED: 'SANCTION_UPDATED',
  EVENT_PROGRESS_UPDATED: 'EVENT_PROGRESS_UPDATED',
  RESTRICTION_UPDATED: 'RESTRICTION_UPDATED',

  // Readiness & Check-in
  READINESS_WINDOW_OPENED: 'READINESS_WINDOW_OPENED',
  READINESS_CONFIRMED: 'READINESS_CONFIRMED',
  CHECKIN_OPENED: 'CHECKIN_OPENED',
  CHECKIN_CONFIRMED: 'CHECKIN_CONFIRMED',
  NO_SHOW_FORFEIT: 'NO_SHOW_FORFEIT',
} as const;

export type EventType = (typeof EventTypes)[keyof typeof EventTypes];
