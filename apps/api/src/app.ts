import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import { healthRoutes } from './routes/health.ts';

export interface AppDeps {
  config: Config;
  db: Db;
}

export function createApp({ config, db }: AppDeps) {
  const app = new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json({ error: { code: 'invalid_request', message: result.error.message } }, 400);
      }
    },
  });

  // Exactly one origin may make credentialed requests; any other origin gets no CORS headers.
  app.use(
    '/api/*',
    cors({
      origin: (origin) => (origin === config.webOrigin ? origin : null),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowHeaders: ['Content-Type'],
      maxAge: 600,
    }),
  );

  app.route('/api', healthRoutes(db));

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: { code: 'internal', message: 'Internal server error' } }, 500);
  });

  return app;
}

export function openApiDocument(app: ReturnType<typeof createApp>) {
  return app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: { title: 'Wägwiiser API', version: '0.1.0' },
  });
}
