import { Link } from "react-router-dom";
import { chatWebUrl } from "@/shared/lib/env";

/** The single bridge from the neuxus UI to the standalone chat SPA. */
export function ModeSwitcher() {
  return (
    <nav
      aria-label="Switch app"
      className="fixed top-3 left-3 z-50 flex items-center gap-1 rounded-full border border-line bg-surface p-1 shadow-sm"
    >
      <Link
        to="/neuxus"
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
