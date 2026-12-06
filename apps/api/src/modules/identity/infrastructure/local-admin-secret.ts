import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { validateLocalAuth } from './local-auth-service.js';

function key() {
  validateLocalAuth(process.env);
  if (process.env.AUTH_LOCAL_ENABLED !== 'true') throw new Error('Local Admin disabled');
  return Buffer.from(hkdfSync('sha256', Buffer.from(process.env.AUTH_LOCAL_SIGNING_KEY!, 'hex'),
    Buffer.alloc(0), 'tournament-local-admin-totp-v1', 32));
}
export function encryptAdminSecret(secret: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(b => b.toString('hex')).join('.');
}
export function decryptAdminSecret(value: string, userId: string): string {
  const parts = value.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted secret');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(parts[0]!, 'hex'));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(parts[1]!, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(parts[2]!, 'hex')),decipher.final()]).toString('utf8');
}
