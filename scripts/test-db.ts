/**
 * Disposable local Postgres database for tests.
 *
 *   bun run test-db                              # create + migrate, print URL, keep
 *   bun run test-db -- bun test                  # create + migrate + run + drop
 *   bun run test-db --keep -- bun test ...       # keep after the command
 *   bun run test-db --keep-on-failure -- ...     # keep only when it fails
 *   bun run test-db:chat -- bun test              # chat DB
 *   bun run test-db --list
 *   bun run test-db --drop <name>
 *   bun run test-db --drop-stale [--older-than 6]
 *
 * Only localhost/127.0.0.1/::1 databases are accepted. The temp database is
 * `<source-db>-YYYYMMDD-HHmmss` (UTC), created from the URL in the chosen env
 * key; only the database name changes. The schema comes from Prisma
 * migrations, not from copying data.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { SQL } from "bun";

const DEFAULT_OLDER_THAN_HOURS = 6;
const MAX_IDENTIFIER_BYTES = 63;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const PRISMA_DIR_BY_KEY: Record<string, string> = {
  DATABASE_URL: "apps/core/core-api",
};

type DbKey = "DATABASE_URL";

type Options = {
  keep: boolean;
  keepOnFailure: boolean;
  drop: string | null;
  list: boolean;
  dropStale: boolean;
  olderThanHours: number;
  dbKey: DbKey;
  prismaDir: string | null;
  command: string[];
};

function usage(): never {
  console.error(`Usage:
  bun run test-db [options] [-- <command>]

Options:
  --keep                     keep the temp database after the command
  --keep-on-failure          keep it only when the command exits non-zero
  --prisma <dir>             directory containing prisma.config.ts
                             (default apps/core/core-api; chat: apps/chat/chat-api)
  --list                     list temp databases for the current source
  --drop <name>              drop one temp database
  --drop-stale               drop temp databases older than --older-than hours
  --older-than <hours>       stale threshold, default ${DEFAULT_OLDER_THAN_HOURS}
`);
  process.exit(2);
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    keep: false,
    keepOnFailure: false,
    drop: null,
    list: false,
    dropStale: false,
    olderThanHours: DEFAULT_OLDER_THAN_HOURS,
    dbKey: "DATABASE_URL",
    prismaDir: null,
    command: [],
  };

  outer: for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg) continue;

    if (arg === "--") {
      options.command = argv.slice(index + 1);
      break;
    }

    switch (arg) {
      case "--keep":
        options.keep = true;
        break;
      case "--keep-on-failure":
        options.keepOnFailure = true;
        break;
      case "--list":
        options.list = true;
        break;
      case "--drop-stale":
        options.dropStale = true;
        break;
      case "--drop": {
        const value = argv[index + 1];
        if (!value || value.startsWith("--")) usage();
        options.drop = value;
        index += 1;
        break;
      }
      case "--db-key": {
        const value = argv[index + 1];
        if (value !== "DATABASE_URL") usage();
        options.dbKey = value;
        index += 1;
        break;
      }
      case "--prisma": {
        const value = argv[index + 1];
        if (!value || value.startsWith("--")) usage();
        options.prismaDir = value;
        index += 1;
        break;
      }
      case "--older-than": {
        const value = Number.parseInt(argv[index + 1] ?? "", 10);
        if (!Number.isFinite(value) || value <= 0) usage();
        options.olderThanHours = value;
        index += 1;
        break;
      }
      default:
        // `bun run` consumes the `--` separator, so the first unknown
        // argument starts the command to run against the temp database.
        options.command = argv.slice(index);
        break outer;
    }
  }

  return options;
}

function localUrl(value: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} is not a valid URL`);
  }
  if (!LOCAL_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error(
      `${label} must point at localhost (got ${url.hostname}); refusing to touch a remote database`,
    );
  }
  return url;
}

function databaseName(url: URL): string {
  const name = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  if (!name) throw new Error("The database URL has no database name");
  return name;
}

function quoteIdentifier(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function utcStamp(now = new Date()): string {
  return now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
}

function tempNameFor(sourceName: string, now = new Date()): string {
  const name = `${sourceName}-${utcStamp(now)}`;
  if (Buffer.byteLength(name, "utf8") > MAX_IDENTIFIER_BYTES) {
    throw new Error(
      `Temp database name is longer than ${MAX_IDENTIFIER_BYTES} bytes: ${name}`,
    );
  }
  return name;
}

function tempNamePattern(sourceName: string): RegExp {
  const escaped = sourceName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}-(\\d{8})-(\\d{6})$`);
}

function tempUrl(url: URL, name: string): string {
  const next = new URL(url.toString());
  next.pathname = `/${encodeURIComponent(name)}`;
  return next.toString();
}

function sourceConfig(key: DbKey): {
  source: URL;
  admin: URL;
  sourceName: string;
} {
  const raw = process.env[key]?.trim();
  if (!raw) throw new Error(`${key} is not set`);
  const source = localUrl(raw, key);
  const sourceName = databaseName(source);

  const unpolledRaw = process.env[`${key}_UNPOOLED`]?.trim();
  const admin = unpolledRaw
    ? localUrl(unpolledRaw, `${key}_UNPOOLED`)
    : new URL(source.toString());
  // Always create/drop on the server that holds the source database.
  admin.pathname = source.pathname;

  return { source, admin, sourceName };
}

function tempEnv(
  key: DbKey,
  name: string,
  source: URL,
  admin: URL,
): Record<string, string> {
  const env: Record<string, string> = {
    [key]: tempUrl(source, name),
    [`${key}_UNPOOLED`]: tempUrl(admin, name),
  };
  return env;
}

async function withSql<T>(url: URL, run: (sql: SQL) => Promise<T>): Promise<T> {
  const sql = new SQL({ url: url.toString(), max: 1 });
  try {
    return await run(sql);
  } finally {
    await sql.close();
  }
}

async function createDatabase(admin: URL, name: string): Promise<void> {
  await withSql(admin, async (sql) => {
    await sql.unsafe(`CREATE DATABASE ${quoteIdentifier(name)}`);
  });
}

async function dropDatabase(admin: URL, name: string): Promise<void> {
  await withSql(admin, async (sql) => {
    await sql`
			SELECT pg_terminate_backend(pid)
			FROM pg_stat_activity
			WHERE datname = ${name} AND pid <> pg_backend_pid()
		`;
    await sql.unsafe(`DROP DATABASE IF EXISTS ${quoteIdentifier(name)}`);
  });
}

async function listDatabases(
  admin: URL,
  sourceName: string,
  pattern: RegExp,
): Promise<string[]> {
  const rows = await withSql(admin, async (sql) => {
    return sql<{ datname: string }[]>`
			SELECT datname FROM pg_database WHERE datname LIKE ${`${sourceName}-%`}
		`;
  });

  // The LIKE above is a cheap prefilter; the regex is authoritative.
  return rows
    .map((row) => row.datname)
    .filter((name) => pattern.test(name))
    .sort();
}

async function runMigrations(
  prismaDir: string,
  env: Record<string, string>,
): Promise<void> {
  if (!existsSync(join(prismaDir, "prisma.config.ts"))) {
    throw new Error(`${prismaDir} has no prisma.config.ts`);
  }

  const child = Bun.spawn(
    [process.execPath, "x", "prisma", "migrate", "deploy"],
    {
      cwd: prismaDir,
      env: { ...process.env, ...env },
      stdio: ["inherit", "inherit", "inherit"],
    },
  );

  const code = await child.exited;
  if (code !== 0) {
    throw new Error(`prisma migrate deploy failed in ${prismaDir} (${code})`);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const { source, admin, sourceName } = sourceConfig(options.dbKey);
  const pattern = tempNamePattern(sourceName);

  if (options.list) {
    const names = await listDatabases(admin, sourceName, pattern);
    if (names.length === 0) {
      console.log("No temp databases.");
      return;
    }
    for (const name of names) console.log(name);
    return;
  }

  if (options.drop) {
    if (!pattern.test(options.drop)) {
      throw new Error(
        `Refusing to drop ${options.drop}: it is not ${sourceName}-YYYYMMDD-HHmmss`,
      );
    }
    await dropDatabase(admin, options.drop);
    console.log(`Dropped ${options.drop}.`);
    return;
  }

  if (options.dropStale) {
    const cutoff = Date.now() - options.olderThanHours * 60 * 60 * 1000;
    const names = await listDatabases(admin, sourceName, pattern);
    let dropped = 0;
    for (const name of names) {
      const match = pattern.exec(name);
      if (!match) continue;
      const [, date, time] = match;
      const created = Date.parse(
        `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}Z`,
      );
      if (!Number.isFinite(created) || created >= cutoff) continue;
      await dropDatabase(admin, name);
      dropped += 1;
    }
    console.log(`Dropped ${dropped} stale database(s).`);
    return;
  }

  const name = tempNameFor(sourceName);
  const env = tempEnv(options.dbKey, name, source, admin);
  const prismaDir =
    options.prismaDir ??
    PRISMA_DIR_BY_KEY[options.dbKey] ??
    "packages/database";

  let created = false;
  let child: Bun.Subprocess | null = null;
  let interrupted = false;

  const onSignal = (signal: NodeJS.Signals) => {
    interrupted = true;
    child?.kill(signal);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  try {
    await createDatabase(admin, name);
    created = true;
    console.log(`Created ${name}.`);

    await runMigrations(prismaDir, env);
    console.log("Schema migrated.");

    if (options.command.length === 0) {
      console.log(
        `DATABASE_URL=${env.DATABASE_URL ?? env.ACCOUNT_DATABASE_URL}`,
      );
      console.log(
        `Drop with: bun run test-db --db-key ${options.dbKey} --drop ${name}`,
      );
      return;
    }

    child = Bun.spawn(options.command, {
      env: { ...process.env, ...env },
      stdio: ["inherit", "inherit", "inherit"],
    });
    process.exitCode = await child.exited;
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);

    const failed = (process.exitCode ?? 0) !== 0;
    const keep =
      options.command.length === 0 ||
      options.keep ||
      interrupted ||
      (options.keepOnFailure && failed);

    if (created) {
      if (keep) {
        console.log(`Kept ${name}.`);
        console.log(
          `Drop with: bun run test-db --db-key ${options.dbKey} --drop ${name}`,
        );
      } else {
        await dropDatabase(admin, name).catch((error) => {
          console.error(
            `failed to drop ${name}: ${error instanceof Error ? error.message : String(error)}`,
          );
        });
        console.log(`Dropped ${name}.`);
      }
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
