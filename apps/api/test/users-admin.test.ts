import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN, count, setupWithUsers } from './helpers.ts';

const invite = {
  midataId: '4242',
  email: 'Neu@Example.ch',
  name: 'Neu',
  admin: false,
  stufen: ['woelfe'],
};

test('an admin invites a user with Stufen and changes them', async () => {
  const ctx = setupWithUsers();
  const res = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(invite),
  });
  assert.equal(res.status, 201);
  const user = (await res.json()) as Record<string, unknown>;
  assert.equal(user.email, 'neu@example.ch');
  assert.equal(user.midataId, '4242');
  assert.equal(user.status, 'invited');
  assert.deepEqual(user.stufen, ['woelfe']);

  const again = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(invite),
  });
  assert.equal(again.status, 409);
  const unknown = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({ ...invite, midataId: '1', email: 'a@example.ch', stufen: ['rover'] }),
  });
  assert.equal(unknown.status, 400);

  const changed = await ctx.as(ADMIN, `/api/admin/users/${user.id}/stufen`, {
    method: 'PUT',
    body: JSON.stringify({ stufen: ['biber', 'pios'] }),
  });
  assert.deepEqual(((await changed.json()) as { stufen: string[] }).stufen, ['biber', 'pios']);
});

test('revoking a user ends their existing sessions immediately', async () => {
  const ctx = setupWithUsers();
  const res = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(invite),
  });
  const { id } = (await res.json()) as { id: string };
  // The invited user is logged in (dev login stands in for MiData) in another tab.
  const cookie = await ctx.loginAs('neu@example.ch');
  const me = () => ctx.request('/api/me', { headers: { cookie } });
  assert.equal((await me()).status, 200);
  assert.equal(
    (await ctx.request('/api/admin/stufen/woelfe', { headers: { cookie } })).status,
    200,
  );

  const revoked = await ctx.as(ADMIN, `/api/admin/users/${id}`, { method: 'DELETE' });
  assert.equal(revoked.status, 204);
  assert.equal((await me()).status, 401);
  assert.equal(
    (await ctx.request('/api/admin/stufen/woelfe', { headers: { cookie } })).status,
    401,
  );
  const rows = ctx.db.$client
    .prepare('select count(*) as n from session where user_id = ?')
    .get(id) as { n: number };
  assert.equal(rows.n, 0);
  assert.equal(
    (
      ctx.db.$client.prepare('select count(*) as n from account where user_id = ?').get(id) as {
        n: number;
      }
    ).n,
    0,
  );
});

test('admins cannot revoke themselves or the last admin', async () => {
  const ctx = setupWithUsers();
  const users = (await (await ctx.as(ADMIN, '/api/admin/users')).json()) as {
    id: string;
    email: string;
  }[];
  const adminId = users.find((u) => u.email === ADMIN)!.id;
  const self = await ctx.as(ADMIN, `/api/admin/users/${adminId}`, { method: 'DELETE' });
  assert.equal(self.status, 409);

  // A second admin tries to remove the first, then the first is the last one left.
  const created = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({ ...invite, admin: true, stufen: [] }),
  });
  const second = (await created.json()) as { id: string };
  assert.equal(
    (await ctx.as('neu@example.ch', `/api/admin/users/${adminId}`, { method: 'DELETE' })).status,
    204,
  );
  const last = await ctx.as('neu@example.ch', `/api/admin/users/${second.id}`, {
    method: 'DELETE',
  });
  assert.equal(last.status, 409, 'cannot remove yourself, who is now the last admin');
  assert.ok(count(ctx.db, 'user') >= 1);
});
