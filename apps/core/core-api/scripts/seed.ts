/**
 * Seed the single core admin.
 *
 *   bun scripts/seed.ts --user-id user_abc
 *   NEUXUS_ADMIN_USER_ID=user_abc bun scripts/seed.ts
 *
 * The command is a no-op when an admin already exists: the admin role is
 * transferred from the core UI afterwards, never by re-running this script.
 * The id is validated against account-api before the row is created, and the
 * account's email/name are stored as the display snapshot.
 */

import {
  accountInternalSecret,
  accountInternalUrl,
} from "../src/shared/config.ts";
import { closeDb, getPrisma } from "../src/shared/db.ts";

type AccountUser = {
  id: string;
  email: string;
  name: string;
  image: string | null;
};

function valueFromArgv(argv: string[], name: string): string | undefined {
  const prefix = `${name}=`;
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value) continue;
    if (value === name) return argv[index + 1];
    if (value.startsWith(prefix)) return value.slice(prefix.length);
  }
  return undefined;
}

async function findAccountUser(
  userId: string,
  baseUrl: string,
  secret: string,
): Promise<AccountUser | null> {
  const response = await fetch(
    `${baseUrl}/api/internal/users/${encodeURIComponent(userId)}`,
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${secret}`,
      },
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `account-api returned ${response.status} for ${userId}: ${text.slice(0, 200)}`,
    );
  }

  const { user } = (await response.json()) as { user: AccountUser };
  return user;
}

async function main(): Promise<void> {
  const userId = (
    valueFromArgv(process.argv.slice(2), "--user-id") ??
    process.env.NEUXUS_ADMIN_USER_ID ??
    ""
  ).trim();

  if (!userId) {
    throw new Error(
      "No admin user id supplied. Pass --user-id or set NEUXUS_ADMIN_USER_ID.",
    );
  }

  const prisma = getPrisma();
  const existing = await prisma.appMember.findFirst({
    where: { role: "admin" },
    select: { accountUserId: true },
  });

  if (existing) {
    console.log(
      `Already seeded: admin is ${existing.accountUserId}. Nothing to do.`,
    );
    return;
  }

  const baseUrl = accountInternalUrl();
  const secret = accountInternalSecret();

  if (!baseUrl || !secret) {
    throw new Error(
      "ACCOUNT_INTERNAL_URL and ACCOUNT_INTERNAL_SECRET are required.",
    );
  }

  const user = await findAccountUser(userId, baseUrl, secret);
  if (!user) {
    throw new Error(
      `Unknown account-api user id (no writes performed): ${userId}`,
    );
  }

  await prisma.appMember.create({
    data: {
      accountUserId: user.id,
      email: user.email,
      name: user.name,
      role: "admin",
    },
  });

  console.log(`Seeded admin ${user.id} (${user.email}).`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await closeDb();
}
