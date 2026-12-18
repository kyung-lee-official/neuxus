import { type Static, t } from "elysia";

export const QueryModel = {
  queryBody: t.Object({
    message: t.Optional(
      t.String({
        examples: ["What is neuxus?"],
      }),
    ),
    attachments: t.Optional(
      t.Array(
        t.Object({
          mediaType: t.Union([
            t.Literal("image/png"),
            t.Literal("image/jpeg"),
            t.Literal("image/webp"),
            t.Literal("image/gif"),
          ]),
          data: t.String({ minLength: 1 }),
        }),
        { maxItems: 4 },
      ),
    ),
    knowledgeBaseIds: t.Array(t.String({ minLength: 1 }), {
      minItems: 1,
      examples: [["docs"]],
    }),
    mode: t.Optional(t.Literal("ask")),
    sessionId: t.Optional(
      t.String({
        examples: ["5f9c3b1a-1234-5678-9abc-def012345678"],
      }),
    ),
    idempotencyKey: t.Optional(
      t.String({
        maxLength: 200,
        examples: ["chat-request-123"],
      }),
    ),
  }),
  queryResponse: t.Object({
    userId: t.String({ examples: ["lily"] }),
    sessionId: t.String({
      examples: ["5f9c3b1a-1234-5678-9abc-def012345678"],
    }),
    mode: t.Literal("ask"),
    answer: t.String({ examples: ["neuxus is a personal knowledge base."] }),
  }),
  rememberBody: t.Object({
    content: t.String({
      minLength: 1,
      examples: ["I prefer Korean food over Japanese."],
    }),
  }),
  rememberResponse: t.Object({
    userId: t.String({ examples: ["lily"] }),
    slug: t.String({ examples: ["note-2026-01-15-1"] }),
    saved: t.Literal(true),
  }),
} as const;

export type QueryModel = {
  [K in keyof typeof QueryModel]: Static<(typeof QueryModel)[K]>;
};
