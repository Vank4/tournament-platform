import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { FoundationStore, Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import { LocalAuthService, hashToken } from '../../identity/infrastructure/local-auth-service.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import { strictFields, text, uuid } from '../../../shared/security/staff-mutation.js';
import { RegistrationContractError, disclosedNoShowAmounts } from '../domain/registration-contract.js';
import { queueTermsDocument, type QueueTermsDocument } from '../domain/queue-terms-document.js';
import { registrationTermsHash } from '../application/registration-terms-hash.js';
import { RegistrationConfigurationPort } from './registration-configuration.js';
import { RegistrationGameScopePort } from '../../game/application/registration-game-scope-port.js';
import { RegistrationTeamPort } from '../../team/application/registration-team-port.js';
import { PlayerScheduleCommitmentPort } from '../../operation/application/player-schedule-commitment-port.js';
import { ParticipationHoldPort } from '../../wallet/application/participation-hold-port.js';
import { QueueTermsReader } from './queue-terms-reader.js';

export interface DraftCandidateParams {
  queueId: string;
  authorId: string;
  legalDocumentId?: string;
  legalContent: string;
  gameModeRuleVersion?: string;
  server?: string;
  requiredVerification?: string;
  verificationPolicyVersion?: string | null;
  pricingPolicyVersion?: string;
  schedulingPolicyVersion?: string;
  noShowPolicyVersion?: string;
  settlementPolicyVersion?: string;
  settlementSplit?: string;
  rules?: Array<{ rule_type: string; version: string; content_hash: string }>;
}

export interface ApproveCandidateParams {
  candidateId: string;
  reviewerId: string;
  reason: string;
  expectedSourceHash: string;
}

export interface PublishTermsParams {
  queueId: string;
  expectedConfigRevision: number;
  legalDocumentId: string;
  legalContentHash: string;
}

export interface CanonicalPipelineParams {
  queueId: string;
  authorId: string;
  reviewerId: string;
  approvalReason: string;
  legalContent?: string;
  rules?: Array<{ rule_type: string; version: string; content_hash: string }>;
}

const sourceOf = (d: QueueTermsDocument) => {
  const { snapshot_id, published_at, ...source } = d;
  return source;
};

@Injectable()
export class CanonicalReviewedSourcePublisherService {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Inject(RegistrationConfigurationPort) private readonly config: RegistrationConfigurationPort,
    @Inject(RegistrationGameScopePort) private readonly game: RegistrationGameScopePort,
    @Inject(RegistrationTeamPort) private readonly teams: RegistrationTeamPort,
    @Inject(PlayerScheduleCommitmentPort) private readonly schedule: PlayerScheduleCommitmentPort,
    @Inject(ParticipationHoldPort) private readonly wallet: ParticipationHoldPort,
    @Inject(QueueTermsReader) private readonly reader: QueueTermsReader,
  ) {}

  /**
   * Helper: Ensure Queue is unlocked and open for policy configuration
   */
  private async ensureEditableWithin(tx: Transaction, queueId: string) {
    const q = await this.config.lockQueueWithin(tx, queueId);
    const cfg = await this.config.currentWithin(tx, queueId);
    if (cfg.max_entries !== cfg.required_entries) throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    const now = (await tx.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0]!.now;
    if (
      !['OPEN', 'CAPACITY_FILLED', 'PENDING_ADMIN_APPROVAL', 'APPROVED'].includes(q.status) ||
      !['FORMATION_OPEN', 'CONSOLIDATION'].includes(q.phase) ||
      now.getTime() >= Date.parse(cfg.final_lock_at)
    ) {
      throw new ApplicationError('REGISTRATION_LOCKED');
    }
    return { cfg, now };
  }

  /**
   * Step 1: Draft Policy Candidate (Maker step)
   */
  async draftCandidateWithin(tx: Transaction, store: FoundationStore, params: DraftCandidateParams, correlation: string) {
    const queue = uuid(params.queueId).toLowerCase();
    const legalId = uuid(params.legalDocumentId ?? randomUUID()).toLowerCase();
    const author = uuid(params.authorId);

    const legalRaw = params.legalContent || 'TEST ONLY\nReviewed canonical terms fixture, not a real legal contract.';
    if (!legalRaw.trim() || legalRaw.length > 16384 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(legalRaw)) {
      throw new BadRequestException('Invalid legal content format or length');
    }
    const legal = legalRaw.normalize('NFC');
    const legalHash = hashToken(legal);

    const { cfg, now } = await this.ensureEditableWithin(tx, queue);
    const revision = Number(
      (
        await tx.query<{ revision: number }>(
          'SELECT COALESCE(max(config_revision), 0) + 1 AS revision FROM tournament.registration_policy_candidate WHERE queue_id = $1',
          [queue],
        )
      ).rows[0]!.revision,
    );

    const gameModeRuleVersion = text(params.gameModeRuleVersion ?? 'v1', 64);
    const server = text(params.server ?? 'VN', 64);
    const game = await this.game.currentWithin(tx, cfg.game_mode_id, gameModeRuleVersion, server);
    await this.game.assertRosterWithin(tx, cfg.game_mode_id, cfg.roster_size, cfg.participant_type);

    const starts = Date.parse(cfg.starts_at);
    const scheduling = {
      policy_version: text(params.schedulingPolicyVersion ?? 'canonical-schedule-v1', 64),
      duration_mode: 'FIXED_SESSION' as const,
      opens_at: cfg.opens_at,
      final_lock_at: cfg.final_lock_at,
      starts_at: cfg.starts_at,
      player_busy_from: new Date(starts - 600000).toISOString(),
      player_busy_until: new Date(starts + 3600000).toISOString(),
    };

    const noShowAmounts = disclosedNoShowAmounts(cfg.fee_v, cfg.roster_size);
    const noShow = {
      policy_version: text(params.noShowPolicyVersion ?? 'canonical-noshow-v1', 64),
      disclosure: 'Canonical No-Show and Forfeit Policy v2.5',
      team_entry_fee_v: noShowAmounts.team_entry_fee_v,
      additional_penalty_per_responsible_player_v: noShowAmounts.additional_penalty_per_responsible_player_v,
      refund_content: 'Full double-entry refund on excused system cancellation before final lock.',
      appeal_content: 'Appeals handled via Maker-Checker Admin console within 24 hours.',
      excused_system_game_fault_content: 'Server outage or unannounced game patch excuses forfeit penalties.',
      unpaid_restriction_content: 'Unpaid penalty blocks entry to future tournaments across all queues.',
      penalty_surplus_destination: 'PLATFORM_REVENUE' as const,
      operator_controls_amount: false as const,
    };

    const settlement = params.settlementPolicyVersion
      ? {
          policy_version: text(params.settlementPolicyVersion, 64),
          pricing_plan_id: cfg.pricing_id,
          prize_positions: cfg.prize_positions,
          split: 'EQUAL_USER_ID_ASC' as const,
        }
      : undefined;

    const rules = params.rules ?? [
      { rule_type: 'COMMUNITY_RULES', version: 'v1', content_hash: 'a'.repeat(64) },
      { rule_type: 'PLAYER_CODE_OF_CONDUCT', version: 'v1', content_hash: 'a'.repeat(64) },
    ];

    let document: QueueTermsDocument;
    try {
      document = queueTermsDocument({
        snapshot_id: randomUUID(),
        version: `r${revision}`,
        queue_id: queue,
        instance_id: cfg.instance_id,
        slot_id: cfg.slot_id,
        published_at: now.toISOString(),
        mode: 'SANDBOX',
        currency: 'FAKE_V',
        config_revision: revision,
        legal_document_id: legalId,
        legal_content_hash: legalHash,
        legal_content: legal,
        game: {
          game_id: game.game_id,
          game_mode_id: game.game_mode_id,
          game_mode_rule_version: game.game_mode_rule_version,
          server: game.server,
          identifier_policy_version: game.identifier_policy_version,
          required_verification: (params.requiredVerification ?? 'NONE') as 'NONE' | 'PROVIDER_VERIFIED',
          verification_policy_version: params.verificationPolicyVersion ?? null,
        },
        pricing: {
          policy_version: text(params.pricingPolicyVersion ?? 'canonical-pricing-v1', 64),
          required_entries: cfg.required_entries,
          roster_size: cfg.roster_size,
          fee_v: cfg.fee_v,
          expected_gross_v: cfg.expected_gross_v,
          prize_v: cfg.prize_v,
          platform_v: cfg.platform_v,
          operator_v: cfg.operator_v,
        },
        scheduling,
        no_show: noShow,
        rules,
        ...(settlement ? { settlement } : {}),
      });
    } catch (error) {
      if (error instanceof RegistrationContractError) throw new BadRequestException(error.message);
      throw error;
    }

    // Persist immutable legal document
    await tx.query(
      `INSERT INTO tournament.registration_legal_document(id, content, content_hash, author_id)
       VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
      [legalId, legal, legalHash, author],
    );

    const source = sourceOf(document);
    const candidateId = randomUUID();
    const sourceHash = registrationTermsHash(source);
    const configurationHash = registrationTermsHash({ configuration: cfg, game: document.game });

    await tx.query(
      `INSERT INTO tournament.registration_policy_candidate(
        id, queue_id, config_revision, legal_document_id, source_document, source_hash, configuration_hash, author_id, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [candidateId, queue, revision, legalId, source, sourceHash, configurationHash, author, now],
    );

    await store.appendAudit(tx, {
      id: randomUUID(),
      actorId: author,
      action: 'REGISTRATION_POLICY_CREATED',
      resourceType: 'REGISTRATION_POLICY',
      resourceId: candidateId,
      correlationId: correlation,
      metadata: { queue_id: queue, config_revision: revision, source_hash: sourceHash },
    });

    return {
      candidateId,
      queueId: queue,
      configRevision: revision,
      sourceHash,
      legalDocumentId: legalId,
      legalContentHash: legalHash,
    };
  }

  /**
   * Step 2: Approve Candidate (Checker step - Independent reviewer invariant)
   */
  async approveCandidateWithin(tx: Transaction, store: FoundationStore, params: ApproveCandidateParams, correlation: string) {
    const candidateId = uuid(params.candidateId);
    const reviewer = uuid(params.reviewerId);
    const reason = text(params.reason, 512);

    const c = (
      await tx.query<{
        id: string;
        queue_id: string;
        config_revision: number;
        author_id: string;
        source_hash: string;
        configuration_hash: string;
        source_document: any;
      }>('SELECT * FROM tournament.registration_policy_candidate WHERE id = $1', [candidateId])
    ).rows[0];

    if (!c) throw new NotFoundException('Registration policy candidate not found');
    await this.ensureEditableWithin(tx, c.queue_id);

    // Invariant: Reviewer must be independent from Author (Maker !== Checker)
    if (c.author_id === reviewer) {
      throw new ForbiddenException('Independent registration policy reviewer required');
    }

    if (c.source_hash !== params.expectedSourceHash) {
      throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    }

    // Verify current source under locks to prevent drift
    const configuration = await this.config.currentWithin(tx, c.queue_id);
    const currentConfigHash = registrationTermsHash({ configuration, game: c.source_document.game });
    if (currentConfigHash !== c.configuration_hash) {
      throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    }

    const inserted = await tx.query(
      `INSERT INTO tournament.registration_policy_approval(candidate_id, reviewer_id, reason)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING candidate_id`,
      [candidateId, reviewer, reason],
    );

    if (inserted.rowCount) {
      await store.appendAudit(tx, {
        id: randomUUID(),
        actorId: reviewer,
        action: 'REGISTRATION_POLICY_APPROVED',
        resourceType: 'REGISTRATION_POLICY',
        resourceId: candidateId,
        correlationId: correlation,
        metadata: { queue_id: c.queue_id, source_hash: c.source_hash },
      });
    }

    return {
      candidateId,
      queueId: c.queue_id,
      configRevision: c.config_revision,
      approved: true,
      reviewerId: reviewer,
    };
  }

  /**
   * Step 3: Publish Terms to registration_terms with verified provenance
   */
  async publishTermsWithin(tx: Transaction, store: FoundationStore, params: PublishTermsParams, publisherId: string, correlation: string) {
    const queue = uuid(params.queueId).toLowerCase();
    const legalId = uuid(params.legalDocumentId).toLowerCase();
    const legalHash = params.legalContentHash;

    const { cfg, now } = await this.ensureEditableWithin(tx, queue);

    const latest = (
      await tx.query<{ id: string }>(
        'SELECT id FROM tournament.registration_policy_candidate WHERE queue_id = $1 ORDER BY config_revision DESC LIMIT 1',
        [queue],
      )
    ).rows[0];

    if (!latest) throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');

    const c = (
      await tx.query<{
        id: string;
        queue_id: string;
        config_revision: number;
        legal_document_id: string;
        author_id: string;
        source_document: any;
        source_hash: string;
        reviewer_id: string | null;
      }>(
        `SELECT c.*, a.reviewer_id FROM tournament.registration_policy_candidate c
         LEFT JOIN tournament.registration_policy_approval a ON a.candidate_id = c.id
         WHERE c.id = $1`,
        [latest.id],
      )
    ).rows[0];

    if (!c?.reviewer_id) throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    if (c.config_revision !== params.expectedConfigRevision || c.legal_document_id !== legalId || c.source_document.legal_content_hash !== legalHash) {
      throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    }

    // Idempotency: Return existing terms if already published for this candidate
    const old = (
      await tx.query<{ id: string; policy_candidate_id: string | null }>(
        'SELECT id, policy_candidate_id FROM tournament.registration_terms WHERE queue_id = $1',
        [queue],
      )
    ).rows[0];

    if (old) {
      if (old.policy_candidate_id !== c.id) throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
      return await this.reader.currentWithin(tx, queue);
    }

    // Must have no prior team history or holds
    if (
      (await this.teams.hasHistoryWithin(tx, queue)) ||
      (await this.schedule.hasInstanceCommitmentsWithin(tx, cfg.instance_id)) ||
      (await this.wallet.hasQueueCommitmentsWithin(tx, queue))
    ) {
      throw new ApplicationError('TERMS_SNAPSHOT_CONFLICT');
    }

    const publishedAt = (await tx.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0]!.now;
    if (publishedAt.getTime() >= Date.parse(cfg.final_lock_at)) throw new ApplicationError('REGISTRATION_LOCKED');

    const document = queueTermsDocument({
      ...c.source_document,
      snapshot_id: randomUUID(),
      published_at: publishedAt.toISOString(),
    });
    const termsHash = registrationTermsHash(document);

    await tx.query(
      `INSERT INTO tournament.registration_terms(
        id, queue_id, version, terms_hash, document, published_at, policy_candidate_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [document.snapshot_id, queue, document.version, termsHash, document, publishedAt, c.id],
    );

    await store.appendAudit(tx, {
      id: randomUUID(),
      actorId: publisherId,
      action: 'REGISTRATION_TERMS_PUBLISHED',
      resourceType: 'QUEUE_TERMS',
      resourceId: document.snapshot_id,
      correlationId: correlation,
      metadata: { queue_id: queue, policy_candidate_id: c.id, terms_hash: termsHash },
    });

    return await this.reader.currentWithin(tx, queue);
  }

  /**
   * End-to-End Canonical Publication Pipeline (Maker -> Checker -> Publisher)
   */
  async publishCanonicalPipeline(tx: Transaction, store: FoundationStore, params: CanonicalPipelineParams, correlation: string) {
    if (params.authorId === params.reviewerId) {
      throw new ForbiddenException('Maker and Checker must be distinct security principals');
    }

    // Step 1: Draft Candidate (Maker)
    const draft = await this.draftCandidateWithin(
      tx,
      store,
      {
        queueId: params.queueId,
        authorId: params.authorId,
        legalContent: params.legalContent || 'Canonical Terms for Tournament Queue',
        rules: params.rules,
      },
      correlation,
    );

    // Step 2: Independent Review (Checker)
    await this.approveCandidateWithin(
      tx,
      store,
      {
        candidateId: draft.candidateId,
        reviewerId: params.reviewerId,
        reason: params.approvalReason || 'Approved via Canonical Reviewed-Source Publisher Pipeline',
        expectedSourceHash: draft.sourceHash,
      },
      correlation,
    );

    // Step 3: Publish Terms
    const published = await this.publishTermsWithin(
      tx,
      store,
      {
        queueId: params.queueId,
        expectedConfigRevision: draft.configRevision,
        legalDocumentId: draft.legalDocumentId,
        legalContentHash: draft.legalContentHash,
      },
      params.authorId,
      correlation,
    );

    return {
      termsId: published.id,
      queueId: published.queue_id,
      version: published.version,
      termsHash: published.terms_hash,
      candidateId: draft.candidateId,
      document: published.document,
    };
  }

  /**
   * Verification utility: inspect provenance and review status of a Queue
   */
  async verifyPublicationProvenance(tx: Transaction, queueId: string) {
    const queue = uuid(queueId).toLowerCase();
    const row = (
      await tx.query<{
        terms_id: string;
        version: string;
        terms_hash: string;
        published_at: Date;
        candidate_id: string | null;
        author_id: string | null;
        reviewer_id: string | null;
        approval_reason: string | null;
      }>(
        `SELECT rt.id AS terms_id, rt.version, rt.terms_hash, rt.published_at,
                c.id AS candidate_id, c.author_id, a.reviewer_id, a.reason AS approval_reason
         FROM tournament.registration_terms rt
         LEFT JOIN tournament.registration_policy_candidate c ON c.id = rt.policy_candidate_id
         LEFT JOIN tournament.registration_policy_approval a ON a.candidate_id = c.id
         WHERE rt.queue_id = $1`,
        [queue],
      )
    ).rows[0];

    if (!row) {
      return { isPublished: false, hasValidProvenance: false };
    }

    const hasValidProvenance =
      !!row.candidate_id &&
      !!row.author_id &&
      !!row.reviewer_id &&
      row.author_id !== row.reviewer_id;

    return {
      isPublished: true,
      hasValidProvenance,
      termsId: row.terms_id,
      version: row.version,
      termsHash: row.terms_hash,
      publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : new Date(row.published_at).toISOString(),
      candidateId: row.candidate_id,
      authorId: row.author_id,
      reviewerId: row.reviewer_id,
      approvalReason: row.approval_reason,
    };
  }
}
