import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { testEnv } from './helpers.ts';

const production = {
  NODE_ENV: 'production',
  WEB_ORIGIN: 'https://st-justus.ch',
  API_ORIGIN: 'https://api.st-justus.ch',
  MIDATA_ISSUER: 'https://db.scout.ch/',
  MIDATA_CLIENT_ID: 'id',
  MIDATA_CLIENT_SECRET: 'secret',
};

test('a valid production environment', () => {
  const config = loadConfig(testEnv(production));
  assert.equal(config.webOrigin, 'https://st-justus.ch');
  assert.equal(config.midata?.issuer, 'https://db.scout.ch');
  assert.equal(config.devLogin, false);
  assert.equal(config.admin, undefined);
});

test('production requires MiData, https and a long secret', () => {
  assert.throws(() => loadConfig(testEnv({ ...production, MIDATA_CLIENT_SECRET: undefined })));
  assert.throws(() => loadConfig(testEnv({ ...production, WEB_ORIGIN: 'http://st-justus.ch' })));
  assert.throws(() => loadConfig(testEnv({ ...production, MIDATA_ISSUER: 'http://db.scout.ch' })));
  assert.throws(() => loadConfig(testEnv({ ...production, BETTER_AUTH_SECRET: 'short' })));
});

test('the admin seed needs both MiData ID and e-mail', () => {
  assert.throws(() => loadConfig(testEnv({ ADMIN_MIDATA_ID: '123' })), /ADMIN_EMAIL/);
  assert.throws(() => loadConfig(testEnv({ ADMIN_MIDATA_ID: 'abc', ADMIN_EMAIL: 'a@b.ch' })));
  const config = loadConfig(testEnv({ ADMIN_MIDATA_ID: '123', ADMIN_EMAIL: 'a@b.ch' }));
  assert.deepEqual(config.admin, { midataId: '123', email: 'a@b.ch', name: 'Admin' });
});
