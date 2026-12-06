import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import type { CreateSeasonDto } from '../domain/season.types.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';

@Injectable()
export class SeasonService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService) {}

  private async audit(
    tx: any,
    store: any,
    action: string,
    resourceType: string,
    resourceId: string,
    actorId: string,
    metadata: Record<string, unknown> = {},
  ) {
    if (store && typeof store.appendAudit === 'function') {
      await store.appendAudit(tx, {
        id: randomUUID(),
        actorId,
        action,
        resourceType,
        resourceId,
        correlationId: randomUUID(),
        metadata,
      });
    }
  }

  /**
   * Create a new draft season.
   */
  async createSeason(authorization: string | undefined, dto: CreateSeasonDto) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      const startsAt = new Date(dto.startsAt);
      const endsAt = new Date(dto.endsAt);
      if (!Number.isFinite(startsAt.getTime())||!Number.isFinite(endsAt.getTime())||startsAt >= endsAt) {
        throw new BadRequestException('Season startsAt must be before endsAt');
      }

      const seasonId = randomUUID();
      const insertSql = `
        INSERT INTO engagement.season (
          id, code, name, status, starts_at, ends_at, reward_policy_version,
          created_at, updated_at
        ) VALUES ($1, $2, $3, 'DRAFT', $4, $5, $6, clock_timestamp(), clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        seasonId,
        dto.code,
        dto.name,
        startsAt,
        endsAt,
        dto.rewardPolicyVersion ?? 'v1',
      ]);

      await this.audit(tx, store, 'SEASON_CREATED', 'engagement.season', seasonId, actorId, {
        code: dto.code,
        name: dto.name,
      });

      return res.rows[0];
    });
  }

  /**
   * Activate a season. Invariant: Only one season can be ACTIVE at any time.
   */
  async activateSeason(authorization: string | undefined, seasonId: string) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('engagement:season-activation',0))");
      const sRes = await tx.query('SELECT * FROM engagement.season WHERE id = $1 FOR UPDATE;', [seasonId]);
      if (sRes.rows.length === 0) {
        throw new NotFoundException('Season not found');
      }
      const season = sRes.rows[0];
      if (season.status === 'ACTIVE') {
        return season;
      }
      if(season.status!=='SCHEDULED')throw new BadRequestException('Only a scheduled season may activate');
      // Baseline requires an immutable approved reward/scope snapshot before activation.
      // Legacy schema has no such source producer yet; never infer approval from a status flag.
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Enter CLOSING phase: stops new activity enrollment while pending matches settle.
   */
  async beginSeasonClose(authorization: string | undefined, seasonId: string) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      const sRes = await tx.query('SELECT * FROM engagement.season WHERE id = $1 FOR UPDATE;', [seasonId]);
      if (sRes.rows.length === 0) {
        throw new NotFoundException('Season not found');
      }
      const season = sRes.rows[0];
      if (season.status !== 'ACTIVE') {
        throw new BadRequestException(`Cannot close season in ${season.status} status`);
      }

      const updateSql = `
        UPDATE engagement.season
        SET status = 'CLOSING', updated_at = clock_timestamp()
        WHERE id = $1
        RETURNING *;
      `;
      const res = await tx.query(updateSql, [seasonId]);

      await this.audit(tx, store, 'SEASON_CLOSING_BEGUN', 'engagement.season', seasonId, actorId, {});

      return res.rows[0];
    });
  }

  /**
   * Freeze leaderboards and capture candidate ranking snapshot.
   */
  async freezeLeaderboards(authorization: string | undefined, seasonId: string) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      const sRes = await tx.query('SELECT * FROM engagement.season WHERE id = $1 FOR UPDATE;', [seasonId]);
      if (sRes.rows.length === 0) {
        throw new NotFoundException('Season not found');
      }
      const season = sRes.rows[0];
      if (season.status !== 'CLOSING') {
        throw new BadRequestException(`Cannot freeze season leaderboards in ${season.status} status`);
      }

      // Update season status
      await tx.query(
        "UPDATE engagement.season SET status = 'LEADERBOARD_FROZEN', updated_at = clock_timestamp() WHERE id = $1;",
        [seasonId],
      );

      // Snapshot candidate ranks for all boards in this season
      const boardsRes = await tx.query('SELECT id FROM engagement.leaderboard_definition WHERE season_id = $1;', [
        seasonId,
      ]);
      for (const board of boardsRes.rows) {
        const entriesRes = await tx.query(
          'SELECT subject_id, subject_name, rank, metric_value, secondary_metric_value FROM engagement.leaderboard_entry WHERE leaderboard_id = $1 ORDER BY rank ASC;',
          [board.id],
        );

        const snapshotId = randomUUID();
        const snapshotSql = `
          INSERT INTO engagement.leaderboard_snapshot (
            id, season_id, leaderboard_id, snapshot_type, entries, created_at
          ) VALUES ($1, $2, $3, 'FROZEN_CANDIDATE', $4, clock_timestamp())
          ON CONFLICT (leaderboard_id, snapshot_type) DO NOTHING;
        `;
        await tx.query(snapshotSql, [snapshotId, seasonId, board.id, JSON.stringify(entriesRes.rows)]);
      }

      await this.audit(tx, store, 'SEASON_LEADERBOARDS_FROZEN', 'engagement.season', seasonId, actorId, {});

      const updated = await tx.query('SELECT * FROM engagement.season WHERE id = $1;', [seasonId]);
      return updated.rows[0];
    });
  }

  /**
   * Finalize season after all audit, anti-fraud and pending outcomes resolve.
   */
  async finalizeSeason(authorization:string|undefined,_seasonId:string){
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT',async()=>{throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');});
  }

  /**
   * Public query: get current active season.
   */
  async getActiveSeason() {
    return this.auth.withSystemTransaction(async (tx) => {
      const res = await tx.query("SELECT * FROM engagement.season WHERE status = 'ACTIVE' LIMIT 1;");
      return res.rows[0] ?? null;
    });
  }

  /**
   * Public query: get season details.
   */
  async getSeason(seasonId: string) {
    return this.auth.withSystemTransaction(async (tx) => {
      const res = await tx.query('SELECT * FROM engagement.season WHERE id = $1;', [seasonId]);
      if (res.rows.length === 0) {
        throw new NotFoundException('Season not found');
      }
      return res.rows[0];
    });
  }
}
