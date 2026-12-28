/**
 * Knowledge uploads domain. Accepts one JSON/JSONL file for a `records`
 * knowledge base, stores the raw bytes in object storage, and records the
 * upload metadata in `kb_records_uploads`.
 *
 * Parsing and importing are separate steps and do not run here.
 */

import { createHash, randomUUID } from "node:crypto";
import { status } from "elysia";
import { isoFromDate } from "../../../shared/serialize.ts";
import { KnowledgeBases } from "../knowledge-bases/index.ts";
import {
  findKnowledgeUpload,
  findKnowledgeUploadById,
  type KnowledgeUploadRecord,
  replaceKnowledgeUpload,
} from "./dal.ts";
import {
  buildUploadObjectKey,
  deleteUploadObject,
  getUploadObjectText,
  isUploadStorageConfigured,
  putUploadObject,
} from "./oss.ts";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_FILENAME_LENGTH = 255;

export type UploadFormat = "json" | "jsonl";

export type KnowledgeUploadView = {
  id: string;
  knowledgeBaseId: string;
  filename: string;
  format: UploadFormat;
  sizeBytes: number;
  sha256: string;
  createdAt: string | null;
};

export type LatestKnowledgeUploadView = {
  upload: KnowledgeUploadView | null;
  source: string | null;
};

/** Resolve the upload format from the original filename extension. */
export function detectUploadFormat(filename: string): UploadFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".jsonl")) return "jsonl";
  return null;
}

function toView(row: KnowledgeUploadRecord): KnowledgeUploadView {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledgeBaseId,
    filename: row.filename,
    format: row.format === "jsonl" ? "jsonl" : "json",
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    createdAt: isoFromDate(row.createdAt),
  };
}

function contentTypeForFormat(format: UploadFormat): string {
  return format === "jsonl" ? "application/x-ndjson" : "application/json";
}

export abstract class Uploads {
  /** Latest upload metadata without reading the source file. */
  static async latestMetadata(
    knowledgeBaseId: string,
  ): Promise<KnowledgeUploadView | null> {
    const row = await findKnowledgeUpload(knowledgeBaseId);
    return row ? toView(row) : null;
  }

  /** Read one upload and its source text for the processing worker. */
  static async sourceById(uploadId: string): Promise<{
    upload: KnowledgeUploadView;
    source: string;
  } | null> {
    const row = await findKnowledgeUploadById(uploadId);
    if (!row) return null;
    const source = await getUploadObjectText(row.objectKey);
    return { upload: toView(row), source };
  }

  /** Latest upload metadata plus its source text, or null when none exists. */
  static async latest(
    knowledgeBaseId: string,
  ): Promise<LatestKnowledgeUploadView> {
    const knowledgeBase = await KnowledgeBases.get(knowledgeBaseId);
    if (!knowledgeBase) {
      throw status(404, { error: "Knowledge base not found" });
    }
    if (knowledgeBase.kind !== "records") {
      throw status(400, {
        error: "Uploads are only supported for records knowledge bases",
      });
    }

    const row = await findKnowledgeUpload(knowledgeBaseId);
    if (!row) return { upload: null, source: null };
    if (!isUploadStorageConfigured()) {
      throw status(503, { error: "Upload storage is not configured" });
    }

    try {
      const source = await getUploadObjectText(row.objectKey);
      return { upload: toView(row), source };
    } catch (error) {
      console.error(
        "[knowledge:uploads] failed to read upload from OSS",
        error instanceof Error ? error.message : error,
      );
      throw status(502, {
        error: "Unable to load the uploaded file from object storage",
      });
    }
  }

  /** Upload one JSON/JSONL file for a records knowledge base. */
  static async create(
    knowledgeBaseId: string,
    file: File,
  ): Promise<KnowledgeUploadView> {
    const knowledgeBase = await KnowledgeBases.get(knowledgeBaseId);
    if (!knowledgeBase) {
      throw status(404, { error: "Knowledge base not found" });
    }
    if (knowledgeBase.kind !== "records") {
      throw status(400, {
        error: "Uploads are only supported for records knowledge bases",
      });
    }
    if (!isUploadStorageConfigured()) {
      throw status(503, { error: "Upload storage is not configured" });
    }

    const filename = file.name.trim().slice(0, MAX_FILENAME_LENGTH) || "upload";
    const format = detectUploadFormat(filename);
    if (!format) {
      throw status(400, { error: "Only .json and .jsonl files are supported" });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw status(413, { error: "File exceeds the 50 MB upload limit" });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength === 0) {
      throw status(400, { error: "File is empty" });
    }
    if (bytes.byteLength > MAX_UPLOAD_BYTES) {
      throw status(413, { error: "File exceeds the 50 MB upload limit" });
    }

    const id = randomUUID();
    const objectKey = buildUploadObjectKey(knowledgeBaseId, id, format);
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    try {
      await putUploadObject(objectKey, bytes, contentTypeForFormat(format));
    } catch (error) {
      console.error(
        "[knowledge:uploads] failed to store upload in OSS",
        error instanceof Error ? error.message : error,
      );
      throw status(502, { error: "Unable to store the uploaded file" });
    }

    let result: Awaited<ReturnType<typeof replaceKnowledgeUpload>>;
    try {
      result = await replaceKnowledgeUpload({
        id,
        knowledgeBaseId,
        filename,
        format,
        sizeBytes: bytes.byteLength,
        sha256,
        objectKey,
      });
    } catch (error) {
      await deleteUploadObject(objectKey).catch((cleanupError: unknown) => {
        console.error(
          "[knowledge:uploads] failed to clean up OSS object after DB error",
          cleanupError instanceof Error ? cleanupError.message : cleanupError,
        );
      });
      throw error;
    }

    await Promise.all(
      result.replacedObjectKeys.map((oldKey) =>
        deleteUploadObject(oldKey).catch((cleanupError: unknown) => {
          console.error(
            "[knowledge:uploads] failed to delete replaced OSS object",
            cleanupError instanceof Error ? cleanupError.message : cleanupError,
          );
        }),
      ),
    );
    return toView(result.upload);
  }
}
