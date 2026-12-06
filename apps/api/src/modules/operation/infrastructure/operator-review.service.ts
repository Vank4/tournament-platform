import { Injectable, BadRequestException, NotFoundException, ForbiddenException, Inject, Optional, ServiceUnavailableException } from '@nestjs/common';
import {LocalAssignmentService,assignmentFields} from './local-assignment-service.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import {
  AssignOperatorDto,
  SubmitOperatorReviewDto,
  OperatorTrustTier,
} from '../domain/operator-review.types.js';

@Injectable()
export class OperatorReviewService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService,@Optional() @Inject(LocalAssignmentService) private readonly assignments?:LocalAssignmentService) {}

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
   * Assign an operator to a tournament instance.
   */
  async assignOperator(authorization: string | undefined, dto: AssignOperatorDto,key?:string,correlation=randomUUID()) {
    if(!this.assignments)throw new ServiceUnavailableException();
    return (await this.assignments.assign(authorization,assignmentFields(dto),idempotencyKey(key),correlation)).body;
  }

  /**
   * Confirm, activate and complete operator assignment upon tournament completion.
   */
  async completeOperatorAssignment(authorization: string | undefined, assignmentId: string,key?:string,correlation=randomUUID()) {
    if(!this.assignments)throw new ServiceUnavailableException();
    return (await this.assignments.complete(authorization,assignmentId,idempotencyKey(key),correlation)).body;
  }

  /**
   * Submit an operator review.
   * Invariant: Participant-only (must be locked roster member in this completed tournament instance).
   * Invariant: Low rating does NOT automatically trigger sanctions (requires formal report & case).
   */
  async submitOperatorReview(
    authorization: string | undefined,
    instanceId: string,
    dto: SubmitOperatorReviewDto,
  ) {
    return this.auth.withSessionActor(authorization, async (tx, reviewerId, store) => {
      if (dto.rating < 1 || dto.rating > 5) {
        throw new BadRequestException('Rating must be between 1 and 5');
      }

      // Check instance is completed
      const instRes = await tx.query('SELECT status FROM tournament.tournament_instance WHERE id = $1;', [instanceId]);
      if (instRes.rows.length === 0) {
        throw new NotFoundException('Tournament instance not found');
      }
      if (instRes.rows[0].status !== 'COMPLETED') {
        throw new BadRequestException('Operator review is only allowed after tournament is COMPLETED');
      }

      // Find completed operator assignment
      const assignRes = await tx.query(
        `SELECT * FROM operation.operator_assignment WHERE tournament_instance_id = $1 AND state = 'COMPLETED';`,
        [instanceId],
      );
      if (assignRes.rows.length === 0) {
        throw new BadRequestException('No completed operator assignment found for this tournament');
      }
      const assignment = assignRes.rows[0];

      // Reviewer cannot review oneself
      if (reviewerId === assignment.operator_user_id) {
        throw new ForbiddenException('Cannot review yourself');
      }

      // Participant-only guard: Check if reviewer was a valid roster member
      const memberRes = await tx.query(
        `
        SELECT 1 FROM tournament.competition_entry ce
        JOIN tournament.tournament_roster_member rm ON rm.competition_entry_id = ce.id
        WHERE ce.tournament_instance_id = $1 AND rm.user_id = $2;
      `,
        [instanceId, reviewerId],
      );
      if (memberRes.rows.length === 0) {
        throw new ForbiddenException('OPERATOR_REVIEW_NOT_ELIGIBLE: Only registered participants can review operators');
      }

      // Check duplicate review
      const existingReview = await tx.query(
        'SELECT id FROM operation.operator_review WHERE operator_assignment_id = $1 AND reviewer_user_id = $2;',
        [assignment.id, reviewerId],
      );
      if (existingReview.rows.length > 0) {
        throw new BadRequestException('OPERATOR_REVIEW_ALREADY_EXISTS: You have already reviewed this operator');
      }

      const reviewId = randomUUID();
      const insertSql = `
        INSERT INTO operation.operator_review (
          id, operator_assignment_id, tournament_instance_id, operator_user_id,
          reviewer_user_id, rating, comment, moderation_state, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'PUBLISHED', clock_timestamp(), clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        reviewId,
        assignment.id,
        instanceId,
        assignment.operator_user_id,
        reviewerId,
        dto.rating,
        dto.comment ?? null,
      ]);

      // Record reliability event
      const eventId = randomUUID();
      await tx.query(
        `
        INSERT INTO operation.operator_reliability_event (
          id, operator_user_id, event_type, source_id, score_impact_bp, details, created_at
        ) VALUES ($1, $2, 'REVIEW_RECEIVED', $3, $4, $5, clock_timestamp());
      `,
        [eventId, assignment.operator_user_id, reviewId, dto.rating * 100, JSON.stringify({ reviewerId, rating: dto.rating })],
      );

      // Rebuild operator reputation snapshot (LOW RATING NEVER AUTO-SANCTIONS)
      await this.recalculateReputation(tx, assignment.operator_user_id);

      await this.audit(
        tx,
        store,
        'OPERATOR_REVIEW_SUBMITTED',
        'operation.operator_review',
        reviewId,
        reviewerId,
        { instanceId, assignmentId: assignment.id, operatorUserId: assignment.operator_user_id, rating: dto.rating },
      );

      return res.rows[0];
    });
  }

  /**
   * Recalculates operator reputation snapshot deterministically.
   */
  private async recalculateReputation(tx: any, operatorUserId: string) {
    // 1. Total & completed assignments
    const assignStats = await tx.query(
      `
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE state = 'COMPLETED')::int AS completed,
        COUNT(*) FILTER (WHERE state = 'NO_SHOW')::int AS no_shows,
        COUNT(*) FILTER (WHERE state = 'LATE_CANCELLED')::int AS late_cancels
      FROM operation.operator_assignment
      WHERE operator_user_id = $1;
    `,
      [operatorUserId],
    );
    const { total, completed, no_shows, late_cancels } = assignStats.rows[0] ?? {
      total: 0,
      completed: 0,
      no_shows: 0,
      late_cancels: 0,
    };

    // 2. Average rating
    const ratingStats = await tx.query(
      `
      SELECT
        COUNT(*)::int AS count,
        COALESCE(AVG(rating), 0)::numeric(3, 2) AS avg_rating
      FROM operation.operator_review
      WHERE operator_user_id = $1 AND moderation_state = 'PUBLISHED';
    `,
      [operatorUserId],
    );
    const avgRating = parseFloat(ratingStats.rows[0]?.avg_rating ?? '0');
    const avgRatingBp = Math.round(avgRating * 100);

    // 3. Compute 0..100 Reputation Score
    let score = 100 - no_shows * 25 - late_cancels * 15;
    if (ratingStats.rows[0]?.count > 0) {
      const ratingModifier = Math.round((avgRating - 3) * 5);
      score += ratingModifier;
    }
    score = Math.max(0, Math.min(100, score));

    // 4. Trust tier
    let tier: OperatorTrustTier = 'PROBATION';
    if (completed >= 10 && no_shows === 0 && score >= 90) {
      tier = 'TRUSTED';
    } else if (completed >= 2 && score >= 70) {
      tier = 'QUALIFIED';
    }

    const upsertSql = `
      INSERT INTO operation.operator_reputation_snapshot (
        operator_user_id, total_assignments, completed_assignments,
        no_show_count, late_cancel_count, average_rating_bp,
        reputation_score, tier, policy_version, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'v1', clock_timestamp())
      ON CONFLICT (operator_user_id) DO UPDATE SET
        total_assignments = EXCLUDED.total_assignments,
        completed_assignments = EXCLUDED.completed_assignments,
        no_show_count = EXCLUDED.no_show_count,
        late_cancel_count = EXCLUDED.late_cancel_count,
        average_rating_bp = EXCLUDED.average_rating_bp,
        reputation_score = EXCLUDED.reputation_score,
        tier = EXCLUDED.tier,
        updated_at = clock_timestamp()
      WHERE operation.operator_reputation_snapshot.policy_version = 'v1';
    `;
    await tx.query(upsertSql, [
      operatorUserId,
      total,
      completed,
      no_shows,
      late_cancels,
      avgRatingBp,
      score,
      tier,
    ]);
  }

  /**
   * Get public reviews for an operator.
   */
  async getOperatorReviews(operatorUserId: string) {
    return this.auth.withSystemTransaction(async (tx) => {
      const res = await tx.query(
        `SELECT id, tournament_instance_id, rating, comment, created_at
         FROM operation.operator_review
         WHERE operator_user_id = $1 AND moderation_state = 'PUBLISHED'
         ORDER BY created_at DESC,id DESC LIMIT 101;`,
        [operatorUserId],
      );
      if(res.rows.length>100)throw new ServiceUnavailableException('Review history requires pagination');
      return res.rows;
    });
  }

  /**
   * Get operator reputation snapshot.
   */
  async getOperatorReputation(operatorUserId: string) {
    return this.auth.withSystemTransaction(async (tx) => {
      const res = await tx.query(
        `SELECT * FROM operation.operator_reputation_snapshot WHERE operator_user_id = $1;`,
        [operatorUserId],
      );
      return res.rows[0] ?? null;
    });
  }
}
