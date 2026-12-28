import { Elysia, status } from "elysia";
import { API_TAGS, bearerSecurity } from "../../../shared/openapi.ts";
import { adminAuth } from "../../admin-auth/index.ts";
import { RecordsModel } from "./model.ts";
import { RecordsEmbed } from "./service.ts";

const recordsDetail = {
  security: [bearerSecurity],
  tags: [API_TAGS.knowledge],
};

/**
 * Records embed jobs, scoped to one knowledge base:
 * `/knowledge-bases/:kbId/records/embed`.
 */
export const records = new Elysia({
  prefix: "/knowledge-bases/:kbId/records",
})
  .use(adminAuth)
  .post(
    "/embed",
    async ({ params, body }) =>
      status(202, await RecordsEmbed.start(params.kbId, body.mapping)),
    {
      requireMember: true,
      body: RecordsModel.embedBody,
      response: {
        202: RecordsModel.jobEnvelope,
      },
      detail: {
        ...recordsDetail,
        summary: "Start a records embed job",
        description:
          "Queues an asynchronous job that reads the latest uploaded JSON/JSONL file from OSS, converts it to `kb_records`, and embeds one chunk per record into `kb_record_chunks`. Returns 202 with the job. 400 for non-records knowledge bases, invalid mapping, or missing upload; 409 when an embed job is already queued or running.",
      },
    },
  )
  .get(
    "/embed/status",
    ({ params }) => RecordsEmbed.latestStatus(params.kbId),
    {
      requireMember: true,
      response: RecordsModel.statusResponse,
      detail: {
        ...recordsDetail,
        summary: "Get the latest records embed job",
        description:
          "Returns the latest `kb_import_jobs` row for the knowledge base, or `{ job: null }` when none has run.",
      },
    },
  )
  .get("/embed/events", ({ params }) => RecordsEmbed.events(params.kbId), {
    requireMember: true,
    detail: {
      ...recordsDetail,
      summary: "Stream records embed job updates (SSE)",
      description:
        "Stay-open SSE stream of `{ job }` snapshots, polled from PostgreSQL every second, with comment pings every 15 seconds.",
    },
  });
