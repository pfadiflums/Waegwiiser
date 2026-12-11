# CLAUDE.md

Guidance for Claude Code when working in this repository.

Wägwiiser is the website of Pfadi St. Justus Flums. Today it is a **static Angular 22 site**
(public pages only, no backend). A small new backend and admin area are planned; see "Target
architecture" and `docs/plan/backend-v2.md`. The README and all UI text are in German (de-CH):
keep user-facing text in German. Code, comments and commit messages are in English.

## Commands

- `npm start`: dev server on http://localhost:4200
- `npm run build`: production build to `dist/Waegwiiser/browser`
- `npm run lint`: ESLint over TS and templates
- `npm run format` / `npm run format:check`: Prettier (printWidth 100, single quotes)
- `npm test`: Karma/Jasmine. There are no specs yet, and `test:ci` ends in `|| true` because
  Karma exits 1 on an empty suite. Remove `|| true` together with the first real spec.
- `npm run images:optimize [files…]`: turn PNG/JPEG under `public/assets/images` into WebP variants

CI (`.github/workflows/pr-validation.yml`) runs on PRs to `main` and `develop`: lockfile
registry check, `npm ci`, lint, format check, tests, production build. Work happens on
feature branches off `develop`; `main` gets changes via PR. The tag `pre-backend-removal`
marks the last commit that still had the old admin area and API client.

## Current state

**Routes** (`src/app/app.routes.ts`): everything sits under the lazy `PublicLayout`:
`/home`, `/stufe/:slug`, `/abteilung/{abteilungsleitung,abteilungskomitee,altpfader}`,
`/pfadihaus`, `/impressum`, `/datenschutz`; unknown paths redirect to `/home`. Every route
uses `loadComponent` and sets a `title`, which `AppTitleStrategy` (`core/title-strategy.ts`)
formats as `<page> · Pfadi St. Justus Flums`. The Stufe page sets the Stufe name itself.

**Content** lives in the code. `shared/data/stufen.ts` is the single source for the four
Stufen (slug, name, colour) plus a placeholder description; the home tiles and the Stufe page
render from it. The Pfadihaus page embeds a Google Maps iframe and the pfadiheime.ch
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

**Deployment**: Cloudflare Workers static assets (`wrangler.jsonc`, SPA fallback). The
`Dockerfile` (`serve -s`) is an alternative. Don't change either without asking.

## Target architecture (decided)

- **Monorepo**: `apps/web` (this Angular app) and `apps/api` (new). Not migrated yet.
- **API**: Hono + SQLite via Drizzle, on our own VPS with Docker Compose and Caddy (HTTPS).
  Nightly off-server backup of the SQLite file (and uploads), an uptime monitor, `RUNBOOK.md`.
- **Contract**: `@hono/zod-openapi` → `openapi.json` → typed Angular client. Never hand-write
  request/response types that the contract already defines.
- **Auth**: Better Auth with MiData (hitobito) as a generic OIDC provider (scopes
  `openid name email`, discovery via `/.well-known/openid-configuration`). MiData is only used
  at login: no MiData access or refresh tokens are stored. Session = HttpOnly cookie; the API
  is on `api.<domain>` (same site as the web). A dev-only login exists locally.
- **Access**: invitation only, by MiData person ID (= OIDC `sub`). Logins are identities
  (user, provider, subject) so other providers can be added later. The admin is seeded from
  an env variable.
- **Permissions**: a leader edits only their own Stufe(n); the admin edits everything.
  Enforced in the API, never only in the UI.
- **Features**: Stufe description and Leitungsteam (manual entries, photo upload resized with
  sharp); Übungen with "create series" (weekday, time, date range, exceptions → drafts),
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

## Deliberate decisions: don't "fix"

- **Brand colours as text fail WCAG contrast on purpose** (`text-primary`, `text-biber`,
  Stufe-coloured headings, tile labels on Wölfe/Pios). Leave them even when Lighthouse or AXE
  flags them. All other a11y is in place (skip link, focus styles, ARIA in the nav, iframe
  titles, `lang="de-CH"`).
- **The Pfadihaus gallery tracks by `$index`** because `gallery-4` is listed three times on
  purpose until there are distinct photos.
