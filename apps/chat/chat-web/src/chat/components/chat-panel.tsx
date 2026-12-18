import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronsUpDown,
  CircleAlert,
  LoaderCircle,
  Menu,
  MessageSquare,
  Send,
  Square,
} from "lucide-react";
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
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import { Textarea } from "@/components/ui/textarea";
import { CopyButton } from "@/shared/components/copy-button";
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
      <LoadingState label={text} />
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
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
            <ErrorState
              title="Cannot load chat users"
              message={errorMessage(usersQuery.error)}
              onRetry={() => void usersQuery.refetch()}
            />
            <p className="m-0 text-muted-foreground text-sm">
              Check that the chat API is running at{" "}
              <code className="break-all font-mono text-xs">
                {chatApiBaseUrl()}
              </code>
              .
            </p>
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
    <div className="flex h-dvh overflow-hidden bg-background">
      <ActiveUserPanel
        active={active}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-border border-b bg-card px-4 py-3 sm:px-5">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation"
                aria-controls="chat-navigation"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="size-5" />
              </Button>
              <div className="min-w-0">
                <p className="m-0 text-muted-foreground text-xs uppercase tracking-wide">
                  Chat
                </p>
                <h1 className="mt-0.5 mb-0 font-display font-semibold text-foreground text-lg">
                  Ask the knowledge base
                </h1>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SessionStatusChip
                apiUrl={chatApiBaseUrl()}
                sessionId={activeSessionId}
                healthLoading={healthQuery.isLoading}
                healthOk={healthOk}
                healthError={healthError}
              />
              <div className="flex min-w-56 flex-1 flex-col gap-1 text-sm sm:min-w-64">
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
                      <ChevronsUpDown
                        data-icon="inline-end"
                        aria-hidden="true"
                      />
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
          </div>
          {knowledgeBasesQuery.isError ? (
            <div className="mx-auto mt-3 w-full max-w-3xl">
              <ErrorState
                className="py-3"
                title="Unable to load knowledge bases"
                message={errorMessage(knowledgeBasesQuery.error)}
                onRetry={() => void knowledgeBasesQuery.refetch()}
              />
            </div>
          ) : null}
        </header>

        <main className="relative min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-5">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {messagesQuery.isLoading ? (
              <LoadingState label="Loading messages…" />
            ) : messagesQuery.isError ? (
              <ErrorState
                title="Unable to load messages"
                message={errorMessage(messagesQuery.error)}
                onRetry={() => void messagesQuery.refetch()}
              />
            ) : messages.length === 0 && !sending ? (
              <EmptyState
                icon={MessageSquare}
                title="Start a conversation"
                description="Ask a question and the answer will use the selected knowledge bases."
                className="mt-4"
              />
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground text-sm leading-relaxed shadow-xs">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div
                    key={message.id}
                    className="flex max-w-[92%] flex-col gap-1 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 shadow-xs"
                  >
                    <MarkdownBubble source={message.content} />
                    <div className="flex justify-end">
                      <CopyButton text={message.content} />
                    </div>
                  </div>
                ),
              )
            )}

            {sending ? (
              <div className="flex max-w-[92%] flex-col gap-3 rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 shadow-xs">
                {streamTools.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {streamTools.map((tool) => (
                      <div
                        key={tool.id}
                        className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
                      >
                        <div className="flex items-start gap-2">
                          {tool.status === "calling" ? (
                            <LoaderCircle
                              aria-hidden="true"
                              className="mt-0.5 size-4 shrink-0 text-muted-foreground motion-safe:animate-spin"
                            />
                          ) : tool.isError ? (
                            <CircleAlert
                              aria-hidden="true"
                              className="mt-0.5 size-4 shrink-0 text-destructive"
                            />
                          ) : (
                            <Check
                              aria-hidden="true"
                              className="mt-0.5 size-4 shrink-0 text-ok"
                            />
                          )}
                          <span className="font-medium text-foreground text-sm">
                            {toolTitle(tool)}
                          </span>
                        </div>
                        {tool.preview ? (
                          <pre className="m-0 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/40 p-2.5 font-mono text-muted-foreground text-xs leading-snug">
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
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 motion-safe:animate-spin"
                    />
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

        <footer className="shrink-0 border-border border-t bg-card px-4 py-4 sm:px-5">
          {sendError ? (
            <div
              role="alert"
              className="mx-auto mb-3 w-full max-w-3xl rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive text-sm"
            >
              {errorMessage(sendError)}
            </div>
          ) : null}
          <form
            className="mx-auto flex w-full max-w-3xl flex-col gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              const message = draft.trim();
              if (!message) return;
              sendMutation.mutate(message);
            }}
          >
            <div className="flex items-end gap-2 rounded-2xl border border-border bg-background p-2 shadow-xs focus-within:ring-2 focus-within:ring-ring">
              <Textarea
                className="min-h-16 flex-1 resize-none border-0 bg-transparent p-2 shadow-none focus-visible:ring-0"
                aria-label="Message"
                placeholder={
                  knowledgeBaseIds.length === 0
                    ? "Select a knowledge base to start…"
                    : "Ask a question…"
                }
                value={draft}
                disabled={sending || knowledgeBaseIds.length === 0}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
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
                  <Square className="size-3.5" aria-hidden="true" />
                  Stop
                </Button>
              ) : (
                <Button type="submit" disabled={!canSend}>
                  <Send aria-hidden="true" />
                  Send
                </Button>
              )}
            </div>
            <p className="m-0 text-muted-foreground text-xs">
              Enter sends · Shift+Enter adds a new line
            </p>
          </form>
        </footer>
      </div>
    </div>
  );
}
