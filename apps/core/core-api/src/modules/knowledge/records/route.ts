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
 * Records mapping strategies and embed jobs, scoped to one knowledge base:
 * `/knowledge-bases/:kbId/records/...`.
 */
export const records = new Elysia({
  prefix: "/knowledge-bases/:kbId/records",
})
  .use(adminAuth)
  .get("/mapping", ({ params }) => RecordsEmbed.getMapping(params.kbId), {
    requireMember: true,
    response: RecordsModel.mappingStatusResponse,
    detail: {
      ...recordsDetail,
      summary: "Get the saved records field mapping",
      description:
        "Returns the saved `kb_records_mappings` row for the knowledge base, or `{ mapping: null, updatedAt: null }` when none has been saved.",
    },
  })
  .put(
    "/mapping",
    ({ params, body }) => RecordsEmbed.saveMapping(params.kbId, body.mapping),
    {
      requireMember: true,
      body: RecordsModel.mappingBody,
      response: RecordsModel.mappingResponse,
      detail: {
        ...recordsDetail,
        summary: "Save and validate the records field mapping",
        description:
          "Validates the mapping shape and dry-runs conversion against the latest uploaded JSON/JSONL file from OSS without writing records. Rejects when no upload exists or configured paths do not match the data. 400 for non-records knowledge bases or invalid mapping.",
      },
    },
  )
  .post(
    "/embed",
    async ({ params }) => status(202, await RecordsEmbed.start(params.kbId)),
    {
      requireMember: true,
      response: {
        202: RecordsModel.jobEnvelope,
      },
      detail: {
        ...recordsDetail,
        summary: "Start a records embed job",
        description:
          "Queues an asynchronous job that uses the saved field mapping and latest uploaded JSON/JSONL file from OSS, converts it to `kb_records`, and embeds one chunk per record into `kb_records_chunks`. Returns 202 with the job. 400 for non-records knowledge bases, missing mapping, or missing upload; 409 when an embed job is already queued or running.",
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
          "Returns the latest `kb_records_import_jobs` row for the knowledge base, or `{ job: null }` when none has run.",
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
