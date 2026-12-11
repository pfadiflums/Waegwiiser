import { z } from 'zod';

const schema = z.object({
  // Fail closed: anything not explicitly 'development' or 'test' behaves like production.
  NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_PATH: z.string().min(1).default('data/waegwiiser.db'),
  WEB_ORIGIN: z.url(),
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
    webOrigin: new URL(c.WEB_ORIGIN).origin,
  };
}
