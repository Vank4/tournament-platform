import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { TournamentMatchService } from '../src/modules/tournament/infrastructure/tournament-match.service.js';

test('TournamentMatchService.checkInMember validates roster membership and updates entry to CHECKED_IN when threshold met', async () => {
  const entryId = randomUUID();
  const instanceId = randomUUID();
  const captainUserId = randomUUID();
  const memberUserId = randomUUID();
  const outsiderUserId = randomUUID();

  let rosterMemberCheckedIn = false;
  let entryMarkedCheckedIn = false;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Get Entry & Instance
      if (sql.includes('FROM tournament.competition_entry ce') && params[0] === entryId) {
        return {
          rows: [
            {
              entry_id: entryId,
              instance_id: instanceId,
              instance_status: 'ROSTER_LOCKED',
              entry_status: 'QUALIFIED',
              check_in_status: 'PENDING',
              players_per_entry: 5,
              participant_type: 'TEAM',
            },
          ],
        };
      }
      // Update instance to CHECK_IN
      if (sql.includes('UPDATE tournament.tournament_instance SET status = \'CHECK_IN\'')) {
        return { rowCount: 1 };
      }
      // 2. Member check
      if (sql.includes('FROM tournament.tournament_roster_member') && sql.includes('user_id = $2')) {
        const actor = params[1];
        if (actor === outsiderUserId) return { rows: [], rowCount: 0 };
        return {
          rows: [{ id: randomUUID(), role: actor === captainUserId ? 'CAPTAIN' : 'MEMBER', checked_in_at: null }],
        };
      }
      // 3. Update member checked_in_at
      if (sql.includes('UPDATE tournament.tournament_roster_member') && sql.includes('checked_in_at = clock_timestamp()')) {
        rosterMemberCheckedIn = true;
        return { rowCount: 1 };
      }
      // 4. Count checked-in members (simulate 5/5 full check-in)
      if (sql.includes('tournament.tournament_roster_member') && sql.includes('count(*) AS count')) {
        return { rows: [{ count: '5' }] };
      }
      // 5. Update entry
      if (sql.includes('UPDATE tournament.competition_entry') && sql.includes('status = \'CHECKED_IN\'')) {
        entryMarkedCheckedIn = true;
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuthOutsider = {
    withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, outsiderUserId),
  };
  const serviceOutsider = new TournamentMatchService(fakeAuthOutsider as any);

  // 1. Outsider cannot check-in
  await assert.rejects(
    serviceOutsider.checkInMember('Bearer token', entryId),
    (err: any) => err instanceof ForbiddenException,
  );

  // 2. Legitimate member check-in succeeds
  const fakeAuthMember = {
    withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, memberUserId),
  };
  const serviceMember = new TournamentMatchService(fakeAuthMember as any);
  const result = await serviceMember.checkInMember('Bearer token', entryId);

  assert.equal(result.entryId, entryId);
  assert.equal(result.memberUserId, memberUserId);
  assert.equal(result.entryCheckInStatus, 'CHECKED_IN');
  assert.equal(result.isEntryFullyCheckedIn, true);
  assert.equal(rosterMemberCheckedIn, true);
  assert.equal(entryMarkedCheckedIn, true);
});

test('CCR044 legacy final check-in cannot auto-DQ or create a bracket without canonical evidence',async()=>{
 let queries=0;const tx={query:async()=>{queries++;throw new Error('No legacy mutation permitted');}};
 const service=new TournamentMatchService({withStaffActor:async(_a:string,cap:string,work:any)=>{assert.equal(cap,'TOURNAMENT_OPERATIONS');return work(tx);}} as any);
 await assert.rejects(service.finalizeCheckInAndGenerateBracket(randomUUID(),'staff'),{code:'CANONICAL_SOURCE_REQUIRED'});assert.equal(queries,0);
});
test('CCR044 system legacy final check-in cannot bypass the evidence gate',async()=>{
 const service=new TournamentMatchService({withSystemTransaction:async()=>{throw new Error('System SQL must not run');}} as any);
 await assert.rejects(service.finalizeCheckInAndGenerateBracket(randomUUID()),{code:'CANONICAL_SOURCE_REQUIRED'});
});

test('TournamentMatchService.getBracket groups matches by round and returns structured bracket view', async () => {
  const instanceId = randomUUID();
  const matchId1 = randomUUID();
  const matchId2 = randomUUID();

  const fakeTx = {
    query: async (sql: string) => {
      if (sql.includes('FROM tournament.tournament_instance ti')) {
        return {
          rows: [{ id: instanceId, instance_no: 1, status: 'ACTIVE', format: 'SINGLE_ELIMINATION' }],
        };
      }
      if (sql.includes('FROM tournament.match m')) {
        return {
          rows: [
            {
              match_id: matchId1,
              match_no: 1,
              round: 1,
              round_name: 'ROUND_OF_16',
              format: 'BO1',
              state: 'SCHEDULED',
              next_match_id: matchId2,
              next_match_slot: 'A',
              participant_id: randomUUID(),
              slot: 'A',
              entry_id: randomUUID(),
              team_name: 'Saigon Phantom',
              seed_number: 1,
              source_type: 'DIRECT_ENTRY',
              score: 0,
            },
            {
              match_id: matchId1,
              match_no: 1,
              round: 1,
              round_name: 'ROUND_OF_16',
              format: 'BO1',
              state: 'SCHEDULED',
              next_match_id: matchId2,
              next_match_slot: 'A',
              participant_id: randomUUID(),
              slot: 'B',
              entry_id: randomUUID(),
              team_name: 'V Gaming',
              seed_number: 16,
              source_type: 'DIRECT_ENTRY',
              score: 0,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const service = new TournamentMatchService({
    withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, 'user-1'),
  } as any);

  const bracket = await service.getBracket('Bearer token', instanceId);

  assert.equal(bracket.tournamentInstanceId, instanceId);
  assert.equal(bracket.format, 'SINGLE_ELIMINATION');
  assert.equal(bracket.rounds.length, 1);
  assert.equal(bracket.rounds[0]!.roundName, 'ROUND_OF_16');
  assert.equal(bracket.rounds[0]!.matches.length, 1);
  assert.equal(bracket.rounds[0]!.matches[0]!.participants.length, 2);
  assert.equal(bracket.rounds[0]!.matches[0]!.participants[0]!.teamName, 'Saigon Phantom');
  assert.equal(bracket.rounds[0]!.matches[0]!.participants[1]!.teamName, 'V Gaming');
});

test('TournamentMatchService.readyMatch advances state from SCHEDULED to READY then IN_PROGRESS when both teams ready', async () => {
  const matchId = randomUUID();
  const entryIdA = randomUUID();
  const entryIdB = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();

  let matchState: string = 'SCHEDULED';
  let recordedReadyCheckIns: any[] = [];

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Get Match
      if (sql.includes('SELECT id, state FROM tournament.match')) {
        return { rows: [{ id: matchId, state: matchState }] };
      }
      // 2. Identify actor entry
      if (sql.includes('FROM tournament.match_participant mp') && sql.includes('trm.user_id = $2')) {
        const actor = params[1];
        if (actor === userA) return { rows: [{ entry_id: entryIdA }] };
        if (actor === userB) return { rows: [{ entry_id: entryIdB }] };
        return { rows: [] };
      }
      // 3. Record ready check-in
      if (sql.includes('INSERT INTO tournament.match_check_in')) {
        recordedReadyCheckIns.push(params);
        return { rowCount: 1 };
      }
      // 4. Distinct ready teams
      if (sql.includes('SELECT DISTINCT entry_id FROM tournament.match_check_in')) {
        const uniqueEntries = [...new Set(recordedReadyCheckIns.map((r) => r[2]))];
        return { rowCount: uniqueEntries.length, rows: uniqueEntries.map((e) => ({ entry_id: e })) };
      }
      // 5. Total teams count
      if (sql.includes('count(*) AS count FROM tournament.match_participant')) {
        return { rows: [{ count: '2' }] };
      }
      // 6. Update match state
      if (sql.includes('UPDATE tournament.match SET state = \'READY\'')) {
        matchState = 'READY';
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE tournament.match SET state = \'IN_PROGRESS\'')) {
        matchState = 'IN_PROGRESS';
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  // Step 1: Team A ready
  const serviceA = new TournamentMatchService({ withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, userA) } as any);
  const resA = await serviceA.readyMatch('Bearer token-a', matchId);
  assert.equal(resA.matchState, 'READY');
  assert.equal(resA.allTeamsReady, false);

  // Step 2: Team B ready -> All teams ready -> transitions to IN_PROGRESS
  const serviceB = new TournamentMatchService({ withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, userB) } as any);
  const resB = await serviceB.readyMatch('Bearer token-b', matchId);
  assert.equal(resB.matchState, 'IN_PROGRESS');
  assert.equal(resB.allTeamsReady, true);
});

test('Tournament Match and Check-in HTTP endpoints require auth and return 401 when unauthenticated', async (context) => {
  const previousAuth = process.env.AUTH_LOCAL_ENABLED;
  const previousKey = process.env.AUTH_LOCAL_SIGNING_KEY;
  const previousEnv = process.env.NODE_ENV;

  try {
    process.env.AUTH_LOCAL_ENABLED = 'true';
    process.env.AUTH_LOCAL_SIGNING_KEY = 'a'.repeat(64);
    process.env.NODE_ENV = 'development';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    isolateAuthBoundary(moduleRef);
    const app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    context.after(() => app.close());

    const server = app.getHttpServer();

    // 1. Check-in endpoint requires auth -> 401
    const resCheckIn = await request(server)
      .post(`/api/v1/tournaments/entries/${randomUUID()}/check-in`);
    assert.equal(resCheckIn.status, 401);

    // 2. Finalize check-in admin endpoint requires auth -> 401
    const resFinalize = await request(server)
      .post(`/api/v1/admin/tournaments/instances/${randomUUID()}/finalize-check-in`);
    assert.equal(resFinalize.status, 401);

    // 3. Bracket endpoint requires auth -> 401
    const resBracket = await request(server)
      .get(`/api/v1/tournaments/instances/${randomUUID()}/bracket`);
    assert.equal(resBracket.status, 401);

    // 4. Match ready endpoint requires auth -> 401
    const resReady = await request(server)
      .post(`/api/v1/tournaments/matches/${randomUUID()}/ready`);
    assert.equal(resReady.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
