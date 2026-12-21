// Every mutating admin route × every kind of caller. A new write route fails the last test
// until it is added here.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import sharp from 'sharp';
import { addDays, todayInZurich } from '../src/time.ts';
import { ADMIN, BIBER, setupWithUsers, WOELFE } from './helpers.ts';

const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });

type Ctx = ReturnType<typeof setupWithUsers>;
type Who = 'anonymous' | 'other-stufe' | 'own-stufe' | 'admin';
const EMAIL: Record<Who, string | null> = {
  anonymous: null,
  'other-stufe': BIBER,
  'own-stufe': WOELFE,
  admin: ADMIN,
};

const jpeg = () =>
  sharp({ create: { width: 64, height: 48, channels: 3, background: '#1380a3' } })
    .jpeg()
    .toBuffer();
const photoForm = async () => {
  const form = new FormData();
  form.append('file', new File([await jpeg()], 'foto.jpg', { type: 'image/jpeg' }));
  return form;
};

/** Prepared state: one Wölfe entry (with a photo) whose Stufe is the target of the rule. */
async function prepare(ctx: Ctx) {
  const created = await ctx.as(ADMIN, '/api/admin/stufen/woelfe/leiter', {
    method: 'POST',
    body: JSON.stringify({ pfadiname: 'Akela' }),
  });
  const { id } = (await created.json()) as { id: number };
  await ctx.as(ADMIN, `/api/admin/leiter/${id}/photo`, { method: 'PUT', body: await photoForm() });
  const invited = await ctx.as(ADMIN, '/api/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      midataId: '777',
      email: 'neu@example.ch',
      name: 'Neu',
      admin: false,
      stufen: [],
    }),
  });
  const { id: userId } = (await invited.json()) as { id: string };
  // Three Wölfe Übungen: a draft, a published one and a cancelled one.
  const uebung = async () => {
    const res = await ctx.as(ADMIN, '/api/admin/stufen/woelfe/uebungen', {
      method: 'POST',
      body: JSON.stringify({
        date: addDays(todayInZurich(), 7),
        startTime: '14:00',
        endTime: '17:00',
      }),
    });
    return ((await res.json()) as { id: number }).id;
  };
  const [draft, published, cancelled] = [await uebung(), await uebung(), await uebung()];
  await ctx.as(ADMIN, '/api/admin/uebungen/publish', json('POST', { ids: [published, cancelled] }));
  await ctx.as(ADMIN, `/api/admin/uebungen/${cancelled}/cancel`, json('POST', {}));
  return { id, userId, draft, published, cancelled };
}

type State = Awaited<ReturnType<typeof prepare>>;

const SERIES = {
  weekday: 6,
  interval: 1,
  from: '2030-01-01',
  to: '2030-03-31',
  startTime: '14:00',
  endTime: '17:00',
};

interface Case {
  method: string;
  path: string; // as registered, for the completeness check
  /** 'stufe': admin or an editor of the Wölfe; 'admin': admins only. */
  rule: 'stufe' | 'admin';
  ok: number;
  send: (ctx: Ctx, who: string | null, s: State) => Promise<Response>;
}

const CASES: Case[] = [
  {
    method: 'PATCH',
    path: '/api/admin/stufen/:slug',
    rule: 'stufe',
    ok: 200,
    send: (c, w) => c.as(w, '/api/admin/stufen/woelfe', json('PATCH', { description: 'x' })),
  },
  {
    method: 'POST',
    path: '/api/admin/stufen/:slug/leiter',
    rule: 'stufe',
    ok: 201,
    send: (c, w) =>
      c.as(w, '/api/admin/stufen/woelfe/leiter', json('POST', { pfadiname: 'Baloo' })),
  },
  {
    method: 'PUT',
    path: '/api/admin/stufen/:slug/leiter/order',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) =>
      c.as(w, '/api/admin/stufen/woelfe/leiter/order', json('PUT', { ids: [s.id] })),
  },
  {
    method: 'PATCH',
    path: '/api/admin/leiter/:id',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) => c.as(w, `/api/admin/leiter/${s.id}`, json('PATCH', { role: 'Leitung' })),
  },
  {
    method: 'DELETE',
    path: '/api/admin/leiter/:id',
    rule: 'stufe',
    ok: 204,
    send: (c, w, s) => c.as(w, `/api/admin/leiter/${s.id}`, { method: 'DELETE' }),
  },
  {
    method: 'PUT',
    path: '/api/admin/leiter/:id/photo',
    rule: 'stufe',
    ok: 200,
    send: async (c, w, s) =>
      c.as(w, `/api/admin/leiter/${s.id}/photo`, { method: 'PUT', body: await photoForm() }),
  },
  {
    method: 'DELETE',
    path: '/api/admin/leiter/:id/photo',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) => c.as(w, `/api/admin/leiter/${s.id}/photo`, { method: 'DELETE' }),
  },
  {
    method: 'POST',
    path: '/api/admin/users',
    rule: 'admin',
    ok: 201,
    send: (c, w) =>
      c.as(
        w,
        '/api/admin/users',
        json('POST', {
          midataId: '888',
          email: 'x@example.ch',
          name: 'X',
          admin: false,
          stufen: [],
        }),
      ),
  },
  {
    method: 'PUT',
    path: '/api/admin/users/:id/stufen',
    rule: 'admin',
    ok: 200,
    send: (c, w, s) =>
      c.as(w, `/api/admin/users/${s.userId}/stufen`, json('PUT', { stufen: ['woelfe'] })),
  },
  {
    method: 'DELETE',
    path: '/api/admin/users/:id',
    rule: 'admin',
    ok: 204,
    send: (c, w, s) => c.as(w, `/api/admin/users/${s.userId}`, { method: 'DELETE' }),
  },
  {
    method: 'POST',
    path: '/api/admin/stufen/:slug/uebungen',
    rule: 'stufe',
    ok: 201,
    send: (c, w) =>
      c.as(
        w,
        '/api/admin/stufen/woelfe/uebungen',
        json('POST', { date: '2030-01-05', startTime: '14:00', endTime: '17:00' }),
      ),
  },
  {
    method: 'POST',
    path: '/api/admin/stufen/:slug/uebungen/series/preview',
    rule: 'stufe',
    ok: 200,
    send: (c, w) =>
      c.as(w, '/api/admin/stufen/woelfe/uebungen/series/preview', json('POST', SERIES)),
  },
  {
    method: 'POST',
    path: '/api/admin/stufen/:slug/uebungen/series',
    rule: 'stufe',
    ok: 201,
    send: (c, w) => c.as(w, '/api/admin/stufen/woelfe/uebungen/series', json('POST', SERIES)),
  },
  {
    method: 'PATCH',
    path: '/api/admin/uebungen/:id',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) =>
      c.as(w, `/api/admin/uebungen/${s.published}`, json('PATCH', { thema: 'Wald' })),
  },
  {
    method: 'DELETE',
    path: '/api/admin/uebungen/:id',
    rule: 'stufe',
    ok: 204,
    send: (c, w, s) => c.as(w, `/api/admin/uebungen/${s.draft}`, { method: 'DELETE' }),
  },
  {
    method: 'POST',
    path: '/api/admin/uebungen/:id/cancel',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) =>
      c.as(w, `/api/admin/uebungen/${s.published}/cancel`, json('POST', { reason: 'Schnee' })),
  },
  {
    method: 'POST',
    path: '/api/admin/uebungen/:id/uncancel',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) => c.as(w, `/api/admin/uebungen/${s.cancelled}/uncancel`, { method: 'POST' }),
  },
  {
    method: 'POST',
    path: '/api/admin/uebungen/publish',
    rule: 'stufe',
    ok: 200,
    send: (c, w, s) => c.as(w, '/api/admin/uebungen/publish', json('POST', { ids: [s.draft] })),
  },
];

const expected = (rule: Case['rule'], ok: number): Record<Who, number> => ({
  anonymous: 401,
  'other-stufe': 403,
  'own-stufe': rule === 'stufe' ? ok : 403,
  admin: ok,
});

for (const route of CASES) {
  describe(`${route.method} ${route.path}`, () => {
    for (const [who, status] of Object.entries(expected(route.rule, route.ok)) as [Who, number][]) {
      test(`${who} → ${status}`, async () => {
        const ctx = setupWithUsers();
        const state = await prepare(ctx);
        const res = await route.send(ctx, EMAIL[who], state);
        assert.equal(res.status, status, await res.clone().text());
      });
    }
  });
}

test('admin reads: users list is admin only', async () => {
  const ctx = setupWithUsers();
  assert.equal((await ctx.as(null, '/api/admin/users')).status, 401);
  assert.equal((await ctx.as(WOELFE, '/api/admin/users')).status, 403);
  assert.equal((await ctx.as(ADMIN, '/api/admin/users')).status, 200);
});

test('every mutating admin route is in the matrix', () => {
  const ctx = setupWithUsers();
  const registered = ctx.app.routes
    .filter((r) => r.path.startsWith('/api/admin/') && !['GET', 'ALL'].includes(r.method))
    .map((r) => `${r.method} ${r.path}`);
  const covered = CASES.map((c) => `${c.method} ${c.path}`);
  assert.deepEqual([...new Set(registered)].sort(), [...covered].sort());
});
