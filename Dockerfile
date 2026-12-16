# syntax=docker/dockerfile:1

# Independent images for the neuxus core apps.
# Build from the repository root with `--target core-api` or `--target core-web`.

FROM oven/bun:1.4.5 AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock bunfig.toml turbo.json ./
COPY apps/core/core-api/package.json ./apps/core/core-api/package.json
COPY apps/core/core-web/package.json ./apps/core/core-web/package.json
COPY apps/chat/chat-api/package.json ./apps/chat/chat-api/package.json
COPY apps/chat/chat-web/package.json ./apps/chat/chat-web/package.json
COPY packages ./packages

# The build context has no .git or git binary. The root `prepare` script runs
# `lefthook install`, so remove only that script before installing dependencies.
RUN bun -e 'const fs = require("node:fs"); const p = JSON.parse(fs.readFileSync("package.json", "utf8")); delete p.scripts.prepare; fs.writeFileSync("package.json", JSON.stringify(p, null, 2));'
RUN bun install --frozen-lockfile

FROM deps AS src
COPY apps/core ./apps/core
COPY apps/chat ./apps/chat
COPY packages ./packages

# Prisma generate needs a URL in the config but does not connect.
FROM src AS build-core-api
RUN cd apps/core/core-api \
  && DATABASE_URL=postgresql://build:build@localhost:5432/build bun x prisma generate

FROM src AS build-core-web
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
RUN printf 'VITE_API_URL=%s\n' "$VITE_API_URL" > apps/core/core-web/.env.production
RUN bunx turbo run build --filter=@neuxus/core-web

FROM oven/bun:1.4.5 AS core-api
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update \
  && apt-get install -y --no-install-recommends git git-lfs openssh-client ca-certificates \
  && git lfs install --system \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./package.json
COPY --from=deps /app/bun.lock ./bun.lock
COPY --from=deps /app/bunfig.toml ./bunfig.toml
COPY --from=build-core-api /app/apps/core/core-api ./apps/core/core-api
WORKDIR /app/apps/core/core-api
EXPOSE 3008
CMD ["bun", "run", "start"]

FROM oven/bun:1.4.5 AS core-web
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build-core-web /app/apps/core/core-web/package.json ./package.json
COPY --from=build-core-web /app/apps/core/core-web/server.ts ./server.ts
COPY --from=build-core-web /app/apps/core/core-web/dist ./dist
EXPOSE 3009
CMD ["bun", "run", "start"]
