import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { TournamentMatchService } from '../src/modules/tournament/infrastructure/tournament-match.service.js';

test('TournamentMatchService.getRoomDetails and updateRoomCredentials handle match room configuration', async () => {
  const matchId = randomUUID();
  const hostUserId = randomUUID();

  let updatedRoomId = '';
  let updatedPassword = '';

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('SELECT m.id AS match_id') && sql.includes('FROM tournament.match m')) {
        return {
          rows: [
            {
              match_id: matchId,
              tournament_instance_id: randomUUID(),
              match_no: 1,
              custom_room_id: 'LOBBY-LQ-99',
              custom_room_password: 'pass-secret-99',
              host_type: 'OPERATOR',
              host_user_id: hostUserId,
              host_user_name: 'Captain Flash',
            },
          ],
        };
      }
      if (sql.includes('FROM tournament.match') && (sql.includes('FOR UPDATE') || sql.includes('host_user_id'))) {
        return { rows: [{ id: matchId, host_user_id: hostUserId, host_type: 'OPERATOR', tournament_instance_id: randomUUID() }] };
      }
      if (sql.includes('UPDATE tournament.match') && sql.includes('SET custom_room_id')) {
        updatedRoomId = params[0];
        updatedPassword = params[1];
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const service = new TournamentMatchService({
    withSessionActor: async (_auth: any, cb: any) => cb(fakeTx, hostUserId),
    requireActiveActor: async () => {},
    displayNameWithin: async (_tx: any, _userId: any) => 'Captain Flash',
  } as any);

  // 1. Get Room Details
  const room = await service.getRoomDetails('Bearer token', matchId);
  assert.equal(room.matchId, matchId);
  assert.equal(room.customRoomId, 'LOBBY-LQ-99');
  assert.equal(room.hostUserName, 'Captain Flash');

  // 2. Update Room Details
  const updated = await service.updateRoomCredentials('Bearer token', matchId, {
    custom_room_id: 'ROOM-CUSTOM-888',
    custom_room_password: 'new-pass-123',
    host_type: 'OPERATOR',
  });
  assert.equal(updated.matchId, matchId);
  assert.equal(updated.customRoomId, 'ROOM-CUSTOM-888');
  assert.equal(updatedRoomId, 'ROOM-CUSTOM-888');
  assert.equal(updatedPassword, 'new-pass-123');
});

test('Legacy submit cannot authorize matching results without the reviewed result port',async()=>{
 let touched=false;const service=new TournamentMatchService({withSessionActor:async()=>{touched=true;}} as any);
 await assert.rejects(service.submitMatchResult('Bearer token',randomUUID(),{claimed_winner_entry_id:randomUUID(),score_a:2,score_b:0}),{code:'CANONICAL_SOURCE_REQUIRED'});assert.equal(touched,false);
});

test('Legacy result adapter cannot turn a caller winner into a reviewed result without an owning port',async()=>{
 const service=new TournamentMatchService({} as any);await assert.rejects(service.submitMatchResult(undefined,randomUUID(),{winner:randomUUID(),immediate_final:true}),{code:'CANONICAL_SOURCE_REQUIRED'});
});

test('TournamentMatchService.openDispute rejects expired window and opens dispute within valid window', async () => {
  const matchId = randomUUID();
  const entryA = randomUUID();
  const captainA = randomUUID();

  // Scenario 1: Expired dispute window throws BadRequestException
  const fakeTxExpired = {
    query: async (sql: string) => {
      if (sql.includes('SELECT id, state, dispute_closes_at FROM tournament.match')) {
        return { rows: [{ id: matchId, state: 'PROVISIONAL', dispute_closes_at: new Date(Date.now() - 1000) }] };
      }
      return { rows: [] };
    },
  };
  const serviceExpired = new TournamentMatchService({ withSessionActor: async (_auth: any, cb: any) => cb(fakeTxExpired, captainA) } as any);
  await assert.rejects(
    serviceExpired.openDispute('Bearer token', matchId, { reason: 'Opponent used unregistered player' }),
    (err: any) => err instanceof BadRequestException,
  );

  // Scenario 2: Valid window opens dispute
  let createdDispute = false;
  let matchDisputed = false;
  const fakeTxValid = {
    query: async (sql: string) => {
      if (sql.includes('SELECT id, state, dispute_closes_at FROM tournament.match')) {
        return { rows: [{ id: matchId, state: 'PROVISIONAL', dispute_closes_at: new Date(Date.now() + 600000) }] };
      }
      if (sql.includes('FROM tournament.match_participant mp') && sql.includes('trm.user_id = $2')) {
        return { rows: [{ entry_id: entryA }] };
      }
      if (sql.includes('INSERT INTO tournament.match_dispute')) {
        createdDispute = true;
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE tournament.match SET state = \'DISPUTED\'')) {
        matchDisputed = true;
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };
  const serviceValid = new TournamentMatchService({ withSessionActor: async (_auth: any, cb: any) => cb(fakeTxValid, captainA) } as any);
  const disputeRes = await serviceValid.openDispute('Bearer token', matchId, { reason: 'Opponent game account mismatch' });
  assert.equal(disputeRes.matchState, 'DISPUTED');
  assert.equal(createdDispute, true);
  assert.equal(matchDisputed, true);
});

test('Legacy worker finalize cannot advance a bracket without the source-bound result port',async()=>{
 let touched=false;const service=new TournamentMatchService({withSystemTransaction:async()=>{touched=true;}} as any);
 await assert.rejects(service.finalizeMatchResult(randomUUID()),{code:'CANONICAL_SOURCE_REQUIRED'});assert.equal(touched,false);
});

test('Tournament Match Room and Result HTTP endpoints require authentication', async (context) => {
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
    const matchId = randomUUID();

    // 1. GET /api/v1/tournaments/matches/:id/room -> 401
    const resGetRoom = await request(server).get(`/api/v1/tournaments/matches/${matchId}/room`);
    assert.equal(resGetRoom.status, 401);

    // 2. PATCH /api/v1/tournaments/matches/:id/room -> 401
    const resPatchRoom = await request(server).patch(`/api/v1/tournaments/matches/${matchId}/room`).send({ custom_room_id: '123' });
    assert.equal(resPatchRoom.status, 401);

    // 3. POST /api/v1/tournaments/matches/:id/submit-result -> 401
    const resSubmit = await request(server).post(`/api/v1/tournaments/matches/${matchId}/submit-result`).send({ score_a: 2, score_b: 0, claimed_winner_entry_id: randomUUID() });
    assert.equal(resSubmit.status, 401);

    // 4. POST /api/v1/tournaments/matches/:id/dispute -> 401
    const resDispute = await request(server).post(`/api/v1/tournaments/matches/${matchId}/dispute`).send({ reason: 'Mismatch issue' });
    assert.equal(resDispute.status, 401);

    // 5. POST /api/v1/admin/tournaments/matches/:id/resolve-dispute -> 401
    const resResolve = await request(server).post(`/api/v1/admin/tournaments/matches/${matchId}/resolve-dispute`).send({ winner_entry_id: randomUUID(), score_a: 2, score_b: 1, resolution_notes: 'Valid proof' });
    assert.equal(resResolve.status, 401);

    // 6. POST /api/v1/admin/tournaments/matches/:id/finalize-result -> 401
    const resFinalize = await request(server).post(`/api/v1/admin/tournaments/matches/${matchId}/finalize-result`);
    assert.equal(resFinalize.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
