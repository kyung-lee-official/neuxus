import { Elysia } from "elysia";
import { API_TAGS, bearerSecurity } from "../../../shared/openapi.ts";
import { serviceAuth } from "../../neuxus-auth/index.ts";
import { KnowledgeBases } from "./index.ts";
import { KnowledgeBasesModel } from "./model.ts";

/**
 * Client-app discovery endpoint. Management (create/read/update/delete) lives
 * under `/api/admin/knowledge-bases`; client apps only list ids.
 */
export const knowledgeBasesRead = new Elysia()
  .use(serviceAuth)
  .get(
    "/knowledge-bases",
    async () => ({ knowledgeBases: await KnowledgeBases.list() }),
    {
      requireService: true,
      response: KnowledgeBasesModel.listResponse,
      detail: {
        security: [bearerSecurity],
        tags: [API_TAGS.knowledge],
        summary: "List knowledge bases",
        description: "Every knowledge base, oldest first.",
      },
    },
  );
