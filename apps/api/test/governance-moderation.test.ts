import assert from 'node:assert/strict';
import {isolateAuthBoundary} from './fixtures/isolated-auth-boundary.js';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/shared/errors/http-exception.filter.js';
import { ModerationService } from '../src/modules/moderation/infrastructure/moderation.service.js';
import { OperatorReviewService } from '../src/modules/operation/infrastructure/operator-review.service.js';

test('ModerationService: report submission, case opening, violation recording, and temp suspension', async () => {
  const reporterId = randomUUID();
  const subjectUserId = randomUUID();
  const moderatorId = randomUUID();

  const reports: any[] = [];
  const cases: any[] = [];
  const violations: any[] = [];
  const sanctions: any[] = [];
  let userAccountStatus = 'ACTIVE';

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // Self report check
      if (sql.includes('INSERT INTO moderation.report')) {
        const row = {
          id: params[0],
          reporter_user_id: params[1],
          target_type: params[2],
          target_id: params[3],
          subject_user_id: params[4],
          reason_code: params[5],
          details: params[6],
          evidence_urls: params[7],
          status: 'PENDING',
          created_at: new Date().toISOString(),
        };
        reports.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO moderation.moderation_case')) {
        const row = {
          id: params[0],
          case_number: params[1],
          subject_user_id: params[2],
          state: 'OPEN',
          priority: params[3],
          assigned_moderator_id: params[4],
          summary: params[5],
          created_at: new Date().toISOString(),
        };
        cases.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('UPDATE moderation.report SET status = \'LINKED_TO_CASE\'')) {
        for (const rep of reports) {
          if (params[1].includes(rep.id)) {
            rep.status = 'LINKED_TO_CASE';
            rep.moderation_case_id = params[0];
          }
        }
        return { rowCount: reports.length };
      }
      if (sql.includes('SELECT * FROM moderation.moderation_case WHERE id = $1')) {
        const found = cases.find((c) => c.id === params[0]);
        return { rows: found ? [found] : [] };
      }
      if (sql.includes('INSERT INTO moderation.violation')) {
        const row = {
          id: params[0],
          case_id: params[1],
          subject_user_id: params[2],
          violation_type: params[3],
          severity: params[4],
          evidence_refs: JSON.parse(params[5]),
          decision_actor_id: params[6],
          notes: params[7],
          created_at: new Date().toISOString(),
        };
        violations.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM moderation.violation WHERE id = $1')) {
        const found = violations.find((v) => v.id === params[0]);
        return { rows: found ? [found] : [] };
      }
      if (sql.includes('INSERT INTO moderation.sanction')) {
        const row = {
          id: params[0],
          case_id: params[1],
          violation_id: params[2],
          subject_user_id: params[3],
          sanction_type: params[4],
          state: params[5],
          reason: params[6],
          expires_at: params[7],
          appeal_deadline: params[8],
          issued_by_id: params[9],
          created_at: new Date().toISOString(),
        };
        sanctions.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('UPDATE identity.user_account SET status = \'TEMPORARILY_SUSPENDED\'')) {
        userAccountStatus = 'TEMPORARILY_SUSPENDED';
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE moderation.moderation_case')) {
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withStaffActor: async (authHeader: string | undefined, _cap: any, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || moderatorId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || moderatorId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new ModerationService(fakeAuth);

  // 1. Cannot report self
  await assert.rejects(
    service.createReport(`Bearer ${reporterId}`, {
      targetType: 'USER',
      targetId: reporterId,
      subjectUserId: reporterId,
      reasonCode: 'CHEATING',
    }),
    BadRequestException,
  );

  // 2. Submit valid report
  const report = await service.createReport(`Bearer ${reporterId}`, {
    targetType: 'USER',
    targetId: subjectUserId,
    subjectUserId,
    reasonCode: 'CHEATING',
    details: 'Used wallhack in match',
  });
  assert.equal(report.status, 'PENDING');
  assert.equal(userAccountStatus, 'ACTIVE', 'Reports MUST NOT automatically ban users');

  // 3. Open case
  const mCase = await service.openModerationCase(`Bearer ${moderatorId}`, {
    subjectUserId,
    summary: 'Investigation of match cheating reports',
    priority: 'HIGH',
    linkedReportIds: [report.id],
  });
  assert.equal(mCase.state, 'OPEN');
  assert.equal(reports[0].status, 'LINKED_TO_CASE');

  // 4. Record violation
  const violation = await service.recordViolation(`Bearer ${moderatorId}`, {
    caseId: mCase.id,
    subjectUserId,
    violationType: 'CHEATING',
    severity: 'HIGH',
    notes: 'Confirmed telemetry discrepancy',
  });
  assert.equal(violation.violation_type, 'CHEATING');

  // 5. Apply temp suspension
  const sanction = await service.applySanction(`Bearer ${moderatorId}`, {
    caseId: mCase.id,
    violationId: violation.id,
    subjectUserId,
    sanctionType: 'ACCOUNT_TEMP_SUSPENSION',
    reason: 'Temporary suspension pending tournament review',
    durationHours: 72,
  });
  assert.equal(sanction.state, 'ACTIVE');
  assert.equal(userAccountStatus, 'TEMPORARILY_SUSPENDED');
});

test('ModerationService: permanent ban requires maker-checker senior approval before becoming active', async () => {
  const issuingAdminId = randomUUID();
  const seniorAdminId = randomUUID();
  const subjectUserId = randomUUID();
  const caseId = randomUUID();
  const violationId = randomUUID();

  let userStatus = 'ACTIVE';
  let sanctionRecord: any = null;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('SELECT * FROM moderation.moderation_case WHERE id = $1')) {
        return { rows: [{ id: caseId, state: 'UNDER_REVIEW' }] };
      }
      if (sql.includes('SELECT * FROM moderation.violation WHERE id = $1')) {
        return { rows: [{ id: violationId, subject_user_id: subjectUserId }] };
      }
      if (sql.includes('INSERT INTO moderation.sanction')) {
        sanctionRecord = {
          id: params[0],
          case_id: params[1],
          violation_id: params[2],
          subject_user_id: params[3],
          sanction_type: params[4],
          state: params[5],
          reason: params[6],
          issued_by_id: params[9],
          approved_by_id: null,
        };
        return { rows: [sanctionRecord], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM moderation.sanction WHERE id = $1')) {
        return { rows: sanctionRecord ? [sanctionRecord] : [] };
      }
      if (sql.includes('UPDATE moderation.sanction')) {
        sanctionRecord.state = 'ACTIVE';
        sanctionRecord.approved_by_id = params[0];
        return { rows: [sanctionRecord], rowCount: 1 };
      }
      if (sql.includes('UPDATE identity.user_account SET status = \'PERMANENTLY_BANNED\'')) {
        userStatus = 'PERMANENTLY_BANNED';
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE moderation.moderation_case')) {
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withStaffActor: async (authHeader: string | undefined, _cap: any, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || issuingAdminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || issuingAdminId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new ModerationService(fakeAuth);

  // 1. Propose permanent ban - starts in DRAFT
  const sanction = await service.applySanction(`Bearer ${issuingAdminId}`, {
    caseId,
    violationId,
    subjectUserId,
    sanctionType: 'ACCOUNT_PERMANENT_BAN',
    reason: 'Critical cheating infraction',
  });
  assert.equal(sanction.state, 'DRAFT', 'Permanent ban must begin in DRAFT status');
  assert.equal(userStatus, 'ACTIVE', 'User must not be permanently banned while in DRAFT');

  // 2. Issuing admin cannot self-approve (Maker-checker violation)
  await assert.rejects(
    service.approvePermanentBan(`Bearer ${issuingAdminId}`, sanction.id),
    ForbiddenException,
  );

  // 3. Independent Senior Admin approves
  const approvedSanction = await service.approvePermanentBan(`Bearer ${seniorAdminId}`, sanction.id);
  assert.equal(approvedSanction.state, 'ACTIVE');
  assert.equal(approvedSanction.approved_by_id, seniorAdminId);
  assert.equal(userStatus, 'PERMANENTLY_BANNED', 'User account status must transition to PERMANENTLY_BANNED');
});

test('ModerationService: appeal workflow validates deadline, appellant identity, and reviewer isolation', async () => {
  const appellantId = randomUUID();
  const outsiderId = randomUUID();
  const originalIssuerId = randomUUID();
  const independentReviewerId = randomUUID();
  const sanctionId = randomUUID();

  let userStatus = 'TEMPORARILY_SUSPENDED';
  let sanctionRecord: any = {
    id: sanctionId,
    subject_user_id: appellantId,
    sanction_type: 'ACCOUNT_TEMP_SUSPENSION',
    state: 'ACTIVE',
    appeal_deadline: new Date(Date.now() + 86400000).toISOString(),
    issued_by_id: originalIssuerId,
  };
  let appealRecord: any = null;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('SELECT * FROM moderation.sanction WHERE id = $1')) {
        return { rows: [sanctionRecord] };
      }
      if (sql.includes('INSERT INTO moderation.appeal')) {
        appealRecord = {
          id: params[0],
          sanction_id: params[1],
          appellant_user_id: params[2],
          reason: params[3],
          evidence_urls: params[4],
          status: 'SUBMITTED',
        };
        return { rows: [appealRecord], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM moderation.appeal WHERE id = $1')) {
        return { rows: appealRecord ? [appealRecord] : [] };
      }
      if (sql.includes('UPDATE moderation.appeal')) {
        appealRecord.status = params[0];
        appealRecord.reviewed_by_id = params[1];
        appealRecord.decision_reason = params[2];
        return { rows: [appealRecord], rowCount: 1 };
      }
      if (sql.includes('UPDATE moderation.sanction')) {
        if (sql.includes("state = 'APPEALED'")) {
          sanctionRecord.state = 'APPEALED';
        } else {
          sanctionRecord.state = params[0];
        }
        return { rowCount: 1 };
      }
      if (sql.includes('UPDATE identity.user_account SET status = \'ACTIVE\'')) {
        userStatus = 'ACTIVE';
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withStaffActor: async (authHeader: string | undefined, _cap: any, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || independentReviewerId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || appellantId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new ModerationService(fakeAuth);

  // 1. Outsider cannot appeal another user's sanction
  await assert.rejects(
    service.submitAppeal(`Bearer ${outsiderId}`, {
      sanctionId,
      reason: 'I am appealing on their behalf',
    }),
    ForbiddenException,
  );

  // 2. Expired deadline is rejected
  sanctionRecord.appeal_deadline = new Date(Date.now() - 1000).toISOString();
  await assert.rejects(
    service.submitAppeal(`Bearer ${appellantId}`, {
      sanctionId,
      reason: 'My account was mistakenly flagged',
    }),
    BadRequestException,
  );

  // 3. Valid appeal submitted
  sanctionRecord.appeal_deadline = new Date(Date.now() + 86400000).toISOString();
  const appeal = await service.submitAppeal(`Bearer ${appellantId}`, {
    sanctionId,
    reason: 'My account was mistakenly flagged with false positive telemetry',
  });
  assert.equal(appeal.status, 'SUBMITTED');
  assert.equal(sanctionRecord.state, 'APPEALED');

  // 4. Original issuer cannot resolve appeal for serious sanction (Reviewer isolation)
  await assert.rejects(
    service.resolveAppeal(`Bearer ${originalIssuerId}`, appeal.id, {
      decision: 'REVOKED',
      decisionReason: 'Admitting mistake',
    }),
    ForbiddenException,
  );

  // CCR044: revocation cannot blindly restore Identity while other restrictions may exist.
  await assert.rejects(service.resolveAppeal(`Bearer ${independentReviewerId}`, appeal.id, {
    decision: 'REVOKED',
    decisionReason: 'Verified third-party network packet corruption',
  }),{code:'CANONICAL_SOURCE_REQUIRED'});
  assert.notEqual(sanctionRecord.state, 'REVOKED');
  assert.notEqual(userStatus, 'ACTIVE');
});

test('OperatorReviewService: enforces participant-only, completed tournament, and duplicate prevention', async () => {
  const instanceId = randomUUID();
  const operatorUserId = randomUUID();
  const participantUserId = randomUUID();
  const outsiderUserId = randomUUID();
  const assignmentId = randomUUID();

  let instanceStatus = 'COMPLETED';
  const reviews: any[] = [];
  const reliabilityEvents: any[] = [];

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      // 1. Instance check
      if (sql.includes('SELECT status FROM tournament.tournament_instance WHERE id = $1')) {
        return { rows: [{ status: instanceStatus }] };
      }
      // 2. Assignment check
      if (sql.includes('FROM operation.operator_assignment WHERE tournament_instance_id = $1 AND state = \'COMPLETED\'')) {
        return { rows: [{ id: assignmentId, operator_user_id: operatorUserId }] };
      }
      // 3. Participant roster check
      if (sql.includes('FROM tournament.competition_entry ce')) {
        if (params[1] === participantUserId) {
          return { rows: [{ exists: 1 }] };
        }
        return { rows: [] }; // outsider
      }
      // 4. Duplicate check
      if (sql.includes('FROM operation.operator_review WHERE operator_assignment_id = $1 AND reviewer_user_id = $2')) {
        const found = reviews.find((r) => r.operator_assignment_id === params[0] && r.reviewer_user_id === params[1]);
        return { rows: found ? [found] : [] };
      }
      // 5. Insert review
      if (sql.includes('INSERT INTO operation.operator_review')) {
        const row = {
          id: params[0],
          operator_assignment_id: params[1],
          tournament_instance_id: params[2],
          operator_user_id: params[3],
          reviewer_user_id: params[4],
          rating: params[5],
          comment: params[6],
          moderation_state: 'PUBLISHED',
        };
        reviews.push(row);
        return { rows: [row], rowCount: 1 };
      }
      // 6. Reliability event
      if (sql.includes('INSERT INTO operation.operator_reliability_event')) {
        const evType = sql.includes('REVIEW_RECEIVED') ? 'REVIEW_RECEIVED' : params[2];
        reliabilityEvents.push({ id: params[0], event_type: evType, score_impact_bp: params[4] });
        return { rowCount: 1 };
      }
      // 7. Stats calculation queries
      if (sql.includes('SELECT COUNT(*)::int AS total')) {
        return { rows: [{ total: 1, completed: 1, no_shows: 0, late_cancels: 0 }] };
      }
      if (sql.includes('FROM operation.operator_review') && sql.includes('AVG(rating)')) {
        const avg = reviews.length > 0 ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(2) : '0';
        return { rows: [{ count: reviews.length, avg_rating: avg }] };
      }
      // 8. Snapshot upsert
      if (sql.includes('INSERT INTO operation.operator_reputation_snapshot')) {
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || participantUserId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new OperatorReviewService(fakeAuth);

  // 1. Rejected if tournament not COMPLETED
  instanceStatus = 'IN_PROGRESS';
  await assert.rejects(
    service.submitOperatorReview(`Bearer ${participantUserId}`, instanceId, {
      rating: 5,
      comment: 'Great match flow',
    }),
    BadRequestException,
  );
  instanceStatus = 'COMPLETED';

  // 2. Operator cannot review oneself
  await assert.rejects(
    service.submitOperatorReview(`Bearer ${operatorUserId}`, instanceId, {
      rating: 5,
    }),
    ForbiddenException,
  );

  // 3. Outsider cannot review (Participant-only guard)
  await assert.rejects(
    service.submitOperatorReview(`Bearer ${outsiderUserId}`, instanceId, {
      rating: 5,
    }),
    ForbiddenException,
  );

  // 4. Valid participant review succeeds
  const review = await service.submitOperatorReview(`Bearer ${participantUserId}`, instanceId, {
    rating: 5,
    comment: 'Punctual and professional refereeing',
  });
  assert.equal(review.rating, 5);
  assert.equal(reviews.length, 1);
  assert.equal(reliabilityEvents.length, 1);
  assert.equal(reliabilityEvents[0].event_type, 'REVIEW_RECEIVED');

  // 5. Duplicate review rejected
  await assert.rejects(
    service.submitOperatorReview(`Bearer ${participantUserId}`, instanceId, {
      rating: 5,
    }),
    BadRequestException,
  );
});

test('OperatorReviewService: low rating updates reputation metrics but NEVER triggers automatic sanction', async () => {
  const instanceId = randomUUID();
  const operatorUserId = randomUUID();
  const participantUserId = randomUUID();
  const assignmentId = randomUUID();

  let operatorAccountStatus = 'ACTIVE';
  const sanctionsTable: any[] = [];
  const reviews: any[] = [];
  let updatedSnapshot: any = null;

  const fakeTx = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes('SELECT status FROM tournament.tournament_instance WHERE id = $1')) {
        return { rows: [{ status: 'COMPLETED' }] };
      }
      if (sql.includes('FROM operation.operator_assignment WHERE tournament_instance_id = $1 AND state = \'COMPLETED\'')) {
        return { rows: [{ id: assignmentId, operator_user_id: operatorUserId }] };
      }
      if (sql.includes('FROM tournament.competition_entry ce')) {
        return { rows: [{ exists: 1 }] };
      }
      if (sql.includes('FROM operation.operator_review WHERE operator_assignment_id = $1 AND reviewer_user_id = $2')) {
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO operation.operator_review')) {
        const row = {
          id: params[0],
          rating: params[5],
          comment: params[6],
        };
        reviews.push(row);
        return { rows: [row], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO operation.operator_reliability_event')) {
        return { rowCount: 1 };
      }
      if (sql.includes('SELECT COUNT(*)::int AS total')) {
        return { rows: [{ total: 2, completed: 2, no_shows: 0, late_cancels: 0 }] };
      }
      if (sql.includes('FROM operation.operator_review') && sql.includes('AVG(rating)')) {
        return { rows: [{ count: 1, avg_rating: '1.00' }] };
      }
      if (sql.includes('INSERT INTO operation.operator_reputation_snapshot')) {
        updatedSnapshot = {
          operator_user_id: params[0],
          average_rating_bp: params[5],
          reputation_score: params[6],
          tier: params[7],
        };
        return { rowCount: 1 };
      }
      // If code tries to insert sanction:
      if (sql.includes('INSERT INTO moderation.sanction')) {
        sanctionsTable.push(params);
        return { rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const fakeAuth: any = {
    withSessionActor: async (authHeader: string | undefined, fn: any) => {
      const actor = authHeader?.replace('Bearer ', '') || participantUserId;
      const fakeStore = { appendAudit: async () => {} };
      return fn(fakeTx, actor, fakeStore);
    },
  };

  const service = new OperatorReviewService(fakeAuth);

  // Participant submits 1-star review
  const review = await service.submitOperatorReview(`Bearer ${participantUserId}`, instanceId, {
    rating: 1,
    comment: 'Operator was slow in room lobby setup',
  });
  assert.equal(review.rating, 1);

  // Invariant validation: Reputation snapshot was updated
  assert.ok(updatedSnapshot);
  assert.equal(updatedSnapshot.average_rating_bp, 100); // 1.00 * 100
  assert.ok(updatedSnapshot.reputation_score < 100, 'Reputation score is degraded by negative rating');

  // Invariant validation: LOW RATING NEVER AUTO-SANCTIONS
  assert.equal(sanctionsTable.length, 0, 'No sanction must ever be automatically created from poor ratings');
  assert.equal(operatorAccountStatus, 'ACTIVE', 'Operator account must remain ACTIVE');
});

test('Moderation and Operator Review HTTP endpoints require auth and return 401 when unauthenticated', async (context) => {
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

    // 1. Create Report without auth -> 401
    const resReport = await request(server)
      .post('/api/v1/moderation/reports')
      .send({
        targetType: 'USER',
        targetId: randomUUID(),
        reasonCode: 'CHEATING',
      });
    assert.equal(resReport.status, 401);

    // 2. List Reports without auth -> 401
    const resList = await request(server).get('/api/v1/admin/moderation/reports');
    assert.equal(resList.status, 401);

    // 3. Open Case without auth -> 401
    const resCase = await request(server)
      .post('/api/v1/admin/moderation/cases')
      .send({
        subjectUserId: randomUUID(),
        summary: 'Test case',
      });
    assert.equal(resCase.status, 401);

    // 4. Apply Sanction without auth -> 401
    const resSanction = await request(server)
      .post('/api/v1/admin/moderation/sanctions')
      .send({
        caseId: randomUUID(),
        violationId: randomUUID(),
        subjectUserId: randomUUID(),
        sanctionType: 'WARNING',
        reason: 'Rule breach',
      });
    assert.equal(resSanction.status, 401);

    // 5. Submit Appeal without auth -> 401
    const resAppeal = await request(server)
      .post('/api/v1/moderation/appeals')
      .send({
        sanctionId: randomUUID(),
        reason: 'I am innocent',
      });
    assert.equal(resAppeal.status, 401);

    // 6. Submit Operator Review without auth -> 401
    const resReview = await request(server)
      .post(`/api/v1/tournaments/instances/${randomUUID()}/operator-review`)
      .send({
        rating: 5,
      });
    assert.equal(resReview.status, 401);
  } finally {
    if (previousAuth === undefined) delete process.env.AUTH_LOCAL_ENABLED;
    else process.env.AUTH_LOCAL_ENABLED = previousAuth;
    if (previousKey === undefined) delete process.env.AUTH_LOCAL_SIGNING_KEY;
    else process.env.AUTH_LOCAL_SIGNING_KEY = previousKey;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});
