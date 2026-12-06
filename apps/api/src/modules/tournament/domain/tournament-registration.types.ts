import { BadRequestException } from '@nestjs/common';

export type TeamAccessType = 'OPEN' | 'PASSWORD_PROTECTED';
export type TeamStatus = 'FORMING' | 'READY' | 'ACTION_REQUIRED' | 'LOCKED' | 'EXPIRED' | 'CANCELLED';
export type TeamMemberRole = 'CAPTAIN' | 'MEMBER';
export type TeamMemberState = 'ACTIVE' | 'LEFT' | 'REMOVED';
export type HoldStatus = 'HELD' | 'RELEASED' | 'CAPTURED';

export interface CreateTeamDto {
  name: string;
  access_type: TeamAccessType;
  password?: string;
}

export interface JoinTeamDto {
  password?: string;
}

export function validateTeamName(name: unknown): string {
  if (typeof name !== 'string') throw new BadRequestException('Team name must be a string');
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 32) throw new BadRequestException('Team name must be between 2 and 32 characters');
  if (!/^[A-Za-z0-9_ -]{2,32}$/.test(trimmed)) throw new BadRequestException('Team name contains invalid characters');
  return trimmed;
}

export function validateAccessType(accessType: unknown): TeamAccessType {
  if (accessType === undefined || accessType === null || accessType === 'OPEN') return 'OPEN';
  if (accessType === 'PASSWORD_PROTECTED') return 'PASSWORD_PROTECTED';
  throw new BadRequestException('Invalid team access type');
}

export function validateTeamPassword(password: unknown, accessType: TeamAccessType): string | undefined {
  if (accessType === 'OPEN') return undefined;
  if (typeof password !== 'string' || password.length < 4 || password.length > 64) {
    throw new BadRequestException('Password required for password-protected team (4-64 characters)');
  }
  return password;
}

export function parseCreateTeamBody(body: unknown): CreateTeamDto {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid body');
  const record = body as Record<string, unknown>;
  const name = validateTeamName(record.name);
  const access_type = validateAccessType(record.access_type);
  const password = validateTeamPassword(record.password, access_type);
  return { name, access_type, password };
}

export function parseJoinTeamBody(body: unknown): JoinTeamDto {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const record = body as Record<string, unknown>;
  const password = typeof record.password === 'string' ? record.password : undefined;
  return { password };
}
