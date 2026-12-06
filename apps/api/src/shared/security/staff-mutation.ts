import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { LocalAuthService, hashToken } from '../../modules/identity/infrastructure/local-auth-service.js';
import type { Transaction, FoundationStore } from '../../infrastructure/persistence/foundation-store.js';
import { idempotencyKey } from '../validation/idempotency-key.js';

export async function staffMutation<T extends Record<string, unknown>>(
  auth: LocalAuthService, authorization: string | undefined, capability: string,
  command: string, key: string | undefined, input: unknown,
  work: (tx: Transaction, actor: string, store: FoundationStore, sid: string) => Promise<T>,
): Promise<T> {
  try { return await auth.withStaffActor(authorization, capability, async (tx, actor, store, sid) => {
    const result = await store.executeOnceWithin(tx, {
      actorId: actor, command, key: idempotencyKey(key), requestHash: hashToken(JSON.stringify(input)),
    }, async () => ({status:200, body:await work(tx, actor, store, sid)}));
    return result.body as T;
  }); } catch(error) {
    if((error as {code?:string}).code==='23505')throw new ConflictException('Resource already exists');
    if((error as {code?:string}).code==='23503')throw new NotFoundException('Referenced resource not found');
    throw error;
  }
}

export function strictFields(value: unknown, allowed: readonly string[], required: readonly string[] = []) {
  if(!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException();
  const body=value as Record<string, unknown>;
  if(Object.keys(body).some(key=>!allowed.includes(key))||required.some(key=>body[key]===undefined)) throw new BadRequestException();
  return body;
}
export function text(value: unknown, max=128): string {
  if(typeof value!=='string'||!value.trim()||value.length>max||/[\p{Cc}\p{Cs}]/u.test(value)) throw new BadRequestException();
  return value;
}
export function uuid(value: unknown): string {
  const id=text(value,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new BadRequestException();return id;
}
export function oneOf(value: unknown, values: readonly string[]): string {
  if(typeof value!=='string'||!values.includes(value)) throw new BadRequestException();return value;
}
export function boolean(value: unknown): boolean {
  if(typeof value!=='boolean') throw new BadRequestException();return value;
}
export function jsonObject(value: unknown): Record<string,unknown> {
  const obj=strictFields(value,Object.keys(value&&typeof value==='object'?value:{}));
  const serialized=JSON.stringify(obj);if(serialized.length>8192||/"(__proto__|constructor|prototype)"\s*:/.test(serialized)) throw new BadRequestException();return obj;
}
