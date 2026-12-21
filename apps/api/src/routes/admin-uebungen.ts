import { createRoute, z } from '@hono/zod-openapi';
import { and, asc, desc, eq, gte, inArray, lt, lte, ne } from 'drizzle-orm';
import { authorize, type AdminEnv } from '../access.ts';
import type { Db } from '../db/client.ts';
import { uebung } from '../db/schema.ts';
import { createRouter, errorResponse, fail, json, sessionErrors } from '../http.ts';
import { IdParam, SlugParam } from '../schemas.ts';
import { planSeries, SERIES_MAX, seriesProblem } from '../series.ts';
import { getStufe } from '../stufen.ts';
import { todayInZurich } from '../time.ts';
import {
  AdminUebung,
  adminUebung,
  checkTimes,
  dateField,
  getUebung,
  LIMITS,
  nextSequence,
  timeField,
  uebungFields,
} from '../uebungen.ts';

const f = uebungFields;
const UebungCreate = z
  .strictObject({
    date: f.date,
    startTime: f.startTime,
    endTime: f.endTime,
    treffpunkt: f.treffpunkt.optional(),
    schluss: f.schluss.optional(),
    thema: f.thema.optional(),
    mitnehmen: f.mitnehmen.optional(),
    beschreibung: f.beschreibung.optional(),
  })
  .openapi('UebungCreate');

/** Only the fields that are sent change. */
const UebungPatch = z
  .strictObject({
    date: f.date.optional(),
    startTime: f.startTime.optional(),
    endTime: f.endTime.optional(),
    treffpunkt: f.treffpunkt.optional(),
    schluss: f.schluss.optional(),
    thema: f.thema.optional(),
    mitnehmen: f.mitnehmen.optional(),
    beschreibung: f.beschreibung.optional(),
  })
  .openapi('UebungPatch');

const SeriesInput = z
  .strictObject({
    weekday: z.number().int().min(1).max(7).openapi({ description: 'ISO: 1 = Monday' }),
    interval: z.union([z.literal(1), z.literal(2)]).openapi({ description: 'weeks' }),
    from: dateField,
    to: dateField,
    startTime: timeField,
    endTime: timeField,
    treffpunkt: f.treffpunkt.optional(),
    schluss: f.schluss.optional(),
    mitnehmen: f.mitnehmen.optional(),
    exceptions: z
      .array(z.strictObject({ from: dateField, to: dateField.optional() }))
      .max(50)
      .default([]),
  })
  .openapi('SeriesInput');

const SeriesCreate = SeriesInput.extend({
  /** Dates from the preview the editor removed. */
  skip: z.array(dateField).max(SERIES_MAX).default([]),
}).openapi('SeriesCreate');

const SeriesPreview = z
  .object({
    dates: z.array(z.string()),
    skipped: z.array(z.object({ date: z.string(), reason: z.enum(['exception', 'exists']) })),
  })
  .openapi('SeriesPreview');

const body = <T extends z.ZodType>(schema: T) => ({
  body: { content: { 'application/json': { schema } }, required: true },
});
const notFound = { 404: errorResponse('Unknown Stufe or Übung') };
const conflict = { 409: errorResponse('Not possible in this status') };

const listRoute = createRoute({
  method: 'get',
  path: '/admin/stufen/{slug}/uebungen',
  tags: ['admin'],
  summary: 'Übungen of a Stufe: upcoming (default), past or drafts',
  request: {
    params: SlugParam,
    query: z.object({ filter: z.enum(['upcoming', 'past', 'drafts']).default('upcoming') }),
  },
  responses: { 200: json(z.array(AdminUebung), 'Übungen'), ...sessionErrors, ...notFound },
});

const getRoute = createRoute({
  method: 'get',
  path: '/admin/uebungen/{id}',
  tags: ['admin'],
  summary: 'One Übung, for editing',
  request: { params: IdParam },
  responses: { 200: json(AdminUebung, 'Übung'), ...sessionErrors, ...notFound },
});

const createUebungRoute = createRoute({
  method: 'post',
  path: '/admin/stufen/{slug}/uebungen',
  tags: ['admin'],
  summary: 'Create one Übung as a draft',
  request: { params: SlugParam, ...body(UebungCreate) },
  responses: { 201: json(AdminUebung, 'Created'), ...sessionErrors, ...notFound },
});

const previewRoute = createRoute({
  method: 'post',
  path: '/admin/stufen/{slug}/uebungen/series/preview',
  tags: ['admin'],
  summary: 'The dates a series would create, without saving',
  request: { params: SlugParam, ...body(SeriesInput) },
  responses: {
    200: json(SeriesPreview, 'Planned and skipped dates'),
    422: errorResponse('Impossible series (order, length, more than 60 dates)'),
    ...sessionErrors,
    ...notFound,
  },
});

const seriesRoute = createRoute({
  method: 'post',
  path: '/admin/stufen/{slug}/uebungen/series',
  tags: ['admin'],
  summary: 'Create a series as drafts (the preview minus `skip`)',
  request: { params: SlugParam, ...body(SeriesCreate) },
  responses: {
    201: json(z.array(AdminUebung), 'Created drafts'),
    422: errorResponse('Impossible series'),
    ...sessionErrors,
    ...notFound,
  },
});

const patchRoute = createRoute({
  method: 'patch',
  path: '/admin/uebungen/{id}',
  tags: ['admin'],
  summary: 'Change the fields that are sent; SEQUENCE + 1 once published',
  request: { params: IdParam, ...body(UebungPatch) },
  responses: { 200: json(AdminUebung, 'Updated'), ...sessionErrors, ...notFound },
});

const deleteRoute = createRoute({
  method: 'delete',
  path: '/admin/uebungen/{id}',
  tags: ['admin'],
  summary: 'Delete a draft (published ones are cancelled instead)',
  request: { params: IdParam },
  responses: { 204: { description: 'Deleted' }, ...sessionErrors, ...notFound, ...conflict },
});

const cancelRoute = createRoute({
  method: 'post',
  path: '/admin/uebungen/{id}/cancel',
  tags: ['admin'],
  summary: 'Cancel a published Übung, with an optional reason',
  request: {
    params: IdParam,
    ...body(z.strictObject({ reason: z.string().trim().max(LIMITS.cancelReason).optional() })),
  },
  responses: { 200: json(AdminUebung, 'Cancelled'), ...sessionErrors, ...notFound, ...conflict },
});

const uncancelRoute = createRoute({
  method: 'post',
  path: '/admin/uebungen/{id}/uncancel',
  tags: ['admin'],
  summary: 'Take a cancellation back',
  request: { params: IdParam },
  responses: {
    200: json(AdminUebung, 'Published again'),
    ...sessionErrors,
    ...notFound,
    ...conflict,
  },
});

const publishRoute = createRoute({
  method: 'post',
  path: '/admin/uebungen/publish',
  tags: ['admin'],
  summary: 'Publish drafts; all or nothing',
  request: {
    ...body(z.strictObject({ ids: z.array(z.number().int().positive()).min(1).max(200) })),
  },
  responses: {
    200: json(z.array(AdminUebung), 'Published'),
    ...sessionErrors,
    ...notFound,
    ...conflict,
  },
});

export function adminUebungenRoutes({ db }: { db: Db }) {
  const touch = (userId: string) => ({ updatedAt: new Date(), updatedBy: userId });

  /** The planned dates of a series, or a 422 with a German message. */
  const plan = (stufeId: number, input: z.infer<typeof SeriesInput>) => {
    checkTimes(input.startTime, input.endTime);
    const existing = db
      .select({ date: uebung.date })
      .from(uebung)
      .where(
        and(eq(uebung.stufeId, stufeId), gte(uebung.date, input.from), lte(uebung.date, input.to)),
      )
      .all()
      .map((r) => r.date);
    const result = planSeries({ ...input, existing });
    const problem = seriesProblem(input, result.dates.length);
    if (problem) fail(422, 'invalid_series', problem);
    return result;
  };

  return createRouter<AdminEnv>()
    .openapi(listRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(c.get('user'), { stufeId: s.id });
      const today = todayInZurich();
      const filter = c.req.valid('query').filter;
      const where =
        filter === 'drafts'
          ? eq(uebung.status, 'draft')
          : and(
              ne(uebung.status, 'draft'),
              filter === 'past' ? lt(uebung.date, today) : gte(uebung.date, today),
            );
      const order =
        filter === 'past'
          ? [desc(uebung.date), desc(uebung.startTime)]
          : [asc(uebung.date), asc(uebung.startTime)];
      const rows = db
        .select()
        .from(uebung)
        .where(and(eq(uebung.stufeId, s.id), where))
        .orderBy(...order)
        .all();
      return c.json(rows.map(adminUebung), 200);
    })
    .openapi(getRoute, (c) => {
      const row = getUebung(db, c.req.valid('param').id);
      authorize(c.get('user'), { stufeId: row.stufeId });
      return c.json(adminUebung(row), 200);
    })
    .openapi(createUebungRoute, (c) => {
      const u = c.get('user');
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(u, { stufeId: s.id });
      const input = c.req.valid('json');
      checkTimes(input.startTime, input.endTime);
      const row = db
        .insert(uebung)
        .values({ ...input, stufeId: s.id, updatedBy: u.id })
        .returning()
        .get();
      return c.json(adminUebung(row), 201);
    })
    .openapi(previewRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(c.get('user'), { stufeId: s.id });
      return c.json(plan(s.id, c.req.valid('json')), 200);
    })
    .openapi(seriesRoute, (c) => {
      const u = c.get('user');
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(u, { stufeId: s.id });
      const input = c.req.valid('json');
      const skip = new Set(input.skip);
      const dates = plan(s.id, input).dates.filter((d) => !skip.has(d));
      if (dates.length === 0) fail(422, 'invalid_series', 'Es sind keine Daten ausgewählt.');
      const rows = db.transaction((tx) =>
        dates.map((date) =>
          tx
            .insert(uebung)
            .values({
              stufeId: s.id,
              date,
              startTime: input.startTime,
              endTime: input.endTime,
              treffpunkt: input.treffpunkt ?? '',
              schluss: input.schluss ?? '',
              mitnehmen: input.mitnehmen ?? '',
              updatedBy: u.id,
            })
            .returning()
            .get(),
        ),
      );
      return c.json(rows.map(adminUebung), 201);
    })
    .openapi(patchRoute, (c) => {
      const u = c.get('user');
      const row = getUebung(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      const patch = Object.fromEntries(
        Object.entries(c.req.valid('json')).filter(([, v]) => v !== undefined),
      );
      if (Object.keys(patch).length === 0) return c.json(adminUebung(row), 200);
      checkTimes(patch.startTime ?? row.startTime, patch.endTime ?? row.endTime);
      const updated = db
        .update(uebung)
        .set({ ...patch, sequence: nextSequence(row), ...touch(u.id) })
        .where(eq(uebung.id, row.id))
        .returning()
        .get();
      return c.json(adminUebung(updated), 200);
    })
    .openapi(deleteRoute, (c) => {
      const row = getUebung(db, c.req.valid('param').id);
      authorize(c.get('user'), { stufeId: row.stufeId });
      if (row.status !== 'draft') {
        fail(409, 'not_draft', 'Publizierte Übungen werden abgesagt, nicht gelöscht.');
      }
      db.delete(uebung).where(eq(uebung.id, row.id)).run();
      return c.body(null, 204);
    })
    .openapi(cancelRoute, (c) => {
      const u = c.get('user');
      const row = getUebung(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      if (row.status !== 'published') {
        fail(
          409,
          'not_published',
          row.status === 'draft'
            ? 'Entwürfe kannst du löschen; absagen geht nur bei publizierten Übungen.'
            : 'Diese Übung ist schon abgesagt.',
        );
      }
      const updated = db
        .update(uebung)
        .set({
          status: 'cancelled',
          cancelReason: c.req.valid('json').reason || null,
          sequence: nextSequence(row),
          ...touch(u.id),
        })
        .where(eq(uebung.id, row.id))
        .returning()
        .get();
      return c.json(adminUebung(updated), 200);
    })
    .openapi(uncancelRoute, (c) => {
      const u = c.get('user');
      const row = getUebung(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      if (row.status !== 'cancelled') fail(409, 'not_cancelled', 'Diese Übung ist nicht abgesagt.');
      const updated = db
        .update(uebung)
        .set({
          status: 'published',
          cancelReason: null,
          sequence: nextSequence(row),
          ...touch(u.id),
        })
        .where(eq(uebung.id, row.id))
        .returning()
        .get();
      return c.json(adminUebung(updated), 200);
    })
    .openapi(publishRoute, (c) => {
      const u = c.get('user');
      const ids = [...new Set(c.req.valid('json').ids)];
      const rows = db.select().from(uebung).where(inArray(uebung.id, ids)).all();
      if (rows.length !== ids.length) fail(404, 'not_found', 'Einige Übungen gibt es nicht mehr.');
      for (const row of rows) authorize(u, { stufeId: row.stufeId });
      if (rows.some((r) => r.status !== 'draft')) {
        fail(409, 'not_draft', 'Nur Entwürfe können publiziert werden. Bitte lade die Liste neu.');
      }
      const published = db.transaction((tx) =>
        rows.map((row) =>
          tx
            .update(uebung)
            .set({ status: 'published', ...touch(u.id) })
            .where(eq(uebung.id, row.id))
            .returning()
            .get(),
        ),
      );
      published.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
      return c.json(published.map(adminUebung), 200);
    });
}
