import { createRoute, z } from '@hono/zod-openapi';
import { authorize, type AdminEnv } from '../access.ts';
import type { Db } from '../db/client.ts';
import { createRouter, errorResponse, fail, json, sessionErrors } from '../http.ts';

import { inviteUser, listUsers, revokeUser, setUserStufen, UserError } from '../users.ts';

const ADMIN = { admin: true } as const;

const User = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['admin', 'leader']),
    status: z.enum(['invited', 'active']),
    midataId: z.string().nullable(),
    stufen: z.array(z.string()),
    lastLoginAt: z.string().nullable(),
  })
  .openapi('User');

const stufen = z.array(z.string()).max(10);

const Invite = z
  .strictObject({
    midataId: z
      .string()
      .trim()
      .regex(/^\d{1,12}$/, 'MiData-ID: nur Ziffern'),
    email: z.email(),
    name: z.string().trim().min(1).max(80),
    admin: z.boolean(),
    stufen,
  })
  .openapi('Invite');

const UserIdParam = z.object({
  id: z.string().openapi({ param: { name: 'id', in: 'path' } }),
});

const jsonBody = <T extends z.ZodType>(schema: T) => ({
  body: { content: { 'application/json': { schema } }, required: true },
});

const listRoute = createRoute({
  method: 'get',
  path: '/admin/users',
  tags: ['admin'],
  summary: 'All users (admin only)',
  responses: { 200: json(z.array(User), 'Users'), ...sessionErrors },
});

const inviteRoute = createRoute({
  method: 'post',
  path: '/admin/users',
  tags: ['admin'],
  summary: 'Invite a user by MiData ID (same logic as scripts/invite.ts)',
  request: jsonBody(Invite),
  responses: {
    201: json(User, 'Invited'),
    400: errorResponse('Invalid input or unknown Stufe'),
    409: errorResponse('MiData ID or e-mail already used'),
    ...sessionErrors,
  },
});

const stufenRoute = createRoute({
  method: 'put',
  path: '/admin/users/{id}/stufen',
  tags: ['admin'],
  summary: 'Replace the Stufen a user may edit',
  request: { params: UserIdParam, ...jsonBody(z.strictObject({ stufen })) },
  responses: {
    200: json(User, 'Updated'),
    404: errorResponse('Unknown user'),
    ...sessionErrors,
  },
});

const revokeRoute = createRoute({
  method: 'delete',
  path: '/admin/users/{id}',
  tags: ['admin'],
  summary: 'Revoke access: deletes the user and ends all their sessions',
  request: { params: UserIdParam },
  responses: {
    204: { description: 'Revoked' },
    404: errorResponse('Unknown user'),
    409: errorResponse('Yourself or the last admin'),
    ...sessionErrors,
  },
});

const STATUS = {
  conflict: 409,
  unknown_stufe: 400,
  not_found: 404,
  last_admin: 409,
  self: 409,
} as const;

/** Maps the shared user logic's refusals to HTTP errors. */
function run<T>(action: () => T): T {
  try {
    return action();
  } catch (err) {
    if (err instanceof UserError) fail(STATUS[err.code], err.code, err.message);
    throw err;
  }
}

const findUser = (db: Db, id: string) =>
  listUsers(db).find((u) => u.id === id) ??
  fail(404, 'not_found', 'Diese Person gibt es nicht mehr.');

export function adminUserRoutes({ db }: { db: Db }) {
  return createRouter<AdminEnv>()
    .openapi(listRoute, (c) => {
      authorize(c.get('user'), ADMIN);
      return c.json(listUsers(db), 200);
    })
    .openapi(inviteRoute, (c) => {
      authorize(c.get('user'), ADMIN);
      const input = c.req.valid('json');
      const id = run(() =>
        inviteUser(db, {
          midataId: input.midataId,
          email: input.email,
          name: input.name,
          role: input.admin ? 'admin' : 'leader',
          stufen: input.stufen,
        }),
      );
      return c.json(findUser(db, id), 201);
    })
    .openapi(stufenRoute, (c) => {
      authorize(c.get('user'), ADMIN);
      const { id } = c.req.valid('param');
      run(() => setUserStufen(db, id, c.req.valid('json').stufen));
      return c.json(findUser(db, id), 200);
    })
    .openapi(revokeRoute, (c) => {
      const u = c.get('user');
      authorize(u, ADMIN);
      run(() => revokeUser(db, c.req.valid('param').id, u.id));
      return c.body(null, 204);
    });
}
