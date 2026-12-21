import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db/client.ts';
import { InviteConflictError, inviteUser, revokeUser, seedAdmin } from '../src/users.ts';
import { count } from './helpers.ts';

const rows = (db: ReturnType<typeof openDb>) =>
  db.$client
    .prepare(
      'select u.email, u.role, u.status, a.provider_id, a.account_id from user u join account a on a.user_id = u.id order by u.email',
    )
    .all();

test('an invitation is a user plus a MiData account without tokens', () => {
  const db = openDb(':memory:');
  inviteUser(db, { midataId: '42', email: ' Fuchs@Example.ch ', name: 'Fuchs', role: 'leader' });
  assert.deepEqual(rows(db), [
    {
      email: 'fuchs@example.ch',
      role: 'leader',
      status: 'invited',
      provider_id: 'midata',
      account_id: '42',
    },
  ]);
});

test('a MiData ID or e-mail can only be invited once', () => {
  const db = openDb(':memory:');
  inviteUser(db, { midataId: '42', email: 'a@example.ch', name: 'A', role: 'leader' });
  assert.throws(
    () => inviteUser(db, { midataId: '42', email: 'b@example.ch', name: 'B', role: 'leader' }),
    InviteConflictError,
  );
  assert.throws(
    () => inviteUser(db, { midataId: '43', email: 'A@example.ch', name: 'B', role: 'leader' }),
    InviteConflictError,
  );
  assert.equal(count(db, 'user'), 1);
});

test('the admin seed is idempotent and promotes an existing user', () => {
  const db = openDb(':memory:');
  const admin = { midataId: '1', email: 'admin@example.ch', name: 'Admin' };
  seedAdmin(db, admin);
  seedAdmin(db, admin);
  assert.deepEqual(rows(db), [
    {
      email: 'admin@example.ch',
      role: 'admin',
      status: 'invited',
      provider_id: 'midata',
      account_id: '1',
    },
  ]);

  const other = openDb(':memory:');
  inviteUser(other, { midataId: '1', email: 'x@example.ch', name: 'X', role: 'leader' });
  seedAdmin(other, admin);
  assert.equal(count(other, 'user'), 1);
  assert.equal(rows(other)[0] && (rows(other)[0] as { role: string }).role, 'admin');
});

test('the invite CLI creates a user and refuses duplicates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'waegwiiser-'));
  const script = fileURLToPath(new URL('../scripts/invite.ts', import.meta.url));
  const env = { ...process.env, DATABASE_PATH: join(dir, 'test.db') };
  const args = [
    '--midata-id',
    '42',
    '--email',
    'fuchs@example.ch',
    '--name',
    'Fuchs',
    '--admin',
    '--stufe',
    'woelfe',
  ];
  try {
    const out = execFileSync(process.execPath, [script, ...args], { env, encoding: 'utf8' });
    assert.match(out, /Invited Fuchs <fuchs@example.ch> as admin/);
    assert.throws(() => execFileSync(process.execPath, [script, ...args], { env, stdio: 'pipe' }));
    assert.throws(
      () => execFileSync(process.execPath, [script, '--midata-id', 'x'], { env, stdio: 'pipe' }),
      (err: { status: number }) => err.status === 2,
    );
    const db = openDb(env.DATABASE_PATH);
    assert.deepEqual(rows(db), [
      {
        email: 'fuchs@example.ch',
        role: 'admin',
        status: 'invited',
        provider_id: 'midata',
        account_id: '42',
      },
    ]);
    assert.deepEqual(
      db.$client
        .prepare('select s.slug from stufe_editors e join stufe s on s.id = e.stufe_id')
        .all(),
      [{ slug: 'woelfe' }],
    );
    db.$client.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the last admin cannot be revoked, even by someone else', () => {
  const db = openDb(':memory:');
  const adminId = inviteUser(db, {
    midataId: '1',
    email: 'a@example.ch',
    name: 'A',
    role: 'admin',
  });
  assert.throws(() => revokeUser(db, adminId, 'another-user'), /letzte Admin-Person/);
  inviteUser(db, { midataId: '2', email: 'b@example.ch', name: 'B', role: 'admin' });
  revokeUser(db, adminId, 'another-user');
  assert.equal(count(db, 'user'), 1);
});
