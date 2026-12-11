import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/db/client.ts';

export const WEB_ORIGIN = 'https://st-justus.ch';
export const API_ORIGIN = 'http://localhost:3000';

export function testEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: 'test',
    WEB_ORIGIN,
    API_ORIGIN,
    BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
    ...overrides,
  };
}

export function setup(overrides: Record<string, string | undefined> = {}) {
  const config = loadConfig(testEnv(overrides));
  const db = openDb(':memory:');
  const app = createApp({ config, db });
  const request = (path: string, init?: RequestInit) =>
    app.request(path, init) as Promise<Response>;
  return { config, db, app, request };
}

/** `name=value; name2=value2` from a response's Set-Cookie headers, for the next request. */
export function cookiesFrom(res: Response, previous = '') {
  const jar = new Map(
    previous
      .split('; ')
      .filter(Boolean)
      .map((c) => c.split(/=(.*)/s).slice(0, 2) as [string, string]),
  );
  for (const header of res.headers.getSetCookie()) {
    const [pair, ...attrs] = header.split('; ');
    const [name, value = ''] = pair.split(/=(.*)/s);
    if (attrs.some((a) => /^max-age=0$/i.test(a)) || value === '') jar.delete(name);
    else jar.set(name, value);
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
}

export function count(db: ReturnType<typeof openDb>, table: string) {
  return (db.$client.prepare(`select count(*) as n from "${table}"`).get() as { n: number }).n;
}
