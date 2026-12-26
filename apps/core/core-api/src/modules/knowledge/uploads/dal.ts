/**
 * Knowledge upload DAL. Owns `kb_uploads`: one row per staged JSON/JSONL file
 * whose bytes live in object storage.
 *
 * Internal to the uploads sub-module: only `service.ts` imports it.
 */

import { getPrisma } from "../../../shared/db.ts";

/** Raw `kb_uploads` row. */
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

/** Insert an upload metadata row. */
export async function createKnowledgeUpload(input: {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  objectKey: string;
}): Promise<KnowledgeUploadRecord> {
  const row = await getPrisma().knowledgeUpload.create({ data: input });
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
