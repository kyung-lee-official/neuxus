import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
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
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/state-panel";
import { useNeuxusAuth } from "@/neuxus/components/neuxus-shell";
import {
  type AccountUser,
  ApiError,
  addMember,
  listMembers,
  type Member,
  removeMember,
  searchMemberCandidates,
  transferAdminRole,
  UserQueryKey,
} from "@/neuxus/lib/api";
import { formatDateTime } from "@/shared/lib/date-time";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}

function displayName(member: Member): string {
  return member.name?.trim() || member.email || member.accountUserId;
}

export function MembersPanel() {
  const queryClient = useQueryClient();
  const { role, accountUserId: currentUserId } = useNeuxusAuth();
  const isAdmin = role === "admin";

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AccountUser | null>(null);

  const membersQuery = useQuery({
    queryKey: UserQueryKey.Members,
    queryFn: listMembers,
  });

  const trimmed = query.trim();
  const candidatesQuery = useQuery({
    queryKey: UserQueryKey.MemberCandidates(trimmed),
    queryFn: () => searchMemberCandidates(trimmed),
    enabled: trimmed.length >= 2 && selected === null,
    staleTime: 15_000,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: UserQueryKey.Members });
    await queryClient.invalidateQueries({
      queryKey: UserQueryKey.AdminSession,
    });
  };

  const addMutation = useMutation({
    mutationFn: (user: AccountUser) => addMember(user.id),
    onSuccess: async () => {
      setQuery("");
      setSelected(null);
      await refresh();
    },
  });

  const removeMutation = useMutation({
    mutationFn: (accountUserId: string) => removeMember(accountUserId),
    onSuccess: refresh,
  });

  const transferMutation = useMutation({
    mutationFn: (accountUserId: string) => transferAdminRole(accountUserId),
    onSuccess: refresh,
  });

  const busy =
    addMutation.isPending ||
    removeMutation.isPending ||
    transferMutation.isPending;

  const actionError =
    (addMutation.isError ? errorMessage(addMutation.error) : null) ||
    (removeMutation.isError ? errorMessage(removeMutation.error) : null) ||
    (transferMutation.isError ? errorMessage(transferMutation.error) : null);

  const members = membersQuery.data ?? [];
  const candidates = candidatesQuery.data ?? [];

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Members</CardTitle>
          <CardDescription>
            Manage who can access the neuxus admin UI. Moderators can use every
            admin screen; only an admin can remove members or transfer the admin
            role.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <h3 className="m-0 font-semibold text-base tracking-tight">
            Add a moderator
          </h3>
          <p className="m-0 text-muted-foreground text-sm">
            Search the account directory by email or name, then select the
            person to add.
          </p>
          {actionError ? (
            <p role="alert" className="m-0 text-destructive text-sm">
              {actionError}
            </p>
          ) : null}
          {selected ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-3.5 py-3">
              <div className="flex min-w-0 flex-col">
                <span className="break-all font-medium text-base">
                  {selected.name.trim() || selected.email}
                </span>
                <span className="break-all text-muted-foreground text-xs">
                  {selected.email}
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setSelected(null);
                    setQuery("");
                  }}
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => addMutation.mutate(selected)}
                >
                  {addMutation.isPending ? "Adding…" : "Add moderator"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="member-search">Account email or name</Label>
              <Input
                id="member-search"
                autoComplete="off"
                placeholder="alice@example.com"
                value={query}
                disabled={busy}
                onChange={(event) => setQuery(event.target.value)}
              />
              {trimmed.length < 2 ? (
                <p className="m-0 text-muted-foreground text-sm">
                  Type at least two characters to search the account directory.
                </p>
              ) : candidatesQuery.isLoading ? (
                <LoadingState label="Searching accounts…" />
              ) : candidatesQuery.isError ? (
                <p role="alert" className="m-0 text-destructive text-sm">
                  {errorMessage(candidatesQuery.error)}
                </p>
              ) : candidates.length === 0 ? (
                <p className="m-0 text-muted-foreground text-sm">
                  No matching account. The person must sign up with the account
                  app first.
                </p>
              ) : (
                <ul className="m-0 flex max-h-72 list-none flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border p-0">
                  {candidates.map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        className="flex w-full min-w-0 flex-col items-start gap-0.5 px-3.5 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none"
                        onClick={() => setSelected(user)}
                      >
                        <span className="break-all font-medium text-sm">
                          {user.name.trim() || user.email}
                        </span>
                        <span className="break-all text-muted-foreground text-xs">
                          {user.email}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Current members</CardTitle>
          <CardDescription>
            The admin and every moderator. Exactly one account holds the admin
            role.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {membersQuery.isLoading ? (
            <LoadingState label="Loading members…" />
          ) : membersQuery.isError ? (
            <ErrorState
              title="Unable to load members"
              message={errorMessage(membersQuery.error)}
              onRetry={() => void membersQuery.refetch()}
            />
          ) : members.length === 0 ? (
            <EmptyState
              icon={UsersRound}
              title="No members yet"
              description="Run the seeding script to create the first admin account."
            />
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {members.map((member) => {
                const isSelf = member.accountUserId === currentUserId;

                return (
                  <li
                    key={member.accountUserId}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-2 font-medium text-base">
                          <span className="break-all">
                            {displayName(member)}
                          </span>
                          <Badge
                            variant={
                              member.role === "admin" ? "default" : "secondary"
                            }
                          >
                            {member.role}
                          </Badge>
                          {isSelf ? (
                            <Badge
                              variant="outline"
                              className="font-normal text-muted-foreground"
                            >
                              you
                            </Badge>
                          ) : null}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          <span className="break-all">
                            {member.email ?? "No email on record"}
                          </span>
                          {" · Added "}
                          {formatDateTime(member.createdAt)}
                        </span>
                      </div>

                      {isAdmin && member.role === "moderator" ? (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busy}
                              >
                                Make admin
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Transfer the admin role to{" "}
                                  {displayName(member)}?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  They become the admin and you become a
                                  moderator. You will no longer be able to
                                  remove members or transfer the role back.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() =>
                                    transferMutation.mutate(
                                      member.accountUserId,
                                    )
                                  }
                                >
                                  Transfer admin
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>

                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="outline-destructive"
                                size="sm"
                                disabled={busy}
                              >
                                Remove
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Remove {displayName(member)}?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  Their existing sessions stop working: every
                                  admin request checks the member list.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  variant="destructive"
                                  onClick={() =>
                                    removeMutation.mutate(member.accountUserId)
                                  }
                                >
                                  Remove member
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
