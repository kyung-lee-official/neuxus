import { findLogs } from "./dal.ts";

const LEVELS = new Set(["trace", "debug", "info", "warn", "error", "fatal"]);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export type AdminLogItem = {
  id: string;
  level: string;
  msg: string;
  name: string | null;
  userId: string | null;
  meta: unknown;
  createdAt: string;
};

export abstract class Logs {
  static async list(query: {
    level?: string;
    name?: string;
    q?: string;
    from?: string;
    to?: string;
    cursor?: string;
    limit?: string | number;
  }): Promise<{ items: AdminLogItem[]; nextCursor: string | null }> {
    const level = query.level?.trim() || undefined;
    if (level && !LEVELS.has(level)) throw new Error("Invalid log level");
    const name = query.name?.trim().slice(0, 100) || undefined;
    const q = query.q?.trim().slice(0, 200) || undefined;
    const parseDate = (value: string | undefined): Date | undefined => {
      if (!value?.trim()) return undefined;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        throw new Error("Invalid log date range");
      }
      return date;
    };
    const from = parseDate(query.from);
    const to = parseDate(query.to);
    if (from && to && from.getTime() > to.getTime()) {
      throw new Error("Invalid log date range");
    }
    let cursor: bigint | undefined;
    if (query.cursor) {
      if (!/^[1-9]\d*$/.test(query.cursor)) {
        throw new Error("Invalid log cursor");
      }
      cursor = BigInt(query.cursor);
    }
    const parsedLimit = Number.parseInt(
      String(query.limit ?? DEFAULT_LIMIT),
      10,
    );
    const limit = Number.isInteger(parsedLimit)
      ? Math.min(MAX_LIMIT, Math.max(1, parsedLimit))
      : DEFAULT_LIMIT;
    const rows = await findLogs({
      level,
      name,
      q,
      from,
      to,
      cursor,
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({
        id: row.id.toString(),
        level: row.level,
        msg: row.msg,
        name: row.name,
        userId: row.userId,
        meta: row.meta,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id.toString() : null,
    };
  }
}
