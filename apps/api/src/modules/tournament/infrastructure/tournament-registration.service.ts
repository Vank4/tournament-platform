import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { LocalAuthService, hashToken } from '../../identity/infrastructure/local-auth-service.js';
import { LocalRulesService } from '../../identity/infrastructure/local-rules-service.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import { idempotencyKey } from '../../../shared/validation/idempotency-key.js';
import {
  CreateTeamDto,
  JoinTeamDto,
  parseCreateTeamBody,
  parseJoinTeamBody,
} from '../domain/tournament-registration.types.js';

import { TournamentWindowService } from './tournament-window.service.js';
import { RegistrationPrerequisites } from '../application/registration-prerequisites.js';
import {TeamRosterQueryPort} from '../../team/application/team-roster-query-port.js';

const passwordOptions = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;

export { idempotencyKey };

@Injectable()
export class TournamentRegistrationService {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(LocalRulesService) private readonly rules: LocalRulesService,
    @Inject(TournamentWindowService) private readonly windowService: TournamentWindowService,
    @Inject(RegistrationPrerequisites) private readonly prerequisites: RegistrationPrerequisites = new RegistrationPrerequisites(),
    @Inject(TeamRosterQueryPort) private readonly teamRosters:TeamRosterQueryPort=new TeamRosterQueryPort(),
  ) {}

  /**
   * Tạo đội mới trong một Queue (Captain + Khóa cọc 10 V)
   */
  async createTeam(
    authorization: string | undefined,
    queueId: string,
    body: unknown,
    keyHeader: string | undefined,
    correlation: string,
  ) {
    const key = idempotencyKey(keyHeader);
    const dto = parseCreateTeamBody(body);
    const requestHash = hashToken(JSON.stringify({ queueId, name: dto.name, access_type: dto.access_type }));

    return this.rules.withEligibility(authorization, ['PLAYER_CODE_OF_CONDUCT'], async (tx, actor, store) => {
      await this.prerequisites.assertWithin(tx, actor);
      return (
      store.executeOnceWithin(tx, { actorId: actor, command: 'TOURNAMENT_CREATE_TEAM', key, requestHash }, async () => {
        // 1. Lock and validate Queue & Template/Pricing
        const qRes = await tx.query<{
          queue_id: string;
          phase: string;
          max_entries: number;
          claimed_entries: number;
          players_per_entry: number;
          fee_per_player_v: string;
        }>(
          `SELECT q.id AS queue_id, q.phase, q.max_entries, q.claimed_entries,
                  tt.players_per_entry, pp.fee_per_player_v::text
           FROM tournament.queue q
           JOIN tournament.tournament_instance ti ON ti.id = q.instance_id
           JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
           JOIN tournament.tournament_template tt ON tt.id = ss.template_id
           JOIN tournament.pricing_plan pp ON pp.id = ss.pricing_plan_id
           WHERE q.id = $1
           FOR UPDATE OF q,ti`,
          [queueId],
        );

        const queue = qRes.rows[0];
        if (!queue) throw new ApplicationError('QUEUE_NOT_FOUND');
        if (queue.phase !== 'FORMATION_OPEN') throw new ApplicationError('QUEUE_REGISTRATION_CLOSED');
        if (queue.claimed_entries >= queue.max_entries) throw new ApplicationError('QUEUE_CAPACITY_FULL');

        // 2. Invariant: User not active in any team in this queue
        const activeMember = await tx.query(
          `SELECT 1 FROM team.tournament_team_member WHERE queue_id = $1 AND user_id = $2 AND state = 'ACTIVE'`,
          [queueId, actor],
        );
        if (activeMember.rowCount) throw new ApplicationError('ALREADY_IN_TEAM');

        // 3. Invariant: User not having active hold in this queue
        const activeHold = await tx.query(
          `SELECT 1 FROM wallet.participation_hold WHERE queue_id = $1 AND user_id = $2 AND status = 'HELD'`,
          [queueId, actor],
        );
        if (activeHold.rowCount) throw new ApplicationError('ACTIVE_HOLD_EXISTS');

        // 4. Invariant: Unique team name per queue (case-insensitive)
        const nameConflict = await tx.query(
          `SELECT 1 FROM team.tournament_team WHERE queue_id = $1 AND lower(name) = lower($2)`,
          [queueId, dto.name],
        );
        if (nameConflict.rowCount) throw new ApplicationError('TEAM_NAME_CONFLICT');

        // 5. Wallet check & Ledger Participation Hold movement
        const userWallet = (
          await tx.query<{ id: string }>(
            `SELECT id FROM wallet.wallet_account WHERE user_id = $1 AND account_type = 'USER' FOR UPDATE`,
            [actor],
          )
        ).rows[0];
        if (!userWallet) throw new ApplicationError('WALLET_NOT_INITIALIZED');

        const holdAmountV = BigInt(queue.fee_per_player_v);
        const balanceRes = await tx.query<{ available_v: string }>(
          `SELECT COALESCE(sum(CASE WHEN e.bucket = 'AVAILABLE' THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount_v::numeric ELSE -e.amount_v::numeric END ELSE 0 END), 0)::text AS available_v
           FROM wallet.ledger_entry e WHERE e.account_id = $1`,
          [userWallet.id],
        );
        const availableV = BigInt(balanceRes.rows[0]?.available_v ?? '0');
        if (availableV < holdAmountV) throw new ApplicationError('INSUFFICIENT_V');

        const ledgerTxId = randomUUID();
        const businessRef = `HOLD_${queueId.slice(0, 8)}_${actor.slice(0, 8)}_${randomUUID().slice(0, 8)}`;
        const journalHash = hashToken(
          JSON.stringify({
            purpose: 'SANDBOX_INTERNAL_MOVEMENT',
            lines: [
              { accountId: userWallet.id, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: holdAmountV.toString() },
              { accountId: userWallet.id, bucket: 'HELD', direction: 'CREDIT', amountV: holdAmountV.toString() },
            ],
          }),
        );

        await tx.query(
          `INSERT INTO wallet.ledger_transaction (id, business_reference, request_hash, purpose)
           VALUES ($1, $2, $3, 'SANDBOX_INTERNAL_MOVEMENT')`,
          [ledgerTxId, businessRef, journalHash],
        );
        await tx.query(
          `INSERT INTO wallet.ledger_entry (transaction_id, line_no, account_id, bucket, direction, amount_v)
           VALUES ($1, 1, $2, 'AVAILABLE', 'DEBIT', $3), ($1, 2, $2, 'HELD', 'CREDIT', $3)`,
          [ledgerTxId, userWallet.id, holdAmountV.toString()],
        );
        await tx.query(`UPDATE wallet.wallet_account SET version = version + 1 WHERE id = $1`, [userWallet.id]);

        // 6. Create Tournament Team
        const teamId = randomUUID();
        const passwordHash = dto.access_type === 'PASSWORD_PROTECTED' && dto.password
          ? await argon2.hash(dto.password, passwordOptions)
          : null;

        await tx.query(
          `INSERT INTO team.tournament_team (id, queue_id, name, access_type, password_hash, captain_user_id, status, member_count, max_members)
           VALUES ($1, $2, $3, $4, $5, $6, 'FORMING', 1, $7)`,
          [teamId, queueId, dto.name, dto.access_type, passwordHash, actor, queue.players_per_entry],
        );

        // 7. Create Captain Member
        const memberId = randomUUID();
        await tx.query(
          `INSERT INTO team.tournament_team_member (id, team_id, queue_id, user_id, role, state)
           VALUES ($1, $2, $3, $4, 'CAPTAIN', 'ACTIVE')`,
          [memberId, teamId, queueId, actor],
        );

        // 8. Create Participation Hold Record
        const holdId = randomUUID();
        await tx.query(
          `INSERT INTO wallet.participation_hold (id, user_id, queue_id, team_id, amount_v, status, ledger_transaction_id)
           VALUES ($1, $2, $3, $4, $5, 'HELD', $6)`,
          [holdId, actor, queueId, teamId, holdAmountV.toString(), ledgerTxId],
        );

        // 9. Update Queue claimed entries & Claim slot if available
        await tx.query(`UPDATE tournament.queue SET claimed_entries = claimed_entries + 1, updated_at = clock_timestamp() WHERE id = $1`, [queueId]);

        // Claim slot in queue_team_slot if rows exist
        await tx.query(
          `UPDATE tournament.queue_team_slot
           SET status = 'CLAIMED', claimed_team_id = $1
           WHERE id = (
             SELECT id FROM tournament.queue_team_slot
             WHERE queue_id = $2 AND status = 'AVAILABLE'
             ORDER BY slot_number ASC LIMIT 1
           )`,
          [teamId, queueId],
        );

        // 10. Audit
        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'TOURNAMENT_TEAM_CREATED',
          resourceType: 'TOURNAMENT_TEAM',
          resourceId: teamId,
          correlationId: correlation,
          metadata: { queue_id: queueId, name: dto.name, hold_id: holdId, amount_v: holdAmountV.toString() },
        });

        return {
          status: 201,
          body: {
            id: teamId,
            queue_id: queueId,
            name: dto.name,
            access_type: dto.access_type,
            captain_user_id: actor,
            member_count: 1,
            max_members: queue.players_per_entry,
            status: 'FORMING',
            hold: {
              id: holdId,
              amount_v: holdAmountV.toString(),
              status: 'HELD',
            },
          },
        };
      }));
    });
  }

  /**
   * Gia nhập đội trong Queue (Member + Khóa cọc 10 V)
   */
  async joinTeam(
    authorization: string | undefined,
    teamId: string,
    body: unknown,
    keyHeader: string | undefined,
    correlation: string,
  ) {
    const key = idempotencyKey(keyHeader);
    const dto = parseJoinTeamBody(body);
    const requestHash = hashToken(JSON.stringify({ teamId }));

    return this.rules.withEligibility(authorization, ['PLAYER_CODE_OF_CONDUCT'], async (tx, actor, store) => {
      await this.prerequisites.assertWithin(tx, actor);
      return (
      store.executeOnceWithin(tx, { actorId: actor, command: 'TOURNAMENT_JOIN_TEAM', key, requestHash }, async () => {
        // 1. Lock Team and its Queue & Pricing
        const teamRes = await tx.query<{
          team_id: string;
          queue_id: string;
          name: string;
          access_type: string;
          password_hash: string | null;
          captain_user_id: string;
          team_status: string;
          member_count: number;
          max_members: number;
          phase: string;
          fee_per_player_v: string;
          schedule_slot_id: string;
          required_entries: number;
        }>(
          `SELECT t.id AS team_id, t.queue_id, t.name, t.access_type, t.password_hash,
                  t.captain_user_id, t.status AS team_status, t.member_count, t.max_members,
                  q.phase, pp.fee_per_player_v::text,
                  ss.id AS schedule_slot_id, tt.required_entries
           FROM team.tournament_team t
           JOIN tournament.queue q ON q.id = t.queue_id
           JOIN tournament.tournament_instance ti ON ti.id = q.instance_id
           JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
           JOIN tournament.tournament_template tt ON tt.id = ss.template_id
           JOIN tournament.pricing_plan pp ON pp.id = ss.pricing_plan_id
           WHERE t.id = $1
           FOR UPDATE OF t`,
          [teamId],
        );

        const team = teamRes.rows[0];
        if (!team) throw new ApplicationError('TEAM_NOT_FOUND');
        if (!['FORMATION_OPEN', 'CONSOLIDATION'].includes(team.phase)) {
          throw new ApplicationError('QUEUE_REGISTRATION_CLOSED');
        }
        if (team.team_status !== 'FORMING' || team.member_count >= team.max_members) {
          throw new ApplicationError('TEAM_FULL');
        }

        // 2. Validate Password if protected
        if (team.access_type === 'PASSWORD_PROTECTED') {
          if (!dto.password || !team.password_hash) throw new ApplicationError('TEAM_PASSWORD_INVALID');
          const valid = await argon2.verify(team.password_hash, dto.password);
          if (!valid) throw new ApplicationError('TEAM_PASSWORD_INVALID');
        }

        // 3. Invariants: User not in team, no active hold in queue
        const activeMember = await tx.query(
          `SELECT 1 FROM team.tournament_team_member WHERE queue_id = $1 AND user_id = $2 AND state = 'ACTIVE'`,
          [team.queue_id, actor],
        );
        if (activeMember.rowCount) throw new ApplicationError('ALREADY_IN_TEAM');

        const activeHold = await tx.query(
          `SELECT 1 FROM wallet.participation_hold WHERE queue_id = $1 AND user_id = $2 AND status = 'HELD'`,
          [team.queue_id, actor],
        );
        if (activeHold.rowCount) throw new ApplicationError('ACTIVE_HOLD_EXISTS');

        // 4. Wallet check & Ledger Participation Hold movement
        const userWallet = (
          await tx.query<{ id: string }>(
            `SELECT id FROM wallet.wallet_account WHERE user_id = $1 AND account_type = 'USER' FOR UPDATE`,
            [actor],
          )
        ).rows[0];
        if (!userWallet) throw new ApplicationError('WALLET_NOT_INITIALIZED');

        const holdAmountV = BigInt(team.fee_per_player_v);
        const balanceRes = await tx.query<{ available_v: string }>(
          `SELECT COALESCE(sum(CASE WHEN e.bucket = 'AVAILABLE' THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount_v::numeric ELSE -e.amount_v::numeric END ELSE 0 END), 0)::text AS available_v
           FROM wallet.ledger_entry e WHERE e.account_id = $1`,
          [userWallet.id],
        );
        const availableV = BigInt(balanceRes.rows[0]?.available_v ?? '0');
        if (availableV < holdAmountV) throw new ApplicationError('INSUFFICIENT_V');

        const ledgerTxId = randomUUID();
        const businessRef = `HOLD_${team.queue_id.slice(0, 8)}_${actor.slice(0, 8)}_${randomUUID().slice(0, 8)}`;
        const journalHash = hashToken(
          JSON.stringify({
            purpose: 'SANDBOX_INTERNAL_MOVEMENT',
            lines: [
              { accountId: userWallet.id, bucket: 'AVAILABLE', direction: 'DEBIT', amountV: holdAmountV.toString() },
              { accountId: userWallet.id, bucket: 'HELD', direction: 'CREDIT', amountV: holdAmountV.toString() },
            ],
          }),
        );

        await tx.query(
          `INSERT INTO wallet.ledger_transaction (id, business_reference, request_hash, purpose)
           VALUES ($1, $2, $3, 'SANDBOX_INTERNAL_MOVEMENT')`,
          [ledgerTxId, businessRef, journalHash],
        );
        await tx.query(
          `INSERT INTO wallet.ledger_entry (transaction_id, line_no, account_id, bucket, direction, amount_v)
           VALUES ($1, 1, $2, 'AVAILABLE', 'DEBIT', $3), ($1, 2, $2, 'HELD', 'CREDIT', $3)`,
          [ledgerTxId, userWallet.id, holdAmountV.toString()],
        );
        await tx.query(`UPDATE wallet.wallet_account SET version = version + 1 WHERE id = $1`, [userWallet.id]);

        // 5. Add Member
        const memberId = randomUUID();
        await tx.query(
          `INSERT INTO team.tournament_team_member (id, team_id, queue_id, user_id, role, state)
           VALUES ($1, $2, $3, $4, 'MEMBER', 'ACTIVE')`,
          [memberId, teamId, team.queue_id, actor],
        );

        // 6. Add Participation Hold Record
        const holdId = randomUUID();
        await tx.query(
          `INSERT INTO wallet.participation_hold (id, user_id, queue_id, team_id, amount_v, status, ledger_transaction_id)
           VALUES ($1, $2, $3, $4, $5, 'HELD', $6)`,
          [holdId, actor, team.queue_id, teamId, holdAmountV.toString(), ledgerTxId],
        );

        // 7. Update Team & Queue Readiness
        const newCount = team.member_count + 1;
        const isReady = newCount === team.max_members;
        const nextStatus = isReady ? 'READY' : 'FORMING';

        await tx.query(
          `UPDATE team.tournament_team
           SET member_count = $1, status = $2, updated_at = clock_timestamp()
           WHERE id = $3`,
          [newCount, nextStatus, teamId],
        );

        if (isReady) {
          const qUp = await tx.query<{ ready_entries: number; max_entries: number }>(
            `UPDATE tournament.queue
             SET ready_entries = ready_entries + 1, updated_at = clock_timestamp()
             WHERE id = $1
             RETURNING ready_entries, max_entries`,
            [team.queue_id],
          );

          const qRow = qUp.rows[0];
          if (qRow && qRow.ready_entries >= qRow.max_entries) {
            await tx.query(
              `UPDATE tournament.tournament_instance
               SET status = 'CAPACITY_FILLED'
               WHERE id = (SELECT instance_id FROM tournament.queue WHERE id = $1)`,
              [team.queue_id],
            );
            await this.windowService.spawnNextInstanceWithin(tx, team.schedule_slot_id, team.required_entries);
          }
        }

        // 8. Audit
        await store.appendAudit(tx, {
          id: randomUUID(),
          actorId: actor,
          action: 'TOURNAMENT_TEAM_JOINED',
          resourceType: 'TOURNAMENT_TEAM',
          resourceId: teamId,
          correlationId: correlation,
          metadata: { queue_id: team.queue_id, member_id: memberId, new_count: newCount, ready: isReady },
        });

        return {
          status: 200,
          body: {
            team_id: teamId,
            member_id: memberId,
            role: 'MEMBER',
            member_count: newCount,
            max_members: team.max_members,
            team_status: nextStatus,
            hold: {
              id: holdId,
              amount_v: holdAmountV.toString(),
              status: 'HELD',
            },
          },
        };
      }));
    });
  }

  // Canonical withdrawal is owned by CanonicalRegistrationTransactions; no legacy Wallet SQL path.
  async getQueueTeams(authorization: string | undefined, queueId: string) {
    return this.auth.withSessionActor(authorization, async (tx) => {
      const qRes = await tx.query<{ id: string }>(
        `SELECT id FROM tournament.queue WHERE id = $1`,
        [queueId],
      );
      if (!qRes.rowCount) throw new ApplicationError('QUEUE_NOT_FOUND');

      return this.teamRosters.queueWithin(tx,queueId);
    });
  }
}
