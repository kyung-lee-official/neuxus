# @neuxus/core-api

Bun + Elysia HTTP API for neuxus. Owns the `/api` prefix (port `3008`) and
serves two planes: the business API (service tokens) and the admin UI API
(OIDC session cookie). OpenAPI lives at `/api/openapi`.

## Commands

| Command                          | Purpose                                           |
| -------------------------------- | ------------------------------------------------- |
| `bun run dev`                    | Watch mode, loads `.env`                          |
| `bun run start`                  | Production entry (`src/index.ts`)                 |
| `bun test`                       | Unit tests                                        |
| `bun run check-types`            | `tsc --noEmit`                                    |
| `bun run prisma -- <args>`       | Prisma CLI (migrations)                           |
| `bun run prisma:generate`        | Regenerate the client into `src/generated/prisma` |
| `bun run seed -- --user-id <id>` | Seed the one admin; no-op when already seeded     |

## Environment

Copy `.env.example` to `.env`.

| Variable                                           | Purpose                                                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                     | Postgres (`neuxus`), pgvector required                                                     |
| `PORT`                                             | Listen port, default `3008`                                                                |
| `ACCOUNT_ISSUER`                                   | account-api OIDC issuer, e.g. `https://iam.example.com/api/auth`                           |
| `NEUXUS_URL`                                       | Public origin of this app (OIDC redirect base)                                             |
| `NEUXUS_CLIENT_ID` / `NEUXUS_CLIENT_SECRET`        | OIDC client registered in omni-cbd `deploy/apps.yaml`                                      |
| `NEUXUS_SESSION_SECRET`                            | Encrypts `BffSession` tokens                                                               |
| `ACCOUNT_INTERNAL_URL` / `ACCOUNT_INTERNAL_SECRET` | account-api `/api/internal/*` base and bearer secret, used by `seed` and the member picker |
| `CORPUS_DATA_DIR`                                  | Corpus checkout root, default `src/data/corpus`                                            |
| `CORPUS_GIT_TIMEOUT_MS`                            | Per-command git timeout                                                                    |

`GIT_SSH_COMMAND` (set by `deploy/compose.yaml`) points git at the read-only
corpus deploy key; `src/modules/knowledge/corpus/git.ts` opts in with
`unsafe.allowUnsafeSshCommand`.

## Auth

- **Business routes** (`/api/v1/*`, `/api/retrieve`, `/api/knowledge-bases`)
  require `Authorization: Bearer nxs_...`. Tokens live in `app_service_tokens`
  and are created in `/neuxus/service-tokens`; there is no env-level token.
- **Admin routes** (`/api/admin/*`) use the `__Host-neuxus_session` cookie
  created by the OIDC BFF in `src/modules/admin-auth`.
- `app_members` holds exactly one `admin` plus any number of `moderator` rows.
  Moderators may use every route; `requireAdmin` guards only member removal and
  admin transfer.

## Modules

`src/modules/`: `admin-auth`, `members`, `service-tokens`, `knowledge`
(`corpus`, `retriever`, `chunkifier`, `ingest`, `pages`), `model-providers`,
`retrieve`, `messages`, `models`, `log`, `server-setting`, `health`.

`src/index.ts` mounts everything; each module has `route.ts` (HTTP),
`service.ts` (logic), and `dal.ts` (queries).

## Data

`prisma/schema.prisma` is the source of truth. Apply migrations with
`bun run prisma -- migrate dev`; the deploy workflow runs
`prisma migrate deploy` on the direct connection. The generated client is
gitignored. Embeddings are
`vector` columns on `kb_children` and `kb_image_descriptions`, scanned exactly
(no ANN index). `POST /api/admin/server-setting/nuke` drops the whole `public`
schema.
