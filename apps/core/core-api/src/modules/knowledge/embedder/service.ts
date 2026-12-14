/**
 * Embedder service. Shared embedding utilities only: task-model resolution,
 * the pgvector literal, and the batch loop. Row selection and staleness rules
 * live with the module that owns each table.
 */

import {
  resolveTaskModelLink,
  TASK_EMBEDDING,
} from "../../server-setting/task-model-map/service.ts";

/** Embed texts: one vector per text, in order. */
export type EmbedFn = (texts: string[]) => Promise<number[][]>;

/** The resolved embedding model + a bound `EmbedFn`. */
export type ResolvedEmbedder = {
  currentModel: string;
  embed: EmbedFn;
};

export type EmbedRowsResult = {
  embedded: number;
  skipped: number;
};

export type EmbedRowsOptions<TRow> = {
  embedder: EmbedFn;
  writeVector: (row: TRow, vector: number[]) => Promise<void>;
  failFast?: boolean;
  /** Texts sent per provider call. Defaults to 32. */
  batchSize?: number;
  /** Called after each batch with (processed, total non-empty texts). */
  onProgress?: (processed: number, total: number) => void;
};

export abstract class Embedder {
  /** Format a vector as a pgvector literal. */
  static pgvectorLiteral(values: number[]): string {
    if (values.length === 0 || values.some((n) => !Number.isFinite(n))) {
      throw new Error("invalid embedding vector");
    }
    return `[${values.join(",")}]`;
  }

  /** Resolve the `embedding` task link into a bound `EmbedFn`. */
  static async resolve(override?: EmbedFn): Promise<ResolvedEmbedder> {
    const link = await resolveTaskModelLink(TASK_EMBEDDING);
    if (!link) {
      throw new Error("No model is linked to the embedding task");
    }
    return {
      currentModel: link.model.identifier,
      embed:
        override ??
        ((texts: string[]) => link.provider.embed(link.model.modelId, texts)),
    };
  }

  /**
   * Embed rows in batches; skip empty text or a failed batch (leave DB
   * unchanged). One provider call covers up to `batchSize` texts.
   * @see docs/model-management/README.md
   */
  static async embedRows<TRow extends { text: string }>(
    rows: TRow[],
    args: EmbedRowsOptions<TRow>,
  ): Promise<EmbedRowsResult> {
    const batchSize = Math.max(1, args.batchSize ?? 32);
    const pending = rows.filter((row) => row.text !== "");
    let embedded = 0;
    let skipped = rows.length - pending.length;
    let processed = 0;

    for (let start = 0; start < pending.length; start += batchSize) {
      const batch = pending.slice(start, start + batchSize);
      let written = 0;
      try {
        const vectors = await args.embedder(batch.map((row) => row.text));
        if (vectors.length !== batch.length) {
          throw new Error(
            `embedder returned ${vectors.length} vectors for ${batch.length} texts`,
          );
        }
        for (let i = 0; i < batch.length; i++) {
          const row = batch[i];
          const vector = vectors[i];
          if (!row || !vector) throw new Error("embedder returned no vector");
          await args.writeVector(row, vector);
          written += 1;
          embedded += 1;
        }
      } catch (err) {
        if (args.failFast) throw err;
        skipped += batch.length - written;
      }
      processed += batch.length;
      args.onProgress?.(processed, pending.length);
    }

    return { embedded, skipped };
  }
}
