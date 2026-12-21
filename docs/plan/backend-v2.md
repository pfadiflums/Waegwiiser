# Backend v2: design

Status: reviewed. Phase 2 is being implemented on `feat/phase-2`.

**Decisions after review (December 2026):**

- Domain `st-justus.ch`: web at `https://st-justus.ch` (`www` redirects there), API at
  `https://api.st-justus.ch`. Different origins, same site: CORS with credentials for exactly
  the web origin, Better Auth `trustedOrigins` set to it, cookie HttpOnly + Secure +
  `SameSite=Lax` on the API host.
- All proposals in this doc are accepted (account table as identities, invitations as
  pre-created user + account, everything under `/api`, Node 24 running TS directly,
  `node:test`, our own `.ics` generator). The typed client changed in phase 3 to Hono RPC (see
  section 1).
- Invitations always use the real e-mail plus the MiData ID. On login, MiData's e-mail wins
  (`overrideUserInfo`), so the stored e-mail follows MiData.
- Leitungsteam photos are in scope for phase 3.
- Description fields are plain text with line breaks.
- The web `Dockerfile` is removed; only the API has one. Node 24 is pinned everywhere (CI,
  API image, `.nvmrc`).
- Approved extra dev dependency: `@types/node`.

The decisions in CLAUDE.md ("Target architecture") are taken as given. Where this doc deviates
from or refines them, it says so and explains why (marked **Proposal**). Things that could not
be verified are marked **Verify** and collected again under "Open questions and risks".

`st-justus.ch` stands for the production domain (not decided, see open questions). The web runs on
`https://st-justus.ch` (Cloudflare), the API on `https://api.st-justus.ch` (VPS).

## 1. Monorepo layout

```
/
├── package.json            npm workspaces ["apps/*"]; root scripts: dev, build, lint, test, format
├── package-lock.json       one lockfile for everything (registry.npmjs.org URLs only)
├── scripts/dev.mjs         starts api + web together (≈20 lines, no dependency)
├── apps/
│   ├── web/                the current Angular app, moved as is (angular.json, src/, public/,
│   │                       wrangler.jsonc); RPC client in src/app/core/api/client.ts
│   └── api/
│       ├── src/
│       │   ├── index.ts        start-up: env check, migrations, admin seed, listen
│       │   ├── app.ts          Hono app (exported for tests), middleware, route mounting
│       │   ├── env.ts          zod-validated environment
│       │   ├── auth.ts         Better Auth config (MiData provider, hooks, cookies)
│       │   ├── db/             schema.ts (incl. Better Auth tables), client.ts, migrations/
│       │   ├── routes/         public.ts, admin/*.ts, dev.ts
│       │   └── lib/            permissions.ts, series.ts, ics.ts, images.ts, dates.ts
│       ├── test/               node:test specs using app.request()
│       ├── openapi.json        generated from the routes, committed (documentation)
│       ├── drizzle.config.ts
│       └── Dockerfile
├── deploy/                 compose.yaml, Caddyfile, backup.sh, restore.md, .env.example
└── RUNBOOK.md
```

- **Typed client (since phase 3): Hono RPC.** The web calls the API with `hc<ApiRoutes>()`
  from `hono/client` (`credentials: 'include'`). `ApiRoutes` is a type-only import of the
  route chain, from declarations the API emits (`tsconfig.rpc.json` → `apps/api/dist/types`,
  git-ignored, generated before web start/build/test and in watch mode by `npm run dev`).
  Because the web imports `.d.ts` files, `skipLibCheck` keeps the API's server-side types
  (Node, better-sqlite3) out of the web's type check; type-checking takes about 3 s. No API
  code is bundled (checked in the build stats); `hono/client` is about 6 kB in the lazy admin
  chunk. Routes must be chained for the types to add up. `openapi.json` is still generated
  and kept current by a test, as documentation.
  Replaced: `openapi-fetch` (maintenance mode) and `openapi-typescript` (no TypeScript 6
  support; ran via npx outside the lockfile).
- **Admin UI** lives in `apps/web` under `/admin/**` (lazy routes, own layout, plain Tailwind).
  A guard calls `GET /api/me`. No auth library in the web: login and logout are two `fetch`
  calls to Better Auth endpoints.
- **API runtime.** Node 24, TypeScript run directly via Node's type stripping (`node --watch
src/index.ts` in dev, same in production). That requires `erasableSyntaxOnly` (no enums, no
  parameter properties) but no `tsx` and no build step. **Verify** that Drizzle and Better Auth
  imports resolve without a bundler.

### How dev runs

`npm run dev` at the root runs `scripts/dev.mjs`, which spawns:

- `npm run dev -w apps/api`: `node --watch --env-file-if-exists=.env src/server.ts` on
  `http://localhost:3000`, SQLite at `apps/api/data/waegwiiser.db`, `DEV_LOGIN=true`.
- `npm start -w apps/web`: `ng serve` on `http://localhost:4200`.

**Cookies locally (as built).** No dev proxy: the web calls `http://localhost:3000` directly,
exactly like production (different origin, same site, since ports don't count for the site).
`WEB_ORIGIN=http://localhost:4200`, the cookie is not `Secure` outside production. So CORS and
the cookie behave locally as they do live.

**In production** the web calls `https://api.st-justus.ch` directly. That is cross-origin but
same-site, so a `SameSite=Lax` host-only cookie on `api.st-justus.ch` is sent with
`credentials: 'include'`. The API answers CORS with `Access-Control-Allow-Origin: https://st-justus.ch`
and `Access-Control-Allow-Credentials: true` (Hono's built-in `cors`). No cross-subdomain cookie
is needed.

## 2. Data model

SQLite via Drizzle. Timestamps are integer milliseconds (UTC). Calendar dates are `text`
`YYYY-MM-DD` and times `text` `HH:MM`, both **local wall-clock time in Europe/Zurich**
(see section 5). Booleans are integers 0/1. `updatedBy` references `user.id`, `ON DELETE SET NULL`.

### Better Auth tables

Hand-written in `db/schema.ts` to match the schema Better Auth 1.7.30 generates for SQLite
(checked against its own migration output).

| Table          | Fields                                                                                                                                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`         | `id` text PK, `name` text not null, `email` text not null unique, `emailVerified` int not null, `image` text, `createdAt`, `updatedAt`; **additional:** `role` text not null default `'leader'` check in (`admin`,`leader`), `status` text not null default `'invited'` check in (`invited`,`active`), `lastLoginAt` int |
| `session`      | `id` text PK, `token` text unique, `userId` → user cascade, `expiresAt`, `ipAddress`, `userAgent`, `createdAt`, `updatedAt`                                                                                                                                                                                              |
| `account`      | `id` text PK, `userId` → user cascade, `providerId` text, `accountId` text, `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope`, `password`, `createdAt`, `updatedAt`; **plus our unique index on (`providerId`, `accountId`)**                                           |
| `verification` | `id` text PK, `identifier` text, `value` text, `expiresAt`, `createdAt`, `updatedAt` (OAuth state, PKCE verifier)                                                                                                                                                                                                        |

**Proposal: `account` is the identities table.** It already is `(user, provider, subject)`:
`providerId = 'midata'`, `accountId` = the OIDC `sub` (the MiData person ID), and Google can be
added later as another `providerId`. A second, parallel identities table would duplicate it and
fight Better Auth's own lookup. The token columns stay but are always `NULL` (section 3).

### Our tables

| Table        | Fields and constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stufe`      | `id` int PK, `slug` text not null unique, `name` text not null, `color` text not null (`#rrggbb`), `description` text not null default `''`, `sortOrder` int not null, `updatedAt`, `updatedBy`. Seeded with the four Stufen from `shared/data/stufen.ts`; slug, name and colour are not editable through the API.                                                                                                                                                                                                                                                                                    |
| `user_stufe` | `userId` → user cascade, `stufeId` → stufe cascade, PK (`userId`, `stufeId`). Which Stufen a leader may edit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `leiter`     | `id` int PK, `stufeId` → stufe cascade, `pfadiName` text not null, `role` text not null default `''` (e.g. "Stufenleitung"), `photoKey` text, `sortOrder` int not null default 0, `createdAt`, `updatedAt`, `updatedBy`. Entered by hand; not linked to `user`.                                                                                                                                                                                                                                                                                                                                       |
| `uebung`     | `id` int PK, `stufeId` → stufe cascade, `date` text not null, `startTime` text not null, `endTime` text not null (check `endTime > startTime`), `startLocation` text not null default `''`, `endLocation` text (null = same as start), `motto` text not null default `''`, `tenue` text not null default `''`, `bring` text not null default `''`, `notes` text not null default `''`, `status` text not null default `'draft'` check in (`draft`,`published`,`cancelled`), `cancelReason` text, `sequence` int not null default 0, `createdAt`, `updatedAt`, `updatedBy`. Index (`stufeId`, `date`). |
| `lager`      | `id` int PK, `stufeId` → stufe set null (null = Abteilungslager), `slug` text not null unique, `title` text not null, `startDate` text not null, `endDate` text not null (check `endDate >= startDate`), `location` text not null default `''`, `description` text not null default `''`, `signupUrl` text (https only), `signupUntil` text, `coverKey` text, `published` int not null default 0, `createdAt`, `updatedAt`, `updatedBy`.                                                                                                                                                              |
| `album`      | `id` int PK, `stufeId` → stufe set null, `title` text not null, `date` text not null, `url` text not null (https only), `coverKey` text, `createdAt`, `updatedAt`, `updatedBy`. Visible as soon as it exists.                                                                                                                                                                                                                                                                                                                                                                                         |

Text fields are plain text, rendered with `white-space: pre-line`. No HTML, no Markdown (open
question 11).

## 3. Login flow

### Better Auth: verified against 1.7.30

Checked in a spike against the real package (fake MiData OIDC provider with discovery, PKCE
S256, RS256 ID tokens and nonce, SQLite), plus the source of the generic OAuth plugin and the
core callback:

- **Paths.** Generic providers use the core endpoints: sign-in `POST /api/auth/sign-in/social`
  with `{ provider: 'midata', callbackURL, errorCallbackURL }` (response `{ url, redirect }`),
  callback `GET /api/auth/callback/midata`, sign-out `POST /api/auth/sign-out`. The
  `/sign-in/oauth2` endpoint of older versions no longer exists.
- **No sign-up, ever: `disableSignUp: true`.** `disableImplicitSignUp` alone is not enough:
  the callback computes `disableImplicitSignUp && !requestSignUp`, and `requestSignUp` comes
  from the client's sign-in request. `disableSignUp` is checked unconditionally before any
  `createUser`/`createAccount`. Spike: unknown `sub`, also with `requestSignUp: true` →
  redirect `?error=signup_disabled`, 0 users, 0 accounts, 0 sessions.
- **No e-mail linking: `account.accountLinking.enabled: false`.** Without an account for the
  `sub`, Better Auth looks for a user with the same e-mail. With linking off this ends in
  `?error=account_not_linked` and nothing is linked.
- **No stored tokens: `account.updateAccountOnSignIn: false`.** Better Auth only writes tokens
  when it creates or updates an account. Invited accounts are pre-created without tokens, sign-up
  is off, and with this option the sign-in path writes nothing to `account`. Spike:
  `accessToken`, `refreshToken`, `idToken`, `scope` all stay `NULL`. A test guards it.
- **Invitation match works as designed:** the pre-created `account (midata, sub)` is found,
  a session is created, and `overrideUserInfo: true` refreshes name and e-mail.
- **Drizzle adapter** ships inside `better-auth` (`better-auth/adapters/drizzle`); the four
  tables are hand-written in `db/schema.ts` to match the schema Better Auth generates.
- **Dev login:** a tiny Better Auth plugin endpoint calling
  `ctx.context.internalAdapter.createSession(userId)` and `setSessionCookie` from
  `better-auth/cookies`. Works in the spike; these are internal-but-exported APIs, so the
  version is pinned exactly and a test covers it.
- **Telemetry** is opt-in (off by default); set `telemetry: { enabled: false }` anyway.
- **Rate limiting** is on by default in production (memory store).

### Better Auth configuration (summary)

- Generic OAuth plugin, one provider: `providerId: 'midata'`,
  `discoveryUrl: 'https://db.scout.ch/.well-known/openid-configuration'`,
  `scopes: ['openid', 'name', 'email']`, `pkce: true` (MiData supports S256),
  token endpoint auth `client_secret_post` (MiData supports post and basic).
- `disableSignUp: true` (and `disableImplicitSignUp: true`): an unknown `sub` never creates a user.
- `account.accountLinking.enabled: false`: no linking by e-mail, so a MiData account with a
  matching e-mail cannot take over an invited user.
- `mapProfileToUser`: MiData sends no standard `name` claim (checked in its discovery document),
  only `nickname`, `first_name`, `last_name`. Name = `nickname` or `first_name last_name`.
- `overrideUserInfo: true`, so name and e-mail are refreshed from MiData at every login.
- `account.updateAccountOnSignIn: false`: no tokens are written on sign-in (verified).
- `user.additionalFields`: `role`, `status`, `lastLoginAt` with `input: false`.
- Session: `expiresIn` 7 days, `updateAge` 1 day (Better Auth defaults). Cookie HttpOnly,
  Secure in production, `SameSite=Lax`.

### Invitation (admin)

1. The admin enters MiData person ID, name, the real e-mail, role and Stufen.
2. `POST /api/admin/users` (phase 3; phase 2 has `scripts/invite.ts`) creates, in one
   transaction, a `user` (`status = 'invited'`), an `account` (`providerId = 'midata'`,
   `accountId = <personId>`, no tokens) and the `user_stufe` rows.

This is the "first-login invitation match": Better Auth finds the pre-created account by
(`providerId`, `accountId`) on the first login, so no separate invitations table and no custom
matching code is needed. At login, MiData's e-mail replaces the stored one (`overrideUserInfo`).
As a second layer, database hooks refuse every user or account creation through Better Auth.

### MiData login, step by step

1. `/admin/login` shows "Mit MiData anmelden". The web calls
   `POST https://api.st-justus.ch/api/auth/sign-in/social` with
   `{ provider: 'midata', callbackURL: 'https://st-justus.ch/admin', errorCallbackURL: 'https://st-justus.ch/admin/login' }`.
2. Better Auth stores state and the PKCE verifier (`verification` table) and returns the MiData
   authorize URL. The web sets `window.location` to it.
3. The user logs in at MiData and consents to `openid name email`.
4. MiData redirects to `https://api.st-justus.ch/api/auth/callback/midata?code=…&state=…`
   (this exact URL is registered in the MiData OAuth app; verified for 1.7.30).
5. Better Auth checks state, exchanges the code with the client secret and PKCE verifier,
   verifies the ID token against MiData's JWKS (RS256) and reads `sub`.
6. It looks up `account (midata, sub)`.
   - Found: name and e-mail are updated, tokens are stripped by the hook, a `session` row is
     created and `Set-Cookie` is sent. An after-sign-in hook sets `status = 'active'` and
     `lastLoginAt`. Redirect to `callbackURL`.
   - Not found: no user is created; redirect to `errorCallbackURL?error=…`. The login page
     shows "Du bist noch nicht freigeschaltet. Melde dich bei der Abteilungsleitung."
7. The admin app calls `GET /api/me` with credentials: 200 with user, role and Stufen, or 401
   → back to `/admin/login`.
8. Logout: `POST /api/auth/sign-out` deletes the session and clears the cookie. MiData's own
   session is not ended (that would log the user out of MiData too).

### Admin seed

On every start, if `ADMIN_MIDATA_ID` is set, the API upserts a user with `role = 'admin'` and
the account `(midata, ADMIN_MIDATA_ID)`. Idempotent.

### Dev login

- Mounted only if `NODE_ENV=development` **and** `DEV_LOGIN=true`. `DEV_LOGIN=true` with any
  other `NODE_ENV` (including none, which counts as production) makes the API refuse to start.
- `POST /api/auth/dev/login { email? }` creates a session for an existing user (default: the
  seeded dev admin) and sets the same cookie Better Auth would. Phase 2 seeds one dev admin;
  more dev users come with phase 3.
- Implementation: a tiny Better Auth plugin endpoint using `internalAdapter.createSession` and
  `setSessionCookie` (verified with 1.7.30, covered by a test).

## 4. API endpoints

All paths are under `/api` on `api.st-justus.ch` (so the dev proxy needs no rewrite and Better Auth
keeps its default base path). JSON in and out, errors as `{ error: { code, message } }`.
Who may call: **public**, **session** (any logged-in user), **stufe** (admin or a leader of the
resource's Stufe), **admin**.

### Public

| Method | Path                                 | Response                                                                                                           |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/health`                        | `{ ok: true, db: true }`; 503 if the DB query fails                                                                |
| GET    | `/api/stufen`                        | `[{ slug, name, color }]` ordered by `sortOrder`                                                                   |
| GET    | `/api/stufen/:slug`                  | `{ slug, name, color, description, leitungsteam: [{ pfadiName, role, photo? }] }` (photo = `{ src, srcset }` URLs) |
| GET    | `/api/stufen/:slug/uebungen?limit=3` | upcoming (date ≥ today in Zurich) published **and** cancelled Übungen, ascending; no drafts. `limit` max 20        |
| GET    | `/api/stufen/:slug/kalender.ics`     | iCalendar feed (section 6)                                                                                         |
| GET    | `/api/lager`                         | published Lager whose `endDate` ≥ today, ascending: `[{ slug, title, stufe?, startDate, endDate, cover? }]`        |
| GET    | `/api/lager/:slug`                   | full Lager if published, else 404                                                                                  |
| GET    | `/api/alben?stufe=`                  | `[{ title, date, url, stufe?, cover? }]`, newest first                                                             |
| GET    | `/files/*`                           | uploaded images, served by the API (section 7)                                                                     |

### Auth (Better Auth, mounted at `/api/auth/*`)

`POST /api/auth/sign-in/social`, `GET /api/auth/callback/midata`, `POST /api/auth/sign-out`,
`GET /api/auth/get-session`. Verified for 1.7.30. Our own `POST /api/logout` wraps sign-out
so the typed client covers it.

### Logged in

| Method | Path      | Who     | Request / response                                                           |
| ------ | --------- | ------- | ---------------------------------------------------------------------------- |
| GET    | `/api/me` | session | `{ id, name, email, role, stufen: [{ id, slug, name }] }`; 401 if no session |

### Users (admin)

| Method | Path                   | Request                                      | Response / rules                                                          |
| ------ | ---------------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| GET    | `/api/admin/users`     |                                              | `[{ id, name, email, role, status, midataId, stufeIds, lastLoginAt }]`    |
| POST   | `/api/admin/users`     | `{ midataId, name, email?, role, stufeIds }` | 201 user; 409 if the MiData ID exists                                     |
| PATCH  | `/api/admin/users/:id` | `{ name?, role?, stufeIds? }`                | 200; 409 when demoting the last admin                                     |
| DELETE | `/api/admin/users/:id` |                                              | 204; deletes sessions and the account; 409 for the last admin or yourself |

### Stufen and Leitungsteam

| Method | Path                                 | Who     | Request / response                                                           |
| ------ | ------------------------------------ | ------- | ---------------------------------------------------------------------------- |
| GET    | `/api/admin/stufen`                  | session | the Stufen the caller may edit (all for admin) with description              |
| PATCH  | `/api/admin/stufen/:id`              | stufe   | `{ description }`                                                            |
| GET    | `/api/admin/stufen/:id/leiter`       | stufe   | `[{ id, pfadiName, role, photo?, sortOrder }]`                               |
| POST   | `/api/admin/stufen/:id/leiter`       | stufe   | `{ pfadiName, role }` → 201                                                  |
| PUT    | `/api/admin/stufen/:id/leiter/order` | stufe   | `{ ids: number[] }` (must be exactly the Stufe's Leiter)                     |
| PATCH  | `/api/admin/leiter/:id`              | stufe   | `{ pfadiName?, role? }`                                                      |
| DELETE | `/api/admin/leiter/:id`              | stufe   | 204, deletes the photo files                                                 |
| PUT    | `/api/admin/leiter/:id/photo`        | stufe   | `multipart/form-data` `file` → `{ photo }`; replaces and deletes the old one |
| DELETE | `/api/admin/leiter/:id/photo`        | stufe   | 204                                                                          |

### Übungen

| Method | Path                                         | Who   | Request / response                                                                                          |
| ------ | -------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------- |
| GET    | `/api/admin/uebungen?stufeId&from&to&status` | stufe | list (leaders only see their Stufen)                                                                        |
| POST   | `/api/admin/stufen/:id/uebungen`             | stufe | one Übung (all fields) → 201, status `draft`                                                                |
| POST   | `/api/admin/stufen/:id/uebungen/series`      | stufe | see section 5; `dryRun: true` returns the plan without writing                                              |
| PATCH  | `/api/admin/uebungen/:id`                    | stufe | any field except `status`; editing a published or cancelled Übung increments `sequence`                     |
| POST   | `/api/admin/uebungen/publish`                | stufe | `{ ids }` drafts → published (all ids must be drafts the caller may edit, else 403/409 and nothing changes) |
| POST   | `/api/admin/uebungen/:id/cancel`             | stufe | `{ reason? }` published → cancelled, `sequence + 1`                                                         |
| POST   | `/api/admin/uebungen/:id/restore`            | stufe | cancelled → published, `sequence + 1`                                                                       |
| DELETE | `/api/admin/uebungen/:id`                    | stufe | drafts only (published ones are cancelled instead, so calendars learn about it); 409 otherwise              |

### Lager and albums

| Method | Path                         | Who                                    | Request / response                                                                                             |
| ------ | ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/admin/lager`           | session                                | Lager the caller may edit (Stufe Lager for leaders, all for admin)                                             |
| POST   | `/api/admin/lager`           | stufe (admin only when `stufeId` null) | `{ stufeId?, slug, title, startDate, endDate, location?, description?, signupUrl?, signupUntil?, published? }` |
| PATCH  | `/api/admin/lager/:id`       | stufe                                  | same fields, partial; 409 on duplicate slug                                                                    |
| DELETE | `/api/admin/lager/:id`       | stufe                                  | 204                                                                                                            |
| PUT    | `/api/admin/lager/:id/cover` | stufe                                  | multipart `file` → `{ cover }`                                                                                 |
| GET    | `/api/admin/alben`           | session                                | albums the caller may edit                                                                                     |
| POST   | `/api/admin/alben`           | stufe (admin only when `stufeId` null) | `{ stufeId?, title, date, url }`                                                                               |
| PATCH  | `/api/admin/alben/:id`       | stufe                                  | partial                                                                                                        |
| DELETE | `/api/admin/alben/:id`       | stufe                                  | 204                                                                                                            |
| PUT    | `/api/admin/alben/:id/cover` | stufe                                  | multipart `file` → `{ cover }`                                                                                 |

### Dev only

`GET /api/dev/users`, `POST /api/dev/login` (section 3). Not in the production OpenAPI spec.

### Cross-cutting

- **Permissions** live in one place, `lib/permissions.ts`: `canEditStufe(user, stufeId)` and a
  Hono middleware that loads the resource, resolves its `stufeId` and returns 401/403 before
  the handler runs. Every admin route declares its rule; a test enumerates all routes and
  fails if one has none.
- **CSRF:** `SameSite=Lax` plus Hono's built-in `csrf()` origin check on all non-GET `/api/admin/*`
  routes (Better Auth checks origins on its own routes).
- **Validation:** zod schemas from the OpenAPI routes; dates `YYYY-MM-DD`, times `HH:MM`,
  URLs https only, strings trimmed with sensible max lengths.
- **Rate limits:** Better Auth's built-in limiter on `/api/auth/*` (on by default in production).
  Nothing else at first.

## 5. "Create series"

Request to `POST /api/admin/stufen/:id/uebungen/series`:

```json
{
  "weekday": 6,
  "startTime": "14:00",
  "endTime": "17:00",
  "from": "2027-01-09",
  "to": "2027-06-26",
  "exceptions": [
    { "from": "2027-02-13", "to": "2027-02-27" },
    { "from": "2027-04-17", "to": "2027-04-17" }
  ],
  "defaults": { "startLocation": "Pfadihaus", "endLocation": null, "tenue": "", "bring": "" },
  "dryRun": true
}
```

- `weekday` is ISO (1 = Monday … 7 = Sunday). `from` and `to` are inclusive. Exceptions are
  inclusive date ranges (a single day is `from = to`), so school holidays are one entry.
- **Algorithm:** pure function in `lib/series.ts`. Dates are handled as calendar dates (a
  `Date` at UTC midnight used only for day arithmetic), never as instants, so DST cannot shift
  them. Start at the first matching weekday ≥ `from`, step 7 days until > `to`. For each date:
  skip with reason `exception` if it falls in an exception range, skip with reason `exists` if
  the Stufe already has an Übung (any status) on that date, else plan a draft.
- **Limits:** `to - from` ≤ 400 days and at most 60 planned Übungen, else 422. `from ≤ to`.
- **Response:** `{ planned: [{ date }], skipped: [{ date, reason }] }`. With `dryRun: false` the
  planned rows are inserted in one transaction and returned as `created`.
- The admin UI calls it with `dryRun: true` first, shows the list, then submits for real. All
  created Übungen are drafts; leaders fill in mottos and then publish in bulk.

**Time zone.** Every date and time is Europe/Zurich wall-clock time, stored as text, so "14:00"
stays 14:00 across the DST switch. Conversions happen only in two places:
"today" for public lists (`Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' })`, independent
of the server's TZ) and the `.ics` output, which uses `TZID=Europe/Zurich` with an embedded
`VTIMEZONE`, so calendar apps do the DST math.

## 6. The .ics feed

- **URL:** `https://api.st-justus.ch/api/stufen/<slug>/kalender.ics`. The Stufe page links it as
  `webcal://…` ("Kalender abonnieren") and as https for copying.
- **Content:** published and cancelled Übungen of the Stufe from 180 days ago onwards; drafts
  never. Hand-written generator (≈100 lines) in `lib/ics.ts`, no dependency (**Proposal**;
  `ical-generator` would be the alternative).
- **Calendar properties:** `VERSION:2.0`, `PRODID:-//Pfadi St. Justus Flums//Waegwiiser//DE`,
  `CALSCALE:GREGORIAN`, `METHOD:PUBLISH`, `X-WR-CALNAME:Pfadi Flums – <Stufe>`,
  `X-WR-TIMEZONE:Europe/Zurich`, `REFRESH-INTERVAL;VALUE=DURATION:PT6H`, `X-PUBLISHED-TTL:PT6H`,
  plus a static `VTIMEZONE` for Europe/Zurich (CET/CEST rules).
- **Per event:** `UID:uebung-<id>@st-justus.ch` (stable forever), `DTSTAMP` and `LAST-MODIFIED`
  (from `updatedAt`, UTC), `SEQUENCE:<sequence>`, `DTSTART;TZID=Europe/Zurich:<date>T<start>00`,
  `DTEND;TZID=Europe/Zurich:<date>T<end>00`, `SUMMARY` (motto, else "Übung <Stufe>"; prefixed
  "Abgesagt: " when cancelled), `LOCATION` (start location), `DESCRIPTION` (Antreten,
  Abtreten, Tenue, Mitnehmen, Bemerkungen, cancel reason), `STATUS:CONFIRMED` or
  `STATUS:CANCELLED`, `URL:https://st-justus.ch/stufe/<slug>`.
- **Format details:** CRLF line endings, text escaping (`\\`, `\;`, `\,`, `\n`), lines folded at
  75 **octets** (UTF-8, umlauts count double).
- **Headers:** `Content-Type: text/calendar; charset=utf-8`,
  `Content-Disposition: inline; filename="<slug>.ics"`, `Cache-Control: public, max-age=900`,
  `ETag` (hash of the body) with `304` on `If-None-Match`, `Last-Modified` = newest `updatedAt`.
  Unknown slug → 404.

## 7. File uploads

- **Accepted:** `multipart/form-data`, one field `file`, at most 5 MB (Hono `bodyLimit`; Caddy
  `request_body max_size 10MB` as an outer guard). The admin UI re-encodes photos to a JPEG of
  at most 2048 px in the browser first, so phone photos fit and HEIC never reaches the API. The type is decided by sharp's metadata, not
  the client's MIME type: JPEG, PNG, WebP only; `limitInputPixels` 40 MP. HEIC is rejected
  (prebuilt sharp can't decode it; iOS Safari normally converts to JPEG on upload, **Verify**
  with a real iPhone).
- **Processing:** `rotate()` (applies EXIF orientation), then:
  - Leiter photo: square crop (`position: 'attention'`), 640 and 320 px.
  - Lager and album cover: fit inside 1600 px wide, plus 800 px.

  Output WebP quality 80. sharp drops all metadata by default, which removes GPS data too.

- **Storage:** `/data/uploads/<kind>/<uuid>-<width>.webp` on the API's volume; the row stores
  `<kind>/<uuid>`. Replacing or deleting a row deletes its files (best effort, logged on failure).
- **Serving (since phase 3):** the API serves `/files/leiter/<uuid>-<width>.webp` itself with
  `Cache-Control: public, max-age=31536000, immutable` (names never change; anything else is
  404). Simpler than a second volume in Caddy and enough for a few dozen photos; Caddy's
  `encode` and the browser cache do the rest. The API returns ready-made `src`/`srcset` URLs.
- **Backup:** `/data/uploads` is in the nightly off-server backup together with the database.

## 8. Deployment

### Compose (`deploy/compose.yaml`)

| Service | Image                                                                                                              | Details                                                                                                                                                                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`   | built from `apps/api/Dockerfile` (`node:24-slim`, glibc for the sharp and better-sqlite3 binaries, runs as `node`) | `env_file: .env`, volume `./data:/data`, `expose: 8787` (not published), healthcheck on `/api/health`, `restart: unless-stopped`, json-file logging with `max-size: 10m`, `max-file: 3`. Runs migrations at start, after a `VACUUM INTO` snapshot. |
| `caddy` | `caddy:2`                                                                                                          | ports 80, 443, 443/udp; volumes `./Caddyfile`, `caddy_data`, `caddy_config`; same log limits                                                                                                                                                       |

Deploys at first by `deploy.sh` on the VPS (`git pull`, `docker compose up -d --build`).
Building images in GitHub Actions is a later improvement.

### Caddyfile

```
api.st-justus.ch {
	encode zstd gzip
	request_body {
		max_size 12MB
	}
	handle {
		reverse_proxy api:8787
	}
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}
	log
}
```

### Backup and restore

- **Nightly** (systemd timer on the host, 03:00): `docker compose exec -T api node
src/scripts/snapshot.ts` writes a consistent copy with `VACUUM INTO '/data/backup/app.db'`.
  Then `restic backup data/backup data/uploads` to an off-server repository (e.g. a Hetzner
  Storage Box or Backblaze B2), encrypted. Retention: `restic forget --keep-daily 7
--keep-weekly 4 --keep-monthly 12 --prune`. On success it pings a healthchecks.io URL, so a
  missing backup raises an alert (dead-man switch). restic runs on the host, not as an npm
  dependency.
- **Restore** (in `RUNBOOK.md`): `docker compose stop api`; `restic restore latest --target
/tmp/restore`; copy `app.db` to `data/app.db` (delete `app.db-wal` and `app.db-shm`) and
  `uploads/` back; `docker compose start api`; check `/api/health`, one Stufe page and one
  photo. Rehearse once in phase 2 and then every quarter.
- **Uptime:** an external monitor (UptimeRobot or Better Stack, free tier) on
  `https://api.st-justus.ch/api/health` and `https://st-justus.ch/`, alerting by e-mail.

### Environment variables (`deploy/.env.example`)

| Variable                                                                                       | Example / meaning                                                  |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `NODE_ENV`                                                                                     | `production`                                                       |
| `PORT`                                                                                         | `3000`                                                             |
| `DATABASE_PATH`                                                                                | `/data/waegwiiser.db`                                              |
| `UPLOADS_DIR` (optional)                                                                       | default: `uploads` next to the database, i.e. `/data/uploads`      |
| `WEB_ORIGIN`                                                                                   | `https://st-justus.ch` (CORS, trusted origin, redirect targets)    |
| `API_ORIGIN`                                                                                   | `https://api.st-justus.ch` (Better Auth `baseURL`)                 |
| `BETTER_AUTH_SECRET`                                                                           | 32+ random bytes                                                   |
| `MIDATA_ISSUER`                                                                                | `https://db.scout.ch` (discovery = issuer + well-known path)       |
| `MIDATA_CLIENT_ID`, `MIDATA_CLIENT_SECRET`                                                     | from the MiData OAuth app                                          |
| `ADMIN_MIDATA_ID`, `ADMIN_NAME`, `ADMIN_EMAIL`                                                 | seeded admin                                                       |
| `DEV_LOGIN`                                                                                    | `true` in dev only; the API refuses to start with it in production |
| Host only: `RESTIC_REPOSITORY`, `RESTIC_PASSWORD`, storage credentials, `HEALTHCHECK_PING_URL` | used by `backup.sh`, never inside the container                    |

The web environment has `apiUrl` (`http://localhost:3000` / `https://api.st-justus.ch`) and
`devLogin`. As built, the full list with explanations is `deploy/.env.example`.

## 9. Build phases

Phase 1 (cleanup, static site) is done: PR #38.

### Phase 2: skeleton + auth live on the VPS

**Status: built on `feat/phase-2`** (deploy pending: VPS, DNS, MiData app).

Move to the monorepo, create `apps/api` with health, DB, migrations, Better Auth, admin seed,
dev login, `/api/me`; admin shell in the web (login page, guard, logout, "Angemeldet als …");
compose, Caddy, backup, monitor, RUNBOOK.

**Done when:**

- CI is green for web and api.
- `https://api.st-justus.ch/api/health` answers over HTTPS and is monitored.
- The nightly backup has run and one restore was rehearsed from it.
- Locally, dev login reaches the admin shell.
- An uninvited identity is rejected without creating a user.
- The seeded admin logs in with MiData in production. If the MiData app isn't approved yet,
  this one box stays open, and everything else counts.

**First tests:**

- **api:** `/api/health` 200; `/api/me` 401 without a cookie; the dev routes are missing and
  start-up fails when `NODE_ENV=production` and `DEV_LOGIN=true`; the admin seed run twice
  gives one user and one account; migrations apply to an empty DB; the account hook leaves
  all token columns `NULL`; a login callback for an unknown `sub` creates no user (Better Auth
  called with stubbed MiData token and JWKS endpoints); a disallowed origin gets no CORS
  headers.
- **web:** the admin guard redirects to `/admin/login` on 401 and lets a 200 through. This is
  the first real spec, so `|| true` is removed from `test:ci` in this phase.

### Phase 3: Stufen + Leitungsteam + users

**Done when:**

- The admin invites, edits and removes users.
- A leader logs in and edits only their Stufe's description and Leitungsteam (add, edit,
  reorder, photo).
- Leitungsteam photos: one image per leader, resized with sharp to WebP, metadata stripped,
  stored on the `/data/uploads` volume that the nightly backup includes (section 7).
- The public Stufe page shows that content from the API. If the API fails, it falls back to
  the static name and colour.

**First tests:**

- A table-driven permission matrix: anonymous, leader of the Stufe, leader of another Stufe
  and admin, crossed with every mutating route, expecting 401, 200/201/204, 403 and success.
- The "every admin route has a rule" test.
- Duplicate MiData ID gives 409. The last admin can't be removed or demoted. Removing a user
  deletes their sessions.
- Uploads: a text file renamed to `.jpg` is rejected, more than 10 MB gives 413, the output is
  WebP at the expected sizes, and EXIF GPS is gone.
- Web: the Stufe page renders the Leitungsteam from a stubbed client.

### Phase 4: Übungen + .ics

**Done when:**

- A leader creates a semester with "create series", edits, publishes in bulk and cancels.
- The Stufe page shows the next three.
- The feed is subscribed in Google Calendar, Apple Calendar and Outlook, and an edit and a
  cancellation arrive there.

**First tests:**

- **Series:** weekday, inclusive range, exception ranges, the `exists` skip, the caps, and a
  Sunday series across 28 March 2027 that stays at 10:00 local time.
- **Status:** transitions and their errors. Editing a published Übung increments `sequence`.
  Drafts never appear in public endpoints or the feed.
- **"Today":** at `2027-01-09T23:30Z` (00:30 in Zurich) Saturday's Übung is already past.
- **.ics:** a golden-file test covering escaping, 75-octet folding with umlauts, `STATUS:CANCELLED`
  and `TZID`, plus the ETag/304 behaviour.

### Phase 5: Lager, albums

**Done when:**

- Lager are created as drafts, published, listed publicly and shown on their own page with
  the sign-up link.
- Albums are listed on a public page with covers.
- Leaders manage only their Stufe's entries; Abteilung entries are admin only.

**First tests:** duplicate slug gives 409; an unpublished Lager is 404 publicly; a non-https
sign-up or album URL is rejected; a leader can't create a Lager or album with `stufeId: null`;
albums come back newest first.

### Phase 6: launch

**Done when:**

- The WordPress content is migrated, with images through `images:optimize`.
- Old URLs redirect with 301 via a `_redirects` file in the Cloudflare static assets.
- The placeholder data is gone: the Stufe placeholder text, the Altpfader lorem ipsum and the
  duplicate gallery photo.
- The privacy policy is updated: session cookie for admins, MiData login, uploads, VPS server
  logs, Google Maps and pfadiheime embeds, no more Google Calendar iframes.
- DNS is switched, the RUNBOOK is complete and the monitors are on.

**First tests:** a script checks every entry of the redirect map against the built `_redirects`
file in CI. A post-deploy smoke test checks the home page, a Stufe page, a feed and the health
endpoint.

## 10. Dependencies to approve

| Where   | Package                                              | Why                                                               |
| ------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| api     | `hono`, `@hono/node-server`                          | framework, Node adapter                                           |
| api     | `@hono/zod-openapi`, `zod`                           | contract and validation (decided)                                 |
| api     | `drizzle-orm`, `better-sqlite3`                      | ORM (decided), SQLite driver                                      |
| api     | `better-auth`                                        | auth (decided); the Drizzle adapter may be a separate package now |
| api     | `sharp`                                              | image resizing (decided)                                          |
| api dev | `drizzle-kit`, `@types/better-sqlite3`, `typescript` | migrations, types, `tsc --noEmit` in CI                           |
| web     | `hono` (`hono/client` only)                          | typed RPC client (≈6 kB), replaced openapi-fetch in phase 3       |

Not needed: `tsx` (Node type stripping), `concurrently` (`scripts/dev.mjs`), `ical-generator`
(hand-written), a test framework for the API (`node:test`), a UI library.

## 11. Open questions and risks

Resolved in review: identities in `account` and pre-created invitations (accepted), e-mail
(always the real one; MiData's wins on login), domain (`st-justus.ch`), web `Dockerfile`
(removed), Leitungsteam photos (phase 3), description format (plain text), the Better Auth
details (verified against 1.7.30, see section 3).

Still open:

1. **Hitobito end-to-end.** The flow is verified against a fake provider built from MiData's
   real discovery document. Still unconfirmed: the `sub` format in real ID tokens, whether the
   ID token or only `userinfo` carries `email`/`nickname`, and whether MiData sends
   `email_verified`. First check: log in against `pbs.puzzle.ch` with a test OAuth app.
2. **Two hosting targets.** If the VPS is down, the static site still loads but dynamic parts
   don't. The web must degrade gracefully (static Stufe data, a short note).
3. **Pfadihaus embed.** The task mentioned pfadihausverzeichnis.ch, but the code embeds
   `pfadiheime.ch`. Which one is correct?
4. **Second admin person** (bus factor): name still to be decided; RUNBOOK has a section for it.
5. **Runtime choices:** Node type stripping instead of `tsx` (verified in phase 2), and
   `better-sqlite3` (native) instead of `node:sqlite`.
6. **HEIC photos** from phones are rejected. Verify that browsers convert them on upload.
7. **SEO:** content loaded from the API isn't in the initial HTML. Prerendering can come later.
8. **Privacy policy:** mentions Google Calendar iframes (gone) and not the Google Maps and
   pfadiheime.ch embeds; needs the admin login, session cookie and uploads before launch.
