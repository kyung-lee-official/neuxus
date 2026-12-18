import { afterEach, describe, expect, test } from "bun:test";
import {
  resetAgentSettingsForTests,
  setAgentSettingsForTests,
} from "../agent-settings/service.ts";
import {
  executeToolUse,
  memoryContentFromInput,
  toolDefinitions,
} from "./index.ts";

afterEach(() => {
  resetAgentSettingsForTests();
});

describe("memoryWrite tool", () => {
  test("is available without an external API key", () => {
    setAgentSettingsForTests({ deepseekApiKey: "" });
    expect(toolDefinitions().map((tool) => tool.name)).toContain(
      "memory_write",
    );
  });

  test("validates and trims memory content", () => {
    expect(memoryContentFromInput({ content: "  Likes oat latte.  " })).toBe(
      "Likes oat latte.",
    );
    expect(() => memoryContentFromInput({ content: "   " })).toThrow(
      "content is required",
    );
    expect(() => memoryContentFromInput({ content: 42 })).toThrow(
      "content must be a string",
    );
    expect(() => memoryContentFromInput({ content: "x".repeat(2001) })).toThrow(
      "at most 2000",
    );
  });

  test("returns a tool error before touching storage for invalid input", async () => {
    const result = await executeToolUse(
      {
        type: "tool_use",
        id: "m1",
        name: "memory_write",
        input: { content: "" },
      },
      { userId: "lily", sessionId: "session-1" },
    );
    expect(result.is_error).toBe(true);
    expect(result.content).toContain("content is required");
  });
});
