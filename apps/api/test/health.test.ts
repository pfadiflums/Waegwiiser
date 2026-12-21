import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generateOpenApiJson } from '../src/openapi.ts';
import { setup } from './helpers.ts';

test('GET /api/health reports the database', async () => {
  const { request } = setup();
  const res = await request('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, db: true });
});

test('GET /api/health returns 503 when the database is gone', async () => {
  const { db, request } = setup();
  db.$client.close();
  const res = await request('/api/health');
  assert.equal(res.status, 503);
});

test('unknown paths return a JSON 404', async () => {
  const { request } = setup();
  const res = await request('/api/nope');
  assert.equal(res.status, 404);
  const body = (await res.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'not_found');
});

test('openapi.json is up to date (run npm run openapi -w apps/api)', () => {
  const committed = readFileSync(new URL('../openapi.json', import.meta.url), 'utf8');
  assert.equal(committed, generateOpenApiJson());
});
