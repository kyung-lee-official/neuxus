import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import { listUsers, UserQueryKey } from "@/chat/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import { AgentSettingsBlock } from "./agent-settings-block";

export function GlobalSettingsPanel() {
  const navigate = useNavigate();
  const activeUserId = useActiveUserStore((s) => s.activeUserId);
  const setActiveUserId = useActiveUserStore((s) => s.setActiveUserId);
  const [storeReady, setStoreReady] = useState(false);

  useEffect(() => {
    setStoreReady(useActiveUserStore.persist.hasHydrated());
    return useActiveUserStore.persist.onFinishHydration(() => {
      setStoreReady(true);
    });
  }, []);

  const usersQuery = useQuery({
    queryKey: UserQueryKey.List,
    queryFn: listUsers,
    enabled: storeReady,
  });

  const active = useMemo(() => {
    const users = usersQuery.data;
    if (!users || !activeUserId) return null;
    return users.find((user) => user.id === activeUserId) ?? null;
  }, [usersQuery.data, activeUserId]);

  useEffect(() => {
    if (!storeReady) return;
    if (!activeUserId) {
      navigate("/auth", { replace: true });
      return;
    }
    const users = usersQuery.data;
    if (!users) return;
    if (!users.some((user) => user.id === activeUserId)) {
      setActiveUserId(null);
      navigate("/auth", { replace: true });
    }
  }, [storeReady, activeUserId, usersQuery.data, navigate, setActiveUserId]);

  if (!storeReady || !activeUserId) {
    return <LoadingState label={!storeReady ? "Loading…" : "Redirecting…"} />;
  }

  if (usersQuery.isLoading) {
    return <LoadingState label="Loading user…" />;
  }

  if (usersQuery.isError) {
    return (
      <ErrorState
        className="w-full max-w-2xl"
        title="Unable to load settings"
        message={
          usersQuery.error instanceof Error
            ? usersQuery.error.message
            : String(usersQuery.error)
        }
        onRetry={() => void usersQuery.refetch()}
      />
    );
  }

  if (!active) {
    return (
      <Card className="w-full max-w-2xl">
        <CardContent>
          <ErrorState
            title="User not found"
            message="Sign in with an existing local user to view global settings."
          />
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/auth">Go to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (active.role !== "admin") {
    return (
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Admin only</CardTitle>
          <CardDescription>
            Global chat settings can only be changed by an admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/">Back to chat</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="m-0 font-display text-2xl text-foreground">
            Global settings
          </h1>
          <p className="mt-1 mb-0 text-muted-foreground text-sm">
            Applies to every chat user and agent run.
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to="/">Back to chat</Link>
        </Button>
      </div>

      <AgentSettingsBlock apiKey={active.apiKey} />
    </div>
  );
}
