// Reads shared by the public and the admin Stufe routes.
import { asc, eq } from 'drizzle-orm';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import { leiter, stufe } from './db/schema.ts';
import { fail } from './http.ts';
import { photoUrls } from './photos.ts';

export const DESCRIPTION_MAX = 2000;
export const PFADINAME_MAX = 40;
export const ROLE_MAX = 40;

export function findStufe(db: Db, slug: string) {
  return db.select().from(stufe).where(eq(stufe.slug, slug)).get() ?? null;
}

export function getStufe(db: Db, slug: string) {
  return findStufe(db, slug) ?? fail(404, 'not_found', 'Diese Stufe gibt es nicht.');
}

export function getLeiter(db: Db, id: number) {
  return (
    db.select().from(leiter).where(eq(leiter.id, id)).get() ??
    fail(404, 'not_found', 'Diesen Eintrag gibt es nicht mehr.')
  );
}

export function listLeiter(db: Db, stufeId: number) {
  return db
    .select()
    .from(leiter)
    .where(eq(leiter.stufeId, stufeId))
    .orderBy(asc(leiter.sortOrder), asc(leiter.id))
    .all();
}

type LeiterRow = typeof leiter.$inferSelect;

/** Public view: no ids, no user data. */
export const publicLeiter = (config: Config, l: LeiterRow) => ({
  pfadiname: l.pfadiname,
  role: l.role,
  photo: photoUrls(config.apiOrigin, l.photoKey),
});

export const adminLeiter = (config: Config, l: LeiterRow) => ({
  id: l.id,
  pfadiname: l.pfadiname,
  role: l.role,
  photo: photoUrls(config.apiOrigin, l.photoKey),
  sortOrder: l.sortOrder,
});

/** Line endings from browsers are \r\n in form fields; store \n only. */
export const normalizeText = (s: string) => s.replace(/\r\n?/g, '\n');
