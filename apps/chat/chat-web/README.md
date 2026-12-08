# apps/chat/chat-web

Standalone chat SPA for neuxus. It is the only frontend that talks to
[`apps/chat/chat-api`](../chat-api/README.md); the Vite core UI in
[`apps/core/core-web`](../../core/core-web) serves `/neuxus` and only redirects
the legacy chat paths here.

## Stack

| Piece                  | Role                                                    |
| ---------------------- | ------------------------------------------------------- |
| Vite + React 19        | SPA dev server on `:3011`, static build in `dist/`      |
| react-router-dom       | `BrowserRouter` routes in `src/router.tsx`              |
| shadcn/ui + Radix      | `src/components/ui/*`, icons from `lucide-react`        |
| Tailwind CSS v4        | `src/index.css`, PostCSS via `@tailwindcss/postcss`     |
| TanStack Query         | Server state, same stale/retry defaults as before       |
| Zustand `persist`      | Active user/session in `localStorage` (`neuxus-active-user`) |
| react-markdown + remark-gfm | Assistant markdown rendering                       |

The UI uses shadcn/ui's stock dark theme: `index.html` pins `<html class="dark">`,
`src/index.css` holds the default neutral tokens (Geist variable font,
`--radius: 0.625rem`), and components live in `src/components/ui/`.

## Routes

| Path                | Page                        | Backend calls                         |
| ------------------- | --------------------------- | ------------------------------------- |
| `/`                 | `ChatPanel`                 | `POST /api/query/*`, sessions, KBs, health |
| `/auth`             | `AuthPanel`                 | `GET/POST /api/users`, key rotation  |
| `/settings`         | `GlobalSettingsPanel`       | admin `GET/PUT /api/agent-settings`  |
| `/settings/logs`    | `MyLogsPanel`               | `GET /api/users/:id/logs`            |
| `/settings/:userId` | `SettingsPanel`             | `GET /api/users/:id/data`, `/api/remember` |

`*` redirects to `/`. The SPA is a pure client bundle: any static host must
serve `index.html` for unknown paths (Vite dev/preview already do).

## Env

Copy `.env.example` to `.env.local`:

```dotenv
VITE_CHAT_API_URL=http://localhost:3010/api
```

- `VITE_CHAT_API_URL` — base URL of `apps/chat/chat-api`. CORS is open there
  (`origin: true`), so no dev proxy is needed.

## Dev and build

```powershell
bun run dev        # http://localhost:3011
bun run build      # tsc --noEmit && vite build -> dist/
bun run preview    # serve dist/ on :3011
```

From the monorepo root use `bun run dev:chat-web`.

## Relationship to `apps/core/core-web`

`apps/core/core-web` keeps the `/chat`, `/ask`, `/auth`, and `/settings*` redirects
pointing at this app (`VITE_CHAT_WEB_URL`), so old bookmarks still land here.
The two apps share no imports; each keeps its own `src/shared` copies of `requestJson`, `Modal`, and `formatDateTime`.
