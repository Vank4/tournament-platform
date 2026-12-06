-- 0019: Governance, Moderation, Sanctions, Appeals & Participant-Only Operator Reviews

-- 1. Moderation Cases (Hồ sơ xử lý vi phạm bằng chứng)
CREATE TABLE moderation.moderation_case (
  id UUID PRIMARY KEY,
  case_number TEXT NOT NULL UNIQUE,
  subject_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  state TEXT NOT NULL DEFAULT 'OPEN' CHECK (state IN ('OPEN', 'UNDER_REVIEW', 'ACTIONED', 'DISMISSED', 'RESOLVED')),
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  assigned_moderator_id UUID REFERENCES identity.user_account(id),
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 3 AND 500),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 2. Reports (Báo cáo từ người dùng/tuyển thủ - Signal only, many reports MUST NOT auto-ban)
CREATE TABLE moderation.report (
  id UUID PRIMARY KEY,
  reporter_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('USER', 'MATCH', 'TOURNAMENT', 'CHAT', 'OPERATOR_REVIEW')),
  target_id UUID NOT NULL,
  subject_user_id UUID REFERENCES identity.user_account(id),
  reason_code TEXT NOT NULL CHECK (reason_code IN (
    'CHEATING', 'MATCH_FIXING', 'HARASSMENT', 'SPAM', 'NO_SHOW_ABUSE',
    'MULTI_ACCOUNT_ABUSE', 'BAN_EVASION', 'OPERATOR_NO_SHOW', 'OPERATOR_LATE_CANCEL',
    'OPERATOR_BIAS', 'OPERATOR_RESULT_MANIPULATION', 'OPERATOR_CREDENTIAL_LEAK',
    'OPERATOR_ABANDONMENT', 'OTHER'
  )),
  details TEXT CHECK (details IS NULL OR length(details) <= 2000),
  evidence_urls TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'LINKED_TO_CASE', 'DISMISSED')),
  moderation_case_id UUID REFERENCES moderation.moderation_case(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (reporter_user_id <> subject_user_id)
);

-- 3. Violations (Lỗi vi phạm có bằng chứng và actor quyết định)
CREATE TABLE moderation.violation (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES moderation.moderation_case(id),
  subject_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  violation_type TEXT NOT NULL CHECK (violation_type IN (
    'CHEATING', 'MATCH_FIXING', 'HARASSMENT', 'SPAM', 'NO_SHOW_ABUSE',
    'MULTI_ACCOUNT_ABUSE', 'BAN_EVASION', 'OPERATOR_NO_SHOW', 'OPERATOR_LATE_CANCEL',
    'OPERATOR_BIAS', 'OPERATOR_RESULT_MANIPULATION', 'OPERATOR_CREDENTIAL_LEAK',
    'OPERATOR_ABANDONMENT', 'RULE_INFRACTION'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  evidence_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  decision_actor_id UUID NOT NULL REFERENCES identity.user_account(id),
  notes TEXT CHECK (notes IS NULL OR length(notes) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 4. Sanctions (Bậc thang chế tài Sanction Ladder: 0..5)
CREATE TABLE moderation.sanction (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES moderation.moderation_case(id),
  violation_id UUID NOT NULL REFERENCES moderation.violation(id),
  subject_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  sanction_type TEXT NOT NULL CHECK (sanction_type IN (
    'WARNING', 'FEATURE_RESTRICTION', 'TOURNAMENT_SUSPENSION',
    'OPERATOR_SUSPENSION', 'ACCOUNT_TEMP_SUSPENSION', 'ACCOUNT_PERMANENT_BAN'
  )),
  state TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (state IN ('DRAFT', 'ACTIVE', 'APPEALED', 'UPHELD', 'REDUCED', 'REVOKED', 'EXPIRED')),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 5 AND 500),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  expires_at TIMESTAMPTZ,
  appeal_deadline TIMESTAMPTZ NOT NULL,
  issued_by_id UUID NOT NULL REFERENCES identity.user_account(id),
  approved_by_id UUID REFERENCES identity.user_account(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (
    (sanction_type = 'ACCOUNT_PERMANENT_BAN' AND expires_at IS NULL) OR
    (sanction_type = 'WARNING' AND expires_at IS NULL) OR
    (sanction_type NOT IN ('ACCOUNT_PERMANENT_BAN', 'WARNING') AND (expires_at IS NULL OR expires_at > effective_from))
  ),
  CHECK (
    sanction_type <> 'ACCOUNT_PERMANENT_BAN' OR
    state = 'DRAFT' OR
    (approved_by_id IS NOT NULL AND approved_by_id <> issued_by_id)
  )
);

-- 5. Appeals (Khiếu nại chế tài kỷ luật)
CREATE TABLE moderation.appeal (
  id UUID PRIMARY KEY,
  sanction_id UUID NOT NULL REFERENCES moderation.sanction(id),
  appellant_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  reason TEXT NOT NULL CHECK (length(reason) BETWEEN 10 AND 2000),
  evidence_urls TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'UPHELD', 'REDUCED', 'REVOKED', 'REJECTED')),
  reviewed_by_id UUID REFERENCES identity.user_account(id),
  decision_reason TEXT CHECK (decision_reason IS NULL OR length(decision_reason) <= 2000),
  decision_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK (reviewed_by_id IS NULL OR reviewed_by_id <> appellant_user_id)
);

-- 6. Operator Assignments (Phân công trọng tài cho giải đấu)
CREATE TABLE operation.operator_assignment (
  id UUID PRIMARY KEY,
  tournament_instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
  operator_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  state TEXT NOT NULL DEFAULT 'OFFERED' CHECK (state IN (
    'OFFERED', 'CONFIRMED', 'LOCKED', 'CHECKED_IN', 'ACTIVE',
    'COMPLETED', 'DECLINED', 'CANCELLED', 'LATE_CANCELLED',
    'NO_SHOW', 'REPLACED', 'REMOVED'
  )),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  confirmed_at TIMESTAMPTZ,
  checked_in_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (tournament_instance_id, operator_user_id)
);

-- 7. Operator Reviews (Đánh giá trọng tài chỉ dành cho tuyển thủ tham gia giải đã COMPLETED)
CREATE TABLE operation.operator_review (
  id UUID PRIMARY KEY,
  operator_assignment_id UUID NOT NULL REFERENCES operation.operator_assignment(id),
  tournament_instance_id UUID NOT NULL REFERENCES tournament.tournament_instance(id),
  operator_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  reviewer_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 1000),
  moderation_state TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (moderation_state IN ('PUBLISHED', 'FLAGGED', 'HIDDEN', 'REMOVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (operator_assignment_id, reviewer_user_id),
  CHECK (reviewer_user_id <> operator_user_id)
);

-- 8. Operator Reliability Events (Ghi nhận sự kiện độ tin cậy của trọng tài)
CREATE TABLE operation.operator_reliability_event (
  id UUID PRIMARY KEY,
  operator_user_id UUID NOT NULL REFERENCES identity.user_account(id),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'ASSIGNMENT_COMPLETED', 'ON_TIME_CHECK_IN', 'LATE_CANCEL',
    'NO_SHOW', 'DISPUTE_UPHELD', 'SANCTION_RECORDED', 'REVIEW_RECEIVED'
  )),
  source_id UUID,
  score_impact_bp INTEGER NOT NULL DEFAULT 0,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- 9. Operator Reputation Snapshot (Dự phóng uy tín, có thể tính toán lại)
CREATE TABLE operation.operator_reputation_snapshot (
  operator_user_id UUID PRIMARY KEY REFERENCES identity.user_account(id),
  total_assignments INTEGER NOT NULL DEFAULT 0 CHECK (total_assignments >= 0),
  completed_assignments INTEGER NOT NULL DEFAULT 0 CHECK (completed_assignments >= 0),
  no_show_count INTEGER NOT NULL DEFAULT 0 CHECK (no_show_count >= 0),
  late_cancel_count INTEGER NOT NULL DEFAULT 0 CHECK (late_cancel_count >= 0),
  average_rating_bp INTEGER NOT NULL DEFAULT 0 CHECK (average_rating_bp BETWEEN 0 AND 500),
  reputation_score INTEGER NOT NULL DEFAULT 100 CHECK (reputation_score BETWEEN 0 AND 100),
  tier TEXT NOT NULL DEFAULT 'PROBATION' CHECK (tier IN ('PROBATION', 'QUALIFIED', 'TRUSTED')),
  policy_version TEXT NOT NULL DEFAULT 'v1',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Indexes for performance
CREATE INDEX idx_moderation_case_subject ON moderation.moderation_case(subject_user_id, state);
CREATE INDEX idx_moderation_report_target ON moderation.report(target_type, target_id);
CREATE INDEX idx_moderation_report_subject ON moderation.report(subject_user_id, status);
CREATE INDEX idx_moderation_sanction_subject ON moderation.sanction(subject_user_id, state);
CREATE INDEX idx_moderation_appeal_sanction ON moderation.appeal(sanction_id, status);
CREATE INDEX idx_operator_assignment_instance ON operation.operator_assignment(tournament_instance_id, state);
CREATE INDEX idx_operator_assignment_operator ON operation.operator_assignment(operator_user_id, state);
CREATE INDEX idx_operator_review_operator ON operation.operator_review(operator_user_id, rating);
CREATE INDEX idx_operator_reliability_event_user ON operation.operator_reliability_event(operator_user_id, created_at DESC);

-- Runtime Permissions
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tournament_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON
      moderation.moderation_case,
      moderation.report,
      moderation.violation,
      moderation.sanction,
      moderation.appeal
    TO tournament_runtime;

    GRANT SELECT, INSERT, UPDATE ON
      operation.operator_assignment,
      operation.operator_review,
      operation.operator_reliability_event,
      operation.operator_reputation_snapshot
    TO tournament_runtime;

    GRANT UPDATE (status) ON identity.user_account TO tournament_runtime;
  END IF;
END $$;
