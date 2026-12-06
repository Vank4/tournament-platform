import { Injectable, BadRequestException, NotFoundException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { ApplicationError } from '../../../shared/errors/application-error.js';
import {staffMutation} from '../../../shared/security/staff-mutation.js';
import {validateGate,validatePublisher} from '../application/compliance-admin-input.js';
import {hashToken} from '../../identity/infrastructure/local-auth-service.js';
import type {
  CapabilityGateKey,
  UpdateCapabilityGateDto,
  LaunchGateEvaluationResult,
  UpdatePublisherProfileDto,
} from '../domain/compliance.types.js';

const PROHIBITED_BETTING_KEYWORDS = [
  'bet',
  'wager',
  'odds',
  'jackpot',
  'side_bet',
  'viewer_bet',
  'gamble',
  'prediction_market',
];

@Injectable()
export class ComplianceService {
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
   * List all capability gates and launch evidence status.
   */
  async listGates(authorization: string | undefined) {
    return this.auth.withStaffActor(authorization, 'FINANCE', async (tx) => {
      const res = await tx.query(
        'SELECT * FROM compliance.capability_gate ORDER BY gate_key ASC',
      );
      return res.rows;
    });
  }

  /**
   * Update capability gate status with audit and mandatory evidence reference.
   */
  async updateGate(authorization: string | undefined, dto: UpdateCapabilityGateDto, key?:string) {
    return staffMutation(this.auth,authorization,'FINANCE','ADMIN_COMPLIANCE_GATE',key,dto,async (tx,actorId,store)=>{
      validateGate(dto);
      if(dto.isEnabled&&['REAL_MONEY_ENTRY','REAL_MONEY_PAYOUT'].includes(dto.gateKey))throw new ApplicationError('REAL_MONEY_CAPABILITY_DISABLED');
      if (dto.isEnabled && !dto.evidenceReference) {
        throw new BadRequestException('Enabling a capability gate requires an auditable evidenceReference');
      }

      const res = await tx.query(
        `UPDATE compliance.capability_gate
         SET is_enabled = $1,
             approved_by = $2,
             evidence_reference = COALESCE($3, evidence_reference),
             policy_version = COALESCE($4, policy_version),
             updated_at = clock_timestamp()
         WHERE gate_key = $5
         RETURNING *;`,
        [dto.isEnabled, actorId, dto.evidenceReference ?? null, dto.policyVersion ?? null, dto.gateKey],
      );

      if (res.rows.length === 0) {
        throw new NotFoundException(`Capability gate '${dto.gateKey}' not found`);
      }

      await this.audit(tx, store, 'CAPABILITY_GATE_UPDATED', 'compliance.capability_gate', res.rows[0].id, actorId, {
        gateKey: dto.gateKey,
        isEnabled: dto.isEnabled,
        evidence_reference_hash: dto.evidenceReference?hashToken(dto.evidenceReference):null,
      });

      return res.rows[0];
    });
  }

  /**
   * Evaluates if real-money competition can be safely enabled (all required launch gates must be green).
   */
  async evaluateLaunchGates(authorization: string | undefined): Promise<LaunchGateEvaluationResult> {
    return this.auth.withStaffActor(authorization, 'FINANCE', async (tx) => {
      const res = await tx.query(
        'SELECT * FROM compliance.capability_gate ORDER BY gate_key ASC',
      );
      const gates = res.rows;

      const unmetGates: string[] = [];
      for (const gate of gates) {
        if (gate.is_required_for_launch) {
          if (!gate.is_enabled || !gate.approved_by || !gate.evidence_reference) {
            unmetGates.push(gate.gate_key);
          }
        }
      }

      return {
        canLaunchRealMoney: false,
        unmetGates: [...new Set([...unmetGates,'REAL_MONEY_ENTRY','REAL_MONEY_PAYOUT'])],
        gates,
      };
    });
  }

  /**
   * Verify server-side that real-money capability is authorized before execution.
   */
  async assertRealMoneyEnabled(_tx: unknown, _capability:'ENTRY'|'PAYOUT'):Promise<void> {
    throw new ApplicationError('REAL_MONEY_CAPABILITY_DISABLED');
  }

  /**
   * Age policy guard: under 18 blocked from paid-entry tournaments.
   */
  assertAgeEligibilityForEntry(birthDate:string|Date|undefined,entryFeeV:bigint):void {
    if(entryFeeV<=0n)return;
    if(birthDate instanceof Date&&!Number.isFinite(birthDate.getTime()))throw new ApplicationError('MINOR_PAID_ENTRY_BLOCKED');
    const value=birthDate instanceof Date?birthDate.toISOString().slice(0,10):birthDate;
    const date=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T00:00:00Z'):new Date(NaN);
    const now=new Date();
    if(!Number.isFinite(date.getTime())||date>now||date.toISOString().slice(0,10)!==value)throw new ApplicationError('MINOR_PAID_ENTRY_BLOCKED');
    let age=now.getUTCFullYear()-date.getUTCFullYear();
    if(now.getUTCMonth()<date.getUTCMonth()||(now.getUTCMonth()===date.getUTCMonth()&&now.getUTCDate()<date.getUTCDate()))age--;
    if(age<18)throw new ApplicationError('MINOR_PAID_ENTRY_BLOCKED');
  }

  /**
   * Age policy guard: under 18 blocked from cash payouts.
   */
  assertAgeEligibilityForPayout(birthDate:string|Date|undefined):void {
    if(birthDate instanceof Date&&!Number.isFinite(birthDate.getTime()))throw new ApplicationError('MINOR_CASHOUT_BLOCKED');
    const value=birthDate instanceof Date?birthDate.toISOString().slice(0,10):birthDate;
    const date=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?new Date(value+'T00:00:00Z'):new Date(NaN);
    const now=new Date();
    if(!Number.isFinite(date.getTime())||date>now||date.toISOString().slice(0,10)!==value)throw new ApplicationError('MINOR_CASHOUT_BLOCKED');
    let age=now.getUTCFullYear()-date.getUTCFullYear();
    if(now.getUTCMonth()<date.getUTCMonth()||(now.getUTCMonth()===date.getUTCMonth()&&now.getUTCDate()<date.getUTCDate()))age--;
    if(age<18)throw new ApplicationError('MINOR_CASHOUT_BLOCKED');
  }

  /**
   * Skill competition boundary guard: checks and strictly rejects any betting/wager mechanics.
   */
  assertSkillCompetitionCompliance(payload: Record<string, unknown>): void {
    const jsonStr = JSON.stringify(payload).toLowerCase();
    for (const kw of PROHIBITED_BETTING_KEYWORDS) {
      if (jsonStr.includes(`"${kw}"`) || jsonStr.includes(`:${kw}`) || jsonStr.includes(`"${kw}_`)) {
        throw new BadRequestException(`Prohibited betting mechanic detected: '${kw}'. Tournament Platform is strictly a skill competition.`);
      }
    }
  }

  /**
   * Upsert publisher compliance profile.
   */
  async upsertPublisherProfile(authorization: string | undefined, dto: UpdatePublisherProfileDto, key?:string) {
    return staffMutation(this.auth,authorization,'FINANCE','ADMIN_PUBLISHER_METADATA',key,dto,async (tx,actorId,store)=>{
      validatePublisher(dto);
      const profileId = randomUUID();
      const sql = `
        INSERT INTO compliance.publisher_compliance_profile (
          id, game_id, commercial_tournament_allowed, branding_usage_allowed,
          broadcast_allowed, publisher_approval_required, is_approved, policy_version,
          approval_reference, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, clock_timestamp(), clock_timestamp())
        ON CONFLICT (game_id) DO UPDATE SET
          commercial_tournament_allowed = EXCLUDED.commercial_tournament_allowed,
          branding_usage_allowed = EXCLUDED.branding_usage_allowed,
          broadcast_allowed = EXCLUDED.broadcast_allowed,
          publisher_approval_required = EXCLUDED.publisher_approval_required,
          is_approved = EXCLUDED.is_approved,
          policy_version = EXCLUDED.policy_version,
          approval_reference = EXCLUDED.approval_reference,
          updated_at = clock_timestamp()
        RETURNING *;
      `;
      const res = await tx.query(sql, [
        profileId,
        dto.gameId,
        dto.commercialTournamentAllowed,
        dto.brandingUsageAllowed,
        dto.broadcastAllowed,
        dto.publisherApprovalRequired,
        dto.isApproved,
        dto.policyVersion ?? 'v1',
        dto.approvalReference ?? null,
      ]);

      await this.audit(tx, store, 'PUBLISHER_COMPLIANCE_UPDATED', 'compliance.publisher_compliance_profile', res.rows[0].id, actorId, {
        gameId: dto.gameId,
        isApproved: dto.isApproved,
        publisherApprovalRequired: dto.publisherApprovalRequired,
      });

      return res.rows[0];
    });
  }

  /**
   * Launch guard: verify publisher commercial approval if required.
   */
  async assertPublisherApproval(tx: any, gameId: string, hasRealMoneyOrCommercial: boolean): Promise<void> {
    if (!hasRealMoneyOrCommercial) return;

    const res = await tx.query(
      'SELECT * FROM compliance.publisher_compliance_profile WHERE game_id = $1',
      [gameId],
    );

    if (res.rows.length === 0) {
      // Missing profile defaults to requiring approval
      throw new ApplicationError('PUBLISHER_APPROVAL_REQUIRED');
    }

    const profile = res.rows[0];
    if (profile.publisher_approval_required && !profile.is_approved) {
      throw new ApplicationError('PUBLISHER_APPROVAL_REQUIRED');
    }
  }

}
