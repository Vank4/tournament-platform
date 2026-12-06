import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import type { CreateLeaderboardDefinitionDto } from '../domain/leaderboard.types.js';

@Injectable()
export class LeaderboardService {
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
   * Create a data-driven leaderboard definition.
   * Invariant: WIN_RATE requires minimum_matches to prevent 1-match 100% distortion.
   */
  async createLeaderboardDefinition(authorization: string | undefined, dto: CreateLeaderboardDefinitionDto) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      const season=(await tx.query<{status:string}>('SELECT status FROM engagement.season WHERE id=$1 FOR UPDATE',[dto.seasonId])).rows[0];
      if(!season||!['DRAFT','SCHEDULED'].includes(season.status))throw new BadRequestException('Season scope is locked');
      if (dto.primaryMetric === 'WIN_RATE' && (!dto.minimumMatches || dto.minimumMatches < 1)) {
        throw new BadRequestException('WIN_RATE leaderboard requires minimumMatches >= 1');
      }

      const boardId = randomUUID();
      const insertSql = `
        INSERT INTO engagement.leaderboard_definition (
          id, season_id, board_key, display_name, game_id, game_mode_id,
          participant_type, primary_metric, minimum_matches, rewarded, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        boardId,
        dto.seasonId,
        dto.boardKey,
        dto.displayName,
        dto.gameId,
        dto.gameModeId ?? null,
        dto.participantType,
        dto.primaryMetric,
        dto.minimumMatches ?? 0,
        dto.rewarded ?? false,
      ]);

      await this.audit(
        tx,
        store,
        'LEADERBOARD_DEFINITION_CREATED',
        'engagement.leaderboard_definition',
        boardId,
        actorId,
        { boardKey: dto.boardKey, primaryMetric: dto.primaryMetric },
      );

      return res.rows[0];
    });
  }

  /**
   * Rebuilds leaderboard entries from competitive statistics projection with deterministic tie-breaking.
   */
  async rebuildLeaderboard(authorization: string | undefined, leaderboardId: string) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async (tx, actorId, store) => {
      const parent=(await tx.query<{season_id:string}>('SELECT season_id FROM engagement.leaderboard_definition WHERE id=$1',[leaderboardId])).rows[0];
      if(!parent)throw new NotFoundException('Leaderboard definition not found');
      const season=(await tx.query<{status:string}>('SELECT status FROM engagement.season WHERE id=$1 FOR UPDATE',[parent.season_id])).rows[0];
      if(!season||!['DRAFT','ACTIVE','CLOSING'].includes(season.status))throw new BadRequestException('Season ranking is frozen');
      const bRes = await tx.query('SELECT * FROM engagement.leaderboard_definition WHERE id = $1 FOR UPDATE;', [
        leaderboardId,
      ]);
      if (bRes.rows.length === 0) {
        throw new NotFoundException('Leaderboard definition not found');
      }
      const board = bRes.rows[0];

      // Query eligible candidate statistics
      let metricColumn = 'matches_won';
      if (board.primary_metric === 'MAX_WIN_STREAK') {
        metricColumn = 'max_win_streak';
      } else if (board.primary_metric === 'CHAMPIONSHIPS') {
        metricColumn = 'championships';
      } else if (board.primary_metric === 'WIN_RATE') {
        metricColumn = 'win_rate_bp';
      } else if (board.primary_metric === 'SEASON_POINTS') {
        metricColumn = 'season_points';
      }

      const candidateSql = `
        SELECT
          s.subject_id,
          COALESCE(u.username, s.subject_id::text) AS subject_name,
          s.${metricColumn} AS metric_value,
          s.matches_won AS secondary_metric_value,
          s.win_rate_bp,
          s.updated_at
        FROM engagement.competitive_statistic s
        LEFT JOIN identity.user_account u ON u.id = s.subject_id
        WHERE s.season_id = $1
          AND s.game_id = $2
          AND s.game_mode_id IS NOT DISTINCT FROM $3
          AND s.subject_type = $4
          AND s.matches_played >= $5
        ORDER BY
          s.${metricColumn} DESC,
          s.matches_won DESC,
          s.win_rate_bp DESC,
          s.updated_at ASC;
      `;
      const candidates = await tx.query(candidateSql, [
        board.season_id,
        board.game_id,
        board.game_mode_id,
        board.participant_type,
        board.minimum_matches,
      ]);

      // Delete existing entries
      await tx.query('DELETE FROM engagement.leaderboard_entry WHERE leaderboard_id = $1;', [leaderboardId]);

      // Insert ranked entries
      const entries: any[] = [];
      let currentRank = 1;
      for (const c of candidates.rows) {
        const entryId = randomUUID();
        const entrySql = `
          INSERT INTO engagement.leaderboard_entry (
            id, leaderboard_id, subject_id, subject_name, rank,
            metric_value, secondary_metric_value, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, clock_timestamp())
          RETURNING *;
        `;
        const inserted = await tx.query(entrySql, [
          entryId,
          leaderboardId,
          c.subject_id,
          c.subject_name,
          currentRank,
          c.metric_value,
          c.secondary_metric_value,
        ]);
        entries.push(inserted.rows[0]);
        currentRank++;
      }

      await this.audit(
        tx,
        store,
        'LEADERBOARD_REBUILT',
        'engagement.leaderboard_definition',
        leaderboardId,
        actorId,
        { entryCount: entries.length },
      );

      return entries;
    });
  }

  /**
   * Public query: get leaderboard Top N entries.
   */
  async getLeaderboard(leaderboardId: string, limit = 50) {
    if(!Number.isInteger(limit)||limit<1||limit>100)throw new BadRequestException('Invalid leaderboard limit');
    return this.auth.withSystemTransaction(async (tx) => {
      const bRes = await tx.query('SELECT * FROM engagement.leaderboard_definition WHERE id = $1;', [leaderboardId]);
      if (bRes.rows.length === 0) {
        throw new NotFoundException('Leaderboard not found');
      }

      const entries = await tx.query(
        'SELECT * FROM engagement.leaderboard_entry WHERE leaderboard_id = $1 ORDER BY rank ASC LIMIT $2;',
        [leaderboardId, limit],
      );

      return {
        definition: bRes.rows[0],
        entries: entries.rows,
      };
    });
  }

  /**
   * Get my ranking position on a leaderboard.
   */
  async getMyLeaderboardRank(authorization: string | undefined, leaderboardId: string) {
    return this.auth.withSessionActor(authorization, async (tx, actorId) => {
      const entry = await tx.query(
        'SELECT * FROM engagement.leaderboard_entry WHERE leaderboard_id = $1 AND subject_id = $2;',
        [leaderboardId, actorId],
      );
      if (entry.rows.length === 0) {
        return null;
      }
      return entry.rows[0];
    });
  }
}
