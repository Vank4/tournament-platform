import { Injectable, BadRequestException, NotFoundException, ForbiddenException, Inject, Optional } from '@nestjs/common';
import {ParticipationSanctionScopePort} from '../application/participation-sanction-scope-port.js';
import {participationScopeInput} from './participation-scope-input.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {strictFields,uuid} from '../../../shared/security/staff-mutation.js';
import {idempotencyKey} from '../../../shared/validation/idempotency-key.js';
import {hashToken} from '../../identity/infrastructure/local-auth-service.js';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import {
  CreateReportDto,
  OpenModerationCaseDto,
  RecordViolationDto,
  ApplySanctionDto,
  SubmitAppealDto,
  ResolveAppealDto,
} from '../domain/moderation.types.js';

@Injectable()
export class ModerationService {
  constructor(@Inject(LocalAuthService) private readonly auth: LocalAuthService,@Optional() @Inject(ParticipationSanctionScopePort) private readonly scopes?:ParticipationSanctionScopePort) {}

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
   * Submit a community report (Signal only; many reports MUST NOT auto-ban).
   */
  async createReport(authorization: string | undefined, dto: CreateReportDto) {
    return this.auth.withSessionActor(authorization, async (tx, reporterId, store) => {
      if (dto.subjectUserId && reporterId === dto.subjectUserId) {
        throw new BadRequestException('Cannot report yourself');
      }

      const reportId = randomUUID();
      const insertSql = `
        INSERT INTO moderation.report (
          id, reporter_user_id, target_type, target_id, subject_user_id,
          reason_code, details, evidence_urls, status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING', clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        reportId,
        reporterId,
        dto.targetType,
        dto.targetId,
        dto.subjectUserId ?? null,
        dto.reasonCode,
        dto.details ?? null,
        dto.evidenceUrls ?? [],
      ]);

      await this.audit(tx, store, 'MODERATION_REPORT_CREATED', 'moderation.report', reportId, reporterId, {
        targetType: dto.targetType,
        targetId: dto.targetId,
        reasonCode: dto.reasonCode,
      });

      return res.rows[0];
    });
  }

  /**
   * List reports for admin/staff investigation.
   */
  async listReports(authorization: string | undefined, status?: string) {
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx) => {
      let query = 'SELECT * FROM moderation.report';
      const params: any[] = [];
      if (status) {
        query += ' WHERE status = $1';
        params.push(status);
      }
      query += ' ORDER BY created_at DESC;';
      const res = await tx.query(query, params);
      return res.rows;
    });
  }

  /**
   * Open a formal moderation case.
   */
  async openModerationCase(authorization: string | undefined, dto: OpenModerationCaseDto) {
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx, moderatorId, store) => {
      const caseId = randomUUID();
      const caseNumber = `CASE-${Date.now()}-${randomUUID().slice(0, 4).toUpperCase()}`;

      const insertSql = `
        INSERT INTO moderation.moderation_case (
          id, case_number, subject_user_id, state, priority, assigned_moderator_id,
          summary, opened_at, created_at, updated_at
        ) VALUES ($1, $2, $3, 'OPEN', $4, $5, $6, clock_timestamp(), clock_timestamp(), clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        caseId,
        caseNumber,
        dto.subjectUserId,
        dto.priority ?? 'MEDIUM',
        dto.assignedModeratorId ?? moderatorId,
        dto.summary,
      ]);

      if (dto.linkedReportIds && dto.linkedReportIds.length > 0) {
        await tx.query(
          `UPDATE moderation.report SET status = 'LINKED_TO_CASE', moderation_case_id = $1 WHERE id = ANY($2::uuid[]);`,
          [caseId, dto.linkedReportIds],
        );
      }

      await this.audit(tx, store, 'MODERATION_CASE_OPENED', 'moderation.moderation_case', caseId, moderatorId, {
        caseNumber,
        subjectUserId: dto.subjectUserId,
      });

      return res.rows[0];
    });
  }

  /**
   * Record a formal violation in a moderation case.
   */
  async recordViolation(authorization: string | undefined, dto: RecordViolationDto) {
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx, actorId, store) => {
      const caseRes = await tx.query('SELECT * FROM moderation.moderation_case WHERE id = $1 FOR UPDATE;', [dto.caseId]);
      if (caseRes.rows.length === 0) {
        throw new NotFoundException('Moderation case not found');
      }
      const mCase = caseRes.rows[0];
      if (mCase.state === 'DISMISSED' || mCase.state === 'RESOLVED') {
        throw new BadRequestException('Cannot record violation on closed case');
      }

      const violationId = randomUUID();
      const insertSql = `
        INSERT INTO moderation.violation (
          id, case_id, subject_user_id, violation_type, severity, occurred_at,
          evidence_refs, decision_actor_id, notes, created_at
        ) VALUES ($1, $2, $3, $4, $5, clock_timestamp(), $6, $7, $8, clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        violationId,
        dto.caseId,
        dto.subjectUserId,
        dto.violationType,
        dto.severity,
        JSON.stringify(dto.evidenceRefs ?? []),
        actorId,
        dto.notes ?? null,
      ]);

      await tx.query(
        `UPDATE moderation.moderation_case SET state = 'UNDER_REVIEW', updated_at = clock_timestamp() WHERE id = $1;`,
        [dto.caseId],
      );

      await this.audit(tx, store, 'MODERATION_VIOLATION_RECORDED', 'moderation.violation', violationId, actorId, {
        caseId: dto.caseId,
        subjectUserId: dto.subjectUserId,
        violationType: dto.violationType,
      });

      return res.rows[0];
    });
  }

  /**
   * Apply a sanction from the Sanction Ladder (0..5).
   * Maker-checker requirement: ACCOUNT_PERMANENT_BAN starts in DRAFT and requires senior approval.
   */
  async applySanction(authorization: string | undefined, dto: ApplySanctionDto, key?:string) {
    const scope=participationScopeInput(dto?.participationScope,dto?.sanctionType);
    if(scope){
      strictFields(dto,['caseId','violationId','subjectUserId','sanctionType','reason','durationHours','appealWindowDays','participationScope'],['caseId','violationId','subjectUserId','sanctionType','reason']);
      uuid(dto.caseId);uuid(dto.violationId);uuid(dto.subjectUserId);idempotencyKey(key);
      if(typeof dto.reason!=='string'||!dto.reason.trim()||dto.reason.length>2048||[dto.durationHours,dto.appealWindowDays].some(n=>n!==undefined&&(!Number.isInteger(n)||n<=0||n>8760)))throw new BadRequestException();
    }
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx, actorId, store) => {
      const work=async()=>{
      const caseRes = await tx.query('SELECT * FROM moderation.moderation_case WHERE id = $1 FOR UPDATE;', [dto.caseId]);
      if (caseRes.rows.length === 0) {
        throw new NotFoundException('Moderation case not found');
      }

      const violRes = await tx.query('SELECT * FROM moderation.violation WHERE id = $1;', [dto.violationId]);
      if (violRes.rows.length === 0) {
        throw new NotFoundException('Violation not found');
      }
      if(scope){
        if(caseRes.rows[0].subject_user_id!==dto.subjectUserId||violRes.rows[0].subject_user_id!==dto.subjectUserId||violRes.rows[0].case_id!==dto.caseId)throw new BadRequestException('Violation and case must belong to the subject');
        if(!this.scopes)throw new ApplicationError('PARTICIPATION_RESTRICTION_SOURCE_REQUIRED');
        await this.scopes.assertWithin(tx,scope);await this.auth.limit('participation-sanction-actor',actorId);
      }

      const sanctionId = randomUUID();
      const isPermanentBan = dto.sanctionType === 'ACCOUNT_PERMANENT_BAN';
      const isWarning = dto.sanctionType === 'WARNING';

      let expiresAt: Date | null = null;
      if (!isPermanentBan && !isWarning && dto.durationHours) {
        expiresAt = new Date(Date.now() + dto.durationHours * 3600 * 1000);
      }

      const appealWindowDays = dto.appealWindowDays ?? 14;
      const appealDeadline = new Date(Date.now() + appealWindowDays * 24 * 3600 * 1000);

      // Maker-checker invariant: Permanent ban starts in DRAFT unless approved by another senior
      const initialState = isPermanentBan ? 'DRAFT' : 'ACTIVE';

      const insertSql = `
        INSERT INTO moderation.sanction (
          id, case_id, violation_id, subject_user_id, sanction_type, state,
          reason, effective_from, expires_at, appeal_deadline, issued_by_id,
          created_at, updated_at, participation_scope, participation_game_id, participation_instance_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, clock_timestamp(), $8, $9, $10, clock_timestamp(), clock_timestamp(), $11, $12, $13)
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        sanctionId,
        dto.caseId,
        dto.violationId,
        dto.subjectUserId,
        dto.sanctionType,
        initialState,
        dto.reason,
        expiresAt,
        appealDeadline,
        actorId,
        scope?.kind??null,scope?.gameId??null,scope?.tournamentInstanceId??null,
      ]);

      if (dto.sanctionType === 'ACCOUNT_TEMP_SUSPENSION') {
        await tx.query(
          `UPDATE identity.user_account SET status = 'TEMPORARILY_SUSPENDED', version = version + 1 WHERE id = $1;`,
          [dto.subjectUserId],
        );
      }

      await tx.query(
        `UPDATE moderation.moderation_case SET state = 'ACTIONED', updated_at = clock_timestamp() WHERE id = $1;`,
        [dto.caseId],
      );

      await this.audit(tx, store, 'MODERATION_SANCTION_APPLIED', 'moderation.sanction', sanctionId, actorId, {
        caseId: dto.caseId,
        violationId: dto.violationId,
        subjectUserId: dto.subjectUserId,
        sanctionType: dto.sanctionType,
        state: initialState,
      });

      return res.rows[0];
      };
      if(scope)return (await store.executeOnceWithin(tx,{actorId,command:'APPLY_PARTICIPATION_SANCTION',key:idempotencyKey(key),requestHash:hashToken(JSON.stringify(dto))},async()=>{const s=await work();return {status:201,body:{id:s.id,subject_user_id:s.subject_user_id,sanction_type:s.sanction_type,state:s.state,participation_scope:s.participation_scope,participation_game_id:s.participation_game_id,participation_instance_id:s.participation_instance_id,expires_at:s.expires_at,appeal_deadline:s.appeal_deadline}};})).body;
      return work();
    });
  }

  /**
   * Maker-checker senior approval for ACCOUNT_PERMANENT_BAN.
   * Invariant: Approver MUST NOT be the issuing actor.
   */
  async approvePermanentBan(authorization: string | undefined, sanctionId: string) {
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx, approverId, store) => {
      const sRes = await tx.query('SELECT * FROM moderation.sanction WHERE id = $1 FOR UPDATE;', [sanctionId]);
      if (sRes.rows.length === 0) {
        throw new NotFoundException('Sanction not found');
      }
      const sanction = sRes.rows[0];


      if (sanction.sanction_type !== 'ACCOUNT_PERMANENT_BAN') {
        throw new BadRequestException('Sanction is not a permanent ban');
      }
      if (sanction.state !== 'DRAFT') {
        throw new BadRequestException(`Sanction is already in ${sanction.state} state`);
      }
      if (approverId === sanction.issued_by_id) {
        throw new ForbiddenException('Maker-checker invariant: Approver cannot be the issuing actor');
      }

      const updateSql = `
        UPDATE moderation.sanction
        SET state = 'ACTIVE', approved_by_id = $1, updated_at = clock_timestamp()
        WHERE id = $2
        RETURNING *;
      `;
      const updated = await tx.query(updateSql, [approverId, sanctionId]);

      // Enforce status in identity.user_account
      await tx.query(
        `UPDATE identity.user_account SET status = 'PERMANENTLY_BANNED', version = version + 1 WHERE id = $1;`,
        [sanction.subject_user_id],
      );

      await this.audit(tx, store, 'MODERATION_PERMANENT_BAN_APPROVED', 'moderation.sanction', sanctionId, approverId, {
        subjectUserId: sanction.subject_user_id,
        issuedById: sanction.issued_by_id,
      });

      return updated.rows[0];
    });
  }

  /**
   * Submit an appeal against an active sanction before deadline.
   */
  async submitAppeal(authorization: string | undefined, dto: SubmitAppealDto) {
    return this.auth.withSessionActor(authorization, async (tx, appellantId, store) => {
      const sRes = await tx.query('SELECT * FROM moderation.sanction WHERE id = $1 FOR UPDATE;', [dto.sanctionId]);
      if (sRes.rows.length === 0) {
        throw new NotFoundException('Sanction not found');
      }
      const sanction = sRes.rows[0];

      if (sanction.subject_user_id !== appellantId) {
        throw new ForbiddenException('You can only appeal your own sanctions');
      }
      if (sanction.state !== 'ACTIVE') {
        throw new BadRequestException(`Cannot appeal sanction in ${sanction.state} state`);
      }

      const now = new Date();
      if (now > new Date(sanction.appeal_deadline)) {
        throw new BadRequestException('Appeal window has closed');
      }

      const appealId = randomUUID();
      const insertSql = `
        INSERT INTO moderation.appeal (
          id, sanction_id, appellant_user_id, reason, evidence_urls, status,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, 'SUBMITTED', clock_timestamp(), clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        appealId,
        dto.sanctionId,
        appellantId,
        dto.reason,
        dto.evidenceUrls ?? [],
      ]);

      await tx.query(
        `UPDATE moderation.sanction SET state = 'APPEALED', updated_at = clock_timestamp() WHERE id = $1;`,
        [dto.sanctionId],
      );

      await this.audit(tx, store, 'MODERATION_APPEAL_SUBMITTED', 'moderation.appeal', appealId, appellantId, {
        sanctionId: dto.sanctionId,
      });

      return res.rows[0];
    });
  }

  /**
   * Resolve an appeal.
   * Invariant: Reviewer cannot be the appellant, and for serious sanctions cannot be the original issuer.
   */
  async resolveAppeal(authorization: string | undefined, appealId: string, dto: ResolveAppealDto) {
    return this.auth.withStaffActor(authorization,'MODERATION', async (tx, reviewerId, store) => {
      const aRes = await tx.query('SELECT * FROM moderation.appeal WHERE id = $1 FOR UPDATE;', [appealId]);
      if (aRes.rows.length === 0) {
        throw new NotFoundException('Appeal not found');
      }
      const appeal = aRes.rows[0];

      if (appeal.status !== 'SUBMITTED' && appeal.status !== 'UNDER_REVIEW') {
        throw new BadRequestException(`Appeal already resolved with status ${appeal.status}`);
      }
      if (reviewerId === appeal.appellant_user_id) {
        throw new ForbiddenException('Cannot review your own appeal');
      }

      const sRes = await tx.query('SELECT * FROM moderation.sanction WHERE id = $1 FOR UPDATE;', [appeal.sanction_id]);
      const sanction = sRes.rows[0];

      // Reviewer isolation for serious sanctions
      const isSerious = ['ACCOUNT_PERMANENT_BAN', 'ACCOUNT_TEMP_SUSPENSION', 'OPERATOR_SUSPENSION'].includes(
        sanction.sanction_type,
      );
      if (isSerious && reviewerId === sanction.issued_by_id) {
        throw new ForbiddenException('Reviewer isolation invariant: Original issuer cannot resolve serious sanction appeals');
      }
      if(dto.decision==='REVOKED'&&['ACCOUNT_PERMANENT_BAN','ACCOUNT_TEMP_SUSPENSION'].includes(sanction.sanction_type))throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');

      const updateAppealSql = `
        UPDATE moderation.appeal
        SET status = $1, reviewed_by_id = $2, decision_reason = $3, decision_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE id = $4
        RETURNING *;
      `;
      const updatedAppeal = await tx.query(updateAppealSql, [
        dto.decision,
        reviewerId,
        dto.decisionReason,
        appealId,
      ]);

      // Update sanction state based on appeal decision
      let nextSanctionState: string = 'ACTIVE';
      if (dto.decision === 'UPHELD') {
        nextSanctionState = 'UPHELD';
      } else if (dto.decision === 'REDUCED') {
        nextSanctionState = 'REDUCED';
      } else if (dto.decision === 'REVOKED') {
        nextSanctionState = 'REVOKED';
      } else if (dto.decision === 'REJECTED') {
        nextSanctionState = 'ACTIVE';
      }

      await tx.query(
        `UPDATE moderation.sanction SET state = $1, updated_at = clock_timestamp() WHERE id = $2;`,
        [nextSanctionState, sanction.id],
      );

      await this.audit(tx, store, 'MODERATION_APPEAL_RESOLVED', 'moderation.appeal', appealId, reviewerId, {
        sanctionId: sanction.id,
        decision: dto.decision,
      });

      return updatedAppeal.rows[0];
    });
  }

  /**
   * Get sanctions for a user.
   */
  async getUserSanctions(authorization: string | undefined, targetUserId?: string) {
    return this.auth.withSessionActor(authorization, async (tx, actorId) => {
      const subjectId = targetUserId ?? actorId;
      const res = await tx.query(
        `SELECT * FROM moderation.sanction WHERE subject_user_id = $1 ORDER BY created_at DESC;`,
        [subjectId],
      );
      return res.rows;
    });
  }
}
