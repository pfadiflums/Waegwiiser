import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADMIN, setupWithUsers, WOELFE } from './helpers.ts';

type Ctx = ReturnType<typeof setupWithUsers>;

async function addLeiter(ctx: Ctx, slug: string, pfadiname: string, role = '') {
  const res = await ctx.as(ADMIN, `/api/admin/stufen/${slug}/leiter`, {
    method: 'POST',
    body: JSON.stringify({ pfadiname, role }),
  });
  assert.equal(res.status, 201);
  return (await res.json()) as { id: number; pfadiname: string; role: string; sortOrder: number };
}

test('GET /api/stufen lists the four Stufen in order', async () => {
  const ctx = setupWithUsers();
  const res = await ctx.request('/api/stufen');
  assert.equal(res.status, 200);
  const body = (await res.json()) as { slug: string }[];
  assert.deepEqual(
    body.map((s) => s.slug),
    ['biber', 'woelfe', 'pfader', 'pios'],
  );
});

test('the public Stufe contains description and Leitungsteam but no user data', async () => {
  const ctx = setupWithUsers();
  await ctx.as(WOELFE, '/api/admin/stufen/woelfe', {
    method: 'PATCH',
    body: JSON.stringify({ description: 'Zeile 1\r\nZeile 2' }),
  });
  await addLeiter(ctx, 'woelfe', 'Akela', 'Stufenleitung');
  const res = await ctx.request('/api/stufen/woelfe');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, {
    slug: 'woelfe',
    name: 'Wolfsstufe',
    color: '#1380a3',
    description: 'Zeile 1\nZeile 2',
    leitungsteam: [{ pfadiname: 'Akela', role: 'Stufenleitung', photo: null }],
  });
  const text =
    JSON.stringify(body) + JSON.stringify(await (await ctx.request('/api/stufen')).json());
  assert.doesNotMatch(text, /@|updatedBy|userId|email|dev-/i);
  assert.equal((await ctx.request('/api/stufen/nope')).status, 404);
});

test('PATCH changes only the fields that are sent', async () => {
  const ctx = setupWithUsers();
  const akela = await addLeiter(ctx, 'woelfe', 'Akela', 'Stufenleitung');
  const res = await ctx.as(WOELFE, `/api/admin/leiter/${akela.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ role: 'Leitung' }),
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ...akela, role: 'Leitung' });

  await ctx.as(WOELFE, '/api/admin/stufen/woelfe', {
    method: 'PATCH',
    body: JSON.stringify({ description: 'Bleibt' }),
  });
  const empty = await ctx.as(WOELFE, '/api/admin/stufen/woelfe', { method: 'PATCH', body: '{}' });
  assert.equal(((await empty.json()) as { description: string }).description, 'Bleibt');

  const name = await ctx.as(ADMIN, '/api/admin/stufen/woelfe', {
    method: 'PATCH',
    body: JSON.stringify({ name: 'Andere' }),
  });
  assert.equal(name.status, 400, 'name and colour are not editable');
  const tooLong = await ctx.as(WOELFE, '/api/admin/stufen/woelfe', {
    method: 'PATCH',
    body: JSON.stringify({ description: 'x'.repeat(2001) }),
  });
  assert.equal(tooLong.status, 400);
  const blank = await ctx.as(WOELFE, `/api/admin/leiter/${akela.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ pfadiname: '   ' }),
  });
  assert.equal(blank.status, 400, 'pfadiname is required');
});

test('reorder needs exactly the Stufe’s entries', async () => {
  const ctx = setupWithUsers();
  const a = await addLeiter(ctx, 'woelfe', 'A');
  const b = await addLeiter(ctx, 'woelfe', 'B');
  const other = await addLeiter(ctx, 'biber', 'C');
  const order = (ids: number[]) =>
    ctx.as(WOELFE, '/api/admin/stufen/woelfe/leiter/order', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    });
  const ok = await order([b.id, a.id]);
  assert.equal(ok.status, 200);
  assert.deepEqual(
    ((await ok.json()) as { pfadiname: string }[]).map((l) => l.pfadiname),
    ['B', 'A'],
  );
  assert.equal((await order([b.id])).status, 400);
  assert.equal((await order([b.id, a.id, other.id])).status, 400);
  assert.equal((await order([a.id, a.id])).status, 400);
});

test('admins see every Stufe, editors only theirs', async () => {
  const ctx = setupWithUsers();
  const slugs = async (who: string) =>
    ((await (await ctx.as(who, '/api/admin/stufen')).json()) as { slug: string }[]).map(
      (s) => s.slug,
    );
  assert.deepEqual(await slugs(ADMIN), ['biber', 'woelfe', 'pfader', 'pios']);
  assert.deepEqual(await slugs(WOELFE), ['woelfe']);
  assert.equal((await ctx.as(WOELFE, '/api/admin/stufen/biber')).status, 403);
  assert.equal((await ctx.as(null, '/api/admin/stufen')).status, 401);
  const me = (await (await ctx.as(WOELFE, '/api/me')).json()) as { stufen: unknown };
  assert.deepEqual(me.stufen, [{ slug: 'woelfe', name: 'Wolfsstufe' }]);
});
