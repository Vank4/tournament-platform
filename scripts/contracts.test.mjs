import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import YAML from 'yaml';

test('OpenAPI bootstrap is valid and versioned', async () => {
  const source = await readFile(new URL('../docs/api/openapi.yaml', import.meta.url), 'utf8');
  const document = YAML.parse(source);

  assert.match(document.openapi, /^3\./);
  assert.equal(document.info.title, 'Tournament Platform API');
  assert.ok(document.paths);
  assert.ok(document.components.schemas.ErrorEnvelope);
});

test('event registry defines the shared envelope', async () => {
  const source = await readFile(new URL('../docs/events/event-registry.yaml', import.meta.url), 'utf8');
  const registry = YAML.parse(source);
  const required = new Set(registry.envelope.required);

  for (const field of [
    'event_id',
    'event_type',
    'event_version',
    'aggregate_id',
    'aggregate_version',
    'correlation_id',
    'data',
  ]) {
    assert.ok(required.has(field), `missing event envelope field: ${field}`);
  }
});

