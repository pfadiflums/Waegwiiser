// A minimal OIDC provider shaped like MiData (hitobito): discovery, PKCE S256, RS256 ID tokens
// with nonce, client_secret_post, and MiData's claims (nickname, first_name, last_name).
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Person {
  email: string;
  nickname?: string;
  first_name?: string;
  last_name?: string;
}

export const CLIENT_ID = 'test-client';
export const CLIENT_SECRET = 'test-client-secret';

export async function startFakeMidata() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const people = new Map<string, Person>();
  const codes = new Map<string, { sub: string; nonce: string | null; challenge: string | null }>();
  const tokenRequests: URLSearchParams[] = [];
  let nextSub = '';
  let issuer = '';

  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const idToken = (claims: object) => {
    const data = `${b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${b64(claims)}`;
    return `${data}.${sign('sha256', Buffer.from(data), privateKey).toString('base64url')}`;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', issuer);
    const json = (body: unknown, status = 200) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    switch (url.pathname) {
      case '/.well-known/openid-configuration':
        return json({
          issuer,
          authorization_endpoint: `${issuer}/oauth/authorize`,
          token_endpoint: `${issuer}/oauth/token`,
          userinfo_endpoint: `${issuer}/oauth/userinfo`,
          jwks_uri: `${issuer}/oauth/discovery/keys`,
          scopes_supported: ['openid', 'email', 'name', 'with_roles', 'api'],
          response_types_supported: ['code'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['plain', 'S256'],
          token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
        });
      case '/oauth/discovery/keys':
        return json({ keys: [jwk] });
      case '/oauth/authorize': {
        // The user "logs in" as nextSub and consents.
        const code = randomUUID();
        codes.set(code, {
          sub: nextSub,
          nonce: url.searchParams.get('nonce'),
          challenge: url.searchParams.get('code_challenge'),
        });
        const back = new URL(url.searchParams.get('redirect_uri') ?? '');
        back.searchParams.set('code', code);
        back.searchParams.set('state', url.searchParams.get('state') ?? '');
        res.writeHead(302, { location: back.toString() });
        return res.end();
      }
      case '/oauth/token': {
        let body = '';
        for await (const chunk of req) body += chunk;
        const params = new URLSearchParams(body);
        tokenRequests.push(params);
        const grant = codes.get(params.get('code') ?? '');
        codes.delete(params.get('code') ?? '');
        const verifier = params.get('code_verifier') ?? '';
        const pkceOk =
          grant?.challenge === createHash('sha256').update(verifier).digest('base64url');
        const clientOk =
          params.get('client_id') === CLIENT_ID && params.get('client_secret') === CLIENT_SECRET;
        if (!grant || !pkceOk || !clientOk) return json({ error: 'invalid_grant' }, 400);
        const person = people.get(grant.sub) ?? { email: `${grant.sub}@example.ch` };
        const now = Math.floor(Date.now() / 1000);
        return json({
          access_token: `access-${grant.sub}`,
          refresh_token: `refresh-${grant.sub}`,
          token_type: 'Bearer',
          expires_in: 7200,
          id_token: idToken({
            iss: issuer,
            aud: CLIENT_ID,
            sub: grant.sub,
            iat: now,
            exp: now + 300,
            nonce: grant.nonce ?? undefined,
            ...person,
          }),
        });
      }
      case '/oauth/userinfo':
        return json({ sub: nextSub, ...people.get(nextSub) });
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    issuer,
    people,
    tokenRequests,
    /** Who logs in at the next authorize request. */
    loginAs(sub: string) {
      nextSub = sub;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
