import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state-panel";
import {
  ApiError,
  getAdminSession,
  logoutAdmin,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { type MemberRole, useAdminSessionStore } from "@/neuxus/lib/auth-store";
import { NeuxusAuthPanel } from "./neuxus-auth-panel";
import { NeuxusNavPanel } from "./neuxus-nav-panel";

type NeuxusAuthContextValue = {
  /// Kept for API call-site compatibility; requests use the session cookie.
  token: string;
  role: MemberRole;
  accountUserId: string;
  accountUrl: string | null;
  signOut: () => void;
};

const NeuxusAuthContext = createContext<NeuxusAuthContextValue | null>(null);

export function useNeuxusAuth(): NeuxusAuthContextValue {
  const value = useContext(NeuxusAuthContext);
  if (!value) {
    throw new Error("useNeuxusAuth must be used within NeuxusShell");
  }
  return value;
}

export function useNeuxusToken(): string {
  return useNeuxusAuth().token;
}

export function NeuxusShell({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const setSession = useAdminSessionStore((s) => s.setSession);
  const clear = useAdminSessionStore((s) => s.clear);
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  const session = useQuery({
    queryKey: UserQueryKey.AdminSession,
    queryFn: getAdminSession,
    retry: (count, error) =>
      count < 2 && (!(error instanceof ApiError) || error.status >= 500),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (session.data) {
      setSession(session.data.user, session.data.role, session.data.csrfToken);
    }
  }, [session.data, setSession]);

  // The drawer must not survive a navigation, including browser back/forward.
  // `pathname` is the trigger, not a value read by the effect.
  // biome-ignore lint/correctness/useExhaustiveDependencies: close on route change
  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [navOpen]);

  async function signOut() {
    await logoutAdmin().catch(() => undefined);
    clear();
    queryClient.clear();
    // Full navigation so the shell cannot keep rendering the old session.
    window.location.replace("/");
  }

  if (session.isLoading) {
    return <Skeleton className="m-4 h-24 lg:m-5" />;
  }

  if (session.isError) {
    const error = session.error;
    const unauthenticated = error instanceof ApiError && error.status === 401;
    const notMember = error instanceof ApiError && error.status === 403;
    if (!unauthenticated && !notMember) {
      return (
        <main className="flex min-h-dvh items-center justify-center px-5 py-10">
          <ErrorState
            className="w-full max-w-md"
            title="Could not check your session"
            message="The server did not respond. Check your connection and try again."
            onRetry={() => void session.refetch()}
            retryLabel="Retry session check"
          />
        </main>
      );
    }
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <NeuxusAuthPanel
          notMember={notMember}
          onSignOut={notMember ? signOut : undefined}
        />
      </main>
    );
  }

  if (!session.data) {
    return <Skeleton className="m-4 h-24 lg:m-5" />;
  }

  return (
    <NeuxusAuthContext.Provider
      value={{
        token: "",
        role: session.data.role,
        accountUserId: session.data.user.id,
        accountUrl: session.data.accountUrl,
        signOut,
      }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <div className="flex h-dvh overflow-hidden">
        <NeuxusNavPanel
          accountUrl={session.data.accountUrl}
          open={navOpen}
          onClose={() => setNavOpen(false)}
          onSignOut={signOut}
        />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-border border-b bg-card px-3 lg:hidden">
            <Button
              aria-controls="neuxus-navigation"
              aria-expanded={navOpen}
              aria-label="Open navigation"
              onClick={() => setNavOpen(true)}
              size="icon-lg"
              type="button"
              variant="ghost"
            >
              <Menu className="size-5" />
            </Button>
            <Link
              className="font-display text-lg uppercase no-underline hover:text-primary"
              to="/neuxus/server-settings"
            >
              NEUXUS
            </Link>
          </header>

          <div
            id="main-content"
            tabIndex={-1}
            className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-16 focus:outline-none sm:px-5 sm:pt-8"
          >
            <div className="mx-auto w-full max-w-5xl">{children}</div>
          </div>
        </div>
      </div>
    </NeuxusAuthContext.Provider>
  );
}
