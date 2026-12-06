import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import {
  parseCreateTeamBody,
  parseJoinTeamBody,
  validateTeamName,
  validateAccessType,
  validateTeamPassword,
} from '../src/modules/tournament/domain/tournament-registration.types.js';
import { TournamentRegistrationService } from '../src/modules/tournament/infrastructure/tournament-registration.service.js';
import { ApplicationError } from '../src/shared/errors/application-error.js';

// Algorithm-only fixtures, never wired into AppModule or runtime configuration.
const reviewedFixturePrerequisites = { assertWithin: async () => {} };

test('Registration create/join fail closed before writes while explicit prerequisites are not contracted', async () => {
  let queries = 0, reservations = 0;
  const tx = { query: async () => { queries++; return {rows:[]}; } };
  const rules = { withEligibility: async (_auth: unknown, _scopes: unknown, work: any) =>
    work(tx, randomUUID(), { executeOnceWithin: async () => { reservations++; } }) };
  const service = new TournamentRegistrationService({} as any, rules as any, {} as any);
  for (const command of [
    () => service.createTeam('Bearer fixture', randomUUID(), {name:'Test Team',access_type:'OPEN'}, randomUUID(), randomUUID()),
    () => service.joinTeam('Bearer fixture', randomUUID(), {}, randomUUID(), randomUUID()),
  ]) await assert.rejects(command, (error: any) => error.code === 'REGISTRATION_CONTRACT_NOT_READY');
  assert.equal(queries, 0);
  assert.equal(reservations, 0);
});

test('Tournament registration DTO validation rejects invalid names, oversized input and unsafe password configurations', () => {
  // Valid team names
  assert.equal(validateTeamName('Saigon Phantom'), 'Saigon Phantom');
  assert.equal(validateTeamName('FL-Team-01'), 'FL-Team-01');
  assert.equal(validateTeamName('  VGM  '), 'VGM');

  // Invalid team names
  for (const bad of ['', 'A', '   ', 'A'.repeat(33), 'Team<script>', 'Team@123!#']) {
    assert.throws(() => validateTeamName(bad));
  }

  // Access types
  assert.equal(validateAccessType(undefined), 'OPEN');
  assert.equal(validateAccessType('OPEN'), 'OPEN');
  assert.equal(validateAccessType('PASSWORD_PROTECTED'), 'PASSWORD_PROTECTED');
  assert.throws(() => validateAccessType('SECRET'));

  // Password validation
  assert.equal(validateTeamPassword(undefined, 'OPEN'), undefined);
  assert.equal(validateTeamPassword('123456', 'PASSWORD_PROTECTED'), '123456');
  assert.throws(() => validateTeamPassword(undefined, 'PASSWORD_PROTECTED'));
  assert.throws(() => validateTeamPassword('123', 'PASSWORD_PROTECTED')); // too short
  assert.throws(() => validateTeamPassword('a'.repeat(65), 'PASSWORD_PROTECTED')); // too long

  // parseCreateTeamBody
  const body1 = parseCreateTeamBody({ name: 'One Star', access_type: 'OPEN' });
  assert.deepEqual(body1, { name: 'One Star', access_type: 'OPEN', password: undefined });

  const body2 = parseCreateTeamBody({ name: 'Box Gaming', access_type: 'PASSWORD_PROTECTED', password: 'secretPass1' });
  assert.deepEqual(body2, { name: 'Box Gaming', access_type: 'PASSWORD_PROTECTED', password: 'secretPass1' });
});

test('TournamentRegistrationService.createTeam enforces eligibility, funds, and double-entry hold creation', async () => {
  const queueId = randomUUID();
  const actorId = randomUUID();
  const walletId = randomUUID();

  let ledgerTransactions: any[] = [];
  let ledgerEntries: any[] = [];
  let teams: any[] = [];
  let teamMembers: any[] = [];
  let holds: any[] = [];
  let audits: any[] = [];

  const fakeStore = {
    executeOnceWithin: async (tx: any, cmd: any, fn: any) => fn(),
    appendAudit: async (tx: any, audit: any) => { audits.push(audit); },
  };

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Lock Queue & Template
      if (sql.includes('FROM tournament.queue q')) {
        return {
          rows: [
            {
              queue_id: queueId,
              phase: 'FORMATION_OPEN',
              max_entries: 16,
              claimed_entries: 0,
              players_per_entry: 5,
              fee_per_player_v: '10',
            },
          ],
        };
      }
      // 2. Active member check
      if (sql.includes('FROM team.tournament_team_member') && sql.includes('user_id = $2') && sql.includes('state = \'ACTIVE\'')) {
        return { rowCount: 0, rows: [] };
      }
      // 3. Active hold check
      if (sql.includes('FROM wallet.participation_hold') && sql.includes('status = \'HELD\'')) {
        return { rowCount: 0, rows: [] };
      }
      // 4. Name conflict check
      if (sql.includes('FROM team.tournament_team') && sql.includes('lower(name) = lower($2)')) {
        return { rowCount: 0, rows: [] };
      }
      // 5. User wallet check
      if (sql.includes('FROM wallet.wallet_account WHERE user_id = $1')) {
        return { rows: [{ id: walletId }] };
      }
      // 6. Balance check
      if (sql.includes('bucket = \'AVAILABLE\' THEN CASE WHEN e.direction')) {
        return { rows: [{ available_v: '100' }] }; // has 100 V, needs 10 V
      }
      // 7. Ledger transaction insert
      if (sql.includes('INSERT INTO wallet.ledger_transaction')) {
        ledgerTransactions.push(params);
        return { rowCount: 1 };
      }
      // 8. Ledger entry insert
      if (sql.includes('INSERT INTO wallet.ledger_entry')) {
        ledgerEntries.push(params);
        return { rowCount: 2 };
      }
      // 9. Update wallet version
      if (sql.includes('UPDATE wallet.wallet_account SET version = version + 1')) {
        return { rowCount: 1 };
      }
      // 10. Insert member (check member first because table name shares prefix with team)
      if (sql.includes('INSERT INTO team.tournament_team_member')) {
        teamMembers.push(params);
        return { rowCount: 1 };
      }
      // 11. Insert team
      if (sql.includes('INSERT INTO team.tournament_team (')) {
        teams.push(params);
        return { rowCount: 1 };
      }
      // 12. Insert hold
      if (sql.includes('INSERT INTO wallet.participation_hold')) {
        holds.push(params);
        return { rowCount: 1 };
      }
      // 13. Update queue claimed_entries & queue_team_slot
      if (sql.includes('UPDATE tournament.queue SET claimed_entries')) {
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE tournament.queue_team_slot')) {
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeRulesService = {
    withEligibility: async (auth: any, rules: any, fn: any) => fn(fakeTx, actorId, fakeStore),
  };

  const service = new TournamentRegistrationService(
    {} as any,
    fakeRulesService as any,
    { spawnNextInstanceWithin: async () => null } as any,
    reviewedFixturePrerequisites,
  );

  const res = await service.createTeam(
    'Bearer token',
    queueId,
    { name: 'Saigon Phantom', access_type: 'OPEN' },
    randomUUID(),
    'corr-1',
  );

  assert.equal(res.status, 201);
  assert.equal(res.body.name, 'Saigon Phantom');
  assert.equal(res.body.captain_user_id, actorId);
  assert.equal(res.body.member_count, 1);
  assert.equal(res.body.max_members, 5);
  assert.equal(res.body.status, 'FORMING');
  assert.equal((res.body as any).hold.amount_v, '10');
  assert.equal((res.body as any).hold.status, 'HELD');

  // Verify journal was recorded with double-entry
  assert.equal(ledgerTransactions.length, 1);
  assert.equal(ledgerEntries.length, 1);
  assert.equal(teams.length, 1);
  assert.equal(teamMembers.length, 1);
  assert.equal(holds.length, 1);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, 'TOURNAMENT_TEAM_CREATED');
});

test('TournamentRegistrationService.createTeam fails when balance is insufficient', async () => {
  const queueId = randomUUID();
  const actorId = randomUUID();
  const walletId = randomUUID();

  const fakeTx = {
    query: async (sql: string) => {
      if (sql.includes('FROM tournament.queue q')) {
        return { rows: [{ queue_id: queueId, phase: 'FORMATION_OPEN', max_entries: 16, claimed_entries: 0, players_per_entry: 5, fee_per_player_v: '10' }] };
      }
      if (sql.includes('FROM team.tournament_team_member') || sql.includes('FROM wallet.participation_hold') || sql.includes('FROM team.tournament_team WHERE queue_id')) {
        return { rowCount: 0, rows: [] };
      }
      if (sql.includes('FROM wallet.wallet_account')) return { rows: [{ id: walletId }] };
      if (sql.includes('bucket = \'AVAILABLE\' THEN CASE WHEN e.direction')) {
        return { rows: [{ available_v: '5' }] }; // Has 5 V, needs 10 V
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeRulesService = {
    withEligibility: async (auth: any, rules: any, fn: any) => fn(fakeTx, actorId, { executeOnceWithin: (_tx: any, _cmd: any, cb: any) => cb() }),
  };

  const service = new TournamentRegistrationService({} as any, fakeRulesService as any, {} as any, reviewedFixturePrerequisites);

  await assert.rejects(
    service.createTeam('Bearer token', queueId, { name: 'V Gaming' }, randomUUID(), 'corr-2'),
    (err: any) => err instanceof ApplicationError && err.code === 'INSUFFICIENT_V',
  );
});

test('TournamentRegistrationService.joinTeam handles password authentication and transitions to READY when full', async () => {
  const teamId = randomUUID();
  const queueId = randomUUID();
  const actorId = randomUUID();
  const walletId = randomUUID();

  const passwordPlain = 'pass1234';
  const passwordHash = await argon2.hash(passwordPlain, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });

  let updatedTeamStatus = '';
  let updatedMemberCount = 0;
  let queueReadyCountIncreased = false;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('SELECT t.id AS team_id')) {
        return {
          rows: [
            {
              team_id: teamId,
              queue_id: queueId,
              name: 'Team Flash',
              access_type: 'PASSWORD_PROTECTED',
              password_hash: passwordHash,
              captain_user_id: randomUUID(),
              team_status: 'FORMING',
              member_count: 4, // 4 members, joining makes it 5 (full!)
              max_members: 5,
              phase: 'FORMATION_OPEN',
              fee_per_player_v: '10',
              schedule_slot_id: randomUUID(),
              required_entries: 16,
            },
          ],
        };
      }
      if (sql.includes('FROM team.tournament_team_member') || sql.includes('FROM wallet.participation_hold')) {
        return { rowCount: 0, rows: [] };
      }
      if (sql.includes('FROM wallet.wallet_account')) return { rows: [{ id: walletId }] };
      if (sql.includes('bucket = \'AVAILABLE\' THEN CASE WHEN e.direction')) {
        return { rows: [{ available_v: '50' }] };
      }
      if (sql.includes('INSERT INTO wallet.ledger_transaction') || sql.includes('INSERT INTO wallet.ledger_entry') || sql.includes('UPDATE wallet.wallet_account') || sql.includes('INSERT INTO team.tournament_team_member') || sql.includes('INSERT INTO wallet.participation_hold')) {
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE team.tournament_team')) {
        updatedMemberCount = params[0];
        updatedTeamStatus = params[1];
        return { rowCount: 1 };
      }
      if (sql.includes('ready_entries = ready_entries + 1')) {
        queueReadyCountIncreased = true;
        return { rows: [{ ready_entries: 5, max_entries: 16 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeRulesService = {
    withEligibility: async (auth: any, rules: any, fn: any) => fn(fakeTx, actorId, {
      executeOnceWithin: (_tx: any, _cmd: any, cb: any) => cb(),
      appendAudit: async () => {},
    }),
  };

  const service = new TournamentRegistrationService({} as any, fakeRulesService as any, { spawnNextInstanceWithin: async () => null } as any, reviewedFixturePrerequisites);

  // 1. Wrong password fails
  await assert.rejects(
    service.joinTeam('Bearer token', teamId, { password: 'wrongPassword' }, randomUUID(), 'corr-3'),
    (err: any) => err instanceof ApplicationError && err.code === 'TEAM_PASSWORD_INVALID',
  );

  // 2. Correct password joins and marks READY
  const res = await service.joinTeam('Bearer token', teamId, { password: passwordPlain }, randomUUID(), 'corr-4');
  assert.equal(res.status, 200);
  assert.equal(res.body.member_count, 5);
  assert.equal(res.body.team_status, 'READY');
  assert.equal(updatedMemberCount, 5);
  assert.equal(updatedTeamStatus, 'READY');
  assert.equal(queueReadyCountIncreased, true);
});

test('Legacy registration service cannot execute the removed cross-owner withdrawal algorithm', () => {
  assert.equal('leaveTeam' in TournamentRegistrationService.prototype, false);
});

test('Tournament Registration HTTP endpoints require auth and validate headers and body', async (context) => {
  const previousAuth = process.env.AUTH_LOCAL_ENABLED;
  const previousKey = process.env.AUTH_LOCAL_SIGNING_KEY;
  const previousEnv = process.env.NODE_ENV;

  try {
    delete process.env.AUTH_LOCAL_ENABLED;
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    isolateAuthBoundary(module);
    const app = module.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());

    await app.init();
    const server = app.getHttpServer();

    // 1. Without AUTH_LOCAL_ENABLED -> 404 (disabled by default)
    const resDisabled = await request(server)
      .post(`/api/v1/queues/${randomUUID()}/teams`)
      .send({ name: 'Saigon Phantom' });
    assert.equal(resDisabled.status, 404);
    assert.equal(resDisabled.headers['cache-control'], 'no-store');

    await app.close();

    // 2. With AUTH_LOCAL_ENABLED -> 401 when unauthenticated
    process.env.AUTH_LOCAL_ENABLED = 'true';
    process.env.AUTH_LOCAL_SIGNING_KEY = 'a'.repeat(64);
    process.env.NODE_ENV = 'development';

    const moduleAuth = await Test.createTestingModule({ imports: [AppModule] }).compile();
    isolateAuthBoundary(moduleAuth);
    const appAuth = moduleAuth.createNestApplication({ logger: false });
    appAuth.setGlobalPrefix('api/v1');
    appAuth.useGlobalFilters(new HttpExceptionFilter());

    await appAuth.init();
    const serverAuth = appAuth.getHttpServer();

    const resUnauth = await request(serverAuth)
      .post(`/api/v1/queues/${randomUUID()}/teams`)
      .set('Idempotency-Key', randomUUID())
      .send({ name: 'Saigon Phantom' });
    assert.equal(resUnauth.status, 401);
    assert.equal(resUnauth.headers['cache-control'], 'no-store');

    const resGetUnauth = await request(serverAuth)
      .get(`/api/v1/queues/${randomUUID()}/teams`);
    assert.equal(resGetUnauth.status, 401);
    assert.equal(resGetUnauth.headers['cache-control'], 'no-store');

    await appAuth.close();
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
