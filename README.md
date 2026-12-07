# neuxus

Turborepo monorepo for the stateless neuxus API, the stateful chat adapter, and
two Vite + React SPAs (core UI and chat).

```text
neuxus/
├── apps/
│   ├── api/                 # stateless neuxus API (@neuxus/api) :3001
│   ├── api-chat/            # stateful chat adapter (@neuxus/api-chat) :3002
│   ├── web/                 # Vite core SPA (@neuxus/web), PORT from .env.local
│   └── web-chat/            # Vite chat SPA (@neuxus/web-chat), PORT from vite.config.ts
├── packages/
│   └── typescript-config/
└── docs/
```

## Stack

| Piece                    | Role                                                 |
| ------------------------ | ---------------------------------------------------- |
| Postgres (`neuxus`)      | Knowledge, model providers, logs, settings           |
| Postgres (`neuxus-chat`) | Users, memories, sessions, messages                  |
| `apps/api`               | Service-token API: knowledge, models, logs, settings |
| `apps/api-chat`          | User API keys, sessions, memory, logs, chat adapter  |
| `apps/web`               | Vite `/neuxus` core settings SPA                     |
| `apps/web-chat`          | Vite + React chat SPA (users, sessions, chat)        |
| Model providers          | Embedding and synthesis models, configured in the UI |

The chat dialog is being refactored; `/query` currently returns `501`. See
[apps/api-chat/README.md](apps/api-chat/README.md).

## Setup

1. Create the neuxus database:

```sql
CREATE DATABASE neuxus;
```

2. Create the env files for the neuxus API and the two web apps:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.local.example apps/web/.env.local
Copy-Item apps/web-chat/.env.example apps/web-chat/.env.local
# edit DATABASE_URL if your local Postgres differs
```

3. Install and migrate the neuxus API:

```powershell
bun install
cd apps/api
bun run prisma:generate
bun run prisma -- migrate dev --name init
cd ../..
```

The neuxus core has no seed data; configure it through its settings and corpus
ingestion. For the chat database, migrations, seed users, and API surface, see
[apps/api-chat/README.md](apps/api-chat/README.md).

4. Dev:

```powershell
bun run dev
```

- neuxus API: http://localhost:3001
- Chat API: http://localhost:3002
- Core UI: `http://localhost:<PORT>` from `apps/web/.env.local` (default `3000`)
- Chat SPA: `http://localhost:3005` (`vite.config.ts`)
- OpenAPI (neuxus): http://localhost:3001/openapi
- OpenAPI (chat): http://localhost:3002/openapi
- OpenAPI spec (neuxus): http://localhost:3001/openapi/json

Both SPAs run Vite under Bun (`bun --bun vite`), so no Node.js install is
required. Run a single app with `bun run dev:api`, `bun run dev:api-chat`,
`bun run dev:web`, or `bun run dev:web-chat`.

## Docs

- [docs/modern-knowledge-base-design/appendix-b-protocol.md](docs/modern-knowledge-base-design/appendix-b-protocol.md) — stateless neuxus / client app protocol
- [apps/api-chat/README.md](apps/api-chat/README.md) — chat adapter setup, seed users, API
- [apps/web-chat/README.md](apps/web-chat/README.md) — chat SPA setup, routes, env vars
- [OpenAPI (Scalar)](http://localhost:3001/openapi) — interactive HTTP API reference, generated from each route's TypeBox schema
- [`docs/modern-knowledge-base-design/`](docs/modern-knowledge-base-design/) — KB pipeline (corpus → ingest → chunkify → embed; query → synthesis)
