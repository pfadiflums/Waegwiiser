import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { account, session, stufe, stufeEditors, user } from './db/schema.ts';

export const MIDATA = 'midata';
export const DEV_ADMIN_EMAIL = 'dev-admin@localhost';
/** Dev login only: one leader per Stufe, e.g. dev-woelfe@localhost edits the Wölfe. */
export const devLeaderEmail = (slug: string) => `dev-${slug}@localhost`;

export interface Invitation {
  midataId: string;
  email: string;
  name: string;
  role: 'admin' | 'leader';
  /** Slugs of the Stufen the user may edit. */
  stufen?: string[];
}

/** A user-facing refusal (German message); the API maps it to 4xx, the CLI prints it. */
export class UserError extends Error {
  readonly code: 'conflict' | 'unknown_stufe' | 'not_found' | 'last_admin' | 'self';
  constructor(code: UserError['code'], message: string) {
    super(message);
    this.code = code;
  }
}
/** Kept for callers that only care about duplicates. */
export class InviteConflictError extends UserError {
  constructor(message: string) {
    super('conflict', message);
  }
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

function stufeIdsFor(tx: Tx, slugs: string[]) {
  const unique = [...new Set(slugs)];
  if (unique.length === 0) return [];
  const rows = tx
    .select({ id: stufe.id, slug: stufe.slug })
    .from(stufe)
    .where(inArray(stufe.slug, unique))
    .all();
  const missing = unique.filter((s) => !rows.some((r) => r.slug === s));
  if (missing.length)
    throw new UserError('unknown_stufe', `Unbekannte Stufe: ${missing.join(', ')}`);
  return rows.map((r) => r.id);
}

function writeEditors(tx: Tx, userId: string, stufeIds: number[]) {
  tx.delete(stufeEditors).where(eq(stufeEditors.userId, userId)).run();
  for (const stufeId of stufeIds) tx.insert(stufeEditors).values({ userId, stufeId }).run();
}

/**
 * Invitation = a user plus a MiData account without tokens. Better Auth finds the account by
 * (provider, sub) at the first login; nobody else can get a session.
 */
export function inviteUser(db: Db, invitation: Invitation) {
  const email = invitation.email.trim().toLowerCase();
  return db.transaction((tx) => {
    const taken = tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.providerId, MIDATA), eq(account.accountId, invitation.midataId)))
      .get();
    if (taken) {
      throw new InviteConflictError(`Die MiData-ID ${invitation.midataId} ist schon eingeladen.`);
    }
    if (tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get()) {
      throw new InviteConflictError(`Die E-Mail-Adresse ${email} wird schon verwendet.`);
    }
    const stufeIds = stufeIdsFor(tx, invitation.stufen ?? []);
    const userId = randomUUID();
    tx.insert(user)
      .values({ id: userId, name: invitation.name, email, role: invitation.role })
      .run();
    tx.insert(account)
      .values({ id: randomUUID(), userId, providerId: MIDATA, accountId: invitation.midataId })
      .run();
    writeEditors(tx, userId, stufeIds);
    return userId;
  });
}

/** Replaces the Stufen a user may edit. */
export function setUserStufen(db: Db, userId: string, slugs: string[]) {
  db.transaction((tx) => {
    if (!tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).get()) {
      throw new UserError('not_found', 'Diese Person gibt es nicht mehr.');
    }
    writeEditors(tx, userId, stufeIdsFor(tx, slugs));
  });
}

/**
 * Revokes access: deletes the user with their MiData account, Stufen and every session, so
 * an open admin tab is logged out at its next request. They can be invited again later.
 */
export function revokeUser(db: Db, userId: string, actorId: string) {
  db.transaction((tx) => {
    const target = tx.select({ role: user.role }).from(user).where(eq(user.id, userId)).get();
    if (!target) throw new UserError('not_found', 'Diese Person gibt es nicht mehr.');
    if (userId === actorId) {
      throw new UserError('self', 'Du kannst dir den Zugang nicht selbst entziehen.');
    }
    if (target.role === 'admin') {
      const admins = tx.select({ id: user.id }).from(user).where(eq(user.role, 'admin')).all();
      if (admins.length <= 1) {
        throw new UserError('last_admin', 'Die letzte Admin-Person kann nicht entfernt werden.');
      }
    }
    // Explicit, although the foreign keys cascade: ending the sessions is the point.
    tx.delete(session).where(eq(session.userId, userId)).run();
    tx.delete(user).where(eq(user.id, userId)).run();
  });
}

export function listUsers(db: Db) {
  const rows = db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      midataId: account.accountId,
    })
    .from(user)
    .leftJoin(account, and(eq(account.userId, user.id), eq(account.providerId, MIDATA)))
    .orderBy(asc(user.name))
    .all();
  const editors = db
    .select({ userId: stufeEditors.userId, slug: stufe.slug })
    .from(stufeEditors)
    .innerJoin(stufe, eq(stufe.id, stufeEditors.stufeId))
    .orderBy(asc(stufe.sortOrder))
    .all();
  return rows.map((r) => ({
    ...r,
    lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
    stufen: editors.filter((e) => e.userId === r.id).map((e) => e.slug),
  }));
}

/** Makes sure the admin from the environment exists and is an admin. Safe to run on every start. */
export function seedAdmin(db: Db, admin: { midataId: string; email: string; name: string }) {
  const email = admin.email.toLowerCase();
  db.transaction((tx) => {
    const linked = tx
      .select({ userId: account.userId })
      .from(account)
      .where(and(eq(account.providerId, MIDATA), eq(account.accountId, admin.midataId)))
      .get();
    if (linked) {
      tx.update(user).set({ role: 'admin' }).where(eq(user.id, linked.userId)).run();
      return;
    }
    const existing = tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get();
    const userId = existing?.id ?? randomUUID();
    if (existing) {
      tx.update(user).set({ role: 'admin' }).where(eq(user.id, userId)).run();
    } else {
      tx.insert(user).values({ id: userId, name: admin.name, email, role: 'admin' }).run();
    }
    tx.insert(account)
      .values({ id: randomUUID(), userId, providerId: MIDATA, accountId: admin.midataId })
      .run();
  });
}

/** Dev login users: the admin plus one leader per Stufe. None has a MiData account. */
export function seedDevUsers(db: Db) {
  db.transaction((tx) => {
    tx.insert(user)
      .values({ id: randomUUID(), name: 'Dev-Admin', email: DEV_ADMIN_EMAIL, role: 'admin' })
      .onConflictDoNothing()
      .run();
    for (const s of tx.select().from(stufe).all()) {
      const email = devLeaderEmail(s.slug);
      if (tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get()) continue;
      const userId = randomUUID();
      tx.insert(user)
        .values({ id: userId, name: `Dev-Leitung ${s.name}`, email })
        .run();
      tx.insert(stufeEditors).values({ userId, stufeId: s.id }).run();
    }
  });
}
