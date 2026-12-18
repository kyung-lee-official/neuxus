import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import {
  ApiError,
  getMyLogs,
  listUsers,
  type MyLogItem,
  UserQueryKey,
} from "@/chat/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/shared/lib/date-time";
import { displayName } from "@/shared/lib/display-name";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function levelBadge(level: string) {
  if (level === "error" || level === "fatal") {
    return <Badge variant="destructive">{level}</Badge>;
  }
  if (level === "warn" || level === "warning") {
    return (
      <Badge variant="outline" className="border-warning/40 text-warning">
        {level}
      </Badge>
    );
  }
  return <Badge variant="secondary">{level}</Badge>;
}

function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

function formatMeta(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

type TopKHit = {
  childId: string;
  parentId: string;
  pageId: string;
  score: number;
  text: string;
};

function extractTopK(item: MyLogItem): TopKHit[] | null {
  if (item.name !== "retrieve") return null;
  const meta = item.meta;
  if (!meta || typeof meta !== "object") return null;
  const topK = (meta as { topK?: unknown }).topK;
  if (!Array.isArray(topK)) return null;
  const hits: TopKHit[] = [];
  for (const raw of topK) {
    if (!raw || typeof raw !== "object") continue;
    const h = raw as Partial<TopKHit>;
    if (
      typeof h.childId === "string" &&
      typeof h.parentId === "string" &&
      typeof h.pageId === "string" &&
      typeof h.score === "number" &&
      typeof h.text === "string"
    ) {
      hits.push({
        childId: h.childId,
        parentId: h.parentId,
        pageId: h.pageId,
        score: h.score,
        text: h.text,
      });
    }
  }
  return hits;
}

type SynthesisContent = {
  system: string | null;
  prompt: string | null;
  response: string | null;
  error: string | null;
};

function extractSynthesisContent(item: MyLogItem): SynthesisContent | null {
  if (item.name !== "synthesis") return null;
  const meta = item.meta;
  if (!meta || typeof meta !== "object") return null;
  const m = meta as {
    system?: unknown;
    prompt?: unknown;
    response?: unknown;
    error?: unknown;
  };
  const system = typeof m.system === "string" ? m.system : null;
  const prompt = typeof m.prompt === "string" ? m.prompt : null;
  const response = typeof m.response === "string" ? m.response : null;
  const error = typeof m.error === "string" ? m.error : null;
  if (!system && !prompt && !response && !error) return null;
  return { system, prompt, response, error };
}

type PreviewKind = "topk" | "synthesis";

function previewKind(item: MyLogItem): PreviewKind | null {
  if (extractTopK(item) !== null) return "topk";
  if (extractSynthesisContent(item) !== null) return "synthesis";
  return null;
}

function previewButtonLabel(kind: PreviewKind): string {
  return kind === "topk" ? "Preview top-k" : "Preview content";
}

function previewModalTitle(kind: PreviewKind): string {
  return kind === "topk" ? "Top-K hits" : "Synthesis content";
}

export function MyLogsPanel() {
  const activeUserId = useActiveUserStore((s) => s.activeUserId);
  const [selected, setSelected] = useState<MyLogItem | null>(null);
  const [previewItem, setPreviewItem] = useState<MyLogItem | null>(null);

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
    return users.find((u) => u.id === activeUserId) ?? null;
  }, [usersQuery.data, activeUserId]);

  if (!storeReady) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <LoadingState label="Loading session…" />
      </main>
    );
  }

  if (!activeUserId || !active) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <EmptyState
          icon={FileText}
          title="Sign in to view logs"
          description="Your retrieve and synthesis activity appears here after you sign in."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/auth">Go to sign in</Link>
            </Button>
          }
          className="w-full max-w-md"
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center px-5 pt-16 pb-16">
      <div className="flex w-full max-w-4xl flex-col gap-4">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-2xl">My logs</CardTitle>
              <Button asChild variant="outline" size="sm">
                <Link to="/">Back to chat</Link>
              </Button>
            </div>
            <CardDescription>
              Retrieve and synthesis activity for {displayName(active.id)},
              newest first.
            </CardDescription>
          </CardHeader>
        </Card>

        {usersQuery.isError ? (
          <Card>
            <CardContent>
              <ErrorState
                title="Unable to load user"
                message={errorMessage(usersQuery.error)}
                onRetry={() => void usersQuery.refetch()}
              />
            </CardContent>
          </Card>
        ) : null}

        <List
          apiKey={active.apiKey}
          userId={active.id}
          onSelect={setSelected}
          onPreview={setPreviewItem}
        />
      </div>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {selected ? `${selected.name ?? "log"} — ${selected.msg}` : ""}
            </DialogTitle>
            <DialogDescription>Structured log record.</DialogDescription>
          </DialogHeader>
          {selected ? <LogDetail item={selected} /> : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={previewItem !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewItem(null);
        }}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {previewItem
                ? previewModalTitle(previewKind(previewItem) ?? "synthesis")
                : ""}
            </DialogTitle>
            <DialogDescription>
              Logged content for this retrieve/synthesis call.
            </DialogDescription>
          </DialogHeader>
          {previewItem && previewKind(previewItem) === "topk" ? (
            <TopKPreview item={previewItem} />
          ) : null}
          {previewItem && previewKind(previewItem) === "synthesis" ? (
            <SynthesisPreview item={previewItem} />
          ) : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function List({
  apiKey,
  userId,
  onSelect,
  onPreview,
}: {
  apiKey: string;
  userId: string;
  onSelect: (item: MyLogItem) => void;
  onPreview: (item: MyLogItem) => void;
}) {
  const query = useInfiniteQuery({
    queryKey: UserQueryKey.MyLogs(userId, null),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      getMyLogs({ apiKey, userId, cursor: pageParam, limit: 50 }),
    getNextPageParam: (last) => last.nextCursor,
  });

  const items = query.data?.pages.flatMap((p) => p.items) ?? [];

  if (query.isLoading) {
    return (
      <Card>
        <CardContent>
          <LoadingState label="Loading logs…" />
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <Card>
        <CardContent>
          <ErrorState
            title="Unable to load logs"
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={FileText}
            title="No logs yet"
            description="Send a question from the chat page to generate retrieve and synthesis activity."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-44">Time</TableHead>
              <TableHead className="w-24">Level</TableHead>
              <TableHead className="w-28">Name</TableHead>
              <TableHead>Message</TableHead>
              <TableHead className="w-36">Preview</TableHead>
              <TableHead className="w-24 text-right">Id</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((it) => {
              const kind = previewKind(it);
              return (
                <TableRow key={it.id}>
                  <TableCell className="font-mono text-muted-foreground text-xs">
                    {formatDateTime(it.createdAt)}
                  </TableCell>
                  <TableCell>{levelBadge(it.level)}</TableCell>
                  <TableCell className="font-mono text-foreground text-xs">
                    {it.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="max-w-full truncate rounded-sm text-left text-foreground text-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onSelect(it)}
                    >
                      {it.msg}
                    </button>
                  </TableCell>
                  <TableCell>
                    {kind ? (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        onClick={() => onPreview(it)}
                      >
                        {previewButtonLabel(kind)}
                      </Button>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-mono text-muted-foreground text-xs">
                    #{shortId(it.id)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? "Loading…" : "Load more logs"}
          </Button>
        </div>
      ) : null}
    </>
  );
}

function LogDetail({ item }: { item: MyLogItem }) {
  return (
    <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
      <dl className="m-0 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">id</dt>
        <dd className="m-0 break-all font-mono text-foreground text-xs">
          {item.id}
        </dd>
        <dt className="text-muted-foreground">time</dt>
        <dd className="m-0 font-mono text-foreground text-xs">
          {formatDateTime(item.createdAt)}
        </dd>
        <dt className="text-muted-foreground">level</dt>
        <dd className="m-0 text-foreground text-xs">{item.level}</dd>
        <dt className="text-muted-foreground">name</dt>
        <dd className="m-0 font-mono text-foreground text-xs">
          {item.name ?? "—"}
        </dd>
        <dt className="text-muted-foreground">msg</dt>
        <dd className="m-0 break-words text-foreground text-xs">{item.msg}</dd>
      </dl>
      <div>
        <h3 className="m-0 mb-1 font-display text-foreground text-sm">meta</h3>
        <pre className="m-0 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-3 font-mono text-foreground text-xs leading-relaxed">
          {formatMeta(item.meta)}
        </pre>
      </div>
    </div>
  );
}

function TopKPreview({ item }: { item: MyLogItem }) {
  const hits = extractTopK(item);
  if (!hits || hits.length === 0) {
    return (
      <p className="m-0 text-muted-foreground text-sm">No top-K hits logged.</p>
    );
  }
  return (
    <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
      <p className="m-0 text-muted-foreground text-xs">
        {hits.length} {hits.length === 1 ? "hit" : "hits"} from the cosine scan,
        newest-first. Plain text, no JSON escaping.
      </p>
      {hits.map((hit, i) => (
        <section key={hit.childId} className="flex flex-col gap-1.5">
          <div className="font-mono text-muted-foreground text-xs">
            # {i + 1} score={hit.score.toFixed(4)} childId={hit.childId}{" "}
            parentId={hit.parentId} pageId={hit.pageId}
          </div>
          <pre className="m-0 whitespace-pre-wrap rounded-md border border-border bg-background p-2 font-mono text-foreground text-xs">
            {hit.text}
          </pre>
        </section>
      ))}
    </div>
  );
}

function SynthesisPreview({ item }: { item: MyLogItem }) {
  const content = extractSynthesisContent(item);
  if (!content) {
    return (
      <p className="m-0 text-muted-foreground text-sm">
        No synthesis content logged.
      </p>
    );
  }
  return (
    <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
      <p className="m-0 text-muted-foreground text-xs">
        Raw text from the synthesis call. Newlines preserved; no JSON escaping.
      </p>
      {content.system ? (
        <PreviewSection title="System prompt" body={content.system} />
      ) : null}
      {content.prompt ? (
        <PreviewSection title="Prompt" body={content.prompt} />
      ) : null}
      {content.response ? (
        <PreviewSection title="Response" body={content.response} />
      ) : null}
      {content.error ? (
        <PreviewSection title="Error" body={content.error} tone="danger" />
      ) : null}
    </div>
  );
}

function PreviewSection({
  title,
  body,
  tone = "default",
}: {
  title: string;
  body: string;
  tone?: "default" | "danger";
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3
        className={`m-0 font-display text-sm ${tone === "danger" ? "text-destructive" : "text-foreground"}`}
      >
        {title}
      </h3>
      <pre className="m-0 whitespace-pre-wrap rounded-md border border-border bg-background p-2 font-mono text-foreground text-xs">
        {body}
      </pre>
    </section>
  );
}
