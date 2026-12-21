import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import type { Auth } from '../auth.ts';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { user } from '../db/schema.ts';
import { MIDATA } from '../users.ts';

const ErrorBody = z
  .object({ error: z.object({ code: z.string(), message: z.string() }) })
  .openapi('Error');

const Me = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(['admin', 'leader']),
  })
  .openapi('Me');

const LoginStart = z.object({ url: z.url() }).openapi('LoginStart');

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
});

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
  return new OpenAPIHono()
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
      return c.json(row, 200);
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
