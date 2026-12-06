import pg from 'pg';
import { createClient } from 'redis';
import type { RuntimeConfig } from '../config/runtime-config.js';

export interface DependencyChecks {
  postgres(): Promise<void>;
  redis(): Promise<void>;
}

export async function checkDependencies(checks: DependencyChecks): Promise<boolean> {
  const results = await Promise.allSettled([
    Promise.resolve().then(() => checks.postgres()),
    Promise.resolve().then(() => checks.redis()),
  ]);
  return results.every((result) => result.status === 'fulfilled');
}

export async function readinessStatus(checks: DependencyChecks): Promise<{ ready: boolean; postgres: 'ok' | 'unavailable'; redis: 'ok' | 'degraded' }> {
  const [postgres, redis] = await Promise.allSettled([
    Promise.resolve().then(() => checks.postgres()),
    Promise.resolve().then(() => checks.redis()),
  ]);
  return { ready: postgres.status === 'fulfilled', postgres: postgres.status === 'fulfilled' ? 'ok' : 'unavailable', redis: redis.status === 'fulfilled' ? 'ok' : 'degraded' };
}

// Internal probe only: no new HTTP contract is published by this adapter.
export function createDependencyChecks(config: RuntimeConfig): DependencyChecks {
  return {
    async postgres() {
      const client = new pg.Client({
        connectionString: config.databaseUrl,
        connectionTimeoutMillis: 3000,
        query_timeout: 3000,
        statement_timeout: 3000,
      });
      try {
        await client.connect();
        const role = await client.query<{ rolsuper: boolean }>('SELECT rolsuper FROM pg_roles WHERE rolname = current_user');
        if (role.rows[0]?.rolsuper !== false) throw new Error('Runtime database role must not be superuser');
        await client.query('SELECT 1');
        const migrations = await client.query<{ name: string }>('SELECT name FROM infra.schema_migrations');
        const applied = new Set(migrations.rows.map((row) => row.name));
        const required = ['0001_extensions_and_schemas.sql', '0002_foundation_records.sql', '0003_outbox_delivery_state.sql', '0004_readiness_metadata_access.sql', '0005_identity_rules.sql'];
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0006_local_auth.sql', '0007_rule_document_content.sql', '0008_local_admin_rules.sql', '0009_local_game_accounts.sql', '0010_local_fake_wallet.sql', '0011_local_operator_onboarding.sql', '0013_operator_qualification_governance.sql', '0014_tournament_template_queue_team.sql', '0015_competition_entry_and_scheduling.sql', '0016_match_and_bracket_generation.sql', '0017_match_room_result_and_dispute.sql', '0018_tournament_settlement_and_prizes.sql', '0019_governance_moderation_and_reviews.sql', '0020_season_and_competitive_statistics.sql', '0021_dynamic_event_and_seasonal_rewards.sql', '0022_assignment_authorization_hardening.sql', '0023_production_compliance_and_gates.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0024_registration_terms_acceptance.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0025_reviewed_registration_policy.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0026_atomic_registration_artifacts.sql','0027_registration_lifecycle.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0028_sandbox_settlement.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0029_participation_restrictions.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0030_reviewed_readiness.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0031_reviewed_attendance.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0032_critical_notification_absence_review.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0033_canonical_no_show_outcome.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0034_no_show_wallet.sql');
        if (process.env.AUTH_LOCAL_ENABLED === 'true') required.push('0047_paid_result_guard.sql');
        for (const name of required) {
          if (!applied.has(name)) throw new Error('Required migration missing');
        }
      } finally {
        await client.end();
      }
    },
    async redis() {
      const client = createClient({
        url: config.redisUrl,
        socket: { connectTimeout: 3000, reconnectStrategy: false },
      });
      // Error events must be handled, but connection details must not be logged.
      client.on('error', () => {});
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await client.connect();
        const pong = await Promise.race([
          client.ping(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Redis probe timed out')), 3000);
            timer.unref();
          }),
        ]);
        if (pong !== 'PONG') throw new Error('Redis probe failed');
      } finally {
        if (timer) clearTimeout(timer);
        if (client.isOpen) client.destroy();
      }
    },
  };
}
