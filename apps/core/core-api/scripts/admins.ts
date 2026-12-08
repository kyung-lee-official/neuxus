/**
 * Replace the core admin allowlist.
 *
 *   bun scripts/admins.ts --user-ids user_a,user_b
 *   NEUXUS_ADMIN_USER_IDS=user_a,user_b bun scripts/admins.ts
 *
 * Every id is validated against account-api before anything is written. An
 * unknown id aborts the command without touching `app_admins`.
 */

import {
  accountInternalSecret,
  accountInternalUrl,
} from "../src/shared/config.ts";
import { closeDb, getPrisma } from "../src/shared/db.ts";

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

function parseUserIds(raw: string | undefined): string[] {
  const ids = (raw ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  return [...new Set(ids)];
}

async function assertUserExists(
  userId: string,
  baseUrl: string,
  secret: string,
): Promise<boolean> {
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

  if (response.status === 404) return false;
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `account-api returned ${response.status} for ${userId}: ${text.slice(0, 200)}`,
    );
  }

  return true;
}

async function main(): Promise<void> {
  const raw =
    valueFromArgv(process.argv.slice(2), "--user-ids") ??
    process.env.NEUXUS_ADMIN_USER_IDS;
  const userIds = parseUserIds(raw);

  if (userIds.length === 0) {
    throw new Error(
      "No admin user ids supplied. Pass --user-ids or set NEUXUS_ADMIN_USER_IDS.",
    );
  }

  const baseUrl = accountInternalUrl();
  const secret = accountInternalSecret();

  if (!baseUrl || !secret) {
    throw new Error(
      "ACCOUNT_INTERNAL_URL and ACCOUNT_INTERNAL_SECRET are required.",
    );
  }

  const unknown: string[] = [];
  for (const userId of userIds) {
    if (!(await assertUserExists(userId, baseUrl, secret))) {
      unknown.push(userId);
    }
  }

  if (unknown.length > 0) {
    throw new Error(
      `Unknown account-api user ids (no writes performed): ${unknown.join(", ")}`,
    );
  }

  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    await tx.appAdmin.deleteMany();
    await tx.appAdmin.createMany({
      data: userIds.map((accountUserId) => ({ accountUserId })),
    });
  });

  console.log(
    `Replaced app_admins with ${userIds.length} user(s): ${userIds.join(", ")}`,
  );
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await closeDb();
}
