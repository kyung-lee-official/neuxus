/**
 * Knowledge import jobs DAL. Owns `kb_records_import_jobs`: queueing, claiming,
 * progress/lease updates, and latest-job reads.
 *
 * Internal to the records sub-module: only `service.ts` imports it.
 */

import { Prisma } from "../../../../generated/prisma/client.ts";
import { getPrisma } from "../../../../shared/db.ts";
import { parseRecordsMapping, type RecordsMapping } from "../mapping.ts";

export type ImportJobStatus = "queued" | "processing" | "succeeded" | "failed";
export type ImportJobPhase = "load" | "convert" | "embed" | "commit";

export type ImportJobRecord = {
  id: string;
  knowledgeBaseId: string;
  uploadId: string;
  mapping: RecordsMapping;
  status: ImportJobStatus;
  phase: ImportJobPhase | null;
  processed: number;
  total: number;
  error: string | null;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

type JobRow = {
  id: string;
  knowledgeBaseId: string;
  uploadId: string;
  mapping: unknown;
  status: string;
  phase: string | null;
  processed: number;
  total: number;
  error: string | null;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
};

function toRecord(row: JobRow): ImportJobRecord {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledgeBaseId,
    uploadId: row.uploadId,
    mapping: parseRecordsMapping(row.mapping),
    status: row.status as ImportJobStatus,
    phase: row.phase as ImportJobPhase | null,
    processed: row.processed,
    total: row.total,
    error: row.error,
    leaseOwner: row.leaseOwner,
    leaseExpiresAt: row.leaseExpiresAt,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  };
}

export type EnqueueImportJobResult =
  | { created: true; job: ImportJobRecord }
  | { created: false; active: ImportJobRecord };

/** Queue a job unless an active one already exists for the knowledge base. */
export async function enqueueImportJob(input: {
  knowledgeBaseId: string;
  uploadId: string;
  mapping: RecordsMapping;
}): Promise<EnqueueImportJobResult> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM kb_knowledge_bases WHERE id = ${input.knowledgeBaseId} FOR UPDATE
    `;
    const active = await tx.knowledgeRecordImportJob.findFirst({
      where: {
        knowledgeBaseId: input.knowledgeBaseId,
        status: { in: ["queued", "processing"] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (active) {
      return { created: false as const, active: toRecord(active) };
    }
    const row = await tx.knowledgeRecordImportJob.create({
      data: {
        knowledgeBaseId: input.knowledgeBaseId,
        uploadId: input.uploadId,
        mapping: input.mapping as unknown as Prisma.InputJsonValue,
      },
    });
    return { created: true as const, job: toRecord(row) };
  });
}

/** Latest job for one knowledge base, or null when none has run. */
export async function findLatestImportJob(
  knowledgeBaseId: string,
): Promise<ImportJobRecord | null> {
  const row = await getPrisma().knowledgeRecordImportJob.findFirst({
    where: { knowledgeBaseId },
    orderBy: { createdAt: "desc" },
  });
  return row ? toRecord(row) : null;
}

/**
 * Recover stale processing leases, then claim one queued job. PostgreSQL
 * `SKIP LOCKED` makes the claim safe across worker instances.
 */
export async function claimNextImportJob(
  leaseOwner: string,
  leaseTtlMs: number,
): Promise<ImportJobRecord | null> {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    await tx.knowledgeRecordImportJob.updateMany({
      where: {
        status: "processing",
        leaseExpiresAt: { lt: now },
      },
      data: {
        status: "queued",
        phase: null,
        leaseOwner: null,
        leaseExpiresAt: null,
      },
    });
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM kb_records_import_jobs
      WHERE status = 'queued'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `;
    const id = rows[0]?.id;
    if (!id) return null;
    const row = await tx.knowledgeRecordImportJob.update({
      where: { id },
      data: {
        status: "processing",
        phase: "load",
        processed: 0,
        total: 0,
        error: null,
        startedAt: now,
        finishedAt: null,
        leaseOwner,
        leaseExpiresAt: new Date(now.getTime() + leaseTtlMs),
      },
    });
    return toRecord(row);
  });
}

/** Update progress while the caller still owns the processing lease. */
export async function updateImportJobProgress(
  id: string,
  leaseOwner: string,
  patch: {
    phase?: ImportJobPhase;
    processed?: number;
    total?: number;
  },
): Promise<boolean> {
  const result = await getPrisma().knowledgeRecordImportJob.updateMany({
    where: { id, leaseOwner, status: "processing" },
    data: patch,
  });
  return result.count > 0;
}

/** Extend the processing lease. */
export async function renewImportJobLease(
  id: string,
  leaseOwner: string,
  leaseExpiresAt: Date,
): Promise<boolean> {
  const result = await getPrisma().knowledgeRecordImportJob.updateMany({
    where: { id, leaseOwner, status: "processing" },
    data: { leaseExpiresAt },
  });
  return result.count > 0;
}

/** Mark a claimed job succeeded or failed and release the lease. */
export async function completeImportJob(
  id: string,
  leaseOwner: string,
  input: {
    status: "succeeded" | "failed";
    error: string | null;
    processed?: number;
    total?: number;
  },
): Promise<boolean> {
  const result = await getPrisma().knowledgeRecordImportJob.updateMany({
    where: { id, leaseOwner, status: "processing" },
    data: {
      status: input.status,
      error: input.error,
      ...(input.processed !== undefined ? { processed: input.processed } : {}),
      ...(input.total !== undefined ? { total: input.total } : {}),
      finishedAt: new Date(),
      leaseOwner: null,
      leaseExpiresAt: null,
    },
  });
  return result.count > 0;
}
