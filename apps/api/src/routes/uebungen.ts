import { createHash } from 'node:crypto';
import { createRoute, z } from '@hono/zod-openapi';
import { gte } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { uebung } from '../db/schema.ts';
import { createRouter, errorResponse, json } from '../http.ts';
import { renderCalendar } from '../ics.ts';
import { SlugParam } from '../schemas.ts';
import { getStufe } from '../stufen.ts';
import { addDays, todayInZurich } from '../time.ts';
import { PublicUebung, publicUebung, visibleUebungen } from '../uebungen.ts';

/** How far back the feed goes, so calendars don't drop recent Übungen abruptly. */
export const FEED_DAYS_BACK = 60;

const listRoute = createRoute({
  method: 'get',
  path: '/stufen/{slug}/uebungen',
  tags: ['public'],
  summary: 'Upcoming published and cancelled Übungen (never drafts), by date',
  request: {
    params: SlugParam,
    query: z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }),
  },
  responses: {
    200: json(z.array(PublicUebung), 'Übungen'),
    404: errorResponse('Unknown Stufe'),
  },
});

const feedRoute = createRoute({
  method: 'get',
  path: '/stufen/{slug}/kalender.ics',
  tags: ['public'],
  summary: `iCalendar feed: published and cancelled Übungen from ${FEED_DAYS_BACK} days ago on`,
  request: { params: SlugParam },
  responses: {
    200: {
      description: 'Calendar',
      content: { 'text/calendar': { schema: z.string() } },
    },
    304: { description: 'Not modified (If-None-Match)' },
    404: errorResponse('Unknown Stufe'),
  },
});

export function publicUebungenRoutes({ config, db }: { config: Config; db: Db }) {
  return createRouter()
    .openapi(listRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      const rows = visibleUebungen(
        db,
        s.id,
        gte(uebung.date, todayInZurich()),
        c.req.valid('query').limit ?? 100,
      );
      return c.json(rows.map(publicUebung), 200);
    })
    .openapi(feedRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      const since = addDays(todayInZurich(), -FEED_DAYS_BACK);
      const rows = visibleUebungen(db, s.id, gte(uebung.date, since));
      const body = renderCalendar({
        stufe: s,
        webOrigin: config.webOrigin,
        uebungen: rows.map((u) => ({ ...u, status: u.status as 'published' | 'cancelled' })),
      });
      const etag = `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"`;
      const headers = { ETag: etag, 'Cache-Control': 'public, max-age=900' };
      if (c.req.header('if-none-match') === etag) return c.body(null, 304, headers);
      return c.body(body, 200, {
        ...headers,
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `inline; filename="${s.slug}.ics"`,
      });
    });
}
