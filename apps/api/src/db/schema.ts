// Better Auth tables (matching what Better Auth 1.7.30 generates for SQLite) plus our own
// columns on `user`. Better Auth's `account` table doubles as the identities table:
// (providerId, accountId) = (provider, OIDC subject).
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
};

export const user = sqliteTable(
  'user',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
    image: text('image'),
    ...timestamps,
    role: text('role', { enum: ['admin', 'leader'] })
      .notNull()
      .default('leader'),
    status: text('status', { enum: ['invited', 'active'] })
      .notNull()
      .default('invited'),
    lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    check('user_role_check', sql`${t.role} in ('admin', 'leader')`),
    check('user_status_check', sql`${t.status} in ('invited', 'active')`),
  ],
);

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    ...timestamps,
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    providerId: text('provider_id').notNull(),
    accountId: text('account_id').notNull(),
    // Kept for Better Auth's schema, always NULL: no provider tokens are stored.
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    ...timestamps,
  },
  (t) => [
    index('account_user_id_idx').on(t.userId),
    uniqueIndex('account_provider_account_idx').on(t.providerId, t.accountId),
  ],
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ...timestamps,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

// Our tables. Slug, name and colour of a Stufe are fixed (seeded by a migration).
export const stufe = sqliteTable('stufe', {
  id: integer('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  /** "Wölfe": for calendar titles ("Wölfe: Übung") and the feed name. */
  shortName: text('short_name').notNull().default(''),
  color: text('color').notNull(),
  description: text('description').notNull().default(''),
  sortOrder: integer('sort_order').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
});

/** Which Stufen a leader may edit. Admins may edit every Stufe without rows here. */
export const stufeEditors = sqliteTable(
  'stufe_editors',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    stufeId: integer('stufe_id')
      .notNull()
      .references(() => stufe.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.stufeId] })],
);

/** Leitungsteam entries, entered by hand (not linked to users). */
export const leiter = sqliteTable(
  'leiter',
  {
    id: integer('id').primaryKey(),
    stufeId: integer('stufe_id')
      .notNull()
      .references(() => stufe.id, { onDelete: 'cascade' }),
    pfadiname: text('pfadiname').notNull(),
    role: text('role').notNull().default(''),
    /** `leiter/<uuid>`; files are `<uploads>/leiter/<uuid>-<width>.webp`. */
    photoKey: text('photo_key'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [index('leiter_stufe_idx').on(t.stufeId, t.sortOrder)],
);

/**
 * Übungen. `date` (YYYY-MM-DD) and the times (HH:MM) are Europe/Zurich wall-clock values, so
 * 14:00 stays 14:00 across the DST switch; only the .ics feed converts them to UTC.
 */
export const uebung = sqliteTable(
  'uebung',
  {
    id: integer('id').primaryKey(),
    stufeId: integer('stufe_id')
      .notNull()
      .references(() => stufe.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    treffpunkt: text('treffpunkt').notNull().default(''),
    /** End location; empty = same as the Treffpunkt. */
    schluss: text('schluss').notNull().default(''),
    thema: text('thema').notNull().default(''),
    mitnehmen: text('mitnehmen').notNull().default(''),
    beschreibung: text('beschreibung').notNull().default(''),
    status: text('status', { enum: ['draft', 'published', 'cancelled'] })
      .notNull()
      .default('draft'),
    cancelReason: text('cancel_reason'),
    /** iCalendar SEQUENCE: +1 on every change once the Übung is visible. */
    sequence: integer('sequence').notNull().default(0),
    ...timestamps,
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('uebung_stufe_date_idx').on(t.stufeId, t.date),
    check('uebung_status_check', sql`${t.status} in ('draft', 'published', 'cancelled')`),
    check('uebung_times_check', sql`${t.endTime} > ${t.startTime}`),
  ],
);
