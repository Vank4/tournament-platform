import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import { PrivilegedSurfaceInterceptor } from '../../../shared/security/privileged-surface.interceptor.js';

type FrameRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY' | 'ARBITER' | 'MYTHIC' | 'SOVEREIGN';
type FrameSourceType =
  | 'DEFAULT'
  | 'SEASON_RANK'
  | 'EVENT_REWARD'
  | 'VERIFIED_PARTNER'
  | 'ADMIN_HONOR'
  | 'OPERATOR_OFFICIAL'
  | 'STAFF_OFFICIAL';
type FrameVisualPreset =
  | 'TIER_PARAMETRIC'
  | 'STEEL_TACTICAL'
  | 'BRONZE_VANGUARD'
  | 'TITANIUM_AEGIS'
  | 'GENESIS_SOLAR_CROWN'
  | 'TVP_ARBITER_INITIATE'
  | 'TVP_ARBITER_BRONZE'
  | 'TVP_ARBITER_GUARDIAN'
  | 'TVP_ARBITER_GRANDMASTER'
  | 'TVP_CRIMSON_MYTHIC'
  | 'TVP_SOVEREIGN_SEAL';
type FrameAssetType = 'PRESET_SVG' | 'IMAGE_OVERLAY' | 'SVG_URL' | 'LOTTIE_JSON' | 'RIVE_ANIM';
type FrameDurationPolicy = 'PERMANENT' | 'SEASONAL_NEXT_SEASON' | 'CUSTOM_DURATION';

const VALID_RARITIES: FrameRarity[] = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'ARBITER', 'MYTHIC', 'SOVEREIGN'];
const VALID_SOURCES: FrameSourceType[] = [
  'DEFAULT',
  'SEASON_RANK',
  'EVENT_REWARD',
  'VERIFIED_PARTNER',
  'ADMIN_HONOR',
  'OPERATOR_OFFICIAL',
  'STAFF_OFFICIAL',
];
const VALID_PRESETS: FrameVisualPreset[] = [
  'TIER_PARAMETRIC',
  'STEEL_TACTICAL',
  'BRONZE_VANGUARD',
  'TITANIUM_AEGIS',
  'GENESIS_SOLAR_CROWN',
  'TVP_ARBITER_INITIATE',
  'TVP_ARBITER_BRONZE',
  'TVP_ARBITER_GUARDIAN',
  'TVP_ARBITER_GRANDMASTER',
  'TVP_CRIMSON_MYTHIC',
  'TVP_SOVEREIGN_SEAL',
];
const VALID_ASSET_TYPES: FrameAssetType[] = [
  'PRESET_SVG',
  'IMAGE_OVERLAY',
  'SVG_URL',
  'LOTTIE_JSON',
  'RIVE_ANIM',
];
const VALID_DURATION_POLICIES: FrameDurationPolicy[] = [
  'PERMANENT',
  'SEASONAL_NEXT_SEASON',
  'CUSTOM_DURATION',
];
const FRAME_KEY_RE = /^[A-Z0-9_]{3,64}$/;
const HTTP_URL_RE = /^https?:\/\/[^\s]{4,1024}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('admin/frames')
@UseInterceptors(PrivilegedSurfaceInterceptor)
export class AdminAvatarFramesController {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
  ) {}

  private respond(res: Response, data: unknown, statusCode = 200) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(statusCode).json({
      success: true,
      data,
      meta: {
        request_id: res.locals.requestId,
        correlation_id: res.locals.correlationId,
      },
    });
  }

  @Get()
  async listCatalog(@Req() req: Request, @Res() res: Response) {
    await this.auth.limit('admin-frames-list', req.ip ?? 'unknown');

    const data = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => {
        try {
          await tx.query('SAVEPOINT frame_catalog_query');
          const result = await tx.query<{
            frame_key: string;
            display_name: string;
            subtitle: string;
            description: string;
            rarity: FrameRarity;
            source_type: FrameSourceType;
            visual_preset: FrameVisualPreset;
            asset_type: FrameAssetType;
            asset_url: string | null;
            duration_policy: FrameDurationPolicy;
            default_duration_days: number | null;
            brand_seal_text: string;
            effect_config: Record<string, unknown>;
            is_limited: boolean;
            max_supply: number | null;
            is_purchasable: boolean;
            is_active: boolean;
            sort_order: number;
            active_holders: string;
            equipped_holders: string;
          }>(
            `SELECT c.frame_key,
                    c.display_name,
                    c.subtitle,
                    c.description,
                    c.rarity,
                    c.source_type,
                    c.visual_preset,
                    COALESCE(c.asset_type, 'PRESET_SVG') AS asset_type,
                    c.asset_url,
                    COALESCE(c.duration_policy, 'PERMANENT') AS duration_policy,
                    c.default_duration_days,
                    c.brand_seal_text,
                    c.effect_config,
                    c.is_limited,
                    c.max_supply,
                    c.is_purchasable,
                    c.is_active,
                    c.sort_order,
                    (
                      COALESCE((SELECT COUNT(*) FROM engagement.user_frame_grant g WHERE g.frame_key = c.frame_key AND g.status = 'ACTIVE'), 0)
                      + COALESCE((SELECT COUNT(*) FROM engagement.seasonal_frame_grant sg WHERE sg.frame_key = c.frame_key AND sg.status = 'ACTIVE'), 0)
                    )::text AS active_holders,
                    COALESCE((SELECT COUNT(*) FROM identity.user_account u WHERE u.equipped_frame_key = c.frame_key), 0)::text AS equipped_holders
             FROM engagement.avatar_frame_catalog c
             ORDER BY c.sort_order ASC, c.created_at ASC`,
          );
          await tx.query('RELEASE SAVEPOINT frame_catalog_query');

          return {
            source: 'database',
            items: result.rows.map((r) => ({
              frameKey: r.frame_key,
              displayName: r.display_name,
              subtitle: r.subtitle,
              description: r.description,
              rarity: r.rarity,
              sourceType: r.source_type,
              visualPreset: r.visual_preset,
              assetType: r.asset_type,
              assetUrl: r.asset_url,
              durationPolicy: r.duration_policy,
              defaultDurationDays: r.default_duration_days,
              brandSealText: r.brand_seal_text,
              effectConfig: r.effect_config ?? {},
              unlockCriteria: Array.isArray((r.effect_config as Record<string, unknown> | null)?.unlockCriteria)
                ? ((r.effect_config as Record<string, unknown>).unlockCriteria as string[])
                : [],
              isLimited: r.is_limited,
              maxSupply: r.max_supply,
              isPurchasable: r.is_purchasable,
              isActive: r.is_active,
              sortOrder: r.sort_order,
              activeHolders: Number(r.active_holders || 0),
              equippedHolders: Number(r.equipped_holders || 0),
            })),
          };
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT frame_catalog_query');
          return {
            source: 'migration_pending',
            items: [],
          };
        }
      },
    );

    this.respond(res, data);
  }

  @Post()
  async upsertFrame(
    @Body()
    body: {
      frameKey?: string;
      displayName?: string;
      subtitle?: string;
      description?: string;
      rarity?: string;
      sourceType?: string;
      visualPreset?: string;
      assetType?: string;
      assetUrl?: string | null;
      durationPolicy?: string;
      defaultDurationDays?: number | null;
      brandSealText?: string;
      isLimited?: boolean;
      maxSupply?: number | null;
      isActive?: boolean;
      sortOrder?: number;
      effectConfig?: Record<string, unknown>;
      reason?: string;
    },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-frames-upsert', req.ip ?? 'unknown');

    const frameKey = String(body?.frameKey ?? '').trim().toUpperCase();
    const displayName = String(body?.displayName ?? '').trim();
    const subtitle = String(body?.subtitle ?? '').trim().slice(0, 120);
    const description = String(body?.description ?? '').trim().slice(0, 400);
    const rarity = String(body?.rarity ?? 'RARE').toUpperCase() as FrameRarity;
    const sourceType = String(body?.sourceType ?? 'ADMIN_HONOR').toUpperCase() as FrameSourceType;
    const visualPreset = String(body?.visualPreset ?? 'TITANIUM_AEGIS').toUpperCase() as FrameVisualPreset;
    const assetType = String(body?.assetType ?? 'PRESET_SVG').toUpperCase() as FrameAssetType;
    const assetUrlRaw = body?.assetUrl ? String(body.assetUrl).trim() : '';
    const assetUrl = assetUrlRaw.length > 0 ? assetUrlRaw : null;
    const durationPolicy = String(body?.durationPolicy ?? 'PERMANENT').toUpperCase() as FrameDurationPolicy;
    const defaultDurationDays =
      durationPolicy === 'PERMANENT'
        ? null
        : body?.defaultDurationDays !== undefined &&
            body?.defaultDurationDays !== null &&
            Number(body.defaultDurationDays) > 0
          ? Math.floor(Number(body.defaultDurationDays))
          : durationPolicy === 'SEASONAL_NEXT_SEASON'
            ? 90
            : 30;
    const brandSealText = String(body?.brandSealText ?? '').trim().toUpperCase().slice(0, 8);
    const isLimited = Boolean(body?.isLimited);
    const maxSupply =
      isLimited && body?.maxSupply !== undefined && body?.maxSupply !== null && Number(body.maxSupply) > 0
        ? Math.floor(Number(body.maxSupply))
        : null;
    const isActive = body?.isActive !== false;
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Math.floor(Number(body?.sortOrder)) : 100;
    const reason = String(body?.reason ?? 'Cập nhật danh mục khung Avatar Vinh danh').trim();

    if (!FRAME_KEY_RE.test(frameKey)) {
      throw new BadRequestException('frameKey phải dài 3-64 ký tự gồm chữ in hoa, số và dấu gạch dưới (A-Z, 0-9, _).');
    }
    if (displayName.length < 2 || displayName.length > 96) {
      throw new BadRequestException('displayName phải dài từ 2 đến 96 ký tự.');
    }
    if (!VALID_RARITIES.includes(rarity)) {
      throw new BadRequestException('rarity không hợp lệ.');
    }
    if (!VALID_SOURCES.includes(sourceType)) {
      throw new BadRequestException('sourceType không hợp lệ.');
    }
    if (!VALID_PRESETS.includes(visualPreset)) {
      throw new BadRequestException('visualPreset không hợp lệ.');
    }
    if (!VALID_ASSET_TYPES.includes(assetType)) {
      throw new BadRequestException('assetType không hợp lệ.');
    }
    if (assetType !== 'PRESET_SVG' && (!assetUrl || !HTTP_URL_RE.test(assetUrl))) {
      throw new BadRequestException('assetUrl phải là đường dẫn HTTP/HTTPS CDN hợp lệ khi dùng asset động.');
    }
    if (assetUrl && !HTTP_URL_RE.test(assetUrl)) {
      throw new BadRequestException('assetUrl phải bắt đầu bằng http:// hoặc https://.');
    }
    if (!VALID_DURATION_POLICIES.includes(durationPolicy)) {
      throw new BadRequestException('durationPolicy không hợp lệ.');
    }

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actorUserId) => {
        await tx.query(
          `INSERT INTO engagement.avatar_frame_catalog (
             frame_key, display_name, subtitle, description, rarity, source_type,
             visual_preset, asset_type, asset_url, duration_policy, default_duration_days,
             brand_seal_text, effect_config, is_limited, max_supply,
             is_purchasable, is_active, sort_order, created_by, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, FALSE, $16, $17, $18::uuid, clock_timestamp())
           ON CONFLICT (frame_key) DO UPDATE SET
             display_name = EXCLUDED.display_name,
             subtitle = EXCLUDED.subtitle,
             description = EXCLUDED.description,
             rarity = EXCLUDED.rarity,
             source_type = EXCLUDED.source_type,
             visual_preset = EXCLUDED.visual_preset,
             asset_type = EXCLUDED.asset_type,
             asset_url = EXCLUDED.asset_url,
             duration_policy = EXCLUDED.duration_policy,
             default_duration_days = EXCLUDED.default_duration_days,
             brand_seal_text = EXCLUDED.brand_seal_text,
             effect_config = EXCLUDED.effect_config,
             is_limited = EXCLUDED.is_limited,
             max_supply = EXCLUDED.max_supply,
             is_active = EXCLUDED.is_active,
             sort_order = EXCLUDED.sort_order,
             updated_at = clock_timestamp()`,
          [
            frameKey,
            displayName,
            subtitle,
            description,
            rarity,
            sourceType,
            visualPreset,
            assetType,
            assetUrl,
            durationPolicy,
            defaultDurationDays,
            brandSealText,
            JSON.stringify(body?.effectConfig ?? {}),
            isLimited,
            maxSupply,
            isActive,
            sortOrder,
            actorUserId,
          ],
        );

        await tx.query(
          `INSERT INTO audit.audit_log (id, actor_user_id, actor_role, action, resource_type, resource_id, metadata)
           VALUES ($1::uuid, $2::uuid, 'STAFF', 'ADMIN_AVATAR_FRAME_CATALOG_UPSERTED', 'AVATAR_FRAME', $3, $4::jsonb)`,
          [
            randomUUID(),
            actorUserId,
            frameKey,
            JSON.stringify({
              frameKey,
              displayName,
              rarity,
              sourceType,
              visualPreset,
              assetType,
              assetUrl,
              durationPolicy,
              defaultDurationDays,
              isLimited,
              maxSupply,
              reason,
            }),
          ],
        );

        return {
          frameKey,
          displayName,
          rarity,
          sourceType,
          visualPreset,
          assetType,
          assetUrl,
          durationPolicy,
          defaultDurationDays,
          isLimited,
          maxSupply,
          isActive,
        };
      },
    );

    this.respond(res, result, 201);
  }

  @Post('grant')
  async grantFrame(
    @Body()
    body: {
      userId?: string;
      frameKey?: string;
      grantSource?: string;
      validUntil?: string | null;
      durationDays?: number | null;
      useCatalogDuration?: boolean;
      equipNow?: boolean;
      reason?: string;
    },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-frames-grant', req.ip ?? 'unknown');

    const userId = String(body?.userId ?? '').trim();
    const frameKey = String(body?.frameKey ?? '').trim().toUpperCase();
    const grantSource = String(body?.grantSource ?? 'ADMIN_HONOR').toUpperCase() as FrameSourceType;
    const equipNow = body?.equipNow !== false;
    const reason = String(body?.reason ?? '').trim();
    const explicitValidUntil = body?.validUntil ? String(body.validUntil).trim() : null;
    const explicitDurationDays =
      body?.durationDays !== undefined && body?.durationDays !== null && Number(body.durationDays) > 0
        ? Math.floor(Number(body.durationDays))
        : null;
    const useCatalogDuration = body?.useCatalogDuration !== false;

    if (!UUID_RE.test(userId)) {
      throw new BadRequestException('userId phải là UUID hợp lệ.');
    }
    if (!FRAME_KEY_RE.test(frameKey)) {
      throw new BadRequestException('frameKey không hợp lệ.');
    }
    if (!VALID_SOURCES.includes(grantSource)) {
      throw new BadRequestException('grantSource không hợp lệ.');
    }
    if (reason.length < 4) {
      throw new BadRequestException('Vui lòng nhập lý do trao khung (tối thiểu 4 ký tự) để lưu audit_log.');
    }

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actorUserId) => {
        const frameRes = await tx.query<{
          frame_key: string;
          display_name: string;
          is_limited: boolean;
          max_supply: number | null;
          is_active: boolean;
          duration_policy: FrameDurationPolicy | null;
          default_duration_days: number | null;
        }>(
          `SELECT frame_key, display_name, is_limited, max_supply, is_active,
                  duration_policy, default_duration_days
           FROM engagement.avatar_frame_catalog
           WHERE frame_key = $1`,
          [frameKey],
        );
        const frame = frameRes.rows[0];
        if (!frame || !frame.is_active) {
          throw new BadRequestException(`Khung ${frameKey} không tồn tại hoặc đang bị vô hiệu hóa.`);
        }

        let resolvedValidUntil: string | null = explicitValidUntil;
        if (!resolvedValidUntil && explicitDurationDays !== null) {
          resolvedValidUntil = new Date(Date.now() + explicitDurationDays * 86_400_000).toISOString();
        } else if (
          !resolvedValidUntil &&
          useCatalogDuration &&
          frame.duration_policy &&
          frame.duration_policy !== 'PERMANENT' &&
          frame.default_duration_days
        ) {
          resolvedValidUntil = new Date(Date.now() + frame.default_duration_days * 86_400_000).toISOString();
        }

        if (frame.is_limited && frame.max_supply !== null) {
          const countRes = await tx.query<{ total: string }>(
            `SELECT COUNT(*)::text AS total
             FROM engagement.user_frame_grant
             WHERE frame_key = $1 AND status = 'ACTIVE' AND user_id <> $2::uuid`,
            [frameKey, userId],
          );
          if (Number(countRes.rows[0]?.total ?? 0) >= frame.max_supply) {
            throw new BadRequestException(`Khung giới hạn ${frame.display_name} đã đạt giới hạn phát hành (${frame.max_supply}).`);
          }
        }

        const existingRes = await tx.query<{ id: string }>(
          `SELECT id::text AS id
           FROM engagement.user_frame_grant
           WHERE user_id = $1::uuid AND frame_key = $2 AND status = 'ACTIVE'
           LIMIT 1`,
          [userId, frameKey],
        );

        let grantId = existingRes.rows[0]?.id;
        if (!grantId) {
          grantId = randomUUID();
          await tx.query(
            `INSERT INTO engagement.user_frame_grant (
               id, user_id, frame_key, grant_source, grant_reason, granted_by, valid_until, status
             )
             VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6::uuid, $7::timestamptz, 'ACTIVE')`,
            [grantId, userId, frameKey, grantSource, reason, actorUserId, resolvedValidUntil],
          );
        } else {
          await tx.query(
            `UPDATE engagement.user_frame_grant
             SET valid_until = $2::timestamptz, grant_reason = $3
             WHERE id = $1::uuid`,
            [grantId, resolvedValidUntil, reason],
          );
        }

        if (equipNow) {
          await tx.query(
            `UPDATE identity.user_account
             SET equipped_frame_key = $2
             WHERE id = $1::uuid`,
            [userId, frameKey],
          );
        }

        await tx.query(
          `INSERT INTO audit.audit_log (id, actor_user_id, actor_role, action, resource_type, resource_id, metadata)
           VALUES ($1::uuid, $2::uuid, 'STAFF', 'ADMIN_AVATAR_FRAME_GRANTED', 'USER_ACCOUNT', $3, $4::jsonb)`,
          [
            randomUUID(),
            actorUserId,
            userId,
            JSON.stringify({ grantId, frameKey, grantSource, equipNow, validUntil: resolvedValidUntil, reason }),
          ],
        );

        return {
          grantId,
          userId,
          frameKey,
          displayName: frame.display_name,
          equipped: equipNow,
          validUntil: resolvedValidUntil,
        };
      },
    );

    this.respond(res, result, 201);
  }

  @Post('revoke')
  async revokeFrame(
    @Body()
    body: {
      userId?: string;
      frameKey?: string;
      reason?: string;
    },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-frames-revoke', req.ip ?? 'unknown');

    const userId = String(body?.userId ?? '').trim();
    const frameKey = String(body?.frameKey ?? '').trim().toUpperCase();
    const reason = String(body?.reason ?? '').trim();

    if (!UUID_RE.test(userId) || !FRAME_KEY_RE.test(frameKey)) {
      throw new BadRequestException('userId hoặc frameKey không hợp lệ.');
    }
    if (reason.length < 4) {
      throw new BadRequestException('Vui lòng nhập lý do thu hồi khung (tối thiểu 4 ký tự).');
    }

    const result = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx, actorUserId) => {
        await tx.query(
          `UPDATE engagement.user_frame_grant
           SET status = 'REVOKED',
               revoked_by = $3::uuid,
               revoked_at = clock_timestamp(),
               revoke_reason = $4
           WHERE user_id = $1::uuid AND frame_key = $2 AND status = 'ACTIVE'`,
          [userId, frameKey, actorUserId, reason],
        );

        await tx.query(
          `UPDATE identity.user_account
           SET equipped_frame_key = NULL
           WHERE id = $1::uuid AND equipped_frame_key = $2`,
          [userId, frameKey],
        );

        await tx.query(
          `INSERT INTO audit.audit_log (id, actor_user_id, actor_role, action, resource_type, resource_id, metadata)
           VALUES ($1::uuid, $2::uuid, 'STAFF', 'ADMIN_AVATAR_FRAME_REVOKED', 'USER_ACCOUNT', $3, $4::jsonb)`,
          [
            randomUUID(),
            actorUserId,
            userId,
            JSON.stringify({ frameKey, reason }),
          ],
        );

        return { userId, frameKey, revoked: true };
      },
    );

    this.respond(res, result);
  }

  @Get('holders/:frameKey')
  async listHolders(
    @Param('frameKey') rawFrameKey: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.auth.limit('admin-frames-holders', req.ip ?? 'unknown');
    const frameKey = String(rawFrameKey ?? '').trim().toUpperCase();
    if (!FRAME_KEY_RE.test(frameKey)) {
      throw new BadRequestException('frameKey không hợp lệ.');
    }

    const data = await this.auth.withStaffActor(
      req.headers.authorization,
      'MODERATION',
      async (tx) => {
        try {
          await tx.query('SAVEPOINT frame_holders_query');
          const rows = await tx.query<{
            grant_id: string;
            user_id: string;
            username: string | null;
            canonical_email: string;
            grant_source: string;
            grant_reason: string;
            granted_at: Date;
            valid_until: Date | null;
            equipped: boolean;
          }>(
            `SELECT g.id::text AS grant_id,
                    u.id::text AS user_id,
                    u.username,
                    u.canonical_email,
                    g.grant_source,
                    g.grant_reason,
                    g.granted_at,
                    g.valid_until,
                    (u.equipped_frame_key = g.frame_key) AS equipped
             FROM engagement.user_frame_grant g
             JOIN identity.user_account u ON u.id = g.user_id
             WHERE g.frame_key = $1 AND g.status = 'ACTIVE'
             ORDER BY g.granted_at DESC
             LIMIT 100`,
            [frameKey],
          );
          await tx.query('RELEASE SAVEPOINT frame_holders_query');
          return { frameKey, items: rows.rows };
        } catch {
          await tx.query('ROLLBACK TO SAVEPOINT frame_holders_query');
          return { frameKey, items: [] };
        }
      },
    );

    this.respond(res, data);
  }
}
