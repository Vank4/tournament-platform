import { Injectable, BadRequestException, NotFoundException, ConflictException, Inject } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {staffMutation,uuid} from '../../../shared/security/staff-mutation.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import {validateEventTemplate,validateEventCampaign} from '../application/event-admin-input.js';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import type {
  CreateEventTemplateDto,
  CreateEventCampaignDto,
  EvaluateEventProgressDto,
  EventCapability,
} from '../domain/event-engine.types.js';

const ALLOWED_CAPABILITIES: readonly EventCapability[] = [
  'TOURNAMENT_COMPLETED',
  'TOURNAMENT_WON',
  'TOURNAMENT_PLACEMENT',
  'MATCH_WON',
  'CHECK_IN',
  'WIN_STREAK',
] as const;

@Injectable()
export class EventEngineService {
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
   * Create a reusable event template.
   */
  async createTemplate(authorization: string | undefined, dto: CreateEventTemplateDto, key?:string) {
    return staffMutation(this.auth,authorization,'SEASON_MANAGEMENT','ADMIN_EVENT_createTemplate',key,dto,async (tx,actorId,store)=>{
      validateEventTemplate(dto);
      const templateId = randomUUID();
      const insertSql = `
        INSERT INTO engagement.event_template (
          id, code, name, description, category, default_config, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
        RETURNING *;
      `;
      const res = await tx.query(insertSql, [
        templateId,
        dto.code,
        dto.name,
        dto.description ?? null,
        dto.category,
        JSON.stringify(dto.defaultConfig ?? {}),
      ]);

      await this.audit(tx, store, 'EVENT_TEMPLATE_CREATED', 'engagement.event_template', templateId, actorId, {
        code: dto.code,
        name: dto.name,
        category: dto.category,
      });

      return res.rows[0];
    });
  }

  /**
   * Create an event campaign with objectives and rewards.
   */
  async createCampaign(authorization: string | undefined, dto: CreateEventCampaignDto, key?:string) {
    return staffMutation(this.auth,authorization,'SEASON_MANAGEMENT','ADMIN_EVENT_createCampaign',key,dto,async (tx,actorId,store)=>{
      validateEventCampaign(dto);
      if(dto.templateId&&!(await tx.query('SELECT 1 FROM engagement.event_template WHERE id=$1',[dto.templateId])).rowCount)throw new NotFoundException('Event template not found');
      if(dto.seasonId&&!(await tx.query('SELECT 1 FROM engagement.season WHERE id=$1',[dto.seasonId])).rowCount)throw new NotFoundException('Season not found');
      const startsAt = new Date(dto.startsAt);
      const endsAt = new Date(dto.endsAt);
      if (startsAt >= endsAt) {
        throw new BadRequestException('Event campaign startsAt must be before endsAt');
      }

      if (!dto.objectives || dto.objectives.length === 0) {
        throw new BadRequestException('Event campaign must specify at least one objective');
      }

      // Validate capabilities against whitelist
      for (const obj of dto.objectives) {
        if (!ALLOWED_CAPABILITIES.includes(obj.capability)) {
          throw new BadRequestException(`Capability '${obj.capability}' is not whitelisted`);
        }
        if (obj.targetCount < 1) {
          throw new BadRequestException('Objective targetCount must be at least 1');
        }
      }

      const campaignId = randomUUID();
      const campaignInsertSql = `
        INSERT INTO engagement.event_campaign (
          id, template_id, season_id, code, name, status, starts_at, ends_at,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, 'DRAFT', $6, $7, clock_timestamp(), clock_timestamp())
        RETURNING *;
      `;
      const campaignRes = await tx.query(campaignInsertSql, [
        campaignId,
        dto.templateId ?? null,
        dto.seasonId ?? null,
        dto.code,
        dto.name,
        startsAt,
        endsAt,
      ]);

      // Insert definition version 1
      const versionId = randomUUID();
      await tx.query(
        `INSERT INTO engagement.event_definition_version (
          id, campaign_id, version, status, rules_config, created_at
        ) VALUES ($1, $2, 1, 'DRAFT', $3, clock_timestamp());`,
        [versionId, campaignId, JSON.stringify({ objectives: dto.objectives, rewards: dto.rewards })],
      );

      // Insert objectives
      const createdObjectives = [];
      for (const obj of dto.objectives) {
        const objId = randomUUID();
        const objRes = await tx.query(
          `INSERT INTO engagement.event_objective (
            id, campaign_id, capability, target_count, parameters, created_at
          ) VALUES ($1, $2, $3, $4, $5, clock_timestamp())
          RETURNING *;`,
          [objId, campaignId, obj.capability, obj.targetCount, JSON.stringify(obj.parameters ?? {})],
        );
        createdObjectives.push(objRes.rows[0]);
      }

      // Insert rewards
      const createdRewards = [];
      for (const rew of dto.rewards ?? []) {
        const rewId = randomUUID();
        const rewRes = await tx.query(
          `INSERT INTO engagement.event_reward (
            id, campaign_id, reward_type, reward_value, cosmetic_key, created_at
          ) VALUES ($1, $2, $3, $4, $5, clock_timestamp())
          RETURNING *;`,
          [rewId, campaignId, rew.rewardType, rew.rewardValue, rew.cosmeticKey ?? null],
        );
        createdRewards.push(rewRes.rows[0]);
      }

      await this.audit(tx, store, 'EVENT_CAMPAIGN_CREATED', 'engagement.event_campaign', campaignId, actorId, {
        code: dto.code,
        name: dto.name,
        objectivesCount: createdObjectives.length,
        rewardsCount: createdRewards.length,
      });

      return {
        campaign: campaignRes.rows[0],
        objectives: createdObjectives,
        rewards: createdRewards,
      };
    });
  }

  /**
   * Publish campaign rules (transitions version to PUBLISHED).
   */
  async publishCampaign(authorization: string | undefined, campaignId: string, key?:string) {
    return staffMutation(this.auth,authorization,'SEASON_MANAGEMENT','ADMIN_EVENT_publishCampaign',key,campaignId,async (tx,actorId,store)=>{
      uuid(campaignId);
      const campRes = await tx.query('SELECT * FROM engagement.event_campaign WHERE id = $1 FOR UPDATE', [campaignId]);
      if (campRes.rows.length === 0) {
        throw new NotFoundException('Event campaign not found');
      }

      if(campRes.rows[0].status!=='DRAFT')throw new ConflictException('Draft campaign required');
      const published = await tx.query(
        `UPDATE engagement.event_definition_version
         SET status = 'PUBLISHED', published_at = clock_timestamp()
         WHERE campaign_id = $1 AND status = 'DRAFT' RETURNING id`,
        [campaignId],
      );
      if(!published.rowCount)throw new ConflictException('Draft definition required');

      await tx.query(
        `UPDATE engagement.event_campaign
         SET status = 'SCHEDULED', updated_at = clock_timestamp()
         WHERE id = $1 AND status = 'DRAFT'`,
        [campaignId],
      );

      await this.audit(tx, store, 'EVENT_CAMPAIGN_PUBLISHED', 'engagement.event_campaign', campaignId, actorId);
      return { success: true, campaignId, status: 'SCHEDULED' };
    });
  }

  /**
   * Activate campaign.
   */
  async activateCampaign(authorization: string | undefined, campaignId: string, key?:string) {
    return staffMutation(this.auth,authorization,'SEASON_MANAGEMENT','ADMIN_EVENT_activateCampaign',key,campaignId,async (tx,actorId,store)=>{
      uuid(campaignId);
      const campRes = await tx.query('SELECT * FROM engagement.event_campaign WHERE id = $1 FOR UPDATE', [campaignId]);
      if (campRes.rows.length === 0) {
        throw new NotFoundException('Event campaign not found');
      }

      const camp = campRes.rows[0];
      if (camp.status !== 'SCHEDULED' && camp.status !== 'PAUSED') {
        throw new BadRequestException(`Cannot activate campaign in status '${camp.status}'`);
      }

      const version=await tx.query("SELECT 1 FROM engagement.event_definition_version WHERE campaign_id=$1 AND status='PUBLISHED'",[campaignId]);
      if(!version.rowCount)throw new ConflictException('Published definition required');
      const now=(await tx.query<{now:Date}>('SELECT clock_timestamp() AS now')).rows[0]!.now;
      if(new Date(camp.starts_at)>now||new Date(camp.ends_at)<=now)throw new ConflictException('Outside campaign window');
      const updated = await tx.query(
        `UPDATE engagement.event_campaign
         SET status = 'ACTIVE', updated_at = clock_timestamp()
         WHERE id = $1
         RETURNING *;`,
        [campaignId],
      );

      await this.audit(tx, store, 'EVENT_CAMPAIGN_ACTIVATED', 'engagement.event_campaign', campaignId, actorId);
      return updated.rows[0];
    });
  }

  /**
   * End campaign.
   */
  async endCampaign(authorization: string | undefined, campaignId: string, key?:string) {
    return staffMutation(this.auth,authorization,'SEASON_MANAGEMENT','ADMIN_EVENT_endCampaign',key,campaignId,async (tx,actorId,store)=>{
      uuid(campaignId);
      const campRes = await tx.query('SELECT * FROM engagement.event_campaign WHERE id = $1 FOR UPDATE', [campaignId]);
      if (campRes.rows.length === 0) {
        throw new NotFoundException('Event campaign not found');
      }

      if(campRes.rows[0].status!=='ACTIVE')throw new ConflictException('Active campaign required');
      const updated = await tx.query(
        `UPDATE engagement.event_campaign
         SET status = 'ENDED', updated_at = clock_timestamp()
         WHERE id = $1
         RETURNING *;`,
        [campaignId],
      );

      await this.audit(tx, store, 'EVENT_CAMPAIGN_ENDED', 'engagement.event_campaign', campaignId, actorId);
      return updated.rows[0];
    });
  }

  /**
   * Evaluate incoming domain event against all active campaigns and objectives with deduplication.
   */
  async evaluateProgress(authorization: string | undefined, _dto: EvaluateEventProgressDto) {
    return this.auth.withStaffActor(authorization,'SEASON_MANAGEMENT', async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * Claim an event reward.
   */
  async claimReward(authorization: string | undefined, _campaignId: string, _rewardId: string) {
    return this.auth.withSessionActor(authorization, async () => {
      throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    });
  }

  /**
   * List active campaigns with objectives and rewards.
   */
  async listActiveCampaigns(authorization: string | undefined) {
    return this.auth.withSessionActor(authorization, async (tx) => {
      const campRes = await tx.query(
        `SELECT * FROM engagement.event_campaign
         WHERE status = 'ACTIVE'
         ORDER BY starts_at ASC;`,
      );

      const campaigns = [];
      for (const camp of campRes.rows) {
        const objRes = await tx.query(
          'SELECT * FROM engagement.event_objective WHERE campaign_id = $1',
          [camp.id],
        );
        const rewRes = await tx.query(
          'SELECT * FROM engagement.event_reward WHERE campaign_id = $1',
          [camp.id],
        );
        campaigns.push({
          ...camp,
          objectives: objRes.rows,
          rewards: rewRes.rows,
        });
      }

      return campaigns;
    });
  }

  /**
   * Get progress of current user for a campaign.
   */
  async getCampaignProgress(authorization: string | undefined, campaignId: string) {
    return this.auth.withSessionActor(authorization, async (tx, actorId) => {
      const campRes = await tx.query('SELECT * FROM engagement.event_campaign WHERE id = $1', [campaignId]);
      if (campRes.rows.length === 0) {
        throw new NotFoundException('Event campaign not found');
      }

      const objRes = await tx.query(
        'SELECT * FROM engagement.event_objective WHERE campaign_id = $1',
        [campaignId],
      );

      const progRes = await tx.query(
        'SELECT * FROM engagement.event_progress WHERE campaign_id = $1 AND user_id = $2',
        [campaignId, actorId],
      );

      const claimsRes = await tx.query(
        'SELECT * FROM engagement.event_reward_claim WHERE campaign_id = $1 AND user_id = $2',
        [campaignId, actorId],
      );

      return {
        campaign: campRes.rows[0],
        objectives: objRes.rows,
        progress: progRes.rows,
        claims: claimsRes.rows,
      };
    });
  }
}
