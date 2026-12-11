import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { account, user } from './db/schema.ts';

export const MIDATA = 'midata';
export const DEV_ADMIN_EMAIL = 'dev-admin@localhost';

export interface Invitation {
  midataId: string;
  email: string;
  name: string;
  role: 'admin' | 'leader';
}

export class InviteConflictError extends Error {}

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
    if (taken) throw new InviteConflictError(`MiData ID ${invitation.midataId} is already invited`);
    if (tx.select({ id: user.id }).from(user).where(eq(user.email, email)).get()) {
      throw new InviteConflictError(`${email} is already used by another user`);
    }
    const userId = randomUUID();
    tx.insert(user)
      .values({ id: userId, name: invitation.name, email, role: invitation.role })
      .run();
    tx.insert(account)
      .values({ id: randomUUID(), userId, providerId: MIDATA, accountId: invitation.midataId })
      .run();
    return userId;
  });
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

/** The local dev admin for the dev login. Has no MiData account. */
export function seedDevAdmin(db: Db) {
  db.insert(user)
    .values({ id: randomUUID(), name: 'Dev-Admin', email: DEV_ADMIN_EMAIL, role: 'admin' })
    .onConflictDoNothing()
    .run();
}
