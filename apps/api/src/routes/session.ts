import { createRoute, z } from '@hono/zod-openapi';
import { asc, eq } from 'drizzle-orm';
import type { Context } from 'hono';
import type { Auth } from '../auth.ts';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { stufe, stufeEditors, user } from '../db/schema.ts';
import { createRouter, ErrorBody, json } from '../http.ts';
import { MIDATA } from '../users.ts';

const Me = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['admin', 'leader']),
    /** The Stufen this user may edit (every Stufe for admins). */
    stufen: z.array(z.object({ slug: z.string(), name: z.string() })),
  })
  .openapi('Me');

const LoginStart = z.object({ url: z.url() }).openapi('LoginStart');

const meRoute = createRoute({
  method: 'get',
  path: '/me',
  tags: ['session'],
  summary: 'The logged-in user',
  responses: { 200: json(Me, 'Logged in'), 401: json(ErrorBody, 'No valid session') },
});

const loginRoute = createRoute({
  method: 'post',
  path: '/login',
  tags: ['session'],
  summary: 'Start the MiData login; the browser then navigates to `url`',
  responses: {
    200: json(LoginStart, 'MiData authorize URL'),
    503: json(ErrorBody, 'MiData is not configured'),
  },
});

const logoutRoute = createRoute({
  method: 'post',
  path: '/logout',
  tags: ['session'],
  summary: 'End the session and clear the cookie',
  responses: { 204: { description: 'Logged out' } },
});

/** Copies Better Auth's Set-Cookie headers (session, OAuth state) onto our response. */
function forwardCookies(c: Context, headers: Headers) {
  for (const cookie of headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true });
}

export function sessionRoutes({ auth, config, db }: { auth: Auth; config: Config; db: Db }) {
  return createRouter()
    .openapi(meRoute, async (c) => {
      const { headers, response } = await auth.api.getSession({
        headers: c.req.raw.headers,
        returnHeaders: true,
      });
      forwardCookies(c, headers);
      const row =
        response &&
        db
          .select({ id: user.id, name: user.name, email: user.email, role: user.role })
          .from(user)
          .where(eq(user.id, response.user.id))
          .get();
      if (!row) {
        return c.json({ error: { code: 'unauthorized', message: 'Not logged in' } }, 401);
      }
      const all = db
        .select({ id: stufe.id, slug: stufe.slug, name: stufe.name })
        .from(stufe)
        .orderBy(asc(stufe.sortOrder))
        .all();
      const editable = new Set(
        db
          .select({ id: stufeEditors.stufeId })
          .from(stufeEditors)
          .where(eq(stufeEditors.userId, row.id))
          .all()
          .map((r) => r.id),
      );
      const stufen = all
        .filter((s) => row.role === 'admin' || editable.has(s.id))
        .map(({ slug, name }) => ({ slug, name }));
      return c.json({ ...row, stufen }, 200);
    })
    .openapi(loginRoute, async (c) => {
      if (!config.midata) {
        return c.json(
          { error: { code: 'login_unavailable', message: 'MiData login is not configured' } },
          503,
        );
      }
      const { headers, response } = await auth.api.signInSocial({
        body: {
          provider: MIDATA,
          callbackURL: `${config.webOrigin}/admin`,
          errorCallbackURL: `${config.webOrigin}/admin/login`,
        },
        headers: c.req.raw.headers,
        returnHeaders: true,
      });
      forwardCookies(c, headers);
      return c.json({ url: response.url ?? '' }, 200);
    })
    .openapi(logoutRoute, async (c) => {
      const { headers } = await auth.api.signOut({
        headers: c.req.raw.headers,
        returnHeaders: true,
      });
      forwardCookies(c, headers);
      return c.body(null, 204);
    });
}
