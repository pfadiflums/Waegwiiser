import { OpenAPIHono } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import { createAuth } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import { healthRoutes } from './routes/health.ts';
import { sessionRoutes } from './routes/session.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export interface AppDeps {
  config: Config;
  db: Db;
}

export function createApp({ config, db }: AppDeps) {
  const auth = createAuth({ config, db });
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

  // CSRF: state-changing requests must come from the web origin. Better Auth checks its own
  // routes against trustedOrigins.
  app.use('/api/*', async (c, next) => {
    if (!SAFE_METHODS.has(c.req.method) && !c.req.path.startsWith('/api/auth/')) {
      if (c.req.header('origin') !== config.webOrigin) {
        return c.json({ error: { code: 'forbidden_origin', message: 'Origin not allowed' } }, 403);
      }
    }
    await next();
  });

  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  app.route('/api', healthRoutes(db));
  app.route('/api', sessionRoutes({ auth, config, db }));

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: { code: 'internal', message: 'Internal server error' } }, 500);
  });

  return Object.assign(app, { auth });
}

export function openApiDocument(app: ReturnType<typeof createApp>) {
  return app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: { title: 'Wägwiiser API', version: '0.1.0' },
  });
}
