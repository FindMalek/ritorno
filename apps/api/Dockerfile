# Build context is the repo root: docker build -f apps/api/Dockerfile .
FROM node:25-alpine AS pruner
RUN npm install -g turbo@2.11.9
WORKDIR /app
COPY . .
RUN turbo prune api --docker

FROM node:25-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile --prod

# Bun runs the TypeScript sources directly, there is no build step.
FROM oven/bun:1.4.5-alpine AS base
WORKDIR /app
ENV NODE_ENV=production PORT=3001
COPY --from=deps --chown=bun:bun /app ./
COPY --from=pruner --chown=bun:bun /app/out/full/ ./
# Reported by /health; the deploy waits until it matches the commit it asked for.
ARG GIT_SHA=""
ENV GIT_SHA=$GIT_SHA
USER bun

# The job worker alone, no http server: docker build --target worker -f apps/api/Dockerfile .
FROM base AS worker
CMD ["bun", "apps/api/src/worker.ts"]

FROM base AS runner
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3001/health >/dev/null || exit 1
CMD ["bun", "apps/api/src/index.ts"]
