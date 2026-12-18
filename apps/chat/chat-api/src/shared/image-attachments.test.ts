import { describe, expect, test } from "bun:test";
import {
  anthropicContent,
  normalizeAttachments,
  storedImageAttachments,
} from "./image-attachments.ts";

const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

describe("image attachments", () => {
  test("accepts a valid PNG and builds Anthropic image blocks", () => {
    const result = normalizeAttachments([
      { mediaType: "image/png", data: PNG_1X1 },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.attachments).toEqual([
      { mediaType: "image/png", data: PNG_1X1 },
    ]);

    const content = anthropicContent("What is this?", result.attachments);
    expect(Array.isArray(content)).toBe(true);
    if (!Array.isArray(content)) return;
    expect(content[0]).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: PNG_1X1,
      },
    });
    expect(content[1]).toEqual({ type: "text", text: "What is this?" });
  });

  test("supports image-only content", () => {
    const content = anthropicContent("   ", [
      { mediaType: "image/png", data: PNG_1X1 },
    ]);
    expect(Array.isArray(content) && content).toBeTruthy();
    if (!Array.isArray(content)) return;
    expect(content).toHaveLength(1);
    expect(content[0]?.type).toBe("image");
  });

  test("rejects unsupported types, bad base64, mismatches, and too many images", () => {
    expect(
      normalizeAttachments([{ mediaType: "image/svg+xml", data: PNG_1X1 }]).ok,
    ).toBe(false);
    expect(
      normalizeAttachments([{ mediaType: "image/png", data: "not-base64" }]).ok,
    ).toBe(false);
    expect(
      normalizeAttachments([{ mediaType: "image/jpeg", data: PNG_1X1 }]).ok,
    ).toBe(false);
    expect(
      normalizeAttachments(
        Array.from({ length: 5 }, () => ({
          mediaType: "image/png",
          data: PNG_1X1,
        })),
      ).ok,
    ).toBe(false);
  });

  test("reads stored attachments safely", () => {
    expect(
      storedImageAttachments([
        { mediaType: "image/png", data: PNG_1X1 },
        { mediaType: "bad", data: "x" },
        null,
      ]),
    ).toEqual([{ mediaType: "image/png", data: PNG_1X1 }]);
  });
});
