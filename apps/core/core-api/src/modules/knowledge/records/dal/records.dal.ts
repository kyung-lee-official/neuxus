/**
 * Records DAL. Owns `kb_records` and `kb_records_chunks`, including the
 * pgvector reads/writes and the snapshot replace transaction.
 *
 * Internal to the records sub-module: only `service.ts` imports it.
 */

import { type SQL, sql } from "bun";
import { getPrisma } from "../../../../shared/db.ts";

export type RecordChunkVectorRow = {
  text: string | null;
  embedding_literal: string | null;
  embedding_model: string | null;
  embedded_at: Date | null;
};

export type RecordInsert = {
  id: string;
  locale: string;
  title: string;
  tags: string[];
  content: string;
  contentHash: string;
};

export type RecordChunkInsert = {
  id: string;
  recordId: string;
  chunkIndex: number;
  text: string;
  embeddingLiteral: string;
  embeddingModel: string;
  embeddedAt: Date;
};

/** Existing chunk text + vectors for reuse during a snapshot rebuild. */
export async function findRecordChunkVectors(
  knowledgeBaseId: string,
): Promise<RecordChunkVectorRow[]> {
  return sql<RecordChunkVectorRow[]>`
    SELECT
      c.text,
      c.embedding::text AS embedding_literal,
      c.embedding_model,
      c.embedded_at
    FROM kb_records_chunks c
    WHERE c.knowledge_base_id = ${knowledgeBaseId}
    ORDER BY c.id
  `;
}

async function replaceRecordsSnapshotInTx(
  tx: SQL,
  knowledgeBaseId: string,
  records: RecordInsert[],
  chunks: RecordChunkInsert[],
): Promise<void> {
  await tx`
    SELECT id FROM kb_knowledge_bases WHERE id = ${knowledgeBaseId} FOR UPDATE
  `;
  await tx`
    DELETE FROM kb_records
    WHERE knowledge_base_id = ${knowledgeBaseId}
  `;
  for (const record of records) {
    await tx`
      INSERT INTO kb_records (
        knowledge_base_id, id, locale, title, tags, content, content_hash,
        updated_at
      )
      VALUES (
        ${knowledgeBaseId},
        ${record.id},
        ${record.locale},
        ${record.title},
        ${tx.array(record.tags, "text")},
        ${record.content},
        ${record.contentHash},
        NOW()
      )
    `;
  }
  for (const chunk of chunks) {
    await tx`
      INSERT INTO kb_records_chunks (
        knowledge_base_id, id, record_id, chunk_index, text,
        embedding, embedding_model, embedded_at
      )
      VALUES (
        ${knowledgeBaseId},
        ${chunk.id},
        ${chunk.recordId},
        ${chunk.chunkIndex},
        ${chunk.text},
        ${chunk.embeddingLiteral}::vector,
        ${chunk.embeddingModel},
        ${chunk.embeddedAt}
      )
    `;
  }
}

/** Atomically replace the knowledge base's records and chunks snapshot. */
export async function replaceRecordsSnapshot(
  knowledgeBaseId: string,
  records: RecordInsert[],
  chunks: RecordChunkInsert[],
): Promise<void> {
  await sql.begin(async (tx) => {
    await replaceRecordsSnapshotInTx(tx, knowledgeBaseId, records, chunks);
  });
}

/** Counts for the current records snapshot (used by tests/inspection). */
export async function countRecordsSnapshot(
  knowledgeBaseId: string,
): Promise<{ records: number; chunks: number }> {
  const rows = await getPrisma().knowledgeRecord.findMany({
    where: { knowledgeBaseId },
    select: { id: true, _count: { select: { chunks: true } } },
  });
  return {
    records: rows.length,
    chunks: rows.reduce((total, row) => total + row._count.chunks, 0),
  };
}
