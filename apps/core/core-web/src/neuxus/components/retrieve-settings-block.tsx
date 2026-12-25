import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import {
  ApiError,
  getRetrieveSettings,
  putRetrieveSettings,
  resetRetrieveSettings,
  UserQueryKey,
} from "@/neuxus/lib/api";

const retrieveSchema = z.object({
  childLimit: z.string(),
  maxParents: z.string(),
  maxCharacters: z.string(),
});

type RetrieveValues = z.infer<typeof retrieveSchema>;

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function parsePositiveInt(raw: string): number | null {
  const t = raw.trim();
  if (t === "") return null;
  const n = Number.parseInt(t, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function RetrieveSettingsBlock({
  actorApiKey,
}: {
  actorApiKey: string;
}) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: UserQueryKey.RetrieveSettings,
    queryFn: () => getRetrieveSettings(actorApiKey),
  });

  const form = useForm<RetrieveValues>({
    resolver: zodResolver(retrieveSchema),
    defaultValues: {
      childLimit: "",
      maxParents: "",
      maxCharacters: "",
    },
  });

  useEffect(() => {
    const data = settingsQuery.data;
    if (!data) return;
    form.reset({
      childLimit: data.childLimit != null ? String(data.childLimit) : "",
      maxParents: data.maxParents != null ? String(data.maxParents) : "",
      maxCharacters:
        data.maxCharacters != null ? String(data.maxCharacters) : "",
    });
  }, [settingsQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: (values: RetrieveValues) =>
      putRetrieveSettings({
        apiKey: actorApiKey,
        settings: {
          childLimit: parsePositiveInt(values.childLimit),
          maxParents: parsePositiveInt(values.maxParents),
          maxCharacters: parsePositiveInt(values.maxCharacters),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.RetrieveSettings,
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => resetRetrieveSettings(actorApiKey),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.RetrieveSettings,
      });
    },
  });

  const busy =
    settingsQuery.isFetching ||
    saveMutation.isPending ||
    resetMutation.isPending ||
    form.formState.isSubmitting;

  const actionError =
    (saveMutation.isError ? errorMessage(saveMutation.error) : null) ||
    (resetMutation.isError ? errorMessage(resetMutation.error) : null) ||
    (settingsQuery.isError ? errorMessage(settingsQuery.error) : null);

  const placeholders = settingsQuery.data?.defaults;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Retrieve</CardTitle>
        <CardDescription>
          Knobs for the Ask-mode KB retrieval pass: top-K child hits from cosine
          search, then dedupe + cap by parent count and total parent text. Empty
          fields use app defaults at runtime.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {settingsQuery.isLoading ? (
          <LoadingState label="Loading retrieve settings…" />
        ) : settingsQuery.isError ? (
          <ErrorState
            title="Unable to load retrieve settings"
            message={errorMessage(settingsQuery.error)}
            onRetry={() => void settingsQuery.refetch()}
          />
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((values) =>
              saveMutation.mutate(values),
            )}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="retrieve-child-limit">
                  Child limit (top-K)
                </Label>
                <Input
                  id="retrieve-child-limit"
                  inputMode="numeric"
                  placeholder={
                    placeholders ? String(placeholders.childLimit) : undefined
                  }
                  disabled={busy}
                  {...form.register("childLimit")}
                />
                <p className="m-0 text-muted-foreground text-xs">
                  Top-K child rows from the vector distance scan, before
                  deduping by parent.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="retrieve-max-parents">Max parents</Label>
                <Input
                  id="retrieve-max-parents"
                  inputMode="numeric"
                  placeholder={
                    placeholders ? String(placeholders.maxParents) : undefined
                  }
                  disabled={busy}
                  {...form.register("maxParents")}
                />
                <p className="m-0 text-muted-foreground text-xs">
                  Max unique parents included in the LLM context.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="retrieve-max-characters">
                  Max characters (parent text)
                </Label>
                <Input
                  id="retrieve-max-characters"
                  inputMode="numeric"
                  placeholder={
                    placeholders
                      ? String(placeholders.maxCharacters)
                      : undefined
                  }
                  disabled={busy}
                  {...form.register("maxCharacters")}
                />
                <p className="m-0 text-muted-foreground text-xs">
                  Hard cap on total parent-text characters (truncates after
                  this).
                </p>
              </div>
            </div>

            {actionError ? (
              <p
                role="alert"
                className="m-0 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-destructive text-sm"
              >
                {actionError}
              </p>
            ) : null}
            {saveMutation.isSuccess || resetMutation.isSuccess ? (
              <p role="status" className="m-0 text-ok text-sm">
                Retrieve settings saved.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {saveMutation.isPending ? "Saving…" : "Save retrieve settings"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => resetMutation.mutate()}
              >
                {resetMutation.isPending ? "Resetting…" : "Reset to defaults"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
