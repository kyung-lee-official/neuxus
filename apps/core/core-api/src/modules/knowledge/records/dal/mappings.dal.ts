/**
 * Saved records-mapping DAL. Owns `kb_records_mappings`: one row per records
 * knowledge base.
 *
 * Internal to the records sub-module: only `service.ts` imports it.
 */

import { Prisma } from "../../../../generated/prisma/client.ts";
import { getPrisma } from "../../../../shared/db.ts";
import { parseRecordsMapping, type RecordsMapping } from "../mapping.ts";

export type KnowledgeRecordMappingRecord = {
  knowledgeBaseId: string;
  mapping: RecordsMapping;
  createdAt: Date;
  updatedAt: Date;
};

type MappingRow = {
  knowledgeBaseId: string;
  mapping: unknown;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: MappingRow): KnowledgeRecordMappingRecord {
  return {
    knowledgeBaseId: row.knowledgeBaseId,
    mapping: parseRecordsMapping(row.mapping),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Find the saved mapping for a knowledge base, or null. */
export async function findRecordMapping(
  knowledgeBaseId: string,
): Promise<KnowledgeRecordMappingRecord | null> {
  const row = await getPrisma().knowledgeRecordMapping.findUnique({
    where: { knowledgeBaseId },
  });
  return row ? toRecord(row) : null;
}

/** Insert or replace the saved mapping for a knowledge base. */
export async function upsertRecordMapping(
  knowledgeBaseId: string,
  mapping: RecordsMapping,
): Promise<KnowledgeRecordMappingRecord> {
  const value = mapping as unknown as Prisma.InputJsonValue;
  const row = await getPrisma().knowledgeRecordMapping.upsert({
    where: { knowledgeBaseId },
    create: { knowledgeBaseId, mapping: value },
    update: { mapping: value },
  });
  return toRecord(row);
}
