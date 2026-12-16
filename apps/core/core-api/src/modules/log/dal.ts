/**
 * App-log DAL. Owns the `app_log` table: the sink's inserts and the admin
 * purge.
 *
 * Internal to the log module: `sinks/postgres-transport.ts` imports it.
 * `deleteAllLogs` is re-exported from the module barrel for the admin purge
 * route.
 */

import { hostname } from "node:os";
import { Prisma } from "../../generated/prisma/client.ts";
import { getPrisma } from "../../shared/db.ts";

export type LogRecord = {
  level: string;
  msg: string;
  name: string | null;
  /** Optional owner. Set by the retrieve and synthesis domains only. */
  userId: string | null;
  meta: Record<string, unknown>;
  /** Stamped at enqueue time (sync path). */
  time: string;
};

/** Insert one `app_log` row; returns false on a failed write (best-effort). */
export async function insertLog(record: LogRecord): Promise<boolean> {
  const meta = {
    ...record.meta,
    time: record.time,
    pid: process.pid,
    hostname: hostname(),
  };
  try {
    await getPrisma().appLog.create({
      data: {
        level: record.level,
        msg: record.msg,
        name: record.name,
        userId: record.userId,
        meta,
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Delete every `app_log` row; returns the count removed. */
export async function deleteAllLogs(): Promise<number> {
  const { count } = await getPrisma().appLog.deleteMany({});
  return count;
}

/** Raw `app_log` row for inspection. */
export type LogRow = {
  id: bigint;
  level: string;
  name: string | null;
  msg: string;
  meta: unknown;
  createdAt: Date;
};

/** One `app_log` row by id, or null. */
export async function findLogById(id: bigint): Promise<LogRow | null> {
  return getPrisma().appLog.findUnique({ where: { id } });
}

export type AppLogListRow = LogRow & { userId: string | null };

function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

/** Newest-first admin log page; `q` also searches JSON metadata. */
export async function findLogs(options: {
  level?: string;
  name?: string;
  q?: string;
  from?: Date;
  to?: Date;
  cursor?: bigint;
  take: number;
}): Promise<AppLogListRow[]> {
  const conditions: Prisma.Sql[] = [];
  if (options.level) conditions.push(Prisma.sql`level = ${options.level}`);
  if (options.name) conditions.push(Prisma.sql`name = ${options.name}`);
  if (options.from) conditions.push(Prisma.sql`created_at >= ${options.from}`);
  if (options.to) conditions.push(Prisma.sql`created_at <= ${options.to}`);
  if (options.q) {
    const pattern = likePattern(options.q);
    conditions.push(
      Prisma.sql`(msg ILIKE ${pattern} ESCAPE '\\' OR COALESCE(name, '') ILIKE ${pattern} ESCAPE '\\' OR meta::text ILIKE ${pattern} ESCAPE '\\')`,
    );
  }
  if (options.cursor) conditions.push(Prisma.sql`id < ${options.cursor}`);
  const where =
    conditions.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
      : Prisma.empty;
  return getPrisma().$queryRaw<AppLogListRow[]>`
    SELECT id, level, name, msg, meta, user_id AS "userId", created_at AS "createdAt"
    FROM app_log
    ${where}
    ORDER BY id DESC
    LIMIT ${options.take}
  `;
}
