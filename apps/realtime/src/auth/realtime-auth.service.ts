import { Injectable, Optional, Inject } from '@nestjs/common';
import { jwtVerify } from 'jose';
import type { Socket } from 'socket.io';

export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
  username?: string;
}

export interface RealtimeTokenVerifier {
  verify(token: string): Promise<AuthenticatedUser | null>;
}

export const REALTIME_TOKEN_VERIFIER = 'REALTIME_TOKEN_VERIFIER';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RealtimeAuthService {
  constructor(
    @Optional()
    @Inject(REALTIME_TOKEN_VERIFIER)
    private readonly customVerifier?: RealtimeTokenVerifier,
  ) {}

  /**
   * Extracts token from socket handshake auth, headers, or query parameters.
   */
  extractToken(client: Partial<Socket>): string | null {
    const handshake = client.handshake;
    if (!handshake) return null;

    // 1. Check handshake.auth.token
    if (handshake.auth && typeof handshake.auth.token === 'string' && handshake.auth.token.trim()) {
      const token = handshake.auth.token.trim();
      return token.startsWith('Bearer ') ? token.slice(7).trim() : token;
    }

    // 2. Check Authorization header
    const authHeader = handshake.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      const trimmed = authHeader.trim();
      if (trimmed.startsWith('Bearer ')) {
        const token = trimmed.slice(7).trim();
        if (token) return token;
      }
    }

    // 3. Check query parameter 'token'
    const queryToken = handshake.query?.token;
    if (typeof queryToken === 'string' && queryToken.trim()) {
      const token = queryToken.trim();
      return token.startsWith('Bearer ') ? token.slice(7).trim() : token;
    }

    return null;
  }

  /**
   * Authenticates socket client.
   * Fails closed by returning null if token is missing, invalid, or forged.
   */
  async authenticateSocket(client: Partial<Socket>): Promise<AuthenticatedUser | null> {
    const token = this.extractToken(client);
    if (!token) {
      return null;
    }

    // Use custom verifier if provided (e.g. for testing or external provider)
    if (this.customVerifier) {
      return await this.customVerifier.verify(token);
    }

    // Default verify using AUTH_LOCAL_SIGNING_KEY and jose
    const signingKeyHex = process.env.AUTH_LOCAL_SIGNING_KEY;
    if (!signingKeyHex || signingKeyHex.length < 64) {
      // If no valid signing key configured, fail closed
      return null;
    }

    try {
      const keyBytes = Buffer.from(signingKeyHex, 'hex');
      const { payload } = await jwtVerify(token, keyBytes, {
        algorithms: ['HS256'],
        issuer: 'tournament-local',
        audience: 'tournament-player',
        requiredClaims: ['exp', 'iat', 'sub', 'sid'],
      });

      if (payload.kind !== 'access') {
        return null;
      }

      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const sid = typeof payload.sid === 'string' ? payload.sid : '';

      if (!UUID_REGEX.test(sub) || !UUID_REGEX.test(sid)) {
        return null;
      }

      return {
        userId: sub.toLowerCase(),
        sessionId: sid.toLowerCase(),
        username: typeof payload.username === 'string' ? payload.username : undefined,
      };
    } catch {
      // Token expired, signature mismatch, malformed payload -> fail closed
      return null;
    }
  }
}
