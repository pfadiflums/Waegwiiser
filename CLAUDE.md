# CLAUDE.md

Guidance for Claude Code when working in this repository.

Wägwiiser is the website of Pfadi St. Justus Flums: a static Angular 22 site (public pages)
plus a small API (`apps/api`) with a MiData login and an admin area that is being built in
phases; see "Target architecture" and `docs/plan/backend-v2.md`. The README and all UI text are in German (de-CH):
keep user-facing text in German. Code, comments and commit messages are in English.

## Layout and commands

npm workspaces: `apps/web` (Angular) and `apps/api` (Hono). Run commands from the root:

- `npm run dev`: API (:3000) and web (:4200) together; copy `apps/api/.env.example` to
  `apps/api/.env` first (dev login enabled). `npm start`: web only
- `npm run build` (all apps) / `npm run build:web` (to `apps/web/dist/Waegwiiser/browser`)
- `npm run lint`, `npm test`: all workspaces
- `npm run format` / `npm run format:check`: Prettier over the repo (printWidth 100, single quotes)
- `npm run images:optimize -w apps/web [files…]`: PNG/JPEG under `apps/web/public/assets/images`
  → WebP variants
- Web tests: Karma/Jasmine. API tests: `node:test` (`apps/api/test`, incl. a fake MiData).
- After changing API routes: `npm run openapi -w apps/api` (the committed `openapi.json` is
  documentation; a test checks it is current). The web's RPC types come from
  `apps/api/dist/types` (`tsc -p tsconfig.rpc.json`, git-ignored), emitted automatically before
  web start/build/test and in watch mode by `npm run dev`.
- After changing `apps/api/src/db/schema.ts`: `npm run db:generate -w apps/api`; commit the
  migration in `apps/api/drizzle/` (applied on start).
- Invite a user: `node scripts/invite.ts --midata-id … --email … --name … [--stufe <slug>]… [--admin]`
  (in apps/api; the same `inviteUser()` as `POST /api/admin/users`).

CI (`.github/workflows/pr-validation.yml`) runs on PRs to `main` and `develop`: lockfile
registry check, `npm ci`, lint (incl. `tsc` for the API), format check, tests, build (web and
API image). Work happens on
feature branches off `develop`; `main` gets changes via PR. The tag `pre-backend-removal`
marks the last commit that still had the old admin area and API client.

## Current state

**API** (`apps/api`): `src/config.ts` validates the env (fails closed: no `NODE_ENV` means
production), `src/auth.ts` holds the Better Auth setup, routes live in `src/routes/` and are
mounted under `/api` in `src/app.ts` (CORS for `WEB_ORIGIN` only; mutating requests must
carry that Origin). Endpoints: `GET /api/health`, session (`/api/me`, `/api/login`,
`/api/logout`), Better Auth under `/api/auth/*`, public `GET /api/stufen[/:slug]` (no user
data), public Übungen and the `.ics` feed per Stufe (`/api/stufen/:slug/uebungen`,
`/api/stufen/:slug/kalender.ics`), and `/api/admin/*` (Stufe description, Leitungsteam with
photos, Übungen with series, users). Übung dates and times are Europe/Zurich wall-clock text;
only `src/time.ts` converts (no date library). Every change to a published or cancelled Übung
increments its `sequence` (`nextSequence()` in `src/uebungen.ts`). Every
`/api/admin/*` request needs a session (`requireSession` in `src/access.ts`); every write
calls `authorize()` there (admin, or editor of the resource's Stufe). A new write route
must be added to the matrix in `test/permissions.test.ts` (a test checks). Errors are
`{ error: { code, message } }`; messages meant for users are German. Photos (`src/photos.ts`):
sharp decodes JPEG/PNG/WebP (no HEIC), square WebP at 320/640 px without metadata, stored in
`UPLOADS_DIR` (default `uploads` next to the database, i.e. `/data/uploads`, backed up) and
served by the API under `/files` with immutable caching. Deployment files are in `deploy/`;
operations in `RUNBOOK.md`.

Paths below are relative to `apps/web/`.

**Admin** (`src/app/feature/admin/`, lazy under `/admin`): login page, then a shell with
Stufen list, Stufe editor and (admins only, `requireAdmin`) the users page. `requireSession`
asks `GET /api/me` on each navigation. API calls go through `API_CLIENT`
(`core/api/client.ts`, Hono RPC); `ok()` in `admin/api.ts` unwraps a response or throws the
API's message, `Toasts.save()` runs a write with a busy flag and a toast, `Confirm.ask()`
asks before deleting. Load data in `ngOnInit` or from `paramMap`, not with `resource()`: any
Angular core API used in a lazy chunk still lands in the initial bundle (`resource()` ≈ 7 kB). Admin styles are a separate `admin.css` bundle
(attached by `loadAdminStyles`); `styles.css` excludes the admin folder via `@source not`, so
the public CSS doesn't grow. Shared tokens are in `src/theme.css`.

**Routes** (`src/app/app.routes.ts`): the public pages sit under the lazy `PublicLayout`:
`/home`, `/stufe/:slug`, `/abteilung/{abteilungsleitung,abteilungskomitee,altpfader}`,
`/pfadihaus`, `/impressum`, `/datenschutz`; unknown paths redirect to `/home`. Every route
uses `loadComponent` and sets a `title`, which `AppTitleStrategy` (`core/title-strategy.ts`)
formats as `<page> · Pfadi St. Justus Flums`. The Stufe page sets the Stufe name itself.

**Content** lives in the code. `shared/data/stufen.ts` is the single source for the four
Stufen (slug, name, colour) plus a placeholder description; the home tiles and the Stufe page
render from it. `environment.stufenSource` (`'static'` in production until phase 6, `'api'` in
development) makes the `/stufe/:slug` route load either the static page or
`stufe-detail/api/`, which shows description, Leitungsteam, the next Übungen and the calendar
subscription from the API, and a calm "Infos gerade nicht verfügbar" when a request fails. The Pfadihaus page embeds a Google Maps iframe and the pfadiheime.ch
occupancy calendar. "Mitglied werden" is a `mailto:` link.

**Styling** (`src/styles.css`, Tailwind v4):

- Design tokens are in `@theme` and double as utilities: brand colours (`primary`, `accent`,
  `muted`, `dark`, `app-bg`, one per Stufe), radii, and fluid clamp-based sizes
  (`text-display`, `text-heading`, `spacing-section`, `spacing-flow-*`, `spacing-block-*`,
  `spacing-hero-lift`, …). Reuse them instead of adding breakpoint-specific sizes.
- Base rules hang off `.public-app` (the layout root) inside `@layer base`, so utilities win.
- `lg` is customised to 62rem. The `container` utility is overridden to 2rem side padding
  (inherited from the former spartan preset); the clamp padding in the `.container` base rule
  never applies. Keep it that way unless the layout is redesigned on purpose.
- Fonts are self-hosted via `@fontsource-variable/{outfit,inter}`. No Google Fonts.

**`<app-hero-decoration />`** is absolutely positioned. The wrapping `.container` needs
`relative max-[1900px]:overflow-x-hidden`, the hero section above it `relative z-2` plus a
`mb-hero-lift*` margin, and the content after it `relative z-3`. With `topClass`, always give
both breakpoints (e.g. `top-30 max-md:top-40`). Below `md` the photo is not downloaded at all;
from `md` to `xl` it scales down (`scale-55`/`scale-70`).

**Images**: photos are WebP variants `<name>-<width>.webp` in `public/assets/images/`, made by
`scripts/optimize-images.mjs` (sharp, never upscales). Register them as a `ResponsiveImage`
(`shared/utils/responsive-image.ts`) and use `imageSrc()`/`imageSrcset()` with explicit
`width`/`height` and a correct `sizes`. Delete the source PNG/JPEG after converting.

**Deployment**: Cloudflare Workers static assets (`wrangler.jsonc` in the repo root, serving
`apps/web/dist/Waegwiiser/browser` with SPA fallback). Don't change it without asking.

## Target architecture (decided)

- **Monorepo**: `apps/web` (the Angular app) and `apps/api` (new).
- **Domain**: web at `https://st-justus.ch` (`www` redirects there), API at
  `https://api.st-justus.ch`. Different origins, same site: CORS with credentials for exactly
  the web origin, Better Auth `trustedOrigins` = the web origin.
- **Runtime**: Node 24 everywhere (`.nvmrc`, CI, API image). The API runs TypeScript directly
  via Node's type stripping (no build step, no `tsx`); tests use `node:test`.
- **API**: Hono + SQLite via Drizzle, on our own VPS with Docker Compose and Caddy (HTTPS).
  Nightly off-server backup of the SQLite file (and uploads), an uptime monitor, `RUNBOOK.md`.
- **Contract**: routes defined with `@hono/zod-openapi`; the web uses Hono RPC (`hc<ApiRoutes>`,
  `credentials: 'include'`) with a type-only import of `ApiRoutes` from the API's emitted
  declarations (`@waegwiiser/api-types` → `apps/api/dist/types/rpc.d.ts`), so no API code is
  bundled. Routes must be chained (`.openapi(...).openapi(...)`, `mountRoutes` in `app.ts`) for
  the types to add up. `openapi.json` is documentation only. Never hand-write request/response
  types the routes define (use `InferResponseType`/`InferRequestType`). Everything lives under
  `/api`.
- **Auth**: Better Auth with MiData (hitobito) as a generic OIDC provider (scopes
  `openid name email`, discovery via `/.well-known/openid-configuration`). MiData is only used
  at login: no MiData tokens are stored. Session = HttpOnly, Secure, `SameSite=Lax` cookie on
  the API host. A dev-only login exists locally (`NODE_ENV=development` + explicit flag only).
- **Better Auth (pinned exactly)**: `disableSignUp: true` (never create a user on OAuth login;
  `disableImplicitSignUp` alone can be bypassed by the client), `accountLinking.enabled: false`,
  `updateAccountOnSignIn: false` (no tokens stored). Tests guard all three.
- **Access**: invitation only: a pre-created `user` (real e-mail) plus `account`
  (`providerId = 'midata'`, `accountId` = MiData person ID = OIDC `sub`). Better Auth's
  `account` table is the identities table, so other providers can be added later. On login,
  name and e-mail are refreshed from MiData. The admin is seeded from env variables.
- **Permissions**: a leader edits only their own Stufe(n); the admin edits everything.
  Enforced in the API, never only in the UI.
- **Features**: Stufe description (plain text with line breaks) and Leitungsteam (manual
  entries, one photo per leader resized with sharp to WebP, metadata stripped); Übungen with "create series" (weekday, time, date range, exceptions → drafts),
  edit/publish/cancel; public next Übungen; one `.ics` feed per Stufe (cancelled ones stay with
  `STATUS:CANCELLED`); Lager pages with an external sign-up link; photo albums as links to
  external albums. The Pfadihaus calendar stays an external embed.
- **Not building**: dashboard, documents, settings, search, e-mail/push notifications,
  registrations, bookings, MiData sync, a client-side HTTP cache.
- **Admin UI**: plain Tailwind plus a few small components of our own. No UI library.

## Working rules

- **No secrets in the repo.** Client secrets, `BETTER_AUTH_SECRET`, backup credentials and
  the like live in env files on the server or in CI secrets. Commit only `.env.example`.
- **Lockfile only with `registry.npmjs.org` URLs.** A local install through a company mirror
  writes its host into `package-lock.json`, and CI rejects it. Rewrite such URLs before
  committing (the tarball hashes are identical).
- **Ask before adding a dependency**, including dev dependencies. Prefer the platform (Node
  built-ins, `fetch`, Angular) and a few lines of our own code.
- **Permissions are checked server-side** on every mutating endpoint, scoped to the Stufe of
  the resource. UI checks are only cosmetic.
- **No client-side HTTP cache.** Use HTTP caching headers on the API where it helps (e.g. the
  `.ics` feed).
- **Keep things small.** No speculative abstractions, no features from the "not building" list.
- Line endings are LF (`.gitattributes`). Don't commit `docs/` drafts unless asked.

## Conventions (Angular 22)

- Standalone components without `standalone: true`, no explicit `OnPush` (v22 default; set
  `Eager` only on purpose). `input()`/`output()`/`viewChild()`, `inject()`, the `host` object
  instead of `@HostBinding`/`@HostListener`, native control flow, class/style bindings instead
  of `ngClass`/`ngStyle`.
- Signals for state, `computed()` for derived values; `effect()` only to sync with the outside
  world (e.g. the document title), never to load data.
- Still on `provideZoneChangeDetection` (not zoneless yet).

## Check on upgrades

- **Better Auth** (pinned exactly; read the changelog, run the API tests):
  - the origin/CSRF check is still on with `advanced.disableOriginCheck: false` (Better Auth
    disables it by itself in test environments);
  - `disableSignUp`, `accountLinking.enabled: false` and `updateAccountOnSignIn: false` keep
    their meaning (tests guard them);
  - `internalAdapter.createSession` and `setSessionCookie` still exist (dev login).
- **drizzle-kit**: still pulled in as an optional peer of better-auth? The API Dockerfile
  deletes it and its tooling after `npm ci`; adjust the list if its dependencies change.
- **Hono / @hono/zod-openapi**: the web's RPC types still resolve (`npm run build:web`) and
  stay specific (no `any` in `InferResponseType`).

## Deliberate decisions: don't "fix"

- **Brand colours as text fail WCAG contrast on purpose** (`text-primary`, `text-biber`,
  Stufe-coloured headings, tile labels on Wölfe/Pios). Leave them even when Lighthouse or AXE
  flags them. All other a11y is in place (skip link, focus styles, ARIA in the nav, iframe
  titles, `lang="de-CH"`).
- **The Pfadihaus gallery tracks by `$index`** because `gallery-4` is listed three times on
  purpose until there are distinct photos.
