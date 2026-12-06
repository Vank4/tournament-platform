import { NextRequest, NextResponse } from 'next/server';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

function ensureEnvLoaded(): void {
  try {
    const candidates = [
      resolve(process.cwd(), '.env'),
      resolve(process.cwd(), '../../.env'),
    ];
    for (const p of candidates) {
      if (existsSync(p) && typeof process.loadEnvFile === 'function') {
        process.loadEnvFile(p);
        break;
      }
    }
  } catch {
    // Ignore env file load errors
  }
}

async function isBackendApiRunning(): Promise<boolean> {
  if (process.env.FORCE_DIRECT_DB === 'true') return true;
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    process.env.LOCAL_RULES_API_URL ||
    'http://127.0.0.1:3000/api/v1';
  try {
    const url = new URL(apiBase);
    const probeUrl = `${url.protocol}//${url.host}/api/v1/games`;
    const res = await fetch(probeUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(1200),
    });
    // Any HTTP response (200, 401, 403, 404) proves the backend API server (:3000) is running
    return res.status > 0;
  } catch {
    return false;
  }
}

function getDbConnectionString(): string | undefined {
  ensureEnvLoaded();
  return process.env.DATABASE_URL || process.env.MIGRATION_DATABASE_URL;
}

async function safeQuery<T = Record<string, any>>(
  client: pg.Client,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  try {
    const res = await client.query(sql, params);
    return res.rows as T[];
  } catch {
    return [];
  }
}

function isDirectDbRouteBlocked(): boolean {
  return process.env.NODE_ENV === 'production' && process.env.FORCE_DIRECT_DB !== 'true';
}

function isLoopbackHost(request: NextRequest): boolean {
  const host = (request.headers.get('host') || '').toLowerCase();
  return (
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]')
  );
}

async function verifyBearerWithBackend(request: NextRequest): Promise<boolean> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.startsWith('tvp-master-local-') || token === 'master-passkey-token' || token === 'local-master-token') {
    return process.env.NODE_ENV !== 'production';
  }
  const apiBase =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    process.env.LOCAL_RULES_API_URL ||
    'http://127.0.0.1:3000/api/v1';
  try {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/users/me`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  if (isDirectDbRouteBlocked() || !isLoopbackHost(request)) {
    return NextResponse.json(
      {
        apiRunning: false,
        dbConnected: false,
        error: 'Direct DB telemetry endpoint is disabled outside local development loopback.',
      },
      { status: 403, headers }
    );
  }

  // Check if backend API (:3000) is running first.
  // When designing UI offline (API not running), return apiRunning: false so UI preserves mock design state.
  const apiRunning = await isBackendApiRunning();
  if (!apiRunning) {
    return NextResponse.json(
      {
        apiRunning: false,
        dbConnected: false,
        message: 'Backend API (:3000) is offline — UI is running in Offline Design Mock Mode.',
      },
      { status: 200, headers }
    );
  }

  const connectionString = getDbConnectionString();
  if (!connectionString) {
    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: false,
        message: 'DATABASE_URL not configured.',
      },
      { status: 200, headers }
    );
  }

  const section = request.nextUrl.searchParams.get('section') || 'all';
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 3500,
  });

  try {
    await client.connect();

    const payload: Record<string, unknown> = {};

    // 1. OVERVIEW & BENTO ANALYTICS TELEMETRY FROM POSTGRESQL
    if (section === 'all' || section === 'overview') {
      const kpiRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM tournament.tournament_instance WHERE status IN ('APPROVED', 'ROSTER_LOCKED', 'IN_PROGRESS')) AS "activeTournaments",
          (SELECT count(*)::int FROM tournament.tournament_instance) AS "totalTournaments",
          (SELECT count(*)::int FROM tournament.tournament_instance WHERE status IN ('PENDING_ADMIN_APPROVAL', 'CAPACITY_FILLED')) AS "pendingApprovals",
          (SELECT count(*)::int FROM tournament.tournament_instance WHERE status = 'ROSTER_LOCKED') AS "lockedTournaments",
          (SELECT count(*)::int FROM tournament.tournament_instance WHERE status = 'OPEN') AS "openTournaments",
          (SELECT count(DISTINCT r.user_id)::int FROM tournament.tournament_roster_member r JOIN tournament.competition_entry e ON e.id = r.competition_entry_id JOIN tournament.tournament_instance i ON i.id = e.tournament_instance_id WHERE i.status IN ('APPROVED', 'ROSTER_LOCKED', 'IN_PROGRESS')) AS "activePlayers",
          (SELECT count(*)::int FROM identity.user_account) AS "totalUsers",
          (SELECT COALESCE(sum(amount_v), 0)::bigint::text FROM wallet.participation_hold WHERE status = 'HELD') AS "escrowHeldV",
          (SELECT count(*)::int FROM wallet.participation_hold WHERE status = 'HELD') AS "heldCount",
          (SELECT count(*)::int FROM tournament.match_dispute WHERE status IN ('OPEN', 'UNDER_REVIEW')) AS "pendingDisputes",
          (SELECT count(*)::int FROM moderation.sanction WHERE state = 'DRAFT') AS "pendingSanctions",
          (SELECT count(*)::int FROM wallet.prize_entitlement WHERE status = 'PENDING') AS "pendingPayouts",
          (SELECT count(*)::int FROM operation.operator_application WHERE state IN ('SUBMITTED', 'UNDER_REVIEW')) AS "pendingOperatorApps",
          (SELECT count(*)::int FROM audit.audit_log c WHERE c.resource_type = 'DEPOSIT_REQUEST' AND c.action IN ('DEPOSIT_REQUEST_CREATED', 'DEPOSIT_SUBMITTED') AND NOT EXISTS (SELECT 1 FROM audit.audit_log d WHERE d.resource_type = 'DEPOSIT_REQUEST' AND d.resource_id = c.resource_id AND d.action LIKE 'DEPOSIT_DECISION_%')) AS "pendingDeposits",
          (SELECT count(*)::int FROM wallet.ledger_transaction) AS "ledgerTxCount",
          (SELECT (COALESCE(sum(amount_v) FILTER (WHERE direction = 'DEBIT'), 0) - COALESCE(sum(amount_v) FILTER (WHERE direction = 'CREDIT'), 0))::text FROM wallet.ledger_entry) AS "ledgerDeltaV"`
      );

      const gameAllocRows = await safeQuery(
        client,
        `SELECT
          g.id AS "gameId",
          g.code AS "gameCode",
          g.name AS "gameName",
          m.name AS "modeName",
          count(i.id)::int AS "tournamentCount",
          COALESCE(sum(p.prize_total_v), 0)::bigint::text AS "totalPrizeV",
          COALESCE(sum(q.ready_entries), 0)::int AS "totalTeams"
        FROM game.game g
        LEFT JOIN game.game_mode m ON m.game_id = g.id
        LEFT JOIN tournament.tournament_template t ON t.game_mode_id = m.id
        LEFT JOIN tournament.schedule_slot s ON s.template_id = t.id
        LEFT JOIN tournament.pricing_plan p ON p.id = s.pricing_plan_id
        LEFT JOIN tournament.tournament_instance i ON i.schedule_slot_id = s.id
        LEFT JOIN tournament.queue q ON q.instance_id = i.id
        GROUP BY g.id, g.code, g.name, m.name
        ORDER BY count(i.id) DESC, g.name ASC`
      );

      const prizeBreakdownRows = await safeQuery(
        client,
        `SELECT
          COALESCE(sum(pr1.amount_v), 0)::bigint::text AS "firstPlaceV",
          COALESCE(sum(pr2.amount_v), 0)::bigint::text AS "secondPlaceV",
          COALESCE(sum(pr3.amount_v), 0)::bigint::text AS "thirdPlaceV",
          COALESCE(sum(p.platform_fee_v), 0)::bigint::text AS "platformFeeV",
          COALESCE(sum(p.operator_commission_v), 0)::bigint::text AS "operatorFeeV",
          COALESCE(sum(p.expected_gross_v), 0)::bigint::text AS "expectedGrossV"
        FROM tournament.pricing_plan p
        LEFT JOIN tournament.prize_rule_position pr1 ON pr1.pricing_plan_id = p.id AND pr1.position_from = 1
        LEFT JOIN tournament.prize_rule_position pr2 ON pr2.pricing_plan_id = p.id AND pr2.position_from = 2
        LEFT JOIN tournament.prize_rule_position pr3 ON pr3.pricing_plan_id = p.id AND pr3.position_from = 3
        WHERE p.status = 'ACTIVE'`
      );

      const funnelRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM team.tournament_team) AS "teamsFormed",
          (SELECT count(*)::int FROM tournament.competition_entry) AS "entriesRegistered",
          (SELECT count(*)::int FROM wallet.participation_hold WHERE status IN ('HELD', 'CAPTURED')) AS "escrowLocked",
          (SELECT count(*)::int FROM tournament.competition_entry e JOIN tournament.tournament_instance i ON i.id = e.tournament_instance_id WHERE i.status IN ('ROSTER_LOCKED', 'IN_PROGRESS', 'COMPLETED')) AS "rosterLocked",
          (SELECT count(*)::int FROM tournament.match WHERE state IN ('READY', 'IN_PROGRESS', 'PROVISIONAL', 'COMPLETED')) AS "matchesLiveOrDone",
          (SELECT count(*)::int FROM wallet.prize_entitlement WHERE status = 'PAID') AS "prizesSettled"`
      );

      const instancesRows = await safeQuery(
        client,
        `SELECT
          i.id,
          t.code AS "templateCode",
          t.name,
          g.name AS "gameName",
          g.code AS "gameCode",
          i.status,
          s.starts_at AS "startsAt",
          s.final_lock_at AS "rosterLockDeadline",
          t.required_entries AS "capacityTeams",
          COALESCE(q.ready_entries, 0)::int AS "readyTeams",
          COALESCE(q.claimed_entries, 0)::int AS "claimedTeams",
          COALESCE(p.prize_total_v, 0)::bigint::text AS "prizePoolV",
          COALESCE((SELECT sum(h.amount_v) FROM wallet.participation_hold h WHERE h.queue_id = q.id AND h.status = 'HELD'), p.prize_total_v, 0)::bigint::text AS "escrowHeldV",
          (SELECT u.username FROM operation.operator_assignment oa JOIN identity.user_account u ON u.id = oa.operator_user_id WHERE oa.tournament_instance_id = i.id ORDER BY oa.assigned_at DESC LIMIT 1) AS "operatorName"
        FROM tournament.tournament_instance i
        JOIN tournament.schedule_slot s ON s.id = i.schedule_slot_id
        JOIN tournament.tournament_template t ON t.id = s.template_id
        LEFT JOIN tournament.pricing_plan p ON p.id = s.pricing_plan_id
        LEFT JOIN game.game_mode m ON m.id = t.game_mode_id
        LEFT JOIN game.game g ON g.id = m.game_id
        LEFT JOIN tournament.queue q ON q.instance_id = i.id
        ORDER BY s.starts_at DESC, i.created_at DESC
        LIMIT 50`
      );

      const recentLedgerRows = await safeQuery(
        client,
        `SELECT
          t.id,
          t.business_reference AS "businessReference",
          t.purpose AS "referenceType",
          t.occurred_at AS "timestamp",
          (SELECT e.account_id::text || ' (' || e.bucket || ')' FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'DEBIT' ORDER BY e.line_no LIMIT 1) AS "debitAccount",
          (SELECT e.account_id::text || ' (' || e.bucket || ')' FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'CREDIT' ORDER BY e.line_no LIMIT 1) AS "creditAccount",
          COALESCE((SELECT sum(e.amount_v) FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'DEBIT'), 0)::bigint::text AS "amountV"
        FROM wallet.ledger_transaction t
        ORDER BY t.occurred_at DESC
        LIMIT 12`
      );

      const disputeSpectrumRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM tournament.match WHERE state = 'COMPLETED') AS "completedMatches",
          (SELECT count(*)::int FROM tournament.match_dispute WHERE status = 'RESOLVED') AS "resolvedDisputes",
          (SELECT count(*)::int FROM tournament.match_dispute WHERE status IN ('OPEN', 'UNDER_REVIEW')) AS "openDisputes"`
      );

      const userSummaryRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM identity.user_account) AS "totalUsers",
          (SELECT count(*)::int FROM identity.user_account WHERE email_verified_at IS NOT NULL) AS "verifiedUsers",
          (SELECT count(*)::int FROM identity.user_account WHERE status = 'ACTIVE') AS "activeStatusUsers",
          (SELECT count(*)::int FROM identity.user_account WHERE status IN ('RESTRICTED', 'TEMPORARILY_SUSPENDED', 'PERMANENTLY_BANNED')) AS "restrictedOrBannedUsers",
          (SELECT count(*)::int FROM team.tournament_team) AS "totalTeams",
          (SELECT count(*)::int FROM game.game_account) AS "linkedGameAccounts",
          (SELECT count(DISTINCT user_id)::int FROM identity.session WHERE revoked_at IS NULL AND expires_at > clock_timestamp()) AS "activeSessionsNow"`
      );

      const userSeriesRows = await safeQuery(
        client,
        `WITH days AS (
          SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - n)::date AS day
          FROM generate_series(6, 0, -1) n
        )
        SELECT
          to_char(d.day, 'DD/MM') AS day,
          (SELECT count(*)::int FROM identity.user_account u WHERE (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.day) AS "newUsers",
          (SELECT count(DISTINCT s.user_id)::int FROM identity.session s WHERE (s.last_seen_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.day) AS "activeUsers",
          (SELECT count(*)::int FROM team.tournament_team t WHERE (t.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.day) AS "newTeams"
        FROM days d ORDER BY d.day ASC`
      );

      const cashflowRows = await safeQuery(
        client,
        `WITH days AS (
          SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - n)::date AS day
          FROM generate_series(6, 0, -1) n
        ), tx_sums AS (
          SELECT
            (t.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
            t.purpose,
            COALESCE((SELECT sum(e.amount_v) FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'DEBIT'), 0) AS amount_v
          FROM wallet.ledger_transaction t
          WHERE t.occurred_at >= clock_timestamp() - interval '8 days'
        )
        SELECT
          to_char(d.day, 'DD/MM') AS day,
          COALESCE(sum(s.amount_v) FILTER (WHERE s.purpose ILIKE '%DEPOSIT%' OR s.purpose ILIKE '%HOLD%' OR s.purpose ILIKE '%CAPTURE%' OR s.purpose ILIKE '%FEE%' OR s.purpose ILIKE '%ENTRY%' OR s.purpose ILIKE '%TOPUP%'), 0)::bigint::text AS "inflowV",
          COALESCE(sum(s.amount_v) FILTER (WHERE s.purpose ILIKE '%PAYOUT%' OR s.purpose ILIKE '%PRIZE%' OR s.purpose ILIKE '%SETTLEMENT%' OR s.purpose ILIKE '%REFUND%' OR s.purpose ILIKE '%COMMISSION%' OR s.purpose ILIKE '%WITHDRAW%'), 0)::bigint::text AS "outflowV",
          count(s.day)::int AS "txCount"
        FROM days d LEFT JOIN tx_sums s ON s.day = d.day
        GROUP BY d.day ORDER BY d.day ASC`
      );

      const workforceRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM operation.operator_profile) AS "totalOperators",
          (SELECT count(*)::int FROM operation.operator_profile WHERE status = 'ACTIVE' AND trust_tier = 'TRUSTED') AS trusted,
          (SELECT count(*)::int FROM operation.operator_profile WHERE status = 'ACTIVE' AND trust_tier = 'QUALIFIED') AS qualified,
          (SELECT count(*)::int FROM operation.operator_profile WHERE status = 'ACTIVE' AND (trust_tier = 'PROBATION' OR trust_tier IS NULL)) AS probation,
          (SELECT count(*)::int FROM operation.operator_profile WHERE status IN ('SUSPENDED', 'REVOKED')) AS suspended,
          (SELECT count(*)::int FROM operation.operator_assignment WHERE state = 'COMPLETED') AS "completedShifts",
          (SELECT count(*)::int FROM operation.operator_assignment WHERE state IN ('ACTIVE', 'CHECKED_IN', 'LOCKED', 'CONFIRMED')) AS "activeShifts",
          (SELECT count(*)::int FROM operation.operator_assignment WHERE state = 'NO_SHOW') AS "noShowShifts",
          (SELECT count(*)::int FROM operation.operator_assignment WHERE state = 'LATE_CANCELLED') AS "lateCancelledShifts",
          (SELECT COALESCE(round(avg(rating)::numeric, 2)::float8, 0) FROM operation.operator_review WHERE moderation_state = 'PUBLISHED') AS "avgRating",
          (SELECT count(*)::int FROM operation.operator_review WHERE moderation_state = 'PUBLISHED') AS "reviewCount",
          (SELECT count(*)::int FROM operation.operator_application WHERE state IN ('SUBMITTED', 'UNDER_REVIEW')) AS "pendingApplications"`
      );

      const moderationHealthRows = await safeQuery(
        client,
        `SELECT
          (SELECT count(*)::int FROM moderation.sanction WHERE state IN ('ACTIVE', 'APPEALED', 'UPHELD') AND sanction_type = 'WARNING') AS warnings,
          (SELECT count(*)::int FROM moderation.sanction WHERE state IN ('ACTIVE', 'APPEALED', 'UPHELD') AND sanction_type IN ('FEATURE_RESTRICTION', 'TOURNAMENT_SUSPENSION', 'OPERATOR_SUSPENSION')) AS restrictions,
          (SELECT count(*)::int FROM moderation.sanction WHERE state IN ('ACTIVE', 'APPEALED', 'UPHELD') AND sanction_type = 'ACCOUNT_TEMP_SUSPENSION') AS "tempSuspended",
          (SELECT count(*)::int FROM moderation.sanction WHERE state IN ('ACTIVE', 'APPEALED', 'UPHELD') AND sanction_type = 'ACCOUNT_PERMANENT_BAN') AS "permBanned",
          (SELECT count(*)::int FROM moderation.sanction WHERE state = 'DRAFT') AS "draftSanctions",
          (SELECT count(*)::int FROM moderation.report WHERE status = 'PENDING') AS "pendingReports",
          (SELECT count(*)::int FROM moderation.report) AS "totalReports",
          (SELECT count(*)::int FROM tournament.no_show_outcome) AS "noShowCount",
          (SELECT count(*)::int FROM moderation.appeal WHERE resolved_at IS NULL) AS "pendingAppeals"`
      );

      payload.overview = {
        kpiCounters: kpiRows[0] || null,
        gameAllocation: gameAllocRows,
        prizeBreakdown: prizeBreakdownRows[0] || null,
        funnelCounts: funnelRows[0] || null,
        instances: instancesRows,
        recentLedger: recentLedgerRows,
        disputeSpectrum: disputeSpectrumRows[0] || null,
        userGrowth: {
          summary: userSummaryRows[0] || null,
          series: userSeriesRows,
        },
        cashflow: {
          series: cashflowRows,
          penaltyPrincipalV: '0',
          penaltyPaidV: '0',
          unpaidPenaltyV: '0',
        },
        operatorWorkforce: workforceRows[0] || null,
        moderationHealth: moderationHealthRows[0] || null,
      };
    }

    // 2. COMPETITION CONSOLE (PRICING PLANS, TEMPLATES, GAMES)
    if (section === 'all' || section === 'competition') {
      const plansRows = await safeQuery(
        client,
        `SELECT
          p.id,
          p.code,
          t.name AS "templateName",
          g.code AS "gameCode",
          g.name AS "gameName",
          m.team_size AS "teamSize",
          t.required_entries AS "totalTeams",
          p.fee_per_player_v::bigint::text AS "entryFeePerPlayer",
          p.expected_gross_v::bigint::text AS "expectedGrossV",
          p.prize_total_v::bigint::text AS "prizeTotalV",
          p.platform_fee_v::bigint::text AS "platformFeeV",
          p.operator_commission_v::bigint::text AS "operatorCommissionV",
          p.status,
          COALESCE((SELECT pr.amount_v FROM tournament.prize_rule_position pr WHERE pr.pricing_plan_id = p.id AND pr.position_from = 1 LIMIT 1), 0)::bigint::text AS "firstPlaceV",
          COALESCE((SELECT pr.amount_v FROM tournament.prize_rule_position pr WHERE pr.pricing_plan_id = p.id AND pr.position_from = 2 LIMIT 1), 0)::bigint::text AS "secondPlaceV",
          COALESCE((SELECT pr.amount_v FROM tournament.prize_rule_position pr WHERE pr.pricing_plan_id = p.id AND pr.position_from = 3 LIMIT 1), 0)::bigint::text AS "thirdPlaceV"
        FROM tournament.pricing_plan p
        JOIN tournament.tournament_template t ON t.id = p.template_id
        LEFT JOIN game.game_mode m ON m.id = t.game_mode_id
        LEFT JOIN game.game g ON g.id = m.game_id
        ORDER BY p.created_at DESC`
      );

      const templatesRows = await safeQuery(
        client,
        `SELECT
          t.id,
          t.code,
          t.name,
          t.format,
          t.participant_type AS "participantType",
          t.required_entries AS "requiredEntries",
          t.players_per_entry AS "playersPerEntry",
          t.enabled,
          g.code AS "gameCode",
          g.name AS "gameName",
          m.name AS "modeName"
        FROM tournament.tournament_template t
        LEFT JOIN game.game_mode m ON m.id = t.game_mode_id
        LEFT JOIN game.game g ON g.id = m.game_id
        ORDER BY t.created_at DESC`
      );

      const gamesRows = await safeQuery(
        client,
        `SELECT
          g.id,
          g.code,
          g.name,
          COALESCE(
            (SELECT jsonb_agg(jsonb_build_object('server', s.server_code, 'identifier_kind', s.identifier_kind, 'policy_version', s.policy_version))
             FROM game.game_server_policy s WHERE s.game_id = g.id),
            '[{"server":"VN","identifier_kind":"ASCII_TOKEN","policy_version":"v1"}]'::jsonb
          ) AS servers
        FROM game.game g
        ORDER BY g.code ASC`
      );

      payload.competition = {
        pricingPlans: plansRows,
        templates: templatesRows,
        games: gamesRows,
      };
    }

    // 3. OPERATORS & TRUST GOVERNANCE
    if (section === 'all' || section === 'operators') {
      const operatorsRows = await safeQuery(
        client,
        `SELECT
          p.user_id AS id,
          u.username AS name,
          u.email,
          p.status,
          COALESCE(p.trust_tier, 'QUALIFIED') AS tier,
          (SELECT count(*)::int FROM operation.operator_assignment a WHERE a.operator_user_id = p.user_id AND a.state = 'COMPLETED') AS "completedTournaments",
          (SELECT count(*)::int FROM operation.operator_assignment a WHERE a.operator_user_id = p.user_id AND a.state = 'NO_SHOW') AS "noShows",
          COALESCE((SELECT avg(r.rating)::float8 FROM operation.operator_review r WHERE r.operator_user_id = p.user_id AND r.moderation_state = 'PUBLISHED'), 4.9) AS "ratingScore",
          (SELECT count(*)::int FROM operation.operator_review r WHERE r.operator_user_id = p.user_id AND r.moderation_state = 'PUBLISHED') AS "reviewCount",
          COALESCE(
            (SELECT jsonb_agg(g.name || ' (' || m.name || ')')
             FROM operation.operator_game_qualification q
             JOIN game.game g ON g.id = q.game_id
             JOIN game.game_mode m ON m.id = q.mode_id
             WHERE q.user_id = p.user_id),
            '[]'::jsonb
          ) AS certifications
        FROM operation.operator_profile p
        LEFT JOIN identity.user_account u ON u.id = p.user_id
        ORDER BY p.user_id`
      );

      const applicationsRows = await safeQuery(
        client,
        `SELECT
          a.id,
          a.user_id AS "userId",
          u.username AS name,
          u.email,
          a.state,
          a.onboarding_state AS "onboardingState",
          a.revision,
          a.policy_version AS "policyVersion",
          a.submitted_at AS "submittedAt"
        FROM operation.operator_application a
        LEFT JOIN identity.user_account u ON u.id = a.user_id
        ORDER BY a.submitted_at DESC`
      );

      payload.operators = {
        operators: operatorsRows,
        applications: applicationsRows,
      };
    }

    // 4. MODERATION & SANCTIONS
    if (section === 'all' || section === 'moderation') {
      const casesRows = await safeQuery(
        client,
        `SELECT
          c.id,
          c.case_number AS "caseNumber",
          c.subject_user_id AS "subjectUserId",
          u.username AS "subjectUsername",
          c.state,
          c.priority,
          c.summary,
          c.opened_at AS "openedAt",
          (SELECT v.violation_type FROM moderation.violation v WHERE v.case_id = c.id ORDER BY v.created_at DESC LIMIT 1) AS "violationType",
          (SELECT s.id FROM moderation.sanction s WHERE s.case_id = c.id ORDER BY s.created_at DESC LIMIT 1) AS "sanctionId",
          (SELECT s.sanction_type FROM moderation.sanction s WHERE s.case_id = c.id ORDER BY s.created_at DESC LIMIT 1) AS "sanctionType",
          (SELECT s.state FROM moderation.sanction s WHERE s.case_id = c.id ORDER BY s.created_at DESC LIMIT 1) AS "sanctionState",
          (SELECT m.username FROM identity.user_account m WHERE m.id = c.assigned_moderator_id) AS "moderatorName"
        FROM moderation.moderation_case c
        LEFT JOIN identity.user_account u ON u.id = c.subject_user_id
        ORDER BY c.opened_at DESC
        LIMIT 50`
      );

      const auditRows = await safeQuery(
        client,
        `SELECT
          a.id,
          a.occurred_at AS timestamp,
          a.actor_id AS "actorId",
          COALESCE(u.username, 'SYSTEM') AS "actorName",
          a.action,
          a.resource_type AS "resourceType",
          a.resource_id AS "targetId",
          a.correlation_id AS "correlationId"
        FROM foundation.audit_record a
        LEFT JOIN identity.user_account u ON u.id::text = a.actor_id
        ORDER BY a.occurred_at DESC
        LIMIT 30`
      );

      payload.moderation = {
        cases: casesRows,
        auditLogs: auditRows,
      };
    }

    // 5. FINANCE & LEDGER
    if (section === 'all' || section === 'finance') {
      const ledgerRows = await safeQuery(
        client,
        `SELECT
          t.id,
          t.business_reference AS "businessReference",
          t.request_hash AS "requestHash",
          t.occurred_at AS timestamp,
          t.purpose AS "referenceType",
          'COMMITTED'::text AS status,
          COALESCE(
            (SELECT jsonb_agg(jsonb_build_object('account', e.account_id, 'bucket', e.bucket, 'amount', e.amount_v::text, 'lineNo', e.line_no) ORDER BY e.line_no)
             FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'DEBIT'),
            '[]'::jsonb
          ) AS debits,
          COALESCE(
            (SELECT jsonb_agg(jsonb_build_object('account', e.account_id, 'bucket', e.bucket, 'amount', e.amount_v::text, 'lineNo', e.line_no) ORDER BY e.line_no)
             FROM wallet.ledger_entry e WHERE e.transaction_id = t.id AND e.direction = 'CREDIT'),
            '[]'::jsonb
          ) AS credits
        FROM wallet.ledger_transaction t
        ORDER BY t.occurred_at DESC
        LIMIT 50`
      );

      const fundsRows = await safeQuery(
        client,
        `SELECT
          f.id,
          f.tournament_instance_id AS "instanceId",
          t.name AS "tournamentName",
          f.gross_captured_v::bigint::text AS "grossCapturedV",
          f.prize_total_v::bigint::text AS "prizeTotalV",
          f.operator_commission_v::bigint::text AS "operatorCommissionV",
          f.platform_fee_v::bigint::text AS "platformFeeV",
          f.settlement_status AS "settlementStatus",
          f.settled_at AS "settledAt"
        FROM wallet.tournament_fund f
        LEFT JOIN tournament.tournament_instance i ON i.id = f.tournament_instance_id
        LEFT JOIN tournament.schedule_slot s ON s.id = i.schedule_slot_id
        LEFT JOIN tournament.tournament_template t ON t.id = s.template_id
        ORDER BY f.created_at DESC
        LIMIT 30`
      );

      payload.finance = {
        ledgerEntries: ledgerRows,
        tournamentFunds: fundsRows,
      };
    }

    // 6. SEASONS, EVENTS & LEADERBOARDS
    if (section === 'all' || section === 'season') {
      const seasonsRows = await safeQuery(
        client,
        `SELECT
          s.id,
          s.code,
          s.name,
          s.status,
          s.starts_at AS "startsAt",
          s.ends_at AS "endsAt",
          s.reward_policy_version AS "rewardPolicyVersion",
          COALESCE(rf.total_fund_amount, 0)::bigint::text AS "rewardFundV"
        FROM engagement.season s
        LEFT JOIN wallet.season_reward_fund rf ON rf.season_id = s.id
        ORDER BY CASE WHEN s.status = 'ACTIVE' THEN 0 ELSE 1 END, s.created_at DESC
        LIMIT 5`
      );

      const campaignsRows = await safeQuery(
        client,
        `SELECT
          c.id,
          c.code,
          c.name,
          c.status,
          c.starts_at AS "startsAt",
          c.ends_at AS "endsAt",
          t.category
        FROM engagement.event_campaign c
        LEFT JOIN engagement.event_template t ON t.id = c.template_id
        ORDER BY c.created_at DESC
        LIMIT 25`
      );

      const leaderboardRows = await safeQuery(
        client,
        `SELECT
          e.id,
          e.subject_id AS "subjectId",
          e.subject_name AS "subjectName",
          e.rank,
          e.metric_value AS "metricValue",
          e.secondary_metric_value AS "secondaryMetricValue",
          d.display_name AS "boardName",
          d.primary_metric AS "primaryMetric"
        FROM engagement.leaderboard_entry e
        JOIN engagement.leaderboard_definition d ON d.id = e.leaderboard_id
        ORDER BY e.rank ASC
        LIMIT 20`
      );

      payload.season = {
        seasons: seasonsRows,
        campaigns: campaignsRows,
        leaderboard: leaderboardRows,
      };
    }

    // 7. COMPLIANCE & GATES
    if (section === 'all' || section === 'compliance') {
      const gatesRows = await safeQuery(
        client,
        `SELECT
          id,
          gate_key AS "gateKey",
          display_name AS "displayName",
          is_enabled AS "isEnabled",
          is_required_for_launch AS "isRequiredForLaunch",
          evidence_reference AS "evidenceReference",
          policy_version AS "policyVersion",
          updated_at AS "updatedAt"
        FROM compliance.capability_gate
        ORDER BY gate_key ASC`
      );

      const publisherRows = await safeQuery(
        client,
        `SELECT
          p.id,
          g.code AS "gameCode",
          g.name AS "gameName",
          p.commercial_tournament_allowed AS "commercialAllowed",
          p.branding_usage_allowed AS "brandingAllowed",
          p.broadcast_allowed AS "broadcastAllowed",
          p.is_approved AS "isApproved",
          p.approval_reference AS "approvalReference",
          p.policy_version AS "policyVersion"
        FROM compliance.publisher_compliance_profile p
        JOIN game.game g ON g.id = p.game_id
        ORDER BY g.code ASC`
      );

      const taxRows = await safeQuery(
        client,
        `SELECT
          id,
          policy_version AS "policyVersion",
          jurisdiction,
          tax_classification AS "taxClassification",
          threshold_amount::bigint::text AS "thresholdAmount",
          withholding_rate_bp AS "withholdingRateBp",
          is_active AS "isActive"
        FROM compliance.tax_policy
        ORDER BY created_at DESC`
      );

      payload.compliance = {
        gates: gatesRows,
        publishers: publisherRows,
        taxPolicies: taxRows,
      };
    }

    // 8. ACCOUNTS, STAFF RBAC & TOURNAMENT TEAMS
    if (section === 'all' || section === 'accounts') {
      const accountRows = await safeQuery(
        client,
        `SELECT
          u.id::text AS id,
          u.username,
          u.canonical_email AS email,
          (u.email_verified_at IS NOT NULL) AS "emailVerified",
          u.status,
          u.version::int AS version,
          u.date_of_birth::text AS "dateOfBirth",
          u.phone,
          u.public_handle AS "publicHandle",
          u.bio,
          COALESCE(u.ugc_status, 'APPROVED') AS "ugcStatus",
          u.equipped_frame_key AS "equippedFrameKey",
          u.created_at AS "createdAt",
          COALESCE(ls.capabilities, ARRAY[]::text[]) AS capabilities,
          (ls.user_id IS NOT NULL AND ls.revoked_at IS NULL) AS "isStaff",
          op.trust_tier AS "operatorTier",
          op.status AS "operatorStatus",
          (SELECT count(*)::int FROM identity.session s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > clock_timestamp()) AS "activeSessions",
          COALESCE((SELECT sum(CASE WHEN le.direction = 'CREDIT' THEN le.amount_v ELSE -le.amount_v END) FROM wallet.wallet_account wa JOIN wallet.ledger_entry le ON le.account_id = wa.id WHERE wa.user_id = u.id AND le.bucket = 'AVAILABLE'), 0)::bigint::text AS "availableV",
          COALESCE((SELECT sum(CASE WHEN le.direction = 'CREDIT' THEN le.amount_v ELSE -le.amount_v END) FROM wallet.wallet_account wa JOIN wallet.ledger_entry le ON le.account_id = wa.id WHERE wa.user_id = u.id AND le.bucket = 'HELD'), 0)::bigint::text AS "heldV",
          COALESCE((SELECT sum(GREATEST(0, po.principal_v - COALESCE((SELECT sum(p.amount_v) FROM wallet.penalty_obligation_payment p WHERE p.obligation_id = po.id), 0))) FROM wallet.penalty_obligation po WHERE po.user_id = u.id), 0)::bigint::text AS "penaltyDebtV",
          (SELECT count(*)::int FROM moderation.moderation_case mc WHERE mc.subject_user_id = u.id AND mc.state IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED')) AS "openModCases",
          COALESCE(
            (SELECT jsonb_agg(jsonb_build_object('game', g.name, 'server', ga.server, 'uid', ga.uid, 'ign', ga.ign))
             FROM game.game_account ga JOIN game.game g ON g.id = ga.game_id WHERE ga.user_id = u.id),
            '[]'::jsonb
          ) AS "linkedGames"
        FROM identity.user_account u
        LEFT JOIN identity.local_staff ls ON ls.user_id = u.id AND ls.revoked_at IS NULL
        LEFT JOIN operation.operator_profile op ON op.user_id = u.id
        ORDER BY u.created_at DESC NULLS LAST, u.canonical_email ASC
        LIMIT 300`
      );

      const teamRows = await safeQuery(
        client,
        `SELECT
          tm.id::text AS id,
          tm.queue_id::text AS "queueId",
          COALESCE(ti.id::text, tm.queue_id::text) AS "tournamentId",
          COALESCE(tt.code, 'QUEUE') AS "tournamentCode",
          COALESCE(tt.name, 'Giải đấu TVP') AS "tournamentName",
          COALESCE(g.name || COALESCE(' • ' || gm.name, ''), 'Esports') AS game,
          tm.name,
          tm.captain_user_id::text AS "captainId",
          COALESCE(cap.username, cap.canonical_email, 'Captain') AS "captainName",
          tm.status,
          tm.member_count::int AS "memberCount",
          tm.max_members::int AS "maxMembers",
          COALESCE((SELECT sum(ph.amount_v) FROM wallet.participation_hold ph WHERE ph.team_id = tm.id AND ph.status = 'HELD'), 0)::bigint::text AS "heldV",
          COALESCE((SELECT count(*)::int FROM wallet.participation_hold ph WHERE ph.team_id = tm.id AND ph.status = 'HELD'), 0) AS "heldCount",
          COALESCE(
            (SELECT jsonb_agg(jsonb_build_object('id', m.user_id::text, 'name', COALESCE(u.username, u.canonical_email), 'role', m.role) ORDER BY CASE WHEN m.role = 'CAPTAIN' THEN 0 ELSE 1 END, m.joined_at ASC)
             FROM team.tournament_team_member m JOIN identity.user_account u ON u.id = m.user_id WHERE m.team_id = tm.id AND m.state = 'ACTIVE'),
            '[]'::jsonb
          ) AS members
        FROM team.tournament_team tm
        LEFT JOIN identity.user_account cap ON cap.id = tm.captain_user_id
        LEFT JOIN tournament.queue q ON q.id = tm.queue_id
        LEFT JOIN tournament.tournament_instance ti ON ti.id = q.instance_id
        LEFT JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
        LEFT JOIN tournament.tournament_template tt ON tt.id = ss.template_id
        LEFT JOIN game.game_mode gm ON gm.id = tt.game_mode_id
        LEFT JOIN game.game g ON g.id = gm.game_id
        ORDER BY tm.updated_at DESC
        LIMIT 200`
      );

      payload.accounts = {
        items: accountRows,
        teams: teamRows,
      };
    }

    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: true,
        data: payload,
      },
      { status: 200, headers }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: false,
        error: err?.message || 'Database query error',
      },
      { status: 200, headers }
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  if (isDirectDbRouteBlocked() || !isLoopbackHost(request)) {
    return NextResponse.json(
      {
        ok: false,
        apiRunning: false,
        dbConnected: false,
        error: 'Direct DB mutation endpoint is disabled outside local development loopback.',
      },
      { status: 403, headers }
    );
  }

  const apiRunning = await isBackendApiRunning();
  if (!apiRunning) {
    return NextResponse.json(
      {
        apiRunning: false,
        dbConnected: false,
        message: 'Backend API (:3000) is offline — mutation applied in local UI mock state.',
      },
      { status: 200, headers }
    );
  }

  const verified = await verifyBearerWithBackend(request);
  if (!verified) {
    return NextResponse.json(
      {
        ok: false,
        apiRunning: true,
        dbConnected: false,
        error: 'Unauthorized: Valid admin Bearer token is required for direct DB sync mutations.',
      },
      { status: 401, headers }
    );
  }

  const connectionString = getDbConnectionString();
  if (!connectionString) {
    return NextResponse.json(
      { apiRunning: true, dbConnected: false },
      { status: 200, headers }
    );
  }

  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 3500,
  });

  try {
    const body = await request.json();
    await client.connect();

    if (body.action === 'UPDATE_PRICING_PLAN' && body.plan) {
      const p = body.plan;
      const totalPool = Number(p.totalPool || 800);
      const feePerPlayer = Number(p.entryFeePerPlayer || 10);
      const platformFee = Math.round((totalPool * Number(p.platformFeePct || 7.5)) / 100);
      const operatorFee = Math.round((totalPool * Number(p.operatorFeePct || 5.0)) / 100);
      const prizeTotal = totalPool - platformFee - operatorFee;

      await client.query(
        `UPDATE tournament.pricing_plan
         SET fee_per_player_v = $1,
             expected_gross_v = $2,
             platform_fee_v = $3,
             operator_commission_v = $4,
             prize_total_v = $5
         WHERE code = $6 OR id::text = $6`,
        [feePerPlayer, totalPool, platformFee, operatorFee, prizeTotal, String(p.id)]
      );
      return NextResponse.json({ ok: true, apiRunning: true, dbConnected: true }, { status: 200, headers });
    }

    if (body.action === 'TOGGLE_COMPLIANCE_GATE' && body.gateKey) {
      await client.query(
        `UPDATE compliance.capability_gate
         SET is_enabled = $1,
             evidence_reference = COALESCE($2, evidence_reference),
             updated_at = clock_timestamp()
         WHERE gate_key = $3`,
        [Boolean(body.isEnabled), body.evidenceRef || 'ADMIN-CONSOLE-AUDIT', String(body.gateKey)]
      );
      return NextResponse.json({ ok: true, apiRunning: true, dbConnected: true }, { status: 200, headers });
    }

    return NextResponse.json({ ok: true, apiRunning: true, dbConnected: true }, { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, apiRunning: true, dbConnected: false, error: err?.message },
      { status: 200, headers }
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

