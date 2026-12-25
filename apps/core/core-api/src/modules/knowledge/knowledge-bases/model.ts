import { type Static, t } from "elysia";
import { SUPPORTED_KNOWLEDGE_BASE_KINDS } from "./kinds.ts";

const knowledgeBaseKind = t.Union([
  t.Literal(SUPPORTED_KNOWLEDGE_BASE_KINDS[0]),
  t.Literal(SUPPORTED_KNOWLEDGE_BASE_KINDS[1]),
]);

const knowledgeBase = t.Object({
  id: t.String(),
  name: t.String(),
  kind: t.String(),
  writable: t.Boolean(),
  createdAt: t.Union([t.String(), t.Null()]),
});

/** Schemas for the knowledge-base registry routes (`kb_knowledge_bases`). */
export const KnowledgeBasesModel = {
  createBody: t.Object({
    id: t.String({ examples: ["docs"] }),
    name: t.String({ examples: ["Product docs"] }),
    kind: t.Optional(knowledgeBaseKind),
    writable: t.Optional(t.Boolean()),
  }),
  updateBody: t.Object({
    name: t.Optional(t.String()),
  }),
  listResponse: t.Object({ knowledgeBases: t.Array(knowledgeBase) }),
  knowledgeBaseResponse: knowledgeBase,
  deletedResponse: t.Object({ deleted: t.Boolean(), id: t.String() }),
} as const;

export type KnowledgeBasesModel = {
  [K in keyof typeof KnowledgeBasesModel]: Static<
    (typeof KnowledgeBasesModel)[K]
  >;
};
