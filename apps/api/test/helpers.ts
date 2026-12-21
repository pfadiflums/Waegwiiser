import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/db/client.ts';
import { DEV_ADMIN_EMAIL, devLeaderEmail, seedDevUsers } from '../src/users.ts';

export const WEB_ORIGIN = 'https://st-justus.ch';
export const API_ORIGIN = 'http://localhost:3000';

export function testEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NODE_ENV: 'test',
    WEB_ORIGIN,
    API_ORIGIN,
    BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
    UPLOADS_DIR: mkdtempSync(join(tmpdir(), 'waegwiiser-uploads-')),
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

/** App with the dev login on, so tests can log in as any seeded user without MiData. */
export function setupWithUsers() {
  const ctx = setup({ NODE_ENV: 'development', DEV_LOGIN: 'true' });
  seedDevUsers(ctx.db);
  const sessions = new Map<string, string>();
  const loginAs = async (email: string) => {
    const cached = sessions.get(email);
    if (cached) return cached;
    const res = await ctx.request('/api/auth/dev/login', {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (res.status !== 200) throw new Error(`dev login as ${email} failed: ${res.status}`);
    const cookie = cookiesFrom(res);
    sessions.set(email, cookie);
    return cookie;
  };
  /** A request as `who` (an e-mail, or null for anonymous), with the web's Origin. */
  const as = async (who: string | null, path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('origin', WEB_ORIGIN);
    if (who) headers.set('cookie', await loginAs(who));
    if (typeof init.body === 'string') headers.set('content-type', 'application/json');
    return ctx.request(path, { ...init, headers });
  };
  return { ...ctx, loginAs, as };
}

export const ADMIN = DEV_ADMIN_EMAIL;
export const WOELFE = devLeaderEmail('woelfe');
export const BIBER = devLeaderEmail('biber');
