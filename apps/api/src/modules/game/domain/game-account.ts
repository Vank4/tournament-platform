export type IdentifierKind = 'DECIMAL' | 'ASCII_TOKEN';
export type GameAccountErrorKind = 'INVALID_IGN' | 'INVALID_IDENTIFIER' | 'CONFIG_UNAVAILABLE' | 'UID_CONFLICT' | 'REVISION_CONFLICT' | 'NOT_FOUND';
export class GameAccountError extends Error {
  constructor(readonly kind: GameAccountErrorKind) { super(kind); }
}
export function normalizeIgn(value: string): string {
  const ign = value.normalize('NFC').trim();
  if ([...ign].length<1 || [...ign].length>64 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(ign)) throw new GameAccountError('INVALID_IGN');
  return ign;
}
export function assertGameUid(uid: string, kind: IdentifierKind): void {
  const expression = kind==='DECIMAL' ? /^[0-9]{1,32}$/ : kind==='ASCII_TOKEN' ? /^[A-Za-z0-9_-]{1,128}$/ : undefined;
  if (!expression || !expression.test(uid)) throw new GameAccountError('INVALID_IDENTIFIER');
}
export interface GameAccount {
  id:string; ownerId:string; gameId:string; server:string; uid:string; ign:string;
  revision:number; policyVersion:string; createdAt:Date; updatedAt:Date;
}
