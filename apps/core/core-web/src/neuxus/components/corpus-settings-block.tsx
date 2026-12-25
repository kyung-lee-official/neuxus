import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
import { LoadingState } from "@/components/ui/state-panel";
import {
  ApiError,
  type CorpusOperation,
  type CorpusStatus,
  cloneCorpus,
  getCorpusSettings,
  getCorpusStatus,
  knowledgeGlossaryQueryKey,
  listKnowledgeImages,
  listKnowledgePages,
  pullCorpus,
  putCorpusSettings,
  startCaption,
  startChunkify,
  startIngest,
  subscribeCorpusEvents,
  UserQueryKey,
} from "@/neuxus/lib/api";

const corpusSchema = z.object({
  repoUrl: z.string(),
  branch: z.string(),
});

type CorpusValues = z.infer<typeof corpusSchema>;

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function blankToNull(value: string): string | null {
  const t = value.trim();
  return t === "" ? null : t;
}

type SyncHint = {
  tone: "muted" | "ok" | "danger";
  text: string;
};

type ActionKey =
  | "settings"
  | "save"
  | "clone"
  | "pull"
  | "ingest"
  | "chunkify"
  | "caption";

function hintClass(tone: SyncHint["tone"]): string {
  const base = "m-0 rounded-lg border px-3 py-2.5 text-sm leading-relaxed";
  if (tone === "ok") return `${base} border-ok/30 bg-ok/5 text-ok`;
  if (tone === "danger") {
    return `${base} border-destructive/30 bg-destructive/5 text-destructive`;
  }
  return `${base} border-border bg-muted/30 text-muted-foreground`;
}

const STAGE_LABELS: Record<Exclude<CorpusStatus["stage"], null>, string> = {
  clone: "Cloning",
  fetch: "Fetching",
  checkout: "Checking out",
  merge: "Merging",
  ingest: "Ingesting",
  chunkify: "Chunkifying",
  caption: "Captioning",
};

function stageLabel(stage: CorpusStatus["stage"]): string {
  if (!stage) return "Working";
  return STAGE_LABELS[stage];
}

const OPERATION_PAST: Record<CorpusOperation, string> = {
  clone: "Clone",
  pull: "Pull",
  ingest: "Ingest",
  chunkify: "Chunkify",
  caption: "Caption",
};

function progressText(progress: CorpusStatus["progress"]): string | null {
  if (!progress) return null;
  const { phase, percent, processed, total } = progress;
  const phaseLabel =
    phase === "receiving"
      ? "Receiving objects"
      : phase === "resolving"
        ? "Resolving deltas"
        : phase === "chunkify"
          ? "Chunking pages"
          : phase === "caption"
            ? "Captioning images"
            : phase === "embed"
              ? "Embedding"
              : "Checking out files";
  if (processed !== undefined && total !== undefined) {
    return `${phaseLabel}: ${percent}% (${processed}/${total})`;
  }
  return `${phaseLabel}: ${percent}%`;
}

function operationHint(args: {
  status: CorpusStatus | null;
  statusReady: boolean;
  statusConnected: boolean;
  mutationError: string | null;
  hasSavedRepo: boolean;
  finished: CorpusOperation | null;
}): SyncHint | null {
  const {
    status,
    statusReady,
    statusConnected,
    mutationError,
    hasSavedRepo,
    finished,
  } = args;
  if (!statusReady) {
    return { tone: "muted", text: "Checking corpus status…" };
  }
  if (status?.running) {
    const stageText = stageLabel(status.stage);
    const p = progressText(status.progress);
    return {
      tone: "muted",
      text: `${p ? `${stageText} — ${p}` : `${stageText}…`}${statusConnected ? "" : " · reconnecting status…"}`,
    };
  }
  if (mutationError) {
    return { tone: "danger", text: mutationError };
  }
  if (!statusConnected) {
    return { tone: "muted", text: "Live status disconnected — reconnecting…" };
  }
  if (status?.lastError) {
    return {
      tone: "danger",
      text: `Corpus operation failed: ${status.lastError}`,
    };
  }
  if (finished) {
    return { tone: "ok", text: `${OPERATION_PAST[finished]} finished.` };
  }
  if (!hasSavedRepo) {
    return {
      tone: "muted",
      text: "Save a repo URL before cloning, pulling, or syncing.",
    };
  }
  return null;
}

export function CorpusSettingsBlock({
  actorApiKey,
  knowledgeBaseId,
}: {
  actorApiKey: string;
  knowledgeBaseId: string;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<CorpusStatus | null>(null);
  const [statusReady, setStatusReady] = useState(false);
  const [statusConnected, setStatusConnected] = useState(false);
  const [finished, setFinished] = useState<CorpusOperation | null>(null);
  const [lastAction, setLastAction] = useState<ActionKey>("settings");
  const wasRunning = useRef(false);
  const lastOpRef = useRef<CorpusOperation | null>(null);
  const running = status?.running === true;
  const operation = status?.operation ?? null;
  const lastError = status?.lastError ?? null;
  const settingsQuery = useQuery({
    queryKey: UserQueryKey.CorpusSettings(knowledgeBaseId),
    queryFn: () => getCorpusSettings(actorApiKey, knowledgeBaseId),
  });
  const pagesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgePages(knowledgeBaseId),
    queryFn: () => listKnowledgePages(actorApiKey, knowledgeBaseId),
  });
  const imagesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeImages(knowledgeBaseId),
    queryFn: () => listKnowledgeImages(actorApiKey, knowledgeBaseId),
  });

  const form = useForm<CorpusValues>({
    resolver: zodResolver(corpusSchema),
    defaultValues: {
      repoUrl: "",
      branch: "",
    },
  });

  useEffect(() => {
    const data = settingsQuery.data;
    if (!data) return;
    form.reset({
      repoUrl: data.repoUrl ?? "",
      branch: data.branch ?? "",
    });
  }, [settingsQuery.data, form]);

  async function refreshStatus(): Promise<boolean> {
    try {
      const next = await getCorpusStatus(knowledgeBaseId);
      setStatus(next);
      setStatusReady(true);
      return true;
    } catch {
      /* the SSE reconnect loop will retry */
      return false;
    }
  }

  async function onOperationError(error: unknown) {
    if (error instanceof ApiError && error.status === 409) {
      if (await refreshStatus()) setLastAction("settings");
    }
  }

  useEffect(() => {
    const ac = new AbortController();
    let disposed = false;
    const accept = (next: CorpusStatus) => {
      if (disposed) return;
      setStatus(next);
      setStatusReady(true);
    };
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = setTimeout(resolve, ms);
        ac.signal.addEventListener("abort", () => {
          clearTimeout(id);
          resolve();
        });
      });

    void getCorpusStatus(knowledgeBaseId, ac.signal)
      .then(accept)
      .catch(() => {});

    const run = async () => {
      while (!ac.signal.aborted) {
        try {
          await subscribeCorpusEvents(
            actorApiKey,
            knowledgeBaseId,
            accept,
            ac.signal,
            (connected) => {
              if (!disposed) setStatusConnected(connected);
            },
          );
        } catch {
          if (ac.signal.aborted) return;
        }
        if (ac.signal.aborted) return;
        try {
          accept(await getCorpusStatus(knowledgeBaseId, ac.signal));
        } catch {
          /* SSE reconnect loop retries both status and events */
        }
        await sleep(2000);
      }
    };
    void run();
    return () => {
      disposed = true;
      ac.abort();
    };
  }, [actorApiKey, knowledgeBaseId]);

  useEffect(() => {
    if (running) {
      setFinished(null);
      if (operation) lastOpRef.current = operation;
    }
    if (wasRunning.current && !running) {
      setFinished(lastError ? null : lastOpRef.current);
      setLastAction("settings");
      void queryClient.invalidateQueries({
        queryKey: UserQueryKey.CorpusSettings(knowledgeBaseId),
      });
      void queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgePages(knowledgeBaseId),
      });
      void queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgeImages(knowledgeBaseId),
      });
    }
    wasRunning.current = running;
  }, [running, operation, lastError, queryClient, knowledgeBaseId]);

  const saveMutation = useMutation({
    mutationFn: (values: CorpusValues) =>
      putCorpusSettings({
        apiKey: actorApiKey,
        knowledgeBaseId,
        settings: {
          repoUrl: blankToNull(values.repoUrl),
          branch: blankToNull(values.branch),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.CorpusSettings(knowledgeBaseId),
      });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () => cloneCorpus(actorApiKey, knowledgeBaseId),
    onSuccess: async () => {
      await refreshStatus();
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.CorpusSettings(knowledgeBaseId),
      });
    },
    onError: onOperationError,
  });

  const pullMutation = useMutation({
    mutationFn: () => pullCorpus(actorApiKey, knowledgeBaseId),
    onSuccess: async () => {
      await refreshStatus();
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.CorpusSettings(knowledgeBaseId),
      });
    },
    onError: onOperationError,
  });

  const ingestMutation = useMutation({
    mutationFn: () => startIngest(actorApiKey, knowledgeBaseId),
    onSuccess: async () => {
      await refreshStatus();
      await queryClient.invalidateQueries({
        queryKey: knowledgeGlossaryQueryKey(knowledgeBaseId),
      });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgePages(knowledgeBaseId),
      });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgeImages(knowledgeBaseId),
      });
    },
    onError: onOperationError,
  });

  const chunkifyMutation = useMutation({
    mutationFn: () => startChunkify(actorApiKey, knowledgeBaseId),
    onSuccess: async () => {
      setStatus({
        running: true,
        operation: "chunkify",
        stage: "chunkify",
        progress: null,
        lastError: null,
      });
      setStatusReady(true);
      await refreshStatus();
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.KnowledgePages(knowledgeBaseId),
      });
    },
    onError: onOperationError,
  });

  const captionMutation = useMutation({
    mutationFn: () => startCaption(actorApiKey, knowledgeBaseId),
    onSuccess: async () => {
      setStatus({
        running: true,
        operation: "caption",
        stage: "caption",
        progress: null,
        lastError: null,
      });
      setStatusReady(true);
      await refreshStatus();
    },
    onError: onOperationError,
  });

  const busy =
    !statusReady ||
    settingsQuery.isFetching ||
    saveMutation.isPending ||
    cloneMutation.isPending ||
    pullMutation.isPending ||
    ingestMutation.isPending ||
    chunkifyMutation.isPending ||
    captionMutation.isPending ||
    running ||
    form.formState.isSubmitting;

  // Only the most recently triggered action's error is relevant; showing any
  // stale error from an earlier mutation would leave the hint stuck.
  const errorByAction: Record<ActionKey, unknown> = {
    settings: settingsQuery.error,
    save: saveMutation.error,
    clone: cloneMutation.error,
    pull: pullMutation.error,
    ingest: ingestMutation.error,
    chunkify: chunkifyMutation.error,
    caption: captionMutation.error,
  };
  const activeError = errorByAction[lastAction];
  const actionError = activeError ? errorMessage(activeError) : null;

  const lastSyncedSha = settingsQuery.data?.lastSyncedSha;
  const hasSavedRepo = Boolean(settingsQuery.data?.repoUrl);
  const pages = pagesQuery.data?.pages;
  const pageCount = pages?.length ?? null;
  const parentCount = pages
    ? pages.reduce((total, page) => total + page.parentCount, 0)
    : null;
  const childCount = pages
    ? pages.reduce((total, page) => total + page.childCount, 0)
    : null;
  const chunkCount =
    parentCount !== null && childCount !== null
      ? parentCount + childCount
      : null;
  const imageCount = imagesQuery.data?.images.length ?? null;
  const hasPages = (pageCount ?? 0) > 0;
  const countText = (value: number | null) =>
    value === null ? "—" : value.toLocaleString();
  const hint = operationHint({
    status,
    statusReady,
    statusConnected,
    mutationError: actionError,
    hasSavedRepo,
    finished,
  });

  const opButtonLabel = (op: CorpusOperation, idle: string) =>
    running && status?.operation === op ? `${stageLabel(status.stage)}…` : idle;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Corpus repo</CardTitle>
        <CardDescription>
          Git remote for the markdown corpus. Empty URL means no clone.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl
          aria-label="Knowledge base totals"
          aria-busy={pagesQuery.isLoading || imagesQuery.isLoading}
          className="m-0 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div className="rounded-xl border border-border bg-muted/25 px-3.5 py-3">
            <dt className="text-muted-foreground text-xs">Pages</dt>
            <dd className="m-0 font-semibold text-xl tabular-nums tracking-tight">
              {countText(pageCount)}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-muted/25 px-3.5 py-3">
            <dt className="text-muted-foreground text-xs">Chunks</dt>
            <dd className="m-0 flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-xl tabular-nums tracking-tight">
                {countText(chunkCount)}
              </span>
              {parentCount !== null && childCount !== null ? (
                <span className="text-muted-foreground text-xs">
                  {parentCount.toLocaleString()} parents ·{" "}
                  {childCount.toLocaleString()} children
                </span>
              ) : null}
            </dd>
          </div>
          <div className="rounded-xl border border-border bg-muted/25 px-3.5 py-3">
            <dt className="text-muted-foreground text-xs">Images</dt>
            <dd className="m-0 font-semibold text-xl tabular-nums tracking-tight">
              {countText(imageCount)}
            </dd>
          </div>
        </dl>
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-sm text-warning">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <p className="m-0">
            Add this machine's SSH public key to the git repo (deploy key or
            collaborator). Otherwise clone and pull may fail.
          </p>
        </div>

        {settingsQuery.isLoading ? (
          <LoadingState label="Loading corpus settings…" />
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={form.handleSubmit((values) => {
              setLastAction("save");
              saveMutation.mutate(values);
            })}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="corpus-repo-url">Repo URL</Label>
                <Input
                  id="corpus-repo-url"
                  placeholder="https://github.com/org/kb.git"
                  disabled={busy}
                  {...form.register("repoUrl")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="corpus-branch">Branch</Label>
                <Input
                  id="corpus-branch"
                  placeholder="main"
                  disabled={busy}
                  {...form.register("branch")}
                />
              </div>
            </div>
            <p className="m-0 w-fit rounded-md bg-muted/30 px-2 py-1 font-mono text-muted-foreground text-xs">
              Last synced SHA: {lastSyncedSha ?? "none"}
            </p>
            {hint ? (
              <p
                role={hint.tone === "danger" ? "alert" : "status"}
                className={hintClass(hint.tone)}
              >
                {hint.text}
              </p>
            ) : null}
            {saveMutation.isSuccess ? (
              <p role="status" className="m-0 text-ok text-sm">
                Corpus settings saved.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {saveMutation.isPending ? "Saving…" : "Save corpus"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !hasSavedRepo}
                onClick={() => {
                  setLastAction("clone");
                  cloneMutation.mutate();
                }}
              >
                {opButtonLabel("clone", "Clone")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !hasSavedRepo}
                onClick={() => {
                  setLastAction("pull");
                  pullMutation.mutate();
                }}
              >
                {opButtonLabel("pull", "Pull")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !hasSavedRepo}
                onClick={() => {
                  setLastAction("ingest");
                  ingestMutation.mutate();
                }}
              >
                {opButtonLabel("ingest", "Ingest")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !hasPages}
                onClick={() => {
                  setLastAction("chunkify");
                  chunkifyMutation.mutate();
                }}
              >
                {opButtonLabel("chunkify", "Chunkify")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !hasPages}
                onClick={() => {
                  setLastAction("caption");
                  captionMutation.mutate();
                }}
              >
                {opButtonLabel("caption", "Caption")}
              </Button>
            </div>
            {!running ? (
              <div className="rounded-xl border border-border bg-muted/20 p-3.5">
                <p className="m-0 text-muted-foreground text-xs leading-relaxed">
                  Clone and Pull only update the git checkout. Ingest walks the
                  checkout into pages. Chunkify rebuilds pages whose inputs
                  changed and embeds missing vectors. Caption captions and
                  embeds image descriptions.
                </p>
              </div>
            ) : null}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
