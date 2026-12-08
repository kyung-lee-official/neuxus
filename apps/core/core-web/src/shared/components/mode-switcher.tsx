import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { chatWebUrl } from "@/shared/lib/env";

/** The single bridge from the neuxus UI to the standalone chat SPA. */
export function ModeSwitcher() {
  return (
    <nav
      aria-label="Switch app"
      className="fixed top-3 left-3 z-50 flex items-center gap-1 rounded-full border border-border bg-card p-1 shadow-sm"
    >
      <Button asChild size="xs" className="rounded-full font-display">
        <Link to="/neuxus">NEUXUS</Link>
      </Button>
      <Button
        asChild
        size="xs"
        variant="ghost"
        className="rounded-full font-display"
      >
        <a href={chatWebUrl()}>Chat</a>
      </Button>
    </nav>
  );
}
