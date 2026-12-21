import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup, WEB_ORIGIN } from './helpers.ts';

test('CORS allows credentials for exactly the web origin', async () => {
  const { request } = setup();
  const res = await request('/api/health', { headers: { origin: WEB_ORIGIN } });
  assert.equal(res.headers.get('access-control-allow-origin'), WEB_ORIGIN);
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
});

for (const origin of [
  'https://evil.example',
  'https://www.st-justus.ch',
  'https://st-justus.ch.evil.example',
  'http://st-justus.ch',
  'null',
]) {
  test(`CORS rejects ${origin}`, async () => {
    const { request } = setup();
    const preflight = await request('/api/me', {
      method: 'OPTIONS',
      headers: { origin, 'access-control-request-method': 'GET' },
    });
    assert.equal(preflight.headers.get('access-control-allow-origin'), null);
    const res = await request('/api/health', { headers: { origin } });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
}
