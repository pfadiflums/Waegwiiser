import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { seedDevAdmin } from '../src/users.ts';
import { cookiesFrom, count, setup, testEnv, WEB_ORIGIN } from './helpers.ts';

const devLogin = (ctx: ReturnType<typeof setup>) =>
  ctx.request('/api/auth/dev/login', {
    method: 'POST',
    headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
    body: '{}',
  });

const production = {
  NODE_ENV: 'production',
  WEB_ORIGIN: 'https://st-justus.ch',
  API_ORIGIN: 'https://api.st-justus.ch',
  MIDATA_ISSUER: 'https://db.scout.ch',
  MIDATA_CLIENT_ID: 'id',
  MIDATA_CLIENT_SECRET: 'secret',
};

test('the dev login cannot be enabled in production: the API refuses to start', () => {
  assert.throws(() => loadConfig(testEnv({ ...production, DEV_LOGIN: 'true' })), /DEV_LOGIN/);
});

test('the dev login needs NODE_ENV=development, not just "not production"', () => {
  for (const NODE_ENV of ['test', undefined, '']) {
    assert.throws(() => loadConfig(testEnv({ NODE_ENV, DEV_LOGIN: 'true' })));
  }
  assert.throws(() => loadConfig(testEnv({ NODE_ENV: 'Production', DEV_LOGIN: 'true' })));
});

test('without NODE_ENV the API behaves as production', () => {
  const config = loadConfig(testEnv({ ...production, NODE_ENV: undefined }));
  assert.equal(config.nodeEnv, 'production');
  assert.equal(config.devLogin, false);
});

test('in production the dev login endpoint does not exist', async () => {
  const ctx = setup(production);
  seedDevAdmin(ctx.db);
  const res = await devLogin(ctx);
  assert.equal(res.status, 404);
  assert.equal(count(ctx.db, 'session'), 0);
});

test('in development without the flag the dev login endpoint does not exist', async () => {
  const ctx = setup({ NODE_ENV: 'development' });
  seedDevAdmin(ctx.db);
  assert.equal((await devLogin(ctx)).status, 404);
  assert.equal(count(ctx.db, 'session'), 0);
});

test('with NODE_ENV=development and DEV_LOGIN=true the dev admin can log in', async () => {
  const ctx = setup({ NODE_ENV: 'development', DEV_LOGIN: 'true' });
  seedDevAdmin(ctx.db);
  const res = await devLogin(ctx);
  assert.equal(res.status, 200);
  const me = await ctx.request('/api/me', { headers: { cookie: cookiesFrom(res) } });
  assert.equal(me.status, 200);
  assert.equal(((await me.json()) as { role: string }).role, 'admin');
});
