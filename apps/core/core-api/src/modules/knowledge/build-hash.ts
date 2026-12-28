/**
 * `kb_corpus_parents.source_build_hash`: one hash over every input that determines a
 * page's chunk tree and child embeddings.
 *
 * Included: page `content_hash` (title + tags + body), the resolved chunk
 * knobs, the embedding model identifier, and `CHUNKIFIER_VERSION`. A change to
 * any of them invalidates the stored tree.
 */

import type { ResolvedChunkifyOptions } from "./chunkifier/defaults.ts";
import { CHUNKIFIER_VERSION } from "./chunkifier/version.ts";
import { sha256Hex } from "./hash.ts";

export type SourceBuildHashInput = {
  contentHash: string;
  options: ResolvedChunkifyOptions;
  /** `{providerId}::{modelId}` of the current `embedding` task model. */
  embeddingModel: string;
};

export function computeSourceBuildHash(input: SourceBuildHashInput): string {
  return sha256Hex(
    JSON.stringify({
      contentHash: input.contentHash,
      childTargetTokens: input.options.childTargetTokens,
      childHardMaxTokens: input.options.childHardMaxTokens,
      childOverlapTokens: input.options.childOverlapTokens,
      childCrumbMinTokens: input.options.childCrumbMinTokens,
      parentMaxTokens: input.options.parentMaxTokens,
      fenceIntroGlueMaxTokens: input.options.fenceIntroGlueMaxTokens,
      tokenizerEncoding: input.options.tokenizerEncoding,
      embeddingModel: input.embeddingModel,
      chunkifierVersion: CHUNKIFIER_VERSION,
    }),
  );
}
