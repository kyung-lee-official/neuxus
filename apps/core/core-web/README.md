# apps/core/core-web

Vite + React SPA for the neuxus core UI. It is the only frontend that talks to
[`apps/core/core-api`](../core-api); chat lives in the separate
[`apps/chat/chat-web`](../../chat/chat-web) SPA. The core UI is admin-only: it
signs in through `/api/admin/login` and every management call uses the
`__Host-neuxus_session` cookie plus the CSRF token.

## Stack

| Piece             | Role                                                 |
| ----------------- | ---------------------------------------------------- |
| Vite + React 19   | Dev server on `PORT` (default `3009`), `dist/` build |
| react-router-dom  | `BrowserRouter` routes in `src/router.tsx`           |
| shadcn/ui + Radix | `src/components/ui/*`, icons from `lucide-react`     |
| Tailwind CSS v4   | `src/index.css`, PostCSS via `@tailwindcss/postcss`  |
| TanStack Query    | Server state in `src/neuxus/lib/api.ts` callers      |
| Zustand           | Admin session user/CSRF in memory                    |

`bun --bun vite` runs Vite on Bun, so no Node.js install is needed.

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
`VITE_CHAT_WEB_URL`. Unknown paths fall back to `/neuxus`.

Because it is a pure SPA, the host must serve `index.html` for unknown paths;
Vite dev and preview already do.

## Env

Copy `.env.example` to `.env`:

```dotenv
PORT=3009
VITE_API_URL=http://localhost:3008/api
VITE_CHAT_WEB_URL=http://localhost:3011
```

## Dev and build

```powershell
bun run dev        # http://localhost:$PORT
bun run build      # tsc --noEmit && vite build -> dist/
bun run preview    # serve dist/ on $PORT
```

From the monorepo root use `bun run dev:core-web`.
