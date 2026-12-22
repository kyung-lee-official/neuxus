# neuxus

Turborepo monorepo for the stateless neuxus API, the stateful chat adapter, a
Bun-served React core UI, and a Vite + React chat SPA.

```text
neuxus/
├── apps/
│   ├── core/
│   │   ├── core-api/        # stateless neuxus API (@neuxus/core-api) :3103
│   │   └── core-web/        # Bun + React core UI (@neuxus/core-web) :3104
│   └── chat/
│       ├── chat-api/        # stateful chat adapter (@neuxus/chat-api) :3010
│       └── chat-web/        # Vite chat SPA (@neuxus/chat-web) :3011
├── packages/
│   └── typescript-config/
└── docs/
```

## Stack

| Piece                    | Role                                                 |
| ------------------------ | ---------------------------------------------------- |
| Postgres (`neuxus`)      | Knowledge, model providers, logs, settings           |
| Postgres (`neuxus-chat`) | Users, memories, sessions, messages                  |
| `apps/core/core-api`     | Business service-token API + admin UI API            |
| `apps/chat/chat-api`     | User API keys, sessions, memory, logs, chat adapter  |
| `apps/core/core-web`     | Bun + React `/neuxus` core settings UI               |
| `apps/chat/chat-web`     | Vite + React chat SPA (users, sessions, chat)        |
| Model providers          | Embedding and synthesis models, configured in the UI |

Both APIs own the `/api` prefix (`core-api` and `chat-api`); local and
production Caddy forward it unchanged.

Client apps authenticate to the core business API with a per-app service token
created in the admin UI at `/neuxus/service-tokens`. There is no env-level
service token.

The core UI has exactly one admin and any number of moderators
(`/neuxus/members`). Moderators can use every screen; only the admin can remove
members or transfer the admin role. Seed the first admin once:

```powershell
cd apps/core/core-api
bun run seed -- --user-id <account-api-user-id>
```

`seed` is a no-op when an admin already exists and validates the id through the
account-api internal API (`ACCOUNT_INTERNAL_URL`). Add moderators, remove them,
and transfer the admin role in `/neuxus/members`.

The chat dialog is being refactored; `/api/query` currently returns `501`. See
[apps/chat/chat-api/README.md](apps/chat/chat-api/README.md).

## Setup

1. Create the neuxus database:

```sql
CREATE DATABASE neuxus;
```

2. Create the env files for the neuxus API and the two web apps:

```powershell
Copy-Item apps/core/core-api/.env.example apps/core/core-api/.env
Copy-Item apps/core/core-web/.env.example apps/core/core-web/.env
Copy-Item apps/chat/chat-web/.env.example apps/chat/chat-web/.env
# edit DATABASE_URL if your local Postgres differs
```

3. Install and migrate the neuxus API:

```powershell
bun install
cd apps/core/core-api
bun run prisma:generate
bun run prisma -- migrate dev --name init
cd ../..
```

Apart from the admin seed above, the neuxus core has no seed data; configure it
through its settings and corpus ingestion. For the chat database, migrations,
seed users, and API surface, see
[apps/chat/chat-api/README.md](apps/chat/chat-api/README.md).

4. Dev:

```powershell
bun run dev
```

Tests that need an isolated database use a throwaway clone whose schema comes
from Prisma migrations, dropped after the command:

```powershell
bun run test-db -- bun test          # neuxus
bun run test-db:chat -- bun test     # neuxus-chat
```

- neuxus API: http://localhost:3103/api
- Chat API: http://localhost:3010/api
- Core UI: `http://localhost:<PORT>` from `apps/core/core-web/.env` (default `3104`, Bun server)
- Chat SPA: `http://localhost:3011` (`vite.config.ts`)
- OpenAPI (neuxus): http://localhost:3103/api/openapi
- OpenAPI (chat): http://localhost:3010/api/openapi
- OpenAPI spec (neuxus): http://localhost:3103/api/openapi/json

The core UI runs as a Bun server using Bun's HTML imports and Tailwind plugin;
the chat SPA runs Vite under Bun. No Node.js install is required. Run a single
app with `bun run dev:core-api`, `bun run dev:chat-api`, `bun run dev:core-web`,
or `bun run dev:chat-web`.

## Docs

- [docs/modern-knowledge-base-design/appendix-b-protocol.md](docs/modern-knowledge-base-design/appendix-b-protocol.md) — stateless neuxus / client app protocol
- [apps/chat/chat-api/README.md](apps/chat/chat-api/README.md) — chat adapter setup, seed users, API
- [apps/chat/chat-web/README.md](apps/chat/chat-web/README.md) — chat SPA setup, routes, env vars
- [OpenAPI (Scalar)](http://localhost:3103/api/openapi) — interactive HTTP API reference, generated from each route's TypeBox schema
- [`docs/modern-knowledge-base-design/`](docs/modern-knowledge-base-design/) — KB pipeline (corpus → ingest → chunkify → embed; query → synthesis)
