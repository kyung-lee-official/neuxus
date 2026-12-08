# apps/chat/chat-api

Stateful chat adapter for neuxus. It owns end-user identity, chat sessions,
messages, and personal memory. `/api/query` loads the session history and personal
memory, calls the stateless neuxus API for knowledge-base-enriched synthesis,
and persists both messages.

## Responsibilities

- User accounts and API-key auth
- Chat sessions and messages
- Personal memory (`/api/remember`)
- User data export
- Structured app logging (`app_log`, `app_log_settings`)
- Durable agent runs (`agent_runs`, `agent_events`) with retry and event replay
- Chat dialog: calls `POST /api/v1/messages` on the neuxus API
  (`NEUXUS_API_URL`, `NEUXUS_SERVICE_TOKEN`) and runs chat-owned tools such as
  `fetch_url` and durable `question`; tool credentials and budgets are
  configured in the admin UI

It does not own knowledge, model providers, logs, or server settings. Those
belong to `apps/core/core-api`.

## Stack

| Piece                    | Role                                                                 |
| ------------------------ | -------------------------------------------------------------------- |
| Bun + Elysia             | HTTP API on `:3010`                                                  |
| Postgres (`neuxus-chat`) | Users, memories, sessions, messages, runs, questions, settings, logs |
| Prisma                   | Schema and migrations                                                |
| User API keys            | `Authorization: Bearer <api-key>`                                    |
| `apps/chat/chat-web`     | Chat SPA (`@neuxus/chat-web`)                                        |

The chat database is separate from the neuxus database. Do not import code from
`apps/core/core-api`; call it over HTTP.

## Query and agent loop

`POST /api/query` and `POST /api/query/stream` use `prepareAsk()` to load the session
history and personal memory, then `runAgent()` to drive the model/tool loop.
Each model call goes to neuxus `POST /api/v1/messages` with the current transcript
and the available tool definitions.

`runAgent()` follows the standard tool loop:

1. Call the model with `messages` and `tools`.
2. If the response has no `tool_use` blocks, return its text as the final answer.
3. Execute every `tool_use` block from the registry. A lone `question` in a
   durable run pauses the run until the user answers.
4. Append the assistant `tool_use` content and a user `tool_result` message to
   the transcript.
5. Call the model again with the updated transcript.
6. Stop when the model returns without tool calls, or when the loop limit is
   reached.

The chat request carries `knowledgeBaseIds`; the chat UI is multi-select, and a
single-KB request is a one-element array. Core retrieval warnings are propagated
to the chat UI.

Tools are owned and executed by `api-chat`. neuxus only forwards their
definitions and returns the model's `tool_use` blocks.

### Tools and runtime contract

Tools live in `src/modules/tools/`; add a new tool by implementing `Tool` and
registering it in the `TOOLS` array. neuxus only forwards tool definitions and
returns `tool_use` blocks; `api-chat` executes them.

The normative contract for run lifecycle, tool execution, model calls,
persistence, SSE event schemas, security, budgets, and open decisions is in
[`docs/agent-runtime.md`](./docs/agent-runtime.md).

Current summary:

- `fetch_url` uses DeepSeek's Fetch API; configure its key in the admin agent
  settings.
- `question` asks the user and pauses the durable run until answered.
- `/api/query` runs the same tool loop without a stream.
- `/api/query/stream` emits `start`, `delta`, `tool_call`, `tool_result`, `done`,
  and `error`; it does not expose durable `question`.
- `/api/query/async` queues a durable run; its event log can be replayed from
  `/api/query/runs/:runId/events`.
- Partial core retrieval warnings are forwarded to the chat UI.
- The chat UI uses durable runs and supports pausing on `question`, answering,
  then resuming.
- Only the final assistant text is persisted in `app_messages`; the durable run
  log retains tool calls and transcripts.

## Setup

1. Create the database:

```sql
CREATE DATABASE "neuxus-chat";
```

2. Create the env file:

```powershell
Copy-Item apps/chat/chat-api/.env.example apps/chat/chat-api/.env
```

Set:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/neuxus-chat
PORT=3010
NEUXUS_API_URL=http://localhost:3008/api
NEUXUS_SERVICE_TOKEN=<token created in the core admin UI → Service tokens>
```

Agent settings (DeepSeek API key, tool iterations, stream timeout, run attempts)
are stored in the `agent_settings` table and configured by an admin at
`/chat/settings` after signing in.

3. Install, generate, and migrate (from `apps/chat/chat-api`):

```powershell
bun install
bun run prisma:generate
bun run prisma -- migrate dev --name init
```

For an existing database, apply the latest migration and restart the app:

```powershell
bun run prisma -- migrate dev --name agent-runtime
```

4. Seed chat users (optional; from `apps/chat/chat-api`):

```powershell
bun run seed
```

From the monorepo root, use `bun run seed:chat-api`.

5. Dev:

```powershell
bun run dev
```

From the monorepo root, use `bun run dev:chat-api`.

- API: http://localhost:3010/api
- OpenAPI docs: http://localhost:3010/api/openapi
- OpenAPI spec: http://localhost:3010/api/openapi/json

## Seed users

| User id                                      | Role   | Default API key   |
| -------------------------------------------- | ------ | ----------------- |
| `haewon`                                     | admin  | `demo-key-haewon` |
| `lily`, `sullyoon`, `bae`, `jiwoo`, `kyujin` | member | `demo-key-<id>`   |

Without seed, the first created account becomes `admin`; later accounts are
`member`. The neuxus core itself has no seed data.

## Logging

The chat app has its own structured log system, mirroring `apps/core/core-api`:

- `app_log` stores log rows (`level`, `msg`, `name`, `meta`, optional `userId`,
  `createdAt`).
- `app_log_settings` is the singleton sink configuration row (`id = "default"`).
- `Logger.child(...)` writes through the bounded `PostgresTransport` queue.
- The supported sink configurations are `["postgres"]` or
  `["console", "postgres"]`; `postgres` is mandatory and writes rows into
  `app_log`. The default is `["console", "postgres"]`.
- `GET /api/users/:id/logs` pages a user's own `app_log` rows.
- Log settings and purge are admin-only:
  `GET/PUT /api/log/settings`, `POST /api/log/settings/reset`, `POST /api/log/purge`.

The schema contains these tables; run the migration you create for them before
starting the app.

## API

| Method   | Path                                                  | Auth                 | Purpose                           |
| -------- | ----------------------------------------------------- | -------------------- | --------------------------------- |
| `GET`    | `/api/health`                                         | none                 | Liveness                          |
| `GET`    | `/api/users`                                          | none                 | List users (sign-in screen)       |
| `POST`   | `/api/users`                                          | first user or Bearer | Create a user                     |
| `GET`    | `/api/users/:id`                                      | none                 | Get a user                        |
| `PATCH`  | `/api/users/:id`                                      | Bearer               | Rotate/set the API key            |
| `DELETE` | `/api/users/:id`                                      | Bearer               | Delete a user (cascades)          |
| `GET`    | `/api/users/:id/data`                                 | Bearer               | Memories, sessions, messages      |
| `GET`    | `/api/users/:id/logs`                                 | Bearer               | Paged user logs from `app_log`    |
| `DELETE` | `/api/users/:id/memories/:memoryId`                   | Bearer               | Delete a memory                   |
| `GET`    | `/api/sessions`                                       | Bearer               | List the current user's sessions  |
| `POST`   | `/api/sessions`                                       | Bearer               | Create a session                  |
| `GET`    | `/api/sessions/:sessionId/messages`                   | Bearer               | List messages in a session        |
| `PATCH`  | `/api/sessions/:sessionId`                            | Bearer               | Rename or clear a title           |
| `DELETE` | `/api/sessions/:sessionId`                            | Bearer               | Delete a session                  |
| `GET`    | `/api/knowledge-bases`                                | Bearer               | Knowledge bases from neuxus       |
| `GET`    | `/api/agent-settings`                                 | Bearer (admin)       | Read agent settings               |
| `PUT`    | `/api/agent-settings`                                 | Bearer (admin)       | Update agent settings             |
| `POST`   | `/api/remember`                                       | Bearer               | Store a personal memory           |
| `POST`   | `/api/query`                                          | Bearer               | Ask via neuxus `/api/v1/messages` |
| `POST`   | `/api/query/stream`                                   | Bearer               | Same, streamed as SSE events      |
| `POST`   | `/api/query/async`                                    | Bearer               | Create a durable agent run        |
| `GET`    | `/api/query/runs/:runId`                              | Bearer               | Read durable run status           |
| `GET`    | `/api/query/runs/:runId/events`                       | Bearer               | Replay/follow run SSE events      |
| `POST`   | `/api/query/runs/:runId/questions/:questionId/answer` | Bearer               | Answer a pending question         |
| `POST`   | `/api/query/runs/:runId/cancel`                       | Bearer               | Cancel a durable run              |
| `GET`    | `/api/log/settings`                                   | Bearer (admin)       | Read log sink settings            |
| `PUT`    | `/api/log/settings`                                   | Bearer (admin)       | Update log sink settings          |
| `POST`   | `/api/log/settings/reset`                             | Bearer (admin)       | Reset log settings                |
| `POST`   | `/api/log/purge`                                      | Bearer (admin)       | Delete all `app_log` rows         |

The service token is for calling `apps/core/core-api`, not for authenticating chat users.
Chat users authenticate with their own API keys.
