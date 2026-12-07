import Link from "next/link";

const DEFAULT_CHAT_WEB_URL = "http://localhost:3005";

/** The single bridge from the neuxus UI to the standalone chat SPA. */
function chatWebUrl(): string {
  return (
    process.env.NEXT_PUBLIC_CHAT_WEB_URL?.trim() ||
    process.env.CHAT_WEB_URL?.trim() ||
    DEFAULT_CHAT_WEB_URL
  ).replace(/\/$/, "");
}

export function ModeSwitcher() {
  return (
    <nav
      aria-label="Switch app"
      className="fixed top-3 left-3 z-50 flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-sm"
    >
      <Link
        href="/neuxus"
        className="rounded-full bg-accent px-3 py-1 font-display text-white text-xs no-underline"
      >
        NEUXUS
      </Link>
      <a
        href={chatWebUrl()}
        className="rounded-full px-3 py-1 font-display text-muted text-xs no-underline hover:text-ink"
      >
        Chat
      </a>
    </nav>
  );
}
