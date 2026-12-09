import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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
    (transferMutation.isError ? errorMessage(transferMutation.error) : null) ||
    (membersQuery.isError ? errorMessage(membersQuery.error) : null) ||
    (candidatesQuery.isError ? errorMessage(candidatesQuery.error) : null);

  const members = membersQuery.data ?? [];
  const candidates = candidatesQuery.data ?? [];

  return (
    <div className="flex w-full flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Add a moderator</CardTitle>
          <CardDescription>
            Search the account directory by email or name, select the person,
            then add them. Moderators can use every admin screen; only an admin
            can remove members or transfer the admin role.
          </CardDescription>
          {actionError ? (
            <p className="m-0 text-destructive text-sm">{actionError}</p>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {selected ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-3">
              <div className="flex min-w-0 flex-col">
                <span className="break-all font-display text-base">
                  {selected.name.trim() || selected.email}
                </span>
                <span className="break-all text-muted-foreground text-xs">
                  {selected.email}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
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
                  size="xs"
                  disabled={busy}
                  onClick={() => addMutation.mutate(selected)}
                >
                  Add moderator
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
                  Type at least two characters.
                </p>
              ) : candidatesQuery.isLoading ? (
                <p className="m-0 text-muted-foreground text-sm">Searching…</p>
              ) : candidates.length === 0 ? (
                <p className="m-0 text-muted-foreground text-sm">
                  No matching account. The person must sign up with the account
                  app first.
                </p>
              ) : (
                <ul className="m-0 flex max-h-72 list-none flex-col divide-y divide-border overflow-y-auto rounded-md border border-border p-0">
                  {candidates.map((user) => (
                    <li key={user.id}>
                      <button
                        type="button"
                        className="flex w-full min-w-0 flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-muted"
                        onClick={() => setSelected(user)}
                      >
                        <span className="break-all font-display text-sm">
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
          <CardTitle className="text-lg">Members</CardTitle>
          <CardDescription>
            The admin and every moderator. Exactly one account holds the admin
            role.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {membersQuery.isLoading ? (
            <p className="m-0 text-muted-foreground text-sm">Loading…</p>
          ) : members.length === 0 ? (
            <p className="m-0 text-muted-foreground text-sm">
              No members yet. Run the seeding script first.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {members.map((member) => {
                const isSelf = member.accountUserId === currentUserId;

                return (
                  <li
                    key={member.accountUserId}
                    className="flex flex-col gap-2 rounded-md border border-border bg-background px-3 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-col">
                        <span className="flex flex-wrap items-center gap-2 font-display text-base">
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
                            <span className="text-muted-foreground text-xs">
                              you
                            </span>
                          ) : null}
                        </span>
                        <span className="text-muted-foreground text-xs">
                          <span className="break-all">
                            {member.email ?? "no email on record"}
                          </span>
                          {" · Added "}
                          {formatDateTime(member.createdAt)}
                        </span>
                      </div>

                      {isAdmin && member.role === "moderator" ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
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
                                <Button
                                  type="button"
                                  onClick={() =>
                                    transferMutation.mutate(
                                      member.accountUserId,
                                    )
                                  }
                                >
                                  Transfer admin
                                </Button>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>

                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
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
                                <Button
                                  type="button"
                                  variant="destructive"
                                  onClick={() =>
                                    removeMutation.mutate(member.accountUserId)
                                  }
                                >
                                  Remove member
                                </Button>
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
