import { randomUUID } from 'node:crypto';
import pg from 'pg';

/**
 * Seed canonical tournament presets (Spec v2.3 Chapter 6 & 9)
 * 1. Liên Quân 5v5 16 Đội (Gross 800 V, Prize 400/200/100, Platform 60, Operator 40)
 * 2. Free Fire BR Squad 13 Đội (Gross 520 V, Prize 240/120/80, Platform 50, Operator 30)
 */
export async function seedTournamentPresets(client) {
  // 1. Seed Games if not exists
  const aovId = '11111111-0000-4000-8000-000000000001';
  const ffId = '11111111-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO game.game (id, code, name, enabled)
    VALUES
      ('${aovId}', 'AOV', 'Liên Quân Mobile', true),
      ('${ffId}', 'FREE_FIRE', 'Garena Free Fire', true)
    ON CONFLICT (code) DO UPDATE SET enabled = true;
  `);

  // 2. Seed Server Identifier Policies
  await client.query(`
    INSERT INTO game.server_identifier_policy (game_id, server, policy_version, identifier_kind, effective_from)
    VALUES
      ('${aovId}', 'VN', 'v1', 'DECIMAL', '2026-01-01T00:00:00Z'),
      ('${ffId}', 'VN', 'v1', 'DECIMAL', '2026-01-01T00:00:00Z')
    ON CONFLICT (game_id, server, policy_version) DO NOTHING;
  `);

  // 3. Seed Game Modes
  const aovModeId = '22222222-0000-4000-8000-000000000001';
  const ffModeId = '22222222-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO game.game_mode (id, game_id, code, name, team_size, participant_type)
    VALUES
      ('${aovModeId}', '${aovId}', 'AOV_5V5', 'Liên Quân 5v5', 5, 'TEAM'),
      ('${ffModeId}', '${ffId}', 'FF_BR_SQUAD', 'Free Fire Sinh Tồn Squad', 4, 'TEAM')
    ON CONFLICT (game_id, code) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO game.operator_mode_rule (mode_id, game_id, rule_version, enabled)
    VALUES
      ('${aovModeId}', '${aovId}', 'v1', true),
      ('${ffModeId}', '${ffId}', 'v1', true)
    ON CONFLICT (mode_id) DO NOTHING;
  `);

  // 4. Seed Tournament Templates
  const aovTemplateId = '33333333-0000-4000-8000-000000000001';
  const ffTemplateId = '33333333-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO tournament.tournament_template (id, game_mode_id, code, name, format, participant_type, required_entries, players_per_entry, enabled)
    VALUES
      ('${aovTemplateId}', '${aovModeId}', 'LQ_5V5_16T', 'Liên Quân 5v5 16 Đội', 'SINGLE_ELIMINATION', 'TEAM', 16, 5, true),
      ('${ffTemplateId}', '${ffModeId}', 'FF_BR_13S', 'Free Fire Sinh Tồn 13 Squad', 'BATTLE_ROYALE', 'TEAM', 13, 4, true)
    ON CONFLICT (code) DO NOTHING;
  `);

  // 5. Seed Pricing Plans (Satisfies Invariant: gross = platform + operator + prize)
  const aovPlanId = '44444444-0000-4000-8000-000000000001';
  const ffPlanId = '44444444-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO tournament.pricing_plan (id, template_id, code, fee_per_player_v, expected_gross_v, platform_fee_v, operator_commission_v, prize_total_v, status)
    VALUES
      ('${aovPlanId}', '${aovTemplateId}', 'LQ_5V5_10K', 10, 800, 60, 40, 700, 'ACTIVE'),
      ('${ffPlanId}', '${ffTemplateId}', 'FF_BR_10K', 10, 520, 50, 30, 440, 'ACTIVE')
    ON CONFLICT (code) DO NOTHING;
  `);

  // 6. Seed Prize Rule Positions
  await client.query(`
    INSERT INTO tournament.prize_rule_position (id, pricing_plan_id, position_from, position_to, amount_v)
    VALUES
      ('${randomUUID()}', '${aovPlanId}', 1, 1, 400),
      ('${randomUUID()}', '${aovPlanId}', 2, 2, 200),
      ('${randomUUID()}', '${aovPlanId}', 3, 3, 100),
      ('${randomUUID()}', '${ffPlanId}', 1, 1, 240),
      ('${randomUUID()}', '${ffPlanId}', 2, 2, 120),
      ('${randomUUID()}', '${ffPlanId}', 3, 3, 80)
    ON CONFLICT (pricing_plan_id, position_from) DO NOTHING;
  `);

  // 7. Seed Schedule Slots (opens 2h ago, locks in 4h, starts in 7h)
  const aovSlotId = '55555555-0000-4000-8000-000000000001';
  const ffSlotId = '55555555-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO tournament.schedule_slot (id, template_id, pricing_plan_id, slot_code, opens_at, final_lock_at, starts_at, status)
    VALUES
      ('${aovSlotId}', '${aovTemplateId}', '${aovPlanId}', 'SLOT_LQ_1900', now() - interval '2 hours', now() + interval '4 hours', now() + interval '7 hours', 'SCHEDULED'),
      ('${ffSlotId}', '${ffTemplateId}', '${ffPlanId}', 'SLOT_FF_2000', now() - interval '2 hours', now() + interval '4 hours', now() + interval '7 hours', 'SCHEDULED')
    ON CONFLICT (slot_code) DO NOTHING;
  `);

  // 8. Seed Tournament Instances (#1)
  const aovInstanceId = '66666666-0000-4000-8000-000000000001';
  const ffInstanceId = '66666666-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO tournament.tournament_instance (id, schedule_slot_id, instance_no, status)
    VALUES
      ('${aovInstanceId}', '${aovSlotId}', 1, 'OPEN'),
      ('${ffInstanceId}', '${ffSlotId}', 1, 'OPEN')
    ON CONFLICT (schedule_slot_id, instance_no) DO NOTHING;
  `);

  // 9. Seed Queues
  const aovQueueId = '77777777-0000-4000-8000-000000000001';
  const ffQueueId = '77777777-0000-4000-8000-000000000002';

  await client.query(`
    INSERT INTO tournament.queue (id, instance_id, phase, max_entries, claimed_entries, ready_entries)
    VALUES
      ('${aovQueueId}', '${aovInstanceId}', 'FORMATION_OPEN', 16, 0, 0),
      ('${ffQueueId}', '${ffInstanceId}', 'FORMATION_OPEN', 13, 0, 0)
    ON CONFLICT (instance_id) DO NOTHING;
  `);

  // 10. Seed Queue Team Slots (1..16 for AOV, 1..13 for FF)
  for (let i = 1; i <= 16; i++) {
    await client.query(`
      INSERT INTO tournament.queue_team_slot (id, queue_id, slot_number, status)
      VALUES ('${randomUUID()}', '${aovQueueId}', ${i}, 'AVAILABLE')
      ON CONFLICT (queue_id, slot_number) DO NOTHING;
    `);
  }
  for (let i = 1; i <= 13; i++) {
    await client.query(`
      INSERT INTO tournament.queue_team_slot (id, queue_id, slot_number, status)
      VALUES ('${randomUUID()}', '${ffQueueId}', ${i}, 'AVAILABLE')
      ON CONFLICT (queue_id, slot_number) DO NOTHING;
    `);
  }

  console.log('Successfully seeded Tournament Presets (Liên Quân 5v5 & Free Fire BR Squad).');
}

// Direct execution when invoked from CLI
if (process.argv[1]?.endsWith('seed-tournament-presets.mjs')) {
  const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL or MIGRATION_DATABASE_URL required');
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await seedTournamentPresets(client);
  } finally {
    await client.end();
  }
}
