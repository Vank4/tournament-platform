export interface RealtimeEnvelope<T = unknown> {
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

export type ChannelType = 'user' | 'tournament' | 'match' | 'conversation';

export interface ParsedChannel {
  type: ChannelType;
  id: string;
  raw: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates and parses a raw channel string into typed components.
 * Format: {type}:{uuid}
 * E.g.: user:550e8400-e29b-41d4-a716-446655440000
 */
export function parseChannel(rawChannel: string): ParsedChannel | null {
  if (!rawChannel || typeof rawChannel !== 'string') return null;
  const parts = rawChannel.trim().split(':');
  if (parts.length !== 2) return null;
  const typeStr = parts[0]?.toLowerCase();
  const idStr = parts[1]?.toLowerCase();
  if (!typeStr || !idStr) return null;

  if (!['user', 'tournament', 'match', 'conversation'].includes(typeStr)) {
    return null;
  }

  if (!UUID_REGEX.test(idStr)) {
    return null;
  }

  return {
    type: typeStr as ChannelType,
    id: idStr,
    raw: `${typeStr}:${idStr}`,
  };
}

/**
 * Sanitizes realtime payload to protect sensitive credentials (e.g. lobby secrets)
 * from leaking to broadcast/tournament-wide channels.
 * Per System Spec v2.5 Section 24.2 / Section 25.
 */
export function sanitizeRealtimePayload<T = unknown>(
  channelType: ChannelType,
  payload: T,
): T {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return payload;
  }

  // If broadcasted to public tournament channel, filter out lobby secrets or private credentials
  if (channelType === 'tournament') {
    const sanitized = { ...(payload as Record<string, unknown>) };
    delete sanitized.lobby_secret;
    delete sanitized.lobby_password;
    delete sanitized.room_credentials;
    delete sanitized.evidence_raw_bytes;
    delete sanitized.private_token;
    return sanitized as T;
  }

  return payload;
}
