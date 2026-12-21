import { createRoute, z } from '@hono/zod-openapi';
import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { createRouter } from '../http.ts';

const Health = z.object({ ok: z.boolean(), db: z.boolean() }).openapi('Health');

const route = createRoute({
  method: 'get',
  path: '/health',
  tags: ['public'],
  summary: 'Liveness and database check',
  responses: {
    200: {
      description: 'API and database are up',
      content: { 'application/json': { schema: Health } },
    },
    503: {
      description: 'Database unreachable',
      content: { 'application/json': { schema: Health } },
    },
  },
});

export function healthRoutes(db: Db) {
  return createRouter().openapi(route, (c) => {
    try {
      db.get(sql`select 1`);
      return c.json({ ok: true, db: true }, 200);
    } catch {
      return c.json({ ok: false, db: false }, 503);
    }
  });
}
