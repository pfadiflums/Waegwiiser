import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { requireSession, type AdminEnv } from './access.ts';
import { createAuth, type Auth } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import { createRouter } from './http.ts';
import { MAX_PHOTO_BYTES, PHOTO_WIDTHS } from './photos.ts';
import { adminStufenRoutes } from './routes/admin-stufen.ts';
import { adminUebungenRoutes } from './routes/admin-uebungen.ts';
import { adminUserRoutes } from './routes/admin-users.ts';
import { healthRoutes } from './routes/health.ts';
import { sessionRoutes } from './routes/session.ts';
import { publicStufenRoutes } from './routes/stufen.ts';
import { publicUebungenRoutes } from './routes/uebungen.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PHOTO_FILE = new RegExp(`^[0-9a-f-]{36}-(${PHOTO_WIDTHS.join('|')})\\.webp$`);

export interface AppDeps {
  config: Config;
  db: Db;
}

export function createApp({ config, db }: AppDeps) {
  const auth = createAuth({ config, db });
  const app = createRouter<AdminEnv>();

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

  app.use('/api/*', async (c, next) => {
    if (!SAFE_METHODS.has(c.req.method) && !c.req.path.startsWith('/api/auth/')) {
      if (c.req.header('origin') !== config.webOrigin) {
        return c.json({ error: { code: 'forbidden_origin', message: 'Origin not allowed' } }, 403);
      }
    }
    await next();
  });

  // Every admin route needs a session; what the user may change is decided per route by
  // authorize() (access.ts).
  app.use('/api/admin/*', requireSession(auth, db));
  app.use(
    '/api/admin/leiter/:id/photo',
    bodyLimit({
      maxSize: MAX_PHOTO_BYTES + 256 * 1024, // multipart overhead; the file itself is checked too
      onError: (c) =>
        c.json(
          { error: { code: 'file_too_large', message: 'Das Foto ist zu gross (höchstens 5 MB).' } },
          413,
        ),
    }),
  );

  // Uploaded photos. Names are random and never reused, so they can be cached forever.
  app.get('/files/leiter/:name', async (c) => {
    const name = c.req.param('name');
    if (!PHOTO_FILE.test(name)) return c.notFound();
    try {
      const data = await readFile(join(config.uploadsDir, 'leiter', name));
      return c.body(data, 200, {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
    } catch {
      return c.notFound();
    }
  });

  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));
  const routes = mountRoutes(app, { auth, config, db });

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found' } }, 404));
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: { code: 'internal', message: 'Interner Fehler' } }, 500);
  });

  return Object.assign(routes, { auth });
}

// Chained so the route types add up: the web's RPC client is typed from ApiRoutes.
function mountRoutes(app: OpenAPIHono<AdminEnv>, deps: { auth: Auth; config: Config; db: Db }) {
  return app
    .route('/api', healthRoutes(deps.db))
    .route('/api', sessionRoutes(deps))
    .route('/api', publicStufenRoutes(deps))
    .route('/api', adminStufenRoutes(deps))
    .route('/api', adminUserRoutes(deps))
    .route('/api', publicUebungenRoutes(deps))
    .route('/api', adminUebungenRoutes(deps));
}

/** Every route with its request and response types, for `hc<ApiRoutes>()` in apps/web. */
export type ApiRoutes = ReturnType<typeof mountRoutes>;

export function openApiDocument(app: ReturnType<typeof createApp>) {
  return app.getOpenAPI31Document({
    openapi: '3.1.0',
    info: { title: 'Wägwiiser API', version: '0.1.0' },
  });
}
