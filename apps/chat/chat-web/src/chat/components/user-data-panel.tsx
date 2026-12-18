import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useState } from "react";
import {
  ApiError,
  type ApiUser,
  getUserData,
  UserQueryKey,
} from "@/chat/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorState, LoadingState } from "@/components/ui/state-panel";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CopyButton } from "@/shared/components/copy-button";
import { formatDateTime } from "@/shared/lib/date-time";
import { MarkdownBubble } from "./markdown-bubble";
import type { ApiPayload } from "./response-view";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function UserDataPanel({
  active,
  sessionId,
  lastResponse,
}: {
  active: ApiUser | null;
  sessionId: string | null;
  lastResponse: ApiPayload | null;
}) {
  const [messagePage, setMessagePage] = useState(1);
  const [rawOpen, setRawOpen] = useState(false);

  const dataQuery = useQuery({
    queryKey: active
      ? UserQueryKey.Data(active.id, messagePage)
      : (["users", "none", "data", messagePage] as const),
    queryFn: () => {
      if (!active) throw new Error("No user selected");
      return getUserData({
        id: active.id,
        apiKey: active.apiKey,
        messagePage,
      });
    },
    enabled: Boolean(active),
  });

  const dump = dataQuery.data;
  const err = dataQuery.isError ? errorMessage(dataQuery.error) : null;

  const messages = dump?.messages;
  const sessionMessages = (messages?.items ?? []).filter((m) =>
    sessionId ? m.sessionId === sessionId : true,
  );
  // API returns newest first; chat reads oldest → newest top to bottom.
  const chatMessages = [...sessionMessages].reverse();
  const totalPages = messages
    ? Math.max(1, Math.ceil(messages.total / messages.pageSize))
    : 1;

  const lastAssistantIndex = (() => {
    for (let i = chatMessages.length - 1; i >= 0; i--) {
      if (chatMessages[i]?.role === "assistant") return i;
    }
    return -1;
  })();

  const rawForLatestAssistant =
    lastResponse &&
    !lastResponse.error &&
    lastResponse.sessionId &&
    sessionId &&
    lastResponse.sessionId === sessionId &&
    lastAssistantIndex >= 0
      ? lastResponse
      : null;

  return (
    <section className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 min-w-0 font-display text-foreground text-lg">
          Chat
          {sessionId ? (
            <span className="ml-2 font-mono font-normal text-muted-foreground text-xs">
              Session{" "}
              <code className="break-all font-mono text-xs">{sessionId}</code>
            </span>
          ) : (
            <span className="ml-2 font-normal text-muted-foreground text-sm">
              No chat selected — New chat or Ask to start one.
            </span>
          )}
        </h2>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => void dataQuery.refetch()}
          disabled={!active || dataQuery.isFetching}
        >
          Refresh
        </Button>
      </div>

      {!active ? (
        <p className="m-0 text-muted-foreground text-sm">
          Sign in to view messages.
        </p>
      ) : dataQuery.isLoading ? (
        <LoadingState label="Loading messages…" />
      ) : err && !dump ? (
        <ErrorState
          title="Unable to load messages"
          message={err}
          onRetry={() => void dataQuery.refetch()}
        />
      ) : dump ? (
        <div className="flex flex-col gap-3">
          {err ? (
            <p role="alert" className="m-0 text-destructive text-sm">
              {err}
            </p>
          ) : null}

          {messages && messages.total > messages.pageSize ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-muted-foreground text-xs">
                page {messages.page}/{totalPages} · {messages.pageSize}/page
              </span>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={messagePage <= 1 || dataQuery.isFetching}
                  onClick={() => setMessagePage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={messagePage >= totalPages || dataQuery.isFetching}
                  onClick={() =>
                    setMessagePage((p) => Math.min(totalPages, p + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}

          {!sessionId ? (
            <p className="m-0 text-muted-foreground text-sm">
              Select a chat in the sidebar.
            </p>
          ) : chatMessages.length === 0 ? (
            <p className="m-0 text-muted-foreground text-sm">
              No messages in this chat yet.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {chatMessages.map((m, index) => {
                const isUser = m.role === "user";
                const showRawInfo =
                  !isUser &&
                  index === lastAssistantIndex &&
                  rawForLatestAssistant !== null;
                return (
                  <li
                    key={m.id}
                    className={
                      isUser ? "flex justify-end" : "flex justify-start"
                    }
                  >
                    <div
                      className={
                        isUser
                          ? "flex max-w-[85%] flex-col rounded-2xl rounded-br-md border border-primary bg-primary/15 px-3 py-2"
                          : "relative flex max-w-[85%] flex-col rounded-2xl rounded-bl-md border border-border bg-background px-3 py-2"
                      }
                    >
                      <div
                        className={
                          isUser
                            ? "mb-1 flex flex-wrap justify-end gap-x-2 font-mono text-muted-foreground text-xs"
                            : "mb-1 flex flex-wrap items-center gap-x-2 font-mono text-muted-foreground text-xs"
                        }
                      >
                        <span className="text-foreground">
                          {isUser ? "you" : "assistant"}
                        </span>
                        <span>{formatDateTime(m.createdAt)}</span>
                        {showRawInfo ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                className="ml-auto rounded-full border border-border"
                                aria-label="Show raw API response"
                                onClick={() => setRawOpen(true)}
                              >
                                <Info />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Raw API response</TooltipContent>
                          </Tooltip>
                        ) : null}
                      </div>
                      <MarkdownBubble source={m.content} className="text-sm" />
                      <div className="mt-1 flex justify-end">
                        <CopyButton text={m.content} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <Dialog
        open={rawOpen && rawForLatestAssistant !== null}
        onOpenChange={setRawOpen}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Raw response</DialogTitle>
            <DialogDescription>
              Unmodified JSON returned by the chat API for the latest answer.
            </DialogDescription>
          </DialogHeader>
          <pre className="wrap-break-word m-0 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-2.5 font-mono text-foreground text-xs leading-snug">
            {rawForLatestAssistant
              ? JSON.stringify(rawForLatestAssistant, null, 2)
              : ""}
          </pre>
        </DialogContent>
      </Dialog>
    </section>
  );
}
