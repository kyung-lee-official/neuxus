import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import {
  ApiError,
  getLogSettings,
  type LogSink,
  purgeLogSettings,
  putLogSettings,
  resetLogSettings,
  UserQueryKey,
} from "@/neuxus/lib/api";

const logSchema = z.object({
  console: z.boolean(),
  postgres: z.boolean(),
  queueSize: z.string(),
  drainTimeoutMs: z.string(),
  pretty: z.boolean(),
});

type LogValues = z.infer<typeof logSchema>;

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

function sinksFromForm(values: LogValues): readonly LogSink[] | null {
  const sinks: LogSink[] = [];
  if (values.console) sinks.push("console");
  if (values.postgres) sinks.push("postgres");
  return sinks.length > 0 ? sinks : null;
}

export function LogSettingsBlock({ actorApiKey }: { actorApiKey: string }) {
  const queryClient = useQueryClient();
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [purgeDeletedCount, setPurgeDeletedCount] = useState<number | null>(
    null,
  );
  const settingsQuery = useQuery({
    queryKey: UserQueryKey.LogSettings,
    queryFn: () => getLogSettings(actorApiKey),
  });

  const form = useForm<LogValues>({
    resolver: zodResolver(logSchema),
    defaultValues: {
      console: true,
      postgres: false,
      queueSize: "",
      drainTimeoutMs: "",
      pretty: false,
    },
  });

  useEffect(() => {
    const data = settingsQuery.data;
    if (!data) return;
    form.reset({
      console: data.sinks.includes("console"),
      postgres: data.sinks.includes("postgres"),
      queueSize: data.queueSize != null ? String(data.queueSize) : "",
      drainTimeoutMs:
        data.drainTimeoutMs != null ? String(data.drainTimeoutMs) : "",
      pretty: data.pretty ?? false,
    });
  }, [settingsQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: (values: LogValues) =>
      putLogSettings({
        apiKey: actorApiKey,
        settings: {
          sinks: sinksFromForm(values),
          queueSize: parsePositiveInt(values.queueSize),
          drainTimeoutMs: parsePositiveInt(values.drainTimeoutMs),
          pretty: values.pretty,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.LogSettings,
      });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => resetLogSettings(actorApiKey),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.LogSettings,
      });
    },
  });

  const purgeMutation = useMutation({
    mutationFn: () => purgeLogSettings(actorApiKey),
    onSuccess: (result) => {
      setPurgeConfirmOpen(false);
      setPurgeDeletedCount(result.deleted);
    },
  });

  const busy =
    settingsQuery.isFetching ||
    saveMutation.isPending ||
    resetMutation.isPending ||
    purgeMutation.isPending ||
    form.formState.isSubmitting;

  const actionError =
    (saveMutation.isError ? errorMessage(saveMutation.error) : null) ||
    (resetMutation.isError ? errorMessage(resetMutation.error) : null);

  const placeholders = settingsQuery.data?.defaults;
  const defaultSinks = useMemo(
    () => new Set(placeholders?.sinks ?? []),
    [placeholders],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Logger</CardTitle>
        <CardDescription>
          Runtime config for the structured logger. Empty fields use app
          defaults at runtime. Changes apply to new log records only — the
          process must be restarted to apply a new queue capacity.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {settingsQuery.isLoading ? (
          <LoadingState label="Loading log settings…" />
        ) : settingsQuery.isError ? (
          <ErrorState
            title="Unable to load log settings"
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
            <fieldset className="flex flex-col gap-3 rounded-xl border border-border bg-muted/20 p-4">
              <legend className="px-1 font-medium text-sm">Sinks</legend>
              <p className="m-0 text-muted-foreground text-xs">
                Defaults:{" "}
                {Array.from(defaultSinks).length > 0
                  ? Array.from(defaultSinks).join(", ")
                  : "—"}
              </p>
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="log-console"
                  checked={form.watch("console")}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    form.setValue("console", checked === true)
                  }
                />
                <Label htmlFor="log-console" className="font-normal text-sm">
                  <code className="font-mono text-xs">console</code> — stdout
                  (always available)
                </Label>
              </div>
              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="log-postgres"
                  checked={form.watch("postgres")}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    form.setValue("postgres", checked === true)
                  }
                />
                <Label htmlFor="log-postgres" className="font-normal text-sm">
                  <code className="font-mono text-xs">postgres</code> — INSERT
                  rows into <code className="font-mono text-xs">app_log</code>
                </Label>
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="log-queue-size">Queue size</Label>
                <Input
                  id="log-queue-size"
                  inputMode="numeric"
                  placeholder={
                    placeholders ? String(placeholders.queueSize) : undefined
                  }
                  disabled={busy}
                  {...form.register("queueSize")}
                />
                <p className="m-0 text-muted-foreground text-xs">
                  Bounded queue capacity for the postgres sink. Records past the
                  cap are dropped (oldest first).
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="log-drain-timeout">Drain timeout (ms)</Label>
                <Input
                  id="log-drain-timeout"
                  inputMode="numeric"
                  placeholder={
                    placeholders
                      ? String(placeholders.drainTimeoutMs)
                      : undefined
                  }
                  disabled={busy}
                  {...form.register("drainTimeoutMs")}
                />
                <p className="m-0 text-muted-foreground text-xs">
                  Budget for draining the queue on shutdown / SIGTERM.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Checkbox
                id="log-pretty"
                checked={form.watch("pretty")}
                disabled={busy}
                onCheckedChange={(checked) =>
                  form.setValue("pretty", checked === true)
                }
              />
              <Label htmlFor="log-pretty" className="font-normal text-sm">
                Pretty stdout (pino-pretty)
              </Label>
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
                Logger settings saved.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {saveMutation.isPending ? "Saving…" : "Save log settings"}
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

        <Separator />

        <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="space-y-1">
            <h3 className="m-0 font-semibold text-base text-destructive tracking-tight">
              Clear stored logs
            </h3>
            <p className="m-0 text-muted-foreground text-sm leading-relaxed">
              Drop every row currently in{" "}
              <code className="font-mono text-xs">app_log</code>. Logger
              configuration is untouched.
            </p>
          </div>
          {purgeDeletedCount !== null && !purgeMutation.isError ? (
            <p role="status" className="m-0 text-ok text-sm">
              Deleted {purgeDeletedCount}{" "}
              {purgeDeletedCount === 1 ? "row" : "rows"} from{" "}
              <code className="font-mono text-xs">app_log</code>.
            </p>
          ) : null}
          {purgeMutation.isError ? (
            <p role="alert" className="m-0 text-destructive text-sm">
              {errorMessage(purgeMutation.error)}
            </p>
          ) : null}

          <AlertDialog
            open={purgeConfirmOpen}
            onOpenChange={(open) => {
              if (!purgeMutation.isPending) setPurgeConfirmOpen(open);
            }}
          >
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="outline-destructive"
                className="self-start"
                disabled={busy}
                onClick={() => setPurgeDeletedCount(null)}
              >
                Delete all logs
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete all logs?</AlertDialogTitle>
                <AlertDialogDescription>
                  Delete every row in{" "}
                  <code className="font-mono text-xs">app_log</code>? This
                  cannot be undone. Log configuration (sinks, queue size, drain
                  timeout, pretty) is not affected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {purgeMutation.isError ? (
                <p role="alert" className="m-0 text-destructive text-sm">
                  {errorMessage(purgeMutation.error)}
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={purgeMutation.isPending}>
                  Cancel
                </AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={purgeMutation.isPending}
                  onClick={() => purgeMutation.mutate()}
                >
                  {purgeMutation.isPending ? "Deleting…" : "Delete all logs"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
