/**
 * Knowledge-pages DAL. Owns the `kb_corpus_pages` table (and its chunk-tree
 * transaction, delegating the parent/child statements to the sibling dals).
 *
 * Internal to the knowledge module: `pages/service.ts` imports it.
 */

import { type SQL, sql } from "bun";
import type { ChunkifyResult } from "../../chunkifier/index.ts";
import { sha256Hex } from "../../hash.ts";
import {
  type ChildInsert,
  type RestorableChildVector,
  replaceChildren,
} from "./children.dal.ts";
import { type ParentInsert, replaceParents } from "./parents.dal.ts";

export type PageSummaryRow = {
  knowledge_base_id: string;
  id: string;
  title: string | null;
  tags: string[];
  content_hash: string | null;
  updated_at: Date | null;
  parent_count: number;
  child_count: number;
};

export type PageDetailRow = {
  knowledge_base_id: string;
  id: string;
  title: string | null;
  tags: string[];
  body: string | null;
  content_hash: string | null;
  meta_hash: string | null;
  updated_at: Date | null;
};

/**
 * All `kb_corpus_pages` of one knowledge base with parent/child counts. No `body`.
 * The counts read `kb_corpus_parents`/`kb_corpus_children` as aggregates for the listing.
 */
export async function listPageSummaries(
  knowledgeBaseId: string,
): Promise<PageSummaryRow[]> {
  return sql<PageSummaryRow[]>`
    SELECT
      p.knowledge_base_id,
      p.id,
      p.title,
      p.tags,
      p.content_hash,
      p.updated_at,
      (
        SELECT COUNT(*)::int FROM kb_corpus_parents
        WHERE knowledge_base_id = p.knowledge_base_id AND page_id = p.id
      ) AS parent_count,
      (
        SELECT COUNT(*)::int FROM kb_corpus_children
        WHERE knowledge_base_id = p.knowledge_base_id AND page_id = p.id
      ) AS child_count
    FROM kb_corpus_pages p
    WHERE p.knowledge_base_id = ${knowledgeBaseId}
    ORDER BY p.id
  `;
}

/** Page id + content hash for every page in one knowledge base (build input). */
export async function listPageBuildInputs(
  knowledgeBaseId: string,
): Promise<{ id: string; content_hash: string }[]> {
  return sql<{ id: string; content_hash: string }[]>`
    SELECT id, content_hash FROM kb_corpus_pages
    WHERE knowledge_base_id = ${knowledgeBaseId}
    ORDER BY id
  `;
}

/** Distinct `(page_id, source_build_hash)` values stored on current trees. */
export async function listParentBuildHashes(
  knowledgeBaseId: string,
): Promise<{ page_id: string; source_build_hash: string }[]> {
  return sql<{ page_id: string; source_build_hash: string }[]>`
    SELECT DISTINCT page_id, source_build_hash FROM kb_corpus_parents
    WHERE knowledge_base_id = ${knowledgeBaseId}
  `;
}

/** Page id + body + content_hash for the supplied ids (rechunk input). */
export async function listPageBodiesByIds(
  knowledgeBaseId: string,
  ids: string[],
): Promise<{ id: string; body: string; content_hash: string }[]> {
  if (ids.length === 0) return [];
  return sql<{ id: string; body: string; content_hash: string }[]>`
    SELECT id, body, content_hash FROM kb_corpus_pages
    WHERE knowledge_base_id = ${knowledgeBaseId}
      AND id = ANY(${sql.array(ids, "text")})
    ORDER BY id
  `;
}

/** One `kb_corpus_pages` row including `body`, or null when missing. */
export async function findPageDetailRow(
  knowledgeBaseId: string,
  pageId: string,
): Promise<PageDetailRow | null> {
  const rows = await sql<PageDetailRow[]>`
    SELECT
      knowledge_base_id, id, title, tags, body, content_hash,
      meta_hash, updated_at
    FROM kb_corpus_pages
    WHERE knowledge_base_id = ${knowledgeBaseId} AND id = ${pageId}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export type PageHashRow = {
  locale: string;
  content_hash: string;
  meta_hash: string | null;
};

/** Stored `(content_hash, meta_hash)` for a page, or null when it is missing. */
export async function findPageHashes(
  knowledgeBaseId: string,
  pageId: string,
): Promise<PageHashRow | null> {
  const rows = await sql<PageHashRow[]>`
    SELECT locale, content_hash, meta_hash FROM kb_corpus_pages
    WHERE knowledge_base_id = ${knowledgeBaseId} AND id = ${pageId}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export type UpsertPageInput = {
  locale: string;
  knowledgeBaseId: string;
  id: string;
  title: string;
  tags: string[];
  body: string;
  contentHash: string;
  metaHash: string | null;
};

/** Upsert one `kb_corpus_pages` row (no chunk-tree write). */
export async function upsertPage(input: UpsertPageInput): Promise<void> {
  await upsertPageRow(sql, input);
}

/**
 * Parent/child insert rows for one page's chunk tree. `vectorByHash` attaches
 * a previously stored vector to children whose text hash still matches.
 */
export function chunkTreeRows(
  pageId: string,
  sourceBuildHash: string,
  chunks: ChunkifyResult,
  vectorByHash?: Map<string, RestorableChildVector>,
): { parents: ParentInsert[]; children: ChildInsert[] } {
  const parents: ParentInsert[] = chunks.parents.map((parent) => ({
    id: `${pageId}:p:${parent.index}`,
    pageId,
    parentIndex: parent.index,
    text: parent.text,
    meta: parent.meta,
    sourceBuildHash,
  }));

  const children: ChildInsert[] = chunks.children.map((child) => {
    const parentId = `${pageId}:p:${child.parentIndex}`;
    const vector = vectorByHash?.get(sha256Hex(child.text));
    return {
      id: `${parentId}:c:${child.index}`,
      parentId,
      pageId,
      childIndex: child.index,
      text: child.text,
      embeddingLiteral: vector?.embeddingLiteral ?? null,
      embeddingModel: vector?.embeddingModel ?? null,
      embeddedAt: vector?.embeddedAt ?? null,
    };
  });

  return { parents, children };
}

/** Upsert the `kb_corpus_pages` row inside the caller's transaction. */
async function upsertPageRow(tx: SQL, input: UpsertPageInput): Promise<void> {
  await tx`
    INSERT INTO kb_corpus_pages (
      knowledge_base_id, id, locale, title, tags, body, content_hash,
      meta_hash, updated_at
    )
    VALUES (
      ${input.knowledgeBaseId},
      ${input.id},
      ${input.locale},
      ${input.title},
      ${tx.array(input.tags, "text")},
      ${input.body},
      ${input.contentHash},
      ${input.metaHash},
      NOW()
    )
    ON CONFLICT (knowledge_base_id, id) DO UPDATE SET
      locale = EXCLUDED.locale,
      title = EXCLUDED.title,
      tags = EXCLUDED.tags,
      body = EXCLUDED.body,
      content_hash = EXCLUDED.content_hash,
      meta_hash = EXCLUDED.meta_hash,
      updated_at = NOW()
  `;
}

/** Replace one page's parent/child tree in a transaction (no `kb_corpus_pages` write). */
export async function replacePageChunks(
  knowledgeBaseId: string,
  pageId: string,
  parents: ParentInsert[],
  children: ChildInsert[],
): Promise<void> {
  await sql.begin(async (tx) => {
    await replaceParents(tx, knowledgeBaseId, pageId, parents);
    await replaceChildren(tx, knowledgeBaseId, pageId, children);
  });
}

/**
 * Drop one knowledge base's pages whose `id` is not in the current walker list.
 */
export async function deletePagesMissingIds(
  knowledgeBaseId: string,
  keepIds: string[],
): Promise<void> {
  if (keepIds.length === 0) {
    await sql`
      DELETE FROM kb_corpus_pages
      WHERE knowledge_base_id = ${knowledgeBaseId}
    `;
    return;
  }
  await sql`
    DELETE FROM kb_corpus_pages
    WHERE knowledge_base_id = ${knowledgeBaseId}
      AND NOT (id = ANY(${sql.array(keepIds, "text")}))
  `;
}
