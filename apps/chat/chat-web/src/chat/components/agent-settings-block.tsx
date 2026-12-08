import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ApiError,
  getChatAgentSettings,
  putChatAgentSettings,
  UserQueryKey,
} from "@/chat/lib/api";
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

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function positiveInt(raw: string, label: string): number {
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
  return value;
}

/** Admin-only agent budgets and tool credentials. */
export function AgentSettingsBlock({ apiKey }: { apiKey: string }) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: UserQueryKey.AgentSettings,
    queryFn: () => getChatAgentSettings(apiKey),
  });

  const [deepseekApiKey, setDeepseekApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [maxToolIterations, setMaxToolIterations] = useState("");
  const [streamTimeoutMs, setStreamTimeoutMs] = useState("");
  const [runMaxAttempts, setRunMaxAttempts] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const data = settingsQuery.data;
    if (!data) return;
    setDeepseekApiKey("");
    setClearKey(false);
    setMaxToolIterations(String(data.maxToolIterations));
    setStreamTimeoutMs(String(data.streamTimeoutMs));
    setRunMaxAttempts(String(data.runMaxAttempts));
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const nextMaxIterations = positiveInt(
        maxToolIterations,
        "Max tool iterations",
      );
      const nextStreamTimeout = positiveInt(streamTimeoutMs, "Stream timeout");
      const nextRunAttempts = positiveInt(runMaxAttempts, "Run max attempts");
      const key = deepseekApiKey.trim();
      return putChatAgentSettings({
        apiKey,
        settings: {
          ...(key !== ""
            ? { deepseekApiKey: key }
            : clearKey
              ? { deepseekApiKey: null }
              : {}),
          maxToolIterations: nextMaxIterations,
          streamTimeoutMs: nextStreamTimeout,
          runMaxAttempts: nextRunAttempts,
        },
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(UserQueryKey.AgentSettings, data);
      setDeepseekApiKey("");
      setClearKey(false);
      setNotice("Saved agent settings.");
    },
    onError: () => setNotice(null),
  });

  const defaults = settingsQuery.data?.defaults;
  const busy = settingsQuery.isLoading || saveMutation.isPending;
  const error =
    (settingsQuery.isError ? errorMessage(settingsQuery.error) : null) ||
    (saveMutation.isError ? errorMessage(saveMutation.error) : null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Agent settings</CardTitle>
        <CardDescription>
          Admin-only configuration stored in <code>agent_settings</code>. The
          DeepSeek key is stored server-side, never returned by the API, and is
          not encrypted at rest.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {settingsQuery.isLoading ? (
          <p className="m-0 text-muted-foreground text-sm">
            Loading agent settings…
          </p>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setNotice(null);
              saveMutation.mutate();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deepseek-key">DeepSeek API key</Label>
              <p className="m-0 text-muted-foreground text-xs">
                {settingsQuery.data?.hasDeepseekApiKey
                  ? "A key is configured. Leave blank to keep it."
                  : "No key is configured. fetch_url is unavailable until one is saved."}
              </p>
              <Input
                id="deepseek-key"
                type="password"
                autoComplete="off"
                value={deepseekApiKey}
                placeholder={
                  settingsQuery.data?.hasDeepseekApiKey ? "••••••••" : "sk-…"
                }
                disabled={busy}
                onChange={(event) => {
                  setDeepseekApiKey(event.target.value);
                  setClearKey(false);
                }}
              />
              {settingsQuery.data?.hasDeepseekApiKey ? (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="clear-deepseek-key"
                    checked={clearKey}
                    disabled={busy || deepseekApiKey !== ""}
                    onCheckedChange={(checked) => setClearKey(checked === true)}
                  />
                  <Label
                    htmlFor="clear-deepseek-key"
                    className="font-normal text-muted-foreground text-xs"
                  >
                    Clear the stored key
                  </Label>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="max-tool-iterations">Max tool iterations</Label>
              <Input
                id="max-tool-iterations"
                type="number"
                min={1}
                value={maxToolIterations}
                placeholder={
                  defaults ? String(defaults.maxToolIterations) : "4"
                }
                disabled={busy}
                onChange={(event) => setMaxToolIterations(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stream-timeout">Stream timeout (ms)</Label>
              <Input
                id="stream-timeout"
                type="number"
                min={1}
                value={streamTimeoutMs}
                placeholder={
                  defaults ? String(defaults.streamTimeoutMs) : "300000"
                }
                disabled={busy}
                onChange={(event) => setStreamTimeoutMs(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="run-max-attempts">Run max attempts</Label>
              <Input
                id="run-max-attempts"
                type="number"
                min={1}
                value={runMaxAttempts}
                placeholder={defaults ? String(defaults.runMaxAttempts) : "2"}
                disabled={busy}
                onChange={(event) => setRunMaxAttempts(event.target.value)}
              />
            </div>

            {error ? (
              <p className="m-0 text-destructive text-sm">{error}</p>
            ) : null}
            {notice ? <p className="m-0 text-ok text-sm">{notice}</p> : null}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {saveMutation.isPending ? "Saving…" : "Save agent settings"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !defaults}
                onClick={() => {
                  if (!defaults) return;
                  setMaxToolIterations(String(defaults.maxToolIterations));
                  setStreamTimeoutMs(String(defaults.streamTimeoutMs));
                  setRunMaxAttempts(String(defaults.runMaxAttempts));
                  setNotice(null);
                }}
              >
                Use defaults
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
