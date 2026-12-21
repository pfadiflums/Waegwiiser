import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { Env } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** `{ error: { code, message } }`. Messages meant for users are German; the web shows them. */
export const ErrorBody = z
  .object({ error: z.object({ code: z.string(), message: z.string() }) })
  .openapi('Error');

export const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
});

export const errorResponse = (description: string) => json(ErrorBody, description);

/** Responses every logged-in route can give, for the OpenAPI document. */
export const sessionErrors = {
  401: errorResponse('Not logged in'),
  403: errorResponse('Not allowed for this user'),
} as const;

/** Throws a JSON error response; app.onError passes it through. */
export function fail(status: ContentfulStatusCode, code: string, message: string): never {
  throw new HTTPException(status, {
    res: Response.json({ error: { code, message } }, { status }),
  });
}

/** Sub-routers share the validation hook, so invalid input always gives a 400 in our format. */
export function createRouter<E extends Env = Env>() {
  return new OpenAPIHono<E>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const message = result.error.issues
          .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
          .join('; ');
        return c.json({ error: { code: 'invalid_request', message } }, 400);
      }
    },
  });
}
