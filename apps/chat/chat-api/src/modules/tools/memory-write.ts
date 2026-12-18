/**
 * `memory_write` tool: save a durable personal-memory note for the current
 * chat user. The model decides what is worth remembering; storage stays scoped
 * to `context.userId`.
 */

import { PersonalMemory } from "../personal-data/personal-memory/service.ts";
import type { JsonObject, Tool } from "./types.ts";

const MAX_CONTENT_CHARS = 2000;

export function memoryContentFromInput(input: JsonObject): string {
  const raw = input.content;
  if (typeof raw !== "string") {
    throw new Error("content must be a string");
  }
  const content = raw.trim();
  if (content === "") {
    throw new Error("content is required");
  }
  if (content.length > MAX_CONTENT_CHARS) {
    throw new Error(`content must be at most ${MAX_CONTENT_CHARS} characters`);
  }
  return content;
}

export const memoryWriteTool: Tool = {
  definition: {
    name: "memory_write",
    description:
      "Save a durable note to the current user's personal memory. Use when the user explicitly asks you to remember something, or states a stable preference or fact that will help in future conversations. Write a concise standalone note; do not save transient context.",
    input_schema: {
      type: "object",
      properties: {
        content: {
          type: "string",
          description:
            "Concise standalone note to remember, written in the user's language.",
        },
      },
      required: ["content"],
      additionalProperties: false,
    },
  },
  async execute(input, context) {
    const content = memoryContentFromInput(input);
    const saved = await PersonalMemory.upsert(context.userId, content);
    return `Saved to memory (${saved.slug}): ${saved.content}`;
  },
};
