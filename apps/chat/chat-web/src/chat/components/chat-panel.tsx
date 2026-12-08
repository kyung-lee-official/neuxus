import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronsUpDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import {
  ApiError,
  answerChatRunQuestion,
  cancelChatRun,
  chatApiBaseUrl,
  getHealth,
  listChatKnowledgeBases,
  listSessionMessages,
  listUsers,
  type QueryStreamEvent,
  streamDurableQuery,
  UserQueryKey,
} from "@/chat/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { ActiveUserPanel } from "./active-user-panel";
import { MarkdownBubble } from "./markdown-bubble";
import { QuestionCard } from "./question-card";
import { SessionStatusChip } from "./session-status-chip";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

function CenteredHint({ text }: { text: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <p className="m-0 text-muted-foreground text-sm">{text}</p>
    </main>
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";
}

type StreamTool = {
  id: string;
  name: string;
  input: Record<string, unknown>;
  status: "calling" | "done";
  isError?: boolean;
  preview?: string;
};

type PendingQuestion = Extract<QueryStreamEvent, { type: "question" }>;

function toolTitle(tool: StreamTool): string {
  if (tool.status === "calling") {
    const url = tool.input.url;
    return typeof url === "string" ? `Fetching ${url}` : `Calling ${tool.name}`;
  }
  return `${tool.name} ${tool.isError ? "failed" : "completed"}`;
}

export function ChatPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeUserId = useActiveUserStore((s) => s.activeUserId);
  const activeSessionId = useActiveUserStore((s) => s.activeSessionId);
  const setActiveUserId = useActiveUserStore((s) => s.setActiveUserId);
  const setActiveSessionId = useActiveUserStore((s) => s.setActiveSessionId);
  const [storeReady, setStoreReady] = useState(false);
  const [knowledgeBaseIds, setKnowledgeBaseIds] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [streamedAnswer, setStreamedAnswer] = useState("");
  const [streamTools, setStreamTools] = useState<StreamTool[]>([]);
  const [pendingQuestion, setPendingQuestion] =
    useState<PendingQuestion | null>(null);
  const [questionSubmitting, setQuestionSubmitting] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setStoreReady(useActiveUserStore.persist.hasHydrated());
    return useActiveUserStore.persist.onFinishHydration(() => {
      setStoreReady(true);
    });
  }, []);

  const healthQuery = useQuery({
    queryKey: UserQueryKey.Health,
    queryFn: getHealth,
  });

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

  useEffect(() => {
    if (!storeReady) return;
    if (!activeUserId) {
      navigate("/auth", { replace: true });
      return;
    }
    const users = usersQuery.data;
    if (!users) return;
    if (!users.some((u) => u.id === activeUserId)) {
      setActiveUserId(null);
      navigate("/auth", { replace: true });
    }
  }, [storeReady, activeUserId, usersQuery.data, navigate, setActiveUserId]);

  const knowledgeBasesQuery = useQuery({
    queryKey: UserQueryKey.KnowledgeBases,
    queryFn: () => {
      if (!active) throw new Error("Not signed in.");
      return listChatKnowledgeBases(active.apiKey);
    },
    enabled: Boolean(active),
  });

  const knowledgeBases = knowledgeBasesQuery.data ?? [];

  useEffect(() => {
    const data = knowledgeBasesQuery.data;
    if (!data) return;
    setKnowledgeBaseIds((current) => {
      const valid = current.filter((id) => data.some((base) => base.id === id));
      if (valid.length > 0) return valid;
      if (current.length === 0 && data[0]) return [data[0].id];
      return [];
    });
  }, [knowledgeBasesQuery.data]);

  const messagesQuery = useQuery({
    queryKey: activeSessionId
      ? UserQueryKey.SessionMessages(activeSessionId)
      : (["sessions", "none", "messages"] as const),
    queryFn: () => {
      if (!active || !activeSessionId) throw new Error("No session selected.");
      return listSessionMessages({
        apiKey: active.apiKey,
        sessionId: activeSessionId,
      });
    },
    enabled: Boolean(active && activeSessionId),
  });

  const sendMutation = useMutation({
    mutationFn: async (message: string) => {
      if (!active) throw new Error("Not signed in.");
      if (knowledgeBaseIds.length === 0)
        throw new Error("Choose a knowledge base.");

      const controller = new AbortController();
      abortRef.current = controller;
      runIdRef.current = null;
      setStreamedAnswer("");
      setStreamTools([]);
      setPendingQuestion(null);
      setQuestionError(null);

      return streamDurableQuery({
        apiKey: active.apiKey,
        message,
        knowledgeBaseIds,
        sessionId: activeSessionId,
        idempotencyKey: crypto.randomUUID(),
        signal: controller.signal,
        onRun: (run) => {
          runIdRef.current = run.id;
        },
        onEvent: (event) => {
          if (event.type === "delta") {
            setStreamedAnswer((current) => current + event.text);
          } else if (event.type === "tool_call") {
            setStreamTools((current) => [
              ...current,
              {
                id: event.id,
                name: event.name,
                input: event.input,
                status: "calling",
              },
            ]);
          } else if (event.type === "tool_result") {
            setStreamTools((current) =>
              current.map((tool) =>
                tool.id === event.id
                  ? {
                      ...tool,
                      status: "done",
                      isError: event.isError,
                      preview: event.preview,
                    }
                  : tool,
              ),
            );
          } else if (event.type === "question") {
            setQuestionError(null);
            setPendingQuestion(event);
          }
        },
      });
    },
    onSuccess: async (result) => {
      setDraft("");
      setStreamedAnswer("");
      setStreamTools([]);
      setPendingQuestion(null);
      setQuestionError(null);
      runIdRef.current = null;
      if (result.sessionId && result.sessionId !== activeSessionId) {
        setActiveSessionId(result.sessionId);
      }
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.SessionMessages(result.sessionId),
      });
      if (active) {
        await queryClient.invalidateQueries({
          queryKey: UserQueryKey.Sessions(active.id),
        });
      }
    },
    onError: () => {
      setStreamedAnswer("");
      setStreamTools([]);
      setPendingQuestion(null);
      setQuestionError(null);
      runIdRef.current = null;
    },
    onSettled: () => {
      abortRef.current = null;
    },
  });

  async function submitQuestion(answer: string | string[]) {
    if (!active || !runIdRef.current || !pendingQuestion) return;
    setQuestionSubmitting(true);
    setQuestionError(null);
    try {
      await answerChatRunQuestion({
        apiKey: active.apiKey,
        runId: runIdRef.current,
        questionId: pendingQuestion.questionId,
        answer,
      });
      setPendingQuestion(null);
    } catch (error) {
      setQuestionError(errorMessage(error));
    } finally {
      setQuestionSubmitting(false);
    }
  }

  async function stopRun() {
    const runId = runIdRef.current;
    if (runId && active) {
      try {
        await cancelChatRun({ apiKey: active.apiKey, runId });
      } catch {
        /* stopping the stream still detaches the UI */
      }
    }
    abortRef.current?.abort();
  }

  const messages = messagesQuery.data ?? [];
  const sending = sendMutation.isPending;
  const sendError =
    sendMutation.isError && !isAbortError(sendMutation.error)
      ? sendMutation.error
      : null;

  useEffect(() => {
    if (
      messages.length === 0 &&
      !sending &&
      streamedAnswer === "" &&
      streamTools.length === 0 &&
      !pendingQuestion
    ) {
      return;
    }
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [
    messages.length,
    sending,
    streamedAnswer,
    streamTools.length,
    pendingQuestion,
  ]);

  if (!storeReady) {
    return <CenteredHint text="Loading session…" />;
  }

  if (!activeUserId) {
    return <CenteredHint text="Redirecting to sign in…" />;
  }

  if (usersQuery.isLoading) {
    return <CenteredHint text="Loading user…" />;
  }

  if (usersQuery.isError) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col gap-3">
            <h1 className="m-0 font-display text-foreground text-xl">
              Cannot load chat users
            </h1>
            <p className="m-0 text-destructive text-sm">
              {errorMessage(usersQuery.error)}
            </p>
            <p className="m-0 text-muted-foreground text-sm">
              Check that the chat API is running at{" "}
              <code className="font-mono text-xs">{chatApiBaseUrl()}</code>.
            </p>
            <Button
              type="button"
              className="self-start"
              onClick={() => void usersQuery.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!active) {
    return <CenteredHint text="Redirecting to sign in…" />;
  }

  const healthOk = healthQuery.data?.ok === true;
  const healthError = healthQuery.isError
    ? errorMessage(healthQuery.error)
    : null;
  const canSend =
    knowledgeBaseIds.length > 0 && draft.trim() !== "" && !sending;

  return (
    <div className="flex h-dvh overflow-hidden">
      <ActiveUserPanel active={active} />
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="pointer-events-none absolute top-3 left-3 z-20">
          <div className="pointer-events-auto">
            <SessionStatusChip
              apiUrl={chatApiBaseUrl()}
              sessionId={activeSessionId}
              healthLoading={healthQuery.isLoading}
              healthOk={healthOk}
              healthError={healthError}
            />
          </div>
        </div>

        <header className="shrink-0 border-border border-b bg-card px-5 py-3 pl-14">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-end justify-between gap-3">
            <div>
              <p className="m-0 font-display text-muted-foreground text-xs uppercase tracking-wide">
                CHAT
              </p>
              <h1 className="mt-1 mb-0 font-display text-foreground text-xl">
                Ask the knowledge base
              </h1>
            </div>
            <div className="flex min-w-64 flex-col gap-1 text-sm">
              <span className="text-muted-foreground text-xs">
                Knowledge bases ({knowledgeBaseIds.length})
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between font-normal"
                    disabled={knowledgeBasesQuery.isLoading || sending}
                  >
                    <span className="truncate">
                      {knowledgeBases.length === 0
                        ? "No knowledge bases"
                        : knowledgeBases
                            .filter((base) =>
                              knowledgeBaseIds.includes(base.id),
                            )
                            .map((base) => base.name)
                            .join(", ") || "Select knowledge bases"}
                    </span>
                    <ChevronsUpDown data-icon="inline-end" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  <DropdownMenuLabel>Knowledge bases</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {knowledgeBases.length === 0 ? (
                    <p className="m-0 px-2 py-1.5 text-muted-foreground text-sm">
                      No knowledge bases
                    </p>
                  ) : (
                    knowledgeBases.map((base) => (
                      <DropdownMenuCheckboxItem
                        key={base.id}
                        checked={knowledgeBaseIds.includes(base.id)}
                        disabled={knowledgeBasesQuery.isLoading || sending}
                        onCheckedChange={(checked) => {
                          setKnowledgeBaseIds((current) =>
                            checked
                              ? [...current, base.id]
                              : current.filter((id) => id !== base.id),
                          );
                        }}
                      >
                        {base.name}
                      </DropdownMenuCheckboxItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {knowledgeBasesQuery.isError ? (
            <p className="mx-auto mt-2 mb-0 w-full max-w-3xl text-destructive text-sm">
              {errorMessage(knowledgeBasesQuery.error)}
            </p>
          ) : null}
        </header>

        <main className="relative min-h-0 flex-1 overflow-y-auto px-5 py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {messagesQuery.isLoading ? (
              <p className="m-0 text-muted-foreground text-sm">
                Loading messages…
              </p>
            ) : messagesQuery.isError ? (
              <p className="m-0 text-destructive text-sm">
                {errorMessage(messagesQuery.error)}
              </p>
            ) : messages.length === 0 && !sending ? (
              <div className="rounded-md border border-border bg-card p-5">
                <p className="m-0 text-muted-foreground text-sm">
                  No messages yet. Ask a question and the answer will use the
                  selected knowledge bases.
                </p>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-md border border-primary bg-primary px-3.5 py-2.5 text-primary-foreground text-sm">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div
                    key={message.id}
                    className="rounded-md border border-border bg-card px-3.5 py-2.5"
                  >
                    <MarkdownBubble source={message.content} />
                  </div>
                ),
              )
            )}

            {sending ? (
              <div className="flex flex-col gap-3 rounded-md border border-border bg-card px-3.5 py-2.5">
                {streamTools.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {streamTools.map((tool) => (
                      <div
                        key={tool.id}
                        className="rounded border border-border bg-background p-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              tool.status === "calling"
                                ? "h-2 w-2 animate-pulse rounded-full bg-primary"
                                : tool.isError
                                  ? "h-2 w-2 rounded-full bg-destructive"
                                  : "h-2 w-2 rounded-full bg-ok"
                            }
                          />
                          <span className="font-display text-foreground text-sm">
                            {toolTitle(tool)}
                          </span>
                        </div>
                        {tool.preview ? (
                          <pre className="m-0 mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words font-mono text-muted-foreground text-xs leading-snug">
                            {tool.preview}
                          </pre>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}

                {pendingQuestion ? (
                  <QuestionCard
                    key={pendingQuestion.questionId}
                    question={pendingQuestion}
                    submitting={questionSubmitting}
                    error={questionError}
                    onSubmit={(answer) => void submitQuestion(answer)}
                  />
                ) : null}

                {streamedAnswer ? (
                  <MarkdownBubble source={streamedAnswer} />
                ) : pendingQuestion ? null : (
                  <div className="flex items-center gap-2 text-muted-foreground text-sm">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                    {streamTools.length > 0
                      ? "Waiting for the model…"
                      : "Retrieving evidence and asking the model…"}
                  </div>
                )}
              </div>
            ) : null}
            <div ref={bottomRef} />
          </div>
        </main>

        <footer className="shrink-0 border-border border-t bg-card px-5 py-4">
          <form
            className="mx-auto flex w-full max-w-3xl flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const message = draft.trim();
              if (!message) return;
              sendMutation.mutate(message);
            }}
          >
            <div className="flex items-end gap-2">
              <Textarea
                className="min-h-20 flex-1 resize-y"
                placeholder="Ask a question…"
                value={draft}
                disabled={sending || knowledgeBaseIds.length === 0}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              {sending ? (
                <Button
                  type="button"
                  variant="outline"
                  className="border-destructive text-destructive hover:bg-destructive/10"
                  onClick={() => void stopRun()}
                >
                  Stop
                </Button>
              ) : (
                <Button type="submit" disabled={!canSend}>
                  Send
                </Button>
              )}
            </div>
            {sendError ? (
              <p className="m-0 text-destructive text-sm">
                {errorMessage(sendError)}
              </p>
            ) : null}
            <p className="m-0 text-muted-foreground text-xs">
              Enter sends · Shift+Enter adds a newline
            </p>
          </form>
        </footer>
      </div>
    </div>
  );
}
