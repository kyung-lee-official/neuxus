import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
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

  const session = useQuery({
    queryKey: UserQueryKey.AdminSession,
    queryFn: getAdminSession,
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (session.data) {
      setSession(session.data.user, session.data.role, session.data.csrfToken);
    }
  }, [session.data, setSession]);

  async function signOut() {
    await logoutAdmin().catch(() => undefined);
    clear();
    queryClient.clear();
    // Full navigation so the shell cannot keep rendering the old session.
    window.location.replace("/");
  }

  if (session.isLoading) {
    return <Skeleton className="m-5 h-24 w-[calc(100%-2.5rem)]" />;
  }

  if (session.isError) {
    const error = session.error;
    const unauthenticated = error instanceof ApiError && error.status === 401;
    const notMember = error instanceof ApiError && error.status === 403;
    const message =
      unauthenticated || notMember
        ? undefined
        : error instanceof Error
          ? error.message
          : "Could not authenticate with neuxus.";
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <NeuxusAuthPanel
          error={message}
          notMember={notMember}
          onSignOut={notMember ? signOut : undefined}
        />
      </main>
    );
  }

  if (!session.data) {
    return <Skeleton className="m-5 h-24 w-[calc(100%-2.5rem)]" />;
  }

  return (
    <NeuxusAuthContext.Provider
      value={{
        token: "",
        role: session.data.role,
        accountUserId: session.data.user.id,
        signOut,
      }}
    >
      <div className="flex h-dvh overflow-hidden">
        <NeuxusNavPanel onSignOut={signOut} />
        <div className="relative min-h-0 min-w-0 flex-1 overflow-y-auto px-5 pt-8 pb-16">
          <div className="mx-auto w-full max-w-4xl">{children}</div>
        </div>
      </div>
    </NeuxusAuthContext.Provider>
  );
}
