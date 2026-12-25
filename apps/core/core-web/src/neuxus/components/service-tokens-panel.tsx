import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  AlertDialog,
  AlertDialogAction,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  ApiError,
  createServiceToken,
  deleteServiceToken,
  listServiceTokens,
  rotateServiceToken,
  type ServiceToken,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { formatDateTime } from "@/shared/lib/date-time";

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(64, "Use 64 characters or fewer"),
});

type CreateValues = z.infer<typeof createSchema>;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

export function ServiceTokensPanel() {
  const queryClient = useQueryClient();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const tokensQuery = useQuery({
    queryKey: UserQueryKey.ServiceTokens,
    queryFn: listServiceTokens,
  });

  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: "" },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateValues) => createServiceToken(values),
    onSuccess: async () => {
      form.reset({ name: "" });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.ServiceTokens,
      });
    },
  });

  const rotateMutation = useMutation({
    mutationFn: (id: string) => rotateServiceToken(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.ServiceTokens,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteServiceToken(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.ServiceTokens,
      });
    },
  });

  const busy =
    tokensQuery.isFetching ||
    createMutation.isPending ||
    rotateMutation.isPending ||
    deleteMutation.isPending ||
    form.formState.isSubmitting;

  const actionError =
    (createMutation.isError ? errorMessage(createMutation.error) : null) ||
    (rotateMutation.isError ? errorMessage(rotateMutation.error) : null) ||
    (deleteMutation.isError ? errorMessage(deleteMutation.error) : null);

  async function copyToken(token: ServiceToken) {
    try {
      await navigator.clipboard.writeText(token.token);
      setCopiedId(token.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setCopiedId(null);
    }
  }

  const tokens = tokensQuery.data ?? [];

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Service tokens</CardTitle>
          <CardDescription>
            One token per client app. Give the token to the app that calls the
            business API. Tokens are shown in plaintext; rotate immediately if
            one leaks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={form.handleSubmit((values) =>
              createMutation.mutate(values),
            )}
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="service-token-name">App name</Label>
              <Input
                id="service-token-name"
                placeholder="chat"
                disabled={busy}
                {...form.register("name")}
              />
              {form.formState.errors.name ? (
                <p className="m-0 text-destructive text-sm">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={busy}>
              {createMutation.isPending ? "Creating…" : "Create token"}
            </Button>
          </form>
          {actionError ? (
            <p role="alert" className="m-0 mt-3 text-destructive text-sm">
              {actionError}
            </p>
          ) : null}
          {createMutation.isSuccess ? (
            <p role="status" className="m-0 mt-3 text-ok text-sm">
              Token created.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Existing tokens</CardTitle>
          <CardDescription>
            These are the full values. Anyone holding one can call the business
            API.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tokensQuery.isLoading ? (
            <LoadingState label="Loading tokens…" />
          ) : tokensQuery.isError ? (
            <ErrorState
              title="Unable to load tokens"
              message={errorMessage(tokensQuery.error)}
              onRetry={() => void tokensQuery.refetch()}
            />
          ) : tokens.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No service tokens yet"
              description="Create a token above to let a client app call the business API."
            />
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {tokens.map((token) => (
                <li
                  key={token.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-words font-medium text-base">
                        {token.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        Created {formatDateTime(token.createdAt)} · Updated{" "}
                        {formatDateTime(token.updatedAt)}
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void copyToken(token)}
                      >
                        {copiedId === token.id ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Copy aria-hidden="true" />
                        )}
                        {copiedId === token.id ? "Copied" : "Copy"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => rotateMutation.mutate(token.id)}
                      >
                        Rotate
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            type="button"
                            variant="outline-destructive"
                            size="sm"
                            disabled={busy}
                          >
                            Delete
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              Delete token “{token.name}”?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              The client app using this token will start
                              receiving 401 responses immediately.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              variant="destructive"
                              onClick={() => deleteMutation.mutate(token.id)}
                            >
                              Delete token
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                  <code className="break-all rounded-lg border border-border bg-muted/40 px-3 py-2.5 font-mono text-foreground text-xs leading-relaxed">
                    {token.token}
                  </code>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
