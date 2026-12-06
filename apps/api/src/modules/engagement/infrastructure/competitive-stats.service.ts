import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type {
  RecordMatchOutcomeDto,
  RecordTournamentOutcomeDto,
  CompetitiveStatisticRecord,
} from '../domain/competitive-stats.types.js';

@Injectable()
export class CompetitiveStatsService {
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

  /** Legacy caller-selected outcomes are not canonical result evidence. */
  async recordMatchOutcome(authorization: string | undefined, _dto: RecordMatchOutcomeDto) {
    return this.auth.withStaffActor(authorization, 'SEASON_MANAGEMENT', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  async recordTournamentOutcome(authorization: string | undefined, _dto: RecordTournamentOutcomeDto) {
    return this.auth.withStaffActor(authorization, 'SEASON_MANAGEMENT', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /** A caller-selected transaction and reason are not an independently resolved appeal. */
  async compensateMatchOutcome(authorization: string | undefined, _transactionId: string, _reason: string) {
    return this.auth.withStaffActor(authorization, 'SEASON_MANAGEMENT', async (tx, actor, _store, sid) => {
      await this.auth.requireStaffWithin(tx,actor,sid,'MODERATION');
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Winner projection logic:
   * matches_won + 1, current_win_streak + 1, max_win_streak = max(max_win_streak, current_win_streak).
   */
  private async applyWinProjection(
    tx: any,
    seasonId: string,
    subjectType: string,
    subjectId: string,
    gameId: string,
    gameModeId?: string,
  ) {
    const existing = await tx.query(
      `SELECT * FROM engagement.competitive_statistic
       WHERE season_id = $1 AND subject_id = $2 AND game_id = $3 AND game_mode_id IS NOT DISTINCT FROM $4
       FOR UPDATE;`,
      [seasonId, subjectId, gameId, gameModeId ?? null],
    );

    if (existing.rows.length === 0) {
      const insertSql = `
        INSERT INTO engagement.competitive_statistic (
          id, season_id, subject_type, subject_id, game_id, game_mode_id,
          matches_played, matches_won, matches_lost, matches_drawn,
          win_rate_bp, current_win_streak, max_win_streak, season_points, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 1, 1, 0, 0, 10000, 1, 1, 3, clock_timestamp());
      `;
      await tx.query(insertSql, [randomUUID(), seasonId, subjectType, subjectId, gameId, gameModeId ?? null]);
    } else {
      const cur = existing.rows[0];
      const matchesPlayed = cur.matches_played + 1;
      const matchesWon = cur.matches_won + 1;
      const currentStreak = cur.current_win_streak + 1;
      const maxStreak = Math.max(cur.max_win_streak, currentStreak);
      const winRateBp = Math.round((matchesWon / matchesPlayed) * 10000);
      const seasonPoints = cur.season_points + 3;

      const updateSql = `
        UPDATE engagement.competitive_statistic SET
          matches_played = $1, matches_won = $2,
          current_win_streak = $3, max_win_streak = $4,
          win_rate_bp = $5, season_points = $6, updated_at = clock_timestamp()
        WHERE id = $7;
      `;
      await tx.query(updateSql, [
        matchesPlayed,
        matchesWon,
        currentStreak,
        maxStreak,
        winRateBp,
        seasonPoints,
        cur.id,
      ]);
    }
  }

  /**
   * Loser projection logic:
   * matches_lost + 1, current_win_streak = 0 (breaks streak!), max_win_streak PRESERVED.
   */
  private async applyLossProjection(
    tx: any,
    seasonId: string,
    subjectType: string,
    subjectId: string,
    gameId: string,
    gameModeId?: string,
  ) {
    const existing = await tx.query(
      `SELECT * FROM engagement.competitive_statistic
       WHERE season_id = $1 AND subject_id = $2 AND game_id = $3 AND game_mode_id IS NOT DISTINCT FROM $4
       FOR UPDATE;`,
      [seasonId, subjectId, gameId, gameModeId ?? null],
    );

    if (existing.rows.length === 0) {
      const insertSql = `
        INSERT INTO engagement.competitive_statistic (
          id, season_id, subject_type, subject_id, game_id, game_mode_id,
          matches_played, matches_won, matches_lost, matches_drawn,
          win_rate_bp, current_win_streak, max_win_streak, season_points, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 1, 0, 1, 0, 0, 0, 0, 0, clock_timestamp());
      `;
      await tx.query(insertSql, [randomUUID(), seasonId, subjectType, subjectId, gameId, gameModeId ?? null]);
    } else {
      const cur = existing.rows[0];
      const matchesPlayed = cur.matches_played + 1;
      const matchesWon = cur.matches_won;
      const matchesLost = cur.matches_lost + 1;
      const currentStreak = 0; // LOSS breaks current streak
      const maxStreak = cur.max_win_streak; // Max streak PRESERVED!
      const winRateBp = Math.round((matchesWon / matchesPlayed) * 10000);

      const updateSql = `
        UPDATE engagement.competitive_statistic SET
          matches_played = $1, matches_lost = $2,
          current_win_streak = $3, max_win_streak = $4,
          win_rate_bp = $5, updated_at = clock_timestamp()
        WHERE id = $6;
      `;
      await tx.query(updateSql, [matchesPlayed, matchesLost, currentStreak, maxStreak, winRateBp, cur.id]);
    }
  }

  /**
   * Deterministically rebuilds subject projection from all historical transactions.
   */
  async rebuildSubjectProjection(
    tx: any,
    seasonId: string,
    subjectId: string,
    gameId: string,
    gameModeId: string | null,
  ) {
    const txHistory = await tx.query(
      `
      SELECT metric, delta, created_at
      FROM engagement.competitive_stat_transaction
      WHERE season_id = $1 AND subject_id = $2 AND game_id = $3 AND game_mode_id IS NOT DISTINCT FROM $4
      ORDER BY created_at ASC;
    `,
      [seasonId, subjectId, gameId, gameModeId],
    );

    let matchesPlayed = 0;
    let matchesWon = 0;
    let matchesLost = 0;
    let championships = 0;
    let seasonPoints = 0;
    let currentStreak = 0;
    let maxStreak = 0;

    for (const r of txHistory.rows) {
      if (r.metric === 'MATCH_WIN') {
        matchesPlayed += r.delta;
        matchesWon += r.delta;
        if (r.delta > 0) {
          currentStreak += r.delta;
          if (currentStreak > maxStreak) maxStreak = currentStreak;
        } else {
          currentStreak = Math.max(0, currentStreak + r.delta);
        }
      } else if (r.metric === 'MATCH_LOSS') {
        matchesPlayed += r.delta;
        matchesLost += r.delta;
        if (r.delta > 0) {
          currentStreak = 0;
        }
      } else if (r.metric === 'TOURNAMENT_CHAMPIONSHIP') {
        championships += r.delta;
      } else if (r.metric === 'SEASON_POINTS') {
        seasonPoints += r.delta;
      }
    }

    const winRateBp = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 10000) : 0;

    const upsertSql = `
      INSERT INTO engagement.competitive_statistic (
        id, season_id, subject_type, subject_id, game_id, game_mode_id,
        matches_played, matches_won, matches_lost, matches_drawn,
        win_rate_bp, current_win_streak, max_win_streak, championships, season_points, updated_at
      ) VALUES ($1, $2, 'PLAYER', $3, $4, $5, $6, $7, $8, 0, $9, $10, $11, $12, $13, clock_timestamp())
      ON CONFLICT (season_id, subject_id, game_id, game_mode_id) DO UPDATE SET
        matches_played = EXCLUDED.matches_played,
        matches_won = EXCLUDED.matches_won,
        matches_lost = EXCLUDED.matches_lost,
        win_rate_bp = EXCLUDED.win_rate_bp,
        current_win_streak = EXCLUDED.current_win_streak,
        max_win_streak = EXCLUDED.max_win_streak,
        championships = EXCLUDED.championships,
        season_points = EXCLUDED.season_points,
        updated_at = clock_timestamp();
    `;
    await tx.query(upsertSql, [
      randomUUID(),
      seasonId,
      subjectId,
      gameId,
      gameModeId,
      matchesPlayed,
      matchesWon,
      matchesLost,
      winRateBp,
      currentStreak,
      maxStreak,
      championships,
      seasonPoints,
    ]);
  }

  /**
   * Get player stats for a season.
   */
  async getPlayerStats(seasonId: string, userId: string): Promise<CompetitiveStatisticRecord[]> {
    return this.auth.withSystemTransaction(async (tx) => {
      const res = await tx.query(
        'SELECT * FROM engagement.competitive_statistic WHERE season_id = $1 AND subject_id = $2;',
        [seasonId, userId],
      );
      return res.rows;
    });
  }
}
