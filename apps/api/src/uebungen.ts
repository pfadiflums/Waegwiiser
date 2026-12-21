// Übungen: validation, views and the rules shared by the public and the admin routes.
import { z } from '@hono/zod-openapi';
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { uebung } from './db/schema.ts';
import { fail } from './http.ts';
import { isDate } from './time.ts';

export type UebungRow = typeof uebung.$inferSelect;

export const LIMITS = {
  treffpunkt: 100,
  schluss: 100,
  thema: 80,
  mitnehmen: 500,
  beschreibung: 2000,
  cancelReason: 200,
} as const;

export const dateField = z
  .string()
  .refine(isDate, 'Datum im Format JJJJ-MM-TT')
  .openapi({ example: '2027-01-09' });
export const timeField = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Zeit im Format HH:MM')
  .openapi({ example: '14:00' });
const text = (max: number) => z.string().trim().max(max);

/** Every field an editor can set (status changes have their own endpoints). */
export const uebungFields = {
  date: dateField,
  startTime: timeField,
  endTime: timeField,
  treffpunkt: text(LIMITS.treffpunkt),
  schluss: text(LIMITS.schluss),
  thema: text(LIMITS.thema),
  mitnehmen: text(LIMITS.mitnehmen),
  beschreibung: text(LIMITS.beschreibung),
};

export const PublicUebung = z
  .object({
    date: z.string(),
    startTime: z.string(),
    endTime: z.string(),
    treffpunkt: z.string(),
    schluss: z.string(),
    thema: z.string(),
    mitnehmen: z.string(),
    beschreibung: z.string(),
    cancelled: z.boolean(),
    cancelReason: z.string().nullable(),
  })
  .openapi('PublicUebung');

export const AdminUebung = PublicUebung.omit({ cancelled: true })
  .extend({
    id: z.number().int(),
    status: z.enum(['draft', 'published', 'cancelled']),
    sequence: z.number().int(),
    updatedAt: z.string(),
  })
  .openapi('AdminUebung');

const common = (u: UebungRow) => ({
  date: u.date,
  startTime: u.startTime,
  endTime: u.endTime,
  treffpunkt: u.treffpunkt,
  schluss: u.schluss,
  thema: u.thema,
  mitnehmen: u.mitnehmen,
  beschreibung: u.beschreibung,
  cancelReason: u.cancelReason,
});

/** Public view: no ids, no editor data. */
export const publicUebung = (u: UebungRow) => ({
  ...common(u),
  cancelled: u.status === 'cancelled',
});

export const adminUebung = (u: UebungRow) => ({
  ...common(u),
  id: u.id,
  status: u.status,
  sequence: u.sequence,
  updatedAt: u.updatedAt.toISOString(),
});

export const checkTimes = (startTime: string, endTime: string) => {
  if (endTime <= startTime) fail(400, 'invalid_times', 'Das Ende muss nach dem Beginn liegen.');
};

/** Calendars only apply a change with a higher SEQUENCE; drafts were never published. */
export const nextSequence = (u: UebungRow) => (u.status === 'draft' ? u.sequence : u.sequence + 1);

export function getUebung(db: Db, id: number) {
  return (
    db.select().from(uebung).where(eq(uebung.id, id)).get() ??
    fail(404, 'not_found', 'Diese Übung gibt es nicht mehr.')
  );
}

/** Published and cancelled Übungen of a Stufe matching `where`, by date and time. */
export function visibleUebungen(db: Db, stufeId: number, where: SQL | undefined, limit?: number) {
  const query = db
    .select()
    .from(uebung)
    .where(
      and(eq(uebung.stufeId, stufeId), inArray(uebung.status, ['published', 'cancelled']), where),
    )
    .orderBy(asc(uebung.date), asc(uebung.startTime));
  return limit ? query.limit(limit).all() : query.all();
}
