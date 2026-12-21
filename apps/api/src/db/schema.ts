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
