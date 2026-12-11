import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db/client.ts';

const config = loadConfig();
const db = openDb(config.databasePath);
const app = createApp({ config, db });

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`API listening on port ${info.port} (${config.nodeEnv})`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      db.$client.close();
      process.exit(0);
    });
  });
}
