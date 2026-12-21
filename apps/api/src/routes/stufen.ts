import { createRoute } from '@hono/zod-openapi';
import { asc } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { stufe } from '../db/schema.ts';
import { createRouter, errorResponse, json } from '../http.ts';
import { PublicStufe, SlugParam, StufeSummary } from '../schemas.ts';
import { getStufe, listLeiter, publicLeiter } from '../stufen.ts';
import { z } from '@hono/zod-openapi';

const listRoute = createRoute({
  method: 'get',
  path: '/stufen',
  tags: ['public'],
  summary: 'All Stufen in display order',
  responses: { 200: json(z.array(StufeSummary), 'Stufen') },
});

const detailRoute = createRoute({
  method: 'get',
  path: '/stufen/{slug}',
  tags: ['public'],
  summary: 'One Stufe with description and Leitungsteam (no user data)',
  request: { params: SlugParam },
  responses: { 200: json(PublicStufe, 'Stufe'), 404: errorResponse('Unknown Stufe') },
});

export function publicStufenRoutes({ config, db }: { config: Config; db: Db }) {
  return createRouter()
    .openapi(listRoute, (c) => {
      const rows = db
        .select({ slug: stufe.slug, name: stufe.name, color: stufe.color })
        .from(stufe)
        .orderBy(asc(stufe.sortOrder))
        .all();
      return c.json(rows, 200);
    })
    .openapi(detailRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      return c.json(
        {
          slug: s.slug,
          name: s.name,
          color: s.color,
          description: s.description,
          leitungsteam: listLeiter(db, s.id).map((l) => publicLeiter(config, l)),
        },
        200,
      );
    });
}
