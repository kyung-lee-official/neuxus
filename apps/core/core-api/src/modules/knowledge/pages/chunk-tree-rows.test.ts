import { describe, expect, test } from "bun:test";
import { Chunkifier } from "../chunkifier/index.ts";
import { sha256Hex } from "../hash.ts";
import type { RestorableChildVector } from "./dal/children.dal.ts";
import { chunkTreeRows } from "./dal/pages.dal.ts";

const chunks = Chunkifier.chunkify("# Guide\n\n## Install\n\nInstall text.\n");
const embeddedAt = new Date("2026-01-01T00:00:00.000Z");

describe("chunkTreeRows", () => {
  test("parents carry the build hash", () => {
    const tree = chunkTreeRows("page", "build-a", chunks);

    expect(tree.parents).toHaveLength(2);
    for (const parent of tree.parents) {
      expect(parent.sourceBuildHash).toBe("build-a");
    }
  });

  test("restores a vector only for the child with the same text hash", () => {
    const target = chunks.children[0]!;
    const vectorByHash = new Map<string, RestorableChildVector>([
      [
        sha256Hex(target.text),
        {
          embeddingLiteral: "[0.1,0.2]",
          embeddingModel: "provider::model-a",
          embeddedAt,
        },
      ],
    ]);

    const tree = chunkTreeRows("page", "build-a", chunks, vectorByHash);
    const restored = tree.children.filter(
      (child) => child.embeddingLiteral !== null,
    );

    expect(restored).toHaveLength(1);
    expect(restored[0]!.id).toBe(
      `page:p:${target.parentIndex}:c:${target.index}`,
    );
    expect(restored[0]!.embeddingModel).toBe("provider::model-a");
    expect(restored[0]!.embeddedAt).toBe(embeddedAt);
  });

  test("leaves every child unembedded without a reuse map", () => {
    const tree = chunkTreeRows("page", "build-a", chunks);

    for (const child of tree.children) {
      expect(child.embeddingLiteral).toBeNull();
      expect(child.embeddingModel).toBeNull();
      expect(child.embeddedAt).toBeNull();
    }
  });
});
