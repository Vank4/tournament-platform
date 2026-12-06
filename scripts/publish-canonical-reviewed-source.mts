import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { Test } from '@nestjs/testing';
import { AppModule } from '../apps/api/src/app.module.ts';
import { CanonicalReviewedSourcePublisherService } from '../apps/api/src/modules/tournament/infrastructure/canonical-reviewed-source-publisher.service.ts';
import { FoundationStore } from '../apps/api/src/infrastructure/persistence/foundation-store.ts';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const { values } = parseArgs({
  options: {
    queue: { type: 'string', short: 'q' },
    maker: { type: 'string', short: 'm' },
    checker: { type: 'string', short: 'c' },
    legal: { type: 'string', short: 'l' },
    reason: { type: 'string', short: 'r' },
    verify: { type: 'string', short: 'v' },
    help: { type: 'boolean', short: 'h' },
  },
  allowPositionals: false,
});

function printUsage() {
  console.log(`
================================================================================
 Canonical Reviewed-Source Publisher CLI (Backend v2.5 / CCR-016)
================================================================================

Usage:
  # Publish Queue Terms with Maker-Checker provenance:
  npm run publish:reviewed-source -- --queue <queue_id> --maker <maker_id> --checker <checker_id> [options]

  # Verify provenance of existing Queue Terms:
  npm run publish:reviewed-source -- --verify <queue_id>

Options:
  -q, --queue <id>      Target Tournament Queue UUID
  -m, --maker <id>      Staff User UUID acting as Maker (Draft Candidate author)
  -c, --checker <id>    Staff User UUID acting as Checker (Must differ from Maker)
  -l, --legal <text>    Custom legal terms disclosure content (optional)
  -r, --reason <text>   Approval rationale recorded for audit (optional)
  -v, --verify <id>     Inspect provenance and Maker-Checker validity for a Queue
  -h, --help            Show this help guide

Environment Variables fallback:
  QUEUE_ID, MAKER_ID, CHECKER_ID, DATABASE_URL, MIGRATION_DATABASE_URL
================================================================================
`);
}

async function main() {
  if (values.help) {
    printUsage();
    process.exit(0);
  }

  const queueId = values.queue || values.verify || process.env.QUEUE_ID;
  const isVerifyOnly = !!values.verify;

  if (!queueId) {
    console.error('Error: --queue <queue_id> or --verify <queue_id> is required.');
    printUsage();
    process.exit(1);
  }

  const makerId = values.maker || process.env.MAKER_ID;
  const checkerId = values.checker || process.env.CHECKER_ID;

  if (!isVerifyOnly) {
    if (!makerId || !checkerId) {
      console.error('Error: Both --maker and --checker are required to publish with independent provenance.');
      printUsage();
      process.exit(1);
    }

    if (makerId === checkerId) {
      console.error('Error: Maker and Checker must be distinct security principals.');
      console.error('Database invariant violation: independent_registration_policy_review (reviewer_id <> author_id).');
      process.exit(1);
    }
  }

  const dbUrl = process.env.DATABASE_URL || process.env.MIGRATION_DATABASE_URL;
  if (!dbUrl) {
    console.error('Error: DATABASE_URL or MIGRATION_DATABASE_URL environment variable is required.');
    process.exit(1);
  }

  console.log(`[Publisher CLI] Bootstrapping NestJS Context with AppModule...`);
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();

  const publisher = app.get(CanonicalReviewedSourcePublisherService);
  const pool = app.get<pg.Pool>('DATABASE_POOL');
  const store = app.get(FoundationStore);

  const client = await pool.connect();
  const correlationId = `cli-${randomUUID()}`;

  try {
    if (isVerifyOnly) {
      console.log(`[Publisher CLI] Verifying provenance for Queue: ${queueId}...`);
      const prov = await publisher.verifyPublicationProvenance(client as any, queueId);

      console.log('\n--- PROVENANCE VERIFICATION REPORT ---');
      console.log(`Queue ID:             ${queueId}`);
      console.log(`Is Published:         ${prov.isPublished}`);
      console.log(`Has Valid Provenance: ${prov.hasValidProvenance}`);

      if (prov.isPublished) {
        console.log(`Terms ID:             ${prov.termsId}`);
        console.log(`Version:              ${prov.version}`);
        console.log(`Terms Hash:           ${prov.termsHash}`);
        console.log(`Published At:         ${prov.publishedAt}`);
        console.log(`Candidate ID:         ${prov.candidateId}`);
        console.log(`Maker (Author):       ${prov.authorId}`);
        console.log(`Checker (Reviewer):   ${prov.reviewerId}`);
        console.log(`Distinct Principals:  ${prov.authorId !== prov.reviewerId}`);
        console.log(`Approval Reason:      ${prov.approvalReason}`);
      }
      console.log('--------------------------------------\n');
      return;
    }

    console.log(`[Publisher CLI] Starting Canonical Publication Pipeline for Queue: ${queueId}`);
    console.log(`[1/3] Drafting Policy Candidate (Maker: ${makerId})...`);
    console.log(`[2/3] Independent Policy Review (Checker: ${checkerId})...`);
    console.log(`[3/3] Enforcing Registration Terms Publication & Audit Log...`);

    await client.query('BEGIN');

    const result = await publisher.publishCanonicalPipeline(
      client as any,
      store,
      {
        queueId,
        authorId: makerId,
        reviewerId: checkerId,
        legalContent: values.legal ?? 'Canonical Registration Terms and Conditions v2.5',
        approvalReason: values.reason ?? 'Approved via Canonical Reviewed-Source Publisher CLI',
      },
      correlationId,
    );

    await client.query('COMMIT');

    console.log('\n[Publisher CLI] Publication Successful!');
    console.log(`Snapshot ID:  ${result.id}`);
    console.log(`Version:      ${result.version}`);
    console.log(`Terms Hash:   ${result.terms_hash}`);

    // Verify after commit
    const prov = await publisher.verifyPublicationProvenance(client as any, queueId);
    console.log('\n--- VERIFIED PROVENANCE AUDIT ---');
    console.log(`Queue ID:             ${queueId}`);
    console.log(`Valid Provenance:     ${prov.hasValidProvenance}`);
    console.log(`Maker:                ${prov.authorId}`);
    console.log(`Checker:              ${prov.reviewerId}`);
    console.log(`Approval Reason:      ${prov.approvalReason}`);
    console.log(`Correlation ID:       ${correlationId}`);
    console.log('----------------------------------\n');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('\n[Publisher CLI] Publication Pipeline Failed:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await app.close();
  }
}

main().catch((err) => {
  console.error('[Publisher CLI] Fatal error:', err);
  process.exit(1);
});
