/**
 * Knowledge-children DAL. Owns the `kb_corpus_children` table, including its
 * embedding reads and writes.
 *
 * Internal to the knowledge module: `pages.dal.ts` (atomic page write),
 * `pages/service.ts` (inspect + chunkify), import it.
 */

import { type SQL, sql } from "bun";
import { getPrisma } from "../../../../shared/db.ts";

export type ChildRow = {
  id: string;
  parent_id: string;
  child_index: number;
  text: string | null;
  embedding_model: string | null;
  embedded_at: Date | null;
  embedded: boolean;
};

export type ChildInsert = {
  id: string;
  parentId: string;
  pageId: string;
  childIndex: number;
  text: string;
  /** Restored pgvector literal, or null when the child needs embedding. */
  embeddingLiteral: string | null;
  embeddingModel: string | null;
  embeddedAt: Date | null;
};

/** A vector that can be reused for a child with the same text hash. */
export type RestorableChildVector = {
  embeddingLiteral: string;
  embeddingModel: string;
  embeddedAt: Date | null;
};

/** Old child text and vector fields for one page (re-chunk reuse input). */
export type ChildVectorRow = {
  id: string;
  text: string | null;
  embedding_literal: string | null;
  embedding_model: string | null;
  embedded_at: Date | null;
};

/** Child rows for one page, ordered by `parent_id`, `child_index`. */
export async function findChildrenByPage(
  knowledgeBaseId: string,
  pageId: string,
): Promise<ChildRow[]> {
  return sql<ChildRow[]>`
    SELECT
      id,
      parent_id,
      child_index,
      text,
      embedding_model,
      embedded_at,
      (embedding IS NOT NULL) AS embedded
    FROM kb_corpus_children
    WHERE knowledge_base_id = ${knowledgeBaseId} AND page_id = ${pageId}
    ORDER BY parent_id, child_index
  `;
}

/**
 * Child text and embedding fields for one page, read before the tree is
 * replaced so unchanged text can keep its vector.
 */
export async function findChildVectorsByPage(
  knowledgeBaseId: string,
  pageId: string,
): Promise<ChildVectorRow[]> {
  return sql<ChildVectorRow[]>`
    SELECT
      id,
      text,
      embedding::text AS embedding_literal,
      embedding_model,
      embedded_at
    FROM kb_corpus_children
    WHERE knowledge_base_id = ${knowledgeBaseId} AND page_id = ${pageId}
    ORDER BY id
  `;
}

/** Replace all child rows for a page inside the caller's transaction. */
export async function replaceChildren(
  tx: SQL,
  knowledgeBaseId: string,
  pageId: string,
  rows: ChildInsert[],
): Promise<void> {
  await tx`
    DELETE FROM kb_corpus_children
    WHERE knowledge_base_id = ${knowledgeBaseId} AND page_id = ${pageId}
  `;
  for (const row of rows) {
    await tx`
      INSERT INTO kb_corpus_children (
        knowledge_base_id, id, parent_id, page_id, child_index, text,
        embedding, embedding_model, embedded_at
      )
      VALUES (
        ${knowledgeBaseId},
        ${row.id},
        ${row.parentId},
        ${row.pageId},
        ${row.childIndex},
        ${row.text},
        ${row.embeddingLiteral}::vector,
        ${row.embeddingModel},
        ${row.embeddedAt}
      )
    `;
  }
}

export type ChildToEmbed = {
  knowledgeBaseId: string;
  id: string;
  text: string;
};

/**
 * Children whose `embedding_model` is missing or differs from `currentModel`,
 * optionally scoped to one knowledge base and/or page.
 */
export async function findChildrenNeedingEmbedding(
  currentModel: string,
  scope: { knowledgeBaseId?: string; pageId?: string } = {},
): Promise<ChildToEmbed[]> {
  const rows = await getPrisma().knowledgeCorpusChild.findMany({
    where: {
      ...(scope.knowledgeBaseId
        ? { knowledgeBaseId: scope.knowledgeBaseId }
        : {}),
      ...(scope.pageId ? { pageId: scope.pageId } : {}),
      // `embedding IS NULL` == `embeddingModel IS NULL` (always set together);
      // otherwise pick up stale rows whose model differs.
      OR: [{ embeddingModel: null }, { embeddingModel: { not: currentModel } }],
    },
    select: { knowledgeBaseId: true, id: true, text: true },
  });
  return rows.map((row) => ({
    knowledgeBaseId: row.knowledgeBaseId,
    id: row.id,
    text: row.text ?? "",
  }));
}

/** Write one child's pgvector + model stamp. */
export async function writeChildEmbedding(
  knowledgeBaseId: string,
  childId: string,
  embeddingLiteral: string,
  model: string,
): Promise<void> {
  await sql`
    UPDATE kb_corpus_children
    SET
      embedding = ${embeddingLiteral}::vector,
      embedding_model = ${model},
      embedded_at = NOW()
    WHERE knowledge_base_id = ${knowledgeBaseId} AND id = ${childId}
  `;
}
