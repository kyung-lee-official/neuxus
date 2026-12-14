/**
 * Vector reuse for a page rebuild: keep a stored embedding when the new child
 * text hashes to the same value and the vector came from the current model.
 */

import { sha256Hex } from "../hash.ts";
import type {
  ChildVectorRow,
  RestorableChildVector,
} from "./dal/children.dal.ts";

export function restorableVectorsByHash(
  rows: ChildVectorRow[],
  currentModel: string,
): Map<string, RestorableChildVector> {
  const vectors = new Map<string, RestorableChildVector>();
  for (const row of rows) {
    if (row.text == null || row.embedding_literal == null) continue;
    if (row.embedding_model !== currentModel) continue;
    vectors.set(sha256Hex(row.text), {
      embeddingLiteral: row.embedding_literal,
      embeddingModel: row.embedding_model,
      embeddedAt: row.embedded_at,
    });
  }
  return vectors;
}
