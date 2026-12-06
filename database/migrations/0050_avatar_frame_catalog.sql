-- Migration 0050: Master Avatar Frame Catalog (with Dynamic CDN Assets & Duration Policies),
-- User Frame Grants, Equipped Frame Reference & Event Engine FRAME Reward Support.

-- 1. Master Catalog of Prestige Avatar Frames
CREATE TABLE IF NOT EXISTS engagement.avatar_frame_catalog (
  frame_key TEXT PRIMARY KEY CHECK (frame_key ~ '^[A-Z0-9_]{3,64}$'),
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 2 AND 96),
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rarity TEXT NOT NULL CHECK (rarity IN (
    'COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'ARBITER', 'MYTHIC', 'SOVEREIGN'
  )),
  source_type TEXT NOT NULL CHECK (source_type IN (
    'DEFAULT', 'SEASON_RANK', 'EVENT_REWARD', 'VERIFIED_PARTNER', 'ADMIN_HONOR', 'OPERATOR_OFFICIAL', 'STAFF_OFFICIAL'
  )),
  visual_preset TEXT NOT NULL CHECK (visual_preset IN (
    'STEEL_TACTICAL',
    'BRONZE_VANGUARD',
    'TITANIUM_AEGIS',
    'GENESIS_SOLAR_CROWN',
    'TVP_ARBITER_INITIATE',
    'TVP_ARBITER_BRONZE',
    'TVP_ARBITER_GUARDIAN',
    'TVP_ARBITER_GRANDMASTER',
    'TVP_CRIMSON_MYTHIC',
    'TVP_SOVEREIGN_SEAL'
  )),
  asset_type TEXT NOT NULL DEFAULT 'PRESET_SVG' CHECK (asset_type IN (
    'PRESET_SVG', 'IMAGE_OVERLAY', 'SVG_URL', 'LOTTIE_JSON', 'RIVE_ANIM'
  )),
  asset_url TEXT CHECK (asset_url IS NULL OR asset_url ~ '^https?://'),
  duration_policy TEXT NOT NULL DEFAULT 'PERMANENT' CHECK (duration_policy IN (
    'PERMANENT', 'SEASONAL_NEXT_SEASON', 'CUSTOM_DURATION'
  )),
  default_duration_days INTEGER CHECK (default_duration_days IS NULL OR default_duration_days > 0),
  brand_seal_text TEXT NOT NULL DEFAULT '',
  effect_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_limited BOOLEAN NOT NULL DEFAULT FALSE,
  max_supply INTEGER CHECK (max_supply IS NULL OR max_supply > 0),
  is_purchasable BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_by UUID REFERENCES identity.user_account(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Ensure forward compatibility if table already existed before dynamic CDN columns
ALTER TABLE engagement.avatar_frame_catalog
  ADD COLUMN IF NOT EXISTS asset_type TEXT NOT NULL DEFAULT 'PRESET_SVG',
  ADD COLUMN IF NOT EXISTS asset_url TEXT,
  ADD COLUMN IF NOT EXISTS duration_policy TEXT NOT NULL DEFAULT 'PERMANENT',
  ADD COLUMN IF NOT EXISTS default_duration_days INTEGER;

CREATE INDEX IF NOT EXISTS idx_avatar_frame_catalog_rarity
  ON engagement.avatar_frame_catalog(rarity, sort_order);

-- 2. Unified User Frame Grant Ledger (Seasonal, Event, Verified Partner, Admin Honor, Official Staff)
CREATE TABLE IF NOT EXISTS engagement.user_frame_grant (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.user_account(id) ON DELETE CASCADE,
  frame_key TEXT NOT NULL REFERENCES engagement.avatar_frame_catalog(frame_key),
  grant_source TEXT NOT NULL CHECK (grant_source IN (
    'DEFAULT', 'SEASON_RANK', 'EVENT_REWARD', 'VERIFIED_PARTNER', 'ADMIN_HONOR', 'OPERATOR_OFFICIAL', 'STAFF_OFFICIAL'
  )),
  source_ref_id UUID,
  grant_reason TEXT NOT NULL DEFAULT '',
  granted_by UUID REFERENCES identity.user_account(id),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  valid_until TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  revoked_by UUID REFERENCES identity.user_account(id),
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_active_frame_grant
  ON engagement.user_frame_grant(user_id, frame_key)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_user_frame_grant_user
  ON engagement.user_frame_grant(user_id, status, granted_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_frame_grant_key
  ON engagement.user_frame_grant(frame_key, status);

-- 3. Equipped Frame Reference on User Account (NULL = Frameless default baseline)
ALTER TABLE identity.user_account
  ADD COLUMN IF NOT EXISTS equipped_frame_key TEXT REFERENCES engagement.avatar_frame_catalog(frame_key);

CREATE INDEX IF NOT EXISTS idx_user_account_equipped_frame
  ON identity.user_account(equipped_frame_key)
  WHERE equipped_frame_key IS NOT NULL;

-- 4. Extend Dynamic Event Engine Rewards to support Avatar Frame rewards ('FRAME')
DO $$
DECLARE
  con_name TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'engagement' AND table_name = 'event_reward'
  ) THEN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'engagement'
      AND t.relname = 'event_reward'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%reward_type%';

    IF con_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE engagement.event_reward DROP CONSTRAINT %I', con_name);
    END IF;

    ALTER TABLE engagement.event_reward
      ADD CONSTRAINT chk_event_reward_type
      CHECK (reward_type IN (
        'EVENT_POINTS', 'SEASON_POINTS', 'V_TOKEN', 'TITLE', 'BADGE', 'TICKET', 'FRAME'
      ));
  END IF;
END $$;

-- 5. Seed 10 Iconic TVP Branded Prestige Frames (5 Player + 4 Operator Tier Ladder + 1 Admin Sovereign)
INSERT INTO engagement.avatar_frame_catalog (
  frame_key, display_name, subtitle, description, rarity, source_type,
  visual_preset, asset_type, asset_url, duration_policy, default_duration_days,
  brand_seal_text, effect_config, is_limited, max_supply,
  is_purchasable, is_active, sort_order
)
VALUES
  (
    'TVP_STANDARD_STEEL',
    'Khung Thép Chiến Thuật',
    'Tân Binh Hoàn Thành Xác Thực TVP',
    'Khung chuẩn Esports tối giản với vành thép Obsidian vát cạnh kỹ thuật và 4 điểm ngắm chiến thuật đối xứng.',
    'COMMON',
    'DEFAULT',
    'STEEL_TACTICAL',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    '',
    '{"primary":"#94a3b8","secondary":"#334155","glow":"rgba(148,163,184,0.22)","animated":false,"sheen":false,"particles":0,"unlockCriteria":["Hoàn tất xác thực Email & liên kết ít nhất 1 Game UID","Đạt điểm Fair-Play từ 80% trở lên","Hoàn thành tối thiểu 1 giải đấu không bỏ cuộc (0 No-Show)"]}'::jsonb,
    FALSE,
    NULL,
    FALSE,
    TRUE,
    10
  ),
  (
    'BRONZE_VANGUARD',
    'Khung Chiến Binh Đồng',
    'Vinh Danh Sự Kiện & Tập Sự',
    'Khung đồng rèn ánh kim hai tầng kèm đôi cánh giáp hai bên và đinh tán chiến đấu cho người chơi hoàn thành chuỗi sự kiện.',
    'RARE',
    'EVENT_REWARD',
    'BRONZE_VANGUARD',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'VG',
    '{"primary":"#d9915b","secondary":"#7c3f1d","glow":"rgba(217,145,91,0.34)","animated":true,"sheen":false,"particles":0,"unlockCriteria":["Hoàn thành chuỗi nhiệm vụ Sự Kiện Chính Thức (Event Engine)","Tham gia từ 5 giải đấu hợp lệ trên nền tảng","Không có nợ phạt chưa tất toán"]}'::jsonb,
    FALSE,
    NULL,
    FALSE,
    TRUE,
    20
  ),
  (
    'TITANIUM_AEGIS',
    'Khung Khiên Bạch Kim',
    'Tuyển Thủ Ưu Tú • Mùa Giải (90 Ngày)',
    'Giáp bát giác Titanium bạc xước cao cấp, vòng quỹ đạo radar xoay tinh tế và viên kim cương dẫn hướng ở đỉnh.',
    'EPIC',
    'SEASON_RANK',
    'TITANIUM_AEGIS',
    'PRESET_SVG',
    NULL,
    'SEASONAL_NEXT_SEASON',
    90,
    'AEGIS',
    '{"primary":"#e2e8f0","secondary":"#64748b","glow":"rgba(226,232,240,0.42)","animated":true,"sheen":true,"particles":2,"unlockCriteria":["Lọt Top 100 BXH Mùa Giải hoặc Top 10% điểm SeasonPoints","Điểm Fair-Play duy trì từ 90% trong suốt mùa","Hiệu lực toàn bộ mùa kế tiếp (90 ngày theo Spec §22.2)"]}'::jsonb,
    FALSE,
    NULL,
    FALSE,
    TRUE,
    30
  ),
  (
    'GENESIS_GOLD_CHAMPION',
    'Khung Nguyệt Quế Hoàng Kim',
    'Nhà Vô Địch Mùa Giải • Top 1-3 (Mùa Kế Tiếp)',
    'Vòng nguyệt quế vàng chạm khắc đối xứng, vương miện đỉnh 3 chấu, hai cung hào quang xoay ngược chiều và tia ánh kim quét chéo.',
    'LEGENDARY',
    'SEASON_RANK',
    'GENESIS_SOLAR_CROWN',
    'PRESET_SVG',
    NULL,
    'SEASONAL_NEXT_SEASON',
    90,
    'S1',
    '{"primary":"#f6c453","secondary":"#b45309","glow":"rgba(246,196,83,0.55)","animated":true,"sheen":true,"particles":4,"unlockCriteria":["Xếp hạng Top 1–3 BXH Mùa Giải chính thức (Spec §22.2)","Không vi phạm kỷ luật nghiêm trọng trong mùa","Tự động trao khi thanh chốt mùa • Hiệu lực 90 ngày mùa kế tiếp"]}'::jsonb,
    TRUE,
    500,
    FALSE,
    TRUE,
    40
  ),
  (
    'TVP_ARBITER_INITIATE',
    'Khung Tập Sự Trọng Tài',
    'Người Phụ Trách Cấp 1 • Hạng Probation (OP1)',
    'Khung khởi đầu chính thức cho Người Phụ Trách mới được duyệt hồ sơ: vành thép Ngọc Lục Bảo tối giản, vòng hiệu chuẩn đơn, đỉnh tinh thể công lý và ấn triện OP1.',
    'ARBITER',
    'OPERATOR_OFFICIAL',
    'TVP_ARBITER_INITIATE',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'OP1',
    '{"primary":"#10b981","secondary":"#64748b","glow":"rgba(16,185,129,0.34)","animated":true,"sheen":false,"particles":0,"arbiterTier":"PROBATION","unlockCriteria":["Đủ 18 tuổi từ ngày sinh & hoàn tất xác thực eKYC","Điểm Fair-Play từ 90% • 0 nợ phạt • 0 án kỷ luật","Được Admin duyệt đơn nâng cấp Player → Operator (Tự động cấp)"]}'::jsonb,
    FALSE,
    NULL,
    FALSE,
    TRUE,
    42
  ),
  (
    'TVP_ARBITER_BRONZE',
    'Khung Trọng Tài Huy Hiệu Đồng',
    'Người Phụ Trách Cấp 2 • Hạng Bronze (OP2)',
    'Giáp Đồng Rèn khảm Ngọc Lục Bảo dành cho Trọng tài đã vượt sát hạch bộ môn đầu tiên: ngàm định vị hai bên, đỉnh khiên lục bảo và ấn triện OP2.',
    'ARBITER',
    'OPERATOR_OFFICIAL',
    'TVP_ARBITER_BRONZE',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'OP2',
    '{"primary":"#c8875a","secondary":"#10b981","glow":"rgba(200,135,90,0.42)","animated":true,"sheen":true,"particles":2,"arbiterTier":"BRONZE","unlockCriteria":["Vượt qua tối thiểu 1 bài thi Sát Hạch bộ môn (CCR-012)","Hoàn thành từ 5 giải đấu thực tế • 0 No-Show ca trực","Độ tin cậy SLA từ 95% • Đánh giá tuyển thủ từ 4.5 ★"]}'::jsonb,
    FALSE,
    NULL,
    FALSE,
    TRUE,
    44
  ),
  (
    'TVP_ARBITER_GUARDIAN',
    'Khung Trọng Tài Công Lý',
    'Người Phụ Trách Cấp 3 • Hạng Silver (OP)',
    'Khung nhận diện chuẩn mực dành cho Trọng tài chính thức hạng Silver: đôi cánh Ngọc Lục Bảo–Hoàng Kim, đỉnh Cán Cân Công Lý, 2 vòng quỹ đạo hiệu chuẩn và ấn triện OP phát sáng.',
    'ARBITER',
    'OPERATOR_OFFICIAL',
    'TVP_ARBITER_GUARDIAN',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'OP',
    '{"primary":"#10b981","secondary":"#f6c453","glow":"rgba(16,185,129,0.58)","animated":true,"sheen":true,"particles":6,"arbiterSeal":true,"arbiterTier":"SILVER","unlockCriteria":["Đạt chứng chỉ sát hạch từ 2 bộ môn / chế độ trở lên","Hoàn thành từ 20 giải đấu • Độ tin cậy SLA từ 97%","Đánh giá tuyển thủ từ 4.7 ★ • 0 án phạt kỷ luật trong mùa"]}'::jsonb,
    TRUE,
    200,
    FALSE,
    TRUE,
    46
  ),
  (
    'TVP_ARBITER_GRANDMASTER',
    'Khung Đại Trọng Tài Hoàng Kim',
    'Người Phụ Trách Cấp 4 • Hạng Gold Tối Thượng (OP★)',
    'Đỉnh cao danh dự của đội ngũ điều hành giải đấu: đôi cánh Hoàng Kim–Ngọc Lục Bảo hai tầng, Cán Cân Công Lý đính Hồng Ngọc Đỏ Laser, 3 vòng quỹ đạo và ấn triện OP★ siêu hiếm.',
    'ARBITER',
    'OPERATOR_OFFICIAL',
    'TVP_ARBITER_GRANDMASTER',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'OP★',
    '{"primary":"#f6c453","secondary":"#10b981","glow":"rgba(246,196,83,0.68)","animated":true,"sheen":true,"particles":6,"arbiterSeal":true,"arbiterTier":"GOLD","unlockCriteria":["Đạt hạng GOLD Tier • Điều hành từ 40 giải đấu (có giải 16+ đội hoặc BR 52)","Độ tin cậy SLA từ 99% • Đánh giá từ 4.85 ★ (tối thiểu 30 lượt)","0 án phạt toàn sự nghiệp & được Hội đồng Quản trị xét duyệt"]}'::jsonb,
    TRUE,
    30,
    FALSE,
    TRUE,
    48
  ),
  (
    'TVP_CRIMSON_MYTHIC',
    'Khung Huyền Thoại TVP',
    'Biểu Tượng Vinh Danh Thương Hiệu (TVP Verified)',
    'Biểu tượng danh giá bậc nhất tương đương dấu ấn xác thực thương hiệu TVP: đôi cánh phượng hoàng Đỏ Thẫm–Hoàng Kim, quỹ đạo năng lượng laser kép, hạt tàn lửa bay và ấn triện TVP phát sáng.',
    'MYTHIC',
    'VERIFIED_PARTNER',
    'TVP_CRIMSON_MYTHIC',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'TVP',
    '{"primary":"#ff2a4b","secondary":"#f6c453","glow":"rgba(255,42,75,0.68)","animated":true,"sheen":true,"particles":6,"verifiedPulse":true,"unlockCriteria":["Đối tác thương hiệu / KOL / Tuyển thủ Pro được TVP xác thực chính chủ","Hoặc vô địch giải đấu Đặc Biệt cấp Quốc Gia / Đại Sứ Cộng Đồng","Xét duyệt trực tiếp bởi Ban Điều Hành (Không mở bán)"]}'::jsonb,
    TRUE,
    100,
    FALSE,
    TRUE,
    50
  ),
  (
    'TVP_SOVEREIGN_SEAL',
    'Khung Hoàng Đế Quản Trị',
    'Hội Đồng Quản Trị & Tier-0 Master',
    'Khung xác thực chính chủ cấp cao nhất của TVP Command OS: giáp lục giác Bạch Kim–Đỏ Laser, đôi cánh hộ vệ, hai vòng năng lượng xoay nghịch chiều và con dấu bảo chứng chính thức.',
    'SOVEREIGN',
    'STAFF_OFFICIAL',
    'TVP_SOVEREIGN_SEAL',
    'PRESET_SVG',
    NULL,
    'PERMANENT',
    NULL,
    'OS',
    '{"primary":"#ff2a4b","secondary":"#f8fafc","glow":"rgba(255,42,75,0.62)","animated":true,"sheen":true,"particles":6,"officialSeal":true,"unlockCriteria":["Nhân viên nội bộ được tuyển dụng chính thức & SUPREME_MASTER ký duyệt khởi tạo tài khoản RBAC","Đủ 18 tuổi lao động, xác thực hồ sơ nhân sự & bắt buộc kích hoạt MFA TOTP/FIDO2","Tự động cấp khi khởi tạo tài khoản nhân sự • Tự động gỡ & khóa khi Offboarding"]}'::jsonb,
    TRUE,
    50,
    FALSE,
    TRUE,
    60
  )
ON CONFLICT (frame_key) DO NOTHING;

-- 6. Runtime Role Permissions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON
      engagement.avatar_frame_catalog,
      engagement.user_frame_grant
    TO tournament_runtime;
  END IF;
END $$;
