import { cn } from "cn";
import { ExternalLink, LogOut, X } from "lucide-react";
import { useEffect, useState } from "react";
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
  { href: "/neuxus/logs", label: "Logs" },
  { href: "/neuxus/service-tokens", label: "Service tokens" },
  { href: "/neuxus/members", label: "Members" },
  { href: "/neuxus/learn", label: "Learn" },
  { href: `${apiBaseUrl()}/openapi`, label: "OpenAPI", external: true },
];

export function NeuxusNavPanel({
  accountUrl,
  open,
  onClose,
  onSignOut,
}: {
  accountUrl: string | null;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const { pathname } = useLocation();
  const [isDesktop, setIsDesktop] = useState(
    () => window.matchMedia("(min-width: 1024px)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const drawerHidden = !isDesktop && !open;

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
    <>
      {open ? (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          tabIndex={-1}
          type="button"
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-dvh w-64 shrink-0 flex-col gap-3 border-border border-r bg-card px-4 py-4 transition-transform duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:z-auto lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        id="neuxus-navigation"
        aria-hidden={drawerHidden}
        inert={drawerHidden}
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <Link
            to="/neuxus/server-settings"
            className="m-0 rounded-md px-1 py-1 font-display font-semibold text-xl uppercase tracking-wide no-underline transition-colors hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onClose}
          >
            NEUXUS
          </Link>
          <Button
            aria-label="Close navigation"
            className="size-9 lg:hidden"
            onClick={onClose}
            size="icon-lg"
            type="button"
            variant="ghost"
          >
            <X className="size-4.5" />
          </Button>
        </div>
        <Separator />

        <nav
          aria-label="Main navigation"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pt-1"
        >
          {NAV_ITEMS.map((item) => {
            const selected = !item.external && item.href === activeHref;
            const variant = selected ? "secondary" : "ghost";
            const className = cn(
              "h-10 w-full justify-start px-3 font-display text-sm",
              selected && "font-medium",
            );

            return item.external ? (
              <Button
                key={item.href}
                asChild
                variant="ghost"
                className={className}
              >
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                >
                  {item.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                  <ExternalLink data-icon="inline-end" aria-hidden="true" />
                </a>
              </Button>
            ) : (
              <Button
                key={item.href}
                asChild
                variant={variant}
                className={className}
              >
                <Link
                  to={item.href}
                  onClick={onClose}
                  aria-current={selected ? "page" : undefined}
                >
                  {item.label}
                </Link>
              </Button>
            );
          })}
        </nav>

        <Separator />
        {accountUrl ? (
          <Button
            asChild
            variant="ghost"
            className="h-10 w-full justify-start px-3 font-display text-sm"
          >
            <a
              href={accountUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
            >
              Profile
              <span className="sr-only"> (opens in a new tab)</span>
              <ExternalLink data-icon="inline-end" aria-hidden="true" />
            </a>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="h-10 w-full justify-start px-3"
          onClick={onSignOut}
        >
          <LogOut aria-hidden="true" />
          Sign out
        </Button>
      </aside>
    </>
  );
}
