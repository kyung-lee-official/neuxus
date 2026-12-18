import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotebookPen } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import {
  ApiError,
  deleteUserMemory,
  getUserData,
  listUsers,
  postRemember,
  regenerateUserKey,
  type UserDataDump,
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/shared/components/copy-button";
import { formatDateTime } from "@/shared/lib/date-time";
import { displayName } from "@/shared/lib/display-name";

const rememberSchema = z.object({
  content: z.string().trim().min(1, "content is required"),
});

type RememberValues = z.infer<typeof rememberSchema>;

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function SettingsPanel({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeUserId = useActiveUserStore((s) => s.activeUserId);
  const [storeReady, setStoreReady] = useState(false);
  const [rememberNotice, setRememberNotice] = useState<string | null>(null);

  useEffect(() => {
    setStoreReady(useActiveUserStore.persist.hasHydrated());
    return useActiveUserStore.persist.onFinishHydration(() => {
      setStoreReady(true);
    });
  }, []);

  useEffect(() => {
    if (!storeReady) return;
    if (!activeUserId) {
      navigate("/auth", { replace: true });
      return;
    }
    if (activeUserId !== userId) {
      navigate(`/settings/${encodeURIComponent(activeUserId)}`, {
        replace: true,
      });
    }
  }, [storeReady, activeUserId, userId, navigate]);

  const usersQuery = useQuery({
    queryKey: UserQueryKey.List,
    queryFn: listUsers,
    enabled: storeReady && Boolean(activeUserId),
  });

  const user = usersQuery.data?.find((u) => u.id === userId) ?? null;

  const dataQuery = useQuery({
    queryKey: UserQueryKey.Data(userId, 1),
    queryFn: () => {
      if (!user) throw new Error("User not found");
      return getUserData({ id: user.id, apiKey: user.apiKey, messagePage: 1 });
    },
    enabled: Boolean(user),
  });

  const rememberForm = useForm<RememberValues>({
    resolver: zodResolver(rememberSchema),
    defaultValues: { content: "" },
  });

  const regenerateMutation = useMutation({
    mutationFn: () => {
      if (!user) throw new Error("User not found.");
      return regenerateUserKey({ id: user.id, actorApiKey: user.apiKey });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: UserQueryKey.List });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.DataRoot(userId),
      });
    },
  });

  const rememberMutation = useMutation({
    mutationFn: (values: RememberValues) => {
      if (!user) throw new Error("User not found.");
      return postRemember({ apiKey: user.apiKey, content: values.content });
    },
    onSuccess: async (data) => {
      rememberForm.reset({ content: "" });
      setRememberNotice(
        data.slug ? `Saved note as ${data.slug}.` : "Saved note.",
      );
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.DataRoot(userId),
      });
    },
    onError: (err) => setRememberNotice(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (memoryId: number) => {
      if (!user) throw new Error("User not found.");
      return deleteUserMemory({
        userId: user.id,
        memoryId,
        apiKey: user.apiKey,
      });
    },
    onMutate: async (memoryId) => {
      const key = UserQueryKey.Data(userId, 1);
      await queryClient.cancelQueries({
        queryKey: UserQueryKey.DataRoot(userId),
      });
      const previous = queryClient.getQueryData<UserDataDump>(key);
      queryClient.setQueryData<UserDataDump>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          memories: old.memories.filter((m) => m.id !== memoryId),
        };
      });
      return { previous, key };
    },
    onError: (_err, _memoryId, ctx) => {
      if (ctx?.previous && ctx.key) {
        queryClient.setQueryData(ctx.key, ctx.previous);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.DataRoot(userId),
      });
    },
  });

  if (!storeReady || !activeUserId || activeUserId !== userId) {
    return <LoadingState label={!storeReady ? "Loading…" : "Redirecting…"} />;
  }

  if (usersQuery.isLoading) {
    return <LoadingState label="Loading user…" />;
  }

  if (!user) {
    return (
      <Card className="w-full max-w-2xl">
        <CardContent>
          <ErrorState
            title="User not found"
            message="Sign in with an existing local user to view settings."
          />
          <Button asChild variant="outline" size="sm" className="mt-3">
            <Link to="/auth">Go to sign in</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const memories = dataQuery.data?.memories ?? [];
  const actionError =
    (regenerateMutation.isError
      ? errorMessage(regenerateMutation.error)
      : null) ||
    (deleteMutation.isError ? errorMessage(deleteMutation.error) : null);

  const busy =
    regenerateMutation.isPending ||
    rememberMutation.isPending ||
    deleteMutation.isPending ||
    rememberForm.formState.isSubmitting;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">
              {displayName(user.id)} settings
            </CardTitle>
            <Button asChild variant="outline" size="xs">
              <Link to="/">Back to chat</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="m-0 grid gap-3 rounded-lg border border-border bg-muted/20 p-4 text-sm sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground text-xs">User ID</dt>
              <dd className="m-0 break-all font-mono text-foreground text-sm">
                {user.id}
              </dd>
            </div>
            {user.createdAt ? (
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground text-xs">Created</dt>
                <dd className="m-0 font-mono text-foreground text-sm">
                  {formatDateTime(user.createdAt)}
                </dd>
              </div>
            ) : null}
            <div className="flex flex-col gap-1 sm:col-span-2">
              <dt className="text-muted-foreground text-xs">API key</dt>
              <dd className="m-0 flex items-start gap-2">
                <code className="min-w-0 flex-1 break-all rounded-md border border-border bg-background px-2.5 py-2 font-mono text-foreground text-xs">
                  {user.apiKey}
                </code>
                <CopyButton text={user.apiKey} />
              </dd>
            </div>
          </dl>

          {actionError ? (
            <p role="alert" className="m-0 text-destructive text-sm">
              {actionError}
            </p>
          ) : null}

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="self-start"
                disabled={busy}
              >
                Regenerate key
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Regenerate the API key?</AlertDialogTitle>
                <AlertDialogDescription>
                  The current key stops working immediately. Any client using it
                  must be updated with the new key.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => regenerateMutation.mutate()}
                >
                  {regenerateMutation.isPending
                    ? "Regenerating…"
                    : "Regenerate key"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg">
              Memories ({memories.length})
            </CardTitle>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void dataQuery.refetch()}
              disabled={dataQuery.isFetching || busy}
            >
              Refresh
            </Button>
          </div>
          <CardDescription>
            Personal notes in{" "}
            <code className="font-mono text-xs">app_memories</code> for this
            user.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form
            className="flex flex-col gap-2.5"
            onSubmit={rememberForm.handleSubmit((values) => {
              setRememberNotice(null);
              rememberMutation.mutate(values);
            })}
          >
            <Textarea
              rows={3}
              aria-label="New memory"
              placeholder="My favorite coffee is oat latte."
              disabled={busy}
              {...rememberForm.register("content")}
            />
            {rememberForm.formState.errors.content ? (
              <p role="alert" className="m-0 text-destructive text-sm">
                {rememberForm.formState.errors.content.message}
              </p>
            ) : null}
            {rememberNotice ? (
              <p
                role={rememberMutation.isError ? "alert" : "status"}
                className={
                  rememberMutation.isError
                    ? "m-0 text-destructive text-sm"
                    : "m-0 text-ok text-sm"
                }
              >
                {rememberNotice}
              </p>
            ) : null}
            <Button type="submit" className="self-start" disabled={busy}>
              {rememberMutation.isPending ? "Saving…" : "Add memory"}
            </Button>
          </form>

          {dataQuery.isLoading ? (
            <LoadingState label="Loading memories…" />
          ) : dataQuery.isError ? (
            <ErrorState
              title="Unable to load memories"
              message={errorMessage(dataQuery.error)}
              onRetry={() => void dataQuery.refetch()}
            />
          ) : memories.length === 0 ? (
            <EmptyState
              icon={NotebookPen}
              title="No memories yet"
              description="Add a note above and the assistant can use it in later conversations."
              className="py-8"
            />
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {memories.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-muted-foreground text-xs">
                      <span>#{m.id}</span>
                      <code className="text-foreground">{m.slug}</code>
                      <span>{formatDateTime(m.createdAt)}</span>
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={busy}
                        >
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>
                            Delete memory #{m.id}?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            This removes the note{" "}
                            <code className="font-mono text-xs">{m.slug}</code>{" "}
                            from the user's personal memory.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <Button
                            type="button"
                            variant="destructive"
                            onClick={() => deleteMutation.mutate(m.id)}
                          >
                            Delete memory
                          </Button>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                  <pre className="m-0 max-h-40 overflow-auto whitespace-pre-wrap break-words font-display text-foreground text-sm leading-snug">
                    {m.content}
                  </pre>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Activity</CardTitle>
          <CardDescription>
            Review the retrieve and synthesis activity the app has logged for
            your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className="self-start">
            <Link to="/settings/logs">View my logs</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
