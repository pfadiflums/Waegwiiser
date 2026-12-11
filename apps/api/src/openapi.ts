import { createApp, openApiDocument } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db/client.ts';

/** The contract as committed in openapi.json. Independent of the local environment. */
export function generateOpenApiJson() {
  const config = loadConfig({
    NODE_ENV: 'test',
    WEB_ORIGIN: 'https://st-justus.ch',
    API_ORIGIN: 'https://api.st-justus.ch',
    BETTER_AUTH_SECRET: 'openapi-generation-only-not-a-real-secret',
  });
  const db = openDb(':memory:');
  try {
    return JSON.stringify(openApiDocument(createApp({ config, db })), null, 2) + '\n';
  } finally {
    db.$client.close();
  }
}
