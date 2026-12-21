import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthEndpoint, APIError } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { genericOAuth } from 'better-auth/plugins/generic-oauth';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import * as schema from './db/schema.ts';
import { DEV_ADMIN_EMAIL, MIDATA } from './users.ts';

/** MiData has no standard `name` claim; the Pfadiname (nickname) comes first. */
export function midataName(profile: Record<string, unknown>) {
  const str = (key: string) => (typeof profile[key] === 'string' ? profile[key].trim() : '');
  const full = [str('first_name'), str('last_name')].filter(Boolean).join(' ');
  return str('nickname') || full || str('email');
}

function midataProvider(midata: NonNullable<Config['midata']>) {
  return genericOAuth({
    config: [
      {
        providerId: MIDATA,
        clientId: midata.clientId,
        clientSecret: midata.clientSecret,
        discoveryUrl: `${midata.issuer}/.well-known/openid-configuration`,
        scopes: ['openid', 'name', 'email'],
        pkce: true,
        tokenEndpointAuth: { method: 'client_secret_post' },
        // Never create a user at login. disableImplicitSignUp alone can be bypassed by the
        // client (requestSignUp); disableSignUp cannot.
        disableSignUp: true,
        disableImplicitSignUp: true,
        overrideUserInfo: true,
        mapProfileToUser: (profile) => ({ name: midataName(profile) }),
      },
    ],
  });
}

/** POST /api/auth/dev/login: only ever registered when config.devLogin is true. */
function devLoginPlugin() {
  return {
    id: 'dev-login',
    endpoints: {
      devLogin: createAuthEndpoint(
        '/dev/login',
        { method: 'POST', body: z.object({ email: z.string().optional() }) },
        async (ctx) => {
          const email = (ctx.body.email ?? DEV_ADMIN_EMAIL).toLowerCase();
          const found = await ctx.context.internalAdapter.findUserByEmail(email);
          if (!found) throw new APIError('NOT_FOUND', { message: 'No such user' });
          const session = await ctx.context.internalAdapter.createSession(found.user.id);
          await setSessionCookie(ctx, { session, user: found.user });
          return ctx.json({ ok: true });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}

export function createAuth({ config, db }: { config: Config; db: Db }) {
  const plugins: BetterAuthPlugin[] = [];
  if (config.midata) plugins.push(midataProvider(config.midata));
  if (config.devLogin) plugins.push(devLoginPlugin());

  return betterAuth({
    appName: 'Wägwiiser',
    baseURL: config.apiOrigin,
    basePath: '/api/auth',
    secret: config.authSecret,
    database: drizzleAdapter(db, { provider: 'sqlite', schema }),
    trustedOrigins: [config.webOrigin],
    telemetry: { enabled: false },
    emailAndPassword: { enabled: false },
    rateLimit: { enabled: config.nodeEnv === 'production' },
    account: {
      // No linking by e-mail: a MiData account with an invited user's e-mail is not that user.
      accountLinking: { enabled: false },
      // No MiData tokens are written at sign-in.
      updateAccountOnSignIn: false,
    },
    advanced: {
      // Explicitly ON. Better Auth turns its origin/CSRF check off by itself when it detects a
      // test environment (context `skipOriginCheck = isTest()` in 1.7.30), which would also
      // hide a broken check from our tests. Re-check this default on every upgrade (CLAUDE.md).
      disableOriginCheck: false,
      useSecureCookies: config.nodeEnv === 'production',
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      // Behind Caddy, which overwrites X-Forwarded-For with the client address.
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
    },
    databaseHooks: {
      // Second line of defence: users and accounts are only created by our own code
      // (invitations, seeds), never through Better Auth.
      user: { create: { before: async () => false } },
      account: {
        create: { before: async () => false },
        update: {
          before: async (data) => ({
            data: { ...data, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
      session: {
        create: {
          after: async (session) => {
            db.update(schema.user)
              .set({ status: 'active', lastLoginAt: new Date() })
              .where(eq(schema.user.id, session.userId))
              .run();
          },
        },
      },
    },
    plugins,
  });
}

export type Auth = ReturnType<typeof createAuth>;
