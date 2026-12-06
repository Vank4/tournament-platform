import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { SeasonService } from '../src/modules/engagement/infrastructure/season.service.js';
import { CompetitiveStatsService } from '../src/modules/engagement/infrastructure/competitive-stats.service.js';
import { LeaderboardService } from '../src/modules/engagement/infrastructure/leaderboard.service.js';

test('SeasonService: legacy closing/freeze preserve snapshots while activation/finality require canonical source', async () => {
  const adminId = randomUUID();
  const seasonId1 = randomUUID();
  const seasonId2 = randomUUID();

  const seasons: any[] = [];
  const snapshots: any[] = [];

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Insert season
      if (sql.includes('INSERT INTO engagement.season')) {
        const row = {
          id: params[0],
          code: params[1],
          name: params[2],
          status: 'DRAFT',
          starts_at: params[3],
          ends_at: params[4],
          reward_policy_version: params[5],
        };
        seasons.push(row);
        return { rows: [row], rowCount: 1 };
      }
      // 2. Select season by id
      if (sql.includes('SELECT * FROM engagement.season WHERE id = $1')) {
        const found = seasons.find((s) => s.id === params[0]);
        return { rows: found ? [found] : [] };
      }
      // 3. Active check
      if (sql.includes("SELECT id FROM engagement.season WHERE status = 'ACTIVE'")) {
        const active = seasons.filter((s) => s.status === 'ACTIVE' && s.id !== params[0]);
        return { rows: active };
      }
      // 4. Update status
      if (sql.includes('UPDATE engagement.season')) {
        const season = seasons.find((s) => s.id === params[0]);
        if (season) {
          if (sql.includes("SET status = 'ACTIVE'")) season.status = 'ACTIVE';
          else if (sql.includes("SET status = 'CLOSING'")) season.status = 'CLOSING';
          else if (sql.includes("SET status = 'LEADERBOARD_FROZEN'")) season.status = 'LEADERBOARD_FROZEN';
          else if (sql.includes("SET status = 'FINALIZED'")) season.status = 'FINALIZED';
          return { rows: [season], rowCount: 1 };
        }
      }
      // 5. Leaderboard definitions query
      if (sql.includes('FROM engagement.leaderboard_definition WHERE season_id = $1')) {
        return { rows: [{ id: 'board-1' }] };
      }
      // 6. Entries query
      if (sql.includes('FROM engagement.leaderboard_entry WHERE leaderboard_id = $1')) {
        return { rows: [{ subject_id: 'user-1', rank: 1, metric_value: 10 }] };
      }
      // 7. Insert/upsert snapshot
      if (sql.includes('INSERT INTO engagement.leaderboard_snapshot')) {
        snapshots.push({
          id: params[0],
          season_id: params[1],
          leaderboard_id: params[2],
          snapshot_type: sql.includes('FROZEN_CANDIDATE') ? 'FROZEN_CANDIDATE' : 'FINAL_SETTLED',
          entries: params[3],
        });
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withStaffActor: async (authHeader: string | undefined, _cap: any, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || adminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || adminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSystemTransaction: async (fn: any) => fn(fakeTx),
  };

  const service = new SeasonService(fakeAuth);

  // 1. Rejects invalid dates (startsAt >= endsAt)
  await assert.rejects(
    service.createSeason(`Bearer ${adminId}`, {
      code: 'SEASON-INVALID',
      name: 'Invalid Season',
      startsAt: '2026-10-20T00:00:00Z',
      endsAt: '2026-10-10T00:00:00Z',
    }),
    BadRequestException,
  );

  // 2. Create Season 1 (DRAFT)
  const season1 = await service.createSeason(`Bearer ${adminId}`, {
    code: 'SEASON-2026-Q4',
    name: 'Season 4 2026',
    startsAt: '2026-10-01T00:00:00Z',
    endsAt: '2026-12-31T23:59:59Z',
  });
  assert.equal(season1.status, 'DRAFT');

  // 3. Activate Season 1
  await assert.rejects(service.activateSeason(`Bearer ${adminId}`, season1.id),BadRequestException);
  // TEST-only pre-existing ACTIVE season fixture for closing/freeze checks; not activation certification.
  seasons[0].status='ACTIVE';

  // 4. Create Season 2 and attempt to activate -> Rejected (One active season invariant)
  const season2 = await service.createSeason(`Bearer ${adminId}`, {
    code: 'SEASON-2027-Q1',
    name: 'Season 1 2027',
    startsAt: '2027-01-01T00:00:00Z',
    endsAt: '2027-03-31T23:59:59Z',
  });
  await assert.rejects(service.activateSeason(`Bearer ${adminId}`, season2.id), BadRequestException);

  // 5. Begin Close Season 1
  const closingSeason = await service.beginSeasonClose(`Bearer ${adminId}`, season1.id);
  assert.equal(closingSeason.status, 'CLOSING');

  // 6. Freeze Leaderboards
  const frozenSeason = await service.freezeLeaderboards(`Bearer ${adminId}`, season1.id);
  assert.equal(frozenSeason.status, 'LEADERBOARD_FROZEN');
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].snapshot_type, 'FROZEN_CANDIDATE');

  // 7. Finalize Season
  await assert.rejects(service.finalizeSeason(`Bearer ${adminId}`, season1.id),{code:'CANONICAL_SOURCE_REQUIRED'});
  assert.equal(snapshots.length, 1);
});

test('Isolated projection helpers preserve streak semantics; not a canonical HTTP result grant', async () => {
  const adminId = randomUUID();
  const seasonId = randomUUID();
  const gameId = randomUUID();
  const userWinnerId = randomUUID();
  const userLoserId = randomUUID();
  const matchId1 = randomUUID();
  const matchId2 = randomUUID();

  const transactions: any[] = [];
  const statistics: Map<string, any> = new Map();

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Season status check
      if (sql.includes('FROM engagement.season WHERE id = $1')) {
        return { rows: [{ status: 'ACTIVE' }] };
      }
      // 2. Duplicate transaction check
      if (sql.includes('FROM engagement.competitive_stat_transaction WHERE source_type = \'MATCH_RESULT\'')) {
        const exists = transactions.some((t) => t.source_id === params[0]);
        return { rows: exists ? [{ id: 'dup' }] : [] };
      }
      // 3. Insert transaction
      if (sql.includes('INSERT INTO engagement.competitive_stat_transaction')) {
        transactions.push({
          id: params[0],
          season_id: params[1],
          subject_id: params[3],
          metric: sql.includes('MATCH_WIN') ? 'MATCH_WIN' : sql.includes('MATCH_LOSS') ? 'MATCH_LOSS' : 'SEASON_POINTS',
          delta: 1,
          source_type: 'MATCH_RESULT',
          source_id: params[6],
        });
        return { rowCount: 1 };
      }
      // 4. Select current statistic projection
      if (sql.includes('SELECT * FROM engagement.competitive_statistic')) {
        const found = statistics.get(params[1]);
        return { rows: found ? [found] : [] };
      }
      // 5. Insert initial projection
      if (sql.includes('INSERT INTO engagement.competitive_statistic')) {
        const isWinner = sql.includes(', 1, 1, 0, 0,');
        const row = {
          id: params[0],
          season_id: params[1],
          subject_id: params[3],
          matches_played: 1,
          matches_won: isWinner ? 1 : 0,
          matches_lost: isWinner ? 0 : 1,
          matches_drawn: 0,
          win_rate_bp: isWinner ? 10000 : 0,
          current_win_streak: isWinner ? 1 : 0,
          max_win_streak: isWinner ? 1 : 0,
          season_points: isWinner ? 3 : 0,
        };
        statistics.set(params[3], row);
        return { rows: [row], rowCount: 1 };
      }
      // 6. Update projection
      if (sql.includes('UPDATE engagement.competitive_statistic')) {
        const stat = Array.from(statistics.values()).find((s) => s.id === params[params.length - 1]);
        if (stat) {
          stat.matches_played = params[0];
          if (sql.includes('matches_won = $2')) stat.matches_won = params[1];
          if (sql.includes('matches_lost = $2')) stat.matches_lost = params[1];
          stat.current_win_streak = params[2];
          stat.max_win_streak = params[3];
          stat.win_rate_bp = params[4];
          if (params.length === 7) stat.season_points = params[5];
        }
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || adminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new CompetitiveStatsService(fakeAuth);

  // Match 1: User A wins, User B loses
  await (service as any).applyWinProjection(fakeTx,seasonId,'PLAYER',userWinnerId,gameId,null);
  await (service as any).applyLossProjection(fakeTx,seasonId,'PLAYER',userLoserId,gameId,null);

  const winnerStat1 = statistics.get(userWinnerId);
  assert.equal(winnerStat1.matches_played, 1);
  assert.equal(winnerStat1.matches_won, 1);
  assert.equal(winnerStat1.current_win_streak, 1);
  assert.equal(winnerStat1.max_win_streak, 1);
  assert.equal(winnerStat1.win_rate_bp, 10000); // 100.00%
  assert.equal(winnerStat1.season_points, 3);

  const loserStat1 = statistics.get(userLoserId);
  assert.equal(loserStat1.matches_played, 1);
  assert.equal(loserStat1.matches_lost, 1);
  assert.equal(loserStat1.current_win_streak, 0);
  assert.equal(loserStat1.max_win_streak, 0);

  // Match 2: User A loses to User B (Streak break scenario)
  await (service as any).applyWinProjection(fakeTx,seasonId,'PLAYER',userLoserId,gameId,null);
  await (service as any).applyLossProjection(fakeTx,seasonId,'PLAYER',userWinnerId,gameId,null);

  const userAAfterLoss = statistics.get(userWinnerId);
  assert.equal(userAAfterLoss.matches_played, 2);
  assert.equal(userAAfterLoss.matches_won, 1);
  assert.equal(userAAfterLoss.matches_lost, 1);
  assert.equal(userAAfterLoss.current_win_streak, 0, 'Loss breaks current win streak');
  assert.equal(userAAfterLoss.max_win_streak, 1, 'Max win streak is preserved despite loss');
  assert.equal(userAAfterLoss.win_rate_bp, 5000, 'Win rate is 50.00%');

  // Canonical replay/effect ownership must be proven by a future source-bound consumer.
});

test('CompetitiveStatsService: caller-selected compensation is blocked without canonical appeal authority', async () => {
  const adminId = randomUUID();
  const seasonId = randomUUID();
  const userId = randomUUID();
  const gameId = randomUUID();
  const txWinId = randomUUID();

  const transactions: any[] = [
    {
      id: txWinId,
      season_id: seasonId,
      subject_type: 'PLAYER',
      subject_id: userId,
      game_id: gameId,
      game_mode_id: null,
      metric: 'MATCH_WIN',
      delta: 1,
      source_type: 'MATCH_RESULT',
      source_id: randomUUID(),
      created_at: new Date(Date.now() - 10000).toISOString(),
    },
  ];

  let rebuiltStat: any = null;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('FROM engagement.competitive_stat_transaction WHERE id = $1')) {
        const found = transactions.find((t) => t.id === params[0]);
        return { rows: found ? [found] : [] };
      }
      if (sql.includes('INSERT INTO engagement.competitive_stat_transaction')) {
        const row = {
          id: params[0],
          season_id: params[1],
          subject_type: params[2],
          subject_id: params[3],
          game_id: params[4],
          game_mode_id: params[5],
          metric: params[6],
          delta: params[7],
          source_type: 'REVERSAL',
          source_id: params[8],
          reversal_ref_id: params[9],
          created_at: new Date().toISOString(),
        };
        transactions.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('SELECT metric, delta, created_at FROM engagement.competitive_stat_transaction')) {
        return { rows: transactions.map((t) => ({ metric: t.metric, delta: t.delta, created_at: t.created_at })) };
      }
      if (sql.includes('INSERT INTO engagement.competitive_statistic')) {
        rebuiltStat = {
          matches_played: params[5],
          matches_won: params[6],
          matches_lost: params[7],
          win_rate_bp: params[8],
          current_win_streak: params[9],
          max_win_streak: params[10],
          championships: params[11],
          season_points: params[12],
        };
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withStaffActor: async (_auth: unknown, capability: string, fn: any) => {assert.equal(capability,'SEASON_MANAGEMENT');return fn(fakeTx,adminId,{},'session');},
    requireStaffWithin: async (_tx: unknown,_actor: unknown,_session: unknown,capability: string) => {assert.equal(capability,'MODERATION');},
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || adminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new CompetitiveStatsService(fakeAuth);

  await assert.rejects(service.compensateMatchOutcome(
    `Bearer ${adminId}`,
    txWinId,
    'Appeal upheld: opponent disqualified for unfair equipment',
  ),{code:'CANONICAL_SOURCE_REQUIRED'});
  assert.equal(transactions.length,1);
  assert.equal(rebuiltStat,null);
});

test('LeaderboardService: enforces minimum matches for WIN_RATE and executes deterministic tie-breaking', async () => {
  const adminId = randomUUID();
  const seasonId = randomUUID();
  const gameId = randomUUID();
  const boardId = randomUUID();

  const definitions: any[] = [];
  const entries: any[] = [];

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if(sql.includes('SELECT status FROM engagement.season'))return {rows:[{status:definitions.length?'ACTIVE':'DRAFT'}]};
      if(sql.includes('SELECT season_id FROM engagement.leaderboard_definition'))return {rows:definitions.filter(d=>d.id===params[0])};
      // 1. Insert definition
      if (sql.includes('INSERT INTO engagement.leaderboard_definition')) {
        const row = {
          id: params[0],
          season_id: params[1],
          board_key: params[2],
          display_name: params[3],
          game_id: params[4],
          game_mode_id: params[5],
          participant_type: params[6],
          primary_metric: params[7],
          minimum_matches: params[8],
          rewarded: params[9],
        };
        definitions.push(row);
        return { rows: [row], rowCount: 1 };
      }
      // 2. Select definition
      if (sql.includes('FROM engagement.leaderboard_definition WHERE id = $1')) {
        const found = definitions.find((d) => d.id === params[0]);
        return { rows: found ? [found] : [] };
      }
      // 3. Candidate statistics query (Simulation with 3 players)
      if (sql.includes('FROM engagement.competitive_statistic s')) {
        // Player 1: 10 matches, 8 wins (80.00%)
        // Player 2: 10 matches, 8 wins (80.00%, updated later than Player 1)
        // Player 3: 1 match, 1 win (100.00% -> should be excluded by min_matches = 5)
        const minMatches = params[4];
        const allCandidates = [
          {
            subject_id: 'user-1',
            subject_name: 'Player One',
            metric_value: 8000,
            secondary_metric_value: 8,
            win_rate_bp: 8000,
            matches_played: 10,
            updated_at: '2026-10-01T10:00:00Z',
          },
          {
            subject_id: 'user-2',
            subject_name: 'Player Two',
            metric_value: 8000,
            secondary_metric_value: 8,
            win_rate_bp: 8000,
            matches_played: 10,
            updated_at: '2026-10-02T10:00:00Z',
          },
          {
            subject_id: 'user-3',
            subject_name: 'Lucky One-Game Player',
            metric_value: 10000,
            secondary_metric_value: 1,
            win_rate_bp: 10000,
            matches_played: 1,
            updated_at: '2026-10-03T10:00:00Z',
          },
        ];
        const filtered = allCandidates.filter((c) => c.matches_played >= minMatches);
        return { rows: filtered };
      }
      // 4. Delete entries
      if (sql.includes('DELETE FROM engagement.leaderboard_entry')) {
        entries.length = 0;
        return { rowCount: 1 };
      }
      // 5. Insert entries
      if (sql.includes('INSERT INTO engagement.leaderboard_entry')) {
        const row = {
          id: params[0],
          leaderboard_id: params[1],
          subject_id: params[2],
          subject_name: params[3],
          rank: params[4],
          metric_value: params[5],
          secondary_metric_value: params[6],
        };
        entries.push(row);
        return { rows: [row], rowCount: 1 };
      }
      // 6. Select entries
      if (sql.includes('FROM engagement.leaderboard_entry WHERE leaderboard_id = $1')) {
        return { rows: entries };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || adminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSystemTransaction: async (fn: any) => fn(fakeTx),
  };

  fakeAuth.withStaffActor=async(authHeader:string|undefined,capability:string,fn:any)=>{assert.equal(capability,'SEASON_MANAGEMENT');return fakeAuth.withSessionActor(authHeader,fn);};
  const service = new LeaderboardService(fakeAuth);

  // 1. Invariant: WIN_RATE requires minimum_matches >= 1
  await assert.rejects(
    service.createLeaderboardDefinition(`Bearer ${adminId}`, {
      seasonId,
      boardKey: 'win_rate_invalid',
      displayName: 'Win Rate Invalid',
      gameId,
      participantType: 'PLAYER',
      primaryMetric: 'WIN_RATE',
      minimumMatches: 0,
    }),
    BadRequestException,
  );

  // 2. Valid WIN_RATE Leaderboard Definition with min_matches = 5
  const definition = await service.createLeaderboardDefinition(`Bearer ${adminId}`, {
    seasonId,
    boardKey: 'aov_thong_tri',
    displayName: 'Thống Trị (Win Rate)',
    gameId,
    participantType: 'PLAYER',
    primaryMetric: 'WIN_RATE',
    minimumMatches: 5,
    rewarded: true,
  });
  assert.equal(definition.primary_metric, 'WIN_RATE');
  assert.equal(definition.minimum_matches, 5);

  // 3. Rebuild Leaderboard
  const rebuiltEntries = await service.rebuildLeaderboard(`Bearer ${adminId}`, definition.id);

  // Verification: Lucky 1-game player (100% win rate) is EXCLUDED because matches < 5
  assert.equal(rebuiltEntries.length, 2);
  assert.equal(rebuiltEntries[0].subject_id, 'user-1');
  assert.equal(rebuiltEntries[0].rank, 1, 'Player One ranks #1 via deterministic timestamp tie-break');
  assert.equal(rebuiltEntries[1].subject_id, 'user-2');
  assert.equal(rebuiltEntries[1].rank, 2, 'Player Two ranks #2');
});

test('Season and Leaderboard HTTP endpoints require auth and return 401 when unauthenticated', async (context) => {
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
    const seasonId = randomUUID();
    const boardId = randomUUID();

    // 1. Create Season without auth -> 401
    const resCreateSeason = await request(server)
      .post('/api/v1/admin/seasons')
      .send({
        code: 'SEASON-TEST',
        name: 'Test Season',
        startsAt: '2026-10-01T00:00:00Z',
        endsAt: '2026-12-31T23:59:59Z',
      });
    assert.equal(resCreateSeason.status, 401);

    // 2. Activate Season without auth -> 401
    const resActivate = await request(server).post(`/api/v1/admin/seasons/${seasonId}/activate`);
    assert.equal(resActivate.status, 401);

    // 3. Freeze Season without auth -> 401
    const resFreeze = await request(server).post(`/api/v1/admin/seasons/${seasonId}/freeze`);
    assert.equal(resFreeze.status, 401);

    // 4. Finalize Season without auth -> 401
    const resFinalize = await request(server).post(`/api/v1/admin/seasons/${seasonId}/finalize`);
    assert.equal(resFinalize.status, 401);

    // 5. Create Leaderboard without auth -> 401
    const resCreateBoard = await request(server)
      .post('/api/v1/admin/leaderboards')
      .send({
        seasonId,
        boardKey: 'test_board',
        displayName: 'Test Board',
        gameId: randomUUID(),
        participantType: 'PLAYER',
        primaryMetric: 'MATCH_WINS',
      });
    assert.equal(resCreateBoard.status, 401);

    // 6. Rebuild Leaderboard without auth -> 401
    const resRebuild = await request(server).post(`/api/v1/admin/leaderboards/${boardId}/rebuild`);
    assert.equal(resRebuild.status, 401);

    // 7. Get My Rank without auth -> 401
    const resMyRank = await request(server).get(`/api/v1/leaderboards/${boardId}/me`);
    assert.equal(resMyRank.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
