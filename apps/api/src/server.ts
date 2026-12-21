import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { openDb } from './db/client.ts';
import { seedAdmin, seedDevUsers } from './users.ts';

const config = loadConfig();
const db = openDb(config.databasePath);
if (config.admin) seedAdmin(db, config.admin);
if (config.devLogin) {
  seedDevUsers(db);
  console.warn('DEV LOGIN ENABLED: anyone reaching this API can log in as any dev user.');
}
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
