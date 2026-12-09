import { status } from "elysia";
import {
  accountInternalSecret,
  accountInternalUrl,
} from "../../shared/config.ts";
import {
  createMember,
  deleteMember,
  findMemberByUserId,
  listMembers,
  transferAdmin,
  updateMemberProfile,
} from "./dal.ts";

export type AccountUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
};

export type MemberRole = "admin" | "moderator";

type MemberRow = NonNullable<Awaited<ReturnType<typeof findMemberByUserId>>>;

function memberJson(row: MemberRow) {
  return {
    accountUserId: row.accountUserId,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function accountApi<T>(path: string): Promise<T> {
  const baseUrl = accountInternalUrl();
  const secret = accountInternalSecret();

  if (!baseUrl || !secret) {
    throw status(503, { error: "Account directory is not configured" });
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${secret}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("failed to reach the account directory", error);
    throw status(502, { error: "Account directory is unavailable" });
  }

  if (!response.ok) {
    if (response.status === 404) throw status(404, { error: "Not found" });
    console.error(`account-api returned ${response.status} for ${path}`);
    throw status(502, { error: "Account directory is unavailable" });
  }

  return (await response.json()) as T;
}

async function findAccountUser(accountUserId: string): Promise<AccountUser> {
  const { user } = await accountApi<{ user: AccountUser }>(
    `/api/internal/users/${encodeURIComponent(accountUserId)}`,
  );
  return user;
}

export abstract class Members {
  static async list() {
    const rows = await listMembers();
    return { members: rows.map(memberJson) };
  }

  /// Account-app users who are not neuxus members yet. Search is fuzzy by
  /// email or name (`/api/internal/users`); the admin picks a row, so an exact
  /// email lookup is not needed.
  static async candidates(query: string | undefined) {
    const value = (query ?? "").trim();
    if (value.length < 2) return { users: [] };

    const { users } = await accountApi<{ users: AccountUser[] }>(
      `/api/internal/users?query=${encodeURIComponent(value)}`,
    );
    if (users.length === 0) return { users: [] };

    const existing = await listMembers();
    const memberIds = new Set(existing.map((row) => row.accountUserId));

    return { users: users.filter((user) => !memberIds.has(user.id)) };
  }

  /// Adds an existing account user as a moderator. Moderators may add other
  /// moderators; only an admin can remove them.
  static async add(accountUserId: string) {
    const existing = await findMemberByUserId(accountUserId);
    if (existing) {
      throw status(409, { error: "That account is already a member" });
    }

    const user = await findAccountUser(accountUserId);
    try {
      const row = await createMember({
        accountUserId: user.id,
        email: user.email,
        name: user.name,
        role: "moderator",
      });
      return { member: memberJson(row) };
    } catch (error) {
      /// Two admins selecting the same account at once: the primary key wins.
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        (error as { code?: string }).code === "P2002"
      ) {
        throw status(409, { error: "That account is already a member" });
      }
      throw error;
    }
  }

  static async remove(
    requester: { accountUserId: string; role: MemberRole },
    accountUserId: string,
  ) {
    if (requester.role !== "admin") {
      throw status(403, { error: "Only an admin can remove members" });
    }

    const target = await findMemberByUserId(accountUserId);
    if (!target) throw status(404, { error: "Member not found" });
    if (target.role === "admin") {
      throw status(409, {
        error: "Transfer the admin role before removing that account",
      });
    }

    await deleteMember(accountUserId);
    return { deleted: true as const, accountUserId };
  }

  /// Promotes an existing moderator and demotes the calling admin to moderator.
  static async transferAdmin(
    requester: { accountUserId: string; role: MemberRole },
    accountUserId: string,
  ) {
    if (requester.role !== "admin") {
      throw status(403, { error: "Only an admin can transfer the admin role" });
    }
    if (requester.accountUserId === accountUserId) {
      throw status(400, { error: "You are already the admin" });
    }

    const target = await findMemberByUserId(accountUserId);
    if (!target) throw status(404, { error: "Member not found" });
    if (target.role === "admin") {
      throw status(409, { error: "That account is already the admin" });
    }

    await transferAdmin(requester.accountUserId, accountUserId);
    const rows = await listMembers();
    return { members: rows.map(memberJson) };
  }

  /// Member row for a signed-in account user, with the display snapshot
  /// refreshed. Returns `null` when the account is not a member.
  static async forUser(user: {
    id: string;
    email: string | null;
    name: string | null;
  }) {
    const member = await findMemberByUserId(user.id);
    if (!member) return null;

    try {
      return await Members.refreshProfile(member, user);
    } catch (error) {
      /// A stale display snapshot must never block authorization.
      console.error("failed to refresh the member profile", error);
      return member;
    }
  }

  /// Keeps the display snapshot fresh after sign-in. Never changes the role,
  /// so a member row is only touched when the profile differs.
  static async refreshProfile(
    member: MemberRow,
    user: { email: string | null; name: string | null },
  ): Promise<MemberRow> {
    /// `userinfo` may be temporarily unavailable, which yields nulls. Keep the
    /// previous snapshot instead of erasing it.
    const email = user.email ?? member.email;
    const name = user.name ?? member.name;
    if (email === member.email && name === member.name) return member;

    return updateMemberProfile(member.accountUserId, { email, name });
  }
}
