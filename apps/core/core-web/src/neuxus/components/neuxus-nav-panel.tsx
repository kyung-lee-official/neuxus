import { ExternalLink } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { apiBaseUrl } from "@/neuxus/lib/client";

type NavItem =
  | { href: string; label: string; external?: false }
  | { href: string; label: string; external: true };

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/neuxus/server-settings", label: "Server settings" },
  { href: "/neuxus/server-settings/providers", label: "Providers" },
  { href: "/neuxus/knowledge-base", label: "Knowledge base" },
  { href: "/neuxus/retrieval", label: "Retrieval" },
  { href: "/neuxus/service-tokens", label: "Service tokens" },
  { href: "/neuxus/members", label: "Members" },
  { href: `${apiBaseUrl()}/openapi`, label: "OpenAPI", external: true },
];

export function NeuxusNavPanel({ onSignOut }: { onSignOut: () => void }) {
  const { pathname } = useLocation();

  const activeHref = NAV_ITEMS.reduce<string | null>((longest, item) => {
    if (item.external) return longest;
    const matches =
      pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (!matches) return longest;
    if (longest === null || item.href.length > longest.length) {
      return item.href;
    }
    return longest;
  }, null);

  return (
    <aside className="sticky top-0 flex h-dvh w-64 shrink-0 flex-col gap-3 border-border border-r bg-card px-4 py-4">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <Link
          to="/neuxus/server-settings"
          className="m-0 font-display text-xl uppercase no-underline hover:text-primary"
        >
          NEUXUS
        </Link>
      </div>
      <Separator />

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pt-1">
        {NAV_ITEMS.map((item) => {
          const selected = !item.external && item.href === activeHref;
          const variant = selected ? "secondary" : "ghost";
          const className = "w-full justify-start font-display text-sm";

          return item.external ? (
            <Button
              key={item.href}
              asChild
              variant="ghost"
              className={className}
            >
              <a href={item.href} target="_blank" rel="noopener noreferrer">
                {item.label}
                <ExternalLink data-icon="inline-end" />
              </a>
            </Button>
          ) : (
            <Button
              key={item.href}
              asChild
              variant={variant}
              className={className}
            >
              <Link to={item.href}>{item.label}</Link>
            </Button>
          );
        })}
      </nav>

      <Separator />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={onSignOut}
      >
        Sign out
      </Button>
    </aside>
  );
}
