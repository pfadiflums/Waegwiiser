import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { openDb } from '../src/db/client.ts';

export const WEB_ORIGIN = 'https://st-justus.ch';

export function testEnv(overrides: Record<string, string | undefined> = {}) {
  return { NODE_ENV: 'test', WEB_ORIGIN, ...overrides };
}

export function setup(overrides: Record<string, string | undefined> = {}) {
  const config = loadConfig(testEnv(overrides));
  const db = openDb(':memory:');
  const app = createApp({ config, db });
  const request = (path: string, init?: RequestInit) =>
    app.request(path, init, undefined) as Promise<Response>;
  return { config, db, app, request };
}
