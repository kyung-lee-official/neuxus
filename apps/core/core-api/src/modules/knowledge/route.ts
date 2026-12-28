import { Elysia } from "elysia";
import { API_TAGS, bearerSecurity } from "../../shared/openapi.ts";
import { adminAuth } from "../admin-auth/index.ts";
import { corpus } from "./corpus/route.ts";
import { corpusSettings } from "./corpus/settings/route.ts";
import { inspectGlossaryByKnowledgeBaseId } from "./glossary/service.ts";
import { knowledgeBases } from "./knowledge-bases/route.ts";
import { KnowledgeModel } from "./model.ts";
import { records } from "./records/route.ts";
import { retrieverSettings } from "./retriever/settings/route.ts";
import { Knowledge } from "./service.ts";
import { uploads } from "./uploads/route.ts";

const pageDetail = {
  security: [bearerSecurity],
  tags: [API_TAGS.knowledge],
};

/** Page inspection routes, scoped to one knowledge base. */
const knowledgePages = new Elysia({ prefix: "/knowledge-bases/:kbId" })
  .use(adminAuth)
  .get(
    "/glossary",
    ({ params }) => inspectGlossaryByKnowledgeBaseId(params.kbId),
    {
      requireMember: true,
      detail: { ...pageDetail, summary: "Inspect the imported glossary" },
    },
  )
  .get("/pages", ({ params }) => Knowledge.listPages(params.kbId), {
    requireMember: true,
    response: KnowledgeModel.pageListResponse,
    detail: {
      ...pageDetail,
      summary: "List knowledge pages",
      description:
        "Inspect every `kb_corpus_pages` row of the knowledge base (no `body`). Each item carries parent/child counts. Read-only.",
    },
  })
  .get(
    "/pages/*",
    ({ params }) => Knowledge.getPage(params.kbId, params["*"]),
    {
      requireMember: true,
      response: KnowledgeModel.pageDetailResponse,
      detail: {
        ...pageDetail,
        summary: "Fetch a single knowledge page",
        description:
          "Path is the page `id` (may contain `/`, e.g. `guide/install`). 404 if missing. Includes `body` and `parents` (ordered by `parentIndex`), each with their `children` (ordered by `childIndex`). Does not return embedding vectors.",
      },
    },
  )
  .get(
    "/images",
    ({ params, query }) =>
      Knowledge.listImages(params.kbId, {
        pageId: query.pageId,
        policy: query.policy,
      }),
    {
      requireMember: true,
      response: KnowledgeModel.imageListResponse,
      detail: {
        ...pageDetail,
        summary: "List knowledge images",
        description:
          "Inspect the knowledge base's `kb_corpus_image_descriptions` rows (no embedding vector). Optional `pageId` / `policy` filters.",
      },
    },
  );

/**
 * Knowledge module: the base registry (`/knowledge-bases`), the per-base
 * content + corpus routes (`/knowledge-bases/:kbId/...`), and the global
 * retriever knobs (`/retriever/settings`).
 */
export const knowledge = new Elysia()
  .use(adminAuth)
  .use(knowledgeBases)
  .use(knowledgePages)
  .use(uploads)
  .use(records)
  .use(corpus)
  .use(corpusSettings)
  .use(retrieverSettings);
