# apps/core/core-web

Bun-served React UI for the neuxus core UI. It is the only frontend that talks to
[`apps/core/core-api`](../core-api); chat lives in the separate
[`apps/chat/chat-web`](../../chat/chat-web) SPA. The core UI is admin-only: it
signs in through `/api/admin/login` and every management call uses the
`__Host-neuxus_session` cookie plus the CSRF token.

## Stack

| Piece             | Role                                                          |
| ----------------- | ------------------------------------------------------------- |
| Bun + React 19    | `server.ts` serves `index.html` and bundles TSX/CSS on demand |
| react-router-dom  | `BrowserRouter` routes in `src/router.tsx`                    |
| shadcn/ui + Radix | `src/components/ui/*`, icons from `lucide-react`              |
| Tailwind CSS v4   | `src/index.css`, compiled by `bun-plugin-tailwind`             |
| TanStack Query    | Server state in `src/neuxus/lib/api.ts` callers               |
| Zustand           | Admin session user/CSRF in memory                             |

Bun's HTML import server bundles the frontend and caches the result in memory in
production (`development: false`). `bun --hot server.ts` runs the same server
with HMR in development. There is no Vite build or `dist/` directory.

The UI uses shadcn/ui's stock dark theme: `index.html` pins `<html class="dark">`,
`src/index.css` holds the default neutral tokens (Geist variable font,
`--radius: 0.625rem`), and components live in `src/components/ui/`.

## Routes

| Path                                            | Page                                   |
| ----------------------------------------------- | -------------------------------------- |
| `/neuxus/server-settings`                       | `ServerSettingsPanel`                  |
| `/neuxus/server-settings/providers`             | `ProviderListPanel`                    |
| `/neuxus/server-settings/providers/:providerId` | `ProviderModelsPanel`                  |
| `/neuxus/knowledge-base`                        | `KnowledgeBasePanel`                   |
| `/neuxus/service-tokens`                        | `ServiceTokensPanel`                   |
| `/neuxus/members`                               | `MembersPanel`                         |
| `/neuxus/retrieval`                             | `RetrievalPanel` (`?kb=` multi-select) |

`/` and `/neuxus` redirect to `/neuxus/server-settings`. The old non-prefixed
paths `/core/*`, `/server-settings/*`, and `/knowledge-base/*` redirect to their
`/neuxus` equivalents, and `/chat*`, `/ask`, `/auth`, `/settings*` hand off to
`PUBLIC_CHAT_WEB_URL`. Unknown paths fall back to `/neuxus`.

Because the app uses client-side routes, `server.ts` routes all non-`_bun`
paths to `index.html`; Bun serves the bundled client assets under `/_bun/`.

## Env

Copy `.env.example` to `.env`; `PUBLIC_*` values are inlined into the browser
bundle by Bun:

```dotenv
PORT=3104
PUBLIC_API_URL=http://localhost:3103/api
PUBLIC_CHAT_WEB_URL=http://localhost:3011
```

## Dev and run

```powershell
bun run dev        # Bun --hot server on $PORT (default 3104)
bun run start      # production-mode Bun server on $PORT
bun run check-types
```

From the monorepo root use `bun run dev:core-web`. Production Caddy only
reverse-proxies to this Bun server on port `3104`; it does not serve static
files.
