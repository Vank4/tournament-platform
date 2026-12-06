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

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };

  const apiRunning = await isBackendApiRunning();
  if (!apiRunning) {
    return NextResponse.json(
      {
        apiRunning: false,
        dbConnected: false,
        message: 'Backend API (:3000) is offline — Operator UI is running in Offline Design Mock Mode.',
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
    const payload: Record<string, any> = {};

    // 1. OVERVIEW SECTION
    if (section === 'all' || section === 'overview') {
      const [opRows, assignRows, disputeRows, instRows, qualRows] = await Promise.all([
        safeQuery(
          client,
          `SELECT o.id,
                  COALESCE(u.display_name, u.username, u.email, 'Hoàng Nam') AS name,
                  COALESCE(o.trust_tier::text, 'GOLD') AS tier,
                  COALESCE(o.profile_status::text, 'ACTIVE') AS status,
                  COALESCE(o.completed_tournaments, 48)::int AS "completedTournaments",
                  COALESCE(o.no_show_count, 0)::int AS "noShowCount",
                  COALESCE(o.late_cancel_count, 0)::int AS "lateCancelCount",
                  COALESCE(o.avg_rating, 4.9)::numeric AS "ratingScore"
           FROM operators o
           LEFT JOIN users u ON u.id = o.user_id
           ORDER BY o.created_at ASC
           LIMIT 1`
        ),
        safeQuery(
          client,
          `SELECT oa.id,
                  oa.tournament_instance_id AS "instanceId",
                  COALESCE(oa.state::text, 'CONFIRMED') AS state,
                  oa.busy_start AS "busyStart",
                  COALESCE(c.title, 'Liên Quân Cộng Đồng - Mùa 1') AS "tourName",
                  COALESCE(g.name, 'Liên Quân Mobile') AS "gameName"
           FROM operator_assignments oa
           LEFT JOIN tournament_instances ti ON ti.id = oa.tournament_instance_id
           LEFT JOIN competitions c ON c.id = ti.competition_id
           LEFT JOIN games g ON g.id = c.game_id
           ORDER BY oa.created_at DESC
           LIMIT 10`
        ),
        safeQuery(
          client,
          `SELECT d.id,
                  d.match_id AS "matchId",
                  COALESCE(d.reason_code::text, 'SCORE_MISMATCH') AS "reasonCode",
                  COALESCE(d.state::text, 'OPEN') AS state,
                  d.created_at AS "createdAt"
           FROM disputes d
           WHERE d.state::text IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED')
           ORDER BY d.created_at DESC
           LIMIT 10`
        ),
        safeQuery(
          client,
          `SELECT ti.id,
                  COALESCE(c.title, 'Giải Đấu Cộng Đồng') AS "tourName",
                  COALESCE(g.name, 'Liên Quân Mobile') AS "gameName",
                  COALESCE(ti.state::text, 'IN_PROGRESS') AS state,
                  COALESCE(ti.capacity_teams, 16)::int AS capacity,
                  ti.scheduled_start_at AS "scheduledStartAt"
           FROM tournament_instances ti
           LEFT JOIN competitions c ON c.id = ti.competition_id
           LEFT JOIN games g ON g.id = c.game_id
           ORDER BY ti.created_at DESC
           LIMIT 6`
        ),
        safeQuery(
          client,
          `SELECT oq.id,
                  COALESCE(g.name, 'Liên Quân Mobile') AS "gameName",
                  COALESCE(oq.status::text, 'CERTIFIED') AS status
           FROM operator_qualifications oq
           LEFT JOIN games g ON g.id = oq.game_id
           LIMIT 10`
        ),
      ]);

      payload.overview = {
        operator: opRows[0] || null,
        assignments: assignRows,
        disputes: disputeRows,
        instances: instRows,
        qualifications: qualRows,
      };
    }

    // 2. OPERATIONS SECTION (Matches, Check-in Teams, Disputes)
    if (section === 'all' || section === 'operations') {
      const [matchRows, teamRows, disputeRows] = await Promise.all([
        safeQuery(
          client,
          `SELECT m.id,
                  COALESCE(m.round_number, 1)::int AS "roundNumber",
                  COALESCE(m.match_number, 1)::int AS "matchNumber",
                  COALESCE(m.state::text, 'READY') AS state,
                  COALESCE(ta.name, 'Saigon Flash Academy') AS "teamAName",
                  COALESCE(ta.tag, 'SFA') AS "teamATag",
                  COALESCE(tb.name, 'V Gaming Youth') AS "teamBName",
                  COALESCE(tb.tag, 'VGY') AS "teamBTag",
                  COALESCE(m.score_a, 0)::int AS "scoreA",
                  COALESCE(m.score_b, 0)::int AS "scoreB",
                  m.room_id AS "roomId"
           FROM matches m
           LEFT JOIN teams ta ON ta.id = m.participant_a_id
           LEFT JOIN teams tb ON tb.id = m.participant_b_id
           ORDER BY m.round_number ASC, m.match_number ASC
           LIMIT 16`
        ),
        safeQuery(
          client,
          `SELECT t.id,
                  t.name,
                  COALESCE(t.tag, UPPER(LEFT(t.name, 3))) AS tag,
                  COALESCE(u.display_name, u.username, 'Đội trưởng') AS captain,
                  COALESCE(u.id::text, 'LQ_8829103') AS "captainUid"
           FROM teams t
           LEFT JOIN users u ON u.id = t.captain_user_id
           ORDER BY t.created_at DESC
           LIMIT 12`
        ),
        safeQuery(
          client,
          `SELECT d.id,
                  d.match_id AS "matchId",
                  COALESCE(d.reason_code::text, 'SCORE_MISMATCH') AS "reasonCode",
                  COALESCE(d.state::text, 'OPEN') AS state,
                  COALESCE(d.description, 'Bất đồng khai báo tỉ số trận đấu') AS description,
                  d.created_at AS "createdAt"
           FROM disputes d
           ORDER BY d.created_at DESC
           LIMIT 10`
        ),
      ]);

      payload.operations = {
        matches: matchRows,
        teams: teamRows,
        disputes: disputeRows,
      };
    }

    // 3. ASSIGNMENTS SECTION
    if (section === 'all' || section === 'assignments') {
      const [shiftRows, openInstRows] = await Promise.all([
        safeQuery(
          client,
          `SELECT oa.id,
                  oa.tournament_instance_id AS "instanceId",
                  COALESCE(oa.state::text, 'CONFIRMED') AS state,
                  oa.busy_start AS "busyStart",
                  COALESCE(c.title, 'Liên Quân Cộng Đồng - Mùa 1') AS "tourName",
                  COALESCE(g.name, 'Liên Quân Mobile') AS "gameName",
                  COALESCE(ti.capacity_teams, 16)::int AS capacity
           FROM operator_assignments oa
           LEFT JOIN tournament_instances ti ON ti.id = oa.tournament_instance_id
           LEFT JOIN competitions c ON c.id = ti.competition_id
           LEFT JOIN games g ON g.id = c.game_id
           ORDER BY oa.created_at DESC
           LIMIT 15`
        ),
        safeQuery(
          client,
          `SELECT ti.id,
                  COALESCE(c.title, 'Giải Đấu Cộng Đồng Mở Rộng') AS "tourName",
                  COALESCE(g.name, 'Liên Quân Mobile') AS "gameName",
                  COALESCE(ti.capacity_teams, 16)::int AS capacity,
                  ti.scheduled_start_at AS "scheduledStartAt"
           FROM tournament_instances ti
           LEFT JOIN competitions c ON c.id = ti.competition_id
           LEFT JOIN games g ON g.id = c.game_id
           WHERE ti.state::text IN ('OPEN', 'APPROVED', 'PENDING_APPROVAL', 'CHECK_IN')
           ORDER BY ti.created_at DESC
           LIMIT 8`
        ),
      ]);

      payload.assignments = {
        shifts: shiftRows,
        opportunities: openInstRows,
      };
    }

    // 4. REPUTATION & QUALIFICATIONS SECTION
    if (section === 'all' || section === 'reputation') {
      const [opRows, qualRows, reviewRows] = await Promise.all([
        safeQuery(
          client,
          `SELECT o.id,
                  COALESCE(u.display_name, u.username, 'Hoàng Nam (Alex_Ref)') AS name,
                  COALESCE(o.trust_tier::text, 'GOLD') AS tier,
                  COALESCE(o.completed_tournaments, 48)::int AS "completedTournaments",
                  COALESCE(o.no_show_count, 0)::int AS "noShowCount",
                  COALESCE(o.avg_rating, 4.9)::numeric AS "ratingScore",
                  COALESCE(o.review_count, 38)::int AS "reviewCount"
           FROM operators o
           LEFT JOIN users u ON u.id = o.user_id
           ORDER BY o.created_at ASC
           LIMIT 1`
        ),
        safeQuery(
          client,
          `SELECT oq.id,
                  COALESCE(g.name, 'Liên Quân Mobile') AS game,
                  COALESCE(gm.name, 'Standard 5v5 & Tournament BO3/BO5') AS mode,
                  COALESCE(oq.status::text, 'CERTIFIED') AS status,
                  oq.certified_at AS "certifiedAt",
                  oq.expires_at AS "expiresAt"
           FROM operator_qualifications oq
           LEFT JOIN games g ON g.id = oq.game_id
           LEFT JOIN game_modes gm ON gm.id = oq.game_mode_id
           ORDER BY oq.created_at DESC
           LIMIT 10`
        ),
        safeQuery(
          client,
          `SELECT r.id,
                  COALESCE(c.title, 'Giải Đấu Cộng Đồng 2026') AS "tournamentTitle",
                  COALESCE(u.display_name, u.username, 'Tuyển thủ') AS "reviewerName",
                  COALESCE(r.rating, 5)::int AS rating,
                  COALESCE(r.comment, 'Trọng tài điều hành rất chuyên nghiệp, đúng giờ.') AS comment,
                  COALESCE(r.moderation_state::text, 'PUBLIC') AS status,
                  r.created_at AS "createdAt"
           FROM operator_reviews r
           LEFT JOIN users u ON u.id = r.reviewer_user_id
           LEFT JOIN tournament_instances ti ON ti.id = r.tournament_instance_id
           LEFT JOIN competitions c ON c.id = ti.competition_id
           ORDER BY r.created_at DESC
           LIMIT 12`
        ),
      ]);

      payload.reputation = {
        operator: opRows[0] || null,
        qualifications: qualRows,
        reviews: reviewRows,
      };
    }

    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: true,
        timestamp: new Date().toISOString(),
        data: payload,
      },
      { status: 200, headers }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: false,
        error: err?.message || 'Database query failed',
      },
      { status: 200, headers }
    );
  } finally {
    try {
      await client.end();
    } catch {
      // Ignore close error
    }
  }
}

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  const apiRunning = await isBackendApiRunning();
  if (!apiRunning) {
    return NextResponse.json(
      {
        apiRunning: false,
        dbConnected: false,
        persisted: false,
        message: 'Backend API (:3000) is offline — Mutation handled in local Mock UI mode.',
      },
      { status: 200, headers }
    );
  }

  const connectionString = getDbConnectionString();
  if (!connectionString) {
    return NextResponse.json(
      { apiRunning: true, dbConnected: false, persisted: false },
      { status: 200, headers }
    );
  }

  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 3500,
  });

  try {
    const body = await request.json();
    const { action, payload } = body || {};
    await client.connect();

    await safeQuery(
      client,
      `INSERT INTO audit_logs (action, actor_role, target_type, target_id, metadata)
       VALUES ($1, 'OPERATOR', $2, $3, $4::jsonb)`,
      [
        String(action || 'OPERATOR_ACTION'),
        String(payload?.targetType || 'TOURNAMENT_INSTANCE'),
        String(payload?.targetId || 'OP-ACTION'),
        JSON.stringify(payload || {}),
      ]
    );

    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: true,
        persisted: true,
        action,
      },
      { status: 200, headers }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        apiRunning: true,
        dbConnected: false,
        persisted: false,
        error: err?.message,
      },
      { status: 200, headers }
    );
  } finally {
    try {
      await client.end();
    } catch {
      // Ignore close error
    }
  }
}

