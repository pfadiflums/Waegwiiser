import { createApiClient } from './client';

describe('createApiClient', () => {
  it('sends the session cookie (credentials: include) to the API origin', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(Response.json({ ok: true, db: true }));
    await createApiClient('https://api.example').api.health.$get();
    const [input, init] = fetchSpy.calls.mostRecent().args;
    expect(String(input)).toBe('https://api.example/api/health');
    expect(init?.credentials).toBe('include');
  });
});
