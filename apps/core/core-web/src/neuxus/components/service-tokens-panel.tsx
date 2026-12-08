import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    (deleteMutation.isError ? errorMessage(deleteMutation.error) : null) ||
    (tokensQuery.isError ? errorMessage(tokensQuery.error) : null);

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
          <CardTitle className="text-lg">Client service tokens</CardTitle>
          <CardDescription>
            One token per client app. Give the token to the app that calls the
            business API. Tokens are shown in plaintext; rotate immediately if
            one leaks.
          </CardDescription>
          {actionError ? (
            <p className="m-0 text-destructive text-sm">{actionError}</p>
          ) : null}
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
              Create token
            </Button>
          </form>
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
            <p className="m-0 text-muted-foreground text-sm">Loading…</p>
          ) : tokens.length === 0 ? (
            <p className="m-0 text-muted-foreground text-sm">
              No service tokens yet. Create one above.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {tokens.map((token) => (
                <li
                  key={token.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-background px-3 py-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="font-display text-base">
                        {token.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        Created {formatDateTime(token.createdAt)} · Updated{" "}
                        {formatDateTime(token.updatedAt)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => void copyToken(token)}
                      >
                        {copiedId === token.id ? "Copied" : "Copy"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={busy}
                        onClick={() => rotateMutation.mutate(token.id)}
                      >
                        Rotate
                      </Button>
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
                              Delete token “{token.name}”?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              The client app using this token will start
                              receiving 401 responses immediately.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={() => deleteMutation.mutate(token.id)}
                            >
                              Delete token
                            </Button>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                  <code className="break-all font-mono text-muted-foreground text-xs">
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
