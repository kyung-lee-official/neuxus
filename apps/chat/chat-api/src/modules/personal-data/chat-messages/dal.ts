/**
 * Chat-message DAL. Owns the `app_messages` table: persistence, recent
 * listing by session, and per-user paging.
 *
 * Internal: only `service.ts` imports this file. Other modules use `service.ts`.
 */

import { Prisma } from "../../../generated/prisma/client.ts";
import { getPrisma } from "../../../shared/db.ts";
import {
  type ImageAttachment,
  storedImageAttachments,
} from "../../../shared/image-attachments.ts";

export type AppMessage = {
  id: number;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  attachments: ImageAttachment[];
  created_at: Date;
};

function mapMessage(row: {
  id: bigint;
  sessionId: string;
  role: string;
  content: string;
  attachments?: unknown;
  createdAt: Date;
}): AppMessage {
  return {
    id: Number(row.id),
    session_id: row.sessionId,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    attachments: storedImageAttachments(row.attachments),
    created_at: row.createdAt,
  };
}

/** Append a message to a session. */
export async function insertMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  attachments: ImageAttachment[] = [],
): Promise<void> {
  await getPrisma().message.create({
    data: {
      sessionId,
      role,
      content,
      ...(attachments.length > 0
        ? { attachments: attachments as Prisma.InputJsonValue }
        : {}),
    },
  });
}

/** Most recent messages in a session, oldest first. */
export async function listRecentMessages(
  sessionId: string,
  limit = 12,
): Promise<AppMessage[]> {
  const rows = await getPrisma().message.findMany({
    where: { sessionId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return rows.map(mapMessage).reverse();
}

/** Count messages across the given sessions. */
export async function countMessagesBySessionIds(
  sessionIds: string[],
): Promise<number> {
  if (sessionIds.length === 0) return 0;
  return getPrisma().message.count({
    where: { sessionId: { in: sessionIds } },
  });
}

/**
 * Page of messages for the given sessions (newest first). Pagination is the
 * caller's concern — `skip`/`take` in. Order: `createdAt DESC, id DESC`.
 */
export async function findMessagesBySessionIds(
  sessionIds: string[],
  skip: number,
  take: number,
): Promise<AppMessage[]> {
  if (sessionIds.length === 0) return [];
  const rows = await getPrisma().message.findMany({
    where: { sessionId: { in: sessionIds } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip,
    take,
  });
  return rows.map(mapMessage);
}
