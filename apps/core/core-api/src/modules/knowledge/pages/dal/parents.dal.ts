/**
 * Knowledge-parents DAL. Owns the `kb_corpus_parents` table.
 *
 * Internal to the knowledge module: `pages.dal.ts` (atomic page write) and
 * the `pages/service.ts` inspect path (`Page.findById`) import it.
 */

import { type SQL, sql } from "bun";
import type { ParentMeta } from "../../meta.ts";

export type ParentRow = {
  id: string;
  parent_index: number;
  text: string | null;
  meta: unknown;
};

export type ParentInsert = {
  id: string;
  pageId: string;
  parentIndex: number;
  text: string;
  /** Heading metadata; null when the chunk has no heading. */
  meta: ParentMeta | null;
  /** Hash of every input that produced this tree (`kb_corpus_parents.source_build_hash`). */
  sourceBuildHash: string;
};

/** Parent rows for one page, ordered by `parent_index`. */
export async function findParentsByPage(
  knowledgeBaseId: string,
  pageId: string,
): Promise<ParentRow[]> {
  return sql<ParentRow[]>`
    SELECT id, parent_index, text, meta
    FROM kb_corpus_parents
    WHERE knowledge_base_id = ${knowledgeBaseId} AND page_id = ${pageId}
    ORDER BY parent_index
  `;
}

/** Replace all parent rows for a page inside the caller's transaction. */
export async function replaceParents(
  tx: SQL,
  knowledgeBaseId: string,
  pageId: string,
  rows: ParentInsert[],
): Promise<void> {
  await tx`
    DELETE FROM kb_corpus_parents
    WHERE knowledge_base_id = ${knowledgeBaseId} AND page_id = ${pageId}
  `;
  for (const row of rows) {
    await tx`
      INSERT INTO kb_corpus_parents (
        knowledge_base_id, id, page_id, parent_index, text, meta,
        source_build_hash
      )
      VALUES (
        ${knowledgeBaseId},
        ${row.id},
        ${row.pageId},
        ${row.parentIndex},
        ${row.text},
        ${row.meta === null ? null : JSON.stringify(row.meta)}::jsonb,
        ${row.sourceBuildHash}
      )
    `;
  }
}
