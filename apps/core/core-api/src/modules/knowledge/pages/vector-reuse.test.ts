import { describe, expect, test } from "bun:test";
import { sha256Hex } from "../hash.ts";
import type { ChildVectorRow } from "./dal/children.dal.ts";
import { restorableVectorsByHash } from "./vector-reuse.ts";

const embeddedAt = new Date("2026-01-01T00:00:00.000Z");

function row(overrides: Partial<ChildVectorRow> = {}): ChildVectorRow {
  return {
    id: "page:p:0:c:0",
    text: "Install text.",
    embedding_literal: "[0.1,0.2]",
    embedding_model: "provider::model-a",
    embedded_at: embeddedAt,
    ...overrides,
  };
}

describe("restorableVectorsByHash", () => {
  test("keys reusable vectors by the child text hash", () => {
    const vectors = restorableVectorsByHash([row()], "provider::model-a");

    expect(vectors.get(sha256Hex("Install text."))).toEqual({
      embeddingLiteral: "[0.1,0.2]",
      embeddingModel: "provider::model-a",
      embeddedAt,
    });
  });

  test("skips rows without text or a vector", () => {
    expect(
      restorableVectorsByHash(
        [row({ text: null }), row({ embedding_literal: null })],
        "provider::model-a",
      ).size,
    ).toBe(0);
  });

  test("skips vectors from another model", () => {
    expect(restorableVectorsByHash([row()], "provider::model-b").size).toBe(0);
  });
});
