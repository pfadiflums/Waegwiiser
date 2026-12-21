// The one place that decides who may write what. Every mutating admin route calls authorize().
import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import type { Auth } from './auth.ts';
import type { Db } from './db/client.ts';
import { stufeEditors, user } from './db/schema.ts';
import { fail } from './http.ts';

export interface SessionUser {
  id: string;
  role: 'admin' | 'leader';
  /** Stufen this user is an editor of (admins may edit all Stufen regardless). */
  stufeIds: number[];
}

export type AdminEnv = { Variables: { user: SessionUser } };

/** Rule for a write: only admins, or admins plus the editors of one Stufe. */
export type Rule = { admin: true } | { stufeId: number };

export function can(u: SessionUser, rule: Rule): boolean {
  if (u.role === 'admin') return true;
  return 'stufeId' in rule && u.stufeIds.includes(rule.stufeId);
}

/** 403 unless the rule allows it. */
export function authorize(u: SessionUser, rule: Rule): void {
  if (!can(u, rule)) fail(403, 'forbidden', 'Dafür hast du keine Berechtigung.');
}

/** For /api/admin/*: 401 without a valid session, else puts the user (role, Stufen) on c.var. */
export function requireSession(auth: Auth, db: Db): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    const { headers, response } = await auth.api.getSession({
      headers: c.req.raw.headers,
      returnHeaders: true,
    });
    for (const cookie of headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true });
    const row =
      response &&
      db
        .select({ id: user.id, role: user.role })
        .from(user)
        .where(eq(user.id, response.user.id))
        .get();
    if (!row) fail(401, 'unauthorized', 'Bitte melde dich an.');
    const stufeIds = db
      .select({ id: stufeEditors.stufeId })
      .from(stufeEditors)
      .where(eq(stufeEditors.userId, row.id))
      .all()
      .map((r) => r.id);
    c.set('user', { id: row.id, role: row.role, stufeIds });
    await next();
  };
}
