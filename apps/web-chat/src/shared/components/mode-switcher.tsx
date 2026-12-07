import { Link } from "react-router-dom";

const DEFAULT_NEUXUS_WEB_URL = "http://localhost:3000";

function neuxusWebUrl(): string {
  return (
    import.meta.env.VITE_NEUXUS_WEB_URL?.trim() || DEFAULT_NEUXUS_WEB_URL
  ).replace(/\/$/, "");
}

/** The single bridge from the chat SPA back to the neuxus core UI. */
export function ModeSwitcher() {
  return (
    <nav
      aria-label="Switch app"
      className="fixed top-3 left-3 z-50 flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-sm"
    >
      <a
        href={neuxusWebUrl()}
        className="rounded-full px-3 py-1 font-display text-muted text-xs no-underline hover:text-ink"
      >
        NEUXUS
      </a>
      <Link
        to="/"
        className="rounded-full bg-accent px-3 py-1 font-display text-white text-xs no-underline"
      >
        Chat
      </Link>
    </nav>
  );
}
