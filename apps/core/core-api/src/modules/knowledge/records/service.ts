/**
 * Records embed domain. Converts the latest uploaded JSON/JSONL snapshot into
 * `kb_records` and embeds one chunk per record into `kb_records_chunks` through
 * a PostgreSQL-backed asynchronous job.
 */

import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { status } from "elysia";
import { isoFromDate } from "../../../shared/serialize.ts";
import { Embedder } from "../embedder/index.ts";
import { sha256Hex } from "../hash.ts";
import { KnowledgeBases } from "../knowledge-bases/index.ts";
import { Uploads } from "../uploads/service.ts";
import {
  type ConvertedRecord,
  convertRecords,
  type RecordsFormat,
  validateRecordMapping,
} from "./conversion.ts";
import {
  claimNextImportJob,
  completeImportJob,
  enqueueImportJob,
  findLatestImportJob,
  type ImportJobPhase,
  type ImportJobRecord,
  type ImportJobStatus,
  renewImportJobLease,
  updateImportJobProgress,
} from "./dal/jobs.dal.ts";
import { findRecordMapping, upsertRecordMapping } from "./dal/mappings.dal.ts";
import {
  findRecordChunkVectors,
  type RecordChunkInsert,
  type RecordInsert,
  replaceRecordsSnapshot,
} from "./dal/records.dal.ts";
import {
  parseRecordsMapping,
  type RecordsMapping,
  RecordsValidationError,
} from "./mapping.ts";

const LEASE_TTL_MS = 60_000;
const HEARTBEAT_MS = 15_000;
const FALLBACK_POLL_MS = 30_000;
const SSE_POLL_MS = 1_000;
const SSE_PING_MS = 15_000;
const WORKER_OWNER = `${hostname()}:${process.pid}:${randomUUID()}`;

export type ImportJobView = {
  id: string;
  knowledgeBaseId: string;
  uploadId: string;
  status: ImportJobStatus;
  phase: ImportJobPhase | null;
  processed: number;
  total: number;
  error: string | null;
  createdAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function jobToView(job: ImportJobRecord): ImportJobView {
  return {
    id: job.id,
    knowledgeBaseId: job.knowledgeBaseId,
    uploadId: job.uploadId,
    status: job.status,
    phase: job.phase,
    processed: job.processed,
    total: job.total,
    error: job.error,
    createdAt: isoFromDate(job.createdAt),
    startedAt: isoFromDate(job.startedAt),
    finishedAt: isoFromDate(job.finishedAt),
  };
}

function encodeSse(data: string): Uint8Array {
  return new TextEncoder().encode(data);
}

export abstract class RecordsEmbed {
  /** Saved field mapping strategy for one records knowledge base. */
  static async getMapping(knowledgeBaseId: string): Promise<{
    mapping: RecordsMapping | null;
    updatedAt: string | null;
  }> {
    await RecordsEmbed.requireRecordsKnowledgeBase(knowledgeBaseId);
    const row = await findRecordMapping(knowledgeBaseId);
    return {
      mapping: row?.mapping ?? null,
      updatedAt: isoFromDate(row?.updatedAt),
    };
  }

  /** Validate and save the mapping strategy against the latest upload. */
  static async saveMapping(
    knowledgeBaseId: string,
    mappingInput: unknown,
  ): Promise<{ mapping: RecordsMapping; updatedAt: string | null }> {
    await RecordsEmbed.requireRecordsKnowledgeBase(knowledgeBaseId);

    let mapping: RecordsMapping;
    try {
      mapping = parseRecordsMapping(mappingInput);
    } catch (error) {
      if (error instanceof RecordsValidationError) {
        throw status(400, { error: error.message });
      }
      throw error;
    }

    const upload = await Uploads.latestMetadata(knowledgeBaseId);
    if (!upload) {
      throw status(400, {
        error: "Upload a JSON or JSONL file before saving a mapping",
      });
    }

    let sourceResult: Awaited<ReturnType<typeof Uploads.sourceById>>;
    try {
      sourceResult = await Uploads.sourceById(upload.id);
    } catch (error) {
      console.error(
        "[knowledge:records] failed to read upload for mapping validation",
        errorMessage(error),
      );
      throw status(502, {
        error: "Unable to read the uploaded file from object storage",
      });
    }
    if (!sourceResult) {
      throw status(400, { error: "Uploaded file no longer exists" });
    }

    const format: RecordsFormat =
      sourceResult.upload.format === "jsonl" ? "jsonl" : "json";
    try {
      validateRecordMapping(format, sourceResult.source, mapping);
    } catch (error) {
      if (error instanceof RecordsValidationError) {
        throw status(400, { error: error.message });
      }
      throw error;
    }

    const saved = await upsertRecordMapping(knowledgeBaseId, mapping);
    return {
      mapping: saved.mapping,
      updatedAt: isoFromDate(saved.updatedAt),
    };
  }

  /** Queue an embed job using the saved mapping strategy and latest upload. */
  static async start(knowledgeBaseId: string): Promise<{ job: ImportJobView }> {
    await RecordsEmbed.requireRecordsKnowledgeBase(knowledgeBaseId);

    const savedMapping = await findRecordMapping(knowledgeBaseId);
    if (!savedMapping) {
      throw status(400, {
        error: "Save a field mapping before embedding",
      });
    }

    const upload = await Uploads.latestMetadata(knowledgeBaseId);
    if (!upload) {
      throw status(400, {
        error: "Upload a JSON or JSONL file before embedding",
      });
    }

    const result = await enqueueImportJob({
      knowledgeBaseId,
      uploadId: upload.id,
      mapping: savedMapping.mapping,
    });
    if (!result.created) {
      throw status(409, {
        error:
          "An embed job is already queued or running for this knowledge base",
      });
    }
    RecordsEmbed.wakeWorker();
    return { job: jobToView(result.job) };
  }

  /** Latest job metadata for one records knowledge base. */
  static async latestStatus(
    knowledgeBaseId: string,
  ): Promise<{ job: ImportJobView | null }> {
    await RecordsEmbed.requireRecordsKnowledgeBase(knowledgeBaseId);
    const job = await findLatestImportJob(knowledgeBaseId);
    return { job: job ? jobToView(job) : null };
  }

  private static async requireRecordsKnowledgeBase(
    knowledgeBaseId: string,
  ): Promise<void> {
    const knowledgeBase = await KnowledgeBases.get(knowledgeBaseId);
    if (!knowledgeBase) {
      throw status(404, { error: "Knowledge base not found" });
    }
    if (knowledgeBase.kind !== "records") {
      throw status(400, {
        error: "Embedding is only supported for records knowledge bases",
      });
    }
  }

  /** Stay-open SSE stream of the latest job snapshot (polls PostgreSQL). */
  static events(knowledgeBaseId: string): Response {
    let closed = false;
    let inFlight = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let lastPayload = "";

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const push = async () => {
          if (closed || inFlight) return;
          inFlight = true;
          try {
            const job = await findLatestImportJob(knowledgeBaseId);
            const payload = JSON.stringify({
              job: job ? jobToView(job) : null,
            });
            if (!closed && payload !== lastPayload) {
              lastPayload = payload;
              try {
                controller.enqueue(encodeSse(`data: ${payload}\n\n`));
              } catch {
                closed = true;
              }
            }
          } catch (error) {
            if (!closed) {
              console.error(
                "[knowledge:records] SSE poll failed",
                errorMessage(error),
              );
            }
          } finally {
            inFlight = false;
          }
        };

        void push();
        poll = setInterval(() => {
          void push();
        }, SSE_POLL_MS);
        ping = setInterval(() => {
          if (closed) return;
          try {
            controller.enqueue(encodeSse(": ping\n\n"));
          } catch {
            closed = true;
          }
        }, SSE_PING_MS);
      },
      cancel() {
        closed = true;
        if (poll) clearInterval(poll);
        if (ping) clearInterval(ping);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  /** Start the single in-process worker loop that claims queued jobs. */
  static startWorker(): void {
    if (workerTimer) return;
    workerTimer = setInterval(() => {
      RecordsEmbed.wakeWorker();
    }, FALLBACK_POLL_MS);
    workerTimer.unref?.();
    RecordsEmbed.wakeWorker();
  }

  /** Wake the worker for queued work; the fallback interval handles recovery. */
  private static wakeWorker(): void {
    if (workerBusy) {
      workerWakeRequested = true;
      return;
    }
    workerBusy = true;
    void RecordsEmbed.drainWorker().finally(() => {
      workerBusy = false;
      if (workerWakeRequested) {
        workerWakeRequested = false;
        RecordsEmbed.wakeWorker();
      }
    });
  }

  private static async drainWorker(): Promise<void> {
    while (await RecordsEmbed.runNext()) {
      /* keep claiming queued jobs */
    }
  }

  private static async runNext(): Promise<boolean> {
    const job = await claimNextImportJob(WORKER_OWNER, LEASE_TTL_MS).catch(
      (error: unknown) => {
        console.error(
          "[knowledge:records] failed to claim import job",
          errorMessage(error),
        );
        return null;
      },
    );
    if (!job) return false;

    let progressChain = Promise.resolve();
    const onProgress = (
      phase: ImportJobPhase,
      processed: number,
      total: number,
    ): Promise<void> => {
      progressChain = progressChain
        .then(async () => {
          await updateImportJobProgress(job.id, WORKER_OWNER, {
            phase,
            processed,
            total,
          });
        })
        .catch((error: unknown) => {
          console.error(
            "[knowledge:records] failed to update job progress",
            errorMessage(error),
          );
        });
      return progressChain;
    };

    const heartbeat = setInterval(() => {
      void renewImportJobLease(
        job.id,
        WORKER_OWNER,
        new Date(Date.now() + LEASE_TTL_MS),
      ).catch((error: unknown) => {
        console.error(
          "[knowledge:records] failed to renew job lease",
          errorMessage(error),
        );
      });
    }, HEARTBEAT_MS);

    try {
      const result = await RecordsEmbed.execute(job, onProgress);
      await progressChain;
      await completeImportJob(job.id, WORKER_OWNER, {
        status: "succeeded",
        error: null,
        processed: result.recordsProcessed,
        total: result.recordsProcessed,
      });
    } catch (error) {
      await progressChain;
      const message = errorMessage(error);
      console.error(
        `[knowledge:records] embed job ${job.id} failed: ${message}`,
      );
      await completeImportJob(job.id, WORKER_OWNER, {
        status: "failed",
        error: message,
      }).catch((completeError: unknown) => {
        console.error(
          "[knowledge:records] failed to mark job failed",
          errorMessage(completeError),
        );
      });
    } finally {
      clearInterval(heartbeat);
    }
    return true;
  }

  private static async execute(
    job: ImportJobRecord,
    onProgress: (
      phase: ImportJobPhase,
      processed: number,
      total: number,
    ) => Promise<void>,
  ): Promise<{ recordsProcessed: number }> {
    await onProgress("load", 0, 0);
    const sourceResult = await Uploads.sourceById(job.uploadId);
    if (!sourceResult) {
      throw new Error("The uploaded file for this job no longer exists");
    }
    if (sourceResult.upload.knowledgeBaseId !== job.knowledgeBaseId) {
      throw new Error("Upload does not belong to this knowledge base");
    }

    await onProgress("convert", 0, 0);
    const format: RecordsFormat =
      sourceResult.upload.format === "jsonl" ? "jsonl" : "json";
    const converted = convertRecords(format, sourceResult.source, job.mapping);
    const total = converted.length;
    await onProgress("convert", total, total);

    const { currentModel, embed } = await Embedder.resolve();

    const oldRows = await findRecordChunkVectors(job.knowledgeBaseId);
    const reusableByHash = new Map<
      string,
      { embeddingLiteral: string; embeddingModel: string; embeddedAt: Date }
    >();
    for (const row of oldRows) {
      if (
        !row.text ||
        !row.embedding_literal ||
        row.embedding_model !== currentModel
      ) {
        continue;
      }
      const hash = sha256Hex(row.text);
      if (!reusableByHash.has(hash)) {
        reusableByHash.set(hash, {
          embeddingLiteral: row.embedding_literal,
          embeddingModel: row.embedding_model,
          embeddedAt: row.embedded_at ?? new Date(),
        });
      }
    }

    const records: RecordInsert[] = [];
    const chunkByRecord = new Map<string, RecordChunkInsert>();
    const pending: Array<{ recordId: string; chunkId: string; text: string }> =
      [];
    let reused = 0;

    for (const record of converted) {
      const contentHash = sha256Hex(record.content);
      records.push({
        id: record.id,
        locale: record.locale,
        title: record.title,
        tags: record.tags,
        content: record.content,
        contentHash,
      });
      const chunkId = `${record.id}:c:0`;
      const reusable = reusableByHash.get(contentHash);
      if (reusable) {
        reused += 1;
        chunkByRecord.set(record.id, {
          id: chunkId,
          recordId: record.id,
          chunkIndex: 0,
          text: record.content,
          ...reusable,
        });
      } else {
        pending.push({ recordId: record.id, chunkId, text: record.content });
      }
    }

    await onProgress("embed", reused, total);
    if (pending.length > 0) {
      await Embedder.embedRows(pending, {
        embedder: embed,
        failFast: true,
        onProgress: (processed) => {
          void onProgress("embed", reused + processed, total);
        },
        writeVector: async (row, vector) => {
          chunkByRecord.set(row.recordId, {
            id: row.chunkId,
            recordId: row.recordId,
            chunkIndex: 0,
            text: row.text,
            embeddingLiteral: Embedder.pgvectorLiteral(vector),
            embeddingModel: currentModel,
            embeddedAt: new Date(),
          });
        },
      });
    }

    const chunks: RecordChunkInsert[] = [];
    for (const record of converted) {
      const chunk = chunkByRecord.get(record.id);
      if (!chunk) {
        throw new Error(`Missing embedding for record "${record.id}"`);
      }
      chunks.push(chunk);
    }
    await onProgress("embed", total, total);
    await onProgress("commit", total, total);
    await replaceRecordsSnapshot(job.knowledgeBaseId, records, chunks);
    return { recordsProcessed: records.length };
  }
}

let workerTimer: ReturnType<typeof setInterval> | null = null;
let workerBusy = false;
let workerWakeRequested = false;

export type { ConvertedRecord };
