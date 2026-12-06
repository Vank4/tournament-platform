import { Injectable, NotFoundException, BadRequestException, ForbiddenException, ServiceUnavailableException, OnModuleDestroy } from '@nestjs/common';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import pg from 'pg';
import * as argon2 from 'argon2';
import { SignJWT, jwtVerify } from 'jose';
import nodemailer from 'nodemailer';
import { createClient } from 'redis';
import { FoundationStore, type Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import { canonicalEmail } from '../domain/canonical-email.js';

export const hashToken = (value: string): string => createHash('sha256').update(value).digest('hex');
const opaque = () => randomBytes(32).toString('hex');
const passwordOptions = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;
type User = { id: string; email: string; username: string; email_verified_at: Date | null; status: string };
export interface SessionTelemetry {
  ipAddress?: string;
  deviceName?: string;
  userAgent?: string;
}

export function validateLocalAuth(env: NodeJS.ProcessEnv): void {
  if (env.AUTH_LOCAL_ENABLED !== 'true') return;
  if (!['development', 'test'].includes(env.NODE_ENV ?? '')) throw new Error('Local Auth requires development/test mode');
  if (!/^[a-f0-9]{64}$/.test(env.AUTH_LOCAL_SIGNING_KEY ?? '')) throw new Error('Local Auth requires a random 32-byte signing key');
}

@Injectable()
export class LocalAuthService implements OnModuleDestroy {
  private pool?: pg.Pool;
  private redis?: ReturnType<typeof createClient>;
  private dummyHash?: Promise<string>;
  private redisConnection?: Promise<unknown>;

  private enabled(): void {
    if (process.env.AUTH_LOCAL_ENABLED !== 'true') throw new NotFoundException();
    validateLocalAuth(process.env);
  }
  private database(): pg.Pool {
    this.enabled();
    return this.pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8,
      connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  }
  private transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return new FoundationStore(this.database()).transaction(work);
  }
  private key(): Uint8Array { return Buffer.from(process.env.AUTH_LOCAL_SIGNING_KEY!, 'hex'); }
  private invalid(): never { throw new ApplicationError('AUTH_INVALID_TOKEN'); }
  private eligible(user: User): void {
    if (user.status === 'PERMANENTLY_BANNED') throw new ApplicationError('ACCOUNT_BANNED');
    if (user.status === 'TEMPORARILY_SUSPENDED') throw new ApplicationError('ACCOUNT_SUSPENDED');
    if (!user.email_verified_at) throw new ApplicationError('EMAIL_NOT_VERIFIED');
  }
  private profile(user: User) {
    return { id: user.id, email: user.email, username: user.username,
      email_verified: !!user.email_verified_at, account_status: user.status };
  }
  private async audit(tx: Transaction, user: string, action: string, resource: string, correlation: string): Promise<void> {
    await new FoundationStore(this.database()).appendAudit(tx, { id: randomUUID(), actorId: user,
      action, resourceType: 'IDENTITY', resourceId: resource, correlationId: correlation, metadata: {} });
  }
  private async tokens(user: string, session: string, refresh: string) {
    const access = await new SignJWT({ sid: session, kind: 'access' }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('tournament-local').setAudience('tournament-player').setSubject(user)
      .setIssuedAt().setExpirationTime('15m').sign(this.key());
    return { access_token: access, refresh_token: refresh, token_type: 'Bearer', expires_in: 900 };
  }

  async limit(action: string, ip: string): Promise<void> {
    this.enabled();
    if (!this.redis) {
      this.redis = createClient({ url: process.env.REDIS_URL,
        socket: { connectTimeout: 2000, reconnectStrategy: false } });
      this.redis.on('error', () => {});
    }
    try {
      if (!this.redis.isOpen) this.redisConnection ??= this.redis.connect().finally(() => { this.redisConnection = undefined; });
      if (this.redisConnection) await this.redisConnection;
      const result = await this.redis.withAbortSignal(AbortSignal.timeout(3000)).eval(`local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n`,
        { keys: [`tournament:local-auth:${action}:${hashToken(ip)}`], arguments: [] });
      const limit = ['register', 'resend', 'admin-mfa','operator-reviewer-mfa'].includes(action) ? 5 : 20;
      if (Number(result) > limit) throw new ApplicationError('AUTH_RATE_LIMITED');
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw new ServiceUnavailableException('Authentication dependency unavailable');
    }
  }

  private async sendVerification(email: string, token: string): Promise<void> {
    // Hard-coded loopback SMTP capture. No real provider/relay and no token logging.
    const transport = nodemailer.createTransport({ host: '127.0.0.1', port: 1025, secure: false,
      connectionTimeout: 3000, greetingTimeout: 3000, socketTimeout: 5000 });
    try {
      await transport.sendMail({ from: 'Tournament Local <no-reply@tournament.local>', to: email,
        subject: 'Tournament — local email verification',
        text: `Local development only. Verification token (expires in 30 minutes):\n${token}\nSubmit in the POST /api/v1/auth/verify-email body. Never share this token.` });
    } catch { throw new ServiceUnavailableException('Local mailbox unavailable; retry verification delivery'); }
    finally { transport.close(); }
  }

  async register(email: string, username: string, password: string, correlation: string) {
    const canonical = canonicalEmail(email);
    const passwordHash = await argon2.hash(password, passwordOptions);
    const token = opaque();
    let user: User;
    try {
      user = await this.transaction(async (tx) => {
        const id = randomUUID();
        const result = await tx.query<User>(`INSERT INTO identity.user_account
          (id,canonical_email,email,username,status) VALUES ($1,$2,$3,$4,'ACTIVE') RETURNING *`,
        [id, canonical, email.trim(), username]);
        await tx.query('INSERT INTO identity.credential(user_id,password_hash) VALUES ($1,$2)', [id, passwordHash]);
        await tx.query(`INSERT INTO identity.email_verification(token_hash,user_id,expires_at)
          VALUES ($1,$2,now()+interval '30 minutes')`, [hashToken(token), id]);
        await this.audit(tx, id, 'LOCAL_USER_REGISTERED', id, correlation);
        return result.rows[0]!;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ApplicationError('ACCOUNT_EMAIL_ALREADY_EXISTS');
      throw error;
    }
    // Delivery failure never loses the account: resend can replace its token.
    await this.sendVerification(user.email, token);
    return this.profile(user);
  }

  async resend(email: string, correlation: string) {
    const token = opaque();
    const address = await this.transaction(async (tx) => {
      const result = await tx.query<User>('SELECT * FROM identity.user_account WHERE canonical_email=$1 FOR UPDATE', [canonicalEmail(email)]);
      const user = result.rows[0];
      if (!user || user.email_verified_at || user.status !== 'ACTIVE') return undefined;
      await tx.query('UPDATE identity.email_verification SET consumed_at=now() WHERE user_id=$1 AND consumed_at IS NULL', [user.id]);
      await tx.query(`INSERT INTO identity.email_verification(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '30 minutes')`, [hashToken(token), user.id]);
      await this.audit(tx, user.id, 'LOCAL_VERIFICATION_RESENT', user.id, correlation);
      return user.email;
    });
    if (address) await this.sendVerification(address, token);
    return { status: 'accepted' };
  }

  async verify(token: string, correlation: string) {
    return this.transaction(async (tx) => {
      const lookup = await tx.query<{ user_id: string }>('SELECT user_id FROM identity.email_verification WHERE token_hash=$1', [hashToken(token)]);
      if (!lookup.rows[0]) this.invalid();
      const userResult = await tx.query<User>('SELECT * FROM identity.user_account WHERE id=$1 FOR UPDATE', [lookup.rows[0]!.user_id]);
      const user = userResult.rows[0]!;
      if (user.status === 'PERMANENTLY_BANNED') throw new ApplicationError('ACCOUNT_BANNED');
      if (user.status === 'TEMPORARILY_SUSPENDED') throw new ApplicationError('ACCOUNT_SUSPENDED');
      const consumed = await tx.query(`UPDATE identity.email_verification SET consumed_at=now()
        WHERE token_hash=$1 AND consumed_at IS NULL AND expires_at>now() RETURNING user_id`, [hashToken(token)]);
      if (!consumed.rowCount) this.invalid();
      const updated = await tx.query<User>(`UPDATE identity.user_account SET email_verified_at=COALESCE(email_verified_at,now()),version=version+1 WHERE id=$1 RETURNING *`, [user.id]);
      await this.audit(tx, user.id, 'LOCAL_EMAIL_VERIFIED', user.id, correlation);
      return this.profile(updated.rows[0]!);
    });
  }

  async login(email: string, password: string, correlation: string, telemetry?: SessionTelemetry) {
    const pool = this.database();
    const lookup = await pool.query<{ id: string; password_hash: string }>(`SELECT u.id,c.password_hash FROM identity.user_account u
      JOIN identity.credential c ON c.user_id=u.id WHERE canonical_email=$1`, [canonicalEmail(email)]);
    const row = lookup.rows[0];
    const dummy = await (this.dummyHash ??= argon2.hash(opaque(), passwordOptions));
    const valid = await argon2.verify(row?.password_hash ?? dummy, password);
    if (!row || !valid) this.invalid();
    const refresh = opaque();
    return this.transaction(async (tx) => {
      const user = (await tx.query<User>('SELECT * FROM identity.user_account WHERE id=$1 FOR UPDATE', [row!.id])).rows[0]!;
      this.eligible(user);
      const session = randomUUID();
      await tx.query('SAVEPOINT session_telemetry_sp');
      try {
        await tx.query(
          `INSERT INTO identity.session(id,user_id,expires_at,ip_address,device_name,user_agent,last_seen_at)
           VALUES ($1,$2,now()+interval '30 days',$3,$4,$5,clock_timestamp())`,
          [session, user.id, telemetry?.ipAddress ?? null, telemetry?.deviceName ?? null, telemetry?.userAgent ?? null],
        );
        await tx.query('RELEASE SAVEPOINT session_telemetry_sp');
      } catch {
        await tx.query('ROLLBACK TO SAVEPOINT session_telemetry_sp');
        await tx.query(`INSERT INTO identity.session(id,user_id,expires_at) VALUES ($1,$2,now()+interval '30 days')`, [session, user.id]);
      }
      await tx.query('INSERT INTO identity.refresh_token(token_hash,session_id) VALUES ($1,$2)', [hashToken(refresh), session]);
      await this.audit(tx, user.id, 'LOCAL_SESSION_CREATED', session, correlation);
      return this.tokens(user.id, session, refresh);
    });
  }

  async refresh(token: string, correlation: string, telemetry?: SessionTelemetry) {
    const result = await this.transaction(async (tx) => {
      const lookup = await tx.query<{ user_id: string; session_id: string }>(`SELECT s.user_id,r.session_id
        FROM identity.refresh_token r JOIN identity.session s ON s.id=r.session_id WHERE r.token_hash=$1`, [hashToken(token)]);
      if (!lookup.rows[0]) this.invalid();
      const { user_id: userId, session_id: sid } = lookup.rows[0]!;
      const user = (await tx.query<User>('SELECT * FROM identity.user_account WHERE id=$1 FOR UPDATE', [userId])).rows[0]!;
      const session = (await tx.query<{ revoked_at: Date | null; alive: boolean }>('SELECT revoked_at,expires_at>now() AS alive FROM identity.session WHERE id=$1 FOR UPDATE', [sid])).rows[0]!;
      const previous = (await tx.query<{ consumed_at: Date | null }>('SELECT consumed_at FROM identity.refresh_token WHERE token_hash=$1 FOR UPDATE', [hashToken(token)])).rows[0]!;
      if (previous.consumed_at) {
        await tx.query('UPDATE identity.session SET revoked_at=COALESCE(revoked_at,now()) WHERE id=$1', [sid]);
        await this.audit(tx, userId, 'LOCAL_REFRESH_REUSE_REVOKED', sid, correlation);
        return null; // Commit revocation before reporting failure.
      }
      if (session.revoked_at || !session.alive) this.invalid();
      this.eligible(user);
      const next = opaque();
      await tx.query('UPDATE identity.refresh_token SET consumed_at=now() WHERE token_hash=$1', [hashToken(token)]);
      await tx.query('INSERT INTO identity.refresh_token(token_hash,session_id) VALUES ($1,$2)', [hashToken(next), sid]);
      if (telemetry) {
        await tx.query('SAVEPOINT session_refresh_telemetry_sp');
        try {
          await tx.query(
            `UPDATE identity.session
             SET ip_address = COALESCE($2, ip_address),
                 device_name = COALESCE($3, device_name),
                 user_agent = COALESCE($4, user_agent),
                 last_seen_at = clock_timestamp()
             WHERE id = $1`,
            [sid, telemetry.ipAddress ?? null, telemetry.deviceName ?? null, telemetry.userAgent ?? null],
          );
          await tx.query('RELEASE SAVEPOINT session_refresh_telemetry_sp');
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT session_refresh_telemetry_sp');
        }
      }
      await this.audit(tx, userId, 'LOCAL_SESSION_ROTATED', sid, correlation);
      return this.tokens(userId, sid, next);
    });
    if (!result) this.invalid();
    return result;
  }

  async updateMyProfile(authorization: string | undefined, body: Record<string, unknown>, correlation: string) {
    const dob = typeof body?.date_of_birth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date_of_birth)
      ? body.date_of_birth
      : undefined;
    const phone = typeof body?.phone === 'string' && /^[0-9+\-\s]{8,20}$/.test(body.phone.trim())
      ? body.phone.trim()
      : undefined;
    const publicHandle = typeof body?.public_handle === 'string' && /^[a-zA-Z0-9_]{3,24}$/.test(body.public_handle.trim())
      ? body.public_handle.trim()
      : undefined;
    const avatarUrl = typeof body?.avatar_url === 'string' && body.avatar_url.trim().length <= 500
      ? body.avatar_url.trim()
      : undefined;
    const bio = typeof body?.bio === 'string' && body.bio.trim().length <= 300
      ? body.bio.trim()
      : undefined;

    return this.withSessionActor(authorization, async (tx, actor, store) => {
      await tx.query(
        `UPDATE identity.user_account
         SET date_of_birth = COALESCE($2::date, date_of_birth),
             phone = COALESCE($3, phone),
             public_handle = COALESCE($4, public_handle),
             avatar_url = COALESCE($5, avatar_url),
             bio = COALESCE($6, bio),
             version = version + 1
         WHERE id = $1::uuid`,
        [actor, dob ?? null, phone ?? null, publicHandle ?? null, avatarUrl ?? null, bio ?? null],
      );
      await store.appendAudit(tx, {
        id: randomUUID(),
        actorId: actor,
        action: 'USER_PROFILE_UPDATED',
        resourceType: 'USER_ACCOUNT',
        resourceId: actor,
        correlationId: correlation,
        metadata: { hasDob: Boolean(dob), hasPhone: Boolean(phone), hasHandle: Boolean(publicHandle), hasBio: Boolean(bio) },
      });
      return { updated: true, userId: actor };
    });
  }

  async authenticate(authorization: string | undefined): Promise<{ user: User; session: string }> {
    this.enabled();
    if (!authorization?.startsWith('Bearer ') || authorization.length > 4096) this.invalid();
    let claims;
    try {
      claims = (await jwtVerify(authorization!.slice(7), this.key(), {
        algorithms: ['HS256'], issuer: 'tournament-local', audience: 'tournament-player', requiredClaims: ['exp','iat','sub','sid'],
      })).payload;
    } catch { this.invalid(); }
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (claims!.kind !== 'access' || typeof claims!.sid !== 'string' || !uuid.test(claims!.sid) || !uuid.test(claims!.sub!)) this.invalid();
    const user = (await this.database().query<User>(`SELECT u.* FROM identity.user_account u JOIN identity.session s ON s.user_id=u.id
      WHERE u.id=$1 AND s.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now()`, [claims!.sub, claims!.sid])).rows[0];
    if (!user) this.invalid();
    this.eligible(user!);
    return { user: user!, session: claims!.sid as string };
  }

  async me(authorization: string | undefined) { return this.profile((await this.authenticate(authorization)).user); }

  // Identity owns status interpretation. Called only inside its locked boundary.
  async requireActiveActor(tx: Transaction, actorId: string): Promise<void> {
    const row = await tx.query('SELECT 1 FROM identity.user_account WHERE id=$1 AND status=\'ACTIVE\'', [actorId]);
    if (!row.rowCount) throw new ApplicationError('ACTIVE_ACCOUNT_REQUIRED');
  }

  async requireVerifiedActiveActor(tx:Transaction,actorId:string):Promise<void> {
    const user=(await tx.query<User>('SELECT * FROM identity.user_account WHERE id=$1',[actorId])).rows[0];
    if(!user)this.invalid();this.eligible(user!);await this.requireActiveActor(tx,actorId);
  }
  async requireStaffWithin(tx:Transaction,actor:string,sid:string,capability:string):Promise<void>{
    await this.requireVerifiedActiveActor(tx,actor);
    const grant=await tx.query(`SELECT 1 FROM identity.local_staff WHERE user_id=$1 AND revoked_at IS NULL AND $2=ANY(capabilities) FOR SHARE`,[actor,capability]);
    const proof=await tx.query('SELECT 1 FROM identity.local_staff_session WHERE session_id=$1 AND verified_until>clock_timestamp()',[sid]);
    if(!grant.rowCount||!proof.rowCount)throw new ForbiddenException('Staff capability and fresh MFA required');
  }
  async staffCapabilitiesWithin(tx:Transaction,actor:string,sid:string,requiredAny:readonly string[]):Promise<string[]>{
    await this.requireVerifiedActiveActor(tx,actor);
    const grant=await tx.query<{capabilities:string[]}>(`SELECT capabilities FROM identity.local_staff WHERE user_id=$1 AND revoked_at IS NULL FOR SHARE`,[actor]);
    const proof=await tx.query('SELECT 1 FROM identity.local_staff_session WHERE session_id=$1 AND verified_until>clock_timestamp()',[sid]);
    const caps=grant.rows[0]?.capabilities??[];
    const matched=caps.filter(c=>requiredAny.includes(c));
    if(!grant.rowCount||!proof.rowCount||matched.length===0)throw new ForbiddenException('Staff capability and fresh MFA required');
    return caps;
  }
  withStaffActor<T>(authorization:string|undefined,capability:string,work:(tx:Transaction,actor:string,store:FoundationStore,sid:string)=>Promise<T>):Promise<T>{
    return this.withSessionActor(authorization,async(tx,actor,store,sid)=>{await this.requireStaffWithin(tx,actor,sid,capability);return work(tx,actor,store,sid);});
  }
  async displayNameWithin(tx:Transaction,userId:string):Promise<string|null>{return (await tx.query<{username:string}>('SELECT username FROM identity.user_account WHERE id=$1',[userId])).rows[0]?.username??null;}

  // Recheck and lock session/account in the same transaction as the protected work.
  // Lock order matches refresh/logout: user first, then session, then rule types.
  async withSessionActor<T>(authorization: string | undefined,
    work: (tx: Transaction, actorId: string, store: FoundationStore, sessionId: string) => Promise<T>): Promise<T> {
    return this.withSessionActors(authorization,[],work);
  }

  // Reviewer + target identities lock in UUID order, avoiding reciprocal review deadlocks.
  async withSessionActors<T>(authorization:string|undefined,additionalActorIds:readonly string[],
    work:(tx:Transaction,actorId:string,store:FoundationStore,sessionId:string)=>Promise<T>):Promise<T> {
    const actor = await this.authenticate(authorization);
    const store = new FoundationStore(this.database());
    return store.transaction(async (tx) => {
      let user:User|undefined;
      for(const id of [...new Set([actor.user.id,...additionalActorIds])].sort()) {
        const locked=(await tx.query<User>('SELECT * FROM identity.user_account WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(id===actor.user.id)user=locked;
      }
      const session = await tx.query(`SELECT id FROM identity.session WHERE id=$1 AND user_id=$2
        AND revoked_at IS NULL AND expires_at>clock_timestamp() FOR SHARE`, [actor.session, actor.user.id]);
      if (!user || !session.rowCount) this.invalid();
      this.eligible(user!);
      return work(tx, user!.id, store, actor.session);
    });
  }

  async withSystemTransaction<T>(work: (tx: Transaction, store: FoundationStore) => Promise<T>): Promise<T> {
    this.enabled();
    const store = new FoundationStore(this.database());
    return store.transaction((tx) => work(tx, store));
  }

  // Public Identity lock port for trusted worker lifecycle commands; never a user-ID HTTP bypass.
  async lockIdentitiesWithin(tx:Transaction,ids:readonly string[]):Promise<void>{
    for(const id of [...new Set(ids)].sort())if(!(await tx.query('SELECT id FROM identity.user_account WHERE id=$1 FOR UPDATE',[id])).rowCount)throw new ApplicationError('ROSTER_VALIDATION_REQUIRED');
  }

  async logout(authorization: string | undefined, all: boolean, correlation: string) {
    const actor = await this.authenticate(authorization);
    await this.transaction(async (tx) => {
      await tx.query('SELECT id FROM identity.user_account WHERE id=$1 FOR UPDATE', [actor.user.id]);
      await tx.query(`UPDATE identity.session SET revoked_at=COALESCE(revoked_at,now())
        WHERE user_id=$1 ${all ? '' : 'AND id=$2'}`, all ? [actor.user.id] : [actor.user.id, actor.session]);
      await this.audit(tx, actor.user.id, all ? 'LOCAL_LOGOUT_ALL' : 'LOCAL_LOGOUT', actor.session, correlation);
    });
    return { status: 'revoked' };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis?.isOpen) this.redis.destroy();
    await this.pool?.end();
  }
}

export function fields(body: unknown, names: Record<string, [number, number]>): Record<string, string> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some((key) => !Object.hasOwn(names, key))) throw new BadRequestException();
  for (const [key, [min, max]] of Object.entries(names)) {
    if (typeof value[key] !== 'string' || value[key].length < min || value[key].length > max) throw new BadRequestException();
  }
  if (value.email) { try { canonicalEmail(value.email as string); } catch { throw new BadRequestException(); } }
  if (value.username && !/^[A-Za-z0-9_]{3,32}$/.test(value.username as string)) throw new BadRequestException();
  if (value.token && !/^[a-f0-9]{64}$/.test(value.token as string)) throw new BadRequestException();
  if (value.refresh_token && !/^[a-f0-9]{64}$/.test(value.refresh_token as string)) throw new BadRequestException();
  return value as Record<string, string>;
}
