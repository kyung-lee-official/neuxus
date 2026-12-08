import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import {
  ApiError,
  createUser,
  deleteUser,
  listUsers,
  regenerateUserKey,
  UserQueryKey,
} from "@/chat/lib/api";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayName } from "@/shared/lib/display-name";

const createUserSchema = z.object({
  id: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z][a-z0-9_-]{0,63}$/,
      "Use a lowercase id (letter, then letters/digits/_/-)",
    ),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function AuthPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signedInUserId = useActiveUserStore((s) => s.activeUserId);
  const setActiveUserId = useActiveUserStore((s) => s.setActiveUserId);
  const [storeReady, setStoreReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setStoreReady(useActiveUserStore.persist.hasHydrated());
    return useActiveUserStore.persist.onFinishHydration(() => {
      setStoreReady(true);
    });
  }, []);

  const usersQuery = useQuery({
    queryKey: UserQueryKey.List,
    queryFn: listUsers,
  });

  const users = usersQuery.data ?? [];

  useEffect(() => {
    if (!storeReady || users.length === 0) return;
    setSelectedId((prev) => {
      if (prev && users.some((u) => u.id === prev)) return prev;
      if (signedInUserId && users.some((u) => u.id === signedInUserId)) {
        return signedInUserId;
      }
      return users[0]?.id ?? null;
    });
  }, [storeReady, users, signedInUserId]);

  const actorApiKey = useMemo(() => {
    const byId = (id: string | null) =>
      id ? (users.find((u) => u.id === id)?.apiKey ?? null) : null;
    return byId(signedInUserId) ?? byId(selectedId) ?? users[0]?.apiKey ?? null;
  }, [users, signedInUserId, selectedId]);

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { id: "" },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateUserValues) =>
      createUser({ id: values.id, actorApiKey }),
    onSuccess: async (user) => {
      createForm.reset({ id: "" });
      await queryClient.invalidateQueries({ queryKey: UserQueryKey.List });
      setSelectedId(user.id);
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: (id: string) => {
      if (!actorApiKey) throw new Error("Need an actor API key.");
      return regenerateUserKey({ id, actorApiKey });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: UserQueryKey.List });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => {
      if (!actorApiKey) throw new Error("Need an actor API key to delete.");
      return deleteUser({ id, actorApiKey });
    },
    onSuccess: async (_data, id) => {
      await queryClient.invalidateQueries({ queryKey: UserQueryKey.List });
      if (id === signedInUserId) setActiveUserId(null);
      setSelectedId((prev) => (prev === id ? null : prev));
    },
  });

  const busy =
    usersQuery.isFetching ||
    createMutation.isPending ||
    regenerateMutation.isPending ||
    deleteMutation.isPending ||
    createForm.formState.isSubmitting;

  const actionError =
    (createMutation.isError ? errorMessage(createMutation.error) : null) ||
    (regenerateMutation.isError
      ? errorMessage(regenerateMutation.error)
      : null) ||
    (deleteMutation.isError ? errorMessage(deleteMutation.error) : null) ||
    (usersQuery.isError ? errorMessage(usersQuery.error) : null);

  function signIn() {
    if (!selectedId) return;
    setActiveUserId(selectedId);
    navigate("/");
  }

  return (
    <Card className="w-full max-w-md gap-0 overflow-hidden py-0">
      <CardHeader className="px-6 pt-6">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-2xl">Sign in</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void usersQuery.refetch()}
            disabled={busy}
          >
            Refresh
          </Button>
        </div>
        <CardDescription>
          Select a user, then Sign in. Switching users here does not change the
          conversation session until you sign in.
        </CardDescription>
        {signedInUserId ? (
          <p className="m-0 text-muted-foreground text-sm">
            Currently signed in as{" "}
            <strong className="inline-flex items-center gap-1.5 text-foreground">
              {signedInUserId}
              {users.some(
                (u) => u.id === signedInUserId && u.role === "admin",
              ) ? (
                <Badge variant="outline">admin</Badge>
              ) : null}
            </strong>
            . You can keep that session or sign in as someone else.
          </p>
        ) : null}
        {actionError ? (
          <p className="m-0 text-destructive text-sm">{actionError}</p>
        ) : null}
      </CardHeader>

      <div className="max-h-66 min-h-0 overflow-y-auto px-6 py-4">
        {usersQuery.isLoading ? (
          <p className="m-0 text-muted-foreground text-sm">Loading users…</p>
        ) : users.length === 0 ? (
          <p className="m-0 text-muted-foreground text-sm">
            No users yet. Create one below to get started.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {users.map((user) => {
              const selected = user.id === selectedId;
              const signedIn = user.id === signedInUserId;
              return (
                <li
                  key={user.id}
                  className={
                    selected
                      ? "flex w-full items-stretch gap-2 rounded-md border border-primary bg-primary/10 px-2.5 py-2"
                      : "flex w-full items-stretch gap-2 rounded-md border border-border bg-background px-2.5 py-2"
                  }
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1 border-0 bg-transparent p-0 text-left text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => setSelectedId(user.id)}
                    disabled={busy}
                  >
                    <span className="flex items-center gap-2 font-display text-base">
                      {displayName(user.id)}
                      {user.role === "admin" ? (
                        <Badge variant="outline">admin</Badge>
                      ) : null}
                      {signedIn ? (
                        <span className="font-mono text-muted-foreground text-xs">
                          (signed in)
                        </span>
                      ) : null}
                    </span>
                    <code className="break-all font-mono text-muted-foreground text-xs">
                      {user.apiKey}
                    </code>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => regenerateMutation.mutate(user.id)}
                      disabled={busy || !actorApiKey}
                      title="Regenerate API key"
                    >
                      New key
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={busy || !actorApiKey}
                        >
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            Delete user “{user.id}”?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            Memories, sessions, and chat messages for this user
                            are deleted with it. This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <Button
                            type="button"
                            variant="destructive"
                            onClick={() => deleteMutation.mutate(user.id)}
                          >
                            Delete user
                          </Button>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <CardContent className="border-border border-t px-6 pt-4 pb-6">
        <Button
          type="button"
          className="mb-4 w-full"
          disabled={busy || !selectedId}
          onClick={signIn}
        >
          Sign in{selectedId ? ` as ${displayName(selectedId)}` : ""}
        </Button>

        <form
          className="flex flex-col gap-2"
          onSubmit={createForm.handleSubmit((values) =>
            createMutation.mutate(values),
          )}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-id">New user id</Label>
            <Input
              id="new-user-id"
              placeholder="e.g. mina"
              disabled={busy}
              {...createForm.register("id")}
            />
          </div>
          {createForm.formState.errors.id ? (
            <p className="m-0 text-destructive text-sm">
              {createForm.formState.errors.id.message}
            </p>
          ) : null}
          <Button
            type="submit"
            variant="outline"
            className="self-start"
            disabled={busy}
          >
            Create user
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
