import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CanonicalReviewedSourcePublisherService } from '../src/modules/tournament/infrastructure/canonical-reviewed-source-publisher.service.js';
import { ApplicationError } from '../src/shared/errors/application-error.js';
import { hashToken } from '../src/modules/identity/infrastructure/local-auth-service.js';
import { registrationTermsHash } from '../src/modules/tournament/application/registration-terms-hash.js';

test('CanonicalReviewedSourcePublisherService: Pipeline, Maker-Checker Invariant and Provenance Verification', async () => {
  const queueId = randomUUID();
  const slotId = randomUUID();
  const instanceId = randomUUID();
  const templateId = randomUUID();
  const pricingId = randomUUID();
  const gameModeId = randomUUID();
  const gameId = randomUUID();
  const authorId = randomUUID();
  const reviewerId = randomUUID();

  const auditEvents: Array<{ action: string; resourceId: string; actorId: string }> = [];

  // Simulated Database State
  let configRevision = 1;
  let currentGross = '800';
  let candidateRecord: any = null;
  let approvalRecord: any = null;
  let termsRecord: any = null;

  const nowBase = new Date(Math.floor(Date.now() / 1000) * 1000);
  const opensAt = new Date(nowBase.getTime() - 3600000).toISOString();
  const finalLockAt = new Date(nowBase.getTime() + 7200000).toISOString();
  const startsAt = new Date(nowBase.getTime() + 10800000).toISOString();

  const mockTx = {
    query: async (sql: string, params: any[] = []) => {
      // 1. Queue & Config lock check
      if (sql.includes('SELECT clock_timestamp() AS now')) {
        return { rows: [{ now: nowBase }] };
      }

      if (sql.includes('SELECT COALESCE(max(config_revision), 0) + 1 AS revision')) {
        return { rows: [{ revision: configRevision }] };
      }

      // 2. Insert legal document
      if (sql.includes('INSERT INTO tournament.registration_legal_document')) {
        return { rowCount: 1 };
      }

      // 3. Insert policy candidate
      if (sql.includes('INSERT INTO tournament.registration_policy_candidate')) {
        candidateRecord = {
          id: params[0],
          queue_id: params[1],
          config_revision: params[2],
          legal_document_id: params[3],
          source_document: params[4],
          source_hash: params[5],
          configuration_hash: params[6],
          author_id: params[7],
          created_at: params[8],
        };
        return { rowCount: 1 };
      }

      // 4. Query candidate
      if (sql.includes('FROM tournament.registration_policy_candidate WHERE id = $1')) {
        if (!candidateRecord || candidateRecord.id !== params[0]) {
          return { rows: [] };
        }
        return { rows: [candidateRecord] };
      }

      // 5. Insert approval
      if (sql.includes('INSERT INTO tournament.registration_policy_approval')) {
        approvalRecord = {
          candidate_id: params[0],
          reviewer_id: params[1],
          reason: params[2],
          approved_at: nowBase,
        };
        return { rowCount: 1 };
      }

      // 6. Query latest candidate for publication
      if (sql.includes('ORDER BY config_revision DESC LIMIT 1')) {
        if (!candidateRecord) return { rows: [] };
        return { rows: [{ id: candidateRecord.id }] };
      }

      // 7. Query candidate with approval
      if (sql.includes('FROM tournament.registration_policy_candidate c') && sql.includes('WHERE c.id = $1')) {
        if (!candidateRecord) return { rows: [] };
        return {
          rows: [
            {
              ...candidateRecord,
              reviewer_id: approvalRecord?.reviewer_id ?? null,
            },
          ],
        };
      }

      // 8. Query existing terms for idempotency
      if (sql.includes('FROM tournament.registration_terms WHERE queue_id = $1')) {
        if (!termsRecord) return { rows: [] };
        return { rows: [termsRecord] };
      }

      // 9. Insert registration terms
      if (sql.includes('INSERT INTO tournament.registration_terms')) {
        termsRecord = {
          id: params[0],
          queue_id: params[1],
          version: params[2],
          terms_hash: params[3],
          document: params[4],
          published_at: params[5],
          policy_candidate_id: params[6],
        };
        return { rowCount: 1 };
      }

      // 10. Provenance verification query
      if (sql.includes('SELECT rt.id AS terms_id, rt.version, rt.terms_hash, rt.published_at')) {
        if (!termsRecord) return { rows: [] };
        return {
          rows: [
            {
              terms_id: termsRecord.id,
              version: termsRecord.version,
              terms_hash: termsRecord.terms_hash,
              published_at: termsRecord.published_at,
              candidate_id: candidateRecord?.id ?? null,
              author_id: candidateRecord?.author_id ?? null,
              reviewer_id: approvalRecord?.reviewer_id ?? null,
              approval_reason: approvalRecord?.reason ?? null,
            },
          ],
        };
      }

      return { rows: [], rowCount: 0 };
    },
  };

  const mockStore = {
    appendAudit: async (_tx: any, event: any) => {
      auditEvents.push({ action: event.action, resourceId: event.resourceId, actorId: event.actorId });
    },
  };

  const mockConfig = {
    lockQueueWithin: async () => ({
      status: 'OPEN',
      phase: 'FORMATION_OPEN',
    }),
    currentWithin: async () => ({
      queue_id: queueId,
      instance_id: instanceId,
      slot_id: slotId,
      game_mode_id: gameModeId,
      pricing_id: pricingId,
      required_entries: 16,
      max_entries: 16,
      roster_size: 5,
      participant_type: 'TEAM',
      fee_v: '10', // 16 entries * 5 players * 10 V = 800 V
      expected_gross_v: currentGross,
      prize_v: '640',
      platform_v: '100',
      operator_v: '60',
      opens_at: opensAt,
      final_lock_at: finalLockAt,
      starts_at: startsAt,
      prize_positions: [{ position_from: 1, position_to: 1, amount_v: '640' }],
    }),
  };

  const mockGame = {
    currentWithin: async () => ({
      game_id: gameId,
      game_mode_id: gameModeId,
      game_mode_rule_version: 'v1',
      server: 'VN',
      identifier_policy_version: 'v1',
    }),
    assertRosterWithin: async () => {},
  };

  const mockTeams = {
    hasHistoryWithin: async () => false,
  };

  const mockSchedule = {
    hasInstanceCommitmentsWithin: async () => false,
  };

  const mockWallet = {
    hasQueueCommitmentsWithin: async () => false,
  };

  const mockReader = {
    currentWithin: async () => ({
      id: termsRecord?.id ?? randomUUID(),
      queue_id: queueId,
      version: termsRecord?.version ?? 'r1',
      terms_hash: termsRecord?.terms_hash ?? '0'.repeat(64),
      document: termsRecord?.document,
    }),
  };

  const publisher = new CanonicalReviewedSourcePublisherService(
    {} as any,
    mockConfig as any,
    mockGame as any,
    mockTeams as any,
    mockSchedule as any,
    mockWallet as any,
    mockReader as any,
  );

  // --- SUBTEST 1: Draft Candidate (Maker Step) ---
  const draftResult = await publisher.draftCandidateWithin(
    mockTx as any,
    mockStore as any,
    {
      queueId,
      authorId,
      legalContent: 'Điều 1: Tinh thần thể thao điện tử trung thực và công bằng.',
      rules: [
        { rule_type: 'COMMUNITY_RULES', version: 'v1', content_hash: 'a'.repeat(64) },
      ],
    },
    'corr-01',
  );

  assert.ok(draftResult.candidateId);
  assert.equal(draftResult.queueId, queueId);
  assert.equal(draftResult.configRevision, 1);
  assert.equal(auditEvents.length, 1);
  assert.equal(auditEvents[0]?.action, 'REGISTRATION_POLICY_CREATED');
  assert.equal(auditEvents[0]?.actorId, authorId);

  // --- SUBTEST 2: Maker-Checker Invariant: Reviewer cannot be Author ---
  await assert.rejects(
    publisher.approveCandidateWithin(
      mockTx as any,
      mockStore as any,
      {
        candidateId: draftResult.candidateId,
        reviewerId: authorId, // VIOLATION: Same as author
        reason: 'Self review attempt',
        expectedSourceHash: draftResult.sourceHash,
      },
      'corr-02',
    ),
    ForbiddenException,
  );

  // --- SUBTEST 3: Stale Configuration Drift Detection ---
  currentGross = '999'; // Tamper live config before approval
  await assert.rejects(
    publisher.approveCandidateWithin(
      mockTx as any,
      mockStore as any,
      {
        candidateId: draftResult.candidateId,
        reviewerId,
        reason: 'Approval on drifted configuration',
        expectedSourceHash: draftResult.sourceHash,
      },
      'corr-03',
    ),
    (err: any) => err.code === 'TERMS_SNAPSHOT_CONFLICT',
  );
  currentGross = '800'; // Restore canonical config

  // --- SUBTEST 4: Independent Checker Approval (Maker !== Checker) ---
  const approvalResult = await publisher.approveCandidateWithin(
    mockTx as any,
    mockStore as any,
    {
      candidateId: draftResult.candidateId,
      reviewerId,
      reason: 'Đã đối soát điều khoản pháp lý và cơ cấu giải thưởng chuẩn 800V',
      expectedSourceHash: draftResult.sourceHash,
    },
    'corr-04',
  );

  assert.equal(approvalResult.approved, true);
  assert.equal(approvalResult.reviewerId, reviewerId);
  assert.equal(auditEvents.length, 2);
  assert.equal(auditEvents[1]?.action, 'REGISTRATION_POLICY_APPROVED');

  // --- SUBTEST 5: Publish QueueTerms with Verified Provenance ---
  const publishedTerms = await publisher.publishTermsWithin(
    mockTx as any,
    mockStore as any,
    {
      queueId,
      expectedConfigRevision: 1,
      legalDocumentId: draftResult.legalDocumentId,
      legalContentHash: draftResult.legalContentHash,
    },
    authorId,
    'corr-05',
  );

  assert.ok(publishedTerms);
  assert.equal(publishedTerms.queue_id, queueId);
  assert.equal(auditEvents.length, 3);
  assert.equal(auditEvents[2]?.action, 'REGISTRATION_TERMS_PUBLISHED');

  // --- SUBTEST 6: Provenance Verification Utility ---
  const provenance = await publisher.verifyPublicationProvenance(mockTx as any, queueId);
  assert.equal(provenance.isPublished, true);
  assert.equal(provenance.hasValidProvenance, true);
  assert.equal(provenance.authorId, authorId);
  assert.equal(provenance.reviewerId, reviewerId);
  assert.notEqual(provenance.authorId, provenance.reviewerId);
  assert.equal(provenance.approvalReason, 'Đã đối soát điều khoản pháp lý và cơ cấu giải thưởng chuẩn 800V');
});
