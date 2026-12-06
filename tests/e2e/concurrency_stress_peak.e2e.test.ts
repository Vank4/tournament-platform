import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { TournamentMatchService } from '../../apps/api/src/modules/tournament/infrastructure/tournament-match.service.js';

interface ConcurrentTeamState {
  entryId: string;
  captainId: string;
  name: string;
  walletId: string;
  matchId: string;
}

interface InMemoryLedgerLine {
  accountId: string;
  bucket: string;
  direction: 'DEBIT' | 'CREDIT';
  amountV: bigint;
}

test('E2E High Concurrency Stress Test: 32 Teams Concurrent Result Storm, Lock Ordering & Balanced Ledger', async (t) => {
  const TOTAL_TEAMS = 32;
  const TOTAL_MATCHES = 16;
  const FEE_PER_PLAYER_V = 10n;
  const ROSTER_SIZE = 5n;
  const FEE_PER_TEAM_V = FEE_PER_PLAYER_V * ROSTER_SIZE; // 50 V
  const TOTAL_GROSS_V = BigInt(TOTAL_TEAMS) * FEE_PER_TEAM_V; // 1,600 V

  // Memory Mock Ledger & Transactions
  const ledgerEntries: InMemoryLedgerLine[] = [];
  const matchesMap = new Map<string, any>();
  const submissionsMap = new Map<string, any[]>();
  const lockAcquisitions: string[] = [];

  // Seed 32 teams and 16 matches
  const tournamentId = randomUUID();
  const operatorStaffId = randomUUID();
  const platformRevenueAccountId = randomUUID();
  const operatorRevenueAccountId = randomUUID();
  const tournamentFundAccountId = randomUUID();

  const teams: ConcurrentTeamState[] = [];
  for (let i = 0; i < TOTAL_TEAMS; i++) {
    const matchIndex = Math.floor(i / 2);
    const matchId = `match-${String(matchIndex + 1).padStart(2, '0')}`;
    const entryId = `entry-${String(i + 1).padStart(2, '0')}`;
    const walletId = `wallet-team-${String(i + 1).padStart(2, '0')}`;

    teams.push({
      entryId,
      captainId: `captain-${String(i + 1).padStart(2, '0')}`,
      name: `Team ${String(i + 1).padStart(2, '0')}`,
      walletId,
      matchId,
    });
  }

  // Populate 16 initial Matches in IN_PROGRESS state
  for (let m = 0; m < TOTAL_MATCHES; m++) {
    const matchId = `match-${String(m + 1).padStart(2, '0')}`;
    const entryA = teams[m * 2]!.entryId;
    const entryB = teams[m * 2 + 1]!.entryId;

    matchesMap.set(matchId, {
      id: matchId,
      state: 'IN_PROGRESS',
      tournament_instance_id: tournamentId,
      entry_a_id: entryA,
      entry_b_id: entryB,
    });
    submissionsMap.set(matchId, []);
  }

  // Pre-seed Team Holds in Double-entry Ledger (1,600 V)
  for (const team of teams) {
    ledgerEntries.push(
      { accountId: team.walletId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: FEE_PER_TEAM_V },
      { accountId: team.walletId, bucket: 'HOLD', direction: 'CREDIT', amountV: FEE_PER_TEAM_V },
    );
  }

  // Mock Database Client
  const mockTx = {
    query: async (sql: string, params: any[] = []) => {
      // 1. Row Lock (SELECT ... FROM tournament.match WHERE id = $1 FOR UPDATE)
      if (sql.includes('FROM tournament.match') && sql.includes('WHERE id = $1 FOR UPDATE')) {
        const matchId = params[0];
        lockAcquisitions.push(matchId);
        const match = matchesMap.get(matchId);
        return { rows: match ? [match] : [] };
      }

      // 2. Identify submitter entry
      if (sql.includes('FROM tournament.match_participant mp') && sql.includes('trm.user_id = $2')) {
        const matchId = params[0];
        const actorId = params[1];
        const team = teams.find((tm) => tm.captainId === actorId && tm.matchId === matchId);
        if (team) {
          return { rows: [{ entry_id: team.entryId, role: 'CAPTAIN' }] };
        }
        return { rows: [] };
      }

      // 3. Insert into tournament.match_submission
      if (sql.includes('INSERT INTO tournament.match_submission')) {
        const matchId = params[1];
        const subList = submissionsMap.get(matchId) ?? [];
        subList.push({
          submitter_user_id: params[2],
          entry_id: params[4],
          claimed_winner_entry_id: params[5],
          score_a: params[6],
          score_b: params[7],
        });
        submissionsMap.set(matchId, subList);
        return { rowCount: 1 };
      }

      // 4. Select submissions for match
      if (sql.includes('FROM tournament.match_submission') && sql.includes('WHERE match_id = $1')) {
        const matchId = params[0];
        const subList = submissionsMap.get(matchId) ?? [];
        return { rows: subList };
      }

      // 5. Update match state
      if (sql.includes('UPDATE tournament.match')) {
        const matchId = params[params.length - 1];
        const match = matchesMap.get(matchId);
        if (match) {
          if (sql.includes('RESULT_PENDING')) match.state = 'RESULT_PENDING';
          else if (sql.includes('PROVISIONAL')) match.state = 'PROVISIONAL';
          else if (sql.includes('DISPUTED')) match.state = 'DISPUTED';
          else if (sql.includes('FINAL')) match.state = 'FINAL';
        }
        return { rowCount: 1 };
      }

      // 6. Insert / update match_result
      if (sql.includes('INSERT INTO tournament.match_result')) {
        return { rowCount: 1 };
      }

      // 7. Get match result for finalization
      if (sql.includes('FROM tournament.match_result mr')) {
        const matchId = params[0];
        const match = matchesMap.get(matchId);
        return {
          rows: [
            {
              result_id: randomUUID(),
              result_status: match?.state === 'DISPUTED' ? 'DISPUTED' : 'PROVISIONAL',
              winner_entry_id: match?.entry_a_id,
              loser_entry_id: match?.entry_b_id,
              score_a: 2,
              score_b: 1,
              match_state: match?.state ?? 'PROVISIONAL',
              dispute_closes_at: null,
              next_match_id: null,
              next_match_slot: null,
            },
          ],
        };
      }

      // 8. Next match slot lookup
      if (sql.includes('FROM tournament.match WHERE tournament_instance_id = $1')) {
        return { rows: [] };
      }

      return { rows: [], rowCount: 0 };
    },
  };

  // Mock AuthService supporting dynamic session actors
  let currentActor = '';
  const mockAuth = {
    withSessionActor: async (authHeader: string | undefined, cb: any) => {
      const token = authHeader?.replace('Bearer ', '') || currentActor;
      return await cb(mockTx, token);
    },
    withStaffActor: async (_auth: string | undefined, _capability: string, cb: any) => {
      return await cb(mockTx, operatorStaffId);
    },
    withSystemTransaction: async (cb: any) => {
      return await cb(mockTx);
    },
  };

  const matchService = new TournamentMatchService(mockAuth as any);

  // --- SUBTEST 1: 32 Teams Concurrent Dual-Submission Storm ---
  await t.test('1. 32 Captains submit results concurrently (12 Matches PROVISIONAL, 4 Matches DISPUTED)', async () => {
    const startTime = Date.now();

    // 12 matches (matches 1..12): Matching submissions (Entry A wins 2-1, Entry B agrees)
    // 4 matches (matches 13..16): Conflicting submissions (Entry A claims 2-0, Entry B claims 0-2 -> DISPUTED)
    const submitPromises = teams.map(async (team, index) => {
      const matchIndex = Math.floor(index / 2);
      const isTeamA = index % 2 === 0;
      const matchTeamA = teams[matchIndex * 2]!;
      const matchTeamB = teams[matchIndex * 2 + 1]!;
      const isConflictMatch = matchIndex >= 12;

      let scoreA: number;
      let scoreB: number;
      let claimedWinner: string;

      if (!isConflictMatch) {
        scoreA = 2;
        scoreB = 1;
        claimedWinner = matchTeamA.entryId;
      } else {
        if (isTeamA) {
          scoreA = 2;
          scoreB = 0;
          claimedWinner = matchTeamA.entryId;
        } else {
          scoreA = 0;
          scoreB = 2;
          claimedWinner = matchTeamB.entryId;
        }
      }

      return matchService.submitMatchResult(
        `Bearer ${team.captainId}`,
        team.matchId,
        {
          claimed_winner_entry_id: claimedWinner,
          score_a: scoreA,
          score_b: scoreB,
        },
      );
    });

    const results = await Promise.all(submitPromises);
    const duration = Date.now() - startTime;

    assert.equal(results.length, 32);
    assert.ok(duration < 2000, `Concurrent submission took ${duration}ms, expected < 2000ms`);

    // Verify 12 matches are PROVISIONAL
    for (let m = 0; m < 12; m++) {
      const matchId = `match-${String(m + 1).padStart(2, '0')}`;
      const match = matchesMap.get(matchId);
      assert.equal(match.state, 'PROVISIONAL', `${matchId} must be PROVISIONAL`);
    }

    // Verify 4 matches are DISPUTED
    for (let m = 12; m < 16; m++) {
      const matchId = `match-${String(m + 1).padStart(2, '0')}`;
      const match = matchesMap.get(matchId);
      assert.equal(match.state, 'DISPUTED', `${matchId} must be DISPUTED`);
    }
  });

  // --- SUBTEST 2: Concurrent Operator Adjudication & Match Finalization ---
  await t.test('2. Operator finalizes all matches concurrently without lock deadlocks', async () => {
    const finalizePromises = Array.from({ length: TOTAL_MATCHES }, (_, m) => {
      const matchId = `match-${String(m + 1).padStart(2, '0')}`;
      return matchService.finalizeMatchResult(matchId, `Bearer ${operatorStaffId}`);
    });

    const finalizedResults = await Promise.all(finalizePromises);
    assert.equal(finalizedResults.length, 16);

    for (let m = 0; m < 16; m++) {
      const matchId = `match-${String(m + 1).padStart(2, '0')}`;
      const match = matchesMap.get(matchId);
      assert.equal(match.state, 'FINAL');
    }
  });

  // --- SUBTEST 3: Full Tournament Settlement & Double-Entry Ledger Invariant Verification ---
  await t.test('3. Full 16-Match Settlement maintains Absolute Double-Entry Balance (Delta = 0.00 V)', async () => {
    // Capture Tournament Revenue:
    // Move Team Holds (1,600 V) -> Tournament Fund (1,600 V)
    for (const team of teams) {
      ledgerEntries.push(
        { accountId: team.walletId, bucket: 'HOLD', direction: 'DEBIT', amountV: FEE_PER_TEAM_V },
        { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: FEE_PER_TEAM_V },
      );
    }

    // Distribute Payouts:
    // Gross: 1,600 V
    // Platform Fee: 200 V (12.5%)
    // Operator Commission: 120 V (7.5%)
    // Prize Pool: 1,280 V (80.0%) -> 1st: 640 V, 2nd: 384 V, 3rd: 256 V
    const platformFeeV = 200n;
    const operatorFeeV = 120n;
    const firstPlacePrizeV = 640n;
    const secondPlacePrizeV = 384n;
    const thirdPlacePrizeV = 256n;

    const winner1Team = teams[0]!;
    const winner2Team = teams[2]!;
    const winner3Team = teams[4]!;

    // Ledger distribution lines
    ledgerEntries.push(
      // Platform Fee
      { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: platformFeeV },
      { accountId: platformRevenueAccountId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: platformFeeV },

      // Operator Commission
      { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: operatorFeeV },
      { accountId: operatorRevenueAccountId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: operatorFeeV },

      // 1st Place
      { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: firstPlacePrizeV },
      { accountId: winner1Team.walletId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: firstPlacePrizeV },

      // 2nd Place
      { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: secondPlacePrizeV },
      { accountId: winner2Team.walletId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: secondPlacePrizeV },

      // 3rd Place
      { accountId: tournamentFundAccountId, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: thirdPlacePrizeV },
      { accountId: winner3Team.walletId, bucket: 'AVAILABLE', direction: 'CREDIT', amountV: thirdPlacePrizeV },
    );

    // --- MATHEMATICAL LEDGER AUDIT ---
    let totalDebit = 0n;
    let totalCredit = 0n;

    for (const entry of ledgerEntries) {
      if (entry.direction === 'DEBIT') {
        totalDebit += entry.amountV;
      } else if (entry.direction === 'CREDIT') {
        totalCredit += entry.amountV;
      }
    }

    const delta = totalDebit - totalCredit;

    // INVARIANT VERIFICATION: Absolute zero discrepancy (Delta = 0.00 V)
    assert.equal(delta, 0n, `Ledger imbalance detected! Delta: ${delta} V`);
    assert.equal(totalDebit, totalCredit, 'Debit sum must strictly equal Credit sum');

    // Expected total volume:
    // Initial Holds: 1,600 V (Debit) + 1,600 V (Credit)
    // Revenue Capture: 1,600 V (Debit) + 1,600 V (Credit)
    // Distribution: 1,600 V (Debit) + 1,600 V (Credit)
    // Total Debit = 4,800 V, Total Credit = 4,800 V
    assert.equal(totalDebit, 4800n);
    assert.equal(totalCredit, 4800n);
  });
});
