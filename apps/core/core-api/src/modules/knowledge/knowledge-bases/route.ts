import { Elysia, status } from "elysia";
import { API_TAGS, bearerSecurity } from "../../../shared/openapi.ts";
import { adminAuth } from "../../admin-auth/index.ts";
import { KnowledgeBases } from "./index.ts";
import { KnowledgeBasesModel } from "./model.ts";

const knowledgeBaseDetail = {
  security: [bearerSecurity],
  tags: [API_TAGS.knowledge],
};

/**
 * Knowledge-base registry (`kb_knowledge_bases`): the root entity every page,
 * chunk, and search is scoped to. A base is either corpus-backed
 * (`writable: false`) or written directly (`writable: true`).
 */
export const knowledgeBases = new Elysia({ prefix: "/knowledge-bases" })
  .use(adminAuth)
  .get("/", async () => ({ knowledgeBases: await KnowledgeBases.list() }), {
    requireMember: true,
    response: KnowledgeBasesModel.listResponse,
    detail: {
      ...knowledgeBaseDetail,
      summary: "List knowledge bases",
      description: "Every knowledge base, oldest first.",
    },
  })
  .post("/", ({ body }) => KnowledgeBases.create(body), {
    requireMember: true,
    body: KnowledgeBasesModel.createBody,
    response: KnowledgeBasesModel.knowledgeBaseResponse,
    detail: {
      ...knowledgeBaseDetail,
      summary: "Create a knowledge base",
      description:
        "`id` is a lowercase slug (unique). `kind` is `corpus-markdown` or `records` and defaults to `corpus-markdown`. `writable` defaults to false. 409 if the id already exists.",
    },
  })
  .get(
    "/:kbId",
    async ({ params }) => {
      const kb = await KnowledgeBases.get(params.kbId);
      if (!kb) throw status(404, { error: "Knowledge base not found" });
      return kb;
    },
    {
      requireMember: true,
      response: KnowledgeBasesModel.knowledgeBaseResponse,
      detail: {
        ...knowledgeBaseDetail,
        summary: "Get a knowledge base",
        description: "404 when the id does not exist.",
      },
    },
  )
  .patch(
    "/:kbId",
    ({ params, body }) => KnowledgeBases.update(params.kbId, body),
    {
      requireMember: true,
      body: KnowledgeBasesModel.updateBody,
      response: KnowledgeBasesModel.knowledgeBaseResponse,
      detail: {
        ...knowledgeBaseDetail,
        summary: "Update a knowledge base",
        description: "Update `name`. 404 when missing.",
      },
    },
  )
  .delete(
    "/:kbId",
    async ({ params }) => {
      await KnowledgeBases.remove(params.kbId);
      return { deleted: true as const, id: params.kbId };
    },
    {
      requireMember: true,
      response: KnowledgeBasesModel.deletedResponse,
      detail: {
        ...knowledgeBaseDetail,
        summary: "Delete a knowledge base",
        description:
          "Cascades to its pages, chunks, and settings. 404 when missing.",
      },
    },
  );
