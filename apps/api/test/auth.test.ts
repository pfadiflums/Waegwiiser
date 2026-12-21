import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { inviteUser } from '../src/users.ts';
import { CLIENT_ID, CLIENT_SECRET, startFakeMidata } from './fake-midata.ts';
import { cookiesFrom, count, setup, WEB_ORIGIN } from './helpers.ts';

let midata: Awaited<ReturnType<typeof startFakeMidata>>;
before(async () => {
  midata = await startFakeMidata();
  midata.people.set('42', {
    email: 'fuchs@example.ch',
    nickname: 'Fuchs',
    first_name: 'Max',
    last_name: 'Muster',
  });
  midata.people.set('43', { email: 'anna@example.ch', first_name: 'Anna', last_name: 'Beispiel' });
});
after(() => midata.close());

function setupWithMidata() {
  return setup({
    MIDATA_ISSUER: midata.issuer,
    MIDATA_CLIENT_ID: CLIENT_ID,
    MIDATA_CLIENT_SECRET: CLIENT_SECRET,
  });
}

/** The full browser round trip: POST /api/login → MiData → callback. */
async function login(ctx: ReturnType<typeof setup>, sub: string) {
  const start = await ctx.request('/api/login', {
    method: 'POST',
    headers: { origin: WEB_ORIGIN },
  });
  assert.equal(start.status, 200);
  const { url } = (await start.json()) as { url: string };
  let cookies = cookiesFrom(start);

  midata.loginAs(sub);
  const authorize = await fetch(url, { redirect: 'manual' });
  const callback = new URL(authorize.headers.get('location') ?? '');
  assert.equal(callback.pathname, '/api/auth/callback/midata');

  const res = await ctx.request(callback.pathname + callback.search, {
    headers: { cookie: cookies },
  });
  cookies = cookiesFrom(res, cookies);
  return { res, location: res.headers.get('location') ?? '', cookies, authorizeUrl: new URL(url) };
}

describe('MiData login', () => {
  test('the authorize request uses PKCE S256, a nonce and the scopes openid name email', async () => {
    const ctx = setupWithMidata();
    const start = await ctx.request('/api/login', {
      method: 'POST',
      headers: { origin: WEB_ORIGIN },
    });
    const url = new URL(((await start.json()) as { url: string }).url);
    assert.equal(url.origin + url.pathname, `${midata.issuer}/oauth/authorize`);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('nonce'));
    assert.deepEqual(url.searchParams.get('scope')?.split(' ').sort(), ['email', 'name', 'openid']);
    assert.equal(
      url.searchParams.get('redirect_uri'),
      'http://localhost:3000/api/auth/callback/midata',
    );
  });

  test('an unknown sub is rejected and no rows are created', async () => {
    const ctx = setupWithMidata();
    const { location, cookies } = await login(ctx, '999');
    assert.equal(location, `${WEB_ORIGIN}/admin/login?error=signup_disabled`);
    assert.equal(count(ctx.db, 'user'), 0);
    assert.equal(count(ctx.db, 'account'), 0);
    assert.equal(count(ctx.db, 'session'), 0);
    const me = await ctx.request('/api/me', { headers: { cookie: cookies } });
    assert.equal(me.status, 401);
  });

  test('an unknown sub stays rejected when the client asks for sign-up', async () => {
    const ctx = setupWithMidata();
    const start = await ctx.request('/api/auth/sign-in/social', {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({
        provider: 'midata',
        requestSignUp: true,
        callbackURL: `${WEB_ORIGIN}/admin`,
        errorCallbackURL: `${WEB_ORIGIN}/admin/login`,
      }),
    });
    const { url } = (await start.json()) as { url: string };
    midata.loginAs('998');
    const authorize = await fetch(url, { redirect: 'manual' });
    const callback = new URL(authorize.headers.get('location') ?? '');
    const res = await ctx.request(callback.pathname + callback.search, {
      headers: { cookie: cookiesFrom(start) },
    });
    assert.match(res.headers.get('location') ?? '', /error=signup_disabled/);
    assert.equal(count(ctx.db, 'user'), 0);
    assert.equal(count(ctx.db, 'account'), 0);
    assert.equal(count(ctx.db, 'session'), 0);
  });

  test('a MiData account with the e-mail of an existing user is not linked to it', async () => {
    const ctx = setupWithMidata();
    // User 43's MiData e-mail belongs to a user invited under a different MiData ID.
    inviteUser(ctx.db, { midataId: '7', email: 'anna@example.ch', name: 'Anna', role: 'admin' });
    const { location } = await login(ctx, '43');
    assert.match(location, /error=account_not_linked/);
    assert.equal(count(ctx.db, 'account'), 1);
    assert.equal(count(ctx.db, 'session'), 0);
  });

  test('an invited user logs in, gets a session and is linked', async () => {
    const ctx = setupWithMidata();
    const userId = inviteUser(ctx.db, {
      midataId: '42',
      email: 'old@example.ch',
      name: 'Eingeladen',
      role: 'leader',
    });
    const { location, cookies } = await login(ctx, '42');
    assert.equal(location, `${WEB_ORIGIN}/admin`);
    assert.equal(count(ctx.db, 'user'), 1);
    assert.equal(count(ctx.db, 'account'), 1);
    assert.equal(count(ctx.db, 'session'), 1);

    const me = await ctx.request('/api/me', { headers: { cookie: cookies } });
    assert.equal(me.status, 200);
    // Name (Pfadiname) and e-mail are refreshed from MiData.
    assert.deepEqual(await me.json(), {
      id: userId,
      name: 'Fuchs',
      email: 'fuchs@example.ch',
      role: 'leader',
      stufen: [],
    });
    const row = ctx.db.$client
      .prepare('select status, last_login_at from user where id = ?')
      .get(userId) as { status: string; last_login_at: number | null };
    assert.equal(row.status, 'active');
    assert.ok(row.last_login_at);
  });

  test('the name falls back to first and last name without a nickname', async () => {
    const ctx = setupWithMidata();
    inviteUser(ctx.db, { midataId: '43', email: 'anna@example.ch', name: 'A', role: 'leader' });
    const { cookies } = await login(ctx, '43');
    const me = (await (await ctx.request('/api/me', { headers: { cookie: cookies } })).json()) as {
      name: string;
    };
    assert.equal(me.name, 'Anna Beispiel');
  });

  test('no MiData tokens are stored', async () => {
    const ctx = setupWithMidata();
    inviteUser(ctx.db, { midataId: '42', email: 'fuchs@example.ch', name: 'F', role: 'leader' });
    midata.tokenRequests.length = 0;
    await login(ctx, '42');
    await login(ctx, '42');
    assert.equal(midata.tokenRequests.length, 2, 'the code exchange did happen');
    const rows = ctx.db.$client
      .prepare(
        'select access_token, refresh_token, id_token, access_token_expires_at, refresh_token_expires_at, scope, password from account',
      )
      .all();
    assert.deepEqual(rows, [
      {
        access_token: null,
        refresh_token: null,
        id_token: null,
        access_token_expires_at: null,
        refresh_token_expires_at: null,
        scope: null,
        password: null,
      },
    ]);
    const dump = JSON.stringify(ctx.db.$client.prepare('select * from verification').all());
    assert.doesNotMatch(dump, /access-42|refresh-42/);
  });

  test('the session cookie is HttpOnly and SameSite=Lax', async () => {
    const ctx = setupWithMidata();
    inviteUser(ctx.db, { midataId: '42', email: 'fuchs@example.ch', name: 'F', role: 'leader' });
    const { res } = await login(ctx, '42');
    const cookie = res.headers.getSetCookie().find((c) => c.includes('session_token='));
    assert.ok(cookie);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  test('logout ends the session', async () => {
    const ctx = setupWithMidata();
    inviteUser(ctx.db, { midataId: '42', email: 'fuchs@example.ch', name: 'F', role: 'leader' });
    const { cookies } = await login(ctx, '42');
    const out = await ctx.request('/api/logout', {
      method: 'POST',
      headers: { cookie: cookies, origin: WEB_ORIGIN },
    });
    assert.equal(out.status, 204);
    assert.equal(count(ctx.db, 'session'), 0);
    const me = await ctx.request('/api/me', { headers: { cookie: cookies } });
    assert.equal(me.status, 401);
  });

  test('POST /api/login answers 503 without MiData configuration', async () => {
    const ctx = setup();
    const res = await ctx.request('/api/login', {
      method: 'POST',
      headers: { origin: WEB_ORIGIN },
    });
    assert.equal(res.status, 503);
  });
});

describe('sessions and origins', () => {
  test('GET /api/me returns 401 without a session', async () => {
    const { request } = setup();
    assert.equal((await request('/api/me')).status, 401);
    const forged = await request('/api/me', {
      headers: { cookie: 'better-auth.session_token=forged.value' },
    });
    assert.equal(forged.status, 401);
  });

  test('state-changing requests from another origin are refused', async () => {
    const ctx = setupWithMidata();
    for (const origin of ['https://evil.example', 'https://www.st-justus.ch']) {
      const ours = await ctx.request('/api/logout', { method: 'POST', headers: { origin } });
      assert.equal(ours.status, 403);
      const theirs = await ctx.request('/api/auth/sign-in/social', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: 'x=1' },
        body: JSON.stringify({ provider: 'midata', callbackURL: `${origin}/` }),
      });
      assert.equal(theirs.status, 403);
    }
    const noOrigin = await ctx.request('/api/logout', { method: 'POST' });
    assert.equal(noOrigin.status, 403);
  });

  test('a callback URL outside the web origin is refused (no open redirect)', async () => {
    const ctx = setupWithMidata();
    const res = await ctx.request('/api/auth/sign-in/social', {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'midata', callbackURL: 'https://evil.example/' }),
    });
    assert.equal(res.status, 403);
  });
});
