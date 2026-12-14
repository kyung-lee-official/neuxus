import { describe, expect, test } from "bun:test";
import { computeSourceBuildHash } from "./build-hash.ts";
import { resolveChunkifyOptions } from "./chunkifier/defaults.ts";

const options = resolveChunkifyOptions();

function hash(
  overrides: Partial<{ contentHash: string; embeddingModel: string }> = {},
): string {
  return computeSourceBuildHash({
    contentHash: "content-a",
    options,
    embeddingModel: "provider::model-a",
    ...overrides,
  });
}

describe("computeSourceBuildHash", () => {
  test("stable for identical inputs", () => {
    expect(hash()).toBe(hash());
  });

  test("changes with the page content hash", () => {
    expect(hash({ contentHash: "content-b" })).not.toBe(hash());
  });

  test("changes with the embedding model", () => {
    expect(hash({ embeddingModel: "provider::model-b" })).not.toBe(hash());
  });

  test("changes with every numeric chunk knob", () => {
    const numericKnobs = [
      "childTargetTokens",
      "childHardMaxTokens",
      "childOverlapTokens",
      "childCrumbMinTokens",
      "parentMaxTokens",
      "fenceIntroGlueMaxTokens",
    ] as const;
    const base = hash();
    for (const knob of numericKnobs) {
      const changed = { ...options, [knob]: options[knob] + 1 };
      expect(
        computeSourceBuildHash({
          contentHash: "content-a",
          options: changed,
          embeddingModel: "provider::model-a",
        }),
      ).not.toBe(base);
    }
  });

  test("changes with the tokenizer encoding", () => {
    expect(
      computeSourceBuildHash({
        contentHash: "content-a",
        options: { ...options, tokenizerEncoding: "cl100k_base" },
        embeddingModel: "provider::model-a",
      }),
    ).not.toBe(hash());
  });
});
