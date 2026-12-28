/**
 * Knowledge upload DAL. Owns `kb_records_uploads`: one row per knowledge base for its
 * latest staged JSON/JSONL file, whose bytes live in object storage.
 *
 * Internal to the uploads sub-module: only `service.ts` imports it.
 */

import { getPrisma } from "../../../shared/db.ts";

/** Raw `kb_records_uploads` row. */
export type KnowledgeUploadRecord = {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  objectKey: string;
  createdAt: Date;
};

export type ReplaceKnowledgeUploadResult = {
  upload: KnowledgeUploadRecord;
  replacedObjectKeys: string[];
};

function toRecord(row: {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  objectKey: string;
  createdAt: Date;
}): KnowledgeUploadRecord {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledgeBaseId,
    filename: row.filename,
    format: row.format,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    objectKey: row.objectKey,
    createdAt: row.createdAt,
  };
}

/** Find the latest upload row for a knowledge base, or null. */
export async function findKnowledgeUpload(
  knowledgeBaseId: string,
): Promise<KnowledgeUploadRecord | null> {
  const row = await getPrisma().knowledgeRecordUpload.findFirst({
    where: { knowledgeBaseId },
    orderBy: { createdAt: "desc" },
  });
  return row ? toRecord(row) : null;
}

/** Find an upload row by its id, or null. */
export async function findKnowledgeUploadById(
  id: string,
): Promise<KnowledgeUploadRecord | null> {
  const row = await getPrisma().knowledgeRecordUpload.findUnique({
    where: { id },
  });
  return row ? toRecord(row) : null;
}

/**
 * Replace the knowledge base's upload metadata row with a new one. Locks the
 * knowledge-base row so concurrent replacements cannot leave two uploads.
 */
export async function replaceKnowledgeUpload(input: {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  objectKey: string;
}): Promise<ReplaceKnowledgeUploadResult> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM kb_knowledge_bases WHERE id = ${input.knowledgeBaseId} FOR UPDATE
    `;
    const previous = await tx.knowledgeRecordUpload.findMany({
      where: { knowledgeBaseId: input.knowledgeBaseId },
      select: { objectKey: true },
    });
    await tx.knowledgeRecordUpload.deleteMany({
      where: { knowledgeBaseId: input.knowledgeBaseId },
    });
    const row = await tx.knowledgeRecordUpload.create({ data: input });
    return {
      upload: toRecord(row),
      replacedObjectKeys: previous.map((item) => item.objectKey),
    };
  });
}
