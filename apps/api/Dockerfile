# API image. Build from the repository root (the workspace lockfile lives there):
#   docker build -f apps/api/Dockerfile .
FROM node:24-bookworm-slim AS deps
WORKDIR /app
# Build tools only in case better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# npm keeps drizzle-kit (dev only; an optional peer of better-auth) and its build tooling
# despite --omit=dev. Migrations are plain SQL applied by drizzle-orm, so drop them.
RUN npm ci --workspace apps/api --omit=dev --no-audit --no-fund \
  && rm -rf node_modules/drizzle-kit node_modules/@drizzle-team node_modules/tsx \
    node_modules/esbuild node_modules/@esbuild node_modules/@esbuild-kit

FROM node:24-bookworm-slim
ENV NODE_ENV=production \
  PORT=3000 \
  DATABASE_PATH=/data/waegwiiser.db
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY apps/api/package.json apps/api/
COPY apps/api/drizzle apps/api/drizzle
COPY apps/api/scripts apps/api/scripts
COPY apps/api/src apps/api/src
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "src/server.ts"]
