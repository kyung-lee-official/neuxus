import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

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
      className="fixed top-3 left-3 z-50 flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-sm"
    >
      <Button
        asChild
        size="xs"
        variant="ghost"
        className="rounded-full font-display"
      >
        <a href={neuxusWebUrl()}>NEUXUS</a>
      </Button>
      <Button asChild size="xs" className="rounded-full font-display">
        <Link to="/">Chat</Link>
      </Button>
    </nav>
  );
}
