import { ApiError, ok } from './api';

// Stand-ins for Hono's typed responses: ok() only reads ok, status and json().
const response = (status: number, body?: unknown) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as never;

describe('ok()', () => {
  it('returns the body of a successful response, and nothing for 204', async () => {
    expect(await ok(response(200, { a: 1 }))).toEqual({ a: 1 } as never);
    expect(await ok(response(204))).toBeUndefined();
  });

  it('throws the API message, and fixed texts for 401, 403 and network errors', async () => {
    const message = async (request: Promise<never>): Promise<[number, string]> => {
      try {
        await ok(request);
      } catch (err) {
        return [(err as ApiError).status, (err as ApiError).message];
      }
      throw new Error('ok() should have thrown');
    };
    expect(await message(response(409, { error: { message: 'Schon eingeladen.' } }))).toEqual([
      409,
      'Schon eingeladen.',
    ]);
    expect((await message(response(401)))[1]).toContain('nicht mehr angemeldet');
    expect((await message(response(403)))[1]).toContain('keine Berechtigung');
    expect((await message(Promise.reject(new TypeError('Failed to fetch'))))[0]).toBe(0);
  });
});
