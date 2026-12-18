import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useActiveUserStore } from "@/chat/lib/active-user-store";
import {
  ApiError,
  type ApiUser,
  chatApiBaseUrl,
  createSession,
  deleteSession,
  listSessions,
  listUsers,
  patchSessionTitle,
  UserQueryKey,
  type UserSessionRow,
} from "@/chat/lib/api";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { LoadingState } from "@/components/ui/state-panel";
import { formatDateTime } from "@/shared/lib/date-time";
import { displayName } from "@/shared/lib/display-name";

function shortSessionId(id: string): string {
  return id.replace(/-/g, "").slice(0, 8);
}

function sessionLabel(session: UserSessionRow): string {
  const title = session.title?.trim();
  return title && title.length > 0 ? title : shortSessionId(session.id);
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function ActiveUserPanel({
  active,
  open,
  onClose,
}: {
  active: ApiUser | null;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const activeSessionId = useActiveUserStore((s) => s.activeSessionId);
  const setActiveSessionId = useActiveUserStore((s) => s.setActiveSessionId);
  const [editingSession, setEditingSession] = useState<UserSessionRow | null>(
    null,
  );
  const [deletingSession, setDeletingSession] = useState<UserSessionRow | null>(
    null,
  );
  const [titleDraft, setTitleDraft] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [isDesktop, setIsDesktop] = useState(
    () => window.matchMedia("(min-width: 1024px)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const drawerHidden = !isDesktop && !open;

  useEffect(() => {
    if (editingSession) titleInputRef.current?.focus();
  }, [editingSession]);

  const usersQuery = useQuery({
    queryKey: UserQueryKey.List,
    queryFn: listUsers,
    enabled: Boolean(active),
  });

  const sessionsQuery = useQuery({
    queryKey: active
      ? UserQueryKey.Sessions(active.id)
      : (["sessions", "none"] as const),
    queryFn: () => {
      if (!active) throw new Error("Not signed in.");
      return listSessions(active.apiKey);
    },
    enabled: Boolean(active),
  });

  const sessions = sessionsQuery.data ?? [];

  useEffect(() => {
    if (!active || sessionsQuery.isLoading) return;
    if (sessions.length === 0) {
      if (activeSessionId) setActiveSessionId(null);
      return;
    }
    if (activeSessionId && sessions.some((s) => s.id === activeSessionId)) {
      return;
    }
    const latest = sessions[0];
    if (latest) setActiveSessionId(latest.id);
  }, [
    active,
    sessions,
    sessionsQuery.isLoading,
    activeSessionId,
    setActiveSessionId,
  ]);

  const createSessionMutation = useMutation({
    mutationFn: () => {
      if (!active) throw new Error("Not signed in.");
      return createSession(active.apiKey);
    },
    onSuccess: async (session) => {
      if (!active) return;
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.Sessions(active.id),
      });
      setActiveSessionId(session.id);
    },
  });

  const renameMutation = useMutation({
    mutationFn: (input: { sessionId: string; title: string | null }) => {
      if (!active) throw new Error("Not signed in.");
      return patchSessionTitle({
        apiKey: active.apiKey,
        sessionId: input.sessionId,
        title: input.title,
      });
    },
    onSuccess: async () => {
      if (!active) return;
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.Sessions(active.id),
      });
      setEditingSession(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (input: { sessionId: string }) => {
      if (!active) throw new Error("Not signed in.");
      return deleteSession({
        apiKey: active.apiKey,
        sessionId: input.sessionId,
      });
    },
    onSuccess: async (_result, input) => {
      if (!active) return;
      if (activeSessionId === input.sessionId) setActiveSessionId(null);
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.Sessions(active.id),
      });
      await queryClient.invalidateQueries({
        queryKey: UserQueryKey.Data(active.id, 1),
      });
      setDeletingSession(null);
    },
  });

  const live =
    active && usersQuery.data
      ? (usersQuery.data.find((u) => u.id === active.id) ?? active)
      : active;

  const err =
    (createSessionMutation.isError
      ? errorMessage(createSessionMutation.error)
      : null) ||
    (sessionsQuery.isError ? errorMessage(sessionsQuery.error) : null) ||
    (renameMutation.isError ? errorMessage(renameMutation.error) : null) ||
    (deleteMutation.isError ? errorMessage(deleteMutation.error) : null);

  function openEditTitle(session: UserSessionRow) {
    setEditingSession(session);
    setTitleDraft(session.title ?? "");
  }

  function saveTitle() {
    if (!editingSession) return;
    const trimmed = titleDraft.trim();
    renameMutation.mutate({
      sessionId: editingSession.id,
      title: trimmed.length > 0 ? trimmed : null,
    });
  }

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          tabIndex={-1}
          className="fixed inset-0 z-40 bg-black/20 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      ) : null}
      <aside
        id="chat-navigation"
        aria-hidden={drawerHidden}
        inert={drawerHidden}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 shrink-0 flex-col gap-3 border-sidebar-border border-r bg-sidebar px-4 py-4 text-sidebar-foreground transition-transform duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:z-auto lg:w-64 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <Link
            to="/"
            className="m-0 rounded-sm font-display text-xl uppercase no-underline hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onClose}
          >
            CHAT
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
        <Separator />
        {!live ? (
          <div className="mt-auto flex shrink-0 flex-col gap-1.5 border-border border-t pt-3">
            <p className="m-0 text-muted-foreground text-sm">
              Nobody signed in.{" "}
              <Link
                to="/auth"
                className="rounded-sm text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={onClose}
              >
                Go to sign in
              </Link>
            </p>
          </div>
        ) : (
          <>
            {err ? (
              <p role="alert" className="m-0 shrink-0 text-destructive text-sm">
                {err}
              </p>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pt-1">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <h3 className="m-0 font-medium text-base text-foreground">
                  Chats
                </h3>
                <Button
                  type="button"
                  size="xs"
                  disabled={createSessionMutation.isPending}
                  onClick={() => createSessionMutation.mutate()}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  {createSessionMutation.isPending ? "Creating…" : "New chat"}
                </Button>
              </div>
              {sessionsQuery.isLoading ? (
                <LoadingState label="Loading chats…" className="text-xs" />
              ) : sessionsQuery.isError ? (
                <p role="alert" className="m-0 text-destructive text-xs">
                  {errorMessage(sessionsQuery.error)}
                </p>
              ) : sessions.length === 0 ? (
                <p className="m-0 text-muted-foreground text-xs leading-relaxed">
                  No chats yet. Start one with New chat, or ask a question.
                </p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {sessions.map((session) => {
                    const selected = session.id === activeSessionId;
                    return (
                      <li key={session.id}>
                        <div
                          className={
                            selected
                              ? "flex w-full items-start gap-0.5 rounded-lg border border-primary/50 bg-primary/5 px-2 py-1.5"
                              : "flex w-full items-start gap-0.5 rounded-lg border border-transparent px-2 py-1.5 hover:bg-muted/50"
                          }
                        >
                          <button
                            type="button"
                            aria-current={selected ? "true" : undefined}
                            className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 rounded-md border-0 bg-transparent p-0 text-left text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => {
                              setActiveSessionId(session.id);
                              onClose();
                            }}
                          >
                            <span className="truncate font-display text-foreground text-sm">
                              {sessionLabel(session)}
                            </span>
                            <span className="font-mono text-muted-foreground text-xs">
                              {formatDateTime(session.updatedAt)}
                            </span>
                          </button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Edit title for ${sessionLabel(session)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditTitle(session);
                            }}
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <Pencil />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Delete chat ${sessionLabel(session)}`}
                            disabled={deleteMutation.isPending}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingSession(session);
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex shrink-0 flex-col gap-1.5 border-border border-t pt-3">
              <h2 className="m-0 flex items-center gap-2 font-medium text-base text-foreground">
                {displayName(live.id)}
                {live.role === "admin" ? (
                  <Badge variant="outline">admin</Badge>
                ) : null}
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                <Button asChild variant="outline" size="xs" className="w-full">
                  <Link
                    to={`/settings/${encodeURIComponent(live.id)}`}
                    onClick={onClose}
                  >
                    Settings
                  </Link>
                </Button>
                <Button asChild variant="outline" size="xs" className="w-full">
                  <Link to="/auth" onClick={onClose}>
                    Switch account
                  </Link>
                </Button>
                {live.role === "admin" ? (
                  <Button
                    asChild
                    variant="outline"
                    size="xs"
                    className="w-full"
                  >
                    <Link to="/settings" onClick={onClose}>
                      Global settings
                    </Link>
                  </Button>
                ) : null}
                <Button asChild variant="outline" size="xs" className="w-full">
                  <a
                    href={`${chatApiBaseUrl()}/openapi`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    OpenAPI
                    <span className="sr-only"> (opens in a new tab)</span>
                    <ExternalLink data-icon="inline-end" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </div>
          </>
        )}

        <Dialog
          open={editingSession !== null}
          onOpenChange={(open) => {
            if (!open && !renameMutation.isPending) setEditingSession(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit chat title</DialogTitle>
              <DialogDescription className="font-mono text-xs">
                {editingSession ? shortSessionId(editingSession.id) : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="session-title">Title</Label>
              <Input
                id="session-title"
                ref={titleInputRef}
                value={titleDraft}
                disabled={renameMutation.isPending}
                placeholder="Optional display name"
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    saveTitle();
                  }
                }}
              />
              <p className="m-0 text-muted-foreground text-xs">
                Leave empty to clear and show the short session id.
              </p>
            </div>
            {renameMutation.isError ? (
              <p role="alert" className="m-0 text-destructive text-sm">
                {errorMessage(renameMutation.error)}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={renameMutation.isPending}
                onClick={() => setEditingSession(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={renameMutation.isPending}
                onClick={saveTitle}
              >
                {renameMutation.isPending ? "Saving…" : "Save title"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog
          open={deletingSession !== null}
          onOpenChange={(open) => {
            if (!open && !deleteMutation.isPending) setDeletingSession(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete{" "}
                {deletingSession ? sessionLabel(deletingSession) : "chat"}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                <span className="font-mono text-xs">
                  {deletingSession ? shortSessionId(deletingSession.id) : ""}
                </span>
                <br />
                All messages in this chat are removed along with it. This cannot
                be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {deleteMutation.isError ? (
              <p role="alert" className="m-0 text-destructive text-sm">
                {errorMessage(deleteMutation.error)}
              </p>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteMutation.isPending}>
                Cancel
              </AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (!deletingSession) return;
                  deleteMutation.mutate({ sessionId: deletingSession.id });
                }}
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete chat"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </aside>
    </>
  );
}
