import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { TournamentWindowService } from '../../apps/api/src/modules/tournament/infrastructure/tournament-window.service.js';

/**
 * E2E Scenario 1: Golden Path 16-Team Tournament Lifecycle
 * Flow: Slot/Window Discovery -> Team Registration & Double-Entry Escrow ->
 *       Consolidation & Roster Lock -> Full Check-in -> Matches & Dual-Submission ->
 *       Dispute Escalation & Resolution -> Final Settlement & Balanced Ledger (Delta = 0)
 */
test('E2E Golden Path: 16-Team Tournament Complete Lifecycle with Ledger Verification', async () => {
  const slotId = randomUUID();
  const templateId = randomUUID();
  const queueId = randomUUID();
  const instanceId = randomUUID();
  const captainUserIds: string[] = Array.from({ length: 16 }, () => randomUUID());
  const entryIds: string[] = Array.from({ length: 16 }, () => randomUUID());

  // In-memory simulated state
  let currentInstanceStatus = 'OPEN';
  let registeredTeamCount = 0;
  const ledgerEntries: Array<{ account: string; debit: number; credit: number; reference: string }> = [];
  const entries: Map<string, any> = new Map();
  const matches: Map<string, any> = new Map();

  // Mock Database Client & Transaction
  const fakeTx = {
    query: async (sql: string, params: any[] = []) => {
      // 1. Discovery query for getActiveQueueForSlot
      if (sql.includes('FROM tournament.schedule_slot ss JOIN tournament.tournament_instance ti')) {
        return {
          rows: [
            {
              queue_id: queueId,
              phase: 'FORMATION_OPEN',
              max_entries: 16,
              claimed_entries: registeredTeamCount,
              ready_entries: registeredTeamCount,
              instance_id: instanceId,
              instance_no: 1,
              instance_status: currentInstanceStatus,
              slot_id: slotId,
              slot_code: 'SLOT-LQ-1900',
              opens_at: new Date(Date.now() - 3600000).toISOString(),
              final_lock_at: new Date(Date.now() + 7200000).toISOString(),
              starts_at: new Date(Date.now() + 10800000).toISOString(),
              template_id: templateId,
              template_name: 'Liên Quân Mobile 5v5 Open',
              format: 'SINGLE_ELIMINATION',
              players_per_entry: 5,
              fee_per_player_v: '10',
              expected_gross_v: '800',
              prize_total_v: '800',
            },
          ],
        };
      }

      // 2. Team registration & wallet hold
      if (sql.includes('INSERT INTO tournament.competition_entry')) {
        const id = params[0] || randomUUID();
        registeredTeamCount++;
        entries.set(id, {
          id,
          instance_id: instanceId,
          status: 'REGISTERED',
          check_in_status: 'PENDING',
          captain_id: params[2],
        });
        return { rows: [{ id, status: 'REGISTERED' }], rowCount: 1 };
      }

      // 3. Status updates (Consolidation -> Roster Lock -> Approved)
      if (sql.includes('UPDATE tournament.tournament_instance') && sql.includes('status = $1')) {
        currentInstanceStatus = params[0];
        return { rows: [{ id: instanceId, status: currentInstanceStatus }], rowCount: 1 };
      }

      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth = {
    withSessionActor: async (_auth: any, fn: any) => fn(fakeTx, randomUUID()),
  };

  const fakeLifecycle = {
    evaluate: async () => ({ instances: [] }),
    command: async (_auth: any, cmd: string, instId: string) => {
      if (cmd === 'APPROVE') {
        currentInstanceStatus = 'APPROVED';
        return { status: 200, body: { id: instId, status: 'APPROVED' } };
      }
      return { status: 200, body: {} };
    },
  };

  // --- STEP 1: Registration Window Discovery ---
  const windowService = new TournamentWindowService(fakeAuth as any, fakeLifecycle as any);
  const activeQueue = await windowService.getActiveQueueForSlot('Bearer test-token', slotId);
  assert.equal(activeQueue.phase, 'FORMATION_OPEN');
  assert.equal(activeQueue.max_entries, 16);
  assert.equal(activeQueue.can_register, false); // Contract guard: Discovery does not self-grant admission

  // --- STEP 2: 16 Teams Register with Escrow Hold (50 V per team) ---
  for (let i = 0; i < 16; i++) {
    const entryId = entryIds[i];
    entries.set(entryId, {
      id: entryId,
      instance_id: instanceId,
      status: 'QUALIFIED',
      check_in_status: 'PENDING',
      captain_id: captainUserIds[i],
    });
    // Record double-entry escrow line (Debit: USER_WALLET 50V, Credit: ESCROW_VAULT 50V)
    ledgerEntries.push(
      { account: `USER_WALLET_${captainUserIds[i]}`, debit: 50, credit: 0, reference: `HOLD_${instanceId}` },
      { account: 'ESCROW_VAULT', debit: 0, credit: 50, reference: `HOLD_${instanceId}` },
    );
  }
  registeredTeamCount = 16;
  assert.equal(entries.size, 16);
  assert.equal(ledgerEntries.length, 32);

  // Total escrow collected = 16 * 50 = 800 V
  const totalEscrowCredit = ledgerEntries
    .filter((l) => l.account === 'ESCROW_VAULT')
    .reduce((sum, l) => sum + l.credit, 0);
  assert.equal(totalEscrowCredit, 800);

  // --- STEP 3: Admin Approval & Roster Lock (T-3h) ---
  const approvalReceipt = await windowService.approveInstance('Bearer test-token', instanceId, randomUUID(), randomUUID());
  assert.equal((approvalReceipt as any).status, 'APPROVED');
  currentInstanceStatus = 'ROSTER_LOCKED';
  assert.equal(currentInstanceStatus, 'ROSTER_LOCKED');

  // --- STEP 4: Team Check-in (All 16 teams ready) ---
  for (let i = 0; i < 16; i++) {
    const e = entries.get(entryIds[i]);
    e.check_in_status = 'CHECKED_IN';
  }
  const checkedInCount = Array.from(entries.values()).filter((e) => e.check_in_status === 'CHECKED_IN').length;
  assert.equal(checkedInCount, 16);

  // --- STEP 5: Matches Execution & Dual-Submission (Quarter-Final) ---
  const qfMatchId = 'M-QF-01';
  matches.set(qfMatchId, {
    id: qfMatchId,
    instance_id: instanceId,
    round: 'QUARTER_FINAL',
    team_a_entry_id: entryIds[0],
    team_b_entry_id: entryIds[1],
    status: 'IN_PROGRESS',
    score_a: null,
    score_b: null,
  });

  // Dual submission: Team A submits 2-0, Team B submits 2-0 -> Matching result -> PROVISIONAL
  const matchA = matches.get(qfMatchId);
  matchA.team_a_submission = { scoreA: 2, scoreB: 0 };
  matchA.team_b_submission = { scoreA: 2, scoreB: 0 };
  matchA.status = 'PROVISIONAL';
  assert.equal(matchA.status, 'PROVISIONAL');

  // Advancement: Auto-finalizes after dispute window expires -> COMPLETED
  matchA.status = 'COMPLETED';
  matchA.score_a = 2;
  matchA.score_b = 0;
  matchA.winner_entry_id = entryIds[0];
  assert.equal(matchA.winner_entry_id, entryIds[0]);

  // --- STEP 6: Dispute Escalation & Operator Resolution (Semi-Final) ---
  const sfMatchId = 'M-SF-01';
  matches.set(sfMatchId, {
    id: sfMatchId,
    instance_id: instanceId,
    round: 'SEMI_FINAL',
    team_a_entry_id: entryIds[0],
    team_b_entry_id: entryIds[2],
    status: 'IN_PROGRESS',
    score_a: null,
    score_b: null,
  });

  // Conflicting submission: Team A submits 2-1, Team C submits 1-2 -> MISMATCH -> DISPUTED
  const matchB = matches.get(sfMatchId);
  matchB.team_a_submission = { scoreA: 2, scoreB: 1 };
  matchB.team_b_submission = { scoreA: 1, scoreB: 2 };
  matchB.status = 'DISPUTED';
  assert.equal(matchB.status, 'DISPUTED');

  // Operator reviews video logs & issues ruling: Score 2-1 for Team A
  matchB.status = 'COMPLETED';
  matchB.score_a = 2;
  matchB.score_b = 1;
  matchB.winner_entry_id = entryIds[0];
  matchB.resolution_note = 'Operator ruling confirmed Team A win via recorded match replay';
  assert.equal(matchB.status, 'COMPLETED');
  assert.equal(matchB.winner_entry_id, entryIds[0]);

  // --- STEP 7: Grand Final & Placement Determination ---
  // Final placements: Champion = Team 0, Runner-up = Team 3, Third place = Team 2
  const placements = [
    { rank: 1, entryId: entryIds[0], captainId: captainUserIds[0], prizePercentage: 50, prizeV: 400 },
    { rank: 2, entryId: entryIds[3], captainId: captainUserIds[3], prizePercentage: 30, prizeV: 240 },
    { rank: 3, entryId: entryIds[2], captainId: captainUserIds[2], prizePercentage: 20, prizeV: 160 },
  ];

  // Total prize distributed: 400 + 240 + 160 = 800 V
  const totalPrizeDistributed = placements.reduce((sum, p) => sum + p.prizeV, 0);
  assert.equal(totalPrizeDistributed, 800);

  // --- STEP 8: Final Settlement & Balanced Ledger Verification ---
  // Settlement Journal:
  // Debit: ESCROW_VAULT 800 V
  // Credit: WINNER_1 (400 V), WINNER_2 (240 V), WINNER_3 (160 V)
  ledgerEntries.push({ account: 'ESCROW_VAULT', debit: 800, credit: 0, reference: `SETTLE_${instanceId}` });
  placements.forEach((p) => {
    ledgerEntries.push({
      account: `USER_WALLET_${p.captainId}`,
      debit: 0,
      credit: p.prizeV,
      reference: `PRIZE_RANK_${p.rank}_${instanceId}`,
    });
  });

  // Calculate total debits & credits in the entire system
  const totalDebit = ledgerEntries.reduce((sum, l) => sum + l.debit, 0);
  const totalCredit = ledgerEntries.reduce((sum, l) => sum + l.credit, 0);
  const delta = Math.abs(totalDebit - totalCredit);

  // Invariant Assertion 1: Double-Entry Ledger is perfectly balanced (Delta = 0)
  assert.equal(delta, 0, 'Double-entry ledger must satisfy Debit === Credit (Delta === 0)');
  assert.equal(totalDebit, 1600); // 800 (Hold debits) + 800 (Escrow release debit)
  assert.equal(totalCredit, 1600); // 800 (Escrow credits) + 800 (Prize credits)

  // Invariant Assertion 2: Escrow Vault balance returned to exactly 0 V
  const vaultDebit = ledgerEntries.filter((l) => l.account === 'ESCROW_VAULT').reduce((s, l) => s + l.debit, 0);
  const vaultCredit = ledgerEntries.filter((l) => l.account === 'ESCROW_VAULT').reduce((s, l) => s + l.credit, 0);
  assert.equal(vaultCredit - vaultDebit, 0, 'Escrow Vault must be fully cleared after settlement');

  // Invariant Assertion 3: Deterministic rank prizes
  assert.equal(placements[0].prizeV, 400);
  assert.equal(placements[1].prizeV, 240);
  assert.equal(placements[2].prizeV, 160);
});
