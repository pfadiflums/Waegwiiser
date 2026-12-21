import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';

const optional = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.trim() : undefined));

const schema = z
  .object({
    // Fail closed: anything not explicitly 'development' or 'test' is production.
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_PATH: z.string().min(1).default('data/waegwiiser.db'),
    // Default: `uploads` next to the database, i.e. /data/uploads in the container (backed up).
    UPLOADS_DIR: optional,
    WEB_ORIGIN: z.url(),
    API_ORIGIN: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    MIDATA_ISSUER: z.url().optional(),
    MIDATA_CLIENT_ID: optional,
    MIDATA_CLIENT_SECRET: optional,
    ADMIN_MIDATA_ID: optional.pipe(
      z.string().regex(/^\d+$/, 'must be a MiData person ID').optional(),
    ),
    ADMIN_EMAIL: optional.pipe(z.email().optional()),
    ADMIN_NAME: optional,
    DEV_LOGIN: z.enum(['true', 'false']).default('false'),
  })
  .superRefine((c, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (c.DEV_LOGIN === 'true' && c.NODE_ENV !== 'development') {
      issue('DEV_LOGIN', 'the dev login is only allowed with NODE_ENV=development');
    }
    if (!!c.ADMIN_MIDATA_ID !== !!c.ADMIN_EMAIL) {
      issue('ADMIN_MIDATA_ID', 'set ADMIN_MIDATA_ID and ADMIN_EMAIL together');
    }
    const midata = [c.MIDATA_ISSUER, c.MIDATA_CLIENT_ID, c.MIDATA_CLIENT_SECRET];
    if (midata.some(Boolean) && !midata.every(Boolean)) {
      issue(
        'MIDATA_ISSUER',
        'set MIDATA_ISSUER, MIDATA_CLIENT_ID and MIDATA_CLIENT_SECRET together',
      );
    }
    if (c.NODE_ENV === 'production') {
      if (!midata.every(Boolean)) issue('MIDATA_ISSUER', 'MiData is required in production');
      for (const key of ['WEB_ORIGIN', 'API_ORIGIN', 'MIDATA_ISSUER'] as const) {
        if (c[key] && !c[key].startsWith('https://')) issue(key, 'must use https in production');
      }
    }
  });

export type Config = ReturnType<typeof loadConfig>;

/** Reads and validates the environment. Throws with every problem listed if it is invalid. */
export function loadConfig(env: Record<string, string | undefined> = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  const c = result.data;
  return {
    nodeEnv: c.NODE_ENV,
    port: c.PORT,
    databasePath: c.DATABASE_PATH,
    uploadsDir: resolve(c.UPLOADS_DIR ?? join(dirname(c.DATABASE_PATH), 'uploads')),
    webOrigin: new URL(c.WEB_ORIGIN).origin,
    apiOrigin: new URL(c.API_ORIGIN).origin,
    authSecret: c.BETTER_AUTH_SECRET,
    midata:
      c.MIDATA_ISSUER && c.MIDATA_CLIENT_ID && c.MIDATA_CLIENT_SECRET
        ? {
            issuer: c.MIDATA_ISSUER.replace(/\/+$/, ''),
            clientId: c.MIDATA_CLIENT_ID,
            clientSecret: c.MIDATA_CLIENT_SECRET,
          }
        : undefined,
    admin:
      c.ADMIN_MIDATA_ID && c.ADMIN_EMAIL
        ? { midataId: c.ADMIN_MIDATA_ID, email: c.ADMIN_EMAIL, name: c.ADMIN_NAME ?? 'Admin' }
        : undefined,
    // Both conditions are enforced above; checked again here so this line alone is the rule.
    devLogin: c.NODE_ENV === 'development' && c.DEV_LOGIN === 'true',
  };
}
