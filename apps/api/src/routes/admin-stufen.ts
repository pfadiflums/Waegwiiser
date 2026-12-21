import { createRoute, z } from '@hono/zod-openapi';
import { and, asc, eq, max } from 'drizzle-orm';
import { authorize, can, type AdminEnv } from '../access.ts';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { leiter, stufe } from '../db/schema.ts';
import { createRouter, errorResponse, fail, json, sessionErrors } from '../http.ts';
import { deletePhoto, MAX_PHOTO_BYTES, processLeiterPhoto, storeLeiterPhoto } from '../photos.ts';
import {
  AdminLeiter,
  AdminStufe,
  AdminStufeDetail,
  IdParam,
  LeiterCreate,
  LeiterOrder,
  LeiterPatch,
  SlugParam,
  StufePatch,
} from '../schemas.ts';
import { adminLeiter, getLeiter, getStufe, listLeiter, normalizeText } from '../stufen.ts';

const notFound = { 404: errorResponse('Unknown Stufe or entry') };
const body = <T extends z.ZodType>(schema: T) => ({
  body: { content: { 'application/json': { schema } }, required: true },
});

const listRoute = createRoute({
  method: 'get',
  path: '/admin/stufen',
  tags: ['admin'],
  summary: 'The Stufen the caller may edit (all for admins)',
  responses: { 200: json(z.array(AdminStufe), 'Stufen'), ...sessionErrors },
});

const detailRoute = createRoute({
  method: 'get',
  path: '/admin/stufen/{slug}',
  tags: ['admin'],
  summary: 'A Stufe with its Leitungsteam, for editing',
  request: { params: SlugParam },
  responses: { 200: json(AdminStufeDetail, 'Stufe'), ...sessionErrors, ...notFound },
});

const patchStufeRoute = createRoute({
  method: 'patch',
  path: '/admin/stufen/{slug}',
  tags: ['admin'],
  summary: 'Change the fields that are sent (only the description is editable)',
  request: { params: SlugParam, ...body(StufePatch) },
  responses: { 200: json(AdminStufe, 'Updated'), ...sessionErrors, ...notFound },
});

const createLeiterRoute = createRoute({
  method: 'post',
  path: '/admin/stufen/{slug}/leiter',
  tags: ['admin'],
  summary: 'Add a Leitungsteam entry at the end',
  request: { params: SlugParam, ...body(LeiterCreate) },
  responses: { 201: json(AdminLeiter, 'Created'), ...sessionErrors, ...notFound },
});

const orderRoute = createRoute({
  method: 'put',
  path: '/admin/stufen/{slug}/leiter/order',
  tags: ['admin'],
  summary: 'Set the order; ids must be exactly the Stufe’s entries',
  request: { params: SlugParam, ...body(LeiterOrder) },
  responses: {
    200: json(z.array(AdminLeiter), 'New order'),
    400: errorResponse('Not exactly the Stufe’s entries'),
    ...sessionErrors,
    ...notFound,
  },
});

const patchLeiterRoute = createRoute({
  method: 'patch',
  path: '/admin/leiter/{id}',
  tags: ['admin'],
  summary: 'Change the fields that are sent',
  request: { params: IdParam, ...body(LeiterPatch) },
  responses: { 200: json(AdminLeiter, 'Updated'), ...sessionErrors, ...notFound },
});

const deleteLeiterRoute = createRoute({
  method: 'delete',
  path: '/admin/leiter/{id}',
  tags: ['admin'],
  summary: 'Delete an entry and its photo',
  request: { params: IdParam },
  responses: { 204: { description: 'Deleted' }, ...sessionErrors, ...notFound },
});

const putPhotoRoute = createRoute({
  method: 'put',
  path: '/admin/leiter/{id}/photo',
  tags: ['admin'],
  summary: 'Upload or replace the photo (JPEG, PNG or WebP, max. 5 MB)',
  request: {
    params: IdParam,
    body: {
      required: true,
      content: {
        'multipart/form-data': {
          schema: z.object({
            // Checked in the handler: z.instanceof(File) would type the field as Node's File
            // in the web's RPC types, which a browser File does not satisfy.
            file: z.any().openapi({ type: 'string', format: 'binary' }),
          }),
        },
      },
    },
  },
  responses: {
    200: json(AdminLeiter, 'Updated'),
    413: errorResponse('File too large'),
    415: errorResponse('Not a JPEG, PNG or WebP image'),
    ...sessionErrors,
    ...notFound,
  },
});

const deletePhotoRoute = createRoute({
  method: 'delete',
  path: '/admin/leiter/{id}/photo',
  tags: ['admin'],
  summary: 'Remove the photo',
  request: { params: IdParam },
  responses: { 200: json(AdminLeiter, 'Updated'), ...sessionErrors, ...notFound },
});

export function adminStufenRoutes({ config, db }: { config: Config; db: Db }) {
  const view = (row: typeof stufe.$inferSelect) => ({
    slug: row.slug,
    name: row.name,
    color: row.color,
    description: row.description,
  });
  const leiterView = (row: typeof leiter.$inferSelect) => adminLeiter(config, row);
  const touch = (userId: string) => ({ updatedAt: new Date(), updatedBy: userId });

  return createRouter<AdminEnv>()
    .openapi(listRoute, (c) => {
      const u = c.get('user');
      const rows = db.select().from(stufe).orderBy(asc(stufe.sortOrder)).all();
      return c.json(rows.filter((s) => can(u, { stufeId: s.id })).map(view), 200);
    })
    .openapi(detailRoute, (c) => {
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(c.get('user'), { stufeId: s.id });
      return c.json({ ...view(s), leiter: listLeiter(db, s.id).map(leiterView) }, 200);
    })
    .openapi(patchStufeRoute, (c) => {
      const u = c.get('user');
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(u, { stufeId: s.id });
      const patch = c.req.valid('json');
      if (patch.description === undefined) return c.json(view(s), 200);
      const updated = db
        .update(stufe)
        .set({ description: normalizeText(patch.description), ...touch(u.id) })
        .where(eq(stufe.id, s.id))
        .returning()
        .get();
      return c.json(view(updated), 200);
    })
    .openapi(createLeiterRoute, (c) => {
      const u = c.get('user');
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(u, { stufeId: s.id });
      const input = c.req.valid('json');
      const last = db
        .select({ value: max(leiter.sortOrder) })
        .from(leiter)
        .where(eq(leiter.stufeId, s.id))
        .get();
      const row = db
        .insert(leiter)
        .values({
          stufeId: s.id,
          pfadiname: input.pfadiname,
          role: input.role ?? '',
          sortOrder: (last?.value ?? 0) + 1,
          updatedBy: u.id,
        })
        .returning()
        .get();
      return c.json(leiterView(row), 201);
    })
    .openapi(orderRoute, (c) => {
      const u = c.get('user');
      const s = getStufe(db, c.req.valid('param').slug);
      authorize(u, { stufeId: s.id });
      const { ids } = c.req.valid('json');
      const current = listLeiter(db, s.id).map((l) => l.id);
      const same =
        ids.length === current.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => current.includes(id));
      if (!same) {
        fail(400, 'invalid_order', 'Die Liste hat sich geändert. Bitte lade die Seite neu.');
      }
      db.transaction((tx) => {
        ids.forEach((id, index) =>
          tx
            .update(leiter)
            .set({ sortOrder: index + 1, ...touch(u.id) })
            .where(and(eq(leiter.id, id), eq(leiter.stufeId, s.id)))
            .run(),
        );
      });
      return c.json(listLeiter(db, s.id).map(leiterView), 200);
    })
    .openapi(patchLeiterRoute, (c) => {
      const u = c.get('user');
      const row = getLeiter(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      const patch = c.req.valid('json');
      const changes = {
        ...(patch.pfadiname !== undefined && { pfadiname: patch.pfadiname }),
        ...(patch.role !== undefined && { role: patch.role }),
      };
      if (Object.keys(changes).length === 0) return c.json(leiterView(row), 200);
      const updated = db
        .update(leiter)
        .set({ ...changes, ...touch(u.id) })
        .where(eq(leiter.id, row.id))
        .returning()
        .get();
      return c.json(leiterView(updated), 200);
    })
    .openapi(deleteLeiterRoute, async (c) => {
      const row = getLeiter(db, c.req.valid('param').id);
      authorize(c.get('user'), { stufeId: row.stufeId });
      db.delete(leiter).where(eq(leiter.id, row.id)).run();
      await deletePhoto(config.uploadsDir, row.photoKey);
      return c.body(null, 204);
    })
    .openapi(putPhotoRoute, async (c) => {
      const u = c.get('user');
      const row = getLeiter(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      const { file } = c.req.valid('form');
      if (!(file instanceof File)) {
        fail(400, 'invalid_request', 'Bitte ein Foto auswählen.');
      }
      if (file.size > MAX_PHOTO_BYTES) {
        fail(413, 'file_too_large', 'Das Foto ist zu gross (höchstens 5 MB).');
      }
      const files = await processLeiterPhoto(new Uint8Array(await file.arrayBuffer()));
      const key = await storeLeiterPhoto(config.uploadsDir, files);
      const updated = db
        .update(leiter)
        .set({ photoKey: key, ...touch(u.id) })
        .where(eq(leiter.id, row.id))
        .returning()
        .get();
      await deletePhoto(config.uploadsDir, row.photoKey);
      return c.json(leiterView(updated), 200);
    })
    .openapi(deletePhotoRoute, async (c) => {
      const u = c.get('user');
      const row = getLeiter(db, c.req.valid('param').id);
      authorize(u, { stufeId: row.stufeId });
      const updated = db
        .update(leiter)
        .set({ photoKey: null, ...touch(u.id) })
        .where(eq(leiter.id, row.id))
        .returning()
        .get();
      await deletePhoto(config.uploadsDir, row.photoKey);
      return c.json(leiterView(updated), 200);
    });
}
